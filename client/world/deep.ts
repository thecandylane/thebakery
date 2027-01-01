// The trench: below its mouth the walls open into a cave with a floor of its own, DEEP px under the foot of the screen. A press on the trench lets the view
// go down into it (w.dip: how many px of the way), and from above one sees what comes up to the mouth. Its walls are painted once, when they are first looked at.
import { G, PAL, SPR, bones, clamp, disc, h2, ln, mix, noise, snap, spr, vent, worms } from './core.ts';
import { footOf, horizon } from './depth.ts';
import { hushed } from './meet.ts';

type C = CanvasRenderingContext2D;
export const DEEP = 561;   // whole art pixels
export const midOf = (w: any): number => (w.scene.trench.a + w.scene.trench.b) / 2;
export function wallsAt(w: any, y: number): [number, number] { // the two walls at a height: the mouth above, the cave below
  const tr = w.scene.trench, m = midOf(w), half = (tr.b - tr.a) / 2 - 12, g = clamp((y - w.H) / 210, 0, 1), s = w.scene.seed;
  const l = half + g ** 0.75 * 400 + (noise(y / 31, s + 21) - 0.5) * 110 * g, r = half + g ** 0.75 * 430 + (noise(y / 27, s + 22) - 0.5) * 110 * g;
  return [m - l, m + r];
}
export const deepFloor = (w: any, x: number): number => w.H + DEEP - 34 - noise(x / 80, w.scene.seed + 23) * 26 - (Math.abs(x - midOf(w)) / 420) ** 3 * 40;
export const overTrench = (w: any, x: number): boolean => !!w.scene.trench && x > w.scene.trench.a && x < w.scene.trench.b;
function hold(w: any, c: any, half: number, low: number) { // inside the walls and over the floor
  const [l, r] = wallsAt(w, c.y); c.x = clamp(c.x, l + half, Math.max(l + half, r - half)); c.y = Math.min(c.y, deepFloor(w, c.x) - low);
}
function gone(w: any, c: any): boolean { if (w.scene.trench) return false; c.dead = true; const i = w.list.indexOf(c); if (i >= 0) w.list.splice(i, 1); return true; }   // a sea without a trench has nobody of the deep

