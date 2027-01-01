// Sky islands, those who live there: the rows of the cast, and how each kind thinks. Few of each, and each where it belongs: who walks is on an island, who flies is on the wing, or it sits on a bough, a nest, a stone or a roof that one can see.
// The common ways to walk, jump and fly are in islands-mind.ts.
import { WORK_AT, clamp, eat } from '../core.ts';
import type { Cast } from '../realm.ts';
import { art } from './islands-cast.ts';
import { FLOWERS, POOL, SPOTS, flower, hops, level, links, onGround, onRoof, poolY, roofAt, span, spotOf, under, yard, type Spot } from './islands-places.ts';
import { Mind, bout, kin, one, rd, saw, shell, sound, startle, type Habit, type Own } from './islands-mind.ts';

type W = any; type A = any; type Brain = (w: W, c: A, dt: number) => void;
export const M = new Mind({ span, yard, y: (w, id, x) => level(id).y(w, x), hops, next: (id) => links.flatMap((l) => (l.how !== 'jump' || l.to === 'fold' ? [] : l.from === id ? [l.to] : l.to === id ? [l.from] : [])) }, art);
const day: [number, number] = [5.4, 20.6];

// ---- the cast. homes: the island each one of them lives on, and where; shy: whom they run from
export const K = (o: Record<string, unknown>) => ({ body: 'sprite', px: 2, space: 'air', home: 0, mind: 2, v: 30, turn: 3, sense: 120, r: 14, eats: [], bite: 0.4, hungry: 0.005, breed: 0, min: 1, cap: o.min ?? 1, dot: '#F2E6D8', ...o });
const walks = (homes: [string, number][], o: Record<string, unknown>) => K({ space: 'floor', homes, min: homes.length, yard: true, ...o });
const rows: Cast = {
  goat: walks([['rock2', 840], ['rock4', 1120]], { v: 34, sense: 150, r: 22, wakes: [5, 21.5], dot: '#F2D9C0' }),
  sheep: walks([['fold', 1300], ['fold', 1376], ['lone', 300], ['ground', 3600], ['ground', 3790]], { shy: ['dog'], v: 20, sense: 110, r: 20, wakes: [5.5, 21] }),
  lamb: walks([['lone', 330], ['lone', 270]], { v: 34, wakes: [6, 20.5] }),
  cow: walks([['pasture', 3120], ['pasture', 3240]], { v: 13, r: 28, wakes: [5, 21] }),
  dog: walks([['fold', 1236]], { v: 62, mind: 4, sense: 300, r: 20, wakes: [5, 22.5] }),
  cat: walks([['ground', 2400]], { v: 30, mind: 4, sense: 210, r: 16 }),
  hen: walks([['ground', 3170], ['ground', 3210], ['ground', 3290]], { shy: ['fox'], v: 22, sense: 150, r: 12, wakes: day }),
  chick: walks([['ground', 3185], ['ground', 3195]], { shy: ['fox'], v: 34, mind: 0, sense: 100, r: 7, wakes: day }),
  duck: K({ min: 2, r: 14, dot: '#7A9A5C' }),
  stork: K({ min: 2, v: 66, mind: 3, r: 20, turn: 2.2 }),
  eagle: K({ rests: ['rock'], v: 74, mind: 4, r: 22, turn: 1.7, wakes: day }),
  owl: K({ v: 58, mind: 3, r: 16, turn: 2, wakes: [19, 6.4] }),
  pigeon: K({ min: 6, rests: ['roof'], v: 104, r: 12, turn: 3.4, wakes: [5, 21], dot: '#C9C2D8' }),
  swallow: K({ min: 8, flock: true, wild: true, gait: 'burst', zone: [0.06, 0.5], v: 96, turn: 3.6, mind: 1, sense: 210, r: 8, beat: 9, wakes: day }),
  butterfly: K({ min: 6, hovers: true, home: 1, v: 26, turn: 4, mind: 0, sense: 60, r: 7, wakes: [6.4, 19.8], dot: '#F29AAE' }),
  bee: K({ min: 6, hovers: true, v: 62, turn: 6, mind: 0, sense: 0, r: 5, wakes: [6, 19.6], dot: '#FFC04F' }),
  firefly: K({ min: 14, hovers: true, v: 12, mind: 0, sense: 0, r: 4, wakes: [19.2, 4.8], dot: '#FFE28C' }),
  dragon: K({ v: 82, turn: 2, mind: 5, r: 24, home: 1, dot: '#4E7F8C' }),
};
export const cast: Cast = Object.fromEntries(Object.entries(rows).map(([k, S]) => [k, { ...S, art: k, brain: k }]));

