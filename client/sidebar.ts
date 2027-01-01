// The sidebar: a floating panel of liquid glass over the left of the sea, its own thing beside the task bar.
// Head (one button: full or the rail; a right click on it also into the task bar; New), the Baker's row, Recents, and one list: the agents, by machine and project
// (agent-list.ts); side.group says whether the machines are in it. An edge to drag.
//
// Interface (kept as K wrote it):
//   SideApi    what the shell gives the sidebar
//   Sidebar    what the sidebar gives back
//   createSidebar(el, api): Sidebar     el is the empty <aside id="side"> inside #desk
// State it owns: what it draws, and the edge while it is dragged. Width, fold and grouping live in settings.side and change only through api.set or api.fold.
// The shell owns the fold motion, the phone drawer and where windows may go (they keep clear of it).
// api.set and api.fold call back layout() (which draws again), so the edge is made once and never rebuilt by draw.
// The head's `＋ New ▾` opens Project… (the picker, project-picker.ts), Space in <selected project> and Agent in <selected space> (the ⌘K bar's form for that
// action, filled in).
import { h } from './tiles.ts';
import { markEl, WORDS } from './marks.ts';
import { toggleBar } from './kit.ts';
import { recentRows, rows as rowsLive } from './agent-list.ts';
import { agentIn, find, spaceable } from './actions.ts';
import type { Args } from './actions.ts';
import { bakerId } from './live.ts';
import { bakerProjects } from './sidebar-order.ts';
import { bake, sideArt } from './bake-icons.ts';
import { optionsOn } from './options.ts';
import type { Part } from './menu.ts';
import { createPicker, pickerReady } from './project-picker.ts';
import { pixelIcon } from './icons.ts';
import { stateOf } from './store.ts';
import { RAIL_W, SIDE_MAX, SIDE_MIN, SIDE_W } from './settings.ts';
import type { Settings, Side } from './settings.ts';
import type { NavKind, State, Status } from './types.ts';

export interface SideApi {
  state(): State;
  settings(): Settings;
  set(patch: Partial<Settings>): void;     // side.w, side.group (validated, saved, applied; windows move clear of a wider sidebar)
  nav(kind: NavKind, id: string): void;    // a project's row, an agent's: the store changes, the panel opens, the sea sails
  fold(to: Side['fold']): void;            // the head's buttons: 'rail', 'open', or 'bar' (into the Spaces chip); the shell saves it and plays the motion
  folded(): Side['fold'];                  // how it shows now: a phone is always 'bar' (the chip opens it as a drawer); under 1100 px it starts as the rail
  drawer(): boolean;                       // a phone only: true while it is open as a drawer over the desk
  phone(): boolean;
  popout: ((project: string) => void) | null;   // open a project in its own window; null in a project window, which draws no button for it
  baker?(): void;                          // the Baker's row, between New and the list: its window opens and its message box takes the keyboard. None: no row
  talk?(): void;                           // Recents' +: an empty chat without a project. None: no Recents
  act(id: string, preset?: Args): void;    // the ⌘K bar, open on that action's form with these answers filled in
}
export interface Sidebar {
  state(s: State): void;                   // the store changed, or which chat is in front
  layout(): void;                          // settings, the screen, the fold or the drawer changed: width, rail, shown or not
}

const STEP = 16;
const GROUPS: readonly [Side['group'], string, string][] = [['machine', 'Machine', 'Group by machine'], ['project', 'Project', 'Group by project']];

