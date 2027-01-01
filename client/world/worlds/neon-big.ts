// The fish of light on its sign in Neon rain, and the big moments of the town: the power goes, a procession with a dragon, a cloudburst.
// A moment keeps its own clock in m.at (seconds). What the town does meanwhile (dark houses, wind, rain) stands in mine(w); neon-life.ts reads it, so everybody answers.
import { G, h2, smooth } from './neon-kit.ts';
import type { Brush, Ctx } from './neon-kit.ts';
import { saw } from '../realm.ts';
import type { Moment } from '../realm.ts';
import { A, AT, B, C, GY, L, N, NIGHT, P, V, WIDE, rx, shop } from './neon-ink.ts';
import { brush, gone, inView, mine, put } from './neon-move.ts';
import { bar, pic, rows, sheet, stamp } from './neon-rig.ts';

// ---- pictures made of thin tubes, kept for each step of their motion
type Dot = (x: number, y: number, col: number) => void;
const kept = new Map<string, HTMLCanvasElement>();
function cel(key: string, w: number, h: number, draw: (dot: Dot, line: (x0: number, y0: number, x1: number, y1: number, col: number) => void) => void): HTMLCanvasElement {
  const old = kept.get(key); if (old) return old; const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; const dot: Dot = (a, b, col) => { x.fillStyle = NIGHT[col]!; x.fillRect(Math.round(a), Math.round(b), 1, 1); };
  draw(dot, (x0, y0, x1, y1, col) => { const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, col); }); kept.set(key, c); return c;
}
const show = (b: Brush, c: HTMLCanvasElement, X: number, y: number, flip = false) => { const x = (Math.round(X) + b.ox) * G, v = (Math.round(y) + b.oy) * G; if (!flip) b.c.drawImage(c, x, v, c.width * G, c.height * G); else { b.c.save(); b.c.translate(x + c.width * G, v); b.c.scale(-1, 1); b.c.drawImage(c, 0, 0, c.width * G, c.height * G); b.c.restore(); } };
const glow = (b: Brush, X: number, y: number, rx_: number, ry: number, col: number, a: number) => { b.c.globalAlpha = a; for (let k = 0; k < 3; k++) { const q = 1 - k * 0.3; for (let j = -Math.round(ry * q); j <= ry * q; j += 2) { const hw = rx_ * q * Math.sqrt(Math.max(0, 1 - (j / (ry * q)) ** 2)); put(b, X - hw, y + j, hw * 2, 2, col); } } b.c.globalAlpha = 1; };

// ---- the fish of the sign: tubes only, so what is behind it is seen through it. Nose to the left.
const STEPS = 28;
const koi = (f: number) => cel(`koi ${f}`, 84, 56, (dot, line) => {
  const ph = f / STEPS * 6.283, x = 26, y = 28, pt = (k: number): [number, number] => [x + (k - 6) * 2.5, y + Math.sin(k * 0.26 - ph) * k * 0.16], half = (k: number) => (k < 3 ? 3 + k * 1.6 : 8.4 * Math.max(0.12, 1 - ((k - 5) / 15) ** 2));
  for (let k = 0; k < 18; k++) { const [a, b] = pt(k), [c, d] = pt(k + 1), e = half(k), g = half(k + 1); line(a, b - e, c, d - g, P[3]!); line(a, b + e, c, d + g, P[3]!); if (k > 4 && k % 2 && k < 16) for (let q = -1; q <= 1; q++) { line(a, b + q * e * 0.6 - 1, a + 2, b + q * e * 0.6, P[k % 4 === 1 ? 4 : 2]!); dot(a, b + q * e * 0.6 + 1, P[2]!); } }
  const [hx, hy] = pt(0); line(hx, hy - half(0), hx - 3, hy, P[4]!); line(hx, hy + half(0), hx - 3, hy, P[4]!); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (Math.abs(i) + Math.abs(j) < 2) dot(hx + 3 + i, hy - 2 + j, C[4]!);
  const [tx, ty] = pt(18), w = Math.sin(18 * 0.26 - ph - 0.7) * 5; for (const s of [-1, 1]) { line(tx, ty, tx + 11, ty + s * 9 + w, C[3]!); line(tx + 11, ty + s * 9 + w, tx + 7, ty + w * 0.7, C[2]!); }
  const [fx, fy] = pt(7); for (const s of [-1, 1]) { const e = half(7); line(fx, fy + s * e, fx + 7, fy + s * (e + 5), C[3]!); line(fx + 7, fy + s * (e + 5), fx + 7, fy + s * e * 0.9, C[2]!); }
});
const FISH = { x: AT + rx + 46, y: 84 };
const step = (t: number, every: number, n = STEPS) => Math.floor(t / every * n) % n;
export function sign(c: Ctx, w: any, t: number) { const b = brush(c, w); if (!gone(w, FISH.x) && inView(b, FISH.x - 28, 88)) show(b, koi(step(t, 5.7)), FISH.x - 26, FISH.y - 28); }

