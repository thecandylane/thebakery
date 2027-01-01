// Orbit, what is far: the gas, the moons, the planet that turns and its ring. All in cells (G screen pixels), measured from the foot of the screen as in Neon rain.
// Three planes slide behind the towns: the gas and the stars, the moons, and the planet with its ring. The chosen picture stands where the desk opens.
import { clamp, clean, dith, dot, fbm, h2, noise2, paper, smooth } from './paper.ts';
import type { Pix } from './paper.ts';

export const VOID = ['#07080D', '#0B0F15', '#10181E', '#172528'], JADE = ['#133330', '#1C5247', '#2E7862', '#5FAA87'], ROSE = ['#2A1826', '#4D2838', '#7E404E', '#B4675E', '#E29F82'];
export const LAND = ['#3A2A2B', '#6C4839', '#A6764D', '#D2AB73'], CLOUD = ['#8B8886', '#C7BCA8', '#EEE3C8'], DARK = ['#090B16', '#101327', '#191E3A'], AMBER = ['#79481E', '#E8A03C', '#FFE29A'], RIM = ['#3FA99B', '#A5F0D2'];
export const IRON = ['#262A33', '#535B66', '#8E969E'], RED = ['#E2503F'], STAR = ['#34437C', '#7F9FE6', '#D8E7FF'];
export const PAL = ['#000000', ...VOID, ...JADE, ...ROSE, ...LAND, ...CLOUD, ...DARK, ...AMBER, ...RIM, ...IRON, ...RED, ...STAR];
const at = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
export const O = at(1, 4), J = at(5, 4), R = at(9, 5), F = at(14, 4), C = at(18, 3), K = at(21, 3), A = at(24, 3), M = at(27, 2), I = at(29, 3), X = 32, S = at(33, 3);
export const pick = (r: number[], v: number) => r[clamp(Math.floor(v), 0, r.length - 1)]!;

export const FOOT = 287, WIDE = 1600, OUT = 48, MID = 633, HOME = 381, SPAN = 870;                    // MID: the cell of the world in the middle of the chosen picture; SPAN: the widest screen in cells
export const SLIDE = { gas: 0.07, moon: 0.13, ball: 0.24, cloud: 0.55 };
export const seen = (cell: number, k: number) => (cell - MID) * k + 252;                                // what a cell of the world is on a plane that slides k times as fast
type V3 = [number, number, number];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: V3): V3 => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n]; };
export const sunAt = (hour: number): V3 => { const noon = (1 - Math.cos((hour / 24) * Math.PI * 2)) / 2; return unit([-0.86 + noon * 0.3, -0.42, -0.24 + noon * 0.86]); };   // how far the sun stands on our side

export interface Plane { p: Pix; ox: number }   // ox: where its cell 0 lies in it
const plane = (k: number, h: number): Plane => ({ p: paper(Math.ceil((WIDE + OUT) * k) + SPAN + 40, h), ox: Math.ceil(MID * k) - 252 + (SPAN >> 1) });

// ---- the gas: jade from the left, rose from the right, a dark lane between, and calm where the windows stand
export interface Twinkle { x: number; y: number; k: number }
export function gas(h: number): Plane & { stars: Twinkle[] } {
  const q = plane(SLIDE.gas, h), { p, ox } = q, oy = h - FOOT, w = 504, stars: Twinkle[] = [];
  for (let Y = 0; Y < h; Y++) for (let x0 = 0; x0 < p.w; x0++) {
    const x = x0 - ox, y = Y - oy, a = x / w, b = y / FOOT, n = fbm(x / 70, y / 60, 3, 3), e = fbm(x / 74 + n * 2.6, y / 46 - n * 1.4, 5, 5), g = fbm(x / 66 - n * 2.2, y / 40 + n * 2, 15, 5), calm = smooth(0.08, 0.42, Math.hypot((a - 0.5) * 1.05, (b - 0.42) * 0.8));
    const thread = (1 - Math.abs(2 * fbm(x / 40 + n * 3, y / 34 + e * 2, 25, 4) - 1)) ** 5, dim = 0.13 * smooth(0.24, 0.08, Math.hypot(a - 0.795, (b - 0.19) * 0.7)), up = b < 0 ? -b * 0.22 : 0;
    const l = e * 1.5 - 0.66 - Math.min(0.6, Math.abs(a - 0.24 - (0.4 - b) * 0.5)) - 0.3 * smooth(0.42, 0.62, b) + calm * 0.13 + thread * 0.17 - dim - up, m0 = g * 1.6 - 0.68 - Math.min(0.62, Math.abs(a - 0.9 + (0.45 - b) * 0.45) * 1.15) + calm * 0.13 + thread * 0.17 - dim - up, m = m0 > 0.4 ? 0.4 + (m0 - 0.4) * 0.4 : m0, t = (dith(x0, Y) - 0.5) * 0.03;
    p.px[Y * p.w + x0] = l > m ? pick([O[0]!, O[1]!, O[2]!, O[3]!, J[0]!, J[1]!, J[2]!, J[3]!], (l + t) * 12.5 + 1.2) : pick([O[0]!, O[1]!, R[0]!, R[0]!, R[1]!, R[2]!, R[3]!, R[4]!], (m + t) * 12.5 + 1.2);
  }
  clean(p, 2);
  for (let k = 0, n = Math.round(p.w * h / 440); k < n; k++) { const x = Math.floor(h2(k, 1, 21) * p.w), y = Math.floor(h2(k, 2, 21) * h), v = h2(k, 3, 21); dot(p, x, y, v < 0.6 ? S[0]! : v < 0.86 ? S[1]! : v < 0.94 ? R[4]! : S[2]!, 0); if (v > 0.965) { for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(p, x + i!, y + j!, S[1]!, 0); for (const [i, j] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) dot(p, x + i!, y + j!, S[0]!, 0); } if (v > 0.8) stars.push({ x, y, k }); }
  return { ...q, stars };
}

