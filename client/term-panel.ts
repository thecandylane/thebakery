// The terminal panel: the body of a terminal pane. VS Code's model (term-core.ts): groups of terminals side by side, a tab list on the right,
// a header strip with the commands. Each terminal is an xterm.js (vendor/xterm) wired to a backend:
//   ipcBackend()   the app: window.bakery.term, to the pty host (shells live there, a reload or a closed window never ends one)
//   farBackend(space)  a space on another machine: window.bakery.farTerm, shells that run there, in its folder. While that machine does not answer a terminal says so and offers Try again
//   noShell(why)   where the shells of a space cannot be reached from this page: every open fails with why. Never a shell of this Mac in their place
//   demoBackend()  the web build and the stand-in DOM: echoes the input and answers with the shell's own few commands
// Where xterm cannot run (the stand-in DOM has no layout engine) or fails to start, a terminal is a plain log with an input.
//
// Interface:
//   mountTermPanel(host, { key, backend, cwd, where?, onName?, onAgentSend? }) -> { dispose(), focus(), tools(nodes, rows?) }
//     where: the name of the machine the shells run on, for the header. A backend whose open answers {machine} (another machine's) has the last word: it is where the shell is
//     dispose: the view goes, the shells stay (the panel can mount again and reattach). closeTerms(key, backend): the shells end too.
//     tools: the pane's close, which the panel's header carries at its right end (a terminal pane has this one header); rows: what the pane adds to ⋯,
//     where it lies (after New with… and Split) and what it is attached to (before Kill).
//   The header: name, the machine when it is another, then + ⋯ and the pane's ✕. Everything else is under ⋯.
//   ipcBackend(), farBackend(space), noShell(why), demoBackend(run), hasIpc(), hasFar(), closeTerms(key, backend), termId(key, id)
// State per panel key is saved in localStorage 'bakery.terms.v1', through mergeTermState.
import { shellFence } from './fence.ts';
import { h } from './tiles.ts';
import { mergeSave } from './panes-core.ts';
import { COLORS, PROFILES, THEME, focusNext, focusPrev, groupNext, groupOf, groupPrev, isReply, join, kill, mergeTermState, move, nameOf, newTerm, order, rename, setActive, setColor, setSizes, split, unsplit } from './term-core.ts';
import type { TermState } from './term-core.ts';
import { still, stillQuery } from './still.ts';

export const TERMS_KEY = 'bakery.terms.v1';
const MAX_LINE = 400, MAX_LOG = 200, BUSY_MS = 2000, CLEAR = '\x1b[2J\x1b[H';
const SHELLS: Record<string, string> = { zsh: '/bin/zsh', bash: '/bin/bash', fish: '/opt/homebrew/bin/fish' };

// ---- the backends

export interface TermBackend {
  open(id: string, o: { cwd: string; cols: number; rows: number; shell?: string; own?: boolean; name?: string; test?: string; place?: string }): Promise<void | { machine?: string; fence?: string }> | void;   // a failure is a rejection; machine: the name of where it runs. own: this Mac's own shell, with no fence. test: the shell of that test machine, of the space `place`
  write(id: string, data: string): void;
  resize(id: string, cols: number, rows: number): void;
  kill(id: string): void;
  replay?(id: string): Promise<string>;                          // base64 of the output kept; a backend with no memory has none
  onData(cb: (id: string, b64: string) => void): () => void;     // base64 of the raw bytes
  onExit(cb: (id: string, code: number) => void): () => void;
  name?(id: string, name: string): void;                         // what the owner calls it now: a phone's list says it too (this Mac's shells only)
  onAway?(cb: (id: string, why: string) => void): () => void;   // a backend of another machine's shells: why it cannot reach one now, '' once it can again
}

export const toB64 = (s: string): string => { let r = ''; for (const x of new TextEncoder().encode(s)) r += String.fromCharCode(x); return btoa(r); };
const fromB64 = (d: string): Uint8Array => {
  try { const r = atob(d), b = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) b[i] = r.charCodeAt(i); return b; } catch { return new Uint8Array(0); }
};

export { isReply };
// Command and a key, as macOS writes it: the whole line goes, or the cursor to its start or its end
export const LINE_KEYS: Record<string, string> = { Backspace: '\x15', ArrowLeft: '\x01', ArrowRight: '\x05' };

export const hasIpc = (): boolean => !!(globalThis as any).window?.bakery?.term;
let ipc: TermBackend | null = null;
// The preload's window.bakery.term. Every panel of the page shares the one listener the preload gives.
export function ipcBackend(): TermBackend {
  if (ipc) return ipc;
  const t = (window as any).bakery.term, data = new Set<(id: string, d: string) => void>(), exits = new Set<(id: string, c: number) => void>();
  let wired = false;
  const wire = () => {
    if (wired) return;
    wired = true;
    t.onData((id: string, d: string) => { for (const f of [...data]) f(id, d); });
    t.onExit((id: string, c: number) => { for (const f of [...exits]) f(id, c); });
  };
  return (ipc = {
    async open(id, o) {
      const r = await t.open(id, o);
      if (r && typeof r === 'object' && 'error' in r) throw new Error(String(r.error));
      return r && typeof r.fence === 'string' ? { fence: r.fence } : {};
    },
    write: (id, d) => { t.write(id, d); },
    resize: (id, c, r) => { t.resize(id, c, r); },
    kill: (id) => { t.kill(id); }, name: (id, n) => { t.name?.(id, n); },
    replay: async (id) => String((await t.replay(id)) ?? ''),
    onData: (cb) => { wire(); data.add(cb); return () => data.delete(cb); },
    onExit: (cb) => { wire(); exits.add(cb); return () => exits.delete(cb); },
  });
}

