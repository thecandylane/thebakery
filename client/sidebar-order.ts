import { HOME, machineName } from './types.ts';
import type { State, Thread } from './types.ts';
import type { Chat, Part, Proj, View } from './agent-list.ts';
import { WORDS } from './marks.ts';

export interface SidebarOrder { error?: string; home: Record<string, string>; touched: Record<string, number> }
// The Baker's folder is a project to Paseo, on each machine that is or was its home. Here they are none: its other chats are those without a project (Recents).
export const bakerProjects = (s: State, baker = s.baker ?? ''): Set<string> => new Set(s.threads.filter((t) => t.id === baker || s.bakers?.includes(t.id)).map((t) => t.project));
// What no list of projects shows: those, and the folder of the owner's own apps.
export const apart = (s: State, baker = s.baker ?? ''): Set<string> => { const own = bakerProjects(s, baker); if (s.made) own.add(s.made); return own; };
// Pure. All chats but the Baker itself and those it was before it moved (their name is from go-on.ts): these would look like a second one. One that waits for the owner stays.
export const besides = (s: State, own: Set<string>, baker: string): Thread[] => s.threads.filter((t) => t.id !== baker && (t.status === 'needs' || !own.has(t.project) || !t.title.includes(' (moved to ')));
type Row = Chat | Fold;
export interface Fold { cur: boolean; key: string; label: string; urgentCount: number; open: boolean; st: Chat['st']; n: number; rows: Row[] }
// Chat.cur comes from the chat row factory. Follow it through open folds before
// discarding hidden rows. Only the first closed fold on screen carries the flag.
const containsCurrent = (rows: Row[]): boolean => rows.some(r => r.cur || ('rows' in r && containsCurrent(r.rows)));
const count = (rows: Row[]) => rows.reduce((n, r) => n + ('id' in r ? 1 : r.n), 0);
const priority = ['needs', 'working', 'stopped', 'done', 'idle'];
// Pure. An agent another one started stands under that one; true: it does.
export function family(l: Thread[]): [Thread, boolean][] {
  const top = (t: Thread) => !l.some((x) => x.id === t.lead && x !== t), out: [Thread, boolean][] = [];
  const put = (t: Thread, below: boolean) => { if (out.some(([x]) => x === t)) return; out.push([t, below]); for (const x of l) if (x.lead === t.id) put(x, true); };
  for (const t of l) if (top(t)) put(t, false);
  for (const t of l) put(t, false);   // those that lead each other in a ring
  return out;
}

// Pure. The chats without a project, each before those it started, the last used on top. used: when one of the family was.
export function loose(s: State, born: ReadonlyMap<string, number>, baker = s.baker ?? ''): { used: number; l: [Thread, boolean][] }[] {
  const own = bakerProjects(s, baker), out: { used: number; l: [Thread, boolean][] }[] = [];
  for (const [t, below] of family(besides(s, own, baker).filter((x) => own.has(x.project)))) {
    const used = s.sidebar?.touched[t.id] || born.get(t.id) || 0, last = out.at(-1);
    if (below && last) { last.l.push([t, below]); last.used = Math.max(last.used, used); } else out.push({ used, l: [[t, false]] });
  }
  return out.sort((a, b) => b.used - a.used);
}

// Break every edge in a lead cycle. No member of the cycle has a reliable parent.
function cycles(threads: Thread[]) {
  const parent = new Map(threads.map(t => [t.id, t.lead])), done = new Set<string>(), roots = new Set<string>();
  for (const t of threads) {
    let id: string | undefined = t.id;
    const path = new Set<string>();
    while (id && !done.has(id) && !path.has(id)) { path.add(id); id = parent.get(id); }
    if (id && path.has(id)) {
      let inCycle = false;
      for (const x of path) { if (x === id) inCycle = true; if (inCycle) roots.add(x); }
    }
    for (const x of path) done.add(x);
  }
  return roots;
}
function urgent(rows: { st: Chat['st'] }[]): Chat['st'] {
  return rows.reduce<Chat['st']>((st, r) => priority.indexOf(r.st) < priority.indexOf(st) ? r.st : st, 'idle');
}

