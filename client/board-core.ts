// A board: its shapes, and what a change of it is. The desk (desk/boards.ts), the window, the pane and the phone share this. A slide is a board with a page round it (deck-core.ts). How a shape looks is board-draw.ts, where shapes go by themselves is board-lay.ts, .excalidraw files are board-file.ts.
import { PIC } from './docs-core.ts';
import { listOf } from './list-core.ts';

export type Kind = 'box' | 'round' | 'diamond' | 'ellipse' | 'note' | 'text' | 'picture' | 'line' | 'arrow' | 'pen' | 'slide' | 'deck';   // the last two only in a deck: a slide itself, with its notes as its text, and what is the same for all slides
export type Pt = [number, number];
export interface End { id: string; at?: Pt }   // the shape an arrow holds on to; at: where on it, as shares of its width and height (none: its middle)
export interface Shape {
  id: string; k: Kind; x: number; y: number; w: number; h: number; z: number;   // z: what lies over what
  text: string; size: number; align: '' | 'l' | 'c' | 'r'; wide: boolean;   // wide: a text whose width the owner pulled; else it is as wide as its words
  bold: boolean; list: boolean; up: '' | 't' | 'b';   // list: each line is a point, a tab before it puts it one level in; up: the words stand at the top or the bottom, else in the middle
  on: string; role: string; lay: string; hide: boolean;   // only in a deck: the slide it is on; what it is there (a title, points), and then a text keeps its size and words may run over; of a slide its layout, of the deck its look
  color: string; fill: string; line: number; dash: '' | 'dash' | 'dot'; dim: number;   // colours are #rrggbb or none; dim: 100 is solid
  turn: number; group: string; link: string; pic: string;
  pts: Pt[]; from: End | null; to: End | null; ends: '' | 'end' | 'start' | 'both'; bend: '' | 'curve' | 'corner';   // of lines, arrows and the pen: points from x, y on, the first is 0, 0
}
export type Face = 'sans' | 'serif';
export interface Wear { face: Face; ink: string; ground: string; dot: string }   // what the look of a deck gives a shape while it is measured and drawn. It is never kept
export type Worn = Shape & { wear?: Wear };
export type Thin = Pick<Shape, 'id' | 'k'> & Partial<Shape>;   // as it is kept: what is as usual is left out
export type Patch = Partial<Shape>;
export type Part = { board: Thin[] } | { set: [string, Patch | null][] };   // a patch with k is the whole shape anew, null takes it away

export const MOST = 5000, WORDS = 10000, POINTS = 4000, ALL_POINTS = 300000, FAR = 1e6;
export const KINDS: Kind[] = ['box', 'round', 'diamond', 'ellipse', 'note', 'text', 'picture', 'line', 'arrow', 'pen'], PATHY = new Set<Kind>(['line', 'arrow', 'pen']);
export const INK = '#1b1b1b', NOTE = '#fff475', SIZES = [16, 20, 28, 36], LINES = [1, 2, 4], ID = /^[A-Za-z0-9][\w.>-]{0,79}$/;
const USUAL: Omit<Shape, 'id' | 'k'> = { x: 0, y: 0, w: 0, h: 0, z: 0, text: '', size: 20, align: '', wide: false, bold: false, list: false, up: '', on: '', role: '', lay: '', hide: false, color: INK, fill: '', line: 2, dash: '', dim: 100, turn: 0, group: '', link: '', pic: '', pts: [], from: null, to: null, ends: '', bend: '' };
const LIST = listOf<Shape>('board', 'z', USUAL), { KEYS } = LIST;
export const { full, thin, order, thinOf, between, patched, others } = LIST;
// A change of a board: list-core.ts.
export const Boards = LIST.List;
export type Boards = InstanceType<typeof LIST.List>;

