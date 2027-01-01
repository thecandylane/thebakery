// Shared types, and the mod limits that the shell and the Mods page both check.
import type { Run, Trigger } from '../flows/types.ts';

export type Status = 'working' | 'needs' | 'idle' | 'done';
export type Line =
  | { kind: 'you'; text: string }
  | { kind: 'agent'; text: string }
  | { kind: 'tool'; label?: string; text: string; good?: string; bad?: string };
// path: set on a real project (a folder on its machine); absent on a demo one. title: its name, when the id says more than that (a project of another machine); machine: where it is, this one when it says nothing
export interface Project { id: string; color: string; x: number; path?: string; title?: string; machine?: string }   // color: a palette name; x: where its waters lie in the world, 0..4800
// header and lines: the real text of a hunk (a real project); the demo has only the counts
export interface Hunk { id: string; plus: number; minus: number; state: 'open' | 'accepted' | 'rejected'; header?: string; lines?: { k: ' ' | '+' | '-'; t: string }[] }
// staged and status: real git, one Change for each side of a file (hunks load on demand); status is its letter (M A D R ?)
export interface Change { file: string; hunks: Hunk[]; staged?: boolean; status?: string }
// one working desk inside a project; parent is set on a worktree child; ahead counts commits ahead of the main branch; path: the real folder (a real project)
export interface Space { id: string; title: string; project: string; machine: string; worktree: string; parent?: string; branch: string; ahead: number; files: string[]; changes: Change[]; path?: string }
// what the node's git status answers (preload window.bakery.git.status)
export interface GitFile { path: string; staged: '' | 'M' | 'A' | 'D' | 'R'; unstaged: '' | 'M' | 'D' | '?' }
export interface GitStatus { branch: string; upstream: string | null; ahead: number; behind: number; behindMain?: number; initial?: boolean; files: GitFile[] }   // initial: no commit yet
export interface Scope { project: string; space: string }   // project: 'all' or a project id; space: '' or a space id
export type NavKind = 'thread' | 'machine' | 'project' | 'space' | 'window' | 'run';
export const RUNTIMES: readonly string[] = ['Claude Code', 'Codex', 'Grok', 'Gemini', 'oh-my-pi', 'Local'];
// lead: the id of the agent that manages this one
// run: the workflow run that made this chat (flows.runs). While that run is not over its chats belong to the run's row and pane; one that is still here after it was taken out of the archive again, or its run was removed, is a chat like any other.
// real: set on an agent that is a real run of the engine; its id is the run id, runtime is the display name and real.runtime the runner's name (claude, codex, grok, omp).
// Its mark follows its events (store.ts runOf): needs while an ask is open, working while a turn runs, else idle; stopped after it exited. failed: an error came and no turn has started since.
export interface Thread { id: string; title: string; project: string; space: string; machine: string; runtime: string; status: Status; stopped?: boolean; failed?: boolean; told?: boolean; notSaved?: boolean; real?: { runtime: string; mode: string; model?: string; effort?: string }; lines: Line[]; lead?: string; run?: string; attention?: { reason: 'finished' | 'error' | 'permission'; at: string }; subs?: { id: string; title: string; at: number }[]; review?: { files: number; plus: number; minus: number } }
export interface Approval { id: string; thread: string; question: string; command: string; where: string; gate?: boolean; bakery?: boolean; answers?: string[]; words?: boolean; flow?: { text: string; build: string; review: string }; paper?: { kind: string; id: string; ask: string; note: string } }
export type Role = 'carrier' | 'tug' | 'island' | 'rig' | 'sub';   // the vessel a machine shows as, in the sea, the sidebar and Estate
export interface Machine {
  id: string; kind: 'node' | 'client'; load?: number; title?: string;   // title: what it is called, when that is not its id
  role?: Role; online?: boolean;                      // online: absent means true
  takes?: boolean;                                    // a chat of this Mac can go on there
  note?: string;                                      // on a phone: since when it is away, or that nothing here is linked to it
  at?: { lat: number; lon: number; place: string };   // where it sits on the map
  links?: string[];                                   // ids of the machines it is linked to
}

export const HOME = 'laptop';   // the id of the machine this window runs on
// Pure. A real project or space of another machine: git, the shells, Finder and the files here are this Mac's, so none of them is offered for it.
export const far = (x: { path?: string; machine?: string } | undefined): boolean => !!x?.path && !!x.machine && x.machine !== HOME;
export const machineName = (s: { machines: Machine[] }, id: string): string => s.machines.find((m) => m.id === id)?.title ?? id;

export type Grant = 'feed' | 'desk' | 'storage' | 'sound';
export const GRANTS: readonly Grant[] = ['feed', 'desk', 'storage', 'sound'];
export const MAX_SOURCE = 200000, MAX_TITLE = 40;
export interface ModDef {            // registry entry for a built-in mod
  id: string; title: string; icon: string;
  overlay?: string[];                // script urls, concatenated in order, run in a worker over the desk
  widget?: string[];                 // script urls, concatenated in order, run in a sandboxed frame inside a window
  color?: string;                    // title bar colour of the widget window
  w?: number; h?: number;            // default widget frame
  wants: Grant[];                    // granted by default for a built-in
  on: boolean;
}
export interface ModInfo {           // what state.mods holds
  id: string; title: string; icon: string; builtin: boolean;
  hasOverlay: boolean; hasWidget: boolean;
  on: boolean; grants: Record<Grant, boolean>; stopped: boolean;
}
export interface SavedMod { on: boolean; grants: Record<Grant, boolean>; seed: number; user?: { title: string; kind: 'overlay' | 'widget'; source: string } }
export type SavedMods = Record<string, SavedMod>;

