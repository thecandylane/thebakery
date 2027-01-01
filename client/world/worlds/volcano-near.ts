// Volcano, what is near: 1600 cells of rock from the jungle terraces over the village, the shore, the ledge of the one who sleeps, the smithy and the cave to the plain of ash.
// Everything is painted in the dark first; then the light of every fire falls on it (shine), most on the edge that is turned to it.
// Heights are counted in cells from the foot of the screen, and grow a little with it (tall).
import { art, box, clamp, dith, dot, fbm, h2, line, noise2, oval, paper, smooth } from './paper.ts';
import type { Pix } from './paper.ts';
import { B, E, F, K, L, N, R, S, UP, W, pick } from './volcano-ink.ts';

export const NX = 393, WIDE = 1600;   // NX: where the painting the owner chose begins on this plane
export const tall = (h: number) => clamp(h / 300, 0.74, 1.3);
const KEYS = [[0, 118], [50, 118], [66, 97], [112, 97], [128, 76], [166, 76], [182, 56], [204, 56], [222, 46], [374, 46], [412, 15], [727, 16], [765, 51], [873, 51], [915, 70], [1068, 71], [1106, 104], [1160, 104], [1184, 128], [1356, 128], [1378, 104], [1402, 60], [1428, 34], [1520, 33], [1600, 36]];
const keyed = (ks: number[][], x: number) => { let i = 0; while (i < ks.length - 2 && ks[i + 1]![0]! <= x) i++; const a = ks[i]!, b = ks[i + 1]!, u = clamp((x - a[0]!) / (b[0]! - a[0]!), 0, 1); return a[1]! + (b[1]! - a[1]!) * u; };
const rough = (x: number) => (x > 408 && x < 730 ? 1 : x > 1430 ? 0.8 : x < 222 || (x > 374 && x < 760) || (x > 1068 && x < 1430) ? 0.45 : 0.16);
export const groundUp = (x: number, h: number) => keyed(KEYS, x) * tall(h) + ((noise2((x - NX) / 9, 1, 91) - 0.5) * 6 + (noise2((x - NX) / 31, 2, 91) - 0.5) * 7) * rough(x);   // how high the ground is there
export const caveUp = (x: number, h: number) => keyed([[1170, 22], [1376, 20], [1426, 33.5]], x) * tall(h) + (noise2(x / 7, 5, 93) - 0.5) * 2;
export const PIER = 66, JETTY = 27, BRANCH = 176, LOW = 150, SHELF = 66;   // the heights of the other places one can stand on
export const boughBend = (x: number) => Math.sin(x / 11) * 1.6 + Math.sin(x / 27) * 1.8;   // a bough is no ruler
export const colTop = (x: number, h: number) => { const k = Math.floor((x - NX - 4) / 13), u = (4 + k * 13) / 480; return h - Math.round(h * (0.70 + u * 0.95) + (h2(k, 1, 98) - 0.5) * 24); };   // the back row of the basalt columns

export const DENS = [{ a: 70, b: 104, up: 60, hi: 8, out: 116 }, { a: 186, b: 214, up: 24, hi: 7, out: 221 }, { a: 984, b: 1014, up: 44, hi: 8, out: 1022 }];   // nests under the ground, and where their way comes out
export interface Hot { x: number; y: number; r: number; a: number; beat?: number }   // a light, y down from the top; r its reach, a its strength
export interface Vein { x: number; y: number; s: number; q: number; hot: number }
export interface Near { pix: Pix; hots: Hot[]; veins: Vein[]; fires: { x: number; y: number; w: number; tall: number; z: number }[]; vents: { x: number; y: number; big: number; col: number }[]; gems: { x: number; y: number; r: number; s: number }[]; panes: { x: number; y: number; w: number; h: number; s: number }[]; up: Float32Array }

