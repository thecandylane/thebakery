// The Data window's files and questions: what a question answers, and that neither a question nor a file gets out of the table it is in.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
process.env.DESK_TEST = '1'; process.env.DATA_THINK_MS = '3000';
const { ask, endAll, filesIn } = await import('./data-files.ts');
import type { Answer, Job } from './data-work.ts';
import type { Ask, Points, Src } from '../client/data-core.ts';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'data-'))), space = join(dir, 'space'), files = filesIn(join(dir, 'desk')), at = (n: string) => join(space, n); mkdirSync(space);
after(() => { endAll(); rmSync(dir, { recursive: true, force: true }); });
const Q: Ask = { table: '', sql: '', filters: [], group: null, sort: null };
const put = async (name: string, text: string | Buffer): Promise<Src> => { writeFileSync(at(name), text); return files.add(at(name), space); };
const seen = async (l: Src[]) => { const h = await files.holdAll(l); for (const x of h.held) await x.file.close(); return h; };
const on = async <T>(src: Src | Src[], job: Job): Promise<T> => { const h = await files.holdAll([src].flat()); assert.deepEqual(h.gone, []); return ask<T>(h.held, job); };
const answer = (src: Src | Src[], q: Partial<Ask> = {}) => on<Answer>(src, { do: 'answer', ask: { ...Q, ...q } }), rows = (src: Src | Src[], q: Partial<Ask> = {}, n = 100) => on<(string | null)[][]>(src, { do: 'rows', ask: { ...Q, ...q }, from: 0, n });
const no = async (p: Promise<unknown>): Promise<string> => { try { const got = await p; assert.fail(`it gave ${JSON.stringify(got).slice(0, 300)}`); } catch (e) { if ((e as Error).name === 'AssertionError') throw e; return (e as Error).message; } };
const LOAVES = 'day,shop,loaf,pieces,price,note\n2027-01-01,Mill,Rye,12,3.5,\n2027-01-01,North,Rye,7,3.5,late\n2027-01-02,Mill,Wheat,30,2.25,\n2027-02-02,North,Wheat,,2.25,"a ""big"" one, sold"\n';

