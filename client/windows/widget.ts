import { bake } from '../bake-icons.ts';
import { pill, toggleBar } from '../kit.ts';
import { markEl } from '../marks.ts';
import { hhmm } from '../units.ts';
import type { State } from '../types.ts';
import { BY, KINDS, SOURCES, STATES, UNIT, bars, clean, itemsOf, kept, label, projectsOf, readWidgets, scoped, spacesOf, titleOf } from '../widgets.ts';
import type { Git, Item, Ticket, Widget } from '../widgets.ts';
import { connect, el, on, send } from './window.ts';

// One widget of the owner's. What it shows is the desk's own state, told by the shell as it changes; changes and tickets are asked of the desk while the window is on the screen.
const app = document.getElementById('app')!, id = new URLSearchParams(location.search).get('id') ?? '', ago = (ms: number) => Date.now() - ms;
let w: Widget = readWidgets().find((x) => x.id === id) ?? clean({ id: id || 'own-0' })!, state: State | null = null, setup = false, removed = false, only: { name: string; items: string[] | null } | null = null;   // only: what a pressed number or bar holds
let tickets: Ticket[] | null = null, haveTickets = true, wrong = '', at = 0, drawn = '';
const git = new Map<string, Git>();

// ---- asked of the desk: what git says of each space, four at a time, and the tickets
const EVERY = () => (document.documentElement.classList.contains('low-power') ? 300000 : 60000);
const seen = () => !document.hidden && globalThis.innerWidth !== 0;   // a window put away has no width
async function read() {
  if (!state || !seen()) return; at = Date.now();
  if (w.source === 'changes') {
    const list = spacesOf(state, w.project).filter((x) => state!.machines.find((m) => m.id === x.machine)?.online !== false), known = new Set(state.spaces.map((x) => x.id)); for (const k of git.keys()) if (!known.has(k)) git.delete(k);
    const one = async () => { for (let x = list.shift(); x; x = list.shift()) { git.set(x.id, await fetch('/live/git', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'status', id: x.id, args: [] }) }).then((r) => r.json()).then((r) => (Array.isArray(r?.data?.files) ? r.data : /not a git (repo|folder)/i.test(String(r?.error)) ? 'nogit' : 'none')).catch(() => 'none')); paint(); } };
    await Promise.all([one(), one(), one(), one()]);
  }
  if (w.source === 'tickets') await askTickets();
  paint();
}
const askTickets = () => fetch('/live/tickets').then(async (r) => { haveTickets = r.status !== 404; const d = await r.json(); wrong = haveTickets ? String(d.error ?? '') : ''; if (Array.isArray(d.list)) tickets = d.list; }).catch(() => { if (w.source === 'tickets') wrong = 'The desk did not answer'; });
setInterval(() => { if (w.kind === 'clock') paint(); else if (ago(at) >= EVERY() && (w.source === 'changes' || w.source === 'tickets')) void read(); }, 1000);

// ---- set up: the owner's choices show at once in the window under them
function put(next: Partial<Widget>) {
  const was = w; w = clean({ ...w, ...next })!; only = null;
  send({ t: 'widget.set', widget: { ...w } }); paint(); if (w.source !== was.source || w.project !== was.project) void read();
}
const kinds = toggleBar('Template', 'k-', KINDS, w.kind, (kind) => put({ kind }));
const source = pill('wg-source', 'Shows', (v) => put({ source: v as Widget['source'], only: '', by: '' })), state_ = pill('wg-only', 'State', (v) => put({ only: v })), by = pill('wg-by', 'Bars', (v) => put({ by: v })), project = pill('wg-project', 'Project', (v) => put({ project: v }));
const bar = el('div', { class: 'tk-bar' }, kinds.el, source.el, project.el, state_.el, by.el, el('span', { class: 'wg-end' },
  el('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': 'wg-remove', onclick: () => remove(true) }, 'Remove'), el('button', { class: 'k-btn go sm', type: 'button', 'data-k': 'wg-done', onclick: () => { setup = false; paint(); } }, 'Done')));
function remove(yes: boolean) { removed = yes; setup = false; only = null; send({ t: 'widget.remove', on: yes }); paint(); body.querySelector<HTMLElement>('[data-k="wg-undo"]')?.focus({ preventScroll: true }); }
const back = el('div', { class: 'tk-bar' }), body = el('section', { class: 'wg' }); app.append(bar, back, body);
on('widget.setup', () => { if (removed) return; setup = !setup; paint(); if (setup && !tickets && haveTickets) void askTickets().then(paint);   // whether this desk has any is asked only here
  if (setup) kinds.el.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true }); });
document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.defaultPrevented || !(setup || only)) return; if (only) only = null; else setup = false; paint(); });

