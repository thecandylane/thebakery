// The brush the worlds are painted with. A picture is a grid of cells, one cell one art pixel (the page blows it up by G), and every cell holds a number
// of the world's own palette: no colour can come in that is not on the ramp, and another hour is the same picture with another palette.
// Each cell also has a depth, so what moves passes behind what stands nearer, and a mark for what answers to light.
import { clamp, h2, mix } from '../core.ts';

export interface Pic { w: number; h: number; i: Uint8Array; z: Uint8Array; m: Uint8Array }
export type Ramp = number[];
export const pic = (w: number, h: number): Pic => ({ w, h, i: new Uint8Array(w * h), z: new Uint8Array(w * h), m: new Uint8Array(w * h) });

// ---- colours: named ramps, dark to light. Number 0 is "nothing".
export function palette<K extends string>(ramps: Record<K, string[]>): { hex: string[]; r: Record<K, Ramp> } {
  const hexes = ['#000000'], r = {} as Record<K, Ramp>;
  for (const k of Object.keys(ramps) as K[]) r[k] = ramps[k].map((h) => hexes.push(h) - 1);
  return { hex: hexes, r };
}
export const inks = (hex: string[]) => Uint32Array.from(hex, (h, i) => (i ? (0xFF000000 | parseInt(h.slice(5, 7), 16) << 16 | parseInt(h.slice(3, 5), 16) << 8 | parseInt(h.slice(1, 3), 16)) >>> 0 : 0));
export function between(keys: [number, string[]][], hour: number): string[] {   // the palette of an hour, between the ones that were mixed by hand
  let i = 0; while (i < keys.length - 2 && keys[i + 1]![0] <= hour) i++;
  const a = keys[i]!, b = keys[i + 1]!, u = clamp((hour - a[0]) / (b[0] - a[0]), 0, 1);
  return a[1].map((h, k) => mix(h, b[1][k]!, u));
}

// ---- noise and dither
const BAYER = Float32Array.from([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], (v) => (v + 0.5) / 16 - 0.5);
export const bay = (x: number, y: number) => BAYER[(y & 3) << 2 | (x & 3)]!;
const s3 = (f: number) => f * f * (3 - 2 * f);
export function n2(x: number, y: number, s: number) { const i = Math.floor(x), j = Math.floor(y), u = s3(x - i), v = s3(y - j), a = h2(i, j, s), b = h2(i + 1, j, s), c = h2(i, j + 1, s), d = h2(i + 1, j + 1, s); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; }
export const fbm = (x: number, y: number, s: number) => n2(x, y, s) * 0.55 + n2(x * 2.1, y * 2.1, s + 1) * 0.29 + n2(x * 4.3, y * 4.3, s + 2) * 0.16;
export function crystal(x: number, y: number, s: number): [number, number] {   // the flat face a point lies on (a number of its own) and how far its edge is
  const i = Math.floor(x), j = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
  for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = i + a, v = j + b, d = Math.hypot(u + h2(u, v, s) - x, v + h2(u, v, s + 9) - y); if (d < d1) { d2 = d1; d1 = d; id = h2(u, v, s + 5); } else if (d < d2) d2 = d; }
  return [id, d2 - d1];
}
// v from 0 to 1 on a ramp; soft: how wide the dithered seam between two steps is, 0 for a clean edge
export const pick = (r: Ramp, v: number, x = 0, y = 0, soft = 0) => r[clamp(Math.floor(v * r.length + bay(x, y) * soft), 0, r.length - 1)]!;

