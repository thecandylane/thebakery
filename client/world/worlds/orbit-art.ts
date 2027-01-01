// The drawn ones of Orbit that are far out in the open: the star whale with her calf, and the ships that sail on the light of the sun. Nose to the right. A name with a dot is a pose.
// The sun stands to the upper left here, so each of them has one bright edge (l), a body (b), a dark side (d). Nothing is warm: that is the bakery's alone. orbit-pets.ts has those of the decks and the garden.
import { bar, pic, rows, set, sheet, tri } from './neon-rig.ts';
import type { Grid, Rows } from './neon-rig.ts';

export const ART: Record<string, Rows[]> = {};
export const PALS: Record<string, Record<string, string>> = {};
export const one = (id: string, pal: Record<string, string> | null, ...art: string[]) => { ART[id] = art.map(pic); if (pal) PALS[id] = pal; };
const TAU = Math.PI * 2;

// ---- a body that swims: how thick it is over and under its middle line from the tail (0) to the nose (1), how it bends, and what is drawn on it
export interface Body { size: [number, number]; from: number; len: number; y: number; n: number; top(u: number): number; low(u: number): number; bend?(u: number, ph: number): number; skin?(u: number, v: number, x: number, y: number): string | null | undefined; under?(g: Grid, at: (u: number) => [number, number], ph: number): void; over?(g: Grid, at: (u: number) => [number, number], ph: number): void }
export function body(o: Body): Rows[] {
  return Array.from({ length: o.n }, (_, f) => {
    const g = sheet(...o.size), ph = f / o.n * TAU, mid = (u: number) => o.y + (o.bend?.(u, ph) ?? 0), at = (u: number): [number, number] => [o.from + u * o.len, mid(u)]; o.under?.(g, at, ph);
    for (let i = 0; i <= o.len; i++) { const u = i / o.len, m = mid(u), a = m - o.top(u), z = m + o.low(u); if (z - a < 0.6) { set(g, o.from + i, m, 'b'); continue; } for (let y = Math.round(a); y <= Math.round(z); y++) { const v = (y - a) / Math.max(1, z - a), own = o.skin?.(u, v, i, y); set(g, o.from + i, y, own ?? (y === Math.round(a) ? 'l' : v > 0.72 ? 'd' : 'b')); } }
    o.over?.(g, at, ph); return rows(g);
  });
}
export const hump = (u: number, a: number, peak: number, z = 1, e = 1) => (u < a || u > z ? 0 : Math.sin((u < peak ? (u - a) / (peak - a) : 1 - (u - peak) / (z - peak)) * Math.PI / 2) ** e);

