// What the owner attached to a message and the timeline does not keep: Paseo writes down the words and the pictures, and drops files, issues and texts (0.22.3, 0.23.2). The desk says it here before it sends, so a program
// that takes the chat over has it too (past.ts). A file is named by its path, where the copy that was sent stays (uploads.ts); a text is kept itself. One file for each message, in the engine's home, which no fence opens.
// It stays when the chat is archived, since that chat can come back.
import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, open, readdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { basename, extname, join, sep } from 'node:path';
import type { Sent, SentOf } from './past.ts';

const ok = (id: string) => /^[A-Za-z0-9_-]{1,200}$/.test(id), dirOf = (home: string, chat: string) => join(home, 'bakery-fence', 'sent', chat);
export async function keepSent(home: string, chat: string, msg: string, list: Sent[]): Promise<void> {
  if (!ok(chat) || !ok(msg)) throw new Error('No such chat');
  const dir = dirOf(home, chat), to = join(dir, `${msg}.json`); await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(to + '.new', JSON.stringify(list), { mode: 0o600 }); await rename(to + '.new', to);
}
// A list that cannot be read is an error and not an empty one: whoever asks tries again.
export async function sentOf(home: string, chat: string): Promise<SentOf> {
  if (!ok(chat)) return {};
  const dir = dirOf(home, chat), names = await readdir(dir).catch((e) => { if (e.code === 'ENOENT') return []; throw e; });
  return Object.fromEntries(await Promise.all(names.filter((n) => n.endsWith('.json')).map(async (n) => [n.slice(0, -5), JSON.parse(await readFile(join(dir, n), 'utf8'))])));
}
// A fence shuts the folders those files lie in, so a chat behind one gets a copy in its space's own temporary folder. The name is new and is made here, so nothing in there can lead the copy elsewhere.
const STRICT = constants.O_RDONLY | constants.O_NONBLOCK | (process.platform === 'darwin' ? 0x20000000 : constants.O_NOFOLLOW);
// Only out of the folders that hold what was attached (dirs): a program that made up a message with a picture gets no other file by it. Any other path is given as it is, and the fence decides.
export async function copyIn(path: string, tmp: string, dirs: string[]): Promise<string> {
  const at = await realpath(path).catch(() => ''), homes = await Promise.all(dirs.map((d) => realpath(d).catch(() => ''))); if (!at) throw new Error('That file is gone');
  if (!homes.some((h) => h && at.startsWith(h + sep))) return path;
  const from = await open(at, STRICT).catch(() => null); if (!from) throw new Error('That file is gone');
  try {
    const s = await from.stat(); if (!s.isFile()) throw new Error('That is no file'); if (s.size > 1e9) throw new Error('That file is over 1 GB');
    const ext = extname(basename(path)), to = join(tmp, `sent-${randomBytes(8).toString('hex')}${/^\.[A-Za-z0-9]{1,10}$/.test(ext) ? ext : ''}`);
    const out = await open(to, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (process.platform === 'darwin' ? 0x20000000 : constants.O_NOFOLLOW), 0o600);
    try { for (const b = Buffer.allocUnsafe(1 << 20); ;) { const { bytesRead } = await from.read(b, 0, b.length, null); if (!bytesRead) break; await out.writeFile(b.subarray(0, bytesRead)); } } finally { await out.close(); }
    return to;
  } finally { await from.close(); }
}
// A picture the desk made for a chat (bakery_board, bakery_slides, bakery_3d, bakery_design) goes the same way: the answer begins with it and gets its path instead. Any other answer stays as it is.
export async function pictureIn(text: string, tmp: string): Promise<string> {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)(?=\n|$)/.exec(text); if (!m) return text; await mkdir(tmp, { recursive: true, mode: 0o700 });
  const to = join(tmp, `board-${randomBytes(8).toString('hex')}.png`), out = await open(to, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (process.platform === 'darwin' ? 0x20000000 : constants.O_NOFOLLOW), 0o600);
  try { await out.writeFile(Buffer.from(m[1]!, 'base64')); } finally { await out.close(); } return to + text.slice(m[0].length);
}
