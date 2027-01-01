// The server part of an app: a process of its own, behind the same fence as an agent (engine/server/fence.ts) and shut in further, started by its first call and ended when it is idle. No fence, no start.
//   in   {"n": 1, "call": "list", "args": …}      one line of JSON each, on its stdin
//   out  {"n": 1, "ok": true, "data": …}  or  {"n": 1, "ok": false, "error": "…"}      on its stdout, in any order
// What it needs of the desk it asks on a second line, fd 3 (`bakery` in it, BOOT): {"n": 1, "do": "fetch", "args": …}, answered in the same way. So it has no socket of its own, and what the desk refuses its page it refuses it too.
// It reads its own files and the system's, writes in its own folder alone, and has no network at all. It gets no variable of the desk's.
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import type { Duplex } from 'node:stream';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { knock, script } from './engine/server/doors.ts';
import { deskOf, doorsOf, engineOf, fence, paseoHome, readBook, real, WALL } from './engine/server/fence.ts';
import { redact } from '../node/redact.ts';
import type { Runner } from './apps.ts';

export interface Lock { wrap: readonly string[]; env: Record<string, string> }
export const MAX_LINE = 2_000_000, MAX_OPEN = 20;
const above = (p: string): string[] => { const l: string[] = []; for (let d = dirname(p); d !== '/'; d = dirname(d)) l.push(d); return l; };

// The fence of a space, with its folder as the space, and less: a space may use this Mac's ports, ask the system's services and read most of the owner's files. An app may not. The later rule wins.
// All of that is written in Seatbelt's words, so behind any other wall (bubblewrap on Linux) none of it would hold: there an app does not start.
export function lockOf(dir: string, files: string, data: string, port: number, wall = WALL): Lock {
  if (wall.kind !== 'seatbelt') throw new Error(wall.why || 'Not started: apps with their own program need macOS for now.');
  const home = paseoHome(), f = fence({ cwd: files, root: files, agents: [], engine: engineOf(home), desk: { port, data } });
  const own = real(files), code = real(dir), node = real(process.execPath), params: string[] = [], P = (p: string) => { params.push('-D', `A${params.length}=${p}`); return `(param "A${params.length - 2}")`; };
  const sub = (l: string[]) => l.map((p) => `(subpath ${P(p)})`).join(' '), lit = (l: string[]) => [...new Set(l)].map((p) => `(literal ${P(p)})`).join(' ');
  const less = [
    `(deny file-read* file-write* ${sub(['/Users', real(homedir()), '/private/tmp', '/private/var/folders', '/Volumes', real(data)])})`,
    `(allow file-read* ${sub([code, own, join(f.scratch, 't')])} ${lit([node])})`, `(allow file-write* ${sub([own, join(f.scratch, 't')])})`, `(allow file-read-metadata ${lit([code, own, node, f.scratch].flatMap(above))})`,
    '(deny network-outbound (remote ip))', '(deny network-outbound (remote unix-socket))', '(deny network-bind)', '(deny network-inbound)',
    '(deny mach-lookup)', '(allow mach-lookup (global-name "com.apple.system.opendirectoryd.libinfo") (global-name "com.apple.system.logger"))', '(deny process-info*)', '(allow process-info* (target same-sandbox))',
  ];
  const profile = [...f.wrap[2]!.split('\n').filter((l) => !l.startsWith('(allow network-outbound')), ...less].join('\n');
  return { wrap: [f.wrap[0], '-p', profile, ...f.wrap.slice(3, -1), ...params, '--'], env: { BAKERY_FENCE: 'fenced', PATH: '/usr/bin:/bin', HOME: own, TMPDIR: `${join(f.scratch, 't')}/`, LANG: 'en_US.UTF-8' } };
}
// The lock, tried from inside before the app is: every door of an agent's fence, and those an app has shut besides.
export async function locked(dir: string, files: string, data: string, port: number): Promise<Lock> {
  const l = lockOf(dir, files, data, port), desk = { port, data };
  const doors = [...doorsOf(engineOf(paseoHome()), desk), ...doorsOf(engineOf(paseoHome()), deskOf(readBook(paseoHome()))), { id: 'home', what: 'your files', file: homedir() }, { id: 'apps', what: 'the other apps', file: dirname(dirname(files)) }, { id: 'net', what: 'the internet', hosts: ['192.0.2.1'], port: 443 }];
  const open = (await knock(l.wrap, l.env, files, doors)).find((d) => !d.shut); if (open) throw new Error(`The fence has a hole (${open.what}): it does not start`);
  return l;
}

