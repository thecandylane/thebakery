// How they live in the frozen north. Every kind has a mind of its own here: what it is hungry for, whom it fears, where it sleeps, and what it does when it meets the others,
// on the ice, over it and below it. They share one small state on the world (nw): what lies on the ice, puffs of breath and snow, footprints, who sits at which hole.
import { G, TAU, WW, clamp, kill, mayFollow, sees, snap, stepDrift, WORK_AT } from '../core.ts';
import { KINDS } from '../kinds.ts';
import { type Level, saw } from '../realm.ts';
import { KIN, type Rows } from './north-art.ts';
import { CAVE, DEN, FLOES, FOX, GLACIER, HOLES, HUT, LAMPS, LEAD, NEST, RUN, RUNS, SHIP, SHORE, STACK, WIDE, bed, lay, ledgeY, lineOf, stackTop, under } from './north-paint.ts';

type C2 = CanvasRenderingContext2D;
export interface Puff { x: number; y: number; vx: number; vy: number; t: number; life: number; r: number; col: string; fall?: number }
export interface Bit { x: number; y: number; left: number; until: number }   // what the bear left of a seal
export interface State { puffs: Puff[]; bits: Bit[]; tracks: { x: number; y: number; t: number; k: number }[]; howl: number; herd: any; pack: any; ox: any; pods: Record<string, any>; storm: number; white: number; wave: any; geese: number; gaze: boolean; tilt: number[]; slips: Map<number, { x: number; at: number }> }
export const nw = (w: any): State => (w.north ??= { puffs: [], bits: [], tracks: [], howl: -99, herd: null, pack: null, ox: null, pods: {}, storm: 0, white: 0, wave: null, geese: 90, gaze: false, tilt: FLOES.map(() => 0), slips: new Map() });

// ---- places, in pixels of the world
export const rows = (w: any) => Math.ceil(w.H / G), iceY = (w: any) => lineOf(rows(w)) * G;
const cell = (x: number) => clamp(Math.floor(x / G), 0, WIDE - 1);
export const roofY = (w: any, x: number) => iceY(w) + under(rows(w))[cell(x)]! * G, bedY = (w: any, x: number) => bed(rows(w), cell(x)) * G;
export const wet = (x: number) => LEAD.some(([a, b]) => x > a * G && x < b * G);
const holeX = (k: number) => HOLES[k]! * G;
export const hourOf = (w: any): number => w.hour ?? 22;
export const night = (w: any) => { const h = hourOf(w); return h < 6 || h >= 20; };
const dark = (w: any) => { const h = hourOf(w); return h < 8 || h >= 17; };   // the hours of owls and bats: by day they sleep
export const floeAt = (w: any, k: number) => { const f = FLOES[k]!, t = w.t; return { x: f.x * G + Math.sin(t * 0.07 + k * 2.1) * 14, y: iceY(w) + Math.sin(t * 0.8 + k * 1.7) * 2.4, half: f.w * G, deep: f.d * G, lean: Math.sin(t * 0.55 + k) * 0.02 + nw(w).tilt[k]! }; };
const LEDGE = (w: any, k: number) => { const [, a, b] = STACK.ledges[k]!; return { y: ledgeY(rows(w), k) * G, a: (STACK.x + a) * G, b: (STACK.x + b) * G }; };
const [WEST, EAST] = [LEAD[0]![0] * G + 24, LEAD[0]![1] * G - 18];   // as far as one swims in the open fjord
const GAPS = [[0, -5], [1, -1], [2, -1], [3, 6]].map(([k, by]) => (FLOES[k!]!.x + Math.sign(by!) * FLOES[k!]!.w + by!) * G);   // where the floes leave room to come up
const bay = (x: number): [number, number] => (x < STACK.x * G ? [WEST, 690] : [908, 966]);   // on both sides of the bird rock

// ---- small things everybody uses
export function puff(w: any, x: number, y: number, n: number, col = '#AEBEE2', o: Partial<Puff> & { wide?: number; up?: number } = {}) {
  const N = nw(w); if (N.puffs.length > 260) return;
  for (let i = 0; i < n; i++) N.puffs.push({ x: x + (w.dice() - 0.5) * (o.wide ?? 8), y: y + (w.dice() - 0.5) * 4, vx: (o.vx ?? 0) + (w.dice() - 0.5) * (o.wide ?? 8) * 1.6, vy: -(o.up ?? 8) * (0.5 + w.dice()), t: 0, life: (o.life ?? 1.4) * (0.6 + w.dice() * 0.8), r: o.r ?? 1, col, fall: o.fall });
}
export const spray = (w: any, x: number, y = iceY(w), n = 10) => puff(w, x, y, n, '#A0DDBE', { wide: 22, up: 70, fall: 260, life: 0.8 }), snow = (w: any, x: number, y: number, n = 6) => puff(w, x, y, n, '#DCE2F0', { wide: 14, up: 34, fall: 170, life: 0.6 });
const breathe = (w: any, c: any, up = 18) => { if ((c.air0 = (c.air0 ?? 0) - 1) < 0) { c.air0 = 150 + (c.seed % 90); puff(w, c.x + c.dir * c.S.r * 0.9, c.y - up, 3, '#8496CC', { wide: 4, up: 9, vx: c.dir * 7, life: 1.3 }); } };
export const far = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
const words = new Map<string, string[]>();
export function kin(w: any, sp: string): any[] {   // all of one kind, looked up once a tick
  const N = nw(w) as any; if (N.byAt !== w.t || N.byN !== w.list.length) { N.byAt = w.t; N.byN = w.list.length; N.by = new Map(); for (const o of w.list) { const l = N.by.get(o.sp); if (l) l.push(o); else N.by.set(o.sp, [o]); } } return N.by.get(sp) ?? [];
}
export function near(w: any, c: any, sps: string, r: number, ok: (o: any) => boolean = () => true): any {
  let best = null, bd = r, l = words.get(sps); if (!l) words.set(sps, l = sps.split(' '));
  for (const sp of l) for (const o of kin(w, sp)) { if (o === c || o.dead) continue; const dx = o.x - c.x; if (dx > bd || dx < -bd) continue; const d = Math.hypot(dx, o.y - c.y); if (d < bd && ok(o)) { bd = d; best = o; } } return best;
}
export const told = (w: any, what: string) => { const N = nw(w) as any, m: Map<string, number> = N.told ??= new Map(); if ((m.get(what) ?? -99) < w.t - 6) saw(w, what); m.set(what, w.t); };   // what goes on for a while is told once
export const count = (w: any, sp: string) => kin(w, sp).length;
export const people = (w: any): any[] => { const N = nw(w) as any; if (N.folkT !== w.t) { N.folkT = w.t; N.folk = w.list.filter((o: any) => (o.S.folk || o.S.person) && !o.gone && !o.rides && o.dress); } return N.folk; };   // those one sees
const crumbs = (w: any): any[] => { const N = nw(w) as any; if (N.crumbT !== w.t) { N.crumbT = w.t; N.crumbs = w.food.filter((f: any) => f.on === 'ice'); } return N.crumbs; };   // what lies on the snow: a hand from above throws some, too
const person = (w: any, x: number, r: number) => people(w).find((p: any) => Math.abs(p.x - x) < r);
function alarmed(w: any, c: any, r = 130): { x: number; y: number } | null {   // a bang, or a hand that moves too fast
  for (const s of w.scare) if (Math.hypot(s.x - c.x, s.y - c.y) < s.r) return s;
  const p = w.ptr, px = p.x + w.cam; return sees(w) && p.v > 700 && Math.hypot(px - c.x, p.y - c.y) < r ? { x: px, y: p.y } : null;
}
const called = (w: any, c: any, r: number): number | null => { const p = w.ptr; if (!mayFollow(w) || p.idle > 9 || p.v > 300) return null; const x = p.x + w.cam; return Math.hypot(x - c.x, p.y - c.y) < r ? x : null; };   // a quiet hand over the open world is worth a look
const pace = (w: any) => (w.calm ? 0.55 : w.work > WORK_AT ? 0.75 : 1);
function fed(w: any, c: any, by: number) { c.hunger = Math.max(0, c.hunger - by); c.fed++; if (w.work <= WORK_AT && w.dice() < 0.5) { c.bubble = '♥'; c.bt = 1.2; } }
const catchIt = (w: any, c: any, prey: any, by: number) => { const [x, y] = [prey.x, prey.y]; kill(w, prey); fed(w, c, by); return [x, y] as const; };
// Where one lives is one of the stretches of its kind (at in the cast), the emptiest. The first ones are spread over it; a newcomer stays away until nobody looks at the place where it will stand.
const shown = (w: any, x: number) => x > w.cam - 60 && x < w.cam + w.W + 60, DOGS: [number, number] = [2240, WW - 40];   // who belongs to somebody goes where they go
const home = (think: (w: any, c: any, dt: number) => void) => (w: any, c: any, dt: number) => { if ((c.did || comeHome(w, c)) && !goesOff(w, c, dt)) think(w, c, dt); };
function comeHome(w: any, c: any): boolean {
  if (c.owner) { c.land = DOGS; c.home = c.x; return c.did = true; } const at: [number, number][] = c.S.at, there = (s: any) => kin(w, c.sp).filter((o: any) => o !== c && o.land === s).length, [a, b] = c.land = c.until ? at[0]! : at.reduce((q, s) => (there(s) < there(q) ? s : q));   // a guest stays where it came in, and goes to its place from there
  let x = c.until ? c.x : a + (b - a) * ((there(c.land) * 0.618 + 0.15 + w.rnd() * 0.2) % 1); if (w.t > 5 && !c.until) { for (let n = 0; n < 12 && shown(w, x); n++) x = a + w.rnd() * (b - a); c.gone = shown(w, x); if (c.gone) return false; }
  c.x = c.home = x; if (c.S.space === 'water') c.y = deepAt(w, x, 0.2 + w.rnd() * 0.5); if (c.S.space === 'air') c.y = iceY(w) - 60 - w.rnd() * 160; return c.did = true;
}
const lane = (c: any): number => (!c.S.back ? 7 : c.land[0] >= 1396 * G ? 15 + (c.seed % 4) : c.S.back + (c.seed % 4) * 4);   // how far behind the edge its path lies: 7 is in front of all that is painted there, and just behind the holes; in the woods it lies between the trees and the tent
function tick(w: any, c: any, dt: number) { c.ph += dt; c.t -= dt; c.bt -= dt; if (c.bt <= 0) c.bubble = ''; c.hunger = Math.min(1, c.hunger + c.S.hungry * dt); c.z = 0; c.way ??= c.seed % 50; c.do ??= ''; c.back ??= lane(c); }
const aside = (c: any, to: number, dt: number) => { c.back += (to - c.back) * Math.min(1, dt * 1.2); };   // it comes nearer to the edge, or goes back to its path
const set = (c: any, what: string, secs = 0) => { c.do = what; c.t = secs; };

// ---- walking. back: how far behind the edge of the ice it goes, in px; what stands nearer then covers it
function stand(w: any, c: any, dt: number, pose: string, mode = 'rest') { c.vx *= Math.exp(-dt * 8); if (Math.abs(c.vx) < 1) c.vx = 0; c.x += c.vx * dt; c.y = iceY(w) - c.back; c.vy = 0; c.pose = pose; c.mode = mode; }
function walkTo(w: any, c: any, tx: number, v: number, dt: number, mode = 'roam'): boolean {   // true: it is there, or its stretch goes no farther
  const d = clamp(tx, c.land[0], c.land[1]) - c.x; if (Math.abs(d) < 4) { stand(w, c, dt, 'walk'); return true; }
  const go = v * pace(w) * Math.min(1, Math.abs(d) / 14 + 0.2); c.vx += (Math.sign(d) * go - c.vx) * Math.min(1, dt * 5); c.x += c.vx * dt; c.y = iceY(w) - c.back; c.vy = 0;
  if (Math.abs(c.vx) > 2) c.dir = c.vx > 0 ? 1 : -1; c.way += Math.abs(c.vx) * dt; c.pose = v > c.S.v * 1.7 ? 'run' : 'walk'; c.mode = mode;
  if (c.S.tracks && c.way - (c.trod ?? 0) > c.S.tracks) { c.trod = c.way; const N = nw(w); N.tracks.push({ x: c.x, y: c.y, t: w.t, k: c.S.r > 18 ? 2 : 1 }); if (N.tracks.length > 420) N.tracks.shift(); }
  return false;
}
const flee = (w: any, c: any, from: { x: number }, dt: number) => {   // at the end of its stretch it does not stop: it slips past
  const slips = w.t < (c.slip ?? 0); let way = slips ? c.slipTo : c.x >= from.x ? 1 : -1; if (!slips && (way > 0 ? c.land[1] - c.x : c.x - c.land[0]) < 24) { c.slip = w.t + 3; c.slipTo = way = -way; }
  return walkTo(w, c, c.x + way * 200, c.S.v * 2.6, dt, 'flee');
};
const foeOf = (w: any, c: any, sps: string, r = 130): any => near(w, c, sps, r, (o) => o.mode === 'hunt' || far(o, c) < 50) ?? alarmed(w, c);   // they live side by side, and run only from one that hunts or comes too close
// the young: they jump about their mother, run a ring, and come back to her
const romp = (w: any, c: any, m: any, dt: number) => {
  if (!(w.t < (c.rompAt ?? 0))) { const q = w.rnd(); c.rompAt = w.t + 2.5 + w.rnd() * 4; c.romp = q < 0.4 ? -m.dir * 30 : (w.rnd() - 0.5) * 190; c.glad = q > 0.6; }
  const to = clamp(m.x + c.romp, c.land[0], c.land[1]), d = Math.abs(to - c.x); if (d > 8) { walkTo(w, c, to, c.S.v * (d > 80 || c.glad ? 2.1 : 1), dt, c.glad ? 'play' : 'roam'); if (c.glad) { c.y -= Math.abs(Math.sin(c.ph * 7)) * 6; if (w.dice() < dt * 4) snow(w, c.x, iceY(w) - c.back, 1); } } else { stand(w, c, dt, 'walk', 'graze'); if (c.glad) c.y -= Math.abs(Math.sin(c.ph * 6)) * 5; c.dir = m.x > c.x ? 1 : -1; }
};