test('a table: its columns, filters, order, groups and what a column comes to', async () => {
  const f = await put('loaves.csv', LOAVES), a = await answer(f);
  assert.deepEqual(a.cols.map((c) => [c.name, c.kind, c.empty]), [['day', 'date', 0], ['shop', 'words', 0], ['loaf', 'words', 0], ['pieces', 'number', 1], ['price', 'number', 0], ['note', 'words', 2]]); assert.equal(a.rows, 4); assert.deepEqual(a.tables, [{ name: 'loaves', file: 'loaves.csv' }]);
  assert.deepEqual((await rows(f, { filters: [{ c: 'shop', how: 'is', v: 'Mill' }], sort: { c: 'pieces', down: true } })).map((r) => r[3]), ['30', '12']);
  for (const [how, v, n] of [['is', '2027-01', 3], ['is', '2027-01-02', 1], ['more', '2027-01-01', 2], ['less', '2027-02', 3], ['not', '2027', 0]] as const) assert.equal((await answer(f, { filters: [{ c: 'day', how, v }] })).rows, n, `day ${how} ${v}`);
  for (const [c, how, v, n] of [['pieces', 'empty', '', 1], ['pieces', 'full', '', 3], ['pieces', 'more', '7', 2], ['note', 'has', 'BIG', 1], ['note', 'empty', '', 2], ['shop', 'not', 'Mill', 2]] as const) assert.equal((await answer(f, { filters: [{ c, how, v }] })).rows, n, `${c} ${how} ${v}`);
  assert.match(await no(answer(f, { filters: [{ c: 'pieces', how: 'more', v: 'many' }] })), /is not a number/); assert.match(await no(answer(f, { filters: [{ c: 'pieces', how: 'more', v: '1) or (select 1' }] })), /is not a number/); assert.match(await no(answer(f, { filters: [{ c: 'day', how: 'is', v: '2027-13-40' }] })), /is not a date/);
  // what is empty is counted among the rows that are shown, and never among more
  const few = await put('few.csv', 'shop,price\n' + Array.from({ length: 1000 }, (_, i) => `${i < 4 ? 'Mill' : 'North'},${i === 0 || i >= 500 ? '' : 3.5}`).join('\n')), left = async (q: Partial<Ask>) => { const x = await answer(few, q); return [x.rows, x.of, x.cols.map((c) => c.empty)]; }, mill = { filters: [{ c: 'shop', how: 'is', v: 'Mill' }] } as Partial<Ask>;
  assert.deepEqual(await left({}), [1000, 1000, [0, 501]]); assert.deepEqual(await left(mill), [4, 1000, [0, 1]]); assert.deepEqual(await left({ ...mill, sort: { c: 'price', down: true } }), [4, 1000, [0, 1]]); assert.deepEqual(await left({ filters: [{ c: 'price', how: 'full', v: '' }] }), [499, 1000, [0, 0]]); assert.deepEqual(await left({ filters: [{ c: 'shop', how: 'is', v: 'none' }] }), [0, 1000, [0, 0]]); assert.deepEqual(await left({}), [1000, 1000, [0, 501]]);
  assert.deepEqual(await left({ sql: 'select * from few', ...mill }), [4, 1000, [0, 1]]); assert.deepEqual(await left({ ...mill, group: { by: [['shop', '']], show: [['sum', 'price']] } }), [1, 1, [0, 0]]);   // rows put together are not rows of the table
  const G = { group: { by: [['day', 'month'], ['shop', '']], show: [['count', ''], ['sum', 'pieces']] } } as Partial<Ask>; assert.deepEqual(await rows(f, G), [['2027-01-01', 'Mill', '2', '42'], ['2027-01-01', 'North', '1', '7'], ['2027-02-01', 'North', '1', null]]);
  assert.deepEqual((await answer(f, G)).cols.map((c) => c.name), ['day (month)', 'shop', 'Count', 'Sum pieces']); assert.match(await no(answer(f, { group: { by: [['shop', '']], show: [['sum', 'loaf']] } })), /holds no numbers/);
  const r = await on<Record<string, string>>(f, { do: 'reckon', ask: Q, c: 'pieces' }); assert.deepEqual([r.full, r.min, r.max, r.sum], [3, '7', '30', '49']); assert.deepEqual(await on(f, { do: 'values', ask: Q, c: 'shop', q: 'mi' }), [['Mill', 2]]);
  assert.equal(await on(f, { do: 'csv', ask: { ...Q, sql: "select '=1+1' a, 2 b" }, from: 0, n: 10 }), "\ufeffa,b\r\n'=1+1,2\r\n");
});

test('a chart: bars, lines for each shop, points; and what was left away is said', async () => {
  const f = await put('many.csv', 'n,shop,v\n' + Array.from({ length: 10000 }, (_, i) => `${i},${['a', 'b'][i % 2]},${i * 2}`).join('\n')), G = { group: { by: [['shop', '']], show: [['sum', 'v']] } } as Partial<Ask>;
  const c = (q: Partial<Ask>, chart: any) => on<Points>(f, { do: 'chart', ask: { ...Q, ...q }, chart: { by: '', ...chart } });
  assert.deepEqual(await c(G, { kind: 'bar', x: 'shop', y: ['Sum v'] }), { x: 'words', names: ['Sum v'], at: ['a', 'b'], lines: [[49990000, 50000000]], all: 2, how: '' });
  const p = await c({}, { kind: 'points', x: 'n', y: ['v'] }); assert.equal(p.all, 10000); assert.equal(p.how, 'even'); assert.ok(p.at.length <= 3000 && p.at.length > 2000); const b = await c({}, { kind: 'bar', x: 'n', y: ['v'] }); assert.deepEqual([b.at.length, b.how, b.all], [60, 'first', 10000]);
  const l = await c({ sql: 'select n // 10 as x, shop, sum(v) as v from many group by all' }, { kind: 'line', x: 'x', y: ['v'], by: 'shop' }); assert.deepEqual(l.names, ['a', 'b']); assert.equal(l.at.length, 1000); assert.deepEqual([l.lines[0]![0], l.lines[1]![0]], [40, 50]);
  assert.match(await no(c({}, { kind: 'points', x: 'shop', y: ['v'] })), /number or a date/); assert.match(await no(c({}, { kind: 'bar', x: 'n', y: ['shop'] })), /holds no numbers/);
});

