// One short page for each project, made from the book (book.ts) and the chats of now: who works, what waits for the owner, what is done and not in main yet, what ended last, what went wrong.
// Each engine gives its own part. bakery_look shows a chat the part of its machine; the owner's desk puts the parts of all machines together and keeps the page in the brain (desk/now.ts).
import { asksOf } from './cards.ts';
import { facts, type Fact } from './book.ts';
import { git } from './done.ts';
import { wantsOf } from './flowtool.ts';
import { HELPER } from './helpers.ts';
import { awayOf } from './spread.ts';
import { scrub } from './tell.ts';
import { agentsOf, clean, projectAt, type ToolAgent, type ToolsPaseo } from './tools.ts';

export interface Row { at: number; id?: string; what: string; branch?: string; commit?: string; far?: boolean }   // far: this engine only knows of it, it runs on another machine
export interface Part { project: string; working: Row[]; waits: Row[]; done: Row[]; ended: Row[]; incidents: Row[] }
const SECTIONS = [['working', 'Working now', 40], ['waits', 'Waits for the owner', 40], ['done', 'Done, not yet in main', 20], ['ended', 'Ended last', 20], ['incidents', 'Incidents', 10]] as const;

// When the turn of a chat began, so that a page does not change while one goes on. After this plugin was loaded anew: when it was first seen at work.
const turns = new Map<string, number>();
export const turned = (id: string, now = Date.now()) => { turns.set(id, now); };
const since = (id: string) => { if (!turns.has(id)) turns.set(id, Date.now()); return turns.get(id)!; };
let network: () => { chat: string; at: number }[] = () => [];
export const bindPage = (questions: typeof network) => { network = questions; };

// Is this commit in the main branch there? null: git cannot say, it does not know the commit for one.
export async function inMain(repo: string, commit: string): Promise<boolean | null> {
  const main = (await git(repo, 'rev-parse', '--verify', '-q', 'refs/heads/main') ?? await git(repo, 'rev-parse', '--verify', '-q', 'refs/heads/master'))?.trim(); if (!main || !await git(repo, 'cat-file', '-e', commit + '^{commit}').then((x) => x !== null)) return null;
  const base = await git(repo, 'merge-base', commit, main); return base === null ? false : base.trim() === commit;
}
const checkWord = (f?: Fact) => (f ? ` · check ${f.how}` : '');
// A branch that is gone was joined or dropped: here work is finished when its branch is joined and deleted.
async function open(project: string, all: Fact[]): Promise<Row[]> {
  const from = new Map(all.filter((f) => f.k === 'began').map((f) => [f.id, f.commit])), last = new Map<string, Fact>(), tried = new Map(all.filter((f) => f.k === 'checked').map((f) => [f.id, f]));
  for (const f of all) if (f.k === 'done' && f.branch && f.commit && f.commit !== from.get(f.id) && !/^(main|master)$/.test(f.branch)) last.set(f.branch, f);
  return (await Promise.all([...last.values()].map(async (f): Promise<Row[]> => {
    const tip = (await git(project, 'rev-parse', '--verify', '-q', 'refs/heads/' + f.branch))?.trim(); if (!tip || await inMain(project, tip) !== false) return [];
    return [{ at: f.at, id: f.id, what: clean(f.title ?? 'chat') + checkWord(tried.get(f.id)), branch: clean(f.branch!), commit: tip }];
  }))).flat();
}
function ended(all: Fact[], busy: Set<string>): Row[] {
  const by = new Map<string, Partial<Record<Fact['k'], Fact>>>();
  for (const f of all) if (f.id && !f.names) { const m = by.get(f.id) ?? {}; m[f.k] = f; by.set(f.id, m); }
  return [...by].flatMap(([id, m]): Row[] => {
    const f = m.done ?? m.archived ?? m.turn; if (!f || busy.has(id) || !(m.began || m.done || m.archived)) return [];
    // The turn in which it saves its notes comes after it said that it is done.
    const how = m.done ? 'done' + (m.done.said ? `: “${scrub(m.done.said)}”` : '') : m.archived ? m.archived.how! : f.how === 'failed' ? `failed: ${f.why}` : f.how === 'stopped' ? 'stopped' : m.began && !m.began.lead ? 'its turn ended' : 'its turn ended, it has not said it is done';
    return [{ at: f.at, id, what: `${clean(f.title ?? 'chat')} · ${how}${checkWord(m.checked)}${m.cleaned?.how === 'tree stays' && m.cleaned.why ? ` · its work tree stays: ${m.cleaned.why}` : ''}` }];
  });
}
const wrong = (f: Fact): Row[] => (f.k === 'engine' ? [{ at: f.at, what: 'the engine started' }] : f.k === 'guard' ? [{ at: f.at, id: f.id, what: `stopped ${clean(f.program ?? 'a program')} with ${f.gb} GB of memory${f.title ? ' · ' + clean(f.title) : ''}` }]
  : f.k === 'cleaned' && f.names && f.how !== 'browser' ? [{ at: f.at, id: f.id, what: `${f.how === 'made' ? 'removed what a finished chat had made' : 'stopped what nobody used'}, ${f.mb} MB: ${scrub(f.names)}${f.title ? ' · ' + clean(f.title) : ''}` }]
  : f.k === 'turn' && f.how === 'failed' ? [{ at: f.at, id: f.id, what: `${clean(f.title ?? 'chat')} failed: ${f.why}` }] : []);
