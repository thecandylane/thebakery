// A sheet as plain data, for the window, the phone, the desk and the chats: tabs of cells, and changes to them as small ops. Nothing here knows the editor (sheets-grid.ts) or a file (desk/sheets-file.ts).
// What a formula comes to is never kept: it is worked out where it is shown. So two sides that change a sheet never differ over a sum.
// Everything that comes in goes through clean() or cleanOps(): sizes are held, and a formula that would reach out of the sheet becomes the words it is made of.
export type Val = string | number | boolean;
export interface Cell { v?: Val; f?: string; s?: string }   // s: how it looks, as styleKey() writes it
export interface Style { b?: true; i?: true; u?: true; k?: true; w?: true; c?: string; g?: string; h?: 'l' | 'c' | 'r'; v?: 't' | 'm' | 'b'; z?: number; f?: string; e?: string; n?: string }   // k: struck, w: wraps, c: ink, g: ground, z: points, f: font, e: edges, n: number format
export type Cells = Record<number, Record<number, Cell>>;
// p, what a tab has besides cells: w3 h7 a column's width, a row's height; x3 y7 hidden; m2,5: [r, c], cells joined from there to here; freeze: [rows, columns]; filter; hide; color; lines: false
export interface Tab { id: string; name: string; rows: number; cols: number; cells: Cells; p: Record<string, unknown> }
export interface Book { tabs: Tab[] }
export type SheetOp =
  | { o: 'cells'; t: string; c: Record<number, Record<number, Cell | null>> }
  | { o: 'ins' | 'del'; t: string; on: 'row' | 'col'; at: number; n: number }
  | { o: 'p'; t: string; k: string; v: unknown }   // v null: gone. name, rows and cols go this way too
  | { o: 'tab'; t: string; i: number; tab: Tab | null }
  | { o: 'order'; ids: string[] };
export interface Whole { book: Book }   // a whole sheet is one op, so that it goes the way a document goes (docs.ts, docs-sync.ts)
export type Part = SheetOp | Whole;