// ---- swimming under the ice
function swimTo(w: any, c: any, tx: number, ty: number, v: number, dt: number, o: { turn?: number; out?: boolean; mode?: string } = {}): number {
  const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, dt * (o.turn ?? 2)), go = v * pace(w) * Math.min(1, d / 30 + 0.15), slant = o.out ? 3 : 0.7;
  c.vx += (dx / d * go - c.vx) * k; c.vy += (clamp(dy / d * go, -Math.abs(c.vx) * slant - go * 0.35, Math.abs(c.vx) * slant + go * 0.35) - c.vy) * k; c.x = clamp(c.x + c.vx * dt, GLACIER * G - 120, (SHORE - 14) * G); c.y += c.vy * dt;
  const r = c.S.low ?? 16, ahead = c.x + c.dir * c.S.r * 0.8, roof = Math.max(roofY(w, c.x), roofY(w, ahead), roofY(w, c.x - c.dir * c.S.r * 0.6)) + r, floor = Math.min(bedY(w, c.x), bedY(w, ahead)) - r;
  if (!o.out && c.y < roof) { c.y += Math.min(roof - c.y, Math.max(50, v) * dt * 1.4); c.vy = Math.max(0, c.vy); } if (c.y > floor) { c.y = Math.max(c.y - Math.max(50, v) * dt * 1.5, Math.min(c.y, floor)); c.vy = Math.min(0, c.vy); }
  if (Math.abs(c.vx) > 3) c.dir = c.vx > 0 ? 1 : -1; c.pitch = (c.pitch || 0) + (clamp(c.vy / (Math.abs(c.vx) + 14), -0.6, 0.6) - (c.pitch || 0)) * Math.min(1, dt * 3); c.pose = 'swim'; c.mode = o.mode ?? 'roam'; return d;
}
const deepAt = (w: any, x: number, u: number) => { const a = roofY(w, x) + 26, b = bedY(w, x) - 30; return a + (b - a) * u; };
function airAt(x: number, not: (k: number) => boolean): { x: number; k: number } {   // the nearest place to breathe; k: which hole, -1 for the open fjord. The bathers' hole is theirs, and the icebreaker fills its own water
  const q = GAPS.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); let best = { x: q, k: -1 }, bd = Math.abs(q - x); HOLES.forEach((_, k) => { const d = Math.abs(holeX(k) - x); if (k !== 2 && d < bd && !not(k)) { bd = d; best = { x: holeX(k), k }; } }); return best;
}
const danger = (w: any, k: number) => !!person(w, holeX(k), 26);

// A guest whose time is over (land.ts) goes off the screen, the way its kind moves. Where the screen shows all of its place it stays
const ends = (S: any): [number, number] => (S.space === 'floor' ? [LEAD[1]![1] * G + 30, WW - 10] : S.space === 'air' ? [10, WW - 10] : [WEST, (SHORE - 20) * G]), wayOut = (w: any, c: any): number | undefined => { const [lo, hi] = ends(c.S); return [w.cam - 260, w.cam + w.W + 260].filter((x) => x > lo && x < hi).sort((p, q) => Math.abs(p - c.x) - Math.abs(q - c.x))[0]; };
export function schoolsGo(w: any) { for (const c of w.list) if (c.until < w.t && c.slot === 0 && c.g?.form === 'stream') { const to = wayOut(w, c); if (to !== undefined) { c.g.tx = to; c.g.ty = deepAt(w, c.g.x, 0.5); c.g.t = 9; } } }   // a school follows its middle, so the middle goes
function goesOff(w: any, c: any, dt: number): boolean {
  if (!(c.until < w.t)) return false; const S = c.S, to = wayOut(w, c); if (to === undefined) return false; tick(w, c, dt); c.do = '';
  if (S.space === 'floor') { c.land = ends(S); walkTo(w, c, to, S.v * 1.6, dt); } else if (S.space === 'air') wing(w, c, to, iceY(w) - 190, S.v * 1.3, dt); else { swimTo(w, c, to, deepAt(w, c.x, 0.5), Math.max(S.v, 30) * 1.3, dt); if (S.brain === 'n_drift') c.pitch = 0; } return true;
}

// ---- the bear: it knows where seals come up for air, and it can wait. It waits at the edge of the fjord
function bear(w: any, c: any, dt: number) {
  tick(w, c, dt); breathe(w, c); const a = alarmed(w, c, 100), [edge, end] = c.land, S = c.S; aside(c, ['wait', 'strike', 'eat'].includes(c.do) ? 5 : lane(c), dt); if (a && c.do !== 'off') { set(c, 'off', 2.5); c.from = a.x; }
  switch (c.do) {
    case 'off': flee(w, c, { x: c.from }, dt); if (c.t < 0) set(c, ''); return;
    case 'eat': stand(w, c, dt, 'eat', 'graze'); if (c.t < 0) set(c, 'nap', 25 + w.rnd() * 20); return;
    case 'nap': stand(w, c, dt, c.t > 8 ? 'rest' : 'sleep'); if (c.t < 0) set(c, 'sniff', 3); return;
    case 'sniff': stand(w, c, dt, 'stand', 'curious'); if (c.t < 0) set(c, ''); return;
    case 'strike': {
      stand(w, c, dt, 'strike', 'hunt'); if (c.t < 0) {
        const s = near(w, c, 'seal', 90, (o) => o.do === 'air'); spray(w, edge - 42);
        if (s && w.rnd() < 0.15) { catchIt(w, c, s, 0.8); nw(w).bits.push({ x: c.x - 16, y: iceY(w), left: 5, until: w.t + 90 }); set(c, 'eat', 14); saw(w, 'a bear catches a seal'); }
        else { if (s) { set(s, 'dive', 3); saw(w, 'a seal gets away from a bear'); } set(c, w.rnd() < 0.5 ? 'wait' : 'sniff', 6); }
      } return;
    }
    case 'wait': {
      if (c.x > edge + 5) { walkTo(w, c, edge, S.v, dt); c.t = Math.max(c.t, 5); return; }
      c.dir = -1; stand(w, c, dt, 'wait', 'hide'); if (near(w, c, 'seal', 80, (o) => o.do === 'air')) set(c, 'strike', 0.32); else if (c.t < 0) { set(c, w.rnd() < 0.4 ? 'nap' : 'sniff', 14); saw(w, 'a bear waits at the water for nothing'); } return;
    }
    case 'go': if (walkTo(w, c, c.tx, S.v, dt) || c.t < 0) set(c, 'sniff', 2); return;
  }
  const q = w.rnd(), h = hourOf(w); if (c.hunger > 0.25 && q < 0.5) set(c, 'wait', 24 + w.rnd() * 26); else if (q > 0.8 || (h < 5 && q > 0.6)) set(c, 'nap', 18 + w.rnd() * 25); else { c.tx = edge + 40 + w.rnd() * (end - edge - 40); set(c, 'go', 40); }
}
function cub(w: any, c: any, dt: number) {
  tick(w, c, dt); const m = kin(w, 'bear')[0], o = kin(w, 'cub').find((q: any) => q !== c); if (!m) { stand(w, c, dt, 'sleep'); return; }
  const to = clamp(m.x - m.dir * (o && o.id < c.id ? 76 : 46), c.land[0], c.land[1]), d = Math.abs(to - c.x);
  if (m.do === 'off' || d > 130) { walkTo(w, c, to, c.S.v * 3, dt, m.do === 'off' ? 'flee' : 'roam'); return; }
  if (c.do === 'play') { stand(w, c, dt, 'play', 'play'); if (w.dice() < dt * 2) snow(w, c.x, c.y - 4, 3); if (c.t < 0) set(c, '', 3 + w.rnd() * 5); return; }
  if (c.do === 'chase') { if (c.t < 0) { set(c, 'play', 3); saw(w, 'cubs tumble in the snow'); return; } walkTo(w, c, m.x - m.dir * 90 + Math.sin(c.ph * 1.7 + c.seed) * 70, c.S.v * 2.6, dt, 'play'); return; }
  if (d > 12) { walkTo(w, c, to, Math.max(c.S.v, Math.abs(m.vx) * 1.2), dt); return; }
  c.dir = m.x > c.x ? 1 : -1; stand(w, c, dt, m.do === 'nap' ? 'sleep' : 'rest'); if (m.do === 'nap' || c.t > 0) return; if (o && o.do === '' && w.rnd() < 0.5) { set(c, 'chase', 4); set(o, 'chase', 4.5); } else set(c, 'play', 3);
}

// ---- the fox: listens for what runs under the snow, and lives from what the bear leaves
function fox(w: any, c: any, dt: number) {
  tick(w, c, dt); breathe(w, c, 12); aside(c, c.do === 'eat' && !c.prey ? 5 : lane(c), dt); const S = c.S, big = foeOf(w, c, 'wolf bear husky'); if (big && c.do !== 'leap') { flee(w, c, big, dt); set(c, '', 1); return; }
  switch (c.do) {
    case 'listen': { stand(w, c, dt, 'listen', 'hide'); if (c.prey && !c.prey.dead) c.dir = c.prey.x > c.x ? 1 : -1; if (c.t < 0) { c.x0 = c.x; const to = c.prey && !c.prey.dead ? c.prey.x : c.x + c.dir * 50; c.x1 = clamp(to, Math.max(c.land[0], c.x - 90), Math.min(c.land[1], c.x + 90)); set(c, 'leap', 0.7); } return; }
    case 'leap': { const u = 1 - c.t / 0.7; c.pose = 'leap'; c.mode = 'hunt'; c.x = c.x0 + (c.x1 - c.x0) * clamp(u, 0, 1); c.vx = (c.x1 - c.x0) / 0.7; c.vy = 0; c.y = iceY(w) - c.back - Math.sin(clamp(u, 0, 1) * Math.PI) * 32;
      if (u >= 1) { c.vx = 0; snow(w, c.x + c.dir * 14, iceY(w) - c.back, 10); const l = near(w, c, 'lemming', 40); if (l && w.rnd() < 0.55) { catchIt(w, c, l, 0.4); saw(w, 'a fox catches a lemming through the snow'); set(c, 'eat', 3); } else { fed(w, c, 0.03); set(c, 'dig', 2.4); saw(w, 'a fox dives into the snow'); } } return; }
    case 'dig': stand(w, c, dt, 'dig', 'graze'); if (w.dice() < dt * 5) snow(w, c.x - c.dir * 10, c.y - 2, 2); if (c.t < 0) set(c, ''); return;
    case 'eat': stand(w, c, dt, 'dig', 'graze'); if (c.t < 0) set(c, ''); return;
    case 'nap': stand(w, c, dt, 'sleep'); if (c.t < 0) set(c, ''); return;
    case 'look': stand(w, c, dt, 'listen', 'curious'); if (called(w, c, 320) === null) set(c, ''); return;
    case 'go': if (walkTo(w, c, c.tx, S.v, dt) || c.t < 0) set(c, ''); return;
  }
  const bit = nw(w).bits.find((b) => b.x > c.land[0] - 30 && b.x < c.land[1]), b = near(w, c, 'bear', 400); if (bit && c.hunger > 0.12) {
    if (b?.do === 'eat') { if (Math.abs(b.x - c.x) > 110) { walkTo(w, c, b.x + 90, S.v, dt); return; } c.dir = -1; stand(w, c, dt, 'listen', 'hide'); if (w.rnd() < dt * 0.2) { bit.left--; fed(w, c, 0.2); saw(w, 'a fox steals from a bear'); c.tx = c.x + 160; set(c, 'go', 6); } return; }
    if (walkTo(w, c, bit.x + 12, S.v * 1.6, dt, 'graze')) { c.dir = -1; bit.left--; fed(w, c, 0.25); set(c, 'eat', 4); saw(w, 'a fox eats what is left'); } return;
  }
  const px = called(w, c, 300); if (px !== null) { if (Math.abs(px - c.x) > 46) { if (walkTo(w, c, px, S.v * 1.3, dt, 'curious')) set(c, 'look'); } else { c.dir = px > c.x ? 1 : -1; set(c, 'look'); } return; }
  const l = c.hunger > 0.2 ? near(w, c, 'lemming', 330) : null; if (l) { if (Math.abs(l.x - c.x) > 54) { walkTo(w, c, l.x, S.v * 1.2, dt, 'hunt'); return; } c.prey = l; set(c, 'listen', 1.2 + w.rnd() * 1.6); return; }
  const q = w.rnd(); if (b && q < 0.4) { c.tx = b.x - b.dir * (110 + (c.seed % 60)); told(w, 'a fox follows a bear'); set(c, 'go', 9); } else if (q < 0.6) { c.prey = null; set(c, 'listen', 1.6 + w.rnd() * 2); } else if (q < 0.76 && c.hunger < 0.5) set(c, 'nap', 14 + w.rnd() * 20); else { c.tx = c.land[0] + w.rnd() * (c.land[1] - c.land[0]); set(c, 'go', 14); }
}

