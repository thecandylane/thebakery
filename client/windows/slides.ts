// The Slides window. The list, the files, the versions and the saving are papers.ts, which Docs, Sheets, Data and the Whiteboard have too; the slide one edits is a board with a page round it (board-edit.ts), what a deck is made of is deck-core.ts, the talk is deck-play.ts, the desk's side is desk/slides.ts. Here is what stands around it: the slides at the side, the tools, the looks and layouts, the notes, what does not fit.
import { between, Boards, finder, INK, PATHY, shapesOf, sorted, thin } from '../board-core.ts';
import type { Part as Whole, Shape } from '../board-core.ts';
import { boardEditor } from '../board-edit.ts';
import type { BoardEditor, Mark, Style, Tool } from '../board-edit.ts';
import { bySlide, clean, DECK, dressed, empty, groundOf, H, HINT, LAYOUTS, layoutOf, lookOf, LOOKS, moved, nameOf, overOn, places, relaid, runsOver, SIZES, sizedFor, SLIDES, slideShape, slidesOf, slideSvg, twin, W, within, without } from '../deck-core.ts';
import type { Sets } from '../deck-core.ts';
import { play, playing, shown } from '../deck-play.ts';
import { DECKS, keepPic, picHref } from '../deck-wire.ts';
import { laid } from '../docs-sync.ts';
import { toggleBar } from '../kit.ts';
import { openMenu } from '../menu.ts';
import type { Part, Row } from '../menu.ts';
import { $, btn, COLORS, icon, LIGHT, papers, PATHS as SHARED, small, still, swatches } from './papers.ts';
import type { Ed, Old } from './papers.ts';
import { el } from './window.ts';

let ed: BoardEditor | null = null, marks: Record<string, Mark> = {}, picked = new Set<string>(), at = 0;   // picked: the slides chosen at the side, the one that is open among them; at: where it stands
const all = (): Shape[] => [...(ed?.shapes() ?? [])], slides = (): Shape[] => slidesOf(ed?.shapes() ?? []), cur = (): Shape | undefined => ed?.find(ed.slide()), look = (): string => { const d = ed?.find(DECK); return d ? lookOf([d]) : 'plain'; }, notes = $<HTMLTextAreaElement>('notes');
const slideOf = (s: Shape): Shape => ed?.find(s.on) ?? slideShape('empty', 0);
let anchor = '';   // where a choice with Shift begins: the slide that was opened last
const went = (id: string, choice = false): void => { picked = new Set([id]); if (!choice) anchor = id; if (ed && ed.slide() !== id) ed.go(id); paint(); };
const doc = papers({
  name: 'slides', msg: 'slide', one: 'Deck', many: 'decks', wire: DECKS, clean, file: /\.pptx$/i, as: [['pdf', 'PDF'], ['pptx', 'PowerPoint']], size: (n) => `${n} ${n === 1 ? 'slide' : 'slides'}`,
  async load(): Promise<Ed> {
    ed = boardEditor($('ed'), { changed: (c) => { doc.line?.typed(c as never); paint(); }, moved: paint, said: doc.note, menu: (p) => { slideMenu($('ed'), p); }, keep: keepPic, href: picHref,
      page: { w: W, h: H, under: (id) => { const s = ed?.find(id); return s ? `<rect width="${W}" height="${H}" fill="${groundOf(s, look()).ground}" stroke="#000" stroke-opacity=".5" stroke-width="1" vector-effect="non-scaling-stroke"/>` : ''; }, dress: (s) => dressed(s, slideOf(s), look()), hint: (s) => (empty(s) ? HINT[s.role] ?? '' : ''), over: (s) => runsOver(s, (id) => ed?.find(id)), into: (s, form) => within(s, form), went, pick: () => { $('pics').click(); } } }); return ed as unknown as Ed;
  },
  opened() { picked = new Set([ed!.slide()]); cells.clear(); strip.replaceChildren(); strip.scrollTop = 0; paint(); }, took: paint, around(old) { if (!old && ed) { marks = {}; ed.look(null); } paint(); },
  see(old: Old) { const l = shapesOf(old.delta); marks = (old.delta[0] as { marks?: Record<string, Mark> }).marks ?? {}; ed!.look(l, marks); const first = slidesOf(l).find((s) => touched(s, bySlide(l).get(s.id) ?? [])); if (first) went(first.id); },
  go(at) { const id = 'ids' in at ? at.ids[0]! : ''; if (!ed!.find(id)) return null; if (ed!.slide() !== id) { if (ed!.typing()) return null; went(id); } return ed!.spot([]); }, picked: () => ({ ids: chosen().map((s) => s.id) }),
  marks(a, now) {   // what is new is green, what is other yellow, what goes red
    const was = shapesOf(now), to = shapesOf(clean(new Boards(now).compose(laid(Boards as never, a.base, a.delta, now)).ops)), had = finder(was), has = finder(to), gone = was.filter((s) => !has(s.id)), out: Record<string, Mark> = Object.create(null);
    for (const s of to) { const w = had(s.id); if (!w) out[s.id] = 'new'; else if (w.k !== s.k || between(w, s)) out[s.id] = 'other'; } for (const s of gone) out[s.id] = 'gone'; return [{ board: sorted([...to, ...gone]).map(thin), marks: out }] as unknown as Whole[];
  },
  menu: () => [{ id: 'first', label: 'Present from the start', off: !shown(all()).length, run: () => { talk(slides()[0]?.id); } }, { id: 'speaker', label: 'Present with speaker\u2019s view', off: !shown(all()).length, run: () => { talk(ed?.slide(), true); } }, '-'],
});
const touched = (s: Shape, on: readonly Shape[]): Mark | '' => marks[s.id] === 'new' || marks[s.id] === 'gone' ? marks[s.id]! : marks[DECK] || marks[s.id] || on.some((q) => marks[q.id]) ? 'other' : '';
const change = (sets: Sets, tag?: string): boolean => ed?.edit(sets as never, tag) ?? false, still_ = () => !ed || ed.fixed();

