// The shells and git of the desk: v2's own node host (node/host.ts, run by Bun), twice. For git it is a child of this server. For the shells it runs on its own, behind a socket in DATA: a restart,
// a deploy or a crash of this server ends no shell, and the next server finds them there. Both start with the first call.
// Projects are named by id, and only their folders and their git worktrees can be reached for git.
import { spawn } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import type { ServerResponse } from 'node:http';
import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { connect } from 'node:net';
import type { Socket } from 'node:net';
import { basename, join } from 'node:path';
import { fencedShell, paseoHome, readBook } from './engine/server/fence.ts';
import { deskData } from './engine/server/paths.ts';

const BUN = process.env.BAKERY_BUN || 'bun', HOST = join(import.meta.dirname, '../node/host.ts');
export const DATA = process.env.DESK_FILES ?? deskData();   // terminal output, uploads, terminal profiles
// A shell gets a person's variables, not those of whatever started this server.
const KEEP = ['HOME', 'USER', 'LOGNAME', 'SHELL', 'PATH', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'SSH_AUTH_SOCK'];
const clean = () => Object.fromEntries(KEEP.flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : [])));

type Reply = { ok: boolean; data?: any; error?: string };
let host: ChildProcessWithoutNullStreams | null = null, seq = 0;
const waits = new Map<number, (r: Reply) => void>(), replays = new Map<string, string[]>(), pages = new Set<ServerResponse>(), alive = new Set<string>(), runs = new Map<string, string>();   // runs: the program each living shell was started as
let list: Promise<void> | null = null;
const taps = new Set<(m: any) => void>(), lists: ((l: Running[]) => void)[] = [];   // taps: who else hears the output (phone-term.ts); lists: who waits for the list of shells, in the order they asked
export interface Running { id: string; cwd: string; shell: string }
export const tap = (f: (m: any) => void): (() => void) => { taps.add(f); return () => { taps.delete(f); }; };
export const tell = (m: object) => { for (const p of pages) p.write(`data: ${JSON.stringify(m)}\n\n`); for (const f of [...taps]) f(m); };   // to every page: the output of a shell, here or on another machine (far-term.ts)
function line(l: string) {
  let m: any; try { m = JSON.parse(l); } catch { return; }
  if (m.t === 'git') { waits.get(m.rid)?.(m); waits.delete(m.rid); }
  else if (m.t === 'out') tell({ id: m.id, d: m.d });
  else if (m.t === 'exit') { alive.delete(m.id); runs.delete(m.id); tell({ id: m.id, code: m.code }); }
  else if (m.t === 'list') { for (const t of m.terms) if (t.alive) { alive.add(t.id); if (!runs.has(t.id)) runs.set(t.id, String(t.shell ?? '')); } lists.shift()?.(m.terms.filter((t: any) => t.alive).map((t: any) => ({ id: String(t.id), cwd: String(t.cwd), shell: String(t.shell ?? '') }))); }
  else if (m.t === 'replay') { const rid = replays.get(m.id)?.shift(); if (rid) tell({ rid, d: m.d }); }   // through the same stream as the output, so the two keep their order
}
const lines = () => { let buf = ''; return (c: string) => { buf += c; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } }; };
function start() {
  if (host) return host;
  const p = spawn(BUN, [HOST], { stdio: ['pipe', 'pipe', 'inherit'], env: clean() }) as unknown as ChildProcessWithoutNullStreams;
  host = p;
  p.stdout.setEncoding('utf8'); p.stdout.on('data', lines());
  p.stdin.on('error', () => {});
  const gone = () => { if (host !== p) return; host = null; for (const w of waits.values()) w({ ok: false, error: 'the host stopped' }); waits.clear(); };
  p.on('error', gone); p.on('exit', gone);
  return p;
}
const send = (m: object) => { start().stdin.write(JSON.stringify(m) + '\n'); };

