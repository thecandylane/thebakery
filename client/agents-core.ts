// What the Agents window and the phone's Agents screen show, from the desk's state and what /live/holds says. Pure: no page, no clock of its own.
// "waits" is told here alone: the turn of a chat ended while a test of its own stands in the line or runs, or a command of its own still goes. The sidebar's marks stay as they are.
import type { Now } from '../desk/holds.ts';
import type { Holds, Test } from '../desk/engine/server/holds.ts';
import type { Approval, Machine, State, Thread } from './types.ts';
import { ago } from './units.ts';

export type Mark = 'needs' | 'working' | 'waits' | 'done';
export type Kind = 'test' | 'server' | 'browser' | 'branch';
export const MARKS: readonly Mark[] = ['needs', 'working', 'waits', 'done'];
export const KINDS: readonly Kind[] = ['test', 'server', 'browser', 'branch'];
export const NONE: Now = { v: '', hosts: {}, does: {}, work: {}, at: {} };

export interface Node { id: string; title: string; mark: Mark; stopped: boolean; runtime: string; model: string; machine: string; space: string; lead: string; say: string; since: number; holds: Kind[]; ask?: Approval }
// place: in its line, 0 while it runs. line: which of the lines of its machine, from 1; 0 when there is but one. what: its own words for it. key: what the desk ends it by
export interface Item { kind: Kind; chat: string; title: string; what: string; key: string; machine: string; since: number; place: number; line: number; limit: number; port: number; ahead: number; joined: boolean }
export interface Side { machine: Machine; nodes: Node[] }
export interface View { nodes: Node[]; mains: Side[]; helpers: Side[]; items: Record<Kind, Item[]>; count: Record<Mark, number>; done: number }   // done: how many that rest are left out

const DOES: Record<string, string> = { run: 'Runs', read: 'Reads', edit: 'Writes', search: 'Searches', web: 'Reads', agent: 'Starts', start: 'Starts', tell: 'Tells', ask: 'Asks', look: 'Looks at', show: 'Shows', output: 'Hands over' };
const first = (t: string) => t.split('\n')[0]!.trim();
export const doesLine = (d: { kind: string; title: string }): string => (DOES[d.kind] ? `${DOES[d.kind]} ${d.title}` : d.title);

export function itemsOf(s: State, now: Now): Item[] {
  const name = new Map(s.threads.map((t) => [t.id, t.title])), out: Item[] = [];
  for (const [machine, h] of Object.entries(now.hosts) as [string, Holds][]) {
    const lines = [...new Set((h.tests as Test[]).map((t) => t.line ?? ''))].sort((a, b) => a.length - b.length || a.localeCompare(b)), stood = new Map<string, number>();   // bk-heavy.lock is before bk-heavy-2.lock
    const row = (kind: Kind, x: { chat: string; key?: string; name: string; since?: number }, more: Partial<Item> = {}) => { out.push({ kind, chat: name.has(x.chat) ? x.chat : '', title: name.get(x.chat) ?? x.name, what: x.name, key: x.key ?? '', machine, since: x.since ?? 0, place: 0, line: 0, limit: 0, port: 0, ahead: 0, joined: false, ...more }); };
    for (const l of lines) for (const t of h.tests as Test[]) if ((t.line ?? '') === l) { if (!t.runs) stood.set(l, (stood.get(l) ?? 0) + 1); row('test', t, { place: t.runs ? 0 : stood.get(l)!, line: lines.length > 1 ? lines.indexOf(l) + 1 : 0, limit: t.limit }); }
    for (const x of h.servers) row('server', x, { port: x.port });
    for (const x of h.browsers) row('browser', x);
    for (const b of h.branches) { const chat = b.chats.find((c) => name.has(c)); if (chat) row('branch', { chat, name: b.name }, { ahead: b.ahead, joined: b.joined }); }
  }
  return out;
}

export function nodeOf(t: Thread, s: State, now: Now, items: Item[]): Node {
  const own = items.filter((x) => x.chat === t.id), ask = s.approvals.find((a) => a.thread === t.id), test = own.filter((x) => x.kind === 'test').sort((a, b) => a.place - b.place)[0], servers = own.filter((x) => x.kind === 'server').length;
  const work = now.work[t.id] ?? [], left = work.length > servers ? work : [];   // a server it left running is a command too, and nothing it waits for
  const does = now.does[t.id], at = now.at[t.id] ?? 0, branch = Object.values(now.hosts).some((h) => h.branches.some((b) => b.chats.includes(t.id)));
  const mark: Mark = ask || t.status === 'needs' ? 'needs' : t.status === 'working' ? 'working' : test || left.length ? 'waits' : 'done', stopped = mark === 'done' && !!(t.stopped || t.failed);
  const say = mark === 'needs' ? first(ask?.question ?? '') : mark === 'working' ? (does ? doesLine(does) : t.subs?.[0]?.title ?? '') : mark === 'waits' ? (test ? (test.place ? 'Waits for a test' : 'Its test runs') : `Waits for ${left[0]!.title}`) : t.failed ? 'Failed' : t.stopped ? 'Stopped' : '';
  return { id: t.id, title: t.title, mark, stopped, runtime: t.real?.runtime ?? t.runtime, model: t.real?.model ?? '', machine: t.machine, space: t.space, lead: t.lead ?? '', say, since: mark === 'working' ? does?.since ?? 0 : mark === 'waits' ? test?.since ?? left[0]!.since : at,
    holds: KINDS.filter((k) => (k === 'branch' ? branch : own.some((x) => x.kind === k))), ...(ask ? { ask } : {}) };
}

