// Volcano: its big moments, its weather, and what goes on every tick. What the mountain does is kept in vol(w); the picture reads it there.
import { hushed } from '../meet.ts';
import { saw } from '../realm.ts';
import type { Moment } from '../realm.ts';
import { clamp, smooth } from './paper.ts';
import { folk, near, quiet, stepScenes, vol } from './volcano-minds.ts';
import { groundY, hzY } from './volcano-places.ts';

const TOWN = 1060, WATCH = 1380;   // where the village stands to look
const secs = (m: any, dt: number) => (m.age = (m.age ?? 0) + dt);
const gather = (w: any, x: number, look: 1 | -1, until: number, not: string[] = ['visitor', 'miner', 'guide', 'seeker', 'salter']) => { w.gather = { x, look, until, not }; };
const call = (w: any, what: string, n: number, ...trades: string[]) => { let k = 0; for (const c of folk(w, ...trades)) if (near(w, c) && k < n && w.dice() < 0.7) { k++; c.bubble = what; c.bt = 2; } };
const fright = (w: any, x: number, y: number, r: number, t: number) => w.scare.push({ x, y, r, until: w.t + t });
const coneX = (w: any) => w.cam + w.W * 0.55 - (w.cam - 1180) * 0.35;

export const MOMENTS: Moment[] = [
  { id: 'eruption', every: [420, 700], first: 170, secs: 64,
    start(w, m) { m.age = 0; m.n = 0; },
    step(w, m, dt) { const a = secs(m, dt), v = vol(w); v.burst = smooth(0, 5, a) * (1 - smooth(48, 62, a)) * (0.75 + 0.25 * Math.sin(a * 1.3)); v.wake = Math.max(v.wake, 0.35 * smooth(6, 9, a) * (1 - smooth(40, 46, a)));
      if (m.n === 0 && a > 0.6) { m.n = 1; fright(w, coneX(w), 120, 620, 1.2); saw(w, 'the birds rise before the mountain speaks'); }
      if (m.n === 1 && a > 4) { m.n = 2; gather(w, WATCH, 1, w.t + 50); call(w, '!', 6); }
      if (m.n === 2 && a > 17) { m.n = 3; call(w, 'oh!', 5); saw(w, 'the village comes out to look at the eruption'); } if (m.n === 3 && a > 34) { m.n = 4; call(w, '♪', 3, 'child', 'dancer'); }
      if (a > 9 && a < 44 && w.dice() < dt * 0.7) { const x = 1300 + w.dice() * 1250; v.splash.push({ x, y: hzY(w) + 14 + w.dice() * 60, t: w.t }); }   // glowing stones fall into the bay
    }, end(w) { vol(w).burst = 0; vol(w).wake = 0; } },
  { id: 'lava', every: [300, 520], first: 95, secs: 44,
    start(_w, m) { m.age = 0; m.n = 0; },
    step(w, m, dt) { const a = secs(m, dt), v = vol(w); v.steam = smooth(0, 7, a) * (1 - smooth(32, 43, a));
      if (!m.n && a > 5) { m.n = 1; gather(w, 1480, 1, w.t + 26, ['visitor', 'miner', 'guide', 'seeker', 'salter', 'baker', 'elder', 'teller', 'cook', 'smith', 'gardener', 'dancer', 'drummer']); saw(w, 'lava reaches the sea and steam rises'); }
      if (m.n === 1 && a > 14) { m.n = 2; call(w, 'ssss', 2, 'fisher', 'child'); }
    }, end(w) { vol(w).steam = 0; } },
  { id: 'lightning', every: [360, 640], first: 265, secs: 38,
    start(_w, m) { m.age = 0; m.n = 0; },
    step(w, m, dt) { const a = secs(m, dt), v = vol(w); v.storm = Math.max(v.storm, smooth(0, 4, a) * (1 - smooth(30, 37, a))); if (a > 3 && a < 32 && a - m.n > 2.3) { m.n = a; v.bolt = w.t; for (const c of w.list) if ((c.sp === 'dog' || c.sp === 'goat' || c.sp === 'hen') && near(w, c) && w.dice() < 0.4) { c.bubble = '!'; c.bt = 1; } call(w, '!', 2, 'child', 'visitor', 'buyer'); if (a > 12 && !m.told) { m.told = true; saw(w, 'lightning in the ash'); } } } },
  { id: 'dragon', every: [2400, 4200], first: 1500, secs: 34, rare: true, can: (w) => near(w, { x: 2424 }, -80),
    start(_w, m) { m.age = 0; m.n = 0; },
    step(w, m, dt) { const a = secs(m, dt), v = vol(w); v.wake = smooth(1, 5, a) * (1 - smooth(26, 32, a));   // it lifts its head, looks along the bay and at you, breathes out sparks, and lies down again
      if (!m.n && a > 2) { m.n = 1; fright(w, 2380, groundY(w, 2380), 330, 2.5); call(w, '!', 5); } if (m.n === 1 && a > 6) { m.n = 2; gather(w, 1900, 1, w.t + 20, ['baker', 'cook', 'elder', 'visitor', 'miner', 'guide', 'seeker', 'salter']); saw(w, 'the dragon wakes and looks'); } if (m.n === 2 && a > 16) { m.n = 3; call(w, 'oh!', 4); } if (m.n === 3 && a > 30) { m.n = 4; saw(w, 'the dragon lies down again'); } },
    end(w) { vol(w).wake = 0; } },
];

