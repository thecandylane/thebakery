import { registry, mods as modDefs, widgetWin } from './registry.ts';
import { inApp } from './web-pane.ts';
import { KINDS, SOURCES, STATES, clean, freshId, ownWin, readWidgets, scoped, titleOf, winId, writeWidgets } from './widgets.ts';
import type { Source, Widget } from './widgets.ts';
import type { WinDef } from './registry.ts';
import { cleanSticky, freeSpot, isSticky, readStickies, stickyId, stickyWin, writeStickies } from './stickies.ts';
import type { Sticky } from './stickies.ts';
import { TINTS } from './note-core.ts';
import type { NoteRow } from './note-core.ts';
import { isPaper } from './panes-core.ts';
import type { Paper } from './panes-core.ts';
import { pixelIcon } from './icons.ts';
import {
  loadSpaces, loadAgents, getState, subscribe, navigate, resolveApproval, setMod, setGrant, addMod, removeMod, markStopped,
  hydrateMods, serializeMods, modSource, modSeed, hungMods, startSim, stopSim, setRealProjects, sendLine, stopAgent,
} from './store.ts';
import { clamp, placed, mergeLayout, addWin, dropWin, parseCommand, clipPathFor, snapTarget, toggleFill, keyStep, circleHitsRect, topWinAt, buildGeo, windowZ } from './wm-core.ts';
import type { Layout } from './wm-core.ts';
import { createModHost, parseModStore } from './mod-host.ts';
import { createApps } from './app-frame.ts';
import { walled } from './sealed.ts';
import { createPreset } from './preset.ts';
import type { Preset } from './preset-core.ts';
import { APPS_KEY, appActions, appWins, NO_WALL, readRows, tells } from './apps.ts';
import { rippleAt } from './ripple.ts';
import { mergeSettings, SETTINGS_KEY, RAIL_W } from './settings.ts';
import { BAKER_KEY, mergePrefs } from './settings.ts';
import type { Place, Settings, Side } from './settings.ts';
import { createView } from './world-view.ts';
import { createSchools } from './world/schools.ts';
import { tiles, bakerDo } from './tiles.ts';
import type { TileApi, TileHandle } from './tiles.ts';
import { createSidebar } from './sidebar.ts';
import { connect as connectOptions, openFiles } from './options.ts';
import { moveRows } from './move-menu.ts';
import { livesMenu } from './lives-on.ts';
import { createPanel } from './space-panel.ts';
import type { Panel, PanelApi } from './space-panel.ts';
import { createCenter } from './control-center.ts';
import { add, connect, run as act, serve } from './actions.ts';
import type { Action, Opt } from './actions.ts';
import { createBar } from './cmdbar.ts';
import { createPane } from './baker-pane.ts';
import type { Pane, PaneApi } from './baker-pane.ts';
import { livePane } from './baker-live.ts';
import { bakerId } from './live.ts';
import { bakerProjects } from './sidebar-order.ts';
import { post } from './live-bridge.ts';
import { docsFromChats, giveDoc, looksFromChats, windowOf } from './doc-pane.ts';
import { lookPaper } from './paper-place.ts';
import type { Place as PaperPlace } from './paper-place.ts';
import { closeTerms, ipcBackend, mountTermPanel } from './term-panel.ts';
import { connect as followBaker } from './baker-run.ts';
import { markEl, setMark, redrawMarks } from './marks.ts';
import { HOME, waits } from './types.ts';
import { again, lowPower, setPowerMode, still, stillQuery } from './still.ts';
import { createWatch, holdLead, isLead, play as playCue, rest } from './sound.ts';
import { addedLine, dayTime, dueOf, FIELDS, finds, LABEL, STATES as STAGES, stateName } from './jobs-core.ts';
import type { Job } from './jobs-core.ts';
import { frontId as litChat, noteFront, pulseRows } from './front.ts';
import type { Cue } from './sound.ts';
import type { ModInfo, Rect, State, StoreEvent } from './types.ts';

const KEY = 'bakery.layout.v1', MODS_KEY = 'bakery.mods.v1', MODSTORE_KEY = 'bakery.modstore.v1.', BOOT_KEY = 'bakery.boot.v1', FRONT_KEY = 'bakery.front.v1';
const $ = (id: string): HTMLElement => document.getElementById(id)!;
const desk = $('desk'), layer = $('mods'), shelf = $('shelf'), snapEl = $('snap'), sideEl = $('side');
const seas = [$('sea1'), $('sea2')];
const launch = $('launch'), menu = $('menu'), needsBtn = $('needs'), spacesChip = $('spaces');

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}

const reduced = (): boolean => still();   // Reduce motion, or low power: no window motion either
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// ---- real projects: the app's registry (preload window.bakery.repos); a browser has none. Loaded before the window is locked, so a real project can have its own window.
interface Repos { list(): Promise<unknown>; add(): Promise<{ ok?: boolean; error?: unknown } | undefined>; onChange(cb: () => void): void }
const reposApi = (): Repos | undefined => (globalThis as { bakery?: { repos?: Repos } }).bakery?.repos;
async function loadRepos() {
  try {
    const r = await reposApi()!.list();
    setRealProjects(Array.isArray(r) ? r : isObj(r) ? r.data : null);
  } catch { /* the projects stay as they were */ }
}
{
  const repos = reposApi();
  if (repos) {
    repos.onChange(() => { void loadRepos(); });
    let late: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([loadRepos(), new Promise((done) => { late = setTimeout(done, 2000); })]);   // never wait on the app for long
    clearTimeout(late);
  }
}

// ---- the window: home shows the whole estate. A project window (?project=<id>, a known id) is the project shell (project-shell.ts), chosen by boot.ts.
document.documentElement.dataset.window = 'home';
document.title = 'Bakery';
// the app's own window when it is the app, else a browser tab: the control is never dead
function popOut(id: string) {
  const app = (globalThis as { bakery?: { openProject(id: string): void } }).bakery;
  if (app) app.openProject(id);
  else window.open('?project=' + encodeURIComponent(id), '_blank');
}

function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* the desktop works without storage */ }
}

// ---- mods: saved state first, so the first render already knows them

const savedLayout = read(KEY);
let savedMods = read(MODS_KEY);
const oldMods = isObj(savedLayout) ? savedLayout.mods : null;
if (savedMods === null && isObj(oldMods)) {
  // The first version kept only on/off booleans in the layout. mergeMods fills in the rest.
  savedMods = Object.fromEntries(Object.entries(oldMods).filter(([, on]) => typeof on === 'boolean').map(([id, on]) => [id, { on }]));
}
hydrateMods(savedMods);
// The shared sea replaces the built-in mods as the default: on the very first run (nothing saved) they go off, once.
const savedSettings = read(SETTINGS_KEY);
let settings: Settings = mergeSettings(savedSettings);
if (savedSettings === null) for (const m of getState().mods) if (m.builtin) setMod(m.id, false);
write(SETTINGS_KEY, settings);
// ---- the Baker widget: where it sits (docked on the right edge, floating, or its own app window) is remembered; the app's bridge carries the log and the pop-out
interface BakerBridge { send(t: string, v?: unknown): void; on(cb: (t: string, v: unknown) => void): void }
const bakerBridge = (): BakerBridge | undefined => (globalThis as { bakery?: { baker?: BakerBridge } }).bakery?.baker;
let prefs = mergePrefs(read(BAKER_KEY));
if (prefs.place === 'pop' && !bakerBridge()) prefs = { ...prefs, place: 'dock' };   // a browser has no window to pop out into
let popped = false;                    // the popped-out window is open
connect();
// The boot key is still set when the last start never settled: a hang leaves no chance to remove it.
for (const id of hungMods(getState().mods, read(BOOT_KEY) !== null)) markStopped(id);
write(MODS_KEY, serializeMods());

// ponytail: a mod that hangs the page more than 5 s after the start, or after it was added or switched on, is not caught.
let settling: ReturnType<typeof setTimeout> | undefined;
function settled() {
  clearTimeout(settling);
  try { localStorage.removeItem(BOOT_KEY); } catch { /* nothing to remove */ }
}
function arm() {
  write(BOOT_KEY, 1);
  clearTimeout(settling);
  settling = setTimeout(settled, 5000);
}
arm();
addEventListener('pagehide', settled);

// A mod's saved object: one JSON object per mod.
const stored = (id: string): Record<string, unknown> => {
  try { return parseModStore(localStorage.getItem(MODSTORE_KEY + id)); } catch { return {}; }
};

// ---- layout

// Widget windows of mods that are on. The window of a mod that is off is gone, its frame kept in the layout.
let widgetDefs: WinDef[] = [];
let owned = readWidgets();   // the owner's own widgets, each a window made from a template (widgets.ts)
let stickies = readStickies();   // the notes that stand on the desk (stickies.ts)
const ownDefs = (): WinDef[] => [...owned.map((w) => ownWin(w, getState().projects)), ...stickies.map(stickyWin)];
let appRows = readRows(read(APPS_KEY));   // the apps of this desk (apps.ts)
const defs = (): WinDef[] => [...registry, ...widgetDefs, ...appWins(appRows), ...ownDefs()];
const byId = (id: string) => defs().find((r) => r.id === id);
// The space panel has no shelf chip and no launcher entry: the sidebar and the Spaces chip stand for it. A sticky has none either: the Notepad's list does.
const listed = (r: WinDef) => r.id !== 'space' && !isSticky(r.id);

const withWidgets = getState().mods.filter((m) => m.hasWidget);
let layout: Layout = mergeLayout([...registry, ...withWidgets.map((m, i) => widgetWin(m, i)), ...appWins(appRows), ...ownDefs()], savedLayout);
{ const f = layout.wins.machines, r = registry.find((x) => x.id === 'machines'); if (f && r && r.h > 176 && f.w === 300 && f.h === 176) Object.assign(f, { x: r.x, w: r.w, h: r.h }); }   // This Mac kept at the size of the list it was before
{ const f = layout.wins.jobs, r = registry.find((x) => x.id === 'jobs'); if (f && r && f.w === 420 && f.h === 300) Object.assign(f, { x: r.x, y: r.y, w: r.w, h: r.h }); }   // Jobs too
{ const f = layout.wins.notepad, r = registry.find((x) => x.id === 'notepad'); if (f && r && f.w === 380 && f.h === 260) Object.assign(f, { x: r.x, y: r.y, w: r.w, h: r.h }); }   // and the Notepad, from before it had a list
layout.mods = {}; // migrated above; the booleans now live in bakery.mods.v1
function save() {
  write(KEY, layout);
}

let audio: AudioContext | null = null;
const host = createModHost(layer, {
  onAt,
  onBlip,
  onDead: (id) => markStopped(id),
  onStoreSet(id, key, value) {
    write(MODSTORE_KEY + id, { ...stored(id), [key]: value });
  },
  source(id, kind) {
    const d = modDefs.find((m) => m.id === id);
    if (d) return d[kind] ?? null;
    const u = modSource(id);
    return u && u.kind === kind ? u.source : null;
  },
  seed: (id) => modSeed(id),
  stored,
  onWidget: (id) => fillWidget(id),
});

interface Running { win: HTMLElement; body: HTMLElement; frame: HTMLIFrameElement | null; loaded: boolean; tile?: TileHandle }
const els = new Map<string, Running>(); // every running window
const keep = new Set<string>();         // minimized windows still flying to the shelf (or the panel to its row)
const prior = new Map<string, Rect>();  // the frame before a snap or a fill
const mq = matchMedia('(max-width: 720px)');
let phone = mq.matches;
let terms: { dispose(): void } | null = null;   // the Terminal window's shells, on live data
const SHELL = 'desk/home';
let panel: Panel | null = null;         // the space panel's body, while its window is mounted
let drawer = false;                     // a phone: the sidebar is open as a drawer over the desk
let railStart = matchMedia('(max-width: 1099px)').matches;   // under 1100 px the sidebar starts as the rail, until it is folded by hand

const deskBox = () => ({ w: desk.clientWidth, h: desk.clientHeight });
// The docked Baker is the right edge of the desk: windows keep to what is left of it.
const docked = () => !phone && prefs.place === 'dock' && isOpen('baker');
const area = () => { const a = deskBox(); return { w: a.w - (docked() ? prefs.w : 0), h: a.h }; };
const isOpen = (id: string) => els.has(id) && layout.wins[id]!.state === 'open' && !(phone && isSticky(id));   // a narrow desk shows one window at a time: its notes are in the Notepad
const frontId = () => [...layout.order].reverse().find(isOpen);

// How the sidebar shows now, and the strip on the left it keeps: windows start to the right of it and never slide under it.
const folded = (): Side['fold'] => (phone ? 'bar' : railStart && settings.side.fold === 'open' ? 'rail' : settings.side.fold);
const left = () => { const f = folded(); return f === 'bar' ? 0 : (f === 'rail' ? RAIL_W : settings.side.w) + 16; };

// ---- layout to DOM

// What is drawn: the saved frame clamped to the desk, a default one on the real edges. The saved frame itself changes
// only when the user drags, so a smaller browser window never moves windows for good.
function shown(id: string): Rect {
  if (id === 'baker' && prefs.place === 'dock') { const a = deskBox(); return { x: Math.max(0, a.w - prefs.w), y: 0, w: prefs.w, h: a.h }; }
  const a = area(), f = layout.wins[id]!, r = byId(id);
  const q = a.w && a.h ? clamp(r ? placed(r, f, a) : f, a, left()) : f;
  return id === 'crawler' && a.w && a.h ? { ...q, x: Math.max(left(), Math.min(q.x, a.w - q.w)), y: Math.max(0, Math.min(q.y, a.h - q.h)) } : q;   // the card of a creature comes by itself: it stands whole on the desk
}

function place(id: string) {
  const { x, y, w, h } = shown(id);
  Object.assign(els.get(id)!.win.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
}

// The windows that show a decision button: the registry's guards, and the space panel while one of its panes does.
let asksRights = false;   // the Mods window asks for an app's rights: nothing may be drawn over that card
const guarded = () => {
  const s = getState(), ids = defs().filter((r) => r.guard && r.guard(s)).map((r) => r.id);
  if (panel?.guard(s) && !ids.includes('space')) ids.push('space');
  if (asksRights) ids.push('mods');
  return ids;
};
// A page redraws a moment after its guard turns off and still shows its old buttons until then,
// so its hole is held for that moment.
const held = new Set<string>();
const guarding = () => [...new Set([...guarded(), ...held])];   // what the desk treats as guarded: the live ones and the held ones
let wasGuarded = guarded();
// A guarded window that is animating hides the mod layer for that time: its buttons are not where the hole is.
let hiding = 0;
const hideLayer = (by: number) => {
  hiding += by;
  for (const l of [layer, ...seas]) l.classList.toggle('hold', hiding > 0);
};

const frameOf = (id: string): Rect => (phone ? { x: 0, y: 0, ...area() } : shown(id));

// The rects of every visible window that shows a decision button.
function guardRects(): Rect[] {
  return guarding().filter(isOpen).map(frameOf);
}

// While the owner works, every open window is a rock: the sea and the mod layer are cut around all of them, so creatures pass behind.
let working = false;
// The mod layer is cut around those, and mods with the desk grant are told where they are.
function clip() {
  const a = area();
  const rects = guardRects();
  const open = layout.order.filter(isOpen).map(frameOf);
  const rocks = layout.order.filter((id) => isOpen(id) && byId(id)?.rock).map(frameOf);
  const path = clipPathFor(a, working && !phone ? open : [...rects, ...rocks]);
  for (const l of [layer, ...seas]) l.style.clipPath = path;
  cover(a, layout.order.filter(isOpen));
  view.refresh();
  if (!a.w || !a.h) return;
  host.geo(buildGeo(a, open, rects));
}

// The guards may have changed: a guard that turned off is held a moment, then the holes are cut again.
function reguard() {
  const now = guarded();
  for (const id of wasGuarded) {
    if (now.includes(id)) continue;
    held.add(id);
    setTimeout(() => { held.delete(id); markGuards(); clip(); }, 250);
  }
  wasGuarded = now;
  markGuards();
  clip();
}

// In phone mode CSS makes the windows fill the desk, whatever frame is set here.
function fit() {
  for (const id of els.keys()) place(id);
  clip();
}

const chipOf = (id: string) => ([...shelf.children] as HTMLElement[]).find((c) => c.dataset.id === id);

// ---- the bar: pinned chips, then project chips, then the other open windows

// The app's own window list; in a browser there is none, and then there are no project chips.
interface BakeryApp { openProject(id: string): void; projects?(): Promise<string[]>; onProjects?(cb: (ids: string[]) => void): void; closeProject?(id: string): void }
const bakeryApp = (): BakeryApp | undefined => (globalThis as { bakery?: BakeryApp }).bakery;
let openProjects: string[] = [];   // ids of the project windows open now
// A tile, Needs You (it has its red button) and the space panel (the sidebar stands for it) never take a chip.
const notBar = (r: WinDef) => r.kind === 'tile' || r.id === 'needs' || r.id === 'space' || isSticky(r.id) || (r.id === 'map' && !getState().demo && !isOpen('map'));   // live, Estate has one machine to show: it waits in the Bakery menu
interface BarDrag { id: string; chip: HTMLElement; x0: number; moved: boolean; dead: boolean }
let barDrag: BarDrag | null = null;   // a chip pressed for a drag; `moved` once it went past 4 px
let stale = false;                    // the bar changed under a drag: drawn when it ends
let swallow = false;                  // the click that ends a drag opens nothing

function playIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ width: '8', height: '14', viewBox: '0 0 4 7', fill: 'currentColor', 'shape-rendering': 'crispEdges', 'aria-hidden': 'true', class: 'px' })) svg.setAttribute(k, v);
  for (const [x, y, hh] of [[0, 0, 7], [1, 1, 5], [2, 2, 3], [3, 3, 1]]) {
    const r = document.createElementNS(ns, 'rect');
    for (const [k, v] of Object.entries({ x, y, width: 1, height: hh })) r.setAttribute(k, String(v));
    svg.append(r);
  }
  return svg;
}

