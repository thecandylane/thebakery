// Frozen north: a polar night, cut open at the ice. The aurora is the one light: the snow, the ice and the water take theirs from it. Half of the world lives above the ice, half below,
// and the holes are where they meet. The picture is in north-paint.ts, the animals in north-art.ts, -cast.ts and -life.ts, the people in -folk.ts, the big moments and the weather in -moments.ts.
import { FLEETS, PENNANTS } from './fleets.ts';
import { G, WW, clamp, h2 } from '../core.ts';
import { type Level, type Realm } from '../realm.ts';
import { KIN } from './north-art.ts';
import { CAST } from './north-cast.ts';
import { FOLK, PLACES, RIDEART, RIDES } from './north-folk.ts';
import { BRAINS, PERCHES, bedY, body, floeAt, hourOf, iceY, nw, people, roofY, schoolsGo, wet } from './north-life.ts';
import { MOMENTS, stage, weather } from './north-moments.ts';
import { ACTS, LOADS, PEOPLE, bather, person, skater, toys, toysOver } from './north-play.ts';
import { FLOES, HUT, SHIP, SHORE, bed, compose } from './north-paint.ts';

type C = CanvasRenderingContext2D;
// ---- the picture, painted small and laid on the screen: again when the view has moved by a cell, and else 15 times a second, for the aurora
let cv: OffscreenCanvas | null = null, cc: OffscreenCanvasRenderingContext2D | null = null, data: ImageData | null = null, key = '', at = -1;
function picture(c: C, w: any, t: number) {
  const n = Math.ceil(w.W / G) + 1, h = Math.ceil(w.H / G), cam = Math.floor(w.cam / G), beat = Math.floor(t * 15), k = `${n} ${h} ${cam} ${hourOf(w).toFixed(1)}`;
  if (k !== key || beat !== at) {
    if (!cv || cv.width !== n || cv.height !== h) { cv = new OffscreenCanvas(n, h); cc = cv.getContext('2d')!; data = cc.createImageData(n, h); }
    const s = compose(n, h, cam, beat / 15, Number(hourOf(w).toFixed(1)), nw(w).storm); new Uint32Array(data!.data.buffer).set(s.px); cc!.putImageData(data!, 0, 0); key = k; at = beat;
  }
  c.imageSmoothingEnabled = false; c.drawImage(cv!, 0, 0, n, h, cam * G - w.cam, 0, n * G, h * G);
}

