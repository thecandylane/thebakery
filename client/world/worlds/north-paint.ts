// The picture of the frozen north, 1600 cells wide: the fjord with its glacier, the floes and the bird rock, the painting (from cell OX, 480 wide), the village, the frozen bay, the edge of the woods.
// Every plane is painted once for a height of screen. Then it is put together for the place where one stands, with the aurora in the sky and its light on the snow and the ice below it.
import { G, WW, clamp, h2, noise, rng } from '../core.ts';
import { bay, between, box, crystal, dot, fbm, inks, line, n2, palette, pic, pick, rope, steps, type Pic } from './brush.ts';

const NIGHT = {
  sky: ['#0A0A22', '#110F31', '#1A1744', '#262058', '#352B6B'],
  green: ['#15414F', '#1C6A60', '#2EA073', '#62D98A', '#B4F2AC'],
  violet: ['#3B2A77', '#663AA0', '#9C52C4', '#DB8CDC'],
  snow: ['#191B49', '#282E6A', '#3E488B', '#5C6AAE', '#8496CC', '#AEBEE2'],
  lit: ['#38707F', '#63A89F', '#A0DDBE'],
  water: ['#080920', '#0B1130', '#0E1E42', '#113350', '#164D5F', '#1F6C70'],
  ice: ['#2F9088', '#5CC4A4'],
  warm: ['#7A3420', '#D5672B', '#FFB144', '#FFE093'],
  wood: ['#241430', '#452838', '#6A4040'],
  ink: ['#05050F'],
};
const P = palette(NIGHT);
export const R = P.r;
// Noon in the polar night: the sun stays under the edge of the world, and the edge glows rose.
const NOON = palette({ ...NIGHT,
  sky: ['#1C2050', '#2E2C6A', '#51407F', '#8A5488', '#C97C86'], snow: ['#2B2C62', '#414488', '#5F62A8', '#8382C2', '#AFA4D6', '#DCC4DC'],
  water: ['#0C1230', '#112044', '#163258', '#1C4A68', '#266678', '#3A8686'], lit: ['#4C7F92', '#7DB4B0', '#B8E0C8'] });
export const hex = (hour: number) => between([[0, P.hex], [9, P.hex], [11.5, NOON.hex], [12.5, NOON.hex], [15, P.hex], [24, P.hex]], hour);
export const noonAt = (hour: number) => clamp(Math.min(hour - 9, 15 - hour) / 2.5, 0, 1);   // how much of the rose of noon there is

// ---- where everything lies, in cells of the world. x - OX is a column of the painting.
export const OX = 392, PW = 480, WIDE = Math.ceil(WW / G);
export const lineOf = (h: number) => Math.round(h * 0.53), foot = (h: number) => lineOf(h) - Math.round(h * 0.075);   // the edge of the ice, where the cut is; the far end of the plain
export const GLACIER = 112, SHORE = 1392;                                   // the face of the glacier; where the bay ends and earth begins
export const LEAD: [number, number][] = [[GLACIER, 338], [OX + PW * 0.215, OX + PW * 0.375]];                                       // open water
export const HOLES = [OX + 262, OX + 330, 1056, 1172, 1214, 1318, 1352], HOLE = 5;                                                  // holes in the ice, and half how wide they are
export const STACK = { x: 268, w: 31, ledges: [[0.17, -11, 3], [0.3, -4, 15], [0.41, -20, -5], [0.52, 1, 21], [0.62, -25, -8], [0.73, 5, 26], [0.84, -28, 2]] as [number, number, number][] };   // the bird rock: how high each ledge lies (0 its top, 1 the water), and from where to where it runs
export const stackTop = (h: number) => Math.round(h * 0.25), ledgeY = (h: number, k: number) => Math.round(stackTop(h) + (lineOf(h) - stackTop(h)) * STACK.ledges[k]![0]);
export const FLOES = [{ x: 142, w: 17, d: 7 }, { x: 186, w: 26, d: 10 }, { x: 226, w: 12, d: 6 }, { x: 312, w: 15, d: 7 }];           // middle, half how wide, how thick
export const CAVE = { x: 1546, dy: 84, rx: 30, ry: 15 }, DEN = { x: 1488, dy: 40, rx: 22, ry: 12 }, FOX = { x: 1558, dy: 28, rx: 15, ry: 8 }, NEST = { x: 1434, dy: 17, rx: 10, ry: 5 }, RUN = 6;   // in the earth: where the brown bear sleeps, the foxes' home, the lemmings' nest, and how deep under the snow their long run lies
export const HUT = OX + Math.round(PW * 0.76), SHIP = Math.round(LEAD[1]![0] + 12);
const MARK = { snow: 1, ice: 2, sea: 3 };
const lead = (x: number) => { const u = x - OX; for (const [a, b] of LEAD) if (x > a + noise(u / 3, 4) * 3 && x < b - noise(u / 3, 6) * 3) return true; return HOLES.some((k) => Math.abs(x - k) < HOLE); };
const unders = new Map<number, Float32Array>();
export function under(h: number): Float32Array {   // how deep the ice goes at each column of the world, in cells
  const old = unders.get(h); if (old) return old;
  const d = new Float32Array(WIDE), keel = (u: number, at: number, wide: number, deep: number) => { const q = Math.abs(u / PW - at) / wide; return q < 1 ? (1 - q) ** 0.75 * deep * h * (0.82 + 0.36 * noise(u / 13, 9)) : 0; };
  for (let x = 0; x < WIDE; x++) {
    const u = x - OX; if (lead(x) || x >= SHORE) continue;
    if (x < GLACIER + 4) { d[x] = h * (0.3 - 0.11 * (x / GLACIER) ** 2) * (0.9 + 0.2 * noise(x / 11, 14)); continue; }
    const thin = x > 1150 ? clamp((x - 1150) / 30, 0, 1) : 0, edge = u < 0 || u > PW ? 1 : 1;
    d[x] = (9 + noise(u / 19, 12) * 9 + noise(u / 4, 13) * 3) * (1 - thin * 0.3) * edge + 0;
    d[x] = Math.max(6, d[x]!) + Math.max(keel(u, 0.86, 0.17, 0.27), keel(u, 0.98, 0.1, 0.17), keel(u, 0.02, 0.15, 0.25), keel(u, 0.6, 0.05, 0.05), keel(u, 1.2, 0.07, 0.15), keel(u, 1.3, 0.05, 0.08), keel(u, 1.44, 0.07, 0.11), keel(u, 1.83, 0.05, 0.05));
  }
  if (unders.size > 3) unders.clear(); unders.set(h, d); return d;
}
export function bed(h: number, x: number): number {   // the row where the bottom of the sea begins; it climbs to the shore on the right
  const up = clamp((x - 1290) / (SHORE + 8 - 1290), 0, 1), low = h - 5 - noise(x / 23, 17) * 7 - noise(x / 6, 18) * 2;
  return Math.round(low + (lineOf(h) + 5 - low) * up * up * (3 - 2 * up));
}

