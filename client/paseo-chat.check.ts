import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ITEMS, empty, going, notedEnd, prepend, reduce } from './agent-run.ts';
import { chatEvents, newFeed, olderEvents, toolOf } from './paseo-chat.ts';
import type { Entry } from './paseo-chat.ts';
import { NOTED, toldParts } from './told.ts';

const you = (at: number, text: string): Entry => ({ at, item: { type: 'user_message', text } }), says = (at: number, text: string): Entry => ({ at, item: { type: 'assistant_message', text } });
const sh = (at: number, id: string, status: string, output?: string): Entry => ({ at, item: { type: 'tool_call', callId: id, name: 'Bash', status, error: null, detail: { type: 'shell', command: 'npm test', output } } });
const view = () => { const v = empty(), f = newFeed(); let seq = 0; return { v, f, take: (e: Entry[], working: boolean) => { const evs = chatEvents(f, e, working, '/p'); for (const x of evs) reduce(v, { ...x, seq: ++seq }); return evs.length; } }; };

test('a chat read again and again is told once, and text only grows', () => {
  const { v, take } = view();
  take([you(1, 'fix it'), says(2, 'Loo')], true);
  take([you(1, 'fix it'), says(2, 'Looking'), sh(5, 'a', 'running')], true);
  assert.equal(take([you(1, 'fix it'), says(2, 'Looking'), sh(5, 'a', 'running')], true), 0, 'nothing new, nothing told');
  take([you(1, 'fix it'), says(2, 'Looking'), sh(5, 'a', 'completed', 'ok 3'), says(9, 'Done')], false);
  assert.deepEqual(v.items.map((i) => [i.k, 'text' in i ? i.text : i.k === 'tool' ? `${i.title} ${i.ok} ${i.output}` : '']), [['you', 'fix it'], ['text', 'Looking'], ['tool', 'npm test true ok 3'], ['text', 'Done']]);
  assert.ok(v.items.every((i) => i.k !== 'text' || i.done), 'no text is left open');
});
test('the oldest entries may leave the window without a trace', () => {
  const { v, take } = view();
  take([you(1, 'a'), says(2, 'b')], false); take([says(2, 'b'), says(3, 'c')], false);
  assert.equal(v.items.length, 3);
});
test('older pages stand before what the chat shows, in order, and nothing that comes later changes or drops one of their rows', () => {
  const { v, f, take } = view(), words = () => v.items.map((i) => ('text' in i ? i.text : i.k === 'plan' ? `plan ${i.items.map((x) => x.text)}` : i.k)), plan = (at: number, text: string): Entry => ({ at, item: { type: 'todo', items: [{ text, completed: false }] } });
  take([you(21, 'u21'), says(22, 'a22')], true);
  going(v, 'on its way', []);
  prepend(v, olderEvents([plan(11, 'old'), you(12, 'u12'), sh(13, 'lost', 'running'), says(14, 'a14'), { at: 15, item: { type: 'error', message: 'broke' } }]));
  prepend(v, olderEvents([you(1, 'u1'), says(2, 'a2'), { at: 3, item: { type: 'compaction', status: 'loading' } }]));
  const old = ['u1', 'a2', 'plan old', 'u12', 'tool', 'a14', '**Error:** broke'];
  assert.deepEqual(words(), [...old, 'u21', 'a22'], 'an error that ends a page is a line of the chat, and a compaction the page cuts off is not told as one that failed');
  assert.ok(!v.failed && v.items.every((i) => i.k !== 'text' || i.done || i.text === 'a22'), 'an older page says nothing of how the agent is now');
  take([you(21, 'u21'), says(22, 'a22, longer'), plan(23, 'new'), you(24, 'u24')], true);
  assert.deepEqual(words(), [...old, 'u21', 'a22, longer', 'plan new', 'u24'], 'the plan of now is a row of its own');
  const seqs = [...v.items, ...v.going!].map((i) => i.seq);
  assert.ok(new Set(seqs).size === seqs.length && v.items.every((i, n) => !n || v.items[n - 1]!.seq < i.seq) && v.items.slice(0, 7).every((i) => i.seq < 0), 'each row has a number of its own, those of older pages under zero');
  assert.ok(MAX_ITEMS > 20000 && f.seen.size, 'and a long chat can be loaded whole');
});
test('tools: a failure says why, an edit is a diff, an unknown tool keeps its input', () => {
  const { v, take } = view();
  take([{ at: 1, item: { type: 'tool_call', callId: 'x', name: 'Edit', status: 'completed', error: null, detail: { type: 'edit', filePath: '/p/a.ts', oldString: 'one\n', newString: 'two\n' } } },
    { at: 2, item: { type: 'tool_call', callId: 'y', name: 'Bash', status: 'failed', error: { message: 'exit 1' }, detail: { type: 'shell', command: 'x', output: 'out' } } }], false);
  const [a, b] = v.items as any[];
  assert.deepEqual(a.edits, [{ file: 'a.ts', diff: '-one\n+two' }]); assert.equal(b.ok, false); assert.equal(b.output, 'out\nexit 1');
  assert.deepEqual(toolOf({ name: 'mcp__x__y', detail: { type: 'unknown', input: { q: 1 }, output: null } }).input, { q: 1 });
});
test("the Bakery's own tools: the row says what was looked at, shown, asked or started, never the tool's raw name", () => {
  const row = (name: string, input: unknown) => { const { kind, title } = toolOf({ name, detail: { type: 'unknown', input, output: null } }); return `${kind} ${title}`; };
  assert.equal(row('mcp__paseo__bakery_look', {}), 'look Chats');
  assert.equal(row('bakery__bakery_look', { id: 'a' }), 'look Helper');
  assert.equal(row('bakery_show', { picture: '/tmp/x/shot.png' }), 'show shot.png');
  assert.equal(row('bakery_output', { file: 'made/tone.wav', text: 'A tone' }), 'output tone.wav');
  assert.equal(row('paseo.bakery_show', { page: 'https://example.com/' }), 'show https://example.com/');
  assert.equal(row('mcp__paseo__bakery_ask', { question: 'Which colour?\nMore' }), 'ask Which colour?');
  assert.equal(row('bakery_start', { text: 'Do it', title: 'Fruit' }), 'start Fruit');
  assert.equal(row('bakery_ask', null), 'ask Bakery');
  assert.equal(row('bakery_tell', { id: 'k1', text: 'and this' }), 'tell Helper');
  assert.equal(row('mcp__paseo__bakery_close', { id: 'k1' }), 'close Helper');
  assert.equal(toolOf({ name: 'bakery_tell', detail: { type: 'unknown', input: { id: 'k1' }, output: 'Told.' } }, '', { k1: 'Fruit' }).title, 'Fruit');
  assert.equal(toolOf({ name: 'bakery_close', detail: { type: 'unknown', input: { id: 'k1' }, output: 'It goes to the archive once its notes are saved\nChat: Pear' } }).title, 'Pear');
  assert.equal(toolOf({ name: 'bakery_tell', detail: { type: 'unknown', input: { id: 'k1' }, output: 'Too many messages between these chats, ask the owner' } }).title, 'Helper');
});

