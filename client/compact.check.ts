// Compacting: each program's shape of Paseo's item shows and ends, the row's numbers, the ring's figure and the one button beside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compacting, empty, reduce } from './agent-run.ts';
import { compactions, giveText, offerOf, ringOf, sizes, splitRules } from './compact.ts';
import { chatEvents, newFeed } from './paseo-chat.ts';
import type { Entry } from './paseo-chat.ts';

const you = (at: number, text: string): Entry => ({ at, item: { type: 'user_message', text } }), says = (at: number, text: string): Entry => ({ at, item: { type: 'assistant_message', text } });
const comp = (at: number, status: string, more: object = {}): Entry => ({ at, item: { type: 'compaction', status, ...more } });
const view = () => { const v = empty(), f = newFeed(); let seq = 0; return { v, take: (e: Entry[], working: boolean) => { v.working = working; for (const x of chatEvents(f, e, working, '/p')) reduce(v, { ...x, seq: ++seq }); } }; };
const rows = (v: ReturnType<typeof empty>) => v.items.flatMap((i) => (i.k === 'compact' ? [[i.state, sizes(i.pre, i.post)]] : []));

// What Paseo 0.22.3 sends, per program: the start and the end are two entries of their own.
const SHAPES: Record<string, [object, object]> = {
  claude: [{}, { trigger: 'auto', preTokens: 182_000 }],
  codex: [{ trigger: 'manual' }, { trigger: 'manual' }],
  omp: [{ trigger: 'auto' }, {}],
  opencode: [{ trigger: 'auto' }, {}],
  pi: [{ trigger: 'manual' }, { trigger: 'manual' }],
};
for (const [program, [start, end]] of Object.entries(SHAPES)) test(`${program}: it says Compacting while it does, and one row when done`, () => {
  const { v, take } = view();
  take([you(1, 'go'), says(2, 'a'), comp(3, 'loading', start)], true);
  assert.equal(compacting(v), true);
  assert.deepEqual(rows(v), [['running', '']]);
  take([you(1, 'go'), says(2, 'a'), comp(3, 'loading', start), comp(4, 'completed', end)], true);
  assert.equal(compacting(v), false);
  assert.deepEqual(rows(v), [['done', '']], 'one row, not two');
});
test('the start may have left the window: the end alone still makes its row', () => {
  const { v, take } = view();
  take([comp(4, 'completed', { preTokens: 182_000, postTokens: 7_000 })], false);
  assert.deepEqual(rows(v), [['done', '182k to 7k tokens']]);
});
test('numbers: both or nothing', () => {
  assert.equal(sizes(182_300, 6_900), '182k to 7k tokens');
  assert.equal(sizes(182_300), ''); assert.equal(sizes(undefined, 7000), '');
});
test('a compaction that fails says so, and the chat goes on', () => {
  const state = (e: Entry[], working: boolean) => compactions(e, working).list.map((c) => c.state);
  assert.deepEqual(state([comp(1, 'loading'), says(2, 'went on')], true), ['failed'], 'claude leaves the start open');
  assert.deepEqual(state([comp(1, 'loading')], false), ['failed'], 'the turn ended and no end came');
  assert.deepEqual(state([comp(1, 'loading')], true), ['running']);
  assert.deepEqual(state([comp(1, 'loading'), comp(2, 'completed'), says(3, '[Error] Failed to compact context: too long')], false), ['failed'], 'omp and pi');
  assert.deepEqual(state([says(1, 'Failed to compact context: refused')], false), ['failed'], 'codex may say it with no start');
  const { v, take } = view();
  take([comp(1, 'loading'), says(2, 'Failed to compact context: no'), says(3, 'still here')], false);
  assert.deepEqual(rows(v), [['failed', '']]);
  assert.ok(v.items.some((i) => i.k === 'text' && i.text === 'still here'));
});
test('the desk\'s block of rules is a quiet row, and the owner\'s words after it stay theirs', () => {
  assert.deepEqual(splitRules(giveText(['Never push.']) + '\n\nnow add a button'), { rules: ['Never push.'], rest: 'now add a button' });
  assert.deepEqual(splitRules(giveText(['Never push.'], 'turn')), { rules: ['Never push.'], rest: '' });
  const { v, take } = view();
  take([you(1, giveText(['Never push.', 'Keep it short.']) + '\n\nnow add a button')], false);
  assert.deepEqual(v.items.map((i) => [i.k, i.k === 'rules' ? i.n : 'text' in i ? i.text : '']), [['rules', 2], ['you', 'now add a button']]);
});
test('the ring counts to where the chat compacts, and a small window counts its own', () => {
  const at = (ctx: number, max: number, program = 'codex') => ringOf({ ctx, max }, 200_000, program)!;
  assert.equal(at(100_000, 1_000_000).pct, 50);
  assert.equal(at(185_000, 1_000_000).level, 'crit');
  assert.match(at(100_000, 1_000_000).tip, /100000 \/ 200000 tokens, where it compacts · window 1000000/);
  assert.equal(at(155_000, 1_000_000, 'claude').level, 'warn', 'claude is given 33k more, so it compacts at 200k'); assert.equal(at(185_000, 1_000_000, 'claude').level, 'crit');
  assert.equal(ringOf({ ctx: 150_000, max: 333_000 }, 300_000, 'claude')!.pct, 50, 'claude at 300k in the window it is given');
  assert.equal(at(155_000, 200_000, 'claude').level, 'crit', 'a 200k window: claude compacts at 167k');
  assert.equal(at(155_000, 1_000_000).level, 'warn');
  assert.equal(at(100_000, 128_000).pct, 78);
  assert.doesNotMatch(at(100_000, 128_000).tip, /where it compacts/);
});
test('beside a red ring: Compact where the program can, else Go on fresh', () => {
  const o = { crit: true, can: true, fresh: true, busy: false, queued: false, running: false };
  assert.deepEqual(offerOf(o), { kind: 'compact', label: 'Compact' });
  assert.deepEqual(offerOf({ ...o, queued: true }), { kind: 'compact', label: 'after this turn', wait: true });
  assert.equal(offerOf({ ...o, running: true }), undefined);
  assert.equal(offerOf({ ...o, crit: false }), undefined);
  assert.deepEqual(offerOf({ ...o, can: false }), { kind: 'fresh', label: 'Go on fresh' });
  assert.equal(offerOf({ ...o, can: false, fresh: false }), undefined);
});
test('the Rules row is in the menu also with no rule yet, so the first can be written by hand; never on the phone', async () => {
  const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : any), apply: () => any, set: () => true });
  Object.assign(globalThis, { document: any });
  const { rulesRow } = await import('./rules-menu.ts');
  assert.deepEqual([rulesRow('c', 0, () => null)?.label, rulesRow('c', 0, () => null)?.note, rulesRow('c', 3, () => null)?.note], ['Rules', undefined, '3']);
  Object.assign(globalThis, { onPhone: true });
  assert.equal(rulesRow('c', 3, () => null), null);
  Object.assign(globalThis, { onPhone: false, document: undefined });
});
