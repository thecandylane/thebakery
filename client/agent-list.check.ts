import { test } from 'node:test';
import assert from 'node:assert/strict';
import { family, list, recents } from './agent-list.ts';
import { setBaker } from './live.ts';
import type { Part } from './agent-list.ts';
const t = (id: string, project: string, status: string, machine = 'laptop') => ({ id, project, status, title: id, space: '', machine, runtime: 'claude', lines: [] });
const p = (id: string, o = {}) => ({ id, color: 'yellow', ...o });
const at = new Map([['old-idle', 1], ['new-idle', 9], ['busy', 2], ['asks', 1], ['fresh', 99]]);
const one: any = { projects: ['alpha', 'beta', 'gamma', 'quiet'].map((id) => p(id)), threads: [t('old-idle', 'alpha', 'idle'), t('new-idle', 'alpha', 'idle'), t('busy', 'beta', 'working'), t('asks', 'gamma', 'needs'), t('fresh', 'gamma', 'idle')], approvals: [], scope: { project: 'all' }, machines: [{ id: 'laptop', title: 'Mac', kind: 'node' }] };
// two machines, each with a project called beta; the one that waits for the owner is on the other machine
const two: any = { ...one, machines: [...one.machines, { id: 'srv', title: 'Server', kind: 'node' }, { id: 'off', title: 'Mini', kind: 'node', online: false }], projects: [...one.projects, p('beta@Server', { title: 'beta', machine: 'srv' }), p('still@Server', { title: 'still', machine: 'srv' })],
  threads: [...one.threads.filter((x: any) => x.id !== 'asks'), t('far', 'beta@Server', 'needs', 'srv')], approvals: [{ thread: 'far' }] };
