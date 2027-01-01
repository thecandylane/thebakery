// Node host, run by Bun: owns every shell and runs git for the saved projects, speaks JSON lines on stdio. Shells live as long
// as this process; the Electron main process starts it lazily and a closed window never ends a shell.
// With a path as its argument it listens on that socket instead: whoever connects speaks the same lines, and the shells outlive them (desk/host-link.ts).
// In:  {t:'open',id,cwd,cols,rows,shell?} {t:'in',id,d} {t:'size',id,cols,rows} {t:'kill',id} {t:'replay',id} {t:'list'}
//      {t:'git',rid,op,root,args}   op: status diff stage unstage discard restore commit push fetch toplevel (see git.ts)
// Out: {t:'out',id,d:base64} {t:'exit',id,code} {t:'replay',id,d:base64} {t:'list',terms:[{id,shell,cwd,pid,alive}]}
//      {t:'git',rid,ok:true,data} or {t:'git',rid,ok:false,error}
import { chmodSync, existsSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { homedir } from 'node:os';
import { gitOp } from './git.ts';

const KEEP = 512 * 1024;
const ID = /^[\w:/.-]{1,120}$/;
const HOME = process.env.HOME || homedir();

type Term = { id: string; shell: string; cwd: string; proc: any; pid: number; alive: boolean; killed?: boolean; chunks: Buffer[]; kept: number };
const terms = new Map<string, Term>();

const SOCK = process.argv[2] ?? '', callers = new Set<Socket>();
const send = (m: object) => { const l = JSON.stringify(m) + '\n'; if (!SOCK) process.stdout.write(l); else for (const c of callers) c.write(l); };
const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const isDir = (p: string) => { try { return statSync(p).isDirectory(); } catch { return false; } };

// The last KEEP bytes: whole chunks fall off the front, then the oldest chunk is cut at a byte boundary.
function keep(t: Term, b: Buffer) {
  t.chunks.push(b); t.kept += b.length;
  while (t.kept > KEEP) {
    const over = t.kept - KEEP, first = t.chunks[0];
    if (first.length <= over) { t.chunks.shift(); t.kept -= first.length; } else { t.chunks[0] = first.subarray(over); t.kept -= over; }
  }
}

function open(m: any) {
  if (terms.get(m.id)?.alive) return; // reattach: nothing to start
  const shell = typeof m.shell === 'string' && m.shell && existsSync(m.shell) ? m.shell : (process.env.SHELL || '/bin/zsh');
  const dir = typeof m.cwd === 'string' ? m.cwd.replace(/^~(?=\/|$)/, HOME) : '';
  const cwd = isDir(dir) ? dir : HOME;
  const t: Term = { id: m.id, shell, cwd, proc: null, pid: 0, alive: true, chunks: [], kept: 0 };
  let termClosed!: () => void;
  const drained = new Promise<void>((r) => { termClosed = r; });
  try {
    t.proc = Bun.spawn([shell, '-l'], {
      cwd, env: { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'Bakery' },
      terminal: {
        cols: m.cols, rows: m.rows, name: 'xterm-256color',
        data(_term: unknown, bytes: Uint8Array) { const b = Buffer.from(bytes); keep(t, b); send({ t: 'out', id: t.id, d: b.toString('base64') }); },
        exit() { termClosed(); },
      },
    });
  } catch { send({ t: 'exit', id: m.id, code: 127 }); return; }
  t.pid = t.proc.pid;
  terms.set(t.id, t);
  // the exit message follows the last output, so the renderer never sees a late byte after the exit
  t.proc.exited.then(async (code: number) => {
    await Promise.race([drained, new Promise((r) => setTimeout(r, 500))]);
    t.alive = false;
    if (t.killed && terms.get(t.id) === t) terms.delete(t.id); // a killed terminal's output is not kept
    send({ t: 'exit', id: t.id, code });
  });
}

function kill(t: Term) {
  if (!t.alive) { terms.delete(t.id); return; }
  t.killed = true;
  const sig = (s: NodeJS.Signals) => { try { process.kill(-t.pid, s); } catch { try { process.kill(t.pid, s); } catch { /* gone */ } } };
  try { t.proc.terminal?.close(); } catch { /* already closed */ }
  sig('SIGHUP');
  setTimeout(() => { if (t.alive) sig('SIGKILL'); }, 2000).unref();
}

function handle(m: any) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'git') {
    if (typeof m.rid !== 'number' && typeof m.rid !== 'string') return;
    gitOp(m.op, m.root, m.args).then((data) => send({ t: 'git', rid: m.rid, ok: true, data: data ?? null }),
      (e) => send({ t: 'git', rid: m.rid, ok: false, error: String(e?.message ?? e).slice(0, 2000) }));
    return;
  }
  if (m.t === 'list') {
    send({ t: 'list', terms: [...terms.values()].map(({ id, shell, cwd, pid, alive }) => ({ id, shell, cwd, pid, alive })) });
    return;
  }
  if (typeof m.id !== 'string' || !ID.test(m.id)) return;
  if (m.t === 'open') { if (isInt(m.cols, 2, 1000) && isInt(m.rows, 1, 500)) open(m); return; }
  const t = terms.get(m.id);
  if (!t) { if (m.t === 'replay') send({ t: 'replay', id: m.id, d: '' }); return; } // never leave a replay unanswered
  if (m.t === 'in') { if (typeof m.d === 'string' && t.alive) try { t.proc.terminal.write(m.d); } catch { /* closing */ } }
  else if (m.t === 'size') { if (isInt(m.cols, 2, 1000) && isInt(m.rows, 1, 500) && t.alive) try { t.proc.terminal.resize(m.cols, m.rows); } catch { /* closing */ } }
  else if (m.t === 'kill') kill(t);
  else if (m.t === 'replay') send({ t: 'replay', id: t.id, d: Buffer.concat(t.chunks).toString('base64') });
}

function stop() {
  for (const t of terms.values()) if (t.alive) { try { process.kill(-t.pid, 'SIGKILL'); } catch { try { process.kill(t.pid, 'SIGKILL'); } catch { /* gone */ } } }
  if (SOCK) rmSync(SOCK, { force: true });
  process.exit(0);
}

const reader = () => { let buf = ''; const dec = new TextDecoder(); return (c: Buffer) => {
  buf += dec.decode(c, { stream: true });
  let i: number;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    try { handle(JSON.parse(line)); } catch { /* bad line: ignored */ }
  }
}; };
if (SOCK) {
  let left = Date.now();
  rmSync(SOCK, { force: true });   // one a host left when it was killed: whoever started this one found nobody there
  createServer((c) => { callers.add(c); c.on('data', reader()); c.on('error', () => {}); c.on('close', () => { callers.delete(c); left = Date.now(); }); }).on('error', () => process.exit(1)).listen(SOCK, () => chmodSync(SOCK, 0o600));
  // with nobody there and no shell it ends; a test desk's ends with its shells
  setInterval(() => { if (!callers.size && Date.now() - left > 15000 && (process.env.DESK_TEST || ![...terms.values()].some((t) => t.alive))) stop(); }, 5000);
} else {
  process.stdin.on('data', reader());
  process.stdin.on('end', stop);
  process.stdin.on('close', stop);
}
process.on('SIGTERM', stop);
if (!SOCK) process.on('SIGHUP', stop); else process.on('SIGHUP', () => {});
process.on('uncaughtException', () => { /* one bad terminal never takes the host down */ });
