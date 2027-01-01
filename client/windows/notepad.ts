// The Notepad: the notes at the side, one of them open. Or, with ?note=<id>, that one note alone, as a sticky on the desk (desktop.ts keeps where it stands).
// What a note is and how it is saved: note-pad.ts, note-core.ts and, on the desk, desk/notes.ts.
import { text } from '../docs-core.ts';
import type { Op } from '../docs-core.ts';
import { editor, loadQuill, putPictures } from '../docs-edit.ts';
import type { At } from '../docs-edit.ts';
import { LOOK } from '../docs-core.ts';
import { openMenu } from '../menu.ts';
import type { Part, Row as Line } from '../menu.ts';
import { TINTS, titleOf, moreOf } from '../note-core.ts';
import type { NoteRow, Tint } from '../note-core.ts';
import { notePad, NOTES, unsaved } from '../note-pad.ts';
import type { Pad } from '../note-pad.ts';
import { hhmm } from '../units.ts';
import { $, btn, icon, PATHS as SHARED, short, swatches, day, today } from './papers.ts';
import { connect, el, on, send } from './window.ts';

const { get, call } = NOTES, ASK = new URLSearchParams(location.search), ONE = ASK.get('note') ?? '', OLD = 'bakery.notepad.v1', TOOK = 'bakery.notes.took', LAST = 'bakery.notes.last', shell = parent !== window;
const kept = (k: string): string => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* works without storage */ } };
document.body.classList.toggle('sticky', !!ONE);

let pad: Pad | null = null, rows: NoteRow[] = [], v = 0, turn = 0, bin = false, want = '', keys = false, old: { at: number } | null = null;   // want: asked for before the editor was there; keys: the cursor goes into the words
const PATHS: Record<string, string> = {
  h: 'M6 4v16M18 4v16M6 12h12', bullet: 'M3 6h.01M3 12h.01M3 18h.01M8 6h13M8 12h13M8 18h13', check: 'm3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8', link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  out: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', back: 'm15 18-6-6 6-6', pin: 'M12 17v5M9 3h6l-1 7 4 4H6l4-4z', ...SHARED,
};