const see = (s: any, by: 'machine' | 'project', folds: string[] = [], whole = false) => list(s, { by, flipped: new Set(folds), whole, at, now: 0 });
const names = (l: Part[]) => l.map((x) => x.projects.map((g) => [g.title, g.chats.map((a) => a.id)]));
test('projects come by their most pressing agent, agents by state and then the newest, and those without agents wait in one row', () => {
  const l = see(one, 'machine');
  assert.deepEqual(names(l), [[['gamma', ['asks', 'fresh']], ['beta', ['busy']], ['alpha', ['new-idle', 'old-idle']]]]);
  assert.deepEqual([l[0]!.none!.n, l[0]!.none!.projects], [1, []], 'folded at first');
  assert.deepEqual(see(one, 'machine', ['n:laptop'])[0]!.none!.projects.map((g) => g.title), ['quiet']);
});
test('a folded project and a folded machine say how many are inside and show the most pressing one', () => {
  const g = see(one, 'machine', ['p:gamma'])[0]!.projects[0]!; assert.deepEqual([g.open, g.n, g.st, g.chats], [false, 2, 'needs', []]);
  const m = see(two, 'machine', ['m:srv'])[1]!; assert.deepEqual([m.open, m.n, m.st, m.projects], [false, 1, 'needs', []]);
});
test('each project stands under its own machine; by project the two of one name are one, and a chat elsewhere names its machine', () => {
  assert.deepEqual(names(see(two, 'machine')), [[['beta', ['busy']], ['gamma', ['fresh']], ['alpha', ['new-idle', 'old-idle']]], [['beta', ['far']]], []]);
  const [l] = see(two, 'project'), beta = l!.projects[0]!; assert.equal(see(two, 'project').length, 1);
  assert.deepEqual([beta.title, beta.id, beta.chats.map((c) => [c.id, c.at])], ['beta', 'beta', [['far', 'Server'], ['busy', '']]]); assert.equal(l!.none!.n, 2);
});
test('the rail shows what is inside a fold', () => {
  const folds = ['m:srv', 'p:beta@Server'];
  assert.deepEqual(names(see(two, 'machine', folds, true))[1], [['beta', ['far']]]);
});
test('the chat in front is the one marked, and a folded line holds it when its row is away', () => {
  const s = { ...one, scope: { project: 'alpha' } };
  const open = list(s, { by: 'machine', flipped: new Set(), at, now: 0, front: 'busy' })[0]!;
  const chats = open.projects.flatMap((g) => g.chats);
  assert.deepEqual(chats.filter((c) => c.cur).map((c) => c.id), ['busy']);
  assert.equal(open.projects.find((g) => g.title === 'beta')!.cur, true);
  assert.equal(open.projects.find((g) => g.title === 'alpha')!.cur, false);
  const folded = list(s, { by: 'machine', flipped: new Set(['p:beta']), at, now: 0, front: 'busy' })[0]!;
  assert.equal(folded.projects.find((g) => g.title === 'beta')!.hold, true);
  assert.equal(folded.projects.find((g) => g.title === 'beta')!.chats.length, 0);
});
test('an agent stands under the one that started it, and none is lost', () => {
  const l = [['c', 'b'], ['a', ''], ['b', 'a'], ['far', 'gone'], ['r1', 'r2'], ['r2', 'r1'], ['me', 'me']].map(([id, lead]) => ({ ...t(id!, 'alpha', 'idle'), lead })) as any;
  assert.deepEqual(family(l).map(([x, below]) => [x.id, below]), [['a', false], ['b', true], ['c', true], ['far', false], ['me', false], ['r1', false], ['r2', true]]);
});
test('a document that a chat wants to show leaves a mark on that chat', () => {
  const s = { ...one, opens: [{ id: 'w', chat: 'busy', doc: 'd' }] }, chats = list(s, { by: 'machine', flipped: new Set(), at, now: 0, front: '' })[0]!.projects.flatMap((g) => g.chats);
  assert.deepEqual(chats.filter((c) => c.note).map((c) => [c.id, c.note]), [['busy', 'Document waits']]);
  const pics = list({ ...one, opens: [{ id: 'w', chat: 'busy', doc: '', pics: true as const }] }, { by: 'machine', flipped: new Set(), at, now: 0, front: '' })[0]!.projects.flatMap((g) => g.chats); assert.deepEqual(pics.filter((c) => c.note).map((c) => [c.id, c.note]), [['busy', 'Pictures wait']]);
});
test('the chats without a project come by last use: five, those that need the owner too, the rest on a press; a helper stands under its lead', () => {
  const ids = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'], own = [t('boss', 'home', 'idle'), ...ids.map((id) => t(id, 'home', id === 'r7' ? 'needs' : 'idle')), { ...t('kid', 'home', 'idle'), lead: 'r2' }];
  const s: any = { ...one, projects: [...one.projects, p('home')], threads: [...one.threads, ...own], sidebar: { home: {}, touched: { r1: 90, r2: 10, kid: 80, r3: 70, r4: 60, r5: 50, r6: 40, r7: 30 } } }, v = (folds: string[] = [], whole = false) => ({ by: 'machine' as const, flipped: new Set(folds), whole, at, now: 100 });
  const ids_ = (r: any) => r.rows.map((c: any) => c.id + (c.below ? '<' : ''));
  setBaker(''); assert.equal(recents(s, v()), null, 'no Baker, no Recents');
  assert.ok(recents({ ...s, bakers: ['r1'] }, v()), 'the Baker is put away, its folder is still known');
  setBaker('boss'); try {
    const r = recents(s, v())!; assert.deepEqual([ids_(r), r.more, r.open], [['r1', 'r2', 'kid<', 'r3', 'r4', 'r5', 'r7'], 1, false]);
    const all = recents(s, v(['recents']))!; assert.deepEqual([ids_(all), all.more, all.open], [['r1', 'r2', 'kid<', 'r3', 'r4', 'r5', 'r6', 'r7'], 1, true]);
    assert.equal(recents(s, v(['recents'], true))!.open, false, 'the rail has no line to close it again');
    assert.ok(!JSON.stringify(list(s, v())).includes('"r1"'), 'and none of them stands among the projects');
    // it moved here from the Attic: the folder there is no project either, its chats are here, and the one that moved is left out until it waits for the owner
    const was = { ...t('was', 'home@Attic', 'idle', 'srv'), title: 'Baker (moved to Desk)' }, moved = (x = was): any => ({ ...s, machines: two.machines, projects: [...s.projects, p('home@Attic', { title: 'Baker', machine: 'srv' })], threads: [x, t('left', 'home@Attic', 'idle', 'srv'), ...s.threads], bakers: ['was', 'left', 'boss', 'r1'] });
    for (const x of [moved(), { ...moved(), sidebar: undefined }]) { const l = list(x, v(['n:laptop', 'n:srv'])); assert.doesNotMatch(JSON.stringify(l), /home|"was"|"left"/); }
    assert.deepEqual(ids_(recents(moved(), v(['recents']))).filter((id: string) => /was|left/.test(id)), ['left']); assert.ok(ids_(recents(moved({ ...was, status: 'needs' }), v())).includes('was'));
  } finally { setBaker(''); }
});
