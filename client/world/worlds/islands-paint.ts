// Sky islands, the picture: 4800 wide, six districts, a burning sunset with no ground under it. The sun lies low in the cloud sea, so everything is lit from below and from the side that looks at it.
// All sizes are cells (3 px). The painting the owner chose stands from cell 393 to 873; x is fixed, heights go with the screen (h), and k is how large things are drawn on a low or a high one.
import { G, WW, clamp, h2, noise, rng } from '../core.ts';
import { balls, bay, between, box, crystal, dot, fbm, line, n2, palette, pic, pick, rope, type Ball, type Pic, type Ramp } from './brush.ts';

// ---- colours: the chosen dusk, a day that is kin to it, and the night with its own lamps
const DUSK = {
  sky: ['#2B1746', '#472056', '#6E2B63', '#9C3A66', '#CB5262', '#EC7A57', '#F9A857'],
  sun: ['#FFC765', '#FFE08E'],
  cloud: ['#3A1C50', '#5E2A62', '#8F3F70', '#C45A6E', '#EE8566', '#FFB871'],
  rock: ['#24123A', '#3C1C4A', '#5C2B55', '#8A4358', '#BE6A58', '#EE9E62'],
  grass: ['#2C2A4C', '#434A54', '#6E6C4E', '#A8934E', '#DDBB5C'],
  fall: ['#8C6C9C', '#C99BA8', '#F7D0AE'],
  red: ['#7C1F3E', '#BF3A42', '#EC6A48'],
  teal: ['#2B4668', '#4E7F8C'],
  ink: ['#170A2A'],
  lamp: ['#FFC04F', '#FFE28C'],
  bloom: ['#C9548A', '#F29AAE', '#8E6FC2'],
};
export const P = palette(DUSK), R = P.r;
const DAY = palette({ ...DUSK, sky: ['#3B3F86', '#56549A', '#7F6CA8', '#AF84AC', '#D9A0A2', '#F2BE98', '#FBD79C'], sun: ['#FFE09A', '#FFEDBE'], cloud: ['#5A4C86', '#7C6299', '#A87FA6', '#D3A1AA', '#F0C2AC', '#FBDDB4'],
  rock: ['#2C2250', '#48305F', '#6C466B', '#9A6671', '#C99078', '#EDBE8A'], grass: ['#2E4A54', '#446A54', '#6A8C52', '#A0AF58', '#DCD070'], fall: ['#9A9CCB', '#C9C8DE', '#F6E8D6'], red: ['#8C2B48', '#CB4C4C', '#F08058'], teal: ['#2F5C80', '#58A0A6'], ink: ['#1E1238'], lamp: ['#FFCB66', '#FFEAA6'], bloom: ['#D8609A', '#FFB3C2', '#A98AE0'] });
const NIGHT = palette({ ...DUSK, sky: ['#0B0A26', '#121236', '#1B1B4A', '#2A285E', '#40396F', '#5E4D7E', '#806488'], sun: ['#8F8DB4', '#A9A8CA'], cloud: ['#14143A', '#1F2050', '#2F3168', '#474A84', '#686C9E', '#979ABF'],
  rock: ['#0D0C26', '#17163A', '#25244E', '#393A66', '#565A84', '#8387AA'], grass: ['#121A38', '#1D2C48', '#2F4656', '#4A6A68', '#719082'], fall: ['#4A5488', '#7C8AB6', '#B4C2DC'], red: ['#421A40', '#74304C', '#A8504E'], teal: ['#1B2C52', '#355C78'], ink: ['#06061A'], lamp: ['#F29C3E', '#FFD27A'], bloom: ['#5C3A72', '#8A6A9E', '#4A4688'] });
export const hex = (hour: number) => between([[0, NIGHT.hex], [4.5, NIGHT.hex], [6.3, P.hex], [7.4, P.hex], [9.5, DAY.hex], [15, DAY.hex], [17.6, P.hex], [19.6, P.hex], [21.2, NIGHT.hex], [24, NIGHT.hex]], hour);

