// Those on skates, those from the sauna who jump into the hole, and what people throw and let go: they need more than a round of stops, so they have minds of their own.
import { TAU, clamp, spr } from '../core.ts';
import { frameOf } from '../folk.ts';
import { type Dress, saw } from '../realm.ts';
import { DOOR, PLACES } from './north-folk.ts';
import { hourOf, iceY, kin, nw, people, puff, spray, told } from './north-life.ts';
import { HOLES, RINK } from './north-paint.ts';

type C2 = CanvasRenderingContext2D;
const SKATES: Dress[] = [{ coat: '#D9687A', head: 'scarf', headCol: '#F2D9A0', hair: '#5A3A1E', skin: '#E8B48C', skirt: true }, { coat: '#3FA7A0', head: 'hat', headCol: '#C8452F', hair: '#14142C', skin: '#8A5A40', legs: '#2B2F55' }, { coat: '#E89A3A', head: 'hood', hair: '#DCD2C4', skin: '#F2C9A5', legs: '#3E488B', size: 0.7 }];
const BATHERS: [Dress, string][] = [[{ coat: '#D9687A', hair: '#7A3420', skin: '#F2C9A5', head: 'bun' }, '#D9687A'], [{ coat: '#5F3D30', hair: '#14142C', skin: '#5F3D30' }, '#3FA7A0']];
const set = (c: any, what: string, secs: number) => { c.do = what; c.t = secs; }, tick = (c: any, dt: number) => { c.ph += dt; c.t -= dt; c.bt -= dt; if (c.bt <= 0) c.bubble = ''; c.z = 0; }, cry = (c: any, s: string, secs = 1.4) => { c.bubble = s; c.bt = secs; };
const HOLE = HOLES[2]! * 3, L = RINK[0] * 3 + 24, R = RINK[1] * 3 - 16, BENCH = DOOR.sauna + 26;

export function skater(w: any, c: any, dt: number) {
  tick(c, dt); const Y = iceY(w), h = hourOf(w) + (c.seed % 40) / 40, open = h > 8 && h < 22.5; if (!c.dress) { c.no = kin(w, c.sp).indexOf(c) % 3; c.dress = SKATES[c.no]!; c.back = 8 + c.no * 5; c.way = 0; if (open) { c.x = L + w.rnd() * (R - L); set(c, 'glide', 0); } else { c.x = DOOR.tent3; set(c, 'in', 0); } c.tx = c.x; }
  c.y = Y - c.back; c.vy = 0; const small = (c.dress.size ?? 1) < 1, V = c.S.v * (small ? 0.85 : 1) * (w.calm ? 0.5 : 1);
  const ride = (to: number, v: number, k: number) => { const d = to - c.x; c.vx += (Math.sign(d) * Math.min(v, Math.abs(d) * 1.4 + 6) - c.vx) * Math.min(1, dt * k); c.x += c.vx * dt; c.way += Math.abs(c.vx) * dt; if (Math.abs(c.vx) > 4) c.dir = c.vx > 0 ? 1 : -1; return Math.abs(d); };
  const rush = w.scare.some((s: any) => Math.hypot(s.x - c.x, s.y - c.y) < s.r); if (rush && c.do !== 'in' && c.do !== 'fall') { ride(c.x + (c.x > (L + R) / 2 ? 90 : -90), V * 1.4, 3); c.x = clamp(c.x, L - 40, R + 40); c.mode = 'flee'; if (!c.bubble) cry(c, '!'); return; }
  if ((w.rain ?? 0) > 0.5 || !open) { if (c.do === 'in') { c.gone = true; c.vx = 0; return; } c.mode = 'walk'; if (ride(DOOR.tent3, 30, 5) < 6) set(c, 'in', 0); return; }
  if (c.do === 'in') { c.gone = false; set(c, 'glide', 9); c.tx = L + 40; }
  switch (c.do) {
    case 'spin': c.vx *= Math.exp(-dt * 3); c.x += c.vx * dt; c.dir = Math.floor(c.ph * 9) % 2 ? 1 : -1; c.mode = 'dance'; if (c.t < 0) { set(c, 'glide', 0); cry(c, '♪'); } return;
    case 'fall': c.vx *= Math.exp(-dt * 1.6); c.x = clamp(c.x + c.vx * dt, L, R); c.mode = c.t > 1.4 ? 'fall' : 'sit'; if (c.t < 0) { set(c, 'glide', 0); const o = c.helps; if (o) { cry(o, '♥'); saw(w, 'one skater helps another up'); c.helps = null; } } return;
    case 'rest': c.vx = 0; c.mode = 'look'; if (c.t < 0) set(c, 'glide', 0); return;
    case 'pair': { const o = c.mate; if (!o || o.mate !== c || c.t < 0) { c.mate = null; set(c, 'glide', 0); return; } c.back += (o.back - 1 - c.back) * dt; ride(o.x - 15 * o.dir, V * 1.8, 6); c.dir = o.dir; c.mode = 'skate'; return; }
  }
  c.mode = 'skate'; if (ride(c.tx, V, 1.8) < 12 || c.t < 0) {
    const q = w.rnd(), o = kin(w, c.sp).find((k: any) => k !== c && !k.gone && Math.abs(k.x - c.x) < 60 && k.do === 'glide'); puff(w, c.x + c.dir * 6, c.y, 4, '#DCE2F0', { up: 16, fall: 120, wide: 9, life: 0.5 });
    if (q < 0.17) { set(c, 'spin', 1.8 + w.rnd() * 1.6); saw(w, 'a skater spins'); return; } if (q < (small ? 0.32 : 0.21)) { set(c, 'fall', 2.8); c.vx = c.dir * 60; cry(c, '!'); puff(w, c.x, c.y, 8, '#DCE2F0', { up: 24, fall: 140, wide: 16, life: 0.7 }); saw(w, 'a skater falls'); if (o) { c.helps = o; o.tx = c.x + c.dir * 34; o.t = 6; } return; } if (q < 0.27) { set(c, 'rest', 2 + w.rnd() * 3); return; }
    if (o && q < 0.5) { c.mate = o; o.mate = c; set(c, 'pair', 9); o.tx = o.x < (L + R) / 2 ? R : L; o.t = 9; saw(w, 'two skate hand in hand'); return; }
    c.tx = c.x < (L + R) / 2 ? R - w.rnd() * 60 : L + w.rnd() * 60; c.t = 9; if (c.mate && c.mate.mate === c && c.do === 'glide') c.t = 9;
  }
}

