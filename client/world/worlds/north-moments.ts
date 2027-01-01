// What happens now and then in the frozen north, and what the weather does to everybody: the wave of the orca, the falling ice, the whiteout, and the night the whole sky burns.
import { G, clamp, h2, noise, spawn } from '../core.ts';
import { type Moment, saw } from '../realm.ts';
import { count, floeAt, iceY, kin, nw, people, puff, wet } from './north-life.ts';
import { FLOES, GLACIER, SHORE, foot, lineOf } from './north-paint.ts';

type C = CanvasRenderingContext2D;
const seen = (w: any, a: number, b: number) => b > w.cam + 60 && a < w.cam + w.W - 60, ramp = (u: number, a: number, b: number) => clamp(Math.min(u / a, (1 - u) / b), 0, 1);
export const gather = (w: any, x: number, look: number, secs: number, on?: string) => { w.gather = { x, on, look, until: w.t + secs }; };
const wings = (w: any, secs: number) => { for (const sp of ['puffin', 'auk']) for (const o of kin(w, sp)) if (o.do === 'home' || o.do === 'float') { o.do = o.do === 'home' ? 'wheel' : 'back'; o.t = secs + w.rnd() * 5; } };

export const MOMENTS: Moment[] = [
  { id: 'wave', every: [100, 190], first: 40, secs: 34,
    can: (w) => kin(w, 'orca').length > 0 && !nw(w).pods.orca?.up && kin(w, 'seal').some((s) => s.do === 'haul' && s.floe >= 0 && seen(w, s.x - 200, s.x + 200) && Math.abs(kin(w, 'orca')[0].x - s.x) < 1300),
    start(w, m) {
      let s = kin(w, 'seal').find((q) => q.do === 'haul' && q.floe >= 0 && seen(w, q.x - 200, q.x + 200)); if (!s) { s = kin(w, 'seal')[0]; if (s) { s.floe = 3; s.do = 'haul'; s.t = 60; s.x = floeAt(w, 3).x; s.y = floeAt(w, 3).y; } } if (!s || !kin(w, 'orca').length) { m.off = true; return; }   // called for when nobody lies there: one does
      m.seal = s; m.floe = s.floe; m.x = floeAt(w, s.floe).x; m.side = kin(w, 'orca')[0].x < m.x ? -1 : 1; if (!wet(m.x + m.side * 330)) m.side = -m.side; m.go = 0; s.t = Math.max(s.t, 60); nw(w).wave = m;
    },
    step(w, m, dt) { // it swims at the floe, dives under it, and the wave it pushed goes on without it
      if (m.off) return; const all = kin(w, 'orca'), f = floeAt(w, m.floe); m.x = f.x; if (!m.go && (all.every((o) => Math.abs(o.x - (f.x + m.side * 330)) < 90) || m.t > 17)) { m.go = 0.001; saw(w, 'an orca swims at a floe'); }
      if (m.go) { m.go += dt; const at = 330 - m.go * 118; m.front = f.x + m.side * at; if (at < 24 && !m.hit) { m.hit = true; nw(w).tilt[m.floe] = -m.side * 0.34; puff(w, f.x + m.side * f.half, f.y, 26, '#A0DDBE', { wide: 60, up: 90, fall: 260 }); const s = m.seal; if (s && !s.dead && s.do === 'haul') { s.do = 'in'; s.t = 3; s.quick = true; saw(w, 'a wave washes a seal off its floe'); } } }
    },
    end(w) { nw(w).wave = null; },
    front(c, w, m) { if (!m.go || m.go > 4.6) return; const y = iceY(w), top = 15 * ramp(m.go / 4.6, 0.3, 0.3); for (let i = -14; i <= 14; i++) { const x = m.front - m.side * 0 + i * G, n = Math.round(top * Math.cos(i / 14 * Math.PI / 2) ** 2 / G); if (n < 1) continue; c.fillStyle = '#1F6C70'; c.fillRect(Math.round(x / G) * G, y - n * G, G, n * G); c.fillStyle = Math.abs(i) < 5 ? '#B4F2AC' : '#63A89F'; c.fillRect(Math.round(x / G) * G, y - n * G, G, G); } } },
  { id: 'calving', every: [120, 230], first: 75, secs: 16,
    can: (w) => seen(w, 60, GLACIER * G + 320),
    start(w, m) { m.seed = Math.floor(w.rnd() * 1000); m.h = 26 + w.rnd() * 14; m.top = lineOf(Math.ceil(w.H / G)) - m.h - 6 - w.rnd() * 22; saw(w, 'the glacier cracks'); for (const o of w.list) if ((o.sp === 'seal' && o.do === 'haul' || o.sp === 'walrus') && o.x < 1000) o.roar = 2; },
    step(w, m, dt) {
      const Y = iceY(w); if (m.t < 2.6) { if (w.dice() < dt * 9) puff(w, (GLACIER - 6) * G + w.dice() * 24, (m.top + w.dice() * m.h) * G, 1, '#DCE2F0', { up: 4, fall: 200, wide: 10, life: 1 }); return; }
      const f = m.t - 2.6, y = 0.5 * 210 * f * f; m.fall = y; if (!m.hit && (m.top + m.h) * G + y > Y) { m.hit = true; saw(w, 'a piece of the glacier falls'); puff(w, GLACIER * G + 14, Y, 90, '#DCE2F0', { wide: 90, up: 190, fall: 300, life: 1.8, r: 2 }); puff(w, GLACIER * G + 20, Y - 10, 40, '#A0DDBE', { wide: 140, up: 90, fall: 200, life: 1.6 }); wings(w, 6); w.scare.push({ x: GLACIER * G + 10, y: Y, r: 260, until: w.t + 1 }); FLOES.forEach((_, k) => { nw(w).tilt[k] = 0.13 / (1 + k * 0.6); }); }
    },
    back(c, w, m) { // the piece leans out and drops; what is left of it bobs up again
      const Y = iceY(w), lean = Math.min(1, m.t / 2.6) * 2 + (m.fall ?? 0) / 40, sunk = m.hit ? 1 : 0, bob = sunk ? Math.exp(-(m.t - 2.6) * 0.35) * Math.sin((m.t - 2.6) * 2) * 14 + 10 : 0, by = sunk ? Y / G - 10 + bob / G : m.top + (m.fall ?? 0) / G, n = sunk ? 13 : m.h; if (m.t > 14) c.globalAlpha = Math.max(0, (16 - m.t) / 2);
      const w0 = sunk ? 20 : 13; for (let j = 0; j < n; j++) for (let i = 0; i < w0; i++) { const e = Math.min(i, w0 - 1 - i, j, n - 1 - j), y = Math.round(by + j) * G; if (e < 2 && h2(i + m.seed, j, 7) > 0.35 + e * 0.35 || y > Y + 26) continue; const v = h2((i + j * 0.4) >> 2, (j + m.seed) >> 3, 8) + (j < 2 ? 0.5 : 0) - (i > w0 * 0.6 ? 0.25 : 0); c.fillStyle = y > Y ? '#2F9088' : v > 0.85 ? '#DCE2F0' : v > 0.5 ? '#5CC4A4' : v > 0.2 ? '#2F9088' : '#1F6C70'; c.fillRect(Math.round((GLACIER - 9 + i + lean + (sunk ? 6 + (m.t - 3) * 0.8 : 0))) * G, y, G, G); } c.globalAlpha = 1;
      if (m.hit) for (let k = 0; k < 3; k++) { const q = (m.t - 3.2) * 90 - k * 46; if (q < 0 || q > 620) continue; const top = Math.round(4 * (1 - q / 620)); for (let i = -9; i <= 9; i++) { const z = Math.round(top * Math.cos(i / 9 * 1.5)); if (z > 0) { c.fillStyle = '#A0DDBE'; c.fillRect(Math.round((GLACIER * G + 30 + q) / G + i) * G, Y - z * G, G, G); c.fillStyle = '#1F6C70'; c.fillRect(Math.round((GLACIER * G + 30 + q) / G + i) * G, Y - z * G + G, G, z * G - G); } } }
    } },
  { id: 'whiteout', every: [260, 420], first: 170, secs: 62,
    start(w) { saw(w, 'a snow storm comes'); }, step(w, m) { w.rain = ramp(m.t / 62, 0.2, 0.24); }, end(w) { w.rain = 0; saw(w, 'the snow storm is over'); } },
  { id: 'lightstorm', every: [700, 1200], first: 300, secs: 54, rare: true,
    start(w) { saw(w, 'the whole sky burns'); gather(w, w.cam + w.W / 2, 1, 27); nw(w).howl = w.t + 9; },
    step(w, m) { const N = nw(w); N.storm = ramp(m.t / 54, 0.16, 0.2); N.gaze = N.storm > 0.35; }, end(w) { const N = nw(w); N.storm = 0; N.gaze = false; } },
];

