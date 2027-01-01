// node --test desk/data.check.ts: the looks of the Data window, what a chat may do with them, and the way in and out. Made-up data only: a bakery.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { askOf, cleanLook, lookOf } from '../client/data-core.ts';
import type { Look } from '../client/data-core.ts';
import { dataDo } from './data-agent.ts';
import { about, endAll, farShut } from './data-files.ts';
import { dataIn } from './data.ts';
import type { Data } from './data.ts';
import { opensBook } from './docs-open.ts';
import { askDoc, doneDoc, nextDoc } from './engine/server/doctool.ts';

const DIR = mkdtempSync(join(tmpdir(), 'data-')), SPACE = join(DIR, 'space'); mkdirSync(SPACE); after(() => { endAll(); rmSync(DIR, { recursive: true, force: true }); });
const SHOPS = ['Harbour', 'Market', 'Mill'], lines = Array.from({ length: 900 }, (_, i) => `2027-01-${String(1 + (i % 30)).padStart(2, '0')},${SHOPS[i % 3]},${i % 7},${(i % 5) + 0.5}`);
writeFileSync(join(SPACE, 'loaves.csv'), `day,shop,pieces,price\n${lines.join('\n')}\n`); writeFileSync(join(DIR, 'mine.csv'), 'a,b\n1,2\n'); symlinkSync(join(DIR, 'mine.csv'), join(SPACE, 'link.csv')); writeFileSync(join(SPACE, 'odd.csv'), 'name,note\nRye|dark,"two\nlines"\n');
let sheets: string[] = [], outs: { name: string; size: number; data?: Buffer } | null = null, picks: string[] = [];
const book = (n: string): Data => dataIn(join(DIR, n), { pick: async () => picks, out: async () => outs, sheet: async (name, csv) => { sheets.push(name, csv.toString()); return { id: 's1' }; } });
const who = (d: Data, chat = 'c1', project = 'shop') => ({ chat, by: 'Helper', project, file: (p: string) => d.files.add(join(SPACE, p), SPACE) });
const call = (d: Data, b: Record<string, unknown>, w = who(d)) => dataDo(d, d.files, b, w), first = (s: string) => s.split('\n')[0]!;
const SQL = 'select shop, sum(pieces) as pieces from loaves group by shop order by shop', CHART = { kind: 'bar', x: 'shop', y: ['pieces'] };

test('a chat asks files of its space, and only those', async () => {
  const d = book('a'), t = await call(d, { do: 'ask', files: ['loaves.csv'], sql: SQL }); assert.match(t, /Tables: loaves\nColumns: shop \(words\), pieces \(number\)\nRows: 3\n/); assert.match(t, /\| Harbour \| \d+ \|/);
  const peek = await call(d, { do: 'ask', files: ['loaves.csv'] }); assert.match(peek, /Rows: 900, here are the first 20/); const all = await call(d, { do: 'ask', files: ['loaves.csv'], sql: 'select * from loaves' }); assert.match(all, /here are the first 200/); assert.equal(all.split('\n').filter((l) => l.startsWith('| 2027')).length, 200);
  assert.match(await call(d, { do: 'ask', files: ['odd.csv'] }), /\| Rye\\\|dark \| two<br>lines \|/);
  for (const [f, why] of [['../mine.csv', /outside this space/], ['link.csv', /outside this space/], ['none.csv', /No such file/], ['x.txt', /Only CSV/]] as const) await assert.rejects(call(d, { do: 'ask', files: [f] }), why);
  writeFileSync(join(SPACE, 'few.csv'), `shop,price\n${Array.from({ length: 500 }, (_, i) => `${i < 4 ? 'Mill' : 'Market'},${i > 2 ? '' : 3.5}`).join('\n')}\n`);
  const own = book('few'), few = await own.make({ title: 'Few', project: 'shop', delta: [{ look: { files: [await own.files.add(join(SPACE, 'few.csv'), SPACE)], filters: [{ c: 'shop', how: 'is', v: 'Mill' }] } }] }); assert.match(await call(own, { do: 'ask', id: few.id }), /price \(number, 1 empty\)\nRows: 4\n/);   // empty among the rows it is given
  await assert.rejects(call(d, { do: 'ask', files: ['loaves.csv'], sql: 'select\nshap from loaves' }), /shap[\s\S]*line 2/); await assert.rejects(call(d, { do: 'ask', files: ['loaves.csv'], sql: "select * from read_csv('/etc/passwd')" })); await assert.rejects(call(d, { do: 'ask' }), /Give files or id/);
  assert.equal(await call(d, { do: 'list' }), 'No looks in this project', 'a question is not kept');
});

