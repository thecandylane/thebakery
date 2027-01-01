// The one line above a chat's message box: needs you, working, and done, with subagents and started chats counted together.
// Closed by default. What the owner opens stays open for that chat, also after a reload. The old value true reads as closed.
// Called from client/agent-pane.ts. No existing module keeps this fold.
import type { Sub } from './agent-run.ts';
import type { MarkState } from './marks.ts';
import { markOf } from './types.ts';
import type { State } from './types.ts';

const KEY = 'bakery.crew.v1';
export type CrewView = '' | 'needs' | 'working' | 'done';

export interface CrewRow {
  id: string;
  of: 'sub' | 'chat';
  title: string;
  note: string;
  mark: MarkState;
  runtime: string;
  at: number;
  end: number;
  shell: boolean;
  stop: boolean;
}

const read = (): Record<string, unknown> => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};

export const crewView = (id: string): CrewView => {
  const v = read()[id];
  return v === 'needs' || v === 'working' || v === 'done' ? v : '';
};

export const setCrewView = (id: string, view: CrewView): void => {
  const all = read();
  if (view) all[id] = view; else delete all[id];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* it holds until the page goes */ }
};

export const crewLabel = (kind: Exclude<CrewView, ''>, n: number): string => (kind === 'needs' ? `${n} need${n === 1 ? 's' : ''} you` : `${n} ${kind}`);
const faceOf = (x: Sub): MarkState => (x.state === 'running' ? 'working' : x.state === 'completed' ? 'done' : 'idle');
const byStart = (a: CrewRow, b: CrewRow) => b.at - a.at || a.id.localeCompare(b.id);
const byEnd = (a: CrewRow, b: CrewRow) => b.end - a.end || a.id.localeCompare(b.id);

// Pure. Subagents and the chats this one started, split into the three lists the line names.
export function crewRows(s: State, thread: string, subs: readonly Sub[], runtime: string, atOf: (id: string) => number): { needs: CrewRow[]; working: CrewRow[]; done: CrewRow[] } {
  const needs: CrewRow[] = [], working: CrewRow[] = [], done: CrewRow[] = [];
  for (const x of subs) {
    if (x.kind === 'shell' && x.state !== 'running') continue;   // a command that ended has nothing to open, and an agent runs dozens
    const row: CrewRow = { id: x.id, of: 'sub', title: x.title, note: x.note, mark: faceOf(x), runtime, at: x.at, end: x.end || x.at, shell: x.kind === 'shell', stop: !!x.stop };
    (x.state === 'running' ? working : done).push(row);
  }
  for (const t of s.threads.filter((x) => x.lead === thread)) {
    const mark = markOf(s, t.id), at = atOf(t.id);
    const row: CrewRow = { id: t.id, of: 'chat', title: t.title, note: t.runtime, mark, runtime: t.real?.runtime ?? t.runtime, at, end: at, shell: false, stop: false };
    if (mark === 'needs' || s.approvals.some((a) => a.thread === t.id)) needs.push(row);
    else if (mark === 'working') working.push(row);
    else done.push(row);
  }
  needs.sort(byStart); working.sort(byStart); done.sort(byEnd);
  return { needs, working, done };
}
