// A QR code of a short text (an address), as rows of dark and light: byte mode, error level L, versions 1 to 6, so up to 134 bytes (ISO/IEC 18004).
// ponytail: always mask 0, a checkerboard; the standard picks the best of eight, which matters for print and dirt, not for a screen.
const SIZES: [number, number, number][] = [[19, 7, 1], [34, 10, 1], [55, 15, 1], [80, 20, 1], [108, 26, 1], [136, 18, 2]];   // for each version: bytes of data, error bytes for each block, blocks
const FORMAT = 0x77c4;   // level L, mask 0

const EXP: number[] = [], LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a]! + LOG[b]!) % 255]! : 0);
function errorBytes(data: number[], n: number): number[] {
  let gen = [1];
  for (let i = 0; i < n; i++) gen = [...gen, 0].map((c, j) => c ^ (j ? mul(gen[j - 1]!, EXP[i]!) : 0));
  const rest = [...data, ...Array<number>(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]!; gen.forEach((g, j) => { rest[i + j]! ^= mul(g, f); }); }
  return rest.slice(data.length);
}

export function qr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)], v = SIZES.findIndex(([n]) => bytes.length <= n - 2) + 1; if (!v) throw new Error('too long for a code');
  const [room, ec, blocks] = SIZES[v - 1]!, size = 17 + 4 * v;
  // 4 bits say "bytes", 8 say how many; the rest of the room is filled as the standard says
  const nibbles = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((b) => [b >> 4, b & 15]), 0], data: number[] = [];
  for (let i = 0; i < nibbles.length; i += 2) data.push(nibbles[i]! * 16 + nibbles[i + 1]!);
  for (let i = 0; data.length < room; i++) data.push(i % 2 ? 17 : 236);
  const part = room / blocks, own = Array.from({ length: blocks }, (_, i) => data.slice(i * part, (i + 1) * part)), errors = own.map((d) => errorBytes(d, ec));
  const stream = [...Array.from({ length: part }, (_, i) => own.map((d) => d[i]!)), ...Array.from({ length: ec }, (_, i) => errors.map((d) => d[i]!))].flat();

  const m: (boolean | null)[][] = Array.from({ length: size }, () => Array<boolean | null>(size).fill(null));
  const set = (x: number, y: number, on: boolean) => { if (x >= 0 && y >= 0 && x < size && y < size) m[y]![x] = on; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); }
  if (v > 1) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  const f = (i: number) => ((FORMAT >> i) & 1) === 1;
  for (let i = 0; i < 15; i++) {
    if (i < 6) set(8, i, f(i)); else if (i < 8) set(8, i + 1, f(i)); else if (i === 8) set(7, 8, f(i)); else set(14 - i, 8, f(i));
    if (i < 8) set(size - 1 - i, 8, f(i)); else set(8, size - 15 + i, f(i));
  }
  set(8, size - 8, true);

  let at = 0;
  for (let right = size - 1; right > 0; right -= 2) {   // two columns at a time, up and down by turns, past the upright timing line
    if (right === 6) right = 5;
    const up = ((right + 1) & 2) === 0;
    for (let i = 0; i < size; i++) for (const x of [right, right - 1]) {
      const y = up ? size - 1 - i : i; if (m[y]![x] !== null) continue;
      const bit = at < stream.length * 8 && ((stream[at >> 3]! >> (7 - (at & 7))) & 1) === 1; at++;
      m[y]![x] = bit !== ((x + y) % 2 === 0);
    }
  }
  return m as boolean[][];
}

const NS = 'http://www.w3.org/2000/svg';
export function qrEl(text: string, label: string): SVGSVGElement {
  const m = qr(text), n = m.length + 8, svg = document.createElementNS(NS, 'svg'), bg = document.createElementNS(NS, 'rect'), p = document.createElementNS(NS, 'path');   // four light cells all around, as a camera needs
  for (const [k, v] of Object.entries({ viewBox: `0 0 ${n} ${n}`, class: 'qr', role: 'img', 'aria-label': label, 'shape-rendering': 'crispEdges' })) svg.setAttribute(k, v);
  bg.setAttribute('width', String(n)); bg.setAttribute('height', String(n)); bg.setAttribute('fill', '#FFFFFF');
  p.setAttribute('d', m.flatMap((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('')); p.setAttribute('fill', '#000000');
  svg.append(bg, p); return svg;
}
