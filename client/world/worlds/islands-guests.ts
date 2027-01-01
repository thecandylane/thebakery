// Sky islands, the guests: kinds that live here too and are seen now and then, each for some minutes (guest in the cast, visit in land.ts). So there are many kinds and never many animals.
// Who walks comes over the bridges and goes the same way, or it has a hole one can see. Who flies comes out of the sky and leaves through it. The great ones of the open sky pass by far behind the islands, one at a time, each at its own hours.
import { clamp, eat, kill } from '../core.ts';
import type { Cast } from '../realm.ts';
import { art } from './islands-cast.ts';
import { HOLE, POOL, lampsOf, level, onGround, poolY, span, type Spot } from './islands-places.ts';
import { K, M, free, goes, quiet, sits, skips } from './islands-life.ts';
import { kin, one, rd, saw, shell, sound, startle, type Habit, type Own } from './islands-mind.ts';

type W = any; type A = any; type Brain = (w: W, c: A, dt: number) => void;
type Home = [on: string, x: number, hole?: number];
const day: [number, number] = [5.4, 20.6], [WEST, EAST] = span('ground');

// ---- the cast
const comes = (guest: number, o: Record<string, unknown>) => K({ guest, min: 0, cap: 1, ...o });
const flock = (guest: number, cap: number, o: Record<string, unknown>) => comes(guest, { cap, flock: true, loose: true, zone: [0.1, 0.25], ...o });
const walks = (guest: number, homes: Home[], o: Record<string, unknown>) => comes(guest, { space: 'floor', homes, on: homes.map(([on]) => level(on).kind), yard: true, at: [...new Set(homes.map(([on]) => on))].map((on) => (on === 'ground' ? [WEST + 20, EAST - 20] : span(on))), ...o });
const passing = (guest: number, wakes: [number, number], o: Record<string, unknown>) => comes(guest, { far: true, mind: 0, sense: 0, zone: [0.12, 0.3], wakes, ...o });
const rows: Cast = {
  kid: walks(3, [['rock1', 680, HOLE.shed], ['rock2', 840, HOLE.shed], ['rock3', 980, HOLE.shed], ['rock4', 1120, HOLE.shed]], { v: 44, wakes: [5.5, 21], dot: '#D9A06A' }),
  fox: walks(2, [['ground', 3120], ['ground', 3708], ['ground', 4200]], { v: 42, mind: 4, sense: 380, r: 18, wakes: [5, 23], dot: '#EC6A48' }),
  marmot: walks(2, [['pasture', 3110, HOLE.pasture]], { shy: ['fox'], v: 34, mind: 1, sense: 170, wakes: [5.5, 20.5] }),
  rabbit: walks(3, [['ground', HOLE.orchard!, HOLE.orchard], ['lone', HOLE.lone!, HOLE.lone]], { shy: ['fox', 'dog', 'eagle', 'falcon'], v: 40, mind: 1, sense: 200, r: 12, wakes: [4, 22] }),
  squirrel: walks(3, [['ground', 3700], ['lone', 250, HOLE.oak]], { shy: ['cat', 'fox', 'dog'], v: 58, sense: 150, r: 12, wakes: day }),
  mouse: walks(2, [['ground', HOLE.mouse!, HOLE.mouse]], { shy: ['cat'], v: 52, mind: 0, sense: 130, r: 8 }),
  hedgehog: walks(3, [['ground', 3560], ['ground', 4080], ['ground', 2800]], { v: 15, sense: 90, r: 10, wakes: [18.4, 7.5] }),
  goose: flock(2, 3, { v: 88, mind: 3, sense: 170, r: 18, turn: 2, yard: true, wakes: [5, 21], dot: '#D9D4DA' }),
  falcon: comes(2, { v: 96, mind: 3, r: 16, turn: 2.2, wakes: day, dot: '#6C7FA6' }),
  crow: comes(3, { v: 78, mind: 4, wakes: day, dot: '#5C5470' }),
  finch: flock(3, 3, { v: 86, r: 9, turn: 4, wakes: day, dot: '#F5C542' }),
  courier: comes(3, { v: 80, mind: 4, turn: 3.4, wakes: [5, 21], dot: '#C23B4A' }),
  bat: flock(3, 2, { v: 92, turn: 6, r: 10, wakes: [19.4, 6] }),
  moth: flock(2, 2, { hovers: true, v: 46, turn: 7, mind: 0, r: 6, wakes: [19.4, 6] }),
  midge: flock(1, 4, { hovers: true, v: 60, turn: 7, mind: 0, r: 3, wakes: [16, 23], dot: '#DDBB5C' }),
  dragonfly: comes(2, { hovers: true, v: 88, turn: 7, mind: 1, r: 8, at: [[3100, 4740]], wakes: day, dot: '#38C2B0' }),
  ribbon: passing(2, [5, 10], { v: 34, r: 26, beat: 5 }),
  ray: passing(2, [10, 15], { px: 3, v: 26, r: 40, beat: 1.6 }),
  whale: passing(1, [15, 20.5], { px: 3, v: 13, r: 90, beat: 1 }),
  jelly: passing(2, [20.5, 5], { v: 10, r: 22, beat: 2 }),
};
export const guests: Cast = Object.fromEntries(Object.entries(rows).map(([k, S]) => [k, { ...S, art: k, brain: k }]));

