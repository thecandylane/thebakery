// Glow forest, the picture: 4800 wide, six districts, and no lamp in the sky but the moon over the clearing. Every plant that shines is a light of its own; bark, moss and water take teal from the one and magenta from the other.
// All sizes are cells (3 px). The painting the owner chose stands from cell 393 to 873; x is fixed, heights go with the screen (h).
import { G, WW, clamp, h2, noise, rng } from '../core.ts';
import { bay, between, box, dot, fbm, line, n2, palette, pic, pick, rope, steps, type Pic, type Ramp } from './brush.ts';

const DARK = {
  dark: ['#06070F', '#0B0F1C', '#101929', '#162536', '#1D3444'],
  teal: ['#0F3A44', '#145A5C', '#1C8478', '#35B79A', '#7CE8BE', '#C6FBDD'],
  pink: ['#2E1240', '#561B62', '#8C2A86', '#C845A0', '#F27FBC', '#FFC4DC'],
  bark: ['#14101F', '#221A2E', '#35283E', '#4F3B4E'],
  lamp: ['#6E3420', '#C96A2C', '#FFB24A', '#FFE29A'],
  moss: ['#12242A', '#1C3C36', '#2C5E47'],
  far: ['#1A3E50', '#27566A'],
};
export const P = palette(DARK), R = P.r;
const DAWN = palette({ ...DARK, dark: ['#131528', '#1D2340', '#2A3456', '#3B4A6C', '#526384'], teal: ['#2C5668', '#357A7E', '#3F9A8E', '#5CBFA6', '#8FE0C2', '#C6F3DC'], pink: ['#3E2858', '#64387A', '#8F4A92', '#BE66A6', '#E295BE', '#F6CADC'],
  bark: ['#1D1A30', '#2F2842', '#483C56', '#665468'], moss: ['#22384A', '#305450', '#467660'], far: ['#5F7494', '#8390AC'], lamp: ['#7A4634', '#C67A48', '#F2B466', '#FBDDA2'] });
// By day the crowns let through a green dusk; the glow stays, softer.
const DAY = palette({ ...DARK, dark: ['#0E1A22', '#15282E', '#1F3A3E', '#2D5050', '#406A62'], teal: ['#1B4C50', '#22706A', '#2F9480', '#4FBE9C', '#92EAC4', '#D0FBE2'], pink: ['#3C1E48', '#662E6C', '#9A3F8C', '#CE5CA4', '#F08EC0', '#FFCEE0'], bark: ['#1C1A24', '#30282F', '#4A3A3E', '#69534C'], moss: ['#1E3C2E', '#30583A', '#4C7C48'], far: ['#5C8C70', '#8AB484'], lamp: ['#7A4028', '#CE7434', '#FFB850', '#FFE6A6'] });
export const hex = (hour: number) => between([[0, P.hex], [4, P.hex], [5.2, DAWN.hex], [6.8, DAWN.hex], [9, DAY.hex], [16, DAY.hex], [19, P.hex], [24, P.hex]], hour);
export const isNight = (hour: number) => hour > 19 || hour < 5.5;
export const MARK = { teal: 1, pink: 2, body: 3, water: 4, lamp: 5 };
export const UP = steps(R.dark, R.moss, R.teal, R.pink, R.bark, R.far); UP[R.dark[4]!] = R.teal[1]!; UP[R.dark[0]!] = 0; UP[R.moss[2]!] = R.teal[2]!; UP[R.bark[3]!] = R.lamp[0]!;

// ---- where everything stands
export const CW = WW / G, C0 = 393, W0 = 480, FAR = 0.3, MID = 0.55, MOON = 0.7;
interface Lamp { x: number; y: number; r: number; k: 0 | 1 | 2; a: number }   // k: teal, pink, warm
export interface Cap { x: number; y: number; w: number; k: 0 | 1; z: number; foot: number; door?: boolean }
export interface Lay { h: number; hz: number; bank: number; caps: Cap[]; house: [number, number]; at: Record<string, [number, number]>; holes: [number, number, number][]; glows: [number, number, number, string][]; pond: { x: number; y: number; rx: number; ry: number } }   // hz: where the ground begins; bank: where the near trees stand; holes: x, y, how large; glows: x, y, reach, colour
const lays = new Map<number, Lay>(), chosen = (u: number) => Math.round(C0 + u * W0);
export const stream = (l: Lay, y: number): [number, number] => { const q = clamp((y - l.hz) / (l.h - l.hz), 0, 1); return [C0 + W0 * (0.51 + Math.sin(q * 6.6 + 0.2) * 0.05 * (1 - q * 0.55)), W0 * (0.012 + q ** 1.5 * 0.2)]; };
export const brook = (l: Lay, y: number): [number, number] => { const q = clamp((y - l.hz) / (l.h - l.hz), 0, 1); return [262 - q * 34 + Math.sin(q * 5) * 9, 5 + q * 15]; };
// three ways through the wood: along the back, the road before the trees, and the front. Over the pond the road keeps to the shore behind it.
export const lane = (l: Lay, x: number, n: 0 | 1 | 2): number => { const q = [0.19, 0.61, 0.9][n]!, w = (noise(x / 41, 70 + n) - 0.5) * [5, 7, 5][n]!, y = l.hz + (l.h - l.hz) * q + w; if (n !== 1) return Math.round(y); const o = l.pond, d = clamp((Math.abs(x - o.x) - o.rx * 0.72) / 40, 0, 1), s = d * d * (3 - 2 * d); return Math.round(y * s + (o.y - o.ry - 3) * (1 - s)); };
export function lay(h: number): Lay {
  const old = lays.get(h); if (old) return old;
  const hz = Math.round(h * 0.63), bank = Math.round(h * 0.84), l: Lay = { h, hz, bank, caps: [], house: [chosen(0.835), Math.round(h * 0.47)], at: {}, holes: [], glows: [], pond: { x: 1446, y: Math.round(h * 0.83), rx: 108, ry: Math.round(h * 0.085) } };
  const cap = (x: number, y: number, w: number, k: 0 | 1, z: number, door = false) => l.caps.push({ x: Math.round(x), y: Math.round(y * h), w: Math.round(w), k, z, door, foot: z < 4 ? hz + (z - 1) * 5 : z === 5 ? Math.round(h * 0.8) : Math.min(h - 6, bank + (z - 6) * 12) });
  for (const [x, y, w, k, z] of [[0.232, 0.5, 0.13, 1, 6], [0.31, 0.66, 0.078, 0, 6], [0.165, 0.7, 0.07, 0, 7], [0.7, 0.62, 0.09, 0, 6], [0.755, 0.75, 0.055, 1, 7], [0.965, 0.66, 0.1, 1, 6], [0.05, 0.36, 0.12, 0, 5], [0.41, 0.56, 0.045, 0, 3], [0.45, 0.605, 0.028, 1, 3], [0.605, 0.57, 0.04, 1, 3], [0.635, 0.605, 0.028, 0, 3], [0.37, 0.52, 0.03, 1, 2], [0.56, 0.55, 0.025, 0, 2], [0.48, 0.57, 0.018, 0, 2]] as [number, number, number, 0 | 1, number][]) cap(chosen(x), y, w * W0, k, z);
  // the hollow and the brook
  cap(14, 0.7, 26, 0, 6); cap(196, 0.66, 30, 1, 6); cap(214, 0.74, 17, 0, 7); cap(352, 0.58, 40, 0, 6); cap(334, 0.72, 20, 1, 7); cap(282, 0.6, 16, 0, 3); cap(240, 0.58, 13, 1, 3); cap(378, 0.76, 14, 1, 7);
  // the clearing keeps its light for the moon: only small ones at the edges
  cap(906, 0.72, 26, 0, 6); cap(1056, 0.68, 32, 1, 6); cap(930, 0.6, 14, 1, 3); cap(1020, 0.595, 16, 0, 3); cap(975, 0.605, 9, 0, 2);
  // the market: a ring of houses with doors
  cap(1108, 0.62, 48, 0, 5, true); cap(1158, 0.55, 58, 1, 5, true); cap(1290, 0.57, 56, 0, 5, true); cap(1246, 0.63, 44, 1, 5, true); cap(1084, 0.77, 16, 1, 7); cap(1316, 0.75, 20, 1, 7); cap(1202, 0.58, 18, 0, 3); cap(1180, 0.6, 11, 1, 3);
  // the pond
  cap(1348, 0.6, 30, 1, 3); cap(1386, 0.62, 15, 0, 3); cap(1506, 0.59, 26, 0, 3); cap(1536, 0.61, 13, 1, 3); cap(1568, 0.52, 54, 1, 6); cap(1590, 0.7, 26, 0, 7); cap(1330, 0.9, 13, 0, 8);
  const A = l.at, on = (n: string, x: number, k: 0 | 1 | 2 = 1) => { A[n] = [x, lane(l, x, k)]; };
  on('bakery', 812); on('oven', 790); on('counter', 838); on('shelf', 860); on('mill', 306); on('wheel', 284); on('cave', 96); on('seam', 60); on('log', 985, 2); on('swing', 895); on('stump', 1204); on('stall1', 1132); on('stall2', 1268); on('tailor', 1290); on('pier', 1372); on('reeds', 1530); on('bridge', 640); on('ferry', 560, 2); on('ferry2', 716, 2); on('stone', 1010);
  lays.set(h, l); if (lays.size > 6) lays.delete(lays.keys().next().value!); return l;
}

