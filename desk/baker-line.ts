// The Baker at its home and the desk the owner sits at, on another machine: what that desk tells of its projects, and how the home puts them beside its own. Pure; the calls are in baker-desk.ts.
// `over` marks what the home reaches only through that desk. A machine the home has a link of its own to goes on by that link, so none is there twice.
import { nameOf, type BAgent, type BProject, type BRun, type BState } from './baker-hands.ts';

// self: that desk's own machine, by the id every other machine knows it by. name: the project as that desk calls it, so it is never asked which of two is meant. The home's own projects are in it only for that name.
// machines: all that desk knows, the home too: the owner sees them by these names, so the home takes them for its own.
export interface Report { self: string; machines: BState['machines']; projects: (BProject & { name: string })[]; agents: BAgent[]; runs: BRun[] }
const cut = (s: unknown, n = 160) => String(s ?? '').slice(0, n), MOST = 450;   // chats; those that rest longest are left out
const busy = (a: BAgent) => a.working || a.failed || a.asks.length > 0;

export function reportOf(s: BState & { self?: string }, runs: BRun[], here: string, home: string): Report {
  const self = s.self ?? ''; if (!self) throw new Error('That machine has no id yet'); const at = (m: string) => (m === here || !m ? self : m), when = (a: BAgent) => Number((a as { touched?: number }).touched) || 0;
  return {
    self, machines: s.machines.map((m) => ({ id: at(m.id), title: cut(m.title), online: m.online })), projects: s.projects.map((p) => ({ id: p.id, title: p.title, path: p.path, machine: at(p.machine), name: nameOf(s, p) })),
    agents: s.agents.filter((a) => a.machine !== home).sort((x, y) => Number(busy(y)) - Number(busy(x)) || when(y) - when(x)).slice(0, MOST)
      .map((a) => ({ id: a.id, title: cut(a.title), project: a.project, machine: at(a.machine), working: a.working, ...(a.failed ? { failed: true } : {}), ...(a.lead ? { lead: a.lead } : {}), asks: a.asks.slice(0, 1).map((q) => ({ title: cut(q.title, 200) })) })),
    runs: runs.slice(0, 100).map((r) => ({ ...r, title: cut(r.title), waits: cut(r.waits, 200), host: at(r.host) })),
  };
}

// home: the home's own id. away: that desk does not answer, and r is what it said last.
export function merged(s: BState & { self?: string }, r: Report, away: boolean): BState {
  const home = s.self ?? '', names = new Map(r.machines.map((m) => [m.id, m.title])), titles = new Set(names.values());
  const own = s.machines.map((m, i) => ({ ...m, title: names.get(i ? m.id : home) ?? (titles.has(m.title) ? `${m.title}-${m.id.slice(-4)}` : m.title) })), mine = (id: string) => own.find((m) => m.id === id), take = r.machines.filter((m) => { const had = mine(m.id); return m.id !== home && (!had || (!had.online && m.online && !away)); }), taken = new Set(take.map((m) => m.id));
  const used = new Set(s.projects.map((p) => p.id)), ids = new Map<string, string>(), title = (id: string) => take.find((m) => m.id === id)!.title;
  const projects = r.projects.filter((p) => taken.has(p.machine)).map((p): BProject => {
    let id = p.machine === r.self ? `${p.id}@${title(p.machine)}` : p.id; if (used.has(id)) id += `-${p.machine.slice(-4)}`; used.add(id); ids.set(p.id, id); return { id, title: p.title, path: p.path, machine: p.machine, over: { id: p.id, name: p.name } };
  });
  return {
    machines: [...own.filter((m) => !taken.has(m.id)), ...take.map((m) => ({ ...m, online: m.online && !away, over: true as const }))],
    projects: [...s.projects.filter((p) => !taken.has(p.machine)), ...projects],
    agents: [...s.agents.filter((a) => !taken.has(a.machine)), ...(away ? [] : r.agents.filter((a) => taken.has(a.machine)).map((a) => ({ ...a, project: ids.get(a.project) ?? '' })))],
    runs: away ? [] : r.runs.map((x) => ({ ...x, host: x.host === home ? '' : x.host })),
  };
}

// One of the home's projects as that desk calls it, or one of that desk's own.
export const theirs = (r: Report, here: string, home: string, p: BProject): { id: string; name: string } | undefined => p.over ?? r.projects.find((x) => x.path === p.path && x.machine === (p.machine === here ? home : p.machine));
// A space's id begins with its project's: the project, and the rest of the id ('' when it is no id of a space).
export function spaceIn(s: BState, given: string): { project: BProject; rest: string } | null {
  const project = s.projects.filter((x) => given.startsWith(`${x.id}-`)).sort((x, y) => y.id.length - x.id.length)[0]; return project ? { project, rest: given.slice(project.id.length) } : null;
}
// What that desk answered names its spaces in its own way: said so that the Baker can use the name again.
export const inOurs = (text: string, p: BProject): string => (p.over ? text.replace(new RegExp(`(^|\\sin )${p.over.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-`, 'g'), (_, lead) => `${lead}${p.id}-`) : text);
