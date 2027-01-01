// The document, the sheet, the data, the board, the slides, the 3D and the design pane: the page of the Docs, the Sheets, the Data, the Whiteboard, the Slides, the 3D or the Design window (windows/docs.html, sheets.html, data.html, boards.html, slides.html, solids.html, designs.html) in a pane, and the ways between the chats and what stands in them.
// The page lives in the layer over the panes, as a web page does: one that moves in the document would load again and lose its place.
import { h } from './el.ts';
import { bake } from './bake-icons.ts';
import { hand } from './chat-bar.ts';
import type { Piece } from './edit-pane.ts';
import { isPaper } from './panes-core.ts';
import type { Paper } from './panes-core.ts';
import type { Place } from './paper-place.ts';
import type { State } from './types.ts';
import { follow } from './web-pane.ts';

// The project as the documents know it: its name, without the machine.
export const paperOf = (s: State, project?: string): string => { const p = s.projects.find((x) => x.id === project); return (p?.title ?? p?.id ?? '').replace(/@[^@]*$/, ''); };

const PAPERS = { doc: { at: 'docs', title: 'Docs', as: 'md', type: 'text/markdown', none: 'Document.md' }, sheet: { at: 'sheets', title: 'Sheets', as: 'csv', type: 'text/csv', none: 'Sheet.csv' }, data: { at: 'data', title: 'Data', as: 'md', type: 'text/markdown', none: 'Data.md' }, board: { at: 'boards', title: 'Whiteboard', as: 'png', type: 'image/png', none: 'Board.png' }, slide: { at: 'slides', title: 'Slides', as: 'pdf', type: 'application/pdf', none: 'Slides.pdf' }, model: { at: 'solids', title: '3D', as: 'png', type: 'image/png', none: 'Model.png' }, design: { at: 'designs', title: 'Design', as: 'png', type: 'image/png', none: 'Design.png' } } as const;
export const windowOf = (kind: Paper): 'docs' | 'sheets' | 'data' | 'boards' | 'slides' | 'solids' | 'designs' => PAPERS[kind].at;
export const paperTitle = (kind: Paper): string => PAPERS[kind].title;

export interface DocWays {
  project: string;                                     // whose documents come first, and whose a new one is
  state(): State;
  shows(doc: string, title: string): void;             // the page is on another document, or its title changed
  out?(doc: string): void;                             // To a window; absent where there is none
  sheet?(id: string): void;                            // the answer of a look became this sheet
  gave(agent: string): void;                           // the document stands in that chat's bar now
}
export function docPane(kind: Paper, first: string, layer: HTMLElement, o: DocWays): Piece & { place(on: boolean): void; state(s: State): void; go(at: Place): void } {
  const k = PAPERS[kind], spot = h('div', { class: 'web-spot' }), page = h('iframe', { class: 'web-page doc-page', title: k.title, src: `/windows/${k.at}.html?${new URLSearchParams({ pane: o.out ? 'out' : '', [kind]: first, project: o.project })}` });
  const { place, stop } = follow(spot, layer, () => page), send = (m: unknown) => page.contentWindow?.postMessage(m, location.origin);
  let told = '', here = false, to: Place | null = null; const go = (at: Place) => { to = at; if (here) { send({ t: 'go', id: shown, at }); to = null; } };   // to: until the page is there to hear it
  let shown = first;
  const state = (s: State, again = false) => {   // only what the page reads of it, and only when that changed
    const now = { projects: s.projects, threads: s.threads.map(({ id, title, project, lead }) => ({ id, title, project, lead })) }, sig = JSON.stringify(now);
    if (again || sig !== told) { told = sig; send({ t: 'state', state: now }); }
  };
  // The look of the desk, now and when it changes.
  const root = document.documentElement, paint = () => { const d = page.contentDocument?.documentElement; if (!d) return; for (const k of ['win', 'marks', 'text', 'ground']) if (root.dataset[k]) d.dataset[k] = root.dataset[k]; for (const c of ['still', 'low-power']) d.classList.toggle(c, root.classList.contains(c)); };
  const look = typeof MutationObserver === 'function' ? new MutationObserver(paint) : null;
  look?.observe(root, { attributes: true });
  page.addEventListener('load', () => {
    paint(); const w = page.contentWindow!;
    // A press in the page is a press in its pane; a key of the desk that the page has no use for goes to the desk.
    w.addEventListener('pointerdown', (e) => { const b = page.getBoundingClientRect(); spot.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: e.button, clientX: e.clientX + b.left, clientY: e.clientY + b.top })); }, true);
    w.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || !(e.metaKey || e.ctrlKey)) return;
      const { key, code, metaKey, ctrlKey, shiftKey, altKey, repeat } = e, k = new KeyboardEvent('keydown', { key, code, metaKey, ctrlKey, shiftKey, altKey, repeat, bubbles: true, cancelable: true });
      spot.dispatchEvent(k); if (k.defaultPrevented) e.preventDefault();
    });
  });
  const hear = (e: MessageEvent) => {
    const d = e.data as Record<string, unknown> | null; if (e.source !== page.contentWindow || e.origin !== location.origin || !d) return;
    if (d.t === 'hello') { here = true; state(o.state(), true); if (to) go(to); }
    else if (d.t === `${kind}.at` && typeof d.id === 'string') { shown = d.id; o.shows(d.id, String(d.title ?? '')); }
    else if (d.t === `${kind}.move` && typeof d.id === 'string') o.out?.(d.id);
    else if (d.t === 'data.sheet' && typeof d.id === 'string') o.sheet?.(d.id);
    else if (d.t === `${kind}.give` && typeof d.id === 'string' && o.state().threads.some((x) => x.id === d.agent)) void giveDoc(d.id, String(d.agent), kind, d.tab).then((error) => { if (error) send({ t: `${kind}.said`, error }); else o.gave(String(d.agent)); });
  };
  addEventListener('message', hear);
  layer.append(page);
  return { el: spot, head: [h('span', { class: 'glyph' }, bake(k.at)), h('b', { class: 'nm' }, k.title), h('span', { class: 'grow' })], focus: () => { page.focus({ preventScroll: true }); send({ t: 'focus' }); }, place, state, go, dispose() { stop(); look?.disconnect(); removeEventListener('message', hear); page.remove(); } };
}

