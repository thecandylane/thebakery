// The phone's lists: the chats of all machines, the projects under their machines, one project, and Settings. Loaded when the first of them is opened (phone.ts, late).
import { answeredLine, askCard } from './agent-pane.ts';
import type { AskView } from './agent-run.ts';
import { bake } from './bake-icons.ts';
import { h, lineUp } from './el.ts';
import { bakerId, born } from './live.ts';
import { post } from './live-bridge.ts';
import { agentsScreen } from './phone-agents.ts';
import { iconEl, WORDS } from './marks.ts';
import { others, remove, termsHere } from './phone-doors.ts';
import { byMachine, chats, failLine, inbox, PLACES } from './phone-order.ts';
import type { Chat, Place } from './phone-order.ts';
import { button, icon, parts, sayRow } from './phone-parts.ts';
import type { Screen, Ui } from './phone-parts.ts';
import { answerAgent, getState, runOf } from './store.ts';
import { HOME } from './types.ts';
import type { State } from './types.ts';
import { ago } from './units.ts';

// ---- a chat's row, and its card in Needs You
function row(c: Chat, now: number, ui: Ui): HTMLElement {
  const age = c.at ? ago(c.at, now) : '', sub = sayRow(c);
  return button(`ph-row${c.away ? ' away' : ''}`, { 'data-chat': c.id, 'aria-label': [c.title, WORDS[c.mark], sub.replaceAll(' · ', ', '), age].filter(Boolean).join(', ') }, () => ui.go({ chat: c.id }),
    iconEl(c.runtime, c.mark), h('span', { class: 't' }, h('b', {}, c.title), h('small', {}, sub)), h('span', { class: 'w' }, age));
}
// One that takes a single press is answered here, with the desk's own card; words of the owner's, several parts and a plan to read need the chat.
const quick = (a: AskView): boolean => (a.questions ? a.questions.length === 1 && !a.questions[0]!.many && !a.questions[0]!.text && !!a.questions[0]!.options.length : a.kind === 'question' ? !!a.options?.length : a.kind !== 'plan');
const failed = new Map<string, string>();   // why an answer did not go, by chat
function answer(id: string, ui: Ui): HTMLElement | null {
  const a = runOf(id)?.asks[0];
  if (!a) return null;
  if (!quick(a)) return button('ph-open', { 'data-k': 'open', 'aria-label': `${a.title}. Open the chat` }, () => ui.go({ chat: id }), h('span', {}, a.questions && a.questions.length > 1 ? `${a.questions.length} questions` : a.title), h('b', { class: 'k-btn' }, 'Open'));
  const card = askCard(a, (ask, decision, text) => { failed.delete(id); void answerAgent(id, ask.ask, decision, text).then((r) => { if (!r.ok) { failed.set(id, String(r.error ?? 'It did not go')); ui.later(); } }); });
  return card;
}

