// What they do to each other in Neon rain: a crow after a dumpling, cats at the bins, a lost robot, the fox of the shrine, listeners, puddles, pigeons that are fed, parcels at windows; and the rain itself.
// The common ways (hunger, fear, flocks, homes, days) are the engine's. What is here comes before them for a while (meets) or happens between two of them (stage). Nothing here follows the cursor.
import { clamp, kill, noise, spr } from '../core.ts';
import { feet, levelOf, perchNear, send } from '../land.ts';
import { saw } from '../realm.ts';
import { act, carrier, couple, cry, free, habits, near, nerves, person, spray, still, type Meet } from './neon-nerve.ts';
import { cast } from './neon-cast.ts';
import { ART, GLOWS } from './neon-art.ts';
import { G, h2 } from './neon-kit.ts';
import type { Ctx } from './neon-kit.ts';
import { GY, RAIL } from './neon-ink.ts';
import { BINS } from './neon-town.ts';
import { PAIR } from './neon-folk.ts';
import { LIGHTS, links } from './neon-places.ts';
import { mine, px, py } from './neon-move.ts';

const drop = (w: any, x: number, y: number, on: string, k = 'seed') => w.food.push({ k, x, y: y - 3, ph: 0, sink: false, age: 0, col: k === 'seed' ? '#AEB9DE' : '#FF9AC4', wet: false, on });