// One chip of the bar. key: a window id, or p:<id> for a project. closed: an outline in its own colour.
function barChip(key: string, color: string, icon: Node, label: string, state: string, extra: Record<string, string> = {}) {
  const chip = h('button', { class: `chip shelf-chip bg-${color}`, 'data-id': key, 'data-state': state, ...extra }, icon, label);
  chip.style.setProperty('--c', `var(--${color})`);
  chip.addEventListener('contextmenu', (e) => { e.preventDefault(); openCtx(key); });
  chip.addEventListener('keydown', (e) => {
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); openCtx(key); }
  });
  return chip;
}

function winChip(r: WinDef, pinned: boolean, front: string | undefined) {
  const state = r.id === 'baker' && prefs.place === 'pop' ? (popped ? 'open' : 'closed') : els.has(r.id) ? layout.wins[r.id]!.state : 'closed';
  const chip = barChip(r.id, r.color, pixelIcon(r.icon, 2), r.title, state, { 'aria-pressed': String(r.id === front), ...(pinned ? { 'data-pin': '1' } : {}) });
  chip.addEventListener('click', () => {
    if (swallow) { swallow = false; return; }
    if (r.id === 'baker' && prefs.place === 'pop') toPop(!popped, true);   // its window is the app's: the chip opens and shuts it
    else if (state !== 'open') show(r.id);
    else if (r.id === front) minimize(r.id);
    else raise(r.id);
  });
  // drag along the bar: the chip follows the pointer and, dropped between pinned chips, takes that place in the pins
  chip.addEventListener('pointerdown', (e) => { if (e.button === 0) barDrag = { id: r.id, chip, x0: e.clientX, moved: false, dead: false }; });
  chip.addEventListener('pointermove', (e) => {
    const d = barDrag;
    if (!d || d.chip !== chip || d.dead) return;
    if (!(e.buttons & 1)) { barDrag = null; chip.classList.remove('lift'); chip.style.transform = ''; return; }   // the release was missed
    const dx = e.clientX - d.x0;
    if (!d.moved) {
      if (Math.abs(dx) <= 4) return;
      d.moved = true;
      chip.setPointerCapture?.(e.pointerId);
      chip.classList.add('lift');
    }
    chip.style.transform = `translateX(${Math.round(dx)}px)`;
  });
  chip.addEventListener('pointerup', (e) => releaseChip(chip, e.clientX));
  chip.addEventListener('pointercancel', () => releaseChip(chip, null));
  chip.addEventListener('lostpointercapture', () => releaseChip(chip, null));
  if (pinned) {
    chip.addEventListener('keydown', (e) => {
      if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      const ids = ([...shelf.children] as HTMLElement[]).filter((c) => c.dataset.pin).map((c) => c.dataset.id!);
      const to = ids[ids.indexOf(r.id) + (e.key === 'ArrowLeft' ? -1 : 1)];
      if (to) repin(r.id, to, e.key === 'ArrowRight');
    });
  }
  return chip;
}

// pins with `id` put before `ref`, or after it
function repin(id: string, ref: string, after = false) {
  const p = settings.pins.filter((x) => x !== id), at = p.indexOf(ref);
  if (at < 0) p.push(id); else p.splice(at + (after ? 1 : 0), 0, id);
  if (p.join() !== settings.pins.join()) set({ pins: p });
}

function releaseChip(chip: HTMLElement, x: number | null) {
  const d = barDrag;
  if (!d || d.chip !== chip) return;
  barDrag = null;
  if (!d.moved) return;   // a plain press: its click follows
  swallow = true;
  setTimeout(() => { swallow = false; }, 0);   // no click may come (released elsewhere)
  chip.classList.remove('lift');
  chip.style.transform = '';
  if (x !== null && !d.dead) {
    const pins = ([...shelf.children] as HTMLElement[]).filter((c) => c.dataset.pin && c.dataset.id !== d.id);
    const rects = pins.map((c) => c.getBoundingClientRect());
    // an unpinned chip is pinned only when dropped within the pinned chips
    if (rects.length && (settings.pins.includes(d.id) || (x >= rects[0]!.left && x <= rects.at(-1)!.right))) {
      const at = rects.findIndex((q) => x < q.left + q.width / 2);
      if (at < 0) repin(d.id, pins.at(-1)!.dataset.id!, true); else repin(d.id, pins[at]!.dataset.id!);
    }
  }
  if (stale) renderShelf();
}
// Escape cancels a drag in progress
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !barDrag?.moved || barDrag.dead) return;
  barDrag.dead = true;
  barDrag.chip.classList.remove('lift');
  barDrag.chip.style.transform = '';
}, true);

// One chip for each pinned project and each open project window: the pinned first, in pin order, then the rest by name.
function projectChips(): HTMLElement[] {
  const app = bakeryApp();
  if (!app?.projects) return [];
  const known = getState().projects, have = (id: string) => known.some((p) => p.id === id);
  const pinned = settings.pinProjects.filter(have);
  const rest = openProjects.filter((id) => have(id) && !pinned.includes(id)).sort((a, b) => a.localeCompare(b));
  return [...pinned, ...rest].map((id) => {
    const chip = barChip('p:' + id, known.find((p) => p.id === id)!.color, playIcon(), id, openProjects.includes(id) ? 'open' : 'closed', { 'data-project': id });
    chip.addEventListener('click', () => app.openProject(id));
    return chip;
  });
}

function renderShelf() {
  if (barDrag?.moved) { stale = true; return; }
  stale = false;
  const front = frontId();
  const active = document.activeElement as HTMLElement | null;
  const had = shelf.contains(active) && active?.dataset.id;
  const pinned = settings.pins.map(byId).filter((r): r is WinDef => !!r && !notBar(r));
  const loose = defs().filter((r) => !notBar(r) && els.has(r.id) && !settings.pins.includes(r.id));
  shelf.replaceChildren(...pinned.map((r) => winChip(r, true, front)), ...projectChips(), ...loose.map((r) => winChip(r, false, front)));
  // The focused chip was just replaced: put focus on its successor.
  if (had) chipOf(had)?.focus({ preventScroll: true });
}

// ---- the menu of a chip: Keep in bar, Close

const ctx = h('div', { class: 'ctx', role: 'menu', 'aria-label': 'Bar item', hidden: '' });
$('bar').append(ctx);
let ctxFor = '';
const ctxItems = () => [...ctx.querySelectorAll('[role^="menuitem"]')] as HTMLElement[];
function closeCtx(back = false) {
  if (ctx.hidden) return;
  ctx.hidden = true;
  const key = ctxFor;
  ctxFor = '';
  if (back) { const c = chipOf(key); if (c) c.focus({ preventScroll: true }); else launch.focus({ preventScroll: true }); }
}
function openCtx(key: string) {
  const chip = chipOf(key);
  if (!chip) return;
  closeMenu();
  const proj = key.startsWith('p:'), id = key.slice(2);
  const pinned = proj ? settings.pinProjects.includes(id) : settings.pins.includes(key);
  const live = proj ? openProjects.includes(id) : els.has(key);
  const pin = h('button', { class: 'menu-item', role: 'menuitemcheckbox', 'aria-checked': String(pinned), 'data-key': 'pin' }, h('span', { class: 'grow' }, 'Keep in bar'), h('span', { class: 'dim' }, pinned ? 'on' : ''));
  pin.addEventListener('click', () => {
    closeCtx();
    if (proj) set({ pinProjects: pinned ? settings.pinProjects.filter((x) => x !== id) : [...settings.pinProjects, id] });
    else set({ pins: pinned ? settings.pins.filter((x) => x !== key) : [...settings.pins, key] });
    const c = chipOf(key);
    if (c) c.focus({ preventScroll: true }); else launch.focus({ preventScroll: true });
  });
  const shut = h('button', { class: 'menu-item', role: 'menuitem', 'data-key': 'close' }, h('span', { class: 'grow' }, 'Close'));
  shut.addEventListener('click', () => {
    closeCtx();
    if (proj) bakeryApp()?.closeProject?.(id); else if (els.has(key)) close(key);   // it may have closed while the menu was up
    const c = chipOf(key);
    if (c) c.focus({ preventScroll: true }); else launch.focus({ preventScroll: true });
  });
  ctx.replaceChildren(pin, ...(live ? [shut] : []));
  const b = chip.getBoundingClientRect(), bar = $('bar').getBoundingClientRect();
  ctx.style.left = Math.max(0, Math.round(b.left - bar.left)) + 'px';
  ctxFor = key;
  ctx.hidden = false;
  pin.focus({ preventScroll: true });
}
ctx.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); closeCtx(true); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const items = ctxItems(), i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]!.focus({ preventScroll: true });
  } else if (e.key === 'Enter') { e.preventDefault(); (document.activeElement as HTMLElement).click(); }
});
ctx.addEventListener('focusout', (e) => {
  const to = e.relatedTarget as Node | null;
  if (to && !ctx.contains(to)) closeCtx();
});

// A window that shows a decision button is opaque, even in glass.
function markGuards() {
  const g = guarding();
  for (const [id, rec] of els) rec.win.classList.toggle('guard', g.includes(id));
}

function sync() {
  const front = frontId();
  layout.order.forEach((id, i) => {
    const rec = els.get(id);
    if (!rec) return;
    rec.win.style.zIndex = String(windowZ(i, id === front));
    rec.win.hidden = layout.wins[id]!.state === 'min' && !keep.has(id);
  });
  markGuards();
  renderShelf();
  clip();
}

function commit() {
  sync();
  save();
}

// ---- motion (all of it skipped under reduced motion)

// Frames that take a window from its place to the target box: shrunk and moved onto it, and clear.
function flyTo(win: HTMLElement, to: DOMRect): Keyframe[] {
  const from = win.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const sx = Math.max(0.05, to.width / from.width), sy = Math.max(0.05, to.height / from.height);
  return [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0 }];
}

