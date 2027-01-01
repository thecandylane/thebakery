// Sky islands, what of the place itself moves: the cloud sea, falling water, sails, smoke, wheat, washing, the light at the end, stars, storm. Those who live there are drawn by the engine, between these planes.
import { G, clamp, h2, mix, noise } from '../core.ts';
import { pal as CAST } from './islands-cast.ts';
import { bay, dot, pic, type Pic } from './brush.ts';
import { BANDS, CW, FAR, R, SKY, WHEAT, hex, lay, paintBand, paintDrift, paintFar, paintFront, paintNear, paintSky, skyW, sunAt, topOf } from './islands-paint.ts';
import { View, cell, dab, glow, type Loop, type Set1 } from './islands-view.ts';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2, FPS = 12, FALL = 12, SAIL = 34, SMOKE = 24, SM = [64, 54] as const;
export const hourOf = (w: any): number => w.hour ?? 18.6;
export const dark = (hour: number): number => clamp(hour > 12 ? (hour - 19.2) / 1.6 : (6.4 - hour) / 1.4, 0, 1);   // 0 by day, 1 at night
export const rows = (w: any): number => Math.ceil(w.H / G);
export const spot = (w: any, name: string): [number, number] => { const a = lay(rows(w)).at[name] ?? [0, 0]; return [a[0] * G, a[1] * G]; };   // a named place, in pixels of the world

// ---- the loops
function fall(n: number, y: number, h: number, seed: number): Loop {   // water that falls until it is mist
  const end = Math.round(h * 0.9), H = Math.max(8, end - y), W = Math.ceil(n * 2.6) + 4, p = pic(W * FALL, H), P = 6;
  for (let f = 0; f < FALL; f++) for (let j = 0; j < H; j++) {
    const q = j / H, wide = n + q * n * 1.6;
    for (let i = 0; i < wide; i++) { const u = (j / 7 - f / FALL * P + h2(i, 1, seed) * P + P * 9) % P, a = Math.floor(u), b = u - a, s = b * b * (3 - 2 * b), v = h2(a % P, i, seed) * (1 - s) + h2((a + 1) % P, i, seed) * s; if (v + bay(i, j) * 0.16 > 0.1 + q * q * 0.75) dot(p, f * W + W / 2 - wide / 2 + i + (j < 3 ? 3 - j : 0) * 0.5, j, v > 0.72 ? R.fall[2]! : v > 0.45 ? R.fall[1]! : R.fall[0]!, 1); }
  }
  return { pic: p, n: FALL };
}
function sails(): Loop {
  const S = 44, p = pic(S * SAIL, S), H = R.rock, put = (f: number, x: number, y: number, i: number) => dot(p, f * S + S / 2 + x, S / 2 + y, i, 1);
  for (let f = 0; f < SAIL; f++) { for (let k = 0; k < 4; k++) { const a = (f / SAIL + k) * Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a); for (let d = 1; d < 20; d += 0.6) { if (d > 4) for (let e = 1; e < 5; e += 0.7) put(f, cx * d - cy * e, cy * d + cx * e, e > 3.8 || Math.round(d) % 5 === 0 ? H[2]! : R.cloud[5]!); put(f, cx * d, cy * d, R.ink[0]!); } } put(f, 0, 0, R.lamp[1]!); put(f, 1, 0, R.lamp[1]!); }
  return { pic: p, n: SAIL };
}
function smoke(): Loop {   // eleven puffs on their way; after a frame of the loop each stands where the next one was
  const [W, H] = SM, p = pic(W * SMOKE, H), A = R.cloud;
  for (let f = 0; f < SMOKE; f++) for (let k = 10; k >= 0; k--) { const a = (k + f / SMOKE) / 11, x = 5 + a * a * 46, y = H - 4 - a * 42, r = Math.sin(a ** 0.6 * Math.PI) * 4.8 + 0.4; for (let j = -6; j <= 6; j++) for (let i = -7; i <= 7; i++) if (Math.hypot(i, j * 1.25) < r && x + i >= 0 && x + i < W && (a < 0.62 || bay(Math.round(x) + i, Math.round(y) + j) * 0.9 + 0.5 > (a - 0.62) * 2.4)) dot(p, f * W + x + i, y + j, A[i + j < -r * 0.5 ? 2 : j - i > r * 0.45 ? 4 : 3]!, 1); }
  return { pic: p, n: SMOKE };
}
const make = (sw: number, h: number): Set1 => {
  const s: Set1 = { sky: paintSky(sw, h), far: paintFar(sw, h), near: paintNear(h), front: paintFront(h), drift: paintDrift(h), sails: sails(), smoke: smoke() };
  BANDS.forEach((_, i) => { s[`band${i}`] = paintBand(i, h); });
  lay(h).falls.forEach(([, y, n], i) => { s[`fall${i}`] = fall(n, y, h, 3 + i); });
  return s;
};
export const view = new View(make, hex);

