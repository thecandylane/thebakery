// node --test desk/sheets-agent.check.ts: what a chat may do with sheets, and how the desk keeps them. Made-up data only.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { apply, bookOf } from '../client/sheets-core.ts';
import type { SheetOp } from '../client/sheets-core.ts';
import { opensBook } from './docs-open.ts';
import { askDoc, doneDoc, nextDoc } from './engine/server/doctool.ts';
import { sheetDo } from './sheets-agent.ts';
import { SHEETS, sheetsIn } from './sheets.ts';

const DIR = mkdtempSync(join(tmpdir(), 'sheets-')); after(() => rmSync(DIR, { recursive: true, force: true }));
const me = { chat: 'c1', by: 'Helper', project: 'shop' }, other = { chat: 'c2', by: 'Other', project: 'yard' };
const LIST = [{ at: 'A1', rows: [['What', 'Cost', 'Count', 'Sum'], ['Flour', 1.5, 4, '=B2*C2'], ['Eggs', 0.25, 12, '=B3*C3'], ['All', null, null, '=SUM(D2:D3)']] }, { range: 'A1:D1', look: { bold: true, fill: '#fff2cc' } }, { range: 'B2:B4', look: { format: '#,##0.00' } }, { freeze: [1, 0] }, { range: 'A:B', width: 140 }];

test('make, list, read as a table, change: what nobody of the owner touched is written', async () => {
  const s = sheetsIn(join(DIR, 'a')), id = (await sheetDo(s, { do: 'make', title: 'Costs', changes: LIST }, me)).split('\n')[0]!;
  assert.match(await sheetDo(s, { do: 'list' }, me), new RegExp(`^${id} \\| Costs \\| [\\d: -]+ \\| 14 cells$`)); assert.match(await sheetDo(s, { do: 'list' }, other), /^No sheets/); for (const what of ['read', 'change', 'open']) await assert.rejects(sheetDo(s, { do: what, id, changes: LIST }, other), /No such sheet/);
  const t = await sheetDo(s, { do: 'read', id }, me); assert.match(t, /Tabs: Sheet1 \(A1:D4\)/); assert.match(t, /\| \| A \| B \| C \| D \|/); assert.match(t, /\| 2 \| Flour \| 1\.50 \| 4 \| 6 \|/); assert.match(t, /\| 4 \| All \|  \|  \| 9 \|/);
  assert.match(await sheetDo(s, { do: 'read', id, range: 'D2:D4', formulas: true }, me), /\| 4 \| =SUM\(D2:D3\) \|/); assert.match(await sheetDo(s, { do: 'read', id, range: 'D:D' }, me), /D1:D4/);
  assert.equal(await sheetDo(s, { do: 'change', id, changes: [{ add: 'rows', at: 3 }, { at: 'A3', rows: [['Milk', 1, 2, '=B3*C3']] }, { add: 'tab', name: 'Notes' }, { tab: 'Notes', at: 'B2', rows: [['a|b', '2027-01-31', '12%', true]] }] }, me), 'Changed\nSheet1!D3: 2\nSheet1!D5: 11\nSheet1!A3: Milk\nSheet1!B3: 1\nSheet1!C3: 2\nNotes!B2: a|b\nNotes!C2: 2027-01-31\nNotes!D2: 12%\nNotes!E2: TRUE', 'sums first, and not what only moved down');
  assert.match(await sheetDo(s, { do: 'read', id, range: 'D2:D5', formulas: true }, me), /\| 5 \| =SUM\(D2:D4\) \|/); assert.match(await sheetDo(s, { do: 'read', id, range: 'D5' }, me), /\| 5 \| 11 \|/); assert.match(await sheetDo(s, { do: 'read', id, tab: 'notes' }, me), /a\\\|b \| 2027-01-31 \| 12% \| TRUE/);
  assert.equal(await sheetDo(s, { do: 'change', id, changes: [{ tab: 'Notes', at: 'A1', rows: [['=Sheet1!D5']] }, { name: 'My costs' }] }, me), 'Changed\nNotes!A1: 11'); assert.match(await sheetDo(s, { do: 'read', id, tab: 'Notes', range: 'A1', formulas: true }, me), /='My costs'!D5/); assert.equal(await sheetDo(s, { do: 'change', id, changes: [{ tab: 'My costs', name: 'Sheet1' }, { tab: 'Notes', at: 'A1', rows: [['']] }] }, me), 'Changed\nNotes!A1: empty');
  const d = await s.one(id), b = bookOf(d.delta); assert.equal(d.touched, false); assert.equal(d.by, 'Helper'); assert.equal(b.tabs[0]!.cells[0]![0]!.s, 'b|g#fff2cc'); assert.deepEqual(b.tabs[0]!.p, { freeze: [1, 0], w0: 140, w1: 140 });
  const same = JSON.stringify(b), bad = async (changes: unknown[], why: RegExp) => { await assert.rejects(sheetDo(s, { do: 'change', id, changes }, me), why); assert.equal(JSON.stringify(bookOf((await s.one(id)).delta)), same, 'nothing was changed'); };
  await bad([{ at: 'A1', rows: [['x']] }, { at: 'A2', rows: [['=WEBSERVICE("http://x.example")']] }], /Change 2: A2 has a formula that reaches out/); await bad([{ tab: 'No', at: 'A1', rows: [['x']] }], /There is no tab No\. Tabs: Sheet1, Notes/); await bad([{ at: 'A1' }], /says nothing to do/); await bad([{ at: 'x', rows: [[1]] }], /first cell/); await bad([{ range: 'A1', look: { color: 'red' } }], /colour/); await bad([{ at: 'A1', rows: [[{}]] }], /a cell is/); await bad([], /Give changes/); await bad([{ drop: 'rows', at: 0 }], /number of a row/);
  assert.equal(await sheetDo(s, { do: 'change', id, changes: [{ at: 'A2', rows: [['Flour']] }] }, me), 'Nothing is different');
  assert.deepEqual(bookOf((await sheetsIn(join(DIR, 'a')).one(id)).delta), b, 'the same from the disk');
  const many = await sheetDo(s, { do: 'change', id, changes: [{ tab: 'Notes', at: 'A1', rows: Array.from({ length: 60 }, (_, i) => [i + 1]) }, { range: 'A1', look: { italic: true } }] }, me); assert.equal(many.split('\n').length, 42); assert.match(many, /\nNotes!A40: 40\nand 20 more cells$/); assert.match(await sheetDo(s, { do: 'change', id, changes: [{ tab: 'Notes', drop: 'rows', at: 1, count: 60 }, { range: 'A1', look: { bold: false } }] }, me), /^Changed$/);
});

