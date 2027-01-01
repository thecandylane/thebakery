// Volcano: how they treat each other. Small scenes between two or three of them, begun by stage() where somebody can see them; and the ties that always hold: chicks to the hen, piglets to the sow, kids to the goats.
// Who is in a scene has it in c.scene, and where the scene wants it in c.move; the engine asks meets[sp] first, so a scene goes before roaming and hunger, and a fright ends it unless the scene is brave.
import { eat, kill, place, slot } from '../core.ts';
import { saw } from '../realm.ts';
import type { Move } from '../realm.ts';
import { clamp } from './paper.ts';
import { ceiling, groundY, hzY } from './volcano-places.ts';

export interface Scene { id: string; who: any[]; t: number; secs: number; brave?: boolean; step(w: any, s: Scene, dt: number): boolean | void; n: number; x: number; end?(w: any, s: Scene): void }
const HUSH = 0.3;
export const quiet = (w: any) => w.calm || w.work > HUSH;
export const near = (w: any, c: any, by = 0) => c.x > w.cam - by && c.x < w.cam + w.W + by;
const D = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y), free = (c: any) => !c.scene && !c.via && !c.gone && !c.owner && !c.sit && !c.rides && (c.S.space !== 'floor' || c.on === 'ground' || c.on === 'cave') && !c.dead && !c.air && c.mode !== 'flee' && c.mode !== 'hunt' && c.mode !== 'sleep' && !(c.hide > 0);
const all = (w: any, sp: string) => w.list.filter((c: any) => c.sp === sp), some = (w: any, sp: string, by = 60) => all(w, sp).filter((c: any) => free(c) && near(w, c, by));
export const folk = (w: any, ...trades: string[]) => w.list.filter((c: any) => c.S.folk && !c.gone && !c.rides && (!trades.length || trades.includes(c.sp)));
export const to = (c: any, x: number, y: number, k = 1, mode = 'roam', pose = '') => { c.pose = pose; c.move = { gx: Math.abs(x - c.x) < 4 && c.S.space === 'floor' ? 0 : x - c.x, gy: y - c.y, k: c.S.space === 'floor' && Math.abs(x - c.x) < 4 ? 0 : k, mode, turn: 2, first: true }; return Math.abs(x - c.x) < 7 && (c.S.space === 'floor' || Math.abs(y - c.y) < 9); };
export const hold = (c: any, pose: string, dir = 0, mode = 'rest') => { c.pose = pose; if (dir) c.dir = dir; c.move = { gx: 0, gy: 0, k: 0, mode, first: true }; c.vx *= 0.6; };
const say = (w: any, c: any, what: string, secs = 1.4) => { if (w.work > HUSH) return; c.bubble = what; c.bt = secs; };
const pairOf = (list: any[], by: number, other = list): [any, any] | null => { for (const a of list) for (const b of other) if (a !== b && a.on === b.on && Math.abs(a.x - b.x) < by && Math.abs(a.y - b.y) < 90) return [a, b]; return null; };
const drop = (w: any, k: string, x: number, y: number, n = 1) => { for (let i = 0; i < n; i++) w.food.push({ k, x: x + (i - (n - 1) / 2) * 7, y, ph: 0, sink: true, age: 0 }); };

