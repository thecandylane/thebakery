// Sky islands, the big moments and the weather: a gust that takes hats and washing, birds that set off for the south, lanterns at night, an island that drifts by and is greeted; and the storm.
import { G, clamp, h2 } from '../core.ts';
import { saw, type Moment } from '../realm.ts';
import { art, pal } from './islands-cast.ts';
import { dark, hourOf, view } from './islands-draw.ts';
import { DRIFT, R, WHEAT } from './islands-paint.ts';
import { level } from './islands-places.ts';
import { dab, glow, stamp } from './islands-view.ts';

type C = CanvasRenderingContext2D; type W = any; type A = any;
const ease = (u: number): number => { const v = clamp(u, 0, 1); return v * v * (3 - 2 * v); };
const day = (w: W): boolean => { const h = hourOf(w); return h > 6 && h < 19.8; };
const col = (i: number): string => view.pal[i] ?? '#000000';
const gather = (w: W, x: number, secs: number): void => { w.gather = { x, on: 'ground', look: 1, until: w.t + secs, not: ['baker', 'shepherd', 'dairy', 'painter', 'wanderer', 'kiter', 'fisher', 'light'] }; };   // who lives on an island apart looks up from there
const PLAZA = [2360, 3010, 3700, 4080, 4440], plaza = (w: W): number => PLAZA.reduce((p, q) => (Math.abs(q - w.cam - w.W / 2) < Math.abs(p - w.cam - w.W / 2) ? q : p));   // where people come together: the middle of an island, never a bridge
const HAT = [['.kkk..', 'krrrk.', 'krrrkk', 'kkkkkk'], ['..kk..', '.kyyk.', 'kyyyyk', 'kkkkkk']], CLOTH = [['wwww.', 'wwwww', '.wwww'], ['rrr..', 'rrrrr', '.rr.r'], ['bbbb.', '.bbbb', '.b..b']], LEAF = [['gg.', '.gg'], ['.y.', 'yy.']];
const LOOSE: Record<string, string> = { k: '#3B2040', r: '#C94A4A', y: '#E8C860', w: '#F2E6D8', b: '#4E7F8C', g: '#7A9A5C' };

