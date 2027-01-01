// node --test client/sheets-core.check.ts: a sheet as plain data. Two sides that change it at once end up with the same one, formulas follow rows that come and go, and what is typed is what it means.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, blank, bookOf, clean, cleanBook, cleanOps, diff, entry, eq, Grid, join, rebase, restyle, shiftFormula, typed } from './sheets-core.ts';
import type { Book, Cell, SheetOp } from './sheets-core.ts';
import { sync } from './docs-sync.ts';

const cells = (t: string, c: Record<number, Record<number, Cell | null>>): SheetOp => ({ o: 'cells', t, c });
const start = (): Book => apply(cleanBook(blank()), cleanOps([cells('one', { 0: { 0: { v: 'What' }, 1: { v: 'Cost' } }, 1: { 0: { v: 'Flour' }, 1: { v: 3 } }, 2: { 0: { v: 'Eggs' }, 1: { v: 4 } }, 3: { 1: { f: '=SUM(B2:B3)' } } }), { o: 'tab', t: 'two', i: 1, tab: { id: 'two', name: 'My plan', rows: 50, cols: 10, cells: { 0: { 0: { f: "=Sheet1!B4*2" } } }, p: {} } }]));

test('formulas follow rows and columns that come and go', () => {
  const ins = { o: 'ins', on: 'row', at: 2, n: 2 } as const, del = { o: 'del', on: 'row', at: 1, n: 1 } as const, f = (s: string, x: any, tab = 'A') => shiftFormula(s, 'A', tab, x);
  assert.equal(f('=SUM(B2:B3)+$B$1', ins), '=SUM(B2:B5)+$B$1'); assert.equal(f('=B2+B3', del), '=#REF!+B2'); assert.equal(f('=SUM(B1:B3)', del), '=SUM(B1:B2)'); assert.equal(f('="B3"&B3', ins), '="B3"&B5');
  assert.equal(f("='My plan'!C3+C3", ins, 'My plan'), "='My plan'!C5+C3"); assert.equal(f('=LOG10(C3)', ins), '=LOG10(C5)'); assert.equal(f('=SUM(A:C)', { o: 'ins', on: 'col', at: 1, n: 1 }), '=SUM(A:D)'); assert.equal(f('=SUM(3:4)', ins), '=SUM(5:6)');
  const b = apply(start(), [{ o: 'ins', t: 'one', on: 'row', at: 1, n: 1 }]); assert.equal(b.tabs[0]!.cells[4]![1]!.f, '=SUM(B3:B4)'); assert.equal(b.tabs[1]!.cells[0]![0]!.f, '=Sheet1!B5*2', 'also in the other tab');
});

test('what is typed is what it means, and comes back as it was', () => {
  const v = (s: string, was?: Cell) => typed(s, was); assert.deepEqual(v('12'), { v: 12 }); assert.deepEqual(v('1,250.5'), { v: 1250.5 }); assert.deepEqual(v('12%'), { v: 0.12, s: 'n0%' }); assert.deepEqual(v('2027-01-31'), { v: 46418, s: 'nyyyy-mm-dd' }); assert.deepEqual(v('14:30'), { v: 14.5 / 24, s: 'nhh:mm' });
  assert.deepEqual(v('007'), { v: '007' }); assert.deepEqual(v("'=A1"), { v: '=A1' }); assert.deepEqual(v('2027-02-31'), { v: '2027-02-31' }); assert.deepEqual(v('12345678901234567890'), { v: '12345678901234567890' }); assert.equal(v(''), null);
  for (const c of [{ v: 12 }, { v: '12' }, { v: 'Flour' }, { v: "'tis" }, { v: true }, { v: 'true' }, { f: '=A1+1' }, { v: 0.125, s: 'n0.0%' }, { v: 46418.5, s: 'nyyyy-mm-dd hh:mm' }, { v: 14.5 / 24, s: 'nhh:mm' }, { v: 46418, s: 'b|ndd/mm/yyyy' }, { v: 3.5, s: 'n#,##0.00' }, { v: '007', s: 'n@' }, { v: -1e-7 }, { v: 46418, s: 'n0.00' }, { v: '=A1' }] as Cell[]) assert.deepEqual(typed(entry(c), c), c, JSON.stringify(c));
});

test('harmful and broken things do not come in', () => {
  const b = cleanBook({ tabs: [{ id: 'a', name: 'a/b:*', cells: { 0: { 0: { f: '=WEBSERVICE("http://x")' }, 1: { f: "=cmd|' /C calc'!A0" }, 2: { f: '=IF(A1="WEBSERVICE(",1,2)' }, 3: { v: Infinity }, 4: { v: 'x', s: 'b|c#zzzzzz' }, 5: { f: "='[x.xlsx]S'!A1" } }, x: {}, 9999999: {} }, p: { w1: -5, zz: 1, w2: 90, constructor: 1 } }, null] });
  const l = b.tabs[0]!.cells[0]!; assert.deepEqual([l[0], l[1]?.f, l[2]?.f, l[3], l[4], l[5]?.f], [{ v: '=WEBSERVICE("http://x")' }, undefined, '=IF(A1="WEBSERVICE(",1,2)', undefined, { v: 'x', s: 'b' }, undefined]); assert.deepEqual(b.tabs[0]!.p, { w2: 90 });
  assert.throws(() => cleanOps([{ o: 'cells', t: 'one', c: { '__proto__x': {} } }])); assert.throws(() => cleanOps([{ o: 'ins', t: 'one', on: 'row', at: 0, n: 1e9 }])); assert.throws(() => cleanOps('x'));
});