// ---- on foot
const over = (w: W, c: A): boolean => c.until < w.t, middle = (w: W): number => w.cam + w.W / 2;   // over: its time here is over, and it goes
function road(w: W, c: A, x: number, dt: number, run = 1.3): boolean {   // towards x; true while on the way
  const dx = x - c.x; if (Math.abs(dx) < 9) { c.vx = 0; return false; }
  M.go(w, c, Math.sign(dx) * c.S.v * run, dt); c.mode = 'roam'; M.pose(c, run > 2 ? 'run' : ''); return true;
}
// Into its hole. Who has none goes over the bridges to the nearer side of the screen, and is gone when nobody sees it.
const leaves: Own = (w, c, dt) => {
  if (!over(w, c)) return false; if (c.hole !== undefined) { if (!road(w, c, c.hole, dt)) kill(w, c); return true; }
  const out = [w.cam - 230, w.cam + w.W + 230].filter((x) => x > WEST + 14 && x < EAST - 14); return out.length > 0 && (road(w, c, out.reduce((a, b) => (Math.abs(b - c.x) < Math.abs(a - c.x) ? b : a)), dt), true);
};
function arrives(w: W, c: A): void {   // the home it goes to: one that is on the screen, if there is any
  const all: Home[] = c.S.homes, here = all.filter(([on]) => c.x >= span(on)[0] && c.x <= span(on)[1]), l = here.length ? here : all, near = l.filter(([, x]) => x > w.cam + 40 && x < w.cam + w.W - 40), [on, x, hole] = one(w, near.length ? near : l), [a, b] = span(on);
  Object.assign(c, { set: true, on, hole, home: x, new: true, x: clamp(here.length ? c.x : x, a + 16, b - 16) });
}
const walk = (h: Omit<Habit, 'art'>, goesOff = leaves): Brain => {
  const habit: Habit = { ...h, art, hole: (_w, c) => c.hole ?? null, own: (w, c, dt, m) => goesOff(w, c, dt, m) || (c.new = c.new && road(w, c, c.home, dt)) || !!h.own?.(w, c, dt, m) };
  return (w, c, dt) => { if (!c.set) arrives(w, c); M.walker(w, c, dt, habit); };
};