// The runs of the workflows, as the desk tells them (desk/flows.ts). ready: the engine's libraries are here.
export type FlowRun = Omit<Run, 'text' | 'root' | 'main' | 'agents' | 'sign' | 'from' | 'shown'>;
export type FlowTrigger = Omit<Trigger, 'seen'>;
export interface Flows { ready: boolean; fetching: boolean; runs: FlowRun[]; triggers: FlowTrigger[]; recipes?: Record<string, import('../flows/types.ts').RecipeStep[]> }

export interface Answered { id: string; chat: string; line: string; by?: string; name?: string; at: number }
export interface State { line?: true; opens?: { id: string; chat: string; doc: string; at?: import('./paper-place.ts').Place; sheet?: true; data?: true; board?: true; slide?: true; model?: true; design?: true; pics?: true; more?: true; test?: true }[]; answered?: Answered[]; phones?: { id: string; name: string; made: number }[]; retire?: 'off' | '2h' | '1d'; sidebar?: import('./sidebar-order.ts').SidebarOrder; flows?: Flows; demo: boolean; baker?: string; bakers?: string[]; made?: string; current: string; projects: Project[]; spaces: Space[]; scope: Scope; machine: string; threads: Thread[]; approvals: Approval[]; machines: Machine[]; mods: ModInfo[] }

export type StoreEvent =
  | { type: 'thread.line'; thread: string; line: Line }          // delta
  | { type: 'machine.load'; machine: string; load: number }      // delta
  | { type: 'thread.status'; thread: string; status: Status }
  | { type: 'approval.new'; approval: Approval }
  | { type: 'approval.resolved'; thread: string; decision: 'allow' | 'deny' }   // thread is the title
  | { type: 'mods' };

export type FeedEvent =              // what a mod with the feed grant hears: counts, titles and decisions only
  | { type: 'snapshot'; threads: number; working: number; needs: number }
  | { type: 'activity'; thread: string }                         // a line arrived; title only, never the text
  | { type: 'approval.resolved'; thread: string; decision: 'allow' | 'deny' };

// Pure. Lives here, not in store.ts, so a window page can filter without loading the store; store.ts re-exports it.
export const runNeeds = (s: State): FlowRun[] => (s.flows?.runs ?? []).filter((r) => r.state === 'needs');
export const waits = (s: State): number => s.approvals.length + runNeeds(s).length + (s.phones?.length ?? 0);   // all that waits for the owner; phones: let in, and not looked at yet
export const inScope = (s: State, t: Thread): boolean =>
  (s.scope.project === 'all' || t.project === s.scope.project) && (!s.scope.space || t.space === s.scope.space);

// Pure. What a project window shows: that project's spaces and agents, and the machines that hold one of its spaces.
export function only(s: State, project: string): State {
  const spaces = s.spaces.filter((x) => x.project === project), threads = s.threads.filter((t) => t.project === project);
  return { ...s, ...(s.flows ? { flows: { ...s.flows, runs: s.flows.runs.filter((r) => r.project === project), triggers: s.flows.triggers.filter((t) => t.project === project), ...(s.flows.recipes ? { recipes: Object.fromEntries(Object.entries(s.flows.recipes).filter(([id]) => id === project || id === '*')) } : {}) } } : {}), projects: s.projects.filter((p) => p.id === project), spaces, threads, approvals: s.approvals.filter((a) => threads.some((t) => t.id === a.thread)), machines: s.machines.filter((m) => spaces.some((x) => x.machine === m.id)) };
}

// Pure. The worst of a list: needs you, then working, then idle, then done. An empty list is idle.
const RANK: Record<Status, number> = { needs: 3, working: 2, idle: 1, done: 0 };
const worst = (list: Status[]): Status => list.reduce<Status>((a, b) => (RANK[b] > RANK[a] ? b : a), list[0] ?? 'idle');

// The agent's own status, or the worst of it and the agents it manages, all the way down.
export function stateOf(s: State, thread: string): Status {
  const seen = new Set<string>();
  const go = (id: string): Status => {
    const t = s.threads.find((x) => x.id === id);
    if (!t) return 'idle';
    seen.add(id);
    return worst([t.status, ...s.threads.filter((x) => x.lead === id && !seen.has(x.id)).map((x) => go(x.id))]);
  };
  return go(thread);
}

// The mark of one agent: 'stopped' when the owner stopped it and it has rested since, else its state. Counts and roll-ups never use it.
export function markOf(s: State, thread: string): Status | 'stopped' {
  const t = s.threads.find((x) => x.id === thread);
  if (t?.failed && t.status !== 'working' && t.status !== 'needs') return 'stopped';   // failed: the mark that exists for a chat that ended badly
  return t && t.stopped && t.status === 'idle' && stateOf(s, thread) === 'idle' ? 'stopped' : stateOf(s, thread);
}

// The worst state of the space's agents and of its child spaces.
export function spaceState(s: State, space: string): Status {
  const seen = new Set<string>();
  const go = (id: string): Status[] => {
    if (seen.has(id)) return [];
    seen.add(id);
    return [...s.threads.filter((t) => t.space === id).map((t) => stateOf(s, t.id)), ...s.spaces.filter((x) => x.parent === id).flatMap((x) => go(x.id))];
  };
  return worst(go(space));
}

export interface Rect { x: number; y: number; w: number; h: number }
export interface Geo { w: number; h: number; wins: (Rect & { front: boolean })[]; guard: Rect[]; shelfY: number }