// ---- the tools over the words
const tool = (k: string, label: string, press: (b: HTMLElement) => void, more: object = {}) => { const b = el('button', { type: 'button', class: `cb-i${ONE ? ' sm' : ''}`, 'data-t': k, 'aria-label': label, onmousedown: (e: Event) => { e.preventDefault(); }, onclick: () => { press(b); }, ...more }, icon(PATHS[k]!)); return b; };
const saved = el('span', { id: 'saved', role: 'status' }), more = tool('more', 'More', (b) => { menuOfNote(b); }, { 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
const marks: [HTMLElement, (a: At) => boolean][] = [
  [tool('h', 'Heading', () => { const a = pad?.ed.at(); pad?.ed.run('block', a && /^h/.test(a.block) ? 'p' : 'h2'); }), (a) => /^h/.test(a.block)], [tool('bold', 'Bold', () => pad?.ed.run('bold')), (a) => !!a.marks.bold],
  [tool('bullet', 'Bullets', () => pad?.ed.run('list', 'bullet')), (a) => a.list === 'bullet'], [tool('check', 'Check boxes', () => pad?.ed.run('list', 'unchecked')), (a) => a.list === 'unchecked'], [tool('link', 'Link', (b) => { askLink(b); }), (a) => !!a.link],
];
const back = el('button', { type: 'button', id: 'back', class: 'cb-i', 'aria-label': 'All notes', onclick: () => { reading(false); focusRow(); } }, icon(PATHS.back!)), out = tool('out', 'Put on the desk', () => void pullOut());
$('tools').append(...(ONE ? [] : [back]), ...marks.map(([b]) => b), el('span', { class: 'room' }), saved, ...(ONE || !shell ? [] : [out]), more);
const reading = (yes: boolean) => { document.body.classList.toggle('reading', yes); };
let toldAt: ReturnType<typeof setTimeout> | undefined, state: [string, string] = ['', ''];
const paintSaved = () => { saved.textContent = state[0]; saved.className = state[0] === 'Not saved' ? 'bad' : ''; saved.title = state[1]; };
const note = (s: string) => { clearTimeout(toldAt); saved.textContent = s; saved.className = 'bad'; toldAt = setTimeout(paintSaved, 5000); };
const need = async (b: Record<string, unknown>): Promise<any> => { const r = await call(b); if (r.ok) return r.data ?? {}; note(r.error); return null; };

function askLink(from: HTMLElement): void {
  const r = pad?.ed.q.getSelection(true); if (!r || !pad) return; const now = pad.ed.at().link, at = { index: r.index, length: r.length }, to = (s: string) => { if (!pad!.ed.setLink(s.trim(), at)) note('Not a web address'); };
  const field = el('input', { class: 'k-find', type: 'text', 'aria-label': 'Address', placeholder: 'https://', value: now, spellcheck: 'false', autocomplete: 'off' });
  const m = openMenu(from, 'Link', [{ body: el('form', { class: 'ask', onsubmit: (e: Event) => { e.preventDefault(); m?.close(); if (field.value.trim()) to(field.value); } }, field, el('button', { type: 'submit', class: 'k-btn' }, 'Link')) }, ...(now ? [{ id: 'off', label: 'Remove', run: () => { to(''); } }] : [])]); field.focus({ preventScroll: true }); field.select();
}
async function pullOut(): Promise<void> {
  if (!pad || pad.deleted) return; const id = pad.id, fresh = pad.empty && !pad.rev; if (!fresh && !await pad.save()) return;   // the sticky is a page of its own: it reads the note from the desk
  if (id === pad.id) send({ t: 'note.out', id, title: pad.title, color: pad.look.color, ...(fresh ? { fresh } : {}) }); if (fresh) pad.fresh();
}
const colors = Object.fromEntries((Object.keys(TINTS) as Tint[]).map((k) => [k, [k[0]!.toUpperCase() + k.slice(1), TINTS[k]] as [string, string]]));
const next = (id: string, label: string, open: () => void): Line => ({ id, label, more: true, run: () => { setTimeout(open); } });
function menuOfNote(b: HTMLElement): void {
  if (!pad) return; const p = pad; if (p.deleted) { openMenu(b, 'Note', [{ id: 'back', label: 'Put back', run: () => void bring(p.id) }]); return; }
  openMenu(b, 'Note', [...(ONE ? [{ id: 'show', label: 'Open in Notepad', run: () => void p.save().then(() => { send({ t: 'note.show', id: p.id }); }) }] : []), { id: 'pin', label: p.look.pin ? 'Unpin' : 'Pin', run: () => void p.set({ pin: !p.look.pin }).then(() => readList(true)) },
    next('color', 'Colour', () => { swatches(b, 'Colour', Object.keys(TINTS), (c) => void p.set({ color: c as Tint }).then(() => readList(true)), p.look.color, colors, false); }), next('versions', 'Versions', () => void versions(b)), '-',
    ...(p.rev ? [{ id: 'copy', label: 'Duplicate', run: () => void copy(p.id) }] : []), { id: 'drop', label: 'Delete', run: () => void drop(p.id, p.title) }]);
}

// ---- older versions
let viewer: ReturnType<typeof editor> | null = null;
async function versions(b: HTMLElement): Promise<void> {
  if (!pad) return; const id = pad.id; await pad.save(); const l = pad.rev ? await get(`?id=${id}&versions`).catch(() => null) as { at: number }[] | null : []; if (!l) { note('Not read'); return; }
  openMenu(b, 'Versions', l.length ? l.map(({ at }) => ({ id: `v${at}`, label: `${today(at) ? 'Today' : day(at)} ${hhmm(at)}`, run: () => void look(id, at) })) : [{ head: 'None yet' }]);
}
async function look(id: string, at: number): Promise<void> {
  const x = await get(`?id=${id}&version=${at}`).catch(() => null) as { delta: Op[] } | null; if (!x || pad?.id !== id) { note('Not read'); return; } old = { at };
  const quiet = () => { /* it only shows */ }; viewer ??= editor((globalThis as any).Quill, $('was'), { read: true, look: () => LOOK, pictures: putPictures, said: quiet, changed: quiet, moved: quiet, asked: quiet }); viewer.show(x.delta); around();
}
const leaveOld = () => { old = null; around(); };

// ---- what stands around the words
function around(): void {
  if (!pad) return; const gone = !!pad.deleted; document.body.style.setProperty('--tint', TINTS[pad.look.color]); $('ed').hidden = !!old; $('was').hidden = !old; for (const [b] of marks) (b as HTMLButtonElement).disabled = !!old || gone; (out as HTMLButtonElement).disabled = !!old || gone;
  const line = old ? [el('span', { class: 'x' }, `${today(old.at) ? 'Today' : day(old.at)} ${hhmm(old.at)}`), btn('Bring back', () => { const d = viewer!.ops(); leaveOld(); void pad!.become(d); }), btn('Close', leaveOld, 'k-btn ghost')] : gone ? [el('span', { class: 'x' }, 'In the bin'), btn('Put back', () => void bring(pad!.id))] : [];
  $('say').hidden = !line.length; $('say').replaceChildren(...line);
}
let told = '';
const tell = () => { if (!ONE || !pad) return; const m = { t: 'note.is', title: pad.title, color: pad.look.color, there: pad.rev > 0 }, s = JSON.stringify(m); if (s !== told) { told = s; send(m); } };

// ---- the list
const live = (): NoteRow[] => {   // as the desk says, with what stands here and is not there yet
  const mine = unsaved(), now = pad?.open ? pad : null, has = new Set(rows.map((r) => r.id)), bad = new Set(mine.map((m) => m.id)); if (now && !now.empty && !has.has(now.id) && !now.rev) bad.add(now.id);
  const l = rows.map((r) => (now && r.id === now.id && !now.empty ? { ...r, title: now.title, more: now.more, color: now.look.color, pin: now.look.pin } : r)); if (bin || $<HTMLInputElement>('q').value.trim()) return l;
  const add = [...bad].filter((id) => !has.has(id)).map((id): NoteRow => { const d = mine.find((m) => m.id === id)?.now ?? now!.ed.ops(), t = text(d); return { id, title: titleOf(d, t), more: moreOf(t), rev: 0, changed: Date.now(), color: now?.id === id ? now.look.color : 'yellow', pin: false }; }); return [...add, ...l];
};
let drawing = false;
const drawList = () => { if (drawing || ONE) return; drawing = true; requestAnimationFrame(() => { drawing = false; draw(); }); };
function draw(): void {
  const at = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.doc')?.dataset.id, inMore = document.activeElement?.classList.contains('cb-i'), wait = new Set(unsaved().filter((u) => u.id !== pad?.id || state[0] === 'Not saved').map((u) => u.id)), l = live(); $('bin').setAttribute('aria-pressed', String(bin));
  $('list').replaceChildren(...l.map((d) => {
    const dots = el('button', { type: 'button', class: 'cb-i sm', 'aria-label': `${d.title}: more`, 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => { menuOf(d, dots); } }, '\u22ef'), dot = el('span', { class: 'dot', 'aria-hidden': 'true' }); dot.style.setProperty('--c', TINTS[d.color] ?? TINTS.yellow); let pin: SVGElement | null = null; if (d.pin && !bin) { pin = icon(PATHS.pin!); pin.setAttribute('class', 'pinned'); }
    return el('div', { class: `doc${d.id === pad?.id ? ' cur' : ''}`, role: 'listitem', 'data-id': d.id, oncontextmenu: (e: Event) => { e.preventDefault(); const m = e as MouseEvent; menuOf(d, dots, { x: m.clientX, y: m.clientY }); } }, dot,
      el('button', { type: 'button', class: 'open', ...(d.id === pad?.id ? { 'aria-current': 'true' } : {}), onclick: () => void open(d.id, true) }, el('span', { class: 'nm' }, d.title), el('span', { class: 'nt' }, ...(wait.has(d.id) ? [el('b', null, 'Not saved')] : [[short(d.deleted ?? d.changed), d.more].filter(Boolean).join(' \u00b7 ')]))), ...(pin ? [pin as unknown as HTMLElement] : []), dots);
  }), ...(l.length ? [] : [el('p', { class: 'none' }, bin ? 'Empty' : $<HTMLInputElement>('q').value ? 'Nothing found' : 'No notes')]));
  if (at) [...$('list').querySelectorAll<HTMLElement>('.doc')].find((x) => x.dataset.id === at)?.querySelector<HTMLElement>(inMore ? '.cb-i' : '.open')?.focus({ preventScroll: true });
}
async function readList(force = false): Promise<void> {
  if (ONE) return; if (force) v = 0; const q = new URLSearchParams(), s = $<HTMLInputElement>('q').value.trim(); if (v) q.set('v', String(v)); if (s) q.set('q', s); if (bin) q.set('bin', '');
  const mine = ++turn, r = await get(`?${q}`); if (!r || mine !== turn) return; v = r.v ?? 0; rows = Array.isArray(r.list) ? r.list : []; drawList();
}
const again = () => { void readList().catch(() => { /* the next time */ }); };
function focusRow(): void { ($('list').querySelector<HTMLElement>('.cur > .open') ?? $('list').querySelector<HTMLElement>('.open') ?? $('new')).focus({ preventScroll: true }); }
function menuOf(d: NoteRow, from: HTMLElement, at?: { x: number; y: number }): void {
  const parts: Part[] = d.deleted ? [{ id: 'back', label: 'Put back', run: () => void bring(d.id) }] : [{ id: 'pin', label: d.pin ? 'Unpin' : 'Pin', run: () => void setLook(d, { pin: !d.pin }) }, next('color', 'Colour', () => { swatches(from, 'Colour', Object.keys(TINTS), (c) => void setLook(d, { color: c as Tint }), d.color, colors, false); }),
    ...(shell ? [{ id: 'out', label: 'Put on the desk', run: () => void (async () => { if (d.id === pad?.id) await pullOut(); else send({ t: 'note.out', id: d.id, title: d.title, color: d.color }); })() }] : []), '-', { id: 'copy', label: 'Duplicate', run: () => void copy(d.id) }, { id: 'drop', label: 'Delete', run: () => void drop(d.id, d.title) }];
  openMenu(from, d.title, parts, undefined, at);
}
async function setLook(d: NoteRow, b: { pin?: boolean; color?: Tint }): Promise<void> { if (d.id === pad?.id) await pad.set(b); else if (await need({ op: 'set', id: d.id, look: { color: d.color, pin: d.pin, ...b } })) pad?.told(); await readList(true); }

// ---- one note
async function open(id: string, write = false): Promise<void> {
  if (!pad) { want = id; keys ||= write; return; } old = null;
  try { await pad.show(id); } catch (e) { note((e as Error).message === 'no such note' ? 'It is gone' : (e as Error).message); again(); return; }
  if (pad.id !== id) return; around(); $('scroll').scrollTop = 0; if (!pad.deleted) keep(LAST, id); reading(true); drawList(); if (write) pad.focus();
}
function fresh(write = true): void { if (!pad) { want = ''; keys ||= write; return; } old = null; if (bin) { bin = false; void readList(true); } $<HTMLInputElement>('q').value = ''; if (!pad.untouched || pad.deleted) pad.fresh(); around(); reading(true); drawList(); if (write) pad.focus(); }
async function copy(id: string): Promise<void> { if (id === pad?.id) await pad.save(); const n = await need({ op: 'copy', id }); if (!n) return; if (ONE) { send({ t: 'note.show', id: n.id }); return; } await readList(true); await open(n.id, true); }
let undoAt: ReturnType<typeof setTimeout> | undefined;
async function drop(id: string, title: string): Promise<void> {
  const mine = id === pad?.id; if (mine) { if (pad!.empty && !pad!.rev) { if (ONE) send({ t: 'note.gone' }); return; } if (!await pad!.save()) { note('Not saved'); return; } }
  const at = live().findIndex((x) => x.id === id); if (!await need({ op: 'drop', id })) return; pad!.told(); if (ONE) { send({ t: 'note.gone' }); return; } await readList(true);
  if (mine) { const n = rows[Math.min(at, rows.length - 1)]; if (n) { const was = document.body.classList.contains('reading'); await open(n.id); if (was && innerWidth < 560) reading(false); } else { pad!.fresh(); reading(false); } drawList(); }
  clearTimeout(undoAt); $('undo').hidden = false; $('undo').replaceChildren(el('span', { class: 'x' }, `Deleted: ${title}`), btn('Put back', () => void bring(id), 'k-btn sm')); undoAt = setTimeout(() => { $('undo').hidden = true; }, 15000);
}
async function bring(id: string): Promise<void> { if (!await need({ op: 'back', id })) return; pad!.told(); $('undo').hidden = true; bin = false; await readList(true); if (pad!.id === id) await pad!.see(); await open(id); around(); }

$('new').addEventListener('click', () => { fresh(); }); $('bin').addEventListener('click', () => { bin = !bin; void readList(true).catch((e: Error) => { note(e.message); }); });
let late: ReturnType<typeof setTimeout> | undefined; $('q').addEventListener('input', () => { clearTimeout(late); late = setTimeout(() => { void readList(true).catch((e: Error) => { note(e.message); }); }, 120); });
const step = (to?: HTMLElement) => { to?.focus({ preventScroll: true }); to?.scrollIntoView({ block: 'nearest' }); };
$('side').addEventListener('keydown', (e) => {   // the arrows go through the list, Enter opens, and the backspace key throws away as in the Finder
  const l = [...$('list').querySelectorAll<HTMLElement>('.open')], i = l.indexOf(document.activeElement as HTMLElement), inQ = document.activeElement === $('q'); if (e.key === 'Escape' && inQ && $<HTMLInputElement>('q').value) { e.preventDefault(); $<HTMLInputElement>('q').value = ''; void readList(true); return; }
  if (e.key === 'ArrowDown' && (inQ || i >= 0)) { e.preventDefault(); step(l[Math.min(i + 1, l.length - 1)]); } else if (e.key === 'ArrowUp' && i >= 0) { e.preventDefault(); step(l[i - 1] ?? $('q')); } else if (e.key === 'Enter' && inQ && l[0]) { e.preventDefault(); l[0].click(); }
  else if (e.key === 'Backspace' && e.metaKey && i >= 0) { e.preventDefault(); const d = live()[i]; if (d && !d.deleted) void drop(d.id, d.title).then(focusRow); }
});
$('main').addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.defaultPrevented || ONE) return; e.preventDefault(); if (old) { leaveOld(); return; } reading(false); focusRow(); });   // Tab indents in a list, so this is the way out
document.addEventListener('keydown', (e) => { if (e.defaultPrevented || !e.metaKey || e.key !== 'f' || ONE) return; e.preventDefault(); find(); });
const find = () => { if (ONE) return; reading(false); $('q').focus({ preventScroll: true }); $<HTMLInputElement>('q').select(); };
$('scroll').addEventListener('mousedown', (e) => { if ((e.target === $('scroll') || e.target === $('paper')) && !old) { e.preventDefault(); pad?.focus(); } });

