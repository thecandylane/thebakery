// The pure parts of the live panel: the word at the caret, addresses, the file order, a closed tab that opens again, a live space seen for the first time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { extrasOf, tokenAt } from './chat-bar.ts';
import { addressOf } from './web-pane.ts';
import { fresh, mergeViews, paneIds, paneName, rankFiles, reopen, snapshot } from './panes-core.ts';
import type { SpaceView } from './panes-core.ts';

test('the word at the caret', () => {
  assert.deepEqual(tokenAt('/co', 3), { sign: '/', word: 'co', from: 0 });
  assert.deepEqual(tokenAt('see @src/ma now', 11), { sign: '@', word: 'src/ma', from: 4 });
  for (const [t, at] of [['look in /usr/bin', 16], ['a@b.com', 7], ['/co done', 8], ['1/2', 3], ['', 0]] as const) assert.equal(tokenAt(t, at), null, t);
});
test('addresses', () => {
  const D = '47911';
  assert.equal(addressOf('localhost:3000', D), 'http://localhost:3000/'); assert.equal(addressOf('5173/app', D), 'http://localhost:5173/app'); assert.equal(addressOf(':8080', D), 'http://localhost:8080/');
  assert.equal(addressOf('example.com/a?b=1', D), 'https://example.com/a?b=1'); assert.equal(addressOf('how to bake', D), 'https://www.google.com/search?q=how%20to%20bake');
  for (const desk of ['http://127.0.0.1:47911/', 'localhost:47911', '47911', '[::1]:47911', '0.0.0.0:47911/x']) assert.ok(!/47911/.test(new URL(addressOf(desk, D) || 'http://none/').port), desk);
  assert.equal(addressOf('  '), ''); for (const bad of ['javascript:alert(1)', 'file:///etc/hosts', 'data:text/html,x']) assert.match(addressOf(bad, D), /^https:\/\/www\.google\.com\/search/, bad);
});
test('files for a word: name first, then path, short first', () => {
  const all = ['deep/edit/readme.md', 'src/unedited.ts', 'src/a/edit.ts', 'edit.ts', 'x.ts'];
  assert.deepEqual(rankFiles(all, 'edit'), ['edit.ts', 'src/a/edit.ts', 'src/unedited.ts', 'deep/edit/readme.md']); assert.equal(rankFiles(all, ''), all);
});
test('a closed tab opens again with new ids', () => {
  const v: SpaceView = { at: 0, drawer: '', panes: { p1: { id: 'p1', kind: 'file', file: 'a.ts' }, p2: { id: 'p2', kind: 'web', url: 'http://localhost:1/' } }, tabs: [{ id: 't1', focus: 'p1', zoom: '', tree: { k: 's', id: 's1', dir: 'row', r: 0.3, a: { k: 'p', id: 'p1' }, b: { k: 'p', id: 'p2' } } }] };
  const c = snapshot(v, v.tabs[0]!), t = reopen(v, c)!, ids = paneIds(t.tree);
  assert.equal(v.tabs.length, 2); assert.equal(v.at, 1); assert.equal(new Set([...ids, 'p1', 'p2']).size, 4); assert.deepEqual(ids.map((id) => v.panes[id]!.file ?? v.panes[id]!.url), ['a.ts', 'http://localhost:1/']);
  assert.ok(t.tree.k === 's' && t.tree.r === 0.3 && t.tree.id !== 's1');
  const d = snapshot(v, v.tabs[0]!); d.panes.shift(); assert.equal(paneIds(reopen(v, d)!.tree).length, 1, 'a pane that is gone leaves its room'); d.panes = []; assert.equal(reopen(v, d), null);
});
test('a live space opens one agent, the one that needs the person; an empty one opens empty', () => {
  const s: any = { demo: false, spaces: [{ id: 'a', path: '/a' }, { id: 'b', path: '/b' }], threads: [{ id: '1', space: 'a', status: 'idle' }, { id: '2', space: 'a', status: 'working' }, { id: '3', space: 'a', status: 'needs' }], approvals: [] };
  assert.deepEqual(Object.values(fresh(s, 'a').panes).map((p) => p.thread), ['3']); assert.equal(fresh(s, 'b').tabs[0]!.tree.id, 'empty');
  const m = mergeViews(s, { a: { tabs: [{ id: 't1', tree: { k: 'p', id: 'p1' }, focus: 'p1', zoom: '' }], panes: { p1: { id: 'p1', kind: 'web', url: 'http://localhost:9/', name: 'Nine' } } } });
  assert.deepEqual(m.a!.panes.p1, { id: 'p1', kind: 'web', url: 'http://localhost:9/', name: 'Nine' }); assert.equal(paneName(s, m.a!.panes.p1!), 'Nine'); assert.equal(paneName(s, { id: 'x', kind: 'diff', file: '' }), 'Changes');
});
test('what a message carries', () => assert.deepEqual(extrasOf([{ kind: 'image', name: 'a', type: 'image/png', data: 'x' }, { kind: 'issue', name: '#1', id: 'u' }]), { images: [{ type: 'image/png', data: 'x' }], issues: ['u'] }));
