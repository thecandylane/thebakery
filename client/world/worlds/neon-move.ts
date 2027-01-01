// Neon rain, as it moves: the planes slide past each other, the wet street gives back what stands over it, signs lose heart, somebody lives behind the lit windows, and it rains.
// Each plane is painted once for a height of screen and becomes a picture for each quarter of an hour (only its palette is other then); a frame puts slices of those pictures on each other.
// The engine draws the living ones between back, mid and front. All of it is a pure function of the world and t.
import { G, clamp, dith, h2, noise2, rgbOf, smooth } from './neon-kit.ts';
import type { Brush, Ctx } from './neon-kit.ts';
import type { Table } from './paper.ts';
import { A, AT, B, C, DEEP, FOOT, GY, L, N, P, RAIL, V, WET, core, floor, palette, seen, shop } from './neon-ink.ts';
import type { View } from './neon-ink.ts';
import { STALL } from './neon-town.ts';
import { CANAL, PLAT, ROOFS, ground, town } from './neon-paint.ts';
import type { Town } from './neon-paint.ts';

const make = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
interface Pic { c: HTMLCanvasElement; w: number }
interface Set { town: Town; ch: number; hour: number; pal: string[]; ink: Uint32Array; far: Pic[]; rail: Pic; near: Pic; dark: (Pic | null)[]; off: (Pic | null)[]; glow: Uint8Array; comp: Uint8Array; key: string; wet: { c: HTMLCanvasElement; x: Ctx; d: ImageData; v: Uint32Array } | null; tick: string; rain: HTMLCanvasElement[]; puffs: HTMLCanvasElement[][] }
const towns = new Map<number, Town>();   // one for each height of screen; the last two are kept
let set: Set | null = null;

const picture = (px: Uint8Array, w: number, h: number, ink: Uint32Array, t?: Table): Pic => { const c = make(w, h), x = c.getContext('2d')!, d = x.createImageData(w, h), v = new Uint32Array(d.data.buffer); for (let i = 0; i < v.length; i++) { const q = px[i]!; if (q) v[i] = ink[t ? t[q]! : q]!; } x.putImageData(d, 0, 0); return { c, w }; };

// What the world keeps for its own picture and life. Nothing here is read by the engine.
export interface Mine { rain: number; wind: number; cut: { from: number; to: number } | null; flash: number; petals: number; look: { x: number } | null; crumbs?: number; storm?: number; at?: number; taken?: Map<number, number> }   // look: something that all turn to, at a cell of the world
export const mine = (w: any): Mine => (w.neon ??= { rain: 0.5, wind: 0, cut: null, flash: 0, petals: 1, look: null });
export const gone = (w: any, X: number): boolean => { const q = mine(w).cut; if (!q) return false; const c = (X >> 4) * 16 + h2(X >> 4, 1, 24) * 40; return c >= q.from && c <= q.to; };   // whether the light is out at a cell of the world
export const oyOf = (w: any) => Math.ceil(w.H / G) - FOOT;             // cells of sky over the chosen picture
export const px = (X: number) => X * G;                                 // a cell of the world in the pixels the living ones are measured in
export const py = (w: any, y: number) => (y + oyOf(w)) * G;

function scene(w: any): Set {
  const ch = Math.ceil(w.H / G), hour = Math.round((w.hour ?? 23) * 4) / 4; if (set && set.ch === ch && set.hour === hour) return set;
  let q = towns.get(ch); if (!q) { q = town(ch); towns.set(ch, q); if (towns.size > 2) towns.delete(towns.keys().next().value!); }
  const pal = palette(hour), ink = Uint32Array.from(pal, (v) => { const [r, g, b] = rgbOf(v); return (255 << 24 | b! << 16 | g! << 8 | r!) >>> 0; }), of = (p: { px: Uint8Array; w: number }) => picture(p.px, p.w, ch, ink), old = set?.town === q ? set : null;
  return (set = { town: q, ch, hour, pal, ink, far: q.planes.map(of), rail: of(q.rail), near: of(q.near), dark: [], off: [], glow: old?.glow ?? glowOf(q), comp: old?.comp ?? new Uint8Array(0), key: '', wet: old?.wet ?? null, tick: '', rain: old?.rain ?? drops(), puffs: puffs(pal) });
}

