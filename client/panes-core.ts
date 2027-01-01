// Pure: the tabs of a space and the tree of split panes in each tab. No DOM, no storage.
// The space panel (space-panel.ts) keeps one SpaceView per space and saves the ones it changed under SPACES_KEY (mergeSave).
//
// Interface (wave 2 adds to it and keeps these):
//   Pane, Tree, Tab, SpaceView, Views, SPACES_KEY
//   paneIds(tree), without(tree, id), graft(tree, id, node), splitAt(view, tab, pane, dir, newPane)
//   nextId(view, prefix), agentTab(view, thread), fresh(state, space), mergeViews(state, saved)
// Added by the space panel (all pure, all on the view they are given):
//   nodeOf, setRatio, tabOf, addTab, termTab, splitPane, dropPane, closeTab, openPane, dock, dropSide
//   Side, bring, across, sideLay, sideCovers: the side at the right edge of a space, for pictures, papers and pages
//   paneName, tabTitle, tabAgent, baseName, dirName, pending, codeOf, hunkLines, termRun
// Added by the project window (pure): layouts are the tabs of a space, given names
//   LAYOUTS_KEY, LAYOUT_MAX, layoutNames, addLayoutName, ensureLayouts, saveLayoutAs, resetLayout, fileTree, fileRows
// Added by real git (pure): primary, lastLine, hunkNumbers
import { stateOf } from './types.ts';
import type { Change, GitStatus, Hunk, State } from './types.ts';

export type PaneKind = 'agent' | 'term' | 'file' | 'diff' | 'web' | 'services' | 'lab' | 'run' | 'fence' | 'doc' | 'sheet' | 'data' | 'board' | 'slide' | 'model' | 'design' | 'pics' | 'chat';   // file with no name: the search for one; diff with no file: every change of the space
// thread: the agent of an agent pane, and the one whose pictures a pics pane shows. file: the file of a file or diff pane.
// att: the agent pane a terminal is attached to (it goes away with it); was: the one it was attached to, so it can attach again.
// name: what the terminal in front of a terminal pane is called (the pane shows it; 'zsh' while it has none).
export interface Pane { id: string; kind: PaneKind; thread?: string; file?: string; att?: string; was?: string; name?: string; url?: string; machine?: string; run?: string; doc?: string; test?: string }   // url: the page of a web pane; doc: the document of a doc pane, the sheet of a sheet pane, the look of a data pane (none: the page picks one); machine: where a terminal's shells run when that is not its space's machine (picked on purpose)
// A leaf names a pane; a split holds two trees side by side (row) or stacked (col), r the share of a (0.1 to 0.9).
export type Tree = { k: 'p'; id: string } | { k: 's'; id: string; dir: 'row' | 'col'; r: number; a: Tree; b: Tree };
// focus and zoom are pane ids; zoom '' when none. name: the layout this tab is (trimmed, 24 characters at most); none for a plain tab.
export interface Tab { id: string; tree: Tree; focus: string; zoom: string; name?: string }
// The side of a space: its panes stand in no tab. ids: in the order of its tabs; at: the one in front ('' when it is empty); full: it fills the window;
// w: the width the owner gave it in px; chat: the chat it was opened for, which it never lies over.
export interface Side { ids: string[]; at: string; open: boolean; full?: boolean; w?: number; chat?: string }
export interface SpaceView { tabs: Tab[]; at: number; drawer: '' | 'files' | 'changes'; panes: Record<string, Pane>; side?: Side }
export type Views = Record<string, SpaceView>;   // by space id

export const SPACES_KEY = 'bakery.spaces.v1';
export const LAYOUTS_KEY = 'bakery.layouts.v1';   // { [project]: string[] }: the layout names of each project
export const LAYOUT_MAX = 24;
const KINDS: readonly string[] = ['agent', 'term', 'file', 'diff', 'web', 'services', 'lab', 'run', 'fence', 'doc', 'sheet', 'data', 'board', 'slide', 'model', 'design', 'pics', 'chat'];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const cleanName = (n: unknown): string => (typeof n === 'string' ? n.trim().slice(0, LAYOUT_MAX).trim() : '');
const isId = (v: unknown): v is string => typeof v === 'string' && /^[\w.-]{1,40}$/.test(v);

export const paneIds = (t: Tree): string[] => (t.k === 'p' ? [t.id] : [...paneIds(t.a), ...paneIds(t.b)]);

// The tree minus one pane: its sibling takes the room. Null when nothing is left.
export function without(t: Tree, id: string): Tree | null {
  if (t.k === 'p') return t.id === id ? null : t;
  const a = without(t.a, id), b = without(t.b, id);
  return a && b ? { ...t, a, b } : a ?? b;
}

// The place of pane `id` is taken by `n`.
export function graft(t: Tree, id: string, n: Tree): Tree {
  if (t.k === 'p') return t.id === id ? n : t;
  return { ...t, a: graft(t.a, id, n), b: graft(t.b, id, n) };
}