// The slurp: the panel shrinks and flies to its place in the task bar on a curve, pinched toward it. `back` plays it the other way, out of there.
function slurp(win: HTMLElement, to: DOMRect, back: boolean): Keyframe[] {
  const r = win.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (r.left + r.width / 2), dy = to.top + to.height / 2 - (r.top + r.height / 2), bend = Math.min(90, Math.abs(dx) * 0.3 + 20);
  const k: Keyframe[] = [
    { transform: 'translate(0px, 0px) scale(1)', clipPath: 'inset(0% 0% 0% 0% round 4px)', opacity: 1 },
    { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - bend}px) scale(0.55)`, clipPath: 'inset(0% 20% 0% 20% round 24px)', opacity: 0.9 },
    { transform: `translate(${dx}px, ${dy}px) scale(0.05)`, clipPath: 'inset(34% 42% 34% 42% round 40px)', opacity: 0 },
  ];
  return (back ? k.reverse() : k).map((f, i) => ({ ...f, offset: i / 2 }));
}
const AWAY: KeyframeAnimationOptions = { duration: 280, easing: 'cubic-bezier(.6,0,.9,.5)', fill: 'forwards' };
const BACK: KeyframeAnimationOptions = { duration: 240, easing: 'cubic-bezier(.1,.5,.4,1)' };

function animate(id: string, win: HTMLElement, frames: Keyframe[], direction: PlaybackDirection, done?: () => void, timing: KeyframeAnimationOptions = {}): Animation | undefined {
  if (reduced()) { done?.(); return; }
  const hide = id === 'space' || guarding().includes(id);   // the panel can turn guarded mid-flight, so it always flies clear of the sea
  if (hide) hideLayer(1);
  const a = win.animate(frames, { duration: 160, easing: 'ease-out', direction, ...timing });
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    if (hide) hideLayer(-1);
    done?.();
    if (timing.fill === 'forwards') a.cancel();   // the last frame held until `done` hid the window; now it lets go
  };
  a.onfinish = end;
  a.oncancel = end;
  return a;
}

// ---- window actions

function toFront(id: string) {
  layout.order.splice(layout.order.indexOf(id), 1);
  layout.order.push(id);
}

function raise(id: string) {
  if (layout.order.at(-1) === id) return;
  toFront(id);
  commit();
}

// Opens a closed window (it grows from the launcher), restores a minimized one (it flies back from its chip), and raises it.
function show(id: string, write = true) {   // write: the keyboard goes to it, where one opens it to write
  if (!byId(id)) return;
  if (id === 'baker' && prefs.place === 'pop') { toPop(true, true); return; }
  if (id === 'space') { openSpace(panel?.space() ?? defaultSpace()); return; }
  const fresh = !els.has(id);
  const was = layout.wins[id]!.state;
  if (fresh) mount(id);
  layout.wins[id]!.state = 'open';
  toFront(id);
  commit();
  if (id === 'baker') fit();   // the dock takes the desk's right edge: the windows move clear of it
  if (write && (id === 'notepad' || isSticky(id))) toPage(id, { t: 'focus' });
  const win = els.get(id)!.win;
  if (id === 'baker' && prefs.place === 'dock') return;   // the dock is an edge: it does not fly
  if (fresh) animate(id, win, flyTo(win, launch.getBoundingClientRect()), 'reverse');
  else if (was === 'min') {
    const chip = chipOf(id);
    if (chip) animate(id, win, flyTo(win, chip.getBoundingClientRect()), 'reverse');
  }
}

// Says something to a window's page, once it is there.
const mail = new Map<string, Record<string, unknown>[]>();
function toPage(id: string, msg: Record<string, unknown>) {
  const r = els.get(id); if (!r?.loaded) { mail.set(id, [...(mail.get(id) ?? []), msg]); return; }
  if (msg.t === 'focus') r.frame?.focus({ preventScroll: true });
  r.frame?.contentWindow?.postMessage(msg, location.origin);
}

function minimize(id: string) {
  if (id === 'baker' && prefs.place === 'pop') { toPop(false); return; }
  if (id === 'space') { putAway(); return; }
  const rec = els.get(id)!;
  layout.wins[id]!.state = 'min';
  keep.add(id);
  commit();
  if (id === 'baker') fit();
  const chip = chipOf(id);
  const finish = () => {
    keep.delete(id);
    if (layout.wins[id]!.state === 'min') rec.win.hidden = true;
  };
  if (chip) animate(id, rec.win, flyTo(rec.win, chip.getBoundingClientRect()), 'normal', finish);
  else finish();
}

function close(id: string) {
  if (id === 'baker' && prefs.place === 'pop') { toPop(false); return; }
  const rec = els.get(id)!;
  els.delete(id);
  rec.tile?.dispose?.();
  if (id === 'mods') asksRights = false;
  if (id === 'baker') { pane?.dispose(); pane = null; }
  if (terms && id === 'terminal') { terms.dispose(); terms = null; closeTerms(SHELL, ipcBackend()); }   // closed, its shells end; put away, they go on
  if (id === 'space') { panel?.dispose(); panel = null; keep.delete(id); }   // the agents keep running: only the view of them goes
  layout.wins[id]!.state = 'closed';
  commit();
  mail.delete(id);
  if (leaving.has(id)) dropOwned(id);
  if (isSticky(id)) { stickies = stickies.filter((x) => stickyId(x) !== id); writeStickies(stickies); dropWin(layout, id); prior.delete(id); commit(); }   // the note stays in the Notepad
  if (id === 'baker') fit();
  if (id === 'space') side.state(getState());
  rec.win.style.pointerEvents = 'none';
  animate(id, rec.win, [{ opacity: 1 }, { opacity: 0 }], 'normal', () => rec.win.remove());
}

function showSnap(t: Rect | null) {
  snapEl.hidden = !t;
  if (t) Object.assign(snapEl.style, { left: t.x + 'px', top: t.y + 'px', width: t.w + 'px', height: t.h + 'px' });
}

function startDrag(e: PointerEvent, id: string, mode: 'move' | 'size') {
  if (phone || e.button !== 0) return;
  const w = layout.wins[id]!;
  const from = { ...shown(id) };
  const x0 = e.clientX, y0 = e.clientY;
  const target = e.currentTarget as HTMLElement;
  let snap: Rect | null = null, moved = false;
  target.setPointerCapture(e.pointerId);
  desk.classList.add('dragging');
  const move = (ev: PointerEvent) => {
    const dx = Math.round(ev.clientX - x0), dy = Math.round(ev.clientY - y0);
    const next = mode === 'move' ? { ...from, x: from.x + dx, y: from.y + dy } : { ...from, w: from.w + dx, h: from.h + dy };
    Object.assign(w, clamp(next, area(), left()));
    place(id);
    clip();
    if (mode === 'move') {
      moved ||= Math.abs(dx) + Math.abs(dy) > 3; // a click on the bar is not a drag
      const r = desk.getBoundingClientRect();
      snap = moved ? snapTarget({ x: ev.clientX - r.left, y: ev.clientY - r.top }, area(), left()) : null;
      showSnap(snap);
    }
  };
  const end = () => {
    target.removeEventListener('pointermove', move);
    target.removeEventListener('pointerup', up);
    target.removeEventListener('pointercancel', end);
    target.removeEventListener('lostpointercapture', end);
    desk.classList.remove('dragging');
    showSnap(null);
    save();
  };
  const up = () => {
    if (snap) {
      prior.set(id, from);
      Object.assign(w, clamp(snap, area(), left()));
      place(id);
      clip();
    }
    end();
  };
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', up);
  target.addEventListener('pointercancel', end);
  // Capture can end with no pointerup; without this every frame would keep ignoring the mouse.
  target.addEventListener('lostpointercapture', end);
}

// Double-click on the title bar: fill the desk, or back to the frame before.
function toggleFillOf(id: string) {
  const r = toggleFill(shown(id), prior.get(id), area(), left());
  if (r.before) prior.set(id, r.before);
  else prior.delete(id);
  Object.assign(layout.wins[id]!, r.rect);
  place(id);
  clip();
  save();
}

// Alt+Arrow moves a window by 20 px, Alt+Shift+Arrow resizes it. Not from a text field: there Option+Arrow moves the caret.
function onKey(e: KeyboardEvent, id: string) {
  if (!e.altKey || e.ctrlKey || e.metaKey || phone || (id === 'baker' && prefs.place === 'dock') || (e.target as Element | null)?.closest?.('textarea, input, select')) return;
  const next = keyStep(shown(id), e.key, e.shiftKey, area(), left());
  if (!next) return;
  e.preventDefault();
  Object.assign(layout.wins[id]!, next);
  place(id);
  clip();
  save();
}

function mount(id: string) {
  const r = byId(id)!;
  const tile = r.kind === 'tile', isPanel = id === 'space', own = r.kind === 'baker', shell = r.kind === 'term';
  const frame = r.mod || r.app || tile || isPanel || own || shell ? null : h('iframe', { src: r.src, title: r.title });
  const body = h('div', { class: 'body' });
  if (frame) { frame.style.visibility = 'hidden'; body.append(frame); }   // shown once its look is set, so glass never flashes white
  const min = h('button', { class: 'link', 'aria-label': `Minimize ${r.title}` }, '[_]');
  const x = h('button', { class: 'link', 'aria-label': `Close ${r.title}` }, '[x]'), more = h('button', { class: 'link', 'data-k': 'setup', 'aria-label': `Set up ${r.title}` }, '[...]');
  more.addEventListener('click', () => frame?.contentWindow?.postMessage({ t: 'widget.setup' }, location.origin));
  // The panel's title bar is its tab row, filled by space-panel.ts; its empty part drags the window like any bar.
  const bar = isPanel ? h('div', { class: `bar sp-bar bg-${r.color}` })
    : h('div', { class: `bar bg-${r.color}`, tabindex: '0' }, pixelIcon(r.icon, 2), h('span', { class: 'title' }, r.title), ...(tile || isSticky(id) ? [x] : r.setup ? [more, min, x] : [min, x]));
  const grip = h('div', { class: 'grip', 'aria-hidden': 'true' }, pixelIcon('grip', 2));
  const win = h('section', { class: isSticky(id) ? 'win sticky' : r.mod ? 'win widget' : tile ? 'win tile' : isPanel ? 'win space' : own ? 'win baker' : 'win', 'data-id': id, 'aria-label': r.title }, ...(own ? [] : [bar]), body, ...(tile ? [] : [grip]));
  win.style.setProperty('--c', `var(--${r.color})`);
  if (isSticky(id)) win.style.setProperty('--tint', TINTS[stickies.find((s) => stickyId(s) === id)!.color]);

  const rec: Running = { win, body, frame, loaded: false };
  els.set(id, rec);
  place(id);

  // The pressed button is hidden or gone afterwards, so keyboard focus moves somewhere that still exists.
  min.addEventListener('click', () => { minimize(id); chipOf(id)?.focus({ preventScroll: true }); });
  x.addEventListener('click', () => { close(id); launch.focus({ preventScroll: true }); });
  bar.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest('button, [role="tab"]')) startDrag(e, id, 'move'); });
  bar.addEventListener('dblclick', (e) => { if (!phone && !(e.target as Element).closest('button, [role="tab"]')) toggleFillOf(id); });
  grip.addEventListener('pointerdown', (e) => startDrag(e, id, 'size'));
  win.addEventListener('pointerdown', () => raise(id), true);
  win.addEventListener('keydown', (e) => {
    // Escape inside the panel puts it away, unless something in it (a menu) took the key first
    if (isPanel && e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); putAway(true); return; }
    onKey(e, id);
  });
  frame?.addEventListener('load', () => {
    rec.loaded = true;
    const cw = frame.contentWindow!;
    paintPage(frame);
    frame.style.visibility = '';
    if ((id === 'docs' || id === 'sheets' || id === 'data' || id === 'boards' || id === 'slides' || id === 'solids' || id === 'designs') && docAt[id]) { cw.postMessage({ t: 'open', ...docAt[id] }, location.origin); docAt[id] = null; }
    if (id === 'jobs' && jobAt) { cw.postMessage({ t: 'open', id: jobAt }, location.origin); jobAt = ''; }
    cw.postMessage({ t: 'world', id: view.home() }, location.origin);
    cw.postMessage({ t: 'state', state: getState() }, location.origin);
    const l = mail.get(id) ?? []; mail.delete(id); for (const m of l) toPage(id, m);
    // Clicks and keys inside the page never reach the shell's own listeners.
    cw.addEventListener('pointerdown', (e) => { apps.typed(e); closeMenu(); closeCtx(); center.close(); wake(); raise(id); view.poke(id); }, true);
    cw.addEventListener('blur', apps.check); cw.addEventListener('keydown', (e) => { apps.typed(e); wake(); view.poke(id); onKey(e, id); cmdBar.keys(e); }, true);
    // The sea hears the cursor over a page too: its position, shifted by the frame.
    cw.addEventListener('pointermove', (e) => { const f = frame.getBoundingClientRect(); view.pointer(e.clientX + f.left, e.clientY + f.top); });
    cw.document.documentElement.addEventListener('pointerleave', () => view.pointerOut());
  });
  desk.insertBefore(win, layer);
  markGuards();
  if (own) mountBaker(win, body);
  if (shell) { const host = h('div', { class: 'tp-host' }); body.append(host); body.classList.add('shell'); terms = mountTermPanel(host, { key: SHELL, backend: ipcBackend(), cwd: '~' }); }   // live: a real shell, in the home folder
  if (r.mod) fillWidget(r.mod);
  if (r.app) void fillApp(r);
  if (tile) {
    // a tile with no builder yet stays an empty frame
    rec.tile = tiles[id]?.(body, tileApi(id));
    rec.tile?.state?.(getState());
  }
  if (isPanel) {
    panel = createPanel(bar, body, panelApi);
    panel.show(lastSpace());   // the one that was in front, with its tab and pane (the panel keeps those); none: it holds none
  }
}

// ---- the Baker widget: one pane, three places. Docked it is the desk's right edge (windows keep clear of it), floating it is a desk window dragged by its head,
// popped out it is the app's own window, asked for over the bridge and never given focus unless the person clicked.
let pane: Pane | null = null;
function toPop(on: boolean, focus = false) { bakerBridge()?.send('pop', { on, focus: on && focus }); }
function savePrefs() { write(BAKER_KEY, prefs); }
function markBaker() {
  els.get('baker')?.win.classList.toggle('docked', prefs.place === 'dock');
  pane?.state(getState());
}
function setPlace(p: Place) {
  if (p === prefs.place || (p === 'pop' && !bakerBridge())) return;
  const was = prefs.place;
  prefs = { ...prefs, place: p, up: p === 'pop' };
  savePrefs();
  if (p === 'pop') {
    if (isOpen('baker')) { layout.wins.baker!.state = 'min'; commit(); }   // hidden here; the window is the app's
    toPop(true, true);
  } else {
    if (was === 'pop') toPop(false);
    show('baker');   // it stays in view wherever it moves
  }
  markBaker();
  fit();
  commit();
}
// words typed for the Baker (the bar's Ask Baker row, here or in a project window): the widget opens where it sits and keeps them for its composer.
// The person asked for it, so its own window comes to the front.
function openBaker() { if (drawer) setDrawer(false); if (prefs.place === 'pop') { toPop(true, true); return; } show('baker'); pane?.el.querySelector('textarea')?.focus({ preventScroll: true }); }
function askBaker(text: string) { if (prefs.place === 'pop') toPop(true, true); else show('baker'); pane?.draft(text); }
const bakerApi: PaneApi = { place: (): Place => prefs.place, setPlace, canPop: () => !!bakerBridge(), go: (kind, id) => go(kind, id), close: () => { close('baker'); launch.focus({ preventScroll: true }); } };

// The left edge of the docked widget drags its width.
function dockDrag(e: PointerEvent) {
  if (e.button !== 0) return;
  const t = e.currentTarget as HTMLElement, x0 = e.clientX, w0 = prefs.w;
  t.setPointerCapture(e.pointerId);
  desk.classList.add('dragging');
  const move = (ev: PointerEvent) => { prefs = mergePrefs({ ...prefs, w: w0 - (ev.clientX - x0) }); fit(); };
  const end = () => {
    t.removeEventListener('pointermove', move);
    t.removeEventListener('pointerup', end);
    t.removeEventListener('pointercancel', end);
    t.removeEventListener('lostpointercapture', end);
    desk.classList.remove('dragging');
    savePrefs();
  };
  t.addEventListener('pointermove', move);
  t.addEventListener('pointerup', end);
  t.addEventListener('pointercancel', end);
  t.addEventListener('lostpointercapture', end);
}
function mountBaker(win: HTMLElement, body: HTMLElement) {
  const find = (globalThis as { bakery?: { find?(id: string): Promise<void> } }).bakery?.find;
  pane = find ? livePane(body, bakerApi, find) : createPane(body, bakerApi);
  if (find) { const menu = pane.head.lastElementChild!.previousElementSibling!; if (!menu.childElementCount) menu.append(livesMenu()); }   // until its chat is there and brings its own
  const grab = h('div', { class: 'bkp-resize', 'aria-hidden': 'true' });
  win.append(grab);
  grab.addEventListener('pointerdown', dockDrag);
  pane.head.addEventListener('pointerdown', (e) => { if (prefs.place === 'float' && !(e.target as Element).closest('button')) startDrag(e, 'baker', 'move'); });
  pane.head.addEventListener('dblclick', (e) => { if (!phone && prefs.place === 'float' && !(e.target as Element).closest('button')) toggleFillOf('baker'); });
  markBaker();
}
bakerBridge()?.on((t, v) => {
  if (t === 'popped') {
    popped = v === true;
    // The place stays, so the chip opens it there again. A window the app closed on its way out says nothing: it is up again at the next launch.
    if (prefs.place === 'pop' && prefs.up !== popped) { prefs = { ...prefs, up: popped }; savePrefs(); }
    renderShelf();
  } else if (t === 'place' && (v === 'dock' || v === 'float')) setPlace(v);
  else if (t === 'go' && Array.isArray(v)) go(v[0], v[1]);
  else if (t === 'ask' && typeof v === 'string') askBaker(v);
});

// ---- the space panel: out of the task bar, and slurped back into it

// The space in front when the desk was last left comes back at the start, with its tab and pane. Gone, or its machine away, the desk starts with
// nothing in front, never another space. A space that shows up in the first seconds (a worktree read from git, a machine that answers) still comes,
// unless the person did something first.
const lastSpace = (): string => { const f = read(FRONT_KEY); return isObj(f) && typeof f.space === 'string' ? f.space : ''; };
const ready = (id: string): boolean => { const s = getState(), sp = s.spaces.find((x) => x.id === id); return !!sp && (sp.machine === HOME || s.machines.find((m) => m.id === sp.machine)?.online !== false); };
let waiting = '';
// The space a panel opened with no other word shows: the one in scope, else the current agent's.
const defaultSpace = (): string => { const s = getState(); return s.scope.space || s.threads.find((t) => t.id === s.current)?.space || s.spaces[0]?.id || ''; };
// The space the panel shows now; null when it is put away (also while it flies there), or closed.
const out = (): string | null => (panel && isOpen('space') && !keep.has('space') ? panel.space() : null);
// Where a space flies to and from: the Spaces chip when the sidebar is folded into the bar, else the home button.
const dockBox = (): DOMRect => (spacesChip.hidden ? launch : spacesChip).getBoundingClientRect();
let flight: Animation | undefined;

// The panel's frame the first time it opens: to the right of the sidebar, about 64% of the free width (900 px at most), 76% of the height.
function firstFrame() {
  if (phone) return;   // CSS fills the desk on a phone; the frame is set on the first wide open
  const f = layout.wins.space!, r = byId('space')!;
  if (f.x !== r.x || f.y !== r.y || f.w !== r.w || f.h !== r.h) return;
  const a = area(), l = left(), w = Math.round(Math.min(900, (a.w - l) * 0.64)), hh = Math.round(a.h * 0.76);
  Object.assign(f, { x: l, y: Math.max(8, Math.round((a.h - hh) / 2)), w, h: hh });
}

function openSpace(space: string, agent?: string) {
  waiting = '';   // the person (or the desk) chose: the space of the last start no longer comes
  if (!getState().spaces.some((x) => x.id === space)) return;
  if (drawer) setDrawer(false);
  reveal(space, agent);   // out already: the same frame swaps what it holds, no flight
}

function reveal(space: string, agent?: string) {
  if (!els.has('space')) mount('space');
  const rec = els.get('space')!, f = layout.wins.space!;
  const was = f.state === 'open' && !keep.has('space');
  if (!was) { const fl = flight; flight = undefined; fl?.cancel(); }   // a bring-out still running finishes on its own
  keep.delete('space');
  firstFrame();
  panel!.show(space, agent);
  write(FRONT_KEY, { space });
  f.state = 'open';
  toFront('space');
  place('space');
  commit();
  frontChat();
  side.state(getState());
  if (!was) flight = animate('space', rec.win, slurp(rec.win, dockBox(), true), 'normal', () => { flight = undefined; }, BACK);
  panel!.focus();
}

// The slurp back. focusChip: the keyboard goes to the Spaces chip.
function putAway(focusChip = false) {
  if (keep.has('space')) return;   // already on its way
  const rec = els.get('space'), f = layout.wins.space;
  if (!rec || !panel || !f || !isOpen('space')) return;
  f.state = 'min';
  if (!panel.space()) write(FRONT_KEY, { space: '' });   // it holds none now: none comes back at the next start
  keep.add('space');
  commit();
  side.state(getState());
  flight = animate('space', rec.win, slurp(rec.win, dockBox(), false), 'normal', () => {
    // reopened or closed while it flew (the cancel event lands later): reveal or close took over, so nothing here may run
    if (f.state !== 'min') return;
    flight = undefined;
    keep.delete('space');
    rec.win.hidden = true;
    if (focusChip) spacesChip.focus({ preventScroll: true });
  }, AWAY);
}

const panelApi: PanelApi = {
  state: getState, settings: () => settings, nav: go, run,
  away: (focusChip) => putAway(!!focusChip),
  guardChanged: reguard,
  docs: (id, kind) => go(kind, id),
};

// ---- the sidebar: folded to the rail, into the task bar, or a drawer on a phone

let unfold: 'open' | 'rail' = 'open';   // what the Spaces chip brings back
function fold(to: Side['fold']) {
  const was = folded();   // before railStart is spent: a narrow screen's rail is still the rail here
  railStart = false;
  if (phone) { if (to === 'bar') setDrawer(false); return; }
  if (was === to) return;
  const chip = spacesChip.getBoundingClientRect();
  const apply = () => set({ side: { ...settings.side, fold: to } });
  if (to === 'bar') {
    unfold = was === 'rail' ? 'rail' : 'open';
    spacesChip.hidden = false;   // so the sidebar has somewhere to fly
    animate('', sideEl, flyTo(sideEl, spacesChip.getBoundingClientRect()), 'normal', apply, { duration: 220, fill: 'forwards' });
  } else {
    apply();
    if (was === 'bar') animate('', sideEl, flyTo(sideEl, chip), 'reverse', undefined, { duration: 220 });
  }
}

function setDrawer(on: boolean) {
  drawer = on && phone;
  side.layout();
  renderChip();
}

// The Spaces chip stands for the sidebar while it is folded into the bar: the worst state of all agents, and how many need you.
const chipMark = markEl('idle', 'Spaces'), chipN = h('span');
spacesChip.append(chipMark, 'Spaces', chipN);
function renderChip(s = getState()) {
  spacesChip.hidden = folded() !== 'bar';
  const st = (['needs', 'working', 'idle', 'done'] as const).find((k) => s.threads.some((t) => t.status === k)) ?? 'idle';
  setMark(chipMark, st, 'Spaces');
  const n = s.threads.filter((t) => t.status === 'needs').length;
  chipN.textContent = n ? String(n) : '';
  spacesChip.setAttribute('aria-expanded', String(phone && drawer));
}
spacesChip.addEventListener('click', () => (phone ? setDrawer(!drawer) : fold(unfold)));
sideEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawer) { setDrawer(false); spacesChip.focus({ preventScroll: true }); } });

// ---- widget windows

// Puts the mod's widget frame into its window, if the window has none yet.
function fillWidget(modId: string) {
  const rec = els.get(`w:${modId}`);
  if (!rec || rec.body.firstChild) return;
  const f = host.widgetFrame(modId);
  if (f) rec.body.append(f);
}

// A mod that is on and has a widget has a window, unless it was closed. A mod that is off or gone has none.
function syncWidgets(mods: readonly ModInfo[]) {
  const live = mods.filter((m) => m.hasWidget);
  widgetDefs = live.filter((m) => m.on).map((m) => widgetWin(m, live.indexOf(m)));
  let changed = false;
  const remove = (id: string) => {
    els.get(id)?.win.remove();
    els.delete(id);
    changed = true;
  };
  for (const m of live) {
    const id = `w:${m.id}`;
    if (!layout.wins[id]) {
      addWin(layout, { ...widgetWin(m, live.indexOf(m)), start: 'open' });
      changed = true;
    }
    const want = m.on && layout.wins[id]!.state !== 'closed';
    if (want && !els.has(id)) { mount(id); changed = true; }
    else if (!want && els.has(id)) remove(id);
  }
  for (const id of Object.keys(layout.wins)) {
    if (!id.startsWith('w:') || owned.some((w) => winId(w) === id) || live.some((m) => `w:${m.id}` === id)) continue;
    remove(id);
    dropWin(layout, id);
  }
  if (changed) commit();
}

// ---- apps: a window for each page of one that is on. Its body is a sealed frame (app-frame.ts), filled when the desk gave the page.
const winOf = (frame: Element) => [...els].find(([, r]) => r.body.contains(frame));
const callApp = (app: string, name: string, body: unknown) => post(`app/${app}/${encodeURIComponent(name)}`, body as Record<string, unknown>);
const apps = createApps({
  call: callApp, nav: go, open: (url) => { if (url.startsWith('https://')) window.open(url, '_blank', 'noopener,noreferrer'); },
  touched: (f) => { const w = winOf(f); if (!w || !w[1].win.matches(':hover')) return; closeMenu(); closeCtx(); center.close(); wake(); raise(w[0]); view.poke(w[0]); },   // a page says so itself: only under the pointer is it believed
  bar: () => cmdBar.open(), wrong: (app, d) => { if (appRows.some((r) => r.id === app && r.made)) void post('apps', { op: 'error', app, ...d }); },   // back to the chat that makes it
  gone: (f) => { const w = winOf(f), r = w && byId(w[0]); if (r) noApp(w[1], r, 'stopped'); },
});
function noApp(rec: Running, r: WinDef, why: string) {
  const again = h('button', { class: 'btn', type: 'button' }, 'Start'); again.addEventListener('click', () => { rec.body.replaceChildren(); void fillApp(r); });
  rec.body.replaceChildren(h('div', { class: 'app-off' }, h('p', {}, why), again));
}
const shutOut = async (app: string) => { const row = appRows.find((x) => x.id === app); return !row || (tells(row) && !(await walled())); };
async function fillApp(r: WinDef) {
  const rec = els.get(r.id)!; if (await shutOut(r.app!)) { if (els.get(r.id) === rec && !rec.body.firstChild) noApp(rec, r, NO_WALL); return; }
  const p = await callApp(r.app!, 'bakery.page', { window: r.page });
  if (els.get(r.id) !== rec || rec.body.firstChild) return;
  if (p.ok) rec.body.append(apps.frame(r.app!, r.page!, r.title, String(p.data))); else noApp(rec, r, p.error ?? 'It did not load');
}
// Where its window was.
const placeOf = (id: string) => (isObj(savedLayout) && isObj(savedLayout.wins) ? savedLayout.wins[id] : undefined);
async function syncApps() {
  const d = await fetch('/live/apps').then((x) => (x.ok ? x.json() : null)).catch(() => null); if (!Array.isArray(d?.apps)) return;   // no answer: what it had stays
  const was = new Map(appWins(appRows).map((w) => [w.id, w])), asOf = (r: { version: string; rev?: number }) => `${r.version} ${r.rev ?? 0}`, about = new Map(appRows.map((r) => [r.id, asOf(r)])); appRows = readRows(d.apps); write(APPS_KEY, appRows);
  const now = appWins(appRows), here = new Set(now.map((w) => w.id));
  for (const [id, w] of was) if (!here.has(id) || about.get(w.app!) !== asOf(appRows.find((r) => r.id === w.app)!)) { const rec = els.get(id); apps.drop(rec?.body.querySelector('iframe') ?? null); rec?.win.remove(); els.delete(id); }
  for (const id of was.keys()) if (!here.has(id) && !appRows.some((r) => id.startsWith(`a:${r.id}:`))) dropWin(layout, id);   // one that is off keeps its place
  for (const w of now) { layout.wins[w.id] ??= mergeLayout([w], { wins: { [w.id]: placeOf(w.id) } }).wins[w.id]!; addWin(layout, w); if (layout.wins[w.id]!.state !== 'closed' && !els.has(w.id)) mount(w.id); }
  for (const w of now) void shutOut(w.app!).then((no) => { const rec = els.get(w.id), f = rec?.body.querySelector('iframe'); if (no && rec && f) { apps.drop(f); noApp(rec, w, NO_WALL); } });   // a right that came while it was open
  for (const r of appRows) add(...appActions(r, () => appRows.find((x) => x.id === r.id), (name, body) => callApp(r.id, name, body), (key, value) => apps.changed(r.id, key, value)));
  commit();
  for (const w of now) if (!was.has(w.id)) preset.arrived(w);   // the preset in use has a place for it
  for (const r of appRows) if (r.made && r.on) news(r, now.filter((w) => w.app === r.id), !about.has(r.id));
}
// One that a chat makes here: it opens as soon as it is whole, beside its chat, and what it asks for comes as the card.
const asked = new Set<string>();
function news(r: (typeof appRows)[number], wins: WinDef[], first: boolean) {
  const w = wins.find((x) => x.kind !== 'tile'), chat = layout.wins.space, a = area(), x = chat && isOpen('space') ? shown('space').x + shown('space').w + 8 : 0;
  if (first && w) { if (x && a.w - x >= 240) Object.assign(layout.wins[w.id]!, { x, y: shown('space').y, w: Math.min(w.w, a.w - x - 8), h: Math.min(w.h, a.h - shown('space').y - 8) }); show(w.id, false); }
  const fresh = r.rights.filter((y) => y.fresh).map((y) => y.words), key = `${r.id} ${fresh.join('|')}`; if (!fresh.length || asked.has(key)) return; asked.add(key);
  roomy(); toPage('mods', { t: 'apps.card', id: r.id });
}
document.addEventListener('desk-apps', () => void syncApps());
// The Mods window, with room for a card.
function roomy() { const f = layout.wins.mods!, a = area(), l = left(), h = Math.min(620, a.h - 40), w = Math.max(f.w, 420); f.w = w; f.h = Math.max(f.h, h); f.x = Math.max(l + 8, Math.min(f.x, a.w - w - 16)); f.y = Math.max(8, Math.min(f.y, a.h - f.h - 16)); show('mods'); fit(); }
// The chat that makes an app comes up. Of a new one it takes the left part of the desk, so the app has room beside it.
async function openMaker(chat: string, fresh: boolean) {
  for (let i = 0; i < 40; i++) {
    await loadSpaces(); await loadAgents(); const t = getState().threads.find((x) => x.id === chat);
    if (t && getState().spaces.some((x) => x.id === t.space)) {
      openSpace(t.space, t.id); const a = area(), l = left(), w = Math.round((a.w - l) * 0.56);
      if (fresh && !phone && w >= 420) { Object.assign(layout.wins.space!, { x: l, y: 8, w, h: a.h - 16 }); fit(); commit(); } return;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
}
const preset = createPreset({
  area: () => ({ ...area(), left: left() }), defs, wins: () => layout.wins, order: () => layout.order, shown, settings: () => settings, set,
  put: (id, { x, y, w, h }) => { if (id === 'space') { Object.assign(layout.wins.space!, { x, y, w, h }); show('space'); fit(); return; } Object.assign(layout.wins[id]!, { x, y, w, h }); show(id, false); fit(); },
  shut: (id) => { if (id === 'space') putAway(); else if (els.has(id)) close(id); }, low: (id) => { if (!els.has(id)) mount(id); minimize(id); },
  baker: () => ({ place: prefs.place, open: isOpen('baker') }), setBaker: ({ place: p, open }) => { if (p !== prefs.place && p !== 'pop') setPlace(p as Place); if (open && !isOpen('baker')) show('baker'); else if (!open && isOpen('baker')) minimize('baker'); },
}, localStorage);

// ---- the owner's widgets
const leaving = new Set<string>();   // removed in its own window: no longer kept, and gone when that closes; until then the window holds Undo
function keepOwned(next: Widget[]) { owned = next; writeWidgets(owned.filter((w) => !leaving.has(winId(w)))); }
function addOwned(w: Widget, setup: boolean, frame?: Layout['wins'][string]) {
  keepOwned([...owned, w]);
  addWin(layout, ownWin(w, getState().projects));
  if (frame) Object.assign(layout.wins[winId(w)]!, frame, { state: 'closed' });
  show(winId(w));
  if (setup) els.get(winId(w))?.frame?.addEventListener('load', () => els.get(winId(w))?.frame?.contentWindow?.postMessage({ t: 'widget.setup' }, location.origin));
}
function setOwned(id: string, v: unknown) {
  const w = owned.find((x) => winId(x) === id), next = w && clean({ ...(v as object), id: w.id }); if (!next) return;
  keepOwned(owned.map((x) => (x === w ? next : x)));
  const t = titleOf(next, getState().projects), win = els.get(id)?.win; if (!win) return;
  win.setAttribute('aria-label', t); win.querySelector('.bar .title')!.textContent = t; commit();
}
function dropOwned(id: string): Layout['wins'][string] {
  const frame = { ...layout.wins[id]! };
  leaving.delete(id); if (els.has(id)) close(id);
  keepOwned(owned.filter((w) => winId(w) !== id)); dropWin(layout, id); prior.delete(id); commit();
  return frame;
}

// ---- notes on the desk
function stick(v: unknown) {
  const s = cleanSticky(v); if (!s) return; const id = stickyId(s); if (phone) { go('note', s.id); return; }
  if (!stickies.some((x) => x.id === s.id)) { stickies = [...stickies, s]; writeStickies(stickies); const def = stickyWin(s); addWin(layout, { ...def, ...freeSpot(area(), left(), stickies.flatMap((x) => (x.id === s.id || !layout.wins[stickyId(x)] ? [] : [layout.wins[stickyId(x)]!]))) }); }
  show(id);
}
function setSticky(id: string, v: Record<string, unknown>) {   // its page says what is written on it now
  const was = stickies.find((x) => stickyId(x) === id), next = was && cleanSticky({ id: was.id, title: v.title, color: v.color, fresh: was.fresh && v.there !== true }), win = els.get(id)?.win; if (!next || !win) return;
  stickies = stickies.map((x) => (x === was ? next : x)); writeStickies(stickies);
  win.style.setProperty('--tint', TINTS[next.color]); win.setAttribute('aria-label', next.title); win.querySelector('.bar .title')!.textContent = next.title; win.querySelector('.bar .link')!.setAttribute('aria-label', `Close ${next.title}`);
}

// ---- launcher

function closeMenu() {
  menu.hidden = true;
  launch.setAttribute('aria-expanded', 'false');
}

// Windows, Tiles, Creatures, and the Sky choices (glass, 30 fps, sound and calm live in the control center). `focus` is the data-key of the item that keeps keyboard focus.
let addNote = '';   // why the last ＋ New project did not add one
function openMenu(focus = '') {
  closeCtx();
  const head = (name: string) => h('div', { class: 'menu-head', role: 'presentation' }, name);
  const entry = (r: WinDef) => {
    const state = layout.wins[r.id]!.state;
    const item = h('button', { class: 'menu-item', role: 'menuitem', 'data-key': r.id },
      pixelIcon(r.icon, 2), h('span', { class: 'grow' }, r.title), h('span', { class: 'dim' }, state === 'closed' ? '' : state));
    item.addEventListener('click', () => { closeMenu(); show(r.id); });
    return item;
  };
  const toggle = (key: string, label: string, on: boolean, patch: Partial<Settings>) => {
    const item = h('button', { class: 'menu-item', role: 'menuitemradio', 'aria-checked': String(on), 'data-key': key },
      h('span', { class: 'grow' }, label), h('span', { class: 'dim' }, on ? 'on' : ''));
    item.addEventListener('click', () => { set(patch); openMenu(key); });
    return item;
  };
  // One row for each kind of creature: how many live now, one fewer, one more. What is set here is kept in this world: no more, no fewer, after a reload too.
  const numbers = settings.stock[view.home()], many = (sp: string) => view.creatures().filter((c) => c.sp === sp).length;
  const keep = (sp: string) => { if (view.counts(sp)) set({ stock: { ...settings.stock, [view.home()]: { ...settings.stock[view.home()], [sp]: many(sp) } } }); };
  const kind = ({ sp, name }: { sp: string; name: string }) => {
    const btn = (key: string, label: string, text: string, act: () => void) => {
      const b = h('button', { class: 'menu-item sm', role: 'menuitem', 'data-key': key, 'aria-label': label }, text);
      b.addEventListener('click', () => { act(); openMenu(key); });
      return b;
    };
    return h('div', { class: 'menu-row' },
      h('span', { class: 'grow' }, name), h('span', { class: 'dim' }, String(many(sp))),
      btn(`del-${sp}`, `Remove one ${name}`, '-', () => { const c = view.creatures().findLast((x) => x.sp === sp); if (c) { view.remove(c); keep(sp); } }),
      btn(`add-${sp}`, `Add one ${name}`, '+', () => { const c = view.add(sp)[0]; if (c) { c.until = undefined; keep(sp); } }));
  };
  const usual = h('button', { class: 'menu-item', role: 'menuitem', 'data-key': 'stock-usual' }, h('span', { class: 'grow' }, 'Usual numbers'));
  usual.addEventListener('click', () => { const { [view.home()]: _, ...rest } = settings.stock; view.usual(); set({ stock: rest }); openMenu('add-' + view.kinds()[0]?.sp); });
  // the sky follows the clock, or stays at one time of day
  const sky = (['now', 'day', 'dusk', 'night'] as const).map((t) => toggle(`sky-${t}`, `sky ${t === 'now' ? 'clock' : t}`, settings.time === t, { time: t }));
  const defsNow = defs().filter(listed), apps = defsNow.filter((r) => r.kind !== 'tile' && r.id.startsWith('a:')).sort((a, b) => a.title.localeCompare(b.title));
  const repos = reposApi();
  const newProject = repos?.add ? [h('button', { class: 'menu-item', role: 'menuitem', 'data-key': 'new-project' }, h('span', { class: 'grow' }, '＋ New project'))] : [];
  if (repos?.add) {
    newProject[0]!.addEventListener('click', () => {
      closeMenu();
      void act('project.add').then((r) => {
        addNote = r.ok ? '' : r.text;   // a cancelled picker is not an error
        if (addNote) openMenu('new-project');
      });
    });
  }
  const newWidget = h('button', { class: 'menu-item', role: 'menuitem', 'data-key': 'new-widget' }, h('span', { class: 'grow' }, '＋ New widget'));
  newWidget.addEventListener('click', () => { closeMenu(); void act('widget.add'); });
  menu.replaceChildren(
    ...newProject, ...(newProject.length && addNote ? [h('div', { class: 'menu-note', role: 'presentation', style: 'color:var(--warn);padding:0 8px' }, addNote)] : []),
    head('Windows'), ...defsNow.filter((r) => r.kind !== 'tile' && !r.id.startsWith('a:')).map(entry),
    ...(getState().demo ? [] : [newWidget]),
    ...(apps.length ? [head('Apps'), ...apps.map(entry)] : []), head('Tiles'), ...defsNow.filter((r) => r.kind === 'tile').map(entry),
    head('Creatures'), ...(numbers ? [usual] : []), ...view.kinds().map(kind),
    head('Sky'),
    ...sky,
  );
  addNote = '';
  menu.hidden = false;
  launch.setAttribute('aria-expanded', 'true');
  const items = menuItems();
  (items.find((i) => i.dataset.key === focus) ?? items[0]!).focus({ preventScroll: false });   // a long menu scrolls to the item; it sits in the bar, off the desk
}
const menuItems = () => [...menu.querySelectorAll('[role^="menuitem"]')] as HTMLElement[];

launch.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));
needsBtn.addEventListener('click', () => show('needs'));
document.addEventListener('pointerdown', (e) => {
  wake();
  if (!menu.hidden && !menu.contains(e.target as Node) && !launch.contains(e.target as Node)) closeMenu();
  if (!ctx.hidden && !ctx.contains(e.target as Node)) closeCtx();
}, true);
document.addEventListener('keydown', wake, true);   // a keyboard-only user gets sound too
// A click or key anywhere but the bare sea or a mod is work: the creatures keep off the window it was in.
const worked = (e: Event) => { const t = e.target as Element; if (t !== desk && t.id !== 'sea0' && !t.closest?.('#mods')) view.poke((t.closest?.('.win') as HTMLElement | null)?.dataset.id); };
document.addEventListener('pointerdown', worked, true);
document.addEventListener('keydown', worked, true);
$('bar').addEventListener('keydown', (e) => {
  if (menu.hidden) return;
  if (e.key === 'Escape') {
    closeMenu();
    launch.focus({ preventScroll: true });
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const items = menuItems();
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]!.focus({ preventScroll: false });
  }
});
// relatedTarget is null when Safari does not focus a clicked button, so only a real Tab away closes it.
menu.addEventListener('focusout', (e) => {
  const to = e.relatedTarget as Node | null;
  if (to && !menu.contains(to) && to !== launch) closeMenu();
});

// ---- terminal commands

function run(line: string): string[] {
  const { cmd, arg } = parseCommand(line);
  switch (cmd) {
    case '': return [];
    case 'help': return ['help', 'apps', 'run <id>', 'ps', 'close <id>'];
    case 'apps': return [defs().map((r) => r.id).join(' ')];
    case 'run':
      if (!byId(arg)) return [`unknown app: ${arg}`];
      show(arg);
      return [`started ${arg}`];
    case 'ps':
      return defs().filter((r) => els.has(r.id)).map((r) => {
        const { x, y, w, h, state } = layout.wins[r.id]!;
        return `${r.id} ${state} ${w}x${h}+${x}+${y}`;
      });
    case 'close':
      if (!els.has(arg)) return [`not running: ${arg}`];
      close(arg);
      return [`closed ${arg}`];
    default: return [`unknown command: ${cmd}. try help`];
  }
}

// ---- documents and sheets between the chats, their windows and the space (doc-pane.ts): beside its chat when that stands on the screen, else in the window
docsFromChats(getState, (chat, id, kind) => { if (!out() || !panel!.doc(chat, id, kind)) go(kind, id); });
looksFromChats((chat, id, kind, at) => { if (!out() || !panel!.doc(chat, id, kind, at)) go(kind, id, at); });

// ---- links: the store part, then the window or the space panel, then the sea

let jobAt = '';   // the job the Jobs window opens on, when its page is still on the way
const docAt: Record<ReturnType<typeof windowOf>, { id: string; at?: PaperPlace } | null> = { docs: null, sheets: null, data: null, boards: null, slides: null, solids: null, designs: null };   // and the document of the Docs window, the sheet of the Sheets window, the look of the Data window, the board of the Whiteboard, the deck of Slides, the model of 3D, the design of Design
function go(kind: unknown, id: unknown, at?: PaperPlace) {
  if (kind === 'look') {   // from Needs You: the chat comes up, and the paper beside it
    const a = getState().approvals.find((x) => x.id === id), p = a?.paper; if (!a || !p) return; if (getState().threads.some((t) => t.id === a.thread)) go('thread', a.thread); setTimeout(() => { lookPaper(a.thread, p.ask, p); }, 300); return;   // the panel draws the chat first
  }
  if (isPaper(kind)) { if (typeof id !== 'string') return; const w = windowOf(kind); show(w); const r = els.get(w); if (r?.loaded) r.frame?.contentWindow?.postMessage({ t: 'open', id, ...(at ? { at } : {}) }, location.origin); else docAt[w] = { id, ...(at ? { at } : {}) }; return; }
  if (kind === 'note') { if (typeof id !== 'string') return; show('notepad'); toPage('notepad', { t: 'open', id }); return; }
  if (kind === 'job') { if (typeof id !== 'string') return; show('jobs'); const r = els.get('jobs'); if (r?.loaded) r.frame?.contentWindow?.postMessage({ t: 'open', id }, location.origin); else jobAt = id; return; }
  if (kind === 'run') { const r = getState().flows?.runs.find((x) => x.id === id); if (r && getState().spaces.some((x) => x.id === r.space)) { openSpace(r.space); panel!.run(r.id); } return; }
  const found = navigate(kind, id);
  if (found === null) return;
  if (kind === 'project' && !getState().demo && getState().spaces.some((x) => x.id === `${id}-main`)) openSpace(`${id}-main`);   // the one list has no rows for spaces, so the project's row brings its own out
  const win = kind === 'machine' && id ? (getState().demo || id !== HOME ? 'map' : 'machines') : found;   // a machine opens Estate, which flies to state.machine; this Mac has a window of its own
  if (kind === 'thread' && id && id === bakerId()) { show('baker'); return; }   // it has a window of its own
  if (win === 'space') {
    const t = kind === 'thread' ? getState().threads.find((x) => x.id === id) : undefined;
    openSpace(t ? t.space : String(id), t?.id);
  } else if (win && byId(win)) show(win);
  if (kind === 'project' && drawer) setDrawer(false);   // choosing a row closes the drawer
  if ((kind === 'project' || kind === 'machine') && typeof id === 'string') view.goto(kind, id);
}

// ---- settings: saved, then applied to the desk, the pages, the sidebar, the tray and the sea

// A page in a window takes the look from its own <html>; a widget frame is sandboxed and has none.
function paintPage(frame: HTMLIFrameElement | null) {
  const root = frame?.contentDocument?.documentElement;   // none for a moment while a page starts to load; it is painted again when it has loaded
  if (root) { root.dataset.win = settings.win; root.dataset.marks = settings.marks; root.dataset.text = settings.text; root.dataset.ground = settings.ground; root.classList.toggle('still', still()); root.classList.toggle('low-power', lowPower()); }
}

function look() {
  setPowerMode(settings.power);   // still.ts: the still state, and html.low-power
  const root = document.documentElement;
  root.dataset.win = settings.win; root.dataset.ground = settings.ground; root.dataset.text = settings.text;
  root.classList.toggle('calm', settings.calm);
  root.dataset.marks = settings.marks;
  for (const rec of els.values()) paintPage(rec.frame);
  redrawMarks();
  side.layout();
  center.look();
  renderChip();
}

function set(patch: Partial<Settings>) {
  if (patch.side) railStart = false;   // a sidebar the person changed is no longer the rail of a narrow start
  const was = settings.sound;
  settings = mergeSettings({ ...settings, ...patch });
  write(SETTINGS_KEY, settings);
  look();
  view.apply();
  fit();    // the sidebar may be wider or gone: windows move clear of it, or back
  sync();   // the pins of the task bar
  if (patch.text) { apps.look(); host.sync(getState().mods); syncWidgets(getState().mods); }   // a widget of a mod learns its letters when its frame is made
  if (was !== settings.sound) globalThis.dispatchEvent?.(new Event('bakery-sound'));   // a player that plays (media.ts)
  if (!was && settings.sound) { wake(); cue('done'); }   // switching on: hear that it works. Off is silent.
}

const tileApi = (id: string): TileApi => ({
  id, view, state: getState, nav: go, open: (w) => { if (byId(w)) show(w); },
  settings: () => settings, set, rect: () => frameOf(id),
});

const bakerHost = {
  get view() { return view; },
  settings: () => settings, set,
  open(title: string) {
    const r = registry.find((q) => q.title.toLowerCase() === title);
    if (!r) return null;
    show(r.id);
    return r.title;
  },
};

// A bomb landed at b (desk px): any window over that spot steps aside, to the nearest free side. A window with a decision button jumps with no slide.
function shove(b: { x: number; y: number }) {
  if (phone) return;
  const m = 26, a = area(), g = guarding(), l = left();
  let moved = false;
  for (const id of layout.order) {
    if (!isOpen(id) || keep.has(id)) continue;
    const r = shown(id);
    if (b.x < r.x - m || b.x > r.x + r.w + m || b.y < r.y - m || b.y > r.y + r.h + m) continue;
    const to = [[b.x - m - r.w - r.x, 0], [b.x + m - r.x, 0], [0, b.y - m - r.h - r.y], [0, b.y + m - r.y]]   // the same bounds `clamp` keeps
      .filter(([dx, dy]) => r.x + dx >= (l || 80 - r.w) && r.x + dx <= a.w - 80 && r.y + dy >= 0 && r.y + dy <= a.h - 26)
      .sort((p, q) => Math.abs(p[0]!) + Math.abs(p[1]!) - Math.abs(q[0]!) - Math.abs(q[1]!))[0];
    if (!to) continue;
    const win = els.get(id)!.win;
    if (!reduced() && !g.includes(id)) { win.classList.add('shove'); setTimeout(() => win.classList.remove('shove'), 320); }
    Object.assign(layout.wins[id]!, { x: r.x + to[0]!, y: r.y + to[1]! });
    place(id);
    moved = true;
  }
  if (moved) { clip(); save(); }
}

function jolt(id: string) {
  const win = els.get(id)?.win;
  if (!win || reduced()) return;
  win.classList.add('jolt');
  setTimeout(() => win.classList.remove('jolt'), 320);
}

// The demo feed can be paused from the control center.
let demoOn = true;
function demo(on?: boolean): boolean {
  if (typeof on === 'boolean' && on !== demoOn) {
    demoOn = on;
    if (on) startSim(); else stopSim();
  }
  return demoOn;
}

// ---- messages from window pages

// The app answers with a desk-keys event: slot, state, kept and works. Never a key.
const KEY_GO: Record<string, string> = { key: 'bakery-app://key/<slot>', remove: 'bakery-app://key-remove/<slot>', keys: 'bakery-app://keys', signins: 'bakery-app://sign-ins' };
document.addEventListener('desk-keys', (e) => { const k = (e as CustomEvent).detail; if (String(k?.slot).startsWith('app-')) { els.get('mods')?.frame?.contentWindow?.postMessage({ t: 'signin' }, location.origin); return; } els.get('keys')?.frame?.contentWindow?.postMessage({ t: 'keys', k }, location.origin); });

window.addEventListener('message', (e) => {
  const d = e.data as Record<string, unknown> | null;
  if (e.origin !== location.origin || !e.source || !d || typeof d !== 'object' || typeof d.t !== 'string') return;
  const t = d.t;
  const entry = defs().find((r) => els.get(r.id)?.frame?.contentWindow === e.source);
  if (!entry || (t !== 'hello' && !entry.can.includes(t))) return;
  const reply = (msg: unknown) => (e.source as Window).postMessage(msg, location.origin);
  switch (t) {
    case 'hello':
      reply({ t: 'state', state: getState() });
      break;
    case 'nav':
      go(d.kind, d.id);
      break;
    case 'doc.give': case 'sheet.give': case 'data.give': case 'board.give': case 'slide.give': case 'model.give': case 'design.give': {   // a document of the Docs window, a tab of a sheet, what a look shows, a board as a picture, a deck as a PDF, a model as a picture from four sides, a frame as a picture with its list and code, becomes an attachment of a chat, not sent yet
      const kind = d.t.slice(0, -5) as Paper;
      if (typeof d.id === 'string' && getState().threads.some((x) => x.id === d.agent)) void giveDoc(d.id, String(d.agent), kind, d.tab).then((error) => { if (error) reply({ t: `${kind}.said`, error }); else go('thread', d.agent); });
      break;
    }
    case 'data.sheet': go('sheet', d.id); break;   // the answer of a look became a sheet
    case 'doc.move': case 'sheet.move': case 'data.move': case 'board.move': case 'slide.move': case 'model.move': case 'design.move': {   // from the window into the space, beside its pane in front; the window goes
      if (typeof d.id !== 'string') break; const kind = d.t.slice(0, -5) as Paper;
      show('space'); if (out() && panel!.doc('', d.id, kind)) close(windowOf(kind)); else reply({ t: `${kind}.said`, error: 'No space' });
      break;
    }
    case 'note.out': stick(d); break;
    case 'note.is': setSticky(entry.id, d); break;
    case 'note.show': go('note', d.id); break;
    case 'note.gone': close(entry.id); break;
    case 'ticket.start':
      if (typeof d.key === 'string') void act('ticket.start', { ticket: d.key, ...(typeof d.project === 'string' ? { project: d.project } : {}) }).then((r) => { reply({ t: 'ticket.started', key: d.key, ...(r.ok ? {} : { error: r.text }) }); if (r.go) go(...r.go); });
      break;
    case 'run':   // an answer to a workflow that waits, from Needs You
      if (typeof d.id === 'string') void (globalThis as any).window.bakery?.flow?.('answer', { id: d.id, need: d.need, do: d.do, sign: d.sign }).then((r: { ok: boolean; error?: string }) => { if (!r.ok) reply({ t: 'run.said', id: d.id, error: r.error ?? 'It did not work' }); });
      break;
    case 'approve':
      // The store tells every subscriber, the feed to mods included.
      if (typeof d.id === 'string') resolveApproval(d.id, d.decision, (error) => reply({ t: 'approval.said', id: d.id, error }));
      break;
    case 'agent.tell': case 'agent.stop': {   // the Agents window: the same calls as a chat's own field and Stop
      const ids = (Array.isArray(d.ids) ? d.ids : [d.id]).filter((id): id is string => getState().threads.some((x) => x.id === id)), text = typeof d.text === 'string' ? d.text.trim() : '', api = (globalThis as any).window.bakery?.agents;
      if (!ids.length || (t === 'agent.tell' && (!text || text.length > 100000))) break;
      for (const id of t === 'agent.tell' ? ids.slice(0, 1) : ids) {
        const real = getState().threads.find((x) => x.id === id)?.real, done = real && api ? (t === 'agent.tell' ? api.send(id, text) : api.stop(id)) : Promise.resolve({ ok: t === 'agent.tell' ? sendLine(id, text) : stopAgent(id) });
        void (done as Promise<{ ok: boolean; error?: string }>).then((r) => reply({ t: 'agent.said', id, what: t.slice(6), error: r.ok ? '' : r.error || 'It did not work' }));
      }
      break;
    }
    case 'space.open': {   // what a chat holds, opened beside it
      const th = getState().threads.find((x) => x.id === d.id); if (!th || getState().demo) break; go('thread', th.id); if (!out()) break;
      if (d.what === 'files' || d.what === 'changes') panel!.drawer(d.what); else if (d.what === 'term') panel!.open('term'); else if (d.what === 'web' && Number.isInteger(d.port) && Number(d.port) > 0 && Number(d.port) < 65536) document.dispatchEvent(new CustomEvent('desk-web', { detail: `http://localhost:${d.port}/` }));
      break;
    }
    case 'mod.set':
      if (typeof d.id === 'string' && setMod(d.id, d.on) && d.on === true && modSource(d.id)) arm();
      break;
    case 'mod.grant':
      if (typeof d.id === 'string') setGrant(d.id, d.grant, d.on);
      break;
    case 'mod.add':
      if (addMod({ title: d.title, kind: d.kind, source: d.source })) arm();
      else reply({ t: 'mod.rejected' });
      break;
    case 'mod.remove':
      if (typeof d.id === 'string') removeMod(d.id);
      break;
    case 'keys.app':   // the Keys and Mods windows ask the app: enter a key, remove it, or say again how it is. Only the desk page itself may, so the address is opened here, never in the window's frame
      if (inApp() && typeof d.go === 'string' && Object.hasOwn(KEY_GO, d.go)) { const slot = typeof d.slot === 'string' && /^[a-z0-9-]{1,40}$/.test(d.slot) ? d.slot : 'anthropic'; location.href = KEY_GO[d.go]!.replace('<slot>', slot); }
      break;
    case 'apps':   // the Mods window changed one, or asks for the rights of one (asks)
      if (typeof d.asks === 'boolean') { asksRights = d.asks; reguard(); break; }
      void syncApps().then(() => { const w = typeof d.open === 'string' && appWins(appRows).find((x) => x.app === d.open); if (w) show(w.id); });
      break;
    case 'made':   // Make an app, Change it: its chat comes up
      if (typeof d.chat === 'string') void openMaker(d.chat, d.fresh === true);
      break;
    case 'preset':   // the Mods window has the desk's half done; here is the page's
      if (d.do === 'use' && typeof d.mark === 'string') { preset.use(d.mark, d.preset as Preset, 'mods'); void syncApps(); }
      else if (d.do === 'back' && typeof d.mark === 'string') { preset.back(d.mark, 'mods'); void syncApps(); }
      else if (d.do === 'mine') reply({ t: 'preset.mine', ...preset.mine() });
      else if (d.do === 'ask' && typeof d.text === 'string') askBaker(d.text);
      else if (d.do === 'over') { const over = () => { if (els.has('mods')) close('mods'); setTimeout(preset.over); }; void syncApps().then(over, over); }
      break;
    case 'widget.set':
      setOwned(entry.id, d.widget);
      break;
    case 'widget.remove':
      if (d.on === true) leaving.add(entry.id); else leaving.delete(entry.id);
      keepOwned(owned);
      break;
    case 'wm':
      if (typeof d.line === 'string') reply({ t: 'wm.out', lines: run(d.line.slice(0, 200)) });
      break;
  }
});