interface Plan { gap: [number, number]; secs: number; brave?: boolean; pick(w: any): any[] | null; step: Scene['step']; end?: Scene['end']; hours?: [number, number] }
export const PLANS: Record<string, Plan> = {
  // in the air
  dusk: { gap: [40, 70], secs: 9, brave: true, hours: [16, 21], pick(w) { const h = some(w, 'hawk', 300)[0], b = h && all(w, 'bat').find((o: any) => free(o) && near(w, o) && o.y < groundY(w, o.x) - 60 && !o.in); return b ? [h, b] : null; }, step(w, s) {
    const [h, b] = s.who; to(b, b.x + Math.sin(s.t * 4) * 90 + b.dir * 40, clamp(b.y + Math.cos(s.t * 5) * 70, 50, 330), 1.1); const hit = to(h, b.x, b.y, 2.2, 'hunt', D(h, b) < 120 ? 'dive' : ''); if (hit || D(h, b) < 20) { eat(w, h, b); saw(w, 'the hawk takes a bat at dusk'); return true; } } },
  // two of a kind
  butt: { gap: [14, 26], secs: 13, pick: (w) => pairOf(some(w, 'goat'), 190), step(w, s) {
    const [a, b] = s.who, mid = s.x ||= (a.x + b.x) / 2, side = a.x < b.x ? 1 : -1, beat = s.t % 2.6;
    if (s.t < 2.2 || beat < 1.4) { to(a, mid - side * 44, a.y, 0.9); to(b, mid + side * 44, b.y, 0.9); if (Math.abs(a.x - mid) < 50) { hold(a, '', side); hold(b, '', -side); } }
    else if (beat < 1.95) { to(a, mid - side * 15, a.y, 3, 'run'); to(b, mid + side * 15, b.y, 3, 'run'); } else { hold(a, 'butt', side); hold(b, 'butt', -side); if (!(s.n & 1 << Math.floor(s.t / 2.6))) { s.n |= 1 << Math.floor(s.t / 2.6); saw(w, 'two goats butt heads'); if (s.t > 9) say(w, w.dice() < 0.5 ? a : b, '!'); } } } },
  bask: { gap: [16, 28], secs: 9, pick: (w) => pairOf(some(w, 'iguana'), 150), step(w, s) { const [a, b] = s.who, side = a.x < b.x ? 1 : -1; hold(a, Math.sin(s.t * 7) > 0 && s.t % 4 < 2 ? 'rest' : '', side); hold(b, Math.sin(s.t * 7) > 0 && s.t % 4 >= 2 ? 'rest' : '', -side); if (!s.n && s.t > 3) { s.n = 1; saw(w, 'two iguanas nod at each other'); } } },
  clean: { gap: [22, 40], secs: 15, pick(w) { const p = pairOf(some(w, 'crab'), 170, some(w, 'iguana')); return p; }, step(w, s) { const [c, g] = s.who; hold(g, 'rest'); if (to(c, g.x + g.dir * 14, c.y, 0.8) || s.n) { s.n = 1; hold(c, Math.floor(s.t * 3) % 2 ? 'wave' : ''); } if (s.n && s.t > 9 && !s.x) { s.x = 1; say(w, g, '♥'); saw(w, 'a crab picks an iguana clean'); } } },
  wave: { gap: [9, 18], secs: 7, pick: (w) => pairOf(some(w, 'crab'), 120), step(w, s) { const [a, b] = s.who, side = a.x < b.x ? 1 : -1; hold(a, Math.floor(s.t * 2.4) % 2 ? 'wave' : '', side); hold(b, Math.floor(s.t * 2.4) % 2 ? '' : 'wave', -side); if (!s.n && s.t > 2) { s.n = 1; saw(w, 'crabs wave their claws'); } if (s.t > 5.6) to(b, b.x + side * 90, b.y, 2, 'flee'); } },
  ring: { gap: [20, 36], secs: 11, brave: true, pick: (w) => pairOf(some(w, 'scorpion'), 170, some(w, 'spider')), step(w, s) { const [a, b] = s.who, mid = s.x ||= (a.x + b.x) / 2, k = Math.sin(s.t * 1.7) * 26; to(a, mid + 17 + k, a.y, 1.6, 'hunt'); to(b, mid - 17 + k, b.y, 1.3, 'hunt'); a.dir = -1; b.dir = 1; if (!s.n && s.t > 8) { s.n = 1; saw(w, 'a scorpion and a spider circle each other'); if (w.dice() < 0.4) { eat(w, a, b); return true; } } if (s.n) to(b, b.x - 160, b.y, 2.6, 'flee'); } },
  // the monkeys
  steal: { gap: [36, 60], secs: 30, brave: true, pick(w) { const m = all(w, 'monkey').filter((c: any) => free(c) && Math.abs(c.x - 760) < 700).sort((a: any, b: any) => b.x - a.x); return m.length > 1 && w.cam < 1080 ? m.slice(0, 2) : null; }, step(w, s) {
    const [m, pal] = s.who, g = groundY(w, 924);
    if (!s.n) { if (to(m, 912, g, m.x > 820 ? 0.5 : 1.3) || s.t > 14) { s.n = 1; s.x = s.t; m.holds = 'loaf'; const b = folk(w, 'baker')[0]; if (b) say(w, b, 'hey!'); drop(w, 'crumb', m.x, m.y, 2); } }
    else if (!m.holds) { hold(m, 'sit'); hold(pal, 'sit'); } else if (to(m, 560, groundY(w, 560), 2.4, 'flee') || s.t - s.x > 9) { m.holds = ''; m.hunger = pal.hunger = 0; say(w, m, '♥'); say(w, pal, '♥'); saw(w, 'a monkey steals a loaf and shares it'); }
    if (m.holds || !s.n) to(pal, 584, groundY(w, 584), 1.1); return !!s.n && !m.holds && s.t - s.x > 14; }, end(_w, s) { s.who[0].holds = ''; } },
  groom: { gap: [14, 26], secs: 16, pick: (w) => pairOf(some(w, 'monkey'), 190), step(w, s) { const [a, b] = s.who; hold(a, 'sit', a.x < b.x ? 1 : -1); if (s.n || to(b, a.x + (b.x > a.x ? 20 : -20), b.y, 0.8)) { s.n ||= 1; hold(b, Math.floor(s.t * 2) % 5 ? 'sit' : '', b.x < a.x ? 1 : -1); } if (s.n === 1 && s.t > 8) { s.n = 2; say(w, a, '♥'); saw(w, 'monkeys groom each other'); } } },
  bathe: { gap: [26, 44], secs: 26, pick(w) { const m = some(w, 'monkey', 200).filter((c: any) => Math.abs(c.x - 450) < 330); return m.length ? m.slice(0, 3) : null; }, step(w, s) { s.who.forEach((c, i) => { if (c.wet || to(c, 428 + i * 24, groundY(w, 450), 0.8)) { c.wet = true; hold(c, 'bathe', i ? -1 : 1); } }); if (!s.n && s.t > 12) { s.n = 1; saw(w, 'monkeys sit in the warm spring'); } }, end(_w, s) { for (const c of s.who) c.wet = false; } },
  // the village
  drive: { gap: [16, 30], secs: 9, brave: true, pick(w) { const f = some(w, 'fox', 160)[0], d = f && some(w, 'dog', 300).find((o: any) => Math.abs(o.x - f.x) < 420); return d ? [d, f] : null; }, step(w, s) { const [d, f] = s.who, a = Math.sign(f.x - d.x) || 1; if (s.t < 1.4) { hold(d, 'bark', a); hold(f, ''); if (!s.n) { s.n = 1; say(w, d, 'wuff'); } } else { to(d, f.x - a * 34, d.y, 1.8, 'hunt'); to(f, f.x + a * 300, f.y, 2, 'flee'); if (s.n === 1 && s.t > 5) { s.n = 2; saw(w, 'the dog drives the fox off'); } } } },
  bark: { gap: [16, 28], secs: 8, brave: true, pick: (w) => pairOf(some(w, 'dog'), 210, some(w, 'cat')), step(w, s) { const [d, c] = s.who, a = Math.sign(c.x - d.x) || 1; if (s.t < 1.2) { hold(d, 'bark', a); hold(c, '', -a); if (!s.n) { s.n = 1; say(w, d, 'wuff'); say(w, c, 'fff'); } } else if (s.t < 4) { to(c, c.x + a * 260, c.y, 2.4, 'flee'); to(d, c.x - a * 30, d.y, 1.6, 'hunt'); } else { hold(d, Math.floor(s.t * 3) % 2 ? 'bark' : '', a); hold(c, 'sit', -a); if (s.n === 1) { s.n = 2; saw(w, 'a dog chases a cat'); } } } },
  pat: { gap: [14, 26], secs: 9, pick(w) { const k = folk(w, 'child', 'elder', 'teller').filter((c: any) => free(c) && near(w, c)); return pairOf(some(w, 'dog').concat(some(w, 'cat')), 130, k); }, step(w, s) { const [d, k] = s.who; k.act ??= { k: 'stand', until: w.t + 5, x: d.x }; if (s.n || to(d, k.x + (d.x > k.x ? 18 : -18), d.y, 1)) { hold(d, 'sit', d.x < k.x ? 1 : -1); if (!s.n) { s.n = 1; say(w, d, '♥'); saw(w, 'somebody pats an animal'); } } } },
  ride: { gap: [30, 50], secs: 24, pick(w) { const t = some(w, 'tortoise')[0], b = t && [...some(w, 'heron', 200), ...some(w, 'chick', 100), ...some(w, 'gecko', 100)].find((o: any) => Math.abs(o.x - t.x) < 320); return b ? [t, b] : null; }, step(w, s) { const [t, b] = s.who; if (!s.n) { hold(t, ''); if (to(b, t.x, b.y, 1.2)) s.n = 1; } else { to(t, t.x + t.dir * 200, t.y, 1); hold(b, '', t.dir); b.x = t.x - t.dir * 2; b.vx = t.vx; b.y = t.y - 26; if (s.n === 1 && s.t > 9) { s.n = 2; saw(w, 'somebody small rides on a tortoise'); } } } },
  // the shore
  hatch: { gap: [180, 300], secs: 34, brave: true, pick(w) { return near(w, { x: 1960 }, 200) && all(w, 'hatchling').length < 3 ? [] : null; }, step(w, s) {
    if (s.n < 8 && s.t > s.n * 0.5) { s.n++; const x = 2090 + w.dice() * 30, c = place(w, 'hatchling', x, Math.floor(w.dice() * 65536)); c.home = x; c.scene = s; s.who.push(c); }
    for (const c of [...s.who]) { if (c.dead) { s.who.splice(s.who.indexOf(c), 1); saw(w, 'a turtle\'s young one is caught'); continue; } to(c, 1660, c.y, 0.8 + Math.sin(s.t * 2 + c.seed) * 0.5, 'run'); if (c.x < 1674 + c.seed % 50) { vol(w).splash.push({ x: c.x, y: groundY(w, c.x) - 8, t: w.t }); s.who.splice(s.who.indexOf(c), 1); c.scene = null; kill(w, c); saw(w, 'turtle young ones reach the water'); } }
    return s.n >= 8 && !s.who.length; }, end(w, s) { for (const c of s.who) { c.scene = null; kill(w, c); } } },
  pile: { gap: [30, 50], secs: 20, pick(w) { const d = [...some(w, 'sala'), ...some(w, 'iguana')].filter((c: any) => c.y > hzY(w)); const p = pairOf(d.filter((c: any) => c.sp === 'sala'), 240); return p; }, step(w, s) { const [a, b] = s.who, mid = s.x ||= (a.x + b.x) / 2; if (to(a, mid - 16, a.y, 0.9)) hold(a, '', 1); if (to(b, mid + 16, b.y, 0.9)) hold(b, '', -1); a.flare = b.flare = clamp((s.t - 6) / 4, 0, 1); if (!s.n && s.t > 11) { s.n = 1; saw(w, 'two fire salamanders glow at each other'); } }, end(_w, s) { for (const c of s.who) c.flare = 0; } },
};

