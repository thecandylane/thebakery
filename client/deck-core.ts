// A deck: a row of slides. It is a board (board-core.ts) with a little more: each shape says which slide it is on, a slide is a shape too, with its notes as its text, and one more says what look the deck has. So two windows, a chat's change, versions and undo go as on a board.
// The desk (desk/slides.ts), the window, the phone and the files share this. A slide is 1280 wide and 720 high; a size of 4 there is one of 3 points on paper.
import { ALL_POINTS, around, Boards, boxOf, cleanShape, finder, framed, full, highOf, INK, MOST, newId, num, order, PATHY, rowsOf, sorted, thin, thinOf, widthOf } from './board-core.ts';
import type { Face, Part, Shape, Thin, Worn } from './board-core.ts';
import { esc, shapeSvg } from './board-draw.ts';
import type { Href } from './board-draw.ts';

export const W = 1280, H = 720, SLIDES = 300, DECK = 'deck', SIZES = [18, 22, 28, 36, 48, 64, 96, 160];

// ---- the looks. A colour of a shape that goes by a name (@accent, @quiet, @soft, and INK, which is the one of the words) is another with another look.
interface Ground { ground: string; ink: string; quiet: string; accent: string; soft: string }
export interface Look extends Ground { label: string; title: Face; heavy: boolean; front: Ground }   // front: a slide that opens, or says one thing; heavy: titles are bold
export const LOOKS: Record<string, Look> = {
  plain: { label: 'Plain', title: 'sans', heavy: true, ground: '#ffffff', ink: '#1b1b1b', quiet: '#5f6368', accent: '#1967d2', soft: '#e8eef7', front: { ground: '#ffffff', ink: '#1b1b1b', quiet: '#5f6368', accent: '#1967d2', soft: '#e8eef7' } },
  paper: { label: 'Paper', title: 'serif', heavy: false, ground: '#fbf7ef', ink: '#2b2118', quiet: '#75624e', accent: '#a63d1f', soft: '#f0e5d2', front: { ground: '#3a2a1e', ink: '#fbf7ef', quiet: '#d3bfa6', accent: '#f0a66b', soft: '#54402f' } },
  night: { label: 'Night', title: 'sans', heavy: true, ground: '#15181d', ink: '#f3f4f6', quiet: '#a3abb8', accent: '#7cc4ff', soft: '#2a313c', front: { ground: '#0b0d10', ink: '#ffffff', quiet: '#a3abb8', accent: '#7cc4ff', soft: '#2a313c' } },
  forest: { label: 'Forest', title: 'sans', heavy: true, ground: '#ffffff', ink: '#1c2a20', quiet: '#566a5c', accent: '#2c7a4b', soft: '#e2efe6', front: { ground: '#1f4d36', ink: '#ffffff', quiet: '#bcd6c6', accent: '#a7e0bb', soft: '#326549' } },
  sea: { label: 'Sea', title: 'sans', heavy: true, ground: '#ffffff', ink: '#14213d', quiet: '#53607a', accent: '#0b6fa8', soft: '#e0edf6', front: { ground: '#123a66', ink: '#ffffff', quiet: '#bcd0e6', accent: '#8fd0ff', soft: '#27527f' } },
  berry: { label: 'Berry', title: 'serif', heavy: true, ground: '#ffffff', ink: '#2c1a24', quiet: '#775c69', accent: '#a12f5f', soft: '#f6e5ec', front: { ground: '#6d2e46', ink: '#ffffff', quiet: '#ecced9', accent: '#ffc2d6', soft: '#87465f' } },
};
export const lookOf = (shapes: Iterable<Shape>): string => { for (const s of shapes) if (s.k === 'deck') return Object.hasOwn(LOOKS, s.lay) ? s.lay : 'plain'; return 'plain'; };

