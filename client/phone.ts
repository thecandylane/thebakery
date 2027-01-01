// The Bakery on a phone: the same page, server and store as the desk, without its windows, task bar and creatures. A chat is the desk's own agent pane.
// Where the owner is lives in the browser's history, so Back (the button, the swipe from the left edge, Android's gesture) is one thing.
import { agentPane } from './agent-pane.ts';
import type { AgentPane } from './agent-pane.ts';
import { bake } from './bake-icons.ts';
import { hand } from './chat-bar.ts';
import { closeMenus } from './menu.ts';
import { h, noLoad } from './el.ts';
import { given, sealed } from './rich.ts';
import { bakerId, born } from './live.ts';
import { chats } from './phone-order.ts';
import { waiting } from './phone-doors.ts';
import type { Kind } from './phone-shelf.ts';
import { homeScreen } from './phone-home.ts';
import { menuOf } from './phone-menu.ts';
import { button, icon } from './phone-parts.ts';
import type { Screen, Ui } from './phone-parts.ts';
import './phone-push.ts';
import type { What } from './phone-lists.ts';
import { LOOKS } from './looks.ts';
import { getState, loadAgents, onRun, runOf, setRealProjects, subscribe } from './store.ts';
import type { NavKind, Space, State } from './types.ts';

// With nothing named it is the Baker, where the phone opens; talk: its past talk. d: how many steps in from there. menu: the menu lies over it. top: chosen in the menu, so the menu's button stands where Back would. list: a list of chats, the projects or Settings.
// note: the note that is open; doc: the document that is open, '' for their list; sheet: the same of the sheets, data: of the looks at data, board: of the boards, slide: of the decks, model: of the models, design: of the designs; changes: the space whose changes are open; make: New chat, in that project ('' is none). door: Add machine (its name when it is let in again). terms: the space whose terminals are listed; term: the one that is open, called termName. jobs: the job search; job: the one that is open. pics: the chat whose pictures are open; pic: the one that was pressed.
interface At { talk?: true; menu?: true; top?: true; list?: What | 'agents' | 'projects' | 'settings'; note?: string; pics?: string; pic?: { src: string; name: string }; doc?: string; sheet?: string; data?: string; board?: string; slide?: string; model?: string; design?: string; terms?: string; term?: string; termName?: string; d: number; chat?: string; changes?: string; file?: string; project?: string; make?: string; door?: string; jobs?: true; job?: string }
type Bridge = { find?(id: string): Promise<void>; repos?: { list(): Promise<{ data?: unknown }>; onChange(fn: () => void): void }; agents?: { attention?(id: string): Promise<unknown> } };
const bk = (): Bridge | undefined => (globalThis as { bakery?: Bridge }).bakery;

// The look: the desk's, as saved in this browser, else its defaults (glass, plain letters, a still ground).
// Only these four are read here: all of settings.ts would be more than a hundredth of the first load. settings.check.ts holds both together.
const saved = (() => { try { return JSON.parse(localStorage.getItem('bakery.settings.v1') ?? '{}') ?? {}; } catch { return {}; } })();
for (const [k, first, other] of LOOKS) document.documentElement.dataset[k] = saved[k] === other ? other : first;
document.documentElement.classList.add('ph');
const root = h('main', { id: 'phone' });
document.getElementById('desk')?.remove(); document.getElementById('bar')?.remove();
document.getElementById('phone-loading')?.remove();
document.body.append(root);

