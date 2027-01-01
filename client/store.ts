import { empty, going, gone, prepend, reduce, active } from './agent-run.ts';
import { dropAnswers } from './unsent.ts';
import type { Pic, RunView } from './agent-run.ts';
import { mods } from './registry.ts';
import { GRANTS, HOME, MAX_SOURCE, MAX_TITLE, RUNTIMES, inScope, markOf, spaceState, stateOf } from './types.ts';
import type { Approval, Change, Flows, GitStatus, Grant, Line, Machine, ModDef, ModInfo, Project, SavedMod, SavedMods, Space, State, StoreEvent } from './types.ts';

const you = (text: string): Line => ({ kind: 'you', text });
const agent = (text: string): Line => ({ kind: 'agent', text });
const tool = (label: string, text: string, good?: string, bad?: string): Line => ({ kind: 'tool', label, text, ...(good ? { good } : {}), ...(bad ? { bad } : {}) });

const state: State = {
  demo: true,
  current: 'review-inbox',
  projects: [
    { id: 'bakery-hq', color: 'yellow', x: 1900, machine: 'mini' },
    { id: 'shop-site', color: 'lgreen', x: 700, machine: 'laptop' },
    { id: 'nightly', color: 'lmagenta', x: 3900, machine: 'homelab' },
  ],
  spaces: [
    {
      id: 'hub', title: 'hub', project: 'bakery-hq', machine: 'mini', worktree: 'hub', branch: 'hub', ahead: 3,
      files: ['hub/inbox.ts', 'hub/inbox.check.ts', 'hub/log.ts', 'hub/log.check.ts', 'hub/main.ts'],
      changes: [
        { file: 'hub/inbox.ts', hunks: [{ id: 'h1', plus: 24, minus: 2, state: 'open' }, { id: 'h2', plus: 14, minus: 2, state: 'open' }] },
        { file: 'hub/log.ts', hunks: [{ id: 'h3', plus: 8, minus: 6, state: 'open' }] },
        { file: 'hub/inbox.check.ts', hunks: [{ id: 'h4', plus: 3, minus: 2, state: 'open' }] },
      ],
    },
    { id: 'hub-fix', title: 'hub-fix', project: 'bakery-hq', machine: 'mini', worktree: 'hub-fix', parent: 'hub', branch: 'hub-fix', ahead: 1, files: ['hub/lock.ts', 'hub/lock.check.ts'], changes: [{ file: 'hub/lock.ts', hunks: [{ id: 'h1', plus: 6, minus: 1, state: 'open' }] }] },
    { id: 'relay', title: 'relay', project: 'bakery-hq', machine: 'vps-1', worktree: 'relay', branch: 'relay', ahead: 0, files: ['relay/main.ts'], changes: [] },
    { id: 'shell', title: 'shell', project: 'bakery-hq', machine: 'laptop', worktree: 'shell', branch: 'shell', ahead: 1, files: ['shell/index.html', 'shell/bar.ts'], changes: [{ file: 'shell/bar.ts', hunks: [{ id: 'h1', plus: 9, minus: 1, state: 'open' }] }] },
    { id: 'edge', title: 'edge', project: 'shop-site', machine: 'edge-1', worktree: 'edge', branch: 'edge', ahead: 0, files: ['edge/cache.ts'], changes: [] },
    { id: 'pocket', title: 'pocket', project: 'shop-site', machine: 'phone', worktree: 'pocket', branch: 'pocket', ahead: 0, files: ['pocket/notes.ts'], changes: [] },
    {
      id: 'invite', title: 'invite', project: 'shop-site', machine: 'laptop', worktree: 'invite', branch: 'invite', ahead: 2,
      files: ['invite/link.ts', 'invite/link.check.ts', 'invite/page.ts', 'invite/routes.ts'],
      changes: [
        { file: 'invite/link.ts', hunks: [{ id: 'h1', plus: 30, minus: 3, state: 'open' }] },
        { file: 'invite/page.ts', hunks: [{ id: 'h2', plus: 20, minus: 4, state: 'open' }] },
        { file: 'invite/link.check.ts', hunks: [{ id: 'h3', plus: 8, minus: 1, state: 'open' }] },
        { file: 'invite/routes.ts', hunks: [{ id: 'h4', plus: 3, minus: 1, state: 'open' }] },
      ],
    },
    { id: 'lab', title: 'lab', project: 'nightly', machine: 'homelab', worktree: 'lab', branch: 'lab', ahead: 0, files: ['lab/scan.ts'], changes: [] },
    { id: 'recon', title: 'recon', project: 'nightly', machine: 'mini', worktree: 'recon', branch: 'recon', ahead: 0, files: ['recon/refs.ts', 'recon/run.ts'], changes: [] },
  ],
  scope: { project: 'bakery-hq', space: '' },
  machine: '',
  threads: [
    {
      id: 'review-inbox', title: 'review inbox', project: 'bakery-hq', space: 'hub', machine: 'mini', runtime: 'Claude Code', status: 'needs', lead: 'hub-core',
      lines: [
        you('build the inbox list: one row per held approval, newest first'),
        agent('Inbox list is in. One row per held approval, newest first. Each row is bound to its diff hash.'),
        tool('Edit', 'hub/inbox.ts', '+38', '-4'),
        tool('Run', 'node --test hub/inbox.check.ts', '12 passed'),
      ],
      review: { files: 3, plus: 49, minus: 12 },
    },
    {
      id: 'hub-core', title: 'hub core and history log', project: 'bakery-hq', space: 'hub', machine: 'mini', runtime: 'Codex', status: 'working',
      lines: [
        you('write the history log: append only, one file per day'),
        agent('Appending works. Reading back by day next.'),
        tool('Run', 'node --test hub/log.check.ts', '7 passed'),
      ],
    },
    {
      id: 'hub-docs', title: 'hub docs', project: 'bakery-hq', space: 'hub', machine: 'mini', runtime: 'Claude Code', status: 'working', lead: 'hub-core',
      lines: [
        you('write the hub notes: one page, what the log and the inbox keep'),
        agent('Outline is down. Filling in the inbox part.'),
      ],
    },
    {
      id: 'fix-lock', title: 'lock fix', project: 'bakery-hq', space: 'hub-fix', machine: 'mini', runtime: 'Grok', status: 'idle',
      lines: [agent('The lock fix waits for the log work to land.')],
    },
    {
      id: 'shell', title: 'shell from the screenshot', project: 'bakery-hq', space: 'shell', machine: 'laptop', runtime: 'Claude Code', status: 'done',
      lines: [
        you('match the shell to the screenshot'),
        agent('Done. Sidebar, tabs and status bar match.'),
      ],
    },
    {
      id: 'invite-flow', title: 'invite flow', project: 'shop-site', space: 'invite', machine: 'laptop', runtime: 'Grok', status: 'needs',
      lines: [
        you('add the invite link flow'),
        agent('Invite flow is ready. The push is waiting for you.'),
      ],
      review: { files: 4, plus: 61, minus: 9 },
    },
    {
      id: 'nightly-recon', title: 'nightly recon', project: 'nightly', space: 'recon', machine: 'mini', runtime: 'oh-my-pi', status: 'idle',
      lines: [agent('Last run found 3 new refs.')],
    },
    {
      id: 'relay-sync', title: 'relay sync', project: 'bakery-hq', space: 'relay', machine: 'vps-1', runtime: 'Claude Code', status: 'working',
      lines: [agent('Syncing the relay queue.')],
    },
    {
      id: 'edge-watch', title: 'edge watch', project: 'shop-site', space: 'edge', machine: 'edge-1', runtime: 'Grok', status: 'idle',
      lines: [agent('The edge box is offline. Waiting for it.')],
    },
    {
      id: 'pocket-note', title: 'pocket note', project: 'shop-site', space: 'pocket', machine: 'phone', runtime: 'Claude Code', status: 'idle',
      lines: [agent('Nothing to note yet.')],
    },
    {
      id: 'lab-scan', title: 'lab scan', project: 'nightly', space: 'lab', machine: 'homelab', runtime: 'Codex', status: 'working',
      lines: [agent('Scanning the lab network.')],
    },
  ],
  approvals: [
    { id: 'a1', thread: 'review-inbox', question: 'Allow one git reset in review-inbox-4badbc?', command: 'git reset --hard origin/main', where: 'mini' },
    { id: 'a2', thread: 'invite-flow', question: 'Allow a push of 4 files to origin/invite-flow?', command: 'git push origin invite-flow', where: 'laptop' },
  ],
  machines: [
    { id: 'mini', kind: 'node', role: 'tug', load: 62, at: { lat: 64.15, lon: -21.94, place: 'Reykjavik' }, links: ['laptop', 'homelab', 'vps-1'] },
    { id: 'laptop', kind: 'node', role: 'carrier', load: 24, at: { lat: 38.72, lon: -9.14, place: 'Lisbon' }, links: ['phone', 'edge-1'] },
    { id: 'homelab', kind: 'node', role: 'island', load: 9, at: { lat: -1.29, lon: 36.82, place: 'Nairobi' } },
    { id: 'phone', kind: 'client', role: 'sub', at: { lat: -34.9, lon: -56.16, place: 'Montevideo' }, links: ['mini'] },
    { id: 'vps-1', kind: 'node', role: 'rig', load: 41, at: { lat: 1.35, lon: 103.82, place: 'Singapore' }, links: ['homelab', 'edge-1'] },
    { id: 'edge-1', kind: 'node', role: 'rig', online: false, at: { lat: -41.29, lon: 174.78, place: 'Wellington' } },
  ],
  sidebar: { home: { 'bakery-hq': 'bakery-hq', 'shop-site': 'shop-site', nightly: 'nightly' }, touched: {} },
  mods: [],
};