// ---- where everything stands
export const CW = WW / G, SUN = 674, SKY = 0.08, FAR = 0.35;   // CW: the world in cells; SUN: the light comes from here; how fast the planes behind slide
export interface Isle { id: string; x: number; y: number; w: number; h: number; seed: number; far: number }   // far: 0 near, 1 in haze, 2 a shape
export interface Bridge { id: string; a: number; b: number; ya: number; yb: number; sag: number }
export interface Lay { h: number; k: number; isle: Record<string, Isle>; bridge: Bridge[]; at: Record<string, [number, number]>; falls: [number, number, number][]; lamps: [number, number, number][]; stones: Record<string, [number, number][]> }   // stones: what floats between two rocks, a goat's stairs; at: named places, their foot; falls: x, y, how wide; lamps: x, y, reach
export const BURROWS: [string, number][] = [['lone', 66], ['pasture', 1018], ['orchard', 1203]], MOUSEHOLE = 802;   // who lives under the ground goes in there, and the mouse beside the door of the bakery
const POND = 1474, FLAT = 15;   // the pond lies level, whatever the hill does
const bump = (o: Isle, x: number): number => { if (o.id === 'hives' && Math.abs(x - POND) < FLAT + 6) { const e = clamp((Math.abs(x - POND) - FLAT) / 6, 0, 1), side = x < POND ? -1 : 1; return Math.round(hill(o, POND - 8) * (1 - e) + hill(o, POND + side * (FLAT + 6)) * e); } return hill(o, x); };
const hill = (o: Isle, x: number) => { const u = (x - o.x) / (o.w / 2); return Math.round((Math.max(0, 1 - u * u) ** 0.8 * Math.min(o.h, 70) * 0.13 + (noise(x / 13, o.seed) - 0.4) * Math.min(o.h, 90) * 0.055)); };
export const topOf = (o: Isle, x: number) => o.y - bump(o, x);   // the grass at x, in cells from the top
export const onBridge = (b: Bridge, x: number) => { const u = (x - b.a) / (b.b - b.a); return b.ya + (b.yb - b.ya) * u + Math.sin(u * Math.PI) * b.sag; };
const lays = new Map<number, Lay>();
export function lay(h: number): Lay {
  const old = lays.get(h); if (old) return old;
  const k = clamp(h / 290, 0.72, 1.3), isle: Lay['isle'] = {}, I = (id: string, x: number, y: number, w: number, hh: number, seed: number, far = 0) => { isle[id] = { id, x, y: Math.round(h * y), w, h: Math.round(hh * k), seed, far }; };
  I('lone', 100, 0.52, 150, 112, 23); I('perch', 201, 0.33, 30, 34, 61);
  I('rock1', 226, 0.64, 44, 52, 33); I('rock2', 279, 0.5, 38, 56, 37); I('rock3', 326, 0.35, 40, 66, 41); I('rock4', 373, 0.52, 44, 54, 47); I('fold', 432, 0.67, 66, 58, 53);
  I('dock', 520, 0.315, 72, 78, 44); I('small', 566, 0.64, 44, 46, 72); I('low', 655, 0.53, 40, 49, 51); I('main', 784, 0.47, 152, 121, 19);
  I('field', 1010, 0.57, 232, 118, 27); I('pasture', 1062, 0.31, 104, 56, 87);
  I('orchard', 1236, 0.5, 120, 86, 91); I('terrace', 1360, 0.39, 96, 74, 97); I('hives', 1480, 0.55, 124, 92, 101); I('light', 1577, 0.36, 40, 46, 107);
  const T = (id: string, x: number) => topOf(isle[id]!, x), l: Lay = { h, k, isle, bridge: [], at: {}, falls: [], lamps: [], stones: {} };
  const B = (id: string, p: string, q: string, sag: number) => { const o = isle[p]!, n = isle[q]!, a = Math.round(o.x + o.w / 2 - 3), b = Math.round(n.x - n.w / 2 + 3); l.bridge.push({ id, a, b, ya: T(p, a) + 1, yb: T(q, b) + 1, sag }); };
  B('kite', 'low', 'main', 7); B('mill', 'main', 'field', 4); B('apple', 'field', 'orchard', 6); B('step', 'orchard', 'terrace', 2); B('bee', 'terrace', 'hives', 3);
  const put = (n: string, id: string, x: number, dy = 2) => { l.at[n] = [x, T(id, x) + dy]; };
  put('oak', 'lone', 84, 2); put('bench', 'lone', 118); put('easel', 'lone', 142); put('stone', 'lone', 48); put('camp', 'lone', 162);
  put('cairn', 'rock1', 226); put('eyrie', 'rock3', 328); put('shed', 'fold', 415, 3); put('pen', 'fold', 440);
  put('post', 'dock', 526, 2); put('birch', 'dock', 506, 1); put('jetty', 'dock', 552, 0); l.at.jetty![1] = isle.dock!.y - 1; put('hoist', 'dock', 490, 1);
  put('stool', 'small', 574); put('bake', 'main', 772, 3); l.at.bake![1] = Math.round(T('main', 787)) + 3; put('mill', 'main', 746, 3); put('board', 'main', 826); put('stall', 'main', 833);
  put('house', 'field', 915, 3); put('house2', 'field', 948, 3); put('line', 'field', 976); put('well', 'field', 994); put('wheat', 'field', 1040); put('barn', 'field', 1096, 3); put('stack', 'field', 1076);
  put('dairy', 'pasture', 1092, 3); put('ladder', 'pasture', 1030, 0); put('trough', 'pasture', 1050);
  for (let i = 0; i < 5; i++) put(`tree${i}`, 'orchard', 1192 + i * 22, 2); put('press', 'orchard', 1284, 3);
  put('glass', 'terrace', 1338, 3); put('beds', 'terrace', 1384); put('hive', 'hives', 1440); put('cottage', 'hives', 1497, 3); put('pond', 'hives', POND, 1); put('lamp', 'light', 1577, 2);
  const F = (id: string, u: number, n: number) => { const o = isle[id]!, x = Math.round(o.x + o.w * u); l.falls.push([x, T(id, x) + 1, n]); };
  F('main', -0.36, 8); F('main', 0.33, 5); F('dock', -0.3, 5); F('lone', 0.42, 4); F('rock2', 0.2, 3); F('field', 0.45, 6); F('hives', 0.06, 7); F('terrace', -0.44, 4);
  for (const [p, a, q, b] of [['lone', 171, 'perch', 190], ['perch', 212, 'rock1', 214], ['rock1', 244, 'rock2', 264], ['rock2', 294, 'rock3', 311], ['rock3', 342, 'rock4', 356], ['rock4', 391, 'fold', 403]] as [string, number, string, number][]) {
    const y0 = T(p, a), y1 = T(q, b), n = Math.max(1, Math.round(Math.abs(y1 - y0) / 27) - 1), side = Math.abs(b - a) < 6 ? 9 : 0, s: [number, number][] = [];
    for (let i = 1; i <= n; i++) { const u = i / (n + 1); s.push([Math.round(a + (b - a) * u + (side ? side + (i & 1 ? 2 : -3) : (i & 1 ? 1 : -1) * (n > 1 ? 3 : 0))), Math.round(y0 + (y1 - y0) * u)]); }
    l.stones[`${p} ${q}`] = s;
  }
  lays.set(h, l); if (lays.size > 6) lays.delete(lays.keys().next().value!); return l;
}

