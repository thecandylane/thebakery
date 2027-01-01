// What every world but the sea has on top of it: levels to stand on and links between them, air beside water, hours, places to sit, people, rides and big moments.
// land(realm) gives core.ts (use) what the sea gives it by itself. It comes with the world that is chosen and is never in the first load.
// A walker's y is 8 px above the line it stands on, as in the sea; what is drawn stands with its last row on that line (lift).
import { G, PAL, SEA, SPECIES, SPR, STAY, WW, clamp, depthAt, kill, rng, school, sees, spawn, spr } from './core.ts';
import { people, stepFolk, drawFolk, folkOver } from './folk.ts';
import { drawRide, rides, stepRide } from './rides.ts';
import { saw, type Food, type Level, type Link, type Moment, type Realm } from './realm.ts';

type C = CanvasRenderingContext2D;
export const GUESTS = 9, KIDS = 300;   // kinds that visit at once in the whole world, three screens long; seconds a young one needs to grow up
const PLAIN = { body: 'sprite', space: 'floor', px: 2, home: 0, mind: 1, v: 24, turn: 4, sense: 140, r: 14, eats: [], bite: 0.3, hungry: 0.01, breed: 0, cap: 6, min: 0 };
const AIR = { space: 'air' }, WET = { space: 'water' };

// ---- hours
export const within = (h: number, [a, b]: number[]): boolean => (a! <= b! ? h >= a! && h < b! : h >= a! || h < b!);
const leaves = (S: any): boolean => S.away || S.space === 'air' && !S.rests;   // who has no place to sit is not there while it sleeps: nobody sleeps in the air
export const asleep = (w: any, S: any): boolean => (S.wakes && !within(w.hour ?? 12, S.wakes)) || !!w.moment?.m.quiet?.includes(S.key);

// ---- levels. They are read once a tick; the ground may have holes (its y is below the screen there), so it counts as several stretches.
interface Land { t: number; W: number; H: number; cam: number; all: Level[]; by: Map<string, Level>; holes: Map<string, [number, number][]> }
const DEEP = 20, STEP = 12;
const solid = (w: any, l: Level, x: number) => l.y(w, x) < w.H + DEEP;
export function lay(w: any): Land {
  const was: Land | undefined = w.land, r: Realm = w.realm; if (was && was.t === w.t && was.H === w.H && was.W === w.W) return was;
  const all = [...r.levels(w)], same = was?.H === w.H && was?.W === w.W;
  if (w.climbers) for (const q of w.rects) if (q.w > 150 && q.y > 60) { const y = q.y + (w.dip || 0); all.push({ id: `win ${q.id}`, kind: 'window', a: q.x + w.cam + 12, b: q.x + q.w + w.cam - 12, y: () => y }); }
  const now: Land = { t: w.t, W: w.W, H: w.H, cam: w.cam, all, by: new Map(all.map((l) => [l.id, l])), holes: same ? was!.holes : new Map() };
  w.land = now;
  if (same) for (const l of all) { const o = was!.by.get(l.id); if (o && o.a !== l.a) { const by = l.a - o.a; for (const c of w.list) if (c.on === l.id && !c.via) { c.x += by; c.tx += by; } } }   // it moved: who stands on it goes along
  return now;
}
export const levelOf = (w: any, id: string): Level | undefined => lay(w).by.get(id);
const stretches = (w: any, l: Level): [number, number][] => { // where one can walk on it without falling
  const L = lay(w); if (l !== L.all[0]) return [[l.a, l.b]];
  let out = L.holes.get(l.id); if (out) return out;
  out = []; let from = -1;
  for (let x = l.a; x <= l.b; x += STEP) { const ok = solid(w, l, x); if (ok && from < 0) from = x; if (from >= 0 && (!ok || x + STEP > l.b)) { out.push([from, ok ? l.b : x - STEP]); from = -1; } }
  L.holes.set(l.id, out); return out;
};
const NONE: [number, number] = [0, 0];
export function stretch(w: any, l: Level, x: number): [number, number] { let best = NONE, bd = Infinity; for (const s of stretches(w, l)) { const d = x < s[0] ? s[0] - x : x > s[1] ? x - s[1] : 0; if (d < bd) { bd = d; best = s; } } return best; }
const cell = (w: any, l: Level, x: number) => (l === lay(w).all[0] ? `${l.id} ${stretch(w, l, x)[0]}` : l.id);
const pick = <T>(w: any, a: T[]): T => a[Math.floor(w.rnd() * a.length)]!;
const shown = (w: any, x: number, by = 20) => x > w.cam - by && x < w.cam + w.W + by;
const fits = (S: any, l: Level, i: number) => (S.on ? S.on.includes(l.kind) : i === 0);   // may that kind walk on it

// The way from where c is to x on the level `on`: the links it takes, one after the other. null when there is none.
export function route(w: any, c: any, on: string, x: number): Link[] | null {
  const L = lay(w), a = L.by.get(c.on), b = L.by.get(on); if (!a || !b) return null;
  const start = cell(w, a, c.x), end = cell(w, b, x), hard = c.dress?.chair; if (start === end) return [];
  const best = new Map<string, { cost: number; x: number; from?: string; by?: Link }>([[start, { cost: 0, x: c.x }]]), done = new Set<string>(), ls = linksOf(w);
  for (;;) {
    let k = '', n: any; for (const [i, v] of best) if (!done.has(i) && (!n || v.cost < n.cost)) { n = v; k = i; }
    if (!n) return null;
    if (k === end) { const way: Link[] = []; for (let i = k; best.get(i)!.by; i = best.get(i)!.from!) way.unshift(best.get(i)!.by!); return way; }
    done.add(k);
    for (const l of ls) for (const q of [l, back(l)]) {
      if (hard && l.how !== 'lift' && l.how !== 'door') continue;
      const p = L.by.get(q.from), o = L.by.get(q.to); if (!p || !o || !k.startsWith(q.from) || cell(w, p, q.x) !== k) continue;
      const x2 = q.x2 ?? q.x, to = cell(w, o, x2), cost = n.cost + Math.abs(q.x - n.x) + 60 + Math.abs(p.y(w, q.x) - o.y(w, x2)); if (cost < (best.get(to)?.cost ?? Infinity)) best.set(to, { cost, x: x2, from: k, by: q });
    }
  }
}
const turnedRound = new WeakMap<Link, Link>();
const back = (l: Link): Link => { let b = turnedRound.get(l); if (!b) turnedRound.set(l, b = { x: l.x2 ?? l.x, x2: l.x, from: l.to, to: l.from, how: l.how }); return b; };
function linksOf(w: any): Link[] { return w.realm.links ?? []; }

