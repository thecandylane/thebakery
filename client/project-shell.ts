// The project window as an IDE: a header (project, spaces, layout, approvals, home), a rail of tools, a drawer (Files, Changes, Crew),
// the space's pane tree (the docked space panel) and a terminal panel under it. Chosen by boot.ts for ?project=<id> with a known id.
// The desk, its sea and its task bar never start here. Closing a pane never stops an agent: only the store's stopAgent, deleteSession
// and deleteSpace do. State saved per project in 'bakery.shell.v1': the open drawer, whether the bottom panel shows, and its height.
//
// Keys (never while focus is in a terminal or a text field, except Ctrl+`): Ctrl+` bottom terminal, Cmd+Shift+E Files, Cmd+Shift+G Changes,
// Cmd+1..9 the nth space.
import { isLive } from './agent-pane.ts';
import { h } from './tiles.ts';
import { connect } from './actions.ts';
import { createBar } from './cmdbar.ts';
import { docsFromChats, looksFromChats } from './doc-pane.ts';
import { agentOptions, connect as connectOptions, openFiles, optionsOn } from './options.ts';
import { moveRows } from './move-menu.ts';
import { createPanel } from './space-panel.ts';
import { liveRuns } from './sidebar-order.ts';
import { projectsOf } from './widgets.ts';
import type { PanelApi } from './space-panel.ts';
import { markEl } from './marks.ts';
import { pill, rove } from './kit.ts';
import { sideArt } from './bake-icons.ts';
import { mergeSave, termRun } from './panes-core.ts';
import { mergeSettings, SETTINGS_KEY } from './settings.ts';
import { again, lowPower, setPowerMode, still } from './still.ts';
import { createWatch, holdLead, isLead, play as playCue, rest } from './sound.ts';
import { frontId as litChat, noteFront, pulseRows } from './front.ts';
import type { Cue } from './sound.ts';
import { addAgent, addSpace, getState, loadAgents, lockProject, markOf, runtimeName, setGitStatus, setRealProjects, spaceState, subscribe } from './store.ts';
import { closeTerms, demoBackend, farBackend, hasFar, hasIpc, ipcBackend, mountTermPanel, noShell } from './term-panel.ts';
import type { TermBackend } from './term-panel.ts';
import { HOME, far, machineName } from './types.ts';
import type { GitStatus, NavKind, State } from './types.ts';

type Kind = '' | 'files' | 'changes' | 'crew';
interface Saved { drawer: Kind; bottom: boolean; h: number }   // h: the bottom panel's height in px, 0 = 30% of the column
interface Runtime { runtime: string; ok: boolean; modes: string[] }
interface Agents { runtimes(): Promise<{ ok?: boolean; data?: Runtime[] }>; start(o: Record<string, unknown>): Promise<{ ok?: boolean; data?: { id: string }; error?: string }> }
interface App { agents?: Agents; openProject?(id: string): void; closeProject?(id: string): void; home?(): void; repos?: { list(): Promise<unknown>; add(): Promise<unknown>; onChange(cb: () => void): void }; git?: { status(id: string): Promise<{ ok?: boolean; data?: unknown }> } }
interface Item { label?: string; sub?: string; swatch?: string; check?: boolean; key?: string; caption?: boolean; divider?: boolean; node?: HTMLElement; act?(): void; radio?: boolean }

const SHELL_KEY = 'bakery.shell.v1', LAYOUTS_NAME_MAX = 24;
const mine = new URLSearchParams(location.search).get('project') ?? '';
const app = (): App | undefined => (globalThis as { bakery?: App }).bakery;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function read(key: string): unknown { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } }
function write(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* the window works without storage */ } }
const colorOf = (c: string) => `var(--${/^[a-z]{3,12}$/.test(c) ? c : 'white'})`;

// ---- the page: a project window has no desk and no task bar
const html = document.documentElement;
lockProject(mine);
html.dataset.window = 'project';
html.dataset.project = mine;
document.title = `${mine} · Bakery`;
let settings = mergeSettings(read(SETTINGS_KEY));
html.dataset.win = settings.win; html.dataset.ground = settings.ground; html.dataset.text = settings.text;
html.dataset.marks = settings.marks;
setPowerMode(settings.power);   // still.ts: as on the desk, and again when the desk's settings change
addEventListener('storage', (e: StorageEvent) => { if (e.key === SETTINGS_KEY) setPowerMode(mergeSettings(read(SETTINGS_KEY)).power); });
document.getElementById('desk')?.remove();
document.getElementById('bar')?.remove();
// ⌘K and the shared action log. Ask Baker needs the app: the widget is on the home window.
connect();
const baker = (globalThis as { bakery?: { baker?: { send(t: string, v?: unknown): void } } }).bakery?.baker;
createBar({ ask: baker ? (text) => baker.send('ask', text) : undefined });

