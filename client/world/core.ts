// The living sea: pure logic and drawing onto 2D contexts it is handed. No DOM, no clock, no Math.random: the world's own seeded rnd.
// Port of the mockup's core.js, globe left out (the Estate window stays).
// ponytail: the world, creatures, groups and scenes are loose (any); tighten if a second reader outside world-view needs the shape.
import { ray, squid, submarine } from './bodies.ts';
import { level, lowest, standing, swim } from './bed.ts';
import { drawGulper, drawLantern, drawSiphon, placeDeep, stepDeep, stepShade, wallsAt } from './deep.ts';
import { waterAt } from './depth.ts';
import { KINDS } from './kinds.ts';
import { MEETS, NEW_WORLD, company, dress, inDuel, scars, stepMeets, turned, whalePal } from './meet.ts';
import { drawVessel, roleOf, SKY as AIR, VW } from '../vessels.ts';
type Ctx = CanvasRenderingContext2D;
export const TAU = Math.PI * 2, G = 3, T = 24, WW = 4800, COLS = WW / T; // G one art pixel, T one tile of the bed, WW the width of the world
export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
export const snap = (v: number) => Math.round(v / G) * G;
export const rep = (s: string, n: number) => s.repeat(Math.max(0, n));
export const row = (...a: (string | number)[]) => { let s = ''; for (let i = 0; i < a.length; i += 2) s += rep(a[i], a[i + 1]); return s; }; // row('.', 3, 'b', 2) is '...bb'
export const hex = (n: number) => (n & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
export const FONT = "20px VT323, 'Courier New', monospace", SMALL = "16px VT323, 'Courier New', monospace";
export const P = { black: '#000000', blue: '#0000AA', green: '#00AA00', cyan: '#00AAAA', red: '#AA0000', magenta: '#AA00AA', brown: '#AA5500', gray: '#AAAAAA', dgray: '#555555', lblue: '#5555FF', lgreen: '#55FF55', lcyan: '#55FFFF', lred: '#FF5555', lmagenta: '#FF55FF', yellow: '#FFFF55', white: '#FFFFFF' };
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const h2 = (a: number, b: number, s: number) => { let n = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul((s | 0) + 1, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const noise = (x: number, s: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h2(i, 0, s) * (1 - u) + h2(i + 1, 0, s) * u; };
export const hashText = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return h >>> 0; };
export const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a: string, b: string, t: number) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

// ---- pixels: every drawing call takes the canvas context of the layer it draws on
export function ln(c: Ctx, x0: number, y0: number, x1: number, y1: number) {
  let cx = Math.round(x0 / G), cy = Math.round(y0 / G);
  const ex = Math.round(x1 / G), ey = Math.round(y1 / G), dx = Math.abs(ex - cx), dy = -Math.abs(ey - cy), sx = cx < ex ? 1 : -1, sy = cy < ey ? 1 : -1;
  let e = dx + dy;
  for (;;) {
    c.fillRect(cx * G, cy * G, G, G);
    if (cx === ex && cy === ey) return;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; cx += sx; }
    if (e2 <= dx) { e += dx; cy += sy; }
  }
}
export function disc(c: Ctx, x: number, y: number, r: number) {
  const rr = Math.max(1, Math.round(r / G)), cx = Math.round(x / G), cy = Math.round(y / G);
  for (let j = -rr; j <= rr; j++) {
    const hw = Math.round(Math.sqrt(Math.max(0, rr * rr + 0.5 - j * j)));
    c.fillRect((cx - hw) * G, (cy + j) * G, (2 * hw + 1) * G, G);
  }
}
// The light of a world on those who live in it: a colour, and how much of it lies over their own (view: tintBy). The sea has none.
let TINT: [string, number] | null = null, lit = new WeakMap<object, { of: string; pal: Record<string, string> }>();
export const tintBy = (t: [string, number] | null) => { TINT = t && t[1] > 0.01 ? t : null; };
function tinted(pal: Record<string, string>) { // worlds may change the colours of a palette in place, so its own are part of the key
  const n = Math.round(TINT![1] * 25) / 25, of = `${TINT![0]}${n}${Object.values(pal).join('')}`; let l = lit.get(pal);
  if (l?.of !== of) lit.set(pal, l = { of, pal: Object.fromEntries(Object.entries(pal).map(([k, v]) => [k, v[0] === '#' ? mix(v, TINT![0], n) : v])) }); return l!.pal;
}
// In a world each picture is kept once it was painted, and put down whole: the same pixels, a fraction of the strokes. Outside the page (the checks in node) and in the sea all is painted stroke by stroke.
const KEPT = new WeakMap<string[], Map<object, { of: string; p: OffscreenCanvas }>>();
function kept(rows: string[], pal: Record<string, string>): OffscreenCanvas | null {
  if (!R.realm || typeof OffscreenCanvas === 'undefined') return null;
  let m = KEPT.get(rows); if (!m) KEPT.set(rows, m = new Map()); const of = Object.values(pal).join(''), was = m.get(pal); if (was?.of === of) return was.p; if (m.size > 24) m.clear();   // a world may change the colours of a palette in place
  const p = new OffscreenCanvas(rows[0]!.length, rows.length); const o = p.getContext('2d')!;
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < p.width; i++) { const col = pal[rows[j]![i]!]; if (col) { o.fillStyle = col; o.fillRect(i, j, 1, 1); } }
  m.set(pal, { of, p }); return p;
}
export function spr(c: Ctx, rows: string[], pal: Record<string, string>, x: number, y: number, dir: number, g = G) { // rows of palette letters, centred on x, y; dir -1 mirrors it; g is the size of one art pixel
  const w = rows[0].length, x0 = snap(x - w * g / 2), y0 = snap(y - rows.length * g / 2); if (TINT) pal = tinted(pal);
  const p = kept(rows, pal); if (p) { c.imageSmoothingEnabled = false; if (dir > 0) c.drawImage(p as any, x0, y0, w * g, rows.length * g); else { c.save(); c.translate(x0 + w * g, y0); c.scale(-1, 1); c.drawImage(p as any, 0, 0, w * g, rows.length * g); c.restore(); } return; }
  for (let j = 0; j < rows.length; j++) {
    const s = rows[j];
    for (let i = 0; i < w;) {
      const col = pal[s[dir > 0 ? i : w - 1 - i]];
      let n = 1;
      while (i + n < w && pal[s[dir > 0 ? i + n : w - 1 - i - n]] === col) n++;
      if (col) { c.fillStyle = col; c.fillRect(x0 + i * g, y0 + j * g, n * g, g); }
      i += n;
    }
  }
}
export function lean(c: Ctx, rows: string[], pal: Record<string, string>, x: number, y: number, dir: number, g: number, slope: number) { // spr with the nose up or down: each column slides, so the pixels stay square
  const w = rows[0].length, x0 = snap(x - w * g / 2), y0 = snap(y - rows.length * g / 2); if (TINT) pal = tinted(pal);
  const p = kept(rows, pal), h = rows.length; if (p) { // columns that slide equally far go down together
    c.imageSmoothingEnabled = false; if (dir < 0) { c.save(); c.translate(x0 * 2 + w * g, 0); c.scale(-1, 1); }
    for (let i = 0; i < w;) { const at = (k: number) => Math.round((k - w / 2) * slope * dir) * g, by = at(i); let n = 1; while (i + n < w && at(i + n) === by) n++; if (dir > 0) c.drawImage(p as any, i, 0, n, h, x0 + i * g, y0 + by, n * g, h * g); else c.drawImage(p as any, w - i - n, 0, n, h, x0 + (w - i - n) * g, y0 + by, n * g, h * g); i += n; }
    if (dir < 0) c.restore(); return;
  }
  for (let i = 0; i < w; i++) {
    const by = Math.round((i - w / 2) * slope * dir) * g, at = dir > 0 ? i : w - 1 - i;
    for (let j = 0; j < rows.length;) { const col = pal[rows[j][at]]; let n = 1; while (j + n < rows.length && pal[rows[j + n][at]] === col) n++; if (col) { c.fillStyle = col; c.fillRect(x0 + i * g, y0 + j * g + by, g, n * g); } j += n; }
  }
}
export function say(c: Ctx, x: number, y: number, s: string) { // what a creature shows over its head
  const bx = Math.round(x + 10), by = Math.round(y - 36), n = Math.max(24, [...s].length * 8 + 10);   // a letter of this font is 8 px wide
  const b = R.realm?.bubble;   // a world may have its own colours for it
  c.fillStyle = b?.edge ?? P.black; c.fillRect(bx - 2, by - 2, n + 4, 24);
  c.fillStyle = b?.fill ?? P.yellow; c.fillRect(bx, by, n, 20);
  c.font = FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = b?.ink ?? P.blue; c.fillText(s, bx + n / 2, by + (s === '…' ? 5 : 11));
}
export function mark(c: Ctx, x: number, y: number, r: number) { // corner marks round the chosen creature
  for (const [col, o] of [[P.black, G], [P.white, 0]]) {
    c.fillStyle = col;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const px = snap(x + sx * (r + 6)) + o, py = snap(y + sy * (r + 6)) + o;
      c.fillRect(px, py, G, G); c.fillRect(px - sx * G, py, G, G); c.fillRect(px, py - sy * G, G, G);
    }
  }
}
export function bombPix(c: Ctx, x: number, y: number, t: number) {
  c.fillStyle = P.black; disc(c, x, y, 13);
  c.fillStyle = P.white; c.fillRect(snap(x - 7), snap(y - 7), G, G);
  c.fillStyle = P.brown; ln(c, x + 4, y - 13, x + 9, y - 21);
  c.fillStyle = Math.floor(t * 8) % 2 ? P.yellow : P.red; c.fillRect(snap(x + 9), snap(y - 26), G * 2, G * 2);
}

// ---- the sky follows the clock: hour, top of the sky, the horizon, how dark the water gets
export const SKY = [
  [0, '#070B24', '#131C45', 1], [5, '#070B24', '#1B2452', 1], [6.5, '#3B4A8A', '#FFB07A', 0.5], [8, '#6EC1F5', '#C9ECFF', 0],
  [17, '#6EC1F5', '#C9ECFF', 0], [18.5, '#5A4B95', '#FF9460', 0.45], [20, '#0B1030', '#1B2A5C', 0.9], [24, '#070B24', '#131C45', 1],
];
export function skyAt(hour: number) {
  let i = 0;
  while (i < SKY.length - 2 && SKY[i + 1][0] <= hour) i++;
  const a = SKY[i], b = SKY[i + 1], u = clamp((hour - a[0]) / (b[0] - a[0]), 0, 1);
  const day = hour >= 6 && hour < 18.5, su = day ? (hour - 6) / 12.5 : ((hour + 24 - 18.5) % 24) / 11.5; // the sun by day, the moon by night
  return { top: mix(a[1], b[1], u), low: mix(a[2], b[2], u), night: a[3] + (b[3] - a[3]) * u, day, sx: su, sy: 1 - Math.sin(su * Math.PI) };
}

// ---- scenes: a scene is a recipe. A seed, four water colours from the surface down, how dark it gets, and how many of each part.
export const WATERS = {
  reef: ['#4FB8E0', '#2389C4', '#12508F', '#0A2A57'], city: ['#4FC7B8', '#1F8F9A', '#0F5670', '#082E45'], liner: ['#3F7FA8', '#1F4F7C', '#0F2B52', '#060F26'],
  abyss: ['#2F5F8A', '#173A63', '#0B1E3F', '#04091A'], lagoon: ['#5FD0D8', '#2AA5B8', '#157089', '#0A3F58'],
};
export const SCENES = [
  { id: 'reef', name: 'Reef', seed: 11, water: WATERS.reef, dark: 0.45, far: 'spires', trench: true, parts: { coral: 36, kelp: 26, rock: 14, anemone: 14, boatwreck: 1, vent: 2 } },
  { id: 'city', name: 'Sunken city', seed: 23, water: WATERS.city, dark: 0.5, far: 'city', trench: true, parts: { temple: 1, arch: 4, column: 16, coral: 14, kelp: 14, rock: 6, anemone: 8, vent: 1 } },
  { id: 'liner', name: 'Liner wreck', seed: 37, water: WATERS.liner, dark: 0.7, far: 'spires', trench: true, parts: { hull: 1, rock: 16, coral: 10, kelp: 10, anemone: 5, vent: 4 } },
];
export function sceneFromText(text: string) { // a scene from nothing but words: the same words always give the same scene
  const s = text.toLowerCase().trim(), seed = hashText(s) % 100000, r = rng(seed), has = (...w: string[]) => w.some((k) => s.includes(k)), names = Object.keys(WATERS);
  const d = {
    id: 's' + seed, name: s.replace(/\b[a-z]/g, (m) => m.toUpperCase()).slice(0, 22), seed, far: 'spires', trench: r() < 0.7, dark: 0.35 + r() * 0.3, water: WATERS[names[Math.floor(r() * names.length)]],
    parts: { coral: 8 + Math.floor(r() * 22), kelp: 8 + Math.floor(r() * 18), rock: 6 + Math.floor(r() * 10), anemone: Math.floor(r() * 12), vent: Math.floor(r() * 3), boatwreck: r() < 0.5 ? 1 : 0 },
  };
  if (has('atlantis', 'city', 'temple', 'ruin', 'palace', 'roman', 'greek')) { Object.assign(d.parts, { temple: 1, arch: 4, column: 16 }); d.far = 'city'; d.water = WATERS.city; }
  if (has('titanic', 'wreck', 'ship', 'liner')) { d.parts.hull = 1; d.parts.temple = 0; d.dark = 0.7; d.water = WATERS.liner; }
  if (has('kelp', 'forest', 'jungle')) d.parts.kelp = 70;
  if (has('trench', 'abyss', 'deep', 'vent', 'volcan')) { d.trench = true; d.dark = 0.8; d.parts.vent = 7; d.water = WATERS.abyss; }
  if (has('coral', 'reef', 'garden')) d.parts.coral = 54;
  if (has('lagoon', 'tropic', 'beach', 'shallow')) { d.dark = 0.25; d.water = WATERS.lagoon; }
  return d;
}
export function makeScene(def: any) {
  const r = rng(def.seed), floor = new Int8Array(COLS), mat = new Uint8Array(COLS), used = new Uint8Array(COLS), pieces = [], lights = [], vents = [], p = def.parts, mid = (col: number) => col * T + T / 2;
  for (let i = 0; i < COLS; i++) { // the bed: two to six tiles high, sand with outcrops of rock
    floor[i] = 2 + Math.round(noise(i / 9, def.seed) * 2.4 + noise(i / 3.1, def.seed + 7) * 1.2);
    mat[i] = noise(i / 14, def.seed + 3) > 0.6 ? 1 : 0;
  }
  const main = 60 + Math.floor(r() * 6); // the main sight sits in the first screen
  let crowd = null;
  if (p.hull) {
    for (let i = main - 3; i < main + 46; i++) { floor[i] = 2; mat[i] = 0; used[i] = 1; }
    pieces.push({ k: 'hull', col: main, seed: def.seed, n: 42 });
    for (const u of [0.2, 0.4, 0.78]) lights.push({ x: mid(main) + u * 42 * T, up: 80, r: 90, col: '#FFD98A' });
  } else if (p.temple) {
    for (let i = main + 6; i < main + 19; i++) { floor[i] = 3; mat[i] = 1; used[i] = 1; }
    pieces.push({ k: 'temple', col: main + 12, seed: def.seed });
    lights.push({ x: mid(main + 12), up: 60, r: 120, col: '#FFD98A' });
    crowd = [main - 14, main + 38];
  } else { // a mound of coral rock
    for (let i = -10; i <= 10; i++) { const c = main + 14 + i; floor[c] = Math.max(floor[c], Math.round(7.4 - Math.abs(i) * 0.55 + noise(c / 2, def.seed + 5))); mat[c] = 2; }
    crowd = [main + 4, main + 24];
  }
  let trench = null;
  if (def.trench) { // a cut in the bed that goes below the screen, with steps down each side
    const c0 = 132 + Math.floor(r() * 12), half = 7;
    for (let i = -half - 15; i <= half + 15; i++) {
      const c = c0 + i, d = Math.abs(i) - half, rim = d <= 0 ? 0 : d <= 2 ? 2 : d <= 5 ? 4 : d <= 9 ? 7 : 7 - (d - 9) * 0.8;
      floor[c] = d <= 0 ? 0 : d <= 9 ? rim : Math.max(floor[c], Math.round(rim)); mat[c] = 1; if (d <= 2) used[c] = 1;
    }
    pieces.push({ k: 'bones', col: c0 - half - 7, seed: def.seed }); for (const at of [-half - 4, half + 4, half + 8]) pieces.push({ k: 'worms', col: c0 + at, seed: def.seed + at });
    for (let i = -10; i <= -4; i++) used[c0 - half + i] = 1;
    lights.push({ x: c0 * T, up: 190, r: 210, col: '#39E6D2' });
    trench = { a: (c0 - half) * T, b: (c0 + half + 1) * T };
  }
  const put = (k: string, n: number, lo = 2, hi = COLS - 3, wide = 0) => { // wide: tiles it needs on each side; -1 shares its tile with anything
    lo = Math.max(3, Math.round(lo)); hi = Math.min(COLS - 4, Math.round(hi));
    for (let made = 0, tries = 0; made < (n || 0) && tries < 40 * n; tries++) {
      const col = lo + Math.floor(r() * (hi - lo + 1));
      let ok = floor[col] > 0;
      for (let i = -Math.max(0, wide); i <= Math.max(0, wide) && ok && wide >= 0; i++) ok = !used[col + i];
      if (!ok) continue;
      for (let i = -wide; i <= wide; i++) { used[col + i] = 1; floor[col + i] = floor[col]; }
      const seed = Math.floor(r() * 65536);
      pieces.push({ k, col, seed });
      if (k === 'vent') { vents.push(mid(col)); lights.push({ x: mid(col), up: 44, r: 64, col: '#FF9A3D' }); }
      made++;
    }
  };
  if (crowd) { put('arch', p.arch, crowd[0], crowd[1], 2); put('column', p.column, crowd[0], crowd[1]); }
  put('boatwreck', p.boatwreck, 158, 190, 2);
  put('rock', p.rock);
  if (crowd) put('coral', Math.round((p.coral || 0) * 0.6), crowd[0], crowd[1]);
  put('coral', Math.round((p.coral || 0) * (crowd ? 0.4 : 1)));
  if (trench) put('vent', p.vent, trench.b / T + 1, trench.b / T + 9, -1); else put('vent', p.vent, 2, COLS - 3, -1);
  put('kelp', Math.round((p.kelp || 0) * 0.5), 2, 46, -1); put('kelp', Math.round((p.kelp || 0) * 0.5), 2, COLS - 3, -1);
  put('anemone', p.anemone, 2, COLS - 3, -1);
  return Object.assign({}, def, { floor, mat, pieces, lights, vents, trench, buoy: mid(main + 30) });
}

// ---- the bed, in tiles: a light top, speckles, and a dark edge wherever a tile stands free
export const GROUND = [ // top, body, deep, edge, shine: sand, rock, coral rock
  ['#E9D7A1', '#CDB57C', '#9E875A', '#7A6644', '#F6EBC6'],
  ['#8593A3', '#66727F', '#474F5C', '#2E3440', '#A9B5C2'],
  ['#D9A9A0', '#B5807C', '#7F5560', '#573A48', '#F1CFC4'],
];
export function drawGround(c: Ctx, sc: any, a: number, b: number, base: number) {
  for (let i = Math.max(0, a); i < Math.min(COLS, b); i++) {
    const h = sc.floor[i], x = i * T, g = GROUND[sc.mat[i]];
    if (h < 1) { // the far wall of the trench
      c.fillStyle = '#0B1220'; c.fillRect(x, base - 3 * T, T, 3 * T);
      c.fillStyle = '#18233A';
      for (let k = 0; k < 4; k++) c.fillRect(x + Math.floor(h2(i, k, 5) * 7) * G, base - 3 * T + Math.floor(h2(i, k, 6) * 23) * G, G * 2, G);
      continue;
    }
    for (let j = 0; j < h; j++) {
      const y = base - (h - j) * T;
      c.fillStyle = j === 0 ? g[0] : j < 3 ? g[1] : g[2]; c.fillRect(x, y, T, T);
      c.fillStyle = j === 0 ? g[1] : g[2];
      for (let k = 0; k < 3; k++) c.fillRect(x + Math.floor(h2(i, j * 7 + k, sc.seed) * 7) * G, y + G + Math.floor(h2(i, j * 7 + k, sc.seed + 1) * 6) * G, G * (1 + (k & 1)), G);
      if (j === 0) { c.fillStyle = g[4]; c.fillRect(x, y, T, G); }
      c.fillStyle = g[3];
      if ((i > 0 ? sc.floor[i - 1] : h) < h - j) c.fillRect(x, y, G, T);
      if ((i < COLS - 1 ? sc.floor[i + 1] : h) < h - j) c.fillRect(x + T - G, y, G, T);
    }
  }
}

