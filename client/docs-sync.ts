// How an open document and the desk stay one, whoever else changes it. It knows what the desk has (base, at rev) and what stands in the editor; what the owner did since is kept as it was done.
// A save goes out whole, with the rev it began from. When another window or an agent was first, their change is put into the editor under ours, and ours is saved on top: no side loses a word.
// What is not saved is also kept in this browser (store), so that a crash or a closed window loses nothing. A save whose answer never came is sent again under the same key, and the desk does it once.
import { clean as cleanDoc } from './docs-core.ts';
import type { Look, Op } from './docs-core.ts';

export interface Shown { id: string; title: string; project: string; rev: number; changed: number; by: string; touched: boolean; deleted?: number; look: Look; delta: Op[]; asks?: Waits[]; since?: unknown[][] }   // since: each change after the rev that was asked with, as it was made
export interface Waits { id: string; by: string; at: number; note: string }   // a change of an agent that the owner has not answered
export type Extra = Record<string, unknown>;   // what goes with a save: keep, for a version before it
export interface Draft { win: string; n: number; rev: number; base: Op[]; now: Op[]; change?: unknown[]; extra?: Extra; flight?: { doc: Op[]; change: unknown[]; key: string; extra?: Extra } }
export type Answer = { ok: true; data: any } | { ok: false; error: string; away?: boolean };   // away: nobody knows whether it was done
export interface Change { ops: unknown[]; transform(c: Change, first?: boolean): Change; compose(c: Change): Change; diff(c: Change): Change; slice(from: number, to?: number): Change }
export type DeltaKind = new (ops?: unknown[]) => Change;
export type Saved = 'saved' | 'saving' | 'away' | 'refused';
interface Ways {
  Delta: DeltaKind; id: string; from: Draft; clean?(x: unknown): Op[]; same?(a: Op[], b: Op[]): boolean; mend?: boolean;   // what a paper is made of, when it is no document (sheets-core.ts)
  contents(): Op[]; apply(c: Change): void;   // the editor
  call(body: Record<string, unknown>): Promise<Answer>;
  store(d: Draft | null): void; said(now: Saved, why: string): void; came(d: Shown): void;
}
const alike = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const LATE = 600, AGAIN = 3000;

export function sync({ Delta, clean = cleanDoc, same = alike, mend, id, from, contents, apply, call, store, said, came }: Ways) {
  const { win } = from;   // names this window to the desk; n counts its saves
  let { n, rev, base, flight } = from, extra = from.extra, busy: Promise<boolean> | null = null, late: ReturnType<typeof setTimeout> | undefined, soon: ReturnType<typeof setTimeout> | undefined, over = false, typing = 0, last: Op[] | null = null;   // last: what stood here when it was left; by then the editor shows another one
  let did: Change = new Delta(from.change ?? new Delta(flight?.doc ?? base).diff(new Delta(from.now)).ops);   // after the save that is out, or after base
  const now = () => last ?? clean(contents());
  // The change from one state to the next: as it was made, when that leads there. Else by comparing, which may say 'deleted here, written there' of words that only stayed; two sides that both say so would double them. mend: the change stays as it was made and only what is missing to b is put after it, so that rows that came in are still known as that.
  const fits = (a: Op[], c: Change, b: Op[]) => { try { return same(clean(new Delta(a).compose(c).ops), b); } catch { return false; } };
  const between = (a: Op[], c: Change | null, b: Op[]): Change => { if (c && fits(a, c, b)) return c; if (c && mend) try { return c.compose(new Delta(new Delta(a).compose(c).ops).diff(new Delta(b))); } catch { /* compared as a whole */ } return new Delta(a).diff(new Delta(b)); };
  const put = () => { clearTimeout(soon); soon = undefined; const doc = now(); store(!flight && !extra && same(doc, base) ? null : { win, n, rev, base, now: doc, change: did.ops, ...(extra ? { extra } : {}), ...(flight ? { flight } : {}) }); };
  // The desk has a newer one: what they did goes into the editor, and what we did since base stands on top.
  const take = (d: Shown, told = false) => {   // told: the desk refused our rev, whichever is the higher
    if (d.rev > rev || (told && d.rev !== rev)) {
      const theirs = clean(d.delta), mine = between(base, did, now()), other = between(base, d.since ? d.since.reduce<Change>((a, ops) => a.compose(new Delta(ops)), new Delta()) : null, theirs);
      if (other.ops.length) { const c = mine.transform(other, false); if (last) last = clean(new Delta(last).compose(c).ops); else apply(c); }
      did = other.transform(mine, true);
      base = theirs; rev = d.rev;
    }
    came(d);
  };
  const plan = (ms: number) => { clearTimeout(late); if (!over) late = setTimeout(() => void flush(), ms); };
  const run = async (): Promise<boolean> => {
    for (;;) {
      if (!flight) {
        const doc = now(); if (!extra && same(doc, base)) { typing = 0; did = new Delta(); put(); said('saved', ''); return true; }
        flight = { doc, change: between(base, did, doc).ops, key: `${win}.${++n}`, ...(extra ? { extra } : {}) }; extra = undefined; did = new Delta();
      }
      put(); said('saving', '');
      const sent = flight, r = await call({ ...sent.extra, op: 'save', id, rev, key: sent.key, delta: sent.doc, change: sent.change });
      const undone = () => { did = new Delta(sent.change).compose(did); };
      if (!r.ok) {
        if (!r.away) { flight = undefined; undone(); extra = { ...sent.extra, ...extra }; if (!Object.keys(extra).length) extra = undefined; }
        put(); said(r.away ? 'away' : 'refused', r.error); plan(AGAIN); return false;
      }
      flight = undefined;
      if (r.data.stale) { undone(); if (sent.extra) extra = { ...sent.extra, ...extra }; }
      else { base = sent.doc; if (!r.data.done) rev = r.data.rev; }
      if (r.data.doc) take(r.data.doc, true);
      put();
    }
  };
  const flush = (): Promise<boolean> => { clearTimeout(late); return (busy ??= run().finally(() => { busy = null; })); };
  return {
    // The owner changed something: c, as the editor says it. It is in this browser at once, and at the desk when they rest, or after a few seconds of typing on.
    typed(c: Change): void { did = did.compose(c); typing ||= Date.now(); soon ??= setTimeout(put, 60); plan(Date.now() - typing > AGAIN ? 0 : LATE); },
    // All that stands here is at the desk when this is done (false: it is not). what: goes with the save.
    async save(what?: Extra): Promise<boolean> { if (busy) await busy; if (what) extra = { ...extra, ...what }; return flush(); },
    put, take: (d: Shown) => { if (!busy && !flight) take(d); },   // while a save is out its answer tells
    get rev() { return rev; },
    stop(): void { if (over) return; over = true; clearTimeout(late); if (soon) put(); last = now(); },
  };
}
export type Sync = ReturnType<typeof sync>;

