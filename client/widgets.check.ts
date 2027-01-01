import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { State } from './types.ts';
import { bars, clean, cleanAll, freshId, itemsOf, kept, titleOf } from './widgets.ts';
import type { Git, Widget } from './widgets.ts';

const t = (id: string, project: string, status: string, o = {}) => ({ id, title: id, project, space: `${project}-main`, machine: 'laptop', runtime: 'Claude Code', status, lines: [], ...o });
const s = { projects: [{ id: 'shop', title: 'Shop' }, { id: 'bank', title: 'Bank' }, { id: 'opera@Box', title: 'opera' }], machines: [{ id: 'laptop', kind: 'node', title: 'Mac', load: 12 }, { id: 'srv', kind: 'node', title: 'Box', online: false }],
  threads: [t('cart', 'shop', 'idle'), t('login', 'shop', 'needs'), t('ledger', 'bank', 'working'), t('stage', 'opera@Box', 'working', { machine: 'srv' })],
  spaces: [['shop', 'laptop'], ['bank', 'laptop'], ['opera@Box', 'srv']].map(([p, m]) => ({ id: `${p}-main`, title: 'main', project: p, machine: m, path: `/w/${p}` })) } as unknown as State;
const w = (o: object): Widget => clean({ id: 'own-1', ...o })!, ids = (o: object, git = new Map<string, Git>()) => kept(w(o), itemsOf(w(o), s, [], git)).map((i) => `${i.id}:${i.state}`);

test("a widget of one project never shows another's, not even when the project is gone", () => {
  assert.deepEqual(ids({ project: 'shop' }), ['login:needs', 'cart:idle']);
  assert.deepEqual(ids({ project: 'gone' }), []);
  assert.deepEqual(ids({ source: 'changes', project: 'gone' }, new Map([['shop-main', 'none']])), []);
});
test('what waits for the owner stands first, and nobody claims to know what an away machine does', () => {
  assert.deepEqual(ids({}), ['login:needs', 'ledger:working', 'cart:idle', 'stage:away']);
  assert.deepEqual(ids({ only: 'working' }), ['ledger:working']);
});
test('changes are what git said: nothing before it answers, and no answer is not clean', () => {
  const f = { path: 'a', staged: '', unstaged: 'M' }, said = (files: object[], ahead: number) => ({ branch: 'main', upstream: 'o/main', ahead, behind: 0, files }) as unknown as Git;
  assert.deepEqual(ids({ source: 'changes' }), ['opera@Box-main:away']);
  assert.deepEqual(ids({ source: 'changes' }, new Map([['shop-main', said([f, f], 1)], ['bank-main', 'none' as Git]])), ['shop-main:changed', 'opera@Box-main:away', 'bank-main:unknown']);
  assert.deepEqual(ids({ source: 'changes', only: 'push' }, new Map([['shop-main', said([], 1)], ['bank-main', said([], 0)]])), ['shop-main:push']);
  assert.deepEqual(ids({ source: 'changes', project: 'shop' }, new Map<string, Git>([['shop-main', 'nogit']])), ['shop-main:nogit']);
});
test("the Baker and its folder are nobody's work, and two projects of one name are two", () => {
  const two = { ...s, baker: 'b', threads: [...s.threads, t('b', 'Baker', 'idle'), t('far', 'shop@Box', 'idle')], projects: [...s.projects, { id: 'Baker' }, { id: 'shop@Box', title: 'Shop', machine: 'srv' }], spaces: [...s.spaces, { id: 'Baker-main', title: 'main', project: 'Baker', machine: 'laptop', path: '/b' }] } as unknown as State;
  assert.deepEqual(bars(w({ kind: 'chart' }), itemsOf(w({}), two, [], new Map())).map((x) => `${x.name} ${x.n}`), ['Shop · Mac 2', 'Bank 1', 'opera 1', 'Shop · Box 1']);
  assert.ok(!itemsOf(w({ source: 'changes' }), two, [], new Map<string, Git>([['Baker-main', 'nogit']])).some((i) => i.id === 'Baker-main'));
});
test('a chart counts, the biggest first, and leaves out what counts nothing', () => {
  const b = (o: object) => bars(w(o), itemsOf(w(o), s, [], new Map())).map((x) => `${x.name} ${x.n}`);
  assert.deepEqual(b({ kind: 'chart' }), ['Shop 2', 'Bank 1', 'opera 1']);
  assert.deepEqual(b({ kind: 'chart', by: 'state' }), ['Needs you 1', 'Working 1', 'Idle 1', 'Away 1']);
  assert.deepEqual(b({ kind: 'chart', source: 'changes' }), []);
});
test('what was saved wrong is mended or dropped', () => {
  assert.equal(clean({ id: '../x' }), null); assert.equal(clean(null), null);
  assert.deepEqual(clean({ id: 'own-2', kind: 'evil', source: 'machines', only: 'needs', by: 'x', project: 'shop' }), { id: 'own-2', kind: 'list', source: 'machines', only: '', by: 'name', project: '' });
  assert.deepEqual(cleanAll([{ id: 'own-1' }, { id: 'own-1' }, 5]).map((x) => x.id), ['own-1']); assert.equal(freshId(cleanAll([{ id: 'own-1' }])), 'own-2');
  assert.equal(titleOf(w({ project: 'shop', only: 'needs' }), s.projects), 'Shop · Agents · Needs you');
});