// An id not yet used in the view (nor in extra), as prefix + number.
export function nextId(v: SpaceView, prefix: string, extra: Iterable<string> = []): string {
  const used = new Set([...Object.keys(v.panes), ...v.tabs.map((t) => t.id), ...v.tabs.flatMap((t) => nodeIds(t.tree)), ...extra]);
  let n = 1;
  while (used.has(prefix + n)) n++;
  return prefix + n;
}
const nodeIds = (t: Tree): string[] => (t.k === 'p' ? [] : [t.id, ...nodeIds(t.a), ...nodeIds(t.b)]);

// The new pane goes beside (row) or under (col) pane `id` of the tab, and takes the focus.
export function splitAt(v: SpaceView, tab: Tab, id: string, dir: 'row' | 'col', p: Pane): void {
  v.panes[p.id] = p;
  tab.tree = graft(tab.tree, id, { k: 's', id: nextId(v, 's'), dir, r: 0.5, a: { k: 'p', id }, b: { k: 'p', id: p.id } });
  tab.zoom = '';
  tab.focus = p.id;
}

// The tab that holds the agent's pane; when none does, a new tab with it, added last. Its index is v.tabs.indexOf(tab).
export function agentTab(v: SpaceView, thread: string): Tab {
  const has = (t: Tab) => paneIds(t.tree).some((id) => v.panes[id]?.kind === 'agent' && v.panes[id]?.thread === thread);
  const found = v.tabs.find(has);
  if (found) return found;
  const p: Pane = { id: nextId(v, 'p'), kind: 'agent', thread };
  v.panes[p.id] = p;
  const tab: Tab = { id: nextId(v, 't'), tree: { k: 'p', id: p.id }, focus: p.id, zoom: '' };
  v.tabs.push(tab);
  return tab;
}

// The agent of a space to show first: one that needs the person, else one that works, else the first.
export function firstOf(s: State, space: string): string {
  const l = s.threads.filter((t) => t.space === space);
  return (l.find((t) => t.status === 'needs') ?? l.find((t) => t.status === 'working') ?? l[0])?.id ?? '';
}
// Files for a word: the name that starts with it, then the name that holds it, then the path; the shortest first.
export function rankFiles(all: string[], word: string): string[] {
  if (!word) return all;
  const at = (f: string) => { const p = f.toLowerCase(), n = p.slice(p.lastIndexOf('/') + 1); return n.startsWith(word) ? 0 : n.includes(word) ? 1 : p.includes(word) ? 2 : 9; };
  return all.map((f) => [at(f), f] as const).filter(([n]) => n < 9).sort(([a, x], [b, y]) => a - b || x.length - y.length || x.localeCompare(y)).map(([, f]) => f);
}

// A space seen for the first time: one tab for each of its agents, or one shell tab when it has none.
// v: what is left of it when its last tab is gone, which is its side.
export function fresh(s: State, space: string, v: SpaceView = { tabs: [], at: 0, drawer: '', panes: {} }): SpaceView {
  if (!s.demo && s.spaces.find((x) => x.id === space)?.path) { const t = firstOf(s, space); if (t) agentTab(v, t); else v.tabs.push({ id: 't1', tree: { k: 'p', id: 'empty' }, focus: 'empty', zoom: '' }); return v; }   // live: the one agent that matters most; the others open when they are asked for
  for (const t of s.threads) if (t.space === space) agentTab(v, t.id);
  if (!v.tabs.length) termTab(v);
  return v;
}

function cleanTree(t: unknown, panes: Record<string, Pane>, seen: Set<string>): Tree | null {
  if (!isObj(t) || !isId(t.id)) return null;
  if (t.k === 'p') {
    if (!panes[t.id] || seen.has(t.id)) return null;
    seen.add(t.id);
    return { k: 'p', id: t.id };
  }
  if (t.k !== 's' || (t.dir !== 'row' && t.dir !== 'col')) return null;
  const a = cleanTree(t.a, panes, seen), b = cleanTree(t.b, panes, seen);
  const r = typeof t.r === 'number' && Number.isFinite(t.r) ? Math.min(0.9, Math.max(0.1, t.r)) : 0.5;
  return a && b ? { k: 's', id: t.id, dir: t.dir, r, a, b } : a ?? b;
}

function cleanSide(x: unknown, panes: Record<string, Pane>, seen: Set<string>): Side | undefined {
  if (!isObj(x)) return undefined;
  const ids: string[] = [];
  for (const id of Array.isArray(x.ids) ? x.ids : []) if (isId(id) && !seen.has(id) && (isPaper(panes[id]?.kind) || panes[id]?.kind === 'pics' || panes[id]?.kind === 'web')) { seen.add(id); ids.push(id); }
  return { ids, at: ids.includes(x.at as string) ? x.at as string : ids[0] ?? '', open: x.open === true, ...(x.open === true && x.full === true ? { full: true } : {}),
    ...(typeof x.w === 'number' && Number.isFinite(x.w) && x.w > 0 ? { w: Math.round(x.w) } : {}), ...(typeof x.chat === 'string' && x.chat ? { chat: x.chat } : {}) };
}

