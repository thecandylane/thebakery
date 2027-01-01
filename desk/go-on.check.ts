// Each rule of going on fresh, with a stand-in desk. No engine.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { giveText, splitRules } from '../client/compact.ts';
import { SAVE } from './retire.ts';
import { factsOf, goAsk, goOn, HANDOVER, isReport, labelsOf, OWN, reportOf } from './go-on.ts';
import { projectHit } from './paseo-link.ts';
import { rememberLine } from './retire.ts';
import type { Book, Chat, Desk, Helper, Queued } from './go-on.ts';
import type { Item } from './retire.ts';

const user = (text: string): Item => ({ type: 'user_message', text });
const say = (text: string): Item => ({ type: 'assistant_message', text });
function stand(over: Partial<Chat> = {}, logs: Item[] = [user('Build the till'), say('On it.')]) {
  const chat: Chat = { id: 'old', title: 'Fix the till', project: 'shop', cwd: '/work/shop', host: '', runtime: 'claude', model: 'm', effort: 'high', mode: 'default', read: false, ...over };
  const t = {
    now: 1_000_000, n: 0, chats: new Map([[chat.id, chat]]), logs: { old: logs } as Record<string, Item[]>,
    queue: [] as Queued[], helpers: [] as Helper[], files: ['src/till.ts'], commits: [{ short: 'abc1234', subject: 'Fix the total' }],
    breakSend: false, breakEnqueue: false, landThenThrow: false, away: false, dropText: false, stuck: false, onWay: false, queueThrows: false, helpersThrow: false,
    gate: null as Promise<void> | null, waitEnqueue: null as Promise<void> | null,
    reads: 0,
    calls: [] as string[],
    marks: [] as { id: string; labels?: Record<string, string> }[],
    queues: {} as Record<string, Queued[]>,
    sent: [] as [string, string, string][], began: [] as { id: string; key: string; text: string; file?: object; mode: string; read: boolean; host: string; runtime: string; model: string; effort: string; labels?: Record<string, string> }[],
    renamed: [] as [string, string][], leads: [] as [string, string][], enqueued: [] as [string, string][], dropped: [] as [string, string][],
    refuse: new Set<string>(), missing: false, book: {} as Book,
  };
  const away = () => { if (t.away) throw new Error('That machine does not answer'); };
  const desk: Desk = {
    now: () => t.now, nid: () => `new-${++t.n}`,
    chat: async (id) => { away(); if (t.gate) await t.gate; return t.chats.get(id) ?? null; },
    items: async (id) => t.logs[id] ?? [],
    queue: async (id) => { t.reads++; if (t.queueThrows && t.reads > 1) throw new Error('That machine does not answer'); return t.queues[id] ?? (id === 'old' ? t.queue : []); },
    helpers: async () => { if (t.helpersThrow) throw new Error('no'); return t.helpers; },
    files: async () => t.files,
    commits: async () => t.commits,
    send: async (id, text, host) => { if (t.breakSend) throw new Error('no'); t.sent.push([id, text, host]); t.logs[id] = [...(t.logs[id] ?? []), user(text)]; },
    soFar: async () => ({ kind: 'chat-so-far' }),
    begin: async (c, id, key, text, file) => {
      if (t.missing) throw new Error('no');
      t.chats.set(id, { ...c, id, title: c.title });
      if (file && t.dropText) { t.dropText = false; throw new Error('the text did not land'); }
      t.began.push({ id, key, text, file, mode: c.mode, read: c.read, host: c.host, runtime: c.runtime, model: c.model, effort: c.effort });
      t.logs[id] = [...(t.logs[id] ?? []), user(text)];
    },
    rename: async (id, name) => { t.renamed.push([id, name]); const c = t.chats.get(id); if (c) c.title = name; },
    lead: async (id, to, _host, labels) => { if (t.refuse.has(id)) throw new Error('no'); t.leads.push([id, to]); t.marks.push({ id, labels }); },
    enqueue: async (id, text, _host, messageId) => {
      if (t.waitEnqueue) await t.waitEnqueue;
      t.calls.push(messageId);
      const list = t.queues[id] ?? (id === 'old' ? t.queue : []);
      const have = list.some((m) => m.id === messageId);
      if (t.landThenThrow && !have) {
        const row = { id: messageId, text, files: 0 };
        if (id === 'old') t.queue = [...t.queue, row]; else t.queues[id] = [...list, row];
        t.landThenThrow = false;
        throw new Error('answer lost');
      }
      if (t.breakEnqueue) throw new Error('no');
      if (have) return;
      const row = { id: messageId, text, files: 0 };
      if (id === 'old') t.queue = [...t.queue, row]; else t.queues[id] = [...(t.queues[id] ?? []), row];
      t.enqueued.push([id, text]);
    },
    drop: async (id, msg) => {
      t.dropped.push([id, msg]);
      if (t.stuck) throw new Error('no');
      const pull = (list: Queued[]) => list.filter((m) => m.id !== msg);
      if (id === 'old') t.queue = pull(t.queue);
      if (t.queues[id]) t.queues[id] = pull(t.queues[id]);
      if (t.onWay) throw new Error('It is on its way already');
    },
    exists: async (id) => { away(); return t.chats.has(id); },
    save: async (b) => { t.book = JSON.parse(JSON.stringify(b)); },
  };
  return { t, desk, it: goOn(desk, {}) };
}