export const moments: Moment[] = [
  { id: 'gust', every: [150, 280], first: 50, secs: 10, can: (w) => !(w.storm > 0.1), start(w, m) {
    m.dir = 1; const x = w.cam + w.W / 2; m.x = w.cam; m.bits = [];
    const add = (rows: string[], bx: number, by: number, late: number, big = 2): void => { m.bits.push({ rows, x: bx, y: by, late, v: 230 + w.dice() * 160, a: w.dice() * 6, up: 30 + w.dice() * 70, big }); };
    for (const o of w.list) if ((o.trade || o.S.folk) && Math.abs(o.x - x) < w.W * 0.6 && o.y < w.H && w.dice() < 0.5) { add(HAT[m.bits.length % 2]!, o.x, o.y - 22, 1.6 + w.dice() * 1.4); o.chase = 6; }
    const ly = level('ground').y(w, 2928) - 36; for (let i = (w.wash?.length ?? 3); i > 1; i--) { add(CLOTH[i % 3]!, 2900 + i * 14, ly, 2 + w.dice(), 3); w.wash?.pop(); } if (w.wash) saw(w, 'the gust takes the washing');
    for (let i = 0; i < 45; i++) add(LEAF[i % 2]!, w.cam - 500 + w.dice() * (w.W + 300), w.H * (0.1 + w.dice() * 0.62), w.dice() * 4, 2 + (i & 1));
    for (const g of w.groups ?? []) g.t = 0;
  }, step(w, m, dt) { w.gust = Math.sin(clamp(m.t / 10, 0, 1) * Math.PI) ** 0.6; for (const b of m.bits) { if (m.t < b.late) continue; b.a += dt * 4; b.x += b.v * w.gust * dt; b.y += (Math.sin(b.a) * b.up - 14) * dt; } },
  end(w) { w.gust = 0; }, front(c, w, m) {
    for (const b of m.bits) { if (m.t < b.late || b.x < w.cam - 40 || b.x > w.cam + w.W + 40) continue; const f = Math.cos(b.a * 1.4); stamp(c, `bit${b.rows.join('')}`, b.rows, LOOSE, b.x - w.cam, b.y, f > 0 ? 1 : -1, b.big, 'g'); }
    c.fillStyle = col(R.cloud[5]!); for (let i = 0; i < 16; i++) { const u = (m.t * (0.5 + h2(i, 1, 6) * 0.4) + h2(i, 2, 6)) % 1, y = w.H * (0.08 + h2(i, 3, 6) * 0.7), n = 14 + h2(i, 4, 6) * 26; c.globalAlpha = 0.42 * (w.gust ?? 0) * Math.sin(u * Math.PI); for (let k = 0; k < 4; k++) dab(c, -200 + u * (w.W + 400) + k * n * G * 0.8, y + Math.sin(u * 6 + k) * 7, Math.round(n * (1 - k * 0.2)), 1); } c.globalAlpha = 1;
  } },
  { id: 'passage', every: [260, 460], first: 170, secs: 40, can: (w) => { const h = hourOf(w); return h > 5.5 && h < 21; }, start(w, m) { m.dir = w.dice() < 0.5 ? 1 : -1; m.n = 18; m.y = w.H * (0.12 + w.dice() * 0.12); saw(w, 'storks and cranes set off'); }, step(w, m) { m.x = w.cam + (m.dir > 0 ? -260 + (w.W + 900) * m.t / 40 : w.W + 260 - (w.W + 900) * m.t / 40); }, back(c, w, m) {   // a long loose wedge of birds, far up, that changes its shape as it goes
    c.fillStyle = col(R.cloud[5]!); const x0 = m.dir > 0 ? -260 + (w.W + 900) * m.t / 40 : w.W + 260 - (w.W + 900) * m.t / 40;
    for (let i = 0; i < m.n; i++) { const k = Math.ceil(i / 2), s = i % 2 ? 1 : -1, x = x0 - m.dir * k * 23 + Math.sin(m.t * 0.5 + k * 0.3) * 9, y = m.y + s * k * 7 * (0.7 + 0.5 * Math.sin(m.t * 0.21 + s)) + Math.sin(m.t * 0.7 - k * 0.22) * 12; if (x < -10 || x > w.W + 10) continue; const up = Math.sin(m.t * 5 - k * 0.5) > 0 ? -1 : i % 7 === 0 ? 0 : 1; dab(c, x - G, y, 3, 1); dab(c, x - G * 2, y + up * G, 1, 1); dab(c, x + G * 2, y + up * G, 1, 1); if (k < 9) { dab(c, x - G * 3, y + up * G * 1.4, 1, 1); dab(c, x + G * 3, y + up * G * 1.4, 1, 1); } }
  } },
  { id: 'lanterns', every: [170, 330], first: 40, secs: 64, can: (w) => { const h = hourOf(w); return (h > 19.6 || h < 0.8) && !(w.storm > 0.1); }, start(w, m) {
    m.x = plaza(w); m.l = []; const from = [[2436, 4], [2500, 3], [2230, 2], [2960, 4], [3620, 3], [1650, 2], [3860, 2], [4500, 3], [330, 3], [1990, 1], [3190, 2]]; for (const [x, n] of from) for (let i = 0; i < n!; i++) m.l.push({ x: x! + (w.dice() - 0.5) * 120, late: 1 + i * 3.4 + w.dice() * 6, v: 5 + w.dice() * 5, a: w.dice() * 6, id: x! < 520 ? 'lone' : x! < 1700 ? 'dock' : 'ground' }); gather(w, plaza(w), 44); saw(w, 'lanterns rise');
  }, front(c, w, m) {
    const gone = 1 - ease((m.t - 54) / 10); for (const l of m.l) { const t = m.t - l.late; if (t < 0) continue; const x = l.x + Math.sin(t * 0.3 + l.a) * 22 + t * 3.4 - w.cam, y = level(l.id).y(w, l.x) - 34 - l.v * t - t * t * 0.05; if (x < -30 || x > w.W + 30 || y < -30) continue; c.globalAlpha = Math.min(1, t) * gone; glow(c, x, y, 48, col(R.lamp[0]!), 0.8 + 0.2 * Math.sin(m.t * 7 + l.a)); stamp(c, 'lantern', art.lantern![0]!, pal.lantern!, x, y, 1, 2); } c.globalAlpha = 1;
  } },
  { id: 'drift', every: [340, 620], first: 230, secs: 84, can: (w) => !(w.storm > 0.1), start(w, m) { m.dir = 1; m.from = w.cam; gather(w, plaza(w), 60); saw(w, 'an island comes by and is greeted'); }, step(w, m) { m.x = w.cam + w.W + 40 - m.t / 84 * (w.W + DRIFT[0] * G + 80) + DRIFT[0] * G / 2; if (m.t > 24 && !m.hi) { m.hi = true; for (const o of w.list) if (o.trade && Math.abs(o.x - w.cam - w.W / 2) < w.W * 0.6 && w.dice() < 0.7) { o.bubble = w.dice() < 0.5 ? '!' : '♥'; o.bt = 3; } } }, back(c, w, m) {
    const p = view.planes.drift; if (!p) return; const u = m.t / 84, wide = DRIFT[0] * G, x = w.W + 40 - u * (w.W + wide + 80), y = w.H * 0.34 + Math.sin(m.t * 0.25) * 12, n = dark(hourOf(w)); view.plane(c, 'drift', x, y, w.W); glow(c, x + 47 * G, y + 33 * G, 60, col(R.lamp[0]!), 0.35 + 0.6 * n);
    [[60, 0], [66, 1], [71, 2]].forEach(([a, k]) => { const hx = x + a! * G, hy = y + 37 * G - (k === 1 ? 0 : 1), arm = Math.sin(m.t * 5 + k! * 2) > 0; c.fillStyle = '#3B2040'; dab(c, hx, hy, 2, 2); c.fillStyle = ['#EC6A48', '#4E7F8C', '#DDBB5C'][k!]!; dab(c, hx - G * 0.4, hy + 2 * G, 3, k === 1 ? 4 : 6); c.fillStyle = '#C68458'; dab(c, hx + G * 2, hy + (arm ? -2 : 1) * G, 1, 3); dab(c, hx, hy + G, 2, 1); });
  } },
  { id: 'storm', every: [420, 800], first: 330, secs: 3, start(w, m) { m.x = w.cam + w.W; (w.air0 ??= { till: 0, bolt: 0 }).till = w.t + 78; saw(w, 'a storm comes up'); } },
];

