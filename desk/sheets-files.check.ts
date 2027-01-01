// node --test desk/sheets-files.check.ts: a real .xlsx there and back, what is said to be lost, the rules for .csv, and files that mean harm. Made-up numbers only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { styleOf } from '../client/sheets-core.ts';
import type { Book } from '../client/sheets-core.ts';
import { readCsv, writeCsv } from './sheets-csv.ts';
import { readSheet, sheetFile, shownOf } from './sheets-files.ts';
import { zip } from './docs-word.ts';
import { sample } from './e2e/pies.ts';

const Excel = createRequire(import.meta.url)('./vendor/exceljs.js') as any;
const cell = (b: Book, tab: number, r: number, c: number) => b.tabs[tab]!.cells[r]?.[c];

test('an Excel file comes in, and goes out again the same', async () => {
  const { book, left, title } = await readSheet('Pie count.xlsx', await sample()); assert.equal(title, 'Pie count'); console.log('left out coming in:', left);
  assert.deepEqual(book.tabs.map((t) => t.name), ['Pies', 'Oven log']); const p = book.tabs[0]!.p; assert.deepEqual(p.freeze, [1, 1]); assert.equal(p.w0, 145); assert.deepEqual(p['m5,0'], [5, 2]); assert.equal(p.color, '#ff9900'); assert.equal(p.h8, 53); assert.deepEqual(p.filter, { at: [0, 0, 3, 5], by: {} }); assert.equal(book.tabs[1]!.p.x2, true);
  assert.deepEqual(cell(book, 0, 0, 0), { v: 'Pie', s: 'b|c#ffffff|g#224488|eb8#ff0000' }); assert.equal(cell(book, 0, 1, 3)!.f, '=B2*C2'); assert.equal(cell(book, 0, 1, 4)!.v, 46376); assert.equal(cell(book, 0, 1, 5)!.v, 46376 + 14.5 / 24); assert.equal(styleOf(cell(book, 0, 1, 5)!.s).n, 'yyyy-mm-dd hh:mm'); assert.equal(cell(book, 0, 5, 4)!.f, "='Oven log'!B2*2"); assert.equal(cell(book, 1, 3, 0)!.f, "='Oven log'!$B$2+1");
  assert.deepEqual([cell(book, 0, 7, 0)!.v, cell(book, 0, 7, 1)!.v, cell(book, 0, 7, 2), cell(book, 0, 7, 4)!.v, cell(book, 0, 8, 1)!.v], ['half bold', 'a link', { v: 'last' }, true, '007']); assert.deepEqual(styleOf(cell(book, 0, 8, 0)!.s), { i: true, u: true, k: true, w: true, z: 16, f: 'Georgia' });
  for (const x of ['notes', 'link', 'rules for cells', 'mixed looks inside a cell', 'formula (value stays)']) assert.ok(left.includes(x), x);
  const { shown } = await shownOf(book); assert.deepEqual([shown.s1![1]![2], shown.s1![5]![3], shown.s1![5]![4], shown.s1![5]![5], shown.s1![1]![5], shown.s1![7]![3], shown.s1![7]![4]], ['$4.50', '$108.75', '700', 'good', '2026-12-20 14:30', '12.5%', 'TRUE']);
  const out = await sheetFile(book, 'xlsx'); assert.deepEqual(out.left, []); const again = await readSheet('x.xlsx', out.data); assert.deepEqual(again.left, []);
  const bare = (b: Book) => b.tabs.map(({ rows: _r, cols: _c, ...t }) => t); assert.deepEqual(bare(again.book), bare(book));   // to the last cell
  const wb = new Excel.Workbook(); await wb.xlsx.load(out.data); const a = wb.getWorksheet('Pies'); assert.equal(a.getCell('F8').value.formula, '_xlfn.STDEV.S(B2:B4)'); assert.equal(a.getCell('D6').value.result, 108.75); assert.equal(a.getCell('F6').value.result, 'good'); assert.equal(a.getCell('C8').value, 'last');
});

test('.csv: what looks like a formula is words, both ways', async () => {
  const raw = '\ufeffname,sum,note\r\n=1+1,-5,"a ""b"", c"\r\n+cmd|\' /C calc\'!A0,"1,234.50",@SUM(A1)\r\n-2+3,007,"two\nlines"\r\n 2026-12-27,10%,\'=kept\r\n';
  const { book } = readCsv(raw), c = book.tabs[0]!.cells; for (const l of Object.values(c)) for (const x of Object.values(l)) assert.equal(x.f, undefined);
  assert.deepEqual([c[1]![0]!.v, c[1]![1]!.v, c[1]![2]!.v, c[2]![0]!.v, c[2]![1]!.v, c[2]![2]!.v, c[3]![0]!.v, c[3]![1]!.v, c[3]![2]!.v, c[4]![0]!.v, c[4]![1]!.v, c[4]![2]!.v], ['=1+1', -5, 'a "b", c', "+cmd|' /C calc'!A0", 1234.5, '@SUM(A1)', '-2+3', '007', 'two\nlines', 46383, 0.1, '=kept']);
  const out = (await sheetFile(book, 'csv')).data.toString(); assert.ok(out.includes("'=1+1,-5,")); assert.ok(out.includes("'+cmd|")); assert.ok(out.includes("'@SUM(A1)")); assert.ok(out.includes("'-2+3,007")); assert.ok(out.includes('2026-12-27')); assert.deepEqual(readCsv(out).book.tabs[0]!.cells[3], c[3]); assert.deepEqual(readCsv(out).book.tabs[0]!.cells[4]![0], c[4]![0]);
  assert.equal(readCsv('a;b\n1;2').book.tabs[0]!.cells[1]![1]!.v, 2); assert.equal(writeCsv([[{ s: '\t=1', words: true }]]), '\ufeff"\'\t=1"\r\n');
});

test('a file that means harm gets nowhere', async () => {
  const big = zip([['[Content_Types].xml', ''], ['xl/workbook.xml', Buffer.alloc(9e7)]]); assert.ok(big.length < 2e5); await assert.rejects(readSheet('a.xlsx', big), /broken or too big/);
  await assert.rejects(readSheet('a.xlsx', zip([['xl/workbook.xml', '<!DOCTYPE x [<!ENTITY a "b">]><x/>']])), /broken/); await assert.rejects(readSheet('a.xlsx', Buffer.from('PK nothing')), /not an Excel/); await assert.rejects(readSheet('a.xls', Buffer.from('x')), /Only/); await assert.rejects(readSheet('a.csv', Buffer.from([65, 0, 66])), /no words/);
});
