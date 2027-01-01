// Bodies that a sprite of letters cannot carry: a manta that flaps, a giant squid, and a submarine at the size of a submarine.
import { G, mix, snap } from './core.ts';

type C = CanvasRenderingContext2D;
const px = (c: C, x: number, y: number, col: string, n = 1, m = 1) => { c.fillStyle = col; c.fillRect(snap(x), snap(y), n * G, m * G); };

export function ray(c: C, q: any) { // two wings that beat in a slow wave, the far one darker, and a whip of a tail
  const d = q.dir, beat = Math.sin(q.ph * 1.5);
  for (let k = 0; k < 14; k++) px(c, q.x - d * (18 + k * G), q.y + Math.sin(q.ph * 1.5 - k * 0.35) * 2, '#24364F');
  for (const side of [-1, 1]) for (let k = 0; k < 13; k++) { // side -1: the far wing
    const chord = Math.round((1 - (k / 13) ** 1.5) * 13) + 1, lift = beat * (k * k) * 0.16 - k * 0.5, y = q.y + (side < 0 ? -k * 1.7 : k * 1.7) + lift * (side < 0 ? 1 : 0.9);
    px(c, q.x - d * k * 1.4 - (d > 0 ? chord * G / 2 : chord * G / 2) + d * 6, y, side < 0 ? '#2B405E' : k % 4 === 3 ? '#4B6789' : '#3B5576', chord);
    if (side > 0 && k > 8) px(c, q.x - d * k * 1.4, y + G, '#DDE8F0', Math.max(1, chord >> 1));
  }
  px(c, q.x + d * 24, q.y - G, '#3B5576', 2); px(c, q.x + d * 27, q.y + G, '#24364F', 2); px(c, q.x + d * 15, q.y - 2, '#0A1018');
}

export function squid(c: C, q: any) { // it travels mantle first, the arms behind; each jet closes them
  const d = q.dir, open = 1 - Math.min(1, Math.hypot(q.vx, q.vy) / 60), tilt = Math.max(-0.7, Math.min(0.7, q.vy / (Math.abs(q.vx) + 8)));
  const at = (u: number) => q.y + u * tilt * G;   // u: cells ahead of the eye
  for (let u = 0; u < 27; u++) { // the mantle
    const hh = Math.round(u < 4 ? 4 + u * 0.4 : 6 * Math.sqrt(Math.max(0, 1 - ((u - 4) / 24) ** 2)));
    for (let j = -hh; j <= hh; j++) px(c, q.x + d * u * G, at(u) + j * G, (u * 3 + j * 5 + q.seed) % 11 === 0 ? '#F2A08E' : j < -hh * 0.3 ? '#D9604F' : j > hh * 0.45 ? '#6E2430' : '#A8394A');
    if (u > 18) { const f = Math.round((26 - u) * 0.5 + (u - 18) * 0.7); px(c, q.x + d * u * G, at(u) - (hh + f) * G, '#8A2F40', 1, f); px(c, q.x + d * u * G, at(u) + (hh + 1) * G, '#5E1F2C', 1, f); }
  }
  for (let a = 0; a < 10; a++) { // eight arms, and two long ones that reach
    const long = a > 7, n = long ? 26 : 15, s = long ? (a === 8 ? -0.4 : 0.4) : (a - 3.5) / 3.5;
    for (let k = 1; k <= n; k++) px(c, q.x - d * k * G, at(-k) + s * (4 + k * (0.25 + open * 0.9)) * 2 + Math.sin(q.ph * 2.2 - k * 0.35 + a) * k * 0.28, long && k > n - 4 ? '#F2A08E' : a % 2 ? '#A8394A' : '#7E2B3B', 1, long && k > n - 4 ? 2 : 1);
  }
  px(c, q.x - G, at(0) - G, '#FFE9A8', 3, 3); px(c, q.x, at(0), '#0A0608');
}

export const SUB_LEN = 112;   // cells: about five fishing boats, end to end
export function submarine(c: C, q: any, t: number, fog: string) {
  const d = q.dir, L = SUB_LEN, R = 9, hue = (h: string) => mix(h, fog, 0.2), X = (u: number) => q.x + d * (u - L / 2) * G;   // u: cells from the tail
  const hull = ['#F6D77A', '#E8BC4C', '#CF9A35', '#A87526', '#6E4B1D'].map(hue), dark = hue('#2A313B'), steel = hue('#6E7B88');
  const col = (u: number, y0: number, h: number, s: string) => { c.fillStyle = s; c.fillRect(snap(X(u)), snap(q.y + y0 * G), G, h * G); };
  for (let u = 66; u < 84; u++) { const top = u < 69 ? -17 : -18; col(u, top, 11, u < 68 ? hull[1]! : u > 80 ? hull[3]! : hull[2]!); col(u, top, 1, hull[0]!); }   // the sail
  col(74, -25, 7, steel); col(75, -25, 1, steel); col(76, -25, 1, dark); col(79, -22, 4, steel);
  for (let u = 88 - 6; u < 94; u++) col(u, -14, 1, u < 84 ? hull[2]! : steel);   // the planes on the sail
  for (let u = 4; u < L; u++) {
    const e = u < 30 ? Math.sin((u - 2) / 28 * Math.PI / 2) ** 0.8 : u > L - 14 ? Math.sqrt(Math.max(0, 1 - ((u - L + 14) / 14) ** 2)) : 1, hh = Math.max(1, Math.round(R * e));
    for (let j = -hh; j < hh; j++) { const k = (j + hh) / (2 * hh); col(u, j, 1, hull[k < 0.1 ? 0 : k < 0.36 ? 1 : k < 0.62 ? 2 : k < 0.84 ? 3 : 4]!); }
    if (u % 16 === 0 && hh > 6) col(u, -hh + 1, 2 * hh - 2, hull[3]!);                                   // plates
    if (u > 34 && u < 98 && u % 7 < 2) col(u, -3, 2, Math.floor(t * 0.4 + u) % 23 ? '#FFF3B8' : hue('#8A6A2A'));   // lit windows
  }
  for (let u = 6; u < 16; u++) { col(u, -4 - Math.round((16 - u) * 0.9), 5, hull[3]!); col(u, 3, Math.round((16 - u) * 0.7) + 2, hull[4]!); }   // fins
  const turn = Math.abs(Math.sin(t * 9)); for (let j = -7; j <= 7; j++) if (Math.abs(j) <= 1 + 6 * turn) col(1, j, 1, steel); col(2, -1, 2, dark); col(3, -1, 2, dark);
  col(L - 3, -2, 4, '#FFFBD0'); col(L - 4, -2, 4, '#FFF3B8');   // the lamp
}