// ---- light that lies on the wet stone: 1 to 3 warm, 4 and 5 the violet haze
const glowOf = (q: Town) => { const W = q.near.w, g = new Uint8Array(W * DEEP), lay = (x: number, y: number, rx: number, ry: number, n: number, from: number) => { for (let d = 0; d < DEEP; d++) for (let X = Math.max(0, Math.floor(x - rx)); X < Math.min(W, x + rx); X++) { const u = ((X - x) / rx) ** 2 + ((d - y) / ry) ** 2; if (u >= 1) continue; const k = 1 - Math.sqrt(u), s = Math.floor(k * k * n * 1.6 + (dith(X, d) - 0.5) * 0.9); if (s > 0) g[d * W + X] = from + Math.min(n, s) - 1; } }; lay(core.x + AT - 6, 3, 50, DEEP * 0.8, 2, 4); lay(286, 3, 30, DEEP * 0.6, 1, 4); lay(shop.x + AT + 44, 6, 84, DEEP, 3, 1); return g; };

// ---- rain in three depths: tiles that slide over the screen without a seam
const TILE = 144, SLANT = 0.16;
const drops = () => [0, 1, 2].map((l) => { const c = make(TILE, TILE), x = c.getContext('2d')!, d = x.createImageData(TILE, TILE), v = d.data, len = [5, 9, 17][l]!, n = [34, 20, 7][l]!, [r, g, b] = rgbOf(WET[l ? 1 : 0]!); for (let k = 0; k < n; k++) for (let j = 0; j < len; j++) { const X = ((Math.round(h2(k, l, 29) * TILE - j * SLANT) % TILE) + TILE) % TILE, Y = (Math.floor(h2(k, l, 30) * TILE) + j) % TILE, i = (Y * TILE + X) * 4; v[i] = r!; v[i + 1] = g!; v[i + 2] = b!; v[i + 3] = [70, 90, 105][l]!; } x.putImageData(d, 0, 0); return c; });

// ---- steam: rounds with a rough edge, in five sizes and two strengths
const puffs = (pal: string[]) => [V[0]!, V[1]!].map((col, s) => [2, 3, 5, 7, 9].map((r) => { const n = r * 2 + 3, c = make(n, n), x = c.getContext('2d')!; x.fillStyle = pal[col]!; x.globalAlpha = s ? 0.3 : 0.2; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot(i - n / 2 + 0.5, j - n / 2 + 0.5) / r < 0.9 + (noise2(i / 2, j / 2, r) - 0.5) * 0.6) x.fillRect(i, j, 1, 1); return c; }));

export const brush = (c: Ctx, w: any): Brush => { const s = scene(w); return { c, ox: -Math.round(w.cam / G), oy: s.ch - FOOT, pal: s.pal, cw: Math.ceil(w.W / G) }; };
export const put = (b: Brush, X: number, y: number, w: number, h: number, col: number) => { b.c.fillStyle = b.pal[col]!; b.c.fillRect((Math.round(X) + b.ox) * G, (Math.round(y) + b.oy) * G, Math.round(w) * G, Math.round(h) * G); };
export const inView = (b: Brush, X: number, w: number) => X + w + b.ox > 0 && X + b.ox < b.cw;

const runs = (w: any, b: Brush): [number, number][] => { if (!mine(w).cut) return []; const out: [number, number][] = []; for (let x = 0; x < b.cw;) { const X = x - b.ox, to = Math.min(b.cw, x + 16 - (((X % 16) + 16) % 16)); if (gone(w, X)) { const l = out.at(-1); if (l && l[1] === x) l[1] = to; else out.push([x, to]); } x = to; } return out; };
let built = -1;   // one dark picture a frame, so the blackout never costs a stutter
const dark = (s: Set, k: number, t: number): Pic | null => { if (s.dark[k]) return s.dark[k]!; if (built === t) return null; built = t; const p = k < 4 ? s.town.planes[k]! : k === 4 ? s.town.rail : s.town.near; return (s.dark[k] = picture(p.px, p.w, s.ch, s.ink, k === 5 ? Uint8Array.from(s.town.dark, (v, i) => (i >= N[6]! ? s.town.out[i]! : v)) : s.town.dark)); };
const lay = (c: Ctx, p: Pic, sx: number, s: Set, x0: number, x1: number) => { if (x1 > x0) c.drawImage(p.c, sx + x0, 0, x1 - x0, s.ch, x0 * G, 0, (x1 - x0) * G, s.ch * G); };
const where = (s: Set, b: Brush, k: number) => Math.round(seen(-b.ox + b.cw / 2, k)) + s.town.planes[k]!.ox - (b.cw >> 1);   // the first cell of that plane on the screen