// ---- where the owner is
let at: At = waiting() ? { d: 0, door: '' } : typeof history.state?.d === 'number' ? history.state as At : { d: 0 }, homing = false;
const put = (to: At) => { at = to; history.replaceState(at, ''); show(); };
const go = (to: Partial<At>) => { at = { ...at, top: undefined, menu: undefined, ...to, d: at.d + 1 }; history.pushState(at, ''); show(); };
const back = () => { if (at.d) history.back(); else put({ d: 0 }); };
// Chosen in the menu: it takes the menu's own step in the history, so Back leads to where the menu was opened. The Baker is where every way began: all steps are taken back.
const pick = (to: Partial<At>) => put({ ...to, top: true, d: at.d });
const home = () => { if (at.d && at.d < history.length) { homing = true; history.go(-at.d); } else put({ d: 0 }); };
addEventListener('popstate', (e: Event) => { const to = ((e as PopStateEvent).state as At | null) ?? { d: 0 }; if (homing) { homing = false; put({ d: 0 }); } else { at = to; show(); } });
const openChat = (id: string) => go(id === bakerId() ? { talk: true } : { chat: id, changes: undefined, file: undefined });
const nav = (kind: NavKind, id: string) => { if (kind === 'thread' && getState().threads.some((t) => t.id === id)) openChat(id); };   // the pane's other links are the desk's

// ---- parts
// Top left: the menu on what was chosen there, Back on what was opened from it. The number on the menu's button is what waits for the owner.
const corner = (top = at.top) => (top ? h('span', { class: 'ph-mb' }, icon('menu', 'Menu', () => go({ ...at, menu: true })), h('span', { class: 'bd', hidden: '', 'aria-hidden': 'true' })) : icon('back', 'Back', back));
const head = (title: string, sub: string, ...right: HTMLElement[]) => h('header', { class: 'ph-hd' }, corner(), h('div', { class: 'ph-ti' }, h('h1', {}, title), h('small', {}, h('span', {}, sub))), ...(right.length ? right : [h('span', { class: 'ph-ib none' })]));
const plus = (project = '') => icon('plus', 'New chat', () => { if (project) go({ make: project }); else go({ ...NOWHERE, make: '', top: true }); });
const NOWHERE: Partial<At> = Object.fromEntries(['talk', 'list', 'note', 'pics', 'pic', 'doc', 'sheet', 'data', 'board', 'slide', 'model', 'design', 'terms', 'term', 'termName', 'chat', 'changes', 'file', 'project', 'make', 'door', 'jobs', 'job'].map((k) => [k, undefined]));   // a new chat from the + stands in no place
const spaceOf = (s: State, id: string): Space | undefined => s.spaces.find((x) => x.id === id && x.path);

