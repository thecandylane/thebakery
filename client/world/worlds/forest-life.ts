// Glow forest, those who live there: the rows of the cast, and how each kind thinks. Few of each, and each where it belongs: who walks is on a way, who flies flies or sits on a bough, a cap, a roof or a stone that one can see. The common ways to walk and fly are in islands-mind.ts.
import { WORK_AT, clamp, eat, spawn } from '../core.ts';
import type { Cast } from '../realm.ts';
import { art } from './forest-cast.ts';
import { DOORS, FACES, HILL, LEAVES, TREES, capNear, capTop, flower, inPond, lampsOf, level, sitesOf, span, spotsOf, trunksOf, webAt, type Spot } from './forest-places.ts';
import { Mind, bout, startle, kin, one, rd, saw, shell, sound, type Habit } from './islands-mind.ts';

type W = any; type A = any;
const TAU = Math.PI * 2, X = (c: number): number => c * 3;
const M = new Mind({ span, y: (w, id, x) => level(id).y(w, x), hops: () => [], next: () => [] }, art);
const K = (o: Record<string, unknown>) => ({ body: 'sprite', px: 2, space: 'air', home: 0, mind: 2, v: 30, turn: 3, sense: 120, r: 14, eats: [], bite: 0.4, hungry: 0.005, breed: 0, cap: 2, min: 1, dot: '#7CE8BE', ...o });
const V = (guest: number, a: number, b: number, o: Record<string, unknown>) => K({ guest, at: [[X(a), X(b)]], min: 0, cap: 1, ...o });   // a guest: how often it is the one that comes, and its part of the wood, in cells
const day: [number, number] = [5.2, 20.4], dusk: [number, number] = [16.5, 9];

// ---- the cast. lives: the ways they are born on, one after the other; homes: where, in pixels; back: they go behind the trunks
export const cast: Cast = {
  stag: K({ art: 'stag', brain: 'stag', space: 'floor', back: true, lives: ['back3'], homes: [3080], v: 26, sense: 260, r: 30, min: 1, cap: 1, wakes: [4, 1.5], dot: '#7CE8BE' }),
  doe: K({ art: 'doe', brain: 'doe', space: 'floor', back: true, lives: ['back3', 'back3', 'back2'], homes: [2770, 2900, 1200], shy: ['fox', 'wolf'], v: 26, sense: 230, r: 24, min: 3, cap: 3, wakes: [4, 1] }),
  fawn: K({ art: 'fawn', brain: 'fawn', space: 'floor', back: true, lives: ['back3'], homes: [2860], shy: ['fox', 'wolf'], v: 38, sense: 200, r: 16, min: 1, cap: 1, wakes: [4.5, 0.5] }),
  hare: K({ art: 'hare', brain: 'hare', space: 'floor', lives: ['front3', 'front3', 'front2'], homes: [2440, 2540, 1280], shy: ['fox'], v: 44, mind: 1, sense: 200, r: 12, min: 3, cap: 3 }),
  fox: K({ art: 'fox', brain: 'fox', space: 'floor', lives: ['front2', 'front3'], homes: [900, 4200], eats: ['hare'], v: 42, mind: 4, sense: 380, r: 18, bite: 0.8, hungry: 0.012, min: 2, cap: 2, wakes: [15, 12] }),
  hedgehog: K({ art: 'hedgehog', brain: 'hedgehog', space: 'floor', lives: ['front1', 'front3'], homes: [400, 4600], shy: ['fox', 'badger'], v: 12, sense: 90, r: 10, min: 2, cap: 2, wakes: dusk }),
  squirrel: K({ art: 'squirrel', brain: 'squirrel', space: 'floor', lives: ['ground'], homes: [1660, 3260, 4460], shy: ['fox', 'marten'], v: 58, sense: 170, r: 12, min: 3, cap: 3, wakes: [5, 21.5] }),
  frog: K({ art: 'frog', brain: 'frog', space: 'floor', r: 10, v: 90, min: 2, cap: 2, dot: '#5CBF7A' }),
  duck: K({ art: 'duck', brain: 'duck', v: 84, sense: 150, r: 14, min: 2, cap: 2, dot: '#4E7F8C' }),
  heron: K({ art: 'heron', brain: 'heron', v: 62, mind: 3, sense: 160, r: 20, min: 1, cap: 1, turn: 2.2 }),
  raven: K({ art: 'raven', brain: 'raven', v: 78, mind: 4, sense: 140, r: 14, min: 2, cap: 2, wakes: day, dot: '#5C5470' }),
  owl: K({ art: 'owl', brain: 'owl', v: 62, mind: 3, r: 16, min: 2, cap: 2, turn: 2.2, wakes: [16.5, 8], dot: '#F2E6D8' }),
  robin: K({ art: 'robin', brain: 'songbird', eats: ['crumb'], v: 78, sense: 100, r: 10, min: 4, cap: 4, turn: 3.6, wakes: [4.6, 21] }),
  woodpecker: K({ art: 'woodpecker', brain: 'woodpecker', v: 76, mind: 2, sense: 110, r: 11, min: 1, cap: 1, turn: 3, wakes: day }),
  luna: K({ art: 'luna', brain: 'luna', hovers: true, home: 1, v: 28, turn: 4, mind: 0, sense: 60, r: 8, min: 3, cap: 3 }),
  butterfly: K({ art: 'butterfly', brain: 'butterfly', hovers: true, v: 30, turn: 4, mind: 0, sense: 60, r: 7, min: 4, cap: 4, wakes: [6.2, 19.4], dot: '#5FA8F2' }),
  dragonfly: K({ art: 'dragonfly', brain: 'dragonfly', hovers: true, v: 88, turn: 7, mind: 1, r: 8, min: 2, cap: 2, wakes: [6, 20] }),
  firefly: K({ art: 'firefly', brain: 'firefly', hovers: true, v: 12, turn: 3, mind: 0, sense: 0, r: 4, min: 8, cap: 8, wakes: [17, 7.5], dot: '#D8FF8A' }),
  wisp: K({ art: 'wisp', brain: 'wisp', hovers: true, v: 24, turn: 1.4, mind: 5, sense: 0, r: 14, min: 1, cap: 1, dot: '#C6FBDD' }),
  caterpillar: K({ art: 'caterpillar', brain: 'caterpillar', space: 'floor', v: 5, mind: 0, sense: 0, r: 10, min: 2, cap: 2 }),
  spider: K({ art: 'spider', brain: 'spider', mind: 1, sense: 40, r: 9, min: 2, cap: 2 }),
  // the guests (land.ts, visit): kinds that live here too and are seen now and then, a few at a time. door: where on their way they can go out of sight, in pixels
  boar: V(2, 300, 620, { art: 'boar', brain: 'boar', space: 'floor', on: ['back'], back: true, door: TREES, v: 24, mind: 3, sense: 200, r: 24, wakes: [8, 21] }),
  piglet: K({ guest: 0, art: 'piglet', brain: 'piglet', space: 'floor', on: ['back'], back: true, door: TREES, v: 40, mind: 1, sense: 160, r: 12, min: 0, cap: 2 }),   // they come with the boar
  wolf: V(2, 690, 900, { flock: true, art: 'wolf', brain: 'wolf', space: 'floor', on: ['back'], back: true, door: TREES, v: 40, mind: 4, sense: 300, r: 24, cap: 2, wakes: [19, 5.5] }),
  badger: V(2, 1230, 1500, { art: 'badger', brain: 'badger', space: 'floor', on: ['moss'], v: 20, mind: 4, sense: 180, r: 18, wakes: dusk }),
  marten: V(2, 520, 760, { art: 'marten', brain: 'marten', space: 'floor', on: ['road'], v: 48, mind: 4, sense: 420, r: 16, wakes: [14, 8] }),
  otter: V(3, 740, 830, { art: 'otter', brain: 'otter', space: 'floor', on: ['moss'], door: [X(737)], v: 46, mind: 4, sense: 220, r: 18 }),
  mouse: V(3, 770, 900, { art: 'mouse', brain: 'mouse', space: 'floor', on: ['road'], door: DOORS, v: 52, mind: 0, sense: 130, r: 8 }),
  toad: V(2, 470, 536, { art: 'toad', brain: 'toad', space: 'floor', on: ['moss'], door: [X(539)], v: 10, sense: 90, r: 10, wakes: [15, 9] }),
  newt: V(2, 252, 320, { art: 'newt', brain: 'newt', space: 'floor', on: ['moss'], door: [X(251)], v: 16, mind: 0, sense: 60, r: 12, dot: '#4E7FC9' }),
  snail: V(2, 60, 150, { flock: true, art: 'snail', brain: 'snail', space: 'floor', on: ['moss'], door: LEAVES, v: 5, mind: 0, sense: 60, r: 12, cap: 2 }),
  stagbeetle: V(2, 1130, 1222, { flock: true, art: 'stagbeetle', brain: 'stagbeetle', space: 'floor', on: ['moss'], door: LEAVES, v: 14, sense: 60, r: 14, cap: 2 }),
  ant: V(2, 1052, 1176, { flock: true, art: 'ant', brain: 'ant', space: 'floor', on: ['moss'], v: 13, mind: 0, sense: 0, r: 4, cap: 4 }),
  ladybird: V(2, 1040, 1500, { art: 'ladybird', brain: 'ladybird', space: 'floor', v: 9, mind: 0, sense: 0, r: 5 }),
  courier: V(3, 300, 1260, { art: 'courier', brain: 'courier', space: 'floor', on: ['road'], v: 50, mind: 1, sense: 0, r: 10, dot: '#F2E6D8' }),
  tit: V(3, 400, 860, { flock: true, art: 'tit', brain: 'tit', v: 84, sense: 120, r: 9, turn: 4, cap: 3, wakes: [5.4, 20] }),
  bat: V(3, 40, 500, { flock: true, art: 'bat', brain: 'bat', hovers: true, v: 92, turn: 6, sense: 0, r: 10, cap: 2, wakes: [17, 7] }),
  moth: V(3, 300, 830, { flock: true, art: 'moth', brain: 'moth', hovers: true, v: 40, turn: 7, mind: 0, sense: 0, r: 6, cap: 2, wakes: [17, 7.5] }),
  midge: V(2, 1330, 1540, { flock: true, art: 'firefly', brain: 'midge', hovers: true, px: 1, v: 10, mind: 0, sense: 0, r: 3, cap: 5, wakes: [8, 16.5] }),   // by day, when the fireflies are away: one swarm is enough
};

