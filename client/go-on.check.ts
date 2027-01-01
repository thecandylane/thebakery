// The row is not on the phone, not on a workflow run, and only the page that pressed goes over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mayGo, markPressed, takeFresh } from './go-on.ts';

test('no row on the phone, on a workflow run, or for the Baker', () => {
  assert.equal(mayGo('a', { baker: 'baker', phone: false }), true);
  assert.equal(mayGo('a', { baker: 'baker', phone: true }), false);
  assert.equal(mayGo('a', { baker: 'baker', run: 'r1' }), false);
  assert.equal(mayGo('baker', { baker: 'baker' }), false);
  assert.equal(mayGo('', { baker: 'baker' }), false);
});

test('a page that did not press does not go over, and a reload forgets the press', () => {
  const gone: string[] = [];
  takeFresh('old', 'new-1', (id) => gone.push(id));
  assert.deepEqual(gone, [], 'another page, or this page after a reload');
  markPressed('old');
  takeFresh('old', 'new-1', (id) => gone.push(id));
  assert.deepEqual(gone, ['new-1']);
  takeFresh('old', 'new-1', (id) => gone.push(id));
  assert.deepEqual(gone, ['new-1'], 'once');
});