// ---- the tools
const PATHS: Record<string, string> = {
  ...SHARED, select: 'm5 3 14 8-6 2-3 6L5 3', box: 'M4 6h16v12H4z', round: 'M8 6h8a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4', diamond: 'm12 4 9 8-9 8-9-8 9-8', ellipse: 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7',
  arrow: 'M5 19 19 5M10 5h9v9', line: 'M5 19 19 5', pen: 'M3 17c4-12 7-12 8-6s4 8 10-2', text: 'M5 7V5h14v2M12 5v14M9 19h6', picture: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
  add: 'M4 7h12v10H4zM20 9v6M17 12h6', layout: 'M4 5h16v14H4zM4 10h16M12 10v9', look: 'M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3s0-3 2-3h3c2 0 3-1 3-3 0-5-4-9-9-9M8 9h.01M12 7h.01M16 9h.01M7 13h.01',
  color: 'M5 20h14M8 16l4-11 4 11M9.500 12h5', fill: 'm12 3 7 7-7 7-7-7 7-7M3 21h18', lines: 'M4 6h16M4 12h16M4 13h16M4 18h16M4 19h16M4 20h16', size: 'M3 18 7.500 6 12 18M4.500 14h6M14 18l3-8 3 8M15 15.500h4', arrange: 'M4 4h10v10H4zM10 14v6h10V10h-6', out: 'M5 12h14', in: 'M12 5v14M5 12h14',
};
const TOOLS: [Tool | 'picture', string][] = [['select', 'Select'], ['text', 'Text'], ['picture', 'Picture'], ['box', 'Box'], ['round', 'Rounded box'], ['diamond', 'Diamond'], ['ellipse', 'Ellipse'], ['arrow', 'Arrow'], ['line', 'Line'], ['pen', 'Pen']];
const bar = toggleBar<Tool | 'picture'>('Tool', 't-', TOOLS.map(([k, label]) => [k, icon(PATHS[k]!), { 'aria-label': label }]), 'select', (k) => { if (k === 'picture') { $('pics').click(); bar.set(ed?.tool() ?? 'select'); return; } ed?.setTool(k); }); bar.el.addEventListener('mousedown', (e) => { e.preventDefault(); });
$('pics').addEventListener('change', () => { const f = $<HTMLInputElement>('pics'), l = [...(f.files ?? [])]; f.value = ''; if (l.length) void ed?.picture(l); });
const gap = () => el('span', { class: 'gap' }), tool = (k: string, label: string, press: (b: HTMLElement) => void, menu = false) => el('button', { type: 'button', class: 'cb-i', 'data-t': k, 'aria-label': label, ...(menu ? { 'aria-haspopup': 'menu', 'aria-expanded': 'false' } : {}), onmousedown: (e: Event) => e.preventDefault(), onclick: (e: Event) => { press(e.currentTarget as HTMLElement); } }, icon(PATHS[k]!)) as HTMLButtonElement;
// What is marked in a menu: what the chosen shapes have, all of them that can have it; with none chosen what the next shape gets.
const HEAD = (s: Shape) => s.role === 'title' || s.role === 'big', CAN: Partial<Record<keyof Style, (s: Shape) => boolean>> = { line: (s) => !['text', 'picture'].includes(s.k), dash: (s) => !['text', 'picture'].includes(s.k), ends: (s) => s.k === 'arrow', bend: (s) => s.k === 'arrow' || s.k === 'line', size: (s) => s.k !== 'pen' && s.k !== 'picture', align: (s) => !PATHY.has(s.k) && s.k !== 'picture', bold: (s) => s.k !== 'pen' && s.k !== 'picture' && !HEAD(s), list: (s) => !PATHY.has(s.k) && s.k !== 'picture' && !HEAD(s) };
const is = <K extends keyof Style>(k: K, v: Style[K]): boolean => { const l = ed?.chosen() ?? [], can = l.filter(CAN[k] ?? (() => true)); return l.length ? can.length > 0 && can.every((s) => s[k as keyof Shape] === v) : ed?.style()[k] === v; }, none = (k: keyof Style): boolean => { const l = ed?.chosen() ?? []; return l.length > 0 && !l.some(CAN[k] ?? (() => true)); };
const back = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { f(...a); const here = still(); setTimeout(() => { if (here()) ed?.focus(); }); };   // the menu gives the keyboard back to its button first; then the keys are the slide's again
const style = back((p: Partial<Style>) => { ed?.setStyle(p); }), one = <K extends keyof Style>(k: K, v: Style[K], label: string): Row => ({ id: `${k}-${v}`, label, on: is(k, v), off: none(k), run: () => { style({ [k]: v }); } });
// The colours of the look come first, by their names: they are others when the deck gets another look.
const colors = (from: HTMLElement, label: string, k: 'color' | 'fill', more: string[]) => { const s = cur(); if (!s) return; const g = groundOf(s, look()), own: Record<string, [string, string]> = { [INK]: ['Ink', g.ink], '@accent': ['Accent', g.accent], '@quiet': ['Quiet', g.quiet], '@soft': ['Soft', g.soft] }, l = [...new Set([...Object.keys(own), ...(k === 'color' ? COLORS.slice(1, 9) : LIGHT.filter((_, i) => i < 7 || i === 11))])], now = [...l, '', ...more].find((c) => is(k, c)) ?? '?'; swatches(from, label, l, (c) => { style({ [k]: c }); }, now, own); };
const T = {
  add: tool('add', 'Add a slide', (b) => { openMenu(b, 'Add a slide', layouts('', (lay) => { add(lay); })); }, true), layout: tool('layout', 'Layout', (b) => { const s = cur(); if (s) openMenu(b, 'Layout', layouts(layoutOf(s), back((lay) => { lay_(lay); }))); }, true), look: tool('look', 'Look', (b) => { openMenu(b, 'Look', Object.entries(LOOKS).map(([k, l]): Row => ({ id: k, label: l.label, icon: lookPic(k), on: k === look(), run: back(() => { change([[DECK, { id: DECK, k: 'deck', lay: k } as Shape]]); }) }))); }, true),
  undo: tool('undo', 'Undo', back(() => { ed?.undo(); })), redo: tool('redo', 'Redo', back(() => { ed?.redo(); })), color: tool('color', 'Colour', (b) => { colors(b, 'Colour', 'color', COLORS); }, true), fill: tool('fill', 'Fill', (b) => { colors(b, 'Fill', 'fill', LIGHT); }, true),
  lines: tool('lines', 'Line', (b) => { openMenu(b, 'Line', [{ head: 'Width' }, one('line', 1, 'Thin'), one('line', 2, 'Medium'), one('line', 4, 'Thick'), { head: 'Line' }, one('dash', '', 'Solid'), one('dash', 'dash', 'Dashed'), one('dash', 'dot', 'Dotted'), { head: 'Arrow' }, one('ends', 'end', 'One tip'), one('ends', 'both', 'Two tips'), one('ends', '', 'No tip'), { head: 'Way' }, one('bend', '', 'Straight'), one('bend', 'curve', 'Curved'), one('bend', 'corner', 'With corners')]); }, true),
  size: tool('size', 'Text', (b) => { const flip = (k: 'bold' | 'list', label: string): Row => ({ id: k, label, on: is(k, true), off: none(k), run: () => { style({ [k]: !is(k, true) }); } }); openMenu(b, 'Text', [flip('list', 'Points'), flip('bold', 'Bold'), { head: 'Align' }, ...([['l', 'Left', 'left'], ['c', 'Centre', 'center'], ['r', 'Right', 'right']] as const).map(([k, l, p]): Row => ({ ...one('align', k, l), icon: small(PATHS[p]!) })), { head: 'Size' }, ...SIZES.map((n) => one('size', n, String(Math.round(n * 0.75))))]); }, true),
  arrange: tool('arrange', 'Arrange', (b) => { openMenu(b, 'Arrange', arrange('bar')); }, true),
};
$('tools').append(T.add, T.layout, T.look, gap(), el('span', { class: 'two' }, T.undo, T.redo), gap(), bar.el, gap(), T.color, T.fill, T.lines, T.size, T.arrange);
const NS = 'http://www.w3.org/2000/svg', pic = (inner: string, w = 22): SVGElement => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('width', String(w)); s.setAttribute('height', String(Math.round(w * H / W))); s.setAttribute('aria-hidden', 'true'); s.innerHTML = inner; return s; };
const lookPic = (k: string): SVGElement => { const l = LOOKS[k]!, half = W / 2; return pic(`<rect width="${W}" height="${H}" fill="${l.ground}"/><rect width="${half}" height="${H}" fill="${l.front.ground}"/><rect x="${half + 100}" y="180" width="400" height="120" fill="${l.ink}"/><rect x="${half + 100}" y="420" width="280" height="120" fill="${l.accent}"/><rect x="120" y="180" width="400" height="120" fill="${l.front.ink}"/><rect x="120" y="420" width="280" height="120" fill="${l.front.accent}"/><rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="#000" stroke-width="40"/>`); };
const layPic = (k: string): SVGElement => pic(`<rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="currentColor" stroke-width="60"/>${LAYOUTS[k]!.places.map((p) => (p.role === 'pic' ? `<rect x="${p.x + 60}" y="${p.y + 30}" width="${p.w - 120}" height="${p.h - 60}" fill="none" stroke="currentColor" stroke-width="50"/>` : p.list ? [0, 1, 2].map((i) => `<rect x="${p.x + 60}" y="${p.y + 40 + i * 140}" width="${p.w - 160}" height="60" fill="currentColor"/>`).join('') : `<rect x="${p.x + 60}" y="${p.y + p.h / 3}" width="${p.role === 'title' || p.role === 'big' ? p.w - 300 : p.w - 600}" height="${p.role === 'big' ? 150 : p.h > 100 ? 80 : 50}" fill="currentColor"/>`)).join('')}`);
const layouts = (now: string, run: (lay: string) => void): Row[] => Object.entries(LAYOUTS).map(([k, l]) => ({ id: k, label: l.label, icon: layPic(k), ...(now ? { on: k === now } : {}), run: () => { run(k); } }));