// A document, one tab of a sheet, one frame of a design (its picture, and its list and code as words), or a look with its first rows, becomes an attachment of a chat, not sent yet. What went wrong, or ''.
export async function giveDoc(id: string, agent: string, kind: Paper = 'doc', tab?: unknown): Promise<string> {
  const k = PAPERS[kind], files: File[] = []; for (const [as, type] of kind === 'design' ? [[k.as, k.type], ['md', 'text/markdown']] : [[k.as, k.type]] as const) {
    const r = await fetch(`/live/${k.at}?${new URLSearchParams({ id, as: as!, ...(typeof tab === 'string' ? { [kind === 'design' ? 'frame' : 'tab']: tab } : {}) })}`), name = decodeURIComponent(/filename\*=UTF-8''(\S+)/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? k.none);
    if (!r.ok || /json/.test(r.headers.get('Content-Type') ?? '')) return 'Not given'; files.push(new File([await r.blob()], name, { type: type! }));
  } for (const f of files) hand(agent, f); return '';
}

// Open in Docs, Sheets, Data, Whiteboard, Slides, 3D or Design on a card of a chat (media.ts): the file becomes a document, a sheet, a look, a board, a deck, a model or a design of that chat's project, and `open` shows it. What stayed out of it the page says when it opens (papers.ts).
export function docsFromChats(state: () => State, open: (chat: string, doc: string, kind: Paper) => void): void {
  const from = new Map<string, Promise<string>>();   // which document an output became: pressed again, the same one opens
  addEventListener('bakery:doc', (e) => {
    const { chat, src, name, kind, bad } = (e as CustomEvent<{ chat: string; src: string; name: string; kind: Paper; bad(why: string): void }>).detail, { at } = PAPERS[kind];
    const make = async (): Promise<string> => {
      const project = paperOf(state(), state().threads.find((t) => t.id === chat)?.project);
      if (kind === 'data') { const r = await fetch(`/live/${at}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'out', chat, out: new URL(src, location.href).searchParams.get('out'), project }) }), d = await r.json(); if (!d.ok) throw new Error(d.error); return d.data.id; }   // it can be too big for this page: the desk takes it where it lies
      const file = await fetch(src); if (!file.ok) throw new Error('The file is gone');
      const r = await fetch(`/live/${at}?${new URLSearchParams({ file: name, project })}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: await file.blob() }), d = await r.json(); if (!d.ok) throw new Error(d.error);
      if (d.data.left?.length) try { localStorage.setItem(`bakery.${at}.left`, JSON.stringify({ id: d.data.id, left: d.data.left })); } catch { /* it is not said then */ }
      return d.data.id;
    };
    const key = `${kind} ${src}`, had = from.get(key) ?? Promise.reject(new Error('none')), p = had.then(async (id) => { if (!(await fetch(`/live/${at}?id=${id}`)).ok) throw new Error('gone'); return id; }).catch(make);
    from.set(key, p); p.then((id) => { open(chat, id, kind); }, (x: Error) => { from.delete(key); bad(x.message); });
  });
}

// Look on the card of a change that waits (lookPaper, paper-place.ts).
export function looksFromChats(open: (chat: string, doc: string, kind: Paper, at: Place) => void): void {
  addEventListener('bakery:look', (e) => { const { chat, id, kind, at } = (e as CustomEvent<{ chat: string; id: string; kind: string; at: Place }>).detail; if (isPaper(kind)) open(chat, id, kind, at); });
}