export function back(c: Ctx, w: any, t: number) {
  const s = scene(w), b = brush(c, w), off = runs(w, b); c.imageSmoothingEnabled = false;
  for (let k = 0; k < 4; k++) { const sx = where(s, b, k); lay(c, s.far[k]!, sx, s, 0, b.cw); if (k && off.length) { const d = dark(s, k, t); if (d) for (const [x0, x1] of off) lay(c, d, sx, s, x0, x1); } if (k === 1 || k === 2) traffic(b, s, k, t); if (k === 2) needle(b, s, t); if (k === 3) { street(b, s, w, t); for (const q of s.town.signs) if (q.k === 3 && tired(q.seed, q.way, t)) { const x = q.x + s.town.planes[3]!.ox - sx; if (x > -9 && x < b.cw) { b.c.fillStyle = b.pal[N[2]!]!; b.c.fillRect(x * G, (q.y + b.oy) * G, q.w * G, q.h * G); } } } }
  lay(c, s.rail, -b.ox, s, 0, b.cw); if (off.length) { const d = dark(s, 4, t); if (d) for (const [x0, x1] of off) lay(c, d, -b.ox, s, x0, x1); }
}
const KERB = [N[5]!, N[3]!, N[3]!, N[1]!];   // the edge of the pavement
const tired = (seed: number, way: number, t: number) => { const a = h2(seed, Math.floor(t * 11), 22), q = h2(seed, Math.floor(t / 2.7), 23); return (way === 2 && q < 0.45 && a < 0.5) || (way === 1 && q < 0.12 && a < 0.6); };
const far = (b: Brush, s: Set, k: number, x: number, y: number, w: number, h: number, col: number) => { const X = Math.round(x) + s.town.planes[k]!.ox - where(s, b, k); if (X > -w && X < b.cw) { b.c.fillStyle = b.pal[col]!; b.c.fillRect(X * G, (Math.round(y) + b.oy) * G, w * G, h * G); } };
function traffic(b: Brush, s: Set, k: number, t: number) { // far off, lights in lanes between the towers
  const wide = b.cw + 60, x0 = where(s, b, k) - s.town.planes[k]!.ox - 30;
  for (let l = 0; l < 4; l++) { const dir = l % 2 ? 1 : -1, y = [52, 66, 88, 101][l]! + (k - 1) * 9, v = (3 + l) * k; for (let i = 0; i < 9; i++) { const u = h2(i, l, 401 + k) * 640 + dir * t * v, x = x0 + ((((u - x0) % wide) + wide) % wide); far(b, s, k, x, y + Math.round(Math.sin(i * 2.1 + t * 0.2)), 1, 1, dir > 0 ? C[3]! : V[2]!); if (k === 2) far(b, s, k, x - dir, y + Math.round(Math.sin(i * 2.1 + t * 0.2)), 1, 1, dir > 0 ? C[2]! : V[0]!); } }
}
function needle(b: Brush, s: Set, t: number) { const X = Math.round(504 * 0.575), y = Math.round(FOOT * 0.13) + 26; for (let i = -17; i <= 17; i += 3) far(b, s, 2, X + i, y, 2, 1, (i + 17) / 3 === Math.floor(t * 3) % 12 ? A[1]! : i % 2 ? C[4]! : C[3]!); }
function street(b: Brush, s: Set, w: any, t: number) { // cars that come and go at the end of the street
  if (gone(w, AT + core.x)) return; for (let k = 0; k < 5; k++) { const a = (t * 0.07 + k / 5) % 1, go = k % 2 === 0, u = go ? 1 - a : a, X = core.x - 6 + (go ? 1 : -1) * (3 + u * u * 22), y = GY - 7 + u * u * 5; for (const q of [-1, 1]) far(b, s, 3, X + q * (1 + u * 3), y, 1 + Math.round(u * 1.5), 1, go ? P[3]! : C[4]!); }
}