// MAX_TOTAL caps all user sources together, so the saved mods still fit in localStorage.
const MAX_LINES = 200, MAX_USER = 24, MAX_TOTAL = 1000000, MAX_SPACES = 48, MAX_AGENTS = 120, MAX_SEND = 4000;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// ---- mods ----

const draw = (): number => Math.floor(Math.random() * 2 ** 32);

function cleanUser(u: unknown): SavedMod['user'] | null {
  if (!isObj(u)) return null;
  const { title, kind, source } = u;
  if (typeof title !== 'string' || !title.trim() || title.length > MAX_TITLE) return null;
  if (kind !== 'overlay' && kind !== 'widget') return null;
  if (typeof source !== 'string' || !source || source.length > MAX_SOURCE) return null;
  return { title, kind, source };
}

const grantsFrom = (raw: unknown, base: Record<Grant, boolean>): Record<Grant, boolean> => {
  const out = { ...base };
  if (isObj(raw)) for (const g of GRANTS) if (typeof raw[g] === 'boolean') out[g] = raw[g];
  return out;
};

// Pure. Tolerant of any saved shape: a bad field falls back to its default, a bad mod is dropped.
export function mergeMods(defs: ModDef[], saved: unknown): { infos: ModInfo[]; saved: SavedMods } {
  const src = isObj(saved) ? saved : {};
  const infos: ModInfo[] = [];
  const out: SavedMods = {};
  const entry = (id: string): Record<string, unknown> => (isObj(src[id]) ? src[id] : {});
  const seedOf = (e: Record<string, unknown>): number => (typeof e.seed === 'number' && Number.isInteger(e.seed) ? e.seed : draw());

  for (const d of defs) {
    const e = entry(d.id);
    const wants = d.wants ?? [];
    const grants = grantsFrom(e.grants, { feed: wants.includes('feed'), desk: wants.includes('desk'), storage: wants.includes('storage'), sound: false });
    const on = typeof e.on === 'boolean' ? e.on : d.on;
    out[d.id] = { on, grants, seed: seedOf(e) };
    infos.push({ id: d.id, title: d.title, icon: d.icon, builtin: true, hasOverlay: !!d.overlay?.length, hasWidget: !!d.widget?.length, on, grants, stopped: false });
  }

  const builtin = new Set(defs.map((d) => d.id));
  const users = Object.keys(src)
    .filter((id) => /^u-\d{1,9}$/.test(id) && !builtin.has(id))
    .sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
  let total = 0;
  for (const id of users) {
    if (infos.length - defs.length >= MAX_USER) break;
    const e = entry(id);
    const user = cleanUser(e.user);
    if (!user || total + user.source.length > MAX_TOTAL) continue;
    total += user.source.length;
    const grants = grantsFrom(e.grants, { feed: false, desk: false, storage: false, sound: false });
    const on = typeof e.on === 'boolean' ? e.on : true;
    out[id] = { on, grants, seed: seedOf(e), user };
    infos.push({ id, title: user.title, icon: 'mods', builtin: false, hasOverlay: user.kind === 'overlay', hasWidget: user.kind === 'widget', on, grants, stopped: false });
  }
  return { infos, saved: out };
}

let savedMods: SavedMods = {};

export function hydrateMods(saved: unknown): void {
  const m = mergeMods(mods, saved);
  state.mods = m.infos;
  savedMods = m.saved;
}
hydrateMods(null);

export function serializeMods(): SavedMods {
  const out: SavedMods = {};
  for (const m of state.mods) {
    const s = savedMods[m.id];
    if (s) out[m.id] = { on: m.on, grants: { ...m.grants }, seed: s.seed, ...(s.user ? { user: { ...s.user } } : {}) };
  }
  return out;
}

export const modSource = (id: string): { title: string; kind: 'overlay' | 'widget'; source: string } | null => {
  const u = savedMods[id]?.user;
  return u ? { ...u } : null;
};
export const modSeed = (id: string): number => savedMods[id]?.seed ?? 0;

// A mod that is gone is not "known": an id is only ever looked up in state.mods.
const findMod = (id: unknown): ModInfo | undefined => (typeof id === 'string' ? state.mods.find((m) => m.id === id) : undefined);

// Returns false for an unknown mod or a non-boolean value. Turning a mod on clears its stopped mark.
export function setMod(id: string, on: unknown): boolean {
  const mod = findMod(id);
  if (!mod || typeof on !== 'boolean') return false;
  mod.on = on;
  if (on) mod.stopped = false;
  emit({ type: 'mods' });
  return true;
}

