// Sounds, videos, pictures and pdf files for the page: /live/media (server.ts). A file is streamed from the disk, whole or the part that was asked for (Range), so a player can jump in it and a long one is never in memory.
// All of it is untrusted. What it is, its first bytes say and nothing else; one of an unknown kind is not shown. A pdf never goes to the browser's own viewer: its pages are drawn here as pictures (pdf-page.jxa), so nothing in it can run in the desk's page.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { mkdtemp, open, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { HEAD, kindOf, PICTURE_POLICY } from './picture-kind.ts';

// An open file, or the bytes of one from another machine. tag names this very content.
export interface Held { type: string; size: number; tag: string; file?: FileHandle; data?: Buffer }
export const shut = async (m: Held): Promise<void> => { await m.file?.close().catch(() => { /* it is shut */ }); };

// O_NOFOLLOW_ANY: the system refuses a path that has a symlink anywhere in it, so nothing can be put in the way between the look at the real path and the opening. O_NONBLOCK: a pipe with a media name does not hold the desk.
const STRICT = constants.O_RDONLY | constants.O_NONBLOCK | (process.platform === 'darwin' ? 0x20000000 : constants.O_NOFOLLOW);
// A file by its real path, which must lie in one of the roots. any: a kind this does not know is given too, with type ''.
export async function openMedia(path: string, roots: string[], any = false): Promise<Held | null> {
  const at = await realpath(path).catch(() => ''), in_ = (await Promise.all(roots.filter(Boolean).map((r) => realpath(r).catch(() => '')))).filter(Boolean);
  if (!at || !in_.some((r) => at.startsWith(r.endsWith(sep) ? r : r + sep))) return null;
  const file = await open(at, STRICT).catch(() => null); if (!file) return null;
  try {
    const s = await file.stat(); if (!s.isFile()) { await file.close(); return null; }
    const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD), 0, HEAD, 0), type = kindOf(buffer.subarray(0, bytesRead));
    if (!type && !any) { await file.close(); return null; }
    return { type, size: s.size, tag: `${s.dev.toString(36)}-${s.ino.toString(36)}-${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}`, file };
  } catch (e) { await file.close(); throw e; }
}
export function bytesMedia(data: Buffer, any = false): Held | null {
  const type = kindOf(data); return type || any ? { type, size: data.length, tag: createHash('sha256').update(data).digest('hex').slice(0, 32), data } : null;
}

// What a Range header asks for: from and to (both included), 'no' when nothing of it is there, null for the whole file. Several ranges at once are answered with the whole file, as the rules allow.
export function rangeOf(header: string | undefined, size: number): { from: number; to: number } | 'no' | null {
  const m = /^bytes=\s*(\d{0,15})\s*-\s*(\d{0,15})\s*$/.exec(header ?? ''); if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) { const n = Math.min(Number(m[2]), size); return n ? { from: size - n, to: size - 1 } : 'no'; }
  const from = Number(m[1]), to = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (m[2] && Number(m[2]) < from) return null;   // no range at all: as if none was asked
  return from < size ? { from, to } : 'no';
}

