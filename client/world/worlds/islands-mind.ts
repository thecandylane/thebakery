// How the drawn ones of the islands and of the forest move and think, whatever their kind: a walker with its habits, a jump, a flight from place to place, a hunter's strike.
// A kind says what it does all day (days), whom it fears and hunts, and may do something of its own first (own). Dice are the world's own, w.rnd; what only shows takes w.dice.
import { GAIT, bitten, clamp, eat, sees, slot } from '../core.ts';
import { saw } from '../realm.ts';

export interface Ground { span(id: string): [number, number]; yard?(id: string, x: number): [number, number]; y(w: any, id: string, x: number): number; hops(w: any, from: string, to: string): [number, number][]; next(id: string): string[] }   // where one can stand, and the ways of those that jump
export interface Do { k: string; t: number; x?: number; id?: string }
export type Own = (w: any, c: any, dt: number, h: Mind) => boolean;
export interface Habit { days: [string, number, number, number][]; own?: Own; run?: number; fowl?: boolean; hole?: (w: any, c: any) => number | null; follow?: string; gap?: number; sleeps?: string; jumps?: boolean; range?: number; art: Record<string, string[][]> }   // days: what, how often, seconds from and to; run: how much faster it runs; hole: where it hides; follow: whose heels it keeps to; gap: how far behind
export const rd = (w: any, a: number, b: number): number => a + w.rnd() * (b - a);
export const one = <T,>(w: any, l: T[]): T => l[Math.floor(w.rnd() * l.length)]!;
export const sound = (c: any, s: string, t = 1.4): void => { c.bubble = s; c.bt = t; };
const G3 = 3;
let kinT = -1, kinW: any = null; const kins = new Map<string, any[]>();
export const kin = (w: any, sp: string): any[] => { if (kinT !== w.t || kinW !== w) { kins.clear(); kinT = w.t; kinW = w; for (const o of w.list) { const l = kins.get(o.sp); if (l) l.push(o); else kins.set(o.sp, [o]); } } return kins.get(sp) ?? []; };   // all of one kind, looked up once a tick

