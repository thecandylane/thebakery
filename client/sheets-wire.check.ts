// node --test client/sheets-wire.check.ts: what was left in the browser of a sheet, put on what the desk has now. Each change of the other side counts once, and nothing lands in a wrong row.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, bookOf, cleanOps } from './sheets-core.ts';
import type { Book, SheetOp } from './sheets-core.ts';
import type { Draft } from './docs-sync.ts';
import { settle } from './sheets-wire.ts';

const cells = (c: Record<number, Record<number, unknown>>): SheetOp => ({ o: 'cells', t: 'one', c: Object.fromEntries(Object.entries(c).map(([r, l]) => [r, Object.fromEntries(Object.entries(l).map(([k, v]) => [k, { v }]))])) }) as SheetOp, row = (at: number): SheetOp => ({ o: 'ins', t: 'one', on: 'row', at, n: 1 });
// A desk with one sheet: it knows its last steps, unless it forgot them, and does a save it knows no second time.
function desk(book: Book, forgot = false) {
  let rev = 1; const log: { rev: number; key?: string; ops: SheetOp[] }[] = [], made: any[] = [];
  const doc = (from: number) => ({ id: 'a', title: 'Costs', project: 'shop', rev, delta: [{ book }], ...(forgot && from < rev ? {} : { since: log.filter((x) => x.rev > from).map((x) => x.ops) }) }), write = (ops: SheetOp[], key?: string) => { book = apply(book, cleanOps(ops)); log.push({ rev: ++rev, key, ops }); };
  return { write, made, get book() { return book; }, get: async (q: string) => doc(Number(/&rev=(\d+)/.exec(q)?.[1] ?? rev)), call: async (b: any) => {
    if (b.op === 'new') { made.push(b); return { ok: true, data: { id: 'b' } } as any; } const had = log.find((x) => x.key === b.key); if (had) return { ok: true, data: { done: true, doc: doc(b.rev) } } as any;
    if (b.rev !== rev) return { ok: true, data: { stale: true, doc: doc(b.rev) } } as any; write(b.change, b.key); return { ok: true, data: { rev } } as any;
  } };
}
const start = () => bookOf([{ book: { tabs: [{ id: 'one', name: 'Sheet1', rows: 20, cols: 5, cells: { 0: { 0: { v: 'Day' } }, 1: { 0: { v: 'Monday' } } }, p: {} }] } }] as any), left = (x: object): Draft => ({ win: 'w', n: 1, rev: 1, ...x }) as unknown as Draft, words = (d: Draft | null, r: number, c: number) => bookOf(d!.now as any).tabs[0]!.cells[r]?.[c]?.v;

test('a save that never came there, and a row of another side meanwhile', async () => {
  const d = desk(start()); d.write([row(0)]); const s = await settle('a', left({ flight: { change: [cells({ 1: { 1: 'mine' } })], key: 'w.1' }, change: [cells({ 1: { 2: 'later' } })] }), d as any);
  assert.equal(words(s, 2, 1), 'mine'); assert.equal(words(s, 2, 2), 'later'); assert.equal(words(s, 2, 0), 'Monday'); assert.equal(s!.rev, 2); assert.equal(words(s, 3, 1), undefined);
});
test('a save that came there, only its answer did not', async () => {
  const d = desk(start()); d.write([row(0), cells({ 2: { 1: 'mine' } })], 'w.1'); d.write([row(0)]); const s = await settle('a', left({ flight: { change: [row(0), cells({ 2: { 1: 'mine' } })], key: 'w.1' }, change: [cells({ 2: { 2: 'later' } })] }), d as any);
  assert.equal(words(s, 3, 1), 'mine'); assert.equal(words(s, 3, 2), 'later'); assert.equal(Object.keys(bookOf(s!.now as any).tabs[0]!.cells).length, 2); assert.equal(await settle('a', left({ flight: { change: [], key: 'w.1' }, change: [] }), d as any), null, 'nothing more to say');
});
test('a save that goes through now, and one that had not been tried', async () => {
  const d = desk(start()); let s = await settle('a', left({ flight: { change: [row(1)], key: 'w.1' }, change: [cells({ 1: { 0: 'Sunday' } })] }), d as any); assert.equal(words(s, 1, 0), 'Sunday'); assert.equal(words(s, 2, 0), 'Monday'); assert.equal(d.book.tabs[0]!.cells[2]?.[0]?.v, 'Monday');
  const e = desk(start()); e.write([row(0)]); e.write([row(0)]); s = await settle('a', left({ change: [cells({ 1: { 1: 'mine' } })] }), e as any); assert.equal(words(s, 3, 1), 'mine'); assert.equal(s!.rev, 3);
});
test('a desk that no longer knows what came between: the words stand in a sheet of their own', async () => {
  for (const x of [{ change: [cells({ 1: { 1: 'mine' } })] }, { flight: { change: [cells({ 1: { 1: 'mine' } })], key: 'w.1' }, change: [] }]) { const d = desk(start(), true); d.write([row(0)]); assert.equal(await settle('a', left(x), d as any), null); assert.equal(d.made.length, 1); assert.equal(d.made[0].project, 'shop'); assert.equal(d.made[0].delta[0].book.tabs[0].cells[1][1].v, 'mine'); }
});
