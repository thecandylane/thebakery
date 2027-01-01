// The Whiteboard window. The list, the files, the versions and the saving are papers.ts, which Docs, Sheets and Data have too; the board one draws on is board-edit.ts, the desk's side is desk/boards.ts. Here is what stands around it: the tools, the menus, the line under the board.
import { between, Boards, clean, finder, PATHY, shapesOf, SIZES, sorted, thin } from '../board-core.ts';
import type { Part as Whole, Shape } from '../board-core.ts';
import { boardEditor } from '../board-edit.ts';
import type { BoardEditor, Mark, Style, Tool } from '../board-edit.ts';
import { FILE } from '../board-file.ts';
import { BOARDS, keepPic, picHref } from '../board-wire.ts';
import { laid } from '../docs-sync.ts';
import { toggleBar } from '../kit.ts';
import { openMenu } from '../menu.ts';
import type { Part, Row } from '../menu.ts';
import { pngOf } from '../picture-in.ts';
import { $, btn, COLORS, icon, LIGHT, papers, PATHS as SHARED, small, still, swatches } from './papers.ts';
import type { Ed, Old } from './papers.ts';
import { el } from './window.ts';

let ed: BoardEditor | null = null;
const doc = papers({
  name: 'boards', msg: 'board', one: 'Board', many: 'boards', wire: BOARDS, clean, file: FILE, as: [['png', 'PNG'], ['svg', 'SVG'], ['excalidraw', 'Excalidraw']], size: (n) => `${n} ${n === 1 ? 'shape' : 'shapes'}`,
  async load(): Promise<Ed> { ed = boardEditor($('ed'), { changed: (c) => { doc.line?.typed(c as never); }, moved: paint, said: doc.note, menu: (p) => { boardMenu($('ed'), p); }, keep: keepPic, href: picHref }); return ed as unknown as Ed; },
  opened: paint, took: paint, around(old) { if (!old) ed?.look(null); paint(); },
  see(old: Old) { ed!.look(shapesOf(old.delta), (old.delta[0] as { marks?: Record<string, Mark> }).marks); },
  go: (at) => ('ids' in at ? ed!.spot(at.ids) : null), picked: () => { const l = ed!.chosen(); return l.length ? { ids: l.map((s) => s.id) } : null; },
  marks(a, now) {   // what is new is green, what is other yellow, what goes red
    const was = shapesOf(now), to = shapesOf(new Boards(now).compose(laid(Boards as never, a.base, a.delta, now)).ops), had = finder(was), has = finder(to), gone = was.filter((s) => !has(s.id)), marks: Record<string, Mark> = Object.create(null);
    for (const s of to) { const w = had(s.id); if (!w) marks[s.id] = 'new'; else if (w.k !== s.k || between(w, s)) marks[s.id] = 'other'; } for (const s of gone) marks[s.id] = 'gone'; return [{ board: sorted([...to, ...gone]).map(thin), marks }] as unknown as Whole[];
  },
  menu: () => [], paint: (as) => (as === 'png' ? pngOf(`/live/boards?id=${doc.cur!.id}&as=svg`) : null),
});

