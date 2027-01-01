// The worker behind data-files.ts. It holds the files of one look as tables of DuckDB, in memory, and answers questions about them until the desk ends it.
// What a question can reach is only what stands in these tables: DuckDB is wasm here and has no way out but the calls below (WAYS), which read the one file that is being taken in just now and nothing else. No add-ons, no disk, no network; and it is told so itself (SHUT), which no question can undo.
// JSON, SQLite and Parquet files are read here and handed over as words, so DuckDB needs no add-on for them. Each file comes as an open file from the desk, never as a path.
import { randomUUID } from 'node:crypto';
import { readFileSync, readSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { parentPort } from 'node:worker_threads';
import { brotliDecompressSync } from 'node:zlib';
import type { Ask, Chart, Col, Filter, Kind, Points } from '../client/data-core.ts';
import { groupedAs, shownAs } from '../client/data-core.ts';
import { csvWord } from './sheets-csv.ts';

for (const k of ['fetch', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'Request']) delete (globalThis as any)[k];

export interface Open { fd: number; size: number; name: string }
export interface Table { name: string; file: string }
export type Job = { do: 'load'; files: Open[] } | { do: 'answer'; ask: Ask } | { do: 'rows'; ask: Ask; from: number; n: number } | { do: 'reckon'; ask: Ask; c: string } | { do: 'values'; ask: Ask; c: string; q: string } | { do: 'chart'; ask: Ask; chart: Chart } | { do: 'csv'; ask: Ask; from: number; n: number };
export interface Answer { tables: Table[]; table: string; cols: Col[]; base: Col[]; rows: number; of: number }   // base: the columns before they are put together, for filters; of: how many rows there were before the filters
export interface Wrong { error: string; line?: number; at?: number; full?: string }   // line and at: where in the question, both from 1; full: what the engine says, for a chat

const FROM = `_${randomUUID()}`, PART = `_${randomUUID()}`;   // what DuckDB calls the file that is taken in, and a batch of rows
const SHUT = [`allowed_paths=['${FROM}','${PART}']`, 'autoinstall_known_extensions=false', 'autoload_known_extensions=false', 'allow_community_extensions=false', "temp_directory=''", "memory_limit='1700MB'", 'enable_external_access=false', 'lock_configuration=true'];
const LONG = 1000, BATCH = 50000, KEPT = 3, here = (f: string) => new URL(`./vendor/${f}`, import.meta.url);
let now: Open | null = null, e: any, db: any, c: any;   // now: the file that is being taken in
const WAYS = {
  testPlatformFeature: () => true, getDefaultDataProtocol: () => 0,
  openFile: (m: any) => { if (!now) return 0; const p = m._malloc(16); m.HEAPF64[p >> 3] = now.size; m.HEAPF64[(p >> 3) + 1] = 0; return p; },
  readFile: (m: any, _: number, to: number, n: number, at: number) => (now ? readSync(now.fd, m.HEAPU8, to, n, at) : 0),
};
const id = (s: string) => `"${s.replace(/"/g, '""')}"`, lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
// One statement and never two: what is put together with an owner's or a chat's words goes this way alone.
const once = (sql: string): any => { const s = c.prepare(sql); try { return s.query(); } finally { s.close(); } };
const run = (sql: string): any => c.query(sql);
const lines = (t: any): (string | null)[][] => { const cols = Array.from({ length: t.numCols }, (_, i) => t.getChildAt(i)); return Array.from({ length: t.numRows }, (_, r) => cols.map((x) => { const v = x.get(r); return v === null || v === undefined ? null : String(v); })); };
const first = (sql: string): number => Number(lines(run(sql))[0]![0]);

// ---- the files become tables
const kindOf = (type: string): Kind => (/^(U?(TINY|SMALL|BIG|HUGE)?INT(EGER)?|DECIMAL|DOUBLE|FLOAT|BIGNUM)/.test(type) ? 'number' : /^(DATE|TIMESTAMP)/.test(type) ? 'date' : type === 'BOOLEAN' ? 'yes' : 'words');
const colsOf = (t: string): { name: string; type: string }[] => lines(run(`select column_name, data_type from duckdb_columns() where schema_name='main' and table_name=${lit(t)} order by column_index`)).map(([name, type]) => ({ name: name!, type: type! }));
interface Source { name: string; file: string; load(): void | Promise<void>; done: boolean }
let sources: Source[] = [];
const names = new Set<string>();
const named = (s: string): string => { const n = s.trim().replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '').replace(/^(?=\d)/, 't') || 'data'; let k = n; for (let i = 2; names.has(k.toLowerCase()); i++) k = `${n}_${i}`; names.add(k.toLowerCase()); return k; };

