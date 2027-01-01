// The towns of Orbit, 4800 wide, as they stand: from the left the pale cloud with its watchers' rock, the sun farm, the bakery over the planet (the chosen picture), the docks, the garden under glass
// and the wheel, and the rocks where they mine. The sun is off to the upper left: every edge that looks that way is bright. Warm light burns in the bakery only; everybody else has mint and blue lamps.
// All in cells, y counted in a frame 287 high. There is no ground: who walks here walks on a deck, a floor, a rock (the levels below).
import { blur, clamp, dith, fbm, h2, lift, noise2, paper, smooth } from './paper.ts';
import type { Table } from './paper.ts';
import { box, dot, halo, line, oval, word } from './neon-ink.ts';
import type { View } from './neon-ink.ts';
import { A, AMBER, C, F, FOOT, I, J, K, M, O, OUT, PAL, R, RIM, S, SLIDE, SPAN, STAR, WIDE, pick } from './orbit-sky.ts';

export const FRAME = (h: number) => Math.round((h - FOOT) * (h < FOOT ? 0.3 : 0.55));   // what hangs here may hang anywhere: a low screen loses a little at both ends, a tall one sees more sky and more planet
export const HOME = { x: 784, y: 57 };
// ---- where one can walk
export const LEVELS = {
  watch: { a: 100, b: 176, y: 184 }, farm: { a: 204, b: 378, y: 150 }, gallery: { a: 736, b: 884, y: 108 }, quay: { a: 884, b: 1080, y: 108 }, bay: { a: 898, b: 1080, y: 164 }, yard: { a: 916, b: 1080, y: 222 },
  garden: { a: 1098, b: 1240, y: 172 }, square: { a: 1240, b: 1364, y: 172 }, rockA: { a: 1380, b: 1452, y: 190 }, rockB: { a: 1464, b: 1530, y: 134 }, rockC: { a: 1546, b: 1646, y: 214 },
};
export type LevelId = keyof typeof LEVELS;
export const LIFT = { x: 1064, w: 13, stops: [108, 164, 222] }, TOWER = { x: 996, w: 46, y: 108 }, GANTRY = { a: 906, b: 1046, y: 117 }, WHEEL = { x: 1302, y: 112, r: 50 }, DOME = { x: 1169, y: 172, r: 71 }, SHOP = { x: 806, w: 44 }, HULL = { x: 940, w: 74 }, SAILS = Array.from({ length: 4 }, (_, k) => 214 + k * 41), TRACK = { a: 1556, b: 1636 };
export interface Pane { x: number; y: number; w: number; h: number; hue: number[]; k: number }   // a window somebody lives behind
export interface Near { p: View; panes: Pane[]; glass: View; cloud: View; warm: Table[]; mint: Table[]; h: number }

const IRON4 = [O[2]!, I[0]!, I[1]!, I[2]!, C[1]!, C[2]!], STONE = [O[1]!, R[0]!, F[0]!, I[1]!, F[1]!, C[0]!, C[1]!];
const slab = (p: View, x: number, y: number, w: number, z: number, deep = 5) => { box(p, x, y, w, 1, C[1]!, z); box(p, x, y + 1, w, 1, I[2]!, z); box(p, x, y + 2, w, deep - 3, I[1]!, z); box(p, x, y + deep - 1, w, 1, I[0]!, z); box(p, x, y, 1, deep, C[2]!, z); for (let i = 6; i < w - 2; i += 11) { box(p, x + i, y + 2, 1, deep - 2, I[0]!, z); dot(p, x + i + 3, y + 2, I[2]!, z); } };
const truss = (p: View, x: number, y: number, w: number, h: number, z: number, step = 9) => { box(p, x, y, w, 1, I[2]!, z); box(p, x, y + h - 1, w, 1, I[1]!, z); for (let i = 0, n = 0; i + step <= w; i += step, n++) line(p, x + i, n % 2 ? y : y + h - 1, x + i + step, n % 2 ? y + h - 1 : y, I[n % 2 ? 1 : 0]!, z); };
const post = (p: View, x: number, y: number, w: number, h: number, z: number) => { box(p, x, y, w, h, I[1]!, z); box(p, x, y, 1, h, C[0]!, z); if (w > 2) box(p, x + w - 1, y, 1, h, I[0]!, z); };
const tube = (p: View, x: number, y: number, w: number, h: number, ramp: number[], z: number) => { for (let i = 0; i < w; i++) { const u = (i + 0.5) / w, v = clamp(1 - Math.abs(u - 0.3) * 1.5, 0, 1); box(p, x + i, y, 1, h, pick(ramp, v * (ramp.length - 0.4) + 0.1), z); } };   // an upright drum
const rail = (p: View, a: number, b: number, y: number, z: number) => { box(p, a, y - 6, b - a, 1, I[2]!, z); box(p, a, y - 3, b - a, 1, I[0]!, z); for (let x = a; x < b; x += 7) box(p, x, y - 6, 1, 6, I[1]!, z); };
const lampOn = (p: View, x: number, y: number, z: number, hue: number[], light: Table[], r = 12) => { box(p, x, y - 13, 1, 13, I[1]!, z); box(p, x - 1, y - 15, 3, 2, hue[1]!, z); dot(p, x, y - 15, hue[2] ?? hue[1]!, z); halo(p, x, y - 14, r, r * 0.8, light, 254, 0.8); };
const crate = (p: View, x: number, y: number, w: number, h: number, ramp: number[], z: number, mark = 0) => { box(p, x, y - h, w, h, ramp[1]!, z); box(p, x, y - h, w, 1, ramp[2]!, z); box(p, x, y - h, 1, h, ramp[2]!, z); box(p, x, y - 1, w, 1, ramp[0]!, z); box(p, x + w - 1, y - h, 1, h, ramp[0]!, z); for (let i = 3; i < w - 2; i += 3) box(p, x + i, y - h + 2, 1, h - 3, ramp[0]!, z); if (mark) box(p, x + 3, y - h + 2, 4, 2, mark, z); };

