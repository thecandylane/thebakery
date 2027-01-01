// How a painted world comes onto the screen. Its pictures are painted once for a height of screen, as numbers of the palette; each lies on a canvas of its own, one dot a cell, and is blown up when it is drawn.
// Another hour is another palette: then the canvases are coloured anew, one in a frame, so no frame is long. A loop (falling water, sails, smoke) is a picture too: its frames lie side by side.
import { G } from '../core.ts';
import { inks, type Pic } from './brush.ts';

type C = CanvasRenderingContext2D;
export interface Loop { pic: Pic; n: number }   // n frames of the same width
export interface Set1 { [k: string]: Pic | Loop }
interface Plane { pic: Pic; n: number; cv: HTMLCanvasElement; c: C; img: ImageData; px: Uint32Array }
const canvas = (w: number, h: number): HTMLCanvasElement => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; };
const isLoop = (o: Pic | Loop): o is Loop => 'n' in o;

export class View {
  planes: Record<string, Plane> = {}; pal: string[] = []; h = 0; sw = 0;
  private make: (sw: number, h: number) => Set1; private hex: (hour: number) => string[]; private ink: Uint32Array = new Uint32Array(0); private hour = NaN; private key = ''; private todo: string[] = []; private want = ''; private since = 0;
  constructor(make: (sw: number, h: number) => Set1, hex: (hour: number) => string[]) { this.make = make; this.hex = hex; }
  // true when there is something to draw. A window that is being pulled larger keeps the old picture until it rests.
  ready(W: number, H: number, hour: number, now: number): void {
    const sw = Math.ceil(W / G), h = Math.ceil(H / G), k = `${sw} ${h}`;
    if (k !== `${this.sw} ${this.h}`) {
      if (this.want !== k) { this.want = k; this.since = now; }
      if (!this.h || Math.abs(now - this.since) > 0.3) { this.sw = sw; this.h = h; this.fill(hour); }
    }
    const at = Math.round(hour * 40) / 40;
    if (at !== this.hour) {
      const far = !(Math.abs(at - this.hour) < 0.2), pal = this.hex(at), key = pal.join('');
      this.hour = at;
      if (key !== this.key) { this.key = key; this.pal = pal; this.ink = inks(pal); this.todo = Object.keys(this.planes); if (far) while (this.todo.length) this.colour(this.todo.pop()!); }
    }
    if (this.todo.length) this.colour(this.todo.pop()!);
  }
  private fill(hour: number): void {
    const made = this.make(this.sw, this.h), old = this.planes; this.planes = {};
    for (const [k, o] of Object.entries(made)) {
      const p = isLoop(o) ? o.pic : o, was = old[k], cv = was && was.cv.width === p.w && was.cv.height === p.h ? was.cv : canvas(p.w, p.h), c = cv.getContext('2d')!, img = new ImageData(p.w, p.h);
      this.planes[k] = { pic: p, n: isLoop(o) ? o.n : 1, cv, c, img, px: new Uint32Array(img.data.buffer) };
    }
    this.hour = NaN; this.key = ''; void hour;
  }
  private colour(k: string): void { const p = this.planes[k]; if (!p) return; const { pic, px, img, c } = p, ink = this.ink; for (let i = 0; i < px.length; i++) px[i] = ink[pic.i[i]!]!; c.putImageData(img, 0, 0); }
  // A plane whose left edge stands x pixels from the screen's, its top at y. Only what is seen is drawn.
  plane(c: C, k: string, x: number, y: number, W: number): void {
    const p = this.planes[k]; if (!p) return;
    const a = Math.max(0, Math.floor(-x / G)), n = Math.min(p.cv.width - a, Math.ceil(W / G) + 2); if (n <= 0) return;
    c.drawImage(p.cv, a, 0, n, p.cv.height, Math.round(x) + a * G, Math.round(y), n * G, p.cv.height * G);
  }
  strip(c: C, k: string, x: number, y: number, W: number): void {   // one that closes on itself
    const p = this.planes[k]; if (!p) return; const L = p.cv.width * G; let a = -(((-x % L) + L) % L); for (; a < W; a += L) this.plane(c, k, a, y, W);
  }
  frame(c: C, k: string, i: number, x: number, y: number, flip = false): void {   // x, y: its top left corner, in pixels
    const p = this.planes[k]; if (!p) return; const w = p.cv.width / p.n, h = p.cv.height, f = ((Math.floor(i) % p.n) + p.n) % p.n;
    if (!flip) { c.drawImage(p.cv, f * w, 0, w, h, Math.round(x), Math.round(y), w * G, h * G); return; }
    c.save(); c.translate(Math.round(x) + w * G, 0); c.scale(-1, 1); c.drawImage(p.cv, f * w, 0, w, h, 0, Math.round(y), w * G, h * G); c.restore();
  }
}

// ---- light round a lamp: rings with a dithered seam, once for each reach and colour
const glows = new Map<string, HTMLCanvasElement>();
export function glow(c: C, x: number, y: number, r: number, col: string, a: number): void {   // all in pixels
  const n = Math.max(4, Math.min(80, Math.round(r / G / 2) * 2)), k = `${n}${col}`; let cv = glows.get(k);
  if (!cv) {
    if (glows.size > 90) glows.clear();
    cv = canvas(n * 2 + 1, n * 2 + 1); const q = cv.getContext('2d')!, img = new ImageData(n * 2 + 1, n * 2 + 1), px = new Uint32Array(img.data.buffer), v = parseInt(col.slice(1), 16), rgb = (v & 255) << 16 | (v & 0xFF00) | v >> 16;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = 1 - Math.hypot(i, j) / n; if (d <= 0) continue; const e = Math.min(4, Math.floor(d * 4.2 + ((i + n & 1) * 2 + (j + n & 1) * 3 & 3) / 4 * 0.9)); if (e) px[(j + n) * (n * 2 + 1) + i + n] = ((e * 34) << 24 | rgb) >>> 0; }
    q.putImageData(img, 0, 0); glows.set(k, cv);
  }
  const old = c.globalAlpha; c.globalAlpha = old * a; c.drawImage(cv, Math.round(x / G) * G - n * G, Math.round(y / G) * G - n * G, cv.width * G, cv.height * G); c.globalAlpha = old;
}
export const cell = (v: number) => Math.round(v / G) * G;
export const dab = (c: C, x: number, y: number, w = 1, h = 1): void => c.fillRect(cell(x), cell(y), w * G, h * G);   // x, y in pixels, w and h in cells
// A picture of letters as a small canvas: for what is drawn large or many times. Its colours are those of the palette at the moment it was made (key tells one hour from another).
const stamps = new Map<string, HTMLCanvasElement>();
export function stamp(c: C, name: string, rows: string[], pal: Record<string, string>, x: number, y: number, dir: number, px: number, key = ''): void {   // centred on x, y
  const id = `${name} ${key}`; let cv = stamps.get(id);
  if (!cv) { if (stamps.size > 160) stamps.clear(); cv = canvas(rows[0]!.length, rows.length); const q = cv.getContext('2d')!; rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const v = pal[r[i]!]; if (v) { q.fillStyle = v; q.fillRect(i, j, 1, 1); } } }); stamps.set(id, cv); }
  const w = cv.width * px, h = cv.height * px, X = Math.round(x - w / 2), Y = Math.round(y - h / 2); c.imageSmoothingEnabled = false;
  if (dir > 0) { c.drawImage(cv, X, Y, w, h); return; } c.save(); c.translate(X + w, 0); c.scale(-1, 1); c.drawImage(cv, 0, Y, w, h); c.restore();
}