export const feet = (w: any, l: Level, x: number, row = 0) => l.y(w, x) - 8 + row;
export function stand(w: any, c: any, l: Level, x: number) { // puts it on a level, at the nearest place that holds
  const [a, b] = stretch(w, l, x); c.on = l.id; c.row = l.deep ? (c.seed % 97) / 97 * l.deep : 0; c.x = c.tx = clamp(x, a + 8, Math.max(a + 8, b - 8)); c.y = feet(w, l, c.x, c.row); c.via = null; c.path = null;
}
export function send(w: any, c: any, on: string, x: number): boolean { // it sets out for x on that level
  const way = route(w, c, on, x), l = levelOf(w, on); if (!way || !l) return false;
  const [a, b] = stretch(w, l, x); c.goal = clamp(x, a + 6, Math.max(a + 6, b - 6)); c.path = way; c.tx = way[0]?.x ?? c.goal; c.t = 60; return true;
}
const HOW: Record<Link['how'], (d: number, v: number) => number> = { stairs: (d, v) => d / (v * 0.75), ladder: (d, v) => d / (v * 0.5), lift: (d) => 1.4 + d / 60, jump: (d) => 0.45 + d / 330, door: () => 1.1 };   // seconds a link takes
export function enter(w: any, c: any, l: Link) { // onto the stairs
  const L = lay(w), a = L.by.get(l.from), b = L.by.get(l.to), x2 = l.x2 ?? l.x; if (!a || !b) { c.path = null; return; }
  const row = b.deep ? (c.seed % 97) / 97 * b.deep : 0; c.via = { l, u: 0, x: c.x, y: c.y, row, secs: Math.max(0.3, HOW[l.how](Math.hypot(x2 - c.x, b.y(w, x2) - c.y), Math.max(14, c.pace ?? c.S.v))) };
}
export function along(w: any, c: any, dt: number): boolean { // one step on the stairs; true when it is over
  const v = c.via, l: Link = v.l, b = levelOf(w, l.to), x2 = l.x2 ?? l.x; if (!b) { c.via = null; c.path = null; drop(w, c); return true; }
  v.u = Math.min(1, v.u + dt / v.secs); const u = l.how === 'lift' ? clamp((v.u * v.secs - 0.7) / Math.max(0.1, v.secs - 1.4), 0, 1) : v.u, to = feet(w, b, x2, v.row);
  if (l.how === 'door') { c.gone = v.u > 0.25 && v.u < 0.75; if (v.u >= 0.5) { c.x = x2; c.y = to; } }
  else { c.x = v.x + (x2 - v.x) * u; c.y = v.y + (to - v.y) * u - (l.how === 'jump' ? Math.sin(Math.PI * u) * (18 + Math.abs(to - v.y) * 0.2) : 0); }
  if (Math.abs(x2 - v.x) > 4) c.dir = x2 > v.x ? 1 : -1;
  c.vx = c.vy = 0; c.moves = u > 0 && u < 1; if (v.u < 1) return false;
  c.on = l.to; c.row = v.row; c.via = null; c.gone = false; c.path?.shift(); c.tx = c.path?.[0]?.x ?? c.goal ?? c.x; c.wait = 0.5; return true;
}
export const wayOf = (l: Link) => (l.how === 'jump' ? 'jump' : l.how === 'stairs' ? 'walk' : l.how === 'lift' ? 'rest' : 'climb');
function drop(w: any, c: any) { // what it stood on is gone (a window was closed): it comes down on the next level under it
  let best: Level | null = null, by = Infinity; lay(w).all.forEach((l, i) => { if (l.kind === 'window' || !(fits(c.S, l, i) || i === 0) || c.x < l.a || c.x > l.b) return; const y = l.y(w, c.x); if (y > c.y && y < by && y < w.H + DEEP) { by = y; best = l; } });
  if (!best) { stand(w, c, lay(w).all[0]!, c.x); return; }
  c.on = (best as Level).id; c.path = null; enter(w, c, { x: c.x, from: c.on, to: c.on, how: 'jump' });
}
// A step over the ground or a roof. It turns at the edge, and where a link begins that it wants to take, it takes it.
export function tread(w: any, c: any, dt: number) {
  const l = levelOf(w, c.on); if (!l) { if (c.on) drop(w, c); else stand(w, c, home(w, c.S, c.x, c.seed)!, c.x); return; }
  const [a, b] = stretch(w, l, c.x), nx = c.x + c.vx * dt, next: Link | undefined = c.path?.[0];
  c.moves = Math.abs(c.vx) > 3;
  if (nx < a + 4 || nx > b - 4) { c.x = clamp(nx, a + 4, Math.max(a + 4, b - 4)); if (c.mode !== 'flee') { c.vx *= -0.4; if (!c.path?.length) c.tx = clamp(c.x + (nx < a + 4 ? 90 : -90), a + 8, Math.max(a + 8, b - 8)); } else { c.vx = 0; c.moves = false; } } else c.x = nx;
  c.vy = 0; c.y += (feet(w, l, c.x, c.row || 0) - c.y) * Math.min(1, dt * 14);
  if (next && Math.abs(next.x - c.x) < 7) enter(w, c, next);
}
export function home(w: any, S: any, x: number, seed: number): Level | null { // a level for one of that kind near x
  const ls = lay(w).all.filter((l, i) => l.kind !== 'window' && fits(S, l, i)); if (!ls.length) return lay(w).all[0] ?? null;
  const far = (l: Level) => { const [a, b] = stretch(w, l, x); return x < a ? a - x : x > b ? x - b : 0; }, near = Math.min(...ls.map(far)), can = ls.filter((l) => far(l) <= near + 30);
  return can[seed % can.length]!;
}

