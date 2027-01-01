// The desk's side of the fence (engine/): what each machine's engine says of its spaces, what the page may do about it, and the desk's own shells behind it.
//   marks(host, agents, port)   how each agent runs, for its chat's bar
//   fenceDo(b, at, agents, …)   the Fence pane: get | set {level} | write {add | drop} | check | restart {busy} | setup
//   shellFor(cwd, own)          the shell for a new terminal of this Mac: a launcher with the whole fence in it, '' where there is none or the owner asked for a host terminal
// A machine whose engine never got the fence says nothing here, and nothing of it is shown but "No fence" in the pane.
import type { Sent, SentOf } from './engine/server/past.ts';
import type { Own } from './engine/server/compact.ts';
import { knock } from './engine/server/doors.ts';
import type { Knock } from './engine/server/doors.ts';
import { CAN, deskOf, doorsOf, engineOf, fence, fencedAt, launcher, paseoHome, programOf, readBook, real, spaceOf, STRAY, strays, WALL, wide } from './engine/server/fence.ts';
import { NO_BOOK, NO_BOOK_THERE } from './engine/server/wall.ts';
import type { Level } from './engine/server/fence.ts';
import { outdated, setup } from './engine/setup.ts';
import { DATA } from './host-link.ts';
import { ask, startsWhen } from './paseo-link.ts';
import { homedir } from 'node:os';
import { NETWORK_ACTIONS, type Question } from './engine/server/gate.ts';
import type { AskCard } from './engine/server/cards.ts';
import type { Want } from './engine/server/flowtool.ts';
import type { JobCall } from './engine/server/jobtool.ts';
import type { Holds } from './engine/server/holds.ts';
import type { Part } from './engine/server/page.ts';
import type { Ask, Counts } from './paseo-link.ts';

interface At { root: string; level: Level; write?: string[]; own?: string }
interface Said { can: boolean; set: boolean; levels: Record<string, At>; runs: Record<string, At>; checks: Record<string, { at: number; doors: Knock[]; error?: string }>; down?: boolean; bare?: string[]; gate?: boolean; questions?: Question[]; asks?: AskCard[]; flows?: Want[]; tests?: { id: string; chat: string }[]; there?: number }
// in: it runs in the fence. out: it runs without one in a space that is fenced now. open: the space is open. ready: nothing of it runs yet, and it will start in the fence.
// door: a door was open, so it did not start. down: the fence itself does not run, so nothing starts.
export type Mark = 'in' | 'out' | 'open' | 'ready' | 'door' | 'down';
export interface One { id: string; cwd: string; status: string }

