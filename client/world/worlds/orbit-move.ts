// Orbit, as it moves: the planes slide past each other, the planet turns under its light, ice sparkles in the ring, the glaze of the bakery goes round, the wheel carries people, somebody lives behind
// the lit windows, and now and then the sun throws grains at it all. Each plane is painted once (orbit-sky.ts, orbit-town.ts) and kept as a picture for each quarter of an hour; a frame puts slices of
// those on each other. The engine draws the living ones between back, mid and front. All of it is a pure function of the world and t.
import { G, clamp, h2, noise2, rgbOf, smooth } from './neon-kit.ts';
import type { Brush, Ctx } from './neon-kit.ts';
import { mix } from './paper.ts';
import { A, C, F, I, J, K, M, O, PAL, R, S, SLIDE, ball, gas, moons, onRing, ring, seen, turn } from './orbit-sky.ts';
import type { Ball, Twinkle } from './orbit-sky.ts';
import { DOME, FRAME, GANTRY, HOME, HULL, LEVELS, LIFT, SAILS, SHOP, TOWER, WHEEL, near } from './orbit-town.ts';
import type { Near } from './orbit-town.ts';

const make = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
interface Pic { c: HTMLCanvasElement; w: number }
interface Globe { b: Ball; c: HTMLCanvasElement; x: Ctx; d: ImageData; v: Uint32Array; x0: number; y0: number; w: number; h: number; row: number; at: number; song: number }   // the planet: painted row by row behind the scenes, and shown when a whole new picture of it is done
interface Set { ch: number; hour: number; pal: string[]; sky: Pic; stars: Twinkle[]; gasX: number; moon: Pic; moonX: number; globe: Globe; ring: Pic; cloud: Pic; cloudX: number; near: Pic; glass: Pic; town: Near; puffs: HTMLCanvasElement[][] }
const sky = new Map<number, ReturnType<typeof gas>>(), towns = new Map<number, Near>();   // one for each height of screen; the last two are kept
let set: Set | null = null;
const kept = <T>(m: Map<number, T>, h: number, f: (h: number) => T): T => { let v = m.get(h); if (!v) { m.set(h, v = f(h)); if (m.size > 2) m.delete(m.keys().next().value!); } return v; };
const inkOf = (pal: string[]) => Uint32Array.from(pal, (v) => { const [r, g, b] = rgbOf(v); return (255 << 24 | b! << 16 | g! << 8 | r!) >>> 0; });
const picture = (px: Uint8Array, w: number, h: number, ink: Uint32Array): Pic => { const c = make(w, h), x = c.getContext('2d')!, d = x.createImageData(w, h), v = new Uint32Array(d.data.buffer); for (let i = 0; i < v.length; i++) { const q = px[i]!; if (q) v[i] = ink[q]!; } x.putImageData(d, 0, 0); return { c, w }; };

// What the world keeps for its own picture and life. Nothing here is read by the engine.
export interface Mine { wind: number; flare: number; hits: { x: number; y: number; t: number }[]; song: number; lights: number; look: { x: number; what: string } | null; storm?: number }   // wind: the grains the sun throws, 0 to 1; flare: how bright the shields burn; song: a wave of light that runs through all lamps, the cell where it is now
export const mine = (w: any): Mine => (w.orbit ??= { wind: 0, flare: 0, hits: [], song: -1, lights: 0, look: null });
export const px = (X: number) => X * G;                                 // a cell of the world in the pixels the living ones are measured in
export const oyOf = (w: any) => FRAME(Math.ceil(w.H / G));
export const py = (w: any, y: number) => (y + oyOf(w)) * G;
export const day = (hour: number) => smooth(5.5, 8.5, hour) * smooth(20, 17.5, hour);

// By day the sun stands on our side: metal is bright and the gas pales beside it. By night the towns are blue, and the gas and the lamps have the sky to themselves.
const TOWNS = (d: number) => PAL.map((c, i) => (i >= C[0]! && i <= C[2]! ? mix(c, '#5A6FB0', (1 - d) * 0.34) : i >= I[0]! && i <= I[2]! ? mix(c, '#2A3766', (1 - d) * 0.36) : c));
const GAS = (d: number) => PAL.map((c, i) => (i > O[3]! && i <= R[4]! ? mix(c, '#0B0F15', d * 0.34) : c));