// ---- those who carry the dragon, and those who drum and hold up lanterns
const MAN = [0, 1, 2, 3].map((f) => { const g = sheet(13, 26), a = f / 4 * 6.283; for (const [q, k] of [[3.14, 'd'], [0, 'k']] as const) { const x = 6 + Math.cos(a + q) * 3.2, y = 25 - Math.max(0, Math.sin(a + q)) * 2; bar(g, 5, 16, (5 + x) / 2 + 0.8, 20.5, k, 2); bar(g, (5 + x) / 2 + 0.8, 20.5, x, y, k, 2); } stamp(g, pic(`
  ..sss..
  .ccccc.
  ..sss..
  ..sss..
  .ccccl.
  ccccccl
  ccccccl
  ccccccl
  .ccccc.
  .ccccc.
  .ccccc.
  .wwwww.
  .ccccc.
  .ccccc.`), 2, 3 + (f % 2)); return rows(g); });
const HUES = [[P[2]!, P[3]!], [C[1]!, C[2]!], [V[0]!, V[1]!], [N[4]!, N[6]!]], SKIN = [V[2]!, N[7]!, V[0]!, A[1]!];
const man = (b: Brush, X: number, y: number, f: number, i: number, dir = 1) => { if (!inView(b, X - 7, 14)) return; const m = MAN[f % 4]!, [c1, c2] = HUES[i % 4]!, col: Record<string, number> = { s: SKIN[(i * 3) % 4]!, c: c1!, l: c2!, k: N[4]!, d: N[2]!, w: A[1]! }; const key = `man ${f % 4} ${i % 4} ${(i * 3) % 4}`; show(b, cel(key, 13, 26, (dot) => m.forEach((r, j) => [...r].forEach((k, q) => { if (k !== '.') dot(q, j, col[k]!); }))), X - 6, y - 26, dir < 0); };
const HEAD = pic(`
  ......cc........cc..........
  .....cc..cc....cc..cc.......
  .....c..cc.....c..cc........
  .....cccc..llllcccc.........
  ....lcccllllllllccll........
  .pp.llooooooooooooolll......
  pppplooooooooooooooooolll...
  pp.loooowwwoooooooooooooool.
  .pploooowkwooooooooooooonool
  ppplooooowwwoooooooooooooool
  pp.lloooooooooooooooooooool.
  .pp.looooooooowtwtwtwtwtwt..
  ppplloooooopp...............
  pp..lloooooopprrrrrrrr......
  .pp..llooooooorrrrrrrr......
  pp....lloooooowtwtwtwtw.....
  ......p.looooooooooooool....
  .....p.p.lllllllllllll......
  ....p...p...p...............
  ........p..p................`), HK: Record<string, number> = { c: L[1]!, l: C[4]!, o: C[2]!, p: P[3]!, w: A[1]!, k: N[0]!, n: P[4]!, t: C[1]!, r: P[2]! };
const head = () => cel('dragon', HEAD[0]!.length, HEAD.length, (dot) => HEAD.forEach((r, j) => [...r].forEach((k, i) => { if (k !== '.') dot(i, j, HK[k]!); })));
const RINGS = 34;
const ring = (r: number, i: number) => cel(`ring ${r} ${i}`, r * 2 + 5, r * 2 + 9, (dot) => { const o = r + 2, y0 = r + 6; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y) / (r + 0.4); if (d <= 1) dot(o + x, y0 + y, d > 0.82 ? C[4]! : (x + y + i * 2 + 40) % 4 === 0 ? C[3]! : y > r * 0.4 ? L[1]! : C[2]!); } for (const [x, y] of [[-1, 0], [0, -1], [0, -2], [1, 0], [0, 0], [-1, -3]] as const) dot(o + x, y0 - r - 1 + y, P[y < -1 ? 4 : 3]!); });

