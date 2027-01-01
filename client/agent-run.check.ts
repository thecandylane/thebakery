// node --test client/agent-run.check.ts: the fold of a run's events (agent-run.ts), and the store's real agents (a stand-in window.bakery.agents).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ITEMS, MAX_TEXT, empty, going, gone, reduce } from './agent-run.ts';
import type { RunView } from './agent-run.ts';
import * as store from './store.ts';

test('a message shows at once and gives way to the real one', () => {
  const v = empty(), words = () => (v.going ?? []).map((x) => x.text);
  const a = going(v, 'first'), b = going(v, 'second '), c = going(v, 'first'); assert.ok(a < 0 && b < a && c < b); assert.deepEqual(v.items, []);
  reduce(v, { t: 'agent.you', seq: 1, text: 'somebody else' }); assert.equal(words().length, 3, 'another message takes none away');
  reduce(v, { t: 'agent.you', seq: 2, text: 'first' }); assert.deepEqual(words(), ['second ', 'first'], 'one real one, one less');
  reduce(v, { t: 'agent.queue', seq: 3, queue: { held: false, list: [{ id: 'q', text: 'second', files: 0 }] } }); assert.deepEqual(words(), ['first'], 'it waits in the queue, which shows it');
  gone(v, c); assert.equal(v.going, undefined); gone(v, c);
  going(v, '', [{ src: 'data:x', name: 'a' }]); reduce(v, { t: 'agent.you', seq: 4, text: '' }); assert.equal(v.going, undefined, 'a picture alone');
  assert.deepEqual(v.items.map((x) => x.seq), [1, 2, 4]);
});

let n = 0;
const ev = (t: string, o: Record<string, unknown> = {}) => ({ t: 'agent.' + t, id: 'r1', seq: ++n, ts: 1, ...o });
const fold = (events: object[], v: RunView = empty()) => { for (const e of events) reduce(v, e); return v; };

test('the person, and text that streams in pieces', () => {
  n = 0;
  const v = fold([ev('you', { text: 'hello' }), ev('text', { msg: 'm1', text: 'Hel' }), ev('text', { msg: 'm1', text: 'lo' }), ev('text', { msg: 'm1', text: '', done: true }), ev('text', { msg: 'm2', text: 'second' })]);
  assert.deepEqual(v.items.map((i) => i.k), ['you', 'text', 'text']);
  assert.deepEqual(v.items[1], { k: 'text', seq: 2, msg: 'm1', text: 'Hello', done: true });
  assert.equal((v.items[2] as { done: boolean }).done, false);
  assert.equal(v.seq, 5);
});

test('thinking is its own item, and a message id is per kind', () => {
  n = 0;
  const v = fold([ev('think', { msg: 'x', text: 'hm' }), ev('text', { msg: 'x', text: 'answer' }), ev('think', { msg: 'x', text: 'm', done: true })]);
  assert.deepEqual(v.items.map((i) => [i.k, (i as { text: string }).text]), [['think', 'hmm'], ['text', 'answer']]);
});

test('a message with no id grows while it is open', () => {
  n = 0;
  const v = fold([ev('text', { text: 'a' }), ev('text', { text: 'b' }), ev('text', { text: '', done: true }), ev('text', { text: 'c' })]);
  assert.deepEqual(v.items.map((i) => (i as { text: string }).text), ['ab', 'c']);
});

test('a tool takes its result and its edits by call; an edit with no call stands alone', () => {
  n = 0;
  const v = fold([
    ev('tool', { call: 'c1', name: 'Bash', kind: 'run', title: 'say hi', input: { command: 'echo hi' } }),
    ev('tool', { call: 'c2', name: 'Edit', kind: 'edit', title: 'Edit a.txt', input: {} }),
    ev('result', { call: 'c1', ok: true, output: 'hi' }),
    ev('edit', { call: 'c2', file: 'a.txt', diff: '@@ -1 +1 @@\n-one\n+two\n' }),
    ev('edit', { call: 'c2', file: 'b.txt', diff: 'd2' }),
    ev('result', { call: 'c2', ok: false, output: 'x'.repeat(10), cut: true }),
    ev('edit', { file: 'c.txt', diff: 'd3' }),
    ev('edit', { call: 'nope', file: 'd.txt', diff: 'd4' }),
    ev('result', { call: 'nope', ok: true, output: 'ignored' }),
  ]);
  assert.deepEqual(v.items.map((i) => i.k), ['tool', 'tool', 'edit', 'edit']);
  const [a, b, c, d] = v.items as any[];
  assert.deepEqual([a.name, a.kind, a.title, a.ok, a.output, a.edits], ['Bash', 'run', 'say hi', true, 'hi', []]);
  assert.deepEqual(a.input, { command: 'echo hi' });
  assert.deepEqual(b.edits, [{ file: 'a.txt', diff: '@@ -1 +1 @@\n-one\n+two\n' }, { file: 'b.txt', diff: 'd2' }]);
  assert.deepEqual([b.ok, b.cut], [false, true]);
  assert.deepEqual([c.file, c.diff, d.file], ['c.txt', 'd3', 'd.txt']);
});

