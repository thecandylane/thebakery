// What the phone's lists say, before anything is drawn: one row for each chat and what it started (its helpers are a count), in four places.
import type { AskView } from './agent-run.ts';
import { apart, bakerProjects, besides, family } from './sidebar-order.ts';
import { HOME, machineName } from './types.ts';
import type { State, Thread } from './types.ts';

export type Place = 'needs' | 'done' | 'working' | 'idle';
export const PLACES: readonly Place[] = ['needs', 'done', 'working', 'idle'];
export interface Chat {
  id: string; title: string; runtime: string; place: Place; mark: Place | 'stopped';
  project: string; projectId: string; color: string;   // '' for one without a project
  machine: string; away: string;   // '', or why its machine is not there
  at: number;          // what its age counts from: when it asked or finished, else when it or a helper of it was last used, else when it was made
  helpers: number;     // how many it started, and those
  pics: boolean;       // new pictures of its own wait
  asking: string[];    // those of the family that wait for the owner
}

const homeOf = (s: State, id: string): string => { const h = s.sidebar?.home[id]; return h && s.projects.some((p) => p.id === h) ? h : id; };   // a builder's folder counts as its lead's project

// The last used on top. born: when each chat was made (live.ts).
export function chats(s: State, born: ReadonlyMap<string, number>, baker: string): Chat[] {
  const own = bakerProjects(s, baker), mine = besides(s, own, baker), groups: Thread[][] = [];
  for (const [t, below] of family(mine)) if (below) groups.at(-1)!.push(t); else groups.push([t]);
  const gone = (t: Thread) => s.machines.find((m) => m.id === t.machine)?.online === false;   // nothing is said to work on a machine that is not there
  return groups.map((l): Chat => {
    const t = l[0]!, asking = l.filter((x) => x.status === 'needs').map((x) => x.id);
    const ended = t.status !== 'working' && (t.status === 'done' || t.attention?.reason === 'error');   // not looked at yet
    const place: Place = asking.length ? 'needs' : ended ? 'done' : l.some((x) => x.status === 'working' && !gone(x)) ? 'working' : 'idle';
    const mark = (place === 'done' || place === 'idle') && (t.failed || t.stopped) ? 'stopped' : place;
    const projectId = own.has(t.project) ? '' : homeOf(s, t.project), p = s.projects.find((x) => x.id === projectId), told = t.attention && (place === 'needs' || place === 'done') ? Date.parse(t.attention.at) : NaN;
    return { id: t.id, title: t.title, runtime: t.real?.runtime ?? t.runtime, place, mark, project: p?.title ?? projectId, projectId, color: p?.color ?? '', machine: machineName(s, t.machine), away: ((m) => (m?.online === false ? m.note ?? 'offline' : ''))(s.machines.find((m) => m.id === t.machine)), at: told || Math.max(...l.map((x) => s.sidebar?.touched[x.id] ?? 0)) || born.get(t.id) || 0, helpers: l.length - 1, pics: !!s.opens?.some((w) => w.pics && w.chat === t.id), asking };
  }).sort((a, b) => b.at - a.at || a.title.localeCompare(b.title));
}

export interface Folder { id: string; title: string; color: string; chats: number; needs: number }
// The projects under their machines, as the Projects place lists them. The Baker's folder and a builder's are not projects of their own.
export function byMachine(s: State, list: Chat[], baker: string): { id: string; title: string; online: boolean; note: string; projects: Folder[] }[] {
  const own = apart(s, baker), mine = s.projects.filter((p) => !own.has(p.id) && homeOf(s, p.id) === p.id);
  return s.machines.filter((m) => m.kind === 'node').map((m) => ({
    id: m.id, title: m.title ?? m.id, online: m.online !== false, note: m.note ?? '',
    projects: mine.filter((p) => (s.spaces.find((x) => x.id === `${p.id}-main`)?.machine ?? p.machine ?? HOME) === m.id).map((p) => {
      const its = list.filter((c) => c.projectId === p.id);
      return { id: p.id, title: p.title ?? p.id, color: p.color, chats: its.length, needs: its.filter((c) => c.place === 'needs').length };
    }).sort((a, b) => b.needs - a.needs || a.title.localeCompare(b.title)),
  })).sort((a, b) => Number(b.projects.some((p) => p.needs)) - Number(a.projects.some((p) => p.needs)));   // one that waits for the owner on top
}

// words: what was searched for, in a title or a project's name.
// A failed start is shown even after the card is gone. The chat is named so two of them are not the same line.
export const failLine = (title: string, why?: string): string => why ? `${title}: ${why}` : '';
export function inbox(list: Chat[], words = ''): Record<Place, Chat[]> {
  const w = words.trim().toLowerCase(), found = w ? list.filter((c) => c.title.toLowerCase().includes(w) || c.project.toLowerCase().includes(w)) : list;
  return Object.fromEntries(PLACES.map((p) => [p, found.filter((c) => c.place === p)])) as Record<Place, Chat[]>;
}

// ---- where the phone opens
export const greeting = (hour: number): string => (hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening');
export const lineOf = (a: AskView): string => (a.questions ? a.questions.length === 1 ? a.questions[0]!.q : `${a.questions.length} questions` : a.command ? `${a.title}: ${a.command}` : a.title);
// What Go answers, or null. Only a question of the chat's own with two plain answers, the first of them a yes, and short enough to be read whole here. A permission, a plan and all else are read first: Open.
export function yes(a: AskView): string | null {
  const one = a.questions?.length === 1 ? a.questions[0]! : null, two = one ? (one.many || one.text || one.options.some((o) => o.note || o.preview) ? [] : one.options.map((o) => o.label)) : a.kind === 'question' && !a.command ? a.options ?? [] : [];
  if (two.length !== 2 || lineOf(a).length > 140 || !/^(yes|ok|go|go ahead)([,.! ]|$)/i.test(two[0]!) || /^go (?!ahead)/i.test(two[0]!)) return null;
  return one ? JSON.stringify({ picks: [[0]], texts: [''] }) : two[0]!;
}