// ---- chats in their four places: all of them, and one project's
let words = '', searching = false, idleOpen = false;
const TITLE: Record<Place, string> = { needs: 'Needs You', done: 'Done', working: 'Working', idle: 'Idle' };
// Idle shows its newest few and says how many more there are; open: all of them; flip: what that line does. Without flip all stand there.
const IDLE_FIRST = 8;
function sections(s: State, keep: ReturnType<typeof parts>, got: Record<Place, Chat[]>, open: boolean, flip: (() => void) | undefined, ui: Ui, said = ''): HTMLElement[] {
  const now = Date.now(), out: HTMLElement[] = [];
  for (const p of PLACES) {
    const all = got[p], more = p === 'idle' && flip ? all.length - IDLE_FIRST : 0, l = more > 0 && !open ? all.slice(0, IDLE_FIRST) : all;
    if (!all.length) continue;
    if (TITLE[p] !== said) out.push(keep.of(`h:${p}`, '', () => h('h2', { class: `ph-gh ${p}` }, TITLE[p])));
    const card = keep.of(`c:${p}`, '', () => h('div', { class: `ph-card ${p}` }));
    const rows = l.map((c) => {
      const r = keep.of(`r:${c.id}`, JSON.stringify([c.title, c.mark, sayRow(c), c.at ? ago(c.at, now) : '', c.runtime, failed.get(c.id) ?? '']), () => row(c, now, ui));
      const stuck = failLine(c.title, failed.get(c.id)) ? h('div', { class: 'cerr', role: 'alert', 'data-flow-fail': c.id }, failLine(c.title, failed.get(c.id))) : null;
      if (p !== 'needs') return stuck ? h('div', {}, r, stuck) : r;
      const asks = c.asking.map((id) => runOf(id)?.asks[0]), of = c.asking.map((id) => s.threads.find((t) => t.id === id)?.title ?? '');
      return keep.of(`n:${c.id}`, JSON.stringify([r.getAttribute('aria-label'), asks, of, c.asking.map((id) => [failed.get(id), runOf(id)?.wrote])]), () => h('div', { class: 'ph-need' }, r,
        ...c.asking.flatMap((id, i) => {
          const a = answer(id, ui), wrote = runOf(id)?.wrote, line = failLine(of[i] || c.title, failed.get(id)), fail = line ? h('div', { class: 'cerr', role: 'alert' }, line) : null;
          return [...(a ? [...(id === c.id ? [] : [h('small', { class: 'ph-who' }, of[i]!)]), a, ...(wrote ? [h('div', { class: 'wrote' }, wrote)] : [])] : []), ...(fail ? [fail] : [])];
        })));
    });
    if (more > 0) rows.push(keep.of('more', `${more}|${open}`, () => button('ph-more', { 'aria-expanded': String(open), 'data-k': 'idle' }, flip!, open ? 'Show less' : `Show ${more} more`)));
    lineUp(card, rows);
    out.push(card);
  }
  return out;
}
const none = (keep: ReturnType<typeof parts>, text: string) => keep.of('none', text, () => h('p', { class: 'ph-none' }, text));
const off = new Set<string>();   // quiet lines closed here
// The chats of all machines, those that need the owner or work, or those whose new pictures wait. what: which of them.
export type What = 'all' | 'needs' | 'working' | 'pics';
const HEAD: Record<What, string> = { all: 'All chats', needs: TITLE.needs, working: TITLE.working, pics: 'Pictures' };
export function listScreen(ui: Ui, what: What): Screen {
  const keep = parts(), body = h('div', { class: 'ph-body' });
  const field = h('input', { class: 'k-find ph-find', type: 'search', 'aria-label': 'Search', placeholder: 'Search', enterkeyhint: 'search', autocomplete: 'off' });
  const find = icon('find', 'Search', () => { searching = !searching; if (!searching) words = field.value = ''; draw(getState()); if (searching) field.focus(); });
  const all = what === 'all', el = h('div', { class: 'ph-page' }, ui.head(HEAD[what], '', all ? find : ui.plus()), ...(all ? [field] : []), body);
  field.value = words;
  field.addEventListener('input', () => { words = field.value; draw(getState()); });
  function draw(s: State) {
    field.hidden = !searching; find.setAttribute('aria-expanded', String(searching));
    const l = chats(s, born, bakerId()).filter((c) => all || (what === 'pics' ? c.pics : c.place === what));
    const out = sections(s, keep, inbox(l, all ? words : ''), what === 'pics' || idleOpen || (all && !!words.trim()), () => { idleOpen = !idleOpen; draw(getState()); }, ui, HEAD[what]);   // the head says it already
    // what another chat answered: under what waits, without buttons, for ten minutes
    const quiet = all || what === 'needs' ? (s.answered ?? []).filter((a) => !off.has(a.id)) : [];
    if (quiet.length) {
      const i = out.findLastIndex((e) => e.classList.contains('needs')), card = keep.of('quiet', JSON.stringify(quiet), () => h('div', { class: 'ph-card' }, ...quiet.map((a) => h('div', { class: 'ph-quiet' }, answeredLine(a, (chat) => ui.go({ chat })), button('k-x', { 'aria-label': 'Close' }, () => { off.add(a.id); draw(getState()); void post('answered', { id: a.id }); }, '×')))));
      if (i >= 0) out.splice(i + 1, 0, card); else out.unshift(...(all ? [keep.of('h:needs', '', () => h('h2', { class: 'ph-gh needs' }, TITLE.needs))] : []), card);
    }
    lineUp(body, out.length ? out : [none(keep, all && words.trim() ? 'Nothing found' : what === 'needs' ? 'Nothing needs you' : what === 'pics' ? 'No new pictures' : 'No chats')]);
    keep.end();
  }
  return { el, draw };
}