// ---- on foot
export const quiet = (w: W): boolean => w.calm || w.work > WORK_AT, hourOf = (w: W): number => w.hour ?? 12, avg = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
// Each has a home of its own. Who is born later comes to a free one that nobody looks at, and waits until there is one.
function born(w: W, c: A): boolean {
  if (c.set) return true;
  const homes: [string, number][] = c.S.homes, had = kin(w, c.sp).filter((o) => o.set).map((o) => o.nr), nr = homes.findIndex(([, x], i) => !had.includes(i) && (w.t < 1 || x < w.cam - 60 || x > w.cam + w.W + 60));
  c.gone = nr < 0; c.vx = c.vy = 0; if (c.gone) return false;
  const [on, x] = homes[nr]!, [a, b] = yard(on, x); Object.assign(c, { set: true, nr, on, home: x, x: clamp(x + rd(w, -20, 20), a + 16, b - 16) }); M.foot(c, level(on).y(w, c.x)); return true;
}
const walk = (h: Omit<Habit, 'art'>): Brain => { const habit = { ...h, art }; return (w, c, dt) => { if (born(w, c)) M.walker(w, c, dt, habit); }; };

const goat = walk({ jumps: true, range: 40, days: [['eat', 5, 5, 12], ['walk', 3, 4, 9], ['still', 2, 2, 5], ['sit', 1, 8, 16], ['cross', 1.3, 1, 1]], own: (w, c, dt, m) => {
  c.home = avg(span(c.on)); return bout(w, c, dt, m, { name: 'two goats butt heads', wide: 1, near: 90, often: 0.12, rest: [25, 60], poses: ['', 'run', 'still'] });   // home is the rock it stands on
} });
const sheep = walk({ range: 40, run: 2.4, days: [['eat', 6, 6, 14], ['walk', 2.5, 4, 8], ['still', 1.5, 2, 5], ['sit', 1, 8, 20]] });
export const skips: Own = (w, c, dt, m) => {   // a young one, now and then
  if (!(c.skip > 0)) { if (!m.asleep(w, c) && w.rnd() < dt * 0.08) c.skip = 1.2; return false; } c.skip -= dt; m.pose(c, 'run'); c.mode = 'play'; m.go(w, c, c.dir * 34, dt); return true;
};
const lamb = walk({ follow: 'sheep', gap: 26, range: 50, days: [['still', 2, 1, 3], ['walk', 2, 2, 5], ['eat', 2, 3, 7], ['sit', 1, 5, 9]], own: skips });
const cow = walk({ range: 24, days: [['eat', 7, 10, 22], ['walk', 2, 5, 12], ['still', 2, 4, 9], ['sit', 1.4, 18, 40]], own: (w, c, dt, m) => {   // when the dairy maid is there to milk, the nearer cow comes to her
  const o = kin(w, 'dairy')[0]; if (o?.mode !== 'milk' || o.on !== c.on || kin(w, 'cow').some((q) => Math.abs(q.x - o.x) < Math.abs(c.x - o.x))) { c.told = false; return false; }
  const [a, b] = span(c.on), dx = clamp(o.x + o.dir * 44, a + 16, b - 16) - c.x; if (Math.abs(dx) > 6) { m.go(w, c, Math.sign(dx) * c.S.v * 1.6, dt); c.mode = 'roam'; m.pose(c, ''); return true; }
  c.vx = 0; c.mode = 'milked'; m.pose(c, 'still'); if (!c.told) { c.told = true; saw(w, 'a cow is milked'); } return true;
} });
const dog = walk({ range: 24, run: 2, days: [['walk', 2, 3, 6], ['still', 2, 2, 5], ['sit', 4, 10, 22], ['sleep', 1, 12, 24]], own: (w, c, dt, m) => {   // it lies by the shed, and brings the sheep together when one strays
  if (!c.job && c.cool <= 0 && !m.asleep(w, c)) { c.cool = 1; const flock = kin(w, 'sheep').filter((o) => o.on === c.on && o.mode !== 'sleep'), mid = avg(flock.map((o) => o.x)), far = flock.find((o) => Math.abs(o.x - mid) > 52); if (far) { c.job = { o: far, mid, t: 7 }; saw(w, 'the dog brings the sheep together'); } }
  const j = c.job; if (!j) return false; const dx = j.o.x + Math.sign(j.o.x - j.mid) * 46 - c.x; m.go(w, c, clamp(dx * 2.4, -1, 1) * c.S.v * 1.7, dt); c.mode = 'herd'; m.pose(c, Math.abs(c.vx) > 20 ? 'run' : 'still');
  if ((j.t -= dt) <= 0 || Math.abs(j.o.x - j.mid) < 24) { c.job = null; c.cool = rd(w, 20, 50); } return true;
} });
// The cat owns the roof of the bakery: it goes up over the eave and sleeps there in the sun. Down in the street it creeps up to a butterfly, jumps, and never gets it.
const cat = walk({ range: 150, run: 2.6, days: [['walk', 4, 4, 9], ['sit', 3, 6, 14], ['sleep', 2, 14, 30], ['still', 1, 2, 4]], own: (w, c, dt, m) => {
  const h = c.stalk, foot = 2288, eave = roofAt(w, 'bakeroof', -0.9);
  if (h) {
    const dx = h.o.x - c.x, d = Math.abs(dx); if (h.o.gone || (h.t -= dt) <= 0) { c.stalk = null; c.cool = rd(w, 8, 20); return false; }
    if (d < 46) { const [a, b] = yard('ground', c.x), x = clamp(h.o.x, a + 14, b - 14); m.hop(c, [[c.x, c.fy], [x, m.g.y(w, 'ground', x)]], 'ground', clamp(c.y - h.o.y + 10, 14, 60)); h.o.scared = w.t; c.stalk = null; c.cool = rd(w, 20, 50); saw(w, 'the cat jumps at a butterfly'); return true; }
    m.go(w, c, Math.sign(dx) * c.S.v * (d > 160 ? 1.1 : 0.45), dt); c.mode = 'hunt'; m.pose(c, d > 160 || Math.sin(c.ph * 3) > 0 ? '' : 'still'); return true;
  }
  if (c.climb) { const dx = foot - c.x; if (Math.abs(dx) > 8) { m.go(w, c, Math.sign(dx) * c.S.v, dt); c.mode = 'roam'; m.pose(c, ''); return true; } c.climb = false; c.cool = rd(w, 30, 70); m.hop(c, [[c.x, c.fy], eave, roofAt(w, 'bakeroof', 0)], 'bakeroof', 16); saw(w, 'the cat climbs its roof'); return true; }
  if (c.cool > 0) return false;
  if (c.on === 'bakeroof') { if (w.rnd() > dt * 0.05) return false; c.cool = rd(w, 20, 50); m.hop(c, [[c.x, c.fy], eave, [foot, m.g.y(w, 'ground', foot)]], 'ground', 10); return true; }
  if (w.rnd() < dt * 0.06) { c.climb = true; return true; }
  const o = w.rnd() < dt * 0.6 ? m.near(w, c, c.S.sense, (q) => q.sp === 'butterfly' && Math.abs(q.y - c.y) < 90) : null; if (o) c.stalk = { o, t: 9 }; return !!o;
} });
const pecks: Habit['own'] = (w, c, dt, m) => {   // a grain on the ground near by is soon found
  const f = c.crumb; if (!f) { if (w.rnd() < dt * 0.8) c.crumb = w.food.find((q: A) => q.sink && Math.abs(q.x - c.x) < 120 && Math.abs(q.y - c.fy) < 26) ?? null; return false; }
  const dx = f.x - c.x; if (!w.food.includes(f) || Math.abs(dx) < 10) { if (w.food.includes(f)) eat(w, c, f); c.crumb = null; return false; }
  m.go(w, c, Math.sign(dx) * c.S.v * 1.8, dt, yard(c.on, c.home)); c.mode = 'graze'; c.pose = 'walk'; return true;
};
const hen = walk({ fowl: true, range: 120, run: 2.6, days: [['eat', 6, 3, 7], ['walk', 5, 2, 6], ['still', 1, 1, 2], ['sit', 1, 6, 12]], own: pecks });
const chick = walk({ follow: 'hen', gap: 16, range: 40, run: 2, days: [['walk', 4, 1, 3], ['still', 2, 0.5, 2]] });

