// The desk's side of compaction, with Paseo stood in for: one press, one /compact; the rules go back once after a compaction and never after a plain turn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARK, splitRules } from '../client/compact.ts';
import { compactDesk } from './compact-desk.ts';
import { smallJob } from './compact-on.ts';
import type { Look } from './compact-desk.ts';
import { addOwn, heard, takeOff } from './rules.ts';
import type { Book } from './rules.ts';

function paseo(book: Book = {}) {
  const chat: Look = { id: 'c', host: '', provider: 'claude', model: 'm', cwd: '/p', working: false, asks: 0, updated: '1', ctx: 10_000, max: 1_000_000 };
  const entries: { at: number; item: any }[] = [], sent: { text: string; how: string; mid: string }[] = [], queue: { id: string; text: string }[] = [], prompts: string[] = [];
  let reads = 0, at = 0, n = 0, now = 1000, answer = '{"add":[],"remove":[]}';
  const add = (item: any) => { entries.push({ at: ++at, item }); chat.updated = String(at + 1); };
  const keeper = compactDesk({
    now: () => now, nid: () => `n${++n}`, chats: async () => [{ ...chat }], chat: async () => ({ ...chat }), read: async () => { reads++; return { epoch: 'e', entries: [...entries] }; },
    queue: async () => [...queue], send: async (_id, _host, text, mid, how) => { sent.push({ text, mid, how }); if (how === 'queue' && chat.working) queue.push({ id: mid, text }); else add({ type: 'user_message', text, messageId: mid }); },
    pick: async (_c, prompt) => { prompts.push(prompt); return answer; }, compactAt: () => 200_000, save: async () => {},
  }, book);
  const compacted = () => { add({ type: 'compaction', status: 'loading' }); add({ type: 'compaction', status: 'completed' }); };
  return { reads: () => reads, chat, keeper, book, sent, queue, prompts, add, compacted, wait: (ms: number) => { now += ms; }, says: (a: string) => { answer = a; } };
}
const rules = (p: ReturnType<typeof paseo>) => p.sent.filter((s) => s.text.startsWith(MARK));