export function setGrant(id: string, grant: unknown, on: unknown): boolean {
  const mod = findMod(id);
  if (!mod || typeof on !== 'boolean' || !GRANTS.includes(grant as Grant)) return false;
  mod.grants[grant as Grant] = on;
  emit({ type: 'mods' });
  return true;
}

// ponytail: ids come from the highest user id plus one, so removing the newest mod reuses its id (and its stored keys). A persisted counter fixes that.
export function addMod(input: unknown): string | null {
  if (!isObj(input) || state.mods.filter((m) => !m.builtin).length >= MAX_USER) return null;
  const user = cleanUser({ title: typeof input.title === 'string' ? input.title.trim() : input.title, kind: input.kind, source: input.source });
  const used = Object.values(savedMods).reduce((n, s) => n + (s.user?.source.length ?? 0), 0);
  if (!user || used + user.source.length > MAX_TOTAL) return null;
  const n = Math.max(0, ...state.mods.map((m) => (m.builtin ? 0 : Number(m.id.slice(2))))) + 1;
  const id = `u-${n}`;
  const grants = { feed: false, desk: false, storage: false, sound: false };
  savedMods[id] = { on: true, grants, seed: draw(), user };
  state.mods.push({ id, title: user.title, icon: 'mods', builtin: false, hasOverlay: user.kind === 'overlay', hasWidget: user.kind === 'widget', on: true, grants: { ...grants }, stopped: false });
  emit({ type: 'mods' });
  return id;
}

export function removeMod(id: string): boolean {
  const i = state.mods.findIndex((m) => m.id === id && !m.builtin);
  if (i < 0) return false;
  state.mods.splice(i, 1);
  delete savedMods[id];
  emit({ type: 'mods' });
  return true;
}

// Pure. When the last start never settled (a mod may have hung the page), every user mod that is on stops.
export function hungMods(mods: readonly ModInfo[], unsettled: boolean): string[] {
  return unsettled ? mods.filter((m) => m.on && !m.builtin).map((m) => m.id) : [];
}

export function markStopped(id: string): void {
  const mod = findMod(id);
  if (!mod) return;
  mod.stopped = true;
  mod.on = false;
  emit({ type: 'mods' });
}

// ---- store ----

const subs = new Set<(s: State, ev?: StoreEvent) => void>();
let waits: (StoreEvent | undefined)[] | null = null;
const emit = (ev?: StoreEvent): void => { if (waits) waits.push(ev); else subs.forEach((fn) => fn(state, ev)); };
// Many changes at once, such as a new list of every agent: the whole desk draws once after them, not once for each. Each approval that went is still told; of those that came, and of the rest, the last.
export function together(run: () => void): void {
  if (waits) { run(); return; }
  waits = [];
  try { run(); } finally { const told = new Map(waits.map((e): [unknown, StoreEvent | undefined] => [e?.type === 'approval.resolved' ? e : e?.type === 'approval.new' || e?.type === 'mods' ? e.type : '', e])); waits = null; if (told.size > 1) told.delete(''); told.forEach((e) => emit(e)); }
}

export const getState = (): State => state;

export function subscribe(fn: (s: State, ev?: StoreEvent) => void): () => void {
  subs.add(fn);
  // ponytail: the demo feed starts with the first browser subscriber; a real feed replaces startSim.
  if (typeof document !== 'undefined') startSim();
  return () => { subs.delete(fn); };
}

// ---- scope and links

export { inScope, markOf, spaceState, stateOf };

// When the current thread falls out of scope, the first thread in scope takes its place. True when current changed.
function keepCurrent(): boolean {
  const cur = state.threads.find((t) => t.id === state.current);
  if (cur && inScope(state, cur)) return false;
  const first = state.threads.find((t) => inScope(state, t));
  if (!first || first.id === state.current) return false;
  state.current = first.id;
  return true;
}

const changed = (yes: boolean): boolean => { if (yes) emit(); return true; };

// A project window is locked to its project: nothing sets the scope to another project or to 'all'.
let locked = '';
export function lockProject(id: string): boolean {
  if (!state.projects.some((p) => p.id === id)) return false;
  locked = id;
  selectProject(id);
  return true;
}

export function selectProject(id: string): boolean {
  if (typeof id !== 'string' || (id !== 'all' && !state.projects.some((p) => p.id === id)) || (locked && id !== locked)) return false;
  const { scope } = state;
  const diff = scope.project !== id || !!scope.space;
  scope.project = id; scope.space = '';
  return changed(keepCurrent() || diff);
}

export function selectSpace(id: string): boolean {
  const sp = typeof id === 'string' ? state.spaces.find((x) => x.id === id) : undefined;
  if (!sp || (locked && sp.project !== locked)) return false;
  const { scope } = state;
  const diff = scope.space !== id || scope.project !== sp.project;
  scope.space = id; scope.project = sp.project;
  return changed(keepCurrent() || diff);
}

export function selectMachine(id: string): boolean {
  if (typeof id !== 'string' || (id !== '' && !state.machines.some((m) => m.id === id))) return false;
  const diff = state.machine !== id;
  state.machine = id;
  return changed(diff);
}

// Applies the store part of a link; returns the window to show ('space' is the panel, '' means the sidebar shows it), or null for a kind or id it does not know.
export function navigate(kind: unknown, id: unknown): string | null {
  if (typeof id !== 'string') return null;
  switch (kind) {
    case 'thread': {
      const t = state.threads.find((x) => x.id === id);
      if (!t || (locked && t.project !== locked)) return null;
      const { scope } = state;
      const before = JSON.stringify([state.current, scope]);
      state.current = id;
      scope.project = t.project; scope.space = state.spaces.some((x) => x.id === t.space) ? t.space : '';
      changed(before !== JSON.stringify([state.current, scope]));
      return 'space';
    }
    case 'machine': return selectMachine(id) ? 'map' : null;
    case 'project': return selectProject(id) ? '' : null;
    case 'space': return selectSpace(id) ? 'space' : null;
    case 'window': return id ? id : null;
    default: return null;
  }
}

const pushLine = (t: { lines: Line[] }, l: Line): void => {
  t.lines.push(l);
  if (t.lines.length > MAX_LINES) t.lines.splice(0, t.lines.length - MAX_LINES);
};

// An approval that is not a runner's ask: a card of the Baker's tool server (app/baker-tools.mjs). `answer` is told the owner's decision; the server's own word that the card is
// answered (or gone) takes the approval away, in every window.
const held = new Map<string, (decision: 'allow' | 'deny') => void>();
export function holdApproval(a: Approval, answer: (decision: 'allow' | 'deny') => void): void {
  if (state.approvals.some((x) => x.id === a.id)) return;
  state.approvals.push(a);
  held.set(a.id, answer);
  emit({ type: 'approval.new', approval: a });
}
export function releaseApproval(id: string, decision: 'allow' | 'deny'): void {
  held.delete(id);
  const n = state.approvals.length;
  cut(state.approvals, (a) => a.id === id);
  if (state.approvals.length !== n) emit({ type: 'approval.resolved', thread: 'Baker', decision });
}

