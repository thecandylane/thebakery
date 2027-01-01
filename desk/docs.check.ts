// node --test desk/docs.check.ts: the documents of the desk on the disk and by /live/docs. Made-up text only.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { docsIn } from './docs.ts';

const DIR = mkdtempSync(join(tmpdir(), 'docs-')), MIN = 6e4, DAY = 864e5, PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const kids: { kill(): boolean }[] = []; after(() => { for (const k of kids) k.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
const t = (s: string) => [{ insert: `${s}\n` }];

test('a save is written, one from an old rev is not, and one sent twice is done once', async () => {
  const data = join(DIR, 'a'), s = docsIn(data), d = await s.make({ title: ' A\u0000 trip ', delta: t('one') }); assert.equal(d.title, 'A trip');
  const r = await s.save({ id: d.id, rev: 1, key: 'k.1', delta: t('one two') }); assert.equal(r.doc.rev, 2);
  const again = await s.save({ id: d.id, rev: 1, key: 'k.1', delta: t('one two') }); assert.ok(again.done && !again.stale); assert.equal(again.doc.rev, 2);
  const real = `${crypto.randomUUID()}.${Date.now()}`, e = await s.make({ delta: t('a') }), twice = { id: e.id, rev: 1, key: real, delta: t('a b') }; await s.save(twice); assert.ok((await s.save(twice)).done, 'a key as a page makes it: sent again, done once'); await assert.rejects(s.save({ ...twice, key: 'k' }), /not a key/);
  const old = await s.save({ id: d.id, rev: 1, key: 'k.2', delta: t('other') }); assert.ok(old.stale); assert.deepEqual(old.doc.delta, t('one two'));
  const both = await Promise.all(['x', 'y', 'z'].map((k) => s.save({ id: d.id, rev: 2, key: `${k}.1`, delta: t(k) }))); assert.equal(both.filter((x) => x.stale).length, 2, 'three at once: one is written, two are told');
  await assert.rejects(s.save({ id: d.id, rev: 3, delta: 'x' }), /no document/); await assert.rejects(s.save({ id: '../a', rev: 1, delta: t('x') }), /no such document/);
  const next = docsIn(data), kept = await next.one(d.id); assert.deepEqual(kept.delta, t('x')); assert.equal(kept.rev, 3, 'another run reads the same');
  for (const [p, m] of [['docs', 0o700], [`docs/${d.id}`, 0o700], [`docs/${d.id}/doc.json`, 0o600]] as const) assert.equal(statSync(join(data, p)).mode & 0o777, m, p);
  assert.deepEqual(readdirSync(join(data, 'docs', d.id)).filter((f) => f !== 'v'), ['doc.json'], 'no half files');
});

test('versions: after a pause, every ten minutes, before much goes and before another hand; old days keep one', async () => {
  let clock = Date.parse('2026-01-05T09:00:00'); const s = docsIn(join(DIR, 'b'), () => clock), long = 'word '.repeat(100);
  let d = await s.make({ delta: t(long) }); const go = async (min: number, txt: string, by = '') => { clock += min * MIN; d = (await s.save({ id: d.id, rev: d.rev, delta: t(txt) }, by)).doc; return (await vs()).length; };
  const vs = async () => readdirSync(join(DIR, 'b/docs', d.id)).includes('v') ? readdirSync(join(DIR, 'b/docs', d.id, 'v')) : [];
  assert.equal(await go(1, `${long}a`), 0); assert.equal(await go(1, `${long}ab`), 0);
  assert.equal(await go(1, 'gone'), 1, 'much went'); assert.equal(await go(1, 'gone.'), 1); assert.equal(await go(30, 'after a pause'), 2);
  assert.equal(await go(1, 'an agent', 'Baker'), 3); assert.equal(d.touched, true); assert.equal(await go(1, 'me again'), 4);
  const at = Number((await vs()).sort()[0]!.slice(0, -5)); assert.equal((await s.version(d.id, at)).delta[0]!.insert, `${long}ab\n`);
  for (let i = 0; i < 30; i++) await go(1, `line ${i}`); assert.ok((await vs()).length <= 7, 'typing on does not make one a minute');
  await go(3 * 1440, 'days on'); assert.equal((await vs()).length, 1, 'one for that day'); await assert.rejects(s.version(d.id, 5), /no such version/);
});

test('the bin keeps 30 days, a picture stays as long as anything shows it', async () => {
  let clock = Date.now(); const data = join(DIR, 'c'), s = docsIn(data, () => clock), pic = await s.keepPicture(PNG), lone = await s.keepPicture(Buffer.concat([PNG, Buffer.from('x')]));
  for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg"/>', '<html>', 'GIF']) await assert.rejects(s.keepPicture(Buffer.from(bad)), /Only PNG/);
  assert.equal((await s.picture(pic))!.type, 'image/png'); assert.equal(await s.picture('../../a'), null);
  const a = await s.make({ title: 'Has it', delta: [{ insert: { image: pic } }, { insert: '\n' }] }), b = await s.make({ title: 'Goes', delta: t('x') });
  await s.change(b.id, (d) => ({ ...d, deleted: clock })); assert.deepEqual(s.list().map((x) => x.title), ['Has it']); assert.deepEqual(s.list('', true).map((x) => x.title), ['Goes']);
  await s.save({ id: a.id, rev: 1, keep: true, delta: t('without') });
  for (const p of [pic, lone]) utimesSync(join(data, 'docs/pics', p), 1, 1);
  clock += 29 * DAY; await s.sweep(); assert.ok(existsSync(join(data, 'docs', b.id))); assert.deepEqual(readdirSync(join(data, 'docs/pics')), [pic], 'an older version still shows it');
  clock += 2 * DAY; await s.sweep(); assert.ok(!existsSync(join(data, 'docs', b.id))); assert.deepEqual(s.list('', true), []);
});

test('by the desk: only its own page may write, and what is asked for comes', async () => {
  const port = await new Promise<number>((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address() as AddressInfo; s.close(() => done(p)); }); }), at = `http://127.0.0.1:${port}`;
  const env = { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH!, HOME: DIR, TMPDIR: process.env.TMPDIR ?? tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: join(DIR, 'desk'), PASEO_HOME: join(DIR, 'paseo'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '2', PORT: String(port) };
  kids.push(spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], { cwd: DIR, stdio: 'ignore', env }));
  for (const end = Date.now() + 40000; !await fetch(`${at}/live/docs`).then((r) => r.ok, () => false);) { assert.ok(Date.now() < end, 'the desk did not come'); await new Promise((r) => setTimeout(r, 100)); }
  const post = (b: unknown, h: Record<string, string> = {}, q = '') => fetch(`${at}/live/docs${q}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: at, ...h }, body: Buffer.isBuffer(b) ? new Uint8Array(b) : JSON.stringify(b) }), get = (q: string) => fetch(`${at}/live/docs${q}`);
  for (const h of [{ Origin: 'https://evil.example' }, { 'Content-Type': 'text/plain' }, { 'Content-Type': 'application/octet-stream' }] as Record<string, string>[]) assert.equal((await post({ op: 'new' }, h)).status, 403);
  const { data: d } = await (await post({ op: 'new', title: 'Plan', delta: t('made up words') })).json() as any; assert.equal(d.rev, 1); assert.equal(d.keys, undefined);
  const list = await (await get('?q=MADE words')).json() as any; assert.equal(list.list.length, 1); assert.equal((await get(`?v=${list.v}`)).status, 204); assert.equal((await (await get('?q=nothing')).json() as any).list.length, 0);
  assert.equal((await get(`?id=${d.id}&rev=1`)).status, 204); assert.equal((await get('?id=nope')).status, 404);
  assert.deepEqual(await (await post({ op: 'save', id: d.id, rev: 7, delta: t('x') })).json().then((r: any) => [r.ok, r.data.stale, r.data.doc.rev]), [true, true, 1]);
  assert.equal((await (await post({ op: 'keep', id: d.id })).json() as any).ok, true); const [v] = await (await get(`?id=${d.id}&versions`)).json() as any; assert.equal(v.words, 3); assert.deepEqual((await (await get(`?id=${d.id}&version=${v.at}`)).json() as any).delta, t('made up words'));
  const p = await (await post(PNG, { 'Content-Type': 'application/octet-stream' }, '?pic')).json() as any, shown = await get(`?pic=${p.data.id}`); assert.equal(shown.headers.get('content-type'), 'image/png'); assert.match(shown.headers.get('content-security-policy')!, /sandbox/);
  assert.equal((await post('x'.repeat(9.1e6))).status, 413);
});