export function mid(c: Ctx, w: any, t: number) {
  const s = scene(w), b = brush(c, w), off = runs(w, b); c.imageSmoothingEnabled = false;
  wet(c, s, b, w, t);
  lay(c, s.near, -b.ox, s, 0, b.cw);
  windows(b, s, t);
  for (const [i, q] of s.town.signs.entries()) if (q.k === 4 && inView(b, q.x, q.w) && tired(q.seed, q.way, t)) { const p = (s.off[i] ??= cutOut(s, q)); c.drawImage(p.c, (q.x + b.ox) * G, (q.y + b.oy) * G, q.w * G, q.h * G); }
  tubes(b, t); shops(b, w, t);
  if (off.length) { const d = dark(s, 5, t); if (d) for (const [x0, x1] of off) lay(c, d, -b.ox, s, x0, x1); const x0 = Math.max(0, AT + shop.x - 5 + b.ox), x1 = Math.min(b.cw, AT + shop.x + shop.w + 27 + b.ox), y = (shop.y - 25 + b.oy); if (x1 > x0) c.drawImage(s.near.c, x0 - b.ox, y, x1 - x0, GY - shop.y + 25, x0 * G, y * G, (x1 - x0) * G, (GY - shop.y + 25) * G); }
  baker(b, t); if (!gone(w, STALL.x + 20)) cook(b, t);
  for (const [n, [X, y, r]] of STEAM.entries()) if (inView(b, X - 12, 44)) for (let k = 0; k < 7; k++) { const a = (t * 0.11 + k / 7 + n * 0.3) % 1, R = r * (0.3 + a * 0.9), p = s.puffs[a < 0.45 ? 1 : 0]![clamp(Math.round(R / 2), 0, 4)]!; if (a < 0.88) c.drawImage(p, Math.round(X + b.ox + a * 14 + Math.sin(a * 5 + k) * 3 - p.width / 2) * G, Math.round(y + b.oy - a * 46 - p.height / 2) * G, p.width * G, p.height * G); }
}
const STEAM: [number, number, number][] = [[AT + 212, GY, 9], [AT + 312, GY, 7], [AT + shop.x + 92, shop.y - 16, 6], [AT + 84, GY - 24, 6], [1215, GY - 40, 5], [1010, GY, 6], [204, GY - 58, 4]];
const cutOut = (s: Set, q: { x: number; y: number; w: number; h: number }): Pic => { const n = s.town.near, px = new Uint8Array(q.w * q.h); for (let j = 0; j < q.h; j++) for (let i = 0; i < q.w; i++) px[j * q.w + i] = n.px[(q.y + j + n.oy) * n.w + q.x + i]!; return picture(px, q.w, q.h, s.ink, s.town.off); };

