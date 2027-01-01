// The workflows as the desk sees them: the records of the runs, and the engine that runs them (flows/engine.ts, a process of its own that is there only while a run is at work).
// The engine asks this side for all that touches an agent or a folder, and it goes through Paseo's line, so a space on another machine works the same way.
// The engine's libraries (Mastra) are not part of the app: the owner has them fetched once, into DATA/flows/engine.
import { execFile, fork } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA } from './host-link.ts';
import { agentOf, archive, ask, changesAt, chatOf, commitAt, live, projectsOf, workspaceAt } from './paseo-link.ts';
import { barred, holds, insteadOf } from './never-stop.ts';
import { rightsOf } from './limits.ts';
import type { FarChange } from './paseo-link.ts';
import { chatsOf, putAway, wroteBeside } from './put-away.ts';
import { redact } from '../node/redact.ts';
import { SHIP, clean, cmdName, fill, leftBehind, scriptOf, whyNot } from '../flows/recipe.ts';
import { recipes } from './recipes.ts';
import type { Answer, Look, Ports, RecipeStep, Run, Who } from '../flows/types.ts';

const DIR = join(DATA, 'flows'), RUNS = join(DIR, 'runs'), SRC = join(import.meta.dirname, '../flows'), KEEP = 50;
const cmds = new Map<string, string>();
const lock = (dir: string): string => { try { return createHash('sha1').update(readFileSync(join(dir, 'package-lock.json'))).digest('hex'); } catch { return ''; } };
const whole = (dir: string): boolean => existsSync(join(dir, 'node_modules/@mastra/core/package.json'));
// Where the engine's libraries are: fetched for this very list of versions, or beside the sources in a checkout. '' when they are not here yet.
const deps = (): string => { const own = join(DIR, 'engine'); return whole(own) && lock(own) === lock(SRC) ? own : whole(SRC) ? SRC : ''; };
let fetching: Promise<void> | null = null;
export const install = (): Promise<void> => (fetching ??= (async () => {
  const to = join(DIR, 'engine'), next = `${to}.new`;
  rmSync(next, { recursive: true, force: true }); mkdirSync(next, { recursive: true, mode: 0o700 });
  for (const f of ['package.json', 'package-lock.json']) copyFileSync(join(SRC, f), join(next, f));
  await new Promise<void>((done, fail) => execFile('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: next, timeout: 600000 }, (e, _o, err) => (e ? fail(new Error(err.trim().split('\n').pop()?.slice(0, 200) || 'npm did not fetch it')) : done())));
  if (!whole(next)) throw new Error('npm did not fetch it');
  rmSync(to, { recursive: true, force: true }); renameSync(next, to);
})().finally(() => { fetching = null; }));

// ---- what the engine asks for
const known = async (id: string): Promise<any> => { try { return await agentOf(id); } catch (e) { if (/not found|no such|unknown agent/i.test((e as Error).message)) return null; throw e; } };
// The changes as text, and a mark that is another one as soon as anything in them is another.
async function changes(root: string, host: string) {
  await ask({ type: 'checkout.refresh.request', cwd: root }, 30000, host);   // what Paseo knows of a folder can be an old look at it
  const l = await changesAt(root, host), blind = l.filter((f) => !f.whole && f.letter !== 'D');
  const revs = await Promise.all(blind.map(async (f) => { const r = await ask({ type: 'file_explorer_request', cwd: root, path: f.path, mode: 'file', maxBytes: 1, acceptBinary: false }, 20000, host).catch(() => null); return [f.path, r?.file?.revision ?? r?.file?.modifiedAt ?? '', r?.file?.size ?? '']; }));
  const text = (f: FarChange) => `--- ${f.path} (${{ A: 'new', D: 'deleted', R: 'renamed', M: 'changed' }[f.letter]})\n${f.whole ? f.hunks.map((h) => `${h.header}\n${h.lines.map((x) => x.k + x.t).join('\n')}`).join('\n') : '(not shown: a picture, or too large)'}`;
  const hot = l.find((f) => f.hunks.some((h) => { const t = h.lines.filter((x) => x.k === '+').map((x) => x.t).join('\n'); return redact(t) !== t; }));
  return { sign: createHash('sha256').update(JSON.stringify([l.map((f) => [f.path, f.letter, f.whole, f.hunks.map((h) => [h.header, h.lines])]), revs])).digest('hex'),
    files: l.map((f) => ({ path: f.path, plus: f.hunks.reduce((n, h) => n + h.plus, 0), minus: f.hunks.reduce((n, h) => n + h.minus, 0), whole: f.whole })), diff: l.map(text).join('\n\n'), secret: hot?.path ?? '' };
}
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const ports: Ports = {
  async begin(o) {
    const read = o.kind === 'review' || o.kind === 'plan' || o.step === 'review';
    const to = await insteadOf({ runtime: o.who.runtime, model: o.who.model }, read ? 0 : rightsOf(o.who.runtime, o.who.mode), o.host, o.root), w = to ?? o.who, project = (await projectsOf(o.host)).find((p) => p.path === o.main), workspaceId = project ? await workspaceAt(o.root, project.id, o.host) : '';
    live(o.agent, o.host);
    try {
      await ask({ type: 'agent.create.request', idempotencyKey: o.key, agentId: o.agent, clientMessageId: o.key, ...(workspaceId ? { workspaceId } : {}), initialPrompt: o.text, labels: { 'bakery.run': o.run, 'bakery.step': o.step, ...(read ? { 'bakery.read': '1' } : {}) },
        config: { provider: w.runtime, cwd: o.root, title: o.title, ...(w.model ? { model: w.model } : {}), ...(w.mode ? { modeId: w.mode } : {}), ...(w.effort ? { thinkingOptionId: w.effort } : {}),
          ...(read ? { toolPolicy: { preapproved: ['Read', 'Grep', 'Glob'].map((name) => ({ kind: 'tool', name })), unmatched: 'deny', denyMessage: 'A review only reads.' } } : {}) } }, 60000, o.host);
    } catch (e) { if (!await known(o.agent).catch(() => null)) throw e; }   // it was made before the line broke
  },
  async tell(o) {
    try { await ask({ type: 'send_agent_message_request', agentId: o.agent, text: o.text, messageId: o.key, activeTurnBehavior: 'queue' }, 30000); }
    catch (e) { if (!(await ports.look(o).catch(() => null))?.seen) throw e; }
  },
  async look(o): Promise<Look> {
    const a = await known(o.agent); if (!a || a.archivedAt) return { status: 'gone', seen: false, answer: '' };
    if (a.pendingPermissions?.length) return { status: 'asks', seen: true, answer: '' };
    if (a.status === 'running' || a.status === 'initializing' || await holds(a)) return { status: 'busy', seen: true, answer: '' };
    if (!o.key) return { status: 'still', seen: false, answer: '' };
    const l = (await chatOf(o.agent)).entries ?? [], at = l.findLastIndex((e) => e.item?.type === 'user_message' && (e.item.clientMessageId === o.key || e.item.messageId === o.key));
    const seen = at >= 0 || l.length >= 200, answer = seen ? l.slice(at + 1).filter((e) => e.item?.type === 'assistant_message').map((e) => String(e.item.text)).join('\n') : '';   // 200 lines and no such message: it is further up
    return a.status === 'error' && !answer.includes('}') ? { status: 'error', seen, answer, error: String(a.lastError ?? '').slice(0, 1000) } : { status: 'still', seen, answer };
  },
  async halt(o) {
    const on = async () => (await Promise.all(o.agents.map(async (id) => ((await known(id))?.status === 'running' ? id : '')))).filter(Boolean); let l = await on();
    for (let i = 0; l.length && i < 15; i++) { if (i % 5 === 0) await Promise.all(l.map((agentId) => ask({ type: 'cancel_agent_request', agentId }, 20000).catch(() => { /* asked again */ }))); await nap(1000); l = await on(); }
    return l;
  },
  changes: (o) => changes(o.root, o.host),
  async command(o) {
    const held = runs.get(o.run), ok = held?.recipe?.some((s) => s.kind === 'check' && s.command === o.command); if (!ok) throw new Error('That command is not in this workflow');
    const project = (await projectsOf(o.host)).find((p) => p.path === o.main), workspaceId = project ? await workspaceAt(o.root, project.id, o.host) : '';
    if (!workspaceId) throw new Error('This space has no folder there');
    const listed = (await ask({ type: 'list_terminals_request', cwd: o.root, workspaceId }, 15000, o.host).catch(() => ({ terminals: [] }))).terminals ?? [];
    for (const id of leftBehind(listed, o.run)) await ask({ type: 'kill_terminal_request', terminalId: id }, 15000, o.host).catch(() => {});   // a command left by a restart ends before the new one starts
    const mark = `bakery-end-${randomUUID().slice(0, 8)}`;
    const made = await ask({ type: 'create_terminal_request', cwd: o.root, workspaceId, name: cmdName(o.run), command: '/bin/sh', args: ['-lc', scriptOf(o.command, mark)], size: { rows: 40, cols: 120 } }, 20000, o.host);
    const id = String(made.terminal?.id ?? ''); if (!id) throw new Error('The command did not start');
    cmds.set(o.run, id); if (held) held.cmd = id;
    const until = Date.now() + o.limit;
    try {
      for (;;) {
        let lines: string[] = [];
        try { lines = (await ask({ type: 'capture_terminal_request', terminalId: id, start: 0, stripAnsi: true }, 15000, o.host)).lines ?? []; }
        catch { return { code: 1, out: 'The command was stopped', id }; }
        const still = ((await ask({ type: 'list_terminals_request', cwd: o.root, workspaceId }, 15000, o.host).catch(() => ({ terminals: [] }))).terminals ?? []).some((t: { id?: string }) => t.id === id);
        if (!still) return { code: 1, out: redact(lines.join('\n') || 'The command was stopped'), id };
        const text = lines.join('\n'), at = text.lastIndexOf(mark);
        if (at >= 0) { const code = Number(/(\d+)/.exec(text.slice(at + mark.length))?.[1] ?? 1); return { code, out: redact(text.slice(0, at)), id }; }
        if (Date.now() > until) { await ask({ type: 'kill_terminal_request', terminalId: id }, 15000, o.host).catch(() => {}); return { code: 124, out: redact(`${text}\nOver time`), id }; }
        await nap(400);
      }
    } finally { cmds.delete(o.run); if (held) delete held.cmd; void ask({ type: 'kill_terminal_request', terminalId: id }, 15000, o.host).catch(() => {}); }
  },
  async stopCmd(o) {
    const id = cmds.get(o.run); if (id) await ask({ type: 'kill_terminal_request', terminalId: id }, 15000, o.host).catch(() => {});
    const held = runs.get(o.run); if (!held) return;
    const project = (await projectsOf(o.host)).find((p) => p.path === held.main), workspaceId = project ? await workspaceAt(held.root, project.id, o.host) : '';
    const listed = (await ask({ type: 'list_terminals_request', cwd: held.root, ...(workspaceId ? { workspaceId } : {}) }, 15000, o.host).catch(() => ({ terminals: [] }))).terminals ?? [];
    for (const tid of leftBehind(listed, o.run)) await ask({ type: 'kill_terminal_request', terminalId: tid }, 15000, o.host).catch(() => {});
  },
  commit: (o) => commitAt(o.root, o.message, o.host),
  async last(o) { const c = (await ask({ type: 'checkout.commits.list.request', cwd: o.root }, 20000, o.host)).commits?.[0]; return { sha: String(c?.shortSha ?? ''), subject: String(c?.subject ?? '') }; },
};

// ---- the runs, and the engine
const runs = new Map<string, Run>(), over = (r: Run): boolean => ['done', 'stopped', 'failed'].includes(r.state);
if (existsSync(RUNS)) for (const f of readdirSync(RUNS).filter((x) => x.endsWith('.json'))) { try { const r: Run = JSON.parse(readFileSync(join(RUNS, f), 'utf8')); runs.set(r.id, r); for (const id of chatsOf(r)) live(id, r.host); } catch { /* half written: the engine writes it anew */ } }
let child: ChildProcess | null = null, ready: Promise<void> | null = null, falls = 0;
const up = (): Promise<void> => (ready ??= new Promise<void>((done, fail) => {
  const from = deps(); if (!from) { ready = null; fail(new Error('The engine is not here yet')); return; }
  mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const p = child = fork(join(SRC, 'engine.ts'), [], { env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, NODE_NO_WARNINGS: '1', FLOWS_DIR: DIR, FLOWS_DEPS: from, ...(process.env.FLOWS_LIMIT ? { FLOWS_LIMIT: process.env.FLOWS_LIMIT } : {}) }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  p.on('message', (m: any) => {
    if (m.t === 'ready') { falls = 0; done(); } else if (m.t === 'run') { runs.set(m.run.id, m.run); if (over(m.run)) void tidy(); }
    else if (m.t === 'call') { const back = (o: object) => { if (p.connected) p.send({ t: 'back', n: m.n, ...o }); }; (ports as any)[m.port](m.o).then((v: unknown) => back({ v }), (e: unknown) => back({ error: e instanceof Error ? e.message : String(e) })); }
  });
  p.on('error', fail);
  p.on('exit', () => {
    child = null; ready = null; fail(new Error('The engine did not start'));
    if ([...runs.values()].some((r) => r.state === 'running') && falls < 10) setTimeout(() => { up().catch(() => {}); }, Math.min(60000, 1000 * 2 ** falls++));   // it fell while a run was at work: the next one goes on
  });
}));
const tell = async (m: object) => { await up(); child?.send(m); };

// The desk's start: a run that was at work goes on. It acts by itself, so not under a test without its own data and engine.
export const wakeFlows = (): void => {
  if (barred()) return;
  if ([...runs.values()].some((r) => r.state === 'running')) up().catch((e) => console.error('workflows:', e.message));
};
// Every chat a run made or took up, for as long as the run is kept: retiring leaves them alone (an ended run archives its own).
export const runChats = (): Set<string> => new Set([...runs.values()].flatMap((r) => [...chatsOf(r), r.from?.agent ?? '']));
// For the page: not the owner's whole text, nor what is on its way to an agent.
// The check steps of the runs, for the results (results.ts).
export const checksIn = <T>(of: (r: Run) => T[]): T[] => [...runs.values()].sort((a, b) => b.at - a.at).slice(0, KEEP).flatMap(of);
export const flows = () => ({ ready: !!deps(), fetching: !!fetching, recipes: recipes(), runs: [...runs.values()].sort((a, b) => b.at - a.at).filter((r, i) => !over(r) || i < KEEP).map(({ text: _t, root: _r, main: _m, agents: _a, sign: _s, from: _f, shown: _w, cmd: _c, recipe, ...r }) => ({ ...r, ...(recipe ? { recipe: recipe.map(({ words: _p, ...s }) => s) } : {}), parts: r.parts.map(({ say: _y, key: _k, begun: _b, ...p }) => p) })) });

// The end of this turn (asked: when the agent was last written to) belongs to a run, not to the owner's own work: a run made the agent, has it at work, or was stopped with it.
export const ofRun = (id: string, asked: number): boolean => [...runs.values()].some((r) => Object.values(r.agents).some((a) => a.id === id) && (r.from?.agent !== id || !over(r) || (r.state === 'stopped' && (r.end ?? 0) > asked)));
export const runWrote = (id: string, host: string, there: (root: string) => boolean, since: number): boolean => wroteBeside(runs.values(), id, host, there, since);
// Why a run cannot start here, in the words the owner is told. One place, so a card and a press say the same thing startRun does.
export function heldBack(o: { engine: boolean; waiting: '' | 'needs' | 'work'; files: number; from?: boolean; stopped?: boolean }): string {
  if (!o.engine) return 'The engine is not here yet';
  if (o.waiting === 'needs') return 'A run here waits for you';
  if (o.waiting) return 'A run is at work in this space';
  if (!o.from && o.files) return 'This space has changes. Commit them first.';
  if (o.from && !o.files) return 'It changed nothing';
  if (o.from && o.stopped) return 'You stopped a run on these changes';
  return '';
}
export const engineHere = (): boolean => !!deps();
export const waitingAt = (host: string, root: string): '' | 'needs' | 'work' => { const r = [...runs.values()].find((x) => !over(x) && x.root === root && x.host === host); return r ? (r.state === 'needs' ? 'needs' : 'work') : ''; };
export const stoppedOn = (host: string, root: string, sign: string): boolean => [...runs.values()].some((r) => r.root === root && r.host === host && r.state === 'stopped' && r.shown === sign);
export async function changedAt(root: string, host: string): Promise<{ files: number; sign: string }> {
  const c = await changes(root, host); return { files: c.files.length, sign: c.sign };
}
export interface Brief { id: string; title: string; state: string; at: number; main: string; host: string; steps: { name: string; state: string }[]; waits: string }
export const briefs = (): Brief[] => [...runs.values()].map((r) => ({
  id: r.id, title: r.title, state: r.state, at: r.end ?? r.at, main: r.main, host: r.host,
  steps: (r.recipe?.length ? r.recipe : SHIP).map((s) => ({ name: s.name, state: [...r.parts].reverse().find((p) => p.step === s.id)?.state ?? 'not yet' })),
  waits: r.state === 'needs' && r.need ? r.need.why.split('\n')[0]!.slice(0, 160) : '',
}));
export async function startRun(o: Pick<Run, 'text' | 'project' | 'space' | 'host' | 'root' | 'main' | 'who' | 'from' | 'by'> & { title?: string; recipe?: RecipeStep[] }): Promise<{ id: string; title: string }> {
  const recipe = fill(o.recipe?.length ? o.recipe : SHIP, o.who), bad = whyNot(recipe); if (bad) throw new Error(bad);
  const held = heldBack({ engine: engineHere(), waiting: waitingAt(o.host, o.root), files: 0 }); if (held) throw new Error(held);
  const c = await changes(o.root, o.host);   // the commit at the end takes every change there
  const changed = heldBack({ engine: true, waiting: '', files: c.files.length, from: !!o.from, stopped: !!o.from && stoppedOn(o.host, o.root, c.sign) }); if (changed) throw new Error(changed);
  const id = randomUUID().slice(0, 8), title = (o.title || o.text).trim().split('\n')[0]!.slice(0, 72).trim(), build = recipe.find((s) => s.kind === 'build')!.id, run: Run = { ...o, recipe, id, title, state: 'running', round: 0, at: Date.now(), parts: [], agents: o.from ? { [build]: { id: o.from.agent, n: 1 } } : {} };
  await up(); const again = heldBack({ engine: true, waiting: waitingAt(o.host, o.root), files: 0 }); if (again) throw new Error(again);   // two at the same moment: the first has it
  runs.set(id, run); await tell({ t: 'start', run });
  return { id, title };
}
export async function answerRun(id: string, need: string, a: Answer): Promise<void> {
  const r = runs.get(id); if (!r) throw new Error('no such run');
  if (a.do === 'stop') { if (over(r)) return; await tell({ t: 'stop', id }); return; }
  if (r.state !== 'needs' || r.need?.id !== need) throw new Error('It asks something else now');
  if (a.do === 'back' && !r.need.back) throw new Error('It does not ask that');
  if (a.do === 'back' && !a.words?.trim()) throw new Error('Say what is wrong');
  if ((a.do === 'approve') !== (r.need.kind === 'approve') && a.do !== 'back') throw new Error('It does not ask that');
  await tell({ t: 'answer', id, need, a });
}
// The chats of the runs that ended go to the archive: right after the end, and every ten seconds for what could not go yet (its machine is away, or its agent works on). Once for each run: a chat the owner takes out again stays out.
const leaving = new Set<string>();
export async function tidy(): Promise<void> {
  if (barred()) return;
  await Promise.all([...runs.values()].filter((r) => over(r) && !r.put && !leaving.has(r.id)).map(async (r) => {
    leaving.add(r.id);
    try { if (await putAway(r, known, archive) && runs.has(r.id)) { r.put = true; const f = join(RUNS, `${r.id}.json`); writeFileSync(`${f}.new`, JSON.stringify(r), { mode: 0o600 }); renameSync(`${f}.new`, f); } }   // the engine writes a run no more once it ended
    catch { /* the next look */ } finally { leaving.delete(r.id); }
  }));
}
export const dropRun = (id: string): void => { const r = runs.get(id); if (!r || !over(r)) throw new Error('It is still at work'); rmSync(join(RUNS, `${id}.json`), { force: true }); runs.delete(id); };