// ---- from mods

// A mod touched the desk at (x, y), in desk pixels. The text under it is nudged, never in a window with a decision button.
function onAt(_id: string, x: number, y: number, r: number) {
  const a = area();
  if (reduced() || x < 0 || y < 0 || x > a.w || y > a.h) return;
  if (guardRects().some((g) => circleHitsRect(x, y, r, g))) return;
  const open = layout.order.filter((id) => isOpen(id) && !keep.has(id)).map((id) => ({ id, ...frameOf(id) }));
  const top = topWinAt(open, x, y);
  const rec = top && els.get(top.id);
  const d = desk.getBoundingClientRect();
  if (rec?.frame && rec.loaded) {
    // A widget window has no page and is skipped; the front-most window decides, so nothing reaches one that is covered.
    const f = rec.frame.getBoundingClientRect();
    rec.frame.contentWindow?.postMessage({ t: 'ripple', x: x + d.left - f.left, y: y + d.top - f.top, r }, location.origin);
  }
  rippleAt(document, x + d.left, y + d.top, r);
}

// One context, made on the first pointerdown or key press anywhere. Without it there is no sound.
// Electron's autoplayPolicy is no-user-gesture-required, so the app starts awake.
function wake() {
  if (!audio) {
    try { audio = new AudioContext(); } catch { return; }
  }
  if (audio.state === 'suspended') void audio.resume();
}
function cue(kind: Cue) { playCue(audio, kind, settings.sound && isLead()); }
const frontChat = (): string | null => {
  const pane = document.querySelector('.win.space .apane[data-thread]') as HTMLElement | null;
  const focused = document.activeElement?.closest?.('.apane[data-thread]') as HTMLElement | null;
  const id = (focused ?? pane)?.dataset.thread ?? (isOpen('space') ? getState().current : '') ?? '';
  if (id && document.querySelector(`.apane[data-thread="${id.replace(/["\\]/g, '\\$&')}"]`)) noteFront(id);
  return litChat((x) => !!document.querySelector(`.apane[data-thread="${x.replace(/["\\]/g, '\\$&')}"]`)) || null;
};
const pulse = (ids: string[]) => pulseRows(ids, reduced());
let lookAt = 0, lookId = '';
let litWas = '';
const seen = () => {
  const id = frontChat();
  if ((id ?? '') !== litWas) { litWas = id ?? ''; side.state(getState()); }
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
if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) { wake(); setTimeout(() => rest(audio), 1000); }