// ---- somebody lives behind each lit window: walks past, looks out, waters a plant, watches a screen, puts the light out and on again
function windows(b: Brush, s: Set, t: number) {
  for (const [i, q] of s.town.panes.entries()) { if (!inView(b, q.x, q.w)) continue;
    const span = 26 + h2(i, 1, 411) * 30, n = Math.floor(t / span + h2(i, 2, 411)), u = (t / span + h2(i, 2, 411)) % 1, what = h2(i, n, 412), rect = (x: number, y: number, w: number, h: number, col: number) => { const x0 = Math.max(0, Math.round(x)), x1 = Math.min(q.w, Math.round(x + w)); if (x1 > x0) put(b, q.x + x0, q.y + y, x1 - x0, Math.min(h, q.h - y), col); }, body = (x: number, bob = 0) => { rect(x, q.h - 7 + bob, 3, 3, N[0]!); rect(x - 1, q.h - 4 + bob, 5, 4, N[0]!); };
    if (what < 0.16) { if (u > 0.06 && u < 0.94) { rect(0, 0, q.w, q.h, N[2]!); rect(q.w - 3, 1, 1, 3, N[3]!); } }                                        // out, for a while
    else if (what < 0.42) { const x = (u * 3 % 1) * (q.w + 14) - 7; if (u < 0.67) body(u < 0.34 ? x : q.w - x, Math.floor(t * 3) % 2); }                  // somebody passes, and comes back
    else if (what < 0.54) { rect(0, 0, q.w, q.h, q.hue[1]!); const f = h2(i, Math.floor(t * 4), 413); rect(1, q.h - 5, 4, 3, f < 0.3 ? A[1]! : f < 0.6 ? C[4]! : P[3]!); if (f < 0.5) rect(0, 2, q.w, 1, q.hue[2]!); body(q.w - 5); }   // a screen in a dark room
    else if (what < 0.64) { const x = q.w / 2 - 1, up = Math.floor(t * 1.6) % 4; body(x - 2); body(x + 3, up === 1 ? -1 : 0); }                              // two, who talk
    else if (what < 0.72) { const f = Math.floor(t * 2.5) % 2; body(q.w / 2 - 1); rect(q.w / 2 - 3 + f * 5, q.h - 6, 1, 3, N[0]!); }                         // one who dances alone
    put(b, q.x + (q.w >> 1), q.y, 1, q.h, N[0]!);
  }
}
function tubes(b: Brush, t: number) { // the bare signs have a life of their own: the eye looks about, the bowl steams, the drinks blink
  const look = [-3, 0, 0, 3, 0][Math.floor(t / 1.9) % 5]!; if (inView(b, AT + 111, 18)) { put(b, AT + 115, 62, 9, 3, C[0]!); if (t % 6.1 > 0.22) for (const [x, y] of [[1, 0], [0, 1], [2, 1], [1, 2]] as const) put(b, AT + 118 + look + x, 62 + y, 1, 1, P[4]!); }
  const f = Math.floor(t * 3); if (inView(b, AT + 115, 16)) { put(b, AT + 119, 140, 8, 4, P[0]!); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) put(b, AT + 119 + i * 2 + ((j + f + i) % 4 < 2 ? 1 : 0), 140 + j, 1, 1, (j + f) % 4 ? C[4]! : C[3]!); }
  if (inView(b, AT + 119, 34)) for (let i = 0; i < 4; i++) put(b, AT + 126 + i * 8, floor + 33, 1, 1, [P[3]!, L[1]!, C[4]!][(i + f) % 3]!);
}
function shops(b: Brush, w: any, t: number) {
  const f = Math.floor(t * 4), y = floor;
  { const x = ROOFS[0]!.a + 8; if (inView(b, x, 50)) for (let i = 0; i < 4; i++) { const X = x + 3 + i * 11, col = [C[4]!, L[1]!, P[4]!, V[2]!][i]!; put(b, X, y + 22, 6, 6, N[1]!); const k = f + i * 3; if (i === 0) { put(b, X + (k % 6), y + 27 - (k % 5), 1, 1, col); put(b, X + 2, y + 27, 2, 1, col); } else if (i === 1) { put(b, X, y + 24, 1 + (k % 5), 1, col); put(b, X + 1 + (k % 5), y + 23, 1, 3, P[3]!); } else if (i === 2) for (let q = 0; q < 3; q++) put(b, X + q * 2 + ((k >> 1) % 2), y + 23 + q, 1, 1, col); else { put(b, X + 2, y + 22 + (k % 6), 2, 1, col); put(b, X, y + 27, 6, 1, C[2]!); } } }
  { const x = ROOFS[1]!.a + 8; if (inView(b, x, 52)) for (let i = 0; i < 4; i++) if (i !== 3) { const X = x + 7 + i * 12, a = t * (i === 1 ? 7 : 2.4) + i, r = 2; put(b, X - 1, y + 30, 3, 3, C[1]!); for (const q of [0, 2.1, 4.2]) put(b, X + Math.round(Math.cos(a + q) * r), y + 31 + Math.round(Math.sin(a + q) * r), 1, 1, i === 0 ? P[4]! : i === 1 ? A[1]! : L[1]!); } }
  { const x = PLAT.a, top = RAIL - 40; if (inView(b, x + 56, 60)) { put(b, x + 77, top + 9, 28, 8, N[0]!); for (let q = 0; q < 3; q++) { const n = Math.floor(t / 7 + q * 0.3), wide = 10 + Math.round(h2(n, q, 414) * 14), in_ = clamp(((t / 7 + q * 0.3) % 1) * 12, 0, 1); put(b, x + 78, top + 10 + q * 3, Math.max(1, wide * in_), 1, [L[1]!, C[4]!, C[3]!][q]!); }
    const h = (w.hour ?? 23), hand = (a: number, r: number, col: number) => { for (let i = 1; i <= r; i++) put(b, x + 66 + Math.round(Math.sin(a) * i), top + 12 - Math.round(Math.cos(a) * i), 1, 1, col); }; for (let j = -3; j <= 3; j++) { const n = j === 3 || j === -3 ? 1 : j === 2 || j === -2 ? 2 : 3; put(b, x + 66 - n, top + 12 + j, n * 2 + 1, 1, V[2]!); } hand((h % 12) / 12 * 6.283, 2, N[0]!); hand((h % 1) * 6.283, 3, N[0]!); } }
}
// ---- who bakes: kneads, looks into the oven, carries the tray to the shelf, wipes a brow
function baker(b: Brush, t: number) {
  const { y } = shop, x = AT + shop.x; if (!inView(b, x - 4, shop.w + 30)) return;
  const u = t % 34, go = (a: number, z: number, from: number, to: number) => from + (to - from) * smooth(a, z, u), bx = u < 11 ? 8 : u < 14 ? go(11, 14, 8, 48) : u < 20 ? 48 : u < 24 ? go(20, 24, 48, 27) : u < 29 ? 27 : go(29, 33, 27, 8), step = Math.floor(t * 5) % 2, moves = (u > 11 && u < 14) || (u > 20 && u < 24) || u > 29, nod = u < 11 ? Math.floor(t * 2.4) % 2 : moves ? step : 0, X = x + Math.round(bx), tray = u > 17 && u < 27;
  const hot = u > 13 && u < 19; put(b, x + 53, y + 13, 9, 9, B[0]!); put(b, x + 54, y + 14, 7, 6, hot ? B[4]! : B[2]!); if (hot) put(b, x + 55, y + 15 + (Math.floor(t * 6) % 2), 5, 3, B[3]!); else put(b, x + 54, y + 17, 7, 1, B[0]!);
  put(b, X, y + 14 + nod, 8, 12 - nod, B[1]!); put(b, X + 1, y + 9 + nod, 6, 5, B[2]!); put(b, X, y + 5 + nod, 8, 3, B[4]!); put(b, X + 1, y + 8 + nod, 6, 1, B[4]!); put(b, X, y + 5 + nod, 1, 3, B[2]!); put(b, X + 2, y + 16, 4, 10, B[4]!);
  if (tray) { const up = u > 24 ? 4 : 0; put(b, X - 2, y + 16 - up, 13, 1, B[0]!); for (let i = 0; i < 3; i++) put(b, X - 1 + i * 4, y + 14 - up, 3, 2, B[2]!); } else if (u < 11) { put(b, X - 3, y + 20, 14, 1, B[0]!); put(b, X + 1, y + 18 + nod, 6, 2 - nod, B[4]!); put(b, X, y + 16 + nod, 2, 2, B[2]!); put(b, X + 6, y + 16 + nod, 2, 2, B[2]!); } else put(b, X + (u > 27 && u < 29 ? 5 : 7), y + (u > 27 && u < 29 ? 9 : 16), 2, 2, B[2]!);
  for (const i of [0, 21, 41]) put(b, x + i, y, 1, shop.h, B[1]!); put(b, x - 2, y + shop.h, shop.w + 4, 2, B[2]!);
}