test('a tool announced twice is one card', () => {
  n = 0;
  const v = fold([ev('tool', { call: 'c', name: 'Bash', kind: 'run', title: 'a', input: 1 }), ev('tool', { call: 'c', name: 'Bash', kind: 'run', title: 'b', input: 2 })]);
  assert.equal(v.items.length, 1);
  assert.equal((v.items[0] as { title: string }).title, 'b');
});

test('the latest plan replaces the earlier one where it stands', () => {
  n = 0;
  const v = fold([ev('plan', { items: [{ text: 'a', done: false }, { text: 'b', done: false }] }), ev('text', { msg: 'm', text: 'x' }), ev('plan', { items: [{ text: 'a', done: true }, { text: 'b', done: false }, 5] })]);
  assert.deepEqual(v.items.map((i) => i.k), ['plan', 'text']);
  assert.deepEqual((v.items[0] as any).items, [{ text: 'a', done: true }, { text: 'b', done: false }, { text: '', done: false }]);
  assert.equal(v.items[0]!.seq, 1);
});

test('asks open and close; a question keeps its options', () => {
  n = 0;
  const v = fold([
    ev('ask', { ask: 'a1', kind: 'command', title: 'Run it?', command: 'ls -la', session: true }),
    ev('ask', { ask: 'a2', kind: 'question', title: 'Which?', options: ['zod', 'valibot', 7] }),
    ev('ask', { ask: 'a3', kind: 'edit', title: 'Edit?', file: 'a.txt' }),
    ev('ask', { ask: 'a4', kind: 'network', title: 'Fetch?', host: 'example.com' }),
    ev('ask', { ask: 'a1', kind: 'command', title: 'again' }),
  ]);
  assert.deepEqual(v.asks.map((a) => a.ask), ['a1', 'a2', 'a3', 'a4']);
  assert.deepEqual([v.asks[0]!.command, v.asks[0]!.session, v.asks[1]!.options, v.asks[2]!.file, v.asks[3]!.host], ['ls -la', true, ['zod', 'valibot'], 'a.txt', 'example.com']);
  assert.equal(v.asks[1]!.session, undefined);
  reduce(v, ev('asked', { ask: 'a2', decision: 'allow' }));
  reduce(v, ev('asked', { ask: 'nope', decision: 'deny' }));
  assert.deepEqual(v.asks.map((a) => a.ask), ['a1', 'a3', 'a4']);
});

test('turn, started, usage, error and exit', () => {
  n = 0;
  const v = empty();
  reduce(v, ev('started', { session: 's1', model: 'opus', effort: 'high', mode: 'ask', cwd: '/x' }));
  assert.deepEqual([v.session, v.model, v.effort, v.mode], ['s1', 'opus', 'high', 'ask']);
  reduce(v, ev('turn', { state: 'working' }));
  assert.equal(v.working, true);
  reduce(v, ev('usage', { in: 10, out: 5, ctx: 3, max: 100, cost: 0.5, extra: 'x' }));
  assert.deepEqual(v.usage, { in: 10, out: 5, ctx: 3, max: 100, cost: 0.5 });
  reduce(v, ev('usage', { in: 1, out: 1, cost: 0 }));
  assert.equal(v.usage!.cost, 0.5, 'a crash zero keeps the last cost');
  reduce(v, ev('usage', { in: 'x', out: 7 }));
  assert.deepEqual(v.usage, { in: 0, out: 7 });
  reduce(v, ev('error', { where: 'turn', message: 'boom' }));
  assert.equal(v.failed, true);
  assert.deepEqual(v.items.at(-1), { k: 'error', seq: v.seq, where: 'turn', message: 'boom' });
  reduce(v, ev('turn', { state: 'idle' }));
  assert.deepEqual([v.working, v.failed], [false, true], 'an idle turn does not clear a failure');
  reduce(v, ev('turn', { state: 'working' }));
  assert.equal(v.failed, false, 'the next turn does');
  reduce(v, ev('ask', { ask: 'a', kind: 'command', title: 't' }));
  reduce(v, ev('exit', { code: 3 }));
  assert.deepEqual([v.exit, v.asks, v.working], [3, [], false]);
  reduce(v, ev('you', { text: 'again' }));
  assert.equal(v.exit, undefined, 'a line from the person starts it again');
});

