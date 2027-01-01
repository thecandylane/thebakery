// The Baker's hands in the desk's server: what its tools do, with no page of the desk open. The gate (app/baker-tools.mjs) has let a call pass before it comes here, and there is no second gate.
//   own tools   those of every chat (engine/server/tools.ts), each with one more field, `project`; and workflows, the Lab and Paseo's schedules
//   actions     the page's actions (client/actions.ts, client/desktop.ts) that are not about the screen, by the same ids; an open page runs them itself, so its Undo works
// A project is named as bakery_look prints it. Two of one name on two machines are never mixed up: then both are printed with their machine, and the bare name is asked about.
import { cut } from '../app/baker-tools.mjs';
import { TOOL_LIST } from './engine/server/tools.ts';

export interface BProject { id: string; title: string; path: string; machine: string; over?: { id: string; name: string } }   // over: reached only through the desk the owner sits at, which calls it so (baker-line.ts)
export interface BAgent { id: string; title: string; project: string; machine: string; working: boolean; failed?: boolean; lead?: string; runtime?: string; asks: { title?: string }[] }
export interface BState { machines: { id: string; title: string; online: boolean; over?: true }[]; projects: BProject[]; agents: BAgent[]; runs?: BRun[] }   // runs: workflows of that desk
export interface BRun { id: string; title: string; state: string; at: number; main: string; host: string; steps: { name: string; state: string }[]; waits: string }
type Args = Record<string, any>;
export interface Said { ok: boolean; text: string }
export interface Hand { id: string; title: string; risk: string; note?: string; args: { name: string; label: string; kind: 'text'; required?: true; max?: number }[]; run(a: Record<string, string>, chat: string): Promise<string> }
export interface Deps {
  here: string;                                                                              // this machine, as the state names it
  state(): Promise<BState>;
  live(path: string, body?: object): Promise<any>;                                           // the desk's own calls; throws the words of a refusal
  plugin(host: string, call: { chat: string; name: string; args: Args; root: string; title: string; far?: { host: string; fenced: boolean } }): Promise<string>;   // engine/server/baker.ts, on a machine ('' is this one)
  fenced(host: string, root: string): Promise<boolean>;
  bring(host: string, project: BProject, file: string, chat: string): Promise<string>;                     // a file of a project on another machine, copied into the Baker's folder
  flow: { runs(): BRun[]; start(o: { project: BProject; space: string; text: string; build: string; review: string; chat: string }): Promise<{ id: string; title: string }>; stop(id: string): Promise<void>; day(add?: boolean): Promise<number> };
  lab(project: BProject, b: object): Promise<any>;
  engine(message: object): Promise<any>;                                                     // one question to this machine's engine (schedules)
}

export const A_DAY = 5;   // workflows a day, for all the Baker's chats together; the next one is asked
const NAME = 'project: its name as bakery_look prints it.', P = { project: { type: 'string', description: NAME } }, S = { type: 'string' };
const LEFT = ['bakery_past', 'bakery_done', 'bakery_workflow'], NONE = ['bakery_ask', 'bakery_tell', 'bakery_close'], FREE = ['bakery_look', 'bakery_show', 'bakery_output'];   // no project at all; one that may be left out
const HOW: Record<string, string> = {
  bakery_look: 'What goes on. Without a project: every project in a few lines, who works, what waits for the owner. With project: its chats, spaces and page. With the id of any chat: its last words; of a workflow: its steps.',
  bakery_tell: 'Tell any chat of any project one more thing. It is marked as yours, not as the owner\'s. It waits if that chat is working or asking the owner.',
};
export const ownTools = (): { name: string; description: string; inputSchema: object }[] => [
  ...TOOL_LIST.filter((t) => !LEFT.includes(t.name)).map((t) => {
    const s = t.inputSchema as { type: string; properties: object; required?: string[] }, no = NONE.includes(t.name), may = no || FREE.includes(t.name);
    return { name: t.name, description: HOW[t.name] ?? t.description + (no ? '' : ` ${NAME}${may ? ' Without one: a file of your own folder.' : ''}`), inputSchema: no ? s : { ...s, properties: { ...s.properties, ...P }, ...(may ? {} : { required: ['project', ...(s.required ?? [])] }) } };
  }),
  { name: 'bakery_workflow', description: 'Workflows: the project\'s own steps, a builder and a reviewer. do: start (project, text; build and review are programs, left out the usual ones; space, left out the project itself), list (how the runs stand; project may be left out) or stop (id). Five starts a day, the next asks the owner.', inputSchema: { type: 'object', properties: { do: { type: 'string', enum: ['start', 'list', 'stop'] }, ...P, text: S, build: S, review: S, space: S, id: S }, required: ['do'] } },
  { name: 'bakery_lab', description: 'The practice labs of a project on this machine. do: list (each lab, its targets and whether they run), start, stop or reset (lab, target). Nothing else of the Lab can be done from here.', inputSchema: { type: 'object', properties: { do: { type: 'string', enum: ['list', 'start', 'stop', 'reset'] }, ...P, lab: S, target: S }, required: ['do', 'project'] } },
  { name: 'bakery_schedule', description: 'Work that runs later or again and again, by Paseo\'s own schedules. do: list, read (id: its settings and last runs), make, change (id), pause, resume, run (now) or delete (id). make: text (what is said), name, and when: cron ("0 8 * * 1-5", with timezone) or every (minutes); then either chat (an id, or "me" for this chat: it hears the text) or project (each run is a new chat there; program, left out yours). times: how often at most, until: a date it ends.', inputSchema: { type: 'object', properties: { do: { type: 'string', enum: ['list', 'read', 'make', 'change', 'pause', 'resume', 'run', 'delete'] }, id: S, text: S, name: S, cron: S, timezone: S, every: { type: 'number' }, chat: S, ...P, program: S, times: { type: 'number' }, until: S }, required: ['do'] } },
];