// Once, for a view saved before there was a side: the papers and the pictures that share a tab with a chat go into the side, the last of them in front, open when one of them stood in the tab in front.
// All else stays. A view with papers or pictures has a side from then on, so what the owner puts beside a chat later is left there.
function intoSide(v: SpaceView): void {
  const moves = (id: string) => isPaper(v.panes[id]?.kind) || v.panes[id]?.kind === 'pics';
  if (!Object.keys(v.panes).some(moves)) return;
  const sd = (v.side ??= { ids: [], at: '', open: false });
  for (const tab of v.tabs) {
    const all = paneIds(tab.tree), chat = all.find((id) => v.panes[id]?.kind === 'agent'), ids = chat ? all.filter(moves) : [];
    for (const id of ids) { leave(tab, id); sd.ids.push(id); sd.at = id; }
    if (ids.length && tab === v.tabs[v.at]) { sd.open = true; sd.chat = v.panes[chat!]!.thread!; }
  }
}

// Pure. Every window saves into the same localStorage keys: the stored object with only the keys this window changed (dirty) replaced
// from its own copy `mine` (a dirty key `mine` lacks is deleted), so a stale copy of the others' keys never wins. A new object; neither input is touched.
export function mergeSave(stored: unknown, mine: Record<string, unknown>, dirty: ReadonlySet<string>): Record<string, unknown> {
  const kept = isObj(stored) ? Object.entries(stored).filter(([k]) => !dirty.has(k)) : [];
  return Object.fromEntries([...kept, ...[...dirty].filter((k) => Object.hasOwn(mine, k)).map((k): [string, unknown] => [k, mine[k]])]);   // fromEntries: a key __proto__ is only a key
}

// Pure. Tolerant of any saved shape, like the layout: every space of the state gets a view; a pane whose agent is gone,
// a bad tab or a bad branch of a tree is dropped; a space left with no tab starts fresh.
export function mergeViews(s: State, saved: unknown): Views {
  const src = isObj(saved) ? saved : {};
  const out: Views = {};
  for (const sp of s.spaces) {
    const v = Object.hasOwn(src, sp.id) && isObj(src[sp.id]) ? src[sp.id] as Record<string, unknown> : {};
    const panes: Record<string, Pane> = {};
    if (isObj(v.panes)) {
      for (const [id, p] of Object.entries(v.panes)) {
        if (!isId(id) || !isObj(p) || p.id !== id || !KINDS.includes(p.kind as string)) continue;
        const kind = p.kind as Pane['kind'];
        if ((kind === 'agent' || kind === 'pics') && !s.threads.some((t) => t.id === p.thread && t.space === sp.id)) continue;
        if ((kind === 'file' || kind === 'diff') && typeof p.file !== 'string') continue;
        panes[id] = { id, kind, ...(kind === 'agent' || kind === 'pics' ? { thread: p.thread as string } : {}), ...(typeof p.file === 'string' ? { file: p.file } : {}),
          ...(isId(p.att) ? { att: p.att } : {}), ...(isId(p.was) ? { was: p.was } : {}),
          ...(isPaper(kind) && isId(p.doc) ? { doc: p.doc } : {}),
          ...(kind === 'run' && isId(p.run) ? { run: p.run } : {}),   // none: the form for a new one
          ...(kind === 'web' && typeof p.url === 'string' ? { url: p.url.slice(0, 4000) } : {}),
          ...((kind === 'term' || kind === 'web' || kind === 'lab' || isPaper(kind)) && typeof p.name === 'string' && p.name.trim() ? { name: p.name.trim().slice(0, 40) } : {}),
          ...(kind === 'term' && typeof p.machine === 'string' && p.machine && p.machine.length <= 100 ? { machine: p.machine } : {}),
          ...(kind === 'term' && typeof p.test === 'string' && /^t-[0-9a-f]{8}$/.test(p.test) ? { test: p.test } : {}) };   // test: the test machine whose shell it is
      }
    }
    const seen = new Set<string>();
    const tabs: Tab[] = [];
    for (const t of Array.isArray(v.tabs) ? v.tabs : []) {
      if (!isObj(t) || !isId(t.id) || tabs.some((x) => x.id === t.id)) continue;
      const empty = isObj(t.tree) && t.tree.k === 'p' && t.tree.id === 'empty';   // a layout whose last pane closed keeps its place (space-panel's EMPTY)
      const tree = empty ? { k: 'p' as const, id: 'empty' } : cleanTree(t.tree, panes, seen);
      if (!tree) continue;
      const ids = paneIds(tree);
      const name = cleanName(t.name);
      tabs.push({ id: t.id, tree, focus: ids.includes(t.focus as string) ? t.focus as string : ids[0]!, zoom: ids.includes(t.zoom as string) ? t.zoom as string : '', ...(name ? { name } : {}) });
    }
    const side = cleanSide(v.side ?? (v.drawer === 'outputs' ? { open: true } : undefined), panes, seen);   // before there was a side, the outputs of a chat were a drawer
    for (const id of Object.keys(panes)) if (!seen.has(id)) delete panes[id];
    for (const p of Object.values(panes)) {   // a terminal attached to a pane that is gone is detached
      if (p.att && !panes[p.att]) delete p.att;
      if (p.was && !panes[p.was]) delete p.was;
    }
    const view: SpaceView = { tabs, panes, at: 0, drawer: '', ...(side ? { side } : {}) };
    if (!tabs.length) { out[sp.id] = fresh(s, sp.id, view); continue; }
    if (typeof v.at === 'number' && Number.isInteger(v.at)) view.at = Math.min(tabs.length - 1, Math.max(0, v.at));
    if (v.drawer === 'files' || v.drawer === 'changes') view.drawer = v.drawer;
    if (!isObj(v.side)) intoSide(view);
    out[sp.id] = view;
  }
  return out;
}

