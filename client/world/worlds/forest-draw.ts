// Glow forest, what of the place itself moves: water that runs and mirrors, the wheel of the mill, smoke, caps that breathe light, spores, mist, rain through the crowns. Those who live there are drawn by the engine, between these planes.
import { G, clamp, h2, mix, noise } from '../core.ts';
import { bay, dot, fbm, pic } from './brush.ts';
import { pal as CAST } from './forest-cast.ts';
import { CW, FAR, FRONT, MID, MOON, R, before, brook, hex, lane, lay, paintCrown, paintFar, paintFront, paintMid, paintMist, paintMoon, paintNear, stream } from './forest-paint.ts';
import { View, dab, glow, type Loop, type Set1 } from './islands-view.ts';

type C = CanvasRenderingContext2D; type W = any;
const WHEEL = 24, SMOKE = 24, SM = [40, 60] as const, MIST = 700;
export const hourOf = (w: W): number => w.hour ?? 22;
export const rows = (w: W): number => Math.ceil(w.H / G);
export const spot = (w: W, name: string): [number, number] => { const a = lay(rows(w)).at[name] ?? [0, 0]; return [a[0] * G, a[1] * G]; };
export const dark = (hour: number): number => clamp(hour > 12 ? (hour - 16) / 3 : (7.6 - hour) / 2.6, 0, 1);   // 0 at noon, 1 at night: under these crowns dusk comes early

function wheel(): Loop {   // eight paddles, two rings
  const S = 34, p = pic(S * WHEEL, S); for (let f = 0; f < WHEEL; f++) { const put = (x: number, y: number, i: number) => dot(p, f * S + S / 2 + x, S / 2 + y, i, 1); for (let a = 0; a < 90; a++) for (const [r, i] of [[13, R.bark[2]!], [12, R.bark[3]!], [7, R.bark[2]!]] as [number, number][]) put(Math.cos(a / 90 * 6.283) * r, Math.sin(a / 90 * 6.283) * r, i); for (let k = 0; k < 8; k++) { const a = -(k + f / WHEEL) / 8 * 6.283, cx = Math.cos(a), cy = Math.sin(a); for (let d = 1; d < 15; d += 0.5) put(cx * d, cy * d, d > 12 ? R.lamp[0]! : R.bark[3]!); for (let e = -2; e <= 2; e += 0.5) put(cx * 14 - cy * e, cy * 14 + cx * e, R.lamp[0]!); } put(0, 0, R.lamp[1]!); put(1, 0, R.lamp[1]!); }
  return { pic: p, n: WHEEL };
}
function smoke(): Loop {
  const [w, H] = SM, p = pic(w * SMOKE, H); for (let f = 0; f < SMOKE; f++) for (let k = 8; k >= 0; k--) { const a = (k + f / SMOKE) / 9, x = 8 + a * a * 22 + Math.sin(a * 5) * 3, y = H - 3 - a * 52, r = Math.sin(a ** 0.6 * Math.PI) * 4 + 0.4; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (Math.hypot(i, j * 1.2) < r && x + i >= 0 && x + i < w && bay(Math.round(x) + i, Math.round(y) + j) + 0.5 > a * 1.1) dot(p, f * w + x + i, y + j, i + j < 0 ? R.far[1]! : R.far[0]!, 1); }
  return { pic: p, n: SMOKE };
}
function paintVeil(h: number, seed: number): ReturnType<typeof pic> {   // a strip of mist that closes on itself
  const H = Math.round(h * 0.16), p = pic(MIST, H); for (let y = 0; y < H; y++) for (let x = 0; x < MIST; x++) { const u = x / MIST, a = fbm(x / 60, y / 9, seed), b = fbm((x - MIST) / 60, y / 9, seed), v = a * (1 - u) + b * u, e = 1 - Math.abs(y / H - 0.5) * 2; if (v * 0.95 + e * 0.35 + bay(x, y) * 0.3 > 0.86) dot(p, x, y, v > 0.62 ? R.far[1]! : R.far[0]!, 0); }
  return p;
}
const make = (sw: number, h: number): Set1 => { const near = paintNear(h); return { mist: paintMist(sw, h), moon: paintMoon(h), far: paintFar(sw, h), mid: paintMid(sw, h), near, before: before(near), crown: paintCrown(h), front: paintFront(h), veil: paintVeil(h, 7), veil2: paintVeil(h, 19), wheel: wheel(), smoke: smoke() }; };
export const view = new View(make, hex);