// ---- mountains
interface Peak { x: number; y: number; w: number }
function range(p: Pic, off: number, peaks: Peak[], base: number, seed: number, lo: number, hi: number, mist: number) {   // jagged ice: each peak falls in ribs that take turns in light and shadow. off: the column of the picture where the painting begins
  for (const k of [...peaks].sort((a, b) => a.y - b.y)) for (let x = Math.max(-off, Math.floor(k.x - k.w * 1.5)); x < Math.min(p.w - off, k.x + k.w * 1.5); x++) {
    const d = Math.abs(x - k.x) / k.w, top = k.y + (base - k.y) * d ** 0.86 + (n2(x / 5, k.x, seed) - 0.5) * 8 * Math.min(1, d * 4) + (h2(x, 1, seed) - 0.5) * 1.6;
    for (let y = Math.max(0, Math.round(top)); y < base; y++) {
      const dy = y - k.y + 2, dx = x - k.x + (n2(y / 7, k.x, seed + 2) - 0.5) * Math.min(16, 3 + dy * 0.4), rib = Math.floor((dx / dy) * 3.6 + 40.4 + (n2(x / 8, y / 8, seed + 3) - 0.5) * 1.1), left = rib < 40;
      const [face, edge] = crystal((x + y * 0.5) / 8, y / 12, seed + 4), v = (left ? 0.62 : 0.22) + (rib & 1 ? 0.14 : -0.1) + (face - 0.5) * 0.34 + (y - top < 1.5 ? 0.2 : 0) + (edge < 0.05 && left ? 0.12 : 0), down = (y - k.y) / (base - k.y);
      dot(p, x + off, y, pick(R.snow, lo + (hi - lo) * clamp(v, 0, 1) * (1 - down * mist) + down * mist * 0.2, x, y, 0.3), 1, left ? MARK.snow : 0);
    }
  }
}
const FAR = 0.2, MID = 0.45;   // how much of the way the ranges behind go along
const rangeOf = (z: number, most: number) => ({ off: Math.round(OX * z), wide: Math.ceil(WIDE * z) + most });
const FARS = [[-0.18, 0.31], [-0.05, 0.35], [0.1, 0.27], [0.2, 0.33], [0.31, 0.3], [0.4, 0.37], [0.49, 0.385], [0.58, 0.365], [0.67, 0.31], [0.76, 0.34], [0.87, 0.28], [0.97, 0.33], [1.08, 0.29], [1.19, 0.35], [1.3, 0.32], [1.4, 0.37], [1.52, 0.34], [1.63, 0.3], [1.75, 0.35], [1.87, 0.31], [2, 0.36], [2.12, 0.33], [2.25, 0.3]];
const MIDS = [[-0.36, 0.17], [-0.27, 0.27], [-0.17, 0.21], [-0.09, 0.31], [-0.02, 0.2], [0.07, 0.3], [0.16, 0.37], [0.25, 0.42], [0.7, 0.41], [0.79, 0.36], [0.9, 0.22], [0.985, 0.16], [1.08, 0.27], [1.17, 0.36], [1.27, 0.41], [1.5, 0.42], [1.6, 0.38], [1.72, 0.41], [1.95, 0.42], [2.1, 0.39], [2.3, 0.42], [2.5, 0.4]];

