// A fright has a memory. The engine asks each tick whether danger is near, so whoever stands at the edge of its fear would start and stop twenty times a second. Here a flight once begun goes on for
// a second or so, away from where the danger was, and it takes a moment before the frightened one thinks of food again. Whoever runs, swims or flies picks a way and keeps to it for a moment, or it would tremble on
// the spot between two enemies; and one that hunts what flies right over it stands and looks up. Used by Neon rain and by Orbit.
import { clamp } from '../core.ts';
import { send } from '../land.ts';
import { saw } from '../realm.ts';
import type { Cast, Move } from '../realm.ts';

export type Meet = (w: any, c: any, dt: number, fd: number) => Move | null;
function danger(w: any, c: any): { x: number; y: number } {
  let best = { x: c.x - (c.dir || 1) * 40, y: c.y }, bd = 420; const see = (x: number, y: number, r: number) => { const d = Math.hypot(x - c.x, y - c.y); if (d < bd && d < r) { bd = d; best = { x, y }; } };
  for (const o of w.list) if (o !== c && !o.gone && (o.S.eats?.includes(c.sp) || o.S.scares?.includes(c.sp))) see(o.x, o.y, 420);
  for (const s of w.scare) see(s.x, s.y, s.r + 40); return best;
}
export const nerves = (cast: Cast, meets: Record<string, Meet>): Record<string, Meet> => Object.fromEntries(Object.entries(cast).filter(([, S]) => !S.brain).map(([sp, S]) => {
  const own = meets[sp], secs = S.mind === 0 ? 0.4 : 0.8, legs = !!S.on, wet = S.space === 'water';
  const firm = (w: any, c: any, k = 1.9): Move => {
    if (!(w.t < c.firm) || !c.away) {
      const d = danger(w, c), x = c.x - d.x || c.dir || 1, y = c.y - d.y, l = Math.hypot(x, y) || 1; c.away = legs ? { x: Math.sign(x), y: 0 } : { x: x / l, y: y / l }; c.firm = w.t + (legs ? 0.7 : 0.45) + (c.seed % 7) / 9;
      if (wet && !w.realm.band(w, 'water', c.x + Math.sign(c.away.x) * 30)) c.away.x *= -1;   // no way through the wall: back past it
    }
    return { gx: c.away.x * 100, gy: c.away.y * 100, k, mode: 'flee', turn: 2.5, first: true };
  };
  return [sp, (w: any, c: any, dt: number, fd: number): Move | null => {
    if (fd < Infinity) { c.fright = w.t + secs + (c.seed % 11) / 14; const m = own?.(w, c, dt, fd); return m?.first ? m : c.via ? m ?? null : firm(w, c); }
    if (legs && c.mode === 'hunt' && !c.via) { if (w.t < c.looks) return still('hunt'); const q = near(w, c, S.eats ?? [], 130, (o) => Math.abs(o.x - c.x) < 9 && Math.abs(o.y - c.y) > S.r * 0.6 + 8); if (q) { c.looks = w.t + 0.5; return still('hunt'); } }
    if (c.fright === undefined) return own?.(w, c, dt, fd) ?? null;
    if (w.t < c.fright) { const m = own?.(w, c, dt, 90); c.firm = w.t + 0.1; return m?.first ? m : firm(w, c, 1.8); }
    c.fright = undefined; c.cool = Math.max(c.cool ?? 0, 0.8 + w.rnd() * 1.6); return own?.(w, c, dt, fd) ?? null;
  }];
}));

// ---- small words both worlds use when two of them meet
export const near = (w: any, c: any, sps: string[], r: number, ok: (o: any) => boolean = () => true): any => { let best = null, bd = r; for (const o of w.list) if (o !== c && !o.gone && !o.dead && sps.includes(o.sp)) { const d = Math.hypot(o.x - c.x, o.y - c.y); if (d < bd && ok(o)) { bd = d; best = o; } } return best; };
export const person = (w: any, x: number, y: number, r: number, ok: (o: any) => boolean = () => true): any => { let best = null, bd = r; for (const o of w.list) if (o.S.folk && !o.gone && !o.rides && !o.via && o.dress) { const d = Math.hypot(o.x - x, o.y - y); if (d < bd && ok(o)) { bd = d; best = o; } } return best; };
export const free = (o: any) => !o.act && !o.task?.home && o.mode !== 'sleep';
export const still = (mode = 'rest'): Move => ({ gx: 0, gy: 0, k: 0, mode });
export const act = (w: any, o: any, k: string, secs: number, x?: number) => { o.act = { k, until: w.t + secs, x }; };
export const cry = (o: any, s: string, secs = 1.3) => { o.bubble = s; o.bt = secs; };
export const spray = (w: any, x: number, y: number, n: number, col = '#AEB9DE', v = 60) => { for (let i = 0; i < n; i++) { const a = -Math.PI * w.dice(), k = v * (0.5 + w.dice() * 0.7); w.bubbles.push({ x: x + (w.dice() - 0.5) * 14, y, vx: Math.cos(a) * k, vy: -Math.sin(a) * k, ph: a, big: false, col, until: w.t + 0.35 + w.dice() * 0.35 }); } };