// ---- the tree, the tabs and the panes

type Split = Extract<Tree, { k: 's' }>;
export const nodeOf = (t: Tree, id: string): Split | null => (t.k === 'p' ? null : t.id === id ? t : nodeOf(t.a, id) ?? nodeOf(t.b, id));
export const tabOf = (v: SpaceView, pane: string): Tab | undefined => v.tabs.find((t) => paneIds(t.tree).includes(pane));

// A border between two panes moves: the share of the first, 0.1 to 0.9. Returns the share it took.
export function setRatio(n: Split, r: number): number {
  n.r = Math.min(0.9, Math.max(0.1, Number.isFinite(r) ? r : 0.5));
  return n.r;
}

// A new tab holding the pane, in front.
export function addTab(v: SpaceView, p: Pane): Tab {
  v.panes[p.id] = p;
  const tab: Tab = { id: nextId(v, 't'), tree: { k: 'p', id: p.id }, focus: p.id, zoom: '' };
  v.tabs.push(tab);
  v.at = v.tabs.length - 1;
  return tab;
}
export const termTab = (v: SpaceView): Tab => addTab(v, { id: nextId(v, 'p'), kind: 'term' });

// A terminal beside or under pane `id`; under an agent's pane it is attached to that agent.
export function splitPane(v: SpaceView, tab: Tab, id: string, dir: 'row' | 'col'): Pane {
  const a = v.panes[id]?.kind === 'agent';
  const p: Pane = { id: nextId(v, 'p'), kind: 'term', ...(a ? { att: id, was: id } : {}) };
  splitAt(v, tab, id, dir, p);
  return p;
}

// The pane leaves the tree of its tab, and the others take its room. False when it was the last one.
function leave(tab: Tab, id: string): boolean {
  const left = without(tab.tree, id);
  if (!left) return false;
  tab.tree = left;
  if (!paneIds(left).includes(tab.focus)) tab.focus = paneIds(left)[0]!;
  if (tab.zoom === id) tab.zoom = '';
  return true;
}

// Takes a pane out of its tab or out of the side (which shuts with its last one), and with it the terminals attached to it (a detached one stays). The tab goes when nothing is left;
// the tab in front stays in front. Returns every pane id that went. It never touches an agent: the pane is only a view of it.
export function dropPane(v: SpaceView, id: string): string[] {
  if (!v.panes[id]) return [];
  const front = v.tabs[v.at], gone = [id], tab = tabOf(v, id);
  delete v.panes[id];
  for (const q of Object.values(v.panes)) {
    if (q.att === id) gone.push(...dropPane(v, q.id));
    else if (q.was === id) delete q.was;
  }
  const sd = v.side, n = sd ? sd.ids.indexOf(id) : -1;
  if (sd && n >= 0) {
    sd.ids.splice(n, 1);
    if (sd.at === id) sd.at = sd.ids[Math.min(n, sd.ids.length - 1)] ?? '';
    if (!sd.ids.length) { sd.open = false; delete sd.full; }
  }
  if (tab && v.tabs.includes(tab) && !leave(tab, id)) v.tabs.splice(v.tabs.indexOf(tab), 1);
  const i = front ? v.tabs.indexOf(front) : -1;
  v.at = i >= 0 ? i : Math.min(v.at, Math.max(0, v.tabs.length - 1));
  return gone;
}
export function closeTab(v: SpaceView, id: string): string[] {
  const tab = v.tabs.find((t) => t.id === id);
  return tab ? paneIds(tab.tree).flatMap((p) => dropPane(v, p)) : [];
}

// A file or a diff beside the focused pane; one that is open in the tab already is only focused. A tab of its own when none is open.
export function openPane(v: SpaceView, kind: 'file' | 'diff', file: string): Pane {
  const tab = v.tabs[v.at];
  const same = tab ? paneIds(tab.tree).map((id) => v.panes[id]).find((p) => p?.kind === kind && p.file === file) : undefined;
  if (tab && same) { tab.zoom = ''; tab.focus = same.id; return same; }
  const p: Pane = { id: nextId(v, 'p'), kind, file };
  if (tab) splitAt(v, tab, v.panes[tab.focus] ? tab.focus : paneIds(tab.tree)[0]!, 'row', p);
  else addTab(v, p);
  return p;
}

