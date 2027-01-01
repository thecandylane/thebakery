// A chat another chat started is archived only when every rule holds, and only once a remember that ended well is seen in a chat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AGE, noNews, askText, DAY, leadText, MARK, mayRetire, remembered, retirer, savedEarlier, whenOf } from './retire.ts';
import { phonePush } from './phone-push.ts';
import type { Book, Chat, Item } from './retire.ts';
import { NOTED } from '../client/told.ts';

const now = 10 * DAY;
const none = new Set<string>();
const chat = (id: string, o: Partial<Chat> = {}): Chat => ({ id, project: 'bakery', lead: 'lead', touched: now - AGE['2h'] - 1, ...o });
const user = (text: string): Item => ({ type: 'user_message', text });
const say = (text: string): Item => ({ type: 'assistant_message', text });
const tool = (name: string, o: Partial<Item> = {}): Item => ({ type: 'tool_call', name, status: 'completed', ...o });
const note = (text: string) => say(`${MARK}\n${text}\n${MARK}`);

// A desk of toys. answer: what a chat does with the message the desk sends it.
function desk(chats: Chat[], logs: Record<string, Item[]>, answer: Record<string, (text: string) => Item[]> = {}) {
  const t = { at: now, age: AGE['2h'], chats, logs, sent: [] as [string, string][], gone: [] as string[], cleared: [] as string[], open: new Set<string>(), runs: new Set<string>(), busy: new Set<string>(), brain: true, probes: 0, reads: [] as string[], book: {} as Book };
  const it = retirer({
    age: async () => t.age, list: async () => t.chats, open: () => t.open, runs: () => t.runs,
    chat: async (id) => { t.reads.push(id); return t.logs[id] ?? []; },
    idle: async (id) => !t.busy.has(id),
    still: async () => true,
    send: async (id, text) => { t.sent.push([id, text]); t.logs[id] = [...(t.logs[id] ?? []), user(text), ...(answer[id]?.(text) ?? [])]; },
    archive: async (id) => { t.gone.push(id); t.chats = t.chats.filter((c) => c.id !== id); },
    clear: async (id) => { t.cleared.push(id); },
    save: async () => {}, brain: async () => { t.probes++; return t.brain; },
  }, t.book, () => t.at);
  const run = async (n = 3) => { for (let i = 0; i < n; i++) await it.once(); };
  return { t, it, run };
}
const lead = chat('lead', { lead: '' });

test('each rule keeps a chat where it is', () => {
  const may = (o: Partial<Chat>, open = none, runs = none, more: Chat[] = []) => mayRetire(chat('kid', o), [lead, ...more], now, AGE['2h'], open, runs);
  assert.equal(may({}), true);
  assert.equal(may({ lead: '' }), false, 'the owner started it');
  assert.equal(may({}, new Set(['kid'])), false, 'it stands in a pane');
  assert.equal(may({}, none, new Set(['kid'])), false, 'a workflow run’s');
  assert.equal(may({ working: true }), false);
  assert.equal(may({ failed: true }), false);
  assert.equal(may({ attention: { reason: 'error' } }), false);
  assert.equal(may({ asks: [{}] }), false, 'it waits for a person');
  assert.equal(may({ subs: [{ state: 'running' }] }), false, 'a command or subagent at work');
  assert.equal(may({ touched: now - 1000 }), false);
  assert.equal(may({}, none, none, [chat('grandchild', { lead: 'kid' })]), false, 'Paseo would archive the chat under it too');
  assert.deepEqual([whenOf(undefined), whenOf('off'), whenOf('1d'), whenOf('x')], ['2h', 'off', '1d', '2h']);
});

test('the brain’s remember is known as each program names it, and only when it ended well', () => {
  for (const it of [tool('mcp__brain__remember'), tool('brain.remember'), tool('other', { mcp: { server: 'brain', tool: 'remember' } }), tool('other', { metadata: { title: 'remember (brain MCP Server)' } }), tool('use_tool', { detail: { type: 'unknown', input: { tool_name: 'brain__remember' } } })]) assert.equal(remembered(it), true, JSON.stringify(it));
  for (const it of [tool('mcp__brain__remember', { status: 'failed', error: {} }), tool('mcp__brain__search_private'), tool('TodoRemember'), tool('mcp__memory__remember'), tool('execute', { metadata: { title: 'grep remember brain' } }), say('I used brain.remember')]) assert.equal(remembered(it), false, JSON.stringify(it));
});