// ---- saved state
const KINDS: readonly string[] = ['', 'files', 'changes', 'crew'];
const shell: Saved = (() => {
  const all = read(SHELL_KEY), v = isObj(all) && isObj(all[mine]) ? all[mine] : {};
  return { drawer: typeof v.drawer === 'string' && KINDS.includes(v.drawer) ? v.drawer as Kind : 'files', bottom: v.bottom === true, h: typeof v.h === 'number' && Number.isFinite(v.h) && v.h > 0 ? Math.round(v.h) : 0 };
})();
function saveShell() { write(SHELL_KEY, mergeSave(read(SHELL_KEY), { [mine]: shell }, new Set([mine]))); }   // other windows write their own project: read fresh

// ---- icons: 16 x 16 strokes in the colour of the text
const PATHS: Record<string, string> = {
  files: 'M2 4h5l1 2h6v7H2z', changes: 'M5 2v12M11 3v2c0 4-6 2-6 6', crew: 'M6 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M3 13c0-3 2-4 5-4s5 1 5 4',
  term: 'M2 3h12v10H2zM4 6l2 2-2 2M8 10h3', add: 'M8 3v10M3 8h10',
};
function icon(k: string): Node {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  for (const [a, v] of Object.entries({ viewBox: '0 0 16 16', width: '20', height: '20', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'shape-rendering': 'crispEdges', 'aria-hidden': 'true' })) svg.setAttribute(a, v);
  p.setAttribute('d', PATHS[k]!);
  svg.append(p);
  return svg;
}

// ---- the elements
const hdr = h('header', { class: 'ps-hdr' });
const rail = h('nav', { class: 'ps-rail', 'aria-label': 'Tools' });
const pd = h('div', { class: 'ps-pd' });          // the space panel draws Files and Changes here
const crewList = h('div', { class: 'ps-cl' }), crewForm = h('div', { class: 'ps-nf', hidden: '' });   // the form is its own node: the list redraws under it without taking a keystroke
const crew = h('div', { class: 'ps-crew', hidden: '' }, crewList, crewForm);
const cap = h('div', { class: 'ps-cap' });
const col = h('div', { class: 'ps-drawer', hidden: '' }, cap, pd, crew);
const body = h('div', { class: 'ps-body' });      // the space panel's pane tree
const split = h('div', { class: 'ps-split', role: 'separator', tabindex: '0', 'aria-orientation': 'horizontal', 'aria-label': 'Resize terminal', 'data-k': 'split', hidden: '' });
const bottom = h('div', { class: 'ps-bottom', hidden: '' });
const main = h('div', { class: 'ps-main' }, body, split, bottom);
const pop = h('div', { class: 'ps-pop' });
const root = h('div', { class: 'ps' }, hdr, h('div', { class: 'ps-mid' }, rail, col, main), pop);
document.body.append(root);

// ---- the space panel, docked
const bar = h('div', { class: 'bar sp-bar', hidden: '' });   // the panel's docked mode draws nothing in it
let cur = '';
const spaces = (s: State = getState()) => s.spaces.filter((x) => x.project === mine);
const space = (id = cur, s: State = getState()) => s.spaces.find((x) => x.id === id && x.project === mine);
const panelApi: PanelApi = {
  state: getState, settings: () => settings,
  nav(kind: NavKind, id: string) {
    const s = getState();
    if (kind === 'thread') { const t = s.threads.find((x) => x.id === id && x.project === mine); if (t) showSpace(t.space, t.id); }
    else if (kind === 'space') showSpace(id);
    else if (kind === 'project' && id !== mine && s.projects.some((p) => p.id === id)) openProject(id);
  },
  away: () => {}, guardChanged: () => {},
  sideChanged: () => renderRail(getState()),
  openDrawer: (kind) => setDrawer(kind),   // the empty layout's Files and Changes
  run: (line) => (/^help\b/.test(line) ? ['help'] : line.trim() ? [`unknown command: ${line.trim().split(/\s+/)[0]}. try help`] : []),
};
const panel = createPanel(bar, body, panelApi, { docked: true, drawer: pd });
connectOptions({ moves: moveRows, nav: (_kind, id) => { panel.add('agent', id); panel.focus(); }, open: (_project, what) => panel.open(what) });
docsFromChats(getState, (chat, id, kind) => { panel.doc(chat, id, kind); });
looksFromChats((chat, id, kind, at) => { panel.doc(chat, id, kind, at); });
openFiles((space, file) => { if (space !== panel.space()) panel.show(space); panel.file(file); }, mine);