// ---- who flies from place to place, and sits. c.at: where it sits; c.to: where it flies to, and c.way what it passes first: a point, and what it does there
export const free = (w: W, c: A, ...tags: string[]): Spot[] => SPOTS.filter((s) => tags.includes(s.tag) && s !== c.at && !w.list.some((o: A) => o !== c && (o.at === s || o.to === s)));
const settle = (w: W, c: A, s: Spot, off = 0): void => { c.at = s; c.off = off; c.x = s.x + off; c.t = rd(w, 6, 30); };
export const goes = (c: A, s: Spot, off = 0, way: [number, number, (() => void)?][] = []): void => { c.to = s; c.at = null; c.off = off; c.way = way; };
export function sits(w: W, c: A, dt: number, late: boolean): boolean {   // one step of it; true while it sits. late: it sleeps there
  const s: Spot = c.at ?? c.to, y = (): number => (s.on ? level(s.on).y(w, c.x) : s.y(w));
  if (!c.at) {
    c.on = null; c.mode = 'fly'; M.wings(c); const p = c.way[0]; if (p) { if (M.fly(c, p[0], p[1], c.S.v, dt)) { c.way.shift(); p[2]?.(); } return false; }
    const x = s.x + c.off, ty = s.y(w) - M.half(c), far = Math.hypot(x - c.x, ty - c.y); if (!M.fly(c, x, far > 200 ? Math.max(46, ty - Math.min(180, far * 0.2)) : ty, c.S.v, dt, far < 200)) return false;   // high on a long way
    c.at = s; c.to = null; c.t = rd(w, 15, 45); c.act = 0;
  }
  c.on = s.on ?? s.id; c.vx = c.vy = 0; c.act = (c.act ?? 0) - dt;
  if (c.act <= 0) { const r = s.on ? w.rnd() : 1; c.act = rd(w, 1.5, 5); c.doing = r < 0.4 ? 'eat' : r < 0.65 ? 'walk' : 'sit'; if (w.rnd() < 0.3) c.dir = -c.dir; }
  if (!late && c.doing === 'walk') { const [a, b] = yard(s.on!, s.x), x = c.x + c.dir * 12 * dt, wide = c.sp === 'pigeon' ? 10 : 40; c.vx = c.dir * 12; c.x = clamp(x, Math.max(a + 14, s.x - wide), Math.min(b - 14, s.x + wide)); if (c.x !== x) c.dir = -c.dir; }
  const pose = late ? 'sleep' : c.doing; c.mode = pose === 'walk' ? 'roam' : pose === 'eat' ? 'graze' : pose === 'sit' ? 'perch' : 'sleep'; M.pose(c, pose); M.foot(c, y()); return true;
}