// ---- marks on a picture. z is how near it is.
export function dot(p: Pic, x: number, y: number, i: number, z = 0, m = 0) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= p.w || y >= p.h || !i) return; const k = y * p.w + x; p.i[k] = i; p.z[k] = z; p.m[k] = m; }
export function box(p: Pic, x: number, y: number, w: number, h: number, i: number, z = 0, m = 0) { for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) dot(p, Math.round(x) + a, Math.round(y) + b, i, z, m); }
export function line(p: Pic, x0: number, y0: number, x1: number, y1: number, i: number, z = 0, m = 0, thick = 1) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let k = 0; k <= n; k++) for (let a = 0; a < thick; a++) dot(p, x0 + (x1 - x0) * k / n + a, y0 + (y1 - y0) * k / n, i, z, m); }
export function rope(p: Pic, x0: number, y0: number, x1: number, y1: number, sag: number, i: number, z = 0) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) + sag); for (let k = 0; k <= n; k++) { const u = k / n; dot(p, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag, i, z); } }
export function art(p: Pic, rows: string[], pal: Record<string, number>, x: number, y: number, z = 0, flip = false, m = 0) { rows.forEach((s, j) => { for (let i = 0; i < s.length; i++) { const v = pal[s[flip ? s.length - 1 - i : i]!]; if (v) dot(p, Math.round(x) + i, Math.round(y) + j, v, z, m); } }); }

// Round things that share one light: clouds, crowns of leaves. Each cell belongs to the ball that stands out most there.
export interface Ball { x: number; y: number; r: number; f?: number }   // f: flat, how much lower than wide
export function balls(p: Pic, list: Ball[], o: { ramp: Ramp; lx: number; ly: number; z: number; m?: number; soft?: number; add?: (x: number, y: number) => number; foot?: number; rough?: number }) {
  let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (const b of list) { x0 = Math.min(x0, b.x - b.r); x1 = Math.max(x1, b.x + b.r); y0 = Math.min(y0, b.y - b.r); y1 = Math.max(y1, b.y + b.r); }
  x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(p.w - 1, Math.ceil(x1)); y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(p.h - 1, o.foot ?? 1e9, Math.ceil(y1));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    let top = 0, nx = 0, ny = 0;
    for (const b of list) { const u = (x - b.x) / b.r, v = (y - b.y) / (b.r * (b.f ?? 1)), q = 1 - u * u - v * v; if (q <= 0) continue; const h = Math.sqrt(q) * b.r; if (h > top) { top = h; nx = u; ny = v; } }
    if (top <= (o.rough ? o.rough * h2(x, y, 3) : 0)) continue;
    dot(p, x, y, pick(o.ramp, 0.5 + 0.5 * (nx * o.lx + ny * o.ly) + (o.add?.(x, y) ?? 0), x, y, o.soft ?? 0.5), o.z, o.m);
  }
}

// ---- what moves: a clear sheet over the still picture. A thing at depth z shows only where nothing nearer stands.
export interface Sheet { w: number; h: number; px: Uint32Array; ink: Uint32Array; s: Pic }
export function put(f: Sheet, x: number, y: number, i: number, z: number) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= f.w || y >= f.h) return; const k = y * f.w + x; if (f.s.z[k]! <= z) f.px[k] = f.ink[i]!; }
export function swim(f: Sheet, rows: string[], pal: Record<string, number>, x: number, y: number, z: number, dir = 1, bend: (u: number) => number = () => 0, slope = 0) {   // a sprite facing right, whose columns slide: u is 0 at the tail and 1 at the nose
  const w = rows[0]!.length, x0 = Math.round(x - w / 2), y0 = Math.round(y - rows.length / 2);
  for (let i = 0; i < w; i++) { const by = Math.round(bend(i / w) + (i - w / 2) * slope), X = dir > 0 ? x0 + i : x0 + w - 1 - i; for (let j = 0; j < rows.length; j++) { const v = pal[rows[j]![i]!]; if (v) put(f, X, y0 + j + by, v, z); } }
}
export function relight(f: Sheet, cx: number, cy: number, r: number, lut: Uint8Array, a: number, only = 0, flat = 1) {   // what stands near a light goes one step up its ramp
  for (let y = Math.max(0, Math.ceil(cy - r * flat)); y <= Math.min(f.h - 1, cy + r * flat); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(f.w - 1, cx + r); x++) {
    const k = y * f.w + x, up = lut[f.s.i[k]!]!; if (!up || (only && f.s.m[k] !== only)) continue;
    const d = 1 - Math.hypot((x - cx) / r, (y - cy) / (r * flat)); if (d * a + bay(x, y) * 0.4 > 0.35) f.px[k] = f.ink[up]!;
  }
}
export function steps(...ramps: Ramp[]) { const l = new Uint8Array(256); for (const r of ramps) for (let k = 0; k < r.length - 1; k++) l[r[k]!] = r[k + 1]!; return l; }

