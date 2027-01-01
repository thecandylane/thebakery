// node --test desk/engine/flowtool.check.ts: a chat can ask, and cannot start. One card, five a day, a helper and a run's own chat are refused, and look stays in the project.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { answerAsk, askOwner, asksOf } from './server/cards.ts';
import { askFlow, bindFlows, doneFlow, dropFlow, flowLook, LOST, noteCannot, noteShown, openFlow, refuseFlow, setRuns, takeFlow, wantsOf, type FlowAgent } from './server/flowtool.ts';

const home = mkdtempSync(join(tmpdir(), 'flowtool-'));
bindFlows(home);
const me = (id: string, more: Partial<FlowAgent> = {}): FlowAgent => ({ id, cwd: '/work/shop', parentAgentId: null, ...more });
const ask = (id: string, text: string, more: { build?: string; review?: string; cwd?: string } = {}) => askFlow(me(id, more.cwd ? { cwd: more.cwd } : {}), { text, build: more.build, review: more.review, recipe: ['not', 'steps'] }, { now: new Date().setHours(12, 0, 0, 0), wait: 40 });

test('a helper asks for none, and a chat in a run asks for none; its lead can', async () => {
  await assert.rejects(() => askFlow(me('h', { parentAgentId: 'lead' }), { text: 'go' }, { wait: 20 }), /A helper asks for none/);
  await assert.rejects(() => askFlow(me('in', { labels: { 'bakery.run': 'r1' } }), { text: 'go' }, { wait: 20 }), /This chat is in a workflow/);
  const p = askFlow(me('lead'), { text: 'Go', cwd: '/work/other', project: 'other' }, { wait: 40 });
  assert.equal(wantsOf().find((w) => w.chat === 'lead')?.cwd, '/work/shop', 'the project is the chat\'s, never the call\'s');
  doneFlow(wantsOf().find((w) => w.chat === 'lead')!.id, 'lead', 'No');
  assert.equal(await p, 'The owner said no.');
});

test('one open card a chat, and an open question is that card', async () => {
  const p = ask('one', 'First');
  await assert.rejects(() => ask('one', 'Second'), /One open card a chat/);
  assert.equal(openFlow('one'), true);
  assert.equal('recipe' in (wantsOf().find((w) => w.chat === 'one') ?? {}), false, 'the steps are never the chat\'s');
  dropFlow('one');
  await p;
  const q = askOwner('q1', 'Lead', 'Go?', ['Yes'], false, 30);
  await assert.rejects(() => ask('q1', 'A workflow'), /One open card a chat/);
  answerAsk(asksOf('q1')[0]!.id, 'q1', 'Yes');
  assert.equal(await q, 'Yes');
});

test('five asks a day, then Ask the owner', async () => {
  for (let i = 0; i < 5; i++) {
    const p = ask('day', 'Task ' + i);
    doneFlow(wantsOf().find((w) => w.chat === 'day')!.id, 'day', 'No');
    assert.equal(await p, 'The owner said no.');
  }
  await assert.rejects(() => ask('day', 'Task 6'), /Ask the owner/);
});

test('a refusal before a card is not one of the five', async () => {
  for (let i = 0; i < 5; i++) {
    const p = ask('refused', 'No card ' + i);
    const w = wantsOf().find((x) => x.chat === 'refused')!;
    refuseFlow(w.id, 'refused', 'A run is at work in this space');
    assert.equal(await p, 'Not started: A run is at work in this space');
  }
  const next = ask('refused', 'This one gets a card');
  assert.equal(wantsOf().some((w) => w.chat === 'refused'), true);
  dropFlow('refused');
  await next;
});

test('a press is taken once', async () => {
  const p = ask('once', 'Take this');
  const w = wantsOf().find((x) => x.chat === 'once')!;
  assert.equal(takeFlow(w.id, 'once', 'desk-a', 1_000), true);
  assert.equal(takeFlow(w.id, 'once', 'desk-a', 1_000), true, 'the same desk can take a lost reply again');
  assert.equal(takeFlow(w.id, 'once', 'desk-b', 1_000), false);
  assert.equal(wantsOf(1_000).some((x) => x.chat === 'once'), false, 'a taken request is not an open card');
  wantsOf(1_000 + 2 * 60_000);
  assert.equal(await p, LOST);
});