// ---- the slides themselves
const chosen = (): Shape[] => slides().filter((s) => picked.has(s.id));
const room = (n: number): boolean => { if (slides().length + n <= SLIDES) return true; doc.note(`A deck holds ${SLIDES} slides`); return false; };
// New ones go behind the last that is chosen.
const zAfter = (n: number): number[] => { const l = slides(), i = l.findLastIndex((s) => picked.has(s.id)), a = l[i]?.z ?? 0, b = l[i + 1]?.z ?? a + n + 1; return Array.from({ length: n }, (_, k) => a + (b - a) * (k + 1) / (n + 1)); };
function add(lay: string, type = true): void { if (still_() || !room(1)) return; const s = slideShape(lay, zAfter(1)[0]!), l = places(lay, s.id); if (!change([s, ...l].map((x) => [x.id, thin(x)]) as Sets)) return; went(s.id); const here = still(), first = l.find((x) => x.k === 'text'); setTimeout(() => { if (!here()) return; if (type && first) ed!.type(first.id); else ed!.focus(); }); }
function lay_(lay: string): void { const s = cur(); if (!s) return; const by = bySlide(all()), to = [s, ...chosen().filter((x) => x !== s)], after = (x: Shape): Sets => { const sets = relaid(x, by.get(x.id) ?? [], lay), slide = { ...x, lay }; return sets.map(([id, p]) => { const w = ed!.find(id); return p && w?.k === 'text' && p.size !== undefined ? [id, { ...p, size: sizedFor({ ...w, ...p }, slide, look()).size }] : [id, p]; }); }; change(to.flatMap(after)); }
function double(): void { const l = chosen(); if (still_() || !l.length || !room(l.length)) return; const by = bySlide(all()), z = zAfter(l.length), new_ = l.map((s, i) => twin(s, by.get(s.id) ?? [], z[i]!)); if (!change(new_.flatMap((t) => [t.slide, ...t.on]).map((x) => [x.id, thin(x)]) as Sets)) return; went(new_[0]!.slide.id); picked = new Set(new_.map((t) => t.slide.id)); paint(); }
function drop(): void { const l = chosen(), rest = slides().filter((s) => !picked.has(s.id)); if (still_() || !l.length) return; if (!rest.length) { doc.note('A deck has a slide'); return; } const i = slides().findIndex((s) => picked.has(s.id)), next = slides().slice(i).find((s) => !picked.has(s.id)) ?? rest.at(-1)!; if (change(without(all(), new Set(l.map((s) => s.id))))) went(next.id); }
function hide(): void { const l = chosen(), on = !l.every((s) => s.hide); change(l.map((s) => [s.id, { hide: on }])); }
function move(to: number): void { if (still_()) return; change(moved(slides(), new Set(picked), to)); }
const nudge = (by: number) => { const l = slides(), rest = l.filter((s) => !picked.has(s.id)), first = l.findIndex((s) => picked.has(s.id)), before = rest.filter((s) => l.indexOf(s) < first).length; move(Math.max(0, Math.min(rest.length, before + by))); };
const flip = (by: number): void => { const l = slides(), i = l.findIndex((s) => s.id === ed?.slide()), to = l[Math.max(0, Math.min(l.length - 1, i + by))]; if (to) went(to.id); };
const rowsOf = (): Part[] => { const l = chosen(), off = still_(), many = l.length > 1; return [{ id: 'add', label: 'Add a slide', key: '\u21a9', off, run: () => { add(next()); } }, { id: 'double', label: 'Duplicate', key: '\u2318D', off, run: double }, { id: 'hide', label: l.every((s) => s.hide) ? 'Show' : 'Hide', off, run: hide }, { id: 'up', label: 'Move up', key: '\u2325\u2191', off, run: () => { nudge(-1); } }, { id: 'down', label: 'Move down', key: '\u2325\u2193', off, run: () => { nudge(1); } }, '-', { id: 'drop', label: many ? `Delete ${l.length} slides` : 'Delete', key: '\u232b', off: off || l.length >= slides().length, run: drop }]; };
const next = (): string => { const s = cur(), l = s ? layoutOf(s) : 'title'; return l === 'title' ? 'points' : l; };