test('two presses send one /compact, queued behind the turn', async () => {
  const p = paseo(); p.chat.working = true;
  const [a, b] = await Promise.all([p.keeper.press('c'), p.keeper.press('c')]);
  assert.deepEqual(p.sent.map((s) => [s.text, s.how]), [['/compact', 'queue']]);
  assert.deepEqual([a, b], [{}, { wait: true }]);
  assert.deepEqual(await p.keeper.press('c'), { wait: true }, 'it waits in the queue');
  p.queue.length = 0; p.add({ type: 'user_message', text: '/compact', messageId: p.sent[0]!.mid }); p.add({ type: 'compaction', status: 'loading' });
  assert.deepEqual(await p.keeper.press('c'), { wait: true }, 'it runs');
  p.add({ type: 'compaction', status: 'completed' }); p.chat.working = false;
  await p.keeper.press('c');
  assert.equal(p.sent.length, 2, 'once it is done, the button works again');
});
test('the list goes ahead of the next message once after a compaction, and not after a plain turn', async () => {
  const p = paseo(); addOwn(p.book, 'c', 'Never push to main.');
  await p.keeper.once();
  p.add({ type: 'assistant_message', text: 'done' }); await p.keeper.once();
  assert.equal((await p.keeper.give('c')).text, '', 'a plain turn');
  p.compacted(); await p.keeper.once();
  const given = await p.keeper.give('c');
  assert.ok(given.text.startsWith(MARK) && given.text.includes('- Never push to main.'));
  assert.equal((await p.keeper.give('c')).text, '', 'once');
  await given.back();
  assert.notEqual((await p.keeper.give('c')).text, '', 'the message did not go: still due');
  await p.keeper.once();
  assert.equal(p.sent.length, 0, 'the desk starts no turn');
});
test('a turn that goes on after a compaction gets the list into it, once, and never past a waiting card', async () => {
  const p = paseo(); addOwn(p.book, 'c', 'Never push to main.'); p.chat.working = true;
  await p.keeper.once();
  p.compacted(); await p.keeper.once();
  assert.equal(rules(p).length, 0, 'it has not gone on yet');
  p.chat.asks = 1; p.add({ type: 'assistant_message', text: 'on' }); await p.keeper.once();
  assert.equal(rules(p).length, 0);
  p.chat.asks = 0; await p.keeper.once(); await p.keeper.once();
  assert.deepEqual(rules(p).map((s) => s.how), ['steer']);
});
test('a chat with no rules: nothing is sent and no job runs', async () => {
  const p = paseo(); await p.keeper.press('c'); p.compacted(); await p.keeper.once();
  assert.equal((await p.keeper.give('c')).text, '');
  assert.deepEqual([p.prompts.length, rules(p).length], [0, 0]);
});
test('the job runs before the compaction asked for, and a rule taken off stays off', async () => {
  const p = paseo(); heard(p.book, 'c', 'm1', 'Fix it. Never push to main.', 1);
  p.says('{"add":[{"message":"m1","sentence":"Never push to main."}],"remove":[]}');
  await p.keeper.press('c'); await p.keeper.picking('c');
  assert.equal(p.prompts.length, 1);
  assert.deepEqual(p.book.c!.rules.map((r) => r.text), ['Never push to main.']);
  takeOff(p.book, 'c', p.book.c!.rules[0]!.n, 2);
  p.compacted(); await p.keeper.once();
  assert.equal((await p.keeper.give('c')).text, '');
});
test('a list that is due and sits idle is not read every look: only when the chat moved, or while it works', async () => {
  const p = paseo(); addOwn(p.book, 'c', 'Never push to main.');
  await p.keeper.once(); p.compacted(); await p.keeper.once();
  const had = p.reads();
  await p.keeper.once(); await p.keeper.once(); await p.keeper.once();
  assert.equal(p.reads() - had, 0, 'idle and due');
  p.chat.working = true; await p.keeper.once(); await p.keeper.once();
  assert.ok(p.reads() - had >= 2, 'while it works');
});
test('Go on fresh takes the list along word for word, reads what was not read yet, and what was taken off stays off', async () => {
  const p = paseo(); heard(p.book, 'c', 'm1', 'Never push to main. Keep it short.', 1); addOwn(p.book, 'c', 'Ask me before deleting.');
  p.says('{"add":[{"message":"m1","sentence":"Never push to main."},{"message":"m1","sentence":"Keep it short."}],"remove":[]}');
  await p.keeper.press('c'); await p.keeper.picking('c');
  takeOff(p.book, 'c', p.book.c!.rules.find((r) => r.text === 'Keep it short.')!.n, 5);
  heard(p.book, 'c', 'm2', 'Answer in French.', 6); p.says('{"add":[{"message":"m2","sentence":"Answer in French."}],"remove":[]}');
  const told = await p.keeper.fresh('c', 'new');
  const want = ['Ask me before deleting.', 'Never push to main.', 'Answer in French.'];
  assert.deepEqual(splitRules(told)!.rules.sort(), [...want].sort());
  assert.deepEqual(p.book.new!.rules.map((r) => r.text).sort(), [...want].sort());
  assert.deepEqual(p.book.new!.off.map((o) => o.text), ['Keep it short.']);
  assert.equal((await p.keeper.give('new')).text, '', 'told at its start, not again');
  assert.equal(await p.keeper.fresh('nobody', 'n2'), '');
});

// The Small jobs model reads the owner's own messages. An outside one is asked in the sealed room or not at all, and never started in the project's folder.
test('an outside Small jobs model never runs in the project’s folder', async () => {
  const chat: Look = { id: 'c', host: '', provider: 'claude', model: 'opus', cwd: '/p', working: false, asks: 0, updated: '1' };
  const kinds = async () => [{ runtime: 'omp', models: ['openrouter/x/y'], modes: [] }, { runtime: 'claude', models: ['haiku'], modes: ['default'] }] as any;
  const run = async (room: () => Promise<{ outside: boolean; said: string; why: string }>, small = 'omp/openrouter/x/y') => {
    const started: string[] = [], asked: string[] = [];
    const said = await smallJob(chat, 'p', { small, out: {} }, 10, { programs: kinds, room: (_h, cwd, program) => { asked.push(cwd + ' ' + program); return room(); }, start: async (_c, _p, to) => { started.push(to.runtime + '/' + to.model); return 'in folder'; } });
    return { said, started, asked };
  };
  assert.deepEqual(await run(async () => ({ outside: true, said: 'from the room', why: '' })), { said: 'from the room', started: [], asked: ['/p omp/openrouter/x/y'] });
  assert.deepEqual((await run(async () => ({ outside: true, said: '', why: 'Outside models are off for this project' }))).started, ['claude/opus'], 'off: the chat’s own program');
  assert.deepEqual((await run(async () => { throw new Error('no plugin'); })).started, ['claude/opus'], 'the engine cannot be asked');
  assert.deepEqual((await run(async () => ({ outside: false, said: '', why: '' }))).started, ['omp/openrouter/x/y'], 'the owner’s own sign-in through Oh My Pi');
  const own = await run(async () => { throw new Error('not asked'); }, 'claude/haiku');
  assert.deepEqual([own.started, own.asked], [['claude/haiku'], []]);
});