const newest = (l: Row[], n: number) => [...l].sort((a, b) => b.at - a.at || a.what.localeCompare(b.what)).slice(0, n);

export async function partsOf(home: string, paseo: ToolsPaseo, only?: string): Promise<Part[]> {
  const all = facts(), chats = (await agentsOf(paseo)).filter((a) => !a.archivedAt), name = new Map(chats.map((a) => [a.id, a.title])), asks = asksOf(), flows = wantsOf(), hosts = network();
  const at = new Map(chats.map((a) => [a.id, projectAt(a.cwd, home)])), projects = only ? [only] : [...new Set([...at.values(), ...all.flatMap((f) => f.project ?? [])])];
  const waits = (a: ToolAgent): Row[] => {
    const row = (n: number, what: string): Row[] => [{ at: n, id: a.id, what: `${clean(a.title ?? 'chat')} · ${what}`, ...(awayOf(a.id) ? { far: true } : {}) }], of = <T extends { chat: string; at: number }>(l: T[]) => l.find((x) => x.chat === a.id);
    const ask = of(asks), flow = of(flows), host = of(hosts);
    return ask ? row(ask.at, 'a question') : flow ? row(flow.at, 'a workflow to start') : host ? row(host.at, 'a network question') : a.pendingPermissions?.length || a.status === 'waiting' ? row(since(a.id), 'a permission') : [];
  };
  return Promise.all(projects.map(async (project): Promise<Part> => {
    const mine = chats.filter((a) => at.get(a.id) === project), its = all.filter((f) => f.project === project), wait = mine.flatMap(waits), held = new Set(wait.map((r) => r.id));
    const working = mine.filter((a) => (a.status === 'running' || a.status === 'initializing') && !held.has(a.id)).map((a): Row => { const lead = a.metadata?.[HELPER] ? a.parentAgentId : null; return { at: since(a.id), id: a.id, what: [clean(a.title ?? 'chat'), clean(a.provider), lead ? `for ${clean(name.get(lead) ?? lead)}` : ''].filter(Boolean).join(' · '), ...(awayOf(a.id) ? { far: true } : {}) }; });
    const done = newest(await open(project, its), 20), last = newest(ended(its, new Set([...working, ...wait].map((r) => r.id!))), 20), own = its.flatMap(wrong);
    // The start of an engine alone makes no page for a project in which nothing happened.
    const every = [working, wait, done, last, own].some((l) => l.length) ? all.filter((f) => !f.project && !f.names).flatMap(wrong) : [];
    return { project, working, waits: wait, done, ended: last, incidents: newest([...own, ...every], 10) };
  }));
}

const two = (n: number) => String(n).padStart(2, '0');
export const clock = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
// The parts of one project from one or more machines. '' when there is nothing to say.
export function pageOf(parts: { machine: string; part: Part }[]): string {
  const near = new Set(parts.flatMap(({ part: p }) => [...p.working, ...p.waits, ...p.ended].flatMap((r) => (r.far || !r.id ? [] : [r.id]))));
  const all = SECTIONS.map(([key, title, most]) => {
    const rows = parts.flatMap(({ machine, part }) => part[key].filter((r) => !r.far || !near.has(r.id!)).map((r) => ({ ...r, machine }))).sort((a, b) => b.at - a.at || a.what.localeCompare(b.what)).slice(0, most);
    return { title, lines: rows.map((r) => `- ${clock(r.at)} ${r.branch ? `${r.branch} at ${r.commit!.slice(0, 9)} · ` : ''}${r.what}${r.machine ? ` · ${r.machine}` : ''}${r.id ? ` · ${r.id}` : ''}`) };
  });
  return all.some((s) => s.lines.length) ? all.map((s) => `## ${s.title}\n${s.lines.join('\n') || 'none'}`).join('\n\n') : '';
}