// ---- every agent and what it holds (phone-agents.ts); its answers are the same cards
export const agents = (ui: Ui): Screen => agentsScreen({ keep: parts(), head: ui.head, openChat: (chat) => ui.go({ chat }), answer: (id) => answer(id, ui), icon, button, mark: iconEl, failed, runOf });

// ---- Projects, under their machines
// Notifications: globalThis.phonePush, set by client/phone-push.ts only where a phone can show them (the Home Screen app, not Safari). Without it there is no switch.
interface Push { on(): Promise<boolean>; set(on: boolean): Promise<string>; added?(tag: string): Promise<string>; removed?(tag: string): Promise<void> }   // set: '' or why not
function notifications(): HTMLElement | null {
  const push_ = push();
  if (!push_) return null;
  const err = h('div', { class: 'cerr', role: 'alert', hidden: '' }), knob = h('span', { class: 'k-sw', 'aria-hidden': 'true', 'aria-checked': 'false' });
  let on = false, busy = true;
  const fail = (why: string) => { err.hidden = !why; err.textContent = why; };
  const b = button('ph-pj', { role: 'switch', 'aria-checked': 'false', 'data-k': 'notify' }, () => {
    if (busy) return;
    busy = true; fail('');
    // asked in the press itself: iOS shows its own question only then
    void push_.set(!on).then(fail, () => fail('It did not change')).then(read);
  }, h('b', {}, 'Notifications'), knob);
  const read = () => push_.on().then((v) => { on = v; b.setAttribute('aria-checked', String(v)); knob.setAttribute('aria-checked', String(v)); }, () => fail('Not available')).then(() => { busy = false; });
  void read();
  return h('div', { class: 'ph-card ph-set' }, b, err);
}
const push = () => (globalThis as { phonePush?: Push }).phonePush;
export function projectsScreen(ui: Ui): Screen {
  const keep = parts(), body = h('div', { class: 'ph-body' }), el = h('div', { class: 'ph-page' }, ui.head('Projects', '', ui.plus()), body);
  function draw(s: State) {
    const out: HTMLElement[] = [];
    for (const m of byMachine(s, chats(s, born, bakerId()), bakerId())) {
      out.push(keep.of(`m:${m.id}`, `${m.title}|${m.online}|${m.note}`, () => h('h2', { class: 'ph-mq', 'aria-label': [m.title, m.online ? 'online' : '', m.note || (m.online ? '' : 'offline')].filter(Boolean).join(', ') }, h('i', { class: `dot${m.online ? '' : ' off'}`, 'aria-hidden': 'true' }), m.title, ...(m.note ? [h('small', {}, m.note)] : []))));
      if (!m.projects.length) { out.push(keep.of(`e:${m.id}`, '', () => h('p', { class: 'ph-empty' }, 'No projects'))); continue; }
      const card = keep.of(`c:${m.id}`, String(m.online), () => h('div', { class: `ph-card${m.online ? '' : ' away'}` }));
      lineUp(card, m.projects.map((p) => {
        const said = p.needs ? `${p.needs} need${p.needs === 1 ? 's' : ''} you` : p.chats ? `${p.chats} chat${p.chats === 1 ? '' : 's'}` : 'no chats';
        return keep.of(`p:${p.id}`, JSON.stringify([p.title, p.color, said]), () => button('ph-pj', { 'data-project': p.id, 'aria-label': `${p.title}, ${said}`, style: `--pc:var(--${p.color})` }, () => ui.go({ project: p.id }),
          h('i', { class: 'pen', 'aria-hidden': 'true' }), h('b', {}, p.title), h('small', {}, `${said} ›`)));
      }));
      out.push(card);
    }
    lineUp(body, out);
    keep.end();
  }
  return { el, draw };
}
// One project: a new chat in it, its chats, and its spaces (a space opens its changes).
export function projectScreen(ui: Ui, id: string): Screen {
  const keep = parts(), body = h('div', { class: 'ph-body' }), top = h('div', {}), el = h('div', { class: 'ph-page' }, top, body);
  function draw(s: State) {
    const p = s.projects.find((x) => x.id === id);
    if (!p) return;
    const main = s.spaces.find((x) => x.id === `${id}-main`), m = s.machines.find((x) => x.id === (main?.machine ?? p.machine ?? HOME));
    const title = p.title ?? p.id, at_ = `${m?.title ?? ''}${m?.online === false ? ` · ${m.note ?? 'offline'}` : ''}`;
    lineUp(top, [keep.of('head', `${title}|${at_}`, () => ui.head(title, at_))]);
    const out: HTMLElement[] = [keep.of('new', '', () => h('div', { class: 'ph-card' }, button('ph-pj', { 'data-k': 'new' }, () => ui.go({ make: id }), bake('plus', 2), h('b', {}, 'New chat'))))];
    const mine = chats(s, born, bakerId()).filter((c) => c.projectId === id);
    out.push(...(mine.length ? sections(s, keep, inbox(mine), true, undefined, ui) : [none(keep, 'No chats')]));
    const spaces = s.spaces.filter((x) => x.project === id && x.path);
    if (spaces.length) {
      const card = keep.of('spaces', '', () => h('div', { class: 'ph-card' }));
      const may = termsHere();   // terminals: in a space of the machine this page comes from, and only there
      lineUp(card, spaces.flatMap((sp) => [...(may && sp.machine === HOME ? [keep.of(`t:${sp.id}`, `${sp.title}|${may}`, () => (may === 'on'
        ? button('ph-pj', { 'data-terms': sp.id, 'aria-label': `${sp.title}, terminals` }, () => ui.go({ terms: sp.id }), bake('term', 2), h('b', {}, sp.title), h('small', {}, 'Terminals ›'))
        : h('div', { class: 'ph-pj off', 'data-terms': sp.id }, bake('term', 2), h('b', {}, 'Terminals'), h('small', {}, 'Turn on at the Mac'))))] : []), keep.of(`s:${sp.id}`, `${sp.title}|${sp.branch}`, () => button('ph-pj', { 'data-space': sp.id, 'aria-label': `${sp.title}, changes` }, () => ui.go({ changes: sp.id }),
        bake('branch', 2), h('b', {}, sp.title), h('small', {}, 'Changes ›')))]));
      out.push(keep.of('h:spaces', '', () => h('h2', { class: 'ph-gh' }, 'Spaces')), card);
    }
    lineUp(body, out);
    keep.end();
  }
  return { el, draw };
}