// a rock: its own lump, lit from the upper left, with holes; the top is flat enough to walk on
function rock(p: View, a: number, b: number, y: number, deep: number, seed: number, z: number, ramp = STONE) {
  const w = b - a, low = new Float32Array(w + 13), top = new Float32Array(w + 13);
  for (let i = 0; i < w + 13; i++) { const u = clamp((i - 6 + 0.5) / w, -0.06, 1.06), e = Math.sqrt(Math.max(0, 1 - ((u - 0.5) * 1.8) ** 2)); low[i] = i < 1 || i > w + 11 ? 0 : 5 + (deep - 5) * e * (0.62 + 0.5 * noise2(i / 13, seed, seed + 3)) + noise2(i / 4, seed, seed + 4) * 5; top[i] = u < 0.02 ? (0.02 - u) * 90 : u > 0.98 ? (u - 0.98) * 90 : 0; }
  for (let i = 0; i < w + 13; i++) for (let j = Math.floor(top[i]!); j < low[i]!; j++) {
    const X = a - 6 + i, d = low[i]! - j, slope = (low[Math.max(0, i - 3)]! - low[Math.min(w + 12, i + 3)]!) / 6, v = j / Math.max(8, low[i]!), n = fbm(X / 9 + 40, (y + j) / 6, seed, 3), hole = noise2(X / 8 + 60, (y + j) / 7, seed + 7);
    let c = 4.9 - v * 4.2 - slope * 1.1 - (i / w) * 1.3 + (n - 0.5) * 4 + (dith(X, y + j) - 0.5) * 0.5; if (hole > 0.74) c -= 1.5; else if (hole > 0.69) c += 0.9; if (d < 3) c -= 1; if (j < 1 + top[i]!) c = 6; else if (j < 2 + top[i]!) c = Math.max(c, 4.3); dot(p, X, y + j, pick(ramp, c), z);
  }
}
const crystal = (p: View, x: number, y: number, h: number, z: number, light?: Table[], up = 1) => { for (let k = -1; k <= 1; k++) { const l = h * (k ? 0.62 : 1), w = h > 11 ? 3 : 2; for (let j = 0; j < l; j++) { const X = x + k * w * 1.1 + k * j * 0.34, ww = j > l - 3 ? 1 : w; box(p, X, y - up * j - (up > 0 ? 1 : 0), 1, 1, M[1]!, z); box(p, X + 1, y - up * j - (up > 0 ? 1 : 0), ww - 1, 1, j % 5 === 4 ? M[1]! : M[0]!, z); if (ww > 2) dot(p, X + 2, y - up * j - (up > 0 ? 1 : 0), J[2]!, z); } } if (light) halo(p, x, y - up * h * 0.5, h * 1.5, h * 1.2, light, 254, 0.8); };
const tree = (p: View, x: number, y: number, h: number, kind: number, z: number) => { // three kinds: round, pointed, palm
  if (kind === 2) { for (let j = 0; j < h; j++) box(p, x + Math.round(Math.sin(j / h * 1.4) * 3), y - 1 - j, 2, 1, F[j % 3 ? 1 : 0]!, z); const X = x + 3, Y = y - h; for (const [i, j] of [[-9, 2], [-7, -3], [0, -5], [7, -3], [9, 2], [-5, 5], [5, 5]] as const) { line(p, X, Y, X + i * 0.6, Y + j * 0.5 - 2, J[3]!, z); line(p, X + i * 0.6, Y + j * 0.5 - 2, X + i, Y + j + 1, J[2]!, z); line(p, X + i * 0.6, Y + j * 0.5 - 1, X + i, Y + j + 2, J[1]!, z); } return; }
  box(p, x, y - h * 0.5, 2, h * 0.5, F[1]!, z); if (kind === 1) { for (let j = 0; j < h * 0.85; j++) { const w = (j % 6) * 0.55 + j * 0.3; for (let i = -w; i <= w; i++) dot(p, x + 1 + i, y - h + j, pick(J, 2.7 - (i / (w + 1)) * 1.3 - (j % 6) * 0.22), z); } return; }
  for (const [i, j, r] of [[0, 0, 0.36], [-0.26, 0.14, 0.25], [0.27, 0.12, 0.26], [0.04, -0.2, 0.24]] as const) { const cx = x + 1 + i * h, cy = y - h * 0.62 + j * h, R0 = r * h; for (let v = -R0; v <= R0; v++) for (let u = -R0; u <= R0; u++) if (u * u + v * v < R0 * R0) dot(p, cx + u, cy + v, pick(J, 2 - (u + v * 1.2) / R0 * 1.25 + (h2(Math.round(cx + u) >> 1, Math.round(cy + v) >> 1, 5) - 0.5) * 1.1), z); }
};