// ---- what comes from outside: a file, a chat, another window
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []), one = <T>(l: readonly T[], v: unknown, or: T): T => (l.includes(v as T) ? v as T : or);
export const num = (v: unknown, or = 0, least = -FAR, most = FAR): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(least, Math.round(v * 100) / 100)) || 0 : or);
export const hue = (v: unknown, or = ''): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : or);
// Only pages of the web: anything else in a link (javascript:, file:, data:) is dropped.
export const linkOf = (v: unknown): string => { if (typeof v !== 'string' || v.length > 2000) return ''; try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
const words = (v: unknown): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\ufffe\uffff]/g, '').toWellFormed().slice(0, WORDS) : '');
const endOf = (v: any): End | null => { if (typeof v?.id !== 'string' || !ID.test(v.id)) return null; const at = arr(v.at); return { id: v.id, ...(at.length === 2 ? { at: [num(at[0], 0.5, 0, 1), num(at[1], 0.5, 0, 1)] as Pt } : {}) }; };
const short = (v: unknown): string => (typeof v === 'string' && /^[a-z][a-z0-9]{0,19}$/.test(v) ? v : '');
// A colour of the look, by its name: it goes along when the deck gets another look.
export const TINTS = ['@accent', '@quiet', '@soft'], tint = (v: unknown, or = ''): string => (TINTS.includes(v as string) ? v as string : hue(v, or));
const FIELD: { [K in keyof typeof USUAL]: (v: any, k: Kind) => Shape[K] } = {
  x: (v) => num(v), y: (v) => num(v), w: (v, k) => (PATHY.has(k) ? 0 : num(v, 0, 0)), h: (v, k) => (PATHY.has(k) ? 0 : num(v, 0, 0)), z: (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1e12, Math.min(1e12, v)) || 0 : 0),
  text: (v, k) => (k === 'pen' || k === 'picture' ? '' : words(v)), size: (v) => num(v, 20, 6, 400), align: (v) => one(['', 'l', 'c', 'r'] as const, v, ''), wide: (v) => v === true, bold: (v) => v === true, list: (v) => v === true, up: (v) => one(['', 't', 'b'] as const, v, ''),
  on: (v) => (typeof v === 'string' && ID.test(v) ? v : ''), role: short, lay: short, hide: (v) => v === true,
  color: (v) => (v === undefined ? INK : tint(v)), fill: (v) => tint(v), line: (v) => num(v, 2, 0.5, 40), dash: (v) => one(['', 'dash', 'dot'] as const, v, ''), dim: (v) => num(v, 100, 0, 100),
  turn: (v) => ((num(v) % 360) + 360) % 360, group: (v) => (typeof v === 'string' && ID.test(v) ? v : ''), link: (v) => linkOf(v), pic: (v, k) => (k === 'picture' && typeof v === 'string' && PIC.test(v) ? v : ''),
  pts: (v, k) => (PATHY.has(k) ? arr(v).slice(0, POINTS).map((p): Pt => [num(p?.[0]), num(p?.[1])]) : []), from: (v, k) => (k === 'arrow' ? endOf(v) : null), to: (v, k) => (k === 'arrow' ? endOf(v) : null),
  ends: (v, k) => (k === 'arrow' ? one(['', 'end', 'start', 'both'] as const, v, '') : ''), bend: (v) => one(['', 'curve', 'corner'] as const, v, ''),
};
export function cleanShape(v: any, deck = false): Shape | null {
  if (typeof v?.id !== 'string' || !ID.test(v.id) || !(KINDS.includes(v.k) || (deck && (v.k === 'slide' || v.k === 'deck')))) return null;
  const s = { id: v.id, k: v.k, ...Object.fromEntries(KEYS.map((k) => [k, (FIELD[k] as (v: any, k: Kind) => unknown)(v[k] === undefined ? USUAL[k] : v[k], v.k)])) } as unknown as Shape;
  if (!deck) { s.on = s.role = s.lay = ''; s.hide = false; if (s.color[0] === '@') s.color = INK; if (s.fill[0] === '@') s.fill = ''; }
  return PATHY.has(s.k) && s.pts.length < 2 ? null : s;
}
export const sorted = (l: Iterable<Shape>): Shape[] => [...l].sort(order);
export function cleanBoard(v: unknown): Thin[] {
  const by = new Map<string, Thin>(); let pts = 0;
  for (const x of arr(v)) { if (by.size >= MOST) break; const s = cleanShape(x); if (s && !by.has(s.id) && (pts += s.pts.length) <= ALL_POINTS) by.set(s.id, thin(s)); }
  return [...by.values()].sort(order);
}
export const shapesOf = (p: readonly unknown[]): Shape[] => thinOf(p).map(full);
export const clean = (x: unknown): Part[] => [{ board: cleanBoard(arr(x)[0]?.board) }];
export const wordsOf = (p: readonly unknown[]): string => thinOf(p).map((s) => s.text ?? '').filter(Boolean).join('\n');