// ---- a world: what stands is painted once for a screen, what moves comes on a sheet of its own
export interface Made { hex(hour: number): string[]; paint(w: number, h: number): Pic; move(f: Sheet, t: number, hour: number): void }
export function world(o: Made) {
  let s: Pic | null = null, f: Sheet | null = null, at = NaN, img: ImageData | null = null;
  const ready = (W: number, H: number, hour: number) => {
    if (!s || s.w !== W || s.h !== H) { s = o.paint(W, H); f = null; }
    if (!f || at !== hour) { const ink = inks(o.hex(hour)); if (f) f.ink = ink; else { f = { w: W, h: H, px: new Uint32Array(W * H), ink, s }; img = null; } at = hour; }
    return f;
  };
  const base = (W: number, H: number, hour: number) => { const q = ready(W, H, hour); return Uint32Array.from(q.s.i, (i) => q.ink[i]!); };
  const over = (W: number, H: number, t: number, hour: number) => { const q = ready(W, H, hour); q.px.fill(0); o.move(q, t, hour); return q.px; };
  return {
    base, over,   // the same as numbers, for a check without a page
    still(c: CanvasRenderingContext2D, W: number, H: number, hour: number) { c.putImageData(new ImageData(new Uint8ClampedArray(base(W, H, hour).buffer), W, H), 0, 0); },
    live(c: CanvasRenderingContext2D, W: number, H: number, t: number, hour: number) { const px = over(W, H, t, hour); img ??= new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer), W, H); c.putImageData(img, 0, 0); },
  };
}

// A large swimmer, drawn from its outline: up and down are how far back and belly stand off the middle line, u from 0 at the tail to 1 at the nose; skin gives the colour, v from 0 on the back to 1 on the belly.
export interface Beast { len: number; up(u: number): number; down(u: number): number; skin(u: number, v: number, x: number, y: number): number; bend(u: number): number; fluke: [number, number]; fin?: [number, number, number, number]; fincol?: number; slope?: number }   // fluke: how far the two tail lobes reach up and down; fin: where, how long, how far back, how thick
export function beast(f: Sheet, x: number, y: number, z: number, dir: number, b: Beast, mask?: (x: number, y: number) => boolean) {
  const at = (i: number) => y + b.bend(i / b.len) + (i - b.len / 2) * (b.slope ?? 0), X = (i: number) => Math.round(x + (i - b.len / 2) * dir), set = (px: number, py: number, c: number) => { if (c && (!mask || mask(px, py))) put(f, px, py, c, z); };
  const [a, c] = b.fluke, big = Math.max(a, c); for (let k = 0; k < big; k++) { const q = k / big, thick = Math.max(1, Math.round((1 - q) * big * 0.5)); for (let j = 0; j < thick; j++) { if (k < a) set(X(-q * big * 0.55 + j), Math.round(at(0) - k), b.skin(0, 0.1, k, j)); if (k < c) set(X(-q * big * 0.8 + j), Math.round(at(0) + k * 0.6), b.skin(0, 0.45, k, j)); } }
  for (let i = 0; i <= b.len; i++) { const u = i / b.len, m = at(i), t = Math.round(m - b.up(u)), e = Math.round(m + b.down(u)); for (let j = t; j <= e; j++) set(X(i), j, b.skin(u, (j - t + 0.5) / (e - t + 1), i, j - t)); }
  if (b.fin) { const [u, n, back, w] = b.fin, i = u * b.len, m = at(i) + b.down(u) * 0.55; for (let k = 0; k < n; k++) { const q = k / n, thick = Math.max(1, Math.round(w * (1 - q * q))); for (let j = 0; j < thick; j++) set(X(i - q * back - j), Math.round(m + k), j ? b.fincol! : b.skin(u, 0.05, 0, 0)); } }
}
