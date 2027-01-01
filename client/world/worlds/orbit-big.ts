// The big moments of Orbit: a shower of stars against the shields; a great liner with a thousand windows; northern lights over the planet; and, seldom, the whale far off sings, and all lamps of the towns
// answer. What stands over the planet but behind the towns is a moment's sky (orbit-move.ts calls it); m.at is its own clock in seconds; mine(w) tells the rest of the world.
import { G, h2, noise2, smooth } from './neon-kit.ts';
import type { Brush, Ctx } from './neon-kit.ts';
import { saw } from '../realm.ts';
import type { Moment } from '../realm.ts';
import { C, I, J, M, PAL, R, S, WIDE } from './orbit-sky.ts';
import { ballAt, brush, inView, mine, put } from './orbit-move.ts';
import { shell } from './orbit-places.ts';

type Dot = (x: number, y: number, col: number, wide?: number, high?: number) => void;
const kept = new Map<string, HTMLCanvasElement>();
function cel(key: string, w: number, h: number, draw: (dot: Dot, line: (x0: number, y0: number, x1: number, y1: number, col: number) => void, shade: (a: number) => void) => void): HTMLCanvasElement { // a picture painted once, in cells
  const old = kept.get(key); if (old) return old; const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; const dot: Dot = (a, b, col, ww = 1, hh = 1) => { x.fillStyle = PAL[col]!; x.fillRect(Math.round(a), Math.round(b), ww, hh); };
  draw(dot, (x0, y0, x1, y1, col) => { const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, col); }, (a) => { x.globalAlpha = a; }); kept.set(key, c); return c;
}
const show = (b: Brush, c: HTMLCanvasElement, X: number, y: number) => b.c.drawImage(c, (Math.round(X) + b.ox) * G, (Math.round(y) + b.oy) * G, c.width * G, c.height * G);
const cells = (w: any) => Math.ceil(w.W / G), from = (w: any) => Math.round(w.cam / G);
type Sky = Moment & { sky?(c: Ctx, w: any, m: any): void };

// ---- the liner: three decks of windows, a promenade, two rings that turn for the weight of those in them
const LONG = 300;
const liner = () => cel('liner', LONG, 74, (dot, line) => {
  const top = (u: number) => 40 - 17 * Math.min(1, Math.sin(Math.min(1, u * 3.2 + 0.2) * 1.5708)) * Math.sqrt(Math.max(0, Math.min(1, (1 - u) * 4.4))), low = (u: number) => 42 + 15 * Math.sin(Math.min(1, u * 5 + 0.3) * 1.5708) * Math.max(0, Math.min(1, (1 - u) * 2.6)) ** 0.7;
  for (let x = 12; x < LONG - 2; x++) { const u = (x - 12) / (LONG - 14), a = Math.round(top(u)), z = Math.round(low(u)); for (let y = a; y <= z; y++) { const v = (y - a) / Math.max(1, z - a); dot(x, y, y === a ? C[2]! : v < 0.16 ? C[1]! : v < 0.44 ? C[0]! : v < 0.5 ? R[2]! : v < 0.56 ? R[1]! : v < 0.78 ? I[1]! : I[0]!); } }
  for (let r = 0; r < 3; r++) for (let i = 0; i < 44; i++) { const x = 34 + i * 5.4 + r * 2, u = (x - 12) / (LONG - 14), y = 27 + r * 4; if (y > top(u) + 2 && u < 0.88) { dot(x, y, h2(i, r, 901) < 0.72 ? S[2]! : S[0]!, 3, 2); } }
  for (let i = 0; i < 22; i++) { const x = 50 + i * 10; dot(x, 47, M[1]!, 2, 2); } dot(70, 15, C[1]!, 130, 9); dot(70, 15, C[2]!, 130, 1); for (let i = 0; i < 20; i++) dot(74 + i * 6, 18, h2(i, 7, 901) < 0.8 ? S[2]! : S[1]!, 4, 3);
  dot(96, 7, C[0]!, 60, 8); dot(96, 7, C[2]!, 60, 1); for (let i = 0; i < 9; i++) dot(100 + i * 6, 9, M[1]!, 4, 3); dot(120, 0, I[2]!, 1, 7); dot(146, 2, I[2]!, 1, 5); for (const x of [176, 196]) { dot(x, 5, R[2]!, 9, 11); dot(x, 5, C[2]!, 9, 2); dot(x, 9, C[2]!, 9, 2); }
  for (const y of [30, 38, 46]) { dot(4, y, I[1]!, 10, 6); dot(4, y, I[2]!, 10, 1); dot(2, y + 1, I[0]!, 2, 4); } for (let i = 0; i < 12; i++) line(LONG - 46 + i * 2, 27 + i * 0.5, LONG - 46 + i * 2, 31 + i * 0.3, S[1]!); dot(40, 58, I[0]!, 180, 1);
});

