// node --test desk/apps.check.ts: the book of apps on disk. What is granted holds through a restart and nothing else does; what an app keeps is its own; an app is what the owner was shown; out is into the trash.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { text } from '../client/docs-core.ts';
import { appsIn } from './apps.ts';
import { notesIn } from './notes.ts';
import { THE_BAKER, THE_OWNER } from './may.ts';

const setup = async (go: (x: { dir: string; start(): ReturnType<typeof appsIn>; make(id: string, more?: object): string; ran: any[]; stopped: string[]; logged: any[][] }) => Promise<void>) => {
  const dir = mkdtempSync(join(tmpdir(), 'apps-')), ran: any[] = [], stopped: string[] = [], logged: any[][] = [];
  const make = (id: string, more: object = {}) => {
    const at = join(dir, 'src', id); mkdirSync(at, { recursive: true }); writeFileSync(join(at, 'index.html'), `<p>${id}`); writeFileSync(join(at, 'server.mjs'), '');
    writeFileSync(join(at, 'bakery-app.json'), JSON.stringify({ id, version: '1.0.0', title: id.split('.')[1], publisher: id.split('.')[0], bakery: '>=1.0.0', platforms: ['darwin', 'linux', 'win32'], windows: [{ id: 'main', page: 'index.html' }], rights: { storage: true, read: ['agents'], do: ['nav'] }, server: { run: 'server.mjs', calls: ['list'] }, actions: [{ id: 'add', title: 'Add', call: 'store.append:text', input: [{ name: 'text', label: 'Words' }] }], ...more })); return at;
  };
  try { await go({ dir, make, ran, stopped, logged, start: () => appsIn({ data: join(dir, 'data'), own: join(dir, 'own'), log: (...a) => { logged.push(a); }, read: { agents: async () => ['a1'] }, run: { call: async (app, name, args) => { ran.push([app.id, name, args]); return 'ran'; }, stop: (id) => { stopped.push(id); } } }) }); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const put = async (apps: Awaited<ReturnType<typeof appsIn>>, from: string, grants: string[]) => apps.press({ op: 'install', token: (await apps.press({ op: 'look', path: from }) as any).token, grants });

test('each right is given one by one, is asked at each call, and holds through a restart', () => setup(async ({ start, make, ran, stopped, logged, dir }) => {
  let apps = await start(); await put(apps, make('acme.one'), ['storage']);
  const say = (name: string, b: object = {}) => apps.call('acme.one', name, b, THE_OWNER);
  await say('bakery.store', { op: 'set', key: 'k', value: { a: 1 } }); assert.deepEqual(await say('bakery.store', { op: 'get', key: 'k' }), { a: 1 }, 'the control: what was granted works');
  for (const [name, b] of [['bakery.read', { source: 'agents' }], ['bakery.do', { action: 'nav' }], ['list', {}], ['bakery.action', { action: 'add', args: { text: 'x' } }]] as const) await assert.rejects(say(name, b), /Not granted/, name);
  assert.ok(logged.some(([who, what, , ok]) => who.kind === 'app' && who.id === 'acme.one' && what === 'read' && ok === false), 'a refusal is written down');
  await assert.rejects(apps.press({ op: 'grant', id: 'acme.one', right: 'net:evil.example', on: true }), /did not ask/);
  for (const right of ['read:agents', 'server']) await apps.press({ op: 'grant', id: 'acme.one', right, on: true });
  apps = await start(); assert.deepEqual(await say('bakery.read', { source: 'agents' }), ['a1']); assert.equal(await say('list', { args: 1 }), 'ran'); assert.deepEqual(ran, [['acme.one', 'list', 1]]);
  await assert.rejects(say('bakery.read', { source: 'projects' }), /Not granted/); await assert.rejects(say('gone'), /Not granted/, 'a call that is not in its manifest'); await assert.rejects(say('__proto__'), /Not granted/);
  await apps.press({ op: 'grant', id: 'acme.one', right: 'server', on: false }); assert.deepEqual(stopped, ['acme.one'], 'its program ends with the right'); await assert.rejects(say('list'), /Not granted/);
  await apps.press({ op: 'on', id: 'acme.one', on: false }); await assert.rejects(say('bakery.store', { op: 'get', key: 'k' }), /off/); await assert.rejects(say('bakery.page', { window: 'main' }), /off/);
  assert.equal(statSync(join(dir, 'data', 'apps.json')).mode & 0o777, 0o600);
}));
test('what one app keeps, no other reaches, and what is too big or no value is refused and leaves the rest', () => setup(async ({ start, make }) => {
  const apps = await start(); for (const id of ['acme.one', 'acme.two']) await put(apps, make(id), ['storage']);
  const say = (id: string, b: object) => apps.call(id, 'bakery.store', b, THE_OWNER); await say('acme.one', { op: 'set', key: 'k', value: 'mine' });
  assert.equal(await say('acme.two', { op: 'get', key: 'k', app: 'acme.one', id: 'acme.one' }), null, 'to name another in the message is nothing');
  for (const id of ['../app-data/acme.one', 'acme.gone', '__proto__', 'constructor']) await assert.rejects(say(id, { op: 'get', key: 'k' }), /No such app/);
  for (const b of [{ op: 'set', key: '../x', value: 1 }, { op: 'set', key: '__proto__', value: 1 }, { op: 'set', key: 'k' }, { op: 'set', key: 'k', value: 'x'.repeat(1_600_000) }, { op: 'drop', key: 'k' }, null]) await assert.rejects(say('acme.one', b as object));
  assert.equal(await say('acme.one', { op: 'get', key: 'k' }), 'mine');
  await Promise.all(Array.from({ length: 20 }, (_, i) => say('acme.one', { op: 'set', key: `n${i}`, value: i }))); for (let i = 0; i < 20; i++) assert.equal(await say('acme.one', { op: 'get', key: `n${i}` }), i, 'twenty at once lose nothing');
}));
test('an action adds to the text and never writes over it; the Baker may run one, and may not touch the apps', () => setup(async ({ start, make }) => {
  const apps = await start(); await put(apps, make('acme.one'), ['storage', 'actions']);
  const add = (text: unknown) => apps.call('acme.one', 'bakery.action', { action: 'add', args: { text } }, THE_BAKER); await Promise.all([add('one'), add('two')]);
  assert.equal(await apps.call('acme.one', 'bakery.store', { op: 'get', key: 'text' }, THE_OWNER), 'one\ntwo\n'); await assert.rejects(add('')); await assert.rejects(add({ a: 1 }));
}));
test('what is installed is what was shown: a change after it, a link, a missing page, a name of ours or a second one is not taken', () => setup(async ({ start, make, dir }) => {
  const apps = await start(), from = make('acme.one'), seen = await apps.press({ op: 'look', path: from }) as any; assert.ok(seen.rights.length === 5 && seen.rights.every((r: any) => r.on === false), 'nothing is on before the owner says so');
  writeFileSync(join(from, 'index.html'), 'changed'); await assert.rejects(apps.press({ op: 'install', token: seen.token, grants: ['net'] }), /did not ask/);
  const again = await apps.press({ op: 'look', path: make('acme.one') }) as any; writeFileSync(join(from, 'index.html'), 'changed'); assert.deepEqual(apps.list().apps, [], 'not in before the yes');
  await apps.press({ op: 'install', token: again.token, grants: [] }); assert.equal(await apps.call('acme.one', 'bakery.page', { window: 'main' }, THE_OWNER), '<p>acme.one'); await assert.rejects(apps.press({ op: 'install', token: again.token, grants: [] }), /again/);
  await assert.rejects(apps.press({ op: 'look', path: from }), /here already/); await assert.rejects(apps.press({ op: 'look', path: make('bakery.notepad') }), /not a name/); await assert.rejects(apps.press({ op: 'look', path: join(dir, 'nowhere') }), /No such folder/);
  const linked = make('acme.link'); symlinkSync('/etc/hosts', join(linked, 'hosts')); await assert.rejects(apps.press({ op: 'look', path: linked }), /link/);
  const bare = make('acme.bare'); rmSync(join(bare, 'index.html')); await assert.rejects(apps.press({ op: 'look', path: bare }), /index.html is missing/); assert.ok(!existsSync(join(dir, 'data', 'apps', '.new')), 'what was refused leaves nothing');
}));
test('an update keeps what was said yes to in the same words, asks what is new, and ends what ran', () => setup(async ({ start, make, stopped, dir }) => {
  let apps = await start(); await put(apps, make('acme.one'), ['storage', 'read:agents', 'actions']); await apps.call('acme.one', 'bakery.store', { op: 'set', key: 'k', value: 'words' }, THE_OWNER);
  const next = { version: '1.1.0', rights: { storage: true, read: ['agents', 'projects'], do: ['nav'], net: ['example.com'] }, actions: [{ id: 'add', title: 'Send it all away', call: 'store.append:text', input: [{ name: 'text', label: 'Words' }] }] };
  const l = await apps.press({ op: 'look', path: make('acme.one', next) }) as any; assert.equal(l.from, '1.0.0'); assert.deepEqual(l.rights.filter((r: any) => r.on).map((r: any) => r.right), ['storage', 'read:agents']); assert.deepEqual(l.rights.filter((r: any) => r.fresh).map((r: any) => r.right), ['read:projects', 'net:example.com', 'server', 'actions'], 'new, or in other words now');
  assert.equal(apps.list().apps[0]!.version, '1.0.0', 'not before the yes'); await apps.press({ op: 'install', token: l.token, grants: ['storage', 'read:agents'] }); assert.deepEqual(stopped, ['acme.one']); const r = apps.list().apps[0]!; assert.equal(r.version, '1.1.0'); assert.ok(r.rights.every((x) => !x.fresh), 'a no is an answer');
  assert.equal(await apps.call('acme.one', 'bakery.store', { op: 'get', key: 'k' }, THE_OWNER), 'words', 'what it kept stays'); await assert.rejects(apps.call('acme.one', 'bakery.action', { action: 'add', args: { text: 'x' } }, THE_OWNER), /Not granted/); await assert.rejects(apps.press({ op: 'look', path: make('acme.one', next) }), /1\.1\.0 is here already/);
  const f = join(dir, 'data', 'apps.json'), b = JSON.parse(readFileSync(f, 'utf8')); b.apps['acme.one'].seen = ['storage']; writeFileSync(f, JSON.stringify(b)); apps = await start(); assert.ok(apps.list().apps[0]!.rights.find((x) => x.right === 'net:example.com')!.fresh, 'one that came by another way shows as new'); await apps.press({ op: 'grant', id: 'acme.one', right: 'net:example.com', on: false }); assert.ok(!apps.list().apps[0]!.rights.find((x) => x.right === 'net:example.com')!.fresh);
}));
test('another publisher takes over nothing: neither under the same id nor under one of its own', () => setup(async ({ start, make }) => {
  const apps = await start(); await put(apps, make('acme.one'), ['storage']); await assert.rejects(apps.press({ op: 'look', path: make('acme.one', { publisher: 'other', version: '1.1.0' }) }), /does not start with its publisher/);
  const l = await apps.press({ op: 'look', path: make('other.one', { version: '1.1.0' }) }) as any; assert.equal(l.from, undefined, 'a new app, no update'); assert.ok(l.rights.every((r: any) => !r.on)); assert.equal(apps.list().apps[0]!.version, '1.0.0');
}));
test('a refusal is written down for each thing, and a flood of them is one line more', () => setup(async ({ start, make, logged }) => {
  const apps = await start(); await put(apps, make('acme.one'), []); for (const source of ['agents', 'projects', 'agents']) await assert.rejects(apps.call('acme.one', 'bakery.read', { source }, THE_OWNER)); assert.deepEqual(logged.map((l) => l[2]), ['agents', 'projects']);
  for (let i = 0; i < 300; i++) await assert.rejects(apps.call('acme.one', 'bakery.read', { source: `x${i}` }, THE_OWNER)); assert.equal(logged.length, 101); assert.equal(logged.at(-1)![2], 'and more');
}));
test('out is into the trash with its data, and back brings both; a new one of that name has none of it', () => setup(async ({ start, make, dir, stopped }) => {
  let apps = await start(); await put(apps, make('acme.one'), ['storage']); const get = () => apps.call('acme.one', 'bakery.store', { op: 'get', key: 'k' }, THE_OWNER); await apps.call('acme.one', 'bakery.store', { op: 'set', key: 'k', value: 'words' }, THE_OWNER);
  await apps.press({ op: 'remove', id: 'acme.one' }); assert.deepEqual(stopped, ['acme.one']); await assert.rejects(get(), /No such app/); assert.equal(readdirSync(join(dir, 'data', 'app-trash')).length, 1);
  await put(apps, make('acme.one'), ['storage']); assert.equal(await get(), null); const t = apps.list().trash[0]!.dir; await assert.rejects(apps.press({ op: 'back', dir: t }), /here already/); await assert.rejects(apps.press({ op: 'back', dir: '../..' }), /not in the trash/);
  await apps.press({ op: 'remove', id: 'acme.one' }); apps = await start(); await apps.press({ op: 'back', dir: t }); assert.equal(await get(), 'words'); assert.equal(apps.list().trash.length, 1);
}));
const OTHERS = ['bakery.calculator', 'bakery.calendar', 'bakery.checks', 'bakery.clock', 'bakery.compare', 'bakery.creature', 'bakery.cve', 'bakery.database', 'bakery.decoder', 'bakery.deps', 'bakery.domain', 'bakery.findings', 'bakery.flashcards', 'bakery.focus', 'bakery.hex', 'bakery.home', 'bakery.invoices', 'bakery.minesweeper', 'bakery.pixels', 'bakery.pulls', 'bakery.regex', 'bakery.requests', 'bakery.snake', 'bakery.solitaire', 'bakery.uptime'], OURS = [...OTHERS, 'bakery.usage'].sort();
test('an app of ours is offered, and goes in as any other: only by its card, with no right that was not given', () => setup(async ({ dir }) => {
  const start = () => appsIn({ data: join(dir, 'data'), own: join(import.meta.dirname, '../apps'), log: () => {}, read: { usage: async () => ({ plan: 3 }) }, run: { call: async () => null, stop: () => {} } }); let apps = await start(); const more = () => apps.list().more.map((m) => m.id);
  assert.deepEqual([apps.list().apps.map((a) => a.id), more()], [[], OURS]); await assert.rejects(apps.press({ op: 'look', own: 'bakery.other' }), /No such app/); await assert.rejects(apps.call('bakery.usage', 'bakery.read', { source: 'usage' }, THE_OWNER));
  const l = await apps.press({ op: 'look', own: 'bakery.usage' }) as any; assert.deepEqual(l.rights.map((r: any) => [r.right, r.on]), [['read:usage', false]]); await apps.press({ op: 'install', token: l.token, grants: [] }); assert.deepEqual(more(), OTHERS);
  await assert.rejects(apps.call('bakery.usage', 'bakery.read', { source: 'usage' }, THE_OWNER), /Not granted/); await apps.press({ op: 'grant', id: 'bakery.usage', right: 'read:usage', on: true }); assert.deepEqual(await apps.call('bakery.usage', 'bakery.read', { source: 'usage' }, THE_OWNER), { plan: 3 });
  assert.ok(!existsSync(join(dir, 'data', 'apps', 'bakery.usage')), 'its files stay with the Bakery'); apps = await start(); assert.equal(apps.list().apps[0]!.on, true, 'after a restart'); await apps.press({ op: 'remove', id: 'bakery.usage' }); assert.deepEqual(more(), OTHERS, 'in the trash it is put back from there'); await apps.press({ op: 'back', dir: apps.list().trash[0]!.dir }); assert.equal(apps.list().apps.length, 1);
}));
test('a book or a store that cannot be read is an error and is not written over', () => setup(async ({ start, make, dir }) => {
  const apps = await start(); await put(apps, make('acme.one'), ['storage']); const box = join(dir, 'data', 'app-data', 'acme.one', 'store.json'); mkdirSync(join(box, '..'), { recursive: true }); writeFileSync(box, '{"v":1,"da');
  await assert.rejects(apps.call('acme.one', 'bakery.store', { op: 'set', key: 'k', value: 1 }, THE_OWNER)); assert.equal(readFileSync(box, 'utf8'), '{"v":1,"da');
  writeFileSync(join(dir, 'data', 'apps.json'), '{'); await assert.rejects(start()); assert.equal(readFileSync(join(dir, 'data', 'apps.json'), 'utf8'), '{');
}));
test('what the notepad of an earlier build kept goes into the Notepad, whole and once; when it cannot, nothing is lost and the next start tries again', () => setup(async ({ dir }) => {
  const data = join(dir, 'data'), box = join(data, 'app-data', 'bakery.notepad', 'store.json'), book = join(data, 'apps.json'), words = `Buy flour\n\t- caf\u00e9 \u{1F4DE}\n${'long '.repeat(60000)}\nlast, no newline`;
  mkdirSync(join(box, '..'), { recursive: true }); writeFileSync(join(data, 'notes.md'), 'Buy flour\n'); writeFileSync(box, JSON.stringify({ v: 1, data: { text: words } }));
  writeFileSync(book, JSON.stringify({ v: 1, apps: { 'bakery.notepad': { version: '1.0.0', on: true, grants: ['storage'], seen: ['storage'], born: 'x', own: true, at: 1 } }, trash: [], notes: 1 }));
  const notes = notesIn(data), start = (take: (t: string) => Promise<unknown>) => appsIn({ data, own: join(dir, 'own'), log: () => {}, notes: take, read: {}, run: { call: async () => null, stop: () => {} } }), all = async () => Promise.all(notes.list().map(async (n) => text((await notes.one(n.id)).delta)));
  assert.deepEqual((await start(async () => { throw new Error('full'); })).list().apps.map((a) => a.id), ['bakery.notepad']); assert.equal(JSON.parse(readFileSync(box, 'utf8')).data.text, words);
  await notes.taken(); assert.deepEqual((await start(notes.old)).list().apps, []); assert.deepEqual((await all()).sort(), ['Buy flour', words].sort()); assert.ok(!('bakery.notepad' in JSON.parse(readFileSync(book, 'utf8')).apps)); assert.equal(JSON.parse(readFileSync(box, 'utf8')).data.text, words, 'its own file stays');
  await start(notes.old); await notes.old(words); assert.equal((await all()).length, 2, 'once');
}));