// ---- under the snow and on it: lemmings, a stoat, a lynx, hares, ptarmigans
const runY = (w: any) => iceY(w) + (RUN + 3) * G - 1, DOORS = RUNS.map((x) => x * G), RUN0 = 1404 * G, RUN1 = 1590 * G;
function lemming(w: any, c: any, dt: number) {   // it is born in the nest, and lives in the runs below the snow
  tick(w, c, dt); const v = c.S.v * pace(w); if (!c.did) { c.did = c.under = true; c.x = NEST.x * G; set(c, 'nest', w.rnd() * 14); } const foe = near(w, c, 'fox stoat owl', c.under ? 60 : 130, (o) => o.sp !== 'owl' || o.do === 'strike' || o.do === 'hunt');
  const move = (tx: number, k: number, y: number) => { const d = tx - c.x; c.vx = Math.abs(d) < 3 ? 0 : Math.sign(d) * v * k; c.x += c.vx * dt; if (c.vx) c.dir = Math.sign(c.vx); c.way += Math.abs(c.vx) * dt; c.y = y; c.vy = 0; c.pose = 'walk'; return !c.vx; };
  if (c.under) {
    if (c.do === 'nest') { c.x += (NEST.x * G + (c.seed % 9 - 4) * 5 - c.x) * Math.min(1, dt * 2); c.y = iceY(w) + (NEST.dy + 3) * G + (c.seed % 3) * 2; c.vx = 0; c.vy = 0; c.pose = 'sleep'; c.mode = 'rest'; if (c.t < 0) { set(c, 'run', 9); c.x = (NEST.x - 12) * G; c.tx = RUN0 + w.rnd() * (RUN1 - RUN0); } return; }
    if (foe) c.tx = clamp(c.x + (c.x > foe.x ? 1 : -1) * 150, RUN0, RUN1); if (c.do !== 'run' && c.do !== 'up') { c.tx = RUN0 + w.rnd() * (RUN1 - RUN0); set(c, 'run', 8); }
    const there = move(c.tx, foe ? 2.4 : 1, runY(w)); c.mode = foe ? 'flee' : 'roam';
    if (there || c.t < 0) { if (c.do === 'up') { c.under = false; set(c, 'graze', 5 + w.rnd() * 9); snow(w, c.x, iceY(w), 3); } else { const q = w.rnd(); if (q < 0.55 && !foe) { c.tx = DOORS[Math.floor(w.rnd() * DOORS.length)]!; set(c, 'up', 12); c.home = c.tx; } else if (q < 0.72) set(c, 'nest', 12 + w.rnd() * 18); else set(c, ''); } } return;
  }
  const y = iceY(w); if (foe || alarmed(w, c) || c.do === 'in') { if (foe && c.do !== 'in') told(w, 'a lemming runs for its hole'); if (c.do !== 'in') set(c, 'in', 9); c.mode = foe ? 'flee' : 'roam'; if (move(c.home, foe ? 2.6 : 1.4, y)) { c.under = true; set(c, ''); } return; }
  if (c.do === 'sit') { c.vx = 0; c.y = y; c.pose = 'sit'; c.mode = 'graze'; if (c.t < 0) { fed(w, c, 0.1); if (w.rnd() < 0.4) set(c, 'in', 9); else { c.tx = c.home + (w.rnd() - 0.5) * 130; set(c, 'graze', 4); } } return; }
  if (move(c.tx ?? c.home, 0.9, y) || c.t < 0) set(c, 'sit', 2 + w.rnd() * 3); c.mode = 'roam';
}
function stoat(w: any, c: any, dt: number) {
  tick(w, c, dt); const foe = foeOf(w, c, 'owl wolf'); if (foe) { c.do = ''; flee(w, c, foe, dt); return; }
  if (c.do === 'sit') { stand(w, c, dt, 'sit', 'curious'); if (c.t < 0) set(c, ''); return; }
  if (c.do === 'dance') { c.dir = Math.sin(c.ph * 9) > 0 ? 1 : -1; c.way += dt * 60; c.pose = 'walk'; c.mode = 'play'; c.vx = c.dir * 30; c.x += c.vx * dt; c.y = iceY(w) - c.back - Math.abs(Math.sin(c.ph * 8)) * 7; if (c.t < 0) set(c, ''); return; }
  const l = c.hunger > 0.15 ? near(w, c, 'lemming', 300, (o) => !o.under) : null; if (l) { walkTo(w, c, l.x, c.S.v * 1.9, dt, 'hunt'); if (Math.abs(l.x - c.x) < 14) { catchIt(w, c, l, 0.6); saw(w, 'a stoat catches a lemming'); set(c, 'sit', 3); } return; }
  if (c.do !== 'go') { const q = w.rnd(), h = near(w, c, 'hare', 90); if (h && q < 0.6) { set(c, 'dance', 3.5); set(h, 'stare', 3.5); told(w, 'a stoat dances for a hare'); return; } if (q < 0.5) { set(c, 'sit', 2 + w.rnd() * 4); return; } c.tx = c.land[0] + w.rnd() * (c.land[1] - c.land[0]); set(c, 'go', 8); }
  if (walkTo(w, c, c.tx, c.S.v, dt) || c.t < 0) set(c, '');
}
function lynx(w: any, c: any, dt: number) {   // it sits, goes a little, and creeps up on a hare. Hares are quicker
  tick(w, c, dt); breathe(w, c, 24); const foe = foeOf(w, c, 'wolf husky', 90); if (foe) { c.do = ''; flee(w, c, foe, dt); return; }
  if (c.do === 'sit') { stand(w, c, dt, 'sit', 'curious'); if (c.t < 0) set(c, ''); return; }
  if (c.do === 'creep') { const d = Math.abs(c.prey.x - c.x), rush = d < 100; if (c.prey.dead || c.t < 0 || d < 14) { c.hunger = 0; set(c, 'sit', 6 + w.rnd() * 6); saw(w, 'a hare gets away from a lynx'); return; } walkTo(w, c, c.prey.x, c.S.v * (rush ? 2.9 : 0.7), dt, rush ? 'hunt' : 'hide'); return; }
  if (c.do !== 'go') { const h = c.hunger > 0.3 ? near(w, c, 'hare', 500) : null; if (h) { c.prey = h; set(c, 'creep', 14); return; } if (w.rnd() < 0.5) { set(c, 'sit', 5 + w.rnd() * 8); return; } c.tx = c.land[0] + w.rnd() * (c.land[1] - c.land[0]); set(c, 'go', 12); }
  if (walkTo(w, c, c.tx, c.S.v, dt) || c.t < 0) set(c, '');
}
function hare(w: any, c: any, dt: number) {
  tick(w, c, dt); const foe = foeOf(w, c, 'fox wolf owl lynx'); if (foe && c.do !== 'stare') { if (c.mode !== 'flee') snow(w, c.x, c.y, 5); flee(w, c, foe, dt); return; }
  if (c.do === 'box') { const o = c.mate; if (c.t < 0 || !o || o.dead) { set(c, ''); return; } c.dir = o.x > c.x ? 1 : -1; if (Math.abs(o.x - c.x) > 26) { walkTo(w, c, o.x - c.dir * 22, c.S.v, dt, 'play'); return; } stand(w, c, dt, 'box', 'play'); if (w.dice() < dt * 3) snow(w, c.x, c.y - 8, 2); return; }
  if (c.do === 'stare' || c.do === 'sit') { stand(w, c, dt, 'sit', c.do === 'sit' ? 'graze' : 'curious'); if (c.t < 0) { fed(w, c, 0.1); set(c, ''); } return; }
  if (c.do !== 'go') { const o = near(w, c, 'hare', 70, (q) => q.do === 'sit' || q.do === 'go'), q = w.rnd(); if (o && q < 0.4) { c.mate = o; o.mate = c; set(c, 'box', 4); set(o, 'box', 4); saw(w, 'two hares box'); return; } if (q < 0.6) { set(c, 'sit', 4 + w.rnd() * 8); return; } c.tx = clamp(c.x + (w.rnd() - 0.5) * 420, c.land[0], c.land[1]); set(c, 'go', 7); }
  if (walkTo(w, c, c.tx, c.S.v, dt) || c.t < 0) set(c, 'sit', 2 + w.rnd() * 5);
}
function ptarmigan(w: any, c: any, dt: number) {
  tick(w, c, dt); const foe = foeOf(w, c, 'fox stoat owl', 80);
  if ((foe || c.do === 'up') && c.do !== 'fly') { if (c.do === 'burrow') { snow(w, c.x, c.y, 12); saw(w, 'a ptarmigan bursts out of the snow'); } const [a, b] = c.land, go = 200 + w.rnd() * 160; c.x0 = c.x; c.x1 = clamp((foe && foe.x > c.x ? c.x - go > a : c.x + go > b) ? c.x - go : c.x + go, a, b); set(c, 'fly', 2.6); for (const o of kin(w, 'ptarmigan')) if (o !== c && Math.abs(o.x - c.x) < 90 && o.do !== 'fly') o.do = 'up'; }
  if (c.do === 'fly') { const u = clamp(1 - c.t / 2.6, 0, 1), was = c.x; c.x = c.x0 + (c.x1 - c.x0) * u; c.vx = (c.x - was) / dt; c.dir = c.x1 > c.x0 ? 1 : -1; c.y = iceY(w) - c.back - Math.sin(u * Math.PI) * 62; c.pose = 'fly'; c.mode = 'flee'; if (u >= 1) set(c, 'peck', 3); return; }
  if (c.do === 'burrow') { stand(w, c, dt, 'burrow', 'hide'); if (c.t < 0) set(c, 'peck', 3); return; }
  if (c.do === 'peck') { stand(w, c, dt, 'peck', 'graze'); if (c.t < 0) { fed(w, c, 0.1); set(c, ''); } return; }
  if (c.do !== 'go') { if (w.rnd() < (night(w) ? 0.4 : 0.12)) { set(c, 'burrow', 15 + w.rnd() * 20); snow(w, c.x, c.y, 5); return; } const o = near(w, c, 'ptarmigan', 400); c.tx = (o ? o.x : c.x) + (w.rnd() - 0.5) * 110; set(c, 'go', 6); }
  if (walkTo(w, c, c.tx, c.S.v, dt) || c.t < 0) set(c, 'peck', 2 + w.rnd() * 3);
}

