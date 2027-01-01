// The Sheets window: tabs of cells. The list, the files, the versions and the saving are papers.ts, which Docs has too; the editor is sheets-edit.ts, the desk's side is desk/sheets.ts.
import { apply, at, bookOf, boxOf, clean, colName, diff, entry, Grid, restyle, tabName, typed } from '../sheets-core.ts';
import type { Book, Box, Cell, Part as Whole } from '../sheets-core.ts';
import { laid } from '../docs-sync.ts';
import { help } from '../formula-help.ts';
import { rove, pill } from '../kit.ts';
import { openMenu } from '../menu.ts';
import type { Menu, Part, Row as Line } from '../menu.ts';
import { editor } from '../sheets-edit.ts';
import type { At, SheetEditor } from '../sheets-edit.ts';
import { draft, same, SHEETS } from '../sheets-wire.ts';
import { $, COLORS, icon, LIGHT, papers, PATHS as SHARED, small, swatches } from './papers.ts';
import { el } from './window.ts';

let ed: SheetEditor | null = null;
const fx = $<HTMLInputElement>('fx'), here = $<HTMLInputElement>('at');
const doc = papers({
  name: 'sheets', msg: 'sheet', one: 'Sheet', many: 'sheets', wire: SHEETS, clean, same, mend: true, draft, file: /\.(xlsx|csv)$/i, as: [['xlsx', 'Excel'], ['csv', 'CSV']], size: (n) => `${n} ${n === 1 ? 'cell' : 'cells'}`,
  async load() { return ed = await editor($('ed'), { changed: (c) => { doc.line?.typed(c as any); }, moved: paint, typing: follow, said: doc.note, say: doc.say, ask: doc.question, unask: doc.passed, about: (t) => { wrong = t; clearTimeout(adding); adding = setTimeout(add, 150); }, filter: (c, p) => { filterMenu(c, p); } }); },
  opened: paint, took: paint, around(old) { if (!old) ed?.look(null); $('bar').hidden = !!old || !!doc.cur?.deleted; $('plus').hidden = !!old || !!doc.cur?.deleted; tabs(); },
  see(old) { const b = bookOf(old.delta); ed!.look(b); if (old.ask) { const op = diff(ed!.now(), bookOf(old.delta)).find((x) => x.o === 'cells'); if (op?.o === 'cells') { ed!.tab(op.t); const r = Number(Object.keys(op.c)[0]); ed!.find(r, Number(Object.keys(op.c[r]!)[0])); } } },
  go: (at) => ('tab' in at ? ed!.spot(at.tab, at.box) : null), picked: () => { const a = ed!.at(); return a && { tab: a.tab.id, box: a.box }; },
  marks(ask, now) {   // what is new or other is green, what goes is red
    const is = bookOf(now), to = apply(is, laid(Grid as any, ask.base, ask.delta, now).ops as any), cells = diff(is, to).filter((x) => x.o === 'cells');
    return [{ book: apply(to, cells.map((x) => ({ ...x, c: Object.fromEntries(Object.entries(x.c).map(([r, l]) => [r, Object.fromEntries(Object.entries(l).map(([c, v]) => [c, v ? { ...v, s: restyle(v.s, { g: '#b7ebc0' }) } : { ...is.tabs.find((t) => t.id === x.t)?.cells[r as any]?.[c as any], s: 'k|g#fad2cf' }]))])) }))) }] as Whole[];
  },
  query: () => `&tab=${encodeURIComponent(ed?.at()?.tab.id ?? '')}`, give: () => ({ label: (ed?.book().tabs.length ?? 1) > 1 ? 'Give this tab to a chat' : 'Give to a chat', tab: ed?.at()?.tab.id ?? '' }),
  menu: () => [{ id: 'find', label: 'Find', key: '\u2318F', run: () => { setTimeout(finder); } }],
});

