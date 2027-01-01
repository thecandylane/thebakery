// The sheets of the Sheets window: DATA/sheets. How they are kept and asked for is papers.ts; here is what a sheet is made of.
//   GET  /live/sheets ?id&view&tab&from&n   some rows of one tab as they are seen, for the phone, which has no editor
//   POST /live/sheets {op: cell, id, rev, key, tab, r, c, text}   one cell, as it was typed there
import { apply, bookOf, CELLS, Grid, clean, cleanOps, entry, eq, filled, rebase, size, text, typed } from '../client/sheets-core.ts';
import type { Part, SheetOp } from '../client/sheets-core.ts';
import { papersIn } from './papers.ts';
import type { Kind } from './papers.ts';
import { placeOf, sheetDo } from './sheets-agent.ts';
import { readSheet, sheetFile, shownOf, TYPES } from './sheets-files.ts';

type Look = Record<string, never>;
const int = (v: unknown, most: number): number => { const n = Number(v); return Number.isInteger(n) && n >= 0 ? Math.min(n, most) : 0; };
export const SHEETS: Kind<Part, Look> = {
  name: 'sheets', one: 'sheet', blank: clean([]), clean, look: () => ({}), same: (a, b) => eq(bookOf(a), bookOf(b)),
  text, count: (p) => filled(bookOf(p)), size: (p) => filled(bookOf(p)), empty: (p) => !filled(bookOf(p)),
  Delta: () => Grid as never, ...placeOf,
  steps: {
    clean: cleanOps, over: (p, done, ops) => { const names = new Map(bookOf(p).tabs.map((t) => [t.id, t.name])); return rebase(done as SheetOp[], ops as SheetOp[], false, (id) => names.get(id) ?? ''); },
    apply: (p, ops) => { const book = apply(bookOf(p), ops as SheetOp[]); if (size(book) > CELLS) throw new Error('This sheet is too big'); return [{ book }]; },
  },
  most: { body: 3e7, asks: 8e6, steps: 1e6 }, types: TYPES, agent: sheetDo,
  read: async (name, b) => { const { book, ...r } = await readSheet(name, b); return { ...r, delta: clean([{ book }]) }; },
  file: (d, as, q) => sheetFile(bookOf(d.delta), as, q.get('tab') ?? undefined),
  async view(d, q) {
    const { tabs } = bookOf(d.delta), t = tabs.find((x) => x.id === q.get('tab') && !x.p.hide) ?? tabs.find((x) => !x.p.hide) ?? tabs[0]!, from = int(q.get('from'), t.rows), n = int(q.get('n') ?? 200, 500); let shown: Record<number, Record<number, string>> = {}, why = '';
    try { shown = (await shownOf(bookOf(d.delta))).shown[t.id] ?? {}; } catch (e) { why = (e as Error).message; }
    const cells: Record<number, Record<number, [string, string?, string?]>> = {}; let rows = 0, cols = 0;   // what it shows, how it looks, and what stands in the field when that is another thing
    for (const all of [t.cells, shown]) for (const r in all) { rows = Math.max(rows, Number(r) + 1); for (const c in all[r]) cols = Math.max(cols, Number(c) + 1); }
    for (let r = from; r < from + n; r++) for (const c of new Set([...Object.keys(t.cells[r] ?? {}), ...Object.keys(shown[r] ?? {})])) { const x = t.cells[r]?.[c as any], s = why ? entry(x) : shown[r]?.[c as any] ?? '', e = entry(x); (cells[r] ??= {})[c as any] = e !== s ? [s, x?.s ?? '', e] : x?.s ? [s, x.s] : [s]; }
    return { rev: d.rev, title: d.title, tabs: tabs.filter((x) => !x.p.hide).map((x) => ({ id: x.id, name: x.name })), tab: t.id, rows, cols, most: [t.rows, t.cols], p: t.p, from, n, cells, ...(why ? { why } : {}) };
  },
  async act(op, b, papers) {
    if (op !== 'cell') throw new Error('unknown'); const d = await papers.one(String(b.id)), t = bookOf(d.delta).tabs.find((x) => x.id === b.tab), { r, c } = b; if (!t) throw new Error('This tab is gone'); if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= t.rows || c >= t.cols) throw new Error('no such cell');
    const cell = typed(String(b.text ?? '').slice(0, 32767), t.cells[r]?.[c]), change = cleanOps([{ o: 'cells', t: t.id, c: { [r]: { [c]: cell } } }]) as Extract<SheetOp, { o: 'cells' }>[]; if (cell?.f && !change[0]!.c[r]![c]!.f) throw new Error('This formula reaches out of the sheet');
    const s = await papers.save({ id: b.id, rev: b.rev, key: b.key, change }); return { rev: s.doc.rev, ...(s.stale ? { stale: true } : {}) };
  },
};
export const sheetsIn = (data: string, now?: () => number) => papersIn(data, SHEETS, now);