// ---- air and water. band says how high and how low; null is a wall, and what comes to it turns.
const spaceOf = (S: any) => (S?.space === 'water' || S?.space === 'top' ? 'water' : 'air');
export const band = (w: any, S: any, x: number): [number, number] | null => w.realm.band(w, spaceOf(S), x);
export const wetAt = (w: any, x: number, y: number): boolean => { const b = w.realm.band(w, 'water', x); return !!b && y > b[0] && y < b[1] + 40; };
export function reach(w: any, S: any, from: number, to: number, c?: any): number { // how far it gets on its way to x before a wall, or the edge of its level
  if (S.space === 'floor') { const l = levelOf(w, c?.on) ?? home(w, S, from, c?.seed ?? 0); if (!l) return to; if (c && !c.on) c.on = l.id; const [a, b] = stretch(w, l, from); return clamp(to, a + 10, Math.max(a + 10, b - 10)); }
  if (S.at && c) { const s = part(S, c.home ?? from); to = clamp(to, s[0], s[1]); }
  const d = Math.sign(to - from) * 40; if (!d || !band(w, S, from)) return to;
  for (let x = from; (to - x) * d > 0; x += d) if (!band(w, S, x)) return x - 2 * d;
  return to;
}
const part = (S: any, x: number): number[] => S.at.reduce((a: number[], s: number[]) => (away(s, x) < away(a, x) ? s : a)), away = (s: number[], x: number) => (x < s[0]! ? s[0]! - x : x > s[1]! ? x - s[1]! : 0);
function float(w: any, c: any, dt: number, mode: string) { // a step through air or water
  const S = c.S, hh = S.hh ?? 8, nx = clamp(c.x + c.vx * dt, 10, WW - 10), b = band(w, S, nx);
  if (S.space === 'top') { if (!b) { c.vx = -c.vx; c.tx = c.x + Math.sign(c.vx) * 120; } else c.x = nx; c.vy = 0; const s = band(w, S, c.x); if (s) c.y = s[0]; return; }
  if (!b) { if (band(w, S, c.x)) { c.vx = -c.vx * 0.6; c.tx = clamp(c.x + Math.sign(c.vx) * 160, 20, WW - 20); } else c.x += Math.sign((S.at ? (part(S, c.x)[0]! + part(S, c.x)[1]!) / 2 : c.home) - c.x) * S.v * dt; return; }   // it turns; who was put into a wall by a new size of the screen comes out of it
  let lo = b[0] + hh, hi = Math.max(lo, b[1] - hh), ny = c.y + c.vy * dt;
  if (S.space === 'air' && (mode === 'hunt' || mode === 'graze' || c.sit || mode === 'dive')) { const g = lay(w).all[0]!, wet = w.realm.band(w, 'water', nx); hi = Math.max(hi, wet ? wet[0] + 34 : g.y(w, nx) - 8); lo = b[0]; }   // it comes down for its meal, onto the ground or a little into the water
  const by = Math.max(70, Math.abs(c.vx) * 1.4) * dt, want = clamp(ny, lo, hi);
  if (Math.abs(want - c.y) > by * 3 && (c.y < lo - 2 || c.y > hi + 2) && c.set) { c.y += Math.sign(want - c.y) * by; return; }   // a wall of ice or rock ahead: it waits at it while it goes under or over
  c.x = nx; c.y = want; c.set = true;
}

// ---- where one of a kind comes to be
export function place(w: any, sp: string, x: number, seed: number): any {
  const S = SPECIES[sp];
  if (S.at) { // its own part of the world: near x, and out of sight if it may be
    if (S.at.some((s: number[]) => away(s, x) === 0) === false) { const s = part(S, x), y = clamp(x, s[0]!, s[1]!); x = w.t > 1 && shown(w, y) ? S.at.map((q: number[]) => q[0]! + (seed % 89) / 89 * (q[1]! - q[0]!)).find((q: number) => !shown(w, q)) ?? y : y; }
  }
  if (S.body === 'folk' || S.body === 'ride') return spawn(w, sp, x, 0, seed);   // their brains find their place
  let c: any;
  if (S.space === 'floor') { const l = home(w, S, x, seed)!; c = spawn(w, sp, x, 0, seed); stand(w, c, l, x); c.homeOn = c.on; c.home = c.x; }
  else { for (let k = 0; k < 60 && !band(w, S, x); k++) x = clamp(x + (k % 2 ? 1 : -1) * (k + 1) * 60, 40, WW - 40); const b = band(w, S, x); c = spawn(w, sp, x, S.space === 'top' && b ? b[0] : depthAt(w, x, S.zone, S), seed); }
  if (seed % 6 === 0 && SPR[`${c.art}:young`]) c.young = 0.2 + (seed % 7) / 10;
  return c;
}
const variants = new Map<string, any>();
const other = (S: any, space: string) => { const k = `${S.key} ${space}`; let v = variants.get(k); if (!v || v.of !== S.of) variants.set(k, v = { ...S, space }); return v; };

