// The pure parts of find in a chat: where the words stand, and the hit it starts on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hitsOf, startOf } from './chat-find.ts';

test('hits: case aside, never overlapping, places kept', () => {
  assert.deepEqual(hitsOf('Cart, cart and CART', 'cart'), [0, 6, 15]);
  assert.deepEqual(hitsOf('aaaa', 'aa'), [0, 2]);
  assert.deepEqual(hitsOf('anything', ''), []);
  assert.deepEqual(hitsOf('İx x', 'x'), [1, 3], 'a letter whose lower case is longer keeps its place');
  assert.deepEqual(hitsOf('a 😀 b', 'b'), [5]);
});
test('it starts on the last hit above the end of the view, else the first', () => {
  assert.equal(startOf([], 100), -1);
  assert.equal(startOf([10, 50, 120], 100), 1);
  assert.equal(startOf([150, 200], 100), 0);
  assert.equal(startOf([10, 20], 100), 1);
});
