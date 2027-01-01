// The way of a page to the papers of the desk (desk/papers.ts), documents or sheets, and the drafts this browser keeps until the desk has them. The windows and the phone's Docs (phone-docs.ts) share it.
import { clean, picsOf, text } from './docs-core.ts';
import { rescue } from './docs-sync.ts';
import type { Answer, DeltaKind, Draft } from './docs-sync.ts';

export interface Row { id: string; title: string; project: string; rev: number; changed: number; by: string; words: number; asks?: number; deleted?: number }
export const win: string = crypto.randomUUID();   // this page, as the desk knows it
// slim: a draft of a big thing holds only what was changed (docs-sync.ts); settle puts it on what the desk has now. any: is there something in it worth keeping when the desk has none of it any more?
export interface WireKind { name: 'docs' | 'sheets' | 'data' | 'boards' | 'slides' | 'solids' | 'designs' | 'notes'; one: string; clean(x: unknown): any[]; any?(x: any[]): boolean; settle?(id: string, d: Draft, w: Pick<Wire, 'get' | 'call'>): Promise<Draft | null>; slim?(d: Draft): Draft }
export interface Wire {
  get(q: string): Promise<any>; call(b: Record<string, unknown>): Promise<Answer>; store(id: string, w?: string): (d: Draft | null) => void;
  draftOf(id: string): Draft | null; lost(): boolean; hold(): void; rescueAll(Delta: DeltaKind): Promise<void>;
}
export function wire(k: WireKind): Wire {
  const at = `/live/${k.name}`;
  const get = async (q: string): Promise<any> => { const r = await fetch(`${at}${q}`); if (r.status === 204) return null; const d = await r.json(); if (!r.ok || d.ok === false) throw new Error(d.error ?? String(r.status)); return d; };
  // An answer that never came is not a no: the save may have been done.
  const call = async (b: Record<string, unknown>): Promise<Answer> => {
    try {
      const body = JSON.stringify(b), r = await fetch(at, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 60000 }), d = await r.json();
      return d.ok ? { ok: true, data: d.data } : { ok: false, error: String(d.error ?? r.status), ...(r.status === 403 || r.status >= 500 ? { away: true } : {}) };
    } catch { return { ok: false, error: 'The desk does not answer', away: true }; }
  };
  const keyOf = (id: string, w: string) => `bakery.${k.name}.draft.${id}.${w}`, DRAFT = new RegExp(`^bakery\\.${k.name}\\.draft\\.([0-9a-f-]{36})\\.([0-9a-f-]{36})$`);
  const store = (id: string, w = win) => (d: Draft | null) => { try { if (d) localStorage.setItem(keyOf(id, w), JSON.stringify(k.slim ? k.slim(d) : d)); else localStorage.removeItem(keyOf(id, w)); } catch { /* full: the desk still gets it in a moment */ } };
  const read = (key: string): Draft => { const d = JSON.parse(localStorage.getItem(key)!) as Draft; if (!k.settle) k.clean(d.now); return d; };
  // What this page itself still has of a paper that was left before the desk had it all.
  const draftOf = (id: string): Draft | null => { try { return localStorage.getItem(keyOf(id, win)) ? read(keyOf(id, win)) : null; } catch { return null; } };
  const lost = (): boolean => { try { return Object.keys(localStorage).some((x) => { const m = DRAFT.exec(x); return !!m && m[2] !== win; }); } catch { return false; } };

  // What a page that went down left behind. A page that is up holds a lock with its name.
  const hold = (): void => { void navigator.locks?.request(`${k.name}.${win}`, () => new Promise(() => { /* held as long as this page is here */ })); };
  const rescueAll = async (Delta: DeltaKind): Promise<void> => {
    const locks = navigator.locks; if (!locks) return;
    for (const key of Object.keys(localStorage)) {
      const m = DRAFT.exec(key); if (!m || m[2] === win) continue;
      await locks.request(`${k.name}.${m[2]}`, { ifAvailable: true }, async (l) => {
        if (!l) return; let d: Draft; try { d = read(key); } catch { localStorage.removeItem(key); return; }
        if (k.settle) { const full = await k.settle(m[1]!, d, { get, call }).catch((e: Error) => { if (e.message !== `no such ${k.one}`) throw e; return null; }); if (!full || await rescue(Delta, m[1]!, full, call, store(m[1]!, m[2]), k.clean, true)) localStorage.removeItem(key); return; }
        if (await get(`?id=${m[1]}&rev=${d.rev}`).then(() => true, (e) => (e as Error).message !== `no such ${k.one}`)) await rescue(Delta, m[1]!, d, call, store(m[1]!, m[2]), k.clean);
        else if (k.any?.(d.now)) { const r = await call({ op: 'new', title: 'Found again', delta: d.now }); if (r.ok) localStorage.removeItem(key); }   // it was gone from the desk
      });
    }
  };
  return { get, call, store, draftOf, lost, hold, rescueAll };
}
export const DOCS: Wire = wire({ name: 'docs', one: 'document', clean, any: (now) => !!text(now).trim() || picsOf(now).length > 0 });
export const { get, call, store, draftOf, lost, hold, rescueAll } = DOCS;