function csv(f: Open, to: string, tab: boolean): void {
  now = f; db.registerFileHandle(FROM, 1, 1, false);
  try {
    const head = Buffer.alloc(4); readSync(f.fd, head, 0, 4, 0); const wide = (head[0] === 0xff && head[1] === 0xfe) || (head[0] === 0xfe && head[1] === 0xff);
    const read = (more: string) => `read_csv('${FROM}'${tab ? ", delim='\\t'" : ''}, max_line_size=20000000${more})`; let set = wide ? ", encoding='utf-16'" : '';
    const extra = (): string => {   // 007 is a name and no 7; and 3,50 is a number where ; stands between the columns
      const t = run(`select * from ${read(`${set}, all_varchar=true`)} limit 20000`), cols: string[] = t.schema.fields.map((x: any) => x.name), rows = lines(t), as = cols.filter((_, i) => rows.some((r) => /^[-+]?0\d/.test(r[i] ?? '') && !/[-:/.\sT]/.test(r[i]!)));
      const half = cols.some((_, i) => rows.some((r) => /^-?\d+,\d+$/.test(r[i] ?? ''))) && !cols.some((_, i) => rows.some((r) => /^-?\d+\.\d+$/.test(r[i] ?? '')));
      return `${half ? ", decimal_separator=','" : ''}${as.length ? `, types={${as.map((x) => `${lit(x)}:'VARCHAR'`).join()}}` : ''}`;
    };
    const tries = [() => read(set + extra()), () => read(`${set}${extra()}, sample_size=-1`), () => read(`${set}, all_varchar=true, null_padding=true, strict_mode=false`)]; let why: Error | null = null;
    for (let i = 0; i < tries.length; i++) {
      try { run(`create or replace table ${id(to)} as from ${tries[i]!()}`); why = null; break; }
      catch (x) { why = x as Error; if (/Out of Memory|memory/i.test(why.message) && !/Conversion/.test(why.message)) throw why; if (!set && /unicode|utf-?8/i.test(why.message)) { set = ", encoding='latin-1'"; i = -1; } }
    }
    if (why) throw why;
  } finally { now = null; db.dropFile(FROM); }
  for (const x of colsOf(to)) if (/^(TIMESTAMP WITH TIME ZONE|TIME|UUID|BIT|BLOB|INTERVAL)/.test(x.type)) run(`alter table ${id(to)} alter ${id(x.name)} type ${/^TIMESTAMP W/.test(x.type) ? 'TIMESTAMP' : 'VARCHAR'}`);
}