// ---- the lists and Settings (phone-lists.ts), a new chat (phone-new.ts), Add machine (phone-add.ts)
const later = () => { due ||= requestAnimationFrame(() => { due = 0; draw(); }); };
const ui: Ui = { head, back, go, later, plus };
const lists = (what: NonNullable<At['list']>) => late({ all: 'All chats', needs: 'Needs You', working: 'Working', pics: 'Pictures', agents: 'Agents', projects: 'Projects', settings: 'Settings' }[what], '', () => import('./phone-lists.ts').then((m) => () => (what === 'projects' ? m.projectsScreen(ui) : what === 'settings' ? m.settingsScreen(ui) : what === 'agents' ? m.agents(ui) : m.listScreen(ui, what))));
const project = (id: string) => late(getState().projects.find((p) => p.id === id)?.title ?? id, '', () => import('./phone-lists.ts').then((m) => () => m.projectScreen(ui, id)));
const fresh = (id: string) => late('New chat', '', () => import('./phone-new.ts').then((m) => () => m.newScreen(ui, id, (chat) => put({ ...at, make: undefined, chat }))));   // Back goes to where + was pressed
const addMachine = (tag: string) => late('Add machine', '', () => import('./phone-add.ts').then((m) => () => m.addScreen({ head, back: () => (at.d ? back() : put({ list: 'settings', top: true, d: 0 })) }, tag, (globalThis as any).phonePush)));
// ---- a chat: the desk's pane under a head of the phone's
const seenAt = { id: '', since: 0 };
// A press on a message shows what can be done with it: there is no pointer to rest on it.
const tappable = (box: HTMLElement) => box.addEventListener('click', (e) => { const it = (e.target as HTMLElement).closest('.alog > .it'); for (const x of box.querySelectorAll('.tapped')) if (x !== it) x.classList.remove('tapped'); it?.classList.add('tapped'); });
function chatScreen(id: string): Screen {
  const title = h('h1', {}), sub = h('small', {}), box = h('div', { class: 'ph-box' }), no = noLoad('Outputs'); no.classList.add('ph-terr');
  const diff = icon('diff', 'Changes', () => { const t = getState().threads.find((x) => x.id === id); if (t) go({ changes: t.space }); }), more = plus();   // a chat without a project has no changes to look at: a new one stands there
  const el = h('div', { class: 'ph-page deep' }, h('header', { class: 'ph-hd' }, corner(), h('div', { class: 'ph-ti' }, title, sub), icon('image', 'Outputs', () => { no.remove(); void import('./media.ts').then((m) => m.sheet(id, sealed), () => box.before(no)); }), diff, more), box);
  const fresh = button('k-btn ph-pw', { 'data-k': 'pics', hidden: '' }, () => go({ pics: id }), bake('image', 2), 'Pictures wait'); el.insertBefore(fresh, box);   // over the messages, never on them
  box.addEventListener('desk-pic', (e) => { const one = given(e); if (!one) return; e.preventDefault(); go({ pics: id, pic: one }); });
  let pane: AgentPane | null = null, seal: HTMLElement | null = null;
  const wait = h('p', { class: 'ph-none' });   // instead of an empty chat
  tappable(box);
  function draw(s: State) {
    const t = s.threads.find((x) => x.id === id);
    if (!t) { if (pane) back(); return; }   // archived elsewhere
    if (!pane) {
      pane = agentPane(id, { state: getState, nav });
      seal = pane.head.length > 2 ? pane.head[1]! : null;   // how it runs: in the fence or not. Said here, not a way into the desk's Fence pane
      seal?.setAttribute('disabled', '');
      box.append(pane.el);
      pane.place();
    } else pane.state(s);
    const c = chats(s, born, bakerId()).find((x) => x.id === id), p = s.projects.find((x) => x.id === t.project), m = s.machines.find((x) => x.id === t.machine);
    title.textContent = t.title;
    const free = !!c && !c.projectId, where = `${free ? 'Baker · no project' : `${c?.project ?? p?.title ?? t.project} · ${m?.title ?? t.machine}`}${m?.online === false ? ` · ${m.note ?? 'offline'}` : ''}`;
    if (sub.firstChild?.textContent !== where || (seal && !seal.isConnected)) sub.replaceChildren(h('span', {}, where), ...(seal ? [seal] : []));
    diff.hidden = free || !spaceOf(s, t.space); more.hidden = !free; fresh.hidden = !c?.pics;
    if (m?.online === false && !runOf(id)?.items.length) { wait.textContent = `Messages load when ${m.title} answers`; box.prepend(wait); } else wait.remove();
  }
  return { el, draw, line: (s, ev) => { if (ev.type === 'thread.line') pane?.line(s, ev); }, dispose: () => pane?.dispose() };
}

// ---- a screen whose code is loaded when it is first opened. Its head stands at once; when the code does not come, that is said under it.
function late(title: string, sub: string, load: () => Promise<() => Screen>): Screen {
  const box = h('div', { class: 'ph-body' }), wait = h('div', { class: 'ph-page' }, head(title, sub), box);
  let now: Screen | null = null, gone = false;
  void Promise.all([load(), import('./phone-more.ts').then((m) => m.dress())]).then(([make]) => { if (gone) return; now = make(); wait.replaceWith(now.el); draw(); }, () => {
    box.append(h('p', { class: 'ph-none', role: 'alert' }, 'It did not load'), button('k-btn go ph-go', { 'data-k': 'reload' }, () => location.reload(), 'Try again'));   // the page anew, on this same screen: not every browser asks twice for a script that failed
  });
  return { el: wait, draw: (s) => now?.draw(s), dispose: () => { gone = true; now?.dispose?.(); } };
}

// ---- Changes (phone-git.ts)
const git = (space: string, file?: string) => late(file ? file.slice(file.lastIndexOf('/') + 1) : 'Changes', file ?? spaceName(space), () => import('./phone-git.ts').then((m) => () => m.gitScreen({ head, open: (f) => go({ file: f }) }, space, file)));

