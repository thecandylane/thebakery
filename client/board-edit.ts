// The board one draws on: an SVG with every shape as a group of its own, and over it what is chosen. No library: the shapes are board-core.ts, their look is board-draw.ts, the bars and menus around it are the page's (windows/boards.ts). With a page round it (Page) it is a slide of a deck: all shapes of the deck are here, so that going back goes over all of them, and those of one slide are shown.
// Everything the owner does is one step: it changes the shapes, can be undone, and goes out as the change it was (docs-sync.ts).
import { around, between, Boards, boxOf, clean, cleanShape, dropped, finder, FONTS, framed, full, grown, HIGH, highOf, INK, inside, joinable, laidOut, levelOf, linesOf, MOST, newId, NOTE, num, others, PATHY, patched, roomOf, route, shapesOf, sorted, spin, thin, topOf } from './board-core.ts';
import type { Box, End, Kind, Part, Patch, Pt, Shape, Thin, Worn } from './board-core.ts';
import { inkOf, middle, shapeSvg } from './board-draw.ts';
import { readFile, thinned } from './board-file.ts';
import { resting } from './list-core.ts';
import { pictureIn } from './picture-in.ts';

export type Tool = 'select' | 'hand' | 'box' | 'round' | 'diamond' | 'ellipse' | 'arrow' | 'line' | 'pen' | 'text' | 'note' | 'eraser';
export type Style = Pick<Shape, 'color' | 'fill' | 'line' | 'dash' | 'size' | 'align' | 'ends' | 'bend' | 'bold' | 'list'>;
export type Mark = 'new' | 'other' | 'gone';
type Sets = [string, Patch | null][];
interface Step { undo: Sets; redo: Sets; tag?: string }   // tag: steps of one kind that follow one another are one
export interface Hooks { changed(c: Boards): void; moved(): void; said(text: string): void; menu(at: { x: number; y: number }): void; keep(b: Blob): Promise<string>; href(pic: string): string; page?: Page }   // moved: what is chosen, the tool or the view is another; keep: the desk takes a picture and gives its id
// A page round the board. under: its ground; dress: a shape as it looks there; hint: what a place says that nobody filled, '' when it is no such place; over: its words do not fit; into: a picture put into a place; went: a step back or forth was on that slide; pick: a place for a picture was pressed.
export interface Page { w: number; h: number; under(slide: string): string; dress(s: Shape): Worn; hint(s: Shape): string; over(s: Worn): boolean; into(s: Shape, form: number): Patch; went(slide: string): void; pick(): void }
export type Move = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'across' | 'down';

const NS = 'http://www.w3.org/2000/svg', TYPE = 'application/x-bakery-board', NEAR = 6, BLUE = '#1967d2', LEAST = 0.1, MORE = 8;
export const KEYS: Record<string, Tool> = { v: 'select', h: 'hand', b: 'box', r: 'round', d: 'diamond', o: 'ellipse', a: 'arrow', l: 'line', p: 'pen', t: 'text', n: 'note', e: 'eraser' };
const HUE: Record<Mark, string> = { new: '#b7ebc0', other: '#fff475', gone: '#fad2cf' }, HANDLES: Pt[] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const svg = (k: string, a: Record<string, string> = {}): SVGElement => { const e = document.createElementNS(NS, k); for (const [n, v] of Object.entries(a)) e.setAttribute(n, v); return e; };