// ---- helpers
const quiet = (w: W): boolean => w.calm || w.work > WORK_AT, S = (c: A): number => c.S.v;
export const ring = (w: W, x: number, y: number): void => { (w.rings ??= []).push({ x, y, t: w.t }); if (w.rings.length > 14) w.rings.shift(); };   // a ring on the water (forest-draw.ts)
const folkNear = (w: W, x: number, r: number, trade: string): A => kin(w, trade).find((o: A) => o.trade && !o.gone && Math.abs(o.x - x) < r) ?? null;
const part = (w: W, c: A): number => (w.t < 1 || !c.S.at ? c.x : rd(w, ...(c.S.at[0] as [number, number])));   // where in its part of the wood a flying guest goes first
const inSight = (w: W, x: number): boolean => x > w.cam - 40 && x < w.cam + w.W + 40;
function born(w: W, c: A): void {   // each has a home; who comes later is at home where nobody looks, or waits until nobody does
  if (c.set) return; const T = c.S; if (T.guest !== undefined) { const [a, b] = T.at?.[0] ?? [c.x, c.x], [p, q] = span(c.on ??= 'ground'); c.set = true; c.home = clamp(rd(w, a, b), p + 30, q - 30); if (w.t > 1 && T.at) c.do = { k: 'walk', t: 60, x: c.home }; return; }   // a guest stands where the world let it in, and goes to its part of the wood
  const first = w.t < 1, had = kin(w, c.sp).filter((o: A) => o.set), ids: string[] = T.lives, homes: number[] = T.homes, n = homes.length, free = homes.map((_, k) => k).filter((k) => !had.some((o: A) => o.nr === k)), order = first ? [had.length % n] : free.length ? free : [c.seed % n];
  for (const k of order) { const on = ids[k % ids.length]!, [a, b] = span(on), x = clamp(homes[k]! + rd(w, -30, 30), a + 16, b - 16); if (!first && inSight(w, x)) continue; c.set = true; c.nr = k; c.gone = false; c.on = on; c.x = c.home = x; c.path = null; M.foot(c, level(on).y(w, x)); return; }
  c.gone = true; c.vx = c.vy = 0; c.t = 1;
}
// A guest goes when its time is over, or when it gets sleepy: to the nearest edge of the screen, or to a place where its way has a door. true while it does.
const over = (w: W, c: A): boolean => c.until !== undefined && (c.until < w.t || !!c.S.wakes && M.asleep(w, c));
const gone = (w: W, c: A): void => { c.gone = true; c.vx = c.vy = 0; c.until = w.t - 1; c.x = -900; };   // the world takes it away there, where nobody sees it
const WET = new Set(['otter', 'toad', 'newt']);
const step = (w: W, c: A, to: number, dt: number, k = 1): boolean => { const up = Math.sin(c.ph * 6) > 0, hops = c.sp === 'toad'; M.pose(c, hops && up ? 'hop' : ''); return M.go(w, c, Math.sign(to - c.x) * S(c) * k * (hops ? up ? 2.6 : 0.1 : 1), dt); };
function parts(w: W, c: A, dt: number): boolean {
  if (!over(w, c)) return false; if (c.gone) { gone(w, c); return true; } M.clock(c, dt); c.butt = c.foe = c.holds = null; const [a, b] = span(c.on), out = [w.cam - 230, w.cam + w.W + 230, ...(c.S.door ?? [])].filter((x) => x > a + 14 && x < b - 14), to = (out.length ? out : [a, b]).reduce((p, q) => (Math.abs(q - c.x) < Math.abs(p - c.x) ? q : p));
  c.mode = 'roam'; if (!step(w, c, to, dt, 1.4) || Math.abs(to - c.x) < 6) { if (WET.has(c.sp) && inSight(w, c.x)) ring(w, c.x + c.dir * 14, c.fy + 6); gone(w, c); return true; } M.foot(c, level(c.on).y(w, c.x)); return true;
}
const walk = (h: Omit<Habit, 'art'>) => (w: W, c: A, dt: number): void => { born(w, c); if (!c.set || parts(w, c, dt)) return; if (w.hush > 0.5 && !c.gone && w.moment && Math.abs(c.x - w.moment.x) < 900) { M.clock(c, dt); const dx = c.x - w.moment.x, room = 120 + c.seed % 5 * 26, yields = c.S.back && Math.abs(dx) < room; if (yields) M.go(w, c, (Math.sign(dx) || 1) * S(c) * 1.8, dt); else c.vx = 0; if (!yields) c.dir = dx < 0 ? 1 : -1; c.mode = yields ? 'roam' : 'rest'; c.butt = c.stalk = null; M.pose(c, yields ? '' : 'still'); M.foot(c, level(c.on).y(w, c.x)); return; }   // all make way and look at the great stag
  if (!c.foe && !c.gone && c.S.wakes && M.asleep(w, c) && Math.abs(c.x - c.home) > 30) { M.clock(c, dt); M.go(w, c, Math.sign(c.home - c.x) * S(c), dt); c.mode = 'roam'; M.pose(c, ''); M.foot(c, level(c.on).y(w, c.x)); return; } M.walker(w, c, dt, { ...h, art }); };   // it goes home before it sleeps
const start = (c: A, f: () => void): void => { if (c.born === undefined) { c.born = 1; f(); } };
const wet = (w: W, c: A): boolean => { if (!(w.storm > 0.35)) { c.wetAt = undefined; return false; } c.wetAt ??= w.t + (c.seed * 7 % 29) * 0.7; return c.seed % 4 > 0 && w.t > c.wetAt; };   // in the rain the small ones go in one by one, and one in four stays out
const hidden = (w: W, c: A): boolean => { if (!M.asleep(w, c) && !wet(w, c)) { if (c.gone) { c.gone = false; c.fresh = true; } return false; } c.gone = true; c.vx = c.vy = 0; c.mode = 'sleep'; return true; };
// The fox hunts on foot: it steals near, and at last runs. true while it is at it.
function stalk(w: W, c: A, dt: number, m: Mind): boolean {
  if (m.asleep(w, c)) { c.stalk = null; return false; } const h = c.stalk; if (h) { if (h.o.dead || h.o.gone || (h.t -= dt) <= 0) { c.stalk = null; c.cool = rd(w, 8, 18); return false; } const dx = h.o.x - c.x, d = Math.abs(dx), go = d < 130 || h.go; if (go) h.go = true; m.go(w, c, Math.sign(dx) * S(c) * (go ? 2.5 : 0.6), dt); c.mode = 'hunt'; m.pose(c, go ? 'run' : ''); if (d < 20) { if (m.strike(w, c, h.o, 60, 0.3, 'the fox') === 'missed') h.o.scared = w.t; c.stalk = null; c.cool = rd(w, 30, 60); } return true; }
  if (c.cool <= 0 && c.hunger > 0.22 && w.rnd() < dt * 0.8) { const q = m.near(w, c, 380, (q) => c.S.eats.includes(q.sp) && q.on === c.on); if (q) c.stalk = { o: q, t: 11 }; } return !!c.stalk;
}