test('saved earlier, then only reading: it goes with no last message', async () => {
  const log = [user('build it'), tool('mcp__brain__remember'), tool('Read'), say('done')];
  assert.equal(savedEarlier(log), true);
  assert.equal(savedEarlier([...log, tool('Bash')]), false);
  assert.equal(savedEarlier([...log, user('and this'), say('ok')]), false);
  const { t, run } = desk([lead, chat('kid')], { kid: log });
  await run(1);
  assert.deepEqual([t.gone, t.sent], [['kid'], []]);
});

test('saved by itself: asked, its own remember seen, archived, and hushed until then', async () => {
  const { t, it, run } = desk([lead, chat('kid')], { kid: [user('build it')] }, { kid: () => [tool('mcp__brain__remember'), say('kept')] });
  await run(1);
  assert.equal(t.sent[0]![0], 'kid');
  const shown = it.hush(chat('kid', { working: true, attention: { reason: 'finished' } }));
  assert.deepEqual([shown.working, shown.attention], [false, undefined]);
  await run(1);
  assert.deepEqual([t.gone, t.cleared, t.book], [['kid'], ['kid'], {}]);
});

test('saved by its lead: no brain tool, the note goes to the lead, and the lead’s remember archives', async () => {
  const { t, run } = desk([lead, chat('kid')], { kid: [user('build it')] }, { kid: () => [note('the mini runs the builders')], lead: () => [tool('brain.remember')] });
  await run(2);
  assert.equal(t.sent[1]![0], 'lead');
  assert.match(t.sent[1]![1], /the mini runs the builders/);
  assert.deepEqual(t.gone, [], 'not before the lead’s remember is seen');
  await run(1);
  assert.deepEqual(t.gone, ['kid']);
});

test('two chats under one lead: each is judged by the turn of its own note', async () => {
  let n = 0;
  const { t, run } = desk([lead, chat('a'), chat('b')], { a: [user('x')], b: [user('y')] }, { a: () => [note('from a')], b: () => [note('from b')], lead: () => (++n === 1 ? [say('no')] : [tool('brain.remember')]) });
  await run(4);
  assert.deepEqual(t.gone, ['b']);
  assert.equal(t.book.a!.phase, 'fail');
});

test('not saved: it stays a day, says so, is asked once more, and then goes all the same', async () => {
  const { t, it, run } = desk([lead, chat('kid')], { kid: [user('build it')] }, { kid: () => [say('I saved it')] });
  await run();
  assert.equal(it.hush(chat('kid')).notSaved, true);
  assert.deepEqual([t.sent.length, t.gone], [1, []]);
  t.at += DAY - 1; await run(); assert.deepEqual([t.sent.length, t.gone], [1, []]);
  t.at += 1; t.open.add('kid'); await run(); assert.deepEqual([t.sent.length, t.gone], [1, []], 'somebody has it open');
  t.open.clear(); await run(4);
  assert.deepEqual([t.sent.length, t.gone, t.book], [2, ['kid'], {}]);
});

test('a turn that ended in an error is tried again a day later', async () => {
  const { t, run } = desk([lead, chat('kid')], { kid: [user('build it')] });
  await run(1);
  t.chats = [lead, chat('kid', { failed: true })]; await run(1);
  assert.equal(t.book.kid!.phase, 'fail');
  t.at += DAY; await run(1);
  assert.equal(t.sent.length, 2);
});

// What the mark "Not saved" stands on: the lead got the note and did not save it in that turn.
const saves = (source: string, o: Partial<Item> = {}) => tool('brain.remember', { detail: { type: 'unknown', input: { project: 'bakery', body: 'kid', source } }, ...o });
const unsaved = async (turn: Item[] = [say('later')]) => {
  const x = desk([lead, chat('kid', { touched: now })], { kid: [user('build it')], lead: [saves('chat kid')] }, { kid: () => [note('the mini runs the builders')], lead: () => turn });
  x.t.chats = [lead, chat('kid')]; await x.run(1); x.t.chats = [lead, chat('kid', { touched: now })]; await x.run(2);   // the save turn made it new again
  assert.equal(x.it.hush(chat('kid')).notSaved, true);
  const later = async (...items: Item[]) => { x.t.at += 60000; x.t.logs.lead!.push(...items); x.t.chats = x.t.chats.map((c) => (c.id === 'lead' ? { ...c, touched: x.t.at } : c)); await x.run(1); };
  return { ...x, later };
};