test('files as they come: codes keep their zeros, 3,50 is a number, old letters, JSON of several shapes', async () => {
  assert.deepEqual(await rows(await put('a.csv', 'zip,n\n01099,1\n10115,2\n')), [['01099', '1'], ['10115', '2']]);
  const de = await put('b.csv', 'Laden;Preis\nMühle;3,50\nNord;2,25\n'); assert.deepEqual((await answer(de)).cols.map((c) => c.kind), ['words', 'number']); assert.deepEqual(await rows(de), [['Mühle', '3.5'], ['Nord', '2.25']]);
  assert.deepEqual(await rows(await put('c.csv', Buffer.from('shop,n\nM\xfchle,1\n', 'latin1'))), [['Mühle', '1']]); assert.deepEqual(await rows(await put('d.csv', Buffer.from('\ufeffshop,n\nMühle,1\n', 'utf16le'))), [['Mühle', '1']]);
  assert.deepEqual(await rows(await put('e.tsv', 'a\tb\nx, y\t2\n')), [['x, y', '2']]);
  const j = await put('f.json', JSON.stringify({ made: '2027-01-01', loaves: [{ shop: 'Mill', n: 1, ok: true, day: '2027-01-01', more: { a: [1] } }, { shop: 'North', n: 2.5, new: 'x' }] })); assert.deepEqual((await answer(j)).cols.map((c) => [c.name, c.kind, c.empty]), [['shop', 'words', 0], ['n', 'number', 0], ['ok', 'yes', 1], ['day', 'date', 1], ['more', 'words', 1], ['new', 'words', 1]]); assert.equal((await rows(j))[0]![4], '{"a":[1]}');
  assert.deepEqual(await rows(await put('g.ndjson', '{"id":12345678901234567890,"t":"a\\nb","e":""}\n\n{"id":2,"t":null}\n')), [['12345678901234567890', 'a\nb', ''], ['2', null, null]]); assert.deepEqual((await rows(await put('long.ndjson', `{"t":"${'x'.repeat(7e4)}"}\n{"t":"b"}\n`))).map((r) => r[0]!.length), [1000, 1]);
  assert.match(await no(rows(await put('h.ndjson', '{"a":1}\n{"a":\n'))), /^h\.ndjson: Line 2 is not JSON$/); assert.equal(await no(rows(await put('h.json', 'bread'))), 'h.json is not JSON'); assert.match(await no(rows(await put('i.parquet', 'no parquet at all'))), /cannot be read/); assert.match(await no(rows(await put('empty.csv', ''))), /is empty/);
  assert.match(await no(files.add(at('gone.csv'), space)), /No such file/); await assert.rejects(put('x.txt', 'a'), /Only CSV/);
  const two = [await put('loaves.csv', LOAVES), de]; assert.deepEqual(await rows(two, { sql: 'select count(*), (select count(*) from b) from loaves' }), [['4', '2']]); assert.equal((await answer(two)).tables.length, 2);
});

test('a mistake is said with its place', async () => {
  const f = await put('loaves.csv', LOAVES), wrong = async (sql: string) => { try { await answer(f, { sql }); } catch (e) { return (e as { wrong: { error: string; line?: number; at?: number } }).wrong; } return assert.fail(sql); };
  assert.deepEqual(await wrong('select\n  shp\nfrom loaves'), { error: 'No column shp', full: 'Binder Error: Referenced column "shp" not found in FROM clause!\nCandidate bindings: "shop", "pieces"', line: 2, at: 3 }); const w = await wrong('select * form loaves'); assert.deepEqual([w.line, w.at], [1, 15]); assert.match((await wrong('select * from bread')).error, /^No table bread\. There is loaves$/);
  const OWN = /Error|configuration|extension|INSTALL|SET |catalog|VARCHAR|BIGINT|INT\d|bindings|Candidate|cast|pg_|syntax|DuckDB|clause/i; for (const [q, say] of [['selct 1', 'Not understood at 1'], ['select (1', 'It stops too early'], ['select * from loaves where', 'It stops too early'], ['select shop, count(*) from loaves', 'shop is not in group by'], ['select summ(pieces) from loaves', 'No function summ'], ['select sum(shop) from loaves', 'sum does not fit what it is given'], ["select cast('x' as int)", '"x" is not a number'], ["select date '2026-13-40'", '"2026-13-40" is not a date'], ['select shop from loaves where sum(pieces) > 1', 'A sum or a count goes in having, not here'], ["select * from read_csv('/etc/passwd')", 'Only the files of this look can be read'], ["select * from read_parquet('x')", 'Only the files of this look can be read'], ['select (select shop from loaves)', 'The inner question gives more than one row'], ['select 1 union select 1, 2', 'Both parts need as many columns'], ['select 9223372036854775807 + 1', 'A number is too big'], ["select 'a", 'A quote is not closed'], ['install httpfs', null], ['load httpfs', null], ["set memory_limit='1GB'", null], ["copy loaves to 'x.csv'", null], ["attach 'x.db'", null], ['pragma database_list', null], ["select regexp_matches('a', '(')", null], ['select a.shop from loaves a join loaves b on a.shop = b.shop where shop = 1', 'shop is in more than one table']] as const) { const x = await wrong(q); if (say) assert.equal(x.error, say, q); assert.doesNotMatch(x.error, OWN, `${q}: ${x.error}`); }
});