// ---- the parts of a scene. x is the middle of its tile, y the top of the bed there.
export const CORAL = [['#B23A48', '#E85D6C', '#FF9AA2'], ['#C4622D', '#F08A4B', '#FFC38A'], ['#B8962E', '#E8C547', '#FFF0A3'], ['#A8408F', '#E06CC3', '#FFB3EC'], ['#5B49B8', '#8E7BF0', '#C9BEFF'], ['#2A8F86', '#4FD1C5', '#B5F5EC']];
export const MARBLE = ['#EEF1F5', '#C2C8D2', '#8D96A3'];
export function coral(c: Ctx, x: number, y: number, seed: number) {
  const r = rng(seed), col = CORAL[Math.floor(r() * CORAL.length)], kind = Math.floor(r() * 5);
  if (kind === 0) { // branches
    const grow = (px: number, py: number, ang: number, len: number, d: number): void => {
      const ex = px + Math.cos(ang) * len, ey = py + Math.sin(ang) * len;
      c.fillStyle = col[d > 1 ? 0 : 1]; ln(c, px, py, ex, ey);
      if (d > 2) ln(c, px + G, py, ex + G, ey);
      if (d > 0) { grow(ex, ey, ang - 0.3 - r() * 0.4, len * 0.76, d - 1); grow(ex, ey, ang + 0.3 + r() * 0.4, len * 0.76, d - 1); }
      else { c.fillStyle = col[2]; c.fillRect(snap(ex), snap(ey), G, G); }
    };
    grow(x, y, -Math.PI / 2 + (r() - 0.5) * 0.3, 15 + r() * 9, 3);
  } else if (kind === 1) { // a dome with a maze on it
    const R = 4 + Math.floor(r() * 4);
    for (let j = 0; j < R; j++) {
      const hw = Math.round(Math.sqrt(R * R - j * j)), yy = y - (j + 1) * G;
      for (let i = -hw; i < hw; i++) { c.fillStyle = i === -hw || i === hw - 1 ? col[0] : (i + j * 2 + 400) % 4 < 2 ? col[1] : col[2]; c.fillRect(x + i * G, yy, G, G); }
    }
  } else if (kind === 2) { // a fan
    const R = 18 + r() * 16, by = y - 9;
    c.fillStyle = col[0]; ln(c, x, y, x, by);
    for (let a = -5; a <= 5; a++) { const an = -Math.PI / 2 + a * 0.19; c.fillStyle = col[a % 2 ? 1 : 0]; ln(c, x, by, x + Math.cos(an) * R, by + Math.sin(an) * R); }
    c.fillStyle = col[2];
    for (let a = -10; a <= 10; a++) {
      const an = -Math.PI / 2 + a * 0.095;
      c.fillRect(snap(x + Math.cos(an) * R), snap(by + Math.sin(an) * R), G, G); c.fillRect(snap(x + Math.cos(an) * R * 0.6), snap(by + Math.sin(an) * R * 0.6), G, G);
    }
  } else if (kind === 3) { // tubes
    const n = 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const tx = x + (k * 3 - Math.floor(n * 1.5)) * G, th = (4 + Math.floor(r() * 7)) * G;
      c.fillStyle = col[1]; c.fillRect(tx, y - th, 2 * G, th); c.fillStyle = col[2]; c.fillRect(tx, y - th, G, th); c.fillStyle = col[0]; c.fillRect(tx, y - th, 2 * G, G);
    }
  } else { // a table
    const wd = [6, 10, 8];
    c.fillStyle = col[0]; c.fillRect(x - G, y - 6 * G, 2 * G, 6 * G);
    for (let j = 0; j < 3; j++) { c.fillStyle = col[j]; c.fillRect(x - wd[j] * G / 2, y - (7 + j) * G, wd[j] * G, G); }
  }
}
export function rock(c: Ctx, x: number, y: number, seed: number) {
  const r = rng(seed), n = 1 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) {
    const wd = 4 + Math.floor(r() * 7), ht = 2 + Math.floor(r() * 4), ox = Math.round((r() - 0.5) * 10);
    for (let j = 0; j < ht; j++) {
      const inset = j === 0 ? 2 : j === 1 ? 1 : 0, ww = wd - inset * 2;
      if (ww < 1) continue;
      const xx = x + (ox - Math.floor(wd / 2) + inset) * G, yy = y - (ht - j) * G;
      c.fillStyle = j === 0 ? '#A9B5C2' : '#66727F'; c.fillRect(xx, yy, ww * G, G);
      c.fillStyle = '#2E3440'; c.fillRect(xx + (ww - 1) * G, yy, G, G);
    }
  }
}
export function kelp(c: Ctx, x: number, y: number, seed: number, t: number, sway: number) {
  const r = rng(seed), n = 12 + Math.floor(r() * 30), ph = r() * 9;
  for (let j = 0; j < n; j++) {
    const px = snap(x + Math.sin(t * 1.1 + ph + j * 0.3) * j * 0.45 * sway), py = y - (j + 1) * G;
    c.fillStyle = j % 3 ? '#2E8B57' : '#57C785'; c.fillRect(px, py, G, G);
    if (j % 4 === 2) { c.fillStyle = '#1F6B45'; c.fillRect(px + (j % 8 === 2 ? G : -2 * G), py, 2 * G, G); }
  }
}
export function anemone(c: Ctx, x: number, y: number, seed: number, t: number) {
  const col = CORAL[seed % CORAL.length];
  c.fillStyle = col[0]; c.fillRect(x - 2 * G, y - 2 * G, 4 * G, 2 * G);
  for (let a = 0; a < 7; a++) {
    const bx = x + (a - 3) * G, wob = Math.sin(t * 2 + a * 1.3 + seed) * 4;
    c.fillStyle = a % 2 ? col[1] : col[2]; ln(c, bx, y - 2 * G, bx + wob + (a - 3) * 2, y - 2 * G - 10 - (a % 3) * 3);
  }
}
export function vent(c: Ctx, x: number, y: number) {
  for (let j = 0; j < 7; j++) { const wd = 7 - j; c.fillStyle = j % 2 ? '#474F5C' : '#2E3440'; c.fillRect(x - Math.ceil(wd / 2) * G, y - (j + 1) * 2 * G, wd * G, 2 * G); }
}
export function boatwreck(c: Ctx, x: number, y: number) { // a wooden boat on the bed, its mast leaning
  const wd = [26, 26, 24, 22, 18, 12], top = y + G - wd.length * 2 * G;
  for (let j = 0; j < wd.length; j++) { c.fillStyle = j % 2 ? '#6B421C' : '#8A5A2B'; c.fillRect(x - wd[j] / 2 * G, top + j * 2 * G, wd[j] * G, 2 * G); }
  c.fillStyle = '#B07A45'; c.fillRect(x - 13 * G, top, 26 * G, G);
  c.fillStyle = '#1B120A'; c.fillRect(x + 3 * G, top + 4 * G, 4 * G, 3 * G);
  c.fillStyle = '#4A2C12'; ln(c, x - 2 * G, top, x - 12 * G, top - 60); ln(c, x - 12 * G, top - 42, x - 2 * G, top - 48);
  c.fillStyle = '#D8D2C0'; for (const [dx, dy] of [[-9, -40], [-8, -36], [-7, -40], [-6, -34], [-9, -30]]) c.fillRect(x + dx * G, top + dy, G, G * 2);
}
export function shaft(c: Ctx, x: number, top: number, h: number) {
  c.fillStyle = MARBLE[1]; c.fillRect(x - 2 * G, top, 4 * G, h);
  c.fillStyle = MARBLE[0]; c.fillRect(x - 2 * G, top, G, h);
  c.fillStyle = MARBLE[2]; c.fillRect(x + G, top, G, h);
}
export function column(c: Ctx, x: number, y: number, seed: number) {
  const r = rng(seed), h = (3 + Math.floor(r() * 5)) * T, kind = r();
  if (kind < 0.2) { // it fell
    c.fillStyle = MARBLE[1]; c.fillRect(x - h / 2, y - 4 * G, h, 4 * G); c.fillStyle = MARBLE[0]; c.fillRect(x - h / 2, y - 4 * G, h, G);
    c.fillStyle = MARBLE[2]; c.fillRect(x - h / 2, y - G, h, G);
    for (let k = 0; k < h; k += 6 * G) c.fillRect(x - h / 2 + k, y - 4 * G, G, 4 * G);
    return;
  }
  const top = y - h;
  shaft(c, x, top, h);
  c.fillStyle = MARBLE[1]; c.fillRect(x - 3 * G, y - 2 * G, 6 * G, 2 * G);
  if (kind < 0.6) { c.fillRect(x - 3 * G, top - 2 * G, 6 * G, 2 * G); c.fillStyle = MARBLE[0]; c.fillRect(x - 4 * G, top - 3 * G, 8 * G, G); } // whole: it keeps its head
  else { c.fillRect(x - 2 * G, top - 2 * G, 2 * G, 2 * G); c.fillRect(x, top - G, G, G); } // broken off
  c.fillStyle = '#3FA36B';
  for (let k = 0; k < 6; k++) c.fillRect(x + (Math.floor(r() * 4) - 2) * G, top + Math.floor(r() * (h / G - 2)) * G, G, G * 2);
}
export function arch(c: Ctx, x: number, y: number) {
  const h = 4 * T, top = y - h;
  for (const s of [-1, 1]) { shaft(c, x + s * 36, top, h); c.fillStyle = MARBLE[1]; c.fillRect(x + s * 36 - 3 * G, y - 2 * G, 6 * G, 2 * G); }
  c.fillStyle = MARBLE[1]; c.fillRect(x - 48, top - 3 * G, 96, 3 * G);
  c.fillStyle = MARBLE[0]; c.fillRect(x - 48, top - 3 * G, 96, G);
  c.fillStyle = MARBLE[2]; c.fillRect(x - 48, top - G, 96, G);
  for (let j = 0; j < 5; j++) { c.fillStyle = MARBLE[j === 4 ? 0 : 1]; c.fillRect(x - 48 + j * 3 * G, top - (4 + j) * G, 96 - j * 6 * G, G); }
}
export function temple(c: Ctx, x: number, y: number) { // three steps, four columns, a roof, and a lit door
  for (let s = 0; s < 3; s++) {
    c.fillStyle = MARBLE[s ? 1 : 2]; c.fillRect(x - 132 + s * 12, y - (s + 1) * 12, 264 - s * 24, 12);
    c.fillStyle = MARBLE[0]; c.fillRect(x - 132 + s * 12, y - (s + 1) * 12, 264 - s * 24, G);
  }
  const fy = y - 36, h = 4 * T, top = fy - h;
  c.fillStyle = '#2B3340'; c.fillRect(x - 96, top, 192, h);
  c.fillStyle = '#FFD98A'; c.fillRect(x - 12, fy - 54, 24, 54);
  c.fillStyle = '#FFF3C4'; c.fillRect(x - 6, fy - 45, 12, 45);
  for (const dx of [-84, -42, 42, 84]) shaft(c, x + dx, top, h);
  c.fillStyle = MARBLE[1]; c.fillRect(x - 108, top - 12, 216, 12);
  c.fillStyle = MARBLE[0]; c.fillRect(x - 108, top - 12, 216, G);
  for (let j = 0; j < 8; j++) { c.fillStyle = MARBLE[j === 7 ? 0 : 1]; c.fillRect(x - 108 + j * 12, top - 12 - (j + 1) * 6, 216 - j * 24, 6); }
  c.fillStyle = MARBLE[2]; c.fillRect(x - 96, top, 192, G);
}
export function hull(c: Ctx, x0: number, y: number, seed: number, n: number) { // a liner in two halves: x0 is its stern, n its length in tiles
  const L = n * T, step = 12;
  const lift = (u: number) => (u >= 0.6 ? Math.round((u - 0.6) * 150 / G) * G : Math.round((0.55 - u) * 20 / G) * G); // the bow half rests on its broken end
  for (let k = 0; k * step < L; k++) {
    const u = k * step / L, x = x0 + k * step;
    if (u > 0.55 && u < 0.6) continue; // the break
    const cut = u < 0.05 ? Math.round((0.05 - u) / 0.05 * 60 / G) * G : u > 0.9 ? Math.round((u - 0.9) / 0.1 * 96 / G) * G : 0; // a round stern, a raked bow
    const bot = y - lift(u) - cut, top = y - lift(u) - 120;
    if (bot - top < G) continue;
    c.fillStyle = '#1D2430'; c.fillRect(x, top, step, bot - top);
    if (bot - top > 96) { c.fillStyle = '#6E2A2A'; c.fillRect(x, top + 96, step, bot - top - 96); }
    c.fillStyle = '#C9CED6'; c.fillRect(x, top, step, 15);
    c.fillStyle = '#8E96A3'; c.fillRect(x, top + 15, step, G);
    if (k % 2 === 0) for (const dy of [30, 54, 78]) if (top + dy + 6 < bot) { c.fillStyle = h2(k, dy, seed) < 0.14 ? '#FFD98A' : '#0B0F16'; c.fillRect(x + G, top + dy, 6, 6); }
    if (h2(k, 7, seed) < 0.3) { c.fillStyle = '#8A4B2A'; c.fillRect(x + Math.floor(h2(k, 8, seed) * 3) * G, top + 21 + Math.floor(h2(k, 9, seed) * 22) * G, G * 2, G * (1 + Math.floor(h2(k, 10, seed) * 4))); }
    const decks = u > 0.12 && u < 0.52;
    if (decks) { c.fillStyle = '#DDE2E8'; c.fillRect(x, top - 24, step, 24); if (k % 2) { c.fillStyle = '#0B0F16'; c.fillRect(x + G, top - 15, 6, 6); } }
    if (u > 0.2 && u < 0.46) { c.fillStyle = '#C9CED6'; c.fillRect(x, top - 42, step, 18); }
    if (k % 2 && !decks) { c.fillStyle = '#E8ECF2'; c.fillRect(x + G, top - 2 * G, G, 2 * G); }
  }
  for (const u of [0.24, 0.33, 0.42]) { // the funnels lean back
    const fx = snap(x0 + u * L), fy = y - lift(u) - 162;
    for (let j = 0; j < 6; j++) { c.fillStyle = j === 5 ? '#16181D' : '#C98F4A'; c.fillRect(fx - j * G, fy - (j + 1) * 12, 30, 12); }
  }
  for (const u of [0.1, 0.8]) { const mx = snap(x0 + u * L), my = y - lift(u) - 120; c.fillStyle = '#8E96A3'; c.fillRect(mx, my - 96, G, 96); c.fillRect(mx - 2 * G, my - 78, 5 * G, G); }
}
export function bones(c: Ctx, x: number, y: number) { // what a whale leaves
  c.fillStyle = '#D9D4C0'; c.fillRect(x - 26 * G, y - 3 * G, 40 * G, G);
  for (let k = 0; k < 9; k++) { const h = 9 + Math.round(Math.sin(k / 8 * Math.PI) * 7), rx = x + (k * 4 - 20) * G; for (let j = 0; j < h; j++) c.fillRect(rx + Math.round(Math.sin(j / h * 2.4) * 3) * G, y - (3 + j) * G, G, G); }
  c.fillRect(x + 14 * G, y - 6 * G, 9 * G, 5 * G); c.fillRect(x + 23 * G, y - 4 * G, 7 * G, 2 * G); c.fillStyle = '#4A4A55'; c.fillRect(x + 16 * G, y - 5 * G, 2 * G, 2 * G);
}
export function worms(c: Ctx, x: number, y: number, seed: number) { // tube worms: white tubes, red plumes
  const r = rng(seed); for (let k = -5; k <= 5; k++) { const h = 5 + Math.floor(r() * 9); c.fillStyle = k % 2 ? '#E8E4D6' : '#B9B6AC'; c.fillRect(x + k * 2 * G, y - h * G, G, h * G); c.fillStyle = '#E0393E'; c.fillRect(x + (k * 2 - 1) * G, y - (h + 2) * G, 3 * G, 2 * G); }
}
export const STILL = { bones, worms, hull, temple, arch, column, boatwreck, rock, coral, vent }; // drawn once and kept; in this order, the big ones first
export function drawStill(c: Ctx, sc: any, base: number) {
  for (const k of Object.keys(STILL)) for (const p of sc.pieces) if (p.k === k) STILL[k](c, p.col * T + T / 2, base - sc.floor[p.col] * T, p.seed, p.n);
}
export function drawLive(c: Ctx, w: any, t: number) { // what moves: kelp, anemones and the glow of the vents
  const sc = w.scene, a = w.cam - 90, b = w.cam + w.W + 90, sway = w.surge > 0 ? 2.2 : 1;
  for (const p of sc.pieces) {
    const x = p.col * T + T / 2;
    if (x < a || x > b) continue;
    const y = w.H - sc.floor[p.col] * T;
    if (p.k === 'kelp') kelp(c, x, y, p.seed, t, sway);
    else if (p.k === 'anemone') anemone(c, x, y, p.seed, t);
    else if (p.k === 'vent') { // a black smoker
      c.fillStyle = '#151C28'; for (let j = 0; j < 15; j++) { const a = (t * 0.45 + j / 15) % 1; c.globalAlpha = 0.5 * (1 - a); disc(c, x + Math.sin(t * 0.7 + j * 2.1 + a * 5) * 10 * a + a * 26, y - 48 - a * 190, 4 + a * 17); } c.globalAlpha = 1; c.fillStyle = Math.floor(t * 6 + p.seed) % 2 ? '#FF9A3D' : '#FFD27A'; c.fillRect(x - G, y - 15 * G, G * 2, G); }
  }
}

// ---- sky, water and what is far away
export const wave = (w: any, x: number) => Math.sin(x * 0.021 + w.t * 1.3) * w.amp * 0.45 + Math.sin(x * 0.0077 - w.t * 0.8) * w.amp * 0.55;
export function drawSky(c: Ctx, w: any, sk: any, t: number, storm: boolean) {
  const h = w.top + w.amp + 4;
  for (let j = 0; j < 5; j++) { c.fillStyle = mix(sk.top, sk.low, j / 4); c.fillRect(0, Math.floor(j * h / 5), w.W, Math.ceil(h / 5)); }
  if (sk.night > 0.4) { c.fillStyle = '#FFFFFF'; for (let i = 0; i < 46; i++) if (h2(i, Math.floor(t * 2 + i), 3) > 0.2) c.fillRect(snap(h2(i, 1, 9) * w.W), snap(h2(i, 2, 9) * (w.top - 12)), G, G); }
  const bx = snap(w.W * (0.08 + 0.84 * sk.sx)), by = snap(14 + sk.sy * (w.top - 30));
  c.fillStyle = sk.day ? '#FFF2A8' : '#E8EEF8'; disc(c, bx, by, 13);
  if (!sk.day) { c.fillStyle = '#B9C4D6'; c.fillRect(bx - 2 * G, by - G, 2 * G, G); c.fillRect(bx + G, by + 2 * G, G, G); }
  const span = w.W + 240;
  for (let i = 0; i < 6; i++) { // clouds
    const x = ((h2(i, 1, 21) * span + t * (4 + 6 * h2(i, 2, 21)) - w.cam * 0.08) % span + span) % span - 120, y = 12 + h2(i, 3, 21) * Math.max(8, w.top - 52);
    c.fillStyle = storm ? '#5B6478' : sk.night > 0.6 ? '#3A4470' : '#FFFFFF';
    disc(c, x, y + 4, 9); disc(c, x + 14, y, 12); disc(c, x + 30, y + 5, 8); c.fillRect(snap(x - 9), snap(y + 9), 48, G * 2);
  }
  if (storm) { // rain, and now and then a flash
    c.fillStyle = '#BFD4EA';
    for (let i = 0; i < 70; i++) c.fillRect(snap(((h2(i, 1, 31) * w.W - t * 160) % w.W + w.W) % w.W), snap((h2(i, 2, 31) * h + t * 420) % h), G, G * 3);
    const f = (t + 3) % 9;
    if (f < 0.12 || (f > 0.3 && f < 0.36)) { c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(0, 0, w.W, h); }
  }
}
export function drawWater(c: Ctx, w: any) { // bands of colour from the surface down, then the waves on top
  const wt = w.scene.water, y0 = w.top + w.amp + 3, n = 16, hh = (w.H - y0) / n;
  for (let j = 0; j < n; j++) { const k = j / (n - 1) * 3, i = Math.min(2, Math.floor(k)); c.fillStyle = mix(wt[i], wt[i + 1], k - i); c.fillRect(0, Math.floor(y0 + j * hh), w.W, Math.ceil(hh) + 1); }
  const sheen = mix(wt[0], '#FFFFFF', 0.35);
  for (let x = 0; x < w.W; x += G) {
    const y = snap(w.top + wave(w, x + w.cam));
    c.fillStyle = wt[0]; c.fillRect(x, y, G, Math.max(0, y0 - y));
    c.fillStyle = (Math.floor((x + w.cam) / G) + Math.floor(w.t * 2)) % 9 < 2 ? '#FFFFFF' : sheen; c.fillRect(x, y, G, G); // foam drifts along the crests
  }
}
export function drawFar(c: Ctx, w: any, layer: number, col: string) { // a ridge that scrolls slower than the bed: 0 is the far one, 1 the nearer
  const sc = w.scene, par = layer ? 0.55 : 0.28, amp = layer ? 110 : 230, base = Math.round((w.H - (w.H - w.top) * 0.27) / 6) * 6 + 6;   // it stands on the horizon
  c.fillStyle = col;
  for (let x = 0; x < w.W; x += 6) {
    const u = (x + w.cam * par) / 6;
    let h;
    if (sc.far === 'city' && !layer) { // a skyline: blocks of different heights, some with a tower
      const b = Math.floor(u / 10), q = h2(b, 1, sc.seed), inb = u - b * 10;
      h = inb < 1 || q < 0.3 ? 0.08 : 0.25 + q * 0.6;
      if (q > 0.75 && inb > 3.5 && inb < 6.5) h += 0.14;
    } else h = Math.pow(noise(u / 22, sc.seed + layer * 9) * 0.72 + noise(u / 5, sc.seed + 4 + layer) * 0.28, 2.2);
    const hh = Math.round(h * amp / 6) * 6;
    c.fillRect(x, base - hh, 6, hh + w.H - base);
  }
}
export function drawRays(c: Ctx, w: any, sk: any, t: number) { // light from the surface, by day
  const k = (1 - sk.night) * 0.075, span = w.W + 300;
  if (k < 0.01) return;
  c.fillStyle = '#FFFFFF';
  for (let i = 0; i < 7; i++) {
    const x0 = ((h2(i, 1, 41) * span - w.cam * 0.4 + Math.sin(t * 0.13 + i) * 50) % span + span) % span - 150, wd = 30 + h2(i, 2, 41) * 60, len = (w.H - w.top) * (0.45 + 0.35 * h2(i, 3, 41));
    for (let y = 0; y < len; y += 12) {
      c.globalAlpha = k * (1 - y / len) * (0.6 + 0.4 * Math.sin(t * 0.7 + i * 2));
      c.fillRect(snap(x0 + y * 0.42), w.top + w.amp + 3 + y, snap(wd * (1 + y / len * 0.5)), 12);
    }
  }
  c.globalAlpha = 1;
}
export function drawSnow(c: Ctx, w: any, t: number) { // specks that sink through the water
  const hh = w.H - w.top - 20;
  c.fillStyle = 'rgba(220,240,255,0.5)';
  for (let i = 0; i < 90; i++) c.fillRect(snap(((h2(i, 1, 51) * w.W - w.cam * 0.7 + Math.sin(t * 0.4 + i) * 12) % w.W + w.W) % w.W), snap(w.top + 16 + (h2(i, 2, 51) * hh + t * (5 + 9 * h2(i, 3, 51))) % hh), G, G);
}
export function drawBuoy(c: Ctx, w: any, x: number, t: number, alarm: boolean) { // it floats over the main sight and blinks red while something needs you
  const y = snap(w.top + wave(w, x));
  c.fillStyle = '#C8372D'; c.fillRect(x - 2 * G, y - 4 * G, 4 * G, 5 * G);
  c.fillStyle = '#FFFFFF'; c.fillRect(x - 2 * G, y - 2 * G, 4 * G, G);
  c.fillStyle = '#3A3F47'; c.fillRect(x - G / 2 - 1, y - 8 * G, G, 4 * G);
  c.fillStyle = alarm ? (Math.floor(t * 4) % 2 ? '#FF3B3B' : '#6E1010') : '#55FF55'; c.fillRect(x - G, y - 10 * G, 2 * G, 2 * G);
}
export function pole(c: Ctx, x: number, from: number, to: number, gaps: number[]) { // it leaves out the lines where the name of a vessel stands
  for (let y = from; y < to; y += G) if (!gaps.some((g) => y + G > g - 15 && y < g + 1)) c.fillRect(x, y, G, G);
}
export function drawFlag(c: Ctx, w: any, x: number, col: string, name: string, on: boolean, at?: number, up = 0, gaps: number[] = []) { // a float with a pennant marks the waters of one project; the pennant of the current one flies longer
  const y = snap(at ?? w.top + wave(w, x));
  if (at === undefined) { c.fillStyle = '#E3B341'; c.fillRect(x - 2 * G, y - 2 * G, 5 * G, 3 * G); }
  const own = w.realm?.pennant;   // every world beside the sea has its own flag
  c.fillStyle = own?.pole ?? '#FFFFFF'; if (gaps.length) pole(c, x, y - 12 * G - up, y - 2 * G, gaps); else c.fillRect(x, y - 12 * G - up, G, 10 * G + up);
  if (own) (on ? own.long : own.short).forEach((row: string, j: number) => { for (const q of row.matchAll(/([^.])\1*/g)) { c.fillStyle = q[1] === 'P' ? col : own.pal[q[1]!]; c.fillRect(x + (1 + q.index) * G, y - (12 - j) * G - up, q[0].length * G, G); } });
  else { c.fillStyle = col; c.fillRect(x + G, y - 12 * G - up, (on ? 10 : 6) * G, 4 * G); }
  c.font = SMALL; c.textAlign = 'left'; c.textBaseline = 'bottom';
  c.fillStyle = '#000000'; c.fillRect(x + G, y - 12 * G - up - 18, c.measureText(name).width + 6, 16);
  c.fillStyle = '#FFFFFF'; c.fillText(name, x + G + 3, y - 12 * G - up - 2);
}

