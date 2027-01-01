// The agent pane: the Bakery's own screen for one agent, inside a pane of the space panel. Never a terminal UI.
// The space panel makes one for each agent pane it shows and keeps it while the pane stays in its tab.
//
// Interface (wave 2 fills the body behind it and keeps these signatures):
//   AgentApi    what the panel gives it
//   AgentPane   what it gives back: its body, the extra header controls, and the calls the panel makes
//   agentPane(thread, api): AgentPane
//   guardOf(state, thread): boolean   pure: true while the pane shows a decision button (Allow once, Deny) in that state.
//                                     The panel's guard asks it for every agent pane on screen, so it must match what is drawn.
// State it owns: the draft of each agent (module wide, so it survives the pane, the tab and the panel going away).
// It changes the store only through the store's own calls (resolveApproval, sendLine, stopAgent, setRuntime, deleteSession).
// Agents end only by Stop (idle, kept) and Delete session (in the pane's menu), each pressed twice; closing a pane never ends one.
//
// A real agent (a thread with `real`, when window.bakery.agents is there) draws from its run, the store's RunView (runOf, onRun) that agent-run.ts
// folds out of the runner's events, and calls window.bakery.agents and window.bakery.git. A demo agent keeps the store's lines.
// Agent text is untrusted: every node here is built with textContent, nothing is HTML, no image is loaded and no link is followed.
import { twice } from './twice.ts';
import { markPressed, mayCompact, mayGo, takeFresh, unmarkPressed } from './go-on.ts';
import { agentOptions, openOptions } from './options.ts';
import { chatFence } from './fence.ts';
import { bake } from './bake-icons.ts';
import { openMenu } from './menu.ts';
import type { Menu, Part, Row } from './menu.ts';
import { md, picture, sealed } from './rich.ts';
import type { Ctx } from './rich.ts';
export { md } from './rich.ts';
import { h, lineUp, noLoad, onPhone } from './el.ts';
import { iconEl, markEl } from './marks.ts';
import { attach, chatBar, extrasOf, LATE, srcOf } from './chat-bar.ts';
import type { Chip, When } from './chat-bar.ts';
import { pill } from './kit.ts';
import type { Pill } from './kit.ts';
import { flowCard } from './flow-card.ts';
import { compacting, empty, holds, notedEnd } from './agent-run.ts';
import { lookPaper } from './paper-place.ts';
import { answersOf, keepAnswers, unsent } from './unsent.ts';
import { about, offerOf, ringOf, sizes, tokens } from './compact.ts';
export { ringOf };
import type { AskView, Changed, Feature, Handed, Item, RunView } from './agent-run.ts';
import { lasts, subBox } from './subs.ts';
import { crewLabel, crewRows, crewView, setCrewView } from './crew-line.ts';
import { ago, span } from './units.ts';
import type { CrewRow, CrewView } from './crew-line.ts';
import { born } from './live.ts';
import { hunkLines } from './hunk-lines.ts';
import { chatFind } from './chat-find.ts';
import { answerAgent, deleteSession, markOf, markSet, onRun, resolveApproval, runOf, sendLine, sending, setRuntime, stopAgent } from './store.ts';
import { HOME, RUNTIMES } from './types.ts';
import type { Approval, Line, NavKind, State, Thread } from './types.ts';

export interface AgentApi {
  state(): State;
  nav(kind: NavKind, id: string): void;   // links: machine (only shown when it is not this one), thread
}
export interface AgentPane {
  el: HTMLElement;          // the pane body: timeline transcript, what it does now, the agents strip, the approval dock, the composer
  head: HTMLElement[];      // the pane header's own part, the one header row of the pane: the identity (state mark, title, runtime, review) and the menu with Delete session
  state(s: State): void;    // the store changed: redraw what changed, keep the draft, the scroll and the focus
  line(s: State, ev: { thread: string; line: Line }): void;   // a delta: one line was added to some agent (maybe not this one)
  focus(): void;            // the composer takes the keyboard
  place(): void;            // it was put into the page again, which sends a transcript to its top: back to where it was
  dispose(): void;          // the pane goes away; the agent and its draft stay
  find(): void;             // ⌘F: the find row over the transcript, with the words picked in it when there are some
  rows(f: (m: () => Menu | null) => Part[]): void;   // what the pane adds to the menu, after the agent's own: where it lies
}

const drafts = unsent('chat');
const MAX_ROWS = 200, MAX_SEND = 4000, MAX_REAL = 100000;   // MAX_SEND is the store's own ceiling
const VERB: Record<string, string> = { Run: 'Running', Edit: 'Editing', Read: 'Reading' };

export const guardOf = (s: State, thread: string): boolean => s.approvals.some((a) => a.thread === thread);   // a real agent's asks are approvals too (store.ts)

// What it is doing now: the last tool it ran while it works; nothing while it waits for the person (the card says it). A line
// from the person or a tool line it did not run (Stopped, Allowed once, Denied) since then means it is thinking.
function doing(t: Thread): string {
  if (t.status !== 'working') return '';
  const l = t.lines.findLast((x) => x.kind !== 'agent');
  return l?.kind === 'tool' && l.label && VERB[l.label] ? `${VERB[l.label]} ${l.text}` : 'Thinking';
}