// ---- light: the strongest of the lamps near a place gives the hue, all of them the brightness
let lamps: Lamp[] = [], near: Lamp[][] = [];
const shine = () => { near = Array.from({ length: Math.ceil(CW / 32) }, (_, i) => lamps.filter((l) => l.x + l.r > i * 32 - 32 && l.x - l.r < i * 32 + 64)); };
const HUES = [[R.dark[0]!, R.dark[1]!, R.dark[2]!, R.teal[0]!, R.teal[1]!, R.teal[2]!], [R.dark[0]!, R.dark[1]!, R.pink[0]!, R.pink[1]!, R.pink[2]!, R.pink[3]!], [R.dark[0]!, R.bark[1]!, R.bark[2]!, R.bark[3]!, R.lamp[0]!, R.lamp[1]!]];
function lit(x: number, y: number, nx: number, ny: number, own: number, soft = 0.4): number {
  let a = 0, b = 0, c = 0; for (const l of near[clamp(x >> 5, 0, near.length - 1)]!) { const dx = l.x - x, dy = l.y - y; if (Math.abs(dx) > l.r || Math.abs(dy) > l.r) continue; const d = Math.hypot(dx, dy); if (d > l.r) continue; const v = (1 - d / l.r) ** 1.5 * (0.3 + 0.7 * Math.max(0, (dx * nx + dy * ny) / (d + 3))) * l.a; if (l.k === 0) a += v; else if (l.k === 1) b += v; else c += v; }
  const k = c > Math.max(a, b) ? 2 : a + bay(x + 1, y + 2) * 0.05 > b ? 0 : 1; return pick(HUES[k]!, 0.1 + own + (a + b + c) * 0.72, x, y, soft);
}

export const BURROWS = [420, 445, 778, 885, 1318, 1343, 190, 222];   // small doors at the feet of the old trees

// ---- parts
// A giant mushroom: a cap that shines through, gills that are the brightest thing, a pale stem.
function shroom(p: Pic, o: Cap, foot: number, bend = 0) {
  const T = o.k ? R.pink : R.teal, hh = Math.round(o.w * 0.4), hw = o.w / 2, tag = o.k ? MARK.pink : MARK.teal, dim = o.z < 3 ? 1 : 0, sw = Math.max(1, o.w * 0.075);
  for (let y = o.y + 1; y < foot; y++) { const q = (y - o.y) / (foot - o.y), m = o.x + Math.sin(q * 2.6) * bend, r = sw * (0.75 + 0.7 * q ** 2 + 0.35 * (1 - q) ** 4); for (let i = -r; i <= r; i++) { const u = i / r; dot(p, m + i, y, pick([R.dark[2]!, T[0]!, T[1]!, T[2]!, T[3]!], 0.95 - q * 0.75 - u * 0.2 + (n2((m + i) / 1.5, y / 9, 3) - 0.5) * 0.3 - dim * 0.22, m + i, y, 0.4), o.z, tag); } }
  { const y = o.y + hh * 0.7 | 0; for (let i = -sw * 2; i <= sw * 2; i++) for (let j = 0; j < 2 + hh * 0.14 * (1 - Math.abs(i) / sw / 2); j++) dot(p, o.x + Math.sin((y - o.y) / (foot - o.y) * 2.6) * bend + i, y + j, T[j ? 1 : 3]!, o.z, tag); }   // the ring
  for (let j = -hh; j <= hh * 0.36; j++) for (let i = -hw; i <= hw; i++) {
    const u = i / hw, rim = (1 - u * u) ** 0.5, dome = -hh * rim ** 1.1, lip = hh * 0.3 * (1 - u * u) + Math.sin(i * 0.9 + o.x) * 0.4; if (j < dome || j > lip) continue;
    let c: number; if (j > hh * 0.02 * (1 - u * u)) c = pick(T, 0.98 - Math.abs(u) * 0.3 - (Math.round(i / (1 + Math.abs(u))) % 2 ? 0.2 : 0) - dim * 0.24, o.x + i, o.y + j, 0.2);   // gills
    else { const v = 1 - (j / dome), sp = Math.hypot(((i + 90) % (hw * 0.46)) - hw * 0.23, ((j + 90 + (Math.floor((i + 90) / (hw * 0.46)) % 2) * 4) % (hh * 0.42)) - hh * 0.2) < hw * 0.075 ? 0.36 : 0; c = pick(T, 0.14 + v ** 1.6 * 0.4 - u * 0.12 + sp + (j - dome < 1.4 ? 0.2 : 0) - dim * 0.1 + (n2((o.x + i) / 6, (o.y + j) / 3, 8) - 0.5) * 0.14, o.x + i, o.y + j, 0.4); }
    dot(p, o.x + i, o.y + j, c, o.z, tag);
  }
}

function trunk(p: Pic, x: number, half: number, y0: number, foot: number, z: number, seed: number, flare = 1, o: { lean?: number; far?: Ramp; off?: (x: number, y: number) => boolean } = {}) {   // an old tree: a round body with deep furrows, wider where the roots begin
  for (let y = Math.max(0, y0); y < foot; y++) {
    const q = (y - y0) / (foot - y0), m = x + (o.lean ?? 0) * (1 - q) + (n2(y / 37, 1, seed) - 0.5) * half * 0.7, r = half * (0.82 + 0.16 * Math.sin(y / 23 + seed) + flare * (q ** 9 * 1.5 + q ** 3 * 0.25)) + noise(y / 5, seed) * 2;
    for (let i = -r; i <= r; i++) { const u = i / r, X = Math.round(m + i); if (X < 0 || X >= p.w || (o.off && !o.off(X, y)) || y > foot - half * 0.5 * Math.abs(Math.sin(u * 5 + seed)) * (0.5 + noise(X / 3, seed)) - u * u * half * 0.35) continue; const g = n2(X / (1.6 + half * 0.05) + noise(y / 19, seed + 2) * 5, y / 26, seed + 3), knot = g < 0.3 ? -0.14 : g > 0.66 ? 0.1 : 0;
      dot(p, X, y, o.far ? pick(o.far, 0.5 - u * 0.2 + knot, X, y, 0.5) : lit(X, y, u, 0.25 * (g - 0.5), 0.02 + knot, 0.35), z, o.far ? 0 : MARK.body); }
  }
}
// Where a bough goes, step by step: its middle, how thick it is, and at one place which way a smaller one leaves it (0: none). The brush follows it, and so do those who sit there.
function bough(x0: number, y0: number, ang: number, len: number, wide: number, seed: number, f: (x: number, y: number, w: number, a: number, turn: number) => void): void { const r = rng(seed); let x = x0, y = y0, a = ang; for (let k = 0; k < len; k++) { a += (r() - 0.5) * 0.16; const turn = k === Math.floor(len * 0.55) && wide > 3 ? (r() < 0.5 ? -0.7 : 0.7) : 0; f(x, y, Math.max(1, wide * (1 - k / len)), a, turn); x += Math.cos(a); y += Math.sin(a); } }
function limb(p: Pic, x0: number, y0: number, ang: number, len: number, wide: number, z: number, seed: number, far?: number) { bough(x0, y0, ang, len, wide, seed, (x, y, w, a, turn) => { for (let i = 0; i < w; i++) { const X = Math.round(x), Y = Math.round(y + i - w / 2); if (X >= 0 && Y >= 0 && X < p.w && Y < p.h) dot(p, X, Y, far ?? lit(X, Y, 0, i < w / 2 ? -1 : 1, 0.02 + (i < 1 ? 0.12 : 0)), z, far ? 0 : MARK.body); } if (turn) limb(p, x, y, a + turn, len * 0.45, wide * 0.5, z, seed + 7, far); }); }
const LIMBS: number[][] = [...([[0.13, 0.27, -0.35, 86, 8, 3], [0.08, 0.2, -2.6, 40, 7, 4], [0.33, 0.2, -2.5, 60, 4, 5], [0.34, 0.27, -0.6, 48, 4, 6], [0.665, 0.24, -2.4, 52, 4, 7], [0.82, 0.16, -2.7, 96, 8, 8], [0.85, 0.12, -0.4, 60, 7, 9], [0.99, 0.32, -2.8, 44, 6, 10]] as number[][]).map(([x, ...o]) => [chosen(x!), ...o]),
  [206, 0.3, -0.3, 70, 6, 21], [200, 0.22, -2.7, 60, 6, 22], [378, 0.24, -2.6, 48, 4, 23], [880, 0.3, -0.25, 52, 7, 24], [1072, 0.3, -2.85, 58, 7, 25], [1076, 0.2, -0.4, 56, 6, 26], [1330, 0.28, -2.75, 74, 7, 27], [1334, 0.33, -0.3, 66, 7, 28], [1590, 0.26, -2.8, 72, 6, 29], [1494, 0.2, -2.4, 40, 4, 30], [10, 0.25, -0.4, 56, 6, 31]];