// ---- terminals (phone-term.ts)
const termUi = { head, button, icon, back, open: (id: string, name: string) => go({ term: id, termName: name }) };
const spaceName = (id: string) => { const s = getState(), sp = spaceOf(s, id), p = s.projects.find((x) => x.id === sp?.project); return sp ? `${p?.title ?? sp.project} · ${sp.title}` : ''; };

const terms = (space: string, id?: string, title = 'Terminal') => { const name = spaceName(space); return late(id ? title : 'Terminals', name, () => import('./phone-term.ts').then((m) => () => (id ? m.termScreen(termUi, space, name, id, title) : m.termsScreen(termUi, space, name)))); };

// ---- the pictures of a chat (phone-pics.ts)
const pics = (id: string, one?: { src: string; name: string }) => late('Pictures', '', () => import('./phone-pics.ts').then((m) => () => m.picsScreen(termUi, id, one)));
// ---- papers: a list of a kind, or one of it (phone-shelf.ts knows which file shows which kind)
const PAPERS: Record<Kind, string> = { note: 'Notes', doc: 'Docs', sheet: 'Sheets', data: 'Data', board: 'Whiteboard', slide: 'Slides', model: '3D', design: 'Design' };
const paper = (kind: Kind, id: string) => late(PAPERS[kind], '', () => import('./phone-shelf.ts').then((m) => m.shelf(kind, { ...termUi, open: (one: string) => go({ [kind]: one }) }, id)));

async function load() { try { setRealProjects((await bk()!.repos!.list()).data); } catch { /* the projects stay as they were */ } }

// ---- the job search: what is due, and one job. Both are one screen, so Back finds the list where it was left.
const jobSearch = () => late('Jobs', '', () => import('./phone-jobs.ts').then((m) => () => m.jobsScreen(head, () => at.job ?? '', (id) => { if (at.job !== id) go({ job: id }); })));

// ---- the Baker, where the phone opens (phone-home.ts), and the menu over everything (phone-menu.ts)
const baker = () => homeScreen({ left: corner, plus, go, openChat, nav, talk: () => !!at.talk, find: async (id) => { await bk()?.find?.(id); } });
const menu = menuOf({ pick, home, back, on: (id) => !!at.top && at.chat === id });

// ---- which screen
let screen: Screen | null = null, shownKey = '';
function show() {
  const kind = (Object.keys(PAPERS) as Kind[]).find((k) => at[k] !== undefined);
  const key = (at.top && !at.jobs ? '^' : '') + (at.pics ? `pics:${at.pics}` : kind ? `${kind}:${at[kind]}` : at.term ? `term:${at.term}` : at.terms ? `terms:${at.terms}` : at.file ? `file:${at.changes}:${at.file}` : at.changes ? `changes:${at.changes}` : at.chat ? `chat:${at.chat}` : at.jobs ? 'jobs' : at.door !== undefined ? `door:${at.door}` : at.make !== undefined ? `new:${at.make}` : at.project ? `project:${at.project}` : at.list ? `list:${at.list}` : 'baker');
  if (key !== shownKey) {
    screen?.dispose?.(); shownKey = key; seenAt.id = ''; root.classList.remove('typing'); closeMenus();
    screen = at.pics ? pics(at.pics, at.pic) : kind ? paper(kind, at[kind]!) : at.terms ? terms(at.terms, at.term, at.termName) : at.changes ? git(at.changes, at.file) : at.chat ? chatScreen(at.chat) : at.jobs ? jobSearch() : at.door !== undefined ? addMachine(at.door) : at.make !== undefined ? fresh(at.make) : at.project ? project(at.project) : at.list ? lists(at.list) : baker();
    root.replaceChildren(screen.el, ...menu.els);
  } else if (at.jobs) root.querySelector('.ph-hd > *')?.replaceWith(corner());   // the list and one job are one screen, so the list keeps its place
  menu.show(!!at.menu);
  draw();
}
let due = 0;
function draw() {
  const s = getState(), n = chats(s, born, bakerId()).filter((c) => c.place === 'needs').length + Number(s.threads.some((t) => t.id === bakerId() && t.status === 'needs'));
  screen?.draw(s); menu.draw(s); grow(); root.firstElementChild?.toggleAttribute('inert', !!at.menu);
  for (const b of root.querySelectorAll<HTMLElement>('.ph-mb')) { const bd = b.lastElementChild as HTMLElement; bd.hidden = !n; bd.textContent = String(n); b.firstElementChild!.setAttribute('aria-label', n ? `Menu, ${n} need${n === 1 ? 's' : ''} you` : 'Menu'); }
}