// ---- once a tick: the wind, the storm, what hangs on the line, the wheat
export function stage(w: W, dt: number): void {
  const hour = hourOf(w), q = (w.air0 ??= { till: 0, bolt: 0 });
  w.wheat ??= new Float32Array(WHEAT[1] - WHEAT[0]).fill(1); w.wash ??= hour > 7 && hour < 18.5 ? [0, 1, 2, 3] : [];
  if (!w.gust) w.gust = 0;
  const goal = w.t < q.till && !w.calm ? 1 : 0; w.storm = clamp((w.storm ?? 0) + clamp(goal - (w.storm ?? 0), -dt / 9, dt / 9), 0, 1);
  if (w.storm > 0.6) { if (w.t > q.bolt) { q.bolt = w.t + 7 + w.dice() * 9; w.bolt = { x: w.dice() * 2600 + w.cam * 0.35, a: 1 }; } } for (const o of w.list) if (o.mode === 'swing' && o.S.folk) { o.swing ??= o.x; const a = Math.sin(w.t * 1.9 + o.seed) * 0.5; o.x = o.swing + Math.sin(a) * 40; o.y = level('ground').y(w, o.swing) - 14 - (1 - Math.cos(a)) * 40; o.dir = 1; } else if (o.swing !== undefined) { o.x = o.swing; o.swing = undefined; }
  if (w.bolt) w.bolt.a = Math.max(0, w.bolt.a - dt * 1.4);
  w.turned = (w.turned ?? 0) + dt * (1 + w.gust * 2 + w.storm * 1.2);   // the sails go with the wind
  for (const o of w.list) { if (!o.trade && !o.S.folk || o.gone) continue; const d = o.mode; if (d === 'feed' && w.rnd() < dt * 0.8) w.food.push({ k: 'grain', x: o.x + o.dir * (16 + w.rnd() * 46), y: o.y - 8, ph: 0, sink: true, age: 0, col: '#E8C860', wet: false, on: '' }); if (d === 'reap') { const i = Math.round(o.x / G) - WHEAT[0]; for (let k = -3; k <= 3; k++) if (w.wheat[i + k] !== undefined) w.wheat[i + k] = Math.max(0.22, w.wheat[i + k] - dt * 0.05); } if (d === 'hang' && w.wash.length < 5 && w.dice() < dt * 0.2) w.wash.push(w.wash.length); if (d === 'fetch' && w.wash.length && w.dice() < dt * 0.3) w.wash.pop(); }
  const grow = dt / 300; for (let i = 0; i < w.wheat.length; i++) if (w.wheat[i] < 1) w.wheat[i] = Math.min(1, w.wheat[i] + grow); if (hour > 21 && w.wash.length && w.dice() < dt * 0.1) w.wash.pop();
}