// ---- what comes before roaming, and before fear when it is first
function meet(w: any, c: any, dt: number, fd: number): any {
  const S = c.S; c.moves = true;
  if (c.via) return { gx: 0, gy: 0, k: 0, mode: wayOf(c.via.l), first: true };
  if (c.space && c.space !== S.space) { c.S = other(SPECIES[c.sp], c.space); if (c.space === 'floor') { const l = home(w, { ...S, on: S.on }, c.x, c.seed); if (l) { stand(w, c, l, c.x); } } else { c.on = null; c.path = null; } return null; }
  const own = w.realm.meets?.[c.sp]?.(w, c, dt, fd); if (own) return own;
  if (c.owner) return heel(w, c);
  if (fd < Infinity) { if (c.sit) up(w, c); return null; }
  if (asleep(w, S)) return rest(w, c);
  if (S.breath && w.realm.air && c.lung > S.breath) { const x = w.realm.air(w, c.x); if (x === null) c.lung = 0; else if (Math.abs(x - c.x) > 14) { const b = band(w, S, c.x); return { gx: x - c.x, gy: b ? clamp((b[0] * 3 + b[1]) / 4 - c.y, -40, 40) : 0, k: 1.3, mode: 'breathe' }; } }
  return c.sit ? sit(w, c, dt) : null;
}
function rest(w: any, c: any): any { // out of its hours: it goes home and sleeps there, or away
  const S = c.S; c.lung = 0;
  if (S.rests && !c.sit) for (const wide of [30, 400, 1600]) if (perchNear(w, c, c.home, wide)) break;   // the nearest place there is
  if (leaves(S) || S.brain || S.space === 'air' && !c.sit) { if (!shown(w, c.x, 60)) { kill(w, c); return null; } const left = c.x < w.cam + w.W / 2; return { gx: left ? -100 : 100, gy: S.space === 'air' ? -30 : 0, k: 1, mode: 'roam' }; }
  if (S.space === 'floor') {
    const hx = c.g?.home ?? c.home; if (c.homeOn && c.on !== c.homeOn && !c.path?.length && S.climbs) send(w, c, c.homeOn, hx);
    const d = (c.path?.length ? c.path[0].x : c.on === c.homeOn ? hx + (c.g ? (c.slot - c.g.n / 2) * S.r * 1.5 : 0) : c.x) - c.x; return Math.abs(d) > 8 && !(c.stuck > 60) ? { gx: d, gy: 0, k: 0.8, mode: 'roam' } : { gx: 0, gy: 0, k: 0, mode: 'sleep' };
  }
  if (c.sit) { const m = sit(w, c, 0); if (c.sit?.until) c.sit.until = w.t + 9; return m?.mode === 'perch' ? { ...m, mode: 'sleep' } : m; }
  const b = band(w, S, c.x), low = b ? b[1] - 26 - c.seed % 30 : c.y; return { gx: 0, gy: Math.abs(low - c.y) > 6 ? low - c.y : 0, k: 0.5, mode: 'sleep' };
}
export function perchNear(w: any, c: any, x: number, wide = 500): boolean { // a place to sit down, on a level of the kinds it likes, or on a window
  const ls = lay(w).all.filter((l) => (c.S.rests.includes(l.kind) || c.S.perch && l.kind === 'window' && !(w.guard && l.id === `win ${w.guard.id}`)) && l.b > x - wide && l.a < x + wide); if (!ls.length) return false;
  const l = pick(w, ls), [a, b] = stretch(w, l, x), at = clamp(x + (w.rnd() - 0.5) * 2 * wide, a + 6, Math.max(a + 6, b - 6)); if (!solid(w, l, at)) return false;
  c.sit = { on: l.id, x: at, until: 0, secs: 8 + w.rnd() * 22 }; c.perch = null; return true;
}
function sit(w: any, c: any, dt: number): any {
  const s = c.sit, l = levelOf(w, s.on); if (!l || w.t > (s.late ??= w.t + 25) && !s.until) { c.sit = c.on = null; return null; }
  if (s.until && w.t > s.until) { up(w, c, false); return null; }
  const y = feet(w, l, s.x), dx = s.x - c.x, dy = y - c.y, d = Math.hypot(dx, dy);
  if (d > 7 && !s.until) return { gx: dx, gy: Math.abs(dx) > 50 ? dy - 24 : dy, k: clamp(d / 60, 0.35, 1.3), turn: 2.2, mode: 'roam' };
  if (!s.until) { s.until = w.t + s.secs; s.look = c.id % 6; }
  c.on = s.on; c.x += clamp(dx, -14 * dt, 14 * dt); c.y = feet(w, l, c.x); c.moves = false; c.vx = c.vy = 0;
  if (dt && (s.look -= dt) < 0) { // it looks about, takes a few steps, and flies up when something walks close by
    s.look = 0.4 + w.rnd() * 0.8; if (w.rnd() < 0.25) c.dir = -c.dir; else if (w.rnd() < 0.3) { const [a, b] = stretch(w, l, c.x); s.x = clamp(c.x + (w.rnd() - 0.5) * 40, a + 4, Math.max(a + 4, b - 4)); }
    for (const o of w.list) if (o.on && o !== c && !o.sit && o.S.r > c.S.r && !o.gone && Math.abs(o.x - c.x) < 26 + o.S.r && Math.abs(o.y - c.y) < 40 && Math.abs(o.vx) > 6) { if (c.g) w.scare.push({ x: o.x, y: o.y, r: 70, until: w.t + 0.3 }); up(w, c); return null; }
  }
  if (Math.abs(dx) > 2) { c.moves = true; c.dir = dx > 0 ? 1 : -1; }
  return { gx: 0, gy: 0, k: 0, mode: 'perch' };
}
function up(w: any, c: any, all = true) { c.sit = c.on = null; c.vy = -40; c.t = 0; c.rests = w.t + 8 + w.rnd() * 14; if (all && c.g) c.g.sit = 0; }
function heel(w: any, c: any): any { // a pet keeps by its person
  const o = c.owner; if (o.dead) { c.owner = null; return null; }
  c.gone = o.gone && Math.abs(o.x - c.x) < 60; if (o.via) c.lead = w.t + 1;
  if (c.on !== o.on && !o.via && o.on && !c.path?.length && !send(w, c, o.on, o.x)) { const l = levelOf(w, o.on); if (l && !shown(w, c.x)) stand(w, c, l, o.x); }
  const d = (c.path?.length ? c.path[0].x : o.x - o.dir * (20 + c.S.r)) - c.x; return Math.abs(d) > 10 ? { gx: d, gy: 0, k: clamp(Math.abs(d) / 30, 0.4, 2.2), mode: 'roam' } : { gx: 0, gy: 0, k: 0, mode: 'rest' };
}
function aim(w: any, c: any): boolean { // where a walker goes next, and whether one that flies sits down
  const S = c.S, rnd = w.rnd;
  if (S.space !== 'floor') {
    if (S.rests && !c.g && !(w.t < c.rests) && !(c.until < w.t) && rnd() < 0.5) perchNear(w, c, c.x + (rnd() - 0.5) * 500);
    if (S.space !== 'air' || !S.ram || c.until < w.t) return false;
    const [a, b] = (S.at ? part(S, c.home) : S.range ? [c.home - S.range, c.home + S.range] : [40, WW - 40]) as [number, number], off = c.x - w.cam - w.W / 2; let d = S.at || S.range || Math.abs(off) < w.W ? c.dir : off > 0 ? -1 : 1;   // it flies on, and who came far from the desk comes back past it
    if (c.x + d * 160 < a || c.x + d * 160 > b) d = -d;
    c.tx = reach(w, S, c.x, clamp(c.x + d * (240 + rnd() * 700), a, b), c); c.ty = depthAt(w, c.tx, S.zone, S); c.wait = 0; return true;
  }
  if (!levelOf(w, c.on)) stand(w, c, home(w, S, c.x, c.seed)!, c.x);
  const l = levelOf(w, c.on)!, [a, b] = stretch(w, l, c.x); c.path = null; c.wait = 0.8 + rnd() * 4;
  if (c.until < w.t) { const out = [w.cam - 230, w.cam + w.W + 230].filter((x) => x > a && x < b).sort((p, q) => Math.abs(p - c.x) - Math.abs(q - c.x))[0]; if (out !== undefined) { c.tx = out; c.wait = 0; return true; } }   // a guest whose time is over walks off the screen
  if (S.perch && w.rects.length && !c.g && rnd() < 0.35 && hop(w, c, l)) return true;
  if (l.kind === 'window') { if (rnd() < 0.6) { c.tx = clamp(c.x + (rnd() - 0.5) * 300, a, b); c.wait = 5 + rnd() * 9; } else drop(w, c); return true; }
  if (S.climbs && rnd() < 0.4) { // up or down, where its kind may go
    const L = lay(w), k = cell(w, l, c.x), can = linksOf(w).flatMap((q) => [q, back(q)]).filter((q) => q.from === c.on && Math.abs(q.x - c.x) < 700 && L.by.has(q.to) && cell(w, l, q.x) === k && (!S.on || S.on.includes(L.by.get(q.to)!.kind)));
    if (can.length) { const q = pick(w, can), to = L.by.get(q.to)!, [p, r] = stretch(w, to, q.x2 ?? q.x); c.path = [q]; c.goal = clamp((q.x2 ?? q.x) + (rnd() - 0.5) * 300, p + 8, Math.max(p + 8, r - 8)); c.tx = q.x; c.t = 40; return true; }
  }
  const o = S.at ? part(S, c.home) : [0, WW], range = S.range ?? 300, from = S.range ? c.home : c.x;
  c.tx = clamp(clamp(S.mind >= 3 && rnd() < 0.4 ? w.cam + rnd() * w.W : from + (rnd() - 0.5) * 2 * range, o[0]!, o[1]!), a + 8, Math.max(a + 8, b - 8)); return true;
}
function hop(w: any, c: any, l: Level): boolean { // onto the top of a window
  const y = l.y(w, c.x), can = lay(w).all.filter((q) => q.kind === 'window' && q.id !== c.on && q.b > c.x - 260 && q.a < c.x + 260 && Math.abs(q.y(w, 0) - y) < 420 && !(w.guard && q.id === `win ${w.guard.id}`)); if (!can.length) return false;
  const q = pick(w, can), x2 = clamp(c.x + c.dir * 60, q.a + 10, q.b - 10); enter(w, c, { x: c.x, x2, from: c.on, to: q.id, how: 'jump' }); return true;
}

