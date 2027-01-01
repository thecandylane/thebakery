// The looks of the Data window: DATA/data. How they are kept, their versions and what waits for the owner is papers.ts; the files and the answers are data-files.ts; what a chat may do is data-agent.ts. No call here ever changes a file.
//   GET  /live/data  as of every paper; ?id&view the rows of a look's answer (?from ?n), ?id&view=chart its points: for the phone; ?id&as=csv its whole answer, written as it is read
//   POST /live/data?file=<name> a file as the body: it is kept here and becomes a look, or joins the one in ?to
//   POST /live/data {op: answer | rows | reckon | values | chart, look, ...}   what the window asks of the look as it stands there now. A mistake in a question is an answer too: {wrong}
//        {op: stop, win} ends what that window asked; {op: pick} the Mac's own window for files; {op: out, chat, out} a card of a chat; {op: sheet, id} the answer as a sheet
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, extname } from 'node:path';
import { askOf, clean, cleanLook, lookOf, Looks as Changes, MANY } from '../client/data-core.ts';
import type { Ask, Look, Part, Points, Src } from '../client/data-core.ts';
import { dataDo } from './data-agent.ts';
import { about, filesIn } from './data-files.ts';
import type { Answer, Job } from './data-work.ts';
import { PICTURE_POLICY } from './picture-kind.ts';
import { papersIn } from './papers.ts';
import type { Doc, Kind, Papers } from './papers.ts';

export type Shows = Papers<Part, Record<string, never>>;
export interface Hooks { pick(): Promise<string[]>; out(chat: string, out: string): Promise<{ name: string; size: number; file?: import('node:fs/promises').FileHandle; data?: Buffer } | null>; sheet(name: string, csv: Buffer, project: string): Promise<{ id: string }> }
const ENDS = 20000, int = (v: unknown, most: number): number => { const n = Number(v); return Number.isInteger(n) && n >= 0 ? Math.min(n, most) : 0; };

const as = (title: string, end: string): string => `attachment; filename*=UTF-8''${encodeURIComponent(`${title.replace(/[\\/:]/g, '-')}.${end}`).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`;
export const titleOf = (name: string): string => basename(name, extname(name)).slice(0, 200) || 'Untitled';

