// One note on the screen, in the Notepad, on the desk as a sticky and on the phone: the editor of Docs (docs-edit.ts) and its saving (docs-sync.ts), without a page around it.
// One can write at once: a new note has its name from here, and the desk makes it with its first save. A note that is left while the desk is away stays in this browser and is tried again until the desk has it.
import { clean, LOOK, picsOf, text } from './docs-core.ts';
import type { Op } from './docs-core.ts';
import { editor, putPictures } from './docs-edit.ts';
import type { At, Pictures } from './docs-edit.ts';
import { rescue, sync } from './docs-sync.ts';
import type { Answer, Draft, Shown, Sync } from './docs-sync.ts';
import { win, wire } from './docs-wire.ts';
import type { Wire } from './docs-wire.ts';
import { cleanNoteLook, moreOf, titleOf } from './note-core.ts';
import type { NoteLook, NoteRow } from './note-core.ts';

const BLANK: Op[] = [{ insert: '\n' }], GONE = 'no such note';
const desk = wire({ name: 'notes', one: 'note', clean, any: (now) => !!text(now).trim() || picsOf(now).length > 0 });

// Without a desk behind the page (a copy of the Bakery that only shows itself) the notes stay in this browser.
const HERE = 'bakery.notes.here.v1';
interface Kept { id: string; rev: number; changed: number; deleted?: number; look: NoteLook; delta: Op[] }
const here = (): Record<string, Kept> => { try { return JSON.parse(localStorage.getItem(HERE) ?? '{}'); } catch { return {}; } }, put = (all: Record<string, Kept>) => { localStorage.setItem(HERE, JSON.stringify(all)); };
const row = (d: Kept): NoteRow => { const t = text(d.delta); return { id: d.id, title: titleOf(d.delta, t), rev: d.rev, changed: d.changed, ...(d.deleted ? { deleted: d.deleted } : {}), color: d.look.color, pin: d.look.pin, more: moreOf(t) }; };
function getHere(q: string): any {
  const p = new URLSearchParams(q), id = p.get('id'), all = here(); if (id) { const d = all[id]; if (!d) throw new Error(GONE); return p.has('versions') ? [] : p.get('rev') === String(d.rev) ? null : d; }
  const words = (p.get('q') ?? '').toLowerCase(); return { v: 0, list: Object.values(all).filter((d) => !!d.deleted === p.has('bin') && text(d.delta).toLowerCase().includes(words)).sort((a, b) => Number(b.look.pin) - Number(a.look.pin) || b.changed - a.changed).map(row) };
}
function callHere(b: any): Answer {
  const all = here(), was = all[b.id], now = Date.now(); if (b.op === 'old') return { ok: true, data: {} }; if (!was && b.op !== 'save') return { ok: false, error: GONE }; if (was && b.op === 'save' && b.rev !== was.rev) return { ok: true, data: { stale: true, doc: was } };
  const d: Kept = { ...(was ?? { id: b.id, look: cleanNoteLook(null), delta: BLANK }), rev: (was?.rev ?? 0) + 1, changed: b.op === 'save' ? now : was!.changed, ...(b.look ? { look: cleanNoteLook(b.look) } : {}), ...(b.delta ? { delta: clean(b.delta) } : {}) };
  if (b.op === 'drop') d.deleted = now; else if (b.op === 'back') delete d.deleted; try { put({ ...all, [b.id]: d }); return { ok: true, data: b.op === 'save' ? { rev: d.rev, changed: d.changed } : d }; } catch { return { ok: false, error: 'This browser is full' }; }
}
let alone = false;
const get = async (q: string): Promise<any> => { if (!alone) try { return await desk.get(q); } catch (e) { if ((e as Error).name !== 'SyntaxError') throw e; if (await fetch('/live/notes').then((r) => r.status !== 404, () => true)) throw e; alone = true; } return getHere(q); };
// A note that lay in the bin for its 30 days while words of it waited here is made again of them.
const call = async (b: Record<string, unknown>): Promise<Answer> => { if (alone) return callHere(b); const r = await desk.call(b); return !r.ok && r.error === GONE && b.op === 'save' ? desk.call({ ...b, rev: 0 }) : r; };
export const NOTES: Wire = { ...desk, get, call };

