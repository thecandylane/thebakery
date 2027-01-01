// Depth: the sea as planes that slide past each other at their own pace. A bed that runs back to a horizon, rock stacks from the bed to the surface
// at three distances, the canyon that splits the bed, a kelp forest that reaches the light, and dark shapes close to the glass.
// Still things are painted in art pixels (one cell = G screen pixels) on small canvases when the scene or the screen changes; world-view.ts blows them up.
import { G, T, WW, COLS, CORAL, bedH, clamp, h2, mix, noise, rng, snap } from './core.ts';

type C = CanvasRenderingContext2D;
export const PLANES = [{ z: 0.36, haze: 0.64 }, { z: 0.64, haze: 0.34 }, { z: 1, haze: 0 }];   // z: how fast it slides (1 is the bed); haze: how much water lies in front of it
export const spanOf = (z: number, W: number) => Math.ceil(((WW - W) * z + W) / G);             // cells across the whole of a plane
export const horizon = (w: any) => Math.round(w.H - (w.H - w.top) * 0.27);                      // where the bed ends, on the screen
const zAt = (w: any, y: number) => 0.3 + 0.8 * clamp((y - horizon(w)) / (w.H - horizon(w)), 0, 1);
const yOf = (w: any, z: number) => horizon(w) + (z - 0.3) / 0.8 * (w.H - horizon(w));
export function waterAt(w: any, y: number) { const wt = w.scene.water, k = clamp((y - w.top) / Math.max(1, w.H - w.top), 0, 1) * 3, i = Math.min(2, Math.floor(k)); return mix(wt[i], wt[i + 1], k - i); }

const ROCK = ['#101A2B', '#22334B', '#3B5068', '#5F7788', '#8CA2A6', '#C5D2C0'];

// ---- what grows on a stack, by depth: plates and branches in the light, fans and domes below, sponges in the dark
function growth(c: C, x: number, y: number, side: number, v: number, seed: number, tint: (h: string) => string) {
  const r = rng(seed), col = CORAL[Math.floor(r() * CORAL.length)]!.map(tint), q = r();
  if (v < 0.4 && side && q < 0.55) { // a plate that juts out into the light
    const n = 8 + Math.floor(r() * 11), x0 = side > 0 ? x - 3 : x - n + 3;
    c.fillStyle = col[2]!; c.fillRect(x0, y, n, 1); c.fillStyle = col[1]!; c.fillRect(x0 + 1, y + 1, n - 2, 1); c.fillStyle = col[0]!; c.fillRect(x0 + 3, y + 2, n - 6, 1);
    for (let i = 0; i < n; i += 2) if (r() < 0.6) { c.fillStyle = col[2]!; c.fillRect(x0 + i, y - 1, 1, 1); }
  } else if (v < 0.75 && side && q < 0.8) { // a fan, open to the current
    const R = 5 + Math.floor(r() * 5);
    for (let j = 0; j <= R; j++) for (let i = 0; i <= R; i++) {
      const d = Math.hypot(i, j), a = Math.atan2(j, i);
      if (d > R || d < 1) continue;
      if (Math.floor(a * 6) % 2 && Math.round(d) % 3) continue;
      c.fillStyle = d > R - 1.5 ? col[2]! : col[Math.floor(a * 6) % 2]!; c.fillRect(x + side * i, y - j, 1, 1);
    }
  } else if (v > 0.6 && q < 0.6) { // tube sponges
    const n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) { const th = 4 + Math.floor(r() * 7), tx = x + k * 3 - n; c.fillStyle = col[0]!; c.fillRect(tx, y - th, 2, th); c.fillStyle = col[1]!; c.fillRect(tx, y - th, 1, th); }
  } else { // a dome, lit from the left
    const R = 2 + Math.floor(r() * 4);
    for (let j = 0; j <= R; j++) { const hw = Math.round(Math.sqrt(R * R - j * j)); for (let i = -hw; i <= hw; i++) { c.fillStyle = i + (R - j) < 0 ? col[2]! : i < hw - 1 ? col[1]! : col[0]!; if ((i * 2 + j) % 5) c.fillRect(x + i, y - j, 1, 1); } }
  }
}

