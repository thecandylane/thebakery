// Vessels: the one picture of a machine, drawn the same in the background, the sidebar and Estate at the same instant.
// In the sea they are ships. Every other world brings five of its own (`setFleet`, world/worlds/fleets.ts), and all places change with it.
// A machine's role picks its hull (carrier, tug, island, rig, sub); `lifeAt` says what lives on and over it at time t of the one
// clock (`clock()`), so every place that passes clock() shows the same bird over the same island. Offline vessels are dim and still.
// `vesselEl` makes a live canvas kept by one shared loop like marks.ts: it drops canvases that left the document, stops while the
// tab is hidden, draws one still frame under reduced motion, and runs about 8 frames a second.
import { COLORS } from './icons.ts';
import type { Machine, Role } from './types.ts';
import { stillQuery } from './still.ts';

export const ROLE_WORDS: Record<Role, string> = { carrier: 'aircraft carrier', tug: 'tugboat', island: 'island', rig: 'oil rig', sub: 'submarine' };
export const VW = 24, VH = 16;   // art pixels of the hull sprite
export const SKY = 8;            // art pixels of air kept above the hull for what flies over it
const ROLES: readonly Role[] = ['carrier', 'tug', 'island', 'rig', 'sub'];

// A world's own five. Rows: at most 24 wide and 22 high, the last one on the ground; '*' is the lamp of the load, the other signs are colours of `pal`. sink: how many rows lie below the line where the world puts it.
export type Move = { way: 'turn' | 'glow'; x: number; y: number; every: number; frames: string[][] } | { way: 'rise'; x: number; y: number; n: number; h: number; dx: number; puff: string[] };   // every: pictures a second
export interface Hull { word: string; rows: string[]; moves?: Move[] }
export interface Fleet { pal: Record<string, string>; sink: number; hulls: Record<Role, Hull> }
let fleet: Fleet | null = null;

const hash = (s: string): number => { let n = 2166136261; for (const ch of s) n = Math.imul(n ^ ch.charCodeAt(0), 16777619); return n >>> 0; };

export function roleOf(m: Pick<Machine, 'id' | 'kind' | 'role'>): Role {
  if (m.role && ROLES.includes(m.role)) return m.role;
  if (m.kind === 'client') return 'sub';
  return ROLES[hash(m.id) % 4]!;   // a stable pick among the surface vessels
}

// 24 x 16 pixel art, one char per pixel ('.' empty, a hex digit indexes COLORS).
const D = (n: number) => '.'.repeat(n), X = (c: string, n: number) => c.repeat(n);
const RAW: Record<Role, string[]> = {
  carrier: [
    D(16) + 'F', D(15) + '787', D(15) + '7B7', D(15) + '777', '..E..E...E' + D(5) + '777',
    '.' + X('7', 22), X('8', 24), '.' + X('8', 22), '..' + X('4', 20), X('B33', 8), X('.99', 8),
  ],
  tug: [
    D(11) + '7', D(10) + '7', D(10) + '44', D(10) + '44', D(7) + X('F', 7), D(7) + 'F9F9F9F', D(7) + X('F', 7),
    D(4) + X('E', 16), D(3) + X('4', 18), D(4) + X('4', 16), D(5) + X('4', 14), X('B33', 8), X('.99', 8),
  ],
  island: [
    D(15) + 'F', D(15) + '8', D(14) + '888', D(15) + '8', D(8) + '44' + D(5) + '8', D(7) + '4444' + D(4) + '8',
    D(6) + '444444' + D(3) + '8', D(6) + '6E66E6' + D(3) + '8', D(4) + X('A', 16), D(3) + X('2', 18), D(2) + X('6', 20),
    X('B33', 8), X('.99', 8),
  ],
  rig: [
    D(11) + 'E', D(10) + '888' + D(7) + 'C', D(10) + '8.8' + D(7) + 'E', D(10) + X('8', 11), D(9) + '8.8.8', D(9) + X('8', 5),
    D(4) + X('7', 16), D(4) + X('4', 16), D(5) + '8..8' + D(6) + '8..8', D(5) + '8..8' + D(6) + '8..8', X('B33', 8), X('.99', 8),
  ],
  sub: [
    D(12) + '88', D(12) + '8', D(10) + 'EEEE' + D(9) + 'B', D(10) + 'E9EE', D(4) + X('E', 16) + '..B', '..' + X('E', 20),
    '88EE9EE9EE9' + X('E', 11), '..' + X('E', 20), D(4) + X('6', 16),
  ],
};
// Every sprite padded to VW x VH, centred top to bottom as the mockup draws it.
const pad = (rows: string[]): string[] => {
  const top = Math.floor((VH - rows.length) / 2);
  return [...Array<string>(top).fill(''), ...rows, ...Array<string>(VH - rows.length - top).fill('')].map((r) => r.padEnd(VW, '.'));
};
export const SPRITES: Record<Role, string[]> = Object.fromEntries(ROLES.map((r) => [r, pad(RAW[r])])) as Record<Role, string[]>;