export interface Pick { mark: '' | Mark; machine: string; words: string }
export function viewOf(s: State, now: Now, pick: Pick): View {
  const items = itemsOf(s, now), words = pick.words.trim().toLowerCase(), all = s.threads.filter((t) => t.id !== s.baker).map((t) => nodeOf(t, s, now, items));
  const has = (n: Node) => !words || [n.title, n.say, n.model, n.runtime].some((x) => x.toLowerCase().includes(words)), there = all.filter((n) => (!pick.machine || n.machine === pick.machine) && has(n));
  const count = Object.fromEntries(MARKS.map((m) => [m, there.filter((n) => n.mark === m).length])) as Record<Mark, number>;
  // Without a filter one that rests is left out, but not the lead of one that is shown, nor what still runs a server or a browser.
  const busy = (n: Node) => n.mark !== 'done' || n.holds.some((k) => k === 'server' || k === 'browser'), on = new Set((pick.mark ? there.filter((n) => n.mark === pick.mark) : words ? there : there.filter(busy)).map((n) => n.id)), by = new Map(all.map((n) => [n.id, n]));
  if (!pick.mark && !words) for (const id of [...on]) for (let l = by.get(by.get(id)!.lead); l && !on.has(l.id); l = by.get(l.lead)) on.add(l.id);
  const rank = (n: Node) => MARKS.indexOf(n.mark), nodes = all.filter((n) => on.has(n.id)).sort((a, b) => rank(a) - rank(b) || a.since - b.since || a.title.localeCompare(b.title));
  const sides = (l: Node[]): Side[] => { const known = new Map(s.machines.map((m) => [m.id, m])); return [...new Set([...s.machines.map((m) => m.id), ...l.map((n) => n.machine)])].flatMap((id) => { const mine = l.filter((n) => n.machine === id); return mine.length ? [{ machine: known.get(id) ?? { id, kind: 'client' as const }, nodes: mine }] : []; }); };
  const shown = items.filter((x) => !pick.machine || x.machine === pick.machine);
  return { nodes, mains: sides(nodes.filter((n) => !n.lead)), helpers: sides(nodes.filter((n) => n.lead)), items: Object.fromEntries(KINDS.map((k) => [k, shown.filter((x) => x.kind === k)])) as Record<Kind, Item[]>, count, done: there.filter((n) => !on.has(n.id)).length };
}
// Whose Stop is meant by Stop all: those at work of what the picker shows.
export const busyOf = (v: View): string[] => v.nodes.filter((n) => n.mark === 'working' || n.mark === 'needs').map((n) => n.id);

// ---- the words
export const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
export function boxLine(kind: Kind, l: Item[]): string {
  if (kind === 'test') { const runs = l.filter((x) => !x.place).length; return [many(runs, 'runs', 'run'), ...(l.length > runs ? [many(l.length - runs, 'waits', 'wait')] : [])].join(', '); }
  if (kind === 'branch') { const joined = l.filter((x) => x.joined).length; return [...(joined ? [`${joined} joined`] : []), ...(l.length > joined ? [`${l.length - joined} to come`] : [])].join(', '); }
  return kind === 'server' ? many(l.length, 'runs', 'run') : `${l.length} open`;
}
// The time a test has taken of what heavy gives it, from 0 to 1.
export const partOf = (x: Item, now: number): number => (x.limit && x.since ? Math.min(1, Math.max(0, (now - x.since) / 1000 / x.limit)) : 0);
export const ageOf = (n: Node, now: number): string => (n.since ? ago(n.since, now) : '');
export const programWord = (runtime: string): string => ({ claude: 'Claude', codex: 'Codex', grok: 'Grok', omp: 'oh-my-pi', gemini: 'Gemini' } as Record<string, string>)[runtime] ?? runtime;
// claude-opus-5-6 reads Opus 5.6; a name of another make stays as it is.
export const modelWord = (id: string): string => { const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(?:\[.*)?$/.exec(id); return m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id; };