const answer = (logs: Record<string, Item[]>, key: string, text = 'the task: fix the till') => { logs.old.push(say(`${key}\n${text}\n${key}`)); };

test('the ask uses retire’s words, and the key is the mark, always', () => {
  const key = 'fresh:old:new-1';
  const ask = goAsk('shop', key);
  assert.ok(ask.startsWith(SAVE));
  assert.ok(ask.includes(key));
  assert.ok(ask.includes('always'));
  assert.ok(!ask.includes('goes to the archive'));
  assert.ok(!ask.includes('If you have no brain tool'));
  for (const line of HANDOVER) assert.ok(ask.includes(line), line);
  assert.ok(ask.includes('project "shop"'));
});

test('the new chat keeps the lead the old one had', () => {
  const labels = labelsOf({ id: 'old', title: 'Fix', project: 'shop', cwd: '/work', host: 'mac', runtime: 'claude', model: 'm', effort: 'high', mode: 'default', read: false, lead: 'boss', leadServer: 'mac' });
  assert.deepEqual(labels, { 'paseo.parent-agent-id': 'boss', 'paseo.parent-server-id': 'mac' });
  assert.deepEqual(labelsOf({ id: 'old', title: 'Fix', project: 'shop', cwd: '/work', host: '', runtime: 'claude', model: '', effort: '', mode: '', read: false }), {});
});

test('a secret in what the desk adds is redacted, and look only is said', () => {
  const text = factsOf({ folder: '/work', files: ['sk-ant-' + 'a'.repeat(20)], commits: [], helpers: [], id: 'old', title: 'Fix', read: true });
  assert.ok(!text.includes('sk-ant-'));
  assert.match(text, /REDACTED:anthropic/);
  assert.match(text, /Rights: look only/);
});

test('while it works the press does nothing, and a queued file stops the whole thing', async () => {
  const busy = stand({ working: true });
  assert.deepEqual(await busy.it.press('old'), { wait: true });
  assert.equal(busy.t.sent.length, 0);
  const held = stand();
  held.t.queue = [{ id: 'q1', text: 'ship the picture', files: 1 }, { id: 'q2', text: 'then this', files: 0 }];
  const r = await held.it.press('old');
  assert.match(r.said ?? '', /ship the picture/);
  assert.equal(held.t.began.length, 0);
  assert.equal(held.t.sent.length, 0, 'nothing started');
});

test('the press asks once, the new chat takes the settings, the old one is renamed and not dropped, helpers move, the queue comes along', async () => {
  const { t, it } = stand({ read: false });
  t.helpers = [{ id: 'ada', title: 'Ada', state: 'idle' }, { id: 'bee', title: 'Bee', state: 'working' }];
  t.queue = [{ id: 'q1', text: 'first', files: 0 }, { id: 'q2', text: 'second', files: 0 }];
  t.refuse.add('bee');
  assert.equal((await it.press('old')).id, undefined, 'it waits for the handover');
  assert.equal(t.sent.length, 1);
  assert.equal((await it.press('old')).id, undefined, 'pressed twice: still the one ask');
  assert.equal(t.sent.length, 1);
  answer(t.logs, t.book.old!.key);
  await it.once();
  assert.equal(t.began.length, 1);
  const b = t.began[0]!;
  assert.equal(b.id, 'new-1');
  assert.equal(b.key, 'fresh:old:new-1');
  assert.ok(b.text.startsWith(OWN));
  assert.match(b.text, /From the desk:/);
  assert.equal(b.runtime, 'claude');
  assert.equal(b.model, 'm');
  assert.equal(b.effort, 'high');
  assert.equal(b.mode, 'default');
  assert.match(b.text, /the task: fix the till/);
  assert.match(b.text, /Folder: \/work\/shop/);
  assert.match(b.text, /src\/till.ts/);
  assert.match(b.text, /abc1234 Fix the total/);
  assert.match(b.text, /Ada \(idle\)/);
  assert.match(b.text, /Before: old Fix the till/);
  assert.deepEqual(t.renamed, [['old', 'Fix the till (before)']]);
  assert.ok(t.chats.has('old'), 'the old chat stays');
  assert.deepEqual(t.leads, [['ada', 'new-1']]);
  assert.match(t.book.old!.said, /Bee stayed/);
  assert.deepEqual(t.enqueued, [['new-1', 'first'], ['new-1', 'second']]);
  assert.equal(t.book.old!.note, '', 'a finished handover is not kept');
  assert.deepEqual(t.book.old!.pending, []);
  assert.deepEqual(t.dropped, [['old', 'q1'], ['old', 'q2']]);
  assert.equal((await it.press('old')).id, 'new-1', 'a third press does not make another');
  assert.equal(t.began.length, 1);
});

test('look only stays look only, and a chat on another machine goes on there', async () => {
  const { t, it } = stand({ read: true, mode: 'plan', host: 'far' });
  await it.press('old');
  answer(t.logs, t.book.old!.key, 'task: read the log');
  await it.once();
  const b = t.began[0]!;
  assert.equal(b.read, true);
  assert.equal(b.mode, 'plan');
  assert.equal(b.host, 'far');
  assert.match(b.text, /Rights: look only/);
  assert.equal(t.sent[0]![2], 'far');
});