export function near(h: number): Near {
  const oy = FRAME(h), p: View = { ...paper(WIDE + OUT, h), ox: 0, oy }, glass: View = { ...paper(WIDE + OUT, h), ox: 0, oy }, panes: Pane[] = [], warm = [lift(PAL, AMBER[1]!, 0.1), lift(PAL, AMBER[1]!, 0.22), lift(PAL, AMBER[1]!, 0.36)], mint = [lift(PAL, RIM[0]!, 0.12), lift(PAL, RIM[0]!, 0.26)], blue = [lift(PAL, STAR[1]!, 0.1), lift(PAL, STAR[1]!, 0.22)];
  const pane = (x: number, y: number, w: number, hh: number, hue: number[]) => { box(p, x, y, w, hh, hue[0]!, 6); panes.push({ x, y, w, h: hh, hue, k: panes.length }); };
  const sky = [I[0]!, S[0]!, S[1]!, S[2]!], sea = [I[0]!, J[2]!, M[0]!, M[1]!], lampS = [S[0]!, S[1]!, S[2]!], lampM = [J[2]!, M[0]!, M[1]!], L = LEVELS;

  // ---- 1. the watchers' rock at the pale cloud: a dome with a long glass that follows the whales, a hut, a bench
  rock(p, L.watch.a, L.watch.b, L.watch.y, 38, 11, 3); { const x = 118, y = L.watch.y; tube(p, x, y - 12, 27, 12, IRON4, 5); box(p, x - 1, y - 13, 29, 1, C[2]!, 5); for (let j = 0; j < 13; j++) { const w = Math.sqrt(169 - j * j); for (let i = -w; i < w; i++) dot(p, x + 13.5 + i, y - 14 - j, i > 2 && i < 7 ? O[1]! : pick([I[0]!, I[1]!, I[2]!, C[0]!, C[1]!, C[2]!], 3.4 - (i * 0.5 - j * 0.6) / 4), 5); }
    line(p, x + 17, y - 20, x + 34, y - 37, I[1]!, 6, 4); line(p, x + 17, y - 21, x + 34, y - 38, C[2]!, 6); line(p, x + 17, y - 20, x + 34, y - 37, I[2]!, 6, 2); box(p, x + 33, y - 40, 3, 6, S[1]!, 6); box(p, x + 4, y - 9, 6, 9, I[0]!, 6); box(p, x + 5, y - 8, 4, 8, O[1]!, 6); pane(x + 14, y - 9, 8, 4, sea);
    box(p, 152, y - 4, 13, 1, F[2]!, 6); box(p, 153, y - 3, 1, 3, F[1]!, 6); box(p, 163, y - 3, 1, 3, F[1]!, 6); lampOn(p, 170, y, 6, lampM, mint); box(p, 106, y - 17, 1, 17, I[2]!, 5); for (let k = 0; k < 3; k++) box(p, 103, y - 17 + k * 3, 7 - k * 2, 1, I[1]!, 5); }
  for (const [x, y, w, d, s] of [[34, 238, 30, 17, 12], [186, 226, 20, 12, 13], [62, 92, 18, 9, 14]] as const) { rock(p, x, x + w, y, d, s, 2); if (s === 12) { crystal(p, x + 11, y, 9, 3, mint); tree(p, x + 21, y, 12, 0, 3); } }

  // ---- 2. the sun farm: a long beam, eight sails on it, and a path for those who clean them
  { const y = L.farm.y; truss(p, L.farm.a, y + 5, L.farm.b - L.farm.a, 8, 3); slab(p, L.farm.a, y, L.farm.b - L.farm.a, 5, 5); rail(p, L.farm.a, L.farm.b, y, 4);
    for (const [k, x] of SAILS.entries()) for (const up of [true, false]) { const top = up ? y - 62 : y + 17, hh = 50, w = 30, lean = up ? 7 : -7, X = (j: number) => Math.round(x + (up ? hh - j : j) / hh * lean); post(p, x + 14, up ? y - 13 : y + 12, 2, 14, 3);
      for (let j = 0; j < hh; j++) { const a = X(j); for (let i = 0; i < w; i++) { const edge = i < 1 || i >= w - 1 || j < 1 || j >= hh - 1, grid = i % 6 === 5 || j % 7 === 6, g = ((i + j * 0.7 + k * 9) % 46) / 46; dot(p, a + i, top + j, edge ? (i < 1 || j < 1 ? C[1]! : I[1]!) : grid ? K[1]! : g < 0.14 ? S[1]! : h2(i / 6 | 0, (j / 7 | 0) + k * 9, up ? 51 : 52) < 0.13 ? K[2]! : S[0]!, 4); } } }
    tube(p, 370, y - 22, 9, 22, IRON4, 6); box(p, 369, y - 23, 11, 2, C[1]!, 6); pane(372, y - 17, 4, 4, sky); tube(p, 203, y - 15, 8, 15, IRON4, 6); box(p, 202, y - 16, 10, 1, C[2]!, 6); lampOn(p, 290, y, 4, lampS, blue); }

  // ---- 3. the bakery: a glazed ring that turns round a tower with an oven in it, as in the chosen picture; and under it a gallery of glass, where they sell the loaves
  station(p, HOME.x, HOME.y, warm);
  { const { a, b, y } = L.gallery, top = y - 21; tube(p, HOME.x - 5, HOME.y + 26, 11, top - HOME.y - 24, IRON4, 5);
    for (let x = a; x < b; x++) for (let j = top + 1; j < y; j++) dot(p, x, j, j > y - 6 ? F[0]! : j > top + 14 ? R[0]! : (x - a) % 18 < 9 && j > top + 9 ? O[2]! : O[1]!, 3);   // its back wall, dim, with a skirting
    slab(p, a - 2, y, b - a + 4, 6, 6); box(p, a - 2, top - 1, b - a + 2, 2, I[2]!, 6); box(p, a - 2, top - 2, b - a + 2, 1, C[2]!, 6); for (let x = a; x <= b; x += 18) { box(p, x - 1, top, 2, 21, I[1]!, 4); box(p, x - 1, top, 1, 21, I[2]!, 4); }
    // the shop: shelves, a counter, the oven's mouth
    const s = SHOP.x; box(p, s, y - 18, SHOP.w, 18, F[0]!, 4); box(p, s, y - 18, SHOP.w, 1, F[2]!, 4); for (let r = 0; r < 2; r++) { box(p, s + 16, y - 11 + r * 5 - 3, 26, 1, F[2]!, 5); for (let i = 0; i < 6; i++) if (h2(i, r, 8) < 0.85) { box(p, s + 17 + i * 4, y - 11 + r * 5 - 5, 3, 2, F[3 - (i + r) % 2]!, 5); dot(p, s + 17 + i * 4, y - 11 + r * 5 - 5, A[2]!, 5); } }
    box(p, s + 2, y - 14, 12, 14, F[1]!, 5); box(p, s + 4, y - 10, 8, 7, A[0]!, 5); box(p, s + 5, y - 9, 6, 5, A[1]!, 5); box(p, s + 6, y - 6, 4, 2, A[2]!, 5); for (let i = 0; i < SHOP.w + 4; i++) box(p, s - 2 + i, y - 21, 1, 4 + (i % 4 === 1 || i % 4 === 2 ? 1 : 0), i % 8 < 4 ? R[3]! : C[2]!, 7); halo(p, s + 20, y - 8, 46, 22, warm, 254, 0.8);
    word(p, 'BREAD', s + 9, top - 10, A[2]!, 6); box(p, s + 6, top - 12, 30, 1, I[1]!, 5); box(p, s + 6, top - 4, 30, 1, I[1]!, 5); for (const x of [s + 6, s + 35]) box(p, x, top - 12, 1, 11, I[1]!, 5);
    box(p, 747, y - 4, 12, 1, F[2]!, 5); box(p, 748, y - 3, 1, 3, F[1]!, 5); box(p, 757, y - 3, 1, 3, F[1]!, 5); for (const x of [762, 868]) { box(p, x, y - 4, 5, 4, I[1]!, 5); box(p, x, y - 4, 5, 1, I[2]!, 5); tree(p, x + 1, y - 3, 11, 0, 5); }
    post(p, a - 6, top + 2, 4, 20, 6); box(p, a - 9, top + 6, 4, 11, I[2]!, 6); box(p, a - 9, top + 6, 1, 11, C[2]!, 6); }

  // ---- 4. the docks: three decks, a lift, a tower that watches, a crane, and a ship they are building
  { const q = L.quay, b = L.bay, y3 = L.yard.y; for (const x of [902, 958, 1022, 1052]) { post(p, x, q.y + 5, 3, b.y - q.y - 5, 2); if (x > 910) post(p, x, b.y + 5, 3, y3 - b.y - 5, 2); } line(p, 904, q.y + 30, 958, b.y, I[0]!, 2); line(p, 958, b.y + 6, 1022, y3, I[0]!, 2); line(p, 1022, b.y + 6, 958, y3, I[0]!, 2);
    slab(p, q.a, q.y, q.b - q.a, 6, 6); slab(p, b.a, b.y, b.b - b.a, 6, 6); slab(p, L.yard.a, y3, L.yard.b - L.yard.a, 6, 7); truss(p, L.yard.a + 6, y3 + 7, L.yard.b - L.yard.a - 20, 9, 3); rail(p, q.a, q.b - 20, q.y, 4); rail(p, b.a + 60, b.b - 20, b.y, 4);
    for (const x of [q.a, q.a + 1]) for (let j = 0; j < 6; j++) dot(p, x, q.y + j, (j + x) % 4 < 2 ? C[2]! : K[1]!, 6); for (let i = 0; i < 18; i++) dot(p, b.a + i, b.y + 2, i % 6 < 3 ? C[2]! : K[1]!, 6);
    truss(p, GANTRY.a, GANTRY.y - 3, GANTRY.b - GANTRY.a, 5, 4, 6);
    // the tower: a drum with a crown of windows
    const T = TOWER; tube(p, T.x + 12, T.y - 48, 22, 48, IRON4, 5); for (let j = T.y - 44; j < T.y - 4; j += 8) box(p, T.x + 12, j, 22, 1, I[0]!, 5); for (let k = 0; k < 3; k++) pane(T.x + 17 + (k % 2) * 7, T.y - 39 + k * 9, 4, 4, sky); box(p, T.x + 19, T.y - 10, 7, 10, I[0]!, 6); box(p, T.x + 20, T.y - 9, 5, 9, O[1]!, 6);
    for (let j = 0; j < 15; j++) { const w = j < 3 ? 17 + j * 2 : j < 10 ? 23 - (j - 3) * 0.35 : 20 - (j - 10) * 2.4; for (let i = -w; i <= w; i++) dot(p, T.x + 23 + i, T.y - 62 + j, pick([I[0]!, I[1]!, I[2]!, C[0]!, C[1]!, C[2]!], 3.3 - (i + 6) / 6 + (j < 3 ? 1 : j > 10 ? -1.4 : 0)), 6); } for (let k = 0; k < 6; k++) pane(T.x + 4 + k * 6 + (k > 2 ? 1 : 0), T.y - 58, 5, 5, sea); box(p, T.x + 22, T.y - 76, 1, 14, I[2]!, 5); box(p, T.x + 18, T.y - 70, 9, 1, I[1]!, 5); box(p, T.x + 30, T.y - 71, 1, 9, I[2]!, 5);
    // the lift, crates, tanks, a board with bays
    box(p, LIFT.x, 70, LIFT.w, y3 - 70, O[1]!, 3); for (const x of [LIFT.x, LIFT.x + LIFT.w - 1]) box(p, x, 70, 1, y3 - 70, I[2]!, 5); for (let j = 74; j < y3; j += 7) box(p, LIFT.x + 1, j, LIFT.w - 2, 1, I[0]!, 3); box(p, LIFT.x - 2, 66, LIFT.w + 4, 5, I[1]!, 5); box(p, LIFT.x - 2, 66, LIFT.w + 4, 1, C[1]!, 5);
    const ramps = [[J[0]!, J[1]!, J[2]!], [R[0]!, R[2]!, R[3]!], [K[2]!, S[0]!, S[1]!], [I[0]!, I[1]!, C[0]!]]; for (const [x, y, w, hh, r] of [[966, q.y, 18, 9, 0], [968, q.y - 9, 14, 7, 2], [934, q.y, 14, 8, 3], [978, b.y, 20, 11, 1], [1000, b.y, 18, 10, 0], [984, b.y - 11, 18, 9, 2], [1028, b.y, 16, 9, 3], [1034, y3, 20, 11, 2], [1036, y3 - 11, 15, 8, 1]] as const) crate(p, x, y, w, hh, ramps[r]!, 5, C[1]!);
    for (const x of [911, 926]) { tube(p, x, b.y - 22, 12, 20, [R[0]!, R[1]!, R[2]!, R[3]!, R[4]!], 5); box(p, x + 1, b.y - 24, 10, 2, C[0]!, 5); box(p, x, b.y - 12, 12, 2, C[1]!, 5); box(p, x + 1, b.y - 2, 2, 2, I[1]!, 5); box(p, x + 9, b.y - 2, 2, 2, I[1]!, 5); }
    for (const [x, y] of [[892, q.y], [956, b.y], [930, y3], [1024, y3]] as const) lampOn(p, x, y, 5, lampS, blue, 14);
    // the ship on the yard: ribs, half its skin on
    const X = HULL.x, w = HULL.w; for (let i = 0; i < w; i++) { const u = i / w, t = Math.sin(Math.min(1, u * 1.5 + 0.12) * Math.PI / 2) * (u > 0.8 ? 1 - (u - 0.8) * 2.6 : 1), hi = 21 * t, base = y3 - 5; if (u < 0.45) for (let j = 0; j < hi; j++) dot(p, X + i, base - j, pick([I[1]!, C[0]!, C[1]!, C[2]!], (j / hi) * 3.2 + (i % 12 === 0 ? -1 : 0.5)), 5); else if (i % 6 < 2) box(p, X + i, base - hi, 1, hi, i % 6 ? I[1]! : I[2]!, 5); dot(p, X + i, base - hi, I[2]!, 5); dot(p, X + i, base, I[2]!, 5); if (i % 15 === 7) box(p, X + i, base, 3, 5, I[1]!, 5); } pane(X + 8, y3 - 18, 6, 5, sky); post(p, X + 34, y3 - 34, 2, 34, 4); post(p, X + 62, y3 - 34, 2, 34, 4); box(p, X + 30, y3 - 34, 38, 2, F[2]!, 4); }
  // a tunnel of glass from the docks down to the garden
  for (let x = 1078; x < 1102; x++) { const u = (x - 1078) / 24, y = Math.round(164 + 8 * smooth(0, 1, u)); box(p, x, y - 17, 1, 17, O[1]!, 3); box(p, x, y, 1, 2, C[0]!, 6); box(p, x, y + 2, 1, 3, I[1]!, 6); box(p, x, y - 18, 1, 1, C[2]!, 6); if ((x - 1078) % 8 === 0) box(p, x, y - 18, 1, 18, I[1]!, 4); }

  // ---- 5. the garden under glass: a bowl of earth with houses, trees, a pond, hens; and the wheel beside it, with a square at its foot
  { const D = DOME, y = D.y; for (let i = -D.r; i <= D.r; i++) { const d = Math.sqrt(1 - (i / (D.r + 1)) ** 2), low = 9 + d * 36; for (let j = 0; j < low; j++) { const c = j < 2 ? J[i % 5 ? 3 : 2]! : j < 5 + noise2(i / 5 + 30, 1, 3) * 5 ? F[noise2(i / 3 + 40, j / 2, 4) > 0.5 ? 0 : 1]! : j < 11 ? pick(IRON4, 3.6 - i / 26) : pick([O[2]!, I[0]!, I[1]!, I[2]!, C[0]!], 2.7 - i / 32 - j / 26 + (j % 9 === 0 ? -1 : 0)); dot(p, D.x + i, y + j, c, 5); } } for (let k = -4; k <= 4; k++) pane(D.x + k * 13 - 2, y + 15, 5, 3, k % 2 ? sea : sky); tube(p, D.x - 5, y + 43, 10, 9, IRON4, 4); box(p, D.x - 9, y + 50, 18, 3, I[1]!, 4);
    // inside: a soft sky of its own, hills, then houses
    for (let j = 1; j < 66; j++) { const w = D.r * Math.sqrt(1 - (j / 68) ** 2) - 1; for (let i = -w; i <= w; i++) { const hill = 13 + 7 * Math.sin(i / 17 + 1) + 4 * Math.sin(i / 7), hill2 = 7 + 4 * Math.sin(i / 11 + 4); dot(p, D.x + i, y - j, j < hill2 ? J[1]! : j < hill ? J[0]! : pick([O[3]!, K[2]!, O[2]!, O[1]!], (j - 12) / 17 + (dith(D.x + i, j) - 0.5) * 0.7), 1); } }
    const house = (x: number, w: number, hh: number, roof: number[], hue: number[], round = false) => { box(p, x, y - hh, w, hh, C[1]!, 4); box(p, x, y - hh, 1, hh, C[2]!, 4); box(p, x + w - 3, y - hh, 3, hh, C[0]!, 4); if (round) oval(p, x + w / 2 - 0.5, y - hh, w / 2 + 1, w / 3, roof[1]!, 3); else for (let j = 0; j < 7; j++) { box(p, x - 2 + j, y - hh - 1 - j, w + 4 - j * 2, 1, roof[j % 3 ? 1 : 0]!, 4); dot(p, x - 2 + j, y - hh - 1 - j, roof[2]!, 4); } box(p, x + 3, y - 10, 6, 10, F[1]!, 4); box(p, x + 4, y - 9, 4, 9, F[0]!, 4); for (let i = 12; i + 4 < w; i += 7) pane(x + i, y - 9, 4, 4, hue); if (hh > 17) for (let i = 4; i + 4 < w; i += 7) pane(x + i, y - 18, 4, 4, hue); };
    house(1112, 26, 13, [J[0]!, J[1]!, J[2]!], sky); house(1187, 24, 21, [R[1]!, R[2]!, R[3]!], sea); house(1144, 18, 12, [S[0]!, S[0]!, S[1]!], sky, true);
    tree(p, 1106, y, 17, 1, 4); tree(p, 1141, y, 27, 0, 3); tree(p, 1168, y, 22, 2, 4); tree(p, 1181, y, 19, 1, 3); tree(p, 1216, y, 25, 0, 4); tree(p, 1231, y, 15, 1, 4);
    for (let i = 0; i < 19; i++) { box(p, 1163 + i, y, 1, 2, i % 5 ? M[0]! : M[1]!, 6); box(p, 1163 + i, y + 2, 1, 1, J[2]!, 6); } for (let k = 0; k < 5; k++) { box(p, 1192 + k * 5, y - 2, 4, 2, J[2]!, 6); dot(p, 1193 + k * 5, y - 3, k % 2 ? R[4]! : J[3]!, 6); }
    // the shell: ribs of iron, and a light that slides over it from the sun
    for (let k = 0; k <= 300; k++) { const a = Math.PI * (1 + k / 300), X = D.x + Math.cos(a) * D.r, Y = y - 1 + Math.sin(a) * 68; dot(glass, X, Y, k < 170 ? C[2]! : I[2]!, 9); dot(glass, X + (k < 150 ? 1 : -1), Y + 0.5, k < 130 ? M[1]! : I[1]!, 9); } for (const u of [-0.62, -0.22, 0.22, 0.62]) for (let j = 0; j < 68; j++) { const X = D.x + u * D.r * Math.sqrt(1 - (j / 68.5) ** 2); if (j < 66) dot(glass, X, y - 1 - j, u < 0 ? I[2]! : I[1]!, 9); } for (let k = 0; k < 60; k++) { const a = Math.PI * (1.14 + k / 230); for (let r = 0; r < (k % 40 < 30 ? 3 : 1); r++) dot(glass, D.x + Math.cos(a) * (D.r - 6 - r), y + Math.sin(a) * (62 - r), r ? S[1]! : S[2]!, 9); }
  }
  { const W = WHEEL, q = L.square; slab(p, q.a, q.y, q.b - q.a, 6, 7); truss(p, q.a + 4, q.y + 7, q.b - q.a - 12, 9, 3); for (const s of [-1, 1]) { line(p, W.x + s * 3, W.y, W.x + s * 21, q.y, I[1]!, 2, 1); line(p, W.x + s * 3 - 1, W.y, W.x + s * 21 - 1, q.y, I[2]!, 2, 1); line(p, W.x + s * 3 + 1, W.y, W.x + s * 21 + 1, q.y, I[0]!, 2, 1); }
    box(p, W.x - 16, q.y - 3, 32, 3, I[1]!, 5); box(p, W.x - 16, q.y - 3, 32, 1, C[1]!, 5); lampOn(p, 1254, q.y, 5, lampM, mint); lampOn(p, 1350, q.y, 5, lampM, mint);
    const kiosk = (x: number, w: number, a: number, name: string) => { box(p, x, q.y - 14, w, 14, I[1]!, 5); box(p, x, q.y - 14, 1, 14, C[0]!, 5); box(p, x + 2, q.y - 11, w - 4, 6, O[2]!, 5); box(p, x + 2, q.y - 5, w - 4, 1, C[1]!, 5); for (let i = 0; i < w + 2; i++) box(p, x - 1 + i, q.y - 18, 1, 4 + (i % 4 === 1 ? 1 : 0), i % 8 < 4 ? a : C[2]!, 6); word(p, name, x + Math.round((w - name.length * 5 + 1) / 2), q.y - 25, S[2]!, 6); }; kiosk(1260, 26, J[2]!, 'FRUIT'); kiosk(1322, 24, S[0]!, 'POST'); box(p, 1318, q.y - 6, 3, 6, S[0]!, 5); box(p, 1318, q.y - 6, 3, 1, S[2]!, 5); }

  // ---- 6. the rocks where they mine: a hut, a hoist, rails with carts, and green crystal in the cracks
  rock(p, L.rockA.a, L.rockA.b, L.rockA.y, 44, 21, 3); rock(p, L.rockB.a, L.rockB.b, L.rockB.y, 34, 25, 3); rock(p, L.rockC.a, L.rockC.b, L.rockC.y, 60, 29, 3);
  for (const [x, y, w, d, s] of [[1466, 236, 26, 14, 31], [1546, 92, 22, 12, 32], [1392, 84, 34, 18, 33], [1512, 200, 16, 9, 34], [1610, 146, 30, 17, 35]] as const) rock(p, x, x + w, y, d, s, 2);
  { const a = L.rockA.y, b = L.rockB.y, c = L.rockC.y; box(p, 1388, a - 14, 24, 14, I[1]!, 5); box(p, 1388, a - 14, 1, 14, C[1]!, 5); for (let k = 0; k < 24; k += 3) box(p, 1388 + k, a - 13, 1, 13, I[0]!, 5); for (let j = 0; j < 4; j++) box(p, 1386 + j, a - 15 - j, 28 - j * 2, 1, j === 3 ? C[2]! : I[2]!, 5); box(p, 1392, a - 10, 6, 10, O[1]!, 6); pane(1402, a - 10, 6, 5, sea); word(p, 'ORE', 1392, a - 26, S[2]!, 5); box(p, 1398, a - 20, 1, 2, I[1]!, 5);
    crystal(p, 1442, a, 14, 5, mint); crystal(p, 1420, a + 30, 10, 5, mint, -1); crystal(p, 1500, b + 26, 9, 5, mint, -1); crystal(p, 1472, b, 9, 5, mint); lampOn(p, 1430, a, 5, lampS, blue);
    post(p, 1514, b - 34, 3, 34, 5); box(p, 1496, b - 36, 34, 3, I[1]!, 5); box(p, 1496, b - 36, 34, 1, C[1]!, 5); line(p, 1514, b - 22, 1500, b - 34, I[2]!, 5); for (let j = 0; j < 12; j++) for (let i = 0; i < 14 - j / 2; i++) dot(p, 1482 + i + j / 4, b - 12 + j, pick(IRON4, 3.6 - i / 4), 5); box(p, 1486, b - 6, 5, 6, O[1]!, 6);
    for (let x = TRACK.a; x < TRACK.b; x++) { dot(p, x, c - 1, I[2]!, 5); if (x % 4 === 0) dot(p, x, c, F[1]!, 5); } for (let j = 0; j < 17; j++) { const w = 9 * Math.sqrt(1 - (j / 17) ** 2) + 1; box(p, 1622 - w, c - 1 - j, w * 2, 1, O[0]!, 6); dot(p, 1622 - w - 1, c - 1 - j, C[0]!, 6); dot(p, 1622 + w, c - 1 - j, F[0]!, 6); } for (const [x, s] of [[1552, 17], [1598, 11], [1640, 20]] as const) crystal(p, x, c, s, 5, mint); lampOn(p, 1584, c, 5, lampS, blue); crystal(p, 1560, c + 30, 12, 5, mint, -1); crystal(p, 1602, c + 42, 14, 5, mint, -1);
    // the ways between them: a ramp with a hand rope from the square, and two iron ladders that lean at the rocks
    for (let x = 1356; x < 1388; x++) { const y = Math.round(L.square.y + (a - L.square.y) * clamp((x - 1360) / 24, 0, 1)); box(p, x, y, 1, 1, C[1]!, 6); box(p, x, y + 1, 1, 2, x % 4 ? I[1]! : I[0]!, 6); dot(p, x, y - 9, C[0]!, 4); if (x % 10 === 7) box(p, x, y - 9, 1, 9, I[2]!, 4); }
    for (const [x0, y0, x1, y1] of [[1450, a, 1466, b], [1550, c, 1528, b]] as const) for (let y = y0; y >= y1 - 3; y--) { const X = Math.round(x0 + (x1 - x0) * (y0 - y) / (y0 - y1)); dot(p, X - 3, y, C[1]!, 6); dot(p, X + 3, y, I[2]!, 6); if (y % 4 === 0) box(p, X - 2, y, 5, 1, C[0]!, 6); } }
  return { p, panes, glass, cloud: pale(h), warm, mint, h };
}