// ---- the strip: each slide small, drawn anew only when something on it is other
interface Cell { el: HTMLElement; page: HTMLElement; nr: HTMLElement; key: unknown[]; over: number }
const cells = new Map<string, Cell>(), strip = $('strip');
function cell(id: string): Cell {
  const nr = el('span', { class: 'nr' }), page = el('button', { type: 'button', class: 'k-page', role: 'option', tabindex: '-1', 'data-id': id }), row = el('div', { class: 'sl', role: 'presentation' }, nr, page), c: Cell = { el: row, page, nr, key: [], over: 0 };
  page.addEventListener('click', (e) => { if (dragged) return; if (e.shiftKey && anchor) { const l = slides().map((s) => s.id), [a, b] = [l.indexOf(anchor), l.indexOf(id)].sort((x, y) => x - y) as [number, number]; went(id, true); picked = new Set(l.slice(Math.max(0, a), b + 1)); paint(); } else if (e.metaKey && !(picked.has(id) && picked.size === 1)) { const p = new Set(picked); if (p.has(id)) p.delete(id); else p.add(id); if (!p.has(ed!.slide())) went([...p][0]!); picked = p; paint(); } else went(id); });
  row.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!picked.has(id)) went(id); openMenu(page, 'Slide', rowsOf(), undefined, { x: e.clientX, y: e.clientY }); }); return c;
}
function drawStrip(): void {
  const l = slides(), by = bySlide(ed!.shapes()), lk = look(), now = ed!.slide(), ids = new Set(l.map((s) => s.id)); for (const [id, c] of cells) if (!ids.has(id)) { c.el.remove(); cells.delete(id); }
  l.forEach((s, i) => {
    let c = cells.get(s.id); if (!c) cells.set(s.id, c = cell(s.id)); const on = by.get(s.id) ?? [], key = [s.lay, lk, ...on]; if (key.length !== c.key.length || key.some((k, j) => k !== c!.key[j])) { c.key = key; c.page.innerHTML = slideSvg(s, on, lk, picHref, ' '); c.over = overOn(s, on, lk).length; }
    const m = touched(s, on), cls = `k-page${s.hide ? ' dim' : ''}${m ? ` ${m}` : ''}`; if (c.page.className !== cls) c.page.className = cls; const said = [`Slide ${i + 1}`, nameOf(on), s.hide ? 'hidden' : '', c.over ? 'does not fit' : ''].filter(Boolean).join(', '); if (c.page.getAttribute('aria-label') !== said) c.page.setAttribute('aria-label', said);
    c.nr.textContent = String(i + 1); c.nr.classList.toggle('bad', c.over > 0); c.page.setAttribute('aria-selected', String(picked.has(s.id))); c.page.tabIndex = s.id === now ? 0 : -1; if (strip.children[i] !== c.el) strip.insertBefore(c.el, strip.children[i] ?? null);
  });
  const c = cells.get(now); if (c && c.el !== seen) { seen = c.el; const had = strip.contains(document.activeElement); c.el.scrollIntoView({ block: 'nearest' }); if (had) c.page.focus({ preventScroll: true }); }
} let seen: HTMLElement | null = null;
strip.addEventListener('keydown', (e) => {
  const did = (f: () => void) => { e.preventDefault(); f(); }, k = e.key, cmd = e.metaKey || e.ctrlKey; if (cmd && k.toLowerCase() === 'd') did(double); else if (cmd && k.toLowerCase() === 'a') did(() => { picked = new Set(slides().map((s) => s.id)); paint(); }); else if (cmd) return; else if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) did(() => { nudge(k === 'ArrowUp' ? -1 : 1); }); else if (k === 'ArrowUp' || k === 'ArrowLeft') did(() => { flip(-1); }); else if (k === 'ArrowDown' || k === 'ArrowRight') did(() => { flip(1); }); else if (k === 'Home') did(() => { flip(-SLIDES); }); else if (k === 'End') did(() => { flip(SLIDES); }); else if (k === 'Backspace' || k === 'Delete') did(drop); else if (k === 'Enter') did(() => { add(next()); });
});
// Pulled up or down, the chosen ones go between two others; a yellow line shows where.
let dragged = false; strip.addEventListener('pointerdown', (e) => {
  const page = (e.target as Element).closest<HTMLElement>('.k-page'); dragged = false; if (!page || e.button || still_() || e.pointerType === 'touch') return; const from = e.clientY, id = page.dataset.id!; let on = false, to = -1, y = from, timer = 0;
  const clear = () => { for (const c of cells.values()) c.el.classList.remove('before', 'after', 'goes'); }, place = () => { clear(); const rest = slides().filter((s) => !picked.has(s.id)), r = strip.getBoundingClientRect(); if (y < r.top + 30) strip.scrollTop -= 12; else if (y > r.bottom - 30) strip.scrollTop += 12; to = rest.findIndex((s) => { const b = cells.get(s.id)!.page.getBoundingClientRect(); return y < b.top + b.height / 2; }); if (to < 0) to = rest.length; for (const s of picked) cells.get(s)?.el.classList.add('goes'); const c = rest[to] ? cells.get(rest[to]!.id) : null; if (c) c.el.classList.add('before'); else cells.get(rest.at(-1)?.id ?? '')?.el.classList.add('after'); };
  const go = (ev: PointerEvent) => { y = ev.clientY; if (!on && Math.abs(y - from) > 5) { on = dragged = true; if (!picked.has(id)) went(id); timer = window.setInterval(place, 40); } if (on) place(); }, end = (yes: boolean) => { removeEventListener('pointermove', go); removeEventListener('pointerup', up); removeEventListener('pointercancel', off); removeEventListener('keydown', esc, true); clearInterval(timer); clear(); if (on && yes) move(to); setTimeout(() => { dragged = false; }); }, up = () => { end(true); }, off = () => { end(false); }, esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); end(false); } };
  addEventListener('pointermove', go); addEventListener('pointerup', up); addEventListener('pointercancel', off); addEventListener('keydown', esc, true);
});

