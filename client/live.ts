// Live data for the desk. When the server behind the page answers /live/state (desk.ts), the demo state goes and Paseo's projects, agents and
// waiting permissions take its place, through the same window.bakery bridge the app's preload gives. The demo desk is only for a server that has
// no live data (serve.ts, a test); while Paseo is down its server starts it, the page says so and
// waits, and never shows made-up work.
import { addOlder, clearRun, getState, loadAgents, setAnswered, setFlows, setLoad, setMachines, setOpens, setPhones, setSidebar, together } from './store.ts';
import { HOME } from './types.ts';
import type { Flows, Machine, Role } from './types.ts';
import { registry } from './registry.ts';
import type { Where } from './actions.ts';
import type { AskView, Feature, Queue, Sub } from './agent-run.ts';
import { setFences } from './fence.ts';
import { appName, inApp } from './web-pane.ts';
import { onPhone } from './el.ts';
import { typing } from './unsent.ts';
import { deskLine, git, post, terminals } from './live-bridge.ts';
import type { Res } from './live-bridge.ts';
import { chatEvents, newFeed, olderEvents } from './paseo-chat.ts';
import { lowPower } from './still.ts';
import { inFront } from './in-front.ts';
import type { Entry, Feed } from './paseo-chat.ts';

type Ask = Omit<AskView, 'ask' | 'seq'> & { id: string };
interface Chat { compact?: boolean; compactAt?: number; rules?: number; v: string; epoch: string; cwd: string; working: boolean; failed?: boolean; asks: Ask[]; mode: string; model: string; effort: string; features: Feature[]; rewind?: string[]; entries: Entry[]; queue?: Queue; subs?: Sub[]; usage: Record<string, number> | null; wait?: string; since?: number; tokens?: number; wrote?: string; price?: { line: string; tip: string } | null; goon?: { on: boolean; said: string; id?: string } | null; hasOlder?: boolean }
interface LiveAgent { id: string; title: string; project: string; machine?: string; cwd: string; runtime: string; model: string; working: boolean; failed?: boolean; made: number; asks: Ask[]; wrote?: string; lead?: string; run?: string; notSaved?: boolean; attention?: { reason: 'finished' | 'error' | 'permission'; at: string }; subs?: Sub[]; fence?: string }
interface Live { hello?: boolean; line?: true; made?: string; apps?: number; opens?: { id: string; chat: string; doc: string; at?: import('./paper-place.ts').Place; sheet?: true; data?: true; board?: true; slide?: true; model?: true; design?: true; pics?: true; more?: true; test?: true }[]; answered?: { id: string; chat: string; line: string; by?: string; name?: string; at: number }[]; phones?: { id: string; name: string; made: number }[]; retire?: 'off' | '2h' | '1d'; sidebar?: import('./sidebar-order.ts').SidebarOrder; flows?: Flows; pid?: number; baker?: string; bakers?: string[]; tickets?: boolean; load: number; machines?: { id: string; title: string; kind: string; online: boolean; silent?: boolean; note?: string; takes?: boolean }[]; projects: { id: string; path: string; color: string; title?: string; machine?: string }[]; agents: LiveAgent[] }

const EVERY = 4000, CHAT = 1000;
// The vessel of a machine, by what its engine found it to be. This one is the carrier.
const ROLE: Record<string, Role> = { laptop: 'tug', mini: 'tug', desktop: 'tug', workstation: 'island', server: 'rig', cloud: 'rig', container: 'sub', board: 'sub' };
const fleet = (d: Live): Machine[] => (d.machines ?? [{ id: HOME, title: 'This Mac', kind: 'laptop', online: true }]).map((m) => ({ id: m.id, title: m.title, kind: 'node', role: m.id === HOME ? 'carrier' : ROLE[m.kind] ?? 'island', ...(m.online ? {} : { online: false }), ...(m.note ? { note: m.note } : {}), ...(m.takes ? { takes: true } : {}), ...(m.id === HOME ? { load: d.load } : {}) }));