// ---- one stack of rock: a round body lit from the upper left, with ledges and undercuts
interface Stack { x: number; top: number; base: number; half: number; seed: number; lush: number }
function stack(c: C, o: Stack, tint: (h: string, y: number) => string) {
  const tall = o.base - o.top, body: [number, number][] = [], gap = rng(o.seed + 5);
  let shelf = 6, next = 12 + gap() * 26, reach = 1.1;   // ledges at uneven heights, each juts out its own way
  for (let y = o.top; y < o.base; y++) {
    const v = (y - o.top) / tall;
    if (++shelf > next) { shelf = 0; next = 10 + gap() * 44; reach = 1.03 + gap() * 0.2; }
    let hw = o.half * (0.5 + 0.35 * v + 0.6 * v ** 5) * (0.78 + 0.5 * noise(y / 17, o.seed)) + noise(y / 4, o.seed + 2) * 2.5;
    hw = Math.round(Math.max(3, hw * (shelf < 3 ? reach : shelf < 9 ? 1.93 - reach : 1) * Math.min(1, 0.45 + (y - o.top) / 9)));
    const cx = Math.round(o.x + (noise(y / 46, o.seed + 1) - 0.5) * o.half * 1.1), pal = ROCK.map((h) => tint(h, y));
    body.push([cx, hw]);
    for (let i = -hw, from = -hw, was = -1; i <= hw + 1; i++) {
      let s = -2;
      if (i <= hw) {
        const u = i / (hw + 0.5), n = Math.sqrt(1 - u * u);
        const l = 0.2 + 0.34 * n - u * 0.36 + (noise((cx + i) / 6 + y / 40, o.seed + 5) - 0.5) * 0.3 + (noise(y / 8 + i / 30, o.seed + 6) - 0.5) * 0.26 + (shelf < 2 ? 0.18 : shelf < 8 ? (1 - reach) * 1.1 : 0) - v * 0.1;
        s = clamp(Math.floor((l + ((i + y) & 1 ? 0.03 : -0.03)) * 7), 0, 5);
      }
      if (s !== was) { if (was >= 0) { c.fillStyle = pal[was]!; c.fillRect(cx + from, y, i - from, 1); } from = i; was = s; }
    }
  }
  const r = rng(o.seed + 77);
  for (let k = 0; k < o.lush; k++) {
    const j = Math.floor(tall * (0.05 + 0.9 * r())), [cx, hw] = body[j]!, side = r() < 0.62 ? (r() < 0.5 ? -1 : 1) : 0, y = o.top + j;
    growth(c, side ? cx + side * (hw - 1) : cx + Math.round((r() - 0.5) * hw * 1.4), y, side, j / tall, Math.floor(r() * 65536), (h) => tint(h, y));
  }
}

// Paints plane i of the scene: the stacks that stand on it.
export function paintPlane(c: C, w: any, i: number) {
  const { z, haze } = PLANES[i]!, sc = w.scene, span = spanOf(z, w.W), sea = Math.round(w.top / G), tint = (h: string, y: number) => (haze ? mix(h, waterAt(w, y * G), haze) : h);
  const foot = (x: number) => Math.round((i === 2 ? w.H - Math.max(24, bedH(sc, x * G)) + 12 : yOf(w, z)) / G), deep = Math.round(w.H / G) - sea;
  const put = (x: number, top: number, half: number, k: number, lush: number) => { if (x > -half && x < span + half) stack(c, { x: Math.round(x), top: Math.round(top), base: foot(x), half, seed: sc.seed * 131 + i * 17 + k, lush }, tint); };
  if (i === 2) { // three on the bed itself; two of them break the surface
    const b = sc.buoy / G;
    put(b - 330, sea - 9, 21, 1, 46);
    put(b + 150, sea + deep * 0.36, 15, 2, 30);
    put(Math.min((WW - 260) / G, (sc.trench ? sc.trench.b : sc.buoy + 900) / G + 230), sea - 7, 23, 3, 46);
    return;
  }
  const n = i ? 6 : 7, half = i ? 17 : 15;
  for (let k = 0; k < n; k++) {
    const q = h2(k, i, sc.seed + 3), x = (k + 0.25 + 0.5 * h2(k, i, sc.seed + 4)) * span / n;
    put(x, sea + deep * (k % 3 === 1 ? -0.012 : 0.12 + 0.42 * q), half * (0.7 + 0.6 * q), 10 + k, i ? 26 : 10);
    if (i === 1 && k % 3 === 0) { // a sea arch: a second leg, and a span of rock between the two
      const y0 = sea + deep * (0.16 + 0.42 * q), w2 = 52 + Math.round(q * 20);
      put(x + w2, y0 - 6, half * 0.75, 30 + k, 18);
      for (let a = 0; a <= w2; a++) {
        const u = a / w2, under = Math.round(y0 + 22 - Math.sin(u * Math.PI) * 11), over = Math.round(y0 + 5 - Math.sin(u * Math.PI) * 7 + noise(a / 6, sc.seed + k) * 4);
        for (let y = over; y < under; y++) { const l = (y - over) / (under - over); c.fillStyle = tint(ROCK[clamp(Math.floor(4.4 - l * 4 + noise(a / 5 + y / 7, k + 8) * 1.4 - 0.7), 0, 5)]!, y); c.fillRect(Math.round(x) + a, y, 1, 1); }
        if (a % 13 === 6) growth(c, Math.round(x) + a, over, 0, 0.3, sc.seed + a + k, (h) => tint(h, over));
      }
    }
  }
}

