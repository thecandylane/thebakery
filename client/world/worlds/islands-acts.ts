// Sky islands, what one sees of the work: a kite on its line, tea that steams, a swing, a fiddle; and who sits in what flies. All in cells of 2 px, from the feet up.
import { G, PAL, SPR, clamp, h2, snap, spr } from '../core.ts';
import { frameOf, seated } from '../folk.ts';
import type { Dress } from '../realm.ts';
import { dark, hourOf, spot, view } from './islands-draw.ts';
import { R } from './islands-paint.ts';
import { dab, glow } from './islands-view.ts';

type C = CanvasRenderingContext2D; type A = any;
export type Act = ((c: C, q: A, t: number) => void) & { pose?: string };
const Q = 2, act = (pose: string, f: (c: C, q: A, t: number) => void): Act => Object.assign(f, { pose });
const put = (c: C, q: A, dx: number, dy: number, w: number, h: number, col: string): void => { c.fillStyle = col; const x = q.x + (q.dir > 0 ? dx : -dx - w) * Q; c.fillRect(Math.round(x / Q) * Q, Math.round((q.y + 8 + dy * Q) / Q) * Q, w * Q, h * Q); };   // dx ahead of the one, dy up from the feet (negative)
const rope = (c: C, x0: number, y0: number, x1: number, y1: number, sag: number, col: string): void => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 5)); c.fillStyle = col; for (let i = 0; i <= n; i++) { const u = i / n; c.fillRect(Math.round((x0 + (x1 - x0) * u) / Q) * Q, Math.round((y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag) / Q) * Q, Q, Q); } };
const puff = (c: C, q: A, dx: number, dy: number, t: number, n: number, col: string): void => { for (let i = 0; i < n; i++) { const u = (t * 0.45 + i / n) % 1; c.globalAlpha = 0.75 * (1 - u); put(c, q, dx + Math.sin(u * 7 + i) * 1.6 + u * 3, dy - u * 13, u > 0.4 ? 2 : 1, u > 0.4 ? 2 : 1, col); } c.globalAlpha = 1; };
const WOOD = '#7C4A3E', LINE = '#F2E6D8', IRON = '#9AA6B4', INK = '#3B2040';

