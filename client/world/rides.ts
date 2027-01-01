// What drives, sails, flies or hangs on a rope (realm.ts, Ride): it follows its way at its own speed, waits at its stops, and people get on and off there.
import { G, PAL, SPR, WW, clamp, snap, spr } from './core.ts';
import { seated } from './folk.ts';
import { lay, stand, within } from './land.ts';
import { saw, type Level, type Realm, type Ride } from './realm.ts';

type C = CanvasRenderingContext2D;
export const rides = (r: Realm): Record<string, any> => Object.fromEntries(Object.entries(r.rides ?? {}).map(([k, v]) => [k, { body: 'ride', brain: 'ride', space: 'ride', ride: v, art: v.art, px: v.px ?? G, min: v.n, v: v.v, r: 30, far: v.far, back: v.back, home: v.front ? 1 : 0, glow: v.glow }]));

const LONG = 60;
function long(w: any, c: any): number { // how many px its way has
  const k = `${w.W} ${w.H}`; if (c.sized === k) return c.long;
  let n = 0, p = c.S.ride.way(w, 0); for (let i = 1; i <= LONG; i++) { const q = c.S.ride.way(w, i / LONG); n += Math.hypot(q.x - p.x, q.y - p.y); p = q; }
  c.sized = k; return c.long = Math.max(1, n);
}
const goes = (w: any, R: Ride) => (!R.hours || within(w.hour ?? 12, R.hours)) && (!R.can || R.can(w));
const off = (w: any, x: number) => x < w.cam - 200 || x > w.cam + w.W + 200;
export function levelBy(w: any, x: number, y: number, most = 90): Level | null { // the level nearest to a point
  let best = null, bd = most;
  for (const l of lay(w).all) if (l.kind !== 'window' && x > l.a - 40 && x < l.b + 40) { const d = Math.abs(l.y(w, clamp(x, l.a, l.b)) - y); if (d < bd) { bd = d; best = l; } }
  return best;
}
export function stepRide(w: any, c: any, dt: number) {
  const R: Ride = c.S.ride, n = R.n || 1; c.ph += dt; c.bt -= dt; if (c.bt <= 0) c.bubble = '';
  if (c.u === undefined) { // the first tick: they start spread over the way
    const i = w.list.filter((o: any) => o.sp === c.sp).indexOf(c), r = c.seed % 100 / 100;
    c.u = R.ring ? (i / n + r / n) % 1 : (i + r) / n; c.way = R.ring || i % 2 === 0 ? 1 : -1; c.crew = []; c.halt = 0; c.gone = !goes(w, R);
  }
  const was = { x: c.x, y: c.y };
  if (c.gone) { // it rests where nobody sees it, and comes back from there
    const p = R.way(w, c.u); c.mode = 'rest'; if (goes(w, R) && (off(w, p.x) || !R.ring && (c.u < 0.01 || c.u > 0.99))) c.gone = false; else return;
  }
  if (c.halt > 0) { c.halt -= dt; c.mode = 'rest'; if ((c.swap -= dt) < 0) { c.swap = 1.2; board(w, c, R); } }
  else {
    const u0 = c.u; c.u += c.way * R.v * dt / long(w, c); c.mode = 'sail';
    for (const [i, s] of (R.stops ?? []).entries()) if (i !== c.last && (u0 - s.at) * (c.u - s.at) <= 0 && Math.abs(c.u - s.at) < 0.1) { c.u = s.at; c.last = i; c.halt = s.secs; c.swap = 0.6; c.fresh = c.crew.slice(); break; }
    if (R.stops && c.last !== undefined && Math.abs(c.u - R.stops[c.last]!.at) > 0.02) c.last = undefined;
    if (R.ring) c.u = (c.u + 1) % 1; else if (c.u > 1 || c.u < 0) { c.u = clamp(c.u, 0, 1); c.way = -c.way; }
    if (!goes(w, R) && !c.crew.length && off(w, c.x)) c.gone = true;
  }
  const p = R.way(w, c.u); c.x = p.x; c.y = p.y; c.vx = dt ? (c.x - was.x) / dt : 0; c.vy = dt ? (c.y - was.y) / dt : 0; if (Math.abs(c.vx) + Math.abs(c.vy) > 900) c.vx = c.vy = 0;
  c.dir = p.dir ?? (Math.abs(c.vx) > 1 ? Math.sign(c.vx) : c.dir); c.z = w.calm ? 0 : c.S.home;
}
function board(w: any, c: any, R: Ride) { // one gets off, or one gets on
  const l = levelBy(w, c.x, c.y); if (!l) return;
  const q = c.fresh?.pop();
  if (q && c.crew.includes(q) && w.rnd() < 0.65) { c.crew.splice(c.crew.indexOf(q), 1); q.rides = null; stand(w, q, l, c.x + (w.rnd() - 0.5) * 40); q.task = null; q.tired = w.t + 40; saw(w, 'someone gets off'); return; }
  if (c.crew.length >= (R.seats ?? 0)) return;
  const o = w.list.find((o: any) => o.S.folk && o.dress && !o.rides && !o.gone && !o.via && !(w.t < o.tired) && o.on === l.id && !o.dress.chair && (o.mode === 'wait' ? Math.abs(o.x - c.x) < 130 : Math.abs(o.x - c.x) < 36 && w.rnd() < 0.2));
  if (o) { o.rides = c; o.task = o.path = o.act = null; c.crew.push(o); c.halt = Math.max(c.halt, 1.2); saw(w, 'someone gets on'); }
}
export function stopFor(w: any): { x: number; on: string } | null { // a place at one of the stops, where somebody can wait
  const can = w.list.filter((o: any) => o.S.ride?.seats && o.S.ride.stops && !o.gone); if (!can.length) return null;
  const R: Ride = can[Math.floor(w.rnd() * can.length)].S.ride, s = R.stops![Math.floor(w.rnd() * R.stops!.length)]!, p = R.way(w, s.at), l = levelBy(w, p.x, p.y);
  return l && p.x > 20 && p.x < WW - 20 ? { x: p.x + (w.rnd() - 0.5) * 60, on: l.id } : null;
}
export function drawRide(c2: C, c: any, t: number, w: any) { // its y is the line under it, as with all that stands
  if (c.gone || c.u === undefined) return;
  const R: Ride = c.S.ride, F = SPR[c.art], g = c.S.px;
  if (R.body) { R.body(c2, c, t, w); return; }
  if (!F) return;
  const rows = F[Math.floor(c.ph * (Math.hypot(c.vx, c.vy) > 2 ? 6 : 1.5)) % F.length]!, wide = rows[0]!.length * g, n = R.seats ?? 0;
  if (R.shows) c.crew.forEach((q: any, i: number) => seated(c2, q, c.x + ((i + 0.5) / n - 0.5) * wide * 0.6, snap(c.y - rows.length * g * 0.42), c.dir, w));   // they sit in it: what stands above its side is seen
  spr(c2, rows, PAL[c.art] ?? {}, c.x, c.y - rows.length * g / 2, c.dir, g);
}
