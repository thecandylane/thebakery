// The one who sleeps on the ledge: its body is heaped from round lumps, each with its scales, and it breathes. wake: 0 asleep, 1 it lifts an eyelid.
import { art, box, clamp, dot, h2, line, oval, smooth } from './paper.ts';
import type { Pix } from './paper.ts';
import { D, F, R, S, pick } from './volcano-ink.ts';

const HEAD = [ // the head of the one who sleeps, the snout to the left
  '...............hH.......',
  '..............hH..hH....',
  '.............bB..hH.....',
  '........bbbbbBBbbB......',
  '.....bbbccccccBccbb.....',
  '..bbbccddccccccccccbb...',
  '.bccccdccccceeccccccbbb.',
  'bcaccccccccccccccccccbbb',
  'bccccccccccccccccccbbbbb',
  '.aaaaaaaaaabbbbbbbbbbbbb',
  '..bbbbbbbbbbbbbbbbbaaa..',
];
export function drake(p: Pix, x: number, y: number, t: number, wake: number) { // x, y: where the chest lies on the ledge
  const rise = smooth(0.5, 1, wake) * 24, look = rise > 8 ? Math.round(Math.sin(t * 0.5) * 3) : 0;   // wide awake it lifts its head, and looks along the bay
  const br = Math.sin(t * 0.75), up = br > 0.55 ? 2 : br > -0.25 ? 1 : 0, ramp = [D[0]!, D[0]!, D[1]!, D[1]!, D[2]!, D[2]!, D[3]!, F[4]!, F[5]!];
  const lump = (cx: number, cy: number, rx: number, ry: number, seed: number, dim = 0) => { for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(rx); i <= rx; i++) {
    const d = (i / rx) ** 2 + (j / ry) ** 2; if (d >= 1) continue; const l = -i / rx * 0.62 - j / ry * 0.6 + Math.sqrt(1 - d) * 0.22, sc = ((Math.round(cx + i) + (Math.round(cy + j) >> 1 & 1) * 2) & 3) === 0 && Math.round(cy + j) % 2 === 0 ? 0.8 : 0;
    dot(p, cx + i, cy + j, pick(ramp, l * 7.2 + 1.2 - sc - dim + (h2(Math.round(i / 3), Math.round(j / 3), seed) - 0.5) * 0.8), 10);
  } };
  const spike = (sx: number, sy: number, n: number) => { for (let k = 0; k < n; k++) box(p, sx + k * 0.6, sy - k, Math.max(1, (n - k) * 0.8), 1, k > n - 3 ? F[4]! : D[k > 1 ? 1 : 0]!, 10); };
  for (let k = 0; k < 40; k++) { const u = k / 40; oval(p, x + 40 + Math.sin(u * 2.9) * 17, y - 4 - 17 * (1 - u) + u * 3, 5.5 - u * 3.4, 4.4 - u * 2.4, D[k % 5 === 0 ? 2 : 1]!, 10); }
  for (let k = 0; k < 9; k++) spike(x - 20 + k * 6.5, y - 23 - up - Math.sin((k + 1.2) / 9.5 * Math.PI) * 7, 4 + (k % 3 === 1 ? 2 : 0));
  lump(x + 9, y - 14 - up / 2, 34, 17 + up, 3); lump(x + 30, y - 9, 17, 11, 4, 0.6);
  // the wing, folded over the back: skin between five long fingers
  { const sx = x - 12, sy = y - 27 - up, tips = [[x + 44, y - 25], [x + 41, y - 16], [x + 33, y - 9], [x + 22, y - 5], [x + 10, y - 5]].map(([a, b]) => [a!, b! - up * 0.7]);
    for (let k = 0; k < 4; k++) { const [a, b] = tips[k]!, [c, d] = tips[k + 1]!; for (let q = 0; q <= 34; q++) { const u = q / 34, in_ = 1 - 0.2 * Math.sin(u * Math.PI); line(p, sx, sy, sx + (a! + (c! - a!) * u - sx) * in_, sy + (b! + (d! - b!) * u - sy) * in_, D[u < 0.3 ? 2 : u < 0.72 ? 1 : 0]!, 10); } }
    for (const [k, q] of tips.entries()) { line(p, sx, sy, q[0]!, q[1]!, k ? D[3]! : F[4]!, 10); dot(p, q[0]! + 1, q[1]!, F[5]!, 10); } line(p, sx, sy - 1, x + 20, y - 27 - up, F[5]!, 10); line(p, sx, sy, sx - 5, sy - 6, S[3]!, 10); oval(p, sx, sy, 2, 1.6, F[5]!, 10); }
  for (let k = 0; k < 26; k++) { const u = k / 26; lump(x - 14 - u * 23 , y - 16 + Math.sin(u * 3) * -5 + u * 9 - rise * u * u, 9 - u * 2.4, 8 - u * 2, 6, 0.7); if (k % 5 === 2) spike(x - 14 - u * 23, y - 24 - Math.sin(u * 3) * 5 + u * 10 - rise * u * u, 4); }
  for (const q of [0, 1, 2]) { oval(p, x - 19 + q * 5, y - 1, 2.5, 1.6, D[2]!, 10); dot(p, x - 21 + q * 5, y, F[6]!, 10); }
  art(p, HEAD, { h: S[3]!, H: F[5]!, a: D[0]!, b: D[1]!, B: D[2]!, c: D[2]!, d: D[3]!, e: wake > 0.3 ? F[7]! : D[0]! }, x - 62 + look, y - 10 - rise, 10);
  const X = x + look, Y = y - rise;
  for (const q of [0, 1]) { line(p, X - 45 + q * 4, Y - 9, X - 38 + q * 4, Y - 14 - q, S[2 + q]!, 10, 2); line(p, X - 38 + q * 4, Y - 14 - q, X - 31 + q * 4, Y - 15 - q, S[3 + q]!, 10); }
  box(p, X - 60, Y - 5, 6, 1, D[3]!, 10); box(p, X - 57, Y - 6, 9, 1, F[4]!, 10); if (wake > 0.6) { box(p, X - 51, Y - 4, 3, 1, F[8]!, 10); dot(p, X - 50, Y - 4, R[0]!, 10); }
  const out = (t * 0.75 + 0.6) % 6.283; if (out > 1.6 && out < 5) for (let k = 0; k < 5; k++) { const a = out - 1.6 - k * 0.3; if (a > 0) box(p, X - 64 - a * 5 - k, Y - 5 - a * a * 1.4 + Math.sin(a * 3 + k), a < 1.2 ? 2 : 3, 1, a < 0.7 ? F[5]! : a < 1.4 ? S[2]! : S[1]!, 12); }
  if (rise > 12) for (let k = 0; k < 16; k++) { const a = (t * 0.9 + k / 16) % 1; if (Math.sin(t * 1.1) > -0.2) dot(p, X - 63 - a * 26, Y - 4 - a * 9 + Math.sin(a * 7 + k * 2) * 3, pick(F, 8 - a * 7), 12); }   // sparks out of its nose
}