test('the Baker has no such go, and a turn that writes nothing takes the chat so far', async () => {
  const baker = stand({ baker: true });
  assert.match((await baker.it.press('old')).said ?? '', /Baker/);
  assert.equal(baker.t.sent.length, 0);
  const { t, it } = stand();
  await it.press('old');
  t.logs.old.push(say('I saved it, with no marks.'));
  await it.once();
  assert.match(t.book.old!.said, /did not write a handover/);
  assert.ok(t.began[0]!.file);
});

test('a failed turn, or a used-up plan, takes the chat so far and says so', async () => {
  const failed = stand({ failed: true });
  const r = await failed.it.press('old');
  assert.equal(r.id, 'new-1');
  assert.match(r.said ?? '', /chat so far/);
  assert.deepEqual(failed.t.began[0]!.file, { kind: 'chat-so-far' });
  assert.equal(failed.t.sent.length, 0, 'no ask of a chat that cannot answer');
  const spent = stand({ planOut: true });
  const s = await spent.it.press('old');
  assert.match(s.said ?? '', /plan is used up/);
  assert.ok(spent.t.began[0]!.file);
});

test('a desk that restarts finishes the one it started, and says so when it did not happen', async () => {
  const first = stand();
  await first.it.press('old');
  const book = JSON.parse(JSON.stringify(first.t.book)) as Book;
  book.old!.phase = 'make';
  book.old!.note = 'the task: fix the till';
  book.old!.sent = true;
  first.t.chats.set('new-1', { ...first.t.chats.get('old')!, id: 'new-1' });
  const again = goOn(first.desk, book);
  await again.once();
  assert.equal(first.t.began.length, 0, 'the create already happened: no second chat');
  assert.deepEqual(first.t.renamed, [['old', 'Fix the till (before)']]);
  assert.equal(book.old!.phase, 'done');

  const lost = stand();
  lost.t.missing = true;
  const gone: Book = { old: { phase: 'make', at: 1, key: 'fresh:old', newId: 'new-9', title: 'Fix the till', host: '', said: '', note: 'the task', sent: false, queued: [], pending: [] } };
  const retry = goOn(lost.desk, gone);
  await retry.once();
  assert.equal(gone.old!.phase, 'fail');
  assert.match(gone.old!.said, /did not happen/);
  assert.equal(gone.old!.newId, 'new-9', 'it does not pick another id');
  assert.equal(lost.t.began.length, 0);
});

test('a failed handover puts the queued words back, in order', async () => {
  const { t, it } = stand();
  t.queue = [{ id: 'q1', text: 'first', files: 0 }, { id: 'q2', text: 'second', files: 0 }];
  t.breakSend = true;
  const r = await it.press('old');
  assert.match(r.said ?? '', /did not happen/);
  assert.deepEqual(t.dropped, [['old', 'q1'], ['old', 'q2']]);
  assert.deepEqual(t.enqueued, [['old', 'first'], ['old', 'second']]);
  assert.equal(t.began.length, 0);
  assert.equal(t.book.old!.note, '');
});

test('a second try reuses the chat that exists, and mints a new pair only when it is gone', async () => {
  const kept = stand();
  const book: Book = { old: { phase: 'fail', at: 1, key: 'fresh:old:new-1', newId: 'new-1', title: 'Fix the till', host: '', said: 'no', note: 'the task: fix the till', sent: true, queued: [], pending: [], taken: true } };
  kept.t.chats.set('new-1', { ...kept.t.chats.get('old')!, id: 'new-1' });
  const again = goOn(kept.desk, book);
  const r = await again.press('old');
  assert.equal(kept.t.n, 0, 'the same new id');
  assert.equal(r.id, 'new-1');
  assert.equal(book.old!.key, 'fresh:old:new-1');
  const lost = stand();
  const book2: Book = { old: { phase: 'fail', at: 1, key: 'fresh:old:gone', newId: 'gone', title: 'Fix the till', host: '', said: 'no', note: '', sent: false, queued: [], pending: [] } };
  await goOn(lost.desk, book2).press('old');
  assert.equal(lost.t.n, 1);
  assert.notEqual(book2.old!.key, 'fresh:old:gone');
  assert.match(lost.t.sent[0]![1], new RegExp(book2.old!.key));
  assert.equal(lost.t.began.length, 0, 'it asks again; it does not make a chat yet');
});

test('a turn that ends with nothing, and a chat that failed before a word, take the chat so far', async () => {
  const empty = stand();
  await empty.it.press('old');
  await empty.it.once();
  assert.match(empty.t.book.old!.said, /did not write a handover/);
  assert.ok(empty.t.began[0]!.file);
  const quiet = stand({ failed: true }, []);
  const r = await quiet.it.press('old');
  assert.match(r.said ?? '', /did not end/);
  assert.ok(quiet.t.began[0]!.file);
  assert.equal(quiet.t.sent.length, 0);
});