const nameOf = (s: string) => encodeURIComponent((s.split('/').pop() || 'file').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 150)).replace(/['()*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const SAFE = { 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': PICTURE_POLICY };
// The answer, and the file is shut after it. name: what it is saved as. save: it is a download, whatever it is; so is a pdf, and what is of no known kind.
export async function giveMedia(req: IncomingMessage, res: ServerResponse, m: Held, o: { name: string; save?: boolean }): Promise<void> {
  try {
    const tag = `"${m.tag}"`, if_ = req.headers['if-range'], part = if_ === undefined || if_ === tag ? rangeOf(req.headers.range, m.size) : null;
    const down = o.save || !m.type || m.type === 'application/pdf';
    const head = { ...SAFE, 'Content-Type': o.save || !m.type ? 'application/octet-stream' : m.type, 'Accept-Ranges': 'bytes', ETag: tag, ...(down ? { 'Content-Disposition': `attachment; filename*=UTF-8''${nameOf(o.name)}` } : {}) };
    if (part === 'no') { res.writeHead(416, { ...head, 'Content-Range': `bytes */${m.size}`, 'Content-Length': '0' }); res.end(); return; }
    if (!part && req.headers['if-none-match'] === tag) { res.writeHead(304, { ...SAFE, ETag: tag }); res.end(); return; }
    const { from, to } = part ?? { from: 0, to: m.size - 1 }, most = to - from + 1;
    res.writeHead(part ? 206 : 200, { ...head, 'Content-Length': String(most), ...(part ? { 'Content-Range': `bytes ${from}-${to}/${m.size}` } : {}) });
    if (m.data) { await new Promise<void>((done) => { res.on('close', done); res.end(m.data!.subarray(from, to + 1), () => done()); }); return; }
    // read as fast as the player takes it, and no further once it went away
    for (let at = from; at <= to && !res.destroyed;) {
      const want = Math.min(262144, to + 1 - at), { buffer, bytesRead } = await m.file!.read(Buffer.allocUnsafe(want), 0, want, at);
      if (!bytesRead) { res.destroy(); return; }   // the file grew shorter meanwhile: an answer cut off is seen as one
      at += bytesRead;
      if (!res.write(buffer.subarray(0, bytesRead))) await new Promise<void>((go) => { const on = () => { res.off('drain', on); res.off('close', on); go(); }; res.on('drain', on); res.on('close', on); if (res.destroyed) on(); });
    }
    if (!res.destroyed) res.end();
  } catch (e) { if (!res.headersSent) throw e; res.destroy(); } finally { await shut(m); }
}

// ---- a pdf's page as a picture. At most two are drawn at once and the last ones are kept.
export const PAGE_WIDTH = 1400;
const drawn = new Map<string, Promise<{ data: Buffer; pages: number }>>();
let busy = 0; const line: (() => void)[] = [];
const turn = async <T>(work: () => Promise<T>): Promise<T> => { if (busy >= 2) await new Promise<void>((go) => { line.push(go); }); else busy++; try { return await work(); } finally { const next = line.shift(); if (next) next(); else busy--; } };
// The drawer reads the open file it is given and no path; it has no network and can write in its own folder only. Inside another fence there can be no second one (71): then that fence holds it.
const run = (file: FileHandle, page: number, dir: string, own: boolean) => new Promise<{ code: number; out: string }>((done) => {
  const args = ['-l', 'JavaScript', join(import.meta.dirname, 'pdf-page.jxa'), '/dev/fd/0', String(page), String(PAGE_WIDTH), join(dir, 'page.png')];
  const rules = `(version 1)(allow default)(deny network*)(deny file-write*)(allow file-write* (subpath ${JSON.stringify(dir)}) (literal "/dev/null"))`;
  const p = spawn(own ? '/usr/bin/sandbox-exec' : '/usr/bin/osascript', own ? ['-p', rules, '/usr/bin/osascript', ...args] : args, { stdio: [file.fd, 'pipe', 'ignore'], timeout: 20000, killSignal: 'SIGKILL', env: { PATH: '/usr/bin:/bin', TMPDIR: dir } });
  let out = ''; p.stdout!.on('data', (c) => { out += c; }); p.on('error', () => done({ code: -1, out: '' })); p.on('close', (code) => done({ code: code ?? -1, out: out.trim() }));
});
const draw = (m: Held, page: number) => turn(async () => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'pdf-'))); let mine: FileHandle | null = null;
  try {
    if (!m.file) { const f = join(dir, `${randomUUID()}.pdf`); await writeFile(f, m.data!, { mode: 0o600 }); mine = await open(f, 'r'); }
    const file = m.file ?? mine!; let r = await run(file, page, dir, true);
    if (r.code === 71) r = await run(file, page, dir, false);
    const pages = r.code === 0 ? Number(r.out) || 0 : 0; if (!pages) throw new Error('This PDF cannot be drawn');
    return { data: await readFile(join(dir, 'page.png')), pages };
  } finally { await mine?.close(); await rm(dir, { recursive: true, force: true }); }
});
export async function givePage(res: ServerResponse, m: Held, page: number): Promise<void> {
  try {
    const key = `${m.tag} ${page}`; let p = drawn.get(key);
    if (!p) { drawn.set(key, p = draw(m, page)); p.catch(() => drawn.delete(key)); while (drawn.size > 12) drawn.delete(drawn.keys().next().value!); }
    const got = await p.catch(() => null); if (!got) { res.writeHead(422, { ...SAFE, 'Content-Type': 'application/json' }); res.end('{"error":"This PDF cannot be drawn"}'); return; }
    const { data, pages } = got;
    res.writeHead(200, { ...SAFE, 'Content-Type': 'image/png', 'Content-Length': String(data.length), 'X-Pages': String(pages) }); res.end(data);
  } finally { await shut(m); }
}