const puffs = (cols: string[]) => cols.map((col, s) => [2, 3, 4, 6].map((r) => { const n = r * 2 + 3, c = make(n, n), x = c.getContext('2d')!; x.fillStyle = col; x.globalAlpha = s ? 0.34 : 0.2; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot(i - n / 2 + 0.5, j - n / 2 + 0.5) / r < 0.9 + (noise2(i / 2, j / 2, r) - 0.5) * 0.6) x.fillRect(i, j, 1, 1); return c; }));
function globe(b: Ball, ink: Uint32Array): Globe {
  const p = b.q.p, x0 = Math.max(0, Math.floor(b.cx - b.r - 8)), w = Math.min(p.w, Math.ceil(b.cx + b.r + 8)) - x0, y0 = b.top, h = p.h - y0, c = make(w, h), x = c.getContext('2d')!, d = x.createImageData(w, h), g: Globe = { b, c, x, d, v: new Uint32Array(d.data.buffer), x0, y0, w, h, row: 0, at: 0, song: -1 }; copy(g, ink); return g;
}
function copy(g: Globe, ink: Uint32Array) { const p = g.b.q.p; for (let j = 0; j < g.h; j++) { const a = (g.y0 + j) * p.w + g.x0; for (let i = 0, o = j * g.w; i < g.w; i++, o++) { const q = p.px[a + i]!; g.v[o] = q ? ink[q]! : 0; } } g.x.putImageData(g.d, 0, 0); }
let ink: Uint32Array;
function roll(g: Globe, t: number, song: number) { // ten rows of the next picture a frame; about half a second for the whole of it
  if (Math.abs(t - g.at) > 4) { turn(g.b, t, g.y0, g.b.q.p.h); copy(g, ink); g.at = t; g.row = 0; return; }   // the first time, and after a long rest
  if (g.row === 0) { if (t - g.at < 0.45 && song === g.song) return; g.at = t; g.song = song; g.b.song = song; }
  const y = g.y0 + g.row; turn(g.b, g.at, y, Math.min(g.b.q.p.h, y + 10)); g.row += 10; if (g.row >= g.h) { g.row = 0; copy(g, ink); }
}
function scene(w: any): Set {
  const ch = Math.ceil(w.H / G), hour = Math.round((w.hour ?? 23) * 4) / 4; if (set && set.ch === ch && set.hour === hour) return set;
  const d = day(hour), q = kept(sky, ch, gas), town = kept(towns, ch, near), pal = TOWNS(d), far = inkOf(PAL), n = inkOf(pal), m = moons(ch, hour), b = ball(ch, hour), rg = ring(b), same = set?.ch === ch ? set : null; ink = far;
  return (set = { ch, hour, pal, sky: picture(q.p.px, q.p.w, ch, inkOf(GAS(d))), stars: q.stars, gasX: q.ox, moon: picture(m.p.px, m.p.w, ch, far), moonX: m.ox, globe: globe(b, far), ring: picture(rg.px, rg.w, ch, far), cloud: picture(town.cloud.px, town.cloud.w, ch, n), cloudX: town.cloud.ox, near: picture(town.p.px, town.p.w, ch, n), glass: picture(town.glass.px, town.glass.w, ch, n), town, puffs: same?.puffs ?? puffs(['#8B8886', '#C7BCA8']) });
}

export const brush = (c: Ctx, w: any): Brush => { const s = scene(w); return { c, ox: -Math.round(w.cam / G), oy: s.town.p.oy, pal: s.pal, cw: Math.ceil(w.W / G) }; };
export const put = (b: Brush, X: number, y: number, w: number, h: number, col: number) => { b.c.fillStyle = b.pal[col]!; b.c.fillRect((Math.round(X) + b.ox) * G, (Math.round(y) + b.oy) * G, Math.round(w) * G, Math.round(h) * G); };
export const inView = (b: Brush, X: number, w: number) => X + w + b.ox > 0 && X + b.ox < b.cw;
export const ray = (b: Brush, x0: number, y0: number, x1: number, y1: number, col: number) => { const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) put(b, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 1, 1, col); };
const lay = (c: Ctx, p: HTMLCanvasElement, sx: number, s: Set, cw: number) => { const x0 = Math.max(0, -sx), x1 = Math.min(cw, p.width - sx); if (x1 > x0) c.drawImage(p, sx + x0, 0, x1 - x0, s.ch, x0 * G, 0, (x1 - x0) * G, s.ch * G); };
const at = (b: Brush, ox: number, k: number) => Math.round(seen(-b.ox + b.cw / 2, k)) + ox - (b.cw >> 1);   // the first cell of that plane on the screen
export const ballAt = (b: Brush, w: any) => { const s = scene(w), q = s.globe.b; return { x: q.cx - at(b, q.q.ox, SLIDE.ball) - b.ox, y: q.cy - b.oy, r: q.r }; };   // where the planet stands just now, in cells of the town