// ---- the bed behind the front edge, in perspective, and the canyon that splits it. c is a canvas of cells: W / G across, from the horizon down.
const SAND = ['#8A7852', '#AE9869', '#CDB57C', '#E6D4A0'], STONE = ['#39465A', '#56657A', '#7A8A99', '#A3B1BA'], PIT = ['#050914', '#0B1428', '#16233F', '#263855', '#3E5470', '#5C7288'];
export function paintFlat(c: C, w: any) {
  const sc = w.scene, y0 = horizon(w), rows = Math.ceil((w.H - y0) / G), cols = Math.ceil(w.W / G), tr = sc.trench;
  c.clearRect(0, 0, cols, rows);
  for (let j = 0; j < rows; j++) {
    const y = y0 + j * G, z = zAt(w, y), D = 7 / z, near = j / rows, haze = 0.86 * (1 - near) ** 1.25 + 0.1, fog = waterAt(w, y0 - 20), tone = (h: string) => mix(h, fog, haze);
    const sand = SAND.map(tone), stone = STONE.map(tone), pit = PIT.map((h) => mix(h, fog, haze * 0.75)), f = Math.floor(D * 1.3), fu = D * 1.3 - f;
    const mid = tr ? (tr.a + tr.b) / 2 + (noise(D * 0.42, sc.seed + 9) - 0.5) * 900 * (1 - near) : 0, half = tr ? (tr.b - tr.a) / 2 * (0.75 + 0.5 * noise(D * 0.9, sc.seed + 12)) * (0.8 + 0.3 * near) : 0;
    let was = '', from = 0;
    for (let i = 0; i <= cols; i++) {
      let col = '';
      if (i < cols) {
        const X = (i * G - w.W / 2) / z + w.cam + w.W / 2, q = tr ? (X - mid) / half : 9, n = noise(X / 95, sc.seed + 40 + f) * (1 - fu) + noise(X / 95, sc.seed + 41 + f) * fu;
        if (Math.abs(q) < 1) { // down the canyon: stepped walls, the right one lit, and a cold light in the deep
          const e = 1 - Math.abs(q), step = Math.floor((e + (noise(X / 26, f + 3) - 0.5) * 0.09) * 7);
          if (e > 0.72) col = mix(pit[0]!, '#35E0CE', clamp((e - 0.72) * 2.6 * (0.55 + 0.6 * noise(D * 2 + X / 60, 5)), 0, 0.85));
          else col = pit[clamp((q > 0 ? 5 : 3) - step, 0, 5)]!;
        } else {
          const rip = (D * 5 + noise(X / 150, sc.seed + 60) * 2.4) % 1 < 0.2 ? 1 : 0, rim = tr && Math.abs(q) < 1.12 ? 1 : 0, rock = n + rim * 0.5 > 0.66;
          col = (rock ? stone : sand)[clamp(Math.floor(n * 3.1) - (rock ? 1 : 0) + rip + rim, 0, 3)]!;
        }
      }
      if (col !== was) { if (was) { c.fillStyle = was; c.fillRect(from, j, i - from, 1); } was = col; from = i; }
    }
  }
}

// ---- the front of the bed: a lip you stand on, then a cut face with layers of rock in it. Drawn in screen pixels, base is the foot of the canvas.
const FACE = [ // lip, light, body, dark, for sand, rock and coral rock
  ['#F2E3B4', '#D9C38C', '#A98F60', '#5E4F3A'], ['#B4C0CB', '#8492A2', '#55626F', '#242D3B'], ['#EBC4B8', '#C28F88', '#875C66', '#3E2A3A'],
];
export function paintBed(c: C, sc: any, base: number) {
  const memo = new Map<number, string>(), col = (m: number, k: number, d: number) => { const id = m * 100 + k * 10 + d; let v = memo.get(id); if (!v) memo.set(id, v = mix(FACE[m]![k]!, '#081222', d * 0.13)); return v; };
  for (let x = 0; x < WW / G; x++) {
    const X = x * G + 1, h = bedH(sc, X);
    if (h <= 0) continue;
    const m = sc.mat[Math.min(COLS - 1, Math.floor(X / T))], hc = Math.round(h / G + noise(x / 5, sc.seed) * 1.6 - 0.8), y0 = Math.round(base / G) - hc, slope = bedH(sc, X + 9) - bedH(sc, X - 9), lit = slope > 8 ? -1 : slope < -8 ? 1 : 0, bend = noise(x / 24, sc.seed + 2) * 14;
    let was = '', from = 0;
    for (let v = 0; v <= hc; v++) {
      let s = '';
      if (v < hc) {
        if (v < 5) s = col(m, v < 1 ? 0 : h2(x >> 1, v, sc.seed) < 0.18 ? 2 : v < 4 ? 1 : 0, 0);         // the flat top, seen from a little above, ending in a bright edge
        else if (v < 7) s = col(m, 3, 1);                                                                 // the shadow under the edge
        else { const layer = Math.floor((v + bend) / 6), dark = clamp(Math.floor(v / 13) + lit + (h2(x >> 2, v >> 1, sc.seed + 1) < 0.12 ? 1 : 0), 0, 5); s = col(m, 2, clamp(dark + (layer % 3 === 1 ? 1 : 0), 0, 6)); }
      }
      if (s !== was) { if (was) { c.fillStyle = was; c.fillRect(x * G, (y0 + from) * G, G, (v - from) * G); } was = s; from = v; }
    }
  }
}

