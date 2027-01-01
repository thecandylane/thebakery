// Each rule of what a chat cost. A stand-in usage object: no engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearHelpers, heldHelpers, helpersSnapshot, money, planPays, priceOf, remember, restoreHelpers, usageOf } from './cost.ts';

test('the cost is passed on when the window is unknown, and a crash zero keeps the last value above zero', () => {
  const bare = usageOf('bare', { inputTokens: 3, outputTokens: 4, totalCostUsd: 1.2 });
  assert.deepEqual(bare, { in: 3, out: 4, cost: 1.2 }, 'no window, the cost still goes');
  assert.equal(usageOf('bare', { totalCostUsd: 0 })!.cost, 1.2, 'zero after a crash keeps the last value');
  assert.equal(usageOf('bare', {})!.cost, 1.2, 'a reading that drops the field keeps it too');
  assert.equal(usageOf('none', { inputTokens: 1 }), null, 'never told: nothing');
  assert.equal(usageOf('zero', { totalCostUsd: 0 })!.cost, 0, 'a first zero is a told zero, not a kept one');
  const both = usageOf('win', { contextWindowUsedTokens: 9, contextWindowMaxTokens: 10, totalCostUsd: 0.5 });
  assert.deepEqual(both, { in: 0, out: 0, ctx: 9, max: 10, cost: 0.5 });
});

test('below one cent nothing is shown, never $0.00, and a plan that pays is named only then', () => {
  assert.equal(money(0), null);
  assert.equal(money(0.009), null);
  assert.equal(money(0.01), '$0.01');
  assert.equal(money(1.2), '$1.20');
  assert.equal(money(1.234), '$1.23');
  assert.equal(planPays('Max'), true);
  assert.equal(planPays('Pro'), true);
  assert.equal(planPays('API'), false);
  assert.equal(planPays('pay as you go'), false);
  assert.equal(planPays(''), false);
  assert.equal(planPays(undefined), false);
});

test('helpers by lead, each once; an unknown one reads over; a program that tells no cost has no price', () => {
  const own = { cost: 1.2, told: true };
  const one = priceOf(own, [], true);
  assert.equal(one.line, '$1.20');
  assert.equal(one.tip, 'at list price, your plan pays');
  assert.equal(priceOf(own, [], false).tip, '', 'no plan: the phrase is not said');
  const sum = priceOf(own, [{ id: 'h', cost: 2.2, told: true }, { id: 'h', cost: 9, told: true }], false);
  assert.equal(sum.line, '$1.20', 'the line is this chat, not the sum');
  assert.equal(sum.tip, 'with helpers $3.40');
  const over = priceOf(own, [{ id: 'h', cost: 2.2, told: true }, { id: 'x', told: false }], true);
  assert.equal(over.line, '$1.20');
  assert.equal(over.tip, 'at list price, your plan pays · with helpers over $3.40');
  const none = priceOf({ told: false }, [], false);
  assert.equal(none.line, '');
  assert.equal(none.tip, 'no price');
  assert.equal(priceOf({ told: false }, [{ id: 'h', cost: 3.4, told: true }], false).line, '', 'this chat told none: nothing on the line');
  assert.match(priceOf({ told: false }, [{ id: 'h', cost: 3.4, told: true }], false).tip, /with helpers over \$3\.40/);
  assert.equal(remember('fresh-id', 0), 0);
  heldHelpers('lead', [{ id: 'ada', cost: 2.2, told: true }]);
  const still = priceOf(own, heldHelpers('lead', []), false);
  assert.equal(still.tip, 'with helpers $3.40', 'a closed helper goes on counting');
  heldHelpers('other', [{ id: 'bee', told: false }]);
  assert.match(priceOf(own, heldHelpers('other', []), false).tip, /with helpers over \$1\.20/, 'gone, and never told: over');
  heldHelpers('moved', [{ id: 'ada', cost: 2.2, told: true }]);
  assert.equal(priceOf(own, heldHelpers('moved', [], ['ada']), false).tip, '', 'a helper that changed lead no longer counts here');
  const snap = helpersSnapshot();
  clearHelpers();
  assert.equal(priceOf(own, heldHelpers('other', []), false).tip, '', 'a restart with no memory forgets them');
  restoreHelpers(snap);
  assert.match(priceOf(own, heldHelpers('other', []), false).tip, /with helpers over \$1\.20/, 'the saved memory still says over');
});