// ---- food: grain on the ground, what floats in the air or in the water. A press drops some of it.
const foods = (w: any): Food[] => ([] as Food[]).concat(w.realm.food);
export function crumb(w: any): any {
  const fs = foods(w); let n = w.rnd() * fs.reduce((a, f) => a + f.most, 0); const f = fs.find((q) => (n -= q.most) < 0) ?? fs[0]!, x = w.rnd() * WW, one = { k: f.k, x, y: 0, ph: w.rnd() * 6.3, sink: false, age: 0, col: f.col, wet: !!f.wet, on: '' as string | null };
  if (f.falls) { const ls = lay(w).all.filter((q) => q.kind !== 'window'); let m = w.rnd() * ls.reduce((a, q) => a + q.b - q.a, 0); const l = ls.find((q) => (m -= q.b - q.a) < 0) ?? ls[0]!; one.x = l.a + w.rnd() * (l.b - l.a); one.y = l.y(w, one.x) - 3; one.on = l.id; if (one.y > w.H) one.age = 99; }
  else { const b = w.realm.band(w, f.wet ? 'water' : 'air', x); if (!b) one.age = 99; else one.y = b[0] + 10 + w.rnd() * Math.max(4, b[1] - b[0] - 16); }
  return one;
}
export function feed(w: any, x: number, y: number) {
  const wet = wetAt(w, x, y), f = foods(w).find((q) => !!q.wet === wet) ?? foods(w)[0]!;
  for (let i = 0; i < 6; i++) w.food.push({ k: f.k, x: x + (w.rnd() - 0.5) * 36, y: y + (w.rnd() - 0.5) * 16, ph: 0, sink: true, age: 0, col: f.falls || wet ? '#E8C547' : f.col, wet, on: '' });
}
function falls(w: any, f: any, dt: number) {
  if (f.on === undefined) { f.on = ''; f.wet = wetAt(w, f.x, f.y); }   // a scrap of somebody's meal
  if (f.on) { f.age += dt * (f.sink ? 1 : 0.1); return; }
  if (!f.sink) { f.x = clamp(f.x + Math.sin(w.t * 0.7 + f.ph) * 5 * dt, 4, WW - 4); f.y += Math.cos(w.t * 0.5 + f.ph * 2) * 4 * dt; return; }
  f.age += dt; const was = f.y; f.y += (f.wet ? 16 : 90) * dt; if (!f.wet && wetAt(w, f.x, f.y)) f.wet = true;
  if (f.wet) { const b = w.realm.band(w, 'water', f.x); if (b) f.y = Math.min(f.y, b[1] - 3); return; }
  for (const l of lay(w).all) if (l.kind !== 'window' && f.x >= l.a && f.x <= l.b) { const y = l.y(w, f.x) - 3; if (was <= y + 1 && f.y >= y) { f.y = y; f.on = l.id; return; } }
}
function apart(w: any, c: any, o: any): boolean { // cannot get at that one
  if (o.gone || o.S && asleep(w, o.S) && o.gone) return true;
  const S = c.S;
  if (S.space === 'floor') return o.S ? (o.on ? o.on !== c.on : Math.abs(o.y - c.y) > 46) || !same(w, c, o.x) : o.on !== c.on || !same(w, c, o.x);
  if (S.space === 'air') return o.S ? spaceOf(o.S) === 'water' && o.y > (w.realm.band(w, 'water', o.x)?.[0] ?? 0) + 60 : o.wet && o.sink;
  return o.S ? spaceOf(o.S) !== 'water' : !o.wet;
}
const same = (w: any, c: any, x: number) => { const l = levelOf(w, c.on); if (!l) return false; const s = stretch(w, l, c.x); return x >= s[0] && x <= s[1]; };

// Between two enemies it would turn round at every tick: it picks a way and keeps to it for a moment.
function bolt(w: any, c: any, x: number, y: number): [number, number] {
  if (!c.bolt || w.t >= c.bolt.until) {
    const legs = c.S.space === 'floor', l = Math.hypot(x, y) || 1; let gx = legs ? Math.sign(x) || c.dir || 1 : x / l;
    if (spaceOf(c.S) === 'water' && !w.realm.band(w, 'water', c.x + Math.sign(gx) * 30)) gx = -gx;   // no way through a wall: back past it
    c.bolt = { x: gx * 100, y: legs ? 0 : y / l * 100, until: w.t + (legs ? 0.7 : 0.45) + (c.seed % 7) / 9 };
  }
  return [c.bolt.x, c.bolt.y];
}
// Nobody asks whether a wall lies between it and its meal: who gets nowhere for four seconds gives that one up.
function stuck(w: any, c: any) {
  const q = c.vain;
  if (!q || w.t - q.seen > 0.5 || Math.hypot(q.x - c.x, q.y - c.y) > 5) c.vain = { x: c.x, y: c.y, t: w.t, seen: w.t };
  else { q.seen = w.t; if (w.t - q.t > 4) { c.vain = null; c.cool = 7 + w.rnd() * 5; c.chase = 0; c.tx = c.home ?? c.x; } }
}
function joins(w: any, S: any, g: any, x: number): number { // where a newcomer of a flock comes in: out of sight, but in the waters of its kind
  if (shown(w, x)) return x; const s = S.at ? part(S, g.x) : [60, WW - 60], go = (to: number) => reach(w, S, g.x, clamp(to, s[0]!, s[1]!), g), a = go(x), b = shown(w, a) ? go(x < w.cam ? WW : 0) : a; return shown(w, b) ? a : b;
}