// ---- real agents: the bridge and the pure pieces the timeline is made of
type Res = { ok: boolean; data?: any; error?: unknown };
const bk = (): any => (globalThis as any).window?.bakery;
const call = async (ns: 'agents' | 'git', op: string, ...a: unknown[]): Promise<Res> => {
  try {
    const f = bk()?.[ns]?.[op];
    if (typeof f !== 'function') return { ok: false, error: 'not available' };
    const r = await f(...a);
    return r && typeof r === 'object' && 'ok' in r ? r : { ok: false, error: 'no answer' };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
};
const said = (e: unknown): string => {
  const t = typeof e === 'string' ? e : e instanceof Error ? e.message : e == null ? '' : JSON.stringify(e);
  return t.split('\n').map((l) => l.trim()).filter(Boolean).pop() || 'failed';
};
// A real agent is one the store got from the app (store.ts setRealAgents); its run is the store's view of it (runOf), replayed once and then live.
const isReal = (t: Thread | undefined): boolean => !!t?.real && !!bk()?.agents;

// The installed runtimes (modes and models by runtime) of a machine, asked once and shared.
const rtCache = new Map<string, Promise<any[]>>();
export const runtimes = (machine: string): Promise<any[]> => {
  const has = rtCache.get(machine), p = has ?? call('agents', 'runtimes', machine).then((r) => { const l = r.ok && Array.isArray(r.data) ? r.data : []; if (!l.length) rtCache.delete(machine); return l; });
  if (!has) rtCache.set(machine, p);
  return p;
};
const MODE: Record<string, string> = { ask: 'Ask', plan: 'Plan', edits: 'Accept edits', auto: 'Auto', dontask: "Don't ask", full: 'Full access' };
export const hasDraft = (thread: string): boolean => !!drafts.get(thread)?.trim();
export const isLive = (): boolean => !!bk()?.agents?.follow;   // Paseo's agents (live.ts)
const KIND: Record<string, [string, string, string]> = {   // glyph, label, what it does now
  run: ['▶', 'Run', 'Running'], edit: ['✎', 'Edit', 'Editing'], read: ['◫', 'Read', 'Reading'], search: ['⌕', 'Search', 'Searching'],
  web: ['◎', 'Web', 'Fetching'], agent: ['◆', 'Agent', 'Delegating'],
  look: ['⌕', 'Look', 'Looking'], show: ['◫', 'Show', 'Showing'], ask: ['•', 'Ask', 'Asking'], start: ['◆', 'Start', 'Starting'], tell: ['•', 'Tell', 'Telling'], output: ['◫', 'Output', 'Handing over'], close: ['◆', 'Close', 'Closing'],
};
const kindOf = (k: string) => KIND[k] ?? ['•', 'Tool', 'Working on'];
const ASKS: Record<string, string> = { command: 'Run', edit: 'Edit', network: 'Network', question: 'Question', plan: 'Plan', paper: 'Change waits', other: 'Ask' };

// What it is doing now, from the run: the tool still open, else thinking; nothing while it waits for the person or rests.
function doingOf(v: RunView): string {
  if (holds(v)) return '';
  if (v.wait) return v.wait;
  if (!v.working) return '';
  if (compacting(v)) return 'Compacting';
  const t = v.items.findLast((i) => i.k === 'tool' && i.ok === undefined && i.seq > 0);   // one of an older page is not at it any more
  return t && t.k === 'tool' ? `${kindOf(t.kind)[2]} ${t.title}` : 'Thinking';
}

// What stands beside Thinking and Compacting: how long so far, and of a compaction the tokens of the chat that is made shorter, as its program told them. Claude
// also says what it thinks so far, an estimate of its own (engine/server/count.ts); any other program has the time alone. Not in the first three seconds: while an answer is written its last piece is never older.
export function sofarOf(v: RunView, doing: string, now = Date.now()): string {
  const ms = now - (v.since ?? now); if (ms < 3000) return '';
  return doing === 'Thinking' ? [span(ms), about(v.thought)].filter(Boolean).join(' · ') : doing === 'Compacting' ? [span(ms), tokens(v.usage?.ctx)].filter(Boolean).join(' · ') : '';
}

// A unified diff as hunks (what git-view draws). Lines before the first @@ that are file headers are dropped; bare +/- lines make one hunk.
interface DH { id: string; header: string; lines: { k: ' ' | '+' | '-'; t: string }[]; plus: number; minus: number }
export function parseDiff(diff: string): DH[] {
  const out: DH[] = [];
  let cur: DH | undefined;
  for (const l of diff.replace(/\r\n?/g, '\n').split('\n')) {
    if (l.startsWith('@@')) { cur = { id: String(out.length), header: l, lines: [], plus: 0, minus: 0 }; out.push(cur); continue; }
    if (!cur) {
      if (!l || /^(diff |index |--- |\+\+\+ |new file|deleted file|similarity|rename|old mode|new mode|Binary)/.test(l)) continue;
      cur = { id: '0', header: '', lines: [], plus: 0, minus: 0 }; out.push(cur);
    }
    const c = l[0];
    if (c === '+') { cur.lines.push({ k: '+', t: l.slice(1) }); cur.plus++; }
    else if (c === '-') { cur.lines.push({ k: '-', t: l.slice(1) }); cur.minus++; }
    else if (c === ' ') cur.lines.push({ k: ' ', t: l.slice(1) });
  }
  return out;
}
const base = (f: string) => f.slice(f.lastIndexOf('/') + 1);
const tally = (l: { plus: number; minus: number }[]) => [h('span', { class: 'good' }, `+${l.reduce((n, x) => n + x.plus, 0)}`), h('span', { class: 'bad' }, `−${l.reduce((n, x) => n + x.minus, 0)}`)];
const hunksOf = (l: { diff: string }[]) => l.flatMap((e) => parseDiff(e.diff));
const short = (v: unknown): string => { const t = typeof v === 'string' ? v : JSON.stringify(v) ?? ''; return t.length > 300 ? `${t.slice(0, 300)}…` : t; };

// What each part of an item says about itself, so a part is drawn again only when it changed (text only grows, so a length stands for it).
function sigOf(it: Item, v: RunView, ver: number): string {
  switch (it.k) {
    case 'you': return `${it.text.length}|${it.mid ?? ''}`;
    case 'text': return `${it.text.length}|${it.done}|${it.mid ?? ''}`;
    case 'think': return `${it.text.length}|${it.done}|${it.ms}|${it.tokens}|${ver}`;
    case 'tool': return `${it.pics?.length ?? 0}|${it.page ?? ''}|${it.ok}|${it.cut}|${it.output?.length ?? 0}|${it.title}|${it.edits.map((e) => e.diff.length).join()}|${v.working}|${ver}`;
    case 'edit': return `${it.diff.length}|${ver}`;
    case 'plan': return JSON.stringify(it.items);
    case 'error': return it.message;
    case 'changes': return `${ver}`;
    case 'answered': return it.line;
    case 'compact': return `${it.state}|${it.pre}|${it.post}|${it.ms}`;
    case 'told': return `${ver}`;
    default: return '';
  }
}

// The items of a real agent's run as nodes: each is built once and again only when it changed (so a scrolled output stays put). The agent pane's transcript and the Baker
// widget's both use it. ctx: git() is the folder Keep and Undo run git in, err(text) shows a failure, redraw() is called after a part was opened or shut.
export function itemNodes(run: () => RunView, ctx: { git(): string; err(t: string): void; redraw(): void; rich?: Ctx; open?(chat: string): void; tools?(it: Extract<Item, { k: 'you' | 'text' }>): HTMLElement[] }) {
  type Mark = { s: 'busy' | 'kept' | 'undone'; token?: string };
  const pref = new Map<number, boolean>(), vers = new Map<number, number>(), marks = new Map<string, Mark>(), nodes = new Map<number, { sig: string; el: HTMLElement }>();
  const projectOf = ctx.git, showErr = ctx.err;
  const bump = (seq: number) => { vers.set(seq, (vers.get(seq) ?? 0) + 1); ctx.redraw(); };
  const toggle = (seq: number, now: boolean) => { pref.set(seq, !now); bump(seq); nodes.get(seq)?.el.querySelector<HTMLElement>('[data-k="toggle"]')?.focus({ preventScroll: true }); };

  function editCard(seq: number, key: string, file: string, diff: string): HTMLElement {
    const hs = parseDiff(diff), plus = hs.reduce((n, x) => n + x.plus, 0), minus = hs.reduce((n, x) => n + x.minus, 0), st = marks.get(key);
    const set = (m: Mark | undefined) => { if (m) marks.set(key, m); else marks.delete(key); bump(seq); };
    const act = async (what: 'stage' | 'discard') => {
      if (marks.get(key)?.s === 'busy') return;
      set({ s: 'busy' });
      const r = await call('git', what, projectOf(), file);
      if (!r.ok) { set(undefined); showErr(said(r.error)); return; }
      set(what === 'stage' ? { s: 'kept' } : { s: 'undone', token: typeof r.data?.undo === 'string' ? r.data.undo : '' });
    };
    const btn = (k: string, cls: string, text: string, fn: () => void) => { const b = h('button', { class: `k-btn sm ${cls}`, type: 'button', 'data-k': k }, text); b.addEventListener('click', fn); return b; };
    const busy = st?.s === 'busy';
    const acts = isLive() ? []   // Undo here takes back every change of the file, and a live chat holds old edits: the Changes drawer does it by hunk
      : st?.s === 'kept' ? [h('span', { class: 'good', 'data-k': 'kept' }, 'Kept ✓')]
      : st?.s === 'undone' ? [h('span', { class: 'bad', 'data-k': 'undone' }, 'Undone'), ...(st.token ? [btn('restore', 'ghost', 'Restore', () => {
        const token = st.token!;
        set({ s: 'busy' });
        void call('git', 'restore', projectOf(), token).then((r) => { if (r.ok) set(undefined); else { set({ s: 'undone', token }); showErr(said(r.error)); } });
      })] : [])]
      : [btn('keep', 'go', '✓ Keep', () => { void act('stage'); }), btn('undo', 'ghost', '✗ Undo', () => { void act('discard'); })];
    if (busy) for (const b of acts) b.setAttribute('disabled', '');
    return h('div', { class: 'ecard', 'data-file': file },
      h('div', { class: 'ehd' }, h('span', { class: 'efile', title: file }, base(file)), h('span', { class: 'good' }, `+${plus}`), h('span', { class: 'bad' }, `−${minus}`), h('span', { class: 'grow' }), ...acts),
      body(hs));
  }
  const body = (hs: ReturnType<typeof parseDiff>) => h('div', { class: 'ebody' }, ...hs.map((x) => h('div', { class: 'hunk ehunk' }, ...(x.header ? [h('div', { class: 'hh' }, x.header)] : []), hunkLines(x))));

  // What a turn changed beside its edit tools, and each commit it made: a row a file, which opens its diff (asked of the desk once). A secret's name only.
  const diffs = new Map<string, { diff?: string; error?: string }>(), opened = new Set<string>();
  function changedRows(seq: number, key: string, files: Changed[]): HTMLElement[] {
    return files.flatMap((f) => {
      const id = `${key}:${f.path}`, can = !!f.src && !onPhone(), on = can && opened.has(id), got = diffs.get(id);
      const row = h(can ? 'button' : 'div', { class: 'ehd crow', 'data-file': f.path, ...(can ? { type: 'button', 'data-k': 'file', 'aria-expanded': String(on) } : {}) },
        h('span', { class: 'efile', title: f.path }, f.path), ...(f.vs ? [h('span', { class: 'mute', title: `Against commit ${f.vs}` }, `vs ${f.vs}`)] : []),
        ...(f.secret || f.bin ? [] : [h('span', { class: 'good' }, `+${f.plus}`), h('span', { class: 'bad' }, `−${f.minus}`)]));
      if (can) row.addEventListener('click', () => {
        if (on) opened.delete(id);
        else if ((opened.add(id), !got)) void fetch(f.src!).then((r) => r.json().then((d) => (r.ok && typeof d?.diff === 'string' ? { diff: d.diff } : { error: String(d?.error ?? 'It did not load') })))
          .catch(() => ({ error: 'The desk did not answer' })).then((g) => { diffs.set(id, g); bump(seq); });
        bump(seq);
      });
      return [row, ...(on ? [got?.diff !== undefined ? body(parseDiff(got.diff)) : h('div', { class: 'ebody cwait' }, got?.error ?? '…')] : [])];
    });
  }
  // Shut it is one line, as a tool's card is: what changed and how much. Open it lists the files.
  function changedCard(seq: number, k: string, id: string, label: string, title: string, files: Changed[], inside = () => changedRows(seq, id, files)): HTMLElement {
    const on = opened.has(id), hd = h('button', { class: 'thd', type: 'button', 'data-k': 'files', 'data-id': id, 'aria-expanded': String(on) },
      h('span', { class: 'tg', 'aria-hidden': 'true' }, '±'), h('span', { class: 'tl' }, label), h('span', { class: 'tt', title }, title), ...tally(files));
    hd.addEventListener('click', () => { if (on) opened.delete(id); else opened.add(id); bump(seq); nodes.get(seq)?.el.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus({ preventScroll: true }); });
    return h('div', { class: 'ecard ccard', 'data-k': k }, hd, ...(on ? inside() : []));
  }
  // Several commits of a turn are one line too: open, a line each.
  const commitCards = (it: Extract<Item, { k: 'changes' }>) => it.commits.map((c) => changedCard(it.seq, 'commit', `${it.turn}:${c.short}`, `Commit ${c.short}`, c.subject, c.files));
  const changesCard = (it: Extract<Item, { k: 'changes' }>): HTMLElement => h('div', { class: 'it changesit' },
    ...(it.files.length ? [changedCard(it.seq, 'changed', it.turn, it.shared ? 'Changed in this folder' : 'Changed this turn', it.files.length === 1 ? it.files[0]!.path : `${it.files.length} files`, it.files)] : []),
    ...(it.commits.length > 1 ? [changedCard(it.seq, 'commits', `${it.turn}:commits`, it.shared ? 'Committed in this folder' : 'Committed this turn', `${it.commits.length} commits`, it.commits.flatMap((c) => c.files), () => commitCards(it))] : commitCards(it)));

  function toolItem(it: Extract<Item, { k: 'tool' }>, v: RunView): HTMLElement {
    const [glyph, label] = kindOf(it.kind), running = it.ok === undefined && v.working, bakery = ({ look: 'find', show: 'image', ask: 'issue', start: 'agent', tell: 'agent', close: 'agent' })[it.kind];
    const inp = it.input, cmd = typeof inp === 'string' ? inp : inp && typeof inp === 'object' ? (inp as any).command : undefined;
    const edits = isLive() ? it.edits : [];   // a live chat's diffs open with their call's row
    const can = !!((inp != null && (typeof inp !== 'object' || Object.keys(inp).length)) || it.output || it.cut || edits.length), open = can && (pref.get(it.seq) ?? false);
    const input = (onPhone() && !open) || inp == null || (typeof inp === 'object' && !Object.keys(inp).length) ? null
      : typeof cmd === 'string' && (typeof inp === 'string' || it.kind === 'run') ? h('pre', { class: 'tin cmd' }, cmd)
        : typeof inp === 'object' ? h('div', { class: 'tin kv' }, ...Object.entries(inp as object).map(([k, x]) => h('div', {}, h('span', { class: 'k' }, `${k}: `), short(x)))) : h('pre', { class: 'tin cmd' }, short(inp));
    const output = onPhone() && !open ? null : it.output ? h('pre', { class: 'tout' }, it.output, ...(it.cut ? [h('span', { class: 'cut', title: 'Cut' }, '…')] : [])) : it.cut ? h('pre', { class: 'tout' }, h('span', { class: 'cut', title: 'Cut' }, '…')) : null;
    const dot = h('span', { class: `tdot ${running ? 'run' : it.ok === true ? 'ok' : it.ok === false ? 'no' : 'idle'}`, 'aria-label': running ? 'running' : it.ok === true ? 'ok' : it.ok === false ? 'failed' : 'ended' });
    const hd = h(can ? 'button' : 'div', { class: 'thd', ...(can ? { type: 'button', 'data-k': 'toggle', 'aria-expanded': String(open) } : {}) },
      h('span', { class: 'tg', 'aria-hidden': 'true' }, bakery ? bake(bakery, 1) : glyph), h('span', { class: 'tl' }, label), h('span', { class: 'tt', title: it.title }, it.title), ...(edits.length ? tally(hunksOf(edits)) : []), dot);
    if (can) hd.addEventListener('click', () => toggle(it.seq, open));
    const card = h('div', { class: `tcard${open ? ' open' : ''}`, 'data-call': it.call, 'data-kind': it.kind }, hd, ...(open && (input || output) ? [h('div', { class: 'tbody' }, ...(input ? [input] : []), ...(output ? [output] : []))] : []), ...(open ? edits.map((e) => body(parseDiff(e.diff))) : []));
    return h('div', { class: `it tool${it.ok === true ? ' ok' : it.ok === false ? ' err' : running ? ' run' : ''}` }, card, ...pics(it.pics), ...pageOf(it.page), ...(it.out ? [handed(it.out)] : []), ...(edits.length ? [] : it.edits).map((e, i) => editCard(it.seq, `${it.seq}-${i}`, e.file, e.diff)));
  }

  // What another chat said: one shut line each, who it was and how it ended, or how its words begin. Open: its name, which leads to that chat, and its words.
  const toldItem = (it: Extract<Item, { k: 'told' }>): HTMLElement => h('div', { class: 'it told' }, ...it.parts.map((p) => {
    const name = p.title || 'Another chat', bad = p.ended === 'Failed';
    const who = ctx.open ? h('button', { class: 'link', type: 'button', 'data-k': 'told-by' }, name) : null; who?.addEventListener('click', () => ctx.open!(p.id));
    return h('details', { class: 'grp' }, h('summary', bad ? { class: 'fail' } : {}, `${p.ended ? `${bad ? '✗' : p.ended === 'Stopped' ? '■' : '✓'} ` : ''}${name} · ${p.ended || p.text.trimStart().split('\n', 1)[0]!.slice(0, 300)}`),
      ...(who ? [h('div', { class: 'answered' }, who)] : []), ...(p.text ? [h('div', { class: 'md' }, ...md(p.text, ctx.rich))] : []));
  }));

  const pics = (l?: { src: string; name: string }[]) => (l?.length ? [h('div', { class: 'pics' }, ...l.map((p) => picture(p.src, p.name)))] : []);
  const handed = (o: Handed) => { const at = h('div'); void import('./media.ts').then((m) => m.card(at, o, sealed), () => at.append(noLoad(o.name))); return at; };
  const pageOf = (url?: string) => {
    if (!url) return [];
    let local = false; try { const u = new URL(url); local = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1'); } catch { /* keep Open */ }
    const addr = h('span', { class: 'addr', title: url }, url);
    if (onPhone() && local) return [h('div', { class: 'showpage' }, addr)];
    const open = h('button', { class: 'k-btn sm', type: 'button', 'data-k': 'open-page' }, 'Open');
    open.addEventListener('click', () => { window.open(url, '_blank', 'noopener,noreferrer'); });
    return [h('div', { class: 'showpage' }, addr, open)];
  };
  function build(it: Item, v: RunView): HTMLElement {
    switch (it.k) {
      case 'you': return h('div', { class: `you it${it.going ? ' going' : ''}` }, it.text, ...pics(it.pics), ...(it.going ? [h('span', { class: 'spin', role: 'status', 'aria-label': 'Sending', title: 'Sending' }, '◐')] : ctx.tools?.(it) ?? []));
      case 'text': return h('div', { class: 'md it' }, ...md(it.text, ctx.rich), ...(it.done ? ctx.tools?.(it) ?? [] : []));
      case 'think': {
        const can = !!it.text.trim(), open = can && (pref.get(it.seq) ?? !it.done);
        const hd = h(can ? 'button' : 'div', { class: 'thinkhd', ...(can ? { type: 'button', 'data-k': 'toggle', 'aria-expanded': String(open) } : {}) }, h('span', { 'aria-hidden': 'true' }, '◌'), h('span', { class: it.done ? 'tl' : 'tl shim' }, [['Thinking', span(it.ms ?? 0)].filter(Boolean).join(' '), about(it.tokens)].filter(Boolean).join(' · ')));
        if (can) hd.addEventListener('click', () => toggle(it.seq, open));
        return h('div', { class: 'it think' }, hd, ...(open ? [h('div', { class: 'thinkbody' }, it.text)] : []));
      }
      case 'tool': return toolItem(it, v);
      case 'edit': return isLive() ? toolItem({ k: 'tool', seq: it.seq, call: '', name: 'edit', kind: 'edit', title: it.file, input: null, ok: true, edits: [it] }, v) : h('div', { class: 'it editit' }, editCard(it.seq, `${it.seq}`, it.file, it.diff));
      case 'plan': return h('div', { class: 'it planit' }, h('div', { class: 'pcard' }, h('div', { class: 'cap' }, 'Plan'),
        ...it.items.map((x) => h('div', { class: `prow${x.done ? ' done' : ''}` }, h('span', { class: 'pg', 'aria-hidden': 'true' }, x.done ? '✓' : '·'), h('span', {}, x.text)))));
      case 'changes': return changesCard(it);
      case 'answered': return h('div', { class: 'it' }, answeredLine(it, ctx.open));
      case 'told': return toldItem(it);
      // while it runs the status line says it; when it is over, one quiet row across the thread
      case 'compact': {
        if (it.state === 'running') return h('div', { hidden: '' });
        const size = it.state === 'done' ? [sizes(it.pre, it.post), span(it.ms ?? 0)].filter(Boolean).join(' · ') : '';
        return h('div', { class: 'it qrow', 'data-k': it.state === 'done' ? 'compacted' : 'compact-failed' }, h('span', {}, it.state === 'done' ? 'Compacted' : 'Compacting failed'), ...(size ? [h('span', { class: 'n' }, size)] : []));
      }
      case 'rules': return h('div', { class: 'it qrow', 'data-k': 'rules-given' }, h('span', {}, it.n === 1 ? '1 rule given back' : `${it.n} rules given back`));
      case 'error': return h('div', { class: 'it err errit', title: it.where }, h('span', { class: 'bad', 'aria-hidden': 'true' }, '✗'), h('span', { class: 'em' }, it.message));
    }
    return h('div', { class: 'it' });
  }

  return {
    node(it: Item): HTMLElement {
      const v = run(), sg = sigOf(it, v, vers.get(it.seq) ?? 0), n = nodes.get(it.seq);
      if (n && n.sig === sg) return n.el;
      const el = build(it, v);
      nodes.set(it.seq, { sig: sg, el });
      return el;
    },
    keep(seqs: Set<number>) { for (const k of [...nodes.keys()]) if (!seqs.has(k)) nodes.delete(k); },
  };
}

// "Answered by orc: …", where the card stood. The name opens that chat.
export function answeredLine(a: { line: string; by?: string; name?: string }, open?: (chat: string) => void): HTMLElement {
  const pre = `Answered by ${a.name}`;
  if (!a.by || !a.name || !open || !a.line.startsWith(pre)) return h('div', { class: 'answered' }, a.line);
  const b = h('button', { class: 'link', type: 'button', 'data-k': 'answered-by' }, a.name);
  b.addEventListener('click', () => open(a.by!));
  return h('div', { class: 'answered' }, 'Answered by ', b, a.line.slice(pre.length));
}
// The card of one request, with the answers it takes: the pane's dock, and the phone's inbox. say: what was answered; rich: links and pictures of a plan.
export type Say = (a: AskView, decision: string, text?: string) => void;
export function askCard(a: AskView, say: Say, rich?: Ctx): HTMLElement {
  const flow = flowCard(a, say); if (flow) return flow;
  const head = h('div', { class: 'ahd' }, h('span', { class: 'need', 'aria-hidden': 'true' }, '!'), h('span', { class: 'cap' }, (a.questions?.length ?? 0) > 1 ? `${a.questions!.length} questions` : ASKS[a.kind] ?? 'Ask'));
  const q = a.ask.startsWith('ask-') ? null : h('div', { class: 'q' }, a.title);
  const box = (...kids: Node[]) => h('div', { class: 'acard', 'data-ask': a.ask, role: 'group', 'aria-label': 'Needs You' }, head, ...(q ? [q] : []), ...kids);
  if (a.questions) return questionCard(a, box, say, rich);
  if (a.kind === 'question') {
    const opts = (a.options ?? []).map((o) => { const b = h('button', { class: 'k-btn ghost', type: 'button', 'data-option': o }, o); b.addEventListener('click', () => say(a, 'allow', o)); return b; });
    const field = h('textarea', { class: 'ans', rows: '1', 'data-k': 'answer-text', 'aria-label': 'Answer', maxlength: String(MAX_REAL) }), go = h('button', { class: 'k-btn warn', type: 'button', 'data-k': 'answer' }, 'Answer');
    const reply = () => { if (field.value.trim()) say(a, 'allow', field.value); };
    field.value = answersOf(a.ask, a.title)?.texts[0] ?? '';
    field.addEventListener('input', () => keepAnswers(a.ask, a.title, { picks: [], texts: [field.value] }));
    field.addEventListener('input', () => inSight(field));
    go.addEventListener('click', reply);
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !onPhone()) { e.preventDefault(); reply(); } });
    return box(...(opts.length ? [h('div', { class: 'row' }, ...opts)] : []), h('div', { class: 'row' }, field, go));
  }
  const mk = (cls: string, text: string, decision: string, tip?: string) => { const b = h('button', { class: `k-btn ${cls}`, type: 'button', 'data-decide': decision, ...(tip ? { title: tip } : {}) }, text); b.addEventListener('click', () => say(a, decision)); return b; };
  const where = a.file ?? a.host;
  if (a.actions) return box(...(a.command ? [a.kind === 'plan' ? h('div', { class: 'plan md' }, ...md(a.command, rich)) : h('div', { class: a.paper ? 'why' : 'cmd' }, a.command)] : []), h('div', { class: 'row' }, ...(a.paper && !onPhone() ? [mk('ghost', 'Look', 'look')] : []), ...a.actions.map((x) => mk(x.ok ? 'warn' : 'ghost', x.label, `action:${x.id}`, a.kind === 'network' && x.id === 'everywhere' ? 'Allow in every project on this machine' : undefined))));
  return box(...(a.command ? [a.kind === 'plan' ? h('div', { class: 'plan md' }, ...md(a.command, rich)) : h('div', { class: 'cmd' }, a.command)] : []), ...(where ? [h('div', { class: 'where' }, where)] : []),
    h('div', { class: 'row' }, mk('warn', 'Allow once', 'allow', 'Y'), ...(a.session ? [mk('', 'Allow for session', 'allow-session')] : []), mk('ghost', 'Deny', 'deny', 'N')));
}
// A field that grew in a card that scrolls: its last line stays above the card's buttons.
const inSight = (f: HTMLElement) => f.scrollIntoView?.({ block: 'nearest' });
// Every question of the request on one card. One that takes a single pick is answered by the press; anything more is sent with Answer.
function questionCard(a: AskView, box: (...kids: Node[]) => HTMLElement, say: Say, rich?: Ctx): HTMLElement {
  const qs = a.questions!, sign = JSON.stringify(qs.map((q) => [q.q, q.options.map((o) => o.label)])), had = answersOf(a.ask, sign);   // what was picked and typed before the page was loaded anew
  const picks = qs.map((q, i) => new Set((had?.picks[i] ?? []).filter((n) => n in q.options))), texts = qs.map((_q, i) => had?.texts[i] ?? ''), quick = qs.length === 1 && !qs[0]!.many;
  const full = () => qs.every((q, i) => picks[i]!.size > 0 || !!texts[i]!.trim() || q.empty), reply = () => { if (full()) say(a, 'allow', JSON.stringify({ picks: picks.map((p) => [...p]), texts })); };
  const go = h('button', { class: 'k-btn warn', type: 'button', 'data-k': 'answer' }, 'Answer'), no = h('button', { class: 'k-btn ghost', type: 'button', 'data-decide': 'deny' }, 'Dismiss');
  const ready = () => go.toggleAttribute('disabled', !full()), keep = () => { ready(); keepAnswers(a.ask, sign, { picks: picks.map((p) => [...p]), texts }); };
  go.addEventListener('click', reply); twice(no, 'Dismiss the question?', () => say(a, 'deny'));   // one slip must not lose a question
  const parts = qs.map((q, i) => {
    const opts = q.options.map((o, n) => {
      const b = h('button', { class: 'qopt', type: 'button', role: q.many ? 'checkbox' : 'radio', 'aria-checked': String(picks[i]!.has(n)), 'data-option': `${i}-${n}` }, h('b', {}, o.label), ...(o.note ? [h('span', { class: 'note' }, o.note)] : []), ...(o.preview ? [h('pre', {}, o.preview)] : []));
      b.addEventListener('click', () => {
        const p = picks[i]!, on = !p.has(n);
        if (!q.many) p.clear();
        if (on) p.add(n); else p.delete(n);
        opts.forEach((x, k) => x.setAttribute('aria-checked', String(p.has(k))));
        keep();
        if (quick && on && !texts[i]!.trim()) reply();
      });
      return b;
    });
    const field = h('textarea', { class: 'ans', rows: '1', 'data-k': `answer-${i}`, 'aria-label': 'Answer', placeholder: q.hint ?? '', maxlength: String(MAX_REAL) });
    field.value = texts[i]!;
    field.addEventListener('input', () => { texts[i] = field.value; keep(); inSight(field); });
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !onPhone()) { e.preventDefault(); reply(); } });
    return h('div', { class: 'qpart', role: 'group', 'aria-label': q.head }, a.ask.startsWith('ask-') ? h('div', { class: 'q' }, q.q) : h('div', { class: 'q md' }, ...md(q.q, rich)), ...(opts.length ? [h('div', { class: 'qopts' }, ...opts)] : []), ...(q.text ? [field] : []));
  });
  ready();
  return box(...parts, h('div', { class: 'row' }, ...(quick && !qs[0]!.text ? [] : [go]), no));
}

