// The owner's widgets: a window made from a template (list, number, chart, board, clock) over one source of the desk (agents, changes, tickets, machines), of every project or of one.
// This file is what a widget is, what it is called, where it is kept, and the pure step from the desk's state to what it shows. windows/widget.ts draws it; desktop.ts gives it its window.
import type { WinDef } from './registry.ts';
import { apart } from './sidebar-order.ts';
import type { GitStatus, Machine, Project, Space, State } from './types.ts';

export const KINDS = [['list', 'List'], ['number', 'Number'], ['chart', 'Chart'], ['board', 'Board'], ['clock', 'Clock']] as const;
export const SOURCES = [['agents', 'Agents'], ['changes', 'Changes'], ['tickets', 'Tickets'], ['machines', 'Machines']] as const;
export type Kind = (typeof KINDS)[number][0];
export type Source = (typeof SOURCES)[number][0];
// The states of a source, in the order they stand. The last ones are of what nobody can know now: its machine is away, or it did not answer.
export const STATES: Record<Source, readonly (readonly [string, string])[]> = {
  agents: [['needs', 'Needs you'], ['working', 'Working'], ['idle', 'Idle'], ['done', 'Done'], ['away', 'Away']],
  changes: [['changed', 'Changed'], ['push', 'Not pushed'], ['clean', 'Clean'], ['nogit', 'No git'], ['away', 'Away'], ['unknown', 'No answer']],
  tickets: [['todo', 'To do'], ['doing', 'In progress'], ['review', 'In review']],
  machines: [['online', 'Online'], ['away', 'Away']],
};
// What a chart's bars stand for, and what they count.
export const BY: Record<Source, readonly (readonly [string, string])[]> = { agents: [['project', 'Project'], ['state', 'State'], ['machine', 'Machine'], ['program', 'Program']], changes: [['name', 'Space'], ['project', 'Project']], tickets: [['state', 'State']], machines: [['name', 'Machine']] };
export const UNIT: Record<Source, string> = { agents: 'agents', changes: 'changed files', tickets: 'tickets', machines: 'agents' };
export const scoped = (s: Source): boolean => s === 'agents' || s === 'changes';   // tickets and machines belong to no one project

export interface Widget { id: string; kind: Kind; source: Source; only: string; by: string; project: string }   // only: one state, '' is all. project: '' is every project
const has = (l: readonly (readonly [string, string])[], v: unknown): v is string => l.some(([k]) => k === v);
export const label = (l: readonly (readonly [string, string])[], k: string): string => l.find(([x]) => x === k)?.[1] ?? k;

// Pure. Anything saved or said -> a widget that holds together, or null without an id.
export function clean(v: unknown): Widget | null {
  const w = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>; if (typeof w.id !== 'string' || !/^own-[\w-]{1,24}$/.test(w.id)) return null;
  const kind = has(KINDS, w.kind) ? w.kind as Kind : 'list', source = has(SOURCES, w.source) ? w.source as Source : 'agents';
  return { id: w.id, kind, source, only: has(STATES[source], w.only) ? w.only : '', by: has(BY[source], w.by) ? w.by : BY[source][0]![0], project: scoped(source) && typeof w.project === 'string' ? w.project.slice(0, 300) : '' };
}
export const cleanAll = (v: unknown): Widget[] => { const l = (Array.isArray(v) ? v : []).map(clean).filter((w) => w !== null); return l.filter((w, i) => l.findIndex((x) => x.id === w.id) === i).slice(0, 40); };

const KEY = 'bakery.widgets.v1';
export const readWidgets = (): Widget[] => { try { return cleanAll(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return []; } };
export const writeWidgets = (l: Widget[]): void => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* they last until the page closes */ } };
export const freshId = (l: readonly Widget[]): string => { let n = 1; while (l.some((w) => w.id === `own-${n}`)) n++; return `own-${n}`; };

export const titleOf = (w: Widget, projects: readonly Project[]): string => (w.kind === 'clock' ? 'Clock'
  : [w.project && (projects.find((p) => p.id === w.project)?.title ?? w.project), label(SOURCES, w.source), w.only && label(STATES[w.source], w.only)].filter(Boolean).join(' · '));
// Its window. The id begins with w: like a mod's widget, so it can be kept in the task bar.
export const winId = (w: Pick<Widget, 'id'>): string => `w:${w.id}`;
export const ownWin = (w: Widget, projects: readonly Project[]): WinDef => {
  const n = Number(w.id.slice(4)) || 0;
  return { id: winId(w), title: titleOf(w, projects), color: 'blue', icon: 'widget', src: `windows/widget.html?id=${w.id}`, setup: true, x: 420 + (n % 8) * 28, y: 70 + (n % 8) * 28, w: w.kind === 'board' ? 560 : 380, h: 300, start: 'closed', can: ['nav', 'widget.set', 'widget.remove'], guard: false };
};