test('an old error does not mark a healthy agent as failed', () => {
  const { v, take } = view();
  take([{ at: 1, item: { type: 'error', message: 'lost' } }, says(2, 'back')], false); assert.ok(!v.failed);
  take([{ at: 1, item: { type: 'error', message: 'lost' } }, says(2, 'back'), { at: 3, item: { type: 'error', message: 'gone' } }], false); assert.equal(v.failed, true);
});

test('a kind of entry this does not know still shows, and a change of program is a line', () => {
  const f = newFeed(), l = chatEvents(f, [{ at: 1, item: { type: 'provider_switch', fromProvider: 'claude', toProvider: 'codex', toModel: 'm2' } }, { at: 2, item: { type: 'plugin', pluginId: 'p', kind: 'card', data: { a: 1 } } }, { at: 3, item: { type: 'new_thing', x: 1 } }], false);
  assert.deepEqual(l.filter((e) => e.t !== 'agent.result').map((e) => e.text ?? e.title), ['*claude to m2*', 'p card', 'new_thing']);
  assert.equal(chatEvents(f, [{ at: 3, item: { type: 'new_thing', x: 1 } }], false).length, 0, 'told once');
});

test('what a turn changed beside its edit tools is one card, told once; only the desk gives a diff, and never of a secret', () => {
  const { v, take } = view(), card = { type: 'turn_changes', turn: 'k1', shared: true, commits: [{ short: 'abc1234', subject: 'add d', files: [{ path: 'd.txt', plus: 1, minus: 0, src: '/live/turn?id=a&k=k1&path=d.txt&sha=abc' }] }],
    files: [{ path: 'a.txt', plus: 2, minus: 1, src: '/live/turn?id=a&k=k1&path=a.txt' }, { path: '.env', plus: 0, minus: 0, secret: true, src: '/live/turn?id=a&k=k1&path=.env' }, { path: 'x', plus: 1, minus: 0, src: 'https://elsewhere/x' }] };
  take([you(1, 'go'), { at: 5.5, item: card }], false);
  take([you(1, 'go'), { at: 5.5, item: card }, says(6, 'next')], false);
  const l = v.items.filter((i) => i.k === 'changes');
  assert.equal(l.length, 1);
  const it = l[0] as Extract<typeof l[0], { k: 'changes' }>;
  assert.equal(it.shared, true);
  assert.deepEqual(it.files.map((f) => [f.path, f.src ?? '']), [['a.txt', '/live/turn?id=a&k=k1&path=a.txt'], ['.env', ''], ['x', '']]);
  assert.equal(it.files[1]!.secret, true);
  assert.deepEqual(it.commits, [{ short: 'abc1234', subject: 'add d', files: [{ path: 'd.txt', plus: 1, minus: 0, src: '/live/turn?id=a&k=k1&path=d.txt&sha=abc' }] }]);
});

