// The SQLite of the Database app on the website, in a worker of its own: a heavy query stops nobody, and ending the worker ends it. sqlite-page.ts starts it and hands in the wasm.
// Its own rules (build.ts, _headers) let it run wasm and nothing else: no address, no script, no other worker. So a file somebody opens has nowhere to send anything.
// The database lies in the browser's private files (OPFS), by SQLite's own "sahpool" VFS: it needs no cross-origin isolation, and one page at a time holds it. Where a browser has none (a private window), it is in memory.
import { t as init } from './vendor/sqlite/sqlite3.js';

type Row = (string | number | null | { bytes: number })[];
interface Answer { columns: string[]; left: number; rows: Row[]; from: number; more: boolean; again?: string; changes?: number }
const PART = 4_000_000, MOST = 200_000_000, HEAP = 1_000_000_000, ROWS = 50, COLUMNS = 100, LETTERS = 600_000;
const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const post = (m: unknown, over: Transferable[] = []) => (postMessage as (m: unknown, over: Transferable[]) => void)(m, over);
const TORN = 'database disk image is malformed';   // SQLite's own words; the page of the app makes them plain
let s: any, pool: any = null, db: any = null, now = '';

// Another page that has it lets go a moment after it is closed, and so does a worker that was stopped: ask again for a while.
async function start(wasm: ArrayBuffer): Promise<boolean> {
  (globalThis as any).sqlite3ApiConfig = { disable: { vfs: { kvvfs: true, opfs: true, 'opfs-vfs': true, 'opfs-wl': true } } };
  s = await (init as any)({ instantiateWasm: (parts: WebAssembly.Imports, done: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => { void WebAssembly.instantiate(wasm, parts).then((r) => done(r.instance, r.module)); return {}; } });
  for (let i = 0; !pool; i++) {
    // preserveOnInitFailure: without it a second page would wipe what the first one keeps
    try { pool = await s.installOpfsSAHPoolVfs({ directory: '.bakery-database', preserveOnInitFailure: true, forceReinitIfPreviouslyFailed: true }); }
    catch (e) { if (!/^(NoModificationAllowed|InvalidState)Error$/.test((e as Error).name)) break; if (i === 20) throw new Error('Open in another tab'); await nap(150); }
  }
  return !!pool;
}

// What a statement may do is asked for each part of it. No other file is ever attached (VACUUM names an empty one for itself), and a PRAGMA sets nothing but what a dump sets.
const SETS = /^(table_info|table_xinfo|table_list|index_list|index_info|index_xinfo|foreign_key_list|foreign_key_check|integrity_check|quick_check|foreign_keys|defer_foreign_keys|recursive_triggers|user_version|application_id)$/i;
function guard(d: any) {
  const c = s.capi;
  for (const [what, on] of [[c.SQLITE_DBCONFIG_DEFENSIVE, 1], [c.SQLITE_DBCONFIG_TRUSTED_SCHEMA, 0], [c.SQLITE_DBCONFIG_ENABLE_LOAD_EXTENSION, 0]]) d.checkRc(c.sqlite3_db_config(d.pointer, what, on, 0));
  c.sqlite3_limit(d.pointer, c.SQLITE_LIMIT_LENGTH, MOST);
  d.exec(`PRAGMA hard_heap_limit = ${HEAP}; PRAGMA cell_size_check = ON;`);
  const size = Number(d.selectValue('PRAGMA page_size')); d.exec(`PRAGMA max_page_count = ${Math.floor(MOST / size)}`);
  d.checkRc(c.sqlite3_set_authorizer(d.pointer, (_: unknown, act: number, a: string, b: string) => (
    (act === c.SQLITE_ATTACH && a) || (act === c.SQLITE_PRAGMA && b && !SETS.test(a)) || (act === c.SQLITE_FUNCTION && /^load_extension$/i.test(b)) ? c.SQLITE_DENY : c.SQLITE_OK), 0));
  d.selectValue('SELECT count(*) FROM sqlite_schema');   // reads its first page: a broken file says so here
  return d;
}
const close = () => { db?.close(); db = null; now = ''; };
const opened = (slot: string) => {
  if (db && now === slot) return db;
  if (!pool?.getFileNames().includes(`/${slot}`)) throw new Error('Gone');
  close(); const d = new pool.OpfsSAHPoolDb(`/${slot}`, 'w'); try { db = guard(d); } catch (e) { d.close(); throw e; }
  now = slot; return db;
};

const EXAMPLE = `CREATE TABLE recipes (id INTEGER PRIMARY KEY, name TEXT NOT NULL, minutes INTEGER, serves INTEGER);
CREATE TABLE ingredients (recipe INTEGER REFERENCES recipes(id), name TEXT NOT NULL, grams REAL);
INSERT INTO recipes VALUES (1,'Flatbread',35,4),(2,'Tomato soup',40,4),(3,'Pancakes',25,3),(4,'Lentil stew',55,6),(5,'Apple cake',70,8);
INSERT INTO ingredients VALUES (1,'Flour',400),(1,'Water',250),(1,'Salt',8),(2,'Tomatoes',900),(2,'Onion',150),(2,'Olive oil',30),(3,'Flour',200),(3,'Milk',300),(3,'Eggs',110),(4,'Lentils',350),(4,'Carrots',200),(4,'Onion',120),(5,'Apples',600),(5,'Flour',250),(5,'Butter',125),(5,'Sugar',NULL);
CREATE VIEW quick AS SELECT name, minutes FROM recipes WHERE minutes <= 40 ORDER BY minutes;`;

// Into the free one of two places: what was there before goes only once the new one can be read.
async function load({ slot, file }: { slot: string; file?: File }) {
  let head = new Uint8Array(), d: any;
  if (file) {
    if (file.size > MOST) throw new Error('This file is over 200 MB. That is too big for this app');
    head = new Uint8Array(await file.slice(0, 100).arrayBuffer());
    if (new TextDecoder('latin1').decode(head.subarray(0, 16)) !== 'SQLite format 3\0') throw new Error('This is not a SQLite file');
    if (file.size < 512 || file.size % 512) throw new Error(TORN);
  }
  const at = `/${slot}`, waiting = head[18] === 2 || head[19] === 2;   // 2: newer rows can wait in a second file beside this one (WAL), which we were not given
  try {
    if (pool) {
      pool.unlink(at);
      if (file) { let from = 0; await pool.importDb(at, async () => { if (from >= file.size) return undefined; const part = new Uint8Array(await file.slice(from, from += PART).arrayBuffer()); return part; }); }
      d = new pool.OpfsSAHPoolDb(at, 'c');
    } else {
      d = new s.oo1.DB(':memory:');
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer()), c = s.capi; bytes[18] = bytes[19] = 1;
        d.checkRc(c.sqlite3_deserialize(d.pointer, 'main', s.wasm.allocFromTypedArray(bytes), bytes.length, bytes.length, c.SQLITE_DESERIALIZE_FREEONCLOSE | c.SQLITE_DESERIALIZE_RESIZEABLE));
      }
    }
    if (!file) d.exec(EXAMPLE);
    guard(d);
  } catch (e) { d?.close(); pool?.unlink(at); throw e; }
  close(); db = d; now = slot;
  for (const f of pool?.getFileNames() ?? []) if (f !== at) pool.unlink(f);
  return { ...about(), waiting };
}
const tables = () => db.selectObjects(`SELECT name, type = 'view' AS view FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name LIMIT 1000`).map((t: any) => ({ name: String(t.name), view: !!t.view }));
const about = () => ({ size: Number(db.selectValue('PRAGMA page_count')) * Number(db.selectValue('PRAGMA page_size')), tables: tables() });