test('replay and live events overlap without doubling, and nothing goes back', () => {
  n = 0;
  const log = [ev('you', { text: 'hi' }), ev('text', { msg: 'm', text: 'ab' }), ev('tool', { call: 'c', name: 'Bash', kind: 'run', title: 't', input: {} }), ev('result', { call: 'c', ok: true, output: 'o' })];
  const v = fold(log);
  fold(log, v);   // the same events again
  fold([ev('text', { msg: 'm', text: 'cd' })], v);
  fold(log.slice(0, 2), v);
  assert.deepEqual(v.items.map((i) => i.k), ['you', 'text', 'tool']);
  assert.equal((v.items[1] as { text: string }).text, 'abcd');
  assert.equal(v.seq, 5);
  const old = { ...ev('text', { msg: 'm', text: 'ZZ' }), seq: 2 };
  reduce(v, old);
  assert.equal((v.items[1] as { text: string }).text, 'abcd');
});

test('an exit with no seq is the app saying the run was lost; any other event with no seq is ignored', () => {
  n = 0;
  const v = fold([ev('turn', { state: 'working' }), ev('ask', { ask: 'a', kind: 'other', title: 't' })]);
  reduce(v, { t: 'agent.text', id: 'r1', msg: 'm', text: 'no seq' });
  assert.equal(v.items.length, 0);
  reduce(v, { t: 'agent.exit', id: 'r1', code: -1, lost: true });
  assert.deepEqual([v.exit, v.asks, v.working, v.seq], [-1, [], false, 2]);
  reduce(v, ev('started', { session: 's2' }));
  assert.equal(v.exit, undefined);
});

test('a malformed event never throws and changes nothing it should not', () => {
  const v = empty();
  for (const e of [null, undefined, 5, 'x', [], {}, { t: 5 }, { t: 'agent.text' }, { t: 'agent.text', seq: 'a' }, { t: 'agent.tool', seq: 1 }, { t: 'agent.plan', seq: 2, items: 'no' }, { t: 'agent.ask', seq: 3 },
    { t: 'agent.usage', seq: 4, in: NaN }, { t: 'agent.edit', seq: 5 }, { t: 'agent.result', seq: 6 }, { t: 'agent.zzz', seq: 7 }, { t: 'agent.started', seq: 8, session: 5, model: {} }, { t: 'agent.exit', seq: 9, code: 'x' },
    { t: 'agent.you', seq: 10, text: { toString() { throw new Error('x'); } } }]) {
    assert.doesNotThrow(() => reduce(v, e));
  }
  assert.equal(v.session, undefined);
  assert.ok(v.items.every((i) => typeof i.seq === 'number'));
  assert.deepEqual(v.asks, []);
});

test('very long runs and very long text are cut, not kept whole', () => {
  n = 0;
  const v = fold(Array.from({ length: MAX_ITEMS + 50 }, (_, i) => ev('you', { text: String(i) })));
  assert.equal(v.items.length, MAX_ITEMS);
  assert.equal((v.items[0] as { text: string }).text, '50');
  const t = fold([ev('text', { msg: 'big', text: 'x'.repeat(MAX_TEXT) }), ev('text', { msg: 'big', text: 'y'.repeat(100) })]);
  assert.equal((t.items[0] as { text: string }).text.length, MAX_TEXT);
});

// ---- the store's real agents, against a stand-in window.bakery.agents

