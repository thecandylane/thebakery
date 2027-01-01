// Files into sheets and sheets into files, and what the formulas come to: each job in a worker of its own (sheets-work.ts), with a memory and a time it cannot go over, two at once at the most.
import { extname } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { Book } from '../client/sheets-core.ts';
import { words } from './docs-files.ts';
import type { Job, Shown, Values } from './sheets-work.ts';

let running = 0; const queue: (() => void)[] = [], TIME = 60000;
async function work<T>(job: Job, late = 'This file is too big'): Promise<T> {
  if (running >= 2) await new Promise<void>((go) => queue.push(go)); else running++;
  try {
    return await new Promise<T>((done, fail) => {
      const w = new Worker(new URL('./sheets-work.ts', import.meta.url), { workerData: job, resourceLimits: { maxOldGenerationSizeMb: 1500 }, env: { NODE_NO_WARNINGS: '1' }, execArgv: ['--no-warnings'] }), t = setTimeout(() => { fail(new Error(late)); void w.terminate(); }, TIME);
      w.once('message', (m: { data?: T; error?: string }) => { if (m.error !== undefined) fail(new Error(m.error)); else done(m.data!); clearTimeout(t); void w.terminate(); }); w.once('error', (e) => { clearTimeout(t); if ((e as { code?: string }).code !== 'ERR_WORKER_OUT_OF_MEMORY') console.error('sheets:', e.message); fail(new Error(late)); }); w.once('exit', () => { clearTimeout(t); fail(new Error(late)); });
    });
  } finally { const next = queue.shift(); if (next) next(); else running--; }
}
export async function readSheet(name: string, b: Buffer): Promise<{ title: string; book: Book; left: string[] }> {
  const kind = extname(name).toLowerCase(), title = name.slice(0, name.length - kind.length).trim() || 'Untitled'; if (kind !== '.xlsx' && kind !== '.csv') throw new Error('Only .xlsx and .csv files');
  if (kind === '.csv' && b.includes(0) && b[0]! < 0xfe) throw new Error('This file holds no words');
  return { title, ...await work<{ book: Book; left: string[] }>(kind === '.csv' ? { do: 'read', kind: 'csv', data: words(b) } : { do: 'read', kind: 'xlsx', data: b }) };
}
export const TYPES: Record<string, string> = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv; charset=utf-8' };
export async function sheetFile(book: Book, as: string, tab?: string): Promise<{ data: Buffer; left: string[] }> { if (as !== 'xlsx' && as !== 'csv') throw new Error('unknown'); const r = await work<{ data: Uint8Array; left: string[] }>({ do: 'write', kind: as, book, tab }); return { data: Buffer.from(r.data), left: r.left }; }
// What each cell shows. Asked again for the same sheet within the minute it is not worked out anew: today() and now() may be that old.
const had = new WeakMap<Book, { at: number; p: Promise<{ values: Values; shown: Shown }> }>();
export function shownOf(book: Book): Promise<{ values: Values; shown: Shown }> { const was = had.get(book); if (was && Date.now() - was.at < 60000) return was.p; const p = work<{ values: Values; shown: Shown }>({ do: 'values', book, show: true }, 'These formulas take too long'); had.set(book, { at: Date.now(), p }); p.catch(() => had.delete(book)); return p; }