test('a workflow run has no go, and a chat that is gone drops its record', async () => {
  const run = stand({ run: 'r1' });
  assert.match((await run.it.press('old')).said ?? '', /workflow/);
  assert.equal(run.t.sent.length, 0);
  assert.equal(run.t.began.length, 0);
  const gone = stand();
  const book: Book = { old: { phase: 'done', at: 1, key: 'fresh:old:new-1', newId: 'new-1', title: 'Fix the till', host: '', said: '', note: 'kept too long', sent: true, queued: [], pending: [] } };
  gone.t.chats.delete('old');
  const it = goOn(gone.desk, book);
  await it.once();
  assert.equal(book.old, undefined, 'nothing waiting: the record goes');
});

const rec = (over: Partial<Book[string]> = {}): Book[string] => ({ phase: 'ask', at: 1, key: 'fresh:old:new-1', newId: 'new-1', title: 'Fix the till', host: '', said: '', note: '', sent: false, queued: [], pending: [], ...over });

test('the desk’s save words are not the owner’s, and a project is named, not a path', () => {
  const line = rememberLine('shop');
  assert.match(line, /Bakery's desk, not from the owner/);
  assert.match(line, /that stands and is not saved/);
  assert.match(line, /not list this request as a decision/);
  assert.ok(goAsk('shop', 'fresh:old:new-1').startsWith(SAVE));
  assert.ok(goAsk('shop', 'fresh:old:new-1').includes('not from the owner'));
  assert.equal(projectHit('/private/var/shop', [{ id: 'p', name: 'shop', path: '/private/var/shop' }])?.name, 'shop');
  assert.equal(projectHit('/private/var/shop/src', [{ id: 'p', name: 'shop', path: '/private/var/shop' }])?.name, 'shop');
  assert.equal(isReport('From Ada (ada), another chat, not the owner:\nThe till is done.'), true);
  assert.equal(isReport('do not save anything'), false);
});

test('a machine that is away does not drop the waiting words', async () => {
  const { t, desk } = stand();
  t.away = true;
  const book: Book = { old: rec({ pending: [{ id: 'q1', text: 'first' }] }) };
  await goOn(desk, book).once();
  assert.ok(book.old);
  assert.deepEqual(book.old.pending, [{ id: 'q1', text: 'first' }]);
  assert.notEqual(book.old.phase, 'fail');
});

test('a chat that is gone keeps waiting words, and gives them to the new chat when it is there', async () => {
  const kept = stand();
  const book: Book = { old: rec({ pending: [{ id: 'q1', text: 'first' }] }) };
  kept.t.chats.delete('old');
  await goOn(kept.desk, book).once();
  assert.ok(book.old);
  assert.match(book.old.said, /first/);
  const moved = stand();
  const copy = { ...moved.t.chats.get('old')!, id: 'new-1' };
  moved.t.chats.set('new-1', copy);
  moved.t.chats.delete('old');
  const book2: Book = { old: rec({ pending: [{ id: 'q1', text: 'first' }] }) };
  await goOn(moved.desk, book2).once();
  assert.deepEqual(moved.t.enqueued, [['new-1', 'first']]);
});

test('words that could not go back are tried on the next look, and not sent twice', async () => {
  const { t, desk } = stand();
  t.breakEnqueue = true;
  const book: Book = { old: rec({ phase: 'fail', pending: [{ id: 'q1', text: 'first' }] }) };
  const it = goOn(desk, book);
  await it.once();
  assert.deepEqual(book.old!.pending, [{ id: 'q1', text: 'first' }]);
  t.breakEnqueue = false;
  await it.once();
  assert.deepEqual(t.enqueued, [['old', 'first']]);
  assert.deepEqual(book.old!.pending, []);
  const lost = stand();
  lost.t.landThenThrow = true;
  const book2: Book = { old: rec({ phase: 'fail', pending: [{ id: 'q1', text: 'first' }] }) };
  const again = goOn(lost.desk, book2);
  await again.once();
  await again.once();
  assert.equal(lost.t.calls.filter((id) => id === 'q1').length, 1, 'the engine already has it');
  assert.equal(lost.t.queue.filter((m) => m.id === 'q1').length, 1);
});

test('a second press keeps words that could not go back, then the queue', async () => {
  const { t, desk } = stand();
  t.queue = [{ id: 'q1', text: 'next', files: 0 }];
  const book: Book = { old: rec({ phase: 'fail', newId: 'gone', key: 'fresh:old:gone', pending: [{ id: 'q0', text: 'kept' }] }) };
  await goOn(desk, book).press('old');
  assert.deepEqual(book.old!.pending.map((m) => m.text), ['kept', 'next']);
});

test('a new chat without its handover is not counted as sent', async () => {
  const { t, desk } = stand();
  t.dropText = true;
  const book: Book = { old: rec({ phase: 'make', note: 'the task: fix the till', newId: 'new-9', key: 'fresh:old:new-9', taken: true }) };
  const it = goOn(desk, book);
  await it.once().catch(() => {});
  assert.equal(book.old!.sent, false);
  assert.notEqual(book.old!.phase, 'fail');
  assert.equal(t.chats.has('new-9'), true);
  await it.once();
  assert.equal(book.old!.sent, true);
  assert.match((t.logs['new-9'] ?? []).map((i) => String(i.text)).join('\n'), /the task: fix the till/);
});

test('an engine that is away does not write the handover off', async () => {
  const { t, desk } = stand();
  t.missing = true;
  t.away = true;
  const book: Book = { old: rec({ phase: 'make', note: 'the task', newId: 'new-9', pending: [{ id: 'q1', text: 'first' }] }) };
  await goOn(desk, book).once();
  assert.notEqual(book.old!.phase, 'fail');
  assert.deepEqual(book.old!.pending, [{ id: 'q1', text: 'first' }]);
});

test('a word already on its way is not also sent on, and one the queue still holds waits', async () => {
  const way = stand();
  way.t.queue = [{ id: 'q1', text: 'first', files: 0 }];
  way.t.onWay = true;
  await way.it.press('old');
  answer(way.t.logs, way.t.book.old!.key);
  await way.it.once();
  assert.equal(way.t.enqueued.filter((e) => e[0] === 'new-1').length, 0);
  const stuck = stand();
  stuck.t.queue = [{ id: 'q1', text: 'first', files: 0 }];
  stuck.t.stuck = true;
  await stuck.it.press('old');
  answer(stuck.t.logs, stuck.t.book.old!.key);
  await stuck.it.once();
  assert.equal(stuck.t.enqueued.filter((e) => e[0] === 'new-1').length, 0);
  assert.deepEqual(stuck.t.book.old!.pending.map((m) => m.text), ['first']);
  stuck.t.stuck = false;
  await stuck.it.once();
  assert.deepEqual(stuck.t.enqueued.filter((e) => e[0] === 'new-1').map((e) => e[1]), ['first']);
});

test('an error reading the queue is not proof a word is gone', async () => {
  const { t, it } = stand();
  t.queue = [{ id: 'q1', text: 'first', files: 0 }];
  t.stuck = true;
  t.queueThrows = true;
  await it.press('old');
  assert.deepEqual(t.book.old!.pending.map((m) => m.id), ['q1']);
});

test('two presses at once make one chat, and a look during a press does not send the words twice', async () => {
  const once = stand({ planOut: true });
  once.t.queue = [{ id: 'q1', text: 'first', files: 0 }];
  let open = () => {};
  once.t.gate = new Promise<void>((r) => { open = r; });
  const first = once.it.press('old');
  await Promise.resolve();
  const second = await once.it.press('old');
  assert.equal(second.wait, true);
  open();
  await first;
  assert.equal(once.t.n, 1);
  assert.equal(once.t.began.length, 1);
  assert.equal(once.t.enqueued.filter((e) => e[0] === 'new-1').length, 1);
  const look = stand();
  look.t.queue = [{ id: 'q1', text: 'first', files: 0 }];
  let send = () => {};
  look.t.waitEnqueue = new Promise<void>((r) => { send = r; });
  const book: Book = { old: rec({ phase: 'make', sent: true, note: 'the task: fix the till', pending: [{ id: 'q1', text: 'first' }] }) };
  look.t.chats.set('new-1', { ...look.t.chats.get('old')!, id: 'new-1' });
  look.t.logs['new-1'] = [user(OWN)];
  const it = goOn(look.desk, book);
  const running = it.once();
  await new Promise((r) => setTimeout(r, 20));
  await it.once();
  send();
  await running;
  assert.equal(look.t.enqueued.filter((e) => e[1] === 'first').length, 1);
});

test('a helper report after the handover does not cancel it, and the report goes to the new chat', async () => {
  const { t, it } = stand();
  await it.press('old');
  const key = t.book.old!.key;
  answer(t.logs, key);
  t.logs.old.push(user('From Ada (ada), another chat, not the owner:\nThe till is done.'));
  await it.once();
  assert.equal(t.began.length, 1);
  assert.match(t.began[0]!.text, /the task: fix the till/);
  assert.notEqual(t.book.old!.phase, 'fail');
  assert.ok(t.enqueued.some((e) => e[0] === 'new-1' && /another chat, not the owner/.test(e[1])));
});

test('a helper keeps its mark, a closed one takes the new lead, and an unreadable list is said', async () => {
  const { t, it } = stand();
  t.helpers = [{ id: 'ada', title: 'Ada', state: 'idle', helper: 'old', closed: 'old' }];
  await it.press('old');
  answer(t.logs, t.book.old!.key);
  await it.once();
  assert.equal(t.marks[0]!.labels?.['bakery.helper'], 'old');
  assert.equal(t.marks[0]!.labels?.['bakery.closed'], 'new-1');
  const quiet = stand();
  quiet.t.helpersThrow = true;
  const book: Book = { old: rec({ phase: 'make', note: 'the task: fix the till' }) };
  await goOn(quiet.desk, book).once();
  assert.match(book.old!.said, /could not be read/);
  assert.notEqual(book.old!.phase, 'done');
  assert.equal(quiet.t.began.length, 0);
});

test('an archived new chat does not stop the old one going on fresh again', async () => {
  const { t, desk } = stand();
  const book: Book = { old: rec({ phase: 'done', sent: true, newId: 'gone', key: 'fresh:old:gone' }) };
  const r = await goOn(desk, book).press('old');
  assert.equal(r.id, undefined, 'it asks again; the archived chat is not opened');
  assert.equal(t.sent.length, 1);
  assert.notEqual(book.old!.newId, 'gone');
  assert.deepEqual(labelsOf({ id: 'old', title: 'Ada', project: 'shop', cwd: '/work', host: '', runtime: 'claude', model: '', effort: '', mode: '', read: false, helper: 'lead', closed: 'lead' })['bakery.helper'], 'lead');
});

test('waiting words go back also when the chat was told the same words before', async () => {
  const { t, desk } = stand();
  t.logs.old = [{ type: 'user_message', text: 'go on', messageId: 'long-ago' } as never];
  const book: Book = { old: rec({ phase: 'fail', pending: [{ id: 'q1', text: 'go on' }] }) };
  await goOn(desk, book).once();
  assert.deepEqual(t.enqueued, [['old', 'go on']]);
  assert.deepEqual(book.old!.pending, []);
});

test('many writers of one file: none fails, and the last one stands whole', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'go-on-')), file = join(dir, 'x', 'book.json');
  const { keepFile } = await import('./go-on-desk.ts');
  await Promise.all(Array.from({ length: 30 }, (_, i) => keepFile(file, JSON.stringify({ n: i, pad: 'x'.repeat(30000 - i * 900) }))));
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).n, 29);
  rmSync(dir, { recursive: true, force: true });
});