test('the lead saves the note in a later turn: seen within a minute, the mark goes and the chat is put away', async () => {
  const { t, it, later } = await unsaved();
  await later(user('go on'), saves('helper kid, 2026-12-26'));
  assert.deepEqual([t.gone, t.book, t.sent.length, it.hush(chat('kid')).notSaved], [['kid'], {}, 2, undefined]);
  const y = await unsaved();   // a program that calls the tool by another one hands the input on as text
  await y.later(tool('use_tool', { detail: { type: 'unknown', input: { tool_name: 'brain__remember', arguments: JSON.stringify({ source: 'chat kid' }) } } }));
  assert.deepEqual(y.t.gone, ['kid']);
});

test('only this chat’s own note counts, and a lead that is at rest is not read again', async () => {
  const { t, run, later } = await unsaved();   // a note with its id from before is in the lead’s chat already
  await later(user('go on'), saves('chat other'), tool('brain.remember'), saves('chat kid', { status: 'failed', error: {} }), say('"source": "kid"'));
  assert.deepEqual([t.gone, t.book.kid!.phase], [[], 'fail']);
  t.reads.length = 0; await run(5);
  assert.equal(t.reads.includes('lead'), false);
});

test('the brain is away: the note goes to the lead again when it is back, not a day later, and not without end', async () => {
  for (const seen of [true, false]) {   // the lead’s remember failed, or it had no such tool at all
    const x = desk([lead, chat('kid')], { kid: [user('build it')] }, { kid: () => [note('the mini runs the builders')], lead: () => (x.t.brain ? [saves('kid')] : seen ? [saves('kid', { status: 'failed', error: {} })] : [say('no brain')]) });
    x.t.brain = false; await x.run(3);
    assert.deepEqual([x.t.book.kid!.phase, x.t.book.kid!.away], ['fail', true]);
    x.t.at += 3 * DAY; await x.run(3); assert.equal(x.t.sent.length, 2, 'nothing is asked while it is away');
    x.t.brain = true; await x.run(2);
    assert.deepEqual([x.t.sent.map(([id]) => id), x.t.gone], [['kid', 'lead', 'lead'], ['kid']]);
  }
  const { t, run } = await unsaved([saves('kid', { status: 'failed', error: {} })]);   // it answers, but does not take this note
  await run(5); assert.equal(t.sent.length, 2, 'not at once');
  t.at += 10 * 60000; await run(3); assert.equal(t.sent.length, 3);
  t.at += 10 * 60000; await run(3); assert.equal(t.sent.length, 3, 'each time later');
  for (let i = 0; i < 20; i++) { t.at += DAY; await run(3); }
  assert.deepEqual([t.sent.length, t.gone], [6, ['kid']], 'three times for the brain and once more a day later, then it goes');
});

test('a chat that is long gone leaves the book, one whose machine sleeps does not at once', async () => {
  const { t, run } = await unsaved();
  t.chats = [lead]; t.at += DAY; await run(1); assert.ok(t.book.kid);
  t.at += DAY + 1; await run(1); assert.deepEqual(t.book, {});
});

test('a secret in the note: it is not handed to the lead and the chat stays', async () => {
  const key = 'sk-' + 'a'.repeat(30);
  const { t, run } = desk([lead, chat('kid')], { kid: [user('build it')] }, { kid: () => [note(`the key is ${key}`)] });
  await run();
  assert.deepEqual([t.sent.length, t.gone, t.book.kid!.phase], [1, [], 'fail']);
});

test('a queued message, a command at work or an open pane: nothing is sent and nothing goes', async () => {
  const { t, run } = desk([lead, chat('kid')], { kid: [user('x'), tool('brain.remember')] });
  t.busy.add('kid'); await run(1);
  t.busy.clear(); t.open.add('kid'); await run(1);
  assert.deepEqual([t.gone, t.sent], [[], []]);
  t.open.clear(); await run(1);
  assert.deepEqual(t.gone, ['kid']);
});