// ---- the weather: a rain of ash. The wind comes first; then all who can go under a roof, a leaf or a stone.
export const SHELTER = [430, 740, 877, 1100, 2860, 3560, 4290];   // eaves and caves one stands under
// The engine shares loose food out among the levels, and the open ground is one of nineteen; so weeds grow and crumbs fall where the grazers live, a few at a time.
const GROWS: [string, number, number, number][] = [['weed', 40, 640, 2], ['weed', 1210, 1640, 3], ['weed', 2300, 3500, 5], ['weed', 3540, 4260, 4], ['weed', 4280, 4700, 2], ['crumb', 700, 1130, 3], ['crumb', 1240, 2200, 4], ['crumb', 4290, 4760, 2]];
function grow(w: any, v: any, dt: number) {
  if ((v.sprout = (v.sprout ?? 0) - dt) > 0) return; v.sprout = 0.5;
  for (const [k, a, b, most] of GROWS) { let n = 0; for (const f of w.food) if (f.k === k && f.on === 'ground' && f.x >= a && f.x <= b) n++; if (n >= most) continue;
    const x = a + w.rnd() * (b - a); w.food.push({ k, x, y: groundY(w, x) - 3, ph: 0, sink: false, age: 0, col: k === 'weed' ? '#5F6B2C' : '#CC7A35', wet: false, on: 'ground' }); }
}
export function stage(w: any, dt: number) {
  const v = vol(w); stepScenes(w, dt); grow(w, v, dt);
  if (!hushed(w) && !v.ashTo && w.t > v.ashAt) { v.ashTo = w.t + 70 + w.dice() * 40; saw(w, 'ash begins to rain'); call(w, 'ash!', 4); }
  const on = v.ashTo > w.t && !w.calm; if (v.ashTo && w.t > v.ashTo + 20) { v.ashTo = 0; v.ashAt = w.t + 240 + w.dice() * 260; }
  v.ash += ((on ? 1 : 0) - v.ash) * Math.min(1, dt / 7); v.wind += (Math.sin(w.t * 0.07) * 0.5 + (on ? 1.4 : 0) - v.wind) * Math.min(1, dt / 5);
  v.storm = clamp(v.storm - dt / 5, 0, 1); w.storm = Math.max(v.ash, v.storm * 0.4);
  if (w.moment?.id !== 'dragon' && w.moment?.id !== 'eruption') v.wake = Math.max(0, v.peek > w.t ? 0.4 : v.wake - dt * 0.6);
  // two children creep up to the one who sleeps, until it opens an eye
  if (!hushed(w) && v.peek < w.t - 45 && w.moment?.id !== 'dragon') for (const c of folk(w, 'child')) if (c.x > 2262 && c.x < 2310 && c.task?.there && near(w, c)) { v.peek = w.t + 3; for (const o of folk(w, 'child')) if (Math.abs(o.x - 2280) < 140) { o.act = { k: 'flee', until: w.t + 3, x: 2400 }; o.bubble = '!'; o.bt = 1.4; } saw(w, 'children wake one eye of the dragon'); break; }
  if (!quiet(w)) for (const c of folk(w, 'elder', 'cook')) if ((c.mode === 'feed' || c.mode === 'cut') && w.rnd() < dt * 0.5) { w.food.push({ k: 'crumb', x: c.x + c.dir * (24 + w.rnd() * 26), y: c.y - 14, ph: 0, sink: true, age: 0 }); if (c.mode === 'feed') saw(w, 'somebody feeds the hens'); }
  // what the forges, pots and tables let fall is somebody's dinner
  if (!quiet(w) && w.rnd() < dt * 0.5) { const [x, k] = [[930, 'crumb'], [1010, 'crumb'], [714, 'scrap'], [330, 'fruit'], [130, 'fruit'], [560, 'fruit'], [1700, 'scrap'], [4300, 'crumb'], [3520, 'crumb'], [2990, 'crumb']][Math.floor(w.rnd() * 10)] as [number, string]; w.food.push({ k, x: x + (w.rnd() - 0.5) * 70, y: groundY(w, x) - (k === 'fruit' ? 90 : 12), ph: 0, sink: true, age: 0 }); }
}
