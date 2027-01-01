// The space panel: one space at a time, as tabs of split panes. A desk item of the window manager (registry id 'space',
// kind 'panel'): the shell makes the window, its frame and its motion, and hands this module the title bar and the body.
//
// Interface (wave 2 fills the body behind it and keeps these signatures):
//   PanelApi   what the shell gives the panel
//   Panel      what the panel gives back
//   createPanel(bar, body, api): Panel
//     bar:  the window's title bar (class "bar sp-bar"). The panel fills it with the tab row and its controls. A press on a part
//           of it that is not a button drags the window, a double-click there fills the desk: the shell does both.
//     body: the window's body. The panel fills it with the active tab's tree of panes (and the Files or Changes drawer).
// State it owns: which space it holds, and the SpaceView of every space (tabs, trees, focus, zoom, drawer), saved under
// SPACES_KEY (panes-core.ts) with a tolerant merge. The shell owns the frame, open or put away, and the motion.
// Closing a pane, a tab or the panel never ends an agent: only the store's stopAgent, deleteSession and deleteSpace do.
// The shell puts the panel away on Escape inside it: a menu or a confirm in the panel that takes Escape calls preventDefault.
// One header row (28 px) for every pane: an agent pane's is its identity (agent-pane.ts) and menu, a file or diff pane's is its icon and name, a
// terminal pane's is the terminal panel's own (term-panel.ts takes the pane's controls at its right end). Every bar ends in ⋯ and ✕: ⋯ holds where
// the pane lies (split side by side or stacked, expand, its own tab), after the pane's own items. The bar itself is the drag handle, on any part that is
// not a control; a double-click there expands or restores. A terminal names the machine its shells run on, by name, when it is not this Mac; a path never is.
// The last pane of a layout closing leaves it empty: four big buttons (Agent, Terminal, Files, Changes) in the middle. An empty tab holds the
// placeholder leaf EMPTY and no pane; it is saved, but a saved view with no pane comes back as the default tree (panes-core's tolerant merge).
// Docked (opts.docked, the project window): the panel is a pane tree and nothing else. Its bar stays empty (no `_`, no tab strip, no Files /
// Changes toggles, no `+`: the shell has them and calls drawer(), side(), layouts(), layout(), add()), the drawer renders into opts.drawer, and
// every tab is a named layout of the project (bakery.layouts.v1): a layout whose last pane closes comes back as the default tree.
// The side at the right edge (live only): the pictures of a chat, papers and web pages, a tab each, while chats and terminals stay in the tree. It never takes room from
// the chat it was opened for: it lies over the panes at the right of that chat, or takes the room beside it when there are none (panes-core.ts, sideLay). Only bring() opens in it.
// A space deleted from the store: state() sees it gone, holds no space and calls api.away().
import { h } from './tiles.ts';
import { agentPane, guardOf, hasDraft, isLive, runtimes } from './agent-pane.ts';
import type { AgentPane } from './agent-pane.ts';
import { gitDiff, gitDrawer } from './git-view.ts';
import type { GitPiece } from './git-view.ts';
import { markEl } from './marks.ts';
import { sealed } from './rich.ts';
import { picMenus, withBar } from './pic-bar.ts';
import { bake, hasBake, sideArt } from './bake-icons.ts';
import { closeMenus, openMenu as showMenu } from './menu.ts';
import type { Menu, Part, Row } from './menu.ts';
import { editPane, findPane, isMedia, mediaPane } from './edit-pane.ts';
import { dragFile } from './file-drag.ts';
import type { Piece } from './edit-pane.ts';
import { agentOptions, optionsOn, rename } from './options.ts';
import { runPane } from './run-pane.ts';
import { fencePane } from './fence.ts';
import { webPane } from './web-pane.ts';
import { docPane, paperOf, paperTitle } from './doc-pane.ts';
import type { Paper } from './panes-core.ts';
import { picsPane } from './pics-pane.ts';
import type { PicsPiece } from './pics-pane.ts';
import { given } from './rich.ts';
import { servicesPane } from './services-pane.ts';
import { labPane } from './lab-pane.ts';
import { post } from './live-bridge.ts';
import { blank } from './live.ts';
import { newChat } from './new-chat.ts';
import { noLoad } from './el.ts';
import { rove, toggleBar } from './kit.ts';
import { ago } from './units.ts';
import { LAYOUTS_KEY, SPACES_KEY, addLayoutName, addTab, agentTab, baseName, SIDE_MIN, bring, closeTab, codeOf, dirName, dock, docIn, dropPane, dropSide, ensureLayouts, fileRows, fileTree, fresh, hunkLines, isPaper, layoutNames, mergeSave, mergeViews, nextId, openPane, paneIds, paneName, pending, picsIn, reopen, resetLayout, snapshot, saveLayoutAs as saveLayout, setRatio, sideCovers, sideLay, splitAt, splitPane, tabAgent, tabOf, tabTitle, termRun, termTab } from './panes-core.ts';
import type { Place } from './paper-place.ts';
import type { Closed, Drop, FNode, Pane, PaneKind, SpaceView, Tab, Tree, Views } from './panes-core.ts';
import { run as act } from './actions.ts';
import { addAgent, deleteSpace, markOf, setHunk, setOpens } from './store.ts';
import { closeTerms, demoBackend, farBackend, hasFar, hasIpc, ipcBackend, mountTermPanel, noShell, savedKeys } from './term-panel.ts';
import type { PaneAct, TermBackend } from './term-panel.ts';
import type { Settings } from './settings.ts';
import { HOME, far, machineName } from './types.ts';
import type { NavKind, Space, State, StoreEvent } from './types.ts';
// Paseo's agents (live.ts): one starts idle in a space, and its first message comes from the composer.
const starter = (): ((o: { project: string; space: string; runtime?: string }) => Promise<{ ok: boolean; data?: { id: string }; error?: string }>) | undefined => (globalThis as any).window?.bakery?.agents?.create;
// The control whose data-k is k (a file name may hold a quote, so no attribute selector).
const byKey = (root: ParentNode, k: string | undefined) => [...root.querySelectorAll<HTMLElement>('[data-k]')].find((e) => e.dataset.k === k);

export interface PanelApi {
  state(): State;
  settings(): Settings;
  nav(kind: NavKind, id: string): void;   // links inside the panel
  away(focusChip?: boolean): void;        // put the panel away (the `_` button); focusChip: the keyboard goes to the Spaces chip
  guardChanged(): void;                   // what is shown changed with no store event (another tab, a split, a zoom): the shell asks guard() again
  run(line: string): string[];            // the shell's own commands for a terminal pane: help, apps, run <id>, ps, close <id>
  docs?(doc: string, kind: Paper): void;  // that document in the Docs window, that sheet in the Sheets window, or that look in the Data window; absent where there is none
  sideChanged?(): void;                   // docked: the side came or went, and the shell's button says so
  openDrawer?(kind: 'files' | 'changes'): void;   // docked: the shell owns the drawer, so the empty layout's Files and Changes ask it to open
}
export interface Panel {
  show(space: string, agent?: string): void;   // hold that space as saved; agent: its tab comes forward (made if no tab holds it), its pane focused
  space(): string | null;                      // the space it holds, also while put away; null when it holds none
  guard(s: State): boolean;                    // pure on its own view: true while the active tab shows a decision button in that state
  state(s: State): void;                       // the store changed
  delta(s: State, ev: StoreEvent): void;       // a delta: thread.line or machine.load
  focus(): void;                               // the focused pane takes the keyboard
  layouts(): { names: string[]; at: number };  // the project's layout names; at: the one in front (-1 when the tab in front is not a layout)
  layout(i: number): void;                     // the layout names[i] comes forward (made when the space lacks it)
  saveLayoutAs(name: string): void;            // the layout in front, copied under a name, in front; the name reaches every space of the project
  resetLayout(): void;                         // the layout in front back to the default tree: one pane of the space's first agent, or a terminal
  drawer(kind: '' | 'files' | 'changes'): void;   // that drawer opens ('' closes it)
  drawerKind(): '' | 'files' | 'changes';
  side(): void;                                // the side opens, or hides
  sideOn(): boolean;                           // it is on the screen
  add(kind: 'agent' | 'term', agent?: string): void;   // a pane right of the focused one: the agent's (shown already: focused), or a new terminal
  file(path: string): void;                    // live: an editor on that file of the space
  open(what: string): void;                    // live: what a row of the + menu opens (term, edit, diff, web)
  doc(chat: string, doc: string, kind?: Paper, at?: Place): boolean;     // live: that document in the side ('': for no chat), in front; false when that chat is not on the screen
  run(id: string): void;                       // live: that run of a workflow, in its pane
  plus(from: HTMLElement): void;               // live: the + menu, hung on that button (docked, the shell has the button)
  dispose(): void;
}
export interface PanelOpts {
  docked?: boolean;       // see the top of this file
  drawer?: HTMLElement;   // docked: where the drawer renders (the panel hides and shows it)
}

// Strokes in the colour of the text, 16 x 16.
const PATHS: Record<string, string> = {
  agent: 'M6 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M3 13c0-3 2-4 5-4s5 1 5 4', term: 'M2 3h12v10H2zM4 6l2 2-2 2M8 10h3',
  row: 'M2 3h12v10H2zM8 3v10', col: 'M2 3h12v10H2zM2 8h12', zoom: 'M9 2h5v5M7 14H2V9M14 2L9 7M2 14l5-5', close: 'M3 3l10 10M13 3L3 13',
  file: 'M4 2h5l3 3v9H4zM9 2v3h3', branch: 'M5 2v12M11 3v2c0 4-6 2-6 6',
};
function icon(k: string): Node {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  for (const [a, v] of Object.entries({ viewBox: '0 0 16 16', width: '14', height: '14', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'aria-hidden': 'true' })) svg.setAttribute(a, v);
  p.setAttribute('d', PATHS[k]!);
  svg.append(p);
  return svg;
}

// The terminal profiles of the + menu (desk.ts keeps them): a name and the command it types.
interface Profile { name: string; run: string }
let profiles: Profile[] = [];
const loadProfiles = async () => { try { const r = await fetch('/live/profiles'); if (r.ok) { const d = await r.json(); profiles = Array.isArray(d) ? d : []; } } catch { /* none to offer */ } };
export const profileIcon = (run: string) => { const c = run.trim().split(/[\s/]+/)[0] ?? ''; return bake(hasBake(c) && ['claude', 'codex', 'grok', 'omp', 'agy', 'gemini'].includes(c) ? c : 'term'); };

// The picture of each kind of pane that is not a chat, and the kinds whose piece fills the whole header.
const PIC: Partial<Record<PaneKind, string>> = { term: 'term', file: 'edit', diff: 'diff', web: 'web', services: 'services', lab: 'lab', run: 'run', fence: 'lock', doc: 'docs', sheet: 'sheets', data: 'data', board: 'boards', slide: 'slides', model: 'solids', design: 'designs', pics: 'image', chat: 'agent' };
const OWN: readonly PaneKind[] = ['web', 'services', 'run', 'doc', 'sheet', 'data', 'board', 'slide', 'model', 'design'];

const SIDE_NEW: readonly (Paper | 'web')[] = ['doc', 'slide', 'design', 'sheet', 'data', 'board', 'model', 'web'];   // what the + of the side makes

const EMPTY = 'empty';   // the leaf of a tab with no pane (pane ids are p1, p2, ...)
const isEmpty = (tab: Tab | undefined): boolean => !!tab && tab.tree.k === 'p' && tab.tree.id === EMPTY;

interface TermHost { el: HTMLElement; api: ReturnType<typeof mountTermPanel>; backend: TermBackend }   // the terminal panel of one pane