// In the process, before its own file: `bakery.fetch` and `bakery.files`, as its page has them. Plain JavaScript.
const BOOT = `const { Socket } = require('node:net'), line = new Socket({ fd: 3, readable: true, writable: true }), wait = new Map(); let had = '', n = 0;
line.unref(); line.on('error', () => {}); line.setEncoding('utf8').on('data', (c) => { const l = (had + c).split('\\n'); had = l.pop(); for (const x of l) { const m = JSON.parse(x), w = wait.get(m.n); wait.delete(m.n); if (w) m.ok ? w[0](m.data) : w[1](new Error(m.error)); } });
const ask = (what, args) => new Promise((yes, no) => { wait.set(++n, [yes, no]); line.write(JSON.stringify({ n, do: what, args }) + '\\n'); });
const picked = (op, name, path, more) => ask('files', { ...more, op, in: name, path });
const files = Object.freeze({ list: (name, path) => picked('list', name, path), read: (name, path, more) => picked('read', name, path, more).then((a) => ({ ...a, body: more && more.bytes ? Buffer.from(a.body, 'base64') : a.body })), write: (name, path, body, more) => picked('write', name, path, { ...more, ...(typeof body === 'string' ? { body } : { body: Buffer.from(body).toString('base64'), bytes: true }) }) });
globalThis.bakery = Object.freeze({ files, fetch: (to, more) => ask('fetch', { ...more, ...(typeof to === 'string' ? { url: to } : to) }).then((a) => ({ ...a, ok: a.status >= 200 && a.status < 300, body: more && more.bytes ? Buffer.from(a.body, 'base64') : a.body })) });
process.stdin.on('end', () => process.exit()); import(require('node:url').pathToFileURL(process.argv[1]).href).catch((e) => { console.error(e); process.exit(1); });`;
interface Up { p: ChildProcess; wait: Map<number, { yes: (v: unknown) => void; no: (e: Error) => void; late: ReturnType<typeof setTimeout> }>; idle?: ReturnType<typeof setTimeout> }
// lock: how one is shut in. The checks give their own; nothing in the environment can.
export function runner(lock: (dir: string, files: string) => Promise<Lock>, wait = { call: 30_000, idle: 300_000 }): Runner & { end(): void } {
  const ups = new Map<string, Promise<Up>>(), live = new Map<string, Up>(), starts = new Map<string, number[]>(); let n = 0;
  const kill = (u: Up) => { try { process.kill(-u.p.pid!, 'SIGKILL'); } catch { u.p.kill('SIGKILL'); } };
  const over = (id: string, u: Up, why: string) => { if (live.get(id) === u) { live.delete(id); ups.delete(id); } clearTimeout(u.idle); for (const w of u.wait.values()) { clearTimeout(w.late); w.no(new Error(why)); } u.wait.clear(); kill(u); };
  async function start({ id, dir, files, run, ask }: Parameters<Runner['call']>[0]): Promise<Up> {
    const lately = (starts.get(id) ?? []).filter((t) => Date.now() - t < 60_000); if (lately.length >= 5) throw new Error('It stops again and again'); starts.set(id, [...lately, Date.now()]);
    const l = await lock(dir, files), cmd = script(BOOT, join(real(dir), run));
    const p = spawn(l.wrap[0]!, [...l.wrap.slice(1), ...cmd], { cwd: files, env: l.env, stdio: ['pipe', 'pipe', 'pipe', 'pipe'], detached: true }), u: Up = { p, wait: new Map() }; let had = '', err = '';
    if (!ups.has(id)) { kill(u); throw new Error('It was stopped'); }   // turned off while it started
    live.set(id, u); p.stdin!.on('error', () => { /* its end says it */ });
    p.on('error', (e) => over(id, u, e.message)); p.on('exit', () => over(id, u, `It stopped${err ? `: ${redact(err).trim().split('\n').find((x) => /Error/.test(x))?.slice(0, 160) ?? ''}` : ''}`)); p.stderr!.on('data', (c) => { err = (err + c).slice(-4000); });
    p.stdout!.setEncoding('utf8').on('data', (c: string) => {
      const lines = (had + c).split('\n'); had = lines.pop()!; if (had.length > MAX_LINE || lines.some((x) => x.length > MAX_LINE)) return over(id, u, 'It said too much');
      for (const x of lines) {
        let m: any; try { m = JSON.parse(x); } catch { return over(id, u, 'It said what is no answer'); }
        const w = u.wait.get(m?.n); if (!w) continue; u.wait.delete(m.n); clearTimeout(w.late); if (m.ok === true) w.yes(m.data ?? null); else w.no(new Error(String(m.error ?? 'It did not work').slice(0, 300)));
      }
    });
    // What it asks: a line each, so many at once, answered while it lives.
    const own = p.stdio[3] as Duplex; let said = '', open = 0; own.on('error', () => { /* its end says it */ });
    own.setEncoding('utf8').on('data', (c: string) => {
      const lines = (said + c).split('\n'); said = lines.pop()!; if (said.length > MAX_LINE || lines.some((x) => x.length > MAX_LINE)) return over(id, u, 'It asked too much');
      for (const x of lines) {
        let m: any; try { m = JSON.parse(x); } catch { return over(id, u, 'It asked what is no question'); }
        const back = (a: object) => { if (live.get(id) === u) own.write(`${JSON.stringify({ n: m?.n, ...a })}\n`); }; if (open >= MAX_OPEN) { back({ ok: false, error: 'Too many at once' }); continue; }
        open++; ask(String(m?.do ?? ''), m?.args).then((data) => back({ ok: true, data: data ?? null }), (e) => back({ ok: false, error: String((e as Error).message).slice(0, 300) })).finally(() => { open--; });
      }
    });
    return u;
  }
  const stop = (id: string) => { ups.delete(id); const u = live.get(id); if (u) over(id, u, 'It was stopped'); };
  const end = () => { for (const id of [...live.keys()]) stop(id); }; process.on('exit', end);
  return {
    stop, end,
    async call(app, name, args) {
      const { id } = app;
      let up = ups.get(id); if (!up) { up = start(app); ups.set(id, up); up.catch(() => { if (ups.get(id) === up) ups.delete(id); }); }
      const u = await up; if (u.wait.size >= MAX_OPEN) throw new Error('Too many calls at once');
      clearTimeout(u.idle); const k = ++n;
      return new Promise((yes, no) => { u.wait.set(k, { yes, no, late: setTimeout(() => over(id, u, 'It did not answer'), wait.call) }); u.p.stdin!.write(`${JSON.stringify({ n: k, call: name, args: args ?? null })}\n`); }).finally(() => { if (!u.wait.size && live.get(id) === u) u.idle = setTimeout(() => stop(id), wait.idle).unref(); });
    },
  };
}