// ---- once a tick
function stage(w: any, dt: number) {
  now = w; lay(w);
  if (sees(w) && w.ptr.v > 120) w.scare.push({ x: w.ptr.x + w.cam, y: w.ptr.y, r: 90, until: w.t, hand: true });   // a moving cursor, for those with a mind of their own: they look only here. The others see it by themselves (stepCritter), and people greet it (folk.ts)
  for (const g of w.groups) if (g.n && SPECIES[g.sp].rests) { // a flock comes down together
    g.up = (g.up ?? 6 + w.rnd() * 25) - dt;
    if (!g.sit && g.up < 0) { const S = SPECIES[g.sp], one: any = { S, x: g.cx }; if (!asleep(w, S) && perchNear(w, one, g.cx, 420)) { const l = levelOf(w, one.sit.on)!, [a, b] = stretch(w, l, one.sit.x); g.sit = one.sit.secs; for (const c of w.list) if (c.g === g) c.sit = { ...one.sit, x: clamp(one.sit.x + (c.slot - g.n / 2) * (c.S.r + 5) * (0.8 + w.rnd() * 0.4), a + 5, Math.max(a + 5, b - 5)), secs: one.sit.secs + w.rnd() * 2 }; saw(w, 'a flock comes down'); } g.up = 20 + w.rnd() * 40; }
    else if (g.sit) { g.sit -= dt; if (g.sit <= 0) g.sit = 0; }
  }
  for (const c of w.list) if (c.young > 0) c.young = Math.max(0, c.young - dt / KIDS);
  moments(w, dt); w.realm.stage?.(w, dt);
  const ask = w.asked ?? 0; if (w.lent || ask > (w.storm ??= 0)) { w.storm = ask; w.lent = ask > 0; }   // the storm the owner asks for goes before the world's own weather
}
export const hushed = (w: any): boolean => w.calm || w.work > 0.2;
export const begin = (w: any, id: string): boolean => { const m = (w.realm.moments as Moment[]).find((q) => q.id === id); if (!m) return false; if (w.moment) w.moment.m.end?.(w, w.moment); w.moment = { id, m, t: 0, secs: m.secs }; m.start?.(w, w.moment); saw(w, `moment ${id}`); return true; };
function moments(w: any, dt: number) { // one at a time, only while nobody works
  const due: Record<string, number> = w.due ??= Object.fromEntries((w.realm.moments as Moment[]).map((m) => [m.id, w.t + (m.first ?? m.every[0] + w.rnd() * (m.every[1] - m.every[0]))]));
  if (w.want) { const id = w.want; w.want = null; begin(w, id); }
  const o = w.moment;
  if (o) { o.t += dt; o.m.step?.(w, o, dt); if (o.t >= o.secs) { o.m.end?.(w, o); w.moment = null; w.lull = w.t + 40; due[o.id] = w.t + o.m.every[0] + w.rnd() * (o.m.every[1] - o.m.every[0]); } return; }
  if (hushed(w) || w.t < w.lull) return;
  for (const m of (w.realm.moments as Moment[]).filter((q) => w.t > due[q.id]!).sort((a, b) => due[a.id]! - due[b.id]!)) { if (m.can && !m.can(w)) { due[m.id] = w.t + 5; continue; } begin(w, m.id); return; }   // who has waited longest comes first, so a rare one is not passed over
}

function flock(w: any, sp: string, n: number, x: number, art?: string) { const S = SPECIES[sp]; if (leaves(S) && asleep(w, S)) return; if (S.space !== 'floor') for (let k = 0; k < 60 && !band(w, S, x); k++) x = clamp(x + (k % 2 ? 1 : -1) * (k + 1) * 60, 40, WW - 40); const l = S.space === 'floor' ? home(w, S, x, 0) : null; const g: any = school(w, sp, x, l ? feet(w, l, clamp(x, l.a, l.b)) : depthAt(w, x, w.realm.keeps?.[art ?? sp] ?? S.zone, S), Math.floor(w.rnd() * 65536), n, art); g.on = l?.id; for (const c of w.list) if (c.g === g && l) { stand(w, c, l, c.x); c.homeOn = l.id; } }
// Guests: kinds that live here too and are seen now and then (guest in the cast: how often it is the one that comes). A few are about at a time, each for some minutes, so there are many kinds and never many animals.
// early: the world has just begun, and nobody saw it empty. Later one comes from outside the screen, out of the part of the world that is its own.
export function visit(w: any, rnd: () => number = w.rnd, early = false, only?: string): any[] {
  const here = new Set(w.list.map((c: any) => c.sp)), can: { k: string; x: number; often: number }[] = [];
  for (const [k, S] of Object.entries(SPECIES) as [string, any][]) {
    if (!(S.guest > 0) || here.has(k) || w.stock?.[k] !== undefined || asleep(w, S) || only && k !== only) continue;
    const off = (x: number) => Math.max(w.cam - x, x - w.cam - w.W), xs: number[] = (S.at ?? [[60, WW - 60]]).flatMap(([a, b]: number[]) => (early ? [a! + rnd() * (b! - a!)] : [w.cam - 110, w.cam + w.W + 110, a!, b!].filter((x) => x >= a! && x <= b! && off(x) > 60)));
    if (xs.length) { const x = early ? xs[Math.floor(rnd() * xs.length)]! : xs.reduce((p, q) => (off(q) < off(p) ? q : p)); can.push({ k, x, often: S.guest * (off(x) < 400 ? 1 : 0.3) }); }   // rather one that will be seen
  }
  if (!can.length) return [];
  let n = rnd() * can.reduce((a, q) => a + q.often, 0); const q = can.find((o) => (n -= o.often) < 0) ?? can[0]!, S = SPECIES[q.k], had = new Set(w.list);
  if (S.flock) flock(w, q.k, S.cap, q.x); else place(w, q.k, clamp(q.x, 40, WW - 40), Math.floor(rnd() * 65536));
  const came = w.list.filter((c: any) => !had.has(c)), until = w.t + (STAY[0]! + rnd() * (STAY[1]! - STAY[0]!)) * (early ? 0.4 + 0.6 * rnd() : 1); for (const c of came) { c.until = until; if (!early) c.dir = c.x < w.cam ? 1 : -1; } return came;
}
function host(w: any) {
  for (const c of w.list.filter((q: any) => q.until < w.t && !shown(w, q.x, 190))) kill(w, c);
  w.groups = w.groups.filter((g: any) => !SPECIES[g.sp]?.guest || w.list.some((c: any) => c.g === g));   // the flock went with them
  if (new Set(w.list.filter((c: any) => c.until).map((c: any) => c.sp)).size < GUESTS) visit(w);
}
export function populate(w: any) {
  now = w; const r: Realm = w.realm, day = rng(1 + w.day), seed = () => Math.floor(w.rnd() * 65536); w.climbers = Object.values(SPECIES).some((S: any) => S.perch);
  if (r.top) w.top = r.top(w);
  for (const f of r.flocks) flock(w, f.sp, f.n, f.x, f.art);
  for (const [sp, S] of Object.entries(SPECIES) as [string, any][]) {
    const had = w.list.filter((c: any) => c.sp === sp).length; if (S.guest || S.space === 'glass' && had) continue;
    if (S.flock) { if (!had && S.min) flock(w, sp, S.min, S.at ? S.at[0][0] + 60 : w.cam + w.rnd() * w.W); continue; }
    if (leaves(S) && asleep(w, S)) continue;
    for (let i = had; i < S.min; i++) { const s = S.at?.[i % S.at.length]; place(w, sp, clamp(s ? s[0] + w.rnd() * (s[1] - s[0]) : i % 3 ? w.rnd() * WW : w.cam + w.rnd() * w.W, 40, WW - 40), seed()); }
  }
  if (!w.tame) for (let i = 0; i < GUESTS; i++) visit(w, day, true);   // others each day
  for (let i = 0; i < foods(w).reduce((a, f) => a + f.most, 0); i++) w.food.push(crumb(w));
}
export function settle(w: any) { // after the screen changes its size: everybody back on their feet
  w.land = null; now = w; if (w.realm.top) w.top = w.realm.top(w);
  for (const c of w.list) {
    if (c.S.space === 'glass' || c.S.body === 'ride') continue;
    if (c.S.space === 'floor') { const l = levelOf(w, c.on); c.via = null; c.path = null; if (l) stand(w, c, l, c.x); else c.on = null; }
    else { const b = band(w, c.S, c.x); if (b) c.y = c.S.space === 'top' ? b[0] : clamp(c.y, b[0] + 8, Math.max(b[0] + 8, b[1] - 8)); if (c.sit) { c.sit = c.on = null; } if (c.segs) for (const s of c.segs) { s.x = c.x; s.y = c.y; } }
  }
  w.food = [];
}

