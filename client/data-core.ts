// A look of the Data window: which files, what is asked of them, and how the answer is shown. The rows themselves are never in it. The desk (desk/data.ts), the window, the pane and the phone share this.
export type Kind = 'number' | 'date' | 'yes' | 'words';
export interface Col { name: string; kind: Kind; empty: number }
export type How = 'is' | 'not' | 'has' | 'more' | 'less' | 'empty' | 'full';
export interface Filter { c: string; how: How; v: string }
export type Unit = '' | 'day' | 'week' | 'month' | 'year';   // of a date: all days of a month count as one
export type Fn = 'count' | 'sum' | 'avg' | 'min' | 'max';
export interface Group { by: [string, Unit][]; show: [Fn, string][] }
export interface Sort { c: string; down: boolean }
export interface Chart { kind: 'bar' | 'line' | 'points'; x: string; y: string[]; by: string }   // by: a line, or a colour, for each word of that column
export interface Src { id: string; name: string; tag: string }   // id: the name the desk gave that file, which alone finds it; tag: the content it had when the owner last saw it
export interface Look { files: Src[]; table: string; sql: string; filters: Filter[]; group: Group | null; sort: Sort | null; chart: Chart | null; see: 'table' | 'chart' }
export type Part = { look: Look } | { set: Partial<Look> };
export type Ask = Pick<Look, 'table' | 'sql' | 'filters' | 'group' | 'sort'>;   // what is asked: from the answer to sql, or a whole table when that is empty, the rows that pass, put together, in order

export const FILE = /\.(csv|tsv|json|ndjson|jsonl|parquet|sqlite|sqlite3|db)$/i, FILES = 20, MANY = 10000;   // MANY: how many rows go into a sheet
export const BLANK: Look = { files: [], table: '', sql: '', filters: [], group: null, sort: null, chart: null, see: 'table' };
const HOWS: How[] = ['is', 'not', 'has', 'more', 'less', 'empty', 'full'], UNITS: Unit[] = ['', 'day', 'week', 'month', 'year'], FNS: Fn[] = ['count', 'sum', 'avg', 'min', 'max'], CHARTS: Chart['kind'][] = ['bar', 'line', 'points'];
const str = (v: unknown, most: number): string => (typeof v === 'string' ? v.slice(0, most) : ''), arr = (v: unknown): any[] => (Array.isArray(v) ? v : []), one = <T>(l: readonly T[], v: unknown): T => (l.includes(v as T) ? v as T : l[0]!);
const NAME = 1000;
const FIELD: { [K in keyof Look]: (v: any) => Look[K] } = {
  files: (v) => arr(v).filter((f) => typeof f?.id === 'string' && /^[0-9a-f-]{36}$/.test(f.id)).slice(0, FILES).map((f) => ({ id: f.id, name: str(f.name, 200) || 'file', tag: str(f.tag, 200) })),
  table: (v) => str(v, NAME), sql: (v) => str(v, 1e5),
  filters: (v) => arr(v).filter((f) => typeof f?.c === 'string' && HOWS.includes(f.how)).slice(0, 50).map((f) => ({ c: str(f.c, NAME), how: f.how, v: str(f.v, NAME) })),
  group: (v) => { const by = arr(v?.by).filter((x) => typeof x?.[0] === 'string').slice(0, 5).map((x): [string, Unit] => [str(x[0], NAME), one(UNITS, x[1])]), show = arr(v?.show).filter((x) => FNS.includes(x?.[0])).slice(0, 20).map((x): [Fn, string] => [x[0], x[0] === 'count' ? '' : str(x[1], NAME)]); return by.length ? { by, show: show.length ? show : [['count', '']] } : null; },
  sort: (v) => (typeof v?.c === 'string' ? { c: str(v.c, NAME), down: v.down === true } : null),
  chart: (v) => (v && typeof v === 'object' ? { kind: one(CHARTS, v.kind), x: str(v.x, NAME), y: arr(v.y).filter((y) => typeof y === 'string').slice(0, 8).map((y) => str(y, NAME)), by: str(v.by, NAME) } : null),
  see: (v) => one(['table', 'chart'] as const, v),
};
const KEYS = Object.keys(FIELD) as (keyof Look)[];
export const cleanLook = (v: any): Look => Object.fromEntries(KEYS.map((k) => [k, FIELD[k](v?.[k])])) as unknown as Look;
export const lookOf = (p: readonly unknown[]): Look => { const w = p[0] as { look?: Look } | undefined; return w?.look ?? BLANK; };
export const clean = (x: unknown): Part[] => [{ look: cleanLook(arr(x)[0]?.look) }];
export const askOf = ({ table, sql, filters, group, sort }: Look): Ask => ({ table, sql, filters, group, sort });