// ---- the deer, along the back
const ROOF = [443, 712, 206, 796, 1072, 1330, 1494];
const under = (w: W, c: A, dt: number, m: Mind): boolean => {   // out of the rain: to the nearest great tree, and there they stand close together
  if (!(w.storm > 0.45)) { c.roof = undefined; return false; } if (c.roof === undefined) { const [a, b] = span(c.on), l = ROOF.map(X).filter((x) => x > a + 30 && x < b - 30); c.roof = l.length ? l.reduce((p, q) => (Math.abs(q - c.x) < Math.abs(p - c.x) ? q : p)) + (c.seed % 9 - 4) * 15 : c.x; saw(w, 'animals stand close under a tree'); }
  const dx = c.roof - c.x; if (Math.abs(dx) > 8 && Math.abs(dx) < 1200 && m.go(w, c, Math.sign(dx) * S(c) * 1.7, dt)) { c.mode = 'roam'; m.pose(c, ''); return true; } c.vx = 0; c.mode = 'rest'; m.pose(c, c.seed % 3 ? 'still' : 'sit'); return true;
};
const listens: Habit['own'] = (w, c, dt, m) => { if (under(w, c, dt, m)) return true;   // a head goes up when somebody walks by, and all the others look too
  c.eye2 = (c.eye2 ?? w.rnd()) - dt; if (c.eye2 <= 0) { c.eye2 = 0.5; const o = c.alert > 0 ? null : m.near(w, c, 200, (q) => q.sp === 'wanderer' || q.sp === 'wolf' || q.sp === 'boar' || (q.sp === c.sp || q.sp === 'doe') && q.alert > 3); if (o && w.rnd() < 0.5) { c.alert = rd(w, 2.5, 5); c.dir = o.x > c.x ? 1 : -1; if (o.sp === 'wanderer') saw(w, 'the deer look at the wanderer'); } }
  if (c.alert > 0) { c.alert -= dt; c.vx = 0; c.mode = 'rest'; m.pose(c, 'still'); return true; } return false;
};
const doe = walk({ range: 90, run: 3, days: [['eat', 6, 6, 14], ['walk', 4, 5, 10], ['still', 2, 2, 5], ['sit', 1.2, 14, 30]], own: listens });
const fawn = walk({ follow: 'doe', gap: 44, range: 80, run: 2.6, days: [['still', 2, 1, 3], ['walk', 3, 2, 5], ['eat', 2, 3, 7], ['sit', 1, 6, 12]], own: (w, c, dt, m) => { if (under(w, c, dt, m)) return true; if (c.skip > 0) { c.skip -= dt; m.pose(c, 'run'); c.mode = 'play'; if (!m.go(w, c, c.dir * 62, dt)) c.dir = -c.dir; return true; } if (w.rnd() < dt * 0.07) { c.skip = rd(w, 1.4, 3); c.dir = w.rnd() < 0.5 ? 1 : -1; saw(w, 'a fawn jumps about'); } return listens(w, c, dt, m); } });
const stag = walk({ range: 80, run: 2.4, days: [['walk', 5, 7, 14], ['eat', 4, 6, 12], ['still', 3, 4, 9], ['sit', 0.7, 14, 26]], own: listens });

// ---- the guests along the back
const pigs = walk({ range: 300, run: 2, days: [['eat', 7, 5, 12], ['walk', 5, 5, 12], ['still', 1, 1, 3], ['sit', 0.6, 12, 24]] });
function boar(w: W, c: A, dt: number): void {   // it comes with its young ones
  pigs(w, c, dt); if (!c.set || c.kids) return; c.kids = true; if (w.stock?.piglet !== undefined || kin(w, 'piglet').length) return;
  for (let i = 0; i < 2; i++) { const p = spawn(w, 'piglet', c.x - c.dir * (26 + i * 20), c.y, (c.seed * 31 + i * 7) & 0xFFFF), [a, b] = span(c.on); p.on = c.on; p.x = clamp(p.x, a + 14, b - 14); p.until = c.until; p.lead = c; M.foot(p, level(c.on).y(w, p.x)); } saw(w, 'piglets run after the boar');
}
const piglet = walk({ follow: 'boar', gap: 24, range: 60, run: 2.2, days: [['walk', 4, 1, 3], ['eat', 3, 2, 5], ['still', 1, 0.5, 1.5]] });
const wolf = walk({ range: 300, run: 2, days: [['walk', 7, 6, 14], ['still', 2, 2, 5], ['sit', 1, 8, 16]], own: (w, c, dt, m) => {   // one howls, and the other answers
  if (c.howl > 0) { c.howl -= dt; c.vx = 0; c.mode = 'howl'; m.pose(c, 'still'); if (c.howl <= 0 && !c.echo) { const o = kin(w, 'wolf').find((q) => q !== c && !q.gone); if (o) { o.howl = 3; o.echo = true; sound(o, '☾', 3); } } if (c.howl <= 0) c.echo = false; return true; }
  if (c.cool <= 0 && w.rnd() < dt * 0.05) { c.howl = 3; c.cool = 40; sound(c, '☾', 3); saw(w, 'the wolves call each other'); } return false; } });

// ---- on the road and on the moss
const fox = walk({ range: 420, run: 2.3, days: [['walk', 7, 6, 14], ['still', 2, 1, 3], ['sit', 1, 5, 10], ['eat', 1, 2, 4]], own: stalk });
const hedgehog = walk({ range: 180, days: [['walk', 6, 6, 14], ['still', 2, 1, 3]], own: (w, c, dt, m) => { c.eye2 = (c.eye2 ?? 0) - dt; if (c.eye2 <= 0) { c.eye2 = 0.3; c.near = m.near(w, c, 80, (o) => c.S.shy.includes(o.sp) && o.on === c.on); } if (!c.near) { c.ball = false; return false; } if (!c.ball) { c.ball = true; saw(w, 'the hedgehog rolls up'); } c.vx = 0; c.mode = 'hide'; m.pose(c, 'sleep'); return true; } });
const hare = walk({ range: 190, run: 3.2, days: [['eat', 6, 4, 10], ['walk', 4, 2, 5], ['sit', 3, 2, 6], ['still', 2, 1, 3], ['sleep', 0.4, 8, 14]], own: (w, c, dt, m) => under(w, c, dt, m) || bout(w, c, dt, m, { name: 'two hares box', wide: 0.6, near: 120, often: 0.05, rest: [30, 70], poses: ['', 'still', 'still'] }) });
// A squirrel has a trunk of its own, and goes up to the hole in it.
function climb(w: W, c: A, dt: number, v: number): boolean {   // on a trunk: T.u from 0 at the foot to 1 at the hole
  const T = c.tree; if (!T) return false; const top = T.top ?? 1, k = trunksOf(w)[T.i]!, foot = level('ground').y(w, k.x); if (T.st === 'up' || T.st === 'down') { T.u = clamp(T.u + (T.st === 'up' ? 1 : -1) * v * dt / k.up, 0, top); c.vy = T.st === 'up' ? -v : v; c.vx = 0; M.pose(c, ''); c.mode = c.runs > 0 ? 'flee' : 'climb'; if (T.u >= top) { T.st = 'sit'; T.t = rd(w, 4, 12); } if (T.u <= 0) { c.tree = null; c.vy = 0; c.on = 'ground'; } } else { T.t -= dt; c.vx = c.vy = 0; c.mode = T.t > 3 ? 'graze' : 'rest'; M.pose(c, c.sp === 'marten' ? 'still' : M.asleep(w, c) ? 'sleep' : 'eat'); if (T.t <= 0 && (c.sp === 'marten' || !M.asleep(w, c) && !(w.storm > 0.4))) { T.st = 'down'; c.nut = true; } }
  const u = T.u * T.u * (3 - 2 * T.u); c.x += (k.x + (k.hx - k.x) * u + (T.side ?? 0) - c.x) * Math.min(1, dt * 9); M.foot(c, foot - k.up * T.u); return true;
}
const nearest = (w: W, x: number): number => trunksOf(w).reduce((b, k, i, l) => (Math.abs(k.x - x) < Math.abs(l[b]!.x - x) ? i : b), 0);
const squirrelWalk = walk({ range: 210, run: 2, days: [['walk', 5, 2, 5], ['eat', 4, 3, 7], ['still', 2, 0.6, 2]], own: (w, c, dt, m) => {
  if (c.nut && w.rnd() < dt * 0.4) { c.nut = false; c.do = { k: 'eat', t: 2.4 }; saw(w, 'a squirrel hides a nut'); }
  if (c.goal2 !== undefined || w.rnd() < dt * (m.asleep(w, c) || w.storm > 0.5 ? 1 : 0.14)) { const i = c.goal2 ?? nearest(w, c.x); c.goal2 = i; const dx = trunksOf(w)[i]!.x - c.x; if (Math.abs(dx) < 8) { c.goal2 = undefined; c.tree = { i, u: 0, st: 'up', t: 0, side: (c.seed % 5) * 4 - 8 }; return true; } m.go(w, c, Math.sign(dx) * S(c) * 1.3, dt); c.mode = 'roam'; m.pose(c, ''); return true; } return false; } });