// Ducks never leave the pond, each in its own half.
function duck(w: W, c: A, dt: number): void {
  M.clock(c, dt); const i = kin(w, 'duck').indexOf(c), a = POOL[0] + 14 + i * 28, hour = hourOf(w); if (c.goal === undefined) c.goal = c.x = a + rd(w, 0, 16);
  c.act = (c.act ?? 0) - dt; if (c.act <= 0) { c.act = rd(w, 1.5, 4.5); c.dab = w.rnd() < 0.4; c.goal = a + rd(w, 0, 16); }
  c.mode = hour > 21.5 || hour < 5 ? 'sleep' : c.dab ? 'graze' : 'roam'; c.vx = c.mode === 'roam' ? clamp(c.goal - c.x, -9, 9) : 0; c.x += c.vx * dt; if (Math.abs(c.vx) > 2) c.dir = Math.sign(c.vx);
  M.pose(c, c.mode === 'sleep' ? 'sleep' : c.dab ? 'eat' : 'sit'); M.foot(c, poolY(w) + Math.sin(c.ph * 1.7 + i) * 0.8);
}
// The storks have their nest on the top of the oak. One stays on it while the other walks in the grass; when that one comes home they clatter, and then it is the other's turn.
function stork(w: W, c: A, dt: number): void {
  M.clock(c, dt); const all = kin(w, 'stork'), i = all.indexOf(c), mate = all[1 - i], nest = spotOf('nest'), side = i ? 12 : -12, hour = hourOf(w), late = hour > 20.4 || hour < 5.4;
  if (!c.at && !c.to) { if (i && !late) settle(w, c, one(w, free(w, c, 'grass')) ?? nest); else settle(w, c, nest, side); }
  if (!sits(w, c, dt, late && c.at === nest)) return;
  if (c.at !== nest) { if (late || c.t <= 0) goes(c, nest, side); return; }
  const both = mate?.at === nest; c.dir = -Math.sign(side); if (late) return;
  if (!both) c.met = false; else if (!c.met) { c.met = true; c.clap = 2.2; c.t = Math.max(c.t, 8); if (!i) { sound(c, '♥', 2); saw(w, 'storks clatter on their nest'); } }
  if (c.clap > 0) { c.clap -= dt; c.mode = 'greet'; M.pose(c, Math.sin(c.ph * 22) > 0 ? 'sit' : 'eat'); M.foot(c, nest.y(w)); }
  else if (both && c.t <= 0 && mate.t > c.t) goes(c, one(w, free(w, c, 'grass', ...(w.rnd() < 0.4 ? ['far'] : []))) ?? nest);
}
// The eagle sits on its rock, goes round over the islands on wide wings for a while, and comes back.
function eagle(w: W, c: A, dt: number): void {
  M.clock(c, dt); const late = M.asleep(w, c), home = spotOf('nest2'), r = c.ring; if (!c.at && !c.to && !r) settle(w, c, home);
  if (r) { r.a += dt * 0.5 * r.s; M.fly(c, r.x + Math.cos(r.a) * 130, w.H * 0.17 + Math.sin(r.a) * 36, c.S.v, dt); M.pose(c, c.y > w.H * 0.3 ? '' : 'glide'); c.mode = 'soar'; c.on = null; if (c.t <= 0 || late) { c.ring = null; goes(c, late ? home : one(w, [home, ...free(w, c, 'stone')])); } return; }
  if (sits(w, c, dt, late) && !late && c.t <= 0) { c.at = null; c.ring = { x: rd(w, 400, 2500), a: rd(w, 0, 6.28), s: w.rnd() < 0.5 ? 1 : -1 }; c.t = rd(w, 30, 60); }
}
// The owl has a hole in the oak. By night it looks out, and then it sits on the boughs and on the stones.
function owl(w: W, c: A, dt: number): void {
  M.clock(c, dt); const day = M.asleep(w, c), hole = spotOf('hole'); if (!c.at && !c.to) settle(w, c, day || w.t > 1 ? hole : one(w, free(w, c, 'bough')) ?? hole);
  c.gone = day && c.at === hole; if (c.gone) { c.t = rd(w, 6, 12); c.vx = c.vy = 0; c.mode = 'hide'; return; }
  if (sits(w, c, dt, false)) { if (day) goes(c, hole); else if (c.t <= 0) goes(c, one(w, free(w, c, 'bough', 'stone')) ?? hole); }
}
// Pigeons are one mind: when one goes up all go up, wheel once over the roofs, and come down together: on the two houses, where they sleep, in the square, or at the wheat.
const DOVES: Spot[][] = [[...[-0.75, -0.2, 0.78].map((u) => onRoof('houseroof', u)), ...[-0.7, 0.1, 0.7].map((u) => onRoof('house2roof', u))], ...[2440, 3090].map((x) => [0, 1, 2, 3, 4, 5].map((i) => onGround('ground', x + (i - 2.5) * 34)))];
function pigeon(w: W, c: A, dt: number): void {
  M.clock(c, dt); const i = kin(w, 'pigeon').indexOf(c), hour = hourOf(w), late = hour < 5 || hour > 20.8, f = (w.doves ??= { k: late ? 0 : 1, n: 0, t: rd(w, 20, 40) }), flock = (k: number): void => { if (k !== f.k) { f.k = k; f.n++; } f.t = rd(w, 35, 80); };
  if (!i) { f.t -= dt; const fed = !late && kin(w, 'elder')[0]?.mode === 'feed'; if (late) { if (f.k) flock(0); } else if (fed) { if (f.k !== 1) saw(w, 'pigeons come to be fed'); if (f.k !== 1 || f.t < 9) flock(1); } else if (f.t <= 0) flock(one(w, [0, 1, 2].filter((k) => k !== f.k))); }
  if (c.at && !late && c.eye <= 0) { c.eye = 0.25; if (M.foe(w, c)) flock((f.k + 1) % 3); }
  const s = DOVES[f.k]![i % 6]!, off = s.on ? (c.seed % 13) - 6 : 0; if (!c.at && !c.to) { c.seen = f.n; settle(w, c, s, off); }
  if (c.at && c.seen !== f.n) { c.late = (c.late ?? (c.seed % 9) / 11) - dt; if (c.late <= 0) { const x = (c.x + s.x) / 2 + i * 9 - 27, y = Math.min(c.y, s.y(w)) - 60 - (i % 3) * 14, d = Math.sign(s.x - c.x) || 1; c.late = undefined; c.seen = f.n; goes(c, s, off, [[x + d * 170, y], [x, Math.max(50, y - 70)], [x - d * 150, y - 10]]); } }
  sits(w, c, dt, late);
}
// Swallows hunt over the roofs in one flock (core.ts leads it), never under the edge of an island; for the night they slip into the gable of the barn.
function swallow(w: W, c: A, dt: number): void {
  const x = 3288, y = level('barnroof').y(w, 0) + 33, ahead = clamp(c.x + c.dir * 150, 60, 4740);
  if (M.asleep(w, c)) { if (!c.gone) { M.clock(c, dt); c.mode = 'fly'; c.gone = M.fly(c, x, y, c.S.v, dt, Math.abs(x - c.x) < 200); } return; }
  if (c.gone) { c.gone = false; c.x = x; c.y = y; } M.shoal(w, c, dt, 44, Math.min(w.H * 0.5, ...[c.x - 60, c.x, c.x + 60, ahead].map((q) => under(w, q) - 24)));
}