const NONE: Said = { can: CAN, set: false, levels: {}, runs: {}, checks: {} };
// A test desk (DESK_TEST) starts agents and shells on its throwaway engines with no fence, as before; DESK_FENCE=need holds it to the rule (fence-need.check.ts).
const TRY = !!process.env.DESK_TEST && process.env.DESK_FENCE !== 'need';
// A machine without the Bakery: each question is an error line in its engine's log, and a desk asks many a minute. Once it has said no for 20 seconds (an engine that starts has no plugins for a moment), one question a minute goes there, and the others get the same no here.
export function sparing(call: typeof ask, now = Date.now): (message: Record<string, any>, wait?: number, host?: string) => Promise<any> {
  const without = new Map<string, { since: number; next: number }>();
  return async (message, wait, host = '') => {
    const had = without.get(host); if (had && now() < had.next) throw new Error('Plugin is not available: bakery-fence');
    if (had?.next) had.next = now() + 60_000;   // this one asks; what comes beside it does not
    try { const r = await call(message, wait, host); without.delete(host); return r; } catch (e) {
      if (host && /Plugin is not available/.test((e as Error).message)) { const since = had?.since ?? now(); without.set(host, { since, next: now() - since > 20_000 ? now() + 60_000 : 0 }); }
      throw e;
    }
  };
}
export const askPlugin = sparing(ask);
const rpc = async (host: string, method: string, input: object, wait = 20000): Promise<any> => {
  try { return (await askPlugin({ type: 'plugin.rpc.invoke.request', pluginId: 'bakery-fence', method, input }, wait, host)).output; } catch (e) { throw new Error((e as Error).message.replace(/^Request failed: /, '')); }
};
export const fenceRpc = rpc;   // for the Baker's part (baker-desk.ts)
// The sealed room of that machine's engine (engine/server/room.ts): a project's switch with the record, and one question to an outside model. An answer takes as long as the model does.
// What that engine saw, a part for each project (engine/server/page.ts). It throws where the engine is older.
export const bookOf = (host: string): Promise<Part[]> => rpc(host, 'book', {}, 30_000).then((r) => r.parts);
// What the chats of that machine hold (engine/server/holds.ts), and the end of one of them. null: its engine is older, or has nothing of the Bakery.
export const holdsIn = (host: string): Promise<Holds | null> => rpc(host, 'holds', {}, 15_000).catch((e) => { if (older(e) || /not available/.test(e.message)) return null; throw e; });
export const endHold = (host: string, chat: string, key: string): Promise<boolean> => rpc(host, 'hold-end', { chat, key }, 15_000).then((r) => r.ok === true);
export const checkCommand = (host: string, root: string, command?: string): Promise<{ command: string }> => rpc(host, 'check-command', { root, ...(command === undefined ? {} : { command }) });
// The test machines of a space there (engine/server/testmachine.ts). Making one takes a while and is not waited for: this only says that it may.
export const testDo = (host: string, cwd: string, b: { do: 'look' | 'open' | 'end' | 'tab'; kind?: string; id?: string }): Promise<{ id?: string; file?: string; rows?: object[]; open?: object[] }> => rpc(host, 'test', { cwd, ...b }, 60_000).catch((e) => { throw older(e) ? new Error('The engine there is older. Press Update in the Fence pane first') : e; });
export const testsHeard = (): { id: string; chat: string }[] => [...heard.values()].flatMap((h) => h.s.tests ?? []);
export const outside = (host: string, root: string, on?: boolean): Promise<{ on: boolean; jobs: object[] }> => rpc(host, 'outside', { root, ...(on === undefined ? {} : { on }) });
export const roomAsk = (host: string, cwd: string, program: string, prompt: string): Promise<{ outside: boolean; said: string; why: string }> => rpc(host, 'room-ask', { cwd, program, prompt }, 130_000);
// What went with the owner's messages and the timeline does not hold (engine/server/sent.ts). null: that engine is older and knows no such thing, or has nothing of the Bakery.
// An engine that starts has no plugins for a moment, so it counts as one without only when that has been so for 20 seconds. Until then it is an error, and whoever asks tries again.
const none = new Map<string, number>(), older = (e: unknown) => /does not contribute RPC/i.test((e as Error).message);
export const sentIn = (host: string, chat: string): Promise<SentOf | null> => rpc(host, 'sent-of', { chat }).then((x) => { none.delete(host); return x.sent; }, (e) => {
  if (/Plugin is not available/.test(e.message)) { const since = none.get(host) ?? Date.now(); none.set(host, since); if (Date.now() - since > 20000) return null; }
  if (older(e)) return null; throw e; });