// ---- the herd that goes where the herder's bell goes, the musk oxen far back behind the camp, and the wolves of the night
function lead0(w: any, key: 'herd' | 'ox' | 'pack', lo: number, hi: number, every: number) {   // where the middle of a group wants to be
  const N = nw(w), g = N[key] ??= { tx: (lo + hi) / 2, at: w.t + every, t: -1 }; if (g.t === w.t) return g; g.t = w.t; if (w.t > g.at) { g.tx = lo + w.rnd() * (hi - lo); g.at = w.t + every * (0.7 + w.rnd() * 0.6); }
  const bell = key === 'herd' ? people(w).find((p: any) => p.sp === 'herder' && (p.mode === 'feed' || p.mode === 'wave')) : null; if (bell) { g.tx = clamp(bell.x, lo, hi); g.at = w.t + 14; told(w, 'the reindeer come to the bell'); } return g;
}
function reindeer(w: any, c: any, dt: number) {
  tick(w, c, dt); breathe(w, c, 34); const [lo, hi] = c.land, g = lead0(w, 'herd', lo + 120, hi - 120, 45), S = c.S, a = alarmed(w, c), deer = kin(w, 'reindeer'); if (a) { flee(w, c, a, dt); if (w.dice() < dt * 3) snow(w, c.x, c.y, 2); set(c, ''); return; }
  if (c.sp === 'fawn' && deer.length) { romp(w, c, deer[0], dt); return; }
  const off = g.tx + ((deer.indexOf(c) + 0.5) / deer.length - 0.5) * 340 - c.x;
  if (c.do === 'spar') { const o = c.mate; if (c.t < 0 || !o || o.do !== 'spar') { set(c, 'graze', 5); return; } c.dir = o.x > c.x ? 1 : -1; aside(c, (c.back + o.back) / 2, dt); if (Math.abs(o.x - c.x) > 50) { walkTo(w, c, o.x - c.dir * 46, S.v, dt); return; } stand(w, c, dt, 'spar', 'play'); c.x += Math.sin(c.ph * 3 + c.seed) * 9 * dt; if (w.dice() < dt * 3) snow(w, c.x - c.dir * 14, c.y, 2); return; }
  if (c.do === 'graze') { stand(w, c, dt, 'graze', 'graze'); if (w.dice() < dt * 0.8) snow(w, c.x + c.dir * 22, c.y - 2, 2); if (c.t < 0) { fed(w, c, 0.15); set(c, ''); } return; }
  if (c.do === 'rest') { stand(w, c, dt, 'rest'); if (c.t < 0) set(c, ''); return; } if (c.do === 'look') { stand(w, c, dt, 'wait', 'curious'); if (c.t < 0) set(c, ''); return; }
  if (Math.abs(off) > 18) { walkTo(w, c, c.x + off, S.v, dt); return; }
  const o = near(w, c, 'reindeer', 130, (q) => q.do === 'graze'), q = w.rnd(); if (o && q < 0.12) { c.mate = o; o.mate = c; set(c, 'spar', 8); set(o, 'spar', 8); saw(w, 'two reindeer try their antlers'); } else if (q < 0.3) set(c, 'look', 2 + w.rnd() * 2); else if (q < (night(w) ? 0.6 : 0.38)) set(c, 'rest', 14 + w.rnd() * 16); else set(c, 'graze', 4 + w.rnd() * 7);
}
function muskox(w: any, c: any, dt: number) {
  tick(w, c, dt); breathe(w, c, 24); const [lo, hi] = c.land, g = lead0(w, 'ox', lo + 130, hi - 130, 90), big = kin(w, 'muskox'); if (c.sp === 'calf' && big.length) { romp(w, c, big[0], dt); return; }
  if (c.do !== 'look' && alarmed(w, c, 180)) { set(c, 'look', 5); saw(w, 'a musk ox looks up'); }
  if (c.do === 'graze') { stand(w, c, dt, 'graze', 'graze'); if (w.dice() < dt * 0.7) snow(w, c.x + c.dir * 26, c.y - 2, 2); if (c.t < 0) { fed(w, c, 0.1); c.nib = (w.rnd() - 0.5) * 60; set(c, w.rnd() < 0.45 ? 'look' : '', 2 + w.rnd() * 3); } return; }
  if (c.do === 'look') { stand(w, c, dt, 'wait', 'curious'); if (c.t < 0) { snow(w, c.x, c.y - 26, 5); set(c, ''); } return; }   // up with the head, and the snow off its back
  const place = g.tx + (big.indexOf(c) - 0.5) * 150 + (c.nib ?? 0); if (Math.abs(place - c.x) > 24) walkTo(w, c, place, c.S.v, dt); else set(c, 'graze', 6 + w.rnd() * 12);
}
function wolf(w: any, c: any, dt: number) {   // they come with the night, to the fence at the end of the woods, and by day they are away
  tick(w, c, dt); breathe(w, c, 22); const N = nw(w), g = lead0(w, 'pack', 4690, 4770, 30), S = c.S, all = kin(w, 'wolf'), i = all.indexOf(c), late = night(w), gone = WW + 120 + i * 50, a = alarmed(w, c); if (!late && w.t < 1) c.x = gone; c.gone = !late && c.x > WW + 90; aside(c, g.prey?.back ?? lane(c), dt);
  if (a && c.do !== 'off') { set(c, 'off', 2.5); c.from = a.x; } if (c.do === 'off') { flee(w, c, { x: c.from }, dt); if (c.t < 0) set(c, ''); return; }
  if (!i && late) { // the first of them decides for both
    if (N.howl < w.t - 80 && w.rnd() < dt * 0.05) { N.howl = w.t; saw(w, 'the wolves howl'); }
    if (!g.prey && c.hunger > 0.4 && w.t > (g.rest ?? 0)) { const p = near(w, c, 'hare', 500); if (p) { g.prey = p; g.until = w.t + 12; saw(w, 'the wolves set out to hunt'); } }
  }
  if (g.prey && (g.prey.dead || w.t > g.until || !late)) { g.prey = null; g.rest = w.t + 40 + w.rnd() * 30; }
  if (late && w.t - N.howl < 6.5 + i * 0.4 && w.t - N.howl > i * 0.7) { stand(w, c, dt, 'howl', 'play'); if (w.dice() < dt * 2) puff(w, c.x + c.dir * 24, c.y - 34, 1, '#8496CC', { up: 14, wide: 3 }); return; }
  if (c.do === 'eat') { stand(w, c, dt, 'eat', 'graze'); if (c.t < 0) set(c, 'nap', 20); return; }
  if (g.prey) { const p = g.prey, d = Math.abs(p.x - c.x); set(c, 'hunt', 1); walkTo(w, c, p.x + (d > 120 ? (i ? 60 : -60) : 0), S.v * (d > 260 ? 1.5 : 3), dt, 'hunt'); if (d < 22 && w.rnd() < dt * 0.6) { catchIt(w, c, p, 0.9); for (const o of all) { o.hunger = 0.1; set(o, 'eat', 9); } g.prey = null; g.rest = w.t + 90; saw(w, 'the wolves catch a hare'); } return; }
  if (c.do === 'nap') { stand(w, c, dt, 'sleep'); if (c.t < 0) set(c, 'sit', 3); return; } if (c.do === 'sit') { stand(w, c, dt, 'wait', 'curious'); if (c.t < 0) set(c, ''); return; }
  if (c.do === 'hunt') set(c, ''); const to = !late ? gone : i ? all[0].x - all[0].dir * 52 : g.tx; if (Math.abs(to - c.x) > 26) { walkTo(w, c, to, S.v * (Math.abs(to - c.x) > 200 ? 1.7 : 1), dt); return; }
  if (late && w.rnd() < (i ? dt * 0.4 : 0.5)) set(c, w.rnd() < 0.4 ? 'nap' : 'sit', 5 + w.rnd() * 9); else stand(w, c, dt, 'wait');
}

// ---- the dog of the village, and those that belong to the herder and to the night watch
function husky(w: any, c: any, dt: number) {
  tick(w, c, dt); breathe(w, c, 18); const N = nw(w), S = c.S, foe = near(w, c, 'wolf', 260, (o) => o.mode === 'hunt' || far(o, c) < 110); if (foe && c.do !== 'bark') { set(c, 'bark', 4); told(w, 'the dogs bark'); }
  if (c.do === 'bark') { if (foe) c.dir = foe.x > c.x ? 1 : -1; stand(w, c, dt, 'howl', 'hunt'); if (c.t < 0) set(c, ''); return; }
  if (w.t - N.howl > 3 && w.t - N.howl < 10 && c.do !== 'nap') { if (c.do !== 'answer') { set(c, 'answer', 6); saw(w, 'the dogs answer the wolves'); } stand(w, c, dt, 'howl', 'play'); return; }
  const o = c.owner; if (o) { // it belongs to somebody, and goes where they go
    if (o.dead) c.owner = null; else { c.gone = !!o.gone && Math.abs(o.x - c.x) < 60; const to = o.x - o.dir * 34, d = Math.abs(to - c.x); if (d > (c.do === 'heel' ? 8 : 46)) { set(c, 'heel', 3); walkTo(w, c, to, d > 120 ? S.v * 2.4 : S.v * 0.9, dt); return; } stand(w, c, dt, o.mode === 'sit' ? 'sleep' : 'sit'); c.dir = o.x > c.x ? 1 : -1; if (c.do !== 'sit') set(c, 'sit', 9); return; }
  }
  const px = called(w, c, 260); if (px !== null && c.do !== 'nap') { if (Math.abs(px - c.x) < 40 || walkTo(w, c, px, S.v * 1.8, dt, 'curious')) { c.dir = px > c.x ? 1 : -1; stand(w, c, dt, 'sit', 'curious'); } return; }
  switch (c.do) {
    case 'sit': stand(w, c, dt, 'sit'); if (c.t < 0) set(c, ''); return; case 'nap': stand(w, c, dt, 'sleep'); if (c.t < 0) set(c, ''); return;
    case 'bow': stand(w, c, dt, 'play', 'play'); if (c.t < 0) { set(c, 'race', 5); saw(w, 'a dog wants to play'); } return;
    case 'race': walkTo(w, c, c.home + Math.sin(c.ph * 0.9 + c.seed) * 230, S.v * 2.5, dt, 'play'); if (w.dice() < dt * 4) snow(w, c.x, c.y, 2); if (c.t < 0) set(c, 'sit', 4); return;
    case 'go': if (walkTo(w, c, c.tx, S.v, dt) || c.t < 0) set(c, person(w, c.x, 60) && w.rnd() < 0.3 ? 'bow' : 'sit', 4 + w.rnd() * 6); return;
  }
  const q = w.rnd(), man = people(w).filter((p: any) => p.x > c.land[0] && p.x < c.land[1]); if (q < (night(w) ? 0.6 : 0.4)) set(c, 'nap', 14 + w.rnd() * 16); else { c.tx = man.length && q < 0.85 ? man[Math.floor(w.rnd() * man.length)].x + 24 : c.land[0] + w.rnd() * (c.land[1] - c.land[0]); c.home = clamp(c.tx, c.land[0] + 230, c.land[1] - 230); set(c, 'go', 12); }
}

