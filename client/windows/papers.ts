// What the Docs, the Sheets, the Data, the Whiteboard, the Slides, the 3D and the Design window share: the list with its search and its bin, files in and out, one paper that is open and saved by itself (docs-sync.ts), its older versions, what an agent wants to change in it, its project, and the way to the pane.
// The page says what is its own (Own): its editor, what stands around it, and its words. The ids of its elements are those of docs.html, sheets.html, data.html, boards.html, slides.html, solids.html and designs.html.
import { sync, taken } from '../docs-sync.ts';
import type { Change, DeltaKind, Draft, Shown, Sync } from '../docs-sync.ts';
import { win } from '../docs-wire.ts';
import type { Row, Wire } from '../docs-wire.ts';
import { openMenu } from '../menu.ts';
import type { Part, Row as Line } from '../menu.ts';
import type { Place } from '../paper-place.ts';
import { hhmm } from '../units.ts';
import { connect, el, on, send } from './window.ts';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const NS = 'http://www.w3.org/2000/svg';
export const icon = (d: string) => { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
export const day = (t: number): string => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), today = (t: number) => new Date(t).toDateString() === new Date().toDateString(), short = (t: number) => (today(t) ? hhmm(t) : day(t));
export const btn = (label: string, press: () => void, cls = 'k-btn') => el('button', { type: 'button', class: cls, onclick: press }, label);
export const PATHS = {
  fold: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M9 3v18', more: 'M5 12h.01M12 12h.01M19 12h.01',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13', bold: 'M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8', italic: 'M19 4h-9M14 20H5M15 4 9 20', underline: 'M6 4v6a6 6 0 0 0 12 0V4M4 20h16',
  left: 'M4 6h16M4 12h10M4 18h14', center: 'M4 6h16M7 12h10M5 18h14', right: 'M4 6h16M10 12h10M6 18h14',
};
export const COLORS = ['#1b1b1b', '#5f6368', '#9aa0a6', '#c5221f', '#e37400', '#b06000', '#188038', '#007b83', '#1967d2', '#3f51b5', '#8430ce', '#c2185b'], LIGHT = ['#fff475', '#fde293', '#fad2cf', '#fbcfe8', '#d7aefb', '#c5cae9', '#aecbfa', '#a7f0f0', '#ccff90', '#ceead6', '#e6e6e6', '#ffffff'];
export const small = (d: string) => { const s = icon(d); s.setAttribute('width', '16'); s.setAttribute('height', '16'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); return s; };
export const swatches = (from: HTMLElement, label: string, colors: string[], run: (c: string) => void, now?: string, own?: Record<string, [label: string, css: string]>, none = true): void => {   // now: the one in use, if it is known; none: that there may be no colour; own: what a colour that goes by a name is called and looks like
  const set = (c: string) => { m?.close(); run(c); }, m = openMenu(from, label, [{ body: el('div', { class: 'swatches' }, colors.map((c) => { const b = el('button', { type: 'button', 'aria-label': own?.[c]?.[0] ?? c, ...(now === undefined ? {} : { 'aria-pressed': String(c === now) }), onclick: () => { set(c); } }); b.style.background = own?.[c]?.[1] ?? c; return b; })) }, ...(none ? [{ id: 'none', label: 'None', ...(now === undefined ? {} : { on: now === '' }), run: () => { set(''); } }] : [])]);
};

// Asks again for a while: what it asks for is still on its way.
export const until = async <T>(get: () => T | null): Promise<T | null> => { for (let n = 0; n < 60; n++) { const r = get(); if (r) return r; await new Promise((f) => setTimeout(f, 100)); } return null; };