export const ROWS = 100000, COLS = 702, CELLS = 200000, TABS = 60, LETTERS = 32767;
export const colName = (c: number): string => { let s = ''; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
export const colOf = (s: string): number => [...s.toUpperCase()].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1;
export const at = (r: number, c: number): string => `${colName(c)}${r + 1}`;
export type Box = [number, number, number, number];   // r, c, r2, c2, both ends in it
export const boxOf = (s: string): Box | null => { const m = /^\s*\$?([A-Z]{1,3})\$?(\d{1,7})(?::\$?([A-Z]{1,3})\$?(\d{1,7}))?\s*$/i.exec(s); if (!m) return null; const a = [Number(m[2]) - 1, colOf(m[1]!)], b = m[3] ? [Number(m[4]) - 1, colOf(m[3])] : a; return a[0]! < 0 || b[0]! < 0 ? null : [Math.min(a[0]!, b[0]!), Math.min(a[1]!, b[1]!), Math.max(a[0]!, b[0]!), Math.max(a[1]!, b[1]!)]; };
export const isWhole = (p: unknown): p is Whole => !!p && typeof p === 'object' && 'book' in p;
export const bookOf = (parts: Part[]): Book => { const p = parts[0]; return isWhole(p) ? p.book : blank(); };
export const newId = (): string => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
export const blank = (): Book => ({ tabs: [{ id: 'one', name: 'Sheet1', rows: 1000, cols: 26, cells: {}, p: {} }] });

// Same, and quick about parts that are the very same object: a changed sheet shares all it did not change with the one before.
export function eq(a: any, b: any): boolean {
  if (a === b) return true; if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const k = Object.keys(a); if (k.length !== Object.keys(b).length) return false; for (const x of k) if (!Object.hasOwn(b, x) || !eq(a[x], b[x])) return false; return true;
}

// ---- how a cell looks: b|i|c#ff0000|n0.00, always in this order, n last since a number format may hold any sign
const FLAGS = ['b', 'i', 'u', 'k', 'w'] as const, INK = /^#[0-9a-f]{6}$/, EDGE = /^(?:[trbl][1-9a-d]#[0-9a-f]{6}){1,4}$/, looks = new Map<string, Style>();
export function styleKey(s: Style): string {
  const o: string[] = FLAGS.filter((k) => s[k]); if (s.c && INK.test(s.c)) o.push(`c${s.c}`); if (s.g && INK.test(s.g)) o.push(`g${s.g}`); if (s.h && 'lcr'.includes(s.h)) o.push(`h${s.h}`); if (s.v && 'tmb'.includes(s.v)) o.push(`v${s.v}`);
  if (s.z && s.z >= 4 && s.z <= 96) o.push(`z${Math.round(s.z * 10) / 10}`); if (s.f && /^[\w .-]{1,40}$/.test(s.f)) o.push(`f${s.f}`); if (s.e && EDGE.test(s.e)) o.push(`e${s.e}`); if (s.n && s.n !== 'General' && s.n.length <= 200 && !/[\u0000-\u001f]/.test(s.n)) o.push(`n${s.n}`); return o.join('|');
}
export function styleOf(key: string | undefined): Style {
  if (!key) return {}; const had = looks.get(key); if (had) return had;
  const s: Style = {}, cut = /(?:^|\|)n/.exec(key), n = cut ? key.slice(cut.index + cut[0].length) : ''; for (const x of (cut ? key.slice(0, cut.index) : key).split('|')) { const k = x[0] as keyof Style | undefined, v = x.slice(1); if (!k) continue; if ((FLAGS as readonly string[]).includes(k)) (s as any)[k] = true; else if (k === 'z') s.z = Number(v) || undefined; else if ('cghvfe'.includes(k)) (s as any)[k] = v; }
  if (n) s.n = n; if (looks.size > 5000) looks.clear(); looks.set(key, s); return s;
}
export const restyle = (key: string | undefined, more: Partial<Style>): string => { const s = { ...styleOf(key), ...more }; for (const k of Object.keys(s) as (keyof Style)[]) if (!s[k]) delete s[k]; return styleKey(s); };

// ---- formulas
// What reaches out of the sheet: a function that asks the net or a program, a link, another file, a DDE call. Words between quotes do not count.
const OUT = /(?:WEBSERVICE|FILTERXML|IMAGE|HYPERLINK|RTD|DDE\w*|CALL|REGISTER(?:\.ID)?|IMPORT\w*|GOOGLE\w*|EXEC|SQL\.\w+|CUBE\w+|EURO\w*|STOCKHISTORY|PY|LAMBDA\.EXT)\s*\(|\||\[/i;
export const reaches = (f: string): boolean => OUT.test(f.replace(/"(?:[^"]|"")*"/g, '""'));
const REF = /"(?:[^"]|"")*"|(?<![\w.$'!])((?:'(?:[^']|'')+'|[A-Za-z_\u0080-\uffff][\w.\u0080-\uffff]*)!)?(\$?[A-Za-z]{1,3}\$?\d{1,7}(?::\$?[A-Za-z]{1,3}\$?\d{1,7})?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}|\$?\d{1,7}:\$?\d{1,7})(?![\w(.!])/g;
type Shift = { o: 'ins' | 'del'; on: 'row' | 'col'; at: number; n: number };
// Where a line of the sheet is after rows or columns came or went: -1 when it went itself.
const moved = (i: number, s: Shift): number => (i < s.at ? i : s.o === 'ins' ? i + s.n : i < s.at + s.n ? -1 : i - s.n);
const span = (a: number, b: number, s: Shift): [number, number] | null => { if (s.o === 'ins') return [moved(a, s), moved(b, s)]; const from = a < s.at ? a : Math.max(s.at, a - s.n), to = b < s.at ? b : Math.max(s.at - 1, b - s.n); return to < from ? null : [from, to]; };
export function shiftFormula(f: string, own: string, tab: string, s: Shift): string {   // own: the name of the tab the formula stands in; tab: the one whose rows or columns moved
  return f.replace(REF, (all: string, sheet: string | undefined, ref: string | undefined) => {
    if (!ref) return all; const name = sheet ? sheet.slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'") : own; if (name.toLowerCase() !== tab.toLowerCase()) return all;
    const ends = ref.split(':').map((x) => /^(\$?)([A-Za-z]*)(\$?)(\d*)$/.exec(x)!), num = (m: RegExpExecArray) => (s.on === 'row' ? (m[4] ? Number(m[4]) - 1 : null) : m[2] ? colOf(m[2]) : null), a = num(ends[0]!), b = num(ends.at(-1)!); if (a === null || b === null) return all;
    const to = span(Math.min(a, b), Math.max(a, b), s); if (!to) return '#REF!'; const lead = a <= b ? to : [to[1], to[0]];
    return `${sheet ?? ''}${ends.map((m, i) => { const n = lead[i]!; return s.on === 'row' ? `${m[1]}${m[2]}${m[3]}${n + 1}` : `${m[1]}${colName(n)}${m[3]}${m[4]}`; }).join(':')}`;
  });
}

// A tab has another name: the formulas that name it follow. The editor does this by itself; a chat's change needs it.
export const quoteName = (n: string): string => (/^[A-Za-z_\u0080-\uffff][\w.\u0080-\uffff]*$/.test(n) && !boxOf(n) ? n : `'${n.replace(/'/g, "''")}'`);
export const renamed = (f: string, was: string, to: string): string => f.replace(REF, (all: string, sheet: string | undefined, ref: string | undefined) => (ref && sheet && sheet.slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'").toLowerCase() === was.toLowerCase() ? `${quoteName(to)}!${ref}` : all));

// ---- in
const TEXT = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, num = (v: unknown, from: number, to: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= from && v <= to ? v : null);
export function cleanCell(x: unknown): Cell | null {
  if (!x || typeof x !== 'object') return null; const { v, f, s } = x as Record<string, unknown>, out: Cell = {};
  if (typeof f === 'string' && f[0] === '=' && f.length > 1) { const g = f.replace(TEXT, '').slice(0, 8192); if (reaches(g)) out.v = g; else out.f = g; }
  else if (typeof v === 'string') { const t = v.replace(/\r\n?/g, '\n').replace(TEXT, '').slice(0, LETTERS); if (t) out.v = t; } else if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out.v = v;
  if (typeof s === 'string' && s) { const k = styleKey(styleOf(s.slice(0, 500))); if (k) out.s = k; } return 'v' in out || out.f || out.s ? out : null;
}
const NAME = /[\u0000-\u001f\u007f:\\/?*[\]]/g; export const tabName = (v: unknown): string => (typeof v === 'string' ? v.replace(NAME, ' ').trim().replace(/^'+|'+$/g, '').slice(0, 31) : '');
const ID = /^[\w-]{1,64}$/;
function cleanProp(k: string, v: unknown): { v: any } | null {
  const l = /^([whxy])(\d{1,6})$/.exec(k), m = /^m(\d{1,6}),(\d{1,3})$/.exec(k), most = (x: string) => ('wx'.includes(x) ? COLS : ROWS);
  if (l) { if (Number(l[2]) >= most(l[1]!)) return null; return 'xy'.includes(l[1]!) ? (v === true ? { v } : null) : typeof v === 'number' && v >= 4 && v <= 2000 ? { v: Math.round(v) } : null; }
  if (m) return Array.isArray(v) && num(v[0], Number(m[1]), ROWS - 1) !== null && num(v[1], Number(m[2]), COLS - 1) !== null && (v[0] > Number(m[1]) || v[1] > Number(m[2])) ? { v: [v[0], v[1]] } : null;
  if (k === 'freeze') return Array.isArray(v) && num(v[0], 0, 1000) !== null && num(v[1], 0, 100) !== null && (v[0] || v[1]) ? { v: [v[0], v[1]] } : null;
  if (k === 'hide') return v === true ? { v } : null; if (k === 'lines') return v === false ? { v } : null; if (k === 'color') return typeof v === 'string' && INK.test(v) ? { v } : null;
  if (k === 'filter') {   // at: the box; by: of a column, the words that are shown ('' stands for the empty ones)
    const o = v as { at?: unknown; by?: unknown } | null, a = o?.at; if (!Array.isArray(a) || a.length !== 4 || num(a[0], 0, ROWS - 1) === null || num(a[1], 0, COLS - 1) === null || num(a[2], a[0], ROWS - 1) === null || num(a[3], a[1], COLS - 1) === null) return null;
    const by: Record<string, string[]> = {}; for (const [c, l_] of Object.entries((o!.by ?? {}) as object)) if (/^\d{1,3}$/.test(c) && Array.isArray(l_)) by[c] = l_.filter((x) => typeof x === 'string').slice(0, 5000).map((x: string) => x.slice(0, 500)); return { v: { at: [...a], by } };
  }
  return null;
}
function cleanTab(x: any, id: string, room: { n: number }): Tab {
  let rows = num(x?.rows, 1, ROWS) ?? 1000, cols = num(x?.cols, 1, COLS) ?? 26; const cells: Cells = {};
  for (const [r, line] of Object.entries((x?.cells ?? {}) as Record<string, Record<string, unknown>>)) {
    if (!/^\d{1,6}$/.test(r) || Number(r) >= ROWS || !line || typeof line !== 'object') continue; const out: Record<number, Cell> = {}; let some = false;
    for (const [c, v] of Object.entries(line)) { if (!/^\d{1,3}$/.test(c) || Number(c) >= COLS) continue; const k = cleanCell(v); if (!k) continue; if (++room.n > CELLS) throw new Error('This sheet is too big'); out[Number(c)] = k; some = true; cols = Math.max(cols, Number(c) + 1); }
    if (some) { cells[Number(r)] = out; rows = Math.max(rows, Number(r) + 1); }
  }
  const p: Tab['p'] = {}; let n = 0; for (const [k, v] of Object.entries((x?.p ?? {}) as object)) { const c = cleanProp(k, v); if (c && ++n < 50000) p[k] = c.v; } return { id, name: tabName(x?.name) || 'Sheet', rows, cols, cells, p };
}
const free = (name: string, taken: Set<string>): string => { let n = name; for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${name.slice(0, 26)} ${i}`; taken.add(n.toLowerCase()); return n; };
const fine = new WeakSet<Book>();   // what this file made itself is not looked at again
export function cleanBook(x: unknown): Book {
  if (x && typeof x === 'object' && fine.has(x as Book)) return x as Book; const l = (x as Book | null)?.tabs, ids = new Set<string>(), names = new Set<string>(), room = { n: 0 };
  const tabs = (Array.isArray(l) ? l : []).slice(0, TABS).map((t): Tab => { const id = typeof t?.id === 'string' && ID.test(t.id) && !ids.has(t.id) ? t.id : newId(); ids.add(id); const k = cleanTab(t, id, room); return { ...k, name: free(k.name, names) }; });
  const b = tabs.length ? { tabs } : blank(); fine.add(b); return b;
}
export const clean = (parts: unknown): Part[] => { const p = Array.isArray(parts) ? parts[0] : null; if (isWhole(p) && fine.has(p.book)) return parts as Part[]; return [{ book: cleanBook(isWhole(p) ? p.book : null) }]; };
export function cleanOps(ops: unknown): SheetOp[] {
  if (!Array.isArray(ops) || ops.length > 20000) throw new Error('no change'); const room = { n: 0 };
  return ops.map((x: any): SheetOp => {
    const t = String(x?.t ?? ''); if (x?.o !== 'order' && !ID.test(t)) throw new Error('no change');
    if (x.o === 'cells') { const c: Record<number, Record<number, Cell | null>> = {}; for (const [r, l] of Object.entries((x.c ?? {}) as object)) { if (!/^\d{1,6}$/.test(r) || Number(r) >= ROWS) throw new Error('no change'); const out: Record<number, Cell | null> = c[Number(r)] = {}; for (const [k, v] of Object.entries((l ?? {}) as object)) { if (!/^\d{1,3}$/.test(k) || Number(k) >= COLS || ++room.n > CELLS) throw new Error('This sheet is too big'); out[Number(k)] = cleanCell(v); } } return { o: 'cells', t, c }; }
    if (x.o === 'ins' || x.o === 'del') { const at_ = num(x.at, 0, ROWS), n = num(x.n, 1, ROWS); if (at_ === null || n === null || !['row', 'col'].includes(x.on)) throw new Error('no change'); return { o: x.o, t, on: x.on, at: at_, n }; }
    if (x.o === 'p') { const k = String(x.k); if (k === 'name') return { o: 'p', t, k, v: tabName(x.v) || 'Sheet' }; if (k === 'rows' || k === 'cols') return { o: 'p', t, k, v: num(x.v, 1, k === 'rows' ? ROWS : COLS) ?? 1 }; return { o: 'p', t, k: k.slice(0, 20), v: x.v === null ? null : cleanProp(k, x.v)?.v ?? null }; }
    if (x.o === 'tab') return { o: 'tab', t, i: num(x.i, 0, TABS) ?? TABS, tab: x.tab ? cleanTab(x.tab, t, room) : null };
    if (x.o === 'order' && Array.isArray(x.ids)) return { o: 'order', ids: x.ids.map(String).filter((s: string) => ID.test(s)).slice(0, TABS) }; throw new Error('no change');
  });
}

// ---- a change on a sheet
const lines = <T,>(o: Record<number, T>, s: Shift): Record<number, T> => { const out: Record<number, T> = {}; for (const k in o) { const i = moved(Number(k), s); if (i >= 0) out[i] = o[k]!; } return out; };
const shiftCells = <T extends Cell | null>(c: Record<number, Record<number, T>>, s: Shift): Record<number, Record<number, T>> => { if (s.on === 'row') return lines(c, s); const out: Record<number, Record<number, T>> = {}; for (const r in c) { const l = lines(c[r]!, s); for (const _ in l) { out[r] = l; break; } } return out; };
function shiftProp(k: string, v: any, s: Shift): { k: string; v: unknown } | null {
  const l = /^([whxy])(\d+)$/.exec(k), m = /^m(\d+),(\d+)$/.exec(k), row = s.on === 'row';
  if (l) { if ('hy'.includes(l[1]!) !== row) return { k, v }; const i = moved(Number(l[2]), s); return i < 0 ? null : { k: `${l[1]}${i}`, v }; }
  if (m) { if (!v) { const i = moved(Number(m[row ? 1 : 2]), s); return i < 0 ? null : { k: row ? `m${i},${m[2]}` : `m${m[1]},${i}`, v }; } const to = span(Number(m[row ? 1 : 2]), v[row ? 0 : 1], s); if (!to) return null; const out = row ? { k: `m${to[0]},${m[2]}`, v: [to[1], v[1]] } : { k: `m${m[1]},${to[0]}`, v: [v[0], to[1]] }, [r, c] = out.k.slice(1).split(',').map(Number); return out.v[0] === r && out.v[1] === c ? null : out; }
  if (k === 'freeze' && v) { const n = v[row ? 0 : 1], to = s.at >= n ? n : s.o === 'ins' ? n + s.n : Math.max(s.at, n - s.n), f = row ? [to, v[1]] : [v[0], to]; return f[0] || f[1] ? { k, v: f } : null; }
  if (k === 'filter' && v) { const a = v.at as Box, to = row ? span(a[0], a[2], s) : span(a[1], a[3], s); if (!to) return null; return { k, v: row ? { at: [to[0], a[1], to[1], a[3]], by: v.by } : { at: [a[0], to[0], a[2], to[1]], by: lines(v.by, s) } }; }
  return { k, v };
}
const shiftProps = (p: Tab['p'], s: Shift): Tab['p'] => { const out: Tab['p'] = {}; for (const k in p) { const x = shiftProp(k, p[k], s); if (x) out[x.k] = x.v; } return out; };
const refs = <T extends Cell | null>(c: Record<number, Record<number, T>>, own: string, tab: string, s: Shift): Record<number, Record<number, T>> => {   // the formulas follow; a line without one stays the very same
  let out = c; for (const r in c) { let line = c[r]!; for (const k in line) { const x = line[k]!; if (!x?.f) continue; const f = shiftFormula(x.f, own, tab, s); if (f === x.f) continue; if (line === c[r]) line = { ...line }; line[k] = { ...x, f } as T; } if (line !== c[r]) { if (out === c) out = { ...c }; out[r] = line; } } return out;
};
export function apply(book: Book, ops: SheetOp[]): Book {
  let tabs = book.tabs; const own = new Set<Record<number, unknown>>();   // the lines of cells made here, which may be written into
  const put = (id: string, f: (t: Tab) => Tab) => { const i = tabs.findIndex((t) => t.id === id); if (i < 0) return; const t = f(tabs[i]!); if (t !== tabs[i]) tabs = tabs.map((x, n) => (n === i ? t : x)); };
  for (const op of ops) {
    if (op.o === 'cells') put(op.t, (t) => {
      const cells = own.has(t.cells) ? t.cells : { ...t.cells }; own.add(cells); let { rows, cols } = t;
      for (const r in op.c) { let line = cells[r]; if (!line || !own.has(line)) { line = { ...line }; own.add(line); } for (const c in op.c[r]) { const v = op.c[r]![c]; if (v) { line[c] = v; if (Number(c) >= cols) cols = Number(c) + 1; if (Number(r) >= rows) rows = Number(r) + 1; } else delete line[c]; } let some = false; for (const _ in line) { some = true; break; } if (some) cells[r] = line; else delete cells[r]; }
      return { ...t, rows, cols, cells };
    });
    else if (op.o === 'ins' || op.o === 'del') {
      const name = tabs.find((t) => t.id === op.t)?.name; if (name === undefined) continue; const k = op.on === 'row' ? 'rows' : 'cols';
      put(op.t, (t) => ({ ...t, [k]: Math.max(1, Math.min(k === 'rows' ? ROWS : COLS, op.o === 'ins' ? t[k] + op.n : t[k] - Math.min(op.n, Math.max(0, t[k] - op.at)))), cells: shiftCells(t.cells, op), p: shiftProps(t.p, op) }));
      tabs = tabs.map((t) => { const cells = refs(t.cells, t.name, name, op); return cells === t.cells ? t : { ...t, cells }; });
    } else if (op.o === 'p') put(op.t, (t) => {   // rows and cols never go below what is filled, so no cell falls out
      if (op.k === 'name') return { ...t, name: free(String(op.v), new Set(tabs.filter((x) => x !== t).map((x) => x.name.toLowerCase()))) }; if (op.k === 'rows' || op.k === 'cols') { let n = op.v as number; if (op.k === 'rows') for (const r in t.cells) n = Math.max(n, Number(r) + 1); else for (const r in t.cells) for (const c in t.cells[r]) n = Math.max(n, Number(c) + 1); return { ...t, [op.k]: n }; } const p = { ...t.p }; if (op.v === null) delete p[op.k]; else p[op.k] = op.v; return { ...t, p }; });
    else if (op.o === 'tab') { const without = tabs.filter((t) => t.id !== op.t); if (op.tab && without.length < TABS) { const tab = { ...op.tab, name: free(op.tab.name, new Set(without.map((t) => t.name.toLowerCase()))) }; tabs = [...without.slice(0, op.i), tab, ...without.slice(op.i)]; } else if (!op.tab && without.length) tabs = without; }
    else if (op.o === 'order') { const place = new Map(op.ids.map((id, i) => [id, i])); tabs = tabs.map((t, i) => ({ t, n: place.get(t.id) ?? 1000 + i })).sort((a, b) => a.n - b.n).map((x) => x.t); }
  }
  if (tabs === book.tabs) return book; const b = { tabs }; if (fine.has(book)) fine.add(b); return b;
}
export const filled = (b: Book): number => b.tabs.reduce((n, t) => { for (const r in t.cells) for (const c in t.cells[r]) if (t.cells[r]![c]!.v !== undefined || t.cells[r]![c]!.f) n++; return n; }, 0);
export const size = (b: Book): number => b.tabs.reduce((n, t) => { for (const r in t.cells) n += Object.keys(t.cells[r]!).length; return n; }, 0);

// ---- two sheets, and what leads from one to the other. Rows that came or went are not seen as that: who knows it says so with ins and del.
export function diff(a: Book, b: Book): SheetOp[] {
  if (a === b) return []; const out: SheetOp[] = [], had = new Map(a.tabs.map((t) => [t.id, t])), has = new Set(b.tabs.map((t) => t.id));
  b.tabs.forEach((t, i) => { if (!had.has(t.id)) out.push({ o: 'tab', t: t.id, i, tab: t }); }); for (const t of a.tabs) if (!has.has(t.id)) out.push({ o: 'tab', t: t.id, i: 0, tab: null });
  for (const t of b.tabs) {
    const o = had.get(t.id); if (!o || o === t) continue; if (o.name !== t.name) out.push({ o: 'p', t: t.id, k: 'name', v: t.name }); const big = () => { for (const k of ['rows', 'cols'] as const) if (o[k] !== t[k]) out.push({ o: 'p', t: t.id, k, v: t[k] }); };   // last: a tab gets smaller only once its last cells are gone
    for (const k of new Set([...Object.keys(o.p), ...Object.keys(t.p)])) if (!eq(o.p[k], t.p[k])) out.push({ o: 'p', t: t.id, k, v: t.p[k] ?? null });
    if (o.cells === t.cells) { big(); continue; } const c: Record<number, Record<number, Cell | null>> = {}; let some = false;
    const one = (r: any) => { const x = o.cells[r], y = t.cells[r]; if (x === y) return; for (const k in y) if (!eq(x?.[k], y[k])) { (c[r] ??= {})[k as any] = y[k]!; some = true; } for (const k in x) if (!y?.[k]) { (c[r] ??= {})[k as any] = null; some = true; } };
    for (const r in t.cells) one(r); for (const r in o.cells) if (!t.cells[r]) one(r); if (some) out.push({ o: 'cells', t: t.id, c }); big();
  }
  const now = apply(a, out).tabs.map((t) => t.id), want = b.tabs.map((t) => t.id); if (!eq(now, want)) out.push({ o: 'order', ids: want }); return out;
}
// Small changes one after the other become one, so that an hour of typing is not a thousand ops.
export function join(ops: SheetOp[]): SheetOp[] {
  const out: SheetOp[] = []; for (const op of ops) { const was = out.at(-1);
    if (op.o === 'cells' && was?.o === 'cells' && was.t === op.t) { const c = { ...was.c }; for (const r in op.c) c[r] = { ...c[r], ...op.c[r] }; out[out.length - 1] = { ...was, c }; } else if (op.o === 'p' && was?.o === 'p' && was.t === op.t && was.k === op.k) out[out.length - 1] = op; else out.push(op); } return out;
}
// Two ops made on the same sheet: each as it is when the other came first. Where both changed the same thing, the first one's stays.
function past(b: SheetOp, a: SheetOp, wins: boolean, name: (id: string) => string): SheetOp | null {   // b, after a; wins: b's stays
  if (a.o === 'tab' && !a.tab && b.o !== 'order' && b.t === a.t) return null; if (b.o === 'order' || a.o === 'order') return a.o === b.o && !wins ? null : b;
  if (a.o === 'ins' || a.o === 'del') {
    if (b.o === 'cells') { const c = b.t === a.t ? shiftCells(b.c, a) : b.c, to = refs(c, name(b.t), name(a.t), a); return to === b.c ? b : { ...b, c: to }; } if (b.t !== a.t) return b;
    if (b.o === 'p') { if (b.k === 'rows' || b.k === 'cols') return null; const x = shiftProp(b.k, b.v, a); return x && { ...b, ...x }; }
    if ((b.o === 'ins' || b.o === 'del') && b.on === a.on) {
      if (b.o === 'ins') return { ...b, at: a.o === 'ins' ? (b.at > a.at || (b.at === a.at && !wins) ? b.at + a.n : b.at) : b.at <= a.at ? b.at : Math.max(a.at, b.at - a.n) };
      if (a.o === 'ins') return b.at >= a.at ? { ...b, at: b.at + a.n } : b; const to = span(b.at, b.at + b.n - 1, a); return to && { ...b, at: to[0], n: to[1] - to[0] + 1 };   // rows that came into the middle of what goes stay out of it only when they lie at its edge
    } return b;
  }
  if (wins) return b; if (b.o === 'p' && a.o === 'p' && a.t === b.t && a.k === b.k) return null;
  if (b.o === 'cells' && a.o === 'cells' && a.t === b.t) { const c: Record<number, Record<number, Cell | null>> = {}; let some = false; for (const r in b.c) for (const k in b.c[r]) if (!a.c[r] || !Object.hasOwn(a.c[r]!, k)) { (c[r] ??= {})[k as any] = b.c[r]![k]!; some = true; } return some ? { ...b, c } : null; }
  return b;
}
// theirs, to be done after mine. first: mine was first, so its stays where both changed one cell.
export function rebase(mine: SheetOp[], theirs: SheetOp[], first: boolean, name: (id: string) => string = () => ''): SheetOp[] {
  let left = mine; const out: SheetOp[] = [];
  for (const t of theirs) { let b: SheetOp | null = t; const next: SheetOp[] = []; for (const a of left) { const b2: SheetOp | null = b && past(b, a, !first, name), a2 = b ? past(a, b, first, name) : a; if (a2) next.push(a2); b = b2; } left = next; if (b) out.push(b); } return join(out);
}
// The same as a kind of change that docs-sync.ts knows how to work with.
export class Grid {
  ops: Part[]; constructor(ops?: unknown[]) { this.ops = (ops ?? []) as Part[]; }
  compose(c: { ops: unknown[] }): Grid { const by = c.ops as SheetOp[], p = this.ops[0]; return new Grid(isWhole(p) ? [{ book: apply(p.book, by) }] : join([...this.ops as SheetOp[], ...by])); }
  diff(c: { ops: unknown[] }): Grid { return new Grid(diff(bookOf(this.ops), bookOf(c.ops as Part[]))); }
  transform(c: { ops: unknown[] }, first = false): Grid { return new Grid(rebase(this.ops as SheetOp[], c.ops as SheetOp[], first, Grid.names)); }
  slice(): Grid { throw new Error('not of a sheet'); }
  static names: (id: string) => string = () => '';   // what a tab is called, for formulas that name one; the window sets it
}
export const text = (parts: Part[]): string => bookOf(parts).tabs.map((t) => [t.name, ...Object.values(t.cells).map((l) => Object.values(l).map((c) => c.f ?? c.v ?? '').join(' '))].join('\n')).join('\n');

// What the owner or a chat typed, as a cell: a formula, a number, a day, or words. An apostrophe first: words, whatever they look like.
export function typed(s: string, was?: Cell): Cell | null {
  const look = was?.s ? { s: was.s } : {}, t = s.trim(); if (!t) return was?.s ? look : null; if (s[0] === "'") return { v: s.slice(1), ...look }; if (styleOf(was?.s).n === '@') return { v: s, ...look };
  if (t[0] === '=' && t.length > 1) return { f: t, ...look }; if (/^(true|false)$/i.test(t)) return { v: /^t/i.test(t), ...look };
  const n = /^([-+]?)([$€£]?)(\d{1,3}(?:,\d{3})+|\d*)(\.\d+)?(e[-+]?\d{1,3})?\s?(%?)$/i.exec(t), n_ = styleOf(was?.s).n;
  if (n && /\d/.test(t) && !(n[3]!.length > 15) && !/^0\d/.test(n[3]!)) { const v = Number(`${n[1]}${n[3]!.replace(/,/g, '')}${n[4] ?? ''}${n[5] ?? ''}`) / (n[6] ? 100 : 1), as = n[6] ? (n[4] ? '0.00%' : '0%') : n[2] ? `${n[2]}#,##0.00` : ''; return { v, ...look, ...(as && !n_ ? { s: restyle(was?.s, { n: as }) } : {}) }; }
  const d = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(t), h = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t);
  if (d) { const day = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3])), back = new Date(day); if (back.getUTCMonth() === Number(d[2]) - 1 && Number(d[1]) >= 1901) return { v: day / 864e5 + 25569 + (Number(d[4] ?? 0) * 3600 + Number(d[5] ?? 0) * 60 + Number(d[6] ?? 0)) / 86400, s: n_ ? was!.s! : restyle(was?.s, { n: d[4] ? 'yyyy-mm-dd hh:mm' : 'yyyy-mm-dd' }) }; }
  if (h && Number(h[1]) < 24 && Number(h[2]) < 60) return { v: (Number(h[1]) * 3600 + Number(h[2]) * 60 + Number(h[3] ?? 0)) / 86400, s: n_ ? was!.s! : restyle(was?.s, { n: h[3] ? 'hh:mm:ss' : 'hh:mm' }) };
  return { v: s, ...look };
}
// The other way: what stands in the field when a cell is changed. typed() makes the same cell of it again.
export function entry(c: Cell | undefined | null): string {
  if (c?.f) return c.f; const v = c?.v; if (v === undefined) return ''; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v === 'string') return styleOf(c!.s).n === '@' && v[0] !== "'" ? v : typeof typed(v)?.v === 'string' && v[0] !== "'" ? v : `'${v}`;
  const n = (styleOf(c!.s).n ?? '').replace(/"[^"]*"|\\.|\[[^\]]*\]/g, ''), two = (x: number) => String(x).padStart(2, '0');
  if (/[ymdhs]/i.test(n) && !/[0#]/.test(n.replace(/s\.0+/i, '')) && v >= 0 && v < 2958466) { const all = Math.round(v * 86400), day = Math.floor(all / 86400), s = all - day * 86400, time = `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}${s % 60 ? `:${two(s % 60)}` : ''}`; if (Math.abs(all / 86400 - v) < 1e-9 && (!day || day >= 367)) return day ? `${new Date((day - 25569) * 864e5).toISOString().slice(0, 10)}${s ? ` ${time}` : ''}` : time; }
  if (/%/.test(n)) { const p = `${Number((v * 100).toPrecision(15))}%`; if (typed(p, c!)?.v === v) return p; } return String(v);
}