export function footOf(sc: any, X: number): string { // the colour of the cut face where it meets the foot of the screen: the rock of the cave goes on from it (deep.ts)
  const m = sc.mat[clamp(Math.floor(X / T), 0, COLS - 1)], hc = Math.round(bedH(sc, X) / G), layer = Math.floor((hc + noise(X / G / 24, sc.seed + 2) * 14) / 6);
  return mix(FACE[m]![2]!, '#081222', clamp(Math.floor(hc / 13) + (layer % 3 === 1 ? 1 : 0), 0, 6) * 0.13);
}

// ---- what moves
export const groveOf = (sc: any) => sc.buoy - 1560;   // where the kelp forest starts
export function drawForest(c: C, w: any, t: number) { // giant kelp, from the bed to the surface, where it spreads out
  const x0 = groveOf(w.scene);
  if (x0 + 560 < w.cam || x0 - 60 > w.cam + w.W) return;
  for (let i = 0; i < 13; i++) {
    const x = x0 + (i + h2(i, 1, 71) * 1.4) * 40, base = w.H - Math.max(24, bedH(w.scene, x)), tall = base - w.top - 6, back = i % 3 === 0, n = Math.floor(tall / 6), bow = (h2(i, 2, 71) - 0.5) * 90;
    for (let j = 0; j < n; j++) {
      const u = j / n, px = snap(x + Math.sin(u * 3.1) * bow + Math.sin(t * 0.55 + i * 1.3 + u * 5) * 16 * u + Math.sin(t * 0.23 + i) * 14 * u * u), py = snap(base - j * 6);
      c.fillStyle = back ? '#1C5340' : u > 0.75 ? '#8FB04A' : '#3E7F4A'; c.fillRect(px, py, back ? G : 2 * G, 6);
      if (j % 5 === i % 5) { // a blade that hangs from its float
        const d = Math.floor(j / 5) % 2 ? 1 : -1, len = 3 + Math.floor(h2(i, j, 72) * 3), leaf = back ? '#17452F' : u > 0.75 ? '#B9CE62' : '#2E6B3E';
        c.fillStyle = back ? '#2B6645' : '#D9B85A'; c.fillRect(px + d * 2 * G, py, G, G);
        c.fillStyle = leaf; for (let k = 0; k < len; k++) c.fillRect(d > 0 ? px + (3 + k * 2) * G : px - (3 + k * 2) * G, py + Math.round(k * k * 0.5 + Math.sin(t * 0.9 + j + i)) * G, 2 * G, (k < len - 1 ? 2 : 1) * G);
      }
    }
    c.fillStyle = back ? '#2B6645' : '#A6BF56'; c.fillRect(snap(x - 24 + Math.sin(t * 0.4 + i) * 8), snap(w.top + 9), 30 + (i % 4) * 9, G);
  }
}
export function drawNear(c: C, w: any) { // close to the glass: dark rock along the foot of the screen, sliding faster than the bed
  const z = 1.55, gap = 560, first = Math.floor(w.cam * z / gap) - 1;
  c.fillStyle = mix(w.scene.water[3], '#01040C', 0.45);
  for (let k = first; k < first + Math.ceil(w.W / gap) + 3; k++) {
    if (h2(k, 1, 81) < 0.25) continue;
    const x = (k + 0.2 + 0.6 * h2(k, 2, 81)) * gap - w.cam * z, wd = 60 + h2(k, 3, 81) * 110, ht = 26 + h2(k, 4, 81) * 38;
    for (let i = -wd; i < wd; i += 6) { const e = Math.sqrt(1 - (i / wd) ** 2) * ht * (0.75 + 0.5 * noise(i / 22, k + 90)); c.fillRect(snap(x + i), snap(w.H - e), 6, e + G); }
  }
}
