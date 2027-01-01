// node --test desk/answered.check.ts: a card another chat answered leaves one line, a message ends a question only where the chat went on, Bakery's own cards stay the owner's, and no push goes out for one that is over.
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { agentMessages, answeredBook, chatNow, KEEP, ownerOnly } from './answered.ts';
import type { Chat, Row } from './answered.ts';
import { note } from './engine/server/note.ts';
import { TOOL_LIST } from './engine/server/tools.ts';
import { chatView } from './paseo-link.ts';
import { phonePush } from './phone-push.ts';
// @ts-expect-error: a plain module of the app, no types
import { TOOL_NAMES } from '../app/baker-tools.mjs';

// as Paseo 0.22.3 keeps them (agent-messages/envelope.js)
const wrote = (at: number, id: string, text: string) => ({ at, item: { type: 'tool_call', callId: `paseo-agent-message:${at}`, name: 'agent_message', status: 'completed', agentMessage: { event: 'message', sender: { id, title: id }, text }, detail: { type: 'plain_text', text, icon: 'bot' } } });
const notice = (at: number, name: string) => ({ at, item: { type: 'tool_call', callId: `paseo-agent-message:${at}`, name, status: 'completed', detail: { type: 'plain_text', label: 'x', text: 'finished' } } });
const you = (at: number, text: string) => ({ at, item: { type: 'user_message', text } });
const says = (at: number, text = 'on it') => ({ at, item: { type: 'assistant_message', text } });
const responds = (at: number, requestId: string, response: object, more = {}) => ({ at, item: { type: 'tool_call', name: 'mcp__paseo__respond_to_permission', status: 'completed', detail: { type: 'unknown', input: { agentId: 'kid', requestId, response } }, ...more } });
const picked = (v: string) => ({ behavior: 'allow', updatedInput: { answers: { Ship: v, 'Which ship?': v } } });
let clock = 0;
const chat = (id: string, asks: Chat['asks'], entries: Chat['entries'] = [], more: Partial<Chat> = {}): Chat => ({ id, title: id, epoch: 'e', start: ++clock, working: true, asks, entries, ...more });
const lines = (b: ReturnType<typeof answeredBook>, now?: number) => b.quiet(now).map((r) => r.line);
const SHIP = 'Take the updated ship-8', q = { id: 'q1' }, later = { id: 'q1', later: true }, orc = chat('orc', []);

test('1 answered on the card: the card is gone at once, and the line names the chat whose call it was', () => {
  const b = answeredBook();
  b.look([chat('kid', [q], [you(1, 'go')])]);
  assert.deepEqual(b.shown([q]), [q]);
  b.look([chat('kid', [], [you(1, 'go')])], [chat('orc', [], [responds(9, 'q1', picked(SHIP))])]);
  assert.deepEqual(b.shown([q]), [], 'a list that is seconds old does not bring it back');
  const [r] = b.quiet();
  assert.deepEqual([r!.line, r!.by, r!.name, r!.chat], [`Answered by orc: ${SHIP}`, 'orc', 'orc', 'kid']);
});

test('1 a call that failed, or was for another question, is nobody\'s answer; one nobody can name is "another agent", never the owner', () => {
  const b = answeredBook();
  b.look([chat('kid', [q], [you(1, 'go')])]);
  b.look([chat('kid', [], [you(1, 'go'), says(2)])], [chat('orc', [], [responds(9, 'q1', picked('x'), { status: 'failed' }), responds(10, 'q12', picked('y'))])]);
  assert.deepEqual(lines(b), ['Answered by another agent']);
});

test('1 the owner\'s own answer leaves no line, also one written in the chat; an answer that did not go counts for nothing', () => {
  const own = answeredBook();
  own.look([chat('kid', [q])]); own.ownerSaid('q1'); own.look([chat('kid', [], [says(2)])]);
  assert.deepEqual(lines(own), []);
  const words = answeredBook();
  words.look([chat('kid', [q])]); words.look([chat('kid', [], [you(2, 'the second one'), says(3)])]);
  assert.deepEqual(lines(words), []);
  const back = answeredBook();
  back.look([chat('kid', [q])]); back.ownerSaid('q1')(); back.look([chat('kid', [])], [chat('orc', [], [responds(1, 'q1', { behavior: 'deny' })])]);
  assert.deepEqual(lines(back), ['Answered by orc: Deny']);
});