// ---- every tick: breath and smoke, what lies about, footprints that fill with snow, geese, and floes that come to rest
const CHIMNEYS = [{ x: 757 + 27, up: 41, n: 1.5 }, { x: 507 + 8, up: 28, n: 1.1 }, { x: 965, up: 36, n: 0.9 }, { x: 1042, up: 25, n: 1.9 }, { x: 1084, up: 36, n: 0.8 }, { x: 1436, up: 34, n: 1.2 }, { x: 1456, up: 11, n: 1.4 }];
export function stage(w: any, dt: number) {
  const N = nw(w), Y = iceY(w); N.white = Math.max(w.rain ?? 0, (w.storm ?? 0) * 0.85); const wind = 7 + N.white * 90; for (const p of N.puffs) { p.t += dt; p.x += (p.vx + (p.fall ? 0 : wind * Math.min(1, p.t * 0.5))) * dt; p.y += p.vy * dt; if (p.fall) p.vy += p.fall * dt; else p.vy *= Math.exp(-dt * 0.25); } N.puffs = N.puffs.filter((p) => p.t < p.life && !(p.fall && p.vy > 0 && p.y > Y + 6));
  N.bits = N.bits.filter((b) => b.left > 0 && b.until > w.t); if (N.tracks.length && w.t - N.tracks[0]!.t > (N.white > 0.4 ? 8 : 55)) N.tracks.shift(); N.tilt.forEach((v, k) => { N.tilt[k] = v * Math.exp(-dt * 0.8); });
  CHIMNEYS.forEach((c) => { const x = c.x * G; if (x > w.cam - 80 && x < w.cam + w.W + 80 && w.dice() < dt * 2.6 * c.n) puff(w, x, Y - c.up * G, 1, w.dice() < 0.5 ? '#5C6AAE' : '#8496CC', { up: 17, wide: 5, life: 5.5, r: 2 + Math.floor(w.dice() * 2) }); }); if (w.dice() < dt * 7) puff(w, 1456 * G + (w.dice() - 0.5) * 12, Y - 32, 1, w.dice() < 0.5 ? '#FFB144' : '#FFE093', { up: 34, wide: 4, life: 1.1 });
  for (const p of people(w)) if (p.x > w.cam && p.x < w.cam + w.W && w.dice() < dt * 0.35) puff(w, p.x + (p.dir ?? 1) * 7, p.y - 25, 2, '#8496CC', { wide: 3, up: 8, vx: (p.dir ?? 1) * 6, life: 1.2 });
  if (w.t > N.geese && N.white < 0.1 && !count(w, 'goose')) { N.geese = 1e9; const go = w.rnd() < 0.5 ? 1 : -1; for (let i = 0; i < 7; i++) { const c = spawn(w, 'goose', go > 0 ? -90 - i * 22 : 4890 + i * 22, 200, i); c.go = c.dir = go; c.did = true; } saw(w, 'geese cross the sky'); }
  if (!(N as any).woke) { (N as any).woke = true; for (const o of w.list) if ((o.S.space === 'water' || o.S.space === 'air') && !o.S.folk && !o.S.ride && o.do !== 'haul' && !o.vx && !o.vy) o.vx = (o.dir || 1) * (o.S.v || 20) * 0.5; }   // the world is already under way when one first looks
  if (w.n !== (N as any).born) { (N as any).born = w.n; for (const o of w.list) if (o.g && o.x > (SHORE - 14) * G) { o.x = Math.min((SHORE - 40) * G, w.cam - 90) > GLACIER * G + 60 ? Math.min((SHORE - 40) * G, w.cam - 90) : o.g.cx; o.y = o.g.cy; } }   // a newcomer to a school does not swim in through the earth
  let was = -1, off = false; for (const o of w.list) { const z = depthOf(o, Y); if (z < was) { off = true; break; } was = z; } if (off) w.list.sort((a: any, b: any) => depthOf(a, Y) - depthOf(b, Y));   // who stands nearer to the eye is drawn later
}
const depthOf = (o: any, y = 0): number => (o.S.far || o.do === 'float' ? 0 : o.S.space === 'water' || o.on === 'bed' ? 1 : o.S.space === 'air' ? 900 : 500 - (o.S.ride ? y - o.y : o.S.folk ? 9 - (o.row ?? 0) : o.back ?? 0));