// ---- the layouts: which places a slide has, and how big their words are
export type Role = 'title' | 'sub' | 'points' | 'two' | 'pic' | 'cap' | 'big';
type Place = Partial<Shape> & { role: Role; x: number; y: number; w: number; h: number };
const place = (role: Role, x: number, y: number, w: number, h: number, more: Partial<Shape> = {}): Place => ({ k: role === 'pic' ? 'picture' : 'text', x, y, w, h, up: 't', ...(role === 'pic' ? { color: '' } : {}), ...more, role });
const TITLE = place('title', 80, 52, 1120, 108, { size: 48, up: 'b' }), LIST = { list: true, size: 32 };
export const LAYOUTS: Record<string, { label: string; front?: true; places: Place[] }> = {
  title: { label: 'Title', front: true, places: [place('title', 80, 180, 1120, 200, { size: 80, up: 'b' }), place('sub', 80, 404, 1120, 120, { size: 32, color: '@quiet' })] },
  points: { label: 'Title and points', places: [TITLE, place('points', 80, 192, 1120, 456, LIST)] },
  two: { label: 'Two columns', places: [TITLE, place('points', 80, 192, 540, 456, { ...LIST, size: 28 }), place('two', 660, 192, 540, 456, { ...LIST, size: 28 })] },
  picture: { label: 'Picture', places: [TITLE, place('pic', 80, 184, 1120, 420), place('cap', 80, 620, 1120, 48, { size: 22, color: '@quiet' })] },
  big: { label: 'Big number or quote', front: true, places: [place('big', 80, 130, 1120, 270, { size: 160, up: 'b' }), place('cap', 80, 424, 1120, 140, { size: 32, color: '@quiet' })] },
  empty: { label: 'Empty', places: [] },
};
export const layoutOf = (slide: Shape): string => (Object.hasOwn(LAYOUTS, slide.lay) ? slide.lay : 'empty');
export const HINT: Record<string, string> = { title: 'Title', sub: 'A line under it', points: 'Points', two: 'Points', pic: 'Picture', cap: 'A line', big: '100' };
export const STEPS: Record<string, number[]> = { title: [48, 40, 36, 32], sub: [32, 28, 24], points: [32, 28, 24, 20], two: [28, 24, 20], cap: [32, 28, 24, 22, 18], big: [160, 120, 96, 72, 56, 44, 36] };
export const groundOf = (slide: Shape, look: string): Ground => { const l = LOOKS[look] ?? LOOKS.plain!; return LAYOUTS[layoutOf(slide)]!.front ? l.front : l; };

// ---- what is on it
export const slidesOf = (shapes: Iterable<Shape>): Shape[] => sorted([...shapes].filter((s) => s.k === 'slide'));
export const shapesOn = (shapes: Iterable<Shape>, slide: string): Shape[] => sorted([...shapes].filter((s) => s.on === slide && s.k !== 'slide' && s.k !== 'deck'));
export const bySlide = (shapes: Iterable<Shape>): Map<string, Shape[]> => { const m = new Map<string, Shape[]>(); for (const s of shapes) if (s.on) { const l = m.get(s.on); if (l) l.push(s); else m.set(s.on, [s]); } for (const l of m.values()) l.sort(order); return m; };
export const nameOf = (on: readonly Shape[]): string => { const t = on.find((s) => s.role === 'title' && s.text.trim()) ?? on.find((s) => s.role === 'big' && s.text.trim()) ?? on.find((s) => s.text.trim()); return t ? t.text.replace(/\s+/g, ' ').trim().slice(0, 120) : ''; };
export function cleanDeck(v: unknown): Thin[] {
  const by = new Map<string, Shape>(); let pts = 0, slides = 0;
  for (const x of Array.isArray(v) ? v : []) { if (by.size >= MOST) break; const s = cleanShape(x, true); if (!s || by.has(s.id) || (s.k === 'deck') !== (s.id === DECK)) continue; if (s.k === 'slide' && ++slides > SLIDES) continue; if ((pts += s.pts.length) <= ALL_POINTS) by.set(s.id, s); }
  const out: Thin[] = []; for (const s of by.values()) if (s.k === 'deck' ? Object.hasOwn(LOOKS, s.lay) : s.k === 'slide' || by.get(s.on)?.k === 'slide') out.push(thin(s)); return out.sort(order);   // what was on a slide that is gone goes with it
}
export const clean = (x: unknown): Part[] => [{ board: cleanDeck((Array.isArray(x) ? x : [])[0]?.board) }];
export const deckOf = (p: readonly unknown[]): Shape[] => thinOf(p).map(full);
export const textOf = (p: readonly unknown[]): string => thinOf(p).map((s) => s.text ?? '').filter(Boolean).join('\n');
export const slideShape = (lay: string, z: number, more: Partial<Shape> = {}): Shape => full({ id: newId(), k: 'slide', lay, z, ...more });
export const places = (lay: string, slide: string, z = 1): Shape[] => (LAYOUTS[lay] ?? LAYOUTS.empty!).places.map((p, i) => full({ id: newId(), k: 'text', on: slide, z: z + i, ...p } as Thin));
export const BLANK: Part[] = [{ board: [{ id: 's1', k: 'slide', lay: 'title', z: 1 }, ...LAYOUTS.title!.places.map((p, i) => thin(full({ id: `s1-${p.role}`, k: 'text', on: 's1', z: i + 1, ...p } as Thin)))] }];
export const isBlank = (p: readonly unknown[]): boolean => deckOf(p).every((s) => (s.k === 'slide' || s.k === 'text' || s.k === 'deck' ? !s.text.trim() : s.role === 'pic' && !s.pic));