// own keys of this machine (engine/server/model-door.ts): which slot its engine holds and the projects on it. Never a key: put and drop come from the app alone (key-app.mjs).
export const keysState = (): Promise<{ since: number; slots: { slot: string; held: boolean; projects: string[] }[] }> => rpc('', 'keys-state', {});
export const keyProjects = (slot: string, projects: string[]): Promise<{ ok: boolean }> => rpc('', 'key-projects', { slot, projects });
export const keepSent = (host: string, chat: string, msg: string, list: Sent[]): Promise<void> => rpc(host, 'sent-put', { chat, msg, list }).then(() => {}, (e) => { if (!older(e)) throw e; });
// The owner's choice of where one chat compacts, as its machine's engine keeps it (engine/server/compact.ts). One read for all of a machine's chats, at most every 4 seconds. wait: how long a page waits for it.
const books = new Map<string, { at: number; v: Record<string, Own>; on?: Promise<void> }>();
export async function compactOwn(host: string, chat: string, wait = 0): Promise<Own> {
  const h = books.get(host) ?? { at: 0, v: {} }; books.set(host, h);
  if (!h.on && Date.now() - h.at > 4000) h.on = rpc(host, 'compact-book', {}, 8000).then((r) => { h.v = r.book ?? {}; }, () => { /* the last that was read */ }).finally(() => { h.at = Date.now(); h.on = undefined; });
  if (h.on) await (wait ? Promise.race([h.on, new Promise((r) => setTimeout(r, wait).unref())]) : h.on);
  return h.v[chat] ?? { level: 0 };
}
export async function setCompactOwn(host: string, chat: string, level: number): Promise<void> {
  await rpc(host, 'compact-set', { chat, level }).catch((e) => { throw older(e) ? new Error('The engine there is older than this desk. Press Update in the Fence pane first') : e; });
  books.delete(host);
}
// What a Claude chat thinks, as its engine reads it (engine/server/count.ts). It is an extra: a chat waits 0.3 seconds for it at most, and an engine that does not know it is left alone for a minute.
const counted = new Map<string, { at: number; l: Counts; on?: Promise<void> }>(), mute = new Map<string, number>();
export async function countsOf(host: string, chat: string, working: boolean, calm = false): Promise<Counts> {   // calm: nothing happened there, so the last count stands
  const h = counted.get(chat) ?? { at: 0, l: [] }; counted.set(chat, h);
  if (!h.on && !calm && Date.now() - h.at > (working ? 900 : 5000) && (mute.get(host) ?? 0) < Date.now()) h.on = rpc(host, 'thinking', { chat }, 8000).then((r) => { h.l = r.counts ?? []; }, () => { mute.set(host, Date.now() + 60000); }).finally(() => { h.at = Date.now(); h.on = undefined; });
  if (h.on) await Promise.race([h.on, new Promise((r) => setTimeout(r, 300).unref())]);
  return h.l;
}
const had = new Set<string>();   // machines whose engine answered for its fence before: one that stops answering is down, not without one
let told = false;
// port: where the desk that asks is; its engine is told once. 0: only a question, from no desk or from one that says it elsewhere.
export async function said(host: string, cwds: string[], port: number): Promise<Said> {
  try {
    const s: Said = await rpc(host, 'state', { cwds: [...new Set(cwds)].slice(0, 2000) }); if (s.set) had.add(host);
    if (port && !host && s.set && !told) { told = true; void rpc('', 'desk', { port, data: DATA }).catch(() => { told = false; }); }   // where this desk is, as one of the doors
    return s;
  } catch (e) {
    if (!/not available|does not contribute/.test((e as Error).message)) throw e;   // the engine did not answer: nothing is known
    if (host) return had.has(host) ? { ...NONE, set: true, down: true } : NONE;
    const b = readBook(paseoHome()); if (!b) return NONE;
    return { ...NONE, set: true, down: true, levels: Object.fromEntries(cwds.map((c) => { const { root, space } = spaceOf(c, b); return [c, { root, ...space }]; })) };
  }
}
// Whether a folder of another machine is locked there, its engine and its gate being up, and then which programs start behind that lock. undefined: it is open, or nobody knows.
export const lockOf = (s: Pick<Said, 'set' | 'down' | 'gate' | 'levels' | 'bare'>, cwd: string, wraps: (runtime: string) => boolean): ((runtime: string) => boolean) | undefined =>
  (s.set && !s.down && s.gate && s.levels[cwd]?.level === 'fenced' ? (r) => !s.bare?.includes(r) && wraps(r) : undefined);
