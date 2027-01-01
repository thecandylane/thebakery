// Orbit: towns that hang in the open space beside a planet with a ring. The rule of the picture: space is empty and wide, people and what they brought along live on the decks, all light is cool, and the bakery is the only
// warm one. orbit-sky.ts and orbit-town.ts paint it once, orbit-move.ts moves it, orbit-places.ts says where one can stand, orbit-cast.ts, orbit-folk.ts and orbit-life.ts are who lives in it, orbit-guests.ts who comes by, orbit-ride.ts is
// what flies, orbit-big.ts the big moments. This file puts them together into a world (realm.ts).
import { FLEETS, PENNANTS } from './fleets.ts';
import type { Realm, Ride } from '../realm.ts';
import { ART, PALS } from './orbit-art.ts';
import './orbit-ride.ts';
import { moments } from './orbit-big.ts';
import { called, cast, flocks, keeps } from './orbit-cast.ts';
import { LOADPAL, LOADS, folk, people } from './orbit-folk.ts';
import { bodies, brains, meets, stage, under } from './orbit-life.ts';
import { G, smooth } from './neon-kit.ts';
import type { Ctx } from './neon-kit.ts';
import { back, brush, front, inView, mid, oyOf, put, px, py } from './orbit-move.ts';
import { band, levels, links } from './orbit-places.ts';
import { C, I, M, O, S } from './orbit-sky.ts';
import { GANTRY, LEVELS, LIFT, TRACK } from './orbit-town.ts';

const across = (y: number, dir: 1 | -1, amp = 6, waves = 3, by = 420): Ride['way'] => (w, u) => ({ x: dir > 0 ? -by + u * (4800 + by * 2) : 4800 + by - u * (4800 + by * 2), y: py(w, y + Math.sin(u * waves * 6.283) * amp), dir });
const between = (x0: number, y0: number, x1: number, y1: number, sag: number): Ride['way'] => (w, u) => ({ x: px(x0 + (x1 - x0) * u), y: py(w, y0 + (y1 - y0) * smooth(0, 1, u) + Math.sin(u * Math.PI) * sag) });
const HOOK: [number, number][] = [[975, 164], [975, GANTRY.y + 14], [1036, GANTRY.y + 14], [1036, 164]], LEGS = HOOK.slice(1).map((p, i) => Math.abs(p[0] - HOOK[i]![0]) + Math.abs(p[1] - HOOK[i]![1])), ALL = LEGS.reduce((a, b) => a + b);
const rides: Record<string, Ride> = {
  shuttle: { called: 'shuttle', art: 'shuttle', n: 1, v: 74, seats: 6, way: between(391, 152, 724, 112, 46), stops: [{ at: 0, secs: 11 }, { at: 1, secs: 11 }], glow: 26 },
  tug: { called: 'tug', art: 'tug', n: 1, v: 42, ring: true, way: across(290, -1, 3, 4), glow: 18 },                                       // the two that pass keep below the towns and the whales, where there is nothing but the planet
  freighter: { called: 'freighter', art: 'freighter', px: 2, n: 1, v: 15, ring: true, far: true, way: across(286, -1, 4, 1) },
  pod: { called: 'mining pod', art: 'pod', n: 1, v: 30, way: between(1540, 126, 1586, 212, 10), stops: [{ at: 0, secs: 8 }, { at: 1, secs: 7 }], glow: 16 },
  cart: { called: 'ore cart', art: 'cart', n: 1, v: 26, way: (w, u) => ({ x: px(TRACK.a + 12 + u * (TRACK.b - TRACK.a - 26)), y: py(w, LEVELS.rockC.y) }), stops: [{ at: 0, secs: 6 }, { at: 1, secs: 8 }] },
  scooter: { called: 'scooter', art: 'scooter', px: 2, n: 2, v: 70, way: between(1097, 214, 1358, 208, 50), stops: [{ at: 0, secs: 6 }, { at: 1, secs: 6 }], glow: 16 },   // from the yard to the rocks, under the garden
  // two that come seldom. The balloon goes up from the edge of the watchers' rock, over the sails, and down to the tower of the sun farm; the rocket comes from far off behind the towns and hangs under the square while its mail is taken in
  gondola: { called: 'balloon taxi', art: 'gondola', n: 1, v: 34, can: (w) => w.t % 420 < 120, way: (w, u) => ({ x: px(189 + 185 * smooth(0.35, 0.9, u)), y: py(w, 186 - 106 * smooth(0, 0.4, u) + 47 * smooth(0.8, 1, u)), dir: 1 }), stops: [{ at: 0, secs: 9 }, { at: 1, secs: 9 }] },
  rocket: { called: 'mail rocket', art: 'rocket', n: 1, v: 210, back: true, can: (w) => w.t % 540 > 480, way: (w, u) => ({ x: px(-140 + 1430 * (1 - (1 - u) ** 1.6)), y: py(w, 130 + 73 * smooth(0.3, 0.9, u)) }), stops: [{ at: 1, secs: 14 }], glow: 26 },
  crane: {
    called: 'loading crane', art: 'crate', n: 1, v: 30, stops: [{ at: 0, secs: 5 }, { at: 1, secs: 5 }],
    way: (w, u) => { let k = 0, a = u * ALL; while (k < 2 && a > LEGS[k]!) a -= LEGS[k++]!; const p = HOOK[k]!, q = HOOK[k + 1]!, f = Math.min(1, a / LEGS[k]!); return { x: px(p[0] + (q[0] - p[0]) * f), y: py(w, p[1] + (q[1] - p[1]) * f), dir: 1 }; },
    body(c, q, _t, w) {
      const x = Math.round(q.x / G) * G, y = Math.round(q.y / G) * G, top = Math.round(py(w, GANTRY.y + 2)), r = (col: string, a: number, b: number, wide: number, high: number) => { c.fillStyle = col; c.fillRect(x + a, b, wide, high); };
      r('#8E969E', -12, top - 3, 27, 6); r('#D8E0E6', -12, top - 3, 27, 2); for (const a of [-6, 6]) r('#535B66', a, top + 3, 3, Math.max(0, y - top - 42)); r('#D8E7FF', -9, y - 42, 21, 3); r('#535B66', 0, y - 39, 3, 9);
      if (q.way > 0) { r('#34437C', -30, y - 30, 60, 30); r('#7F9FE6', -30, y - 30, 60, 3); for (let i = -24; i < 27; i += 9) r('#7F9FE6', i, y - 24, 3, 21); } else r('#D8E7FF', -3, y - 30, 9, 3);
    },
  },
};