on('focus', () => { keys = true; if (pad) { reading(true); pad.focus(); } }); on('new', (m) => { fresh(m.quiet !== true); }); on('open', (m) => { if (typeof m.id === 'string') void open(m.id, true); }); on('reread', () => { void pad?.see(); again(); });
connect();

const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));
const listed = (async () => { while (!ONE) try { await readList(true); break; } catch { note('No answer'); await wait(1500); } })();   // it does not wait for the editor
void (async () => {
  let Q: any = null; while (!Q) try { Q = await loadQuill('../vendor/quill/'); } catch { saved.textContent = 'No editor yet'; saved.className = 'bad'; await wait(2000); }
  let last = ''; pad = notePad(Q, $('ed'), { said: (s, why) => { state = [s, why]; clearTimeout(toldAt); paintSaved(); if (s) { if (pad && !ONE && !pad.deleted) keep(LAST, pad.id); again(); tell(); drawList(); } }, shown: () => { if (ONE && pad?.deleted) { send({ t: 'note.gone' }); return; } around(); tell(); }, changed: () => { const s = pad ? `${pad.id}\n${pad.title}\n${pad.more}` : ''; if (s !== last) { last = s; drawList(); } }, moved: (a) => { for (const [b, on_] of marks) b.setAttribute('aria-pressed', String(on_(a))); }, asked: (w) => { if (w === 'link') askLink(marks[4]![0]); else find(); }, note, gone: () => { if (ONE) send({ t: 'note.gone' }); else { again(); pad!.fresh(); around(); } } });
  if (ONE) {
    if (ASK.has('fresh')) { pad.fresh(ONE); try { await pad.show(ONE); } catch { /* not there yet */ } } else for (;;) try { await pad.show(ONE); break; } catch (e) { if ((e as Error).message === 'no such note') { send({ t: 'note.gone' }); return; } note('No answer'); await wait(2000); }
    if (pad.deleted) { send({ t: 'note.gone' }); return; } around(); tell(); if (keys) pad.focus(); return;
  }
  pad.fresh(); around(); if (keys) { reading(true); pad.focus(); }   // one can write before the desk has answered
  await listed; const was = kept(OLD); if (was.trim() && was !== kept(TOOK)) { const r = await call({ op: 'old', text: was }); if (r.ok) { keep(TOOK, was); again(); await readList(true).catch(() => { /* the next time */ }); } }   // what the old notepad kept in this browser
  setInterval(() => { if (!document.hidden) again(); }, 2000); void pad.again().then(() => readList(true)).catch(() => { /* later */ });
  const to = want || (rows.some((r) => r.id === kept(LAST)) ? kept(LAST) : rows[0]?.id); if (to && (want || pad.untouched)) { const there = document.body.classList.contains('reading'); await open(to, keys); if (!there && !want && !keys) reading(false); }
})();