// ---- parts
function isle(p: Pic, o: Isle) {   // a hill cut out of the world: grass on top, and rock that runs down to points
  const warm = Math.sign(SUN - o.x) || 1, half = o.w / 2;
  const tone = (r: Ramp, v: number, x: number, y: number) => (o.far > 1 ? pick([R.cloud[1]!, R.cloud[2]!, R.cloud[2]!, R.cloud[3]!], v, x, y, 0.4) : o.far ? pick([R.rock[1]!, R.rock[2]!, R.rock[3]!, R.cloud[3]!], v, x, y, 0.4) : pick(r, v, x, y, 0.4));
  for (let x = Math.floor(o.x - half); x <= o.x + half; x++) {
    const u = (x - o.x) / half, top = topOf(o, x), env = Math.max(0, 1 - Math.abs(u) ** 1.7) ** 0.9;
    const tooth = 0.5 + 0.3 * noise(x / (o.w * 0.11), o.seed + 1) + 0.2 * noise(x / 4, o.seed + 2), deep = env * o.h * tooth * (0.62 + 0.55 * Math.exp(-(((u + 0.12 * warm) * 2.6) ** 2)));
    const turf = Math.max(2, Math.round(Math.min(o.h, 110) * 0.05 + noise(x / 3, o.seed + 3) * 4 * (o.far ? 0.4 : 1)));
    for (let y = top; y <= o.y + deep; y++) {
      const d = y - top; let v: number;
      if (d < turf) { v = 0.5 + u * warm * 0.42 + (d < 1 ? 0.22 : -d / turf * 0.34) + (h2(x, y, 5) - 0.5) * 0.24; dot(p, x, y, tone(R.grass, v, x, y), 1); continue; }
      const q = d / Math.max(1, o.y + deep - top), [face, edge] = crystal(x / 9 + noise(y / 15, o.seed) * 0.7, y / 15, o.seed + 6), layer = Math.sin(y * 0.55 + noise(x / 16, o.seed + 7) * 5) > 0.72 ? -0.1 : 0;
      v = 0.4 + u * warm * 0.4 + (face - 0.5) * 0.5 + q * 0.18 + layer - (d < turf + 4 ? 0.22 : 0) - (edge < 0.07 ? 0.14 : 0);
      dot(p, x, y, tone(R.rock, v, x, y), 1);
    }
    if (o.far < 2 && h2(x, 9, o.seed) < (o.far ? 0.05 : 0.11) && Math.abs(u) < 0.94) { const n = 4 + h2(x, 8, o.seed) * o.h * 0.26, y0 = o.y + deep; for (let j = 0; j < n; j++) dot(p, x + Math.sin(j * 0.4 + x) * 1.1, y0 + j - 2, o.far ? R.rock[2]! : u * warm > 0.1 ? R.rock[3]! : R.rock[1]!, 1); }
  }
}
// A bank of cloud: great lobes, the far ones first, each with small ones along its upper edge. The light comes from under them.
function bank(p: Pic, sun: number, x: number, y: number, w: number, h: number, seed: number, ramp: Ramp, puff: number, bright = 0) {
  const r = rng(seed), dx = clamp((sun - x) / 145, -0.9, 0.9), lobes: Ball[] = [], rows = Math.max(1, Math.round(h / (puff * 0.62)));
  for (let j = 0; j < rows; j++) { const q = j / rows, hw = (w / 2) * (1 - q ** 1.7) ** 0.7 * (0.68 + 0.6 * noise(j * 1.3, seed)), n = Math.max(1, Math.round(hw / puff * 1.35)); for (let i = 0; i < n; i++) lobes.push({ x: x + (n > 1 ? (i / (n - 1) - 0.5) * 2 * (hw - puff * 0.5) : 0) + (r() - 0.5) * puff * 0.9, y: y - q * h + (r() - 0.5) * puff * 0.7, r: puff * (0.68 + 0.6 * r()) * (1 - q * 0.15) }); }
  for (const o of lobes.sort((a, b) => a.y - b.y)) {
    const rim: Ball[] = [{ x: o.x, y: o.y, r: o.r, f: 0.8 }]; for (let i = 0, n = 6 + Math.floor(o.r / 5); i < n; i++) { const a = -Math.PI * (-0.08 + 1.16 * (i + r() * 0.7) / n); rim.push({ x: o.x + Math.cos(a) * o.r * 0.88, y: o.y + Math.sin(a) * o.r * 0.7, r: o.r * (0.2 + 0.2 * r()), f: 0.95 }); }
    const q = clamp((y - o.y) / h, 0, 1), own = bright + clamp((o.x - x) / (w / 2), -1, 1) * dx * 0.14 - q * 0.12;
    balls(p, rim, { ramp, lx: dx * 0.12, ly: 0.12, z: 1, soft: 0.4, add: (a, b) => own + (a - o.x) / o.r * dx * 0.2 + (b - o.y) / o.r * 0.34 + (n2(a / 9, b / 4, seed) - 0.5) * 0.14 });
  }
}
const lit = (x: number) => Math.sign(SUN - x) || 1;   // the side that looks at the sun
function tree(p: Pic, x: number, y: number, s: number, seed: number, fruit = 0) {
  line(p, x, y, x + 1, y - s * 0.9, R.rock[0]!, 1, 0, 2); const r = rng(seed), l: Ball[] = []; for (let i = 0; i < 7; i++) l.push({ x: x + (r() - 0.5) * s * 1.1, y: y - s * (0.8 + r() * 0.75), r: s * (0.26 + r() * 0.2) });
  balls(p, l, { ramp: R.grass, lx: lit(x) * 0.8, ly: 0.35, z: 1, soft: 0.5, rough: 1.2, add: (a, b) => (h2(a, b, seed) - 0.5) * 0.3 - 0.06 });
  for (let i = 0; i < fruit; i++) { const o = l[i % l.length]!, a = o.x + (r() - 0.5) * o.r * 1.3, b = o.y + (r() - 0.3) * o.r; box(p, a, b, 2, 2, R.red[1]!, 1); dot(p, a + (lit(x) > 0 ? 1 : 0), b, R.red[2]!, 1); }
}
interface House { w: number; h: number; roof: Ramp; rise: number; door?: number; win?: number[]; chim?: number; wall?: Ramp; over?: number; name?: 'bread' }
function house(p: Pic, l: Lay, x: number, y: number, o: House) {   // x its left wall, y its foot. Stone, a roof in courses, windows that are lit
  const k = R.ink[0]!, W = o.wall ?? R.rock.slice(2), s = lit(x), over = o.over ?? 4, n = W.length - 1;
  box(p, x - 1, y - o.h - 1, o.w + 2, o.h + 1, k, 1);
  for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) { const e = s > 0 ? o.w - 1 - i : i, base = e < 3 ? n : e > o.w * 0.7 ? n - 2 : n - 1, seam = j % 5 === 4 || (i + (j / 5 | 0) * 4) % 8 === 7; dot(p, x + i, y - o.h + j, W[Math.max(0, base - (seam ? 1 : 0))]!, 1); }
  for (let j = 0; j < o.rise; j++) { const a = x - over + j * (o.w / 2 + over) * 0.8 / o.rise, w = o.w + over * 2 - (a - x + over) * 2; box(p, a - 1, y - o.h - 1 - j, w + 2, 1, k, 1); for (let i = 0; i < w; i++) { const e = s > 0 ? w - 1 - i : i; dot(p, a + i, y - o.h - 1 - j, (Math.round(a) + i + (j >> 2) * 3) % 6 === 0 || j % 4 === 0 ? o.roof[0]! : e < w * 0.36 ? o.roof.at(-1)! : o.roof[Math.max(0, o.roof.length - 2)]!, 1); } if (j === o.rise - 1) box(p, a, y - o.h - 2 - j, w, 1, k, 1); }
  if (o.chim !== undefined) { const a = x + o.chim, b = y - o.h - o.rise; box(p, a - 1, b - 3, 6, 9, k, 1); box(p, a, b - 2, 4, 8, W[n - 1]!, 1); box(p, s > 0 ? a + 2 : a, b - 2, 2, 8, W[n]!, 1); box(p, a - 2, b - 4, 8, 2, k, 1); }
  if (o.door !== undefined) { const a = x + o.door; box(p, a - 1, y - 14, 9, 14, k, 1); box(p, a, y - 13, 7, 13, R.red[0]!, 1); for (let j = 0; j < 13; j += 1) dot(p, a + 3, y - 13 + j, k, 1); dot(p, a + 5, y - 6, R.lamp[1]!, 1); }
  for (const a of o.win ?? []) { const X = x + a, Y = y - o.h + 4; box(p, X - 1, Y - 1, 7, 8, k, 1); box(p, X, Y, 5, 6, R.lamp[0]!, 1, 2); box(p, X, Y, 5, 2, R.lamp[1]!, 1, 2); box(p, X + 2, Y, 1, 6, R.rock[1]!, 1); box(p, X, Y + 3, 5, 1, R.rock[1]!, 1); l.lamps.push([X + 2, Y + 3, 16]); }
}
const post = (p: Pic, l: Lay, x: number, y: number, n = 16) => { box(p, x, y - n, 1, n, R.ink[0]!, 1); box(p, x - 1, y - n - 4, 3, 4, R.lamp[0]!, 1, 2); dot(p, x, y - n - 3, R.lamp[1]!, 1, 2); box(p, x - 2, y - n - 5, 5, 1, R.ink[0]!, 1); l.lamps.push([x, y - n - 2, 22]); };
const fence = (p: Pic, o: Isle, a: number, b: number, z = 1) => { for (let x = a; x <= b; x++) { const y = topOf(o, x) + 2; if ((x - a) % 6 === 0) box(p, x, y - 6, 1, 6, R.rock[1]!, z); else { dot(p, x, y - 5, R.rock[lit(x) > 0 ? 4 : 3]!, z); dot(p, x, y - 3, R.rock[2]!, z); } } };
function bakery(p: Pic, l: Lay, x: number, y: number) {   // lit from the left, where the sun is; x the left wall, y its foot
  const k = R.ink[0]!, H = R.rock, F = R.red, C = R.cloud, S = R.lamp, z = 1;
  box(p, x - 1, y - 21, 34, 22, k, z); for (let j = 0; j < 20; j++) for (let i = 0; i < 32; i++) dot(p, x + i, y - 20 + j, i < 3 ? H[5]! : i > 22 ? (j % 5 === 4 ? H[2]! : H[3]!) : j % 5 === 4 || (i + (j / 5 | 0) * 4) % 8 === 7 ? H[3]! : H[4]!, z);
  for (let j = 0; j < 16; j++) { const a = x - 5 + j * 1.05, w = 43 - j * 2.1; box(p, a - 1, y - 21 - j, w + 2, 1, k, z); for (let i = 0; i < w; i++) dot(p, a + i, y - 21 - j, (i + (j >> 2) * 3) % 6 === 0 || j % 4 === 0 ? F[0]! : i < w * 0.36 ? F[2]! : F[1]!, z); } box(p, x + 10, y - 38, 12, 1, k, z);
  box(p, x + 23, y - 43, 7, 13, k, z); box(p, x + 24, y - 42, 5, 11, H[3]!, z); box(p, x + 24, y - 42, 2, 11, H[4]!, z); box(p, x + 22, y - 44, 9, 2, k, z);
  box(p, x + 4, y - 14, 12, 10, k, z); box(p, x + 5, y - 13, 10, 8, S[0]!, z, 2); box(p, x + 6, y - 12, 8, 3, S[1]!, z, 2); box(p, x + 10, y - 13, 1, 8, H[1]!, z); for (const a of [6, 11]) box(p, x + a, y - 7, 3, 2, F[2]!, z);
  for (let i = 0; i < 16; i++) box(p, x + 2 + i, y - 17, 1, 3 + (i & 2 ? 0 : 1), i & 2 ? C[5]! : F[1]!, z); box(p, x + 2, y - 4, 16, 1, H[1]!, z);
  box(p, x + 20, y - 14, 8, 14, k, z); box(p, x + 21, y - 13, 6, 13, F[0]!, z); box(p, x + 22, y - 12, 4, 4, S[0]!, z, 2); dot(p, x + 26, y - 5, S[1]!, z);
  box(p, x + 11, y - 30, 8, 7, k, z); box(p, x + 12, y - 29, 6, 5, S[0]!, z, 2); box(p, x + 15, y - 29, 1, 5, H[1]!, z);
  box(p, x - 13, y - 17, 12, 8, k, z); box(p, x - 12, y - 16, 10, 6, H[2]!, z); box(p, x - 11, y - 14, 8, 3, C[4]!, z); box(p, x - 10, y - 15, 6, 1, C[5]!, z); for (const a of [9, 7, 5]) dot(p, x - a, y - 14, F[0]!, z); box(p, x - 7, y - 9, 1, 9, k, z);
  l.lamps.push([x + 10, y - 9, 30], [x + 24, y - 10, 18], [x + 15, y - 27, 16]);
}
function mill(p: Pic, l: Lay, x: number, y: number) { const H = R.rock, k = R.ink[0]!, z = 1; for (let j = 0; j < 34; j++) { const w = 9 + j * 0.24; box(p, x - w / 2 - 1, y - 34 + j, w + 2, 1, k, z); for (let i = 0; i < w; i++) dot(p, x - w / 2 + i, y - 34 + j, j % 6 === 5 && i > 1 ? H[2]! : i < w * 0.3 ? H[4]! : i < w * 0.65 ? H[4]! : H[3]!, z); }
  for (let j = 0; j < 9; j++) { const w = 15 - j * 1.6; box(p, x - w / 2 - 1, y - 35 - j, w + 2, 1, k, z); box(p, x - w / 2, y - 35 - j, w, 1, R.red[1]!, z); box(p, x + w * 0.1, y - 35 - j, w * 0.4, 1, R.red[0]!, z); }
  box(p, x - 2, y - 26, 4, 5, k, z); box(p, x - 1, y - 25, 2, 3, R.lamp[0]!, z, 2); box(p, x - 4, y - 14, 8, 14, k, z); box(p, x - 3, y - 13, 6, 13, R.red[0]!, z); l.lamps.push([x, y - 24, 12]); }