const TESTS = 'Test machine';
export function createPanel(bar: HTMLElement, body: HTMLElement, api: PanelApi, opts: PanelOpts = {}): Panel {
  const docked = !!opts.docked;
  let views: Views = {}, loaded = false;
  try { const saved = JSON.parse(localStorage.getItem(SPACES_KEY) ?? 'null'); views = mergeViews(api.state(), saved); loaded = saved !== null; } catch { views = mergeViews(api.state(), null); }
  // Other windows save into the same key: only the views this one changed (the space in front, and `more`) go in, over what is stored right now.
  const readSpaces = (): unknown => { try { return JSON.parse(localStorage.getItem(SPACES_KEY) ?? 'null'); } catch { return null; } };
  const save = (...more: string[]) => {
    const dirty = new Set(more);
    if (cur) dirty.add(cur);
    try { localStorage.setItem(SPACES_KEY, JSON.stringify(mergeSave(readSpaces(), views, dirty))); } catch { /* the layout lasts until the page closes */ }
  };
  // Before, every agent of a live space opened as a tab by itself. Once, those tabs go (the one in front, splits, terminals and named tabs stay); an agent's tab is back with a press on it.
  if (isLive() && loaded) {
    try {
      const LEAN = 'bakery.spaces.lean', had = localStorage.getItem(LEAN), saved = readSpaces();
      if (!had && typeof saved === 'object' && saved !== null) {
        const ids = Object.keys(views).filter((id) => Object.hasOwn(saved, id));
        for (const id of ids) { const v = views[id]!, front = v.tabs[v.at]; for (const t of [...v.tabs]) if (t !== front && !t.name && t.tree.k === 'p' && v.panes[t.tree.id]?.kind === 'agent') closeTab(v, t.id); }
        localStorage.setItem(SPACES_KEY, JSON.stringify(mergeSave(saved, views, new Set(ids))));
      }
      if (!had) localStorage.setItem(LEAN, '1');
    } catch { /* the tabs stay as they were */ }
  }
  // The views other windows saved, for the spaces this one does not show; only a view that really changed is taken in (nothing is drawn: the space in front is left alone).
  const onStorage = (e: StorageEvent) => {
    if (e.key !== SPACES_KEY || !e.newValue) return;
    let saved: unknown;
    try { saved = JSON.parse(e.newValue); } catch { return; }
    if (typeof saved !== 'object' || saved === null) return;
    for (const [id, v] of Object.entries(mergeViews(api.state(), saved))) {
      if (id !== cur && Object.hasOwn(saved, id) && JSON.stringify(v) !== JSON.stringify(views[id])) views[id] = v;
    }
  };
  if (typeof addEventListener === 'function') addEventListener('storage', onStorage);
  let cur: string | null = null;
  const agents = new Map<string, AgentPane>();   // the agent panes on screen, by pane id
  const diffs = new Map<string, { space: string; pane: string; file: string; piece: GitPiece }>();   // the diff of a real space's file, by space and pane
  let gd: { space: string; piece: GitPiece } | null = null;   // the Changes drawer of a real space
  const termHosts = new Map<string, TermHost>();   // by space and pane: a terminal panel (and its shells) lives as long as its pane, away or behind another tab
  const tree = h('div', { class: 'sp-tree' });
  const drawer = opts.drawer ?? h('div', { class: 'sp-drawer', hidden: '' });
  if (opts.drawer) { drawer.classList.add('sp-dock'); drawer.hidden = true; }
  const menuEl = h('div', { class: 'sp-menu', role: 'menu', hidden: '' });
  const dropEl = h('div', { class: 'sp-drop', hidden: '', 'aria-hidden': 'true' });
  const webs = h('div', { class: 'sp-webs' });   // the pages of the web panes, over the tree: a page that moves in the document would load again
  // the side: its edge, its tabs, what the one in front has in its bar, and the thing itself; the pages of its papers in a layer of their own, which goes where it goes
  const edge = h('div', { class: 'sd-edge', role: 'separator', tabindex: '0', 'data-k': 'side-edge', 'aria-orientation': 'vertical', 'aria-label': 'Resize panes' });
  const sideHead = h('div', { class: 'sd-h' }), sideBody = h('div', { class: 'sd-b' }), sideWebs = h('div', { class: 'sp-webs' });
  const sideEl = h('div', { class: 'sp-side', role: 'region', 'aria-label': 'Outputs', hidden: '' }, edge, h('div', { class: 'sd' }, sideHead, sideBody), sideWebs);
  body.append(tree, sideEl, ...(opts.drawer ? [] : [drawer]), webs, menuEl, dropEl);
  const pieces = new Map<string, { sig: string; piece: Piece & { place?(on: boolean): void; dirty?(): boolean; state?(s: State): void; go?(at: Place): void } }>();   // editors, web pages and the whole diff, by space and pane: they live as long as their pane, so unsaved text outlives a tab change
  const runs = new Map<string, Profile>(), shut = new Map<string, Closed[]>();   // the profile a terminal pane starts with; the tabs closed in each space, last one last
  const agentApi = { state: api.state, nav: api.nav };

  const view = (s: State, id: string): SpaceView => (views[id] ??= fresh(s, id));
  const tabNow = (s: State) => { if (!cur) return null; const v = view(s, cur); return v.tabs[v.at] ?? null; };
  const shownIds = (s: State) => { const t = tabNow(s); return t ? (t.zoom ? [t.zoom] : paneIds(t.tree)) : []; };
  const spaceOf = (s: State) => s.spaces.find((x) => x.id === cur);
  const itself = (sp: ReturnType<typeof spaceOf>): boolean => !!sp?.path && sp.id === `${sp.project}-main`;   // the repo itself is not a space to delete: a worktree is

  // ---- layouts: the tabs of a space, given names; the names of a project are saved under LAYOUTS_KEY and reach all its spaces
  let memNames: unknown = null;   // the names, when storage fails
  const readNames = (): unknown => { try { return JSON.parse(localStorage.getItem(LAYOUTS_KEY) ?? 'null') ?? memNames; } catch { return memNames; } };
  // One more name for the project, read fresh and merged: a name another window added is never dropped.
  const addName = (project: string, name: string) => {
    const stored = readNames();
    memNames = mergeSave(stored, addLayoutName(stored, project, name), new Set([project]));
    try { localStorage.setItem(LAYOUTS_KEY, JSON.stringify(memNames)); } catch { /* the names last until the page closes */ }
  };
  const namesOf = (s: State) => layoutNames(readNames(), spaceOf(s)?.project ?? '');
  const firstAgent = (s: State) => s.threads.find((t) => t.space === cur && t.id !== s.baker)?.id ?? '';   // the Baker has a window of its own
  // Every layout of the project has its tab in this space. Docked, the tab in front is one of them as well: `prefer` (a layout name) when it is there.
  // True when something changed.
  function settle(s: State, v: SpaceView, prefer = ''): boolean {
    const names = namesOf(s), at = v.at, made = ensureLayouts(v, names, firstAgent(s)).length > 0;
    if (!docked) return made;
    const i = prefer ? v.tabs.findIndex((t) => t.name === prefer) : -1;
    if (i >= 0) v.at = i;
    else if (!names.includes(v.tabs[v.at]?.name ?? '')) v.at = Math.max(0, v.tabs.findIndex((t) => t.name === names[0]));
    return made || v.at !== at;
  }
  // An empty layout takes a pane through a temporary one that goes again when `f` has put its pane beside it, so every way of adding a pane works on it.
  function awake<T>(v: SpaceView, f: () => T): T {
    const tab = v.tabs[v.at];
    if (!isEmpty(tab)) return f();
    const id = nextId(v, 'tmp');
    v.panes[id] = { id, kind: 'term' }; tab!.tree = { k: 'p', id }; tab!.focus = id;
    const r = f();
    dropPane(v, id);
    return r;
  }
  // A pane right of the focused one (a tab of its own when the space has none).
  function addPane(v: SpaceView, p: Pane) {
    awake(v, () => {
      const tab = v.tabs[v.at];
      if (tab) splitAt(v, tab, v.panes[tab.focus] ? tab.focus : paneIds(tab.tree)[0]!, 'row', p);
      else addTab(v, p);
    });
  }
  // The agent's pane: focused when the tab in front shows it already, else a new one beside the focused pane.
  function putAgent(v: SpaceView, agent: string) {
    const tab = v.tabs[v.at], own = tab && paneIds(tab.tree).find((id) => v.panes[id]?.kind === 'agent' && v.panes[id]!.thread === agent);
    if (tab && own) { if (tab.zoom && tab.zoom !== own) tab.zoom = ''; tab.focus = own; } else addPane(v, { id: nextId(v, 'p'), kind: 'agent', thread: agent });
  }

  // The shell's own commands for the demo terminal (the web build and the stand-in): the terminal's, then the shell's.
  const runLine = (space: string) => (line: string): string[] | 'clear' => {
    const own = termRun(api.state(), space, line);
    if (own === 'clear') return 'clear';
    const out = own ?? api.run(line);
    return /^help\b/.test(line) && !own ? [...out, 'agents', 'ls', 'git status', 'clear'] : out;
  };
  // What the terminal in front of a terminal pane is called is the pane's name.
  function named(space: string, id: string, name: string) {
    const p = views[space]?.panes[id];
    if (!p || p.kind !== 'term' || (p.name ?? 'zsh') === name) return;
    if (name === 'zsh') delete p.name; else p.name = name;
    save(space);
    if (space !== cur) return;
    if (barSig(api.state()) !== barDrawn) renderBar(api.state());
  }
  // Where the shells of a terminal pane run: on the space's machine, in its folder, behind its fence. One asked for as this Mac's own (machine: HOME) has no fence:
  // in a space of this Mac it is the Host terminal, in the space's folder; in a space on another machine it is Terminal on this Mac, in the home folder.
  // A space on another machine never gets a shell of this Mac in place of its own: where this page cannot reach that machine's, it gets none.
  // where: the machine's name for the header (never its id), only when the shells run on another machine.
  const shellsOf = (sp: Space | undefined, p: Pane, space: string): { backend: TermBackend; cwd: string; where?: string } => {
    const s = api.state(), name = (m: string) => machineName(s, m);
    if (p.test && sp) {   // the shell of a test machine, which is on the space's machine; never another shell in its place
      const b = far(sp) ? (hasFar() ? farBackend(sp.id) : noShell('Not on this machine')) : hasIpc() ? ipcBackend() : noShell('Not on this machine');
      return { backend: { ...b, open: (id, o) => b.open(id, { ...o, test: p.test!, place: sp.id }) }, cwd: sp.path ?? '~', ...(sp.machine !== HOME ? { where: name(sp.machine) } : {}) };
    }
    if (far(sp) && p.machine !== HOME) return { backend: hasFar() ? farBackend(sp!.id) : noShell('Not on this machine'), cwd: sp!.path!, where: name(sp!.machine) };
    const mac = hasIpc() ? ipcBackend() : demoBackend(runLine(space));
    const backend: TermBackend = p.machine === HOME ? { ...mac, open: (id, o) => mac.open(id, { ...o, own: true }) } : mac;
    if (far(sp)) return { backend, cwd: '~' };
    return { backend, cwd: sp?.path ?? (sp ? `~/${sp.worktree}` : '~'), ...(sp && sp.machine !== HOME ? { where: name(sp.machine) } : {}) };
  };
  function termHostEl(p: Pane): HTMLElement {
    const space = cur!, key = `${space}/${p.id}`;
    let t = termHosts.get(key);
    if (!t) {
      const el = h('div', { class: 'tp-host' }), sp = spaceOf(api.state()), { backend, cwd, where } = shellsOf(sp, p, space);
      t = { el, backend, api: mountTermPanel(el, { key, backend, ...(runs.has(key) ? { name: runs.get(key)!.name, run: runs.get(key)!.run } : p.test ? { name: TESTS } : {}), cwd, where, onName: (name) => named(space, p.id, name) }) };
      termHosts.set(key, t); runs.delete(key);
      const bar = el.querySelector<HTMLElement>('.tp-head');
      if (bar) wireBar(bar, p.id);
    }
    return t.el;
  }
  // A terminal pane that is gone (closed, its tab closed, its space deleted) ends its shells and forgets its groups.
  function gcTerms() {
    for (const [key, t] of termHosts) {
      const i = key.lastIndexOf('/');
      if (views[key.slice(0, i)]?.panes[key.slice(i + 1)]) continue;
      t.api.dispose(); closeTerms(key, t.backend); t.el.remove(); termHosts.delete(key);
    }
    for (const [key, p] of pieces) { const i = key.lastIndexOf('/'); if (!views[key.slice(0, i)]?.panes[key.slice(i + 1)]) { p.piece.dispose(); pieces.delete(key); } }
  }
  // At the start, saved terminals with no pane end. `${space}/bottom` is the project window's bottom terminal: it has no pane and lives as long as its space.
  // Judged on the saved views as they are now: a space this window does not know (another window's project) keeps what that window saved for it.
  if (loaded) {
    const now = readSpaces(), isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
    const theirs = (sp: string): unknown => (isRec(now) && !api.state().spaces.some((x) => x.id === sp) && Object.hasOwn(now, sp) ? now[sp] : undefined);
    for (const key of savedKeys()) {
      const i = key.lastIndexOf('/'), sp = key.slice(0, i), id = key.slice(i + 1), t = theirs(sp);
      if (sp === 'desk') continue;   // the Terminal window's
      if (id === 'bottom' ? api.state().spaces.some((x) => x.id === sp) || t !== undefined : views[sp]?.panes[id] || (isRec(t) && isRec(t.panes) && Object.hasOwn(t.panes, id))) continue;
      closeTerms(key, hasIpc() ? ipcBackend() : demoBackend(() => []));
      if (hasFar() && far(api.state().spaces.find((x) => x.id === sp))) closeTerms(key, farBackend(sp));   // which of the two its shells were on is not kept: both are told, and the one without them does nothing
    }
  }

  // Agents that are gone lose their panes (and the terminals attached to them); a tab left empty goes. True when something went.
  function prune(s: State, v: SpaceView): boolean {
    let did = false;
    for (const p of Object.values(v.panes)) {
      if ((p.kind !== 'agent' && p.kind !== 'pics') || s.threads.some((t) => t.id === p.thread)) continue;
      dropPane(v, p.id);
      did = true;
    }
    if (!v.tabs.length && cur) { fresh(s, cur, v); did = true; }
    return did;
  }

  // ---- what the panel is made of: the tab row, the tree of panes, the drawer, the menu

  // What the pane tree looks like: when this changes the panes are built again, and only then (so a composer keeps its focus and its caret).
  // The shares of the splits are left out: a border that moves is moved where it is.
  function treeSig(s: State): string {
    const v = cur ? views[cur] : undefined, tab = v?.tabs[v.at], sp = spaceOf(s);
    return JSON.stringify([cur, v?.at, tab?.id, tab && JSON.stringify(tab.tree, (k, x) => (k === 'r' ? undefined : x)), tab?.zoom,
      shownIds(s).map((id) => { const p = v?.panes[id], t = s.threads.find((x) => x.id === p?.thread); return [p?.kind === 'term' || p?.kind === 'web' || isPaper(p?.kind) ? { ...p, name: undefined, url: undefined, doc: undefined } : p, t?.runtime, t?.title, p?.kind === 'diff' && !sp?.path ? sp?.changes.find((c) => c.file === p.file) : 0]; })]);
  }
  // The name of a tab: its layout's, else its agent's or terminal's; an empty one without a name is the space's.
  const titleOf = (s: State, v: SpaceView, tab: Tab) => (isEmpty(tab) ? tab.name || (itself(spaceOf(s)) ? paperOf(s, spaceOf(s)!.project) : spaceOf(s)?.title) || '' : tabTitle(s, v, tab));   // the folder of a project itself is named as the project, not after its branch
  const barSig = (s: State) => {
    const v = cur ? views[cur] : undefined;
    return JSON.stringify([cur, v?.at, v?.drawer, menu, !!spaceOf(s)?.path, v?.tabs.map((t) => [t.id, titleOf(s, v, t), t.zoom !== '', tabAgent(v, t) ? markOf(s, tabAgent(v, t)!.thread!) : ''])]);
  };
  // The chat whose outputs are shown: the one in front, else the first in this tab, else the space's first.
  const outsOf = (s: State, v: SpaceView): string => { const t = v.tabs[v.at], f = t && v.panes[t.focus]; return (f?.kind === 'agent' ? f.thread : t && tabAgent(v, t)?.thread) || firstAgent(s) || ''; };
  const drawerSig = (s: State) => { const v = cur ? views[cur] : undefined, sp = spaceOf(s); return JSON.stringify(sp?.path ? [cur, v?.drawer, 'git'] : [cur, v?.drawer, sp?.files, sp?.changes]); };   // a real space's drawer keeps itself current
  let drawn = '', barDrawn = '', drawerDrawn = '', restoring = false;

  function paneEl(s: State, v: SpaceView, id: string): HTMLElement {
    const p = v.panes[id]!, tab = tabNow(s)!;
    let ap = agents.get(id);
    if (p.kind === 'agent' && !ap) { ap = agentPane(p.thread!, agentApi); agents.set(id, ap); }
    // the bar: what the pane is, then ⋯ and ✕. Where it lies is in ⋯ (a lone pane has no tab of its own to go to); the bar itself is its drag handle
    const lone = paneIds(tab.tree).length < 2 || docked;   // docked: a tab of its own would be a layout nobody named
    const lay: PaneAct[] = [
      { id: 'pane-row', label: 'Split side by side', act: () => split(id, 'row') },
      { id: 'pane-col', label: 'Split stacked', act: () => split(id, 'col') },
      { id: 'pane-zoom', label: tab.zoom === id ? 'Restore' : 'Expand', act: () => zoom(id) },
      ...(lone ? [] : [{ id: 'pane-tab', label: 'Move to its own tab', act: () => toTab(id) }]),
    ];
    const host = p.kind === 'term' && p.att ? v.panes[p.att] : undefined, was = p.kind === 'term' && !host && p.was ? v.panes[p.was] : undefined;
    const link: PaneAct[] = host ? [{ id: 'pane-detach', label: `Detach from ${paneName(s, host)}`, act: () => { delete p.att; changed(); } }]
      : was ? [{ id: 'pane-attach', label: `Attach to ${paneName(s, was)}`, act: () => { p.att = p.was; changed(); } }] : [];
    const rows = (m: () => Menu | null): Part[] => lay.map((a) => ({ id: a.id, label: a.label, ...(PATHS[a.id.slice(5)] ? { icon: icon(a.id.slice(5)) } : {}), run: () => { m()?.close(); a.act(); return false; } }));
    const x = h('button', { class: 'cb-i sm', type: 'button', 'data-k': `close-${id}`, 'data-pact': 'close', 'aria-label': 'Close', title: 'Close' }, icon('close'));
    x.addEventListener('click', () => closePanes([id]));
    let more: HTMLElement[] = [];
    if (p.kind !== 'term' && p.kind !== 'agent') {
      const b = h('button', { class: 'cb-i sm', type: 'button', 'data-k': `more-${id}`, 'data-pact': 'more', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'More', title: 'More' }, '\u22EF');
      b.addEventListener('click', () => { let m: Menu | null = null; m = showMenu(b, paneName(s, p), rows(() => m)); });
      more = [b];
    }
    const tools = h('span', { class: 'ptl' }, ...more, x);
    // the one header: an agent's is its identity and menu; a terminal's is the terminal panel's own, which carries the tools too
    let head: HTMLElement | null = null;
    if (p.kind === 'term') { termHostEl(p); termHosts.get(`${cur}/${p.id}`)!.api.tools([tools], { layout: lay, link }); }
    else if (p.kind === 'agent') { ap?.rows(rows); head = h('div', { class: 'phd' }, ...(ap?.head ?? []), tools); }
    else if (pieceOf(s, p)) head = h('div', { class: `phd p-${p.kind}`, title: p.file ?? '' }, ...(OWN.includes(p.kind) ? [] : [h('span', { class: 'glyph' }, bake(PIC[p.kind]!)), h('b', { class: 'nm' }, paneName(s, p)), ...(p.file ? [h('span', { class: 'dir' }, dirName(p.file))] : [])]), ...pieceOf(s, p)!.head, ...(OWN.includes(p.kind) ? [] : [h('span', { class: 'grow' })]), tools);
    else head = h('div', { class: 'phd', title: dirName(p.file!) }, h('span', { class: 'glyph' }, icon(p.kind === 'file' ? 'file' : 'branch')), h('b', { class: 'nm' }, paneName(s, p)), h('span', { class: 'grow' }), tools);
    if (head) wireBar(head, id);
    const chat = p.kind === 'agent', ag = chat ? s.threads.find((t) => t.id === p.thread) : undefined, away = !!ag && s.machines.find((m) => m.id === ag.machine)?.online === false, wait = !!ag && (ag.status === 'needs' || s.approvals.some((a) => a.thread === ag.id));
    const pane = h('section', { class: `pane${tab.focus === id ? ' foc' : ''}${chat ? ' p-chat' : ''}${chat && lone ? ' named' : ''}${away || wait ? ' must' : ''}`, 'data-pane': id, tabindex: '-1', role: 'group', 'aria-label': paneName(s, p) }, ...(head ? [head] : []), h('div', { class: 'pbd' }, ...bodyOf(s, v, p, ap)));
    if (chat) {
      pane.addEventListener('pointermove', (e) => { pane.classList.toggle('near', e.clientY - pane.getBoundingClientRect().top < 28); });
      pane.addEventListener('pointerleave', () => pane.classList.remove('near'));
    }
    pane.addEventListener('pointerdown', () => setFocus(id));
    pane.addEventListener('focusin', () => { if (!restoring) setFocus(id); });
    return pane;
  }

  // The editor, the web page or the whole diff of a pane of a live space; none for the demo's panes and for the diff of one file.
  function pieceOf(s: State, p: Pane): Piece | null {
    const sp = spaceOf(s);
    if (!sp?.path || !isLive() || p.kind === 'agent' || p.kind === 'term' || (p.kind === 'diff' && p.file)) return null;
    const key = `${sp.id}/${p.id}`, sig = `${p.kind} ${p.run ?? p.file ?? ''}`, old = pieces.get(key), id = sp.id;
    if (old?.sig === sig) return old.piece;
    old?.piece.dispose();
    const called = (title: string) => { if (title) p.name = title.slice(0, 40); else delete p.name; save(id); if (id === cur && barSig(api.state()) !== barDrawn) renderBar(api.state()); if (id === cur) sideTabs(api.state()); };
    const layer = views[id]!.side?.ids.includes(p.id) ? sideWebs : webs;
    const piece = p.kind === 'web' ? webPane(p.url ?? '', layer, (url, title) => { p.url = url; called(title); })
      : isPaper(p.kind) ? docPane(p.kind, p.doc ?? '', layer, { project: paperOf(s, sp.project), state: api.state, shows: (doc, title) => { if (doc) p.doc = doc; else delete p.doc; called(title); }, gave: (agent) => api.nav('thread', agent), sheet: (doc) => { openMine('', { kind: 'sheet', doc }); }, ...(api.docs ? { out: (doc: string) => { closePanes([p.id]); api.docs!(doc, p.kind as Paper); } } : {}) })
      : p.kind === 'pics' ? withBar(p.thread!, picsPane(p.thread!))
      : p.kind === 'fence' ? fencePane(sp)
      : p.kind === 'chat' ? newChat('desk', (chat) => { closePanes([p.id]); api.nav('thread', chat); })
      : p.kind === 'diff' ? diffAll(sp)
      : p.kind === 'services' ? servicesPane(sp, { open: preview, moved: (from, to) => portMoved(id, from, to), machine: far(sp) ? machineName(s, sp.machine) : '' })
      : p.kind === 'lab' ? labPane(sp, far(sp) ? machineName(s, sp.machine) : '', p.name ?? '', (name) => { if (name) p.name = name; else delete p.name; save(id); if (id === cur) changed(); })
      : p.kind === 'run' ? runPane(sp, p.run ?? '', { open: (run) => { if (run) p.run = run; else delete p.run; changed(); focus(); }, chat: (agent) => api.nav('thread', agent), changes: () => { void launch('diff', tree); } })
      : p.file && isMedia(p.file) ? mediaPane(`/live/media?space=${encodeURIComponent(id)}&path=${encodeURIComponent(p.file)}`, p.file, !far(sp))   // of another machine it is the whole file each time, so it is not watched
      : p.file ? editPane(id, p.file, () => { if (id === cur) renderBar(api.state()); })
      : findPane(sp, (file) => { p.file = file; changed(); focus(); });
    pieces.set(key, { sig, piece });
    return piece;
  }
  // A page of a service: the one that shows that port already, else a page beside the pane in front.
  function preview(url: string) {
    const v = view(api.state(), cur!), tab = v.tabs[v.at], on = (p: Pane | undefined) => { try { return p?.kind === 'web' && new URL(p.url ?? '').origin === new URL(url).origin; } catch { return false; } }, id = tab && paneIds(tab.tree).find((x) => on(v.panes[x]));
    if (tab && id) { tab.zoom = ''; tab.focus = id; } else addPane(v, { id: nextId(v, 'p'), kind: 'web', url });
    changed(); focus();
  }
  // A service came back on another port: the pages of the old one go along, each at the path it was on.
  function portMoved(space: string, from: number, to: number) {
    let did = false;
    for (const p of Object.values(views[space]?.panes ?? {})) {
      if (p.kind !== 'web') continue;
      let u: URL; try { u = new URL(p.url ?? ''); } catch { continue; }
      if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) || u.port !== String(from)) continue;
      u.port = String(to); p.url = u.href; const k = `${space}/${p.id}`; pieces.get(k)?.piece.dispose(); pieces.delete(k); did = true;
    }
    if (did) { save(space); if (space === cur) render(); }
  }
  // Every change of the space: the list at the left, the file picked in it at the right.
  function diffAll(sp: Space): Piece {
    const right = h('div', { class: 'dall-r' }), side = h('div', { class: 'dall-l sp-drawer git' });
    let one: GitPiece | null = null;
    const all = gitDrawer(sp, { open: (file) => { one?.dispose(); one = gitDiff(sp, file); right.replaceChildren(h('div', { class: 'dall-h' }, file), one.el); } });
    side.append(all.el);
    const first = (n: number) => { const b = side.querySelector<HTMLElement>('.gv-name'); if (one || gone) return; if (b) b.click(); else if (n) setTimeout(first, 300, n - 1); };   // the first change shows as soon as git has answered
    first(20);
    return { el: h('div', { class: 'dall' }, side, right), head: [], focus: () => side.querySelector<HTMLElement>('button, textarea, input')?.focus({ preventScroll: true }), dispose() { all.dispose(); one?.dispose(); } };
  }

  function bodyOf(s: State, v: SpaceView, p: Pane, ap?: AgentPane): Node[] {
    if (p.kind === 'agent') return ap ? [ap.el] : [];
    const own = pieceOf(s, p);
    if (own) return [own.el];
    if (p.kind === 'file') return [h('pre', { class: 'code', tabindex: '0', 'aria-label': p.file! }, codeOf(p.file!).join('\n'))];
    if (p.kind === 'term') return [termHostEl(p)];
    const sp = spaceOf(s);
    if (sp?.path) {   // a real space: git's own hunks, kept by the pane for as long as it is shown
      const key = `${sp.id}/${p.id}`, old = diffs.get(key);
      if (old && old.file === p.file) return [old.piece.el];
      old?.piece.dispose();
      const d = { space: sp.id, pane: p.id, file: p.file!, piece: gitDiff(sp, p.file!) };
      diffs.set(key, d);
      return [d.piece.el];
    }
    const c = sp?.changes.find((x) => x.file === p.file);
    return [h('div', { class: 'diff' }, ...(c ? c.hunks.map((x, i) => {
      const lines = hunkLines(c.file, i, x), at = 10 + i * 20;
      const text = lines.flatMap((l, k) => [h('span', { class: l.c === '+' ? 'good' : 'bad' }, l.c + l.text), ...(k < lines.length - 1 ? ['\n'] : [])]);
      const decide = (to: 'accepted' | 'rejected') => { setHunk(sp!.id, x.id, to); focus(); };
      const yes = h('button', { class: 'k-btn go sm', 'data-k': `ac-${x.id}`, 'data-hunk': 'accept' }, 'Accept'), no = h('button', { class: 'k-btn sm', 'data-k': `rj-${x.id}`, 'data-hunk': 'reject' }, 'Reject');
      yes.addEventListener('click', () => decide('accepted'));
      no.addEventListener('click', () => decide('rejected'));
      return h('div', { class: `hunk ${x.state}` },
        h('div', { class: 'hh' }, h('span', {}, `@@ -${at},${x.minus + 3} +${at},${x.plus + 3} @@`), h('span', { class: 'grow' }), h('span', { class: 'good' }, `+${x.plus}`), h('span', { class: 'bad' }, `-${x.minus}`),
          ...(x.state === 'open' ? [] : [h('b', {}, x.state)])),
        h('pre', {}, ...text), ...(x.state === 'open' ? [h('div', { class: 'hb' }, yes, no)] : []));
    }) : []))];
  }

  // the narrowest a pane gets, side by side with others: room for its ✕ and ⋯ (space-panel.css lets the rest give way down to this)
  const PANE_MIN = 96, GUT = 6;
  const minWidth = (t: Tree): number => (t.k === 'p' ? PANE_MIN : t.dir === 'row' ? minWidth(t.a) + GUT + minWidth(t.b) : Math.max(minWidth(t.a), minWidth(t.b)));
  const treeEl = (s: State, v: SpaceView, n: Tree): HTMLElement => {
    if (n.k === 'p') return paneEl(s, v, n.id);
    const row = n.dir === 'row', least = (t: Tree) => (row ? `;min-width:${minWidth(t)}px` : '');
    const a = h('div', { class: 'sa', style: `flex-grow:${n.r}${least(n.a)}` }, treeEl(s, v, n.a)), b = h('div', { class: 'sb', style: `flex-grow:${1 - n.r}${least(n.b)}` }, treeEl(s, v, n.b));
    const g = h('div', { class: 'gut', role: 'separator', tabindex: '0', 'data-k': `g-${n.id}`, 'data-gut': n.id, 'aria-orientation': row ? 'vertical' : 'horizontal', 'aria-valuemin': '10', 'aria-valuemax': '90', 'aria-valuenow': String(Math.round(n.r * 100)), 'aria-label': 'Resize panes' });
    const box = h('div', { class: `split ${n.dir}`, 'data-node': n.id }, a, g, b);
    const move = (r: number) => { setRatio(n, r); a.style.flexGrow = String(n.r); b.style.flexGrow = String(1 - n.r); g.setAttribute('aria-valuenow', String(Math.round(n.r * 100))); };
    let on = false;
    g.addEventListener('pointerdown', (e) => { on = true; g.setPointerCapture(e.pointerId); e.preventDefault(); });
    g.addEventListener('pointermove', (e) => {
      const r = box.getBoundingClientRect();
      if (on && r.width > 0 && r.height > 0) move(row ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height);
    });
    for (const k of ['pointerup', 'pointercancel']) g.addEventListener(k, () => { if (on) { on = false; save(); } });
    g.addEventListener('keydown', (e) => {
      const d = ({ ArrowLeft: -0.05, ArrowUp: -0.05, ArrowRight: 0.05, ArrowDown: 0.05 } as Record<string, number>)[e.key];
      if (d) { e.preventDefault(); move(n.r + d); save(); }
    });
    return box;
  };

  // The tab row: drawn again when what it shows changes (the focus goes back to the control with the same data-k).
  function renderBar(s: State) {
    barDrawn = barSig(s);
    if (!cur || docked) { bar.replaceChildren(); return; }
    const v = view(s, cur), a = document.activeElement as HTMLElement | null, had = bar.contains(a) ? a?.dataset.k : '';
    const tabs = v.tabs.map((tab, i) => {
      const ag = tabAgent(v, tab), title = titleOf(s, v, tab);
      const x = h('button', { class: 'k-x', type: 'button', 'data-tclose': tab.id, 'data-k': `tx-${tab.id}`, 'aria-label': `Close ${title}` }, '×');
      const b = h('span', { class: 'k-tab', role: 'tab', 'data-tab': tab.id, 'data-k': `tab-${tab.id}`, 'aria-selected': String(i === v.at) },
        ag ? markEl(markOf(s, ag.thread!), title) : isLive() ? h('span', { class: 'ti' }, bake(isEmpty(tab) ? 'plus' : PIC[v.panes[paneIds(tab.tree)[0]!]?.kind ?? 'term'] ?? 'term')) : h('span', { class: 'sh' }, isEmpty(tab) ? '' : '>_'), h('span', { class: 'tt' }, title), ...(unsaved(tab) ? [h('span', { class: 'ed-dot', title: 'Not saved' })] : []), ...(tab.zoom ? [h('b', { class: 'z' }, 'Z')] : []), x);
      b.addEventListener('click', () => { v.at = i; changed(); focus(); });
      x.addEventListener('click', (e) => {
        e.stopPropagation();   // closing is not choosing
        if (isLive() && isEmpty(tab) && v.tabs.length === 1) { leave(); return; }
        if (!isEmpty(tab) && !mayClose(paneIds(tab.tree), () => { remember(tab); closeTab(v, tab.id); afterClose(); }, i)) return;
        if (!isEmpty(tab)) remember(tab);
        if (isEmpty(tab)) { const front = v.tabs[v.at]; v.tabs.splice(i, 1); v.at = Math.max(0, front === tab ? Math.min(i, v.tabs.length - 1) : v.tabs.indexOf(front!)); } else closeTab(v, tab.id);
        afterClose();
      });
      if (isLive() && !isEmpty(tab)) optionsOn(b, title, (m) => tabOptions(v, tab, m, x));
      return b;
    });
    const away = h('button', { class: 'cb-i sm', 'data-away': '', 'data-k': 'away', 'aria-label': 'Put away', title: 'Put away' }, '_');
    away.addEventListener('click', () => { closeMenu(); api.away(true); });
    const plus = h('button', { class: 'cb-i sm', 'data-k': 'plus', 'aria-haspopup': 'menu', 'aria-expanded': String(menu === 'plus'), 'aria-label': 'New', title: 'New' }, isLive() ? bake('plus') : '+');
    plus.addEventListener('click', () => { if (isLive()) openPlus(plus); else openMenu('plus'); });
    const tg = (k: 'files' | 'changes', label: string, pic: string) => [k, isLive() ? bake(pic) : label, { 'data-drawer': k, title: label, 'aria-label': label }] as const;
    const more = h('button', { class: 'cb-i sm', 'data-k': 'more', 'aria-haspopup': 'menu', 'aria-expanded': String(menu === 'more'), 'aria-label': 'Space menu', title: 'Space menu' }, '...');
    more.addEventListener('click', () => openMenu('more'));
    const own = itself(spaceOf(s));
    const strip = h('span', { class: 'k-tabs bare sp-tabs', role: 'tablist', 'aria-label': 'Layouts' }, ...tabs), drawers = toggleBar('Drawer', '', [tg('files', 'Files', 'folder'), tg('changes', 'Changes', 'diff')], v.drawer, (k) => setDrawer(v.drawer === k ? '' : k)).el;
    const sideBtn = h('button', { class: 'cb-i', type: 'button', 'data-k': 'side', 'data-drawer': 'outputs', 'aria-pressed': String(sideOn()), 'aria-label': 'Outputs', title: 'Outputs' }, sideArt(false, sideOn()));   // no choice of the bar beside it: the side and a drawer can both be out
    sideBtn.addEventListener('click', toggleSide);
    const left = bar.querySelector('.sp-tabs')?.scrollLeft ?? 0;
    if (isLive()) bar.replaceChildren(strip, plus, h('span', { class: 'tgap' }), drawers, sideBtn, ...(own ? [] : [more]), away);
    else bar.replaceChildren(strip, h('span', { class: 'tgap' }), away, plus, drawers, ...(own ? [] : [more]));
    rove(strip);
    strip.scrollLeft = left;
    const front = v.tabs[v.at]?.id ?? '';
    if (front !== lastFront) { lastFront = front; strip.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }
    if (had) bar.querySelector<HTMLElement>(`[data-k="${had}"]`)?.focus({ preventScroll: true });
  }

  function tabOptions(v: SpaceView, tab: Tab, m: () => Menu | null, x: HTMLElement): Part[] {
    const ag = tabAgent(v, tab), others = v.tabs.filter((t) => t !== tab && !isEmpty(t) && !unsaved(t));   // one with work not saved stays
    const shutOthers = () => { for (const t of others) if (v.tabs.includes(t) && mayClose(paneIds(t.tree), () => {})) { remember(t); closeTab(v, t.id); } v.at = Math.max(0, v.tabs.indexOf(tab)); afterClose(); };
    return [...(ag ? agentOptions(ag.thread!, m, true) : [{ id: 'rename', label: 'Rename', icon: bake('edit'), run: () => rename(m(), titleOf(api.state(), v, tab), (name) => { tab.name = name.slice(0, 40); changed(); }) } as Row]), '-',
      { id: 'close', label: 'Close tab', key: '⌘W', icon: bake('closex'), run: () => x.click() }, ...(others.length ? [{ id: 'close-others', label: 'Close other tabs', icon: bake('closex'), run: shutOthers }] : [])];
  }
  let lastFront = '';
  const unsaved = (tab: Tab) => paneIds(tab.tree).some((id) => pieces.get(`${cur}/${id}`)?.piece.dirty?.());
  const remember = (tab: Tab, side = false) => { const v = views[cur!]!, l = shut.get(cur!) ?? [], c = { ...snapshot(v, tab), side }; c.panes = c.panes.filter((p) => !blank.has(p.thread ?? '')); if (c.panes.length) shut.set(cur!, [...l, c].slice(-20)); };
  // Panes that are about to go. One with work not saved asks first (its tab `at` comes forward), and `go` closes it after. An agent nobody wrote to goes with its pane.
  function mayClose(ids: string[], go: () => void, at = -1): boolean {
    const v = views[cur!]!, key = cur!, held = ids.map((id) => pieces.get(`${key}/${id}`)?.piece).find((p) => p?.dirty?.());
    if (held) { if (at >= 0 && v.at !== at) { v.at = at; changed(); } held.leave!(go); return false; }
    for (const id of ids) { const t = v.panes[id]?.thread; if (t && blank.has(t) && !hasDraft(t)) void (globalThis as any).window?.bakery?.agents?.discard?.(t); }
    return true;
  }
  function dropGd() { gd?.piece.dispose(); gd = null; }
  let gone = false;
  // The files of a real space: git's list, asked when the drawer opens and when the window comes back; the folders open and shut here only.
  const lists = new Map<string, { key: string; root: FNode }>(), dirsOpen = new Map<string, Set<string>>(), asked = new Map<string, number>();
  function loadFiles(sp: Space) {
    if (far(sp)) { asked.set(sp.id, 1); for (const d of ['', ...(dirsOpen.get(sp.id) ?? [])]) loadDir(sp, d); return; }
    const g = (globalThis as any).window?.bakery?.git;
    if (typeof g?.files !== 'function') return;
    const n = (asked.get(sp.id) ?? 0) + 1;
    asked.set(sp.id, n);
    void Promise.resolve().then(() => g.files(sp.id)).then((r: any) => {
      if (gone || asked.get(sp.id) !== n || !r?.ok || !Array.isArray(r.data)) return;
      const paths = (r.data as unknown[]).filter((x): x is string => typeof x === 'string'), key = paths.join('\0');
      if (lists.get(sp.id)?.key === key) return;
      lists.set(sp.id, { key, root: fileTree(paths) });
      if (cur === sp.id && views[sp.id]?.drawer === 'files') renderDrawer(api.state());
    }).catch(() => { /* no list: the drawer stays as it is */ });
  }
  const onFocus = () => { const sp = cur && views[cur]?.drawer === 'files' ? spaceOf(api.state()) : undefined; if (sp?.path) loadFiles(sp); };
  const onSeen = () => { if (!document.hidden) wanted(); };
  document.addEventListener('visibilitychange', onSeen);
  if (typeof addEventListener === 'function') addEventListener('focus', onFocus);
  // Another machine's files: its engine lists one folder at a time, so a folder is asked for when it opens (and again when the window comes back).
  const farDirs = new Map<string, Map<string, FNode[]>>(), dirAsked = new Set<string>();   // by space, by folder ('' is the top)
  const farTree = (space: string): FNode => { const m = farDirs.get(space), one = (path: string, name: string): FNode => ({ name, path, dir: true, kids: (m?.get(path) ?? []).map((n) => (n.dir ? one(n.path, n.name) : n)) }); return one('', ''); };
  function loadDir(sp: Space, dir: string) {
    const g = (globalThis as any).window?.bakery?.git, key = `${sp.id}\0${dir}`;
    if (typeof g?.dir !== 'function' || dirAsked.has(key)) return;
    dirAsked.add(key);
    void Promise.resolve().then(() => g.dir(sp.id, dir)).then((r: any) => {
      if (gone || !r?.ok || !Array.isArray(r.data)) return;
      const kids = (r.data as any[]).filter((e) => typeof e?.name === 'string' && typeof e.path === 'string').map((e): FNode => ({ name: e.name, path: e.path, dir: e.dir === true, kids: [] }))
        .sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
      const m = farDirs.get(sp.id) ?? new Map<string, FNode[]>();
      if (JSON.stringify(m.get(dir)) === JSON.stringify(kids)) return;
      m.set(dir, kids); farDirs.set(sp.id, m); lists.set(sp.id, { key: '', root: farTree(sp.id) });
      if (cur === sp.id && views[sp.id]?.drawer === 'files') renderDrawer(api.state());
    }).catch(() => { /* not listed: the folder stays as it is */ }).finally(() => dirAsked.delete(key));
  }
  function forget(space: string) { lists.delete(space); dirsOpen.delete(space); asked.delete(space); farDirs.delete(space); }
  function renderFiles(sp: Space, v: SpaceView) {
    if (!asked.has(sp.id)) loadFiles(sp);
    else if (far(sp)) for (const d of dirsOpen.get(sp.id) ?? []) if (!farDirs.get(sp.id)?.has(d)) loadDir(sp, d);
    const root = lists.get(sp.id)?.root, open = dirsOpen.get(sp.id) ?? new Set<string>();
    drawer.replaceChildren(h('div', { class: 'sp-files' }, ...(root ? fileRows(root, open) : []).map(({ n, depth }) => {
      const on = open.has(n.path), pad = `padding-left:${4 + depth * 12}px`;
      const b = n.dir
        ? h('button', { class: 'frow dir', 'data-k': `d-${n.path}`, 'data-dir': n.path, 'aria-expanded': String(on), title: n.path, style: pad }, h('span', { class: 'tw' }, on ? '▾' : '▸'), h('span', { class: 'nm' }, n.name))
        : h('button', { class: 'frow', 'data-k': `f-${n.path}`, 'data-file': n.path, title: n.path, style: pad }, h('span', { class: 'tw' }), h('span', { class: 'nm' }, n.name));
      if (!n.dir) dragFile(b, sp, n.path);   // into a chat
      b.addEventListener('click', () => {
        if (!n.dir) { openIn(() => fileInto(v, n.path)); return; }
        const now = dirsOpen.get(sp.id) ?? new Set<string>();
        if (!now.delete(n.path)) now.add(n.path);
        dirsOpen.set(sp.id, now);
        renderDrawer(api.state());
      });
      return b;
    })));
  }
  // A file picked in the drawer takes the editor of the tab in front when that one has nothing unsaved; else it opens beside.
  function fileInto(v: SpaceView, file: string): Pane {
    const ids = v.tabs[v.at] ? paneIds(v.tabs[v.at]!.tree) : [], free = isLive() ? ids.map((id) => v.panes[id]).find((p) => p?.kind === 'file' && p.file !== file && !pieces.get(`${cur}/${p.id}`)?.piece.dirty?.()) : undefined;
    if (!free || ids.some((id) => v.panes[id]?.kind === 'file' && v.panes[id]!.file === file)) return openPane(v, 'file', file);
    free.file = file; v.tabs[v.at]!.focus = free.id;
    return free;
  }
  function setDrawer(kind: '' | 'files' | 'changes') {
    const s = api.state(), v = cur ? view(s, cur) : null;
    if (!v || v.drawer === kind) return;
    v.drawer = kind;
    save();
    const sp = spaceOf(s);
    if (kind === 'files' && sp?.path) loadFiles(sp);
    renderBar(s);
    renderDrawer(s);
  }
  // Files and Changes: the space's files, or what changed in it with what is still to decide.
  function renderDrawer(s: State) {
    drawerDrawn = drawerSig(s);
    const v = cur ? views[cur] : undefined, sp = spaceOf(s), a = document.activeElement as HTMLElement | null, had = drawer.contains(a) ? a?.dataset.k : '';
    const kind = v?.drawer;
    drawer.hidden = !kind;
    drawer.classList.toggle('git', !!sp?.path && kind === 'changes');
    if (!v || !kind || !sp) { dropGd(); drawer.replaceChildren(); return; }
    if (sp.path && kind === 'changes') {   // real git: the drawer is built once and keeps itself current
      if (gd?.space !== sp.id) {
        dropGd();
        gd = { space: sp.id, piece: gitDrawer(sp, { open: (file) => { const vv = cur ? view(api.state(), cur) : null; if (vv) openIn(() => openPane(vv, 'diff', file)); } }) };
      }
      if (drawer.firstChild !== gd.piece.el) drawer.replaceChildren(gd.piece.el);
      return;
    }
    dropGd();
    if (sp.path) { renderFiles(sp, v); if (had) byKey(drawer, had)?.focus({ preventScroll: true }); return; }
    const rows = kind === 'files'
      ? sp.files.map((f) => { const b = h('button', { class: 'frow', 'data-k': `f-${f}`, 'data-file': f, title: f }, h('span', { class: 'nm' }, baseName(f))); b.addEventListener('click', () => openIn(() => openPane(v, 'file', f))); return b; })
      : sp.changes.map((c) => {
        const [p, m] = pending(c), b = h('button', { class: 'frow', 'data-k': `c-${c.file}`, 'data-diff': c.file, title: c.file }, h('span', { class: 'nm' }, baseName(c.file)), h('span', { class: 'good' }, `+${p}`), h('span', { class: 'bad' }, `-${m}`));
        b.addEventListener('click', () => openIn(() => openPane(v, 'diff', c.file)));
        return b;
      });
    drawer.replaceChildren(...(docked ? [] : [h('h3', {}, kind === 'files' ? 'Files' : 'Changes')]), ...rows);
    if (had) byKey(drawer, had)?.focus({ preventScroll: true });
  }

  // The panes: built again only when what is shown changes. The keyboard stays where it was, or on the control with the same data-k.
  function render() {
    const s = api.state(), a = document.activeElement as HTMLElement | null, k = a && body.contains(a) ? a.dataset.k : undefined;
    const v = cur ? view(s, cur) : null, tab = v?.tabs[v.at];
    renderBar(s);
    renderDrawer(s);
    drawn = treeSig(s);
    const keep = new Set(shownIds(s));
    for (const [id, ap] of agents) if (!keep.has(id)) { ap.dispose(); agents.delete(id); }
    for (const [key, d] of diffs) if (d.space !== cur || !keep.has(d.pane) || v?.panes[d.pane]?.file !== d.file) { d.piece.dispose(); diffs.delete(key); }
    gcTerms();
    tree.replaceChildren(...(v && tab ? [isEmpty(tab) ? emptyEl(s) : tab.zoom ? paneEl(s, v, tab.zoom) : treeEl(s, v, tab.tree)] : []));
    for (const ap of agents.values()) ap.place();
    renderSide(s);
    restoring = true;   // the keyboard coming back to a control is not the person choosing that pane
    if (a?.isConnected && a !== document.body && document.activeElement !== a) a.focus({ preventScroll: true });
    else if (k && document.activeElement !== a) byKey(body, k)?.focus({ preventScroll: true });
    restoring = false;
    const front = sideOn() && v?.side?.at;
    for (const [key, p] of pieces) { const id = key.startsWith(`${cur}/`) ? key.slice(cur!.length + 1) : ''; p.piece.place?.(keep.has(id) || (!!id && id === front)); }
    if (s.opens?.length) setTimeout(wanted);   // the shell shows the panel after it is drawn
  }
  // ---- the side
  const sideOn = (): boolean => !sideEl.hidden, inSide = (): boolean => sideOn() && sideEl.contains(document.activeElement);
  const room = (): number => body.clientWidth - (docked || drawer.hidden ? 0 : drawer.offsetWidth);
  // Where it lies beside what is shown now. by: the pane of the chat it must leave alone, that one or else the first in the tab.
  function layOf(s: State, chat = '') {
    const v = view(s, cur!), tab = v.tabs[v.at], t: Tree = !tab ? { k: 'p', id: EMPTY } : tab.zoom ? { k: 'p', id: tab.zoom } : tab.tree, chats = paneIds(t).filter((id) => v.panes[id]?.kind === 'agent');
    const by = chats.find((id) => v.panes[id]!.thread === chat) ?? chats[0] ?? '';
    return { t, ...sideLay(t, by, room(), v.side?.w ?? 0) };
  }
  function laySide(s: State = api.state()) {
    const sd = cur ? views[cur]?.side : undefined, was = sideOn(), had = inSide();
    if (cur && !room()) return;   // put away: it stays as it is
    const l = sd?.open ? layOf(s, sd.chat) : null, on = !!l && (!!sd!.full || l.w > 0), over = !!l?.over && !sd!.full;   // with no room for it, it waits until there is
    sideEl.hidden = !on;
    sideEl.classList.toggle('full', on && !!sd!.full); sideEl.classList.toggle('over', over);
    if (l && on) { Object.assign(sideEl.style, { width: sd!.full ? '' : `${l.w}px`, right: over ? `${body.clientWidth - room()}px` : '' }); for (const [k, n] of [['min', SIDE_MIN], ['max', l.max], ['now', l.w]] as const) edge.setAttribute(`aria-value${k}`, String(n)); }
    if (on === was) return;
    const b = bar.querySelector('[data-k="side"]'); b?.setAttribute('aria-pressed', String(on)); b?.replaceChildren(sideArt(false, on));
    api.sideChanged?.();
    if (had) focus();
  }
  // Its tabs and its buttons; drawn again when they change.
  let tabsDrawn = '';
  function sideTabs(s: State) {
    const v = cur ? views[cur] : undefined, sd = v?.side;
    if (!v || !sd || !sideOn()) return;
    const all = sd.ids.map((id) => { const p = v.panes[id]!, name = paneName(s, p); return { id, name, pic: PIC[p.kind]!, title: p.kind === 'pics' ? s.threads.find((t) => t.id === p.thread)?.title ?? name : name }; }), sig = JSON.stringify([cur, sd.at, !!sd.full, all]);
    if (sig === tabsDrawn) return;
    const first = tabsDrawn === ''; tabsDrawn = sig;
    const a = document.activeElement as HTMLElement | null, had = sideHead.contains(a) ? a?.dataset.k : undefined, left = sideHead.querySelector('.k-tabs')?.scrollLeft ?? 0;
    const strip = h('span', { class: 'k-tabs bare sp-tabs', role: 'tablist', 'aria-label': 'Outputs' }, ...all.map(({ id, name, pic, title }) => {
      const x = h('button', { class: 'k-x', type: 'button', 'data-k': `sx-${id}`, 'aria-label': `Close ${name}` }, '×'), b = h('span', { class: 'k-tab', role: 'tab', 'data-k': `side-${id}`, 'aria-selected': String(id === sd.at), title }, h('span', { class: 'ti' }, bake(pic)), h('span', { class: 'tt' }, name), x);
      b.addEventListener('click', () => { sd.at = id; changed(); });
      x.addEventListener('click', (e) => { e.stopPropagation(); closePanes([id]); });
      return b;
    }));
    const btn = (k: string, label: string, pic: Node, run: (b: HTMLElement) => void) => { const b = h('button', { class: 'cb-i sm', type: 'button', 'data-k': k, 'aria-label': label, title: label }, pic); b.addEventListener('click', () => run(b)); return b; };
    const plus = btn('side-plus', 'New', bake('plus'), sidePlus); plus.setAttribute('aria-haspopup', 'menu'); plus.setAttribute('aria-expanded', 'false');
    sideHead.replaceChildren(strip, plus, h('span', { class: 'tgap' }), btn('side-full', sd.full ? 'Restore' : 'Expand', icon('zoom'), () => { if (sd.full) delete sd.full; else sd.full = true; changed(); }));   // it is closed by its one button, in the bar above, which the side never covers
    rove(strip); strip.scrollLeft = first ? 0 : left;
    strip.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    if (had) byKey(sideHead, had)?.focus({ preventScroll: true });
  }
  let sideDrawn = '';
  function renderSide(s: State) {
    laySide(s);
    const v = cur ? views[cur] : undefined, sd = v?.side, p = sd && v!.panes[sd.at];
    if (!p && !sideOn() && sideDrawn) { sideDrawn = ''; sideBody.replaceChildren(); }   // what was closed last
    if (!v || !sd || !sideOn()) return;
    sideTabs(s);
    const own = p && pieceOf(s, p), sig = JSON.stringify(p ? [cur, p.id] : [cur, '', outsOf(s, v)]);
    if (sig === sideDrawn && (!own || own.el.parentElement === sideBody)) return;
    sideDrawn = sig;
    // the name of a picture and the address of a page have a row of their own; a paper has its name in its tab
    if (p && own) { sideBody.replaceChildren(...(isPaper(p.kind) ? [] : [h('div', { class: `phd p-${p.kind}` }, ...own.head)]), own.el); return; }
    const all = launches();
    sideBody.replaceChildren(h('div', { class: 'sd-none' }, h('div', { class: 'k-hd' }, 'Outputs'), outputs(outsOf(s, v)), h('div', { class: 'k-hd' }, 'New'),
      h('div', { class: 'sp-empty live' }, ...sideNew(all).map(({ id, label, pic, key }) => bigButton(`side-new-${id}`, label, key, pic, () => openMine(outsOf(api.state(), v), { kind: id }))))));
  }
  const sideNew = (all = launches()) => SIDE_NEW.map((id) => { const [, label, key, pic] = all.find(([k]) => k === id)!; return { id, label: isPaper(id) ? paperTitle(id) : label, key: isPaper(id) ? key : '', pic }; });   // ⇧⌘B is the browser of the tree
  function sidePlus(b: HTMLElement) {
    const chat = outsOf(api.state(), view(api.state(), cur!));
    showMenu(b, 'New', [{ body: h('div', {}, h('div', { class: 'k-hd' }, 'Outputs'), outputs(chat)) }, '-', { head: 'New' }, ...sideNew().map(({ id, label, key, pic }): Row => ({ id: `side-${id}`, label, ...(key ? { key } : {}), icon: bake(pic), run: () => { closeMenus(); openMine(chat, { kind: id }); return false; } }))]);
  }
  // What a chat handed over (media.ts). A picture of it goes to the chat's pictures.
  function outputs(chat: string): HTMLElement {
    const box = h('div', { class: 'sd-outs' }, ...(chat ? [] : ['No chat here']));
    const reveal = async (out: string): Promise<string> => { const r = await post('reveal', { id: chat, out }); return r.ok ? '' : r.error || 'The desk did not answer'; };
    if (chat) void import('./media.ts').then((m) => box.replaceChildren(m.list(chat, sealed, reveal)), () => box.replaceChildren(noLoad('Outputs')));
    box.addEventListener('desk-pic', (e) => pressed(e, chat));
    return box;
  }
  // The owner opens something: it comes to the front and takes the keyboard. Where there is no room beside the chat it fills the window.
  function openMine(chat: string, made: Omit<Pane, 'id'>): Pane {
    const s = api.state(), v = view(s, cur!), p = bring(v, chat, made, true), sd = v.side;
    closeMenus();
    const there = !!tabOf(v, p.id);
    if (!there && room() && !layOf(s, sd!.chat).w) sd!.full = true;
    changed();
    if (there) focus(); else sideFocus();
    return p;
  }
  function sideFocus() {
    const v = cur ? views[cur] : undefined, own = v?.side && pieces.get(`${cur}/${v.side.at}`);
    if (!sideOn()) focus(); else if (own) own.piece.focus(); else sideBody.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  // The keyboard stays on the button, so that a second press undoes the first.
  function toggleSide() {
    if (!cur || !isLive()) return;
    const s = api.state(), v = view(s, cur), sd = (v.side ??= { ids: [], at: '', open: false });
    if (sideOn()) { sd.open = false; delete sd.full; changed(); return; }
    sd.open = true; sd.chat = outsOf(s, v);
    if (!layOf(s, sd.chat).w) sd.full = true;
    changed();
  }
  {
    const wide = (w: number) => { const sd = cur && views[cur]?.side; if (!sd) return; sd.w = Math.round(Math.min(layOf(api.state(), sd.chat).max, Math.max(SIDE_MIN, w))); laySide(); };
    let from = -1;   // the right edge of the side while its left one is dragged
    edge.addEventListener('pointerdown', (e) => { from = sideEl.getBoundingClientRect().right; edge.setPointerCapture(e.pointerId); e.preventDefault(); });
    edge.addEventListener('pointermove', (e) => { if (from >= 0) wide(from - e.clientX); });
    for (const k of ['pointerup', 'pointercancel']) edge.addEventListener(k, () => { if (from >= 0) { from = -1; save(); } });
    edge.addEventListener('keydown', (e) => { const d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0; if (d) { e.preventDefault(); wide(sideEl.offsetWidth + d); save(); } });
  }
  if (isLive()) picMenus();
  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { const was = sideOn(); laySide(); if (was !== sideOn()) render(); else look(); }) : null;
  sizes?.observe(body); if (!docked) sizes?.observe(drawer);

  // A wish that had to wait is looked at again when the keyboard goes elsewhere, and when there is more room.
  const look = () => { if (api.state().opens?.length) setTimeout(wanted); };
  for (const k of ['focusin', 'focusout'] as const) document.addEventListener(k, look);
  // Whether what a chat opens may come to the front of the side: not while the keyboard is in there, not over the pane that has it, and not where there is no room.
  function may(chat: string): boolean {
    if (sideOn()) return !inSide();
    const s = api.state(), l = layOf(s, chat), a = document.activeElement;
    return l.w > 0 && !(l.over && (tree.contains(a) || webs.contains(a)) && sideCovers(l.t, tabNow(s)!.focus, room(), l.w));
  }
  // What chats want brought up (desk/docs-open.ts): a document, or the pictures of a new answer, opens in the side once that chat is on the screen here. The page that takes it first opens it, and nothing takes the keyboard.
  // Where it may not open it is left, and the chat keeps its mark until it may. More of an answer whose pictures were closed opens nothing.
  const taken = new Set<string>(), goIn = (pane: string, at?: Place) => { if (at) pieces.get(`${cur}/${pane}`)?.piece.go?.(at); };
  function wanted() {
    const s = api.state(), v = cur ? views[cur] : undefined;
    if (gone || !v || !s.opens?.length || !isLive() || document.hidden || !(body.checkVisibility?.() ?? true)) return;
    for (const w of s.opens) {
      if (w.test) {   // the shell of a test machine that chat opened: a tab behind the one in front
        if (taken.has(w.id) || !shownIds(s).some((id) => v.panes[id]?.kind === 'agent' && v.panes[id]!.thread === w.chat)) continue;
        taken.add(w.id); const space = cur!;
        void post('opened', { id: w.id, at: 'tab' }).then((r) => {
          if (!r.ok) { taken.delete(w.id); return; } setOpens(api.state().opens?.filter((x) => x.id !== w.id)); if (!r.data || gone || cur !== space) return;
          const to = view(api.state(), space), at = to.at, tab = to.tabs[at], was = tab?.focus, pane: Pane = { id: nextId(to, 'p'), kind: 'term', test: w.doc, name: TESTS }; if (testIn(to, w.doc)) return;
          if (docked && tab) { addPane(to, pane); tab.focus = was!; } else { addTab(to, pane); to.at = at; } changed();   // docked, a tab is a layout with a name: a pane beside, and the keyboard stays where it is
        });
        continue;
      }
      const ids = shownIds(s), had = w.pics ? picsIn(v, w.chat) : docIn(v, w.doc), tab = had && tabOf(v, had.id), space = cur;
      const front = !!had && (tab ? ids.includes(had.id) : sideOn() && v.side!.at === had.id), here = ids.some((id) => v.panes[id]?.kind === 'agent' && v.panes[id]!.thread === w.chat);
      const now = front || (here && (w.pics && had ? !tab && !w.more && may(w.chat) : !!tab || !!w.more || may(w.chat)));
      if (taken.has(w.id) || !now || (!w.pics && !here)) continue;
      taken.add(w.id);
      void post('opened', { id: w.id, at: tab && tab !== v.tabs[v.at] ? 'tab' : 'screen' }).then((r) => {
        if (!r.ok) { taken.delete(w.id); return; }   // the desk did not hear it: the next look tries again
        setOpens(api.state().opens?.filter((x) => x.id !== w.id));   // its mark goes now, not with the next look
        if (!r.data || gone || cur !== space) return;
        if (w.pics && (front || w.more)) { picsOf(w.chat)?.pick(); return; }
        const p = bring(view(api.state(), space!), w.chat, w.pics ? { kind: 'pics', thread: w.chat } : { kind: w.design ? 'design' : w.model ? 'model' : w.slide ? 'slide' : w.board ? 'board' : w.data ? 'data' : w.sheet ? 'sheet' : 'doc', doc: w.doc }, false, may(w.chat));
        changed(); goIn(p.id, w.at);
        if (w.pics) picsOf(w.chat)?.pick();
      });
    }
  }
  const picsOf = (chat: string): PicsPiece | undefined => { const p = cur ? picsIn(view(api.state(), cur), chat) : undefined; return p && pieces.get(`${cur}/${p.id}`)?.piece as PicsPiece | undefined; };
  // A press on a picture in a chat or in its outputs (rich.ts, media.ts): one the chat gave the owner shows with its pictures.
  function pressed(e: Event, chat: string | undefined) {
    const one = given(e);
    if (!cur || !isLive() || !one || !chat) return;
    e.preventDefault(); openMine(chat, { kind: 'pics', thread: chat }); picsOf(chat)?.pick(one.src, one.name);
  }
  tree.addEventListener('desk-pic', (e) => { const p = cur ? views[cur]?.panes[(e.target as HTMLElement).closest('[data-pane]')?.getAttribute('data-pane') ?? ''] : undefined; if (p?.kind === 'agent') pressed(e, p.thread); });
  // Every change of what is shown: saved, the shell asks about its guard, drawn.
  function changed() { const v = cur ? views[cur] : undefined; if (v) tidy(v); save(); api.guardChanged(); render(); }
  // Floating, an empty tab only stands in for no tab at all: it goes as soon as another tab is there (a new terminal, an agent's tab).
  function tidy(v: SpaceView) {
    if (docked || v.tabs.length < 2 || !v.tabs.some(isEmpty)) return;
    const front = v.tabs[v.at];
    for (let i = v.tabs.length - 1; i >= 0; i--) if (isEmpty(v.tabs[i])) v.tabs.splice(i, 1);
    v.at = Math.max(0, v.tabs.indexOf(front!));
  }
  function focus() {
    const t = tabNow(api.state());
    if (!t) return;
    const id = t.zoom || t.focus, ap = agents.get(id), tp = termHosts.get(`${cur}/${id}`);
    if (ap) { ap.focus(); return; }
    if (tp) { tp.api.focus(); return; }
    const own = pieces.get(`${cur}/${id}`);
    if (own && tree.contains(own.piece.el)) { own.piece.focus(); return; }
    (tree.querySelector<HTMLElement>(`[data-pane="${id}"]`) ?? tree.querySelector<HTMLElement>('.eb'))?.focus({ preventScroll: true });
  }
  function setFocus(id: string) {
    const tab = tabNow(api.state());
    if (!tab || tab.focus === id) return;
    tab.focus = id;
    save();
    for (const q of tree.querySelectorAll('.pane')) q.classList.toggle('foc', q.getAttribute('data-pane') === id);
  }

  // ---- what the buttons do

  function split(id: string, dir: 'row' | 'col') {
    const s = api.state(), v = cur ? view(s, cur) : null, tab = v && tabNow(s);
    if (!v || !tab) return;
    splitPane(v, tab, id, dir);
    changed(); focus();
  }
  function toTab(id: string) {
    const s = api.state(), v = cur ? view(s, cur) : null, tab = v && tabNow(s);
    if (v && tab && dock(v, tab, id, { tab: true })) { changed(); focus(); }
  }
  function zoom(id: string) {
    const tab = tabNow(api.state());
    if (!tab) return;
    tab.zoom = tab.zoom === id ? '' : id;
    tab.focus = id;
    changed();
  }
  // Panes or tabs closed: the agents behind them keep running. When no tab is left the space starts over and the panel goes away.
  function closePanes(ids: string[]) {
    const s = api.state(), v = cur ? view(s, cur) : null;
    if (!v) return;
    const tab = tabNow(s), was = tab?.name ?? '', at = v.at, beside = ids.some((id) => v.side?.ids.includes(id));
    if (isLive() && !mayClose(ids, () => closeNow(ids))) return;
    closeNow(ids);
    function closeNow(ids: string[]) {
    if (!v || !cur) return;
    if (isLive()) for (const id of ids) if (v.panes[id]) remember({ id: '', tree: { k: 'p', id }, focus: id, zoom: '' }, !!v.side?.ids.includes(id));
    for (const id of ids) dropPane(v, id);
    // the last pane of a layout (of a tab, when it is the only one) leaves it empty: its place stays, with the grid in it
    if (tab && !v.tabs.includes(tab) && (docked || !v.tabs.length)) {
      tab.tree = { k: 'p', id: EMPTY }; tab.focus = EMPTY; tab.zoom = '';
      v.tabs.splice(Math.min(at, v.tabs.length), 0, tab);
      v.at = v.tabs.indexOf(tab);
    }
    afterClose(was);
    if (beside) sideFocus();
    }
  }
  // The empty tab of a space with nothing else in it: closed, the space is no longer held and the panel goes away.
  function leave() { closeMenus(); cur = null; menu = ''; sure = false; renderMenu(); render(); api.away(true); }
  function afterClose(was = '') {
    const s = api.state(), v = cur ? view(s, cur) : null;
    if (!v || !cur) return;
    if (docked) { settle(s, v, was); changed(); focus(); return; }   // a layout never goes: with no pane left it is the default again
    if (!v.tabs.length && isLive()) { v.tabs.push({ id: nextId(v, 't'), tree: { k: 'p', id: EMPTY }, focus: EMPTY, zoom: '' }); v.at = 0; changed(); focus(); return; }
    if (!v.tabs.length) { views[cur] = fresh(s, cur); changed(); api.away(true); return; }
    changed(); focus();
  }
  function openIn(make: () => Pane) {
    if (!cur) return;
    awake(view(api.state(), cur), make);
    changed(); focus();
  }
  // A new agent of the space, in a pane where `put` says; what went wrong shows on the button that was pressed.
  let making = false;
  async function newAgent(b: HTMLElement, put: (v: SpaceView, id: string) => void, runtime?: string) {
    const sp = spaceOf(api.state()), start = starter();
    if (!sp || !start || making) return;
    making = true; b.setAttribute('disabled', '');
    const r = await start({ project: sp.project, space: sp.id, ...(runtime ? { runtime } : {}) });
    making = false;
    if (!r.ok || !r.data) { b.removeAttribute('disabled'); b.title = r.error ?? 'failed'; (b.querySelector('.k-lb') ?? b.lastChild!).textContent = r.error ?? 'failed'; return; }
    closeMenu(); closeMenus();
    if (cur !== sp.id || !api.state().threads.some((t) => t.id === r.data!.id)) return;
    put(view(api.state(), cur), r.data.id);
    changed(); focus();
  }
  // ---- the + of a live space: what can be opened, each with its icon and its key (the same rows stand on an empty layout)
  const testIn = (v: SpaceView, id: string): Pane | undefined => Object.values(v.panes).find((p) => p.kind === 'term' && p.test === id);
  const inFront = (p: Omit<Pane, 'id'>, run?: Profile, beside = false) => {   // a tab of its own; docked, a pane beside the focused one, since a tab there is a layout with a name
    const v = view(api.state(), cur!), pane: Pane = { ...p, id: nextId(v, 'p') };
    if (run) runs.set(`${cur}/${pane.id}`, run);
    if (docked || beside) addPane(v, pane); else addTab(v, pane);
    changed(); focus();
  };
  const showAgent = (v: SpaceView, id: string) => { if (docked) putAgent(v, id); else v.at = v.tabs.indexOf(agentTab(v, id)); };
  let usual = 'claude';   // the program that Agent starts: Claude, or the first there is (live.ts, create)
  function launch(k: string, b: HTMLElement, runtime?: string): boolean | void {   // runtime: an agent of that program
    const s = api.state(), v = view(s, cur!);
    if (k === 'agent') {
      const idle = s.threads.find((t) => t.space === cur && blank.has(t.id) && t.real?.runtime === (runtime ?? usual));   // one nobody wrote to yet is as good as a new one
      if (!idle) { void newAgent(b, showAgent, runtime); return false; }
      showAgent(v, idle.id); changed(); focus();
    } else if (k === 'term') inFront({ kind: 'term' });
    else if (k === 'term-here') inFront({ kind: 'term', machine: HOME }, undefined, tree.clientWidth >= 760);   // a shell of this Mac with no fence, chosen on purpose: beside the focused pane, since Split only makes a fenced one; a tab of its own where that is too narrow
    else if (k === 'edit') inFront({ kind: 'file', file: '' });
    else if (isPaper(k)) openMine(outsOf(s, v), { kind: k });
    else if (k === 'web' || k === 'lab' || k === 'run') inFront({ kind: k });
    else if (k === 'diff' || k === 'services' || k === 'fence' || k === 'chat') {   // one of each is enough
      const i = v.tabs.findIndex((t) => paneIds(t.tree).some((id) => v.panes[id]?.kind === k && !v.panes[id]!.file));
      if (i < 0) { inFront(k === 'diff' ? { kind: k, file: '' } : { kind: k }); return; }
      v.at = i; changed(); focus();
    } else if (k === 'reopen') {
      const l = shut.get(cur!) ?? [], c = l.pop();
      if (!c) return;
      c.panes = c.panes.filter((p) => (p.kind !== 'agent' && p.kind !== 'pics') || s.threads.some((t) => t.id === p.thread));
      if (c.side) { const { id: _id, ...p } = c.panes[0] ?? { id: '' }; if (_id) openMine(outsOf(s, v), p as Omit<Pane, 'id'>); return; }
      if (docked) { for (const p of c.panes) addPane(v, { ...p, id: nextId(v, 'p') }); } else if (!reopen(v, c)) return;
      changed(); focus();
    }
  }
  // What can open here, in one order: the + menu and the empty layout both show this list.
  const launches = (): [string, string, string, string][] => [['agent', 'Agent', '⇧⌘A', 'agent'], ...(api.state().flows ? [['run', 'Workflow', '⇧⌘R', 'run'] as [string, string, string, string]] : []), ['term', 'Terminal', '⌃⇧`', 'term'], ...(far(spaceOf(api.state())) ? [] : [['term-here', 'Host terminal', '', 'term'] as [string, string, string, string]]), ['doc', 'Document', '⇧⌘D', 'docs'], ['sheet', 'Sheet', '⇧⌘X', 'sheets'], ['data', 'Data', '⇧⌘Y', 'data'], ['board', 'Board', '⇧⌘K', 'boards'], ['slide', 'Slides', '⇧⌘P', 'slides'], ['model', '3D', '⇧⌘M', 'solids'], ['design', 'Design', '⇧⌘U', 'designs'], ['edit', 'Editor', '⇧⌘E', 'edit'], ['diff', 'Diff', '⇧⌘G', 'diff'], ['web', 'Browser', '⇧⌘B', 'web'], ['services', 'Services', '⇧⌘S', 'services'], ['lab', 'Lab', '⇧⌘L', 'lab'], ['fence', 'Fence', '⇧⌘F', 'lock']];
  function openPlus(b: HTMLElement) {
    closeMenu();
    const sp = spaceOf(api.state()), away = far(sp);
    let others: { runtime: string; label?: string }[] = [];   // each other program that works on that machine, under Agent
    const rows = (): Part[] => [...launches().flatMap(([id, label, key, pic]): Part[] => [{ id, label, key, icon: bake(pic), run: (row) => launch(id, row) },
      ...(id === 'agent' && others.length ? [...others.map((k): Row => ({ id: `agent-${k.runtime}`, label: k.label ?? k.runtime, icon: bake(hasBake(k.runtime) ? k.runtime : 'agent'), run: (row) => launch('agent', row, k.runtime) })), '-' as const] : []),
      ...(away && id === 'term' ? [{ id: 'term-here', label: `Terminal on ${machineName(api.state(), HOME)}`, icon: bake('term'), run: (row: HTMLElement) => launch('term-here', row) }] : []),
      ...(id === (away ? 'term' : 'term-here') ? [{ id: 'tests', label: TESTS, icon: bake('box'), more: true, run: () => { void testMachines(m!); return false; } }] : [])]), '-',
      { id: 'reopen', label: 'Reopen closed tab', key: '⇧⌘T', icon: bake('reopen'), off: !shut.get(cur!)?.length, run: (row) => launch('reopen', row) },
      { id: 'archived', label: 'Archived agents', icon: bake('archive'), more: true, run: () => { void oldAgents(m!); return false; } }, '-',
      { id: 'terms', label: 'Terminal profiles', icon: bake('term'), more: true, run: () => { m!.set([{ head: 'Terminal profiles' }, ...profiles.map((p, i): Row => ({ id: `profile-${i}`, label: p.name, icon: profileIcon(p.run), run: () => inFront({ kind: 'term', name: p.name }, p) })), '-',
        { id: 'profiles', label: 'Edit profiles', icon: bake('gear'), run: () => { editProfiles(m!); return false; } }]); return false; } }];   // one step in: a program there is a shell, not a chat, though it has the same name. Of a space on another machine, a profile's shell runs there too
    const m: Menu | null = showMenu(b, 'New', rows());
    if (m && starter()) void runtimes(sp?.machine ?? HOME).then((l) => {
      const ok = l.filter((k) => k.ok);
      usual = (ok.find((k) => k.runtime === 'claude') ?? ok[0])?.runtime ?? usual; others = ok.filter((k) => k.runtime !== usual);
      if (others.length && m.el.querySelector('[data-k="m-agent"]')) m.set(rows());   // not over what was opened from it meanwhile
    });
  }
  // The test machine of this space (desk/engine/server/testmachine.ts): open one of a kind, or go to it and end it. A kind that cannot start says what is missing.
  async function testMachines(m: Menu) {
    const sp = spaceOf(api.state()); if (!sp) return;
    m.set([{ head: 'Looking' }]);
    const ask = (b: Record<string, unknown>) => post('term', { op: 'test', space: sp.id, ...b }), r = await ask({ do: 'look' }); if (!m.el.isConnected) return;
    const no = (row: HTMLElement, why?: string) => { row.removeAttribute('disabled'); row.querySelector('.k-lb')!.textContent = why ?? 'failed'; };
    const show = (id: string) => { const v = view(api.state(), sp.id), had = testIn(v, id), tab = had && tabOf(v, had.id); if (cur !== sp.id) return; if (!tab) { inFront({ kind: 'term', test: id, name: TESTS }); return; } v.at = v.tabs.indexOf(tab); tab.focus = had!.id; changed(); focus(); };
    if (!r.ok) { m.set([{ head: r.error ?? 'failed' }]); return; }
    const open = r.data.open as { id: string; label: string }[];
    m.set([{ head: TESTS }, ...(open.length ? open.flatMap((t): Part[] => [{ id: `test-${t.id}`, label: t.label, icon: bake('box'), run: () => show(t.id) },
      { id: `test-end-${t.id}`, label: 'End', icon: bake('halt'), run: (row) => { row.setAttribute('disabled', ''); void ask({ do: 'end', test: t.id }).then((e) => { if (e.ok) m.close(); else no(row, e.error); }); return false; } }])
      : (r.data.rows as { kind: string; label: string; note: string; off: boolean }[]).map((k): Part => ({ id: `test-${k.kind}`, label: k.label, icon: bake('box'), ...(k.note ? { note: k.note } : {}), off: k.off, run: (row) => {
        row.setAttribute('disabled', ''); void ask({ do: 'open', kind: k.kind }).then((e) => { if (!e.ok) { no(row, e.error); return; } m.close(); show(String(e.data.id)); }); return false; } })))]);
  }
  async function oldAgents(m: Menu) {
    const sp = spaceOf(api.state());
    if (!sp) return;
    m.set([{ head: 'Looking' }]);
    let l: { id: string; title: string; runtime: string; at: number }[] = [];
    try { const r = await fetch(`/live/archived?project=${encodeURIComponent(sp.project)}`); if (r.ok) l = await r.json(); } catch { /* none to show */ }
    if (!m.el.isConnected) return;
    m.set(l.length ? l.map((a): Row => ({ id: a.id, label: a.title, note: ago(a.at), icon: bake(hasBake(a.runtime) ? a.runtime : 'agent'), run: (row) => {
      row.setAttribute('disabled', '');
      void (globalThis as any).window.bakery.agents.restore(a.id).then((r: { ok: boolean; error?: string }) => {
        if (!r.ok) { row.querySelector('.k-lb')!.textContent = r.error ?? 'failed'; return; }
        m.close();
        const t = api.state().threads.find((x) => x.id === a.id);
        if (t) api.nav('thread', a.id);
      });
      return false;
    } })) : [{ head: 'No archived agents' }], l.length > 8 ? 'Find an agent' : undefined);
  }
  // The profiles, as rows of a name and a command. Kept by the desk's server.
  function editProfiles(m: Menu) {
    const err = h('div', { class: 'cerr', role: 'alert', hidden: '' }), list = h('div', { class: 'pf-list' });
    const line = (p: Profile) => {
      const name = h('input', { class: 'k-find', type: 'text', 'aria-label': 'Name', placeholder: 'Name', maxlength: '40' }), run = h('input', { class: 'k-find run', type: 'text', 'aria-label': 'Command', placeholder: 'Command', maxlength: '500', spellcheck: 'false' }), x = h('button', { class: 'k-x', type: 'button', 'aria-label': 'Remove' }, '×');
      name.value = p.name; run.value = p.run;
      const el = h('div', { class: 'pf' }, name, run, x);
      x.addEventListener('click', () => el.remove());
      return el;
    };
    list.append(...profiles.map(line));
    const add = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': 'pf-add' }, 'Add'), ok = h('button', { class: 'k-btn go sm', type: 'submit', 'data-k': 'pf-save' }, 'Save');
    add.addEventListener('click', () => { const l = line({ name: '', run: '' }); list.append(l); l.querySelector('input')!.focus(); });
    const form = h('form', { class: 'pf-form' }, h('div', { class: 'k-hd' }, 'Terminal profiles'), list, err, h('div', { class: 'pf-ft' }, add, h('span', { class: 'grow' }), ok));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const l = [...list.children].map((r) => { const [a, b] = r.querySelectorAll('input'); return { name: a!.value.trim(), run: b!.value.trim() }; }).filter((p) => p.name || p.run), r = await post('profiles', { list: l });
      if (r.ok) { profiles = r.data; m.close(true); } else { err.hidden = false; err.textContent = r.error ?? 'failed'; }
    });
    m.set([{ body: form }]);
  }
  // The keys of the rows, while the panel is out. ⌘L: the message of the agent in front.
  const hot = (e: KeyboardEvent) => {
    if (!cur || !isLive() || e.altKey || e.repeat || !(body.checkVisibility?.() ?? true)) return;
    const k = e.key.toLowerCase(), id = e.ctrlKey && e.shiftKey && !e.metaKey && e.code === 'Backquote' ? 'term' : e.metaKey && e.shiftKey && !e.ctrlKey ? ({ a: 'agent', d: 'doc', x: 'sheet', y: 'data', k: 'board', p: 'slide', m: 'model', u: 'design', e: 'edit', g: 'diff', b: 'web', s: 'services', l: 'lab', f: 'fence', r: api.state().flows ? 'run' : '', t: 'reopen' } as Record<string, string>)[k] : '';
    if (id) { e.preventDefault(); e.stopPropagation(); closeMenus(); launch(id, bar.querySelector<HTMLElement>('[data-k="plus"]') ?? tree); return; }
    if (!e.metaKey || e.shiftKey || e.ctrlKey || (k !== 'l' && k !== 'w')) return;
    const tab = tabNow(api.state());
    const web = inSide() && sideBody.querySelector<HTMLElement>('.web-at');
    if (k === 'w' && inSide() && views[cur]!.side!.at) { e.preventDefault(); closePanes([views[cur]!.side!.at]); return; }
    if (k === 'l' && web) { e.preventDefault(); web.focus(); return; }
    if (k === 'w') { if (tab) { e.preventDefault(); if (!isEmpty(tab)) closePanes([tab.zoom || tab.focus]); else if (!docked) leave(); } return; }   // the desk's app only: a browser closes its own tab
    const at = tab && views[cur]!.panes[tab.focus]?.kind === 'web' ? tree.querySelector<HTMLElement>(`[data-pane="${tab.focus}"] .web-at`) : null;
    if (at) { e.preventDefault(); at.focus(); return; }
    const ap = tab && (agents.get(tab.focus) ?? shownIds(api.state()).map((x) => agents.get(x)).find(Boolean));
    if (ap) { e.preventDefault(); ap.focus(); }
  };
  document.addEventListener('keydown', hot, true);
  // ⌘F: find in the chat, from anywhere in its pane, or from nowhere (the page itself) for the chat in front. An editor, a terminal or a page keeps its own.
  const findKey = (e: KeyboardEvent) => {
    if (!cur || !e.metaKey || e.shiftKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== 'f' || !(body.checkVisibility?.() ?? true)) return;
    const t = e.target as Element | null, page = t === document.body || t === document.documentElement, tab = tabNow(api.state());
    const id = t && tree.contains(t) ? t.closest('[data-pane]')?.getAttribute('data-pane') : page ? tab?.zoom || tab?.focus : '', ap = id ? agents.get(id) : undefined;
    if (ap) { e.preventDefault(); e.stopPropagation(); ap.find(); }
  };
  document.addEventListener('keydown', findKey, true);
  const openWeb = (e: Event) => { if (cur && isLive()) openMine(outsOf(api.state(), view(api.state(), cur)), { kind: 'web', url: String((e as CustomEvent).detail ?? '') }); };   // app.mjs: a link of a chat or a page, opened in a new tab
  document.addEventListener('desk-web', openWeb);
  const openFence = () => {   // a label of a chat or a terminal (fence.ts): the pane comes beside it, or to the front when it is open
    if (!cur || !isLive()) return;
    const v = view(api.state(), cur), tab = v.tabs[v.at], has = v.tabs.some((t) => paneIds(t.tree).some((id) => v.panes[id]?.kind === 'fence'));
    if (has || !tab || docked || tree.clientWidth < 760) { launch('fence', tree); return; }
    splitAt(v, tab, tab.focus, 'row', { id: nextId(v, 'p'), kind: 'fence', file: '' }); changed(); focus();
  };
  document.addEventListener('desk-fence', openFence);
  if (isLive()) void loadProfiles();

  // The empty layout: four big buttons. Agent: the space's first agent, or a new one in a demo space (a real space makes none, so it has no such button).
  function bigButton(k: string, label: string, key: string, pic: string, run: (b: HTMLElement) => void): HTMLElement {
    const b = h('button', { class: 'k-btn big eb', type: 'button', 'data-k': k, title: `${label} ${key}`.trim(), 'aria-label': label }, bake(pic, 3), h('span', { class: 'k-lb' }, label), ...(key ? [h('kbd', { class: 'k-key' }, key)] : []));
    b.addEventListener('click', () => run(b));
    return b;
  }
  function emptyEl(s: State): HTMLElement {
    if (isLive()) return h('div', { class: 'sp-empty live' }, ...launches().map(([id, label, key, pic]) => { const b = bigButton(`empty-${id}`, label, key, pic, () => launch(id, b)); b.dataset.empty = id; return b; }));
    const real = !!spaceOf(s)?.path;
    const eb = (k: string, label: string, act: () => void) => {
      const b = h('button', { class: 'k-btn big eb', 'data-k': `empty-${k}`, 'data-empty': k, title: label, 'aria-label': label }, icon(k === 'files' ? 'file' : k === 'changes' ? 'branch' : k), label);
      b.addEventListener('click', act);
      return b;
    };
    const into = (p: (v: SpaceView) => Pane | null) => () => {
      const v = cur ? view(api.state(), cur) : null, q = v && p(v);
      if (v && q) { addPane(v, q); changed(); focus(); }
    };
    const drawer = (kind: 'files' | 'changes') => () => { if (docked) api.openDrawer?.(kind); else setDrawer(kind); };
    return h('div', { class: 'sp-empty' },
      ...(real && !firstAgent(s) && starter() ? [(() => { const b = eb('agent', 'Agent', () => { void newAgent(b, (v, id) => putAgent(v, id)); }); return b; })()] : []),
      ...(firstAgent(s) || !real ? [eb('agent', 'Agent', into((v) => { const id = firstAgent(api.state()) || addAgent(cur!); return id ? { id: nextId(v, 'p'), kind: 'agent', thread: id } : null; }))] : []),
      eb('term', 'Terminal', into((v) => ({ id: nextId(v, 'p'), kind: 'term' }))), eb('files', 'Files', drawer('files')), eb('changes', 'Changes', drawer('changes')));
  }

  // ---- the menus: + (new agent, new terminal) and ... (delete space, pressed twice)
  let menu: '' | 'plus' | 'more' = '', sure = false, dirty = false, note = '';   // dirty: git refused to delete a worktree with changes, so the menu offers the button that discards them
  const trigger = () => bar.querySelector<HTMLElement>(`[data-k="${menu === 'more' ? 'more' : 'plus'}"]`);
  function openMenu(m: 'plus' | 'more') {
    const was = menu;
    menu = was === m ? '' : m; sure = false; dirty = false; note = '';
    renderBar(api.state());
    renderMenu();
    if (menu) menuEl.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); else bar.querySelector<HTMLElement>(`[data-k="${m}"]`)?.focus({ preventScroll: true });
  }
  function closeMenu(back = false) {
    if (!menu) return;
    const t = trigger();
    menu = ''; sure = false; dirty = false; note = '';
    renderBar(api.state());
    renderMenu();
    if (back) bar.querySelector<HTMLElement>(`[data-k="${t?.dataset.k}"]`)?.focus({ preventScroll: true });
  }
  function renderMenu() {
    menuEl.hidden = !menu; menuEl.classList.toggle('k-menu', !!menu);   // a .k-menu in the page is an open one
    const items: [string, string][] = menu === 'plus' ? [...(spaceOf(api.state())?.path && !starter() ? [] : [['agent', 'New agent'] as [string, string]]), ['term', 'New terminal']] : menu === 'more' ? [['delete', 'Delete space']] : [];
    menuEl.replaceChildren(...items.map(([k, label]) => {
      const b = h('button', { class: 'k-mi', type: 'button', role: 'menuitem', 'data-k': `m-${k}` }, label);
      b.addEventListener('click', () => pick(k, b));
      return b;
    }), ...(menu === 'more' && dirty ? [(() => { const b = h('button', { class: 'k-btn stop sm', type: 'button', role: 'menuitem', 'data-k': 'm-force' }, 'Discard changes and delete'); b.addEventListener('click', () => pick('force', b)); return b; })()] : []),
    ...(menu === 'more' && note ? [h('div', { class: 'menu-note', role: 'presentation', 'data-k': 'm-note' }, note)] : []));
  }
  // what the delete question says of a space with changes: they go to the Trash (node/trash.ts), what git ignores does not. Another machine has no Trash yet: nothing said
  async function keptNote(id: string): Promise<string> {
    const r = await (globalThis as any).window?.bakery?.git?.ignored?.(id).catch(() => null), l: string[] = r?.ok && Array.isArray(r.data) ? r.data : null;
    return !l ? '' : `Changes go to the Trash.${l.length ? ` Not kept: ${l.slice(0, 4).join(', ')}${l.length > 4 ? ', …' : ''}` : ''}`;
  }
  // a worktree goes through the action (so it is logged); git refuses one with changes, and only the second button forces it
  async function removeReal(id: string, force: boolean) {
    const e = await act('space.delete', force ? { space: id, force: 'yes' } : { space: id }, 'you');
    if (e.ok) { closeMenu(); return; }
    dirty = e.text === 'has changes'; note = dirty ? await keptNote(id) : e.text;
    renderMenu();
  }
  function pick(k: string, b: HTMLElement) {
    const s = api.state(), v = cur ? view(s, cur) : null;
    if (!cur || !v) return;
    if (k === 'force') { void removeReal(cur, true); return; }
    if (k === 'delete') {
      if (!sure) { sure = true; b.textContent = 'Sure? Delete space'; return; }   // the second press is the deliberate one
      if (spaceOf(s)?.path) { void removeReal(cur, false); return; }
      closeMenu();
      deleteSpace(cur);   // the store event brings state() here, which lets go of the space and puts the panel away
      return;
    }
    if (k === 'agent' && spaceOf(s)?.path) { void newAgent(b, (v, id) => { v.at = v.tabs.indexOf(agentTab(v, id)); }); return; }
    closeMenu();
    if (k === 'agent') {
      const id = addAgent(cur);
      if (!id) return;
      v.at = v.tabs.indexOf(agentTab(v, id));
    } else termTab(v);
    changed(); focus();
  }
  // Escape closes a menu before it puts the panel away; arrows move through it; a press outside closes it.
  const keys = (e: KeyboardEvent) => {
    if (!menu) return;
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); return; }
    const items = [...menuEl.querySelectorAll<HTMLElement>('button')], i = items.indexOf(document.activeElement as HTMLElement);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]!.focus({ preventScroll: true }); }
  };
  const outside = (e: Event) => { const t = e.target as Element | null; if (menu && t && !menuEl.contains(t) && !t.closest?.('[data-k="plus"], [data-k="more"]')) closeMenu(); };
  bar.addEventListener('keydown', keys);
  body.addEventListener('keydown', keys);
  document.addEventListener('pointerdown', outside, true);

  // ---- docking: the handle in the middle of a pane header drags it onto a half of another pane, or onto the tab row
  let dnd: { id: string; to: Drop | null } | null = null;
  const hit = (el: Element, e: PointerEvent) => { const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.left + r.width && e.clientY >= r.top && e.clientY < r.top + r.height ? r : null; };
  function dropAt(e: PointerEvent, src: string): (Drop & { r?: DOMRect }) | null {
    if (!docked && hit(bar, e)) return { tab: true };
    if (sideOn() && hit(sideEl, e)) return null;   // the panes under the side are not in sight
    for (const el of tree.querySelectorAll('.pane')) {
      const pn = el.getAttribute('data-pane')!, r = pn !== src && hit(el, e);
      if (r && r.width > 0 && r.height > 0) return { pn, side: dropSide((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height), r };
    }
    return null;
  }
  function paintDrop(to: (Drop & { r?: DOMRect }) | null) {
    bar.classList.toggle('drop', !!to?.tab);
    dropEl.hidden = !(to && !to.tab);
    if (!to || to.tab || !to.r) return;
    const o = body.getBoundingClientRect(), r = to.r, v = to.side === 'left' || to.side === 'right';
    Object.assign(dropEl.style, {
      left: `${Math.round(r.left - o.left + (to.side === 'right' ? r.width / 2 : 0))}px`, top: `${Math.round(r.top - o.top + (to.side === 'bottom' ? r.height / 2 : 0))}px`,
      width: `${Math.round(v ? r.width / 2 : r.width)}px`, height: `${Math.round(v ? r.height : r.height / 2)}px`,
    });
  }
  // the bar of a pane is its handle: pressed on any part that is not a control, it drags the pane; a double-click there expands or restores it
  const free = (t: EventTarget | null): boolean => { const e = t as Element | null; return !!e?.closest && !e.closest('button, input, textarea, select, a, [role="button"], .tp-name, .tp-ren'); };
  function wireBar(bar: HTMLElement, id: string) {
    wireDrag(bar, id);
    bar.addEventListener('dblclick', (e) => { if (free(e.target)) zoom(id); });
  }
  function wireDrag(mid: HTMLElement, id: string) {
    mid.addEventListener('pointerdown', (e) => { if (e.button || !free(e.target)) return; dnd = { id, to: null }; mid.closest('.pane')?.classList.add('drag'); mid.setPointerCapture(e.pointerId); e.preventDefault(); });
    mid.addEventListener('pointermove', (e) => { if (dnd?.id === id) { dnd.to = dropAt(e, id); paintDrop(dnd.to); } });
    mid.addEventListener('pointercancel', () => { dnd = null; paintDrop(null); mid.closest('.pane')?.classList.remove('drag'); });
    mid.addEventListener('pointerup', (e) => {
      if (dnd?.id !== id) return;
      const to = dropAt(e, id), s = api.state(), v = cur ? view(s, cur) : null, tab = v && tabNow(s);
      dnd = null; paintDrop(null); mid.closest('.pane')?.classList.remove('drag');
      if (to && v && tab && dock(v, tab, id, to.tab ? { tab: true } : { pn: to.pn, side: to.side })) { changed(); focus(); }
    });
  }

  return {
    show(space, agent) {
      const s = api.state();
      if (!s.spaces.some((x) => x.id === space)) return;
      if (space !== cur) closeMenus();
      if (space !== cur) { for (const ap of agents.values()) ap.dispose(); agents.clear(); for (const d of diffs.values()) d.piece.dispose(); diffs.clear(); dropGd(); }
      cur = space;
      if (isLive()) void runtimes(spaceOf(api.state())?.machine ?? HOME);   // asked for now, so that the rows of the + menu do not move under the pointer when they come
      menu = ''; sure = false; renderMenu();
      prune(s, view(s, space));
      const v = view(s, space);
      if (docked) settle(s, v);
      if (agent && s.threads.some((t) => t.id === agent && t.space === space)) {
        if (docked) { putAgent(v, agent); changed(); return; }
        const tab = agentTab(v, agent);
        v.at = v.tabs.indexOf(tab);
        tab.focus = paneIds(tab.tree).find((id) => v.panes[id]?.thread === agent) ?? tab.focus;
        if (tab.zoom && tab.zoom !== tab.focus) tab.zoom = '';
      }
      changed();
    },
    space: () => cur,
    guard(s) {
      if (!cur || !views[cur]) return false;
      const v = views[cur]!;
      return shownIds(s).some((id) => { const p = v.panes[id]; return p?.kind === 'agent' && guardOf(s, p.thread!); });
    },
    state(s) {
      // A space that left the state (deleted here, a child of one, or its project left the registry every window shares) is erased from storage too:
      // a saved view would keep its terminals from every later start sweep.
      const left = Object.keys(views).filter((id) => id !== cur && !s.spaces.some((x) => x.id === id));
      for (const id of left) delete views[id];
      if (left.length) save(...left);
      for (const id of [...lists.keys(), ...dirsOpen.keys(), ...asked.keys()]) if (!s.spaces.some((x) => x.id === id)) forget(id);
      gcTerms();
      if (cur && !s.spaces.some((x) => x.id === cur)) {   // its space was deleted
        const gone = cur;
        delete views[cur]; forget(cur); cur = null; menu = ''; sure = false;
        save(gone); renderMenu(); render(); api.away();
        return;
      }
      if (cur && prune(s, view(s, cur))) { if (docked) settle(s, view(s, cur)); save(); }
      if (treeSig(s) !== drawn) { api.guardChanged(); render(); }
      else {
        if (barSig(s) !== barDrawn) renderBar(s);
        if (drawerSig(s) !== drawerDrawn) renderDrawer(s);
        renderSide(s);
      }
      for (const ap of agents.values()) ap.state(s);
      for (const p of pieces.values()) p.piece.state?.(s);
      wanted();
    },
    delta(s, ev) {
      if (ev.type === 'thread.line') for (const ap of agents.values()) ap.line(s, ev);
    },
    focus,
    layouts() {
      const v = cur ? views[cur] : undefined, names = namesOf(api.state());
      return { names, at: v ? names.indexOf(v.tabs[v.at]?.name ?? '') : -1 };
    },
    layout(i) {
      const s = api.state(), v = cur ? view(s, cur) : null, name = namesOf(s)[i];
      if (!v || !name) return;
      settle(s, v);
      v.at = v.tabs.findIndex((t) => t.name === name);
      changed(); focus();
    },
    saveLayoutAs(name) {
      const s = api.state(), v = cur ? view(s, cur) : null, sp = spaceOf(s), tab = v && saveLayout(v, name);
      if (!tab || !sp) return;
      addName(sp.project, tab.name!);
      changed(); focus();
    },
    resetLayout() {
      const s = api.state(), v = cur ? view(s, cur) : null;
      if (!v || !v.tabs[v.at]) return;
      resetLayout(v, firstAgent(s));
      changed(); focus();
    },
    run: (id) => { if (!cur) return; const v = view(api.state(), cur), p = Object.values(v.panes).find((x) => x.kind === 'run' && x.run === id), t = p && tabOf(v, p.id); if (!p || !t) { inFront({ kind: 'run', run: id }); return; } v.at = v.tabs.indexOf(t); t.focus = p.id; t.zoom = ''; changed(); focus(); },
    doc: (chat, doc, kind = 'doc', at) => {
      if (!cur || !isLive()) return false;
      const s = api.state(), v = view(s, cur);
      if (chat && !shownIds(s).some((id) => v.panes[id]?.kind === 'agent' && v.panes[id]!.thread === chat)) return false;
      goIn(openMine(chat, { kind, doc }).id, at);
      return true;
    },
    file: (path) => { if (cur) inFront({ kind: 'file', file: path }); },
    open: (what) => { if (cur) launch(what, body); },
    plus: (from) => { if (cur) openPlus(from); },
    drawer: setDrawer,
    drawerKind: () => (cur ? views[cur]?.drawer ?? '' : ''),
    side: toggleSide, sideOn,
    add(kind, agent) {
      const s = api.state(), v = cur ? view(s, cur) : null;
      if (!v) return;
      if (kind === 'agent') {
        if (!agent || !s.threads.some((t) => t.id === agent && t.space === cur)) return;
        putAgent(v, agent);
      } else addPane(v, { id: nextId(v, 'p'), kind: 'term' });
      changed(); focus();
    },
    dispose() {
      gone = true; sizes?.disconnect();
      if (typeof removeEventListener === 'function') { removeEventListener('focus', onFocus); removeEventListener('storage', onStorage); }
      for (const ap of agents.values()) ap.dispose();
      agents.clear();
      for (const d of diffs.values()) d.piece.dispose();
      diffs.clear();
      dropGd();
      for (const t of termHosts.values()) t.api.dispose();   // the views go, the shells stay for the next panel
      termHosts.clear();
      for (const k of ['focusin', 'focusout'] as const) document.removeEventListener(k, look);
      document.removeEventListener('visibilitychange', onSeen); document.removeEventListener('desk-fence', openFence); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', hot, true); document.removeEventListener('keydown', findKey, true); document.removeEventListener('desk-web', openWeb);
      for (const p of pieces.values()) p.piece.dispose();
      pieces.clear();
    },
  };
}
