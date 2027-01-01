// Volcano at night, what is far: the sky of ash, the ranges, the cone with its rivers, and the bay that gives all of it back. The one light is the lava: every rock is lit from where the lava lies,
// by a map of how its light spreads. It is painted once, wider than the screen, and slides slower than what is near.
import { blur, clamp, clean, dith, dot, box, fbm, h2, halo, lift, line, noise2, paper, smooth } from './paper.ts';
import type { Pix, Table } from './paper.ts';
import { BOLT, D, E, F, PAL, R, S, W, pick } from './volcano-ink.ts';

interface Run { x: number; y: number; s: number; q: number; hot: number }   // a pixel of a river: how far down it lies, how far from the middle, how hot
export interface Far { pix: Pix; hz: number; cx: number; top: number; runs: Run[]; mouths: { x: number; w: number }[]; waves: Float32Array; flare: Uint8Array }

// A cloud is a heap of balls, each lit from where the light is.
export function ball(p: Pix, x: number, y: number, r: number, lx: number, ly: number, power: number, reach: number, ramp: number[], z: number, seed: number, dim = 0) {
  const vx = lx - x, vy = ly - y, far = Math.hypot(vx, vy) || 1, I = power / (1 + (far / reach) ** 2), ux = vx / far, uy = vy / far;
  for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) {
    if (i * i + j * j > r * r * 1.22) continue; const d = Math.sqrt(i * i + j * j) / (r * (0.9 + 0.2 * noise2((x + i) / 5, (y + j) / 5, seed)));
    if (d >= 1) continue;
    const n = Math.sqrt(1 - d * d), l = clamp((i / r) * ux + (j / r) * uy + 0.25 * n, 0, 1), up = clamp(-j / r * 0.5 + n * 0.3, 0, 1);
    dot(p, x + i, y + j, pick(ramp, 0.4 + up * 1.3 + I * l * ramp.length + (dith(Math.round(x + i), Math.round(y + j)) - 0.5) * 0.35 - dim), z);
  }
}

