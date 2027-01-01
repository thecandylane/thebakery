// One file that holds an app or a preset (<name>.bakery), so one person can hand it to another. It is plain JSON: { "bakery": 1, "kind": "app" | "preset", "files": [{ "path", "text" } | { "path", "b64" }] }.
// It is read as strictly as a manifest: a word that is not known, a path that leads out, a file that is there twice or one too many is refused, and then nothing of it is written.
// What an app kept, its rights, its sign-ins, addresses and picked places are in other files of the desk (apps.ts) and never in its folder, so they are never in here either.
import { constants } from 'node:fs';
import { mkdir, open, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export type Kind = 'app' | 'preset';
export interface Packed { kind: Kind; files: Map<string, Buffer> }
export const END = '.bakery', MOST = { app: { files: 200, bytes: 10_000_000 }, preset: { files: 1000, bytes: 20_000_000 } } as const;
export const MOST_TEXT = 28_000_000;   // of the file itself: base64 is a third longer than what it holds
const no = (why: string): never => { throw new Error(why); };
const NOT_A_NAME = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;   // names Windows keeps for itself

export const pathOk = (p: unknown): p is string => typeof p === 'string' && p.length > 0 && p.length <= 200 && p.split('/').length <= 8 && p.split('/').every((x) => /^[\w-][\w. -]*$/.test(x) && !/[. ]$/.test(x) && !NOT_A_NAME.test(x));
const only = (o: object, keys: string[]) => { for (const k of Object.keys(o)) if (!keys.includes(k)) no(`"${k.slice(0, 40)}" is not known in this file`); };

export function readPack(raw: string, want?: Kind): Packed {
  if (raw.length > MOST_TEXT) no('The file is too big');
  let v: any; try { v = JSON.parse(raw); } catch { no('This is not a .bakery file'); }
  if (!v || typeof v !== 'object' || Array.isArray(v) || v.bakery === undefined || !Array.isArray(v.files)) no('This is not a .bakery file');
  only(v, ['bakery', 'kind', 'files']); if (v.bakery !== 1) no('This file needs a newer Bakery');
  if (v.kind !== 'app' && v.kind !== 'preset') no('This is not a .bakery file');
  const kind = v.kind as Kind; if (want && kind !== want) no(kind === 'preset' ? 'This file is a preset, not an app' : 'This file is an app, not a preset');
  const most = MOST[kind], files = new Map<string, Buffer>(), seen = new Set<string>(), folders = new Set<string>(); let size = 0;
  if (!v.files.length) no('The file is empty'); if (v.files.length > most.files) no(`More than ${most.files} files`);
  for (const f of v.files) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) no('This is not a .bakery file'); only(f, ['path', 'text', 'b64']);
    if (!pathOk(f.path)) no(`"${String(f.path).slice(0, 60)}" is no path inside an app`);
    if ((typeof f.text === 'string') === (typeof f.b64 === 'string')) no(`${f.path} has no content`);
    if (f.b64 !== undefined && (f.b64.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(f.b64))) no(`${f.path} is not readable`);
    const data = f.text !== undefined ? Buffer.from(f.text, 'utf8') : Buffer.from(f.b64, 'base64'); if ((size += data.length) > most.bytes) no(`More than ${most.bytes / 1e6} MB`);
    const low = f.path.toLowerCase(), up = low.split('/'); if (seen.has(low)) no(`${f.path} is in it twice`); seen.add(low);   // a Mac's disk takes A and a for one name
    while (up.pop() && up.length) folders.add(up.join('/'));
    files.set(f.path, data);
  }
  for (const f of folders) if (seen.has(f)) no(`"${f}" is a file and a folder`);
  return { kind, files };
}

export function writePack(kind: Kind, files: Map<string, Buffer>): string {
  const list = [...files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, data]) => { const text = data.toString('utf8'); return Buffer.from(text, 'utf8').equals(data) ? { path, text } : { path, b64: data.toString('base64') }; });
  const out = JSON.stringify({ bakery: 1, kind, files: list }, null, 1); readPack(out, kind); return out;   // what we write, we can read
}

// Into a folder that is new and ours: each file is made, never written over, so nothing in it can be a way to another place.
export async function unpack(files: Map<string, Buffer>, to: string): Promise<void> {
  await mkdir(to, { recursive: true, mode: 0o700 });
  for (const [path, data] of files) { const at = join(to, path); await mkdir(dirname(at), { recursive: true, mode: 0o700 }); await writeFile(at, data, { mode: 0o600, flag: 'wx' }); }
}

// The files of a folder. Hidden ones stay out (.env, .git); a link or a name that would not go in is said, so nobody hands on half an app.
// mine: words of this machine that nobody else is to read, such as the path of the home folder. A file that holds one is named.
export async function gather(from: string, mine: string[] = [], at = '', out = new Map<string, Buffer>()): Promise<Map<string, Buffer>> {
  for (const e of await readdir(join(from, at), { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const path = at ? `${at}/${e.name}` : e.name;
    if (e.isDirectory()) { await gather(from, mine, path, out); continue; }
    if (!e.isFile()) no(`${path} is a link or no plain file`); if (!pathOk(path)) no(`Give ${path} a plain name first`);
    if (out.size >= MOST.app.files) no(`More than ${MOST.app.files} files`);
    const f = await open(join(from, path), constants.O_RDONLY | constants.O_NOFOLLOW);
    try { if ((await f.stat()).size > MOST.app.bytes) no(`More than ${MOST.app.bytes / 1e6} MB`); out.set(path, await f.readFile()); } finally { await f.close(); }
    const data = out.get(path)!; if (mine.some((w) => w.length > 3 && data.includes(w))) no(`${path} holds a path of this machine. Take it out first`);
  }
  return out;
}