// ---- terminals
const SOCK = join(DATA, 'shells.sock');
let shells: Promise<Socket> | null = null;
const dial = (): Promise<Socket> => new Promise((done, fail) => { const s = connect(SOCK); s.once('connect', () => done(s)); s.once('error', fail); });
async function reach(): Promise<Socket> {
  try { return await dial(); } catch { /* nobody there yet */ }
  spawn(BUN, [HOST, SOCK], { detached: true, stdio: 'ignore', env: { ...clean(), ...(process.env.DESK_TEST ? { DESK_TEST: '1' } : {}) } }).on('error', () => { /* no Bun: the dial below fails */ }).unref();
  for (let i = 0; ; i++) { await new Promise((r) => setTimeout(r, 50)); try { return await dial(); } catch (e) { if (i > 100) throw e; } }
}
function link(): Promise<Socket> {
  if (shells) return shells;
  const gone = () => { if (shells !== mine) return; shells = null; list = null; lists.length = 0; replays.clear(); for (const id of alive) tell({ id, code: -1 }); alive.clear(); runs.clear(); };
  const mine: Promise<Socket> = shells = reach().then((s) => { s.setEncoding('utf8'); s.on('data', lines()); s.on('error', () => {}); s.on('close', gone); list = asked(s).then(() => {}); return s; });
  mine.catch(gone);
  return mine;
}
const asked = (s: Socket): Promise<Running[]> => new Promise((done) => { lists.push(done); s.write('{"t":"list"}\n'); });
// The shells that live now, as their host says it: where each was started and as which program.
export async function running(): Promise<Running[]> {
  if (!shells && !existsSync(SOCK)) return [];
  return Promise.race([link().then(asked), new Promise<never>((_, fail) => setTimeout(() => fail(new Error('The shells did not answer')), 5000).unref())]);
}
const sendTerm = (m: object) => { link().then((s) => { s.write(JSON.stringify(m) + '\n'); }, () => { /* the page was told */ }); };   // one promise for all, so they go in the order they came
export function listen(res: ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.write(': here\n\n');
  pages.add(res); res.on('close', () => pages.delete(res));
  if (!shells && existsSync(SOCK)) dial().then((s) => { s.destroy(); void link(); }, () => { /* left by one that was killed */ });   // shells from before this server. Not when this file loads: a check that imports it would hold the owner's
}
// How a shell that lives already was started, for the bar over it; undefined: there is none of that id. Shells outlive this server, so the ones from before are asked for first.
export async function shellOf(id: unknown): Promise<{ shell: ''; fence: 'open' | 'fenced' | '' } | undefined> {
  if (!shells && !existsSync(SOCK)) return undefined;
  try { await link(); await Promise.race([list, new Promise((r) => setTimeout(r, 2000).unref())]); } catch { return undefined; }
  const was = typeof id === 'string' ? runs.get(id) : undefined;
  return was === undefined ? undefined : { shell: '', fence: fencedShell(was) ? 'fenced' : readBook(paseoHome()) ? 'open' : '' };
}
// What the Mac's page calls each terminal, and the size it gave it. Both are the page's own: after a restart of this server they are known again when a page opens the terminal.
const names = new Map<string, string>(), sizes = new Map<string, { cols: number; rows: number }>(), held = new Map<string, object>();
export const titleOf = (id: string): string => names.get(id) ?? '';
// A shell that is open on a phone has the phone's size. The Mac's is kept meanwhile and given back when the phone leaves. by: which phone's view it is, so an older view gives back nothing.
export function hold(id: string, by: object, size: { cols: number; rows: number }): void { held.set(id, by); sendTerm({ t: 'size', id, ...size }); }
export function letGo(id: string, by: object): void { if (held.get(id) !== by) return; held.delete(id); const s = sizes.get(id); if (s && alive.has(id)) sendTerm({ t: 'size', id, ...s }); }
const ID = /^[\w:/.-]{1,120}$/, num = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
export function term(b: any): Reply {
  if (typeof b?.id !== 'string' || !ID.test(b.id)) return { ok: false, error: 'bad terminal id' };
  const size = num(b.cols, 2, 1000) && num(b.rows, 1, 500);
  if (size) sizes.set(b.id, { cols: b.cols, rows: b.rows });
  if ((b.op === 'open' || b.op === 'name') && typeof b.name === 'string') names.set(b.id, b.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 40));
  if (b.op === 'open') { if (!size) return { ok: false, error: 'bad size' }; alive.add(b.id); if (!runs.has(b.id)) runs.set(b.id, String(b.shell ?? '')); sendTerm({ t: 'open', id: b.id, cwd: b.cwd, cols: b.cols, rows: b.rows, shell: b.shell }); }
  else if (b.op === 'in') { if (typeof b.d === 'string') sendTerm({ t: 'in', id: b.id, d: b.d }); }
  else if (b.op === 'size') { if (size && !held.has(b.id)) sendTerm({ t: 'size', id: b.id, cols: b.cols, rows: b.rows }); }
  else if (b.op === 'kill') { names.delete(b.id); sizes.delete(b.id); sendTerm({ t: 'kill', id: b.id }); }
  else if (b.op === 'name') { /* kept above */ }
  else if (b.op === 'replay' && typeof b.rid === 'string') { replays.set(b.id, [...(replays.get(b.id) ?? []), b.rid.slice(0, 80)]); sendTerm({ t: 'replay', id: b.id }); }
  else return { ok: false, error: 'unknown call' };
  return { ok: true };
}