function onBlip(_id: string, f: number, ms: number) {
  if (!settings.sound || !audio || audio.state !== 'running') return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.type = 'square';
  o.frequency.value = f;
  g.gain.setValueAtTime(0.04, t);
  g.gain.linearRampToValueAtTime(0, t + ms / 1000);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + ms / 1000);
}

// ---- state

const known = new Set(getState().mods.map((m) => m.id));

function postPages(msg: unknown) {
  for (const rec of els.values()) {
    if (rec.loaded) rec.frame?.contentWindow?.postMessage(msg, location.origin);
  }
}

function onState(s: State, ev?: StoreEvent) {
  const needs = waits(s);
  needsBtn.hidden = needs === 0;
  $('needs-n').textContent = String(needs);
  reguard(); // before the pages and the panel hear of it, so the hole is there before a decision button is drawn
  postPages({ t: 'state', state: s });
  if (ev?.type === 'mods') {
    write(MODS_KEY, serializeMods());
    const ids = new Set(s.mods.map((m) => m.id));
    // A removed mod's saved object goes with it, so a new mod never gets the old one's data.
    for (const id of known) if (!ids.has(id)) { try { localStorage.removeItem(MODSTORE_KEY + id); } catch { /* nothing to remove */ } }
    known.clear();
    for (const id of ids) known.add(id);
  }
  host.sync(s.mods);
  syncWidgets(s.mods);
  markGuards();
  view.sync(s, ev);
  sounds.see(s);
  for (const rec of els.values()) rec.tile?.state?.(s);
  panel?.state(s);
  pane?.state(s);
  frontChat();
  side.state(s);
  center.state(s);
  renderChip(s);
  host.feed({ type: 'snapshot', threads: s.threads.length, working: s.threads.filter((t) => t.status === 'working').length, needs });
  if (ev?.type === 'approval.resolved') host.feed({ type: 'approval.resolved', thread: ev.thread, decision: ev.decision });
}