// Documents, sheets, looks at data, boards, decks, models and designs: one page in a pane each, which of them stands in `doc`.
export type Paper = 'doc' | 'sheet' | 'data' | 'board' | 'slide' | 'model' | 'design';
export const isPaper = (k: unknown): k is Paper => k === 'doc' || k === 'sheet' || k === 'data' || k === 'board' || k === 'slide' || k === 'model' || k === 'design';
// The pane that shows a document or a sheet, or the pictures of a chat, in this space: the one in the tab in front before one behind it.
export const docIn = (v: SpaceView, doc: string): Pane | undefined => paneIn(v, (p) => isPaper(p.kind) && p.doc === doc);
export const picsIn = (v: SpaceView, chat: string): Pane | undefined => paneIn(v, (p) => p.kind === 'pics' && p.thread === chat);
function paneIn(v: SpaceView, is: (p: Pane) => boolean): Pane | undefined {
  const l = Object.values(v.panes).filter(is), front = v.tabs[v.at];
  return l.find((p) => tabOf(v, p.id) === front) ?? l[0];
}
// The one way to open a paper, the pictures of a chat or a page. One that stands in a tab of the space already (in one without a chat, or where the owner has it) comes forward there;
// any other stands in the side, once. mine: the owner pressed for it, so it comes to the front. Else `chat` asked: the focus and the tab in front stay as they are,
// and in the side it comes to the front only when it may (the panel knows where the keyboard is).
export function bring(v: SpaceView, chat: string, made: Omit<Pane, 'id'>, mine: boolean, may = mine): Pane {
  const had = made.kind === 'pics' ? picsIn(v, made.thread!) : made.doc ? docIn(v, made.doc) : made.url ? paneIn(v, (p) => p.kind === 'web' && p.url === made.url) : undefined, tab = had && tabOf(v, had.id);
  if (had && tab) {
    if (mine) { v.at = v.tabs.indexOf(tab); tab.focus = had.id; }
    if (tab.zoom !== had.id && (mine || tab === v.tabs[v.at])) tab.zoom = '';
    return had;
  }
  const sd = (v.side ??= { ids: [], at: '', open: false }), p = had ?? { ...made, id: nextId(v, 'p') };
  if (!had) { v.panes[p.id] = p; sd.ids.push(p.id); }
  if (may) {
    sd.at = p.id;
    if (!sd.open) { sd.open = true; if (chat) sd.chat = chat; else delete sd.chat; }
  }
  sd.at ||= p.id;
  return p;
}

// ---- where the side lies. The numbers are those of space-panel.css: 4 px around the tree, 6 between two panes
const PAD = 4, GUT = 6;
export const CHAT_MIN = 480, SIDE_MIN = 320;
// The left and the right edge of pane `id` in a tree that is so many px wide.
export function across(t: Tree, id: string, w: number, x = 0): [number, number] | null {
  if (t.k === 'p') return t.id === id ? [x, x + w] : null;
  if (t.dir === 'col') return across(t.a, id, w, x) ?? across(t.b, id, w, x);
  const a = (w - GUT) * t.r;
  return across(t.a, id, a, x) ?? across(t.b, id, w - GUT - a, x + a + GUT);
}
// How wide the side is in a space of `all` px. over: panes stand to the right of `chat` (a pane id, '' for none), and it lies over them, at most up to the chat's edge;
// else the tree gives it the room, and the chat keeps CHAT_MIN. want: the width the owner gave it, 0 for none. w is 0 when there is no room for it.
export function sideLay(t: Tree, chat: string, all: number, want: number): { over: boolean; w: number; max: number } {
  const edge = across(t, chat, all - 2 * PAD, PAD)?.[1], over = edge !== undefined && edge < all - PAD - 1;
  const wide = (w: number) => { const p = across(t, chat, w); return p ? p[1] - p[0] : w; }, share = (wide(2000) - wide(1000)) / 1000;   // the chat's share of what the tree gains
  const max = Math.floor(over ? all - edge! : all - 2 * PAD - (1000 + (CHAT_MIN - wide(1000)) / share));
  return { over, max, w: max < SIDE_MIN ? 0 : Math.round(Math.min(max, Math.max(SIDE_MIN, want || (over ? max : all / 2)))) };
}
// Whether a side so wide, lying over the panes, covers a part of this one.
export const sideCovers = (t: Tree, pane: string, all: number, w: number): boolean => (across(t, pane, all - 2 * PAD, PAD)?.[1] ?? 0) > all - w + 1;