// ---- who lives there. Lanternfish are one school with one mind, drawn as twelve: down by day, up near the desk by night, as in every ocean.
export const LANTERNS = 12;
const goal = (w: any, c: any): number => (c.sp === 'lantern' ? (w.night > 0.6 ? w.H - 250 + Math.sin(c.ph * 0.11) * 70 : w.H + 250 + Math.sin(c.ph * 0.09) * 90) : c.sp === 'gulper' ? w.H + (w.night > 0.6 ? 130 : 300) + Math.sin(c.ph * 0.05 + 1) * 190 : w.H + 190 + Math.sin(c.ph * 0.033 + 4) * 230);
export function placeDeep(w: any, c: any) { if (w.scene.trench) { c.x = midOf(w); c.y = goal(w, c); } }
export function stepDeep(w: any, c: any, dt: number) {
  if (gone(w, c)) return;
  c.ph += dt; c.z = 0; c.mode = 'drift'; c.gape = Math.max(0, c.gape - dt);
  const S = c.S, m = midOf(w), below = clamp((c.y - w.H + 60) / 260, 0, 1), up = c.sp === 'lantern' && c.y < w.H - 190, wide = up ? 230 : 50 + below * 330;
  const gx = m + Math.sin(c.ph * (S.v / 260) + c.seed) * wide - c.x, gy = goal(w, c) - c.y, v = c.sp === 'lantern' && Math.abs(gy) > 160 ? S.v * 1.8 : S.v;
  c.vx += (clamp(gx * 0.4, -v, v) - c.vx) * Math.min(1, dt * 0.8); c.vy += (clamp(gy * 0.3, -v * 0.8, v * 0.8) - c.vy) * Math.min(1, dt * 0.8);
  c.x += c.vx * dt; c.y += c.vy * dt; if (Math.abs(c.vx) > 1.5) c.dir = c.vx > 0 ? 1 : -1;
  if (c.y > w.H - 200) hold(w, c, c.sp === 'gulper' ? 60 : c.sp === 'lantern' ? 74 : 40, 40);
  if (c.sp === 'gulper' && w.t > (c.next ??= w.t + 9)) { c.next = w.t + 14 + c.seed % 13; c.gape = 2.2; }
  if (c.sp === 'siphon') { // a string of bells that follows its head
    c.segs ??= Array.from({ length: 34 }, (_, i) => ({ x: c.x - c.dir * i * 7, y: c.y + i * 2 }));
    c.segs[0].x = c.x; c.segs[0].y = c.y;
    for (let i = 1; i < c.segs.length; i++) { const a = c.segs[i - 1], b = c.segs[i], l = Math.hypot(a.x - b.x, a.y - b.y) || 1; b.x = a.x - (a.x - b.x) / l * 7; b.y = a.y - (a.y - b.y) / l * 7 + Math.sin(c.ph * 0.6 + i * 0.35) * 2 * dt; if (b.y > w.H - 170) { const [p, q] = wallsAt(w, b.y); b.x = clamp(b.x, p + 14, q - 14); } }
  }
}
export function drawLantern(c2: C, c: any) {
  for (let k = 0; k < LANTERNS; k++) {
    const a = k * 2.39996, q = Math.sqrt((k + 0.5) / LANTERNS), x = c.x + Math.cos(a) * q * 66 + Math.sin(c.ph * 0.8 + k * 1.9) * 8, y = c.y + Math.sin(a) * q * 30 + Math.cos(c.ph * 0.6 + k * 2.7) * 6;
    spr(c2, SPR.lanternfish![Math.floor(c.ph * 4 + k * 0.7) % 2]!, PAL.lanternfish!, x, y, c.dir, 2);
  }
}
export function drawGulper(c2: C, c: any) { // mostly mouth; the rest is a whip with a light at its end
  const d = c.dir, open = Math.sin(clamp(c.gape / 2.2, 0, 1) * Math.PI), n = 30; let px = c.x, py = c.y;
  for (let k = 1; k <= n; k++) {
    const x = c.x - d * k * 4, y = c.y + Math.sin(c.ph * 2 - k * 0.3) * k * 0.32, th = k < 4 ? 4 : k < 10 ? 3 : k < 19 ? 2 : 1;
    c2.fillStyle = k % 6 === 3 ? '#5C4A86' : '#2C2148'; for (let j = 0; j < th; j++) ln(c2, px, py + (j - th / 2) * G, x, y + (j - th / 2) * G);
    px = x; py = y;
  }
  c2.fillStyle = Math.sin(c.ph * 3) > -0.4 ? '#FF7FB8' : '#A83C74'; c2.fillRect(snap(px) - G, snap(py) - G, 2 * G, 2 * G);
  const drop = open * 0.42;
  for (let u = 0; u < 15; u++) { // the upper jaw, the bag below it, and the dark between
    const x = snap(c.x + d * u * G), top = snap(c.y - (3.5 - u * 0.17) * G), jaw = Math.round(2 + drop * u * 1.05), bag = Math.round(3 + Math.sin(Math.min(1, u / 14) * Math.PI * 0.8) * (2 + open * 6));
    if (open > 0.1) { c2.fillStyle = u < 5 ? '#2A1233' : '#5A2348'; c2.fillRect(x, top + 2 * G, G, jaw * G); }
    c2.fillStyle = '#3B2D5E'; c2.fillRect(x, top, G, 2 * G); c2.fillStyle = '#5C4A86'; c2.fillRect(x, top, G, G);
    c2.fillStyle = '#4A3A74'; c2.fillRect(x, top + (2 + jaw) * G, G, Math.max(1, bag - Math.round(u * 0.25)) * G);
  }
  c2.fillStyle = '#F4F1D0'; c2.fillRect(snap(c.x + d * 12 * G), snap(c.y - 2 * G), G, G);
}
const BELLS = ['#FF9DE1', '#C9BEFF', '#9DE8FF'];
export function drawSiphon(c2: C, c: any) {
  const s = c.segs; if (!s) return;
  c2.fillStyle = '#7A6BC4'; for (let i = 1; i < s.length; i++) ln(c2, s[i - 1].x, s[i - 1].y, s[i].x, s[i].y);
  for (let i = 1; i < s.length; i++) {
    const lit = Math.sin(c.ph * 2.2 - i * 0.42) > 0.45;   // the light runs down it
    c2.fillStyle = lit ? '#FFFFFF' : BELLS[Math.floor(i / 4) % 3]!;
    if (i < 9) { c2.fillRect(snap(s[i].x) - G, snap(s[i].y) - 2 * G, 3 * G, 5 * G); c2.fillStyle = '#E3F9FF'; c2.fillRect(snap(s[i].x), snap(s[i].y), G, G); }
    else { c2.fillRect(snap(s[i].x) - G, snap(s[i].y) - G, 2 * G, 3 * G); if (i % 2) { c2.globalAlpha = 0.55; ln(c2, s[i].x, s[i].y + G, s[i].x + Math.sin(c.ph * 0.9 + i) * 7, s[i].y + 22 + (i % 5) * 7); c2.globalAlpha = 1; } }
  }
  c2.fillStyle = '#FF9DE1'; disc(c2, s[0].x, s[0].y, 7); c2.fillStyle = '#FFE3F7'; c2.fillRect(snap(s[0].x), snap(s[0].y) - G, 2 * G, G);
}