// Those who live there stand in the light of the caps: by night their colours lean to the blue of the wood, less than the wood itself, so one sees them. What shines keeps its own.
const OWN: Record<string, number> = { firefly: 0, wisp: 0, luna: 0.3, moth: 0.4, courier: 0, seed: 0.3 }, base = Object.fromEntries(Object.entries(CAST).map(([k, p]) => [k, { ...p }]));
let toned = '';
export function tone(hour: number): void {
  const n = Math.round(dark(hour) * 12) / 12, key = `${n}`; if (key === toned) return; toned = key;
  for (const [k, p] of Object.entries(base)) { const own = OWN[k] ?? 1, to = CAST[k]!; for (const [ch, h] of Object.entries(p)) to[ch] = mix(h, '#1D3A5C', n * 0.2 * own); }
}
const col = (i: number): string => view.pal[i] ?? '#000000', seen = (w: W, x: number, by = 60): boolean => x > w.cam - by && x < w.cam + w.W + by;

// ---- water: light that runs down the stream and the brook, and lies still on the pond
function waters(c: C, w: W, t: number): void {
  const l = lay(rows(w)), n = l.h - l.hz;
  for (const [f, x0, many] of [[stream, 640, 60], [brook, 245, 26]] as [typeof stream, number, number][]) { if (!seen(w, x0 * G, 420)) continue; for (let i = 0; i < many; i++) { const u = (t * (0.028 + h2(i, 1, 5) * 0.03) + h2(i, 2, 5)) % 1, y = l.hz + 4 + u ** 1.4 * (n - 6), [m, e] = f(l, y), side = (h2(i, 3, 5) - 0.5) * 1.7, x = m + side * e; if (many > 30 && y > l.bank - 6 && y < l.bank + 6) continue; c.globalAlpha = 0.5 * Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(t * 2 + i)); c.fillStyle = col(i % 5 ? R.far[1]! : side < 0 ? R.teal[3]! : R.pink[3]!); dab(c, x * G - w.cam, y * G, 2 + Math.round(u * 6 * h2(i, 4, 5)) + (i & 1), 1); } }
  const o = l.pond; if (seen(w, o.x * G, 400)) for (let i = 0; i < 44; i++) { const u = h2(i, 1, 9) * 2 - 1, v = h2(i, 2, 9) * 2 - 1; if (u * u + v * v > 0.8) continue; const a = Math.sin(t * (0.5 + h2(i, 3, 9)) + i * 2); if (a < 0) continue; c.globalAlpha = a * 0.45; c.fillStyle = col(i % 4 ? R.far[1]! : i % 8 ? R.teal[3]! : R.pink[3]!); dab(c, (o.x + u * o.rx) * G - w.cam, (o.y + v * o.ry) * G, 3 + (i % 5), 1); }
  c.globalAlpha = 1; for (const r of w.rings ?? []) { const a = w.t - r.t; if (a > 2.4) continue; c.globalAlpha = 0.8 * (1 - a / 2.4); c.fillStyle = col(R.teal[4]!); const e = 2 + a * 9; for (let k = 0; k < 14; k++) { const q = k / 14 * 6.283; dab(c, r.x - w.cam + Math.cos(q) * e * G, r.y + Math.sin(q) * e * G * 0.3, 1, 1); } } c.globalAlpha = 1;
}
// ---- light that breathes: each cap has its own slow breath; w.beat (from 0 to 1) makes them breathe together
function breath(c: C, w: W, t: number): void {
  const l = lay(rows(w)), n = 0.35 + 0.65 * dark(hourOf(w)), b = w.beat ?? 0, pulse = Math.max(0, Math.sin((w.beatAt ?? 0) * Math.PI * 2)) ** 2; for (const o of l.caps) { if (o.z < 3 || !seen(w, o.x * G, o.w * G * 1.6)) continue; const own = 0.5 + 0.5 * Math.sin(t * (0.35 + h2(o.x, 1, 3) * 0.3) + o.x); glow(c, o.x * G - w.cam, (o.y + 3) * G, o.w * G * 0.95, col(o.k ? R.pink[4]! : R.teal[4]!), n * (0.22 + 0.2 * (own * (1 - b) + pulse * b * 2.2))); }
  for (const [x, y, r, k] of l.glows) if (seen(w, x * G, r * G)) glow(c, x * G - w.cam, y * G, r * G, k, (0.34 + 0.4 * n) * (0.93 + 0.07 * Math.sin(t * 6 + x)));
  const cv = spot(w, 'cave'); if (seen(w, cv[0], 300)) { glow(c, cv[0] - 100 - w.cam, cv[1] - 60, 170, col(R.pink[4]!), n * (0.4 + 0.12 * Math.sin(t * 0.7))); glow(c, cv[0] + 70 - w.cam, cv[1] - 70, 190, col(R.pink[4]!), n * (0.36 + 0.12 * Math.sin(t * 0.6 + 2))); glow(c, cv[0] - 50 - w.cam, cv[1] - 90, 160, col(R.teal[4]!), n * (0.34 + 0.12 * Math.sin(t * 0.8 + 1))); }
}
export function spores(c: C, w: W, t: number, many: number, bright: number): void {   // what always hangs in the air here, and rises when the mist comes
  const wide = w.W + 80; for (let i = 0; i < many; i++) { const v = 5 + h2(i, 1, 21) * 9, x = ((h2(i, 2, 21) * wide * 3 - w.cam * (0.8 + h2(i, 3, 21) * 0.4) + Math.sin(t * 0.3 + i) * 26 + (w.gust ?? 0) * t * 30) % wide + wide) % wide - 40, y = w.H * 0.95 - ((t * v + h2(i, 4, 21) * w.H) % (w.H * 0.8)), a = Math.sin(t * (0.6 + h2(i, 5, 21)) + i); if (a < 0) continue; c.globalAlpha = a * bright; c.fillStyle = col(i % 3 ? R.teal[5]! : R.pink[5]!); dab(c, x, y); } c.globalAlpha = 1;
}
function rain(c: C, w: W, t: number, n: number): void {   // it comes through the crowns in threads, and drips from every cap
  c.fillStyle = col(R.dark[0]!); c.globalAlpha = 0.3 * n; c.fillRect(0, 0, w.W, w.H); const b = w.bolt; if (b && b.a > 0) { c.fillStyle = col(R.far[1]!); c.globalAlpha = b.a * 0.34; c.fillRect(0, 0, w.W, w.H * 0.62); }
  c.fillStyle = col(R.far[1]!); const m = Math.round(w.W / 6); for (let i = 0; i < m; i++) { const v = 560 + h2(i, 1, 3) * 220, y = (h2(i, 2, 3) * w.H + t * v) % (w.H + 40) - 20, x = ((h2(i, 3, 3) * (w.W + 60) - w.cam * 1.05) % (w.W + 60) + w.W + 60) % (w.W + 60) - 30; if (noise((x + w.cam) / 130, 77) < 0.3) continue; c.globalAlpha = (0.4 + 0.3 * (i & 1)) * n; dab(c, x, y, 1, 4 + (i % 3)); }
  const l = lay(rows(w)); c.fillStyle = col(R.teal[4]!); for (const o of l.caps) if (o.z > 4 && seen(w, o.x * G, o.w * G)) for (let i = 0; i < 5; i++) { const u = (t * (0.8 + h2(i, o.x, 3) * 0.5) + h2(i, o.x, 4)) % 1; c.globalAlpha = n * 0.8; dab(c, (o.x + (i / 4 - 0.5) * o.w * 0.96) * G - w.cam, (o.y + 2 + u * u * (o.foot - o.y)) * G, 1, 2); }
  for (let i = 0; i < 46; i++) { const x = ((h2(i, 7, 3) * w.W * 2 - w.cam) % (w.W + 40) + w.W + 40) % (w.W + 40) - 20, u = (t * 1.7 + h2(i, 8, 3)) % 1, y = (lane(l, (x + w.cam) / G, (i % 2 + 1) as 1 | 2) + (i % 7)) * G; c.globalAlpha = n * (1 - u) * 0.8; dab(c, x - u * 6, y, 1, 1); dab(c, x + u * 6, y, 1, 1); } c.globalAlpha = 1;
}

