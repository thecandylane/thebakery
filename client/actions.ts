// The Bakery's one action list: everything a person (the buttons, the ⌘K bar) or the Baker can do, each with a risk grade, arguments and an
// optional undo. Every run, from anywhere, is logged here once (the last 200); the Baker widget reads the log. A window that is not the desk
// (a project window, the popped-out Baker) shares its log with the others through the app's `baker` bridge: each entry is sent
// to the app, which tells the other windows; an undo asked in a window that does not own the entry is sent to the one that does.
//
// Risk: read (looks only), write (changes something the person can see and undo), run (makes an agent or the machine act), destructive (cannot come back).
// When unsure an action is graded up, never down (Home Assistant's rule). `ask: true` always asks the owner whoever calls it (9c: the Baker's gate).
import { choiceOf } from './flow-choice.ts';
import { HOME, far } from './types.ts';
import { projectsOf, spacesOf } from './widgets.ts';
import { addAgent, addSpace, deleteSession, deleteSpace, getState, loadAgents, loadSpaces, markSet, resolveApproval, sendLine, setRealProjects, stopAgent, subscribe } from './store.ts';

export type Risk = 'read' | 'write' | 'run' | 'destructive';
export type Args = Record<string, string>;
export interface Opt { value: string; label: string }
// kind text: a field. kind pick: a kit pill; its options come from a function of the answers so far (a pick that is `required` and has none leaves the action out of reach).
// if: the argument applies only when this says so of the answers so far (hidden in the bar, never asked, never required otherwise). pre: a pick starts on its first option.
export interface Arg { name: string; label: string; kind: 'text' | 'pick'; required?: boolean; max?: number; if?(prev: Args): boolean; pre?: boolean; options?(prev: Args): Opt[] | Promise<Opt[]> }
// skip: nothing happened and nothing is said (a cancelled folder picker): the run is not logged
export interface Result { ok: boolean; text: string; go?: [string, string]; undo?: () => Promise<void>; skip?: boolean }
// key: the letter of a ⇧⌘ shortcut (shown as a keycap in the bar and bound by it)
// note: what the Baker needs to know to use it well (never shown to the person)
export interface Action { id: string; title: string; note?: string; args: Arg[]; risk: Risk; ask?: boolean; key?: string; when?(): boolean; run(a: Args, by?: 'you' | 'baker'): Promise<Result> }
export interface Entry {
  n: string; id: string; title: string; args: Args; by: 'you' | 'baker'; at: number; ok: boolean; text: string; go?: [string, string];
  undo?: () => Promise<void>;   // set in the window that ran it only
  canUndo?: boolean; undone?: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const first = (e: unknown): string => String(e instanceof Error ? e.message : e).split('\n').filter(Boolean).pop()?.trim().slice(0, 200) || 'failed';

// ---- the list
const reg = new Map<string, Action>();
export function add(...list: Action[]): void { for (const a of list) reg.set(a.id, a); }   // an id registered again replaces the old one
export const find = (id: string): Action | undefined => reg.get(id);
// What can be run now: an action with a `when` that says no is left out.
export const actions = (): Action[] => [...reg.values()].filter((a) => !a.when || a.when());

export const keycap = (key: string): string => `⇧⌘${key}`;
// Pure. The actions whose title has every typed word (the id counts too: "git" finds Commit).
export const match = (list: readonly Action[], typed: string): Action[] => {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((a) => words.every((w) => a.title.toLowerCase().includes(w) || a.id.includes(w)));
};

// ---- the log
const MAX = 200, mine = Math.random().toString(36).slice(2, 8);
let seq = 0;
const entries: Entry[] = [];
const subs = new Set<() => void>();
export const log = (): readonly Entry[] => entries;
// Clears the log, in every window (the app's copy too, so a window opened later does not bring it back).
const wipe = () => { entries.length = 0; subs.forEach((fn) => fn()); };
export function clear(): void { wipe(); bridge?.send('clear'); }
export function onLog(fn: () => void): () => void { subs.add(fn); return () => { subs.delete(fn); }; }

interface Bridge { send(t: string, v?: unknown): void; on(cb: (t: string, v: unknown) => void): void; history(): Promise<unknown> }
let bridge: Bridge | undefined;

const wire = (e: Entry): Record<string, unknown> => ({ n: e.n, id: e.id, title: e.title, args: e.args, by: e.by, at: e.at, ok: e.ok, text: e.text, ...(e.go ? { go: e.go } : {}), canUndo: !!e.undo, ...(e.undone ? { undone: true } : {}) });
function put(e: Entry, share: boolean): void {
  const i = entries.findIndex((x) => x.n === e.n);
  if (i >= 0) entries[i] = e; else entries.push(e);
  if (entries.length > MAX) entries.splice(0, entries.length - MAX);
  if (share) bridge?.send('entry', wire(e));
  subs.forEach((fn) => fn());
}
// An entry another window sent. Anything that is not the shape of one is dropped.
function ingest(v: unknown): void {
  if (!isObj(v) || typeof v.n !== 'string' || typeof v.id !== 'string' || typeof v.title !== 'string' || typeof v.at !== 'number' || typeof v.ok !== 'boolean' || typeof v.text !== 'string') return;
  if (entries.find((x) => x.n === v.n)?.undo) return;   // ours: the copy with its undo stays
  const args: Args = {};
  if (isObj(v.args)) for (const [k, x] of Object.entries(v.args)) if (typeof x === 'string') args[k] = x.slice(0, 400);
  const go = Array.isArray(v.go) && typeof v.go[0] === 'string' && typeof v.go[1] === 'string' ? ([v.go[0], v.go[1]] as [string, string]) : undefined;
  put({ n: v.n.slice(0, 40), id: v.id.slice(0, 80), title: v.title.slice(0, 80), args, by: v.by === 'baker' ? 'baker' : 'you', at: v.at, ok: v.ok, text: v.text.slice(0, 400), ...(go ? { go } : {}), canUndo: v.canUndo === true, ...(v.undone === true ? { undone: true } : {}) }, false);
}
// Joins this window to the app's shared log. A browser has no bridge: the log stays this window's own.
export function connect(b: Bridge | undefined = (globalThis as { bakery?: { baker?: Bridge } }).bakery?.baker): void {
  if (!b || bridge) return;
  bridge = b;
  b.on((t, v) => { if (t === 'entry') ingest(v); else if (t === 'clear') wipe(); else if (t === 'undo' && typeof v === 'string' && entries.find((x) => x.n === v)?.undo) void undo(v); });
  void b.history().then((l) => { if (Array.isArray(l)) l.forEach(ingest); }, () => {});
}

// Runs one action and logs it. A missing argument, an unknown id and a throw are logged as failures, never thrown.
export async function run(id: string, args: Args = {}, by: 'you' | 'baker' = 'you'): Promise<Entry> {
  const a = reg.get(id);
  const clean: Args = {};
  for (const x of a?.args ?? []) if (typeof args[x.name] === 'string') clean[x.name] = args[x.name]!.slice(0, x.max ?? 4000);
  let r: Result;
  const missing = a?.args.find((x) => x.required && (x.if?.(clean) ?? true) && !clean[x.name]?.trim());
  if (!a) r = { ok: false, text: `unknown action ${id}` };
  else if (a.when && !a.when()) r = { ok: false, text: 'not available now' };
  else if (missing) r = { ok: false, text: `${missing.label} is needed` };
  else if (by === 'baker' && id === 'approval.resolve' && clean.approval?.startsWith('bk:')) r = { ok: false, text: 'the Baker never answers its own requests' };
  else { try { r = await a.run(clean, by); } catch (e) { r = { ok: false, text: first(e) }; } }
  const e = entry(id, clean, by, r);
  if (!r.skip) put(e, true);
  return e;
}
const entry = (id: string, args: Args, by: 'you' | 'baker', r: Result): Entry => ({ n: `${mine}:${++seq}`, id, title: reg.get(id)?.title ?? id, args, by, at: Date.now(), ok: r.ok, text: r.text, ...(r.go ? { go: r.go } : {}), ...(r.undo ? { undo: r.undo, canUndo: true } : {}) });
// A call that never ran (the owner said no to the Baker's), put in the log as a failure.
export const refuse = (id: string, args: Args, by: 'you' | 'baker', text: string): void => put(entry(id, args, by, { ok: false, text }), true);

// Takes one entry back. An entry another window owns is asked of that window.
export async function undo(n: string): Promise<void> {
  const e = entries.find((x) => x.n === n);
  if (!e || e.undone || !e.canUndo) return;
  if (!e.undo) { bridge?.send('undo', n); return; }
  e.undone = true;
  put(e, true);
  try { await e.undo(); } catch (err) { e.undone = false; e.text = first(err); put(e, true); }
}

// ---- the Baker's tool server (app/baker-tools.mjs, in the desk's server) works from this list and runs its calls here, in the desk. serve() is the desk's alone.
// Only options that need no waiting: an async list is never called here (it asks the app: the runtimes' probe spawns every agent CLI), and the catalog is made again on every store change.
const AsyncFn = (async () => {}).constructor;
const wireArg = (a: Arg) => {
  let options: Opt[] | undefined;
  if (a.kind === 'pick' && a.options && !(a.options instanceof AsyncFn)) { try { const o = a.options({}); if (Array.isArray(o)) options = o.slice(0, 40); } catch { /* no list */ } }   // the rest the Baker learns by asking
  return { name: a.name, label: a.label, kind: a.kind, ...(a.required ? { required: true } : {}), ...(a.if ? { optional: true } : {}), ...(a.max ? { max: a.max } : {}), ...(options?.length ? { options } : {}) };
};
export const catalog = () => actions().map((a) => ({ id: a.id, title: a.title, risk: a.risk, ...(a.note ? { note: a.note } : {}), ...(a.ask ? { ask: true } : {}), args: a.args.map(wireArg) }));
export function serve(b: Pick<Bridge, 'send' | 'on'> | undefined = bridge): void {
  if (!b) return;
  let sent = '', timer: ReturnType<typeof setTimeout> | undefined;
  const push = () => { const c = catalog(), j = JSON.stringify(c); if (j !== sent) { sent = j; b.send('catalog', c); } };
  const soon = () => { clearTimeout(timer); timer = setTimeout(push, 300); };
  onLog(soon);
  subscribe(soon);
  const cards = new Map<string, { id: string; args: Args }>();
  b.on((t, v) => {
    if (t === 'again') { sent = ''; push(); return; }   // the server started anew and knows nothing
    if (!isObj(v)) return;
    if (t === 'call' && typeof v.rid === 'string' && typeof v.id === 'string') {
      const args: Args = {};
      if (isObj(v.args)) for (const [k, x] of Object.entries(v.args)) if (typeof x === 'string') args[k] = x;
      void run(v.id, args, 'baker').then((e) => b.send('result', { rid: v.rid, ok: e.ok, text: e.text }));
    } else if (t === 'need' && typeof v.card === 'string' && typeof v.id === 'string') cards.set(v.card, { id: v.id, args: isObj(v.args) ? (v.args as Args) : {} });
    else if (t === 'done' && typeof v.card === 'string') {
      const c = cards.get(v.card);
      cards.delete(v.card);
      if (c && v.allow === false) refuse(c.id, c.args, 'baker', 'denied by the owner');
    }
  });
  push();
}

// ---- the actions that need only the store and the app's calls (the desk adds its own: windows, links, mods, settings, the sea)
interface Reply { ok?: boolean; data?: unknown; error?: unknown }
interface Runtime { runtime: string; ok: boolean; modes: string[]; mode?: string; models?: string[]; names?: Record<string, string>; efforts?: Record<string, { list: [string, string][] }> }
export interface Where { machine: string; into: string }   // the folder a clone or a new project lands in, and whose folder that is
interface App {
  openProject?(id: string): void;
  repos?: { list(): Promise<unknown>; add(path?: string, machine?: string): Promise<Reply | undefined>; clone?(url: string, to?: Where): Promise<Reply | undefined>; create?(name: string, to?: Where): Promise<Reply | undefined>; folders?(q: string, machine?: string): Promise<Reply | undefined>; remove(id: string): Promise<unknown> };
  agents?: { runtimes(machine?: string): Promise<Reply>; start(o: Record<string, unknown>): Promise<Reply>; set(id: string, o: Record<string, unknown>): Promise<Reply>; rename?(id: string, name: string): Promise<Reply> };
  git?: {
    commit(id: string, m: string): Promise<Reply>; push(id: string): Promise<Reply>; fetch(id: string): Promise<Reply>;
    branches?(id: string): Promise<Reply>; worktreeAdd?(id: string, name: string, base?: string): Promise<Reply>; worktreeRemove?(id: string, space: string, force?: boolean): Promise<Reply>;
  };
}
const app = (): App | undefined => (globalThis as { bakery?: App }).bakery;
const bad = (r: Reply | undefined, fallback: string): Result | null => (r?.ok ? null : { ok: false, text: first(r?.error ?? fallback) });
const projects = (real: boolean): Opt[] => projectsOf(getState()).filter((p) => !!p.path === real).map((p) => ({ value: p.id, label: p.id }));
const spaces = (real: boolean): Opt[] => getState().spaces.filter((x) => !!x.path === real).map((x) => ({ value: x.id, label: `${x.project} / ${x.title}` }));
const agents = (real?: boolean): Opt[] => getState().threads.filter((t) => real === undefined || !!t.real === real).map((t) => ({ value: t.id, label: t.title }));
const some = (list: () => Opt[]) => () => list().length > 0;
const runtimes = async (machine?: string): Promise<Runtime[]> => { const r = await app()?.agents?.runtimes(machine); return Array.isArray(r?.data) ? (r!.data as Runtime[]).filter((x) => x.ok) : []; };
const kindOf = async (agent: string | undefined) => { const t = getState().threads.find((x) => x.id === agent); return (await runtimes(t?.machine)).find((r) => r.runtime === t?.real?.runtime); };
const slug = (name: string, fallback: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || fallback;
const pickProject = (real: boolean): Arg => ({ name: 'project', label: 'Project', kind: 'pick', required: true, options: () => projects(real) });
// The machines there are to choose from: none where there is one only. An argument that names one narrows what comes after it, and starts on the machine of what was chosen already.
export const machines = (): Opt[] => { const s = getState(), l = s.demo ? [] : s.machines.filter((m) => m.online !== false); return l.length > 1 ? l.map((m) => ({ value: m.id, label: m.title ?? m.id })) : []; };
const machineOf = (v: Args): string => (getState().spaces.find((x) => x.id === v.space) ?? getState().projects.find((p) => p.id === v.project))?.machine ?? HOME;
const onMachine: Arg = { name: 'machine', label: 'Machine', kind: 'pick', pre: true, if: () => machines().length > 0, options: (v) => { const at = v.machine || machineOf(v); return machines().sort((a, b) => +(b.value === at) - +(a.value === at)); } };
const there = <T extends { machine?: string }>(v: Args, x: T | undefined): boolean => !v.machine || (x?.machine ?? HOME) === v.machine;
// Where a machine keeps its projects: the folder most of them are in, the deepest of equals; ~/Dev when that says nothing.
export function homeOf(list: readonly { path?: string; machine?: string }[], machine: string): string {
  const n = new Map<string, number>();
  for (const p of list) if (p.path && (p.machine ?? HOME) === machine) { const up = p.path.replace(/\/[^/]+\/?$/, ''); if (up) n.set(up, (n.get(up) ?? 0) + 1); }
  const [best] = [...n].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  return best && best[1] > 1 ? best[0] : '~/Dev';
}
const where = (a: Args): Where => { const machine = a.machine || HOME; return { machine, into: a.into?.trim() || homeOf(getState().projects, machine) }; };
const repos = (): Opt[] => projects(true).filter((o) => !far(getState().projects.find((p) => p.id === o.value))), pickRepo = (): Arg => ({ ...pickProject(true), options: repos });   // git runs on this Mac
const text = (name: string, label: string, required = true): Arg => ({ name, label, kind: 'text', required });
const isReal = (project: string | undefined) => !!getState().projects.find((p) => p.id === project)?.path;
const reload = async () => { try { const r = await app()?.repos?.list(); setRealProjects(Array.isArray(r) ? r : isObj(r) ? r.data : null); } catch { /* the projects stay as they were */ } };
// A project the app added (a folder picked, cloned or created): its link works at once, and Undo forgets it (the folder stays).
async function added(r: Reply | undefined, said: string): Promise<Result> {
  const f = bad(r, 'could not add it');
  if (f) return f;
  const p = isObj(r!.data) ? r!.data : null;   // null: the picker was cancelled
  if (!p || typeof p.id !== 'string') return { ok: true, text: 'no folder chosen', skip: true };
  const id = p.id;
  await reload();
  return { ok: true, text: `${id} ${said}`, go: ['project', id], undo: async () => { await app()?.repos?.remove(id); await reload(); } };
}
const spaceOf = (id: string | undefined) => getState().spaces.find((x) => x.id === id);
// What the sidebar's ＋ buttons and New menu may offer: the project can get a space; the space can get an agent (a real one in a real space, a made-up one in a demo space); '' when this window cannot.
export const spaceable = (project: string): boolean => startable().some((o) => o.value === project);
export const agentIn = (space: string): string => {
  const sp = getState().spaces.find((x) => x.id === space), id = sp?.path ? 'agent.start' : sp ? 'agent.add' : '', a = reg.get(id);
  return a && (!a.when || a.when()) ? id : '';
};
// the spaces that can go: a demo one, or a worktree (never the repo itself)
const deletable = (): Opt[] => getState().spaces.filter((x) => (!x.path || (x.id !== `${x.project}-main` && !!app()?.git?.worktreeRemove))).map((x) => ({ value: x.id, label: `${x.project} / ${x.title}` }));
const startable = (v: Args = {}): Opt[] => projectsOf(getState()).filter((p) => (!p.path || !!app()?.git?.worktreeAdd) && there(v, p)).map((p) => ({ value: p.id, label: v.machine ? p.title ?? p.id : p.id }));

add(
  {
    id: 'project.add', title: 'New project', args: [], risk: 'write', key: 'N', when: () => !!app()?.repos?.add,
    async run() { return added(await app()!.repos!.add(), 'added'); },
  },
  {
    // a folder by its path, on any machine: what the native folder window cannot do
    id: 'project.folder', title: 'Add folder', risk: 'write', args: [onMachine, text('path', 'Folder')], when: () => !!app()?.repos?.folders,
    async run(a) { return added(await app()!.repos!.add(a.path!.trim(), a.machine || HOME), 'added'); },
  },
  {
    id: 'project.clone', title: 'Clone project', risk: 'write', args: [onMachine, text('url', 'URL'), text('into', 'In', false)], when: () => !!app()?.repos?.clone,
    async run(a) { return added(await app()!.repos!.clone!(a.url!.trim(), where(a)), 'cloned'); },
  },
  {
    id: 'project.create', title: 'Create project', risk: 'write', args: [onMachine, text('name', 'Name'), text('into', 'In', false)], when: () => !!app()?.repos?.create,
    async run(a) { return added(await app()!.repos!.create!(a.name!.trim(), where(a)), 'created'); },
  },
  {
    id: 'project.remove', title: 'Remove from sidebar', risk: 'destructive', note: 'Takes it off the list. Its folder stays.', args: [pickProject(true)], when: () => !!app()?.repos?.remove && projects(true).length > 0,
    async run(a) {
      if (!isReal(a.project)) return { ok: false, text: 'unknown project' };
      const f = bad(await app()!.repos!.remove(a.project!) as Reply | undefined, 'could not remove it');
      if (f) return f;
      await reload();
      return { ok: true, text: `${a.project} removed` };
    },
  },
  {
    id: 'project.open', title: 'Open project window', risk: 'read', args: [{ name: 'project', label: 'Project', kind: 'pick', required: true, options: () => projectsOf(getState()).map((p) => ({ value: p.id, label: p.id })) }],
    async run(a) {
      if (!getState().projects.some((p) => p.id === a.project)) return { ok: false, text: 'unknown project' };
      const x = app();
      if (x?.openProject) x.openProject(a.project!); else window.open('?project=' + encodeURIComponent(a.project!), '_blank');
      return { ok: true, text: `${a.project} opened`, go: ['project', a.project!] };
    },
  },
  {
    // a real project's space is a git worktree on a new branch; a demo project's is a made-up one (no name, no branch)
    id: 'space.add', title: 'New space', risk: 'write', when: () => startable().length > 0,
    args: [
      onMachine, { name: 'project', label: 'Project', kind: 'pick', required: true, options: startable },
      { ...text('name', 'Name'), if: (v) => isReal(v.project) },
      { name: 'base', label: 'From', kind: 'pick', pre: true, if: (v) => isReal(v.project), options: async (v) => { const r = await app()?.git?.branches?.(v.project ?? ''); return Array.isArray(r?.data) ? (r!.data as string[]).map((b) => ({ value: b, label: `from ${b}` })) : []; } },
    ],
    async run(a) {
      if (!isReal(a.project)) {
        const id = addSpace(a.project!);
        return id ? { ok: true, text: `${id} added`, go: ['space', id], undo: async () => { deleteSpace(id); } } : { ok: false, text: 'no room for another space' };
      }
      const project = a.project!, name = a.name!.trim(), r = await app()!.git!.worktreeAdd!(project, name, a.base || undefined);
      const f = bad(r, 'could not add the space'), id = isObj(r.data) && typeof r.data.id === 'string' ? r.data.id : '';
      if (f || !id) return f ?? { ok: false, text: 'could not add the space' };
      await loadSpaces();
      return { ok: true, text: `${name} in ${project}`, go: ['space', id], undo: async () => {   // a space that has changes by now stays, and the card says why
        const u = await app()?.git?.worktreeRemove?.(project, id, false);
        await loadSpaces();
        if (!u?.ok) throw new Error(first(u?.error ?? 'could not undo'));
      } };
    },
  },
  {
    // a worktree with changes is refused ('has changes') until the same call is made with force; the bar starts on keeping them (a lone option would be picked for the person)
    id: 'space.delete', title: 'Delete space', risk: 'destructive', when: () => deletable().length > 0,
    args: [
      { name: 'space', label: 'Space', kind: 'pick', required: true, options: deletable },
      { name: 'force', label: 'Changes', kind: 'pick', pre: true, if: (v) => !!spaceOf(v.space)?.path, options: () => [{ value: 'no', label: 'Keep them' }, { value: 'yes', label: 'Discard them' }] },
    ],
    async run(a) {
      const sp = spaceOf(a.space);
      if (!sp) return { ok: false, text: 'unknown space' };
      if (!sp.path) return deleteSpace(sp.id) ? { ok: true, text: `${sp.id} deleted` } : { ok: false, text: 'unknown space' };
      const r = await app()!.git!.worktreeRemove!(sp.project, sp.id, a.force === 'yes'), f = bad(r, 'could not delete it');
      if (f) return f;
      for (const t of getState().threads.filter((x) => x.space === sp.id)) deleteSession(t.id);   // the agents that worked in it go with it
      await loadSpaces();
      return { ok: true, text: isObj(r.data) && r.data.trash ? `${sp.title} deleted; its changes are in the Trash` : `${sp.title} deleted` };
    },
  },
  {
    id: 'agent.add', title: 'New agent', risk: 'write', args: [{ name: 'space', label: 'Space', kind: 'pick', required: true, options: () => spaces(false) }], when: some(() => spaces(false)), key: 'A',
    async run(a) {
      const id = addAgent(a.space!);
      return id ? { ok: true, text: `${id} in ${a.space}`, go: ['thread', id], undo: async () => { deleteSession(id); } } : { ok: false, text: 'no room for another agent' };
    },
  },
  {
    id: 'agent.start', title: 'Start agent', risk: 'run', note: 'A piece of work of any size (code, research, a search) goes to an agent: put the whole task in text. No runtime: Claude.', when: () => !!app()?.agents?.start && spaces(true).length > 0,
    args: [
      onMachine, { name: 'space', label: 'Space', kind: 'pick', required: true, options: (v) => spacesOf(getState(), '').filter((x) => there(v, x)).map((x) => ({ value: x.id, label: `${(v.machine && getState().projects.find((p) => p.id === x.project)?.title) || x.project} / ${x.title}` })) },
      { name: 'runtime', label: 'Runtime', kind: 'pick', pre: true, options: async (v) => (await runtimes(spaceOf(v.space)?.machine)).map((r) => ({ value: r.runtime, label: r.runtime })) },
      text('name', 'Name', false), text('text', 'Task', false),
    ],
    async run(a) {
      const sp = getState().spaces.find((x) => x.id === a.space && x.path), l = await runtimes(sp?.machine), rt = a.runtime ? l.find((x) => x.runtime === a.runtime) : l.find((x) => x.runtime === 'claude') ?? l[0];
      if (!sp || !rt) return { ok: false, text: 'unknown space or runtime' };
      const task = a.text?.trim() ?? '', name = a.name?.trim() || task.split('\n')[0]!.slice(0, 60) || rt.runtime;
      const r = await app()!.agents!.start({ agent: slug(name, rt.runtime), project: sp.project, space: sp.id, runtime: rt.runtime, mode: rt.mode || rt.modes[0], title: name, ...(task ? { text: task, prompt: task } : {}) });
      const f = bad(r, 'could not start');
      const id = isObj(r.data) && typeof r.data.id === 'string' ? r.data.id : '';
      if (f || !id) return f ?? { ok: false, text: 'could not start' };
      await loadAgents();
      return { ok: true, text: `${name} in ${sp.title}`, go: ['thread', id], undo: async () => { deleteSession(id); } };
    },
  },
  {
    id: 'agent.stop', title: 'Stop agent', risk: 'write', args: [{ name: 'agent', label: 'Agent', kind: 'pick', required: true, options: () => agents() }], when: some(() => agents()),
    async run(a) { return stopAgent(a.agent!) ? { ok: true, text: `${a.agent} stopped`, go: ['thread', a.agent!] } : { ok: false, text: 'unknown agent' }; },
  },
  {
    id: 'agent.delete', title: 'Delete agent', risk: 'destructive', args: [{ name: 'agent', label: 'Agent', kind: 'pick', required: true, options: () => agents() }], when: some(() => agents()),
    async run(a) { return deleteSession(a.agent!) ? { ok: true, text: `${a.agent} deleted` } : { ok: false, text: 'unknown agent' }; },
  },
  {
    id: 'agent.send', title: 'Tell agent', risk: 'run', args: [{ name: 'agent', label: 'Agent', kind: 'pick', required: true, options: () => agents() }, text('text', 'Words')], when: some(() => agents()),
    async run(a) { return sendLine(a.agent!, a.text!) ? { ok: true, text: 'sent', go: ['thread', a.agent!] } : { ok: false, text: 'unknown agent, or the words are too long' }; },
  },
  {
    // run: a mode can take the agent's asking away (full)
    id: 'agent.set', title: 'Set agent mode', risk: 'run', when: () => !!app()?.agents && agents(true).length > 0,
    args: [
      { name: 'agent', label: 'Agent', kind: 'pick', required: true, options: () => agents(true) },
      { name: 'mode', label: 'Mode', kind: 'pick', required: true, options: async (prev) => { const t = getState().threads.find((x) => x.id === prev.agent); return ((await runtimes(t?.machine)).find((r) => r.runtime === t?.real?.runtime)?.modes ?? []).map((m) => ({ value: m, label: m })); } },
    ],
    async run(a) {
      const t = getState().threads.find((x) => x.id === a.agent && x.real), was = t?.real?.mode;
      if (!t) return { ok: false, text: 'unknown agent' };
      const f = bad(await app()!.agents!.set(t.id, { mode: a.mode }), 'could not set it');
      if (f) return f;
      markSet(t.id, { mode: a.mode });
      return { ok: true, text: `${t.title}: ${a.mode}`, go: ['thread', t.id], ...(was ? { undo: async () => { await app()?.agents?.set(t.id, { mode: was }); markSet(t.id, { mode: was }); } } : {}) };
    },
  },
  {
    id: 'agent.model', title: 'Set agent model and effort', risk: 'write', when: () => !!app()?.agents && agents(true).length > 0,
    args: [
      { name: 'agent', label: 'Agent', kind: 'pick', required: true, options: () => agents(true) },
      { name: 'model', label: 'Model', kind: 'pick', options: async (prev) => { const r = await kindOf(prev.agent); return (r?.models ?? []).map((m) => ({ value: m, label: r!.names?.[m] ?? m })); } },
      { name: 'effort', label: 'Effort', kind: 'pick', options: async (prev) => { const r = await kindOf(prev.agent); return (r?.efforts?.[prev.model || getState().threads.find((t) => t.id === prev.agent)?.real?.model || '']?.list ?? []).map(([value, label]) => ({ value, label })); } },
    ],
    async run(a) {
      const t = getState().threads.find((x) => x.id === a.agent && x.real), r = await kindOf(a.agent), model = a.model || t?.real?.model || '', efforts = (r?.efforts?.[model]?.list ?? []).map(([id]) => id);
      if (!t || !r) return { ok: false, text: 'unknown agent' };
      if (a.model && !r.models?.includes(a.model)) return { ok: false, text: `no such model; there is ${(r.models ?? []).join(', ')}` };
      if (a.effort && !efforts.includes(a.effort)) return { ok: false, text: `no such effort for ${model}; there is ${efforts.join(', ')}` };
      const o = { ...(a.model ? { model: a.model } : {}), ...(a.effort ? { effort: a.effort } : {}) };
      if (!Object.keys(o).length) return { ok: false, text: 'a model or an effort is needed' };
      const f = bad(await app()!.agents!.set(t.id, o), 'could not set it');
      if (f) return f;
      markSet(t.id, o);
      return { ok: true, text: `${t.title}: ${Object.values(o).join(', ')}`, go: ['thread', t.id] };
    },
  },
  {
    id: 'agent.rename', title: 'Rename agent', risk: 'write', when: () => !!app()?.agents?.rename && agents(true).length > 0,
    args: [{ name: 'agent', label: 'Agent', kind: 'pick', required: true, options: () => agents(true) }, text('name', 'Name')],
    async run(a) {
      const t = getState().threads.find((x) => x.id === a.agent && x.real), was = t?.title ?? '';
      if (!t) return { ok: false, text: 'unknown agent' };
      return bad(await app()!.agents!.rename!(t.id, a.name!.trim()), 'could not rename it') ?? { ok: true, text: `${was} is now ${a.name!.trim()}`, go: ['thread', t.id], undo: async () => { await app()?.agents?.rename?.(t.id, was); } };
    },
  },
  {
    id: 'approval.resolve', title: 'Answer a request', risk: 'run', ask: true, when: () => getState().demo && getState().approvals.length > 0,   // live, only the agent's pane answers: it shows the whole request
    args: [
      { name: 'approval', label: 'Request', kind: 'pick', required: true, options: () => getState().approvals.map((p) => ({ value: p.id, label: `${p.thread}: ${p.command}` })) },
      { name: 'decision', label: 'Answer', kind: 'pick', required: true, options: () => [{ value: 'allow', label: 'Allow once' }, { value: 'deny', label: 'Deny' }] },
    ],
    async run(a) { return resolveApproval(a.approval!, a.decision) ? { ok: true, text: a.decision === 'allow' ? 'allowed once' : 'denied' } : { ok: false, text: 'that request is gone' }; },
  },
  {
    // run: the repo's hooks run
    id: 'git.commit', title: 'Commit', risk: 'run', args: [pickProject(true), text('message', 'Message')], when: () => !!app()?.git && projects(true).length > 0,   // a project of another machine commits there
    async run(a) { const r = await app()!.git!.commit(a.project!, a.message!); return bad(r, 'could not commit') ?? { ok: true, text: `committed ${String(r.data ?? '').slice(0, 12)}`.trim(), go: ['project', a.project!] }; },
  },
  {
    id: 'git.push', title: 'Push', risk: 'run', args: [pickProject(true)], when: () => !!app()?.git && projects(true).length > 0,
    async run(a) { const r = await app()!.git!.push(a.project!); return bad(r, 'the push was refused') ?? { ok: true, text: `${a.project} pushed`, go: ['project', a.project!] }; },
  },
  {
    // write: it moves the remote branches
    id: 'git.fetch', title: 'Fetch', risk: 'write', args: [pickRepo()], when: () => !!app()?.git && repos().length > 0,
    async run(a) { const r = await app()!.git!.fetch(a.project!); return bad(r, 'could not fetch') ?? { ok: true, text: `${a.project} fetched` }; },
  },
  {
    id: 'workflow.start', title: 'Start workflow', risk: 'run', ask: true, note: 'The steps are the project\'s own. Build and review left out are the form\'s choice. Any project this desk can act in.',
    when: () => getState().projects.some((p) => p.path),
    args: [
      { name: 'project', label: 'Project', kind: 'pick', required: true, options: () => projectsOf(getState()).filter((p) => p.path).map((p) => ({ value: p.id, label: p.title ?? p.id })) },
      { name: 'space', label: 'Space', kind: 'pick', options: (v) => getState().spaces.filter((s) => s.project === v.project && s.path).map((s) => ({ value: s.id, label: s.title })) },
      text('text', 'Task'),
      { name: 'build', label: 'Build', kind: 'pick', options: async (v) => { const l = await runtimes(getState().projects.find((p) => p.id === v.project)?.machine); const c = choiceOf(l); return l.map((r) => ({ value: r.runtime, label: r.runtime })).sort((a, b) => +(b.value === c.build) - +(a.value === c.build)); } },
      { name: 'review', label: 'Review', kind: 'pick', options: async (v) => { const l = await runtimes(getState().projects.find((p) => p.id === v.project)?.machine); const c = choiceOf(l); return l.map((r) => ({ value: r.runtime, label: r.runtime })).sort((a, b) => +(b.value === c.review) - +(a.value === c.review)); } },
    ],
    async run(a) {
      const desk = globalThis as { bakery?: { flow?: (op: string, o: Record<string, unknown>) => Promise<Reply & { data?: { id?: string; title?: string } }> } };
      const flow = desk.bakery?.flow;
      if (!flow) return { ok: false, text: 'not available' };
      const l = await runtimes(getState().projects.find((p) => p.id === a.project)?.machine), c = choiceOf(l), build = a.build || c.build, review = a.review || c.review;
      if (!build || !review) return { ok: false, text: 'unknown program' };
      const r = await flow('start', { project: a.project, space: a.space || `${a.project}-main`, text: a.text, build, review });
      if (!r.ok) return { ok: false, text: first(r.error ?? 'It did not start') };
      const id = r.data?.id ?? '';
      return { ok: true, text: r.data?.title || id || 'Started', ...(id ? { go: ['run', id] as [string, string] } : {}) };
    },
  },
);
