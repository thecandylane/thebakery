import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ago, daysAgo, hhmm, size, when, span } from './units.ts';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime(), now = at(22, 21, 16);

test('sizes', () => {
  assert.deepEqual([size(68719476736, 1024), size(5e9), size(0), size(999), size(1000), size(1023, 1024), size(1351000), size(999999), size(9.96e9), size(2.5e12)],
    ['64 GB', '5 GB', '0 B', '999 B', '1 KB', '1023 B', '1.4 MB', '1 MB', '10 GB', '2.5 TB']);
});

test('ages', () => {
  assert.deepEqual([0, 5, 90, 3000].map((m) => ago(now - m * 60000, now)), ['now', '5m', '1h', '2d']);
  assert.deepEqual([at(22, 0, 1), at(21, 23, 59), at(8, 12)].map((t) => daysAgo(t, now)), ['today', 'yesterday', '14 days ago']);
});

test('clock times are 24-hour with two digits', () => {
  assert.deepEqual([hhmm(at(22, 15)), hhmm(at(22, 9, 5)), hhmm(at(22, 0))], ['15:00', '09:05', '00:00']);
  assert.equal(when(at(23, 1, 37), now), '01:37');
  assert.equal(when(at(25, 21, 16), now), 'Fri 21:16');
});

test('how long: seconds, then minutes', () => assert.deepEqual([400, 1000, 59_999, 65_000, 3_720_000].map(span), ['', '1s', '59s', '1m 5s', '1h 2m']));
