// What an app may do in a file or folder the owner picked for it in the system's own dialog. The desk opens each file for it; neither its page nor its server part ever has the path, only the name its manifest gave the place.
// The wall: a name in the folder is its parts, none of them hidden, "..", or able to pass for another; and the system opens the whole path with no link in any part of it (O_NOFOLLOW_ANY). It asks that at the
// opening itself, so a link put there in between is refused too. A file with a second name (a hard link), another disk hung in the folder and what is no plain file are refused.
// macOS alone has that way to open: on another system nothing is chosen, and so nothing is read.
import { constants as C } from 'node:fs';
import type { Stats } from 'node:fs';
import { lstat, open, readdir, realpath, stat } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { basename, join, sep } from 'node:path';
import { FILES, fileOnly, partOf, partsOf } from './app-rules.ts';

// ino: of a folder; another one that later stands at this path is not what was picked. A file is known by its path: a program that saves it anew makes a new one.
export interface Place { path: string; kind: 'file' | 'folder'; ino: number }
export interface Entry { name: string; kind: 'file' | 'folder'; size: number; changed: number }
export { partsOf } from './app-rules.ts';
export const LIMITS = FILES;
const NO_LINK = 0x20000000;   // O_NOFOLLOW_ANY of macOS, which Node does not name
const RUNS = /\.(app|command|tool|terminal|scpt|scptd|applescript|workflow|action|jar|pkg|mpkg|dmg|mobileconfig|webloc|fileloc|inetloc|url|desktop|prefpane|plugin|bundle|kext|service|shortcut)$/i;   // what a double click would start or be led by
const no = (why: string): never => { throw new Error(why); };
const inside = (p: string, dir: string): boolean => p === dir || p.startsWith(dir.endsWith(sep) ? dir : dir + sep);

// The disk's words for the app, with no path in them
const plainly = (e: NodeJS.ErrnoException): Error => (!e.code ? e : new Error(e.code === 'ELOOP' ? 'A link leads out of it' : e.code === 'ENOENT' || e.code === 'ENOTDIR' ? 'It is not there' : e.code === 'EPERM' || e.code === 'EACCES' ? 'This Mac does not let the desk in there' : e.code === 'EISDIR' ? 'That is a folder' : e.code === 'ENOSPC' ? 'The disk is full' : 'The disk refused it'));