const cells = (w: any) => Math.ceil(w.W / G), from = (w: any) => Math.round(w.cam / G);
const bolt = (b: Brush, X: number, seed: number) => { let x = X, y = -b.oy; for (let i = 0; y < 150 && i < 60; i++) { const nx = x + (h2(i, 1, seed) - 0.5) * 11, ny = y + 4 + h2(i, 2, seed) * 5; for (let j = 0; j <= ny - y; j++) put(b, x + (nx - x) * j / (ny - y), y + j, 1, 1, A[1]!); if (h2(i, 3, seed) < 0.16) for (let j = 0; j < 14; j++) put(b, nx + j * (h2(i, 4, seed) < 0.5 ? -0.8 : 0.8), ny + j, 1, 1, V[2]!); x = nx; y = ny; } };

const all: Moment[] = [
  { id: 'dark', every: [260, 420], first: 90, secs: 30, // the power goes, house by house. Only the bakery bakes on, by the light of its oven
    can: (w) => { const x = from(w), q = AT + shop.x; return q > x - 60 && q < x + cells(w) - 20; },
    start(w, m) { m.at = 0; m.a = from(w) - 30; m.b = from(w) + cells(w) + 50; mine(w).cut = { from: -99, to: m.a }; saw(w, 'the power goes'); },
    step(w, m, dt) { m.at += dt; const q = mine(w); if (m.at < 25) q.cut = { from: -99, to: m.at < 4.5 ? m.a + smooth(0, 4.5, m.at) * (m.b - m.a) : WIDE + 99 }; else q.cut = { from: m.a + smooth(25, 29, m.at) * (m.b - m.a), to: WIDE + 99 }; },
    end(w) { mine(w).cut = null; },
    front(c, w, m) { const b = brush(c, w), t = m.at ?? 0, near = shop.x + AT; if (inView(b, near - 60, 190)) glow(b, near + 40, shop.y + 14, 74, 40, B[2]!, 0.05 * smooth(2, 5, t) * smooth(29, 26, t)); } },
  { id: 'parade', every: [240, 400], first: 200, secs: 58, // drums, lanterns, and a dragon that fourteen people carry
    can: (w) => { const x = from(w); return x > 330 && x + cells(w) < 1340; },
    start(w, m) { m.at = 0; m.X = from(w) - 40; m.v = (cells(w) + 360) / 56; saw(w, 'a dragon of light'); },
    step(w, m, dt) { m.at += dt; m.X += m.v * dt; mine(w).look = { x: m.X - 60 }; },
    end(w) { mine(w).look = null; },
    front(c, w, m) {
      const b = brush(c, w), t = m.at ?? 0, X = m.X, f = Math.floor(t * 6), y0 = GY + 26, at = (i: number): [number, number] => [X - 16 - i * 6.1, y0 - 43 + Math.sin(i * 0.42 - t * 3.2) * 9 * Math.min(1, 0.35 + i / 14)];
      for (let i = 0; i < 6; i++) { const x = X + 62 + i * 17, l = (i * 5) % 3; man(b, x, y0 + (i % 2) * 7, f + i, i); if (i % 3 === 0) { put(b, x + 3, y0 - 17, 8, 9, P[2]!); put(b, x + 3, y0 - 17, 8, 2, A[1]!); put(b, x + 3, y0 - 9, 8, 1, P[1]!); if ((f + i) % 3 === 0) put(b, x + 6, y0 - 22, 1, 5, A[0]!); else put(b, x + 9, y0 - 24, 1, 4, A[0]!); } else { put(b, x + 5, y0 - 44, 1, 30, N[5]!); const q = Math.round(Math.sin(t * 2 + i)); put(b, x + 2 + q, y0 - 42, 7, 8, [P[3]!, C[3]!, L[1]!][l]!); put(b, x + 3 + q, y0 - 43, 5, 10, [P[4]!, C[4]!, L[1]!][l]!); put(b, x + 5 + q, y0 - 40, 1, 4, A[1]!); glow(b, x + 5, y0 - 38, 15, 13, [P[2]!, C[2]!, L[0]!][l]!, 0.07); } }
      b.c.globalAlpha = 0.2; for (let i = RINGS; i--;) { const [x, y] = at(i); if (inView(b, x - 8, 16)) put(b, x - 5, GY + 34 + (y0 - 43 - y) * 0.3 + (i % 3), 9, 2, C[i % 2 ? 3 : 2]!); } b.c.globalAlpha = 1;
      for (let i = RINGS; i--;) { const [x, y] = at(i), r = i > RINGS - 8 ? Math.max(2, Math.round((RINGS - i) * 0.8)) : 6; if (!inView(b, x - 10, 20)) continue; if (i % 3 === 0 && i < RINGS - 2) { put(b, x, y, 1, y0 - 13 - y, N[6]!); man(b, x, y0 + (i % 2) * 5, f + i, i); } show(b, ring(r, i % 2), x - r - 2, y - r - 6); }
      const [hx, hy] = at(0); glow(b, hx - 40, hy, 90, 30, C[2]!, 0.05); put(b, hx + 9, hy + 4, 1, y0 - 18 - hy, N[6]!); man(b, hx + 9, y0 + 3, f, 1); show(b, head(), hx - 2, hy - 13 + Math.sin(t * 3.2) * 3);
      const pearl = Math.sin(t * 2.3) * 5; man(b, hx + 46, y0 + 5, f + 2, 2); put(b, hx + 48, hy + pearl, 1, y0 - 16 - hy - pearl, N[6]!); glow(b, hx + 48, hy + pearl - 3, 13, 11, P[3]!, 0.12); put(b, hx + 45, hy + pearl - 5, 7, 5, P[3]!); put(b, hx + 46, hy + pearl - 6, 5, 7, P[4]!); put(b, hx + 47, hy + pearl - 5, 2, 2, A[1]!);
    } },
  { id: 'burst', every: [200, 340], first: 150, secs: 44, // the sky opens: everybody runs for a roof, the gutters run over
    start(w, m) { m.at = 0; m.was = mine(w).rain; saw(w, 'a cloudburst'); },
    step(w, m, dt) { m.at += dt; const q = mine(w), k = smooth(0, 5, m.at) * smooth(44, 36, m.at); q.rain = m.was + (1.15 - m.was) * k; q.wind = 0.55 * k * (0.7 + 0.3 * Math.sin(m.at * 0.9)); const z = [11, 19.5, 29].map((a) => m.at - a).find((a) => a >= 0 && a < 0.9); q.flash = z === undefined ? 0 : 1 - z / 0.9; },
    end(w, m) { Object.assign(mine(w), { rain: m.was, wind: 0, flash: 0 }); },
    back(c, w, m) { const b = brush(c, w), t = m.at ?? 0; for (const [i, a] of [11, 19.5, 29].entries()) if (t >= a && t < a + 0.45) bolt(b, from(w) + cells(w) * (0.25 + 0.25 * i), 511 + i); },
    front(c, w, m) { const b = brush(c, w), t = m.at ?? 0, k = smooth(4, 9, t) * smooth(43, 36, t); if (k <= 0) return; for (const [X, y0, y1] of SPOUTS) if (inView(b, X - 3, 8)) { const n = Math.round((y1 - y0) * k); for (let j = 0; j < n; j++) put(b, X + Math.round(Math.sin(j * 0.13) * 1.2 + j * 0.05), y0 + j, (j + Math.floor(t * 40)) % 7 < 5 ? 2 : 1, 1, (j - Math.floor(t * 40) + 9999) % 5 < 2 ? A[1]! : A[0]!); if (n > y1 - y0 - 2) for (let i = 0; i < 7; i++) { const q = (t * 3 + i / 7) % 1; put(b, X + (i - 3) * (1 + q * 2.4), y1 - Math.sin(q * 3.14) * (5 + i % 3), 1, 1, A[1]!); } } } },
];
const SPOUTS: [number, number, number][] = [[182, 168, GY + 2], [222, 178, GY + 2], [257, 178, GY + 2], [341, 172, GY + 2], [451, 190, GY + 2], [500, 190, GY + 2], [AT + shop.x + 88, shop.y - 1, GY + 2], [903, 128, GY + 2], [1081, 135, GY + 2], [1164, 152, GY + 2], [1250, 119, GY + 2], [1340, 136, GY + 2]];
// The engine draws a moment in the pixels of the world; what is above paints in cells of the town and counts the camera itself, so it is moved back first.
const fixed = (f: Moment["back"]): Moment["back"] => f && ((c, w, m) => { c.save(); c.translate(w.cam, 0); f(c, w, m); c.restore(); });
export const moments: Moment[] = all.map((m) => ({ ...m, back: fixed(m.back), front: fixed(m.front) }));