// A change of a look is the fields that are other now. Two changes of one field: the one that has the word stays. It is what docs-sync.ts asks of a kind of paper.
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export class Looks {
  ops: Part[];
  constructor(ops?: unknown[]) { this.ops = (ops ?? []) as Part[]; }
  private get set(): Partial<Look> { return Object.assign({}, ...this.ops.map((o) => ('set' in o ? o.set : {}))) as Partial<Look>; }
  private static of(set: Partial<Look>): Looks { return new Looks(Object.keys(set).length ? [{ set }] : []); }
  compose(c: { ops: unknown[] }): Looks { const set = new Looks(c.ops).set, w = this.ops[0]; return w && 'look' in w ? new Looks([{ look: { ...w.look, ...set } }]) : Looks.of({ ...this.set, ...set }); }
  diff(c: { ops: unknown[] }): Looks { const a = lookOf(this.ops), b = lookOf(c.ops); return Looks.of(Object.fromEntries(KEYS.filter((k) => !same(a[k], b[k])).map((k) => [k, b[k]]))); }
  transform(c: { ops: unknown[] }, first = false): Looks { const mine = this.set; return Looks.of(Object.fromEntries(Object.entries(new Looks(c.ops).set).filter(([k]) => !first || !(k in mine)))); }
  slice(): Looks { throw new Error('not of a look'); }
}

// ---- the words of it, the same on the desk's answer, in the window and on the phone
export const HOW: Record<How, string> = { is: 'is', not: 'is not', has: 'has', more: 'over', less: 'under', empty: 'empty', full: 'not empty' };
export const FN: Record<Fn, string> = { count: 'Count', sum: 'Sum', avg: 'Average', min: 'Least', max: 'Most' };
export const shownAs = ([fn, c]: [Fn, string]): string => (fn === 'count' ? FN.count : `${FN[fn]} ${c}`);   // the name of that column in the answer
export const groupedAs = ([c, u]: [string, Unit]): string => (u ? `${c} (${u})` : c);
export const filterText = (f: Filter): string => `${f.c} ${HOW[f.how]}${f.how === 'empty' || f.how === 'full' ? '' : ` ${f.v}`}`;
export const count = (n: number): string => n.toLocaleString('en-US');
// A number as it is read: thousands apart, and none of the digits that only come from reckoning in halves. What stands in the file goes out as it is (CSV).
export function num(s: string | number): string {
  const n = Number(s); if (!Number.isFinite(n) || (typeof s === 'string' && /^-?\d{16,}/.test(s))) return String(s); const a = Math.abs(n);
  return a >= 1e15 || (a && a < 1e-6) ? String(Number(n.toPrecision(6))) : n.toLocaleString('en-US', { maximumFractionDigits: a >= 1000 ? 2 : a >= 1 ? 4 : 6 });
}
export const cellText = (v: string | null, kind: Kind, plain = false): string => (v === null ? '' : kind === 'number' && !plain ? num(v) : kind === 'yes' ? (v === 'true' ? 'Yes' : 'No') : kind === 'date' ? v.replace(/ 00:00:00$/, '').replace(/(\d\d:\d\d):00$/, '$1') : v);
// Years and numbers that only name something (id, zip) are read without a comma.
export const NAMES = /(^|[_\s-])(id|no|nr|code|zip|plz|year|jahr|sku|ean|phone)$|Id$|ID$|Year$/;
export const BARE = (c: string): boolean => NAMES.test(c.toLowerCase()) || NAMES.test(c);

// ---- a chart's data, as the desk gives it. cut: how many there were when not all are drawn
export interface Points { x: Kind; names: string[]; at: (string | null)[]; lines: (number | null)[][]; all: number; how: '' | 'first' | 'even' }   // at: where each point stands; lines: for each name its value there
