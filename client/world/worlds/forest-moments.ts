// Glow forest, the big moments and the weather: the fireflies find one beat, mist rises and the spores glow, seeds sail through the wood by day, lights on leaves are set on the water; rare, the great stag; and the storm. And what goes on each tick: the swing, the small folk who hide from the wanderer and then follow.
import { G, clamp, h2 } from '../core.ts';
import { saw, type Moment } from '../realm.ts';
import { art } from './forest-cast.ts';
import { col, dark, hourOf, rows } from './forest-draw.ts';
import { ring } from './forest-life.ts';
import { R, lane, lay } from './forest-paint.ts';
import { inBrook, inPond, inStream, level } from './forest-places.ts';
import { dab, glow, stamp } from './islands-view.ts';

type W = any; type A = any;
const X = (c: number) => c * 3, ease = (u: number): number => { const v = clamp(u, 0, 1); return v * v * (3 - 2 * v); };
const inOut = (t: number, secs: number, by: number): number => ease(t / by) * ease((secs - t) / by), late = (w: W): boolean => dark(hourOf(w)) > 0.6, dry = (w: W): boolean => !(w.storm > 0.1);
const near = (w: W, l: number[]): number => l.reduce((p, q) => (Math.abs(q - w.cam - w.W / 2) < Math.abs(p - w.cam - w.W / 2) ? q : p));
const GLADE = [330, 480, 912, 1040, 1206, 1335].map(X), SHORE = [288, 566, 1332].map(X);   // where people come together: firm ground
const gather = (w: W, x: number, secs: number, look: number, not: string[] = []): void => { w.gather = { x, on: 'ground', look, until: w.t + secs, not: ['baker', 'wanderer', ...not] }; };
const SEED = [['.w.w.', 'w.w.w', '.www.', '..w..', '..w..', '..k..'], ['w.w..', '.w.w.', '.ww..', '..w..', '..w..', '..k..']], LEAFS = [['gg.', '.gg'], ['.y.', 'yy.'], ['p..', 'pp.']], LOOSE = { w: '#E9F6E4', k: '#8A5530', g: '#5CBF7A', y: '#E8C860', p: '#F27FBC' };
const BOAT = ['...f...', '...F...', 'g..F..g', 'gggGggg', '.GGGGG.'], BOATS = { f: '#FFFBE0', F: '#FFB24A', g: '#7CE8BE', G: '#1C8478' };
const GREAT = { k: '#0C2B33', b: '#8FE0C2', d: '#4FA893', h: '#FFFFFF', w: '#E6FFF2', e: '#FFFFFF', n: '#1C5A5C' };

const STAG = 78, stagAt = (w: W, m: A): [number, number, boolean] => {   // in from one side, a long stand in the middle, and out at the other
  const go = (STAG - 16) / 2, u = m.t < go ? m.t / go * 0.5 : m.t < go + 16 ? 0.5 : 0.5 + (m.t - go - 16) / go * 0.5, x = m.from + (w.W + 440) * (m.dir > 0 ? u : 1 - u) - 220; return [x, lane(lay(rows(w)), clamp(x / G, 0, 1599), 0) * G + 8, m.t >= go && m.t < go + 16]; };
const place = (w: W, l: A, t: number): [number, number] => (l.k === 0 ? inPond(w, clamp(l.u * (0.5 + t / 90) + Math.sin(t * 0.1 + l.a) * 0.1, -0.95, 0.95), l.v) : l.k === 1 ? inStream(w, Math.min(1.2, l.v + t * 0.013), l.u * 0.9 + Math.sin(t * 0.2 + l.a) * 0.08) : inBrook(w, Math.min(1.2, l.v + t * 0.015), l.u * 0.8));