// ---- how it looks: the shape as it is measured and drawn, with the colours and letters of the look
export function dressed(s: Shape, slide: Shape, look: string): Worn {
  const g = groundOf(slide, look), l = LOOKS[look] ?? LOOKS.plain!, hue = (c: string) => (c === INK ? g.ink : c[0] === '@' ? g[c.slice(1) as 'accent' | 'quiet' | 'soft'] ?? g.ink : c), head = s.role === 'title' || s.role === 'big';
  return { ...s, color: hue(s.color), fill: hue(s.fill), bold: head ? l.heavy : s.bold, wear: { face: head ? l.title : 'sans', ink: g.ink, ground: g.ground, dot: g.accent } };
}
export const empty = (s: Shape): boolean => !!s.role && (s.k === 'picture' ? !s.pic : !s.text.trim());
// What does not fit: words that need more room than they have, and words that leave the page.
export function runsOver(s: Worn, find: (id: string) => Shape | undefined): boolean {
  if (empty(s) || (!s.text && s.k !== 'picture')) return false;
  if (framed(s)) { const l = rowsOf(s); if (highOf(s, l) > s.h + 1 || l.some((r) => r.x + widthOf(r.t, s.size, s.wear?.face, s.bold) > s.w + 1)) return true; }
  const b = boxOf(s, find); if (s.k === 'picture') return b.x >= W || b.y >= H || b.x + b.w <= 0 || b.y + b.h <= 0; return b.x < -1 || b.y < -1 || b.x + b.w > W + 1 || b.y + b.h > H + 1;
}
export const overOn = (slide: Shape, on: readonly Shape[], look: string): Shape[] => { const l = on.map((s) => dressed(s, slide, look)), find = finder(l); return l.filter((s) => runsOver(s, find)).map((s) => on.find((o) => o.id === s.id)!); };
// The biggest letters its place has room for.
export function sizedFor(s: Shape, slide: Shape, look: string, most = Infinity): Shape {
  const at = Math.min(most, LAYOUTS[layoutOf(slide)]!.places.find((p) => p.role === s.role)?.size ?? most), all = [...new Set([...(Number.isFinite(at) ? [at] : []), ...(STEPS[s.role] ?? SIZES.toReversed()).filter((n) => n < at)])];
  for (const size of all) { const t = { ...s, size }; if (!runsOver(dressed(t, slide, look), () => undefined)) return t; } return { ...s, size: all.at(-1) ?? s.size };
}
export function slideInner(slide: Shape, on: readonly Shape[], look: string, href: Href): string { const l = on.map((s) => dressed(s, slide, look)), find = finder(l); return `<rect x="0" y="0" width="${W}" height="${H}" fill="${groundOf(slide, look).ground}"/>${l.map((s) => shapeSvg(s, find, href)).join('')}`; }
export const slideSvg = (slide: Shape, on: readonly Shape[], look: string, href: Href, size = ''): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"${size || ` width="${W}" height="${H}"`}>${slideInner(slide, on, look, href)}</svg>`;
// More slides in one picture, each with its number: what a chat looks over.
export function sheetSvg(l: readonly { slide: Shape; on: readonly Shape[]; n: number }[], look: string, href: Href): { svg: string; w: number; h: number } {
  const cols = l.length < 2 ? 1 : l.length < 5 ? 2 : l.length < 10 ? 3 : 4, gap = 24, foot = 52, w = cols * (W + gap) + gap, h = Math.ceil(l.length / cols) * (H + foot + gap) + gap;
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#8a8f98"/>${l.map(({ slide, on, n }, i) => { const x = gap + (i % cols) * (W + gap), y = gap + Math.floor(i / cols) * (H + foot + gap); return `<svg x="${x}" y="${y}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${slideInner(slide, on, look, href)}</svg><text x="${x}" y="${y + H + 40}" font-family="Helvetica, Arimo, sans-serif" font-size="36" fill="#ffffff">${esc(`${n}${slide.hide ? ' hidden' : ''}`)}</text>`; }).join('')}</svg>` };
}