// ---- something very large, now and then. One never sees more than its shadow.
export const PASSES = 26;   // seconds
export function stepShade(w: any) {
  if (w.shade) { if (w.t - w.shade.t > PASSES) { w.shade = null; w.shadeAt = w.t + 380 + w.dice() * 360; } return; }
  if (w.t < w.shadeAt || !w.scene.trench || hushed(w)) return;
  if (Math.abs(midOf(w) - w.cam - w.W / 2) < w.W / 2) w.shade = { t: w.t, dir: w.dice() < 0.5 ? 1 : -1 }; else w.shadeAt = w.t + 5;
}
const LONG = 820;
const fin = (u: number, a: number, top: number, b: number, h: number) => Math.max(0, u < top ? (u - a) / (top - a) : (b - u) / (b - top)) * h;
const thick = (u: number, t: number): [number, number] => { // u from the nose to the tail: how far it reaches up and down
  const b = u < 0 || u > 1 ? 0 : u < 0.18 ? Math.sqrt(u / 0.18) : u < 0.45 ? 1 : Math.max(0.05, 1 - ((u - 0.45) / 0.5) ** 0.8), sway = Math.sin(u * 4 - t * 0.8) * u * 14;
  return [b * 44 + fin(u, 0.32, 0.43, 0.47, 34) - sway, b * 52 + fin(u, 0.2, 0.36, 0.43, 48) + sway];
};
export function drawShade(c2: C, w: any) { // drawn on the screen's own pixels, behind the front edge of the bed
  const s = w.shade; if (!s) return;
  const u = (w.t - s.t) / PASSES, m = midOf(w), near = w.dip > 200, y = near ? w.H + 270 : w.H - 78, head = m + s.dir * (u - 0.5) * (near ? 2300 : 1500), sc = w.scene;
  c2.fillStyle = '#02050E'; c2.globalAlpha = 0.72;
  const span = (x: number) => thick((head - x) * s.dir / LONG, w.t);
  if (near) { const [l, r] = wallsAt(w, y); for (let x = snap(Math.max(l - 300, w.cam)); x < Math.min(r + 300, w.cam + w.W); x += 2 * G) { const [a, b] = span(x); if (a + b > G) c2.fillRect(x, snap(y - a), 2 * G, snap(a + b)); } }
  else for (let yy = snap(Math.max(horizon(w) + 40, y - 70)); yy < w.H; yy += G) { // from above only the canyon shows it: the same bounds as paintFlat's
    const z = 0.3 + 0.8 * (yy - horizon(w)) / (w.H - horizon(w)), D = 7 / z, k = (yy - horizon(w)) / (w.H - horizon(w)), cm = m + (noise(D * 0.42, sc.seed + 9) - 0.5) * 900 * (1 - k), ch = (sc.trench.b - sc.trench.a) / 2 * (0.75 + 0.5 * noise(D * 0.9, sc.seed + 12)) * (0.8 + 0.3 * k);
    const x0 = (cm - ch * 0.8 - w.cam - w.W / 2) * z + w.W / 2 + w.cam, x1 = (cm + ch * 0.8 - w.cam - w.W / 2) * z + w.W / 2 + w.cam;
    for (let x = snap(x0); x < x1; x += 2 * G) { const [a, b] = span(x); if (yy > y - a && yy < y + b) c2.fillRect(x, yy, 2 * G, G); }
  }
  c2.globalAlpha = 1;
}