export function seatsOn(h: number): [number, number, number][] { const out: [number, number, number][] = []; LIMBS.forEach(([x, y, a, n, t, s], i) => { let k = 0; const at = [0.45, 0.68, 0.9].map((q) => Math.floor(q * n!)); bough(x!, y! * h, a!, n!, t!, s!, (X, Y, w) => { if (at.includes(k++) && Y > h * 0.1) out.push([Math.round(X), Math.round(Y - w / 2), i]); }); }); return out; }   // x, y and the number of the bough
function leaves(p: Pic, x: number, y: number, w: number, h: number, z: number, seed: number, own = 0) { const r = rng(seed); for (let k = 0; k < w * h * 0.085; k++) { const a = r() * Math.PI * 2, d = r() ** 0.55, X = Math.round(x + Math.cos(a) * d * w / 2), Y = Math.round(y + Math.sin(a) * d * h / 2); if (X < 1 || Y < 0 || X >= p.w - 2 || Y >= p.h - 1) continue; const c = lit(X, Y, Math.cos(a), Math.sin(a) * 0.9 + 0.3, own + (r() - 0.5) * 0.18, 0.2), s = r() < 0.5 ? 1 : -1; for (const [i, j] of [[0, 0], [1, 0], [s, 1], [1 + s, 1], [0, 1]]) dot(p, X + i!, Y + j!, c, z, MARK.body); } }

function treehouse(p: Pic, x: number, y: number) {   // the bakery, round an old tree; x its middle, y the floor
  const l = lay(p.h), k = R.dark[0]!, B = R.bark, L = R.lamp, z = 7, room = (a: number, b: number, w: number, h: number) => { box(p, a - 1, b - 1, w + 2, h + 2, k, z); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(p, a + i, b + j, (i + (j / 7 | 0) * 2) % 5 === 4 ? B[1]! : j > h * 0.65 || i < 2 ? B[2]! : B[3]!, z, MARK.body); };
  const pane = (a: number, b: number, w: number, h: number) => { box(p, a - 1, b - 1, w + 2, h + 2, k, z); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(p, a + i, b + j, j < h * 0.45 ? L[3]! : L[2]!, z, MARK.lamp); box(p, a + (w >> 1), b, 1, h, B[1]!, z); if (h > 6) box(p, a, b + (h >> 1), w, 1, B[1]!, z); };
  const roof = (m: number, b: number, w: number, h: number) => { for (let j = 0; j < h; j++) { const q = j / h, hw = (w / 2) * (0.06 + 0.94 * q ** 1.35); box(p, m - hw - 1, b - h + j, hw * 2 + 2, 1, k, z); for (let i = -hw; i < hw; i++) { const tile = (Math.floor(i + (j >> 2) * 2) % 5 + 5) % 5 === 0 || j % 4 === 3; dot(p, m + i, b - h + j, tile ? R.pink[0]! : i < -hw * 0.35 ? R.pink[2]! : R.pink[1]!, z, MARK.body); } } box(p, m - w / 2 - 1, b, w + 2, 1, k, z); for (let i = -w / 2; i < w / 2; i += 2) dot(p, m + i, b, L[0]!, z); };
  for (const s of [-1, 1]) line(p, x + s * 9, y + 20, x + s * 33, y + 3, B[2]!, z, MARK.body, 2); box(p, x - 41, y, 84, 4, k, z); for (let i = 0; i < 82; i++) for (let j = 0; j < 2; j++) dot(p, x - 40 + i, y + j, i % 7 === 6 ? B[1]! : j ? B[2]! : L[0]!, z, MARK.body);   // the floor on its struts
  room(x - 24, y - 26, 48, 26); roof(x, y - 26, 62, 21); room(x - 9, y - 58, 20, 14); roof(x + 1, y - 58, 32, 15); box(p, x + 17, y - 55, 6, 15, k, z); box(p, x + 18, y - 54, 4, 13, B[3]!, z); box(p, x + 16, y - 56, 8, 2, B[2]!, z);
  pane(x - 20, y - 20, 17, 11); pane(x - 4, y - 55, 9, 7); for (const a of [-19, -14, -8]) { box(p, x + a, y - 12, 4, 2, L[1]!, z, MARK.lamp); box(p, x + a + 1, y - 13, 2, 1, L[1]!, z, MARK.lamp); } for (let i = 0; i < 21; i++) box(p, x - 22 + i, y - 23, 1, i % 4 < 2 ? 4 : 3, i % 4 < 2 ? R.pink[4]! : R.pink[2]!, z); box(p, x - 22, y - 8, 21, 2, L[0]!, z);
  box(p, x + 4, y - 18, 11, 18, k, z); box(p, x + 5, y - 17, 9, 17, L[0]!, z); box(p, x + 5, y - 17, 9, 1, L[1]!, z); box(p, x + 7, y - 15, 5, 5, L[2]!, z, MARK.lamp); dot(p, x + 12, y - 7, L[3]!, z);
  for (let i = -40; i < 42; i += 5) if (i < 3 || i > 14) box(p, x + i, y - 7, 1, 7, B[2]!, z); for (const [a, b] of [[-40, -25], [25, 41]]) box(p, x + a!, y - 7, b! - a!, 1, B[3]!, z);
  box(p, x + 29, y - 22, 1, 6, k, z); box(p, x + 24, y - 23, 16, 1, B[2]!, z); box(p, x + 27, y - 18, 12, 8, k, z); box(p, x + 28, y - 17, 10, 6, B[3]!, z); box(p, x + 29, y - 15, 8, 3, L[2]!, z, MARK.lamp); box(p, x + 30, y - 16, 6, 1, L[3]!, z, MARK.lamp); for (const a of [31, 33, 35]) dot(p, x + a, y - 15, L[0]!, z);   // the loaf that hangs by the door
  for (let j = 4; j < l.bank - y; j++) { for (const a of [-34, -27]) dot(p, x + a, y + j, B[3]!, z); if (j % 5 === 0) box(p, x - 34, y + j, 8, 1, B[3]!, z); }   // the ladder
}