// ---- what stands on the ice. Doors are ten cells high: that is how tall people are.
function hut(p: Pic, x: number, y: number) {   // the bakery; x the left wall, y the snow it stands on
  const z = 6, S = R.snow, W = R.warm, B = R.wood, k = R.ink[0]!;
  box(p, x, y - 15, 34, 15, k, z); for (let j = 0; j < 14; j++) box(p, x + 1, y - 15 + j, 32, 1, j % 3 === 2 ? B[0]! : B[j % 3 ? 1 : 2]!, z);   // logs
  for (const a of [0, 32]) for (let j = 0; j < 14; j += 3) { box(p, x + a - 1, y - 15 + j, 4, 2, B[2]!, z); dot(p, x + a, y - 14 + j, B[0]!, z); }
  for (let j = 0; j < 16; j++) box(p, x - 6 + j * 1.15, y - 15 - j, 46 - j * 2.3, 1, k, z);
  for (let j = 0; j < 15; j++) { const a = x - 5 + j * 1.15, w = 44 - j * 2.3; box(p, a, y - 15 - j, w, 1, S[j > 12 ? 5 : 4]!, z, MARK.snow); box(p, a + w * 0.55, y - 15 - j, w * 0.45, 1, S[j < 2 ? 2 : 3]!, z, MARK.snow); if (j < 2) box(p, a, y - 15 - j, w, 1, S[j ? 3 : 1]!, z); }
  for (let i = 0; i < 42; i += 1 + Math.floor(h2(i, 3, 8) * 5)) box(p, x - 4 + i, y - 14, 1, 1 + Math.floor(h2(i, 4, 8) * 4), S[4]!, z);   // icicles
  box(p, x + 24, y - 35, 7, 13, k, z); box(p, x + 25, y - 34, 5, 12, B[1]!, z); for (let j = 0; j < 11; j += 3) box(p, x + 25 + (j % 2), y - 33 + j, 3, 1, B[2]!, z); box(p, x + 23, y - 36, 9, 2, S[5]!, z, MARK.snow);
  box(p, x + 5, y - 12, 13, 9, k, z); box(p, x + 6, y - 11, 11, 7, W[2]!, z); box(p, x + 7, y - 10, 9, 3, W[3]!, z); box(p, x + 11, y - 11, 1, 7, B[1]!, z);   // the window, bread in it
  for (const a of [6, 13]) { box(p, x + a, y - 6, 4, 2, W[1]!, z); box(p, x + a + 1, y - 7, 2, 1, W[1]!, z); } box(p, x + 4, y - 3, 15, 1, S[5]!, z);
  box(p, x + 22, y - 11, 8, 11, k, z); box(p, x + 23, y - 10, 6, 10, W[0]!, z); box(p, x + 24, y - 9, 4, 3, W[2]!, z); dot(p, x + 27, y - 4, W[3]!, z);
  box(p, x + 36, y - 21, 1, 6, k, z); box(p, x + 32, y - 21, 13, 1, k, z); box(p, x + 36, y - 20, 9, 7, B[2]!, z); box(p, x + 37, y - 18, 7, 3, W[2]!, z); box(p, x + 38, y - 19, 5, 1, W[3]!, z); for (const a of [38, 40, 42]) dot(p, x + a, y - 18, W[1]!, z);   // the loaf on its board
  spill(p, x + 9, y, 17);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) { box(p, x - 13 + i * 3 + j, y - 3 - j * 3, 3, 3, k, z); box(p, x - 13 + i * 3 + j, y - 3 - j * 3, 2, 2, B[2]!, z); } box(p, x - 12, y - 10, 8, 1, S[4]!, z);
}
function spill(p: Pic, x: number, y: number, r: number, z = 6) { const W = R.warm; for (let j = 0; j < 9; j++) for (let i = -r - 2 - j; i < r + 2 + j; i++) { const d = 1 - Math.hypot(i / (r + j), j / 9); if (d * 1.5 + bay(i + x, j) > 0.55) dot(p, x + i, y + j, d > 0.72 ? W[2]! : d > 0.42 ? W[1]! : W[0]!, z); } }   // the light of a window on the snow
function ship(p: Pic, x: number, y: number) {   // an icebreaker in the open water; y is the water line
  const z = 6, k = R.ink[0]!, B = R.wood, W = R.warm, S = R.snow;
  for (let j = -10; j < 9; j++) { const l = j < 0 ? Math.round((j + 10) * 0.2) : 2 + j, r = j < 0 ? 58 + Math.round(-j * 0.7) : 58 - Math.round(j * 2.4); box(p, x + l - 1, y + j, r - l + 2, 1, k, z); box(p, x + l, y + j, r - l, 1, j < -8 ? S[4]! : j < -1 ? W[j < -6 ? 1 : 0]! : j < 1 ? S[3]! : B[0]!, z); }
  box(p, x + 5, y - 20, 25, 10, k, z); box(p, x + 6, y - 19, 23, 9, S[3]!, z); box(p, x + 6, y - 19, 23, 1, S[5]!, z, 1); box(p, x + 12, y - 28, 16, 9, k, z); box(p, x + 13, y - 27, 14, 7, S[3]!, z); box(p, x + 11, y - 29, 18, 2, S[5]!, z, 1);
  for (let i = 0; i < 6; i++) box(p, x + 8 + i * 3 + (i > 2 ? 1 : 0), y - 16, 2, 3, W[i === 2 ? 1 : 2]!, z); box(p, x + 15, y - 25, 11, 3, W[2]!, z); box(p, x + 15, y - 25, 11, 1, W[3]!, z); for (const a of [18, 22]) box(p, x + a, y - 25, 1, 3, k, z);
  box(p, x + 6, y - 27, 5, 8, k, z); box(p, x + 7, y - 26, 3, 7, W[1]!, z); box(p, x + 7, y - 26, 3, 2, k, z); line(p, x + 20, y - 29, x + 20, y - 42, k, z); line(p, x + 17, y - 37, x + 23, y - 37, k, z); dot(p, x + 20, y - 43, W[3]!, z);
  line(p, x + 44, y - 10, x + 44, y - 24, k, z); line(p, x + 44, y - 23, x + 56, y - 16, k, z); line(p, x + 20, y - 40, x + 44, y - 24, R.snow[1]!, z); for (const a of [34, 38]) { box(p, x + a, y - 13, 5, 3, k, z); box(p, x + a, y - 13, 4, 2, B[2]!, z); }
}
interface Cabin { w: number; wall: [number, number, number]; tall?: number; roof?: number; doors: number[]; panes: number[]; pipe?: number; trim?: number }   // walls: dark, plain, lit; roof: how high; doors, panes, pipe: cells from the left wall
function cabin(p: Pic, x: number, y: number, o: Cabin) {
  const z = 6, S = R.snow, W = R.warm, k = R.ink[0]!, H = o.tall ?? 14, top = o.roof ?? 11, n = o.w, run = (n + 10) / 2 / top * 0.86;
  if (o.pipe !== undefined) { box(p, x + o.pipe - 1, y - H - top - 5, 6, top, k, z); box(p, x + o.pipe, y - H - top - 4, 4, top, R.wood[1]!, z); box(p, x + o.pipe + 1, y - H - top - 3, 2, top, R.wood[2]!, z); box(p, x + o.pipe - 1, y - H - top - 6, 6, 2, S[5]!, z, MARK.snow); }
  box(p, x, y - H, n, H, k, z); for (let j = 0; j < H - 1; j++) box(p, x + 1, y - H + j, n - 2, 1, o.wall[j % 4 === 3 ? 0 : 1]!, z); for (let i = 3; i < n - 2; i += 1 + Math.floor(h2(i, x, 5) * 7)) box(p, x + i, y - H + 1 + (i % 3) * 4, 3, 1, o.wall[2]!, z);
  if (o.trim) { box(p, x, y - H, 2, H - 1, o.trim, z); box(p, x + n - 2, y - H, 2, H - 1, o.trim, z); }
  for (let j = 0; j <= top; j++) { const a = x - 5 + j * run, w = n + 10 - j * run * 2; box(p, a - 1, y - H - j, w + 2, 1, k, z); if (j < top) { box(p, a, y - H - j, w, 1, S[j > top - 3 ? 5 : 4]!, z, MARK.snow); box(p, a + w * 0.55, y - H - j, w * 0.45, 1, S[j < 2 ? 2 : 3]!, z, MARK.snow); if (!j) box(p, a, y - H, w, 1, S[1]!, z); } }
  for (let i = 0; i < n + 6; i += 1 + Math.floor(h2(i, x, 8) * 5)) box(p, x - 3 + i, y - H + 1, 1, 1 + Math.floor(h2(i, x + 1, 8) * 3), S[4]!, z);
  for (const a of o.panes) { box(p, x + a - 1, y - 11, 8, 7, o.trim ?? k, z); box(p, x + a, y - 10, 6, 5, W[2]!, z); box(p, x + a, y - 10, 6, 2, W[3]!, z); box(p, x + a + 3, y - 10, 1, 5, R.wood[1]!, z); box(p, x + a - 1, y - 4, 8, 1, S[5]!, z); spill(p, x + a + 3, y, 7); }
  for (const a of o.doors) { box(p, x + a, y - 11, 8, 11, k, z); box(p, x + a + 1, y - 10, 6, 10, R.wood[1]!, z); box(p, x + a + 2, y - 9, 4, 3, W[1]!, z); dot(p, x + a + 5, y - 4, W[3]!, z); }
  for (let i = -4; i < n + 4; i++) if (noise((i + x) / 5, 31) > 0.4 && !o.doors.some((a) => i > a - 1 && i < a + 8)) box(p, x + i, y - 1, 1, 2, S[4]!, z, MARK.snow);   // snow blown against it
}
function pine(p: Pic, x: number, y: number, n: number, z = 5) { for (let j = 0; j < n; j++) { const hw = Math.floor((j % 5) * 0.8 + j * 0.22); box(p, x - hw, y - n + j, hw * 2 + 1, 1, R.wood[0]!, z); if (j % 5 < 2) box(p, x - hw, y - n + j, hw + 1, 1, R.snow[4]!, z, MARK.snow); } box(p, x, y, 1, 2, R.wood[1]!, z); }
function lamp(p: Pic, x: number, y: number, n = 17) { box(p, x, y - n, 1, n, R.ink[0]!, 6); box(p, x - 1, y - n - 4, 4, 5, R.ink[0]!, 6); box(p, x, y - n - 3, 2, 3, R.warm[3]!, 6); box(p, x - 1, y - n - 5, 4, 1, R.snow[5]!, 6, MARK.snow); spill(p, x + 1, y, 6, 4); }
export const LAMPS = [{ x: 926, dy: 7 }, { x: 1018, dy: 6 }, { x: 1112, dy: 6 }, { x: 1230, dy: 4 }, { x: 1300, dy: 4 }];