// ---- windows
function openProject(id: string) {
  const a = app();
  if (a?.openProject) a.openProject(id);
  else window.open('?project=' + encodeURIComponent(id), '_blank');
}
async function loadRepos() {
  try {
    const r = await app()!.repos!.list();
    setRealProjects(Array.isArray(r) ? r : isObj(r) ? r.data : null);
  } catch { /* the projects stay as they were */ }
}

// ---- menus: one at a time, in the layer over the window
let menuOf: HTMLElement | null = null;
function closeMenu(back = false) {
  if (!menuOf) return;
  const a = menuOf;
  menuOf = null;
  a.setAttribute('aria-expanded', 'false');
  pop.replaceChildren();
  if (back) a.focus({ preventScroll: true });
}
function openMenu(anchor: HTMLElement, items: Item[], at: 'below' | 'right') {
  if (menuOf === anchor) { closeMenu(true); return; }
  closeMenu();
  const m = h('div', { class: 'k-menu ps-menu', role: 'menu' });
  for (const it of items) {
    if (it.divider) { m.append(h('div', { class: 'k-ln', role: 'separator' })); continue; }
    if (it.caption) { m.append(h('div', { class: 'k-hd' }, it.label!)); continue; }
    if (it.node) { m.append(it.node); continue; }
    const b = h('button', { class: 'k-mi', role: it.radio ? 'menuitemradio' : 'menuitem', 'data-k': it.key ?? '', ...(it.radio ? { 'aria-checked': String(!!it.check) } : {}) },
      ...(it.swatch ? [h('i', { class: 'ps-pj' })] : []), h('span', { class: 'k-lb' }, it.label!), ...(it.sub ? [h('span', { class: 'k-nt' }, it.sub)] : []), h('b', { class: 'k-ck' }, it.check ? '✓' : ''));
    if (it.swatch) b.querySelector<HTMLElement>('.ps-pj')!.style.setProperty('--pj', it.swatch);
    b.addEventListener('click', () => { closeMenu(); it.act?.(); });
    m.append(b);
  }
  m.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const list = [...m.querySelectorAll<HTMLElement>('.k-mi')], i = list.indexOf(document.activeElement as HTMLElement);
    list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus({ preventScroll: true });
    e.preventDefault();
  });
  pop.replaceChildren(m);
  const r = anchor.getBoundingClientRect(), w = root.getBoundingClientRect();   // the menu sits in the window's own box
  if (at === 'below') { m.style.left = `${Math.max(0, Math.min(r.left - w.left, w.width - 240))}px`; m.style.top = `${r.bottom - w.top + 2}px`; }
  else { m.style.left = `${r.right - w.left + 6}px`; m.style.bottom = `${Math.max(0, w.bottom - r.bottom)}px`; }
  anchor.setAttribute('aria-expanded', 'true');
  menuOf = anchor;
  m.querySelector<HTMLElement>('.k-mi')?.focus({ preventScroll: true });
}
document.addEventListener('pointerdown', (e) => {
  const t = e.target as Element | null;
  if (menuOf && !(t && (pop.contains(t) || menuOf.contains(t)))) closeMenu();
}, true);