test('make and change: tried first, written while nobody of the owner touched it, else it waits', async () => {
  const d = book('b'); await assert.rejects(call(d, { do: 'make', title: 'Bad', files: ['loaves.csv'], sql: 'select nope from loaves' }), /nope/); await assert.rejects(call(d, { do: 'make', files: ['loaves.csv'], sql: SQL, chart: { kind: 'pie' } }), /chart is/); await assert.rejects(call(d, { do: 'make', files: ['loaves.csv'], sql: SQL, chart: { ...CHART, y: ['none'] } })); assert.equal(d.list().length, 0);
  const made = await call(d, { do: 'make', title: 'Pieces', files: ['loaves.csv'], sql: SQL, chart: CHART }), id = first(made); assert.match(made, /Made: Pieces\nRows: 3\nChart: bar, x shop, y pieces, 3 points$/); let p = await d.one(id), l = lookOf(p.delta); assert.equal(l.see, 'chart'); assert.equal(l.files[0]!.name, 'loaves.csv'); assert.ok(!JSON.stringify(p).includes(SPACE), 'no place in the paper');
  assert.match(await call(d, { do: 'list' }), new RegExp(`^${id} \\| Pieces \\| `)); assert.equal(await call(d, { do: 'list' }, who(d, 'c2', 'yard')), 'No looks in this project'); for (const what of ['ask', 'change', 'open']) await assert.rejects(call(d, { do: what, id, title: 'x' }, who(d, 'c2', 'yard')), /No such look/);
  assert.match(await call(d, { do: 'ask', id }), /Title: Pieces\nFiles: loaves.csv\nSQL: select[\s\S]*\nChart: bar, x shop, y pieces, 3 points\n[\s\S]*Rows: 3/); assert.match(await call(d, { do: 'ask', id, sql: 'select count(*) as n from loaves' }), /\| 900 \|/);
  const two = SQL.replace('sum', 'max'); assert.equal(await call(d, { do: 'change', id, sql: two }), 'Changed\nRows: 3\nChart: bar, x shop, y pieces, 3 points'); assert.equal(await call(d, { do: 'change', id, sql: two }), 'Nothing is different'); p = await d.one(id); l = lookOf(p.delta); assert.equal(l.sql, two); assert.ok(l.chart, 'the chart stays where its columns do'); await assert.rejects(call(d, { do: 'change', id, sql: 'select 1 as one' }));
  const all = await call(d, { do: 'make', files: ['loaves.csv'], sql: 'select shop, i, 1 as one, null::int as none from loaves, range(20) r(i)', chart: { kind: 'points', x: 'i', y: ['one'], by: 'shop' } }); assert.match(all, /Chart: points, x i, y one, by shop \(.*Harbour.*\), [\d,]+ points of 18,000, evenly picked$/); assert.match(await call(d, { do: 'change', id: first(all), chart: { kind: 'line', x: 'i', y: ['none'] } }), /Nothing is drawn: y is empty$/); assert.equal(await call(d, { do: 'change', id: first(all), chart: {} }), 'Changed\nRows: 18,000');
  const look: Look = { ...l, sort: { c: 'shop', down: true } }; assert.ok((await d.save({ id, rev: p.rev, key: 'w.1', delta: [{ look }] })).doc.touched);
  assert.match(await call(d, { do: 'change', id, sql: SQL, note: 'Sums' }), /waits in Data[^\n]*\nRows: 3\nChart: bar/); p = await d.one(id); assert.equal(lookOf(p.delta).sql, two, 'not written'); assert.equal(lookOf(d.proposed(p, p.asks![0]!)).sql, SQL); assert.match(await call(d, { do: 'ask', id }), /which waits for the owner/); await assert.rejects(call(d, { do: 'change', id, title: 'Mine' }), /owner gives this look its title/);
});