// ---- what the whole mountain remembers
export interface Vol { scenes: Scene[]; next: Record<string, number>; burst: number; storm: number; wind: number; wake: number; peek: number; steam: number; ash: number; bolt: number; splash: { x: number; y: number; t: number }[]; ashAt: number; ashTo: number }
export const vol = (w: any): Vol => w.volcano ??= { scenes: [], next: {}, burst: 0, storm: 0, wind: 0, wake: 0, peek: 0, steam: 0, ash: 0, bolt: -99, splash: [], ashAt: 95 + (w.seed ?? 7) % 60, ashTo: 0 };
const within = (h: number, q?: [number, number]) => !q || (q[0] < q[1] ? h >= q[0] && h < q[1] : h >= q[0] || h < q[1]);
const stop = (w: any, s: Scene) => { s.end?.(w, s); for (const c of s.who) { c.scene = null; c.move = null; c.pose = ''; } vol(w).scenes.splice(vol(w).scenes.indexOf(s), 1); };
export function stepScenes(w: any, dt: number) {
  const v = vol(w); v.splash = v.splash.filter((q) => w.t - q.t < 0.8);
  for (const s of [...v.scenes]) { s.t += dt; if (s.id !== 'hatch' && s.who.some((c) => c.dead || !w.list.includes(c)) || s.t > s.secs || (quiet(w) && s.brave) || s.step(w, s, dt)) stop(w, s); }
  for (const [id, p] of Object.entries(PLANS)) {
    v.next[id] ??= w.t + 2 + w.dice() * p.gap[0]; if (w.t < v.next[id]!) continue;
    v.next[id] = w.t + 1.5 + w.dice(); if (quiet(w) && p.brave || v.scenes.length > 9 || !within(w.hour ?? 21, p.hours) || v.scenes.some((s) => s.id === id && s.who.some((c) => near(w, c)))) continue;
    const who = p.pick(w); if (!who) continue;
    const s: Scene = { id, who, t: 0, secs: p.secs, brave: p.brave, step: p.step, end: p.end, n: 0, x: 0 }; for (const c of who) { c.scene = s; c.move = null; c.perch = null; } v.scenes.push(s);
    v.next[id] = w.t + p.gap[0] + w.dice() * (p.gap[1] - p.gap[0]);
  }
}