// ---- drawn before everybody: flakes, driving snow, and what hangs in the air
export function weather(c: C, w: any, t: number) {
  const N = nw(w), W = w.W, H = w.H, Y = iceY(w), k = N.white, n = Math.round((46 + k * 520) * W / 1440), top = foot(Math.ceil(H / G)) * G; c.fillStyle = '#DCE2F0';
  for (let i = 0; i < n; i++) { const v = 13 + h2(i, 1, 41) * 22 + k * 120, sx = 9 + h2(i, 2, 41) * 12 + k * (420 + h2(i, 5, 41) * 260), big = h2(i, 3, 41) > 0.72, z = big ? 1 : 0.5, y = (h2(i, 4, 41) * Y + t * v) % Y, x = ((h2(i, 6, 41) * W * 3 + (w.gust ?? 0) * 0 + t * sx + Math.sin(t * 0.7 + i) * 9 - w.cam * z) % (W + 30) + W + 30) % (W + 30) - 15; c.globalAlpha = big ? 0.9 : 0.55; c.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, k > 0.3 ? (big ? 9 : 5) : big ? 3 : 2, big ? 3 : 2); }
  if (k > 0.02) { for (let y = 0; y < Y; y += 6) { const q = clamp(k * (0.5 + 0.35 * y / Y + (noise(y / 40 + t * 0.6, 43) - 0.5) * 0.3), 0, 0.82); c.globalAlpha = q; c.fillStyle = y < top ? '#5F6A9E' : '#8E9AC8'; c.fillRect(0, y, W, 6); } } c.globalAlpha = 1;
}