const box = (c: C, col: string, x: number, y: number, a: number, b: number) => { c.fillStyle = col; c.fillRect(x, y, a, b); }, cellx = (x: number) => Math.round(x / G) * G;
function floe(c: C, w: any, k: number) {   // it bobs, and leans when a wave comes
  const f = floeAt(w, k), n = FLOES[k]!.w, d = FLOES[k]!.d; if (f.x + f.half < w.cam || f.x - f.half > w.cam + w.W) return;
  for (let i = -n; i <= n; i++) { const e = Math.min(i + n, n - i), x = cellx(f.x) + i * G, y = Math.round((f.y + i * G * f.lean) / G) * G, deep = Math.round(Math.min(d, 1 + e * 0.8) - h2(i, k, 5) * 2), top = Math.min(3, 1 + (e >> 1)) + (h2(i >> 2, k, 6) > 0.6 && e > 3 ? 1 : 0);
    box(c, '#1F6C70', x, y, G, deep * G); box(c, '#2F9088', x, y, G, Math.max(1, deep - 2) * G); box(c, h2(i >> 1, k, 7) > 0.5 ? '#5CC4A4' : '#2F9088', x, y, G, G * 2); box(c, '#8496CC', x, y - top * G + G, G, top * G); box(c, '#DCE2F0', x, y - top * G + G, G, G); }
}
const KELP = Array.from({ length: 46 }, (_, i) => ({ x: Math.round(150 + h2(i, 1, 51) * 1100), n: 9 + Math.floor(h2(i, 2, 51) * 17), s: h2(i, 3, 51) * 9 }));
function kelp(c: C, w: any, t: number) { const h = Math.ceil(w.H / G); for (const q of KELP) { const x = q.x * G; if (x < w.cam - 30 || x > w.cam + w.W + 30) continue; const y = bed(h, q.x); if (y > h + 4) continue; for (let j = 0; j < q.n; j++) { const a = Math.round(Math.sin(t * 0.7 + q.s + j * 0.28) * j * 0.11); box(c, j % 5 < 2 ? '#1F6C70' : '#15414F', (q.x + a) * G, (y - j) * G, G, G); if (j % 4 === 1) box(c, '#1C6A60', (q.x + a + (j % 8 === 1 ? 1 : -2)) * G, (y - j) * G, G * 2, G); } } }
function snowman(c: C, w: any) {   // it grows while the children are at it, and the wind takes it down again
  const N = nw(w) as any, u: number = N.man ?? 0.3, x = PLACES.SNOWMAN, y = iceY(w) - 9; if (x < w.cam - 40 || x > w.cam + w.W + 40) return; const ball = (cy: number, r: number) => { if (r < 2) return; for (let j = -r; j <= r; j += 3) { const a = Math.round(Math.sqrt(r * r - j * j) / 3) * 3; box(c, '#F1F3FA', x - a, y + cy + j, a * 2, 3); box(c, '#AEBEE2', x + Math.round(a / 9) * 3, y + cy + j, a - Math.round(a / 9) * 3, 3); } };
  ball(-9, Math.round(Math.min(1, u * 3) * 4) * 3); if (u > 0.33) ball(-26, Math.round(Math.min(1, (u - 0.33) * 3) * 3) * 3); if (u > 0.66) { ball(-39, 6); if (u > 0.8) { box(c, '#FF7A4D', x, y - 40, 9, 3); box(c, '#0B0B1A', x - 3, y - 43, 3, 3); box(c, '#0B0B1A', x + 3, y - 43, 3, 3); } if (u > 0.92) { box(c, '#C8452F', x - 9, y - 33, 18, 3); box(c, '#C8452F', x + 3, y - 30, 3, 9); box(c, '#2B2F55', x - 9, y - 48, 18, 3); box(c, '#2B2F55', x - 6, y - 57, 12, 9); } }
}
function back(c: C, w: any, t: number) {
  picture(c, w, t); const N = nw(w), Y = iceY(w); c.save(); c.translate(-w.cam, 0);
  for (const q of N.tracks) if (q.x > w.cam && q.x < w.cam + w.W) box(c, w.t - q.t < 25 ? '#3E488B' : '#4D59A0', Math.round(q.x / 2) * 2, Math.round(q.y / 2) * 2 - 2, q.k > 1 ? 6 : 4, 2);
  for (const b of N.bits) { box(c, '#6B75A6', cellx(b.x) - 12, b.y - 8, 6 + b.left * 5, 6); box(c, '#DCE2F0', cellx(b.x) - 9, b.y - 11, 3 + b.left * 3, 3); }   // what the bear left, half under snow
  kelp(c, w, t); snowman(c, w); FLOES.forEach((_, k) => floe(c, w, k));
  if (Math.sin(t * 5) + Math.sin(t * 3.1) > -0.6) box(c, '#FFF1CC', (HUT + 8) * G, Y - 15 * G, 9, 3);   // the oven, seen through the window
  c.restore();
}
function mid(c: C, w: any, t: number) {   // the camp fire: two logs and five tongues of flame. The herd goes behind it, and people before it
  const x = PLACES.FIREAT - w.cam, y = iceY(w) - 15; if (x < -20 || x > w.W + 20) return; box(c, '#6A4040', x - 12, y, 27, G); box(c, '#8A5A4A', x - 9, y - G, 21, G);
  for (let k = -2; k <= 2; k++) { const n = Math.round(4.4 - Math.abs(k) * 1.2 + Math.sin(t * 7 + k * 2.1) * 1.1); for (let j = 0; j < n; j++) box(c, j < n * 0.4 ? '#FFE093' : j < n * 0.75 ? '#FFB144' : '#D5672B', x + k * G, y - (j + 2) * G, G, G); }
}
function front(c: C, w: any, t: number) {
  const N = nw(w); c.save(); c.translate(-w.cam, 0); for (const p of N.puffs) { if (p.x < w.cam - 9 || p.x > w.cam + w.W + 9) continue; const u = p.t / p.life, s = (p.fall ? 2 : 2 + Math.round(u * 1.4)) * (p.r > 1 ? p.r : 1); c.globalAlpha = p.fall ? 1 : (1 - u) * 0.75; box(c, p.col, Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, s, s); } c.globalAlpha = 1; toysOver(c, w, t); c.restore(); weather(c, w, t);
}