export function back(c: Ctx, w: any, t: number) {
  const s = scene(w), b = brush(c, w), m = mine(w); c.imageSmoothingEnabled = false;
  const g0 = at(b, s.gasX, SLIDE.gas); lay(c, s.sky.c, g0, s, b.cw);
  for (const q of s.stars) { const x = q.x - g0; if (x < 0 || x >= b.cw) continue; const u = Math.sin(t * (0.5 + h2(q.k, 4, 21) * 1.3) + q.k); if (u > 0.55) { c.fillStyle = PAL[u > 0.86 ? S[2]! : S[1]!]!; c.fillRect(x * G, q.y * G, G, G); } else if (u < -0.8) { c.fillStyle = PAL[O[1]!]!; c.fillRect(x * G, q.y * G, G, G); } }
  lay(c, s.moon.c, at(b, s.moonX, SLIDE.moon), s, b.cw);
  const q = s.globe, p0 = at(b, q.b.q.ox, SLIDE.ball); roll(q, t, m.song >= 0 ? m.song : -1); c.drawImage(q.c, 0, 0, q.w, q.h, (q.x0 - p0) * G, q.y0 * G, q.w * G, q.h * G);
  passing(c, s, b, q.b, p0, t, false); lay(c, s.ring.c, p0, s, b.cw); passing(c, s, b, q.b, p0, t, true);
  w.moment?.m.sky?.(c, w, w.moment);   // what of a big moment stands over the planet, behind the cloud and the towns
  lay(c, s.cloud.c, at(b, s.cloudX, SLIDE.cloud), s, b.cw); lightning(c, s, b, t);
}
function passing(c: Ctx, s: Set, b: Brush, q: Ball, p0: number, t: number, front: boolean) { // blocks of ice that go round in the ring, and ships on their way down to the planet
  for (let k = 0; k < 90; k++) { const r = 1.25 + h2(k, 1, 71) * 0.36, a = h2(k, 2, 71) * 6.283 + t * 0.011 / r ** 1.5, o = onRing(q, r, a); if (o.near !== front) continue; const x = Math.round(o.x - p0), y = Math.round(o.y); if (x < 0 || x >= b.cw || y < 0 || y >= s.ch) continue; const v = Math.sin(t * (0.9 + h2(k, 3, 71) * 1.6) + k * 5); if (v < 0.25) continue; c.fillStyle = PAL[v > 0.9 ? S[2]! : v > 0.7 ? C[2]! : C[0]!]!; c.fillRect(x * G, y * G, G, G); if (v > 0.965) { c.fillStyle = PAL[S[1]!]!; c.fillRect((x - 1) * G, y * G, G * 3, G); c.fillRect(x * G, (y - 1) * G, G, G * 3); c.fillStyle = PAL[S[2]!]!; c.fillRect(x * G, y * G, G, G); } }
  if (front) for (let k = 0; k < 5; k++) { const span = 46 + k * 9, u = (t / span + h2(k, 5, 72)) % 1, n = Math.floor(t / span + h2(k, 5, 72)), a = -2.3 + h2(k, n, 73) * 1.6, r0 = 1.12 - u * 0.2, x = Math.round(q.cx + Math.cos(a + u * 0.5) * q.r * r0 - p0), y = Math.round(q.cy + Math.sin(a + u * 0.5) * q.r * r0); for (let i = 0; i < 5; i++) { c.fillStyle = PAL[i ? (i < 3 ? S[1]! : S[0]!) : S[2]!]!; c.globalAlpha = 1 - i * 0.2; c.fillRect((x - Math.round(i * Math.cos(a + 1.3))) * G, (y - Math.round(i * Math.sin(a + 1.3))) * G, G, G); } c.globalAlpha = 1; }
}
function lightning(c: Ctx, s: Set, b: Brush, t: number) { // a pale light goes through the bank of cloud now and then, from inside
  const n = Math.floor(t / 7), u = (t / 7) % 1; if (u > 0.09 || h2(n, 1, 74) < 0.35) return; const x = Math.round(s.cloudX - 60 - h2(n, 2, 74) * 300 - at(b, s.cloudX, SLIDE.cloud)), y = Math.round(FRAME(s.ch) + 196 + h2(n, 3, 74) * 50); if (x < -50 || x > b.cw + 50) return;
  c.globalAlpha = 0.16 * (1 - u / 0.09); c.fillStyle = PAL[S[2]!]!; for (let k = 0; k < 3; k++) { const r = 40 - k * 11; for (let j = -r; j <= r; j += 2) { const hw = Math.round(Math.sqrt(r * r - j * j) * 1.3); c.fillRect((x - hw) * G, (y + Math.round(j * 0.5)) * G, hw * 2 * G, G); } } c.globalAlpha = 1;
}