const leaving = new Map<string, Promise<unknown>>(), MINE = /^bakery\.notes\.draft\.([0-9a-f-]{36})\.([0-9a-f-]{36})$/;
// What this page wrote and the desk does not have yet.
export function unsaved(): { id: string; now: Op[]; rev: number }[] {
  try { return Object.keys(localStorage).flatMap((k) => { const m = MINE.exec(k), d = m?.[2] === win ? NOTES.draftOf(m[1]!) : null; return d ? [{ id: m![1]!, now: d.now, rev: d.rev }] : []; }); } catch { return []; }
}

// What was left while the desk was away goes there now. open: the note one is in, which sees to itself. sent: one of them came to the desk.
export async function sendLeft(Delta: Parameters<typeof rescue>[0], open = '', sent: (id: string) => void = () => { /* nobody asked */ }): Promise<void> {
  for (const { id } of unsaved()) {
    const d = NOTES.draftOf(id); if (!d || leaving.has(id) || id === open) continue;
    const p = rescue(Delta, id, d, call, NOTES.store(id)).then((ok) => { if (ok) sent(id); }).finally(() => { leaving.delete(id); }); leaving.set(id, p); await p;
  }
  if (NOTES.lost()) await NOTES.rescueAll(Delta);
}

export interface View {
  said(s: '' | 'Saved' | 'Not saved', why: string): void; shown(): void;   // shown: something else around the words: its colour, its pin, the bin
  changed(): void; moved(a: At): void; asked(w: 'link' | 'find'): void; note(s: string): void; gone(): void; pictures?: Pictures;
}
export type Pad = ReturnType<typeof notePad>;
export function notePad(Quill: any, host: HTMLElement, v: View) {
  let id = '', look = cleanNoteLook(null), deleted = 0, line: Sync | null = null, typed = false, bad = false, busy = false, ended = false, turn = 0, placed = false;   // placed: the cursor stands where one put it
  const air = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('bakery.notes');   // the other pages of this browser look at once
  const ed = editor(Quill, host, { look: () => LOOK, pictures: v.pictures ?? putPictures, said: v.note, changed: (c) => { typed = true; line?.typed(c); if (!bad) v.said('', ''); v.changed(); }, moved: () => { v.moved(ed.at()); }, asked: (w) => { if (w === 'save') void line?.save(); else v.asked(w); } });
  ed.q.root.setAttribute('aria-label', 'Note'); NOTES.hold(); host.addEventListener('pointerdown', () => { placed = true; });
  const say = (s: '' | 'Saved' | 'Not saved', why = '') => { bad = s === 'Not saved'; v.said(s, why); };
  const begin = (d: { id: string; rev: number; look: unknown; deleted?: number; delta: Op[] }, left: Draft | null) => {
    id = d.id; look = cleanNoteLook(d.look); deleted = d.deleted ?? 0; typed = placed = false; const had = ed.q.hasFocus(); ed.show(left ? clean(left.now) : d.delta); ed.lock(!!deleted);
    const mine: Sync = line = sync({ Delta: ed.Delta, id, from: left ?? { win, n: Date.now(), rev: d.rev, base: d.delta, now: d.delta }, contents: () => ed.ops(), apply: (c) => { ed.apply(c); }, call, store: NOTES.store(id),
      said: (s, why) => { if (s === 'saved' && typed) air?.postMessage(d.id); if (line !== mine) return; if (s === 'saved') say(typed ? 'Saved' : ''); else if (s !== 'saving') { typed = true; say('Not saved', why); } },
      came: (n: Shown) => { if (line !== mine) return; look = cleanNoteLook(n.look); if (!!n.deleted !== !!deleted) { deleted = n.deleted ?? 0; ed.lock(!!deleted); } v.shown(); v.changed(); } });
    say(''); if (had) end(); v.shown(); v.changed(); if (left) { typed = true; void line.save(); }
  };
  const end = () => { ed.q.setSelection(ed.q.getLength(), 0, 'silent'); };
  // What stands here goes to the desk; when that fails its words wait in this browser (unsaved), and again() tries them.
  const leave = () => { const l = line, was = id; if (!l) return; line = null; l.put(); const p = l.save().finally(() => { if (leaving.get(was) === p) leaving.delete(was); v.changed(); }); leaving.set(was, p); l.stop(); };
  const again = () => sendLeft(ed.Delta, line ? id : '', (x) => { air?.postMessage(x); v.changed(); });
  const see = async () => {
    if (!line || busy || ended || document.hidden) return; const l = line; busy = true;
    try { if (l.rev) { const d = await get(`?id=${id}&rev=${l.rev}`) as Shown | null; if (d && line === l) l.take(d); } } catch (e) { if (line === l && (e as Error).message === GONE && !typed) v.gone(); } finally { busy = false; }
  };
  const every = setInterval(() => { void see(); }, 2000), tries = setInterval(() => { void again().catch(() => { /* the next time */ }); }, 4000); air?.addEventListener('message', () => { void see(); v.changed(); });
  const away = () => { if (document.hidden) { line?.put(); void line?.save(); } else void see(); }, off = () => { line?.put(); void line?.save(); };
  document.addEventListener('visibilitychange', away); addEventListener('pagehide', off);
  return {
    ed, see, again, leave, end, get id() { return id; }, get look() { return look; }, get deleted() { return deleted; }, get rev() { return line?.rev ?? 0; }, get open() { return !!line; }, get untouched() { return !typed && !line?.rev; },
    get title() { const o = ed.ops(); return titleOf(o, text(o)); }, get more() { return moreOf(text(ed.ops())); }, get empty() { const o = ed.ops(); return !text(o).trim() && !picsOf(o).length; },
    fresh(name: string = crypto.randomUUID()) { turn++; leave(); begin({ id: name, rev: 0, look: null, delta: BLANK }, null); },
    async show(x: string): Promise<void> {   // an error says why it cannot be shown; what stood there stays
      const here = () => !!line && x === id && (line.rev > 0 || typed); if (here()) return; const mine = ++turn; await Promise.race([leaving.get(x), new Promise((f) => setTimeout(f, 3000))]); const left = NOTES.draftOf(x); let d: Shown | null = null;
      try { d = await get(`?id=${x}`); } catch (e) { if (!left) throw e; } if (mine !== turn || ended || here()) return; leave(); begin(d ? { ...d, delta: clean(d.delta) } : { id: x, rev: left!.rev, look: null, delta: left!.base }, left);
    },
    save: (): Promise<boolean> => line?.save() ?? Promise.resolve(true),
    async set(b: Partial<NoteLook>): Promise<void> {
      if (!line) return; const l = line, was = look; look = { ...look, ...b }; v.shown(); if (!l.rev) { typed = true; await l.save({ look }); return; }
      const r = await call({ op: 'set', id, look }); if (line === l) { if (r.ok) l.take(r.data); else { look = was; v.shown(); v.note(r.error); } } air?.postMessage(id);
    },
    async become(ops: Op[]) { ed.become(clean(ops)); await line?.save({ keep: true }); },
    focus() { if (deleted) return; ed.q.focus(); if (!placed && !typed || !ed.q.getSelection()) end(); placed = true; },
    told: () => { air?.postMessage(''); },
    stop() { ended = true; leave(); clearInterval(every); clearInterval(tries); document.removeEventListener('visibilitychange', away); removeEventListener('pagehide', off); air?.close(); },
  };
}
