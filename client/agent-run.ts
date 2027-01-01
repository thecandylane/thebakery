// A real agent's run, folded from its events: the timeline items, the open asks, whether a turn runs, the session's model and usage.
// Pure: no DOM, no store. Events are `{t:'agent.*', id, seq, ts, ...}`, made by live.ts from what the engine tells; every string in them is untrusted text.
// reduce() changes the view in place and returns it (a replay of thousands of events would be quadratic if each one copied the list), so a
// reader that wants to know whether anything changed looks at `seq`. Items change in place too: a text item grows, a tool gets its result.

import { saidNoted } from './told.ts';

export interface Handed { src: string; name: string; text: string; size: number }   // a file the chat handed over (desk/outputs.ts)
export interface Pic { src: string; name: string }   // src: an address of the desk's own server
export type Item =
  | { k: 'you'; seq: number; text: string; pics?: Pic[]; mid?: string; going?: true }   // mid: the engine's own id of the message, for a rewind or a fork; going: on its way, not in the chat yet
  | { k: 'text' | 'think'; seq: number; msg: string; text: string; done: boolean; mid?: string; ms?: number; tokens?: number }   // ms: how long it thought; tokens: how much, by its program's own estimate
  | { k: 'tool'; seq: number; call: string; name: string; kind: string; title: string; input: unknown; ok?: boolean; output?: string; cut?: boolean; pics?: Pic[]; page?: string; out?: Handed; edits: { file: string; diff: string }[] }
  | { k: 'edit'; seq: number; file: string; diff: string }          // an edit with no call, or whose call is unknown
  | { k: 'plan'; seq: number; items: { text: string; done: boolean }[] }   // the latest plan replaces the earlier one in place
  | { k: 'error'; seq: number; where: string; message: string }
  | { k: 'answered'; seq: number; ask: string; line: string; by?: string; name?: string }   // a card another chat answered, not the owner: by and name are that chat
  | { k: 'told'; seq: number; turn?: true; parts: { id: string; title: string; ended: string; text: string }[] }   // what other chats said here, helpers that ended among them (told.ts). turn: a turn began with it
  | { k: 'changes'; seq: number; turn: string; shared: boolean; files: Changed[]; commits: { short: string; subject: string; files: Changed[] }[] }   // what a turn changed beside its edit tools, and its commits
  | { k: 'compact'; seq: number; from: number; end?: number; state: 'running' | 'done' | 'failed'; pre?: number; post?: number; ms?: number }   // the chat was made shorter (compact.ts)
  | { k: 'rules'; seq: number; n: number };   // the desk gave the owner's rules back
// One file a turn changed. src: its diff, from the desk; none for a binary one or one named like a secret. vs: the diff is against that commit, not the turn's start.
export interface Changed { path: string; plus: number; minus: number; bin?: boolean; secret?: boolean; vs?: string; src?: string }
export interface Question { q: string; head: string; options: { label: string; note?: string; preview?: string }[]; many: boolean; text: boolean; empty: boolean; hint?: string }
export interface Feature { id: string; label: string; value: unknown; options?: [string, string][] }
export interface AskView { ask: string; kind: string; title: string; command?: string; file?: string; host?: string; options?: string[]; session?: boolean; questions?: Question[]; actions?: { id: string; label: string; ok: boolean }[]; flow?: { build: string; review: string }; paper?: { kind: string; id: string }; seq: number }   // paper: a change waits in it. Such an ask holds no turn up
export const holds = (v: { asks: AskView[] }): boolean => v.asks.some((a) => !a.paper);   // the turn waits for an answer
export interface Queue { held: boolean; list: { id: string; text: string; files: number }[] }   // messages that wait for the turn to end; held: for the person's next one
// What an agent has going beside its own turn. at and end are in ms; stop: it can be stopped.
export interface Sub { id: string; kind: 'agent' | 'shell' | 'monitor' | 'other'; title: string; note: string; state: 'running' | 'completed' | 'failed' | 'canceled'; at: number; end: number; stop?: boolean }
export interface RunView {
  seq: number; items: Item[]; asks: AskView[]; working: boolean; session?: string; model?: string; effort?: string; mode?: string; features?: Feature[]; rewind?: string[]; queue?: Queue; subs?: Sub[]; going?: Extract<Item, { k: 'you' }>[];   // going: what was sent here and is not in the chat or its queue yet
  usage?: { in: number; out: number; ctx?: number; max?: number; cost?: number }; exit?: number;
  price?: { line: string; tip: string };   // what it cost, beside the ring (cost.ts). Not the usage pane.
  goon?: { on: boolean; said: string; id?: string };
  failed?: boolean;   // an agent.error came and no turn has started since
  wait?: string;      // every program is out: the chat says until when
  since?: number;     // when it began to think or to compact, by this page's clock
  thought?: number;   // the tokens it thought since, by its program's own estimate
  wrote?: string;     // another chat wrote while the card stands
  compact?: { can: boolean; at?: number };   // its program knows /compact; where the Bakery set its chats to compact
}