// ---- git
interface Repo { id: string; path: string }
export interface WorkTree { id: string; title: string; path: string; branch: string; main: boolean }
const run = (op: string, root: string, args: unknown[]): Promise<Reply> => new Promise((done) => { const rid = ++seq; waits.set(rid, done); send({ t: 'git', rid, op, root, args }); });
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+|-+$/g, '').slice(0, 56) || 'space';
export async function trees(p: Repo, all: Repo[]): Promise<Reply & { data?: WorkTree[] }> {
  const r = await run('worktrees', p.path, []), fresh = unused(all);
  if (!r.ok) {   // a folder that only holds repos, such as one for a front end and its back end: each repo in it, and each worktree of theirs, is a space. In a worktree .git is a file: its repo names it already
    let kids: string[] = [];
    try { kids = readdirSync(p.path, { withFileTypes: true }).filter((d) => d.isDirectory() && statSync(join(p.path, d.name, '.git'), { throwIfNoEntry: false })?.isDirectory()).map((d) => d.name).sort(); } catch { /* the folder is gone */ }
    if (!kids.length) return r;
    const each = await Promise.all(kids.map(async (k) => ({ k, r: await run('worktrees', join(p.path, k), []) })));
    return { ok: true, data: each.flatMap(({ k, r }) => (r.ok ? r.data : []).map((w: any) => ({ id: fresh(`${p.id}-${slug(w.main ? k : `${k}-${basename(w.path)}`)}`.slice(0, 60)), title: w.main ? k : `${k} ${w.branch || basename(w.path)}`, path: w.path, branch: w.branch, main: false }))) };
  }
  return { ok: true, data: named(p, r.data, fresh) };
}
export const unused = (all: Repo[]) => { const seen = new Set(all.map((x) => x.id)); return (base: string) => { let id = base; for (let n = 2; seen.has(id); n++) id = `${base}-${n}`; seen.add(id); return id; }; };
export const named = (p: Repo, list: Omit<WorkTree, 'id' | 'title'>[], fresh: (base: string) => string): WorkTree[] => list.map((w) => ({ id: w.main ? `${p.id}-main` : fresh(`${p.id}-${slug(basename(w.path))}`.slice(0, Math.max(60, p.id.length + 20))), title: w.main ? 'main' : w.branch || basename(w.path), path: w.path, branch: w.branch, main: w.main }));
export async function rootOf(id: string, all: Repo[]): Promise<{ p: Repo; root: string } | null> {
  for (const p of all) if (id === p.id || id === `${p.id}-main`) return { p, root: p.path };
  for (const p of all) {
    if (!id.startsWith(p.id + '-')) continue;
    const w = (await trees(p, all)).data?.find((x) => x.id === id);
    if (w) return { p, root: w.path };
  }
  return null;
}
const OPS = ['status', 'diff', 'stage', 'unstage', 'discard', 'restore', 'commit', 'push', 'fetch', 'files', 'worktrees', 'branches', 'worktreeAdd', 'worktreeRemove', 'trash', 'trashBack', 'trashEmpty', 'ignored'];
export async function git(b: any, all: Repo[]): Promise<Reply> {
  const args: unknown[] = Array.isArray(b?.args) ? b.args : [], op = b?.op, bad = (error: string): Reply => ({ ok: false, error });
  if (!OPS.includes(op) || args.length > 4 || !args.every((v) => v == null || typeof v === 'boolean' || (typeof v === 'string' && v.length <= 100000))) return bad('bad arguments');
  const g = typeof b.id === 'string' ? await rootOf(b.id, all) : null;
  if (!g) return bad('unknown project');
  if (op === 'worktrees') return trees(g.p, all);
  if (op === 'branches') return run(op, g.p.path, []);
  if (op.startsWith('trash')) return run(op, g.p.path, args);   // the Trash is the project's (node/trash.ts)
  if (op === 'worktreeAdd') {
    const r = await run(op, g.p.path, args);
    if (!r.ok) return r;
    const w = (await trees(g.p, all)).data?.find((x) => { try { return realpathSync(x.path) === r.data.path; } catch { return false; } });
    return { ok: true, data: { id: w?.id ?? '', path: r.data.path } };
  }
  if (op === 'worktreeRemove') {
    const w = (await trees(g.p, all)).data?.find((x) => x.id === args[0]);
    return w ? run(op, g.p.path, [w.path, args[1] === true]) : bad('unknown space');
  }
  const r = await run(op, g.root, args);
  return op === 'push' && r.ok && r.data?.ok === false ? { ok: false, error: r.data.out, data: r.data } : r;
}
