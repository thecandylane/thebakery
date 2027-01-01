// node --test desk/took.check.ts: how long the thinking and the compactions of a chat took, from the one time Paseo gives an entry (that of its last piece).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatView, sofar, took } from './paseo-link.ts';
import { chatEvents, newFeed } from '../client/paseo-chat.ts';
import { compacting, empty, reduce } from '../client/agent-run.ts';
import { about } from '../client/compact.ts';

const T0 = Date.parse('2026-01-01T10:00:00Z');
const e = (seq: number, s: number, type: string, more: object = {}, turnId = 't1') => ({ seqStart: seq, seqEnd: seq, turnId, timestamp: new Date(T0 + s * 1000).toISOString(), item: { type, ...more } });
const shell = { callId: 'c', name: 'Bash', status: 'completed', detail: { type: 'shell', command: 'ls', output: '' } };
const view = (entries: any[], status = 'running', usage?: object) => chatView({ epoch: 'e', agent: { id: 'a', status, lastUsage: usage }, entries } as any);
const runOf = (c: any) => { const v = empty(); let n = 0; for (const x of [...(c.working ? [{ t: 'agent.turn', state: 'working' }] : []), ...chatEvents(newFeed(), c.entries, c.working)]) reduce(v, { ...x, seq: ++n }); return v; };

test('thinking counts from the end of what stood before it', () => {
  const l = [e(1, 0, 'user_message', { text: 'go' }, 't0'), e(2, 12, 'reasoning', { text: 'hm' }), e(3, 20, 'tool_call', shell), e(4, 95, 'reasoning', { text: 'so' }), e(5, 96, 'assistant_message', { text: 'done' })];
  assert.deepEqual(l.map((_, i) => took(l, i)), [undefined, 12000, undefined, 75000, undefined]);
  assert.deepEqual(runOf(view(l, 'idle')).items.flatMap((i) => (i.k === 'think' ? [i.ms] : [])), [12000, 75000], 'the rows keep it');
});
test('no time is made up: the entry before is not here, is of another turn, or has no time', () => {
  assert.equal(took([e(2, 12, 'reasoning')], 0), undefined);
  assert.equal(took([e(1, 0, 'assistant_message'), e(2, 9000, 'reasoning', {}, 't2')], 1), undefined);
  assert.equal(took([{ ...e(1, 0, 'user_message'), timestamp: '' }, e(2, 9, 'reasoning')], 1), undefined);
  assert.equal(took([e(1, 30, 'tool_call', shell), e(2, 9, 'reasoning')], 1), undefined, 'a tool that ended after it');
});
test('what runs now goes on from the right start, whenever the page is opened', () => {
  const at = T0 + 50_000, l = [e(1, 0, 'user_message', { text: 'go' }), e(2, 48, 'reasoning', { text: 'a long one' })];
  assert.equal(sofar(l, true, at), 50_000, 'its last piece came two seconds ago, it began fifty ago');
  assert.equal(sofar(l.slice(0, 1), true, at), 50_000, 'nothing came yet'); assert.equal(sofar(l, false, at), undefined);
  assert.equal(sofar([...l, e(3, 20, 'compaction', { status: 'loading' })], true, at), 30_000);
});
test('what Claude thought stands with the stretch it belongs to, and the one that runs now has its own', () => {
  const l = [e(1, 0, 'user_message', { text: 'go' }, 't0'), e(2, 12, 'reasoning', { text: 'hm' }), e(3, 20, 'tool_call', shell), e(4, 95, 'reasoning', { text: 'so' })], counts = [[-5, 9000], [12.2, 700], [60, 1000], [94, 2100]].map(([s, c]) => [T0 + s! * 1000, c!] as [number, number]);
  const on = chatView({ epoch: 'e', agent: { id: 'a', status: 'running' }, entries: l } as any, undefined, [], [], Infinity, counts), v = runOf(on); assert.equal(on.tokens, 3100);
  assert.deepEqual(v.items.flatMap((i) => (i.k === 'think' ? [i.tokens] : [])), [700, undefined], 'one that goes on has it in the line below');
  const over = (c: any) => chatView({ epoch: 'e', agent: { id: 'a', status: 'idle' }, entries: l } as any, undefined, [], [], Infinity, c), late = over(counts), feed = newFeed(), w = empty(); let n = 0;
  assert.equal(late.tokens, undefined); assert.notEqual(late.v, over(counts.slice(0, 3)).v, 'a new count is a new answer');
  for (const c of [over(counts.slice(0, 3)), late]) for (const x of chatEvents(feed, c.entries, false)) reduce(w, { ...x, seq: ++n });
  assert.deepEqual(w.items.flatMap((i) => (i.k === 'think' ? [[i.text, i.tokens]] : [])), [['hm', 700], ['so', 3100]], 'a count that comes last'); assert.equal(view(l).tokens, undefined);
  assert.deepEqual([undefined, 0, 640, 3140, 9960, 12_400].map(about), ['', '', '~640 tokens', '~3.1k tokens', '~10k tokens', '~12k tokens']);
});
test('a compaction: its time, and only the tokens its program told of', () => {
  const start = [e(1, 0, 'user_message', { text: 'go' }), e(2, 10, 'compaction', { status: 'loading' })], on = view(start, 'running', { contextWindowUsedTokens: 285_000, contextWindowMaxTokens: 400_000 });
  assert.equal(compacting(runOf(on)), true); assert.equal(on.usage?.ctx, 285_000);
  const over = runOf(view([...start, e(3, 58, 'compaction', { status: 'completed', preTokens: 285_000 })], 'idle')).items.find((i) => i.k === 'compact');
  assert.deepEqual([over?.k === 'compact' && over.state, over?.k === 'compact' && over.ms, over?.k === 'compact' && over.pre], ['done', 48000, 285_000]);
});
