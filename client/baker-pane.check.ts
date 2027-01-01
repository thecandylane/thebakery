// What the Baker widget remembers: where it sits, how wide the dock is, and whether its own window was up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOCK_MAX, DOCK_MIN, DOCK_W, mergePrefs } from './settings.ts';

test('the widget starts docked at 420 px, and a saved shape that is bad falls back', () => {
  assert.deepEqual(mergePrefs(null), { place: 'dock', w: DOCK_W, up: false });
  assert.deepEqual(mergePrefs({ place: 'pop', w: 500.4, up: true }), { place: 'pop', w: 500, up: true });
  assert.deepEqual(mergePrefs({ place: 'float' }), { place: 'float', w: DOCK_W, up: false });
  assert.deepEqual(mergePrefs({ place: 'left', w: 'wide', up: 'yes' }), { place: 'dock', w: DOCK_W, up: false });
  assert.equal(mergePrefs({ w: 10 }).w, DOCK_MIN);
  assert.equal(mergePrefs({ w: 99999 }).w, DOCK_MAX);
  assert.equal(mergePrefs({ w: NaN }).w, DOCK_W);
  assert.deepEqual(mergePrefs([]), { place: 'dock', w: DOCK_W, up: false });
});