function village(p: Pic, L: number) {
  const S = R.snow, W = R.warm, B = R.wood, k = R.ink[0]!, z = 6;
  for (const [x, b, n] of [[868, 12, 14], [930, 13, 18], [980, 14, 13], [1048, 13, 20], [1062, 11, 14], [1118, 12, 17], [1126, 10, 22]]) pine(p, x!, L - b!, n!);
  // the boat builder's shed, open in front, with a hull on its blocks
  { const x = 884, y = L - 5; for (let j = 0; j < 9; j++) { box(p, x - 3 + j * 0.8, y - 17 - j, 46 - j * 1.1, 1, k, z); box(p, x - 2 + j * 0.8, y - 17 - j, 44 - j * 1.1, 1, S[j > 6 ? 5 : 4]!, z, MARK.snow); } box(p, x, y - 16, 40, 16, B[0]!, z); for (let i = 2; i < 38; i += 4) box(p, x + i, y - 16, 1, 15, B[1]!, z); for (const a of [0, 38]) { box(p, x + a, y - 16, 2, 16, B[2]!, z); }
    for (let i = 0; i < 28; i++) { const u = i / 27, d = 7 - Math.round(5 * Math.abs(u * 2 - 1) ** 2.4); box(p, x + 6 + i, y - 9 - Math.round(3 * Math.abs(u * 2 - 1) ** 3), 1, d, W[0]!, z); dot(p, x + 6 + i, y - 9 - Math.round(3 * Math.abs(u * 2 - 1) ** 3), W[2]!, z); if (i % 4 === 1) box(p, x + 6 + i, y - 8, 1, d - 2, W[1]!, z); } for (const a of [11, 26]) box(p, x + a, y - 3, 3, 3, B[2]!, z); box(p, x + 19, y - 15, 2, 2, W[3]!, z); }
  cabin(p, 938, L - 6, { w: 36, wall: [B[0]!, W[0]!, W[1]!], doors: [24], panes: [4, 13], pipe: 25, trim: S[4]! });
  { const x = 984, y = L - 8; line(p, x, y, x + 5, y - 15, B[1]!, z); line(p, x + 10, y, x + 5, y - 15, B[1]!, z); line(p, x + 22, y, x + 27, y - 15, B[1]!, z); line(p, x + 32, y, x + 27, y - 15, B[1]!, z); for (const j of [14, 9]) line(p, x + 3, y - j, x + 29, y - j, B[2]!, z); for (let i = 0; i < 8; i++) for (const j of [13, 8]) if (h2(i, j, 3) > 0.2) { box(p, x + 5 + i * 3, y - j, 2, 4, S[i % 2 ? 3 : 4]!, z); dot(p, x + 5 + i * 3, y - j + 4, S[2]!, z); } }   // fish that dry in the wind
  cabin(p, 1026, L - 5, { w: 22, wall: [B[0]!, B[1]!, B[2]!], tall: 12, roof: 7, doors: [3], panes: [], pipe: 14 }); { box(p, 1040, L - 14, 5, 4, k, z); box(p, 1041, L - 13, 3, 2, W[2]!, z); }   // the sauna, by its hole
  cabin(p, 1074, L - 6, { w: 38, wall: [R.green[0]!, R.water[4]!, R.green[1]!], doors: [5], panes: [16, 27], pipe: 8, trim: S[5]! });
  for (const l of LAMPS.slice(0, 3)) lamp(p, l.x, L - l.dy); rope(p, 927, L - 27, 1019, L - 27, 7, k, 5); rope(p, 1019, L - 27, 1113, L - 27, 7, k, 5);
  box(p, 1052, L - 6, 1, 7, B[2]!, z); box(p, 1055, L - 6, 1, 7, B[2]!, z); for (const j of [5, 3]) box(p, 1052, L - j, 4, 1, B[2]!, z);   // the ladder into the water
}
export const TENTS = [{ x: 1158, c: 1 }, { x: 1196, c: 0 }, { x: 1306, c: 2 }], RINK = [1228, 1300] as const, FIRE = 1456, DOME = 1352;
function frozenBay(p: Pic, L: number) {
  const S = R.snow, W = R.warm, B = R.wood, k = R.ink[0]!, z = 6;
  { const x = 1132, y = L - 9; line(p, x + 16, y - 6, x + 16, y - 36, B[1]!, z); line(p, x + 16, y - 35, x + 2, y - 7, S[1]!, z); line(p, x + 16, y - 35, x + 31, y - 7, S[1]!, z); box(p, x + 8, y - 13, 18, 2, S[4]!, z, MARK.snow); for (let j = 0; j < 7; j++) { const a = Math.round(j * j * 0.18); box(p, x + a - 1, y - 7 + j, 34 - a * 2, 1, k, z); box(p, x + a, y - 7 + j, 32 - a * 2, 1, j < 1 ? S[5]! : j < 3 ? R.lit[0]! : R.water[3]!, z, j < 1 ? MARK.snow : 0); } }   // a boat that waits for summer in the ice
  for (let y = L - 9; y < L; y++) for (let x = RINK[0] - 6; x < RINK[1] + 6; x++) { const d = Math.hypot((x - (RINK[0] + RINK[1]) / 2) / 41, (y - L + 3) / 7); if (d < 1) dot(p, x, y, pick([R.water[4]!, R.water[5]!, R.ice[0]!, R.ice[1]!], 0.35 + (n2(x / 14 + y * 2, y, 5) - 0.5) * 0.9 + (d > 0.88 ? 0.4 : 0), x, y, 0.5), 4, MARK.ice); }   // the rink, swept clean
  for (const l of LAMPS.slice(3)) lamp(p, l.x, L - l.dy, 19);
  for (const t of TENTS) { const x = t.x, y = L - 3, C = [[W[0]!, W[1]!, W[2]!], [R.violet[0]!, R.violet[1]!, R.violet[2]!], [R.green[0]!, R.green[1]!, R.green[2]!]][t.c]!; for (let j = 0; j < 15; j++) { const n = 1 + Math.floor(j * 0.62); box(p, x - n - 1, y - 15 + j, n * 2 + 3, 1, k, z); box(p, x - n, y - 15 + j, n * 2 + 1, 1, C[1]!, z); box(p, x + Math.ceil(n * 0.4), y - 15 + j, Math.floor(n * 0.6) + 1, 1, C[0]!, z); if (j > 4) box(p, x - Math.ceil(n * 0.5), y - 15 + j, Math.max(1, Math.floor(n * 0.6)), 1, j > 8 ? W[3]! : C[2]!, z); } line(p, x, y - 15, x, y - 19, k, z); box(p, x - 9, y, 19, 1, S[5]!, z, MARK.snow); }
  // the station: a round house, its mast and instruments
  { const x = DOME, y = L - 6; for (let j = 0; j < 14; j++) { const n = Math.round(Math.sqrt(1 - (1 - j / 14) ** 2) * 17); box(p, x - n - 1, y - 14 + j, n * 2 + 3, 1, k, z); box(p, x - n, y - 14 + j, n * 2 + 1, 1, S[j < 3 ? 5 : 4]!, z, MARK.snow); box(p, x + Math.round(n * 0.3), y - 14 + j, Math.round(n * 0.7), 1, S[3]!, z, MARK.snow); } for (const a of [-9, 0, 9]) line(p, x + a * 0.4, y - 13, x + a * 1.2, y - 1, S[2]!, z); box(p, x - 4, y - 10, 8, 10, k, z); box(p, x - 3, y - 9, 6, 9, W[1]!, z); box(p, x - 2, y - 8, 4, 3, W[3]!, z); spill(p, x, y, 8);
    line(p, x + 26, y, x + 26, y - 30, k, z); line(p, x + 22, y, x + 26, y - 14, k, z); line(p, x + 30, y, x + 26, y - 14, k, z); box(p, x + 23, y - 24, 7, 1, k, z); }
}
function woods(p: Pic, L: number, h: number) {
  const B = R.wood, k = R.ink[0]!, S = R.snow, z = 6;
  for (let i = 0; i < 74; i++) { const u = h2(i, 1, 57), x = 1384 + u * 216, back = h2(i, 2, 57), near = x > FIRE - 34 && x < FIRE + 42; if (near && back < 0.55) continue; pine(p, Math.round(x), L - 19 + Math.round(back * 10), Math.round((22 + h2(i, 3, 57) * 26) * clamp(h / 300, 0.7, 1.4) * (0.7 + u * 0.4)), 4); }
  { const x = FIRE - 20, y = L - 5; for (let j = 0; j < 27; j++) { const n = Math.round(1 + j * 0.5); box(p, x - n - 1, y - 27 + j, n * 2 + 3, 1, k, z); box(p, x - n, y - 27 + j, n * 2 + 1, 1, j > 22 ? B[0]! : B[2]!, z); box(p, x + Math.ceil(n * 0.35), y - 27 + j, Math.ceil(n * 0.65), 1, B[1]!, z); if (j % 9 === 5) box(p, x - n, y - 27 + j, n * 2 + 1, 1, R.warm[1]!, z); } for (const a of [-4, -1, 3]) line(p, x, y - 26, x + a, y - 33, k, z); for (let j = 0; j < 12; j++) box(p, x - Math.floor(j / 3), y - 12 + j, Math.floor(j / 3) * 2 + 1, 1, R.warm[j > 6 ? 2 : 1]!, z); spill(p, x, y, 7); }   // the herder's tent
  { const x = 1512, y = L - 5; for (let j = 0; j < 4; j++) for (let i = 0; i < 6 - j; i++) { box(p, x + i * 4 + j * 2, y - 4 - j * 3, 4, 4, k, z); box(p, x + 1 + i * 4 + j * 2, y - 3 - j * 3, 2, 2, B[2]!, z); dot(p, x + 1 + i * 4 + j * 2, y - 3 - j * 3, R.warm[2]!, z); } box(p, x + 6, y - 14, 13, 1, S[5]!, z, MARK.snow); box(p, x + 32, y - 5, 6, 5, B[1]!, z); box(p, x + 32, y - 6, 6, 1, R.warm[2]!, z); }   // logs, and the block they are split on
  for (let x = 1574; x < WIDE; x += 7) { box(p, x, L - 13, 1, 9, B[1]!, z); } for (const j of [12, 8]) line(p, 1572, L - j, WIDE, L - j - 1, B[2]!, z);
}
function hollow(p: Pic, L: number) {   // a cave nobody knows, with crystals and a warm pool, where the bats spend the winter
  const q = CAVE, k = R.ink[0]!, I = R.ice, W = R.water, S = R.snow; for (let j = -q.ry - 2; j <= q.ry + 2; j++) for (let i = -q.rx - 2; i <= q.rx + 2; i++) { const d = Math.hypot(i / q.rx, j / q.ry) + (n2((q.x + i) / 6, j / 4, 73) - 0.5) * 0.4; if (d < 1) dot(p, q.x + i, L + q.dy + j, j > 9 ? pick([W[2]!, W[3]!, W[4]!, W[5]!, I[0]!], 0.3 + (j - 9) * 0.06 + noise((q.x + i) / 6, 74) * 0.5, i, j, 0.5) : d > 0.72 ? pick([k, S[0]!, W[2]!], d - 0.2, i, j, 0.6) : k, 5); else if (d < 1.12) dot(p, q.x + i, L + q.dy + j, S[j > 0 ? 1 : 2]!, 5); }
  for (let n = 0; n < 15; n++) { const up = n % 3 === 0, i = Math.round((h2(n, 1, 75) - 0.5) * q.rx * 1.6), e = Math.sqrt(1 - (i / q.rx) ** 2) * q.ry * 0.94, len = 3 + Math.floor(h2(n, 2, 75) * 7), lean = (h2(n, 3, 75) - 0.5) * 0.8, C = h2(n, 4, 75) > 0.6 ? [R.violet[1]!, R.violet[2]!, R.violet[3]!] : [I[0]!, I[1]!, R.green[4]!]; for (let j = 0; j < len; j++) { const x = Math.round(q.x + i + lean * j), y = Math.round(L + q.dy + (up ? -e + j : Math.min(e, 9) - j)); dot(p, x, y, C[j > len - 3 ? 2 : 1]!, 5); if (j < len - 2) dot(p, x + 1, y, C[0]!, 5); } }
}
function mammoth(p: Pic, x: number, y: number) {   // from the time before the ice: ribs, skull, tusks
  const S = R.snow, a = S[3]!, b = S[2]!, c = S[4]!; for (let i = 0; i < 26; i++) { const q = y - 13 + Math.round(Math.abs(i - 15) ** 1.7 * 0.09); box(p, x - 13 + i, q, 1, 2, i % 3 ? a : b, 5); } for (let r = 0; r < 7; r++) for (let j = 0; j < 11 - Math.abs(r - 3); j++) dot(p, x - 6 + r * 2.6 + Math.sin(j / 10 * Math.PI) * 1.8, y - 11 + j, j < 7 ? a : b, 5);
  for (const [lx, n] of [[-11, 13], [-8, 12], [10, 13], [13, 12]] as const) { for (let j = 0; j < n; j++) dot(p, x + lx + (j > 6 ? 1 : 0), y - 11 + j, j === 6 ? c : a, 5); box(p, x + lx, y + 1, 3, 1, a, 5); }
  box(p, x + 14, y - 18, 8, 9, a, 5); box(p, x + 15, y - 20, 5, 2, c, 5); box(p, x + 18, y - 16, 2, 2, R.ink[0]!, 5); box(p, x + 20, y - 11, 3, 4, b, 5); for (let u = 0; u <= 1; u += 0.04) { const t = u * 3.6; dot(p, x + 21 + Math.sin(t) * 9, y - 9 + (1 - Math.cos(t)) * 4.4, u > 0.7 ? c : S[5]!, 5); dot(p, x + 21 + Math.sin(t) * 9, y - 8 + (1 - Math.cos(t)) * 4.4, a, 5); }
}
function earth(p: Pic, L: number, h: number) {   // the cut goes through frozen ground here: roots, stones, and those who live in it
  const B = R.wood, k = R.ink[0]!, S = R.snow;
  for (let x = 1286; x < WIDE; x++) {
    const from = x >= SHORE ? L : bed(h, x);
    for (let y = from; y < h; y++) {
      const d = y - from, snow = x >= SHORE ? 3 + noise(x / 9, 21) * 3 : 0; if (d < snow) { dot(p, x, y, S[d < 1 ? 5 : d < 2 ? 4 : 3]!, 5, MARK.snow); continue; }
      const [face, edge] = crystal(x / 13, y / 8, 61), deep = (y - L) / (h - L), seam = n2(x / 46, (y + noise(x / 31, 67) * 26) / 5, 66), v = 0.86 - deep * 0.95 + (seam - 0.5) * 0.5 + (d - snow < 1.5 ? 0.3 : 0), stone = face > 0.88 && edge > 0.12 && d > 7;
      dot(p, x, y, stone ? (h2(x, y, 3) + face * 4 - 3.4 > 0.6 ? S[1]! : S[0]!) : pick([k, k, B[0]!, B[0]!, B[1]!, B[2]!], v * 0.92, x, y, 0.8), 5);
    }
  }
  for (let i = 0; i < 26; i++) { let x = SHORE + 14 + h2(i, 1, 63) * 190, y = L + 4; const n = 8 + h2(i, 2, 63) * 22; for (let j = 0; j < n; j++) { dot(p, x, y, B[j < n * 0.5 ? 2 : 1]!, 5); y += 0.8; x += (h2(i, j, 64) - 0.5) * 2.2; } }   // roots
  const room = (q: { x: number; dy: number; rx: number; ry: number }) => { for (let j = -q.ry - 1; j <= q.ry + 1; j++) for (let i = -q.rx - 1; i <= q.rx + 1; i++) { const d = Math.hypot(i / q.rx, j / q.ry) + (n2((q.x + i) / 4, j / 3, 71) - 0.5) * 0.18; if (d < 1) dot(p, q.x + i, L + q.dy + j, j > q.ry * 0.55 ? B[1]! : k, 5); else if (d < 1.18 && j < 0) dot(p, q.x + i, L + q.dy + j, B[2]!, 5); } };
  const pipe = (x0: number, y0: number, x1: number, y1: number, r: number) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let q = 0; q <= n; q++) { const u = q / n, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * (1 - (1 - u) ** 1.6); box(p, x - r / 2, y - r / 2, r, r, k, 5); } };
  pipe(DEN.x - 40, L, DEN.x - 8, L + DEN.dy, 8); pipe(FOX.x + 24, L, FOX.x + 5, L + FOX.dy, 5); for (const q of [DEN, FOX, NEST]) room(q); hollow(p, L); mammoth(p, 1440, L + 88);
  box(p, 1402, L + RUN, 1592 - 1402, 3, k, 5); pipe(NEST.x - 14, L + RUN + 1, NEST.x - 3, L + NEST.dy, 3); for (const x of RUNS) box(p, x - 1, L, 3, RUN + 1, k, 5);   // the long run just under the snow, and its doors
}
export const RUNS = [1406, 1474, 1524, 1588];
function fjord(p: Pic, L: number, h: number, hz: number) {
  const S = R.snow, k = R.ink[0]!, top = (x: number) => Math.round(h * (0.2 + 0.07 * (x / GLACIER) ** 2) + (noise(x / 7, 81) - 0.5) * 7 + (noise(x / 2.2, 82) - 0.5) * 4);
  for (let x = 0; x < GLACIER + 5; x++) for (let y = top(x); y < L; y++) {   // the glacier: towers of ice, blue where they broke
    if (x > GLACIER + 1 + noise(y / 6, 83) * 4 - (y < h * 0.3 ? 3 : 0)) continue;
    const [face, edge] = crystal(x / 7, y / 26, 84), front = x > GLACIER - 16, v = 0.5 + (face - 0.5) * 0.6 + (y - top(x) < 2 ? 0.4 : 0) - (edge < 0.07 ? 0.34 : 0) - (y - h * 0.2) / h * 0.3;
    dot(p, x, y, front && edge >= 0.07 ? pick([R.water[4]!, R.water[5]!, R.ice[0]!, R.ice[1]!, S[5]!], v, x, y, 0.4) : pick(S, v, x, y, 0.4), 5, front ? MARK.ice : MARK.snow);
  }
  // the bird rock
  const t = stackTop(h), half = (y: number) => { const u = clamp((y - t) / (L - t), 0, 1.6); return STACK.w * (0.2 + 0.8 * u ** 0.62) + (noise(y / 5, 87) - 0.5) * 7; };
  for (let y = t; y < Math.min(h, L + h * 0.36); y++) for (let x = Math.floor(STACK.x - 48); x < STACK.x + 48; x++) {
    const d = (x - STACK.x) / half(y); if (Math.abs(d) > 1) continue; const wet = y > L, [face, edge] = crystal((x + y * 0.2) / 6, y / 10, 88), v = (d < 0 ? 0.62 : 0.3) + (face - 0.5) * 0.6 - (edge < 0.08 ? 0.25 : 0);
    if (wet) { if (1 - (y - L) / (h * 0.36) + bay(x, y) * 0.5 > 0.25) dot(p, x, y, pick([R.water[0]!, R.water[1]!, R.water[2]!, R.water[3]!], v * (1 - (y - L) / h), x, y, 0.4), 4); } else dot(p, x, y, y - t < 2 ? S[4]! : pick([k, R.sky[1]!, S[0]!, S[1]!, S[2]!], v, x, y, 0.4), 5, y - t < 2 ? MARK.snow : 0);
  }
  STACK.ledges.forEach(([, a, b], n) => { const y = ledgeY(h, n); for (let i = a; i <= b; i++) { const e = Math.min(i - a, b - i), drop = Math.min(e, 1 + Math.round(noise((i + n * 9) / 3, 90) * 2)); box(p, STACK.x + i, y, 1, 1, S[i % 7 === 3 ? 3 : 4]!, 6, MARK.snow); box(p, STACK.x + i, y + 1, 1, drop, S[1]!, 6); box(p, STACK.x + i, y + 1 + drop, 1, 1 + (e > 2 ? 1 : 0), k, 6); if (h2(i, n, 92) > 0.7) box(p, STACK.x + i, y + 1, 1, 2 + h2(i, n, 93) * 5, S[3]!, 6); } });   // ledges, and what those on them leave
  for (const [x, w, y] of [[134, 9, 0.25], [164, 14, 0.42], [206, 8, 0.2], [214, 13, 0.62], [240, 7, 0.4], [300, 10, 0.3], [324, 8, 0.6]] as const) { const yy = Math.round(hz + 3 + (L - hz - 6) * y), n = Math.round(w * (0.6 + y)); for (let i = -n; i < n; i++) { const e = Math.min(i + n, n - 1 - i), up = Math.round(Math.min(e, 1 + noise((x + i) / 4, 94) * 3 * (0.5 + y))); box(p, x + i, yy - up, 1, up + 1, S[up > 2 ? 5 : 4]!, 4, MARK.snow); box(p, x + i, yy + 1, 1, 1, S[2]!, 4); if (e > 1) dot(p, x + i, yy + 2, R.water[5]!, 4); } }   // floes far out
}