// ---- projects by name
const low = (s: string) => s.trim().toLowerCase();
const titleOf = (s: BState, m: string) => s.machines.find((x) => x.id === m)?.title ?? m;
export function nameOf(s: BState, p: BProject): string {
  const twins = s.projects.filter((x) => low(x.title) === low(p.title)); if (twins.length < 2) return p.title;
  const mine = twins.filter((x) => x.machine === p.machine); return `${mine.length > 1 ? p.id.split('@')[0] : p.title}@${titleOf(s, p.machine)}`;
}
export function projectBy(s: BState, given: unknown): BProject {
  const want = typeof given === 'string' ? low(given) : '', names = () => s.projects.map((p) => nameOf(s, p)).join(', ') || 'none yet';
  if (!want) throw new Error(`Which project? There are: ${names()}`);
  const exact = s.projects.filter((p) => low(nameOf(s, p)) === want); if (exact.length === 1) return exact[0]!;
  // with its machine, also where one has the name alone: a list of another desk may say `name@machine`, and one look says `name (machine)`
  const full = s.projects.filter((p) => [p.title, p.id.split('@')[0]!].some((n) => [`${n}@${titleOf(s, p.machine)}`, `${n} (${titleOf(s, p.machine)})`].some((x) => low(x) === want))); if (full.length === 1) return full[0]!;
  const hits = s.projects.filter((p) => low(p.id) === want || low(p.title) === want), twins = hits.length ? s.projects.filter((p) => hits.some((h) => low(h.title) === low(p.title))) : [];
  // an id that is also the name of two is no answer either: the desk of another machine counts them the other way round
  if (twins.length > 1 && !(hits.length === 1 && low(hits[0]!.id) === want && want.includes('@'))) throw new Error(`Which of them? ${twins.map((p) => nameOf(s, p)).join(', ')}`);
  if (hits.length) return hits[0]!;
  throw new Error(`No project ${String(given).slice(0, 80)}. There are: ${names()}`);
}
const line = (s: unknown, n = 80) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
export function overview(s: BState, runs: BRun[], self: string): string {
  const many = s.machines.length > 1, out: string[] = [], quiet: string[] = [], shut = s.machines.filter((m) => m.over && !m.online), gone = (p: BProject) => shut.some((m) => m.id === p.machine);
  for (const p of s.projects) {
    if (gone(p)) continue;
    const all = s.agents.filter((a) => a.project === p.id && a.id !== self), its = runs.filter((r) => r.main === p.path && (r.host || '') === (p.machine === s.machines[0]?.id ? '' : p.machine) && !['done', 'stopped'].includes(r.state));
    const work = all.filter((a) => a.working), waits = all.filter((a) => a.asks.length), bad = all.filter((a) => a.failed && !a.working), name = nameOf(s, p), at = many && !name.includes('@') ? ` (${titleOf(s, p.machine)})` : '';
    if (!work.length && !waits.length && !bad.length && !its.length) { quiet.push(name + at); continue; }
    const say = (l: BAgent[]) => l.slice(0, 6).map((a) => `${line(a.title) || 'chat'} (${a.id})`).join(', ') + (l.length > 6 ? ` and ${l.length - 6} more` : '');
    out.push(`${name}${at}`, ...(work.length ? [`  working: ${say(work)}`] : []), ...waits.slice(0, 6).map((a) => `  waits for the owner: ${line(a.title) || 'chat'} (${a.id}): ${line(a.asks[0]?.title, 160)}`), ...(bad.length ? [`  ended with an error: ${say(bad)}`] : []), ...its.map((r) => `  workflow ${r.id}: ${line(r.title)}, ${r.state}${r.waits ? `, waits: ${line(r.waits, 160)}` : ''}`));
  }
  const loose = s.agents.filter((a) => !s.projects.some((p) => p.id === a.project) && a.id !== self && (a.working || a.asks.length)); if (loose.length) out.push(`in no project: ${loose.slice(0, 6).map((a) => `${line(a.title) || 'chat'} (${a.id})${a.asks.length ? ', waits for the owner' : ', working'}`).join(', ')}`);
  const away = s.machines.filter((m) => !m.online && !m.over).map((m) => m.title), lost = s.projects.filter(gone).map((p) => nameOf(s, p));
  return [...out, ...(quiet.length ? [`Quiet: ${quiet.join(', ')}`] : []), ...(away.length ? [`Away, shown as it was last seen: ${away.join(', ')}`] : []), ...(shut.length ? [`Away: ${shut.map((m) => m.title).join(', ')}${lost.length ? `, and with it ${lost.slice(0, 40).join(', ')}${lost.length > 40 ? ` and ${lost.length - 40} more` : ''}` : ''}`] : [])].join('\n') || 'No projects';
}

