// node desk/icon.ts <folder.iconset>: the loaf of the task bar as the pictures iconutil makes an app icon of.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { COLORS, ICONS } from '../client/icons.ts';
const art = ICONS.loaf!, w = art[0]!.length, h = art.length, rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const chunk = (k: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(k), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]); };
// margin: the empty edge of a Mac icon, as a part of the size; 0 fills the square, as a phone wants it
export function png(size: number, margin = 0.09): Buffer {
  const raw = Buffer.alloc(size * (1 + size * 4)), pad = size * margin, side = size - 2 * pad, r = margin && side * 0.22, cell = (side * 0.74) / Math.max(w, h), x0 = (size - w * cell) / 2, y0 = (size - h * cell) / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = Math.max(pad + r - x, x - (size - pad - r), 0), dy = Math.max(pad + r - y, y - (size - pad - r), 0);
    if (Math.hypot(dx, dy) > r || x < pad || y < pad || x >= size - pad || y >= size - pad) continue;
    const k = art[Math.floor((y - y0) / cell)]?.[Math.floor((x - x0) / cell)], c = k && k !== '.' ? rgb(COLORS[parseInt(k, 16)]!) : [0, 0, 170 - Math.round((y / size) * 70)];
    raw.set([...c, 255], y * (1 + size * 4) + 1 + x * 4);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
if (import.meta.main) {
  const out = process.argv[2]!; mkdirSync(out, { recursive: true });
  for (const s of [16, 32, 128, 256, 512]) { writeFileSync(join(out, `icon_${s}x${s}.png`), png(s)); writeFileSync(join(out, `icon_${s}x${s}@2x.png`), png(s * 2)); }
}