function paintNear(h: number): Pic {
  const p = pic(WIDE, h), L = lineOf(h), hz = foot(h), deep = under(h), X = (u: number) => OX + PW * u;
  // the plain: wind has combed it, and it comes nearer in steps
  for (let x = 0; x < WIDE; x++) { const u = x - OX, top = hz + Math.round(noise(u / 40, 3) * 3); for (let y = top; y < L; y++) { const q = (y - hz) / (L - hz), v = 0.3 + q * 0.24 + (n2((u - PW / 2) / (12 + q * 26) + y * 7.3, y / 1.7, 7) - 0.5) * 0.62; dot(p, x, y, pick(R.snow, v, x, y, 0.4), 3, v > 0.42 ? MARK.snow : 0); } }
  for (let y = L; y < h; y++) for (let x = 0; x < WIDE; x++) {
    const u = x - OX, uw = u / PW, d = (y - L) / (h - L), side = uw < 0 ? clamp(1 + uw * 4, 0, 1) : uw > 1 ? clamp(1 - (uw - 1) * 4, 0, 1) : Math.abs(uw - 0.5) * 2, D = deep[x]!;
    if (y >= L + D) { const far = y < L + h * (0.05 + 0.2 * Math.max(0, noise(u / 34, 91) - 0.35) * 1.6 + 0.03 * noise(u / 5, 92)) ? 0.13 : y > h * (0.93 - 0.09 * noise(u / 40, 95) - 0.13 * side ** 3 - 0.02 * noise(u / 5, 96)) ? -0.2 : 0; dot(p, x, y, pick(R.water, far + 0.8 - d ** 0.7 * 0.78 - side * 0.06 + (fbm(u / 70, y / 30, 21) - 0.5) * 0.2, x, y, 0.8), 0, MARK.sea); continue; }
    const q = (y - L) / D, big = D > 30, [face, edge] = crystal(u / (big ? 15 : 8), (y + u * 0.35) / (big ? 21 : 9), 33), rim = L + D - y;
    const slope = deep[Math.min(WIDE - 1, x + 3)]! - deep[Math.max(0, x - 3)]!, v = 0.9 - d * 1.15 + (face - 0.5) * 0.34 - clamp(slope, -40, 40) * 0.009 + (edge < 0.04 ? 0.12 : 0) + (rim < 7 ? 0.1 : 0) - (q > 0.3 && big ? 0.06 : 0);
    const T = [R.snow[0]!, R.snow[1]!, R.water[4]!, R.water[5]!, R.ice[0]!, R.ice[1]!];
    dot(p, x, y, y < L + 2 ? R.snow[y === L ? 5 : 4]! : rim <= 1.3 ? R.ice[d > 0.45 ? 0 : 1]! : pick(T, v, x, y, 0.45), 5, y < L + 2 ? MARK.snow : MARK.ice);
  }
  for (let x = 0; x < SHORE - 6; x++) { const u = x - OX; if (!lead(x) && h2(u, 2, 71) < 0.1) { const n = 3 + h2(u, 3, 71) ** 2 * 26, y0 = L + deep[x]!; for (let j = 0; j < n; j++) { dot(p, x, y0 + j, R.ice[j < n * 0.6 ? 1 : 0]!, 5, MARK.ice); if (j < n * 0.45) dot(p, x + 1, y0 + j, R.ice[0]!, 5, MARK.ice); } } }   // hanging ice
  LEAD.forEach(([a, b], n) => { for (let y = n ? hz + 4 : hz; y < L; y++) for (let x = Math.floor(a); x < b; x++) { const u = x - OX, q = n ? (y - hz - 4) / (L - hz - 4) : (y - hz) / (L - hz), m = (a + b) / 2, hw = n ? (b - a) / 2 * (0.35 + 0.65 * q) : (b - a) / 2 + 3 - (x > m ? (1 - q) * (8 + noise(y / 2.6, 9) * 34) : 0); if (Math.abs(x - m + (n ? (1 - q) * 14 : 0)) < hw + noise(y / 2, 8) * 5 - 4) dot(p, x, y, pick(R.water, 0.2 + q * 0.4 + (n2(u / 9, y / 1.2, 3) - 0.5) * 0.5, x, y, 0.5), 3, MARK.sea); } });
  for (let x = 0; x < WIDE; x++) if (lead(x)) { dot(p, x, L, R.ice[1]!, 4); dot(p, x, L + 1, R.ice[0]!, 4); }
  for (const k of HOLES) { box(p, k - HOLE, L - 1, HOLE * 2, 1, R.water[3]!, 4); box(p, k - HOLE - 2, L - 2, 3, 2, R.snow[5]!, 5, MARK.snow); box(p, k + HOLE - 1, L - 2, 3, 2, R.snow[5]!, 5, MARK.snow); }
  for (let x = 0; x < 1300; x++) { const b = bed(h, x); if (b >= h) continue; for (let y = b; y < h; y++) dot(p, x, y, y === b ? R.water[h2(x >> 1, 1, 97) > 0.4 ? 2 : 1]! : h2(x >> 1, y >> 1, 98) > 0.93 ? R.water[2]! : R.water[0]!, 5); if (h2(x, 3, 98) > 0.95) { const w = 3 + h2(x, 4, 98) * 6; for (let i = 0; i < w; i++) { const t = Math.round(Math.sin((i + 0.5) / w * Math.PI) * w * 0.45); box(p, x + i, b - t, 1, t + 1, R.water[1]!, 5); dot(p, x + i, b - t, R.water[3]!, 5); } } }   // the bottom, with its stones
  fjord(p, L, h, hz); earth(p, L, h);
  ship(p, SHIP, L); hut(p, HUT, L - 5);
  for (const [a, b, n] of [[0.715, 9, 17], [0.735, 7, 23], [0.7, 6, 12], [0.875, 9, 19], [0.89, 6, 26], [0.915, 9, 21], [0.19, 9, 15], [0.945, 7, 16]]) pine(p, Math.round(X(a!)), L - b!, n!);
  line(p, X(0.655), L - 18, X(0.655), L - 3, R.ink[0]!, 5); for (let j = 0; j < 4; j++) box(p, X(0.655) + 1, L - 18 + j, 8 - j * 2, 1, R.warm[1]!, 5);
  village(p, L); frozenBay(p, L); woods(p, L, h);
  return p;
}