const window = (p: Pic, l: Lay, x: number, y: number, w: number, h: number) => { box(p, x - 1, y - 1, w + 2, h + 2, R.dark[0]!, 7); box(p, x, y, w, h, R.lamp[2]!, 7, MARK.lamp); box(p, x, y, w, Math.ceil(h * 0.45), R.lamp[3]!, 7, MARK.lamp); if (w > 4) box(p, x + (w >> 1), y, 1, h, R.bark[1]!, 7); l.glows.push([x + w / 2, y + h / 2, 18, '#FFB24A']); };
const door = (p: Pic, x: number, y: number, w = 7, h = 11) => { for (let j = 0; j < h; j++) { const e = j === 0 ? 2 : j < 2 ? 1 : 0; box(p, x - 1 + e, y - h + j - (j ? 0 : 1), w + 2 - e * 2, 2, R.dark[0]!, 7); } for (let j = 0; j < h; j++) { const e = j === 0 ? 1 : 0; for (let i = e; i < w - e; i++) dot(p, x + i, y - h + j, i % 3 === 2 ? R.bark[2]! : R.lamp[0]!, 7); } dot(p, x + w - 2, y - 5, R.lamp[3]!, 7); };
const lamp = (p: Pic, l: Lay, x: number, y: number, n = 15) => { box(p, x, y - n, 1, n, R.bark[2]!, 7); line(p, x, y - n, x + 4, y - n - 1, R.bark[2]!, 7); box(p, x + 3, y - n + 1, 3, 4, R.lamp[2]!, 7, MARK.lamp); dot(p, x + 4, y - n + 2, R.lamp[3]!, 7, MARK.lamp); l.glows.push([x + 4, y - n + 3, 26, '#FFB24A']); };
const crystal = (p: Pic, x: number, y: number, n: number, lean: number, w: number, k: 0 | 1, z = 6) => { const T = k ? R.pink : R.teal; for (let j = 0; j < n; j++) { const u = j / n, r = w * (u > 0.72 ? (1 - u) / 0.28 : 0.8 + u * 0.28), m = x + lean * j; for (let i = -r; i <= r; i++) dot(p, m + i, y - j, i < -r * 0.25 ? T[j % 9 === 4 ? 5 : 4]! : i < r * 0.35 ? T[3]! : T[2]!, z, k ? MARK.pink : MARK.teal); } };
const strings = (p: Pic, l: Lay, a: number, b: number, c: number, d: number, sag: number, n: number) => { rope(p, a, b, c, d, sag, R.bark[2]!, 6); for (let k = 1; k < n; k++) { const u = k / n, x = a + (c - a) * u, y = b + (d - b) * u + Math.sin(u * Math.PI) * sag; box(p, x - 1, y + 1, 3, 3, R.lamp[2]!, 6, MARK.lamp); dot(p, x, y + 2, R.lamp[3]!, 6, MARK.lamp); l.glows.push([x, y + 2, 12, '#FFB24A']); } };
const stall = (p: Pic, l: Lay, x: number, y: number, T: Ramp, wares: number[]) => { const k = R.dark[0]!; box(p, x - 9, y - 7, 18, 7, k, 7); for (let i = 0; i < 16; i++) box(p, x - 8 + i, y - 6, 1, 6, i % 4 === 3 ? R.bark[1]! : R.bark[3]!, 7, MARK.body); box(p, x - 10, y - 8, 20, 1, R.lamp[0]!, 7); for (const a of [-9, 8]) box(p, x + a, y - 18, 1, 11, R.bark[2]!, 7); for (let i = 0; i < 24; i++) { const s = i % 6 < 3; box(p, x - 12 + i, y - 21, 1, s ? 6 : 5, s ? T[4]! : T[2]!, 7); } wares.forEach((c, i) => { box(p, x - 7 + i * 4, y - 10, 3, 2, c, 7); dot(p, x - 6 + i * 4, y - 11, c, 7); }); l.glows.push([x, y - 11, 22, '#FFB24A']); box(p, x - 1, y - 15, 2, 2, R.lamp[3]!, 7, MARK.lamp); };

export const pad = (l: Lay, k: number): [number, number] => { const o = l.pond, a = h2(k, 1, 81) * 6.28, d = Math.sqrt(h2(k, 2, 81)) * 0.84; return [Math.round(o.x + Math.cos(a) * d * o.rx), Math.round(o.y + Math.sin(a) * d * o.ry)]; };   // the leaf of a lily on the pond; 2 and 12 are not painted