// ---- how wide words are. The same on the desk, in the window and on the phone, so a line breaks at the same word everywhere: the widths of Helvetica, which Arial, Arimo and Liberation Sans share, and for the titles of some decks those of Georgia, which Gelasio shares.
export const FONT = 'Helvetica, Arial, Arimo, "Liberation Sans", sans-serif', HIGH = 1.25, FONTS: Record<Face, string> = { sans: FONT, serif: 'Georgia, Gelasio, "Liberation Serif", serif' };
const W = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
// Helvetica bold, Georgia, Georgia bold.
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const SERIF = [241, 331, 412, 643, 610, 817, 710, 215, 375, 375, 472, 643, 270, 374, 270, 469, 614, 430, 559, 552, 565, 528, 566, 502, 596, 566, 312, 312, 643, 643, 643, 479, 929, 671, 654, 642, 749, 653, 599, 725, 815, 390, 518, 694, 604, 927, 767, 744, 610, 744, 702, 561, 619, 756, 667, 976, 710, 615, 602, 375, 469, 375, 643, 643, 500, 504, 560, 454, 574, 483, 325, 509, 582, 293, 292, 536, 286, 881, 591, 539, 571, 560, 410, 432, 345, 575, 497, 737, 505, 492, 444, 430, 375, 430, 643];
const SERIF_BOLD = [254, 376, 510, 703, 641, 879, 799, 269, 447, 447, 482, 703, 328, 379, 328, 472, 701, 490, 626, 625, 649, 599, 648, 554, 676, 648, 367, 367, 703, 703, 703, 548, 967, 758, 757, 715, 834, 721, 671, 807, 913, 446, 595, 817, 686, 1023, 839, 820, 701, 820, 797, 649, 684, 833, 762, 1126, 809, 732, 689, 447, 472, 447, 703, 703, 500, 596, 646, 531, 663, 572, 393, 577, 680, 354, 346, 632, 344, 1016, 690, 636, 658, 648, 520, 513, 397, 677, 567, 863, 588, 562, 525, 500, 388, 500, 703];
const TABLE = (face: Face, bold: boolean) => (face === 'serif' ? (bold ? SERIF_BOLD : SERIF) : bold ? BOLD : W);
const letter = (c: string, T: number[]): number => { const n = c.codePointAt(0)!; if (n < 127) return T[n - 32] ?? 0; const b = c.normalize('NFD').codePointAt(0)!; if (b < 127) return T[b - 32] ?? 556; if (/\p{M}/u.test(c)) return 0; return n >= 0x1100 && (n <= 0x11ff || (n >= 0x2e80 && n <= 0xd7ff) || (n >= 0xf900 && n <= 0xfaff) || (n >= 0xff00 && n <= 0xff60) || n >= 0x1f000) ? 1000 : 610; };
export const widthOf = (t: string, size: number, face: Face = 'sans', bold = false, track = 0): number => { const T = TABLE(face, bold); let n = 0, all = 0; for (const c of t) { n += letter(c, T); all++; } return n * size / 1000 + all * track; };   // track: what stands between the letters, and behind the last one, as in a browser
export function wrap(text: string, width: number, size: number, face: Face = 'sans', bold = false, track = 0): string[] {
  const out: string[] = [], widthOf_ = (t: string) => widthOf(t, size, face, bold, track);
  for (const par of text.split('\n')) {
    let line = '';
    for (const w of par.split(/(?<= )(?=\S)/)) {   // a word keeps the blanks behind it, which may hang over
      if (line && widthOf_(line + w.trimEnd()) > width) { out.push(line.trimEnd()); line = ''; }
      if (widthOf_(w.trimEnd()) <= width) { line += w; continue; }
      for (const c of w) { if (line && widthOf_(line + c) > width) { out.push(line); line = ''; } line += c; }
    }
    out.push(line.trimEnd());
  }
  return out;
}
// The room for words in a shape, and how its lines break in it.
const SHARE: Partial<Record<Kind, number>> = { diamond: 0.5, ellipse: 0.71 }, PAD = 10;
export const roomOf = (s: Shape): number => (s.k === 'text' ? (s.wide || s.role ? Math.max(s.w, 10) : Infinity) : PATHY.has(s.k) ? 200 : Math.max(10, s.w * (SHARE[s.k] ?? 1) - 2 * PAD));
// The lines of its words, each with where it stands from the first one's top left. dot: the level of a point, on its first line, else -1.
export interface Row { t: string; x: number; y: number; dot: number }
const IN = 1.1, GAP = 0.45, DEEP = 3;
export const levelOf = (line: string): number => Math.min(DEEP, /^\t*/.exec(line)![0].length);
export function rowsOf(s: Worn): Row[] {
  if (!s.text) return []; const room = roomOf(s) + 0.5, face = s.wear?.face; if (!s.list) return wrap(s.text, room, s.size, face, s.bold).map((t, i) => ({ t, x: 0, y: i * s.size * HIGH, dot: -1 }));
  const out: Row[] = []; let y = 0; for (const par of s.text.split('\n')) { const l = levelOf(par), x = (l + 1) * IN * s.size, t = par.replace(/^\t+/, ''); wrap(t, room - x, s.size, face, s.bold).forEach((w, i) => { out.push({ t: w, x, y, dot: i || !t ? -1 : l }); y += s.size * HIGH; }); y += GAP * s.size; } return out;
}
export const linesOf = (s: Worn): string[] => rowsOf(s).map((r) => r.t);
export const highOf = (s: Worn, l = rowsOf(s)): number => (l.length ? l.at(-1)!.y : 0) + s.size * HIGH;
// A text with a place of its own on a slide keeps its size.
export const framed = (s: Shape): boolean => s.k === 'text' && !!s.role;
// As high as its words need, when they need more than it has. A text is just as big as its words.
export function grown<T extends Worn>(s: T): T {
  if (PATHY.has(s.k) || s.k === 'picture' || framed(s)) return s; const l = rowsOf(s), high = highOf(s, l);
  if (s.k === 'text') return { ...s, w: s.wide ? s.w : num(Math.max(4, ...l.map((r) => r.x + widthOf(r.t, s.size, s.wear?.face, s.bold)))), h: num(high) };
  const need = (high + PAD) / (SHARE[s.k] ?? 1); return s.text && need > s.h ? { ...s, h: Math.ceil(need) } : s;
}