export const acts: Record<string, Act> = {
  bake: act('cook', (c, q, t) => { put(c, q, 4, -7, 6, 1, WOOD); put(c, q, 8, -9, 3, 2, '#E0A050'); put(c, q, 8, -9, 2, 1, '#F2C87A'); puff(c, q, 9, -10, t, 3, LINE); }),
  reap: act('work', (c, q, t) => { const s = Math.floor(q.ph * 4) % 4 > 1; put(c, q, s ? 6 : 4, s ? -4 : -9, 3, 1, IRON); put(c, q, s ? 8 : 6, s ? -3 : -8, 1, 2, IRON); for (let i = 0; i < 4; i++) { const u = (t * 1.6 + i / 4) % 1; if (s) put(c, q, 5 + i + u * 4, -5 - Math.sin(u * 3) * 5, 1, 2, '#F2D878'); } }),
  draw: act('cook', (c, q, t) => { const u = Math.abs(Math.sin(t * 0.6)); put(c, q, 6, -15, 1, Math.round(8 + u * 4), LINE); put(c, q, 5, Math.round(-7 + u * 4), 3, 3, '#7A8CA0'); put(c, q, 5, Math.round(-7 + u * 4), 3, 1, '#C9D8E8'); }),
  hang: act('sell', (c, q, t) => { const w = Math.sin(t * 3) > 0 ? 1 : 0; put(c, q, 4, -13, 4, 5, '#F2E6D8'); put(c, q, 7 + w, -9, 1, 2, '#F2E6D8'); put(c, q, 5, -11, 1, 3, '#D8C8D0'); }),
  fetch: act('sell', (c, q) => { put(c, q, 4, -10, 4, 4, '#EC8A78'); put(c, q, -5, -3, 5, 3, '#B5763E'); put(c, q, -5, -4, 5, 1, '#F2E6D8'); }),
  milk: act('sit', (c, q, t) => { put(c, q, 5, -3, 4, 3, '#7A8CA0'); put(c, q, 5, -3, 4, 1, '#F7F2EA'); if (Math.sin(t * 9) > 0) put(c, q, 6, -7, 1, 4, '#FFFFFF'); else put(c, q, 7, -7, 1, 4, '#FFFFFF'); }),
  smoke: act('sell', (c, q, t) => { put(c, q, 4, -9, 3, 3, IRON); put(c, q, 7, -9, 1, 1, INK); puff(c, q, 8, -9, t, 6, '#E8E0EC'); }),
  water: act('sell', (c, q, t) => { put(c, q, 4, -9, 4, 3, '#4E9A9C'); put(c, q, 8, -10, 2, 1, '#4E9A9C'); for (let i = 0; i < 5; i++) { const u = (t * 1.5 + i / 5) % 1; put(c, q, 10 + u * 3 + (i & 1), -9 + u * 9, 1, 1, '#A8E0F0'); } }),
  hoe: act('sweep', (c, q) => { const s = Math.floor(q.ph * 4) % 2; put(c, q, 7 + s, -1, 2, 1, IRON); if (s) put(c, q, 9, -3, 1, 1, WOOD); }),
  pick: act('wave', (c, q, t) => { const u = (t * 0.7 + q.seed % 7 / 7) % 1; put(c, q, 4, -14 + (u > 0.5 ? (u - 0.5) * 22 : 0), 2, 2, '#D8404C'); put(c, q, 4, -3, 4, 3, '#B5763E'); put(c, q, 4, -4, 4, 1, '#D8404C'); }),
  press: act('cook', (c, q, t) => { const u = Math.sin(t * 1.4); put(c, q, 4, -10 + Math.round(u), 6, 1, WOOD); put(c, q, 6, -3 - (t * 4 % 3 | 0), 1, 1, '#F0B050'); }),
  load: act('sell', (c, q, t) => { const u = Math.abs(Math.sin(t * 1.3)); put(c, q, 4, Math.round(-5 - u * 5), 5, 4, '#C98A4A'); put(c, q, 4, Math.round(-4 - u * 5), 5, 1, '#8A5530'); }),
  pull: act('drum', (c, q, t) => { const s = Math.floor(t * 3) % 3; for (let j = 0; j < 14; j++) put(c, q, 4, -20 + j, 1, 1, (j + s) % 3 ? LINE : WOOD); }),
  paint: act('sell', (c, q, t) => { put(c, q, 4, -8, 3, 1, WOOD); put(c, q, 7, -8 - (Math.sin(t * 2.6) > 0 ? 1 : 0), 1, 1, ['#EC6A48', '#FFC04F', '#4E9A9C'][Math.floor(t / 5) % 3]!); put(c, q, -3, -6, 3, 2, '#D9A070'); put(c, q, -3, -6, 1, 1, '#BF3A42'); put(c, q, -1, -6, 1, 1, '#FFC04F'); }),
  tea: act('sit', (c, q, t) => { const up = Math.sin(t * 0.8) > 0.6 ? 2 : 0; put(c, q, 4, -7 - up, 2, 2, '#F2E6D8'); put(c, q, 6, -7 - up, 1, 1, '#F2E6D8'); puff(c, q, 4, -9 - up, t, 3, '#F2E6D8'); }),
  kite: act('wave', (c, q, t) => {
    const k = q.seed % 5, wind = 1 + 0.25 * Math.sin(t * 0.3 + k), x = q.x + (70 + k * 16 + Math.sin(t * 0.7 + k) * 24) * wind, y = q.y - 150 - k * 22 + Math.sin(t * 1.1 + k * 2) * 16, rows = SPR.kite?.[Math.floor(t * 3) % (SPR.kite?.length ?? 1)];
    rope(c, q.x + q.dir * 8, q.y - 18, x, y + 8, 22, 'rgba(242,230,216,.75)'); if (rows) spr(c, rows, PAL.kite ?? {}, x, y, 1, 3);
    for (let i = 1; i < 7; i++) { c.fillStyle = i % 2 ? '#EC6A48' : '#FFE28C'; c.fillRect(snap(x - 10 - i * 6), snap(y + 14 + i * 4 + Math.sin(t * 5 - i) * 4), 3, 3); }
  }),
  swing: act('sit', (c, q) => { const x = q.swing ?? q.x, top = q.y - 62; for (const s of [-5, 6]) rope(c, q.x + s, q.y + 2, x + s, top, 0, '#E8C890'); c.fillStyle = WOOD; c.fillRect(snap(q.x - 8), snap(q.y + 4), 18, 3); }),
  feed: act('sell', (c, q, t) => { for (let i = 0; i < 4; i++) { const u = (t * 1.1 + i / 4) % 1; put(c, q, 5 + u * 9, -9 - Math.sin(u * 3) * 3 + u * 9, 1, 1, '#F2C87A'); } }),
  fiddle: act('stand', (c, q, t) => { const b = Math.round(Math.sin(t * 7) * 2); put(c, q, 3 + b, -13, 1, 1, LINE); put(c, q, 4 + b, -12, 1, 1, LINE); put(c, q, 5 + b, -10, 1, 1, LINE); put(c, q, 6 + b, -9, 1, 1, '#E0A57C'); }),
  hammer: act('work', (c, q) => { if (Math.floor(q.ph * 4) % 4 === 2) { put(c, q, 7, -4, 1, 1, '#FFF3C0'); put(c, q, 9, -6, 1, 1, '#FFC95E'); put(c, q, 8, -7, 1, 1, '#FFC95E'); } put(c, q, 5, -1, 5, 1, '#C98A4A'); }),
  light: act('wave', (c, q, t) => { for (let j = 0; j < 9; j++) put(c, q, 5 + (j >> 2), -13 - j, 1, 1, WOOD); const f = Math.sin(t * 11) > 0 ? 1 : 0; put(c, q, 7, -24 - f, 2, 2 + f, '#FFC95E'); put(c, q, 7, -23, 1, 1, '#FFF3C0'); glow(c, q.x + q.dir * 16, q.y - 38, 34, '#FFC95E', 0.7); }),
  watch: act('stand', () => { /* he leans on his staff */ }),
};