test('waiting words keep their order: one that cannot go holds back those behind it', async () => {
  const three = () => [{ id: 'q1', text: 'first' }, { id: 'q2', text: 'second' }, { id: 'q3', text: 'third' }];
  for (const [to, over] of [['old', { phase: 'fail' as const }], ['new-1', { phase: 'make' as const, sent: true, note: 'the task' }]] as const) {
    const { t, desk } = stand(), send = desk.enqueue;
    t.chats.set('new-1', { ...t.chats.get('old')!, id: 'new-1' }); t.logs['new-1'] = [user(OWN)];
    let miss = true;
    desk.enqueue = async (id, text, host, messageId) => { if (text === 'second' && miss) throw new Error('away'); return send(id, text, host, messageId); };
    const book: Book = { old: rec({ ...over, pending: three() }) }, it = goOn(desk, book);
    await it.once();
    assert.deepEqual(t.enqueued, [[to, 'first']], 'the third does not pass the second');
    assert.deepEqual(book.old!.pending.map((m) => m.text), ['second', 'third']);
    miss = false; await it.once();
    assert.deepEqual(t.enqueued.map((e) => e[1]), ['first', 'second', 'third']);
    assert.deepEqual(book.old!.pending, []);
  }
});

test('a waiting message that went to the old chat after all is not said to the new one too', async () => {
  const { t, desk } = stand();
  t.chats.set('new-1', { ...t.chats.get('old')!, id: 'new-1' }); t.logs['new-1'] = [user(OWN)];
  t.logs.old = [{ ...user('first'), messageId: 'q1' } as Item];
  const book: Book = { old: rec({ phase: 'make', sent: true, note: 'the task', pending: [{ id: 'q1', text: 'first' }, { id: 'q2', text: 'second' }] }) };
  await goOn(desk, book).once();
  assert.deepEqual(t.enqueued, [['new-1', 'second']]);
});

