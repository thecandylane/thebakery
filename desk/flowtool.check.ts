// node --test desk/flowtool.check.ts: the desk shows one card and starts only what that card showed, once. The plugin is not asked to start anything.
import assert from 'node:assert/strict';
import test from 'node:test';
import { heldBack } from './flows.ts';
import { askShape, due, flushAnswers, keepAnswer, onPress, owedAnswers, placeOf, prepare, see, cardsFor, toChat, type Facts, type Want } from './flowtool.ts';

const programs = [{ runtime: 'codex' }, { runtime: 'claude' }, { runtime: 'grok' }];
const place = { project: 'shop', space: 'shop-main', host: '', root: '/work/shop', main: '/work/shop' };
const facts = (more: Partial<Facts> = {}): Facts => ({ engine: true, waiting: '', files: 0, programs, place, inRun: false, recipe: '', ...more });
const want = (more: Partial<Want> = {}): Want => ({ id: 'flow-1', chat: 'c1', text: 'Sort the fruit', build: '', review: '', cwd: '/work/shop', at: 1, ...more });

test('the words a run refuses are the ones a card is refused with', () => {
  assert.equal(heldBack({ engine: false, waiting: '', files: 0 }), 'The engine is not here yet');
  assert.equal(heldBack({ engine: true, waiting: 'work', files: 0 }), 'A run is at work in this space');
  assert.equal(heldBack({ engine: true, waiting: 'needs', files: 0 }), 'A run here waits for you');
  assert.equal(heldBack({ engine: true, waiting: '', files: 2 }), 'This space has changes. Commit them first.');
  assert.equal(heldBack({ engine: true, waiting: '', files: 0, from: true }), 'It changed nothing');
  assert.equal(heldBack({ engine: true, waiting: '', files: 1, from: true, stopped: true }), 'You stopped a run on these changes');
});

test('left out, the form\'s choice; a named program is kept; an unknown one is refused before a card', () => {
  const open = prepare(want(), facts());
  assert.equal(open.card?.build, 'codex');
  assert.equal(open.card?.review, 'claude');
  assert.equal(open.card?.project, 'shop');
  assert.equal(prepare(want({ build: 'grok', review: 'codex' }), facts()).card?.build, 'grok');
  assert.equal(prepare(want({ build: 'nope' }), facts()).why, 'unknown program');
  assert.equal(prepare(want(), facts({ engine: false })).why, 'The engine is not here yet');
  assert.equal(prepare(want(), facts({ waiting: 'work' })).why, 'A run is at work in this space');
  assert.equal(prepare(want(), facts({ files: 3 })).why, 'This space has changes. Commit them first.');
  assert.equal(prepare(want(), facts({ inRun: true })).why, 'This chat is in a workflow');
  assert.equal(prepare(want(), facts({ place: null })).why, 'This space is not there');
  assert.equal(prepare(want(), facts({ place: { ...place, offline: 'Mini is offline' } })).why, 'Mini is offline');
  assert.ok(!prepare(want(), facts({ files: 1 })).card, 'a refusal has no card');
});

test('the card has Start and No, and no Everywhere or Always', () => {
  const card = prepare(want(), facts()).card!;
  const shape = askShape(card);
  assert.equal(askShape(prepare(want({ text: 'a\nb\tc' }), facts()).card!).command, 'a\nb\tc');
  assert.equal(shape.title, 'Start a workflow?');
  assert.deepEqual(shape.actions.map((a) => a.label), ['Start', 'No']);
  assert.equal(JSON.stringify(shape).includes('Everywhere') || JSON.stringify(shape).includes('Always'), false);
  assert.equal('recipe' in card, false);
});

test('a press starts only what the card showed, once, and a changed text starts nothing', async () => {
  const started: string[] = [];
  const told: string[] = [];
  const w = want({ id: 'flow-press', text: 'Sort the fruit' });
  await Promise.all(see([w], async () => facts(), async (_id, _chat, why) => { told.push(why); }));
  assert.equal(cardsFor('c1').length, 1);
  const card = prepare(w, facts()).card!;
  assert.equal(onPress('flow-press', { do: 'action:start', text: card.text, build: card.build, review: card.review }).other, true, 'a press that names no chat is refused');
  assert.equal(cardsFor('c1').length, 1);
  assert.equal(onPress('flow-press', { do: 'action:start', text: card.text, build: card.build, review: card.review, chat: 'other' }).said, "That card is another chat's");
  assert.equal(cardsFor('c1').length, 1, 'a card of another chat is not taken');
  const changed = onPress('flow-press', { do: 'action:start', text: 'Sort the pears', build: card.build, review: card.review, chat: 'c1' });
  assert.equal(changed.said, 'It changed, look again');
  assert.equal(changed.start, undefined);
  assert.equal(cardsFor('c1')[0]?.command, 'Sort the fruit', 'the card is made anew from what is asked now');
  assert.deepEqual(onPress('flow-press', { do: 'action:everywhere', text: card.text, build: card.build, review: card.review, chat: 'c1' }), {});
  assert.deepEqual(onPress('flow-press', { do: 'action:always', text: card.text, build: card.build, review: card.review, chat: 'c1' }), {});
  const go = onPress('flow-press', { do: 'action:start', text: card.text, build: card.build, review: card.review, chat: 'c1' });
  assert.equal(go.start?.text, 'Sort the fruit');
  assert.equal(go.start?.build, 'codex');
  assert.equal('recipe' in (go.start ?? {}), false);
  started.push(go.start!.text);
  assert.equal(onPress('flow-press', { do: 'action:start', text: card.text, build: card.build, review: card.review, chat: 'c1' }).said, 'That card is gone', 'a press on a missing card says so');
  assert.deepEqual(started, ['Sort the fruit']);
  assert.deepEqual(told, []);
});