function squirrel(w: W, c: A, dt: number): void {
  born(w, c); if (!c.set) return; if (c.tree) { M.clock(c, dt); c.runs -= dt; climb(w, c, dt, c.runs > 0 ? 130 : 74); return; }
  if (c.foe?.sp === 'fox' || c.foe?.sp === 'marten') { const i = nearest(w, c.x), dx = trunksOf(w)[i]!.x - c.x; if (Math.abs(dx) < 260) { M.clock(c, dt); if (Math.abs(dx) < 9) { c.tree = { i, u: 0, st: 'up', t: 0, side: 6 }; c.runs = 3; c.foe = null; return; } M.go(w, c, Math.sign(dx) * S(c) * 2, dt); c.mode = 'flee'; M.pose(c, ''); M.foot(c, level(c.on).y(w, c.x)); return; } } squirrelWalk(w, c, dt);
}


// ---- the guests on the road and on the moss
const badger = walk({ range: 330, run: 1.8, days: [['eat', 6, 4, 9], ['walk', 5, 5, 11], ['still', 1, 1, 3]], own: (w, c, dt, m) => { const f = kin(w, 'fox').find((o) => o.on === c.on && !o.gone && Math.abs(o.x - c.x) < 110); if (f && c.cool <= 0) { c.cool = 16; c.huff = 1.8; sound(c, '!'); saw(w, 'the badger sends the fox away'); } if (c.huff > 0 && f) { c.huff -= dt; f.scared = w.t; m.go(w, c, Math.sign(f.x - c.x) * 40, dt); c.mode = 'mob'; m.pose(c, 'run'); return true; } return false; } });
const martenWalk = walk({ range: 500, run: 2, days: [['walk', 7, 5, 12], ['still', 2, 1, 3], ['sit', 1, 5, 10]], own: (w, c, dt, m) => {   // after a squirrel, and up the tree behind it; the squirrel is always the faster one
  const o = c.after; if (!o) { if (c.cool <= 0 && !quiet(w) && w.rnd() < dt * 0.4) { c.after = m.near(w, c, 620, (q) => q.sp === 'squirrel' && !q.tree); c.until2 = w.t + 14; c.cool = 8; } return false; }
  if (o.dead || w.t > c.until2) { c.after = null; c.cool = 20; return false; } const i = o.tree?.i, x = i === undefined ? o.x : trunksOf(w)[i]!.x; if (i !== undefined && Math.abs(x - c.x) < 10) { c.tree = { i, u: 0, st: 'up', t: 0, side: -6, top: 0.66 }; c.after = null; c.cool = 40; saw(w, 'the marten runs up after the squirrel'); return true; }
  m.go(w, c, Math.sign(x - c.x) * S(c) * 2.1, dt); c.mode = 'hunt'; m.pose(c, 'run'); return true; } });
function marten(w: W, c: A, dt: number): void { if (c.tree) { M.clock(c, dt); if (over(w, c)) c.tree.t = 0; climb(w, c, dt, 96); return; } martenWalk(w, c, dt); }
const nextDoor = (x: number): number => DOORS.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
const mouse = walk({ range: 120, run: 2.4, hole: (_w, c) => nextDoor(c.home), days: [['walk', 5, 2, 4], ['eat', 4, 2, 5], ['still', 1, 0.6, 1.4]], own: (w, c, dt, m) => {   // it lives behind a small door, and comes out for crumbs
  const f = c.crumb; if (f) { if (!w.food.includes(f)) { c.crumb = null; return false; } if (Math.abs(f.x - c.x) < 8) { eat(w, c, f); saw(w, 'a mouse takes a crumb'); c.crumb = null; c.do = { k: 'eat', t: 3 }; return false; } m.go(w, c, Math.sign(f.x - c.x) * S(c), dt); c.mode = 'graze'; m.pose(c, ''); return true; }
  if (w.rnd() < dt * 0.4) c.crumb = w.food.find((q: A) => q.sink && Math.abs(q.x - c.x) < 200 && Math.abs(q.y - c.fy) < 24) ?? null; if (Math.abs(c.x - nextDoor(c.x)) < 8 && w.rnd() < dt * 0.5) { c.gone = true; c.t = rd(w, 2, 7); c.vx = 0; return true; } return false; } });
const toad = walk({ range: 90, run: 1.4, days: [['still', 5, 3, 8], ['walk', 3, 2, 5]], own: (w, c, dt, m) => { if (c.croak > 0) { c.croak -= dt; c.vx = 0; m.pose(c, 'croak'); c.mode = 'sing'; return true; } if (c.do?.k === 'walk') { if (Math.abs(c.do.x - c.x) < 8 || !step(w, c, c.do.x, dt)) c.do.t = 0; c.do.t -= dt; c.mode = 'roam'; return true; } if (w.rnd() < dt * 0.12) c.croak = 1.2; return false; } });
const newt = walk({ range: 110, run: 1.5, days: [['walk', 5, 4, 9], ['still', 4, 3, 8]] });
const otter = walk({ range: 130, run: 1.6, days: [['walk', 4, 2, 5], ['eat', 2, 4, 8], ['sit', 3, 4, 9], ['still', 2, 1, 3], ['sleep', 0.5, 10, 18]], own: (w, c, dt, m) => {   // on the bank of the stream; now and then it slides in, and comes up with a fish
  const edge: number = c.S.door[0]; if (c.holds) { c.meal -= dt; if (c.meal <= 0) c.holds = null; else if (c.meal < 7) { c.vx = 0; c.mode = 'graze'; m.pose(c, 'eat'); return true; } } if (c.dives) { if (!m.go(w, c, Math.sign(edge - c.x) * S(c) * 1.4, dt) || Math.abs(c.x - edge) < 16) { c.dives = false; c.gone = true; c.t = rd(w, 4, 9); c.cool = rd(w, 30, 60); c.vx = 0; ring(w, c.x - 20, c.fy + 6); saw(w, 'an otter slides into the stream'); c.fished = true; return true; } c.mode = 'roam'; m.pose(c, 'run'); return true; }
  if (c.fished) { c.fished = false; ring(w, c.x - 20, c.fy + 6); if (w.rnd() < 0.7) { c.holds = 'minnow'; c.meal = 9; } c.do = { k: 'walk', t: 3, x: c.x + 70 }; } if (c.cool <= 0 && !quiet(w) && w.rnd() < dt * 0.08) c.dives = true; return false; } });