// ---- the header
let hdrSig = '';
const gl = (c: string, t: string, ...kids: (Node | string)[]) => h('button', { class: c, title: t, 'aria-label': t }, ...kids);
function renderHeader(s: State) {
  const own = s.projects.find((p) => p.id === mine), mine_ = spaces(s), pend = s.approvals.filter((a) => s.threads.some((t) => t.id === a.thread && t.project === mine));
  const L = panel.layouts(), add = !!own && !own.path, home = typeof app()?.home === 'function';
  const sig = JSON.stringify([s.projects.map((p) => [p.id, p.color]), cur, mine_.map((x) => [x.id, x.title, spaceState(s, x.id)]), pend[0]?.id, pend.length, L, add, home, !!app()?.repos]);
  if (sig === hdrSig) return;
  hdrSig = sig;
  const a = document.activeElement as HTMLElement | null, had = hdr.contains(a) ? a?.dataset.k : '';
  const open = menuOf && !menuOf.isConnected ? menuOf.dataset.k : '';   // an open menu follows its button through the redraw
  const proj = gl('k-sel', 'Projects', h('i', { class: 'ps-pj' }), h('span', { class: 'k-t' }, mine), h('span', { class: 'k-ar', 'aria-hidden': 'true' }, '▾'));
  proj.dataset.k = 'project'; proj.setAttribute('aria-haspopup', 'menu'); proj.setAttribute('aria-expanded', 'false');
  proj.querySelector<HTMLElement>('.ps-pj')!.style.setProperty('--pj', colorOf(own?.color ?? ''));
  proj.addEventListener('click', () => openMenu(proj, [
    ...projectsOf(s).map((p): Item => ({ label: p.id, swatch: colorOf(p.color), check: p.id === mine, radio: true, key: `project-${p.id}`, act: () => { if (p.id !== mine) openProject(p.id); } })),
    ...(app()?.repos ? [{ divider: true }, { label: '＋ New project', key: 'new-project', act: () => { void app()!.repos!.add().then(() => loadRepos(), () => {}); } }] : []),
  ], 'below'));
  const tabs = h('div', { class: 'k-tabs bare ps-tabs', role: 'tablist', 'aria-label': 'Spaces' }, ...mine_.map((x, i) => {
    const b = h('button', { class: 'k-tab', type: 'button', role: 'tab', 'aria-selected': String(x.id === cur), 'data-space': x.id, 'data-k': `space-${x.id}`, title: i < 9 ? `${x.title} (⌘${i + 1})` : x.title }, '⎇', h('span', { class: 'tt' }, x.title), markEl(spaceState(s, x.id), x.title));
    b.addEventListener('click', () => { showSpace(x.id); panel.focus(); });
    return b;
  }));
  rove(tabs);
  const kids: (Node | string)[] = [proj, tabs];
  if (add) {
    const b = gl('cb-i sm', 'New space', '＋'); b.dataset.k = 'new-space';
    b.addEventListener('click', () => { const id = addSpace(mine); if (id) { showSpace(id); panel.focus(); } });
    kids.push(b);
  }
  const chip = h('button', { class: 'k-sel', type: 'button', title: 'Layout', 'aria-label': 'Layout', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-k': 'layout' }, h('span', { class: 'k-t' }, L.names[L.at] ?? ''), h('span', { class: 'k-ar', 'aria-hidden': 'true' }, '▾'));
  chip.addEventListener('click', () => layoutMenu(chip));
  kids.push(h('span', { class: 'ps-grow' }), chip);
  if (pend.length) {
    const b = gl('k-btn stop sm', 'Approvals', `! ${pend.length}`); b.dataset.k = 'approvals';
    b.addEventListener('click', () => { const o = getState().approvals.find((x) => getState().threads.some((t) => t.id === x.thread && t.project === mine)); const t = o && getState().threads.find((x) => x.id === o.thread); if (t) { showSpace(t.space, t.id); panel.focus(); } });
    kids.push(b);
  }
  if (home) { const b = gl('cb-i sm', 'Home desk', '⌂'); b.dataset.k = 'home'; b.addEventListener('click', () => app()!.home!()); kids.push(b); }
  hdr.replaceChildren(...kids);
  if (open) { const n = hdr.querySelector<HTMLElement>(`[data-k="${open}"]`); if (n) { menuOf = n; n.setAttribute('aria-expanded', 'true'); } else closeMenu(); }
  if (had) hdr.querySelector<HTMLElement>(`[data-k="${had}"]`)?.focus({ preventScroll: true });
}

function layoutMenu(chip: HTMLElement) {
  const L = panel.layouts();
  const saveRow = h('button', { class: 'k-mi', role: 'menuitem', 'data-k': 'save-layout' }, h('span', { class: 'k-lb' }, 'Save layout as…'));
  saveRow.addEventListener('click', () => {
    const inp = h('input', { class: 'k-find sm', 'data-k': 'layout-name', 'aria-label': 'Layout name', maxlength: String(LAYOUTS_NAME_MAX), autocomplete: 'off', spellcheck: 'false' });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const name = inp.value.trim().slice(0, LAYOUTS_NAME_MAX);
        if (!name) return;
        closeMenu();
        panel.saveLayoutAs(name);
        redraw(); panel.focus();
      } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    });
    saveRow.parentNode!.insertBefore(inp, saveRow);
    saveRow.remove();
    inp.focus({ preventScroll: true });
  });
  openMenu(chip, [
    ...L.names.map((n, i): Item => ({ label: n, check: i === L.at, radio: true, key: `layout-${i}`, act: () => { panel.layout(i); redraw(); panel.focus(); } })),
    { divider: true }, { node: saveRow },
    { label: 'Reset layout', key: 'reset-layout', act: () => { panel.resetLayout(); redraw(); panel.focus(); } },
  ], 'below');
}

