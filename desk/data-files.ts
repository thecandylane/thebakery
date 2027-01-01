// The files behind the Data window, and the workers that answer about them (data-work.ts).
// A page or a chat names a file by the id this gave it. Only the book here (DATA/data/files.json) knows where it lies; it is opened anew for each question, by its real path, with no link in the way, and the worker gets the open file and never the path.
// A file of the owner's stays where it is. One that comes as bytes, dropped or from a chat's card, has no place the desk could know: it is kept in DATA/data/files/<id> until no look needs it.
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { mkdir, open, readdir, readFile, realpath, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Worker } from 'node:worker_threads';
import { FILE, FILES } from '../client/data-core.ts';
import type { Look, Src } from '../client/data-core.ts';
import { size as sized } from '../client/units.ts';
import type { Job, Open, Wrong } from './data-work.ts';
import { SECRET_DIRS } from './engine/server/fence.ts';
import { openMedia } from './media.ts';

export class No extends Error { wrong: Wrong; constructor(w: Wrong) { super(w.error); this.wrong = w; } }

// ---- the workers: one for each set of files, two at the most. The one that was not asked for the longest time goes for a new one, and each goes after a while of quiet: it holds all of its files in memory.
const READ = 180_000, THINK = Number(process.env.DESK_TEST && process.env.DATA_THINK_MS) || 30_000, QUIET = 300_000, MOST = 2, WAITING = 20;
interface Desk { key: string; w: Worker; files: FileHandle[]; busy: number; at: number; gone: boolean; reading: string; ready: Promise<unknown>; ask<T>(j: Job): Promise<T>; end(why?: string): void }
const up: Desk[] = [], line: (() => void)[] = [];
const next = () => { line.shift()?.(); };
function hire(key: string, files: FileHandle[], open: Open[]): Desk {
  const w = new Worker(new URL('./data-work.ts', import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 1500 }, env: { NODE_NO_WARNINGS: '1' }, execArgv: ['--no-warnings'], stdout: true, stderr: true });
  const out = new Map<number, { done(v: any): void; fail(e: Error): void }>(); let k = 0, late: ReturnType<typeof setTimeout> | undefined, quiet: ReturnType<typeof setTimeout> | undefined;
  const clock = () => { clearTimeout(late); clearTimeout(quiet); if (out.size) late = setTimeout(() => d.end(d.reading ? `${d.reading} takes too long` : 'This takes too long'), d.reading ? READ : THINK); else { quiet = setTimeout(() => d.end(), QUIET); quiet.unref?.(); } };
  const d: Desk = {
    key, w, files, busy: 0, at: Date.now(), gone: false, reading: '', ready: Promise.resolve(),
    ask: (job) => new Promise((done, fail) => { if (d.gone) { fail(new Error('Ended')); return; } out.set(++k, { done, fail }); d.at = Date.now(); if (out.size === 1) clock(); w.postMessage({ k, job }); }),
    end(why = 'Ended') { if (d.gone) return; d.gone = true; clearTimeout(late); clearTimeout(quiet); up.splice(up.indexOf(d), 1); for (const o of out.values()) o.fail(new No({ error: why })); out.clear(); void w.terminate().then(() => Promise.all(files.map((f) => f.close().catch(() => { /* it is shut */ })))).finally(next); },
  };
  w.on('message', (m: { k?: number; data?: unknown; reading?: string } & Partial<Wrong>) => { if (m.reading !== undefined) { d.reading = m.reading; clock(); return; } const o = out.get(m.k!); out.delete(m.k!); clock(); if (!o) return; if (m.error !== undefined) o.fail(new No({ error: m.error, ...(m.line ? { line: m.line } : {}), ...(m.at ? { at: m.at } : {}), ...(m.full ? { full: m.full } : {}) })); else o.done(m.data); });
  w.on('error', (e) => { const big = (e as { code?: string }).code === 'ERR_WORKER_OUT_OF_MEMORY'; if (!big) console.error('data:', String(e.message).slice(0, 300)); d.end(big ? 'This is too much for the memory' : 'It broke off'); }); w.on('exit', () => d.end('It broke off'));
  d.reading = open[0]?.name ?? ''; d.ready = d.ask({ do: 'load', files: open }).then(() => { d.reading = ''; }); d.ready.catch(() => d.end()); return d;
}
export type Held = { src: Src; file: FileHandle; size: number };
// Asks the worker that has these files, or a new one. held is taken over: it is shut when it is not needed.
export async function ask<T>(held: Held[], job: Job, stop?: AbortSignal): Promise<T> {
  const key = held.map((h) => `${h.src.id} ${h.src.tag}`).join('\n'), drop = () => Promise.all(held.map((h) => h.file.close().catch(() => { /* it is shut */ }))); let d: Desk | undefined;
  for (;;) {
    d = up.find((x) => x.key === key && !x.gone); if (d) { void drop(); break; }
    if (up.length < MOST) { up.push(d = hire(key, held.map((h) => h.file), held.map((h) => ({ fd: h.file.fd, size: h.size, name: h.src.name })))); break; }
    const idle = up.filter((x) => !x.busy).sort((a, b) => a.at - b.at)[0]; if (line.length >= WAITING) { void drop(); throw new No({ error: 'Too much at once' }); }
    const turn = new Promise<void>((go) => line.push(go)); if (idle) idle.end(); await turn;
  }
  d.busy++; const end = () => { d.end('Stopped'); }; stop?.addEventListener('abort', end, { once: true });
  try { await d.ready; return await d.ask<T>(job); } finally { stop?.removeEventListener('abort', end); d.busy--; if (!d.busy) next(); }
}
export const endAll = (): void => { for (const d of [...up]) d.end(); };
export const readingNow = (held: Src[]): string => up.find((x) => x.key === held.map((h) => `${h.id} ${h.tag}`).join('\n'))?.reading ?? '';

