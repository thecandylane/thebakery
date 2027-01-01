// The way of the Sheets window to the desk. A sheet can be big, so only what was changed goes there and stays in this browser until it is there (docs-sync.ts works with whole ones).
import { apply, bookOf, clean, cleanOps, eq, join, rebase } from './sheets-core.ts';
import type { Part, SheetOp } from './sheets-core.ts';
import type { Draft } from './docs-sync.ts';
import { wire } from './docs-wire.ts';
import type { Wire } from './docs-wire.ts';

export const same = (a: Part[], b: Part[]): boolean => eq(bookOf(a), bookOf(b));
// What was left in this browser, put on what the desk has now. A save whose answer never came is sent again under its key: the desk does it once, and it was the first after the rev it named.
export async function settle(id: string, d: Draft, w: Pick<Wire, 'get' | 'call'>): Promise<Draft | null> {
  let change = cleanOps(d.change ?? []), rev = d.rev, others: unknown[][] | undefined = [], extra = d.extra; const f = d.flight;
  if (f) {
    const r = await w.call({ ...f.extra, op: 'save', id, rev, key: f.key, change: f.change }); if (!r.ok && r.away) throw new Error(r.error);
    if (r.ok && r.data.done) others = (r.data.doc.since as unknown[][] | undefined)?.slice(1); else if (r.ok && !r.data.stale) rev = r.data.rev; else { change = join([...cleanOps(f.change), ...change]); extra = { ...f.extra, ...extra }; if (r.ok) others = r.data.doc.since; }
    if (r.ok && r.data.doc) rev = r.data.doc.rev;   // others is all up to that one
  }
  const doc = await w.get(`?id=${id}`); if (doc.rev !== rev) { const x = await w.get(`?id=${id}&rev=${rev}`); if (!x || x.rev !== doc.rev) return settle(id, { ...d, rev, change, flight: undefined, extra } as Draft, w); others = others && x.since ? [...others, ...x.since] : undefined; }
  if (!change.length) return null; const base = clean(doc.delta), book = bookOf(base), names = (t: string) => book.tabs.find((x) => x.id === t)?.name ?? '';
  // The desk no longer knows what came between. Rows may have moved, so nothing is put into the sheet: it stands in one of its own.
  if (!others) { const r = await w.call({ op: 'new', title: `${doc.title}, found again`, project: doc.project, delta: [{ book: apply(book, change) }] }); if (!r.ok) throw new Error(r.error); return null; }
  const mine = rebase(cleanOps(others.flat()), change, true, names); return { win: d.win, n: d.n, rev: doc.rev, base, now: [{ book: apply(book, mine) }], change: mine, ...(extra && Object.keys(extra).length ? { extra } : {}) } as unknown as Draft;
}
const plain = wire({ name: 'sheets', one: 'sheet', clean, settle, slim: ({ win, n, rev, change, extra, flight }) => ({ win, n, rev, change, extra, ...(flight ? { flight: { change: flight.change, key: flight.key, extra: flight.extra } } : {}) }) as unknown as Draft });
export const SHEETS: Wire = { ...plain, call: (b) => { if (b.op !== 'save') return plain.call(b); const { delta: _, ...rest } = b; return plain.call(rest); } };
export async function draft(id: string): Promise<Draft | null> { const d = plain.draftOf(id); if (!d) return null; const full = await settle(id, d, plain); if (!full) plain.store(id)(null); return full; }