export function boardEditor(host: HTMLElement, o: Hooks) {
  let shapes = new Map<string, Shape>(), seen: Map<string, Shape> | null = null, marks: Record<string, Mark> = {}, order: string[] = [], slide = '', fits = true, view = { x: 0, y: 0, z: 1 }, sel = new Set<string>(), tool: Tool = 'select', locked = false, space = false, hover = '';
  const style: Style = { color: INK, fill: '', line: 2, dash: '', size: o.page ? 28 : 20, align: '', ends: 'end', bend: '', bold: false, list: false }, done: Step[] = [], undone: Step[] = [], page = o.page, wear = (s: Shape): Worn => page?.dress(s) ?? s, sized = (s: Shape): Shape => { const n = grown(wear(s)); return n.w === s.w && n.h === s.h ? s : { ...s, w: n.w, h: n.h }; };
  const root = svg('svg', { class: 'bd', 'aria-hidden': 'true' }), under = svg('g'), world = svg('g'), over = svg('g'), els = new Map<string, SVGElement>(), words = document.createElement('textarea'); root.append(under, world, over); words.className = 'bd-words'; words.hidden = true; words.setAttribute('aria-label', 'Words'); words.spellcheck = false; const points = document.createElement('div'); points.className = 'bd-points'; points.hidden = true; points.contentEditable = 'true'; points.spellcheck = false; points.setAttribute('role', 'textbox'); points.setAttribute('aria-multiline', 'true'); points.setAttribute('aria-label', 'Points'); host.append(root, words, points); host.tabIndex = 0;
  const every = () => seen ?? shapes, shown = (): Map<string, Shape> => (page ? new Map([...every()].filter(([, s]) => s.on === slide)) : every()), find = (id: string) => every().get(id), fixed = () => locked || !!seen, chosen = () => [...sel].map((id) => shapes.get(id)).filter((s): s is Shape => !!s);
  const place = (e: { clientX: number; clientY: number }): Pt => { const r = host.getBoundingClientRect(); return [(e.clientX - r.left) / view.z + view.x, (e.clientY - r.top) / view.z + view.y]; }, onScreen = ([x, y]: Pt): Pt => [(x - view.x) * view.z, (y - view.y) * view.z];

  // ---- drawing: only what is other is drawn anew, once for each picture the screen shows
  let dirty: Set<string> | 'all' = 'all', soon = 0;
  const redraw = (ids: Iterable<string> | 'all' = []) => { if (ids === 'all') dirty = 'all'; else if (dirty !== 'all') for (const id of ids) dirty.add(id); soon ||= requestAnimationFrame(draw); };
  function draw(): void {
    cancelAnimationFrame(soon); soon = 0; const all = shown(), some = dirty; dirty = new Set();
    if (some === 'all') { world.replaceChildren(); els.clear(); } const todo = some === 'all' ? new Set(all.keys()) : some;
    if (some !== 'all' && some.size) for (const s of all.values()) if (s.k === 'arrow' && ((s.from && some.has(s.from.id)) || (s.to && some.has(s.to.id)))) todo.add(s.id);
    for (const id of todo) { const s = all.get(id); let g = els.get(id); if (!s) { g?.remove(); els.delete(id); continue; } if (!g) { g = svg('g', { 'data-id': id }); els.set(id, g); } const m = marks[id], b = m && !PATHY.has(s.k) && s.turn === 0 ? s : boxOf(s, find); g.innerHTML = `${!m ? '' : PATHY.has(s.k) ? `<path d="M${route(s, find).map((p) => p.join(' ')).join('L')}" fill="none" stroke="${HUE[m]}" stroke-width="${s.line + 12}" stroke-linejoin="round" stroke-linecap="round"/>` : `<rect x="${b!.x - 7}" y="${b!.y - 7}" width="${b!.w + 14}" height="${b!.h + 14}" fill="none" stroke="${HUE[m]}" stroke-width="10"/>`}${bare(s) ? '' : shapeSvg(id === typing?.id ? wear({ ...s, text: '' }) : wear(s), find, o.href)}`; g.setAttribute('opacity', m === 'gone' || rubbed.has(id) ? '0.35' : '1'); }
    if (todo.size) { const now = sorted(all.values()).map((s) => s.id); if (some === 'all' || now.length !== order.length || now.some((id, i) => id !== order[i])) world.append(...now.map((id) => els.get(id)!)); order = now; }
    const at = `scale(${view.z}) translate(${-view.x} ${-view.y})`; world.setAttribute('transform', at); if (page) { if (some === 'all') under.innerHTML = page.under(slide); under.setAttribute('transform', at); } drawOver(); if (typing) fitWords();
  }
  // A place nobody filled: it says what it is for, and only here. It is on no picture and in no file.
  const bare = (s: Shape): boolean => !!page && !!page.hint(s);
  const line = (d: string, more: Record<string, string> = {}) => svg('path', { d, fill: 'none', stroke: BLUE, 'stroke-width': '1', ...more });
  const outline = (s: Shape, pad = 3) => { const c: Pt = [s.x + s.w / 2, s.y + s.h / 2], p = pad / view.z, q = ([[s.x - p, s.y - p], [s.x + s.w + p, s.y - p], [s.x + s.w + p, s.y + s.h + p], [s.x - p, s.y + s.h + p]] as Pt[]).map((x) => onScreen(spin(x, c, s.turn))); return `M${q.map((x) => x.join(' ')).join('L')}Z`; };
  const dot = (p: Pt, at: string, soft = false) => { const [x, y] = onScreen(p); return svg('rect', { x: String(x - 4), y: String(y - 4), width: '8', height: '8', fill: soft ? '#cfe0f8' : '#ffffff', stroke: BLUE, 'stroke-width': '1.5', 'data-h': at }); };
  function drawOver(): void {
    const out: SVGElement[] = page ? edges() : [], l = seen ? [] : chosen(), one = l.length === 1 ? l[0]! : null; for (const s of l) out.push(line(PATHY.has(s.k) ? `M${route(s, find).map((p) => onScreen(p).join(' ')).join('L')}` : outline(s), l.length > 1 ? { 'stroke-dasharray': '3 3' } : {}));
    if (hover) { const s = find(hover); if (s) out.push(line(outline(s, 5), { 'stroke-width': '3' })); }
    if (!fixed() && !typing && !drag?.quiet && tool === 'select') {
      if (one && PATHY.has(one.k) && one.k !== 'pen') { const p = route(one, find), inner = one.bend === 'corner' ? [p[0]!, p.at(-1)!] : p; inner.forEach((q, i) => out.push(dot(q, `p${i === inner.length - 1 ? one.pts.length - 1 : i}`))); if (one.bend !== 'corner' && p.length < 40) for (let i = 0; i < p.length - 1; i++) if (Math.hypot(p[i + 1]![0] - p[i]![0], p[i + 1]![1] - p[i]![1]) * view.z > 60) out.push(dot([(p[i]![0] + p[i + 1]![0]) / 2, (p[i]![1] + p[i + 1]![1]) / 2], `m${i}`, true)); }
      else { const b = frame(); if (b) { if (l.length > 1) out.push(line(outline(full({ id: 'f', k: 'box', ...b.box }), 6))); const c: Pt = [b.box.x + b.box.w / 2, b.box.y + b.box.h / 2], pad = (l.length > 1 ? 6 : 3) / view.z; for (const [i, [hx, hy]] of HANDLES.entries()) { if ((!hx && b.box.w * view.z < 40) || (!hy && b.box.h * view.z < 40) || (one?.k === 'text' && !hx && !framed(one))) continue; out.push(dot(spin([c[0] + hx * (b.box.w / 2 + pad), c[1] + hy * (b.box.h / 2 + pad)], c, b.turn), `h${i}`)); } } }
    }
    if (band) { const [x, y] = onScreen([band.x, band.y]); out.push(svg('rect', { x: String(x), y: String(y), width: String(band.w * view.z), height: String(band.h * view.z), fill: 'rgba(25, 103, 210, .08)', stroke: BLUE })); } over.replaceChildren(...out);
  }
  // Of a slide: its empty places, and red round what does not fit.
  function edges(): SVGElement[] {
    const out: SVGElement[] = []; for (const s of shown().values()) {
      const hint = page!.hint(s), z = view.z; if (hint && !seen) { const w = wear(s), [x, y] = onScreen([s.x, s.y]), size = Math.min(s.size, 48) * z, pic = s.k === 'picture'; out.push(line(outline(s, 0), { stroke: w.wear!.ink, 'stroke-opacity': '.35', 'stroke-dasharray': '4 4' })); if (s.id !== typing?.id) { const t = svg('text', { x: String(pic ? x + s.w * z / 2 : x + (s.list ? s.size * 1.1 * z : 0)), y: String(pic ? y + s.h * z / 2 : s.up === 'b' ? y + s.h * z - size * 0.3 : y + size * 0.95), 'font-size': String(size), 'font-family': FONTS[w.wear!.face], 'text-anchor': pic ? 'middle' : 'start', fill: w.wear!.ink, 'fill-opacity': '.45' }); t.textContent = hint; out.push(t); } }
      if (page!.over(wear(s))) out.push(line(outline(s, 2), { stroke: '#d93025', 'stroke-width': '2', 'stroke-dasharray': '7 4', 'data-over': s.id }));
    } return out;
  }
  // What the handles pull: of one shape its own box, of more the box around them. Lines and joined arrows alone have none.
  const frame = (): { box: Box; turn: number } | null => { const l = chosen(); if (l.length === 1 && !PATHY.has(l[0]!.k)) { const { x, y, w, h, turn } = l[0]!; return { box: { x, y, w, h }, turn }; } const box = l.length ? around(l, find) : null; return box && (box.w > 1 || box.h > 1) ? { box, turn: 0 } : null; };

  // ---- a step: before is what the touched shapes were, and from there the change is read
  type Before = Map<string, Shape | undefined>;
  const stage = (sets: Sets, before?: Before) => { for (const [id, p] of sets) { const s = shapes.get(id); if (before && !before.has(id)) before.set(id, s); if (p === null) { shapes.delete(id); sel.delete(id); } else if ('k' in p) shapes.set(id, full(p as Thin)); else if (s) shapes.set(id, patched(s, p)); } const all = sets.some(([id, p]) => p?.k === 'slide' || p?.k === 'deck' || (p === null ? before?.get(id) : shapes.get(id))?.k === 'slide' || shapes.get(id)?.k === 'deck'); redraw(all ? 'all' : sets.map(([id]) => id)); };
  const setsOf = (a: Before, to: (id: string) => Shape | undefined): Sets => [...a].flatMap(([id, was]): Sets => { const is = to(id); if (!is) return was ? [[id, null]] : []; if (!was || was.k !== is.k) return [[id, thin(is)]]; const d = between(was, is); return d ? [[id, d]] : []; });
  function commit(before: Before, tag?: string): void {
    const redo = setsOf(before, (id) => shapes.get(id)); if (!redo.length) return; const now: Before = new Map([...before.keys()].map((id) => [id, shapes.get(id)])), undo = setsOf(now, (id) => before.get(id));
    const was = done.at(-1); if (tag && was?.tag === tag && !undone.length) was.redo = redo; else done.push({ undo, redo, ...(tag ? { tag } : {}) }); if (done.length > 300) done.shift(); undone.length = 0; o.changed(new Boards([{ set: redo }])); o.moved();
  }
  const edit = (sets: Sets, tag?: string): boolean => { if (fixed()) return false; const more = sets.filter(([id, p]) => p && !shapes.has(id)).length; if (more && shapes.size + more > MOST) { full_(); return false; } const before: Before = new Map(); stage(sets, before); commit(before, tag); return true; }, full_ = () => { o.said(`A ${page ? 'deck' : 'board'} holds ${MOST.toLocaleString('en-US')} shapes`); };
  // Back and forth: only what is still there is put back as it was; what others did to other shapes stays.
  const step = (from: typeof done, to: typeof done, way: 'undo' | 'redo') => { stop(); const s = from.pop(); if (!s || fixed()) { if (s) from.push(s); return; } const on = page && s[way].map(([id, p]) => p?.on || shapes.get(id)?.on || (p?.k === 'slide' || shapes.get(id)?.k === 'slide' ? id : '')).find(Boolean); stage(s[way]); if (on && shapes.has(on) && on !== slide) page!.went(on); to.push(s); const put = s[way].filter(([id, p]) => p && shapes.has(id)).map(([id]) => id); sel = new Set(put.filter((id) => sel.has(id) || s[way].length < 200).filter((id) => !page || shapes.get(id)?.on === slide)); o.changed(new Boards([{ set: s[way] }])); o.moved(); redraw(); };

  // ---- choosing
  const groupOf = (id: string): string[] => { const g = shapes.get(id)?.group; return g ? [...shapes.values()].filter((s) => s.group === g).map((s) => s.id) : [id]; }, choose = (ids: Iterable<string>) => { sel = new Set(ids); redraw(); o.moved(); };
  // What lies under the pointer: the topmost whose line, words or ground is there; else the smallest hollow one around it.
  function hit(p: Pt, joins = false): string {
    const by = NEAR / view.z, all = shown(); let inner = '', least = Infinity;
    for (let i = order.length - 1; i >= 0; i--) {
      const s = all.get(order[i]!); if (!s) continue;
      if (PATHY.has(s.k)) { if (joins) continue; const q = route(s, find), w = by + s.line / 2; for (let j = 1; j < q.length; j++) if (near(p, q[j - 1]!, q[j]!) <= w) return s.id; if (s.text) { const m = middle(q), t = s.size * HIGH; if (Math.abs(p[0] - m[0]) < 30 && Math.abs(p[1] - m[1]) < t / 2) return s.id; } continue; }
      if (!inside(s, p, joins ? by * 1.5 : by)) continue; if (joins || s.fill || s.k === 'text' || s.k === 'picture' || !inside(s, p, -by - s.line)) return s.id; const c: Pt = [s.x + s.w / 2, s.y + s.h / 2], q = spin(p, c, -s.turn), lines = linesOf(wear(s)); if (lines.length && Math.abs(q[1] - c[1]) < lines.length * s.size * HIGH / 2 && Math.abs(q[0] - c[0]) < roomOf(s) / 2) return s.id; if (s.w * s.h < least) { least = s.w * s.h; inner = s.id; }
    }
    return inner;
  }
  const near = (p: Pt, a: Pt, b: Pt): number => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  // Where an arrow that is let go here holds on. Near the middle it holds the middle.
  const joinAt = (p: Pt, not = ''): End | null => { const id = hit(p, true), s = id && id !== not ? shapes.get(id) : undefined; if (!joinable(s)) return null; const q = spin(p, [s.x + s.w / 2, s.y + s.h / 2], -s.turn), x = Math.max(0, Math.min(1, (q[0] - s.x) / (s.w || 1))), y = Math.max(0, Math.min(1, (q[1] - s.y) / (s.h || 1))); return Math.abs(x - 0.5) < 0.3 && Math.abs(y - 0.5) < 0.3 ? { id: s.id } : { id: s.id, at: [num(x), num(y)] }; };

  // ---- the pointer
  interface Drag { move(p: Pt, e: PointerEvent): void; up(p: Pt, e: PointerEvent): void; quiet?: boolean; before?: Before }
  let drag: Drag | null = null, band: Box | null = null, rubbed = new Set<string>();
  const nudged = (l: Iterable<string>, dx: number, dy: number, from: (id: string) => Shape | undefined): Sets => { const ids = new Set(l), out: Sets = []; for (const s of shapes.values()) if (ids.has(s.id) || (s.k === 'arrow' && s.from && s.to && ids.has(s.from.id) && ids.has(s.to.id))) { const w = from(s.id) ?? s; out.push([s.id, { x: num(w.x + dx), y: num(w.y + dy) }]); } return out; };
  const pan = (e: PointerEvent): Drag => { const at = { x: e.clientX, y: e.clientY }, was = { ...view }; host.classList.add('pans'); return { quiet: true, move(_, m) { fits = false; view = { ...view, x: was.x - (m.clientX - at.x) / view.z, y: was.y - (m.clientY - at.y) / view.z }; redraw(); }, up() { host.classList.remove('pans'); o.moved(); } }; };
  function moveChosen(from: Pt): Drag { const before: Before = new Map(); let went = false; return { before, get quiet() { return went; }, move(p) { const dx = Math.round(p[0] - from[0]), dy = Math.round(p[1] - from[1]); if (!went && Math.hypot(dx, dy) * view.z < 3) return; went = true; stage(nudged(sel, dx, dy, (id) => before.get(id)), before); }, up() { commit(before); const s = chosen(); if (!went && s.length === 1 && bare(s[0]!)) { if (s[0]!.k === 'picture') page!.pick(); else type(s[0]!.id); } } }; }
  function sweep(from: Pt, add: Set<string>): Drag { return { move(p) { band = { x: Math.min(p[0], from[0]), y: Math.min(p[1], from[1]), w: Math.abs(p[0] - from[0]), h: Math.abs(p[1] - from[1]) }; const b = band, ids = new Set(add); for (const s of shown().values()) { const c = boxOf(s, find); if (c.x >= b.x && c.y >= b.y && c.x + c.w <= b.x + b.w && c.y + c.h <= b.y + b.h) for (const id of groupOf(s.id)) ids.add(id); } sel = ids; redraw(); }, up() { band = null; redraw(); o.moved(); } }; }
  function pull(at: number): Drag | null {
    const f = frame(), [hx, hy] = HANDLES[at]!; if (!f) return null; const { box: b, turn } = f, c: Pt = [b.x + b.w / 2, b.y + b.h / 2], l = chosen(), before: Before = new Map(), one = l.length === 1 ? l[0]! : null, keepsForm = !!one && (one.k === 'picture' || (one.k === 'text' && !framed(one))) && !!hx && !!hy;
    return { before, move(p, e) {
      const q = spin(p, c, -turn); let w = hx ? Math.max(8, hx > 0 ? q[0] - b.x : b.x + b.w - q[0]) : b.w, h = hy ? Math.max(8, hy > 0 ? q[1] - b.y : b.y + b.h - q[1]) : b.h; if ((keepsForm || e.shiftKey) && hx && hy && b.w && b.h) { const k = Math.max(w / b.w, h / b.h); w = b.w * k; h = b.h * k; }
      const sx = b.w ? w / b.w : 1, sy = b.h ? h / b.h : 1, x = hx < 0 ? b.x + b.w - w : b.x, y = hy < 0 ? b.y + b.h - h : b.y, mid = spin([x + w / 2, y + h / 2], c, turn), sets: Sets = [];
      for (const s of l) {
        if (one && !PATHY.has(s.k)) { const wide = s.k === 'text' && !framed(s) && !hy ? { w: num(w), wide: true } : s.k === 'text' && !framed(s) ? { size: num(s.size * sx, 20, 6, 400), ...(s.wide ? { w: num(w) } : {}) } : { w: num(w), h: num(h) }, n = sized({ ...s, ...wide }), m: Pt = (s.k === 'text' && !framed(s)) || n.h !== num(h) ? spin([hx < 0 ? b.x + b.w - n.w / 2 : b.x + n.w / 2, hy < 0 ? b.y + b.h - n.h / 2 : b.y + n.h / 2], c, turn) : mid; sets.push([s.id, { ...wide, w: n.w, h: n.h, x: num(m[0] - n.w / 2), y: num(m[1] - n.h / 2) }]); continue; }
        const nx = x + (s.x - b.x) * sx, ny = y + (s.y - b.y) * sy; if (PATHY.has(s.k)) { sets.push([s.id, { x: num(nx), y: num(ny), pts: s.pts.map(([a, d]): Pt => [num(a * sx), num(d * sy)]) }]); continue; } const n = sized({ ...s, x: num(nx), y: num(ny), w: num(s.w * sx), h: num(s.h * sy), ...(s.k === 'text' ? { size: num(s.size * Math.min(sx, sy), 20, 6, 400) } : {}) }); sets.push([s.id, { x: n.x, y: n.y, w: n.w, h: n.h, size: n.size }]);
      }
      stage(sets, before);
    }, up() { commit(before); } };
  }
  // One point of a line. Its first and last hold on to what they are let go over; one in the middle that lies straight between its neighbours goes.
  function pullPoint(s: Shape, i: number, fresh: boolean): Drag {
    const before: Before = new Map([[s.id, s]]), start = route(s.bend === 'corner' ? { ...s, bend: '' } : s, find), n = start.length - 1 + (fresh ? 1 : 0), end = !fresh && (i === 0 || i === n), base = fresh ? [...start.slice(0, i), start[i]!, ...start.slice(i)] : start;
    return { before, move(p, e) {
      const q = base.map((x, j): Pt => (j === i ? p : x)); if (e.shiftKey && n === 1) q[i] = square(q[1 - i]!, p); let more: Patch = {};
      if (end && s.k === 'arrow') { const other = i === 0 ? s.to : s.from, j = e.altKey ? null : joinAt(p, other?.id); hover = j?.id ?? ''; more = i === 0 ? { from: j } : { to: j }; } stage([[s.id, { ...laidOut(q), ...more }]], before);
    }, up() { hover = ''; const now = shapes.get(s.id); if (now && !end) { const q = route(now, find); if (q[i - 1] && q[i + 1] && near(q[i]!, q[i - 1]!, q[i + 1]!) * view.z < 5) stage([[s.id, laidOut(q.filter((_, j) => j !== i))]], before); } commit(before); redraw(); } };
  }
  const square = (a: Pt, p: Pt): Pt => { const d = Math.hypot(p[0] - a[0], p[1] - a[1]), t = Math.round(Math.atan2(p[1] - a[1], p[0] - a[0]) / (Math.PI / 12)) * Math.PI / 12; return [a[0] + Math.cos(t) * d, a[1] + Math.sin(t) * d]; };
  const room = (): boolean => { if (shapes.size < MOST) return true; full_(); return false; };
  const fresh = (k: Kind, more: Patch): Shape => full({ id: newId(), k, z: topOf(shown().values()), on: slide, color: k === 'note' ? '' : style.color, line: style.line, dash: k === 'text' || k === 'note' ? '' : style.dash, size: style.size, ...(k === 'text' ? { bold: style.bold, list: style.list } : {}), ...(k === 'note' ? { fill: style.fill || NOTE } : PATHY.has(k) || k === 'text' ? {} : { fill: style.fill }), ...more });
  const newText = (p: Pt): Shape => sized(fresh('text', { x: num(p[0]), y: num(p[1] - style.size * HIGH / 2), dash: '', fill: '', ...(page ? { wide: true, w: Math.max(200, Math.min(600, page.w - 40 - Math.round(p[0]))) } : {}) }));   // on a slide its words break before the edge
  function drawShape(k: 'box' | 'round' | 'diamond' | 'ellipse' | 'note', from: Pt): Drag | null {
    if (!room()) return null; const before: Before = new Map(), s = fresh(k, { x: num(Math.round(from[0])), y: num(Math.round(from[1])) }); let big = false;
    return { before, quiet: true, move(p, e) { let w = p[0] - from[0], h = p[1] - from[1]; if (!big && Math.hypot(w, h) * view.z < 5) return; big = true; if (e.shiftKey) { const m = Math.max(Math.abs(w), Math.abs(h)); w = m * (Math.sign(w) || 1); h = m * (Math.sign(h) || 1); } stage([[s.id, thin({ ...s, x: num(Math.round(Math.min(from[0], from[0] + w))), y: num(Math.round(Math.min(from[1], from[1] + h))), w: num(Math.round(Math.max(4, Math.abs(w)))), h: num(Math.round(Math.max(4, Math.abs(h)))) })]], before); },
      up() { if (!big) { const [w, h] = k === 'note' ? [160, 160] : k === 'diamond' ? [160, 90] : [160, 60]; stage([[s.id, thin({ ...s, x: num(s.x - w! / 2), y: num(s.y - h! / 2), w: w!, h: h! })]], before); } commit(before); setTool('select'); choose([s.id]); if (k === 'note') type(s.id); } };
  }
  function drawLine(k: 'arrow' | 'line', from: Pt, alt: boolean): Drag | null {
    if (!room()) return null; const before: Before = new Map(), start = k === 'arrow' && !alt ? joinAt(from) : null, s = fresh(k, { fill: '', bend: style.bend, ...(k === 'arrow' ? { ends: style.ends, from: start } : {}) }); let big = false; hover = start?.id ?? ''; redraw();
    return { before, quiet: true, move(p, e) { if (!big && Math.hypot(p[0] - from[0], p[1] - from[1]) * view.z < 5) return; big = true; const to = k === 'arrow' && !e.altKey ? joinAt(p, start?.id) : null; hover = to?.id ?? ''; stage([[s.id, thin({ ...s, ...laidOut([from, e.shiftKey ? square(from, p) : p]), to })]], before); }, up() { hover = ''; if (big) { commit(before); setTool('select'); choose([s.id]); } else redraw(); } };
  }
  function drawPen(from: Pt): Drag | null {
    if (!room()) return null; const before: Before = new Map(), s = fresh('pen', { fill: '', bend: '' }), p: Pt[] = [from], put = (l: Pt[]) => { stage([[s.id, thin({ ...s, ...laidOut(l.length > 1 ? l : [l[0]!, [l[0]![0] + 0.1, l[0]![1] + 0.1]]) })]], before); };
    return { before, quiet: true, move(_, e) { const l = e.getCoalescedEvents?.() ?? []; for (const x of l.length ? l : [e]) { const q = place(x); if (Math.hypot(q[0] - p.at(-1)![0], q[1] - p.at(-1)![1]) * view.z > 1.5) p.push(q); } put(p); }, up() { put(thinned(p, 0.4 / view.z)); commit(before); } };
  }
  function rub(from: Pt): Drag { const at = (p: Pt) => { const id = hit(p); if (id && !rubbed.has(id)) { for (const x of groupOf(id)) rubbed.add(x); redraw(rubbed); } }; at(from); let last = from; return { quiet: true, move(p) { const n = Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) * view.z / 5); for (let i = 1; i <= n; i++) at([last[0] + (p[0] - last[0]) * i / n, last[1] + (p[1] - last[1]) * i / n]); last = p; }, up() { const ids = rubbed; rubbed = new Set(); redraw(ids); if (ids.size) edit(dropped([...shapes.values()], ids)); } }; }

  host.addEventListener('pointerdown', (e) => {
    if (drag || e.target === words || points.contains(e.target as Node)) return; const p = place(e), open = !!typing; if (e.button === 2) return; stop(); if (document.activeElement !== host) host.focus({ preventScroll: true }); e.preventDefault();
    if (e.button === 1 || space || tool === 'hand') drag = pan(e); else if (e.button) return; else if (fixed() || tool === 'select') {
      const h = (e.target as Element).getAttribute?.('data-h') ?? '', i = Number(h.slice(1)); if (h && !fixed()) drag = h[0] === 'h' ? pull(i) : pullPoint(chosen()[0]!, h[0] === 'm' ? i + 1 : i, h[0] === 'm'); else if (seen) drag = pan(e); else {
        const id = hit(p), all = id ? groupOf(id) : []; if (!id) { if (!e.shiftKey) choose([]); drag = locked ? pan(e) : sweep(p, new Set(sel)); } else if (e.shiftKey) { const on = sel.has(id); choose(on ? [...sel].filter((x) => !all.includes(x)) : [...sel, ...all]); } else { if (!sel.has(id)) choose(all); if (!fixed()) drag = moveChosen(p); } }
    } else if (tool === 'text') { const id = hit(p), s = id ? shapes.get(id) : undefined; setTool('select'); if (open && !s) return; if (s && s.k !== 'pen' && s.k !== 'picture') type(id); else if (room()) { const t = newText(p); type(t.id, t); } return; }
    else drag = tool === 'arrow' || tool === 'line' ? drawLine(tool, p, e.altKey) : tool === 'pen' ? drawPen(p) : tool === 'eraser' ? rub(p) : drawShape(tool, p);
    if (drag) { try { host.setPointerCapture(e.pointerId); } catch { /* a pointer that is gone */ } redraw(); }
  });
  let last: Pt | null = null; host.addEventListener('pointermove', (e) => { last = place(e); if (drag) { drag.move(last, e); return; } if (tool === 'arrow' && !fixed()) { const id = joinAt(last)?.id ?? ''; if (id !== hover) { hover = id; redraw(); } } });
  host.addEventListener('pointerleave', () => { if (!drag) { last = null; if (hover) { hover = ''; redraw(); } } });
  host.addEventListener('pointerup', (e) => { const d = drag; if (!d) return; d.move(place(e), e); drag = null; d.up(place(e), e); redraw(); });
  // Taken away in the middle (another window came, Escape): all is as it was before.
  const drop = () => { const d = drag; if (!d) return; drag = null; band = null; hover = ''; host.classList.remove('pans'); if (d.before) stage([...d.before].map(([id, s]) => [id, s ? thin(s) : null])); const r = rubbed; rubbed = new Set(); redraw(r); }; host.addEventListener('pointercancel', drop);
  host.addEventListener('dblclick', (e) => { if (e.target === words || points.contains(e.target as Node) || fixed() || tool !== 'select') return; const id = hit(place(e)), s = id ? shapes.get(id) : undefined; if (!s) { if (room()) { const t = newText(place(e)); type(t.id, t); } } else if (s.group && sel.size > 1) choose([id]); else if (s.k !== 'pen' && s.k !== 'picture') { if (typing?.id !== id) type(id); } });
  host.addEventListener('contextmenu', (e) => { if (points.contains(e.target as Node)) return; e.preventDefault(); if (e.target === words) return; stop(); if (!seen) { const id = hit(place(e)); if (id && !sel.has(id)) choose(groupOf(id)); else if (!id) choose([]); } o.menu({ x: e.clientX, y: e.clientY }); });
  host.addEventListener('wheel', (e) => { e.preventDefault(); const by = e.deltaMode === 1 ? 20 : 1; if (e.ctrlKey || e.metaKey) zoom(view.z * Math.exp(-e.deltaY * by * 0.008), e); else { fits = false; view = { ...view, x: view.x + (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * by / view.z, y: view.y + (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * by / view.z }; redraw(); } }, { passive: false });
  let pinch = 1; host.addEventListener('gesturestart', (e) => { e.preventDefault(); pinch = view.z; }); host.addEventListener('gesturechange', (e) => { e.preventDefault(); zoom(pinch * (e as unknown as { scale: number }).scale, e as unknown as MouseEvent); });   // two fingers in Safari

  // ---- the view
  function zoom(z: number, at?: { clientX: number; clientY: number }): void { const r = host.getBoundingClientRect(), c = at ?? { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }, p = place(c); z = Math.max(LEAST, Math.min(MORE, z)); fits = false; view = { z, x: p[0] - (c.clientX - r.left) / z, y: p[1] - (c.clientY - r.top) / z }; redraw(); o.moved(); }
  function fit(): void { const b = page ? { x: 0, y: 0, w: page.w, h: page.h } : around(shown().values(), find), r = host.getBoundingClientRect(), edge = page ? 2 * Math.min(24, r.width / 40) : 64; if (!r.width) return; fits = true; if (!b) view = { x: -r.width / 2, y: -r.height / 2, z: 1 }; else { const z = Math.max(LEAST, Math.min(page ? 2 : 1, (r.width - edge) / (b.w || 1), (r.height - edge) / (b.h || 1))); view = { z, x: b.x + b.w / 2 - r.width / 2 / z, y: b.y + b.h / 2 - r.height / 2 / z }; } redraw(); o.moved(); }
  let size = { w: 0, h: 0 }; new ResizeObserver(() => { const r = host.getBoundingClientRect(); if (r.width && (!size.w || (page && fits))) fit(); else if (size.w && r.width) { view = { ...view, x: view.x - (r.width - size.w) / 2 / view.z, y: view.y - (r.height - size.h) / 2 / view.z }; redraw(); } size = { w: r.width, h: r.height }; }).observe(host);

  // ---- words: a field lies over the shape while they are typed, with the same letters, and the shape has them at once
  let typing: { id: string; before: Before; made: boolean } | null = null;
  function type(id: string, made?: Shape): void { stop(); if (fixed()) return; const before: Before = new Map([[id, shapes.get(id)]]); if (made) stage([[id, thin(made)]]); const s = shapes.get(id); if (!s) return; typing = { id, before, made: !!made }; sel = new Set([id]); redraw([id]); if (s.list) { points.hidden = false; fill(s.text); fitWords(); points.focus({ preventScroll: true }); getSelection()!.selectAllChildren(points); if (!s.text) caret(0, 0); } else { words.value = s.text; words.hidden = false; fitWords(); words.focus({ preventScroll: true }); words.select(); } o.moved(); }
  function fitWords(): void {
    const s = typing && shapes.get(typing.id); if (!s) return; const l = wear(s), path = PATHY.has(s.k), c: Pt = path ? middle(route(s, find)) : [s.x + s.w / 2, s.y + s.h / 2], free = s.k === 'text' && !s.wide && !framed(s), w = path ? 200 : free ? s.w + s.size : roomOf(s), h = s.text ? highOf(l) : s.size * HIGH, [x, y] = onScreen(c), left = free ? -s.w / 2 - (s.align === 'c' ? s.size / 2 : s.align === 'r' ? s.size : 0) : -w / 2;
    const pad = s.k === 'text' ? 0 : 10, top = path || !s.up ? -h / 2 : s.up === 't' ? -s.h / 2 + pad : s.h / 2 - pad - h, ink = path ? l.wear?.ink ?? INK : s.k === 'text' ? l.color || INK : inkOf(l), el = s.list ? points : words;
    Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: s.list ? '' : `${h + 2}px`, font: `${l.bold ? 700 : 400} ${s.size}px/${HIGH} ${FONTS[l.wear?.face ?? 'sans']}`, whiteSpace: free ? 'pre' : 'pre-wrap', color: ink, caretColor: s.k === 'text' && !page ? INK : ink, background: path ? l.wear?.ground ?? '#ffffff' : 'none', textAlign: s.list ? 'left' : { '': s.k === 'text' ? 'left' : 'center', l: 'left', c: 'center', r: 'right' }[s.align], transformOrigin: '0 0', transform: `scale(${view.z}) rotate(${path ? 0 : s.turn}deg) translate(${left}px, ${top}px)` }); el.style.setProperty('--dot', l.wear?.dot || ink);
  }
  // Points are typed in a page of their own: a row for each, as far in as its level. Tab puts one in, Shift Tab out.
  const rowOf = (t: string): HTMLElement => { const d = document.createElement('div'), w = t.replace(/^\t+/, ''); d.dataset.l = String(levelOf(t)); if (w) d.textContent = w; else d.append(document.createElement('br')); return d; }, fill = (text: string) => { points.replaceChildren(...text.split('\n').map(rowOf)); };
  const caret = (row: number, at: number) => { const d = points.children[row], t = d?.firstChild; if (d) getSelection()!.collapse(t?.nodeType === 3 ? t : d, t?.nodeType === 3 ? Math.min(at, t.textContent!.length) : 0); };
  const rows = (): HTMLElement[] => { const r = getSelection()!, g = r.rangeCount ? r.getRangeAt(0) : null; return ([...points.children] as HTMLElement[]).filter((d) => g?.intersectsNode(d)); };
  const typed = () => { if ([...points.childNodes].some((n) => n.nodeName !== 'DIV') || !points.firstChild) { fill(points.innerText.replace(/\n$/, '')); caret(points.children.length - 1, 1e9); } retext([...points.children].map((d) => '\t'.repeat(Number((d as HTMLElement).dataset.l) || 0) + (d.textContent ?? '').replace(/\n/g, ' ')).join('\n').slice(0, 10000)); };
  const level = (by: number) => { for (const d of rows()) d.dataset.l = String(Math.max(0, Math.min(3, (Number(d.dataset.l) || 0) + by))); typed(); };
  points.addEventListener('input', typed); points.addEventListener('blur', () => { if (document.hasFocus()) stop(); });
  points.addEventListener('paste', (e) => { e.preventDefault(); e.stopPropagation(); const l = (e.clipboardData?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n').replace(/\n+$/, '').slice(0, 10000).split('\n'); l.forEach((t, i) => { if (i) document.execCommand('insertParagraph'); const m = /^\s*[•·▪–*-]\s+/.exec(t), w = t.slice(m?.[0].length ?? 0).trim(); if (w) document.execCommand('insertText', false, w); if (i) { const d = rows()[0]; if (d) d.dataset.l = String(levelOf(t)); } }); typed(); });
  points.addEventListener('drop', (e) => { e.preventDefault(); }); points.addEventListener('beforeinput', (e) => { if (e.inputType.startsWith('format')) e.preventDefault(); });
  points.addEventListener('keydown', (e) => {
    e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape' || ((e.key === 'Enter' || e.key === 's') && e.metaKey)) { e.preventDefault(); stop(); host.focus({ preventScroll: true }); } else if (e.key === 'Tab') { e.preventDefault(); level(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Enter' && e.shiftKey) e.preventDefault(); else if (e.key === 'Backspace') { const r = getSelection()!, d = rows()[0]; if (r.isCollapsed && d && Number(d.dataset.l)) { const g = document.createRange(); g.setStart(d, 0); g.setEnd(r.anchorNode!, r.anchorOffset); if (!g.toString()) { e.preventDefault(); level(-1); } } }
  });
  function retext(text: string): void { const s = typing && shapes.get(typing.id); if (!s) return; const n = sized({ ...s, text }), by = s.k === 'text' && !s.wide && !framed(s) ? (s.align === 'c' ? (s.w - n.w) / 2 : s.align === 'r' ? s.w - n.w : 0) : 0, set: Sets = [[s.id, { text, w: n.w, h: n.h, x: num(s.x + by) }]]; stage(set); o.changed(new Boards([{ set: typing!.made ? [[s.id, thin(shapes.get(s.id)!)]] : set }])); fitWords(); }
  // Done with the words: all that was typed is one step back. A text with none goes again.
  function stop(): void {
    const t = typing; if (!t) return; typing = null; words.hidden = points.hidden = true; const s = shapes.get(t.id); if (s?.k === 'text' && !s.role && !s.text.trim()) { const gone = dropped([...shapes.values()], new Set([t.id])), had = t.before.get(t.id); stage(gone, t.before); if (!had) t.before.delete(t.id); if (t.made) o.changed(new Boards([{ set: [[t.id, null]] }])); else commit(t.before); redraw([t.id]); o.moved(); return; }
    const redo = setsOf(t.before, (id) => shapes.get(id)); if (redo.length) { done.push({ redo, undo: setsOf(new Map([[t.id, s]]), (id) => t.before.get(id)) }); undone.length = 0; if (t.made) o.changed(new Boards([{ set: redo }])); } redraw([t.id]); o.moved();
  }
  words.addEventListener('input', () => { retext(words.value.slice(0, 10000)); }); words.addEventListener('blur', () => { if (document.hasFocus()) stop(); });
  words.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape' || (e.key === 'Enter' && e.metaKey)) { e.preventDefault(); stop(); host.focus({ preventScroll: true }); } else if (e.metaKey && e.key === 's') { e.preventDefault(); stop(); host.focus({ preventScroll: true }); } });

  // ---- what the bars and menus do
  function setTool(t: Tool): void { if (tool === t) return; stop(); drop(); tool = t; hover = ''; host.dataset.tool = t; if (t !== 'select' && t !== 'hand') sel = new Set(); redraw(); o.moved(); }
  function setStyle(p: Partial<Style>): void {
    Object.assign(style, p); stop(); const l = chosen(); if (l.length) edit(l.flatMap((s): Sets => { const q = { ...p } as Patch; if (PATHY.has(s.k) || s.k === 'text' || s.k === 'picture') delete q.fill; if (s.k !== 'arrow') delete q.ends; if (!PATHY.has(s.k) || s.k === 'pen') delete q.bend; if (s.k === 'line' && q.bend === 'corner') delete q.bend; if (s.k === 'text' || s.k === 'note') { delete q.line; delete q.dash; } if (q.bend === 'corner') { const r = route(s, find); Object.assign(q, laidOut([r[0]!, r.at(-1)!])); } if (s.k === 'pen' || s.k === 'picture' || PATHY.has(s.k)) { delete q.list; if (!PATHY.has(s.k) || s.k === 'pen') delete q.bold; } const n = sized({ ...s, ...q } as Shape); return Object.keys(q).length ? [[s.id, { ...q, ...(n.w !== s.w ? { w: n.w } : {}), ...(n.h !== s.h ? { h: n.h } : {}) }]] : []; })); o.moved();
  }
  const units = (): { ids: string[]; box: Box }[] => { const by = new Map<string, Shape[]>(); for (const s of chosen()) if (!(s.k === 'arrow' && (s.from || s.to))) { const k = s.group || `:${s.id}`; by.set(k, [...(by.get(k) ?? []), s]); } return [...by.values()].map((l) => ({ ids: l.map((s) => s.id), box: around(l, find)! })); };
  // Of a slide, one alone goes by the slide.
  function align(how: Move): void {
    const l = units(), alone = !!page && l.length === 1, all = alone ? { x: 0, y: 0, w: page!.w, h: page!.h } : around(chosen().filter((s) => l.some((u) => u.ids.includes(s.id))), find); if (!all || (l.length < 2 && !alone)) return; const i = how === 'left' || how === 'center' || how === 'right' || how === 'across', by: number[] = [];
    if (how === 'across' || how === 'down') { const k = i ? ['x', 'w'] as const : ['y', 'h'] as const, row = [...l].sort((a, b) => a.box[k[0]] + a.box[k[1]] / 2 - b.box[k[0]] - b.box[k[1]] / 2), gap = (all[k[1]] - row.reduce((n, u) => n + u.box[k[1]], 0)) / (row.length - 1); let at = all[k[0]]; for (const u of row) { by[l.indexOf(u)] = at - u.box[k[0]]; at += u.box[k[1]] + gap; } }
    else l.forEach((u, n) => { const b = u.box; by[n] = how === 'left' ? all.x - b.x : how === 'right' ? all.x + all.w - b.x - b.w : how === 'center' ? all.x + all.w / 2 - b.x - b.w / 2 : how === 'top' ? all.y - b.y : how === 'bottom' ? all.y + all.h - b.y - b.h : all.y + all.h / 2 - b.y - b.h / 2; }); edit(l.flatMap((u, n) => nudged(u.ids, i ? by[n]! : 0, i ? 0 : by[n]!, () => undefined)));
  }
  function layer(to: 'front' | 'back' | 'up' | 'down'): void {
    const l = sorted(chosen()), here = [...shown().values()], rest = sorted(here.filter((s) => !sel.has(s.id))); if (!l.length || !rest.length) return; let low: number, high: number;
    if (to === 'front') { low = rest.at(-1)!.z; high = low + l.length + 1; } else if (to === 'back') { high = rest[0]!.z; low = high - l.length - 1; } else { const all = sorted(here), i = to === 'up' ? rest.findIndex((s) => all.indexOf(s) > all.indexOf(l.at(-1)!)) : rest.findLastIndex((s) => all.indexOf(s) < all.indexOf(l[0]!)); if (i < 0) return; [low, high] = to === 'up' ? [rest[i]!.z, rest[i + 1]?.z ?? rest[i]!.z + l.length + 1] : [rest[i - 1]?.z ?? rest[i]!.z - l.length - 1, rest[i]!.z]; }
    edit(l.map((s, i) => [s.id, { z: low + (high - low) * (i + 1) / (l.length + 1) }]));
  }
  // Shapes that come in from here or elsewhere, with names of their own.
  function put(l: Shape[], by: Pt | null, at?: Pt): void {
    if (!l.length || fixed()) return; const ids = new Map(l.map((s) => [s.id, newId()])), groups = new Map<string, string>(), f = finder(l), b = around(l, f)!, [dx, dy] = by ?? [(at?.[0] ?? 0) - b.x - b.w / 2, (at?.[1] ?? 0) - b.y - b.h / 2]; let z = topOf(shown().values());
    const made = sorted(l).map((s): Shape => (page ? { ...s, on: slide, role: '', lay: '', ...(framed(s) ? { wide: true, bold: wear(s).bold } : {}) } : s)).map((s): Shape => { if (s.group && !groups.has(s.group)) groups.set(s.group, newId()); const end = (e: End | null) => (e && ids.has(e.id) ? { ...e, id: ids.get(e.id)! } : null); return { ...s, ...(s.k === 'arrow' ? laidOut(route(s.bend === 'corner' ? { ...s, bend: '' } : s, f)) : {}), id: ids.get(s.id)!, group: groups.get(s.group) ?? '', from: end(s.from), to: end(s.to), z: z++ }; }).map((s) => ({ ...s, x: num(s.x + Math.round(dx)), y: num(s.y + Math.round(dy)) })); if (edit(made.map((s) => [s.id, thin(s)]))) { setTool('select'); choose(made.map((s) => s.id)); }
  }
  // An arrow whose shape does not come along is cut loose from it, where it is now.
  const taken = (): Shape[] => { const l = chosen(), has = new Set(l.map((s) => s.id)); return l.map((s) => (s.k === 'arrow' && ((s.from && !has.has(s.from.id)) || (s.to && !has.has(s.to.id))) ? { ...s, ...laidOut(route(s.bend === 'corner' ? { ...s, bend: '' } : s, find)), from: s.from && has.has(s.from.id) ? s.from : null, to: s.to && has.has(s.to.id) ? s.to : null } : s)); };
  const remove = () => { if (sel.size) edit(dropped([...shapes.values()], new Set(sel))); };
  const center = (): Pt => { const r = host.getBoundingClientRect(); return last ?? [view.x + r.width / 2 / view.z, view.y + r.height / 2 / view.z]; };
  // A picture lands where it was let go. An SVG becomes a PNG first: drawn as a picture it runs nothing and asks for nothing.
  async function picture(files: readonly Blob[], at: Pt = center()): Promise<void> {
    if (fixed() || !room()) return; const l: Shape[] = []; let y = at[1], spot = page && ([...chosen(), ...shown().values()].find((s) => s.k === 'picture' && bare(s)) ?? chosen().find((s) => s.k === 'picture' && s.role));
    for (const f of files) {
      try { const got = await pictureIn(f), pic = await o.keep(got.blob); let { w, h } = got; if (spot && shapes.has(spot.id)) { edit([[spot.id, { pic, ...page!.into(spot, w / h) }]]); setTool('select'); choose([spot.id]); spot = undefined; continue; } const r = host.getBoundingClientRect(), k = Math.min(1, 480 / w, 480 / h, r.width * 0.8 / view.z / w, r.height * 0.8 / view.z / h); w = Math.max(8, Math.round(w * k)); h = Math.max(8, Math.round(h * k)); l.push(full({ id: newId(), k: 'picture', x: at[0], y, w, h, pic, color: '' })); y += h + 20;
      } catch (e) { o.said((e as Error).message); }
    } if (l.length) put(l, null, at);
  }
  host.addEventListener('drop', (e) => { const l = [...(e.dataTransfer?.files ?? [])]; e.preventDefault(); if (l.length) void picture(l, place(e)); }); host.addEventListener('dragover', (e) => { e.preventDefault(); });
  const field = () => { const a = document.activeElement; return !!a && a !== host && a !== document.body && ((a.matches('input, textarea, select') || (a as HTMLElement).isContentEditable) || !!a.closest('.k-menu')); };
  const copy = (e: ClipboardEvent, cut: boolean) => { if (field() || !sel.size || seen || !e.clipboardData) return; e.preventDefault(); const l = taken(); e.clipboardData.setData(TYPE, JSON.stringify(l.map(thin))); e.clipboardData.setData('text/plain', l.map((s) => s.text).filter(Boolean).join('\n')); if (cut) remove(); };
  document.addEventListener('copy', (e) => { copy(e, false); }); document.addEventListener('cut', (e) => { copy(e, true); });
  document.addEventListener('paste', (e) => {
    const d = e.clipboardData; if (field() || fixed() || !d || !host.offsetWidth) return; e.preventDefault(); const mine = d.getData(TYPE), pics = [...d.files].filter((f) => f.type.startsWith('image/')), text = d.getData('text/plain');
    if (mine) { let l: Shape[]; try { const raw = JSON.parse(mine) as unknown; l = page && Array.isArray(raw) ? raw.slice(0, MOST).map((x) => cleanShape(x, true)).filter((s): s is Shape => !!s && s.k !== 'slide' && s.k !== 'deck') : shapesOf(clean([{ board: raw }])); } catch { return; } put(l, l.every((s) => shapes.has(s.id)) && !last ? [20, 20] : null, center()); }
    else if (pics.length) void picture(pics); else if (/^\s*\{[\s\S]*"excalidraw\/clipboard"/.test(text.slice(0, 200)) || /^\s*\{\s*"type"\s*:\s*"excalidraw/.test(text.slice(0, 200))) void readFile(text, async (type, b) => { const f = await (await fetch(`data:${type};base64,${b.replace(/\s/g, '')}`)).blob(); return o.keep(f); }).then((r) => { put(r.board.map(full), null, center()); }, (x: Error) => { o.said(x.message); });
    else if (text.trim() && room()) put([sized(full({ id: newId(), k: 'text', text: text.replace(/\r\n?/g, '\n').slice(0, 10000), size: style.size, color: style.color || INK, ...(text.length > (page ? 30 : 60) ? { wide: true, w: 480 } : {}) }))], null, center());
  });
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || field() || typing || e.isComposing || !host.offsetWidth) return; const k = e.key, cmd = e.metaKey || e.ctrlKey, low = k.toLowerCase(), button = (document.activeElement as HTMLElement | null)?.closest('button, [role="radio"]'), did = (f: () => void) => { e.preventDefault(); f(); };
    if (cmd) { if (low === 'z') did(() => { if (e.shiftKey) step(undone, done, 'redo'); else step(done, undone, 'undo'); }); else if (fixed()) return; else if (low === 'a') did(() => { setTool('select'); choose(shown().keys()); }); else if (low === 'd') did(() => { put(taken(), [20, 20]); }); else if (low === 'g') did(() => { group(!e.shiftKey); }); else if (k === ']') did(() => { layer(e.altKey ? 'front' : 'up'); }); else if (k === '[') did(() => { layer(e.altKey ? 'back' : 'down'); }); return; }
    if (k === 'Escape') { if (drag) did(drop); else if (tool !== 'select') did(() => { setTool('select'); }); else if (sel.size) did(() => { choose([]); }); return; }
    if (k === ' ') { if (!button) did(() => { space = true; host.classList.add('grabs'); }); return; } if (k === '+' || k === '=') { did(() => { zoom(view.z * 1.25); }); return; } if (k === '-') { did(() => { zoom(view.z / 1.25); }); return; } if (k === '0') { did(fit); return; } if (low === 'h' || low === 'v') { did(() => { setTool(KEYS[low]!); }); return; } if (fixed()) return;
    if (k === 'Delete' || k === 'Backspace') did(remove); else if (k.startsWith('Arrow')) { if (sel.size && !button) did(() => { const n = e.shiftKey ? 10 : 1; edit(nudged(sel, k === 'ArrowLeft' ? -n : k === 'ArrowRight' ? n : 0, k === 'ArrowUp' ? -n : k === 'ArrowDown' ? n : 0, () => undefined)); }); } else if (k === 'Enter') { const l = chosen(); if (!button && l.length === 1 && l[0]!.k !== 'pen' && l[0]!.k !== 'picture') did(() => { type(l[0]!.id); }); } else if (KEYS[low] && !e.altKey && !(page && low === 'n')) did(() => { setTool(KEYS[low]!); });
  });
  document.addEventListener('keyup', (e) => { if (e.key === ' ') { space = false; host.classList.remove('grabs'); } }); addEventListener('blur', () => { space = false; host.classList.remove('grabs'); drop(); });
  function group(on: boolean): void { const l = chosen(); if (on ? l.length < 2 : !l.some((s) => s.group)) return; const id = on ? newId() : ''; edit(l.map((s) => [s.id, { group: id }])); }
  host.dataset.tool = tool; draw();

  return {
    Delta: Boards, ops: (): Part[] => [{ board: sorted(resting(shapes, drag?.before)).map(thin) }], shapes: () => every().values(), find, edit, view: () => ({ ...view }),
    show(d: Part[]): void { typing = null; words.hidden = points.hidden = true; drop(); shapes = new Map(shapesOf(d).map((s) => [s.id, s])); seen = null; marks = {}; sel = new Set(); done.length = 0; undone.length = 0; if (page) { slide = sorted(shapes.values()).find((s) => s.k === 'slide')?.id ?? ''; page.went(slide); } redraw('all'); draw(); fit(); },
    // Another slide of the deck comes up.
    go(id: string): void { if (id === slide) return; stop(); drop(); slide = id; sel = new Set(); hover = ''; redraw('all'); draw(); if (fits) fit(); o.moved(); }, slide: () => slide, typing: () => typing?.id ?? '',
    // For a chat that opened it here (paper-place.ts): these come into sight, and where on the window they are. Nothing is chosen, the keyboard stays where it is, and what the owner is pulling or typing is not moved away.
    spot(ids: readonly string[]): { x: number; y: number; w: number; h: number } | null {
      const b = page ? { x: 0, y: 0, w: page.w, h: page.h } : around(ids.map(find).filter((s): s is Shape => !!s), find), r = host.getBoundingClientRect(); if (!b || !r.width) return null;
      if (!page && (b.x < view.x || b.y < view.y || b.x + b.w > view.x + r.width / view.z || b.y + b.h > view.y + r.height / view.z)) { if (drag || typing) return null; const z = Math.max(LEAST, Math.min(view.z, (r.width - 64) / (b.w || 1), (r.height - 64) / (b.h || 1))); view = { z, x: b.x + b.w / 2 - r.width / 2 / z, y: b.y + b.h / 2 - r.height / 2 / z }; fits = false; redraw(); o.moved(); }
      const [x, y] = onScreen([b.x, b.y]); return { x: r.left + x, y: r.top + y, w: b.w * view.z, h: b.h * view.z };
    },
    // What others did. What the owner is just pulling or typing goes on.
    apply(c: { ops: unknown[] }): void { const sets = (c.ops as Part[]).flatMap((p) => ('set' in p ? p.set : [])); others(drag?.before, sets); stage(sets); if (typing && !shapes.has(typing.id)) { typing = null; words.hidden = points.hidden = true; host.focus({ preventScroll: true }); } o.moved(); },
    become(d: Part[]): void { stop(); edit(new Boards([{ board: sorted(shapes.values()).map(thin) }]).diff(new Boards(d)).ops.flatMap((p) => ('set' in p ? p.set : []))); },
    look(l: Shape[] | null, m: Record<string, Mark> = {}): void { if (!l && !seen) return; stop(); drop(); seen = l && new Map(l.map((s) => [s.id, s])); marks = m; sel = new Set(); redraw('all'); draw(); if (l) fit(); o.moved(); },
    lock(on: boolean): void { if (on === locked) return; locked = on; stop(); if (on) { drop(); setTool('select'); } redraw(); },
    focus(): void { host.focus({ preventScroll: true }); }, tool: () => tool, setTool, setStyle, align, layer, group, remove, zoom, fit, picture, stop, type,
    style: (): Style => { const s = chosen()[0]; return s ? { color: s.color, fill: s.fill, line: s.line, dash: s.dash, size: s.size, align: s.align, ends: s.k === 'arrow' ? s.ends : style.ends, bend: s.bend, bold: s.bold, list: s.list } : { ...style }; },
    chosen, all: () => [...shown().keys()].filter((id) => marks[id] !== 'gone').length, fixed, units: () => units().length, copy: () => { put(taken(), [20, 20]); }, selectAll: () => { setTool('select'); choose(shown().keys()); }, undo: () => { step(done, undone, 'undo'); }, redo: () => { step(undone, done, 'redo'); }, can: () => ({ undo: done.length > 0, redo: undone.length > 0 }),
  };
}
export type BoardEditor = ReturnType<typeof boardEditor>;