// ---- notes, what does not fit, the talk
notes.addEventListener('input', () => { const s = cur(); if (s) change([[s.id, { text: notes.value }]], `notes-${s.id}`); });
const overs = (): Shape[] => { const s = cur(); return s ? overOn(s, bySlide(all()).get(s.id) ?? [], look()) : []; };
function fit(): void { const s = cur(); if (!s) return; change(overs().filter((q) => q.text).map((q) => { const n = q.role ? sizedFor(q, s, look()) : sizedFor(q, s, look(), q.size); return [q.id, { size: n.size, ...(n.k === 'text' && !n.role ? { h: Math.max(10, n.h) } : {}) }]; })); if (overs().some((q) => q.text)) doc.note('It does not fit, even small'); }
const fitter = btn('Make it fit', back(fit), 'k-btn sm'), told = el('span', null);
$('over').append(told, fitter);
function talk(from: string | undefined, speaker = false): void {
  const { cur: d } = doc; if (!d || !ed || playing()) return; const { id } = d; if (!from || !shown(all()).length) { doc.note('No slide to show'); return; } ed.stop();
  play({ id, title: d.title, shapes: all(), from, href: picHref, over: (last) => { if (doc.cur?.id === id && ed?.find(last)) went(last); ed?.focus(); } }); if (speaker) window.open(`speaker.html?id=${encodeURIComponent(id)}`, 'bakery-speaker', 'popup,width=1100,height=760');
}
$('play').addEventListener('click', () => { talk(ed?.slide()); });
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || playing()) return; if (e.key === 'Enter' && e.metaKey && doc.cur) { e.preventDefault(); talk(ed?.slide()); return; } const a = document.activeElement; if (e.metaKey || e.ctrlKey || e.altKey || !(a === $('ed') || a === document.body) || ed?.typing()) return;
  if (e.key === 'PageDown' || (!ed?.chosen().length && (e.key === 'ArrowDown' || e.key === 'ArrowRight'))) { e.preventDefault(); flip(1); } else if (e.key === 'PageUp' || (!ed?.chosen().length && (e.key === 'ArrowUp' || e.key === 'ArrowLeft'))) { e.preventDefault(); flip(-1); }
});

