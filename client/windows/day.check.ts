import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gaps, hours, lanes, len, upNext } from './day.ts';
import type { Ev } from './day.ts';
import { hhmm } from '../units.ts';

const D = new Date(2026, 11, 21).getTime(), t = (h: number) => D + h * 36e5, ev = (id: string, a: number, b: number): Ev => ({ id, title: id, at: t(a), end: t(b), allDay: false, join: '', which: 'work' });

test('words for times', () => { assert.deepEqual([hhmm(t(9.5)), len(20), len(60), len(95), len(0)], ['09:30','20m', '1h', '1h 35m', '0m']); });
test('the hours on show grow with the day, and stay in it', () => {
  assert.deepEqual(hours([], D, D + 864e5, 0), [t(9), t(18)]);
  assert.deepEqual(hours([ev('a', 7.5, 8), ev('b', 23, 26)], D, D + 864e5, 0), [t(7), t(24)]);
  assert.deepEqual(hours([], D, D + 864e5, t(20.2)), [t(9), t(21)], 'now is on it');
});
test('events at the same time stand side by side', () => {
  assert.deepEqual(lanes([ev('a', 9, 11), ev('b', 10, 12), ev('c', 11, 12), ev('d', 13, 14)]).map((x) => [x.ev.id, x.lane, x.of]), [['a', 0, 2], ['b', 1, 2], ['c', 0, 2], ['d', 0, 1]]);
});
test('free time, and the meeting to go to', () => {
  const l = [ev('a', 9, 10), ev('b', 10.5, 11), ev('c', 13, 14)];
  assert.deepEqual(gaps(l, t(9)).map((g) => [hhmm(g.at), hhmm(g.end)]), [['11:00', '13:00']]);
  assert.equal(upNext(l, t(9.1))!.id, 'a'); assert.equal(upNext(l, t(9.5))!.id, 'b'); assert.equal(upNext(l, t(13.5))!.id, 'c', 'the one that still runs'); assert.equal(upNext(l, t(15)), undefined);
});