// Those that count as the agent being at work: a server left running in a shell would otherwise keep it so for ever.
export const active = (l: readonly Sub[] = []): Sub[] => l.filter((x) => x.state === 'running' && x.kind !== 'shell');

export const empty = (): RunView => ({ seq: 0, items: [], asks: [], working: false });
// A turn that began with another chat's message and whose last words are only "Noted": there is nothing in it for the owner. at: that message. Where the turn ends in the list, or 0
// when it is not such a turn: it still runs, or it has an error, a card, a picture, a file, a page, or something it changed. An older error is such a text (paseo-chat.ts).
const ASKS = /Question$|PlanMode$|user_input/;   // the programs' own cards; bakery_ask is a kind
const plain = (i: Item): boolean => (i.k === 'text' && !i.text.startsWith('**Error:** ')) || i.k === 'think' || i.k === 'plan' || i.k === 'compact' || (i.k === 'tool' && !i.pics?.length && !i.page && !i.out && !i.edits.length && i.kind !== 'edit' && i.kind !== 'ask' && !ASKS.test(i.name));
const starts = (i: Item): boolean => i.k === 'you' || i.k === 'rules' || (i.k === 'told' && !!i.turn);
export function notedEnd(items: readonly Item[], at: number, working: boolean): number {
  const first = items[at]; if (first?.k !== 'told' || !first.turn) return 0;
  let end = at + 1; while (items[end] && !starts(items[end]!)) end++;
  const next = items[end], turn = items.slice(at + 1, end), last = turn.findLast((x) => x.k === 'text');
  return !(working && (!next || 'going' in next)) && last?.k === 'text' && last.done && saidNoted(last.text) && turn.every(plain) ? end : 0;
}
// The program is at it now: the status line says so, not Thinking.
export const compacting = (v: RunView): boolean => { const c = v.items.findLast((i) => i.k === 'compact'); return v.working && c?.k === 'compact' && c.state === 'running'; };

// ponytail: the oldest items go past this many (and an item's text past MAX_TEXT). A tool result for a dropped call is ignored. The older pages a
// reader asked for count too, and one that goes here is not read again: let the far end go page by page if a chat ever gets this long.
export const MAX_ITEMS = 50000, MAX_TEXT = 1024 * 1024;

const str = (v: unknown, max = 200000): string => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v.slice(0, 2000) : undefined);

const changedOf = (v: unknown): Changed[] => (Array.isArray(v) ? v : []).slice(0, 300).filter((f) => typeof f?.path === 'string').map((f) => ({
  path: str(f.path, 1000), plus: num(f.plus) ?? 0, minus: num(f.minus) ?? 0, ...(f.bin === true ? { bin: true } : {}), ...(f.secret === true ? { secret: true } : {}),
  ...(opt(f.vs) ? { vs: str(f.vs, 40) } : {}), ...(typeof f.src === 'string' && f.src.startsWith('/live/turn?') && !f.secret ? { src: str(f.src, 3000) } : {}),
}));
const picsOf = (v: unknown): { pics?: Pic[] } => { const l = Array.isArray(v) ? v.filter((p) => typeof p?.src === 'string' && (p.src.startsWith('/live/pic?') || p.src.startsWith('/live/show?'))).slice(0, 20).map((p) => ({ src: p.src, name: str(p.name, 200) })) : []; return l.length ? { pics: l } : {}; };