export const hasFar = (): boolean => !!(globalThis as any).window?.bakery?.farTerm;
const fars = new Map<string, TermBackend>();
// The shells of a space on another machine, through the desk (window.bakery.farTerm). One per space for the whole page.
export function farBackend(space: string): TermBackend {
  const had = fars.get(space);
  if (had) return had;
  const t = (window as any).bakery.farTerm(space), data = new Set<(id: string, d: string) => void>(), exits = new Set<(id: string, c: number) => void>(), aways = new Set<(id: string, w: string) => void>();
  t.onData((id: string, d: string) => { for (const f of [...data]) f(id, d); });
  t.onExit((id: string, c: number) => { for (const f of [...exits]) f(id, c); });
  t.onAway((id: string, w: string) => { for (const f of [...aways]) f(id, w); });
  const b: TermBackend = {
    async open(id, o) {
      const r = await t.open(id, o);
      if (r && typeof r === 'object' && 'error' in r) throw new Error(String(r.error));
      return { ...(r && typeof r.machine === 'string' && r.machine ? { machine: r.machine } : {}), ...(typeof r?.fence === 'string' ? { fence: r.fence } : {}) };
    },
    write: (id, d) => { t.write(id, d); },
    resize: (id, c, r) => { t.resize(id, c, r); },
    kill: (id) => { t.kill(id); },
    replay: async (id) => String((await t.replay(id)) ?? ''),
    onData: (cb) => { data.add(cb); return () => data.delete(cb); },
    onExit: (cb) => { exits.add(cb); return () => exits.delete(cb); },
    onAway: (cb) => { aways.add(cb); return () => aways.delete(cb); },
  };
  fars.set(space, b);
  return b;
}
// No shell at all: what a space of another machine gets where this page cannot reach that machine's.
export function noShell(why: string): TermBackend {
  return { open() { throw new Error(why); }, write() {}, resize() {}, kill() {}, onData: () => () => {}, onExit: () => () => {}, onAway: () => () => {} };
}

// What the web build and the smokes get. A line typed is answered by `run` (the shell's few commands); it is never a real shell.
// ponytail: line editing is typing and backspace only; arrows and the rest are ignored, a real shell is the app's.
export function demoBackend(run: (line: string) => string[] | 'clear'): TermBackend {
  const data = new Set<(id: string, d: string) => void>(), exits = new Set<(id: string, c: number) => void>(), bufs = new Map<string, string>();
  const emit = (id: string, text: string) => { const d = toB64(text); for (const f of [...data]) f(id, d); };
  return {
    open(id) { if (!bufs.has(id)) { bufs.set(id, ''); emit(id, '$ '); } },
    write(id, d) {
      if (!bufs.has(id) || d.startsWith('\x1b')) return;
      for (const ch of d) {
        const b = bufs.get(id)!;
        if (ch === '\r' || ch === '\n') {
          const line = b.trim();
          bufs.set(id, '');
          const r = line ? run(line) : [];
          emit(id, '\r\n' + (r === 'clear' ? CLEAR : r.map((l) => l + '\r\n').join('')) + '$ ');
        } else if (ch === '\x7f') { if (b) { bufs.set(id, b.slice(0, -1)); emit(id, '\b \b'); } }
        else if (ch >= ' ' && b.length < MAX_LINE) { bufs.set(id, b + ch); emit(id, ch); }
      }
    },
    resize() {},
    kill(id) { bufs.delete(id); },
    onData: (cb) => { data.add(cb); return () => data.delete(cb); },
    onExit: (cb) => { exits.add(cb); return () => exits.delete(cb); },
  };
}

// ---- saved state

