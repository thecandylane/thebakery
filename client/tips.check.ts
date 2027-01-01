import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordOf } from './tips.ts';

test('an icon gets its word; a control that says it already gets none', () => {
  assert.equal(wordOf('Attach', 'Attach', ''), 'Attach');
  assert.equal(wordOf('', 'Fold to the rail', '<'), 'Fold to the rail');
  assert.equal(wordOf('Effort', 'Effort: High', 'High▾'), 'Effort');
  assert.equal(wordOf('Terminal', '', '▣ Terminal'), '');
  assert.equal(wordOf('', '', '×'), '');
});