export const lockThere = async (host: string, cwd: string) => { const s = await said(host, [cwd], 0).catch(() => null); return s ? lockOf(s, cwd, (r) => programOf(paseoHome(), r).wraps) : undefined; };
// Which of these folders are open for sure: the engine answered, and has a fence to be open of.
export const opened = async (host: string, cwds: string[]): Promise<Set<string>> => { const s: Said = await rpc(host, 'state', { cwds: [...new Set(cwds)].slice(0, 2000) }); return new Set(s.set && s.can ? cwds.filter((c) => s.levels[c]?.level === 'open') : []); };
// How every agent runs, as last heard: the page's list never waits for it. up: the agents that ran when it was asked.
interface Heard { at: number; s: Said; up: Set<string> }
const upOf = (agents: One[]) => new Set(agents.filter((a) => a.status !== 'closed').map((a) => a.id));
const heard = new Map<string, Heard>(), asking = new Set<string>();
export const gateAsks = (host: string, id: string): Ask[] => (heard.get(host)?.s.questions ?? []).filter((q) => q.chat === id).map((q) => ({
  id: q.id, kind: 'network', title: `Reach ${q.host}?`, actions: NETWORK_ACTIONS,
}));
export const gateHost = (host: string, ask: string): string => (heard.get(host)?.s.questions ?? []).find((q) => q.id === ask)?.host ?? '';
export const toolAsks = (host: string, id: string): Ask[] => (heard.get(host)?.s.asks ?? []).filter((q) => q.chat === id).map((q) => ({
  id: q.id, kind: 'question', title: q.title, questions: [{ q: q.note ? q.question + ' (' + q.note + ')' : q.question, head: q.title, options: q.answers.map((label) => ({ label })), many: false, text: q.words, empty: false }],
}));
// The chat runs on the owner's own key (engine/server/model-door.ts), as its engine last said: its cost is not on the owner's plan
export const onOwnKey = (host: string, id: string): boolean => !!heard.get(host)?.s.runs[id]?.own;
export const ownerThere = (): number | undefined => heard.get('')?.s.there;   // when a desk on another machine last told this one's engine that the owner is at it
export const flowWants = (host: string): Want[] => heard.get(host)?.s.flows ?? [];
export const flowRefuse = (host: string, id: string, chat: string, why: string) => rpc(host, 'flow-refuse', { id, chat, why });
export const flowDone = (host: string, id: string, chat: string, said: string) => rpc(host, 'flow-done', { id, chat, said });
export const flowTake = (host: string, id: string, chat: string, desk: string): Promise<boolean> => rpc(host, 'flow-take', { id, chat, desk }).then((r) => r?.ok === true);
export const flowCannot = (host: string, id: string, chat: string, why: string, desk: string) => rpc(host, 'flow-cannot', { id, chat, why, desk });
export const flowShown = (host: string, id: string, chat: string) => rpc(host, 'flow-shown', { id, chat });
export const flowRuns = (host: string, runs: object[], desk: string) => rpc(host, 'flow-runs', { desk, runs });
// What chats of a machine want of the documents, sheets, data, boards, decks and models (engine/server/doctool.ts). One call stays open there and comes back when a chat asks; an engine that does not know it, or is away, is asked again later.
const docsAt = new Set<string>();
export function docWants(host: string, answer: (w: { chat: string; by: string; project?: string; sheet?: boolean; data?: { space: string; cwd: string }; board?: { space: string; cwd: string }; slides?: { space: string; cwd: string }; model?: { space: string; cwd: string }; args: Record<string, unknown> }, host: string) => Promise<string>): void {
  if (docsAt.has(host)) return; docsAt.add(host);
  void (async () => {
    for (;;) {
      try {
        const { want } = await rpc(host, 'docs-next', { wait: 20000, ...(host ? {} : { data: DATA }) }, 30000); if (!want) continue;
        const said = await answer(want, host).then((text) => ({ text, bad: false }), (e: Error) => ({ text: e.message.slice(0, 500), bad: true })); await rpc(host, 'docs-done', { id: want.id, ...said });
      } catch { await new Promise((r) => setTimeout(r, 15000).unref()); }
    }
  })();
}
// What chats of this machine ask of the job search (engine/server/jobtool.ts): one question is held open at the engine, and what comes is done and answered. An engine without that call is asked again after a minute.
export async function jobCalls(run: (c: JobCall) => Promise<string>): Promise<never> {
  for (;;) {
    try {
      const { calls } = await rpc('', 'jobs-next', { data: DATA }, 40_000) as { calls: JobCall[] };
      for (const c of calls) void run(c).then((said) => ({ said, bad: false }), (e) => ({ said: (e as Error).message.slice(0, 1000), bad: true })).then((r) => rpc('', 'jobs-done', { id: c.id, ...r })).catch((e) => console.error('jobs:', (e as Error).message));
    } catch (e) { await new Promise((r) => setTimeout(r, /not available|does not contribute|Not the desk/.test((e as Error).message) ? 60_000 : 5000)); }
  }
}
export const answerAsk = async (host: string, chat: string, id: string, decision: unknown, said?: unknown) => {
  let text = '';
  if (decision === 'deny') text = 'Dismissed';
  else if (typeof decision === 'string' && decision.startsWith('action:')) text = decision.slice(7);
  else {
    try { const a = JSON.parse(String(said ?? '')); const q = (heard.get(host)?.s.asks ?? []).find((x) => x.id === id); const picks: number[] = Array.isArray(a?.picks?.[0]) ? a.picks[0] : []; const own = typeof a?.texts?.[0] === 'string' ? a.texts[0].trim() : ''; text = own || (q && picks[0] !== undefined ? q.answers[picks[0]] ?? '' : '') || String(said ?? ''); } catch { text = String(said ?? decision ?? ''); }
  }
  if (!text.trim()) throw new Error('No answer');
  await rpc(host, 'ask-answer', { id, chat, said: text.trim() });
  const s = heard.get(host)?.s; if (s) s.asks = s.asks?.filter((q) => q.id !== id);
};
export const showBytes = (host: string, chat: string, id: string) => rpc(host, 'show-file', { chat, id });
export const outputs = (host: string, chat: string): Promise<{ dir: string; list: { id: string; at: number; name: string; text: string; size: number; from: string }[] }> => rpc(host, 'outputs', { chat });
export const answerGate = async (host: string, chat: string, id: string, decision: unknown) => {
  const answer = String(decision).replace(/^action:/, '').replace(/^deny$/, 'refuse');
  if (!['allow', 'everywhere', 'once', 'refuse'].includes(answer)) throw new Error('Unknown network answer');
  const { answered = [id] } = await rpc(host, 'gate-answer', { id, chat, answer });
  const s = heard.get(host)?.s; if (s) s.questions = s.questions?.filter((q) => !answered.includes(q.id));
};
export function marks(host: string, agents: One[], port: number): (id: string) => Mark | '' {
  const h = heard.get(host), up = upOf(agents), wait = h && [...up].some((id) => young(h, id)) ? 500 : 3000;
  if (!asking.has(host) && Date.now() - (h?.at ?? 0) > wait) { asking.add(host); void said(host, agents.map((a) => a.cwd), port).then((s) => { heard.set(host, { at: Date.now(), s, up }); }, () => { /* the next read asks again */ }).finally(() => asking.delete(host)); }
  const by = new Map(agents.map((a) => [a.id, a]));
  return (id) => { const a = by.get(id); return h && a ? heardMark(h, a) : ''; };
}
// It started after the engine was asked, so nothing is known of it yet: that is not "it runs outside the fence". It keeps what it had, how it would start.
const young = (h: Heard, id: string) => !h.up.has(id) && !h.s.runs[id];
export const heardMark = (h: Heard, a: One): Mark | '' => markOf(h.s, a.status !== 'closed' && a.status !== 'error' && young(h, a.id) ? { ...a, status: 'closed' } : a);
const same = (a?: string[], b?: string[]) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
export function markOf(s: Said, a: One): Mark | '' {
  const at = s.levels[a.cwd], run = s.runs[a.id]; if (!s.set || !s.can || !at) return '';
  if (run && a.status !== 'closed') return run.level === 'fenced' ? 'in' : at.level === 'open' ? 'open' : 'out';
  if (at.level === 'open') return 'open';
  if (s.down) return 'down';
  const c = s.checks[at.root], bad = !!c && (!!c.error || c.doors.some((d) => !d.shut));
  if (a.status === 'closed') return bad ? 'door' : 'ready';
  return a.status === 'error' && bad ? 'door' : 'out';   // it runs since before the fence came, and nobody started it in one
}
// It runs another way than its space is set to now, so it takes a restart.
export const stale = (s: Said, a: One): boolean => { const at = s.levels[a.cwd], run = s.runs[a.id]; if (!at || a.status === 'closed') return false; return run ? run.level !== at.level || (run.level === 'fenced' && !same(run.write, at.write)) : at.level === 'fenced'; };

