// Documents on the phone: to read, and to change a little. They lie on the Mac this page came from; desk/phone-door.ts says what may be asked (DOCS).
//   docsScreen(ui)     the list with search, + for a new one
//   docScreen(ui, id)  one of them. It opens to read; Edit brings the keyboard and one row of keys.
// It is the desk's own editor (docs-edit.ts) and its saving (docs-sync.ts, docs-wire.ts): what is typed here and on the Mac at once becomes one text.
import { clean, LOOK } from './docs-core.ts';
import { editor, loadQuill, wear } from './docs-edit.ts';
import type { At, Editor } from './docs-edit.ts';
import { sync } from './docs-sync.ts';
import type { Shown, Sync } from './docs-sync.ts';
import { call, DOCS, draftOf, get, hold, lost, rescueAll, store, win } from './docs-wire.ts';
import { h } from './el.ts';
import { paperList } from './phone-papers.ts';
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';
import { hhmm } from './units.ts';

const css = (href: string) => h('link', { rel: 'stylesheet', href }), quill = () => loadQuill('/vendor/quill/');
let held = false; const mine = () => { if (!held) { held = true; hold(); } };

export const docsScreen = (ui: Ui): Part => paperList(ui, {
  title: 'Docs', search: 'Search documents', none: 'No documents', add: 'New document', wire: DOCS,
  async found() { if (!lost()) return false; mine(); try { const Q = await quill(); await rescueAll(Q.import('delta')); return true; } catch { return false; } },   // they stay, for the next time
});

const KEYS: [string, string, string, unknown?, ((a: At) => boolean)?][] = [
  ['B', 'Bold', 'bold', undefined, (a) => !!a.marks.bold], ['I', 'Italic', 'italic', undefined, (a) => !!a.marks.italic], ['H', 'Heading', 'block', 'h2', (a) => /^h/.test(a.block)],
  ['•', 'List', 'list', 'bullet', (a) => a.list === 'bullet'], ['1.', 'Numbers', 'list', 'ordered', (a) => a.list === 'ordered'], ['☐', 'Checklist', 'list', 'unchecked', (a) => a.list === 'unchecked'], ['Undo', 'Undo', 'undo'], ['Redo', 'Redo', 'redo'],
];

export function docScreen(ui: Ui, id: string): Part {
  let ed: Editor | null = null, line: Sync | null = null, doc: Shown | null = null, gone = false, edits = false, busy = false; mine();
  const pen = ui.button('k-btn ph-tq', { 'data-k': 'edit' }, () => { if (!ed || doc?.deleted) return; turnTo(!edits); }, 'Edit'), top = ui.head('Docs', '', pen), h1 = top.querySelector('h1')!, sub = top.querySelector('small span')!;
  const title = h('input', { class: 'k-find ph-in', 'aria-label': 'Title', maxlength: '200', autocomplete: 'off', hidden: '' }), host = h('div', {}), sheet = h('div', { class: 'sheet', 'data-sheet': 'white', hidden: '' }, host), body = h('div', { class: 'ph-body docs flow' }, title, sheet);
  const say = (t: string) => { if (sub.textContent !== t) sub.textContent = t; };
  const keys = h('div', { class: 'ph-tks', role: 'toolbar', 'aria-label': 'Format', hidden: '' }, ...KEYS.map(([t, name, cmd, v, on]) => {
    const b = ui.button('cb-i ph-tk', { 'aria-label': name, 'data-key': name, ...(on ? { 'aria-pressed': 'false' } : {}) }, () => { const a = ed?.at(); ed?.run(cmd, cmd === 'block' && a && /^h/.test(a.block) ? 'p' : v); }, t);
    b.addEventListener('mousedown', (e) => e.preventDefault()); return b;   // the keyboard stays
  }));
  const paint = () => { if (!ed || !edits) return; const a = ed.at(); KEYS.forEach(([, , , , on], i) => { if (on) keys.children[i]!.setAttribute('aria-pressed', String(on(a))); }); };
  const show = () => { if (!doc) return; h1.textContent = doc.title; if (document.activeElement !== title) title.value = doc.title; wear(sheet, { ...doc.look, size: Math.max(12, doc.look.size) }); if (doc.deleted && edits) turnTo(false); pen.hidden = !!doc.deleted; if (doc.deleted) say('In the bin'); };   // letters under 12 pt make Safari zoom in when it is typed in
  function turnTo(on: boolean): void {
    edits = on; pen.textContent = on ? 'Done' : 'Edit'; title.hidden = keys.hidden = !on; ed!.lock(!on);
    if (on) { ed!.q.focus(); paint(); } else { (document.activeElement as HTMLElement | null)?.blur(); void line?.save(); }
  }
  title.addEventListener('change', () => { const t = title.value.trim(); if (!doc) return; if (!t) { title.value = doc.title; return; } void call({ op: 'set', id, title: t }).then((r) => { if (gone) return; if (r.ok && doc) { doc = { ...doc, title: r.data.title }; show(); } else if (!r.ok) say(r.error); }); });

  const begin = async () => {
    const [Q, d] = await Promise.all([quill(), get(`?id=${encodeURIComponent(id)}`) as Promise<Shown>]); if (gone) return;
    ed = editor(Q, host, { look: () => doc?.look ?? LOOK, pictures: async () => [], said: () => say('Pictures only on the Mac'), changed: (c) => line?.typed(c), moved: paint, asked: (w) => { if (w === 'save') void line?.save(); } });
    doc = d; const delta = clean(d.delta), left = draftOf(id); ed.show(left ? clean(left.now) : delta); ed.lock(true); sheet.hidden = false;
    line = sync({ Delta: ed.Delta, id, from: left ?? { win, n: Date.now(), rev: d.rev, base: delta, now: delta }, contents: () => ed!.ops(), apply: (c) => ed!.apply(c), call, store: store(id),
      said: (s, why) => { if (!gone) say(s === 'saved' ? `Saved ${hhmm()}` : s === 'saving' ? 'Saving' : s === 'away' ? 'Not saved yet' : why); }, came: (n) => { doc = n; if (!gone) show(); } });
    show(); if (left) void line.save();
  };
  const look = async () => {
    if (document.hidden || busy || gone) return; busy = true;
    try {
      if (!line) { say('Opening'); await begin(); if (!gone && !doc?.deleted && sub.textContent === 'Opening') say(''); }
      else { const d = await get(`?id=${id}&rev=${line.rev}`) as Shown | null; if (d && !gone) line.take(d); }
    } catch (e) { if (!gone && !line) say((e as Error).message === 'no such document' ? 'It is gone' : 'No connection'); } finally { busy = false; }
  };
  const away = () => { if (document.hidden) { line?.put(); void line?.save(); } else void look(); };   // a phone ends a page it put away without a word
  const every = setInterval(() => void look(), 3000); document.addEventListener('visibilitychange', away); void look();
  return {
    el: h('div', { class: 'ph-page deep ph-doc' }, css('/vendor/quill/quill.core.css'), css('/docs.css'), top, body, keys), draw() {},
    dispose() { gone = true; clearInterval(every); document.removeEventListener('visibilitychange', away); line?.put(); void line?.save(); line?.stop(); },
  };
}