// a crown of leaves: balls of them, each lit from l
function crown(p: Pix, x: number, y: number, r: number, z: number, seed: number, dim = 0, lx = 1) {
  for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r * 1.25); i <= r * 1.25; i++) {
    const d = Math.sqrt((i / 1.25) ** 2 + j * j) / (r * (0.72 + 0.5 * noise2((x + i) / 3.1, (y + j) / 2.7, seed))); if (d >= 1) continue;
    const n = Math.sqrt(1 - d * d), leaf = noise2((x + i) / 2.2, (y + j) / 1.6, seed + 4);
    dot(p, x + i, y + j, pick(L, 0.5 + n * 1.2 + clamp(i / r * 0.55 * lx - j / r * 0.75, -0.6, 1) * 2 + (leaf - 0.5) * 2.4 - dim), z);
  }
}
function trunk(p: Pix, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, z: number, ramp = B, dim = 0) { // from the foot up
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let k = 0; k <= n; k++) { const u = k / n, w = w0 + (w1 - w0) * u, x = x0 + (x1 - x0) * u + Math.sin(u * 5 + x0) * w0 * 0.16, y = y0 + (y1 - y0) * u; for (let i = 0; i < w; i++) dot(p, x - w / 2 + i, y, pick(ramp, 0.5 + i / w * 1.7 + (h2(Math.floor(i + x0), Math.floor(k / 5), 4) < 0.3 ? 0.8 : 0) - dim), z); }
}
export function palm(p: Pix, x: number, y: number, up: number, bend: number, z: number, seed: number, dim = 0) {
  for (let k = 0; k <= up; k++) { const u = k / up, cx = x + bend * u * u; for (let i = 0; i < (u < 0.12 ? 4 : 3); i++) dot(p, cx + i - 1, y - k, pick(B, (k % 4 === 0 ? 0.6 : 1.4) + i * 0.7 - dim), z); }
  const tx = x + bend, ty = y - up;
  for (let f = 0; f < 9; f++) { const a = -Math.PI * (f / 8) + (h2(f, seed, 3) - 0.5) * 0.2, len = 15 + h2(f, seed, 5) * 7;
    for (let k = 0; k <= len; k++) { const u = k / len, X = tx + Math.cos(a) * k * 1.05, Y = ty + Math.sin(a) * k * 0.62 + u * u * 13; dot(p, X, Y, pick(L, 2.6 + Math.cos(a) * 0.8 - dim), z); if (k > 1) { const hang = Math.round(4.5 * Math.sin(Math.min(1, u * 1.15) * Math.PI)); for (let j = 1; j <= hang; j++) if ((k + j) % 3) dot(p, X - (Math.cos(a) > 0 ? 1 : -1) * j * 0.4, Y + j, pick(L, 2 + Math.cos(a) * 0.6 - j * 0.3 - dim), z); } } }
  for (const [i, j] of [[-1, 1], [1, 2], [2, 0]]) oval(p, tx + i!, ty + j! + 1, 1, 1, B[4]!, z);
}
function fern(p: Pix, x: number, y: number, r: number, z: number, seed: number, dim = 0) { for (let f = 0; f < 7; f++) { const a = -Math.PI * (0.08 + 0.84 * f / 6), len = r * (0.7 + h2(f, seed, 6) * 0.5); for (let k = 0; k <= len; k++) { const u = k / len, X = x + Math.cos(a) * k, Y = y + Math.sin(a) * k * (1.1 - u * 0.75); dot(p, X, Y, pick(L, 2.4 - dim + u), z); if (k % 2 && k > 2) dot(p, X, Y + 1, pick(L, 1.6 - dim), z); } } }
function taro(p: Pix, x: number, y: number, z: number, seed: number) { for (let f = 0; f < 3; f++) { const a = (f - 1) * 0.6 + (h2(f, seed, 7) - 0.5) * 0.4, up = 6 + h2(f, seed, 8) * 5, X = x + Math.sin(a) * up, Y = y - Math.cos(a) * up; line(p, x, y, X, Y, L[1]!, z); for (let j = 0; j < 4; j++) box(p, X - (3 - j), Y + j - 1, 2 * (3 - j) + 1, 1, L[j === 0 ? 4 : j === 1 ? 3 : 2]!, z); } }
// thatch from the ridge down: x the middle, y the eaves; rows of straw with a ragged foot
function thatch(p: Pix, x: number, y: number, wide: number, up: number, z: number, dim = 0) {
  for (let j = 0; j < up; j++) { const u = j / up, hw = wide / 2 * (0.16 + 0.84 * u ** 0.8); for (let i = -Math.round(hw); i <= hw; i++) dot(p, x + i, y - up + j, pick(B, 1.6 + (h2(Math.round(x + i), 1, 12) - 0.5) * 1.6 + (j % 5 === 4 ? -1 : 0.4) + i / hw * 0.7 - dim), z); }
  for (let i = -Math.round(wide / 2); i <= wide / 2; i++) box(p, x + i, y, 1, 1 + Math.floor(h2(Math.round(x + i), 2, 12) * 3), pick(B, 1.4 + (i % 3 ? 0 : 1) - dim), z);
  box(p, x - wide * 0.1, y - up - 1, wide * 0.2, 2, B[2]!, z); line(p, x - wide * 0.1 - 3, y - up - 4, x - wide * 0.1 + 2, y - up, B[3]!, z); line(p, x + wide * 0.1 + 3, y - up - 4, x + wide * 0.1 - 2, y - up, B[3]!, z);
}
function hut(p: Pix, x: number, y: number, wide: number, high: number, z: number, o: { lit?: boolean; dim?: number; door?: number }, panes: Near['panes']) { // x the middle, y the floor
  const d = o.dim ?? 0; for (let i = 0; i < wide; i++) for (let j = 0; j < high; j++) dot(p, x - wide / 2 + i, y - j - 1, pick(B, 1.2 + ((i % 4) === 0 ? -0.8 : 0.3) + ((j + (i >> 2) * 3) % 7 === 0 ? -0.5 : 0) + i / wide * 0.6 - d), z);
  const dx = x + (o.door ?? 0); box(p, dx - 5, y - 17, 10, 17, R[1]!, z); box(p, dx - 6, y - 18, 12, 1, B[4]!, z); box(p, dx - 6, y - 17, 1, 17, B[3]!, z); box(p, dx + 5, y - 17, 1, 17, B[3]!, z);
  if (o.lit) { box(p, dx - 4, y - 16, 8, 16, F[3]!, z); box(p, dx - 3, y - 14, 6, 14, F[4]!, z); box(p, dx - 1, y - 9, 3, 9, F[5]!, z); panes.push({ x: dx - 4, y: y - 16, w: 8, h: 16, s: x }); }
  thatch(p, x, y - high + 1, wide + 12, Math.round(wide * 0.52), z, d);
}
const stones = (p: Pix, x: number, y: number, w: number, h: number, z: number, seed: number, cut?: (i: number, j: number) => boolean) => { // a wall of fitted stones; x its left, y its foot
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (cut?.(i, j)) continue; const r = Math.floor(j / 5), o = Math.floor(h2(r, 3, seed) * 9), q = Math.floor((i + o) / 9), e = (i + o) % 9 === 0 || j % 5 === 0; dot(p, x + i, y - j - 1, pick(R, e ? 1 : 2.6 + h2(q, r, seed) * 1.6 + (j % 5 === 4 ? 0.9 : 0)), z); }
};