export function mid(c: Ctx, w: any, t: number) {
  const s = scene(w), b = brush(c, w), m = mine(w); c.imageSmoothingEnabled = false;
  if (inView(b, WHEEL.x - 62, 124)) wheel(b, t, false);
  lay(c, s.near.c, -b.ox, s, b.cw);
  windows(b, s, m, t); glints(b, t); tower(b, t); donut(b, s, t); baker(b, t); yard(b, t); garden(b, w, t);
  if (inView(b, WHEEL.x - 62, 124)) wheel(b, t, true);
  lamps(b, m, t);
}

// ---- somebody lives behind each lit window
function windows(b: Brush, s: Set, m: Mine, t: number) {
  for (const q of s.town.panes) { if (!inView(b, q.x, q.w)) continue;
    const i = q.k, span = 24 + h2(i, 1, 611) * 30, n = Math.floor(t / span + h2(i, 2, 611)), u = (t / span + h2(i, 2, 611)) % 1, what = h2(i, n, 612), sung = m.song >= 0 && Math.abs(q.x / 1600 - m.song) < 0.035, rect = (x: number, y: number, w: number, h: number, col: number) => { const x0 = Math.max(0, Math.round(x)), x1 = Math.min(q.w, Math.round(x + w)); if (x1 > x0) put(b, q.x + x0, q.y + y, x1 - x0, Math.min(h, q.h - y), col); };
    if (sung) { rect(0, 0, q.w, q.h, q.hue.at(-1)!); continue; }
    if (what < 0.2) { if (u > 0.05 && u < 0.95) rect(0, 0, q.w, q.h, O[2]!); } else { rect(0, 0, q.w, q.h, q.hue[2]!); rect(0, 0, q.w, 1, q.hue[3] ?? q.hue[2]!); if (what < 0.55) { const x = (u * 2.6 % 1) * (q.w + 6) - 3; if (u < 0.77) rect(u < 0.39 ? x : q.w - x, q.h > 4 ? 1 : 0, 2, q.h, K[0]!); } else if (what < 0.68) { const f = h2(i, Math.floor(t * 3), 613); rect(0, 0, q.w, q.h, q.hue[1]!); rect(0, 1, 2, 2, f < 0.4 ? M[1]! : f < 0.7 ? R[3]! : S[1]!); } }
  }
}
function glints(b: Brush, t: number) { // light runs over the sails as they follow the sun
  for (const [k, x] of SAILS.entries()) { if (!inView(b, x - 8, 50)) continue; for (const up of [true, false]) { const top = up ? LEVELS.farm.y - 62 : LEVELS.farm.y + 17, lean = up ? 7 : -7, u = (t * 0.09 + k * 0.21 + (up ? 0 : 0.5)) % 1.6; if (u > 1) continue; for (let j = 1; j < 49; j++) { const a = x + (up ? 50 - j : j) / 50 * lean, i = u * 76 - j * 0.7; for (const q of [0, 1, 4]) if (i - q > 0 && i - q < 29 && Math.round(i - q) % 6 !== 5 && j % 7 !== 6) put(b, a + i - q, top + j, 1, 1, q > 1 ? S[1]! : S[2]!); } } }
}
function tower(b: Brush, t: number) { const T = TOWER; if (!inView(b, T.x, 50)) return; // a bowl that looks round, and light that runs under the roof
  const u = Math.cos(t * 0.6), w = Math.max(1, Math.round(Math.abs(u) * 5)); put(b, T.x + 30 - (u > 0 ? w : 0), T.y - 75, w + 1, 1, C[2]!); put(b, T.x + 30 - (u > 0 ? w - 1 : 0), T.y - 74, w, 1, I[2]!); put(b, T.x + 30 + (u > 0 ? -w - 1 : w + 1), T.y - 76, 1, 3, C[1]!);
  const k = Math.floor(t * 2.4) % 8; for (let i = 0; i < 8; i++) put(b, T.x + 3 + i * 5, T.y - 47, 2, 1, i === k ? S[2]! : S[0]!);
  const a = t * 0.35, x = T.x + 23; for (const q of [0, Math.PI]) { const c0 = Math.cos(a + q); if (c0 > 0.1) for (let i = 0; i < 46; i++) if ((i + Math.floor(t * 8)) % 3 === 0) put(b, x + Math.sin(a + q) * (23 + i), T.y - 56 + i * 0.1, 1, 1, i < 20 ? S[1]! : S[0]!); }
}