export interface Ed { Delta: DeltaKind; ops(): any[]; show(d: any[]): void; apply(c: Change): void; become(d: any[]): void; lock(on: boolean): void; focus(): void }   // the editor, as the shell needs it. become: as if the owner did it
export interface Ask { id: string; by: string; note: string; base: any[]; delta: any[] }
export interface Old { at: number; delta: any[]; look: any; ask?: Ask }   // an older version on the screen, or an agent's change
export interface Spot { x: number; y: number; w: number; h: number }   // on the screen
export interface Own {
  name: 'docs' | 'sheets' | 'data' | 'boards' | 'slides' | 'solids' | 'designs'; msg: 'doc' | 'sheet' | 'data' | 'board' | 'slide' | 'model' | 'design'; one: string; many: string; wire: Wire; clean(x: unknown): any[]; same?(a: any[], b: any[]): boolean; mend?: boolean; draft?(id: string): Promise<Draft | null>;
  load(): Promise<Ed>; opened(): void;              // opened: another paper is on the screen
  around(old: Old | null): void;                    // what is its own around the paper, each time something of it changed. No paper: cur is null
  took(): void;                                     // others changed it
  see(old: Old): void;                              // shows an older version or a change that waits
  marks?(ask: Ask, now: any[]): any[];      // what stands there now with a change in it, to look at
  go(at: Place): Spot | null | Promise<Spot | null>; picked(): Place | null;   // go: brings a place into sight and says where it is on the screen. It takes no keyboard and leaves what the owner picked. picked: what the owner has chosen
  size(n: number): string; file: RegExp; as: [string, string][]; menu(b: HTMLElement): Part[]; again?(o: Old): Promise<unknown>;    // as: what it can be saved as
  pick?(): void; drop?(files: File[]): void;   // files come in another way than as bytes that become a paper each
  paint?(as: string): Promise<Blob> | null;    // a file the page makes itself
  sure?(as: string): Promise<boolean>;         // asks the owner before a file is made
  named?(title: string, as: string): string; saves?(): string;   // named: what the file is called, with its ending; saves: what is saved, when that is not all
  query?(as: string): string; give?(): { label: string } & Record<string, unknown>;   // query: goes with the call for a file; give: what a chat gets of it, when that is not all
}
// What takes the keyboard a moment after a press asks first: a field the owner went to meanwhile keeps it.
let moves = 0; document.addEventListener('pointerdown', () => { moves++; }, true); document.addEventListener('keydown', (e) => { if (e.key === 'Tab') moves++; }, true);
export const still = (): (() => boolean) => { const was = moves; return () => moves === was; };
export function papers(o: Own) {
const { get, call, draftOf, hold, rescueAll, store } = o.wire, { clean } = o;
const kept = (k: string): string => { try { return localStorage.getItem(`bakery.${o.name}.${k}`) ?? ''; } catch { return ''; } }, keep = (k: string, v: string) => { try { localStorage.setItem(`bakery.${o.name}.${k}`, v); } catch { /* works without storage */ } };

let list: Row[] = [], v = 0, bin = false, cur: Shown | null = null, ed: Ed | null = null, line: Sync | null = null, old: Old | null = null, turn = 0;
let projects: string[] = [], chats: { id: string; title: string; project: string }[] = [];
let toldAt: ReturnType<typeof setTimeout> | undefined;
const tell = (s: string, bad = false) => { clearTimeout(toldAt); noted = null; $('saved').textContent = s; $('saved').className = bad ? 'bad' : ''; };
let noted: string | null = null;   // a note stands its time: that something was saved meanwhile is said after it
const note = (s: string) => { tell(s, true); noted = ''; toldAt = setTimeout(() => tell(noted ?? ''), 5000); };
const need = async (b: Record<string, unknown>): Promise<any> => { const r = await call(b); if (r.ok) return r.data; note(r.error); return null; };

// In a pane of a space (doc-pane.ts) the address says so, with the document it opens on and the project whose documents come first.
const ASK = new URLSearchParams(location.search), PANE = ASK.has('pane'), MINE = ASK.get('project') ?? '';
$('move').textContent = PANE ? 'To a window' : 'Into the space';
$('move').addEventListener('click', () => void (async () => { if (cur && (await line?.save()) !== false) send({ t: `${o.msg}.move`, id: cur.id }); })());
let toldPane = '';
const tellPane = () => { const s = JSON.stringify([cur?.id, cur?.title]); if (PANE && s !== toldPane) { toldPane = s; send({ t: `${o.msg}.at`, id: cur?.id ?? '', title: cur?.title ?? '' }); } };

// ---- the list
const fold = (on_: boolean) => { document.body.classList.toggle('folded', on_); $('fold').setAttribute('aria-expanded', String(!on_)); };
function drawList(): void {
  $('bin').setAttribute('aria-pressed', String(bin));
  $('list').replaceChildren(...list.map((d) => {
    const more = el('button', { type: 'button', class: 'cb-i sm', 'aria-label': `${d.title}: more`, 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => { menuOf(d, more); } }, '\u22ef');
    const row = el('div', { class: `doc${d.id === cur?.id ? ' cur' : ''}${d.asks ? ' asks' : ''}`, role: 'listitem', oncontextmenu: (e: Event) => { e.preventDefault(); const m = e as MouseEvent; menuOf(d, more, { x: m.clientX, y: m.clientY }); } },
      el('button', { type: 'button', class: 'open', onclick: () => { void open(d.id); if (document.body.classList.contains('thin')) fold(true); } }, el('span', { class: 'nm' }, d.title), el('span', { class: 'nt' }, [d.asks ? 'Change waits' : short(d.deleted ?? d.changed), d.asks ? '' : d.by, d.project].filter(Boolean).join(' \u00b7 '))), more);
    return row;
  }), ...(list.length ? [] : [el('p', { class: 'none' }, bin ? 'Empty' : $<HTMLInputElement>('q').value ? 'Nothing found' : `No ${o.many}`)]));
}
async function readList(force = false): Promise<void> {   // force: what is shown is another list now. v goes at once, so a regular look that overtakes this one asks for the whole list too, and not only for what is new
  const q = new URLSearchParams(); if (force) v = 0; if (v) q.set('v', String(v)); const s = $<HTMLInputElement>('q').value.trim(); if (s) q.set('q', s); if (bin) q.set('bin', '');
  const mine = ++turn, r = await get(`?${q}`); if (!r || mine !== turn) return; v = r.v; list = MINE ? [...r.list.filter((d: Row) => d.project === MINE), ...r.list.filter((d: Row) => d.project !== MINE)] : r.list; drawList();
}
function menuOf(d: Row, from: HTMLElement, at?: { x: number; y: number }): void {
  openMenu(from, d.title, d.deleted ? [{ id: 'back', label: 'Put back', run: () => void bring(d.id) }] : [
    { id: 'rename', label: 'Rename', run: () => { const here = still(); void open(d.id).then(() => { if (here()) { $('title').focus(); $<HTMLInputElement>('title').select(); } }); } },
    { id: 'copy', label: 'Duplicate', run: () => void (async () => { if (d.id === cur?.id) await line?.save(); const n = await need({ op: 'copy', id: d.id }); if (n) { await readList(true); await open(n.id); } })() }, '-',
    { id: 'drop', label: 'Delete', run: () => void drop(d.id) },
  ], undefined, at);
}
async function drop(id: string): Promise<void> {
  if (id === cur?.id) await line?.save(); const at = list.findIndex((x) => x.id === id); if (!await need({ op: 'drop', id })) return; await readList(true);
  if (id === cur?.id) { const next = list[Math.min(at, list.length - 1)]; if (next) await open(next.id); else shut(); }
}
async function bring(id: string): Promise<void> { if (!await need({ op: 'back', id })) return; bin = false; await readList(true); await open(id); }

// ---- files in and out
async function openFiles(files: File[]): Promise<void> {
  let last = ''; const lost: string[] = [];
  for (const f of files) {
    tell('Opening'); const r = await fetch(`/live/${o.name}?file=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f }).then((x) => x.json(), () => null) as { ok?: boolean; error?: string; data?: { id: string; left: string[] } } | null;
    if (r?.ok) { last = r.data!.id; lost.push(...r.data!.left); } else { note(r?.error ?? 'The desk does not answer'); if (!last) return; }
  }
  bin = false; $<HTMLInputElement>('q').value = ''; await readList(true); if (last) await open(last); if (lost.length) leftOut(lost);
}
// What passes: a notice, gone by itself after a while, or a question, there until it is answered or no longer matters (answered with no). It stands before what else the line has to say.
let pass: { row: HTMLElement[]; end(yes: boolean): void } | null = null;
const passed = (yes = false) => { const p = pass; if (!p) return; pass = null; p.end(yes); show(); };
const say = (text: string) => { passed(); const at = setTimeout(() => passed(), 6000); pass = { row: [el('span', { class: 'x' }, text), btn('Close', () => passed(), 'k-btn ghost')], end: () => { clearTimeout(at); } }; show(); };
const question = (text: string, yes: string) => { passed(); return new Promise<boolean>((end) => { pass = { row: [el('span', { class: 'x' }, text), btn(yes, () => passed(true)), btn('Close', () => passed(), 'k-btn ghost')], end }; show(); }); };
let ask: HTMLElement[] | null = null;   // a word of the page's own in the line above the paper, until it is answered
async function saveAs(as: string): Promise<void> {
  if (!cur) return; const { id, title } = cur; await line?.save(); try { if (o.sure && !await o.sure(as)) return; } catch (e) { note((e as Error).message); return; } if (cur?.id !== id) return; tell('Making the file'); const own = o.paint?.(as); if (own) { try { put(await own, title, as); } catch (e) { note((e as Error).message); } return; } const r = await fetch(`/live/${o.name}?id=${id}&as=${as}${o.query?.(as) ?? ''}`).catch(() => null);
  if (!r?.ok || /json/.test(r.headers.get('Content-Type') ?? '')) { note((await r?.json().catch(() => null))?.error ?? 'The desk does not answer'); return; }
  const file = await r.blob(), left = JSON.parse(decodeURIComponent(r.headers.get('X-Left') ?? '%5B%5D')) as string[]; tell(''); if (!left.length) { put(file, title, as); return; }
  ask = [el('span', { class: 'x' }, `Not in this file: ${left.join(', ')}`), btn('Save', () => { ask = null; show(); put(file, title, as); }), btn('Close', () => { ask = null; show(); }, 'k-btn ghost')]; show();   // said before it is lost
}
function put(file: Blob, title: string, as: string): void {
  const url = URL.createObjectURL(file), a = el('a', { href: url, download: (o.named?.(title, as) ?? `${title}.${as}`).replace(/[\\/:]/g, '-') }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); tell('');
}

// ---- one document
function shut(): void { line?.stop(); line = null; cur = null; old = null; passed(); if (!PANE) keep('last', ''); show(); drawList(); tellPane(); }
// What of a file stayed out, until it is read.
const leftOut = (l: string[]) => { ask = [el('span', { class: 'x' }, `Left out: ${[...new Set(l)].join(', ')}`), btn('Close', () => { ask = null; show(); }, 'k-btn ghost')]; show(); };
let opens = 0, early = '';   // early: asked for while the editor still loads
async function open(id: string): Promise<void> {
  if (id === cur?.id && line) { if (old) leaveOld(); return; }
  if (!ed) { early = id; return; } const mine = ++opens; let d: Shown, left: Draft | null; try { left = o.draft ? await o.draft(id) : draftOf(id); d = await get(`?id=${encodeURIComponent(id)}`); if (left && o.draft && left.rev !== d.rev) left = await o.draft(id); } catch (e) { note((e as Error).message); if (cur?.id === id) shut(); return; }
  if (mine !== opens) return; void line?.save(); line?.stop(); cur = d; old = null; ask = null; passed(); if (!PANE) keep('last', id); $('old').hidden = true;
  const delta = clean(d.delta); ed.show(left ? clean(left.now) : delta);   // left: the desk did not answer when it was last left
  line = sync({ Delta: ed.Delta, clean, ...(o.same ? { same: o.same } : {}), mend: !!o.mend, id, from: left ?? { win, n: Date.now(), rev: d.rev, base: delta, now: delta }, contents: () => ed!.ops(), apply: (c) => ed!.apply(c), call, store: store(id),
    said: (s, why) => { if (cur?.id !== id) return; const word = s === 'saved' ? `Saved ${hhmm()}` : s === 'saving' ? 'Saving' : ''; if (word && noted !== null) noted = word; else tell(word || (s === 'away' ? 'Not saved yet' : why), !word); },
    came: (n) => { if (cur?.id === id) { cur = n; if (old?.ask && !n.asks?.some((x) => x.id === old!.ask!.id)) leaveOld(); else show(); } } });   // the change that is looked at was answered on its card, or went on
  tell(''); show(); drawList(); o.opened(); if (left) void line.save();
  try { const was = JSON.parse(kept('left') || 'null'); if (was?.id === id) { localStorage.removeItem(`bakery.${o.name}.left`); leftOut(was.left); } } catch { /* nothing to say */ }   // it came from a card of a chat (doc-pane.ts)
}
// What stands around the words: title, look, and what there is to say about this document.
function show(): void {
  const t = $<HTMLInputElement>('title'), has = !!cur; if (document.activeElement !== t) t.value = cur?.title ?? '';
  for (const id of ['title', 'tools', 'paper', 'foot', 'more', 'saved']) $(id).hidden = !has; $('none').hidden = has || !ed; $('move').hidden = !has || parent === window || (PANE && ASK.get('pane') !== 'out'); if (has) tellPane();
  if (!cur) { $('say').hidden = true; $('old').hidden = true; o.around(null); return; }
  const line = $('say'), wait = cur.asks?.[0], row = pass?.row ?? ask ?? (old?.ask ? [el('span', { class: 'x' }, [old.ask.by, old.ask.note].filter(Boolean).join(': ')), btn('Accept', () => void accept()), btn('Refuse', () => void refuse()), btn('Close', leaveOld, 'k-btn ghost')] : old ? [el('span', { class: 'x' }, `${short(old.at)}${today(old.at) ? '' : ` ${hhmm(old.at)}`}`), btn('Bring back', () => void bringBack()), btn('Close', leaveOld, 'k-btn ghost')] : cur.deleted ? [el('span', { class: 'x' }, 'In the bin'), btn('Put back', () => void bring(cur!.id))] : wait ? [el('span', { class: 'x' }, `Change by ${wait.by} \u00b7 ${hhmm(wait.at)}`), btn('Look', () => void seeAsk(wait.id))] : []);
  line.hidden = !row.length; line.replaceChildren(...row);
  $('tools').hidden = !!old || !!cur.deleted; t.readOnly = !!old || !!cur.deleted; ed?.lock(!!old || !!cur.deleted); o.around(old);
}
async function set(b: Partial<Pick<Shown, 'title' | 'project' | 'look'>>): Promise<void> { if (!cur) return; const id = cur.id, d = await need({ op: 'set', id, ...b }); if (d && cur?.id === id) { cur = { ...cur, title: d.title, project: d.project, look: d.look }; show(); void readList(true); } }

// ---- a change of an agent, which waits for the owner
async function seeAsk(id: string): Promise<void> {
  if (!cur || !ed) return; const doc = cur.id; await line?.save(); const x = await get(`?id=${doc}&ask=${id}`).catch(() => null); if (!x || cur?.id !== doc) { note('Not read'); return; }
  const ask = { id, by: x.by, note: x.note, base: clean(x.base), delta: clean(x.delta) }, now = ed.ops(); old = { at: x.at, look: cur.look, delta: o.marks?.(ask, now) ?? taken(ed.Delta, ask, now).all, ask };
  $('old').hidden = true; o.see(old); show();
}
async function accept(): Promise<void> {
  const ask = old?.ask; if (!ask || !ed || !line || !cur) return; const to = taken(ed.Delta, ask, ed.ops()).all; leaveOld(); ed.become(clean(to));
  cur = { ...cur, asks: cur.asks?.filter((x) => x.id !== ask.id) }; show(); await line.save({ settle: ask.id, keep: true }); void readList(true);
}
async function refuse(): Promise<void> { const ask = old?.ask; if (!ask || !cur || !line) return; const id = cur.id; leaveOld(); await line.save(); const d = await need({ op: 'refuse', id, ask: ask.id }) as Shown | null; if (d && cur?.id === id) line.take(d); void readList(true); }

// ---- a place that a chat opened it at, or the change that a press on its card asks for
let going: { id: string; at: Place } | null = null;   // it waits until the page is seen
function arrive(): void {
  const g = going; if (!g || g.id !== cur?.id || !ed || document.hidden || !innerWidth) return; going = null;
  if ('ask' in g.at) { void seeAsk(g.at.ask); return; }
  setTimeout(() => void (async () => { if (g.id !== cur?.id || old || cur.deleted) return; const s = await o.go(g.at); if (s && g.id === cur?.id && !old) point(s); })(), 150);   // the editor has laid itself out by then. An older version or a change that the owner looks at stays
}
function point(s: Spot): void {
  document.querySelector('.point')?.remove(); const m = el('div', { class: 'point', 'aria-hidden': 'true' }), off = () => { m.remove(); removeEventListener('wheel', off, true); removeEventListener('pointerdown', off, true); };
  Object.assign(m.style, { left: `${s.x - 4}px`, top: `${s.y - 4}px`, width: `${s.w + 8}px`, height: `${s.h + 8}px` }); document.body.append(m); addEventListener('wheel', off, true); addEventListener('pointerdown', off, true); setTimeout(off, 2500);
}
// What is on the screen, for the chats of its project: told when it changed, and again every few seconds.
let toldSeen = '', toldSeenAt = 0;
function tellSeen(): void {
  const here = !document.hidden && innerWidth > 0 && !!cur && !cur.deleted, s = JSON.stringify({ id: here ? cur!.id : '', picked: here && !old && ed ? o.picked() : null, hot: document.hasFocus() }); if (s === toldSeen && (!here || Date.now() - toldSeenAt < 4000)) return;
  toldSeen = s; toldSeenAt = Date.now(); void call({ op: 'seen', win, ...JSON.parse(s) as object });
}
document.addEventListener('visibilitychange', tellSeen);

// ---- versions
async function versions(): Promise<void> {
  if (!cur) return; await line?.save(); const l = await get(`?id=${cur.id}&versions`).catch(() => null) as { at: number; by: string; words: number }[] | null; if (!l) { note('Not read'); return; }
  const out: HTMLElement[] = [el('div', { class: 'top' }, btn('Keep this one', () => void (async () => { await line?.save(); if (await need({ op: 'keep', id: cur!.id })) await versions(); })()))]; let last = '';
  for (const x of l) {
    const d = today(x.at) ? 'Today' : day(x.at); if (d !== last) { out.push(el('h2', null, d)); last = d; }
    out.push(el('button', { type: 'button', class: 'open', 'aria-pressed': old?.at === x.at, 'data-at': x.at, onclick: () => void look(x.at) }, hhmm(x.at), el('span', { class: 'nt' }, [o.size(x.words), x.by].filter(Boolean).join(' \u00b7 '))));
  }
  if (!l.length) out.push(el('p', { class: 'none' }, 'None yet')); $('old').replaceChildren(...out); $('old').hidden = false; o.around(old);
}
async function look(at: number): Promise<void> {
  if (!cur || !ed) return; const x = await get(`?id=${cur.id}&version=${at}`).catch(() => null); if (!x) { note('Not read'); return; }
  old = { at, delta: clean(x.delta), look: x.look }; o.see(old); for (const b of $('old').querySelectorAll('[data-at]')) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.at === String(at))); show();
}
function leaveOld(): void { old = null; for (const b of $('old').querySelectorAll('[data-at]')) b.setAttribute('aria-pressed', 'false'); show(); }
async function bringBack(): Promise<void> { if (!old || !ed || !line || !cur) return; const was = old; leaveOld(); ed.become(was.delta); await o.again?.(was); await line.save({ keep: true }); await versions(); }

// Chats of this project may read it and change it.
function projectMenu(from: HTMLElement): void { const now = cur!.project, all = [...new Set([...(now ? [now] : []), ...projects])]; openMenu(from, 'Project', ['', ...all].map((p, i) => ({ id: `p-${i}`, label: p || 'None', on: p === now, run: () => void set({ project: p }) })), 'Search'); }
async function giveMenu(from: HTMLElement): Promise<void> { const id = cur!.id; openMenu(from, 'Give to a chat', chats.length ? chats.map((c) => ({ id: c.id, label: c.title, note: c.project, run: () => void (async () => { await line?.save(); const { label: _, ...more } = o.give?.() ?? { label: '' }; send({ t: `${o.msg}.give`, id, agent: c.id, ...more }); })() })) : [{ head: 'No chats' }], 'Search'); }
$('more').addEventListener('click', () => {
  if (!cur) return; const b = $('more');
  openMenu(b, o.one, cur.deleted ? [{ id: 'back', label: 'Put back', run: () => void bring(cur!.id) }] : [{ id: 'versions', label: 'Versions', run: () => { if ($('old').hidden) void versions(); else { $('old').hidden = true; if (old) leaveOld(); o.around(old); } } }, ...o.menu(b), { id: 'project', label: 'Project', more: true, run: () => { setTimeout(() => { projectMenu(b); }); } }, { id: 'give', label: o.give?.().label ?? 'Give to a chat', more: true, run: () => { setTimeout(() => void giveMenu(b)); } },
    ...(o.as.length ? [{ head: o.saves?.() ?? 'Save as' }] : []), ...o.as.map(([k, label]) => ({ id: k, label, run: () => void saveAs(k) })), '-',
    { id: 'copy', label: 'Duplicate', run: () => void (async () => { await line?.save(); const n = await need({ op: 'copy', id: cur!.id }); if (n) { await readList(true); await open(n.id); } })() }, { id: 'drop', label: 'Delete', run: () => void drop(cur!.id) }]);
});

// ---- the page's own controls
document.querySelector('#new')?.addEventListener('click', () => void (async () => { const here = still(), d = await need({ op: 'new', ...(MINE ? { project: MINE } : {}) }); if (!d) return; bin = false; $<HTMLInputElement>('q').value = ''; await readList(true); await open(d.id); if (document.body.classList.contains('thin')) fold(true); if (here()) { $('title').focus(); $<HTMLInputElement>('title').select(); } })());
$('fold').append(icon(PATHS.fold)); $('more').append(icon(PATHS.more));
$('bin').addEventListener('click', () => { bin = !bin; void readList(true).catch(() => note('Not read')); });
$('fold').addEventListener('click', () => { const on_ = !document.body.classList.contains('folded'); fold(on_); if (!PANE && !document.body.classList.contains('thin')) keep('folded', on_ ? '1' : ''); o.around(old); });
let asking: ReturnType<typeof setTimeout> | undefined; $('q').addEventListener('input', () => { clearTimeout(asking); asking = setTimeout(() => void readList(true).catch(() => note('Not read')), 200); });
$('title').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ed?.focus(); } else if (e.key === 'Escape') { $<HTMLInputElement>('title').value = cur?.title ?? ''; ed?.focus(); } });
$('title').addEventListener('blur', () => { const t = $<HTMLInputElement>('title').value.trim(); if (cur && t !== cur.title) { if (t) void set({ title: t }); else show(); } });
$('open').addEventListener('click', () => { if (o.pick) o.pick(); else $('in').click(); }); $('in').addEventListener('change', () => { const f = $<HTMLInputElement>('in'), l = [...(f.files ?? [])]; f.value = ''; if (l.length) void openFiles(l); });
document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
document.addEventListener('drop', (e) => { const l = [...(e.dataTransfer?.files ?? [])], docs = l.filter((f) => o.file.test(f.name)); if (docs.length) { e.preventDefault(); e.stopPropagation(); if (o.drop) o.drop(docs); else void openFiles(docs); } else if (l.length && !(e.target as Element).closest?.('#ed')) e.preventDefault(); }, true);
let thin = false;
const wide = () => { const now = innerWidth < 720; if (now !== thin) { thin = now; document.body.classList.toggle('thin', now); fold(now || PANE || !!kept('folded')); } o.around(old); };
addEventListener('resize', wide);

document.addEventListener('keydown', (e) => { if (!e.defaultPrevented && e.metaKey && e.key === 's') { e.preventDefault(); void line?.save(); } });

// ---- with the desk
let at_ = 0;
async function look2(): Promise<void> {   // what others did: another window, an agent
  try { await readList(); if (cur && line) { const d = await get(`?id=${cur.id}&rev=${line.rev}`) as Shown | null; if (d && d.id === cur?.id) { line.take(d); o.took(); } } } catch { /* the next look */ }
}
const looking = async () => { arrive(); tellSeen(); if (!document.hidden && innerWidth && Date.now() - at_ > (document.hasFocus() ? 1500 : 4000)) { await look2(); at_ = Date.now(); } setTimeout(() => void looking(), 1000); };
addEventListener('pagehide', () => { line?.put(); void line?.save(); void call({ op: 'seen', win, id: '' }); });
on('reread', () => void look2()); on('open', (m) => { if (typeof m.id === 'string') { going = m.at ? { id: m.id, at: m.at as Place } : null; void open(m.id).then(arrive); } }); on('go', (m) => { if (typeof m.id === 'string' && m.at) { going = { id: m.id, at: m.at as Place }; arrive(); } }); on('focus', () => { if (cur) ed?.focus(); });
async function begin(): Promise<void> {
  wide(); if (PANE) fold(true); await readList(true);
  ed = await o.load();
  hold(); await rescueAll(ed.Delta).catch(() => { /* they stay, for the next time */ });
  const last = PANE ? '' : kept('last'), first = early || ASK.get(o.msg) || (list.find((d) => d.id === last) ?? (PANE ? list.find((d) => d.project === MINE) : list[0]))?.id; if (first) await open(first); if (!cur) { show(); if (PANE) fold(false); } void looking();
}
connect((s) => { projects = s.projects.map((p) => (p.title ?? p.id).replace(/@[^@]*$/, '')); chats = s.threads.filter((t) => !t.lead).map((t) => ({ id: t.id, title: t.title, project: t.project })); });
on(`${o.msg}.said`, (m) => { note(String(m.error)); });
return {
  tell, note, kept, keep, set, show, need, project: MINE,
  async made(id: string): Promise<void> { bin = false; $<HTMLInputElement>('q').value = ''; await readList(true); await open(id); if (document.body.classList.contains('thin')) fold(true); },   // a paper that came another way: it opens
  act: () => { void line?.save(); }, start(): void { show(); void begin().catch((e) => { tell((e as Error).message, true); }); },
  stands(parts: HTMLElement[] | null): void { ask = parts; show(); },   // a word of the page's own that stays
  say, question, passed,
  get cur() { return cur; }, get line() { return line; }, get old() { return old; },
};
}