// ---- the seal: it needs air, and holes are few. On the floes and by the hole of its pup it also lies on the ice
function seal(w: any, c: any, dt: number) {
  tick(w, c, dt); const S = c.S, Y = iceY(w), seals = kin(w, 'seal'); c.lung ??= c.seed % 40; c.hole ??= -1; const orca = near(w, c, 'orca greenshark', 260, (o) => o.sp === 'orca' || far(o, c) < 110);
  const below = !['haul', 'out', 'in', 'air'].includes(c.do); if (below) c.lung += dt;
  if (below && w.dice() < dt * 0.5) w.bubbles.push({ x: c.x + c.dir * 24, y: c.y - 8, vy: 26, ph: w.dice() * TAU, big: false, until: w.t + Math.max(0.3, (c.y - roofY(w, c.x)) / 28) });
  switch (c.do) {
    case 'air': { c.x += (c.tx - c.x) * Math.min(1, dt * 4); c.y += (Y + 9 + Math.sin(c.ph * 2) * 1.5 - c.y) * Math.min(1, dt * 5); c.vx = 0; c.vy = 0; c.pose = 'bob'; c.mode = 'breathe'; c.lung = Math.max(0, c.lung - dt * 14); breathe(w, c, 12); if (alarmed(w, c)) { set(c, 'dive', 2.5); return; }
      if (c.t < 0) { const taken = (n: number) => seals.some((o: any) => o !== c && o.floe === n && (o.do === 'haul' || o.do === 'out')), floe = c.hole < 0 ? FLOES.findIndex((f, n) => n !== 1 && Math.abs(f.x * G - c.x) < 110 && !taken(n)) : -1; if ((floe >= 0 || (c.hole === 1 && !danger(w, 1) && !taken(-1))) && (w.rnd() < 0.6 || orca)) { c.floe = floe; set(c, 'out', 1.4); spray(w, c.x, Y, 8); } else set(c, 'dive', 2); } return; }
    case 'out': { const f = c.floe >= 0 ? floeAt(w, c.floe) : null, to = f ? f.x : c.tx - 48; c.x += (to - c.x) * Math.min(1, dt * 2.2); c.y += ((f ? f.y : Y) - c.y) * Math.min(1, dt * 6); if (Math.abs(to - c.x) > 3) c.dir = to > c.x ? 1 : -1; c.vx = c.dir * 10; c.pose = 'crawl'; c.mode = 'roam'; c.pitch = 0; if (c.t < 0) { set(c, 'haul', 26 + w.rnd() * 40); saw(w, 'a seal hauls out'); } return; }
    case 'haul': { const f = c.floe >= 0 ? floeAt(w, c.floe) : null; if (f) { c.x += (f.x - c.x) * Math.min(1, dt * 2); c.y = f.y; } else c.y = Y; c.vx = 0; c.lung = 0; const u = (c.ph * 0.13 + c.seed * 0.1) % 1; c.pose = u < 0.24 ? 'look' : u > 0.86 ? 'scratch' : 'rest'; c.mode = 'rest';
      const b = person(w, c.x, 44) ?? alarmed(w, c); if (b || c.t < 0 || (f && Math.abs(nw(w).tilt[c.floe]!) > 0.16)) { set(c, 'in', b ? 0.5 : 1.3); c.quick = !!b; } return; }
    case 'in': { const f = c.floe >= 0, to = f ? floeAt(w, c.floe).x + floeAt(w, c.floe).half + 16 : c.tx, d = to - c.x; c.dir = d > 0 ? 1 : -1; c.vx = c.dir * (c.quick ? 130 : 40); c.x += Math.min(Math.abs(d), Math.abs(c.vx) * dt) * c.dir; c.pose = 'crawl'; c.mode = c.quick ? 'flee' : 'roam'; if (Math.abs(d) < 7) { spray(w, c.x, Y, 14); c.y = Y + 12; c.vy = 90; set(c, 'dive', 1.6); } return; }
    case 'dive': swimTo(w, c, c.x + c.dir * 90, c.y + 150, S.v * 1.8, dt, { out: c.y < roofY(w, c.x) + 20, turn: 4, mode: 'dive' }); if (c.t < 0) set(c, ''); return;
    case 'up': {
      if (c.hole >= 0 && danger(w, c.hole) && c.lung < 95) { const k = c.hole, a = airAt(c.x, (n) => n === k || danger(w, n)); c.shun = { k, until: w.t + 40 }; c.tx = a.x; c.hole = a.k; saw(w, 'a seal finds somebody at its hole and looks for another'); }
      const near0 = Math.abs(c.tx - c.x) < 14; if (swimTo(w, c, c.tx, near0 ? Y + 9 : roofY(w, c.tx) + 60, S.v * (near0 ? 1.2 : 1.7), dt, { out: near0, turn: 3.4, mode: 'breathe' }), near0 && c.y < Y + 16) { c.pitch = 0; set(c, 'air', 3 + w.rnd() * 4); spray(w, c.x, Y, 5); } return;
    }
  }
  if (orca && far(orca, c) < 200) { const a = airAt(c.x, (k) => danger(w, k)); c.tx = a.x; c.hole = a.k; set(c, 'up', 20); saw(w, 'a seal flees from an orca'); return; }
  if (c.lung > 46 + (c.seed % 14)) { const a = airAt(c.x, (k) => c.shun?.k === k && w.t < c.shun.until); c.tx = a.x; c.hole = a.k; set(c, 'up', 40); return; }
  const f = c.hunger > 0.3 ? near(w, c, 'herring capelin char cod', 220) : null; if (f) { swimTo(w, c, f.x, f.y, S.v * 2.4, dt, { turn: 4, mode: 'hunt' }); if (far(f, c) < 18) { catchIt(w, c, f, 0.6); saw(w, 'a seal catches a fish'); } return; }
  const px = called(w, c, 260); if (px !== null) { swimTo(w, c, px - c.dir * 30, w.ptr.y, S.v * 1.2, dt, { mode: 'curious' }); return; }
  const o = c.mate && !c.mate.dead && c.t > 0 ? c.mate : null; if (o) { swimTo(w, c, o.x + Math.cos(c.ph * 2.4) * 46, o.y + Math.sin(c.ph * 2.4) * 34, S.v * 1.6, dt, { turn: 4, mode: 'play' }); return; }
  if (c.t < 0 || c.do !== 'swim') { const m = near(w, c, 'seal', 200, (q) => q.do === 'swim' && !q.mate); if (m && w.rnd() < 0.4) { c.mate = m; set(c, 'swim', 6); saw(w, 'two seals play under the ice'); return; } c.mate = null; c.tx = clamp(c.home + (w.rnd() - 0.5) * 760, 400, 4060); c.ty = deepAt(w, c.tx, 0.1 + w.rnd() * 0.75); set(c, 'swim', 9); }
  if (swimTo(w, c, c.tx, c.ty, S.v * (0.8 + 0.35 * Math.max(0, Math.sin(c.ph * 1.5))), dt) < 26) c.t = -1;
}
function pup(w: any, c: any, dt: number) {   // white, and always in one place, by the hole where its mother comes up
  tick(w, c, dt); const x = holeX(1) - 82 + Math.round(Math.sin(w.t * 0.11) * 1.4) * 8, m = near(w, c, 'seal', 90, (o) => o.do === 'haul'), d = x - c.x; c.y = iceY(w); c.vx = 0; if (Math.abs(d) > 200) c.x = x;
  if (m) { c.dir = m.x > c.x ? 1 : -1; c.pose = 'rest'; c.mode = 'graze'; if (!c.hug) { c.hug = true; c.bubble = '♥'; c.bt = 2; saw(w, 'a pup drinks'); } return; } c.hug = false;
  if (Math.abs(d) > 10 || c.off && Math.abs(d) > 2) { c.off = true; c.dir = Math.sign(d); c.vx = c.dir * 9; c.x += c.vx * dt; c.pose = 'crawl'; c.mode = 'roam'; return; } c.off = false;
  const u = (c.ph * 0.11 + c.seed * 0.1) % 1; c.pose = u < 0.35 ? 'look' : 'rest'; c.mode = 'rest'; if (u < 0.01 && w.dice() < 0.3) c.dir = -c.dir;
}
function walrus(w: any, c: any, dt: number) {   // there is room for two on their floe, one at each end
  tick(w, c, dt); const S = c.S, Y = iceY(w), all = kin(w, 'walrus'), side = all.indexOf(c) % 2 ? 1 : -1, f = floeAt(w, 1), seat = f.x + side * 37; c.lung ??= 0; if (!c.do) { set(c, 'haul', 20 + w.rnd() * 50); c.x = seat; }
  if (c.do === 'haul' || c.do === 'leave') {
    const d = (c.do === 'leave' ? f.x + side * (f.half - 6) : seat) - c.x; c.y = f.y; c.vx = 0; c.pitch = 0; if (Math.abs(d) > 5) { c.dir = Math.sign(d); c.vx = c.dir * 17; c.x += c.vx * dt; c.pose = 'crawl'; c.mode = 'roam'; return; }
    if (c.do === 'leave') { set(c, 'swim', 40 + w.rnd() * 40); c.x = f.x + side * (f.half + 12); c.y = Y + 14; c.vy = 60; spray(w, c.x, Y, 26); saw(w, 'a walrus drops into the water'); return; }
    c.x += d * Math.min(1, dt); const o = all.find((q: any) => q !== c && q.do === 'haul'); if (c.roar > 0) { c.roar -= dt; c.pose = 'roar'; c.mode = 'play'; } else { c.pose = (c.ph * 0.09 + c.seed * 0.13) % 1 < 0.25 ? 'look' : 'rest'; c.mode = 'rest'; if (o && !(o.roar > 0) && w.rnd() < dt * 0.05) { c.roar = 3; o.roar = 3.4; c.dir = o.x > c.x ? 1 : -1; o.dir = -c.dir; saw(w, 'two walruses show their tusks'); } }
    if (c.t < 0 && o) set(c, 'leave', 9); return;
  }
  c.lung += dt; if (c.do === 'swim') { if (c.t < 0 || c.lung > 70) { set(c, 'home', 30); return; } const b = bedY(w, c.x) - 24, dig = c.hunger > 0.3; c.tx ||= 420 + w.rnd() * 560; if (swimTo(w, c, c.tx, dig ? b : deepAt(w, c.tx, 0.4), S.v, dt, { mode: dig && c.y > b - 14 ? 'graze' : 'roam' }) < 40) c.tx = 420 + w.rnd() * 560; if (dig && c.y > b - 14) { fed(w, c, 0.03 * dt); if (w.dice() < dt * 3) puff(w, c.x + c.dir * 40, b + 16, 2, '#3E488B', { up: 12, wide: 16 }); const k = near(w, c, 'kingcrab urchin', 34); if (k) { catchIt(w, c, k, 0.3); saw(w, 'a walrus digs up a crab'); } } return; }
  const to = f.x + side * (f.half + 10), up = Math.abs(to - c.x) < 24; swimTo(w, c, to, up ? Y + 8 : Y + 60, S.v * 1.5, dt, { out: up || wet(c.x), turn: 3, mode: 'breathe' }); if (up && c.y < Y + 18) { c.lung = 0; set(c, 'haul', 45 + w.rnd() * 60); spray(w, c.x, Y, 12); saw(w, 'a walrus climbs onto the floe'); }
}

// ---- narwhals, belugas and the orca. The first of a pod leads; all must breathe, and they do it together: in the open fjord with their backs out, at a hole with only the head under it
const PODS: Record<string, { lo: number; hi: number; lung: number; deep: [number, number] }> = { narwhal: { lo: 1300, hi: 2600, lung: 70, deep: [0.35, 0.95] }, beluga: { lo: 2600, hi: 3950, lung: 55, deep: [0.15, 0.7] }, orca: { lo: 400, hi: 1900, lung: 60, deep: [0.1, 0.7] } };
function pod(w: any, c: any, dt: number) {
  tick(w, c, dt); const S = c.S, K = PODS[c.sp]!, N = nw(w), g = N.pods[c.sp] ??= { lung: 0, up: 0, hole: -1, t: -1, tx: 0, ty: 0, at: -1 }, Y = iceY(w), all = kin(w, c.sp), i = all.indexOf(c), first = i === 0; if (g.t !== w.t) { g.t = w.t; g.lung += dt; }
  if (first) {
    if (g.lung > K.lung && !g.up) { const a = airAt(c.x + c.dir * 100, (k) => c.sp === 'orca' || danger(w, k)); g.up = a.x; g.hole = a.k; g.hold = 0; }
    if (g.up) { if (Math.abs(g.up - c.x) < 90) g.hold += dt; if (g.hold > 9) { g.up = 0; g.lung = 0; g.at = -1; } }
    else if (w.t > g.at || Math.abs(g.tx - c.x) < 60) { g.tx = clamp(c.x + (w.rnd() < 0.8 ? c.dir : -c.dir) * (500 + w.rnd() * 900), K.lo, K.hi); if (Math.abs(g.tx - c.x) < 300) g.tx = c.x > (K.lo + K.hi) / 2 ? K.lo : K.hi; g.ty = K.deep[0] + w.rnd() * (K.deep[1] - K.deep[0]); g.at = w.t + 40; }
  }
  if (c.sp === 'orca' && N.wave && !N.wave.hit) { const m = N.wave, to = m.go ? m.front + m.side * 26 : m.x + m.side * 330; swimTo(w, c, to, Y + (m.go > 2 ? 70 : 34), S.v * (m.go ? 2.6 : 2.8), dt, { out: wet(c.x) && wet(to), turn: 3, mode: 'hunt' }); g.lung = 0; return; }
  if (g.up) { // they take turns: up with a blow, and down again
    const hole = g.hole >= 0; if (g.hold > i * 4 && !c.blown) {
      if (!c.side) c.side = g.up > c.x ? 1 : -1; const x = hole ? g.up - c.side * S.r : g.up + (i - all.length / 2) * 44, d = Math.abs(x - c.x); swimTo(w, c, x, Y + 12, S.v * 1.5, dt, { out: !hole && d < 70 && wet(x), turn: 2.6, mode: 'breathe' }); if (hole && d < 40) { c.dir = c.side; c.pitch = -0.3; }
      if (hole ? d < 16 && c.y < Math.max(roofY(w, c.x - S.r), roofY(w, c.x + S.r)) + S.low + 12 : c.y < Y + S.low * 0.9 + 8) { c.blown = true; puff(w, hole ? g.up : c.x + c.dir * S.r * 0.5, Y - 4, 16, '#AEBEE2', { wide: 9, up: 62, life: 1.6, r: 2 }); spray(w, hole ? g.up : c.x, Y, 6); saw(w, `${c.sp} blows`); }
    } else swimTo(w, c, g.up + Math.sin(c.ph * 0.6 + i * 2) * 110, Math.max(roofY(w, g.up), Y + 50) + 60 + i * 24, S.v, dt, { turn: 1.6 }); return;
  } c.blown = false; c.side = 0;
  if (c.sp === 'orca') { const s = c.hunger > 0.6 ? near(w, c, 'seal', 330, (o) => ['swim', 'up', 'dive', ''].includes(o.do)) : null; if (s) { swimTo(w, c, s.x, s.y, S.v * 2, dt, { turn: 2, mode: 'hunt' }); c.chase += dt; if (far(s, c) < 34 && w.rnd() < 0.1) { catchIt(w, c, s, 0.9); saw(w, 'an orca catches a seal'); } if (c.chase > 7) { c.hunger = 0.1; c.chase = 0; } return; } c.chase = 0; }
  else { const o = near(w, c, 'orca', 380); if (o) { const way = Math.sign(c.x - o.x || 1); swimTo(w, c, c.x + way * 300, roofY(w, c.x) + 40, S.v * 1.9, dt, { turn: 2.4, mode: 'flee' }); g.tx = clamp(c.x + way * 700, K.lo, K.hi); g.at = w.t + 20; told(w, `${c.sp}s hide from the orca in the ice`); return; } }
  if (c.cross > 0) { c.cross -= dt; const m = c.mate; c.dir = m.x > c.x ? 1 : -1; c.vx *= 0.9; c.vy = Math.sin(c.ph * 2 + (c.dir > 0 ? 0 : 1)) * 8; c.x += (m.x - c.dir * 158 - c.x) * dt; c.y += (m.y - c.y) * 0.3 * dt + c.vy * dt; c.pitch = -0.32 + Math.sin(c.ph * 2.2) * 0.12; c.pose = 'swim'; c.mode = 'play'; return; }
  const px = c.sp === 'beluga' ? called(w, c, 420) : null; if (px !== null) { const a = c.ph * 0.6 + i * 1.3; swimTo(w, c, px + Math.cos(a) * 110, w.ptr.y + Math.sin(a) * 60, S.v * 1.4, dt, { turn: 2, mode: 'curious' }); return; }
  if (first) { const m = all[1]; swimTo(w, c, g.tx, deepAt(w, c.x + c.dir * 60, g.ty), S.v, dt, { turn: 0.9 }); if (c.sp === 'narwhal' && m && Math.abs(m.x - c.x) < 260 && w.rnd() < dt * 0.03) { c.mate = m; m.mate = c; c.cross = m.cross = 7; saw(w, 'two narwhals cross their tusks'); } }
  else { const a = all[0]; swimTo(w, c, a.x - a.dir * 98, a.y + 54 + Math.sin(c.ph * 0.5) * 10, S.v * clamp(far(a, c) / 160, 0.5, 1.8), dt, { turn: 1.2 }); }
  if (c.sp === 'beluga' && w.dice() < dt * 0.12) { for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; w.bubbles.push({ x: c.x + c.dir * 62 + Math.cos(a) * 5, y: c.y + Math.sin(a) * 13, vy: 9, ph: 0, big: k % 3 === 0, until: w.t + 2.4 }); } saw(w, 'a beluga blows a ring'); }
}
function bowhead(w: any, c: any, dt: number) { // large and slow, the oldest one here
  tick(w, c, dt); if (c.x < 500) c.go = 1; else if (c.x > 3500) c.go = -1; c.go ??= c.dir; swimTo(w, c, c.x + c.go * 400, w.H - 150 + Math.sin(c.ph * 0.1) * 34, c.S.v, dt, { turn: 0.4 }); if (w.dice() < dt * 0.05) puff(w, c.x + c.dir * 40, c.y - 40, 2, '#1F6C70', { up: 20 }); c.mode = 'cruise';
}
function greenshark(w: any, c: any, dt: number) { // hardly faster than a drifting log, blind, and nobody knows how old
  tick(w, c, dt); const f = c.hunger > 0.4 ? near(w, c, 'char cod', 90) : null; if (f) { swimTo(w, c, f.x, f.y, c.S.v * 2.4, dt, { turn: 1.2, mode: 'hunt' }); if (far(f, c) < 40) { catchIt(w, c, f, 0.5); saw(w, 'the old shark catches a fish'); } return; }
  if (c.x < 520) c.go = 1; else if (c.x > 3550) c.go = -1; c.go ??= c.dir; swimTo(w, c, c.x + c.go * 300, bedY(w, c.x) - 62 + Math.sin(c.ph * 0.15) * 18, c.S.v, dt, { turn: 0.5 }); c.mode = 'cruise';
}

