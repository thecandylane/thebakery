// What they do in Orbit beside the common ways: the whale and the sailing ships go by far off, a water bear rolls itself up, a cat rides on a robot, bees go from flower to flower, astronauts work on long
// lines; and the wind of the sun. The common ways (hunger, fear, flocks, homes, days) are the engine's. What is here comes before them for a while (meets) or happens between two of them (stage).
// Nothing here follows the cursor.
import { WW, clamp, noise, spr } from '../core.ts';
import { levelOf } from '../land.ts';
import { saw } from '../realm.ts';
import type { Move } from '../realm.ts';
import { act, carrier, couple, cry, free, habits, near, nerves, person, spray, still, type Meet } from './neon-nerve.ts';
import { cast } from './orbit-cast.ts';
import { PAIR } from './orbit-folk.ts';
import { guests } from './orbit-guests.ts';
import { PX, figure } from './neon-figure.ts';
import type { Look } from './neon-figure.ts';
import { G } from './neon-kit.ts';
import type { Ctx } from './neon-kit.ts';
import { FLOWERS, links, shell } from './orbit-places.ts';
import { mine, px, py } from './orbit-move.ts';

const drop = (w: any, x: number, y: number, on: string) => w.food.push({ k: 'seed', x, y: y - 3, ph: 0, sink: false, age: 0, col: '#EEE3C8', wet: false, on });
const to = (c: any, x: number, y: number, near: number, most: number, mode = 'roam', turn = 2): Move => ({ gx: x - c.x, gy: y - c.y, k: clamp(Math.hypot(x - c.x, y - c.y) / near, 0.25, most), mode, turn });

// ---- far off. The whale swims by below the towns from the left to the right with her calf at her side, sings now and then, and is gone for a while; the ships tack to and fro before the stars. Where they are
// follows from the clock alone, so they need no thought
const AWAY = 420, V = 14;
function afar(w: any, c: any, dt: number) {
  c.ph += dt; c.bt -= dt; if (c.bt <= 0) c.bubble = ''; c.z = 0; c.mode = 'roam'; const t = w.t;
  if (c.sp === 'sunsail') { const i = c.nth ??= w.list.filter((o: any) => o.sp === c.sp).indexOf(c), a = t * 0.0097 + 0.9; c.x = px(545 + 115 * Math.cos(a) + (i - 1) * 34); c.y = py(w, 90 + 8 * Math.sin(a) + (i % 2 ? -8 : 4 + i * 2)); c.vx = -Math.sin(a); c.dir = c.vx > 0 ? 1 : -1; return; }
  const u = t * V + 1560 - (c.sp === 'calf' ? 104 - Math.sin(t * 0.07) * 30 : 0); c.x = u % (WW + AWAY * 2) - AWAY; c.y = py(w, c.sp === 'calf' ? 250 : 238) + Math.sin(u / 560) * 18; c.vx = V; c.dir = 1;
  if (c.answers && t > c.answers) { c.answers = 0; cry(c, '♫', 2); saw(w, 'the calf answers'); }
  if (c.sp !== 'whale' || (c.sings = (c.sings ?? 24) - dt) > 0) return;
  c.sings = 40 + w.rnd() * 40; cry(c, '♪', 2.6); saw(w, 'the whale sings'); const k = near(w, c, ['calf'], 300), o = person(w, c.x, c.y, 700, (q) => free(q) && !q.load); if (k) k.answers = t + 3; if (o) { act(w, o, 'wave', 4, c.x); saw(w, 'somebody waves to the whale'); }
}
// ---- an old probe still sends what nobody asks for any more; a water bear rolls itself up when something frightens it
const probe: Meet = (w, c, dt) => { if (w.rnd() < dt * 0.02) { cry(c, '…', 2); saw(w, 'the old probe sends'); } return null; };
const bear: Meet = (w, c, _dt, fd) => { if (fd < Infinity) { if (c.pose !== 'flee') saw(w, 'a water bear rolls itself up'); c.pose = 'flee'; c.rolled = w.t + 3; return { ...still('flee'), first: true }; } if (w.t < c.rolled) return still(); if (c.pose) c.pose = null; return null; };