// An agent's change, made on base, as a change to what stands there now: nothing the owner did since is lost.
export const laid = (Delta: DeltaKind, base: Op[], theirs: Op[], now: Op[]): Change => { const from = new Delta(base); return from.diff(new Delta(now)).transform(from.diff(new Delta(theirs)), true); };
// What stands there now with that change in it, and the change itself: what Accept does, in the window and on the desk alike.
export const taken = (Delta: DeltaKind, ask: { base: any[]; delta: any[] }, now: any[]): { change: Change; all: any[] } => { const change = laid(Delta, ask.base, ask.delta, now); return { change, all: new Delta(now).compose(change).ops }; };
// The same to look at: new words green, words that go red and struck, words that only look different yellow.
export function marked(Delta: DeltaKind, now: Op[], c: Change): Op[] {
  const all = new Delta(now), out: Op[] = []; let at = 0;
  const put = (ops: Op[], more: Record<string, unknown>) => { for (const o of ops) for (const s of typeof o.insert === 'string' ? o.insert.split(/(\n+)/) : [o.insert]) if (s) out.push({ insert: s, attributes: { ...o.attributes, ...(typeof s === 'string' && s[0] !== '\n' ? more : {}) } }); };
  for (const o of c.ops as { insert?: Op['insert']; retain?: number; delete?: number; attributes?: Record<string, unknown> }[]) {
    if (o.insert !== undefined) { put([{ insert: o.insert, attributes: o.attributes }], { background: '#b7ebc0' }); continue; }
    const n = o.retain ?? o.delete ?? 0, was = all.slice(at, at + n); at += n;
    if (o.delete) put(was.ops as Op[], { background: '#fad2cf', strike: true }); else put((o.attributes ? was.compose(new Delta([{ retain: n, attributes: o.attributes }])) : was).ops as Op[], o.attributes ? { background: '#fff475' } : {});
  }
  put(all.slice(at).ops as Op[], {}); return cleanDoc(out);
}

// What another window of this browser left behind when it went down: it is saved as if that window were still there.
export async function rescue(Delta: DeltaKind, id: string, from: Draft, call: Ways['call'], store: Ways['store'], clean?: Ways['clean'], mend = false): Promise<boolean> {
  let doc = new Delta(from.now);
  const s = sync({ Delta, ...(clean ? { clean, mend } : {}), id, from, contents: () => doc.ops as Op[], apply: (c) => { doc = doc.compose(c); }, call, store, said: () => { /* nobody looks */ }, came: () => { /* nobody looks */ } });
  try { return await s.save(); } finally { s.stop(); }
}