test('someone else speaks to it: the desk drops its own business and the hush', async () => {
  const { t, it, run } = desk([lead, chat('kid')], { kid: [user('x')] });
  await run(1);
  await it.spoke('kid');
  assert.deepEqual([it.quiet('kid'), t.book], [false, {}]);
});

test('a second desk on the same engine does not ask again', async () => {
  const a = desk([lead, chat('kid')], { kid: [user('x')] });
  await a.run(1);
  const b = desk([lead, chat('kid', { working: true })], a.t.logs);
  await b.run(1);
  const c = desk([lead, chat('kid')], a.t.logs);
  await c.run(1);
  assert.equal(b.t.sent.length + c.t.sent.length, 0);
});

test('a plan is not spent at once, and Off does nothing', async () => {
  const kids = ['a', 'b', 'c'].map((id) => chat(id));
  const { t, run } = desk([lead, ...kids], {});
  await run();
  assert.equal(t.sent.length, 2);
  const off = desk([lead, chat('kid')], {});
  off.t.age = 0; await off.run();
  assert.equal(off.t.sent.length, 0);
});

test('a helper marked closed by its lead is due at once, also when archiving is off', async () => {
  assert.equal(mayRetire(chat('kid', { closed: true, touched: now - 1000 }), [lead], now, AGE['2h'], none, none), true);
  const due = desk([lead, chat('kid', { closed: true, touched: now - 1000 })], { kid: [user('build it'), tool('mcp__brain__remember')] });
  await due.run(1);
  assert.deepEqual(due.t.gone, ['kid']);
  const off = desk([lead, chat('kid', { closed: true, touched: now - 1000 })], { kid: [user('build it')] }, { kid: (text) => text.startsWith('Save what a later') ? [tool('mcp__brain__remember'), say('kept')] : [] });
  off.t.age = 0; await off.run(3);
  assert.deepEqual(off.t.gone, ['kid']);
  const quiet = desk([lead, chat('kid')], { kid: [user('build it'), tool('mcp__brain__remember')] });
  quiet.t.age = 0; await quiet.run(1);
  assert.deepEqual(quiet.t.gone, []);
});

test('a timer ask is forgotten when archiving is switched off, unless the lead closed the chat', async () => {
  const asked = desk([lead, chat('kid', { touched: now - AGE['2h'] - 1 })], { kid: [user('build it')] });
  await asked.run(1);
  assert.equal(asked.t.sent.length, 1);
  asked.t.age = 0; await asked.run(1);
  assert.deepEqual([asked.it.quiet('kid'), asked.t.book], [false, {}]);
  const kept = desk([lead, chat('kid', { closed: true, touched: now - 1000 })], { kid: [user('build it')] });
  kept.t.age = 0; await kept.run(1);
  assert.equal(kept.t.sent.length, 1);
  assert.equal(kept.t.book.kid?.phase, 'ask');
});

// ---- a server that asks for no notes itself (the mini's): the turns another desk asked for are nobody's news
function mini(saves = true) {
  const logs: Record<string, Item[]> = {}, reads: string[] = []; let slow: Promise<void> | null = null, broken = false;
  const cleared: string[] = [], it = noNews(async (id) => { reads.push(id); const l = logs[id] ?? []; await slow; if (broken) throw new Error('away'); return l; }, { saves, clear: async (id) => { cleared.push(id); } });
  const see = async (...agents: object[]) => { await it.look(agents as { id: string }[], 30); return agents.map((a) => it.hush(a as { id: string; working?: boolean; attention?: { reason?: string; at?: string } })); };
  return { logs, reads, cleared, it, see, wait: (p: Promise<void> | null) => { slow = p; }, breaks: () => { broken = true; } };
}
const works = (id = 'a') => ({ id, working: true, asks: [] }), done = (at: string, id = 'a') => ({ id, working: false, asks: [], attention: { reason: 'finished', at } }), rest = (id = 'a') => ({ id, working: false, asks: [] });