// The rows of one statement, as server.mjs of the app gives them: 50 from one on, a long text cut. One that writes goes to its end, whatever it shows.
function rowsOf(st: any, from: number, writes: boolean): Answer {
  const c = s.capi, all: string[] = (st.columnCount ? st.getColumnNames([]) : []).map((n: string) => n.slice(0, 100)), columns = all.slice(0, COLUMNS), rows: Row[] = [];
  const most = Math.min(500, Math.floor(LETTERS / ROWS / Math.max(1, columns.length)));
  const cell = (i: number) => {
    if (c.sqlite3_column_type(st.pointer, i) === c.SQLITE_BLOB) return { bytes: c.sqlite3_column_bytes(st.pointer, i) as number };
    const v = st.get(i); if (typeof v === 'bigint') return Number.isSafeInteger(Number(v)) ? Number(v) : String(v); if (typeof v !== 'string') return v;
    const text = v.slice(0, most).replace(/[\u0000-\u001f\u007f]/g, ' '); return v.length > most ? `${text}…` : text;
  };
  let at = 0, more = false;
  while (st.step()) {
    if (at++ < from) continue;
    if (rows.length === ROWS) { if (writes) continue; more = true; break; }
    rows.push(columns.map((_, i) => cell(i)));
  }
  return { columns, left: all.length - columns.length, rows, from, more };
}
function each(sql: string, go: (st: any, writes: boolean) => void) {
  const { wasm, capi, oo1 } = s, stack = wasm.pstack.pointer, text = wasm.allocCString(sql, true) as [number, number];
  try {
    const st = wasm.pstack.allocPtr(), tail = wasm.pstack.allocPtr(), end = text[0] + text[1];
    for (let at = text[0]; at < end;) {
      db.checkRc(capi.sqlite3_prepare_v3(db.pointer, at, end - at, 0, st, tail)); at = wasm.peekPtr(tail);
      const p = wasm.peekPtr(st); if (!p) continue;   // a comment, or nothing
      const one = oo1.Stmt.wrapHandle(db, p, true); try { go(one, !capi.sqlite3_stmt_readonly(p)); } finally { one.finalize(); }
    }
  } finally { wasm.pstack.restore(stack); wasm.dealloc(text[0]); }
}
// What the visitor typed: every statement of it, one after another. again: the reading at its end, which another page of rows asks for, so nothing is written twice.
function select({ sql, from }: { sql: string; from: number }): Answer {
  const before = db.changes(true, true); let last: Answer = { columns: [], left: 0, rows: [], from: 0, more: false }, wrote = false;
  try {
    each(sql, (st, writes) => {
      if (writes && !wrote) { wrote = true; post({ wrote: true }); }
      const got = rowsOf(st, writes ? 0 : from, writes); if (got.columns.length) last = writes ? got : { ...got, again: s.capi.sqlite3_sql(st.pointer) };
    });
    if (!s.capi.sqlite3_get_autocommit(db.pointer)) db.exec('COMMIT');   // a BEGIN without its end: what is seen is what is kept
  } catch (e) { const why = said(e); if (!s.capi.sqlite3_get_autocommit(db.pointer)) db.exec('ROLLBACK'); throw new Error(why); }
  return wrote ? { ...last, changes: Number(db.changes(true, true) - before) } : last;
}
const said = (e: unknown) => String((e as Error)?.message ?? e).replace(/^(SQLITE_\w+: )?sqlite3 result code \d+: /, '');

const calls: Record<string, (a: any) => unknown> = {
  load, open: about, select,
  rows({ table, from }) {
    if (!tables().some((t: any) => t.name === table)) throw new Error('This table is not there any more');
    let got: Answer | undefined; each(`SELECT * FROM ${quoted(table)}`, (st) => { got = rowsOf(st, from, false); });
    return { ...got, total: Number(db.selectValue(`SELECT count(*) FROM ${quoted(table)}`)) };
  },
  save: () => s.capi.sqlite3_js_db_export(db),
};
let turn: Promise<unknown> = Promise.resolve();
onmessage = ({ data: { n, call, args } }) => {
  turn = turn.then(async () => {
    try {
      if (call === 'start') return post({ n, data: await start(args) });
      if (call !== 'load') opened(args.slot);
      const data = await calls[call]!(args); post({ n, data }, data instanceof Uint8Array ? [data.buffer] : []);
    } catch (e) { post({ n, error: (e as Error)?.name === 'QuotaExceededError' ? 'This browser is full' : said(e) }); }
  });
};