// Those who live there stand in the same light: their colours lean to the night's blue, and to the fire of the evening. What glows keeps its own.
const OWN: Record<string, number> = { firefly: 0, lantern: 0, jelly: 0.35, moth: 0.4, balloon: 0.5, balloon2: 0.5, balloon3: 0.5 }, base = Object.fromEntries(Object.entries(CAST).map(([k, p]) => [k, { ...p }]));
const AFAR = new Set(['ray', 'ribbon', 'jelly']), lum = (h: string): number => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11;   // who passes far behind the islands has some of the sky's colour; the whale has nothing else
let toned = '';
export function tone(hour: number): void {
  const n = Math.round(dark(hour) * 12) / 12, fire = Math.round(clamp(1 - Math.abs(hour - 18.6) / 1.6, 0, 1) * 6) / 6 * (1 - n), key = `${n} ${fire} ${view.pal[1]}`; if (key === toned) return; toned = key;
  for (const [k, p] of Object.entries(base)) { const own = OWN[k] ?? 1, to = CAST[k]!; if (k === 'whale') { Object.keys(p).sort((a, b) => lum(p[a]!) - lum(p[b]!)).forEach((ch, i) => { to[ch] = view.pal[R.sky[Math.min(3, i)]!] ?? p[ch]!; }); continue; }
    for (const [ch, h] of Object.entries(p)) to[ch] = mix(mix(AFAR.has(k) ? mix(h, view.pal[R.sky[3]!] ?? h, 0.35) : h, '#1B1B4E', n * 0.42 * own), '#C2453E', fire * 0.13 * own); }
}