// ---- the whales
const snout = (u: number) => (u > 0.88 ? Math.sqrt(Math.max(0, 1 - ((u - 0.88) / 0.12) ** 2)) : 1);   // a round head, not one cut off
const whale = (len: number, tall: number, calf: boolean): Body => ({
  size: [len + 24, Math.round(tall * 1.95)], from: 20, len, y: tall * 0.86, n: 12, bend: (u, ph) => Math.sin(ph - u * 2.4) * (1 - u) ** 2 * tall * 0.24,
  top: (u) => tall * (0.05 + 0.42 * hump(u, 0, 0.66, 1.16, 0.9)) * snout(u), low: (u) => tall * (0.05 + 0.44 * hump(u, 0.02, 0.74, 1.12, calf ? 0.8 : 1.15)) * snout(u),
  skin: (u, v, x, y) => { const groove = u > 0.42 && v > 0.62 + Math.max(0, 0.76 - u) ** 1.4 * 1.9; return v < 0.09 ? 'l' : v < 0.2 && (x + y) % 2 ? 'l' : groove ? ((y + Math.round(u * 6)) % 3 === 0 ? 'd' : 'w') : v > 0.84 ? 'd' : v > 0.6 && (x + y) % 2 ? 'd' : (x * 7 + y * 13) % 31 === 0 ? 'm' : (x * 5 + y * 11) % 53 === 0 ? 's' : 'b'; },
  under: (g, at, ph) => { const [x, y] = at(0), s = Math.cos(ph - 0.3) * tall * 0.16; for (const k of [-1, 1]) { tri(g, [x + 3, y - 1], [x + 3, y + 1], [x - tall * 0.34, y + s + k * tall * 0.13 - tall * 0.04], k < 0 ? 'l' : 'b'); tri(g, [x + 2, y], [x - tall * 0.34, y + s + k * tall * 0.13 - tall * 0.04], [x - tall * 0.16, y + s * 0.5], 'b'); } const [fx, fy] = at(0.66); tri(g, [fx, fy + tall * 0.24], [fx + tall * 0.2, fy + tall * 0.24], [fx - tall * 0.18, fy + tall * (0.6 + Math.sin(ph) * 0.12)], 'd'); },
  over: (g, at, ph) => { const [nx, ny] = at(1), [ex, ey] = at(0.86), q = Math.sin(ph + 0.5), [fx, fy] = at(0.7), [bx, by] = at(0.3); // mouth line, eye, flipper, a small fin far back, old scars and barnacles
    for (let i = 1; i < tall * 0.5; i++) set(g, nx - 1 - i, ny + tall * 0.06 + (i / (tall * 0.5)) ** 2 * tall * 0.09, 'd'); set(g, ex, ey + tall * 0.02, 'e'); set(g, ex + 1, ey + tall * 0.02, 'e'); set(g, ex, ey - 1 + tall * 0.02, 'l'); set(g, ex + 1, ey + 1 + tall * 0.02, 'e');
    tri(g, [fx, fy + tall * 0.2], [fx + tall * 0.24, fy + tall * 0.2], [fx - tall * 0.34, fy + tall * (0.62 + q * 0.17)], 'b'); bar(g, fx + tall * 0.02, fy + tall * 0.2, fx - tall * 0.34, fy + tall * (0.62 + q * 0.17), 'l'); tri(g, [bx, by - tall * 0.23], [bx + tall * 0.18, by - tall * 0.27], [bx - tall * 0.05, by - tall * 0.42], 'b');
    if (!calf) for (const [u, v] of [[0.95, -0.1], [0.91, -0.17], [0.87, -0.23], [0.92, -0.06]] as const) { const [x, y] = at(u); set(g, x, y + v * tall, 'w'); set(g, x + 1, y + v * tall, 'm'); } },
});
ART.whale = body(whale(112, 42, false)); ART.calf = body(whale(44, 18, true)); PALS.whale = PALS.calf = { b: '#3E5668', l: '#B8D8D6', d: '#22303E', w: '#8FB0B4', m: '#5FAA87', s: '#5B7A8C', e: '#F2FFF8' };

// ---- a ship that the light of the sun pushes along: a square of foil on a cross of spars, and its cabin on four lines behind it. A shine runs over the foil
ART.sunsail = [0, 1, 2, 3].map((f) => {
  const g = sheet(34, 31), T: [number, number] = [22, 1], R: [number, number] = [31, 13], B: [number, number] = [24, 29], L: [number, number] = [14, 16], M: [number, number] = [23, 15], hut: [number, number] = [4, 17];
  for (const p of [T, B, R]) bar(g, hut[0], hut[1], p[0], p[1], 's');
  tri(g, T, M, L, 'w'); tri(g, T, R, M, 'b'); tri(g, L, M, B, 'b'); tri(g, M, R, B, 'd');
  for (let y = 0; y < 31; y++) for (let x = 12; x < 34; x++) if ('wbd'.includes(g[y]![x]!) && (x + y - 16 - f * 12 + 48) % 48 < 4) g[y]![x] = g[y]![x] === 'd' ? 'b' : 'l';
  bar(g, T[0], T[1], B[0], B[1], 's'); bar(g, L[0], L[1], R[0], R[1], 's'); bar(g, T[0], T[1], L[0], L[1], 'l'); bar(g, hut[0], hut[1], L[0], L[1], 's');
  for (const [x, y, k] of [[1, 16, 'c'], [2, 15, 'c'], [3, 15, 'c'], [4, 15, 'c'], [5, 16, 'c'], [1, 17, 'd'], [2, 16, 'c'], [3, 16, 'm'], [4, 16, 'm'], [2, 17, 'c'], [3, 17, 'c'], [4, 17, 'c'], [5, 17, 'd'], [2, 18, 'd'], [3, 18, 'd'], [4, 18, 'd']] as const) set(g, x, y, k);
  return rows(g);
});
PALS.sunsail = { b: '#86AEBB', l: '#E4FFF6', w: '#B4D9DA', d: '#55788C', s: '#3A4E66', c: '#AEB9C4', m: '#A5F0D2' };