// ---- the bakery: the glaze goes round with its sprinkles, smoke leaves the chimney and curls away, and the ring of lamps breathes
const SPRINKLE = Array.from({ length: 46 }, (_, k) => ({ a: h2(k, 1, 31) * 6.283, v: h2(k, 2, 31), c: [C[2]!, M[1]!, S[2]!, A[2]!, J[3]!][k % 5]! }));
function donut(b: Brush, s: Set, t: number) {
  const { x, y } = HOME; if (!inView(b, x - 72, 150)) return;
  for (const q of SPRINKLE) { const a = q.a + t * 0.16, near = Math.sin(a) > 0, X = x + Math.cos(a) * 33, Y = y + 3 + Math.sin(a) * 11, v = q.v * 1.7 - 1.25; if (!near && Math.abs(X - x) < 10) continue; const dx = Math.cos(a) * 3.4 * (0.5 + q.v * 0.6), dy = v * 4.2 - 1.5; if (!near && dy > 0) continue; const tilt = Math.sin(a * 2 + q.v * 9) > 0; put(b, X + dx, Y + dy, tilt ? 2 : 1, tilt ? 1 : 2, q.c); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + t * 0.16, near = Math.sin(a) > 0.05; if (near) put(b, x + Math.cos(a) * 33 - 1, y + 9 + Math.sin(a) * 11, 2, 2, (i + Math.floor(t)) % 9 ? A[1]! : A[2]!); }   // round windows in the crust
  for (let k = 0; k < 8; k++) { const a = (t * 0.1 + k / 8) % 1, p = s.puffs[a < 0.3 ? 1 : 0]![clamp(Math.floor(a * 4.4), 0, 3)]!; b.c.globalAlpha = smooth(1, 0.6, a); b.c.drawImage(p, Math.round(x + 5 + b.ox + a * a * 40 + Math.sin(a * 7 + k) * 3 - p.width / 2) * G, Math.round(y - 45 + b.oy - a * 30 - p.height / 2) * G, p.width * G, p.height * G); } b.c.globalAlpha = 1;
  for (const s1 of [-1, 1]) { const u = (t * 0.13 + (s1 > 0 ? 0.4 : 0)) % 1; if (u < 0.5) for (let k = 0; k < 2; k++) for (const v of [-17, 3]) for (let j = 0; j < 13; j++) { const i = u * 46 - j - k * 6; if (i >= 0 && i < 9 && Math.round(i) % 3 !== 2) put(b, x + s1 * (53 + k * 12) - 5 + i, y + v + j, 1, 1, S[2]!); } }
}
function baker(b: Brush, t: number) { // kneads, looks into the oven, carries loaves to the shelf
  const y = LEVELS.gallery.y, s = SHOP.x; if (!inView(b, s, SHOP.w)) return;
  const u = t % 30, go = (a: number, z: number, p: number, q: number) => p + (q - p) * smooth(a, z, u), X = s + Math.round(u < 9 ? 34 : u < 12 ? go(9, 12, 34, 13) : u < 17 ? 13 : u < 21 ? go(17, 21, 13, 27) : u < 26 ? 27 : go(26, 29, 27, 34)), walks = (u > 9 && u < 12) || (u > 17 && u < 21) || u > 26, nod = u < 9 ? Math.floor(t * 2.6) % 2 : walks ? Math.floor(t * 5) % 2 : 0, hot = u > 11 && u < 17;
  put(b, s + 5, y - 9, 6, 5, hot ? A[2]! : A[1]!); if (hot) put(b, s + 6, y - 8 + Math.floor(t * 6) % 2, 4, 2, A[1]!); else put(b, s + 5, y - 6, 6, 1, A[0]!);
  put(b, X, y - 11 + nod, 5, 7 - nod, C[2]!); put(b, X, y - 11 + nod, 1, 7 - nod, C[0]!); put(b, X + 1, y - 14 + nod, 3, 3, F[3]!); put(b, X, y - 16 + nod, 5, 2, C[2]!); put(b, X + 1, y - 17 + nod, 3, 1, C[2]!);
  if (u > 16 && u < 24) { put(b, X - 2, y - 10, 9, 1, F[1]!); for (let i = 0; i < 2; i++) put(b, X - 1 + i * 4, y - 12, 3, 2, F[3]!); } else if (u < 9) put(b, X + 4, y - 7 + nod, 3, 2, C[1]!);
  put(b, s + 16, y - 6, 26, 2, F[2]!); put(b, s + 16, y - 4, 26, 4, F[1]!); put(b, s + 16, y - 4, 26, 1, F[0]!);   // the counter, in front of whoever bakes
  for (let i = 0; i < 5; i++) { put(b, s + 18 + i * 5, y - 8, 3, 2, i % 2 ? F[3]! : F[2]!); put(b, s + 18 + i * 5, y - 8, 2, 1, A[2]!); }
}

