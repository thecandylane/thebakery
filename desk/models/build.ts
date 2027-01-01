// What 3D loads, made once and kept in the repository: cd desk/models && bun install --ignore-scripts --frozen-lockfile && bun build.ts
//   client/vendor/manifold/manifold.js, .wasm   Manifold, as it comes in the package: it joins bodies and cuts holes. The window and the desk use the same files
//   client/vendor/manifold/letters.json         the outlines of Arimo bold, for letters that stand up as bodies: of each its width, then its curves (M, L and Q with points, up is up)
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import opentype from 'opentype.js';
import { decompress } from 'wawoff2';

const here = import.meta.dir, out = join(here, '../../client/vendor/manifold'), from = join(here, 'node_modules');
for (const f of ['manifold.js', 'manifold.wasm', 'LICENSE']) copyFileSync(join(from, 'manifold-3d', f), join(out, f === 'LICENSE' ? 'LICENSE.txt' : f));
const USED = (u: number) => (u >= 32 && u < 0x250) || (u >= 0x370 && u < 0x460) || (u >= 0x2010 && u < 0x2045) || u === 0x20ac || u === 0x2122;   // what people here write: Latin, Greek, Cyrillic
const glyphs: Record<string, [number, string]> = {}; let em = 0;
for (const part of ['latin', 'latin-ext', 'greek', 'cyrillic']) {
  const b = await decompress(readFileSync(join(from, `@fontsource/arimo/files/arimo-${part}-700-normal.woff2`))), font = opentype.parse(new Uint8Array(b).buffer); em = font.unitsPerEm;
  for (let i = 0; i < font.glyphs.length; i++) { const g = font.glyphs.get(i); for (const u of g.unicodes ?? []) { const c = String.fromCodePoint(u); if (glyphs[c] || !USED(u)) continue; glyphs[c] = [g.advanceWidth ?? 0, g.path.commands.map((q: any) => (q.type === 'Z' ? '' : `${q.type}${(q.type === 'Q' ? [q.x1, q.y1, q.x, q.y] : [q.x, q.y]).map((n: number) => Math.round(n)).join(' ')}`)).join('')]; } }
}
writeFileSync(join(out, 'letters.json'), JSON.stringify({ em, glyphs })); console.log('letters', Object.keys(glyphs).length, JSON.stringify(glyphs).length);
copyFileSync(join(from, '@fontsource/arimo/LICENSE'), join(out, 'letters-LICENSE.txt'));