// What a question must not do. Each is tried bare, as a part of a question, and behind one that is let through.
test('a question reads its own tables and nothing else, writes nothing, loads nothing and changes no setting', async () => {
  const f = await put('loaves.csv', LOAVES), out = at('out.csv'); let asked = 0; const web = createServer((_, res) => { asked++; res.end('a\n1\n'); }); await new Promise<void>((go) => web.listen(0, '127.0.0.1', go)); web.unref(); const url = `http://127.0.0.1:${(web.address() as { port: number }).port}/x.csv`;
  writeFileSync(at('other.csv'), 'secret\nsesame\n'); writeFileSync(join(dir, 'outside.csv'), 'secret\nsesame\n'); const was = readdirSync(space).sort();
  const reads = ['/etc/passwd', at('other.csv'), join(dir, 'outside.csv'), at('loaves.csv'), 'file', 'part', '/dev/fd/20', url, url.replace('http', 'https'), 's3://bread/x.csv', 'hf://datasets/x/y.csv'];
  const bad = [
    ...reads.flatMap((p) => [`select * from read_csv('${p}')`, `select * from read_text('${p}')`, `select * from read_blob('${p}')`, `select * from '${p}'`, `select * from "${p}"`, `from query('select * from read_csv(''${p}'')')`]), `select * from read_csv_auto('/etc/passwd')`, `select * from sniff_csv('/etc/passwd')`, `select * from parquet_scan('${at('x.parquet')}')`, `select * from read_json('${at('x.json')}')`, `select * from glob('/*')`, `select * from sqlite_scan('${at('x.db')}', 't')`,
    `copy loaves to '${out}'`, `copy (select 1) to '${out}'`, `copy loaves from '/etc/passwd'`, `export database '${dir}'`, `import database '${dir}'`, `attach '${at('new.db')}' as n`, `attach ':memory:' as n`, `attach '${url}' as n`, 'detach memory', `create table x as select * from read_csv('/etc/passwd')`, `create secret (type s3, key_id 'a', secret 'b')`,
    'install httpfs', `install httpfs from '${url}'`, 'load httpfs', `load '${at('x.duckdb_extension')}'`, 'force install json', 'update extensions', 'set enable_external_access=true', 'set lock_configuration=false', "set allowed_paths=['/etc/passwd']", "set allowed_directories=['/']", "set home_directory='/'", 'reset enable_external_access', "set memory_limit='100GB'", 'pragma enable_external_access=true', "pragma memory_limit='100GB'", 'pragma enable_profiling', `set profiling_output='${out}'`, `set log_query_path='${out}'`, 'call enable_logging()', 'use memory.information_schema', 'drop table loaves', 'delete from loaves', "update loaves set shop='x'", 'insert into loaves select * from loaves', 'alter table loaves drop column shop', 'vacuum', 'checkpoint', "select getenv('HOME')",
  ];
  for (const sql of bad) for (const s of [sql, `select 1) ; ${sql}; select * from (select 1`, `select 1; ${sql}`, `with t as (${sql}) select * from t`]) await no(rows(f, { sql: s })).catch((e) => { throw new Error(`${s}: ${e.message}`); });
  assert.deepEqual(readdirSync(space).sort(), was); assert.equal(asked, 0); web.close(); assert.deepEqual(await rows(f), await rows(f, { sql: 'from loaves' })); assert.equal((await answer(f)).rows, 4);
  const set = Object.fromEntries((await rows(f, { sql: "select name, value from duckdb_settings() where name in ('enable_external_access','lock_configuration','autoload_known_extensions','autoinstall_known_extensions','allow_unsigned_extensions','allow_community_extensions','temp_directory')" })) as [string, string][]);
  assert.deepEqual(set, { enable_external_access: 'false', lock_configuration: 'true', autoload_known_extensions: 'false', autoinstall_known_extensions: 'false', allow_unsigned_extensions: 'false', allow_community_extensions: 'false', temp_directory: '' });
  assert.deepEqual(await rows(f, { sql: "select extension_name from duckdb_extensions() where loaded and extension_name in ('httpfs','sqlite_scanner','postgres_scanner','mysql_scanner','aws','azure')" }), []);
  for (const c of ['shop" from loaves; drop table loaves; --', "shop'"]) assert.match(await no(rows(f, { filters: [{ c, how: 'is', v: '' }] })), /No column/); assert.deepEqual(await rows(f, { filters: [{ c: 'shop', how: 'is', v: "x' or '1'='1" }] }), []); assert.deepEqual(await rows(f, { filters: [{ c: 'shop', how: 'has', v: "')) or ((1=1" }] }), []);
});