// ---- how they look
export const POSES: Record<string, string[]> = { flee: ['run'], hunt: ['run'], graze: ['eat'], rest: ['still', 'sit'], perch: ['sit', 'still', 'rest'], sleep: ['sit', 'rest', 'still'], curious: ['still'], breathe: ['up'], climb: ['walk'], jump: ['leap', 'run'], leap: ['jump', 'run'], stand: ['still'] };
const IDLE = new Set(['rest', 'sleep', 'curious', 'perch', 'stand']), found = new Map<string, any>(); let of: unknown, now: any;
const get = (art: string, p: string) => SPR[`${art}:${p}`] ?? SPR[`${art}.${p}`];
function pose(c: any, art: string): any {
  if (of !== SPR) { of = SPR; found.clear(); }
  const mode = c.S.space === 'air' && !c.on && !c.pose && IDLE.has(c.mode) ? 'roam' : c.mode;   // with nothing under its feet it is shown in flight
  const bite = c.gape > 0 ? 1 : 0, walks = c.on && !c.via, stops = walks && !c.moves && (mode === 'roam' || mode === 'rest' || mode === 'curious' || mode === 'flee'), k = `${art} ${c.pose || ''} ${mode} ${bite} ${c.young > 0 ? 1 : 0} ${stops ? 1 : 0} ${walks && c.sit && c.moves ? 1 : 0} ${c.vy > 45 ? 1 : 0}`; let F = found.get(k);
  if (F === undefined) {
    const base = c.young > 0 && get(art, 'young') ? get(art, 'young') === SPR[`${art}.young`] ? `${art}.young` : `${art}:young` : art, one = (names: string[]) => { for (const n of names) { const f = get(base, n); if (f) return f; } return null; };
    F = (c.pose && one([c.pose])) || (bite && one(['strike', 'pounce', 'dive'])) || (mode === 'hunt' && c.vy > 45 && one(['dive'])) || (walks && c.sit && c.moves && one(['walk'])) || one(stops ? ['still', 'rest', 'sit'] : [mode, ...(POSES[mode] ?? [])]) || (SPR[base] ? (walks && !c.moves ? [SPR[base]![0]] : SPR[base]) : null); found.set(k, F);
  }
  return F;
}
const px = (c: any): number => { const g = c.S.px || G; return c.young > 0 && g > 1 && !get(c.art, 'young') ? g - 1 : g; };   // a young one without a picture of its own is the same one, smaller
const lift = (c: any, rows: string[]) => (c.S.brain ? 0 : c.on || c.S.space === 'top' ? rows.length * px(c) / 2 - (c.on ? 8 : 3) : c.S.lift ?? 0);
function after(c2: C, c: any, _t: number, _w: any) { // what it carries
  const rows = c.holds && SPR[c.holds]?.[0]; if (!rows || c.S.folk) return;
  const px = c.S.px || G, me = SPR[c.art]?.[0]; spr(c2, rows, PAL[c.holds] ?? c.pal, c.x + c.dir * ((me?.[0]!.length ?? 10) * px / 2 + rows[0]!.length * px / 4), c.y - (c.on ? (me?.length ?? 8) * px * 0.35 : -px * 2), c.dir, px);
}
const DUST = ['#C9BFA8', '#A89C84', '#E4DCC8'];
function mote(b: any): any { // a bubble in the water; in the air a grain of dust, that is thrown up and sinks
  if (!now || wetAt(now, b.x, b.y)) return { ...b, S: WET };
  return { ...b, big: false, col: now.realm.dust?.[Math.floor(b.ph) % now.realm.dust.length] ?? DUST[Math.floor(b.ph) % 3], vx: Math.cos(b.ph * 3) * 30, vy: b.vy * 0.8, until: now.t + 0.5 + b.ph / 8, S: AIR };
}