test('the call goes from the chat to the desk with its space, and open waits for the owner', async () => {
  const d = book('b2'), id = first(await call(d, { do: 'make', title: 'Pieces', files: ['loaves.csv'] })), p = askDoc({ id: 'c1', title: 'Helper', provider: 'x' } as never, { do: 'ask', files: ['loaves.csv'], sql: SQL, text: 'not of a look', space: '/' }, { data: { space: SPACE, cwd: SPACE } }), w = (await nextDoc(1000))!;
  assert.deepEqual(w.data, { space: SPACE, cwd: SPACE }); assert.deepEqual(w.args, { do: 'ask', files: ['loaves.csv'], sql: SQL }); doneDoc(w.id, await call(d, w.args), false); assert.match(await p, /Harbour/);
  let rows: unknown = null; const b = opensBook({ rows: [], save: (r) => { rows = r; }, near: () => false }); assert.match(await call(d, { do: 'open', id }, { ...who(d), open: (x: string) => b.ask('c1', x, 'data') } as never), /the look opens beside it/); assert.equal((rows as { data?: true }[])[0]!.data, true);
});

test('names of files that are not opened on another machine either', () => { for (const p of ['/home/x/.ssh/a.csv', '/home/x/w/.env', '/home/x/w/auth.json', '/home/x/.claude/b.json', '/w/.kube/c.json']) assert.equal(farShut(p), true, p); assert.equal(farShut('/home/x/w/loaves.csv'), false); });