// ---- a falling star: a bright head and a tail that thins out
const streak = (b: Brush, X: number, y: number, l: number, col: number[], head = false) => { for (let i = 0; i < l; i++) { const u = i / l; b.c.globalAlpha = 1 - u; put(b, X - i * 1.7, y - i, 2, head && u < 0.4 ? 2 : 1, col[u < 0.2 ? 2 : u < 0.55 ? 1 : 0]!); } if (head) { b.c.globalAlpha = 1; put(b, X - 1, y, 5, 2, col[2]!); put(b, X, y - 1, 3, 4, col[2]!); put(b, X + 1, y, 2, 2, C[2]!); b.c.globalAlpha = 0.5; put(b, X + 1, y - 3, 1, 8, col[2]!); put(b, X - 3, y, 9, 1, col[2]!); } b.c.globalAlpha = 1; };
const STONE = [I[1]!, M[1]!, C[2]!], ICE = [S[0]!, S[1]!, S[2]!];
const roof = (X: number): number | null => shell(X) ?? (X > 736 && X < 884 ? 18 + 62 * ((X - 810) / 76) ** 2 : X > 984 && X < 1050 ? 30 : X > 1246 && X < 1358 ? 112 - Math.sqrt(Math.max(0, 54 ** 2 - (X - 1302) ** 2)) : X > 204 && X < 378 ? 82 : X > 1464 && X < 1530 ? 92 : null);   // where the shields lie over the towns