export interface Life { bob: number; parts: { k: string; x: number; y: number; f: number }[] }

// Pure. Part coordinates are art pixels from the top-left of the VW x (VH + SKY) box; f is the part's animation frame.
export function lifeAt(role: Role, seed: number, t: number, online: boolean): Life {
  if (!online) return { bob: 0, parts: [] };
  const s = (seed % 1000) / 97, f = Math.floor(t * 4 + s) & 3, top = SKY + Math.floor((VH - RAW[role].length) / 2);
  const bob = role === 'island' || role === 'rig' ? 0 : Math.round(Math.sin(t * 1.6 + s));
  const parts: Life['parts'] = [];
  switch (role) {
    case 'island': {
      const p = (t / 9 + s) % 1.6;   // a bird crosses over the island, then the sky is empty a while
      if (p < 1) parts.push({ k: 'bird', x: Math.round(p * (VW + 4)) - 3, y: 2 + Math.round(Math.sin(t * 2 + s) * 1.5), f: f & 1 });
      parts.push({ k: 'palm', x: 7, y: top + 3, f: f >> 1 });
      break;
    }
    case 'tug':
      for (let i = 0; i < 3; i++) { const a = (t * 0.8 + i / 3 + s) % 1; parts.push({ k: 'smoke', x: 10 + Math.round(a * 4), y: top - 1 - Math.round(a * (top - 2)), f: i }); }   // rises from the funnel, stays inside the box
      break;
    case 'rig': parts.push({ k: 'flare', x: 20, y: top - 1, f }); break;
    case 'carrier': {
      const p = (t / 6 + s) % 1.5;
      if (p < 1) parts.push({ k: 'jet', x: Math.round(p * (VW + 6)) - 3, y: top + 4 - Math.round(Math.max(0, p - 0.4) * 14), f: 0 });
      parts.push({ k: 'light', x: 16, y: top, f: f & 1 });
      break;
    }
    case 'sub': {
      parts.push({ k: 'periscope', x: 12 + (f >> 1), y: top - 1, f });
      for (let i = 0; i < 2; i++) {   // two bubbles rise from the screw at the stern
        const a = (t * 0.6 + i / 2 + s) % 1;
        parts.push({ k: 'bubble', x: Math.max(0, 1 + Math.round(Math.sin(t * 3 + s + i * 2) * 1.5)), y: top + 5 - Math.round(a * (top + 4)), f: 0 });
      }
      break;
    }
  }
  return { bob, parts };
}

// Pixel art for each kind of part, one row per frame set: [frame] -> rows; '.' empty, hex indexes COLORS.
const PART: Record<string, string[][]> = {
  bird: [['8.8', '.8.'], ['.8.', '8.8']],
  palm: [['2A2', '.6.'], ['A2.', '.6.']],
  smoke: [['7'], ['8'], ['7']],
  flare: [['E', 'C'], ['C', 'E'], ['E', 'C'], ['.', 'E']],
  jet: [['F7.', '777']],
  light: [['C'], ['4']],
  periscope: [['8'], ['8'], ['8'], ['8']],
  bubble: [['B']],
};

const fill = (c: CanvasRenderingContext2D, rows: string[], x: number, y: number, g: number) => {
  rows.forEach((row, i) => {
    for (const run of row.matchAll(/([0-9A-F])\1*/g)) {
      c.fillStyle = COLORS[parseInt(run[1]!, 16)]!;
      c.fillRect(x + run.index * g, y + i * g, run[0].length * g, g);
    }
  });
};

// ---- the five of another world
const colours = (c: CanvasRenderingContext2D, rows: string[], pal: Record<string, string>, tone: string, x: number, y: number, g: number) => rows.forEach((row, i) => {
  for (const run of row.matchAll(/([^.])\1*/g)) { c.fillStyle = run[1] === '*' ? tone : pal[run[1]!]!; c.fillRect(x + run.index * g, y + i * g, run[0].length * g, g); }
});
const rowsOf = (role: Role) => fleet!.hulls[role].rows, headOf = (role: Role) => VH + SKY - 1 - rowsOf(role).length;   // one row of air under it
// From the top of the box: the row that lies on the line where the world puts a machine, and the first row of its picture (a submarine keeps the height of the others, so that its name does not cover it).
export const lineOf = (m: Machine): number => (fleet ? VH + SKY - 1 - fleet.sink : SKY + (roleOf(m) === 'sub' ? 6 : 12));
export const topOf = (m: Machine): number => (fleet ? headOf(roleOf(m)) : lineOf(m) - 12);
export const wordOf = (m: Machine): string => (fleet ? fleet.hulls[roleOf(m)].word : ROLE_WORDS[roleOf(m)]);
// Pure. What moves on it at t: pictures with their place in the box.
export function movesAt(h: Hull, seed: number, t: number, online: boolean): { rows: string[]; x: number; y: number }[] {
  const s = (seed % 1000) / 97, top = VH + SKY - 1 - h.rows.length, out: { rows: string[]; x: number; y: number }[] = [];
  for (const q of h.moves ?? []) {
    if (q.way !== 'rise') { if (online || q.way === 'turn') out.push({ rows: q.frames[online ? Math.floor(t * q.every + s) % q.frames.length : 0]!, x: q.x, y: top + q.y }); continue; }
    if (online) for (let i = 0; i < q.n; i++) { const a = (t * 0.45 + i / q.n + s) % 1, y = top + q.y - Math.round(a * q.h); if (y >= 0) out.push({ rows: [q.puff[Math.floor(a * q.puff.length)]!], x: q.x + Math.round(a * q.dx), y }); }   // it stays inside the box
  }
  return out;
}
export function setFleet(f: Fleet | null): void { // the background changed: every picture of a machine changes with it
  if (f === fleet) return; fleet = f;
  for (const [el, v] of live) { name(el, v.m); paint(el, still() ? 0 : clock()); }
}