// ---- out of the steam, into the hole, and back
export function bather(w: any, c: any, dt: number) {
  tick(c, dt); const Y = iceY(w); if (!c.dress) { c.no = kin(w, c.sp).indexOf(c) % 2; c.dress = BATHERS[c.no]![0]; c.trunks = BATHERS[c.no]![1]; c.x = DOOR.sauna; c.back = 10; set(c, 'steam', 4 + c.no * 11 + w.rnd() * 6); }
  const h = hourOf(w), shut = h > 1 && h < 9 || (w.rain ?? 0) > 0.4, run = (to: number, v: number) => { const d = to - c.x; c.vx = Math.abs(d) < 3 ? 0 : Math.sign(d) * v; c.x += clamp(c.vx * dt, -Math.abs(d), Math.abs(d)); if (c.vx) c.dir = Math.sign(c.vx); c.y = Y - c.back; c.mode = 'run'; return Math.abs(d) < 4; }; c.vy = 0;
  if (c.do !== 'steam' && c.do !== 'dip' && w.dice() < dt * 7) puff(w, c.x + (w.dice() - 0.5) * 8, c.y - 26, 1, '#AEBEE2', { up: 15, wide: 5, life: 1.7, r: 2 });
  switch (c.do) {
    case 'steam': c.gone = true; c.vx = 0; c.x = DOOR.sauna; c.y = Y - c.back; c.mode = 'rest'; if (c.t < 0) { if (shut) c.t = 20; else { c.gone = false; set(c, w.rnd() < 0.62 ? 'out' : 'bench', 14); } } return;
    case 'bench': if (Math.abs(c.x - BENCH - c.no * 17) > 4 && c.t > 8) { run(BENCH + c.no * 17, 26); c.mode = 'walk'; return; } c.vx = 0; c.mode = 'sit'; if (!c.bubble && w.rnd() < dt * 0.1) cry(c, '♪'); if (c.t < 0) set(c, 'back', 20); return;
    case 'out': { const busy = kin(w, c.sp).some((o: any) => o !== c && (o.do === 'dip' || o.do === 'leap')), to = HOLE - 26 - (busy ? 18 : 0); if (run(to, c.S.v)) { if (busy) { c.mode = 'dance'; c.vx = 0; } else { set(c, 'leap', 0.6); c.x0 = c.x; saw(w, 'someone jumps into the ice hole'); } } return; }
    case 'leap': { const u = clamp(1 - c.t / 0.6, 0, 1); c.x = c.x0 + (HOLE - c.x0) * u; c.y = Y - c.back - Math.sin(u * Math.PI) * 26 + u * 14; c.dir = 1; c.vx = 40; c.mode = 'jump'; if (u >= 1) { set(c, 'dip', 3 + w.rnd() * 4); spray(w, c.x, Y, 22); cry(c, '!!', 1.6); for (const p of people(w)) if (p !== c && Math.abs(p.x - c.x) < 130 && !p.bubble && w.rnd() < 0.5) cry(p, '♪'); } return; }
    case 'dip': c.x = HOLE; c.y = Y + 26 + Math.sin(c.ph * 3) * 1.5; c.vx = 0; c.mode = 'dip'; if (w.dice() < dt * 2) c.dir = -c.dir; if (w.dice() < dt * 3) spray(w, c.x, Y, 1); if (c.t < 0) { spray(w, c.x, Y, 9); c.x = HOLE - 16; set(c, 'back', 20); } return;
    default: if (run(DOOR.sauna, c.S.v * 1.15) || c.t < 0) { set(c, 'steam', 14 + w.rnd() * 22); told(w, 'back into the steam'); }
  }
}