// ---- the small ones that flutter, hum and glow
const GARDEN = [14, 12, 7, 2, 13, 17];   // the flowers that each butterfly lives by
function butterfly(w: W, c: A, dt: number): void {
  M.clock(c, dt); if (c.f === undefined) { c.f = c.own = GARDEN[kin(w, 'butterfly').indexOf(c) % 6]!; [c.x, c.y] = flower(w, c.f); c.sitting = true; c.t = rd(w, 1, 6); }
  const [x, y] = flower(w, c.f), hides = M.asleep(w, c) || w.storm > 0.4; if (c.gone && hides) return; c.gone = false;
  if (!hides && startle(w, c, dt, M, (o) => Math.abs(o.vx) > 9 && o.sp !== 'butterfly' && o.sp !== 'bee')) return;
  if (c.sitting) {
    c.vx = c.vy = 0; c.mode = 'graze'; c.ph -= dt * 0.7; c.x = x + (c.seed % 7) - 3; c.y = y - 4; c.gone = hides;
    if (c.t <= 0 || w.t - (c.scared ?? -9) < 0.3) { const home = FLOWERS[c.own]![1], near = FLOWERS.flatMap(([, q], i) => (i !== c.f && Math.abs(q - home) * 3 < 500 ? [i] : [])); c.sitting = false; if (near.length) c.f = one(w, near); c.t = rd(w, 2, 7); } return;
  }
  const d = Math.abs(x - c.x), wob = Math.sin(c.ph * 5 + c.seed) * 46; M.fly(c, x + Math.sin(c.ph * 1.1 + c.seed) * 26, y - 8 - (d > 40 ? Math.min(60, d * 0.3) : 0) + wob, c.S.v * (1.2 + Math.sin(c.ph * 3) * 0.5), dt); c.mode = 'roam';
  if (d < 34 && (hides || c.t <= 0) && Math.abs(c.y - y) < 44) { c.sitting = true; c.t = rd(w, 2, 6); c.dir = w.rnd() < 0.5 ? 1 : -1; }
}
function bee(w: W, c: A, dt: number): void {   // from its hive to the flowers beside, and home
  M.clock(c, dt); const hx = (1430 + (c.seed % 5) * 9) * 3, hy = level('ground').y(w, hx) - 14, stays = M.asleep(w, c) || w.storm > 0.3; if (!c.st) { c.st = 'in'; c.t = rd(w, 0, 8); }
  if (c.st === 'in') { c.x = hx; c.y = hy; c.vx = c.vy = 0; c.mode = 'hide'; c.gone = stays || c.t > 0; if (!c.gone) { c.st = 'out'; c.f = 4 + (c.seed % 2); c.n = 2 + Math.floor(w.rnd() * 4); } return; }
  if (c.st === 'sip') { c.vx = c.vy = 0; c.mode = 'graze'; if (c.t <= 0) { c.st = --c.n > 0 && !stays ? 'out' : 'back'; if (w.rnd() < 0.5) c.f = 9 - c.f; } return; }
  const [fx, fy] = flower(w, c.f), home = c.st === 'back', x = home ? hx : fx + (c.seed % 23) - 11, y = home ? hy : fy; M.fly(c, x, y + Math.sin(c.ph * 17 + c.seed) * 12, c.S.v, dt, true); c.mode = 'fly';
  if (Math.hypot(x - c.x, y - c.y) < 12) { c.st = home ? 'in' : 'sip'; c.t = home ? rd(w, 2, 9) : rd(w, 1, 3); if (!home && w.rnd() < 0.1) saw(w, 'bees at the flowers'); }
}
const GLOW: [string, number][] = [['lone', 250], ['ground', 3640], ['fold', 1290], ['ground', 4420], ['ground', 3120]];
function firefly(w: W, c: A, dt: number): void {   // it comes and goes while it is dark
  M.clock(c, dt); if (c.own === undefined) { c.own = GLOW[kin(w, 'firefly').indexOf(c) % 5]; c.gone = true; } const [id, x] = c.own as [string, number], a = c.ph * 0.5 + c.seed;
  c.lit = Math.max(0, Math.sin(c.ph * 1.6 + c.seed)); if (!c.lit) c.gone = M.asleep(w, c); if (c.gone) return;
  const px = c.x, hx = x + (c.seed % 151) - 75; c.x = hx + Math.cos(a) * 46 + Math.sin(a * 0.37) * 40; c.y = level(id).y(w, hx) - 10 - (c.seed % 60) + Math.sin(a * 1.4) * 22; c.vx = clamp((c.x - px) / Math.max(dt, 1e-3), -50, 50); M.pose(c, c.lit < 0.2 ? 'dim' : ''); c.mode = 'glow';
}

