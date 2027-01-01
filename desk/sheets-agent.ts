// What a chat may do with sheets (bakery_sheet): list, read a range as a table, make and change those of its own project, and bring one up beside itself (docs-open.ts).
// Its changes become the same small steps the window makes (sheets-core.ts). A sheet that holds the owner's words is never written here: the steps wait beside it, moved along with what the owner does, until they accept or refuse them.
import { apply, at, bookOf, boxOf, cleanOps, colName, colOf, COLS, entry, newId, reaches, renamed, restyle, ROWS, tabName, typed } from '../client/sheets-core.ts';
import type { Book, Box, Cell, Part, SheetOp, Style, Tab } from '../client/sheets-core.ts';
import { SAID, stamp } from './docs-agent.ts';
import type { Who } from './docs-agent.ts';
import type { Place } from '../client/paper-place.ts';
import type { Papers } from './papers.ts';
import { shownOf } from './sheets-files.ts';
import type { Shown } from './sheets-work.ts';

const LONG = 1e5, TOLD = 40, WAITS = 'It waits in Sheets for the owner to accept or refuse. Tell them.', ALIGN: Record<string, Style['h']> = { left: 'l', center: 'c', right: 'r' };
type Item = Record<string, any>;
const tabOf = (b: Book, name: unknown): Tab => { const t = name === undefined ? b.tabs.find((x) => !x.p.hide) ?? b.tabs[0]! : b.tabs.find((x) => x.name.toLowerCase() === String(name).trim().toLowerCase()); if (!t) throw new Error(`There is no tab ${String(name).slice(0, 40)}. Tabs: ${b.tabs.map((x) => x.name).join(', ')}`); return t; };
const used = (t: Tab, more: Record<number, Record<number, unknown>> = {}): Box | null => { let r2 = -1, c2 = -1; for (const all of [t.cells, more]) for (const r in all) for (const c in all[r]) { const x = all[r]![c] as Cell | string; if (typeof x === 'object' && x.v === undefined && !x.f) continue; r2 = Math.max(r2, Number(r)); c2 = Math.max(c2, Number(c)); } return r2 < 0 ? null : [0, 0, r2, c2]; };
// A1:C9, or whole columns (A:C) and rows (3:5) as far as something stands in them.
function range(s: unknown, t: Tab, end: Box | null): Box { const w = String(s).trim(), b = boxOf(w), c = /^([A-Z]{1,3}):([A-Z]{1,3})$/i.exec(w), r = /^(\d{1,6}):(\d{1,6})$/.exec(w), all = end ?? [0, 0, 0, 0], out: Box | null = b ?? (c ? [0, colOf(c[1]!), all[2], colOf(c[2]!)] : r ? [Number(r[1]) - 1, 0, Number(r[2]) - 1, all[3]] : null); if (!out || out[0] < 0 || out[2] < out[0] || out[3] < out[1] || out[2] >= ROWS || out[3] >= COLS) throw new Error(`${w.slice(0, 40)} is not a range. Write it as A1:C9`); return out; }
const name = (b: Box) => (b[0] === b[2] && b[1] === b[3] ? at(b[0], b[1]) : `${at(b[0], b[1])}:${at(b[2], b[3])}`);
const bare = (x: string) => x.trim().replace(/^'(.*)'$/, '$1').replace(/''/g, "'");   // a tab's name, as a formula says it
// Where a chat opens a sheet, and what the owner picked in it: Costs!B2:C9, Costs, or B2:C9 on the first tab.
export const placeOf = {
  find(p: Part[], s: string): Place {
    const book = bookOf(p), cut = s.lastIndexOf('!'), named = (x: string) => book.tabs.find((t) => t.name.toLowerCase() === bare(x).toLowerCase()), whole = named(s), a = whole ? '' : s.slice(cut + 1).trim();
    const t = whole ?? tabOf(book, cut > 0 ? bare(s.slice(0, cut)) : undefined); if (t.p.hide) throw new Error(`The tab ${t.name} is hidden`); if (!a) return { tab: t.id };
    if (cut < 0 && !/^\$?[A-Z]{1,3}(\$?\d+)?(:|$)|^\d+:\d+$/i.test(a)) tabOf(book, a); const box = range(a.replaceAll('$', ''), t, used(t)); if (box[2] >= t.rows || box[3] >= t.cols) throw new Error(`${a.slice(0, 40)} is outside of the tab ${t.name}`); return { tab: t.id, box };
  },
  say(p: Part[], at: Place): string { if (!('tab' in at)) return ''; const t = bookOf(p).tabs.find((x) => x.id === at.tab); return t ? `${t.name}${at.box ? `!${name(at.box)}` : ''}` : ''; },
};