export const moments: Moment[] = [
  { id: 'beat', every: [170, 320], first: 45, secs: 46, can: (w) => late(w) && dry(w), start(w, m) { m.x = near(w, GLADE); w.beatAt = 0; saw(w, 'the fireflies find one beat'); }, step(w, m, dt) { w.beat = inOut(m.t, 46, 9); w.beatAt += dt * 0.5; if (m.t > 14 && !m.hi) { m.hi = true; gather(w, m.x, 22, 1, ['fisher', 'miner', 'seller']); } }, end(w) { w.beat = 0; }, front(c, w, m) {   // more of them come up out of the moss, and the light runs through them in waves
    const g = col(R.lamp[3]!), l = lay(rows(w)); for (let i = 0; i < 84; i++) { const x = ((h2(i, 1, 91) * 4800 - w.cam) % 4800 + 4800) % 4800; if (i % 3 && x > w.W) continue; const sx = i % 3 ? x : h2(i, 2, 91) * w.W, here = clamp((m.t - 4 - h2(i, 3, 91) * 16) / 4, 0, 1) * clamp((44 - m.t - h2(i, 3, 91) * 4) / 4, 0, 1); if (here <= 0) continue; const up = ease((m.t - 4) / 30) * h2(i, 4, 91), y = (l.hz + 22 + h2(i, 5, 91) * (l.h - l.hz - 34)) * G - up * w.H * 0.42 + Math.sin(m.t * 0.8 + i) * 9, px = sx + Math.sin(m.t * 0.5 + i * 2) * 16, on = Math.max(0, Math.sin((w.beatAt - Math.abs(px - w.W / 2) / 4200) * Math.PI * 2)) ** 1.5; c.globalAlpha = here * (0.25 + 0.75 * on); if (on > 0.25) glow(c, px, y, 32, '#D8FF8A', on * 0.9); c.fillStyle = on > 0.4 ? '#FFFBE0' : g; dab(c, px, y); } c.globalAlpha = 1;
  } },
  { id: 'mist', every: [200, 380], first: 110, secs: 64, can: dry, start(w, m) { m.x = w.cam + w.W / 2; saw(w, 'mist rises and the spores glow'); }, step(w, m) { w.fog = inOut(m.t, 64, 14); }, end(w) { w.fog = 0; }, front(c, w, m) {   // the caps let go of their spores, all in one breath
    const l = lay(rows(w)), a = clamp((m.t - 10) / 8, 0, 1) * clamp((60 - m.t) / 10, 0, 1); if (a <= 0) return;
    for (const o of l.caps) { if (o.z < 4 || Math.abs(o.x * G - w.cam - w.W / 2) > w.W / 2 + 150) continue; const n = Math.round(3 + o.w / 12); c.fillStyle = col(o.k ? R.pink[5]! : R.teal[5]!); for (let i = 0; i < n; i++) { const u = (m.t * (0.05 + h2(i, o.x, 1) * 0.05) + h2(i, o.x, 2)) % 1, s = (h2(i, o.x, 3) - 0.5) * o.w; c.globalAlpha = a * Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(m.t * 2 + i)); dab(c, (o.x + s + Math.sin(u * 7 + i) * 5) * G - w.cam, (o.y - 4 - u * 74) * G); } } c.globalAlpha = 1;
  } },
  { id: 'seeds', every: [160, 300], first: 60, secs: 26, can: (w) => !late(w) && dry(w), start(w, m) {   // a wind goes through the wood and takes the seeds along
    m.x = w.cam; m.bits = []; for (let i = 0; i < 28; i++) { const s = i % 5 < 3; m.bits.push({ rows: s ? SEED[i % 2] : LEAFS[i % 3], s, x: w.cam - 60 - w.dice() * 500, y: w.H * (0.08 + w.dice() * 0.6), late: w.dice() * 13, v: (s ? 70 : 130) + w.dice() * 70, a: w.dice() * 6, up: 14 + w.dice() * 34, big: 2 + (i % 4 === 0 ? 1 : 0) }); }
    saw(w, 'seeds sail through the wood'); for (const o of w.list) if (o.sp === 'child' && !o.gone && Math.abs(o.x - w.cam - w.W / 2) < w.W * 0.7) { o.bubble = '!'; o.bt = 2; }
  }, step(w, m, dt) { w.gust = inOut(m.t, 26, 7); for (const b of m.bits) { if (m.t < b.late) continue; b.a += dt * 1.8; b.x += b.v * (0.45 + w.gust) * dt * w.W / 700; b.y += (Math.sin(b.a) * b.up + 3) * dt; } }, end(w) { w.gust = 0; }, back(c, w, m) {   // and for as long as it blows the crowns open, and the sun comes in
    const a = inOut(m.t, 26, 8) * (1 - dark(hourOf(w))); if (a <= 0) return; c.fillStyle = col(R.lamp[3]!); for (let i = 0; i < 5; i++) { const n = w.W + 300, x0 = ((h2(i, 1, 61) * n * 1.3 - w.cam * 0.4) % n + n) % n - 60, wide = 9 + h2(i, 2, 61) * 16; c.globalAlpha = a * (0.09 + 0.05 * Math.sin(m.t * 0.7 + i * 2)); for (let y = 0; y < w.H * 0.8; y += G * 2) dab(c, x0 - y * 0.42, y, Math.round(wide + y / 90), 2); } c.globalAlpha = 1;
  }, front(c, w, m) { for (const b of m.bits) { if (m.t < b.late || b.x < w.cam - 20 || b.x > w.cam + w.W + 20) continue; stamp(c, `loose${b.rows.join('')}`, b.rows, LOOSE, b.x - w.cam, b.y, b.s || Math.cos(b.a * 2) > 0 ? 1 : -1, b.big); } } },
  { id: 'lights', every: [220, 400], first: 150, secs: 76, can: (w) => late(w) && dry(w), start(w, m) {   // each water has its lights: they are set down at the bank and go with the stream
    m.x = near(w, SHORE); m.l = []; for (const [k, n] of [[0, 6], [1, 6], [2, 3]]) for (let i = 0; i < n!; i++) m.l.push({ k, late: 5 + i * 5 + w.dice() * 2, u: (w.dice() - 0.5) * 1.3, v: k === 0 ? w.dice() * 1.2 - 0.6 : 0.3 + w.dice() * 0.1, a: w.dice() * 6 });
    gather(w, m.x, 58, m.x > 1500 ? 1 : -1); saw(w, 'lights are set on the water');
  }, step(w, m) { for (const l of m.l) if (!l.in && m.t > l.late) { l.in = true; const [x, y] = place(w, l, 0); ring(w, x, y + 6); } }, front(c, w, m) {
    const gone = ease((76 - m.t) / 10); for (const l of m.l) { const t = m.t - l.late; if (t < 0) continue; const [x, y] = place(w, l, t); if (x < w.cam - 30 || x > w.cam + w.W + 30) continue; c.globalAlpha = Math.min(1, t) * gone; glow(c, x - w.cam, y - 3, 34, '#FFB24A', 0.55 + Math.sin(m.t * 6 + l.a) * 0.1); stamp(c, 'boat', BOAT, BOATS, x - w.cam, y + Math.sin(m.t * 1.4 + l.a), 1, 2); c.fillStyle = '#FFB24A'; c.globalAlpha *= 0.5; for (let i = 0; i < 4; i++) dab(c, x - w.cam + Math.sin(m.t * 3 + i + l.a) * 3, y + 7 + i * G * 1.6, 2 - (i >> 1), 1); } c.globalAlpha = 1;
  } },
  { id: 'storm', every: [420, 800], first: 300, secs: 3, start(w, m) { m.x = w.cam + w.W / 2; (w.air0 ??= { till: 0, bolt: 0 }).till = w.t + 80; saw(w, 'rain comes through the crowns'); } },
  { id: 'greatstag', every: [800, 1500], first: 380, secs: STAG, rare: true, can: dry, start(w, m) { m.dir = w.dice() < 0.5 ? 1 : -1; m.from = w.cam; m.steps = []; gather(w, near(w, GLADE), STAG - 12, 1); saw(w, 'the great stag walks through, and all fall silent'); }, step(w, m) {
    const [x, y, stands] = stagAt(w, m); m.x = x; w.hush = inOut(m.t, STAG, 6); if (w.gather) w.gather.look = x > w.gather.x ? 1 : -1; if (!stands && m.t - (m.last ?? 0) > 0.55) { m.last = m.t; m.steps.push({ x: x + (w.dice() - 0.5) * 60, y: y + w.dice() * 12, t: m.t, k: w.dice() }); if (m.steps.length > 60) m.steps.shift(); }
  }, end(w) { w.hush = 0; }, back(c, w, m) {
    const [x, y, stands] = stagAt(w, m), px = w.W < 700 ? 3 : 4, a = inOut(m.t, STAG, 3);
    for (const s of m.steps) { const q = m.t - s.t, up = Math.min(1, q * 1.4), life = clamp(1 - (q - 14) / 10, 0, 1); if (!life) continue; c.globalAlpha = life; glow(c, s.x - w.cam, s.y - 6, 20, col(R.teal[4]!), 0.6 * up); c.fillStyle = col(s.k < 0.5 ? R.teal[4]! : R.pink[4]!); dab(c, s.x - w.cam, s.y - up * (5 + s.k * 7), 1, 1 + Math.round(up * 2 + s.k * 2)); dab(c, s.x - w.cam - G, s.y - up * (6 + s.k * 7), 3, 1); }   // where it sets its foot, something grows
    c.globalAlpha = a; for (const [r, q] of [[250, 0.5], [150, 0.7]]) glow(c, x - w.cam, y - 17 * px, r!, col(R.teal[4]!), q!); const f = stands ? art['stag.still']! : art.stag!, i = stands ? 0 : Math.floor(m.t * 3.4) % f.length; stamp(c, `great${stands}${i}`, f[i]!, GREAT, x - w.cam, y - f[i]!.length * px / 2, m.dir, px);
    c.fillStyle = col(R.teal[5]!); for (let k = 0; k < 22; k++) { const u = (m.t * 0.13 + h2(k, 1, 77)) % 1; c.globalAlpha = a * Math.sin(u * Math.PI); dab(c, x - w.cam + (h2(k, 2, 77) - 0.5) * 42 * px - m.dir * u * 26, y - (4 + h2(k, 3, 77) * 26 + u * 14) * px); } c.globalAlpha = 1;
  } },
];