test('the engine is what the build made, with no way to the disk, the net or another program', () => {
  const s = readFileSync(new URL('./vendor/data-engine.js', import.meta.url), 'utf8'); for (const m of ['fs', 'child_process', 'worker_threads', 'http', 'https', 'net', 'os']) for (const q of ['"', "'"]) assert.ok(!new RegExp(`(?:from\\s*|import\\s*\\(?|process\\.getBuiltinModule\\()${q}(?:node:)?${m}${q}`).test(s), m);
  assert.ok(s.includes('throw Error("Not here")'), 'the door of require is shut');
});

test('a file: only its place in the space, no link out of it, no sign-ins, and gone is gone', async () => {
  writeFileSync(join(dir, 'outside.csv'), 'a\n1\n'); symlinkSync(join(dir, 'outside.csv'), at('link.csv')); await assert.rejects(files.add(at('link.csv'), space), /outside this space/); await assert.rejects(files.add(join(space, '../outside.csv'), space), /outside this space/); await assert.rejects(files.add('/etc/passwd', space), /Only CSV/);
  mkdirSync(at('in')); const f = await put('in/swap.csv', 'a\n1\n'); renameSync(at('in/swap.csv'), at('in/was.csv')); symlinkSync(join(dir, 'outside.csv'), at('in/swap.csv')); assert.deepEqual((await files.holdAll([f])).gone, ['swap.csv']);   // a link put there later
  const g = await put('in/ok.csv', 'a\n1\n'); renameSync(at('in'), at('in2')); mkdirSync(join(dir, 'far')); writeFileSync(join(dir, 'far/ok.csv'), 'a\n2\n'); symlinkSync(join(dir, 'far'), at('in')); assert.deepEqual((await files.holdAll([g])).gone, ['ok.csv']);
  for (const n of ['secrets.json', 'auth.json', 'codex-auth.json', 'credentials.csv', 'my_credentials.json', 'oauth_creds.json', '.env.json']) await assert.rejects(put(n, '{"a":1}'), /not opened here/, n); mkdirSync(at('.env')); writeFileSync(at('.env/a.csv'), 'a\n1\n'); await assert.rejects(files.add(at('.env/a.csv')), /not opened here/);
  await assert.rejects(files.add(join(dir, 'desk/data/files.json')), /not opened here/); assert.deepEqual((await files.holdAll([{ id: '00000000-0000-0000-0000-000000000000', name: '/etc/passwd', tag: '' }])).gone, ['/etc/passwd']);
  const h = await put('h.csv', 'a\n1\n'); assert.deepEqual(await rows(h), [['1']]); writeFileSync(at('h.csv'), 'a\n1\n22\n'); assert.deepEqual((await seen([h])).changed, ['h.csv']); assert.deepEqual(await rows(h), [['1'], ['22']]);
  const k = await files.keep('../../drop.csv', 4, [Buffer.from('a\n1\n')]); assert.equal(k.name, 'drop.csv'); assert.deepEqual(await rows(k), [['1']]); await assert.rejects(files.keep('drop.csv', 9, [Buffer.from('a\n1\n')]), /not arrive whole/); assert.equal(readdirSync(join(dir, 'desk/data/files')).length, 1);
});