// ---- the menus: Arrange, and a right click
function arrange(from: 'bar' | 'shape'): Part[] {
  const l = ed!.chosen(), some = l.length > 0, units = ed!.units(), full = from === 'bar', go = (id: string, label: string, f: () => void, off: boolean, key?: string): Row => ({ id, label, off, ...(key ? { key } : {}), run: back(f) });
  return [go('front', 'To the front', () => { ed!.layer('front'); }, !some, '\u2325\u2318]'), go('up', 'Forward', () => { ed!.layer('up'); }, !some, '\u2318]'), go('down', 'Backward', () => { ed!.layer('down'); }, !some, '\u2318['), go('back', 'To the back', () => { ed!.layer('back'); }, !some, '\u2325\u2318['), '-',
    go('group', 'Group', () => { ed!.group(true); }, l.length < 2 || (!!l[0]!.group && l.every((s) => s.group === l[0]!.group)), '\u2318G'), go('ungroup', 'Ungroup', () => { ed!.group(false); }, !l.some((s) => s.group), '\u21e7\u2318G'), ...(full || some ? [{ head: units > 1 ? 'Align' : 'Align on the slide' }, ...([['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']] as const).map(([k, label]) => go(`a-${k}`, label, () => { ed!.align(k); }, !some)),
      go('across', 'Space evenly across', () => { ed!.align('across'); }, units < 3), go('along', 'Space evenly down', () => { ed!.align('down'); }, units < 3)] : []), ...(full ? ['-' as const, go('all', 'Select all', () => { ed!.selectAll(); }, !ed!.all(), '\u2318A')] : [])];
}
function slideMenu(from: HTMLElement, p: { x: number; y: number }): void {
  if (!ed) return; const l = ed.chosen(), s = l.length === 1 ? l[0]! : null, link = s?.link ?? ''; if (ed.fixed()) { openMenu(from, 'Slide', [{ id: 'fit', label: 'Whole slide', key: '0', run: back(() => { ed!.fit(); }) }], undefined, p); return; }
  openMenu(from, l.length ? 'Shape' : 'Slide', l.length ? [...(s && s.k !== 'pen' && s.k !== 'picture' ? [{ id: 'words', label: 'Words', key: '\u21a9', run: () => { setTimeout(() => { ed!.type(s.id); }); } } as Row] : []), ...(s?.k === 'picture' ? [{ id: 'pic', label: 'Another picture', run: () => { $('pics').click(); } } as Row] : []), ...(link ? [{ id: 'link', label: 'Open the link', note: new URL(link).host, run: () => { window.open(link, '_blank', 'noopener,noreferrer'); } } as Row] : []), { id: 'copy', label: 'Duplicate', key: '\u2318D', run: back(() => { ed!.copy(); }) }, { id: 'drop', label: 'Delete', key: '\u232b', run: back(() => { ed!.remove(); }) }, '-', ...arrange('shape')]
    : [{ id: 'all', label: 'Select all', key: '\u2318A', off: !ed.all(), run: back(() => { ed!.selectAll(); }) }, { id: 'fit', label: 'Whole slide', key: '0', run: back(() => { ed!.fit(); }) }, '-', ...rowsOf().map((r) => (typeof r === 'object' && 'key' in r ? { ...r, key: undefined } as unknown as Row : r))], undefined, p);
}