test('a sheet with the owner\'s own words waits for them, and the waiting change follows what they do', async () => {
  const s = sheetsIn(join(DIR, 'b')), id = (await sheetDo(s, { do: 'make', title: 'Costs', changes: LIST }, me)).split('\n')[0]!; let d = await s.one(id); const t = bookOf(d.delta).tabs[0]!.id, cell = (r: number, c: number, v: unknown): SheetOp => ({ o: 'cells', t, c: { [r]: { [c]: { v } as any } } });
  assert.ok((await s.save({ id, rev: d.rev, key: 'w.1', change: [cell(1, 0, 'Rye flour')] })).doc.touched);
  assert.match(await sheetDo(s, { do: 'change', id, note: 'Dearer', changes: [{ at: 'B3', rows: [[0.5]] }, { at: 'B2', rows: [[2]] }] }, me), /waits in Sheets[^\n]*\nSheet1!D2: 8\nSheet1!D3: 6\nSheet1!D4: 14\nSheet1!B2: 2\.00\nSheet1!B3: 0\.50$/); d = await s.one(id); assert.equal(bookOf(d.delta).tabs[0]!.cells[2]![1]!.v, 0.25, 'not written'); assert.equal(d.asks!.length, 1);
  assert.match(await sheetDo(s, { do: 'read', id, range: 'D4' }, me), /which waits for the owner[\s\S]*\| 14 \|/); await assert.rejects(sheetDo(s, { do: 'change', id, title: 'Mine' }, me), /The owner gives this sheet its title/);
  await s.save({ id, rev: d.rev, key: 'w.2', change: [{ o: 'ins', t, on: 'row', at: 2, n: 1 }, cell(2, 0, 'Salt')] }); assert.match(await sheetDo(s, { do: 'change', id, changes: [{ at: 'A6', rows: [['End']] }] }, me), /waits/);
  d = await s.one(id); assert.equal(d.asks!.length, 1, 'its next change goes on from its first'); const cells = bookOf(s.proposed(d, d.asks![0]!)).tabs[0]!.cells; assert.deepEqual([cells[1]![1]!.v, cells[2]![0]!.v, cells[3]![1]!.v, cells[5]![0]!.v], [2, 'Salt', 0.5, 'End'], 'the egg price went down a row with the eggs');
  d = await s.one(id); assert.deepEqual((await sheetsIn(join(DIR, 'b')).one(id)).asks, d.asks, 'on the disk too'); const r = await s.save({ id, rev: d.rev, key: 'w.3', keep: true, settle: d.asks![0]!.id, change: d.asks![0]!.ops }); assert.deepEqual(r.doc.asks, []); assert.equal(bookOf(r.doc.delta).tabs[0]!.cells[3]![1]!.v, 0.5);
  assert.deepEqual((await s.save({ id, rev: d.rev, key: 'w.3', change: [cell(9, 9, 1)] })).done, true, 'sent twice, done once'); assert.equal((await s.save({ id, rev: 1, key: 'w.4', change: [cell(9, 9, 1)] })).stale, true);
  await assert.rejects(s.save({ id, rev: r.doc.rev, key: 'w.5', change: [{ o: 'cells', t, c: { 1e7: { 0: { v: 1 } } } }] }), /no change/);
  const old = bookOf(r.doc.delta), left = apply(old, [cell(1, 1, 5)]); assert.notEqual(old, left);
});

