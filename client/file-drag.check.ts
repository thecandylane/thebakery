// A file dragged from a list onto a chat: what the message gets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { putAt, refOf } from './file-drag.ts';

const raw = (o: object) => JSON.stringify({ space: 'shop-main', machine: 'laptop', root: '/work/shop', path: 'src/cart.ts', ...o });
test('the path: the space own in the same space, whole elsewhere on the machine, none on another machine', () => {
  assert.equal(refOf(raw({}), 'shop-main', 'laptop'), 'src/cart.ts');
  assert.equal(refOf(raw({ root: '/work/shop/' }), 'shop-fix', 'laptop'), '/work/shop/src/cart.ts');
  assert.equal(refOf(raw({}), 'shop@Server-main', 'srv_1'), null);
  assert.equal(refOf('not json', 'shop-main', 'laptop'), null);
  assert.equal(refOf(raw({ path: '' }), 'shop-main', 'laptop'), null);
});
test('it goes in at the caret, with a space before it when a word stands there', () => {
  assert.deepEqual(putAt('', 0, 'a.ts'), { text: '@a.ts ', at: 6 });
  assert.deepEqual(putAt('look at', 7, 'a.ts'), { text: 'look at @a.ts ', at: 14 });
  assert.deepEqual(putAt('look at ', 8, 'a.ts'), { text: 'look at @a.ts ', at: 14 });
  assert.deepEqual(putAt('fix  now', 4, 'a.ts'), { text: 'fix @a.ts now', at: 10 });
});