// ---- parts that are drawn each time
const col = (i: number): string => view.pal[i] ?? '#000000';
const seen = (w: any, x: number, by = 60) => x > w.cam - by && x < w.cam + w.W + by;
function stars(c: C, w: any, t: number, n: number): void {
  const wide = skyW(Math.ceil(w.W / G)), x0 = -w.cam * SKY;
  for (let i = 0; i < 90; i++) { const x = x0 + h2(i, 1, 31) * wide * G, y = h2(i, 2, 31) ** 1.4 * w.H * 0.55, a = 0.55 + 0.45 * Math.sin(t * (0.5 + h2(i, 3, 31)) + i); if (x < 0 || x > w.W) continue; c.globalAlpha = n * a; c.fillStyle = i % 5 ? col(R.cloud[5]!) : col(R.lamp[1]!); dab(c, x, y); if (i % 13 === 0) { c.globalAlpha = n * a * 0.4; dab(c, x - G, y, 3, 1); dab(c, x, y - G, 1, 3); } }
  c.globalAlpha = 1;
}
function glitter(c: C, w: any, t: number): void {   // the sun on the cloud sea
  const h = rows(w), [sx] = sunAt(h), x0 = sx * G - w.cam * SKY; c.fillStyle = col(R.sun[1]!);
  for (let i = 0; i < 22; i++) { const life = (t * (0.18 + h2(i, 4, 7) * 0.2) + h2(i, 5, 7)) % 1, y = h * (0.76 + h2(i, 6, 7) * 0.14), x = x0 + (h2(i, Math.floor(t * 0.18), 9) - 0.5) * (60 + (y - h * 0.7) * 7) * G; c.globalAlpha = Math.sin(life * Math.PI) * 0.75; dab(c, x, y * G, 2 + (i % 3) * 2, 1); }
  c.globalAlpha = 1;
}
function wheat(c: C, w: any, t: number): void {   // it waves in the wind; what is cut stands as stubble and grows again
  const h = rows(w), f = lay(h).isle.field!, gale = 1 + (w.storm ?? 0) * 1.6 + (w.gust ?? 0) * 2.5; if (!seen(w, (WHEAT[0] + WHEAT[1]) / 2 * G, 130)) return;
  for (let x = WHEAT[0]; x < WHEAT[1]; x++) {
    const up = w.wheat ? w.wheat[x - WHEAT[0]] : 1, y = topOf(f, x) + 3, n = Math.max(2, Math.round((9 + h2(x, 2, 5) * 4) * up)), X = x * G - w.cam;
    const bend = (Math.sin(t * 1.5 - x * 0.24) * 0.9 + Math.sin(t * 2.3 - x * 0.11) * 0.6) * gale, m = Math.round(n * 0.55), dx = Math.round(bend * up);
    c.fillStyle = col(R.grass[x & 1 ? 2 : 3]!); dab(c, X, (y - m) * G, 1, m); dab(c, X + Math.round(dx / 2) * G, (y - n) * G, 1, n - m); if (up > 0.6) { c.fillStyle = col(x % 3 ? R.grass[4]! : R.lamp[0]!); dab(c, X + dx * G, (y - n - 2) * G, 1, 3); }
  }
}
const PIECE = [[5, 7], [4, 9], [8, 6], [3, 4], [6, 8]];
export function washing(c: C, w: any, t: number): void {
  const [lx, ly] = spot(w, 'line'); if (!seen(w, lx)) return;
  const wash: any[] = w.wash ?? [0, 1, 2, 3]; c.fillStyle = col(R.cloud[4]!); for (let i = -11; i <= 11; i++) dab(c, lx - w.cam + i * G, ly + (1 - (i / 11) ** 2) * 2 * G);
  wash.forEach((k: number, i: number) => { const [n, m] = PIECE[k % 5]!, x = -10 + i * 5.3, cols = [R.cloud[5]!, R.red[2]!, R.teal[1]!, R.lamp[1]!, R.bloom[1]!]; for (let a = 0; a < n!; a++) { const s = Math.sin(t * 2.2 + a * 0.7 + i) * 0.9 * (1 + (w.gust ?? 0) * 2); c.fillStyle = col(cols[k % 5]!); dab(c, lx - w.cam + (x + a) * G, ly + 2 * G + Math.max(0, s) * G, 1, m! - (k % 5 === 1 && a === 1 ? 5 : 0)); if (a === n! - 1) { c.fillStyle = col(R.rock[3]!); dab(c, lx - w.cam + (x + a) * G, ly + 2 * G + Math.max(0, s) * G, 1, m!); } } });
}
function beam(c: C, w: any, t: number, n: number): void {   // the light at the end of the islands goes round
  const [x, y] = spot(w, 'beam'), a = t * 0.42, L = Math.cos(a), reach = Math.abs(L) * 900; if (!seen(w, x, 900) || reach < 20) return;
  c.fillStyle = col(R.lamp[1]!); const s = Math.sign(L); for (let d = 12; d < reach; d += 12) { c.globalAlpha = n * 0.17 * (1 - d / reach) * (0.4 + 0.6 * Math.abs(L)); const hh = Math.max(1, Math.round((2 + d * 0.1) / G)); c.fillRect(cell(x - w.cam + s * d - (s < 0 ? 12 : 0)), cell(y + d * 0.02) - hh * G / 2, 12, hh * G); } c.globalAlpha = 1;
}
function rain(c: C, w: any, t: number, n: number): void {
  c.fillStyle = col(R.ink[0]!); c.globalAlpha = 0.34 * n; c.fillRect(0, 0, w.W, w.H);
  const l = w.bolt; if (l && l.a > 0) { c.globalAlpha = 1; glow(c, l.x - w.cam * FAR, w.H * 0.16, 240, col(R.cloud[5]!), l.a * 0.8); }
  c.fillStyle = col(R.fall[1]!); c.globalAlpha = 0.5 * n; const m = Math.round(w.W / 11);
  for (let i = 0; i < m; i++) { const v = 620 + h2(i, 1, 3) * 260, y = (h2(i, 2, 3) * w.H + t * v) % (w.H + 40) - 20, x = ((h2(i, 3, 3) * (w.W + 200) - t * 130 - w.cam * 1.1) % (w.W + 60) + w.W + 60) % (w.W + 60) - 30; dab(c, x, y, 1, 3); dab(c, x - G, y + 3 * G, 1, 2); }
  c.globalAlpha = 1;
}
const CHIMS: [string, number, number, (h: number, w: any) => boolean][] = [['bake', 24, -44, () => true], ['house', 5, -31, (h) => h < 8.5 || h > 16.5 && h < 22], ['house2', -7, -27, (h) => h < 7.5 || h > 11 && h < 13 || h > 17 && h < 21], ['cottage', -5, -30, (h) => h > 6 && h < 9 || h > 16]];