// ---- the aurora: curtains that fold, light at the foot and thin at the top. What it gives is also what lights the land.
let E = new Float32Array(0), V = E, C = E, soft = E, A = new Uint8Array(0);
const FALL = Float32Array.from({ length: 65 }, (_, i) => (i < 3 ? 0.55 + i * 0.3 : 0.12 * (1 - i / 64) + (1 - i / 64) ** 2.6));
function aurora(w: number, t: number, storm: number, floor: number, power: number) {
  const n = w * floor; if (E.length !== n || C.length !== w) { E = new Float32Array(n); V = new Float32Array(n); C = new Float32Array(w); soft = new Float32Array(w); A = new Uint8Array(n); }
  E.fill(0); V.fill(0); C.fill(0); A.fill(0);
  const S = Math.round(w * 2.6), g = (0.3 + storm * 0.16) * power;
  for (let k = 0; k < 3; k++) {
    const tall = [0.86, 0.5, 0.42][k]!, amp = [0.088, 0.05, 0.05][k]!, turn = [10.5, 11, 9][k]!, pow = [1, 0.5, 0.42][k]!;
    for (let s = 0; s < S; s++) {
      const u = s / S, a = u * turn + k * 2.4, x = Math.round(((u * 1.3 - 0.15) + Math.sin(a + t * 0.045) * amp + Math.sin(a * 2.3 - t * 0.07) * amp * 0.3) * w); if (x < 0 || x >= w) continue;
      const ray = noise(u * 120 + t * 0.35, k + 3) * 0.55 + noise(u * 33 - t * 0.2, k + 7) * 0.45, big = noise(u * 5 - t * 0.05, k + 11);
      const e = g * pow * (0.3 + ray * ray * 1.35) * (0.45 + big * 0.95) * (0.62 + 0.38 * Math.min(1, Math.abs(u - 0.5) * 3) + storm * 0.4);
      const low = ([0.86 - 0.5 * Math.sin(u * 2.7 + 0.25) ** 2 * (1 - u * 0.25), 0.9 - 0.1 * Math.sin(u * 6 + 1), 0.4 + 0.24 * Math.cos(u * 5)][k]! - 0.045 * Math.sin(a * 2 + t * 0.09) + 0.07 * (big - 0.5) + 0.05 * (ray - 0.5) - [0.085, 0.05, 0.06][k]! * Math.cos(a + t * 0.045)) * floor, H = (tall * (0.62 + 0.5 * ray) + storm * 0.2) * floor;
      C[x]! += e * (k ? 0.7 : 1); let y = Math.floor(low); const step = 64 / H, end = Math.max(0, Math.ceil(low - H));
      for (let d = 0; y >= end; y--, d += step) { if (y >= floor) continue; const q = FALL[d | 0]! * e, i = y * w + x; E[i]! += q; V[i]! += q * d; }
    }
  }
  const N = R.green, U = R.violet;
  for (let i = 0; i < n; i++) {
    const e = E[i]!; if (e < 0.1) continue;
    const x = i % w, y = (i / w) | 0, v = e * 5.4 / (1 + e) + bay(x, y >> 1) * 0.42; if (v < 0.55) continue;
    const high = V[i]! / e / 64 + bay(x, y >> 1) * 0.16 + storm * 0.16; A[i] = high > 0.34 ? U[Math.min(3, v | 0)]! : N[Math.min(4, v | 0)]!;
  }
  let run = 0; const m = 26; for (let x = -m; x < w; x++) { run += C[Math.min(w - 1, x + m)]! - (x - m - 1 >= 0 ? C[x - m - 1]! : 0); if (x >= 0) soft[x] = run / (2 * m + 1); }
}

