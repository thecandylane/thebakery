// Neon rain: a town by night in the rain. The rule of the picture: everything is cold, violet, cyan and pink, and the bakery is the only warm light in it.
// neon-paint.ts and neon-town.ts paint it once, neon-move.ts moves it, neon-places.ts says where one can stand, neon-cast.ts, neon-folk.ts and neon-life.ts are who lives in it, neon-ride.ts is what
// drives, neon-big.ts the big moments. This file puts them together into a world (realm.ts).
import { FLEETS, PENNANTS } from './fleets.ts';
import type { Realm, Ride } from '../realm.ts';
import { ART, PALS } from './neon-art.ts';
import './neon-ride.ts';
import { moments, sign } from './neon-big.ts';
import { called, cast, flocks, keeps } from './neon-cast.ts';
import { LOADPAL, LOADS, folk, people } from './neon-folk.ts';
import { AT, C, GY, N, RAIL } from './neon-ink.ts';
import { G } from './neon-kit.ts';
import type { Ctx } from './neon-kit.ts';
import { bodies, brains, meets, stage, under } from './neon-life.ts';
import { back, brush, front, gone, inView, mid, mine, put, px, py } from './neon-move.ts';
import { PLAT, wireAt } from './neon-paint.ts';
import { BERTHS, CRADLE, STEPS, band, cradleY, levels, links } from './neon-places.ts';
import { CRANE } from './neon-town.ts';

const across = (y: number, dir = 1, by = 260): Ride['way'] => (w, u) => ({ x: dir > 0 ? -by + u * (4800 + by * 2) : 4800 + by - u * (4800 + by * 2), y: py(w, y), dir });
const lane = (y: number, dir: number, amp = 3): Ride['way'] => (w, u) => { const p = across(y, dir)(w, u); return { ...p, y: p.y + Math.sin(u * 40) * amp }; };
const afloat = (a: number, b: number, beat: number): Ride['way'] => (w, u) => ({ x: px(a + u * (b - a)), y: py(w, GY + 29) + Math.sin(w.t * beat) * 2 });
// The hook of the crane: up from the ship, along the beam, down at the quay, and back empty
const HOOK: [number, number][] = [[1476, GY], [1476, CRANE.top + 40], [1417, CRANE.top + 40], [1417, GY]], LEGS = HOOK.slice(1).map((p, i) => Math.abs(p[0] - HOOK[i]![0]) + Math.abs(p[1] - HOOK[i]![1])), ALL = LEGS.reduce((a, b) => a + b);
const hook: Ride['way'] = (w, u) => { let k = 0, a = u * ALL; while (k < 2 && a > LEGS[k]!) a -= LEGS[k++]!; const p = HOOK[k]!, q = HOOK[k + 1]!, f = Math.min(1, a / LEGS[k]!); return { x: px(p[0] + (q[0] - p[0]) * f), y: py(w, p[1] + (q[1] - p[1]) * f), dir: 1 }; };
const rides: Record<string, Ride> = {
  train: { called: 'elevated train', art: 'train', n: 2, v: 250, back: true, seats: 9, way: across(RAIL, 1, 900), stops: [{ at: (px((PLAT.a + PLAT.b) / 2) + 900) / 6600, secs: 11 }] },
  taxi: { called: 'air taxi', art: 'taxi', n: 2, v: 150, ring: true, back: true, way: lane(26, 1), glow: 20 },
  racer: { called: 'racer', art: 'racer', n: 1, v: 260, ring: true, back: true, way: lane(44, -1, 5), glow: 20 },
  van: { called: 'air van', art: 'van', n: 2, v: 110, ring: true, back: true, way: lane(8, -1), glow: 20 },
  airbus: { called: 'air bus', art: 'airbus', n: 1, v: 70, ring: true, far: true, way: across(66, 1) },
  airship: { called: 'airship', art: 'airship', n: 1, v: 11, ring: true, far: true, way: across(42, -1) },
  canalboat: { called: 'canal boat', art: 'canalboat', n: 1, v: 15, way: afloat(208, 334, 1.1), stops: [{ at: 0.33, secs: 9 }], seats: 3 },
  ferry: { called: 'harbour ferry', art: 'ferry', n: 1, v: 20, way: afloat(1392, 1562, 0.8), stops: [{ at: 0.02, secs: 12 }, { at: 0.98, secs: 12 }], seats: 6 },
  courier: { called: 'bicycle courier', art: 'courier', px: 2, n: 1, v: 118, way: (w, u) => ({ x: px(380 + u * 950), y: py(w, GY + 27) }), stops: [{ at: 0.13, secs: 4 }, { at: 0.47, secs: 5 }, { at: 0.8, secs: 4 }], glow: 24 },
  crane: {
    called: 'dock crane', art: 'crate', n: 1, v: 30, way: hook, stops: [{ at: 0, secs: 5 }, { at: 1, secs: 5 }],
    body(c, q, _t, w) {
      const x = Math.round(q.x / G) * G, y = Math.round(q.y / G) * G, top = Math.round(py(w, CRANE.top)), r = (col: string, a: number, b: number, wide: number, high: number) => { c.fillStyle = col; c.fillRect(x + a, b, wide, high); };
      r('#48407F', -12, top - 3, 27, 6); for (const a of [-6, 6]) r('#61539B', a, top + 3, 3, y - top - 48); r('#AEB9DE', -9, y - 48, 21, 3); r('#61539B', 0, y - 45, 3, 9);
      if (q.way > 0) { r('#651652', -33, y - 36, 66, 36); r('#A8226C', -33, y - 36, 66, 3); for (let i = -27; i < 30; i += 9) r('#A8226C', i, y - 30, 3, 27); } else r('#AEB9DE', -3, y - 36, 9, 3);
    },
  },
};