// ---- the rail
const railBtns = new Map<string, HTMLButtonElement>();
let badge = 0;
function railBtn(k: string, title: string, on: () => void): HTMLButtonElement {
  const b = h('button', { class: 'cb-i ps-rb', title, 'aria-label': title, 'data-k': `rail-${k}`, 'aria-pressed': 'false' }, k === 'outputs' ? sideArt(false, false) : icon(k));
  b.addEventListener('click', on);
  railBtns.set(k, b);
  return b;
}
const addBtn = railBtn('add', 'Add pane', () => addMenu());
addBtn.removeAttribute('aria-pressed'); addBtn.setAttribute('aria-haspopup', 'menu'); addBtn.setAttribute('aria-expanded', 'false');
rail.append(railBtn('files', isLive() ? 'Files' : 'Files (⌘⇧E)', () => toggleDrawer('files')), railBtn('changes', isLive() ? 'Changes' : 'Changes (⌘⇧G)', () => toggleDrawer('changes')), ...(isLive() ? [railBtn('outputs', 'Outputs', () => panel.side())] : []), railBtn('crew', 'Crew', () => toggleDrawer('crew')),
  railBtn('term', 'Terminal (Ctrl+`)', () => toggleBottom()), h('span', { class: 'ps-grow' }), addBtn);
function renderRail(s: State) {
  for (const k of ['files', 'changes', 'crew']) railBtns.get(k)!.setAttribute('aria-pressed', String(shell.drawer === k));
  const out = railBtns.get('outputs'), on = panel.sideOn(); if (out && out.getAttribute('aria-pressed') !== String(on)) { out.setAttribute('aria-pressed', String(on)); out.replaceChildren(sideArt(false, on)); }
  const t = railBtns.get('term')!;
  t.setAttribute('aria-pressed', String(shell.bottom));
  const n = new Set(space(cur, s)?.changes.map((c) => c.file)).size, b = railBtns.get('changes')!, drawn = b.querySelector('.ps-bdg');
  if (n === badge && !!drawn === n > 0) return;
  badge = n;
  drawn?.remove();
  if (n > 0) b.append(h('b', { class: 'ps-bdg' }, String(n)));
}

function addMenu() {
  if (isLive()) { panel.plus(addBtn); return; }
  const s = getState(), agents = s.threads.filter((t) => t.space === cur);
  openMenu(addBtn, [
    { caption: true, label: 'CODE' }, { label: 'Files', key: 'add-files', act: () => setDrawer('files') }, { label: 'Changes', key: 'add-changes', act: () => setDrawer('changes') },
    { caption: true, label: 'RUN' }, { label: 'Terminal', key: 'add-term', act: () => { panel.add('term'); panel.focus(); } }, { label: 'Bottom terminal', key: 'add-bottom', act: () => setBottom(true) },
    { caption: true, label: 'AGENTS' },
    ...agents.map((t): Item => ({ label: t.title, sub: t.runtime, key: `add-agent-${t.id}`, act: () => { panel.add('agent', t.id); panel.focus(); } })),
    { label: 'Crew', key: 'add-crew', act: () => setDrawer('crew') },
  ], 'right');
}

// ---- the drawer
function setDrawer(kind: Kind) {
  const inside = col.contains(document.activeElement);
  shell.drawer = kind;
  saveShell();
  applyDrawer();
  renderRail(getState());
  if (inside && (!kind || !col.contains(document.activeElement))) panel.focus();   // the keyboard never stays in a hidden drawer
}
const toggleDrawer = (kind: Kind) => setDrawer(shell.drawer === kind ? '' : kind);
function applyDrawer() {
  const k = shell.drawer;
  if (cur) panel.drawer(k === 'crew' ? '' : k);
  col.hidden = !k;
  crew.hidden = k !== 'crew';
  cap.textContent = k === 'files' ? 'Files' : k === 'changes' ? 'Changes' : 'Crew';
  if (k === 'crew') { crewSig = ''; renderCrew(getState()); }
}