// ---- the planes, from the back
export function back(c: C, w: any, t: number): void {
  const hour = hourOf(w), n = dark(hour); c.imageSmoothingEnabled = false; view.ready(w.W, w.H, hour, t); tone(hour);
  view.plane(c, 'sky', -w.cam * SKY, 0, w.W); if (n > 0.3) stars(c, w, t, (n - 0.3) / 0.7);
  view.plane(c, 'far', -w.cam * FAR, 0, w.W);
  const h = rows(w); view.strip(c, 'band0', -w.cam * BANDS[0]!.slide - t * BANDS[0]!.v * G, Math.round(h * BANDS[0]!.y) * G, w.W); if (n < 0.6) glitter(c, w, t);
}
export function mid(c: C, w: any, t: number): void {
  const h = rows(w), l = lay(h), hour = hourOf(w), n = dark(hour);
  CHIMS.forEach(([k, dx, dy, on], i) => { const [x, y] = spot(w, k); if (on(hour, w) && seen(w, x, 200)) view.frame(c, 'smoke', t * 10.5 + i * 7, x - w.cam + (dx - 5) * G, y + (dy - SM[1] + 4) * G); });
  view.plane(c, 'near', -w.cam, 0, w.W);
  l.falls.forEach(([x, y], i) => { const p = view.planes[`fall${i}`]; if (!p) return; const W = p.cv.width / FALL; if (seen(w, x * G, W * G)) view.frame(c, `fall${i}`, t * FPS, (x - W / 2) * G - w.cam, y * G); });
  { const [x, y] = spot(w, 'mill'); if (seen(w, x, 90)) view.frame(c, 'sails', (w.turned ?? t) * FPS, x - w.cam - 22 * G, y - 59 * G); }
  wheat(c, w, t); washing(c, w, t);
  view.strip(c, 'band1', -w.cam * BANDS[1]!.slide - t * BANDS[1]!.v * G, Math.round(h * BANDS[1]!.y) * G, w.W);
  const lit = 0.3 + 0.7 * n; for (const [x, y, r] of l.lamps) if (seen(w, x * G, r * G)) glow(c, x * G - w.cam, y * G, r * G * (0.8 + 0.4 * n), col(R.lamp[0]!), lit * (0.94 + 0.06 * Math.sin(t * 5 + x)));
  if (n > 0.2) beam(c, w, t, n);
}
export function front(c: C, w: any, t: number): void {
  const h = rows(w); view.plane(c, 'front', -w.cam, 0, w.W);
  view.strip(c, 'band2', -w.cam * BANDS[2]!.slide - t * BANDS[2]!.v * G, Math.round(h * BANDS[2]!.y) * G, w.W);
  if (w.storm > 0.02) rain(c, w, t, w.storm);
}
export { CW, FAR, SKY, TAU, noise };
export type { Pic };