// ---- thieves: a crow takes a dumpling from who eats, a gull the fish of an angler
const thief = (does: string[], loot: string, told: string): Meet => (w, c, dt, fd) => {
  if (c.holds && c.sit?.until) { c.meal = (c.meal ?? 5) - dt; c.pose = Math.sin(w.t * 5) > 0.2 ? 'eat' : 'sit'; if (c.meal < 0) { c.holds = null; c.meal = undefined; c.pose = null; c.hunger = Math.max(0, c.hunger - 0.5); cry(c, '♥'); } return null; }
  if (!c.holds) c.pose = null;
  if (c.holds && !c.sit) { perchNear(w, c, c.x, 700); return null; }
  if (fd < Infinity) { c.loot = null; return null; }
  if (c.loot) {
    const o = c.loot; c.late -= dt; if (o.dead || o.gone || o.rides || c.late < 0 || !does.includes(o.mode)) { c.loot = null; c.cool2 = w.t + 14; return null; }
    if (Math.hypot(o.x + o.dir * 14 - c.x, o.y - 26 - c.y) < 16) { c.holds = loot; c.loot = null; c.cool2 = w.t + 40 + w.rnd() * 50; act(w, o, 'wave', 2.2, c.x); cry(o, '!', 2); saw(w, told); c.sit = null; perchNear(w, c, c.x, 700); return null; }
    return { gx: o.x + o.dir * 14 - c.x, gy: o.y - 26 - c.y, k: 1.35, mode: 'hunt', turn: 3 };
  }
  if (!c.sit && c.hunger > 0.3 && !(w.t < c.cool2) && w.rnd() < dt * 0.35) { const o = person(w, c.x, c.y, 620, (q) => does.includes(q.mode) && !q.act); if (o) { c.loot = o; c.late = 9; c.g = null; } else c.cool2 = w.t + 5; }
  return null;
};
// ---- pigeons walk about where they have come down, and pick
const pigeon: Meet = (w, c, dt, fd) => {
  if (fd < Infinity || !c.sit?.until || !c.on) return null;
  if (w.t < c.pick) return still('graze');
  c.peck = (c.peck ?? 1 + c.id % 5 / 3) - dt; if (c.peck > 0) { c.pose = null; return null; }
  c.peck = 0.5 + w.rnd() * 1.6; const f = w.food.find((q: any) => q.on === c.on && Math.abs(q.x - c.x) < 90 && (q.k === 'seed' || q.k === 'scrap'));
  if (!f) { if (w.rnd() < 0.4) { c.pose = 'eat'; c.peck = 0.5; } return null; }
  if (Math.abs(f.x - c.x) < 13) { w.food.splice(w.food.indexOf(f), 1); c.hunger = Math.max(0, c.hunger - 0.12); c.pick = w.t + 0.7; c.sit.until += 0.4; return still('graze'); }
  c.sit.x = f.x; c.peck = 0.6; return null;
};
const moth: Meet = (w, c, dt, fd) => { // round and round a lamp near its home
  if (fd < Infinity) return null;
  if (c.lamp === undefined || (c.lamps -= dt) < 0) { let b = 0, bd = Infinity; for (const [i, l] of LIGHTS.entries()) { const d = Math.abs(px(l[0]) - c.home) * (0.5 + h2(i, c.seed & 255, Math.floor(w.t / 40))); if (d < bd) { bd = d; b = i; } } c.lamp = b; c.lamps = 18 + w.rnd() * 40; }
  const [X, y] = LIGHTS[c.lamp]!, a = c.ph * (1.1 + c.seed % 7 * 0.16) + c.seed, r = 13 + Math.sin(c.ph * 0.7 + c.seed) * 9 + c.seed % 13, tx = px(X) + Math.cos(a) * r * 1.5, ty = py(w, y) + Math.sin(a * 1.3) * r; return { gx: tx - c.x, gy: ty - c.y, k: clamp(Math.hypot(tx - c.x, ty - c.y) / 14, 0.5, 2.2), mode: 'roam', turn: 1.6 };
};
// ---- cats: before a dog they go up; at the bins they sit and wait; on a slow robot they ride
const UP = links.filter((l) => l.how === 'jump' && (l.from === 'street' || l.from.startsWith('lane')));
const cat: Meet = (w, c, dt, fd) => {
  if (c.on === 'street' && fd < 150 && !c.via) { const l = UP.reduce((a: any, q) => (Math.abs(q.x - c.x) < Math.abs((a?.x ?? 1e9) - c.x) ? q : a), null); if (l && Math.abs(l.x - c.x) < 170) { if (c.path?.[0] !== l) { c.path = [l]; c.goal = l.x2; c.tx = l.x; saw(w, 'a cat goes up before a dog'); cry(c, '!'); } c.lift = null; c.row = 0; return { gx: l.x - c.x || 1, gy: 0, k: 2, mode: 'flee', first: true, turn: 2 }; } }
  if (fd < Infinity) { c.lift = c.wait4 = null; if (c.row < 0) c.row = 0; return null; }
  if (c.lift) { const s = c.lift; if (s.dead || w.t > c.offAt || s.on !== c.on) { c.lift = null; c.row = 0; c.pose = null; return null; } c.x = s.x - s.dir * 2; c.row = (s.row || 0) - 21; c.dir = s.dir; c.pose = 'sit'; return still('perch'); }
  if (c.wait4) { c.pose = 'sit'; const r = near(w, c, ['rat'], 130, (o) => o.on === c.on); if (r) { c.hunger = Math.max(c.hunger, 0.6); c.cool = 0; c.wait4 = null; c.pose = null; saw(w, 'a cat springs at a rat'); return null; } if (w.t > c.wait4) { c.wait4 = null; c.pose = null; c.cool2 = w.t + 30; } return still('rest'); }
  if (w.t < c.cool2 || c.path?.length || c.via || !c.on) return null;
  if (w.rnd() < dt * 0.25) {
    const s = near(w, c, ['sweeper'], 34, (o) => o.on === c.on && !w.list.some((q: any) => q.lift === o)); if (s) { c.lift = s; c.offAt = w.t + 14 + w.rnd() * 16; c.cool2 = w.t + 70; saw(w, 'a cat rides on a sweeping robot'); return null; }
    const b = BINS.find((X) => Math.abs(px(X) - c.x) < 110); if (b && (c.on === 'street' || c.on.startsWith('bin')) && c.hunger > 0.25) { c.wait4 = w.t + 10 + w.rnd() * 16; c.dir = px(b) > c.x ? 1 : -1; saw(w, 'a cat waits at the bins'); return still(); }
    const o = near(w, c, ['cat'], 60, (q) => q.on === c.on && !q.path?.length && c.id > q.id); if (o && w.rnd() < 0.4) { cry(c, '!'); cry(o, '!'); w.scare.push({ x: c.x, y: c.y - 200, r: 1, until: w.t }); o.vx = 0; o.tx = clamp(o.x + Math.sign(o.x - c.x || 1) * 240, 30, 4770); o.t = 8; c.cool2 = o.cool2 = w.t + 25; saw(w, 'two cats quarrel'); }
  }
  return null;
};
const dog: Meet = (w, c, dt) => { if (w.rnd() < dt * 1.2 && !(w.t < c.barks)) { const o = near(w, c, ['cat', 'rat', 'tanuki', 'fox', 'sweeper'], 150); if (o) { c.barks = w.t + 9; c.dir = o.x > c.x ? 1 : -1; cry(c, '!'); saw(w, 'a dog barks'); } } return null; };
// ---- the raccoon dog lifts the lid of a bin, and what falls out feeds rats, crows and robots
const tanuki: Meet = (w, c, dt, fd) => {
  if (fd < Infinity) { c.digs = 0; return null; }
  if (c.digs > w.t) { c.pose = 'eat'; if (w.rnd() < dt * 0.7) { const on = ['street', 'laneA', 'laneB'][Math.floor(w.rnd() * 3)]!, l = levelOf(w, on)!, x = c.x + (w.rnd() - 0.5) * 130; drop(w, x, l.y(w, x), on, w.rnd() < 0.5 ? 'scrap' : 'seed'); spray(w, c.x + c.dir * 16, c.y - 14, 2, '#FF9AC4', 50); } return still('graze'); }
  if (c.digs) { c.digs = 0; c.pose = null; c.cool2 = w.t + 50 + w.rnd() * 40; c.hunger = 0; return null; }
  if (c.path?.length || c.via || w.t < c.cool2) return null;
  const X = BINS.reduce((a, b) => (Math.abs(px(b) - c.x) < Math.abs(px(a) - c.x) ? b : a)), x = px(X) - 8; if (c.on === 'street' && Math.abs(x - c.x) < 16) { c.digs = w.t + 8 + w.rnd() * 6; c.dir = 1; saw(w, 'a raccoon dog opens a bin'); return null; }
  if (!(w.t < c.asks)) { c.asks = w.t + 6; send(w, c, 'street', x); } return null;
};
// ---- the small robot that is lost: it stops one of the people, is shown the way, and rolls behind them to the station
const bolt: Meet = (w, c, dt, fd) => {
  if (c.leaves) { c.pose = null; if (w.t > c.leaves) { kill(w, c); saw(w, 'the small robot takes the train'); } return still(); }
  const o = c.guide; if (o) {
    c.pose = null; if (o.dead || o.gone || o.rides || w.t > c.guideTo) { c.guide = null; return null; }
    if (w.t < c.shown) return still('look'); if (!c.told) { c.told = true; o.act = null; const s = { at: 2830, on: 'street', does: 'point', secs: [4, 6] as [number, number] }; if (send(w, o, 'street', 2830)) o.task = { s, x: o.goal, on: 'street', there: false, left: 5 }; }
    if (c.on === 'street' && Math.abs(c.x - 2830) < 70) { c.guide = null; c.leaves = w.t + 5; cry(c, '♥', 3); cry(o, '♥', 3); act(w, o, 'wave', 3, c.x); saw(w, 'the lost robot is at the station'); return still(); }
    if (c.on !== o.on && !o.via && !c.path?.length) send(w, c, o.on, o.x); const d = (c.path?.length ? c.path[0].x : o.x - o.dir * 30) - c.x; return Math.abs(d) > 8 ? { gx: d, gy: 0, k: clamp(Math.abs(d) / 26, 0.5, 2.4), mode: 'roam' } : still();
  }
  c.pose = 'sad'; if (w.rnd() < dt * 0.14) cry(c, '?', 1.8);
  if (w.rnd() < dt * 0.4) { const p = person(w, c.x, c.y, 74, (q) => free(q) && q.on === c.on && !q.dress.chair && !['musician', 'child'].includes(q.sp)); if (p) { c.guide = p; c.told = false; c.shown = w.t + 3.2; c.guideTo = w.t + 150; act(w, p, 'point', 3.2, c.x); cry(c, '?', 1.4); saw(w, 'somebody shows the lost robot the way'); } }
  return null;
};
// ---- the heron on the roof of a moored boat: it stands for long, takes a step or two, stands, and now and then has a fish out of the canal
const heron: Meet = (w, c, dt) => {
  if (c.holds) { c.pose = 'sit'; if ((c.meal -= dt) < 0) { c.holds = null; cry(c, '♥'); } return still(); }
  if (c.strikes > 0) { c.pose = 'eat'; if ((c.strikes -= dt) <= 0 && w.rnd() < 0.4) { c.holds = 'fishy'; c.meal = 3; saw(w, 'the heron strikes'); } return still('hunt'); }
  if (w.t > (c.cool2 ?? 0) + 1.6) { c.cool2 = w.t + 7 + w.rnd() * 12; if (w.rnd() < 0.3) c.strikes = 0.5; }
  c.pose = w.t < c.cool2 ? 'sit' : null; return c.pose ? still() : null;
};
// ---- the fox of the shrine: who comes by bows to it, and leaves it something
const fox: Meet = (w, c, dt, fd) => {
  if (fd < Infinity) return null; if (c.bows > w.t) { c.pose = 'sit'; return still(); } if (c.pose) c.pose = null;
  if (!(w.t < c.cool2) && !c.via && w.rnd() < dt * 0.8) { const o = person(w, c.x, c.y, 110, free); if (o) { c.bows = w.t + 2.6; c.cool2 = w.t + 40; c.dir = o.x > c.x ? 1 : -1; act(w, o, 'bow', 2.4, c.x); cry(o, '♥', 2); const l = levelOf(w, c.on); if (l) for (const d of [16, 25]) drop(w, c.x + c.dir * d, l.y(w, c.x), c.on, 'scrap'); saw(w, 'somebody bows to the fox'); } }
  return null;
};
const duckling: Meet = (w, c, _dt, fd) => { if (fd < 40) return null; const o = w.list.find((q: any) => q.sp === 'duck'); if (!o) return null; const i = w.list.filter((q: any) => q.sp === c.sp).indexOf(c), d = o.x - o.dir * (24 + i * 15) - c.x; c.beside = Math.abs(d) < (c.beside ? 14 : 4); return c.beside ? still('roam') : { gx: d, gy: 0, k: clamp(Math.abs(d) / 22, 0.3, 1.9), mode: 'roam' }; };   // one behind the other, all behind the same duck
// ---- guests. Most walk or fly off when their time is over (land.ts). Who lives on a step, in the grass or at a sign goes down behind its edge, and what is light, or under the water, fades.
const over = (w: any, c: any) => c.until < w.t, WET = new Set(['otter', 'seal', 'turtle', 'frog']);
const down = (stays?: Meet): Meet => (w, c, dt, fd) => {
  if (!over(w, c)) return stays?.(w, c, dt, fd) ?? null;
  c.down = (c.down ?? 0) + dt; c.pose = `in${clamp(Math.ceil(c.down * 5), 1, 3)}`; if (c.down > 0.6) { if (WET.has(c.sp)) spray(w, c.x, c.y + 6, 8); kill(w, c); } return { ...still(), first: true };
};
const lies = (poses: (string | null)[]): Meet => (w, c) => { c.pose = poses[Math.floor(w.t / 13 + c.id) % poses.length]!; return still(); };   // it has come out of the water to lie there
const faint = (way?: Meet): Meet => (w, c, dt, fd) => { c.lit = clamp((c.lit ?? 0) + (over(w, c) ? -dt : dt) / 1.6, 0, 1); if (over(w, c) && !c.lit) { kill(w, c); return still(); } return way?.(w, c, dt, fd) ?? null; };
const LAMPS: Record<string, [number, number][]> = { neonfish: [[547, 33], [728, 49]], lightray: [[985, 114], [1292, 115]] };   // where their light comes from: the tops of two tall signs, the roof of the station and that of the book shop
const fishes: Meet = (w, c) => { const i = c.slot ?? 0, [X, y] = c.lamp, a = w.t * 0.3 + i * Math.PI * 2 / 3; c.pal = GLOWS[i % 3]; const gx = px(X) + Math.cos(a) * 120 - c.x, gy = py(w, y - 15 - i % 2 * 5 + Math.sin(a * 2) * 4) - c.y; return { gx, gy, k: clamp(Math.hypot(gx, gy) / 16, 0.3, 3), mode: 'roam', turn: 4, first: true }; };
const ray: Meet = (w, c) => { const [X, y] = c.lamp, a = w.t * 0.13 + c.seed, gx = px(X) + Math.cos(a) * 130 - c.x, gy = py(w, y - 42 + Math.sin(a * 2.3) * 5) - c.y; return { gx, gy, k: clamp(Math.hypot(gx, gy) / 20, 0.3, 3), mode: 'roam', turn: 2, first: true }; };
const holo = (way: Meet): Meet => faint((w, c, dt, fd) => { c.lamp ??= LAMPS[c.sp]!.reduce((a, b) => (Math.abs(px(b[0]) - c.home) < Math.abs(px(a[0]) - c.home) ? b : a)); return way(w, c, dt, fd); });
const crab: Meet = (w, c, dt) => { if (!over(w, c) || c.via) return null; c.row = (c.row ?? 0) + dt * 12; if (c.row > 21) { spray(w, c.x, c.y + 6, 6); kill(w, c); } return { ...still('roam'), first: true }; };   // over the edge of the quay and down its wall
const squirrel: Meet = (w, c) => { if (over(w, c) && c.on === 'gate' && !c.via && !c.path?.length) send(w, c, 'street', 200); return null; };   // from the gate it has to come down first
const bow: Meet = (w, c, dt, fd) => { // the deer of the shrine know what a bow brings
  if (fd < Infinity || over(w, c)) { c.pose = null; return null; } if (c.bows > w.t) { c.pose = 'eat'; return still(); } if (c.pose) c.pose = null;
  if (!(w.t < c.cool2) && w.rnd() < dt * 0.8) { const o = person(w, c.x, c.y, 96, free); if (o) { c.bows = w.t + 2.4; c.cool2 = w.t + 26; c.dir = o.x > c.x ? 1 : -1; act(w, o, 'bow', 2.4, c.x); cry(o, '♥', 2); const l = levelOf(w, c.on); if (l) for (let i = 0; i < 3; i++) drop(w, c.x + c.dir * (8 + i * 9), l.y(w, c.x), c.on); saw(w, 'a deer bows'); } }
  return null;
};
const guests: Record<string, Meet> = { otter: down(lies(['sit', null, 'sit'])), seal: down(lies([null, 'sleep'])), turtle: down(), frog: down(), beetle: down(), snail: down(), gecko: down(), crab, squirrel, deer: bow, doe: bow, neonfish: holo(fishes), lightray: holo(ray), koi: faint(), dace: faint(), catfish: faint(), herring: faint(), jelly: faint(), firefly: faint() };
// What is no body: a picture of light with the beam it hangs in, what swims under the surface, half seen from above, and a spark that goes out
const cell = (v: number) => Math.round(v / G) * G, frame = (q: any, n: number): string[] => { const F = ART[q.sp]!; return F[Math.floor(n + q.id) % F.length]!; };
export const bodies: Record<string, (c: Ctx, q: any, t: number, w: any) => void> = {
  holo(c, q, t, w) {
    if (!q.lit || !q.lamp) return; const rows = frame(q, t * 12), x = cell(px(q.lamp[0])), y = cell(py(w, q.lamp[1])), high = y - q.y, wide = rows[0]!.length * q.S.px * 0.42;
    c.fillStyle = q.pal.l; c.globalAlpha = q.lit * 0.13; for (let b = y - G; b > q.y; b -= G * 2) { const u = (y - b) / high, h = Math.max(G, cell(wide * u)); c.fillRect(cell(x + (q.x - x) * u) - h, b, h * 2, G); }
    c.globalAlpha = q.lit; c.fillRect(x - G * 2, y - G, G * 4, G); c.globalAlpha = q.lit * (h2(Math.floor(t * 9), q.id, 3) < 0.06 ? 0.25 : 0.72); spr(c, rows, q.pal, q.x, q.y, q.dir, q.S.px); c.globalAlpha = 1;
  },
  deep(c, q, t) { if (!q.lit) return; const rows = frame(q, t * (q.sp === 'jelly' ? 0.8 : 3)); c.globalAlpha = q.lit * (q.S.glow ? 0.9 : 0.6); spr(c, rows, q.pal, q.x, q.y + 9 - rows.length * q.S.px / 2, q.dir, q.S.px); c.globalAlpha = 1; },
  spark(c, q, t) { if (!q.lit) return; c.globalAlpha = q.lit; spr(c, frame(q, t * 2), q.pal, q.x, q.y, q.dir, q.S.px); c.globalAlpha = 1; },
};
const own: Record<string, Meet> = { crow: thief(['eat', 'sell', 'buy'], 'dumpling', 'a crow takes a dumpling'), gull: thief(['fish'], 'fishy', 'a gull takes a fish'), pigeon, moth, cat, dog, pup: dog, tanuki, bolt, heron, fox, duckling, ...guests };