export function resolveApproval(id: string, decision: unknown, failed?: (error: string) => void): StoreEvent | null {
  const i = state.approvals.findIndex((a) => a.id === id);
  if (i >= 0 && state.approvals[i]?.flow && typeof decision === 'string' && (decision === 'action:start' || decision === 'action:no' || decision === 'deny')) {
    const ra = asked.get(id), f = state.approvals[i]!.flow!;
    if (ra) void answerAgent(ra.thread, ra.ask, decision === 'deny' ? 'action:no' : decision, decision === 'action:start' ? JSON.stringify({ text: f.text, build: f.build, review: f.review }) : undefined).then((r) => { if (!r.ok) failed?.(String(r.error ?? 'It did not start')); });
    return null;
  }
  if (i >= 0 && state.approvals[i]?.bakery && (decision === 'deny' || (typeof decision === 'string' && decision.startsWith('action:')))) {
    const ra = asked.get(id);
    if (ra) void answerAgent(ra.thread, ra.ask, decision === 'deny' ? 'deny' : 'allow', decision === 'deny' ? undefined : JSON.stringify({ picks: [[]], texts: [String(decision).slice(7)] }));
    return null;
  }
  if (i >= 0 && state.approvals[i]?.gate && (decision === 'allow' || decision === 'everywhere' || decision === 'once' || decision === 'deny')) {
    const ra = asked.get(id);
    if (ra) void answerAgent(ra.thread, ra.ask, decision).then((r) => { if (!r.ok) failed?.(String(r.error ?? 'It did not work')); });
    return null;
  }
  if (i >= 0 && state.approvals[i]?.paper) {   // Accept and Refuse, and no other word: the allow of an action is not the owner's press on this
    const ra = asked.get(id);
    if (ra && (decision === 'action:accept' || decision === 'action:refuse')) void answerAgent(ra.thread, ra.ask, decision).then((r) => { if (!r.ok) failed?.(String(r.error ?? 'It did not work')); });
    return null;
  }
  if (i < 0 || (decision !== 'allow' && decision !== 'deny')) return null;
  const hold = held.get(id);
  if (hold) { hold(decision); return { type: 'approval.resolved', thread: 'Baker', decision }; }   // the card goes when the server says it was answered
  const ra = asked.get(id);
  if (ra) {   // a real agent's ask: the agent is told; its own asked event takes the approval away and says it was resolved
    void answerAgent(ra.thread, ra.ask, decision);
    return { type: 'approval.resolved', thread: state.threads.find((t) => t.id === ra.thread)?.title ?? ra.thread, decision };
  }
  const [approval] = state.approvals.splice(i, 1);
  const thread = state.threads.find((t) => t.id === approval!.thread);
  const allow = decision === 'allow';
  if (thread) {
    thread.status = allow ? 'working' : 'idle';
    if (allow) delete thread.stopped;
    pushLine(thread, tool(allow ? 'Allowed once' : 'Denied', approval!.command));
  }
  const ev: StoreEvent = { type: 'approval.resolved', thread: thread?.title ?? approval!.thread, decision };
  emit(ev);
  return ev;
}

// ---- spaces and agents ----