// ---- where a machine's vessel lies: afloat before the bird rock, or on blocks in the snow beside the icebreaker and at the edge of the woods, a little back, so that people pass before them. They are fixed slips, so that none lies on a floe, over a hole or on somebody: each takes the free one nearest to its own place, and keeps it
const SLIPS = [756, 840, 1384, 1770, 1862, 2024, 4212, 4475];
function slip(w: any, x: number): number {
  const S = nw(w).slips; let s = S.get(x); if (!s) { for (const [k, o] of S) if (o.at < w.t - 2) S.delete(k); const held = [...S.values()].map((o) => o.x), free = SLIPS.filter((q) => !held.includes(q)); s = { x: (free.length ? free : SLIPS).reduce((a, q) => (Math.abs(q - x) < Math.abs(a - x) ? q : a)), at: 0 }; S.set(x, s); } s.at = w.t; return s.x;
}
const LEVELS: Level[] = [{ id: 'ice', kind: 'ice', a: 0, b: WW, y: (v: any, x: number) => (wet(x) ? v.H + 150 : iceY(v) - 9) }, { id: 'deck', kind: 'deck', a: (SHIP + 30) * G, b: (SHIP + 57) * G, y: (v: any) => iceY(v) - 10 * G }, { id: 'bed', kind: 'bed', a: 390, b: (SHORE - 14) * G, y: (v: any, x: number) => bedY(v, x) + 2 }, ...PERCHES];
export const realm: Realm = {
  id: 'north', name: 'Frozen north', cast: { ...CAST, ...PEOPLE },
  art: { ...Object.fromEntries(Object.entries(KIN).flatMap(([k, v]) => [[k, Object.values(v.art)[0]!], ...Object.entries(v.art).map(([p, F]) => [`${k}.${p}`, F])])), ...Object.fromEntries(Object.entries(RIDEART).map(([k, v]) => [k, v.rows])), ...Object.fromEntries(Object.entries(LOADS).map(([k, v]) => [k, [v.rows]])) },
  pal: { ...Object.fromEntries(Object.entries(KIN).map(([k, v]) => [k, v.pal])), ...Object.fromEntries(Object.entries(RIDEART).map(([k, v]) => [k, v.pal])), ...Object.fromEntries(Object.entries(LOADS).map(([k, v]) => [k, v.pal])) },
  many: { 'night watch': 'night watchers', 'stoat in its winter coat': 'stoats in their winter coats' },
  called: { bear: 'polar bear', cub: 'polar bear cub', kit: 'fox kit', fox: 'arctic fox', fawn: 'reindeer calf', muskox: 'musk ox', calf: 'musk ox calf', hare: 'arctic hare', brownbear: 'brown bear', pup: 'seal pup', char: 'arctic char', greenshark: 'Greenland shark', lumpfish: 'lumpsucker', kingcrab: 'king crab', star: 'starfish', jelly: 'jellyfish', combjelly: 'comb jelly', seaangel: 'sea angel', auk: 'little auk', gull: 'ivory gull', owl: 'snowy owl', eagle: 'white-tailed eagle', goose: 'brant goose', bunting: 'snow bunting', bowhead: 'bowhead whale', bather: 'sauna guest', stoat: 'stoat in its winter coat', tern: 'arctic tern', lionsmane: "lion's mane jelly" },
  does: { sleep: 'sleeping', look: 'looking at the sky', bake: 'baking', sell: 'selling', buy: 'buying', eat: 'eating', fish: 'fishing', feed: 'feeding the animals', chop: 'chopping wood', hammer: 'building a boat', read: 'measuring', balloon: 'with a weather balloon', wave: 'waving', dance: 'dancing', work: 'working', sweep: 'sweeping', sit: 'sitting', talk: 'talking', run: 'running', stand: 'standing', wait: 'waiting', skate: 'skating', fall: 'on the ice', dip: 'in the ice hole', cruise: 'swimming slowly', sail: 'under way' },
  flocks: [{ sp: 'herring', n: 8, x: 2900 }], keeps: { herring: [0.2, 0.7, 0], capelin: [0.1, 0.5, 0], cod: [0.4, 0.92, 0], krill: [0.06, 0.4, 700] },
  brains: { ...BRAINS, n_skater: skater, n_bather: bather }, bodies: { kin: body as any, person }, acts: ACTS,
  levels: () => LEVELS,
  links: [{ x: 574 * G, x2: (SHIP + 55) * G, from: 'ice', to: 'deck', how: 'stairs' }], top: iceY, band: (w, space, x) => { if (space === 'air') return [18, iceY(w) - 12]; if (x > (SHORE - 10) * G) return null; const a = roofY(w, x) + 12, b = bedY(w, x) - 10; return b - a > 30 ? [a, b] : null; },
  folk: FOLK, rides: RIDES, food: [{ k: 'scrap', most: 8, falls: true, col: '#C9B48C' }, { k: 'plankton', most: 36, falls: false, wet: true, col: '#BFF3FF' }], moments: MOMENTS,
  stage(w, dt) { const N = nw(w) as any, busy = people(w).some((p: any) => p.sp === 'child' && p.mode === 'play' && Math.abs(p.x - PLACES.SNOWMAN) < 90); N.man = clamp((N.man ?? 0.3) + dt * (N.white > 0.4 ? -0.02 : busy ? 0.012 : -0.0012), 0, 1); toys(w, dt); stage(w, dt); schoolsGo(w); },
  roster: ['herring', 'capelin', 'char', 'seal', 'beluga', 'narwhal', 'walrus', 'greenshark'],
  fleet: FLEETS.north, pennant: PENNANTS.north,
  berth: (w, x) => { const s = slip(w, x), afloat = wet(s); return { x: s, y: iceY(w) - (afloat ? 0 : 24), rock: afloat ? 2 : 0 }; },
  flag: (w, x) => iceY(w) - (wet(x) ? -2 : 10), alarm: { x: (SHIP + 20) * G, y: (w) => iceY(w) - 46 * G },
  draw: { back, mid, front },
};