// ---- drones: they fetch a parcel, find the window, wait until it is taken in, and fly for the next one. Three heights, so none meets another.
type Spot = [number, number];
export const carrier = (DEPOTS: Spot[], DOORS: Spot[], wide: number, px: (X: number) => number, py: (w: any, y: number) => number) => (w: any, c: any, dt: number) => {
  c.ph += dt; c.bt -= dt; if (c.bt <= 0) c.bubble = ''; c.z = 0; const rnd = w.rnd;
  if (!c.job) { c.high = 26 + c.seed % 3 * 17; c.job = rnd() < 0.5 ? 'fetch' : 'bring'; if (c.job === 'bring') c.holds = 'parcel'; c.goal = c.job === 'fetch' ? DEPOTS[Math.floor(rnd() * DEPOTS.length)] : DOORS[Math.floor(rnd() * DOORS.length)]; c.wait = 0; }
  const [X, y] = c.goal, tx = px(X), ty = py(w, y), dx = tx - c.x, close = Math.abs(dx) < 80, gy = close ? ty : py(w, c.high), dy = gy - c.y + Math.sin(c.ph * 2.2) * 3; let v = c.S.v;
  for (const s of w.scare) if (Math.hypot(s.x - c.x, s.y - c.y) < s.r) v *= 1.6;
  const vx = clamp(dx * (close ? 1.4 : 9), -v, v) * (!close && Math.abs(dy) > 60 && Math.abs(c.vx) < 20 ? 0.2 : 1), vy = clamp(dy * 1.6, -v * 0.7, v * 0.7), k = Math.min(1, dt * 2.4); c.vx += (vx - c.vx) * k; c.vy += (vy - c.vy) * k; c.x += c.vx * dt; c.y += c.vy * dt; if (Math.abs(c.vx) > 8) c.dir = c.vx > 0 ? 1 : -1; c.mode = c.job; c.pose = c.holds ? null : 'free';
  if (Math.abs(dx) > 8 || Math.abs(ty - c.y) > 9) return;
  if ((c.wait += dt) < 2.6) return; c.wait = 0;
  if (c.job === 'bring') { c.holds = null; c.job = 'fetch'; c.goal = DEPOTS.reduce((a, b) => (Math.abs(px(b[0]) - c.x) < Math.abs(px(a[0]) - c.x) ? b : a)); cry(c, '♥'); saw(w, 'a parcel is taken in at a window'); } else { c.holds = 'parcel'; c.job = 'bring'; const can = DOORS.filter((d) => Math.abs(px(d[0]) - c.x) < wide); c.goal = can[Math.floor(rnd() * can.length)] ?? DOORS[0]; }
};

// ---- two who are in love: the second goes where the first goes, side by side
export function couple(w: any, folk: any[], PAIR: string, dt: number) {
  const lead = folk.find((o) => o.sp === PAIR), mate = lead && folk.find((o) => o.sp === PAIR && o !== lead);
  if (mate && !mate.act && lead.task) { // side by side
    if (lead.act && !mate.act && mate.on === lead.on) mate.act = { ...lead.act }; if (mate.sees !== lead.task && !mate.via) { mate.sees = lead.task; if (send(w, mate, lead.task.on, (lead.task.there ? lead.x : lead.goal ?? lead.task.x) - 26)) mate.task = { ...lead.task, x: mate.goal, there: false, left: lead.task.left + 3 }; }
    if (mate.task?.there && lead.task?.there && mate.on === lead.on && Math.abs(mate.x - lead.x) < 60) { mate.dir = lead.x > mate.x ? 1 : -1; if (lead.mode === 'look') lead.dir = mate.dir; if (w.rnd() < dt * 0.05) { cry(mate, '♥'); saw(w, 'two are in love'); } }
  }
}

// ---- what some of them do to those beside them, whatever the world: music, sparks, a stick for the dog, a broom, a flash. True when it was one of these
export function habits(w: any, o: any, does: string, folk: any[]): boolean {
  if (does === 'strum') { o.every = 1.4; if (w.dice() < 0.4) cry(o, w.dice() < 0.5 ? '♪' : '♫', 1.1); for (const q of folk) if (q !== o && free(q) && !q.via && Math.abs(q.x - o.x) < 130 && Math.abs(q.y - o.y) < 60 && !(w.t < q.heard) && !q.load && q.sp !== 'musician' && w.rnd() < 0.55) { q.heard = w.t + 50; act(w, q, w.rnd() < 0.35 ? 'dance' : 'listen', 7 + w.rnd() * 12, o.x); if (w.rnd() < 0.3) cry(q, '♥'); saw(w, 'somebody stops to listen'); break; } }
  else if (does === 'repair' || does === 'weld') { o.every = 0.35; if (w.dice() < 0.6) spray(w, o.x + o.dir * 22, o.y - 18, 3, w.dice() < 0.5 ? '#92F0E4' : '#F2F5FF', 70); }
  else if (does === 'throw') { o.every = 3; const c = near(w, o, ['dog', 'pup'], 200); if (c) { c.fetch = { x: clamp(o.x + (w.rnd() < 0.5 ? -1 : 1) * (90 + w.rnd() * 80), 20, 4770), until: w.t + 2.6 }; saw(w, 'a dog fetches a stick'); } }
  else if (does === 'sweep') { o.every = 1; const i = w.food.findIndex((f: any) => f.on === o.on && Math.abs(f.x - o.x) < 40); if (i >= 0) w.food.splice(i, 1); }
  else if (does === 'photo') { if (w.dice() < 0.12) for (let i = 0; i < 1; i++) w.bubbles.push({ x: o.x + o.dir * 20, y: o.y - 34, vx: 0, vy: 0, ph: 0, big: true, col: '#FFFFFF', until: w.t + 0.12 }); }
  else return false; return true;
}
