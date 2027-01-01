// The notes of the Notepad, over the real store and its own little server.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { text } from '../client/docs-core.ts';
import { docsIn } from './docs.ts';
import { notesIn } from './notes.ts';

const ends: (() => unknown)[] = []; after(async () => { for (const f of ends) await f(); });
const folder = async (old?: string) => { const dir = await mkdtemp(join(tmpdir(), 'notes-')); ends.push(() => rm(dir, { recursive: true, force: true })); if (old !== undefined) await writeFile(join(dir, 'notes.md'), old); return dir; };
const desk = async (dir: string, now?: () => number) => {
  const notes = notesIn(dir, now), s = createServer((req, res) => void notes.serve(req, res, at)); await new Promise<void>((f) => { s.listen(0, '127.0.0.1', f); }); ends.push(() => s.close()); const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const get = async (q = ''): Promise<any> => { const r = await fetch(`${at}/live/notes${q}`); return r.status === 204 ? null : /json/.test(r.headers.get('content-type')!) ? r.json() : r.text(); };
  const post = async (b: object, origin = at): Promise<any> => (await fetch(`${at}/live/notes`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(b) })).json();
  return { notes, get, post };
};
const ops = (s: string) => [{ insert: `${s}\n` }];

test('the old notepad becomes the first note, once, to the letter, and its file stays', async () => {
  const old = 'Shopping\n\n- milk\n  two spaces, <b>no tag</b> & a tab\there\n\n\nlast line without an end', dir = await folder(old), a = await desk(dir), l = (await get(a)).list; async function get(d: typeof a) { return d.get(); }
  assert.equal(l.length, 1); assert.equal(l[0].title, 'Shopping'); assert.equal(text((await a.get(`?id=${l[0].id}`)).delta), old); assert.equal(await readFile(join(dir, 'notes.md'), 'utf8'), old);
  await a.post({ op: 'drop', id: l[0].id }); const b = await desk(dir); assert.equal((await b.get()).list.length, 0, 'thrown away is thrown away'); assert.equal((await b.get('?bin')).list.length, 1);
  await writeFile(join(dir, 'notes.md'), `${old}\nfrom an older Bakery`); const now = (await b.get()).list; assert.deepEqual(now.map((x: any) => x.title), ['from an older Bakery']);
  await writeFile(join(dir, 'notes.md'), 'all new'); assert.deepEqual((await b.get()).list.map((x: any) => x.title).sort(), ['all new', 'from an older Bakery']);
});
test('no old notepad, or an empty one: no note', async () => { for (const x of [undefined, '', ' \n']) assert.deepEqual((await (await desk(await folder(x))).get()).list, []); });
test('what the old page left in a browser comes in once, and not when it is here already', async () => {
  const a = await desk(await folder('one\ntwo')); await a.post({ op: 'old', text: 'one\ntwo' }); assert.equal((await a.get()).list.length, 1);
  for (let n = 0; n < 2; n++) await a.post({ op: 'old', text: 'never reached the desk' }); assert.equal((await a.get()).list.length, 2);
  assert.equal((await a.post({ text: 'an old page that is still open' })).ok, false); assert.equal((await a.get()).list.length, 2);
});
test('a note begun while the desk was away: its first save makes it, sent twice it is there once', async () => {
  const a = await desk(await folder()), id = randomUUID(), key = `${randomUUID()}.1`, b = { op: 'save', id, rev: 0, key, delta: ops('Call the bank\ntomorrow') };
  const r = await a.post(b); assert.deepEqual([r.ok, r.data.rev], [true, 1]); const again = await a.post(b); assert.equal(again.data.done, true); assert.equal(again.data.doc.rev, 1);
  const [n] = (await a.get()).list; assert.deepEqual([n.id, n.title, n.more, n.color, n.pin], [id, 'Call the bank', 'tomorrow', 'yellow', false]);
  const other = await a.post({ ...b, key: `${randomUUID()}.1`, delta: ops('mine') }); assert.equal(other.data.stale, true, 'another page with the same name writes over nothing');
  assert.equal((await a.post({ ...b, id: '../../x' })).ok, false); assert.equal((await a.post({ ...b, id: randomUUID(), rev: 3 })).ok, false);
});
test('the title is the first line, whatever one calls it; pinned ones stand on top, then the newest', async () => {
  let t = 1e12; const a = await desk(await folder(), () => t += 1000), ids: string[] = []; for (const s of ['a', 'b', 'c']) ids.push((await a.post({ op: 'new', delta: ops(s) })).data.id);
  await a.post({ op: 'set', id: ids[0], title: 'no', look: { color: 'blue', pin: true } }); assert.deepEqual((await a.get()).list.map((x: any) => x.title), ['a', 'c', 'b']); assert.equal((await a.get()).list[0].color, 'blue');
  const d = await a.get(`?id=${ids[1]}`); await a.post({ op: 'save', id: ids[1], rev: d.rev, delta: ops('\n  \n B  2 ') }); assert.deepEqual((await a.get()).list.map((x: any) => x.title), ['a', 'B 2', 'c']);
  assert.deepEqual((await a.get('?q=b')).list.map((x: any) => x.title), ['B 2']); await a.post({ op: 'set', id: ids[0], look: { color: 'javascript:1', pin: 1 } }); assert.deepEqual((await a.get(`?id=${ids[0]}`)).look, { color: 'yellow', pin: false });
});
test('lines are added to the note that is meant, to the last one, or to a new one, and none gets lost', async () => {
  const a = await desk(await folder()), one = (await a.post({ op: 'add', text: 'List\n- [ ] milk\n- eggs' })).data; assert.equal(one.made, true);
  await Promise.all(Array.from({ length: 12 }, (_, i) => a.post({ op: 'add', text: `line ${i}` }))); const d = await a.get(`?id=${one.id}`), s = text(d.delta); for (let i = 0; i < 12; i++) assert.ok(s.split('\n').includes(`line ${i}`)); assert.ok(d.delta.some((x: any) => x.attributes?.list === 'unchecked'));
  assert.match(await a.get(`?id=${one.id}&as=md`), /- \[ \] milk/); assert.equal((await a.get(`?id=${one.id}&as=pdf`)).ok, false); assert.equal((await a.post({ op: 'add', text: ' ' })).ok, false);
  await a.post({ op: 'drop', id: one.id }); assert.equal((await a.post({ op: 'add', id: one.id, text: 'x' })).ok, false);
});
test('no other site and no chat gets in', async () => { const a = await desk(await folder()); assert.equal((await a.post({ op: 'new' }, 'http://evil.example')).error, 'wrong origin'); assert.equal((await a.post({ op: 'agent', do: 'list' })).ok, false); });
test('a picture that only a note shows, or an older version of one, is not swept away with those of the documents', async () => {
  let t = Date.now(); const dir = await folder(), docs = docsIn(dir, () => t), { notes } = await desk(dir, () => t), pic = async (n: number) => docs.keepPicture(Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.alloc(40, n)])), now = await pic(1), was = await pic(2), none = await pic(3);
  const d = await notes.make({ delta: [{ insert: { image: was } }, { insert: '\n' }] }); await notes.save({ id: d.id, rev: 1, delta: [{ insert: { image: now } }, { insert: '\n' }], keep: true });
  t += 31 * 864e5; await docs.sweep(notes.showed); assert.ok(await docs.picture(now)); assert.ok(await docs.picture(was)); assert.equal(await docs.picture(none), null);
});