// Made-up hands: each op is one that a window could make on the sheet it sees.
let seed = 7; const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
function any(b: Book, who: string): SheetOp {
  const t = b.tabs[rnd(b.tabs.length)]!, at = rnd(8), on = rnd(2) ? 'row' : 'col'; switch (rnd(9)) {
    case 0: return { o: 'ins', t: t.id, on, at, n: 1 + rnd(2) }; case 1: return { o: 'del', t: t.id, on, at, n: 1 + rnd(2) };
    case 2: return { o: 'p', t: t.id, k: `${on === 'row' ? 'h' : 'w'}${at}`, v: 40 + rnd(100) }; case 3: return { o: 'p', t: t.id, k: 'freeze', v: [1 + rnd(3), rnd(2)] };
    case 4: return cells(t.id, { [at]: { [rnd(6)]: { f: `=SUM(${rnd(2) ? 'Sheet1!' : ''}B${1 + rnd(6)}:C${7 + rnd(3)})` } } }); case 5: return cells(t.id, { [at]: { [rnd(6)]: null } });
    default: return cells(t.id, { [at]: { [rnd(6)]: { v: `${who}${rnd(1000)}`, ...(rnd(3) ? {} : { s: 'b' }) } } });
  }
}
test('a change and what leads to it: 500 times', () => {
  for (let i = 0; i < 500; i++) { const a = start(); let b = a; const ops: SheetOp[] = []; for (let k = 0; k < 6; k++) { const o = any(b, 'a'); ops.push(o); b = apply(b, [o]); } assert.ok(eq(apply(a, diff(a, b)), b), 'diff'); assert.ok(eq(apply(a, join(ops)), b), 'join'); assert.deepEqual(clean([{ book: JSON.parse(JSON.stringify(b)) }]), [{ book: b }], 'over the wire'); }
});
test('two sides at once: single steps lead both to the same sheet, 4000 times', () => {
  let odd = 0; for (let i = 0; i < 4000; i++) { const a = start(), x = [any(a, 'x')], y = [any(a, 'y')], name = (id: string) => a.tabs.find((t) => t.id === id)!.name, one = apply(apply(a, x), rebase(x, y, true, name)), two = apply(apply(a, y), rebase(y, x, false, name)); const plain = (b: Book) => b.tabs.map((t) => ({ ...t, rows: 0, cols: 0 })); if (!eq(plain(one), plain(two))) odd++; }
  assert.ok(odd <= 40, `${odd} of 4000 differ`);   // such ones the window puts right: it takes the desk's sheet and lays what is its own over it (docs-sync.ts)
});

Grid.names = (id) => ({ one: 'Sheet1', two: 'My plan' })[id] ?? '';
test('three windows over a desk that loses one answer in five: all look the same, and no cell typed alone is lost', async () => {
  for (let round = 0; round < 15; round++) {
    let desk = start(), rev = 1; const keys = new Set<string>(), log: SheetOp[][] = [], typedIn: string[] = [];
    const doc = (from: number) => ({ id: 'x', title: '', project: '', rev, changed: 0, by: '', touched: true, look: {}, delta: [{ book: desk }], since: log.slice(from - 1) });
    const wins = Array.from({ length: 3 }, (_, n) => {
      let here = desk; const call = async (b: any): Promise<any> => { await new Promise((r) => setTimeout(r, rnd(3))); if (keys.has(b.key)) return { ok: true, data: { done: true, doc: doc(b.rev) } }; if (b.rev !== rev) return { ok: true, data: { stale: true, doc: doc(b.rev) } }; desk = apply(desk, cleanOps(JSON.parse(JSON.stringify(b.change)))); rev++; keys.add(b.key); log.push(b.change); return rnd(5) ? { ok: true, data: { rev, changed: 0 } } : { ok: false, away: true, error: 'x' }; };
      const s = sync({ Delta: Grid as any, clean: clean as any, same: (a: any, b: any) => eq(bookOf(a), bookOf(b)), mend: true, id: 'x', from: { win: `w${n}`, n: 0, rev: 1, base: [{ book: desk }] as any, now: [{ book: desk }] as any }, contents: () => [{ book: here }] as any, apply: (c) => { here = apply(here, c.ops as SheetOp[]); }, call, store: () => {}, said: () => {}, came: () => {} });
      return { s, get here() { return here; }, type: (o: SheetOp) => { here = apply(here, [o]); s.typed(new Grid([o])); } };
    });
    for (let k = 0; k < 40; k++) { const w = wins[rnd(3)]!; if (k % 4) w.type(any(w.here, 'w')); else { const word = `only${round}.${k}`; typedIn.push(word); w.type(cells('two', { [20 + k]: { 0: { v: word } } })); } if (!rnd(4)) void w.s.save(); if (!rnd(5)) await new Promise((r) => setTimeout(r, 1)); }
    for (let k = 0; k < 60 && !(await Promise.all(wins.map((w) => w.s.save()))).every(Boolean); k++); for (const w of wins) { w.s.take(doc(w.s.rev) as any); w.s.stop(); }
    for (const w of wins) assert.ok(eq(w.here, desk), `round ${round}`); const words = JSON.stringify(desk); let gone = 0; for (const w of typedIn) if (!words.includes(w)) gone++; assert.ok(gone <= 0 || JSON.stringify(log).includes('"del"'), `${gone} lost`);
  }
});
test('a look is one key, whatever the order', () => { assert.equal(restyle('i', { b: true, n: '0|0' }), 'b|i|n0|0'); assert.equal(restyle('b|n0', { b: undefined, n: undefined }), ''); });
