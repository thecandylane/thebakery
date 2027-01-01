// Glow forest, what one sees of the work of the small folk, how they are drawn, and what carries them. All in cells of 2 px, from the feet up.
import { PAL, SPR, snap, spr } from '../core.ts';
import { frameOf, seated } from '../folk.ts';
import type { Dress } from '../realm.ts';
import { acts as common, type Act } from './islands-acts.ts';
import { dark, hourOf } from './forest-draw.ts';
import { FERRYMAN, folk } from './forest-folk.ts';
import { glow } from './islands-view.ts';

type C = CanvasRenderingContext2D; type A = any;
const Q = 2, act = (pose: string, f: (c: C, q: A, t: number) => void): Act => Object.assign(f, { pose });
const put = (c: C, q: A, dx: number, dy: number, w: number, h: number, col: string): void => { c.fillStyle = col; const x = q.x + (q.dir > 0 ? dx : -dx - w) * Q; c.fillRect(Math.round(x / Q) * Q, Math.round((q.y + 8 + dy * Q) / Q) * Q, w * Q, h * Q); };
const rope = (c: C, x0: number, y0: number, x1: number, y1: number, col: string): void => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 5)); c.fillStyle = col; for (let i = 0; i <= n; i++) c.fillRect(snap(x0 + (x1 - x0) * i / n), snap(y0 + (y1 - y0) * i / n), Q, Q); };
export const acts: Record<string, Act> = { ...Object.fromEntries(['bake', 'load', 'hammer', 'tea', 'fiddle', 'light', 'hang', 'watch'].map((k) => [k, common[k]!])),
  gather: act('hoe', (c, q, t) => { const u = (t * 0.6 + q.seed % 7 / 7) % 1; put(c, q, 7, -2, 1, 2, '#7CE8BE'); put(c, q, 6, -3, 3, 1, '#F27FBC'); put(c, q, 10, -2, 1, 2, '#35B79A'); put(c, q, 9, -3, 3, 1, '#C6FBDD'); if (u > 0.5) { const v = (u - 0.5) * 2; put(c, q, Math.round(7 - v * 6), Math.round(-3 - Math.sin(v * 3) * 6), 2, 1, '#F27FBC'); } }),
  pipe: act('stand', (c, q, t) => { put(c, q, 5, Math.sin(t * 6) > 0 ? -8 : -7, 1, 1, '#F3C9A5'); }),
  sew: act('sit', (c, q, t) => { const s = Math.sin(t * 5); put(c, q, 4, -6, 5, 4, '#C845A0'); put(c, q, 5, -5, 3, 1, '#FFC4DC'); put(c, q, 6, Math.round(-8 - s * 2), 1, 1, '#FFFBE0'); put(c, q, 5, Math.round(-7 - s), 1, 1, '#F2E6D8'); }),
  mine: act('work', (c, q) => { const f = Math.floor(q.ph * 4) % 4; if (f === 2) { put(c, q, 8, -5, 1, 1, '#FFFFFF'); put(c, q, 10, -7, 1, 1, '#C6FBDD'); put(c, q, 7, -8, 1, 1, '#FFC4DC'); glow(c, q.x + q.dir * 16, q.y - 2, 22, '#C6FBDD', 0.9); } if (f === 3) { put(c, q, 10, -4, 1, 1, '#F27FBC'); put(c, q, 6, -2, 1, 1, '#7CE8BE'); } put(c, q, 8, -3, 3, 3, '#35B79A'); put(c, q, 9, -5, 1, 2, '#7CE8BE'); }),
  brew: act('stir', (c, q, t) => { put(c, q, 4, -1, 7, 1, '#6E3420'); const f = Math.sin(t * 12) > 0 ? 1 : 0; put(c, q, 5, -2 - f, 2, 2, '#FFB24A'); put(c, q, 8, -2 - (1 - f), 2, 2, '#C96A2C'); put(c, q, 4, -7, 7, 5, '#1B1A26'); put(c, q, 3, -7, 9, 1, '#4F3B4E'); put(c, q, 5, -7, 5, 1, '#7CE8BE'); for (let i = 0; i < 5; i++) { const u = (t * 0.4 + i / 5) % 1; c.globalAlpha = 0.9 * (1 - u); put(c, q, Math.round(6 + Math.sin(u * 6 + i * 2) * 3), Math.round(-9 - u * 16), 1 + (i & 1), 1 + (i & 1), i % 2 ? '#C6FBDD' : '#7CE8BE'); } c.globalAlpha = 1; glow(c, q.x + q.dir * 14, q.y - 8, 40, '#7CE8BE', 0.7 + 0.1 * Math.sin(t * 4)); }),
  wash: act('stir', (c, q, t) => { const s = Math.round(Math.sin(t * 5) * 2); put(c, q, 5 + s, -4, 5, 2, '#F2E6D8'); put(c, q, 6 + s, -3, 3, 2, '#8FB8C8'); for (let i = 0; i < 4; i++) { const u = (t * 0.9 + i / 4) % 1; c.globalAlpha = 1 - u; put(c, q, Math.round(6 + i * 2 + s), Math.round(-3 - u * 5), 1, 1, '#E6FFF2'); } c.globalAlpha = 1; }),
  swing: act('sit', (c, q) => { const x = q.swing ?? q.x, top = q.top ?? q.y - 120; for (const s of [-6, 6]) rope(c, q.x + s, q.y + 2, x + s, top, '#8FB0A0'); c.fillStyle = '#8A5530'; c.fillRect(snap(q.x - 9), snap(q.y + 4), 20, 3); }),
};