// ---- cats, dogs, and the robots they think of in their own way
const UP = links.filter((l) => l.how === 'jump');
const cat: Meet = (w, c, dt, fd) => {
  if (fd < 150 && !c.via && c.on) { const l = UP.reduce((a: any, q) => (q.from === c.on && Math.abs(q.x - c.x) < Math.abs((a?.x ?? 1e9) - c.x) ? q : a), null); if (l && Math.abs(l.x - c.x) < 190) { if (c.path?.[0] !== l) { c.path = [l]; c.goal = l.x2; c.tx = l.x; saw(w, 'a cat goes up before a dog'); cry(c, '!'); } c.lift = null; c.row = 0; return { gx: l.x - c.x || 1, gy: 0, k: 2, mode: 'flee', first: true, turn: 2 }; } }
  if (fd < Infinity) { c.lift = c.gaze = null; if (c.row < 0) c.row = 0; return null; }
  if (c.lift) { const s = c.lift; if (s.dead || w.t > c.offAt || s.on !== c.on) { c.lift = null; c.row = 0; c.pose = null; return null; } c.x = s.x - s.dir * 2; c.row = (s.row || 0) - 25; c.dir = s.dir; c.pose = 'sit'; return still('perch'); }
  if (c.gaze) { c.pose = 'sit'; if (w.t > c.gaze) { c.gaze = null; c.pose = null; c.cool2 = w.t + 30; } return still('rest'); }
  if (w.t < c.cool2 || c.path?.length || c.via || !c.on) return null;
  if (w.rnd() < dt * 0.25) {
    const s = near(w, c, ['sweeper'], 36, (o) => o.on === c.on && !w.list.some((q: any) => q.lift === o)); if (s) { c.lift = s; c.offAt = w.t + 14 + w.rnd() * 16; c.cool2 = w.t + 70; saw(w, 'a cat rides on a sweeping robot'); return null; }
    const f = near(w, c, ['finch', 'drone'], 190); if (f && w.rnd() < 0.6) { c.gaze = w.t + 6 + w.rnd() * 12; c.dir = f.x > c.x ? 1 : -1; if (w.rnd() < 0.5) cry(c, '?', 1.6); saw(w, 'a cat watches what flies by'); return still(); }
    const o = near(w, c, ['cat'], 60, (q) => q.on === c.on && !q.path?.length && c.id > q.id); if (o && w.rnd() < 0.4) { cry(c, '♥', 2); cry(o, '♥', 2); c.gaze = o.gaze = w.t + 7; c.dir = o.x > c.x ? 1 : -1; o.dir = -c.dir; saw(w, 'two cats sit together'); }
  }
  return null;
};
const dog: Meet = (w, c, dt) => {
  if (c.fetch) { const d = c.fetch.x - c.x; if (w.t > c.fetch.until || !c.on) c.fetch = null; else return Math.abs(d) > 8 ? { gx: d, gy: 0, k: 1.8, mode: 'play' } : still(); }
  if (w.rnd() < dt * 1.2 && !(w.t < c.barks)) { const o = near(w, c, ['cat', 'sweeper', 'bear', 'drone', 'goat', 'hare'], 170); if (o) { c.barks = w.t + 9; c.dir = o.x > c.x ? 1 : -1; cry(c, '!'); saw(w, 'a dog barks'); } } return null;
};