const SONGS = [3, 14, 25], singer = (w: any) => w.list.find((o: any) => o.sp === 'whale');   // the seconds at which she begins
const all: Sky[] = [
  { id: 'shower', every: [210, 340], first: 110, secs: 42, // stars fall, the shields flare where one hits
    start(w, m) { m.at = 0; m.next = 0; m.fall = []; saw(w, 'a shower of stars'); },
    step(w, m, dt) {
      m.at += dt; const q = mine(w), k = smooth(0, 7, m.at) * smooth(42, 33, m.at); q.flare = k; q.look = { x: from(w) + cells(w) * 0.4, what: 'shower' };
      if ((m.next -= dt * (0.3 + k * 5)) < 0) { m.next = 0.25 + w.dice() * 0.3; m.fall.push({ x: from(w) - 90 + w.dice() * (cells(w) + 90), y: -30 - w.dice() * 20, v: 120 + w.dice() * 70, l: 26 + Math.floor(w.dice() * 26), ice: w.dice() < 0.5 }); }
      for (const f of m.fall) { f.x += f.v * 1.7 * dt * 0.8; f.y += f.v * dt * 0.8; const r = roof(f.x); if (r !== null && f.y > r && f.y < r + 30) { f.dead = true; q.hits.push({ x: f.x, y: r, t: w.t }); if (w.dice() < 0.3) saw(w, 'a star breaks on a shield'); } } m.fall = m.fall.filter((f: any) => !f.dead && f.y < w.H / G + 40);
    },
    end(w) { Object.assign(mine(w), { flare: 0, look: null }); },
    sky(c, w, m) { const b = brush(c, w), t = m.at ?? 0, k = smooth(0, 7, t) * smooth(42, 34, t); for (let i = 0; i < 26; i++) { const n = Math.floor(t * 0.42 + h2(i, 1, 905)), u = (t * 0.42 + h2(i, 1, 905)) % 1; if (h2(i, n, 906) > k || u > 0.5) continue; const X = from(w) + h2(i, n, 907) * cells(w) * 1.2 - 40 + u * 90, y = h2(i, n, 908) * 120 - b.oy + u * 53; streak(b, X, y, 7, ICE); } },   // the far ones
    front(c, w, m) { const b = brush(c, w); for (const f of m.fall ?? []) streak(b, f.x, f.y, f.l, f.ice ? ICE : STONE, true); },
  } as Sky,
  { id: 'liner', every: [240, 400], first: 190, secs: 74, // it comes in from the left, blows its horn, and everybody waves
    start(w, m) { m.at = 0; m.X = from(w) - LONG - 10; m.v = (cells(w) + LONG + 40) / 72; saw(w, 'the great liner goes by'); },
    step(w, m, dt) { m.at += dt; const slow = 1 - 0.55 * smooth(20, 30, m.at) * smooth(52, 42, m.at); m.X += m.v * 1.16 * slow * dt; mine(w).look = { x: m.X + LONG * 0.6, what: 'liner' }; for (const [i, a] of [14, 36].entries()) if (m.at > a && !m[`horn${i}`]) { m[`horn${i}`] = true; saw(w, 'the liner blows its horn'); let n = 0; for (const o of w.list) if (o.S.folk && o.dress && !o.act && !o.gone && !o.load && n < 9 && w.rnd() < 0.5 && o.x > w.cam && o.x < w.cam + w.W) { o.act = { k: 'wave', until: w.t + 3 + w.rnd() * 2, x: (m.X + LONG / 2) * G }; n++; } } },
    end(w) { mine(w).look = null; },
    sky(c, w, m) {
      const b = brush(c, w), t = m.at ?? 0, y = 126 + Math.sin(t * 0.13) * 3; if (!inView(b, m.X - 60, LONG + 90)) return;   // below the deck of the bakery
      show(b, liner(), m.X, y);
      for (const q of [32, 40, 48]) for (let j = 0; j < 4; j++) { const n = 9 + Math.round(h2(Math.floor(t * 15), q + j, 910) * 11); put(b, m.X + 2 - n, y + q + j, n, 1, S[0]!); put(b, m.X + 2 - n * 0.6, y + q + j, n * 0.6, 1, M[1]!); put(b, m.X + 2 - n * 0.25, y + q + j, n * 0.25, 1, C[2]!); }
      for (let i = 0; i < 26; i++) if ((i + Math.floor(t * 4)) % 9 === 0) put(b, m.X + 30 + i * 9, y + 57, 3, 1, S[2]!);   // light that runs along its keel
      for (const a of [14, 36]) { const u = (t - a) / 2.6; if (u > 0 && u < 1) for (let k = 0; k < 3; k++) { const r = 5 + (u * 3 - k * 0.5) * 9; if (r < 5 || r > 32) continue; b.c.globalAlpha = 1 - u; for (let e = 0; e < 22; e++) { const g = -2.4 + e / 22 * 1.7; put(b, m.X + 189 + Math.cos(g) * r, y + 3 + Math.sin(g) * r, 1, 1, C[2]!); } b.c.globalAlpha = 1; } }
      for (let i = 0; i < 40; i++) { const u = (t * 0.16 + h2(i, 1, 911)) % 1, X = m.X + 40 + h2(i, 2, 911) * 210, Y = y + 14 - Math.sin(u * 3.1) * (8 + h2(i, 3, 911) * 18); put(b, X - u * 26, Y + u * 30, 1, 1, [R[3]!, M[1]!, S[2]!, C[2]!][i % 4]!); }   // paper thrown from the promenade
    },
  },
  { id: 'aurora', every: [220, 360], first: 300, secs: 56, // curtains of light over the edge of the planet
    can: (w) => (w.hour ?? 23) > 17 || (w.hour ?? 23) < 8, start(w, m) { m.at = 0; saw(w, 'northern lights over the planet'); },
    step(w, m, dt) { m.at += dt; mine(w).look = { x: from(w) + cells(w) * 0.42, what: 'aurora' }; }, end(w) { mine(w).look = null; },
    sky(c, w, m) {
      const b = brush(c, w), t = m.at ?? 0, k = smooth(0, 9, t) * smooth(56, 45, t), q = ballAt(b, w);
      for (let i = 0; i < 240; i++) { // upright rays that stand on the limb and lean with it
        const a = -2.5 + i / 240 * 1.95, v = noise2(i / 19 + t * 0.16, t * 0.11, 915) * 0.8 + noise2(i / 3 - t * 0.3, t * 0.2, 916) * 0.35, l = Math.max(0, v - 0.3) * 150 * k; if (l < 2) continue; const wob = Math.sin(i * 0.09 + t * 0.5) * 4, x0 = q.x + Math.cos(a) * (q.r + 2 + wob), y0 = q.y + Math.sin(a) * (q.r + 2 + wob); if (!inView(b, x0 - 30, 60)) continue;
        for (let j = 0; j < l; j += 2) { const u = j / l; b.c.globalAlpha = (1 - u) * 0.6 * k; put(b, x0 + Math.cos(a) * j, y0 + Math.sin(a) * j, 2, 2, u < 0.12 ? M[1]! : u < 0.45 ? J[3]! : u < 0.7 ? M[0]! : R[2]!); }
      } b.c.globalAlpha = 1;
    },
  },
  { id: 'song', every: [600, 1000], first: 420, secs: 38, rare: true, // the whale sings to the towns from far off, and their lamps answer, one town after the other
    can: (w) => { const o = singer(w); return !!o && o.x > w.cam + 150 && o.x < w.cam + w.W * 0.6; }, start(w, m) { m.at = 0; },
    step(w, m, dt) {
      m.at += dt; const q = mine(w), o = singer(w), s = SONGS.map((a) => (m.at - a) / 7).find((u) => u >= 0 && u < 1); q.song = o && s !== undefined ? (from(w) + cells(w) * (s * 1.2 - 0.1)) / WIDE : -1; if (!o) return; q.look = { x: o.x / G, what: 'song' };
      if (s !== undefined && s < 0.02 && !(w.t < m.told)) { m.told = w.t + 3; saw(w, 'the towns answer the whale with their lamps'); for (const c of w.list) if (c.sp === 'whale' || c.sp === 'calf') { c.bubble = '♪'; c.bt = 3; } }
    },
    end(w) { Object.assign(mine(w), { song: -1, look: null }); },
    sky(c, w, m) { // her song, in rings that go out from her head
      const b = brush(c, w), t = m.at ?? 0, o = singer(w); if (!o) return; const X = (o.x + 118) / G, y = o.y / G - b.oy;
      for (const a of SONGS) for (let k = 0; k < 3; k++) { const u = (t - a) / 4 - k * 0.16; if (u <= 0 || u >= 1) continue; const r = 6 + u * 66; b.c.globalAlpha = (1 - u) * 0.8; for (let e = 0; e < r * 0.9; e++) { const g = -0.79 + e / (r * 0.9) * 1.58; put(b, X + Math.cos(g) * r, y + Math.sin(g) * r, 1, 1, S[u < 0.5 ? 2 : 1]!); } } b.c.globalAlpha = 1;
    },
  },
];
// The engine draws front in the pixels of the world; what is above counts the camera itself, so it is moved back first.
const fixed = (f: Moment['front']): Moment['front'] => f && ((c, w, m) => { c.save(); c.translate(w.cam, 0); f(c, w, m); c.restore(); });
export const moments: Moment[] = all.map((m) => ({ ...m, front: fixed(m.front) }));