// A delta changes one line or one bar: the pages and the panel patch themselves, and mods hear only the thread's title.
function onDelta(s: State, ev: StoreEvent & { type: 'thread.line' | 'machine.load' }) {
  postPages({ t: 'event', event: ev });
  view.sync(s, ev);
  for (const rec of els.values()) rec.tile?.state?.(s);
  panel?.delta(s, ev);
  if (ev.type === 'machine.load') center.state(s);
  if (ev.type !== 'thread.line') return;
  const thread = s.threads.find((t) => t.id === ev.thread || t.title === ev.thread);
  if (thread) host.feed({ type: 'activity', thread: thread.title });
}

// ---- the sea

// The sea is not seen at all: one window over the whole desk that nothing shows through (the paper look, or a window with a decision button),
// with the layers in front cut around it (the owner at work, or that window a guard or a rock). Then the sea draws nothing; clip() asks again.
let covered = false;
function cover(a: { w: number; h: number }, ids: string[]) {
  const g = guarding(), whole = (id: string) => { const r = frameOf(id); return r.x <= 0 && r.y <= 0 && r.x + r.w >= a.w && r.y + r.h >= a.h; };
  covered = !!a.w && ids.some((id) => whole(id) && (settings.win === 'paper' || g.includes(id)) && (working || g.includes(id) || !!byId(id)?.rock));
}
const viewRects = () => {
  const g = guarding();
  return layout.order.filter((id) => isOpen(id) && !keep.has(id)).map((id) => ({ id, ...frameOf(id), color: byId(id)?.color ?? 'blue', guard: g.includes(id) }));
};
export const view = createView(desk, {
  settings: () => settings,
  state: getState,
  rects: viewRects,
  covered: () => covered,
  phone: () => phone,
  audio: () => audio,
  nav: go,
  open: (id) => show(id),
  chose: () => show('crawler'),
  schools: createSchools({ state: getState, nav: go, left: () => (phone ? 0 : left()) }),
  working: (on) => { working = on; clip(); },
  world: (id) => postPages({ t: 'world', id }),
  knock: (on) => els.get('needs')?.win.classList.toggle('knock', on),
  shove, jolt,
  frame: (t, dt) => { for (const [id, rec] of els) if (rec.tile?.frame && isOpen(id)) rec.tile.frame(t, dt); },
  // a press on the bare sea with the drawer or the space panel out only puts it away
  bare() {
    if (drawer) { setDrawer(false); return true; }
    if (!out()) return false;
    putAway();
    return true;
  },
});

// ---- the sidebar and the tray

connectOptions({ moves: moveRows,
  nav: go, popout: popOut, act: (id, preset) => cmdBar.open(id, preset),
  beside: (id) => { const t = getState().threads.find((x) => x.id === id); if (!t) return; if (panel?.space() === t.space && isOpen('space')) { panel.add('agent', id); panel.focus(); } else go('thread', id); },
  open: (project, what) => { go('project', project); panel?.open(what); },
});
openFiles((space, file) => { openSpace(space); panel?.file(file); });
const side = createSidebar(sideEl, {
  state: getState, settings: () => settings, set, nav: go, popout: popOut, act: (id, preset) => cmdBar.open(id, preset), baker: openBaker,
  talk: () => { if (drawer) setDrawer(false); const s = getState(); openSpace(`${s.threads.find((t) => t.id === bakerId())?.project ?? [...bakerProjects(s)][0]}-main`); panel?.open('chat'); },
  fold, folded, drawer: () => drawer, phone: () => phone,
});
const center = createCenter($('tray') as HTMLButtonElement, $('center'), { state: getState, settings: () => settings, set, nav: go, demo, mac: async () => {   // what it says is kept as This Mac's last values (windows/mac.ts draws them at once)
  if (getState().demo) return false;
  const r = await fetch('/live/mac');
  if (r.ok) try { localStorage.setItem('bakery.mac.last', JSON.stringify(await r.json())); } catch { /* drawn when it answers */ }
  return r.ok;
} });

// ---- the action list: what only the desk can do (windows, links, mods, settings, the sea). The rest is registered by actions.ts.
const SETTING: Record<string, { label: string; values: [string, string][]; coerce(v: string): Partial<Settings>; read(): string }> = {
  win: { label: 'Window look', values: [['glass', 'Glass'], ['paper', 'Paper']], coerce: (v) => ({ win: v === 'paper' ? 'paper' : 'glass' }), read: () => settings.win },
  calm: { label: 'Calm', values: [['on', 'On'], ['off', 'Off']], coerce: (v) => ({ calm: v === 'on' }), read: () => (settings.calm ? 'on' : 'off') },
  fish: { label: 'Fishy chats', values: [['on', 'On'], ['off', 'Off']], coerce: (v) => ({ fish: v === 'on' }), read: () => (settings.fish ? 'on' : 'off') },
  sound: { label: 'Sound', values: [['on', 'On'], ['off', 'Off']], coerce: (v) => ({ sound: v === 'on' }), read: () => (settings.sound ? 'on' : 'off') },
  rate: { label: 'Frame rate', values: [['60', '60'], ['30', '30']], coerce: (v) => ({ rate: v === '30' ? 30 : 60 }), read: () => String(settings.rate) },
  ground: { label: 'Chat ground', values: [['solid', 'Solid'], ['glass', 'Glass']], coerce: (v) => ({ ground: v === 'glass' ? 'glass' : 'solid' }), read: () => settings.ground },
  text: { label: 'Letters', values: [['plain', 'Plain'], ['pixel', 'Pixel']], coerce: (v) => ({ text: v === 'pixel' ? 'pixel' : 'plain' }), read: () => settings.text },
  marks: { label: 'Marks', values: [['bakery', 'Bakery'], ['christmas', 'Christmas']], coerce: (v) => ({ marks: v === 'christmas' ? 'christmas' : 'bakery' }), read: () => settings.marks },
  time: { label: 'Sky', values: [['now', 'Clock'], ['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']], coerce: (v) => ({ time: (['day', 'dusk', 'night'] as const).find((t) => t === v) ?? 'now' }), read: () => settings.time },
};
const jobs = async (): Promise<Job[]> => { const r = await fetch('/live/jobs'), d = r.ok ? await r.json() : null; if (!Array.isArray(d?.jobs)) throw new Error(d?.error ?? 'the job search did not answer'); return d.jobs; };
const jobPost = async (body: object, by?: string) => { const r = await post('job', { ...body, ...(by === 'baker' ? { baker: true } : {}) }); reread('jobs'); return r; };   // the Baker is a chat to the job search: it proposes, the owner presses
const jobOpts = async (): Promise<Opt[]> => (await jobs()).filter((j) => j.state !== 'closed').map((j) => ({ value: j.id, label: [j.title, j.company].filter(Boolean).join(' · ') }));
interface Ticket { key: string; title: string; url: string; group: string; prs: { n: string; state: string; url: string }[] }
const tickets = async (): Promise<Ticket[]> => { const r = await fetch('/live/tickets'), d = r.ok ? await r.json() : null; if (!d?.list) throw new Error('Jira did not answer'); return d.list; };
const hasTickets = () => !getState().demo && !!byId('today');
const notes = async (q = ''): Promise<NoteRow[]> => { const r = await fetch(`/live/notes${q}`), d = r.ok ? await r.json() : null; if (!Array.isArray(d?.list)) throw new Error('the notepad did not answer'); return d.list; };
const newest = (l: NoteRow[]) => [...l].sort((a, b) => b.changed - a.changed)[0], noteRows = async (): Promise<Opt[]> => (await notes()).map((n) => ({ value: n.id, label: n.title }));
const rereadNotes = () => { for (const id of ['notepad', ...stickies.map(stickyId)]) reread(id); };
const noteArg = (label: string) => ({ name: 'note', label, kind: 'pick' as const, options: noteRows });
const reread = (id: string) => { els.get(id)?.frame?.contentWindow?.postMessage({ t: 'reread' }, location.origin); };   // its page reads the file again
const opts = (l: readonly (readonly [string, string])[]): Opt[] => l.map(([value, text]) => ({ value, label: text }));
const docRows = async (): Promise<Opt[]> => { const r = await fetch('/live/docs'); if (!r.ok) throw new Error('the documents did not answer'); return ((await r.json()).list as { id: string; title: string; project: string }[]).map((d) => ({ value: d.id, label: [d.title, d.project].filter(Boolean).join(' \u00b7 ') })); };
const named = (list: { id: string; title?: string }[]): Opt[] => list.map((x) => ({ value: x.id, label: x.title ?? x.id }));
// The guide of the first run wants something of the page: the space with its chat, a window, or one of the doors at its end.
document.addEventListener('first-go', (e) => {
  const d = (e as CustomEvent).detail as { go: string; id: string; chat?: string }; e.preventDefault();   // heard
  if (d.go === 'space') {   // a chat that has just begun may not be on the list yet: its space opens with it, not empty before it
    void (async () => {
      for (let i = 0; i < 40; i++) {
        await loadSpaces(); await loadAgents(); const t = getState().threads.find((x) => x.id === d.chat); if (t) { openSpace(t.space, t.id); return; }
        await new Promise((r) => setTimeout(r, 400));
      }
      if (getState().spaces.some((x) => x.id === d.id)) openSpace(d.id);
    })().catch(() => { /* the guide's button Show me asks again */ }); return;
  }
  if (d.go === 'shut') { if (els.has(d.id)) close(d.id); return; }
  if (d.go === 'window' && byId(d.id)) { show(d.id); return; }
  if (d.go === 'door') { if (d.id === 'apps') show('mods'); else if (d.id === 'presets') { roomy(); toPage('mods', { t: 'preset.look' }); } else if (d.id === 'sea') { show('scenes'); show('machines'); } else if (!center.isOpen()) $('tray').click(); }   // the phone's tile stands in the control center
});

