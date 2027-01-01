// The Database app as the owner sees it, on a real SQLite file: see example-apps.mjs for how to run it.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { stage } from './example-apps.mjs';

export default async (browser) => {
  const s = await stage(browser, 'bakery.database', { w: 760, h: 560, slow: 4000 }), file = join(s.home, 'shop.db'), choose = (path) => s.book.press({ op: 'choose', id: 'bakery.database', name: 'db', path });
  const cells = () => s.inside(`[...document.querySelectorAll('td')].map((d) => d.textContent)`), print = () => [createHash('sha256').update(readFileSync(file)).digest('hex'), statSync(file).mtimeMs, readdirSync(s.home).join()];
  const ask = async (sql) => { await s.inside(`(sql.value = '', true)`); await s.press('sql'); await s.type(sql); await s.key('Enter', 13, { metaKey: true, modifiers: 4 }); };
  try {
    const db = new DatabaseSync(file); db.exec(`CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT, total REAL, note TEXT, photo BLOB); CREATE TABLE "odd ""name" (x); CREATE VIEW big AS SELECT * FROM orders WHERE total > 100;`);
    const add = db.prepare('INSERT INTO orders (customer, total, note, photo) VALUES (?, ?, ?, ?)'); db.exec('BEGIN'); for (let i = 1; i <= 120; i++) add.run(`Customer ${i}`, i * 1.5, i === 1 ? '<img src=x onerror="document.title=1">' : i === 2 ? 'long '.repeat(2000) : null, i === 3 ? new Uint8Array(2048) : null); db.exec('COMMIT'); db.close();
    const before = print();

    // Each right by itself, and the one step to take in each state.
    assert.deepEqual(s.asks, ['files:db', 'server']); await s.place(); await s.shows(/program is off/); await s.grant('server'); await s.focus(); await s.shows(/may not see your file/); await s.grant('files:db'); await s.focus(); await s.shows(/No file yet/); await s.pic('database-empty');
    await choose(file); await s.button('Look again'); await s.shows(/Rows 1 to 50 of/); assert.match(await s.text(), /shop\.db, \d+ KB/);
    await s.button('orders'); await s.shows(/Rows 1 to 50 of 120/); const c = await cells(); assert.equal(c[3], '<img src=x onerror="document.title=1">', 'a value is text'); assert.equal(await s.inside(`document.querySelectorAll('td img').length`), 0); assert.ok(c[8].endsWith('…') && c[8].length <= 501); assert.equal(c[9], 'NULL'); assert.equal(c[14], '2,048 bytes'); await s.pic('database-table');
    await s.button('Next'); await s.shows(/Rows 51 to 100 of 120/); await s.button('Next'); await s.shows(/Rows 101 to 120 of 120/); assert.equal(await s.inside('next.disabled'), true); await s.button('Previous'); await s.shows(/Rows 51 to 100/);
    await s.button('odd "name'); await s.shows(/No rows/); await s.button('big (view)'); await s.shows(/Rows 1 to 50 of 54/);

    // The owner's own SELECT, and all that is no reading.
    await ask('SELECT customer, total FROM orders WHERE total > 170 ORDER BY total DESC'); await s.shows(/Rows 1 to 7/); assert.deepEqual((await cells()).slice(0, 2), ['Customer 120', '180']); await s.pic('database-select');
    for (const sql of ['DELETE FROM orders', 'UPDATE orders SET total = 0', 'DROP TABLE orders', `ATTACH '${join(s.home, 'other.db')}' AS o`, 'PRAGMA query_only = 0', 'BEGIN', 'CREATE TABLE t (a)', 'INSERT INTO orders (total) VALUES (1)']) { await ask(sql); await s.shows(/Only SELECT works here/); await s.button('orders'); await s.shows(/Rows 1 to 50 of 120/); }
    await ask('VACUUM'); await s.until(() => s.inside(`!wrong.hidden`), 'VACUUM is refused'); await ask('SELECT nope FROM orders'); await s.shows(/no such column: nope/);
    await ask('WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT i FROM n'); await s.shows(/Rows 1 to 50/);
    assert.deepEqual(print(), before, 'the file is as it was, and nothing lies beside it'); assert.ok(!existsSync(join(s.home, 'other.db')));

    // One without end is stopped by the desk, and the app goes on.
    await ask('WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT count(*) FROM n'); await s.until(() => s.inside(`/over 30 seconds/.test(wrong.textContent)`), 'it is stopped'); await s.button('orders'); await s.shows(/Rows 1 to 50 of 120/);

    // It was changed by its own program; then in WAL mode, with a row that is only beside it.
    const own = new DatabaseSync(file); own.exec(`DELETE FROM orders WHERE id > 110`); await s.button('Read again'); await s.shows(/Rows 1 to 50 of 110/);
    own.exec('PRAGMA journal_mode = WAL'); own.exec(`INSERT INTO orders (customer) VALUES ('beside')`); await s.button('Read again'); await s.shows(/newer rows beside this file/); await s.shows(/of 110/); own.close();

    // The keyboard goes everywhere, and it shows.
    await s.button('orders'); for (const what of [/id="sql"/, /id="run"/, /id="grid"/]) { await s.key('Tab', 9); assert.match(await s.ring(), what); }

    // The right is taken back: what was read is gone from the window too. No database: it says so.
    await s.grant('files:db', false); await s.button('orders'); await s.shows(/may not see your file/); assert.deepEqual(await cells(), []); await s.grant('files:db');
    writeFileSync(join(s.home, 'words.txt'), 'only words'); await choose(join(s.home, 'words.txt')); await s.button('Look again'); await s.shows(/not a SQLite file/);

    await s.phone(true); await s.shows(/not a SQLite file/); await choose(file); await s.button('Look again'); await s.shows(/Rows 1 to/); await s.button('orders'); await s.shows(/of 11\d/); const wide = await s.fits(); assert.ok(wide > 340 && wide <= 390, `${wide}`); assert.ok(await s.inside(`document.getElementById('next').getBoundingClientRect().bottom <= innerHeight`), 'the way to the next rows is in sight'); await s.phonePic('database-phone'); await ask('SELECT customer FROM orders LIMIT 3'); await s.shows(/Rows 1 to 3/); await s.phonePic('database-phone-select');
    const none = join(s.home, 'none.db'); new DatabaseSync(none).exec('PRAGMA user_version = 1'); await choose(none); await s.button('Read again'); await s.shows(/No tables in this file/);
    console.log('ok');
  } finally { s.end(); }
};