// A tab as it was when it closed, to open again: its shape and what its panes showed. Terminals come back as new shells.
export interface Closed { tree: Tree; panes: Pane[]; name?: string; side?: boolean }   // side: it stood in the side
export const snapshot = (v: SpaceView, tab: Tab): Closed => structuredClone({ tree: tab.tree, panes: paneIds(tab.tree).map((id) => v.panes[id]!).filter(Boolean), ...(tab.name ? { name: tab.name } : {}) });
export function reopen(v: SpaceView, c: Closed): Tab | null {
  const ids = new Map<string, string>();
  for (const p of c.panes) ids.set(p.id, nextId(v, 'p', ids.values()));
  for (const p of c.panes) { const { att: _a, was: _w, ...rest } = p; v.panes[ids.get(p.id)!] = { ...rest, id: ids.get(p.id)! }; }
  const splits: string[] = [], walk = (t: Tree): Tree | null => {
    if (t.k === 'p') return ids.has(t.id) ? { k: 'p', id: ids.get(t.id)! } : null;
    const a = walk(t.a), b = walk(t.b);
    if (!a || !b) return a ?? b;
    const id = nextId(v, 's', splits); splits.push(id);
    return { ...t, id, a, b };
  }, tree = walk(c.tree);
  if (!tree) return null;
  const tab: Tab = { id: nextId(v, 't'), tree, focus: paneIds(tree)[0]!, zoom: '', ...(c.name ? { name: c.name } : {}) };
  v.tabs.push(tab); v.at = v.tabs.length - 1;
  return tab;
}

// Where a dragged pane lands: on a half of another pane of the tab, or in a tab of its own.
export type Drop = { tab: true } | { tab?: false; pn: string; side: 'left' | 'right' | 'top' | 'bottom' };
export function dock(v: SpaceView, tab: Tab, src: string, to: Drop): boolean {
  const ids = paneIds(tab.tree);
  if (!v.panes[src] || ids.length < 2 || !ids.includes(src)) return false;
  if (!to.tab && (to.pn === src || !ids.includes(to.pn))) return false;
  tab.tree = without(tab.tree, src)!;
  tab.zoom = '';
  if (!paneIds(tab.tree).includes(tab.focus)) tab.focus = paneIds(tab.tree)[0]!;
  if (to.tab) {
    v.tabs.push({ id: nextId(v, 't'), tree: { k: 'p', id: src }, focus: src, zoom: '' });
    v.at = v.tabs.length - 1;
  } else {
    const row = to.side === 'left' || to.side === 'right', first = to.side === 'left' || to.side === 'top';
    const a: Tree = { k: 'p', id: first ? src : to.pn }, b: Tree = { k: 'p', id: first ? to.pn : src };
    tab.tree = graft(tab.tree, to.pn, { k: 's', id: nextId(v, 's'), dir: row ? 'row' : 'col', r: 0.5, a, b });
    tab.focus = src;
  }
  return true;
}
// The nearest edge of a pane, from the pointer's place in it (0 to 1 each way).
export function dropSide(fx: number, fy: number): 'left' | 'right' | 'top' | 'bottom' {
  const d = { left: fx, right: 1 - fx, top: fy, bottom: 1 - fy };
  return (Object.keys(d) as (keyof typeof d)[]).sort((a, b) => d[a] - d[b])[0]!;
}

// ---- what a pane and a tab are called

export const baseName = (f: string): string => f.split('/').pop() || f;
export const dirName = (f: string): string => f.split('/').slice(0, -1).join('/');
export function paneName(s: State, p: Pane): string {
  if (p.kind === 'agent') return s.threads.find((t) => t.id === p.thread)?.title ?? 'agent';
  if (p.kind === 'run') return s.flows?.runs.find((r) => r.id === p.run)?.title ?? 'Workflow';
  if (p.kind === 'web') { let host = ''; try { host = new URL(p.url ?? '').host; } catch { /* no page yet */ } return p.name || host || 'Browser'; }
  if (p.kind === 'services') return 'Services';
  if (p.kind === 'lab') return p.name || 'Lab';
  if (p.kind === 'fence') return 'Fence';
  if (isPaper(p.kind)) return p.name || (p.kind === 'doc' ? 'Document' : p.kind === 'sheet' ? 'Sheet' : p.kind === 'board' ? 'Board' : p.kind === 'slide' ? 'Slides' : p.kind === 'model' ? 'Model' : p.kind === 'design' ? 'Design' : 'Data');
  if (p.kind === 'pics') return 'Pictures';
  if (p.kind === 'chat') return 'New chat';
  return p.kind === 'term' ? p.name || 'zsh' : baseName(p.file ?? '') || (p.kind === 'diff' ? 'Changes' : 'Editor');
}
// The agent pane a tab is named after, its first one.
export const tabAgent = (v: SpaceView, tab: Tab): Pane | undefined => paneIds(tab.tree).map((id) => v.panes[id]).find((p) => p?.kind === 'agent');
export function tabTitle(s: State, v: SpaceView, tab: Tab): string {
  if (tab.name) return tab.name;
  const p = tabAgent(v, tab) ?? v.panes[paneIds(tab.tree)[0]!];
  return p ? paneName(s, p) : 'zsh';
}