export const termId = (key: string, id: string): string => `${key}:${id}`.replace(/[^\w:/.-]/g, '_').slice(0, 100);
function readAll(): Record<string, unknown> {
  try { const v = JSON.parse(localStorage.getItem(TERMS_KEY) ?? 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
}
function writeAll(all: Record<string, unknown>) { try { localStorage.setItem(TERMS_KEY, JSON.stringify(all)); } catch { /* the groups last until the page closes */ } }

// The terminals of a pane that is gone for good: their shells end and their state is forgotten. (mountTermPanel's dispose keeps both.)
export function closeTerms(key: string, backend: TermBackend) {
  const saved = readAll()[key];
  if (saved === undefined) return;
  for (const id of order(mergeTermState(saved))) { try { backend.kill(termId(key, id)); } catch { /* already gone */ } }
  writeAll(mergeSave(readAll(), {}, new Set([key])));   // read fresh: only this key goes
}
export const savedKeys = (): string[] => Object.keys(readAll());

// ---- xterm, loaded when the first terminal needs it

type X = { Terminal: any; FitAddon: any; SearchAddon: any; Unicode11Addon: any; WebLinksAddon: any; WebglAddon: any };   // ponytail: xterm's types are not loaded, the vendor d.ts is a module declaration
let xload: Promise<X | null> | null = null;
const face = (): string => getComputedStyle(document.documentElement).getPropertyValue('--k-term').trim();   // temple.css
const loadX = async (): Promise<X | null> => {
  try { await (document as any).fonts?.load?.(`20px ${face()}`); } catch { /* the next face of the list */ }   // the cell size is measured once, with the right font
  return (xload ??= loadParts());
};
const loadParts = async (): Promise<X | null> => {
  try {
    const [a, b, c, d, e] = await Promise.all(['xterm', 'addon-fit', 'addon-search', 'addon-unicode11', 'addon-web-links'].map((n) => import(`./vendor/xterm/${n}.js`)));
    const gl = await import('./vendor/xterm/addon-webgl.js').then((m) => m.WebglAddon, () => null);
    return { Terminal: a.Terminal, FitAddon: b.FitAddon, SearchAddon: c.SearchAddon, Unicode11Addon: d.Unicode11Addon, WebLinksAddon: e.WebLinksAddon, WebglAddon: gl };
  } catch { return null; }
};
// A real browser has layout; the stand-in DOM of the smokes does not, and gets the plain log.
const canXterm = () => typeof (globalThis as any).getComputedStyle === 'function' && typeof ResizeObserver === 'function';

// ---- icons

function pixels(w: number, hgt: number, rects: [number, number, number, number][]): Node {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  for (const [a, v] of Object.entries({ viewBox: `0 0 ${w} ${hgt}`, width: String(w * 2), height: String(hgt * 2), 'aria-hidden': 'true', 'shape-rendering': 'crispEdges' })) svg.setAttribute(a, v);
  for (const [x, y, rw, rh] of rects) {
    const r = document.createElementNS(ns, 'rect');
    for (const [a, v] of Object.entries({ x, y, width: rw, height: rh, fill: 'currentColor' })) r.setAttribute(a, String(v));
    svg.append(r);
  }
  return svg;
}
const trash = (): Node => pixels(7, 8, [[2, 0, 3, 1], [0, 1, 7, 1], [1, 3, 5, 1], [1, 4, 1, 3], [3, 4, 1, 3], [5, 4, 1, 3], [1, 7, 5, 1]]);

// ---- the panel

export interface TermOpts {
  key: string; backend: TermBackend; cwd: string;
  where?: string;                       // the name of the machine the shells run on, shown in the header; none: this Mac, in a space of this Mac
  name?: string; run?: string;          // a profile: what its first terminal is called, and the command typed into it once
  onName?(name: string): void;          // the name of the terminal in front changed: the pane takes it as its name
  onAgentSend?(text: string): void;     // reserved: text for the agent this panel is attached to (nothing in the panel sends yet)
}
interface Sink { write(b: Uint8Array, kept?: boolean): void; focus(): void; clear(): void; dispose(): void; size(): [number, number]; fit(): void; open?(): void }   // open: xterm only, once its view is in the page
interface TV {
  id: string; bid: string; cell: HTMLElement; view: HTMLElement; nameEl: HTMLElement; strip: HTMLElement;
  sink?: Sink; search?: any; find?: HTMLElement; opened: boolean; live: boolean; hold: boolean; dead: boolean;
  code?: number; busy: boolean; timer?: ReturnType<typeof setTimeout>; ro?: ResizeObserver;
  away?: HTMLElement; again?(): void;   // the row that says its machine does not answer, and what Try again does
  mach: HTMLElement;                    // the machine's name in its strip
}
const GLYPH: Record<string, string> = { busy: '\u25D0', ok: '\u25A0', fail: '\u2717' };

// One thing the pane can do, as a row of ⋯ (its data-k is m-<id>).
export interface PaneAct { id: string; label: string; act(): void }

export function mountTermPanel(host: HTMLElement, opts: TermOpts): { dispose(): void; focus(): void; tools(nodes: Node[], rows?: { layout: PaneAct[]; link: PaneAct[] }): void } {
  const { key, backend, cwd } = opts;
  const fences = new Map<string, string>();   // how each shell was started: in its space's fence or not
  let where = opts.where ?? '';   // what the header names: the space's word first, then the backend's own answer
  const all0 = readAll(), had = all0[key] !== undefined;
  const s: TermState = mergeTermState(all0[key]);
  const views = new Map<string, TV>(), byBid = new Map<string, TV>();
  if (!had && opts.name) rename(s, order(s)[0]!, opts.name);
  // A profile's command is typed once, when the shell has printed its prompt and gone quiet; typed earlier it would show twice.
  let firstRun = opts.run ?? '', quiet: ReturnType<typeof setTimeout> | undefined;
  const typeRun = (bid: string) => { clearTimeout(quiet); quiet = setTimeout(() => { const line = firstRun; firstRun = ''; if (line && !gone) backend.write(bid, line + '\r'); }, 300); };
  let gone = false, menuOn = false, menuK = '', renaming = false, reported = '\u0000', bodySig = '', listSig = '', wantFocus = false;
  let tail: Node[] = [], paneRows: { layout: PaneAct[]; link: PaneAct[] } = { layout: [], link: [] };   // the pane's close, at the right end of the header; its rows in ⋯

  const root = h('div', { class: 'tp', 'data-tp-root': key });
  const head = h('div', { class: 'tp-head' }), body = h('div', { class: 'tp-body' }), list = h('div', { class: 'tp-list', hidden: '' });
  const menu = h('div', { class: 'tp-menu', role: 'menu', hidden: '' });
  root.append(head, h('div', { class: 'tp-main' }, body, list), menu);
  host.append(root);

  const save = () => writeAll(mergeSave(readAll(), { [key]: JSON.parse(JSON.stringify(s)) }, new Set([key])));   // other windows save their own keys: read fresh, replace only this one
  const stateOf = (tv: TV) => (tv.code === undefined ? (tv.busy ? 'busy' : '') : tv.code === 0 ? 'ok' : 'fail');
  const nm = (id: string) => nameOf(s, id);

  // ---- one terminal

  function feedLog(log: HTMLElement, st: { buf: string; dec: TextDecoder }, bytes: Uint8Array) {   // the plain log: lines as they complete
    let text = st.buf + st.dec.decode(bytes, { stream: true });
    const i = text.lastIndexOf(CLEAR);
    if (i >= 0) { log.replaceChildren(); text = text.slice(i + CLEAR.length); }
    const parts = text.split('\n');
    st.buf = parts.pop() ?? '';
    for (const p of parts) {
      const line = p.replace(/\r/g, '');
      if (/^\$\s*$/.test(line)) continue;
      log.append(h('div', { class: line.startsWith('$ ') ? 'in' : 'out' }, line));
    }
    while (log.childElementCount > MAX_LOG) log.firstElementChild?.remove();
    log.scrollTop = log.scrollHeight;
  }
  function plainSink(tv: TV): Sink {
    const log = h('div', { class: 'tlog', 'data-tp': tv.id, 'aria-live': 'polite' });
    const inp = h('input', { class: 'tin', 'data-k': `tin-${tv.id}`, 'aria-label': 'Terminal input', autocomplete: 'off', spellcheck: 'false' });
    const form = h('form', { class: 'tprompt' }, h('span', {}, '$'), inp);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const line = inp.value;
      inp.value = '';
      if (!tv.dead && tv.code === undefined) backend.write(tv.bid, line + '\r');
    });
    tv.view.replaceChildren(h('div', { class: 'term' }, log, form));
    const st = { buf: '', dec: new TextDecoder() };
    return { write: (b) => feedLog(log, st, b), focus: () => inp.focus({ preventScroll: true }), clear: () => log.replaceChildren(), dispose() {}, size: () => [80, 24], fit() {} };
  }
  function xtermSink(tv: TV, X: X): Sink {
    const pixel = document.documentElement.dataset.text === 'pixel';   // read when a terminal opens
    const term = new X.Terminal({ fontFamily: face(), fontSize: pixel ? 20 : 13, lineHeight: pixel ? 1 : 1.2, cursorBlink: !still(), allowProposedApi: true, scrollback: 10000, theme: THEME });
    const fit = new X.FitAddon(), search = new X.SearchAddon(), blink = () => { term.options.cursorBlink = !still(); };   // a blinking cursor is a timer: none while still
    stillQuery.addEventListener('change', blink);
    term.loadAddon(fit);
    let old = 0;   // kept output being drawn again: what it asked was answered long ago, and another answer would be typed into the prompt
    term.onData((d: string) => { if (!tv.dead && tv.code === undefined && !(old && isReply(d))) backend.write(tv.bid, d); });
    term.onResize(({ cols, rows }: { cols: number; rows: number }) => { if (tv.live && !tv.dead) backend.resize(tv.bid, cols, rows); });
    tv.search = search;
    let off = false;
    return {
      write: (b, kept) => { if (!kept) return term.write(b); old++; term.write(b, () => { old--; }); },
      focus: () => term.focus(),
      clear: () => term.clear(),
      size: () => [term.cols, term.rows],
      fit() { if (!off) try { fit.fit(); } catch { /* not laid out yet */ } },
      dispose() { off = true; stillQuery.removeEventListener('change', blink); try { term.dispose(); } catch { /* already gone */ } },
      open() {
        term.open(tv.view);
        term.loadAddon(search);
        term.loadAddon(new X.Unicode11Addon()); term.unicode.activeVersion = '11';
        term.loadAddon(new X.WebLinksAddon((ev: MouseEvent, uri: string) => { if (ev.metaKey) window.open(uri, '_blank', 'noopener'); }));
        if (X.WebglAddon) try { const gl = new X.WebglAddon(); gl.onContextLoss(() => gl.dispose()); term.loadAddon(gl); } catch { /* the DOM renderer stays */ }
      },
    };
  }

  // the first time the view is in the page: xterm opens in it and it is fitted; a failure turns it into the plain log
  function openView(tv: TV) {
    if (!tv.sink || tv.opened || !tv.cell.isConnected) return;
    tv.opened = true;
    if (!tv.sink.open) return;
    try { tv.sink.open(); } catch { tv.sink.dispose(); tv.search = undefined; tv.sink = plainSink(tv); return; }
    tv.ro = new ResizeObserver(() => tv.sink?.fit());
    tv.ro.observe(tv.view);
    tv.sink.fit();
    pushSize(tv);
  }
  function pushSize(tv: TV) { if (tv.live && tv.sink) { const [c, r] = tv.sink.size(); backend.resize(tv.bid, c, r); } }   // a shell that was there before may have another size

  function paintGlyph(tv: TV) {
    const g = list.querySelector(`[data-term="${tv.id}"] .tp-gl`), v = stateOf(tv);
    if (g) { g.textContent = GLYPH[v] ?? ''; g.setAttribute('data-st', v); }
  }
  function onOut(tv: TV, d: string) {
    if (tv.hold || tv.dead) return;
    const b = fromB64(d);
    if (!b.length) return;
    tv.sink?.write(b);
    tv.busy = true;
    paintGlyph(tv);
    clearTimeout(tv.timer);
    tv.timer = setTimeout(() => { tv.busy = false; paintGlyph(tv); }, BUSY_MS);
  }
  const offData = backend.onData((id, d) => { const tv = byBid.get(id); if (tv) { onOut(tv, d); if (firstRun) typeRun(id); } });
  const offExit = backend.onExit((id, code) => { const tv = byBid.get(id); if (tv && !tv.dead) { tv.code = code; tv.busy = false; paintGlyph(tv); awayOff(tv); } });
  const offAway = backend.onAway?.((id, why) => { const tv = byBid.get(id); if (tv && !tv.dead) { if (why) awayOn(tv, why); else awayOff(tv); } }) ?? (() => {});
  // Another machine's shell that cannot be reached now: it is still there. A row over the terminal says so, and Try again attaches once more.
  function awayOn(tv: TV, why: string) {
    if (!tv.away) {
      const b = h('button', { class: 'k-btn sm', 'data-k': 'tp-again', title: 'Try again' }, 'Try again');
      b.addEventListener('click', () => { tv.again?.(); });
      tv.away = h('div', { class: 'tp-away', role: 'status', 'data-away': tv.id }, h('span', { class: 'tp-aw' }, ''), b);
      tv.cell.append(tv.away);
    }
    tv.away.querySelector('.tp-aw')!.textContent = why;
    tv.away.hidden = false;
  }
  function awayOff(tv: TV) { if (tv.away) tv.away.hidden = true; }

  // The terminal's view and its shell. restore: it was there before this panel mounted, so what the shell printed meanwhile is replayed.
  function start(id: string, restore: boolean): TV {
    const nameEl = h('b', { class: 'tp-cn' }), view = h('div', { class: 'tp-view' }), mach = h('span', { class: 'tp-m' });
    const strip = h('div', { class: 'tp-strip' }, nameEl, mach);   // shown only while the group holds two or more terminals
    const cell = h('div', { class: 'tp-cell', 'data-cell': id }, strip, view);
    const tv: TV = { id, bid: termId(key, id), cell, view, nameEl, strip, mach, opened: false, live: false, hold: false, dead: false, busy: false };
    views.set(id, tv); byBid.set(tv.bid, tv);
    cell.addEventListener('focusin', () => select(id));
    cell.addEventListener('pointerdown', () => select(id), true);
    // again: Try again, after its machine did not answer. What the terminal shows then is drawn anew from what the shell shows.
    const go = (again = false) => {
      if (tv.dead || !tv.sink) return;
      openView(tv);
      const [cols, rows] = tv.sink.size();
      const failed = (e: unknown) => {
        const why = e instanceof Error ? e.message : String(e);
        if (backend.onAway) { tv.live = false; awayOn(tv, why); return; }   // another machine's: its shell may well be there still
        tv.code = 127; paintGlyph(tv);
        tv.sink?.write(new TextEncoder().encode(`\r\n\x1b[31m${why}\x1b[0m\r\n`));
      };
      try {
        const r = backend.open(tv.bid, { cwd, cols, rows, shell: SHELLS[s.profile[id] ?? s.def], name: nm(id) });
        tv.live = true;
        pushSize(tv);
        if ((restore || again) && backend.replay) {
          tv.hold = true;
          Promise.resolve(r).then(() => backend.replay!(tv.bid)).then((d) => {
            tv.hold = false; awayOff(tv);
            const b = fromB64(d);
            if (b.length && !tv.dead) { if (again) tv.sink?.write(new TextEncoder().encode('\x1bc')); tv.sink?.write(b, true); }
          }, (e) => { tv.hold = false; failed(e); });
        } else Promise.resolve(r).then(() => awayOff(tv), failed);
        Promise.resolve(r).then((v) => { if (v && typeof v === 'object' && v.machine && v.machine !== where) { where = v.machine; render(); } if (v && typeof v === 'object' && v.fence && fences.get(id) !== v.fence) { fences.set(id, v.fence); render(); } }, () => { /* told above */ });
      } catch (e) { failed(e); }
    };
    tv.again = () => go(true);
    if (!canXterm()) { tv.sink = plainSink(tv); go(); return tv; }
    loadX().then((X) => {
      if (tv.dead) return;
      try { tv.sink = X ? xtermSink(tv, X) : plainSink(tv); } catch { tv.sink = plainSink(tv); }
      go();
      if (wantFocus && tv.cell.isConnected && s.active === id) { wantFocus = false; tv.sink?.focus(); }   // only when asked: a restored panel never takes the keyboard
    });
    return tv;
  }

  function drop(id: string) {   // the view of a terminal goes; its shell ends
    const tv = views.get(id);
    if (!tv) return;
    tv.dead = true;
    clearTimeout(tv.timer); tv.ro?.disconnect();
    tv.sink?.dispose();
    tv.cell.remove();
    views.delete(id); byBid.delete(tv.bid);
  }

  // ---- what the buttons do

  function select(id: string) {
    if (s.active === id || !setActive(s, id)) return;
    save(); render();
  }
  function focusIt() { const tv = views.get(s.active); if (tv?.sink) tv.sink.focus(); else wantFocus = true; }   // xterm still loading: it takes the keyboard once it is there
  function make(id: string) { start(id, false); }
  function newT(profile?: string) {
    if (profile && PROFILES.includes(profile)) s.def = profile;
    make(newTerm(s, profile));
    save(); render(); focusIt();
  }
  function splitT(id: string) { const n = split(s, id); if (!n) return; make(n); save(); render(); focusIt(); }
  function unsplitT(id: string) { if (unsplit(s, id)) { save(); render(); focusIt(); } }
  function killT(id: string) {
    const tv = views.get(id);
    if (!tv) return;
    backend.kill(tv.bid);
    kill(s, id);
    drop(id);
    if (!order(s).length) make(newTerm(s));
    save(); render(); focusIt();
  }
  function clearT(id: string) { views.get(id)?.sink?.clear(); }

  // ---- popups: profiles, the commands, a terminal's right-click, colours

  function closeMenu() { if (!menuOn) return; menuOn = false; menu.hidden = true; menu.replaceChildren(); }
  type Item = { label: string; mark?: string; swatch?: string; key?: string; k: string; act(): void };
  function popup(k: string, at: HTMLElement | { x: number; y: number }, items: (Item | '-')[], grid = false) {
    const r = root.getBoundingClientRect();
    const [x, y] = 'x' in at ? [at.x, at.y] : (() => { const b = at.getBoundingClientRect(); return [b.right, b.bottom]; })();
    menu.replaceChildren(...items.filter((it, i) => it !== '-' || (i > 0 && items[i - 1] !== '-' && i < items.length - 1)).map((it) => {
      if (it === '-') return h('div', { class: 'tp-ln', role: 'separator' });
      const b = h('button', { role: 'menuitem', 'data-k': it.k, class: it.swatch ? 'sw' : '', title: it.label, ...(it.swatch ? { style: `background:${it.swatch}` } : {}) }, ...(it.swatch ? [] : [h('i', {}, it.mark ?? ''), it.label, ...(it.key ? [h('kbd', {}, it.key)] : [])]));
      b.addEventListener('click', () => { closeMenu(); it.act(); });
      return b;
    }));
    menu.classList.toggle('grid', grid);
    menu.style.left = `${Math.max(0, Math.round(x - r.left - (grid ? 0 : 150)))}px`;
    menu.style.top = `${Math.max(0, Math.round(y - r.top + 2))}px`;
    menu.hidden = false; menuOn = true; menuK = k;
    menu.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  function colourMenu(id: string, at: HTMLElement | { x: number; y: number }) {
    popup('', at, [{ label: 'None', k: 'tp-c-none', mark: '\u2717', act: () => { setColor(s, id, ''); save(); render(); } },
      ...COLORS.map((c) => ({ label: c, swatch: c, k: `tp-c-${c.slice(1)}`, act: () => { setColor(s, id, c); save(); render(); } }))], true);
  }
  function profilesMenu(at: HTMLElement | { x: number; y: number }) {
    popup('tp-profiles', at, PROFILES.map((p) => ({ label: p, k: `tp-p-${p}`, mark: p === s.def ? '\u2713' : '', act: () => newT(p) })));
  }
  const pane = (l: PaneAct[]): Item[] => l.map((a) => ({ label: a.label, k: `m-${a.id}`, act: a.act }));
  function moreMenu(at: HTMLElement | { x: number; y: number }, id: string, row = false) {
    const multi = (groupOf(s, id)?.terms.length ?? 0) > 1;
    popup(row ? '' : 'tp-more', at, row
      ? [{ label: 'Split', k: 'tp-m-split', act: () => splitT(id) }, ...(multi ? [{ label: 'Unsplit', k: 'tp-m-unsplit', act: () => unsplitT(id) }] : []),
        { label: 'Rename', k: 'tp-m-rename', act: () => startRename(id) }, { label: 'Colour', k: 'tp-m-colour', act: () => colourMenu(id, at) }, { label: 'Kill', k: 'tp-m-kill', act: () => killT(id) }]
      : [{ label: 'New with\u2026', k: 'tp-m-new-with', act: () => profilesMenu(at) }, { label: 'Split', k: 'tp-m-split', key: '\u2318\\', act: () => splitT(id) }, ...pane(paneRows.layout), '-',
        { label: 'Rename', k: 'tp-m-rename', act: () => startRename(id) }, { label: 'Colour', k: 'tp-m-colour', act: () => colourMenu(id, at) },
        { label: 'Clear', k: 'tp-m-clear', key: '\u2318K', act: () => { clearT(id); focusIt(); } }, { label: 'Find', k: 'tp-m-find', key: '\u2318F', act: () => openFind(id) }, '-',
        ...pane(paneRows.link), { label: 'Kill', k: 'tp-m-kill', act: () => killT(id) }]);
  }

  // ---- rename: the name chip of the header turns into an input
  function startRename(id: string) {
    select(id);
    const chip = head.querySelector<HTMLElement>('.tp-name');
    if (!chip) return;
    renaming = true;
    const inp = h('input', { class: 'tp-ren', 'data-k': 'tp-rename', 'aria-label': 'Name', maxlength: '40', spellcheck: 'false' });
    inp.value = s.names[id] ?? '';
    let done = false;
    const end = (commit: boolean) => {
      if (done) return;
      done = true; renaming = false;
      if (commit) { rename(s, id, inp.value); save(); backend.name?.(termId(opts.key, id), nm(id)); }
      render(); focusIt();
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } });
    inp.addEventListener('blur', () => end(true));
    chip.replaceChildren(inp);
    inp.focus({ preventScroll: true });
  }

  // ---- find (xterm only): a small row over the terminal
  function openFind(id: string) {
    const tv = views.get(id);
    if (!tv?.search) return;
    if (!tv.find) {
      const opt = { regex: false, caseSensitive: false, wholeWord: false };
      const inp = h('input', { class: 'tp-fi', 'data-k': 'tp-find', 'aria-label': 'Find', spellcheck: 'false' });
      const run = (back: boolean, inc = false) => {
        const o = { ...opt, incremental: inc, decorations: { matchBackground: '#555555', matchOverviewRuler: '#FFFF55', activeMatchBackground: '#AA5500', activeMatchColorOverviewRuler: '#FF5555' } };
        if (!inp.value) { tv.search.clearDecorations?.(); return; }
        try { back ? tv.search.findPrevious(inp.value, o) : tv.search.findNext(inp.value, o); } catch { /* a bad pattern finds nothing */ }
      };
      const tog = (k: keyof typeof opt, label: string, tip: string) => {
        const b = h('button', { class: 'cb-i sm', 'aria-pressed': 'false', 'data-k': `tp-f-${k}`, title: tip, 'aria-label': tip }, label);
        b.addEventListener('click', () => { opt[k] = !opt[k]; b.setAttribute('aria-pressed', String(opt[k])); run(false, true); });
        return b;
      };
      const btn = (label: string, tip: string, f: () => void) => { const b = h('button', { class: 'cb-i sm', title: tip, 'aria-label': tip }, label); b.addEventListener('click', f); return b; };
      const close = () => { tv.find!.hidden = true; tv.search.clearDecorations?.(); tv.sink?.focus(); };
      inp.addEventListener('input', () => run(false, true));
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); run(e.shiftKey); } else if (e.key === 'Escape') { e.preventDefault(); close(); }
      });
      tv.find = h('div', { class: 'tp-find', 'data-find': id }, inp, tog('regex', '.*', 'Regular expression'), tog('caseSensitive', 'Aa', 'Match case'), tog('wholeWord', 'ab', 'Whole word'),
        btn('\u2191', 'Previous', () => run(true)), btn('\u2193', 'Next', () => run(false)), btn('\u2715', 'Close', close));
      tv.cell.append(tv.find);
    }
    tv.find.hidden = false;
    tv.find.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }

  // ---- drawing: the header, the tab list, the body. Each is drawn again only when what it shows changed.

  function renderHead() {
    if (renaming) return;
    const id = s.active, col = s.colors[id];
    const ib = (k: string, tip: string, label: string, kid: Node | string, f: (b: HTMLElement) => void, extra: Record<string, string> = {}) => {
      const b = h('button', { class: 'cb-i sm', 'data-k': k, title: tip, 'aria-label': label, ...extra }, kid);
      b.addEventListener('click', () => f(b));
      return b;
    };
    // the icon (in the terminal's colour), then its name: the tooltip is the full cwd, a double-click renames
    const chip = h('span', { class: 'tp-name', 'data-k': 'tp-name', title: cwd }, h('i', { class: 'tp-sw', style: `color:${col ?? '#55FF55'}` }), h('b', { class: 'nm' }, nm(id)));
    chip.addEventListener('dblclick', () => startRename(id));
    head.replaceChildren(chip, ...(where ? [h('span', { class: 'tp-mach', 'data-k': 'tp-mach', title: where }, where)] : []), ...[shellFence(fences.get(id) ?? '')].filter((x) => x !== null), h('span', { class: 'tp-gap' }),
      ib('tp-new', 'New terminal \u2303\u21E7`', 'New terminal', '\uFF0B', () => newT()),
      ib('tp-more', 'More', 'More', '\u22EF', (b) => (menuOn && menuK === 'tp-more' ? closeMenu() : moreMenu(b, s.active)), { 'aria-haspopup': 'menu' }),
      ...tail);
  }

  // rows: dragged to reorder (an edge of a row) or to join (the middle of a row of another group)
  let dnd: { id: string; x: number; y: number; on: boolean } | null = null, justDragged = false;
  const rowAt = (y: number) => { for (const r of list.querySelectorAll<HTMLElement>('.tp-row')) { const b = r.getBoundingClientRect(); if (b.height > 0 && y >= b.top && y < b.top + b.height) return { r, f: (y - b.top) / b.height }; } return null; };
  function paintDrop(t: { r: HTMLElement; f: number } | null) {
    for (const r of list.querySelectorAll('.tp-row')) { r.classList.remove('d-join', 'd-up', 'd-down'); }
    if (t) t.r.classList.add(t.f < 0.25 ? 'd-up' : t.f > 0.75 ? 'd-down' : 'd-join');
  }
  function dropRow(e: PointerEvent, id: string) {
    const t = rowAt(e.clientY);
    if (!t) return;
    const tid = t.r.dataset.term!, g = groupOf(s, tid);
    if (!tid || tid === id || !g) return;
    if (t.f >= 0.25 && t.f <= 0.75) { if (!join(s, id, g.id)) return; }
    else {
      const rest = order(s).filter((x) => x !== id), i = rest.indexOf(tid);
      move(s, id, t.f < 0.25 ? i : i + 1);
    }
    save(); render();
  }
  function rowEl(id: string): HTMLElement {
    const tv = views.get(id), col = s.colors[id], v = tv ? stateOf(tv) : '';
    const main = h('button', { class: 'tp-rm', 'data-k': `tp-r-${id}`, title: nm(id) }, h('i', { class: 'tp-ic', style: `color:${col ?? '#55FF55'}` }, '>_'), h('span', { class: 'tp-rn' }, nm(id)));
    main.addEventListener('click', () => { if (justDragged) { justDragged = false; return; } select(id); focusIt(); });
    const gl = h('span', { class: 'tp-gl', 'data-st': v }, GLYPH[v] ?? '');
    const act = (k: string, tip: string, kid: Node | string, f: () => void) => { const b = h('button', { class: 'tp-rb', 'data-k': `${k}-${id}`, title: tip, 'aria-label': tip }, kid); b.addEventListener('click', (e) => { e.stopPropagation(); f(); }); return b; };
    const row = h('div', { class: `tp-row${id === s.active ? ' on' : ''}`, 'data-term': id }, main, gl, act('tp-rs', 'Split', '\u21E5', () => splitT(id)), act('tp-rk', 'Kill', trash(), () => killT(id)));
    row.addEventListener('contextmenu', (e) => { e.preventDefault(); moreMenu({ x: e.clientX, y: e.clientY }, id, true); });
    row.addEventListener('pointerdown', (e) => { if (e.button || (e.target as Element).closest('.tp-rb')) return; dnd = { id, x: e.clientX, y: e.clientY, on: false }; });
    row.addEventListener('pointermove', (e) => {
      if (dnd?.id !== id) return;
      if (!dnd.on && Math.abs(e.clientX - dnd.x) + Math.abs(e.clientY - dnd.y) > 4) { dnd.on = true; row.setPointerCapture(e.pointerId); }
      if (dnd.on) paintDrop(rowAt(e.clientY));
    });
    row.addEventListener('pointercancel', () => { dnd = null; paintDrop(null); });
    row.addEventListener('pointerup', (e) => {
      if (dnd?.id !== id) return;
      const was = dnd.on;
      dnd = null; paintDrop(null);
      if (was) { justDragged = true; setTimeout(() => { justDragged = false; }, 0); dropRow(e, id); }
    });
    return row;
  }
  function renderList() {
    const ids = order(s);
    list.hidden = ids.length < 2;
    const sig = JSON.stringify([s.groups.map((g) => g.terms), s.active, s.names, s.colors]);
    if (sig === listSig) return;
    listSig = sig;
    const a = document.activeElement as HTMLElement | null, had = list.contains(a) ? a?.dataset.k : '';
    list.replaceChildren(...s.groups.map((g) => h('div', { class: `tp-grp${g.terms.length > 1 ? ' multi' : ''}`, 'data-grp': g.id }, ...g.terms.map(rowEl))));
    if (had) list.querySelector<HTMLElement>(`[data-k="${had}"]`)?.focus({ preventScroll: true });
  }
  function renderBody() {
    const g = groupOf(s, s.active);
    const sig = JSON.stringify([g?.id, g?.terms]);
    for (const [id, tv] of views) tv.cell.classList.toggle('on', id === s.active);
    for (const [id, tv] of views) { tv.nameEl.textContent = nm(id); tv.mach.textContent = where; tv.mach.hidden = !where; tv.strip.hidden = (g?.terms.length ?? 0) < 2; tv.cell.classList.toggle('lone', (g?.terms.length ?? 0) < 2); }
    if (g && sig !== bodySig) {
      bodySig = sig;
      const kids: Node[] = [];
      g.terms.forEach((id, i) => {
        const tv = views.get(id);
        if (!tv) return;
        if (i) kids.push(divider(g.id, i - 1));
        kids.push(tv.cell);
      });
      body.replaceChildren(...kids);
      for (const id of g.terms) openView(views.get(id)!);
    }
    if (g) g.terms.forEach((id, i) => { const tv = views.get(id); if (tv) tv.cell.style.flexGrow = String(g.sizes[i]); });
  }
  function divider(gid: string, i: number): HTMLElement {
    const d = h('div', { class: 'tp-div', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Resize terminals', 'data-div': `${gid}-${i}` });
    let on: { x: number; a: number; b: number; w: number } | null = null;
    const g = () => s.groups.find((x) => x.id === gid);
    d.addEventListener('pointerdown', (e) => {
      const q = g(), w = body.getBoundingClientRect().width;
      if (!q || e.button) return;
      on = { x: e.clientX, a: q.sizes[i]!, b: q.sizes[i + 1]!, w }; d.setPointerCapture(e.pointerId); e.preventDefault();
    });
    d.addEventListener('pointermove', (e) => {
      const q = g();
      if (!on || !q || on.w <= 0) return;
      const sum = on.a + on.b, a = Math.min(sum - 0.05, Math.max(0.05, on.a + (e.clientX - on.x) / on.w));
      q.sizes[i] = a; q.sizes[i + 1] = sum - a;
      q.terms.forEach((id, k) => { const tv = views.get(id); if (tv) tv.cell.style.flexGrow = String(q.sizes[k]); });
    });
    const end = () => { if (on) { on = null; const q = g(); if (q) setSizes(s, gid, q.sizes); save(); } };
    d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
    d.addEventListener('dblclick', () => { const q = g(); if (q) { setSizes(s, gid, q.terms.map(() => 1)); save(); renderBody(); } });
    return d;
  }
  function render() {
    renderHead(); renderList(); renderBody();
    const name = nm(s.active);
    if (name !== reported) { reported = name; opts.onName?.(name); }
  }

  // ---- keys: only these; everything else goes to the shell
  const keys = (e: KeyboardEvent) => {
    const t = e.target as Element | null;
    if (e.key === 'Escape' && menuOn) { e.preventDefault(); e.stopPropagation(); closeMenu(); return; }
    if (menuOn && t && menu.contains(t) && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {   // the menu, from the keyboard
      const all = [...menu.querySelectorAll<HTMLElement>('button')], i = all.indexOf(t as HTMLElement);
      all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus({ preventScroll: true });
      e.preventDefault(); e.stopPropagation(); return;
    }
    const mod = e.metaKey, plain = mod && !e.altKey && !e.shiftKey;
    let did = true;
    if (e.ctrlKey && e.shiftKey && e.code === 'Backquote') newT();
    else if (plain && e.key === '\\') splitT(s.active);
    else if (plain && e.key.toLowerCase() === 'k') { clearT(s.active); }
    else if (plain && e.key.toLowerCase() === 'f') { if (views.get(s.active)?.search) openFind(s.active); else did = false; }
    else if (mod && e.key === 'Backspace' && !e.altKey && list.contains(t)) { const id = t?.closest<HTMLElement>('[data-term]')?.dataset.term; if (id) { killT(id); list.querySelector<HTMLElement>('.tp-row.on .tp-rm')?.focus({ preventScroll: true }); } else did = false; }
    else if (plain && LINE_KEYS[e.key] && t?.closest('.tp-view')) { const tv = views.get(s.active); if (tv && !tv.dead && tv.code === undefined) backend.write(tv.bid, LINE_KEYS[e.key]!); }
    else if (mod && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { if (e.key === 'ArrowLeft' ? focusPrev(s) : focusNext(s)) { save(); render(); focusIt(); } }
    else if (mod && e.shiftKey && !e.altKey && (e.code === 'BracketRight' || e.code === 'BracketLeft')) { if (e.code === 'BracketRight' ? groupNext(s) : groupPrev(s)) { save(); render(); focusIt(); } }
    else did = false;
    if (did) { e.preventDefault(); e.stopPropagation(); }
  };
  root.addEventListener('keydown', keys, true);   // xterm stops every key it sends to the shell (Escape too), so the desk never sees it
  const outside = (e: Event) => { const t = e.target as Element | null; if (menuOn && t && !menu.contains(t) && !t.closest?.('[data-k="tp-more"]')) closeMenu(); };
  document.addEventListener('pointerdown', outside, true);

  // ---- mount: every terminal of the saved state gets its view and reattaches to its shell
  for (const id of order(s)) start(id, had);
  save();
  render();

  return {
    focus: focusIt,
    tools(nodes, rows) { tail = nodes; if (rows) paneRows = rows; renderHead(); },
    dispose() {
      if (gone) return;
      gone = true;
      offData(); offExit(); offAway();
      document.removeEventListener('pointerdown', outside, true);
      for (const id of [...views.keys()]) drop(id);
      root.remove();
    },
  };
}