// ---- changing the slides themselves: each gives the change, as a board's is given
export type Sets = [string, Partial<Shape> | null][];
// Another layout: what stands in a place goes to the one most like it, a place nobody filled goes, and what finds none stays where it is.
const KIN: Record<string, string[]> = { title: ['title', 'big'], big: ['big', 'title'], sub: ['sub', 'cap', 'points'], points: ['points', 'sub', 'cap'], two: ['two'], cap: ['cap', 'sub', 'points'], pic: ['pic'] };
export function relaid(slide: Shape, on: readonly Shape[], lay: string): Sets {
  const sets: Sets = [[slide.id, { lay }]], old = on.filter((s) => s.role), used = new Set<string>(), fresh = places(lay, slide.id);
  for (const p of fresh) { const s = (KIN[p.role] ?? []).flatMap((r) => old.filter((o) => o.role === r && !used.has(o.id) && !empty(o)))[0]; if (!s) continue; used.add(s.id); const { id: _i, k: _k, text: _t, pic: _p, on: _o, z: _z, ...at } = p; sets.push([s.id, s.k === 'picture' ? { role: p.role, ...within(p, s.w / s.h) } : { ...at, text: p.list ? s.text : s.text.replace(/^\t+/gm, '') }]); p.id = ''; }
  for (const s of old) if (!used.has(s.id)) { if (empty(s)) sets.push([s.id, null]); else sets.push([s.id, { role: '', ...(s.k === 'text' ? { wide: true } : {}) }]); } for (const p of fresh) if (p.id) sets.push([p.id, thin(p)]); return sets;
}
// A picture in a place: as big as it goes there, whole, in its middle.
export const within = (p: { x: number; y: number; w: number; h: number }, form: number): { x: number; y: number; w: number; h: number } => { const w = Math.min(p.w, p.h * form), h = w / form; return { x: num(p.x + (p.w - w) / 2), y: num(p.y + (p.h - h) / 2), w: num(w), h: num(h) }; };
// The slide once more, with names of its own.
export function twin(slide: Shape, on: readonly Shape[], z: number): { slide: Shape; on: Shape[] } {
  const to = { ...slide, id: newId(), z }, ids = new Map(on.map((s) => [s.id, newId()])), groups = new Map<string, string>(), end = (e: Shape['from']) => (e && ids.has(e.id) ? { ...e, id: ids.get(e.id)! } : null);
  return { slide: to, on: on.map((s) => { if (s.group && !groups.has(s.group)) groups.set(s.group, newId()); return { ...s, id: ids.get(s.id)!, on: to.id, group: groups.get(s.group) ?? '', from: end(s.from), to: end(s.to) }; }) };
}
// The places of the slides that are moved: between those they go between. at: before which of the others, their number is the end.
export function moved(slides: readonly Shape[], ids: ReadonlySet<string>, at: number): Sets {
  const rest = slides.filter((s) => !ids.has(s.id)), go = slides.filter((s) => ids.has(s.id)), low = rest[at - 1]?.z, high = rest[at]?.z, a = low ?? (high ?? 1) - go.length - 1, b = high ?? a + go.length + 1;
  if (b - a < 1e-6 * go.length) return [...rest.slice(0, at), ...go, ...rest.slice(at)].map((s, i): [string, Partial<Shape>] => [s.id, { z: i + 1 }]);   // no room between them any more: all are numbered anew
  return go.map((s, i) => [s.id, { z: a + (b - a) * (i + 1) / (go.length + 1) }]);
}
export const without = (shapes: Iterable<Shape>, ids: ReadonlySet<string>): Sets => [...shapes].filter((s) => ids.has(s.id) || ids.has(s.on)).map((s) => [s.id, null]);
export { around, Boards, PATHY };