// The bakery up here, as in the chosen picture. The glaze and its sprinkles turn (orbit-move.ts).
function station(p: View, x: number, y: number, warm: Table[]) {
  halo(p, x, y, 62, 40, warm.slice(0, 2), 4, 0.8);
  for (const s of [-1, 1]) { box(p, s < 0 ? x - 70 : x + 38, y - 2, 32, 2, I[1]!, 5); for (let k = 0; k < 2; k++) for (const v of [-1, 1]) { const X0 = x + s * (53 + k * 12) - 5, Y0 = v < 0 ? y - 17 : y + 3; box(p, X0 - 1, Y0 - 1, 11, 15, I[0]!, 5); for (let j = 0; j < 13; j++) for (let i = 0; i < 9; i++) dot(p, X0 + i, Y0 + j, i % 3 === 2 || j % 4 === 3 ? K[1]! : (i + j) % 11 < 3 ? S[1]! : S[0]!, 5); box(p, X0, Y0, 1, 13, S[2]!, 5); } }
  const rise = new Map<number, number>(), ring = (front: boolean) => { for (let k = 0; k < 420; k++) { const a = k / 420 * Math.PI * 2; if (Math.sin(a) > 0 !== front) continue; const X0 = x + Math.cos(a) * 33, Y0 = y + 3 + Math.sin(a) * 11, l = 0.5 - Math.cos(a) * 0.5, fat = 8; for (let i = -fat; i <= fat; i++) for (let j = -fat; j <= fat; j++) { const d = Math.hypot(i, j * 1.15) / fat; if (d >= 1) continue; const n = Math.sqrt(1 - d * d), v = clamp(-i / fat * 0.45 - j / fat * 0.6 + n * 0.5, 0, 1), drip = 1.5 + Math.sin(a * 11) * 2.2, o = Math.round(Y0 + j + p.oy) * p.w + Math.round(X0 + i), deep = Y0 * 100 + n * 100; if (deep < (rise.get(o) ?? -1e9)) continue; rise.set(o, deep); dot(p, X0 + i, Y0 + j, j < drip ? pick(R, 1.1 + v * 3.6 + l * 0.5) : pick(F, 0.3 + v * 3.4 + l * 0.9), front ? 7 : 5); } } };
  ring(false);
  for (let j = -36; j <= 26; j++) { const hw = j < -22 ? Math.round(Math.sqrt(Math.max(0, 81 - ((j + 22) * 0.7) ** 2))) : j < 14 ? 9 : 9 - Math.round((j - 14) * 0.55); for (let i = -hw; i <= hw; i++) { const u = i / (hw + 1), v = 2.8 - (u + 0.35) * 2.2 - Math.abs(u + 0.35) * 0.8; dot(p, x + i, y + j, j < -22 ? pick(R, v + 1.6) : j % 9 === 0 ? I[0]! : pick([I[0]!, I[1]!, I[2]!, C[1]!], v), 6); } }
  for (const j of [-20, -12]) for (let i = 0; i < 4; i++) { box(p, x - 7 + i * 4, y + j, 3, 4, A[1]!, 6); box(p, x - 7 + i * 4, y + j, 3, 2, A[2]!, 6); }
  box(p, x - 12, y - 22, 25, 2, I[2]!, 6); box(p, x - 12, y - 20, 25, 1, I[0]!, 6); box(p, x + 3, y - 42, 4, 9, I[1]!, 6); box(p, x + 3, y - 42, 1, 9, C[1]!, 6); box(p, x + 2, y - 43, 6, 2, C[0]!, 6); box(p, x - 4, y - 46, 1, 11, I[2]!, 6);
  ring(true);
}