// ---- the line under the slide
const press = (label: string, k: string, f: () => void) => el('button', { type: 'button', class: 'cb-i sm', 'aria-label': label, onmousedown: (e: Event) => e.preventDefault(), onclick: f }, icon(PATHS[k]!)), share = el('span', { class: 'share' }); $('zoom').append(press('Smaller', 'out', () => { ed?.zoom(ed.view().z / 1.25); }), share, press('Bigger', 'in', () => { ed?.zoom(ed.view().z * 1.25); }), btn('Whole slide', () => { ed?.fit(); }, 'k-btn sm'));
let painting = false; function paint(): void { if (painting) return; painting = true; requestAnimationFrame(() => { painting = false; draw(); }); }
function draw(): void {
  $('play').hidden = !doc.cur; if (!ed || !doc.cur) return; const l = slides(); if (!l.some((s) => s.id === ed!.slide()) && l.length) { went(l[Math.min(at, l.length - 1)]!.id); } at = Math.max(0, l.findIndex((s) => s.id === ed!.slide())); for (const id of picked) if (!ed.find(id)) picked.delete(id); picked.add(ed.slide());
  drawStrip(); const s = cur(), can = ed.can(), fixed = ed.fixed(), n = ed.chosen().length, o = s ? overs() : [], words = o.filter((q) => q.text); T.undo.disabled = !can.undo; T.redo.disabled = !can.redo; bar.set(ed.tool()); share.textContent = `${Math.round(ed.view().z * 100)}%`;
  $('count').textContent = `Slide ${at + 1} of ${l.length}${s?.hide ? ' \u00b7 hidden' : ''}${n ? ` \u00b7 ${n} selected` : ''}`; told.textContent = words.length ? 'Text does not fit' : o.length ? 'Something is off the slide' : ''; $('over').hidden = !o.length; fitter.hidden = fixed || !words.length;
  notes.readOnly = fixed; if (s && document.activeElement !== notes && notes.value !== s.text) notes.value = s.text; else if (s && notes.value !== s.text && notes.dataset.on !== s.id) notes.value = s.text; if (s) notes.dataset.on = s.id;
}
doc.start();