// ---- who sits in what flies: one who steers, always there, and whoever got on
const SKIN = ['#F3C9A5', '#9A5F3E', '#C68458', '#6E4230'], CREW: Dress[] = [{ coat: '#EC6A48', head: 'cap', skin: SKIN[0]! }, { coat: '#4E7F8C', head: 'scarf', skin: SKIN[1]! }, { coat: '#DDBB5C', head: 'hat', skin: SKIN[2]! }, { coat: '#8E6FC2', head: 'helmet', skin: SKIN[3]! }, { coat: '#C9548A', skin: SKIN[0]!, size: 0.7 }];
const sits = (c: C, d: Dress, x: number, y: number, dir: number, ph: number, wave: boolean): void => { const { rows, pal } = frameOf(d, wave ? 'wave' : 'sit', ph); spr(c, rows, pal, x, y - rows.length, dir, Q); };   // y: under the feet
// art, the size of its cell, the seats from the middle and up from the foot (in px), the ones who are always there
export function craft(art: string, px: number, seats: [number, number][], own: number[], more?: (c: C, q: A, t: number, w: A, over: boolean) => void) {
  return (c: C, q: A, t: number, w: A): void => {
    const F = SPR[art]; if (!F) return; const rows = F[Math.floor(q.ph * (Math.hypot(q.vx, q.vy) > 2 ? 5 : 1.5)) % F.length]!, y = q.y - rows.length * px / 2, wave = Math.sin(t * 0.21 + q.seed) > 0.9; more?.(c, q, t, w, false);
    seats.forEach(([dx, up], i) => { const x = q.x + q.dir * dx, d = own[i] === undefined ? null : CREW[own[i]!]!, o = q.crew?.[i - own.length]; if (d) sits(c, d, x, q.y - up + 8, q.dir, t + i, wave); else if (o) seated(c, o, x, q.y - up, q.dir, w); });
    spr(c, rows, PAL[art] ?? {}, q.x, y, q.dir, px); more?.(c, q, t, w, true);
  };
}
export const oxcart = (c: C, q: A, t: number, w: A): void => {   // the ox goes ahead; sacks and sheaves on the cart, more of them on the way to the mill
  const ox = SPR[Math.abs(q.vx) > 2 ? 'ox' : Math.sin(t * 0.3) > 0 ? 'ox.eat' : 'ox.still'] ?? SPR.ox!, o = ox[Math.floor(q.ph * 3) % ox.length]!, F = SPR.cart!, r = F[Math.floor(q.ph * 4) % F.length]!, d = q.dir;
  sits(c, CREW[2]!, q.x + d * 12, q.y - 14, d, t, false); if (q.crew?.[0]) seated(c, q.crew[0], q.x - d * 2, q.y - 20, d, w);
  const n = d < 0 ? 5 : 2; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#E8C860' : '#D8CFE0'; c.fillRect(snap(q.x - d * (8 + i * 5) - 4), snap(q.y - 28 - (i % 2) * 6), 9, 12); }
  spr(c, r, PAL.cart!, q.x, q.y - r.length, d, 2); spr(c, o, PAL.ox!, q.x + d * 58, q.y - o.length, d, 2); c.fillStyle = WOOD; c.fillRect(snap(Math.min(q.x + d * 24, q.x + d * 40)), snap(q.y - 16), 17, 3);
};
// The basket at the harbour hangs from the arm of the hoist.
export const hung = (c: C, q: A, _t: number, w: A, over: boolean): void => { if (over) return; const [x, y] = spot(w, 'hoist'); rope(c, x - 14 * G, y - 17 * G, q.x, q.y - 22, 0, view.pal[R.ink[1]!] ?? INK); };
export const burner = (c: C, q: A, t: number, _w: A, over: boolean): void => { if (!over || Math.sin(t * 0.7 + q.seed) < 0.5) return; glow(c, q.x, q.y - 24, 26, '#FFC95E', 0.8); };

