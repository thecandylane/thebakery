// The editor pane: a file of a live space, read and saved through Paseo. With no file yet it is a search over the space's files.
// A save never writes over a change it has not seen: when the file moved on disk, a clean editor takes the new text, a dirty one asks which to keep.
import { h } from './tiles.ts';
import { bake } from './bake-icons.ts';
import { git, post } from './live-bridge.ts';
import { baseName, dirName, rankFiles } from './panes-core.ts';
import { dragFile } from './file-drag.ts';
import type { Space } from './types.ts';
import { far } from './types.ts';

export interface Piece { el: HTMLElement; head: Node[]; focus(): void; dispose(): void; leave?(go: () => void): boolean }   // leave: true when it may close now; else it asks, and calls go
interface Ed { text(): string; set(doc: string): void; focus(): void; destroy(): void }
const EVERY = 3000;
const seen = (el: HTMLElement) => el.isConnected && !document.hidden && (el.checkVisibility?.() ?? true);

export function findPane(sp: Space, pick: (file: string) => void): Piece {
  const space = sp.id;
  const field = h('input', { class: 'k-find', type: 'text', placeholder: 'Find a file', 'aria-label': 'Find a file', 'data-k': 'find-file', spellcheck: 'false', autocomplete: 'off' }), list = h('div', { class: 'k-list', role: 'listbox' });
  let all: string[] = [], now: string[] = [], at = 0;
  const mark = () => [...list.children].forEach((b, i) => { b.setAttribute('aria-selected', String(i === at)); if (i === at) b.scrollIntoView?.({ block: 'nearest' }); });
  const paint = () => {
    now = rankFiles(all, field.value.trim().toLowerCase()).slice(0, 200); at = 0;
    list.replaceChildren(...now.map((f) => { const b = h('button', { class: 'k-mi', type: 'button', role: 'option', tabindex: '-1', 'data-find': f }, h('span', { class: 'k-ic' }, bake('edit')), h('span', { class: 'k-lb' }, baseName(f)), h('span', { class: 'k-nt' }, dirName(f))); b.addEventListener('click', () => pick(f)); dragFile(b, sp, f); return b; }));
    mark();
  };
  // of another machine there is no whole list: its engine is asked what is like the words typed
  const there = far(sp);
  let asked = 0, soon: ReturnType<typeof setTimeout> | undefined;
  const load = (q: string) => { const n = ++asked; void (there ? git.files!(space, q) : git.files!(space)).then((r) => { if (n !== asked) return; all = r.ok && Array.isArray(r.data) ? r.data : []; paint(); }); };
  field.addEventListener('input', () => { if (!there) { paint(); return; } clearTimeout(soon); soon = setTimeout(() => load(field.value.trim()), 150); });
  field.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (d && now.length) { e.preventDefault(); at = (at + d + now.length) % now.length; mark(); } else if (e.key === 'Enter' && now[at]) { e.preventDefault(); pick(now[at]!); }
  });
  load('');
  return { el: h('div', { class: 'ed find' }, field, list), head: [], focus: () => field.focus({ preventScroll: true }), dispose() { clearTimeout(soon); asked++; } };
}

// A picture, a sound, a video or a pdf of the space, large (media.ts). One that the agent makes anew is shown anew, but never while it plays.
export const isMedia = (file: string): boolean => /\.(png|jpe?g|gif|webp|mp3|wav|m4a|mp4|m4v|og[ga]|flac|webm|pdf)$/i.test(file);
export function mediaPane(src: string, name: string, watch: boolean): Piece {
  const el = h('div', { class: 'ed media' }, 'Opening…'), save = h('span', { class: 'ed-save' });
  let gone = false, tag: string | undefined, busy = false;
  const look = async () => {
    if (busy) return; busy = true;
    try {
      const m = await import('./media.ts'), s = await m.look1(src, true); if (gone || (s.error && tag)) return;
      if (s.tag === tag && tag !== undefined) return; if ([...el.querySelectorAll('video')].some((v) => !v.paused) || el.querySelector('.play[aria-label="Pause"]')) return;
      const fresh = `${src}&v=${encodeURIComponent(s.tag ?? '')}`; if (!s.error) tag = s.tag ?? '';
      el.replaceChildren(s.error ? h('div', { class: 'mv-b' }, s.error === 'not found' ? 'Not there, or not what its name says' : s.error) : m.view(fresh, name, s.kind)); save.replaceChildren(...(s.error || s.kind === 'audio' || s.kind === 'video' ? [] : [m.saveButton(src, name)]));
    } catch { if (!gone && tag === undefined) el.replaceChildren('It did not open'); } finally { busy = false; }
  };
  void look();
  const timer = watch ? setInterval(() => { if (seen(el)) void look(); }, EVERY) : undefined;
  return { el, head: [save], focus: () => (el.querySelector<HTMLElement>('button, .pages') ?? el).focus({ preventScroll: true }), dispose() { gone = true; clearInterval(timer); el.replaceChildren(); } };
}