// ---- the tools
const PATHS: Record<string, string> = {
  ...SHARED, color: 'M5 20h14M8 16l4-11 4 11M9.5 12h5', fill: 'm12 3 7 7-7 7-7-7 7-7M3 21h18', filter: 'M4 5h16l-6 8v6l-4-2v-4L4 5',
};
const run = (id: string, p: object = {}) => { ed?.run(`sheet.command.${id}`, p); ed?.focus(); }, gap = () => el('span', { class: 'gap' });
const tool = (k: string, label: string, press: (b: HTMLElement) => void) => { const b = el('button', { type: 'button', class: 'cb-i', 'data-t': k, 'aria-label': label, onmousedown: (e: Event) => e.preventDefault(), onclick: () => { press(b); } }, icon(PATHS[k]!)); return b as HTMLButtonElement; };
const SHAPES = [['', 'Plain'], ['#,##0', '1,234'], ['#,##0.00', '1,234.50'], ['0%', '12%'], ['0.0%', '12.5%'], ['$#,##0.00', '$1,234.50'], ['\u20ac#,##0.00', '\u20ac1,234.50'], ['yyyy-mm-dd', '2027-01-31'], ['dd/mm/yyyy', '31/01/2027'], ['d mmm yyyy', '31 Jan 2027'], ['hh:mm', '14:30'], ['yyyy-mm-dd hh:mm', '2027-01-31 14:30'], ['@', 'Words']] as const;
const shape = pill('shape', 'Number format', (n) => { const a = ed?.at(); if (!a) return; range(a.box, a)?.setNumberFormat(n || 'General'); ed?.focus(); }); shape.el.id = 'shape'; shape.set(SHAPES, '');
const range = (b: Box, a: At) => ed?.sheet()?.getRange({ unitId: ed.wb.getId(), sheetId: a.tab.id, startRow: b[0], startColumn: b[1], endRow: b[2], endColumn: b[3], ...(a.whole === 'col' ? { rangeType: 2 } : a.whole === 'row' ? { rangeType: 1 } : {}) });
const align = tool('left', 'Align', (b) => { const h = ed?.at()?.look.h ?? ''; openMenu(b, 'Align', ([['', 'Auto', 'left', 0], ['l', 'Left', 'left', 1], ['c', 'Centre', 'center', 2], ['r', 'Right', 'right', 3]] as const).map(([k, label, p, value]) => ({ id: `a${k}`, label, on: h === k, icon: small(PATHS[p]!), run: () => { run('set-horizontal-text-align', { value }); } }))); });
const color = (b: HTMLElement) => { swatches(b, 'Colour', COLORS, (c) => { if (c) run('set-range-text-color', { value: c }); else run('reset-range-text-color'); }); }, fill = (b: HTMLElement) => { swatches(b, 'Fill', LIGHT, (c) => { if (c) run('set-background-color', { value: c }); else run('reset-background-color'); }); };
const T = { undo: tool('undo', 'Undo', () => { ed?.api.undo(); ed?.focus(); }), redo: tool('redo', 'Redo', () => { ed?.api.redo(); ed?.focus(); }), bold: tool('bold', 'Bold', () => { run('set-range-bold'); }), italic: tool('italic', 'Italic', () => { run('set-range-italic'); }), underline: tool('underline', 'Underline', () => { run('set-range-underline'); }), color: tool('color', 'Colour', color), fill: tool('fill', 'Fill', fill), filter: tool('filter', 'Filter', () => { filter(); }), more: tool('more', 'More', (b) => { cellMenu(b); }) };
$('tools').append(T.undo, T.redo, gap(), shape.el, gap(), T.bold, T.italic, T.underline, T.color, T.fill, align, gap(), T.filter, T.more);