let crewSig = '';
function renderCrew(s: State) {
  if (shell.drawer !== 'crew') return;
  const { runs, steps } = liveRuns(s), agents = s.threads.filter((t) => t.space === cur && !steps.has(t.id)), live = runs.filter((r) => r.space === cur), sp = space(cur, s), canAdd = !!sp && !sp.path, canStart = !!sp?.path && !!app()?.agents;
  const front = litChat((id) => s.threads.some((t) => t.id === id));
  const sig = JSON.stringify([cur, canAdd, canStart, formOpen, front, agents.map((t) => [t.id, t.title, t.runtime, t.machine, t.status, markOf(s, t.id)]), live.map((r) => [r.id, r.title, r.state])]);
  if (sig === crewSig) return;
  crewSig = sig;
  const a = document.activeElement as HTMLElement | null, had = crewList.contains(a) ? a?.dataset.k : '';
  const rows = agents.map((t) => {
    const on = t.id === front, st = t.status;
    const b = h('button', { class: `ps-cr${st === 'needs' ? ' hot' : ''}${st === 'done' ? ' seen' : ''}${on ? ' cur' : ''}`, 'data-agent': t.id, 'data-k': `crew-${t.id}`, title: t.title, ...(on ? { 'aria-current': 'true' } : {}) }, markEl(markOf(s, t.id), t.title), h('b', { class: 'ps-nm' }, t.title), h('span', { class: 'ps-rt' }, t.runtime), ...(t.machine === HOME ? [] : [h('span', { class: 'ps-mc' }, machineName(s, t.machine))]));   // this machine is never named
    b.addEventListener('click', () => { panel.add('agent', t.id); panel.focus(); });
    if (isLive()) optionsOn(b, t.title, (m) => agentOptions(t.id, m));
    return b;
  });
  rows.push(...live.map((r) => {   // a run at work, for all its chats
    const st = r.state === 'needs' ? 'needs' : 'working';
    const b = h('button', { class: `ps-cr${st === 'needs' ? ' hot' : ''}`, 'data-k': `crew-run-${r.id}`, title: r.title }, markEl(st, r.title), h('b', { class: 'ps-nm' }, r.title), h('span', { class: 'ps-rt' }, 'Workflow'));
    b.addEventListener('click', () => { panel.run(r.id); panel.focus(); });
    return b;
  }));
  if (canAdd || canStart) {
    const b = h('button', { class: 'ps-cr ps-new', 'data-k': 'new-agent', title: 'New agent', 'aria-expanded': String(canStart && formOpen) }, h('b', { class: 'ps-nm' }, '＋ New agent'));
    b.addEventListener('click', () => { if (canStart) { setForm(!formOpen); return; } const id = addAgent(cur); if (id) { panel.add('agent', id); panel.focus(); } });
    rows.push(b);
  }
  crewList.replaceChildren(...rows);
  crewForm.hidden = !(canStart && formOpen);
  if (had) crewList.querySelector<HTMLElement>(`[data-k="${had}"]`)?.focus({ preventScroll: true });
}

// ---- New agent, in a real space: a runtime that is installed, one of its modes, a name, Start
const MODE_NAME: Record<string, string> = { ask: 'Ask', plan: 'Plan', edits: 'Accept edits', auto: 'Auto', dontask: "Don't ask", full: 'Full access' };
let formOpen = false, runtimes: Runtime[] = [], nameTouched = false, starting = false;
const fRt = pill('agent-runtime', 'Runtime', () => fillModes()), fMode = pill('agent-mode', 'Mode', () => {});
const fName = h('input', { class: 'k-find sm', 'data-k': 'agent-name', 'aria-label': 'Name', maxlength: '40', autocomplete: 'off', spellcheck: 'false' });
const fGo = h('button', { class: 'k-btn go', 'data-k': 'agent-start' }, 'Start');
const fErr = h('div', { class: 'ps-cap', 'data-k': 'agent-error', style: 'color: var(--red)', hidden: '' });
crewForm.append(fRt.el, fMode.el, fName, fGo, fErr);
const slug = (name: string, fallback: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || fallback;
function fillModes() {
  const r = runtimes.find((x) => x.runtime === fRt.value());
  fMode.set((r?.modes ?? []).map((m) => [m, MODE_NAME[m] ?? m] as const), r?.modes[0] ?? '');
  if (!nameTouched) fName.value = r ? runtimeName(r.runtime) : '';
  fGo.disabled = !r || starting;
}
async function setForm(on: boolean) {
  formOpen = on; crewSig = ''; fErr.hidden = true;
  if (on) {
    try { const r = await app()?.agents?.runtimes(); runtimes = (r?.ok && Array.isArray(r.data) ? r.data : []).filter((x) => x.ok); } catch { runtimes = []; }
    fRt.set(runtimes.map((x) => [x.runtime, runtimeName(x.runtime)] as const), runtimes[0]?.runtime ?? '');
    nameTouched = false; fillModes();
  }
  renderCrew(getState());
  if (on) fName.focus({ preventScroll: true });
}
fName.addEventListener('input', () => { nameTouched = true; });
fName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void startAgent(); } });
fGo.addEventListener('click', () => { void startAgent(); });
async function startAgent() {
  const a = app()?.agents, sp = space();
  if (!a || !sp?.path || !runtimes.some((x) => x.runtime === fRt.value()) || starting) return;
  starting = true; fGo.disabled = true; fErr.hidden = true;
  try {
    const name = fName.value.trim() || runtimeName(fRt.value());
    const r = await a.start({ agent: slug(name, fRt.value()), project: mine, space: sp.id, runtime: fRt.value(), mode: fMode.value(), title: name });
    if (r?.ok && r.data?.id) { await loadAgents(); formOpen = false; crewSig = ''; renderCrew(getState()); panel.add('agent', r.data.id); panel.focus(); }
    else { fErr.textContent = '✗ ' + String(r?.error ?? 'could not start').slice(0, 200); fErr.hidden = false; }
  } catch (e) { fErr.textContent = '✗ ' + String((e as Error)?.message ?? e).slice(0, 200); fErr.hidden = false; }
  starting = false; fGo.disabled = false;
}