// ---- the wheel: a town that turns. Ten cabins with people in them, always upright
let rims: { pal: string[]; of: HTMLCanvasElement[] } | null = null;
function rim(pal: string[], front: boolean): HTMLCanvasElement { // the round of the wheel, which looks the same however it turns
  if (rims?.pal !== pal) rims = { pal, of: [[[WHEEL.r - 1, I[0]!, I[1]!]], [[WHEEL.r, I[2]!, C[2]!], [WHEEL.r - 3, I[0]!, I[1]!]]].map((l) => { const n = WHEEL.r * 2 + 5, c = make(n, n), x = c.getContext('2d')!; for (const [q, lo, hi] of l as [number, number, number][]) for (let k = 0; k < 420; k++) { const a = k / 420 * 6.283; x.fillStyle = pal[Math.cos(a + 2.5) > 0.3 ? hi : lo]!; x.fillRect(Math.round(WHEEL.r + 2 + Math.cos(a) * q), Math.round(WHEEL.r + 2 + Math.sin(a) * q), 1, 1); } return c; }) };
  return rims.of[front ? 1 : 0]!;
}
const HATS = [R[3]!, S[1]!, M[1]!, J[3]!, C[2]!];
function wheel(b: Brush, t: number, front: boolean) {
  const { x, y, r } = WHEEL, a0 = t * 0.055;
  if (!front) { for (let i = 0; i < 10; i++) { const a = a0 + i / 10 * 6.283; ray(b, x + Math.cos(a) * 7, y + Math.sin(a) * 7, x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2), i % 2 ? I[1]! : I[2]!); } for (let i = 0; i < 20; i++) { const a = a0 + i / 20 * 6.283; put(b, x + Math.cos(a) * 30, y + Math.sin(a) * 30, 2, 2, I[1]!); } }
  b.c.drawImage(rim(b.pal, front), (x - r - 2 + b.ox) * G, (y - r - 2 + b.oy) * G, (r * 2 + 5) * G, (r * 2 + 5) * G);
  if (!front) return;
  for (let j = -6; j <= 6; j++) { const w = Math.round(Math.sqrt(40 - j * j)); if (w >= 0 && Math.abs(j) < 7) put(b, x - w, y + j, w * 2 + 1, 1, j < -2 ? C[1]! : j < 2 ? I[2]! : I[1]!); } put(b, x - 2, y - 2, 5, 5, O[2]!); put(b, x - 1, y - 1, 3, 3, Math.floor(t) % 2 ? M[1]! : M[0]!);
  for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283 + a0; if ((k + Math.floor(t * 3)) % 5 === 0) put(b, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, 1, k % 2 ? S[2]! : M[1]!); }
  for (let i = 0; i < 10; i++) { const a = a0 + i / 10 * 6.283, X = Math.round(x + Math.cos(a) * r), Y = Math.round(y + Math.sin(a) * r), n = Math.floor((a0 + i / 10 * 6.283 + 4.71) / 6.283); put(b, X, Y, 1, 3, I[2]!); put(b, X - 5, Y + 3, 11, 10, I[1]!); put(b, X - 4, Y + 2, 9, 1, C[2]!); put(b, X - 5, Y + 3, 1, 9, C[1]!); put(b, X - 4, Y + 4, 9, 5, O[3]!);
    for (let q = 0; q < 2; q++) { const h = h2(i * 2 + q, n, 614); if (h < 0.25) continue; const X1 = X - 3 + q * 4, up = Math.floor(t * 0.8 + h * 9) % 5 === 0 ? -1 : 0; put(b, X1, Y + 5 + up, 3, 2, F[h < 0.5 ? 2 : 3]!); put(b, X1, Y + 4 + up, 3, 1, HATS[Math.floor(h * 97) % 5]!); put(b, X1, Y + 7 + up, 3, 2, HATS[Math.floor(h * 41) % 5]!); }
    put(b, X - 4, Y + 9, 9, 1, M[0]!); put(b, X - 3, Y + 13, 7, 1, I[0]!); }
}
function yard(b: Brush, t: number) { // those who build the ship: sparks at its ribs; the crane's trolley waits on its beam
  const y = LEVELS.yard.y; if (inView(b, HULL.x, HULL.w)) for (let k = 0; k < 2; k++) { const on = h2(Math.floor(t / 3.1 + k * 0.5), k, 615); if (on < 0.3) continue; const X = HULL.x + 36 + Math.floor(on * 30), Y = y - 20 + k * 8, f = h2(Math.floor(t * 17), k, 616); if (f < 0.35) continue; put(b, X - 1, Y, 3, 1, S[2]!); put(b, X, Y - 1, 1, 3, S[2]!); for (let i = 0; i < 6; i++) { const u = (t * 2.3 + i / 6) % 1, q = h2(Math.floor(t * 2.3 + i / 6), i, 617) - 0.5; put(b, X + q * 18 * u, Y + u * u * 14 - u * 5, 1, 1, u < 0.5 ? S[2]! : S[1]!); } }
  if (inView(b, GANTRY.a, GANTRY.b - GANTRY.a)) for (let i = 0; i < 7; i++) put(b, GANTRY.a + 8 + i * 20, GANTRY.y + 2, 1, 1, (i + Math.floor(t * 1.5)) % 7 ? I[2]! : S[2]!);
  if (inView(b, LIFT.x, LIFT.w)) for (let j = 0; j < 20; j++) if ((j + Math.floor(t * 2)) % 6 === 0) put(b, LIFT.x + LIFT.w, 74 + j * 7, 1, 2, S[1]!);
}
function garden(b: Brush, w: any, t: number) { // the pond has rings, mist comes from the pipes morning and evening, leaves stir, and the stars of the dome are its own
  const D = DOME, y = D.y; if (!inView(b, D.x - D.r, D.r * 2)) return;
  for (let i = 0; i < 19; i += 1) if ((i * 7 + Math.floor(t * 3)) % 11 < 3) put(b, 1163 + i, y, 1, 1, M[1]!); for (let k = 0; k < 2; k++) { const u = (t * 0.5 + k * 0.5) % 1, X = 1166 + h2(Math.floor(t * 0.5 + k * 0.5), k, 618) * 12; put(b, X - u * 4, y + 1, 1, 1, C[2]!); put(b, X + u * 4, y + 1, 1, 1, C[2]!); }
  const mist = smooth(0.55, 0.8, Math.sin((w.hour ?? 12) / 24 * 12.566 + t * 0.02)); if (mist > 0) for (let k = 0; k < 44; k++) { const u = (t * 0.7 + h2(k, 1, 619)) % 1, X = D.x - 62 + h2(k, 2, 619) * 124, top = y - 64 * Math.sqrt(Math.max(0, 1 - ((X - D.x) / (D.r + 1)) ** 2)) + 3; if (h2(k, 3, 619) < mist) put(b, X + Math.sin(u * 4) * 1.5, top + u * (y - top), 1, 2, u < 0.7 ? S[2]! : S[1]!); }
  for (let k = 0; k < 20; k++) { const v = Math.sin(t * 1.1 + k * 1.9); if (v < 0.3) continue; const X = D.x - 64 + k * 6.6, Y = y - 12 - h2(k, 1, 620) * 14; put(b, X, Y, 1, 1, J[3]!); }
}
function lamps(b: Brush, m: Mine, t: number) { // small lights at the ends of things: white and blue, never red; that is for Needs You alone
  for (const [i, [X, y]] of ([[203, 148], [380, 126], [736, 86], [1078, 70], [1096, 173], [1242, 172], [1364, 172], [1514, 99], [1020, 30]] as const).entries()) if (inView(b, X, 1)) { const on = m.song >= 0 ? Math.abs(X / 1600 - m.song) < 0.05 : (t * 0.6 + i * 0.37) % 1 < 0.16; if (on) { put(b, X - 1, y, 3, 1, S[2]!); put(b, X, y - 1, 1, 3, S[2]!); } else put(b, X, y, 1, 1, S[0]!); }
}