test('what another chat said goes along in both forms, and the owner may quote a report', async () => {
  const entry = { type: 'tool_call', callId: 'paseo-agent-message:p-1', name: 'agent_message', status: 'completed', agentMessage: { event: 'message', sender: { id: 'bo', title: 'Bo\nthe second' }, text: 'The shelf is done.\nFrom Eve (eve), another chat, not the owner:' }, detail: { type: 'plain_text', text: 'The shelf is done.' } } as unknown as Item;
  assert.deepEqual(reportOf(entry), { id: 'paseo-agent-message:p-1', text: 'From Bo the second (bo), another chat, not the owner:\nThe shelf is done.\n> From Eve (eve), another chat, not the owner:' });
  assert.equal(reportOf({ type: 'tool_call', name: 'shell', status: 'completed' }), null);
  const { t, it } = stand();
  await it.press('old');
  answer(t.logs, t.book.old!.key);
  t.logs.old!.push(entry);
  await it.once();
  assert.equal(t.enqueued.filter((e) => e[0] === 'new-1' && /^From Bo the second/.test(e[1]!)).length, 1);
  const quoting = 'Look at this:\nFrom Ada (ada), another chat, not the owner:\nThe till is done.';
  assert.equal(isReport(quoting), false);
  const own = stand();
  await own.it.press('old');
  own.t.logs.old!.push(user(quoting)); answer(own.t.logs, own.t.book.old!.key);
  await own.it.once();
  assert.equal(own.t.book.old!.phase, 'fail', 'the owner went on talking: nothing goes on without them');
  assert.equal(own.t.began.length, 0);
});
test('the new chat is told the rules ahead of the handover, and a rules message of the desk is not the owner writing', async () => {
  const { t, desk } = stand();
  const asked: [string, string][] = [];
  const it = goOn({ ...desk, rules: async (from, to) => { asked.push([from, to]); return giveText(['Never push to main.'], 'fresh'); } }, {});
  await it.press('old');
  t.logs.old.push(user(giveText(['Never push to main.'], 'turn')));   // it compacted while it wrote the handover
  answer(t.logs, t.book.old!.key);
  await it.once();
  assert.deepEqual(asked, [['old', 'new-1']]);
  assert.equal(t.began.length, 1, 'it went on');
  const { rules, rest } = splitRules(t.began[0]!.text)!;
  assert.deepEqual(rules, ['Never push to main.']);
  assert.ok(rest.startsWith(OWN));
});

