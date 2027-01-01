// node --test desk/holds.check.ts: what a chat at work does, and what the machines say of it to the Agents window.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doing, holdsBook } from './holds.ts';

const T = '2026-12-29T10:00:00Z', user = { timestamp: T, item: { type: 'user_message', text: 'Go' } }, tool = (detail: object, more = {}) => ({ item: { type: 'tool_call', name: 'x', callId: '1', status: 'running', detail, ...more } });
const NONE = { tests: [], servers: [], browsers: [], branches: [] };

test('the last step or the last words say what it does, thinking does not', () => {
  assert.deepEqual(doing([user, tool({ type: 'read', filePath: '/p/a.ts' }), tool({ type: 'edit', filePath: '/p/b.ts' }), { item: { type: 'reasoning', text: 'hm' } }], '/p'), { kind: 'edit', title: 'b.ts', since: Date.parse(T) });
  assert.deepEqual(doing([{ item: { type: 'assistant_message', text: '\n## The **plan**\nMore' } }], '/p'), { kind: 'says', title: 'The plan', since: 0 });
  assert.equal(doing([user], '/p'), null);
  assert.equal(doing([tool({ type: 'read', filePath: '/p/a.ts' }), { item: { type: 'tool_call', agentMessage: { event: 'message' } } }], '/p')!.title, 'a.ts', 'what another chat said is not its work');
});

test('a command that still runs and the last move are told', async () => {
  const sub = (kind: string, state: string) => ({ kind, title: `${kind} ${state}`, state, at: 5 }), book = holdsBook({ ask: async () => null, tail: async () => ({ agent: { lastUsage: { contextWindowUsedTokens: 38, contextWindowMaxTokens: 100 } }, entries: [user, tool({ type: 'read', filePath: '/p/a.ts' })] }) });
  const n = await book.now([''], [{ id: 'a', host: '', working: false, cwd: '/', touched: 7, subs: [sub('shell', 'running'), sub('shell', 'done'), sub('agent', 'running')] }, { id: 'b', host: '', working: true, cwd: '/', touched: 8 }], () => 'here');
  assert.deepEqual([n.work, n.at, n.one], [{ a: [{ title: 'shell running', since: 5 }] }, { a: 7 }, undefined]);
  assert.deepEqual((await book.now([''], [{ id: 'a', host: '', working: false, cwd: '/p' }], () => 'here', 'a')).one, { id: 'a', last: [{ at: Date.parse(T), kind: 'you', title: 'Go' }, { at: 0, kind: 'read', title: 'a.ts' }], ctx: 38, max: 100 });
});

test('a slow machine holds nobody up, one that is away or older says nothing, and the mark changes only with what is said', async () => {
  let free = () => {}, asked = 0; const slow = new Promise<void>((r) => { free = r; });
  const book = holdsBook({ wait: 30, tail: async (id) => { asked++; if (id === 'bad') throw new Error('gone'); return { entries: [tool({ type: 'shell', command: 'npm test' })] }; }, ask: async (h) => { if (h === 'slow') await slow; return h === 'old' ? null : { ...NONE, browsers: [{ chat: h, key: '1 x', name: 'chrome', since: 1 }] }; } });
  const chats = [{ id: 'a', host: '', working: true, cwd: '/p' }, { id: 'idle', host: '', working: false, cwd: '/p' }, { id: 'bad', host: '', working: true, cwd: '/p' }, { id: 'far', host: 'away', working: true, cwd: '/p' }], now = (hosts = ['', 'old', 'slow']) => book.now(hosts, chats, (h) => h || 'here');
  const one = await now(); assert.deepEqual(Object.keys(one.hosts), ['here']); assert.deepEqual(one.does, { a: { kind: 'run', title: 'npm test', since: 0 } }); assert.equal(asked, 2);
  assert.equal((await now()).v, one.v);
  free(); await slow; await new Promise((r) => setTimeout(r, 5)); const two = await now(); assert.deepEqual(Object.keys(two.hosts), ['here', 'slow']); assert.notEqual(two.v, one.v);
  assert.deepEqual(Object.keys((await now(['old'])).hosts), [], 'a machine that went away');
});