export class Mind {
  g: Ground; art: Record<string, string[][]>;
  constructor(g: Ground, art: Record<string, string[][]>) { this.g = g; this.art = art; }
  half(c: any): number { return (this.art[c.pose ? `${c.sp}.${c.pose}` : c.sp] ?? this.art[c.sp] ?? [['.']])[0]!.length * (c.S.px ?? 2) / 2; }
  foot(c: any, y: number): void { c.fy = y; c.y = y - this.half(c); }   // it stands with its last row on y
  pose(c: any, p: string): void { c.pose = this.art[`${c.sp}.${p}`] ? p : ''; }
  clock(c: any, dt: number): void { c.ph += dt; c.t -= dt; c.cool -= dt; c.bt -= dt; c.eye = (c.eye ?? (c.seed % 9) / 30) - dt; c.hunger = Math.min(1, c.hunger + c.S.hungry * dt); if (c.bt <= 0) c.bubble = ''; }
  asleep(w: any, c: any): boolean { const k = c.S.wakes; if (!k || w.hour === undefined) return false; const h = (w.hour + (c.seed % 10) / 14) % 24; return k[0] < k[1] ? h < k[0] || h >= k[1] : h < k[0] && h >= k[1]; }
  near(w: any, c: any, r: number, test: (o: any) => boolean): any { let best = null, d = r; for (const o of w.list) { if (o === c || o.gone || o.dead) continue; const q = Math.hypot(o.x - c.x, o.y - c.y); if (q < d && test(o)) { d = q; best = o; } } return best; }
  // Whom it is afraid of now. A hunter at rest is let come nearer than one on the hunt.
  foe(w: any, c: any): any {
    const S = c.S, r = S.sense;
    let f = this.near(w, c, r, (o) => (o.S.eats.includes(c.sp) || S.shy?.includes(o.sp)) && Math.hypot(o.x - c.x, o.y - c.y) < r * (o.mode === 'hunt' ? 1 : o.still ? 0.15 : 0.45));
    if (!f) for (const s of w.scare) if (Math.hypot(s.x - c.x, s.y - c.y) < s.r) f = s;
    if (!f && S.mind <= 2 && sees(w)) { const p = w.ptr, x = p.x + w.cam, d = Math.hypot(x - c.x, p.y - c.y); if (p.v > 160 && d < 80) f = { x, y: p.y }; }
    return f;
  }
  // ---- on foot
  go(w: any, c: any, v: number, dt: number, to?: [number, number]): boolean {   // v in pixels a second, with its sign; false at the edge
    const [a, b] = to ?? this.g.span(c.on), m = 14; c.vx += (v - c.vx) * Math.min(1, dt * (c.S.turn ?? 4)); let x = c.x + c.vx * dt, ok = true;
    if (x < a + m) { x = Math.max(x, Math.min(c.x, a + m)); if (v < 0) { ok = false; c.vx = 0; } } if (x > b - m) { x = Math.min(x, Math.max(c.x, b - m)); if (v > 0) { ok = false; c.vx = 0; } }
    c.x = x; c.vy = 0; if (Math.abs(c.vx) > 2) c.dir = c.vx > 0 ? 1 : -1; return ok;
  }
  hop(c: any, to: [number, number][], on: string, high = 26): void { c.path = { p: to, i: 0, u: 0, on, high }; }   // from stone to stone
  hopping(w: any, c: any, dt: number): boolean {
    const q = c.path; if (!q) return false; const a = q.p[q.i], b = q.p[q.i + 1]; if (!b) { c.path = null; c.on = q.on; return false; }
    if (q.wait > 0) { q.wait -= dt; this.pose(c, 'still'); c.mode = 'rest'; c.vx = 0; c.dir = b[0] >= a[0] ? 1 : -1; this.foot(c, a[1]); return true; }
    const far = Math.hypot(b[0] - a[0], b[1] - a[1]), secs = 0.42 + far / 420, up = Math.max(q.high, (a[1] - b[1]) * 0.35 + q.high); q.u += dt / secs; const u = Math.min(1, q.u);
    c.vx = (b[0] - a[0]) / secs; c.vy = (b[1] - a[1]) / secs; if (Math.abs(b[0] - a[0]) > 3) c.dir = b[0] > a[0] ? 1 : -1; c.x = a[0] + (b[0] - a[0]) * u; c.mode = 'leap'; this.pose(c, 'run'); c.ph = u < 0.5 ? 0 : 0.13; this.foot(c, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * up);
    if (u >= 1) { q.i++; q.u = 0; q.wait = 0.12 + w.rnd() * 0.5; if (q.i >= q.p.length - 1) { c.path = null; c.on = q.on; c.vx = 0; } } return true;
  }
  cross(w: any, c: any, id: string): boolean { const p = this.g.hops(w, c.on, id); if (p.length < 2) return false; const [x] = p[0]!; if (Math.abs(c.x - x) > 7) { c.way = { x, id }; return true; } c.way = null; this.hop(c, p, id); saw(w, `${c.sp} jumps`); return true; }
  walker(w: any, c: any, dt: number, h: Habit): void {
    const S = c.S; this.clock(c, dt); c.on ??= S.lives ?? 'ground'; c.still = false;
    if (this.hopping(w, c, dt)) return;
    if (c.gone) { c.vx = 0; if (c.t <= 0 && !this.asleep(w, c)) { c.gone = false; c.do = null; } else return; }
    if (c.eye <= 0) { c.eye = 0.25 + w.rnd() * 0.12; let f = this.foe(w, c); if (f && f.mode !== 'hunt' && w.t < (c.used ?? 0)) f = null; if (f && !c.foe) { c.scared = w.t; c.pin = 0; } c.foe = f; }
    const y = (): void => this.foot(c, this.g.y(w, c.on, c.x)), walkPose = h.fowl ? 'walk' : '', run = h.run ?? 2.2;
    if (c.foe && c.foe.dead) c.foe = null;
    if (c.foe) {   // away: to its hole when it has one near, else along, over the edge if it can jump
      c.do = null; c.way = null; const hole = h.hole?.(w, c) ?? null, away = Math.sign(c.x - c.foe.x) || c.dir; let s = away;
      if (hole !== null && Math.abs(hole - c.x) < 420) { s = Math.sign(hole - c.x); if (Math.abs(hole - c.x) < 9) { c.gone = true; c.t = rd(w, 4, 9); c.mode = 'hide'; c.foe = null; return; } }
      if (!this.go(w, c, s * S.v * run, dt)) { const to = h.jumps ? this.g.next(c.on).find((id) => { const p = this.g.hops(w, c.on, id)[0]; return p && Math.abs(p[0] - c.x) < 60; }) : null; if (to) { this.hop(c, this.g.hops(w, c.on, to), to); c.foe = null; return; } c.dir = -s; c.pin = (c.pin ?? 0) + dt; if (c.pin > 2.5) { c.used = w.t + 12; if (c.foe.mode !== 'hunt') { c.foe = null; return y(); } } }
      c.mode = 'flee'; this.pose(c, Math.abs(c.vx) > 8 ? 'run' : 'still'); if (c.pose === '' && h.fowl) c.pose = 'walk'; y(); return;
    }
    if (h.own?.(w, c, dt, this)) { if (!c.path && !c.gone) y(); return; }
    if (this.asleep(w, c)) { c.vx = 0; c.mode = 'sleep'; this.pose(c, 'sleep'); c.still = true; y(); return; }
    if (c.way) { const dx = c.way.x - c.x; c.mode = 'roam'; this.pose(c, walkPose); if (Math.abs(dx) < 7) this.cross(w, c, c.way.id); else this.go(w, c, Math.sign(dx) * S.v, dt, [-1e4, 1e4]); if (!c.path) y(); return; }
    if (h.follow) {   // at the heels of its own
      const a = c.lead && !c.lead.dead ? c.lead : (c.lead = this.near(w, c, 1400, (o) => o.sp === h.follow));
      if (a && !a.gone) {
        if (a.on !== c.on && !a.path && !c.path) { const to = this.g.next(c.on).includes(a.on) ? a.on : null; if (to) { this.cross(w, c, to); if (c.way || c.path) return; } }
        const gap = (h.gap ?? 40) * (1 + (c.seed % 4) * 0.35), dx = a.x - a.dir * gap - c.x; if (a.on === c.on && Math.abs(dx) > 26 && this.go(w, c, clamp(dx * 1.4, -S.v * 1.9, S.v * 1.9), dt)) { c.mode = 'roam'; this.pose(c, Math.abs(c.vx) > S.v * 1.4 ? 'run' : walkPose); if (h.fowl) c.pose = 'walk'; y(); return; }
      }
    }
    const d: Do = c.do && c.do.t > 0 ? c.do : (c.do = this.plan(w, c, h)); d.t -= dt;
    if (d.k === 'walk') { const dx = d.x! - c.x; if (Math.abs(dx) < 8 || !this.go(w, c, Math.sign(dx) * S.v * (Math.abs(dx) < 40 ? 0.6 : 1), dt)) d.t = 0; c.mode = 'roam'; this.pose(c, walkPose); }
    else { c.vx = 0; c.mode = d.k === 'eat' ? 'graze' : d.k === 'sleep' ? 'sleep' : 'rest'; c.still = d.k !== 'eat'; this.pose(c, d.k); if (!c.pose) c.pose = h.fowl ? 'sit' : 'still'; if (d.k === 'eat') { c.hunger = Math.max(0, c.hunger - dt * 0.05); if (w.rnd() < dt * 0.1) d.t = 0; } }
    y();
  }
  plan(w: any, c: any, h: Habit): Do {
    const all = h.days.map(([k, n]) => (k === 'eat' ? n * (0.4 + c.hunger * 2) : n)); let r = w.rnd() * all.reduce((a, b) => a + b, 0), i = 0; while (i < all.length - 1 && (r -= all[i]!) > 0) i++;
    const [k, , a, b] = h.days[i]!, [p, q] = c.S.yard && this.g.yard ? this.g.yard(c.on, c.home) : this.g.span(c.on), t = rd(w, a, b);
    if (k === 'cross') { const to = this.g.next(c.on); if (to.length) { this.cross(w, c, one(w, to)); return { k: 'still', t: 0.1 }; } }
    if (k === 'walk' || k === 'cross') {   // of three places the one with the most room round it
      const m = h.range ?? 260, all2 = kin(w, c.sp).filter((o) => o !== c && o.on === c.on); let best = c.x, room = -1;
      for (let j = 0; j < 3; j++) { const x = clamp((h.range ? c.home : c.x) + rd(w, -m, m), p + 16, q - 16), free = Math.min(200, ...all2.map((o) => Math.abs((o.do?.x ?? o.x) - x))) + w.rnd() * 20; if (free > room) { room = free; best = x; } }
      return { k: 'walk', t: t + 6, x: best };
    }
    if (k === 'still' && w.rnd() < 0.3) c.dir = -c.dir;
    return { k, t };
  }
  // ---- in the air: towards a place, faster far off, with a soft landing. true when it is there
  fly(c: any, x: number, y: number, v: number, dt: number, land = false): boolean {
    const dx = x - c.x, dy = y - c.y, l = Math.hypot(dx, dy) || 1, s = land ? Math.min(v, 26 + l * 1.5) : v, k = Math.min(1, dt * (c.S.turn ?? 3) * (land && l < 90 ? 2.4 : 1));
    c.vx += (dx / l * s - c.vx) * k; c.vy += (dy / l * s - c.vy) * k; c.x += c.vx * dt; c.y += c.vy * dt; if (Math.abs(c.vx) > 4) c.dir = c.vx > 0 ? 1 : -1;
    return l < (land ? 7 : 30);
  }
  wings(c: any): void { this.pose(c, c.vy > 26 || (c.ph % 5.2 > 3.7 && Math.abs(c.vy) < 30) ? 'glide' : ''); }   // it beats going up, and sails on the way down and now and then
  // One of a shoal: the common groups lead it (core.ts), it keeps its place, looks round a few times a second, snaps at what it eats, and darts from what eats it.
  shoal(w: any, c: any, dt: number, top: number, low: number): void {
    const S = c.S, g = c.g; this.clock(c, dt); if (c.eye <= 0) { c.eye = 0.16 + w.rnd() * 0.08; c.foe = this.foe(w, c); if (!c.foe && c.hunger > 0.3 && c.cool <= 0 && g?.form === 'stream') { c.prey = null; let d = S.sense; for (const k of S.eats) for (const o of kin(w, k)) { const q = Math.hypot(o.x - c.x, o.y - c.y); if (q < d && !o.gone && !o.dead) { d = q; c.prey = o; } } if (!c.prey) for (const f of w.food) if (S.eats.includes(f.k)) { const q = Math.hypot(f.x - c.x, f.y - c.y); if (q < d) { d = q; c.prey = f; } } } }
    let gx = 0, gy = 0, v = S.v, turn = S.turn; const o = c.prey, f = c.foe;
    if (f && !f.dead) { gx = c.x - f.x; gy = (c.y - f.y) * 0.7; v *= 1.9; turn *= 2.5; c.mode = 'flee'; c.prey = null; }
    else if (o && (o.S ? !o.dead && !o.gone : w.food.includes(o))) { gx = o.x - c.x; gy = o.y - c.y; v *= o.S ? 1.6 : 1; c.mode = o.S ? 'hunt' : 'graze'; c.chase += dt; if (Math.hypot(gx, gy) < S.r * 0.6 + 6) { eat(w, c, o); c.prey = null; c.cool = rd(w, 0.5, 2); } else if (c.chase > 7) { c.chase = 0; c.prey = null; c.cool = 5; } }
    else if (g) { const q = slot(g.form, c.slot, Math.max(1, g.n), g.ang), free = S.loose || S.wild && g.form === 'stream', wide = g.form === 'arrow' ? 1 : free && g.form === 'stream' ? 2.2 : g.wide * 1.25, lx = free ? Math.sin(c.ph * 0.23 + c.seed) * 70 : Math.sin(c.ph * 1.3) * 6, ly = free ? Math.cos(c.ph * 0.31 + c.seed * 1.7) * 34 : Math.cos(c.ph * 1.7) * 4; gx = g.x + q[0]! * wide + lx - c.x; gy = g.y + q[1]! * wide + ly - c.y; const d = Math.hypot(gx, gy); v *= clamp(d / (free ? 70 : 40), 0.12, free ? 1.2 : 2.4) * (S.gait && g.form !== 'ball' ? GAIT[S.gait as keyof typeof GAIT](c) : 1); c.mode = g.form === 'stream' ? 'roam' : g.form; }
    const l = Math.hypot(gx, gy) || 1, k = Math.min(1, dt * turn); c.vx += (gx / l * v - c.vx) * k; c.vy += (gy / l * v - c.vy) * k; c.x = clamp(c.x + c.vx * dt, 20, 4780); c.y = c.y + c.vy * dt; if (c.y < top) { c.y = top; c.vy = Math.max(0, c.vy); } if (c.y > low) { c.y = low; c.vy = Math.min(0, c.vy); }
    if (Math.abs(c.vx) > 3) c.dir = c.vx > 0 ? 1 : -1; const up = clamp(c.vy / (Math.abs(c.vx) + 12), -0.35, 0.35); c.pitch = (c.pitch ?? 0) + (up - (c.pitch ?? 0)) * Math.min(1, dt * 3);
  }
  strike(w: any, c: any, prey: any, reach: number, luck: number, name: string): 'got' | 'missed' | null {   // when the two meet the dice say who wins, once for each strike
    if (prey.dead || prey.gone) return 'missed'; if (Math.hypot(prey.x - c.x, prey.y - c.y) > reach) return null;
    if (w.rnd() < luck) { saw(w, `${name} catches`); eat(w, c, prey); return 'got'; } saw(w, `${name} misses`); return 'missed';
  }
}
// Two of a kind that measure themselves: they step back, run at each other, push, three times over; then one goes away. wide: how much room they take; poses: stepping back, at the blow, pushing. true while it lasts.
export interface Bout { name: string; wide: number; near: number; often: number; rest: [number, number]; poses: [string, string, string] }
export function bout(w: any, c: any, dt: number, m: Mind, o: Bout): boolean {
  if (!c.butt && c.cool <= 0 && !c.way && w.rnd() < dt * o.often) { const q = m.near(w, c, o.near, (q) => q.sp === c.sp && q.on === c.on && !q.butt && !q.way && !q.path && q.mode !== 'sleep'); if (q) { const mid = (c.x + q.x) / 2, s = Math.sign(c.x - q.x) || 1; c.butt = { o: q, mid, s, u: 0 }; q.butt = { o: c, mid, s: -s, u: 0 }; saw(w, o.name); } }
  const b = c.butt; if (!b) return false; if (b.o.dead || b.o.on !== c.on || !b.o.butt) { c.butt = null; c.cool = 20; return false; }
  b.u += dt; const at = b.u % 1.9, off = o.wide * (at < 1 ? 26 + 34 * at : at < 1.32 ? 60 - (at - 1) / 0.32 * 37 : 23 + Math.sin((at - 1.32) / 0.58 * Math.PI) * 7), [p, q] = m.g.span(c.on), x = clamp(b.mid + b.s * off, p + 14, q - 14); c.vx = (x - c.x) / Math.max(dt, 0.001); c.x = x; c.dir = -b.s; c.mode = at >= 1 && at < 1.32 ? 'duel' : 'rest'; m.pose(c, o.poses[at >= 1 && at < 1.32 ? 1 : at < 1 ? 0 : 2]!);
  if (b.u > 1.9 * 3) { c.butt = null; c.cool = rd(w, ...o.rest); c.do = null; if (b.s > 0) sound(c, '♥'); else { c.foe = null; c.do = { k: 'walk', t: 5, x: c.x + (c.x < b.mid ? -80 : 80) }; } } return true;
}
// A small one that flutters is frightened off by what comes near it: up and away for a second. true while it lasts.
export function startle(w: any, c: any, dt: number, m: Mind, by: (o: any) => boolean, r = 44): boolean {
  c.ear = (c.ear ?? (c.seed % 9) / 20) - dt; if (c.ear <= 0 && !(c.dart > 0)) { c.ear = 0.4; const o = m.near(w, c, r, by); if (o) { c.dart = 1.1; c.ear = 4; c.off2 = Math.sign(c.x - o.x) || 1; c.sitting = false; } }
  if (!(c.dart > 0)) return false; c.dart -= dt; m.fly(c, c.x + c.off2 * 80, c.y - 40 + Math.sin(c.ph * 9) * 50, c.S.v * 2.2, dt); c.mode = 'flee'; return true;
}
// The shell round each of my brains: what the engine wants to know when it draws. A plain picture is asked for by name, else the engine would choose one by the mode; who is away has c.gone.
// Nobody jumps across the screen: where a brain sets one somewhere else at once (a landing, two that square up), it is shown on its way there. c.at0: where the brain has it; c.slip: how far the shown one still is from that.
export const shell = (b: (w: any, c: any, dt: number) => void, art: Record<string, string[][]>) => (w: any, c: any, dt: number): void => {
  const was = c.at0, sx = c.x, sy = c.y, away = c.gone; if (was && was.sx === c.x && was.sy === c.y) { c.x = was.x; c.y = was.y; }
  if (c.pose === 'plain') c.pose = ''; else if (c.pose?.at(-2) === '.') c.pose = c.pose.slice(0, -2); b(w, c, dt); if (!c.pose) c.pose = 'plain'; else if (art[`${c.sp}.${c.pose}.n`]) { const u = w.t + c.seed * 0.37, slow = c.pose === 'sleep' ? 4.6 : 3.2; c.pose += u % slow < slow * 0.4 ? '.n' : u % 4.3 > 4.14 ? '.b' : ''; } c.moves = true; c.z = w.calm ? 0 : c.S.home;
  const x = c.x, y = c.y; if (!was || away || c.gone || c.dead) c.slip = null; else { const q = c.slip, jx = was.x - x, jy = was.y - y, l = Math.hypot(jx, jy); if (l > 6 + 420 * dt && l < 420 && !c.ride) c.slip = [sx - x, sy - y]; else if (q) { const d = Math.hypot(q[0], q[1]), k = Math.max(0, 1 - Math.max(150, d * 3) * dt / (d || 1)); c.slip = k > 0 ? [q[0] * k, q[1] * k] : null; } }
  if (c.slip) { c.x += c.slip[0]; c.y += c.slip[1]; } c.at0 = { x, y, sx: c.x, sy: c.y };
};
export { bitten, saw, G3 };