test('a text that changes under the card starts nothing', async () => {
  const w = want({ id: 'flow-live', text: 'Keep this' });
  await Promise.all(see([w], async () => facts(), async () => {}));
  const card = { text: 'Keep this', build: 'codex', review: 'claude' };
  await Promise.all(see([{ ...w, text: 'Changed' }], async () => facts(), async () => {}));
  const changed = onPress('flow-live', { do: 'action:start', text: card.text, build: card.build, review: card.review, chat: 'c1' });
  assert.equal(changed.said, 'It changed, look again');
  assert.equal(changed.start, undefined);
  assert.equal(cardsFor('c1').find((c) => c.id === 'flow-live')?.command, 'Changed', 'the card is made anew from what is asked now');
});

test('No tells the chat and starts nothing', async () => {
  await Promise.all(see([want({ id: 'flow-no', chat: 'c2' })], async () => facts(), async () => {}));
  const r = onPress('flow-no', { do: 'action:no', chat: 'c2' });
  assert.equal(r.said, 'No');
  assert.equal(toChat({ no: true }), 'The owner said no.');
  assert.equal(toChat({ title: 'Sort the fruit', id: 'r1' }), 'Started: Sort the fruit (run r1)');
  assert.equal(toChat({ why: 'This space has changes. Commit them first.' }), 'Not started: This space has changes. Commit them first.');
  assert.equal(r.start, undefined);
  assert.equal(onPress('flow-no', { do: 'action:start', text: 'Sort the fruit', build: 'codex', review: 'claude', chat: 'c2' }).said, 'That card is gone');
});

test('an empty list clears that machine\'s cards, and not another machine\'s', async () => {
  await Promise.all(see([want({ id: 'flow-here', chat: 'here' })], async () => facts(), async () => {}, ''));
  await Promise.all(see([want({ id: 'flow-there', chat: 'there' })], async () => facts({ place: { ...place, host: 'mini' } }), async () => {}, 'mini'));
  assert.equal(cardsFor('here').length + cardsFor('there').length, 2);
  await Promise.all(see([], async () => facts(), async () => {}, ''));
  assert.equal(cardsFor('here').length, 0);
  assert.equal(cardsFor('there').length, 1, 'the other machine\'s card stays');
});

test('a desk that cannot run it does not end the card, and says why', async () => {
  const told: string[] = [], noted: string[] = [];
  await Promise.all(see([want({ id: 'flow-skip', chat: 'skip' })], async () => facts({ skip: true, blocked: 'The engine is not here yet' }), async (_id, _chat, why) => { told.push(why); }, '', { cannot: (_id, _chat, why) => noted.push(why) }));
  assert.deepEqual([told, noted], [[], ['The engine is not here yet']]);
  await Promise.all(see([want({ id: 'flow-git', chat: 'git' })], async () => facts({ blocked: 'This space is not there' }), async (_id, _chat, why) => { told.push(why); }, '', { cannot: (_id, _chat, why) => noted.push(why) }));
  assert.deepEqual(told, [], 'git not answering does not end the card');
  assert.deepEqual(noted, ['The engine is not here yet', 'This space is not there']);
});

test('a work tree outside the folder is that project\'s, and no git list is a refusal', () => {
  assert.deepEqual(placeOf('/work/shop-wt', { id: 'shop', path: '/work/shop' }, [{ id: 'shop-wt', path: '/work/shop-wt' }]), { space: 'shop-wt', root: '/work/shop-wt' });
  assert.deepEqual(placeOf('/work/shop/src', { id: 'shop', path: '/work/shop' }, null), { why: 'This space is not there' });
  assert.deepEqual(placeOf('/elsewhere', null, []), { skip: true });
});

test('a started run is not told as not started when only the telling fails', async () => {
  const said = toChat({ title: 'Sort the fruit', id: 'r1' });
  keepAnswer({ host: '', id: 'flow-owed', chat: 'c1', said }, async () => { throw new Error('engine down'); });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(owedAnswers().find((a) => a.id === 'flow-owed')?.said, said);
  assert.doesNotMatch(owedAnswers().find((a) => a.id === 'flow-owed')?.said ?? '', /Not started/);
  await flushAnswers(async () => {});
  assert.equal(owedAnswers().some((a) => a.id === 'flow-owed'), false);
});

test('a list is sent again after a minute, and at once when it changes', () => {
  const now = 1_000_000;
  assert.equal(due(undefined, '[]', now), true);
  assert.equal(due({ value: '[]', at: now }, '[]', now + 1000), false);
  assert.equal(due({ value: '[]', at: now }, '[{}]', now + 1000), true);
  assert.equal(due({ value: '[]', at: now }, '[]', now + 60000), true);
});

test('a refusal is told before a card is shown', async () => {
  const told: string[] = [];
  await Promise.all(see([want({ id: 'flow-busy', chat: 'c3' })], async () => facts({ waiting: 'work' }), async (_id, _chat, why) => { told.push(why); }));
  assert.deepEqual(told, ['A run is at work in this space']);
  assert.equal(cardsFor('c3').length, 0);
});