// ---- the long line: a cable from float to float over the whole world. Vessels lie at it, and the red lamp of Needs You stands on one of its floats
const flown = new Map<number, number>(), BUOY = 60; let clock = 0;   // where pennants flew a moment ago: each stands on a small buoy under the vessels, so that it covers no name
const buoyAt = (w: any, X: number) => BUOY + Math.round(Math.sin((w.t ?? 0) * 0.6 + X) * 1);
const SPAN = 120, LINE = 20, FLOAT = 720;
const lineAt = (X: number) => { const u = ((X % SPAN) + SPAN) % SPAN / SPAN; return LINE + Math.sin(u * Math.PI) * 7; };
function hung(c: Ctx, w: any, t: number) {
  const b = brush(c, w), a = -b.ox; clock = t;
  for (let X = Math.floor(a / 3) * 3; X < a + b.cw; X += 3) { put(b, X, lineAt(X), 3, 1, I[1]!); if ((X / 3 + Math.floor(t * 3)) % 40 === 0) put(b, X, lineAt(X), 2, 1, S[2]!); }
  for (let X = Math.floor(a / SPAN) * SPAN; X < a + b.cw + 8; X += SPAN) { const y = LINE + Math.round(Math.sin(t * 0.7 + X) * 0.6); put(b, X - 3, y - 2, 7, 5, C[0]!); put(b, X - 3, y - 2, 7, 1, C[2]!); put(b, X - 2, y - 3, 5, 1, C[1]!); put(b, X - 2, y + 3, 5, 1, I[0]!); put(b, X - 1, y, 3, 1, Math.sin(t * 1.3 + X) > 0.6 ? M[1]! : M[0]!); if (X === FLOAT) { put(b, X, y - 9, 1, 6, I[2]!); put(b, X - 2, y - 11, 5, 2, I[1]!); } }
  for (const [x, at] of flown) { if (Math.abs(t - at) > 2) { flown.delete(x); continue; } const X = Math.round(x / G), y = buoyAt(w, X); if (!inView(b, X - 8, 18)) continue; put(b, X - 3, y, 8, 3, C[1]!); put(b, X - 3, y, 8, 1, C[2]!); put(b, X - 2, y + 3, 6, 2, I[1]!); put(b, X, y + 5, 2, 2 + Math.round(Math.sin(t * 5 + X)), S[1]!); put(b, X - 7, y + 1, 4, 1, I[2]!); put(b, X - 9, y - 1, 3, 5, S[0]!); put(b, X + 5, y + 1, 4, 1, I[2]!); put(b, X + 8, y - 1, 3, 5, S[0]!); }
  if (inView(b, LIFT.x, LIFT.w)) { // the lift, and who stands in it
    const who = w.list?.find((o: any) => o.via?.l.how === 'lift' && o.x > px(LIFT.x - 8) && o.x < px(LIFT.x + 22)), u = 0.5 - 0.5 * Math.cos(t * 0.11), y = who ? (who.y + 8) / G - b.oy : LEVELS.yard.y - (LEVELS.yard.y - LEVELS.quay.y) * smooth(0.1, 0.9, u), x = LIFT.x + 1;
    put(b, x, y - 23, LIFT.w - 2, 23, O[2]!); put(b, x, y - 23, LIFT.w - 2, 1, S[2]!); put(b, x, y - 1, LIFT.w - 2, 1, C[1]!); put(b, x, y - 23, 1, 23, I[2]!); put(b, x + LIFT.w - 3, y - 23, 1, 23, I[1]!); put(b, x + 2, y - 21, LIFT.w - 6, 1, S[1]!);
  }
}

