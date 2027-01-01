// What a chat may do with data (bakery_data): list the looks of its project, ask files of its own space or a saved look, make and change looks, and bring one up beside itself (docs-open.ts).
// Every question and chart is tried before it is kept. A look the owner worked on is never written here: the change waits beside it until they accept or refuse it.
import { askOf, cellText, cleanLook, count, lookOf } from '../client/data-core.ts';
import type { Chart, Look, Part, Points, Src } from '../client/data-core.ts';
import { about } from './data-files.ts';
import type { Files } from './data-files.ts';
import type { Answer, Wrong } from './data-work.ts';
import { SAID, stamp } from './docs-agent.ts';
import type { Who } from './docs-agent.ts';
import type { Papers } from './papers.ts';

export type DataWho = Who & { file?(path: string): Promise<Src> };   // file: a file of the chat's own space, by the name it gave; none for the Baker, who has no space
const WAITS = 'It waits in Data for the owner to accept or refuse. Tell them.', ROWS = 200, PEEK = 20, CELL = 500, LONG = 1e5, KINDS = ['bar', 'line', 'points'];
const why = (w: Wrong): Error => new Error(`${w.full ?? w.error}${w.line ? ` (line ${w.line}${w.at ? `, letter ${w.at}` : ''})` : ''}`);
const safe = (s: string): string => (s.length > CELL ? `${s.slice(0, CELL)}…` : s).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n|\r/g, '<br>');
function chartOf(v: unknown): Chart | null {
  const c = (v ?? {}) as Record<string, unknown>; if (!Object.keys(c).length) return null; const y = typeof c.y === 'string' ? [c.y] : c.y;
  if (!KINDS.includes(String(c.kind)) || typeof c.x !== 'string' || !c.x || !Array.isArray(y) || !y.length || !y.every((n) => typeof n === 'string')) throw new Error('chart is {"kind": "bar", "line" or "points", "x": a column, "y": [columns]}'); return { kind: c.kind as Chart['kind'], x: c.x, y, by: typeof c.by === 'string' ? c.by : '' };
}
// What the chart shows, in words: a chat has no picture of it.
async function drawn(files: Files, look: Look): Promise<string> {
  const c = look.chart; if (!c) return ''; const r = await about<Points>(files, look, { do: 'chart', ask: askOf(look), chart: c }); if (!r.data) throw why(r.wrong!); const p = r.data, n = p.at.length, by = c.by && c.by !== c.x;
  return `\nChart: ${c.kind}, x ${c.x}, y ${(by ? c.y.slice(0, 1) : c.y).join(', ')}${by ? `, by ${c.by} (${p.names.map((s) => safe(s)).join(', ')})` : ''}, ${count(n)} ${n === 1 ? 'point' : 'points'}${p.how ? ` of ${count(p.all)}, ${p.how === 'first' ? 'only the first are drawn' : 'evenly picked'}` : ''}${p.lines.every((l) => l.every((v) => v === null)) ? '. Nothing is drawn: y is empty' : ''}`;
}
async function tried(files: Files, look: Look): Promise<{ a: Answer; note: string; chart: string }> {
  const r = await about<Answer>(files, look, { do: 'answer', ask: askOf(look) }); if (!r.data) throw why(r.wrong!); const chart = await drawn(files, look);
  return { a: r.data, chart, note: `${r.changed.length ? `\nChanged since the owner last saw it: ${r.changed.join(', ')}` : ''}${r.late.length ? `\nThe last changes of ${r.late.join(', ')} are not in yet` : ''}` };
}
async function table(files: Files, look: Look, most: number): Promise<string> {
  const { a, note } = await tried(files, { ...look, chart: null }), r = await about<(string | null)[][]>(files, look, { do: 'rows', ask: askOf(look), from: 0, n: most }); if (!r.data) throw why(r.wrong!);
  const out: string[] = []; let n = 0; for (const l of r.data) { const s = `| ${l.map((v, i) => safe(cellText(v, a.cols[i]!.kind, true))).join(' | ')} |`; if ((n += s.length) > LONG && out.length) break; out.push(s); }
  return `Tables: ${a.tables.map((t) => (t.name === t.file.replace(/\.[^.]*$/, '') ? t.name : `${t.name} (${t.file})`)).join(', ')}\nColumns: ${a.cols.map((c) => `${c.name} (${c.kind}${c.empty ? `, ${count(c.empty)} empty` : ''})`).join(', ')}\nRows: ${count(a.rows)}${out.length < a.rows ? `, here are the first ${out.length}` : ''}${note}\n\n| ${a.cols.map((c) => safe(c.name)).join(' | ')} |\n|${'---|'.repeat(a.cols.length)}\n${out.join('\n')}`;
}
export async function dataDo(papers: Papers<Part, any>, files: Files, b: Record<string, unknown>, who: DataWho): Promise<string> {
  await papers.ready; const own = papers.list().filter((d) => who.project === undefined || d.project === who.project), str = (v: unknown, most: number): string => { const s = typeof v === 'string' ? v : ''; if (s.length > most) throw new Error('That is too long'); return s; };
  if (b.do === 'list') return own.slice(0, 200).map((d) => `${d.id} | ${d.title} | ${stamp(d.changed)}${d.asks ? ' | a change waits' : ''}`).join('\n') || 'No looks in this project';
  const sql = str(b.sql, 1e5).trim(), names = Array.isArray(b.files) ? b.files.map((f) => str(f, 4000)).filter(Boolean) : []; if (names.length > 20) throw new Error('20 files at once at the most');
  const got = async (): Promise<Src[]> => { const l: Src[] = []; for (const n of names) { if (!who.file) throw new Error('Files are given in the Data window'); const f = await who.file(n); if (!l.some((x) => x.id === f.id)) l.push(f); } return l; };
  if (b.do === 'make' || (b.do === 'ask' && names.length)) {
    const chart = b.do === 'make' ? chartOf(b.chart) : null; if (!names.length) throw new Error('Give files'); if (b.do === 'make' && own.length >= 500) throw new Error('This project has 500 looks'); const look = cleanLook({ files: await got(), sql, chart, see: chart ? 'chart' : 'table' }); if (b.do === 'ask') return table(files, look, sql ? ROWS : PEEK);
    const { a, note, chart: shows } = await tried(files, look), d = await papers.make({ title: str(b.title, 200), project: who.project ?? str(b.project, 200), delta: [{ look }] }, who.by); return `${d.id}\nMade: ${d.title}\nRows: ${count(a.rows)}${shows}${note}`;
  }
  const row = own.find((d) => d.id === b.id); if (!row) throw new Error(b.do === 'ask' && b.id === undefined ? 'Give files or id' : 'No such look in this project');
  if (b.do === 'open' && who.open) return SAID[await who.open(row.id)].replace('the document', 'the look');
  const now = await papers.one(row.id), mine = now.asks?.find((x) => x.chat === who.chat), cur = lookOf(mine ? papers.proposed(now, mine) : now.delta);
  if (b.do === 'ask') { const look = sql ? { ...cur, sql, filters: [], group: null, sort: null } : cur; return `Title: ${now.title}\nFiles: ${cur.files.map((f) => f.name).join(', ')}${!sql && cur.sql ? `\nSQL: ${cur.sql}` : ''}${!sql && cur.filters.length + (cur.group ? 1 : 0) ? '\nFiltered or put together as the look has it' : ''}${mine ? '\nThis is the look with your change, which waits for the owner.' : ''}${sql ? '' : await drawn(files, cur).catch((e: Error) => `\nThe chart cannot be drawn: ${e.message}`)}\n${await table(files, look, ROWS)}`; }
  if (b.do !== 'change') throw new Error('do is list, ask, make, change or open');
  const title = str(b.title, 200).trim(), set: Partial<Look> = {}; if (names.length) set.files = await got(); if (sql) Object.assign(set, { sql, table: '', filters: [], group: null, sort: null }); if (b.chart !== undefined) { set.chart = chartOf(b.chart); set.see = set.chart ? 'chart' : 'table'; } else if (sql && cur.chart) set.chart = cur.chart;
  if (!Object.keys(set).length && !title) throw new Error('Give files, sql, chart or title'); const t = Object.keys(set).length ? await tried(files, cleanLook({ ...cur, ...set })) : null, outcome = t ? `\nRows: ${count(t.a.rows)}${t.chart}${t.note}` : '';
  return papers.agentChange(row.id, who, (from) => [{ look: cleanLook({ ...lookOf(from), ...set }) }], title, str(b.note, 300)).then((r) => (r === 'same' ? 'Nothing is different' : `${r === 'waits' ? WAITS : 'Changed'}${outcome}`));
}