function cook(b: Brush, t: number) { // stirs, throws the noodles up, fills a bowl and calls
  const x = STALL.x, y = GY - 14; if (!inView(b, x, STALL.w)) return; const u = t % 17, X = x + Math.round(u < 7 ? 9 : u < 9 ? 9 + (u - 7) * 8 : u < 15 ? 25 : 25 - (u - 15) * 8), nod = Math.floor(t * 3) % 2;
  put(b, X, y - 8 + nod, 8, 8 - nod, N[5]!); put(b, X + 1, y - 8 + nod, 6, 8 - nod, C[4]!); put(b, X + 1, y - 13 + nod, 6, 5, V[1]!); put(b, X, y - 15 + nod, 8, 2, P[3]!); put(b, X + 6, y - 14 + nod, 3, 1, P[3]!); put(b, X + 5, y - 11 + nod, 1, 1, N[0]!);
  if (u < 7) { const up = Math.abs(Math.sin(t * 3)) * 6; put(b, X + 7, y - 6 + nod, 3, 1, V[1]!); for (let i = 0; i < 4; i++) put(b, X + 8 + i, y - 5 - up + (i % 2), 1, 1 + Math.round(up / 2), A[1]!); } else if (u < 15) { put(b, X + 7, y - 4, 4, 1, V[1]!); put(b, X + 10, y - 3 + nod, 5, 2, C[3]!); } for (const i of [4, 18]) { put(b, x + i, GY - 20, 9, 6, N[4]!); put(b, x + i, GY - 20, 9, 1, N[7]!); } put(b, x - 2, GY - 14, STALL.w + 4, 2, N[5]!);
}

