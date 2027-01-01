// The worker behind sheets-files.ts: one job, then it is gone. It reads and writes Excel files and works formulas out; a file or a formula that takes too much is stopped with it and the desk goes on.
import { parentPort, workerData } from 'node:worker_threads';
import { readXlsx, writeXlsx } from './sheets-xlsx.ts';
import { readCsv, writeCsv } from './sheets-csv.ts';
import { styleOf } from '../client/sheets-core.ts';
import type { Book, Tab } from '../client/sheets-core.ts';
import { toGrid } from '../client/sheets-grid.ts';

export type Values = Record<string, Record<number, Record<number, { v: string | number; t: number }>>>;   // of each cell with a formula, and of those it fills
export type Job = { do: 'read'; kind: 'xlsx' | 'csv'; data: Uint8Array | string } | { do: 'values'; book: Book; show?: boolean } | { do: 'write'; kind: 'xlsx' | 'csv'; book: Book; tab?: string };
export type Shown = Record<string, Record<number, Record<number, string>>>;   // what each cell shows

const engine = async () => await import('./vendor/univer-calc.js' as string) as { calc(grid: object): Promise<Values>; functions: string[]; numfmt: { format(p: string, v: unknown, o?: object): string; isDateFormat(p: string): boolean } };
const some = (b: Book): boolean => b.tabs.some((t) => Object.values(t.cells).some((l) => Object.values(l).some((c) => c.f)));
async function run(j: Job): Promise<unknown> {
  if (j.do === 'read') return j.kind === 'csv' ? readCsv(j.data as string) : readXlsx(Buffer.from(j.data as Uint8Array), new Set((await engine()).functions));
  const e = await engine(), values = some(j.book) ? await e.calc(toGrid(j.book, 'desk')) : {};
  const shown = (t: Tab, r: number, c: number): string => { const x = t.cells[r]?.[c], v = x?.v !== undefined && !x.f ? x.v : values[t.id]?.[r]?.[c]?.v, w = values[t.id]?.[r]?.[c]?.t === 3 && x?.f ? !!v : v; if (w === undefined || w === null || w === '') return ''; if (typeof w === 'boolean') return w ? 'TRUE' : 'FALSE'; if (typeof w === 'string') return w; try { return e.numfmt.format(styleOf(x?.s).n ?? 'General', w); } catch { return String(w); } };
  if (j.do === 'values') {
    if (!j.show) return { values }; const out: Shown = {};
    for (const t of j.book.tabs) { const o: Shown[string] = out[t.id] = {}; for (const all of [t.cells, values[t.id] ?? {}]) for (const r in all) for (const c in all[r]) { const s = shown(t, Number(r), Number(c)); if (s) (o[Number(r)] ??= {})[Number(c)] = s; } } return { values, shown: out };
  }
  if (j.kind === 'xlsx') return writeXlsx(j.book, values);
  const t = j.book.tabs.find((x) => x.id === j.tab) ?? j.book.tabs[0]!, rows: { s: string; words: boolean }[][] = []; let high = 0, wide = 0; for (const all of [t.cells, values[t.id] ?? {}]) for (const r in all) for (const c in all[r]) { if ((all[r] as any)[c].v === undefined && !(all[r] as any)[c].f) continue; high = Math.max(high, Number(r) + 1); wide = Math.max(wide, Number(c) + 1); }
  if (high * wide > 3e6) throw new Error('This sheet is too big');
  for (let r = 0; r < high; r++) rows.push(Array.from({ length: wide }, (_, c) => { const x = t.cells[r]?.[c], v = x?.f || x?.v === undefined ? values[t.id]?.[r]?.[c] : { v: x.v, t: 0 }, n = styleOf(x?.s).n, words = typeof v?.v === 'string'; return { words, s: typeof v?.v === 'number' && v.t !== 3 && !(n && e.numfmt.isDateFormat(n)) ? String(v.v) : shown(t, r, c) }; }));   // a number goes out whole, not as it is rounded to be seen
  return { data: Buffer.from(writeCsv(rows)), left: [...(j.book.tabs.length > 1 ? ['the other tabs'] : []), ...(some(j.book) ? ['formulas (values stay)'] : [])] };
}
parentPort!.postMessage(await run(workerData as Job).then((data) => ({ data }), (e: Error) => ({ error: e.message || 'This file cannot be made' })));