type Rec = Record<string, unknown>;
const g = globalThis as { bakery?: unknown };
const logs = new Map<string, object[]>();
const calls: string[] = [];
let listed: Rec[] = [];
let live: ((e: unknown) => void) | undefined;
let hold: Promise<void> | null = null;   // a replay waits for this while it is set
let lists = 0;
g.bakery = {
  agents: {
    list: async () => { lists++; return { ok: true, data: listed.map((r) => ({ ...r })) }; },
    replay: async (id: string, after: number) => { const out = (logs.get(id) ?? []).filter((e: any) => e.seq > after); if (hold) await hold; return { ok: true, data: out }; },
    onEvent: (cb: (e: unknown) => void) => { live = cb; },
    send: async (id: string, text: string) => { calls.push(`send ${id} ${text}`); return { ok: true }; },
    answer: async (id: string, ask: string, d: string) => { calls.push(`answer ${id} ${ask} ${d}`); return { ok: true }; },
    stop: async (id: string) => { calls.push(`stop ${id}`); return { ok: true }; },
    kill: async (id: string) => { calls.push(`kill ${id}`); return { ok: true }; },
  },
};
const ev2 = (id: string, seq: number, t: string, o: Record<string, unknown> = {}) => ({ t: 'agent.' + t, id, seq, ts: 1, ...o });
const S = () => store.getState();
const thread = (id: string) => S().threads.find((t) => t.id === id)!;
const tick = () => new Promise((r) => setTimeout(r, 0));

test('real agents: threads, marks and approvals follow the events', async () => {
  const demo = S().threads.map((t) => t.id);
  store.setRealProjects([{ id: 'acme', path: '/x/acme', color: 'lcyan' }]);
  logs.set('a1', [ev2('a1', 1, 'you', { text: 'go' }), ev2('a1', 2, 'started', { session: 's', model: 'opus', mode: 'ask' }), ev2('a1', 3, 'turn', { state: 'working' }), ev2('a1', 4, 'ask', { ask: 'k1', kind: 'command', title: 'Run it?', command: 'ls' })]);
  logs.set('a2', [ev2('a2', 1, 'turn', { state: 'working' })]);   // a run the app lost: nothing runs it now
  logs.set('a3', []);
  listed = [
    { id: 'a1', agent: 'bob', project: 'acme', space: 'acme-main', runtime: 'claude', mode: 'edits', model: 'sonnet', title: 'Bob', live: true },
    { id: 'a2', agent: 'old', project: 'acme', space: '', runtime: 'codex', mode: 'ask', title: 'Old', live: false },
    { id: 'zz', agent: 'x', project: 'nope', space: '', runtime: 'claude', mode: 'ask', title: 'Nobody', live: true },
    { id: demo[0]!, agent: 'x', project: 'acme', space: '', runtime: 'claude', mode: 'ask', title: 'Clash', live: true },
  ];
  await store.loadAgents();
  assert.ok(live, 'the live events are listened to');
  const real = S().threads.filter((t) => t.real).map((t) => t.id);
  assert.deepEqual(real, ['a1', 'a2'], 'an unknown project and a demo id are skipped');
  assert.deepEqual(S().threads.filter((t) => !t.real).map((t) => t.id), demo, 'demo agents stay as they were');
  const a1 = thread('a1');
  assert.deepEqual([a1.title, a1.runtime, a1.space, a1.project, a1.status, a1.lines], ['Bob', 'Claude Code', 'acme-main', 'acme', 'needs', []]);
  assert.deepEqual(a1.real, { runtime: 'claude', mode: 'edits', model: 'sonnet' }, 'the app\'s record is the current setting, not the old started event');
  assert.equal(store.runOf('a1')!.mode, 'edits');
  assert.equal(store.runOf('a1')!.session, 's');
  assert.equal(thread('a2').runtime, 'Codex');
  assert.equal(thread('a2').space, 'acme-main', 'an empty space is the project\'s main');
  assert.deepEqual([thread('a2').status, store.markOf(S(), 'a2')], ['idle', 'stopped'], 'a run nothing runs is stopped');
  const ap = S().approvals.filter((a) => a.thread === 'a1');
  assert.deepEqual(ap.map((a) => [a.question, a.command]), [['Run it?', 'ls']]);
  assert.equal(store.markOf(S(), 'a1'), 'needs');

  // live: the ask is answered, the turn ends, an error comes, the next turn clears it
  const heard: string[] = [];
  const off = store.subscribe((_s, e) => { if (e) heard.push(e.type); });
  const offRun = store.onRun((id, v) => heard.push('run:' + id + ':' + v.seq));
  live!(ev2('a1', 5, 'asked', { ask: 'k1', decision: 'allow' }));
  assert.deepEqual([thread('a1').status, S().approvals.filter((a) => a.thread === 'a1').length], ['working', 0], 'the turn the log left open still runs');
  live!(ev2('a1', 6, 'turn', { state: 'idle' }));
  assert.equal(thread('a1').status, 'idle');
  store.holdApproval({ id: 'bk:c1', thread: 'a1', question: 'Baker: Start agent', command: 'x', where: 'laptop' }, () => {});
  live!(ev2('a1', 7, 'turn', { state: 'working' }));
  assert.equal(thread('a1').status, 'working');
  assert.ok(S().approvals.some((x) => x.id === 'bk:c1'), 'a card of the Baker\'s tools stays while its run goes on');
  store.releaseApproval('bk:c1', 'deny'); assert.ok(!S().approvals.some((x) => x.id === 'bk:c1'));
  live!(ev2('a1', 8, 'error', { where: 'turn', message: 'boom' }));
  live!(ev2('a1', 9, 'turn', { state: 'idle' }));
  assert.deepEqual([thread('a1').status, thread('a1').failed], ['idle', true]);
  live!(ev2('a1', 9, 'turn', { state: 'working' }));
  assert.equal(thread('a1').status, 'idle', 'an event seen before is not applied twice');
  live!(ev2('a1', 10, 'turn', { state: 'working' }));
  assert.deepEqual([thread('a1').status, thread('a1').failed], ['working', undefined]);
  live!(ev2('a1', 11, 'ask', { ask: 'k2', kind: 'question', title: 'Which?', options: ['a', 'b'] }));
  assert.equal(thread('a1').status, 'needs');
  live!({ t: 'agent.exit', id: 'a1', code: -1, lost: true });
  assert.deepEqual([thread('a1').status, store.markOf(S(), 'a1'), S().approvals.filter((a) => a.thread === 'a1').length], ['idle', 'stopped', 0]);
  off(); offRun();
  assert.ok(heard.includes('approval.new') && heard.includes('approval.resolved') && heard.includes('thread.status'));
  assert.ok(heard.includes('run:a1:11'));
});

