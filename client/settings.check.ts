import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSettings, defaults, MAX_MADE, SETTINGS_KEY, SIDE_MIN, SIDE_MAX, TRAY } from './settings.ts';
import { LOOKS } from './looks.ts';

test('garbage gives the defaults, and glass is the default look', () => {
  for (const bad of [undefined, null, 5, 'x', [], true, { made: 3, win: 7 }]) {
    assert.deepEqual(mergeSettings(bad), defaults());
  }
  assert.equal(defaults().win, 'glass');
  assert.equal(SETTINGS_KEY, 'bakery.settings.v1');
});

test('valid fields are kept, bad ones fall back one by one', () => {
  const good = {
    win: 'paper', rate: 30, sound: false, calm: true, fish: true, time: 'dusk', scene: 'city', made: ['atlantis'], stock: { sea: { crab: 0, fish: 20 } },
    marks: 'christmas', ground: 'glass', text: 'pixel', power: 'on', side: { w: 300, fold: 'rail', group: 'project' }, tray: ['clock', 'load'], pins: ['baker', 'w:creature', 'map'], pinProjects: ['shop-site'],
  } as const;
  assert.deepEqual(mergeSettings(good), good);
  const d = defaults();
  const part = mergeSettings({ win: 'neon', rate: 24, sound: 'yes', calm: 1, fish: 'on', time: 'noon', scene: 'a b', made: 'x', marks: 'neon', power: 'max', side: 'wide', tray: 'clock', pins: 'map', pinProjects: 7, stock: { sea: { crab: 'two', 'a b': 3 }, north: 4 } });
  assert.deepEqual(part, d);
  assert.deepEqual(mergeSettings({ stock: { sea: { fish: 5000, crab: -3, eel: 2.4 } } }).stock, { sea: { fish: 99, crab: 0, eel: 2 } });
  assert.equal(mergeSettings({ win: 'paper', rate: 99 }).win, 'paper');
  assert.equal(mergeSettings({ win: 'paper', rate: 99 }).rate, 60);
  assert.equal(mergeSettings({ scene: 'x'.repeat(25) }).scene, d.scene);
  assert.equal(mergeSettings({ win: 'constructor' }).win, 'glass');
});

test('a saved desk (the Bakery | Baker toggle is gone) is ignored on load', () => {
  assert.equal('desk' in mergeSettings({ desk: 'baker' }), false);
  assert.deepEqual(mergeSettings({ desk: 'baker', win: 'paper' }), { ...defaults(), win: 'paper' });
});

test('made scenes: trimmed, unique, strings only, at most 12, the newest kept', () => {
  const m = mergeSettings({ made: [' atlantis ', 'Atlantis', 4, null, '', '   ', 'kelp forest', 'x'.repeat(80)] });
  assert.deepEqual(m.made, ['atlantis', 'kelp forest', 'x'.repeat(60)]);
  const many = mergeSettings({ made: Array.from({ length: 20 }, (_, i) => `scene ${i}`) });
  assert.equal(many.made.length, MAX_MADE);
  assert.equal(many.made[0], 'scene 8');
  assert.equal(many.made.at(-1), 'scene 19');
});

test('the sidebar: numbers are pulled into range, a bad field falls back alone', () => {
  const d = defaults().side;
  assert.deepEqual(mergeSettings({ side: { w: 9999, fold: 'bar' } }).side, { ...d, w: SIDE_MAX, fold: 'bar' });
  assert.equal(mergeSettings({ side: { w: 1 } }).side.w, SIDE_MIN);
  assert.equal(mergeSettings({ side: { w: 250.6 } }).side.w, 251);
  for (const w of [NaN, Infinity, '300', null]) assert.equal(mergeSettings({ side: { w } }).side.w, d.w);
  assert.deepEqual(mergeSettings({ side: { fold: 'gone', group: 'x' } }).side, d);
  assert.equal(d.group, 'machine');
  assert.equal(mergeSettings({ side: { group: 'project' } }).side.group, 'project');
  assert.equal(mergeSettings({ side: { group: 'constructor' } }).side.group, 'machine');
  assert.equal(mergeSettings({ side: [] }).side.w, d.w);
  assert.deepEqual(mergeSettings({ side: { w: 300, split: 30, fold: 'rail', sort: 'priority', group: 'project' } }).side, { w: 300, fold: 'rail', group: 'project' }, 'saved with a sort and a divider, as it once was: the rest still loads');
});

test('the tray keeps known modules once each, in the saved order; empty is allowed', () => {
  assert.deepEqual(defaults().tray, ['sound', 'clock']);
  assert.deepEqual(mergeSettings({ tray: ['load', 'clock', 'load', 'ghost', 5, '__proto__', 'sound'] }).tray, ['load', 'clock', 'sound']);
  assert.deepEqual(mergeSettings({ tray: [] }).tray, []);
  assert.deepEqual(mergeSettings({ tray: ['sound', 'load', 'clock'] }).tray, ['sound', 'load', 'clock']);   // the clock can sit anywhere
  assert.deepEqual(mergeSettings({ tray: ['clock', 'sound'] }).tray, ['clock', 'sound']);
  assert.ok(defaults().tray.every((t) => TRAY.includes(t)));
});

test('pins: known windows and widget windows once each, in order; projects are any strings; empty is allowed', () => {
  assert.deepEqual(defaults().pins, ['machines', 'map', 'terminal', 'baker']);
  assert.deepEqual(defaults().pinProjects, []);
  assert.deepEqual(mergeSettings({ pins: ['baker', 'ghost', 5, 'map', 'baker', 'w:fish', '__proto__', null, 'w:'] }).pins, ['baker', 'map', 'w:fish', 'w:']);
  assert.deepEqual(mergeSettings({ pins: [] }).pins, []);
  assert.deepEqual(mergeSettings({ pinProjects: ['b', 'a', 'b', '', 3, {}, 'c'] }).pinProjects, ['b', 'a', 'c']);
  assert.deepEqual(mergeSettings({ pins: {}, pinProjects: 'a' }).pins, defaults().pins);
  mergeSettings(null).pins.push('x');
  mergeSettings(null).pinProjects.push('x');
  assert.deepEqual(mergeSettings(null).pins, ['machines', 'map', 'terminal', 'baker']);
  assert.deepEqual(mergeSettings(null).pinProjects, []);
});

test('merging twice changes nothing, and the result is never shared', () => {
  const once = mergeSettings({ win: 'paper', made: ['a', 'b'], side: { w: 333 }, tray: ['calm'] });
  assert.deepEqual(mergeSettings(once), once);
  mergeSettings(null).made.push('x');
  mergeSettings(null).tray.push('x');
  mergeSettings(null).side.w = 1;
  assert.deepEqual(defaults().made, []);
  assert.deepEqual(mergeSettings(null).made, []);
  assert.deepEqual(mergeSettings(null).tray, ['sound', 'clock']);
  assert.equal(mergeSettings(null).side.w, 264);
});

test('the looks the phone reads by itself are those of the settings', () => {
  for (const [k, first, other] of LOOKS) { assert.equal(defaults()[k], first); assert.equal(mergeSettings({ [k]: other })[k], other); assert.equal(mergeSettings({ [k]: 'x' })[k], first); }
});