// The small dragon, the one wonder here. It lives on a rock of its own and sleeps there. It flies out over the islands, cannot leave washing alone, and at dusk it helps the lamplighter in its own way.
function dragon(w: W, c: A, dt: number): void {
  M.clock(c, dt); const den = spotOf('perch'), hour = hourOf(w), late = hour < 5 || hour > 22.5; if (!c.at && !c.to) settle(w, c, den);
  if (!sits(w, c, dt, c.at === den && (late || c.t > 20))) return;   // a long rest begins with a nap
  if (c.at !== den) { c.dir = 1; c.mode = 'puff'; if (c.t > 12) c.t = 2.4; else if (c.t <= 0) { saw(w, 'the dragon lights a lamp'); goes(c, den); } return; }
  c.holds = null; if (late || c.t > 0 || quiet(w)) return;
  const high = (): number => w.H * rd(w, 0.12, 0.22), r = w.rnd(); if (hour > 18.2 && hour < 21.8 && r < 0.6) { const s = onGround('ground', one(w, [730, 806, 1006, 1520]) * 3 - 34, 'lamp'); delete s.on; goes(c, s, 0, [[s.x - 500, high()]]); return; }
  const line: [number, number, (() => void)?][] = w.wash?.length > 1 && r < 0.35 ? [[2500, high()], [2928, level('ground').y(w, 2928) - 36, () => { if (!w.wash.length) return; w.wash.pop(); c.holds = 'cloth'; saw(w, 'the dragon steals washing'); const o = kin(w, 'washer')[0]; if (o && !o.gone && Math.abs(o.x - c.x) < 400) sound(o, '!', 2.5); }]] : [];
  goes(c, den, 0, [...line, [rd(w, 1500, 4300), high()], [rd(w, 1000, 2400), high()]]);
}
const minds: Record<string, Brain> = { goat, sheep, lamb, cow, dog, cat, hen, chick, duck, stork, eagle, owl, pigeon, swallow, butterfly, bee, firefly, dragon };
export const brains = Object.fromEntries(Object.entries(minds).map(([k, b]) => [k, shell(b, art)]));
