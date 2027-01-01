// .xlsx to a sheet and back, by ExcelJS (vendor/exceljs.js). It runs only in the worker of sheets-work.ts: a file is untrusted, and there it has a memory and a time of its own.
// Nothing in a file runs and no address in it is opened. What a sheet here has no place for is named in `left`, both ways.
import { createRequire } from 'node:module';
import { at, boxOf, CELLS, cleanBook, COLS, colName, reaches, ROWS, styleKey, styleOf } from '../client/sheets-core.ts';
import type { Book, Cell, Cells, Style, Tab, Val } from '../client/sheets-core.ts';
import { TALL, WIDE } from '../client/sheets-grid.ts';
import { unzip, xml, zip } from './docs-word.ts';
import type { El } from './docs-word.ts';

const Excel = () => createRequire(import.meta.url)('./vendor/exceljs.js') as any;
const EDGES = ['', 'thin', 'hair', 'dotted', 'dashed', 'dashDot', 'dashDotDot', 'double', 'medium', 'mediumDashed', 'mediumDashDot', 'mediumDashDotDot', 'slantDashDot', 'thick'], SIDES = { t: 'top', r: 'right', b: 'bottom', l: 'left' } as const;
// The 56 colours of old files, as Excel numbers them from 8.
const OLD = '000000ffffffff000000ff000000ffffff00ff00ff00ffff800000008000000080808000800080008080c0c0c08080809999ff993366ffffccccffff660066ff80800066ccccccff000080ff00ffffff0000ffff800080800000008080 0000ff00ccffccffffccffccffff9999ccffff99cccc99ffffcc993366ff33cccc99cc00ffcc00ff9900ff6600666699969696003366339966003300333300993300993366333399333333'.replace(' ', '').match(/.{6}/g)!;
const paint = (theme: string[]) => (c: any): string | undefined => {
  if (!c) return undefined; if (typeof c.argb === 'string') { const h = c.argb.slice(-6).toLowerCase(); return /^[0-9a-f]{6}$/.test(h) ? `#${h}` : undefined; } if (Number.isInteger(c.indexed)) { const h = OLD[(c.indexed < 8 ? c.indexed : c.indexed - 8)]; return h && `#${h}`; }
  if (!Number.isInteger(c.theme)) return undefined; const h = theme[c.theme]; if (!h) return undefined; const n = c.tint ?? 0; let [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
  const most = Math.max(r, g, b), least = Math.min(r, g, b), l = (most + least) / 2, to = n < 0 ? l * (1 + n) : l * (1 - n) + n, d = most - least, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, was = d ? (1 - Math.abs(2 * to - 1)) * s : 0; [r, g, b] = [r, g, b].map((x) => (d ? (x - least) / d * was : 0) + to - was / 2) as [number, number, number];   // lighter or darker, the hue stays
  return `#${[r, g, b].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('')}`;
};
const themeOf = (s: string | undefined): string[] => { const out: string[] = []; try { const find = (e: El): El | undefined => { for (const k of e.c) { if (k.n === 'clrScheme') return k; const d = find(k); if (d) return d; } return undefined; }, l = s ? find(xml(s))?.c ?? [] : []; for (const x of l) out.push((x.c[0]?.a.lastClr ?? x.c[0]?.a.val ?? '000000').toLowerCase()); } catch { /* its colours stay out */ } return out.length < 4 ? out : [out[1]!, out[0]!, out[3]!, out[2]!, ...out.slice(4)]; };
const serial = (d: Date): number => Math.round((d.getTime() / 864e5 + 25569) * 864e5) / 864e5;
const many = (n: number, one: string, more = `${one}s`) => (n === 1 ? one : `${n} ${more}`);

export async function readXlsx(b: Buffer, known: Set<string>): Promise<{ book: Book; left: string[] }> {
  let get: ReturnType<typeof unzip>; try { get = unzip(b); } catch { throw new Error('This is not an Excel file'); } const { names } = get; if (!names.includes('xl/workbook.xml')) throw new Error('This is not an Excel file');
  // Unpacked once by a reader that holds the sizes, and packed again: ExcelJS sees only what that one gave. Pictures and programs go in empty.
  const parts: [string, Buffer][] = names.filter((n) => !n.endsWith('/')).map((n) => { const x = /\.(xml|rels|vml)$/i.test(n) ? get(n) : null; if (x && /<!DOCTYPE|<!ENTITY/i.test(x.toString('latin1', 0, 4000))) throw new Error('This file is broken or too big'); return [n, x ?? Buffer.alloc(0)]; });
  const wb = new (Excel().Workbook)(); try { await wb.xlsx.load(zip(parts)); } catch { throw new Error('This file is broken or too big'); }
  const color = paint(themeOf(wb._themes?.theme1 ?? wb.model?.themes?.theme1)), left: string[] = [], count = (re: RegExp) => names.filter((n) => re.test(n)).length, lost = { values: 0, links: 0, mixed: 0, rules: 0, notes: 0 };
  const named = new Map<string, string>(); for (const x of (wb.definedNames?.model ?? []) as { name: string; ranges: string[] }[]) if (x.ranges.length === 1 && !/^_xlnm|^_/.test(x.name)) named.set(x.name.toLowerCase(), x.ranges[0]!);
  const formula = (f: string): string | null => {   // null: this one cannot be worked out here, its last value stays
    let g = `=${f.replace(/_xlfn\.|_xlws\.|_xlpm\./g, '')}`; if (named.size) g = g.replace(/"(?:[^"]|"")*"|(?<![\w.$'!])[A-Za-z_][\w.]*(?![\w(.!])/g, (w) => (w[0] === '"' ? w : named.get(w.toLowerCase()) ?? w)); const bare = g.replace(/"(?:[^"]|"")*"/g, '""'); if (reaches(g) || /[{}#]/.test(bare.replace(/#REF!|#N\/A/g, ''))) return null;
    for (const m of bare.matchAll(/([A-Za-z_][\w.]*)\s*\(/g)) if (!known.has(m[1]!.toUpperCase())) return null; for (const m of bare.replace(/'(?:[^']|'')+'!/g, '').matchAll(/(?<![\w.$!])[A-Za-z_][\w.]*(?![\w(.!])/g)) if (!boxOf(m[0]) && !/^(true|false|[a-z]{1,3})$/i.test(m[0])) return null; return g;
  };
  const plain = (v: any): Val | undefined => (v === null || v === undefined ? undefined : v instanceof Date ? serial(v) : typeof v === 'object' ? (v.error ? String(v.error) : Array.isArray(v.richText) ? v.richText.map((x: any) => x.text).join('') : 'text' in v ? plain(v.text) : undefined) : v);
  const base = wb.model?.styles?.fonts?.[0] ?? {}, fonts = new Map<string, number>(); let n = 0;
  for (const ws of wb.worksheets) ws.eachRow((row: any) => row.eachCell((c: any) => { const f = c.font; if (f) { const k = `${f.name}|${f.size}`; fonts.set(k, (fonts.get(k) ?? 0) + 1); } if (++n > CELLS * 1.5) throw new Error('This sheet is too big'); }));
  const [face = '', height = ''] = ([...fonts].sort((x, y) => y[1] - x[1])[0]?.[0] ?? `${base.name ?? ''}|${base.size ?? ''}`).split('|'), seen = new WeakMap<object, string>();   // what most cells wear is the look of a sheet here
  const look = (c: any): string => { const st = c.style; if (!st || typeof st !== 'object') return ''; const had = seen.get(st); if (had !== undefined) return had;
    const f = st.font ?? {}, a = st.alignment ?? {}, s: Style = { b: f.bold, i: f.italic, u: f.underline ? true : undefined, k: f.strike, w: a.wrapText || undefined }, ink = color(f.color); if (ink && ink !== '#000000') s.c = ink; if (st.fill?.type === 'pattern' && st.fill.pattern && st.fill.pattern !== 'none') s.g = color(st.fill.pattern === 'solid' ? st.fill.fgColor : st.fill.bgColor ?? st.fill.fgColor);
    if (f.name && f.name !== face) s.f = f.name; if (f.size && String(f.size) !== height) s.z = f.size; s.h = ({ left: 'l', center: 'c', right: 'r', centerContinuous: 'c' } as any)[a.horizontal]; s.v = ({ top: 't', middle: 'm', center: 'm' } as any)[a.vertical];
    if (st.border) s.e = (Object.keys(SIDES) as (keyof typeof SIDES)[]).map((k) => { const e = st.border[SIDES[k]], i = EDGES.indexOf(e?.style ?? ''); return i > 0 ? `${k}${i.toString(16)}${color(e.color) ?? '#000000'}` : ''; }).join(''); if (st.numFmt && st.numFmt !== 'General') s.n = String(st.numFmt.formatCode ?? st.numFmt); const k = styleKey(s); seen.set(st, k); return k; };
  let cut = false; const tabs: Tab[] = wb.worksheets.map((ws: any, i: number): Tab => {
    const cells: Cells = {}, p: Tab['p'] = {}; let rows = 0, cols = 0;
    ws.eachRow({ includeEmpty: false }, (row: any, r1: number) => {
      const r = r1 - 1; if (r >= ROWS) { cut = true; return; } if (row.height && !row.hidden) { const h = Math.round(row.height * 4 / 3); if (h !== TALL && Math.abs(row.height - (ws.properties?.defaultRowHeight ?? 15)) > 0.5) p[`h${r}`] = h; } if (row.hidden) p[`y${r}`] = true;
      row.eachCell({ includeEmpty: false }, (c: any, c1: number) => {
        const k = c1 - 1; if (k >= COLS) { cut = true; return; } if (c.isMerged && c.master !== c) return; const v = c.value, out: Cell = {}, s = look(c); if (s) out.s = s;
        if (v && typeof v === 'object' && !(v instanceof Date)) {
          if (v.richText) lost.mixed++; if (v.hyperlink) lost.links++; if ('formula' in v || 'sharedFormula' in v) { const f = c.formula ? formula(String(c.formula)) : null; if (f) out.f = f; else { lost.values++; const x = plain(v.result); if (x !== undefined) out.v = x; } } else { const x = plain(v); if (x !== undefined) out.v = x; }
        } else { const x = plain(v); if (x !== undefined && x !== '') out.v = x; }
        if (c.note) lost.notes++; if (out.v === undefined && !out.f && !out.s) return; (cells[r] ??= {})[k] = out; rows = Math.max(rows, r1); cols = Math.max(cols, c1);
      });
    });
    (ws.columns ?? []).forEach((c: any, x: number) => { if (x >= COLS || !c) return; if (c.hidden) p[`x${x}`] = true; else if (c.width) { const w = Math.round(c.width * 7 + 5); if (w !== WIDE) p[`w${x}`] = w; } });
    for (const m of (ws.model?.merges ?? []) as string[]) { const x = boxOf(m); if (x && x[2] < ROWS && x[3] < COLS) p[`m${x[0]},${x[1]}`] = [x[2], x[3]]; }
    const view = ws.views?.find((x: any) => x.state === 'frozen'); if (view) p.freeze = [Math.min(1000, view.ySplit ?? 0), Math.min(100, view.xSplit ?? 0)]; if (ws.views?.[0]?.showGridLines === false) p.lines = false; if (ws.state && ws.state !== 'visible') p.hide = true; const tint = color(ws.properties?.tabColor); if (tint) p.color = tint;
    const f = ws.autoFilter, box = typeof f === 'string' ? boxOf(f) : null; if (box) p.filter = { at: box, by: {} }; lost.rules += (ws.conditionalFormattings?.length ?? 0) + Object.keys(ws.dataValidations?.model ?? {}).length; return { id: `s${i + 1}`, name: ws.name, rows: Math.max(rows + 50, 200), cols: Math.max(cols + 2, 26), cells, p };
  });
  if (tabs.length && tabs.every((t) => t.p.hide)) delete tabs[0]!.p.hide; const charts = count(/^xl\/(charts\/chart|chartsheets\/)/), pics = count(/^xl\/media\//), pivots = count(/^xl\/pivotTables\//), tables = count(/^xl\/tables\//);
  if (charts) left.push(many(charts, 'chart')); if (pics) left.push(many(pics, 'picture')); if (pivots) left.push(`${many(pivots, 'pivot table')} (values stay)`); if (tables) left.push(`${many(tables, 'table')} (cells stay)`); if (names.some((x) => /vbaProject/.test(x))) left.push('macros'); if (lost.notes || count(/^xl\/threadedComments\//)) left.push('notes'); if (lost.links) left.push(many(lost.links, 'link')); if (lost.rules) left.push('rules for cells');
  if (lost.mixed) left.push('mixed looks inside a cell'); if (lost.values) left.push(`${many(lost.values, 'formula')} (value stays)`); if (cut) left.push(`all after ${at(ROWS - 1, COLS - 1)}`); return { book: cleanBook({ tabs }), left };
}

// Functions that Excel knows only by a longer name in the file: without it the cell shows #NAME? there.
const NEW = new Set('ACOT ACOTH AGGREGATE ARABIC BASE BETA.DIST BETA.INV BINOM.DIST BINOM.DIST.RANGE BINOM.INV BITAND BITLSHIFT BITOR BITRSHIFT BITXOR BYCOL BYROW CEILING.MATH CEILING.PRECISE CHISQ.DIST CHISQ.DIST.RT CHISQ.INV CHISQ.INV.RT CHISQ.TEST CHOOSECOLS CHOOSEROWS COMBINA CONCAT CONFIDENCE.NORM CONFIDENCE.T COT COTH COVARIANCE.P COVARIANCE.S CSC CSCH DAYS DECIMAL DROP ENCODEURL EXPAND EXPON.DIST F.DIST F.DIST.RT F.INV F.INV.RT F.TEST FILTER FLOOR.MATH FLOOR.PRECISE FORECAST.ETS FORECAST.LINEAR FORMULATEXT GAMMA GAMMA.DIST GAMMA.INV GAMMALN.PRECISE GAUSS HSTACK HYPGEOM.DIST IFNA IFS IMCOSH IMCOT IMCSC IMCSCH IMSEC IMSECH IMSINH IMTAN ISFORMULA ISOWEEKNUM LAMBDA LET LOGNORM.DIST LOGNORM.INV MAKEARRAY MAP MAXIFS MINIFS MODE.MULT MODE.SNGL MUNIT NEGBINOM.DIST NORM.DIST NORM.INV NORM.S.DIST NORM.S.INV NUMBERVALUE PDURATION PERCENTILE.EXC PERCENTILE.INC PERCENTRANK.EXC PERCENTRANK.INC PERMUTATIONA PHI POISSON.DIST QUARTILE.EXC QUARTILE.INC RANDARRAY RANK.AVG RANK.EQ REDUCE RRI SCAN SEC SECH SEQUENCE SHEET SHEETS SKEW.P SORT SORTBY STDEV.P STDEV.S SWITCH T.DIST T.DIST.2T T.DIST.RT T.INV T.INV.2T T.TEST TAKE TEXTAFTER TEXTBEFORE TEXTJOIN TEXTSPLIT TOCOL TOROW UNICHAR UNICODE UNIQUE VALUETOTEXT VAR.P VAR.S VSTACK WEIBULL.DIST WRAPCOLS WRAPROWS XLOOKUP XMATCH XOR Z.TEST'.split(' ')), DEEP = new Set(['FILTER', 'SORT']);
const outFormula = (f: string): string => f.slice(1).replace(/"(?:[^"]|"")*"|([A-Za-z][\w.]*)(?=\s*\()/g, (all, n: string | undefined) => { const u = n?.toUpperCase(); return u && NEW.has(u) ? `_xlfn.${DEEP.has(u) ? '_xlws.' : ''}${u}` : all; });
export async function writeXlsx(book: Book, values: Record<string, any>): Promise<{ data: Buffer; left: string[] }> {
  const wb = new (Excel().Workbook)(), left: string[] = [], put = (c: string) => ({ argb: `FF${c.slice(1).toUpperCase()}` }), styles = new Map<string, any>(); let picked = false; wb.calcProperties = { fullCalcOnLoad: true };
  const look = (key: string): any => { const had = styles.get(key); if (had) return had; const s = styleOf(key), o: any = { font: { name: s.f ?? 'Arial', size: s.z ?? 11, ...(s.b ? { bold: true } : {}), ...(s.i ? { italic: true } : {}), ...(s.u ? { underline: true } : {}), ...(s.k ? { strike: true } : {}), ...(s.c ? { color: put(s.c) } : {}) } };
    if (s.g) o.fill = { type: 'pattern', pattern: 'solid', fgColor: put(s.g), bgColor: { indexed: 64 } }; if (s.h || s.v || s.w) o.alignment = { ...(s.h ? { horizontal: { l: 'left', c: 'center', r: 'right' }[s.h] } : {}), ...(s.v ? { vertical: { t: 'top', m: 'middle', b: 'bottom' }[s.v] } : {}), ...(s.w ? { wrapText: true } : {}) };
    if (s.e) { o.border = {}; for (const m of s.e.matchAll(/([trbl])([1-9a-d])(#[0-9a-f]{6})/g)) o.border[SIDES[m[1] as 't']] = { style: EDGES[parseInt(m[2]!, 16)], color: put(m[3]!) }; } if (s.n) o.numFmt = s.n; styles.set(key, o); return o; };
  for (const t of book.tabs) {
    const f = t.p.freeze as [number, number] | undefined, filter = t.p.filter as { at: [number, number, number, number]; by: Record<string, string[]> } | undefined;
    const ws = wb.addWorksheet(t.name, { properties: { defaultColWidth: (WIDE - 5) / 7, defaultRowHeight: TALL * 0.75, ...(t.p.color ? { tabColor: put(t.p.color as string) } : {}) }, state: t.p.hide ? 'hidden' : 'visible', views: [{ ...(f ? { state: 'frozen', ySplit: f[0], xSplit: f[1], topLeftCell: `${colName(f[1])}${f[0] + 1}` } : {}), showGridLines: t.p.lines !== false }] });
    for (const r in t.cells) for (const c in t.cells[r]) {
      const x = t.cells[r]![c]!, cell = ws.getCell(Number(r) + 1, Number(c) + 1), v = values[t.id]?.[r]?.[c]; cell.style = look(x.s ?? '');
      if (x.f) { const bad = typeof v?.v === 'string' && /^#[A-Z/0!?]+$/.test(v.v), res = v?.t === 3 ? !!v.v : bad ? { error: v.v } : v?.v; cell.value = { formula: outFormula(x.f), ...(res !== undefined && res !== null ? { result: res } : {}) }; } else if (x.v !== undefined) cell.value = x.v;
    }
    for (const k in t.p) { const v = t.p[k] as any, i = Number(k.slice(1)) + 1, m = /^m(\d+),(\d+)$/.exec(k); if (/^w\d/.test(k)) ws.getColumn(i).width = (v - 5) / 7; else if (/^h\d/.test(k)) ws.getRow(i).height = v * 0.75; else if (/^x\d/.test(k)) ws.getColumn(i).hidden = true; else if (/^y\d/.test(k)) ws.getRow(i).hidden = true; else if (m) try { ws.mergeCells(Number(m[1]) + 1, Number(m[2]) + 1, v[0] + 1, v[1] + 1); } catch { /* one that lies over another */ } }
    if (filter) { const a = filter.at; ws.autoFilter = { from: { row: a[0] + 1, column: a[1] + 1 }, to: { row: a[2] + 1, column: a[3] + 1 } }; if (Object.keys(filter.by).length) picked = true; }
  }
  if (picked) left.push('what the filters hide'); return { data: Buffer.from(await wb.xlsx.writeBuffer()), left };
}