let baker = '';   // the Baker's agent, once the server said which
export const bakerId = (): string => baker;
// all: every chat in the Baker's folder, so the folder is known also when the Baker itself is put away
export const setBaker = (id: unknown, all?: string[]): void => { baker = typeof id === 'string' ? id : ''; const s = getState(); s.baker = baker; if (Array.isArray(all)) s.bakers = all; };
export const blank = new Set<string>();   // agents made here that nobody wrote to yet: New agent gives one of these again, and closing it puts it away
export const born = new Map<string, number>();   // when each agent was made, in ms: the list puts the newest on top
export const ruleCounts = new Map<string, number>();   // the owner's rules of each chat that has some: the Rules row of its menu
// What stands over the page while Paseo or the desk's server does not answer.
let shade: HTMLElement | null = null, slow: ReturnType<typeof setTimeout> | undefined;
function down(on: boolean, keyless = false, lost = false): void {   // keyless: the server is there and wants the key only the app has (desk/door.ts). lost: nothing answered at all
  if (!on) { clearTimeout(slow); shade?.remove(); shade = null; return; }
  const why = keyless ? 'door' : lost && onPhone() ? 'net' : 'paseo';
  if (shade?.dataset.why === why) return;
  clearTimeout(slow); shade?.remove();
  const b = document.createElement('button'), p = document.createElement('b');
  b.hidden = true; if (keyless) p.textContent = inApp() ? `Reopen ${appName()}` : 'Open The Bakery'; else if (why === 'net') p.textContent = 'No connection'; else { p.textContent = 'Starting Paseo'; slow = setTimeout(() => { p.textContent = 'Paseo did not start'; b.hidden = onPhone(); }, 45000); }   // the server starts it (server.ts wake); a phone cannot open it on the Mac
  b.textContent = 'Open Paseo'; b.className = 'k-btn'; b.type = 'button';
  b.addEventListener('click', () => { void post('paseo', {}).then((r) => { if (!r.ok) p.textContent = r.error ?? 'Paseo did not open'; }); });
  shade = document.createElement('div'); shade.className = 'no-paseo'; shade.dataset.why = why; shade.setAttribute('role', 'alert'); shade.append(p, b); document.body.append(shade);
}
export async function goLive(): Promise<void> {
  const phone = onPhone();   // its calls go through phone-doors.ts
  const old = (yes: boolean) => { if (phone) document.documentElement.classList.toggle('phone-old', yes); };
  const alive = (d: Live): Live => { const agents = d.agents.filter((a) => Date.now() - (gone.get(a.id) ?? 0) > 10000); return agents.length === d.agents.length ? d : { ...d, agents }; };   // a copy: the next change is laid over the whole list
  let cached = false, reading: Promise<Live> | undefined;
  let shutOut = false;
  const shown = new Map<string, number>();   // the chats that stand in a pane; the desk is told, so it puts none of them away
  const read = async (): Promise<Live> => {
    const r = await fetch('/live/state', shown.size ? { headers: { 'X-Open': [...shown.keys()].join(',') } } : {});
    shutOut = r.status === 403; if (!r.ok) throw new Error(String(r.status));
    cached = (r as { old?: boolean }).old === true;
    return alive(await r.json());
  };
  const get = (): Promise<Live> => !phone ? read() : (reading ??= read().finally(() => { reading = undefined; }));
  const gone = new Map<string, number>();   // agents being archived here, or a moment ago: an answer that was on its way still lists them
  let now: Live, lost = false;
  for (;;) {
    try { now = await get(); break; } catch (e) { if (typeof EventSource !== 'function' || /^404$/.test((e as Error).message)) return; lost = e instanceof TypeError; }   // no live data here, or no browser
    down(true, shutOut, lost); await new Promise((r) => setTimeout(r, 2000));
  }
  // A machine that has not answered yet gets one second, here only: a tab of an agent nobody knows would be taken off the saved layout.
  for (let i = 0; !phone && i < 4 && now.machines?.some((m) => m.silent); i++) { await new Promise((r) => setTimeout(r, 250)); try { now = await get(); } catch { break; } }
  down(false); old(cached); setBaker(now.baker, now.bakers);
  if (phone && now.hello) void import('./first-phone.ts').then((m) => m.hello(), () => {});   // the first phone of a new Bakery, once

  const s = getState();
  s.demo = false; s.current = ''; s.machine = ''; s.scope = { project: 'all', space: '' };
  for (const list of [s.projects, s.spaces, s.threads, s.approvals]) list.length = 0;
  s.made = now.made; s.sidebar = now.sidebar; s.retire = now.retire; s.machines = fleet(now); s.flows = now.flows; s.phones = now.phones; s.line = now.line; s.answered = now.answered; s.opens = now.opens;
  for (const r of registry) { if (['sonar', 'bomb'].includes(r.id)) r.start = 'closed'; if (r.id === 'mods' || r.id === 'map') r.start = 'closed'; if (r.id === 'jobs') r.start = 'open'; if (r.id === 'machines') Object.assign(r, { title: 'This Mac', x: 1026, w: 380, h: 560 }); if (r.id === 'terminal' && typeof EventSource === 'function') r.kind = 'term'; }   // nothing live to show, or a toy; the terminal is a real shell

  { const i = registry.findIndex((r) => r.id === 'today'); if (i >= 0) { if (now.tickets) registry[i]!.start = 'open'; else registry.splice(i, 1); } }   // no Jira tool, no window

  // Paseo tells states; the store folds events. Each agent gets the events that lead from its last state to this one.
  const logs = new Map<string, { t: string; id: string; seq: number; [k: string]: unknown }[]>(), was = new Map<string, { working: boolean; failed: boolean; asks: Map<string, string> }>();
  const heard: ((e: unknown) => void)[] = [], moved: (() => void)[] = [];
  let batch: unknown[] | null = null;   // what one read of a chat says is told in one go: the pane draws once, not once for each of a thousand lines
  const say = (id: string, e: { t: string; [k: string]: unknown }) => { const l = logs.get(id)!, ev = { ...e, id, seq: l.length + 1 }; l.push(ev); if (batch) batch.push(ev); else for (const fn of heard) fn(ev); };
  const turn = (id: string, working: boolean, asks: Ask[], failed = false) => {
    const p = was.get(id)!, next = new Map(asks.map((q) => [q.id, JSON.stringify(q)]));
    if (working && !p.working) say(id, { t: 'agent.turn', state: 'working' });   // a turn that starts clears an old failure
    if (failed && !p.failed) say(id, { t: 'agent.error', where: 'agent', message: '' });
    if (p.working && !working) say(id, { t: 'agent.turn', state: 'idle' });
    for (const [q, sig] of p.asks) if (next.get(q) !== sig) say(id, { t: 'agent.asked', ask: q });
    for (const q of asks) if (p.asks.get(q.id) !== next.get(q.id)) say(id, { ...q, t: 'agent.ask', ask: q.id });
    was.set(id, { working, failed, asks: next });
  };

  const told = new Map<string, string>();   // what was said of each agent's subagents
  const tellSubs = (id: string, list: Sub[] = []) => { const sig = JSON.stringify(list); if (sig !== (told.get(id) ?? '[]')) { told.set(id, sig); say(id, { t: 'agent.subs', list }); } };

  const noted = new Map<string, string>(), tellWrote = (id: string, line = '') => { if (line !== (noted.get(id) ?? '')) { noted.set(id, line); say(id, { t: 'agent.wrote', line }); } };

  // The chats on screen: each is read every second, and only what is new in it is told. What it says of its agent is fresher than the list, so the list keeps quiet about that one.
  // first, last: where the rows it has begin and end. hasOlder: there are some before them.
  type Heard = Feed & { v: string; cfg: string; usage: string; queue: string; price: string; goon: string; first?: number; last?: number; held?: number; hasOlder?: boolean; since?: number; tokens?: number };
  const busy = new Set<string>(), heardAt = new Map<string, number>(), feeds = new Map<string, Heard>();
  const pull = async (id: string) => {
    if (!shown.has(id) || !logs.has(id) || busy.has(id) || document.hidden) return;   // hidden: only the board is read, and it tells working, asks and failed
    busy.add(id);
    const f: Heard = feeds.get(id) ?? { ...newFeed(), v: '', cfg: '', usage: '', queue: '', price: '', goon: '' };
    feeds.set(id, f);
    try {
      const r = await fetch(`/live/chat?id=${encodeURIComponent(id)}&v=${encodeURIComponent(f.v)}${phone ? '&n=30' : ''}`);
      if (r.status === 204) { heardAt.set(id, Date.now()); return; }
      if (!r.ok || !logs.has(id)) return;
      const c: Chat = await r.json(), cfg = JSON.stringify([c.mode, c.model, c.effort, c.features]), usage = JSON.stringify(c.usage);
      // Read anew: Paseo wrote the chat anew, or more was said since the last read than one read holds.
      const from = c.entries[0]?.at ?? 0, anew = f.epoch !== c.epoch || from > (f.last ?? Infinity);
      if (anew) { if (f.epoch) { f.seen.clear(); clearRun(id); } f.last = undefined; }
      if (f.last === undefined) { f.first = from; f.hasOlder = c.hasOlder; f.held = 0; }
      f.held = (f.held ?? 0) + c.entries.filter((e) => e.at > (f.last ?? -1)).length;
      f.last = c.entries.at(-1)?.at ?? f.last;
      f.epoch = c.epoch; f.v = c.v; heardAt.set(id, Date.now()); batch = [];
      if (cfg !== f.cfg) { f.cfg = cfg; say(id, { t: 'agent.started', mode: c.mode, model: c.model, effort: c.effort, features: c.features, rewind: c.rewind ?? [] }); }
      const queue = JSON.stringify(c.queue ?? null); if (queue !== f.queue) { f.queue = queue; say(id, { t: 'agent.queue', queue: c.queue }); }
      tellSubs(id, c.subs);
      if (c.working) turn(id, true, [], false);   // a turn that starts wipes an old failure, so it is told before the chat
      for (const e of chatEvents(f, c.entries, c.working, c.cwd, Object.fromEntries(now.agents.map((a) => [a.id, a.title])))) say(id, e);
      if (c.usage && usage !== f.usage) { f.usage = usage; say(id, { t: 'agent.usage', ...c.usage }); }
      const price = JSON.stringify(c.price ?? null); if (price !== f.price) { f.price = price; say(id, { t: 'agent.price', price: c.price }); }
      const goon = JSON.stringify(c.goon ?? null); if (goon !== f.goon) { f.goon = goon; say(id, { t: 'agent.goon', goon: c.goon }); }
      turn(id, c.working, c.asks, !!c.failed);
      tellWrote(id, c.wrote);
      ruleCounts.set(id, c.rules ?? 0); say(id, { t: 'agent.compactable', can: c.compact === true, at: c.compactAt });
      say(id, { t: 'agent.wait', text: c.wait ?? '' });
      // The desk tells how long it has been at it, so the clocks of two machines are never compared. The way here is not always as long: a second more or less is the same start.
      const since = c.since === undefined ? undefined : Date.now() - c.since;
      if ((since === undefined) !== (f.since === undefined) || Math.abs((since ?? 0) - (f.since ?? 0)) > 1500 || c.tokens !== f.tokens) { f.since = since; f.tokens = c.tokens; say(id, { t: 'agent.since', since, tokens: c.tokens }); }
    } catch { /* the chat stays as it was; the next read tries again */ } finally { busy.delete(id); const l = batch; batch = null; if (l?.length) for (const fn of heard) { try { fn(l); } catch (e) { console.error(e); } } }
  };
  // Low power (still.ts): a chat that is not on the screen is left to the list, and one that does not work is read every 5 seconds; one that works,
  // was just written to, or comes back on the screen, still at once and each second.
  const IDLE = 5000, quick = new Map<string, number>(), seen = new Set<string>();
  const onScreen = (id: string) => [...document.querySelectorAll(`.apane[data-thread="${id.replace(/["\\]/g, '\\$&')}"]`)].some((e) => (e as HTMLElement).checkVisibility?.() ?? true);
  const due = (id: string): boolean => {
    if (!phone && !lowPower()) return true;
    if (!onScreen(id)) { seen.delete(id); return false; }
    const back = !seen.has(id); seen.add(id);
    return back || !!was.get(id)?.working || (quick.get(id) ?? 0) > Date.now() || Date.now() - (heardAt.get(id) ?? 0) >= IDLE;
  };
  const soon = async (id: string, p: Promise<Res>): Promise<Res> => { quick.set(id, Date.now() + 15000); const r = await p; void pull(id); return r; };   // what was done shows at once
  const take = (d: Live) => together(() => {
    setFences(d.agents);
    for (const a of d.agents) {
      born.set(a.id, a.made);
      if ((a as { rules?: number }).rules) ruleCounts.set(a.id, (a as { rules?: number }).rules!); else ruleCounts.delete(a.id);
      if (!logs.has(a.id)) { logs.set(a.id, []); was.set(a.id, { working: false, failed: false, asks: new Map() }); say(a.id, { t: 'agent.started', model: a.model }); }
      if (!shown.has(a.id) || Date.now() - (heardAt.get(a.id) ?? 0) > 2 * EVERY) { tellSubs(a.id, a.subs); turn(a.id, a.working, a.asks, !!a.failed); tellWrote(a.id, a.wrote); }
      else if (a.working && !was.get(a.id)?.working && lowPower() && onScreen(a.id)) void pull(a.id);   // a chat read seldom starts to work: read it now
    }
  });
  take(now);
  // What the desk says now comes onto the page, whoever asked. A project that is new to the page is told at once: a chat has no place before its project is there.
  const takeIn = (next: Live) => { const on = (d: Live) => d.projects.map((p) => p.id).join(), moves = on(next) !== on(now); now = next; take(next); if (moves) for (const fn of moved) fn(); };

  // The space an agent works in: the worktree of its project that holds its folder.
  const spaceOf = (a: LiveAgent) => getState().spaces.filter((x) => x.project === a.project && x.path && (a.cwd === x.path || a.cwd.startsWith(x.path + '/'))).sort((x, y) => y.path!.length - x.path!.length)[0]?.id ?? '';
  const ids = (d: Live) => JSON.stringify([d.projects.map((p) => p.id), d.agents.map((a) => [a.id, a.title, a.project, a.runtime, a.lead, a.run, spaceOf(a), a.attention?.reason ?? '', a.attention?.at ?? '', a.failed ? 1 : 0, a.notSaved ? 1 : 0])]);
  let known = '', missed = 0;
  const first = now.pid;
  let refreshing = false;
  const refresh = async () => {
    if (phone && (document.hidden || refreshing)) return;
    refreshing = true;
    // Hidden or behind other windows: still read the board, so a chat that needs the owner can sound. Low power only slows the chats on screen.
    let next: Live;
    try { next = await get(); } catch (e) { old(true); if (++missed > 2) down(true, shutOut, e instanceof TypeError); return; } finally { refreshing = false; }   // one miss is nothing; after that what is shown is old, and the page says so
    missed = cached ? missed + 1 : 0; if (missed > 2) down(true, false, true); else down(false); old(cached); setBaker(next.baker, next.bakers);   // cached: a phone that got no answer, with what it kept
    if (!phone && next.pid !== first && !typing()) { location.reload(); return; }   // another server, so maybe another page; words not sent yet are kept (unsent.ts), and it waits while the owner writes
    if (phone && next === now) return;
    const id = ids(next);
    const news = next.apps !== now.apps; if (news) setTimeout(() => document.dispatchEvent(new Event('desk-apps')));   // a chat changed an app it makes
    getState().made = next.made; setSidebar(next.sidebar); getState().retire = next.retire; takeIn(next); setMachines(fleet(next)); setLoad(HOME, next.load); setFlows(next.flows); setPhones(next.phones); setAnswered(next.answered); setOpens(next.opens);
    if (id !== known) { known = id; void loadAgents(); }
  };
  const runtimes = async (machine = HOME): Promise<Res> => { try { const r = await fetch(`/live/kinds${machine === HOME ? '' : `?machine=${encodeURIComponent(machine)}`}`); return { ok: r.ok, data: await r.json() }; } catch { return { ok: false, data: [] }; } };
  // A new agent. With no program named it is Claude, or the first there is; the chat bar changes that. text: its first message.
  const create = async (o: { project: string; space?: string; runtime?: string; mode?: string; title?: string; text?: string }): Promise<Res> => {
    const got = o.runtime ? [] : (await runtimes(now.projects.find((p) => p.id === o.project)?.machine)).data, kinds: { runtime: string }[] = Array.isArray(got) ? got : [];   // a machine that did not answer has none
    const r = await post('start', { ...o, runtime: o.runtime ?? (kinds.find((k) => k.runtime === 'claude') ?? kinds[0])?.runtime });
    if (!r.ok || !r.data?.id) return { ok: false, error: r.error ?? 'It did not start' };
    if (!o.title && !o.text) blank.add(r.data.id);
    await find(r.data.id);
    return r;
  };
  // One from the archive comes back with its chat.
  const restore = async (id: string): Promise<Res> => {
    gone.delete(id); const r = await post('unarchive', { id });
    if (r.ok) await find(id);
    return r;
  };
  const find = async (id: string) => { for (let i = 0; i < 10 && !now.agents.some((a) => a.id === id); i++) { try { takeIn(await get()); } catch { /* once more */ } } await loadAgents(); };   // an agent made elsewhere is on the list now
  const discard = async (id: string): Promise<void> => { blank.delete(id); await post('archive', { id, blank: true }); void refresh(); };   // only while nobody wrote to it: the server looks

  const put = async (act: string, b: object): Promise<Res> => { const r = await post(act, b); if (r.ok && r.data) await refresh(); return r; };   // a project comes onto the list
  (globalThis as { bakery?: unknown }).bakery = {
    again: refresh,   // what was made outside this file is on the page now
    flow: async (op: string, o: Record<string, unknown> = {}): Promise<Res> => { const r = await post('run', { ...o, op }); await refresh(); return r; },   // a workflow run: start, answer, drop, and install for its engine
    openProject: (id: string) => { window.open('?project=' + encodeURIComponent(id), '_blank'); },
    ...(typeof EventSource === 'function' ? { term: terminals(), farTerm: (space: string) => terminals(space) } : {}), git,   // farTerm: the shells of a space on another machine, which run there
    ...(typeof EventSource === 'function' && !new URLSearchParams(location.search).get('project') ? { baker: deskLine() } : {}),   // a project's own window runs no calls of the Baker's
    find,
    reveal: (space: string) => post('reveal', { id: space }),
    repos: { sidebar: (p: { id: string; path: string; machine?: string }, make: boolean) =>
      put('sidebar', { id: p.id, path: p.path, machine: p.machine ?? HOME, make }),
      list: async () => ({ ok: true, data: now.projects }), onChange: (fn: () => void) => { moved.push(fn); },
      add: (path?: string, machine?: string) => put('addproject', { path, machine }),
      ...(now.machines ? {   // a server from before there were machines knows none of these
        clone: (url: string, to: Where) => put('cloneproject', { url, ...to }), create: (name: string, to: Where) => put('newproject', { name, ...to }), folders: (q: string, machine?: string) => post('folders', { q, machine }),
      } : {}),
      remove: async (id: string) => { const r = await post('dropproject', { id, path: now.projects.find((p) => p.id === id)?.path }); if (r.ok) await refresh(); return r; } },
    agents: {
      list: async () => ({ ok: true, data: now.agents.map((a) => ({ id: a.id, project: a.project, space: spaceOf(a), runtime: a.runtime, model: a.model, mode: '', title: a.title, lead: a.lead ?? '', run: a.run ?? '', live: true, ...(a.attention ? { attention: a.attention } : {}), ...(a.failed ? { failed: true } : {}), ...(a.notSaved ? { notSaved: true } : {}) })) }),
      attention: async (id: string) => { const r = await post('attention', { id }); if (r.ok) void refresh(); return r; },
      // A run made again from the log (its agent was away from the list): the log has what was cleared and none of the older pages, so its chat is read anew.
      replay: async (id: string, after: number) => { const f = feeds.get(id); if (f && !after) { f.v = ''; f.last = -1; } return { ok: true, data: (logs.get(id) ?? []).filter((e) => e.seq > after) }; },
      onEvent: (fn: (e: unknown) => void) => { heard.push(fn); },
      follow: (id: string, on: boolean) => { const n = (shown.get(id) ?? 0) + (on ? 1 : -1); if (n > 0) shown.set(id, n); else shown.delete(id); if (on) void pull(id); },   // a pane shows it, or no longer
      // What was said before the rows it has, a page at a time. A phone names how many it has and wants: the door of a machine that is not up to date knows no pages,
      // and answers with the end of the chat, so long. What is here already is left out.
      hasOlder: (id: string) => !!feeds.get(id)?.hasOlder,
      older: async (id: string) => {
        const f = feeds.get(id), late = { ok: false, error: 'Older messages did not arrive' };
        if (!f?.hasOlder || (phone && document.hidden)) return { ok: false, error: 'No older messages available' };
        const { epoch, first } = f;
        const c: Chat | null = await fetch(`/live/chat?id=${encodeURIComponent(id)}&epoch=${encodeURIComponent(epoch)}&before=${first}${phone ? `&n=${Math.min(3000, (f.held ?? 0) + 60)}` : ''}`).then((r) => (r.status === 200 ? r.json() : null)).catch(() => null);
        if (!c || c.epoch !== epoch || f.epoch !== epoch) return late;
        if (f.first === first) {   // else another pane brought this page, or the chat was read anew
          const page = c.entries.filter((e) => e.at < first!);
          addOlder(id, olderEvents(page, c.cwd, Object.fromEntries(now.agents.map((a) => [a.id, a.title]))));
          f.first = page[0]?.at ?? first; f.held = (f.held ?? 0) + page.length; f.hasOlder = c.hasOlder === true && page.length > 0;
        }
        return { ok: true };
      },
      send: async (id: string, text: string, extra: Record<string, unknown> = {}) => { const r = await soon(id, post('send', { ...extra, id, text })); if (r.ok) { blank.delete(id); void post('attention', { id }); void refresh(); } return r; },
      switch: async (id: string, o: Record<string, unknown>) => { const r = await soon(id, post('switch', { ...o, id })); if (r.ok) blank.delete(id); void refresh(); return r; },
      now: (id: string, msg: string, when: string) => soon(id, post('now', { id, msg, when })),
      queued: (id: string, msg: string) => post('queued', { id, msg }),
      unqueue: (id: string, msg: string) => soon(id, post('unqueue', { id, msg })),
      rewind: (id: string, msg: string, mode: string) => soon(id, post('rewind', { id, msg, mode })),
      fork: async (id: string, msg: string) => { const r = await post('fork', { id, msg }); if (r.ok) await find(r.data.id); return r; },
      gofresh: async (id: string) => { const r = await post('gofresh', { id }); if (r.ok && r.data?.id) await find(r.data.id); return r; },
      compact: (id: string) => soon(id, post('compact', { id })),
      stopwork: (id: string, item: string) => soon(id, post('stopwork', { id, item })),
      clearsubs: (id: string) => soon(id, post('clearsubs', { id })),
      stop: (id: string) => soon(id, post('stop', { id })),
      set: (id: string, o: Record<string, unknown>) => soon(id, post('set', { ...o, id })),
      answer: (id: string, ask: string, decision: string, said?: string) => soon(id, post('answer', { id, ask, decision, said })),
      rename: async (id: string, name: string) => { const r = await post('rename', { id, name }); if (r.ok) { now = { ...now, agents: now.agents.map((a) => (a.id === id ? { ...a, title: name } : a)) }; await loadAgents(); void refresh(); } return r; },
      // A chat without a project: its folder is the Baker's, and its first message starts it. A desk from before this answers with the Baker itself, and did not pass the words on.
      chat: async (text: string): Promise<Res> => { const r = await post('baker', { new: true, text }); if (!r.ok || !r.data?.id || r.data.id === baker) return { ok: false, error: r.error ?? 'It did not start' }; await find(r.data.id); return r; },
      create, start: create, runtimes, restore, discard,
      kill: async (id: string) => { gone.set(id, Date.now()); const r = await post('archive', { id }); if (!r.ok) gone.delete(id); else { gone.set(id, Date.now()); now = { ...now, agents: now.agents.filter((a) => a.id !== id) }; } void loadAgents(); return r; },   // one that did not go comes back
    },
  };
  setInterval(() => { for (const id of shown.keys()) if (due(id)) void pull(id); }, CHAT);
  if (phone) {
    let timer: ReturnType<typeof setTimeout>, generation = 0;
    const tick = async () => {
      clearTimeout(timer); const mine = ++generation;
      if (document.hidden) return;
      await refresh();
      if (mine === generation && !document.hidden) timer = setTimeout(tick, now.agents.some((a) => a.working || a.asks.length) || missed ? EVERY : 15000);
    };
    document.addEventListener('visibilitychange', () => { clearTimeout(timer); generation++; if (!document.hidden) void tick(); });
    if (cached) void tick(); else timer = setTimeout(tick, EVERY);
  } else setInterval(refresh, EVERY);
  if (!(globalThis as { onPhone?: boolean }).onPhone) inFront((there) => { void post('phone', { op: 'front', there }); });   // a phone keeps quiet while the owner is here
}