// Rows that were read here go over in batches of words. What each column holds is noted as it comes, and it becomes a column of that kind at the end.
const INT = 1, NUM = 2, YES = 4, DAY = 8, WORD = 16;
function taker(to: string) {
  const at = new Map<string, number>(), seen: number[] = []; let rows: (string | null)[][] = [], made = false;
  const say = (i: number, v: unknown): string | null => {
    if (v === null || v === undefined) return null;
    switch (typeof v) {
      case 'number': if (!Number.isFinite(v)) return null; seen[i]! |= Number.isSafeInteger(v) ? INT : NUM; return String(v);
      case 'bigint': seen[i]! |= INT; return String(v); case 'boolean': seen[i]! |= YES; return String(v); case 'string': seen[i]! |= WORD; return v;
      default: if (v instanceof Date) { if (Number.isNaN(v.getTime())) return null; seen[i]! |= DAY; return v.toISOString().replace('T', ' ').replace('Z', ''); }
        seen[i]! |= WORD; return v instanceof Uint8Array ? `${v.length} bytes` : JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? String(x) : x));
    }
  };
  const word = (s: string | null | undefined): string => (s === null || s === undefined ? '' : `"${s.includes('"') ? s.replaceAll('"', '""') : s}"`);
  const flush = () => {
    if (!made) { run(`create or replace table ${id(to)}(${[...at.keys()].map((k) => `${id(k)} varchar`).join() || 'nothing varchar'})`); made = true; } if (!rows.length || !at.size) { rows = []; return; }
    const n = at.size, all = rows; rows = []; let long = 1000; const text = all.map((r) => { let s = word(r[0]); for (let i = 1; i < n; i++) s += `,${word(r[i])}`; if (s.length > long) long = s.length; return s; }).join('\n') + '\n'; db.registerFileBuffer(PART, Buffer.from(text)); now = null;
    try { run(`insert into ${id(to)} select * from read_csv('${PART}', header=false, auto_detect=false, delim=',', quote='"', escape='"', new_line='\\n', allow_quoted_nulls=false, null_padding=false, max_line_size=${Math.max(2000000, long * 4)}, columns={${[...at.keys()].map((_, i) => `'c${i}':'VARCHAR'`).join()}})`); } finally { db.dropFile(PART); }
  };
  const col = (k: string): number => { let i = at.get(k); if (i === undefined) { if (at.size >= 2000) throw new Error('This file has too many columns'); let as = k || 'column'; if ([...at.keys()].some((x) => x.toLowerCase() === as.toLowerCase())) { for (let n = 1; ; n++) if (![...at.keys()].some((x) => x.toLowerCase() === `${as}_${n}`.toLowerCase())) { as = `${as}_${n}`; break; } } i = at.size; at.set(as, i); alias.set(k, i); seen.push(0); if (made) run(`alter table ${id(to)} add column ${id(as)} varchar`); } return i; }, alias = new Map<string, number>();
  let held = 0; const put = (r: (string | null)[]) => { rows.push(r); for (const s of r) if (s) held += s.length; if (rows.length >= BATCH || held > 3e7) { held = 0; flush(); } };
  return {
    cols(l: string[]) { for (const k of l) col(k); },
    list(l: unknown[]) { put(l.map((v, i) => say(i, v))); },
    object(o: Record<string, unknown>) { const r: (string | null)[] = new Array(at.size).fill(null); for (const k in o) { const i = alias.get(k) ?? col(k); r[i] = say(i, o[k]); } put(r); },
    end() {
      flush();
      [...at.keys()].forEach((k, i) => {
        const s = seen[i]!, x = id(k), t = id(to), fits = (type: string, like: string) => first(`select count(*) from (select 1 from ${t} where ${x} is not null and (not regexp_full_match(${x}, ${lit(like)}) or try_cast(${x} as ${type}) is null) limit 1)`) === 0; let type = '';
        if (!s || s & WORD) { if (s === WORD) type = fits('DATE', '\\d{4}-\\d{2}-\\d{2}') ? 'DATE' : fits('TIMESTAMP', '\\d{4}-\\d{2}-\\d{2}[ T]\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?Z?') ? 'TIMESTAMP' : ''; }
        else if (s === INT) type = fits('BIGINT', '-?\\d+') ? 'BIGINT' : ''; else if (!(s & ~(INT | NUM))) type = 'DOUBLE'; else if (s === YES) type = 'BOOLEAN'; else if (s === DAY) type = fits('DATE', '\\d{4}-\\d{2}-\\d{2} 00:00:00\\.000') ? 'DATE' : 'TIMESTAMP';
        if (type) run(`alter table ${t} alter ${x} type ${type}`);
      });
    },
  };
}
const TEXT = 5e8;
const bigs = (s: string): any => JSON.parse(s, (_, v, x?: { source?: string }) => (typeof v === 'number' && Number.isInteger(v) && !Number.isSafeInteger(v) && x?.source && /^-?\d+$/.test(x.source) ? BigInt(x.source) : v)), parse = (s: string): any => (/\d{16}/.test(s) ? bigs(s) : JSON.parse(s));   // a long number keeps all its digits
const isRow = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function json(f: Open, to: string): void {
  const t = taker(to), give = (v: unknown) => { if (isRow(v)) t.object(v); else if (Array.isArray(v)) t.object(Object.fromEntries(v.map((x, i) => [`column${i + 1}`, x]))); else t.object({ value: v }); };
  const buf = Buffer.allocUnsafe(1 << 22), start = buf.subarray(0, readSync(f.fd, buf, 0, 1 << 16, 0)).toString('utf8').replace(/^\ufeff/, '').trimStart(), line = start.split('\n', 1)[0]!.trim(); let each = f.size > TEXT;
  if (start[0] !== '[') try { JSON.parse(line); each ||= start.slice(line.length).trim().length > 0; } catch { /* one thing over many lines, or a very long first one */ }
  if (!each) {
    const all = Buffer.allocUnsafe(f.size); let got = 0; while (got < f.size) { const n = readSync(f.fd, all, got, Math.min(1 << 26, f.size - got), got); if (!n) break; got += n; } let v: unknown;
    try { v = parse(all.subarray(0, got).toString('utf8').replace(/^\ufeff/, '')); } catch { if (start[0] === '[' || line.length < 6e4 || all.indexOf(10) < 0) throw new Error('is not JSON'); each = true; }   // its first line was too long to know
    if (!each) {
    if (isRow(v)) { const lists = Object.values(v).filter((x): x is unknown[] => Array.isArray(x) && x.length > 0 && x.every(isRow)).sort((a, b) => b.length - a.length); v = lists[0] ?? [v]; }   // {"loaves": [...]}: its longest list is what is looked at
    for (const x of Array.isArray(v) ? v : [v]) give(x); t.end(); return;
    }
  }
  if (start[0] === '[') throw new Error('This file is too big. Write it as one JSON object on each line');
  let n = 0, left: Buffer[] = [], at = 0; const one = (b: Buffer) => { n++; const s = (left.length ? Buffer.concat([...left, b]) : b).toString('utf8').trim(); left = []; if (!s) return; let v: unknown; try { v = parse(n === 1 ? s.replace(/^\ufeff/, '') : s); } catch { throw new Error(`Line ${n} is not JSON`); } give(v); };
  for (;;) { const got = readSync(f.fd, buf, 0, buf.length, at); if (!got) break; at += got; let from = 0, i; const b = buf.subarray(0, got); while ((i = b.indexOf(10, from)) >= 0) { one(b.subarray(from, i)); from = i + 1; } if (from < got) left.push(Buffer.from(b.subarray(from))); if (left.reduce((a, x) => a + x.length, 0) > 5e7) throw new Error(`Line ${n + 1} is too long`); }
  if (left.length) one(Buffer.alloc(0)); t.end();
}
async function parquet(f: Open, to: string): Promise<void> {
  const file = { byteLength: f.size, slice: (a: number, b = f.size) => { const x = new Uint8Array(Math.max(0, b - a)); let got = 0; while (got < x.length) { const n = readSync(f.fd, x, got, x.length - got, a + got); if (!n) break; got += n; } return x.buffer; } }, t = taker(to);
  const metadata = await e.parquetMetadataAsync(file), rows = Number(metadata.num_rows), cols: string[] = e.parquetSchema(metadata).children.map((x: any) => x.element.name); t.cols(cols);
  let from = 0; for (const g of metadata.row_groups) { const end = Math.min(rows, from + Number(g.num_rows)); for (; from < end; from += 122880) for (const o of await e.parquetReadObjects({ file, metadata, compressors: e.compressors, rowStart: from, rowEnd: Math.min(end, from + 122880) })) t.list(cols.map((k) => o[k])); from = end; }
  t.end();
}
// Only its true tables are read, and nothing the file itself says is run: no views, no triggers, no tables that a program makes up. immutable: no lock and no other file beside it is touched.
function sqlite(f: Open): { tables: string[]; load(t: string, to: string): void } {
  const open = () => { const s = new DatabaseSync(`file:/dev/fd/${f.fd}?immutable=1`, { readOnly: true, allowExtension: false, enableDoubleQuotedStringLiterals: false }); s.enableDefensive?.(true); s.exec('pragma trusted_schema=off; pragma cell_size_check=on; pragma mmap_size=0'); return s; };
  const s = open(); let tables: string[];
  try { tables = (s.prepare("select name, sql from sqlite_schema where type='table' and name not like 'sqlite\\_%' escape '\\'").all() as { name: string; sql: string }[]).filter((x) => typeof x.name === 'string' && !/^\s*create\s+virtual/i.test(String(x.sql))).map((x) => x.name); } finally { s.close(); }
  return { tables, load(name, to) {
    const d = open(); try {
      const st = d.prepare(`select * from ${id(name)}`), t = taker(to); st.setReadBigInts(true); st.setReturnArrays(true); t.cols(st.columns().map((x) => x.name)); for (const r of st.iterate()) t.list(r as unknown as unknown[]); t.end();
    } finally { d.close(); }
  } };
}
async function load(files: Open[]): Promise<void> {
  if (!e) { e = await import(here('data-engine.js').href); db = await e.start(brotliDecompressSync(readFileSync(here('duckdb.wasm.br'))), WAYS); c = db.connect(); for (const s of SHUT) run(`set ${s}`); }
  for (const f of files) {
    const dot = f.name.lastIndexOf('.'), end = f.name.slice(dot + 1).toLowerCase(), stem = f.name.slice(0, dot), add = (name: string, go: (to: string) => void | Promise<void>) => { const to = named(name); sources.push({ name: to, file: f.name, done: false, load: () => go(to) }); };
    if (!f.size) throw new Error(`${f.name} is empty`);
    if (end === 'csv' || end === 'tsv') add(stem, (to) => csv(f, to, end === 'tsv')); else if (/^(json|ndjson|jsonl)$/.test(end)) add(stem, (to) => json(f, to)); else if (end === 'parquet') add(stem, (to) => parquet(f, to));
    else { let s; try { s = sqlite(f); } catch { throw new Error(`${f.name} cannot be read`); } for (const t of s.tables) add(t, (to) => s.load(t, to)); }
  }
}
const ready = async (s: Source): Promise<void> => {   // a table is made when it is first asked for
  if (s.done) return; parentPort!.postMessage({ reading: s.file });
  try { await s.load(); } catch (x) { run(`drop table if exists ${id(s.name)}`); const m = plain((x as Error).message); throw m.error === BIG ? m : { error: /^(Line \d+ |This file )/.test(m.error) ? `${s.file}: ${m.error}` : `${s.file} ${m.error === 'is not JSON' ? m.error : 'cannot be read'}` } satisfies Wrong; } s.done = true; parentPort!.postMessage({ reading: '' });
};

