// A sheet (sheets-core.ts) as Univer's own data and back. Only data: the editor itself is vendor/univer/univer.js, made from desk/sheets/editor.ts.
import { styleKey, styleOf } from './sheets-core.ts';
import type { Book, Cell, Cells, Style, Tab } from './sheets-core.ts';

export const WIDE = 88, TALL = 24;   // a column and a row that nobody measured
const H = { l: 1, c: 2, r: 3 } as const, V = { t: 1, m: 2, b: 3 } as const, back = <T extends string>(o: Record<T, number>, n: unknown): T | undefined => (Object.keys(o) as T[]).find((k) => o[k] === n);
const styles = new Map<string, object | null>();
export function toStyle(key: string | undefined): any {
  if (!key) return undefined; const had = styles.get(key); if (had) return had; const s = styleOf(key), o: any = {};
  if (s.b) o.bl = 1; if (s.i) o.it = 1; if (s.u) o.ul = { s: 1 }; if (s.k) o.st = { s: 1 }; if (s.c) o.cl = { rgb: s.c }; if (s.g) o.bg = { rgb: s.g }; if (s.h) o.ht = H[s.h]; if (s.v) o.vt = V[s.v]; if (s.w) o.tb = 3; if (s.z) o.fs = s.z; if (s.f) o.ff = s.f; if (s.n) o.n = { pattern: s.n };
  if (s.e) { o.bd = {}; for (const m of s.e.matchAll(/([trbl])([1-9a-d])(#[0-9a-f]{6})/g)) o.bd[m[1]!] = { s: parseInt(m[2]!, 16), cl: { rgb: m[3] } }; } if (styles.size > 5000) styles.clear(); styles.set(key, o); return o;
}
const ink = (c: any): string | undefined => { const s = String(c?.rgb ?? '').trim().toLowerCase(), m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(s); return /^#[0-9a-f]{6}$/.test(s) ? s : /^#[0-9a-f]{3}$/.test(s) ? `#${[...s.slice(1)].map((x) => x + x).join('')}` : m ? `#${[1, 2, 3].map((i) => Number(m[i]).toString(16).padStart(2, '0')).join('')}` : undefined; };
const keys = new WeakMap<object, string>();
export function fromStyle(o: any): string | undefined {
  if (!o || typeof o !== 'object') return undefined; const had = keys.get(o); if (had !== undefined) return had || undefined; const s: Style = {};
  if (o.bl) s.b = true; if (o.it) s.i = true; if (o.ul?.s) s.u = true; if (o.st?.s) s.k = true; if (o.tb === 3) s.w = true; s.c = ink(o.cl); s.g = ink(o.bg); s.h = back(H, o.ht); s.v = back(V, o.vt); if (o.fs && o.fs !== 11) s.z = o.fs; if (o.ff && o.ff !== 'Arial') s.f = String(o.ff).split(',')[0]!.replace(/["']/g, '').trim(); if (o.n?.pattern) s.n = o.n.pattern;
  if (o.bd) s.e = (['t', 'r', 'b', 'l'] as const).filter((k) => o.bd[k]?.s).map((k) => `${k}${Number(o.bd[k].s).toString(16)}${ink(o.bd[k].cl) ?? '#000000'}`).join(''); const k = styleKey(s); keys.set(o, k); return k || undefined;
}
export function toCell(c: Cell): any {
  const o: any = {}, s = toStyle(c.s); if (s) o.s = s; if (c.f) { o.f = c.f; return o; } if (c.v === undefined) return o;
  o.v = typeof c.v === 'boolean' ? Number(c.v) : c.v; o.t = typeof c.v === 'number' ? 2 : typeof c.v === 'boolean' ? 3 : /^[\s\d.+-]|^(true|false)$|^=/i.test(c.v) ? 4 : 1; return o;   // 4: words, though they look like a number
}
// f: the formula of a cell that only names one it shares; style: what a style's name stands for
export function fromCell(o: any, style: (s: any) => any, f?: string): Cell | null {
  if (!o) return null; const c: Cell = {}, s = fromStyle(typeof o.s === 'string' ? style(o.s) : o.s); if (s) c.s = s; const g = f || o.f;
  if (g) c.f = g; else { const words = o.p?.body?.dataStream, v = o.v ?? (typeof words === 'string' ? words.replace(/\r?\n$/, '').replace(/\r/g, '\n') : undefined); if (v !== undefined && v !== null && v !== '') c.v = o.t === 3 ? !!v && v !== 'FALSE' : o.t === 1 || o.t === 4 ? String(v) : o.t === 2 ? (Number.isFinite(Number(v)) ? Number(v) : String(v)) : v; }
  return c.v !== undefined || c.f || c.s ? c : null;
}
export function toGrid(b: Book, id: string): any {
  const sheets: Record<string, any> = {};
  for (const t of b.tabs) {
    const cellData: any = {}, rowData: any = {}, columnData: any = {}, mergeData: any[] = []; for (const r in t.cells) { const l: any = cellData[r] = {}; for (const c in t.cells[r]) l[c] = toCell(t.cells[r]![c]!); }
    for (const k in t.p) { const v = t.p[k] as any, i = k.slice(1), m = /^m(\d+),(\d+)$/.exec(k); if (/^w\d/.test(k)) columnData[i] = { ...columnData[i], w: v }; else if (/^h\d/.test(k)) rowData[i] = { ...rowData[i], h: v, ia: 0 }; else if (/^x\d/.test(k)) columnData[i] = { ...columnData[i], hd: 1 }; else if (/^y\d/.test(k)) rowData[i] = { ...rowData[i], hd: 1 }; else if (m) mergeData.push({ startRow: Number(m[1]), startColumn: Number(m[2]), endRow: v[0], endColumn: v[1] }); }
    const f = t.p.freeze as [number, number] | undefined;
    sheets[t.id] = { id: t.id, name: t.name, rowCount: t.rows, columnCount: t.cols, cellData, rowData, columnData, mergeData, defaultColumnWidth: WIDE, defaultRowHeight: TALL, hidden: t.p.hide ? 1 : 0, tabColor: (t.p.color as string) ?? '', showGridlines: t.p.lines === false ? 0 : 1, freeze: f ? { xSplit: f[1], ySplit: f[0], startRow: f[0] || -1, startColumn: f[1] || -1 } : { xSplit: 0, ySplit: 0, startRow: -1, startColumn: -1 } };
  }
  const filters = Object.fromEntries(b.tabs.filter((t) => t.p.filter).map((t) => { const f = t.p.filter as { at: number[]; by: Record<string, string[]> }; return [t.id, { ref: { startRow: f.at[0], startColumn: f.at[1], endRow: f.at[2], endColumn: f.at[3] }, filterColumns: Object.entries(f.by).map(([c, l]) => ({ colId: Number(c) - f.at[1]!, filters: { ...(l.includes('') ? { blank: true } : {}), filters: l.filter(Boolean) } })) }]; }));
  return { id, name: 'sheet', sheetOrder: b.tabs.map((t) => t.id), sheets, styles: {}, resources: Object.keys(filters).length ? [{ name: 'SHEET_FILTER_PLUGIN', data: JSON.stringify(filters) }] : [] };
}
export function fromFilter(x: any): Tab['p'][string] | null { if (!x?.ref) return null; const r = x.ref; return { at: [r.startRow, r.startColumn, r.endRow, r.endColumn], by: Object.fromEntries((x.filterColumns ?? []).filter((c: any) => c.filters).map((c: any) => [c.colId + r.startColumn, [...(c.filters.blank ? [''] : []), ...(c.filters.filters ?? [])]])) }; }
// What a tab has besides its cells, out of Univer's data of it.
export function fromProps(s: any, filter: any): { name: string; rows: number; cols: number; p: Tab['p'] } {
  const p: Tab['p'] = {}; for (const c in s.columnData) { const x = s.columnData[c]; if (x?.w && Math.round(x.w) !== WIDE) p[`w${c}`] = Math.round(x.w); if (x?.hd) p[`x${c}`] = true; } for (const r in s.rowData) { const x = s.rowData[r]; if (x?.h && !x.ia && Math.round(x.h) !== TALL) p[`h${r}`] = Math.round(x.h); if (x?.hd) p[`y${r}`] = true; }
  for (const m of s.mergeData ?? []) p[`m${m.startRow},${m.startColumn}`] = [m.endRow, m.endColumn]; const f = s.freeze; if (f && (f.ySplit || f.xSplit)) p.freeze = [f.ySplit || 0, f.xSplit || 0]; if (s.hidden) p.hide = true; if (s.showGridlines === 0) p.lines = false; const color = ink({ rgb: s.tabColor }); if (color) p.color = color; const by = fromFilter(filter); if (by) p.filter = by;
  return { name: s.name, rows: s.rowCount, cols: s.columnCount, p };
}
export function fromCells(data: any, style: (s: any) => any, formula: (r: number, c: number) => string | undefined): Cells { const out: Cells = {}; for (const r in data) { const l: Record<number, Cell> = {}; let some = false; for (const c in data[r]) { const x = data[r][c], k = fromCell(x, style, x?.si ? formula(Number(r), Number(c)) : undefined); if (k) { l[c as any] = k; some = true; } } if (some) out[r as any] = l; } return out; }