test('1 an older read never takes a new card away, and one the engine has again comes back', () => {
  const b = answeredBook(), old = chat('kid', [], [says(5)]);
  b.look([chat('kid', [q], [says(5)])]); b.look([old]);
  assert.deepEqual([b.shown([q]).length, lines(b)], [1, []]);
  b.look([chat('kid', [], [says(5), says(6)])]); assert.equal(b.shown([q]).length, 0);
  b.look([chat('kid', [q], [says(5), says(6)])]);
  assert.deepEqual([b.shown([q]).length, lines(b)], [1, []]);
});

test('2 a message ends a question that holds nothing up, once the chat went on, and only that kind is closed in the engine', () => {
  const closed: string[] = [], b = answeredBook({ close: (c, a) => closed.push(`${c} ${a}`) }), l = [you(1, 'go'), wrote(2, 'orc', SHIP)];
  b.look([chat('kid', [later], [you(1, 'go')])]);
  b.look([chat('kid', [later], [...l, says(3)])]);
  assert.deepEqual([b.shown([later]), lines(b), closed], [[], [`Answered by orc: ${SHIP}`], ['kid q1']]);
  b.look([chat('kid', [later], [...l, says(3), says(4)])]);
  assert.deepEqual([b.shown([later]), closed.length, lines(b).length], [[], 1, 1], 'still hidden where it stands');
});

test('2 a request that holds its turn stays while that turn runs, whatever its other tools write; when the turn is over it is hidden and left in the engine', () => {
  const closed: string[] = [], b = answeredBook({ close: (_c, a) => closed.push(a) }), l = [wrote(2, 'orc', SHIP), says(3)];
  b.look([chat('kid', [q])]); b.look([chat('kid', [q], l)]);
  assert.deepEqual([b.shown([q]).length, lines(b), b.wrote('kid', 'q1')], [1, [], `orc wrote: ${SHIP}`]);
  b.look([chat('kid', [q], l, { working: false })]);
  assert.deepEqual([b.shown([q]).length, lines(b), closed], [0, [`Answered by orc: ${SHIP}`], []]);
});

test('2 the report of a helper, or a notice of the engine, does not end what its lead asked the owner', () => {
  const b = answeredBook(), kid = chat('kid', []), of = { ...kid, lead: 'boss' };
  b.look([chat('boss', [later])], [of]);
  b.look([chat('boss', [later], [wrote(2, 'kid', 'Done.'), says(3)])], [of]);
  assert.deepEqual([b.shown([later]).length, lines(b)], [1, []]);
  const gone = answeredBook(); gone.look([chat('boss', [later])], [of]); gone.look([chat('boss', [], [wrote(2, 'kid', 'Done.'), says(3)])], [of]);
  assert.deepEqual(lines(gone), ['Answered by another agent'], 'nor is it the answer when the card is gone');
  b.look([chat('boss', [later], [notice(2, 'agent_finished'), says(3)])], [of]);
  assert.equal(b.shown([later]).length, 1);
});

test('3 written to, not gone on yet: the card stays with who wrote', () => {
  const b = answeredBook();
  b.look([chat('kid', [later])]); b.look([chat('kid', [later], [wrote(2, 'orc', SHIP)])]);
  assert.deepEqual([b.shown([later]).length, b.wrote('kid', 'q1'), lines(b)], [1, `orc wrote: ${SHIP}`, []]);
  assert.equal(b.wrote('kid', 'q2'), '');
});

test('3 what bakery_tell sends is another chat too, never the owner', () => {
  const b = answeredBook(), told = you(2, `From orc (a-1), another chat, not the owner:\n${SHIP}`);
  b.look([chat('kid', [later])]); b.look([chat('kid', [later], [told])]);
  assert.equal(b.wrote('kid', 'q1'), `orc wrote: ${SHIP}`);
  b.look([chat('kid', [], [told, says(3)])]);
  assert.deepEqual(b.quiet().map((r) => [r.line, r.by]), [[`Answered by orc: ${SHIP}`, 'a-1']]);
});

test('3 several reports in one message are several chats: the one that is no helper of this chat counts, and none is the owner', () => {
  const b = answeredBook(), both = you(2, `From orc (a-1), another chat, not the owner:\n${SHIP}\n\nFrom Little (kid-2), another chat, not the owner:\nFinished.\nDone`);
  assert.deepEqual(agentMessages(both.item), [{ id: 'a-1', title: 'orc', body: SHIP }, { id: 'kid-2', title: 'Little', body: 'Finished.\nDone' }]);
  const all = (c: ReturnType<typeof chat>) => [c, { ...chat('kid-2', []), title: 'Little', lead: 'kid' }];
  b.look([chat('kid', [later])], all(chat('kid', [later]))); b.look([chat('kid', [], [both, says(3)])], all(chat('kid', [])));
  assert.deepEqual(b.quiet().map((r) => [r.line, r.by]), [[`Answered by orc: ${SHIP}`, 'a-1']]);
});