test('real agents: the person\'s controls reach the app', async () => {
  const h = S().approvals.length;
  live!(ev2('a1', 12, 'you', { text: 'again' }));
  live!(ev2('a1', 13, 'ask', { ask: 'k3', kind: 'command', title: 'Again?', command: 'pwd' }));
  const ap = S().approvals.find((a) => a.thread === 'a1')!;
  assert.equal(S().approvals.length, h + 1);
  store.resolveApproval(ap.id, 'deny');
  assert.deepEqual(calls.splice(0), ['answer a1 k3 deny']);
  assert.ok(S().approvals.some((a) => a.id === ap.id), 'the ask stays until the agent says it was answered');
  live!(ev2('a1', 14, 'asked', { ask: 'k3', decision: 'deny' }));
  assert.ok(!S().approvals.some((a) => a.id === ap.id));
  assert.equal(store.sendLine('a1', ' hello '), true);
  assert.equal(store.stopAgent('a1'), true);
  assert.equal(store.setRuntime('a1', 'Grok'), false);
  assert.deepEqual(calls.splice(0), ['send a1 hello', 'stop a1']);
  assert.equal(thread('a1').lines.length, 0, 'no local line: the agent.you event is the record');
  assert.equal(store.markSet('a1', { mode: 'full', model: 'haiku' }), true);
  assert.deepEqual([thread('a1').real, store.runOf('a1')!.mode, store.runOf('a1')!.model], [{ runtime: 'claude', mode: 'full', model: 'haiku' }, 'full', 'haiku']);
  live!(ev2('a1', 15, 'ask', { ask: 'gate-every', kind: 'network', title: 'Reach example.org?' }));
  const gate = S().approvals.find((a) => a.gate)!;
  store.resolveApproval(gate.id, 'everywhere');
  assert.deepEqual(calls.splice(0), ['answer a1 gate-every everywhere']);
  live!(ev2('a1', 16, 'asked', { ask: 'gate-every' }));
  assert.ok(!S().approvals.some((a) => a.id === gate.id));
});