function oak(p: Pic, x: number, y: number, k: number) {   // the old tree: a trunk that forks, great boughs, a crown in five masses
  const H = R.rock, n = Math.round(74 * k), s = 1, r = rng(5);
  for (let j = 0; j < n * 0.62; j++) { const u = j / (n * 0.62), w = 15 - u * 7 + (u < 0.12 ? (0.12 - u) * 90 : 0), cx = x + Math.sin(u * 2.4) * 3; for (let i = 0; i < w; i++) { const e = i / w, v = (e < 0.12 ? 0 : 0.18 + (s > 0 ? e : 1 - e) * 0.62) + (noise(j / 9 + i * 0.9, 3) - 0.5) * 0.35; dot(p, cx - w / 2 + i, y - j, H[clamp(Math.floor(v * 5), 0, 4)]!, 1); } }
  const top = y - n * 0.55; for (const [ex, ey, t] of [[-40, 0.34, 4], [-22, 0.06, 4], [8, -0.06, 5], [34, 0.12, 4], [47, 0.42, 3]]) { const m = 24; for (let i = 0; i <= m; i++) { const u = i / m, X = x + 1 + ex! * u, Y = top + (y - n * (1 - ey!) - top) * u ** 0.7 - Math.sin(u * Math.PI) * 5; box(p, X, Y, Math.max(1, t! * (1 - u * 0.6)), Math.max(1, t! * (1 - u * 0.6)), H[u < 0.3 ? 1 : 2]!, 1); } }
  const crown = (cx: number, cy: number, w: number, hh: number, seed: number, dim: number) => { const q = rng(seed), b: Ball[] = []; for (let i = 0; i < 15; i++) { const a = q() * Math.PI * 2, d = Math.sqrt(q()); b.push({ x: cx + Math.cos(a) * d * w, y: cy + Math.sin(a) * d * hh, r: 6 + q() * 6, f: 0.85 }); } balls(p, b, { ramp: R.grass, lx: 0.62, ly: 0.42, z: 1, soft: 0.5, rough: 1.4, add: (a, c) => (h2(a, c, seed) - 0.5) * 0.34 + (a - cx) / w * 0.12 - dim }); };
  const Y = (v: number) => y - n * v; crown(x + 2, Y(0.98), 27, 9, 7, 0.16); crown(x - 24, Y(0.86), 17, 9, 11, 0.12); crown(x + 28, Y(0.82), 18, 9, 13, 0.02); crown(x - 41, Y(0.64), 14, 6, 17, 0.08); crown(x + 48, Y(0.57), 12, 5, 19, -0.04);
  for (let i = 0; i < 9; i++) { const a = x - 46 + r() * 98, b = Y(0.6 - 0.12 * r()), m = 4 + r() * 9; for (let j = 0; j < m; j++) dot(p, a + Math.sin(j * 0.5) * 0.7, b + j, R.grass[1]!, 1); }
  box(p, x + 2, y - 14, 5, 7, R.ink[0]!, 1); box(p, x + 3, y - 15, 3, 1, R.ink[0]!, 1);   // the owl's hole
  const nx = x + 6, ny = Math.round(Y(1.13)); for (let j = 0; j < 4; j++) for (let i = -7 + j; i <= 7 - j; i++) if (h2(i, j, 8) > 0.12) dot(p, nx + i, ny + j, H[(i + j * 2 & 3) + 1]!, 1);
  return { nest: [nx, ny] as [number, number], bough: [x - 34, Math.round(Y(0.7))] as [number, number] };
}