test('a desk that cannot run it is heard after a minute, and a shown card is not ended by another desk', async () => {
  const lone = askFlow(me('lone'), { text: 'No desk' }, { now: 5_000, wait: 20 });
  const w = wantsOf(5_000).find((x) => x.chat === 'lone')!;
  noteCannot(w.id, 'lone', 'The engine is not here yet');
  assert.equal(wantsOf(5_000 + 30_000).some((x) => x.id === w.id), true, 'not yet a minute');
  wantsOf(5_000 + 60_000);
  assert.equal(await lone, 'Not started: The engine is not here yet');
  const held = askFlow(me('held'), { text: 'Shown' }, { now: 9_000, wait: 20 });
  const s = wantsOf(9_000).find((x) => x.chat === 'held')!;
  noteShown(s.id, 'held');
  noteCannot(s.id, 'held', 'This space is not there');
  assert.equal(wantsOf(9_000 + 120_000).some((x) => x.id === s.id), true, 'a shown card is not ended by another desk');
  dropFlow('held');
  await held;
});

test('old counts are not kept', async () => {
  const yesterday = Date.now() - 86400000;
  const p = askFlow(me('old'), { text: 'Yesterday' }, { now: yesterday, wait: 20 });
  doneFlow(wantsOf().find((w) => w.chat === 'old')!.id, 'old', 'No');
  await p;
  const next = ask('old', 'Today');
  const raw = JSON.parse(readFileSync(join(home, 'bakery-fence', 'flows.json'), 'utf8'));
  const day = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  assert.equal(raw.asked.some(([, n]: [string, { day: string }]) => n.day === day(yesterday)), false, 'yesterday\'s count is gone');
  assert.equal(raw.asked.every(([, n]: [string, { day: string }]) => n.day === day(Date.now())), true);
  dropFlow('old');
  await next;
});

test('a task keeps its lines, and one over 20,000 characters says so', async () => {
  const text = 'Sort the fruit\ninto bowls\tnow';
  const p = askFlow(me('lines'), { text: text + '\u0000\u0007' }, { now: Date.parse('2026-12-23T12:00:00'), wait: 20 });
  assert.equal(wantsOf().find((w) => w.chat === 'lines')?.text, text);
  dropFlow('lines');
  await p;
  await assert.rejects(() => askFlow(me('blank'), { text: '  \n\t' }, { wait: 20 }), /Say what to do/);
  await assert.rejects(() => askFlow(me('long'), { text: 'x'.repeat(20001) }, { wait: 20 }), (e: unknown) => e instanceof Error && /20,000/.test(e.message) && !/Say what to do/.test(e.message));
});

test('still waiting, and the same words take the answer', async () => {
  const late = askFlow(me('wait'), { text: 'Wait?' }, { wait: 15 });
  assert.equal(await late, 'still waiting, call again with the same words');
  const id = wantsOf().find((w) => w.chat === 'wait')!.id;
  doneFlow(id, 'wait', 'Sort the fruit');
  assert.equal(await askFlow(me('wait'), { text: 'Wait?' }, { wait: 15 }), 'Sort the fruit');
  assert.equal(wantsOf().some((w) => w.chat === 'wait'), false);
});

test('look lists this project\'s runs, and a run\'s steps, and not another project\'s', () => {
  const now = Date.parse('2026-12-23T12:00:00');
  setRuns('desk-a', [
    { project: '/work/shop', id: 'r1', title: 'Sort\nthe fruit', state: 'running', at: Date.parse('2026-12-23T11:00:00'), steps: [{ name: 'Build', state: 'done' }, { name: 'Review', state: 'not yet' }], waits: '' },
    { project: '/work/other', id: 'r2', title: 'Secret', state: 'needs', at: Date.parse('2026-12-23T11:00:00'), steps: [{ name: 'Build', state: 'done' }], waits: 'Approve' },
  ], now);
  assert.match(flowLook('/work/shop', undefined, now)!, /^r1 {2}Sort the fruit {2}running {2}60$/);
  assert.doesNotMatch(flowLook('/work/shop', undefined, now)!, /Secret|r2/);
  assert.equal(flowLook('/work/shop', 'r1', now), 'Sort\nthe fruit\nBuild  done\nReview  not yet\nwaits: nothing');
  assert.equal(flowLook('/work/shop', 'r2', now), null);
  assert.match(flowLook('/work/other', 'r2', now)!, /waits: Approve/);
  setRuns('desk-b', [{ project: '/work/shop', id: 'r1', title: 'Sort\nthe fruit', state: 'running', at: now, steps: [], waits: '' }], now + 1000);
  const lines = flowLook('/work/shop', undefined, now + 1000)!;
  assert.equal(lines.split('r1').length - 1, 1, 'a run is listed once');
  setRuns('desk-old', [{ project: '/work/shop', id: 'r9', title: 'Old', state: 'running', at: now, steps: [], waits: '' }], now - 200_000);
  assert.doesNotMatch(flowLook('/work/shop', undefined, now + 1000) ?? '', /r9/, 'a look drops a list that has gone quiet');
});
