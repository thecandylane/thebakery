// The editor of Sheets: Univer's free part (vendor/univer, made by desk/sheets/build.ts) with none of its bars. What it shows is a sheet of sheets-core.ts; what the owner does in it comes out as the small steps the desk keeps.
// `here` is the sheet as the owner has it. `seen` is what stands in Univer: the same, but while a cell is being typed in and another side moved rows, Univer waits, so that no word lands in a wrong cell.
import { apply, bookOf, clean, cleanOps, diff, eq, Grid, isWhole, reaches, rebase, styleOf } from './sheets-core.ts';
import type { Book, Box, Cell, Part, SheetOp, Style, Tab } from './sheets-core.ts';
import { fromCell, fromCells, fromFilter, fromProps, toCell, toGrid } from './sheets-grid.ts';

export interface At { tab: Tab; box: Box; r: number; c: number; whole: '' | 'row' | 'col'; cell?: Cell; look: Style; undo: boolean; redo: boolean; typing: boolean }
export interface Ways {
  changed(c: Grid): void; moved(): void; said(why: string): void;   // moved: the selection, the tab, or what stands in it
  say(text: string): void; about(text: string): void; ask(text: string, yes: string): Promise<boolean>; unask(): void;   // say: a notice. about: what is wrong in the cell that is chosen. ask: before something is done; unask: it no longer matters
  filter(col: number, at: { x: number; y: number }): void;          // a funnel was pressed
  typing(): void;                                                   // a cell was opened or closed, or other words or the caret stand in it
}
export type SheetEditor = Awaited<ReturnType<typeof editor>>;