// ---- what went wrong, in few words. What the engine says is never shown: its own words name settings and things to install that are not here. A chat gets them beside ours (full), to mend its question.
const BIG = 'This is too much for the memory', unq = (s: string) => s.replace(/^"|"$/g, '');
const OURS: [RegExp, (m: RegExpExecArray) => string][] = [
  [/Referenced column "(.+?)" (?:was )?not found/, (m) => `No column ${m[1]}`], [/Table with name (.+?) does not exist/, (m) => `No table ${unq(m[1]!)}`], [/(?:does not have a column named|Values list ".*?" does not have a column named) "(.+?)"/, (m) => `No column ${m[1]}`], [/Referenced table "(.+?)" not found/, (m) => `No table ${m[1]}`],
  [/syntax error at end of input/, () => 'It stops too early'], [/unterminated quoted/, () => 'A quote is not closed'], [/syntax error at or near "([\s\S]+?)"$/m, (m) => `Not understood at ${m[1]!.slice(0, 40)}`],
  [/column "(.+?)" must appear in the GROUP BY/, (m) => `${m[1]} is not in group by`], [/cannot contain aggregates/, () => 'A sum or a count goes in having, not here'], [/Ambiguous reference to column name "(.+?)"/, (m) => `${m[1]} is in more than one table`],
  [/disabled by configuration|Cannot access|[Pp]ermission Error|extension/, () => 'Only the files of this look can be read'], [/Function with name "?(\S+?)"? (?:does not exist|is not)/, (m) => `No function ${m[1]}`], [/No function matches .*?'(\S+?)\(/, (m) => `${m[1]} does not fit what it is given`],
  [/Could not convert string '(.*?)' to (\w+)/, (m) => `"${m[1]!.slice(0, 60)}" is not ${/DATE|TIME/.test(m[2]!) ? 'a date' : /BOOL/.test(m[2]!) ? 'yes or no' : 'a number'}`], [/(?:date|time|timestamp) field[^"]*"(.*?)"/i, (m) => `"${m[1]!.slice(0, 60)}" is not a date`],
  [/More than one row returned by a subquery/, () => 'The inner question gives more than one row'], [/same number of result columns/, () => 'Both parts need as many columns'], [/Overflow|out of range/i, () => 'A number is too big'],
];
const plain = (m: string, ends = 0): Wrong => {   // ends: how many lines the question has; a mistake below them is that it stops too early
  if (/Out of Memory|out of memory|memory access out of bounds|Array buffer allocation/i.test(m)) return { error: BIG }; if (/multiple statements/.test(m)) return { error: 'One question at a time' };
  if (!/^[A-Z][A-Za-z -]*? Error: /.test(m) && !/\n\nLINE \d+:/.test(m)) return { error: m.slice(0, 600) };   // our own
  const at = /\n\nLINE (\d+): ([^\n]*)\n( *)\^/.exec(m), full = m.split(/\n\nLINE \d+:/)[0]!.trim().slice(0, 600), line = at ? Number(at[1]) - (ends ? 1 : 0) : 0; if (ends && line > ends) return { error: 'It stops too early', full };
  let error = 'This question does not work'; for (const [re, say] of OURS) { const x = re.exec(full); if (x) { error = say(x); break; } }
  return { error, full, ...(line > 0 ? { line, ...(!at![2]!.startsWith('...') ? { at: Math.max(1, at![3]!.length - `LINE ${at![1]}: `.length + 1) } : {}) } : {}) };
};

// ---- an answer: the rows of a question or a table, those that pass, put together, in order. The last few are kept, so scrolling and a chart do not ask again.
interface Made { t: string; cols: Col[]; base: Col[]; baseT: string; where: string; order: string; rows: number; of: number; table: string }
const kept = new Map<string, Made>(), bases = new Map<string, { t: string; cols: Col[]; rows: number }>(), used = new Map<string, number>(); let turn = 0, n = 0;
const count = (t: string) => first(`select count(*) from ${id(t)}`);
const passed = (t: string, where: string, cols: Col[], rows: number): Col[] => { const some = cols.filter((x) => x.empty), full = some.length ? lines(run(`select ${some.map((x) => `count(${id(x.name)})`).join()} from ${id(t)}${where}`))[0]! : []; return cols.map((x) => (x.empty ? { ...x, empty: rows - Number(full[some.indexOf(x)]) } : x)); };   // how many are empty among the rows that pass
const described = (t: string, rows: number): Col[] => { const cols = colsOf(t), full = cols.length ? lines(run(`select ${cols.map((x) => `count(${id(x.name)})`).join()} from ${id(t)}`))[0]! : []; return cols.map((x, i) => ({ name: x.name, kind: kindOf(x.type), empty: rows - Number(full[i]) })); };
const drop = (t: string) => { if (t.startsWith('_')) run(`drop table if exists ${id(t)}`); };
function trim(most: number, but = ''): void {   // the oldest go
  const old = [...kept.keys()].filter((k) => k !== but).sort((a, b) => used.get(a)! - used.get(b)!); while (kept.size > most && old.length) { const k = old.shift()!, m = kept.get(k)!; kept.delete(k); used.delete(k); if (m.order) drop(m.order); if (m.t !== m.baseT) drop(m.t); }
  for (const [k, b] of bases) if (b.t.startsWith('_') && ![...kept.values()].some((m) => m.baseT === b.t)) { bases.delete(k); drop(b.t); }
}
const col = (cols: Col[], c: string): Col => { const x = cols.find((y) => y.name === c); if (!x) throw { error: `No column ${c}` } satisfies Wrong; return x; };
function test(cols: Col[], f: Filter): string {
  const x = col(cols, f.c), q = id(f.c), v = f.v.trim(); if (f.how === 'empty') return x.kind === 'words' ? `(${q} is null or ${q}='')` : `${q} is null`; if (f.how === 'full') return x.kind === 'words' ? `${q}<>''` : `${q} is not null`; if (f.how === 'has') return `contains(lower(${q}::varchar), lower(${lit(f.v)}))`;
  const sign = { is: '=', not: 'is distinct from', more: '>', less: '<' }[f.how]; if (x.kind === 'words') return `${q} ${sign} ${lit(f.v)}`; if (x.kind === 'yes') { const b = /^(yes|true|1)$/i.test(v) ? 'true' : /^(no|false|0)$/i.test(v) ? 'false' : ''; if (!b) throw { error: `${f.c}: Yes or No` } satisfies Wrong; return `${q} ${sign} ${b}`; }
  if (x.kind === 'number') { const s = v.replace(/,(?=\d{3})/g, ''); if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) throw { error: `${f.c}: "${f.v}" is not a number` } satisfies Wrong; return `${q} ${sign} ${s}`; }
  const d = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?(?:[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?))?$/.exec(v); if (!d || !lines(run(`select try_cast(${lit(`${d[1]}-${d[2] ?? '01'}-${d[3] ?? '01'}${d[4] ? ` ${d[4]}` : ''}`)} as timestamp)`))[0]![0]) throw { error: `${f.c}: "${f.v}" is not a date` } satisfies Wrong;
  // 2027, 2027-01 and 2027-01-31 mean all of that year, month or day
  const a = `timestamp ${lit(`${d[1]}-${d[2] ?? '01'}-${d[3] ?? '01'} ${d[4] ?? '00:00'}${d[4]?.length === 5 || !d[4] ? ':00' : ''}`)}`, b = `(${a} + interval 1 ${d[4] ? (d[4].length === 5 ? 'minute' : 'second') : d[3] ? 'day' : d[2] ? 'month' : 'year'})`;
  return f.how === 'is' ? `(${q} >= ${a} and ${q} < ${b})` : f.how === 'not' ? `(${q} is null or ${q} < ${a} or ${q} >= ${b})` : f.how === 'more' ? `${q} >= ${b}` : `${q} < ${a}`;
}
async function base(ask: Ask): Promise<{ t: string; cols: Col[]; rows: number; table: string }> {
  const sql = ask.sql.trim().replace(/;\s*$/, ''), lead = ask.sql.length - ask.sql.trimStart().length, skip = ask.sql.slice(0, lead).split('\n').length - 1;
  if (!sql) { const s = sources.find((x) => x.name === ask.table) ?? sources[0]; if (!s) throw { error: 'No table in this file' } satisfies Wrong; await ready(s); let b = bases.get(` ${s.name}`); if (!b) { const rows = count(s.name); bases.set(` ${s.name}`, b = { t: s.name, rows, cols: described(s.name, rows) }); } return { ...b, table: s.name }; }
  const had = bases.get(sql); if (had) return { ...had, table: '' }; const t = `_q${++n}`;
  for (;;) {
    try { once(`create table ${t} as select * from (\n${sql}\n)`); break; } catch (x) {
      const m = (x as Error).message, s = /Table with name (.+?) does not exist/.exec(m)?.[1], one = s && sources.find((y) => y.name.toLowerCase() === s.replace(/^"|"$/g, '').toLowerCase()); if (one && !one.done) { await ready(one); continue; }
      const w = plain(m, sql.split('\n').length); if (s) w.error += `. There ${sources.length === 1 ? 'is' : 'are'} ${sources.slice(0, 20).map((y) => y.name).join(', ')}`; if (w.line) w.line += skip; if (w.line === skip + 1 && w.at) w.at += lead - (ask.sql.lastIndexOf('\n', lead - 1) + 1); throw w;
    }
  }
  for (const x of colsOf(t)) if (/^TIMESTAMP WITH/.test(x.type)) run(`alter table ${t} alter ${id(x.name)} type TIMESTAMP`); const rows = count(t), b = { t, rows, cols: described(t, rows) }; bases.set(sql, b); return { ...b, table: '' };
}
async function make(ask: Ask): Promise<Made> {
  const k = JSON.stringify([ask.sql ? '' : ask.table, ask.sql, ask.filters, ask.group, ask.sort]), had = kept.get(k); if (had) { used.set(k, ++turn); return had; }
  trim(KEPT - 1); const b = await base(ask), where = ask.filters.length ? ` where ${ask.filters.map((f) => test(b.cols, f)).join(' and ')}` : ''; let t = b.t, cols = b.cols, rows = b.rows, of = b.rows, order = '', left = where;
  try {
    if (ask.group) {
      const by = ask.group.by.map((g) => { const x = col(b.cols, g[0]); return g[1] && x.kind === 'date' ? `date_trunc('${g[1]}', ${id(g[0])})::date as ${id(groupedAs(g))}` : `${id(g[0])} as ${id(groupedAs(g))}`; }), show = ask.group.show.map((s) => { if (s[0] === 'count') return `count(*) as ${id(shownAs(s))}`; const x = col(b.cols, s[1]); if ((s[0] === 'sum' || s[0] === 'avg') && x.kind !== 'number') throw { error: `${s[1]} holds no numbers` } satisfies Wrong; return `${s[0]}(${id(s[1])}) as ${id(shownAs(s))}`; });
      t = `_g${++n}`; once(`create table ${t} as select ${[...by, ...show].join()} from ${id(b.t)}${where} group by ${by.map((_, i) => i + 1).join()} order by ${by.map((_, i) => `${i + 1} nulls last`).join()}`); rows = count(t); cols = described(t, rows); left = ''; of = rows;
    }
    if (left || ask.sort) { const s = ask.sort && cols.find((x) => x.name === ask.sort!.c); if (left || s) { order = `_o${++n}`; once(`create table ${order} as select rowid as r from ${id(t)}${left}${s ? ` order by ${id(s.name)} ${ask.sort!.down ? 'desc' : 'asc'} nulls last, rowid` : ''}`); rows = count(order); if (left) cols = passed(t, left, cols, rows); } }   // a column that is no longer there does not sort
  } catch (x) { if (order) drop(order); if (t !== b.t) drop(t); throw x; }
  const m: Made = { t, cols, base: b.cols, baseT: b.t, where, order, rows, of, table: b.table }; kept.set(k, m); used.set(k, ++turn); return m;
}
const page = (m: Made, from: number, size: number, long: number): any => { const cols = m.cols.map((x) => { const q = id(x.name), s = `${x.kind === 'number' ? q : `b.${q}`}::varchar`; return x.kind === 'words' ? (long ? `left(b.${q}::varchar, ${long})` : `b.${q}::varchar`) : s; }), a = Math.max(0, from), z = a + size;
  return m.order ? run(`select ${cols.join()} from (select rowid as p, r from ${m.order} where rowid >= ${a} and rowid < ${z}) o join ${id(m.t)} b on b.rowid = o.r order by o.p`) : run(`select ${cols.join()} from ${id(m.t)} b where rowid >= ${a} and rowid < ${z} order by rowid`); };
const from = (m: Made) => (m.order ? `(select b.* from ${m.order} o join ${id(m.t)} b on b.rowid = o.r)` : id(m.t));

// ---- the points of a chart. Never more than can be seen: of many bars the first, of many points every so many.
const BARS = 60, DOTS = 3000, SERIES = 8;
function points(m: Made, ch: Chart): Points {
  const x = col(m.cols, ch.x), ys = ch.y.map((y) => col(m.cols, y)); if (!ys.length) throw { error: 'Choose what is drawn' } satisfies Wrong; for (const y of ys) if (y.kind !== 'number') throw { error: `${y.name} holds no numbers` } satisfies Wrong;
  if (ch.kind === 'points' && x.kind === 'words') throw { error: 'Points need a number or a date across' } satisfies Wrong;
  const src = from(m), qx = id(x.name), inOrder = ch.kind !== 'bar' && x.kind !== 'words', by = ch.by && ch.by !== ch.x ? col(m.cols, ch.by) : null, val = (y: Col) => `${id(y.name)}::double`;
  if (by && ch.kind !== 'points') {
    const y = ys[0]!, qb = id(by.name), names = lines(run(`select coalesce(${qb}::varchar, '') from ${src} group by 1 order by sum(abs(${val(y)})) desc nulls last, 1 limit ${SERIES}`)).map((r) => r[0]!).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const at = lines(run(`select ${qx}::varchar from (select ${qx}, min(p) p from (select *, row_number() over () p from ${src}) where coalesce(${qb}::varchar, '') in (${names.map(lit).join()}) group by ${qx}) order by ${inOrder || x.kind !== 'words' ? qx : 'p'}`)).map((r) => r[0]!), all = at.length, some = few(at.map((_, i) => i), ch.kind === 'bar' ? BARS : DOTS, ch.kind === 'bar'), place = new Map(some.map((i, k) => [at[i] ?? '\0', k]));
    const out = names.map(() => new Array<number | null>(some.length).fill(null)); for (const [a, b, v] of lines(run(`select ${qx}::varchar, coalesce(${qb}::varchar, ''), sum(${val(y)}) from ${src} where coalesce(${qb}::varchar, '') in (${names.map(lit).join()}) group by 1, 2`))) { const i = place.get(a ?? '\0'); if (i !== undefined) out[names.indexOf(b!)]![i] = v === null ? null : Number(v); }
    return { x: x.kind, names: names.map((s) => s || 'Empty'), at: some.map((i) => at[i]!), lines: out, all, how: some.length < all ? (ch.kind === 'bar' ? 'first' : 'even') : '' };
  }
  const most = ch.kind === 'bar' ? BARS : DOTS, all = first(`select count(*) from ${src}${inOrder ? ` where ${qx} is not null` : ''}`), step = ch.kind === 'bar' ? 1 : Math.max(1, Math.ceil(all / most)), names = by ? lines(run(`select coalesce(${id(by.name)}::varchar, '') from ${src} group by 1 order by count(*) desc, 1 limit 3`)).map((r) => r[0]!) : [];
  const rows = lines(run(`select a, ${ys.map((_, i) => `y${i}`).join()}${by ? ', b' : ''} from (select ${qx}::varchar a, ${ys.map((y, i) => `${val(y)} y${i}`).join()}${by ? `, coalesce(${id(by.name)}::varchar, '') b` : ''}, row_number() over (${inOrder ? `order by ${qx}` : ''}) p from ${src}${inOrder ? ` where ${qx} is not null` : ''}) where (p - 1) % ${step} = 0 order by p limit ${most}`)), v = (s: string | null | undefined) => (s === null || s === undefined || !Number.isFinite(Number(s)) ? null : Number(s));
  const line = by ? [...names.map((nm) => rows.map((r) => (r[2] === nm ? v(r[1]) : null))), ...(rows.some((r) => !names.includes(r[2]!)) ? [rows.map((r) => (names.includes(r[2]!) ? null : v(r[1])))] : [])] : ys.map((_, i) => rows.map((r) => v(r[i + 1])));
  return { x: x.kind, names: by ? [...names.map((s) => s || 'Empty'), ...(line.length > names.length ? ['Other'] : [])] : ys.map((y) => y.name), at: rows.map((r) => r[0]!), lines: line, all, how: rows.length < all ? (ch.kind === 'bar' ? 'first' : 'even') : '' };
}
const few = (l: number[], most: number, cut: boolean): number[] => { if (l.length <= most) return l; if (cut) return l.slice(0, most); const s = Math.ceil(l.length / most); return l.filter((_, i) => i % s === 0); };

async function work(j: Job): Promise<unknown> {
  if (j.do === 'load') { await load(j.files); return sources.map(({ name, file }) => ({ name, file })); }
  const m = await make(j.ask);
  switch (j.do) {
    case 'answer': return { tables: sources.map(({ name, file }) => ({ name, file })), table: m.table, cols: m.cols, base: m.base, rows: m.rows, of: m.of } satisfies Answer;
    case 'rows': return lines(page(m, j.from, j.n, LONG));
    case 'reckon': { const x = col(m.cols, j.c), q = id(j.c), r = lines(run(`select count(${q}), approx_count_distinct(${q}), min(${q})::varchar, max(${q})::varchar${x.kind === 'number' ? `, sum(${q})::varchar, avg(${q})::varchar` : ''} from ${from(m)}`))[0]!; return { rows: m.rows, full: Number(r[0]), kinds: Number(r[1]), min: r[2]?.slice(0, 200) ?? null, max: r[3]?.slice(0, 200) ?? null, ...(x.kind === 'number' ? { sum: r[4], avg: r[5] } : {}) }; }
    case 'values': { const b = m.base, q = id(col(b, j.c).name), others = j.ask.filters.filter((f) => f.c !== j.c).map((f) => test(b, f)), w = [...others, ...(j.q ? [`contains(lower(${q}::varchar), lower(${lit(j.q)}))`] : [])]; return lines(run(`select left(${q}::varchar, ${LONG}), count(*) from ${id(m.baseT)}${w.length ? ` where ${w.join(' and ')}` : ''} group by ${q} order by 2 desc, 1 nulls last limit 100`)).map(([v, k]) => [v, Number(k)]); }
    case 'chart': return points(m, j.chart);
    case 'csv': return (j.from ? '' : `\ufeff${m.cols.map((x) => csvWord(x.name, true)).join(',')}\r\n`) + lines(page(m, j.from, j.n, 0)).map((r) => r.map((v, i) => (v === null ? '' : csvWord(v, m.cols[i]!.kind === 'words'))).join(',') + '\r\n').join('');
  }
}
let last: Promise<unknown> = Promise.resolve();
parentPort!.on('message', ({ k, job }: { k: number; job: Job }) => {
  last = last.then(async () => {
    try { let data: unknown; try { data = await work(job); } catch (x) { if (job.do === 'load' || !(x instanceof Error) || plain(x.message).error !== BIG) throw x; trim(0); data = await work(job); } parentPort!.postMessage({ k, data }); }   // once more, with nothing of before in the way
    catch (x) { parentPort!.postMessage({ k, ...(x instanceof Error ? plain(x.message) : x as Wrong) }); }
  });
});