// ---- the bottom terminal: one panel for each space, mounted when it first shows and kept (its shells too) while it is hidden
const bottoms = new Map<string, { el: HTMLElement; api: { dispose(): void; focus(): void }; backend: TermBackend }>();
function mountBottom(id: string) {
  const sp = space(id)!, el = h('div', { class: 'ps-term' });
  bottom.append(el);
  const run = (line: string): string[] | 'clear' => { const own = termRun(getState(), id, line); return own === 'clear' ? 'clear' : own ?? panelApi.run(line); };
  const backend = far(sp) ? (hasFar() ? farBackend(id) : noShell('Not on this machine')) : hasIpc() ? ipcBackend() : demoBackend(run);   // a space on another machine: its shells run there, never here
  const b = { el, backend, api: mountTermPanel(el, { key: `${id}/bottom`, backend, cwd: sp.path ?? `~/${sp.worktree}`, ...(sp.machine !== HOME ? { where: machineName(getState(), sp.machine) } : {}) }) };
  bottoms.set(id, b);
  return b;
}
// A space that is gone takes its bottom terminal's shells with it.
function dropBottoms(s: State) {
  for (const [id, b] of bottoms) {
    if (s.spaces.some((x) => x.id === id)) continue;
    b.api.dispose(); closeTerms(`${id}/bottom`, b.backend); b.el.remove(); bottoms.delete(id);
  }
}
function syncBottom(focus = false) {
  const on = shell.bottom && !!space();
  bottom.hidden = split.hidden = !on;
  bottom.style.flexBasis = shell.h ? `${shell.h}px` : '30%';
  for (const [id, b] of bottoms) b.el.hidden = id !== cur;
  if (!on) return;
  const b = bottoms.get(cur) ?? mountBottom(cur);
  if (focus) b.api.focus();
}
function setBottom(on: boolean, focus = true) {
  const inside = bottom.contains(document.activeElement);
  shell.bottom = on;
  saveShell();
  syncBottom(on && focus);
  if (!on && inside) panel.focus();   // the keyboard never stays in a hidden terminal
  renderRail(getState());
}
const toggleBottom = () => setBottom(!shell.bottom);

{ // the divider: drag it, or Arrow Up and Down; the height is saved when it is let go
  const clampH = (v: number) => { const r = main.getBoundingClientRect(); return Math.round(Math.max(80, Math.min(v, r.height > 240 ? r.height - 120 : v))); };
  const set = (v: number) => { shell.h = clampH(v); bottom.style.flexBasis = `${shell.h}px`; };
  let on = false;
  split.addEventListener('pointerdown', (e) => { on = true; split.setPointerCapture(e.pointerId); e.preventDefault(); });
  split.addEventListener('pointermove', (e) => { if (on) set(main.getBoundingClientRect().bottom - e.clientY); });
  for (const k of ['pointerup', 'pointercancel']) split.addEventListener(k, () => { if (on) { on = false; saveShell(); } });
  split.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowUp' ? 20 : e.key === 'ArrowDown' ? -20 : 0;
    if (!d) return;
    e.preventDefault();
    set((shell.h || bottom.getBoundingClientRect().height) + d);
    saveShell();
  });
}

// ---- spaces
function showSpace(id: string, agent?: string) {
  if (!space(id)) return;
  cur = id;
  panel.show(id, agent);
  applyDrawer();
  syncBottom();
  redraw();
}
function redraw() {
  const s = getState();
  renderHeader(s);
  renderRail(s);
  renderCrew(s);
}