function lastOf<T extends Item['k']>(v: RunView, k: T, ok: (i: Extract<Item, { k: T }>) => boolean): Extract<Item, { k: T }> | undefined {
  for (let i = v.items.length - 1; i >= 0; i--) { const it = v.items[i]!; if (it.k === k && ok(it as Extract<Item, { k: T }>)) return it as Extract<Item, { k: T }>; }
  return undefined;
}
function push(v: RunView, it: Item): void {
  v.items.push(it);
  if (v.items.length > MAX_ITEMS) v.items.splice(0, v.items.length - MAX_ITEMS);
}

// A message shows at the press of Enter. It goes when the real one comes, in the chat or in the queue. Its seq is under zero, so it is never one of the chat's.
let sent = 0;
export function going(v: RunView, text: string, pics: Pic[] = []): number { const seq = -(++sent); (v.going ??= []).push({ k: 'you', seq, text, going: true, ...(pics.length ? { pics } : {}) }); return seq; }
export function gone(v: RunView, seq: number): void { v.going = v.going?.filter((x) => x.seq !== seq); if (!v.going?.length) delete v.going; }
// what is attached may stand after the words in the real one; one of pictures only has no words to know it by
const came = (v: RunView, text: string): void => { const x = v.going?.find((g) => text.trim().startsWith(g.text.trim())); if (x) gone(v, x.seq); };

// An older page of the chat, before what is there. Its rows count down from far under zero, so no number meets one that comes or one that is being
// sent, and what comes now never changes one of them.
export function prepend(v: RunView, events: readonly object[]): void {
  const l = events.reduce<RunView>((r, e, i) => reduce(r, { ...e, seq: i + 1 }), empty()).items, from = Math.min(-1e6, v.items[0]?.seq ?? 0) - l.length;
  l.forEach((it, i) => { it.seq = from + i; });
  v.items.unshift(...l);
}

