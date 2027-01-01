// The bed holds everyone up: no picture of a swimmer lies in it. How low a creature may be comes from its own picture (how far it reaches down at its nose,
// its middle and its tail) and from the highest bed under each of them. One that meets a slope swims up along it.
import { G, SPR, WW, clamp, floorY } from './core.ts';

export const LOW = 3, BANDS = 5;   // LOW: px of water between a picture and the bed (the painted edge of the bed is uneven by as much)
interface Keel { half: number; low: number[] }   // half: from the middle to the nose; low: how far it reaches down, from the middle outward, in px
const keels = new Map<string, Keel>(); let of: unknown;   // of: the pictures they were taken from
const same = (half: number, low: number): Keel => ({ half, low: Array.from({ length: BANDS }, () => low) });
const BODIES: Record<string, Keel> = { ray: { half: 60, low: [42, 38, 14, 10, 8] }, arms: same(13, 9), chain: same(8, 9), bell: same(13, 32), squid: same(82, 42) };   // those that no sprite carries
export function keelOf(c: any): Keel {
  const own = BODIES[c.S.body]; if (own) return own; if (of !== SPR) { of = SPR; keels.clear(); }
  const art = c.g?.art || c.art, id = `${art} ${c.S.px ?? G}`; let k = keels.get(id);
  if (!k) {
    const px = c.S.px ?? G, F = SPR[art] ?? Object.values(SPR)[0]!, w = F[0]![0]!.length, low = Array.from({ length: BANDS }, () => -999);
    for (const rows of F) rows.forEach((r, j) => { for (let i = 0; i < w; i++) if (r[i] !== '.') { const b = Math.min(BANDS - 1, Math.floor(Math.abs(i + 0.5 - w / 2) / (w / 2) * BANDS)); low[b] = Math.max(low[b]!, (j + 1 - rows.length / 2) * px); } });
    keels.set(id, k = { half: w * px / 2, low });
  }
  return k;
}
export function lowest(w: any, c: any, x = c.x, pitch = c.pitch || 0): number { // the lowest y its middle may have at x
  const { half, low } = keelOf(c); let y = Infinity;
  if (Math.abs(pitch) <= 0.05 || c.segs) pitch = 0;
  for (const s of [-1, 1]) {
    let near = floorY(w, x);
    for (let b = 0; b < BANDS; b++) { const d = (b + 1) / BANDS * half, far = floorY(w, x + s * d), lean = Math.max(s * d * pitch * c.dir, s * b / BANDS * half * pitch * c.dir); y = Math.min(y, Math.min(near, far) - low[b]! - lean); near = far; }
  }
  return y - LOW;
}
const CLEAR = 330;   // the bed is never higher than ten tiles, 240 px: above this there is nothing to work out
// One step of a swimmer over the bed. It goes on only as fast as it can climb, so it neither jumps nor cuts through a corner.
export function swim(w: any, c: any, dt: number, roof: number) {
  const nx = clamp(c.x + c.vx * dt, -100, WW + 100), ny = Math.max(roof, c.y + c.vy * dt), at = (x: number, y: number) => { c.x = x; c.y = Math.max(roof, y); c.sunk = true; };
  c.held = false;
  if (c.y < w.H - CLEAR && ny < w.H - CLEAR) return at(nx, ny);
  const next = lowest(w, c, nx), climb = Math.max(70, Math.abs(c.vx) * 1.4) * dt;
  if (ny <= next) return at(nx, ny);
  c.held = true; c.vy = Math.min(c.vy, 0);
  if (!c.sunk || c.y - climb <= next) return at(nx, next);   // sunk: it has found its place since it was put into the sea, or since the bed was made anew
  const here = lowest(w, c); at(c.x, Math.max(c.y - climb, Math.min(here, next)));   // a wall ahead: it waits at it while it rises
}
export function level(w: any, c: any, was: number) { // the nose follows the path, but not into the bed
  if (c.y < w.H - CLEAR) return;
  for (const p of [was, c.pitch / 2, 0]) { if (c.y <= lowest(w, c) + 0.5) return; c.pitch = p; }
}
export const standing = (w: any, c: any): number => { const h = keelOf(c).half * 0.55; return Math.min(floorY(w, c.x) - 8, floorY(w, c.x - h) - 3, floorY(w, c.x + h) - 3); };   // a walker stands on the higher of its feet
