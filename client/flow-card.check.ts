// node --test client/flow-card.check.ts: the card says Start a workflow, folds a long task, and has Start and No. The Baker's action always asks.
import assert from 'node:assert/strict';
import test from 'node:test';
import { installDom } from './smoke/dom.ts';
import { find, run } from './actions.ts';
import { choiceOf } from './flow-choice.ts';
import { flowCard, needBody, whoLine } from './flow-card.ts';
import type { AskView } from './agent-run.ts';
import { setRealProjects } from './store.ts';

installDom({ html: '<html><body></body></html>', width: 800, height: 600 });

const ask = (text: string): AskView => ({ ask: 'flow-1', kind: 'other', title: 'Start a workflow?', command: text, seq: 1, flow: { build: 'codex', review: 'claude' }, actions: [{ id: 'start', label: 'Start', ok: true }, { id: 'no', label: 'No', ok: false }] });

test('the card shows the task, who builds and who reviews, and only Start and No', () => {
  const said: string[] = [];
  const long = 'Sort the fruit.\n' + 'line '.repeat(80);
  const card = flowCard(ask(long), (_a, decision, text) => { said.push(decision + ' ' + (text ?? '')); })!;
  assert.equal(card.querySelector('.q')!.textContent, 'Start a workflow?');
  assert.match(card.querySelector('.cmd')!.textContent!, /…$/);
  assert.equal(card.querySelector('.where')!.textContent, whoLine('codex', 'claude'));
  assert.deepEqual([...card.querySelectorAll('[data-decide]')].map((b) => b.textContent), ['Start', 'No']);
  assert.equal(card.textContent!.includes('Everywhere') || card.textContent!.includes('Always'), false);
  (card.querySelector('[data-k="flow-more"]') as HTMLButtonElement).click();
  assert.equal(card.querySelector('.cmd')!.textContent, long);
  (card.querySelector('[data-decide="action:start"]') as HTMLButtonElement).click();
  assert.equal(said[0], 'action:start ' + JSON.stringify({ text: long, build: 'codex', review: 'claude' }));
  const short = flowCard(ask('Sort'), () => {})!;
  assert.equal(short.querySelector('[data-k="flow-more"]'), null);
  assert.equal(short.querySelector('.cmd')!.textContent, 'Sort');
  const cut = 'Sort the fruit into bowls, and write down which bowl each one went in, so the next person can check it.';
  const need = needBody(cut);
  assert.equal(need.querySelector('[data-k="flow-more"]')!.textContent, 'More');
  assert.notEqual(need.textContent, cut);
  (need.querySelector('[data-k="flow-more"]') as HTMLButtonElement).click();
  assert.equal(need.textContent, cut, 'what was cut can be read before Start');
  assert.equal(needBody('Short').querySelector('[data-k="flow-more"]'), null);
  const lines = 'one\ntwo\nthree\nfour\nfive';
  const many = flowCard(ask(lines), () => {})!;
  assert.equal(many.querySelector('.cmd')!.textContent, lines, 'a short task of many lines is not cut');
  assert.equal(many.querySelector('[data-k="flow-more"]'), null);
  const again = needBody(cut, 72, 'need-1');
  (again.querySelector('[data-k="flow-more"]') as HTMLButtonElement).click();
  assert.equal(needBody(cut, 72, 'need-1').textContent, cut, 'an unfolded task stays open');
});

test('the Baker\'s action always asks, is a run, and uses the form\'s choice', async () => {
  const a = find('workflow.start');
  assert.ok(a);
  assert.equal(a!.risk, 'run');
  assert.equal(a!.ask, true);
  assert.equal(choiceOf([{ runtime: 'grok' }, { runtime: 'claude' }]).build, 'grok');
  const calls: Record<string, unknown>[] = [];
  const desk = globalThis as { bakery?: { agents?: { runtimes: () => Promise<{ ok: boolean; data: { runtime: string; ok: boolean; modes: string[] }[] }> }; flow?: (op: string, o: Record<string, unknown>) => Promise<{ ok: boolean; data?: { id: string; title: string } }> } };
  desk.bakery = {
    agents: { runtimes: async () => ({ ok: true, data: [{ runtime: 'codex', ok: true, modes: ['default'] }, { runtime: 'claude', ok: true, modes: ['default'] }] }) },
    flow: async (op, o) => { calls.push({ op, ...o }); return { ok: true, data: { id: 'r1', title: 'Sort the fruit' } }; },
  };
  setRealProjects([{ id: 'shop', path: '/work/shop', color: 'yellow', title: 'shop' }]);
  const e = await run('workflow.start', { project: 'shop', text: 'Sort the fruit' }, 'baker');
  assert.equal(e.ok, true);
  assert.equal(e.text, 'Sort the fruit');
  assert.equal(calls[0]?.op, 'start');
  assert.equal(calls[0]?.build, 'codex');
  assert.equal(calls[0]?.review, 'claude');
  assert.equal('recipe' in (calls[0] ?? {}), false);
  assert.equal(calls[0]?.project, 'shop');
});