// What is open and on the screen for a second has been looked at (as desktop.ts counts it).
setInterval(() => {
  const id = at.chat && !at.changes && !at.pics && !at.menu && !document.hidden ? at.chat : '';
  if (id !== seenAt.id) { seenAt.id = id; seenAt.since = Date.now(); return; }
  if (!id || Date.now() - seenAt.since < 1000 || !getState().threads.find((t) => t.id === id)?.attention) return;
  seenAt.since = Date.now() + 5000;
  void bk()?.agents?.attention?.(id);
}, 500);
setInterval(later, 30000);   // the ages

// Safari before 26.2 does not let a text field grow by itself (field-sizing): there the page does it, and the last line stays in sight.
const grows = !!globalThis.CSS?.supports?.('field-sizing', 'content');
function grow() {
  const t = document.activeElement;
  if (grows || !(t instanceof HTMLTextAreaElement) || t.classList.contains('xterm-helper-textarea')) return;
  const end = t.selectionEnd === t.value.length, was = t.scrollTop, box = t.parentElement!;
  box.style.minHeight = `${box.offsetHeight}px`;   // while it is measured nothing around it moves: the chat above would lose its end
  t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; box.style.minHeight = ''; t.scrollTop = end ? t.scrollHeight : was;
}
root.addEventListener('input', grow);

// The keyboard takes part of the screen: the page is as tall as what is left, so the message box and the last message stay in sight.
const view = globalThis.visualViewport;
const fit = () => { if (!view) return; root.style.height = `${Math.round(view.height)}px`; root.style.top = `${Math.round(view.offsetTop)}px`; root.style.setProperty('--room', `${Math.round(view.height)}px`); grow(); };
view?.addEventListener('resize', fit); view?.addEventListener('scroll', fit); fit();

// While words are typed the rest makes way. It comes back a moment after: a press on Send must not find the button moved under the finger.
const typing = (e: EventTarget | null) => e instanceof Element && e.matches('textarea, input[type=text], input[type=search]');
let left: ReturnType<typeof setTimeout>;
root.addEventListener('focusin', (e) => { if (typing(e.target)) { clearTimeout(left); root.classList.add('typing'); root.classList.toggle('answering', (e.target as Element).matches('.ans')); grow(); } });
root.addEventListener('focusout', () => { left = setTimeout(() => { if (!typing(document.activeElement)) root.classList.remove('typing', 'answering'); }, 300); });

// Swipe from the left edge: back, and on the Baker, where there is no way back, the menu. To the left over the menu: it closes. (Safari's own takes the touch away before it ends, so the two never both act.)
let from: { x: number; y: number } | null = null;
document.addEventListener('touchstart', (e) => { const t = e.touches[0]!; from = e.touches.length === 1 && (t.clientX < 24 || at.menu) ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
document.addEventListener('touchcancel', () => { from = null; });
document.addEventListener('touchend', (e) => {
  const t = e.changedTouches[0]!, dx = from ? t.clientX - from.x : 0;
  if (from && Math.abs(t.clientY - from.y) < 60) { if (at.menu ? dx < -60 : dx > 60 && at.d) back(); else if (!at.menu && dx > 60) go({ ...at, menu: true }); }
  from = null;
});

// ---- the start: the projects and agents, as the desk loads them
const repos = bk()?.repos;
if (repos) {
  repos.onChange(() => { void load(); });
  await load();
  await loadAgents();
}
subscribe((s, ev) => { if (ev?.type === 'thread.line') screen?.line?.(s, ev); else if (ev?.type !== 'machine.load') later(); });
onRun(later);
addEventListener('bakery-terms', later);
show();