test('real agents: live events that arrive during a replay are kept, once', async () => {
  logs.set('a4', [ev2('a4', 1, 'you', { text: 'x' }), ev2('a4', 2, 'text', { msg: 'm', text: 'ab' }), ev2('a4', 3, 'text', { msg: 'm', text: 'cd' })]);
  listed = [...listed.filter((r) => r.id === 'a1' || r.id === 'a2'), { id: 'a4', agent: 'late', project: 'acme', space: 'acme-main', runtime: 'grok', mode: 'ask', title: 'Late', live: true }];
  let release!: () => void;
  hold = new Promise<void>((r) => { release = r; });
  const loading = store.loadAgents();
  await tick(); await tick();
  assert.ok(store.runOf('a4'), 'the thread exists while its log is read');
  live!(ev2('a4', 3, 'text', { msg: 'm', text: 'cd' }));   // in the log already
  live!(ev2('a4', 4, 'text', { msg: 'm', text: 'ef' }));
  live!(ev2('a4', 5, 'turn', { state: 'working' }));
  assert.equal(store.runOf('a4')!.items.length, 0, 'nothing is applied before the log');
  hold = null; release();
  await loading;
  const v = store.runOf('a4')!;
  assert.deepEqual(v.items.map((i) => [i.k, (i as { text?: string }).text]), [['you', 'x'], ['text', 'abcdef']]);
  assert.deepEqual([v.seq, thread('a4').status, thread('a4').runtime], [5, 'working', 'Grok']);
});

test('a workflow press that does not start is said at the card', async () => {
  const agents = (g.bakery as { agents: { answer: (...a: unknown[]) => Promise<{ ok: boolean; error?: string }> } }).agents;
  const was = agents.answer;
  agents.answer = async () => ({ ok: false, error: 'Not started: This space has changes. Commit them first.' });
  live!(ev2('a1', 40, 'ask', { ask: 'flow-x', kind: 'other', title: 'Start a workflow?', command: 'Sort\nthe fruit', flow: { build: 'codex', review: 'claude' } }));
  const ap = S().approvals.find((a) => a.flow)!;
  assert.equal(ap.flow!.text, 'Sort\nthe fruit');
  const errors: string[] = [];
  store.resolveApproval(ap.id, 'action:start', (e) => errors.push(e));
  await tick();
  assert.deepEqual(errors, ['Not started: This space has changes. Commit them first.']);
  agents.answer = was;
  live!(ev2('a1', 41, 'asked', { ask: 'flow-x' }));
});

test('real agents: an agent the list did not have asks for the list once; one that left the list goes', async () => {
  const before = lists;
  logs.set('a5', [ev2('a5', 1, 'you', { text: 'hi' })]);
  listed = [...listed, { id: 'a5', agent: 'new', project: 'acme', space: 'acme-main', runtime: 'omp', mode: 'ask', title: 'New', live: true }];
  live!(ev2('a5', 2, 'turn', { state: 'working' }));
  live!(ev2('a5', 3, 'turn', { state: 'idle' }));
  await tick(); await tick(); await tick();
  assert.equal(lists, before + 1);
  assert.deepEqual(store.runOf('a5')!.items.map((i) => i.k), ['you']);
  live!(ev2('a5', 4, 'turn', { state: 'working' }));
  assert.equal(thread('a5').status, 'working');
  live!(ev2('ghost', 1, 'turn', { state: 'working' }));
  live!(ev2('ghost', 2, 'turn', { state: 'idle' }));
  await tick(); await tick();
  assert.equal(lists, before + 2, 'one list for an unknown id, not one for each event');
  listed = listed.filter((r) => r.id !== 'a5');
  await store.loadAgents();
  assert.ok(!S().threads.some((t) => t.id === 'a5') && !store.runOf('a5'));
  assert.equal(store.deleteSession('a1'), true);
  assert.deepEqual(calls.splice(0), ['kill a1']);
  assert.ok(!S().threads.some((t) => t.id === 'a1') && !S().approvals.some((a) => a.thread === 'a1') && !store.runOf('a1'));
});

test('real agents: the demo feed never touches them, and a project that goes takes its agents', async () => {
  const a2 = thread('a2');
  const was = JSON.stringify([a2.status, a2.lines]);
  for (let i = 0; i < 300; i++) store.simStep(S(), Math.random);
  assert.equal(JSON.stringify([thread('a2').status, thread('a2').lines]), was);
  store.setRealProjects([]);
  assert.ok(!S().threads.some((t) => t.real) && !store.runOf('a2'));
  assert.ok(S().threads.length > 0 && S().threads.every((t) => S().spaces.some((x) => x.id === t.space)));
});

test('a message takes the engine\'s id when it is whole, and keeps it', () => {
  const v = empty();
  reduce(v, { t: 'agent.text', seq: 1, msg: 's2', text: 'Re', done: false });
  reduce(v, { t: 'agent.text', seq: 2, msg: 's2', mid: 'msg_1', text: 'd.', done: true });
  assert.deepEqual(v.items, [{ k: 'text', seq: 1, msg: 's2', text: 'Red.', done: true, mid: 'msg_1' }]);
});