// ---- the near plane: the ground with its waters, the trees, all that is lived in. Above the ground the wood behind looks through.
export function paintNear(h: number): Pic {
  const w = CW, p = pic(w, h), l = lay(h), { hz, bank, caps } = l, A = l.at, B = R.bark; l.holes = []; l.glows = [];
  const HX = l.house[0], HY = l.house[1];
  lamps = caps.filter((c) => c.z > 2).map((c) => ({ x: c.x, y: c.y + 5, r: Math.min(c.w, 62) * 2.3 + 18, k: c.k, a: c.z > 4 ? 1 : 0.6 }));
  lamps.push({ x: HX - 12, y: HY - 12, r: 74, k: 2, a: 1.05 }, { x: HX + 32, y: HY - 12, r: 40, k: 2, a: 0.7 }, { x: 812, y: bank - 10, r: 46, k: 2, a: 0.8 }, { x: 306, y: bank - 24, r: 46, k: 2, a: 0.8 }, { x: 1204, y: bank - 26, r: 60, k: 2, a: 0.7 }, { x: 1132, y: bank - 14, r: 34, k: 2, a: 0.7 }, { x: 1268, y: bank - 14, r: 34, k: 2, a: 0.7 }, { x: 985, y: h * 0.35, r: 130, k: 0, a: 0.85 });
  for (const [x, y, r, k, a] of [[52, 0.68, 50, 1, 1], [84, 0.6, 60, 0, 0.9], [120, 0.7, 56, 1, 1], [146, 0.62, 44, 0, 0.8], [36, 0.33, 44, 0, 0.7], [130, 0.33, 40, 1, 0.7], [164, 0.45, 34, 0, 0.6], [1446, 0.8, 90, 0, 0.5]] as [number, number, number, 0 | 1, number][]) lamps.push({ x, y: y * h, r, k, a });
  shine();
  const rise = (x: number) => { const u = Math.abs((x - C0) / W0 - 0.51), v = Math.min(u, 0.5) + clamp((u - 0.5) * 0.12, 0, 0.06), open = Math.exp(-(((x - 985) / 60) ** 2)) * 0.7, cave = Math.max(0, 1 - ((x - 95) / 112) ** 4) ** 0.6 * h * 0.34 * (0.86 + 0.28 * noise(x / 17, 95)); return Math.round((Math.max(0, v - 0.04) ** 0.8 * 44 * (1 - open) + (noise(x / 21, 90) - 0.3) * 9 * Math.min(1, u * 9) + noise(x / 3, 91) * 1.6) + (x < 208 ? cave : 0)); };
  const mist = (x: number) => Math.exp(-(((x - chosen(0.51)) / 96) ** 2)) + 0.6 * Math.exp(-(((x - 985) / 80) ** 2)), wet = (x: number, y: number): number => { let d = 99; if (x > C0 && x < C0 + W0) { const [m, e] = stream(l, y); d = Math.abs(x - m) - e * (0.94 + 0.14 * noise(y / 5 + (x > m ? 40 : 0), 4)); } else if (x > 200 && x < 300) { const [m, e] = brook(l, y); d = Math.abs(x - m) - e * (0.9 + 0.2 * noise(y / 4 + (x > m ? 40 : 0), 5)); } else { const o = l.pond, u = Math.hypot((x - o.x) / o.rx, (y - o.y) / o.ry); if (u < 1.4) d = (u - 1) * o.ry * 1.4 + (noise(x / 6, 12) - 0.5) * 2.4; } return d; };
  for (let x = 0; x < w; x++) { const top = hz - rise(x); for (let y = Math.max(0, top); y < h; y++) {
    const q = Math.max(0, (y - hz) / (h - hz)), d = y > hz - 3 ? wet(x, y) : 99;
    if (d < 0) { let g = 0; for (const o of near[x >> 5]!) { const e = 1 - Math.abs(o.x - x) / (o.r * 0.7); if (e > g && o.k < 2) g = e; } const deep = x > 1300 ? 0.16 : 0; dot(p, x, y, pick([R.dark[0]!, R.dark[1]!, R.dark[2]!, R.dark[3]!, R.teal[0]!, R.far[0]!, R.far[1]!], 0.16 + deep + Math.min(1, mist(x)) * 0.62 * (1 - q * 0.7) + g * 0.1 + (n2(x / (5 + q * 16), y / 1.3, 9) - 0.5) * 0.26, x, y, 0.5), 2, MARK.water); continue; }
    if (d < 1.6 + q * 2) { dot(p, x, y, lit(x, y, 0, -1, 0.02 + 0.1 * h2(x >> 1, y, 2)), 2, MARK.body); continue; }
    const tuft = n2(x / 3, y / 1.6, 14), crest = y - top < 2, moon = x > 880 && x < 1090 ? Math.exp(-(((x - 985) / 46) ** 2 + ((q - 0.5) / 0.4) ** 2)) * 0.4 : 0;
    const road = [0, 1, 2].some((n) => { const Y = lane(l, x, n as 0 | 1 | 2); return y >= Y && y < Y + [1, 4, 3][n]! + (h2(x >> 2, n, 4) < 0.5 ? 0 : 1); });
    const v = lit(x, y, 0, -0.9, (crest ? 0.16 : road ? 0.2 : 0.02) + moon + (n2(x / 24, y / 7, 15) - 0.5) * (road ? 0.12 : 0.3) + (tuft - 0.5) * (road ? 0.1 : 0.26) - q * 0.04, 0.4);
    dot(p, x, y, !road && (v === R.dark[2] || (v === R.dark[1] && tuft > 0.55)) ? R.moss[tuft > 0.6 ? 1 : 0]! : road && v === R.dark[1] ? R.bark[1]! : road && v === R.dark[2] ? R.bark[2]! : v, 2, MARK.body);
  } }
  for (let k = 0; k < 34; k++) { const river = k < 17, y = hz + 5 + h2(k, 1, 44) ** 0.8 * (h - hz - 12), [m, hw] = river ? stream(l, y) : brook(l, y), s = 2 + (y - hz) / (h - hz) * (river ? 9 : 5), x = m + (h2(k, 2, 44) < 0.5 ? -1 : 1) * hw * (0.55 + 0.5 * h2(k, 3, 44)); for (let j = -s * 0.5; j <= 1; j++) for (let i = -s; i <= s; i++) if ((i / s) ** 2 + (j / s * 1.9) ** 2 < 1) dot(p, x + i, y + j, j < -s * 0.3 ? lit(Math.round(x + i), Math.round(y + j), 0, -1, 0.26) : lit(Math.round(x + i), Math.round(y + j), i / s, -0.2, 0.04), 2, MARK.body); }
  // the hollow: a mouth in the hill, and crystals that light it
  { const [cx, cy] = A.cave!, H = Math.round(h * 0.25), hw = 62; for (let j = 0; j <= H; j++) { const u = j / H, e = hw * Math.sqrt(Math.max(0, 1 - u ** 2.2)) * (0.92 + 0.16 * noise(j / 6, 21)); for (let i = -e; i <= e; i++) { const X = Math.round(cx + i), Y = cy - j; dot(p, X, Y, lit(X, Y, 0, 0.5, -0.03 + (n2(X / 7, Y / 9, 33) - 0.5) * 0.2 + (Math.abs(i) > e - 3 ? 0.2 : 0)), 3, MARK.body); } }
    for (let k = 0; k < 11; k++) { const x = cx - 50 + k * 10 + h2(k, 1, 23) * 6, u = (x - cx) / hw, y0 = cy - H * (Math.max(0, 1 - Math.abs(u) ** 2) ** 0.45) + 1, n = 5 + h2(k, 2, 23) * 14; for (let j = 0; j < n; j++) for (let i = -(1 - j / n) * 2.4; i <= (1 - j / n) * 2.4; i++) dot(p, x + i, y0 + j, lit(Math.round(x + i), Math.round(y0 + j), 0.4, 0.8, 0.12), 3, MARK.body); }
    for (const [x, n, le, wd, k, z] of [[48, 30, -0.22, 4, 1, 4], [56, 42, 0.02, 5, 1, 4], [64, 24, 0.3, 3.4, 1, 4], [80, 52, -0.06, 5.5, 0, 3], [92, 30, 0.2, 4, 0, 3], [118, 36, -0.16, 4.6, 1, 4], [127, 46, 0.08, 5, 1, 4], [136, 22, 0.36, 3.2, 1, 4], [150, 28, 0.14, 3.6, 0, 4], [104, 13, 0.1, 2.6, 0, 5], [40, 12, -0.3, 2.4, 0, 5], [72, 11, 0.25, 2.2, 1, 5], [34, 16, -0.2, 2.6, 0, 9], [40, 10, 0.2, 2, 0, 9], [128, 14, 0.1, 2.4, 1, 9], [134, 9, 0.4, 2, 1, 9], [164, 13, 0.25, 2.4, 0, 9]] as [number, number, number, number, 0 | 1, number][]) crystal(p, x, z === 9 ? hz - rise(x) + 4 + (x % 3) * 9 : lane(l, x, 1) + (z > 4 ? 5 : -2), n * h / 300, le, wd, k, z); }
  for (const c of caps.filter((c) => c.z < 4)) shroom(p, c, c.foot, 2);
  // old trees, near
  const T = (x: number, half: number, foot: number, z: number, seed: number, flare: number, lean = 0) => trunk(p, x, half, 0, foot, z, seed, flare, { lean });
  T(chosen(0.105), 21, bank + 6, 4, 13, 1.1, -12); T(chosen(0.335), 8, h * 0.77, 3, 27, 1, 16); T(chosen(0.665), 9, h * 0.76, 3, 31, 1, -10); T(HX + 2, 17, bank + 3, 4, 17, 1.25); T(chosen(1.005), 17, bank + 8, 5, 37, 1);
  T(206, 13, bank + 2, 4, 41, 1.1, -8); T(378, 9, h * 0.78, 3, 43, 1, 10); T(1072, 15, bank, 4, 47, 1.1, 14); T(1330, 18, bank + 2, 4, 53, 1.1, -9); T(1398, 7, h * 0.72, 3, 57, 1, 8); T(1494, 8, h * 0.71, 3, 59, 1, -7); T(1594, 15, bank + 4, 4, 61, 1.1, 5); T(6, 14, bank, 4, 63, 1);
  for (const [x, y, a, n, t, s] of LIMBS) limb(p, x!, y! * h, a!, n!, t!, 4, s!);
  // shelves of fungus climb the trunks, and holes look out of them
  const span = (x: number, y: number) => { let a = x, b = x; const z = p.z[y * w + x]!; while (a > 0 && p.z[y * w + a - 1] === z && p.m[y * w + a - 1] === MARK.body) a--; while (b < w - 1 && p.z[y * w + b + 1] === z && p.m[y * w + b + 1] === MARK.body) b++; return [a, b] as const; }, inside = (x: number, y: number) => { const z = p.z[y * w + x]!; if (z === 3 || z === 4) return x; for (let d = 1; d < 24; d++) for (const s of [-d, d]) if ([3, 4].includes(p.z[y * w + x + s]!)) return x + s; return x; };
  const shelf = (x: number, y: number, n: number, d: number, k: number) => { const T = k ? R.pink : R.teal; for (let j = 0; j < 3; j++) for (let i = 0; i < n - j * 2; i++) dot(p, x + d * i, y + j, T[j === 0 ? 3 : j === 1 ? 4 : 1]!, 5, k ? MARK.pink : MARK.teal); };
  for (const [x, y, n, d, k] of [[0.143, 0.42, 9, 1, 0], [0.147, 0.47, 12, 1, 0], [0.142, 0.53, 8, 1, 0], [0.352, 0.44, 6, 1, 1], [0.355, 0.49, 8, 1, 1], [0.648, 0.4, 7, -1, 0], [0.646, 0.45, 9, -1, 0], [0.802, 0.62, 11, -1, 1], [0.8, 0.67, 8, -1, 1], [0.872, 0.63, 9, 1, 0], [0.975, 0.44, 10, -1, 1], [0.972, 0.5, 13, -1, 1], ...[[212, 0.5, 9, 1, 1], [213, 0.56, 7, 1, 1], [1080, 0.45, 10, 1, 0], [1082, 0.51, 12, 1, 0], [1318, 0.42, 9, -1, 1], [1317, 0.48, 12, -1, 1], [1584, 0.44, 10, -1, 0]].map(([x, y, n, d, k]) => [(x! - C0) / W0, y, n, d, k])] as number[][]) { const Y = Math.round(y! * h), [a, b] = span(clamp(inside(Math.round(chosen(x! - d! * 0.025)), Y), 0, w - 1), Y); if (b - a > 8 && b - a < 90) shelf(d! > 0 ? b - 1 : a + 1, Y, n!, d!, k!); }
  for (const [x, y, s] of [[0.107, 0.31, 6], [0.337, 0.34, 3.4], [0.663, 0.32, 3.4], [0.845, 0.615, 5], ...[[205, 0.36, 5], [1074, 0.38, 5], [1329, 0.36, 6], [1497, 0.4, 3.4]].map(([x, y, s]) => [(x! - C0) / W0, y, s])] as number[][]) { const Y = Math.round(y! * h), [a, b] = span(clamp(inside(chosen(x!), Y), 0, w - 1), Y), X = Math.round((a + b) / 2); if (b - a > 90) continue; for (let j = -s! * 1.3; j <= s! * 1.3; j++) for (let i = -s!; i <= s!; i++) { const d = Math.hypot(i / s!, j / s! / 1.3); if (d < 1) dot(p, X + i, Y + j, d > 0.74 ? R.bark[2]! : R.dark[0]!, 5); } l.holes.push([X, Y, s!]); }
  for (const c of caps.filter((c) => c.z > 4)) { shroom(p, c, c.foot, c.door ? 0 : c.x < chosen(0.5) ? 3 : -3); if (c.door) { const T = c.k ? R.pink : R.teal, W = c.w * 0.3, y0 = c.y + 7; for (let y = y0; y < c.foot + 1; y++) for (let i = -W / 2; i <= W / 2; i++) { const u = i / W + 0.5, r = W / 2 * (0.86 + 0.14 * ((y - y0) / (c.foot - y0)) ** 2); if (Math.abs(i) > r) continue; dot(p, c.x + i, y, pick([R.dark[2]!, T[0]!, T[1]!, T[2]!], 0.95 - u * 0.5 - (y - y0) / (c.foot - y0) * 0.35, c.x + Math.round(i), y, 0.4), 6, MARK.body); } door(p, c.x - 5, c.foot + 1); window(p, l, c.x + 2, c.foot - 24, 5, 5); if (c.foot - y0 > 44) window(p, l, c.x - 5, c.foot - 38, 5, 5); } }
  treehouse(p, HX, HY); l.glows.push([HX - 11, HY - 14, 40, '#FFB24A'], [HX + 1, HY - 51, 22, '#FFB24A'], [HX + 33, HY - 15, 20, '#FFB24A']);
  strings(p, l, chosen(0.665), h * 0.33, HX - 38, HY - 24, 13, 6);
  // the bakery in the foot of the old tree: a round door, a window with loaves, a stove pipe and a counter
  { const [x, y] = A.bakery!; for (let j = 0; j < 30; j++) for (let i = -21; i <= 21; i++) { const u = i / 21, v = j / 30; if (u * u + v ** 2.4 > 1) continue; dot(p, x + i, y - j, u * u + v ** 2.4 > 0.86 ? R.dark[0]! : (i + 40) % 6 === 0 ? B[1]! : lit(x + i, y - j, u, -0.2, 0.2), 6, MARK.body); } door(p, x - 15, y, 9, 14); window(p, l, x - 1, y - 16, 15, 9); for (const a of [1, 5, 9]) { box(p, x + a, y - 9, 3, 2, R.lamp[1]!, 7, MARK.lamp); } for (let i = 0; i < 19; i++) box(p, x - 3 + i, y - 20, 1, i % 4 < 2 ? 4 : 3, i % 4 < 2 ? R.pink[4]! : R.pink[2]!, 7); box(p, x - 3, y - 6, 19, 2, R.lamp[0]!, 7); l.glows.push([x + 6, y - 11, 34, '#FFB24A']); stall(p, l, A.shelf![0] - 14, A.shelf![1], [R.lamp[0]!, R.lamp[0]!, R.lamp[3]!, R.lamp[1]!, R.lamp[2]!], [R.lamp[1]!, R.lamp[2]!, R.lamp[1]!, R.lamp[2]!]); }
  // the mill at the brook
  { const [x, y] = A.mill!; box(p, x - 1, y - 27, 28, 28, R.dark[0]!, 6); for (let j = 0; j < 26; j++) for (let i = 0; i < 26; i++) dot(p, x + i, y - 26 + j, j > 15 ? lit(x + i, y - 26 + j, -0.4, -0.3, (i * 3 + (j >> 2) * 7) % 7 === 0 ? 0.12 : 0.3) : i % 5 === 4 ? B[1]! : i < 4 ? B[3]! : B[2]!, 6, MARK.body); for (let j = 0; j < 17; j++) { const e = 17 - j * 1.05; box(p, x + 13 - e - 1, y - 28 - j, e * 2 + 2, 1, R.dark[0]!, 6); for (let i = -e; i < e; i++) dot(p, x + 13 + i, y - 28 - j, (Math.floor(i) + (j >> 2) * 2 + 60) % 5 === 0 || j % 4 === 3 ? R.teal[0]! : i < -e * 0.3 ? R.teal[2]! : R.teal[1]!, 6, MARK.body); } door(p, x + 15, y, 8, 13); window(p, l, x + 5, y - 22, 6, 6);
    const wx = A.wheel![0]; for (let i = 0; i < 40; i++) { const X = wx - 38 + i, Y = y - 34 + (i >> 4); dot(p, X, Y, R.far[0]!, 6, MARK.water); dot(p, X, Y + 1, i % 9 === 8 ? B[1]! : R.lamp[0]!, 6, MARK.body); dot(p, X, Y + 2, B[2]!, 6, MARK.body); } for (const a of [-34, -18]) line(p, wx + a, y - 31, wx + a - 2, y + 1, B[2]!, 6, MARK.body); box(p, wx - 24, y + 1, 26, 2, R.dark[2]!, 6, MARK.water); box(p, wx + 13, y - 14, 9, 2, B[3]!, 6); }
  for (const x of BURROWS) { const y = lane(l, x, 1); for (let j = 0; j < 5; j++) for (let i = -3; i <= 3; i++) if ((i / 3.4) ** 2 + ((j) / 4.6) ** 2 < 1) dot(p, x + i, y - j, Math.abs(i) === 3 || j === 4 ? B[2]! : R.dark[0]!, 7); }
  // a small bridge over the stream, one over the brook
  for (const [a, b, up] of [[584, 696, 9], [208, 268, 5]] as number[][]) for (let x = a!; x <= b!; x++) { const u = (x - a!) / (b! - a!), y = deck(l, x); dot(p, x, y, x % 4 === 3 ? B[1]! : R.lamp[0]!, 7); dot(p, x, y + 1, B[2]!, 7); dot(p, x, y + 2, R.dark[0]!, 7); if ((x - a!) % 14 === 0) { box(p, x, y - 7, 1, 7, B[2]!, 7); if (up! > 6) box(p, x, y + 2, 2, 3 + Math.round(Math.sin(u * Math.PI) * up!), B[1]!, 6); } else dot(p, x, y - 6, B[3]!, 7); }
  for (const x of [582, 698]) lamp(p, l, x, lane(l, x, 1) + 1, 16);
  // the clearing: a log to sit on, a tall stone, a swing on the bough
  { const [x, y] = A.log!; for (let j = 0; j < 8; j++) for (let i = -22; i <= 22; i++) { const e = 1 - ((j - 3.5) / 4) ** 2; if (e <= 0 || Math.abs(i) > 21 + e) continue; dot(p, x + i, y - 7 + j, i > 17 ? (Math.hypot((i - 20) / 0.6, j - 3.5) < 2 ? R.dark[0]! : B[3]!) : lit(x + i, y - 7 + j, 0, j < 3 ? -1 : 0.4, (j < 2 ? 0.34 : 0.1) + (h2(i >> 2, j, 3) - 0.5) * 0.12), 6, MARK.body); } for (const a of [-14, -9, 4]) { box(p, x + a, y - 10, 1, 3, R.teal[2]!, 6, MARK.teal); box(p, x + a - 1, y - 11, 3, 1, R.teal[4]!, 6, MARK.teal); } }
  { const [x, y] = A.stone!; for (let j = 0; j < 26; j++) { const e = 6 - j * 0.09 - (j > 22 ? (j - 22) * 1.2 : 0); for (let i = -e; i <= e; i++) dot(p, x + i, y - j, lit(Math.round(x + i), y - j, -0.6, -0.5, 0.14 + (n2(i / 2, j / 3, 6) - 0.5) * 0.3), 6, MARK.body); } for (const [a, b] of [[-2, 17], [-1, 17], [0, 17], [1, 16], [2, 15], [1, 14], [0, 13], [-1, 12], [-2, 11], [0, 9], [0, 8]]) dot(p, x + a!, y - b!, R.teal[4]!, 6, MARK.teal); }
  { const [x, y] = A.swing!; A.bough = [x, Math.round(h * 0.29)]; void y; }
  // the market of the small folk
  { const y = A.stump![1], x = A.stump![0]; for (let j = 0; j < 8; j++) for (let i = -15; i <= 15; i++) { const e = 15 - (j < 2 ? 0 : 1) + (j > 5 ? (j - 5) * 1.5 : 0); if (Math.abs(i) > e) continue; dot(p, x + i, y - 7 + j, j < 2 ? (Math.abs(i) % 5 === 4 ? B[2]! : B[3]!) : lit(x + i, y - 7 + j, i / 15, -0.2, 0.18 + ((i + 30) % 4 === 0 ? -0.12 : 0)), 6, MARK.body); } }
  stall(p, l, A.stall1![0], A.stall1![1], R.teal, [R.pink[3]!, R.pink[4]!, R.lamp[2]!, R.teal[4]!]); stall(p, l, A.stall2![0], A.stall2![1], R.pink, [R.lamp[2]!, R.teal[3]!, R.lamp[1]!, R.pink[4]!]);
  strings(p, l, 1130, h * 0.57, 1204, h * 0.5, 16, 7); strings(p, l, 1204, h * 0.5, 1268, h * 0.58, 15, 6); box(p, 1204, h * 0.5, 1, y1(l) - h * 0.5, B[2]!, 5); lamp(p, l, 1226, lane(l, 1226, 1) + 1); lamp(p, l, 1100, lane(l, 1100, 1) + 1);
  // the pond: a pier for the ferryman, lilies, reeds
  { const [x, y] = A.pier!; for (let i = 0; i < 26; i++) { dot(p, x + i, y + 8, i % 4 === 3 ? B[1]! : R.lamp[0]!, 7); dot(p, x + i, y + 9, B[2]!, 7); } for (const a of [2, 13, 24]) box(p, x + a, y + 6, 1, 9, B[2]!, 7); lamp(p, l, x + 25, y + 8, 13); }
  for (let k = 0; k < 22; k++) { const o = l.pond, [x, y] = pad(l, k), s = 2 + (y - o.y + o.ry) / o.ry * 2.2; if (x < 1405 && y < o.y) continue; for (let i = -s; i <= s; i++) { dot(p, x + i, y, R.teal[2]!, 3, MARK.teal); if (Math.abs(i) < s - 1) dot(p, x + i, y - 1, R.teal[3]!, 3, MARK.teal); } dot(p, x + 1, y, R.dark[2]!, 3); if (k % 3 === 0) { box(p, x - 2, y - 3, 4, 2, R.pink[4]!, 3, MARK.pink); dot(p, x - 1, y - 4, R.pink[5]!, 3, MARK.pink); dot(p, x, y - 4, R.pink[5]!, 3, MARK.pink); } }
  for (let k = 0; k < 40; k++) { const side = k % 2 ? 1 : -1, o = l.pond, x = Math.round(o.x + side * o.rx * (0.93 + 0.16 * h2(k, 3, 82))), y = Math.round(o.y + (h2(k, 4, 82) - 0.35) * o.ry * 1.1), n = 11 + h2(k, 5, 82) * 14; for (let j = 0; j < n; j++) dot(p, x + side * (j / n) ** 2 * 3, y - j, j > n * 0.6 && k % 3 === 0 ? R.lamp[0]! : R.moss[j > n / 2 ? 2 : 1]!, 7); if (k % 3 === 0) box(p, x + side * 2, y - n - 2, 1, 4, R.lamp[1]!, 7); }
  // small ones all over
  for (let k = 0; k < 300; k++) { const y = hz + 6 + h2(k, 1, 70) ** 0.7 * (h - hz - 8), x = Math.round(h2(k, 2, 70) * w); if (wet(x, Math.round(y)) < 4 || [0, -5, 5].some((d) => p.z[Math.round(y - 4) * w + clamp(x + d, 0, w - 1)]! >= 6 || p.z[Math.round(y) * w + clamp(x + d, 0, w - 1)]! === 7)) continue; if ([0, 1, 2].some((n) => Math.abs(y - lane(l, x, n as 0 | 1 | 2) - 1) < 3)) continue; const n = 1 + Math.floor(h2(k, 3, 70) * (1 + (y - hz) / (h - hz) * 4)), T = h2(k, 4, 70) < 0.45 ? R.pink : R.teal, m2 = T === R.pink ? MARK.pink : MARK.teal; for (let j = 0; j < n + 1; j++) dot(p, x, y - j, T[2]!, 6, m2); for (let i = -n; i <= n; i++) { dot(p, x + i, y - n - 1, T[4]!, 6, m2); if (Math.abs(i) < n) dot(p, x + i, y - n - 2, T[3]!, 6, m2); } }
  return p;
}
export function before(p: Pic): Pic { const q = pic(p.w, p.h); for (let k = 0; k < p.i.length; k++) if (p.z[k]! >= 4) { q.i[k] = p.i[k]!; q.z[k] = p.z[k]!; q.m[k] = p.m[k]!; } return q; }   // the trunks, houses and great mushrooms: whoever walks along the back passes behind them
const y1 = (l: Lay) => lane(l, 1204, 1);
// the deck of the two bridges; elsewhere the road itself
export const deck = (l: Lay, x: number): number => { for (const [a, b, up] of [[584, 696, 9], [208, 268, 5]] as [number, number, number][]) if (x >= a && x <= b) { const u = (x - a) / (b - a); return Math.round(lane(l, a, 1) * (1 - u) + lane(l, b, 1) * u - Math.sin(u * Math.PI) * up); } return lane(l, x, 1); };
// What hangs and stands before everybody: the crowns that close the sky, vines with a light at the end, ferns.
export function paintCrown(h: number): Pic {
  const w = CW, p = pic(w, h); paintLamps(h);
  for (const [x, y, a, b, s] of [[0.1, 0.02, 190, 60, 3], [0.27, 0.03, 130, 48, 4], [0.4, -0.01, 110, 34, 5], [0.6, -0.01, 110, 32, 6], [0.72, 0.03, 130, 50, 7], [0.88, 0.03, 180, 66, 8], [0.31, 0.12, 60, 24, 9], [0.67, 0.13, 64, 24, 10], [0.99, 0.14, 60, 40, 11], [0.2, 0.13, 60, 26, 12]] as number[][]) leaves(p, chosen(x!), y! * h, a!, b!, 5, s!, 0.05);
  for (const [x, y, a, b, s] of [[30, 0.02, 170, 62, 21], [140, 0.01, 150, 46, 22], [240, 0.03, 170, 60, 23], [340, 0.02, 140, 48, 24], [200, 0.14, 70, 30, 25], [890, 0.04, 120, 60, 26], [1085, 0.05, 130, 66, 27], [1180, 0.0, 150, 40, 28], [1280, 0.02, 150, 52, 29], [1350, 0.06, 130, 60, 30], [1460, 0.0, 150, 36, 31], [1570, 0.04, 140, 62, 32], [1310, 0.15, 60, 28, 33]] as number[][]) leaves(p, x!, y! * h, a!, b!, 5, s!, 0.05);
  for (let k = 0; k < 150; k++) { const x = Math.round(h2(k, 1, 50) * w), open = Math.abs(x - 985) < 62 || Math.abs((x - C0) / W0 - 0.5) < 0.12; if (open) continue; const n = 34 * h2(k, 2, 50) + 8; let y = Math.round(h * 0.3); while (y > 0 && !p.i[y * w + x]) y--; if (y < 3) continue; const pk = h2(k, 4, 50) < 0.4, T = pk ? R.pink : R.teal; for (let j = 0; j < n; j++) dot(p, x + Math.sin(j * 0.15 + k) * 1.2, y + j, j % 6 === 5 ? T[3]! : j % 3 ? R.moss[1]! : T[1]!, 5, pk ? MARK.pink : MARK.teal); dot(p, x + Math.sin(n * 0.15 + k) * 1.2, y + n, T[4]!, 5, pk ? MARK.pink : MARK.teal); }
  return p;
}
const paintLamps = (h: number) => { const l = lay(h); lamps = l.caps.filter((c) => c.z > 2).map((c) => ({ x: c.x, y: c.y + 5, r: c.w * 3 + 40, k: c.k, a: 1 })); lamps.push({ x: 985, y: h * 0.1, r: 150, k: 0, a: 0.9 }, { x: l.house[0], y: l.house[1] - 40, r: 90, k: 2, a: 0.8 }); shine(); };
export const FRONT = 1.15, frontW = Math.ceil(CW * FRONT);
export function paintFront(h: number): Pic {   // ferns along the foot, nearer than the front way; they catch a rim of light
  const p = pic(frontW, h);
  const fern = (x: number, y: number, s: number, seed: number) => { for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * 0.33 + (h2(k, 1, seed) - 0.5) * 0.2, n = s * (0.75 + 0.4 * h2(k, 2, seed)); for (let d = 0; d < n; d++) { const q = d / n, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d + q * q * n * 0.55, e = Math.sin(q * Math.PI) * s * 0.17 + 1; for (let i = 0; i < e; i++) { dot(p, X + i * 0.5, Y + i, i < 1 ? R.teal[k % 3 ? 1 : 2]! : R.dark[1]!, 9); dot(p, X - i * 0.5, Y + i, R.dark[0]!, 9); } } } };
  for (let k = 0; k < 17; k++) { const x = 20 + k * 114 + h2(k, 1, 91) * 60, gap = Math.abs(x / FRONT - 640) < 110; if (!gap) fern(x, h * (1.0 + 0.03 * h2(k, 2, 91)), 34 + h2(k, 3, 91) * 26, k + 1); }
  return p;
}