// ---- Settings: the other machines of this phone, and its notifications
export function settingsScreen(ui: Ui): Screen {
  let asked = '';   // Remove is pressed twice
  const keep = parts(), body = h('div', { class: 'ph-body' }), el = h('div', { class: 'ph-page' }, ui.head('Settings', ''), body), notify = notifications();
  function draw() {
    const out: HTMLElement[] = [];
    const mine = others();
    out.push(keep.of('doors', JSON.stringify([mine, asked]), () => h('div', { class: 'ph-card ph-set' },
      ...mine.map((o) => h('div', { class: 'ph-pj', 'data-door': o.tag }, h('b', {}, o.title), ...(o.out ? [button('k-btn go', { 'data-k': 'door-again', 'aria-label': `Add ${o.title} again` }, () => ui.go({ door: o.tag }), 'Add again')] : []),
        asked === o.tag ? button('k-btn stop', { 'data-k': 'door-sure' }, () => { asked = ''; void push()?.removed?.(o.tag); void remove(o.tag).then(ui.later); ui.later(); }, 'Remove?') : button('k-btn ghost', { 'data-k': 'door-remove', 'aria-label': `Remove ${o.title}` }, () => { asked = o.tag; ui.later(); setTimeout(() => { if (asked === o.tag) { asked = ''; ui.later(); } }, 5000); }, 'Remove'))),
      button('ph-pj', { 'data-k': 'door' }, () => ui.go({ door: '' }), bake('plus', 2), h('b', {}, 'Add machine')))));
    if (notify) out.push(notify);
    lineUp(body, out);
    keep.end();
  }
  return { el, draw };
}