// ---- rows, columns and cells: More, and a right click
const lots = (n: number, one: string) => (n === 1 ? one : `${n} ${one}s`), Lots = (n: number, one: string) => (n === 1 ? one[0]!.toUpperCase() + one.slice(1) : lots(n, one));
function cellMenu(from: HTMLElement, p?: { x: number; y: number }): void {
  const a = ed?.at(), s = ed?.sheet(); if (!a || !s || doc.old || doc.cur?.deleted) return; const [r, c, r2, c2] = a.box, rows = r2 - r + 1, cols = c2 - c + 1, merged = Object.keys(a.tab.p).some((k) => { const m = /^m(\d+),(\d+)$/.exec(k), e = a.tab.p[k] as [number, number]; return m && Number(m[1]) <= r2 && e[0] >= r && Number(m[2]) <= c2 && e[1] >= c; }), hid = (k: string, n: number, m: number) => { for (let i = n; i <= m; i++) if (a.tab.p[`${k}${i}`]) return true; return false; };
  const go = (id: string, label: string, f: () => void, more: Partial<Line> = {}): Line => ({ id, label, run: () => { f(); ed?.focus(); }, ...more }), sort = (type: 'asc' | 'desc') => { sortBy(c, type); }, f = a.tab.p.freeze as [number, number] | undefined, froze = f && f[0] === r && f[1] === c;
  const row: Part[] = [{ head: 'Rows' }, go('above', `${Lots(rows, 'row')} above`, () => { s.insertRowsBefore(r, rows); }), go('below', `${Lots(rows, 'row')} below`, () => { s.insertRowsAfter(r2, rows); }), go('noRow', `Delete ${lots(rows, 'row')}`, () => { s.deleteRows(r, rows); }, { off: rows >= a.tab.rows }), go('hideRow', `Hide ${lots(rows, 'row')}`, () => { s.hideRows(r, rows); }, { off: rows >= a.tab.rows }), ...(hid('y', Math.max(0, r - 1), r2 + 1) ? [go('showRow', 'Show hidden rows', () => { s.showRows(Math.max(0, r - 1), rows + 2); })] : [])];
  const col: Part[] = [{ head: 'Columns' }, go('left', `${Lots(cols, 'column')} left`, () => { s.insertColumnsBefore(c, cols); }), go('right', `${Lots(cols, 'column')} right`, () => { s.insertColumnsAfter(c2, cols); }), go('noCol', `Delete ${lots(cols, 'column')}`, () => { s.deleteColumns(c, cols); }, { off: cols >= a.tab.cols }), go('hideCol', `Hide ${lots(cols, 'column')}`, () => { s.hideColumns(c, cols); }, { off: cols >= a.tab.cols }), ...(hid('x', Math.max(0, c - 1), c2 + 1) ? [go('showCol', 'Show hidden columns', () => { s.showColumns(Math.max(0, c - 1), cols + 2); })] : []), go('fit', 'Fit the width', () => { s.autoResizeColumns(c, cols); })];
  const cell: Part[] = ['-', go('az', 'Sort A to Z', () => { sort('asc'); }), go('za', 'Sort Z to A', () => { sort('desc'); }), go('freeze', froze ? 'Unfreeze' : 'Freeze to here', () => { if (froze) s.cancelFreeze(); else s.setFreeze({ startRow: r || -1, startColumn: c || -1, ySplit: r, xSplit: c }); }, { off: !froze && !r && !c }), merged ? go('split', 'Split cells', () => { run('remove-worksheet-merge'); }) : go('join', 'Join cells', () => { run('add-worksheet-merge-all'); }, { off: rows * cols < 2 }), go('wrap', 'Wrap', () => { run('set-text-wrap', { value: a.look.w ? 1 : 3 }); }, { on: !!a.look.w }), go('lines', 'Lines around', () => { run('set-border-basic', { value: a.look.e ? { type: 'none', activeBorderType: true, color: '#000000', style: 0 } : { type: 'all', activeBorderType: true, color: '#5f6368', style: 1 } }); }, { on: !!a.look.e }), '-', go('empty', 'Empty', () => { run('clear-selection-content'); }, { key: '\u232b' }), go('plain', 'Clear format', () => { run('clear-selection-format'); })];
  openMenu(from, 'More', a.whole === 'row' ? [...row, ...cell] : a.whole === 'col' ? [...col, ...cell] : [...row, ...col, ...cell], undefined, p);
}
$('ed').addEventListener('contextmenu', (e) => { e.preventDefault(); const p = { x: e.clientX, y: e.clientY }; setTimeout(() => { cellMenu($('ed'), p); }); }, true);

