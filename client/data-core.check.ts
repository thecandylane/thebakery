// node --test client/data-core.check.ts: a look and its changes, the words of it, and the axes of a chart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brief, range, steps, time, times } from './data-chart.ts';
import { BLANK, cellText, clean, cleanLook, filterText, Looks, lookOf, num } from './data-core.ts';
import type { Look } from './data-core.ts';
import { laid, sync } from './docs-sync.ts';

const F = { id: '11111111-1111-4111-8111-111111111111', name: 'loaves.csv', tag: 't' }, A: Look = { ...BLANK, files: [F], sql: 'select 1' };
test('what comes in is made whole: nothing strange stays', () => {
  assert.deepEqual(cleanLook({}), BLANK); assert.deepEqual(cleanLook({ files: [{ id: '../../etc/passwd', name: 'x' }], filters: [{ c: 'a', how: 'drop', v: '1' }], sort: { c: 1 }, chart: { kind: 'pie', x: 'a', y: 'b' }, group: { by: [] }, see: 'no', extra: 1 }), { ...BLANK, chart: { kind: 'bar', x: 'a', y: [], by: '' } });
  assert.deepEqual(clean([{ look: A }]), [{ look: A }]); assert.deepEqual(lookOf(clean(null)), BLANK);
});
test('two that change one look: other fields go together, of one field the later stays', () => {
  const base = [{ look: A }], mine = [{ look: { ...A, sort: { c: 'x', down: true } } }], theirs = [{ look: { ...A, sql: 'select 2' } }];
  assert.deepEqual(lookOf(new Looks(mine).compose(laid(Looks as never, base as never, theirs as never, mine as never) as never).ops), { ...A, sort: { c: 'x', down: true }, sql: 'select 2' }); assert.equal(new Looks(base).diff(new Looks(base)).ops.length, 0);
  assert.deepEqual(new Looks([{ set: { sql: 'a' } }]).transform(new Looks([{ set: { sql: 'b', table: 't' } }]), true).ops, [{ set: { table: 't' } }]);
});
test('the saving takes a look: an agent\'s change comes under the owner\'s', async () => {
  let at: Look = A, sent: any = null; const base = [{ look: A }] as never, l = sync({ Delta: Looks as never, clean: clean as never, id: 'x', from: { win: 'w', n: 1, rev: 1, base, now: base }, contents: () => [{ look: at }] as never, apply: (c) => { at = lookOf(new Looks([{ look: at }]).compose(c).ops); }, store: () => {}, said: () => {}, came: () => {}, call: async (b) => { sent = b; return { ok: true, data: { rev: 3 } }; } });
  at = { ...at, see: 'chart' }; l.typed(new Looks([{ set: { see: 'chart' } }]) as never); l.take({ rev: 2, delta: [{ look: { ...A, table: 'odd' } }] } as never); assert.deepEqual(at, { ...A, see: 'chart', table: 'odd' }); assert.equal(await l.save(), true); assert.equal(sent.delta[0].look.table, 'odd'); assert.equal(sent.rev, 2); l.stop();
});
test('words and numbers as they are read', () => {
  assert.equal(num('1234567.891'), '1,234,567.89'); assert.equal(num('0.30000000000000004'), '0.3'); assert.equal(num('12345678901234567890'), '12345678901234567890'); assert.equal(cellText('2027-01-31 00:00:00', 'date'), '2027-01-31'); assert.equal(cellText('2027-01-31 08:05:00', 'date'), '2027-01-31 08:05'); assert.equal(cellText('true', 'yes'), 'Yes'); assert.equal(cellText(null, 'number'), ''); assert.equal(cellText('2027', 'number', true), '2027');
  assert.equal(filterText({ c: 'price', how: 'more', v: '3' }), 'price over 3'); assert.equal(filterText({ c: 'note', how: 'empty', v: 'x' }), 'note empty');
});
test('axes end on round numbers', () => {
  assert.deepEqual(steps(0, 97, 5), [0, 20, 40, 60, 80, 100]); assert.deepEqual(steps(-3, 4, 4), [-4, -2, 0, 2, 4]); assert.ok(steps(5, 5, 4).length > 1); assert.deepEqual(steps(0, 0.3, 3), [0, 0.1, 0.2, 0.3]); assert.deepEqual(steps(0, 100, 4), [0, 25, 50, 75, 100]);
  assert.deepEqual(range([[5, 9, null]], true), [0, 9]); assert.deepEqual(range([[95, 99]], false), [95, 99]); assert.deepEqual(range([[2, 99]], false), [0, 99]); assert.deepEqual(range([[null]], false), [0, 1]); assert.deepEqual(range([[-4, -9]], true), [-9, 0]);
  assert.deepEqual(times(time('2027-01-01'), time('2027-12-31'), 6).map((x) => x.text), ['Jan 2027', 'Mar', 'May', 'Jul', 'Sep', 'Nov']); assert.deepEqual(times(time('2027-01-01'), time('2027-01-04'), 4).map((x) => x.text), ['Jan 1', 'Jan 2', 'Jan 3', 'Jan 4']); assert.deepEqual(times(time('2027-01-01 08:00:00'), time('2027-01-01 12:00:00'), 5).map((x) => x.text), ['Jan 1 08:00', '09:00', '10:00', '11:00', '12:00']); assert.ok(times(time('1950-01-01'), time('2027-01-01'), 6).length < 9);
  assert.equal(brief(1200000), '1.2M'); assert.equal(brief(40000), '40k'); assert.equal(brief(0.05), '0.05'); assert.equal(brief(2500), '2,500');
});
