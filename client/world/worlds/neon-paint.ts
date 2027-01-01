// The town of Neon rain, 4800 wide, as it stands: from the left the old park, the canal, the market lane with the bakery (the chosen picture), the elevated station, the roofs and the docks (neon-town.ts).
// The light is the bright haze at the end of the street: every wall that looks that way has a lit edge. All windows are cold but one: the bakery. Whatever moves is in neon-move.ts.
import { clamp, clean, dith, fbm, h2, lift, noise2, paper, smooth } from './paper.ts';
import type { Table } from './paper.ts';
import { A, AT, B, BONE, BOWL, C, CYAN, DEEP, EYE, FOOT, GY, L, MID, N, NIGHT, OUT, P, PINK, RAIL, SLIDE, T, V, WARM, WIDE, art, box, core, dot, floor, halo, line, lx, oval, pick, rx, seen, shop, wash, word } from './neon-ink.ts';
import type { View } from './neon-ink.ts';
import { districts } from './neon-town.ts';

export interface Sign { x: number; y: number; w: number; h: number; seed: number; way: number; k: number }   // way: 0 steady, 1 now and then, 2 nervous; k: its plane
export interface Pane { x: number; y: number; w: number; h: number; v: number; hue: number[] }   // a lit window near by, somebody lives behind it
export interface Town { panes: Pane[]; h: number; planes: View[]; rail: View; near: View; signs: Sign[]; off: Table; dark: Table; out: Table; wet: Table; dull: Table; sea: Table; fog: Table[]; warm: Table[]; cold: Table[]; pinks: Table[]; ground: Uint8Array; smear: Int8Array }   // ground: what lies below the street line: 0 stone, 1 a puddle, 2 open water, 3 earth

// ---- the ground: a hill in the park, a bridge that humps over the side canal, and else the street
export const HILL = [18, 118, 12], HUMP = [262, 338, 15], CANAL = [176, 367], DOCK = [1346, WIDE + OUT];
export const ground = (X: number) => GY - (X > HILL[0]! && X < HILL[1]! ? Math.round(HILL[2]! * smooth(HILL[0]!, 48, X) * smooth(HILL[1]!, 82, X)) : X > HUMP[0]! && X < HUMP[1]! ? Math.round(HUMP[2]! * Math.sin((X - HUMP[0]!) / (HUMP[1]! - HUMP[0]!) * Math.PI) ** 0.8) : 0);
export const ROOFS = [{ a: 1083, b: 1160, y: 132 }, { a: 1166, b: 1248, y: 150 }, { a: 1254, b: 1335, y: 116 }], PLAT = { a: 903, b: 1080 };

