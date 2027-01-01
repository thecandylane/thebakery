// The paper the new worlds are painted on: one byte for each art pixel (G screen pixels), a number in the palette of the world. So no colour can get in that is not in the ramp,
// light and haze are tables from colour to colour, and a frame may read what already stands there: true reflections, light that falls on things.
import { G, clamp, h2, mix, rgb } from '../core.ts';

export { G, clamp, h2, mix };
export type Ctx = CanvasRenderingContext2D;
export type Table = Uint8Array;   // from colour to colour
export interface Pix { w: number; h: number; px: Uint8Array; z: Uint8Array }   // z: how near the plane is that a pixel belongs to; 0 is the sky
export const paper = (w: number, h: number): Pix => ({ w, h, px: new Uint8Array(w * h), z: new Uint8Array(w * h) });
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const dith = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)]!;
export const noise2 = (x: number, y: number, s: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h2(i, j, s) * (1 - u) + h2(i + 1, j, s) * u) * (1 - v) + (h2(i, j + 1, s) * (1 - u) + h2(i + 1, j + 1, s) * u) * v; };
export const fbm = (x: number, y: number, s: number, n = 4) => { let a = 0, k = 0.5, t = 0; for (let i = 0; i < n; i++) { a += k * noise2(x, y, s + i); t += k; k /= 2; x = x * 2 + 7.3; y = y * 2 + 3.1; } return a / t; };
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- marks. z: the plane they are on; a mark is hidden by what stands nearer. 255 lies over everything and leaves the planes as they are.
export function dot(p: Pix, x: number, y: number, col: number, z = 255) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= p.w || y >= p.h) return; const i = y * p.w + x; if (p.z[i]! <= z) { p.px[i] = col; if (z < 255) p.z[i] = z; } }
export function box(p: Pix, x: number, y: number, w: number, h: number, col: number, z = 255) {
  x = Math.round(x); y = Math.round(y); const x1 = Math.min(p.w, x + Math.round(w)), y1 = Math.min(p.h, y + Math.round(h));
  for (let j = Math.max(0, y); j < y1; j++) for (let i = Math.max(0, x), k = j * p.w + i; i < x1; i++, k++) if (p.z[k]! <= z) { p.px[k] = col; if (z < 255) p.z[k] = z; }
}
export function line(p: Pix, x0: number, y0: number, x1: number, y1: number, col: number, z = 255, w = 1) { const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) for (let k = 0; k < w; k++) dot(p, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n + k, col, z); }
export function oval(p: Pix, cx: number, cy: number, rx: number, ry: number, col: number, z = 255) { for (let j = -Math.ceil(ry); j <= Math.ceil(ry); j++) { const q = 1 - (j * j) / ((ry + 0.25) * (ry + 0.25)); if (q > 0) { const hw = Math.round(rx * Math.sqrt(q)); box(p, Math.round(cx) - hw, Math.round(cy) + j, 2 * hw + 1, 1, col, z); } } }
export function art(p: Pix, rows: string[], key: Record<string, number>, x: number, y: number, z = 255, flip = false) { // a small picture of letters, its corner at x, y
  x = Math.round(x); y = Math.round(y);
  for (let j = 0; j < rows.length; j++) { const r = rows[j]!; for (let i = 0; i < r.length; i++) { const k = key[r[flip ? r.length - 1 - i : i]!]; if (k !== undefined) dot(p, x + i, y + j, k, z); } }
}
export function wash(p: Pix, x0: number, y0: number, x1: number, y1: number, pick: (x: number, y: number, i: number) => Table | null | undefined) { // every pixel of a field through a table
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(p.w, Math.ceil(x1)); y1 = Math.min(p.h, Math.ceil(y1));
  for (let y = y0; y < y1; y++) for (let x = x0, i = y * p.w + x; x < x1; x++, i++) { const t = pick(x, y, i); if (t) p.px[i] = t[p.px[i]!]!; }
}
export function halo(p: Pix, cx: number, cy: number, rx: number, ry: number, steps: Table[], z = 254, rough = 0.5) { // light in steps round a lamp; steps from weak to strong
  const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(p.w, Math.ceil(cx + rx + 1)), y1 = Math.min(p.h, Math.ceil(cy + ry + 1)), n = steps.length;
  for (let y = Math.max(0, Math.floor(cy - ry)); y < y1; y++) { const v = ((y - cy) / ry) ** 2; if (v < 1) for (let x = x0, i = y * p.w + x; x < x1; x++, i++) { const u = (x - cx) / rx, q = u * u + v; if (q >= 1 || p.z[i]! > z) continue; const d = 1 - Math.sqrt(q), s = Math.floor(d * d * n * 1.6 + (dith(x, y) - 0.5) * rough); if (s > 0) p.px[i] = steps[Math.min(n, s) - 1]![p.px[i]!]!; } }
}