// ---- what it shows
// n: how much it counts in a chart. go: where a press leads on the desk; href: or a page outside. of: the names a chart can stand it under.
export interface Item { id: string; name: string; note: string; state: string; n: number; go?: [string, string]; href?: string; of: Record<string, string> }
export interface Ticket { key: string; title: string; url: string; group: string }
export type Git = GitStatus | 'nogit' | 'none';   // of a space: what git said, a folder without git, or no answer

const away = (s: State, id: string): boolean => s.machines.some((m) => m.id === id && m.online === false);
const machine = (s: State, id: string): string => s.machines.find((m) => m.id === id)?.title ?? id;
// Two projects of one name (on two machines) are two: each says its machine too, so a chart never adds one to the other.
const project = (s: State, id: string): string => { const p = s.projects.find((x) => x.id === id), t = p?.title ?? id; return s.projects.some((x) => x.id !== id && (x.title ?? x.id) === t) ? `${t} · ${machine(s, p?.machine ?? s.machines[0]?.id ?? '')}` : t; };
export const projectsOf = (s: State): Project[] => { const own = apart(s); return s.projects.filter((p) => !own.has(p.id)); };
export const spacesOf = (s: State, only: string): Space[] => { const own = apart(s); return s.spaces.filter((x) => x.path && !own.has(x.project) && (!only || x.project === only)); };
const order = (source: Source) => { const at = new Map(STATES[source].map(([k], i) => [k, i])); return (a: Item, b: Item) => (at.get(a.state) ?? 9) - (at.get(b.state) ?? 9) || a.name.localeCompare(b.name); };

// Pure. Every item of the widget's source in its project; which state it asks for is `kept`. A project that is gone gives nothing, never every project.
export function itemsOf(w: Widget, s: State, tickets: readonly Ticket[], git: ReadonlyMap<string, Git>): Item[] {
  const many = s.machines.length > 1, l: Item[] = [], threads = s.threads.filter((t) => t.id !== s.baker);
  if (w.source === 'agents') for (const t of threads) {
    if (w.project && t.project !== w.project) continue;
    const off = away(s, t.machine);
    l.push({ id: t.id, name: t.title, note: [!w.project && project(s, t.project), (off || many) && machine(s, t.machine)].filter(Boolean).join(' · '), state: off ? 'away' : t.status, n: 1, go: ['thread', t.id], of: { project: project(s, t.project), state: label(STATES.agents, off ? 'away' : t.status), machine: machine(s, t.machine), program: t.runtime } });
  }
  if (w.source === 'changes') for (const x of spacesOf(s, w.project)) {
    const g = git.get(x.id), off = away(s, x.machine), known = !off && typeof g === 'object' ? g : null; if (!off && !g) continue;
    const files = known?.files.length ?? 0, ahead = known?.ahead ?? 0, main = x.id === `${x.project}-main`, name = main ? (w.project ? x.title : project(s, x.project)) : w.project ? x.title : `${x.title} · ${project(s, x.project)}`;   // what tells it apart comes first
    l.push({ id: x.id, name, note: [files && `${files} file${files === 1 ? '' : 's'}`, ahead && `${ahead} not pushed`, (off || many) && machine(s, x.machine)].filter(Boolean).join(' · '), state: off ? 'away' : !known ? (g === 'nogit' ? 'nogit' : 'unknown') : files ? 'changed' : ahead ? 'push' : 'clean', n: files, go: ['space', x.id], of: { name, project: project(s, x.project) } });
  }
  if (w.source === 'tickets') for (const t of tickets) l.push({ id: t.key, name: `${t.key} ${t.title}`, note: '', state: t.group, n: 1, href: t.url, of: { state: label(STATES.tickets, t.group) } });
  if (w.source === 'machines') for (const m of s.machines.filter((x) => x.kind === 'node') as Machine[]) {
    const n = threads.filter((t) => t.machine === m.id).length, off = m.online === false, name = m.title ?? m.id;
    l.push({ id: m.id, name, note: [`${n} agent${n === 1 ? '' : 's'}`, !off && m.load !== undefined && `load ${m.load}%`].filter(Boolean).join(' · '), state: off ? 'away' : 'online', n, go: ['machine', m.id], of: { name } });
  }
  return l.sort(order(w.source));
}
export const kept = (w: Widget, l: readonly Item[]): Item[] => l.filter((i) => !w.only || i.state === w.only);
// Pure. The bars of a chart, the biggest first; states stay in their own order. Nothing counted, no bar.
export function bars(w: Widget, l: readonly Item[]): { name: string; n: number; items: Item[] }[] {
  const m = new Map<string, Item[]>(); for (const i of l) { const k = i.of[w.by] ?? i.name; m.set(k, [...(m.get(k) ?? []), i]); }
  const all = [...m].map(([name, items]) => ({ name, items, n: items.reduce((a, i) => a + i.n, 0) })).filter((b) => b.n > 0);
  return w.by === 'state' ? all : all.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}