// ---- light: the water darkens with depth and at night; lamps, windows and the cursor cut holes in the dark. Drawn small and blown up, so it steps in blocks.
export function lightsOf(w: any) { // everything that shines, in screen coordinates
  const out = [], cam = w.cam, foot = w.H + w.dip;
  for (const l of w.scene?.lights ?? []) { const x = l.x - cam; if (x > -200 && x < w.W + 200) out.push({ x, y: floorY(w, l.x) - l.up - w.dip, r: l.r, a: 0.85, col: l.col }); }
  for (const c of w.list) {
    const glow = c.glow ?? c.S.glow; if (!glow || c.gone || c.S.space === 'glass') continue;
    if (c.y - glow > foot) continue;
    const x = c.x - cam, lamp = c.S.brain === 'cruise';
    if (x > -220 && x < w.W + 220) out.push({ x: x + (lamp ? c.dir * 190 : c.S.deep ? c.dir * 12 : 0), y: c.y - w.dip - (c.S.deep ? 12 : 0), r: glow, a: 0.9, col: c.S.lightCol || (c.cols && c.cols[0]) || '#BFE9FF' });
  }
  for (const r of w.rects) out.push({ x: r.x + r.w / 2, y: r.y + r.h / 2, r: Math.max(r.w, r.h) * 0.7, a: 0.5, col: null }); // a window lights the water round it
  if (sees(w)) out.push({ x: w.ptr.x, y: w.ptr.y - w.dip, r: 110, a: 0.6, col: null }); // the cursor is a torch
  return out;
}
export function drawLight(lc: Ctx, w: any, sk: any, ls: any[], k: number) { // k: screen pixels in one cell of light
  const cw = Math.ceil(w.W / k), ch = Math.ceil(w.H / k), sc = w.scene;
  lc.globalCompositeOperation = 'source-over'; lc.clearRect(0, 0, cw, ch);
  for (let j = 0; j < ch; j++) {
    const y = (j + 0.5) * k + w.dip;
    if (sc && y < w.top) continue;
    const d = (y - w.top) / Math.max(1, w.H - w.top), a = !sc ? w.dark : clamp(sk.night * 0.26 + sc.dark * Math.pow(d, 1.4) * (0.6 + 0.35 * sk.night) + w.gloom, 0, 0.84);
    lc.fillStyle = `rgba(4,10,32,${a.toFixed(3)})`; lc.fillRect(0, j, cw, 1);
  }
  lc.globalCompositeOperation = 'destination-out';
  for (const l of ls) {
    const g = lc.createRadialGradient(l.x / k, l.y / k, 0, l.x / k, l.y / k, l.r / k);
    g.addColorStop(0, `rgba(0,0,0,${l.a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g; lc.fillRect((l.x - l.r) / k, (l.y - l.r) / k, 2 * l.r / k, 2 * l.r / k);
  }
  lc.globalCompositeOperation = 'source-over';
  for (const l of ls) if (l.col) { // a little of the lamp's own colour
    const [r, gg, b] = rgb(l.col), g = lc.createRadialGradient(l.x / k, l.y / k, 0, l.x / k, l.y / k, l.r * 0.7 / k);
    g.addColorStop(0, `rgba(${r},${gg},${b},0.26)`); g.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    lc.fillStyle = g; lc.fillRect((l.x - l.r) / k, (l.y - l.r) / k, 2 * l.r / k, 2 * l.r / k);
  }
}

// ---- creatures: every one is a recipe (a row of SPECIES) plus a seed
export const TURTLE = ['.....gggggg......', '...gghgghgghg....', '..ghgghgghgghgbb.', '.gghgghgghgghbbeb', 't.' + rep('g', 11) + 'bbbb', '...' + rep('g', 11) + '...'];
export const SHARK = [rep('.', 13) + 'd' + rep('.', 13), rep('.', 12) + 'ddd' + rep('.', 12)];
// A dolphin and a whale beat up and down with a level tail. From the side its flukes are edge-on: a flat blade, never an upright fork.
export const DOLPHIN = [row('.', 10, 'd', 2, '.', 14), row('.', 10, 'd', 3, '.', 13)], DOLFIN = [row('.', 13, 'f', 2, '.', 11), row('.', 12, 'f', 2, '.', 12)];
export const WHALE = [row('.', 22, 'k', 8, '.', 10), row('.', 18, 'k', 16, '.', 6)], WHALEFIN = [row('.', 15, 'k', 3, '.', 22), row('.', 16, 'k', 2, '.', 22)], WHALEBACK = row('.', 15, 'k', 22, '.', 3);
export const WHALEFLAT = [...WHALE, WHALEBACK, row('.', 12, 'k', 26, '.', 2), row('.', 9, 'k', 27, 'e', 1, 'k', 2, '.', 1), row('k', 40), row('.', 2, 'k', 38), row('.', 9, 'k', 8, 'b', 22, '.', 1), row('.', 12, 'k', 5, 'b', 20, '.', 3), row('.', 15, 'k', 2, '.', 3, 'b', 14, '.', 6), ...WHALEFIN];
export const ANGTOP = [row('.', 9, 's', 3, '.', 4), row('.', 8, 's', 1, '.', 3, 'y', 1, '.', 3), row('.', 4, 'b', 4, 's', 1, '.', 7)];
export const ANGLOW = [row('t', 2, '.', 1, 'b', 6, 'e', 1, 'b', 3, '.', 3), row('t', 2, 'b', 12, '.', 2), row('t', 2, '.', 1, 'b', 5, 'w', 1, 'b', 1, 'w', 1, 'b', 1, 'w', 1, '.', 3)];
export const ANGJAW = [row('.', 4, 'b', 4, 'w', 1, 'b', 1, 'w', 1, 'b', 1, '.', 4), row('.', 5, 'b', 7, '.', 4)];
export const SUBTOP = [row('.', 14, 'p', 2, '.', 14), row('.', 14, 'p', 1, '.', 15), row('.', 11, 'm', 6, '.', 13), row('.', 11, 'm', 6, '.', 13), row('.', 4, 'h', 21, '.', 5)];
export const SUBMID = row('h', 4, 'o', 1, 'h', 4, 'o', 1, 'h', 4, 'o', 1, 'h', 11, 'y', 1, '.', 1), SUBKEEL = row('.', 4, 'd', 21, '.', 5);
export let SPR: Record<string, string[][]> = {
  ...Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.art])),
  fish: [
    ['...bbbb...', 't.bbbbbbb.', 'ttbbbbbebb', 'ttbbmmbbbb', 't.lllllll.', '...llll...'],
    ['...bbbb...', '..bbbbbbb.', 'ttbbbbbebb', 't.bbmmbbbb', '..lllllll.', '...llll...'],
  ],
  crab: [
    ['k.k.......k.k', '.kk.e...e.kk.', '..k.r...r.k..', '..rrrrrrrrr..', '.rrrrrrrrrrr.', '..rrrrrrrrr..', '.l.l.l.l.l.l.'],
    ['.k.k.....k.k.', '.kk.e...e.kk.', '..k.r...r.k..', '..rrrrrrrrr..', '.rrrrrrrrrrr.', '..rrrrrrrrr..', 'l.l.l...l.l.l'],
  ],
  turtle: [
    [...TURTLE, '..ff.......ff....', '.ff.........ff...'],
    [...TURTLE, '...ff.....ff.....', '....ff...ff......'],
  ],
  shark: [
    [...SHARK, 't' + rep('.', 10) + 'ddddd' + rep('.', 11), 'tt' + rep('.', 5) + rep('d', 15) + rep('.', 5), '.ttt.' + rep('d', 18) + 'ed..', '..tt' + rep('d', 22) + '.', '.ttt.' + rep('g', 17) + 'wgwg.', 'tt' + rep('.', 5) + rep('g', 17) + '...', 't' + rep('.', 10) + 'ff' + rep('.', 14), rep('.', 11) + 'f' + rep('.', 15)],
    [...SHARK, rep('.', 11) + 'ddddd' + rep('.', 11), '.t' + rep('.', 5) + rep('d', 15) + rep('.', 5), '.ttt.' + rep('d', 18) + 'ed..', '..tt' + rep('d', 22) + '.', '.ttt.' + rep('g', 17) + 'wgwg.', '.t' + rep('.', 5) + rep('g', 17) + '...', rep('.', 11) + 'ff' + rep('.', 14), rep('.', 11) + 'f' + rep('.', 15)],
  ],
  dolphin: [ // the tail up, then down
    [...DOLPHIN, row('t', 6, '.', 3, 'd', 8, '.', 9), row('.', 4, 'd', 17, '.', 5), row('.', 6, 'd', 17, 'e', 1, '.', 2), row('.', 8, 'd', 16, 'n', 2), row('.', 9, 'w', 14, '.', 3), row('.', 11, 'w', 10, '.', 5), ...DOLFIN],
    [...DOLPHIN, row('.', 9, 'd', 8, '.', 9), row('.', 8, 'd', 13, '.', 5), row('.', 6, 'd', 17, 'e', 1, '.', 2), row('.', 5, 'd', 19, 'n', 2), row('.', 4, 'd', 5, 'w', 14, '.', 3), row('t', 6, '.', 5, 'w', 10, '.', 5), ...DOLFIN],
  ],
  angler: [
    [...ANGTOP, row('t', 1, '.', 2, 'b', 8, '.', 5), ...ANGLOW, row('t', 1, '.', 2, 'b', 5, '.', 8), ...ANGJAW],
    [...ANGTOP, row('.', 3, 'b', 8, '.', 5), ...ANGLOW, row('t', 1, '.', 2, 'b', 10, '.', 3), ...ANGJAW],
  ],
  whale: [ // up, level, down and level again: from up to down in one step it would jump
    [...WHALE, row('k', 8, '.', 7, 'k', 22, '.', 3), row('.', 2, 'k', 36, '.', 2), row('.', 6, 'k', 30, 'e', 1, 'k', 2, '.', 1), row('.', 9, 'k', 31), row('.', 11, 'k', 29), row('.', 13, 'k', 4, 'b', 22, '.', 1), row('.', 15, 'k', 2, 'b', 20, '.', 3), row('.', 15, 'k', 2, '.', 3, 'b', 14, '.', 6), ...WHALEFIN],
    WHALEFLAT,
    [...WHALE, WHALEBACK, row('.', 14, 'k', 24, '.', 2), row('.', 12, 'k', 24, 'e', 1, 'k', 2, '.', 1), row('.', 10, 'k', 30), row('.', 8, 'k', 32), row('.', 6, 'k', 11, 'b', 22, '.', 1), row('k', 17, 'b', 20, '.', 3), row('.', 2, 'k', 6, '.', 7, 'k', 2, '.', 3, 'b', 14, '.', 6), ...WHALEFIN],
    WHALEFLAT,
  ],
  sub: [
    [...SUBTOP, row('r', 1, '.', 1, 'h', 25, '.', 3), 'rr' + SUBMID, row('r', 1, '.', 1, 'h', 25, '.', 3), SUBKEEL],
    [...SUBTOP, row('.', 2, 'h', 25, '.', 3), '.r' + SUBMID, row('.', 2, 'h', 25, '.', 3), SUBKEEL],
  ],
  boat: [[
    row('.', 8, 'm', 1, 'f', 2, '.', 11), row('.', 8, 'm', 1, 'f', 2, '.', 11), row('.', 8, 'm', 1, '.', 13), row('.', 8, 'm', 1, '.', 13), row('.', 5, 'c', 6, '.', 11), row('.', 5, 'c', 1, 'w', 1, 'c', 1, 'w', 1, 'c', 2, '.', 11),
    row('.', 5, 'c', 6, '.', 8, 'b', 1, '.', 2), row('h', 22), row('.', 1, 'H', 20, '.', 1), row('.', 2, 'H', 18, '.', 2), row('.', 3, 'H', 16, '.', 3),
  ]],
  sail: [[
    row('.', 8, 'm', 1, 'f', 2, '.', 7), row('.', 7, 's', 1, 'm', 1, 'f', 2, '.', 7), row('.', 6, 's', 2, 'm', 1, '.', 9), row('.', 5, 's', 3, 'm', 1, 's', 1, '.', 8), row('.', 4, 's', 4, 'm', 1, 's', 2, '.', 7), row('.', 3, 's', 5, 'm', 1, 's', 3, '.', 6),
    row('.', 2, 's', 6, 'm', 1, 's', 4, '.', 5), row('.', 1, 's', 7, 'm', 1, 's', 5, '.', 4), row('.', 8, 'm', 1, '.', 9), row('h', 18), row('.', 1, 'H', 16, '.', 1), row('.', 2, 'H', 14, '.', 2),
  ]],
  mullet: [
    ['....bbbb....', 't.bbbbbbbb..', 'ttbbbbbbbebb', 't.llllllll..', '....llll....'],
    ['....bbbb....', '.tbbbbbbbb..', '.tbbbbbbbebb', '.tllllllll..', '....llll....'],
  ],
  barracuda: [
    [row('.', 10, 'b', 2, '.', 12), row('t', 1, '.', 4, 'b', 14, '.', 5), row('t', 2, '.', 1, 'b', 2, 's', 1, 'b', 2, 's', 1, 'b', 2, 's', 1, 'b', 2, 's', 1, 'b', 4, 'e', 1, 'b', 2, '.', 2), row('.', 1, 't', 2, 'b', 21), row('t', 2, '.', 1, 'l', 16, 'w', 1, 'l', 1, 'w', 1, '.', 2), row('t', 1, '.', 7, 'l', 2, '.', 6, 'l', 1, '.', 7)],
    [row('.', 10, 'b', 2, '.', 12), row('.', 1, 't', 1, '.', 3, 'b', 14, '.', 5), row('.', 1, 't', 1, '.', 1, 'b', 2, 's', 1, 'b', 2, 's', 1, 'b', 2, 's', 1, 'b', 2, 's', 1, 'b', 4, 'e', 1, 'b', 2, '.', 2), row('.', 1, 't', 2, 'b', 21), row('.', 1, 't', 1, '.', 1, 'l', 16, 'w', 1, 'l', 1, 'w', 1, '.', 2), row('.', 1, 't', 1, '.', 6, 'l', 2, '.', 6, 'l', 1, '.', 7)],
  ],
  grouper: [
    ['.....sssssss......', '...bbbbbbbbbbb....', 't.bbmbbbmbbbbbb...', 'ttbbbbmbbbbbbebb..', 'ttbmbbbbbmbbbbbbb.', 'ttbbbbmbbbbbbbbrr.', 'ttbbmbbbbbmbbbbb..', 't.bbbbbbbbbbbbb...', '...lllllllllll....', '.....ff....f......'],
    ['.....sssssss......', '...bbbbbbbbbbb....', '.tbbmbbbmbbbbbb...', '.tbbbbmbbbbbbebb..', '.tbmbbbbbmbbbbbbb.', '.tbbbbmbbbbbbbbrr.', '.tbbmbbbbbmbbbbb..', '.tbbbbbbbbbbbbb...', '...lllllllllll....', '....ff......f.....'],
  ],
  minnow: [['b.bb.', 'bbbbb', 'b.bb.'], ['.bbb.', '.bbbb', '.bbb.']],
  tang: [["....bbbb....","t.bbbbbbbb..","ttbbmmbbbbb.","ttbbbmmbbebb","ttbbbbmmbbbb","ttbbbbbbbbb.","t.bbllllbb..","....llll...."], ["....bbbb....","..bbbbbbbb..",".tbbmmbbbbb.",".tbbbmmbbebb",".tbbbbmmbbbb",".tbbbbbbbbb.","..bbllllbb..","....llll...."]],
  angel: [["....bb......",".....bb.....",".....bbb....","....bbmbb...","t.bbbbmbbm..","ttbbbbmbbmeb","ttbbbbmbbmbb","t.bbbbmbbm..","....bbmbl...",".....bbl....",".....bb.....","....bb......"], ["....bb......",".....bb.....",".....bbb....","....bbmbb...","..bbbbmbbm..",".tbbbbmbbmeb",".tbbbbmbbmbb","..bbbbmbbm..","....bbmbl...",".....bbl....",".....bb.....","....bb......"]],
  sardine: [["...bbbbbb....","t.bbbbbbbbbb.","ttmmmmmmmmmeb","t.llllllllll.","....llll....."], ["...bbbbbb....","..bbbbbbbbbb.",".tmmmmmmmmmeb","..llllllllll.","....llll....."]],
  seahorse: [["...b...","..bbb..",".bbebb.",".bbbbbl","..bb...",".bblb..","tbblbb.","tbblbb.",".bblb..","..bb...","..b....","..b.b..","...bb.."], ["...b...","..bbb..",".bbebb.",".bbbbbl","..bb...",".bblb..",".bblbb.",".bblbb.",".bblb..","..bb...","..b....","..b.b..","...bb.."]],
  gull: [['..g......', '..gw.....', '...ww.ww.', '..wwwwweo', '.wwwww...'], ['......ww.', '..wwwwweo', '.wwwwww..', '...ww....', '..gw.....', '..g......']],
  pufferlean: [ // a puffer as it is when nothing frightens it
    ['......bbbbbb.......', '...bbbbmbbbmbbb....', 't.bbmbbbbbbbbbwwb..', 'ttbbbbbbttbbbbwebbt', 'ttbbmbbbbttbbbbbbbt', 't.bbbbbbbbbbbbbbb..', '...lllllllllllll...', '......lllllll......'],
    ['......bbbbbb.......', '...bbbbmbbbmbbb....', '..bbmbbbbbbbbbwwb..', '.tbbbbbbttbbbbwebbt', '.tbbmbbbttbbbbbbbbt', '..bbbbbbbbbbbbbbb..', '...lllllllllllll...', '......lllllll......'],
  ],
  hermitbare: [ // a hermit crab between two shells: soft behind
    ['.....................', '.....................', '.....................', '.....................', '..............e..e...', '..............r..r...', '..............r..r.rr', '............rrrrrrr.r', '......lll..rrrrrrrr..', '.....lllllrrrrrrrrrrr', '.....llll.rrrrrrrrr..', '......lll..rkrkrkk...', '...........k..k.k..k.', '..........k..k..k...k'],
    ['.....................', '.....................', '.....................', '.....................', '..............e..e...', '..............r..r...', '..............r..r.rr', '............rrrrrrr.r', '.......ll..rrrrrrrr..', '.....lllllrrrrrrrrrrr', '.....llll.rrrrrrrrr..', '......ll...rkrkrkk...', '..........k..k..k.k..', '.........k..k...k..k.'],
  ],
  isopod: [
    ['......bbbbbbbb......', '...bbbtbbtbbtbbbb...', '.tbbtbbtbbtbbtbbbbe.', 'ttbbtbbtbbtbbtbbbbbl', '.tllllllllllllllll.l', '...k.k.k.k.k.k.k....', '..k.k.k.k.k.k.k.....'],
    ['......bbbbbbbb......', '...bbbtbbtbbtbbbb...', '.tbbtbbtbbtbbtbbbbe.', 'ttbbtbbtbbtbbtbbbbbl', '.tllllllllllllllll.l', '...k.k.k.k.k.k.k....', '...k.k.k.k.k.k.k....'],
  ],
  lanternfish: [['..bbbbb..', 't.bbbbbeb', 'ttbbbbbbb', 't.gbgbgb.'], ['..bbbbb..', '..bbbbbeb', '.tbbbbbbb', '..bgbgbg.']],
  loaf: [['.bbbbbb.', 'bhbhbhbb', 'bbbbbbbb', 'dbbbbbbd', '.dddddd.']],
};
export const FISHPAL = [
  { b: '#FF8A3D', t: '#E0611A', m: '#FFFFFF', l: '#FFB37A', e: '#000000' },
  { b: '#FFE14D', t: '#E0B91A', m: '#FFFFFF', l: '#FFF2A8', e: '#000000' },
  { b: '#4D9DFF', t: '#FFE14D', m: '#1F5FBF', l: '#9CC8FF', e: '#000000' },
  { b: '#FF5C8A', t: '#C2305F', m: '#FFD1DF', l: '#FF9DB8', e: '#000000' },
  { b: '#B5F5EC', t: '#4FD1C5', m: '#2A8F86', l: '#E3FFFB', e: '#000000' },
  { b: '#C9BEFF', t: '#8E7BF0', m: '#5B49B8', l: '#E6E0FF', e: '#000000' },
];
export const GREENFISH = { b: '#55FF55', t: '#00AA00', m: '#00AA00', l: '#A8FFA8', s: '#00AA00', y: '#A8FFA8', w: '#FFFFFF', e: '#000000' };   // every letter a schooling kind uses
export const JELLY = [['#FF9DE1', '#FFE3F7'], ['#9DE8FF', '#E3F9FF'], ['#C9BEFF', '#F0ECFF'], ['#B5F5EC', '#EAFFFB']];
export let PAL: Record<string, Record<string, string>> = {
  ...Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.pal])),
  crab: { r: '#FF5555', k: '#AA0000', e: '#000000', l: '#AA0000' },
  turtle: { g: '#2E9E4F', h: '#7BE08A', b: '#B07A45', e: '#000000', t: '#B07A45', f: '#B07A45' },
  shark: { d: '#6B7787', g: '#B9C4D6', t: '#6B7787', f: '#6B7787', e: '#FFFFFF', w: '#FFFFFF' },
  dolphin: { d: '#6F8FB0', w: '#DCE8F2', t: '#55708E', f: '#55708E', n: '#6F8FB0', e: '#0B0F16' },
  angler: { b: '#4A3A63', t: '#33284A', e: '#F4F1D0', w: '#FFFFFF', s: '#7D6A9B', y: '#FFF08A' },
  whale: { k: '#14365C', b: '#1D4775', e: '#0A1E36' },
  sub: { h: '#E3B341', m: '#C9952B', d: '#9C7420', o: '#9FE8FF', y: '#FFFBD0', p: '#4A4F57', r: '#4A4F57' },
  boat: { m: '#5A4632', f: '#55FF55', c: '#F2F2F2', w: '#4FB8E0', b: '#5A4632', h: '#F2F2F2', H: '#B8473D' },
  sail: { m: '#5A4632', f: '#55FF55', s: '#FFFFFF', h: '#F2F2F2', H: '#2F6FA8' },
  mullet: { b: '#8FA3AD', t: '#5F747E', l: '#DDE6E8', e: '#000000' },
  barracuda: { b: '#7C93A6', s: '#4C5F70', t: '#4C5F70', l: '#E3EAEE', w: '#FFFFFF', e: '#000000' },
  grouper: { b: '#8A5A3C', m: '#C79A6B', s: '#6B4329', t: '#6B4329', l: '#B98A62', f: '#6B4329', r: '#E3B9A0', e: '#000000' },
  minnow: { b: '#4D7FB8' },
  tang: { b: '#4D9DFF', t: '#FFE14D', m: '#16357A', l: '#9CC8FF', e: '#000000' },
  angel: { b: '#FFE9A8', t: '#FFE14D', m: '#2B2B3A', l: '#FFFFFF', e: '#000000' },
  sardine: { b: '#5E86A6', t: '#4C6E8A', m: '#A9D3E6', l: '#EEF7FB', e: '#000000' },
  seahorse: { b: '#F2A93B', t: '#C97A1E', l: '#FFE0A0', e: '#000000' },
  gull: { w: '#FFFFFF', g: '#8E9AA8', e: '#000000', o: '#F2A93B' },
  pufferlean: { b: '#D9A95B', t: '#A87433', l: '#FFF6DF', m: '#7A5226', w: '#FFFFFF', e: '#000000' },
  hermitbare: { l: '#F2B9A0', r: '#E8553D', k: '#A8321F', e: '#000000' },
  isopod: { b: '#C9B8C4', t: '#8E7A8C', l: '#E9DDE4', k: '#6B5868', e: '#1A1420' },
  lanternfish: { b: '#4C6E9A', t: '#34507A', g: '#8CF5FF', e: '#F4F1D0' },
  loaf: { b: '#C98F4A', h: '#F2C27A', d: '#8A5A2B' },
};
// body: how it is drawn (sprite, chain, arms, bell, legs). space: water (swims in the world), floor (walks the bed), top (floats on the surface),
// glass (walks on the desk itself, in front of the water). home: the highest layer it reaches (0 behind the windows, 1 between them, 2 in front).
// flock: it swims with its own kind (loose: near them, not in step). den: it keeps to one home. hang: it hovers and waits. What has none of these lives alone.
// px: the size of its pixels. zone: the depths it keeps, 0 the surface, 1 the bed. gait: how it swims (GAIT). ram: it can never stop. pod: it follows the first of its kind.
// beat: tail beats, two a cycle, in a second.
// breath: seconds between trips to the surface for air. range: how far it goes from home. rises: it comes up out of the trench.
// mind: how much it notices. v speed, turn agility, sense how far it sees, r body size, bite how much one meal fills, hungry how fast hunger grows,
// guest: it visits, and the number is how often it is the one that comes (GUESTS at once, each for a few minutes); 0: only when it is asked for. glides: its leap is long and flat.
// breed meals before a young one, cap the most that breeding makes, min below this newcomers swim in. brain: its own way of thinking, where the common one does not fit.
// messy: its bite is seen from afar, with bubbles, and the school bursts apart. scares: whom it drives off without eating them. abyss: it lives in the trench (deep.ts), and there is none in a sea without one.
export const GUESTS = 5;   // the schools are smaller by as many, so the sea holds no more animals than before there were guests
const guest = (art: string, often: number, o: Record<string, unknown>) => {
  const S = { body: 'sprite', art, px: 2, guest: often, space: 'water', home: 0, mind: 2, v: 20, turn: 1.6, sense: 110, r: 20, eats: ['plankton'], bite: 0.4, hungry: 0.005, breed: 0, cap: 2, min: 0, dot: KINDS[art]!.pal.b, ...o };
  return S.space === 'floor' ? { ...S, lift: KINDS[art]!.art[0]!.length * S.px / 2 - 8 } : S;   // lift: a tall one stands on the bed, not in it
};
export let SPECIES: Record<string, any> = {
  fish:    { body: 'sprite', art: 'fish', arts: ['sardine', 'tang', 'angel', 'fish', 'clownfish', 'idol', 'parrotfish', 'triggerfish'], px: 2, gait: 'burst', flock: true, space: 'water', home: 0, mind: 1, v: 44, turn: 3, sense: 120, r: 14, eats: ['plankton'], bite: 0.22, hungry: 0.02, breed: 3, cap: 74, min: 50, pals: FISHPAL, dot: '#FFE14D' },
  jelly:   { body: 'bell', brain: 'drift', space: 'water', home: 0, mind: 0, v: 10, turn: 1, sense: 0, r: 14, eats: ['plankton'], bite: 0.3, hungry: 0.01, breed: 5, cap: 14, min: 7, glow: 44, dot: '#FF9DE1' },
  crab:    { body: 'sprite', art: 'crab', px: 2, space: 'floor', home: 0, mind: 1, v: 30, turn: 6, sense: 160, r: 16, eats: ['scrap', 'plankton'], bite: 0.3, hungry: 0.012, breed: 5, cap: 12, min: 6, dot: '#FF5555' },
  angler:  { body: 'sprite', art: 'angler', space: 'water', home: 0, mind: 2, v: 26, turn: 2, sense: 150, r: 16, eats: ['fish'], bite: 0.7, hungry: 0.005, breed: 9, cap: 3, min: 2, glow: 46, deep: true, lightCol: '#FFF08A', dot: '#FFF08A' },
  eel:     { body: 'chain', zone: [0.6, 1], space: 'water', home: 1, mind: 2, v: 58, turn: 2.5, sense: 220, r: 12, eats: ['fish'], scares: ['octopus'], bite: 0.6, hungry: 0.008, breed: 5, cap: 4, min: 2, lurks: true, dot: '#7BD65A' },
  turtle:  { body: 'sprite', art: 'turtle', zone: [0.1, 0.8], gait: 'stroke', breath: 95, space: 'water', home: 2, mind: 3, v: 24, turn: 1.5, sense: 200, r: 24, eats: ['jelly', 'plankton'], bite: 0.25, hungry: 0.01, breed: 12, cap: 4, min: 2, dot: '#55FF55' },
  shark:   { body: 'sprite', art: 'shark', px: 4, zone: [0.2, 0.7], ram: true, space: 'water', home: 0, mind: 3, v: 58, turn: 0.9, sense: 300, r: 30, eats: ['fish', 'eel', 'mullet'], messy: true, scares: ['seal', 'octopus', 'penguin'], bite: 0.6, hungry: 0.007, breed: 6, cap: 3, min: 2, dot: '#FFFFFF' },
  crawler: { body: 'legs', brain: 'crawler', space: 'glass', home: 2, mind: 4, v: 70, turn: 6, sense: 230, r: 16, eats: ['crumb'], bite: 0.3, hungry: 0, breed: 0, cap: 4, min: 1, dot: '#FF5555' },
  dolphin: { body: 'sprite', art: 'dolphin', pod: true, breath: 24, gait: 'stroke', space: 'water', home: 2, mind: 5, v: 84, turn: 2.6, sense: 280, r: 24, eats: ['fish'], bite: 0.5, hungry: 0.006, breed: 9, cap: 4, min: 3, high: true, plays: true, leaps: true, dot: '#BFD4EA' },
  octopus: { body: 'arms', bed: true, gait: 'jet', space: 'water', home: 2, mind: 5, v: 46, turn: 3, sense: 260, r: 20, eats: ['crab'], bite: 0.7, hungry: 0.006, breed: 5, cap: 3, min: 2, perch: true, hides: true, dot: '#E06CC3' },
  whale:   { body: 'sprite', art: 'whale', brain: 'cruise', space: 'water', home: 0, mind: 5, v: 16, turn: 0.4, sense: 0, r: 60, eats: [], bite: 0, hungry: 0, breed: 0, cap: 2, min: 1, far: true, px: 6, beat: 0.4, dot: '#4D7FB8' },
  sub:     { body: 'submarine', art: 'sub', brain: 'cruise', far: true, space: 'water', home: 0, mind: 0, v: 22, turn: 0.4, sense: 0, r: 90, eats: [], bite: 0, hungry: 0, breed: 0, cap: 1, min: 1, glow: 170, lightCol: '#FFFBD0', dot: '#E3B341' },
  mullet:  { body: 'sprite', art: 'mullet', px: 2, zone: [0.04, 0.35], gait: 'burst', flock: true, loose: true, space: 'water', home: 0, mind: 1, v: 30, turn: 1.8, sense: 130, r: 16, eats: ['plankton', 'scrap'], bite: 0.22, hungry: 0.015, breed: 4, cap: 18, min: 12, dot: '#DDE6E8' },
  barracuda: { body: 'sprite', art: 'barracuda', zone: [0.12, 0.5], range: 420, hang: true, space: 'water', home: 1, mind: 3, v: 74, turn: 3.4, sense: 210, r: 26, eats: ['fish', 'mullet'], bite: 0.7, hungry: 0.006, breed: 9, cap: 3, min: 2, dot: '#7C93A6' },
  grouper: { body: 'sprite', art: 'grouper', den: true, space: 'water', home: 0, mind: 2, v: 20, turn: 1.6, sense: 110, r: 26, eats: ['crab', 'mullet'], bite: 0.8, hungry: 0.004, breed: 9, cap: 3, min: 2, dot: '#C79A6B' },
  ray:     { body: 'ray', zone: [0.35, 0.8], gait: 'stroke', ram: true, space: 'water', home: 0, mind: 2, v: 36, turn: 0.8, sense: 90, r: 42, eats: ['plankton'], bite: 0.1, hungry: 0.004, breed: 0, cap: 2, min: 2, dot: '#3B5576' },
  squid:   { body: 'squid', deep: true, rises: true, gait: 'jet', space: 'water', home: 0, mind: 2, v: 62, turn: 1.4, sense: 230, r: 46, eats: ['fish', 'mullet'], bite: 0.8, hungry: 0.006, breed: 0, cap: 1, min: 1, glow: 70, lightCol: '#FF9A8A', dot: '#D9604F' },
  seahorse: { body: 'sprite', art: 'seahorse', px: 2, den: true, weed: true, range: 40, space: 'water', home: 0, mind: 0, v: 9, turn: 2, sense: 60, r: 12, eats: ['plankton'], bite: 0.2, hungry: 0.01, breed: 6, cap: 7, min: 5, dot: '#F2A93B' },
  gull:    { body: 'sprite', art: 'gull', brain: 'gull', px: 2, space: 'top', home: 0, mind: 1, v: 46, turn: 1, sense: 0, r: 14, eats: [], bite: 0, hungry: 0, breed: 0, cap: 5, min: 4, dot: '#FFFFFF' },
  minnow:  { body: 'sprite', art: 'minnow', zone: [0.25, 0.7], flock: true, space: 'water', home: 0, mind: 0, v: 20, turn: 2, sense: 0, r: 5, eats: [], bite: 0, hungry: 0, breed: 0, cap: 30, min: 27, far: true, px: 2, dot: '#4D7FB8' },
  fisher:  { body: 'sprite', art: 'boat', brain: 'fisher', space: 'top', home: 0, mind: 0, v: 9, turn: 0.5, sense: 0, r: 34, eats: [], bite: 0, hungry: 0, breed: 0, cap: 5, min: 5, dot: '#E3B341' },
  boat:    { body: 'sprite', art: 'boat', brain: 'boat', space: 'top', home: 0, mind: 0, v: 9, turn: 0.5, sense: 0, r: 34, eats: [], bite: 0, hungry: 0, breed: 0, cap: 8, min: 0, dot: '#F2F2F2' },
  // of the trench: a school of lanternfish counts as one, and the far minnows are fewer by as many
  lantern: { body: 'lantern', brain: 'deep', abyss: true, space: 'water', home: 0, mind: 0, v: 13, turn: 1, sense: 0, r: 46, eats: [], bite: 0, hungry: 0, breed: 0, cap: 1, min: 1, glow: 96, lightCol: '#7FE8FF', dot: '#8CF5FF' },
  siphon:  { body: 'siphon', brain: 'deep', abyss: true, space: 'water', home: 0, mind: 0, v: 7, turn: 1, sense: 0, r: 26, eats: [], bite: 0, hungry: 0, breed: 0, cap: 1, min: 1, glow: 90, lightCol: '#FF9DE1', dot: '#FF9DE1' },
  gulper:  { body: 'gulper', brain: 'deep', abyss: true, space: 'water', home: 0, mind: 0, v: 10, turn: 1, sense: 0, r: 34, eats: [], bite: 0, hungry: 0, breed: 0, cap: 1, min: 1, glow: 60, lightCol: '#C9A6FF', dot: '#5C4A86' },
  isopod:  { body: 'sprite', art: 'isopod', px: 2, abyss: true, space: 'floor', range: 80, home: 0, mind: 0, v: 5, turn: 3, sense: 0, r: 16, eats: [], bite: 0, hungry: 0, breed: 0, cap: 2, min: 2, beat: 3, dot: '#C9B8C4' },
  // guests of the reef
  clownfish: guest('clownfish', 0, { zone: [0.75, 0.98], gait: 'burst', v: 22 }), idol: guest('idol', 0, { zone: [0.5, 0.95], gait: 'burst', v: 26 }), parrotfish: guest('parrotfish', 0, { zone: [0.5, 0.95], gait: 'burst', v: 28 }), triggerfish: guest('triggerfish', 0, { zone: [0.5, 0.95], v: 26 }),   // they come as schools
  lionfish: guest('lionfish', 4, { den: true, range: 200, v: 11, sense: 70, eats: ['fish'], bite: 0.8, hungry: 0.003, beat: 1.5 }),
  boxfish: guest('boxfish', 4, { zone: [0.55, 0.95], range: 360, v: 17 }),
  puffer: guest('puffer', 4, { zone: [0.45, 0.95], range: 420, v: 15, r: 22 }),
  seastar: guest('seastar', 4, { space: 'floor', v: 1.5, mind: 0, eats: [], beat: 0.2 }),
  shrimp: guest('shrimp', 3, { space: 'floor', v: 11, eats: ['scrap', 'plankton'] }),
  hermit: guest('hermit', 4, { space: 'floor', v: 8, eats: ['scrap'], beat: 3 }),
  lobster: guest('lobster', 3, { space: 'floor', v: 13, r: 26, eats: ['scrap'], beat: 3 }),
  // of the open water
  flyingfish: guest('flyingfish', 4, { high: true, leaps: true, glides: true, gait: 'burst', v: 88, turn: 2.4 }),
  tuna: guest('tuna', 4, { px: 3, zone: [0.1, 0.5], ram: true, v: 96, turn: 1.4, sense: 200, r: 34, eats: ['fish', 'mullet'], beat: 7 }),
  sailfish: guest('sailfish', 2, { px: 3, zone: [0.05, 0.4], ram: true, v: 108, turn: 1.2, sense: 220, r: 40, eats: ['fish', 'mullet'], beat: 6 }),
  sunfish: guest('sunfish', 2, { px: 3, zone: [0.05, 0.6], v: 13, turn: 0.6, r: 36, eats: ['jelly'], hungry: 0.002, beat: 1.4 }),
  hammerhead: guest('hammerhead', 3, { px: 3, zone: [0.45, 0.9], ram: true, mind: 3, v: 52, turn: 0.9, sense: 240, r: 38, eats: ['fish', 'mullet', 'stingray'], scares: ['seal', 'octopus'] }),
  // over the bed
  sawfish: guest('sawfish', 1, { px: 3, zone: [0.82, 1], ram: true, v: 30, turn: 0.8, r: 40, eats: ['mullet'], beat: 3 }),
  stingray: guest('stingray', 4, { zone: [0.78, 1], ram: true, v: 28, turn: 1, r: 26, beat: 1.8 }),
  seasnake: guest('seasnake', 3, { zone: [0.4, 1], breath: 140, v: 32, r: 30, eats: [], beat: 3 }),
  nautilus: guest('nautilus', 2, { zone: [0.6, 1], gait: 'jet', v: 24, eats: ['scrap', 'plankton'], beat: 2 }),
  cuttlefish: guest('cuttlefish', 3, { zone: [0.55, 0.95], range: 500, v: 22, r: 28, eats: ['crab', 'shrimp'], beat: 5 }),
  // from cold water, up for air
  penguin: guest('penguin', 3, { zone: [0.03, 0.4], breath: 35, leaps: true, gait: 'stroke', mind: 3, v: 92, turn: 2.6, sense: 200, r: 24, eats: ['fish'] }),
  seal: guest('seal', 3, { zone: [0.05, 0.7], breath: 60, gait: 'stroke', mind: 4, v: 60, turn: 2.2, sense: 200, r: 32, eats: ['fish', 'mullet'], beat: 2.4 }),
  walrus: guest('walrus', 1, { px: 3, zone: [0.6, 1], breath: 80, v: 22, r: 44, eats: ['crab'], beat: 1.4 }),
  beluga: guest('beluga', 1, { px: 3, zone: [0.15, 0.7], breath: 70, gait: 'stroke', mind: 4, v: 36, turn: 1, r: 46, eats: ['mullet'], beat: 1.4 }),
  narwhal: guest('narwhal', 0.6, { px: 3, zone: [0.15, 0.7], breath: 75, gait: 'stroke', v: 34, turn: 1, r: 48, eats: ['mullet'], beat: 1.4 }),
  orca: guest('orca', 0.6, { px: 4, zone: [0.1, 0.6], breath: 60, gait: 'stroke', mind: 4, v: 58, turn: 0.9, sense: 260, r: 58, eats: ['fish', 'mullet', 'seal'], scares: ['shark', 'hammerhead', 'dolphin', 'narwhal', 'beluga', 'penguin'], beat: 1.4 }),
  // of warm shallows and still water
  manatee: guest('manatee', 1.5, { px: 3, weed: true, den: true, range: 420, breath: 90, v: 13, turn: 0.7, r: 44, beat: 1 }),
  koi: guest('koi', 0.6, { zone: [0.1, 0.5], gait: 'burst', v: 24 }),
  axolotl: guest('axolotl', 0.6, { den: true, range: 140, v: 9, eats: ['scrap', 'plankton'], beat: 1.6 }),
};
export function recipeFromText(text: string) { // a new kind of creature from nothing but its name: the same name always gives the same creature
  const r = rng(hashText(text.toLowerCase())), mind = Math.floor(r() * 6), body = ['sprite', 'chain', 'bell', 'arms'][Math.floor(r() * 4)];
  const a = CORAL[Math.floor(r() * CORAL.length)], b = CORAL[Math.floor(r() * CORAL.length)];
  return {
    body, art: 'fish', space: 'water', home: mind < 2 ? 0 : mind < 3 ? 1 : 2, mind, v: 20 + Math.floor(r() * 60), turn: 1.5 + Math.round(r() * 30) / 10, sense: 100 + Math.floor(r() * 200), r: 14,
    eats: mind > 3 ? ['fish'] : ['plankton'], bite: 0.3, hungry: 0.01, breed: 6, cap: 8, min: 0, glow: r() < 0.4 ? 40 : 0, len: 8 + Math.floor(r() * 14), arms: 5 + Math.floor(r() * 6),
    pals: [{ b: a[1], t: a[0], m: b[1], l: a[2], e: '#000000' }], cols: [a[1], b[1], a[2]], dot: a[1], made: true,
  };
}

// ---- manners: while the owner works in a window the creatures keep off it. All of it is tunable here.
export const WORK_AT = 0.2, WORK_RISE = 0.3, WORK_FALL = 20, OPEN = 0.8, HUSH_AFTER = 60, HUSH_OUT = 10, ROOM_REACH = 160, ROOM_FOR = 3;   // seconds, except WORK_AT (0..1) and ROOM_REACH (px)
export function stepWork(w: any, dt: number) { // w.work 0..1: up in about 0.3 s while the owner types, clicks or has the pointer on a window; down in about 20 s over open water
  w.poke = Math.max(0, w.poke - dt); w.open = w.ptr.in && !w.over && w.poke <= 0 ? w.open + dt : 0;   // how long the cursor has been over open water, with no click and no key
  w.work = clamp(w.work + ((w.over || w.poke > 0) ? dt / WORK_RISE : -dt / WORK_FALL), 0, 1);
  if (w.work > WORK_AT) w.busy += dt; else if (w.work <= 0) w.busy = 0;
  if (w.busy >= HUSH_AFTER * (w.calm ? 0.5 : 1)) w.hush = 1; else if (w.work <= 0) w.hush = Math.max(0, w.hush - dt / HUSH_OUT);   // long work settles everyone; they come back out over HUSH_OUT s
  if (w.room && (w.room.t -= dt) <= 0) w.room = null;
}
export function poke(w: any, r?: { x: number; y: number; w: number; h: number }) { // a click or key: the owner is working; the window it was in gets room
  w.poke = 1;
  if (r) w.room = { x: r.x, y: r.y, w: r.w, h: r.h, t: ROOM_FOR };
}
export const sees = (w: any): boolean => !w.calm && w.ptr.in && !w.over;   // a window hides the cursor: nothing behind it knows of it
export const mayFollow = (w: any) => sees(w) && (w.work < WORK_AT || w.open > OPEN);   // curious and playful moods start only over open water: at once while the owner is not working, else as soon as the cursor stays there, not on its way from window to window
export const settled = (w: any, c: any) => w.hush > (c.seed % 97) / 97;   // one by one, over HUSH_OUT s, they leave their shelter
export function awayFrom(r: { x: number; y: number; w: number; h: number }, x: number, y: number, reach = ROOM_REACH) { // the way a creature at (x, y) swims to leave a window by calmly, or null when it is far enough
  const qx = clamp(x, r.x, r.x + r.w), qy = clamp(y, r.y, r.y + r.h);
  let dx = x - qx, dy = y - qy, d = Math.hypot(dx, dy);
  if (d >= reach) return null;
  if (d === 0) { dx = x - (r.x + r.w / 2); dy = y - (r.y + r.h / 2); d = Math.hypot(dx, dy) || 1; if (!dx && !dy) dy = -1; }   // inside it: out from the middle
  return { x: dx / d, y: dy / d };
}

export function makeWorld(seed: number) {
  return {
    rnd: rng(seed), dice: rng(seed + 1), day: 0, t: 0, W: 800, H: 600, cam: 0, top: 84, amp: 6, gloom: 0, surge: 0, n: 0, bloom: 0, tide: 0, tame: false, open: 0, fizz: 0, calm: false, scene: null, farPal: null, guard: null, crumb: null, work: 0, poke: 0, busy: 0, hush: 0, room: null,
    list: [], groups: [], food: [], scare: [], bubbles: [], rects: [], ...NEW_WORLD(), night: 0, dip: 0, shade: null, shadeAt: 200, over: false, ptr: { x: -999, y: -999, v: 0, idle: 99, in: false },
  };
}
export function bedH(sc: any, x: number) { // how high the bed is at x, in pixels: a slope between the middles of the tiles; 0 over the trench
    const u = x / T - 0.5, i = clamp(Math.floor(u), 0, COLS - 1), a = sc.floor[i], b = sc.floor[Math.min(COLS - 1, i + 1)], q = clamp(u - i, 0, 1);
  return (a + (b - a) * q * q * (3 - 2 * q)) * T;
}
export const depthAt = (w: any, x: number, z = [0.05, 0.95], S?: any) => { const a = R.roof(w, x, S) + 30, b = Math.min(w.H, floorY(w, x, S)) - 40; return a + (z[0] + w.rnd() * (z[1] - z[0])) * Math.max(30, b - a); };   // a free height over x, inside the depths a kind keeps
export const floorY = (w: any, x: number, S?: any): number => R.floor(w, x, S); // the top of the bed under x; the trench goes below the screen
export const onScreen = (w: any, c: any) => (c.S.space === 'glass' ? c.x : c.x - w.cam); // where a creature is on the screen, left to right
export const bub = (w: any, x: number, y: number): any => R.mote({ x, y, vy: 24 + w.rnd() * 26, ph: w.rnd() * TAU, big: w.rnd() < 0.3 });
const WET = { space: 'water' };
export function splash(w: any, x: number) { for (let i = 0; i < 6; i++) w.bubbles.push(bub(w, x + (w.rnd() - 0.5) * 30, R.roof(w, x, WET) + 14 + w.rnd() * 16)); }
export function spawn(w: any, sp: string, x: number, y: number, seed: number, pal?: any) { // the same species and seed always give the same creature
  const S = SPECIES[sp], r = rng(seed);
  const c: any = {
    id: ++w.n, sp, S, seed, x, y, vx: 0, vy: 0, dir: r() < 0.5 ? -1 : 1, z: w.calm ? 0 : S.home, dz: 0,
    hunger: 0.2 + r() * 0.3, fed: 0, mode: 'roam', t: 0, ph: r() * 10, tx: x, ty: y, wait: 0, dive: 0, chase: 0, cool: 0, hide: 0, rest: 0, gape: 0, air: false,
    dead: false, bubble: '', bt: 0, col: null, perch: null, lane: 0.15 + r() * 0.7, segs: null, g: null, slot: 0, tag: '', home: x, art: S.art || sp, cols: S.cols || null,
    pal: pal || (S.pals ? S.pals[Math.floor(r() * S.pals.length)] : PAL[S.art || sp] || null),
  };
  if (S.body === 'bell' && !c.cols) c.cols = JELLY[Math.floor(r() * JELLY.length)];
  if (S.body === 'chain') c.segs = Array.from({ length: S.len || 14 }, (_, i) => ({ x: x - i * 6 * c.dir, y }));
  if (S.space === 'glass') initLegs(c);
  if (S.brain === 'boat') { c.art = r() < 0.5 ? 'boat' : 'sail'; c.pal = Object.assign({}, PAL[c.art]); }
  if (S.brain === 'fisher') { // its seed picks the gear
    const gear = ['line', 'net', 'pots'][seed % 3];
    Object.assign(c, { gear, art: gear === 'line' ? 'sail' : 'boat', out: 0, up: false, soak: 0, hold: [], gx: x, gy: w.top, rest: r() * 6 });
    c.pal = Object.assign({}, PAL[c.art], gear === 'pots' ? { H: '#2E8B57' } : null);
  }
  w.list.push(c);
  return c;
}
// w.stock: the numbers the owner set in the home menu, by kind. They go before a kind's own ones: that many are kept, none is born beyond them, and a guest among them stays.
const least = (w: any, sp: string): number => w.stock?.[sp] ?? SPECIES[sp].min;
export function restock(w: any) {   // once everybody is there
  for (const [sp, n] of Object.entries(w.stock ?? {}) as [string, number][]) {
    const S = SPECIES[sp]; if (!S || S.body === 'ride') continue;
    const have = w.list.filter((c: any) => c.sp === sp); for (const c of have) c.until = undefined; for (const c of have.slice(n)) kill(w, c);
    if (lives(w, S) && !R.asleep?.(w, S)) for (let i = have.length; i < n; i++) place(w, sp, 40 + w.rnd() * (WW - 80), Math.floor(w.rnd() * 65536));
  }
}
export function kill(w: any, c: any) { c.dead = true; const i = w.list.indexOf(c); if (i >= 0) w.list.splice(i, 1); }
export function plankton(w: any) { // one of what is always there to nibble at
  if (R.crumb) return R.crumb(w);
  const x = w.rnd() * WW;
  const y = w.top + 20 + w.rnd() * Math.max(20, floorY(w, x) - w.top - 40);
  return { k: 'plankton', x, y, ph: w.rnd() * TAU, sink: false, age: 0 };
}
export function feed(w: any, x: number, y: number) { // feeding is play, never work: settled creatures come out for it
  w.hush = 0; w.busy = 0;
  if (R.feed) return R.feed(w, x, y);
  for (let i = 0; i < 5; i++) w.food.push({ k: R.food.k, x: x + (w.rnd() - 0.5) * 30, y: y + (w.rnd() - 0.5) * 16, ph: 0, sink: true, age: 0 }); }
export const waterY = (w: any, x: number, S?: any) => R.roof(w, x, S) + 40 + w.rnd() * Math.max(30, Math.min(w.H, floorY(w, x, S)) - R.roof(w, x, S) - 100); // a free height in the water over x
export const lives = (w: any, S: any): boolean => !S.abyss || !!w.scene?.trench;
export function dry(w: any, x: number) { // the nearest place that is not over the trench
  const tr = w.scene.trench;
  return tr && x > tr.a - 4 * T && x < tr.b + 4 * T ? (x < (tr.a + tr.b) / 2 ? tr.a - 5 * T : tr.b + 5 * T) : x;
}
export function place(w: any, sp: string, x: number, seed: number) { // puts one of a kind at x, at a height that suits it
  const S = SPECIES[sp], tr = w.scene?.trench;
  if (S.flock) return addFish(w, x, seed, sp);
  if (S.space === 'glass') return spawn(w, sp, clamp(x - w.cam, 30, w.W - 30), w.H - 40 - w.rnd() * 60, seed);
  if (R.place) return R.place(w, sp, x, seed);
  if (S.space === 'top') return spawn(w, sp, x, w.top, seed);
  if (S.brain === 'deep') { const c = spawn(w, sp, x, w.H - 60, seed); placeDeep(w, c); return c; }
  if (S.abyss && tr) x = tr.a - 6.5 * T + (seed % 90 - 45);   // on the bones at its edge
  if (S.space === 'floor') { const fx = dry(w, x); return spawn(w, sp, fx, floorY(w, fx) - 8, seed); }
  if (S.deep && tr) return spawn(w, sp, tr.a + 30 + w.rnd() * (tr.b - tr.a - 60), w.H - 60 + w.rnd() * 80, seed);
  if (S.weed) { const k = w.scene.pieces.filter((p) => p.k === 'kelp'); if (k.length) x = k[seed % k.length].col * T + T / 2; }
  if (S.bed) { const dx = dry(w, x); return spawn(w, sp, dx, floorY(w, dx) - 20, seed); }
  if (S.den) { const dx = dry(w, x); return spawn(w, sp, dx, floorY(w, dx) - 30, seed); }
  if (S.high) return spawn(w, sp, x, w.top + 30 + w.rnd() * 80, seed);
  return spawn(w, sp, x, depthAt(w, x, S.zone, S), seed);
}

// ---- a school: one mind for many bodies. It streams from place to place, packs into a ball when hunted,
// rings a resting cursor, and points an arrow at the window that needs you.
let KEEPS: Record<string, number[]> = { sardine: [0.05, 0.4, 0], fish: [0.35, 0.9, 700], tang: [0.5, 0.95, 300], angel: [0.55, 0.97, 240], clownfish: [0.72, 0.98, 160], idol: [0.5, 0.95, 300], parrotfish: [0.5, 0.95, 320], triggerfish: [0.5, 0.95, 320] };   // of a school's kind: the depths, and how far from home (0: anywhere)
export function school(w: any, sp: string, x: number, y: number, seed: number, n: number, art?: string) {
  const r = rng(seed), S = SPECIES[sp], pal = S.pals ? S.pals[Math.floor(r() * S.pals.length)] : null;
  const g = { id: ++w.n, sp, seed, pal, x, y, tx: x, ty: y, t: 0, form: 'stream', ang: 0, dir: 1, cx: x, cy: y, n: 0, burst: 0, duty: false, home: x, art: S.arts ? art ?? S.arts[seed % S.arts.length] : null, wide: 1 };
  if (KINDS[g.art]) g.wide = 1.6;   // the new kinds are larger fish: they keep farther apart
  if (g.art && g.art !== 'fish') g.pal = PAL[g.art];
  w.groups.push(g);
  for (let i = 0; i < n; i++) join(w, g, x + (r() - 0.5) * 80, y + (r() - 0.5) * 40, Math.floor(r() * 65536));
  return g;
}
export function join(w: any, g: any, x: number, y: number, seed: number) { const c = spawn(w, g.sp, x, y, seed, g.pal); c.g = g; return c; }
const close = (S: any): boolean => S.flock && !S.loose && !S.far;   // a school that plays with the owner: it rings the cursor and points at Needs You
export function addFish(w: any, x: number, seed: number, sp = Object.keys(SPECIES).find((k) => close(SPECIES[k]))!) { // a lone fish joins the smallest school of its own kind
  let g = null, n = Infinity;
  for (const q of w.groups) if (q.sp === sp) { const k = w.list.filter((c) => c.g === q).length; if (k < n) { n = k; g = q; } }
  if (!g) { school(w, sp, clamp(x, 60, WW - 60), R.roof(w, x, SPECIES[sp]) + 120, seed, 1); return w.list[w.list.length - 1]; }
  if (R.join) x = R.join(w, SPECIES[sp], g, x);
  return join(w, g, x, clamp(g.y, R.roof(w, x, SPECIES[sp]) + 20, R.low(w, x, SPECIES[sp]) - 60), seed);
}
export function slot(form: string, i: number, n: number, ang: number) { // where the i-th of n swims, from the middle of the school
  if (form === 'ring') { const a = i / n * TAU + ang; return [Math.cos(a) * 58, Math.sin(a) * 58]; }
  if (form === 'arrow') { // a shaft, then a head, along ang
    const k = Math.max(1, Math.round(n * 0.5));
    let x = 44, y = 0;
    if (i < k) x = -64 + 84 * (k > 1 ? i / (k - 1) : 1);
    else if (i > k) { const j = i - k, s = Math.ceil(j / 2); x = 44 - s * 13; y = (j % 2 ? 1 : -1) * s * 11; }
    return [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)];
  }
  const a = i * 2.39996 + (form === 'ball' ? ang : 0), q = Math.sqrt((i + 0.5) / n); // seeds in a sunflower
  return form === 'ball' ? [Math.cos(a) * q * 34, Math.sin(a) * q * 34] : [Math.cos(a) * q * 86, Math.sin(a) * q * 30];
}
export function stepGroup(w: any, g: any, dt: number) {
  const ms = w.list.filter((c) => c.g === g), p = w.ptr, px = p.x + w.cam;
  g.n = ms.length;
  if (!ms.length) return;
  let cx = 0, cy = 0;
  ms.forEach((m, i) => { m.slot = i; cx += m.x; cy += m.y; });
  cx /= ms.length; cy /= ms.length; g.cx = cx; g.cy = cy; g.t -= dt; g.burst = Math.max(0, g.burst - dt / 1.6); g.ang += dt * (g.form === 'ball' ? 2.4 : 0.7);
  const S = SPECIES[g.sp], up = R.roof(w, cx, S), low = R.low(w, cx, S);
  let threat = null, td = 240;
  for (const o of those(w, 'foes', g.sp)) if (o.S.eats.includes(g.sp)) { const d = Math.hypot(o.x - cx, o.y - cy); if (d < (o.mode === 'hunt' ? td : Math.min(td, 85))) { td = d; threat = o; } }
  for (const s of w.scare) { const d = Math.hypot(s.x - cx, s.y - cy); if (d < s.r && d < td) { td = d; threat = s; } }
  const plain = S.loose || S.far;   // these never ring the cursor, and what is far never sees it
  const see = sees(w) && !S.far, look = mayFollow(w) && !plain, pd = Math.hypot(px - cx, p.y - cy), gd = w.calm ? null : w.guard;
  if (see && p.v > 600 && pd < 150) threat = { x: px, y: p.y };
  if (threat) { // pack tight and get away
    const l = Math.hypot(cx - threat.x, cy - threat.y) || 1;
    g.form = 'ball'; g.t = 1.5; g.x = clamp(cx + (cx - threat.x) / l * 90, 40, WW - 40); g.y = clamp(cy + (cy - threat.y) / l * 50, up + 40, low - 40); if (R.reach) g.x = R.reach(w, S, cx, g.x, g);
  } else if (g.form === 'ball' && g.t > 0) { /* it stays packed for a moment */ }
  else if (gd && g.duty) { // point at the window that needs you, from whichever side has room
    const left = gd.x > 190;
    g.form = 'arrow'; g.ang = left ? 0 : Math.PI; g.x = (left ? gd.x - 110 : gd.x + gd.w + 110) + w.cam; g.y = clamp(gd.y + gd.h / 2, up + 40, low - 60);
  } else if (look && p.idle > 1.2 && p.idle < 14 && pd < 380 && p.y > up + 30) { g.form = 'ring'; g.x = px; g.y = p.y; } // only over open water, never over a window you read or while you work
  else {
    if (g.form !== 'stream') { g.form = 'stream'; g.t = 0; g.x = cx; g.y = cy; }
    const aw = null as { x: number; y: number } | null;
    if (aw) { g.tx = clamp(cx + aw.x * 300, 80, WW - 80); g.ty = clamp(cy + aw.y * 200, up + 50, Math.max(up + 60, low - 80)); g.t = ROOM_FOR; } // a window was used: the school moves off
    const keep = KEEPS[g.art] || [...(S.zone || [0.1, 0.9]), 0];
    if (ms[0].until < w.t) { g.tx = wayOut(w, cx); g.ty = cy; g.t = 9; }   // a school of guests whose time is over
    else if (g.t <= 0 || Math.abs(g.tx - g.x) < 30) { // the next place to visit: the open-water kinds often come back to your desk, the reef kinds stay on their reef
      g.tx = clamp(keep[2] ? g.home + (w.rnd() - 0.5) * 2 * keep[2] : w.rnd() < 0.45 ? w.cam + w.W * w.rnd() : g.x + (w.rnd() - 0.5) * 1800, 80, WW - 80); if (R.reach) g.tx = R.reach(w, S, g.x, g.tx, g);
      g.ty = depthAt(w, g.tx, keep, S); g.t = 30;
    }
    const dx = g.tx - g.x, dy = g.ty - g.y, l = Math.hypot(dx, dy) || 1, v = S.v * 0.8;
    g.dir = dx > 0 ? 1 : -1;
    if (Math.hypot(g.x - cx, g.y - cy) < 150) { g.x += dx / l * v * dt; g.y += clamp(dy / l, -0.3, 0.3) * v * dt; } // it waits for its fish; it climbs at a slant, never straight up
  }
}
export const nearestGroup = (w: any, x: number, y: number) => { let best = null, bd = Infinity; for (const g of w.groups) if (close(SPECIES[g.sp])) { const d = Math.hypot(g.cx - x, g.cy - y); if (g.n > 2 && d < bd) { bd = d; best = g; } } return best; };

// Whom a kind has to fear, and whom it eats: those of them that live now, in the order of w.list. Read again whenever somebody comes or goes.
const FEARS = (sp: string) => (o: any) => o.S.eats.includes(sp) || o.S.scares?.includes(sp), EATS = (sp: string) => (o: any) => SPECIES[sp].eats.includes(o.sp);
function those(w: any, what: 'foes' | 'meals', sp: string): any[] {
  if (w.knew?.list !== w.list || w.knew.n !== w.n || w.knew.many !== w.list.length || w.knew.of !== SPECIES) w.knew = { list: w.list, n: w.n, many: w.list.length, of: SPECIES, foes: new Map(), meals: new Map() };
  let l = w.knew[what].get(sp); if (!l) w.knew[what].set(sp, l = w.list.filter((what === 'foes' ? FEARS : EATS)(sp))); return l;
}

// ---- the common brain
export function findFood(w: any, c: any) { // the nearest thing it eats: a creature first, then loose food. A walker only reaches what lies on the bed.
  const S = c.S;
  let best = null, bd = S.sense;
  for (const o of S.eats.length ? those(w, 'meals', c.sp) : []) if (!o.air && Math.abs(o.x - c.x) < bd) { const d = Math.hypot(o.x - c.x, o.y - c.y); if (d < bd && !R.apart?.(w, c, o)) { bd = d; best = o; } }   // how near first: that costs the least to ask
  if (best) return best;
  for (const f of w.food) if (Math.abs(f.x - c.x) < bd && S.eats.includes(f.k)) { const d = Math.hypot(f.x - c.x, f.y - c.y); if (d < bd && (R.apart ? !R.apart(w, c, f) : S.space !== 'floor' || f.y > floorY(w, f.x) - 16)) { bd = d; best = f; } }
  return best;
}
// What one sees of a bite: scales in the prey's colours that drift down, and after a shark's also a puff of bubbles, and the school bursts apart and closes again.
// Five to eight bites a minute happen on a screen, so all but a shark's, and all while the owner works, are three scales.
// It is drawing only, with dice of its own: nobody swims another way for it.
export function bitten(w: any, c: any, prey: any) {
  const x = prey.x - w.cam;
  if (x < 0 || x > w.W) return;
  const hush = w.work > WORK_AT || w.calm || !c.S?.messy, cols = [prey.pal?.b, prey.pal?.l, prey.cols?.[0], prey.S.dot].filter(Boolean);
  for (let i = 0; i < (hush ? 3 : 9); i++) { const a = w.dice() * TAU, v = 20 + w.dice() * 50; w.bubbles.push({ x: prey.x, y: prey.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ph: a, big: false, col: cols[i % Math.min(2, cols.length)], until: w.t + 1.6 + w.dice() * 1.6 }); }
  if (hush) return;
  for (let i = 0; i < 6; i++) w.bubbles.push(bub({ rnd: w.dice }, prey.x + (w.dice() - 0.5) * 20, prey.y + (w.dice() - 0.5) * 14));
  if (prey.g) prey.g.burst = 1;
}
export function eat(w: any, c: any, prey: any) {
  if (prey.S) { // a creature: scraps sink to the bed for the crabs
    kill(w, prey); bitten(w, c, prey);
    for (let i = 0; i < 2; i++) w.food.push({ k: 'scrap', x: prey.x + (w.rnd() - 0.5) * 16, y: prey.y, ph: 0, sink: true, age: 0 });
    if (w.work <= WORK_AT) { c.bubble = '♥'; c.bt = 1.2; }
  } else { const i = w.food.indexOf(prey); if (i >= 0) w.food.splice(i, 1); }
  c.hunger = Math.max(0, c.hunger - c.S.bite); c.chase = 0; c.fed++;
  if (c.S.breed && c.fed >= c.S.breed) {
    c.fed = 0;
    if (w.list.filter((o) => o.sp === c.sp).length < (w.stock?.[c.sp] ?? c.S.cap)) { const kid = spawn(w, c.sp, c.x, c.y, (c.seed * 31 + w.n) & 0xFFFF, c.pal); kid.g = c.g; R.born?.(kid, c); }
  }
}
const wayOut = (w: any, x: number): number => clamp(w.cam > 400 && (x < w.cam + w.W / 2 || w.cam + w.W > WW - 400) ? w.cam - 300 : w.cam + w.W + 300, 40, WW - 40);   // off the screen, where there is sea on that side
export function retarget(w: any, c: any) { // the next point to go to
  const rnd = w.rnd, S = c.S, tr = w.scene?.trench, top = R.roof(w, c.x, S);
  c.perch = null; c.col = null; c.t = 14;
  if (R.aim?.(w, c)) return;
  if (S.space === 'floor') { c.tx = clamp(S.range ? c.home + (rnd() - 0.5) * 2 * S.range : c.x + (rnd() - 0.5) * 500, 40, WW - 40); c.wait = 1 + rnd() * 3; return; }
  if (S.perch && w.rects.length && rnd() < 0.3) { c.perch = { id: w.rects[Math.floor(rnd() * w.rects.length)].id, side: rnd() < 0.5 ? 0 : 1 }; c.wait = 5 + rnd() * 6; c.t = 20; return; } // sits on a corner of a window
  if (S.lurks && w.rects.length && rnd() < 0.6) { // keeps close to the windows
    const r = w.rects[Math.floor(rnd() * w.rects.length)];
    c.tx = clamp(r.x + w.cam + rnd() * r.w, 40, WW - 40); c.ty = clamp(r.y + r.h + 14, top + 20, w.H - 20); c.wait = 1 + rnd() * 3; return;
  }
  if (S.deep && tr) { c.tx = tr.a + 30 + rnd() * (tr.b - tr.a - 60); c.ty = S.rises && rnd() < 0.45 ? w.H - 260 - rnd() * 180 : w.H - (S.rises ? 40 : 130) + rnd() * 130; c.wait = 2 + rnd() * 6; c.t = 26; return; } // stays down in the trench; what rises comes up out of it
  if (S.bed) { c.tx = clamp(c.x + (rnd() - 0.5) * 520, 40, WW - 40); if (tr) c.tx = dry(w, c.tx); c.ty = floorY(w, c.tx, S) - 18; c.wait = 4 + rnd() * 8; c.t = 24; return; } // over the bed, from hole to hole
  if (S.den) { c.tx = clamp(c.home + (rnd() - 0.5) * 2 * (S.range || 110), 40, WW - 40); c.ty = floorY(w, c.tx, S) - 22 - rnd() * 26; c.wait = 5 + rnd() * 9; c.t = 30; return; } // never far from its hole
  if (c.until < w.t) { c.tx = wayOut(w, c.x); c.ty = depthAt(w, c.tx, S.zone, S); c.wait = 0; c.t = 30; return; }   // a guest whose time is over swims off the screen
  if (S.ram) c.tx = c.x + c.dir * (500 + rnd() * 900) * (c.x + c.dir * 500 < 40 || c.x + c.dir * 500 > WW - 40 || Math.abs(c.x - w.cam - w.W / 2) > w.W && (c.x < w.cam) !== (c.dir > 0) ? -1 : 1); // a long patrol, one way, then back past your desk
  else c.tx = S.range ? c.home + (rnd() - 0.5) * 2 * S.range : S.mind >= 3 && rnd() < 0.6 ? w.cam + rnd() * w.W : c.x + (rnd() - 0.5) * 1400; // the clever ones keep coming back to your desk
  c.tx = clamp(c.tx, 40, WW - 40); if (R.reach) c.tx = R.reach(w, S, c.x, c.tx, c);
  c.ty = S.high ? top + 24 + rnd() * 90 : depthAt(w, c.tx, S.zone, S);
  c.wait = S.ram ? 0 : S.hang ? 5 + rnd() * 8 : S.v < 30 ? 2 + rnd() * 3 : rnd() * 1.5;
}
export function roam(w: any, c: any, dt: number) { // what it does when nothing chases it and it is not hungry
  if (c.g) { // its place in the school
    const g = c.g, o = slot(g.form, c.slot, Math.max(1, g.n), g.ang).map((v) => (g.form === 'arrow' ? v : v * g.wide)), tx = g.x + o[0] + Math.sin(c.ph * 1.3) * 6, ty = g.y + o[1] + Math.cos(c.ph * 1.7) * 4, d = Math.hypot(tx - c.x, ty - c.y);
    if (c.S.loose && g.form === 'stream') { // company, not a formation: wide apart, each on its own small errand
      const lx = g.x + o[0] * 2.1 + Math.sin(c.ph * 0.23 + c.seed) * 70 - c.x, ly = g.y + o[1] * 2.4 + Math.cos(c.ph * 0.31 + c.seed * 1.7) * 34 - c.y;
      return { gx: lx, gy: ly, k: clamp(Math.hypot(lx, ly) / 70, 0.1, 1.2), mode: 'roam' };
    }
    return { gx: tx - c.x, gy: ty - c.y, k: clamp(d / 40, 0.12, 2.4), mode: g.form === 'stream' ? 'roam' : g.form };
  }
  const S = c.S, top = R.roof(w, c.x, S);
  if (S.breath && !c.perch) { // up for air
    c.lung = (c.lung ?? c.seed % S.breath) + dt;
    if (c.lung > S.breath) { if (c.y < top + 24) { c.lung = 0; splash(w, c.x + c.dir * S.r * 0.8); retarget(w, c); } else return { gx: c.dir * 60, gy: Math.max(-45, top + 8 - c.y), k: 1, mode: 'breathe' }; }
  }
  if (S.pod) { // the others keep beside the first of their kind
    const pod = w.list.filter((o) => o.sp === c.sp), i = pod.indexOf(c);
    if (i > 0) { const a = pod[0], tx = a.x - a.dir * 58 * i, ty = a.y + (i % 2 ? 24 : -12), d = Math.hypot(tx - c.x, ty - c.y); if (d < 900) return { gx: tx - c.x, gy: ty - c.y, k: clamp(d / 60, 0.25, 1.7), mode: 'roam' }; }
  }
  let seat = null;
  if (c.perch) {
    seat = w.rects.find((q) => q.id === c.perch.id) || null;
    if (!seat) retarget(w, c);
    else { c.tx = clamp((c.perch.side ? seat.x + seat.w : seat.x) + w.cam, 20, WW - 20); c.ty = clamp(seat.y, top + 14, w.H - 20); }
  }
  const ty = c.S.space === 'floor' ? c.y : c.ty, d = Math.hypot(c.tx - c.x, ty - c.y);
  if (d < 12 || (c.held && Math.abs(c.tx - c.x) < 14) || (!c.perch && !S.den && !S.deep && !S.bed && S.space !== 'floor' && Math.abs(c.tx - c.x) < 16)) { // a swimmer has arrived when it is over the place: the depth was only a wish
    if (S.ram) { retarget(w, c); return { gx: c.tx - c.x, gy: 0, k: 1, mode: 'roam' }; }
    c.wait -= dt;
    if (c.perch && seat) c.col = seat.col; // it takes the colour of the window
    const mode = c.perch ? 'perch' : 'rest';
    if (c.wait <= 0) retarget(w, c);
    return { gx: 0, gy: 0, k: 0, mode };
  }
  if (c.t <= 0) retarget(w, c);
  const gx = c.tx - c.x, gy = ty - c.y, slant = c.perch || S.den || S.deep ? 9 : S.space !== 'floor' ? 0.38 : 9;   // it climbs and sinks at a slant
  return { gx, gy: clamp(gy, -Math.abs(gx) * slant - 2, Math.abs(gx) * slant + 2), k: Math.min(1, d / 40 + 0.25) * (S.hang ? 1.5 : 1), mode: 'roam' };
}
export function leap(w: any, c: any) {
  if (c.S.glides) { c.air = true; c.vy = -(120 + w.rnd() * 40); c.vx = c.dir * (230 + w.rnd() * 60); c.rest = 8 + w.rnd() * 10; splash(w, c.x); return; }   // wings spread, low over the water
  c.air = true; c.vy = -(300 + w.rnd() * 60); c.vx = c.dir * (110 + w.rnd() * 60); c.rest = 5 + w.rnd() * 6; splash(w, c.x);
}
// How a kind swims, as a beat on its speed: a few strokes and a coast; one long stroke and a glide; a jet and a drift.
export const GAIT = {
  burst: (c) => 0.6 + 1 * Math.max(0, Math.sin(c.ph * 2.3 + c.seed)) ** 2,
  stroke: (c) => 0.6 + 0.7 * Math.max(0, Math.sin(c.ph * 1.5)),
  jet: (c) => 0.12 + 2.2 * Math.max(0, Math.sin(c.ph * 1.6 + c.seed)) ** 5,
};
// One creature, one tick. In order: run from danger, hide, eat, play, look at the cursor, roam.
export function stepCritter(w: any, c: any, dt: number) {
  const S = c.S, p = w.ptr, px = p.x + w.cam;
  if (w.duel && inDuel(w, c)) return;   // meet.ts moves both
  if (S.brain) { (R.brains?.[S.brain] ?? BRAIN[S.brain])(w, c, dt); return; }
  c.hunger = Math.min(1, c.hunger + S.hungry * dt);
  c.ph += dt; c.t -= dt; c.cool -= dt; c.dive -= dt; c.bt -= dt; c.hide -= dt; c.rest -= dt; c.gape -= dt;
  if (c.bt <= 0) c.bubble = '';
  if (c.air) { // a leap: up through the surface and back
    c.vy += (S.glides ? 150 : 620) * dt; c.x += c.vx * dt; c.y += c.vy * dt;
    if (c.vy > 0 && c.y > R.roof(w, c.x, S) + 14) { c.air = false; c.vy *= 0.3; splash(w, c.x); }
    c.mode = 'leap'; c.z = w.calm ? 0 : S.home;
    return;
  }
  let gx = 0, gy = 0, speed = S.v * (w.surge > 0 ? 1.6 : 1), mode = 'roam', fx = 0, fy = 0, fd = Infinity;
  const fear = (x: number, y: number, r: number) => { if (Math.abs(c.x - x) >= r) return; const d = Math.hypot(c.x - x, c.y - y); if (d < r && d < fd) { fd = d; fx = x; fy = y; } };
  for (const o of those(w, 'foes', c.sp)) if (o.gone) continue; else if (o.S.eats.includes(c.sp)) fear(o.x, o.y, S.sense * (o.mode === 'hunt' ? 0.7 : 0.35)); else fear(o.x, o.y, o.sp === 'orca' ? 330 : 110);
  for (const s of w.scare) if (!s.hand) fear(s.x, s.y, s.r);
  const pd = Math.hypot(px - c.x, p.y - c.y), see = sees(w) && !S.far;
  if (see && S.mind <= 2 && p.v > 120) fear(px, p.y, 90); // the simple ones run from a moving cursor
  else if (see && S.mind < 5 && p.v > 700) fear(px, p.y, 150);
  const look = mayFollow(w), quiet = !c.g && settled(w, c), aw = null as { x: number; y: number } | null;
  if (S.hides && w.rects.length && c.hide <= 0 && ((see && p.v > 700 && pd < 200) || quiet)) { // the clever one hides behind the nearest window: from a fast cursor, or when the owner has worked a long while
    let best = w.rects[0], bd = Infinity;
    for (const r of w.rects) { const d = Math.hypot(r.x + w.cam + r.w / 2 - c.x, r.y + r.h / 2 - c.y); if (d < bd) { bd = d; best = r; } }
    c.hide = 4; c.tx = clamp(best.x + w.cam + best.w / 2, 20, WW - 20); c.ty = clamp(best.y + best.h / 2, R.roof(w, c.x, S) + 20, w.H - 20); c.perch = null; c.col = null; c.wait = 0; c.t = 8;
  }
  const meet = R.meet(w, c, dt, fd) ?? null, met = meet && (meet.first || fd === Infinity) ? meet : null;   // what is between it and another kind
  const busy = c.g && c.g.form !== 'stream';
  const prey = !met && fd === Infinity && c.hide <= 0 && !busy && c.hunger > 0.3 && c.cool <= 0 ? findFood(w, c) : null;
  if (met) { gx = met.gx; gy = met.gy; speed *= met.k; mode = met.mode; c.perch = null; c.col = null; }
  else if (fd < Infinity) { gx = c.x - fx; gy = c.y - fy; if (R.bolt) [gx, gy] = R.bolt(w, c, gx, gy); speed *= 1.9; mode = 'flee'; c.perch = null; c.col = null; }
  else if (c.hide > 0) { gx = c.tx - c.x; gy = c.ty - c.y; if (Math.hypot(gx, gy) < 10) { gx = 0; gy = 0; } speed *= 1.8; mode = 'hide'; }
  else if (prey) {
    const d = Math.hypot(prey.x - c.x, prey.y - c.y);
    gx = prey.x - c.x; gy = prey.y - c.y; mode = prey.S ? 'hunt' : 'graze'; c.perch = null; c.col = null;
    if (prey.S) { speed *= S.hang ? 3 : 1.7; c.chase += dt; if (c.chase > (S.hang ? 2.2 : 9)) { c.chase = 0; c.cool = S.hang ? 11 : 6; } }   // the one that waits strikes once, fast, and gives up soon
    if (S.home > 0 && d < (prey.S ? 150 : 50)) { c.dive = 0.8; c.dz = prey.S ? prey.z : 0; } // it dives to the layer of its meal
    if (!prey.S && S.space !== 'floor') gy = clamp(gy, -Math.abs(gx) * 0.8 - 6, Math.abs(gx) * 0.8 + 6);   // it grazes along, never straight up
    if (prey.S && d < S.r + 45) c.gape = 0.2;   // the mouth opens just before the bite, and snaps shut after it
    if (d < S.r * 0.6 + 6) eat(w, c, prey); else R.stuck?.(w, c);
  } else if (aw) { gx = aw.x; gy = aw.y; speed *= 0.8; mode = 'roam'; c.perch = null; c.col = null; // a window was used: it swims off, calmly
  } else if (look && S.plays && pd < 420) { // the playful one keeps up with a cursor over open water at any speed, and jumps when it goes over the surface
    const keep = 60, d = pd || 1;
    const top = R.roof(w, c.x, S);
    if (S.leaps && p.y < top + 20 && Math.abs(px - c.x) < 140 && c.y < top + 70 && c.rest <= 0) { leap(w, c); return; }
    gx = (px - c.x) * (d - keep) / d; gy = (Math.max(p.y, top + 24) - c.y) * (d - keep) / d; speed *= clamp(Math.abs(d - keep) / 50, 0.2, 1.6); mode = 'play'; c.perch = null;
  } else if (look && S.mind >= 3 && p.v < 400 && p.idle < 5 && pd < S.sense) { // curious: comes close, keeps a distance
    const keep = 70, d = pd || 1;
    gx = (px - c.x) * (d - keep) / d; gy = (p.y - c.y) * (d - keep) / d; speed *= clamp(Math.abs(d - keep) / 60, 0, 1); mode = 'curious'; c.perch = null; c.col = null;
  } else {
    const r = roam(w, c, dt);
    gx = r.gx; gy = r.gy; speed *= r.k * (S.gait && r.mode !== 'ball' ? GAIT[S.gait](c) : 1) * (quiet && !S.hides ? 0.4 : 1); mode = r.mode;   // those who cannot hide rest, slowly
    if (S.leaps && c.rest <= 0 && c.y < R.roof(w, c.x, S) + 46 && Math.abs(c.vx) > 20 && w.rnd() < dt * 0.6) { leap(w, c); return; }
  }
  const walker = S.space === 'floor';
  if (walker) { gy = 0; if (mode === 'flee' && Math.abs(gx) < 1) gx = c.dir; }
  const gl = Math.hypot(gx, gy), k = Math.min(1, dt * S.turn * (met?.turn ?? (mode === 'flee' ? 2.5 : 1)));
  c.vx += ((gl > 0.001 ? gx / gl * speed : 0) - c.vx) * k;
  c.vy += ((gl > 0.001 ? gy / gl * speed : 0) - c.vy) * k;
  if (R.go) R.go(w, c, dt, mode);
  else if (walker) {
    const nx = c.x + c.vx * dt, ahead = w.scene.floor[clamp(Math.floor((nx + Math.sign(c.vx) * 16) / T), 0, COLS - 1)];
    if (ahead < 1) { c.tx = clamp(c.x - Math.sign(c.vx || 1) * 160, 40, WW - 40); c.vx = -c.vx; } // it turns back at the edge of the trench
    else c.x = clamp(nx, 30, WW - 30);
    c.vy = 0; c.y += (standing(w, c) - c.y) * Math.min(1, dt * 8);
  } else {
    swim(w, c, dt, w.top + 10);
    if (S.deep && w.scene.trench) { const h = S.body === 'squid' ? 82 : 26, [l, q] = wallsAt(w, c.y); c.x = clamp(c.x, l + h, q - h); }   // the walls hold them in
  }
  if (Math.abs(c.vx) > 3) c.dir = c.vx > 0 ? 1 : -1; else if (c.g && c.g.form === 'stream' && !S.loose) c.dir = c.g.dir;   // before the lean: a turn beside a slope puts the nose on the other side
  const pitch = c.pitch || 0;
  c.pitch = (c.pitch || 0) + (clamp(c.vy / (Math.abs(c.vx) + 12), -0.35, 0.35) - (c.pitch || 0)) * Math.min(1, dt * 3);   // the nose follows the path
  if (!walker && !R.go) level(w, c, pitch);
  c.mode = mode;
  const up = c.g && c.g.form === 'arrow'; // a school that points at something comes to the front
  c.z = w.calm || mode === 'hide' ? 0 : up ? 2 : c.dive > 0 ? Math.min(S.home, c.dz) : S.home;
  if (c.segs) { // the body follows the head, which sways across its path
    const sp = Math.hypot(c.vx, c.vy) || 1, sway = Math.sin(c.ph * 7) * Math.min(4, sp / 8);
    c.segs[0].x = c.x - c.vy / sp * sway; c.segs[0].y = c.y + c.vx / sp * sway;
    for (let i = 1; i < c.segs.length; i++) {
      const a = c.segs[i - 1], b = c.segs[i], l = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      b.x = a.x - (a.x - b.x) / l * 6; b.y = a.y - (a.y - b.y) / l * 6; if (b.y > w.H - 250) b.y = Math.min(b.y, floorY(w, b.x, S) - 9);   // it lies on the bed, not in it
    }
  }
}

// ---- brains of their own
export function stepBoat(w: any, c: any, dt: number) { // keeps near its mooring; an island stays at it
  c.ph += dt;
  if (c.fixed) { c.vx = 0; c.x = c.home; c.y = w.top; c.mode = 'sail'; c.z = 0; return; }
  if (Math.abs(c.x - c.home) > 260) c.dir = c.x < c.home ? 1 : -1; else if (w.rnd() < dt * 0.02) c.dir = -c.dir;
  c.vx += (c.dir * c.S.v - c.vx) * Math.min(1, dt); c.x += c.vx * dt; c.y = w.top; c.mode = 'sail'; c.z = 0;
}
// Fishing boats: nobody's machine. Each fishes as the real one does. A handline takes one fish at a time; a trawl is towed through the schools at mid depth;
// pots lie on the bed for the crabs and are hauled after a soak. What they take leaves the sea, and newcomers swim in (stepWorld's tide).
export const GEAR = {
  line: { dx: 34, roam: 110, depth: 0.5, reach: 16, hold: 1, speed: 4, soak: 70, takes: (o) => ['fish', 'mullet', 'grouper'].includes(o.sp) },
  net:  { dx: -132, roam: 160, depth: 0.4, reach: 26, hold: 9, speed: 15, soak: 60, takes: (o) => o.S.flock && !o.S.far },
  pots: { dx: -36, roam: 90, depth: 1, reach: 18, hold: 2, speed: 5, soak: 50, takes: (o) => o.sp === 'crab' },
};
export function stepFisher(w: any, c: any, dt: number) {
  const K = GEAR[c.gear];
  c.ph += dt; c.y = w.top; c.z = 0; c.mode = 'sail'; c.rest -= dt; c.cool -= dt;
  if (Math.abs(c.x - c.home) > K.roam) c.dir = c.x < c.home ? 1 : -1;
  const lies = c.gear === 'pots' && c.out > 0;   // it waits over its pots
  c.vx += ((lies ? 0 : c.dir * K.speed) - c.vx) * Math.min(1, dt); c.x += c.vx * dt;
  if (c.up) { c.out = Math.max(0, c.out - dt * 0.2); if (!c.out) { c.up = false; c.hold = []; c.soak = 0; c.rest = 4 + w.rnd() * 8; } }
  else if (c.rest <= 0) { c.out = Math.min(1, c.out + dt * 0.2); c.soak += dt; if (c.soak > K.soak || c.hold.length >= K.hold) c.up = true; }
  c.gx += (c.x + c.dir * K.dx - c.gx) * Math.min(1, dt * 1.2);
  c.gy = w.top + (Math.min(w.H, floorY(w, c.gx)) - 9 - w.top) * K.depth * c.out;
  if (c.up || c.out < 0.4 || c.cool > 0) return;
  const got = w.list.find((o) => K.takes(o) && !o.dead && !o.air && Math.hypot(o.x - c.gx, o.y - c.gy) < K.reach);
  if (got) { kill(w, got); c.hold.push({ art: got.g?.art || got.art, pal: got.pal }); c.cool = 0.6; }
}
export function drawGear(c2: Ctx, w: any) { // the lines and nets under the boats, over the water
  for (const c of w.list) {
    if (c.sp !== 'fisher' || c.x < w.cam - 340 || c.x > w.cam + w.W + 340 || c.out <= 0) continue;
    const x = snap(c.gx), y = snap(c.gy), top = w.top + wave(w, c.x), d = c.dir;
    c2.globalAlpha = 0.6; c2.fillStyle = '#DCE8F2';
    if (c.gear === 'line') {
      ln(c2, c.x + d * 36, top - 33, x, y); c2.globalAlpha = 1;
      c2.fillRect(x, y, G, 2 * G); c2.fillRect(x - G, y + G, G, G);
      const f = c.hold[0]; if (f) { c2.save(); c2.translate(x, y + 5 * G); c2.rotate(-Math.PI / 2); spr(c2, SPR[f.art][Math.floor(c.ph * 6) % 2], f.pal, 0, 0, 1, f.art === 'grouper' ? G : 2); c2.restore(); }
    } else if (c.gear === 'net') { // two warps to the mouth, then a bag that narrows to the cod end and swells with the catch
      ln(c2, c.x - d * 32, top - 6, x + d * 30, y - 24); ln(c2, c.x - d * 32, top - 6, x + d * 30, y + 24);
      const n = 22, fat = Math.min(9, c.hold.length);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), hh = Math.round((24 * (1 - u) + (6 + fat) * u) / G), px = x + d * (30 - i * G);
        for (let j = -hh; j <= hh; j++) if (Math.abs(j) === hh || (i + j) % 3 === 0) c2.fillRect(snap(px), y + j * G, G, G);
      }
      c2.globalAlpha = 1;
      c.hold.forEach((f, i) => spr(c2, SPR[f.art][0], f.pal, x - d * (26 - (i % 3) * 14), y + ((i / 3 | 0) - 1) * 9, d, 2));
    } else {
      ln(c2, c.x - d * 27, top - 6, x, y - 5 * G); c2.globalAlpha = 1;
      c2.fillStyle = '#8A5A2B'; c2.fillRect(x - 5 * G, y - 5 * G, 11 * G, G); c2.fillRect(x - 5 * G, y + G, 11 * G, G);
      for (let i = -5; i <= 5; i += 2) c2.fillRect(x + i * G, y - 5 * G, G, 7 * G);
      c.hold.forEach((f, i) => spr(c2, SPR[f.art][0], f.pal, x - 6 + i * 12, y - 2 * G, 1, 2));
    }
    c2.globalAlpha = 1;
  }
}
function drawFisher(c2: Ctx, c: any, y: number) { // the one who fishes: an oilskin, a hat, and a rod when it is a handline
  const d = c.dir, sail = c.art === 'sail', px = snap(c.x + d * (sail ? 18 : 12)), dk = snap(y + (sail ? 9 : 5));
  c2.fillStyle = '#E3B341'; c2.fillRect(px - G, dk - 4 * G, 3 * G, 4 * G);
  c2.fillStyle = '#F2C9A0'; c2.fillRect(px - G, dk - 6 * G, 3 * G, 2 * G);
  c2.fillStyle = '#C9952B'; c2.fillRect(px - 2 * G, dk - 7 * G, 5 * G, G); c2.fillRect(px - G, dk - 8 * G, 3 * G, G);
  if (c.gear === 'line') { c2.fillStyle = '#5A4632'; ln(c2, px + d * G, dk - 3 * G, c.x + d * 36, dk - 27); }
}
export function stepGull(w: any, c: any, dt: number) { // glides over the boats; when a school is near the surface it folds its wings and drops on it
  c.ph += dt; c.cool -= dt; c.z = 0;
  const alt = 14 + c.seed % 100 / 100 * Math.max(10, w.top - 56);
  if (c.mode === 'dive') {
    c.x += c.vx * dt; c.y += 190 * dt;
    if (c.y > w.top + 18) { const f = w.list.find((o) => o.S.flock && !o.S.far && Math.hypot(o.x - c.x, o.y - c.y) < 60); if (f) kill(w, f); splash(w, c.x); c.mode = 'roam'; c.cool = 15 + w.rnd() * 25; }
    return;
  }
  c.mode = 'roam';
  if (Math.abs(c.x - w.cam - w.W / 2) > w.W * 0.6) c.dir = c.x < w.cam + w.W / 2 ? 1 : -1; else if (w.rnd() < dt * 0.05) c.dir = -c.dir;
  c.vx += (c.dir * c.S.v - c.vx) * Math.min(1, dt); c.x = clamp(c.x + c.vx * dt, 10, WW - 10); c.y += (alt + Math.sin(c.ph * 0.8) * 7 - c.y) * Math.min(1, dt * 1.6);
  if (c.cool <= 0 && w.list.some((o) => o.S.flock && !o.S.far && o.y < w.top + 95 && Math.abs(o.x - c.x - c.vx * 0.5) < 40)) c.mode = 'dive';
}
export const DIVE = 75;   // seconds: down into the trench and up again
export function stepCruise(w: any, c: any, dt: number) { // crosses the whole world at one depth, leaves at one end and comes back
  c.ph += dt;
  if (c.x < -220) c.dir = 1; else if (c.x > WW + 220) c.dir = -1;
  const top = R.roof(w, c.x, c.S), lane = top + 120 + c.lane * Math.max(60, R.low(w, c.x, c.S) - top - 420) + Math.sin(c.ph * 0.2) * 30, tr = w.scene?.trench;
  if (c.close > 0) c.close = Math.max(0, c.close - dt / 12); if (c.pitch) c.pitch *= Math.exp(-dt);   // after its fight the whale swims off, and back into the distance
  if (c.S.glow && tr && !w.calm && !(c.down > 0) && w.t > (c.dives ??= w.t + 60) && Math.abs(c.x - (tr.a + tr.b) / 2) < 12) { c.down = DIVE; c.dives = w.t + 400; }   // the submarine goes down into the trench now and then, and lights its walls
  if (c.down > 0 && tr) {
    c.down -= dt; const to = c.down > 24 ? w.H + 215 : Math.min(lane, w.H - 240);
    c.vx -= c.vx * Math.min(1, dt); c.x += c.vx * dt; c.vy += (clamp((to - c.y) * 0.4, -38, 38) - c.vy) * Math.min(1, dt); c.y += c.vy * dt;
  } else { c.vy = 0; c.vx += (c.dir * c.S.v * (w.t < c.rush ? 3.2 : 1) - c.vx) * Math.min(1, dt); c.x += c.vx * dt; c.y += clamp((Math.min(lane, floorY(w, c.x, c.S) - 70) - c.y) * 0.6, -70, 70) * Math.min(1, dt); }
  c.mode = 'cruise'; c.z = w.calm ? 0 : c.S.home;
  if (c.S.body === 'submarine' && w.rnd() < dt * 3) w.bubbles.push(bub(w, c.x - c.dir * 168, c.y));
}
export function stepDrift(w: any, c: any, dt: number) { // pulses up, sinks slowly, eats what it touches
  c.ph += dt; c.hunger = Math.min(1, c.hunger + c.S.hungry * dt);
  c.vy = Math.sin(c.ph * 2.2) > 0.3 ? -14 : 7; c.vx = Math.sin(c.ph * 0.31 + c.seed) * 6;
  const top = R.roof(w, c.x, c.S);
  if (c.y < top + 46) c.vy = 10;
  if (c.y > Math.min(w.H, floorY(w, c.x, c.S)) - 50) c.vy = -16;
  if (R.go) R.go(w, c, dt, 'drift'); else swim(w, c, dt, top + 10); c.x = clamp(c.x, 20, WW - 20);
  if (c.hunger > 0.3) { const f = w.food.find((q) => c.S.eats.includes(q.k) && Math.abs(q.x - c.x) < 14 && Math.abs(q.y - c.y) < 14); if (f) eat(w, c, f); }
  c.mode = 'drift'; c.z = 0;
}
export const GAP = 9, LEG = 15, STRIDE = 12;
export function initLegs(c: any) { // nine segments, a pair of feet on each
  Object.assign(c, { segs: [], feet: [], ang: 0, pause: 1, energy: 1, bold: 0, carry: null, fast: 0, a: 0, cx: 0, cy: 0, prey: null, from: null, moving: false, errand: null, knock: false, mode: 'wander' });
  for (let i = 0; i < 9; i++) c.segs.push({ x: c.x - i * GAP, y: c.y });
  for (let i = 0; i < 9; i++) {
    const s = c.segs[i], a = { i, side: -1, x: s.x, y: s.y - LEG, sw: 0, pair: null, fx: 0, fy: 0, gx: 0, gy: 0 }, b = { i, side: 1, x: s.x, y: s.y + LEG, sw: 0, pair: null, fx: 0, fy: 0, gx: 0, gy: 0 };
    a.pair = b; b.pair = a; c.feet.push(a, b);
  }
}
export const fwd = (c: any, i: number) => {
  if (i > 0) { const a = c.segs[i - 1], b = c.segs[i], l = Math.hypot(a.x - b.x, a.y - b.y); if (l > 1e-6) return { x: (a.x - b.x) / l, y: (a.y - b.y) / l }; }
  return { x: Math.cos(c.ang), y: Math.sin(c.ang) };
};
export function mood(c: any, mode: string, t = 0, shows = '') {
  Object.assign(c, { knock: false, mode, t, bubble: shows });
  if (mode === 'happy') { c.cx = c.segs[0].x; c.cy = c.segs[0].y; c.a = c.ang; }
}
export function pickSpot(w: any, c: any) { // where it walks next: along a window, down the side of one, along the bottom, or anywhere
  const ws = w.rects, r = w.rnd(), one = () => ws[Math.floor(w.rnd() * ws.length)], g = w.guard;
  let q;
  if (r < 0.35 && ws.length) { const o = one(); q = { x: o.x + w.rnd() * o.w, y: o.y + 11 }; }
  else if (r < 0.6 && ws.length) { const o = one(); q = { x: w.rnd() < 0.5 ? o.x - 10 : o.x + o.w + 10, y: o.y + w.rnd() * o.h }; }
  else if (r < 0.8) q = { x: w.rnd() * w.W, y: w.H - 14 };
  else q = { x: w.rnd() * w.W, y: w.rnd() * w.H };
  if (g && q.x > g.x - 14 && q.x < g.x + g.w + 14 && q.y > g.y - 14 && q.y < g.y + g.h + 14) q = { x: g.x - 18, y: g.y + g.h + 18 }; // never onto the window that shows a decision
  c.tx = clamp(q.x, 14, w.W - 14); c.ty = clamp(q.y, 14, w.H - 14); c.pause = 1 + w.rnd() * 2.5;
}
export const nearTo = (c: any, r = 7) => Math.hypot(c.tx - c.segs[0].x, c.ty - c.segs[0].y) <= r;
export function walk(c: any, dt: number, speed: number) {
  const h = c.segs[0], dx = c.tx - h.x, dy = c.ty - h.y, d = Math.hypot(dx, dy);
  c.moving = false;
  if (d > 3 && speed > 0) {
    let df = Math.atan2(dy, dx) - c.ang; df = Math.atan2(Math.sin(df), Math.cos(df));
    c.ang += clamp(df, -6 * dt, 6 * dt);
    const m = Math.min(speed * Math.min(1, d / 30 + 0.15) * (Math.abs(df) > 1.2 ? 0.3 : 1) * dt, d);
    h.x += Math.cos(c.ang) * m; h.y += Math.sin(c.ang) * m; c.moving = m > 0.02;
    c.energy = Math.max(0, c.energy - m / 5000);
  }
  for (let i = 1; i < c.segs.length; i++) {
    const a = c.segs[i - 1], b = c.segs[i], l = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    b.x = a.x - (a.x - b.x) / l * GAP; b.y = a.y - (a.y - b.y) / l * GAP;
  }
  for (const f of c.feet) {
    const s = c.segs[f.i], F = fwd(c, f.i), hx = s.x - F.y * f.side * LEG + F.x * 3, hy = s.y + F.x * f.side * LEG + F.y * 3;
    if (f.sw > 0) { f.sw = Math.max(0, f.sw - dt / 0.09); const u = 1 - f.sw; f.x = f.fx + (f.gx - f.fx) * u; f.y = f.fy + (f.gy - f.fy) * u; }
    else if (Math.hypot(hx - f.x, hy - f.y) > STRIDE && !(f.pair.sw > 0)) { f.fx = f.x; f.fy = f.y; f.gx = hx + F.x * 8; f.gy = hy + F.y * 8; f.sw = 1; }
    const l = Math.hypot(f.x - s.x, f.y - s.y);
    if (l > LEG * 1.8) { f.x = s.x + (f.x - s.x) / l * LEG * 1.8; f.y = s.y + (f.y - s.y) / l * LEG * 1.8; }
  }
}
// The crawler lives on the glass: its x and y are screen coordinates, and the water moves behind it.
export function stepCrawler(w: any, c: any, dt: number) {
  const h = c.segs[0], p = w.dip ? { ...w.ptr, y: w.ptr.y - w.dip } : w.ptr, d = Math.hypot(p.x - h.x, p.y - h.y), see = sees(w), look = mayFollow(w);
  let speed = c.S.v * (c.fast > 0 || w.surge > 0 ? 1.8 : 1);
  c.fast -= dt; c.t -= dt; c.ph += dt;
  if (c.mode !== 'flee' && c.mode !== 'knock') {
    if (see && p.v > 900 && d < 170) { c.from = { x: p.x, y: p.y }; mood(c, 'flee', 1.1, '!'); }
    else for (const s of w.scare) if (s.big && Math.hypot(s.x - w.cam - h.x, s.y - h.y) < s.r) { c.from = { x: s.x - w.cam, y: s.y }; mood(c, 'flee', 1.4, '!'); break; }
  }
  switch (c.mode) {
    case 'flee': {
      const o = c.from || p, l = Math.hypot(h.x - o.x, h.y - o.y) || 1;
      c.tx = clamp(h.x + (h.x - o.x) / l * 160, 10, w.W - 10); c.ty = clamp(h.y + (h.y - o.y) / l * 160, 10, w.H - 10); speed = 220;
      if (c.t <= 0) { mood(c, 'wander'); pickSpot(w, c); }
      break;
    }
    case 'knock': { // it knocks on the window that needs you, from outside it
      const g = w.guard, beat = Math.floor(w.t / 0.26) % 2;
      if (!g) { mood(c, 'wander'); pickSpot(w, c); break; }
      c.tx = g.x - 12 - beat * 12; c.ty = g.y + 12; speed = 180;
      c.knock = beat === 0 && nearTo(c, 34);
      break;
    }
    case 'happy': {
      c.a += dt * 5; c.tx = c.cx + Math.cos(c.a) * 36; c.ty = c.cy + Math.sin(c.a) * 36; speed = 200;
      if (c.t <= 0) { mood(c, 'wander'); pickSpot(w, c); }
      break;
    }
    case 'sulk': { c.tx = w.W - 40; c.ty = w.H - 16; speed = 28; if (c.t <= 0) { mood(c, 'wander'); pickSpot(w, c); } break; }
    case 'sleep': { speed = 0; c.energy = Math.min(1, c.energy + dt / 6); if (c.t <= 0) { mood(c, 'wander'); pickSpot(w, c); } break; }
    case 'sit': {
      if (!look) { mood(c, 'wander'); pickSpot(w, c); break; }
      if (p.idle < 0.25) { mood(c, 'curious', 0, '?'); break; }
      c.tx = p.x; c.ty = p.y + 12; speed = 85;
      if (d < 26) { c.bubble = '♥'; c.bold = Math.min(1, c.bold + dt * 0.08); }
      break;
    }
    case 'curious': {
      const l = d || 1, keep = 95 - 70 * c.bold;
      c.tx = clamp(p.x + (h.x - p.x) / l * keep, 10, w.W - 10); c.ty = clamp(p.y + (h.y - p.y) / l * keep, 10, w.H - 10); speed = 100;
      if (!look || d > 340) { mood(c, 'wander'); pickSpot(w, c); } else if (p.idle > 2.5) mood(c, 'sit');
      break;
    }
    case 'crumb': {
      if (!w.crumb) { mood(c, 'wander'); pickSpot(w, c); break; }
      c.tx = w.crumb.x; c.ty = w.crumb.y; speed = 180;
      if (nearTo(c, 10)) { w.crumb = null; c.energy = Math.min(1, c.energy + 0.3); mood(c, 'happy', 1.3, '♥'); }
      break;
    }
    case 'hunt': { // it chases a fish across the glass; the fish only gets a fright
      const f = c.prey;
      if (!f || f.dead || c.t <= 0) { mood(c, 'wander'); pickSpot(w, c); break; }
      c.tx = clamp(f.x - w.cam, 10, w.W - 10); c.ty = clamp(f.y, 10, w.H - 10); speed = 150;
      w.scare.push({ x: h.x + w.cam, y: h.y, r: 100, until: w.t + 0.1 });
      break;
    }
    case 'errand': { // a place to go and something to do there, given from outside
      const e = c.errand, q = e ? e.at() : null;
      if (!e || !q || c.t <= 0) { c.errand = null; if (e && e.must) e.done(); mood(c, 'wander'); pickSpot(w, c); break; }
      c.tx = clamp(q.x, 10, w.W - 10); c.ty = clamp(q.y, 10, w.H - 10); speed = 115;
      if (nearTo(c, 9)) { c.errand = null; e.done(); mood(c, 'wander'); pickSpot(w, c); }
      break;
    }
    default: {
      const aw = w.room && awayFrom(w.room, h.x, h.y);
      if (aw) { c.tx = clamp(h.x + aw.x * 180, 14, w.W - 14); c.ty = clamp(h.y + aw.y * 180, 14, w.H - 14); break; }   // a window was used: it walks off
      if (look && d < 230 && p.v < 500 && p.idle < 2.5) { mood(c, 'curious', 0, '?'); break; }
      if (look && p.idle >= 2.5 && d < 520) { mood(c, 'sit'); break; }
      if (c.energy < 0.12) { mood(c, 'sleep', 7, 'z'); break; }
      if (nearTo(c)) {
        c.pause -= dt;
        if (c.pause <= 0) {
          const fs = w.list.filter((o) => close(o.S) && Math.abs(o.x - w.cam - h.x) < 500);
          if (w.rnd() > 0.82 && fs.length) { c.prey = fs[Math.floor(w.rnd() * fs.length)]; mood(c, 'hunt', 5); break; }
          pickSpot(w, c);
        }
      }
    }
  }
  walk(c, dt, speed);
  c.x = h.x; c.y = h.y; c.z = w.calm ? 0 : c.S.home; if (Math.abs(Math.cos(c.ang)) > 0.2) c.dir = Math.cos(c.ang) > 0 ? 1 : -1;
}
export const BRAIN = { crawler: stepCrawler, boat: stepBoat, fisher: stepFisher, gull: stepGull, cruise: stepCruise, drift: stepDrift, deep: stepDeep };

// ---- guests: who visits is drawn by lot, the rare ones seldom. One leaves when its time is over and nobody sees it go.
export const STAY = [150, 330];   // seconds
export function invite(w: any, x: number, rnd: () => number = w.rnd) {
  const here = new Set(w.list.map((c: any) => c.sp)), can = Object.keys(SPECIES).filter((k) => SPECIES[k].guest > 0 && !here.has(k) && w.stock?.[k] === undefined && !R.asleep?.(w, SPECIES[k])); if (!can.length) return null;
  let n = rnd() * can.reduce((a, k) => a + SPECIES[k].guest, 0);
  const sp = can.find((k) => (n -= SPECIES[k].guest) < 0) ?? can[0]!, c = place(w, sp, x, Math.floor(rnd() * 65536));
  c.until = w.t + STAY[0]! + rnd() * (STAY[1]! - STAY[0]!);
  return c;
}
function hostGuests(w: any) {
  if (R.host) return R.host(w);
  const gone = (c: any) => c.until < w.t && (c.x < w.cam - 190 || c.x > w.cam + w.W + 190);
  for (const c of w.list.filter(gone)) kill(w, c);
  if (w.list.filter((c: any) => c.until).length >= GUESTS) return;
  const left = w.rnd() < 0.5, c = invite(w, clamp(left ? w.cam - 110 : w.cam + w.W + 110, 40, WW - 40)); if (c) c.dir = left ? 1 : -1;
}

export function populate(w: any) {
  if (R.populate) return R.populate(w);
  const seed = () => Math.floor(w.rnd() * 65536), mid = w.cam + w.W / 2;
  const day = rng(1 + w.day), [first, ...reef] = SPECIES.fish.arts;   // the reef has other kinds each day: sardines, and four of the rest
  for (const x of [mid - w.W * 0.25, mid + w.W * 0.3, 500, WW * 0.55, WW - 500]) { const sx = clamp(x, 100, WW - 100), i = w.groups.length; school(w, 'fish', sx, waterY(w, sx), seed(), i ? 8 : 19, i ? reef.splice(Math.floor(day() * reef.length), 1)[0] : first); }
  for (const x of [mid + w.W * 0.05, WW * 0.3]) { const sx = clamp(x, 100, WW - 100); school(w, 'mullet', sx, waterY(w, sx), seed(), 6); }
  for (const x of [mid - w.W * 0.05, mid + w.W * 0.35, WW * 0.25]) { const sx = clamp(x, 100, WW - 100); school(w, 'minnow', sx, waterY(w, sx), seed(), 9); }
  for (const sp of Object.keys(SPECIES)) { // the first of each kind starts in the screen
    const S = SPECIES[sp];
    if (S.brain === 'fisher') { for (let i = 0; i < S.min; i++) place(w, sp, clamp(i < 3 ? w.cam + w.W * (0.36 + 0.24 * i) : (i - 2.5) / 3 * WW, 40, WW - 40), Math.floor(seed() / 3) * 3 + i % 3); continue; }   // every kind of gear is on the first screen
    if (!S.flock && !S.guest && lives(w, S)) for (let i = 0; i < S.min; i++) place(w, sp, clamp(i % 2 ? w.rnd() * WW : w.cam + w.rnd() * w.W, 40, WW - 40), seed());
  }
  for (let i = 0; i < GUESTS; i++) invite(w, clamp(i % 2 ? day() * WW : w.cam + day() * w.W, 40, WW - 40), day).until *= 0.4 + 0.6 * day();   // they do not all leave at once
  for (const g of w.groups) { const y = depthAt(w, g.x, KEEPS[g.art] || SPECIES[g.sp].zone), by = y - g.y; g.y = g.ty = g.cy = y; for (const c of w.list) if (c.g === g) c.y += by; }   // each school starts at its own depth
  for (let i = 0; i < 260; i++) w.food.push(plankton(w));
}
export function settle(w: any) { // after the scene changes: nothing stays inside the new bed
  if (R.settle) return R.settle(w);
  w.mob = w.duel = w.shade = null; w.squidAt = 0; w.shells = []; w.ink = [];
  for (const c of [...w.list]) {
    Object.assign(c, { sunk: false, act: '', down: 0, new: null, out: 0 });
    if (c.S.abyss) { if (!w.scene.trench) kill(w, c); else if (c.S.brain) { c.segs = null; placeDeep(w, c); } else { c.x = c.home = w.scene.trench.a - 6.5 * T; c.y = standing(w, c); } continue; }
    if (c.S.space === 'floor') { c.x = dry(w, c.x); c.y = floorY(w, c.x) - 8; }
    else if (c.S.space === 'water') c.y = clamp(c.y, w.top + 10, Math.max(w.top + 12, lowest(w, c)));
    if (c.S.space === 'water' && c.segs) for (const s of c.segs) { s.x = c.x; s.y = c.y; }
  }
  w.food = w.food.filter((f) => f.y < floorY(w, f.x));
}
export function fit(w: any) { // after the screen changes size: whoever walks on the glass comes back inside it
  for (const c of w.list) if (c.S.space === 'glass' && c.segs) {
    const h = c.segs[0], dx = clamp(h.x, 20, w.W - 20) - h.x, dy = clamp(h.y, 20, w.H - 20) - h.y;
    if (!dx && !dy) continue;
    for (const s of c.segs) { s.x += dx; s.y += dy; }
    for (const f of c.feet) { f.x += dx; f.y += dy; f.fx += dx; f.fy += dy; f.gx += dx; f.gy += dy; }
    c.x = h.x; c.y = h.y; c.tx = clamp(c.tx, 14, w.W - 14); c.ty = clamp(c.ty, 14, w.H - 14);
  }
}
// Those that cannot be taken for a project's animal (schools.ts). While w.tame is on, no other one swims in.
const APART = new Set(['jelly', 'crab', 'octopus', 'lantern', 'siphon', 'gulper', 'isopod']);
export const mild = (sp: string): boolean => { const S = SPECIES[sp]; if (R.mild) return R.mild(sp); return !!S.far || S.space === 'top' || S.space === 'glass' || APART.has(sp); };
export function stepWorld(w: any, dt: number) {
  if (dt <= 0) return;
  w.t += dt; w.surge -= dt;
  w.over = w.ptr.in && (w.ptr.cover || w.rects.some((r) => w.ptr.x >= r.x && w.ptr.x <= r.x + r.w && w.ptr.y - w.dip >= r.y && w.ptr.y - w.dip <= r.y + r.h)); // the cursor is on a window, or on anything else that lies over the sea (a cursor that left the desk is on none: work falls while the owner is away)
  stepWork(w, dt);
  w.scare = w.scare.filter((s) => s.until > w.t);
  w.bloom += dt;
  while (w.bloom > 0.1) { w.bloom -= 0.1; if (w.food.length < R.food.most) w.food.push(plankton(w)); }
  w.food = w.food.filter((f) => f.age < 40 && f.y < w.H + 120); // what sank and was not eaten is gone after a while
  for (const f of w.food) {
    if (R.falls) R.falls(w, f, dt);
    else if (f.sink) { f.y = Math.min(f.y + 16 * dt, floorY(w, f.x) - 4); f.age += dt; }
    else { f.x = clamp(f.x + Math.sin(w.t * 0.7 + f.ph) * 5 * dt, 4, WW - 4); f.y = clamp(f.y + Math.cos(w.t * 0.5 + f.ph * 2) * 4 * dt, w.top + 12, floorY(w, f.x) - 6); }
  }
  w.fizz += dt;
  if (!w.scene) w.fizz = 0;
  while (w.fizz > 0.22) { // bubbles from the vents, and now and then from the bed
    w.fizz -= 0.22;
    for (const vx of w.scene.vents) if (Math.abs(vx - w.cam - w.W / 2) < w.W && w.rnd() < 0.5) w.bubbles.push(bub(w, vx + (w.rnd() - 0.5) * 6, floorY(w, vx) - 46));
    if (w.rnd() < 0.3) { const x = w.cam + w.rnd() * w.W; w.bubbles.push(bub(w, x, Math.min(w.H, floorY(w, x)) - 4)); }
  }
  for (const b of w.bubbles) {
    b.y -= b.vy * dt; b.x += Math.sin(w.t * 3 + b.ph) * 8 * dt;
    if (b.col) { b.x += b.vx * dt; b.vx -= b.vx * 2 * dt; b.vy += (-14 - b.vy) * 2 * dt; }   // a scale: thrown out, then it sinks
  }
  w.bubbles = w.bubbles.filter((b) => b.y > R.roof(w, b.x, b.S) + 6 && !(b.until < w.t));
  if (w.bubbles.length > 240) w.bubbles.splice(0, w.bubbles.length - 240);
  w.tide += dt;
  if (w.tide > 2.5) { // newcomers swim in from just outside the screen, so no kind dies out
    w.tide = 0;
    for (const sp of Object.keys(SPECIES)) {
      const S = SPECIES[sp];
      const n = least(w, sp); if (!n || !lives(w, S) || R.asleep?.(w, S) || (w.tame && !mild(sp)) || w.list.filter((c) => c.sp === sp).length >= n) continue;
      const deep = S.deep && w.scene?.trench; if (sp === 'squid' && w.t < w.squidAt || deep && w.dip > 0) continue;   // the whale ate the last one; and nobody is seen to appear in the trench
      const left = w.rnd() < 0.5, x = clamp(left ? w.cam - 70 : w.cam + w.W + 70, 40, WW - 40), seed = Math.floor(w.rnd() * 65536);
      const c = place(w, sp, x, seed); c.dir = left ? 1 : -1; if (deep) c.y = w.H + 100;   // up from the deep
    }
    if (!w.tame) hostGuests(w);
  }
  R.stage(w, dt);
  for (const g of w.groups) stepGroup(w, g, dt);
  for (const c of [...w.list]) if (!c.dead) stepCritter(w, c, dt);
}

export function drawLegs(c2: Ctx, c: any) {
  const h = c.segs[0];
  c2.fillStyle = '#FF5555';
  for (const f of c.feet) {
    const s = c.segs[f.i], F = fwd(c, f.i), bulge = Math.hypot(f.x - s.x, f.y - s.y) * 0.3 + G;
    const kx = (s.x + f.x) / 2 - F.y * f.side * bulge, ky = (s.y + f.y) / 2 + F.x * f.side * bulge;
    ln(c2, s.x, s.y, kx, ky); ln(c2, kx, ky, f.x, f.y);
  }
  for (let i = c.segs.length - 1; i >= 0; i--) { c2.fillStyle = i === 0 ? '#FF5555' : i % 2 ? '#1B1B1B' : '#C8722A'; disc(c2, c.segs[i].x, c.segs[i].y, i === 0 ? 8 : 5); }
  if (c.mode !== 'sleep') {
    const F = fwd(c, 0);
    c2.fillStyle = P.white;
    for (const side of [-1, 1]) c2.fillRect(snap(h.x + F.x * 5 - F.y * side * 4), snap(h.y + F.y * 5 + F.x * side * 4), G, G);
  }
}
export const JAW: Record<string, number[]> = { shark: [6, 8, 2], whale: [7, 13, 2] };   // whose mouth is seen to open for a bite: the row of the lower jaw, how long it is, how far it drops
export const gape = (rows: string[], [j, n, by]: number[]) => rows.map((s, y) => [...s].map((ch, x) => {
  const at = x - (s.length - n), d = at < 0 || y < j ? 0 : at < n / 2 ? Math.ceil(by / 2) : by;
  return d ? (y - d < j ? '.' : rows[y - d][x]) : ch;
}).join(''));
export function drawCritter(c2: Ctx, c: any, t: number, w: any) {
  const S = c.S, rate = S.beat ?? (c.mode === 'flee' || c.mode === 'hunt' ? 9 : 4);   // half beats in a second
  R.under?.(c2, c, t, w); const px = R.px?.(c) ?? (S.px || G), light = TINT; if (S.glow) TINT = null;   // who shines is not in the light of others
  if (R.bodies?.[S.body]) R.bodies[S.body](c2, c, t, w);
  else if (S.body === 'ray') { ray(c2, c); company(c2, c, w); }
  else if (S.body === 'lantern') drawLantern(c2, c);
  else if (S.body === 'siphon') drawSiphon(c2, c);
  else if (S.body === 'gulper') drawGulper(c2, c);
  else if (S.body === 'squid') squid(c2, c);
  else if (S.body === 'submarine') submarine(c2, c, t, waterAt(w, c.y));
  else if (S.body === 'legs') drawLegs(c2, c);
  else if (S.brain === 'boat' || S.brain === 'fisher') { // it rides the waves; its flag shows the load of its machine
    let y = w.top + wave(w, c.x) - (c.art === 'sail' ? 15 : 10), top: number;
    if (c.m) { // a machine's vessel: vessels.ts draws it, the same picture as the sidebar and Estate; row 12 of its hull (row 6 for a submarine) sits on the surface
      y = snap(w.top + wave(w, c.x) - (AIR + (roleOf(c.m) === 'sub' ? 6 : 12)) * G); top = Math.max(y + AIR * G, 14);
      drawVessel(c2, c.m, w.vt ?? t, snap(c.x - VW * G / 2), y, G, c.tone);   // ponytail: never mirrored, so the bird and the smoke read the same either way it sails
    } else { const rows = SPR[c.art][0]; spr(c2, rows, c.pal, c.x, y, c.dir); top = y - rows.length * G / 2; if (S.brain === 'fisher') drawFisher(c2, c, y); }
    if (c.tag) {
      c2.font = SMALL; c2.textAlign = 'center'; c2.textBaseline = 'bottom';
      c2.fillStyle = P.black; c2.fillText(c.m?.title ?? c.tag, c.x + 1, top + 1); c2.fillStyle = P.white; c2.fillText(c.m?.title ?? c.tag, c.x, top);
    }
  } else if (S.body === 'chain') {
    const k = c.cols || ['#4E8B3A', '#D9C94A'];
    for (let i = c.segs.length - 1; i >= 0; i--) { c2.fillStyle = i && i % 3 === 0 ? k[1] : k[0]; disc(c2, c.segs[i].x, c.segs[i].y, i === 0 ? 6 : 3); }
    c2.fillStyle = P.white; c2.fillRect(snap(c.segs[0].x + c.dir * 3), snap(c.segs[0].y - 3), G, G);
  } else if (S.body === 'arms') {
    const col = c.col || (c.cols ? c.cols[0] : '#C2477F'), sp = Math.hypot(c.vx, c.vy), ux = sp > 4 ? c.vx / sp : 0, uy = sp > 4 ? c.vy / sp : 0, n = S.arms || 8;
    c2.fillStyle = col;
    for (let a = 0; a < n; a++) { // the arms fan out under the head, wave, and trail behind when it swims
      const base = Math.PI * (0.12 + 0.76 * a / (n - 1)), bx = Math.cos(base), by = Math.sin(base);
      let px = c.x + bx * 6, py = c.y + 4;
      for (let k = 1; k <= 6; k++) {
        const wob = Math.sin(t * 3 + k * 0.9 + a * 1.7) * k * 1.3;
        const nx = c.x + bx * (6 + k * 5) - by * wob - ux * k * k * 0.9, dy = c.y + 4 + by * k * 5 + bx * wob - uy * k * k * 0.9, ny = dy > w.H - 260 ? Math.min(dy, floorY(w, nx) - 4) : dy;   // on the bed they spread out over it
        ln(c2, px, py, nx, ny); px = nx; py = ny;
      }
    }
    disc(c2, c.x, c.y - 5, 12);
    c2.fillStyle = col === P.black ? P.white : P.black;
    c2.fillRect(snap(c.x - 6), snap(c.y - 2), G, G); c2.fillRect(snap(c.x + 3), snap(c.y - 2), G, G);
  } else if (S.body === 'bell') {
    const k = c.cols, pulse = Math.sin(c.ph * 2.2), rx = 9 + pulse * 2, ry = 8 - pulse * 1.5;
    c2.globalAlpha = 0.85; c2.fillStyle = k[0];
    for (let j = 0; j <= ry; j += G) { const hw = rx * Math.sqrt(Math.max(0, 1 - (j / (ry + G)) ** 2)); c2.fillRect(snap(c.x - hw), snap(c.y - j), Math.max(G, snap(hw * 2)), G); }
    for (let a = -2; a <= 2; a++) { // the threads under the bell
      let px = c.x + a * 4, py = c.y + G;
      for (let q = 1; q <= 5; q++) { const nx = c.x + a * 4 + Math.sin(t * 2.5 + q * 0.8 + a + c.seed) * 3, ny = c.y + G + q * 5 + pulse * 2; ln(c2, px, py, nx, ny); px = nx; py = ny; }
    }
    c2.fillStyle = k[1]; c2.fillRect(snap(c.x - rx * 0.5), snap(c.y - ry * 0.6), G * 2, G);
    c2.globalAlpha = 1;
  } else {
    const art = c.g?.art || c.art, F = R.pose?.(c, art) || SPR[art] || Object.values(SPR)[0]!, F1 = dress(c, F[Math.floor(c.ph * rate * F.length / 2) % F.length]), rows = c.gape > 0 && JAW[art] ? gape(F1, JAW[art]) : F1, whale = c.sp === 'whale' && R === SEA, lift = R.lift ? R.lift(c, rows) : S.lift ?? 0, pal = whale ? whalePal(w, c) : S.far && w.farPal ? w.farPal : R === SEA && c.sp === 'hermit' && c.out > 0.3 ? PAL.hermitbare : c.pal;
    if (c.air) { // a leaping body follows its path
      c2.save(); c2.translate(c.x, c.y); c2.rotate(Math.atan2(c.vy, Math.abs(c.vx) || 1) * c.dir); spr(c2, rows, pal, 0, 0, c.dir, px); c2.restore();
    } else if (c.g?.burst > 0) { // its school was bitten: it is drawn shot out from the middle, fast out and slowly back
      const k = Math.sin(Math.PI * Math.sqrt(1 - c.g.burst)) * 55, dx = c.x - c.g.cx, dy = c.y - c.g.cy, l = Math.hypot(dx, dy) || 1;
      const x = c.x + dx / l * k, y = c.y + dy / l * k; spr(c2, rows, pal, x, y > w.H - 330 ? Math.min(y, lowest(w, c, x, 0)) : y, c.dir, S.px || G);
    } else if (Math.abs(c.pitch || 0) > 0.05 && rows[0].length > 14) (whale ? turned : lean)(c2, rows, pal, c.x, c.y - (R.lift ? lift : 0), c.dir, px, c.pitch);
    else spr(c2, rows, pal, c.x, S.far ? c.y + Math.sin(c.ph * 0.5) * 6 - lift : c.y - lift, c.dir, px);
    if (whale) scars(c2, c, w); else company(c2, c, w);
  }
  R.after?.(c2, c, t, w); TINT = light;
  if (c.carry?.ch) { c2.font = FONT; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillStyle = P.yellow; c2.fillText(c.carry.ch, c.x, c.y - 16); }
  if (c.bubble) say(c2, c.x, c.y - (R.over?.(c) ?? 0), c.bubble);
}
const DOES = { hunt: 'hunting', graze: 'feeding', flee: 'fleeing', rest: 'resting', perch: 'resting', hide: 'hiding', breathe: 'up for air', leap: 'leaping', play: 'playing', curious: 'curious', ball: 'hiding', dive: 'diving' };
export const CALLED = { fish: 'reef fish', tang: 'blue tang', angel: 'angelfish', ray: 'manta ray', squid: 'giant squid', angler: 'anglerfish', eel: 'moray eel', shark: 'reef shark', turtle: 'sea turtle', sub: 'submarine', jelly: 'jellyfish', crawler: 'crawler', lantern: 'lanternfish', siphon: 'siphonophore', gulper: 'gulper eel', isopod: 'giant isopod' };
export function nameOf(c: any) { // what it is and what it does now
  if (c.gear) return `${{ line: 'handline', net: 'net', pots: 'crab pot' }[c.gear]} boat · ${c.hold.length} caught`;
  const kind = c.g?.art || c.sp;
  if (R.does) return `${R.called?.[kind] || c.S.called || kind} · ${R.does[c.mode] || DOES[c.mode] || { floor: 'walking', air: 'flying', water: 'swimming' }[c.S.space as string] || 'about'}`;
  return `${CALLED[kind] || KINDS[kind]?.called || kind} · ${DOES[c.mode] || (c.S.space === 'floor' ? 'walking' : c.sp === 'gull' ? 'gliding' : 'swimming')}`;
}
export function drawFood(c2: Ctx, w: any) {
  const a = w.cam - 10, b = w.cam + w.W + 10;
  for (const f of w.food) if (f.x > a && f.x < b) { c2.fillStyle = f.col ?? (f.k === 'scrap' ? '#D9C7A0' : f.sink ? '#E8C547' : R.food.col); c2.fillRect(snap(f.x), snap(f.y), G, G); }
}
export function drawBubbles(c2: Ctx, w: any) {
  const a = w.cam - 10, b = w.cam + w.W + 10;
  for (const q of w.bubbles) if (q.x > a && q.x < b) {
    c2.fillStyle = q.col || '#DFF8FF';
    const x = snap(q.x), y = snap(q.y);
    if (q.big) { c2.fillRect(x, y - G, G * 2, G); c2.fillRect(x - G, y, G, G * 2); c2.fillRect(x + G * 2, y, G, G * 2); c2.fillRect(x, y + G * 2, G * 2, G); }
    else c2.fillRect(x, y, G, G);
  }
}

// ---- the world in use. The sea is the first one and always here; another (realm.ts) comes with land.ts, which answers for all of them what the sea answers here:
// how high and how low one may go over x (S: a row of SPECIES; the water where it is left out), what is between two kinds, and what else goes on.
export const SEA: any = {
  id: 'sea', name: 'Sea', cast: SPECIES, art: SPR, pal: PAL, called: CALLED, keeps: KEEPS, food: { k: 'plankton', most: 260, falls: false, col: '#BFF3FF' }, glass: 'crawler',
  roof: (w: any) => w.top, low: (w: any) => w.H, floor: (w: any, x: number) => { const h = bedH(w.scene, x); return h > 0 ? w.H - h : w.H + 150; }, mote: (b: any) => b,
  meet: (w: any, c: any, dt: number, fd: number) => MEETS[c.sp]?.(w, c, dt, fd), stage(w: any, dt: number) { stepMeets(w, dt); stepShade(w); },
};
export let R: any = SEA;
export function use(r: any) { R = r; SPECIES = r.cast; SPR = r.art; PAL = r.pal; KEEPS = r.keeps ?? {}; }   // whoever reads these names reads the world in use

// ---- Urchins: a field of hidden urchins; a number counts the urchins round a cell
export function mineNew(w: number, h: number, n: number) {
  return { w, h, n, mine: new Uint8Array(w * h), open: new Uint8Array(w * h), flag: new Uint8Array(w * h), near: new Uint8Array(w * h), state: 'new', hit: -1 };
}
export function mineAround(g: any, i: number) {
  const x = i % g.w, y = Math.floor(i / g.w), out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = x + dx, ny = y + dy;
    if ((dx || dy) && nx >= 0 && ny >= 0 && nx < g.w && ny < g.h) out.push(ny * g.w + nx);
  }
  return out;
}
export function mineOpen(g: any, i: number, rnd: () => number) {
  if (g.state === 'won' || g.state === 'lost' || g.flag[i] || g.open[i]) return;
  if (g.state === 'new') { // urchins are placed after the first cell is chosen, so it and the cells round it are always clear
    const safe = new Set([i, ...mineAround(g, i)]);
    for (let left = g.n; left > 0;) { const j = Math.floor(rnd() * g.w * g.h); if (!g.mine[j] && !safe.has(j)) { g.mine[j] = 1; left--; } }
    for (let j = 0; j < g.w * g.h; j++) g.near[j] = mineAround(g, j).filter((k) => g.mine[k]).length;
    g.state = 'play';
  }
  if (g.mine[i]) { g.state = 'lost'; g.hit = i; return; }
  const stack = [i];
  while (stack.length) {
    const j = stack.pop();
    if (g.open[j] || g.flag[j]) continue;
    g.open[j] = 1;
    if (!g.near[j]) stack.push(...mineAround(g, j));
  }
  if (g.open.reduce((a, b) => a + b, 0) === g.w * g.h - g.n) g.state = 'won';
}
export function mineFlag(g: any, i: number) { if ((g.state === 'new' || g.state === 'play') && !g.open[i]) g.flag[i] ^= 1; }

// ---- the timer bomb: eight times round it, the first one straight up, then clockwise
export const TIMES = [5, 10, 15, 30, 45, 60, 75, 90];
export const sector = (dx: number, dy: number) => ((Math.round(Math.atan2(dx, -dy) / (TAU / 8)) % 8) + 8) % 8;
export const sectorVec = (i: number) => ({ x: Math.sin(i * TAU / 8), y: -Math.cos(i * TAU / 8) });
export const fmt = (s: number) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