// ---- the ties that always hold
const PARENT: Record<string, [string, number, number]> = { piglet: ['pig', 26, 420], chick: ['hen', 15, 300], kid: ['goat', 30, 460], baby: ['monkey', 22, 420] };   // whose it is, how near it keeps, how far it still finds her
const hawkOver = (w: any, c: any) => w.list.some((o: any) => (o.sp === 'hawk' || o.sp === 'owl') && Math.abs(o.x - c.x) < 230 && o.y < c.y);
// A fright: away in one dash, then it stops and looks back, as small animals do. (Without it one at the edge of a fright would start and stop many times a second.)
function dart(w: any, c: any, fd: number): Move | null {
  let b = c.bolt; const still = c.S.space === 'floor';
  if (!b) {
    let x = c.x - c.dir, y = c.y, d = Infinity; for (const o of w.list) if (o !== c && (o.S.eats?.includes(c.sp) || o.S.scares?.includes(c.sp))) { const e = Math.hypot(o.x - c.x, o.y - c.y); if (e < d) { d = e; x = o.x; y = o.y; } }
    for (const s of w.scare) { const e = Math.hypot(s.x - c.x, s.y - c.y); if (e < d && e < s.r) { d = e; x = s.x; y = s.y; } }
    b = c.bolt = { x, y, until: w.t + 0.9 + c.seed % 7 * 0.12, rest: still ? 1.4 + c.seed % 5 * 0.4 : 1.2 };
  }
  if (w.t < b.until) return { gx: Math.sign(c.x - b.x || c.dir) * 100, gy: still ? 0 : clamp(c.y - b.y, -70, 70), k: 1.9, mode: 'flee', turn: 2.5, first: true };
  if (w.t > b.until + b.rest) { c.bolt = null; return null; }
  if (still) return fd < 34 ? (c.bolt = null) : { gx: 0, gy: 0, k: 0, mode: 'rest', first: true };
  if (c.g) { const o = slot('ball', c.slot ?? 0, Math.max(1, c.g.n), c.g.ang), x = c.g.x + o[0]! * 1.5 - c.x, y = c.g.y + o[1]! - c.y; return { gx: x, gy: y, k: clamp(Math.hypot(x, y) / 60, 0.3, 1), mode: 'roam', turn: 0.55, first: true }; }
  return { gx: c.dir * 80, gy: 0, k: 0.8, mode: 'roam', first: true };
}
// Nobody trembles: who has turned twice within a second and a half holds its heading for a while, whatever pulls at it.
function steady(w: any, c: any): boolean {
  const s = Math.abs(c.vx) > 4 ? Math.sign(c.vx) : 0;
  if (s && c.went && s !== c.went) { if (w.t - (c.turned ?? -9) < 1.5) c.held = w.t + 1.3; c.turned = w.t; }
  if (s) c.went = s; return c.held > w.t;
}
function meet(w: any, c: any, _dt: number, fd: number): Move | null {
  const held = steady(w, c);
  if (!c.scene && c.S.space === 'floor' && !c.on) return null;
  if (c.scene) { if (fd < Infinity && !c.scene.brave) { stop(w, c.scene); return null; } return c.move; }
  if (held) return { gx: c.went * 60, gy: 0, k: fd < Infinity ? 1.7 : 0.6, mode: fd < Infinity ? 'flee' : 'roam', first: true };
  if (fd < Infinity || c.bolt) { const m = dart(w, c, fd); if (m) return m; }
  if (c.g?.form === 'ball' && fd === Infinity && !c.S.loose) { const g = c.g, o = slot('ball', c.slot, Math.max(1, g.n), g.ang), gx = g.x + o[0]! * g.wide - c.x, gy = g.y + o[1]! * g.wide - c.y; return { gx, gy, k: clamp(Math.hypot(gx, gy) / 40, 0.5, 2.4), mode: 'ball', turn: 0.55, first: true }; }   // in the ball each swings round in a wide bow
  const tie = PARENT[c.sp];
  if (tie) {
    let m: any = null, md = tie[2]; for (const o of w.list) if (o.sp === tie[0]) { const d = Math.abs(o.x - c.x); if (d < md && o.on === c.on) { md = d; m = o; } }
    if (!m) return null; const under = c.sp === 'chick' && hawkOver(w, c), n = c.seed % 5, back = under ? 0 : tie[1] * (0.7 + n * 0.42), x = m.x - (c.side ??= c.seed % 2 ? 1 : -1) * back;
    if (under && md < 12) { if (!c.gone) saw(w, 'chicks hide under the hen'); c.gone = true; c.pose = ''; return { gx: 0, gy: 0, k: 0, mode: 'hide', first: true }; } c.gone = false;
    const off = Math.abs(x - c.x); if (off > (under ? 4 : c.beside ? 34 : 9)) { c.beside = false; return { gx: x - c.x, gy: m.y - c.y, k: clamp(off / 40, 0.35, 1.8), mode: 'roam', first: under }; }   // once there it stays until she is a good way off, or it would turn at every step
    c.beside = true; return Math.sin(c.ph * 0.4 + c.seed) > 0.3 ? { gx: 0, gy: 0, k: 0, mode: 'graze' } : null;
  }
  if (c.sp === 'hen' && hawkOver(w, c)) return { gx: 0, gy: 0, k: 0, mode: 'guard', first: true };
  return null;
}
export const meetsFor = (kinds: string[]) => Object.fromEntries(kinds.map((k) => [k, meet]));

