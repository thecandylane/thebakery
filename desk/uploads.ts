// What the owner attaches: each file is a copy in DATA/uploads/<id>/, written as its bytes come and never held whole. A message names it by its id.
// While it was not sent it has a mark, an empty file DATA/unsent/<id>. The mark is there before the first byte and goes before the message does, so a copy with a mark was never sent
// and may be removed; one without a mark (every copy from before the marks too) is never touched.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, open, readdir, rm, stat, statfs, writeFile } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import { basename, join } from 'node:path';
import { size } from '../client/units.ts';

const LEFT = 5e9, LOOK = 256e6, AGE = 48 * 36e5;   // what stays free on the disk, after how many bytes that is looked at again, and how long one that is not sent is kept
const word = (v: unknown, max: number): string => (typeof v === 'string' && v.trim() && v.length <= max ? v : '');

export function uploadsIn(data: string) {
  const dir = join(data, 'uploads'), marks = join(data, 'unsent'), files = new Map<string, object>(), coming = new Set<string>();   // files: by the names the server gave out, also what never was a copy here (server.ts)
  const mark = (id: string) => writeFile(join(marks, id), '', { mode: 0o600 }), marked = (id: string) => files.has(id) && existsSync(join(marks, id));
  const remove = async (id: string) => { files.delete(id); await rm(join(dir, id), { recursive: true, force: true }); await rm(join(marks, id), { force: true }); };
  const room = async (need: number) => {
    const s = await statfs(dir), free = s.bavail * s.bsize;
    if (free - need < LEFT) throw new Error(`Not enough room on the disk: ${size(need)} to come, ${size(free)} free, and ${size(LEFT)} must stay free`);
  };
  async function keep(named: unknown, type: unknown, long: number, from: AsyncIterable<Buffer> | Iterable<Buffer>, there = () => true): Promise<{ id: string; name: string }> {
    if (!word(named, 200)) throw new Error('no name');
    const name = basename(named as string).replace(/[\u0000-\u001f/\\:]/g, '_') || 'file', id = randomUUID(), path = join(dir, id, name); let got = 0, look = LOOK;
    coming.add(id);
    try {
      await mkdir(marks, { recursive: true, mode: 0o700 }); await mark(id);
      await mkdir(join(dir, id), { recursive: true, mode: 0o700 }); await room(long);
      const f = await open(path, 'wx', 0o600);
      try { await f.writeFile((async function* () { for await (const c of from) { got += c.length; if (got > look) { look += LOOK; await room(long - got); } yield c; } })()); } finally { await f.close(); }
      if (got !== long || !there()) throw new Error('It did not arrive whole');
      files.set(id, { type: 'uploaded_file', id, fileName: name, mimeType: word(type, 100) || 'application/octet-stream', size: got, path });
      return { id, name };
    } catch (e) { await remove(id); throw e; } finally { coming.delete(id); }
  }
  return {
    files,
    whole: (name: unknown, type: unknown, bytes: Buffer) => keep(name, type, bytes.length, [bytes]),
    // The body of a request, as it comes. The request is not ended here when there is no room: the answer still has to go out on it.
    async stream(name: unknown, type: unknown, req: IncomingMessage) {
      const long = Number(req.headers['content-length'] ?? NaN); if (!Number.isSafeInteger(long)) throw new Error('It does not say how long it is');
      return keep(name, type, long, req.iterator({ destroyOnReturn: false }), () => !req.socket.destroyed);
    },
    // A message goes out with these: from now on they are kept. Those that had a mark come back, for back() when the message was refused.
    async sent(ids: unknown): Promise<string[]> { const l = (Array.isArray(ids) ? ids.map(String) : []).filter(marked); for (const id of l) await rm(join(marks, id), { force: true }); return l; },
    async back(ids: string[]): Promise<void> { for (const id of ids) await mark(id); },
    async drop(id: string): Promise<void> { if (marked(id)) await remove(id); },   // taken off the message
    // One that an earlier run of the server left can be sent no more, since its name went with that run; and one that waited too long.
    async sweep(): Promise<void> {
      for (const id of await readdir(marks).catch(() => [])) {
        if (!/^[0-9a-f-]{36}$/.test(id) || coming.has(id)) continue;
        if (!files.has(id) || Date.now() - await stat(join(marks, id)).then((s) => s.mtimeMs, () => Date.now()) > AGE) await remove(id);
      }
    },
  };
}