// One glass menu at a time (the kit's look: k-menu, k-mi), under the button that opened it. Escape, Tab, a press outside or a choice shuts it.
interface Row { key: string; label: string; glyph: string; go(): void }
let menu: { el: HTMLElement; from: HTMLElement } | null = null;
function shutMenu(back = false) {
  if (!menu) return;
  const { el, from } = menu;
  menu = null;
  document.removeEventListener('pointerdown', awayFromMenu, true);
  el.remove();
  from.setAttribute('aria-expanded', 'false');
  if (back) from.focus({ preventScroll: true });
}
function awayFromMenu(e: Event) { const t = e.target as Node | null; if (menu && t && !menu.el.contains(t) && !menu.from.contains(t)) shutMenu(); }
function popMenu(from: HTMLElement, label: string, rows: Row[]) {
  if (menu?.from === from) { shutMenu(true); return; }
  shutMenu();
  const items = rows.map((r) => {
    const b = h('button', { class: 'k-mi', type: 'button', role: 'menuitem', tabindex: '-1', 'data-k': r.key }, h('span', { class: 'k-ck gl', 'aria-hidden': 'true' }, r.glyph), r.label);
    b.addEventListener('click', () => { shutMenu(true); r.go(); });
    return b;
  });
  const el = h('div', { class: 'k-menu', role: 'menu', 'aria-label': label }, ...items);
  el.addEventListener('keydown', (e) => {
    const at = items.indexOf(document.activeElement as HTMLElement), to = (i: number) => { e.preventDefault(); items[(i + items.length) % items.length]?.focus({ preventScroll: true }); };
    if (e.key === 'ArrowDown') to(at + 1);
    else if (e.key === 'ArrowUp') to(at < 0 ? -1 : at - 1);
    else if (e.key === 'Home') to(0);
    else if (e.key === 'End') to(-1);
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shutMenu(true); }
    else if (e.key === 'Tab') shutMenu(true);
  });
  const r = from.getBoundingClientRect();
  el.style.left = `${Math.max(0, Math.round(r.left))}px`;
  el.style.top = `${Math.round(r.bottom) + 2}px`;
  document.body.append(el);
  menu = { el, from };
  from.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', awayFromMenu, true);
  items[0]?.focus({ preventScroll: true });
}
const can = (id: string) => { const a = find(id); return !!a && (!a.when || a.when()); };