export async function fenceDo(b: any, at: { host: string; root: string; title: string }, agents: One[], port: number, shut: boolean): Promise<unknown> {
  const { host, root } = at, look = () => said(host, [root, ...agents.map((a) => a.cwd)], port);
  if (b.op === 'setup') {
    if (host) throw new Error(`Set it up on ${at.title}`);
    if (process.env.DESK_TEST && !process.env.PASEO_HOME) throw new Error('A test never touches the real engine');
    await setup({ desk: { port, data: DATA } }); told = false;
  }
  let s = await look(); const mine = () => agents.filter((a) => s.levels[a.cwd] && s.levels[a.cwd]!.root === s.levels[root]?.root);
  if (b.op !== 'get' && b.op !== 'setup') {
    if (!s.set) throw new Error('No fence here');
    if (s.down) throw new Error('The fence does not run');
  }
  if (b.op === 'set') { if (b.level !== 'open' && b.level !== 'fenced') throw new Error('no such level'); await rpc(host, 'set', { root, level: b.level }); }
  else if (b.op === 'write') {
    const now = s.levels[root]?.write ?? [], add = typeof b.add === 'string' ? b.add.trim() : '', next = add ? [...now, add] : now.filter((p) => p !== b.drop);
    if (add && !/^[/~]/.test(add)) throw new Error('Start the folder with / or ~');
    await rpc(host, 'set', { root, write: next });
  }
  else if (b.op === 'gate-set') await rpc(host, 'gate-set', { root, host: b.host, answer: b.answer });
  else if (b.op === 'gate-answer') await answerGate(host, b.chat, b.ask, b.answer);
  let failed = '';
  if (b.op === 'restart') for (const a of mine().filter((x) => stale(s, x) && (b.busy === true || x.status !== 'running'))) {   // one at work only when that was asked for: its turn ends
    try { await ask({ type: 'refresh_agent_request', agentId: a.id }, 90000, host); } catch (e) { failed = (e as Error).message.slice(0, 200); }
  }
  if (['set', 'write', 'restart', 'gate-answer'].includes(b.op)) s = await look();
  const here = s.levels[root];
  if (here?.level === 'fenced' && !s.down && (b.op === 'check' || b.op === 'set' || !s.checks[here.root])) { await rpc(host, 'check', { cwd: root }, 30000); s = await look(); }
  heard.set(host, { at: Date.now(), s, up: upOf(agents) });
  const c = here ? s.checks[here.root] : undefined, old = mine().filter((a) => stale(s, a));
  const network = here && !s.down && s.gate ? await rpc(host, 'gate-list', { root }).catch(() => ({ up: false })) : { up: false };
  return {
    can: s.can, set: s.set, down: !!s.down, far: !!host, machine: at.title, bare: s.bare ?? [], ...(host ? {} : { update: s.set && outdated(), reopen: !shut }),
    ...(here ? { level: here.level, root: here.root, write: here.write ?? [] } : {}), idle: old.filter((a) => a.status !== 'running').length, busy: old.filter((a) => a.status === 'running').length,
    network, ...(c && here?.level === 'fenced' ? { at: c.at, doors: c.doors, error: c.error ?? '', questions: (s.questions ?? []).filter((q) => q.project === network.project) } : {}), ...(failed ? { failed } : {}),
  };
}
// What the gates of these folders reached or not (gate.ts keeps it 30 days). null: the fence is not set up or does not run, so nobody knows.
export async function reachedIn(cwds: string[], port: number): Promise<{ host: string; count: number; at: number; refused: boolean }[] | null> {
  const s = await said('', cwds, port); if (!s.set || s.down || !s.gate) return null;
  const by = new Map<string, { host: string; count: number; at: number; refused: boolean }[]>();   // two folders of one project have one list
  await Promise.all([...new Set(Object.values(s.levels).filter((l) => l.level === 'fenced').map((l) => l.root))].map(async (root) => { const g = await rpc('', 'gate-list', { root }); by.set(g.project, g.reached); }));
  return [...by.values()].flat();
}
// A project that was just added starts fenced, also inside a folder that is an open space of its own.
export const fresh = (host: string, root: string): Promise<unknown> => rpc(host, 'fresh', { root }, 8000).catch(() => { /* no fence there */ });
// A project made with New starts as a git repository. A machine without the plugin leaves it a plain folder; anything git itself says is kept in the log.
export const repo = (host: string, root: string): Promise<unknown> => rpc(host, 'repo', { root }, 30000).catch((e) => { console.error('no git in', root, (e as Error).message); });
export const levelAt = async (host: string, cwd: string): Promise<Level | ''> => { try { const s: Said = await rpc(host, 'state', { cwds: [cwd] }, 8000); return s.set && s.can ? s.levels[cwd]?.level ?? '' : ''; } catch { return ''; } };