// ---- a brain of their own: the bats hang under the roof of the cave by day, and stream out of its mouth at dusk; before morning they come home the same way
const DOOR = 1419 * 3;
export function bat(w: any, c: any, dt: number) {
  const h = w.hour ?? 21, i = c.seed % 28, out = within(h, [17, 6]), late = i * 0.35, S = c.S; c.ph += dt; c.bt -= dt; if (c.bt <= 0) c.bubble = ''; c.hunger = Math.min(1, (c.hunger ?? 0) + S.hungry * dt); if (c.in === undefined) { c.in = !out || i % 3 === 0; c.hung = c.in; c.wait = 4 + i; } c.z = 0; c.wait = (c.wait ?? 0) - dt; c.g = null;
  const perch = { x: 1205 * 3 + (c.seed % 97) / 97 * 600, y: 0 }; perch.y = ceiling(w, perch.x) + 8;
  if (c.scene) { const m = c.move; if (m) { c.vx += (Math.sign(m.gx) * S.v * m.k - c.vx) * dt * 5; c.vy += (Math.sign(m.gy) * S.v * m.k * 0.6 - c.vy) * dt * 5; c.x += c.vx * dt; c.y += c.vy * dt; c.dir = c.vx > 0 ? 1 : -1; c.mode = 'flee'; } return; }
  if (c.in) {
    if (c.hung) { c.x = perch.x; c.y = perch.y; c.vx = c.vy = 0; c.mode = 'hang'; c.pose = 'hang'; if (c.wait <= 0) { c.wait = 14 + w.rnd() * 26; if (w.rnd() < (out ? 0.8 : 0.25)) { c.hung = false; c.leave = out && !(w.storm > 0.5); c.pose = ''; } } return; }
    if (c.leave) { c.tx = DOOR; c.ty = groundY(w, DOOR) - 26 - i % 5 * 5; if (Math.abs(c.x - DOOR) < 22) { c.in = false; c.wait = 40 + late * 4 + w.rnd() * 60; if (near(w, c) && w.t > (vol(w).next.stream ?? 0)) { vol(w).next.stream = w.t + 60; saw(w, 'bats stream out of the cave'); } } }
    else { c.tx = perch.x; c.ty = perch.y; if (Math.hypot(c.tx - c.x, c.ty - c.y) < 12) { c.hung = true; return; } }
  } else if (!out || w.storm > 0.6 || c.wait < 0) { c.tx = DOOR + 6; c.ty = groundY(w, DOOR) - 30; if (Math.abs(c.x - DOOR) < 24) { c.in = true; c.leave = false; c.hung = false; } }
  else { // out over the slope and the plain, after the moths
    const f = c.hunger > 0.3 ? w.list.find((o: any) => o.sp === 'moth' && Math.hypot(o.x - c.x, o.y - c.y) < S.sense * 1.6) : null;
    if (f) { c.tx = f.x; c.ty = f.y; if (Math.hypot(f.x - c.x, f.y - c.y) < 13) eat(w, c, f); } else if (Math.hypot(c.tx - c.x, c.ty - c.y) < 40 || !c.tx || w.t > (c.turnAt ?? 0)) { c.turnAt = w.t + 3 + w.rnd() * 3; c.tx = clamp(c.x + (w.rnd() - 0.5) * 900, 2500, 4760); c.ty = 60 + w.rnd() * Math.max(40, groundY(w, c.tx) - 150); }
    if (f) c.mode = 'hunt';
  }
  const dx = steady(w, c) ? c.went * 200 : c.tx - c.x, dy = c.ty - c.y, l = Math.hypot(dx, dy) || 1, k = Math.min(1, dt * S.turn), v = S.v * (quiet(w) ? 0.6 : 1);
  c.vx += (dx / l * v + Math.sin(c.ph * 5 + c.seed) * 14 - c.vx) * k; c.vy += (dy / l * v + Math.cos(c.ph * 7 + c.seed) * 40 - c.vy) * k; c.x += c.vx * dt; c.y += c.vy * dt; if (Math.abs(c.vx) > 4) c.dir = c.vx > 0 ? 1 : -1; if (c.mode !== 'hunt' || Math.abs(dx) > 200) c.mode = 'roam';
  if (c.in) c.y = Math.max(c.y, ceiling(w, c.x) + 4); else c.y = clamp(c.y, 24, groundY(w, c.x) - 14);
}