// ---- colours
export const nearest = (pal: string[], h: string) => { const q = rgb(h); let best = 1, bd = 1e9; for (let i = 1; i < pal.length; i++) { const c = rgb(pal[i]!), m = (c[0]! + q[0]!) / 2, r = c[0]! - q[0]!, g = c[1]! - q[1]!, b = c[2]! - q[2]!, d = (2 + m / 256) * r * r + 4 * g * g + (3 - m / 256) * b * b; if (d < bd) { bd = d; best = i; } } return best; };
export const tint = (pal: string[], col: string, a: number): Table => Uint8Array.from(pal, (h, i) => (i ? nearest(pal, mix(h, col, a)) : 0));   // as if a pane of that colour lay over it
export const lift = (pal: string[], col: string, a: number): Table => { const q = rgb(col); return Uint8Array.from(pal, (h, i) => (i ? nearest(pal, '#' + rgb(h).map((v, k) => Math.round(Math.min(255, v + q[k]! * a)).toString(16).padStart(2, '0')).join('')) : 0)); };   // as if that light fell on it
export function clean(p: Pix, times = 1, z = -1) { // a pixel with none of its own colour beside it takes the colour of its neighbours: clusters, not sand
  for (let n = 0; n < times; n++) { const o = p.px.slice(); for (let y = 1; y < p.h - 1; y++) for (let x = 1; x < p.w - 1; x++) { const i = y * p.w + x, c = o[i]!, a = o[i - 1]!, b = o[i + 1]!, u = o[i - p.w]!, d = o[i + p.w]!; if ((z >= 0 && p.z[i] !== z) || a === c || b === c || u === c || d === c) continue; p.px[i] = a === b ? a : u === d ? u : a; } }
}
export function blur(src: Float32Array, w: number, h: number, r: number, times = 2): Float32Array { // how light spreads
  let a = src; const n = 2 * r + 1;
  for (let k = 0; k < times; k++) {
    const b = new Float32Array(w * h), c = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]!; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]!; if (x >= 0) b[y * w + x] = s / n; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += b[(y + r) * w + x]!; if (y - r - 1 >= 0) s -= b[(y - r - 1) * w + x]!; if (y >= 0) c[y * w + x] = s / n; } }
    a = c;
  }
  return a;
}

// ---- a world: `paint` makes what stands (once for a size and an hour), `move` changes a copy of it for a moment t. Neither knows a canvas.
export interface Scene<M> { pix: Pix; pal: string[]; m: M }
export interface World { still(c: Ctx, W: number, H: number, hour: number): void; live(c: Ctx, W: number, H: number, t: number, hour: number): void; frame(w: number, h: number, t: number | null, hour: number): { w: number; h: number; px: Uint8Array; pal: string[] } }
export function world<M>(paint: (w: number, h: number, hour: number) => Scene<M>, move: (p: Pix, s: Scene<M>, t: number) => void): World {
  let key = '', s: Scene<M>, p: Pix, ink: Uint32Array, sheet: { c: HTMLCanvasElement; x: Ctx; d: ImageData; v: Uint32Array } | null = null;
  const ready = (w: number, h: number, hour: number) => { const q = Math.round(hour * 4) / 4, k = `${w} ${h} ${q}`; if (k === key) return; key = k; s = paint(w, h, q); p = { ...s.pix, px: s.pix.px.slice(), z: s.pix.z.slice() }; ink = Uint32Array.from(s.pal, (v) => { const [r, g, b] = rgb(v); return (255 << 24 | b! << 16 | g! << 8 | r!) >>> 0; }); };
  const step = (t: number) => { p.px.set(s.pix.px); p.z.set(s.pix.z); move(p, s, t); };
  const show = (c: Ctx, w: number, h: number, all: boolean) => {
    if (!sheet || sheet.c.width !== w || sheet.c.height !== h) { const e = document.createElement('canvas'); e.width = w; e.height = h; const x = e.getContext('2d')!, d = x.createImageData(w, h); sheet = { c: e, x, d, v: new Uint32Array(d.data.buffer) }; }
    const v = sheet.v, a = all ? s.pix.px : p.px, b = s.pix.px;
    for (let i = 0; i < v.length; i++) { const q = a[i]!; v[i] = all || q !== b[i] ? ink[q]! : 0; }   // what moves is put over what stands: only the pixels that are other
    sheet.x.putImageData(sheet.d, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(sheet.c, 0, 0, w * G, h * G);
  };
  const size = (n: number) => Math.ceil(n / G);
  return {
    still(c, W, H, hour) { ready(size(W), size(H), hour); show(c, size(W), size(H), true); },
    live(c, W, H, t, hour) { ready(size(W), size(H), hour); step(t); c.clearRect(0, 0, W, H); show(c, size(W), size(H), false); },
    frame(w, h, t, hour) { ready(w, h, hour); if (t !== null) step(t); return { w, h, px: t === null ? s.pix.px : p.px, pal: s.pal }; },
  };
}