// OX: where the painting the owner chose begins on this wider sheet; it is W0 wide, and its noise is counted from there, so it stays what it was, cell for cell.
export const OX = 140, W0 = 480;
export function paintFar(w: number, h: number): Far {
  const p = paper(w, h), hz = Math.round(h * 0.685), cx = OX + Math.round(W0 * 0.655), top = Math.round(h * 0.265), N = w * h, runs: Run[] = [];
  const heat = new Float32Array(N), bump = new Float32Array(N), side = new Float32Array(N), flow = new Int32Array(N).fill(-1);
  const wide = (v: number) => 17 + 62 * v + W0 * 0.36 * v ** 2.5, H = hz + 6 - top;

  // ---- the sky: ember near the mountain, black far away, in long torn bands
  for (let y = 0; y < hz; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x - cx) / (W0 * 0.5), (y - hz) / (h * 0.62)), n = fbm((x - OX) / 90 + y / 60, y / 13, 5, 4);
    const low = smooth(0.2, 0.95, y / hz) ** 1.5 * smooth(1.25, 0.2, Math.abs(x - cx) / (W0 * 0.62)); p.px[y * w + x] = pick(E, 0.75 + low * 7 - d * 0.5 + (n - 0.5) * (2 + low * 4.4) + (dith(x, y) - 0.5) * 0.35);
  }
  // ---- the ash: out of the crater, up, and away to the left under the top of the picture
  const puffs: { x: number; y: number; r: number }[] = [];
  for (let k = 0; k < 230; k++) {
    const u = (k / 230) ** 0.85, a = h2(k, 1, 7), b = h2(k, 2, 7), bend = u ** 1.55, spread = 9 + u * 58;
    puffs.push({ x: cx - bend * W0 * 0.62 + (a - 0.5) * spread * (1.1 + u * 1.6), y: top - 8 - u ** 0.6 * (top + 2) + u * 20 + (b - 0.5) * spread * 0.75, r: 5 + u * 13 + h2(k, 3, 7) ** 2 * 13 });
    if (k % 3 === 0) puffs.push({ x: cx + bend * W0 * 0.42 + (a - 0.5) * spread, y: top - 10 - u ** 0.5 * (top + 6) + (b - 0.5) * spread * 0.5, r: 4 + u * 12 + h2(k, 4, 7) * 7 });
  }
  for (const sd of [-1, 1]) for (let k = 0; k < 150; k++) { const u = k / 150, x = cx + sd * (W0 * (sd < 0 ? 0.55 : 0.36) + u * 520); if (x > -30 && x < w + 30) ball(p, x + (h2(k, 6, 7) - 0.5) * 30, 2 + h2(k, 7, 7) * (sd < 0 ? 44 : 26) * (1 - u * 0.4), 8 + h2(k, 8, 7) * 17, cx, top + 50, 1.25, 120, E, 1, 40 + k % 9, -0.15); }   // and on, under the whole sky
  puffs.sort((a, b) => Math.hypot(b.x - cx, b.y - top) - Math.hypot(a.x - cx, a.y - top));
  for (const [k, q] of puffs.entries()) ball(p, q.x, q.y, q.r, cx - (cx - q.x) * 0.45, top + 50, 1.25, 120, E, 1, 40 + k % 9, -0.15);

  // ---- what stands behind: two ranges, the far one thin in the haze
  const range = (z: number, base: number, tall: number, step: number, seed: number, dip: number) => { for (let x = 0; x < w; x++) {
    const n = 1 - Math.abs(2 * fbm((x - OX) / step, seed, seed, 4) - 1), away = smooth(0, 1, Math.abs(x - cx) / (W0 * dip)), y0 = Math.round(base - tall * n ** 1.6 * away);
    for (let y = Math.max(0, y0); y < hz; y++) { const i = y * w + x; if (p.z[i]! > z) continue; p.z[i] = z; bump[i] = 1 - Math.abs(2 * noise2((x - OX + (y - y0) * (h2(Math.floor((x - OX) / 23), 1, seed) < 0.5 ? 0.6 : -0.6)) / 11, (y - y0) / 26, seed + 3) - 1); side[i] = (z === 2 ? 1.7 : 0.9) - (y - y0) / 60; }
  } };
  range(2, hz + 10, h * 0.42, 74, 15, 0.5); range(3, hz + 14, h * 0.5, 96, 24, 0.62);

  // ---- the cone: a round body, cut by gullies from the crater down
  const gully = (a: number, v: number) => { const n = 1 - Math.abs(2 * noise2(a * 4.2 + v * 0.8, v * 1.6, 61) - 1), m = 1 - Math.abs(2 * noise2(a * 10 - v * 1.4, v * 4, 62) - 1); return n * 0.64 + m * 0.36; };
  for (let y = top - 6; y < hz; y++) for (let x = 0; x < w; x++) {
    const v = (y - top) / H, r = wide(Math.max(0, v)) * (0.93 + 0.15 * noise2(y / 13, x < cx ? 1 : 9, 71)), u = (x - cx) / r;
    if (Math.abs(u) >= 1 || y < top + Math.abs(u) * -4 + 5 * noise2((x - OX) / 6, 3, 72) - 2) continue;
    const i = y * w + x, a = Math.asin(u); p.z[i] = 4; bump[i] = gully(a, v) * (0.4 + v); side[i] = u;
  }
  // ---- the rivers
  const mouths: { x: number; w: number }[] = [];
  const river = (a0: number, a1: number, v0: number, v1: number, w0: number, w1: number, seed: number, hot: number, amp = 0.16) => {
    let s = 0, lx = 0, ly = 0;
    for (let k = 0, n = Math.round((v1 - v0) * 900); k <= n; k++) {
      const v = v0 + (v1 - v0) * k / n, q = k / n, a = a0 + (a1 - a0) * q ** 0.8 + (noise2(v * 9, 1, seed) - 0.5) * amp * 2 * smooth(0, 0.12, q) + (noise2(v * 26, 2, seed) - 0.5) * amp * 0.5;
      const x = cx + wide(v) * Math.sin(a), y = top + v * H; if (k) s += Math.hypot(x - lx, y - ly); lx = x; ly = y;
      const hw = (w0 + (w1 - w0) * q ** 1.6) * (0.75 + 0.5 * noise2(v * 18, 3, seed)) * 0.5;
      for (let j = -Math.ceil(hw * 0.5); j <= hw * 0.5; j++) for (let i = -Math.ceil(hw); i <= hw; i++) {
        const X = Math.round(x + i), Y = Math.round(y + j); if (X < 0 || X >= w || Y < 0 || Y >= hz || p.z[Y * w + X] !== 4) continue;
        const o = Y * w + X, c = Math.min(1, Math.abs(i) / (hw + 0.3)); if (flow[o]! >= 0) { const e = runs[flow[o]!]!; if (e.q > c) { e.q = c; e.s = s; } e.hot = Math.max(e.hot, hot); continue; }
        flow[o] = runs.length; runs.push({ x: X, y: Y, s, q: c, hot: hot * (1 - 0.25 * q) }); heat[o] = 1;
      }
    }
    if (v1 >= 0.99) mouths.push({ x: lx, w: w1 });
  };
  river(-0.1, -0.5, 0, 1, 5, 21, 81, 1); river(-0.34, -0.14, 0.4, 1, 3, 10, 85, 0.92); river(0.35, 0.72, 0, 1, 4, 11, 83, 0.95); river(-0.6, -1.06, 0.02, 0.74, 2.5, 3, 84, 0.8); river(0.5, 0.3, 0.42, 0.86, 2.5, 3, 86, 0.8); river(-0.5, -0.86, 0.6, 1, 3, 8, 87, 0.85);
  for (let x = cx - 15; x <= cx + 15; x++) { const y = Math.round(top + 1 + 3 * noise2((x - OX) / 6, 3, 72)), d = Math.abs(x - cx) / 15; for (let k = 0; k < 4 - d * 3; k++) { const o = (y + k) * w + x; if (flow[o]! < 0) { flow[o] = runs.length; runs.push({ x, y: y + k, s: k, q: d * 0.5, hot: 1.1 }); heat[o] = 2.2; p.z[o] = 4; } } }

  // ---- the light: the lava's own, spread three times, near, middle and far
  const near = blur(heat, w, h, 2), mid = blur(heat, w, h, 9), wideL = blur(heat, w, h, 30), L = new Float32Array(N);
  for (let i = 0; i < N; i++) L[i] = near[i]! * 0.55 + mid[i]! * 1.5 + wideL[i]! * 2.6;
  for (let y = 1; y < hz; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, z = p.z[i]!; if (z < 2 || flow[i]! >= 0) continue;
    const bx = (p.z[i + 1] === z ? bump[i + 1]! : bump[i]!) - (p.z[i - 1] === z ? bump[i - 1]! : bump[i]!), by = (p.z[i + w] === z ? bump[i + w]! : bump[i]!) - (p.z[i - w] === z ? bump[i - w]! : bump[i]!);
    let gx = mid[i + 1]! - mid[i - 1]! + (wideL[i + 1]! - wideL[i - 1]!) * 2, gy = mid[i + w]! - mid[i - w]! + (wideL[i + w]! - wideL[i - w]!) * 2; const g = Math.hypot(gx, gy) || 1; gx /= g; gy /= g;
    const face = clamp(0.42 - (bx * gx + by * gy) * 5.5, 0, 1.5), l = L[i]! * face;
    let v = 0.55 + bump[i]! * 0.9 - bx * 3 + l * 7.4;
    if (z === 4) v += 0.35 - Math.abs(side[i]!) * 0.6; else v = z === 2 ? 0.9 + bump[i]! * 1.1 + (x < cx ? -bx : bx) * 5 + l * 3 : 0.5 + bump[i]! * 1.3 + (x < cx ? -bx : bx) * 9 + l * 3 + Math.max(0, side[i]!) * 0.6;
    if (p.z[i - w]! < z) v += 1.4;
    p.px[i] = z === 2 ? pick(E, v * 0.75) : pick(R, v + (dith(x, y) - 0.5) * 0.3);
  }
  clean(p, 2);

  const m: Far = { pix: p, hz, cx, top, runs, mouths, waves: Float32Array.from({ length: w * 4 }, (_, i) => { const x = (i >> 2) - OX, a = x * (i & 2 ? 0.043 : 0.11); return i & 1 ? Math.cos(a) : Math.sin(a); }), flare: new Uint8Array(N) };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (p.z[y * w + x]! > 4) continue; const d = 1 - Math.hypot((x - cx) / 215, (y - top + 3) / 135); if (d > 0) m.flare[y * w + x] = Math.max(0, Math.floor(d ** 1.6 * 46 + (dith(x, y) - 0.5) * 7)); }
  for (const q of mouths) halo(p, q.x, hz - 1, q.w * 1.6 + 8, 12, GLOW, 7);
  sea(p, m, 0, 0);
  return m;
}
export const GLOW = [lift(PAL, '#FF5A10', 0.07), lift(PAL, '#FF6A18', 0.16), lift(PAL, '#FF8424', 0.3)], FLASH = [lift(PAL, '#8478C0', 0.25), lift(PAL, '#A698F0', 0.5)];