export const realm: Realm = {
  bubble: { fill: '#EEF6FF', ink: '#1C2650', edge: '#86AEE6' }, many: { 'jet post': 'jet post carriers', 'star krill': 'star krill' },   // cool, as all but the bakery
  id: 'orbit', name: 'Orbit',
  cast, called, art: { ...ART, ...Object.fromEntries(Object.entries(LOADS).map(([k, rows]) => [k, [rows]])) }, pal: { ...PALS, ...Object.fromEntries(Object.keys(LOADS).map((k) => [k, LOADPAL])) },
  does: { float: 'floating on its line', work: 'mending something', strum: 'playing', dig: 'digging' },
  flocks, keeps, brains, meets, bodies,
  levels, links, band,
  folk, figure: people, rides,
  food: { k: 'seed', most: 24, falls: true, col: '#EEE3C8' },
  moments, stage, dust: ['#8B8886', '#D8E7FF', '#3FA99B'],
  roster: ['drone', 'sunsail', 'probe'],   // what may hang anywhere in the open: whoever walks needs a deck, and most of a screen has none
  fleet: FLEETS.orbit, pennant: PENNANTS.orbit,
  berth: (w, x) => ({ x, y: py(w, 33), rock: 1.5 }),
  moor(c, w, x, y) { const X = Math.round(x / G), up = Math.round(lineAt(X)) + oyOf(w); c.fillStyle = brush(c, w).pal[I[2]!]!; for (let a = up; a < Math.round(y / G); a += 2) c.fillRect(X * G, a * G, G, G); },   // a thin tether to the long line
  flag: (w, x) => { flown.set(x, clock); return py(w, buoyAt(w, Math.round(x / G))); }, alarm: { x: px(FLOAT) + 1, y: (w) => py(w, LINE - 13) },
  draw: { back, mid(c, w, t) { mid(c, w, t); hung(c, w, t); }, front, under, lamps: () => [] },
};
