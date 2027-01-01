// A made-up Excel file with all that a sheet can have, for the checks of Sheets.
import { createRequire } from 'node:module';

const Excel = createRequire(import.meta.url)('../vendor/exceljs.js') as any;
export async function sample(): Promise<Buffer> {
  const wb = new Excel.Workbook(), a = wb.addWorksheet('Pies', { views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }], properties: { tabColor: { argb: 'FFFF9900' } } }), b = wb.addWorksheet('Oven log');
  a.columns = [{ width: 20 }, { width: 9 }, { width: 11.5 }, { width: 12 }, { width: 14 }, { width: 18 }];
  a.addRow(['Pie', 'Count', 'Price', 'Total', 'Baked', 'Out of the oven']);
  a.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; for (let c = 1; c <= 6; c++) { a.getCell(1, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF224488' } }; a.getCell(1, c).border = { bottom: { style: 'medium', color: { argb: 'FFFF0000' } } }; }
  [['Apple', 12, 4.5], ['Cherry', 7, 5.25], ['Pecan', 3, 6]].forEach(([n, k, p], i) => { const r = i + 2; a.addRow([n, k, p, { formula: `B${r}*C${r}`, result: Number(k) * Number(p) }, new Date(Date.UTC(2026, 11, 20 + i)), new Date(Date.UTC(2026, 11, 20 + i, 14, 30))]); a.getCell(r, 3).numFmt = '$#,##0.00'; a.getCell(r, 4).numFmt = '$#,##0.00'; a.getCell(r, 5).numFmt = 'yyyy-mm-dd'; a.getCell(r, 6).numFmt = 'yyyy-mm-dd hh:mm'; });
  a.getCell('A6').value = 'All of them'; a.mergeCells('A6:C6'); a.getCell('A6').alignment = { horizontal: 'right', vertical: 'middle' }; a.getCell('D6').value = { formula: 'SUM(D2:D4)', result: 108.75 }; a.getCell('D6').numFmt = '$#,##0.00'; a.getCell('E6').value = { formula: "'Oven log'!B2*2", result: 700 }; a.getCell('F6').value = { formula: 'IF(D6>100,"good","slow")', result: 'good' };
  a.getCell('A8').value = { richText: [{ text: 'half ' }, { text: 'bold', font: { bold: true } }] }; a.getCell('B8').value = { text: 'a link', hyperlink: 'https://example.com/' }; a.getCell('C8').value = { formula: 'WEBSERVICE("https://example.com/x")', result: 'last' }; a.getCell('D8').value = 0.125; a.getCell('D8').numFmt = '0.0%'; a.getCell('E8').value = true; a.getCell('F8').value = { formula: 'STDEV.S(B2:B4)', result: 4.509 };
  a.getCell('A9').value = 'long words that wrap'; a.getCell('A9').alignment = { wrapText: true }; a.getCell('A9').font = { italic: true, underline: true, strike: true, size: 16, name: 'Georgia' }; a.getCell('B9').note = 'a note'; a.getCell('B9').value = '007'; a.getRow(9).height = 40;
  a.autoFilter = 'A1:F4'; a.getCell('C9').value = 1; a.getCell('C9').dataValidation = { type: 'whole', operator: 'between', formulae: [1, 9] }; b.addRow(['Hour', 'Heat']); b.addRow(['one', 350]); b.getColumn(3).hidden = true; b.getCell('C1').value = 'hidden'; wb.definedNames.add("'Oven log'!$B$2", 'Heat'); b.getCell('A4').value = { formula: 'Heat+1', result: 351 };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