// A colour as the black water gives it back: a few steps down its own ramp.
const under = (n: number): Table => { const t = Uint8Array.from(PAL, (_, i) => i), down = (r: number[], k: number, to: number) => r.forEach((c, i) => { t[c] = i - k < 0 ? to : r[i - k]!; }); down(F, n + 2, R[5]!); down(E, n, W[0]!); down(R, n, W[0]!); down(S, n + 2, W[2]!); down(D, 9, W[1]!); t[BOLT] = S[2]!; if (n === 1) { t[E[0]!] = W[1]!; t[E[1]!] = W[2]!; } return t; };

// The bay gives back what stands over it, row by row, broken by the swell.
const MIRROR = under(1), SHINE = under(2);
function sea(p: Pix, m: Far, t: number, off: number) {   // off: where on the wide sheet this piece of it begins
  const { w, h, px, z } = p, { hz } = m;
  for (let y = hz; y < h; y++) {
    const d = y - hz, from = hz - 1 - Math.round(d * 1.55), k = d / (h - hz), sway = Math.sin(y * 0.9 + t * 1.1) * (0.6 + k * 3) + Math.sin(y * 0.37 - t * 0.7) * k * 5, row = y * w, b1 = y * 1.7 + t * 0.6, b2 = -y * 0.8 - t * 0.45, c1 = Math.cos(b1), s1 = Math.sin(b1), c2 = Math.cos(b2), s2 = Math.sin(b2);   // the sum of two sines, taken apart so that each pixel only multiplies
    for (let x = 0; x < w; x++) {
      const i = row + x; if (z[i]! > 5) continue;
      const n = m.waves[(x + off) * 4]! * c1 + m.waves[(x + off) * 4 + 1]! * s1 + m.waves[(x + off) * 4 + 2]! * c2 + m.waves[(x + off) * 4 + 3]! * s2, X = clamp(Math.round(x + sway), 0, w - 1), Y = clamp(from + (n > 1.1 ? 5 : 0), 0, hz - 1), c = px[Y * w + X]!;
      px[i] = n < -1.15 ? SHINE[c]! : MIRROR[c]!;
    }
  }
}