// ---- where a bird sits: from, to (in cells) and how many cells over the ice, each on the top of something painted. The same list gives the world its levels, so nobody sits where there is nothing
const TOPS: [number, number, number][] = [[HUT + 12, HUT + 21, 35], [888, 923, 30], [952, 959, 31], [987, 1013, 22], [1034, 1039, 24], ...LAMPS.map((l): [number, number, number] => [l.x - 1, l.x + 3, l.dy + (l.x > 1200 ? 24 : 22)]), [1090, 1096, 31], [1157, 1159, 22], [1351, 1353, 20], [1377, 1379, 36], [1518, 1530, 19], [SHIP + 43, SHIP + 45, 24]];
export const PERCHES: Level[] = [...TOPS.map(([a, b, up], k): Level => ({ id: `top${k}`, kind: 'top', a: a * G, b: (b + 1) * G, y: (w) => iceY(w) - up * G })), ...STACK.ledges.map(([, a, b], k): Level => ({ id: `ledge${k}`, kind: 'ledge', a: (STACK.x + a) * G, b: (STACK.x + b) * G, y: (w) => LEDGE(w, k).y })), { id: 'rock', kind: 'ledge', a: (STACK.x - 6) * G, b: (STACK.x + 7) * G, y: (w) => stackTop(rows(w)) * G }];
interface Seat { x: number; y: (w: any) => number }
const SEATS: Seat[] = PERCHES.slice(0, TOPS.length).map((l) => ({ x: (l.a + l.b) / 2, y: (w) => l.y(w, 0) }));
const seatFor = (w: any, c: any, r: number): Seat | null => { const l = SEATS.filter((s) => s.x > c.land[0] && s.x < c.land[1] && Math.abs(s.x - c.x) < r && !w.list.some((o: any) => o.seat === s && !o.dead)); return l[Math.floor(w.rnd() * l.length)] ?? null; };
function wing(w: any, c: any, tx: number, ty: number, v: number, dt: number, mode = 'roam', turn = 1.8): number {
  const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy) || 1, go = v * pace(w) * Math.min(1, d / 40 + 0.25); c.vx += (dx / d * go - c.vx) * Math.min(1, dt * turn); c.vy += (dy / d * go + Math.sin(c.ph * 1.3) * 5 - c.vy) * Math.min(1, dt * turn); c.x = clamp(c.x + c.vx * dt, 6, WW - 6); c.y = Math.min(c.y + c.vy * dt, iceY(w) - 4); if (Math.abs(c.vx) > 5) c.dir = c.vx > 0 ? 1 : -1;
  c.pose = c.vy > 12 || Math.sin(c.ph * 0.7 + c.seed) > 0.55 ? 'glide' : 'fly'; c.mode = mode; return d;
}
function sits(w: any, c: any, pose: string, mode = 'perch') { c.x = c.seat.x; c.y = c.seat.y(w); c.vx = c.vy = 0; c.pose = pose; c.mode = mode; if (c.t < 0) { c.seat = null; set(c, ''); } }
const lands = (w: any, c: any, secs: number, dt: number) => { if (wing(w, c, c.seat.x, c.seat.y(w), c.S.v, dt, 'roam', 3) < 9) set(c, 'sit', secs); };

// ---- sea birds: from the ledge into the water, under it, and home with a fish. Each has a place of its own on the bird rock: which ledge, and how far along it
const NESTS: Record<string, [number, number][]> = { puffin: [[1, 0.5], [3, 0.4], [5, 0.6]], auk: [[2, 0.3], [2, 0.7], [4, 0.35], [4, 0.75]] };
const sea = (w: any, c: any) => iceY(w) - 13 - (c.seed % 3) * 3;   // where it floats: on the water between the near floes and the far ones
const paddle = (w: any, c: any, dt: number) => { const [a, b] = bay(c.x), o = near(w, c, 'eider gull tern puffin auk', 46, (q) => q.do === 'float'); if (c.x < a || c.x > b) c.dir = c.x < a ? 1 : -1; else if (o) c.dir = c.x < o.x ? -1 : 1; else if (w.dice() < dt * 0.04) c.dir = -c.dir; c.vx = c.dir * (o ? 16 : 9); c.vy = 0; c.x += c.vx * dt; c.y += (sea(w, c) + Math.sin(c.ph * 1.6 + c.seed) * 1.6 - c.y) * Math.min(1, dt * 4); c.pose = 'float'; c.mode = 'rest'; };   // never quite still
const dips = (w: any, c: any, to: number, deep: number) => { c.tx = clamp(to, ...bay(c.x)); c.ty = iceY(w) + deep; spray(w, c.x, c.y, 4); set(c, 'dive', 6); };
function dive(w: any, c: any, dt: number): boolean {   // under the water, after a fish when there is one near, and up again. True: it is back at the top
  const v = c.S.v, Y = iceY(w), up = c.t < 0 || c.fish, f = up ? null : near(w, c, 'capelin krill', 150), x = up ? clamp(c.x, ...bay(c.x)) : f ? clamp(f.x, WEST, EAST) : c.tx, dx = x - c.x, dy = Math.min(f ? f.y : c.ty, bedY(w, x) - 14) - c.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, dt * 3);
  c.vx += ((up ? clamp(dx * 2, -v, v) || c.dir * v * 0.3 : dx / d * v * 0.9) - c.vx) * k; c.vy += ((up ? -v : dy / d * v * 0.9) - c.vy) * k; c.x = clamp(c.x + c.vx * dt, WEST, EAST); c.y = Math.max(Y + (up ? 0 : 6), c.y + c.vy * dt); if (Math.abs(c.vx) > 4) c.dir = c.vx > 0 ? 1 : -1; c.pose = 'dive'; c.mode = up ? 'breathe' : f ? 'hunt' : 'dive';
  if (w.dice() < dt * 5) w.bubbles.push({ x: c.x - c.dir * 8, y: c.y, vy: 30, ph: 0, big: false, until: w.t + (c.y - Y) / 32 }); if (f && far(f, c) < 14) { c.fish = 1; fed(w, c, 0.3); saw(w, `${c.sp} catches a fish under water`); } else if (!up && !f && d < 16) c.t = -1;
  if (!up || c.y > Y + 3) return false; c.y = Y; c.vy = 0; spray(w, c.x, Y, 4); return true;
}
function seabird(w: any, c: any, dt: number) {
  tick(w, c, dt); const S = c.S, Y = iceY(w), small = c.sp === 'auk', mine = kin(w, c.sp); c.nest ??= NESTS[c.sp]!.find((n) => !mine.some((o: any) => o.nest === n)) ?? NESTS[c.sp]![0]; const L = LEDGE(w, c.nest[0]), spot = L.a + (L.b - L.a) * c.nest[1]; if (!c.do) { if (w.t < 3) { set(c, 'home', w.rnd() * 20); c.x = spot; } else set(c, 'back'); }
  const hawk = near(w, c, 'eagle', 190, (o) => o.do === 'strike') ?? alarmed(w, c); if (hawk && c.do === 'home') { set(c, 'wheel', 4 + w.rnd() * 3); told(w, 'the colony takes off'); } if (hawk && c.do === 'float') dips(w, c, c.x + (w.rnd() - 0.5) * 160, 90);
  switch (c.do) {
    case 'home': c.x += (spot - c.x) * Math.min(1, dt * 6); c.y = L.y; c.vx = c.vy = 0; c.pose = 'stand'; c.mode = 'rest'; if (w.dice() < dt * 0.3) c.dir = -c.dir; if (c.t > 0) return; if (c.fish) { c.fish = 0; fed(w, c, 0.5); c.t = 9 + w.rnd() * 25; return; } if (w.rnd() < 0.3) { set(c, 'wheel', 5 + w.rnd() * 5); if (small) for (const o of mine) if (o.do === 'home' && w.rnd() < 0.6) set(o, 'wheel', 4 + w.rnd() * 6); } else { const [a, b] = bay(0); c.tx = a + w.rnd() * (b - a); set(c, 'down', 9); } return;
    case 'wheel': { const a = w.t * (small ? 0.9 : 0.6) + (c.seed % 40) * 0.03, cx = STACK.x * G + Math.sin(w.t * 0.13) * 170, cy = Y - 190 + Math.sin(w.t * 0.31) * 50; wing(w, c, cx + Math.cos(a) * 210 + (c.seed % 60) - 30, cy + Math.sin(a * 1.7) * 74 + (c.seed % 44) - 22, S.v * (small ? 1.5 : 1.2), dt, hawk ? 'flee' : 'roam', 3.4); if (c.t < 0) set(c, 'back'); return; }
    case 'down': if (wing(w, c, c.tx, sea(w, c), S.v * 1.2, dt, 'dive', 3.4) < 12 || c.y > sea(w, c)) { if (w.rnd() < 0.6) dips(w, c, c.x + (w.rnd() - 0.5) * 240, 60 + w.rnd() * 170); else { spray(w, c.x, c.y, 5); set(c, 'float', 4 + w.rnd() * 9); } } return;
    case 'float': paddle(w, c, dt); if (c.t < 0) { if (w.rnd() < 0.5) dips(w, c, c.x + (w.rnd() - 0.5) * 200, 70 + w.rnd() * 160); else set(c, 'back'); } return;
    case 'dive': if (dive(w, c, dt)) set(c, c.fish ? 'back' : 'float', 3 + w.rnd() * 6); return;
    case 'back': if (wing(w, c, spot, L.y - 2, S.v * 1.15, dt, 'roam', 3.4) < 10) set(c, 'home', c.fish ? 3 : 10 + w.rnd() * 25);
  }
}
function eider(w: any, c: any, dt: number) {   // it lives on the water
  tick(w, c, dt); if (c.do === 'dive') { if (dive(w, c, dt)) { c.fish = 0; set(c, 'float', 9 + w.rnd() * 20); } return; }
  paddle(w, c, dt); if (!c.do) set(c, 'float', 5 + w.rnd() * 20); else if (c.t < 0 || alarmed(w, c)) dips(w, c, c.x + (w.rnd() - 0.5) * 200, 70 + w.rnd() * 160);
}

