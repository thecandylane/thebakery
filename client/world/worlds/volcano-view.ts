// Volcano on the screen: the far plane slides slowly and moves at fifteen pictures a second, the near one is painted once and what moves on it lies in a sheet of its own. Each is as large as the art, not as the screen, and blown up.
import { rgb } from '../core.ts';
import { G, box, clamp, dot, h2, noise2, paper } from './paper.ts';
import type { Ctx, Pix } from './paper.ts';
import { drake } from './volcano-drake.ts';
import { OX, ball, moveFar, paintFar } from './volcano-far.ts';
import type { Far } from './volcano-far.ts';
import { E, F, L, PAL, S, pick } from './volcano-ink.ts';
import { NX, WIDE, groundUp, moveNear, paintNear } from './volcano-near.ts';
import type { Near } from './volcano-near.ts';
import { vol } from './volcano-minds.ts';
import { groundY } from './volcano-places.ts';

export const INK = Uint32Array.from(PAL, (v, i) => { const [r, g, b] = rgb(v); return i ? (255 << 24 | b! << 16 | g! << 8 | r!) >>> 0 : 0; });
const FARW = 1130, SLOW = 0.35, PUFF = [S[1]!, S[2]!, S[3]!, S[4]!], SMOKE = [E[0]!, E[1]!, E[2]!, S[1]!];
interface Sheet { p: Pix; c: HTMLCanvasElement; x: Ctx; d: ImageData; v: Uint32Array }
const sheet = (w: number, h: number): Sheet => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!, d = x.createImageData(w, h); return { p: paper(w, h), c, x, d, v: new Uint32Array(d.data.buffer) }; };
const put = (s: Sheet) => { const v = s.v, px = s.p.px; for (let i = 0; i < v.length; i++) v[i] = INK[px[i]!]!; s.x.putImageData(s.d, 0, 0); };

let far: Far | null = null, near: Near | null = null, land: Sheet | null = null, fern: Sheet | null = null, back: Sheet | null = null, live: Sheet | null = null, tall = 0, drawn = { t: -9, off: -1, burst: -1 };
export function ready(h: number) { if (far && tall === h) return; tall = h; far = paintFar(FARW, h); near = paintNear(h); land = fern = back = live = null; drawn = { t: -9, off: -1, burst: -1 }; }

// smoke out of the chimneys, steam out of the pans and the cracks
function vents(p: Pix, m: Near, t: number, off: number, wind: number) {
  for (const q of m.vents) { const x = q.x - off; if (x < -40 || x > p.w + 40) continue; const n = 7; for (let k = 0; k < n; k++) { const a = (t * 0.09 + k / n + h2(q.x, 1, 77)) % 1, r = (1 + a * 4.6) * q.big; ball(p, x + Math.sin(a * 5 + k * 2 + q.x) * 2.4 * a + a * a * (6 + wind * 22), q.y - a * 32 * q.big, r, x, q.y + 6, 1 - a * 0.7, 26, q.col ? SMOKE : PUFF, 9, 80 + k, a * (q.col ? 1.4 : 1.1)); } }
}
// the whole picture as numbers, for the checks and the pictures made without a page
export function frame(w: number, h: number, t: number, cam = 1180, burst = 0, o: { wake?: number; steam?: number; storm?: number; wind?: number } = {}) {
  ready(h); const a = paper(w, h), b = paper(w, h), fo = clamp(Math.round(OX + (cam - 1180) * SLOW / G), 0, FARW - w), no = Math.floor(cam / G), out = new Uint32Array(w * h);
  moveFar(a, far!, t, fo, burst, o.storm ?? 0, o.steam ?? 0); moveNear(b, near!, t, no, o.wind ?? 0); vents(b, near!, t, no, o.wind ?? 0); drake(b, NX + 415 - no, h - Math.round(groundUp(NX + 415, h)) + 1, t, o.wake ?? burst);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, k = y * WIDE + x + no; out[i] = b.px[i] ? INK[b.px[i]!]! : near!.pix.z[k] ? INK[near!.pix.px[k]!]! : INK[a.px[i]!]!; }
  return out;
}
const blit = (c: Ctx, s: Sheet, sx: number, w: number, h: number, dx: number) => { c.imageSmoothingEnabled = false; c.drawImage(s.c, sx, 0, w, h, dx, 0, w * G, h * G); };

export function drawBack(c: Ctx, w: any, t: number) {
  const W = Math.ceil(w.W / G) + 2, H = Math.ceil(w.H / G), v = vol(w); ready(H); if (!back || back.p.w !== W) { back = sheet(W, H); drawn.t = -9; }
  const at = clamp(OX + (w.cam - 1180) * SLOW / G, 0, FARW - W), off = Math.floor(at);
  if (off !== drawn.off || Math.abs(t - drawn.t) > 1 / 15 || v.burst !== drawn.burst && t !== drawn.t) { drawn = { t, off, burst: v.burst }; moveFar(back.p, far!, t, off, v.burst, v.storm, v.steam, w.t - v.bolt); put(back); }
  blit(c, back, 0, W, H, -Math.round((at - off) * G));
}
export function drawMid(c: Ctx, w: any, t: number) {
  const W = Math.ceil(w.W / G) + 2, H = Math.ceil(w.H / G), v = vol(w), off = Math.floor(w.cam / G), dx = -Math.round(w.cam - off * G); ready(H);
  if (!land) { land = sheet(WIDE, H); land.p = near!.pix; for (let i = 0; i < land.v.length; i++) land.v[i] = near!.pix.z[i] ? INK[near!.pix.px[i]!]! : 0; land.x.putImageData(land.d, 0, 0); }
  if (!live || live.p.w !== W) live = sheet(W, H);
  blit(c, land, off, Math.min(W, WIDE - off), H, dx);
  moveNear(live.p, near!, t, off, v.wind); vents(live.p, near!, t, off, v.wind); if (off + W > NX + 330 && off < NX + 480) drake(live.p, NX + 415 - off, H - Math.round(groundUp(NX + 415, H)) + 1, t, v.wake);
  put(live); blit(c, live, 0, W, H, dx);
}