const NO: Record<string, string> = { skate: 'walk', fall: 'sleep', dip: 'stand', look: 'look', dance: 'dance', flee: 'run', jump: 'run' };
export function person(c2: C2, c: any, _t: number, w: any) {
  if (c.gone || !c.dress) return; const skates = c.sp === 'skater', far = skates && (c.mode === 'skate' || c.mode === 'walk'), ph = far ? [0, 0, 2, 2][Math.floor(c.way / 19) % 4]! / 7 + 0.01 : c.ph, { rows, pal } = frameOf(c.dress, NO[c.mode] ?? c.mode, ph), col = skates ? pal : (c.look ??= { ...pal, b: c.dress.skin, a: c.dress.skin, l: c.no === 0 ? c.dress.skin : c.trunks, L: c.no === 0 ? c.dress.skin : c.trunks }), y = c.y - rows.length;
  if (c.mode === 'dip') { spr(c2, rows.slice(0, 14), col, c.x, iceY(w) - 5 + Math.sin(c.ph * 3) * 1.5, c.dir, 2); return; }
  spr(c2, rows, col, c.x, y - (skates ? 2 : 0), c.dir, 2);
  if (skates && c.mode !== 'fall' && c.mode !== 'sit') { c2.fillStyle = '#E9F4FA'; c2.fillRect(Math.round(c.x / 2) * 2 - 6, Math.round(c.y) - 2, 14, 2); }
}

