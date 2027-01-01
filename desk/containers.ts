// The containers of a space on this machine, through the `docker` command that is here, whatever engine is behind it.
// Whose engine: the default address (/var/run/docker.sock) can lead into another account of this Mac. An engine is used only when its socket is this user's own, and every call names
// that socket itself, so no setting changed in between sends it elsewhere. No engine of this user's: none is asked, and the page says so.
// Whose container: compose's folder (com.docker.compose.project.working_dir) lies in the space, or it has the Bakery's own label (OWN: the project's folder). Any other is never told about, and never touched.
//   containersOf(at)       -> { list, why }   why: in words, when there is no engine to ask
//   actOn(at, id, what)       start, stop, restart one of the list
//   logOf(at, id)             its last lines
//   addDatabase(at) / dropDatabase(at) / addressOf(at, space)   the one Postgres of a project: a database in it for each space. Its data is a volume, which stays when the container goes
import { execFile, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join, sep } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { DATA } from './host-link.ts';
import { command, dockerEnv, engine } from '../node/docker.ts';

export type Run = 'up' | 'wait' | 'bad' | 'off';
export interface Box { id: string; name: string; image: string; state: Run; on: boolean; port: number; web: boolean; note: string; own: boolean; dir: string }   // web: a page can answer on its port; own: the Bakery made it, for the whole project; dir: the folder it was started for
export interface At { root: string; project: string; name: string; roots: string[] }   // root: the space's folder; project, name: its project's; roots: the folders of every space and project known here, so the nearest one has it

const OWN = 'bakery.project', IMAGE = 'postgres:17';
const BOOKS: Record<number, true> = { 1433: true, 3306: true, 5432: true, 5672: true, 6379: true, 9042: true, 11211: true, 27017: true };   // what speaks no HTTP: its address is copied, not opened

// ---- the engine
async function docker(args: string[], timeout = 15000, env: Record<string, string> = {}): Promise<string> {
  const e = await dockerEnv(env);
  return new Promise((done, fail) => execFile(command(), args, { timeout, maxBuffer: 16e6, env: e }, (x, out, err) => (x ? fail(new Error(said(err.trim() || x.message))) : done(out))));
}
const said = (err: string) => err.split('\n').map((l) => l.replace(/^(docker: |Error response from daemon: |Error: )+/, '').trim()).filter((l) => l && !/^(Run 'docker|See 'docker)/.test(l)).at(-1)?.slice(0, 300) || 'Docker did not do it';