export function createSidebar(el: HTMLElement, api: SideApi): Sidebar {
  const btn = (k: string, props: Record<string, string>, ...kids: (Node | string)[]) => h('button', { 'data-k': k, ...props }, ...kids);
  const head = h('div', { class: 'sh' }), agents = h('div', { class: 'sl ag-list' });
  const side = () => api.settings().side;
  const patchSide = (p: Partial<Side>) => api.set({ side: { ...side(), ...p } });

  const picker = createPicker((kind, id) => api.nav(kind as NavKind, id));
  const grpSeg = toggleBar('Group agents', 'grp-', GROUPS.map(([k, text, label]) => [k, text, { 'data-group': k, 'aria-label': label }] as const), side().group, (group) => patchSide({ group }));
  const warning = h('div', { class: 'cerr', role: 'alert', hidden: '' });
  const agPane = h('section', { class: 'sbox ag-pane', 'aria-label': 'Agents' },
    h('div', { class: 'hd2' }, grpSeg.el),
    warning, agents);
  const edge = h('div', { class: 'edge', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': 'Sidebar width', 'aria-valuemin': String(SIDE_MIN), 'aria-valuemax': String(SIDE_MAX), 'aria-valuenow': String(SIDE_W) });
  // The Baker is always there, under New and over the list, in the rail too: made once, so a redraw never takes the keyboard off it.
  const bkMark = h('span', { class: 'bk-m' }), bkSub = h('span', { class: 'sub' }), bkRow = btn('baker', { class: 'arow live bk-row', type: 'button' }, pixelIcon('baker', 2), h('span', { class: 'nm' }, 'Baker'), bkMark, bkSub);
  bkRow.addEventListener('click', () => api.baker!());
  let bkSig = '';
  // Recents: the chats without a project, over the switch and the projects.
  const recent = h('div', { class: 'sl rc-list' }), talk = btn('talk', { class: 'cb-i sm', type: 'button', 'aria-label': 'New chat', title: 'New chat' }, bake('plus', 1.2));
  const rcPane = h('section', { class: 'rc-pane', 'aria-label': 'Recents', hidden: '' }, h('div', { class: 'rc-hd' }, h('h2', {}, 'Recents'), talk), recent);
  talk.addEventListener('click', () => api.talk!());
  // A machine's ＋: an agent, a space or a project there. An agent and a space need a project to be in.
  const addTo = (machine: string, from: () => HTMLElement): Part[] => {
    const s = api.state(), its = s.spaces.filter((x) => x.path && x.machine === machine);
    return [
      ...(its.length && can('agent.start') ? [{ id: 'agent', label: 'Agent', icon: bake('agent'), run: () => api.act('agent.start', { machine }) }] : []),
      ...(its.length && can('space.add') ? [{ id: 'space', label: 'Space', icon: bake('branch'), run: () => api.act('space.add', { machine }) }] : []),
      ...(pickerReady() ? [{ id: 'project', label: 'Project', icon: bake('folder'), run: () => { picker.open(from(), machine); } }] : []),
    ];
  };
  function drawBaker(s: State) {
    const id = bakerId() || 'baker', asks = s.approvals.filter((a) => a.thread === id).length, st: Status = asks ? 'needs' : stateOf(s, id), sig = `${asks} ${st} ${api.settings().marks}`;
    if (sig === bkSig) return;
    bkSig = sig;
    bkRow.classList.toggle('hot', asks > 0);
    bkMark.replaceChildren(...(st === 'idle' ? [] : [markEl(st)]));
    bkSub.textContent = asks ? `${asks} waiting` : st === 'idle' ? 'Ask for anything' : WORDS[st];
    bkRow.setAttribute('aria-label', `Baker, ${WORDS[st]}`); bkRow.title = 'Baker';
  }
  el.append(head, ...(api.baker ? [bkRow] : []), ...(api.talk ? [rcPane] : []), agPane, edge);

  // a drag with the pointer captured; the element is never rebuilt while it lasts
  const drag = (node: HTMLElement, move: (e: PointerEvent) => void) => {
    let on = false;
    node.addEventListener('pointerdown', (e) => { on = true; node.setPointerCapture(e.pointerId); });
    node.addEventListener('pointermove', (e) => { if (on) move(e); });
    for (const k of ['pointerup', 'pointercancel']) node.addEventListener(k, () => { on = false; });
  };
  // Past the middle between the rail and the narrowest list it snaps to the one or the other, there and back in one drag.
  drag(edge, (e) => {
    const w = Math.round(e.clientX - el.getBoundingClientRect().left), to = w < (RAIL_W + SIDE_MIN) / 2 ? 'rail' : 'open';
    if (to !== api.folded()) api.fold(to);
    if (to === 'open') patchSide({ w });
  });
  edge.addEventListener('dblclick', () => { if (rail()) api.fold('open'); patchSide({ w: SIDE_W }); });
  const arrows = (node: HTMLElement, keys: Record<string, () => void>) => node.addEventListener('keydown', (e) => {
    const f = keys[e.key];
    if (f) { e.preventDefault(); f(); }
  });
  arrows(edge, { ArrowLeft: () => { if (!rail()) patchSide({ w: side().w - STEP }); }, ArrowRight: () => { if (rail()) api.fold('open'); else patchSide({ w: side().w + STEP }); } });

  const rail = () => api.folded() === 'rail' && !api.phone();
  const named = (b: HTMLElement, name: string) => { if (rail()) { b.setAttribute('aria-label', name); b.title = name; } return b; };

  // made once: the menu and the picker hang on this very button, and the head is drawn again with every change
  let newRows: Row[] = [];
  const newBtn = btn('new', { class: 'k-btn warn nw', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'New', title: 'New' });
  newBtn.addEventListener('click', () => { picker.close(); popMenu(newBtn, 'New', newRows); });
  // The one button of the sidebar, made once too: full width, and back to the rail. A right click on it has all three ways. A phone's drawer has the one that closes it.
  const foldBtn = btn('fold', { class: 'cb-i', type: 'button', 'aria-label': 'Sidebar', title: 'Sidebar' }), shutBtn = btn('fold-bar', { class: 'cb-i sm', type: 'button', 'data-fold': 'bar', 'aria-label': 'Close the sidebar', title: 'Close the sidebar' }, 'v');
  foldBtn.addEventListener('click', () => api.fold(rail() ? 'open' : 'rail')); shutBtn.addEventListener('click', () => api.fold('bar'));
  optionsOn(foldBtn, 'Sidebar', () => ([['open', 'Full'], ['rail', 'Icons'], ['bar', 'Hidden']] as const).map(([id, label]) => ({ id: `fold-${id}`, label, on: id === api.folded(), run: () => api.fold(id) })));
  function drawHead() {
    const r = rail(), s = api.state(), sel = s.projects.find((p) => p.id === s.scope.project), sp = s.spaces.find((x) => x.id === s.scope.space);
    foldBtn.dataset.fold = r ? 'open' : 'rail'; foldBtn.setAttribute('aria-pressed', String(!r)); foldBtn.replaceChildren(sideArt(true, !r));
    // New: only what can work now (a project needs the app; a space needs a project in scope; an agent needs a space in scope)
    newRows = [
      ...(pickerReady() ? [{ key: 'new-project', label: 'Project…', glyph: '▣', go: () => picker.open(newBtn) }] : []),
      ...(sel && can('space.add') && spaceable(sel.id) ? [{ key: 'new-space', label: `Space in ${sel.id}`, glyph: '⎇', go: () => api.act('space.add', { project: sel.id }) }] : []),
      ...(sp && agentIn(sp.id) ? [{ key: 'new-agent', label: `Agent in ${sp.title}`, glyph: '☻', go: () => api.act(agentIn(sp.id), { space: sp.id }) }] : []),
    ];
    newBtn.replaceChildren('＋', ...(r ? [] : [' New', h('span', { class: 'nw-ar', 'aria-hidden': 'true' }, '▾')]));
    const made = newRows.length && s.projects.length ? [newBtn] : [], gap = h('span', { class: 'grow' });
    head.replaceChildren(...(api.phone() ? [...made, gap, shutBtn] : [foldBtn, gap, ...made]));   // first, so that it lies under the pointer on the rail too: a second press undoes the first
  }

  let listed = '', said = '', shown = '';   // what the list says now; the chat whose row was last brought into view
  function drawList(s: State) {
    warning.hidden = !s.sidebar?.error || rail();
    if (!warning.hidden) warning.textContent = s.sidebar!.error!;
    const by = side().group;
    grpSeg.set(by);
    const io = { by, rail: rail(), nav: api.nav, name: named, popout: api.popout, again: () => draw(api.state()), add: s.demo && !pickerReady() ? null : addTo };   // the made-up page can add nothing
    rcPane.hidden = !bakerProjects(s, bakerId()).size;
    const r = recentRows(s, io, said);
    if (r) { said = r.sig; recent.replaceChildren(...r.els); recent.hidden = !r.els.length; }
    const l = rowsLive(s, io, listed);
    if (l) {
      listed = l.sig; agents.replaceChildren(...l.els);
      const row = agents.querySelector<HTMLElement>('.arow.live.cur'), id = row?.dataset.thread ?? '';
      if (row && id !== shown) { shown = id; const a = agents.getBoundingClientRect(), b = row.getBoundingClientRect(); if ((b.top < a.top || b.bottom > a.bottom) && typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest' }); }
      if (!id) shown = '';
    }
  }
  function draw(s: State) {
    const a = document.activeElement as HTMLElement | null, had = el.contains(a) ? a?.dataset.k : '';
    drawHead(); drawBaker(s);
    drawList(s);
    if (had && document.activeElement !== a) el.querySelector<HTMLElement>(`[data-k="${had}"]`)?.focus({ preventScroll: true });
  }

  function layout() {
    const f = api.folded(), drawer = api.drawer(), r = rail(), sd = side();
    el.hidden = f === 'bar' && !drawer;
    el.classList.toggle('rail', r);
    el.classList.toggle('drawer', drawer);
    el.style.width = api.phone() ? '' : `${f === 'rail' ? RAIL_W : sd.w}px`;
    edge.hidden = api.phone();   // the drawer's width is fixed
    edge.setAttribute('aria-valuenow', String(sd.w));
    draw(api.state());
  }

  layout();
  return { state: draw, layout };
}
