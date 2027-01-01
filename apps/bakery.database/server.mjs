// The program behind the Database window. The desk starts it, locked in its own folder, and hands each call over as one line of JSON (apps/README.md).
// It asks the desk for the bytes of the file, puts them into a SQLite of its own in memory, and reads there. So nothing it does can reach the owner's file, and no copy lies on the disk.
import { createInterface } from 'node:readline';
import { DatabaseSync, constants as SQL } from 'node:sqlite';

const PART = 4_000_000, MOST = 200_000_000, ROWS = 50, COLUMNS = 100, LETTERS = 600_000;
const READS = [SQL.SQLITE_SELECT, SQL.SQLITE_READ, SQL.SQLITE_FUNCTION, SQL.SQLITE_RECURSIVE];
const quoted = (name) => `"${name.replaceAll('"', '""')}"`;
let now = null;   // the file as it was read last: { db, name, size, changed, waiting }

// The whole file, in parts. It may change meanwhile, and half old, half new is no database: then once more.
async function load(file, again = true) {
  if (file.size > MOST) throw new Error('This file is over 200 MB. That is too big for this app');
  const bytes = Buffer.alloc(file.size);
  let same = true;
  for (let from = 0; same && from < file.size; from += PART) {
    const part = await bakery.files.read('db', undefined, { bytes: true, from, size: PART });
    same = part.changed === file.changed && part.size === file.size;
    if (same) part.body.copy(bytes, from);
  }
  const [after] = (await bakery.files.list('db')).entries;
  if (!same || after.changed !== file.changed || after.size !== file.size) {
    if (again) return load(after, false);
    throw new Error('Another program is writing to this file. Try again in a moment');
  }
  if (bytes.toString('latin1', 0, 16) !== 'SQLite format 3\0') throw new Error('This is not a SQLite file');

  // 2 here means that newer rows can wait in a second file beside this one (WAL). We were not given that one: read what is in this file, and say so.
  const waiting = bytes[18] === 2 || bytes[19] === 2;
  if (waiting) bytes[18] = bytes[19] = 1;

  const db = new DatabaseSync(':memory:');
  db.deserialize(bytes);
  return { db, name: file.name, size: file.size, changed: file.changed, waiting };
}

// Asked before every call. So a right that was taken back counts at once, and a changed file is read anew.
async function fresh() {
  try {
    const [file] = (await bakery.files.list('db')).entries;
    if (now && now.name === file.name && now.size === file.size && now.changed === file.changed) return now;
    now?.db.close();
    now = null;
    return now = await load(file);
  } catch (e) {
    now?.db.close();
    now = null;
    throw e;
  }
}

// Up to 50 rows, from one on. A long text is cut, so that an answer stays small.
function read(db, sql, from) {
  const statement = db.prepare(sql);
  statement.setReadBigInts(true);
  statement.setReturnArrays(true);
  const names = statement.columns().map((c) => String(c.name).slice(0, 100)), columns = names.slice(0, COLUMNS);
  const most = Math.min(500, Math.floor(LETTERS / ROWS / Math.max(1, columns.length)));
  const cell = (v) => {
    if (v === null || typeof v === 'number') return v;
    if (typeof v === 'bigint') return Number.isSafeInteger(Number(v)) ? Number(v) : String(v);
    if (typeof v !== 'string') return { bytes: v.length };
    const text = v.slice(0, most).replace(/[\u0000-\u001f\u007f]/g, ' ');
    return v.length > most ? `${text}…` : text;
  };
  const rows = [];
  let at = 0, more = false;
  for (const row of statement.iterate()) {
    if (at++ < from) continue;
    if (rows.length === ROWS) { more = true; break; }
    rows.push(row.slice(0, COLUMNS).map(cell));
  }
  return { columns, left: names.length - columns.length, rows, from, more };
}

const tablesOf = (db) => db.prepare(`SELECT name, type FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name LIMIT 1000`).all();

const calls = {
  async open() {
    const { db, name, size, changed, waiting } = await fresh();
    return { name, size, changed, waiting, tables: tablesOf(db).map((t) => ({ name: t.name, view: t.type === 'view' })) };
  },
  async rows({ table, from }) {
    const { db, changed } = await fresh();
    if (!tablesOf(db).some((t) => t.name === table)) throw new Error('This table is not there any more');
    return { ...read(db, `SELECT * FROM ${quoted(table)}`, from), total: Number(db.prepare(`SELECT count(*) AS n FROM ${quoted(table)}`).get().n), changed };
  },
  // Words the owner typed. SQLite asks us about each thing they would do, and only reading gets a yes.
  async select({ sql, from }) {
    const { db, changed } = await fresh();
    db.setAuthorizer((action) => (READS.includes(action) ? SQL.SQLITE_OK : SQL.SQLITE_DENY));
    try { return { ...read(db, sql, from), changed }; } finally { db.setAuthorizer(null); }
  },
};

// One call after another, one line in, one line out.
let turn = Promise.resolve();
createInterface({ input: process.stdin }).on('line', (line) => {
  const { n, call, args } = JSON.parse(line);
  turn = turn.then(() => calls[call](args)).then((data) => ({ n, ok: true, data }), (e) => ({ n, ok: false, error: e.message }))
    .then((answer) => process.stdout.write(`${JSON.stringify(answer)}\n`));
});