// ---- snowballs, a balloon that measures the air, and hands that throw grain
interface Ball { x: number; y: number; vx: number; vy: number; to: any }
export function toys(w: any, dt: number) {
  const N = nw(w) as any, Y = iceY(w), balls: Ball[] = N.balls ??= [], kids = people(w).filter((p: any) => p.sp === 'child' && p.mode === 'play' && Math.abs(p.x - PLACES.SNOWMAN) > 40);
  for (const a of kids) if (w.rnd() < dt * 0.35) { const b = kids.find((o: any) => o !== a && Math.abs(o.x - a.x) > 24 && Math.abs(o.x - a.x) < 190); if (b) { const s = 0.75; a.dir = b.x > a.x ? 1 : -1; balls.push({ x: a.x, y: a.y - 14, vx: (b.x - a.x) / s, vy: -150, to: b }); } }
  for (const b of balls) { b.vy += 400 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.vy > 0 && Math.abs(b.x - b.to.x) < 9 && b.y > b.to.y - 26 || b.y > Y - 6) { if (b.y <= Y - 6) { cry(b.to, w.rnd() < 0.5 ? '!' : '♪', 1); saw(w, 'a snowball hits'); } puff(w, b.x, b.y, 7, '#F1F3FA', { up: 26, fall: 180, wide: 13, life: 0.6 }); b.to = null; } } N.balls = balls.filter((b) => b.to);
  const s = people(w).find((p: any) => p.mode === 'balloon'), o = N.probe; if (s && !o) N.probe = { x: s.x + s.dir * 12, y: s.y - 26, held: 7, s }; else if (o) { if (o.held > 0) { o.held -= dt; o.x = o.s.x + o.s.dir * 12; o.y = o.s.y - 30 + Math.sin(w.t * 2) * 2; if (o.held <= 0 || o.s.mode !== 'balloon') { o.held = 0; saw(w, 'a weather balloon goes up'); } } else { o.y -= 17 * dt; o.x += (6 + Math.sin(w.t * 0.7) * 5) * dt; if (o.y < -40) N.probe = null; } }
}
export function toysOver(c: C2, w: any, t: number) {
  const N = nw(w) as any; c.fillStyle = '#F1F3FA'; for (const b of N.balls ?? []) c.fillRect(Math.round(b.x / 2) * 2 - 2, Math.round(b.y / 2) * 2 - 2, 4, 4);
  const o = N.probe; if (o) { const x = Math.round(o.x / 2) * 2, y = Math.round(o.y / 2) * 2; for (const [w2, j] of [[6, -9], [10, -8], [12, -7], [14, -6], [14, -5], [14, -4], [12, -3], [10, -2], [6, -1], [2, 0]] as const) { c.fillStyle = '#E9ECF7'; c.fillRect(x - w2 / 2, y + j * 2, w2, 2); c.fillStyle = '#8496CC'; c.fillRect(x + w2 / 2 - 2, y + j * 2, 2, 2); } c.fillStyle = '#5C6AAE'; c.fillRect(x, y + 2, 1, 13); c.fillStyle = Math.sin(t * 5) > 0.6 ? '#FFE093' : '#C8452F'; c.fillRect(x - 3, y + 14, 6, 5); }
}
export const ACTS: Record<string, (c: C2, q: any, t: number) => void> = {
  chop(c, q) { const u = q.ph * 1.0 % 1; if (u > 0.5) for (let i = 0; i < 4; i++) { const k = (u - 0.5) * 2; c.fillStyle = i % 2 ? '#C9A272' : '#8A5A40'; c.fillRect(Math.round(q.x + q.dir * (15 + (i - 1.5) * 9 * k)), Math.round(q.y - 6 - Math.sin(k * Math.PI) * (8 + i * 3)), 3, 2); } c.fillStyle = '#6A4040'; c.fillRect(Math.round(q.x + q.dir * 17) - 5, Math.round(q.y - 2), 10, 10); c.fillStyle = '#C9A272'; c.fillRect(Math.round(q.x + q.dir * 17) - 5, Math.round(q.y - 4), 10, 3); },
  hammer(c, q) { const u = q.ph * 1.0 % 1; if (u > 0.5 && u < 0.68) { c.fillStyle = '#FFE093'; for (let i = 0; i < 3; i++) c.fillRect(Math.round(q.x + q.dir * (16 + i * 3)), Math.round(q.y - 6 - (i % 2) * 5 - u * 4), 2, 2); } },
  feed(c, q) { for (let i = 0; i < 6; i++) { const u = (q.ph * 0.9 + i / 6) % 1; c.fillStyle = i % 2 ? '#E8C547' : '#F2D9A0'; c.fillRect(Math.round(q.x + q.dir * (8 + u * 22 + i)), Math.round(q.y - 12 - Math.sin(u * 2.4) * 7 + u * u * 24), 2, 2); } },
  balloon() { /* what is held is drawn with the other toys */ },
};
export const PEOPLE = { skater: { body: 'person', brain: 'n_skater', person: true, space: 'floor', mind: 3, v: 72, r: 14, min: 3, at: [[L, R]], dot: '#3FA7A0' }, bather: { body: 'person', brain: 'n_bather', person: true, space: 'floor', mind: 3, v: 78, r: 14, min: 2, at: [[DOOR.sauna - 6, DOOR.sauna + 6]], dot: '#F2C9A5' } };
export const LOADS: Record<string, { rows: string[]; pal: Record<string, string> }> = {
  loaf: { rows: ['.bbbb.', 'blblbb', 'bbbbbd'], pal: { b: '#D98A3A', l: '#FFD98A', d: '#8A5A2B' } }, log: { rows: ['.bbbbbbb.', 'cbbdbbbbb', '.ddddddd.'], pal: { b: '#8A5A40', c: '#E3C49A', d: '#5A3A3E' } }, fish: { rows: ['f...ff..', 'ff.ffffe', 'f...ff..'], pal: { f: '#AEC4E2', e: '#14142C' } }, basket: { rows: ['.lblb.', 'wwwwww', '.wwww.'], pal: { l: '#FFD98A', b: '#D98A3A', w: '#8A5A40' } } };
void TAU;