test('3 a notice of the engine is not the chat going on', () => {
  const b = answeredBook(), l = [wrote(2, 'orc', SHIP), notice(3, 'heartbeat')];
  b.look([chat('kid', [later])]); b.look([chat('kid', [later], l)]);
  assert.deepEqual([b.shown([later]).length, lines(b)], [1, []]);
  assert.deepEqual(agentMessages(notice(3, 'heartbeat').item), []); assert.deepEqual(agentMessages({ type: 'user_message', text: 'the owner\'s own words' }), []);
});

test('5 Needs You has the line for ten minutes, or until the x; the chat keeps it, also after a new start of the desk', () => {
  let kept: Row[] = [];
  const b = answeredBook({ save: (r) => { kept = structuredClone(r); } });
  b.look([chat('kid', [q], [you(4, 'go')])]); b.look([chat('kid', [], [you(4, 'go')])], [chat('orc', [], [responds(9, 'q1', picked(SHIP))])], 1000);
  assert.deepEqual([lines(b, 1000 + KEEP - 1).length, lines(b, 1000 + KEEP).length], [1, 0]);
  b.shut('q1'); assert.equal(lines(b, 1001).length, 0);
  const again = answeredBook({ rows: kept });
  assert.equal(again.quiet(1001).length, 0);
  assert.deepEqual([again.entries('kid', 'e')[0]!.item.line, again.entries('kid', 'other'), again.entries('orc', 'e')], [`Answered by orc: ${SHIP}`, [], []]);
  const v = chatView({ epoch: 'e', agent: { id: 'kid' }, entries: [{ seqStart: 4, item: { type: 'user_message', text: 'go' } }, { seqStart: 5, item: { type: 'assistant_message', text: 'on' } }] }, undefined, [], again.entries('kid', 'e'));
  assert.deepEqual(v.entries.map((e) => e.item.type), ['user_message', 'answered', 'assistant_message'], 'where the card stood');
  // the chat in two pages: every line and turn card stands on exactly one of them
  const at = (n: number) => ({ seqStart: n, seqEnd: n, item: { type: 'assistant_message', text: String(n) } }), marks = [2, 5, 6, 9].map((n) => ({ at: n + 0.6, item: { type: 'answered', id: `q${n}` } })), turns = [2, 5, 6, 9].map((after) => ({ k: `t${after}`, epoch: 'e', after, shared: false, files: [], commits: [] })) as any[];
  const page = (l: number[], hasOlder: boolean, before?: number) => chatView({ epoch: 'e', agent: { id: 'kid' }, hasOlder, entries: l.map(at) }, undefined, turns, marks, before).entries.map((e) => e.item.text ?? e.item.id ?? e.item.turn);
  assert.deepEqual([page([1, 2, 3, 4, 5], false, 6), page([6, 7, 8, 9], true)], [['1', '2', 't2', 'q2', '3', '4', '5', 't5', 'q5'], ['6', 't6', 'q6', '7', '8', '9', 't9', 'q9']]);
  assert.deepEqual(page([4, 5], true, 6), ['4', '5', 't5', 'q5'], 'a page in the middle has only its own');
});

test('5 no push goes out for a question that is over', async () => {
  const data = mkdtempSync(join(tmpdir(), 'desk-answered-')), b = answeredBook(), to = createECDH('prime256v1'); to.generateKeys();
  const kid = (asks: { id: string }[]) => [{ id: 'kid', asks: b.shown(asks) }], run = async (over: boolean) => {
    let t = 1e6, agents = kid([]), sent = 0;
    const p = phonePush({ data, phones: () => ['p'], now: () => t, state: async () => ({ agents }), fetch: (async () => { sent++; return new Response('', { status: 201 }); }) as unknown as typeof fetch });
    await p.own.post!('p', { op: 'on', sub: { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: to.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } } });
    await p.tick(); p.front(true); b.look([chat('kid', [q])]); agents = kid([q]); await p.tick();   // the owner is at the desk: it is due when they left
    if (over) b.look([chat('kid', [])], [chat('orc', [], [responds(1, 'q1', picked(SHIP))])]);
    agents = kid([q]); t += 200000; await p.tick();
    return sent;
  };
  try { assert.equal(await run(false), 1); assert.equal(await run(true), 0); } finally { rmSync(data, { recursive: true, force: true }); }
});