// ---- how they look. The common figure in its small size with a hat of its own; children lose a row of leg and coat; who hides from the wanderer crouches under the hat, so that one sees a mushroom; who follows goes on tiptoe.
const cut = new WeakMap<string[], Record<string, string[]>>();
const short = (rows: string[], key: string, drop: number[]): string[] => { let m = cut.get(rows); if (!m) cut.set(rows, m = {}); return m[key] ??= rows.filter((_, i) => !drop.includes(rows.length - 1 - i)); };   // drop: rows counted from the feet
// The wanderer: a grown person in a long cloak, beside whom the small folk reach to the knee. The upper half, and under it the legs of a step, a stand, a seat.
const TALL = ['........kkkk..........', '......kkHHHhkk........', '.....kHHhhhhhhk.......', '....kHhhhhhhhhhk......', '....kHhhhkkkkkhk......', '...kHhhhkssssskk......', '...kHhhhksssessk......', '...kHhhhksssssSk......', '....khhhkssSSsk.......', '....kuuuukSSkk........', '...kuUuuuuuuk.........', '..kccuUUuuuukk........', '.klcccccuuccCCk.......', '.klccccccccccCCk......', '.klcccgccccccCCCkkkk..', 'klccccgcccccccCCCCskk.', 'klcccccgccccccCCkkssk.', 'klccccccgccccccCk.kYk.', 'klcccccccgcccccCk.YyY.', 'klccccccgggggccCk.YyY.', 'klcccccgGGGgcccCk.YyY.', 'klcccccgGgGgcccCk.kYk.', 'klccccccgggcccCCk.....', '.klccccccccccCCCk.....', '.klcccccccccccCCk.....', '.kkCCcCCCcCCCkCkk.....'];
const LEGS: Record<string, string[]> = {
  stand: ['...kppkkkppk..........', '...kppk.kppk..........', '...kppk.kppk..........', '...kppk.kppk..........', '...kook.kook..........', '...koook.koook........', '...kkkkk.kkkkk........'],
  wide: ['...kppkkkppk..........', '..kppk...kppk.........', '..kppk....kppk........', '.kppk.....kppk........', '.kook......kook.......', 'koook......koook......', 'kkkk.......kkkkk......'],
  fore: ['....kppkppk...........', '....kppkpppk..........', '....kppk.kppk.........', '....kppk.kook.........', '....kook..kk..........', '....koook.............', '....kkkkk.............'],
  rear: ['....kppkppk...........', '...kppk.kppk..........', '..kook..kppk..........', '...kk...kppk..........', '........kook..........', '........koook.........', '........kkkkk.........'],
  sit: ['..kkkppppppppk........', '...kkkkkkkkppk........', '..........kook........', '..........koook.......', '..........kkkkk.......'],
}, STRIDE = ['wide', 'fore', 'wide', 'rear'].map((k) => [...TALL, ...LEGS[k]!]), STANDS = [...TALL, ...LEGS.stand!], SITS = [...TALL, ...LEGS.sit!];
const CLOAK = { k: '#0B1418', H: '#7FA08C', h: '#3F5A4E', s: '#B87650', S: '#8A5638', e: '#1B1220', u: '#C96A2C', U: '#E8A24A', c: '#4E6A5C', C: '#34493F', l: '#8FB0A0', g: '#8A5530', G: '#C98F4A', p: '#4A3A30', o: '#6E4A32', Y: '#6E3420', y: '#FFE29A' };
export function figure(q: A, does: string, up: boolean, load: boolean): { rows: string[]; pal: Record<string, string>; px: number; hand: [number, number] } {
  const d: Dress = q.dress; if (q.sp === 'wanderer') return { rows: does === 'sit' ? SITS : does === 'walk' || does === 'run' ? STRIDE[Math.floor(q.ph * (does === 'run' ? 7 : 4)) % 4]! : STANDS, pal: CLOAK, px: Q, hand: [19, 15] };
  const hides = q.mode === 'hide', look = hides ? 'sit' : q.mode === 'follow' ? 'walk' : does, { rows, pal } = frameOf(d, look, q.ph, up && !hides, load), low = does === 'sleep' || d.chair;
  if (hides) { const r = short(rows, 'hide', [1, 2, 3, 4]); return { rows: r, pal, px: Q, hand: [14, r.length - 4] }; }
  if ((d.size ?? 1) < 0.7 && !low) { const r = short(rows, `child${look}`, [1, 4]); return { rows: r, pal, px: Q, hand: [14, r.length - 5] }; }
  return { rows, pal, px: Q, hand: [15, rows.length - 6] };
}