// ---- where things are
export interface Box { x: number; y: number; w: number; h: number }
const mid = (s: Box): Pt => [s.x + s.w / 2, s.y + s.h / 2];
export const spin = ([x, y]: Pt, [cx, cy]: Pt, deg: number): Pt => { if (!deg) return [x, y]; const a = deg * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), dx = x - cx, dy = y - cy; return [cx + dx * c - dy * n, cy + dx * n + dy * c]; };
export function inside(s: Shape, p: Pt, pad = 0): boolean {
  const c = mid(s), q = spin(p, c, -s.turn), dx = Math.abs(q[0] - c[0]), dy = Math.abs(q[1] - c[1]), a = s.w / 2 + pad, b = s.h / 2 + pad; if (a <= 0 || b <= 0) return false;
  return s.k === 'ellipse' ? (dx / a) ** 2 + (dy / b) ** 2 <= 1 : s.k === 'diamond' ? dx / a + dy / b <= 1 : dx <= a && dy <= b;
}
export const joinable = (s: Shape | undefined): s is Shape => !!s && !PATHY.has(s.k);
export type Find = (id: string) => Shape | undefined;
export const finder = (l: Iterable<Shape>): Find => { const m = new Map<string, Shape>(); for (const s of l) m.set(s.id, s); return (id) => m.get(id); };
const aim = (s: Shape, e: End): Pt => { const c = mid(s); let p: Pt = e.at ? spin([s.x + s.w * e.at[0], s.y + s.h * e.at[1]], c, s.turn) : c; for (let i = 0; i < 40 && !inside(s, p); i++) p = [p[0] + (c[0] - p[0]) * 0.1, p[1] + (c[1] - p[1]) * 0.1]; return p; };
// Where the way from p to a place in the shape meets its edge, a little before it.
function edge(s: Shape, p: Pt, to: Pt, gap: number): Pt { if (inside(s, p, gap)) return to; let a = 0, b = 1; for (let i = 0; i < 24; i++) { const t = (a + b) / 2; if (inside(s, [p[0] + (to[0] - p[0]) * t, p[1] + (to[1] - p[1]) * t], gap)) b = t; else a = t; } return [p[0] + (to[0] - p[0]) * a, p[1] + (to[1] - p[1]) * a]; }
// The points a line runs through now. An arrow that holds on to a shape goes where that shape is, whoever moved it.
export function route(s: Shape, find: Find): Pt[] {
  const p = s.pts.map(([x, y]): Pt => [s.x + x, s.y + y]); if (s.k !== 'arrow' || (!s.from && !s.to)) return p;
  const f = s.from && find(s.from.id), t = s.to && find(s.to.id), a = joinable(f ?? undefined) ? f as Shape : null, b = joinable(t ?? undefined) ? t as Shape : null, gap = 2 + s.line, n = p.length - 1;
  if (a) p[0] = aim(a, s.from!); if (b) p[n] = aim(b, s.to!);
  if (s.bend === 'corner' && n === 1) return corner(p[0]!, p[1]!, a, b, gap);
  const first = p[1]!, last = p[n - 1]!; if (a) p[0] = edge(a, first, p[0]!, gap); if (b) p[n] = edge(b, last, p[n]!, gap); return p;
}
// With corners: out of one side, across in the middle, in on the other side.
function corner(p: Pt, q: Pt, a: Shape | null, b: Shape | null, gap: number): Pt[] {
  const A = a ?? { x: p[0], y: p[1], w: 0, h: 0 }, B = b ?? { x: q[0], y: q[1], w: 0, h: 0 }, dx = Math.max(B.x - A.x - A.w, A.x - B.x - B.w), dy = Math.max(B.y - A.y - A.h, A.y - B.y - B.h), up = dy >= dx, i = up ? 1 : 0, j = 1 - i;
  const at = (v: number, w: number): Pt => (up ? [w, v] : [v, w]), m = (p[i]! + q[i]!) / 2, edgeOf = (s: Shape | null, c: Pt, to: number) => (s ? edge(s, at(to, c[j]!), c, gap) : c), half = dx > 0 || dy > 0 ? (up ? (B.y > A.y ? A.y + A.h + B.y : B.y + B.h + A.y) : (B.x > A.x ? A.x + A.w + B.x : B.x + B.w + A.x)) / 2 : m;
  if (Math.abs(p[j]! - q[j]!) < 1) return [edgeOf(a, p, half), edgeOf(b, q, half)];
  return [edgeOf(a, p, half), at(half, p[j]!), at(half, q[j]!), edgeOf(b, q, half)];
}
export function boxOf(s: Shape, find: Find): Box {
  if (!PATHY.has(s.k) && !s.turn) return { x: s.x, y: s.y, w: s.w, h: s.h };
  const c = mid(s), p = PATHY.has(s.k) ? route(s, find) : ([[s.x, s.y], [s.x + s.w, s.y], [s.x, s.y + s.h], [s.x + s.w, s.y + s.h]] as Pt[]).map((q) => spin(q, c, s.turn));
  let x = Infinity, y = Infinity, x2 = -Infinity, y2 = -Infinity; for (const [a, b] of p) { x = Math.min(x, a); y = Math.min(y, b); x2 = Math.max(x2, a); y2 = Math.max(y2, b); } return { x, y, w: x2 - x, h: y2 - y };
}
export function around(l: Iterable<Shape>, find: Find): Box | null { let r: Box | null = null; for (const s of l) { const b = boxOf(s, find); if (!r) r = b; else { const x = Math.min(r.x, b.x), y = Math.min(r.y, b.y); r = { x, y, w: Math.max(r.x + r.w, b.x + b.w) - x, h: Math.max(r.y + r.h, b.y + b.h) - y }; } } return r; }
// Shapes go: an arrow that held on to one stays where it is, and holds on no more.
export function dropped(all: readonly Shape[], gone: ReadonlySet<string>): [string, Patch | null][] {
  const find = finder(all), out: [string, Patch | null][] = [...gone].filter((id) => find(id)).map((id) => [id, null]);
  for (const s of all) if (!gone.has(s.id) && ((s.from && gone.has(s.from.id)) || (s.to && gone.has(s.to.id)))) out.push([s.id, { ...laidOut(route({ ...s, bend: s.bend === 'corner' ? '' : s.bend }, find)), ...(s.from && gone.has(s.from.id) ? { from: null } : {}), ...(s.to && gone.has(s.to.id) ? { to: null } : {}) }]);
  return out;
}
export const laidOut = (p: readonly Pt[]): Pick<Shape, 'x' | 'y' | 'pts'> => { const x = num(p[0]![0]), y = num(p[0]![1]); return { x, y, pts: p.map(([a, b]): Pt => [num(a - x), num(b - y)]) }; };
export const newId = (): string => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
export const topOf = (l: Iterable<Shape>): number => { let z = 0; for (const s of l) z = Math.max(z, s.z); return Math.floor(z) + 1; };