test('the page: a file comes as bytes, questions, the whole answer, a sheet, and what is not let in', async () => {
  const d = book('c'), srv = createServer((q, s) => void d.serve(q, s, 'http://desk')); srv.listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r)); srv.unref(); after(() => { srv.closeAllConnections(); srv.close(); });
  const at = `http://127.0.0.1:${(srv.address() as { port: number }).port}/live/data`, head = { Origin: 'http://desk' }, post = async (b: unknown, h: Record<string, string> = head) => (await fetch(at, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json() as Promise<any>;
  const send = async (name: string, body: Buffer | string, h: Record<string, string> = head, more = '') => (await fetch(`${at}?file=${encodeURIComponent(name)}${more}`, { method: 'POST', headers: { ...h, 'Content-Type': 'application/octet-stream' }, body: body as BodyInit })).json() as Promise<any>;
  const bytes = readFileSync(join(SPACE, 'loaves.csv')), r = await send('loaves.csv', bytes, head, '&project=shop'); assert.ok(r.ok, JSON.stringify(r)); const id = r.data.id as string; assert.equal(r.data.title, 'loaves'); assert.equal((await send('loaves.csv', bytes, { Origin: 'http://elsewhere' })).ok, false); assert.equal((await send('../../x.exe', 'x')).ok, false); assert.equal((await send('auth.json', '{}')).ok, false);
  let look = lookOf((await d.one(id)).delta); assert.equal((await d.one(id)).project, 'shop'); const more = await send('odd.csv', readFileSync(join(SPACE, 'odd.csv')), head, '&to=1'); look = cleanLook({ ...look, files: [...look.files, more.data] });
  const a = (await post({ op: 'answer', look, win: 'w' })).data; assert.equal(a.data.rows, 900); assert.deepEqual(a.data.tables.map((t: { name: string }) => t.name), ['loaves', 'odd']); assert.deepEqual(a.gone, []); assert.equal((await post({ op: 'rows', look, from: 899, n: 200, win: 'w' })).data.data.length, 1);
  const bad = (await post({ op: 'answer', look: { ...look, sql: 'select 1,\n nope' }, win: 'w' })).data; assert.match(bad.wrong.error, /nope/); assert.equal(bad.wrong.line, 2);
  const strange = (await post({ op: 'answer', look: { ...look, files: [{ id: '00000000-0000-4000-8000-000000000000', name: 'passwd.csv', tag: '' }] }, win: 'w' })).data; assert.match(strange.wrong.error, /Gone: passwd.csv/); assert.equal((await post({ op: 'answer', look }, { Origin: 'http://elsewhere' })).ok, false);
  const csv = await fetch(`${at}?id=${id}&as=csv`); assert.match(csv.headers.get('content-disposition') ?? '', /loaves\.csv/); const text = await csv.text(); assert.equal(text.trim().split(/\r?\n/).length, 901);
  sheets = []; assert.equal((await post({ op: 'sheet', id })).data.id, 's1'); assert.equal(sheets[0], 'loaves.csv'); assert.equal(sheets[1]!.replace(/^\ufeff/, ''), text);
  const big = await send('many.csv', `n\n${Array.from({ length: 45000 }, (_, i) => i).join('\n')}\n`); assert.match((await post({ op: 'sheet', id: big.data.id })).error, /More than 10,000 rows/); const long = (await (await fetch(`${at}?id=${big.data.id}&as=csv`)).text()).trim().split(/\r?\n/); assert.equal(long.length, 45001); assert.equal(long[45000], '44999'); assert.equal(long.filter((l) => l === 'n').length, 1);
  const v = await (await fetch(`${at}?id=${id}&view&from=880&n=100`)).json() as any; assert.equal(v.lines.length, 20); assert.equal(v.rows, 900); assert.equal(v.title, 'loaves');
  outs = { name: 'prices.json', size: 0, data: Buffer.from('[{"a":1}]') }; const o = await post({ op: 'out', chat: 'c', out: 'out-0123456789abcdef', project: 'shop' }); assert.equal(o.data.title, 'prices'); outs = null; assert.match((await post({ op: 'out', chat: 'c', out: 'x' })).error, /gone/); picks = [join(DIR, 'mine.csv')]; assert.equal((await post({ op: 'pick' })).data[0].name, 'mine.csv');
  assert.equal((await post({ op: 'look at me', look })).ok, false);
});

test('a file that went or changed is said, and files that no look names any more go after a day', async () => {
  const d = book('d'), f = join(DIR, 'live.csv'); writeFileSync(f, 'a\n1\n'); const src = await d.files.add(f), made = await d.make({ title: 'Live', project: '', delta: [{ look: { files: [src] } }] }), look = lookOf(made.delta), ask = (look: Look) => about<any>(d.files, look, { do: 'answer', ask: askOf(look) });
  assert.equal((await ask(look)).data.rows, 1); writeFileSync(f, 'a\n1\n2\n'); const c = await ask(look); assert.deepEqual(c.changed, ['live.csv']); assert.equal(c.data.rows, 2); assert.notEqual(c.files[0].tag, src.tag); rmSync(f); const g = await ask(look); assert.deepEqual(g.gone, ['live.csv']); assert.match(g.wrong.error, /Gone/); await assert.rejects(call(d, { do: 'ask', id: made.id }, who(d, 'c1', '')), /Gone/);
  const own = await d.files.keep('x.csv', 4, [Buffer.from('a\n1\n')]), store = join(DIR, 'd', 'data', 'files'); assert.deepEqual(readdirSync(store), [own.id]); assert.equal(statSync(join(store, own.id)).mode & 0o777, 0o600);
  const kept = await d.make({ title: 'X', delta: [{ look: { files: [own] } }] }), real = Date.now; try { Date.now = () => real() + 3 * 864e5; await d.sweep(); assert.deepEqual(readdirSync(store), [own.id], 'a look has it'); await d.save({ id: kept.id, rev: kept.rev, key: 'k.1', delta: [{ look: cleanLook({}) }] }); await d.sweep(); } finally { Date.now = real; }
});