const BREAD = ['.bbbb.', 'bBbBbb', 'bbbbbb'];
export function paintNear(h: number): Near {
  const w = WIDE, p = paper(w, h), s = tall(h), foot = (x: number) => h - Math.round(up[clamp(Math.round(x), 0, w - 1)]!), up = Float32Array.from({ length: w }, (_, x) => groundUp(x, h));
  const hots: Hot[] = [], veins: Vein[] = [], fires: Near['fires'] = [], vents: Near['vents'] = [], gems: Near['gems'] = [], panes: Near['panes'] = [], Y = (n: number) => h - Math.round(n * s);
  const hz = Math.round(h * 0.685);
  const vein = (pts: number[][], w0: number, w1: number, z: number, hot = 1) => { let len = 0; for (let k = 0; k < pts.length - 1; k++) { const [x0, y0] = pts[k]!, [x1, y1] = pts[k + 1]!, n = Math.ceil(Math.hypot(x1! - x0!, y1! - y0!) * 1.5); for (let i = 0; i < n; i++) { const u = i / n, x = x0! + (x1! - x0!) * u + (noise2(len / 7, 1, 77) - 0.5) * 3, y = y0! + (y1! - y0!) * u, hw = (w0 + (w1 - w0) * (k + u) / (pts.length - 1)) * (0.75 + 0.5 * noise2(len / 9, 2, 78)) / 2; len += 1 / 1.5; for (let j = -Math.ceil(hw); j <= hw; j++) { const X = Math.round(x + j), V = Math.round(y); if (X < 0 || X >= w || V < 0 || V >= h || p.z[V * w + X]! > z) continue; const o = seen.get(V * w + X); if (o) { o.q = Math.min(o.q, Math.abs(j) / (hw + 0.3)); continue; } const v = { x: X, y: V, s: len, q: Math.abs(j) / (hw + 0.3), hot }; seen.set(V * w + X, v); veins.push(v); p.z[V * w + X] = z; p.px[V * w + X] = F[5]!; } } } }, seen = new Map<number, Vein>();

  // ---- behind the ground: dark towers of rock over the slope, the jungle over the terraces
  const tower = (x0: number, x1: number, hi: number, step: number, seed: number, z: number, dim: number) => { for (let x = x0; x < x1; x++) { const n = 1 - Math.abs(2 * fbm(x / step, seed, seed, 3) - 1), e = smooth(0, 26, Math.min(x - x0, x1 - x)), t = Math.round((up[x]! + hi * s * (0.25 + 0.75 * n)) * e + up[x]! * (1 - e)); for (let y = h - t; y < h - up[x]! + 3; y++) { const b = 1 - Math.abs(2 * noise2((x - (y - h + t) * 0.45) / 7, (y - h + t) / 19, seed + 2) - 1); dot(p, x, y, pick(R, 0.4 + b * 1.7 + (y === h - t ? 1.6 : 0) - dim), z); } } };
  tower(890, 1130, 62, 40, 211, 2, 0.2); tower(1090, 1270, 44, 30, 215, 2, 0.4);
  for (const [k, x, u, r] of [[0, -4, 172, 26], [1, 28, 196, 24], [2, 62, 186, 26], [3, 96, 200, 25], [4, 128, 178, 23], [5, 150, 156, 19], [6, 12, 222, 22], [7, 84, 226, 20], [8, 174, 132, 15], [9, 46, 232, 17]] as const) crown(p, x, Y(u), r * s, 2, 300 + k, 1.3);
  trunk(p, 20, foot(20) + 2, 26, Y(190), 7, 4, 2, B, 0.9); trunk(p, 134, foot(134) + 2, 128, Y(170), 6, 3, 2, B, 0.9); trunk(p, 172, foot(172) + 2, 175, Y(128), 5, 3, 2, B, 0.9);
  // the great tree: its roots, two boughs one can walk on, a hole where the owl lives
  { const f = foot(84), t = Y(214); trunk(p, 84, f + 3, 88, t, 13, 7, 4); for (const [dx, up2] of [[-12, 18], [-7, 26], [8, 25], [14, 16]]) for (let k = 0; k < up2!; k++) { const u = k / up2!; box(p, 84 + dx! * (1 - u) ** 1.7 - 1, f + 2 - k, 3, 1, B[k % 5 ? 2 : 1]!, 4); }
    const b1 = Y(BRANCH), b2 = Y(LOW); for (const [x0, x1, y0, low] of [[34, 158, b1, 0], [88, 196, b2, 1]] as const) for (let x = x0; x < x1; x++) { const q = low ? (x - 88) / 108 : Math.abs(x - 88) / 70, th = Math.max(2, Math.round((8 - 6 * q) + noise2(x / 5, 1, 35) * 2)), y = y0 + Math.round(boughBend(x)); for (let j = 0; j < th; j++) dot(p, x, y + j + 1, pick(B, 3.2 - j * 0.6 + (h2(x >> 2, j, 36) < 0.25 ? -1 : 0)), 4); if (h2(x, 2, 36) < 0.45) dot(p, x, y, L[3]!, 4); if (h2(x, 3, 36) < 0.12) for (let j = 0; j < 3; j++) dot(p, x + j - 1, y - 1 - (j & 1), L[4]!, 4); }
    oval(p, 88, Y(196), 3, 4, R[0]!, 4); oval(p, 88, Y(196) - 1, 2, 3, R[1]!, 4);
    for (const [k, x, u, r] of [[0, 60, 222, 20], [1, 88, 236, 23], [2, 116, 224, 20], [3, 40, 200, 14], [4, 140, 200, 14], [5, 76, 248, 15], [6, 104, 248, 14], [7, 30, 186, 10], [8, 158, 184, 9], [9, 196, 158, 9], [10, 180, 160, 7], [11, 80, 214, 13], [12, 97, 210, 11]] as const) crown(p, x, Y(u), r * s, 4, 320 + k, 0.1);
    for (let k = 0; k < 13; k++) { const x = 38 + k * 12 + h2(k, 1, 33) * 8, y0 = (x < 150 ? b1 : b2) + 3, len = 12 + h2(k, 2, 33) * 34; for (let j = 0; j < len; j++) if (h2(k, j, 34) > 0.12) dot(p, x + Math.sin(j / 6 + k) * 1.3, y0 + j, L[j % 5 === 2 ? 3 : 2]!, 4); } }
  palm(p, 196, foot(196) + 1, 62 * s, 14, 4, 5); palm(p, 8, foot(8) + 1, 54 * s, -9, 4, 6, 0.3);

  // ---- the houses on stilts, out in the water behind the village
  { const y = Y(PIER); for (let x = 224; x < 392; x++) { box(p, x, y, 1, 2, B[(x % 5) === 0 ? 1 : 3]!, 5); dot(p, x, y + 2, B[1]!, 5); } for (let x = 227; x < 392; x += 11) { box(p, x, y + 2, 2, h - y, B[1]!, 4); dot(p, x + 1, y + 6, B[3]!, 4); if (x % 2) line(p, x + 1, y + 4, x + 11, y + 22, B[1]!, 4); }
  for (const x of [258, 334, 376]) { for (let y = Y(PIER) - 3; y < foot(x); y++) { dot(p, x - 2, y, B[3]!, 5); dot(p, x + 2, y, B[3]!, 5); if (y % 4 === 0) box(p, x - 1, y, 3, 1, B[2]!, 5); } }   // the ladders up to the boards
    hut(p, 246, y, 30, 19, 5, { lit: true, door: 6, dim: 0.3 }, panes); hut(p, 352, y, 34, 20, 5, { lit: true, door: -6, dim: 0.2 }, panes);
    for (let k = 0; k < 9; k++) { const x = 290 + k * 5; box(p, x, y - 12 + Math.round(Math.sin(k / 8 * Math.PI) * 3), 1, 1, B[3]!, 5); if (k % 2) box(p, x, y - 11 + Math.round(Math.sin(k / 8 * Math.PI) * 3), 2, 4, S[1]!, 5); } box(p, 289, y - 14, 1, 14, B[2]!, 5); box(p, 331, y - 14, 1, 14, B[2]!, 5); }   // fish hung up to dry

  // ---- the ground itself: black glass, broken in flat faces
  const src = { x: NX + 240, y: hz };
  const caveIn = (x: number, y: number) => { if (x < 1168 || x > 1424) return false; const n = noise2(x / 8, 1, 141) * 9 + noise2(x / 23, 2, 141) * 12, top = h - up[x]! + (13 + n) * s + smooth(1212, 1168, x) * 60 * s + smooth(1382, 1424, x) * 26, bot = h - caveUp(x, h); return y > top && y < bot; };
  for (let x = 0; x < w; x++) { const sh = foot(x), in_ = x >= NX && x < NX + 480; for (let y = Math.max(0, sh); y < h; y++) {
    if (caveIn(x, y)) continue;
    const X0 = x - NX, gx = Math.floor(X0 / 11), gy = Math.floor(y / 8); let a = 1e9, b = 1e9, id = 0, ax = 0, ay = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = (gx + i + h2(gx + i, gy + j, 95)) * 11, V = (gy + j + h2(gx + i, gy + j, 96)) * 8, d = Math.sqrt((X0 - X) ** 2 + ((y - V) * 1.5) ** 2); if (d < a) { b = a; a = d; id = (gx + i) * 71 + (gy + j) * 13; ax = X; ay = V; } else if (d < b) b = d; }
    const n = h2(id, 1, 97) * 6.28, to = Math.atan2(src.y - ay, 240 - ax), lit = Math.max(0, Math.cos(n - to)) ** 3, deep = (y - sh) / Math.min(70, h - sh + 1), i = y * w + x, near2 = clamp(1.1 - Math.abs(X0 - 240) / 288, in_ ? 0.25 : 0.12, 1);
    if (p.z[i]! > 8) continue;
    p.z[i] = 8; const sheen = h2(id, 3, 97) < 0.2 && deep < 0.8 && (X0 - ax) * 0.5 - (y - ay) > 0.5 && x > 380 && x < 1420, ash = x > 1428;
    if (ash) { const q = smooth(0, 18, y - sh); p.px[i] = q < 0.5 ? pick(N, 1.2 - q * 1.6 + (noise2(x / 9, y / 2.2, 99) - 0.5) * 1.6 + (y - sh < 1 ? 1.2 : 0)) : pick(R, 1.6 + lit * 2 - deep * 1.4); continue; }
    const soil = x < 222 && y - sh < 7;
    p.px[i] = soil ? pick(y - sh < 2 ? L : B, y - sh < 2 ? 2.6 + (h2(x, y, 9) - 0.5) * 2 : 1.4 + h2(x, y, 9)) : sheen ? S[deep < 0.35 && b - a > 2.4 ? 1 : 0]! : pick(R, 0.7 + lit * 7.4 * near2 * (1 - clamp(deep, 0, 1) * 0.75) * (h2(id, 2, 97) < 0.5 ? 1 : 0.4) + (b - a < 1.3 ? 1.1 * (1 - clamp(deep, 0, 1)) : 0) + (y - sh < 1 ? 3.6 * near2 + 0.6 : y - sh < 2 ? 1.4 : 0));
  } }
  for (const [x, y0, x2, y1] of [[34, 70, 58, 20], [118, 52, 96, 12], [196, 30, 214, 2], [470, 2, 470, 1], [968, 48, 990, 14], [1128, 74, 1142, 30], [812, 30, 840, 8]]) vein([[x!, Y(y0!)], [(x! + x2!) / 2 + 5, Y((y0! + y1!) / 2)], [x2!, Y(y1!)]], 0.6, 1.6, 8, 0.62);
  for (const [x, u, r] of [[20, 44, 6], [150, 38, 5], [240, 24, 4], [1000, 30, 6], [1120, 52, 7], [860, 26, 5]]) for (let a = 0; a < 15; a += 0.12) { const q = r! * Math.exp(-a * 0.16); dot(p, x! + Math.cos(a) * q, Y(u!) + Math.sin(a) * q, N[a % 1.2 < 0.3 ? 1 : 3]!, 8); }   // shells turned to stone
  for (let k = 0; k < 22; k++) { let x = 6 + k * 10, y = foot(x) + 6; const n = 14 + h2(k, 1, 44) * 30; for (let j = 0; j < n; j++) { x += (h2(k, j, 45) - 0.5) * 1.6; dot(p, x, y + j, B[j < n / 2 ? 2 : 1]!, 8); } }   // roots
  for (const q of DENS) for (let x = q.a; x < q.b; x++) { const e = Math.sin((x - q.a) / (q.b - q.a) * Math.PI), y = Y(q.up); for (let j = 0; j < 4 + e * q.hi; j++) { dot(p, x, y - j, R[j > 3 + e * q.hi - 1 ? 3 : 1]!, 8); } dot(p, x, y + 1, B[(x * 7) % 3 ? 4 : 5]!, 8); if (h2(x, 1, 46) < 0.4) dot(p, x, y, B[6]!, 8); }
  for (const q of DENS) { for (let k = 0; k < 40; k++) { const u = k / 40, X = q.b - 2 + (q.out - q.b + 2) * u + Math.sin(u * 6) * 3, V = Y(q.up) - 4 + (foot(q.out) - Y(q.up) + 4) * u; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) dot(p, X + i, V + j, R[1]!, 8); } hots.push({ x: (q.a + q.b) / 2, y: Y(q.up) - 4, r: 10, a: 0.9 }); }
  // steps cut into the slopes one walks
  for (const [a, b] of [[50, 66], [112, 128], [166, 182], [204, 222], [374, 412], [873, 915], [1068, 1106], [1160, 1184], [1356, 1428]]) for (let x = a!; x < b!; x += 4) { const y = foot(x + 2); box(p, x, y, 4, 1, R[5]!, 8); box(p, x + 3, y + 1, 1, 3, R[1]!, 8); }
  // the walls of the terraces, and what grows on them
  for (const [a, b] of [[4, 48], [68, 74], [98, 110], [130, 134], [184, 190]]) for (let x = a!; x < b!; x += 9) taro(p, x + 3, foot(x) + 1, 8, x);
  for (const x of [50, 112, 166, 206]) for (let k = 0; k < 3; k++) fern(p, x + 3 + k * 4, foot(x + k * 4) + 1, 6 + k * 2, 8, x + k);

  // ---- the hot spring, where the monkeys sit
  { const y = foot(146) , a = 135, b = 163; for (let x = a; x < b; x++) { const d = Math.round(Math.sin((x - a) / (b - a) * Math.PI) * 6) + 1; for (let j = 0; j < d; j++) dot(p, x, y + j + 1, j === 0 ? K[(x >> 1) % 5 === 0 ? 5 : 4]! : K[Math.max(1, 3 - (j >> 1))]!, 8); } for (let k = 0; k < 6; k++) oval(p, a - 1 + k * 6, y + 1 + (k === 0 || k === 5 ? 0 : 7), 2.4, 1.6, R[4]!, 8); for (let k = 0; k < 3; k++) vents.push({ x: a + 5 + k * 9, y, big: 0.7, col: 0 }); hots.push({ x: 149, y: y + 3, r: 9, a: 0.9 }); }

  // ---- the village
  { const y = foot(240); hut(p, 238, y, 26, 19, 8, { lit: false, door: 0 }, panes); box(p, 222, y - 9, 4, 9, B[3]!, 8); oval(p, 224, y - 10, 2.6, 1.4, B[4]!, 8); }
  { // the bakery: stone, with a chimney, an oven whose fire is the mountain's own, loaves on the sill and a light that never goes out
    const x = 262, y = foot(292), W2 = 60, H2 = 25; stones(p, x, y, W2, H2, 8, 401);
    for (let j = 0; j < 17; j++) { const hw = Math.round((W2 / 2 + 5) * (1 - j / 17 * 0.72)); for (let i = -hw; i <= hw; i++) dot(p, x + W2 / 2 + i, y - H2 - j, pick(B, 2 + (h2(i, 5, 14) - 0.5) * 1.4 + (j % 4 === 3 ? -0.9 : 0.3) + i / hw * 0.4), 8); }
    for (let i = -W2 / 2 - 5; i <= W2 / 2 + 5; i++) box(p, x + W2 / 2 + i, y - H2 + 1, 1, 1 + Math.floor(h2(i, 6, 14) * 3), B[2]!, 8);
    stones(p, x + 5, y - H2 - 3, 10, 22, 8, 402); box(p, x + 3, y - H2 - 27, 14, 3, R[4]!, 8); vents.push({ x: x + 10, y: y - H2 - 27, big: 1, col: 1 });
    // the oven's mouth, left; the door in the middle; the counter to the right
    for (let j = 0; j < 13; j++) for (let i = -8; i <= 8; i++) { const q = (i / 8.4) ** 2 + (Math.max(0, j - 5) / 7.6) ** 2; if (q < 1) dot(p, x + 13 + i, y - 1 - j, q > 0.72 ? R[5]! : j < 2 ? F[6]! : j < 4 ? F[5]! : j < 7 ? F[4]! : F[3]!, 8); } hots.push({ x: x + 13, y: y - 6, r: 17, a: 2.6, beat: 1 }); panes.push({ x: x + 6, y: y - 11, w: 14, h: 10, s: 3 });
    box(p, x + 25, y - 18, 10, 18, F[4]!, 8); box(p, x + 26, y - 17, 8, 17, F[5]!, 8); box(p, x + 28, y - 12, 4, 12, F[6]!, 8); box(p, x + 24, y - 19, 12, 1, B[5]!, 8); box(p, x + 24, y - 18, 1, 18, B[4]!, 8); box(p, x + 35, y - 18, 1, 18, B[4]!, 8);
    box(p, x + 39, y - 19, 18, 11, F[4]!, 8); box(p, x + 40, y - 18, 16, 9, F[5]!, 8); box(p, x + 38, y - 8, 20, 2, B[5]!, 8); box(p, x + 38, y - 6, 20, 6, B[2]!, 8); for (let k = 0; k < 5; k++) box(p, x + 39 + k * 4, y - 6, 1, 6, B[1]!, 8);
    for (let k = 0; k < 3; k++) art(p, BREAD, { b: B[5]!, B: B[7]! }, x + 39 + k * 6, y - 11, 8); for (let k = 0; k < 2; k++) art(p, BREAD, { b: B[4]!, B: B[6]! }, x + 42 + k * 6, y - 17, 8); box(p, x + 40, y - 14, 16, 1, B[3]!, 8);
    for (let i = 0; i < 22; i++) box(p, x + 37 + i, y - 23 + (i % 2), 1, 3, i % 6 < 3 ? E[6]! : N[5]!, 8);   // an awning
    // the sign: a loaf
    box(p, x + W2, y - 23, 7, 1, B[4]!, 8); art(p, ['.bbbbb.', 'bBbBbBb', 'bbbbbbb', '.ddddd.'], { b: B[6]!, B: B[7]!, d: B[4]! }, x + W2 + 1, y - 21, 8);
    hots.push({ x: x + 45, y: y - 12, r: 20, a: 2.2 }, { x: x + 30, y: y - 8, r: 14, a: 1.4 });
    // the vein that heats it, seen where the rock is cut
    vein([[x - 8, h + 4], [x - 2, h - 9], [x + 6, y + 18 * s], [x + 9, y + 9], [x + 13, y + 1]], 5, 3, 8, 0.95); for (let k = 0; k < 4; k++) hots.push({ x: x - 3 + k * 5, y: h - 6 - k * (up[290]! - 8) / 4, r: 9, a: 1.6 }); }
  { // the place of the fire, stones to sit on round it, two drums, and the kiln
    const x = 344, y = foot(344); for (let k = -4; k <= 4; k++) oval(p, x + k * 2, y + (Math.abs(k) < 3 ? 1 : 0), 1.6, 1.2, R[k % 2 ? 4 : 3]!, 8); line(p, x - 6, y - 1, x + 5, y - 3, B[3]!, 8, 2); line(p, x + 6, y - 1, x - 4, y - 4, B[4]!, 8, 2); fires.push({ x, y: y - 2, w: 13, tall: 17, z: 9 }); hots.push({ x, y: y - 8, r: 34, a: 2.7, beat: 1 });
    for (const [dx, r] of [[-17, 3], [18, 3]]) { oval(p, x + dx!, y - 1, r!, 2, R[3]!, 8); }
    const k = 366, ky = foot(366); for (let j = 0; j < 15; j++) { const hw = Math.round(8 * Math.sqrt(1 - (j / 16) ** 2)); for (let i = -hw; i <= hw; i++) dot(p, k + i, ky - 1 - j, pick(R, 3 + (j % 4 === 0 ? -1 : 0) + i / 8), 8); } box(p, k - 2, ky - 6, 5, 5, F[4]!, 8); box(p, k - 1, ky - 5, 3, 4, F[6]!, 8); box(p, k - 1, ky - 18, 3, 3, R[4]!, 8); hots.push({ x: k, y: ky - 4, r: 11, a: 1.8, beat: 1 }); vents.push({ x: k, y: ky - 18, big: 0.5, col: 1 });
    for (const [q, dx] of [[0, 11], [1, 15], [2, 13]] as const) { oval(p, k + dx, foot(k + dx) - (q === 2 ? 6 : 2), 2, 2, E[4]!, 8); box(p, k + dx - 1, foot(k + dx) - (q === 2 ? 9 : 5), 3, 1, E[5]!, 8); } }

  // ---- the columns of basalt, from the back row to the front
  for (let k = 0; k < 24; k++) {
    const back = k < 12, x = back ? 4 + k * 13 : (k - 12) * 13 - 3, u = x / 480, y = Math.round(h * (0.70 + u * 0.95) + (h2(k, 1, 98) - 0.5) * 24 + (back ? 0 : 20)), cw = 12; if (y > h - 6) continue;
    for (let i = 0; i < cw; i++) for (let j = 0; j < h - y; j++) { const f = i < 3 ? 0 : i < 8 ? 1 : 2, crack = (j + Math.floor(h2(k, 5, 98) * 20)) % (17 + (k % 4) * 3) === 0; dot(p, NX + x + i, y + j, pick(R, (f === 0 ? 0.5 : f === 1 ? 1.4 : 3.4 + (u < 0.2 ? 0 : 0.8)) - (crack ? 1 : 0) - j / 38 + (back ? 0.4 : 0)), 9); }
    for (let i = 1; i < cw - 1; i++) { dot(p, NX + x + i, y - 1, R[i > 6 ? 6 : 4]!, 9); if (i > 1 && i < cw - 2) dot(p, NX + x + i, y - 2, R[i > 6 ? 5 : 3]!, 9); } dot(p, NX + x + cw - 1, y, R[7]!, 9);
  }
  for (let x = 400; x < 575; x++) { const y = foot(x) , fade = smooth(552, 530, x) * smooth(400, 412, x); for (let j = 0; j < h - y; j++) if (dith(x, y + j) < fade * 1.4) dot(p, x, y + j, j === 0 ? R[4 + (h2(x >> 2, 1, 7) < 0.3 ? 1 : 0)]! : pick(R, 2.2 - j * 0.16 + (noise2(x / 4, (y + j) / 1.5, 8) - 0.5) * 2), 9); }   // the way along their foot
  // ---- the jetty, and the poles where the boats lie
  { const y = Y(JETTY); for (let x = 556; x < 626; x++) box(p, x, y, 1, 2, B[x % 6 === 0 ? 1 : 4]!, 7); for (let x = 560; x < 626; x += 13) { box(p, x, y - 4, 2, h - y, B[2]!, 7); dot(p, x + 1, y - 4, B[5]!, 7); } box(p, 622, y - 13, 1, 13, B[3]!, 7); box(p, 620, y - 13, 5, 1, B[4]!, 7); box(p, 621, y - 12, 3, 4, F[5]!, 7); hots.push({ x: 622, y: y - 10, r: 13, a: 1.5 }); panes.push({ x: 621, y: y - 12, w: 3, h: 4, s: 9 }); }

  // ---- the slope: a stream of lava that falls beside the way and goes under the bridge, the smithy, the cable
  { const y = foot(1100), b = Y(71); vein([[1096, y + 1], [1088, b - 22 * s], [1080, b - 10 * s], [1064, b + 3], [1054, b + 10]], 4, 8, 8); vein([[1054, b + 8], [1050, h - 44 * s], [1056, h - 24 * s], [1044, h - 8], [1040, h + 3]], 9, 19, 8); for (let k = 0; k < 7; k++) hots.push({ x: 1050 + (k % 2) * 4, y: b + 8 + k * (h - b - 8) / 6, r: 17, a: 1.5 }); hots.push({ x: 1084, y: b - 14, r: 15, a: 1.7 }, { x: 1070, y: b, r: 13, a: 1.4 });
    for (let x = 1034; x < 1076; x++) { const a = Math.round(Math.sin((x - 1034) / 42 * Math.PI) * 4), t = foot(x); box(p, x, t, 1, 3, R[x % 6 ? 4 : 2]!, 9); if (x % 6 && a < 9) box(p, x, t + 3, 1, Math.max(1, 5 - a), R[2]!, 9); } for (let x = 1034; x < 1078; x += 10) box(p, x, foot(x) - 9, 2, 9, R[4]!, 9); for (let x = 1034; x < 1074; x++) dot(p, x, foot(x) - 7 + Math.round(Math.sin((x - 1034) % 10 / 10 * Math.PI) * 2), B[4]!, 9);
    vein([[896, foot(896) + 4], [900, h - 40 * s], [890, h - 20 * s], [894, h + 2]], 2, 6, 8, 0.85); for (let k = 0; k < 4; k++) hots.push({ x: 895, y: foot(896) + 6 + k * 15 * s, r: 11, a: 1.3 }); }
  { // the smithy: four pillars of basalt, a roof of slabs, the forge, the bellows, the anvil
    const x = 936, y = foot(960); box(p, x + 2, y - 23, 60, 23, R[1]!, 8); for (const dx of [0, 20, 40, 60]) for (let j = 0; j < 27; j++) for (let i = 0; i < 6; i++) dot(p, x + dx + i, y - 1 - j, pick(R, 1.6 + i * 0.5 - (j % 9 === 0 ? 1 : 0)), 8);
    for (let j = 0; j < 8; j++) for (let i = -6 + j; i < 73 - j; i++) dot(p, x + i, y - 27 - j, pick(R, 2.4 + (j === 0 ? 1.4 : j === 7 ? 1.6 : 0) + ((i + j * 5) % 17 === 0 ? -1.4 : 0)), 8);
    stones(p, x + 8, y, 14, 9, 8, 405); stones(p, x + 11, y - 34, 9, 13, 8, 406); vents.push({ x: x + 15, y: y - 47, big: 1.3, col: 1 }); box(p, x + 10, y - 11, 10, 2, F[5]!, 8); box(p, x + 12, y - 13, 6, 2, F[6]!, 8); box(p, x + 13, y - 7, 4, 5, F[3]!, 8); fires.push({ x: x + 15, y: y - 11, w: 9, tall: 8, z: 8 }); hots.push({ x: x + 15, y: y - 11, r: 21, a: 2.6, beat: 1 });
    art(p, ['.aaaaaaaaa', 'aaaaaaaaaa', '..aaaaaa..', '...aaaa...', '...aaaa...', '..aaaaaa..'], { a: S[1]! }, x + 28, y - 6, 8); box(p, x + 29, y - 6, 8, 1, S[2]!, 8);
    for (let k = 0; k < 4; k++) { box(p, x + 46 + k * 4, y - 20, 1, 7 + (k % 2) * 3, S[1]!, 8); box(p, x + 45 + k * 4, y - 13 + (k % 2) * 3, 3, 2, S[2]!, 8); }   // tools on the wall
    box(p, x + 50, y - 7, 11, 7, B[2]!, 8); box(p, x + 50, y - 7, 11, 1, B[4]!, 8); }
  for (const [x, up2] of [[1172, 30], [922, 26]]) { const y = foot(x!); box(p, x!, y - up2! * 1, 3, up2!, B[3]!, 8); box(p, x! - 5, y - up2!, 13, 2, B[4]!, 8); line(p, x! - 4, y - 1, x! + 1, y - up2! + 3, B[2]!, 8); line(p, x! + 7, y - 1, x! + 2, y - up2! + 3, B[2]!, 8); oval(p, x! + 1, y - up2! - 2, 2, 2, S[1]!, 8); }

  // ---- the cave: cut open, its back wall far and dark, crystals from above and below, a seam of lava, a pool
  for (let x = 1168; x < 1425; x++) for (let y = 0; y < h; y++) { if (!caveIn(x, y)) continue; const i = y * w + x, e = 1 - Math.abs(2 * fbm(x / 26, y / 34, 151, 3) - 1), g = noise2(x / 40, y / 30, 152); p.z[i] = 3; p.px[i] = g > 0.62 && e > 0.6 ? K[0]! : pick(R, 0.2 + e * 1.9); }
  const gem = (x: number, y: number, len: number, a: number, wd: number, z: number) => { for (let k = 0; k <= len; k++) { const q = k / len, hw = wd / 2 * (q < 0.72 ? 1 : (1 - q) / 0.28), X = x + Math.sin(a) * k, V = y - Math.cos(a) * k; for (let i = -hw; i <= hw; i += 0.5) dot(p, X + i * Math.cos(a), V + i * Math.sin(a), K[i < -hw * 0.35 ? 4 : i < hw * 0.25 ? 3 : q > 0.72 ? 3 : i < hw * 0.75 ? 2 : 1]!, z); } gems.push({ x: x + Math.sin(a) * len * 0.8, y: y - Math.cos(a) * len * 0.8, r: len, s: x }); };
  const group = (x: number, y: number, dn: boolean, size: number, seed: number) => { for (let k = 0; k < 6; k++) { const a = (k - 2.5) * 0.3 + (h2(k, seed, 1) - 0.5) * 0.24; gem(x + (k - 2.5) * 1.8 * size, y, (7 + h2(k, seed, 2) * 13) * size * (k === 2 || k === 3 ? 1.35 : 0.8), dn ? Math.PI - a : a, 2 + h2(k, seed, 3) * 2.4 * size, 6); } hots.push({ x, y: y + (dn ? 9 : -9) * size, r: 15 * size, a: 1.5 }); };
  const roof = (x: number) => { let y = h - Math.round(up[x]!); while (y < h && !caveIn(x, y)) y++; return y; }, bed = (x: number) => h - Math.round(caveUp(x, h));
  for (const [x, z2] of [[1204, 1], [1262, 1.25], [1352, 1.1], [1318, 0.7]]) group(x!, bed(x!) + 2, false, z2!, x!); for (const [x, z2] of [[1232, 0.8], [1296, 1], [1376, 0.6]]) group(x!, roof(x!) - 2, true, z2!, x!);
  for (let k = 0; k < 26; k++) { const x = 1186 + Math.floor(h2(k, 1, 161) * 216), y = roof(x), n = 4 + h2(k, 2, 161) * 14; for (let j = 0; j < n; j++) box(p, x - (1 - j / n) * 2.5, y - 1 + j, Math.max(1, (1 - j / n) * 5), 1, R[j % 4 ? 3 : 2]!, 5); }
  { const y = Y(SHELF); for (let x = 1222; x < 1296; x++) { const e = Math.min(1, Math.min(x - 1222, 1296 - x) / 14), t = Math.round((7 + noise2(x / 5, 1, 162) * 7) * e) + 1; for (let j = 0; j < t; j++) dot(p, x, y + j, pick(R, 4 - j * 0.45 + (h2(x >> 1, j, 3) - 0.5)), 5); } }
  { const x0 = 1300, x1 = 1342; for (let x = x0; x < x1; x++) { const y = bed(x), d = Math.round(Math.sin((x - x0) / (x1 - x0) * Math.PI) * 7); for (let j = 0; j < d; j++) dot(p, x, y + j + 1, j === 0 ? K[4]! : K[Math.max(0, 3 - (j >> 1))]!, 8); } hots.push({ x: 1321, y: bed(1321) + 2, r: 14, a: 1.2 }); }
  for (const [k, x] of [1192, 1216, 1240, 1282, 1296, 1346, 1366, 1390].entries()) { const y = bed(x); for (let q = 0; q < 3; q++) { const X = x + q * 4 - 4, n = 3 + Math.floor(h2(k, q, 5) * 4); box(p, X, y - n, 1, n + 1, N[4]!, 7); box(p, X - 2, y - n - 1, 5, 1, K[5]!, 7); box(p, X - 1, y - n - 2, 3, 1, K[4]!, 7); } hots.push({ x, y: y - 4, r: 7, a: 0.9 }); }   // mushrooms that glow
  { const x = 1189, y1 = bed(x), y0 = foot(x) - 5; for (let y = y0; y < y1; y++) { dot(p, x - 3, y, B[4]!, 7); dot(p, x + 3, y, B[4]!, 7); if (y % 4 === 0) box(p, x - 3, y, 7, 1, B[5]!, 7); } for (let y = foot(x); y < roof(x) + 2; y++) for (let i = -4; i <= 4; i++) { const k2 = y * w + x + i; if (p.z[k2] === 8) { p.px[k2] = R[0]!; p.z[k2] = 3; } } for (let y = y0; y < y1; y++) { dot(p, x - 3, y, B[4]!, 7); dot(p, x + 3, y, B[4]!, 7); if (y % 4 === 0) box(p, x - 3, y, 7, 1, B[5]!, 7); } }
  vein([[1406, h - 10 * s], [1380, h - 6], [1352, h - 11 * s], [1326, h - 5], [1290, h + 2]], 3, 5, 8, 0.8); for (let k = 0; k < 4; k++) hots.push({ x: 1398 - k * 26, y: h - 7, r: 11, a: 1.1 });

  // ---- the plain of ash: what is left of something large, dead trees, brine that boils
  { const y = foot(1530) + 2; for (let k = 0; k < 9; k++) { const u = k / 8, hi = (26 + Math.sin(u * Math.PI) * 38) * s, x = 1492 + k * 11; for (let j = 0; j < hi; j++) { const v = j / hi, X = x + Math.sin(v * 2.5) * 8 - v * 6; const th = v > 0.9 ? 2 : v > 0.6 ? 3 : 4; box(p, X, y - j, th, 1, pick(N, 2.2 + (j % 9 === 0 ? -0.8 : 0) + v), 7); dot(p, X, y - j, N[1]!, 7); dot(p, X + th - 1, y - j, N[4]!, 7); } }
    for (let x = 1486; x < 1594; x++) { const t = Math.round(Math.sin((x - 1486) / 108 * 3) * 3); if (x % 8 < 6) box(p, x, y - 4 - t, 1, 4, N[x % 8 === 0 ? 2 : 3]!, 7); if (x % 8 === 3) box(p, x, y - 8 - t, 2, 4, N[4]!, 7); }
    // the skull, half in the ash, its jaw open to the left
    const kx = 1462, ky = foot(1470) + 2; for (let j = 0; j < 24; j++) for (let i = -2; i < 32; i++) { const u = i / 32, top = 3 + 19 * Math.sin(Math.min(1, u * 1.35 + 0.12) * Math.PI * 0.62), low = u < 0.5 ? 7 - u * 5 : 0; if (j < top && j >= low) dot(p, kx + i, ky - j, pick(N, 2.6 + j / 12 + (h2(i >> 1, j >> 1, 5) - 0.5) + (j > top - 2 ? 1 : 0)), 7); } oval(p, kx + 20, ky - 12, 3.4, 3, R[0]!, 7); oval(p, kx + 4, ky - 9, 1.2, 1, R[0]!, 7); for (let k = 0; k < 6; k++) { box(p, kx - 1 + k * 3, ky - 6 + Math.round(k * 0.4), 1, 3, N[6]!, 7); } for (let i = -1; i < 17; i++) box(p, kx + i, ky - 1 - Math.round(i * 0.12), 1, 2, N[3]!, 7); line(p, kx + 24, ky - 19, kx + 36, ky - 29, N[4]!, 7, 2); line(p, kx + 36, ky - 29, kx + 45, ky - 31, N[5]!, 7); }
  for (const [x, u, d] of [[1444, 38, -1], [1590, 44, 1], [1078, 30, 1], [1148, 34, -1]]) { const y = foot(x!), n = u! * s; for (let k = 0; k < n; k++) box(p, x! + Math.sin(k / 9) * 1.6 * d!, y - k, k < n * 0.5 ? 3 : 2, 1, B[k % 7 ? 1 : 2]!, 7); for (let q = 0; q < 5; q++) { const at = n * (0.42 + q * 0.13), sd = q % 2 ? 1 : -1; line(p, x! + 1, y - at, x! + sd * (8 + q), y - at - 9, B[1]!, 7); line(p, x! + sd * 5, y - at - 5, x! + sd * 6, y - at - 12, B[1]!, 7); } }
  for (const [x, n] of [[1435, 9], [1449, 10]]) { const y = foot(x!); box(p, x! - 1, y - 4, n! + 2, 5, R[3]!, 8); box(p, x!, y - 4, n!, 1, S[4]!, 8); box(p, x! + 1, y - 3, n! - 2, 1, S[3]!, 8); box(p, x! + 1, y, n! - 2, 2, F[4]!, 8); hots.push({ x: x! + 5, y: y + 1, r: 9, a: 1.6 }); vents.push({ x: x! + 5, y: y - 4, big: 0.7, col: 0 }); } for (const [dx, k] of [[0, 5], [3, 7], [7, 4]]) for (let j = 0; j < k!; j++) box(p, 1431 - dx! - 6 + j * 0.5, foot(1424) - j, k! - j, 1, S[j > k! - 3 ? 4 : 3]!, 8);   // the pans, and heaps of salt
  for (const [x, b] of [[1478, 0.8], [1576, 1.3], [1006, 0.7], [872, 0.6]]) { const y = foot(x!); for (let j = 0; j < 5; j++) box(p, x! - 5 + j, y - j, 11 - j * 2, 1, R[j === 4 ? 6 : 3]!, 8); hots.push({ x: x!, y: y - 4, r: 9, a: 1.3 }); vents.push({ x: x!, y: y - 5, big: b!, col: 0 }); }

  shine(p, hots, hz); return { pix: p, hots, veins, fires, vents, gems, panes, up };
}