// ---- sort and filter
// What is sorted: the filter's rows, else the marked ones when there are several, else all that hangs together with this cell. A first row that is bold or frozen, or of words over numbers, is a head and stays.
function area(a: At, c: number): Box { const f = a.tab.p.filter as { at: Box } | undefined; if (f && c >= f.at[1] && c <= f.at[3]) return [f.at[0] + 1, f.at[1], f.at[2], f.at[3]]; let b = a.box; if (a.whole === 'col' || b[2] === b[0]) { const g = ed!.sheet().getRange(a.whole ? firstOf(a, c) : a.r, c).getDataRegion().getRange(); b = [g.startRow, g.startColumn, g.endRow, g.endColumn]; } return head(a, b) ? [b[0] + 1, b[1], b[2], b[3]] : b; }
const firstOf = (a: At, c: number): number => Number(Object.keys(a.tab.cells).find((r) => a.tab.cells[r as any]![c]) ?? 0);
function head(a: At, b: Box): boolean { if (b[2] <= b[0]) return false; if ((a.tab.p.freeze as number[] | undefined)?.[0] === b[0] + 1) return true; const one = a.tab.cells[b[0]] ?? {}, two = a.tab.cells[b[0] + 1] ?? {}, num = (x?: Cell) => typeof x?.v === 'number' || !!x?.f; let bold = true, over = false; for (let c = b[1]; c <= b[3]; c++) { if (num(one[c])) return false; if (one[c] && !/(^|\|)b(\||$)/.test(one[c]!.s ?? '')) bold = false; if (num(two[c])) over = true; } return bold || over; }
function sortBy(c: number, type: 'asc' | 'desc'): void { const a = ed?.at(); if (!a) return; const b = area(a, c); if (b[2] < b[0]) return; run('sort-range', { unitId: ed!.wb.getId(), subUnitId: a.tab.id, range: { startRow: b[0], startColumn: b[1], endRow: b[2], endColumn: b[3] }, orderRules: [{ type, colIndex: c }], hasTitle: false }); }
function filter(): void { const a = ed?.at(), s = ed?.sheet(); if (!a || !s) return; if (s.getFilter()) { s.getFilter().remove(); ed!.focus(); return; } let b = a.box; if (b[0] === b[2]) { const g = s.getRange(a.r, a.c).getDataRegion().getRange(); b = [g.startRow, g.startColumn, g.endRow, g.endColumn]; } if (b[2] <= b[0]) { doc.note('Nothing to filter here'); return; } s.getRange(b[0], b[1], Math.min(b[2], a.tab.rows - 1) - b[0] + 1, b[3] - b[1] + 1).createFilter(); ed!.focus(); }
function filterMenu(c: number, p: { x: number; y: number }): void {
  const a = ed?.at(), s = ed?.sheet(), f = a?.tab.p.filter as { at: Box; by: Record<string, string[]> } | undefined; if (!a || !f || doc.old || doc.cur?.deleted) return; const g = s.getFilter(), others = Object.keys(f.by).map(Number).filter((k) => k !== c), text = (r: number, k: number) => ed!.text(r, k), count = new Map<string, number>();
  for (let r = f.at[0] + 1; r <= f.at[2] && count.size < 2000; r++) if (others.every((k) => f.by[k]!.includes(text(r, k)))) { const t = text(r, c); count.set(t, (count.get(t) ?? 0) + 1); }
  const all = [...count].sort((x, y) => x[0].localeCompare(y[0], undefined, { numeric: true })); let on = new Set(f.by[c] ?? all.map(([t]) => t)), m: Menu | null = null;
  const put = () => { if (all.every(([t]) => on.has(t))) g.removeColumnFilterCriteria(c); else g.setColumnFilterCriteria(c, { colId: c, filters: { ...(on.has('') ? { blank: true } : {}), filters: [...on].filter(Boolean) } }); m?.set(rows(), 'Search'); return false as const; };
  const rows = (): Part[] => [{ id: 'az', label: 'Sort A to Z', run: () => { sortBy(c, 'asc'); } }, { id: 'za', label: 'Sort Z to A', run: () => { sortBy(c, 'desc'); } }, '-', { id: 'all', label: 'All', on: all.every(([t]) => on.has(t)), run: () => { on = new Set(all.every(([t]) => on.has(t)) ? [] : all.map(([t]) => t)); return put(); } }, ...all.map(([t, n], i): Line => ({ id: `v${i}`, label: t || 'Empty', note: String(n), on: on.has(t), run: () => { if (on.has(t)) on.delete(t); else on.add(t); return put(); } }))];
  m = openMenu($('ed'), `Filter ${colName(c)}`, rows(), 'Search', p);
}