// ---- this Mac's own shells: they are the desk's, not the engine's, so the desk puts them behind the fence itself. It works while the engine is down.
// own: the owner asked for a host terminal by name in the menu. Only a page with the desk's door key can say so: no agent behind a fence reaches the desk.
export async function shellFor(cwd: unknown, own = false): Promise<{ shell: string; fence: Level | '' }> {
  const home = paseoHome(), b = readBook(home);
  if (own) return { shell: '', fence: b && CAN ? 'open' : '' };
  if (!b || !CAN) { if (TRY) return { shell: '', fence: '' }; throw new Error(CAN ? NO_BOOK : WALL.why); }   // no working fence, no shell
  const typed = String(cwd ?? '~').replace(/^~(?=\/|$)/, homedir()); if (strays(typed, b)) throw new Error(STRAY);
  const at = real(typed), { root, space } = spaceOf(at, b);
  if (space.level === 'open' || wide(at)) return { shell: '', fence: 'open' };   // the home folder is no space: a terminal there is the owner's own
  try { const r = await rpc('', 'shell', { cwd: at }, 20000); if (r.shell) return { shell: r.shell, fence: 'fenced' }; } catch { /* Offline shells stay fenced with no network. */ }
  const engine = engineOf(home), desk = deskOf(b), f = fence({ cwd: at, root, write: space.write, engine, desk }), open = (await knock(f.wrap, f.env, at, doorsOf(engine, desk))).filter((d) => !d.shut);
  if (open.length) throw new Error(`Not started: ${open.map((d) => d.id).join(', ')} door open`);
  return { shell: launcher(home, root, f), fence: 'fenced' };
}
// fencedHere: whether shellFor puts a fence around a shell in this folder now, with none started (phone-term.ts asks it before each key).
// With no working fence it throws, as shellFor does: then no shell fits.
export const fencedHere = (cwd: string): boolean => !wide(real(cwd)) && !(TRY && (!CAN || !readBook(paseoHome()))) && !!fencedAt(paseoHome(), cwd).space;

// ---- no working fence means no start (the owner's yes, 2026-12-26): each new agent and terminal the desk asks an engine for, on this machine or another (paseo-link.ts).
// Its engine's plugin decides where it answers, and its guard where the plugin is down; with neither, nothing starts. The owner's host terminal by name is a shell of the desk's own (shellFor).
export async function mayStart(host: string, cwd: string): Promise<void> {
  if (TRY) return;
  let s: Said; try { s = await said(host, cwd ? [cwd] : [], 0); } catch { return; }   // the engine does not answer: the start itself fails
  const no = refusal(s, host); if (no) throw new Error(no);
}
// Pure. The sentence that refuses, or '': an engine whose fence is set up decides itself.
export const refusal = (s: Pick<Said, 'set' | 'down' | 'can'>, host: string, can = CAN, why = WALL.why): string => (s.set && (s.down || s.can) ? '' : host ? NO_BOOK_THERE : can ? NO_BOOK : why);
startsWhen(mayStart);