add(
  { id: 'guide.open', title: 'First steps', risk: 'write', args: [], note: 'Opens the guide of the first run: choose an AI, a project and a first task.', when: () => !getState().demo, async run() { return (await import('./first-run.ts')).reopen(); } },
  {
    id: 'window.open', title: 'Open window', risk: 'write', args: [{ name: 'window', label: 'Window', kind: 'pick', required: true, options: () => named(defs().filter(listed)) }],
    async run(a, by) {
      const r = byId(a.window ?? '');
      if (!r || !listed(r)) return { ok: false, text: 'unknown window' };
      const was = layout.wins[r.id]!.state;
      show(r.id, by !== 'baker');
      return { ok: true, text: `${r.title} open`, ...(was === 'open' ? {} : { undo: async () => { if (!els.has(r.id)) return; if (was === 'closed') close(r.id); else minimize(r.id); } }) };
    },
  },
  {
    id: 'window.close', title: 'Close window', risk: 'write', when: () => defs().some((r) => listed(r) && isOpen(r.id)),
    args: [{ name: 'window', label: 'Window', kind: 'pick', required: true, options: () => named(defs().filter((r) => listed(r) && isOpen(r.id))) }],
    async run(a) {
      const r = byId(a.window ?? '');
      if (!r || !listed(r) || !els.has(r.id)) return { ok: false, text: 'that window is not open' };
      close(r.id);
      return { ok: true, text: `${r.title} closed`, undo: async () => { show(r.id); } };
    },
  },
  ...(['project', 'space', 'thread', 'machine'] as const).map((kind) => {
    const rows = () => { const s = getState(); return (kind === 'project' ? s.projects : kind === 'space' ? s.spaces : kind === 'thread' ? s.threads : s.machines) as { id: string; title?: string }[]; };
    return {
      id: `nav.${kind}`, title: `Go to ${kind === 'thread' ? 'agent' : kind}`, risk: 'read' as const,
      args: [{ name: kind, label: kind === 'thread' ? 'Agent' : kind[0]!.toUpperCase() + kind.slice(1), kind: 'pick' as const, required: true, options: () => named(rows()) }],
      async run(a: Record<string, string>) { const id = a[kind]!; if (!rows().some((x) => x.id === id)) return { ok: false, text: `unknown ${kind}` }; go(kind, id); return { ok: true, text: id, go: [kind, id] as [string, string] }; },
    };
  }),
  {
    id: 'mod.toggle', title: 'Switch mod', risk: 'run', when: () => getState().mods.length > 0,
    args: [{ name: 'mod', label: 'Mod', kind: 'pick', required: true, options: () => named(getState().mods) }, { name: 'state', label: 'State', kind: 'pick', required: true, options: () => [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }] }],
    async run(a) {
      const m = getState().mods.find((x) => x.id === a.mod), on = a.state === 'on';
      if (!m || !setMod(m.id, on)) return { ok: false, text: 'unknown mod' };
      if (on && modSource(m.id)) arm();
      const was = !on;
      return { ok: true, text: `${m.title} ${a.state}`, undo: async () => { setMod(m.id, was); } };
    },
  },
  {
    id: 'settings.set', title: 'Change setting', risk: 'write', note: `Settings and their values: ${Object.entries(SETTING).map(([k, x]) => `${k} (${x.values.map(([v]) => v).join(', ')})`).join('; ')}.`,
    args: [
      { name: 'setting', label: 'Setting', kind: 'pick', required: true, options: () => Object.entries(SETTING).map(([value, x]) => ({ value, label: x.label })) },
      { name: 'value', label: 'To', kind: 'pick', required: true, options: (prev) => (SETTING[prev.setting ?? '']?.values ?? []).map(([value, label]) => ({ value, label })) },
    ],
    async run(a) {
      const x = Object.hasOwn(SETTING, a.setting ?? '') ? SETTING[a.setting!] : undefined;
      if (!x || !x.values.some(([v]) => v === a.value)) return { ok: false, text: 'unknown setting' };
      const was = x.read();
      set(x.coerce(a.value!));
      return { ok: true, text: `${x.label}: ${a.value}`, undo: async () => { set(x.coerce(was)); } };
    },
  },
  {
    id: 'sea.say', title: 'Tell the sea', risk: 'write', note: 'The background and the creatures. "background a snowy harbour" builds that scene and shows it; "background volcano" (or orbit, neon rain, frozen north, sky islands, glow forest) shows that world; "creature lantern eel" makes one up and adds three; "spawn 5 turtles" adds more of a kind; "calm" quiets it.', args: [{ name: 'words', label: 'Words', kind: 'text', required: true }],
    async run(a) { const lines = bakerDo(a.words!.slice(0, 200), bakerHost); return { ok: true, text: lines.join(' ').slice(0, 200) || 'nothing to say' }; },
  },
  {
    id: 'desk.look', title: 'Look at the desk', risk: 'read', args: [], note: 'What is open, what each agent does and what waits for the owner. Look before you act.',
    async run() {
      const s = getState();
      return { ok: true, text: [
        `windows: ${defs().filter((r) => els.has(r.id)).map((r) => `${r.id} ${layout.wins[r.id]!.state}`).join(', ')}`, ...(out() ? [`space shown: ${out()}`] : []),
        `settings: ${Object.entries(SETTING).map(([k, x]) => `${k} ${x.read()}`).join(', ')}, scene ${settings.scene}`, `projects: ${s.projects.map((p) => p.id).join(', ')}`,
        ...s.threads.map((t) => `agent ${t.id} "${t.title}" in ${t.project || 'no project'}, ${t.runtime} ${t.real?.model ?? ''}: ${t.status}${t.subs ? `, subagents: ${t.subs.map((x) => x.title).join('; ')}` : ''}`), ...s.approvals.map((a) => `waits for the owner: ${a.thread}: ${a.question}`),
      ].join('\n') };
    },
  },
  {
    id: 'pane.open', title: 'Open pane', risk: 'write', when: () => !getState().demo && getState().spaces.length > 0,
    args: [{ name: 'space', label: 'Space', kind: 'pick', required: true, options: () => getState().spaces.map((x) => ({ value: x.id, label: `${x.project} / ${x.title}` })) },
      { name: 'what', label: 'Pane', kind: 'pick', required: true, options: () => [{ value: 'term', label: 'Terminal' }, { value: 'edit', label: 'Editor' }, { value: 'diff', label: 'Diff' }, { value: 'web', label: 'Browser' }, { value: 'services', label: 'Services' }] },
      { name: 'target', label: 'Page or file', kind: 'text', if: (v) => v.what === 'web' || v.what === 'edit' }],
    async run(a) {
      const target = a.target?.trim() ?? '';
      if (!getState().spaces.some((x) => x.id === a.space) || !['term', 'edit', 'diff', 'web', 'services'].includes(a.what!)) return { ok: false, text: 'unknown space or pane' };
      if (a.what === 'web' && target && !/^https?:\/\//i.test(target)) return { ok: false, text: 'a page starts with http:// or https://' };
      openSpace(a.space!);
      if (a.what === 'web' && target) document.dispatchEvent(new CustomEvent('desk-web', { detail: target })); else if (a.what === 'edit' && target) panel!.file(target); else panel!.open(a.what!);
      return { ok: true, text: `opened in ${a.space}`, go: ['space', a.space!] };
    },
  },
  {
    id: 'widget.add', title: 'New widget', risk: 'write', when: () => !getState().demo, note: 'A window on the desk that shows the real state: a list, a number, a chart, a board or a clock. State is one of the source\'s; leave it out for all. Without a project it shows every project.',
    args: [{ name: 'kind', label: 'Template', kind: 'pick', pre: true, options: () => opts(KINDS) }, { name: 'source', label: 'Shows', kind: 'pick', pre: true, if: (v) => v.kind !== 'clock', options: () => opts(SOURCES) },
      { name: 'only', label: 'State', kind: 'pick', if: (v) => v.kind !== 'clock', options: (v) => opts(STATES[(v.source || 'agents') as Source] ?? []) }, { name: 'project', label: 'Project', kind: 'pick', if: (v) => v.kind !== 'clock' && scoped((v.source || 'agents') as Source), options: () => named(getState().projects) }],
    async run(a) {
      if (owned.length >= 40) return { ok: false, text: '40 widgets are the most' };
      if (a.project && !getState().projects.some((p) => p.id === a.project)) return { ok: false, text: 'unknown project' };
      const w = clean({ ...a, id: freshId(owned) })!; addOwned(w, !a.kind);
      return { ok: true, text: `${titleOf(w, getState().projects)} is on the desk`, undo: async () => { if (owned.some((x) => x.id === w.id)) dropOwned(winId(w)); } };
    },
  },
  {
    id: 'widget.remove', title: 'Remove widget', risk: 'write', when: () => owned.length > 0, args: [{ name: 'widget', label: 'Widget', kind: 'pick', required: true, options: () => named(ownDefs()) }],
    async run(a) {
      const w = owned.find((x) => winId(x) === a.widget); if (!w) return { ok: false, text: 'unknown widget' };
      const frame = dropOwned(winId(w));
      return { ok: true, text: `${titleOf(w, getState().projects)} removed`, undo: async () => { addOwned(owned.some((x) => x.id === w.id) ? { ...w, id: freshId(owned) } : w, false, frame); } };
    },
  },
  {
    id: 'mod.add', title: 'Add mod', risk: 'run', note: 'One plain script that uses the global `bakery`. It starts with no grants: the owner switches them on in the Mods window.',
    args: [{ name: 'title', label: 'Name', kind: 'text', required: true }, { name: 'kind', label: 'Kind', kind: 'pick', required: true, options: () => [{ value: 'overlay', label: 'Overlay' }, { value: 'widget', label: 'Widget' }] }, { name: 'source', label: 'Script', kind: 'text', required: true, max: 50000 }],
    async run(a) { const id = addMod({ title: a.title, kind: a.kind, source: a.source }); if (!id) return { ok: false, text: 'not a mod: a name of 40 letters at most, a kind and a script' }; arm(); return { ok: true, text: `${a.title} is on (${id})`, undo: async () => { removeMod(id); } }; },
  },
  {
    id: 'mod.remove', title: 'Remove mod', risk: 'destructive', when: () => getState().mods.some((m) => !m.builtin), args: [{ name: 'mod', label: 'Mod', kind: 'pick', required: true, options: () => named(getState().mods.filter((m) => !m.builtin)) }],
    async run(a) { return removeMod(a.mod!) ? { ok: true, text: `${a.mod} removed` } : { ok: false, text: 'unknown mod' }; },
  },
  {
    id: 'job.list', title: 'List jobs', risk: 'read', when: () => !getState().demo, args: [{ name: 'mark', label: 'Show', kind: 'pick', pre: true, options: () => opts([['open', 'Open'], ['all', 'All'], ...STAGES]) }, { name: 'words', label: 'Words', kind: 'text' }],
    note: 'The owner\'s job search. First how many, then a line for each: id | rev | state | role | company | place | due. job.read has the rest of one.',
    async run(a) {
      const want = a.mark || 'open', all = await jobs(), l = all.filter((j) => (want === 'all' || (want === 'open' ? j.state !== 'closed' : j.state === want)) && (!a.words || finds(j, a.words)));
      return { ok: true, text: [`${l.length} of ${all.length} jobs`, ...l.map((j) => { const d = dueOf(j); return `${j.id} | ${j.rev} | ${j.state} | ${j.title} | ${j.company} | ${j.place} | ${d ? dayTime(d.at) : ''}`; })].join('\n') };
    },
  },
  {
    id: 'job.read', title: 'Read a job', risk: 'read', when: () => !getState().demo, args: [{ name: 'job', label: 'Job', kind: 'pick', required: true, options: jobOpts }],
    async run(a) { const r = await fetch(`/live/jobs?id=${encodeURIComponent(a.job!)}`); return r.ok ? { ok: true, text: JSON.stringify(await r.json()) } : { ok: false, text: 'unknown job' }; },
  },
  {
    id: 'job.mark', title: 'Move job', risk: 'write', when: () => !getState().demo, note: 'Applied, Offer and Closed from the Baker are only proposed: the owner presses Yes in the Jobs window.',
    args: [{ name: 'job', label: 'Job', kind: 'pick', required: true, options: jobOpts }, { name: 'mark', label: 'State', kind: 'pick', required: true, options: () => opts(STAGES) }, { name: 'reason', label: 'Reason', kind: 'text', max: 200, if: (a) => a.mark === 'closed' }],
    async run(a, by) {
      const j = (await jobs()).find((x) => x.id === a.job); if (!j) return { ok: false, text: 'unknown job' };
      const r = await jobPost({ op: 'set', id: j.id, rev: j.rev, set: { state: a.mark, reason: a.reason ?? '' } }, by), asked = r.data?.state !== a.mark;
      return r.ok ? { ok: true, text: `${j.title || j.company}: ${stateName(a.mark!)}${asked ? ' is proposed to the owner' : ''}`, ...(asked ? {} : { undo: async () => { await jobPost({ op: 'set', id: j.id, set: { state: j.state, reason: j.reason }, was: { state: a.mark } }); } }) } : { ok: false, text: r.error ?? 'not saved' };
    },
  },
  {
    id: 'job.change', title: 'Change job', risk: 'write', when: () => !getState().demo, note: 'One field. rev is the one job.list or job.read gave: when the job was changed since, this is refused and it must be read again. A day is 2027-01-02, or 2027-01-02 17:00 Europe/Paris.',
    args: [{ name: 'job', label: 'Job', kind: 'pick', required: true, options: jobOpts }, { name: 'field', label: 'Field', kind: 'pick', required: true, options: () => opts(FIELDS.map((k) => [k, LABEL[k]!] as const)) }, { name: 'words', label: 'Words', kind: 'text', max: 40000 }, { name: 'rev', label: 'Rev', kind: 'text', max: 12 }],
    async run(a, by) {
      if (!FIELDS.includes(a.field!)) return { ok: false, text: 'no such field' };
      const j = await fetch(`/live/jobs?id=${encodeURIComponent(a.job!)}`).then((r) => (r.ok ? r.json() : null)); if (!j) return { ok: false, text: 'unknown job' };
      const put = (v: unknown, was: unknown, rev?: string) => jobPost({ op: 'set', id: j.id, set: { [a.field!]: v }, was: { [a.field!]: was }, ...(rev ? { rev: Number(rev) } : {}) }, by), r = await put(a.words ?? '', j[a.field!], a.rev);
      return r.ok ? { ok: true, text: `${j.title || j.company}: ${LABEL[a.field!]} changed, rev ${r.data?.rev}`, undo: async () => { await jobPost({ op: 'set', id: j.id, set: { [a.field!]: j[a.field!] }, was: { [a.field!]: r.data[a.field!] } }); } } : { ok: false, text: r.error ?? 'not saved' };
    },
  },
  {
    id: 'job.add', title: 'Add jobs', risk: 'write', when: () => !getState().demo, note: `Many at once, as a JSON list of 1 to 500 objects. Fields: ${[...FIELDS, 'state', 'reason'].join(', ')}; title is the role. One whose link is there already is not made again, only its empty fields are filled.`,
    args: [{ name: 'list', label: 'List', kind: 'text', required: true, max: 2000000 }],
    async run(a, by) {
      let list: unknown; try { list = JSON.parse(a.list!); } catch { return { ok: false, text: 'not a JSON list' }; }
      const r = await jobPost({ op: 'add', list }, by); return r.ok ? { ok: true, text: addedLine(r.data) } : { ok: false, text: r.error ?? 'not saved' };
    },
  },
  {
    id: 'ticket.list', title: 'List tickets', risk: 'read', when: hasTickets, args: [], note: "The owner's open Jira tickets: doing, review or todo, with their pull requests.",
    async run() { const l = await tickets(); return { ok: true, text: l.map((t) => [t.key, t.group, t.title, t.url, ...t.prs.map((p) => `PR ${p.n} ${p.state} ${p.url}`)].join(' | ')).join('\n') || 'none' }; },
  },
  {
    id: 'ticket.start', title: 'Start ticket', risk: 'run', when: hasTickets, note: 'A new agent with the ticket as its first message. A project named here is used for the next tickets too.',
    args: [{ name: 'ticket', label: 'Ticket', kind: 'pick', required: true, options: async () => (await tickets()).map((t) => ({ value: t.key, label: `${t.key} ${t.title}` })) }, { name: 'project', label: 'Project', kind: 'pick', pre: true, options: () => named(getState().projects) }],
    async run(a) {
      const r = await post('ticket', { key: a.ticket, ...(a.project ? { project: a.project } : {}) }), id = r.data?.id, run = r.data?.run;
      if (r.ok && run) { await (globalThis as any).bakery?.again?.(); reread('today'); return { ok: true, text: `${a.ticket} started, as a workflow`, go: ['run', run] }; }   // a trigger took it (desk/triggers.ts)
      if (!r.ok || !id) return { ok: false, text: r.error ?? 'It did not start' };
      await (globalThis as { bakery?: { find?(id: string): Promise<void> } }).bakery?.find?.(id); reread('today');
      return { ok: true, text: `${a.ticket} started`, go: ['thread', id] };
    },
  },
  {
    id: 'note.add', title: 'Add to a note', risk: 'write', when: () => !getState().demo, note: 'Lines at the end of a note; without one, of the note last changed. "- [ ] " begins a check box, "- " a bullet.', args: [{ name: 'text', label: 'Words', kind: 'text', required: true, max: 20000 }, noteArg('Note')],
    async run(a) {
      const r = await post('notes', { op: 'add', text: a.text, ...(a.note ? { id: a.note } : {}) }), d = r.data as { id: string; title: string; rev: number; was?: unknown[]; made?: true }; if (!r.ok) return { ok: false, text: r.error ?? 'not saved' }; rereadNotes();
      return { ok: true, text: `written in ${d.title}`, undo: async () => { await post('notes', d.made ? { op: 'drop', id: d.id } : { op: 'save', id: d.id, rev: d.rev, delta: d.was }); rereadNotes(); } };   // words written since stay: then the save is refused
    },
  },
  {
    id: 'note.new', title: 'New note', risk: 'write', when: () => !getState().demo, note: 'Its first line is its title. Without words the Notepad opens on an empty one.', args: [{ name: 'text', label: 'Words', kind: 'text', max: 20000 }],
    async run(a, by) {
      if (!a.text?.trim()) { show('notepad', by !== 'baker'); toPage('notepad', by === 'baker' ? { t: 'new', quiet: true } : { t: 'new' }); return { ok: true, text: 'New note' }; }
      const r = await post('notes', { op: 'add', fresh: true, text: a.text }), d = r.data as { id: string; title: string }; if (!r.ok) return { ok: false, text: r.error ?? 'not saved' }; rereadNotes();
      return { ok: true, text: `${d.title} | ${d.id}`, undo: async () => { await post('notes', { op: 'drop', id: d.id }); rereadNotes(); } };
    },
  },
  // Documents: the same commands as a chat's bakery_doc, for every project. What the Baker changes in the owner's own words waits in Docs too.
  ...([
    ['list', 'List documents', 'read', []], ['read', 'Read document', 'read', ['id']], ['make', 'Make document', 'write', ['title', 'text', 'project']], ['change', 'Change document', 'write', ['id', 'find', 'put', 'text', 'note']],
  ] as const).map(([what, title, risk, args]): Action => ({
    id: `doc.${what}`, title, risk, when: () => !getState().demo, ...(what === 'change' ? { note: 'Markdown, as doc.read gives it. find and put: words there once, and what stands there instead. Or text: all of it anew.' } : what === 'make' ? { note: 'text is Markdown.' } : {}),
    args: args.map((name) => (name === 'id' ? { name, label: 'Document', kind: 'pick' as const, required: true, options: docRows } : name === 'project' ? { name, label: 'Project', kind: 'pick' as const, options: () => named(getState().projects) } : { name, label: { title: 'Title', text: 'Text', find: 'Find', put: 'Put', note: 'What for' }[name], kind: 'text' as const, required: name === 'title', max: name === 'text' ? 400000 : 20000 })),
    async run(a) {
      const { find, put, project, ...b } = a, r = await post('docs', { op: 'agent', do: what, ...b, ...(project ? { project: getState().projects.find((p) => p.id === project)?.title ?? project } : {}), ...(find ? { edits: [{ find, put: put ?? '' }] } : {}) });
      if (r.ok && risk === 'write') reread('docs'); const id = what === 'make' && r.ok ? String(r.data).split('\n')[0]! : '';
      return r.ok ? { ok: true, text: String(r.data), ...(id ? { undo: async () => { await post('docs', { op: 'drop', id }); reread('docs'); } } : {}) } : { ok: false, text: r.error ?? 'not done' };
    },
  })),
  {
    id: 'mac.look', title: 'Look at this Mac', risk: 'read', args: [], when: () => !getState().demo, note: 'Processor, memory, disk, battery, heat, the busiest processes, and what version of the Bakery runs.',
    async run() { const r = await fetch('/live/mac'); return { ok: r.ok, text: JSON.stringify(await r.json()) }; },
  },
  {
    id: 'app.make', title: 'Make an app', risk: 'run', when: () => !getState().demo, note: 'Starts a chat that makes a small app for the owner, in its own folder. It opens on the desk as soon as it works. Every right it needs is asked of the owner.',
    args: [{ name: 'what', label: 'What should it do?', kind: 'text', required: true, max: 4000 }],
    async run(a) { const r = await post('apps', { op: 'make', what: a.what }); if (r.ok) void openMaker(r.data.chat, true); return { ok: r.ok, text: r.ok ? 'Started' : r.error ?? 'It did not start' }; },
  },
  {
    id: 'app.change', title: 'Change my app', risk: 'run', when: () => appRows.some((r) => r.made), note: 'Opens the chat that made this app.',
    args: [{ name: 'app', label: 'App', kind: 'pick', required: true, options: () => named(appRows.filter((r) => r.made)) }],
    async run(a) { const r = await post('apps', { op: 'change', app: a.app }); if (r.ok) void openMaker(r.data.chat, false); return { ok: r.ok, text: r.ok ? 'Open' : r.error ?? 'It did not open' }; },
  },
  {
    id: 'preset.look', title: 'Presets', risk: 'write', args: [], when: () => !getState().demo, note: 'Shows whole setups to choose from: solo developer, security research, student, small business, calm desk. Only the owner can use one.',
    async run() { roomy(); toPage('mods', { t: 'preset.look' }); return { ok: true, text: 'Open' }; },
  },
  {
    id: 'mac.do', title: 'Control this Mac', risk: 'run', when: () => !getState().demo, note: 'quit asks a process of mac.look to end, by pid and name. Agents pause while it sleeps.',
    args: [{ name: 'what', label: 'Do', kind: 'pick', required: true, options: () => [['screen', 'Screen off'], ['sleep', 'Sleep'], ['monitor', 'Open Activity Monitor'], ['quit', 'Quit a process']].map(([value, label]) => ({ value: value!, label: label! })) },
      { name: 'pid', label: 'Process id', kind: 'text', required: true, if: (v) => v.what === 'quit' }, { name: 'name', label: 'Its name', kind: 'text', required: true, if: (v) => v.what === 'quit' }],
    async run(a) { const r = await post('mac', { do: a.what, ...(a.what === 'quit' ? { pid: Number(a.pid), name: a.name } : {}) }); return { ok: r.ok, text: String(r.ok ? r.data : r.error) }; },
  },
  {
    id: 'mac.awake', title: 'Keep awake', risk: 'write', when: () => !getState().demo, note: 'on: awake for minutes, or without an end when none is given. agents: until the agents are done. off: it may sleep.',
    args: [{ name: 'what', label: 'Awake', kind: 'pick', required: true, options: () => [['on', 'On'], ['agents', 'Until agents finish'], ['off', 'Off']].map(([value, label]) => ({ value: value!, label: label! })) }, { name: 'minutes', label: 'Minutes', kind: 'text', if: (v) => v.what === 'on' }],
    async run(a) { const r = await post('mac', { do: 'awake', on: a.what !== 'off', ...(a.what === 'agents' ? { until: 'agents' } : {}), ...(a.minutes ? { minutes: Number(a.minutes) } : {}) }); return { ok: r.ok, text: String(r.ok ? r.data : r.error) }; },
  },
  {
    id: 'mac.fan', title: 'Set the fans', risk: 'run', when: () => !getState().demo, note: 'mac.look has each fan, its least and most rpm, and the sensors. sensor: the least speed at from degrees, the most at to.',
    args: [{ name: 'fan', label: 'Fan', kind: 'pick', required: true, options: () => [['all', 'All'], ['0', 'Left'], ['1', 'Right']].map(([value, label]) => ({ value: value!, label: label! })) }, { name: 'mode', label: 'Speed', kind: 'pick', required: true, options: () => [['auto', 'Auto'], ['rpm', 'RPM'], ['sensor', 'By sensor'], ['max', 'Max']].map(([value, label]) => ({ value: value!, label: label! })) },
      { name: 'rpm', label: 'RPM', kind: 'text', required: true, if: (v) => v.mode === 'rpm' }, { name: 'sensor', label: 'Sensor', kind: 'text', required: true, if: (v) => v.mode === 'sensor' }, { name: 'from', label: 'From °C', kind: 'text', required: true, if: (v) => v.mode === 'sensor' }, { name: 'to', label: 'To °C', kind: 'text', required: true, if: (v) => v.mode === 'sensor' }],
    async run(a) { const r = await post('mac', { do: 'fan', fan: a.fan === 'all' ? 'all' : Number(a.fan), mode: a.mode, ...(a.rpm ? { rpm: Number(a.rpm) } : {}), ...(a.sensor ? { sensor: a.sensor, from: Number(a.from), to: Number(a.to) } : {}) }); return { ok: r.ok, text: String(r.ok ? r.data : r.error) }; },
  },
  {
    id: 'bakery.do', title: 'Restart or deploy the Bakery', risk: 'run', when: () => !getState().demo, note: 'restart: the desk server again. deploy: checks the last commit of the checkout and runs it, about a minute. rollback: the one before. engine: Paseo itself, which cuts off agents at work. The first three end the desk\'s terminals; agents go on.',
    args: [{ name: 'what', label: 'Do', kind: 'pick', required: true, options: () => [['restart', 'Restart'], ['deploy', 'Deploy'], ['rollback', 'Roll back'], ['engine', 'Restart Paseo']].map(([value, label]) => ({ value: value!, label: label! })) }],
    async run(a) { const r = await post('mac', { do: a.what }); return { ok: r.ok, text: String(r.ok ? r.data : r.error) }; },
  },
  { id: 'note.list', title: 'List notes', risk: 'read', when: () => !getState().demo, note: "The owner's notes. Each line: id | title | changed | how it goes on. find: only those with these words.", args: [{ name: 'find', label: 'Find', kind: 'text' }], async run(a) { return { ok: true, text: (await notes(a.find ? `?q=${encodeURIComponent(a.find)}` : '')).map((n) => [n.id, n.title, new Date(n.changed).toISOString().slice(0, 16), n.more].join(' | ')).join('\n') || 'none' }; } },
  { id: 'note.read', title: 'Read a note', risk: 'read', when: () => !getState().demo, note: 'As Markdown. Without a note, the one last changed.', args: [noteArg('Note')], async run(a) { const id = a.note ?? newest(await notes())?.id; if (!id) return { ok: true, text: 'empty' }; const r = await fetch(`/live/notes?id=${encodeURIComponent(id)}&as=md`); return r.ok && !/json/.test(r.headers.get('Content-Type') ?? '') ? { ok: true, text: await r.text() || 'empty' } : { ok: false, text: 'no such note' }; } },
);
serve();   // the Baker's tool server (app/baker-tools.mjs) reads this list and has its calls run here
followBaker();   // its cards wait in Waiting and Needs You even while the widget is closed
const cmdBar = createBar({ ask: askBaker });   // ⌘K, and the ⇧⌘ keys of the actions that have one (a window's page hands its keys over in mount)