const snail = walk({ range: 120, run: 0.2, days: [['walk', 7, 14, 30], ['still', 2, 3, 8], ['sleep', 0.6, 8, 16]], own: (w, c, dt, m) => { c.eye2 = (c.eye2 ?? 0) - dt; if (c.eye2 <= 0) { c.eye2 = 0.4; if (m.near(w, c, 60, (o) => o.sp === 'child' || o.sp === 'hedgehog')) c.shut = 3; } if (c.shut > 0) { if (!c.in) { c.in = true; saw(w, 'a snail pulls its horns in'); } c.shut -= dt; c.vx = 0; c.foe = null; m.pose(c, 'sleep'); c.mode = 'hide'; return true; } c.in = false; return false; } });
const stagbeetle = walk({ range: 110, days: [['walk', 6, 4, 10], ['still', 3, 2, 5]], own: (w, c, dt, m) => bout(w, c, dt, m, { name: 'two stag beetles wrestle', wide: 0.55, near: 130, often: 0.14, rest: [14, 34], poses: ['', 'rear', 'rear'] }) });
function ant(w: W, c: A, dt: number): void {   // out of the hill, to the fallen leaf, and home with a piece of it, all on one line. c.u: 0 in the hill, 1 at the leaf, 2 in the hill again
  const leaf = LEAVES[1]!, i = kin(w, 'ant').indexOf(c); if (c.gone && c.x < 0) return; M.clock(c, dt); c.on = 'front3'; start(c, () => { c.u = w.t < 1 ? i * 0.5 % 2 : -0.05 - i * 0.07; }); const was = c.u; c.u += dt * S(c) * (w.storm > 0.4 ? 2 : 1) * (0.9 + 0.2 * Math.sin(c.ph * 1.7 + c.seed)) / (leaf - HILL);
  if (c.u >= 2 || was < 0 && over(w, c)) { if (over(w, c)) { gone(w, c); return; } c.u -= 2; } const out = c.u < 1, u = Math.max(0, out ? c.u : 2 - c.u); c.gone = c.u < 0; c.x = HILL + (leaf - HILL) * u; c.dir = out ? 1 : -1; c.vx = c.gone ? 0 : c.dir * S(c); c.pose = out ? '' : 'leaf'; c.mode = out ? 'roam' : 'carry'; if (!out && !c.told) { c.told = true; saw(w, 'ants carry leaves'); } if (out) c.told = false; M.foot(c, level('front3').y(w, c.x) + (out ? 3 : -2));
}
const POSTS = [324, 430, 585, 801, 1140, 1262].map(X);   // where there are letters to bring: the mill, the old tree, the bridge, the bakery, the market
const courier = walk({ range: 400, run: 1.6, days: [['still', 1, 1, 3]], own: (w, c, dt, m) => { if (c.post === undefined) { const l = POSTS.filter((x) => x !== c.last && Math.abs(x - c.x) < 1700); c.post = l.length ? one(w, l) : POSTS[3]; } if (Math.abs(c.post - c.x) < 6) { c.last = c.post; c.post = undefined; c.do = { k: 'still', t: rd(w, 4, 8) }; sound(c, '✉', 3); saw(w, 'the letter mouse brings the post'); } if (c.do?.t > 0 && c.do.k === 'still') return false; c.mode = 'carry'; step(w, c, c.post, dt); return true; } });

// ---- by the water
function frog(w: W, c: A, dt: number): void {   // on a leaf or on the bank; now and then it jumps to the next one, and some jumps end under water
  M.clock(c, dt); const all = sitesOf(w); start(c, () => { c.site = kin(w, 'frog').indexOf(c) % 2 ? 3 : 1; c.t = rd(w, 1, 8); }); const s = all[c.site]!, foot = s[1] + (s[2] ? 1 : 0);
  if (c.jump) { const j = c.jump; j.u += dt / j.secs; const u = Math.min(1, j.u), [x, y] = all[j.to]!; c.x = j.x + (x - j.x) * u; c.vx = (x - j.x) / j.secs; c.dir = c.vx > 0 ? 1 : -1; M.pose(c, 'hop'); c.mode = 'leap'; M.foot(c, j.y + (y - j.y) * u - Math.sin(u * Math.PI) * j.high); if (u >= 1) { c.site = j.to; c.jump = null; c.vx = 0; c.t = rd(w, 8, 24); if (all[c.site]![2]) ring(w, c.x, y + 4); if (j.dive) { c.gone = true; c.mode = 'hide'; c.t = rd(w, 3, 8); } } return; }
  if (c.gone) { if (c.t <= 0) { c.gone = false; ring(w, c.x, foot + 4); c.t = rd(w, 4, 10); } return; }
  c.x = s[0]; c.vx = 0; M.foot(c, foot); if (c.eye <= 0) { c.eye = 0.22; c.foe = M.near(w, c, 50, (o) => o.sp === 'heron' || o.sp === 'duck'); }
  const go = (dive: boolean): void => { const can = all.map((q, i) => [q, i] as const).filter(([q, i]) => i !== c.site && Math.abs(q[0] - s[0]) < 260 && !kin(w, 'frog').some((o) => o !== c && (o.jump?.to ?? o.site) === i)), leaves = can.filter(([q]) => q[2]); if (!can.length) return; const [q, i] = one(w, dive && leaves.length ? leaves : can), far = Math.abs(q[0] - s[0]); c.jump = { x: c.x, y: foot, to: i, u: 0, secs: 0.4 + far / 420, high: 18 + far * 0.16, dive }; };
  if (c.foe) { go(true); c.foe = null; saw(w, 'a frog jumps into the water'); return; }
  const loud = w.hour < 9 || w.hour > 17; if (c.sing > 0) { c.sing -= dt; M.pose(c, Math.sin(c.ph * 7) > 0 ? 'croak' : ''); c.mode = 'sing'; } else { M.pose(c, ''); c.mode = 'rest'; if (w.rnd() < dt * (w.storm > 0.4 ? 0.3 : loud ? 0.16 : 0.05)) { c.sing = rd(w, 1.5, 4); const o = kin(w, 'frog').find((q) => q !== c && !(q.sing > 0)); if (o && w.rnd() < 0.6) { o.sing = 3; saw(w, 'frogs answer each other'); } } } if (c.t <= 0) { if (quiet(w)) c.t = 6; else go(false); }
}
function duck(w: W, c: A, dt: number): void {   // two of them on the back half of the pond, where no vessel lies
  M.clock(c, dt); const i = kin(w, 'duck').indexOf(c); start(c, () => { c.wet = true; c.u = i ? 0.35 : -0.25; c.v = -0.8 + i * 0.35; c.t = rd(w, 40, 110); c.tu = c.u; }); if (c.eye <= 0) { c.eye = 0.3; c.foe = M.near(w, c, 60, (o) => o.sp === 'fox'); }
  if (c.wet) { if ((c.foe || c.t <= 0 && !quiet(w)) && !M.asleep(w, { ...c, S: { wakes: day } })) { c.wet = false; const s = w.rnd() < 0.5 ? -1 : 1; c.legs = [[c.x + s * 420, w.H * rd(w, 0.24, 0.4)], [c.x + s * rd(w, 500, 900), w.H * rd(w, 0.2, 0.36)], [c.x + s * 300, w.H * 0.4]]; c.flee = c.foe ? 1.5 : 0; ring(w, c.x, c.y + 6); saw(w, 'ducks go round'); return; } if (c.t <= 0) c.t = 20;
    const sl = M.asleep(w, { ...c, S: { wakes: [5, 21.5] } }); if (sl) { c.pose = 'sleep'; c.mode = 'sleep'; c.vx = 0; } else { c.act = (c.act ?? 0) - dt; if (c.act <= 0) { c.act = rd(w, 1.5, 4.5); c.dab = w.rnd() < 0.4; c.tu = clamp(c.u + rd(w, -0.35, 0.35), -0.5, 0.55); } c.vx = c.dab ? 0 : clamp((c.tu - c.u) * 200, -11, 11); c.u += c.vx * dt / 270; if (Math.abs(c.vx) > 2) c.dir = c.vx > 0 ? 1 : -1; c.pose = c.dab ? 'eat' : 'sit'; c.mode = c.dab ? 'graze' : 'swim'; } const [x, y] = inPond(w, c.u, c.v); c.x = x; M.foot(c, y + Math.sin(c.ph * 1.7 + i) * 0.8); return; }
  const g = c.legs?.[0]; M.wings(c); c.flee -= dt; c.mode = c.flee > 0 ? 'flee' : 'fly'; if (g) { if (M.fly(c, g[0], g[1], S(c), dt)) c.legs.shift(); return; } const [x, y] = inPond(w, c.u, c.v); if (M.fly(c, x, y - M.half(c), S(c), dt, true)) { c.wet = true; c.t = rd(w, 60, 150); c.vx = c.vy = 0; ring(w, c.x, y); }
}