// The light of all that burns falls on what stands. The picture the owner chose has its own already, so there only its small lamps add to it.
function shine(p: Pix, hots: Hot[], hz: number) {
  const { w, h, px, z } = p, l = new Float32Array(w * h), gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (const q of [...hots, { x: NX + 150, y: hz - 60, r: 190, a: 1.25, far: true }]) {
    const R3 = q.r * ('far' in q ? 2.6 : 3.2), x0 = Math.max(0, Math.floor(q.x - R3)), x1 = Math.min(w, Math.ceil(q.x + R3));
    for (let y = Math.max(0, Math.floor(q.y - R3)); y < Math.min(h, q.y + R3); y++) for (let x = x0; x < x1; x++) { const i = y * w + x; if (!z[i] || ('far' in q && (x >= NX && x < NX + 480 || z[i] === 3))) continue; const dx = q.x - x, dy = q.y - y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2) || 1, a = Math.max(0, q.a * (1 / (1 + d2 / (q.r * q.r)) - 1 / (1 + (R3 / q.r) ** 2))); l[i]! += a; gx[i]! += dx / d * a; gy[i]! += dy / d * a; }
  }
  const o = px.slice(), oz = z.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, a = l[i]!; if (a < 0.12) continue; const zz = oz[i]!, u = Math.abs(gx[i]!) > a * 0.25 && oz[i + (gx[i]! > 0 ? 1 : -1)]! < zz, v = Math.abs(gy[i]!) > a * 0.25 && oz[i + (gy[i]! > 0 ? w : -w)]! < zz; let n = Math.floor(a * (u || v ? 2 : 1) + (u || v ? 0.5 : 0) + (dith(x, y) - 0.5) * 0.5), c = o[i]!; for (; n > 0; n--) c = UP[c]!; px[i] = c; }
}