// ---- the people as this world draws them: the common figure (folk.ts), a head taller, as doors and cows ask. A row of the legs and two of the coat are there twice.
const tall = new WeakMap<string[], string[]>();
export function figure(q: A, does: string, up: boolean, load: boolean): { rows: string[]; pal: Record<string, string>; px: number; hand: [number, number] } {
  const d: Dress = q.dress, { rows, pal } = frameOf(d, does, q.ph, up, load); if ((d.size ?? 1) <= 1 || does === 'sleep') return { rows, pal, px: Q, hand: [15, rows.length - 6] };
  let r = tall.get(rows); if (!r) { const n = rows.length, low = d.chair || does === 'sit' || does === 'fish'; r = rows.flatMap((s, i) => (i === n - 4 && !low ? [s, s] : i === n - (low ? 5 : 8) ? [s, s, s] : [s])); tall.set(rows, r); }
  return { rows: r, pal, px: Q, hand: [15.5, r.length - 10] };
}
// The light some of them carry or are: under them, in pixels of the world.
export function shine(c: C, q: A, t: number, w: A): void {
  const n = dark(hourOf(w)); if (q.sp === 'firefly') { if (q.lit > 0.2) glow(c, q.x, q.y, 18, '#FFE28C', q.lit * 0.7); return; }
  if (q.mode === 'puff') { const u = (t * 1.3) % 1; glow(c, q.x + q.dir * (30 + u * 12), q.y - 8 - u * 6, 16 + u * 14, '#FFB04F', 1 - u * 0.6); }   // the small dragon breathes on a lamp
  if (n < 0.1) return; if (q.sp === 'jelly') glow(c, q.x, q.y - 4, 42, '#F29AAE', 0.4 * n); else if (q.glow) glow(c, q.x + q.dir * 10, q.y - 14, q.glow, '#FFC95E', 0.6 * n); else if (q.S.body === 'ride' && q.S.glow) glow(c, q.x, q.y - 20, q.S.glow, '#FFC95E', 0.6 * n);
}

// Who takes a rope from one island to the next sits in a basket: the rope, the wheel, the basket round their legs. Drawn in front, in screen pixels.
export function baskets(c: C, w: A): void {
  for (const q of w.list) {
    if ((q.as ?? q.mode) === 'fish') { const x = q.x - w.cam + q.dir * 18, sway = Math.sin(w.t * 0.8 + q.seed) * 3; if (x > -40 && x < w.W + 40) { rope(c, x, q.y - 22, x + sway, q.y + 150, 0, '#F1E9E4'); dab(c, x + sway - 1, q.y + 150, 1, 2); } }   // the line of who fishes in the cloud
    const l = q.via?.l; if (!l || l.how !== 'lift') continue; const x = q.x - w.cam, y = q.y + 8; if (x < -40 || x > w.W + 40) continue;
    const rows = SPR.basket![0]!, r2 = rows.length * Q; c.fillStyle = view.pal[R.ink[0]!] ?? INK; for (const s of [-8, 8]) for (let j = 0; j < 12; j++) c.fillRect(snap(x + s * (1 - j / 14)), snap(y - 14 - j * 3), 2, 3); dab(c, x - 4, y - 52, 3, 1);
    spr(c, rows, PAL.basket!, x, y - r2 / 2 + 6, q.dir, Q);
  }
}
// The rope they hang on, for the ways that are not painted: from post to post. up: how high over the ground; sag: its slack.
export const ropes = (c: C, w: A, from: [number, number], to: [number, number], up = 46, sag = 10): void => {
  if (Math.max(from[0], to[0]) < w.cam - 9 || Math.min(from[0], to[0]) > w.cam + w.W + 9) return; const ink = view.pal[R.ink[1]!] ?? INK; rope(c, from[0] - w.cam, from[1] - up, to[0] - w.cam, to[1] - up, sag, ink);
  for (const [x, y] of [from, to]) { dab(c, x - w.cam, y - up, 1, Math.ceil(up / G)); dab(c, x - w.cam - G, y - up, 3, 1); }
};
export { clamp, h2, hourOf, spot };