// A kid keeps to the heels of a goat, from rock to rock. For the night it goes over the stones to the fold, and into the shed.
const NEXT: Record<string, string> = { rock1: 'rock2', rock2: 'rock3', rock3: 'rock4', rock4: 'fold' };
const kid = walk({ jumps: true, follow: 'goat', gap: 34, range: 50, days: [['still', 2, 1, 3], ['walk', 3, 2, 5], ['eat', 2, 3, 6], ['sit', 1, 5, 9]], own: skips }, (w, c, dt, m) => {
  const to = NEXT[c.on]; if (!over(w, c) || !to) return leaves(w, c, dt, m); if (!c.way) m.cross(w, c, to); return !!c.path;
});
// The fox creeps up to the hens, and is seen each time.
const PREY = ['hen', 'rabbit', 'goose', 'sheep'];
const fox = walk({ range: 260, run: 2.3, days: [['walk', 6, 6, 14], ['still', 2, 1, 3], ['sit', 1, 5, 9]], own: (w, c, dt, m) => {
  const h = c.stalk; if (!h) { if (c.cool <= 0) { c.cool = 3; const o = m.near(w, c, 520, (q) => PREY.includes(q.sp) && q.on === c.on); if (o) c.stalk = { o, t: 16, run: 0 }; } return false; }
  const dx = h.o.x - c.x, d = Math.abs(dx), stop = (): boolean => { c.stalk = null; c.cool = rd(w, 25, 60); return false; };
  if (h.run > 0) { h.run -= dt; c.mode = 'flee'; m.pose(c, 'run'); return m.go(w, c, h.s * c.S.v * 2.3, dt) && h.run > 0 || stop(); }
  if (h.o.gone || h.o.dead || h.o.on !== c.on || (h.t -= dt) <= 0) return stop();
  if (d < 110) { h.run = 3; h.s = -Math.sign(dx) || 1; const b = m.near(w, c, 420, (q) => q.S.folk); if (b) sound(b, '!', 2); saw(w, 'the fox is seen, and runs'); return true; }
  m.go(w, c, Math.sign(dx) * c.S.v * (d > 260 ? 1 : 0.5), dt); c.mode = 'hunt'; m.pose(c, d > 260 || Math.sin(c.ph * 3) > 0 ? '' : 'still'); return true;
} });
// The marmot sits up and looks at the sky. When the eagle, the falcon or the dragon flies there it whistles, and is in its burrow.
const marmot = walk({ range: 90, run: 2.6, days: [['eat', 5, 4, 9], ['sit', 6, 4, 10], ['walk', 4, 2, 5]], own: (w, c, dt, m) => {
  if (!c.dash && c.cool <= 0) { c.cool = 0.5; if (m.near(w, c, 420, (q) => ['eagle', 'falcon', 'dragon'].includes(q.sp) && !q.at)) { c.dash = true; sound(c, '!', 1.6); saw(w, 'the marmot whistles'); } }
  if (!c.dash) return false; if (road(w, c, c.hole, dt, 2.6)) { c.mode = 'flee'; return true; } c.dash = false; c.cool = 20; c.gone = true; c.t = rd(w, 4, 9); c.mode = 'hide'; return true;
} });
const rabbit = walk({ range: 130, run: 3, days: [['eat', 6, 4, 10], ['walk', 4, 2, 5], ['sit', 3, 2, 6], ['still', 2, 1, 3]] });
const mouse = walk({ range: 90, run: 2.4, days: [['walk', 5, 2, 4], ['eat', 4, 2, 5], ['still', 1, 0.6, 1.4]], own: (w, c, dt, m) => {
  const f = c.crumb; if (f && w.food.includes(f)) { if (road(w, c, f.x, dt, 1)) return true; eat(w, c, f); saw(w, 'a mouse takes a crumb'); c.do = { k: 'eat', t: 3 }; } c.crumb = null;
  if (w.rnd() < dt * 0.5) c.crumb = w.food.find((q: A) => q.sink && Math.abs(q.x - c.x) < 220 && Math.abs(q.y - c.fy) < 24); if (m.asleep(w, c) || Math.abs(c.x - c.hole) > 12 || w.rnd() > dt * 0.25) return false;
  c.gone = true; c.t = rd(w, 2, 7); c.mode = 'hide'; return true;
} });
const hedgehog = walk({ range: 160, days: [['walk', 6, 6, 14], ['still', 2, 1, 3], ['eat', 2, 2, 5]], own: (w, c, _dt, m) => {   // what walks by makes it a ball
  if (c.cool <= 0) { c.cool = 0.4; const was = c.ball; c.ball = !!m.near(w, c, 60, (q) => (q.S.folk || ['fox', 'dog', 'cat'].includes(q.sp)) && q.on === c.on && Math.abs(q.vx) > 5); if (c.ball && !was) saw(w, 'the hedgehog rolls up'); }
  if (c.ball) { c.vx = 0; c.mode = 'hide'; m.pose(c, 'sleep'); } return c.ball;
} });
// The squirrel goes up a trunk, eats in the crown, and comes down to hide a nut. The hole in the oak is its door.
const TREES: Record<string, [number, number][]> = { lone: [[250, 100]], ground: [1192, 1214, 1236, 1258, 1280].map((x) => [x * 3, 48]) };
const climb = (c: A, x: number, up: number): void => { c.tree = { x, up, y: 0, to: up }; };
const ground = walk({ range: 150, run: 2, days: [['walk', 5, 2, 5], ['eat', 4, 3, 7], ['still', 2, 0.6, 2]], own: (w, c, dt) => {
  if (c.nut && c.cool <= 0) { c.nut = false; c.do = { k: 'eat', t: 2.4 }; saw(w, 'a squirrel hides a nut'); return false; }
  if (!c.goal) { if (w.rnd() > dt * 0.14) return false; c.goal = (TREES[c.on] ?? TREES.ground!).reduce((a, b) => (Math.abs(b[0] - c.x) < Math.abs(a[0] - c.x) ? b : a)); } if (!road(w, c, c.goal[0], dt)) { climb(c, c.goal[0], c.goal[1]); c.goal = null; } return true;
} }, (w, c, dt, m) => { if (!over(w, c) || c.hole === undefined) return leaves(w, c, dt, m); if (!road(w, c, c.hole, dt)) climb(c, c.hole, 27); return true; });
function squirrel(w: W, c: A, dt: number): void {
  const T = c.tree; if (!T) return ground(w, c, dt);
  M.clock(c, dt); c.vx = 0; c.x += (T.x - c.x) * Math.min(1, dt * 8); const d = T.to - T.y; T.y += clamp(d, -74 * dt, 74 * dt); M.foot(c, level(c.on).y(w, T.x) - T.y);
  if (d) { c.mode = 'climb'; M.pose(c, ''); c.t = rd(w, 4, 11); return; }
  if (!T.to) { c.tree = null; c.nut = true; c.cool = 1.5; return; } if (T.x === c.hole) return kill(w, c);
  c.mode = 'graze'; M.pose(c, 'eat'); if (c.t <= 0 || over(w, c)) T.to = 0;
}