// ---- two moons on their own plane: the grey one of the picture, and a small red one over the towns
export function moons(h: number, hour: number): Plane {
  const q = plane(SLIDE.moon, h), sun = sunAt(hour); q.p.px.fill(0);
  for (const [cell, y, r, warm] of [[633 - (252 - 174) / SLIDE.moon, 57, 10, 0], [1420, 40, 6, 1], [40, 96, 4, 0]] as const) { const mx = seen(cell, SLIDE.moon) + q.ox, my = y + h - FOOT; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j) / (r + 0.3); if (d >= 1) continue; const l = dot3([i / r, j / r, Math.sqrt(1 - d * d)], unit([sun[0], sun[1], 0.12])), c = h2(Math.floor((i + 20) / 3), Math.floor((j + 20) / 3), 23) < 0.25 ? 0.8 : 0; dot(q.p, mx + i, my + j, l < 0 ? O[l > -0.2 ? 2 : 1]! : pick(warm ? [R[0]!, R[1]!, R[2]!, R[3]!, R[4]!] : [I[0]!, I[1]!, I[2]!, C[1]!, C[2]!], l * 5.6 - c + 0.4), 0); } }
  return q;
}

// ---- the planet. Its map is made once; a frame turns a few rows of the ball under the light, so a whole turn takes a quarter of an hour and costs nothing one can feel.
export const TURN = 900;                                                                               // seconds for one turn
const MW = 900, MH = 450, TAU = Math.PI * 2;
let map: { land: Float32Array; cl: Float32Array; town: Uint8Array } | null = null;
function chart() {
  if (map) return map; const land = new Float32Array(MW * MH), cl = new Float32Array(MW * MH), town = new Uint8Array(MW * MH);
  const one = (lon: number, lat: number) => { const wx = fbm(lon * 3, lat * 5, 31, 3); return [fbm(lon * 4.6 + wx, lat * 6.2 + 3, 33, 5), fbm(lon * 6 + wx * 2.4 + lat * 5, lat * 15 - wx * 2, 37, 5)] as const; };
  for (let j = 0; j < MH; j++) { const lat = (j / MH - 0.5) * Math.PI; for (let i = 0; i < MW; i++) { const l1 = i / MW * TAU, lon = l1 > Math.PI ? l1 - TAU : l1, o = j * MW + i; let [a, b] = one(lon, lat); if (lon > Math.PI - 0.5) { const [c, d] = one(lon - TAU, lat), u = smooth(Math.PI - 0.5, Math.PI, lon); a += (c - a) * u; b += (d - b) * u; } land[o] = a; cl[o] = b;
    const coast = 1 - Math.min(1, Math.abs(a - 0.56) * 15), t = noise2(lon * 30, lat * 34, 41), road = Math.min(Math.abs(noise2(lon * 17, lat * 17, 43) - 0.5), Math.abs(noise2(lon * 13, lat * 21, 44) - 0.5)); if (a > 0.525) { const v = t * 0.95 + coast * 0.42 + h2(i, j, 42) * 0.5; town[o] = v > 1.24 ? 3 : v > 1.06 ? 2 : v > 0.93 || (road < 0.017 && h2(i >> 1, j, 46) < 0.75) ? 1 : 0; } } }
  return (map = { land, cl, town });
}
export interface Ball { q: Plane; r: number; cx: number; cy: number; idx: Int32Array; lon: Float32Array; lat: Float32Array; lit: Float32Array; shade: Float32Array; rows: Int32Array; top: number; song: number; hour: number }   // idx: the pixels of the ball, row by row; rows: where each row begins in it
const TILT = 0.8, OPEN = 0.23, U: V3 = [Math.cos(TILT), -Math.sin(TILT), 0], V: V3 = [-Math.sin(TILT) * OPEN, -Math.cos(TILT) * OPEN, Math.sqrt(1 - OPEN * OPEN)], AXIS: V3 = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
const band = (q: number) => { // how far out, in planet radii; what the ring is made of there, 0 is a gap. Few broad bands: the windows stand beside it
  if (q < 1.24 || q > 1.63 || (q > 1.432 && q < 1.466) || (q > 1.6 && q < 1.612)) return 0; const u = (q - 1.2) * 74, k = Math.floor(u / 4.4); return 0.42 + 0.44 * h2(k, 2, 9) + (h2(Math.floor(u), 1, 9) - 0.5) * 0.12 - (q < 1.29 ? 0.2 : 0);
};
export function ball(h: number, hour: number): Ball {
  const q = plane(SLIDE.ball, h), { p, ox } = q, oy = h - FOOT, r = FOOT * 0.98, cx = 504 * 0.4 + ox, cy = FOOT * 0.545 + r + oy, sun = sunAt(hour); p.px.fill(0);
  const y0 = Math.max(0, Math.floor(cy - r) - 7), idx: number[] = [], rows = new Int32Array(h + 1), lon: number[] = [], lat: number[] = [], lit: number[] = [], shade: number[] = [];
  for (let y = 0; y < h; y++) { rows[y] = idx.length; if (y < y0) continue; for (let x = Math.max(0, Math.floor(cx - r - 8)); x < Math.min(p.w, cx + r + 8); x++) {
    const X0 = (x + 0.5 - cx) / r, Y0 = (y + 0.5 - cy) / r, d = Math.hypot(X0, Y0), i = y * p.w + x;
    if (d >= 1) { const e = (d - 1) * r; if (e > 6) continue; const l = dot3([X0 / d, Y0 / d, 0], sun) + 0.28, s = l * 6 - e * 0.95 + (dith(x, y) - 0.5) * 0.5; if (s > 0.6) p.px[i] = s > 4.2 ? M[1]! : s > 2.6 ? M[0]! : s > 1.5 ? J[2]! : J[0]!; continue; }   // the air, seen from the side
    const n: V3 = [X0, Y0, Math.sqrt(1 - d * d)]; p.z[i] = 2; idx.push(i); lat.push(Math.asin(clamp(dot3(n, AXIS), -1, 1))); lon.push(Math.atan2(dot3(n, V), dot3(n, U))); lit.push(dot3(n, sun));
    let k = 1; const den = dot3(sun, AXIS), t = -dot3(n, AXIS) / den; if (t > 0) { const b = band(Math.hypot(n[0] + sun[0] * t, n[1] + sun[1] * t, n[2] + sun[2] * t)); if (b) k = 1 - b * 0.55; } shade.push(k);
  } } rows[h] = idx.length;
  const b: Ball = { q, r, cx, cy, idx: Int32Array.from(idx), lon: Float32Array.from(lon), lat: Float32Array.from(lat), lit: Float32Array.from(lit), shade: Float32Array.from(shade), rows, top: y0, song: -1, hour }; turn(b, 0, y0, h); return b;
}
export function turn(b: Ball, t: number, y0: number, y1: number) { // the rows from y0 to y1, as the planet stands at t
  const m = chart(), { p } = b.q, w = p.w, off = (t / TURN) * MW;
  for (let o = b.rows[y0]!, end = b.rows[Math.min(p.h, y1)]!; o < end; o++) {
    const i = b.idx[o]!, x = i % w, y = (i / w) | 0, a = b.lat[o]!, l0 = b.lit[o]!, u = (((b.lon[o]! / TAU * MW - off) % MW) + MW * 2) % MW, v = (a / Math.PI + 0.5) * (MH - 1.01), i0 = u | 0, j0 = v | 0, fu = u - i0, fv = v - j0, i1 = (i0 + 1) % MW, n0 = j0 * MW, n1 = n0 + MW;
    const mixed = (g: Float32Array) => (g[n0 + i0]! * (1 - fu) + g[n0 + i1]! * fu) * (1 - fv) + (g[n1 + i0]! * (1 - fu) + g[n1 + i1]! * fu) * fv, land = mixed(m.land), cl = mixed(m.cl), cover = cl < 0.52 ? 0 : smooth(0.52, 0.7, cl), dx = (x + 0.5 - b.cx) / b.r, dy = (y + 0.5 - b.cy) / b.r, edge = (1 - Math.sqrt(dx * dx + dy * dy)) * b.r; let c: number;
    if (l0 < 0.02) { // night: the sea is a little darker than the land, and where people live there is light
      c = K[land > 0.53 ? 1 : 0]!; if (l0 > -0.1) c = land > 0.53 ? K[2]! : K[1]!; if (cover > 0.55) c = K[2]!;
      const q = cover < 0.5 && l0 < -0.035 ? m.town[n0 + i0]! : 0; if (q) { c = A[q - 1]!; if (b.song >= 0 && Math.abs(x / w - b.song) < 0.05) c = q > 1 ? C[2]! : A[2]!; }
      if (edge < 1.6 && l0 > -0.35) c = J[0]!;
    } else {
      const g = (dith(x, y) - 0.5) * 0.5, z = clamp(l0 * 1.35 + 0.1, 0, 1) * b.shade[o]! * 4.6 + g;
      if (cover > 0.3) c = z < 0.9 ? K[2]! : z < 1.5 ? R[1]! : z < 2.1 ? I[1]! : cover > 0.72 ? pick(C, z - 2.3 - (cl - 0.7) * 3) : pick(C, z - 3 - (cover < 0.45 ? 0.9 : 0));
      else if (land > 0.53) c = z < 0.7 ? K[2]! : pick(F, z - 1.15 + (land - 0.62) * 9);
      else c = z < 0.7 ? K[1]! : pick(J, z - 1.75 + (land > 0.51 ? 1 : 0) + (cl - 0.5) * 2);
      if (l0 < 0.15 && cover > 0.3) c = l0 + g * 0.05 < 0.06 ? R[1]! : l0 + g * 0.05 < 0.11 ? R[2]! : cover > 0.6 ? R[3]! : R[2]!; if (edge < 5 && l0 > 0) { const e = l0 * 6 + 1.2 - edge; if (e > 2.4) c = M[1]!; else if (e > 0.9) c = M[0]!; }
    }
    p.px[i] = c;
  }
}
// ---- the ring, on paper of its own: the near half in front of the planet, the far half behind
export function ring(b: Ball): Pix {
  const { p } = b.q, w = p.w, h = p.h, out = paper(w, h), sun = sunAt(b.hour); out.px.fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x + 0.5 - b.cx) / b.r, dy = (y + 0.5 - b.cy) / b.r, a = dx * U[0] + dy * U[1], q0 = (dx * V[0] + dy * V[1]) / (OPEN * OPEN), q = Math.hypot(a, q0), m = band(q); if (!m) continue;
    const i = y * w + x, z = q0 * V[2]; if (z < 0 && p.z[i] === 2) continue; const P3: V3 = [a * U[0] + q0 * V[0], a * U[1] + q0 * V[1], z], s = dot3(P3, sun), away = Math.hypot(P3[0] - sun[0] * s, P3[1] - sun[1] * s, P3[2] - sun[2] * s), dark = s < 0 && away < 1 ? smooth(1.0, 0.94, away) : 0;
    const v = (m - 0.3) * 4.6 * (1 - dark * 0.9) + (noise2(Math.atan2(q0, a) * 5 + 40, q * 3, 49) - 0.5) * 0.7 + 0.3;
    out.px[i] = dark > 0.6 ? pick([K[1]!, K[2]!, R[0]!, F[0]!], v * 1.8) : pick([R[0]!, R[1]!, R[1]!, R[2]!, C[0]!, F[3]!, C[1]!], v * 1.6 + 0.6);
  }
  return out;
}
export const onRing = (b: Ball, q: number, a: number): { x: number; y: number; near: boolean } => { const c = Math.cos(a) * q, s = Math.sin(a) * q; return { x: b.cx + (c * U[0] + s * V[0]) * b.r, y: b.cy + (c * U[1] + s * V[1]) * b.r, near: s * V[2] >= 0 }; };   // a crumb of ice on its way round