// ---- what hangs and moves between the painted town and those who live in it: the lift, the board of the window cleaners, the lamp of Needs You
function hung(c: Ctx, w: any, t: number) {
  const b = brush(c, w), lift = PLAT.a + 6, X = AT + 262;
  if (inView(b, lift, 9)) {
    const who = w.list?.find((o: any) => o.via?.l.how === 'lift'), y = who ? (who.y + 8) / G - (b.oy) : GY - (GY - RAIL) * (0.5 - 0.5 * Math.cos(t * 0.16)) ** 3;
    put(b, lift, y - 22, 9, 22, C[1]!); put(b, lift + 1, y - 21, 7, 20, gone(w, lift) ? C[0]! : C[2]!); put(b, lift + 1, y - 21, 7, 2, C[4]!); put(b, lift + 4, y - 19, 1, 18, C[1]!); put(b, lift, y - 1, 9, 1, N[6]!);
  }
  if (inView(b, CRADLE.a - 2, 44)) {
    const y = Math.round(cradleY(w)), a = CRADLE.a;
    for (const x of [a + 1, CRADLE.b - 2]) { put(b, x, 44, 1, y - 44, N[5]!); put(b, x - 1, 42, 3, 2, N[7]!); }   // two arms at the edge of the roof
    put(b, a - 1, y, 38, 2, N[7]!); put(b, a - 1, y + 2, 38, 1, N[2]!); put(b, a + 1, y - 11, 34, 1, N[6]!); put(b, a + 17, y - 5, 5, 5, C[2]!); put(b, a + 17, y - 5, 5, 1, C[4]!);
  }
  if (inView(b, AT + 368, 70)) { put(b, AT + 368, 64, 69, 1, N[7]!); put(b, AT + 368, 65, 69, 1, N[2]!); for (const x of [AT + 370, AT + 433]) put(b, x, 60, 2, 5, N[5]!); }   // the rail the fish hangs from: cats and crows like it
  for (const [a, e] of STEPS) if (inView(b, a, e - a)) { put(b, a, GY + 8, e - a, 1, N[6]!); put(b, a, GY + 9, e - a, 2, N[3]!); for (const x of [a + 2, e - 4]) put(b, x, GY + 11, 2, 2, N[1]!); }   // steps at the water, for who comes out of it
  if (inView(b, X - 4, 9)) { const y = wireAt(0, X); put(b, X, y, 1, 4, N[4]!); put(b, X - 3, y + 4, 7, 9, N[1]!); put(b, X - 3, y + 4, 7, 1, N[5]!); put(b, X - 1, y + 7, 3, 3, N[3]!); }
}

// A vessel lies on the canal or in the harbour, at the free place nearest to where its machine is; who is asked for again in the same moment gets the same place.
function berth(w: any, x: number) {
  const m = mine(w); if (m.at !== w.t || !m.taken) { m.at = w.t; m.taken = new Map(); } let at = m.taken.get(x);
  if (at === undefined) { const used = new Set(m.taken.values()), free = BERTHS.filter((b) => !used.has(b)); at = (free.length ? free : BERTHS).reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); m.taken.set(x, at); }
  return { x: at, y: py(w, GY + 45 + BERTHS.indexOf(at) % 2 * 4), rock: 2 };
}

export const realm: Realm = {
  bubble: { fill: '#101D38', ink: '#EAF7FF', edge: '#5FDCEB' },   // cool, as all but the bakery
  id: 'neon', name: 'Neon rain',
  cast, called, art: { ...ART, ...Object.fromEntries(Object.entries(LOADS).map(([k, rows]) => [k, [rows]])) }, pal: { ...PALS, ...Object.fromEntries(Object.keys(LOADS).map((k) => [k, LOADPAL])) },
  does: { fish: 'fishing', stand: 'standing' },
  flocks, keeps, brains, meets, bodies,
  levels, links, band,
  folk, figure: people, rides,
  food: { k: 'seed', most: 0, falls: true, col: '#AEB9DE' },   // none by chance, or it would lie on the wires: stage puts it where people walk
  moments, stage, dust: ['#5D6A98', '#48407F', '#AEB9DE'],
  roster: ['cat', 'fox', 'crow', 'pup', 'owl', 'tanuki', 'pigeon', 'gull'],
  fleet: FLEETS.neon, pennant: PENNANTS.neon,
  berth,
  flag: (w, x) => py(w, x > px(AT) && x < px(AT + 500) ? wireAt(1, x / G) : GY - 60), alarm: { x: px(AT + 262) + 1, y: (w) => py(w, wireAt(0, AT + 262) + 8) },
  draw: { back, mid(c, w, t) { mid(c, w, t); sign(c, w, t); hung(c, w, t); }, front, under, tint: (w) => (mine(w).cut ? ['#06060E', 0.34] : null), lamps: () => [] },
};