export function agentPane(thread: string, api: AgentApi): AgentPane {
  const first = api.state().threads.find((x) => x.id === thread);
  const real = isReal(first), none = empty(), machine = first?.machine ?? HOME;   // an agent never moves to another machine
  const run = (): RunView => (real ? runOf(thread) : undefined) ?? none;
  const ids = h('div', { class: 'idn' });
  const log = h('div', { class: 'alog', role: 'log', 'aria-live': 'polite', 'aria-label': 'Transcript' });
  const latest = h('button', { class: 'cb-i latest', type: 'button', 'data-k': 'latest', title: 'Latest', 'aria-label': 'Latest' }, '↓');
  latest.hidden = true;
  const finder = chatFind(log, () => ta.focus({ preventScroll: true }), () => { stick = near(); latest.hidden = stick; });
  const wrap = h('div', { class: 'awrap' }, log, latest, finder.el);
  const now = h('div', { class: 'doing' });
  const crewOpenBox = h('div', { class: 'acrew-open', role: 'group', 'aria-label': 'Crew' });
  const crewUp = h('button', { class: 'acrew-up', type: 'button', 'data-k': 'crew-up', hidden: '' }, '↑');
  const crewNeeds = h('button', { class: 'acrew-btn', type: 'button', 'data-k': 'crew-needs', 'aria-expanded': 'false', hidden: '' });
  const crewWork = h('button', { class: 'acrew-btn', type: 'button', 'data-k': 'crew-working', 'aria-expanded': 'false', hidden: '' });
  const crewDone = h('button', { class: 'acrew-btn', type: 'button', 'data-k': 'crew-done', 'aria-expanded': 'false', hidden: '' });
  const crewClear = h('button', { class: 'acrew-btn acrew-clear', type: 'button', 'data-k': 'crew-clear', hidden: '' }, 'Clear');
  const crewBar = h('div', { class: 'acrew-bar' }, crewUp, crewNeeds, crewWork, crewDone, crewClear);
  const crew = h('div', { class: 'acrew' }, crewOpenBox, crewBar);
  crew.hidden = true;
  let crewOn: CrewView = crewView(thread), waitTo = '', bossTo = '';
  let crewClock: ReturnType<typeof setInterval> | undefined;
  const dock = h('div', { class: 'adock' });
  const ta = h('textarea', { class: 'ta', rows: '2', maxlength: String(real ? MAX_REAL : MAX_SEND), 'aria-label': 'Message' });
  const rtItems = [...RUNTIMES, ...(first && !RUNTIMES.includes(first.runtime) ? [first.runtime] : [])].map((v) => [v, v] as const);
  const rt = pill('runtime', 'Runtime', (v) => { if (real) { choose(v); return; } if (!setRuntime(thread, v)) rt.set(rtItems, api.state().threads.find((x) => x.id === thread)?.runtime ?? ''); });
  if (!real) rt.set(rtItems, first?.runtime ?? rtItems[0]?.[0] ?? '');
  const stop = h('button', { class: 'k-btn sm stop', type: 'button', 'data-k': 'stop' }, '■ Stop');
  const sendBtn = h('button', { class: 'k-btn sm go', type: 'button', 'data-k': 'send' }, 'Send ⏎');
  const modeP = pill('mode', 'Mode', (v) => change('mode', v)), modelP = pill('model', 'Model', (v) => change('model', v)), effortP = pill('effort', 'Effort', (v) => change('effort', v)), feats = h('span', { class: 'feats' });
  const cerr = h('div', { class: 'cerr', role: 'alert', hidden: '' });
  // a /compact that waits for the turn, or was pressed a moment ago: the button shows it and sends no second one
  let pressedCompact = 0;
  const compactQueued = (v: RunView) => !!v.queue?.list.some((m) => m.text.trim() === '/compact') || Date.now() - pressedCompact < 5000;
  // Paseo's agents have their own bar (chat-bar.ts); the pills above are for the others.
  const bar = real && isLive() ? chatBar(thread, ta as HTMLTextAreaElement, cerr, {
    space: () => projectOf(), kinds: () => rts, send: (when) => send(when), err: (t) => showErr(t),
    now: (msg, when) => { void call('agents', 'now', thread, msg, when).then((r) => showErr(r.ok ? '' : said(r.error))); },
    unqueue: (msg) => { void call('agents', 'unqueue', thread, msg).then((r) => showErr(r.ok ? '' : said(r.error))); },
    // The desk hands it over whole first, and only then takes it out of the queue: what cannot come back stays there.
    async edit(msg) {
      const was = await call('agents', 'queued', thread, msg);
      if (!was.ok) return showErr(said(was.error));
      const { text, chips, next: to } = was.data;
      if (to && onPhone()) return showErr('Edit it on the Mac: it changes the program');
      const r = await call('agents', 'unqueue', thread, msg), err = r.ok ? '' : said(r.error);
      if (/in the queue|on its way/.test(err)) return showErr(err);   // it went, or goes: nothing comes back
      if (to) next = to;
      bar!.set([...chips, ...bar!.chips()]);
      ta.value = [text, ta.value.trim() ? ta.value : ''].filter(Boolean).join('\n'); drafts.set(thread, ta.value);
      ta.dispatchEvent(new Event('input')); ta.focus({ preventScroll: true }); drawBar();
      showErr(err && `${err}. It may still wait in the queue`);   // no answer: better twice than lost
    },
    async reread() { rtCache.clear(); rts = await runtimes(machine); drawBar(); }, far: machine !== HOME, machine,
    stop: () => { void call('agents', 'stop', thread).then((r) => { if (!r.ok) showErr(said(r.error)); }); },
    fresh: () => { markPressed(thread); void call('agents', 'gofresh', thread).then((r) => { showErr(r.ok ? (r.data?.said ?? '') : said(r.error)); if (!r.ok) { unmarkPressed(thread); return; } if (r.data?.id) takeFresh(thread, r.data.id, (to) => api.nav('thread', to)); }); },
    compact: () => { pressedCompact = Date.now(); drawBar(); void call('agents', 'compact', thread).then((r) => { showErr(r.ok ? (r.data?.said ?? '') : said(r.error)); if (!r.ok) pressedCompact = 0; drawBar(); }); },
    change: (k, v) => change(k, v), feature: (id, value) => { void call('agents', 'set', thread, { feature: id, value }).then((r) => { showErr(r.ok ? '' : said(r.error)); drawBar(); }); },
    program(runtime, model) {
      const own = runtime === (api.state().threads.find((x) => x.id === thread)?.real?.runtime ?? '');
      if (next?.runtime !== runtime) choose(runtime);
      if (own ? model !== run().model : model !== next?.model) change('model', model);
    },
  }) : null;
  const form = bar?.el ?? h('div', { class: 'comp' }, ta, cerr, h('div', { class: 'crow' }, ...(real ? [modelP.el, effortP.el, modeP.el, feats] : [rt.el]), h('span', { class: 'grow' }), stop, sendBtn));

  // The header menu: Delete session, the only way to remove an agent from its pane.
  const del = h('button', { class: 'k-btn stop', type: 'button', role: 'menuitem', 'data-k': 'delete-session' }, 'Delete session');
  const menu = h('div', { class: 'amenu', role: 'menu', 'aria-label': 'Agent' }, del);
  menu.hidden = true;
  let paneRows: (m: () => Menu | null) => Part[] = () => [];
  const menuBtn = h('button', { class: 'cb-i sm amenu-btn', type: 'button', 'data-k': 'menu', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': 'Agent menu', title: 'Agent menu' }, '⋯');
  const el = h('div', { class: 'apane', 'data-thread': thread }, wrap, now, crew, dock, form, menu);
  bar?.zone(el);
  const act = (op: string, arg?: string) => { void call('agents', op, thread, arg).then((r) => showErr(r.ok ? '' : said(r.error))); };
  const subs = bar ? subBox(thread, (r) => itemNodes(r, { git: () => projectOf(), err: (t) => showErr(t), redraw: () => {}, rich })) : null;
  if (subs) wrap.append(subs.over);
  const showCrew = () => {
    crew.classList.toggle('open', !!crewOn);
    crewOpenBox.hidden = !crewOn;
    crewNeeds.setAttribute('aria-expanded', String(crewOn === 'needs'));
    crewWork.setAttribute('aria-expanded', String(crewOn === 'working'));
    crewDone.setAttribute('aria-expanded', String(crewOn === 'done'));
    if (crewOn) crewOpenBox.style.maxHeight = `${Math.max(48, Math.round(el.clientHeight / 3))}px`;
  };
  const flipCrew = (view: CrewView) => { crewOn = crewOn === view ? '' : view; setCrewView(thread, crewOn); showCrew(); paint(api.state()); };
  crewNeeds.addEventListener('click', () => {
    if (waitTo && crewNeeds.dataset.one === '1') { api.nav('thread', waitTo); return; }
    flipCrew('needs');
  });
  crewWork.addEventListener('click', () => flipCrew('working'));
  crewDone.addEventListener('click', () => flipCrew('done'));
  crewUp.addEventListener('click', () => { if (bossTo) api.nav('thread', bossTo); });
  crewClear.addEventListener('click', () => act('clearsubs'));
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && crewOn && !crew.hidden) { e.preventDefault(); flipCrew(crewOn); } });
  showCrew();

  ta.value = drafts.get(thread) ?? '';
  let shown: Line | undefined, count = -1, asks = '', stick = true;
  const sig = { ids: '', crew: '', now: '', said: '' };

  const resetStop = twice(stop, 'Stop it?', () => { if (real) void call('agents', 'stop', thread).then((r) => { if (!r.ok) showErr(said(r.error)); }); else stopAgent(thread); });
  const resetDel = twice(del, 'Delete it?', () => { closeMenu(false); deleteSession(thread); });   // a real agent's process is killed by the store
  const outside = (e: Event) => { const n = e.target as Node; if (!menu.contains(n) && !menuBtn.contains(n)) closeMenu(false); };
  function closeMenu(back: boolean) {
    resetDel();
    if (menu.hidden) return;
    menu.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    if (back) menuBtn.focus({ preventScroll: true });
  }
  menuBtn.addEventListener('click', () => {
    if (real && isLive()) { openOptions(menuBtn, 'Agent', (m) => [{ id: 'find', label: 'Find', icon: bake('find'), key: '⌘F', run: () => { m()?.close(); find(); return false; } }, '-', ...agentOptions(thread, m, true), '-', ...paneRows(m)]); return; }
    if (!menu.hidden) { closeMenu(true); return; }
    // with no engine: Delete session, then the pane's own rows
    menu.replaceChildren(del, ...paneRows(() => null).filter((r): r is Row => typeof r === 'object' && 'id' in r).map((r) => {
      const b = h('button', { class: 'k-btn', type: 'button', role: 'menuitem', 'data-k': `m-${r.id}` }, r.label);
      b.addEventListener('click', () => { closeMenu(false); r.run?.(b); });
      return b;
    }));
    menu.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    del.focus({ preventScroll: true });
  });
  // Escape closes the menu and nothing else: the shell puts the panel away only when nobody took the key.
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); closeMenu(true); } };
  menu.addEventListener('keydown', esc);
  menuBtn.addEventListener('keydown', esc);

  const row = (l: Line): HTMLElement => {
    if (l.kind === 'you') return h('div', { class: 'you' }, l.text);
    if (l.kind === 'agent') return h('div', { class: 'agent' }, l.text);
    const label = l.label ? h('span', { class: 'lbl' }, l.label) : '';
    // red only for a failure: an Edit's "+38 -4" has both and is not one
    return h('div', { class: `tool${l.bad && !l.good ? ' err' : l.good ? ' ok' : ''}` }, label, h('span', { class: 'x' }, ` ${l.text}`),
      ...(l.good ? [h('span', { class: 'good' }, ` ${l.good}`)] : []), ...(l.bad ? [h('span', { class: 'bad' }, ` ${l.bad}`)] : []));
  };
  const card = (a: Approval): HTMLElement => {
    const yes = h('button', { class: 'k-btn warn', type: 'button', title: 'Y', 'data-decide': 'allow' }, 'Allow once'), no = h('button', { class: 'k-btn ghost', type: 'button', title: 'N', 'data-decide': 'deny' }, 'Deny');
    yes.addEventListener('click', () => resolveApproval(a.id, 'allow'));
    no.addEventListener('click', () => resolveApproval(a.id, 'deny'));
    return h('div', { class: 'acard', 'data-approval': a.id, role: 'group', 'aria-label': 'Needs You' },
      h('div', { class: 'ahd' }, h('span', { class: 'need', 'aria-hidden': 'true' }, '!'), h('span', { class: 'cap' }, `held on ${a.where}`)),
      h('div', { class: 'q' }, a.question), h('div', { class: 'cmd' }, a.command), h('div', { class: 'row' }, yes, no));
  };
  const chip = (text: string, kind: NavKind, id: string, k: string, ...pre: Node[]) => {
    const b = h('button', { class: 'k-chip', type: 'button', 'data-k': k }, ...pre, text);
    b.addEventListener('click', () => api.nav(kind, id));
    return b;
  };

  // A part drawn again keeps the keyboard: on the control with the same data-k, else the composer (never another card's button).
  const swap = (box: HTMLElement, ...kids: Node[]) => {
    const a = document.activeElement, had = !!a && box.contains(a), k = had ? a!.getAttribute('data-k') : null;
    box.replaceChildren(...kids);
    if (had) ((k ? box.querySelector<HTMLElement>(`[data-k="${k}"]`) : null) ?? ta).focus({ preventScroll: true });
  };

  const near = () => log.scrollTop + log.clientHeight >= log.scrollHeight - 12;
  const toEnd = () => { if (stick) log.scrollTop = log.scrollHeight; };
  // Only a move up lets go of the end: rows also grow after they are drawn (pictures, diagrams, coloured code), and that must not leave the pane halfway.
  let top = 0;
  // least: how many rows it takes to fill the pane at the end of the chat. had: how many there were when it was last drawn.
  const STEP = onPhone() ? 30 : MAX_ROWS;
  let rowsShown = STEP, least = STEP, had = 0;
  const older = h('button', { class: 'ph-older k-btn', type: 'button' }, 'Older messages');
  const hasOlder = () => rowsShown < run().items.length || !!bk()?.agents?.hasOlder?.(thread);
  let loadingOlder = false, late = '';   // late: what is said of a page that did not come, until one does
  // The rows before the first one shown: those it has, else the page before them. What is being read stays where it is.
  const moreRows = async (quietly = false) => {
    if (loadingOlder) return;
    loadingOlder = true;
    let end = log.scrollHeight - log.scrollTop;   // the place, from the end of the chat: what comes above does not move it
    do {
      if (rowsShown + STEP > run().items.length && bk()?.agents?.hasOlder?.(thread)) {
        older.disabled = true;
        const r = await call('agents', 'older', thread);
        older.disabled = false;
        if (!r.ok) { if (!quietly) showErr(late = said(r.error)); break; }
        if (late && cerr.textContent === late) showErr(late = '');
        end = log.scrollHeight - log.scrollTop; had = run().items.length;
      }
      rowsShown += STEP; if (stick) least = rowsShown;
      drawItems(); log.scrollTop = log.scrollHeight - end; top = log.scrollTop;
    } while (top < log.clientHeight && hasOlder());   // a page can fold into a few lines
    loadingOlder = false;
  };
  // The end of a chat can fold into less than the pane holds, and then there is nothing to scroll.
  const fillPane = () => { if (stick && log.clientHeight && log.scrollHeight < 2 * log.clientHeight && hasOlder()) void moreRows(true); };
  older.addEventListener('click', () => void moreRows());
  log.addEventListener('scroll', () => {
    const up = log.scrollTop < top; top = log.scrollTop; stick = near() || (stick && !up); latest.hidden = stick;
    if (up && top < log.clientHeight && hasOlder()) void moreRows();
  });
  // A part opened by hand stays where it was pressed.
  log.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest?.('summary, [data-k="toggle"]')) { stick = false; setTimeout(() => { stick = near(); latest.hidden = stick; }, 60); } }, true);
  latest.addEventListener('click', () => {
    const f = document.activeElement === latest;
    stick = true; latest.hidden = true; log.scrollTop = log.scrollHeight;
    if (f) ta.focus({ preventScroll: true });   // the button hides, so the keyboard goes to the composer
  });
  // The pane is built before it is on the page, so the end of the transcript is found once it has a size, and again when a row gets another one.
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { toEnd(); fillPane(); }) : null;
  ro?.observe(log);

  // ---- a real agent: the timeline, the ask dock and the composer's bar, drawn from its run
  let rts: any[] = [], askSig = '';
  const sigs: Record<string, string> = {};
  // Another program chosen for this agent: Paseo hands the chat over with a message, so it waits here for the next one. The pills are that program's until then. A queued one brings it back with Edit.
  let next: { runtime: string; model: string; mode: string; effort: string } | null = null;
  const projectOf = () => { const t = api.state().threads.find((x) => x.id === thread); return t?.space || t?.project || ''; };   // git runs in the agent's space (its worktree)
  const showErr = (t: string) => { cerr.hidden = !t; cerr.textContent = t; };
  const cwdOf = () => { const s = api.state(), t = s.threads.find((x) => x.id === thread); return s.spaces.find((x) => x.id === t?.space)?.path ?? ''; };
  const rich: Ctx | undefined = isLive() ? {
    pic: (path) => `/live/pic?id=${encodeURIComponent(thread)}&path=${encodeURIComponent(path)}`,
    ...(onPhone() ? {} : { file: (path: string) => !document.dispatchEvent(new CustomEvent('desk-file', { cancelable: true, detail: { machine, path: path.startsWith('/') ? path : `${cwdOf()}/${path.replace(/^\.\//, '')}` } })) }),   // a phone has no file pane: no link that leads nowhere
  } : undefined;
  // What can be done with one message: copy it, go back to before it (the owner's), or go on from it in a new agent (the agent's).
  const BACK: Record<string, string> = { conversation: 'Rewind the chat', files: 'Rewind the files', both: 'Rewind chat and files' };
  const rewind = (it: Extract<Item, { k: 'you' }>, mode: string) => {
    void call('agents', 'rewind', thread, it.mid, mode).then((r) => {
      showErr(r.ok ? '' : said(r.error));
      if (r.ok && mode !== 'files' && !ta.value.trim()) { ta.value = it.text; ta.dispatchEvent(new Event('input')); ta.focus({ preventScroll: true }); }   // its words, to say them another way
    });
  };
  const fork = (mid: string) => {
    void call('agents', 'fork', thread, mid).then((r) => {
      showErr(r.ok ? '' : said(r.error));
      if (r.ok) { attach(r.data.id, { kind: 'file', name: r.data.name, id: r.data.file }); api.nav('thread', r.data.id); }
    });
  };
  const tools = (it: Extract<Item, { k: 'you' | 'text' }>): HTMLElement[] => {
    if (!bar) return [];
    const b = (k: string, pic: string, tip: string, run: (b: HTMLElement) => void) => { const x = h('button', { class: 'cb-i sm', type: 'button', 'data-k': `it-${k}`, title: tip, 'aria-label': tip }, bake(pic)); x.addEventListener('click', () => run(x)); return x; };
    return [h('span', { class: 'itools' }, b('copy', 'copy', 'Copy', (x) => { void navigator.clipboard.writeText(it.text).then(() => { x.replaceChildren('✓'); setTimeout(() => x.replaceChildren(bake('copy')), 1200); }, () => showErr('Not copied')); }),
      ...(!it.mid || onPhone() ? [] : it.k === 'text' ? [b('fork', 'branch', 'Fork', () => fork(it.mid!))]
        : [b('rewind', 'rewind', 'Rewind', (x) => {
          const l = run().rewind ?? [], m: Menu | null = openMenu(x, 'Rewind', l.length ? l.map((mode) => ({ id: mode, label: BACK[mode] ?? mode, more: true, run: () => { m!.set([{ head: 'No undo' }, { id: 'yes', label: BACK[mode] ?? mode, run: () => rewind(it, mode) }]); return false; } })) : [{ head: 'Not here' }]);
        })]))];
  };
  const items = itemNodes(run, { git: projectOf, err: showErr, redraw: () => drawItems(), rich, tools, open: (id) => api.nav('thread', id) });

  // A run of three or more quiet steps (tools that went well, edits too, and thinking that ended) is one row that opens. A failure and the step that runs stay out.
  const folds = new Map<number, { sig: string; el: HTMLElement }>();
  const quiet = (it: Item) => isLive() && ((it.k === 'tool' && it.ok === true && !it.pics?.length && !it.page && !it.out) || (it.k === 'think' && it.done));
  function fold(list: Item[], els: HTMLElement[]): { seq: number; el: HTMLElement }[] {
    const rows: { seq: number; el: HTMLElement }[] = [], { working } = run();
    for (let i = 0; i < list.length;) {
      const end = notedEnd(list, i, working), told = els[i]!;
      if (list[i]!.k === 'told') {   // a turn with nothing for the owner is in the line that began it, under the helper's words
        let box = told.querySelector<HTMLElement>('.told-steps');
        if (!end) box?.remove(); else { if (!box) told.lastElementChild!.append(box = h('div', { class: 'told-steps' })); lineUp(box, fold(list.slice(i + 1, end), els.slice(i + 1, end)).map((r) => r.el)); rows.push({ seq: list[i]!.seq, el: told }); i = end; continue; }
      }
      let j = i;
      while (j < list.length && quiet(list[j]!)) j++;
      if (j - i < 3) { for (j = Math.max(j, i + 1); i < j; i++) rows.push({ seq: list[i]!.seq, el: els[i]! }); continue; }
      const run = list.slice(i, j), edits = run.flatMap((x) => (x.k === 'tool' ? x.edits : [])), seq = run[0]!.seq, count = new Map<string, number>(), thought = span(run.reduce((n, x) => n + (x.k === 'think' ? x.ms ?? 0 : 0), 0)), sig = `${run.map((x) => x.seq).join()}|${thought}`;
      for (const x of run) if (x.k === 'tool') { const k = kindOf(x.kind)[1]; count.set(k, (count.get(k) ?? 0) + 1); }
      let f = folds.get(seq);
      if (!f) {   // one an older page adds run to at its front is still the same row, open or shut
        const was = run.find((x) => folds.has(x.seq))?.seq;
        f = was === undefined ? { sig: '', el: h('details', { class: 'it grp' }) } : folds.get(was)!;
        if (was !== undefined) folds.delete(was);
        folds.set(seq, f);
      }
      const kids = els.slice(i, j);
      if (f.sig !== sig || kids.some((k, n) => f!.el.children[n + 1] !== k)) { f.sig = sig; f.el.replaceChildren(h('summary', {}, [...[...count].map(([k, n]) => `${k} ${n}`), ...(thought || !count.size ? [`Thinking ${thought}`.trim()] : [])].join(' · '), ...(edits.length ? tally(hunksOf(edits)).flatMap((x) => [' ', x]) : [])), ...kids); }
      rows.push({ seq, el: f.el });
      i = j;
    }
    return rows;
  }

  // Each item is built once and again only when it changed; the transcript is touched only where something is new, so a scrolled output stays put.
  function drawItems() {
    const v = run(), n = v.items.length;
    rowsShown = stick ? least : rowsShown + Math.max(0, n - had); had = n;   // at the end no more than fills the pane; further up, what comes at the end pushes nothing out at the top
    const list = [...v.items.slice(-rowsShown), ...(v.going ?? [])], els: HTMLElement[] = [], seqs = list.map((i) => i.seq), keep = new Set(seqs);
    for (const it of list) els.push(items.node(it));
    items.keep(keep);
    const rows = fold(list, els);
    lineUp(log, [...(hasOlder() ? [older] : []), ...rows.map((r) => r.el)]);
    for (const r of rows) ro?.observe(r.el);
    toEnd(); finder.changed(); fillPane();
  }

  const say = (a: AskView, decision: string, text?: string) => { if (decision === 'look') { lookPaper(thread, a.ask, a.paper!); return; } void answerAgent(thread, a.ask, decision, text).then((r) => { if (!r.ok) showErr(said(r.error)); }); };
  // A card another chat answered while the owner is at it, or has typed in it: it turns into the line where it stands. The typed words stay to be copied until a press elsewhere or Escape.
  let stood: HTMLElement | null = null, held: HTMLElement | null = null;
  const letGo = () => { const f = !!held?.contains(document.activeElement); held?.remove(); held = null; document.removeEventListener('pointerdown', away, true); if (f) ta.focus({ preventScroll: true }); };
  const away = (e: Event) => { if (!held?.contains(e.target as Node)) letGo(); };
  const hold = (was: HTMLElement) => {
    const it = run().items.findLast((x) => x.k === 'answered' && x.ask === was.dataset.ask) as Extract<Item, { k: 'answered' }> | undefined, typed = [...was.querySelectorAll<HTMLTextAreaElement>('.ans')].map((f) => f.value).filter((t) => t.trim());
    if (!it || (!typed.length && !was.matches(':hover') && !was.contains(document.activeElement))) return;
    if (held) letGo();
    held = h('div', { class: 'acard held', tabindex: '-1', role: 'group', 'aria-label': it.line }, answeredLine(it, (id) => api.nav('thread', id)), ...typed.map((t) => h('div', { class: 'cmd' }, t)));
    held.addEventListener('keydown', (e) => { if (e.key === 'Escape') letGo(); if (!e.metaKey && !e.ctrlKey) e.stopPropagation(); });
    document.addEventListener('pointerdown', away, true);
  };
  function drawDock() {
    const a = run().asks[0], sg = JSON.stringify(a), wrote = run().wrote ?? '';
    if (sg !== askSig) {
      askSig = sg;
      const was = stood, typing = !!was && was.contains(document.activeElement);
      if (was && !run().asks.some((x) => x.ask === was.dataset.ask)) hold(was);
      stood = a ? askCard(a, say, rich) : null;
      swap(dock, ...(held ? [held] : []), ...(stood ? [stood] : []));
      if (held && typing) held.focus({ preventScroll: true });   // not the composer: there a letter still being typed could answer the next card
    }
    // under the card, so what is typed in it stays
    const old = stood?.querySelector<HTMLElement>('.wrote');
    if (stood && (old?.textContent ?? '') !== wrote) { if (!wrote) old!.remove(); else if (old) old.textContent = wrote; else stood.append(h('div', { class: 'wrote' }, wrote)); }
  }

  // The composer's pills: that runtime's modes by name, and its models with the current one first. Rebuilt only when their list or value changed.
  function fill(p: Pill, k: string, list: [string, string][], cur: string, lead?: string) {
    p.el.hidden = !list.length;
    const sg = JSON.stringify([list, cur, lead]);
    if (sg === sigs[k]) return;
    sigs[k] = sg;
    p.set(list, cur, lead);
  }
  function drawBar() {
    const t = api.state().threads.find((x) => x.id === thread)?.real, v = run(), ri = rts.find((r) => r.runtime === t?.runtime);
    const live = isLive(), at = next ? rts.find((r) => r.runtime === next!.runtime) ?? ri : ri, name = (x: string) => at?.names?.[x] ?? MODE[x] ?? x;
    const mode = next?.mode ?? (live ? v.mode : t?.mode ?? v.mode) ?? '', model = next?.model ?? (live ? v.model : t?.model ?? v.model) ?? '';
    const modes: string[] = Array.isArray(at?.modes) ? at.modes : [], models: string[] = Array.isArray(at?.models) ? at.models : [];
    const ef = at?.efforts?.[model] as { list: [string, string][]; now: string } | undefined, effort = next?.effort ?? v.effort ?? ef?.now ?? '';
    if (bar) {
      const ring = ringOf(v.usage, v.compact?.at, t?.runtime), run = api.state().threads.find((x) => x.id === thread)?.run;
      const can = mayCompact(thread, t?.runtime ?? '', run), compact = !can ? 'no' : compacting(v) ? 'running' : compactQueued(v) ? 'queued' : 'can';
      const offer = offerOf({ crit: ring?.level === 'crit', can, fresh: mayGo(thread, { run }), busy: v.working || holds(v), queued: compactQueued(v), running: compacting(v) });
      bar.draw({ runtime: next?.runtime ?? t?.runtime ?? '', model, effort, mode, features: next ? [] : v.features ?? [], queue: v.queue, waiting: !!next, working: v.working, ring, price: v.price ?? null, offer, compact });
      return;
    }
    fill(rt, 'runtime', live ? [...(ri || !t ? [] : [[t.runtime, t.runtime] as [string, string]]), ...rts.map((r) => [r.runtime, r.label ?? r.runtime] as [string, string])] : [], next?.runtime ?? t?.runtime ?? '');
    rt.el.classList.toggle('next', !!next);
    if (next) rt.el.title = 'With your next message'; else rt.el.removeAttribute('title');
    fill(effortP, 'effort', ef?.list ?? [], effort, effort ? undefined : 'Effort');
    drawFeats(next ? [] : v.features ?? []);
    fill(modeP, 'mode', (mode && !modes.includes(mode) ? [mode, ...modes] : modes).map((m) => [m, name(m)]), mode, mode ? undefined : 'Mode');
    fill(modelP, 'model', (models.length ? (model && !(live && models.includes(model)) ? [model, ...models.filter((m) => m !== model)] : models) : []).map((m) => [m, name(m)]), model, model ? undefined : 'Model');
  }
  // The switches of the program and its model, such as Fast.
  function drawFeats(list: Feature[]) {
    const sg = JSON.stringify(list);
    if (sg === sigs.feats) return;
    sigs.feats = sg;
    const put = (id: string, value: unknown) => { void call('agents', 'set', thread, { feature: id, value }).then((r) => { showErr(r.ok ? '' : said(r.error)); if (!r.ok) { sigs.feats = ''; drawBar(); } }); };
    swap(feats, ...list.map((f) => {
      if (f.options) { const p = pill(`feat-${f.id}`, f.label, (v) => put(f.id, v)); p.set(f.options, String(f.value ?? ''), f.value ? undefined : f.label); return p.el; }
      const b = h('button', { class: 'k-sel feat', type: 'button', 'data-k': `feat-${f.id}`, 'aria-pressed': String(f.value === true) }, f.label);
      b.addEventListener('click', () => put(f.id, f.value !== true));
      return b;
    }));
  }
  function choose(runtime: string) {
    const r = rts.find((x) => x.runtime === runtime), t = api.state().threads.find((x) => x.id === thread)?.real;
    next = !r || runtime === t?.runtime ? null : { runtime, model: r.model ?? '', mode: r.mode ?? '', effort: r.efforts?.[r.model]?.now ?? '' };
    drawBar();
  }
  function change(k: 'mode' | 'model' | 'effort', val: string) {
    if (next) { next[k] = val; if (k === 'model') next.effort = rts.find((r) => r.runtime === next!.runtime)?.efforts?.[val]?.now ?? ''; drawBar(); return; }
    void call('agents', 'set', thread, { [k]: val }).then((r) => {
      if (r.ok) { markSet(thread, { [k]: val }); showErr(''); } else { showErr(said(r.error)); sigs[k] = ''; }
      drawBar();
    });
  }
  const byKeys = (a: AskView | undefined) => !!a && a.kind !== 'question' && !a.actions;   // one Allow and one Deny: Y and N mean them
  const decide = (decision: string) => { const a = run().asks[0]; if (byKeys(a)) say(a!, decision); };

  const draw = (s: State) => {
    const t = s.threads.find((x) => x.id === thread);
    if (!t) return;
    if (real) { drawDock(); drawItems(); return; }
    const mine = s.approvals.filter((a) => a.thread === thread), k = mine.map((a) => a.id).join();
    if (k !== asks) { asks = k; swap(dock, ...mine.map(card)); }
    if (t.lines.at(-1) === shown && t.lines.length === count) return;
    shown = t.lines.at(-1); count = t.lines.length;
    log.replaceChildren(...t.lines.slice(-MAX_ROWS).map(row));
    toEnd(); finder.changed();
  };
  // Everything around the transcript: the header's identity, what it does, the agents it manages, Stop, the runtime. Each part only when it changed.
  const sofar = h('span', { class: 'dn', 'aria-hidden': 'true' });   // not read out each second
  let clock: ReturnType<typeof setInterval> | undefined;
  const tick = () => { const t = real && !run().wait ? sofarOf(run(), sig.now ?? '') : ''; if (sofar.textContent !== t) sofar.textContent = t; };
  const paint = (s: State) => {
    const t = s.threads.find((x) => x.id === thread);
    if (!t) return;
    const r = t.review, mk = markOf(s, thread), at = s.machines.find((m) => m.id === t.machine), called = at?.title ?? t.machine;
    const ring = real && !bar ? ringOf(run().usage, run().compact?.at, t.real?.runtime) : null;
    const lk = JSON.stringify([t.title, t.runtime, called, t.status, mk, r, ring]);
    if (lk !== sig.ids) {
      sig.ids = lk;
      const m = markEl(mk, ''), mb = h('span', { class: 'amark', title: m.getAttribute('aria-label') ?? '' }, m);
      const meter = ring ? h('span', { class: `cring${ring.level ? ` ${ring.level}` : ''}`, role: 'img', 'data-k': 'ctx', 'data-pct': String(ring.pct), title: ring.tip, 'aria-label': `Context ${ring.pct}%` }, h('i', { class: 'arc' })) : null;
      meter?.firstElementChild?.style.setProperty('--p', `${ring!.pct}%`);
      swap(ids, mb, h('span', { class: 'atitle', title: t.title }, t.title), ...(t.machine === HOME ? [] : [chip(called, 'machine', t.machine, 'link-machine')]),
        ...(meter ? [meter] : []), ...(r ? [h('span', { class: 'rvw', 'data-k': 'review' }, h('span', { class: 'good' }, `+${r.plus}`), h('span', { class: 'bad' }, `−${r.minus}`))] : []));
    }
    const g = real ? run().goon : undefined;
    if (g?.said && g.said !== sig.said) { sig.said = g.said; showErr(g.said); }
    if (g?.id) takeFresh(thread, g.id, (to) => api.nav('thread', to));
    const away = real && at?.online === false, d = away ? (at!.note ? `${called} · ${at!.note}` : `${called} is offline`) : real ? doingOf(run()) : doing(t);
    if (d !== sig.now) { sig.now = d; now.replaceChildren(...(away || (real && run().wait) ? [h('span', { class: `dt${away && !at!.note ? ' bad' : ''}`, role: 'status' }, d)] : d ? [h('span', { class: 'spin', 'aria-hidden': 'true' }, '◐'), h('span', { class: 'dt shim' }, d), sofar] : [])); }
    tick();
    const runs = real && !!run().since && (d === 'Thinking' || d === 'Compacting');
    if (runs !== !!clock) { clearInterval(clock); clock = runs ? setInterval(tick, 1000) : undefined; }
    const boss = t.lead ? s.threads.find((x) => x.id === t.lead) : undefined;
    const busy = t.status === 'working' || (real ? run().working || holds(run()) : t.status === 'needs');
    if (stop.hidden === busy) { stop.hidden = !busy; if (!busy) resetStop(); }
    const listed = run().subs ?? [];
    subs?.draw(listed);
    const runtime = t.real?.runtime ?? t.runtime;
    const groups = crewRows(s, thread, listed, runtime, (id) => born.get(id) ?? 0);
    waitTo = groups.needs.length === 1 ? groups.needs[0]!.id : '';
    bossTo = boss?.id ?? '';
    if (crewOn && !groups[crewOn].length) { crewOn = ''; setCrewView(thread, ''); }
    const finished = listed.some((x) => x.kind !== 'shell' && x.state !== 'running');
    const sg = JSON.stringify([boss && [boss.id, boss.title], crewOn, groups, finished]);
    crew.hidden = !boss && !groups.needs.length && !groups.working.length && !groups.done.length;
    crewUp.hidden = !boss;
    if (boss) { crewUp.title = boss.title; crewUp.setAttribute('aria-label', boss.title); }
    const put = (b: HTMLElement, kind: 'needs' | 'working' | 'done', n: number) => {
      b.hidden = !n;
      if (!n) return;
      b.replaceChildren(...(kind === 'working' ? [h('span', { class: 'spin', 'aria-hidden': 'true' }, '◐'), ' '] : []), crewLabel(kind, n));
    };
    put(crewNeeds, 'needs', groups.needs.length);
    put(crewWork, 'working', groups.working.length);
    put(crewDone, 'done', groups.done.length);
    crewNeeds.dataset.one = groups.needs.length === 1 ? '1' : '';
    crewClear.hidden = !(crewOn === 'done' && finished);
    if (sg !== sig.crew) {
      sig.crew = sg;
      const timeOf = (x: CrewRow) => (x.of === 'sub' ? lasts({ id: x.id, kind: x.shell ? 'shell' : 'agent', title: x.title, note: x.note, state: x.mark === 'working' ? 'running' : 'completed', at: x.at, end: x.end }) : ago(x.at));
      const row = (x: CrewRow): HTMLElement => {
        const face = x.shell ? bake('term') : iconEl(x.runtime, x.mark, '');   // a shell is no program's
        const said = x.note ? `${x.title}, ${x.note}` : x.title;
        const b = h('button', { class: 'acrew-row', type: 'button', 'data-k': x.of === 'chat' ? `under-${x.id}` : `sub-${x.id}`, ...(x.of === 'sub' ? { 'data-sub': x.id } : { 'data-thread': x.id }), title: said },
          face, h('span', { class: 'nm' }, x.title), h('span', { class: 'tm', 'data-at': x.id }, timeOf(x)));
        b.addEventListener('click', () => { if (x.of === 'chat') api.nav('thread', x.id); else if (!x.shell) subs?.open(x.id); });   // a shell has no chat of its own
        if (!x.stop) return b;
        const stopBtn = h('button', { class: 'k-x', type: 'button', 'data-k': `sub-stop-${x.id}`, title: 'Stop', 'aria-label': `Stop ${x.title}` }, '×');
        stopBtn.addEventListener('click', () => act('stopwork', x.id));
        return h('div', { class: 'acrew-sl' }, b, stopBtn);
      };
      swap(crewOpenBox, ...(crewOn ? groups[crewOn].map(row) : []));
    } else {
      for (const x of (crewOn ? groups[crewOn] : [])) {
        const tm = [...crewOpenBox.querySelectorAll<HTMLElement>('.tm')].find((e) => e.dataset.at === x.id);
        if (tm && x.of === 'sub' && x.mark === 'working') tm.textContent = lasts({ id: x.id, kind: x.shell ? 'shell' : 'agent', title: x.title, note: x.note, state: 'running', at: x.at, end: x.end });
      }
    }
    const ticking = !!crewOn && groups.working.some((x) => x.of === 'sub');
    if (ticking && !crewClock) crewClock = setInterval(() => paint(api.state()), 1000);
    if (!ticking) { clearInterval(crewClock); crewClock = undefined; }
    showCrew();
    if (real) drawBar(); else if (rt.value() !== t.runtime) rt.set(rtItems, t.runtime);
  };
  const update = (s: State) => { draw(s); paint(s); };

  // when: what a message does while a turn runs. Enter lets it wait for the end, ⌘Enter sends it into the turn. While something is asked, the words are the answer and go at once.
  const send = (when?: When) => {
    if (real) {
      const busy = run().working && !holds(run()), text = ta.value.trim(), chips: Chip[] = bar?.chips() ?? [], extra = { ...extrasOf(chips), ...(busy && when ? { when } : {}) };
      if (!text && !chips.length) return;
      const late = chips.find((c) => c.up); if (late) return showErr(`${LATE} ${late.name}`);
      showErr(''); bar?.set([]);
      ta.value = ''; drafts.delete(thread);   // gone at once, so a second Enter sends nothing; back if it did not go
      const to = next, drop = sending(thread, text, chips.flatMap((c) => (c.kind === 'image' ? [{ src: srcOf(c), name: c.name }] : [])));
      stick = true; latest.hidden = true; toEnd();
      void (to ? call('agents', 'switch', thread, { ...to, ...extra, text }) : bar ? call('agents', 'send', thread, text, extra) : call('agents', 'send', thread, text, { typed: true })).then((r) => { if (r.ok) { setTimeout(drop, 10000); if (to && next === to) { next = null; drawBar(); } } else { drop(); showErr(said(r.error)); if (bar && !bar.chips().length) bar.set(chips); if (!ta.value) { ta.value = text; drafts.set(thread, text); } } });
      return;
    }
    if (sendLine(thread, ta.value)) { ta.value = ''; drafts.delete(thread); }
  };
  ta.addEventListener('input', () => { drafts.set(thread, ta.value); if (real) showErr(''); });
  // Up in an empty message brings back what was said here before, newest first; Down goes the other way.
  let back = 0, put = '';
  ta.addEventListener('keydown', (e) => {
    if (real && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.metaKey && !e.altKey && !e.isComposing && (!ta.value || (back > 0 && ta.value === put))) {
      const old = run().items.flatMap((i) => (i.k === 'you' && i.text ? [i.text] : [])).reverse(), to = (ta.value ? back : 0) + (e.key === 'ArrowUp' ? 1 : -1);
      if (to < 0 || to > old.length) return;
      e.preventDefault(); back = to; put = to ? old[to - 1]! : '';
      ta.value = put; ta.setSelectionRange?.(put.length, put.length); ta.dispatchEvent(new Event('input'));
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !onPhone()) { e.preventDefault(); send(e.metaKey || e.ctrlKey ? 'steer' : 'queue'); return; }   // a phone's return is a new line: Send is the button
    // while a card shows, Y and N in an empty composer decide the first card on screen; anywhere else they are just letters
    const k = e.key.toLowerCase(), a0 = real ? run().asks[0] : undefined, id = real ? (byKeys(a0) ? a0!.ask : '') : dock.firstElementChild?.getAttribute('data-approval');
    if ((k !== 'y' && k !== 'n') || !id || ta.value || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    if (!e.repeat) { if (real) decide(k === 'y' ? 'allow' : 'deny'); else resolveApproval(id, k === 'y' ? 'allow' : 'deny'); }   // a held key decides one card, never the next one
  });
  sendBtn.addEventListener('click', () => { send(); ta.focus({ preventScroll: true }); });
  // ⌘F: words picked in the transcript are what it looks for (one line of them)
  const find = () => { const sel = globalThis.getSelection?.(), q = sel && !sel.isCollapsed && log.contains(sel.anchorNode) ? sel.toString().trim() : ''; finder.open(q && q.length <= 200 && !q.includes('\n') ? q : undefined); };
  el.addEventListener('keydown', (e) => { if (e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); e.stopPropagation(); find(); } });
  crew.hidden = true;
  stop.hidden = true;
  modeP.el.hidden = true; modelP.el.hidden = true;
  const unRun = real ? onRun((id) => { if (id === thread) update(api.state()); }) : () => {};
  if (real) { rt.el.hidden = true; effortP.el.hidden = true; bk()?.agents?.follow?.(thread, true); void runtimes(machine).then((r) => { rts = r; drawBar(); }); }
  update(api.state());
  const seal = real ? chatFence(thread) : null;   // how it runs: in the fence or not

  return {
    el, head: [ids, ...(seal ? [seal.el] : []), menuBtn],
    rows(f) { paneRows = f; },
    state: update,
    line(s, ev) {
      if (real) { update(s); return; }
      if (ev.thread !== thread) return;
      const t = s.threads.find((x) => x.id === thread);
      if (!t) { update(s); return; }
      log.append(row(ev.line));
      while (log.childElementCount > MAX_ROWS) log.firstElementChild!.remove();
      shown = t.lines.at(-1); count = t.lines.length;
      toEnd(); finder.changed();
      draw(s); paint(s);   // draw: the dock only, the transcript is already current
    },
    focus: () => ta.focus({ preventScroll: true }),
    place() { if (stick) toEnd(); else log.scrollTop = top; },
    find,
    dispose() {
      closeMenu(false); resetStop(); ro?.disconnect(); unRun(); seal?.dispose(); bar?.dispose(); subs?.dispose(); finder.dispose(); clearInterval(crewClock); clearInterval(clock);
      if (real) bk()?.agents?.follow?.(thread, false);
      // an agent that is gone keeps no draft
      if (api.state().threads.some((x) => x.id === thread)) drafts.set(thread, ta.value); else drafts.delete(thread);
    },
  };
}