const VEIL = [S[0]!, S[0]!, S[1]!, S[2]!, S[3]!, S[4]!], VEIL2 = [E[1]!, S[0]!, S[0]!, S[1]!, S[2]!];

// What moves, on a piece of the sheet (off, as wide as the screen). burst from 0 to 1: how much the mountain speaks; bolt: when the last lightning struck, in seconds of t.
export function moveFar(p: Pix, m: Far, t: number, off: number, burst: number, stormy = 0, steam = 0, struck = 9) {
  const { w, h, px, z } = p, { hz, top } = m, cx = m.cx - off;
  for (let y = 0; y < h; y++) { const a = y * m.pix.w + off; px.set(m.pix.px.subarray(a, a + w), y * w); z.set(m.pix.z.subarray(a, a + w), y * w); }
  // the lava runs: crusts, dark plates that ride down on it, and the hot seams between them
  for (const r of m.runs) {
    const x = r.x - off; if (x < 0 || x >= w) continue;
    const a = r.s * 0.13 - r.q * 0.7 - t * 0.5, i = Math.floor(a), f = a - i, u = f * f * (3 - 2 * f), c = (r.x - OX) / 4.5, q = Math.floor(c), e = c - q, n = (h2(i, q, 5) * (1 - u) + h2(i + 1, q, 5) * u) * (1 - e) + (h2(i, q + 1, 5) * (1 - u) + h2(i + 1, q + 1, 5) * u) * e, wave = Math.sin(r.s * 0.05 - t * 0.9) * 0.7;
    px[r.y * w + x] = pick(F, (6.9 - r.q * r.q * 4.4 - (n > 0.55 ? 2.4 + (n > 0.78 ? 1.3 : 0) : 0) + wave * 0.5) * Math.min(1.1, r.hot) - Math.min(1.2, r.s / 260) + burst);
  }
  // the ash rolls out of the crater
  for (let k = 0; k < 9; k++) { const a = (t * 0.055 + k / 9) % 1; ball(p, cx - a ** 1.6 * 34 + Math.sin(k * 2.4) * (3 + a * 9), top - 3 - a * 34, 5 + a * 9, cx, top + 5, 1.35 + burst * 0.8, 38, E, 1, 50 + k, a * a * 1.2); }
  // lightning in it
  const own = struck < 0.7, beat = own ? 900 + Math.round((t - struck) * 10) : Math.floor(t / 4.6), age = own ? struck + 0.01 : stormy > 0 ? 9 : t - beat * 4.6 - h2(beat, 1, 8) * 3.4;   // in a storm the moment says when it strikes, for the animals start at it
  if (age > 0 && age < 0.7 && (own || h2(beat, 2, 8) < 0.62 || burst > 0.2)) {
    const on = age < 0.16 || (age > 0.28 && age < (own ? 0.6 : 0.42)), x0 = OX - off + W0 * (0.3 + 0.5 * h2(beat, 3, 8)), y0 = 8 + h2(beat, 4, 8) * 14;
    if (on) {
      halo(p, x0, y0 + 14, own ? 120 : 74, own ? 64 : 40, FLASH, 1, 0.6);
      let x = x0, y = y0; for (let k = 0; k < (own ? 24 : 15); k++) { const nx = x + (h2(beat, 10 + k, 8) - 0.5) * 15, ny = y + 3 + h2(beat, 30 + k, 8) * 4; line(p, x, y, nx, ny, BOLT, 1); if (k < 9) line(p, x + 1, y, nx + 1, ny, F[8]!, 1); if (h2(beat, 50 + k, 8) < 0.3) line(p, nx, ny, nx + (h2(beat, 70 + k, 8) - 0.5) * 30, ny + 9, S[3]!, 1); x = nx; y = ny; }
    }
  }
  if (burst > 0) { // fire out of the mountain
    const steps = [null, GLOW[0]!, GLOW[1]!, GLOW[2]!, GLOW[2]!]; for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const v = m.flare[y * m.pix.w + x + off]! * burst; if (v > 9 && z[i]! < 5) { const q = steps[Math.min(4, v / 9 | 0)]!; px[i] = q[px[i]!]!; } }
    for (let k = 0; k < 300; k++) { const life = 2.8 + h2(k, 1, 12) * 1.6, a = ((t + h2(k, 2, 12) * life) % life), vx = (h2(k, 3, 12) + h2(k, 5, 12) - 1) * 62, vy = -(26 + h2(k, 4, 12) ** 0.7 * 46) * burst, x = cx + vx * a, y = top + vy * a + 17 * a * a; const n = k % 9 === 0 ? 4 : a < 1.1 ? 3 : 2; box(p, x, y, n, n - (k & 1), pick(F, 8.4 - a * 2), 5); for (let q = 1; q < 4; q++) dot(p, x - vx * 0.045 * q, y - (vy + 34 * a) * 0.045 * q, pick(F, 5.5 - a * 1.4 - q), 5); }
  }
  for (let k = 0; k < 170; k++) { // embers
    const life = 9 + h2(k, 1, 13) * 9, a = (t + h2(k, 2, 13) * life) / life % 1, x = cx + (h2(k, 3, 13) - 0.5) * W0 * (k < 74 ? 0.9 : 2.6) - a * 40 + Math.sin(t * 0.8 + k) * 3, y = hz - 10 - a * hz * (0.5 + 0.5 * h2(k, 4, 13));
    if (h2(k, Math.floor(t * 5), 14) > 0.12) dot(p, x, y, pick(F, 5.6 - a * 5), 6);
  }
  sea(p, m, t, off);
  for (const [n, q] of m.mouths.entries()) for (let k = 0; k < 11 + Math.round(steam * 9); k++) { // steam where the lava meets the water; steam from 0 to 1: a whole tongue of it goes in
    const a = (t * 0.07 + k / 11 + n * 0.37 + (k > 10 ? 0.05 : 0)) % 1, big2 = Math.min(1.25, q.w / 14) * (1 + steam * 0.9); const X = q.x - off + (h2(k, n, 15) - 0.5) * q.w * 1.2 - a * 26, Y = hz + 1 - a * 40 * big2, r = (2 + Math.sin(Math.min(1, a * 1.25) * 3.1) * 6) * big2; for (const [u, v, g] of [[-0.8, 0.2, 0.6], [0.8, 0.3, 0.55], [0, 0, 1], [0.3, -0.7, 0.5]]) ball(p, X + u! * r, Y + v! * r, r * g!, q.x - off + 6, hz + 6, 1 - a * 0.5, 42, a > 0.6 ? VEIL2 : VEIL, 5, 60 + k, a * 0.9);
  }
}