// ---- on the wing
function offTo(w: W, c: A, dt: number): boolean {   // its time is over: up and away
  if (!over(w, c)) return false; const s = c.x < middle(w) ? -1 : 1; c.at = c.to = c.on = c.ring = null; M.fly(c, middle(w) + s * (w.W / 2 + 420), w.H * 0.12, c.S.v, dt); M.wings(c); c.mode = 'fly'; return true;
}
const onScreen = (w: W, l: Spot[]): Spot[] => { const near = l.filter((s) => s.x > w.cam + 40 && s.x < w.cam + w.W - 40); return near.length ? near : l; };
// Geese travel as a wedge over the islands, come down on a meadow, graze there, and go on.
const MEADOW: Home[] = [['lone', 400], ['ground', 3700]];
const grazing: Habit = { art, fowl: true, range: 90, days: [['eat', 6, 4, 9], ['walk', 4, 2, 5], ['still', 1, 1, 3], ['sit', 1, 6, 12]] };
function goose(w: W, c: A, dt: number): void {
  const all = kin(w, 'goose').filter((o) => o.g === c.g), i = all.indexOf(c), off = over(w, c), g = ((c.g ?? w).skein ??= { x: c.x, y: c.y, vx: 0, vy: 0, dir: 1, t: 0, way: [[middle(w), w.H * 0.16]], to: one(w, MEADOW) }), [id, mid] = g.to as Home;
  if (!i && !g.way) { if ((g.t -= dt) < 0 && !M.asleep(w, c) || off) { Object.assign(g, { x: c.x, y: c.y, vx: 0, vy: 0, way: [[clamp(middle(w) + rd(w, -500, 500), 300, 4500), w.H * rd(w, 0.1, 0.2)]], to: MEADOW.find((m) => m !== g.to) }); saw(w, 'the geese set off'); } }
  if (!g.way) {
    if (c.on === id) return M.walker(w, c, dt, grazing); const x = mid + (i - (all.length - 1) / 2) * 62; M.clock(c, dt); c.mode = 'fly'; M.pose(c, 'glide');
    if (M.fly(c, x, level(id).y(w, x) - M.half(c), c.S.v, dt, true)) { c.on = id; c.home = x; c.do = null; } return;
  }
  if (!i) {
    const s = g.x < middle(w) ? -1 : 1, [x, y] = off ? [middle(w) + s * (w.W / 2 + 600), w.H * 0.1] : g.way[0] ?? [mid, level(id).y(w, mid) - 80], dx = x - g.x, dy = y - g.y, l = Math.hypot(dx, dy) || 1, k = Math.min(1, dt * 1.1);
    g.vx += (dx / l * c.S.v - g.vx) * k; g.vy += (clamp(dy / l, -0.45, 0.45) * c.S.v - g.vy) * k; g.x += g.vx * dt; g.y += g.vy * dt; if (Math.abs(g.vx) > 9) g.dir = Math.sign(g.vx); if (l < 90 && !off) { if (g.way.length) g.way.shift(); else { g.way = null; g.t = rd(w, 40, 80); } }
  }
  const k = Math.ceil(i / 2), s = i % 2 ? 1 : -1; M.clock(c, dt); M.fly(c, g.x - g.dir * k * 42, g.y + s * k * 18 + Math.sin(c.ph * 2) * 3, c.S.v * 1.35, dt); M.pose(c, ''); c.dir = g.dir; c.mode = 'fly'; c.on = null;
}
// The falcon goes round high up, folds its wings and falls on the swallows. They are quicker.
function falcon(w: W, c: A, dt: number): void {
  M.clock(c, dt); const o = c.prey, up = (): void => { c.prey = c.at = null; c.ring = { x: clamp(middle(w) + rd(w, -500, 500), 300, 4500), a: rd(w, 0, 6.28) }; c.t = rd(w, 12, 24); };
  if (o) { const dx = o.x - c.x, dy = o.y - c.y, l = Math.hypot(dx, dy) || 1, k = Math.min(1, dt * 5); c.vx += (dx / l * 320 - c.vx) * k; c.vy += (dy / l * 320 - c.vy) * k; c.x += c.vx * dt; c.y += c.vy * dt; c.dir = c.vx > 0 ? 1 : -1; c.mode = 'hunt'; M.pose(c, 'dive'); if (l < 26 || c.t <= 0 || o.gone) { if (l < 60 && o.g) o.g.burst = 1; saw(w, 'the falcon misses'); up(); c.vy = -120; } return; }
  if (offTo(w, c, dt)) return; const r = c.ring; if (!c.at && !c.to && !r) return up();
  if (!r) { if (sits(w, c, dt, M.asleep(w, c)) && c.t <= 0 && !M.asleep(w, c)) up(); return; }
  r.a += dt * 0.6; M.fly(c, r.x + Math.cos(r.a) * 130, w.H * 0.15 + Math.sin(r.a) * 36, c.S.v, dt); M.pose(c, c.y > w.H * 0.25 ? '' : 'glide'); c.mode = 'soar'; c.on = null; if (c.t > 0) return;
  const q = w.rnd() < 0.7 ? M.near(w, c, 520, (q) => q.sp === 'swallow' && q.y > c.y + 30) : null; if (q) { c.prey = q; c.t = 4; } else { c.ring = null; goes(c, one(w, onScreen(w, free(w, c, 'ridge', 'stone')))); }
}
// The crow sits on ridges and in the crowns. It takes a loaf from the stall, and it does not like the eagle.
function crow(w: W, c: A, dt: number): void {
  M.clock(c, dt); if (offTo(w, c, dt)) return; const late = M.asleep(w, c), seat = (): Spot => one(w, onScreen(w, free(w, c, 'ridge', 'tree'))), e = c.mob;
  if (e) { M.fly(c, e.x - e.dir * 26, e.y - 24 + Math.sin(c.ph * 4) * 14, c.S.v * 1.25, dt); M.wings(c); c.mode = 'mob'; if (c.t <= 0 || e.at || e.dead) { c.mob = null; goes(c, seat()); } return; }
  if (!c.at && !c.to) goes(c, seat()); if (!sits(w, c, dt, late) || late) return;
  if (c.holds) { c.mode = 'graze'; M.pose(c, 'eat'); M.foot(c, c.at.y(w)); if ((c.meal -= dt) <= 0) c.holds = null; return; }
  const q = c.cool <= 0 && w.rnd() < dt * 0.4 ? M.near(w, c, 330, (o) => o.sp === 'eagle' && !o.at) : null; if (q) { c.mob = q; c.at = c.on = null; c.t = rd(w, 5, 10); c.cool = 40; saw(w, 'the crow chases the eagle'); return; }
  if (c.t > 0) return; const stall = 833 * 3, loaf = !quiet(w) && !c.fed && Math.abs(stall - c.x) < 1200;
  goes(c, seat(), 0, loaf ? [[stall, level('ground').y(w, stall) - 34, () => { c.fed = true; c.holds = 'loaf'; c.meal = 7; saw(w, 'the crow takes a loaf'); const b = M.near(w, c, 260, (o) => o.sp === 'baker'); if (b) sound(b, '!', 2.5); }]] : []);
}
// Goldfinches move from tree to tree together, never still for long.
function finch(w: W, c: A, dt: number): void {
  M.clock(c, dt); if (offTo(w, c, dt)) return; const i = Math.max(0, kin(w, 'finch').filter((o) => o.g === c.g).indexOf(c)), late = M.asleep(w, c), all = (): Spot[] => free(w, c, 'tree', 'bough');
  const round = (x: number): Spot[] => all().sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).slice(0, 5), f = ((c.g ?? w).charm ??= { n: 1, t: 12, x: 0, s: round(one(w, onScreen(w, all())).x) });
  if (!i && !late && (f.t -= dt) < 0) { f.t = rd(w, 11, 24); f.n++; const x = f.s[0].x, l = all().filter((s) => Math.abs(s.x - x) > 150 && Math.abs(s.x - x) < 800); f.s = round(one(w, l.length ? l : all()).x); saw(w, 'the finches move on'); }
  if (c.seen !== f.n && (c.late = (c.late ?? i * 0.3) - dt) <= 0) { c.late = undefined; c.seen = f.n; goes(c, f.s[i % f.s.length], (c.seed % 13) - 6); } if (c.at || c.to) sits(w, c, dt, late);
}
// The letter bird comes down at a door, and somebody there is glad.
const DOORS = ([['dock', 558], ['ground', 812], ['ground', 930], ['ground', 1362], ['ground', 1514]] as [string, number][]).map(([on, x]) => onGround(on, x * 3, 'door'));
function courier(w: W, c: A, dt: number): void {
  M.clock(c, dt); if (offTo(w, c, dt)) return; const late = M.asleep(w, c); if (!c.at && !c.to) goes(c, one(w, onScreen(w, DOORS))); if (!sits(w, c, dt, late) || late) return;
  if (!c.told) { c.told = true; const b = M.near(w, c, 150, (o) => o.S.folk); if (b && c.at.on) { sound(b, '♥', 2.5); saw(w, 'a letter is brought'); } } if (c.t <= 0) { c.told = false; goes(c, one(w, [...DOORS.filter((s) => s !== c.at), ...free(w, c, 'ridge')])); }
}

