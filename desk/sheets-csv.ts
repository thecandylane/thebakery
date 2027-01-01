// .csv and back. What begins like a formula is only words here: on the way in it is kept as words, on the way out an apostrophe before it tells Excel so.
import { at, typed } from '../client/sheets-core.ts';
import type { Book, Cell, Cells } from '../client/sheets-core.ts';
import { COLS, ROWS } from '../client/sheets-core.ts';

const SIGN = /^[=+\-@\t\r]/, NUMBER = /^[-+]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?(e[-+]?\d+)?%?$/i;
export function rowsOf(s: string): string[][] {
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1); const told = /^sep=(.)\r?\n/i.exec(s); if (told) s = s.slice(told[0].length);
  const head = s.slice(0, 20000).replace(/"(?:[^"]|"")*"/g, '').split(/\r?\n/, 1)[0]!, by = told?.[1] ?? [',', ';', '\t'].map((x) => [head.split(x).length, x] as const).sort((a, b) => b[0] - a[0])[0]![1];
  const out: string[][] = []; let row: string[] = [], i = 0;
  while (i < s.length) {
    let word = ''; if (s[i] === '"') { for (i++; i < s.length; i++) { const e = s.indexOf('"', i); if (e < 0) { word += s.slice(i); i = s.length; break; } word += s.slice(i, e); i = e; if (s[i + 1] !== '"') { i++; break; } word += '"'; i++; } }
    let e = i; while (e < s.length && s[e] !== by && s[e] !== '\n' && s[e] !== '\r') e++; word += s.slice(i, e); i = e; row.push(word); if (s[i] === by) { i++; if (i === s.length) row.push(''); continue; } if (s[i] === '\r') i++; if (s[i] === '\n') i++; out.push(row); row = [];
  }
  if (row.length) out.push(row); return out;
}
export const csvCell = (s: string): Cell | null => { const t = s.trim(); if (!t) return null; if (/^'[=+\-@]/.test(t)) return { v: s.replace("'", '') }; if ((SIGN.test(s) || SIGN.test(t)) && !(NUMBER.test(t) && /\d/.test(t))) return { v: s }; return t[0] === "'" ? { v: s } : typed(s); };
export function readCsv(s: string): { book: Book; left: string[] } {
  const rows = rowsOf(s), cells: Cells = {}; let wide = 1; rows.slice(0, ROWS).forEach((l, r) => { l.slice(0, COLS).forEach((w, c) => { const k = csvCell(w); if (k) { (cells[r] ??= {})[c] = k; wide = Math.max(wide, c + 1); } }); });
  const lost = rows.length > ROWS || rows.some((l) => l.length > COLS); return { book: { tabs: [{ id: 'one', name: 'Sheet1', rows: Math.max(1000, Math.min(ROWS, rows.length + 50)), cols: Math.max(26, wide), cells, p: {} }] }, left: lost ? [`all after ${at(ROWS - 1, COLS - 1)}`] : [] };
}
// rows: what each cell shows; words: it is words, not a number, so a sign at its start is made harmless
export const csvWord = (s: string, words: boolean): string => { const t = words && (SIGN.test(s) || SIGN.test(s.trimStart())) ? `'${s}` : s; return /[",;\t\r\n]|^\s|\s$/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export const writeCsv = (rows: { s: string; words: boolean }[][]): string => `\ufeff${rows.map((l) => l.map((c) => csvWord(c.s, c.words)).join(',')).join('\r\n')}\r\n`;
