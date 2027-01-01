// node --test desk/app-manifest.check.ts: the strict reader of bakery-app.json, and what a right covers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { covers, readManifest, rightsOf, warnOf, wordsOf } from './app-manifest.ts';

const GOOD = { id: 'acme.checks', version: '1.2.0', title: 'Checks', publisher: 'acme', bakery: '>=1.0.0', platforms: ['darwin'], windows: [{ id: 'main', page: 'ui/index.html', w: 720, h: 520 }], widgets: [], overlays: [],
  rights: { read: ['agents'], do: ['nav'], net: [], secrets: [], files: [], storage: true }, server: { run: 'server.mjs', calls: ['list', 'rerun'] }, tools: [], paseo: null,
  actions: [{ id: 'rerun', title: 'Run a check again', call: 'rerun', asks: true }, { id: 'add', title: 'Add a line', call: 'store.append:text', input: [{ name: 'text', label: 'Words' }] }] };
const read = (more: object) => readManifest(JSON.stringify({ ...GOOD, ...more }), 'darwin');

test('a good one is read, and asks for what is in it', () => {
  const m = read({}); assert.deepEqual(rightsOf(m), ['storage', 'read:agents', 'do:nav', 'server', 'actions']); assert.ok(rightsOf(m).every((r) => wordsOf(m, r) !== r)); assert.match(wordsOf(m, 'actions'), /Run a check again, Add a line/);
});
test('what is not known, not possible yet or not right is refused, each with a word of why', () => {
  for (const [more, why] of [
    [{ rights: { read: ['everything'] } }, /not a right/], [{ rights: { do: ['agent.start'] } }, /not a right/], [{ rights: { root: true } }, /"root" is not known/], ...['*.github.com', 'https://api.github.com', 'api.github.com:8443', 'API.github.com', 'api.github.com.', 'localhost', '127.0.0.1', '2130706433', '[::1]', 'nas.local', 'a.localhost', 'mini.tail1.ts.net', 'router.lan', 'a_b.example.net', '', 7].map((h) => [{ rights: { net: [h] } }, /rights\.net/] as [object, RegExp]), [{ rights: { net: ['a.example.net', 'a.example.net'] } }, /twice/], [{ rights: { net: 'a.example.net' } }, /not a list/], [{ rights: { typed: ['own'] } }, /not an object/], [{ rights: { typed: [{ name: '../x', label: 'X' }] } }, /typed name/], [{ rights: { typed: [{ name: 'x', label: 'X', host: 'y' }] } }, /"host" is not known/],
    [{ rights: { secrets: ['x'] } }, /not an object/], ...([{ to: 'b.example.net' }, { to: 'typed:gone' }, { to: '' }, { send: 'cookie' }, { send: 'header:host' }, { send: 'header:x\r\ny' }, { name: '../x' }, { key: 'v' }].map((x) => [{ rights: { net: ['a.example.net'], secrets: [{ name: 't', label: 'T', to: 'a.example.net', ...x }] } }, /rights\.secrets|not known/] as [object, RegExp])), [{ rights: { files: ['~'] } }, /not an object/], ...([{ pick: 'disk' }, { pick: undefined }, { name: '../x' }, { write: 'yes' }, { path: '/etc' }].map((x) => [{ rights: { files: [{ name: 'f', label: 'F', pick: 'folder', ...x }] } }, /rights\.files/] as [object, RegExp])), [{ rights: { storage: 'yes' } }, /not true or false/],
    [{ extra: 1 }, /"extra" is not known/], [{ paseo: { index: 'x' } }, /inside Paseo/], [{ tools: [{}] }, /tools for chats/], [{ overlays: ['x'] }, /overlays/],
    [{ id: 'other.checks' }, /publisher/], [{ id: '../x' }, /id/], [{ id: '__proto__' }, /id/], [{ version: '../..' }, /version/], [{ bakery: '>=9.0.0' }, /needs Bakery 9/], [{ platforms: ['win32'] }, /this system/], [{ title: 'Che\u202ecks' }, /title/],
    [{ windows: [{ id: 'main', page: '../../x.html' }] }, /leads out/], [{ windows: [{ id: 'main', page: '/etc/x.html' }] }, /leads out/], [{ windows: [{ id: 'main', page: 'a.html', can: ['approve'] }] }, /"can" is not known/], [{ windows: [GOOD.windows[0], GOOD.windows[0]] }, /twice/],
    [{ server: { run: '../server.mjs', calls: ['a'] } }, /leads out/], [{ server: { run: 'server.mjs', calls: ['bakery.store'] } }, /server.calls/], [{ server: null }, /no call of its server/], [{ actions: [{ id: 'x', title: 'X', call: 'gone' }] }, /no call/], [{ rights: {}, actions: [GOOD.actions[1]] }, /no storage/], [{ windows: [], actions: [] }, /no window/],
  ] as [object, RegExp][]) assert.throws(() => read(more), why, JSON.stringify(more));
  for (const raw of ['', '[]', 'null', '{', 'x'.repeat(200000)]) assert.throws(() => readManifest(raw, 'darwin'));
});
test('the internet: each host is a right of its own, and the words name it', () => {
  const m = read({ rights: { storage: true, net: ['api.github.com', 'example.net'], typed: [{ name: 'cal', label: 'Your calendar' }] } }); assert.deepEqual(rightsOf(m).slice(1, 4), ['net:api.github.com', 'net:example.net', 'typed:cal']); assert.match(wordsOf(m, 'net:example.net'), /example\.net/); assert.match(wordsOf(m, 'typed:cal'), /Your calendar/); assert.ok(!/no internet/.test(wordsOf(m, 'server'))); assert.ok(warnOf(m)); assert.equal(warnOf(read({})), '');
  assert.ok(covers(m, ['net:example.net'], 'net', 'example.net')); for (const h of ['api.github.com', 'www.example.net', 'EXAMPLE.net', '']) assert.ok(!covers(m, ['net:example.net'], 'net', h), h); assert.ok(!covers(m, ['typed:cal'], 'net', 'cal')); assert.ok(covers(m, ['typed:cal'], 'typed', 'cal'));
});
test('a sign-in: its words name the one host it goes to, and that the app never sees it', () => {
  const m = read({ rights: { storage: true, net: ['api.github.com'], typed: [{ name: 'own', label: 'Your server' }], secrets: [{ name: 't', label: 'GitHub token', to: 'api.github.com' }, { name: 'o', label: 'Server sign-in', to: 'typed:own', send: 'basic' }] } });
  assert.match(wordsOf(m, 'secret:t'), /GitHub token.*api\.github\.com.*never sees/); assert.match(wordsOf(m, 'secret:o'), /Your server/); assert.ok(covers(m, ['secret:t'], 'secret', 't')); assert.ok(!covers(m, ['secret:t'], 'secret', 'o')); assert.equal(m.rights.secrets[0]!.send, 'bearer');
});
test('files: to see and to change are two rights with words of their own', () => {
  const m = read({ rights: { storage: true, files: [{ name: 'a', label: 'Your photos', pick: 'folder', write: true }, { name: 'b', label: 'A table', pick: 'file' }] } }); assert.deepEqual(rightsOf(m).slice(1, 4), ['files:a', 'write:a', 'files:b']); assert.match(wordsOf(m, 'files:a'), /^See .*folder.*Your photos/); assert.match(wordsOf(m, 'write:a'), /^Change/); assert.match(wordsOf(m, 'files:b'), /one file/);
  assert.ok(covers(m, ['files:a'], 'files', 'a')); for (const [a, n] of [['write', 'a'], ['files', 'b'], ['write', 'b']] as const) assert.ok(!covers(m, ['files:a', 'write:b'], a, n), `${a} ${n}`);
});
test('widgets: small pages of it, a right that names them; no size of a window, and no name twice', () => {
  const t = { id: 'next', page: 'next.html', title: 'Next event' }, m = read({ widgets: [t] }); assert.ok(rightsOf(m).includes('widgets')); assert.match(wordsOf(m, 'widgets'), /tile.*Next event/); assert.deepEqual([m.widgets[0]!.w, m.widgets[0]!.h, m.widgets[0]!.guard], [240, 160, false]); assert.ok(covers(m, ['widgets'], 'widget', 'next')); assert.ok(!covers(m, [], 'widget', 'next')); assert.ok(!covers(m, ['widgets'], 'widget', 'main'));
  for (const more of [{ w: 2000 }, { h: 10 }, { page: '../x.html' }, { id: 'main' }, { guard: true }, { overlay: true }]) assert.throws(() => read({ widgets: [{ ...t, ...more }] }), () => true, JSON.stringify(more)); assert.throws(() => read({ widgets: Array(5).fill(0).map((_, i) => ({ ...t, id: `n${i}` })) }));
});
test('a right covers what it names and no more, and a grant that is not in the manifest is nothing', () => {
  const m = read({}), all = rightsOf(m);
  for (const [a, r] of [['store', ''], ['read', 'agents'], ['do', 'nav'], ['call', 'list'], ['action', 'add']] as const) { assert.ok(covers(m, all, a, r), a); assert.ok(!covers(m, [], a, r), `${a} without its grant`); }
  for (const [a, r] of [['read', 'projects'], ['do', 'agent.start'], ['call', 'gone'], ['action', 'gone'], ['fetch', 'x'], ['', '']] as const) assert.ok(!covers(m, [...all, 'read:projects', 'do:agent.start'], a, r), `${a} ${r}`);
});
