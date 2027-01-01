import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
// A picture as a PNG, for a file that takes no WebP. null: it cannot be made one.
export async function asPng(b: Buffer, sips = '/usr/bin/sips'): Promise<Buffer | null> {
  let dir = ''; try { dir = await mkdtemp(join(tmpdir(), 'bakery-png-')); const from = join(dir, 'source'), to = join(dir, 'out.png'); await writeFile(from, b, { mode: 0o600 }); await run(sips, ['-s', 'format', 'png', from, '--out', to], { timeout: 10000, killSignal: 'SIGKILL' }); return await readFile(to); } catch { return null; } finally { if (dir) await rm(dir, { recursive: true, force: true }).catch(() => { /* the system empties its own folder */ }); }
}
// A picture at the width of the phone. An agent made it, so only the system's own converter reads it, and one that cannot be made smaller goes as it was.
export async function phonePicture(p: { type: string; data: Buffer }, width: number, sips = '/usr/bin/sips'): Promise<{ type: string; data: Buffer }> {
  if (!/^image\/(?:jpeg|png|webp|gif)$/.test(p.type)) return p;   // vector pictures already scale to the screen
  let dir = '';
  try {
    dir = await mkdtemp(join(tmpdir(), 'bakery-phone-picture-'));
    const source = join(dir, 'source'), target = join(dir, 'small'), format = p.type === 'image/jpeg' ? 'jpeg' : 'png', limit = { timeout: 10000, killSignal: 'SIGKILL' } as const;
    await writeFile(source, p.data, { mode: 0o600 });
    const info = await run(sips, ['-g', 'pixelWidth', source], limit), pixels = Number(/pixelWidth: (\d+)/.exec(info.stdout)?.[1]);
    if (!pixels || pixels <= width) return p;
    await run(sips, ['--resampleWidth', String(width), '-s', 'format', format, source, '--out', target], limit);
    const data = await readFile(target);
    return data.length ? { type: `image/${format}`, data } : p;
  } catch { return p; } finally { if (dir) await rm(dir, { recursive: true, force: true }).catch(() => { /* the system empties its own folder */ }); }
}