// ---- once a tick
const MANY = 4;   // how many follow the wanderer at most
export function stage(w: W, dt: number): void {
  const q = (w.air0 ??= { till: 0, bolt: 0 }); w.gust ??= 0; w.fog ??= 0; w.hush ??= 0;
  const goal = w.t < q.till && !w.calm ? 1 : 0; w.storm = clamp((w.storm ?? 0) + clamp(goal - (w.storm ?? 0), -dt / 9, dt / 9), 0, 1);
  if (w.storm > 0.6 && w.t > q.bolt) { q.bolt = w.t + 8 + w.dice() * 10; w.bolt = { a: 1 }; } if (w.bolt) w.bolt.a = Math.max(0, w.bolt.a - dt * 1.4);
  let big: A = null; const small: A[] = [];
  for (const o of w.list) {
    if (!o.S.folk || o.gone) continue; if (o.sp === 'wanderer') big = o; else if (!o.rides && !o.via) small.push(o);
    if (o.mode === 'swing') { o.swing ??= o.x; const foot = level('ground').y(w, o.swing), a = Math.sin(w.t * 1.7 + o.seed) * 0.42; o.top = Math.round(w.H * 0.29); const len = foot - o.top - 22; o.x = o.swing + Math.sin(a) * len * 0.5; o.y = foot - 22 - (1 - Math.cos(a)) * len * 0.6; o.dir = 1; o.scene = 'swing'; } else if (o.swing !== undefined) { o.x = o.swing; o.swing = undefined; o.scene = null; }   // scene: the swing holds it, not the road
  }
  // The wanderer is as tall as a house to them. They crouch under their hats and are mushrooms; when it has gone by, the bold ones go after it, on tiptoe, and are mushrooms again as soon as it turns round.
  if (!big || big.rides) return; let n = 0;
  for (const o of small) {
    const dx = o.x - big.x, d = Math.abs(dx), sees = big.dir === Math.sign(dx);
    if (o.act?.k === 'follow') {
      if (o.on !== big.on || d > 520 || w.t > o.act.until - 0.1 || big.act?.k === 'flee') { o.act = null; o.task = null; o.shy = w.t + 50; continue; }
      n++; if (sees && d < 260) { o.act = { k: 'hide', until: w.t + 3.5, x: big.x, again: o.act.until }; continue; }
      const x = big.x - big.dir * (70 + n * 24), go = clamp((x - o.x) * 1.5, -46, 46); if (Math.abs(x - o.x) > 6) { o.x += go * dt; o.vx = go; o.dir = Math.sign(go) || 1; o.moves = true; o.y = level(o.on).y(w, o.x) - 8; } continue;
    }
    if (o.act?.k === 'hide') {
      if (sees && d < 200) o.act.until = Math.max(o.act.until, w.t + 1);
      if (w.t > o.act.until - 0.1) { const on = o.act.again ?? w.t + 22; if (o.on === big.on && n < MANY && w.t < on && (o.act.again || o.sp === 'child' || o.seed % 3 === 0)) { o.act = { k: 'follow', until: on, x: big.x }; n++; saw(w, 'the small folk follow the wanderer'); } else { o.act = null; o.shy = w.t + 40; } } continue;
    }
    if (d < 230 && Math.abs(o.y - big.y) < 120 && !(w.t < (o.shy ?? 0)) && !(w.gather && w.t < w.gather.until) && o.act?.k !== 'flee' && !o.dress?.chair) { o.act = { k: 'hide', until: w.t + 3 + w.rnd() * 3, x: big.x }; o.bubble = '!'; o.bt = 0.8; o.shy = w.t + 1; saw(w, 'the small folk hide from the wanderer'); }
  }
}