// ---- drones: they fetch a parcel, find the window, wait until it is taken in, and fly for the next one. Three heights, so none meets another.
const DEPOTS: [number, number][] = [[1374, 150], [1206, 134], [946, RAIL - 46]], DOORS: [number, number][] = [[414, 58], [402, 88], [452, 116], [427, 144], [513, 26], [522, 154], [782, 128], [801, 152], [838, 90], [1096, 146], [1128, 166], [1186, 166], [1222, 166], [1270, 130], [1300, 150], [1286, 130], [198, GY - 58], [236, GY - 48], [352, GY - 54]];
const drone = carrier(DEPOTS, DOORS, 1900, px, py);
export const brains = { drone };

// ---- once a tick: the weather, and what happens between two or more
export const PUDDLES: [string, number][] = [['laneA', 484], ['laneA', 548], ['laneB', 632], ['laneC', 706], ['laneB', 818], ['laneC', 884], ['laneA', 938], ['laneC', 1012], ['laneB', 1160], ['laneC', 1236]];
export function stage(w: any, dt: number) {
  const m = mine(w), folk: any[] = w.list.filter((o: any) => o.S.folk && o.dress && !o.gone && !o.rides);
  // the rain comes and goes with the hours, never quite dry, and mostly hard enough for umbrellas; a cloudburst is a moment of its own (neon-big.ts)
  if (w.moment?.id !== 'burst') { const n = (w.day ?? 0) * 24 + (w.hour ?? 12), want = clamp(noise(n * 0.8 + w.t / 210, 77) * 0.95 + 0.06, 0.12, 0.86); m.rain += (want - m.rain) * Math.min(1, dt * 0.2); m.wind += (noise(n + w.t / 60, 78) * 0.16 - m.wind) * Math.min(1, dt * 0.3); }
  if (w.storm > (m.storm ?? 0) + 1e-6) m.rain = Math.min(1.1, m.rain + dt * 0.2);   // the owner has asked for a storm: the view raises it a little each frame
  w.rain = Math.min(0.48, m.rain * 0.8); w.storm = m.storm = clamp((m.rain - 0.88) * 5, 0, 1);
  // a little is always lying about: on the lanes, before the stall, under the benches
  m.crumbs = (m.crumbs ?? 0) + dt; if (m.crumbs > 0.33) { m.crumbs = 0; if (w.food.length < 30) { const at = w.cam + w.rnd() * w.W, X = at / 3, can = X < 172 ? ['lawnA', 'lawnB', 'lawnC'] : X > 1342 || X < 372 ? ['street'] : ['street', 'laneA', 'laneB', 'laneC'], on = can[Math.floor(w.rnd() * can.length)]!, l = levelOf(w, on)!; if (at > l.a && at < l.b) drop(w, at, l.y(w, at), on, w.rnd() < 0.08 ? 'scrap' : 'seed'); } }
  couple(w, folk, PAIR, dt);
  { const herd = w.list.filter((o: any) => o.until > w.t && ['deer', 'doe', 'fawn'].includes(o.sp)); if (herd.length > 1) herd[0].until = w.t; }   // one of the deer at a time: when another comes the first goes home
  for (const o of folk) {
    if (o.on === 'cradle' && !o.via) { const l = levelOf(w, 'cradle'); if (l) o.y = feet(w, l, o.x); }
    const does = o.act ? '' : o.mode; o.every = (o.every ?? w.rnd() * 2) - dt; if (o.every > 0) continue; o.every = 1;
    if (habits(w, o, does, folk)) continue;
    if (does === 'feed') { o.every = 0.8; const l = levelOf(w, o.on)!, x = clamp(o.x + o.dir * (24 + w.rnd() * 62), l.a + 6, l.b - 6); drop(w, x, l.y(w, x), o.on); if (!(w.t < o.calls)) { o.calls = w.t + 5; const g = w.groups.find((q: any) => q.sp === 'pigeon' && q.n && !q.sit && Math.abs(q.cx - o.x) < 900 && w.hour > 5.6 && w.hour < 21.4); if (g) { g.sit = 22; for (const c of w.list) if (c.g === g) { c.rests = 0; c.sit = { on: o.on, x: clamp(o.x + o.dir * (26 + (c.slot % 6) * 17 + w.rnd() * 9), l.a + 6, l.b - 6), until: 0, secs: 16 + w.rnd() * 9 }; } saw(w, 'pigeons are fed'); } } }
    else if (does === 'splash') { o.every = 0.9; const l = levelOf(w, o.on)!, y = l.y(w, o.x) + (o.row || 0); spray(w, o.x, y, 9, '#92F0E4', 95); saw(w, 'a child jumps into a puddle'); for (const q of folk) if (q !== o && q.sp !== 'child' && q.act?.k !== 'flee' && Math.abs(q.x - o.x) < 62 && Math.abs(q.y - o.y) < 30) { act(w, q, 'flee', 0.7, o.x); cry(q, '!', 0.9); saw(w, 'people step back from a splash'); } }
    else if (does === 'fish') { o.every = 1.6; if (o.load === 'fishy') { if (w.rnd() < 0.2) o.load = null; } else if (w.rnd() < 0.035) { o.load = 'fishy'; act(w, o, 'wave', 2.4); cry(o, '!', 2); saw(w, 'an angler lands a fish'); spray(w, o.x + o.dir * 30, py(w, GY + 16), 8); o.every = 14; } }
    else if (does === 'walk' && o.sp !== 'child' && w.rain > 0.12) { const l = levelOf(w, o.on); if (l) for (const [id, X] of PUDDLES) if (id === o.on && Math.abs(px(X) - o.x) < 60) { const to = (o.row || 0) > 5 ? 11 : -5; if (o.row !== to) { o.row = to; if (Math.hypot(o.vx) > 5) saw(w, 'somebody walks round a puddle'); } } }
  }
  for (const c of w.list) if (c.fetch) { if (w.t > c.fetch.until || !c.on) c.fetch = null; }
  // whoever drives through a puddle splashes those beside it
  for (const r of w.list) if (r.sp === 'courier' && !r.gone && r.halt <= 0) for (const [id, X] of PUDDLES) if (id === 'laneB' && Math.abs(px(X) - r.x) < 9 && !(w.t < r.wetAt)) { r.wetAt = w.t + 1; const l = levelOf(w, id)!; spray(w, r.x, l.y(w, r.x), 16, '#AEB9DE', 130); for (const q of folk) if (Math.abs(q.x - r.x) < 70 && Math.abs(q.y - r.y) < 60 && q.act?.k !== 'flee') { act(w, q, 'flee', 0.8, r.x); cry(q, '!', 1); saw(w, 'a bicycle splashes people'); } }
  if (m.look && w.moment) w.moment.x = px(m.look.x);
}
{ const old = own.dog!; own.dog = (w, c, dt, fd) => { if (c.fetch) { const d = c.fetch.x - c.x; return Math.abs(d) > 8 ? { gx: d, gy: 0, k: 1.8, mode: 'play' } : still(); } return old(w, c, dt, fd); }; own.pup = own.dog; }
export const meets = nerves(cast, own);