// ---- the small ones
function bat(w: W, c: A, dt: number): void {   // it sweeps to and fro, past the lamps
  M.clock(c, dt); if (offTo(w, c, dt)) return; if (!c.goal || c.t <= 0 || Math.hypot(c.goal[0] - c.x, c.goal[1] - c.y) < 50) { const l = lampsOf(w).filter(([x]) => x > w.cam && x < w.cam + w.W); c.goal = l.length && w.rnd() < 0.5 ? one(w, l) : [w.cam + w.W * w.rnd(), w.H * rd(w, 0.08, 0.5)]; c.t = rd(w, 1.5, 4); }
  M.fly(c, c.goal[0] + Math.sin(c.ph * 4.1 + c.seed) * 90, c.goal[1] + Math.sin(c.ph * 5.7) * 70, c.S.v, dt); c.mode = 'fly';
}
function moth(w: W, c: A, dt: number): void {
  M.clock(c, dt); if (offTo(w, c, dt) || startle(w, c, dt, M, (o) => o.sp === 'bat' || o.sp === 'owl', 70)) return; const l = lampsOf(w); if (!c.goal) c.goal = one(w, l.filter(([x]) => x > w.cam + 40 && x < w.cam + w.W - 40).concat(l).slice(0, 6));
  const a = c.ph * 2.3 + c.seed; M.fly(c, c.goal[0] + Math.cos(a) * (18 + c.seed % 16), c.goal[1] + Math.sin(a * 1.7) * 18, c.S.v, dt); c.mode = 'dance';
}
const SWARM: [string, number, number][] = [['ground', 4420, 90], ['ground', 3560, 110], ['ground', 2600, 120], ['ground', 1966, 100], ['lone', 420, 130], ['dock', 1500, 80]];   // where midges dance, and how high over the ground
function midge(w: W, c: A, dt: number): void {
  M.clock(c, dt); if (offTo(w, c, dt)) return; const [on, x, up] = ((c.g ?? w).dance ??= [...SWARM].sort((p, q) => Math.abs(p[1] - middle(w)) - Math.abs(q[1] - middle(w)))[0]) as [string, number, number], a = c.ph * (1.7 + (c.seed % 7) * 0.2) + c.seed;
  M.fly(c, x + Math.sin(w.t * 0.13) * 50 + Math.cos(a) * (16 + c.seed % 17), level(on).y(w, x) - up + Math.sin(a * 1.3) * (12 + c.seed % 13), c.S.v, dt); c.mode = 'dance';
}
function dragonfly(w: W, c: A, dt: number): void {   // over the pond: it stands on its wings, and darts on
  M.clock(c, dt); if (offTo(w, c, dt)) return; if (c.wait > 0) { c.wait -= dt; c.vx *= 0.9; c.vy *= 0.9; c.x += c.vx * dt; c.y += Math.sin(c.ph * 9) * 0.3; c.mode = 'hover'; return; }
  c.goal ??= [(POOL[0] + POOL[1]) / 2 + rd(w, -140, 140), poolY(w) - rd(w, 16, 110)]; c.mode = 'fly'; if (M.fly(c, c.goal[0], c.goal[1], c.S.v, dt)) { c.goal = null; c.wait = rd(w, 0.5, 2.6); }
}