// ---- the planes, from the back
export function back(c: C, w: W, t: number): void {
  const hour = hourOf(w), n = dark(hour); c.imageSmoothingEnabled = false; view.ready(w.W, w.H, hour, t); tone(hour);
  view.plane(c, 'mist', -w.cam * FAR, 0, w.W); view.plane(c, 'moon', -w.cam * MOON + 658 * G, 0, w.W); view.plane(c, 'far', -w.cam * FAR, 0, w.W); eyes(c, w, t, n); view.plane(c, 'mid', -w.cam * MID, 0, w.W);
  view.strip(c, 'veil', -w.cam * 0.6 - t * 5, w.H * 0.52, w.W); view.plane(c, 'near', -w.cam, 0, w.W); waters(c, w, t);
}
function eyes(c: C, w: W, t: number, n: number): void {   // pairs of lights between the far trees, that open, blink and are gone
  if (n < 0.5) return; for (let i = 0; i < 9; i++) { const life = (t * 0.045 + h2(i, 1, 41)) % 1, turn = Math.floor(t * 0.045 + h2(i, 1, 41)); if (life > 0.4) continue; const x = h2(i, turn, 42) * w.W * 1.1, y = w.H * (0.46 + h2(i, turn, 43) * 0.14), blink = Math.sin(t * 1.3 + i * 3) > 0.94; if (blink) continue; c.globalAlpha = Math.min(1, life * 12, (0.4 - life) * 12) * 0.9; c.fillStyle = col(i % 2 ? R.lamp[3]! : R.teal[5]!); dab(c, x, y); dab(c, x + 3 * G, y); } c.globalAlpha = 1;
}
export function mid(c: C, w: W, t: number): void {
  view.strip(c, 'veil2', -w.cam * 0.9 - t * 7, (lay(rows(w)).hz - 2) * G, w.W); view.plane(c, 'before', -w.cam, 0, w.W);
  { const [x, y] = spot(w, 'wheel'); if (seen(w, x, 120)) { view.frame(c, 'wheel', t * 5, x - w.cam - 11 * G, y - 31 * G); c.fillStyle = col(R.far[1]!); for (let i = 0; i < 12; i++) { const u = (t * 1.3 + i / 12) % 1; c.globalAlpha = 0.85; dab(c, x - w.cam + (3 + (i % 3)) * G + u * 3 * G, y + (-33 + u * u * 30) * G, 1, 2); } for (let i = 0; i < 9; i++) { const u = (t * 0.5 + i / 9) % 1; c.globalAlpha = 0.7; dab(c, x - w.cam + (-38 + u * 40) * G, y - 34 * G, 2, 1); c.globalAlpha = 0.6 * (1 - u); dab(c, x - w.cam + (4 - u * 26) * G, y + G, 2, 1); } c.globalAlpha = 1; } }
  const hour = hourOf(w), [hx, hy] = lay(rows(w)).house; if (seen(w, hx * G, 160)) view.frame(c, 'smoke', t * 9, (hx + 12) * G - w.cam, (hy - 56 - SM[1]) * G); { const [x, y] = spot(w, 'bakery'); if (seen(w, x, 160)) view.frame(c, 'smoke', t * 9 + 11, x + 14 * G - w.cam, y - (28 + SM[1]) * G); } void hour;
  breath(c, w, t);
}
export function front(c: C, w: W, t: number): void {
  if ((w.fog ?? 0) > 0.02) { c.globalAlpha = Math.min(1, w.fog); const y = lay(rows(w)).hz * G; view.strip(c, 'veil', -w.cam * 1.05 - t * 14, y + 20 * G * (1.6 - w.fog), w.W); view.strip(c, 'veil2', -w.cam * 1.1 - t * 9 - 700, y + 50 * G * (1.4 - w.fog), w.W); c.globalAlpha = 1; }
  view.plane(c, 'crown', -w.cam, 0, w.W); spores(c, w, t, 46 + Math.round((w.fog ?? 0) * 120), 0.55 + (w.fog ?? 0) * 0.4); view.plane(c, 'front', -w.cam * FRONT, 0, w.W); if (w.storm > 0.02) rain(c, w, t, w.storm);
}
export { CW, col };