// ---- on the wet street everybody has a second self upside down: broken light, not a copy. On grass and roofs a shadow is enough.
export function under(c: Ctx, q: any, t: number, w: any) {
  if (q.gone || q.S.far || q.rides || q.S.body !== 'sprite' && !q.S.folk) return; const on = q.on ?? '', wide = q.S.folk ? 11 : Math.min(26, q.S.hh ?? q.S.r); if (!on || q.via || on === 'sign') return;
  const y = q.y + 8, wet = on === 'street' || on.startsWith('lane'); if (!wet) { c.globalAlpha = 0.3; c.fillStyle = '#06060E'; c.fillRect(Math.round(q.x - wide), Math.round(y - 1), wide * 2, 3); c.globalAlpha = 1; return; }
  c.globalAlpha = 0.4; c.fillStyle = '#06060E'; c.fillRect(Math.round((q.x - wide) / G) * G, Math.round(y), wide * 2, 3); const tall = q.S.folk ? 42 : (q.S.r + 6), cols = q.S.folk ? [q.dress?.legs ?? '#2C2D55', q.dress?.coat, q.dress?.coat, q.dress?.trim ?? '#AEB9DE'] : [q.S.dot, q.S.dot];
  for (let j = 0; j * 6 < tall; j++) { const k = j * 6 / tall, a = Math.sin(t * 2.3 + j * 1.9 + q.id) * (1 + k * 4), hw = wide * (0.72 - k * 0.3) * (0.8 + 0.25 * Math.sin(j * 2.7 + q.id)); c.globalAlpha = 0.3 * (1 - k * 0.75); c.fillStyle = cols[Math.min(cols.length - 1, Math.floor(k * cols.length))] ?? '#48407F'; c.fillRect(Math.round((q.x + a - hw) / G) * G, Math.round(y + 3 + j * 6), Math.max(3, Math.round(hw * 2 / G) * G), 3); }
  c.globalAlpha = 1;
}