// ---- in front: the light of torches and lamps, splashes, ash that falls, and a few leaves at the foot of the screen
const glows = new Map<string, HTMLCanvasElement>();
function glow(c: Ctx, x: number, y: number, r: number, col: string, a: number) { // light in four steps, as large as the art
  const n = Math.max(3, Math.round(r / G)), id = `${n}${col}`; let s = glows.get(id);
  if (!s) { s = document.createElement('canvas'); s.width = s.height = 2 * n + 1; const q = s.getContext('2d')!; q.fillStyle = col; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = 1 - Math.hypot(i, j) / n, k = Math.floor(clamp(d * 4 + ((i + j) & 1) * 0.35, 0, 4)); if (k) { q.globalAlpha = k * 0.06; q.fillRect(i + n, j + n, 1, 1); } } glows.set(id, s); }
  c.globalAlpha = a; c.globalCompositeOperation = 'lighter'; c.imageSmoothingEnabled = false; c.drawImage(s, Math.round((x - r) / G) * G, Math.round((y - r) / G) * G, s.width * G, s.height * G); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
}
const FERN = 1.3;   // how much faster the leaves slide than the ground
function ferns(H: number) { // black leaves and stones along the foot, wide apart: they give depth and hide nobody
  const s = sheet(2100, 26), p = s.p; for (let k = 0; k < 34; k++) { const x = 20 + k * 62 + h2(k, 1, 301) * 40, jungle = x < 700; if (h2(k, 2, 301) < (jungle ? 0.1 : 0.45)) continue;
    if (jungle || h2(k, 3, 301) < 0.4) for (let q = 0; q < 7; q++) { const a = -2.6 + q * 0.34 + h2(k, q, 302) * 0.2, n = 9 + h2(k, q, 303) * 9; for (let j = 0; j < n; j++) { const u = j / n, X = x + Math.cos(a) * j, Y = 26 + Math.sin(a) * j * (1 - u * 0.45); dot(p, X, Y, u > 0.75 && q % 3 === 1 ? L[2]! : L[0]!); if (j % 2) { dot(p, X, Y + 1, L[0]!); dot(p, X + 1, Y - 1, L[1]!); } } }
    else for (let j = 0; j < 7; j++) box(p, x - 9 + j + noise2(j, k, 304) * 2, 25 - j, 18 - j * 2, 1, j > 4 ? E[1]! : E[0]!); }
  put(s); return s;
}
export function drawFront(c: Ctx, w: any, t: number) {
  const v = vol(w), H = Math.ceil(w.H / G), W = w.W;
  for (const q of w.list) { const x = q.x - w.cam; if (x < -90 || x > W + 90) continue;
    const hold = q.dress?.hold; if (hold === 'torch' || hold === 'lantern') !q.gone && !q.rides && glow(c, x + (q.dir ?? 1) * 18, q.y - 16, q.sp === 'fisher' || q.sp === 'watch' ? 84 : 66, '#FF8A30', 0.9 + Math.sin(t * 9 + (q.seed ?? 0)) * 0.1);
    else if (q.flare > 0) glow(c, x, q.y - 6, 72, '#FF6A1E', q.flare); }
  for (const s of v.splash) { const a = w.t - s.t, x = s.x - w.cam; if (a < 0 || a > 0.8) continue; for (let k = 0; k < 7; k++) { const d = (k - 3) * 7 * a * 2.2; c.fillStyle = PAL[k % 2 ? S[4]! : S[3]!]!; c.fillRect(Math.round((x + d) / G) * G, Math.round((s.y - Math.sin(Math.min(1, a / 0.8) * 3.14) * (16 - Math.abs(k - 3) * 3)) / G) * G, G, G); } }
  if (v.ash > 0.02) { const n = Math.round(v.ash * 190 * W / 1440); for (let k = 0; k < n; k++) { const sp = 34 + h2(k, 1, 311) * 46, x = ((h2(k, 2, 311) * (W + 80) + t * (18 + v.wind * 40) * (0.6 + h2(k, 4, 311)) - w.cam) % (W + 80) + W + 80) % (W + 80) - 40, y = (h2(k, 3, 311) * w.H + t * sp) % w.H; c.fillStyle = PAL[k % 17 === 0 ? F[4]! : S[k % 3 + 1]!]!; c.fillRect(Math.round((x + Math.sin(t * 1.4 + k) * 7) / G) * G, Math.round(y / G) * G, k % 5 ? G : 2 * G, G); } }
  fern ??= ferns(H); const at = w.cam * (FERN / G) * (2100 - W / G) / (WIDE * FERN - W / G), off = Math.floor(at); c.imageSmoothingEnabled = false; c.drawImage(fern.c, off, 0, Math.ceil(W / G) + 2, 26, -Math.round((at - off) * G), w.H - 26 * G, (Math.ceil(W / G) + 2) * G, 26 * G);
}