// home: the owner's. shut: folders of the Bakery's own, never picked. between: a check's own moment, after what was looked at and before it is opened.
export function filesDoor(o: { home: string; shut: () => string[]; platform?: string; between?: () => void | Promise<void> }) {
  const mac = (o.platform ?? process.platform) === 'darwin';
  const using = async <T>(path: string, flags: number, go: (f: FileHandle, s: Stats) => Promise<T>): Promise<T> => {
    if (!mac) no('Files need macOS for now'); await o.between?.();
    let f: FileHandle | undefined; try { f = await open(path, flags | NO_LINK | C.O_NONBLOCK, 0o600); return await go(f, await f.stat()); } catch (e) { throw plainly(e as NodeJS.ErrnoException); } finally { await f?.close(); }
  };
  // The folder picked, still the same one; then what is asked for in it, on the same disk.
  const root = (p: Place) => using(p.path, C.O_RDONLY, async (_f, s) => (p.kind === 'folder' ? s.isDirectory() && s.ino === p.ino : s.isFile()) ? s : no('It is not where it was: choose it again'));
  const within = async <T>(p: Place, path: unknown, flags: number, go: (f: FileHandle, s: Stats) => Promise<T>): Promise<T> => {
    const parts = partsOf(path); if (p.kind === 'file') fileOnly(parts); const r = await root(p);
    return using(join(p.path, ...parts), flags, async (f, s) => { if (s.dev !== r.dev) no('That is on another disk'); return go(f, s); });
  };
  const plain = (s: Stats) => { if (s.isDirectory()) no('That is a folder'); if (!s.isFile()) no('That is no plain file'); if (s.nlink > 1) no('This file has a second name elsewhere'); };
  const entry = (name: string, s: Stats): Entry => ({ name, kind: s.isDirectory() ? 'folder' : 'file', size: s.isDirectory() ? 0 : s.size, changed: Math.round(s.mtimeMs) });
  // A folder by its number and not its path, so what is listed is what was opened. A disk that knows no numbers (exFAT, a network share) is not taken.
  const byNumber = (s: Stats) => `/.vol/${s.dev}/${s.ino}`;

  return {
    // What the owner picked, as a place to keep; or why it cannot be one.
    async choose(from: string, kind: Place['kind']): Promise<Place> {
      if (!mac) no('Files need macOS for now'); const path = await realpath(from).catch(() => no('It is not there')), home = await realpath(o.home), s = await stat(path);
      if (kind === 'folder' ? !s.isDirectory() : !s.isFile()) no(kind === 'folder' ? 'Not a folder' : 'Not a file');
      if (path === sep || inside(home, path)) no('That holds your whole home folder: pick a folder in it');
      const rest = inside(path, home) ? path.slice(home.length + 1).split(sep) : /^\/Volumes\/[^/]/.test(path) ? path.split(sep).slice(2) : no('Pick something in your home folder or on another disk');
      if (rest.some((x) => x.startsWith('.')) || (inside(path, home) && rest[0]!.toLowerCase() === 'library' && !(/^(Mobile Documents|CloudStorage)$/.test(rest[1] ?? '') && rest.length > 2))) no('That is for the system and its programs');
      for (const d of o.shut()) { const x = await realpath(d).catch(() => d); if (inside(path, x) || inside(x, path)) no('That holds the Bakery’s own files'); }
      const p: Place = { path, kind, ino: s.ino }; await root(p); if (kind === 'file') await within(p, '', C.O_RDONLY, async (_f, x) => plain(x)); else await readdir(byNumber(s)).catch((e) => { throw e.code === 'EPERM' || e.code === 'EACCES' ? plainly(e) : new Error('This kind of disk cannot be walled in'); });
      return p;
    },
    async list(p: Place, path?: unknown): Promise<{ entries: Entry[]; more: boolean }> {
      if (p.kind === 'file') return within(p, path, C.O_RDONLY, async (_f, s) => ({ entries: [entry(basename(p.path), s)], more: false }));
      return within(p, path, C.O_RDONLY | C.O_DIRECTORY, async (_f, s) => {
        const at = byNumber(s), all = (await readdir(at, { withFileTypes: true })).filter((e) => (e.isFile() || e.isDirectory()) && !e.name.startsWith('.')).map((e) => e.name).sort(), entries: Entry[] = [];
        for (const name of all.slice(0, LIMITS.list)) { const x = await lstat(`${at}/${name}`).catch(() => null); if (x && (x.isFile() && x.nlink === 1 || x.isDirectory()) && x.dev === s.dev) entries.push(entry(name, x)); }
        return { entries, more: all.length > LIMITS.list };
      });
    },
    // from, size: a part of a big one
    async read(p: Place, path: unknown, q: { from?: unknown; size?: unknown; bytes?: unknown }): Promise<{ size: number; changed: number; body: string }> {
      const part = partOf(q);
      return within(p, path, C.O_RDONLY, async (f, s) => {
        plain(s); const { from, n } = part(s.size);
        const b = Buffer.alloc(n); let got = 0; while (got < n) { const { bytesRead } = await f.read(b, got, n - got, from + got); if (!bytesRead) break; got += bytesRead; }
        return { size: s.size, changed: Math.round(s.mtimeMs), body: b.subarray(0, got).toString(q.bytes === true ? 'base64' : 'utf8') };
      });
    },
    // Into the file as it stands and not a new one put in its place: a move follows links in the path, and Node has no other. was: the time it was read at; add: at its end.
    async write(p: Place, path: unknown, q: { body?: unknown; bytes?: unknown; add?: unknown; was?: unknown }, ended?: AbortSignal): Promise<{ size: number; changed: number }> {
      if (typeof q.body !== 'string') return no('Nothing to write'); const b = Buffer.from(q.body, q.bytes === true ? 'base64' : 'utf8'); if (b.length > LIMITS.write) no('Too big at once: write it in parts');
      const name = partsOf(path).at(-1) ?? (p.kind === 'file' ? basename(p.path) : no('Which file?')); if (RUNS.test(name)) no('No file that starts a program');
      return within(p, path, C.O_RDWR | (p.kind === 'folder' && q.was === undefined ? C.O_CREAT : 0), async (f, s) => {
        plain(s); if (s.mode & 0o111) no('No file that starts a program'); if (q.was !== undefined && q.was !== Math.round(s.mtimeMs)) no('It was changed since'); ended?.throwIfAborted();
        const at = q.add === true ? s.size : 0; for (let n = 0; n < b.length;) n += (await f.write(b, n, b.length - n, at + n)).bytesWritten; await f.truncate(at + b.length);
        const x = await f.stat(); return { size: x.size, changed: Math.round(x.mtimeMs) };
      });
    },
  };
}
export type FilesDoor = ReturnType<typeof filesDoor>;