// ---- layouts: the tabs of a space, given names. The names of a project are saved under LAYOUTS_KEY and shared by all its spaces.

// The layout names of a project from the saved value: trimmed, cut, no repeat; 'Code' alone when it has none.
export function layoutNames(saved: unknown, project: string): string[] {
  const l = isObj(saved) && Object.hasOwn(saved, project) && Array.isArray(saved[project]) ? saved[project] as unknown[] : [];
  const out: string[] = [];
  for (const n of l) { const c = cleanName(n); if (c && !out.includes(c)) out.push(c); }
  return out.length ? out : ['Code'];
}
// The saved value with one more name for the project (a name it has already, or a blank one, changes nothing). Never touches `saved`.
export function addLayoutName(saved: unknown, project: string, name: string): Record<string, string[]> {
  const kept = isObj(saved) ? Object.keys(saved).filter((k) => k !== project && Array.isArray(saved[k])).map((k): [string, string[]] => [k, layoutNames(saved, k)]) : [];
  const names = layoutNames(saved, project), c = cleanName(name);
  return Object.fromEntries([...kept, [project, c && !names.includes(c) ? [...names, c] : names]]);   // fromEntries: a key __proto__ is only a key
}

// The default tree of a space: one agent pane of its first agent, or a terminal when it has none. The pane is made, not placed.
function defaultPane(v: SpaceView, agent: string): Pane {
  const p: Pane = { id: nextId(v, 'p'), kind: agent ? 'agent' : 'term', ...(agent ? { thread: agent } : {}) };
  v.panes[p.id] = p;
  return p;
}
// A tab with the default tree for every name the view lacks, added last in the names' order. The tab in front stays in front;
// the trees it has are kept. agent: the space's first agent (thread id), '' when it has none. Returns the tabs it made.
export function ensureLayouts(v: SpaceView, names: readonly string[], agent = ''): Tab[] {
  const made: Tab[] = [];
  for (const name of names) {
    if (v.tabs.some((t) => t.name === name)) continue;
    const p = defaultPane(v, agent);
    const tab: Tab = { id: nextId(v, 't'), name, tree: { k: 'p', id: p.id }, focus: p.id, zoom: '' };
    v.tabs.push(tab);
    made.push(tab);
  }
  return made;
}

// The active tab, copied under a name, in front. The copy has panes of its own (an agent pane shows the same agent, a terminal is a new shell).
// A layout of that name that exists is replaced in its place. Null for a blank name or no tab.
export function saveLayoutAs(v: SpaceView, name: string): Tab | null {
  const n = cleanName(name), src = v.tabs[v.at];
  if (!n || !src) return null;
  if (src.name === n) return src;
  const ids = new Map<string, string>(), taken = new Set<string>();
  const copy = (t: Tree): Tree => {
    if (t.k === 'p') {
      const q = v.panes[t.id]!, c: Pane = { id: nextId(v, 'p'), kind: q.kind, ...(q.thread ? { thread: q.thread } : {}), ...(q.file ? { file: q.file } : {}), ...(q.doc ? { doc: q.doc, ...(q.name ? { name: q.name } : {}) } : {}) };
      v.panes[c.id] = c;
      ids.set(t.id, c.id);
      return { k: 'p', id: c.id };
    }
    const id = nextId(v, 's', taken);
    taken.add(id);
    return { k: 's', id, dir: t.dir, r: t.r, a: copy(t.a), b: copy(t.b) };
  };
  const tree = copy(src.tree);
  for (const [was, now] of ids) {   // a terminal stays attached to the copy of its agent pane when that is in the tree
    const q = v.panes[was]!, c = v.panes[now]!;
    if (q.att && ids.has(q.att)) c.att = ids.get(q.att)!;
    if (q.was && ids.has(q.was)) c.was = ids.get(q.was)!;
  }
  const tab: Tab = { id: nextId(v, 't'), name: n, tree, focus: ids.get(src.focus) ?? paneIds(tree)[0]!, zoom: '' };
  const old = v.tabs.find((t) => t.name === n);
  const i = old ? v.tabs.indexOf(old) : v.tabs.length;
  if (old) closeTab(v, old.id);
  v.tabs.splice(Math.min(i, v.tabs.length), 0, tab);
  v.at = v.tabs.indexOf(tab);
  return tab;
}

// The active tab's tree back to the default one. agent: the space's first agent; the first agent pane of the view when not given.
// Returns every pane id that went (terminals attached to a pane that went go with it); it never touches an agent.
export function resetLayout(v: SpaceView, agent = ''): string[] {
  const tab = v.tabs[v.at];
  if (!tab) return [];
  const first = agent || v.tabs.map((t) => tabAgent(v, t)).find(Boolean)?.thread || '';
  const old = paneIds(tab.tree), p = defaultPane(v, first);
  tab.tree = { k: 'p', id: p.id };
  tab.focus = p.id;
  tab.zoom = '';
  return old.flatMap((id) => dropPane(v, id));
}