// ---- what moves on it: a sheet of the screen's size, off cells into the plane
export function moveNear(p: Pix, m: Near, t: number, off: number, wind = 0) {
  const { w, h, px, z } = p; px.fill(0); z.fill(0);
  for (const v of m.veins) { const x = v.x - off; if (x < 0 || x >= w) continue; const a = v.s * 0.16 - v.q * 0.7 - t * 0.6, i = Math.floor(a), f = a - i, u = f * f * (3 - 2 * f), n = h2(i, v.x >> 2, 5) * (1 - u) + h2(i + 1, v.x >> 2, 5) * u; px[v.y * w + x] = pick(F, (6.8 - v.q * v.q * 4 - (n > 0.55 ? 2.2 + (n > 0.78 ? 1.4 : 0) : 0)) * v.hot); }
  for (const f of m.fires) { const x0 = f.x - off; if (x0 < -20 || x0 > w + 20) continue; flame(p, x0, f.y, f.w, f.tall, t, f.x); }
  for (const q of m.panes) { const x = q.x - off; if (x < -20 || x > w) continue; const n = Math.floor(t * 6 + q.s); for (let k = 0; k < 3; k++) if (h2(n, k, 21) < 0.5) box(p, x + h2(n, k, 22) * (q.w - 2), q.y + h2(n, k, 23) * (q.h - 2), 2, 1, F[h2(n, k, 24) < 0.5 ? 6 : 4]!); }
  for (const g of m.gems) { const x = g.x - off; if (x < 0 || x > w) continue; const a = Math.sin(t * 0.9 + g.s * 1.7); if (a > 0.86) { dot(p, x, g.y, K[6]!); if (a > 0.95) { for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(p, x + i!, g.y + j!, K[5]!); } } }
}
export function flame(p: Pix, x: number, y: number, wide: number, tall: number, t: number, seed: number) { // tongues that climb and tear off
  for (let i = -wide / 2; i <= wide / 2; i++) { const e = 1 - (Math.abs(i) / (wide / 2 + 0.6)) ** 1.6, n = noise2(i / 2.4 + seed, t * 3.2, 25) * 0.75 + noise2(i / 1.3, t * 6, 26) * 0.45, hi = tall * e * (0.35 + n * 0.8); for (let j = 0; j < hi; j++) { const u = j / hi, bend = Math.sin(t * 5 + j * 0.45 + seed) * u * 1.4; dot(p, x + i + bend, y - j, pick(F, 8.2 - u * 5.4 - Math.abs(i) / wide * 3.4)); } }
  for (let k = 0; k < 6; k++) { const a = (t * 0.7 + h2(k, seed, 27)) % 1; if (h2(k, Math.floor(t * 8), 28) > 0.25) dot(p, x + (h2(k, seed, 29) - 0.5) * wide + Math.sin(t * 3 + k) * 2, y - tall * 0.6 - a * tall * 1.5, F[a < 0.4 ? 6 : a < 0.7 ? 4 : 2]!); }
}