// ---- the wet street: it gives back what stands over it. Clear in the puddles, broken and dark on the stone, restless on open water.
function wet(c: Ctx, s: Set, b: Brush, w: any, t: number) {
  const q = s.town, cw = b.cw, cc = -b.ox, near = q.near, NW = near.w, foot = GY + b.oy, key = `${cc} ${cw}`;
  if (s.key !== key) { // all planes on each other, as the camera sees them now: only for the mirror
    s.key = key; if (s.comp.length !== cw * foot) s.comp = new Uint8Array(cw * foot); const at = [0, 1, 2, 3].map((k) => where(s, b, k)), [p0, p1, p2, p3] = q.planes as [View, View, View, View];
    for (let y = 0, o = 0; y < foot; y++) { const n = y * NW + cc, a0 = y * p0.w + at[0]!, a1 = y * p1.w + at[1]!, a2 = y * p2.w + at[2]!, a3 = y * p3.w + at[3]!; for (let x = 0; x < cw; x++, o++) s.comp[o] = near.px[n + x] || q.rail.px[n + x] || p3.px[a3 + x] || p2.px[a2 + x] || p1.px[a1 + x] || p0.px[a0 + x]!; }
  }
  const tick = `${key} ${Math.floor(t * 12)} ${mine(w).cut ? 1 : 0}`, H = s.ch - foot;
  if (!s.wet || s.wet.c.width !== cw || s.wet.c.height !== H) { const e = make(cw, H), x = e.getContext('2d')!, d = x.createImageData(cw, H); s.wet = { c: e, x, d, v: new Uint32Array(d.data.buffer) }; s.tick = ''; }
  if (s.tick !== tick) { s.tick = tick; const v = s.wet.v, ts = Math.floor(t * 12) / 12, bx0 = AT + shop.x - 8, bx1 = AT + shop.x + shop.w + 32, out = new Uint8Array(cw); if (mine(w).cut) for (let x = 0; x < cw; x++) out[x] = gone(w, x + cc) && (x + cc < bx0 || x + cc > bx1) ? 1 : 0;
    for (let d = 0; d < H; d++) { const k = d / DEEP, sway = Math.sin((GY + d) * 1.3 + ts * 2.1) * (0.4 + k * 1.6) + Math.sin((GY + d) * 0.45 - ts * 1.3) * k * 2, far = 1.15 + d * 0.042, nr = (foot + d) * NW + cc, wave = Math.floor(ts * 3 + d * 0.37);
      for (let x = 0; x < cw; x++) { const i = d * cw + x; if (near.px[nr + x]) { v[i] = 0; continue; } const X = x + cc, o = d * NW + X, g = q.ground[o]!, Y = foot - 1 - Math.round(d * (X > bx0 && X < bx1 ? 0.98 : far)) + q.smear[o]!, sx = x + Math.round(g === 1 ? sway : g === 2 ? sway * 1.5 : sway * 0.4); let col = d < 4 && g < 2 ? KERB[d]! : s.comp[(Y < 0 ? 0 : Y >= foot ? foot - 1 : Y) * cw + (sx < 0 ? 0 : sx >= cw ? cw - 1 : sx)]!;
        if (out[x]) col = q.dark[col]!; col = (g === 1 ? q.wet : g === 2 ? q.sea : q.dull)[col]!; if (g === 2 && h2((X + wave) >> 2, d >> 1, 415) > 0.93 && (X + d) % 3) col = d < 14 ? C[1]! : N[4]!; const w_ = s.glow[o]!; if (w_ && !(w_ > 3 && out[x])) col = (w_ > 3 ? q.fog[w_ - 4]! : q.warm[w_ - 1]!)[col]!; v[i] = s.ink[col]!; } }
    s.wet.x.putImageData(s.wet.d, 0, 0); }
  c.drawImage(s.wet.c, 0, foot * G, cw * G, H * G);
  for (let k = 0; k < 7; k++) put(b, AT + 166 + k * 30 - (k - 3) * 2, GY + 15, 15, 2, N[5]!);   // what is left of the paint on the road
}