test('a turn another desk asked for shows no work and no end here, and its chat is read twice, not each time', async () => {
  for (const words of [leadText('kid', 'bakery', 'a note'), askText('bakery')]) {
    const x = mini(); x.logs.a = [user('build it'), say('done'), user(words)];
    for (let i = 0; i < 5; i++) assert.deepEqual((await x.see(works()))[0], { ...rest(), failed: false, attention: undefined });
    assert.equal(x.it.quiet('a'), true); assert.deepEqual(x.reads, ['a']);
    for (let i = 0; i < 5; i++) assert.equal((await x.see(done('1')))[0]!.attention, undefined);
    assert.deepEqual(x.reads, ['a', 'a']); await x.see(rest()); await x.see(rest()); assert.deepEqual(x.reads, ['a', 'a'], 'one at rest is not read');
    x.logs.a = [...x.logs.a, user('and this'), say('ok')]; assert.equal((await x.see(works()))[0]!.working, true); assert.ok((await x.see(done('2')))[0]!.attention, 'the owner’s next turn is told');
  }
});

test('nothing of the owner’s is lost by it: their turn before it, one they join, and one that cannot be read', async () => {
  const note = user(leadText('kid', 'bakery', 'a note')), x = mini();
  x.logs.a = [user('build it')]; await x.see(works()); x.logs.a = [user('build it'), say('done'), note, say('kept')]; assert.ok((await x.see(done('1')))[0]!.attention, 'it waited behind the owner’s turn, so the end is that turn’s too');
  const y = mini(); y.logs.a = [user('build it'), say('done')]; await y.see(done('1')); y.logs.a.push(note); assert.deepEqual((await y.see(works()))[0], { ...rest(), failed: false, attention: { reason: 'finished', at: '1' } }); assert.deepEqual((await y.see(done('2')))[0]!.attention, { reason: 'finished', at: '1' }, 'the mark they have not seen yet stays, as it was');
  const z = mini(); z.logs.a = [note]; await z.see(works()); z.it.spoke('a'); assert.equal((await z.see(works()))[0]!.working, true); z.logs.a = [note, user('wait')]; assert.ok((await z.see(done('1')))[0]!.attention);
  const w = mini(); w.logs.a = [note]; w.breaks(); assert.ok((await w.see(done('1')))[0]!.attention);
  const s = mini(); let go = () => {}; s.wait(new Promise((r) => { go = r; })); s.logs.a = [user('build it')]; assert.equal((await s.see(done('1')))[0]!.attention, undefined, 'still being read'); go(); assert.ok((await s.see(done('1')))[0]!.attention, 'a moment later');
});

test('the bell of a phone is silent for such a turn and rings for the owner’s', async () => {
  const data = mkdtempSync(join(tmpdir(), 'elsewhere-')), k = createECDH('prime256v1'), x = mini(); let rings = 0, list: object[] = [rest()];
  try {
    const push = phonePush({ data, phones: () => ['p'], state: async () => ({ agents: await x.see(...list) as never }), fetch: (async () => { rings++; return new Response(null, { status: 201 }); }) as unknown as typeof fetch });
    await push.own.post!('p', { op: 'on', sub: { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: k.generateKeys().toString('base64url'), auth: Buffer.alloc(16, 7).toString('base64url') } } }); await push.tick();
    const turn = async (at: string, words: string) => { x.logs.a = [...(x.logs.a ?? []), user(words)]; list = [works()]; await push.tick(); list = [done(at)]; await push.tick(); await push.tick(); };
    await turn('1', leadText('kid', 'bakery', 'a note')); assert.equal(rings, 0); await turn('2', 'build it'); assert.equal(rings, 1); await turn('3', askText('bakery')); assert.equal(rings, 1);
  } finally { rmSync(data, { recursive: true, force: true }); }
});