// ---- the tools
const PATHS: Record<string, string> = {
  ...SHARED, select: 'm5 3 14 8-6 2-3 6L5 3', hand: 'M8 13V6a1.500 1.500 0 0 1 3 0v5M11 11V4.500a1.500 1.500 0 0 1 3 0V11M14 11V6a1.500 1.500 0 0 1 3 0v8a7 7 0 0 1-7 7c-3 0-4-2-7-7a1.600 1.600 0 0 1 3-1l2 2', box: 'M4 6h16v12H4z', round: 'M8 6h8a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4', diamond: 'm12 4 9 8-9 8-9-8 9-8', ellipse: 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7',
  arrow: 'M5 19 19 5M10 5h9v9', line: 'M5 19 19 5', pen: 'M3 17c4-12 7-12 8-6s4 8 10-2', text: 'M5 7V5h14v2M12 5v14M9 19h6', note: 'M4 4h16v10l-6 6H4zM14 20v-6h6', picture: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', eraser: 'm7 20-4-4L14 5l6 6-9 9H7M9 10l6 6M11 20h9',
  color: 'M5 20h14M8 16l4-11 4 11M9.500 12h5', fill: 'm12 3 7 7-7 7-7-7 7-7M3 21h18', lines: 'M4 6h16M4 12h16M4 13h16M4 18h16M4 19h16M4 20h16', size: 'M3 18 7.500 6 12 18M4.500 14h6M14 18l3-8 3 8M15 15.500h4', arrange: 'M4 4h10v10H4zM10 14v6h10V10h-6', out: 'M5 12h14', in: 'M12 5v14M5 12h14',
};
const TOOLS: [Tool | 'picture', string][] = [['select', 'Select'], ['hand', 'Hand'], ['box', 'Box'], ['round', 'Rounded box'], ['diamond', 'Diamond'], ['ellipse', 'Ellipse'], ['arrow', 'Arrow'], ['line', 'Line'], ['pen', 'Pen'], ['text', 'Text'], ['note', 'Note'], ['picture', 'Picture'], ['eraser', 'Eraser']];
const bar = toggleBar<Tool | 'picture'>('Tool', 't-', TOOLS.map(([k, label]) => [k, icon(PATHS[k]!), { 'aria-label': label }]), 'select', (k) => { if (k === 'picture') { $('pics').click(); bar.set(ed?.tool() ?? 'select'); return; } ed?.setTool(k); }); bar.el.addEventListener('mousedown', (e) => { e.preventDefault(); });
$('pics').addEventListener('change', () => { const f = $<HTMLInputElement>('pics'), l = [...(f.files ?? [])]; f.value = ''; if (l.length) void ed?.picture(l); });
const gap = () => el('span', { class: 'gap' }), tool = (k: string, label: string, press: (b: HTMLElement) => void, menu = false) => el('button', { type: 'button', class: 'cb-i', 'data-t': k, 'aria-label': label, ...(menu ? { 'aria-haspopup': 'menu', 'aria-expanded': 'false' } : {}), onmousedown: (e: Event) => e.preventDefault(), onclick: (e: Event) => { press(e.currentTarget as HTMLElement); } }, icon(PATHS[k]!)) as HTMLButtonElement;
// What is marked in a menu: what the chosen shapes have, all of them that can have it; with none chosen what the next shape gets.
const CAN: Partial<Record<keyof Style, (s: Shape) => boolean>> = { line: (s) => !['text', 'note', 'picture'].includes(s.k), dash: (s) => !['text', 'note', 'picture'].includes(s.k), ends: (s) => s.k === 'arrow', bend: (s) => s.k === 'arrow' || s.k === 'line', size: (s) => s.k !== 'pen' && s.k !== 'picture', align: (s) => !PATHY.has(s.k) && s.k !== 'picture' };
const is = <K extends keyof Style>(k: K, v: Style[K]): boolean => { const l = ed?.chosen() ?? [], can = l.filter(CAN[k] ?? (() => true)); return l.length ? can.length > 0 && can.every((s) => s[k as keyof Shape] === v) : ed?.style()[k] === v; };
const back = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { f(...a); const here = still(); setTimeout(() => { if (here()) ed?.focus(); }); };   // the menu gives the keyboard back to its button first; then the keys are the board's again
const style = back((p: Partial<Style>) => { ed?.setStyle(p); }), one = <K extends keyof Style>(k: K, v: Style[K], label: string): Row => ({ id: `${k}-${v}`, label, on: is(k, v), run: () => { style({ [k]: v }); } });
const used = (k: 'color' | 'fill', all: string[]): string => all.find((c) => is(k, c)) ?? '?';   // '?': several, or one of its own: none is marked
const T = {
  undo: tool('undo', 'Undo', back(() => { ed?.undo(); })), redo: tool('redo', 'Redo', back(() => { ed?.redo(); })), color: tool('color', 'Colour', (b) => { swatches(b, 'Colour', COLORS, (color) => { style({ color }); }, used('color', ['', ...COLORS])); }, true), fill: tool('fill', 'Fill', (b) => { swatches(b, 'Fill', LIGHT, (fill) => { style({ fill }); }, used('fill', ['', ...LIGHT])); }, true),
  lines: tool('lines', 'Line', (b) => { openMenu(b, 'Line', [{ head: 'Width' }, one('line', 1, 'Thin'), one('line', 2, 'Medium'), one('line', 4, 'Thick'), { head: 'Line' }, one('dash', '', 'Solid'), one('dash', 'dash', 'Dashed'), one('dash', 'dot', 'Dotted'), { head: 'Arrow' }, one('ends', 'end', 'One tip'), one('ends', 'both', 'Two tips'), one('ends', '', 'No tip'), { head: 'Way' }, one('bend', '', 'Straight'), one('bend', 'curve', 'Curved'), one('bend', 'corner', 'With corners')]); }, true),
  size: tool('size', 'Text', (b) => { openMenu(b, 'Text', [...(['Small', 'Medium', 'Large', 'Huge'] as const).map((l, i) => one('size', SIZES[i]!, l)), { head: 'Align' }, ...([['l', 'Left', 'left'], ['c', 'Centre', 'center'], ['r', 'Right', 'right']] as const).map(([k, l, p]): Row => ({ ...one('align', k, l), icon: small(PATHS[p]!) }))]); }, true),
  arrange: tool('arrange', 'Arrange', (b) => { openMenu(b, 'Arrange', arrange('bar')); }, true),
};
$('tools').append(bar.el, gap(), el('span', { class: 'two' }, T.undo, T.redo), gap(), T.color, T.fill, T.lines, T.size, T.arrange);