// ---- in the garden
const flower = (w: any, c: any) => { const i = Math.floor(w.rnd() * FLOWERS.length); c.bloom = FLOWERS[i]; };
const sips = (told: string, secs: number): Meet => (w, c, dt, fd) => { // from flower to flower; on each it sits for a moment
  if (fd < Infinity) { c.bloom = null; c.pose = null; return null; }
  if (!c.bloom) { c.pose = null; if (w.rnd() < dt * 0.9) flower(w, c); return null; } const x = px(c.bloom[0]), y = py(w, c.bloom[1]) - 4;
  if (Math.hypot(x - c.x, y - c.y) < 7) { c.drinks = (c.drinks ?? secs * (0.6 + w.rnd())) - dt; c.pose = 'sit'; if (c.drinks < 0) { c.drinks = undefined; c.hunger = Math.max(0, c.hunger - 0.3); c.pose = null; saw(w, told); if (w.rnd() < 0.3) c.bloom = null; else flower(w, c); } return still('graze'); }
  c.pose = null; return to(c, x + Math.sin(c.ph * 3 + c.id) * 7, y + Math.cos(c.ph * 2.3) * 6, 24, 1.3);
};
const pecks: Meet = (w, c, dt, fd) => { // it picks what lies before its feet
  if (fd < Infinity || !c.on || c.via || (c.S.space !== 'floor' && !c.sit?.until)) return null; if (w.t < c.pick) return still('graze');
  c.peck = (c.peck ?? 1 + c.id % 5 / 3) - dt; if (c.peck > 0) { c.pose = null; return null; } c.peck = 0.6 + w.rnd() * 1.8; const f = w.food.find((q: any) => q.on === c.on && Math.abs(q.x - c.x) < 110 && q.k === 'seed'); if (!f) { if (w.rnd() < 0.4) c.pick = w.t + 0.8; return null; }
  if (Math.abs(f.x - c.x) < 15) { w.food.splice(w.food.indexOf(f), 1); c.hunger = Math.max(0, c.hunger - 0.12); c.pick = w.t + 0.8; if (c.sit) c.sit.until += 0.4; return still('graze'); } if (c.sit) c.sit.x = f.x; else c.tx = f.x; c.peck = 0.5; return null;
};

// ---- somebody on a long line: each has a place where it is tied, and goes from one thing to mend to the next
const ANCHORS: [number, number, number, number, number, number][] = [[300, 92, 256, 344, 78, 100], [850, 114, 800, 880, 138, 158], [1034, 57, 1044, 1062, 44, 90], [1169, 225, 1120, 1215, 250, 268], [1500, 99, 1478, 1530, 74, 92]];   // in cells: where it is tied (x, y), and where there is something to mend (from x to x, from y to y): the sun farm, the gallery from below, the tower, the garden from below, the hoist
const SUITS: Look[] = (['#EEF2F8 #3FA99B #8E5A46', '#F4EEDC #B4675E #F0C8AE', '#D8E7FF #34437C #5E3A32', '#C9FFEA #2E7862 #D9A08A', '#F2E4FF #5E4486 #B97C6C'].map((q) => { const [coat, trim, skin] = q.split(' ') as [string, string, string]; return { coat, trim, legs: coat, skin, on: 'suit', cut: 'short' }; }));
const tied = (w: any, c: any): [number, number] => [px(ANCHORS[c.tie]![0]), py(w, ANCHORS[c.tie]![1])];
function liner(w: any, c: any, dt: number) {
  c.ph += dt; c.bt -= dt; if (c.bt <= 0) c.bubble = ''; c.z = 0;
  if (c.tie === undefined) { const used = new Set(w.list.filter((o: any) => o !== c && o.sp === c.sp).map((o: any) => o.tie)); let b = -1, bd = Infinity; ANCHORS.forEach((a, i) => { const d = Math.abs(px(a[0]) - c.x); if (!used.has(i) && d < bd) { bd = d; b = i; } }); c.tie = Math.max(0, b); [c.x, c.y] = tied(w, c); c.work = 0; c.does = 'work'; }
  if (c.work > 0) { c.work -= dt; c.vx *= 1 - dt * 2; c.vy = Math.sin(c.ph * 0.9) * 2.4; c.y += c.vy * dt; c.mode = c.does; c.sparks = (c.sparks ?? 0) - dt; if (c.does === 'work' && c.sparks < 0) { c.sparks = 0.4; if (w.dice() < 0.6) spray(w, c.x + c.dir * 24, c.y - 6, 3, w.dice() < 0.5 ? '#A5F0D2' : '#FFFFFF', 60); } if (c.work <= 0) { c.goal = null; c.does = 'work'; } return; }
  if (!c.goal) { const [, , a, b, y0, y1] = ANCHORS[c.tie]!; c.goal = [a + w.rnd() * (b - a), y0 + w.rnd() * (y1 - y0)]; const o = near(w, c, ['lifeline', 'drone', 'ray', 'manta'], 420); if (o && w.rnd() < 0.5) { c.does = 'wave'; c.work = 3; c.dir = o.x > c.x ? 1 : -1; cry(c, '♥', 2); saw(w, 'an astronaut waves'); return; } }
  const gx = px(c.goal[0]) - c.x, gy = py(w, c.goal[1]) - c.y, d = Math.hypot(gx, gy); if (d < 9) { c.work = 6 + w.rnd() * 12; c.does = w.rnd() < 0.75 ? 'work' : 'look'; saw(w, 'an astronaut mends something outside'); return; }
  const k = Math.min(1, dt * 0.9), v = Math.min(c.S.v, d * 0.8); c.vx += (gx / d * v - c.vx) * k; c.vy += (gy / d * v - c.vy) * k; c.x += c.vx * dt; c.y += c.vy * dt; if (Math.abs(c.vx) > 3) c.dir = c.vx > 0 ? 1 : -1; c.mode = 'float';
}
export const brains = { drone: carrier([[1334, 148], [991, 138], [940, 94], [1020, 148]], [[1006, 76], [1030, 62], [744, 92], [868, 90], [372, 138], [170, 170], [1394, 176], [1500, 120], [1560, 200], [968, 200], [1272, 158], [812, 84], [290, 134], [1350, 158]], 2100, px, py), liner, afar };