test('6 Bakery\'s own cards are the owner\'s alone: no message ends one, and no tool of a chat or of the Baker answers one', () => {
  const b = answeredBook(), own = [{ id: 'ask-1' }, { id: 'gate-1' }];
  b.look([chat('kid', own)]); b.look([chat('kid', own, [wrote(2, 'orc', 'Yes'), says(3)], { working: false })]);
  assert.deepEqual([b.shown(own), lines(b), b.wrote('kid', 'ask-1')], [own, [], '']);
  b.look([chat('kid', [], [says(4)])], [chat('orc', [], [responds(9, 'ask-1', picked('Yes'))])]);
  assert.deepEqual([b.shown(own), lines(b)], [own, []]);
  assert.ok(ownerOnly('gate-1') && ownerOnly('ask-1') && ownerOnly('flow-1') && !ownerOnly('permission-1'));
  for (const n of [...TOOL_LIST.map((t) => t.name), ...TOOL_NAMES]) assert.doesNotMatch(n, /answer|approve|permission|respond|decide/i);
});

test('the chats that are read: those with a card, and the others only when one is gone and it was not the owner', async () => {
  const b = answeredBook(), read: string[] = [], now: Record<string, Chat> = { kid: chat('kid', [q]), orc };
  const go = (asks: { id: string }[]) => b.watch([{ id: 'kid', title: 'kid', asks }, { id: 'orc', title: 'orc', asks: [] }], async (id) => { read.push(id); if (!now[id]) throw new Error('away'); return { ...now[id]!, start: ++clock }; });
  await go([q]); assert.deepEqual(read.splice(0), ['kid']);
  const was = now.kid!; delete now.kid; await go([]); assert.deepEqual([read.splice(0), b.shown([q]).length], [['kid'], 1], 'a chat that cannot be read keeps its card');
  now.kid = { ...was, asks: [] }; now.orc = chat('orc', [], [responds(1, 'q1', picked(SHIP))]);
  await go([]); assert.deepEqual([read.splice(0), lines(b)], [['kid', 'orc'], [`Answered by orc: ${SHIP}`]]);
  await go([]); assert.deepEqual(read, []);
});

test('one read of Paseo: which question holds nothing up', () => {
  const c = chatNow({ epoch: 'e', agent: { id: 'a', status: 'running', pendingPermissions: [{ id: 'p1', name: 'request_user_input_async' }, { id: 'p2', name: 'Bash' }] }, entries: [{ seqStart: 7, item: { type: 'reasoning' } }] }, 5);
  assert.deepEqual([c.asks, c.entries[0]!.at, c.working, c.start], [[{ id: 'p1', later: true }, { id: 'p2' }], 7, true, 5]);
});

test('a workflow card is the owner\'s alone: pressed or taken back, it is not answered by another agent', () => {
  const b = answeredBook(), flow = [{ id: 'flow-1' }];
  b.look([chat('kid', flow, [you(1, 'go')])]);
  b.look([chat('kid', [], [you(1, 'go'), says(2)])], [chat('orc', [], [responds(9, 'flow-1', picked('Start'))])]);
  assert.deepEqual([b.shown(flow), lines(b)], [flow, []]);
});

test('7 the note every chat gets says where to answer', () => { assert.match(note('shop', 'mini'), /Answer another chat's question on its card, not with a message\./); });

test('4 the owner answered by another machine\'s door: no line, whether that is told before the card goes or after; a line that names an agent stays', () => {
  const before = answeredBook(); before.look([chat('kid', [q])]); before.mine('q1'); before.look([chat('kid', [], [says(2)])]); assert.deepEqual(lines(before), []);
  let kept: Row[] = []; const after = answeredBook({ save: (r) => { kept = [...r]; } }); after.look([chat('kid', [q])]); after.look([chat('kid', [], [says(2)])]); assert.deepEqual([lines(after), kept.length], [['Answered by another agent'], 1]); after.mine('q1'); assert.deepEqual([lines(after), kept, after.shown([q])], [[], [], []], 'and the card does not come back');
  after.look([chat('kid', [], [says(2), says(3)])]); assert.deepEqual(lines(after), []);
  const named = answeredBook(); named.look([chat('kid', [q])]); named.look([chat('kid', [])], [chat('orc', [], [responds(9, 'q1', picked(SHIP))])]); named.mine('q1'); assert.deepEqual(lines(named), [`Answered by orc: ${SHIP}`]);
});