// ---- the menus: Arrange, and a right click
function arrange(from: 'bar' | 'shape'): Part[] {
  const l = ed!.chosen(), some = l.length > 0, many = ed!.units() > 1, full = from === 'bar', all = ed!.all(), go = (id: string, label: string, f: () => void, off: boolean, key?: string): Row => ({ id, label, off, ...(key ? { key } : {}), run: back(f) });
  return [go('front', 'To the front', () => { ed!.layer('front'); }, !some, '\u2325\u2318]'), go('up', 'Forward', () => { ed!.layer('up'); }, !some, '\u2318]'), go('down', 'Backward', () => { ed!.layer('down'); }, !some, '\u2318['), go('back', 'To the back', () => { ed!.layer('back'); }, !some, '\u2325\u2318['), '-',
    go('group', 'Group', () => { ed!.group(true); }, l.length < 2 || (!!l[0]!.group && l.every((s) => s.group === l[0]!.group)), '\u2318G'), go('ungroup', 'Ungroup', () => { ed!.group(false); }, !l.some((s) => s.group), '\u21e7\u2318G'), ...(full || many ? [{ head: 'Align' }, ...([['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']] as const).map(([k, label]) => go(`a-${k}`, label, () => { ed!.align(k); }, !many)),
      go('across', 'Space evenly across', () => { ed!.align('across'); }, ed!.units() < 3), go('along', 'Space evenly down', () => { ed!.align('down'); }, ed!.units() < 3)] : []), ...(full ? ['-' as const, go('all', 'Select all', () => { ed!.selectAll(); }, !all, '\u2318A')] : [])];
}
function boardMenu(from: HTMLElement, at: { x: number; y: number }): void {
  if (!ed) return; const l = ed.chosen(), s = l.length === 1 ? l[0]! : null, fixed = ed.fixed(), link = s?.link ?? ''; if (fixed) { openMenu(from, 'Board', [{ id: 'fit', label: 'Fit all', key: '0', run: back(() => { ed!.fit(); }) }], undefined, at); return; }
  openMenu(from, l.length ? 'Shape' : 'Board', l.length ? [...(s && s.k !== 'pen' && s.k !== 'picture' ? [{ id: 'words', label: 'Words', key: '\u21a9', run: () => { setTimeout(() => { ed!.type(s.id); }); } } as Row] : []), ...(link ? [{ id: 'link', label: 'Open the link', note: new URL(link).host, run: () => { window.open(link, '_blank', 'noopener,noreferrer'); } } as Row] : []), { id: 'copy', label: 'Duplicate', key: '\u2318D', run: back(() => { ed!.copy(); }) }, { id: 'drop', label: 'Delete', key: '\u232b', run: back(() => { ed!.remove(); }) }, '-', ...arrange('shape')]
    : [{ id: 'all', label: 'Select all', key: '\u2318A', off: !ed.all(), run: back(() => { ed!.selectAll(); }) }, { id: 'fit', label: 'Fit all', key: '0', run: back(() => { ed!.fit(); }) }], undefined, at);
}

// ---- the line under the board
const press = (label: string, k: string, f: () => void) => el('button', { type: 'button', class: 'cb-i sm', 'aria-label': label, onmousedown: (e: Event) => e.preventDefault(), onclick: f }, icon(PATHS[k]!)), share = el('span', { class: 'share' }); $('zoom').append(press('Smaller', 'out', () => { ed?.zoom(ed.view().z / 1.25); }), share, press('Bigger', 'in', () => { ed?.zoom(ed.view().z * 1.25); }), btn('Fit all', () => { ed?.fit(); }, 'k-btn sm'));
let painting = false; function paint(): void { if (painting) return; painting = true; requestAnimationFrame(() => { painting = false; draw(); }); }
function draw(): void {
  if (!ed || !doc.cur) return; const n = ed.all(), l = ed.chosen().length, can = ed.can(); T.undo.disabled = !can.undo; T.redo.disabled = !can.redo; bar.set(ed.tool()); share.textContent = `${Math.round(ed.view().z * 100)}%`; $('count').textContent = `${n} ${n === 1 ? 'shape' : 'shapes'}${l ? ` \u00b7 ${l} selected` : ''}`;
}
doc.start();