// ---- the files of a real space: the paths git lists, as folders that open and close
export interface FNode { name: string; path: string; dir: boolean; kids: FNode[] }
// Folders first, then files, each by name; a path listed twice is one file.
export function fileTree(paths: readonly string[]): FNode {
  const root: FNode = { name: '', path: '', dir: true, kids: [] }, dirs = new Map<string, FNode>([['', root]]), seen = new Set<string>();
  for (const f of paths) {
    const parts = f.split('/').filter(Boolean);
    if (!parts.length || seen.has(parts.join('/'))) continue;
    seen.add(parts.join('/'));
    let parent = root, at = '';
    parts.forEach((name, i) => {
      at = at ? `${at}/${name}` : name;
      if (i === parts.length - 1) { parent.kids.push({ name, path: at, dir: false, kids: [] }); return; }
      let d = dirs.get(at);
      if (!d) { d = { name, path: at, dir: true, kids: [] }; dirs.set(at, d); parent.kids.push(d); }
      parent = d;
    });
  }
  for (const d of dirs.values()) d.kids.sort((a, b) => (a.dir === b.dir ? (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) : a.dir ? -1 : 1));
  return root;
}
// The rows to draw: every folder, and what is in the ones that are open.
export function fileRows(root: FNode, open: ReadonlySet<string>): { n: FNode; depth: number }[] {
  const out: { n: FNode; depth: number }[] = [];
  const walk = (d: FNode, depth: number) => { for (const n of d.kids) { out.push({ n, depth }); if (n.dir && open.has(n.path)) walk(n, depth + 1); } };
  walk(root, 0);
  return out;
}

// ---- the demo files, the changes and the shell

// The open hunks of a change: what is still to decide.
export function pending(c: Change): [number, number] {
  return c.hunks.filter((h) => h.state === 'open').reduce<[number, number]>((a, h) => [a[0] + h.plus, a[1] + h.minus], [0, 0]);
}
export const codeOf = (f: string): string[] => [`// ${f}`, 'export function run(input) {', '  const out = [];', '  for (const item of input) out.push(item);', '  return out;', '}'];
// A hunk's text, drawn from its counts: the demo has no real diffs.
export function hunkLines(file: string, i: number, h: Hunk): { c: '+' | '-'; text: string }[] {
  const n = baseName(file);
  return [...Array.from({ length: Math.min(h.minus, 40) }, (_, k) => ({ c: '-' as const, text: `  old(${n}, ${i}.${k});` })),
    ...Array.from({ length: Math.min(h.plus, 40) }, (_, k) => ({ c: '+' as const, text: `  next(${n}, ${i}.${k});` }))];
}

// The terminal's own commands: agents, ls, git status, clear. null: not one of them, the shell answers.
export function termRun(s: State, space: string, line: string): string[] | 'clear' | null {
  const sp = s.spaces.find((x) => x.id === space), w = line.trim().replace(/\s+/g, ' ');
  if (!sp) return null;
  if (w === 'clear') return 'clear';
  if (w === 'agents') { const l = s.threads.filter((t) => t.space === space).map((t) => `${t.title}  ${stateOf(s, t.id)}`); return l.length ? l : ['no agents']; }
  if (w === 'ls') return sp.files.length ? sp.files : ['no files'];
  if (w === 'git status') {
    const mod = sp.changes.filter((c) => pending(c)[0] + pending(c)[1] > 0).map((c) => `  modified  ${c.file}`);
    return [`On branch ${sp.branch}`, `ahead ${sp.ahead}`, ...mod];
  }
  return null;
}

// ---- real git: what the drawer and the diff pane decide from git's answers

// The one primary button: Commit while something is staged (on only with a message), else Push ↑n with an upstream and commits ahead,
// else Publish when there is no upstream and the branch has a commit. Null when there is nothing to do.
// all: every change is committed, staged or not, as the engine of another machine commits.
export interface Primary { label: string; act: 'commit' | 'push' | 'publish'; on: boolean }
export function primary(st: GitStatus, message: string, all = false): Primary | null {
  if (st.files.some((f) => f.staged || (all && f.unstaged))) return { label: 'Commit', act: 'commit', on: !!message.trim() };
  if (st.upstream) return st.ahead > 0 ? { label: `Push ↑${st.ahead}`, act: 'push', on: true } : null;
  return st.branch && st.branch !== '(detached)' && !st.initial ? { label: 'Publish', act: 'publish', on: true } : null;
}

// The last non-empty line of a text: what a failed push shows.
export const lastLine = (t: string): string => t.split('\n').map((l) => l.trim()).filter(Boolean).pop() ?? '';

// The line number of each line of a hunk, from its header "@@ -a,b +c,d @@": the new file's number, the old file's for a removed line.
export function hunkNumbers(header: string, lines: readonly { k: ' ' | '+' | '-' }[]): number[] {
  const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(header);
  let o = m ? Number(m[1]) : 1, n = m ? Number(m[2]) : 1;
  return lines.map((l) => (l.k === '-' ? o++ : l.k === '+' ? n++ : (o++, n++)));
}