test('what other chats said is never the owner\'s bubble: each part has its chat, how it ended and its words, with their line breaks', () => {
  const { v, take } = view(), kid = (name: string, id: string, rest: string) => `From ${name} (${id}), another chat, not the owner:\n${rest}`;
  take([you(1, kid('First (a)', 'k-1', 'Finished.\nDone.\n\n- one\n- two') + '\n\n' + kid('Second', 'k-2', 'Failed: No plan') + '\n\n' + kid('Third', 'k-3', 'Done.\nBuilt it\nStopped 2 programs.') + '\n\n' + kid('Fourth', 'k-4', 'Its turn ended. It has not said it is done.\nHalf way')), you(2, kid('orc', 'o-1', 'Look at a.ts')), you(3, 'my own words'), you(4, 'I quote:\n' + kid('orc', 'o-1', 'x'))], false);
  assert.deepEqual(v.items.map((i) => (i.k === 'told' ? i.parts : i.k)), [
    [{ id: 'k-1', title: 'First (a)', ended: 'Finished', text: 'Done.\n\n- one\n- two' }, { id: 'k-2', title: 'Second', ended: 'Failed', text: 'No plan' }, { id: 'k-3', title: 'Third', ended: 'Done', text: 'Built it\nStopped 2 programs.' }, { id: 'k-4', title: 'Fourth', ended: '', text: 'Its turn ended. It has not said it is done.\nHalf way' }],
    [{ id: 'o-1', title: 'orc', ended: '', text: 'Look at a.ts' }], 'you', 'you']);
});
test('the line for the lead at the end of a report is never drawn, and one without it reads as before', () => {
  const kid = `From Kid (k-1), another chat, not the owner:\nDone.\nBuilt it`, both = `${kid}\n\nFrom Two (k-2), another chat, not the owner:\nStopped.`;
  for (const m of [kid, both]) assert.deepEqual(toldParts(`${m}\n\n${NOTED}`), toldParts(m));
  assert.equal(toldParts(both)[1]!.body, 'Stopped.');
});
test('a turn that another chat began and that ended in Noted ends there; nothing else does', () => {
  const kid = 'From Kid (k-1), another chat, not the owner:\nDone.', end = (l: Entry[], working = false) => { const { v, take } = view(); take(l, working); return notedEnd(v.items, v.items.findIndex((i) => i.k === 'told'), working); };
  const run = [you(1, kid), says(2, 'Let me look'), sh(3, 'a', 'completed', 'ok')];
  assert.equal(end([...run, says(4, 'Noted')]), 4); assert.equal(end([...run, says(4, 'Noted.\n')]), 4); assert.equal(end([...run, says(4, 'Noted'), you(5, 'and this')], true), 4);
  assert.equal(end([...run, says(4, 'Noted')], true), 0, 'it still runs'); assert.equal(end(run), 0);
  for (const words of ['Noted, but the build is broken', 'noted', 'Noted!']) assert.equal(end([...run, says(4, words)]), 0, words);
  assert.equal(end([...run, { at: 4, item: { type: 'error', message: 'No plan' } }, says(5, 'Noted')]), 0); assert.equal(end([you(1, kid), you(2, 'go'), says(3, 'Noted')]), 0);
  for (const more of [{ page: 'http://localhost:1/' }, { pics: [{ src: '/live/pic?a', name: 'a' }] }, { name: 'mcp__paseo__bakery_ask', detail: { type: 'unknown', input: { question: 'a' } } }, { detail: { type: 'write', filePath: 'a', content: 'x' } }]) assert.equal(end([you(1, kid), { at: 2, item: { ...sh(2, 'a', 'completed', 'ok').item, ...more } }, says(3, 'Noted')]), 0, JSON.stringify(more));
});
test('a message the engine keeps as a tool entry stands as what another chat said, once, not as a step of the agent', () => {
  const { v, take } = view(), e: Entry = { at: 3, item: { type: 'tool_call', callId: 'paseo-agent-message:m-1', name: 'agent_message', status: 'completed', error: null, agentMessage: { event: 'message', sender: { id: 'o-1', title: 'orc' }, text: 'The disk fills up.\nLook at it' }, detail: { type: 'plain_text', text: 'The disk fills up.\nLook at it', icon: 'bot' } } };
  take([you(1, 'go'), sh(2, 'a', 'running'), e], true); take([you(1, 'go'), sh(2, 'a', 'completed', 'ok'), e, says(4, 'On it')], false);
  assert.deepEqual(v.items.map((i) => (i.k === 'told' ? i.parts : i.k)), ['you', 'tool', [{ id: 'o-1', title: 'orc', ended: '', text: 'The disk fills up.\nLook at it' }], 'text']);
});