// ---- the templates
const MARK: Record<string, 'needs' | 'working' | 'idle' | 'done'> = { needs: 'needs', working: 'working', idle: 'idle', done: 'done' }, BAD = ['needs', 'unknown'], GOOD = ['working', 'online'];
function row(i: Item) {
  const kids = [w.source === 'agents' && (MARK[i.state] ? markEl(MARK[i.state]!, i.name) : el('span', { class: 'mark' })), el('span', { class: 'nm' }, i.name), i.note && el('span', { class: 'nt' }, i.note), el('span', { class: `st ${BAD.includes(i.state) ? 'bad' : GOOD.includes(i.state) ? 'good' : ''}` }, label(STATES[w.source], i.state))];
  return el('div', { class: 'tk-row' }, i.href ? el('a', { href: i.href, target: '_blank', rel: 'noreferrer', title: i.name, 'data-k': i.id }, ...kids) : el('button', { type: 'button', title: i.name, 'data-k': i.id, onclick: () => { if (i.go) send({ t: 'nav', kind: i.go[0], id: i.go[1] }); } }, ...kids));
}
const say = (text: string, bad = false) => el('p', { class: `tk-say${bad ? ' bad' : ''}`, role: bad ? 'alert' : null }, text);
const none = () => say(w.only ? `${label(SOURCES, w.source)} · ${label(STATES[w.source], w.only)}: none` : w.source === 'changes' ? 'No spaces' : `No ${label(SOURCES, w.source).toLowerCase()}`);
const open = (name: string, items: Item[] | null) => { only = { name, items: items && items.map((i) => i.id) }; paint(); };
function shows(all: Item[], l: Item[]): (Node | false)[] {
  if (only) { const ids = only.items; return (ids ? l.filter((i) => ids.includes(i.id)) : l).map(row); }
  if (w.kind === 'number') return [el('button', { class: 'wg-n', type: 'button', 'data-k': 'n', onclick: () => open(w.only ? label(STATES[w.source], w.only) : 'All', null) }, el('b', null, String(l.length)), el('span', null, w.only ? `${label(STATES[w.source], w.only)} · ${all.length} in all` : w.source === 'changes' ? 'spaces' : w.source))];
  if (w.kind === 'board') return [el('div', { class: 'wg-c' }, STATES[w.source].map(([k, name], n) => [name, l.filter((i) => i.state === k), n] as const).filter(([, c, n]) => c.length || (!w.only && n < (w.source === 'machines' ? 1 : 3))).map(([name, c]) => el('section', { 'aria-label': name }, el('h2', { class: 'cap' }, `${name} ${c.length}`), c.map(row))))];
  if (!l.length) return [none()];
  if (w.kind === 'list') return l.map(row);
  const b = bars(w, l), top = b.reduce((m, x) => Math.max(m, x.n), 1);
  return b.length ? [el('h2', { class: 'cap tk-say' }, UNIT[w.source]), ...b.map((x) => el('button', { class: 'wg-b', type: 'button', 'data-k': x.name, title: x.name, 'aria-label': `${x.name}: ${x.n} ${UNIT[w.source]}`, onclick: () => open(x.name, x.items) }, el('span', { class: 'nm' }, x.name), el('span', { class: 'tr' }, el('i', { style: `--v:${(x.n / top).toFixed(3)}` }), el('span', { class: 'v' }, String(x.n)))))] : [say(`No ${UNIT[w.source]}`)];
}

function paint() {
  if (!state) return;
  const now = new Date(), clock = w.kind === 'clock' ? [hhmm(now.getTime()),new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)] : null;
  const all = clock ? [] : itemsOf(w, state, tickets ?? [], git), l = kept(w, all), gone = !!w.project && !state.projects.some((p) => p.id === w.project);
  const left = w.source === 'changes' ? spacesOf(state, w.project).filter((x) => !git.has(x.id) && !all.some((i) => i.id === x.id)).length : w.source === 'tickets' && haveTickets && !tickets && !wrong ? 1 : 0;
  const sig = JSON.stringify([w, setup, removed, only, clock, all, gone, left, wrong, haveTickets, state.projects.map((p) => [p.id, p.title])]); if (sig === drawn) return; drawn = sig;   // the desk's state comes often: nothing moves under the pointer for nothing
  const key = (document.activeElement as HTMLElement | null)?.dataset?.k, top = body.scrollTop;
  bar.hidden = !setup; back.hidden = !only;
  if (setup) {
    kinds.set(w.kind);
    source.set(SOURCES.filter(([k]) => k !== 'tickets' || haveTickets || w.source === k), w.source); state_.set([['', 'All'], ...STATES[w.source]], w.only); by.set(BY[w.source], w.by);
    project.set([['', 'All projects'], ...projectsOf(state).map((p) => [p.id, p.title ?? p.id] as const)], w.project, w.project);
    source.el.hidden = state_.el.hidden = !!clock; project.el.hidden = !!clock || !scoped(w.source); by.el.hidden = w.kind !== 'chart' || BY[w.source].length < 2;
  }
  if (only) back.replaceChildren(el('button', { class: 'cb-i sm', style: 'margin-left:0', type: 'button', 'data-k': 'wg-back', 'aria-label': 'Back', onclick: () => { only = null; paint(); } }, bake('back', 1.6)), only.name);
  const no = gone ? say('This project is not on the desk any more', true) : w.source === 'tickets' && !haveTickets ? say('No ticket tool is set up on this desk', true) : null;
  body.replaceChildren(...(removed ? [el('div', { class: 'wg-n' }, el('span', null, 'Removed'), el('button', { class: 'k-btn sm', type: 'button', 'data-k': 'wg-undo', onclick: () => remove(false) }, 'Undo'))] : clock ? [el('div', { class: 'wg-n' }, el('b', null, clock[0]!), el('span', null, clock[1]!))] : no ? [no] : [wrong && w.source === 'tickets' && say(wrong, true), ...(left ? [say(w.source === 'changes' ? `Asking git: ${left} left` : 'Asking for the tickets')] : []), ...(left && !l.length ? [] : shows(all, l))]).filter((x): x is HTMLElement => x instanceof Node));
  document.title = titleOf(w, state.projects); body.scrollTop = top;
  if (key) [...document.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === key)?.focus({ preventScroll: true });
}
connect((s) => { const first = !state, n = state ? spacesOf(state, w.project).length : 0; state = s; paint(); if (first || (w.source === 'changes' && n !== spacesOf(s, w.project).length)) void read(); }, (ev) => { const m = ev.type === 'machine.load' && state?.machines.find((x) => x.id === ev.machine); if (m && ev.type === 'machine.load') { m.load = ev.load; paint(); } });