// ---- once a tick: the weather, and what happens between two or more
export function stage(w: any, dt: number) {
  const m = mine(w), folk: any[] = w.list.filter((o: any) => o.S.folk && o.dress && !o.gone && !o.rides);
  // the wind of the sun comes and goes with the hours; a shower of stars is a moment of its own (orbit-big.ts)
  const n = (w.day ?? 0) * 24 + (w.hour ?? 12), want = clamp(noise(n * 0.7 + w.t / 190, 91) * 1.5 - 0.62, 0, m.flare > 0 ? 0 : 0.7); m.wind += (want - m.wind) * Math.min(1, dt * 0.15);
  if (w.storm > (m.storm ?? 0) + 1e-6) m.wind = Math.min(1.1, m.wind + dt * 0.2);   // the owner has asked for a storm: the view raises it a little each frame
  w.storm = m.storm = clamp((m.wind - 0.88) * 5, 0, 1); w.rain = 0;
  m.hits = m.hits.filter((q) => w.t - q.t < 0.9); if (m.wind > 0.45 && w.dice() < dt * m.wind * 9) { const c = w.cam / 3 + w.dice() * w.W / 3, s = shell(c), roof = s ?? (c > 736 && c < 884 ? 20 + 60 * ((c - 810) / 76) ** 2 : c > 984 && c < 1046 ? 34 : c > 1246 && c < 1358 ? 112 - Math.sqrt(Math.max(0, 54 ** 2 - (c - 1302) ** 2)) : c > 204 && c < 378 ? 84 : null); if (roof !== null) m.hits.push({ x: c, y: roof, t: w.t }); }
  couple(w, folk, PAIR, dt);
  for (const o of folk) {
    const does = o.act ? '' : o.mode; o.every = (o.every ?? w.rnd() * 2) - dt; if (o.every > 0) continue; o.every = 1; if (habits(w, o, does, folk)) continue;
    if (does === 'feed') { o.every = 1.6; const l = levelOf(w, o.on)!, x = clamp(o.x + o.dir * (24 + w.rnd() * 62), l.a + 6, l.b - 6); if (w.food.filter((f: any) => f.on === o.on).length < 14) drop(w, x, l.y(w, x), o.on); if (!(w.t < o.calls)) { o.calls = w.t + 7; const g = w.groups.find((q: any) => q.sp === 'finch' && q.n && !q.sit && w.hour > 5.6 && w.hour < 20.6); if (g) { g.sit = 22; for (const c of w.list) if (c.g === g) { c.rests = 0; c.sit = { on: o.on, x: clamp(o.x + o.dir * (26 + (c.slot % 6) * 15 + w.rnd() * 9), l.a + 6, l.b - 6), until: 0, secs: 14 + w.rnd() * 9 }; } saw(w, 'finches are fed'); } for (const c of w.list) if (c.sp === 'hen' && !c.path?.length) { c.tx = clamp(o.x + o.dir * (30 + w.rnd() * 60), l.a + 10, l.b - 10); c.t = 5; } saw(w, 'hens run to who feeds them'); } }
    else if (does === 'dig') { o.every = 0.45; spray(w, o.x + o.dir * 24, o.y + 2, 3, w.dice() < 0.4 ? '#A5F0D2' : '#C7BCA8', 80); if (w.rnd() < 0.02) { cry(o, '!', 2); act(w, o, 'wave', 2); o.load = 'ore'; saw(w, 'a miner finds a crystal'); } }
    else if (does === 'hammer') { o.every = 0.5; if (w.dice() < 0.5) spray(w, o.x + o.dir * 22, o.y - 8, 2, '#F2F8FF', 60); }
    else if (does === 'pet') { const q = near(w, o, ['hen', 'cat', 'dog', 'chick', 'goat', 'turtle', 'mossbear'], 90); if (q) { o.dir = q.x > o.x ? 1 : -1; if (w.rnd() < 0.2) { cry(q, '♥', 1.6); saw(w, `a child strokes a ${q.sp}`); } } }
    else if (does === 'paint') { o.every = 2; if (w.rnd() < 0.08) { const q = folk.find((z) => z !== o && free(z) && z.on === o.on && !z.load && Math.abs(z.x - o.x) < 120); if (q) { act(w, q, 'look', 5, o.x); cry(q, '♥', 2); saw(w, 'somebody looks at a painting'); } } }
    else if (does === 'study' && w.rnd() < 0.04) { cry(o, '!', 2); for (const q of folk) if (q !== o && q.on === o.on && free(q) && Math.abs(q.x - o.x) < 200) act(w, q, 'look', 4, o.x); saw(w, 'an astronomer has found something'); }
    else if (does === 'walk' && o.sp === 'child' && w.rnd() < 0.04) { const q = near(w, o, ['cat', 'sweeper', 'dog'], 90); if (q) { act(w, o, 'pet', 3, q.x); cry(o, '♥', 2); saw(w, 'a child stops for an animal'); } }
  }
  if (m.look && w.moment) w.moment.x = px(m.look.x);
}
const own: Record<string, Meet> = { ...guests, probe, bear, cat, dog, bee: sips('a bee goes from flower to flower', 1.4), butterfly: sips('a butterfly sits on a flower', 3), hen: pecks, finch: pecks };
export const meets = nerves(cast, own);