test('the phone sees rows of one tab and changes one cell', async () => {
  const s = sheetsIn(join(DIR, 'c')), id = (await sheetDo(s, { do: 'make', title: 'Costs', changes: [...LIST, { at: 'A6', rows: [['2027-01-31', '007']] }] }, me)).split('\n')[0]!, look = async (q = '') => await SHEETS.view!(await s.one(id), new URLSearchParams(q)) as any, act = (b: object) => SHEETS.act!('cell', { id, ...b }, s) as Promise<any>;
  let v = await look(); assert.deepEqual(v.cells[1], { 0: ['Flour'], 1: ['1.50', 'n#,##0.00', '1.5'], 2: ['4'], 3: ['6', '', '=B2*C2'] }); assert.equal(v.rows, 6); assert.equal(v.cols, 4); assert.deepEqual(v.cells[5]![0], ['2027-01-31', 'nyyyy-mm-dd']); assert.deepEqual((await look('from=3&n=1')).cells[3]![3], ['9', '', '=SUM(D2:D3)']); assert.equal((await look('from=3&n=1')).cells[1], undefined);
  assert.deepEqual(await act({ rev: v.rev, key: 'p.1', tab: v.tab, r: 1, c: 2, text: '10' }), { rev: v.rev + 1 }); assert.equal((await act({ rev: v.rev, key: 'p.2', tab: v.tab, r: 1, c: 2, text: '11' })).stale, true, 'it saw an older one');
  v = await look(); assert.equal(v.cells[3][3][0], '18'); await assert.rejects(act({ rev: v.rev, key: 'p.3', tab: v.tab, r: 0, c: 0, text: '=IMAGE("http://x")' }), /reaches out/); await assert.rejects(act({ rev: v.rev, key: 'p.4', tab: v.tab, r: 5000, c: 0, text: 'x' }), /no such cell/); await assert.rejects(act({ rev: v.rev, key: 'p.5', tab: 'zz', r: 0, c: 0, text: 'x' }), /gone/);
});

test('the call goes from the chat to the desk and back as a sheet, and open waits for the owner', async () => {
  const s = sheetsIn(join(DIR, 'd')), id = (await sheetDo(s, { do: 'make', title: 'Costs', changes: LIST }, me)).split('\n')[0]!, p = askDoc({ id: 'c1', title: 'Helper', provider: 'x' }, { do: 'read', id, tab: 'Sheet1', text: 'not of a sheet' }, { sheet: true }), w = (await nextDoc(10))!;
  assert.equal(w.sheet, true); assert.deepEqual(w.args, { do: 'read', id, tab: 'Sheet1' }); doneDoc(w.id, await sheetDo(s, w.args, me), false); assert.match(await p, /Flour/);
  let disk = '[]'; const b = opensBook({ rows: [], save: (r) => { disk = JSON.stringify(r); }, near: () => false }); assert.match(await sheetDo(s, { do: 'open', id }, { ...me, open: (x) => b.ask('c1', x, 'sheet') }), /the sheet opens beside it/); assert.equal(JSON.parse(disk)[0].sheet, true);
});
