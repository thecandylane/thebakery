// The notes on the phone. They lie on the Mac this page came from; desk/phone-door.ts says what may be asked (NOTES).
//   notesScreen(ui)     the list with search, + for a new one
//   noteScreen(ui, id)  one of them, to write in at once. id 'new': an empty one, which the Mac knows with its first word
// It is the note of the Notepad (note-pad.ts), its saving with it: what the phone could not send waits in it and goes when the Mac answers.
import { loadQuill } from './docs-edit.ts';
import type { At } from './docs-edit.ts';
import { h } from './el.ts';
import { TINTS } from './note-core.ts';
import type { NoteRow } from './note-core.ts';
import { notePad, NOTES, sendLeft, unsaved } from './note-pad.ts';
import type { Pad } from './note-pad.ts';
import { paperList } from './phone-papers.ts';
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';

const css = (href: string) => h('link', { rel: 'stylesheet', href }), quill = () => loadQuill('/vendor/quill/');
const WEAR = `.ph-note{--d-font:system-ui,-apple-system,sans-serif;--d-size:17px;--d-line:1.4;--d-gap:4px;--d-h1:25px;--d-h2:21px;--d-h3:18px;--d-h4:17px;--d-h5:17px;--d-h6:17px;--d-w:auto;--d-h:0;--d-m1:0;--d-m3:0}
.ph-note .ph-body.docs{padding:0 14px 14px;background:none}.ph-note .sheet{min-height:100%;border-radius:18px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.28);--s-bg:var(--tint);--s-ink:#22201a;--s-line:rgba(0,0,0,.3);--s-soft:rgba(0,0,0,.07);--s-link:#0a4bb8}
.ph-note .sheet>div{min-height:100%}.docs.flow .ph-note .sheet .ql-editor,.ph-note .docs.flow .sheet .ql-editor{min-height:55vh;padding:16px 17px 40px}.ph-note .ql-editor.ql-blank::before{content:'Write';position:absolute;color:rgba(34,32,26,.6);pointer-events:none}.ph-note .bad{color:var(--yellow);font-weight:600}
.ph-dot{flex:none;width:14px;height:14px;border-radius:50%;background:var(--c)}.ph-nl{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.ph-nl b,.ph-nl i{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ph-nl b{flex:none}.ph-nl i{font-style:normal;font-size:14px;color:#B8C9E0}`;

// What did not get to the Mac goes while one looks at the list, too. What still cannot stays for the next time.
const left = async (): Promise<boolean> => { if (!unsaved().length && !NOTES.lost()) return false; NOTES.hold(); try { const Q = await quill(); await sendLeft(Q.import('delta')); return true; } catch { return false; } };
export const notesScreen = (ui: Ui): Part => {
  const p = paperList(ui, {
    title: 'Notes', search: 'Search notes', none: 'No notes', wire: NOTES, plus: ui.icon('plus', 'New note', () => { ui.open('new', ''); }),
    row: (x, when) => { const d = x as unknown as NoteRow, dot = h('span', { class: 'ph-dot', 'aria-hidden': 'true' }); dot.style.setProperty('--c', TINTS[d.color] ?? TINTS.yellow); return { key: `${when} ${d.title} ${d.more} ${d.color} ${d.pin}`, kids: [dot, h('span', { class: 'ph-nl' }, h('b', {}, d.title), ...(d.more ? [h('i', {}, d.more)] : [])), h('small', {}, `${d.pin ? 'Pinned' : when} \u203a`)] }; },
    found: () => left(),
  });
  p.el.prepend(h('style', {}, WEAR)); const every = setInterval(() => { if (!document.hidden) void left(); }, 4000); return { ...p, dispose() { clearInterval(every); p.dispose(); } };
};

const KEYS: [string, string, string, unknown, ((a: At) => boolean)?][] = [
  ['☐', 'Check boxes', 'list', 'unchecked', (a) => a.list === 'unchecked'], ['•', 'Bullets', 'list', 'bullet', (a) => a.list === 'bullet'], ['B', 'Bold', 'bold', undefined, (a) => !!a.marks.bold], ['H', 'Heading', 'block', 'h2', (a) => /^h/.test(a.block)], ['Undo', 'Undo', 'undo', undefined], ['Redo', 'Redo', 'redo', undefined],
];

export function noteScreen(ui: Ui, id: string): Part {
  let pad: Pad | null = null, gone = false, busy = false;
  const act = ui.button('k-btn ph-tq', { 'data-k': 'drop' }, () => void (async () => {
    if (!pad || busy) return; busy = true;
    try { if (!pad.deleted && pad.empty && !pad.rev) { ui.back(); return; } if (!await pad.save()) return; const r = await NOTES.call({ op: pad.deleted ? 'back' : 'drop', id: pad.id }); if (!r.ok) say(r.error, true); await pad.see(); } finally { busy = false; }
  })(), 'Delete');
  const top = ui.head('Note', '', act), h1 = top.querySelector('h1')!, sub = top.querySelector<HTMLElement>('small span')!, host = h('div', {}), sheet = h('div', { class: 'sheet', hidden: '' }, host);
  const say = (t: string, bad = false) => { if (sub.textContent !== t) sub.textContent = t; sub.className = bad ? 'bad' : ''; };
  const keys = h('div', { class: 'ph-tks', role: 'toolbar', 'aria-label': 'Format', hidden: '' }, ...KEYS.map(([t, name, cmd, v, on]) => {
    const b = ui.button('cb-i ph-tk', { 'aria-label': name, 'data-key': name, ...(on ? { 'aria-pressed': 'false' } : {}) }, () => { const a = pad?.ed.at(); pad?.ed.run(cmd, cmd === 'block' && a && /^h/.test(a.block) ? 'p' : v); }, t); b.addEventListener('mousedown', (e) => { e.preventDefault(); }); return b;   // the keyboard stays
  }));
  const root = h('div', { class: 'ph-page deep ph-doc ph-note' }, h('style', {}, WEAR), css('/vendor/quill/quill.core.css'), css('/docs.css'), top, h('div', { class: 'ph-body docs flow' }, sheet), keys);
  const around = () => { if (!pad) return; root.style.setProperty('--tint', TINTS[pad.look.color]); act.textContent = pad.deleted ? 'Put back' : 'Delete'; keys.hidden = sheet.hidden = false; keys.hidden = !!pad.deleted; if (pad.deleted) say('In the bin'); else if (sub.textContent === 'In the bin') say(''); };
  const begin = async () => {
    say('Opening'); const Q = await quill(); if (gone) return;
    pad ??= notePad(Q, host, { said: (s) => { say(s, s === 'Not saved'); }, shown: around, changed: () => { h1.textContent = pad?.title ?? 'Note'; }, moved: (a) => { KEYS.forEach(([, , , , on], i) => { if (on) keys.children[i]!.setAttribute('aria-pressed', String(on(a))); }); }, asked: () => { /* only with keys a phone has not */ }, note: (s) => { say(s, true); }, pictures: async () => [], gone: () => { say('It is gone', true); } });
    if (id === 'new') { if (!pad.open) pad.fresh(); } else await pad.show(id); if (gone) return; say(''); around(); if (id === 'new') pad.focus();
  };
  const tries = async () => { while (!gone && !pad?.open) try { await begin(); } catch (e) { const none = (e as Error).message === 'no such note'; say(none ? 'It is gone' : 'No connection', true); if (none) return; await new Promise((f) => setTimeout(f, 3000)); } };
  void tries();
  return { el: root, draw() {}, dispose() { gone = true; pad?.stop(); } };
}