export function dataIn(data: string, hooks: Hooks, now?: () => number) {
  const files = filesIn(data), stops = new Map<string, Set<AbortController>>();
  const kind: Kind<Part, Record<string, never>> = {
    name: 'data', one: 'look', blank: clean([]), clean, look: () => ({}), same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    text: (p) => { const l = lookOf(p); return [...l.files.map((f) => f.name), l.table, l.sql].join('\n'); }, count: (p) => lookOf(p).files.length, size: (p) => lookOf(p).sql.length, empty: (p) => !lookOf(p).files.length,
    Delta: () => Changes as never,
    async find(p, at) {   // a column by its name, a row by its number, or both: shop, row 12
      const a = await about<Answer>(files, lookOf(p), { do: 'answer', ask: askOf(lookOf(p)) }); if (!a.data) throw new Error(a.wrong!.error); const { cols, rows } = a.data, col = (s: string) => cols.find((c) => c.name === s)?.name ?? cols.find((c) => c.name.toLowerCase() === s.toLowerCase())?.name;
      const all = col(at); if (all !== undefined) return { col: all }; const m = /^(?:(.+?),?\s+)?row\s+([\d,]+)$/i.exec(at), name = m ? m[1] : at, c = name === undefined ? undefined : col(name), row = m ? Number(m[2]!.replaceAll(',', '')) : undefined;
      if (name !== undefined && c === undefined) throw new Error(`There is no column ${name.slice(0, 80)}. Columns: ${cols.map((x) => x.name).join(', ').slice(0, 1000)}`); if (row !== undefined && (row < 1 || row > rows)) throw new Error(`There are ${rows} rows`); return { ...(c === undefined ? {} : { col: c }), ...(row === undefined ? {} : { row }) };
    },
    say: (_, at) => ('col' in at || 'row' in at ? [at.col, at.row === undefined ? '' : `row ${at.row}`].filter(Boolean).join(', ') : ''),
    most: { body: 1e6, asks: 1e6, steps: 1e5 }, types: { csv: 'text/csv; charset=utf-8' }, agent: (papers, b, who) => dataDo(papers, files, b, who),
    read: async () => { throw new Error('unknown'); }, file: async () => { throw new Error('unknown'); },   // files go as they are read, below
    async view(d, q) {
      const look = lookOf(d.delta), head = { rev: d.rev, title: d.title, see: look.see, chart: look.chart };
      if (q.get('view') === 'chart') { const r = look.chart ? await about<Points>(files, look, { do: 'chart', ask: askOf(look), chart: look.chart }) : null; return { ...head, ...(r?.data ? { points: r.data } : { why: r?.wrong?.error ?? 'No chart' }) }; }
      const a = await about<Answer>(files, look, { do: 'answer', ask: askOf(look) }); if (!a.data) return { ...head, cols: [], rows: 0, from: 0, lines: [], why: a.wrong!.error };
      const from = int(q.get('from'), a.data.rows), r = await about<(string | null)[][]>(files, look, { do: 'rows', ask: askOf(look), from, n: int(q.get('n') ?? 100, 200) }); return { ...head, cols: a.data.cols.slice(0, 60), rows: a.data.rows, from, lines: (r.data ?? []).map((l) => l.slice(0, 60)), ...(r.wrong ? { why: r.wrong.error } : a.changed.length ? { why: `Changed: ${a.changed.join(', ')}` } : {}) };
    },
    async act(op, b, papers) {
      if (op === 'pick') { const l: Src[] = []; for (const p of (await hooks.pick()).slice(0, 20)) l.push(await files.add(p)); return l; }
      if (op === 'out') { const o = await hooks.out(String(b.chat), String(b.out)); if (!o) throw new Error('The file is gone'); try { const src = await files.copy(o.name, o), d = await papers.make({ title: titleOf(o.name), project: b.project, delta: [{ look: { files: [src] } }] }); return { id: d.id, title: d.title, left: [] }; } finally { await o.file?.close().catch(() => { /* it is shut */ }); } }
      if (op === 'stop') { for (const c of stops.get(String(b.win)) ?? []) c.abort(); return {}; }
      if (op === 'sheet') {
        const d = await papers.one(String(b.id)), look = lookOf(d.delta), a = await about<Answer>(files, look, { do: 'answer', ask: askOf(look) }); if (!a.data) throw new Error(a.wrong!.error); if (a.data.rows > MANY) throw new Error(`More than ${MANY.toLocaleString('en-US')} rows`);
        const c = await about<string>(files, look, { do: 'csv', ask: askOf(look), from: 0, n: MANY }); if (c.data === undefined) throw new Error(c.wrong!.error); return hooks.sheet(`${d.title}.csv`, Buffer.from(c.data), d.project);
      }
      const look = cleanLook(b.look), q: Ask = askOf(look), c = typeof b.c === 'string' ? b.c.slice(0, 1000) : '';
      const job: Job | null = op === 'answer' ? { do: op, ask: q } : op === 'rows' ? { do: op, ask: q, from: int(b.from, 1e12), n: int(b.n, 1000) } : op === 'reckon' ? { do: op, ask: q, c } : op === 'values' ? { do: op, ask: q, c, q: typeof b.q === 'string' ? b.q.slice(0, 200) : '' } : op === 'chart' && look.chart ? { do: op, ask: q, chart: look.chart } : null; if (!job) throw new Error('unknown');
      const win = String(b.win ?? '').slice(0, 60), stop = new AbortController(), mine = stops.get(win) ?? new Set(); mine.add(stop); stops.set(win, mine); try { return await about(files, look, job, stop.signal); } finally { mine.delete(stop); if (!mine.size) stops.delete(win); }
    },
  };
  const papers = papersIn(data, kind, now);
  // Two calls are not for papers.ts, which holds what comes and goes in memory: a file that comes, and the whole answer.
  const serve = async (req: IncomingMessage, res: ServerResponse, origin: string): Promise<void> => {
    const q = new URL(req.url!, 'http://localhost').searchParams, end = (code: number, v: unknown) => { if (res.headersSent) { res.destroy(); return; } res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(req.complete ? {} : { Connection: 'close' }) }); res.end(JSON.stringify(v)); };
    if (req.method === 'POST' && q.has('file')) {
      if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/octet-stream') return end(403, { ok: false, error: 'wrong origin' });
      try {
        const long = Number(req.headers['content-length'] ?? NaN), name = q.get('file')!; if (!Number.isSafeInteger(long)) throw new Error('It does not say how long it is');
        const src = await files.keep(name, long, req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>); if (q.has('to')) return end(200, { ok: true, data: src });
        const d = await papers.make({ title: titleOf(src.name), project: q.get('project') ?? '', delta: [{ look: { files: [src] } }] }); return end(200, { ok: true, data: { id: d.id, title: d.title, left: [] } });
      } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 200) }); }
    }
    if (req.method === 'GET' && q.get('as') === 'md' && q.has('id')) {   // for a chat: which look it is, and the first rows of what it shows
      try { const id = q.get('id')!, d = await papers.one(id), b = Buffer.from(`Look ${id} (bakery_data)\n${await dataDo(papers, files, { do: 'ask', id }, { chat: '', by: '' })}\n`); res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': as(d.title, 'md') }); res.end(b); return; } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 200) }); }
    }
    if (req.method === 'GET' && q.get('as') === 'csv' && q.has('id')) {
      try {
        const d = await papers.one(q.get('id')!), look = lookOf(d.delta), a = askOf(look), get = async (from: number) => { const r = await about<string>(files, look, { do: 'csv', ask: a, from, n: ENDS }); if (r.data === undefined) throw new Error(r.wrong!.error); return r.data; };
        const all = await about<Answer>(files, look, { do: 'answer', ask: a }); if (!all.data) throw new Error(all.wrong!.error); let part = await get(0);
        res.writeHead(200, { 'Content-Type': kind.types.csv!, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': PICTURE_POLICY, 'Content-Disposition': as(d.title, 'csv') });
        for (let from = 0; ;) { if (!res.write(part) && !res.destroyed) await new Promise<void>((go) => { const on = () => { res.off('drain', on); res.off('close', on); go(); }; res.on('drain', on); res.on('close', on); if (res.destroyed) on(); }); from += ENDS; if (res.destroyed || from >= all.data.rows) break; part = await get(from); }
        res.end(); return;
      } catch (e) { return end(200, { ok: false, error: (e as Error).message.slice(0, 200) }); }
    }
    return papers.serve(req, res, origin);
  };
  // A file that no look, no version and no waiting change names any more goes from the book. Of one that cannot be read nothing is known, so then all stay.
  const sweep = async (): Promise<void> => {
    await papers.sweep(); const used = new Set<string>(), note = (p?: readonly unknown[]) => { if (p) for (const f of lookOf(p).files) used.add(f.id); };
    for (const { id } of [...papers.list(), ...papers.list('', true)]) { const d = await papers.one(id) as Doc<Part, unknown>; note(d.delta); for (const x of d.asks ?? []) { note(x.base); note(x.delta); } for (const v of await papers.versions(id)) note((await papers.version(id, v.at)).delta); }
    await files.sweep(used);
  };
  return { ...papers, files, serve, sweep };
}
export type Data = ReturnType<typeof dataIn>;