const POUR = [[0.8, 47, 61], [0.92, 19, 23], [0.98, 71, 97], [1.02, 33, 41]] as const;   // the harder it rains, the more sheets of drops lie over each other
export function front(c: Ctx, w: any, t: number) {
  const s = scene(w), b = brush(c, w), m = mine(w), deep = s.ch - b.oy - GY; c.imageSmoothingEnabled = false;
  // rings where the drops fall, small crowns on the roofs
  for (let k = 0, n = Math.round(b.cw * 0.14 * m.rain); k < n; k++) { const life = 0.7, q = Math.floor(t / life + h2(k, 1, 25)), a = (t / life + h2(k, 1, 25)) % 1; if (a > 0.8) continue; const X = Math.floor(h2(k, q, 26) * (b.cw + 40)) - 20 - b.ox, y = GY + 4 + h2(k, q, 27) * (deep - 5), i = Math.floor(y - GY) * s.town.near.w + X; if (X < 0 || X >= s.town.near.w || (s.town.ground[i] === 3)) continue; const r = 1 + a * (2 + (y - GY) / 9), lit = a < 0.4 ? A[1]! : N[6]!; for (const sx of [-1, 1]) { put(b, X + sx * r, y, 1, 1, lit); put(b, X + sx * r * 0.6, y - r * 0.35, 1, 1, N[6]!); put(b, X + sx * r * 0.6, y + r * 0.35, 1, 1, N[6]!); } }
  for (const [n, r] of ROOFS.entries()) if (inView(b, r.a, r.b - r.a)) for (let k = 0; k < 9; k++) { const q = Math.floor(t * 3 + h2(k, n, 416)), a = (t * 3 + h2(k, n, 416)) % 1; if (a < 0.4 && h2(k, q, 417) < m.rain) { const X = r.a + 2 + h2(k, q, 418) * (r.b - r.a - 4); put(b, X, r.y - 1, 1, 1, A[1]!); put(b, X + (a < 0.2 ? 1 : -1), r.y - 2, 1, 1, A[0]!); } }
  // blossom leaves let go in the park and sail off to the right
  if (inView(b, 0, CANAL[0]! + 60)) for (let k = 0; k < 26; k++) { const v = 0.035 + h2(k, 1, 421) * 0.03, a = (t * v + h2(k, 2, 421)) % 1, q = Math.floor(t * v + h2(k, 2, 421)), X = h2(k, q, 422) * 130 + a * (34 + m.wind * 60) + Math.sin(a * 17 + k) * 5, y = 138 + h2(k, q, 423) * 26 + a * 92; if (y < ground(X) + 26 && X < 236) { put(b, X, y, Math.sin(a * 40 + k) > 0 ? 2 : 1, 1, P[k % 3 ? 4 : 3]!); } }
  // rain
  const tilt = SLANT + m.wind * 0.5; for (let l = 0; l < 3; l++) { const v = [150, 230, 340][l]!, a = clamp(m.rain * [1.5, 1.3, 1.1][l]!, 0, 1), y0 = Math.floor((t * v) % TILE), x0 = -Math.floor((t * v * tilt + (l < 2 ? w.cam / G * 0.6 : w.cam / G)) % TILE); if (a <= 0.02) continue; c.globalAlpha = a; for (let j = y0 - TILE; j < s.ch; j += TILE) for (let i = x0; i < b.cw; i += TILE) c.drawImage(s.rain[l]!, i * G, j * G, TILE * G, TILE * G); for (const [from, dx, dy] of POUR) if (m.rain > from && l) { c.globalAlpha = a * clamp((m.rain - from) * 7, 0, 1); for (let j = y0 - TILE - dy; j < s.ch; j += TILE) for (let i = x0 - dx; i < b.cw; i += TILE) c.drawImage(s.rain[l]!, i * G, j * G, TILE * G, TILE * G); } } c.globalAlpha = 1;
  if (m.flash > 0) { c.globalAlpha = m.flash * 0.1; c.fillStyle = b.pal[A[1]!]!; c.fillRect(0, 0, w.W, w.H); c.globalAlpha = 1; }
}