// ---- who flies from place to place, and sits
interface Perch { tags: (w: W, c: A) => string[]; stay: [number, number]; near?: number; wide?: number; mid?: number }   // mid: round which place, when not round itself
const FLAT = new Set(['moss']);
const spot = (w: W, tags: string[], not?: Spot, x?: number, r = 1e9): Spot | null => { const l = spotsOf(w).filter((s) => tags.includes(s.tag) && s.id !== not?.id && (x === undefined || Math.abs(s.x - x) < r) && (FLAT.has(s.tag) || !w.list.some((o: A) => o.at === s || o.to === s))); return l.length ? one(w, l) : null; };
const seat = (w: W, tags: string[], ...more: [Spot?, number?, number?]): Spot => spot(w, tags, ...more) ?? spotsOf(w).find((s) => tags.includes(s.tag)) ?? spotsOf(w)[0]!;   // never none: when all are taken two share one
const footAt = (w: W, c: A, s: Spot): number => (FLAT.has(s.tag) ? level(s.id.split(' ')[0]!).y(w, c.x) : s.y);
const look = (w: W, c: A): void => { if (c.eye <= 0) { c.eye = 0.22 + w.rnd() * 0.1; c.foe = M.foe(w, c); } if (c.foe?.dead) c.foe = null; };
function leave(w: W, c: A, o: Perch, foe?: A): void { const from: Spot = c.at, s = spot(w, o.tags(w, c), from, foe ? undefined : o.mid ?? c.x, foe ? 1e9 : o.near ?? 1e9) ?? spot(w, o.tags(w, c), from); if (!s) { c.t = 5; return; } c.at = null; c.to = s; c.off = rd(w, -1, 1) * (FLAT.has(s.tag) ? 40 : o.wide ?? 2); c.via = [c.x + (foe ? Math.sign(c.x - foe.x) || 1 : c.dir) * rd(w, 50, 130), Math.max(70, c.y - rd(w, 30, 100))]; if (foe) { c.flee = 1.4; c.foe = null; } }
function sitOrGo(w: W, c: A, dt: number, o: Perch): void {
  if (!c.at && !c.to) { const s = spot(w, o.tags(w, c)) ?? spotsOf(w)[0]!; c.at = s; c.x = s.x + rd(w, -1, 1) * (FLAT.has(s.tag) ? 40 : o.wide ?? 2); c.t = rd(w, ...o.stay); M.foot(c, footAt(w, c, s)); }
  if (c.at) { const s: Spot = c.at, flat = FLAT.has(s.tag); c.vx = c.vy = 0; if (c.foe) { leave(w, c, o, c.foe); return; } if (M.asleep(w, c) && !flat) { c.mode = 'sleep'; M.pose(c, 'sleep'); M.foot(c, footAt(w, c, s)); c.still = true; return; } c.still = false; const pecks = flat || c.sp === 'robin';
    c.act = (c.act ?? 0) - dt; if (c.act <= 0) { c.act = rd(w, 0.8, 3); const r = w.rnd(); c.doing = pecks && r < 0.45 ? 'eat' : flat && r < 0.8 ? 'walk' : 'sit'; if (w.rnd() < 0.4) c.dir = -c.dir; } if (c.doing === 'walk') { c.vx = c.dir * 14; c.x += c.vx * dt; if (Math.abs(c.x - s.x) > 60) c.dir = c.x > s.x ? -1 : 1; c.pose = 'walk'; c.mode = 'roam'; } else { c.pose = c.doing === 'eat' ? 'eat' : 'sit'; c.mode = c.doing === 'eat' ? 'graze' : 'perch'; } M.foot(c, footAt(w, c, s)); if (c.t <= 0) leave(w, c, o); return; }
  const s: Spot = c.to, tx = s.x + (c.off ?? 0), ty = s.y - M.half(c), d = Math.hypot(tx - c.x, ty - c.y); if (c.flee > 0) c.flee -= dt; if (c.via) { if (M.fly(c, c.via[0], c.via[1], S(c) * 1.1, dt)) c.via = null; } else if (M.fly(c, tx, ty - (d > 200 ? 40 : 0), S(c), dt, d < 220)) { c.at = s; c.to = null; c.t = rd(w, ...o.stay); c.act = 0; c.vx = c.vy = 0; } M.wings(c); c.mode = c.flee > 0 ? 'flee' : 'fly';
}
function off(w: W, c: A, dt: number): boolean {   // a guest that flies goes over the nearest edge of the screen
  if (!over(w, c)) return false; M.clock(c, dt); c.until = Math.min(c.until, w.t - 1); c.at = c.to = null; c.side ??= c.x < w.cam + w.W / 2 ? -1 : 1; M.fly(c, c.side < 0 ? w.cam - 280 : w.cam + w.W + 280, Math.min(c.y, w.H * 0.42) + Math.sin(c.ph * 3) * 30, S(c) * 1.2, dt); c.mode = 'fly'; if (c.sp === 'tit') M.wings(c); return true;
}
const seated = (c: A): boolean => !!c.at && c.mode === 'perch';
function songbird(w: W, c: A, dt: number): void {   // from perch to perch; on the moss it picks up crumbs
  M.clock(c, dt); look(w, c); sitOrGo(w, c, dt, { tags: (q, a) => (M.asleep(q, a) ? ['bough'] : ['bough', 'moss', 'cap', 'roof', 'stone', 'pole']), stay: [8, 24], near: 900 });
  if (c.at && c.pose === 'eat') { const f = w.food.find((q: A) => q.k === 'crumb' && Math.abs(q.x - c.x) < 40 && Math.abs(q.y - c.fy) < 24); if (f) { eat(w, c, f); saw(w, 'a robin takes a crumb'); } }
  if (seated(c) && w.rnd() < dt * 0.1) { sound(c, '♪', 1.6); c.mode = 'sing'; const o = kin(w, 'robin').find((q) => q !== c && seated(q) && Math.abs(q.x - c.x) < 900); if (o && w.rnd() < 0.5) { sound(o, '♫', 2); saw(w, 'robins sing to each other'); } }
}
function tit(w: W, c: A, dt: number): void {   // a small band goes from tree to tree, never far from each other
  if (off(w, c, dt)) return; M.clock(c, dt); look(w, c); const g = c.g ?? (w.tits ??= {}), T = ['bough', 'moss', 'roof']; if (g.mid === undefined) g.mid = part(w, c);
  if (g.by !== w.t) { g.by = w.t; if ((g.wait = (g.wait ?? 20) - dt) < 0) { g.wait = rd(w, 16, 34); g.mid = spot(w, ['bough'], undefined, g.mid, 900)?.x ?? g.mid; for (const o of kin(w, 'tit')) o.t = rd(w, 0, 1.6); saw(w, 'the tits move on'); } }
  if (!c.at && !c.to) { const s = spot(w, T, undefined, g.mid, 420) ?? seat(w, ['moss'], undefined, g.mid, 900), dx = FLAT.has(s.tag) ? rd(w, -40, 40) : 0; c.t = rd(w, 4, 14); if (w.t < 1) { c.at = s; c.x = s.x + dx; M.foot(c, footAt(w, c, s)); } else { c.to = s; c.off = dx; } } sitOrGo(w, c, dt, { tags: () => T, stay: [6, 18], near: 420, mid: g.mid });
}
function woodpecker(w: W, c: A, dt: number): void {
  M.clock(c, dt); look(w, c); const at = (i: number): [number, number] => { const [x, y] = FACES[i]!; return [X(x), Math.round(w.H * y)]; }; start(c, () => { c.f = kin(w, 'woodpecker').indexOf(c) * 4; [c.x, c.y] = at(c.f); c.sits = true; c.t = rd(w, 4, 14); }); const [x, y] = at(c.f), d = FACES[c.f]![2];
  if (c.sits) { c.vx = c.vy = 0; c.dir = d; c.x = x - d * 5; c.y = y + Math.sin(c.climb ?? 0) * 24; if (M.asleep(w, c)) { c.pose = 'sleep'; c.mode = 'sleep'; return; } if (c.foe || c.t <= 0) { c.sits = false; const l = FACES.map((_, i) => i).filter((i) => i !== c.f && !kin(w, 'woodpecker').some((o) => o.f === i)); c.f = one(w, l.filter((i) => Math.abs(X(FACES[i]![0]) - c.x) < 1500).length ? l.filter((i) => Math.abs(X(FACES[i]![0]) - c.x) < 1500) : l); c.foe = null; return; } c.drum = (c.drum ?? 1) - dt; if (c.drum < -1.1) { c.drum = rd(w, 0.8, 3.5); c.climb = (c.climb ?? 0) + rd(w, 0.2, 0.9); } const hit = c.drum < 0; c.pose = hit ? 'peck' : 'sit'; c.mode = hit ? 'peck' : 'perch'; if (hit && !c.told) { c.told = true; saw(w, 'the woodpecker drums'); } if (!hit) c.told = false; return; }
  M.wings(c); c.mode = 'fly'; if (M.fly(c, x - d * 5, y - (Math.abs(x - c.x) > 160 ? 50 : 0), S(c), dt, Math.hypot(x - c.x, y - c.y) < 200)) { c.sits = true; c.t = rd(w, 10, 26); c.climb = 0; }
}
function raven(w: W, c: A, dt: number): void {   // they know when the market looks the other way
  M.clock(c, dt); look(w, c); const T = c.theft; if (T) { if (T.st === 'go') { M.wings(c); c.mode = 'hunt'; const x = X(T.x), y = level('ground').y(w, x) - 34; if (M.fly(c, x, y, S(c), dt, true)) { T.st = 'off'; c.holds = T.what; c.to = spot(w, ['bough', 'pole'], undefined, c.x, 1200) ?? seat(w, ['bough']); c.at = null; c.via = [c.x + 80, c.y - 90]; saw(w, 'a raven steals from the market'); const b = folkNear(w, x, 160, 'seller') ?? folkNear(w, x, 160, 'baker'); if (b) sound(b, '!', 2.5); } return; } if (c.at) { c.theft = null; c.holds = null; c.t = 12; c.doing = 'eat'; c.act = 6; } }
  else if (c.cool <= 0 && !quiet(w) && c.at && !M.asleep(w, c) && w.rnd() < dt * 0.014 && !kin(w, 'raven').some((o) => o.theft)) { const s = [{ x: 1268, what: 'berries' }, { x: 846, what: 'loaf' }].reduce((a, b) => (Math.abs(X(b.x) - c.x) < Math.abs(X(a.x) - c.x) ? b : a)); if (Math.abs(X(s.x) - c.x) < 1300) { c.theft = { st: 'go', ...s }; c.at = null; c.cool = 80; return; } }
  const e = c.mob; if (e) { if (e.dead || e.at || (c.mobT -= dt) <= 0) c.mob = null; else { M.fly(c, e.x - e.dir * 24, e.y - 20 + Math.sin(c.ph * 4) * 12, S(c) * 1.2, dt); M.wings(c); c.mode = 'mob'; return; } } else if (c.at && c.cool <= 0 && w.rnd() < dt * 0.4) { const q = M.near(w, c, 330, (o) => o.sp === 'owl' && !o.at); if (q) { c.mob = q; c.mobT = rd(w, 5, 9); c.at = null; c.to = seat(w, ['bough']); c.cool = 40; saw(w, 'ravens chase the owl'); return; } }
  sitOrGo(w, c, dt, { tags: (q, a) => (M.asleep(q, a) ? ['bough'] : ['bough', 'moss', 'stone', 'roof', 'moss']), stay: [8, 24], near: 1400 });
}
function heron(w: W, c: A, dt: number): void {   // it stands in the shallow water, it stands, it strikes; now and then there is a fish in its beak
  M.clock(c, dt); look(w, c); if (c.at && !M.asleep(w, { ...c, S: { wakes: [4, 23] } })) { if (c.cool <= 0 && !quiet(w)) { c.cool = rd(w, 14, 40); c.strike = 0.7; ring(w, c.x + c.dir * 16, c.fy); if (w.rnd() < 0.4) { c.holds = 'minnow'; c.gulp = 3.5; saw(w, 'the heron has a fish'); } } if (c.strike > 0) { c.strike -= dt; c.vx = 0; c.pose = 'eat'; c.mode = 'hunt'; M.foot(c, footAt(w, c, c.at)); return; } c.gulp -= dt; if (!(c.gulp > 0)) c.holds = null; }
  sitOrGo(w, c, dt, { tags: () => ['shallow'], stay: [60, 150] }); if (c.at && c.pose === 'eat') c.pose = 'sit';
}
function owl(w: W, c: A, dt: number): void {   // by day it sleeps on its bough; by night it calls, and goes from bough to bough without a sound
  M.clock(c, dt); const asleep = M.asleep(w, c); if (!c.at && !c.to) { const i = kin(w, 'owl').indexOf(c) % 2; c.at = spot(w, ['bough'], undefined, [1740, 3840][i], 200) ?? seat(w, ['bough']); c.x = c.at.x; c.t = rd(w, 20, 50); }
  if (c.at) { c.vx = c.vy = 0; c.still = true; c.mode = asleep ? 'sleep' : 'perch'; c.pose = asleep ? 'sleep' : 'sit'; M.foot(c, c.at.y); if (asleep) return; if (w.rnd() < dt * 0.2) c.dir = -c.dir; if (w.rnd() < dt * 0.04) { sound(c, '♩', 1.8); const o = kin(w, 'owl').find((q) => q !== c && q.at); if (o && w.rnd() < 0.5) { sound(o, '♩', 2.4); saw(w, 'owls call from tree to tree'); } } if (c.t <= 0) { c.to = spot(w, ['bough'], c.at, c.x, 1300) ?? seat(w, ['bough']); c.at = null; c.still = false; } return; }
  const s: Spot = c.to; M.wings(c); c.mode = 'fly'; const d = Math.hypot(s.x - c.x, s.y - c.y); if (M.fly(c, s.x, s.y - M.half(c) - (d > 240 ? 40 : 0), S(c), dt, d < 200)) { c.at = s; c.to = null; c.t = rd(w, 20, 60); }
}