// ---- those of the air
function owl(w: any, c: any, dt: number) {
  tick(w, c, dt); const a = alarmed(w, c), S = c.S, [lo, hi] = c.land, day = !dark(w), prey = (r: number) => near(w, c, 'lemming hare ptarmigan', r, (o) => !o.under && o.do !== 'burrow'), crow = near(w, c, 'raven', 60, (o) => o.do === 'mob'), off = (x: number, secs: number) => { c.seat = null; c.tx = clamp(x, lo, hi); c.ty = iceY(w) - 170 - w.rnd() * 50; set(c, 'go', secs); };
  if ((a || crow) && c.do !== 'go') { off(c.x + (w.rnd() < 0.5 ? -500 : 500), 7); if (crow) saw(w, 'ravens chase an owl off its roof'); }
  switch (c.do) {
    case 'sit': { if (day) { c.t = Math.max(c.t, 2); sits(w, c, 'perch', 'sleep'); return; } sits(w, c, 'perch'); const p = c.hunger > 0.2 ? prey(460) : null; if (p) { c.prey = p; c.seat = null; set(c, 'hunt', 9); } return; }
    case 'land': lands(w, c, 14 + w.rnd() * 25, dt); return;
    case 'hunt': { const p = c.prey; if (p.dead || p.under || c.t < 0) { set(c, ''); return; } const close = Math.abs(p.x - c.x) < 110; wing(w, c, p.x, close ? p.y - 6 : iceY(w) - 100, S.v * 1.4, dt, 'hunt', 2.6); if (close) set(c, 'strike', 2.4); return; }
    case 'strike': { const p = c.prey; if (p.dead || p.under || c.t < 0) { off(c.x + c.dir * 240, 5); saw(w, 'an owl strikes and misses'); return; } const d = wing(w, c, p.x, p.y - 4, S.v * 2.5, dt, 'hunt', 5); c.pose = 'strike'; if (d < 18) { snow(w, p.x, p.y, 8); if (p.sp === 'hare' && w.rnd() < 0.6) { saw(w, 'a hare gets away from an owl'); off(c.x + c.dir * 240, 5); } else { catchIt(w, c, p, 0.7); saw(w, 'an owl catches its meal'); set(c, ''); } } return; }
    case 'go': { const p = !day && c.hunger > 0.25 && c.t < 5 ? prey(330) : null; if (p) { c.prey = p; set(c, 'hunt', 9); } else if (wing(w, c, c.tx, c.ty, S.v, dt) < 40 || c.t < 0) set(c, ''); return; }
  }
  const s = day || w.rnd() < 0.75 ? seatFor(w, c, 2000) : null; if (s) { c.seat = s; set(c, w.t < 3 ? 'sit' : 'land', 30); } else off(c.x + (w.rnd() - 0.5) * 1400, 10);
}
const RACK = 1000 * G, RAIL = 22 * G;   // where the fish hang to dry
function raven(w: any, c: any, dt: number) {
  tick(w, c, dt); const S = c.S, Y = iceY(w), a = alarmed(w, c), [lo, hi] = c.land, go = (x: number, secs: number) => { c.seat = null; c.tx = clamp(x, lo, hi); c.ty = Y - 90 - w.rnd() * 210; set(c, 'go', secs); }; if (a && c.do !== 'go') go(c.x + (c.x > a.x ? 320 : -320), 4);
  switch (c.do) {
    case 'sit': sits(w, c, (c.ph * 0.4) % 1 < 0.2 ? 'peck' : 'stand'); return;
    case 'land': lands(w, c, 8 + w.rnd() * 16, dt); return;
    case 'get': if (wing(w, c, c.tx, Y - RAIL, S.v * 1.2, dt, 'hunt', 3) < 11) { set(c, 'eat', 4 + w.rnd() * 4); saw(w, 'a raven steals a dried fish'); } else if (c.t < 0) set(c, ''); return;
    case 'eat': c.vx = c.vy = 0; c.y = Y - RAIL; c.pose = 'peck'; c.mode = 'graze'; if (c.t < 0) { fed(w, c, 0.4); set(c, ''); } else if (person(w, c.x, 34)) { saw(w, 'a raven hops out of reach'); go(c.x + 200, 5); } return;
    case 'tease': { const d = c.mate; if (d.dead || d.gone || c.t < 0) { set(c, ''); return; } if (wing(w, c, d.x - d.dir * 26, Y - 12 - Math.abs(Math.sin(c.ph * 2)) * 26, S.v, dt, 'play', 4) < 14 && d.do !== 'race') { d.dir = c.x > d.x ? 1 : -1; set(d, 'race', 3); saw(w, "a raven pulls a dog's tail"); go(c.x + 200, 5); } return; }
    case 'mob': { const o = c.mate, q = c.ph * 2.4; if (o.dead || c.t < 0) { set(c, ''); return; } wing(w, c, o.x + Math.cos(q) * 44, o.y - 24 + Math.sin(q) * 18, S.v * 1.6, dt, 'hunt', 4); return; }   // round and round its head, until it leaves
    case 'go': if (wing(w, c, c.tx, c.ty, S.v, dt) < 40 || c.t < 0) set(c, ''); return;
  }
  const o = near(w, c, 'owl', 420, (q) => q.do === 'sit'), h = near(w, c, 'husky', 420, (q) => !q.gone && ['sit', 'nap'].includes(q.do)), q = w.rnd(), s = seatFor(w, c, 700);
  if (o && q < 0.15) { c.mate = o; set(c, 'mob', 6); } else if (h && q < 0.3) { c.mate = h; set(c, 'tease', 9); } else if (q < 0.45 && RACK > lo && RACK < hi) { c.tx = RACK + (w.rnd() - 0.5) * 60; set(c, 'get', 14); } else if (s && q < 0.85) { c.seat = s; set(c, 'land', 16); } else go(c.x + (w.rnd() - 0.5) * 900, 9);
}
function gull(w: any, c: any, dt: number) {
  tick(w, c, dt); const S = c.S, Y = iceY(w), a = alarmed(w, c), go = (x: number, secs: number) => { c.seat = null; c.tx = clamp(x, c.land[0], c.land[1]); c.ty = Y - 60 - w.rnd() * 220; set(c, 'go', secs); }; if (a && c.do !== 'go') go(c.x + (c.x > a.x ? 260 : -260), 4);
  switch (c.do) {
    case 'float': paddle(w, c, dt); if (c.t < 0) go(c.x + (w.rnd() - 0.5) * 600, 7); return;
    case 'sit': sits(w, c, 'stand'); return;
    case 'land': lands(w, c, 10 + w.rnd() * 16, dt); return;
    case 'rob': { const p = c.mate; if (p.dead || !p.fish || c.t < 0) { set(c, ''); return; } if (wing(w, c, p.x, p.y, S.v * 2.1, dt, 'hunt', 4) < 16) { p.fish = 0; set(p, 'wheel', 4); fed(w, c, 0.5); saw(w, 'a gull robs a puffin'); set(c, ''); } return; }
    case 'plunge': if (wing(w, c, c.tx, sea(w, c), S.v * 2.4, dt, 'dive', 5) < 14 || c.y > sea(w, c)) { spray(w, c.x, c.y, 8); if (near(w, { x: c.x, y: Y + 40 }, 'capelin krill', 60)) { fed(w, c, 0.5); saw(w, c.sp === 'tern' ? 'an arctic tern takes a fish' : 'a gull takes a fish'); } set(c, 'float', 6 + w.rnd() * 14); } else c.pose = 'glide'; return;
    case 'go': if (wing(w, c, c.tx, c.ty, S.v, dt) < 40 || c.t < 0) set(c, ''); return;
  }
  const p = c.sp === 'tern' ? null : near(w, c, 'puffin', 420, (o) => o.fish && o.do === 'back'), q = w.rnd(), s = seatFor(w, c, 2000); if (p && q < 0.5) { c.mate = p; set(c, 'rob', 6); } else if (q < 0.45 && c.x > WEST && c.x < 690) { c.tx = clamp(c.x + c.dir * 50, ...bay(0)); set(c, 'plunge', 4); } else if (s && q > 0.8) { c.seat = s; set(c, 'land', 30); } else go(c.x + (w.rnd() - 0.5) * 900, 8);
}
function eagle(w: any, c: any, dt: number) {   // it sleeps and sits on the top of the bird rock
  tick(w, c, dt); const S = c.S, Y = iceY(w), top = stackTop(rows(w)) * G, late = night(w), soar = () => { c.tx = c.land[0] + w.rnd() * (c.land[1] - c.land[0]); c.ty = Y - 230 - w.rnd() * 90; set(c, 'soar', 16); };
  switch (c.do) {
    case 'sit': c.x = STACK.x * G; c.y = top; c.vx = c.vy = 0; c.pose = 'perch'; c.mode = late ? 'sleep' : 'perch'; if (alarmed(w, c) || c.t < 0 && !late) soar(); return;
    case 'home': if (wing(w, c, STACK.x * G, top, S.v, dt, 'roam', 2.4) < 12) set(c, 'sit', 20 + w.rnd() * 30); return;
    case 'strike': { const p = c.prey; if (p.dead || c.t < 0 || p.y > Y + 14) { c.hunger = 0.1; soar(); saw(w, 'the eagle misses'); return; } const d = wing(w, c, p.x, p.y, S.v * 2.6, dt, 'hunt', 3.6); c.pose = 'strike'; if (d < 24 && w.rnd() < 0.02) { catchIt(w, c, p, 0.8); puff(w, c.x, c.y, 8, '#F4F6FC', { wide: 18, up: 6, fall: 20, life: 2.4 }); saw(w, 'the eagle catches a bird'); set(c, 'home'); } return; }
    case 'soar': { const p = c.hunger > 0.3 && !late ? near(w, c, 'puffin auk', 420, (o) => o.y < Y + 4 && o.do !== 'home') : null; if (p) { c.prey = p; set(c, 'strike', 5); return; } const d = wing(w, c, c.tx + Math.cos(c.ph * 0.5) * 120, c.ty + Math.sin(c.ph * 0.5) * 40, S.v, dt, 'roam', 1); c.pose = Math.sin(c.ph * 0.4) > 0.6 ? 'fly' : 'glide'; if (d < 60 || c.t < 0 || late) set(c, ''); return; }
  }
  if (w.t < 3) set(c, 'sit', 9); else if (late || w.rnd() < 0.4) set(c, 'home'); else soar();
}
function goose(w: any, c: any, dt: number) { // a wedge that crosses the whole sky; the first one is relieved on the way
  tick(w, c, dt); const all = kin(w, 'goose'), i = all.indexOf(c), a = all[0], S = c.S; c.go ??= a.go ?? c.dir; if (i === 0) { c.vx = c.go * S.v; c.x += c.vx * dt; c.y = 90 + iceY(w) * 0.12 + Math.sin(c.ph * 0.3) * 16; if (c.x < -160 || c.x > WW + 160) { for (const o of all) kill(w, o); nw(w).geese = w.t + 150 + w.rnd() * 160; return; } if (all.length > 3 && w.rnd() < dt * 0.05) { const k = w.list.indexOf(c), l = w.list.indexOf(all[all.length - 1]); [w.list[k], w.list[l]] = [w.list[l], w.list[k]]; } }
  else { const k = Math.ceil(i / 2), s = i % 2 ? 1 : -1, tx = a.x - a.go * k * 40, ty = a.y + s * k * 15 + Math.sin(c.ph * 0.9 + i) * 3; c.vx = a.go * S.v + clamp((tx - c.x) * 0.8, -40, 40); c.vy = (ty - c.y) * 0.8; c.x += c.vx * dt; c.y += c.vy * dt; } c.dir = a.go; c.pose = 'fly'; c.mode = 'roam';
}

// ---- a flock of small birds: they feed together on open ground, where no house and no hole is, and all go up at once
const LAWNS = [2540, 1230, 4690];
function bunting(w: any, c: any, dt: number) {
  tick(w, c, dt); const N = nw(w) as any, g = N.flock ??= { x: LAWNS[0], x0: 0, x1: 0, up: 0, d: 0, at: 15, t: -1 }, Y = iceY(w), side = (kin(w, 'bunting').indexOf(c) - 2.5) * 25, late = c.seed % 7 / 10; c.back = (c.seed >> 5) % 3 * 3;
  if (g.t !== w.t) { g.t = w.t; if (!g.up && w.t > g.at) { const bread = crumbs(w).find((f) => f.sink && f.x > 2240 && HOLES.every((_, k) => Math.abs(holeX(k) - f.x) > 90)) ?? (people(w).some((p: any) => p.sp === 'elder' && p.mode === 'feed') ? { x: LAWNS[0] } : null); if (bread) told(w, 'the buntings come for crumbs'); g.up = w.t; g.x0 = g.x; g.x1 = bread ? bread.x : LAWNS.filter((x) => x !== g.x)[Math.floor(w.rnd() * 2)]!; g.d = 3 + Math.abs(g.x1 - g.x0) / 110; } if (g.up && w.t - g.up > g.d) { g.up = 0; g.x = g.x1; g.at = w.t + 20 + w.rnd() * 30; } }
  if (g.up) { const u = clamp((w.t - g.up - late) / (g.d - 0.8), 0, 1), e = u * u * (3 - 2 * u), x = g.x0 + (g.x1 - g.x0) * e + side * (1 - Math.sin(u * Math.PI) * 0.35), y = Y - c.back - Math.sin(u * Math.PI) * (95 + 34 * Math.sin(late * 13 + u * 11)) - Math.sin(u * 14 + late * 7) * 13 * Math.sin(u * Math.PI); if (u > 0) { c.do = u < 1 ? 'air' : 'peck'; c.vx = (x - c.x) * 6; c.vy = (y - c.y) * 6; c.x += c.vx * dt; c.y = Math.min(Y - c.back, c.y + c.vy * dt); if (Math.abs(c.vx) > 4) c.dir = c.vx > 0 ? 1 : -1; c.pose = 'fly'; c.mode = 'roam'; } return; }
  if (c.y < Y - c.back) { c.vx *= 0.9; c.vy = 60; c.x += c.vx * dt; c.y = Math.min(Y - c.back, c.y + c.vy * dt); c.pose = 'fly'; c.mode = 'roam'; return; }
  const foe = near(w, c, 'fox stoat husky', 60) ?? alarmed(w, c) ?? people(w).find((p: any) => p.mode !== 'feed' && p.mode !== 'sit' && Math.abs(p.x - c.x) < 34); if (foe) { g.at = w.t; told(w, 'the buntings go up'); }
  c.vy = 0; if (c.t < 0) { set(c, c.do === 'hop' ? 'peck' : 'hop', 0.6 + w.rnd() * 2); c.tx = g.x + side + (w.rnd() - 0.5) * 14; } if (c.do === 'hop' && Math.abs(c.tx - c.x) > 3) { c.vx = Math.sign(c.tx - c.x) * 20; c.x += c.vx * dt; c.dir = Math.sign(c.vx); c.way += 20 * dt; c.pose = 'walk'; c.mode = 'roam'; } else { c.vx = 0; c.pose = 'peck'; c.mode = 'graze'; }
}