const SHINE = Uint8Array.from({ length: 256 }, (_, i) => i); R.snow.forEach((s, i) => { SHINE[s] = i < 2 ? R.snow[i + 1]! : R.lit[Math.min(2, i - 2 - (i > 4 ? 1 : 0))]!; });
const keep = (l: Uint8Array) => l.map((v, i) => v || i);
const ICE = keep(steps([R.snow[0]!, R.snow[1]!, R.water[4]!, R.water[5]!, R.ice[0]!, R.ice[1]!, R.green[4]!])), SEA = keep(steps([...R.water, R.ice[0]!]));

// ---- all of it for one place
interface Land { h: number; near: Pic; mid: Pic; far: Pic }
let land: Land | null = null, sky: { w: number; h: number; i: Uint8Array; star: number[] } | null = null;
export function lay(h: number): Land {
  if (land?.h === h) return land;
  const hz = foot(h), most = 870, of = (z: number, list: number[][], wide: number, seed: number, lo: number, hi: number, mist: number, more: number) => { const { off, wide: w } = rangeOf(z, most), p = pic(w, hz + 4); range(p, off, list.map(([x, y]) => ({ x: x! * PW, y: y! * h, w: PW * wide })), hz + more, seed, lo, hi, mist); return p; };
  return land = { h, near: paintNear(h), far: of(FAR, FARS, 0.1, 61, 0.08, 0.6, 0.55, 1), mid: of(MID, MIDS, 0.105, 87, 0, 0.98, 0.3, 3) };
}
function paintSky(w: number, h: number) {
  const p = pic(w, h), hz = foot(h), L = lineOf(h), r = rng(41), star: number[] = [];
  for (let y = 0; y < L; y++) for (let x = 0; x < w; x++) dot(p, x, y, pick(R.sky, (y / hz) ** 1.4 * 0.98 + (fbm(x / 60, y / 26, 5) - 0.5) * 0.22, x, y, 0.9));
  for (let k = 0; k < w * 0.55; k++) { const x = r() * w, y = r() ** 1.3 * hz * 0.9, q = r(); dot(p, x, y, R.snow[q < 0.6 ? 3 : q < 0.9 ? 4 : 5]!); if (Math.round(x) < w && Math.round(y) < hz) star.push(Math.round(y) * w + Math.round(x)); if (q > 0.975) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(p, x + a!, y + b!, R.snow[3]!); }
  return { w, h, i: p.i, star };
}
export interface Shown { w: number; h: number; px: Uint32Array; ink: Uint32Array; hour: number }
let out: Shown | null = null;
// w, h: cells of the screen. cam: the world cell at its left edge. storm: 0 to 1, how strong the sky burns.
export function compose(w: number, h: number, cam: number, t: number, hour: number, storm = 0): Shown {
  if (!sky || sky.w !== w || sky.h !== h) sky = paintSky(w, h);
  if (!out || out.w !== w || out.h !== h) out = { w, h, px: new Uint32Array(w * h), ink: inks(hex(hour)), hour };
  if (out.hour !== hour) { out.ink = inks(hex(hour)); out.hour = hour; }
  const { near, mid, far } = lay(h), { px, ink } = out, L = lineOf(h), hz = foot(h), floor = hz + 4, a1 = Math.floor(cam * MID), a0 = Math.floor(cam * FAR), deep = under(h);
  aurora(w, t, storm, floor, 1 - noonAt(hour) * 0.35);
  const S = sky.i;
  for (let y = 0; y < L; y++) {
    const up = y < floor, b = BAYS[y & 3]!;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, wx = x + cam; let c = 0, m = 0;
      if (wx < WIDE) { const k = y * WIDE + wx; c = near.i[k]!; m = near.m[k]!; }
      if (!c && up) { const k = y * mid.w + x + a1; c = mid.i[k]!; m = mid.m[k]!; if (!c) { const q = y * far.w + x + a0; c = far.i[q]!; m = far.m[q]!; if (!c) { px[i] = ink[A[i] || S[i]!]!; continue; } } }
      if (!c) c = S[i]!;
      else if (m === 1) { if (soft[x]! * 0.5 + b[x & 3]! * 0.32 > 0.46) c = SHINE[c]!; } else if (m === 2 && soft[x]! * 0.55 + b[x & 3]! * 0.34 > 0.44) c = ICE[c]!;
      px[i] = ink[c]!;
    }
  }
  const shaft = noonAt(hour) * 0.14, beam = new Float32Array(WIDE); for (let o = Math.max(0, cam); o < Math.min(SHORE, cam + w + (h - L) * 0.42 + 2); o++) { const thin = 1 - deep[o]! / 22; if (thin > 0) beam[o] = thin * (0.45 + noise((o - OX) / 7 + t * 0.05, 5) * 1.3); }
  for (let y = L; y < h; y++) {
    const d = (y - L) / (h - L), lean = Math.round((y - L) * 0.42), b = BAYS[y & 3]!, row = y * WIDE;
    for (let x = 0; x < w; x++) {
      const wx = Math.min(WIDE - 1, x + cam), k = row + wx, m = near.m[k]!; let c = near.i[k]!;
      if (m === 1) { if (soft[x]! * 0.5 + b[x & 3]! * 0.32 > 0.46) c = SHINE[c]!; }
      else if (m === 2) { if (soft[x]! * 0.55 * (1 - 1.5 * d) + b[x & 3]! * 0.34 > 0.44) c = ICE[c]!; }
      else if (m === 3 && d < 0.9) { const q = beam[Math.min(WIDE - 1, wx + lean)]!; if (q > 0 && q * (0.35 + shaft + soft[Math.min(w - 1, x + lean)]! * 0.5) * (1 - d) + b[x & 3]! * 0.34 > 0.36) c = SEA[c]!; }   // shafts, where the ice is thin or open
      px[y * w + x] = ink[c]!;
    }
  }
  for (let k = 0; k < sky.star.length; k++) if ((t * 0.4 + h2(k, 1, 3) * 9) % 5 < 0.35) { const i = sky.star[k]!, x = i % w, y = (i / w) | 0; if (px[i] === ink[S[i]!]! && !A[i] && !near.i[y * WIDE + Math.min(WIDE - 1, x + cam)]) px[i] = ink[R.snow[5]!]!; }
  return out;
}
const BAYS = [0, 1, 2, 3].map((y) => Float32Array.from([0, 1, 2, 3], (x) => bay(x, y)));