// ---- the small ones that flutter and glow
const comes = (o: A): boolean => Math.abs(o.vx) > 9 && (o.S.folk || ['robin', 'raven', 'owl', 'squirrel', 'heron', 'dragonfly'].includes(o.sp));
function butterfly(w: W, c: A, dt: number): void { if (c.born !== undefined && hidden(w, c)) { M.clock(c, dt); return; } luna(w, c, dt); }   // the blue ones of the day go from cap to cap as the pale ones do by night
function luna(w: W, c: A, dt: number): void {
  M.clock(c, dt); if (c.born !== undefined && startle(w, c, dt, M, comes)) return; start(c, () => { c.f = c.seed % 24; [c.x, c.y] = flower(w, c.f); c.t = rd(w, 0, 6); }); const [x, y] = flower(w, c.f); if (c.sitting) { c.vx = c.vy = 0; c.mode = 'graze'; c.ph -= dt * 0.8; c.x = x; c.y = y - 5; if (c.t <= 0 || w.t - (c.scared ?? -9) < 0.3) { c.sitting = false; const near = Array.from({ length: 24 }, (_, i) => i).sort((p, q) => Math.abs(flower(w, p)[0] - x) - Math.abs(flower(w, q)[0] - x)); c.f = w.rnd() < 0.8 ? near[1 + Math.floor(w.rnd() * 4)]! : one(w, near); } return; }
  const d = Math.abs(x - c.x); M.fly(c, x + Math.sin(c.ph * 1.1 + c.seed) * 26, y - 8 - Math.min(50, d * 0.25) + Math.sin(c.ph * 4 + c.seed) * 34, S(c) * (1.2 + Math.sin(c.ph * 3) * 0.5), dt); c.mode = 'roam'; if (d < 34 && Math.abs(c.y - y) < 44 && w.rnd() < dt * 2) { c.sitting = true; c.t = rd(w, 2, 7); c.dir = w.rnd() < 0.5 ? 1 : -1; }
}
function dragonfly(w: W, c: A, dt: number): void {   // over the pond: it darts, and stands in the air
  M.clock(c, dt); const [x0, y0] = inPond(w, kin(w, 'dragonfly').indexOf(c) % 2 ? 0.45 : -0.45, -0.4); start(c, () => { c.x = x0; c.y = y0 - 40; }); if (hidden(w, c)) return; c.wait -= dt;
  if (c.wait > 0) { c.vx *= 0.9; c.vy *= 0.9; c.x += c.vx * dt; c.y += Math.sin(c.ph * 9) * 0.3; c.mode = 'hover'; return; } if (!c.aim) c.aim = [x0 + rd(w, -150, 150), y0 - rd(w, 0, 80)]; const [x, y] = c.aim; M.fly(c, x, y, S(c), dt); c.mode = 'fly'; if (Math.hypot(x - c.x, y - c.y) < 32) { c.aim = null; c.wait = rd(w, 1, 4); }
}
function firefly(w: W, c: A, dt: number): void {   // one swarm. It goes slowly along the wood, from the stream to the clearing and back; each has its own beat, until one evening they find a common one (w.beat)
  M.clock(c, dt); if (hidden(w, c)) return; const i = kin(w, 'firefly').indexOf(c), mid = 2240 - Math.cos(w.t * TAU / 900) * 720, a = c.ph * 0.5 + i * 2.1, x = mid + (i - 3.5) * 44 + Math.cos(a) * 46 + Math.sin(a * 0.37) * 40, y = level('ground').y(w, mid) - 24 - (i * 37 % 90) + Math.sin(a * 1.4) * 22; if (c.fresh || c.born === undefined) { c.born = 1; c.fresh = false; c.x = x; c.y = y; } c.vx = clamp((x - c.x) / Math.max(dt, 1e-3), -60, 60); c.vy = clamp((y - c.y) / Math.max(dt, 1e-3), -60, 60); c.x = x; c.y = y;
  const b = w.beat ?? 0; c.lit = Math.max(0, Math.sin(c.ph * 1.6 + c.seed)) * (1 - b) + b * Math.max(0, Math.sin(((w.beatAt ?? 0) - Math.abs(c.x - w.cam - w.W / 2) / 2600) * TAU)) ** 1.5; c.mode = 'glow';
}
function wisp(w: W, c: A, dt: number): void {   // it goes ahead of whoever has a lantern, and is out when one comes too near
  M.clock(c, dt); start(c, () => { c.x = 420 + rd(w, -90, 90); c.y = w.H * 0.6; c.home = c.x; }); if (c.gone) { if (c.t <= 0) { c.gone = false; c.x = c.home + rd(w, -240, 240); } return; } c.eye2 = (c.eye2 ?? 0) - dt; if (c.eye2 <= 0) { c.eye2 = 0.4; const o = M.near(w, c, 420, (q) => q.glow && q.S.folk); c.led = o; if (o && !c.told) { c.told = true; saw(w, 'a wisp goes ahead of a lantern'); } if (!o) c.told = false; if (o && Math.hypot(o.x - c.x, o.y - c.y) < 60) { c.gone = true; c.t = rd(w, 6, 14); c.vx = c.vy = 0; saw(w, 'the wisp is out'); return; } } const o = c.led, gx = o && !o.gone ? o.x + (o.dir || 1) * 150 : c.home + Math.sin(c.ph * 0.17 + c.seed) * 280, gy = (o && !o.gone ? o.y - 26 : w.H * 0.62) + Math.sin(c.ph * 1.1) * 18; M.fly(c, gx, gy, S(c) * (o ? 1.8 : 1), dt); c.mode = 'drift';
}
function bat(w: W, c: A, dt: number): void {   // never still: to and fro under the crowns
  if (off(w, c, dt)) return; M.clock(c, dt); if (c.t <= 0 || Math.hypot(c.tx - c.x, c.ty - c.y) < 50) { const [a, b] = c.S.at[0]; c.tx = clamp(w.rnd() < 0.3 ? rd(w, a, b) : c.x + rd(w, -500, 500), a, b); c.ty = w.H * rd(w, 0.16, 0.6); c.t = rd(w, 1.5, 4); } M.fly(c, c.tx + Math.sin(c.ph * 4.1 + c.seed) * 90, c.ty + Math.sin(c.ph * 5.7) * 60, S(c), dt); c.mode = 'fly';
}
function moth(w: W, c: A, dt: number): void {   // round the lamps and the caps
  if (off(w, c, dt)) return; M.clock(c, dt); const l = lampsOf(w), n = l.length, at = (i: number): [number, number] => (i < n ? l[i]! : flower(w, i)), all = Array.from({ length: n * 3 }, (_, i) => i); start(c, () => { const by = part(w, c), d = (i: number): number => Math.abs(at(i)[0] - by); c.lamp = all.slice().sort((p, q) => d(p) - d(q))[c.seed % 3]; c.t = rd(w, 10, 30); if (w.t < 1) [c.x, c.y] = at(c.lamp); }); if (startle(w, c, dt, M, (o) => o.sp === 'bat' || o.sp === 'owl')) return;
  if (c.t <= 0) { c.t = rd(w, 14, 40); c.lamp = one(w, all.filter((i) => Math.abs(at(i)[0] - c.x) < 700).concat(c.lamp)); } const [x, y] = at(c.lamp), a = c.ph * 2.3 + c.seed; M.fly(c, x + Math.cos(a) * (18 + c.seed % 18), y + Math.sin(a * 1.7) * 20, S(c), dt); c.mode = 'dance';
}
function midge(w: W, c: A, dt: number): void {   // one swarm of them over the pond; it comes and goes as one
  M.clock(c, dt); const g = c.g ?? (w.midges ??= {}), ends = over(w, c), [px, y] = inPond(w, -0.1, -0.2); g.mid ??= w.t < 1 ? px : c.x; if (g.by !== w.t) { g.by = w.t; const to = ends ? g.mid < w.cam + w.W / 2 ? w.cam - 400 : w.cam + w.W + 400 : px + Math.sin(w.t * 0.13) * 120; g.mid += clamp(to - g.mid, -60 * dt, 60 * dt); } if (ends) c.until = Math.min(c.until, w.t - 1);
  const a = c.ph * (1.7 + (c.seed % 7) * 0.2) + c.seed, x = g.mid + Math.cos(a) * (14 + c.seed % 17) + Math.sin(a * 2.7) * 9, v = y - 66 + Math.sin(w.t * 0.2) * 16 + Math.sin(a * 1.3) * (10 + c.seed % 13), k = Math.max(dt, 1e-3); c.vx = clamp((x - c.x) / k, -90, 90); c.vy = clamp((v - c.y) / k, -90, 90); c.x = x; c.y = v; c.mode = 'dance';
}
function ladybird(w: W, c: A, dt: number): void {   // on a cap, and now and then over to the next one
  if (c.gone && c.x < 0) return; if (off(w, c, dt)) return; start(c, () => { c.cap = capNear(w, part(w, c))[0]; c.u = rd(w, -0.5, 0.5); c.tu = c.u; if (w.t > 1) { c.air = true; c.y = w.H * 0.45; } });
  if (c.air) { M.clock(c, dt); const [x, y] = capTop(w, c.cap, c.u); c.mode = 'fly'; if (M.fly(c, x, y + Math.sin(c.ph * 6) * 5, 56, dt, true)) { c.air = false; c.vx = c.vy = 0; } return; }
  onCap(w, c, dt, 0.85); if (!quiet(w) && w.rnd() < dt * 0.03) { c.cap = one(w, capNear(w, c.x).slice(1, 4)); c.air = true; }
}
function onCap(w: W, c: A, dt: number, wander: number): void { M.clock(c, dt); start(c, () => { c.cap = kin(w, 'caterpillar').indexOf(c) % 2 ? 12 : 0; c.u = rd(w, -0.7, 0.7); c.tu = c.u; }); if (c.t <= 0) { c.t = rd(w, 3, 10); c.tu = w.rnd() < 0.6 ? rd(w, -wander, wander) : c.u; } const d = c.tu - c.u, go = Math.abs(d) > 0.02; if (go) { c.u += Math.sign(d) * S(c) * dt / 70; c.dir = Math.sign(d); } const [x, y] = capTop(w, c.cap, c.u); c.vx = go ? c.dir * S(c) : 0; c.vy = 0; c.x = x; M.foot(c, y + 5); c.mode = go ? 'roam' : 'graze'; M.pose(c, ''); }
const caterpillar = (w: W, c: A, dt: number): void => { onCap(w, c, dt, 0.7); if (c.mode === 'graze') { c.ph -= dt * 0.55; c.hunger = Math.max(0, c.hunger - dt * 0.05); } };
function spider(w: W, c: A, dt: number): void {   // at home in its web; now and then it mends a thread
  M.clock(c, dt); start(c, () => { c.web = kin(w, 'spider').indexOf(c); }); const [x, y, r] = webAt(w, c.web), go = Math.sin(c.ph * 0.4 + c.seed) > 0.5, a = 0.6 + Math.sin(c.ph * 0.13 + c.seed) * 0.4, d = r * (0.6 + Math.sin(c.ph * 0.11 + c.seed * 2) * 0.2), k = c.set ? Math.min(1, dt * 1.2) : 1; c.set = true;
  if (go || k === 1) { c.x += (x + Math.cos(a) * d - c.x) * k; c.y += (y + Math.sin(a) * d - c.y) * k; } c.vx = go ? 6 : 0; c.vy = 0; c.mode = go ? 'weave' : 'rest';
}
const all: Record<string, (w: W, c: A, dt: number) => void> = { doe, fawn, stag, fox, hedgehog, hare, squirrel, frog, duck, songbird, woodpecker, raven, heron, owl, butterfly, luna, dragonfly, firefly, wisp, caterpillar, spider,
  boar, piglet, wolf, badger, marten, otter, mouse, toad, newt, snail, stagbeetle, ant, courier, tit, bat, moth, midge, ladybird };
// A perch is where it is for one height of the window; when that changes, who sits there sits on the same one in its new place.
const again = (w: W, c: A): void => { if (c.high === w.H) return; c.high = w.H; for (const k of ['at', 'to']) if (c[k]) { const s = spotsOf(w).find((q) => q.id === c[k].id); if (s) { c[k] = s; if (k === 'at') M.foot(c, footAt(w, c, s)); } } };
// Who flies says when it has something under it (c.on): a perch, a trunk, the water, a web.
export const brains = Object.fromEntries(Object.entries(all).map(([k, b]) => [k, shell((w, c, dt) => { again(w, c); b(w, c, dt); if (c.S.space === 'air') c.on = c.at || c.wet || c.sits || c.sp === 'spider' ? 'seat' : null; if (w.hush > 0.5) c.bubble = ''; }, M.art)]));