// ---- a turn that a helper's report began and that ended in "Noted", on both kinds of desk
const report = (n = 1) => ({ type: 'user_message', messageId: `m${n}`, text: `From Kid (kid), another chat, not the owner:\nDone.\nBuilt ${n}\n\n${NOTED}` }) as Item;
const own = (words: string) => ({ type: 'user_message', messageId: words, text: words }) as Item;
for (const saves of [true, false]) test(`a turn that ends in Noted works in sight and ends unheard, ${saves ? 'where nothing is put away' : 'on the desk of the owner’s Mac'}`, async () => {
  const x = mini(saves); x.logs.a = [own('build it'), say('Building')]; await x.see(rest());
  x.logs.a.push(report()); assert.equal((await x.see(works()))[0]!.working, true); assert.equal(x.it.quiet('a'), false);
  x.logs.a.push({ type: 'reasoning', text: 'hm' }, say('Noted.')); const end = (await x.see(done('1')))[0]!;
  assert.deepEqual([end.attention, end.working], [undefined, false]); assert.deepEqual(x.cleared, ['a'], 'and the engine’s mark goes, for every desk and after a restart');
  await x.see(rest()); x.logs.a.push(report(2), say('Noted')); assert.equal((await x.see(done('2')))[0]!.attention, undefined, 'also one so short that no look saw it at work');
  await x.see(rest()); x.logs.a.push(report(3)); await x.see(works()); x.logs.a.push(say('The build is broken, what now?')); assert.ok((await x.see(done('3')))[0]!.attention, 'one that says something is told as ever');
  assert.equal(x.reads.length, 5);
});

test('an answer the owner has not seen keeps its mark and its time through such a turn, until they look', async () => {
  const x = mini(false), first = { reason: 'finished', at: '1' }; await x.see(rest());
  x.logs.a = [own('build it')]; await x.see(works()); x.logs.a.push(say('Built')); assert.deepEqual((await x.see(done('1')))[0]!.attention, first);
  x.logs.a.push(report()); const now = (await x.see(works()))[0]!; assert.deepEqual([now.working, now.attention], [true, first]);
  x.logs.a.push(say('Noted')); assert.deepEqual((await x.see(done('2')))[0]!.attention, first); assert.deepEqual(x.cleared, []);
  x.logs.a.push(report(2)); await x.see(works()); x.it.looked('a'); x.logs.a.push(say('Noted')); assert.equal((await x.see(done('3')))[0]!.attention, undefined); assert.deepEqual(x.cleared, ['a']);
});

test('nothing of the owner’s goes unheard with it', async () => {
  const told = async (x: ReturnType<typeof mini>, at = '9') => !!(await x.see(done(at)))[0]!.attention;
  let x = mini(false); await x.see(rest()); x.logs.a = [own('build it')]; await x.see(works()); x.logs.a.push(say('Built'), report(), say('Noted')); assert.ok(await told(x), 'it waited behind the owner’s turn');
  x = mini(false); await x.see(rest()); x.logs.a = [report()]; await x.see(works()); x.logs.a.push(say('Which one?'), report(2), say('Noted')); assert.ok(await told(x), 'two reports at once, and the first says something');
  x = mini(false); await x.see(rest()); x.logs.a = [report()]; await x.see(works()); x.logs.a.push(own('and this'), say('Noted')); assert.ok(await told(x), 'the owner wrote in it');
  x = mini(false); x.logs.a = [own('build it'), say('Built'), report(), say('Noted')]; assert.ok(await told(x), 'a desk that starts now does not know what was unread'); assert.deepEqual(x.cleared, []);
  for (const more of [{ type: 'error', message: 'No plan' }, { type: 'turn_changes', turn: 't', files: [{ path: 'a', plus: 1, minus: 0 }], commits: [] }, { type: 'tool_call', callId: 'c', name: 'mcp__paseo__bakery_ask', status: 'completed' }, { type: 'tool_call', callId: 'c', name: 'x', status: 'completed', out: { src: '/live/x', name: 'x', text: '', size: 1 } }] as unknown as Item[]) {
    x = mini(false); await x.see(rest()); x.logs.a = [report()]; await x.see(works()); x.logs.a.push(more, say('Noted')); assert.ok(await told(x), more.type);
  }
  x = mini(false); await x.see(rest()); x.logs.a = [own('build it')]; await x.see(works()); x.logs.a.push(say('Noted')); assert.ok(await told(x), 'the owner’s own turn, whatever it says');
  x = mini(false); await x.see({ ...works('k'), lead: 'a' }); assert.deepEqual(x.reads, [], 'a helper’s end is nobody’s news, so its chat is not read');
});