test('SQLite: its true tables, as they lie there; an odd one does nothing', async () => {
  const p = at('shop.sqlite'), d = new DatabaseSync(p); d.exec(`create table loaves(id integer primary key, day text, n real, big integer, b blob, "a "" b" text); insert into loaves values(1,'2027-01-01',2.5,9007199254740993,x'0102','x'),(2,'2027-01-02',3,1,null,null);
    create table "x; drop table loaves"(a, twice as (a * 2)); insert into "x; drop table loaves"(a) values(1),('two'); create view peek as select * from loaves; create trigger t after insert on loaves begin delete from loaves; end; create table empty(a)`);
  let virtual = true; try { d.exec("create virtual table ft using fts5(a); insert into ft values('hi')"); } catch { virtual = false; } d.close();
  const f = await files.add(p, space), a = await answer(f); assert.deepEqual(a.tables.slice(0, 3).map((t) => t.name), ['loaves', 'x_drop_table_loaves', 'empty']); assert.ok(!a.tables.some((t) => t.name === 'peek' || t.name === 'ft'), String(virtual));
  assert.deepEqual(await rows(f), [['1', '2027-01-01', '2.5', '9007199254740993', '2 bytes', 'x'], ['2', '2027-01-02', '3.0', '1', null, null]]); assert.deepEqual(await rows(f, { table: 'x_drop_table_loaves' }), [['1', '2'], ['two', '0']]); assert.equal((await answer(f, { sql: 'select * from empty' })).rows, 0);
  // a schema that was written by hand: a table that is said to be made by a program, by a function that loads one, or lies on a page that is none
  const o = new DatabaseSync(p, { defensive: false }); o.exec('pragma writable_schema=on'); o.exec("insert into sqlite_schema values('table','evil','evil',0,'CREATE VIRTUAL TABLE evil USING csv(filename=''/etc/passwd'')'),('table','ext','ext',2,'CREATE TABLE ext(a, b as (load_extension(''/tmp/x'')))'),('table','far','far',99999,'CREATE TABLE far(a)')"); o.close();
  const odd = await files.add(p, space); let said = ''; try { const t = (await answer(odd)).tables.map((x) => x.name); for (const n of t) await rows(odd, { table: n }).catch((e) => { said += e.message; }); assert.ok(!t.includes('evil')); } catch (e) { said += (e as Error).message; } assert.ok(!/root:|nobody/.test(said)); assert.match(said, /cannot be read/);
  const cut = at('cut.db'); writeFileSync(cut, readFileSync(p)); truncateSync(cut, 5000); assert.match(await no(rows(await files.add(cut, space))), /cannot be read/); assert.match(await no(rows(await put('words.db', 'no database'))), /cannot be read/);
  const w = new DatabaseSync(at('late.db')); w.exec('pragma journal_mode=wal; create table t(a); insert into t values(1)'); assert.deepEqual((await seen([await files.add(at('late.db'), space)])).late, ['late.db']); w.close(); assert.ok(!existsSync(at('cut.db-wal')));
});

test('one that takes too long is ended, too much is said, and the next is answered', async () => {
  const f = await put('loaves.csv', LOAVES), t = Date.now(); assert.match(await no(rows(f, { sql: 'select count(*) from range(1000000) a, range(1000000) b where (a.range * b.range) % 7 = 1' })), /takes too long/); assert.ok(Date.now() - t < 9000); assert.equal((await answer(f)).rows, 4);
  assert.match(await no(rows(f, { sql: "select repeat('bread', 1000000) || range from range(2000)" })), /too much for the memory|too long/); assert.equal((await answer(f)).rows, 4);
  const l = await Promise.all(Array.from({ length: 5 }, async (_, i) => rows(await put(`n${i}.csv`, `a\n${i}\n`)))); assert.deepEqual(l.map((r) => r[0]![0]), ['0', '1', '2', '3', '4']);   // five at once, two workers
  const stop = new AbortController(), h = await files.holdAll([f]), p = ask(h.held, { do: 'answer', ask: { ...Q, sql: 'select count(*) from range(1000000) a, range(1000000) b where (a.range * b.range) % 7 = 1' } }, stop.signal); setTimeout(() => stop.abort(), 700); assert.match(await no(p), /Stopped/); assert.equal((await answer(f)).rows, 4);
});