// ---- the sleeper in the earth
function sleeper(w: any, c: any, dt: number) { tick(w, c, dt); c.x = DEN.x * G - 4; c.y = iceY(w) + (DEN.dy + DEN.ry - 3) * G; c.vx = c.vy = 0; if (alarmed(w, c, 60) && !(c.roll > 0)) { c.roll = 3; saw(w, 'the brown bear turns over'); } if (w.rnd() < dt * 0.012) { c.roll = 3; saw(w, 'the brown bear turns over'); } c.roll = (c.roll ?? 0) - dt; c.pose = c.roll > 0 ? 'turn' : 'sleep'; c.mode = 'rest'; if (!(c.roll > 0) && w.dice() < dt * 0.5) puff(w, c.x + 62, c.y - 8, 1, '#5C6AAE', { up: 10, wide: 2, life: 2 }); }
function kit(w: any, c: any, dt: number) {   // small foxes who wait at home, and get bored
  tick(w, c, dt); const i = c.no ??= kin(w, 'kit').indexOf(c), y = iceY(w) + (FOX.dy + FOX.ry - 2) * G, spot = FOX.x * G + (i - 0.5) * 24; c.y = y; c.back = 0; if (c.do === 'nap') { c.vx = 0; c.x += (spot - c.x) * Math.min(1, dt * 2); c.pose = 'sleep'; c.mode = 'rest'; if (c.t < 0) set(c, 'romp', 7 + w.rnd() * 9); return; }
  if (c.do === 'romp') { const to = FOX.x * G + Math.sin(c.ph * 1.3 + i * 2) * 30, d = to - c.x; c.vx = clamp(d * 3, -46, 46); c.x += c.vx * dt; c.way += Math.abs(c.vx) * dt; if (Math.abs(c.vx) > 3) c.dir = Math.sign(c.vx); c.pose = 'walk'; c.mode = 'play'; c.y = y - Math.max(0, Math.sin(c.ph * 6 + i)) * 8; if (c.t < 0) { set(c, 'nap', 9 + w.rnd() * 16); told(w, 'fox kits tumble in their den'); } return; } set(c, 'nap', w.rnd() * 9);
}
function bat(w: any, c: any, dt: number) {   // it hangs, and now and then one takes a turn round the cave
  tick(w, c, dt); const i = 2 + (c.no ??= kin(w, 'bat').indexOf(c)) * 3, a = (i / 10 - 0.5) * 1.5, x = (CAVE.x + a * CAVE.rx * 0.9) * G, y = iceY(w) + (CAVE.dy - Math.sqrt(1 - (a * 0.9) ** 2) * CAVE.ry * 0.82) * G + 8; if (c.do === 'fly') { const q = c.ph * 1.9 + i, tx = (CAVE.x + Math.cos(q) * CAVE.rx * 0.6) * G, ty = iceY(w) + (CAVE.dy - 2 + Math.sin(q * 1.7) * 6) * G; if (c.t < 1.4) { c.vx = (x - c.x) * 3; c.vy = (y - c.y) * 3; } else { c.vx += ((tx - c.x) * 3 - c.vx) * Math.min(1, dt * 4); c.vy += ((ty - c.y) * 3 - c.vy) * Math.min(1, dt * 4); } c.x += c.vx * dt; c.y += c.vy * dt; c.dir = c.vx > 0 ? 1 : -1; c.pose = 'fly'; c.mode = 'roam'; if (c.t < 0) set(c, 'hang', 6 + w.rnd() * 14); return; }
  if (c.do !== 'hang') set(c, 'hang', w.rnd() * 25); c.x = x; c.y = y; c.vx = c.vy = 0; c.pose = 'hang'; c.mode = 'rest'; if (!dark(w)) { c.mode = 'sleep'; c.t = Math.max(c.t, 1 + (c.seed % 9)); return; } if (c.t < 0) { set(c, 'fly', 8 + w.rnd() * 9); told(w, 'a bat takes a turn round its cave'); }
}

// ---- the weather, and the night the sky burns: everybody answers in a way of its own
const COVER: Record<string, string> = { bear: 'sleep', cub: 'sleep', fox: 'sleep', wolf: 'sleep', husky: 'sleep', reindeer: 'rest', fawn: 'walk', muskox: 'wait', calf: 'walk', hare: 'sit', stoat: 'sit', lynx: 'sit', ptarmigan: 'burrow' }, GAZE: Record<string, string> = { bear: 'stand', cub: 'stand', fox: 'listen', wolf: 'howl', husky: 'howl', reindeer: 'wait', muskox: 'wait', hare: 'sit', stoat: 'sit', lynx: 'sit' };
const met = (think: (w: any, c: any, dt: number) => void) => home((w, c, dt) => {
  const N = nw(w), mine = (c.seed % 83) / 83, free = !['leap', 'strike', 'fly', 'eat'].includes(c.do);
  if (N.white > 0.25 + mine * 0.45 && COVER[c.sp] && free) { tick(w, c, dt); stand(w, c, dt, COVER[c.sp]!, 'hide'); if (['reindeer', 'fawn', 'muskox'].includes(c.sp)) c.dir = -1; c.snowed = true; if (w.dice() < dt * 0.6) snow(w, c.x, c.y - 8, 1); if (c.t < 0) c.do = ''; return; }
  if (c.snowed) { c.snowed = false; c.do = ''; c.t = 0; snow(w, c.x, c.y - 6, 9); told(w, 'they shake off the snow'); }
  if (N.gaze && (mine + w.t * 0.055) % 1 < 0.45 && GAZE[c.sp] && free) { tick(w, c, dt); stand(w, c, dt, GAZE[c.sp]!, 'curious'); told(w, 'everybody looks at the sky'); if (c.t < 0) c.do = ''; return; }
  if (EATS[c.sp] && free && c.mode !== 'flee' && c.do !== 'bark' && !c.owner) { let b: any = null, bd = 260; for (const f of crumbs(w)) { const q = Math.abs(f.x - c.x); if (q < (f.sink ? 260 : c.hunger > 0.3 ? 90 : 0) && q < bd && f.x > c.land[0] && f.x < c.land[1]) { bd = q; b = f; } }
    if (b && !alarmed(w, c)) { tick(w, c, dt); if (walkTo(w, c, b.x - 8 * Math.sign(b.x - c.x || 1), c.S.v * 1.5, dt, 'graze') || bd < 13) { const i = w.food.indexOf(b); if (i >= 0) w.food.splice(i, 1); fed(w, c, 0.12); stand(w, c, dt, EATS[c.sp]!, 'graze'); told(w, 'crumbs are found in the snow'); } return; } }
  think(w, c, dt);
});
const EATS: Record<string, string> = { fox: 'dig', husky: 'sit', hare: 'sit', ptarmigan: 'peck', reindeer: 'graze', cub: 'rest' };
export const BRAINS: Record<string, (w: any, c: any, dt: number) => void> = { n_bear: met(bear), n_cub: met(cub), n_fox: met(fox), n_lemming: lemming, n_stoat: met(stoat), n_lynx: met(lynx), n_hare: met(hare), n_ptarmigan: met(ptarmigan), n_deer: met(reindeer), n_ox: met(muskox), n_wolf: met(wolf), n_husky: met(husky), n_seal: home(seal), n_pup: pup, n_walrus: home(walrus), n_pod: home(pod), n_bowhead: home(bowhead), n_shark: home(greenshark), n_seabird: home(seabird), n_eider: home(eider), n_owl: home(owl), n_raven: home(raven), n_gull: home(gull), n_eagle: home(eagle), n_goose: goose, n_sleeper: sleeper, n_bunting: home(bunting), n_kit: kit, n_bat: bat, n_drift: home(stepDrift) };

// ---- how they are drawn: the pose they are in, and the frame that belongs to the way they went or to the clock
const SWIMS: Record<string, { rows: Rows[]; pal: any; px: number; beat: number }> = Object.fromEntries((['seal', 'walrus', 'narwhal', 'beluga', 'orca'] as const).map((k) => [k, { rows: KINDS[k]!.art, pal: KINDS[k]!.pal, px: k === 'orca' ? 4 : k === 'seal' ? 2 : 3, beat: k === 'seal' ? 2.4 : 1.4 }]));
SWIMS.narwhal!.pal = { ...SWIMS.narwhal!.pal, b: '#7484B4', t: '#4C5A8E', l: '#C3CFE8' }; SWIMS.orca!.pal = { ...SWIMS.orca!.pal, b: '#2C3570', l: '#E9F4FA', s: '#5C6AAE', e: '#5C6AAE' };
const HAULS: Record<string, string> = { seal: 'sealhaul', walrus: 'walrushaul' };
function put(c2: C2, r: Rows, pal: Record<string, string>, x: number, foot: number, dir: number, px: number, hide?: (x: number, y: number) => boolean, till = 1e9) {
  const n = r[0]!.length, x0 = snap(x - n * px / 2), y0 = Math.round(foot - r.length * px);
  for (let j = 0; j < r.length; j++) { const y = y0 + j * px; if (y >= till) return; const s = r[j]!; for (let i = 0; i < n;) { const col = pal[s[dir > 0 ? i : n - 1 - i]!]; let m = 1; if (!hide) while (i + m < n && pal[s[dir > 0 ? i + m : n - 1 - i - m]!] === col) m++; if (col && !(hide && hide(x0 + i * px, y))) { if (c2.fillStyle !== col) c2.fillStyle = col; c2.fillRect(x0 + i * px, y, m * px, px); } i += m; } }
}
export function behind(c2: C2, w: any, r: Rows, pal: Record<string, string>, x: number, foot: number, dir: number, px: number) { const z = lay(rows(w)).near.z; put(c2, r, pal, x, foot, dir, px, (a, b) => z[Math.floor(b / G) * WIDE + clamp(Math.floor(a / G), 0, WIDE - 1)]! >= 5); }   // whoever goes far back passes behind the houses, the tents and the trees
function leaned(c2: C2, r: Rows, pal: Record<string, string>, x: number, y: number, dir: number, px: number, slope: number) { const n = r[0]!.length, x0 = snap(x - n * px / 2), y0 = snap(y - r.length * px / 2); for (let i = 0; i < n; i++) { const by = Math.round((i - n / 2) * slope * dir) * px, a = dir > 0 ? i : n - 1 - i; for (let j = 0; j < r.length;) { const col = pal[r[j]![a]!]; let m = 1; while (j + m < r.length && pal[r[j + m]![a]!] === col) m++; if (col) { c2.fillStyle = col; c2.fillRect(x0 + i * px, y0 + j * px + by, px, m * px); } j += m; } } }
function frameOf(c: any, t: number): { r: Rows; pal: Record<string, string>; px: number } {
  const name = HAULS[c.sp] ?? c.sp, K = KIN[name] ?? KIN[c.S.art]!, pose = K.art[c.pose] ? c.pose : Object.keys(K.art)[0]!, F = K.art[pose]!, legs = (pose === 'walk' || pose === 'run') && K.step, k = legs ? Math.floor((c.way ?? c.x * c.dir) / (K.step! * (pose === 'run' ? 1.5 : 1)) * F.length) : Math.floor((c.ph + (c.seed % 7)) * (K.beat?.[pose] ?? 4)); void t; return { r: F[((k % F.length) + F.length) % F.length]!, pal: K.pal, px: K.px };
}
export function body(c2: C2, c: any, t: number, w: any) {
  const S = SWIMS[c.sp]; if (S && (c.pose === 'swim' || !c.pose)) { const F = S.rows, r = F[Math.floor(c.ph * S.beat * (c.mode === 'hunt' || c.mode === 'flee' ? 1.8 : 1) * F.length / 2) % F.length]!; leaned(c2, r, S.pal, c.x, c.y, c.dir, S.px, Math.abs(c.pitch || 0) > 0.05 ? c.pitch : 0); return; }
  if (c.sp === 'seal' && c.pose === 'bob') { const Y = iceY(w); put(c2, KIN.sealhaul!.art.look![0]!, KIN.sealhaul!.pal, c.x - c.dir * 18, Y + 14 + Math.sin(c.ph * 2) * 1.5, c.dir, 2, undefined, Y + 1); return; }
  const { r, pal, px } = frameOf(c, t);
  if (c.S.swimmer && c.S.space === 'water') { leaned(c2, r, pal, c.x, c.y, c.dir, px, Math.abs(c.pitch || 0) > 0.05 ? c.pitch : 0); return; }
  if (c.pose === 'dive' || ((c.pose === 'fly' || c.pose === 'glide' || c.pose === 'strike') && c.S.space === 'air')) { leaned(c2, r, pal, c.x, c.y, c.dir, px, c.pose === 'dive' ? clamp(c.vy / (Math.abs(c.vx) + 20), -0.7, 0.7) : clamp(c.vy / (Math.abs(c.vx) + 60), -0.3, 0.3)); if (c.fish) { c2.fillStyle = '#D8FFF0'; c2.fillRect(snap(c.x + c.dir * 12), snap(c.y), 4, 2); } return; }
  const foot = c.y + (c.S.swimmer ? 8 : 0); if (c.back > 14) behind(c2, w, r, pal, c.x, foot, c.dir, px); else put(c2, r, pal, c.x, foot, c.dir, px);
}