export function town(h: number): Town {
  const pal = NIGHT, oy = h - FOOT, gy = GY, rail = RAIL, signs: Sign[] = [], panes: Pane[] = [], w = 504;
  const plane = (k: number): View => ({ ...paper(Math.ceil(1600 * SLIDE[k]!) + 900, h), ox: Math.ceil(MID * SLIDE[k]!) + 190, oy });
  const planes = [0, 1, 2, 3].map(plane), track: View = { ...paper(WIDE + OUT, h), ox: 0, oy }, near: View = { ...paper(WIDE + OUT, h), ox: 0, oy }, nearPic: View = { ...near, ox: AT }, trackPic: View = { ...track, ox: AT };
  let p = planes[0]!; const left = () => -p.ox, right = () => p.w - p.ox, high = -oy;
  // where the haze of the town is bright: the end of the market street, the canal's mouth, the station, the harbour
  const GLOWS = [[core.x + AT, 1], [286, 0.62], [1120, 0.55], [1500, 0.8]] as const;
  // ---- the sky: low cloud, lit by the street
  for (let y = high; y < gy; y++) for (let x = left(); x < right(); x++) { const n = fbm((x + 400) / 60, (y + 400) / 17, 3, 4); let v = 0; for (const [X, s] of GLOWS) v = Math.max(v, (6.9 - Math.hypot((x - seen(X, 0)) / 212, (y - core.y) / 230) * 4.2) * (0.6 + 0.4 * s)); dot(p, x, y, pick([...N.slice(2), ...V], v + (n - 0.5) * 3.4 + (dith(x, y + 400) - 0.5) * 0.4), 0); }
  clean(p, 1);

  // ---- towers. z 1 is the farthest; each plane is darker than the one behind it, and the haze lies over its foot
  const tower = (x: number, tw: number, top: number, z: number, tone: number, seed: number, step: number) => {
    const toCore = x + tw / 2 < core.x ? 1 : -1, r = (n: number) => h2(seed, n, 31); let y0 = top;
    if (r(1) < 0.55) { const s = Math.round(tw * (0.15 + 0.15 * r(2))), up = 5 + Math.round(r(3) * 16); box(p, x + s, top - up, tw - 2 * s, up + 1, N[tone]!, z); y0 = top - up; if (z > 1) box(p, toCore > 0 ? x + tw - s - 1 : x + s, top - up, 1, up, N[tone + 1]!, z); }
    if (r(4) < 0.6) { const ax = x + Math.round(tw * (0.3 + 0.4 * r(5))), ah = 6 + Math.round(r(6) * 18); box(p, ax, y0 - ah, 1, ah, N[tone]!, z); if (z > 1) { box(p, ax - 2, y0 - ah + 4, 5, 1, N[tone]!, z); box(p, ax - 1, y0 - ah + 7, 3, 1, N[tone]!, z); } }
    box(p, x, top, tw, gy - top, N[tone]!, z);
    if (r(7) < 0.4) for (let j = top; j < gy; j += 9) box(p, x, j, tw, 1, N[tone - 1]!, z);
    if (r(7) > 0.65) for (let i = x + 3; i < x + tw - 2; i += 5) box(p, i, top + 2, 1, gy - top, N[tone - 1]!, z);
    const edge = z > 2 ? 3 : z > 1 ? 2 : 1; box(p, toCore > 0 ? x + tw - edge : x, top, edge, gy - top, N[tone + 1]!, z); box(p, x, top, tw, 1, N[tone + 1]!, z);
    if (z > 1) box(p, toCore > 0 ? x : x + tw - 2, top + 1, 2, gy - top, N[tone - 1]!, z);
    const kind = r(8), hue = r(9); // windows in floors: whole rows of offices, or single rooms
    for (let j = top + 4; j < gy - 4; j += step) { const lit = h2(seed, j, 32); for (let i = x + 3; i < x + tw - 4; i += step - (kind < 0.4 ? 1 : 0)) { const on = kind < 0.4 ? lit < 0.4 && h2(i >> 3, j, seed) < 0.75 : h2(i, j, seed) < 0.27; if (on) { const q = h2(i, j, seed + 1); box(p, i, j, z > 2 ? 2 : kind < 0.4 ? 2 : 1, z > 2 ? 2 : 1, z === 1 ? N[7]! : z === 2 ? (q < 0.18 ? C[2]! : hue < 0.5 ? C[1]! : V[0]!) : q < 0.22 ? C[3]! : q < 0.5 ? C[2]! : q < 0.72 ? V[0]! : q < 0.8 ? P[3]! : C[1]!, z); } else if (z > 2) box(p, i, j, 2, 2, N[tone - 1]!, z); } }
    if (z > 1 && r(10) < 0.5) dot(p, x + 1 + Math.round(r(11) * (tw - 3)), y0 - 1, T, z);
  };
  const mist = (a: number, z: number) => { const f = [lift(pal, pal[V[0]!]!, a * 0.14), lift(pal, pal[V[1]!]!, a * 0.24), lift(pal, pal[V[1]!]!, a * 0.36)]; wash(p, left(), 57, right(), gy, (x, y, i) => { if (!p.px[i] || p.z[i]! > z) return null; let d = 0; for (const [X, s] of GLOWS) d = Math.max(d, (1.08 - Math.hypot((x - seen(X, p === near ? 4 : planes.indexOf(p))) / 151, (y - core.y - 14) / 86)) * s); const q = Math.floor(d * 2.7 + (noise2((x + 600) / 24, y / 7, 77) - 0.5) * 1.1 + (dith(x, y + 400) - 0.5) * 0.4); return q > 0 ? f[Math.min(2, q - 1)] : null; }); };
  // a row of towers: from the middle to the right end, then back to the left one. low: how the skyline sinks over the park and the harbour, where the sky is open
  const low = (x: number, k: number) => { const X = (x - 252) / SLIDE[k]! + MID; return 0.2 * smooth(230, 90, X) + 0.16 * smooth(1330, 1480, X); };
  const row = (k: number, x0: number, wide: (i: number) => number, gap: (i: number) => number, put: (i: number, x: number, tw: number) => void, to = right()) => { p = planes[k]!; const all: [number, number, number][] = []; for (let i = 0, x = x0; x < to; i++) { const tw = wide(i); all.push([i, x, tw]); x += tw + gap(i); } for (let i = -1, x = x0; x > left(); i--) { const tw = wide(i); x -= tw + gap(i); all.push([i, x, tw]); } for (const a of all) put(...a); };
  mist(0.9, 9); mist(0.7, 9); mist(0.4, 9);
  row(1, -6, (k) => 12 + Math.round(h2(k, 1, 41) * 18), (k) => 1 + Math.round(h2(k, 3, 41) * 5), (k, x, tw) => tower(x, tw, 287 * (0.2 + 0.3 * h2(k, 2, 41) + low(x, 1)), 1, 6, k + 100, 3)); mist(0.9, 9); mist(0.7, 9); mist(0.4, 9);
  row(2, -10, (k) => 18 + Math.round(h2(k, 1, 42) * 20), (k) => 3 + Math.round(h2(k, 3, 42) * 16), (k, x, tw) => { const c = Math.abs(x + tw / 2 - core.x) / w; tower(x, tw, 287 * ((c < 0.5 ? 0.5 - c * 0.9 : 0.16 + 0.22 * h2(k, 5, 42)) + 0.22 * (h2(k, 2, 42) - 0.5) + low(x, 2)), 2, 4, k + 200, 4); });
  { // the needle: the one shape everybody knows this town by
    const X = Math.round(w * 0.575), y0 = Math.round(h * 0.13), yb = Math.round(h * 0.6); for (let y = y0; y < yb; y++) { const u = (y - y0) / (yb - y0), hw = 1 + u ** 2.2 * 13 + (u > 0.05 ? 1.2 : 0); box(p, X - hw, y, hw * 2 + 1, 1, N[3]!, 2); box(p, X - hw, y, Math.max(1, hw * 0.55), 1, N[5]!, 2); box(p, X, y, 1, 1, N[2]!, 2); if (y % 9 === 0 && u > 0.3) box(p, X - hw, y, hw * 2 + 1, 1, N[2]!, 2); }
    box(p, X, y0 - 17, 1, 18, N[4]!, 2); dot(p, X, y0 - 18, T, 2);
    for (let j = -5; j <= 5; j++) { const hw = Math.round((j < 0 ? 19 + j * 2.6 : 19 - j * 3.4)), y = y0 + 27 + j; box(p, X - hw, y, hw * 2 + 1, 1, j < -1 ? N[4]! : j < 1 ? N[2]! : N[3]!, 2); box(p, X - hw, y, 4, 1, N[6]!, 2); } for (let i = -17; i <= 17; i += 3) box(p, X + i, y0 + 26, 2, 1, i % 2 ? C[4]! : C[3]!, 2);
    for (let j = 0; j < 3; j++) { const hw = 9 - j * 2; box(p, X - hw, y0 + 14 + j * 2, hw * 2 + 1, 1, j ? N[3]! : N[5]!, 2); }
  }
  mist(0.7, 9); mist(0.4, 9);
  row(3, 101, (k) => 26 + Math.round(h2(k, 1, 43) * 16), (k) => 2 + Math.round(h2(k, 3, 43) * 9) + (h2(k, 4, 43) < 0.25 ? 14 : 0), (k, x, tw) => { const c = Math.abs(x + tw / 2 - core.x) / w; if (c > 0.075) tower(x, tw, 287 * ((c < 0.32 ? 0.6 - c * 1.75 : 0.24 + 0.24 * h2(k, 6, 43)) + 0.14 * (h2(k, 2, 43) - 0.5) + low(x, 3) * 1.3), 3, 2, k + 300, 5); }); mist(0.4, 9);

  { // the end of the street: walls that come nearer to each other, each paler than the one before it, and the light they all stand in
    const X = core.x - 6, top = rail - 4, hw = 47; for (let y = top; y < gy; y++) for (let x = X - hw; x <= X + hw; x++) { const d = Math.hypot((x - X) / 34, (y - gy + 12) / 56), c = pick([N[6]!, N[7]!, V[0]!, V[1]!, V[2]!], 5.4 - d * 4 + (dith(x, y) - 0.5) * 0.5); p.px[y * w + x] = c; p.z[y * w + x] = 3; }
    for (const [k, [a, b, up]] of ([[7, 6, 34], [13, 9, 52], [22, 11, 72], [33, 15, 99]] as const).entries()) for (const s2 of [-1, 1]) { const x0 = s2 < 0 ? X - a - b : X + a, foot = gy - 7 + k * 2, y0 = foot - up - (s2 > 0 ? 5 : 0), tone = [V[0]!, N[7]!, N[5]!, N[3]!][k]!; for (let i = 0; i < b; i++) { const u = s2 < 0 ? i / b : 1 - i / b; box(p, x0 + i, Math.max(top, y0 + u * (4 + k * 3)), 1, Math.max(0, gy - Math.max(top, y0 + u * (4 + k * 3))), tone, 3); } box(p, s2 < 0 ? x0 + b - 1 : x0, Math.max(top, y0 + 4 + k * 3), 1, gy, [V[2]!, V[1]!, V[0]!, N[6]!][k]!, 3); for (let j = 0; j < 40; j++) { const wx = x0 + 1 + Math.floor(h2(j, k, 44 + s2) * (b - 3)), wy = foot - 6 - Math.floor(h2(j, k, 47 + s2) * (up - 12) / 3) * 3; if (wy > top && h2(j, 3, k) < 0.42) box(p, wx, wy, k > 1 ? 2 : 1, 1, k > 2 ? C[3]! : k > 1 ? C[2]! : V[2]!, 3); } }
    for (let y = gy - 8; y < gy; y++) { const q = 6 + (y - gy + 8) * 2.6; box(p, X - q, y, q * 2, 1, V[y % 3 ? 1 : 2]!, 3); }
  }
  // ---- the elevated line, right through the town
  p = trackPic; for (let x = 111 - 58 * 8; x < DOCK[0]! - AT; x += 58) { box(p, x, rail + 8, 7, gy - rail - 8, N[2]!, 4); box(p, x < core.x ? x + 5 : x, rail + 8, 2, gy - rail - 8, N[5]!, 4); for (let k = 0; k < 9; k++) { box(p, x - 9 + k, rail + 8 + k, 2, 2, N[2]!, 4); box(p, x + 14 - k, rail + 8 + k, 2, 2, N[2]!, 4); } box(p, x - 2, gy - 5, 11, 5, N[2]!, 4); box(p, x - 2, gy - 5, 11, 1, N[4]!, 4); }
  { const a = left(), n = DOCK[0]! + 20; box(p, a, rail, n, 8, N[2]!, 4); box(p, a, rail, n, 1, N[6]!, 4); box(p, a, rail + 7, n, 1, N[4]!, 4); for (let x = -400; x < a + n; x += 8) { line(p, x, rail + 2, x + 4, rail + 6, N[4]!, 4); line(p, x + 4, rail + 6, x + 8, rail + 2, N[4]!, 4); } box(p, a, rail - 2, n, 1, N[3]!, 4);
  for (let x = 20 - 58 * 7; x < a + n; x += 58) { box(p, x, rail - 24, 1, 24, N[2]!, 4); box(p, x - 5, rail - 24, 11, 1, N[2]!, 4); } box(p, a, rail - 21, n, 1, N[3]!, 4); }

  // ---- the houses that frame the street
  p = nearPic;
  const house = (x0: number, x1: number, dir: number, seed: number, roof = -1, tall = 24, gap = 21) => { // dir: where the street is
    const side = dir > 0 ? x1 - 13 : x0, inner = dir > 0 ? x1 - 1 : x0;
    const ty = roof < 0 ? high : roof, base = seed % 2 ? N[1]! : N[2]!; box(p, x0, ty, x1 - x0, gy - ty, base, 5); for (let y = ty; y < gy; y++) for (let k = 0; k < 13; k++) { const l = 4.6 - Math.abs(y - core.y) / (h * 0.2) + (k / 13) * 1.2; box(p, dir > 0 ? side + k : side + 12 - k, y, 1, 1, pick(N, clamp(l, 2, 5) + (dith(k, y) - 0.5) * 0.4), 5); } box(p, inner, ty, 1, gy - ty, N[6]!, 5);
    if (roof > 0) { box(p, x0 - 2, roof - 3, x1 - x0 + 4, 4, N[2]!, 5); box(p, x0 - 2, roof - 3, x1 - x0 + 4, 1, N[5]!, 5); const a = dir > 0 ? x1 - 30 : x0 + 12; box(p, a, roof - 22, 16, 13, N[1]!, 5); box(p, dir > 0 ? a + 12 : a, roof - 22, 4, 13, N[4]!, 5); for (let j = 0; j < 5; j++) box(p, a + j * 1.6, roof - 23 - j, 16 - j * 3.2, 1, N[3]!, 5); for (const i of [1, 7, 14]) box(p, a + i, roof - 9, 1, 7, N[2]!, 5); line(p, a + 1, roof - 9, a + 14, roof - 3, N[2]!, 5); box(p, a, roof - 16, 16, 1, N[0]!, 5); const b = dir > 0 ? x0 + 14 : x1 - 18; box(p, b, roof - 30, 1, 28, N[2]!, 5); for (const [j, q] of [[26, 9], [22, 13], [18, 7]]) box(p, b - (q! >> 1), roof - j!, q!, 1, N[2]!, 5); box(p, b + 6, roof - 9, 9, 6, N[1]!, 5); dot(p, b, roof - 31, T, 5); }
    for (let f = ty > high ? 0 : -Math.ceil(Math.max(0, oy) / tall); (ty > high ? ty + 1 : -4) + f * tall < gy - 46; f++) { const y = (ty > high ? ty + 1 : -4) + f * tall;
      box(p, x0, y, x1 - x0, 2, N[2]!, 5); box(p, x0, y + 2, x1 - x0, 1, N[0]!, 5); box(p, side, y, 13, 2, N[5]!, 5); box(p, side + 4, y + 8, 5, 10, N[1]!, 5); box(p, dir > 0 ? side + 8 : side + 4, y + 8, 1, 10, N[6]!, 5); if (h2(f, 1, seed) < 0.45) box(p, side + 5, y + 9, 3, 8, C[h2(f, 2, seed) < 0.5 ? 2 : 1]!, 5);
      for (let i = 0, x = dir > 0 ? x1 - 33 : x0 + 17; dir > 0 ? x > x0 + 1 || (x0 <= 0 && x > -16) : x < x1 - 15 || (x1 >= w && x < w); i++, x -= dir * gap) {
        const q = h2(i, f, seed + 1), v = h2(i, f, seed + 2), wx = Math.round(x), lit = q < 0.4, hue = v < 0.5 ? C : v < 0.72 ? [N[3]!, V[0]!, V[1]!, V[2]!, V[2]!] : [N[3]!, C[1]!, C[1]!, C[2]!, C[3]!];
        box(p, wx - 1, y + 6, 15, 13, N[0]!, 5); box(p, wx, y + 7, 13, 11, lit ? hue[1]! : N[2]!, 5);
        if (lit) { panes.push({ x: wx + p.ox, y: y + 7, w: 13, h: 11, v, hue }); box(p, wx, y + 7, 13, 6, hue[2]!, 5); box(p, wx + 1, y + 7, 11, 3, hue[3]!, 5); if (v < 0.3) for (let k = 0; k < 11; k += 2) box(p, wx, y + 7 + k, 13, 1, hue[1]!, 5); else if (v < 0.5) { oval(p, wx + 5, y + 13, 1.6, 1.8, N[0]!, 5); box(p, wx + 2, y + 15, 7, 3, N[0]!, 5); } else if (v < 0.62) { box(p, wx, y + 7, 4, 11, hue[1]!, 5); box(p, wx + 10, y + 7, 3, 11, hue[1]!, 5); } }
        else { line(p, wx + 2, y + 16, wx + 9, y + 8, N[3]!, 5); if (v < 0.3) line(p, wx + 5, y + 16, wx + 12, y + 8, N[3]!, 5); }
        box(p, wx + 6, y + 7, 1, 11, N[0]!, 5); box(p, wx - 2, y + 19, 17, 1, N[3]!, 5); box(p, dir > 0 ? wx + 13 : wx - 1, y + 6, 1, 13, N[3]!, 5);
        if (h2(i, f, seed + 3) < 0.34) { box(p, wx + 1, y + 20, 10, 5, N[3]!, 5); box(p, wx + 1, y + 20, 10, 1, N[5]!, 5); box(p, wx + 3, y + 22, 5, 2, N[1]!, 5); } // an air box
        else if (h2(i, f, seed + 3) < 0.55) { box(p, wx - 3, y + 14, 19, 1, N[4]!, 5); for (let k = 0; k < 19; k += 3) box(p, wx - 3 + k, y + 14, 1, 6, N[3]!, 5); box(p, wx - 3, y + 20, 19, 1, N[4]!, 5); if (v > 0.5) for (let k = 0; k < 5; k++) dot(p, wx + k * 3, y + 13 - (k % 2), L[0]!, 5); } // a balcony
      }
    }
    for (const k of [18, 60]) { const px = dir > 0 ? x1 - k - 17 : x0 + k + 15; box(p, px, ty, 2, gy - 44 - ty, N[3]!, 5); box(p, dir > 0 ? px + 1 : px, ty, 1, gy - 44 - ty, N[4]!, 5); for (let y = ty + 11; y < gy - 50; y += 31) box(p, px - 1, y, 4, 2, N[4]!, 5); }
  };
  house(-14, lx - 62, 1, 52, 46, 28, 25); house(lx - 62, lx, 1, 51); house(rx + 78, 520, -1, 62, 74, 27, 23); house(rx, rx + 78, -1, 61); box(p, -14, 46, 1, 176, N[4]!, 5); box(p, 519, 74, 1, 148, N[3]!, 5);

  // ---- signs: a board or bare tubes, and the light they throw on their wall
  const cold = [lift(pal, CYAN[2]!, 0.16), lift(pal, CYAN[2]!, 0.32), lift(pal, CYAN[3]!, 0.36)], pinks = [lift(pal, PINK[2]!, 0.14), lift(pal, PINK[2]!, 0.3), lift(pal, PINK[2]!, 0.5)], warm = [lift(pal, WARM[2]!, 0.13), lift(pal, WARM[2]!, 0.27), lift(pal, WARM[2]!, 0.42)];
  const board = (x: number, y: number, bw: number, bh: number, s: string, down: boolean, hue: number[], k: number, way: number, z = 6, full = false) => {
    halo(p, x + bw / 2, y + bh / 2, bw / 2 + 26, bh / 2 + 24, hue === P ? pinks : cold, z);
    box(p, x - 1, y - 1, bw + 2, bh + 2, N[0]!, z); box(p, x, y, bw, bh, full ? hue[2]! : hue[0]!, z); box(p, x, y, bw, 1, hue[3]!, z); box(p, x, y + bh - 1, bw, 1, hue[2]!, z); box(p, x, y, 1, bh, hue[3]!, z); box(p, x + bw - 1, y, 1, bh, hue[2]!, z);
    word(p, s, x + (down ? Math.round((bw - 3 * k) / 2) : 4), y + (down ? 5 : Math.round((bh - 5 * k) / 2)), hue[4]!, z, k, down); signs.push({ x: x - 1 + p.ox, y: y - 1, w: bw + 2, h: bh + 2, seed: signs.length + 1, way, k: 4 });
  };
  const tube = (x: number, y: number, rows: string[], o: number, t: number, hue: Table[], way: number, z = 6) => { halo(p, x + rows[0]!.length / 2, y + rows.length / 2, rows[0]!.length / 2 + 22, rows.length / 2 + 18, hue, z); art(p, rows, { o, t }, x, y, z); signs.push({ x: x - 1 + p.ox, y: y - 1, w: rows[0]!.length + 2, h: rows.length + 2, seed: signs.length + 1, way, k: 4 }); };
  for (const q of [-1, 1]) box(p, core.x - 6 + q * 38, gy - 12, 1, 12, N[1]!, 4);
  for (const [x, y, ch] of [[lx, 34, 77], [lx, 118, 40], [rx - 13, 58, 82]] as const) { box(p, x - (x < core.x ? 3 : -13), y + 6, 3, 1, N[3]!, 6); box(p, x - (x < core.x ? 3 : -13), y + ch - 8, 3, 1, N[3]!, 6); }
  board(lx, 34, 13, 77, 'TORUGI', true, P, 2, 1); board(lx, 122, 11, 30, 'ZUBA', true, C, 1, 0); board(rx - 14, 50, 13, 65, 'VESOR', true, C, 2, 0); board(rx - 11, 126, 10, 24, 'PLO', true, P, 1, 2);
  board(lx - 52, 91, 37, 13, 'VUNDO', false, C, 1, 2, 6); tube(lx - 48, 60, EYE, C[3]!, P[4]!, cold, 0); tube(lx - 44, 140, BOWL, P[3]!, C[4]!, pinks, 1);
  tube(w - 66, 131, BONE, C[4]!, C[3]!, cold, 1); board(w - 24, 96, 13, 53, 'HAZU', true, P, 2, 0);
  box(p, rx + 12, 64, 70, 1, N[4]!, 5); halo(p, rx + 46, 84, 60, 40, pinks, 6);   // the bar the neon fish hangs on
  // small ones far away, over the haze
  p = planes[3]!; for (const [x, y, k, c] of [[204, 115, 3, P], [312, 103, 4, C], [181, 135, 3, C], [335, 135, 3, P], [-60, 120, 3, C], [560, 110, 4, P], [700, 132, 3, C]] as const) { box(p, x, y, 5, k * 6 + 1, c[1]!, 3); for (let j = 0; j < k; j++) box(p, x + 1, y + 1 + j * 6, 3, 4, c[3]!, 3); signs.push({ x, y, w: 5, h: k * 6 + 1, seed: signs.length + 1, way: 1, k: 3 }); }
  p = nearPic;

  // ---- the ground floor: shutters on the left, the bakery on the right
  box(p, -14, floor, lx + 14, 44, N[1]!, 6); box(p, -14, floor, lx + 14, 2, N[4]!, 6); box(p, -14, floor + 2, lx + 14, 1, N[0]!, 6);
  for (let k = 0, x = lx - 40; x > -40; k++, x -= 44) { box(p, x, floor + 9, 34, 35, N[0]!, 6); if (k === 0) { box(p, x + 1, floor + 10, 32, 34, C[1]!, 6); box(p, x + 1, floor + 10, 32, 12, C[2]!, 6); box(p, x + 3, floor + 10, 28, 2, C[4]!, 6); for (let i = 0; i < 4; i++) { box(p, x + 3 + i * 8, floor + 19, 6, 21, N[2]!, 6); box(p, x + 4 + i * 8, floor + 21, 4, 8, C[3]!, 6); dot(p, x + 7 + i * 8, floor + 33, i % 2 ? P[3]! : L[1]!, 6); } box(p, x, floor + 3, 34, 6, C[0]!, 6); word(p, 'KIBBO', x + 5, floor + 3, C[4]!, 6); signs.push({ x: x + p.ox, y: floor + 3, w: 34, h: 6, seed: 40, way: 0, k: 4 }); halo(p, x + 17, gy - 8, 40, 34, cold.slice(0, 2), 6); } else { for (let j = floor + 10; j < gy; j += 3) { box(p, x + 1, j, 32, 2, N[2]!, 6); box(p, x + 1, j, 32, 1, N[3]!, 6); } if (k === 1) { line(p, x + 6, floor + 32, x + 14, floor + 20, P[2]!, 6, 2); line(p, x + 14, floor + 20, x + 20, floor + 32, P[2]!, 6, 2); line(p, x + 20, floor + 32, x + 28, floor + 18, P[2]!, 6, 2); } } }
  box(p, rx, floor, 520 - rx, 44, N[1]!, 6); box(p, rx, floor, 520 - rx, 2, N[4]!, 6); box(p, rx, floor + 2, 520 - rx, 1, N[0]!, 6); for (let y = floor + 5; y < gy; y += 5) for (let x = rx + ((y / 5) % 2) * 4; x < 516; x += 9) box(p, x, y, 7, 1, N[2]!, 6);
  {
    const { x, y, w: sw, h: sh } = shop;
    halo(p, x + sw / 2 + 8, y + 12, 86, 52, warm, 7, 0.4);
    box(p, x - 4, y - 5, sw + 30, 38, B[0]!, 7); box(p, x - 4, y - 5, sw + 30, 1, B[2]!, 7); box(p, x - 1, y - 1, sw + 2, sh + 2, B[1]!, 7); box(p, x, y, sw, sh, B[3]!, 7); box(p, x, y, sw, 8, B[4]!, 7); box(p, x, y + 19, sw, 7, B[2]!, 7);
    for (const [j, y1] of [[0, y + 11], [1, y + 19]] as const) { box(p, x, y1, sw, 1, B[1]!, 7); for (let i = 0; i < 8; i++) { const lx2 = x + 2 + i * 7.6, q = h2(i, j, 66); if (q < 0.12) continue; if (q < 0.55) { box(p, lx2, y1 - 3, 6, 3, B[2]!, 7); box(p, lx2 + 1, y1 - 4, 4, 1, B[1]!, 7); dot(p, lx2 + 2, y1 - 3, B[4]!, 7); dot(p, lx2 + 4, y1 - 3, B[4]!, 7); } else if (q < 0.8) { oval(p, lx2 + 2, y1 - 2, 2, 1.4, B[1]!, 7); dot(p, lx2 + 1, y1 - 3, B[2]!, 7); } else { box(p, lx2 + 1, y1 - 7, 1, 7, B[1]!, 7); box(p, lx2 + 3, y1 - 6, 1, 6, B[1]!, 7); } } }
    for (const i of [0, 21, 41]) box(p, x + i, y, 1, sh, B[1]!, 7); box(p, x - 2, y + sh, sw + 4, 2, B[2]!, 7);
    const dx = x + sw + 5; box(p, dx, y - 1, 15, 34, B[1]!, 7); box(p, dx + 2, y + 1, 11, 20, B[3]!, 7); box(p, dx + 3, y + 2, 9, 7, B[4]!, 7); box(p, dx + 2, y + 24, 11, 7, B[0]!, 7); box(p, dx + 11, y + 21, 1, 3, B[4]!, 7);
    for (let i = 0; i < sw + 30; i++) { const s = Math.floor(i / 6) % 2; for (let j = 0; j < 8; j++) dot(p, x - 4 + i, y - 10 + j, s ? (j < 2 ? B[4]! : B[3]!) : j < 2 ? B[2]! : B[1]!, 8); dot(p, x - 4 + i, y - 2, i % 6 === 0 || i % 6 === 5 ? B[0]! : s ? B[2]! : B[1]!, 8); }
    box(p, x + 14, y - 24, 53, 13, B[0]!, 8); box(p, x + 14, y - 24, 53, 1, B[2]!, 8); box(p, x + 14, y - 12, 53, 1, B[1]!, 8); word(p, 'BAKERY', x + 17, y - 23, B[4]!, 8, 2);
  }
  box(p, lx - 52, 90, 37, 1, N[4]!, 6);
  // ---- wires across the street, close to the eye; the crows sit on them
  for (let x = -14; x < 520; x++) for (let k = 0; k < 3; k++) dot(p, x, WIRES[k]!(x), N[0]!, 8);

  p = near;
  districts({ p, pal, signs, panes, cold, pinks, board, tube });

  // the street itself; what it gives back is painted for each moment
  const down = (r: number[], n: number, t: Table, to: number) => r.forEach((c, i) => { t[c] = i - n < 0 ? to : r[i - n]!; }), table = (a: number, b: number) => { const t = Uint8Array.from(pal, (_, i) => i); down(N, a, t, N[0]!); down([...N, ...V], a, t, N[0]!); down(C, b, t, N[1]!); down(P, b, t, N[1]!); down(B, b, t, N[1]!); down(L, b, t, N[2]!); down(A, 1, t, N[4]!); return t; };
  const off = table(1, 3), dark = table(2, 9); for (const c of [...C, ...P, ...L]) off[c] = N[2]!; off[C[4]!] = off[P[4]!] = N[4]!; off[C[3]!] = off[P[3]!] = N[3]!;
  const sea = table(1, 1); for (const c of [N[0]!, N[1]!]) sea[c] = C[0]!; sea[N[2]!] = sea[N[3]!] = C[0]!; sea[N[4]!] = N[3]!;
  const W = near.w, town: Town = { h, panes, planes, rail: track, near, signs, off, dark, out: Uint8Array.from(pal, (_, i) => (i ? N[1]! : 0)), wet: table(1, 1), dull: table(1, 2), sea, fog: [lift(pal, pal[V[0]!]!, 0.13), lift(pal, pal[V[1]!]!, 0.24)], warm, cold, pinks, ground: new Uint8Array(W * DEEP), smear: new Int8Array(W * DEEP) };
  for (let d = 0; d < DEEP; d++) for (let X = 0; X < W; X++) {
    const i = d * W + X, k = Math.max(0, d - 3) / DEEP, wet = noise2((X - AT + 600) / (30 + k * 40), (GY + d) / (3 + k * 6), 91) > 0.42, park = X < CANAL[0]! - 4, pond = Math.hypot((X - 128) / 40, (d - 36) / 15) < 1 + (noise2(X / 7, d / 4, 95) - 0.5) * 0.25;
    town.ground[i] = park ? (pond ? 2 : 3) : (X >= CANAL[0]! && X < CANAL[1]!) || X >= DOCK[0]! ? (d > 5 ? 2 : 0) : wet ? 1 : 0;
    town.smear[i] = town.ground[i] ? 0 : Math.round((h2((X - AT) >> 2, GY + d, 92) - 0.5) * (4 + k * 9));
  }
  for (let i = panes.length; i--;) { const q = panes[i]!, z0 = q.x < CANAL[1]! ? 6 : 5; let free = true; for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) { const X = q.x + x; if (X < 0 || X >= W || near.z[(q.y + y + oy) * W + X]! > z0) free = false; } if (!free) panes.splice(i, 1); }   // only windows nothing stands before
  return town;
}
const WIRES = [[14, 40, 26], [22, 30, 34], [64, 52, 20]].map(([a, b, sag]) => (x: number) => a! + (b! - a!) * x / 504 + Math.sin(clamp(x / 504, 0, 1) * Math.PI) * sag!);
export const wireAt = (k: number, X: number) => Math.round(WIRES[k]!(X - AT));
