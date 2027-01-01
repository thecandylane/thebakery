// What a chat hands to the owner: bakery_output copies a file of the chat's own space into the engine's home and writes it in that chat's book.
// A copy, so the card shows what was handed over, also after the file is written anew, its work tree is gone or the Mac was started again. It goes when the chat is archived, as its pictures do.
import { randomBytes } from 'node:crypto';
import { constants, rmSync } from 'node:fs';
import { mkdir, open, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

const MOST = 1e9, ALL = 3e9, COUNT = 100;   // one file; all of a chat, and how many: the oldest go
export interface Output { id: string; at: number; name: string; text: string; size: number; from: string }   // from: where the file lay
const okChat = (chat: string) => /^[A-Za-z0-9_-]{1,200}$/.test(chat);   // it becomes a folder name
const dirOf = (home: string, chat: string) => join(home, 'bakery-fence', 'outputs', chat);
const bookOf = async (dir: string): Promise<Output[]> => { try { const l = JSON.parse(await readFile(join(dir, 'book.json'), 'utf8')); return Array.isArray(l) ? l : []; } catch { return []; } };
const bare = (s: unknown, most: number) => String(s ?? '').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most);
// macOS O_NOFOLLOW_ANY: no symlink anywhere in the path, so none can be put in between the look at the real path and the opening. O_NONBLOCK: a pipe does not hold the engine.
const STRICT = constants.O_RDONLY | constants.O_NONBLOCK | (process.platform === 'darwin' ? 0x20000000 : constants.O_NOFOLLOW);

let last: Promise<unknown> = Promise.resolve();   // one at a time: two calls of a chat do not write over each other's book
export function output(home: string, me: { id: string; cwd: string }, space: string, o: { file: string; text: string }): Promise<string> {
  const p = last.then(() => put(home, me, space, o)); last = p.catch(() => {}); return p;
}
// A file of the chat's own space, copied to a place of the engine's. Of one that is refused nothing is left.
export async function copyIn(me: { cwd: string }, space: string, given: string, to: string, most: number): Promise<{ at: string; size: number }> {
  if (!given || given.includes('\0')) throw new Error('A file'); const over = `That file is over ${most >= 1e9 ? `${most / 1e9} GB` : `${most / 1e6} MB`}`;
  const at = await realpath(resolve(isAbsolute(given) ? given : join(me.cwd, given))).catch(() => ''), root = await realpath(space).catch(() => '');
  if (!at) throw new Error('No such file'); if (!root || !at.startsWith(root.endsWith('/') ? root : root + '/')) throw new Error('That file is outside this space');
  const from = await open(at, STRICT).catch(() => null); if (!from) throw new Error('No such file');
  try {
    const s = await from.stat(); if (!s.isFile()) throw new Error('That is no file'); if (!s.size) throw new Error('That file is empty'); if (s.size > most) throw new Error(over);
    await mkdir(dirname(to), { recursive: true, mode: 0o700 });
    const out = await open(to, 'wx', 0o600); let size = 0;
    try {
      for (const b = Buffer.allocUnsafe(1 << 20); ;) { const { bytesRead } = await from.read(b, 0, b.length, size); if (!bytesRead) break; size += bytesRead; if (size > most) throw new Error(over); await out.writeFile(b.subarray(0, bytesRead)); }
    } catch (e) { await rm(to, { force: true }); throw e; } finally { await out.close(); }
    return { at, size };
  } finally { await from.close(); }
}
async function put(home: string, me: { id: string; cwd: string }, space: string, o: { file: string; text: string }): Promise<string> {
  const given = String(o.file ?? ''), text = bare(o.text, 300); if (!okChat(me.id)) throw new Error('No such chat');
  if (!given || given.includes('\0')) throw new Error('A file'); if (!text) throw new Error('One line of text about the file');
  const dir = dirOf(home, me.id), id = 'out-' + randomBytes(8).toString('hex'), to = join(dir, id), { at, size } = await copyIn(me, space, given, to, MOST);
  try {
    const name = bare(basename(at), 150) || 'file', all = [{ id, at: Date.now(), name, text, size, from: at }, ...await bookOf(dir)], keep: Output[] = []; let sum = 0;
    for (const x of all) { sum += x.size; if (keep.length < COUNT && (sum <= ALL || !keep.length)) keep.push(x); }
    const tmp = join(dir, 'book.new'); await writeFile(tmp, JSON.stringify(keep), { mode: 0o600 }); await rename(tmp, join(dir, 'book.json'));
    for (const x of all) if (!keep.includes(x)) await rm(join(dir, x.id), { force: true });
    return `${id} ${size} ${name}\n${text}`;   // the desk makes the card of this (paseo-link.ts)
  } catch (e) { await rm(to, { force: true }); throw e; }
}
// Newest first, and the folder that holds the copies, each under its id.
export async function outputsOf(home: string, chat: string): Promise<{ dir: string; list: Output[] }> {
  if (!okChat(chat)) return { dir: '', list: [] };
  const dir = dirOf(home, chat); return { dir, list: await bookOf(dir) };
}
export function forgetOutputs(home: string, chat: string): void { if (okChat(chat)) try { rmSync(dirOf(home, chat), { recursive: true, force: true }); } catch { /* already gone */ } }