export function editPane(space: string, file: string, dirtied: () => void): Piece & { dirty(): boolean } {
  const box = h('div', { class: 'ed-in' }), note = h('div', { class: 'ed-bar', role: 'alert', hidden: '' }), el = h('div', { class: 'ed' }, note, box);
  const dot = h('span', { class: 'ed-dot', title: 'Not saved', hidden: '' }), save = h('button', { class: 'cb-i sm', type: 'button', 'data-k': 'save', title: 'Save ⌘S', 'aria-label': 'Save', disabled: '' }, bake('save'));
  let ed: Ed | null = null, at = '', rev = '', last = '', dirty = false, busy = false, gone = false, wants = false, go: (() => void) | null = null;
  const read = (known?: string) => post('file', { op: 'read', id: space, path: file, ...(known ? { rev: known } : {}) });
  const say = (text: string, ...acts: [string, string, () => void][]) => { note.hidden = !text; note.replaceChildren(h('span', {}, text), ...acts.map(([k, label, f]) => { const b = h('button', { class: 'k-btn sm', type: 'button', 'data-k': k }, label); b.addEventListener('click', f); return b; })); };
  const mark = () => { const d = !!ed && ed.text() !== last; if (d === dirty) return; dirty = d; dot.hidden = !d; save.toggleAttribute('disabled', !d); dirtied(); };
  const took = (d: { text: string; at: string; rev: string }) => { last = d.text; at = d.at; rev = d.rev; };
  // The file moved on disk while it was being edited here.
  const clash = (d: { text: string; at: string; rev: string }) => say('This file changed on disk.', ['theirs', 'Take the new one', () => { took(d); ed!.set(d.text); say(''); mark(); }], ['mine', 'Keep mine', () => { took(d); say(''); mark(); void put(); }]);
  async function put() {
    if (!ed || !dirty || busy) return;
    busy = true;
    const text = ed.text(), r = await post('file', { op: 'write', id: space, path: file, text, at, rev });
    busy = false;
    if (gone) return;
    if (!r.ok) { say(r.error ?? 'Not saved'); return; }
    if (r.data.conflict) { const d = await read(); if (d.ok) clash(d.data); else say(d.error ?? 'Not saved'); return; }
    took({ text, ...r.data }); say(''); mark();
    if (go && !dirty) go();
  }
  save.addEventListener('click', () => void put());
  void (async () => {
    const [r, m] = await Promise.all([read(), import('./vendor/codemirror.js' as string).catch(() => null)]);
    if (gone) return;
    if (!r.ok) { say(r.error ?? 'It did not open'); return; }
    if (r.data.kind === 'image') { box.replaceChildren(h('img', { src: `data:${r.data.type};base64,${r.data.text}`, alt: baseName(file) })); return; }
    took(r.data);
    if (!m) { say('The editor did not load'); return; }
    ed = m.editor(box, { doc: last, file, change: mark, save: () => void put() });
    if (wants) ed!.focus();
  })();
  const timer = setInterval(async () => {   // the agent may write the same file
    if (!ed || busy || !note.hidden || !seen(el)) return;
    busy = true;
    const r = await read(rev);
    busy = false;
    if (gone || !r.ok || r.data.same || r.data.rev === rev) return;
    if (r.data.text === last) { took(r.data); return; }
    if (dirty) clash(r.data); else { took(r.data); ed.set(r.data.text); mark(); }
  }, EVERY);
  const hold = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };   // the page does not go with work not saved
  globalThis.addEventListener?.('beforeunload', hold);
  return {
    el, head: [dot, save], dirty: () => dirty,
    focus() { if (ed) ed.focus(); else wants = true; },
    leave(f) { if (!dirty) return true; go = f; say('Not saved.', ['save-close', 'Save', () => void put()], ['drop', 'Discard', f], ['stay', 'Keep editing', () => { go = null; say(''); ed?.focus(); }]); return false; },
    dispose() { gone = true; clearInterval(timer); globalThis.removeEventListener?.('beforeunload', hold); ed?.destroy(); },
  };
}