const OPEN = '__INTERNAL_EDITOR__DOCS_NORMAL', BIG = 5000, FULL = /insert-row|insert-col|remove-rows|remove-col|move-|reorder|merge|filter|insert-sheet|remove-sheet|copy-worksheet|worksheet-order|sheet-name|worksheet-name|frozen|hidden|visible|row-data|col-data|row-height|col-width|is-auto|tab-color|gridlines|-count|numfmt/;
// What the editor may say, by its own name for it, in our words. All else it would say is left out (desk/sheets/editor.ts).
const JOINED = 'Joined cells are in the way', NOT = 'This cannot be worked out', OVER = 'sheets-ui.info.overwriteCellContent', WORDS: Record<string, string> = {
  'sheets-ui.clipboard.paste.exceedMaxCells': 'This sheet is too big', 'sheets-ui.clipboard.paste.overlappingMergedCells': JOINED, 'sheets.info.acrossMergedCell': JOINED, 'sheets.info.partOfCell': JOINED,
  'sheets-filter.command.not-valid-filter-range': 'Nothing to filter here', 'sheets-filter.msg.filter-header-forbidden': 'The top row of a filter stays in its place', [OVER]: 'There is something there already',
  ...Object.fromEntries(Object.entries({ divByZero: 'Divided by zero', name: 'A name in this formula is not known', value: 'The formula got the wrong kind of value', num: 'A number in this formula does not work', na: 'The value was not found', cycle: 'This formula counts itself in', ref: 'The formula points to a cell that is gone', spill: 'There is no room for the results', calc: NOT, null: 'These ranges do not meet' }).map(([k, w]) => [`sheets-formula-ui.error.${k}`, w])),
  'sheets-formula-ui.calculation.circular': 'This formula counts itself in',
};
export async function editor(box: HTMLElement, o: Ways) {
  if (!document.querySelector('link[data-univer]')) await new Promise<void>((done, fail) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.univer = ''; l.href = new URL('./vendor/univer/univer.css', import.meta.url).href; l.onload = () => done(); l.onerror = () => { l.remove(); fail(new Error('The editor did not load')); }; document.head.prepend(l); });
  const { start } = await import('./vendor/univer/univer.js' as string).catch(() => { throw new Error('The editor did not load'); }) as { start(c: HTMLElement, says: object): any };
  const u = start(box, { words: WORDS, say: o.say, cell: o.about, ask: (text: string) => ask(text), copyRefused: () => { o.say('Copying was not allowed'); } }), { api, commands } = u;
  let here: Book = bookOf([]), seen = here, behind: SheetOp[] | null = null, wb: any = null, n = 0, quiet = 0, locked = false, shown = false, undo = { undos: 0, redos: 0 }, typing = false;   // shown: something else than here stands in Univer, an older version
  const cells = new Map<string, Map<number, Set<number>>>(), full = new Set<string>(); let steps: SheetOp[] = [], due = false, order = false;
  const names = (id: string) => seen.tabs.find((t) => t.id === id)?.name ?? ''; Grid.names = (id) => here.tabs.find((t) => t.id === id)?.name ?? names(id);
  let last = { x: 0, y: 0 }; u.quiet(true); box.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY }; u.quiet(false); }, true);

  // It asks before cells are moved over others, and then moves them in whatever tab is in front. So the question stands only while the sheet is as it was.
  let asked: { n: number; tab: string; seen: Book } | null = null; const still = () => !!asked && !shown && !locked && asked.n === n && asked.seen === seen && asked.tab === act()?.getSheetId();
  const ask = async (text: string): Promise<boolean> => { if (due) flush(); asked = { n, tab: act()?.getSheetId(), seen }; const mine = asked, yes = await o.ask(text, 'Write over'); if (due) flush(); const good = yes && asked === mine && still(); if (asked === mine) asked = null; return good; };
  const moved = () => { if (asked && !still()) { asked = null; o.unask(); } o.moved(); };

  // ---- Univer's sheet as ours
  const sheet = (id: string): any => wb?.getSheetBySheetId(id), styles = (s: any) => wb.getWorkbook().getStyles().get(s);
  const cellOf = (s: any, r: number, c: number): Cell | null => { const x = s.getSheet().getCellMatrix().getValue(r, c); return fromCell(x, styles, x?.si ? s.getRange(r, c).getFormula() : undefined); };
  const tabOf = (id: string): Tab | null => {
    const s = sheet(id); if (!s) return null; const f = s.getFilter(), g = f?.getRange().getRange(), by = g && { ref: g, filterColumns: Array.from({ length: g.endColumn - g.startColumn + 1 }, (_, i) => ({ colId: i, x: f.getColumnFilterCriteria(g.startColumn + i) })).filter((y) => y.x?.filters).map((y) => ({ colId: y.colId, filters: y.x.filters })) };
    return { id, ...fromProps(s.getSheet().getConfig(), by ?? null), cells: fromCells(s.getSheet().getCellMatrix().getMatrix(), styles, (r, c) => s.getRange(r, c).getFormula()) };
  };
  // What was done since the last look, as steps: rows and columns that came or went as they came, then what else is different.
  const flush = (): void => {
    due = false; if (!wb || shown) { steps = []; cells.clear(); full.clear(); order = false; return; }
    let next = steps.length ? apply(seen, cleanOps(steps)) : seen; const out: SheetOp[] = [...steps]; steps = [];
    try {
      if (order) { const tabs = (wb.getSheets() as any[]).map((s) => { const id = s.getSheetId(), t = next.tabs.find((x) => x.id === id); return t && !full.has(id) ? { ...t, name: s.getSheetName() } : tabOf(id)!; }); out.push(...diff(next, { tabs })); next = { tabs }; order = false; }
      else for (const id of full) { const t = tabOf(id), i = next.tabs.findIndex((x) => x.id === id); if (!t || i < 0) continue; const to = { tabs: next.tabs.map((x, k) => (k === i ? t : x)) }; out.push(...diff(next, to)); next = to; }
      const fix: SheetOp[] = [];   // what we do not keep as it was put in: a formula that reaches out, words of many looks
      for (const [id, rows] of cells) { const s = sheet(id), t = next.tabs.find((x) => x.id === id); if (!s || !t || full.has(id)) continue; const c: Record<number, Record<number, Cell | null>> = {}; let some = false; for (const [r, cols] of rows) for (const k of cols) { const v = cellOf(s, r, k); if (eq(v, t.cells[r]?.[k] ?? null)) continue; (c[r] ??= {})[k] = v; some = true; } if (some) out.push({ o: 'cells', t: id, c }); }
      full.clear(); const touched = [...cells]; cells.clear(); const ops = cleanOps(out); if (!ops.length) return;
      seen = apply(seen, ops); clean([{ book: seen }]);
      for (const [id, rows] of touched) { const s = sheet(id), t = seen.tabs.find((x) => x.id === id); if (!s || !t) continue; const c: Record<number, Record<number, Cell | null>> = {}; for (const [r, cols] of rows) for (const k of cols) { const x = s.getSheet().getCellMatrix().getValue(r, k), f = x?.f && !t.cells[r]?.[k]?.f; if (x?.p || f) (c[r] ??= {})[k] = t.cells[r]?.[k] ?? null; if (f) o.said('This formula reaches out of the sheet'); } if (Object.keys(c).length) fix.push({ o: 'cells', t: id, c }); }
      const mine = behind ? rebase(behind, ops, true, names) : ops; here = behind ? apply(here, mine) : seen; if (fix.length) put(fix); o.changed(new Grid(mine)); if (behind && !typing) rise(); moved();
    } catch (e) { full.clear(); cells.clear(); order = false; stand(); o.said((e as Error).message); }   // too big: it stands as it was before
  };
  const rise = () => { setTimeout(() => { if (behind && !typing) { flush(); stand(); } }); };   // after Univer has closed the cell that was open
  const soon = () => { if (!due) { due = true; queueMicrotask(flush); } };
  let telling = false; const told = () => { if (telling) return; telling = true; setTimeout(() => { telling = false; o.typing(); }); };
  commands.onCommandExecuted((x: any, more: any) => {
    const p = x.params ?? {};
    if (p.unitId === OPEN && /^doc\.(mutation\.rich-text-editing|operation\.set-selections)$/.test(x.id)) { told(); return; }
    if (p.unitId && wb && p.unitId !== wb.getId()) return;
    if (x.id === 'sheet.operation.set-cell-edit-visible') { typing = !!p.visible; if (!typing && behind) rise(); moved(); if (!typing) o.typing(); told(); return; }   // closed is told at once: the next letter may open it again before told() is
    if (x.id === 'sheet.operation.set-selections' || x.id === 'sheet.operation.set-worksheet-active') { moved(); return; }
    if (x.type !== 2 || quiet || shown || more?.onlyLocal || more?.fromFormula || !/^sheet\.mutation\./.test(x.id)) return; const id = String(p.subUnitId ?? p.sheetId ?? '');
    if (x.id === 'sheet.mutation.set-range-values') { const m = cells.get(id) ?? new Map<number, Set<number>>(); cells.set(id, m); for (const r in p.cellValue ?? {}) { const s = m.get(Number(r)) ?? new Set<number>(); m.set(Number(r), s); for (const c in p.cellValue[r]) s.add(Number(c)); } soon(); return; }
    if (!FULL.test(x.id) || /auto-height|mark-dirty/.test(x.id)) return;
    const g = p.range, how = /mutation\.(insert|remove)-(rows?|col)$/.exec(x.id);
    if (how && g) { const row = how[2]!.startsWith('row'); steps.push({ o: how[1] === 'insert' ? 'ins' : 'del', t: id, on: row ? 'row' : 'col', at: row ? g.startRow : g.startColumn, n: row ? g.endRow - g.startRow + 1 : g.endColumn - g.startColumn + 1 }); }
    if (/sheet-name|insert-sheet|remove-sheet|worksheet-order|copy-worksheet/.test(x.id)) order = true; if (id && !/remove-sheet/.test(x.id)) full.add(id); if (p.fromSubUnitId ?? p.from?.subUnitId) { full.add(p.from?.subUnitId ?? p.fromSubUnitId); full.add(p.to?.subUnitId ?? p.toSubUnitId); } soon();
  });
  const STAYS = /set-selections|scroll|zoom|worksheet-active|copy$|selection|formula|render|skeleton|highlight|find/, EDITS = /^(sheet|univer|doc)\.(command|operation)\./;
  commands.beforeCommandExecuted((x: any) => {
    if (/toggle-shortcut-panel|open-feature-search/.test(x.id)) throw new u.Stop();   // panels of its own
    if (x.id === 'sheet.operation.open-filter-panel') { const { col } = x.params, p = { x: last.x - 14, y: last.y + 8 }; setTimeout(() => { o.filter(col, p); }); throw new u.Stop(); }
    if (locked && !quiet && EDITS.test(x.id) && (/set-cell-edit-visible|undo|redo|delete|paste|cut/.test(x.id) ? x.params?.visible !== false : /^sheet\.command\./.test(x.id) && !STAYS.test(x.id))) throw new u.Stop();
  });
  u.undo.undoRedoStatus$.subscribe((s: { undos: number; redos: number }) => { undo = s; moved(); });

  // ---- ours into Univer
  const hush = (f: () => void) => { quiet++; try { f(); } finally { quiet--; } };
  const put = (ops: SheetOp[]) => { hush(() => { for (const x of ops) if (x.o === 'cells') { const off: any = {}, on: any = {}; for (const r in x.c) for (const c in x.c[r]) { (off[r] ??= {})[c] = { v: null, f: null, si: null, p: null, t: null, s: null }; const v = x.c[r]![c]; if (v) (on[r] ??= {})[c] = toCell(v); } const say = (cellValue: any) => { commands.syncExecuteCommand('sheet.mutation.set-range-values', { unitId: wb.getId(), subUnitId: x.t, cellValue }); }; say(off); if (Object.keys(on).length) say(on); } }); };
  const scrolled = (s: any) => { try { return s.getScrollState(); } catch { return null; } };   // right after the page opened, Univer does not know it yet: nothing was scrolled
  const able = async <T>(f: () => T | Promise<T>): Promise<T> => { for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n > 40) throw e; await new Promise((r) => setTimeout(r, 100)); } };   // the same: it can soon scroll and measure
  // The whole sheet anew. The tab, the selection and the place stay where they can. What was done before cannot be undone after it.
  const stand = (book = here, fresh = false): void => {
    const s = wb?.getActiveSheet(), was = s && !fresh ? { id: s.getSheetId() as string, sel: s.getSelection()?.getActiveRange()?.getRange(), at: scrolled(s) } : null; behind = null; typing = false;
    hush(() => { const old = wb?.getId(); wb = api.createWorkbook(toGrid(book, `sheet-${++n}`)); if (old) api.disposeUnit(old); const to = was && sheet(was.id) && !book.tabs.find((t) => t.id === was.id)?.p.hide ? sheet(was.id) : wb.getSheets().find((x: any) => !x.isSheetHidden()); wb.setActiveSheet(to); if (was && to.getSheetId() === was.id) { const { sel, at } = was; if (sel && sel.endRow < to.getMaxRows() && sel.endColumn < to.getMaxColumns()) to.setActiveRange(to.getRange({ ...sel, unitId: wb.getId(), sheetId: was.id })); if (at) to.scrollToCell(at.sheetViewStartRow, at.sheetViewStartColumn); } else to.setActiveRange(to.getRange(0, 0)); });
    if (!shown) seen = here; cells.clear(); full.clear(); steps = []; order = false; moved();
  };
  const visible = (on: boolean) => { try { commands.syncExecuteCommand('sheet.operation.set-cell-edit-visible', { visible: on, eventType: on ? 3 : 4, ...(on ? {} : { keycode: 27 }), unitId: wb.getId() }); } catch (e) { if (!(e instanceof u.Stop)) throw e; } };   // as a double press, and as Escape
  const small = (ops: SheetOp[]) => ops.every((x) => x.o === 'cells') && ops.reduce((k, x) => k + (x.o === 'cells' ? Object.values(x.c).reduce((a, l) => a + Object.keys(l).length, 0) : 0), 0) <= BIG;
  const act = (): any => wb?.getActiveSheet(), sel = (): any => act()?.getSelection()?.getActiveRange(), now = (): Tab | undefined => (shown ? view : seen).tabs.find((t) => t.id === act()?.getSheetId()); let view: Book = here;
  const run = (id: string, params: object = {}): void => { void (async () => commands.executeCommand(id, params))().catch((e: unknown) => { if (!(e instanceof u.Stop)) throw e; }); };   // some of its commands answer later

  return {
    Delta: Grid as any, api, get wb() { return wb; },
    ops: (): Part[] => { if (due) flush(); return [{ book: here }]; },
    show(p: Part[]): void { here = bookOf(clean(p)); shown = false; u.quiet(true); stand(here, true); },
    apply(c: { ops: unknown[] }): void {   // what others did
      if (due) flush(); const ops = c.ops as SheetOp[]; if (!ops.length) return; if (isWhole(ops[0])) { here = ops[0].book; if (!shown) stand(); return; }
      here = apply(here, ops); if (shown) return; if (behind) { behind = [...behind, ...ops]; return; } if (small(ops)) { seen = here; put(ops); moved(); } else if (typing) behind = [...ops]; else stand();
    },
    become(p: Part[]): void { const to = bookOf(clean(p)), ops = diff(here, to); here = to; shown = false; stand(); o.changed(new Grid(ops)); },
    lock(on: boolean): void { locked = on; },
    // Another sheet to look at: an older version, or one with a change that waits, its cells coloured by the page. null: back to the owner's own.
    look(b: Book | null): void { if (b) { flush(); shown = true; view = b; stand(b); } else if (shown) { shown = false; stand(); } },
    focus(): void { u.quiet(false); u.layout.focus(); }, run, find: (r: number, c: number) => { const s = act(); s.setActiveRange(s.getRange(r, c)); setTimeout(() => void able(() => { if (act()?.getSheetId() !== s.getSheetId()) return; const v = s.getVisibleRange(), f = (now()?.p.freeze ?? [0, 0]) as number[], up = r >= f[0]! && (!v || r < v.startRow || r >= v.endRow), side = c >= f[1]! && (!v || c < v.startColumn || c >= v.endColumn); if (up || side) s.scrollToCell(up ? Math.max(f[0]!, r - 3) : v?.startRow ?? 0, side ? Math.max(f[1]!, c - 1) : v?.startColumn ?? 0); })); },   // what is frozen is always there
    // For a chat that opened it here (paper-place.ts): a tab, and cells of it, come into sight, and where on the window they are. What is picked stays, in each tab. Univer reaches for the keyboard at a change of tabs, so it is kept quiet unless the owner is at work in here; a press in it wakes it, as when it opened. null: a cell is open for typing.
    async spot(id: string, b?: Box): Promise<{ x: number; y: number; w: number; h: number } | null> {
      if (typing || !sheet(id)) return null; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      if (act()?.getSheetId() !== id) { u.quiet(true); wb.setActiveSheet(sheet(id)); moved(); await wait(150); if (document.hasFocus()) u.quiet(false); } const s = act(), all = box.getBoundingClientRect(); if (s?.getSheetId() !== id) return null; if (!b) return { x: all.x, y: all.y, w: all.width, h: all.height };
      return able(async () => {
        const f = (now()?.p.freeze ?? [0, 0]) as number[], v = s.getVisibleRange(), up = b[0] >= f[0]! && (!v || b[0] < v.startRow || b[2] > v.endRow - 1), side = b[1] >= f[1]! && (!v || b[1] < v.startColumn || b[3] > v.endColumn - 1); if (up || side) { s.scrollToCell(up ? Math.max(f[0]!, b[0] - 3) : v?.startRow ?? 0, side ? Math.max(f[1]!, b[1] - 1) : v?.startColumn ?? 0); await wait(100); }
        // Univer says where a cell stands on the whole sheet: how far that is scrolled comes off, but not from what is frozen.
        const sight = s.getVisibleRange(); if (!sight || (b[0] >= f[0]! && (b[0] < sight.startRow || b[0] > sight.endRow)) || (b[1] >= f[1]! && (b[1] < sight.startColumn || b[1] > sight.endColumn))) throw new Error('not in sight yet');   // the first scroll after the page opened may go nowhere
        const rect = (r: number, c: number): DOMRect => s.getRange(r, c).getCellRect(), st = s.getScrollState(), w = sight, z = s.getZoom?.() || 1, a = rect(b[0], b[1]), e = rect(b[2], b[3]), first = rect(w?.startRow ?? 0, w?.startColumn ?? 0), free = rect(f[0]!, f[1]!), dx = first.left + (st.offsetX || 0) - free.left, dy = first.top + (st.offsetY || 0) - free.top;
        const l = a.left - (b[1] >= f[1]! ? dx : 0), t = a.top - (b[0] >= f[0]! ? dy : 0), x = all.x + l * z, y = all.y + t * z; return { x, y, w: Math.min(all.right - x, (e.right - (b[3] >= f[1]! ? dx : 0) - l) * z), h: Math.min(all.bottom - y, (e.bottom - (b[2] >= f[0]! ? dy : 0) - t) * z) };
      });
    },
    book: (): Book => (shown ? view : here), now: (): Book => here, tab: (id: string) => { const s = sheet(id); if (s) wb.setActiveSheet(s); moved(); }, sheet: act, sel,
    at(): At | null {
      const t = now(), g = sel()?.getRange(); if (!t || !g) return null; const cur = act().getSelection()?.getCurrentCell(), r = cur?.actualRow ?? g.startRow, c = cur?.actualColumn ?? g.startColumn, cell = t.cells[r]?.[c], wideR = g.startRow <= 0 && g.endRow >= t.rows - 1, wideC = g.startColumn <= 0 && g.endColumn >= t.cols - 1;
      return { tab: t, box: [Math.max(0, g.startRow || 0), Math.max(0, g.startColumn || 0), Number.isFinite(g.endRow) ? g.endRow : t.rows - 1, Number.isFinite(g.endColumn) ? g.endColumn : t.cols - 1], r, c, whole: wideR ? 'col' : wideC ? 'row' : '', ...(cell ? { cell } : {}), look: styleOf(cell?.s), undo: undo.undos > 0, redo: undo.redos > 0, typing };
    },
    // One cell as the owner typed it in the field over the sheet.
    set(r: number, c: number, cell: Cell | null): void { const v = cell && cleanOps([{ o: 'cells', t: 'x', c: { 0: { 0: cell } } }]) as any; act().getRange(r, c).setValue(cell ? { v: null, f: null, si: null, p: null, t: null, ...toCell(v[0].c[0][0] ?? {}) } : { v: null, f: null, si: null, p: null, t: null }); if (cell?.f && !v[0].c[0][0]?.f) o.said('This formula reaches out of the sheet'); },
    text: (r: number, c: number): string => { try { return act().getRange(r, c).getDisplayValue() ?? ''; } catch { return ''; } }, stop(): void { u.univer.dispose(); },
    // The cell that is open for typing. fill: the words come from the field over the sheet, where the keyboard stays; hand: from here on they are typed in the cell; shut: it closes, and what stood in it is not kept.
    open: { get on() { return typing; }, text: (): string => u.cell.text(), caret: (): number => u.cell.caret(), box: (): DOMRect | undefined => u.cell.box(), write: (t: string, at: number): void => { u.cell.write(t, at); }, fill(t: string, at: number): void { if (locked) return; u.quiet(true); u.cell.elsewhere(true); if (!typing) visible(true); if (typing) u.cell.write(t, at); }, hand(): void { u.quiet(false); u.cell.elsewhere(false); u.layout.focus(); }, shut(): void { if (typing) visible(false); u.cell.elsewhere(false); } },
    functions: new Map((u.functions as [string, string[]][]).filter(([f]) => !reaches(`${f}(`))),   // all that can be worked out here and does not reach out
  };
}
export const filterOf = fromFilter;