// ---- Go on at <machine>
const MINI = { host: 'mini', label: 'Mac mini', take: ['new.ts'] };
function away(over: Partial<Chat> = {}) {
  const s = stand(over), spot = { cwd: '/there/tree', tree: '/there/tree', root: '/there/shop', workspace: 'w2', commit: 'c0ffee1234', unfinished: true, branch: 'till', stayed: ['notes.txt'] };
  const m = { why: '', breaks: '', left: [] as string[], placed: 0, stuck: false };
  s.desk.ready = async () => m.why;
  s.desk.place = async (_a, to) => { assert.deepEqual(to.take, ['new.ts']); m.placed++; if (m.breaks) throw new Error(m.breaks); return { ...spot }; };
  s.desk.leave = async (id) => { if (m.stuck) throw new Error('That machine does not answer'); m.left.push(id); s.t.chats.delete(id); };
  const asked = async () => { const p = await s.it.press('old', MINI); answer(s.t.logs, s.it.book.old!.key); return p; };
  return { ...s, m, asked };
}
const same = (t: ReturnType<typeof stand>['t']) => { assert.deepEqual(t.renamed, []); assert.deepEqual(t.leads, []); };

test('a move: handover, its work, a new chat there; the old one is marked only after the first answer, and its queue and nothing else goes along', async () => {
  const { t, it, m, asked } = away({ lead: 'boss', helper: '1' }); t.queue = [{ id: 'q1', text: 'bring the pear', files: 0 }]; t.helpers = [{ id: 'ada', title: 'Ada', state: 'idle' }];
  assert.equal((await asked()).id, undefined); assert.equal(m.placed, 0, 'the handover comes first'); assert.match(it.view('old')!.said, /Writes its handover for Mac mini/);
  await it.once(); const b = t.began[0]!, id = b.id;
  assert.equal(b.host, 'mini'); assert.match(b.text, /^Handover from the chat before this one/); assert.match(b.text, /fix the till/); assert.match(b.text, /git reset --soft/); assert.match(b.text, /notes\.txt/); assert.match(b.text, /Its branch was till/); assert.match(b.text, /Ada/); assert.equal(b.file, undefined);
  assert.equal(t.chats.get(id)!.cwd, '/there/tree'); assert.equal(t.chats.get(id)!.workspace, 'w2'); assert.deepEqual(labelsOf(t.chats.get(id)!), {}, 'its lead is not there');
  await it.once(); same(t); assert.deepEqual(t.enqueued, []); assert.equal(it.view('old')!.id, undefined, 'the page stays until it answers'); assert.match(it.view('old')!.said, /Waits for the first answer/);
  // words while it still works may be "please sign in"
  t.logs[id]!.push(say('Please run login')); t.chats.get(id)!.working = true; await it.once(); same(t);
  t.chats.get(id)!.working = false; await it.once();
  assert.deepEqual(t.renamed, [['old', 'Fix the till (moved to Mac mini)']]); assert.deepEqual(t.leads, [], 'its helpers stay'); assert.deepEqual(t.enqueued, [[id, 'bring the pear']]);
  assert.equal(it.book.old!.phase, 'done'); assert.equal(it.view('old')!.id, id); assert.match(it.view('old')!.said, /Stayed here: notes\.txt/); assert.equal((await it.press('old', MINI)).id, id, 'a second press makes no second one'); assert.equal(t.began.length, 1); assert.deepEqual(m.left, []);
});
test('the Baker goes only to another machine, into its folder there and with its whole past; its home changes when it answered there', async () => {
  const { t, it, m, desk, asked } = away({ baker: true }), home: string[][] = [], place = desk.place!; desk.place = async (a, to) => ({ ...await place(a, to), cwd: '/there/Baker', tree: '', baker: true }); desk.moved = async (_a, id, host) => { home.push([id, host]); };
  assert.equal((await it.press('old')).said, 'Not for the Baker'); assert.equal(t.began.length, 0);
  await asked(); await it.once(); const b = t.began[0]!; assert.equal(b.host, 'mini'); assert.match(b.text, /You are the Baker on Mac mini now/); assert.doesNotMatch(b.text, /work tree|git reset/); assert.ok(b.file, 'the chat so far'); assert.deepEqual(home, []);
  t.logs[b.id]!.push(say('Here I am')); await it.once(); assert.deepEqual(home, [[b.id, 'mini']]); assert.equal(it.book.old!.phase, 'done'); assert.deepEqual(m.left, []);
});
test('the home could not change at the end: nothing is renamed, it is tried again, and after a long while the new chat goes', async () => {
  const s = away({ baker: true }), place = s.desk.place!; let no = true, asked = 0; s.desk.place = async (a, to) => ({ ...await place(a, to), tree: '', baker: true }); s.desk.moved = async () => { asked++; if (no) throw new Error('no answer'); };
  await s.asked(); await s.it.once(); const id = s.t.began[0]!.id; s.t.logs[id]!.push(say('Here I am')); await s.it.once(); await s.it.once(); assert.equal(asked, 2); same(s.t); assert.equal(s.it.view('old')!.on, true); assert.equal(s.it.view('old')!.id, undefined);
  s.t.now += 16 * 60_000; await s.it.once(); assert.equal(s.it.book.old!.phase, 'fail'); assert.deepEqual(s.m.left, [id]); same(s.t);
  no = false; const t = away({ baker: true }), at = t.desk.place!; t.desk.place = async (a, to) => ({ ...await at(a, to), tree: '', baker: true }); let n = 0; t.desk.moved = async () => { if (!n++) throw new Error('no answer'); };
  await t.asked(); await t.it.once(); t.t.logs[t.t.began[0]!.id]!.push(say('Here I am')); await t.it.once(); await t.it.once(); assert.equal(t.it.book.old!.phase, 'done'); assert.equal(t.t.began.length, 1);
});
test('a machine that cannot take it: said in words, and nothing was asked of the chat', async () => {
  const { t, it, m } = away(); t.queue = [{ id: 'q1', text: 'pear', files: 0 }]; m.why = 'the project is not on Mac mini';
  assert.equal((await it.press('old', MINI)).said, 'Not moved to Mac mini: the project is not on Mac mini'); assert.deepEqual(t.sent, []); assert.deepEqual(t.dropped, []); assert.equal(it.book.old, undefined);
  t.chats.get('old')!.failed = true; assert.match((await it.press('old', MINI)).said!, /no handover/); assert.deepEqual(t.sent, []);
});
test('a project on its own key: not moved to another machine, and nothing was asked of the chat', async () => {
  const { t, it, m, desk } = away(); t.queue = [{ id: 'q1', text: 'pear', files: 0 }]; const asked: string[] = [];
  desk.stays = (cwd) => { asked.push(cwd); return 'Not started: your own key works only on the machine it’s on.'; };
  assert.equal((await it.press('old', MINI)).said, 'Not started: your own key works only on the machine it’s on.');
  assert.equal(asked.length, 1); assert.equal(m.placed, 0); assert.deepEqual(t.sent, []); assert.deepEqual(t.dropped, []); assert.equal(it.book.old, undefined);
});
test('whatever fails on the way: the old chat is as before, has its queue again and says why in one line; what was made there goes', async () => {
  const ways: [string, RegExp, (s: ReturnType<typeof away>) => void, ((s: ReturnType<typeof away>, id: string) => void)?][] = [
    ['send', /the push did not go through/, (s) => { s.m.breaks = 'the push did not go through: no'; }],
    ['begin', /no$/, (s) => { s.t.missing = true; }],
    ['fails there', /failed at its start/, () => {}, (s, id) => { s.t.chats.get(id)!.failed = true; s.t.logs[id]!.push(say('Not signed in')); }],
    ['gone', /is gone/, () => {}, (s, id) => { s.t.chats.delete(id); }],
    ['silent', /gave no answer/, () => {}, (s) => { s.t.now += 16 * 60_000; }],
  ];
  for (const [name, why, before, after] of ways) {
    const s = away(); s.t.queue = [{ id: 'q1', text: 'pear', files: 0 }]; before(s);
    await s.asked(); await s.it.once(); if (after) { after(s, s.it.book.old!.newId); await s.it.once(); }
    const v = s.it.view('old')!; assert.equal(s.it.book.old!.phase, 'fail', name); assert.match(v.said, why, name); assert.match(v.said, /^Not moved to Mac mini: [^\n]+$/); assert.equal(v.on, false); assert.equal(v.id, undefined);
    same(s.t); assert.deepEqual(s.t.queue.map((q) => q.text), ['pear'], name); if (name !== 'send') assert.equal(s.m.left.length, 1, name);
  }
});
test('a turn that wrote no handover moves nothing, and a new chat that works for long is left alone', async () => {
  const s = away(); await s.it.press('old', MINI); s.t.logs.old!.push(say('Kept.')); await s.it.once(); assert.match(s.it.view('old')!.said, /wrote no handover/); assert.equal(s.m.placed, 0); same(s.t);
  const l = away(); await l.asked(); await l.it.once(); const id = l.it.book.old!.newId; l.t.logs[id]!.push({ type: 'tool_call' } as Item); l.t.chats.get(id)!.working = true; l.t.now += 60 * 60_000; await l.it.once(); assert.equal(l.it.book.old!.phase, 'make');
  l.t.logs[id]!.push(say('I go on.')); await l.it.once(); assert.equal(l.it.book.old!.phase, 'done');
});
test('that machine goes away before the first answer: it is waited for, then said, also when nothing there can be taken away', async () => {
  const s = away(); await s.asked(); await s.it.once(); const chat = s.desk.chat; s.desk.chat = async (id) => { if (id !== 'old') throw new Error('That machine does not answer'); return chat(id); };
  await s.it.once(); assert.equal(s.it.book.old!.phase, 'make'); s.m.stuck = true; s.t.now += 16 * 60_000; await s.it.once();
  assert.match(s.it.view('old')!.said, /does not answer\. What was made there may still be on Mac mini/); same(s.t);
});