// Where the animal of a chat (schools.ts) may be, nearest to where it would be in the sea: on its feet, in the water, in the air; in px of the screen. `half` is half its height, `wd` its width; `taken`: who already stands there.
// The third says whether it sits: a bird with no place to sit on this screen flies. The fourth is for one that walks there: no step past the edge, and its feet stay on the ground, which goes up and down.
function berth(w: any, sp: string, x: number, y: number, half: number, rests: boolean, wd = 0, taken: [number, number, number][] = []): [number, number, boolean, ((x: number) => [number, number])?] {
  const S = SPECIES[sp], X = x + w.cam, dip = w.dip || 0, stands = S.space === 'floor' || S.space === 'air' && rests && !(w.realm.weightless && !S.rests);
  if (stands) {
    const L = lay(w), kinds = (S.space === 'air' ? S.rests : S.on) ?? [L.all[0]!.kind]; let best = Infinity, to: [number, number, (x: number) => [number, number]] | null = null;
    for (const l of L.all) if (kinds.includes(l.kind)) for (const [p, q] of stretches(w, l)) {
      const a = Math.max(p, w.cam + 20) + wd / 2, b = Math.min(q, w.cam + w.W - 20) - wd / 2; if (a > b && !(q - p < wd && p > w.cam && q < w.cam + w.W)) continue;   // on a bough narrower than itself it sits in the middle
      for (let k = 0; k < 9; k++) {
        const v = a > b ? (p + q) / 2 : clamp(X + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (wd + 6), a, b), at = l.y(w, v) - dip, far = Math.abs(v - X) + Math.abs(at - y) + (a > b && S.space === 'floor' ? 1e4 : 0);
        if (at < 60 || at > w.H || far >= best || taken.some(([tx, ty, tw]) => Math.abs(tx - v + w.cam) < (tw + wd) / 2 && Math.abs(ty - at) < half * 2)) continue;
        best = far; to = [v - w.cam, at, (x) => { const u = a > b ? v : clamp(x + w.cam, a, b); return [u - w.cam, l.y(w, u) - dip - half]; }]; break;
      }
    }
    if (to) { taken.push([to[0], to[1], wd]); return [to[0], to[1] - half, rests, to[2]]; }
  }
  for (let d = 0; d < w.W; d += 40) for (const s of [d, -d]) { const v = x + s > 30 && x + s < w.W - 30 ? band(w, S, X + s) : null; if (!v || v[1] - v[0] < half * 2) continue; const a = v[0] - dip + half, b = Math.min(v[1] - dip, w.H - 8) - half; return rests && S.space !== 'air' ? [x + s, b, true] : [x + s, b < a ? a : S.space === 'air' ? clamp(y, a, b) : a + (b - a) * clamp((y - 60) / (w.H - 230), 0, 1), false]; }
  return [x, y, false];
}
const seaLike = (r: Realm) => !!now && Array.from({ length: 24 }, (_, i) => i * 200).some((x) => r.band(now, 'water', x));
const made = new WeakMap<Realm, any>();
export function land(r: Realm): any {
  const old = made.get(r); if (old) return old;
  const art = r.art as Record<string, string[][]>, pal: any = { ...r.pal }, cast: Record<string, any> = {};
  const rows = { ...r.cast, ...people(r), ...rides(r) }; if (r.glass) rows[r.glass] ??= { ...SEA.cast.crawler };
  for (const [k, S] of Object.entries(rows) as [string, any][]) {
    const a = S.art ?? k, one = { ...PLAIN, ...S, art: a, key: k, of: r }; one.hh ??= art[a] ? Math.min(26, art[a]![0]!.length * one.px / 2) : one.r * 0.5; one.dot ??= Object.values(pal[a] ?? { a: '#FFFFFF' })[0]; cast[k] = one;
    if (one.space === 'air' && !one.hovers && !one.brain && !r.weightless) Object.assign(one, { ram: true, hang: false, mind: Math.min(one.mind, 2) });   // a bird is no fish: it cannot stand still in the open. It flies, or it sits
  }
  const y = (i: 0 | 1, none: number) => (w: any, x: number, S?: any) => { if (S?.space === 'floor') { const l = lay(w).all[0]!; return i ? w.H : l.y(w, clamp(x, l.a, l.b)) - 60; } const b = S || i ? band(w, S, x) : w.realm.band(w, 'air', x); return b ? b[i] : i ? w.H : none; };
  const out = {
    id: r.id, name: r.name, realm: r, cast, art, pal, called: { ...r.called, ...Object.fromEntries(Object.entries({ ...r.folk, ...r.rides }).map(([k, v]) => [k, v.called])) }, does: { ...DOES, ...r.does }, keeps: r.keeps, food: { most: ([] as Food[]).concat(r.food).reduce((a, f) => a + f.most, 0), col: '#FFFFFF' }, glass: r.glass, roster: r.roster, host,
    brains: { ...r.brains, folk: stepFolk, ride: stepRide }, bodies: { ...r.bodies, folk: drawFolk, ride: drawRide },
    roof: y(0, 20), low: y(1, 0), floor: (w: any, x: number, S?: any) => { if (S && S.space !== 'floor') { const b = band(w, S, x); return b ? b[1] : w.H; } const l = lay(w).all[0]!; return l.y(w, clamp(x, l.a, l.b)); },
    mote, meet, stage, crumb, feed, falls, place, aim, reach, apart, asleep, populate: (w: any) => { w.realm = r; populate(w); }, settle: (w: any) => { w.realm = r; settle(w); }, pose, px, lift, after, berth, join: joins, bolt: r.firm && bolt, stuck, under: r.draw.under && ((c: C, q: any, t: number, w: any) => r.draw.under!(c, q, t, w)),
    go(w: any, c: any, dt: number, mode: string) { if (c.via) along(w, c, dt); else if (c.S.space === 'floor') tread(w, c, dt); else if (!(c.sit?.until && mode !== 'flee')) float(w, c, dt, mode); },
    recipe(S: any, k: string) { const one = { ...PLAIN, ...S, key: k, of: r }; if (!seaLike(r)) one.space = 'air'; return one; },   // one made from words lives in the air where there is no water
    mild: (sp: string) => !r.roster.includes(cast[sp]?.art) && !r.roster.includes(sp), over: (c: any) => (c.S.folk ? folkOver(c, now) : c.on ? Math.max(0, (SPR[c.art]?.[0]?.length ?? 8) * (c.S.px || G) - 22) : 0), born(kid: any, c: any) { kid.young = 1; kid.on = c.on; kid.homeOn = c.homeOn; kid.home = c.home; kid.row = c.row; },
  };
  made.set(r, out); return out;
}
export const DOES: Record<string, string> = { sleep: 'asleep', climb: 'climbing', jump: 'jumping', walk: 'walking', perch: 'sitting', look: 'looking', shelter: 'taking shelter' };