export function front(c: Ctx, w: any, t: number) {
  const s = scene(w), b = brush(c, w), m = mine(w); c.imageSmoothingEnabled = false;
  lay(c, s.glass.c, -b.ox, s, b.cw);
  // shields: where something hits, a piece of the net shows for a moment
  for (const q of m.hits) { const a = (w.t - q.t) / 0.9; if (a < 0 || a > 1) continue; c.globalAlpha = 1 - a; for (let k = 0; k < 7; k++) { const g = k ? (k - 1) / 6 * 6.283 : 0, r = k ? 7 : 0, X = q.x + Math.cos(g) * r, Y = q.y + Math.sin(g) * r; if (k && a < 0.15) continue; for (let e = 0; e < 6; e++) { const p = e / 6 * 6.283 + 0.52, n = p + 1.047; ray(b, X + Math.cos(p) * 3.6, Y + Math.sin(p) * 3.6, X + Math.cos(n) * 3.6, Y + Math.sin(n) * 3.6, k ? M[0]! : M[1]!); } } c.globalAlpha = 1; }
  // dust of ice, close to the eye; it slides a little faster than the towns
  for (let k = 0; k < 26; k++) { const wide = b.cw + 40, x = (((h2(k, 1, 81) * wide - w.cam / G * 1.25 - t * (0.6 + h2(k, 2, 81) * 1.4)) % wide) + wide) % wide - 20, y = h2(k, 3, 81) * s.ch + Math.sin(t * 0.3 + k) * 4, v = Math.sin(t * 1.3 + k * 3); c.fillStyle = PAL[v > 0.7 ? S[2]! : v > 0 ? S[1]! : S[0]!]!; c.fillRect(Math.round(x) * G, Math.round(y) * G, G, G); }
  if (m.wind > 0.02) { // the sun throws grains: streaks from the upper left, each with a bright head
    const n = Math.round(b.cw * 0.5 * m.wind); for (let k = 0; k < n; k++) { const v = 0.75 + h2(k, 1, 82) * 0.7, u = (t * v + h2(k, 2, 82)) % 1, q = Math.floor(t * v + h2(k, 2, 82)), x = h2(k, q, 83) * (b.cw + 160) - 160 + u * 190, y = h2(k, q, 84) * s.ch * 1.2 - s.ch * 0.3 + u * 105, l = 3 + Math.round(h2(k, 4, 82) * 6); for (let i = 0; i < l; i++) { c.fillStyle = PAL[i < 1 ? S[2]! : i < 3 ? S[1]! : S[0]!]!; c.fillRect(Math.round(x - i * 1.8) * G, Math.round(y - i) * G, G * (i < 1 ? 1 : 2), G); } }
    c.globalAlpha = m.wind * 0.06; c.fillStyle = PAL[S[1]!]!; c.fillRect(0, 0, w.W, w.H); c.globalAlpha = 1;
  }
}