// ---- the cave, painted once: behind, a wall in the dark with a cold light from below; in front, the rock that the trench cuts, and what stands on the floor
export const caveW = (W: number) => Math.max(2400, snap(W * 2));
export const caveX = (w: any) => snap(midOf(w) - caveW(w.W) / 2);   // where its left edge lies in the world
const spots = (w: any) => [-250, 30, 285].map((dx) => midOf(w) + dx);       // the vents
export function paintCave(back: C, front: C, w: any) {
  const x0 = caveX(w), cols = caveW(w.W) / G, rows = Math.ceil(DEEP / G), s = w.scene.seed, m = midOf(w);
  const deep = Array.from({ length: 9 }, (_, i) => mix('#2C4C78', '#0D1830', Math.min(1, i / 7))), glow = ['#1C4660', '#1E5A6C', '#20707A', '#269090'], ridge = ['#3A5C86', '#2A4568', '#1F3452', '#16263E'], rim = '#6A8FB8', sparks = ['#7FE8FF', '#8CFFC8', '#FF9DE1'], rock = ['#3A4452', '#323B48', '#2A323E', '#222934', '#1B212B', '#151A23'], lip = '#7C8B9D', silt = ['#56606B', '#3C4550', '#2A323C', '#1D232C'];
  back.clearRect(0, 0, cols * G, DEEP); front.clearRect(0, 0, cols * G, DEEP);
  const foot = Array.from({ length: cols }, (_, i) => footOf(w.scene, x0 + i * G + 1));
  for (let j = 0; j < rows; j++) {
    const y = w.H + j * G, [l, r] = wallsAt(w, y), v = j / rows; let b0 = '', bf = 0, f0 = '', ff = 0;
    for (let i = 0; i <= cols; i++) {
      let b = '', f = '';
      if (i < cols) {
        const x = x0 + i * G, dx = Math.abs(x - m), dith = ((i + j) & 1) * 0.09, fl = deepFloor(w, x);
        const near = (side: number) => 46 + noise(y / 44, s + 41 + side) * 120 + noise(y / 11, s + 43 + side) * 26, in0 = Math.min(x - l - near(0), r - near(1) - x) - v * 40;   // a second pair of walls, half way back
        if (x > l - 9 && x < r + 9 && in0 < 0) b = in0 > -2 * G ? rim : h2(i, j, s + 44) < 0.0035 ? sparks[(i + j) % 3]! : ridge[clamp(Math.floor(-in0 / 60 + v * 1.4 + (noise(y / 10 + x / 90, s + 45) - 0.4) * 2 + dith * 3), 0, 3)]!;
        else if (x > l - 9 && x < r + 9) { // the back wall: strata, and light where the canyon runs on and where the vents burn
          const n = noise(x / 70 + v * 3, s + 31) * 0.6 + noise(y / 13 + x / 240, s + 32) * 0.4, shine = Math.max(0, 1 - dx / 190) * Math.max(0, 1 - v * 2.4) + Math.max(0, 0.75 - Math.abs(y - fl) / 170) * 0.6;
          b = shine * (0.6 + n) + dith > 0.42 ? glow[clamp(Math.floor((shine * (0.6 + n) + dith - 0.42) * 5), 0, 3)]! : deep[clamp(Math.floor(v * 6 + (0.6 - n) * 4 + dith * 4), 0, 8)]!;
        }
        const edge = Math.min(x - l, r - x);
        if (y > fl && edge >= 0) f = silt[clamp(Math.floor((y - fl) / 7 + (h2(i, j, s) < 0.15 ? 1 : 0)), 0, 3)]!;
        else if (edge < 0 && edge > -2 * G && y <= fl) f = lip;
        else if (edge < 0 && j < 34 && h2(i, j, s + 46) * 34 > j) f = foot[i]!;   // the cut face runs out into the dark rock
        else if (edge < 0) f = rock[clamp(Math.floor(v * 3 + -edge / 130 + (noise(y / 9 + x / 120, s + 33) - 0.4) * 2.4 + dith * 3), 0, 5)]!;
      }
      if (b !== b0) { if (b0) { back.fillStyle = b0; back.fillRect(bf * G, j * G, (i - bf) * G, G); } b0 = b; bf = i; }
      if (f !== f0) { if (f0) { front.fillStyle = f0; front.fillRect(ff * G, j * G, (i - ff) * G, G); } f0 = f; ff = i; }
    }
  }
  const at = (x: number): [number, number] => [snap(x - x0), snap(deepFloor(w, x) - w.H) + G];
  bones(front, ...at(m - 95));   // a whale that sank
  for (const [k, x] of spots(w).entries()) { vent(front, ...at(x)); vent(front, ...at(x + 24)); worms(front, ...at(x - 45), s + k); worms(front, ...at(x + 66), s + k + 9); }
}
const plume = (c2: C, x: number, y: number, t: number, high: number) => { c2.fillStyle = '#565A66'; for (let j = 0; j < 13; j++) { const a = (t * 0.32 + j / 13) % 1; c2.globalAlpha = 0.5 * (1 - a); disc(c2, x + Math.sin(t * 0.6 + j * 2.1 + a * 5) * 11 * a + a * 18, y - a * high, 5 + a * 17); } c2.globalAlpha = 1; };
export function drawCave(c2: C, w: any, t: number) { // what moves down there
  for (const x of spots(w)) {
    if (x < w.cam - 90 || x > w.cam + w.W + 90) continue;
    const y = deepFloor(w, x); plume(c2, x, y - 44, t, 210); plume(c2, x + 24, y - 44, t + 5, 150);
    for (const dx of [0, 24]) { c2.fillStyle = Math.floor(t * 6 + x + dx) % 2 ? '#FF9A3D' : '#FFD27A'; c2.fillRect(snap(x + dx) - G, snap(y - 42), 2 * G, G); }
  }
  for (let k = 0; k < 3; k++) { const x = midOf(w) - 95 + Math.sin(t * 0.021 * (k + 1) + k * 2.4) * (50 + k * 30); spr(c2, SPR.isopod![Math.floor(t * 1.5 + k) % 2]!, PAL.isopod!, x, deepFloor(w, x) - 6, Math.cos(t * 0.021 * (k + 1) + k * 2.4) > 0 ? 1 : -1, 2); }
}
export function drawMarine(c2: C, w: any, t: number) { // marine snow: what sinks from the light into the dark, and sparks of those that glow
  const tr = w.scene.trench; if (!tr || tr.b < w.cam - 40 || tr.a > w.cam + w.W + 40) return;
  const top = w.H - 170, tall = 170 + (w.dip > 0 ? DEEP - 60 : 0), n = w.dip > 0 ? 110 : 26;
  for (let i = 0; i < n; i++) {
    const y = top + (h2(i, 2, 61) * tall + t * (7 + 8 * h2(i, 3, 61))) % tall, [l, r] = y > w.H ? wallsAt(w, y) : [tr.a + 14, tr.b - 14], x = l + 8 + (h2(i, 1, 61) * 0.96 + 0.02 * Math.sin(t * 0.3 + i)) * (r - l - 16), spark = i % 6 === 0;
    if (spark && Math.sin(t * 1.7 + i * 2.3) < 0.3) continue;
    c2.globalAlpha = spark ? 0.95 : 0.3 + 0.35 * h2(i, 4, 61); c2.fillStyle = spark ? (i % 12 ? '#7FE8FF' : '#8CFFC8') : '#C9D6DF'; c2.fillRect(snap(x), snap(y), i % 5 === 1 ? 2 * G : G, G);
  }
  c2.globalAlpha = 1;
}
export function caveLights(w: any, cam: number): any[] { return w.dip > 0 && w.scene.trench ? [...spots(w).map((x) => ({ x: x + 12 - cam, y: deepFloor(w, x) - 50 - w.dip, r: 130, a: 0.85, col: '#FF9A3D' })), { x: midOf(w) - cam, y: w.H + 40 - w.dip, r: 330, a: 0.7, col: '#39E6D2' }] : []; }