const live = (rows: Row[]) => rows.some(r => r.st === 'needs' || r.st === 'working');

// The runs at work or waiting, and the chats they made or took up: the run's own row stands for those, here and in a project window's Crew.
export function liveRuns(s: State) {
  const runs = (s.flows?.runs ?? []).filter(r => r.state === 'running' || r.state === 'needs');
  return { runs, steps: new Set(runs.flatMap(r => r.parts.map(p => p.agent))) };
}

// Build the families before splitting by machine. Retain the original thread for navigation and search.
export function ordered(s: State, order: SidebarOrder, v: View, chat: (pair: [Thread, boolean]) => Chat, own: Set<string> = new Set()): Part[] {
  const now = v.now ?? Date.now(), all = !!v.whole, grouped = v.by === 'project';
  const { runs, steps } = liveRuns(s);
  const threads = s.threads.filter(t => !own.has(t.project) && !steps.has(t.id));
  const children = new Map<string, Thread[]>(), seen = new Set<string>();
  const roots = cycles(threads);
  for (const t of threads) if (t.lead && !roots.has(t.id)) {
    const l = children.get(t.lead) ?? [];
    l.push(t); children.set(t.lead, l);
  }
  const projects = s.projects.filter(p => !own.has(p.id));
  const home = new Map(Object.entries(order.home));
  const folders = new Map(projects.map(p => [p.id, p]));
  const groups = new Map<string, { g: Proj; machine: string; other: boolean; earlier: Row[] }>();
  const group = (id: string) => {
    const dest = home.get(id), p = folders.get(dest ?? id);
    if (!p) return;
    const title = p.title ?? p.id, k = grouped && dest ? title : p.id;
    let item = groups.get(k);
    if (!item) {
      const key = 'p:' + k;
      const g: Proj = { key, id: p.id, title, color: p.color, cur: false, hold: false, open: all || !v.flipped.has(key), n: 0, st: 'idle', chats: [], rows: [] };
      item = { g, machine: p.machine ?? HOME, other: !dest, earlier: [] };
      groups.set(k, item);
    }
    return item;
  };
  for (const p of projects) if (home.get(p.id) === p.id) group(p.id);
  const fold = (key: string, label: string, rows: Row[]): Fold => {
    const open = all || v.flipped.has(key);
    const state = (r: Row) => r.st === 'idle' ? 'done' : r.st;
    const st = urgent(rows.map(r => ({ st: state(r) })));
    const urgentCount = rows.reduce((n, r) => n + (state(r) !== st ? 0 : 'id' in r ? 1 : r.urgentCount), 0);
    return { key, cur: !open && containsCurrent(rows), label: label || urgentCount + ' ' + WORDS[st], urgentCount, open, st, n: count(rows), rows: open ? rows : [] };
  };
  const family = (t: Thread, machine: string, below = false): Row[] => {
    if (seen.has(t.id)) return [];
    seen.add(t.id);
    const families = (children.get(t.id) ?? []).map(x => family(x, machine, true)), kids = families.flat();
    const c = chat([t, below]);
    c.st = (t.stopped || t.failed) && t.status === 'idle' ? 'stopped' : t.status;
    if (t.machine !== machine) c.at = machineName(s, t.machine);
    if (!kids.length || all) return [c, ...kids];
    // Who needs the owner or works stands by name, with those above it; only the rest is one closed line.
    const shown = families.filter(live), rest = families.filter(l => !live(l)).flat();
    shown.sort((a, b) => priority.indexOf(urgent(a)) - priority.indexOf(urgent(b)));
    return [c, ...shown.flat(), ...(rest.length ? [fold('kids:' + t.id, '', rest)] : [])];
  };
  const ids = new Set(threads.map(t => t.id));
  for (const t of [...threads.filter(t => !t.lead || roots.has(t.id) || !ids.has(t.lead)), ...threads]) {
    if (seen.has(t.id)) continue;
    const item = group(t.project);
    if (!item) continue;
    const rows = family(t, item.machine);
    const quiet = !all && now - (order.touched[t.id] ?? now) >= 3 * 86400000 && !live(rows);
    (quiet ? item.earlier : item.g.rows!).push(...rows);
  }
  for (const r of runs) {
    const st = r.state === 'needs' ? 'needs' : 'working';
    group(r.project)?.g.rows!.push({ id: r.id, title: r.title, st, run: true, runtime: 'run', age: '', at: '', below: false, asks: 0, subs: [] });
  }
  // A folder that is not on the owner's list and has no chat is not drawn: agents leave those behind. The one open in the window stays while it is open.
  if (!home.has(s.scope.project)) group(s.scope.project);
  const current = new Set<Proj>();
  for (const { g, earlier } of groups.values()) {
    const rows = g.rows!;
    if (earlier.length) rows.push(fold('early:' + g.key, 'Earlier', earlier));
    if (containsCurrent(rows)) current.add(g);
    // A folded project keeps the rows that need the owner, without their subagents.
    const kept = g.open ? rows : rows.flatMap(r => 'id' in r && r.st === 'needs' ? [{ ...r, subs: [] }] : []);
    g.cur = current.has(g); g.hold = g.cur && !g.open && !containsCurrent(kept);
    g.st = urgent(rows);
    g.n = count(rows);
    g.rows = kept;
  }
  return (grouped ? [undefined] : s.machines).flatMap(machine => {
    const id = machine?.id ?? '', key = 'm:' + id, open = !machine || all || !v.flipped.has(key);
    const mine = [...groups.values()].filter(x => (!machine || x.machine === id) && (!all || x.g.n));
    const busy = mine.filter(x => !x.other && x.g.n).map(x => x.g);
    const other = mine.filter(x => x.other).map(x => x.g);
    const still = mine.filter(x => !x.other && !x.g.n).map(x => x.g);
    const section = (key: string, l: Proj[]) => {
      const open = all || v.flipped.has(key);
      return { key, open, cur: !open && l.some(g => current.has(g)), n: l.length, projects: open ? l : [] };
    };
    const total = [...busy, ...other];
    // A builder that runs here but sits under a lead on another machine: one line on this card, so the card is not empty.
    const away = machine ? awayLines(threads, machine.id, chat, v, all) : [];
    return [{ key, machine, open, hold: !open && total.some(g => current.has(g)), n: total.reduce((n, g) => n + g.n, 0), st: urgent(total), projects: open ? busy : [],
      ...(open && away.length ? { away } : {}),
      ...(open && still.length ? { none: section('n:' + id, still) } : {}),
      ...(open && other.length ? { other: { ...section('other:' + id, other), st: urgent(other) } } : {}) }];
  });
}