// ---- keys
const typing = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('.tp, .xterm, input, textarea, select, [contenteditable]');
// Ctrl+` while capturing: xterm stops every key it sends to the shell, so a listener below the terminal would never see it. Ctrl+Shift+` is the terminal's (a new one).
document.addEventListener('keydown', (e) => {
  if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || (e.key !== '`' && e.code !== 'Backquote')) return;
  e.preventDefault(); e.stopPropagation();
  toggleBottom();
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menuOf) { e.preventDefault(); closeMenu(true); return; }
  if (!e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
  const k = e.key.toLowerCase();
  if (e.shiftKey && (k === 'e' || k === 'g')) { e.preventDefault(); toggleDrawer(k === 'e' ? 'files' : 'changes'); }
  else if (!e.shiftKey && k >= '1' && k <= '9') {
    const x = spaces()[Number(k) - 1];
    if (x) { e.preventDefault(); showSpace(x.id); panel.focus(); }
  }
});

// ---- real git: the Changes badge keeps itself current while no drawer or diff is polling the same status
async function pollGit() {
  const sp = space(), g = app()?.git;
  if (!sp?.path || !g || document.hidden) return;   // of another machine too: its engine tells
  if (lowPower() && !railBtns.get('changes')?.checkVisibility?.()) return;   // low power: only while the badge is on the screen
  try {
    const r = await g.status(sp.id);
    if (r?.ok && isObj(r.data)) setGitStatus(sp.id, r.data as unknown as GitStatus);
  } catch { /* the badge keeps its last count */ }
}

// ---- start
{
  const s = getState(), want = s.threads.find((t) => t.id === s.current)?.space;
  cur = space(want ?? '') ? want! : spaces(s)[0]?.id ?? '';
}
if (cur) panel.show(cur);
applyDrawer();
syncBottom();
redraw();
let audio: AudioContext | null = null;
const wake = () => { if (!audio) { try { audio = new AudioContext(); } catch { return; } } if (audio.state === 'suspended') void audio.resume(); };
const cue = (kind: Cue) => { playCue(audio, kind, mergeSettings(read(SETTINGS_KEY) as never).sound && isLead()); };
const frontChat = (): string | null => {
  const pane = (document.activeElement?.closest?.('.apane[data-thread]') as HTMLElement | null) ?? document.querySelector('.apane[data-thread]') as HTMLElement | null;
  const id = pane?.dataset.thread ?? getState().current ?? '';
  if (id && document.querySelector(`.apane[data-thread="${id.replace(/["\\]/g, '\\$&')}"]`)) noteFront(id);
  return litChat((x) => !!document.querySelector(`.apane[data-thread="${x.replace(/["\\]/g, '\\$&')}"]`)) || null;
};
const pulse = (ids: string[]) => pulseRows(ids, still());
let lookAt = 0, lookId = '';
let litWas = '';
const seen = () => {
  const id = frontChat();
  if ((id ?? '') !== litWas) { litWas = id ?? ''; crewSig = ''; renderCrew(getState()); }
  if (!document.hasFocus() || !id) { lookAt = 0; lookId = ''; return; }
  if (id !== lookId) { lookId = id; lookAt = Date.now(); return; }
  if (!getState().threads.find((t) => t.id === id)?.attention || Date.now() - lookAt < 1000) return;   // also one that finishes while it is in front
  lookAt = Date.now() + 5000;
  void (globalThis as { bakery?: { agents?: { attention?(id: string): Promise<unknown> } } }).bakery?.agents?.attention?.(id);
};
const sounds = createWatch({
  play: cue,
  pulse,
  front: frontChat,
  focused: () => document.hasFocus(),
  lead: isLead,
  state: getState,
});
again(400, seen);
holdLead();
document.addEventListener('pointerdown', wake, true);
document.addEventListener('keydown', wake, true);
if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) { wake(); setTimeout(() => rest(audio), 1000); }
sounds.see(getState());
subscribe((s, ev) => {
  sounds.see(s);
  if (ev?.type === 'thread.line' || ev?.type === 'machine.load') { panel.delta(s, ev); return; }
  if (!s.projects.some((p) => p.id === mine)) { dropBottoms(s); panel.state(s); app()?.closeProject?.(mine); return; }   // the project was removed: its shells and saved views go, then its window
  dropBottoms(s);
  if (!space(cur, s)) { cur = spaces(s)[0]?.id ?? ''; if (cur) panel.show(cur); applyDrawer(); syncBottom(); }
  panel.state(s);
  frontChat();
  redraw();
});
app()?.repos?.onChange(() => { void loadRepos(); });
void pollGit();
setInterval(() => { void pollGit(); }, 5000);
addEventListener('focus', () => { void pollGit(); });