// ---- the planes behind
export const planeW = (sw: number, v: number) => Math.ceil(sw + (CW - sw) * v) + 2;
const M = [R.dark[0]!, R.dark[1]!, R.dark[2]!, R.dark[3]!, R.dark[4]!, R.far[0]!, R.far[1]!];
const haze = (x: number, y: number, h: number) => Math.max(...([[363, 96, 0.5, 0.27, 1], [470, 60, 0.5, 0.3, 0.7], [616, 84, 0.54, 0.24, 0.86], [96, 70, 0.5, 0.24, 0.42], [250, 40, 0.52, 0.2, 0.5], [760, 60, 0.5, 0.25, 0.5]] as number[][]).map(([a, b, c, d, e]) => e! * Math.exp(-(((x - a!) / b!) ** 2 + ((y - h * c!) / (h * d!)) ** 2))));
export function paintMist(sw: number, h: number): Pic { const w = planeW(sw, FAR), p = pic(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) dot(p, x, y, pick(M, 0.1 + haze(x, y, h) * 0.8 + (fbm(x / 50, y / 16, 6) - 0.5) * 0.14, x, y, 0.8), 0); return p; }
function wood(sw: number, h: number, v: number, gs: number[]): Pic {   // planes of trunks before the mist
  const w = planeW(sw, v), p = pic(w, h), hz = Math.round(h * 0.63), at = (x: number) => (x - W0 / 2) / v * FAR + W0 / 2, open = (c: number) => (c - 240) * v + 240;   // at: the same place in the mist's plane
  for (const g of gs) { const col = [4, 3, 2][g]!, step = [28, 40, 60][g]!, n = Math.ceil(w / step); for (let k = 0; k < n; k++) { const x = (k + 0.15 + 0.7 * h2(k, g, 5)) * step, half = [2, 4, 6.5][g]! * (0.7 + 0.7 * h2(k, g, 6)); if (Math.abs(x - open(638)) < [14, 29, 58][g]! || Math.abs(x - open(985)) < [10, 34, 60][g]! || Math.abs(x - open(1446)) < [0, 20, 40][g]!) continue; const c = M[Math.max(1, col - (haze(at(x), h * 0.45, h) < 0.3 ? 1 : 0))]!; trunk(p, x, half, 0, hz + g * 5, 1, k * 7 + g, 0.7, { far: [c, c, M[Math.max(0, col - 1)]!], lean: (h2(k, g, 8) - 0.5) * 20 }); for (let b = 0; b < 3; b++) limb(p, x, h * (0.1 + 0.4 * h2(k, b, g + 9)), h2(k, b, 4) < 0.5 ? -0.6 : -2.5, 24 + g * 14, 1.5 + g, 1, k * 9 + b, c); }
    const y0 = hz - 14 + g * 9; for (let x = 0; x < w; x++) for (let y = y0; y < hz + 12; y++) if (fbm(x / 34 + g * 9, y / 5, g + 60) * Math.min(1, haze(at(x), y0 + 6, h)) ** 0.5 > 0.36 + Math.abs(y - y0 - 7) * 0.025 + bay(x, y) * 0.12) dot(p, x, y, M[Math.min(6, col + 1)]!, 1); }
  return p;
}
export const paintFar = (sw: number, h: number) => wood(sw, h, FAR, [0, 1]), paintMid = (sw: number, h: number) => wood(sw, h, MID, [2]);
export function paintMoon(h: number): Pic {   // the moon over the clearing, and what falls from it: 200 wide, its middle at 100
  const p = pic(200, h), my = Math.round(h * 0.2), r = Math.round(Math.min(h, 340) * 0.075);
  for (let y = 0; y < h * 0.8; y++) for (let x = 0; x < 200; x++) { const d = Math.hypot(x - 100, y - my); if (d < r) { const c = Math.hypot(x - 94, y - my - 5) < r * 0.24 || Math.hypot(x - 107, y - my + 4) < r * 0.2 || Math.hypot(x - 98, y - my + 9) < r * 0.14; dot(p, x, y, c ? R.teal[4]! : R.teal[5]!, 0); continue; } const halo = Math.max(0, 1 - (d - r) / (r * 1.7)), u = (y - my) / (h * 0.6), beam = u > 0 ? Math.max(0, 1 - Math.abs(x - 100) / (16 + u * 46)) * (0.75 - u * 0.4) * (0.7 + 0.5 * noise((x - 100) / (3 + u * 9), 5)) : 0, v = Math.max(halo * 0.8, beam); if (v + bay(x, y) * 0.5 > 0.42) dot(p, x, y, v > 0.62 ? R.far[1]! : R.far[0]!, 0); }
  return p;
}
// the planes put together for a stretch, for a picture without a page
export function planes(cam: number, W: number, h: number): { p: Pic; x: number; y: number; loop?: boolean }[] {
  return [{ p: paintMist(W, h), x: Math.floor(cam * FAR), y: 0 }, { p: paintMoon(h), x: Math.floor(cam * MOON) - 658, y: 0 }, { p: paintFar(W, h), x: Math.floor(cam * FAR), y: 0 }, { p: paintMid(W, h), x: Math.floor(cam * MID), y: 0 }, { p: paintNear(h), x: cam, y: 0 }, { p: paintCrown(h), x: cam, y: 0 }, { p: paintFront(h), x: Math.floor(cam * FRONT), y: 0 }];
}