// ---- the pale cloud: banks of it at the left end, on a plane behind the towns.
function pale(h: number): View {
  const k = SLIDE.cloud, oy = FRAME(h), p: View = { ...paper(Math.ceil((WIDE + OUT) * k) + SPAN + 40, h), ox: Math.ceil(633 * k) - 252 + (SPAN >> 1), oy }, puffs: [number, number, number][] = [];
  for (let n = 0; n < 74; n++) { const u = h2(n, 1, 61), x = -430 + u * 490, low = 262 - 96 * smooth(60, -300, x); puffs.push([x, low + (h2(n, 2, 61) - 0.35) * 70, 15 + h2(n, 3, 61) * 27 * smooth(80, -160, x)]); } for (let n = 0; n < 16; n++) puffs.push([-330 + h2(n, 4, 61) * 170, 30 + h2(n, 5, 61) * 34, 8 + h2(n, 6, 61) * 13]);
  const f = new Float32Array(p.w * h), m = new Float32Array(p.w * h); // f: how high the bank rises toward us; m: how deep inside it we are
  for (const [x, y, r] of puffs) for (let j = Math.max(0, Math.floor(y + oy - r)); j < Math.min(h, y + oy + r); j++) for (let i = Math.max(0, Math.floor(x + p.ox - r)); i < Math.min(p.w, x + p.ox + r); i++) { const dx = (i - x - p.ox) / r, dy = (j - y - oy) * 1.12 / r, d = 1 - dx * dx - dy * dy; if (d > 0) { const o = j * p.w + i, v = Math.sqrt(d) * r; m[o] = m[o]! + d; if (v + y * 0.5 > f[o]!) f[o] = v + y * 0.5; } }
  const q = blur(f, p.w, h, 1, 1);
  for (let j = 0; j < h; j++) for (let i = 0; i < p.w; i++) { const o = j * p.w + i; if (!m[o]) continue; const n = fbm(i / 17 + 9, j / 9, 63, 5), e = m[o]! + (n - 0.5) * 1.5, soft = dith(i, j); if (e < 0.12 + soft * 0.3) continue;
    const a = q[Math.max(0, j - 2) * p.w + Math.max(0, i - 2)]!, b = q[Math.min(h - 1, j + 2) * p.w + Math.min(p.w - 1, i + 2)]!, lit = clamp((b - a) * 0.34, -2, 2), l = 4.1 + lit + (n - 0.5) * 3.4 - smooth(150, 300, j - oy) * 1.9 - smooth(-180, 40, i - p.ox) * 1.2 + (e < 0.5 ? -0.5 : 0) + (soft - 0.5) * 0.55; p.px[o] = pick([S[0]!, I[1]!, I[1]!, I[2]!, C[0]!, C[1]!, C[2]!, C[2]!], l); p.z[o] = 1; }
  return p;
}