// ---- the hands
export function bakerHands(d: Deps) {
  const hostOf = (m: string) => (m === d.here ? '' : m);
  const near = async (s: BState, p: BProject) => { const m = s.machines.find((x) => x.id === p.machine); if (m && !m.online) throw new Error(`${m.title} is away, so ${nameOf(s, p)} cannot be reached now. Go on with the rest`); };
  const which = async (given: unknown): Promise<BProject> => { const s = await d.state(), p = projectBy(s, given); await near(s, p); return p; };
  const agentBy = async (id: unknown): Promise<BAgent> => { const s = await d.state(), a = s.agents.find((x) => x.id === id); if (!a) { const off = s.machines.filter((x) => x.over && !x.online).map((x) => x.title); throw new Error(`No such chat${off.length ? `, or it is on ${off.join(' or ')}, which is away` : ''}`); } const m = s.machines.find((x) => x.id === a.machine); if (m && !m.online) throw new Error(`${m.title} is away, and that chat with it`); return a; };
  const runLine = (r: BRun) => `${r.id}  ${line(r.title)}  ${r.state}${r.waits ? `, waits: ${line(r.waits, 160)}` : ''}  ${r.steps.map((x) => `${x.name} ${x.state}`).join(', ')}`;

  // A chat the Baker started itself is in this engine's book wherever it runs; any other is asked where it is.
  const chatCall = async (name: string, args: Args, chat: string) => { const a = await agentBy(args.id), own = a.lead === chat; return d.plugin(own ? '' : hostOf(a.machine), { chat, name, args, root: '', title: '' }); };

  const own: Record<string, (a: Args, chat: string) => Promise<string>> = {
    bakery_look: async ({ project, id }, chat) => {
      const runs = id || !project ? [...d.flow.runs(), ...(await d.state()).runs ?? []] : [];
      if (id) { const run = runs.find((r) => r.id === id); return run ? runLine(run) : chatCall('bakery_look', { id }, chat); }
      if (!project) return overview(await d.state(), runs, chat);
      const p = await which(project); return d.plugin(hostOf(p.machine), { chat, name: 'bakery_look', args: {}, root: p.path, title: p.title });
    },
    bakery_ask: (args, chat) => d.plugin('', { chat, name: 'bakery_ask', args, root: '', title: '' }),
    bakery_tell: (args, chat) => chatCall('bakery_tell', args, chat),
    bakery_close: (args, chat) => chatCall('bakery_close', args, chat),
    bakery_start: async ({ project, ...args }, chat) => {
      const p = await which(project), host = hostOf(p.machine);
      return d.plugin('', { chat, name: 'bakery_start', args, root: p.path, title: p.title, ...(host ? { far: { host, fenced: await d.fenced(host, p.path) } } : {}) });
    },
    bakery_workflow: async (a, chat) => {
      if (a.do === 'stop') { if (!d.flow.runs().some((r) => r.id === a.id)) throw new Error('No such workflow'); await d.flow.stop(String(a.id)); return 'Stopped'; }
      if (a.do === 'list') { const p = a.project ? projectBy(await d.state(), a.project) : null; return d.flow.runs().filter((r) => !p || (r.main === p.path && r.host === hostOf(p.machine))).map(runLine).join('\n') || 'none'; }
      if (a.do !== 'start') throw new Error('start, list or stop');
      const project = await which(a.project), text = typeof a.text === 'string' ? a.text.trim() : ''; if (!text || text.length > 20000) throw new Error(text ? 'That is over 20,000 characters' : 'Say what to do');
      const r = await d.flow.start({ project, space: String(a.space ?? ''), text, build: String(a.build ?? ''), review: String(a.review ?? ''), chat }); await d.flow.day(true);
      return `${r.id}\nStarted: ${line(r.title)}. bakery_look with its id shows how it stands.`;
    },
    // The names and how they stand, and no more: what a lab is for, its findings and its runs are not told, also not by a word in an error.
    bakery_lab: async (a) => {
      if (!['list', 'start', 'stop', 'reset'].includes(a.do)) throw new Error('list, start, stop or reset');
      const p = await which(a.project); if (p.machine !== d.here) throw new Error('Labs are only on this machine');
      if (a.do === 'list') { const l = await d.lab(p, { op: 'list' }).catch(() => { throw new Error('The labs could not be read'); }); return (l.labs ?? []).map((x: any) => `${x.id}  ${line(x.name)}  ${(x.targets ?? []).map((t: any) => `${line(t.name)} ${t.state}`).join(', ') || 'no targets'}${x.doing ? '  (at work)' : ''}`).join('\n') || 'none'; }
      const lab = typeof a.lab === 'string' ? a.lab : '', target = typeof a.target === 'string' ? a.target.trim() : ''; if (!lab || !target) throw new Error('lab and target are needed');   // a stop with no target would be about a run against something outside
      const l = await d.lab(p, { op: 'list' }).catch(() => ({ labs: [] })), its = (l.labs ?? []).find((x: any) => x.id === lab); if (!its?.targets?.some((t: any) => t.name === target)) throw new Error('No such lab or target');
      try { await d.lab(p, { op: a.do, lab, target }); } catch { throw new Error('The Lab did not do it. The owner sees why in its window'); }
      return `${{ start: 'Starting', stop: 'Stopping', reset: 'Resetting' }[a.do as 'start']} ${target}. list tells how it goes.`;
    },
    bakery_schedule: async (a, chat) => {
      const ask = async (type: string, more: object = {}) => { const r = await d.engine({ type: `schedule/${type}`, ...more }); if (r?.error) throw new Error(line(typeof r.error === 'string' ? r.error : r.error.message, 300)); return r; }, scheduleId = String(a.id ?? '');
      const when = (s: any) => (s.cadence?.type === 'cron' ? `${s.cadence.expression}${s.cadence.timezone ? ` ${s.cadence.timezone}` : ''}` : `every ${Math.round((s.cadence?.everyMs ?? 0) / 60000)} minutes`), row = (s: any) => `${s.id}  ${line(s.name) || line(s.prompt, 60)}  ${s.status ?? ''}  ${when(s)}${s.nextRunAt ? `  next ${s.nextRunAt}` : ''}`;
      if (a.do === 'list') return ((await ask('list')).schedules ?? []).map(row).join('\n') || 'none';
      if (a.do !== 'make' && !scheduleId) throw new Error('Which one? id, as list gives it');
      if (a.do === 'read') { const [one, logs] = [await ask('inspect', { scheduleId }), await ask('logs', { scheduleId }).catch(() => ({}))]; return cut(`${row(one.schedule)}\n${JSON.stringify({ text: one.schedule.prompt, target: one.schedule.target?.type === 'new-agent' ? { folder: one.schedule.target.config?.cwd } : one.schedule.target, runs: (logs.runs ?? one.schedule.runs ?? []).slice(-5) })}`, 20000); }
      if (['pause', 'resume', 'delete', 'run'].includes(a.do)) { await ask(a.do === 'run' ? 'run-once' : a.do, { scheduleId }); return { pause: 'Paused', resume: 'Goes on', delete: 'Deleted', run: 'Runs now' }[a.do as 'run']; }
      if (a.do !== 'make' && a.do !== 'change') throw new Error('list, read, make, change, pause, resume, run or delete');
      const every = Number(a.every), cadence = a.cron ? { type: 'cron', expression: String(a.cron), ...(a.timezone ? { timezone: String(a.timezone) } : {}) } : every >= 1 ? { type: 'every', everyMs: Math.round(every * 60000) } : null, text = typeof a.text === 'string' ? a.text.trim() : '';
      const until = a.until ? new Date(String(a.until)) : null; if (until && Number.isNaN(+until)) throw new Error('until is a date');
      const more = { ...(a.name ? { name: line(a.name) } : {}), ...(Number(a.times) >= 1 ? { maxRuns: Math.floor(Number(a.times)) } : {}), ...(until ? { expiresAt: until.toISOString() } : {}) };
      if (a.do === 'change') { await ask('update', { scheduleId, ...(text ? { prompt: text } : {}), ...(cadence ? { cadence } : {}), ...more }); return 'Changed'; }
      if (!text || !cadence) throw new Error(text ? 'When? cron, or every so many minutes' : 'text is needed');
      let target: object;
      if (a.chat) { const c = await agentBy(a.chat === 'me' ? chat : a.chat); if (c.machine !== d.here) throw new Error('A schedule reaches only a chat of this machine'); target = { type: 'agent', agentId: c.id }; }
      else { const p = await which(a.project); if (p.machine !== d.here) throw new Error('A schedule starts chats only on this machine'); const kinds = await d.live('kinds') as { runtime: string; ok: boolean; mode?: string }[], me = (await d.state()).agents.find((x) => x.id === chat)?.runtime, k = kinds.find((x) => x.runtime === (a.program || me)) ?? (a.program ? undefined : kinds.find((x) => x.ok)); if (!k) throw new Error('unknown program'); target = { type: 'new-agent', config: { provider: k.runtime, cwd: p.path, ...(k.mode ? { modeId: k.mode } : {}), ...(a.name ? { title: line(a.name) } : {}) } }; }
      return row((await ask('create', { prompt: text, cadence, target, ...more })).schedule);
    },
  };
  // What a chat shows or hands over is a file of this machine: one of a project elsewhere is brought first.
  for (const [name, field] of [['bakery_show', 'picture'], ['bakery_output', 'file']] as const) own[name] = async ({ project, ...args }, chat) => {
    if (!project || !args[field]) return d.plugin('', { chat, name, args, root: '', title: '' });
    const p = await which(project), host = hostOf(p.machine); if (!host) return d.plugin('', { chat, name, args, root: p.path, title: p.title });
    return d.plugin('', { chat, name, args: { ...args, [field]: await d.bring(host, p, String(args[field]), chat) }, root: '', title: '' });
  };
  for (const name of ['bakery_doc', 'bakery_sheet', 'bakery_data', 'bakery_board', 'bakery_slides', 'bakery_3d', 'bakery_design', 'bakery_jobs']) own[name] = async ({ project, ...args }, chat) => {
    const p = await which(project), host = hostOf(p.machine);
    if (host && name === 'bakery_jobs') throw new Error(`${p.title} is on another machine than the job search, and bakery_jobs does not reach it from there. Nothing was done. Use bakery_call with job.list, job.read, job.add, job.change or job.mark: they need no project`);   // the desk takes these only from its own engine (fence.ts)
    const said = await d.plugin(host, { chat, name, args, root: p.path, title: p.title });
    if (!host || args.do !== 'picture' || !said.startsWith('/')) return said;
    const [file, ...rest] = said.split('\n'); return [await d.bring(host, p, file!, chat), ...rest].join('\n');
  };

  // ---- the actions that need no screen
  const t = (name: string, label: string, required = true, max?: number) => ({ name, label, kind: 'text' as const, ...(required ? { required: true as const } : {}), ...(max ? { max } : {}) }), need = (v: string | undefined, what: string) => { if (!v?.trim()) throw new Error(`${what} is needed`); return v; };
  const machineOf = async (given = '') => { const s = await d.state(); if (!given) return s.machines[0]!; const m = s.machines.find((x) => low(x.id) === low(given) || low(x.title) === low(given)); if (!m) throw new Error(`No such machine. There are: ${s.machines.map((x) => x.title).join(', ')}`); if (!m.online) throw new Error(`${m.title} is away`); return m; };
  // where most projects of that machine are, else ~/Dev
  const into = async (machine: string) => { const n = new Map<string, number>(); for (const p of (await d.state()).projects) if (p.machine === machine) { const up = p.path.replace(/\/[^/]+\/?$/, ''); n.set(up, (n.get(up) ?? 0) + 1); } const [best] = [...n].sort((x, y) => y[1] - x[1] || y[0].length - x[0].length); return best && best[1] > 1 && best[0] ? best[0] : '~/Dev'; };
  const added = async (act: string, body: Record<string, string>, machine?: string) => { const m = await machineOf(machine), r = await d.live(act, { ...body, ...(act !== 'addproject' && !body.into ? { into: await into(m.id) } : {}), machine: m.id }); return `${r?.id ?? 'It'} is in the list`; };
  const agentAct = (act: string, body: (a: Record<string, string>) => object, said: string) => async (a: Record<string, string>) => { const c = await agentBy(a.agent); await d.live(act, { id: c.id, ...body(a) }); return `${line(c.title)}: ${said}`; };
  // a space by its id, as the page has it, or a project by its name: then the project itself
  const spaceBy = async (given: string) => { const s = await d.state(), p = s.projects.filter((x) => given === `${x.id}-main` || given.startsWith(`${x.id}-`)).sort((x, y) => y.id.length - x.id.length)[0]; if (p) { await near(s, p); return { project: p, space: given }; } const q = await which(given); return { project: q, space: `${q.id}-main` }; };
  const git = (op: string, args: (a: Record<string, string>) => unknown[], said: string) => async (a: Record<string, string>) => { const at = await spaceBy(need(a.project, 'project')); await d.live('git', { op, id: at.space, args: args(a) }); return `${at.space}: ${said}`; };
  const hands: Hand[] = [
    { id: 'project.folder', title: 'Add folder', risk: 'write', args: [t('path', 'Folder'), t('machine', 'Machine', false)], run: (a) => added('addproject', { path: need(a.path, 'path') }, a.machine) },
    { id: 'project.clone', title: 'Clone project', risk: 'write', args: [t('url', 'URL'), t('into', 'In', false), t('machine', 'Machine', false)], run: (a) => added('cloneproject', { url: need(a.url, 'url'), ...(a.into ? { into: a.into } : {}) }, a.machine) },
    { id: 'project.create', title: 'Create project', risk: 'write', args: [t('name', 'Name'), t('into', 'In', false), t('machine', 'Machine', false)], run: (a) => added('newproject', { name: need(a.name, 'name'), ...(a.into ? { into: a.into } : {}) }, a.machine) },
    { id: 'project.remove', title: 'Remove from sidebar', risk: 'destructive', note: 'Takes it off the list. Its folder stays.', args: [t('project', 'Project')], run: async (a) => { const p = await which(a.project); await d.live('dropproject', { id: p.id, path: p.path }); return `${p.title} is off the list`; } },
    { id: 'space.add', title: 'New space', risk: 'write', note: 'A work tree on a new branch.', args: [t('project', 'Project'), t('name', 'Name'), t('base', 'From', false)], run: async (a) => { const p = await which(a.project), r = await d.live('git', { op: 'worktreeAdd', id: p.id, args: [need(a.name, 'name').trim(), ...(a.base ? [a.base] : [])] }); return `${r?.id ?? a.name} in ${p.title}`; } },
    { id: 'space.delete', title: 'Delete space', risk: 'destructive', note: 'force yes: also with changes, which go to the Trash.', args: [t('space', 'Space'), t('force', 'Force', false)], run: async (a) => { const at = await spaceBy(need(a.space, 'space')); if (at.space === `${at.project.id}-main`) throw new Error('That is the project itself'); await d.live('git', { op: 'worktreeRemove', id: at.project.id, args: [at.space, a.force === 'yes'] }); return `${at.space} deleted`; } },
    { id: 'agent.start', title: 'Start agent', risk: 'run', note: 'A chat of its own in a project, for the owner to go on with. For work whose result you want to hear, use bakery_start.', args: [t('space', 'Space or project'), t('runtime', 'Runtime', false), t('name', 'Name', false), t('text', 'Task', false, 60000)],
      run: async (a) => {
        const at = await spaceBy(need(a.space, 'space')), kinds = await d.live(`kinds?machine=${encodeURIComponent(at.project.machine)}`) as { runtime: string; ok: boolean; mode?: string; modes: string[] }[], ok = kinds.filter((k) => k.ok), k = a.runtime ? ok.find((x) => x.runtime === a.runtime) : ok.find((x) => x.runtime === 'claude') ?? ok[0]; if (!k) throw new Error('unknown runtime');
        const text = a.text?.trim() ?? '', title = a.name?.trim() || text.split('\n')[0]!.slice(0, 60) || k.runtime, r = await d.live('start', { project: at.project.id, space: at.space, runtime: k.runtime, mode: k.mode || k.modes[0], title, ...(text ? { text } : {}) }); return `${r.id}\n${title} in ${at.space}`;
      } },
    { id: 'agent.send', title: 'Tell agent', risk: 'run', args: [t('agent', 'Agent'), t('text', 'Words', true, 8000)], run: (a, chat) => own.bakery_tell!({ id: a.agent, text: a.text }, chat) },
    { id: 'agent.stop', title: 'Stop agent', risk: 'write', args: [t('agent', 'Agent')], run: agentAct('stop', () => ({}), 'stopped') },
    { id: 'agent.delete', title: 'Delete agent', risk: 'destructive', note: 'It goes to the archive.', args: [t('agent', 'Agent')], run: agentAct('archive', () => ({}), 'in the archive') },
    { id: 'agent.rename', title: 'Rename agent', risk: 'write', args: [t('agent', 'Agent'), t('name', 'Name')], run: agentAct('rename', (a) => ({ name: a.name }), 'renamed') },
    { id: 'agent.set', title: 'Set agent mode', risk: 'run', args: [t('agent', 'Agent'), t('mode', 'Mode')], run: agentAct('set', (a) => ({ mode: a.mode }), 'set') },
    { id: 'git.commit', title: 'Commit', risk: 'run', args: [t('project', 'Project or space'), t('message', 'Message')], run: git('commit', (a) => [need(a.message, 'message')], 'committed') },
    { id: 'git.push', title: 'Push', risk: 'run', args: [t('project', 'Project or space')], run: git('push', () => [], 'pushed') },
    { id: 'git.fetch', title: 'Fetch', risk: 'write', args: [t('project', 'Project or space')], run: git('fetch', () => [], 'fetched') },
    { id: 'ticket.list', title: 'List tickets', risk: 'read', args: [], run: async () => { const r = await d.live('tickets'); return (r.list ?? []).map((x: any) => [x.key, x.group, x.title, x.url, ...(x.prs ?? []).map((p: any) => `PR ${p.n} ${p.state} ${p.url}`)].join(' | ')).join('\n') || 'none'; } },
    { id: 'ticket.start', title: 'Start ticket', risk: 'run', args: [t('ticket', 'Ticket'), t('project', 'Project', false)], run: async (a) => { const p = a.project ? await which(a.project) : null, r = await d.live('ticket', { key: a.ticket, ...(p ? { project: p.id } : {}) }); return `${a.ticket} started${r?.run ? ', as a workflow' : ''}: ${r?.run || r?.id}`; } },
    { id: 'job.list', title: 'List jobs', risk: 'read', note: 'The owner\'s job search. First how many, then a line for each: id | rev | state | role | company | place. job.read has the rest of one.', args: [t('mark', 'State', false), t('words', 'Words', false)], run: async (a) => { const w = low(a.words ?? '').split(/\s+/).filter(Boolean), m = a.mark || 'open', all = (await d.live('jobs')).list ?? [], l = all.filter((j: any) => (m === 'all' || (m === 'open' ? j.state !== 'closed' : j.state === m)) && w.every((x) => low(`${j.title} ${j.company} ${j.place}`).includes(x))); return [`${l.length} of ${all.length} jobs`, ...l.map((j: any) => [j.id, j.rev, j.state, j.title, j.company, j.place].join(' | '))].join('\n'); } },
    { id: 'job.read', title: 'Read a job', risk: 'read', args: [t('job', 'Job')], run: async (a) => JSON.stringify(await d.live(`jobs?id=${encodeURIComponent(need(a.job, 'job'))}`)) },
    { id: 'job.mark', title: 'Move job', risk: 'write', note: 'applied, offer and closed are only proposed: the owner says yes in the Jobs window.', args: [t('job', 'Job'), t('mark', 'State'), t('reason', 'Reason', false, 200)], run: async (a) => { const j = await d.live(`jobs?id=${encodeURIComponent(need(a.job, 'job'))}`), r = await d.live('job', { op: 'set', id: j.id, rev: j.rev, set: { state: a.mark, reason: a.reason ?? '' }, baker: true }); return r?.state === a.mark ? `now ${a.mark}` : `${a.mark} is proposed to the owner`; } },
    { id: 'job.change', title: 'Change job', risk: 'write', note: 'One field. rev is the one job.list or job.read gave.', args: [t('job', 'Job'), t('field', 'Field'), t('words', 'Words', false, 40000), t('rev', 'Rev', false)], run: async (a) => { const j = await d.live(`jobs?id=${encodeURIComponent(need(a.job, 'job'))}`), f = need(a.field, 'field'), r = await d.live('job', { op: 'set', id: j.id, set: { [f]: a.words ?? '' }, was: { [f]: j[f] }, ...(a.rev ? { rev: Number(a.rev) } : {}), baker: true }); return `changed, rev ${r?.rev}`; } },
    { id: 'job.add', title: 'Add jobs', risk: 'write', note: 'A JSON list of jobs, 1 to 500.', args: [t('list', 'List', true, 60000)], run: async (a) => { let list: unknown; try { list = JSON.parse(a.list ?? ''); } catch { throw new Error('not a JSON list'); } return JSON.stringify(await d.live('job', { op: 'add', list, baker: true })); } },
    { id: 'note.list', title: 'List notes', risk: 'read', note: 'Each line: id | title | changed | how it goes on.', args: [t('find', 'Find', false)], run: async (a) => ((await d.live(`notes${a.find ? `?q=${encodeURIComponent(a.find)}` : ''}`)).list ?? []).map((n: any) => [n.id, n.title, new Date(n.changed).toISOString().slice(0, 16), n.more].join(' | ')).join('\n') || 'none' },
    { id: 'note.read', title: 'Read a note', risk: 'read', note: 'As Markdown.', args: [t('note', 'Note')], run: async (a) => String(await d.live(`notes?id=${encodeURIComponent(need(a.note, 'note'))}&as=md`)) || 'empty' },
    { id: 'note.add', title: 'Add to a note', risk: 'write', note: 'Lines at the end of a note; without one, of the note last changed.', args: [t('text', 'Words', true, 20000), t('note', 'Note', false)], run: async (a) => `written in ${(await d.live('notes', { op: 'add', text: need(a.text, 'text'), ...(a.note ? { id: a.note } : {}) })).title}` },
    { id: 'note.new', title: 'New note', risk: 'write', args: [t('text', 'Words', true, 20000)], run: async (a) => { const r = await d.live('notes', { op: 'add', fresh: true, text: need(a.text, 'text') }); return `${r.title} | ${r.id}`; } },
    { id: 'mac.look', title: 'Look at this machine', risk: 'read', note: 'Processor, memory, disk, battery, heat, the busiest processes.', args: [], run: async () => JSON.stringify(await d.live('mac')) },
    { id: 'mac.do', title: 'Control this machine', risk: 'run', note: 'what: screen (off), sleep, monitor or quit (pid and name, as mac.look has them).', args: [t('what', 'Do'), t('pid', 'Process id', false), t('name', 'Its name', false)], run: async (a) => { if (!['screen', 'sleep', 'monitor', 'quit'].includes(a.what!)) throw new Error('screen, sleep, monitor or quit'); return String(await d.live('mac', { do: a.what, ...(a.what === 'quit' ? { pid: Number(a.pid), name: a.name } : {}) })); } },
    { id: 'mac.awake', title: 'Keep awake', risk: 'write', note: 'what: on (minutes, or without an end), agents (until they are done) or off.', args: [t('what', 'Awake'), t('minutes', 'Minutes', false)], run: async (a) => String(await d.live('mac', { do: 'awake', on: a.what !== 'off', ...(a.what === 'agents' ? { until: 'agents' } : {}), ...(a.minutes ? { minutes: Number(a.minutes) } : {}) })) },
    { id: 'bakery.do', title: 'Restart or deploy the Bakery', risk: 'run', note: 'what: restart, deploy, rollback or engine.', args: [t('what', 'Do')], run: async (a) => { if (!['restart', 'deploy', 'rollback', 'engine'].includes(a.what!)) throw new Error('restart, deploy, rollback or engine'); return String(await d.live('mac', { do: a.what })); } },
  ];
  const safe = async (go: () => Promise<string>): Promise<Said> => { try { return { ok: true, text: await go() }; } catch (e) { return { ok: false, text: e instanceof Error ? e.message : String(e) }; } };
  return {
    list: ownTools,
    call: (name: string, args: Args, chat: string) => (Object.hasOwn(own, name) ? safe(() => own[name]!(args, chat)) : Promise.resolve({ ok: false, text: 'unknown tool' })),
    catalog: () => hands.map(({ run: _r, ...h }) => h),
    has: (id: string) => hands.some((h) => h.id === id),
    run: (id: string, args: Record<string, string>, chat: string) => { const h = hands.find((x) => x.id === id); return h ? safe(() => h.run(args, chat)) : Promise.resolve({ ok: false, text: 'The Bakery is not open on a screen, and this is something on it' }); },
  };
}

// ---- who opened the turn
// The first words of what another chat, a helper's report or the desk's save turn puts into a chat. The owner's own message begins with none of them; a chat's words cannot take them off (engine/server/tell.ts).
const OTHER = /^\s*(From .+?, (another chat|a helper)\b|Save this note from a chat you started|Save what a later session would)/;
// rows: a chat's entries, oldest first. true: the last message in it is not the owner's, or there is none to be seen.
export function heardIn(rows: { item?: any }[]): boolean {
  for (let i = rows.length - 1; i >= 0; i--) {
    const it = rows[i]!.item; if (!it) continue;
    if (it.type === 'tool_call' && it.agentMessage?.event === 'message') return true;
    if (it.type === 'user_message') return OTHER.test(String(it.text ?? ''));
  }
  return true;
}