// ---- under each of them: a shadow where it stands, and the lines some of them hang on
export function under(c: Ctx, q: any, _t: number, w: any) {
  if (q.gone || q.S.far || q.rides) return;
  if (q.sp === 'lifeline' && q.tie !== undefined) { const [x, y] = tied(w, q); line(c, x, y, q.x - q.dir * 8, q.y, 26 + Math.sin(q.ph * 0.5) * 9, '#D8E7FF'); c.fillStyle = '#8E969E'; c.fillRect(Math.round(x / G) * G - 3, Math.round(y / G) * G - 3, 6, 6); return; }
  if (q.sp === 'dog' && q.owner && !q.owner.gone && q.owner.on === q.on && !q.via && !q.owner.via) line(c, q.owner.x + q.owner.dir * 9, q.owner.y - 14, q.x, q.y - 12, 9, '#A5F0D2');
  if (!q.on || q.via || (q.S.space === 'air' && !q.sit?.until)) return; const wide = q.S.folk ? 11 : Math.min(26, q.S.hh ?? q.S.r), y = q.y + 8;
  c.globalAlpha = 0.32; c.fillStyle = '#07080D'; c.fillRect(Math.round(q.x - wide), Math.round(y - 1), wide * 2, 3); c.globalAlpha = 1;
}
function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, sag: number, col: string) { const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4)); c.fillStyle = col; for (let i = 0; i <= n; i++) { const u = i / n; c.fillRect(Math.round((x0 + (x1 - x0) * u) / 2) * 2, Math.round((y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag) / 2) * 2, 2, 2); } }

// ---- somebody in a suit, outside. Without weight one leans as one likes
function lifeline(c: Ctx, q: any, t: number) {
  const f = figure(SUITS[(q.tie ?? q.seed) % SUITS.length]!, q.mode === 'work' ? 'work' : q.mode === 'wave' ? 'wave' : q.mode === 'look' ? 'look' : 'climb', q.ph * (q.mode === 'float' ? 0.5 : 1)), a = clamp((q.vx || 0) * 0.012, -0.4, 0.4) + Math.sin(t * 0.4 + q.id) * 0.1;
  c.save(); c.translate(Math.round(q.x), Math.round(q.y)); c.rotate(Math.round(a * 8) / 8); spr(c, f.rows, f.pal, 0, -20, q.dir, PX); c.restore();
}
export const bodies = { liner: lifeline };