let worn = 'sea';
export function wear(id: string): void { // for a window, which is a page of its own and hears from the desk which world it shows
  worn = id; if (id === 'sea') setFleet(null); else void import('./world/worlds/fleets.ts').then(({ FLEETS }) => { if (worn === id) setFleet((FLEETS as Record<string, Fleet>)[id] ?? null); }, () => { /* the ships stay */ });
}

// Draws hull + life with its top-left (the top of the sky) at x, y; g = size of one art pixel. Offline is drawn dim.
export function drawVessel(c: CanvasRenderingContext2D, m: Machine, t: number, x: number, y: number, g: number, tone: string): void {
  const role = roleOf(m), on = m.online !== false, a = c.globalAlpha;
  if (!on) c.globalAlpha = a * 0.45;
  if (fleet) {
    const h = fleet.hulls[role]; colours(c, h.rows, fleet.pal, tone, x, y + headOf(role) * g, g);
    for (const q of movesAt(h, hash(m.id), t, on)) colours(c, q.rows, fleet.pal, tone, x + q.x * g, y + q.y * g, g);
    c.globalAlpha = a; return;
  }
  const life = lifeAt(role, hash(m.id), t, on);
  fill(c, SPRITES[role], x, y + (SKY + life.bob) * g, g);
  c.fillStyle = tone;   // the load light, on the hull's waterline
  c.fillRect(x + 3 * g, y + (SKY + life.bob + VH - 3) * g, g, g);
  for (const p of life.parts) {
    const frames = PART[p.k];
    if (frames) fill(c, frames[p.f % frames.length]!, x + p.x * g, y + (p.y + (p.k === 'bird' ? 0 : life.bob)) * g, g);
  }
  c.globalAlpha = a;
}

export const clock = (): number => performance.now() / 1000;   // the one clock: sea, sidebar and Estate all pass clock()

// ---- the shared loop
const still = () => stillQuery.matches;   // Reduce motion, or low power (still.ts)
const live = new Map<HTMLCanvasElement, { m: Machine; tone: string }>();
let raf = 0, shown = -1, wired = false;
const name = (el: HTMLCanvasElement, m: Machine) => el.setAttribute('aria-label', `${m.id}, ${wordOf(m)}`);
const paint = (el: HTMLCanvasElement, t: number) => {
  const v = live.get(el), c = el.getContext('2d');
  if (!v || !c) return;
  c.clearRect(0, 0, el.width, el.height);
  drawVessel(c, v.m, t, 0, 0, 1, v.tone);
};
function loop(ms: number) {
  raf = 0;
  const f = Math.floor(ms / 125);
  if (f !== shown) {
    shown = f;
    const t = clock();
    for (const el of live.keys()) if (el.isConnected) paint(el, t); else live.delete(el);
  }
  kick();
}
function kick() { if (!raf && live.size && !document.hidden && !still()) raf = requestAnimationFrame(loop); }

export function setVessel(el: HTMLCanvasElement, m: Machine, tone: string): void {
  live.set(el, { m, tone });
  name(el, m);
  paint(el, still() ? 0 : clock());
  kick();
}

export function vesselEl(m: Machine, tone: string): HTMLCanvasElement {
  if (!wired) {
    wired = true;
    document.addEventListener('visibilitychange', kick);
    stillQuery.addEventListener('change', () => { for (const el of live.keys()) paint(el, still() ? 0 : clock()); kick(); });
  }
  if (live.size > 256) for (const el of live.keys()) if (!el.isConnected) live.delete(el);   // under reduced motion no frame runs to drop them
  const el = document.createElement('canvas');
  el.width = VW; el.height = VH + SKY;
  el.className = 'vessel';
  el.setAttribute('role', 'img');
  setVessel(el, m, tone);
  return el;
}