// ---- what there is
const LABEL = 'com.docker.compose.project.working_dir', F = `{"id":{{json .ID}},"name":{{json .Names}},"image":{{json .Image}},"state":{{json .State}},"status":{{json .Status}},"ports":{{json .Ports}},"dir":{{json (.Label "${LABEL}")}},"svc":{{json (.Label "com.docker.compose.service")}},"own":{{json (.Label "${OWN}")}}}`;
export function stateOf(state: string, status: string): Run {
  if (state === 'running') return /\(unhealthy\)/.test(status) ? 'bad' : /health: starting/.test(status) ? 'wait' : 'up';
  if (state === 'restarting' || state === 'paused') return 'wait';
  const code = Number(/^Exited \((\d+)\)/.exec(status)?.[1] ?? 0);
  return state === 'dead' || (state === 'exited' && ![0, 130, 137, 143].includes(code)) ? 'bad' : 'off';   // ended by a stop is not a failure
}
export function portOf(ports: string): { port: number; web: boolean } {
  const m = /:(\d+)(?:-\d+)?->(\d+)(?:-\d+)?\/tcp/.exec(ports);
  return m ? { port: Number(m[1]), web: !BOOKS[Number(m[2])] } : { port: 0, web: false };
}
// The folder that has it: the nearest of all that are known, so a worktree inside a project keeps its own.
export const nearest = (dir: string, roots: string[]): string => roots.filter((r) => dir === r || dir.startsWith(r + sep)).sort((a, b) => b.length - a.length)[0] ?? '';
// Compose writes the folder as it was typed (/tmp/shop), Paseo the real one (/private/tmp/shop).
export const real = async (lines: string): Promise<string> => (await Promise.all(lines.split('\n').map(async (l) => { try { const c = JSON.parse(l); return c.dir ? JSON.stringify({ ...c, dir: await realpath(c.dir).catch(() => c.dir) }) : l; } catch { return l; } }))).join('\n');
export function boxesIn(lines: string, at: At): Box[] {
  return lines.split('\n').flatMap((l) => {
    let c: any; try { c = JSON.parse(l); } catch { return []; }
    const own = !!c.own, of = own ? c.own === at.project : !!c.dir && nearest(c.dir, [...at.roots, at.root]) === at.root;
    if (!of) return [];
    const state = stateOf(c.state, c.status);
    return [{ id: String(c.id), name: own ? 'db' : String(c.svc || c.name), image: String(c.image), state, on: ['running', 'restarting', 'paused'].includes(c.state), ...portOf(String(c.ports)), note: state === 'bad' ? String(c.status) : '', own, dir: own ? at.project : String(c.dir) }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}
let listed: { at: number; v: Promise<string> } | null = null;
const lines = (fresh = false) => { if (fresh || !listed || Date.now() - listed.at > 2500) { const v = docker(['ps', '-a', '--no-trunc', '--format', F]).then(real); listed = { at: Date.now(), v }; v.catch(() => { if (listed?.v === v) listed = null; }); } return listed.v; };
export async function containersOf(at: At, fresh = false): Promise<{ list: Box[]; why: string }> {
  const e = await engine(); if (!e.sock) return { list: making(at, []), why: e.why };
  return { list: making(at, boxesIn(await lines(fresh), at)), why: '' };
}
const one = async (at: At, id: string): Promise<Box> => { const c = boxesIn(await lines(true), at).find((x) => x.id === id); if (!c) throw new Error('It is not a container of this space'); return c; };
export async function actOn(at: At, id: string, what: 'start' | 'stop' | 'restart'): Promise<void> { const c = await one(at, id); try { await docker([what, c.id], 60000); } finally { listed = null; } }
export async function logOf(at: At, id: string): Promise<string[]> {
  const c = await one(at, id), env = await dockerEnv();
  return new Promise((done, fail) => {   // what it says and its errors, in the order they come
    const p = spawn(command(), ['logs', '--tail', '400', c.id], { env, stdio: ['ignore', 'pipe', 'pipe'] }), late = setTimeout(() => p.kill(), 15000); let out = '';
    for (const s of [p.stdout, p.stderr]) { s.setEncoding('utf8'); s.on('data', (d) => { if (out.length < 4e6) out += d; }); }
    p.on('error', fail); p.on('close', () => { clearTimeout(late); done(stripVTControlCharacters(out).replace(/\r/g, '').trimEnd().split('\n').slice(-400).map((l) => l.slice(0, 2000))); });
  });
}

// ---- the project's Postgres: one server, a database for each space
const FILE = join(DATA, 'databases.json'), books = (): Promise<Record<string, { pass: string }>> => readFile(FILE, 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return {}; throw e; });
const boxName = (at: At) => `bakery-${at.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'project'}-${createHash('sha1').update(at.project).digest('hex').slice(0, 8)}-db`;   // two projects may have one name
const under = new Map<string, { why: string }>();   // being made, by project; why: what went wrong, until it is tried again
const making = (at: At, l: Box[]): Box[] => { const m = under.get(at.project); return m && !l.some((c) => c.own) ? [...l, { id: '', name: 'db', image: IMAGE, state: m.why ? 'bad' : 'wait', on: false, port: 0, web: false, note: m.why || 'Downloading', own: true, dir: at.project }] : l; };
const freePort = async (from: number): Promise<number> => { for (let p = from; p < from + 200; p++) if (await new Promise((done) => { const s = createServer(); s.once('error', () => done(false)); s.listen(p, '127.0.0.1', () => s.close(() => done(true))); })) return p; throw new Error('No free port'); };
export async function addDatabase(at: At): Promise<void> {
  const e = await engine(); if (!e.sock) throw new Error(e.why);
  if (under.get(at.project)?.why === '') throw new Error('It is being made');
  if (boxesIn(await lines(true), at).some((c) => c.own)) throw new Error('This project has its database');
  under.set(at.project, { why: '' });
  void (async () => {   // the first time the image is fetched, which takes a while: the list shows it
    const all = await books(), pass = all[at.project]?.pass ?? randomBytes(24).toString('base64url'), name = boxName(at);
    if (!all[at.project]) { await mkdir(DATA, { recursive: true, mode: 0o700 }); await writeFile(`${FILE}.new`, JSON.stringify({ ...all, [at.project]: { pass } }), { mode: 0o600 }); await rename(`${FILE}.new`, FILE); }
    // the password goes by the environment, never on the command line, where every program of this Mac could read it; the port is open on this Mac only
    await docker(['run', '-d', '--name', name, '--label', `${OWN}=${at.project}`, '-e', 'POSTGRES_PASSWORD', '-v', `${name}:/var/lib/postgresql/data`, '-p', `127.0.0.1:${await freePort(5432)}:5432`,
      '--health-cmd', 'pg_isready -U postgres -h 127.0.0.1', '--health-interval', '10s', '--health-start-period', '60s', '--health-start-interval', '1s', IMAGE], 900000, { POSTGRES_PASSWORD: pass });
    under.delete(at.project); listed = null;
  })().catch((x) => under.set(at.project, { why: (x as Error).message }));
}
const ownOf = async (at: At) => { const c = boxesIn(await lines(true), at).find((x) => x.own); if (!c) throw new Error('This project has no database'); return c; };
export async function dropDatabase(at: At, id: string): Promise<void> {
  if (!id && under.get(at.project)?.why) { under.delete(at.project); return; }   // one that was never made
  const c = await ownOf(at); if (c.id !== id) throw new Error('Only the project\'s own database can be removed');
  try { await docker(['stop', c.id], 60000); await docker(['rm', c.id], 30000); } finally { listed = null; }
}
export const dbName = (space: string): string => space.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'app';
export async function addressOf(at: At, space: string): Promise<string> {
  const c = await ownOf(at), pass = (await books())[at.project]?.pass, db = dbName(space); if (c.state !== 'up' || !c.port) throw new Error('Start the database first'); if (!pass) throw new Error('Its password is not known here');
  if ((await docker(['exec', '-u', 'postgres', c.id, 'psql', '-tAc', `select 1 from pg_database where datname = '${db}'`])).trim() !== '1') await docker(['exec', '-u', 'postgres', c.id, 'createdb', db]);
  return `postgres://postgres:${pass}@127.0.0.1:${c.port}/${db}`;
}