// ---- the near plane: everything one can stand on. Nothing is painted where the sky looks through.
export function paintNear(h: number): Pic {
  const p = pic(CW, h), l = lay(h), I = l.isle, H = R.rock, K = R.ink[0]!, at = l.at, r = rng(83); l.lamps = [];
  for (const o of Object.values(I)) isle(p, o);
  for (const s of Object.values(l.stones)) for (const [x, y] of s) isle(p, { id: 'stone', x, y: y + 1, w: 13, h: 15, seed: x, far: 0 });
  // the lonely one
  { const [x, y] = at.oak!; const o = oak(p, x, y + 2, l.k); at.nest = o.nest; at.bough = o.bough; }
  { const [x, y] = at.stone!; for (const [a, w, n] of [[-12, 6, 15], [-3, 5, 20], [6, 6, 12]]) { box(p, x + a! - 1, y - n! - 1, w! + 2, n! + 1, K, 1); for (let j = 0; j < n!; j++) for (let i = 0; i < w!; i++) dot(p, x + a! + i, y - n! + j, H[clamp(2 + (i > w! * 0.6 ? 2 : i > 1 ? 1 : 0) - (h2(i, j, 6) < 0.16 ? 1 : 0), 1, 4)]!, 1); } box(p, x - 13, y - 22, 17, 3, K, 1); box(p, x - 12, y - 22, 15, 2, H[3]!, 1); box(p, x - 12, y - 22, 15, 1, H[4]!, 1); }   // old stones, one laid over two
  { const [x, y] = at.bench!; box(p, x - 6, y - 5, 13, 1, H[4]!, 1); box(p, x - 6, y - 4, 13, 1, H[2]!, 1); box(p, x - 6, y - 9, 13, 2, H[3]!, 1); for (const a of [-5, 5]) box(p, x + a, y - 9, 1, 9, K, 1); }
  { const [x, y] = at.easel!; line(p, x - 4, y, x, y - 14, H[1]!, 1); line(p, x + 4, y, x, y - 14, H[1]!, 1); box(p, x - 5, y - 13, 10, 8, K, 1); box(p, x - 4, y - 12, 8, 6, R.sky[4]!, 1); box(p, x - 4, y - 8, 8, 2, R.cloud[1]!, 1); box(p, x + 1, y - 10, 2, 2, R.sun[1]!, 1); }
  { const [x, y] = at.camp!; for (let j = 0; j < 11; j++) { box(p, x - 9 + j * 0.8, y - j, 19 - j * 1.6, 1, K, 1); box(p, x - 8 + j * 0.8, y - j, Math.max(0, 17 - j * 1.6), 1, j % 4 === 3 ? R.cloud[4]! : R.red[1]!, 1); } box(p, x - 1, y - 6, 3, 7, R.lamp[0]!, 1, 2); l.lamps.push([x, y - 4, 18]); }
  // the rocks: hardly any trees, a cairn, an eyrie, the fold with its shed
  { const [x, y] = at.cairn!; for (const [a, b, w] of [[-4, 0, 9], [-3, 3, 7], [-2, 6, 5], [-1, 9, 3]]) { box(p, x + a!, y - b! - 3, w!, 3, K, 1); box(p, x + a! + 1, y - b! - 3, w! - 2, 2, H[4]!, 1); } }
  { const [x, y] = at.eyrie!; for (let j = 0; j < 16; j++) { const w = 9 - j * 0.35; for (let i = 0; i < w; i++) dot(p, x - w / 2 + i + Math.sin(j) * 0.5, y - j, H[clamp(1 + Math.floor(i / w * 4) - (h2(i, j, 7) < 0.2 ? 1 : 0), 0, 5)]!, 1); } for (let j = 0; j < 3; j++) for (let i = -8 + j; i <= 8 - j; i++) if (h2(i, j, 9) > 0.15) dot(p, x + i, y - 18 + j, H[(i + j & 1) + 1]!, 1); at.nest2 = [x, y - 18]; }
  for (const [id, a, s, e] of [['rock2', 266, 9, 3], ['rock4', 384, 12, 8], ['rock1', 214, 7, 21], ['fold', 458, 11, 5]] as [string, number, number, number][]) tree(p, a, topOf(I[id]!, a) + 2, s * l.k, e);
  { const [x, y] = at.shed!; house(p, l, x - 11, y, { w: 24, h: 15, roof: [R.grass[0]!, R.grass[1]!, R.grass[2]!], rise: 8, door: 3, win: [14] }); }
  // the harbour
  { const [x, y] = at.birch!; tree(p, x, y, 12, 9); } { const [x, y] = at.post!; house(p, l, x - 1, y + 1, { w: 20, h: 15, roof: [R.teal[0]!, R.teal[0]!, R.teal[1]!], rise: 8, door: 2, win: [12] }); box(p, x + 20, y - 27, 1, 17, K, 1); for (let i = 0; i < 9; i++) box(p, x + 21 + i, y - 27 + Math.abs(i - 4) * 0.2, 1, 5, i % 4 < 2 ? R.red[2]! : R.cloud[5]!, 1); }
  { const [x, y] = at.jetty!; box(p, x - 3, y, 37, 2, H[4]!, 1); box(p, x - 3, y + 2, 37, 1, H[1]!, 1); for (let i = 0; i < 37; i += 4) dot(p, x - 3 + i, y, H[2]!, 1); for (const a of [6, 18, 30]) box(p, x + a, y - 5, 1, 5, H[2]!, 1); line(p, x, y + 13, x + 14, y + 3, H[2]!, 1, 0, 2); line(p, x + 10, y + 12, x + 24, y + 3, H[1]!, 1, 0, 2); box(p, x + 31, y - 14, 1, 14, K, 1); box(p, x + 30, y - 18, 3, 4, R.lamp[0]!, 1, 2); l.lamps.push([x + 31, y - 16, 26]); for (const [a, b] of [[-2, 0], [3, 0], [0, 5]]) { box(p, x + a! + 1, y - 5 - b!, 5, 5, K, 1); box(p, x + a! + 1, y - 5 - b!, 4, 4, H[3]!, 1); box(p, x + a! + 1, y - 5 - b!, 4, 1, H[5]!, 1); } }
  { const [x, y] = at.hoist!; line(p, x, y, x - 1, y - 17, H[1]!, 1, 0, 2); line(p, x, y - 16, x - 14, y - 19, H[2]!, 1, 0, 1); line(p, x, y - 9, x - 9, y - 18, H[1]!, 1); box(p, x - 15, y - 20, 3, 3, K, 1); }
  tree(p, 553, topOf(I.small!, 553) + 2, 9, 6); { const [x, y] = at.stool!; box(p, x + 5, y - 1, 13, 1, H[4]!, 1); box(p, x + 5, y, 13, 1, H[1]!, 1); }
  // the bakery and the mill
  tree(p, I.low!.x + 5, topOf(I.low!, I.low!.x) + 1, 13, 3);
  for (const [a, s, e] of [[818, 19, 4], [846, 12, 8], [718, 8, 5], [762, 7, 15]] as [number, number, number][]) tree(p, a, topOf(I.main!, a) + 2, s, e);
  mill(p, l, ...at.mill!); bakery(p, l, ...at.bake!);
  { const [x, y] = at.stall!; box(p, x - 7, y - 7, 14, 1, H[4]!, 1); box(p, x - 7, y - 6, 14, 6, K, 1); box(p, x - 6, y - 5, 12, 4, H[2]!, 1); for (const a of [-7, 6]) box(p, x + a, y - 17, 1, 11, K, 1); for (let i = 0; i < 18; i++) box(p, x - 9 + i, y - 19, 1, 4 + (i % 4 < 2 ? 1 : 0), i % 4 < 2 ? R.cloud[5]! : R.red[1]!, 1); for (const a of [-5, -1, 3]) box(p, x + a, y - 9, 3, 2, R.lamp[0]!, 1); }
  box(p, MOUSEHOLE - 1, at.bake![1] - 3, 3, 3, K, 1);
  for (const [id, x] of BURROWS) { const y = topOf(I[id]!, x) + 2; [4, 8, 10, 11, 12].forEach((w, j) => box(p, x - w / 2, y - 5 + j, w, 1, H[j < 1 ? 4 : j < 3 ? 3 : 2]!, 1)); [3, 5, 5, 5].forEach((w, j) => box(p, x - w / 2 + 0.5, y - 4 + j, w, 1, K, 1)); }
  // the farm: two houses, a line for the washing, the well, the wheat, the barn
  { const [x, y] = at.house!; house(p, l, x - 12, y, { w: 25, h: 18, roof: R.red, rise: 12, door: 4, win: [15], chim: 17 }); } { const [x, y] = at.house2!; house(p, l, x - 10, y, { w: 21, h: 16, roof: R.teal, rise: 10, door: 11, win: [3], chim: 3 }); }
  { const [x, y] = at.line!; for (const a of [-11, 11]) box(p, x + a, topOf(I.field!, x + a) - 13, 1, 16, K, 1); at.line = [x, y - 14]; }
  { const [x, y] = at.well!; box(p, x - 5, y - 6, 11, 6, K, 1); for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) dot(p, x - 4 + i, y - 5 + j, H[(i + (j >> 1) * 2) % 4 === 0 ? 1 : i < 4 ? 4 : 3]!, 1); for (const a of [-5, 5]) box(p, x + a, y - 15, 1, 9, K, 1); for (let j = 0; j < 4; j++) box(p, x - 7 + j * 1.5, y - 15 - j, 15 - j * 3, 1, j ? R.red[1]! : R.red[0]!, 1); box(p, x - 4, y - 12, 9, 1, H[2]!, 1); }
  { const [x, y] = at.stack!; for (let j = 0; j < 13; j++) { const w = 13 * Math.sqrt(1 - (j / 14) ** 2) + 2; for (let i = 0; i < w; i++) dot(p, x - w / 2 + i, y - j, pick([R.grass[2]!, R.grass[3]!, R.grass[4]!, R.lamp[0]!], 0.75 - i / w * 0.6 + (h2(i, j, 4) - 0.5) * 0.4), 1); } }
  { const [x, y] = at.barn!; house(p, l, x - 17, y, { w: 34, h: 20, roof: [R.red[0]!, R.red[0]!, R.red[1]!], rise: 14, wall: [R.red[0]!, R.red[0]!, R.red[1]!, R.red[2]!] }); box(p, x - 7, y - 15, 15, 15, K, 1); box(p, x - 6, y - 14, 13, 14, H[0]!, 1); box(p, x - 6, y - 5, 13, 5, R.grass[2]!, 1); for (let i = 0; i < 13; i++) dot(p, x - 6 + i, y - 6 - (i * 5 % 3 ? 0 : 1), R.grass[3]!, 1); box(p, x - 3, y - 27, 7, 6, K, 1); box(p, x - 2, y - 26, 5, 5, R.lamp[0]!, 1, 2); l.lamps.push([x, y - 23, 16]); }
  // the high pasture: a dairy, a trough, and a ladder down to the farm
  { const [x, y] = at.dairy!; house(p, l, x - 9, y, { w: 19, h: 14, roof: [R.grass[0]!, R.grass[1]!, R.grass[2]!], rise: 9, door: 3, win: [12] }); } { const [x, y] = at.trough!; box(p, x - 6, y - 4, 13, 4, K, 1); box(p, x - 5, y - 4, 11, 1, R.fall[1]!, 1); box(p, x - 5, y - 3, 11, 2, H[3]!, 1); }
  { const [x, y] = at.ladder!; at.ladderfoot = [x, topOf(I.field!, x) + 1]; for (let j = y - 3; j < at.ladderfoot[1]; j++) { dot(p, x - 2, j, H[1]!, 1); dot(p, x + 3, j, H[1]!, 1); if ((j - y) % 4 === 0) box(p, x - 2, j, 6, 1, H[4]!, 1); } }
  tree(p, 1118, topOf(I.field!, 1118) + 2, 10, 14); tree(p, 1024, topOf(I.pasture!, 1024) + 2, 11, 24); tree(p, 1074, topOf(I.pasture!, 1074) + 2, 8, 44);
  // the orchard, the terrace with its house of glass, the hives by the pond, the light at the end
  for (let i = 0; i < 5; i++) { const [x, y] = at[`tree${i}`]!; tree(p, x, y, 14 + (i * 7 % 4), 31 + i * 3, 9); }
  { const [x, y] = at.press!; box(p, x - 6, y - 9, 12, 9, K, 1); for (let i = 0; i < 10; i++) box(p, x - 5 + i, y - 8, 1, 7, H[i % 3 ? 3 : 1]!, 1); box(p, x - 6, y - 15, 12, 2, H[2]!, 1); box(p, x, y - 19, 1, 11, H[4]!, 1); for (const a of [-6, 5]) box(p, x + a, y - 15, 1, 8, K, 1); }
  { const [x, y] = at.glass!; box(p, x - 13, y - 14, 27, 15, K, 1); for (let j = 0; j < 8; j++) box(p, x - 13 + j * 1.6, y - 15 - j, 27 - j * 3.2, 1, K, 1); for (let j = 0; j < 20; j++) for (let i = 0; i < 25; i++) { const Y = y - 20 + j, e = Math.max(0, 7 - j) * 1.6; if (i < e || i >= 25 - e || (i % 6 === 5) || j === 6 || j === 13) continue; const leaf = noise(i / 2.6 + j * 0.3, 8) * 16 < j - 4; dot(p, x - 12 + i, Y, leaf ? pick(R.grass, 0.35 + h2(i, j, 5) * 0.5) : i < 9 ? R.lamp[0]! : R.lamp[1]!, 1, 2); } box(p, x + 5, y - 12, 7, 13, K, 1); box(p, x + 6, y - 11, 5, 12, R.teal[1]!, 1); l.lamps.push([x, y - 10, 34]); }
  for (let i = 0; i < 30; i++) { const x = 1370 + i, y = topOf(I.terrace!, x) + 2, n = i % 10; if (n < 8) { box(p, x, y - 2, 1, 3, H[1]!, 1); dot(p, x, y - 3 - (n % 2), R.grass[i % 3 + 2]!, 1); if (n % 3 === 1) dot(p, x, y - 5, i < 10 ? R.red[2]! : i < 20 ? R.bloom[1]! : R.lamp[0]!, 1); } }
  for (let i = 0; i < 5; i++) { const x = 1430 + i * 9, y = topOf(I.hives!, x) + 2; for (let j = 0; j < 9; j++) { const w = [9, 9, 8, 8, 7, 6, 5, 4, 2][j]!; box(p, x - w / 2 - 1, y - 2 - j, w + 2, 1, K, 1); for (let a = 0; a < w; a++) dot(p, x - w / 2 + a, y - 2 - j, j % 2 ? R.grass[3]! : a < w / 2 ? R.lamp[0]! : R.grass[4]!, 1); } box(p, x - 1, y - 4, 2, 2, K, 1); box(p, x - 4, y - 1, 1, 2, K, 1); box(p, x + 3, y - 1, 1, 2, K, 1); }
  { const [x, y] = at.pond!, w = 13; for (let i = -w; i <= w; i++) { const X = x + i, d = Math.round(5 * Math.sqrt(1 - (i / (w + 1)) ** 2)); for (let j = 0; j <= d; j++) dot(p, X, y + j, j < 1 ? R.fall[2]! : R.fall[(i + j * 3 & 7) < 3 ? 1 : 0]!, 1, 4); } }
  { const [x, y] = at.cottage!; house(p, l, x - 11, y, { w: 26, h: 17, roof: [R.lamp[0]!, R.grass[3]!, R.grass[4]!].reverse(), rise: 12, door: 16, win: [4], chim: 5 }); }
  { const [x, y] = at.lamp!; for (let j = 0; j < 34; j++) { const w = 7 + j * 0.13; box(p, x - w / 2 - 1, y - 34 + j, w + 2, 1, K, 1); for (let i = 0; i < w; i++) dot(p, x - w / 2 + i, y - 34 + j, (j / 7 | 0) % 2 ? R.red[i < w / 2 ? 2 : 1]! : i < w / 2 ? H[5]! : H[4]!, 1); } box(p, x - 6, y - 35, 13, 1, K, 1); box(p, x - 3, y - 41, 7, 6, R.lamp[1]!, 1, 2); box(p, x - 4, y - 42, 9, 1, K, 1); for (let j = 0; j < 4; j++) box(p, x - 3 + j, y - 43 - j, 7 - j * 2, 1, R.red[0]!, 1); box(p, x - 3, y - 13, 7, 13, K, 1); box(p, x - 2, y - 12, 5, 12, R.red[0]!, 1); l.lamps.push([x, y - 38, 44]); at.beam = [x, y - 38]; }
  tree(p, 1398, topOf(I.terrace!, 1398) + 2, 10, 54); tree(p, 1530, topOf(I.hives!, 1530) + 2, 15, 64); tree(p, 1424, topOf(I.hives!, 1424) + 2, 8, 74); tree(p, 1590, topOf(I.light!, 1590) + 2, 6, 84);
  for (const b of l.bridge) { for (const d of [0, 6]) for (let x = b.a; x <= b.b; x++) dot(p, x, onBridge(b, x) - d + (d ? 0 : 1), H[d ? 1 : 2]!, 1); for (let x = b.a; x <= b.b; x++) { const y = onBridge(b, x); dot(p, x, y, H[x % 3 ? 4 : 1]!, 1); if ((x - b.a) % 6 === 0) line(p, x, y - 6, x, y, H[1]!, 1); } }
  for (const [id, x] of [['lone', 128], ['fold', 402], ['main', 806], ['field', 1006], ['orchard', 1180], ['hives', 1520], ['terrace', 1322], ['main', 730]] as [string, number][]) post(p, l, x, topOf(I[id]!, x) + 2);
  return p;
}
// The island that comes by once in a while: a house, a tree, a flag, and somebody who waves (drawn by the moment).
export const DRIFT: [number, number] = [120, 110];
export function paintDrift(h: number): Pic {
  const p = pic(DRIFT[0], DRIFT[1]), o: Isle = { id: 'drift', x: 60, y: 48, w: 108, h: 74, seed: 131, far: 0 }, l = { ...lay(h), lamps: [] as [number, number, number][] }, T = (x: number) => topOf(o, x) + 2;
  isle(p, o); house(p, l, 30, T(40), { w: 23, h: 15, roof: [R.bloom[2]!, R.bloom[0]!, R.bloom[1]!], rise: 11, door: 3, win: [14], chim: 15 }); tree(p, 84, T(84), 17, 141, 7); tree(p, 18, T(18), 9, 142); fence(p, o, 60, 78);
  box(p, 97, T(97) - 24, 1, 24, R.ink[0]!, 1); for (let i = 0; i < 9; i++) box(p, 98 + i, T(97) - 24 + (i >> 2), 1, 6, i % 4 < 2 ? R.lamp[0]! : R.teal[1]!, 1); return p;
}
// What stands nearer than those who live there: tufts and flowers at their feet, the front rows of the wheat, a fence.
export function paintFront(h: number): Pic {
  const p = pic(CW, h), l = lay(h);
  for (const o of Object.values(l.isle)) for (let x = Math.ceil(o.x - o.w / 2) + 2; x < o.x + o.w / 2 - 2; x++) { const y = topOf(o, x) + 3, q = h2(x, 3, o.seed); if (q < 0.3) box(p, x, y - 1 - (q * 30 % 3 | 0), 1, 3, R.grass[1 + (q * 97 % 3 | 0)]!, 1); if (h2(x, 4, o.seed) < 0.035) dot(p, x, y - 3, [R.bloom[0]!, R.bloom[1]!, R.lamp[1]!, R.bloom[2]!][x & 3]!, 1); }
  fence(p, l.isle.fold!, 429, 457); fence(p, l.isle.pasture!, 1014, 1022); fence(p, l.isle.field!, 1112, 1122);
  return p;
}
// The wheat waves, so it is not painted but drawn: one stalk a cell, from a to b.
export const WHEAT: [number, number] = [1008, 1066];