function table(t: Tab, box: Box, cell: (r: number, c: number) => string): { text: string; to: number } {
  const cols = Array.from({ length: box[3] - box[1] + 1 }, (_, i) => box[1] + i), out = [`| | ${cols.map(colName).join(' | ')} |`, `|${'---|'.repeat(cols.length + 1)}`]; let n = 0, r = box[0];
  for (; r <= box[2]; r++) { const l = `| ${r + 1} | ${cols.map((c) => cell(r, c).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\n/g, '<br>')).join(' | ')} |`; if ((n += l.length) > LONG && r > box[0]) break; out.push(l); } return { text: out.join('\n'), to: r - 1 };
}
// The steps that a list of changes makes. Each stands on the one before it, so rows that one puts in are there for the next.
export function stepsOf(from: Book, list: Item[]): SheetOp[] {
  let b = from; const all: SheetOp[] = [], put = (...ops: unknown[]) => { const l = cleanOps(ops); all.push(...l); b = apply(b, l); };
  list.forEach((x, n) => {
    const no = (why: string): never => { throw new Error(`Change ${n + 1}: ${why}. Nothing was changed`); };
    try {
      if (!x || typeof x !== 'object') no('is not a change'); if (x.add === 'tab') { const t = tabName(x.name); if (!t) no('give the new tab a name'); if (b.tabs.some((y) => y.name.toLowerCase() === t.toLowerCase())) no(`a tab ${t} is there already`); put({ o: 'tab', t: newId(), i: b.tabs.length, tab: { name: t, rows: 1000, cols: 26, cells: {}, p: {} } }); return; }
      const cut = typeof x.at === 'string' ? x.at.lastIndexOf('!') : -1; if (cut > 0) x = { ...x, ...(x.tab === undefined ? { tab: bare(x.at.slice(0, cut)) } : {}), at: x.at.slice(cut + 1) };   // Costs!B2, as open and screen say it
      const t = tabOf(b, x.tab); let did = false;
      if (x.drop === 'tab') { if (x.tab === undefined) no('name the tab that goes'); if (b.tabs.length < 2) no('the last tab stays'); put({ o: 'tab', t: t.id, i: 0, tab: null }); return; }
      for (const [k, o] of [['add', 'ins'], ['drop', 'del']] as const) if (x[k] !== undefined) {
        const row = x[k] === 'rows', n_ = x.count ?? 1, i = row ? Number(x.at) - 1 : /^[A-Z]{1,3}$/i.test(String(x.at)) ? colOf(String(x.at)) : -1; if (!row && x[k] !== 'columns') no(`${k} is rows, columns or tab`); if (!Number.isInteger(i) || i < 0 || i >= (row ? t.rows : t.cols) || !Number.isInteger(n_) || n_ < 1) no(row ? 'at is the number of a row, count how many' : 'at is the letter of a column, count how many');
        if (o === 'ins' && (row ? t.rows + n_ > ROWS : t.cols + n_ > COLS)) no('that is more than a sheet holds'); put({ o, t: t.id, on: row ? 'row' : 'col', at: i, n: n_ }); return;
      }
      if (x.rows !== undefined) {
        const to = boxOf(String(x.at ?? 'A1')); if (!to || !Array.isArray(x.rows) || !x.rows.every(Array.isArray)) return no('at is the first cell, as B2, and rows a list of rows'); const c: Record<number, Record<number, Cell | null>> = {};
        (x.rows as unknown[][]).forEach((l, i) => l.forEach((v, j) => {
          if (v === null || v === undefined) return; const r = to[0] + i, k = to[1] + j, was = t.cells[r]?.[k], look = was?.s ? { s: was.s } : {}; if (r >= ROWS || k >= COLS) no('that is more than a sheet holds');
          const cell: Cell | null = typeof v === 'string' ? typed(v, was) : typeof v === 'number' || typeof v === 'boolean' ? { v, ...look } : no('a cell is words, a number, true, false or null'); if (cell?.f && reaches(cell.f)) no(`${at(r, k)} has a formula that reaches out of the sheet`); (c[r] ??= {})[k] = cell;
        })); put({ o: 'cells', t: t.id, c }); did = true;
      }
      if (x.look !== undefined) {
        const cur = b.tabs.find((y) => y.id === t.id)!, box = range(x.range, cur, used(cur)), l = x.look as Item, s: Partial<Style> = {}; if ((box[2] - box[0] + 1) * (box[3] - box[1] + 1) > 50000) no('that range is too big for a look');
        for (const [k, to] of [['bold', 'b'], ['italic', 'i'], ['underline', 'u'], ['wrap', 'w']] as const) if (l[k] !== undefined) (s as Item)[to] = l[k] === true ? true : undefined; if (l.align !== undefined) s.h = ALIGN[l.align] ?? no('align is left, center or right'); if (l.format !== undefined) s.n = String(l.format);
        for (const [k, to] of [['color', 'c'], ['fill', 'g']] as const) if (l[k] !== undefined) { const v = String(l[k] ?? '').toLowerCase(); if (v && v !== 'null' && !/^#[0-9a-f]{6}$/.test(v)) no(`${k} is a colour as #1967d2`); s[to] = v === 'null' || !v ? undefined : v; }
        const c: Record<number, Record<number, Cell | null>> = {}; for (let r = box[0]; r <= box[2]; r++) { const line = c[r] = {} as Record<number, Cell | null>; for (let k = box[1]; k <= box[3]; k++) { const was = cur.cells[r]?.[k], { s: _, ...rest } = was ?? {}, key = restyle(was?.s, s); line[k] = { ...rest, ...(key ? { s: key } : {}) }; } } put({ o: 'cells', t: t.id, c }); did = true;
      }
      if (x.width !== undefined) { const m = /^([A-Z]{1,3})(?:\d*)(?::([A-Z]{1,3})\d*)?$/i.exec(String(x.range ?? '')); if (!m || typeof x.width !== 'number') return no('width needs range, as A:C, and a number of points'); const a = colOf(m[1]!), z = m[2] ? colOf(m[2]) : a; if (z >= COLS || z < a) no('width needs range, as A:C'); put(...Array.from({ length: z - a + 1 }, (_, i) => ({ o: 'p', t: t.id, k: `w${a + i}`, v: Math.max(20, Math.min(800, x.width)) }))); did = true; }
      if (x.freeze !== undefined) { const [r, c] = Array.isArray(x.freeze) ? x.freeze : [x.freeze, 0]; put({ o: 'p', t: t.id, k: 'freeze', v: r || c ? [r || 0, c || 0] : null }); did = true; }
      if (x.name !== undefined) { const to = tabName(x.name); if (!to || b.tabs.some((y) => y.id !== t.id && y.name.toLowerCase() === to.toLowerCase())) no('that name does not do'); put({ o: 'p', t: t.id, k: 'name', v: to }, ...b.tabs.flatMap((y) => { const c: Record<number, Record<number, Cell>> = {}; for (const r in y.cells) for (const k in y.cells[r]) { const z = y.cells[r]![k]!, f = z.f && renamed(z.f, t.name, to); if (f && f !== z.f) (c[r] ??= {})[k] = { ...z, f }; } return Object.keys(c).length ? [{ o: 'cells', t: y.id, c }] : []; })); did = true; }
      if (!did) no('says nothing to do');
    } catch (e) { const m = (e as Error).message; throw m.startsWith('Change ') ? e : new Error(`Change ${n + 1}: ${m}. Nothing was changed`); }
  });
  return all;
}
// The cells that show something else after the steps, sums too, those with a formula first. What rows and columns that came or went only moved is not told.
async function outcome(from: Book, ops: SheetOp[]): Promise<string> {
  const to = apply(from, ops), written = (b: Book): Shown => Object.fromEntries(b.tabs.map((t) => [t.id, Object.fromEntries(Object.entries(t.cells).map(([r, l]) => [r, Object.fromEntries(Object.entries(l).map(([c, x]) => [c, entry(x)]))]))]));
  let a: Shown, z: Shown, why = ''; try { [a, z] = await Promise.all([from, to].map(async (b) => (await shownOf(b)).shown)) as [Shown, Shown]; } catch (e) { a = written(from); z = written(to); why = `\n${(e as Error).message}. Formulas stand as they are written`; }
  const was = apply({ tabs: from.tabs.map((t) => ({ ...t, cells: Object.fromEntries(Object.entries(a[t.id] ?? {}).map(([r, l]) => [r, Object.fromEntries(Object.entries(l).map(([c, v]) => [c, { v }]))])) })) }, ops.filter((o) => o.o === 'ins' || o.o === 'del'));
  const sums: string[] = [], rest: string[] = [];
  for (const t of to.tabs) { const old = was.tabs.find((x) => x.id === t.id)?.cells ?? {}, now = z[t.id] ?? {}; for (const r of [...new Set([...Object.keys(old), ...Object.keys(now)])].map(Number).sort((x, y) => x - y)) for (const c of [...new Set([...Object.keys(old[r] ?? {}), ...Object.keys(now[r] ?? {})])].map(Number).sort((x, y) => x - y)) { const v = now[r]?.[c] ?? ''; if (v !== (old[r]?.[c]?.v ?? '')) (t.cells[r]?.[c]?.f ? sums : rest).push(`${t.name}!${at(r, c)}: ${v ? (v.length > 100 ? `${v.slice(0, 100)}…` : v).replace(/\s*\n\s*/g, ' ') : 'empty'}`); } }
  const all = [...sums, ...rest]; return `${why}${all.slice(0, TOLD).map((l) => `\n${l}`).join('')}${all.length > TOLD ? `\nand ${all.length - TOLD} more cells` : ''}`;
}
export async function sheetDo(papers: Papers<Part, any>, b: Record<string, unknown>, who: Who): Promise<string> {
  await papers.ready;
  const own = papers.list().filter((d) => who.project === undefined || d.project === who.project), str = (v: unknown, most: number): string => { const s = typeof v === 'string' ? v : ''; if (s.length > most) throw new Error('That is too long'); return s; }, list = Array.isArray(b.changes) ? b.changes as Item[] : [];
  if (list.length > 500) throw new Error('500 changes at once at the most');
  if (b.do === 'list') return own.slice(0, 200).map((d) => `${d.id} | ${d.title} | ${stamp(d.changed)} | ${d.words} cells${d.asks ? ' | a change waits' : ''}`).join('\n') || 'No sheets in this project';
  if (b.do === 'make') { if (own.length >= 500) throw new Error('This project has 500 sheets'); const book = bookOf([]), delta = [{ book: apply(book, stepsOf(book, list)) }], d = await papers.make({ title: str(b.title, 200), project: who.project ?? str(b.project, 200), delta }, who.by); return `${d.id}\nMade: ${d.title}`; }
  const row = own.find((d) => d.id === b.id); if (!row) throw new Error('No such sheet in this project');
  if (b.do === 'open' && who.open) return SAID[await who.open(row.id)].replace('the document', 'the sheet');
  const now = await papers.one(row.id), mine = now.asks?.find((x) => x.chat === who.chat);
  if (b.do === 'read') {
    const book = bookOf(mine ? papers.proposed(now, mine) : now.delta), t = tabOf(book, b.tab), formulas = b.formulas === true; let why = '', shown: Record<string, Record<number, Record<number, string>>> = {};
    if (!formulas) try { shown = (await shownOf(book)).shown; } catch (e) { why = `\n${(e as Error).message}. Formulas stand as they are written`; }
    const all = used(t, shown[t.id]), box = b.range === undefined ? all : range(b.range, t, all), cell = (r: number, c: number) => (formulas || why ? entry(t.cells[r]?.[c]) : shown[t.id]?.[r]?.[c] ?? ''); if (box && box[3] - box[1] > 200) throw new Error('200 columns at once at the most. Give a range');
    const got = box && table(t, box, cell), short = got && got.to < box[2] ? `\nOnly rows ${box[0] + 1} to ${got.to + 1}. Ask for the rest with range` : '';
    return `Title: ${now.title}\nChanged: ${stamp(now.changed)}\nTabs: ${book.tabs.map((x) => { const u = used(x, shown[x.id]); return `${x.name} (${u ? name(u) : 'empty'})`; }).join(', ')}${mine ? '\nThis is the sheet with your change, which waits for the owner.' : ''}${why}${short}\n\n${t.name}${got ? ` ${name([box[0], box[1], got.to, box[3]])}\n\n${got.text}` : ' is empty'}`;
  }
  if (b.do !== 'change') throw new Error('do is list, read, make, change or open'); const title = str(b.title, 200).trim(); if (!list.length && !title) throw new Error('Give changes or title');
  let book = bookOf([]), ops: SheetOp[] = []; const did = await papers.agentChange(row.id, who, (from) => { book = bookOf(from); ops = stepsOf(book, list); return { ops }; }, title, str(b.note, 300));
  return did === 'same' ? 'Nothing is different' : `${did === 'waits' ? WAITS : 'Changed'}${ops.length ? await outcome(book, ops) : ''}`;
}