const freshId = (prefix: string, rows: { id: string }[]): string => {
  let n = 1;
  while (rows.some((r) => r.id === `${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
};
const cut = <T>(rows: T[], gone: (r: T) => boolean): void => {
  for (let i = rows.length - 1; i >= 0; i--) if (gone(rows[i]!)) rows.splice(i, 1);
};

// Removes agents and everything that points at them. The current agent moves to one in scope, else any (never out of a locked project), else none.
function removeThreads(ids: Set<string>): void {
  for (const id of ids) { runs.delete(id); loaded.delete(id); queue.delete(id); }
  for (const [k, v] of asked) if (ids.has(v.thread)) asked.delete(k);
  cut(state.threads, (t) => ids.has(t.id));
  cut(state.approvals, (a) => ids.has(a.thread));
  for (const t of state.threads) if (t.lead && ids.has(t.lead)) delete t.lead;
  if (!state.spaces.some((x) => x.id === state.scope.space)) state.scope.space = '';
  if (!state.threads.some((t) => t.id === state.current)) state.current = (state.threads.find((t) => inScope(state, t)) ?? (locked ? undefined : state.threads[0]))?.id ?? '';
  emit();
}

// A new, empty space in that project, on the machine of the project's last space. Returns its id.
export function addSpace(project: string): string | null {
  if (typeof project !== 'string' || !state.projects.some((p) => p.id === project && !p.path) || state.spaces.length >= MAX_SPACES) return null;
  const id = freshId('space', state.spaces);
  const machine = state.spaces.filter((x) => x.project === project).at(-1)?.machine ?? state.machines.find((m) => m.kind === 'node')?.id ?? '';
  state.spaces.push({ id, title: id, project, machine, worktree: id, branch: id, ahead: 0, files: [], changes: [] });
  emit();
  return id;
}

// Removes the space, its child spaces, their agents and their approvals.
export function deleteSpace(id: string): boolean {
  if (typeof id !== 'string' || !state.spaces.some((x) => x.id === id && !x.path)) return false;   // a real space goes only with its project
  const gone = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const x of state.spaces) if (x.parent && gone.has(x.parent) && !gone.has(x.id)) { gone.add(x.id); grew = true; }
  }
  cut(state.spaces, (x) => gone.has(x.id));
  removeThreads(new Set(state.threads.filter((t) => gone.has(t.space)).map((t) => t.id)));
  return true;
}

// A new idle agent in the space. Returns its id.
export function addAgent(space: string): string | null {
  const sp = typeof space === 'string' ? state.spaces.find((x) => x.id === space) : undefined;
  if (!sp || sp.path || state.threads.length >= MAX_AGENTS) return null;   // agents in real projects come later
  const id = freshId('agent', state.threads);
  state.threads.push({ id, title: id.replace('-', ' '), project: sp.project, space: sp.id, machine: sp.machine, runtime: RUNTIMES[0]!, status: 'idle', lines: [] });
  emit();
  return id;
}

// Removes the agent and its approvals; the agents it managed lose their lead.
export function deleteSession(id: string): boolean {
  const t = typeof id === 'string' ? state.threads.find((x) => x.id === id) : undefined;
  if (!t) return false;
  if (t.real) void agentsApi()?.kill(id);   // kill is delete: the process ends, the record goes, the log stays
  removeThreads(new Set([id]));
  return true;
}

// The agent goes idle and its approvals are dropped. It stays in its space. One that is idle or done is left as it is.
export function stopAgent(id: string): boolean {
  const t = typeof id === 'string' ? state.threads.find((x) => x.id === id) : undefined;
  if (!t) return false;
  if (t.real) { void agentsApi()?.stop(id); return true; }   // the turn ends with the agent's own events
  if (t.status !== 'working' && t.status !== 'needs') return true;
  cut(state.approvals, (a) => a.thread === id);
  t.status = 'idle';
  t.stopped = true;
  pushLine(t, tool('Stopped', 'by you'));
  emit({ type: 'thread.status', thread: id, status: 'idle' });
  return true;
}

// The person's line. The agent goes to working, unless a decision is still waiting for the person: then it keeps needing them.
export function sendLine(id: string, text: string): boolean {
  const t = typeof id === 'string' ? state.threads.find((x) => x.id === id) : undefined;
  const body = typeof text === 'string' ? text.trim() : '';
  if (!t || !body || body.length > MAX_SEND) return false;
  if (t.real) { void agentsApi()?.send(id, body); return true; }   // the line comes back as the agent's own agent.you event
  const l = you(body);
  pushLine(t, l);
  emit({ type: 'thread.line', thread: id, line: l });
  delete t.stopped;
  if (t.status !== 'working' && !state.approvals.some((a) => a.thread === id)) {
    t.status = 'working';
    emit({ type: 'thread.status', thread: id, status: 'working' });
  }
  return true;
}

export function setRuntime(id: string, runtime: string): boolean {
  const t = typeof id === 'string' ? state.threads.find((x) => x.id === id) : undefined;
  if (!t || t.real || typeof runtime !== 'string' || !RUNTIMES.includes(runtime)) return false;
  const diff = t.runtime !== runtime;
  t.runtime = runtime;
  return changed(diff);
}

export function setHunk(space: string, hunk: string, to: 'accepted' | 'rejected'): boolean {
  const sp = typeof space === 'string' ? state.spaces.find((x) => x.id === space && !x.path) : undefined;
  const h = sp && typeof hunk === 'string' ? sp.changes.flatMap((c) => c.hunks).find((x) => x.id === hunk) : undefined;
  if (!h || (to !== 'accepted' && to !== 'rejected')) return false;
  const diff = h.state !== to;
  h.state = to;
  return changed(diff);
}

// ---- real projects: git work trees on this machine (the app's registry), each with one space, main ----

const basename = (p: string): string => p.split('/').filter(Boolean).pop() ?? p;
// The x farthest from every other project's waters, so a new project lies apart.
function freeX(): number {
  let best = 300, far = -1;
  for (let x = 300; x <= 4500; x += 200) {
    const d = Math.min(...state.projects.map((p) => Math.abs(p.x - x)), 9999);
    if (d > far) { far = d; best = x; }
  }
  return best;
}

// The registry's list: [{id, path, color, title?, machine?}]. Tolerant of any shape. A real project that is new is added with its main space, a known one
// is updated in place, one that left the list goes with its space. A demo project is never replaced: a real id that is a demo id is skipped.
export function setRealProjects(list: unknown): boolean {
  const want = new Map<string, { path: string; color: string; title?: string; machine?: string }>();
  for (const e of Array.isArray(list) ? list : []) {
    if (!isObj(e) || typeof e.id !== 'string' || !e.id || typeof e.path !== 'string' || !e.path || want.has(e.id)) continue;
    if (state.projects.some((p) => p.id === e.id && !p.path)) continue;
    want.set(e.id, { path: e.path, color: typeof e.color === 'string' && e.color ? e.color : 'white', ...(typeof e.title === 'string' && e.title && e.title !== e.id ? { title: e.title } : {}), ...(typeof e.machine === 'string' && e.machine && e.machine !== HOME ? { machine: e.machine } : {}) });
  }
  const before = JSON.stringify([state.projects, state.spaces, state.scope]);
  for (const p of state.projects.filter((x) => x.path && !want.has(x.id))) {
    removeThreads(new Set(state.threads.filter((t) => t.real && t.project === p.id).map((t) => t.id)));   // ponytail: their processes keep running; the app decides about those
    cut(state.spaces, (x) => x.project === p.id);
    cut(state.projects, (x) => x.id === p.id);
  }
  for (const [id, w] of want) {
    let p: Project | undefined = state.projects.find((x) => x.id === id);
    if (p) Object.assign(p, w); else { p = { id, x: freeX(), ...w }; state.projects.push(p); }
    const sid = `${id}-main`, sp = state.spaces.find((x) => x.id === sid);
    if (sp) { sp.path = w.path; sp.worktree = basename(w.path); }
    else state.spaces.push({ id: sid, title: 'main', project: id, machine: w.machine ?? HOME, worktree: basename(w.path), branch: '', ahead: 0, files: [], changes: [], path: w.path });
  }
  if (state.scope.project !== 'all' && !state.projects.some((p) => p.id === state.scope.project)) { state.scope.project = state.projects[0]?.id ?? 'all'; state.scope.space = ''; }
  if (state.scope.space && !state.spaces.some((x) => x.id === state.scope.space)) state.scope.space = '';
  if (locked && !state.projects.some((p) => p.id === locked)) locked = '';
  keepCurrent();
  const diff = before !== JSON.stringify([state.projects, state.spaces, state.scope]);
  if (diff) emit();
  void loadSpaces();   // their worktrees are their other spaces; a no-op where there is no window.bakery.git
  void loadAgents();   // the app's agents belong to these projects: a no-op where there is no window.bakery.agents
  return diff;
}

// The spaces of a real project, as the app read them from git (git:worktrees): [{id, title, path, branch, main}]. The repo itself stays the project's main space;
// a worktree that is new gets a space, one git no longer lists goes (its agents stay, and show under the id they had).
export function setRealSpaces(project: string, list: unknown): boolean {
  if (!state.projects.some((p) => p.id === project && p.path) || !Array.isArray(list)) return false;
  const want = new Map<string, { title: string; path: string; branch: string }>();
  for (const e of list) {
    if (!isObj(e) || typeof e.id !== 'string' || !e.id || typeof e.path !== 'string' || !e.path || e.id === `${project}-main`) continue;
    want.set(e.id, { title: typeof e.title === 'string' && e.title ? e.title : basename(e.path), path: e.path, branch: typeof e.branch === 'string' ? e.branch : '' });
  }
  const before = JSON.stringify([state.spaces, state.scope]);
  cut(state.spaces, (x) => x.project === project && !!x.path && x.id !== `${project}-main` && !want.has(x.id));
  for (const [id, w] of want) {
    const sp = state.spaces.find((x) => x.id === id);
    if (sp) { sp.path = w.path; sp.title = w.title; sp.branch = w.branch; sp.worktree = basename(w.path); }
    else state.spaces.push({ id, title: w.title, project, machine: state.projects.find((p) => p.id === project)?.machine ?? HOME, worktree: basename(w.path), branch: w.branch, ahead: 0, files: [], changes: [], path: w.path });
  }
  if (state.scope.space && !state.spaces.some((x) => x.id === state.scope.space)) state.scope.space = '';
  const diff = before !== JSON.stringify([state.spaces, state.scope]);
  if (diff) emit();
  return diff;
}

let spacing: Promise<void> | null = null, spaceAgain = false, spaceFocus = false;
// Asks the app for the worktrees of every real project (and again when the window comes back: git is the truth). Safe to call at any time; a no-op without the app.
export function loadSpaces(): Promise<void> {
  const g = (globalThis as { bakery?: { git?: { worktrees?(id: string): Promise<{ ok?: boolean; data?: unknown } | undefined> } } }).bakery?.git;
  if (!g?.worktrees) return Promise.resolve();
  if (!spaceFocus && typeof addEventListener === 'function') { spaceFocus = true; addEventListener('focus', () => { void loadSpaces(); }); }
  if (spacing) { spaceAgain = true; return spacing; }
  spacing = (async () => {
    try {
      do {
        spaceAgain = false;
        await Promise.all(state.projects.filter((p) => p.path).map(async (p) => {   // one on a machine that is away keeps the spaces it had
          try { const r = await g.worktrees!(p.id); if (r?.ok) setRealSpaces(p.id, r.data); } catch { /* the spaces stay as they were */ }
        }));
      } while (spaceAgain);
    } finally { spacing = null; }
  })();
  return spacing;
}

// ---- real agents: runs of the engine (window.bakery.agents, live.ts) ----
// A real agent is a Thread (real set) in its project's space, so the sidebar, the Crew drawer, the tabs and the task bar show it as they show a demo one.
// Its RunView (agent-run.ts) is folded from the events: replay(id, 0) once, then the live ones. The thread's mark and its approvals follow the view.
interface AgentsApi {
  list(): Promise<unknown>; replay(id: string, after: number): Promise<unknown>; onEvent(cb: (e: unknown) => void): void;
  send(id: string, text: string): Promise<unknown>; answer(id: string, ask: string, decision: string, text?: string): Promise<unknown>; stop(id: string): Promise<unknown>; kill(id: string): Promise<unknown>;
}
const agentsApi = (): AgentsApi | undefined => { const a = (globalThis as { bakery?: { agents?: AgentsApi } }).bakery?.agents; return a && typeof a.list === 'function' ? a : undefined; };
const RT_NAME: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', grok: 'Grok', omp: 'oh-my-pi' };
const runs = new Map<string, RunView>();                         // agent id -> its view
const loaded = new Set<string>();                                // ids whose replay finished
const queue = new Map<string, unknown[]>();                      // live events held while their replay runs
const asked = new Map<string, { thread: string; ask: string; sent?: boolean }>(); // approval id -> the ask it stands for (sent: answered, waiting for asked)
const records = new Map<string, Record<string, unknown>>();      // the app's saved record of each agent
const watchers = new Set<(id: string, view: RunView) => void>();
const unlisted = new Set<string>();                              // ids an event named that the list did not have (asked once)

export const runtimeName = (runtime: string): string => RT_NAME[runtime] ?? runtime;
// Answers a real agent's ask once, from any button (the pane's dock, the approvals, Y and N): a second answer while the first one waits for the
// agent's asked event is dropped. A failed answer can be given again.
export async function answerAgent(id: string, ask: string, decision: string, text?: string): Promise<{ ok: boolean; error?: unknown }> {
  const a = agentsApi(), k = asked.get(`ra:${id}:${ask}`);
  if (!a) return { ok: false, error: 'not available' };
  if (k?.sent) return { ok: true };
  if (k) k.sent = true;
  let r: unknown;
  try { r = await a.answer(id, ask, decision, text); } catch (e) { r = { ok: false, error: e instanceof Error ? e.message : String(e) }; }
  const ok = isObj(r) && r.ok === true;
  if (!ok && k) k.sent = false;
  if (ok) dropAnswers(ask);
  return ok ? { ok } : { ok, error: isObj(r) ? r.error : 'no answer' };
}
export const runOf = (id: string): RunView | undefined => runs.get(id);
export function clearRun(id: string): void { const v = runs.get(id); if (v) { v.items = []; tell(id); } }   // its chat was written anew somewhere else: what comes next fills it
export function addOlder(id: string, events: readonly object[]): void { const v = runs.get(id); if (v) prepend(v, events); }   // nobody is told: the pane that asked first measures where its reader is, then draws
// What was just sent to an agent stands in its chat at once. Returns the way to take it off again.
export function sending(id: string, text: string, pics: Pic[]): () => void { const v = runs.get(id); if (!v) return () => {}; const seq = going(v, text, pics); tell(id); return () => { gone(v, seq); tell(id); }; }
// fn(id, view) after the view of any agent changed (one call for a whole replay). Returns the way to stop listening.
export function onRun(fn: (id: string, view: RunView) => void): () => void { watchers.add(fn); return () => { watchers.delete(fn); }; }
const tell = (id: string): void => { const v = runs.get(id); if (v) watchers.forEach((fn) => fn(id, v)); };

// The thread's mark and its approvals from its view. Emits what changed; returns whether anything did.
function syncAgent(id: string, decision = ''): boolean {
  const t = state.threads.find((x) => x.id === id && x.real), v = runs.get(id);
  if (!t || !v) return false;
  const sig = () => JSON.stringify([t.status, t.stopped, t.failed, t.real, t.subs, state.approvals.filter((a) => a.thread === id).map((a) => a.id)]);
  const was = sig();
  const subs = active(v.subs).map((x) => ({ id: x.id, title: x.title, at: x.at }));
  if (subs.length) t.subs = subs; else delete t.subs;
  t.status = v.asks.length ? 'needs' : v.working || subs.length ? 'working' : t.attention?.reason === 'finished' && !t.lead ? 'done' : 'idle';   // its own turn may be over while its subagents go on; a finished chat the owner has not looked at stays done
  if (v.exit !== undefined) t.stopped = true; else delete t.stopped;
  if (v.failed || t.attention?.reason === 'error') t.failed = true; else delete t.failed;
  t.told = true;   // the first told state, not the idle placeholder setRealAgents starts with
  const ids = new Set(v.asks.map((a) => `ra:${id}:${a.ask}`));
  const over = (a: Approval) => a.thread === id && !ids.has(a.id) && !held.has(a.id);   // a held card of the Baker's is not the run's to drop
  const gone = state.approvals.filter(over);
  cut(state.approvals, over);
  for (const a of gone) asked.delete(a.id);
  let fresh: Approval | undefined;
  for (const k of v.asks) {
    const aid = `ra:${id}:${k.ask}`;
    if (state.approvals.some((a) => a.id === aid)) continue;
    const q0 = k.questions?.[0];
    const ap: Approval = { id: aid, thread: id, question: k.ask.startsWith('ask-') ? (q0?.q || k.title || k.kind) : (k.title || k.kind), command: k.command ?? k.file ?? k.host ?? k.title, where: t.machine, ...(k.ask.startsWith('gate-') ? { gate: true } : {}), ...(k.paper ? { paper: { ...k.paper, ask: k.ask, note: k.command ?? '' } } : {}), ...(k.ask.startsWith('ask-') ? { bakery: true, answers: (q0?.options ?? []).map((o) => o.label), words: q0?.text } : {}), ...(k.ask.startsWith('flow-') && k.flow ? { flow: { text: k.command ?? '', build: k.flow.build, review: k.flow.review } } : {}) };
    state.approvals.push(ap); asked.set(aid, { thread: id, ask: k.ask });
    fresh ??= ap;
  }
  if (was === sig()) return false;
  if (fresh) emit({ type: 'approval.new', approval: fresh });
  else if (gone.length && (decision === 'allow' || decision === 'allow-session' || decision === 'deny')) emit({ type: 'approval.resolved', thread: t.title, decision: decision === 'deny' ? 'deny' : 'allow' });
  else emit({ type: 'thread.status', thread: id, status: t.status });
  return true;
}

// Folds events into an agent's view. The model, mode and effort a run starts with go to the thread too.
function applyEvents(id: string, events: unknown[]): void {
  const v = runs.get(id), t = state.threads.find((x) => x.id === id && x.real);
  if (!v) return;
  let decision = '';
  for (const e of events) {
    const x = e as { t?: unknown; decision?: unknown; model?: unknown; mode?: unknown; effort?: unknown } | null;
    reduce(v, e);
    if (x?.t === 'agent.asked' && typeof x.decision === 'string') decision = x.decision;
    if (x?.t === 'agent.started' && t?.real) for (const f of ['model', 'mode', 'effort'] as const) if (typeof x[f] === 'string' && x[f]) t.real[f] = x[f] as string;
  }
  syncAgent(id, decision);
  tell(id);
}

// One live event of any run, or several of one run. An agent this window does not know yet makes it ask the app for the list, once.
export function feedAgent(e: unknown): void {
  const l: unknown[] = Array.isArray(e) ? e : [e], id = (l[0] as { id?: unknown } | null | undefined)?.id;
  if (typeof id !== 'string') return;
  const q = queue.get(id);
  if (q) { q.push(...l); return; }
  if (!runs.has(id)) { if (!unlisted.has(id) && agentsApi()) { unlisted.add(id); void loadAgents(); } return; }
  applyEvents(id, l);
}

// The app's list of agents ([{id, agent, project, space, runtime, mode, model?, effort?, title}]). A new real agent gets its thread in its space and an
// empty view; one that left the list goes; a known one is updated in place. Records of an unknown project or space are skipped. True when anything changed.
export function setRealAgents(list: unknown): boolean {
  const want = new Map<string, Record<string, unknown>>();
  for (const e of Array.isArray(list) ? list : []) {
    if (!isObj(e) || typeof e.id !== 'string' || !e.id || typeof e.project !== 'string' || typeof e.runtime !== 'string' || want.has(e.id)) continue;
    if (!state.projects.some((p) => p.id === e.project && p.path) || state.threads.some((t) => t.id === e.id && !t.real)) continue;
    const space = typeof e.space === 'string' && state.spaces.some((x) => x.id === e.space && x.project === e.project) ? e.space : `${e.project}-main`;
    if (!state.spaces.some((x) => x.id === space)) continue;
    if (want.size >= MAX_AGENTS) break;
    want.set(e.id, { ...e, space });
  }
  const before = JSON.stringify([state.threads.filter((t) => t.real), state.scope]);
  const gone = state.threads.filter((t) => t.real && !want.has(t.id)).map((t) => t.id);
  if (gone.length) removeThreads(new Set(gone));
  for (const [id, e] of want) {
    records.set(id, e); unlisted.delete(id);
    const real = { runtime: String(e.runtime), mode: typeof e.mode === 'string' ? e.mode : 'ask', ...(typeof e.model === 'string' && e.model ? { model: e.model } : {}), ...(typeof e.effort === 'string' && e.effort ? { effort: e.effort } : {}) };
    const title = typeof e.title === 'string' && e.title ? e.title : typeof e.agent === 'string' ? e.agent : id;
    const t = state.threads.find((x) => x.id === id);
    const attention = isObj(e.attention) && (e.attention.reason === 'finished' || e.attention.reason === 'error' || e.attention.reason === 'permission') ? { reason: e.attention.reason, at: typeof e.attention.at === 'string' ? e.attention.at : '' } : undefined;
    if (t) { if (typeof e.lead === 'string' && e.lead) t.lead = e.lead; else delete t.lead; if (typeof e.run === 'string' && e.run) t.run = e.run; t.title = title; t.space = String(e.space); t.project = String(e.project); t.runtime = RT_NAME[real.runtime] ?? real.runtime; t.real = real; if (attention) t.attention = attention; else delete t.attention; if (e.failed === true) t.failed = true; if (e.notSaved === true) t.notSaved = true; else delete t.notSaved; }
    else state.threads.push({ id, title, project: String(e.project), space: String(e.space), machine: state.projects.find((p) => p.id === e.project)?.machine ?? HOME, runtime: RT_NAME[real.runtime] ?? real.runtime, status: 'idle', lines: [], real, ...(typeof e.lead === 'string' && e.lead ? { lead: e.lead } : {}), ...(typeof e.run === 'string' && e.run ? { run: e.run } : {}), ...(attention ? { attention } : {}), ...(e.failed === true ? { failed: true } : {}), ...(e.notSaved === true ? { notSaved: true } : {}) });
    const had = runs.has(id);
    if (!had) runs.set(id, empty());
    if (had || attention || e.failed === true) syncAgent(id);   // a new chat waits for its first view, so the told state is not the idle placeholder; attention can still mark it done
  }
  keepCurrent();
  const diff = before !== JSON.stringify([state.threads.filter((t) => t.real), state.scope]);
  if (diff) emit();
  return diff;
}

// The agent's mode, model or effort was changed (agents.set answered): the thread and its view show it. Nothing else changes.
export function markSet(id: string, o: { mode?: unknown; model?: unknown; effort?: unknown }): boolean {
  const t = state.threads.find((x) => x.id === id && x.real), v = runs.get(id);
  if (!t?.real || !v || !isObj(o)) return false;
  for (const f of ['mode', 'model', 'effort'] as const) if (typeof o[f] === 'string' && o[f]) { t.real[f] = o[f] as string; v[f] = o[f] as string; }
  emit();
  tell(id);
  return true;
}

async function replayAgent(a: AgentsApi, id: string, late: (StoreEvent | undefined)[]): Promise<void> {
  const v = runs.get(id);
  if (!v) return;
  queue.set(id, []);
  let ok = true;
  try {
    for (let page = 0; page < 50; page++) {
      const r = await a.replay(id, v.seq);
      if (isObj(r) && r.ok === false) { ok = false; break; }
      const evs = Array.isArray(r) ? r : isObj(r) ? r.data : null;
      if (!Array.isArray(evs) || !evs.length) break;
      for (const e of evs) reduce(v, e);
      if (evs.length < 20000) break;
    }
  } catch { ok = false; }
  const rec = records.get(id);
  if (ok) loaded.add(id);
  if (rec?.live === false && v.exit === undefined) { v.exit = -1; v.asks = []; v.working = false; }   // the app restarted since: nothing runs it now, so what the log left open is over
  if (rec) for (const f of ['mode', 'model', 'effort'] as const) if (typeof rec[f] === 'string' && rec[f]) v[f] = rec[f] as string;   // the app's record is the current setting
  const held = queue.get(id) ?? [];
  queue.delete(id);
  if (runs.get(id) !== v) return;
  const was = waits; waits = late; try { applyEvents(id, held); } finally { waits = was; }   // what it changed is told after the others
}

let connected = false, listing: Promise<void> | null = null, again = false;
// Asks the app for its agents and replays each new one. Safe to call at any time and from anywhere (a New agent form calls it after a start).
export function loadAgents(): Promise<void> {
  const a = agentsApi();
  if (!a) return Promise.resolve();
  if (!connected) { connected = true; try { a.onEvent(feedAgent); } catch { /* no live events */ } }
  if (listing) { again = true; return listing; }
  listing = (async () => {
    try {
      do {
        again = false;
        const r = await a.list();
        setRealAgents(Array.isArray(r) ? r : isObj(r) ? r.data : null);
        const late: (StoreEvent | undefined)[] = [];
        await Promise.all(state.threads.filter((t) => t.real && !loaded.has(t.id) && !queue.has(t.id)).map((t) => replayAgent(a, t.id, late)));
        together(() => { late.forEach((e) => emit(e)); });
      } while (again);
    } catch { /* the agents stay as they were */ }
    listing = null;
  })();
  return listing;
}

const LETTERS = ['M', 'A', 'D', 'R', '?'];
// git's answer for a real space: the branch, the commits ahead, and one Change for each side of each file (hunks load per file, on demand).
export function setGitStatus(space: string, status: GitStatus): boolean {
  const sp: Space | undefined = typeof space === 'string' ? state.spaces.find((x) => x.id === space && x.path) : undefined;
  if (!sp || !isObj(status) || typeof status.branch !== 'string' || !Array.isArray(status.files)) return false;
  const changes: Change[] = [];
  for (const f of status.files) {
    if (!isObj(f) || typeof f.path !== 'string') continue;
    if (typeof f.staged === 'string' && LETTERS.includes(f.staged)) changes.push({ file: f.path, hunks: [], staged: true, status: f.staged });
    if (typeof f.unstaged === 'string' && LETTERS.includes(f.unstaged)) changes.push({ file: f.path, hunks: [], staged: false, status: f.unstaged });
  }
  const ahead = Number.isInteger(status.ahead) && status.ahead > 0 ? status.ahead : 0;
  if (sp.branch === status.branch && sp.ahead === ahead && JSON.stringify(sp.changes) === JSON.stringify(changes)) return false;
  sp.branch = status.branch; sp.ahead = ahead; sp.changes = changes;
  emit();
  return true;
}

// The machines there are now. A load goes through setLoad: it moves all the time, and only its bar is drawn again.
export function setMachines(list: Machine[]): void {
  const next = list.map((m) => ({ ...m, load: m.load ?? state.machines.find((x) => x.id === m.id)?.load })).map(({ load, ...m }): Machine => (load === undefined ? m : { ...m, load })), key = (l: Machine[]) => JSON.stringify(l.map(({ load: _load, ...m }) => m));
  if (key(next) === key(state.machines.map((m) => ({ ...m })))) return;
  state.machines.splice(0, Infinity, ...next);
  if (state.machine && !next.some((m) => m.id === state.machine)) state.machine = '';
  emit();
}
export function setSidebar(order: State['sidebar']): void {
  if (JSON.stringify(order) === JSON.stringify(state.sidebar)) return;
  const { scope } = state, id = scope.project;
  // The owner took the project they stand in off the list: with no chat it goes, as any other does, and is not kept as the one that is open.
  if (!locked && state.sidebar?.home[id] === id && order && order.home[id] !== id && !state.threads.some((t) => t.project === id)) { scope.project = 'all'; scope.space = ''; }
  state.sidebar = order;
  emit();
}
// The runs of the workflows. A read that says the same tells nobody.
export function setPhones(p: State['phones']): void { if (JSON.stringify(p) === JSON.stringify(state.phones)) return; state.phones = p; emit(); }
export function setAnswered(a: State['answered']): void { if (JSON.stringify(a) === JSON.stringify(state.answered)) return; state.answered = a; emit(); }
export function setOpens(l: State['opens']): void { if (JSON.stringify(l ?? []) === JSON.stringify(state.opens ?? [])) return; state.opens = l; emit(); }   // documents and pictures that chats want brought up
export function setFlows(f: Flows | undefined): void { if (JSON.stringify(f) === JSON.stringify(state.flows)) return; state.flows = f; emit(); }
export function setLoad(id: string, load: number): void {
  const m = state.machines.find((x) => x.id === id);
  if (m && m.load !== load) { m.load = load; emit({ type: 'machine.load', machine: id, load }); }
}

// ---- the demo feed ----

const AGENT_LINES = [
  'Reading the file back to check the edit.',
  'That case passes. On to the next one.',
  'Found one more edge case, fixing it.',
  'Renaming the helper so the call sites read better.',
  'This part is done.',
];
const YOU_LINES = ['keep going', 'add a check for that', 'good, next'];
const TOOLS: [string, string, string?, string?][] = [
  ['Run', 'node --test hub/log.check.ts', '7 passed'],
  ['Run', 'node --test hub/inbox.check.ts', '12 passed'],
  ['Run', 'node --test hub/inbox.check.ts', undefined, '1 failed'],
  ['Edit', 'hub/log.ts', '+12', '-3'],
  ['Edit', 'hub/inbox.ts', '+5', '-1'],
  ['Read', 'hub/inbox.ts'],
];
const ASKS: [string, string][] = [
  ['one git reset', 'git reset --hard origin/main'],
  ['a push', 'git push origin main'],
  ['one clean', 'git clean -fd'],
];

export function simStep(s: State, rnd: () => number): StoreEvent | null {
  const pick = <T>(a: readonly T[]): T => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))]!;
  const roll = rnd();
  const demo = (t: { space: string }): boolean => !s.spaces.some((x) => x.id === t.space && x.path);   // the feed never touches a real space

  const line = (): StoreEvent | null => {
    const t = s.threads.filter((x) => x.status === 'working' && demo(x));
    if (!t.length) return null;
    const thread = pick(t);
    const k = rnd();
    const l: Line = k < 0.1 ? you(pick(YOU_LINES)) : k < 0.55 ? agent(pick(AGENT_LINES)) : tool(...pick(TOOLS));
    pushLine(thread, l);
    return { type: 'thread.line', thread: thread.id, line: l };
  };
  const load = (): StoreEvent | null => {
    const n = s.machines.filter((m) => m.kind === 'node' && typeof m.load === 'number');
    if (!n.length) return null;
    const m = pick(n);
    m.load = Math.max(2, Math.min(97, m.load! + Math.round(rnd() * 12 - 6)));
    return { type: 'machine.load', machine: m.id, load: m.load };
  };
  const status = (): StoreEvent | null => {
    const t = s.threads.filter((x) => (x.status === 'working' || x.status === 'idle') && demo(x));
    if (!t.length) return null;
    const thread = pick(t);
    thread.status = thread.status === 'working' ? 'idle' : 'working';
    delete thread.stopped;
    return { type: 'thread.status', thread: thread.id, status: thread.status };
  };
  const ask = (): StoreEvent | null => {
    if (s.approvals.length >= 3) return null;
    const t = s.threads.filter((x) => x.status === 'working' && demo(x) && !s.approvals.some((a) => a.thread === x.id));
    if (!t.length) return null;
    const thread = pick(t);
    const [what, command] = pick(ASKS);
    const approval: Approval = { id: `a${Math.floor(rnd() * 1e9).toString(36)}`, thread: thread.id, question: `Allow ${what} in ${thread.space}?`, command, where: thread.machine };
    thread.status = 'needs';
    delete thread.stopped;
    s.approvals.push(approval);
    return { type: 'approval.new', approval };
  };

  const ev = roll < 0.6 ? line() : roll < 0.92 ? load() : roll < 0.96 ? status() : ask();
  return ev ?? load();
}

let timer: ReturnType<typeof setTimeout> | undefined;
const later = (): void => {
  timer = setTimeout(() => {
    const ev = simStep(state, Math.random);
    if (ev) emit(ev);
    later();
  }, 500 + Math.random() * 900);
};
export function startSim(): void { if (timer === undefined && state.demo) later(); }   // never over live data
export function stopSim(): void { clearTimeout(timer); timer = undefined; }