// ---- start

look();
stillQuery.addEventListener('change', () => { for (const rec of els.values()) paintPage(rec.frame); center.look(); apps.look(); host.sync(getState().mods); });   // low power came or went by itself (the plug): the pages, the apps, the tray's mark, and the mods start again still or moving
{
  const app = bakeryApp();
  const take = (ids: unknown) => { openProjects = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []; renderShelf(); };
  if (app?.projects) {
    app.projects().then(take, () => { /* the bar shows only the pinned projects */ });
    app.onProjects?.(take);
  }
}
desk.classList.toggle('phone', phone);
if (prefs.place === 'pop' && prefs.up) toPop(true);   // its own window was up when the app stopped: it comes back, behind whatever the person is doing
{ const f = layout.wins.space, last = lastSpace();
  if (f?.state === 'open' && !ready(last)) {
    f.state = 'min';
    if (last) {
      waiting = last;
      const stop = () => { waiting = ''; };
      setTimeout(stop, 8000);
      for (const t of ['pointerdown', 'keydown'] as const) document.addEventListener(t, stop, { capture: true, once: true });
    }
  }
}
for (const r of [...registry, ...ownDefs()]) if (layout.wins[r.id]!.state !== 'closed') mount(r.id);
fit();
sync();
void syncApps();
subscribe((s, ev) => {
  if (waiting && ready(waiting)) openSpace(waiting);
  if (ev?.type === 'thread.line' || ev?.type === 'machine.load') onDelta(s, ev);
  else onState(s, ev);
});
onState(getState());

mq.addEventListener('change', () => {
  phone = mq.matches;
  if (!phone) drawer = false;
  desk.classList.toggle('phone', phone);
  side.layout();
  renderChip();
  fit();
});
new ResizeObserver(fit).observe(desk);

$('loaf').append(pixelIcon('loaf', 2));
const tick = () => {
  center.tick();
  els.get('status')?.tile?.frame?.(0, 0);   // under reduced motion no frame runs, so the Status tile's clock moves with this one
};
tick();
setInterval(tick, 30000);
