// node --test client/agents-core.check.ts: who needs the owner, works, waits or rests, and what each holds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Now } from '../desk/holds.ts';
import { boxLine, busyOf, NONE, partOf, viewOf, type Pick } from './agents-core.ts';
import type { State, Thread } from './types.ts';

const thread = (id: string, status: Thread['status'], more: Partial<Thread> = {}): Thread => ({ id, title: id.toUpperCase(), project: 'p', space: 'p-main', machine: 'laptop', runtime: 'Claude Code', status, lines: [], ...more });
const state = (threads: Thread[], more: Partial<State> = {}): State => ({ demo: false, current: '', projects: [], spaces: [], scope: { project: 'all', space: '' }, machine: '', threads, approvals: [], machines: [{ id: 'laptop', kind: 'client' }, { id: 'far', kind: 'node' }], mods: [], ...more });
const host = (more: object) => ({ tests: [], servers: [], browsers: [], branches: [], ...more }), held = (chat: string, more: object = {}) => ({ chat, key: `k-${chat}`, name: 'npm test', since: 1000, ...more });
const ALL: Pick = { mark: '', machine: '', words: '' };

test('a chat whose turn ended while its own test waits or its command runs is not done', () => {
  const s = state(['a', 'b', 'c', 'd', 'e'].map((id) => thread(id, 'idle')).concat(thread('w', 'working')));
  const now: Now = { ...NONE, hosts: { laptop: host({ tests: [held('w', { runs: true, limit: 60 }), held('a', { runs: false, limit: 60 }), held('b', { runs: false, limit: 60 })], servers: [held('d', { port: 4000 })] }) }, work: { c: [{ title: 'the build', since: 5 }], d: [{ title: 'dev server', since: 5 }] }, does: { w: { kind: 'edit', title: 'x.ts', since: 9 } }, at: { d: 7 } };
  const v = viewOf(s, now, ALL), say = Object.fromEntries(v.nodes.map((n) => [n.id, [n.mark, n.say, n.since]]));
  assert.deepEqual(say, { w: ['working', 'Writes x.ts', 9], c: ['waits', 'Waits for the build', 5], a: ['waits', 'Waits for a test', 1000], b: ['waits', 'Waits for a test', 1000], d: ['done', '', 7] }, 'a server that is left running is nothing to wait for');
  assert.deepEqual(v.count, { needs: 0, working: 1, waits: 3, done: 2 }); assert.equal(v.done, 1, 'e rests');
  assert.deepEqual(v.items.test.map((x) => [x.title, x.place]), [['W', 0], ['A', 1], ['B', 2]]); assert.equal(boxLine('test', v.items.test), '1 runs, 2 wait');
});

test('every machine has a line of its own', () => {
  const l = (chat: string) => host({ tests: [held(chat, { runs: false, limit: 60 })] }), v = viewOf(state([thread('a', 'idle'), thread('b', 'idle', { machine: 'far' })]), { ...NONE, hosts: { laptop: l('a'), far: l('b') } }, ALL);
  assert.deepEqual(v.items.test.map((x) => x.place), [1, 1]);
  assert.deepEqual(viewOf(state([thread('a', 'idle'), thread('b', 'idle', { machine: 'far' })]), { ...NONE, hosts: { laptop: l('a'), far: l('b') } }, { ...ALL, machine: 'far' }).items.test.map((x) => x.title), ['B']);
});

test('each lock of a machine is a line of its own, with who runs and who waits there', () => {
  const t = (chat: string, line: string, runs: boolean) => held(chat, { runs, limit: 60, line }), s = state(['a', 'b', 'c', 'd', 'e'].map((id) => thread(id, 'idle')));
  const v = viewOf(s, { ...NONE, hosts: { laptop: host({ tests: [t('a', 'bk-heavy-3.lock', true), t('b', 'bk-heavy.lock', true), t('c', 'bk-heavy-3.lock', false), t('d', 'bk-heavy.lock', false), t('e', 'bk-heavy.lock', false)] }) } }, ALL);
  assert.deepEqual(v.items.test.map((x) => [x.title, x.line, x.place]), [['B', 1, 0], ['D', 1, 1], ['E', 1, 2], ['A', 2, 0], ['C', 2, 1]]); assert.equal(boxLine('test', v.items.test), '2 run, 3 wait');
});

test('helpers stand apart from the owner’s chats, their lead stays, and the Baker is none of them', () => {
  const s = state([thread('lead', 'idle'), thread('mid', 'idle', { lead: 'lead' }), thread('kid', 'working', { lead: 'mid', machine: 'far' }), thread('rest', 'done'), thread('baker', 'working')], { baker: 'baker', approvals: [{ id: 'ra:kid:1', thread: 'kid', question: 'Right?\nmore', command: '', where: 'far' }] });
  const v = viewOf(s, NONE, ALL), ids = (l: typeof v.mains) => l.map((x) => [x.machine.id, x.nodes.map((n) => n.id)]);
  assert.deepEqual([ids(v.mains), ids(v.helpers)], [[['laptop', ['lead']]], [['laptop', ['mid']], ['far', ['kid']]]]);
  assert.deepEqual([v.nodes[0]!.mark, v.nodes[0]!.say, v.nodes[0]!.ask?.id], ['needs', 'Right?', 'ra:kid:1']);
  assert.deepEqual(viewOf(s, NONE, { ...ALL, mark: 'done' }).nodes.map((n) => n.id).sort(), ['lead', 'mid', 'rest']); assert.deepEqual(viewOf(s, NONE, { ...ALL, words: 'RES' }).nodes.map((n) => n.id), ['rest']);
  assert.deepEqual(busyOf(v), ['kid']);
});

test('what no chat of the list holds goes by its own name, and a branch is told once', () => {
  const v = viewOf(state([thread('a', 'idle'), thread('b', 'working')]), { ...NONE, hosts: { laptop: host({ tests: [held('gone', { runs: true, limit: 100 })], branches: [{ chats: ['x', 'a', 'b'], name: 'new-door', ahead: 2, joined: false }, { chats: ['b'], name: 'old', ahead: 0, joined: true }, { chats: ['x'], name: 'other', ahead: 1, joined: false }] }) } }, ALL);
  assert.deepEqual([v.items.test[0]!.title, v.items.test[0]!.chat], ['npm test', '']); assert.deepEqual(v.items.branch.map((x) => x.what), ['new-door', 'old']); assert.equal(boxLine('branch', v.items.branch), '1 joined, 1 to come');
  assert.deepEqual(v.nodes[0]!.holds, ['branch']); assert.equal(partOf(v.items.test[0]!, 51000), .5);
});