// ---- the field over the sheet: which cell, and what is in it
let painting = false;
function paint(): void { if (painting) return; painting = true; requestAnimationFrame(() => { painting = false; draw(); }); }
let told = '';
function draw(): void {
  const a = ed?.at(); if (!a || !doc.cur) return; tabs(); const many = a.box[0] !== a.box[2] || a.box[1] !== a.box[3];
  if (document.activeElement !== here) here.value = at(a.r, a.c); if (document.activeElement !== fx && !a.typing) fx.value = entry(a.cell);
  T.undo.disabled = !a.undo; T.redo.disabled = !a.redo; T.bold.setAttribute('aria-pressed', String(!!a.look.b)); T.italic.setAttribute('aria-pressed', String(!!a.look.i)); T.underline.setAttribute('aria-pressed', String(!!a.look.u)); T.filter.setAttribute('aria-pressed', String(!!a.tab.p.filter)); align.replaceChildren(icon(PATHS[a.look.h === 'c' ? 'center' : a.look.h === 'r' ? 'right' : 'left']!));
  const n = a.look.n ?? ''; if (shape.value() !== n) shape.set(SHAPES, n, SHAPES.some(([k]) => k === n) ? '' : 'Other'); const sig = `${a.tab.id} ${a.box.join()}`; if (sig !== told || many) { told = sig; clearTimeout(adding); adding = setTimeout(add, 150); }
}
let adding: ReturnType<typeof setTimeout> | undefined, wrong = '';   // wrong: why the one cell that is chosen shows an error
function add(): void {
  const a = ed?.at(), out = $('count'); if (!a) return; const [r, c, r2, c2] = a.box; out.textContent = ''; if (r === r2 && c === c2) { out.textContent = wrong; return; } let n = 0, k = 0, sum = 0; const s = ed!.sheet(), m = s.getSheet().getCellMatrix(), last = Math.min(r2, m.getLength() - 1); if ((last - r + 1) * (c2 - c + 1) > 400000) return;
  for (let i = r; i <= last; i++) for (let j = c; j <= c2; j++) { const x = m.getValue(i, j), v = x?.v; if (v === undefined || v === null || v === '') continue; n++; if (typeof v === 'number' && x.t !== 3 && x.t !== 1 && x.t !== 4) { k++; sum += v; } } const say = (x: number) => String(Number(x.toPrecision(12)));
  out.textContent = [k ? `Sum ${say(sum)}` : '', k > 1 ? `Average ${say(Number((sum / k).toPrecision(6)))}` : '', n ? `Count ${n}` : ''].filter(Boolean).join(' \u00b7 ');
}
// What is typed stands in the cell and in this field at once, wherever the keyboard is. `cell`: the field has it; `held`: the cell shows what the field has.
let cell: At | null = null, held = false; const under = (r: DOMRect) => ({ left: r.left, top: r.top, bottom: r.bottom });
const tips = help(() => ed?.functions ?? new Map(), (t, at) => { if (cell) { fx.value = t; fx.setSelectionRange(at, at); both(); } else ed?.open.write(t, at); });
function follow(): void { if (cell) return; const c = ed?.open; if (!c?.on) { tips.hide(); return; } const t = c.text(), r = c.box(); if (document.activeElement !== fx) fx.value = t; if (r) tips.show(t, c.caret(), under(r)); }
const guide = () => { if (cell && document.activeElement === fx) tips.show(fx.value, fx.selectionStart === fx.selectionEnd ? fx.selectionEnd ?? 0 : 0, under(fx.getBoundingClientRect())); };
const both = () => { if (!cell || !ed) return; held = true; ed.open.fill(fx.value, fx.selectionEnd ?? fx.value.length); guide(); };
// The words here are drawn a moment after the cell has them, and never over the keyboard: so they are made right as it comes, or a quick press after Escape would type on with the words that were thrown away.
fx.addEventListener('focus', () => { if (cell || !ed) return; cell = ed.at(); if (!cell) return; const now = ed.open.on ? ed.open.text() : entry(cell.cell); if (fx.value !== now) fx.value = now; });
fx.addEventListener('input', both); document.addEventListener('selectionchange', () => { if (document.activeElement === fx) guide(); });
const leave = (keep: boolean, dr = 0, dc = 0) => { const a = cell; cell = null; tips.hide(); if (held) { held = false; ed?.open.shut(); } if (a && ed) { if (keep && fx.value !== entry(a.cell)) { ed.tab(a.tab.id); ed.set(a.r, a.c, typed(fx.value, a.cell)); } if (dr || dc) ed.find(Math.max(0, Math.min(a.tab.rows - 1, a.r + dr)), Math.max(0, Math.min(a.tab.cols - 1, a.c + dc))); } };
fx.addEventListener('blur', () => { if (!cell) return; leave(true); paint(); });
// A press on the sheet while a formula is typed up here: the cell goes on with it, so the press puts in the cells that are meant.
$('ed').addEventListener('pointerdown', () => { if (held && fx.value[0] === '=') { cell = null; held = false; tips.hide(); ed?.open.hand(); } }, true);
// Before the editor sees a key: what the menu of functions takes. The menu is made to fit what stands there now, or a quick Enter after =C3 would take the first name with a C.
window.addEventListener('keydown', (e) => { if (!tips.up()) return; if (cell) guide(); else follow(); if (tips.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
fx.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); leave(true, e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0, e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0); ed?.focus(); } else if (e.key === 'Escape') { e.preventDefault(); leave(false); ed?.focus(); paint(); } });
here.addEventListener('focus', () => { here.select(); });
here.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); ed?.focus(); paint(); } else if (e.key === 'Enter') { e.preventDefault(); const b = boxOf(here.value), a = ed?.at(); if (b && a && b[2] < a.tab.rows && b[3] < a.tab.cols) { ed!.find(b[0], b[1]); if (b[0] !== b[2] || b[1] !== b[3]) ed!.sheet().setActiveRange(range(b, { ...a, whole: '' })); ed!.focus(); } else doc.note('There is no such cell'); } });

