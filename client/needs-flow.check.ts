// node --test client/needs-flow.check.ts: a failed start stays on Needs You after the card is gone.
import assert from 'node:assert/strict';
import test from 'node:test';
import { installDom } from './smoke/dom.ts';

installDom({ html: '<html><body><div id="app"></div></body></html>', width: 400, height: 600, layout: 'page', parent: { postMessage() {} } });

const state = (approvals: object[]) => ({ threads: [{ id: 'd1', title: 'Sort the fruit', space: 'shop', machine: 'laptop' }], approvals, machines: [], phones: [], runs: [], answered: [] });

test('Needs You keeps why a start failed after the card is gone', async () => {
  const { noteFail, paint, clearFail } = await import('./windows/needs.ts');
  const id = 'ra:d1:flow-1', error = 'It changed, look again';
  paint(state([{ id, thread: 'd1', question: 'Start a workflow?', command: 'Sort', where: 'laptop', flow: { text: 'Sort', build: 'codex', review: 'claude' } }]) as never);
  noteFail(id, error);
  paint(state([]) as never);
  assert.match(document.body.textContent ?? '', /Sort the fruit: It changed, look again/, 'the error names the chat and stays after the card is gone');
  clearFail(id);
  paint(state([]) as never);
  assert.doesNotMatch(document.body.textContent ?? '', /It changed/, 'the next press clears it');
});