// ---- who sits in what goes
const crew: Dress[] = [folk.seller!, folk.miner!, folk.child!, folk.gatherer!, folk.porter!].map((t) => ({ ...t.dress[0]!, hold: undefined }));   // the carter, the one on the snail, the child under the seed, the one who fishes, the one on the moth
const sits = (c: C, d: Dress, x: number, y: number, dir: number, t: number, pose = 'sit'): void => { const { rows, pal } = frameOf(d, pose, t); spr(c, rows, pal, x, y - rows.length, dir, Q); };
const beast = (c: C, art: string, x: number, foot: number, dir: number, ph: number, px = Q): void => { const F = SPR[art]; if (!F) return; const r = F[Math.floor(ph) % F.length]!; spr(c, r, PAL[art] ?? {}, x, foot - r.length * px / 2, dir, px); };
export const bodies: Record<string, (c: C, q: A, t: number, w: A) => void> = {
  cart: (c, q, t, w) => {   // a beetle in harness, a cart with what the market sells
    const d = q.dir, go = Math.abs(q.vx) > 2; c.fillStyle = '#4F3B4E'; c.fillRect(snap(Math.min(q.x + d * 16, q.x + d * 34)), snap(q.y - 10), 18, 2); sits(c, crew[0]!, q.x + d * 12, q.y - 12, d, t); if (q.crew?.[0]) seated(c, q.crew[0], q.x - d * 6, q.y - 20, d, w);
    for (let i = 0; i < 4; i++) { const x = q.x - d * (4 + i * 6); c.fillStyle = ['#F27FBC', '#7CE8BE', '#C98F4A', '#C845A0'][(i + q.seed) % 4]!; c.fillRect(snap(x - 4), snap(q.y - 24 - (i & 1) * 4), 8, 4); c.fillStyle = '#F2E6D8'; c.fillRect(snap(x - 1), snap(q.y - 20 - (i & 1) * 4), 3, 4); }
    beast(c, 'beetlecart', q.x, q.y, d, go ? q.ph * 4 : 0); beast(c, 'beetle', q.x + d * 52, q.y, d, go ? q.ph * 6 : 0); glow(c, q.x + d * 26, q.y - 20, 24, '#FFB24A', 0.6); c.fillStyle = '#FFE29A'; c.fillRect(snap(q.x + d * 26 - 2), snap(q.y - 24), 4, 5);
  },
  ferry: (c, q, t, w) => { const d = q.dir; sits(c, FERRYMAN, q.x - d * 26, q.y - 6, d, t, 'stand'); c.fillStyle = '#8A5A2B'; const s = Math.sin(t * 1.6) * 6; for (let i = 0; i < 16; i++) c.fillRect(snap(q.x - d * 34 - s * (i / 16) * d), snap(q.y - 40 + i * 3), 2, 3); [0, 1].forEach((i) => { const o = q.crew?.[i]; if (o) seated(c, o, q.x + d * (2 + i * 20), q.y - 14, d, w); }); beast(c, 'leafboat', q.x, q.y + Math.round(Math.sin(t * 1.3)) * 1, d, 0, 3); ripple(c, q, t, 42); },
  punt: (c, q, t) => { sits(c, crew[3]!, q.x + 2, q.y - 4, q.dir, t, Math.sin(t * 0.17 + q.seed) > 0.4 ? 'fish' : 'sit'); beast(c, 'leafboat', q.x, q.y, q.dir, 0, 2); ripple(c, q, t, 28); },
  wagon: (c, q, t, w) => {   // a great snail with a howdah of bark, two windows and a flag
    const d = q.dir; beast(c, 'snail', q.x, q.y, d, Math.abs(q.vx) > 1 ? q.ph * 1.5 : 0, 4); const x = q.x - d * 4, y = q.y - 34; c.fillStyle = '#4F3B4E'; c.fillRect(snap(x - 20), snap(y - 4), 40, 5); sits(c, crew[1]!, x + d * 13, y + 4, d, t); if (q.crew?.[0]) seated(c, q.crew[0], x - d * 8, y - 6, d, w);
    c.fillStyle = '#6E3420'; for (const s of [-19, 17]) c.fillRect(snap(x + s), snap(y - 34), 2, 32); for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#F27FBC' : '#FFC4DC'; c.fillRect(snap(x - 22 + i * 4.6), snap(y - 38), 5, i % 2 ? 7 : 6); } c.fillStyle = '#FFE29A'; c.fillRect(snap(x + d * 20 - 2), snap(y - 28), 4, 5); glow(c, x + d * 20, y - 26, 30, '#FFB24A', 0.7);
  },
  acorn: (c, q, t, w) => { const top = w.H * 0.125; c.fillStyle = '#5E8A78'; for (let y = top; y < q.y - 30; y += 4) c.fillRect(snap(q.x), snap(y), 2, 3); if (q.crew?.[0]) seated(c, q.crew[0], q.x, q.y - 18, q.dir, w); beast(c, 'acorn', q.x, q.y, 1, 0); },
  rider: (c, q, t) => { const F = SPR.greatmoth!; sits(c, crew[4]!, q.x - q.dir * 2, q.y - 10, q.dir, t, Math.sin(t * 0.3 + q.seed) > 0.8 ? 'wave' : 'sit'); spr(c, F[[0, 1, 2, 1][Math.floor(q.ph * 9 + q.seed) % 4]!]!, PAL.greatmoth!, q.x, q.y - 12, q.dir, Q); c.fillStyle = '#C6FBDD'; for (let i = 0; i < 5; i++) { const u = (t * 0.8 + i / 5) % 1; c.globalAlpha = 0.8 * (1 - u); c.fillRect(snap(q.x - q.dir * (14 + u * 44)), snap(q.y - 6 + Math.sin(i * 3 + t) * 5 + u * 16), Q, Q); } c.globalAlpha = 1; },
  sail: (c, q, t) => { const s = Math.sin(t * 0.9 + q.seed) * 4; beast(c, 'seed', q.x + s, q.y - 26, 1, q.ph * 2, 4); rope(c, q.x + s, q.y - 26, q.x, q.y - 10, '#C6FBDD'); sits(c, crew[2]!, q.x, q.y + 6, q.dir, t, 'climb'); },
};
const ripple = (c: C, q: A, t: number, n: number): void => { c.fillStyle = '#7CE8BE'; for (let i = 0; i < 4; i++) { const u = (t * 0.6 + i / 4) % 1; c.globalAlpha = 0.5 * (1 - u); c.fillRect(snap(q.x - q.dir * (n * 0.7 + u * 22) - 5), snap(q.y + 2 + (i & 1) * 3), 10, 2); } c.globalAlpha = 1; };

// The light some of them carry or are.
export function shine(c: C, q: A, _t: number, w: A): void {
  const n = 0.35 + 0.65 * dark(hourOf(w)); if (q.sp === 'firefly') { if (q.lit > 0.2) glow(c, q.x, q.y, 20, '#D8FF8A', q.lit * 0.75 * n); return; } if (q.sp === 'wisp') { glow(c, q.x, q.y, 54, '#7CE8BE', 0.8 * n); return; } if (q.sp === 'luna') { glow(c, q.x, q.y, 24, '#C6FBDD', 0.5 * n); return; }
  if (q.sp === 'wanderer') { glow(c, q.x + q.dir * 16, q.y - 20, 110, '#FFB24A', 0.75 * n); return; } if (q.glow) glow(c, q.x + q.dir * 10, q.y - 8, q.glow, '#FFB24A', 0.75 * n); else if (q.S.body === 'ride' && q.S.glow) glow(c, q.x, q.y - 12, q.S.glow, '#C6FBDD', 0.45 * n);
}