// ---- the tabs
let strip = '';
function tabs(): void {
  const b = ed?.book(), cur = ed?.at()?.tab.id; if (!b || !doc.cur) return; const all = b.tabs.filter((t) => !t.p.hide), sig = JSON.stringify([cur, all.map((t) => [t.id, t.name, t.p.color]), !!doc.old]); if (sig === strip) return; strip = sig; const bar = $('strip');
  bar.replaceChildren(...all.map((t) => { const x = el('button', { type: 'button', class: 'k-tab', role: 'tab', 'data-k': `t-${t.id}`, 'aria-selected': String(t.id === cur), onclick: () => { ed?.tab(t.id); }, ondblclick: () => { rename(x, t.id, t.name); }, oncontextmenu: (e: Event) => { e.preventDefault(); e.stopPropagation(); const p = e as MouseEvent; ed?.tab(t.id); tabMenu(x, t.id, { x: p.clientX, y: p.clientY }); } }, ...(t.p.color ? [hue(String(t.p.color))] : []), el('span', { class: 'tt' }, t.name)); return x; })); rove(bar); bar.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
const hue = (c: string) => { const s = el('span', { class: 'hue' }); s.style.background = c; return s; };
function rename(from: HTMLElement, id: string, was: string): void {
  if (doc.old || doc.cur?.deleted) return; const f = el('input', { class: 'k-find', type: 'text', 'aria-label': 'Name', value: was, spellcheck: 'false', autocomplete: 'off' }) as HTMLInputElement;
  const m = openMenu(from, 'Rename', [{ body: el('form', { class: 'few', onsubmit: (e: Event) => { e.preventDefault(); const to = tabName(f.value); m?.close(); if (!to || to === was) return; if (ed!.book().tabs.some((t) => t.id !== id && t.name.toLowerCase() === to.toLowerCase())) { doc.note('There is a tab of that name'); return; } ed!.wb.getSheetBySheetId(id).setName(to); ed!.focus(); } }, f, el('button', { type: 'submit', class: 'k-btn' }, 'Rename')) }]); f.focus(); f.select();
}
function tabMenu(from: HTMLElement, id: string, p: { x: number; y: number }): void {
  const b = ed!.book(), i = b.tabs.findIndex((t) => t.id === id), t = b.tabs[i]!, wb = ed!.wb, s = wb.getSheetBySheetId(id), seen = b.tabs.filter((x) => !x.p.hide).length, hid = b.tabs.filter((x) => x.p.hide); if (doc.old || doc.cur?.deleted) return;
  openMenu(from, t.name, [{ id: 'rename', label: 'Rename', run: () => { setTimeout(() => { rename(from.isConnected ? from : $('strip'), id, t.name); }); } }, { id: 'copy', label: 'Duplicate', run: () => { wb.duplicateSheet(s); } }, { id: 'back', label: 'Move left', off: i < 1, run: () => { wb.moveSheet(s, i - 1); } }, { id: 'on', label: 'Move right', off: i >= b.tabs.length - 1, run: () => { wb.moveSheet(s, i + 1); } }, { id: 'hue', label: 'Colour', more: true, run: () => { setTimeout(() => { swatches($('plus'), 'Colour', COLORS, (c) => { s.setTabColor(c); }); }); } }, '-', { id: 'hide', label: 'Hide', off: seen < 2, run: () => { s.hideSheet(); } }, ...hid.map((x) => ({ id: `show-${x.id}`, label: `Show ${x.name}`, run: () => { wb.getSheetBySheetId(x.id).showSheet(); } })), { id: 'drop', label: 'Delete', off: seen < 2, run: () => { wb.deleteSheet(s); } }], undefined, p);
}
$('plus').addEventListener('click', () => { if (!ed) return; const has = new Set(ed.book().tabs.map((t) => t.name)); let n = has.size + 1; while (has.has(`Sheet${n}`)) n++; ed.wb.insertSheet(`Sheet${n}`); ed.focus(); });

// ---- find: in what the cells show, over all tabs
let hits: { t: string; r: number; c: number }[] = [], hit = 0;
function seek(step = 0): void {
  if (!ed) return; const w = $<HTMLInputElement>('what').value.toLowerCase(), was = ed.at(); if (!step) { hits = []; hit = 0; if (w) for (const t of ed.book().tabs) if (!t.p.hide) { const s = ed.wb.getSheetBySheetId(t.id); for (const r in t.cells) for (const c in t.cells[r]) { const x = t.cells[r]![c]!; if ((typeof x.v === 'string' && !x.f ? x.v : x.v === undefined && !x.f ? '' : String(s.getRange(Number(r), Number(c)).getDisplayValue() ?? '')).toLowerCase().includes(w)) hits.push({ t: t.id, r: Number(r), c: Number(c) }); } } const from = hits.findIndex((h) => h.t === was?.tab.id && (h.r > was.r || (h.r === was.r && h.c >= was.c))); hit = from < 0 ? 0 : from; }
  else if (hits.length) hit = (hit + step + hits.length) % hits.length; $('hits').textContent = !w ? '' : hits.length ? `${hit + 1} of ${hits.length}` : 'None'; const h = hits[hit]; if (h && ed.book().tabs.some((t) => t.id === h.t && h.r < t.rows && h.c < t.cols)) { if (h.t !== was?.tab.id) ed.tab(h.t); ed.find(h.r, h.c); }
}
function finder(): void { if (!doc.cur) return; $('find').hidden = false; const f = $<HTMLInputElement>('what'); f.focus(); f.select(); }
const noFind = () => { $('find').hidden = true; ed?.focus(); }; let seeking: ReturnType<typeof setTimeout> | undefined;
$('what').addEventListener('input', () => { clearTimeout(seeking); seeking = setTimeout(seek, 150); }); $('find').addEventListener('submit', (e) => { e.preventDefault(); if (hits.length) seek(1); else seek(); }); $('next').addEventListener('click', () => { seek(1); }); $('prev').addEventListener('click', () => { seek(-1); }); $('shut').addEventListener('click', noFind);
$('what').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); noFind(); } else if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); seek(-1); } });
document.addEventListener('keydown', (e) => { if (!e.metaKey || e.key !== 'f') return; e.preventDefault(); e.stopPropagation(); finder(); }, true);
doc.start();