// Folds one event into the view. An event whose seq is not past the view's is skipped (a replay and the live events overlap); an event
// with no seq counts only when it is the app's own "lost" exit. Never throws.
export function reduce(v: RunView, e: any): RunView {
  try {
    if (!e || typeof e !== 'object' || typeof e.t !== 'string') return v;
    const seq = e.seq;
    if (typeof seq === 'number' && Number.isFinite(seq)) { if (seq <= v.seq) return v; v.seq = seq; }
    else if (e.t !== 'agent.exit') return v;
    const at = typeof seq === 'number' && Number.isFinite(seq) ? seq : v.seq;
    switch (e.t) {
      case 'agent.you': came(v, str(e.text, MAX_TEXT)); push(v, { k: 'you', seq: at, text: str(e.text, MAX_TEXT), ...picsOf(e.pics), ...(opt(e.mid) ? { mid: opt(e.mid) } : {}) }); delete v.exit; break;
      case 'agent.text': case 'agent.think': {
        const k = e.t === 'agent.text' ? 'text' : 'think', msg = str(e.msg, 500), text = str(e.text, MAX_TEXT);
        const it = msg ? lastOf(v, k, (i) => i.msg === msg) : lastOf(v, k, (i) => i.msg === '' && !i.done);
        if (it) { if (it.text.length < MAX_TEXT) it.text = (it.text + text).slice(0, MAX_TEXT); it.done = e.done === true; if (opt(e.mid)) it.mid = opt(e.mid)!; if (num(e.ms)) it.ms = num(e.ms)!; if (it.k === 'think' && num(e.tokens)) it.tokens = num(e.tokens)!; }   // the engine names a message only once it is whole
        else push(v, { k, seq: at, msg, text, done: e.done === true, ...(opt(e.mid) ? { mid: opt(e.mid) } : {}), ...(k === 'think' && num(e.ms) ? { ms: num(e.ms)! } : {}), ...(k === 'think' && num(e.tokens) ? { tokens: num(e.tokens)! } : {}) });
        break;
      }
      case 'agent.tool': {
        const call = str(e.call, 500), name = str(e.name, 200), kind = str(e.kind, 20) || 'other', title = str(e.title, 2000) || name;
        const had = call ? lastOf(v, 'tool', (i) => i.call === call) : undefined;
        if (had) { had.name = name || had.name; had.kind = kind; had.title = title; had.input = e.input; }
        else push(v, { k: 'tool', seq: at, call, name, kind, title, input: e.input, edits: [] });
        break;
      }
      case 'agent.result': {
        const it = lastOf(v, 'tool', (i) => i.call === e.call);
        if (it) { it.ok = e.ok !== false; it.output = str(e.output, 70000); if (e.cut === true) it.cut = true; Object.assign(it, picsOf(e.pics)); if (typeof e.page === 'string' && e.page) it.page = e.page.slice(0, 2000); if (e.out) it.out = e.out as Handed; }
        break;
      }
      case 'agent.edit': {
        const file = str(e.file, 1000), diff = str(e.diff, MAX_TEXT), it = typeof e.call === 'string' ? lastOf(v, 'tool', (i) => i.call === e.call) : undefined;
        if (it) it.edits.push({ file, diff }); else push(v, { k: 'edit', seq: at, file, diff });
        break;
      }
      case 'agent.plan': {
        const items = (Array.isArray(e.items) ? e.items : []).slice(0, 200).map((x: any) => ({ text: str(x?.text, 1000), done: x?.done === true }));
        const it = lastOf(v, 'plan', (i) => i.seq > 0);   // one of an older page is how it was then
        if (it) it.items = items; else push(v, { k: 'plan', seq: at, items });
        break;
      }
      case 'agent.ask': {
        const ask = str(e.ask, 200);
        if (!ask || v.asks.some((a) => a.ask === ask)) break;
        const a: AskView = { ask, kind: str(e.kind, 20) || 'other', title: str(e.title, 2000), seq: at };
        for (const f of ['command', 'file', 'host'] as const) { const s = typeof e[f] === 'string' && e[f] ? str(e[f], 2e6) : ''; if (s) a[f] = s; }   // whole: a request that is cut hides what Allow allows
        if (Array.isArray(e.questions)) a.questions = e.questions;   // both shaped by paseo-link.ts
        if (Array.isArray(e.actions)) a.actions = e.actions;
        if (e.flow && typeof e.flow === 'object' && 'build' in e.flow && 'review' in e.flow && typeof e.flow.build === 'string' && typeof e.flow.review === 'string') a.flow = { build: e.flow.build.slice(0, 80), review: e.flow.review.slice(0, 80) };
        if (Array.isArray(e.options)) a.options = e.options.filter((o: unknown) => typeof o === 'string').slice(0, 50).map((o: string) => o.slice(0, 500));
        if (e.session === true) a.session = true;
        if (typeof e.paper?.kind === 'string' && typeof e.paper.id === 'string') a.paper = { kind: e.paper.kind, id: e.paper.id };
        const at_ = a.paper ? -1 : v.asks.findIndex((x) => x.paper); if (at_ < 0) v.asks.push(a); else v.asks.splice(at_, 0, a);   // one card is shown at a time: what holds the turn up comes first
        break;
      }
      case 'agent.asked': v.asks = v.asks.filter((a) => a.ask !== e.ask); break;
      case 'agent.answered': push(v, { k: 'answered', seq: at, ask: str(e.ask, 500), line: str(e.line, 400), ...(opt(e.by) && opt(e.name) ? { by: opt(e.by)!, name: opt(e.name)! } : {}) }); break;
      case 'agent.told': push(v, { k: 'told', seq: at, ...(e.turn === true ? { turn: true } : {}), parts: (Array.isArray(e.parts) ? e.parts : []).slice(0, 50).map((p: any) => ({ id: str(p?.id, 200), title: str(p?.title, 200), ended: str(p?.ended, 20), text: str(p?.text, MAX_TEXT) })) }); delete v.exit; break;
      case 'agent.wrote': v.wrote = opt(e.line); if (!v.wrote) delete v.wrote; break;
      case 'agent.turn': v.working = e.state === 'working'; if (v.working) { v.failed = false; delete v.exit; delete v.wait; } break;
      case 'agent.started': {
        const s = opt(e.session); if (s) v.session = s;
        for (const f of ['model', 'effort', 'mode'] as const) { const x = opt(e[f]); if (x) v[f] = x; }
        if (e.effort === '') delete v.effort;   // this model has none
        if (Array.isArray(e.features)) v.features = e.features;
        if (Array.isArray(e.rewind)) v.rewind = e.rewind;
        delete v.exit;
        break;
      }
      case 'agent.queue': { const q = e.queue as Queue | undefined; v.queue = Array.isArray(q?.list) ? q : undefined; for (const m of v.queue?.list ?? []) came(v, str(m?.text, MAX_TEXT)); break; }
      case 'agent.subs': v.subs = Array.isArray(e.list) ? e.list : []; break;
      case 'agent.usage': {
        const u: NonNullable<RunView['usage']> = { in: num(e.in) ?? 0, out: num(e.out) ?? 0 };
        for (const f of ['ctx', 'max', 'cost'] as const) { const x = num(e[f]); if (x !== undefined) u[f] = x; }
        if (u.cost === 0 && (v.usage?.cost ?? 0) > 0) u.cost = v.usage!.cost!;   // a crash sends zero; the last price stands
        v.usage = u;
        break;
      }
      case 'agent.price': v.price = e.price && (e.price.line || e.price.tip) ? { line: str(e.price.line, 40), tip: str(e.price.tip, 300) } : undefined; if (!v.price) delete v.price; break;
      case 'agent.goon': {
        const id = opt(e.goon?.id);
        v.goon = e.goon && typeof e.goon === 'object' ? { on: e.goon.on === true, said: str(e.goon.said, 300), ...(id ? { id } : {}) } : undefined;
        if (!v.goon) delete v.goon;
        break;
      }
      case 'agent.changes': push(v, { k: 'changes', seq: at, turn: str(e.turn, 100), shared: e.shared === true, files: changedOf(e.files),
        commits: (Array.isArray(e.commits) ? e.commits : []).slice(0, 100).map((c: any) => ({ short: str(c?.short, 40), subject: str(c?.subject, 1000), files: changedOf(c?.files) })) }); break;
      case 'agent.error': push(v, { k: 'error', seq: at, where: str(e.where, 200), message: str(e.message, 20000) }); v.failed = true; break;
      case 'agent.compact': {
        // one row for a start and its end; the start may have left the window, so the end finds it too
        const from = num(e.from) ?? 0, end = num(e.end), state = e.state === 'done' || e.state === 'failed' ? e.state : 'running', pre = num(e.pre), post = num(e.post), ms = num(e.ms);
        const got = { from, state, ...(end !== undefined ? { end } : {}), ...(pre ? { pre } : {}), ...(post ? { post } : {}), ...(ms ? { ms } : {}) } as const;
        const it = lastOf(v, 'compact', (i) => i.from === from || (end !== undefined && i.end === end));
        if (it) Object.assign(it, got, { from: it.from }); else push(v, { k: 'compact', seq: at, ...got });
        break;
      }
      case 'agent.rules': push(v, { k: 'rules', seq: at, n: num(e.n) ?? 0 }); break;
      case 'agent.compactable': { const c = num(e.at); v.compact = { can: e.can === true, ...(c ? { at: c } : {}) }; break; }
      case 'agent.since': v.since = num(e.since); if (!v.since) delete v.since; v.thought = num(e.tokens); if (!v.thought) delete v.thought; break;
      case 'agent.wait': v.wait = str(e.text, 80); break;
      case 'agent.exit': v.exit = num(e.code) ?? -1; v.asks = []; v.working = false; break;
    }
  } catch { /* a malformed event changes nothing */ }
  return v;
}