// Pure. Leads whose agents work on this machine, while the lead itself is elsewhere.
function awayLines(threads: Thread[], machine: string, chat: (pair: [Thread, boolean]) => Chat, v: View, all: boolean): Fold[] {
  const byId = new Map(threads.map(t => [t.id, t]));
  const groups = new Map<string, Thread[]>();
  for (const t of threads) {
    if (t.machine !== machine || !t.lead) continue;
    const lead = byId.get(t.lead);
    if (!lead || lead.machine === machine) continue;
    const list = groups.get(t.lead) ?? [];
    list.push(t); groups.set(t.lead, list);
  }
  const out: Fold[] = [];
  for (const [leadId, kids] of groups) {
    const lead = byId.get(leadId)!;
    const rows = kids.map(t => {
      const c = chat([t, false]);
      c.st = (t.stopped || t.failed) && t.status === 'idle' ? 'stopped' : t.status;
      c.cur = false;   // the line under the lead is the one that lights
      return c;
    });
    const state = (r: Chat) => r.st === 'idle' ? 'done' : r.st;
    const st = urgent(rows.map(r => ({ st: state(r) })));
    const urgentCount = rows.filter(r => state(r) === st).length;
    const key = 'away:' + machine + ':' + leadId;
    const open = all || v.flipped.has(key);
    out.push({ key, cur: false, label: urgentCount + ' ' + WORDS[st] + ' · ' + lead.title, urgentCount, open, st, n: rows.length, rows: open ? rows : [] });
  }
  return out;
}
