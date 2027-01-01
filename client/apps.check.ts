// node --test client/apps.check.ts: what the broker lets through from a page, and an app's windows and commands on the desk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appCsp, appStyle, asked, buildAppDoc } from './app-frame.ts';
import { appActions, appWins, readRows, tells } from './apps.ts';
import type { AppRow } from './apps.ts';

test('a message is made anew into one call, or is refused', () => {
  assert.deepEqual(asked({ n: 1, t: 'set', key: 'k', value: 'v', app: 'other.app', id: 'x' }), { n: 1, name: 'bakery.store', body: { op: 'set', key: 'k', value: 'v' } }, 'the control; what else it said is left out');
  assert.deepEqual(asked({ n: 2, t: 'call', name: 'list', args: [1] }), { n: 2, name: 'list', body: { args: [1] } });
  assert.deepEqual(asked({ n: 3, t: 'read', source: 'pulls', press: true, url: 'x' }), { n: 3, name: 'bakery.read', body: { source: 'pulls', press: true } }); assert.deepEqual(asked({ n: 3, t: 'read', source: 'pulls', press: 1 }), { n: 3, name: 'bakery.read', body: { source: 'pulls' } });
  assert.deepEqual(asked({ n: 4, t: 'do', action: 'open', args: { id: 'mill#7', url: 'https://evil.example' } }), { n: 4, name: 'bakery.do', body: { action: 'open', id: 'mill#7' } }, 'an address of the page is left out'); for (const args of [null, {}, { id: 7 }, { url: 'https://evil.example' }]) assert.ok('error' in asked({ n: 4, t: 'do', action: 'open', args }));
  assert.deepEqual(asked({ n: 5, t: 'fetch', args: { url: 'https://a.example', method: 'POST', body: 'x', typed: true, id: 'other.app' }, id: 'x' }), { n: 5, name: 'bakery.fetch', body: { args: { url: 'https://a.example', method: 'POST', body: 'x' } } }); assert.ok('error' in asked({ n: 5, t: 'fetch' })); assert.ok('error' in asked({ n: 5, t: 'fetch', args: { url: 'x', body: 'x'.repeat(1_600_001) } }));
  const loop: any = {}; loop.l = loop;
  for (const d of [null, 'x', [], {}, { n: '1', t: 'get', key: 'k' }, { n: 1 }, { n: 1, t: 'get' }, { n: 1, t: 'set', key: 'k' }, { n: 1, t: 'set', key: 'k', value: loop }, { n: 1, t: 'set', key: 'k', value: 1n }, { n: 1, t: 'set', key: 'k', value: 'x'.repeat(1_600_001) },
    ...['bakery.store', '../other.app/list', 'a/b', '', '__proto__', 'x'.repeat(50)].map((name) => ({ n: 1, t: 'call', name })), { n: 1, t: 'do', action: 'approve', args: {} }, { n: 1, t: 'do', action: 'nav', args: { kind: 'doc', id: 'x' } }]) assert.ok('error' in asked(d), String((d as any)?.name ?? (d as any)?.t));
});
test('no title ends the head it is written into, and no origin widens the policy', () => {
  const doc = buildAppDoc({ html: '<p>', origin: 'http://127.0.0.1:1', title: '"></title><script>y</script>' }); assert.equal(doc.split('</script>').length, 2); assert.equal(doc.split('</title>').length, 2); assert.ok(!appCsp('x; script-src *').includes('*'));
});
test('an app that was given something to tell is told apart from one that was not', () => {
  const r = (right: string, on = true, own = false) => tells(row({ own, rights: [{ right, words: '', on }] })); for (const x of ['read:agents', 'storage', 'files:a', 'write:a', 'secret:a', 'typed:a', 'server']) { assert.ok(r(x), x); assert.ok(!r(x, false)); assert.ok(!r(x, true, true)); } for (const x of ['do:nav', 'net:a.com', 'widgets', 'actions']) assert.ok(!r(x), x);
});
test('a still desk stops what moves by CSS in every app, and only then', () => {
  assert.match(appStyle('http://127.0.0.1:1', 'plain', true), /animation:none!important;transition:none!important/); assert.doesNotMatch(appStyle('http://127.0.0.1:1', 'plain', false), /animation|transition/);
});
const row = (more: Partial<AppRow> = {}): AppRow => ({ id: 'acme.one', title: 'One', version: '1.0.0', publisher: 'acme', own: false, on: true, rights: [{ right: 'actions', words: '', on: true }], windows: [{ id: 'main', color: 'x"', icon: '__proto__', w: 300, h: 200, guard: true }], actions: [{ id: 'add', title: 'Add', call: 'store.append:text', asks: false, input: [{ name: 'text', label: 'Words', max: 10 }] }, { id: 'go', title: 'Go', call: 'go', asks: true, input: [] }], ...more });
test('its windows are there while it is on, and draw only what the desk has', () => {
  const [w] = appWins([row()]); assert.equal(w!.id, 'a:acme.one:main'); assert.equal(w!.color, 'blue'); assert.equal(w!.icon, 'mods'); assert.deepEqual(w!.can, []); assert.ok(w!.guard && w!.guard({} as any)); assert.deepEqual(appWins([row({ on: false })]), []); assert.deepEqual(readRows([row(), { id: 1 }, null]).length, 1); assert.deepEqual(readRows('x'), []);
});
test('its widgets are tiles, there only while the right is on', () => {
  const widgets = [{ id: 'next', w: 240, h: 160, guard: false }], on = { right: 'widgets', words: '', on: true }; const w = appWins([row({ widgets, rights: [on] })]); assert.deepEqual(w.map((x) => [x.id, x.kind, x.start]), [['a:acme.one:main', undefined, 'min'], ['a:acme.one:next', 'tile', 'open']]); assert.deepEqual(w[1]!.can, []);
  assert.equal(appWins([row({ widgets, rights: [{ ...on, on: false }] })]).length, 1); assert.equal(appWins([row({ widgets, rights: [on], on: false })]).length, 0); assert.equal(appWins([row()]).length, 1, 'a list from before widgets');
});
test('its commands carry its name, are out of reach without the right, and what one wrote is taken back only while it stands', async () => {
  let now: AppRow | undefined = row(), kept = 'a\n', seen = ''; const call = async (name: string, b: any) => name === 'bakery.action' ? { ok: true, data: { key: 'text', was: kept, now: (kept += 'b\n') } } : b.was !== kept ? { ok: false, error: 'It was changed since' } : ((kept = b.value), { ok: true });
  const [add, go] = appActions(row(), () => now, call, (_k, v) => { seen = String(v); }); assert.equal(add!.id, 'acme.one.add'); assert.equal(add!.risk, 'write'); assert.equal(go!.risk, 'run'); assert.equal(go!.ask, true); assert.ok(add!.when!());
  const r = await add!.run({ text: 'b' }); assert.equal(seen, 'a\nb\n'); await r.undo!(); assert.equal(kept, 'a\n'); const again = await add!.run({ text: 'b' }); kept += 'mine'; await assert.rejects(again.undo!(), /changed since/); assert.equal(kept, 'a\nb\nmine');
  now = row({ rights: [{ right: 'actions', words: '', on: false }] }); assert.ok(!add!.when!()); now = undefined; assert.ok(!add!.when!());
});