// ---- far out in the open sky: in from one side, across, and out on the other. high: between which heights; sway: how far up and down
const passes = (high: [number, number], sway: number, beat: number, mode: string): Brain => (w, c, dt) => {
  M.clock(c, dt); const half = art[c.sp]![0]![0]!.length * c.S.px / 2, edge = w.W / 2 + half + 20;
  if (!c.way) { const early = w.t < 1; c.way = (early ? w.rnd() < 0.5 : c.x < middle(w)) ? 1 : -1; c.x = early ? w.cam + w.W * rd(w, 0.2, 0.8) : middle(w) - c.way * edge; c.lane = rd(w, ...high); }
  const out = (c.x - middle(w)) * c.way - edge; if (out > 60 && !over(w, c)) c.way = -c.way;   // back again, when nobody sees it turn
  c.dir = c.way; c.vx = c.way * c.S.v; c.x += c.vx * dt; c.y = w.H * c.lane + Math.sin(c.ph * beat + c.seed) * sway; c.mode = mode;
};
const ribbon = passes([0.14, 0.24], 26, 0.5, 'cruise'), ray = passes([0.14, 0.26], 30, 0.35, 'cruise'), whale = passes([0.18, 0.24], 24, 0.11, 'cruise'), jelly = passes([0.14, 0.28], 22, 0.6, 'drift');

const minds: Record<string, Brain> = { kid, fox, marmot, rabbit, squirrel, mouse, hedgehog, goose, falcon, crow, finch, courier, bat, moth, midge, dragonfly, ribbon, ray, whale, jelly };
export const guestBrains = Object.fromEntries(Object.entries(minds).map(([k, b]) => [k, shell(b, art)]));