// ---- the book of files
interface Known { id: string; name: string; path: string; root?: string; own?: true; at: number }   // root: a chat gave it, so it must lie in that chat's space still; own: a copy that is kept here
const LEFT = 5e9, LOOK = 256e6, DAY = 864e5, KEEP = ['.claude', '.codex', '.gemini', '.cursor', 'Library/Keychains'];
const SECRET = /^(\.env(\..*)?|.*\.(pem|key|p12|pfx|kdbx|keychain(-db)?)|(.*-)?auth\.json|oauth_creds.*|secrets?\.json|.*credentials.*|.*claude_code_oauth.*|id_(rsa|dsa|ecdsa|ed25519).*|\.netrc|\.npmrc|\.pgpass|kubeconfig.*)$/i;
// The same of a file on another machine, whose home this does not know: by the names on its way.
export const farShut = (path: string): boolean => path.split('/').some((p) => SECRET.test(p)) || [...SECRET_DIRS, ...KEEP].some((d) => `${path}/`.includes(`/${d}/`));
export function filesIn(data: string) {
  const dir = join(data, 'data'), store = join(dir, 'files'), at = join(dir, 'files.json'), all = new Map<string, Known>(); let saving: Promise<unknown> = Promise.resolve();
  const ready = (async () => { await mkdir(store, { recursive: true, mode: 0o700 }); try { for (const f of JSON.parse(await readFile(at, 'utf8')) as Known[]) if (typeof f?.path === 'string') all.set(f.id, f); } catch (e) { if ((e as { code?: string }).code !== 'ENOENT') console.error('data: the book of files could not be read'); } })(); ready.catch(() => { /* each call says so */ });
  const save = () => { const p = saving.then(async () => { const t = `${at}.${randomUUID()}`; await writeFile(t, JSON.stringify([...all.values()]), { mode: 0o600, flush: true }); await rename(t, at); }); saving = p.catch(() => {}); return p; };
  // What the desk serves nowhere is not served here: sign-ins, keys, its own books and the engine's.
  let shut: Promise<string[]> | undefined; const closed = () => (shut ??= Promise.all([...[...SECRET_DIRS, ...KEEP].map((d) => join(homedir(), d)), data].map((d) => realpath(d).catch(() => d))));
  const secret = async (path: string): Promise<boolean> => path.split(sep).some((p) => SECRET.test(p)) || (await closed()).some((d) => path === d || path.startsWith(d + sep));
  const nameOf = (s: string): string => basename(s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200) || 'file';
  const fits = (name: string) => { if (!FILE.test(name)) throw new Error('Only CSV, TSV, JSON, NDJSON, Parquet and SQLite files'); };
  // The file as it lies there now, open; null when it is gone.
  async function hold(id: string): Promise<{ held: Held; late: boolean } | null> {
    await ready; const f = all.get(id); if (!f) return null; const m = await openMedia(f.path, [f.own ? store : f.root ?? '/'], true); if (!m?.file) return null;
    if (!f.own) { const real = await realpath(f.path).catch(() => ''); if (real !== f.path || await secret(real)) { await m.file.close(); return null; } }
    const late = /\.(sqlite3?|db)$/i.test(f.name) && !f.own && await stat(`${f.path}-wal`).then((s) => s.size > 0, () => false);   // SQLite keeps the last changes beside the file for a while
    return { held: { src: { id, name: f.name, tag: m.tag }, file: m.file, size: m.size }, late };
  }
  const put = async (f: Omit<Known, 'id' | 'at'>, id: string = randomUUID()): Promise<Src> => {
    const had = f.own ? undefined : [...all.values()].find((x) => x.path === f.path && x.root === f.root); const k: Known = had ?? { ...f, id, at: Date.now() }; k.at = Date.now(); all.set(k.id, k); await save();
    const h = await hold(k.id); if (!h) throw new Error(`${f.name} cannot be read`); await h.held.file.close(); return h.held.src;
  };
  // A file at its place. root: only when it lies in there, by its real path, as bakery_output has it.
  async function add(path: string, root?: string): Promise<Src> {
    await ready; const name = nameOf(path); fits(name); const real = await realpath(path).catch(() => ''); if (!real) throw new Error(`No such file: ${name}`);
    if (root) { const r = await realpath(root).catch(() => ''); if (!r || !real.startsWith(r.endsWith(sep) ? r : r + sep)) throw new Error('That file is outside this space'); root = r; }
    fits(real); if (await secret(real)) throw new Error('This file is not opened here'); if (!(await stat(real)).isFile()) throw new Error('That is not a file'); return put({ name, path: real, ...(root ? { root } : {}) });
  }
  const room = async (need: number) => { const s = await statfs(store), free = s.bavail * s.bsize; if (free - need < LEFT) throw new Error(`Not enough room on the disk: ${sized(need)} to come, ${sized(free)} free, and ${sized(LEFT)} must stay free`); };
  // Bytes with no place of their own. long: how many there are to be.
  async function keep(name: string, long: number, from: AsyncIterable<Buffer> | Iterable<Buffer>): Promise<Src> {
    await ready; name = nameOf(name); fits(name); if (SECRET.test(name)) throw new Error('This file is not opened here'); await room(long); const id = randomUUID(), path = join(store, id); let got = 0, look = LOOK;
    try { await pipeline((async function* () { for await (const c of from) { got += c.length; if (got > long) throw new Error('It did not arrive whole'); if (got > look) { look += LOOK; await room(long - got); } yield c; } })(), createWriteStream(path, { mode: 0o600, flags: 'wx' })); if (got !== long) throw new Error('It did not arrive whole'); return await put({ name, path: await realpath(path), own: true }, id); }
    catch (e) { all.delete(id); await rm(path, { force: true }); throw e; }
  }
  // The copy of a file that may go one day.
  async function copy(name: string, h: { file?: FileHandle; size: number; data?: Buffer }): Promise<Src> {
    if (h.data) return keep(name, h.data.length, [h.data]);
    return keep(name, h.size, h.file!.createReadStream({ start: 0, autoClose: false }) as AsyncIterable<Buffer>);
  }
  // What no look names any more goes: at once out of the book, and a copy off the disk, a day after it came.
  async function sweep(used: Set<string>): Promise<void> {
    await ready; let went = false; for (const f of [...all.values()]) if (!used.has(f.id) && Date.now() - f.at > DAY) { all.delete(f.id); went = true; if (f.own) await rm(f.path, { force: true }); } if (went) await save();
    for (const n of await readdir(store)) if (!all.has(n) && Date.now() - await stat(join(store, n)).then((s) => s.mtimeMs, () => Date.now()) > DAY) await rm(join(store, n), { force: true });
  }
  // All files of a look, open and as they are now. gone: those that are not there; changed: those that are not as the owner last saw them.
  async function holdAll(files: Src[]): Promise<{ held: Held[]; gone: string[]; changed: string[]; late: string[] }> {
    const l = await Promise.all(files.slice(0, FILES).map((f) => hold(f.id))), held = l.flatMap((x) => (x ? [x.held] : []));
    return { held, gone: files.filter((_, i) => !l[i]).map((f) => f.name), changed: files.filter((f, i) => l[i] && f.tag && l[i].held.src.tag !== f.tag).map((f) => f.name), late: l.flatMap((x) => (x?.late ? [x.held.src.name] : [])) };
  }
  const lost = async (id: string): Promise<boolean> => { const h = await hold(id); await h?.held.file.close(); return !h; };
  return { ready, add, lost, keep, copy, holdAll, sweep, place: (id: string): string => all.get(id)?.own ? '' : all.get(id)?.path ?? '' };
}
export type Files = ReturnType<typeof filesIn>;

export type Asked<T> = { data?: T; wrong?: Wrong; files: Src[]; gone: string[]; changed: string[]; late: string[] };   // files: as they are now; late: SQLite keeps changes beside them that are not in yet
// One question about the files of a look, as they lie there now.
export async function about<T>(files: Files, look: Look, job: Job, stop?: AbortSignal): Promise<Asked<T>> {
  const { held, ...said } = await files.holdAll(look.files), out = { files: look.files.map((f) => held.find((h) => h.src.id === f.id)?.src ?? f), ...said };
  if (!look.files.length || said.gone.length) { for (const h of held) void h.file.close().catch(() => { /* it is shut */ }); return { ...out, wrong: { error: look.files.length ? `Gone: ${said.gone.join(', ')}` : 'No file' } }; }
  try { return { ...out, data: await ask<T>(held, job, stop) }; } catch (e) { if (e instanceof No) return { ...out, wrong: e.wrong }; throw e; }
}