// ---- the planes behind. The sky goes with the screen's width; the far islands and towers of cloud slide at a third of the speed.
export const skyW = (sw: number) => Math.ceil(sw + (CW - sw) * SKY) + 2, farW = (sw: number) => Math.ceil(sw + (CW - sw) * FAR) + 2;
export const sunAt = (h: number): [number, number, number] => [312, Math.round(h * 0.7), Math.round(Math.min(h, 330) * 0.105)];
export function paintSky(sw: number, h: number): Pic {
  const w = skyW(sw), p = pic(w, h), r = rng(83), [sx, sy, sr] = sunAt(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const near = Math.exp(-((x - sx) ** 2 / 205 ** 2 + (y - sy) ** 2 / (h * 0.5) ** 2)); dot(p, x, y, pick(R.sky, (y / h) ** 0.9 * 0.62 + near * 0.46 + (fbm(x / 90, y / 11, 4) - 0.5) * 0.1, x, y, 0.8), 0); }
  for (let i = 0; i < 34; i++) { const y = h * (0.06 + 0.5 * r()), x0 = r() * w, n = 34 + r() * 100, c = R.sky[clamp(2 + Math.round(y / h * 8), 2, 6)]!; for (let a = 0; a < n; a++) { const e = Math.sin(a / n * Math.PI) * 2.2 * noise((x0 + a) / 11, i); for (let j = 0; j < e; j++) if (bay(x0 + a | 0, y + j | 0) < 0.3) dot(p, x0 + a, y + j, c, 0); } }   // high thin streaks, lit from under
  for (let y = -sr; y <= sr; y++) for (let x = -sr; x <= sr; x++) { const d = Math.hypot(x, y); if (d < sr && !(y > 0 && Math.round(y) % 6 === 5)) dot(p, sx + x, sy + y, d < sr - 3 ? R.sun[1]! : R.sun[0]!, 0); }
  return p;
}
export function paintFar(sw: number, h: number): Pic {
  const w = farW(sw), p = pic(w, h), A = R.cloud, X = (x: number) => Math.round(138 + x), foot = h * 0.86, soft = [A[1]!, A[2]!, A[2]!, A[3]!, A[4]!], far = [A[2]!, A[3]!, A[4]!, A[5]!, R.sun[0]!], sun = X(270);   // X: a place in the chosen painting, 0 to 480
  bank(p, sun, X(-70), foot, 150, h * 0.42, 25, soft, 22); bank(p, sun, X(18), foot, 112, h * 0.46, 5, [A[1]!, A[2]!, A[3]!, A[3]!, A[4]!], 21, 0.05); bank(p, sun, X(466), foot, 125, h * 0.68, 7, soft, 26); bank(p, sun, X(620), foot, 150, h * 0.34, 15, [A[1]!, A[2]!, A[3]!, A[3]!, A[4]!], 19, 0.06); bank(p, sun, X(790), foot, 120, h * 0.48, 35, [A[1]!, A[2]!, A[3]!, A[3]!, A[4]!], 21, 0.06);
  bank(p, sun, X(173), foot, 125, h * 0.2, 9, far, 14); bank(p, sun, X(360), foot, 125, h * 0.27, 12, far, 15); bank(p, sun, X(115), foot, 77, h * 0.34, 14, far, 16, -0.12); bank(p, sun, X(560), foot, 90, h * 0.22, 16, far, 14); bank(p, sun, X(700), foot, 110, h * 0.25, 18, far, 15, -0.05);
  for (const [x, y, s] of [[226, 0.36, 26], [278, 0.34, 15], [204, 0.47, 13], [319, 0.16, 20], [30, 0.2, 24], [-60, 0.38, 17], [90, 0.56, 11], [420, 0.24, 14], [540, 0.4, 28], [600, 0.2, 18], [505, 0.56, 12], [690, 0.34, 22], [742, 0.5, 13], [820, 0.24, 26]] as [number, number, number][]) { const o: Isle = { id: '', x: X(x), y: Math.round(h * y), w: s * 1.7, h: s, seed: s, far: 2 }; isle(p, o); if (s > 13) for (let j = 0; j < 3; j++) box(p, o.x - 2 + j * 0.7, topOf(o, o.x) - 3 - j, 5 - j * 1.4, 1, A[1]!, 1); if (s > 17) { box(p, o.x - 1, topOf(o, o.x) - 2, 1, 1, R.lamp[0]!, 1, 2); } }
  return p;
}
// The cloud sea, in three layers that drift by themselves; each is a strip that closes on itself.
export const BANDS = [{ y: 0.74, v: 1.1, slide: 0.55 }, { y: 0.835, v: 2.4, slide: 1.05 }, { y: 0.905, v: 4.6, slide: 1.3 }], STRIP = 960;
export function paintBand(n: number, h: number): Pic {
  const A = R.cloud, [hh, seed, puff, ramp, amp] = [[h * 0.28, 3, 13, [A[2]!, A[3]!, A[4]!, A[5]!, R.sun[0]!], 0.3], [h * 0.24, 8, 17, [A[1]!, A[2]!, A[3]!, A[4]!], 0.45], [h * 0.2, 21, 22, [R.ink[0]!, A[0]!, A[1]!, A[2]!, A[3]!], 0.5]][n] as [number, number, number, Ramp, number], H = Math.round(hh), W = STRIP, q = pic(W, H), rr = rng(seed), l: Ball[] = [], m = Math.round(W / puff * 1.8);
  for (let i = 0; i < m; i++) { const x = i / m * W + rr() * puff, y = puff * 1.25 + noise(x / (puff * 4), seed) * H * amp + rr() * H * 0.12, rad = puff * (0.6 + rr() * 0.6); for (const o of [0, -W, W]) if (x + o > -40 && x + o < W + 40) l.push({ x: x + o, y, r: rad, f: 0.8 }); }
  for (let a = 0; a < W; a += 60) balls2(q, l.filter((b) => b.x + b.r > a && b.x - b.r < a + 60), a, a + 60, H, ramp, seed);
  for (let x = 0; x < W; x++) { let y = 0; while (y < H && !q.i[y * W + x]) y++; for (y += Math.round(puff * 0.5); y < H; y++) if (!q.i[y * W + x]) dot(q, x, y, ramp[0]!, 1); }
  return q;
}
function balls2(q: Pic, l: Ball[], a: number, b: number, H: number, ramp: Ramp, seed: number) {   // the same light as balls, a slice at a time: a strip has hundreds of them
  for (let y = 0; y < H; y++) for (let x = a; x < b; x++) { let top = 0, nx = 0, ny = 0; for (const o of l) { const u = (x - o.x) / o.r, v = (y - o.y) / (o.r * 0.8), e = 1 - u * u - v * v; if (e <= 0) continue; const d = Math.sqrt(e) * o.r; if (d > top) { top = d; nx = u; ny = v; } } if (top > 0) dot(q, x, y, pick(ramp, 0.5 + 0.5 * (nx * 0.1 - ny * 0.62) + 0.06 + (n2(x / 8, y / 5, seed) - 0.5) * 0.18 - (y / H) * 0.42, x, y, 0.35), 1); }
}
