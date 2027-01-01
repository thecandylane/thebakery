// The end of a helper: it says it is done (bakery_done) or its lead closes it, and what it used goes with it.
//   When that turn has ended: what it registered to undo runs, what it left running stops, its temp folder is emptied, its lead gets the report with one line on all that. Then the desk asks for its notes, which it
//   writes in its own folder, and puts the chat in the archive. Only then its work tree goes (goes, finish), with every guard looked at anew.
//   Promises stand in done.json before they are kept, so a crash in between is taken up again (tick).
// A work tree is removed only when it was made for this helper (TREE, written with the chat itself), git finds nothing in it that is not committed, a branch holds its commit, and nobody else is in it. Paseo removes it, without force:
// it looks for changes once more, and so does git. When in doubt it stays, and the lead is told why.
import { execFile, spawn } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { hasBegun, wrote } from './book.ts';
import { commandOf, lineOf, notRun, resultOf, SECONDS, WAIT, type Checked } from './check.ts';
import { real, scratchOf } from './fence.ts';
import { HELPER, helperEnded } from './helpers.ts';
import { lostLine, outOf } from './limits.ts';
import { gitEnv } from './repo.ts';
import { awayOf, carries } from './spread.ts';
import { leftNow, sweep, worksIn } from './sweep.ts';
import { exists, fromChat, markClosed, markOf, oneOf, recordReport, wanted } from './tell.ts';
import { agentsOf, asAgent, listOf, projectAt, rootsOf, type ToolAgent, type ToolsPaseo } from './tools.ts';

export const TREE = 'bakery.tree';   // { id, path }: the space that bakery_start made for this helper alone
export const KEEP = 'bakery.keep';   // its lead wants the chat and the work tree for later work: as long as the chat is open
export const DONE = 'bakery.done';   // what it said at its end. In the chat's own data, so that a lead on another machine reads it too
export const CHECKING = 'bakery.checking';   // its project's check runs: a lead on another machine waits for the end of that
export interface Done { turn: string; text: string; line: string }
export interface Tree { id: string; path: string }
export const SAY_DONE = '\n\nWhen the whole job is finished, and what you changed is committed, call bakery_done with your report. Until then your lead hears only that a turn ended. If you have no such tool, your last message is your report.';
export const QUIET = 30 * 60_000;
const MAX = 8000, UNDO = 60_000, UNDOS = 10, NAMES = 10, WORKED = 3;   // WORKED: seconds of work in a minute, by all that is left over, that count as work

// A chat that the bakery made for a job: a helper, or a step of a workflow (flows.ts gives it that label). What it used goes with it when it goes to the archive.
const made = (a: ToolAgent) => !!(a.metadata?.[HELPER] || a.labels?.['bakery.run']);
export const treeOf = (a: ToolAgent): Tree | null => { const t = a.metadata?.[TREE] as Tree | null | undefined; return t && typeof t.id === 'string' && t.id && typeof t.path === 'string' && t.path.startsWith('/') ? { id: t.id, path: t.path } : null; };

// ---- the promises
interface Undo { command: string; open: boolean }   // open: it was registered by a chat that provably runs with no fence
interface Gone { roots: string[]; tree: Tree | null; closed: boolean; title: string | null }
interface Entry { cwd: string; lead: string; undo: Undo[]; said?: { turn: string; text: string; at: number }; idle?: number; told?: string; gone?: Gone; back?: boolean }   // back: its check failed and it was told so once
interface Deps { engine(): number; fence(cwd: string, held: boolean): Promise<{ wrap: string[]; env: Record<string, string> } | null>; sweep: typeof sweep; left: typeof leftNow; worksIn: typeof worksIn; limit: number }
const bare = (): Deps => ({ engine: () => 0, fence: async () => { throw new Error('its fence is not there'); }, sweep, left: leftNow, worksIn, limit: UNDO });
let home = '', deps = bare(), book: Record<string, Entry> = {}, since = 0;
const file = () => join(home, 'bakery-fence', 'done.json');
const keep = () => { mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 }); writeFileSync(file() + '.new', JSON.stringify(book), { mode: 0o600 }); renameSync(file() + '.new', file()); };
export function bindDone(at: string, d: Partial<Deps> = {}) {
  home = at; deps = { ...bare(), ...d }; since = Date.now(); worked.clear();
  try { const b = JSON.parse(readFileSync(file(), 'utf8')); book = b && typeof b === 'object' && !Array.isArray(b) ? b : {}; } catch { book = {}; }
}
export const promised = (id: string): Entry | undefined => (Object.hasOwn(book, id) ? book[id] : undefined);
// Its lead is its parent of now: a lead that goes on in a new chat takes its helpers along.
const entry = (a: ToolAgent): Entry => { const e = promised(a.id) ?? (book[a.id] = { cwd: a.cwd, lead: '', undo: [] }); e.lead = a.parentAgentId || e.lead || String(a.metadata?.[HELPER] ?? ''); return e; };

// ---- the tool
export async function done(paseo: ToolsPaseo, me: ToolAgent, o: { text?: unknown; undo?: unknown }, open: boolean): Promise<string> {
  const kid = await oneOf(paseo, me.id); if (!kid?.metadata?.[HELPER]) throw new Error('Only a helper says it is done: a chat that bakery_start made');
  const text = String(o.text ?? '').trim(), undo = String(o.undo ?? '').trim();
  if (!text && !undo) throw new Error('A report, as text');
  if (text.length > MAX) throw new Error('The report is over 8,000 characters');
  if (undo) {
    const e = entry(kid); if (undo.length > 2000 || undo.includes('\0')) throw new Error('That command is too long');
    if (!e.undo.some((u) => u.command === undo)) { if (e.undo.length >= UNDOS) throw new Error('Ten commands to undo are the most'); e.undo.push({ command: undo, open }); keep(); }
    if (!text) return 'Kept. It runs in your folder when you are done, closed or archived. You are not done yet.';
  }
  const tree = treeOf(kid), files = tree && await uncommitted(tree.path);
  if (files?.length) throw new Error(`Not done yet: ${named(files)}. Commit or remove ${files.length === 1 ? 'it' : 'them'}, then say it again.`);
  if ((await agentsOf(paseo)).some((a) => a.parentAgentId === kid.id && !a.archivedAt)) throw new Error('Not done yet: you still have open helpers of your own');
  entry(kid).said = { turn: kid.activeTurn?.turnId ?? '', text, at: Date.now() }; keep();
  return 'Your lead gets it when this turn ends. End your turn now.';
}

// ---- git, as in spread.ts: nothing a planted config names is started
export const git = (cwd: string, ...a: string[]) => new Promise<string | null>((ok) => { execFile('git', ['--no-replace-objects', '-C', cwd, '-c', 'core.fsmonitor=false', ...a], { timeout: 20_000, env: gitEnv(), maxBuffer: 1 << 26 }, (e, out) => ok(e ? null : String(out))); });
// null: git cannot say. A name that was changed has two parts with -z; the second, where it came from, has no state in front.
export async function uncommitted(path: string): Promise<string[] | null> {
  const out = await git(path, 'status', '--porcelain', '-z', '--no-renames', '--ignore-submodules=all', '--untracked-files=all');
  return out === null ? null : out.split('\0').filter(Boolean).map((l) => l.slice(3).replace(/[\u0000-\u001f\u007f]/g, ' '));
}
const named = (files: string[]) => `${files.length} file${files.length === 1 ? ' is' : 's are'} not committed (${files.slice(0, NAMES).join(', ')}${files.length > NAMES ? ' and more' : ''})`;

// ---- what the book is told (book.ts)
const NEW = 10 * 60_000;   // a chat from before the book: where it began is not known any more
const about = (a: ToolAgent) => ({ id: a.id, title: a.title ?? undefined, project: projectAt(a.cwd, home) });
async function stand(cwd: string) {
  const [branch, commit] = await Promise.all([git(cwd, 'branch', '--show-current'), git(cwd, 'rev-parse', '--verify', 'HEAD')]);
  return { branch: branch?.trim() || undefined, commit: commit?.trim() || undefined };
}
async function wroteBegan(a: ToolAgent) {
  if (!made(a) || hasBegun(a.id)) return;
  const fresh = Date.now() - (Date.parse(a.createdAt ?? '') || Date.now()) < NEW, at = await stand(a.cwd); if (hasBegun(a.id)) return;
  wrote('began', { ...about(a), lead: a.parentAgentId || String(a.metadata?.[HELPER] ?? '') || undefined, tree: treeOf(a)?.path, branch: at.branch, commit: fresh ? at.commit : undefined });
}
// Only what sort of failure it was: its own words may hold anything.
const sortOf = (error: string) => (outOf(error) !== null ? 'out of plan' : lostLine(error) ? 'network' : 'error');

// ---- who else is there
export async function every(list: (o: object) => Promise<unknown>, ...keys: string[]): Promise<any[]> {
  const all: any[] = [];
  for (let cursor: string | undefined, n = 0; n < 100; n++) {
    const p: any = await list({ includeBackground: true, page: { limit: 200, ...(cursor ? { cursor } : {}) } }); all.push(...listOf<any>(p, ...keys));
    if (!p?.pageInfo?.hasMore) return all;
    cursor = p.pageInfo.nextCursor; if (!cursor) break;
  }
  throw new Error('The list has no end');
}
const within = (path: string, dir: unknown) => { if (typeof dir !== 'string' || !dir) return false; const d = real(dir); return d === path || d.startsWith(path + '/'); };
// '' when nobody but `mine` uses that work tree. mine: the helper itself, while it is open.
async function others(paseo: ToolsPaseo, t: Tree, mine = ''): Promise<string> {
  try {
    const terminals = (paseo as any).terminals; if (!terminals?.list) throw new Error('no list');
    const [chats, shells] = await Promise.all([every((o) => paseo.agents.list(o), 'entries', 'agents'), terminals.list({})]);
    if (chats.map(asAgent).some((a) => a.id !== mine && !a.archivedAt && (a.workspaceId === t.id || within(t.path, a.cwd)))) return 'another chat uses it';
    if (listOf<any>(shells, 'entries', 'terminals').some((x) => x.workspaceId === t.id || within(t.path, x.cwd))) return 'a terminal is open in it';
    return '';
  } catch { return 'nobody could say who uses it'; }
}

// Why this work tree stays, or '' when it may go.
export async function staysFor(paseo: ToolsPaseo, t: Tree, mine = ''): Promise<string> {
  try { if (realpathSync(t.path) !== t.path || !lstatSync(t.path).isDirectory()) return 'its path leads elsewhere'; } catch { return 'it is not at its path'; }
  try {
    const space = (await every((o) => paseo.workspaces.list(o), 'entries', 'workspaces')).map((e) => e.workspace ?? e).find((w) => w.id === t.id), dir = space?.directory ?? space?.cwd ?? space?.workspaceDirectory;
    if (!dir || real(String(dir)) !== t.path) return 'it is not the one that was made for this helper';
  } catch { return 'nobody could say whose it is'; }
  const about = (await git(t.path, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir'))?.trim().split('\n');
  if (about?.length !== 3 || real(about[0]!) !== t.path || real(about[1]!) === real(about[2]!)) return 'it is no work tree of its own';
  const used = await others(paseo, t, mine); if (used) return used;
  const files = await uncommitted(t.path); if (!files) return 'git cannot say what is in it'; if (files.length) return named(files);
  const has = await carries(t.path); if ('why' in has) return has.why;
  if (!(await git(t.path, 'for-each-ref', '--count=1', '--format=%(refname)', '--contains', has.commit, 'refs/heads'))?.trim()) return `no branch holds its commit ${has.commit.slice(0, 9)}`;
  const trees = await git(t.path, 'worktree', 'list', '--porcelain'); if (trees === null) return 'git cannot say what is in it';
  if (trees.split('\n').some((l) => l.startsWith('worktree ') && real(l.slice(9)).startsWith(t.path + '/'))) return 'another work tree lies in it';
  return '';
}

// ---- the temp folder of a space
const isDir = (p: string) => { try { return lstatSync(p).isDirectory(); } catch { return false; } };
const inIt = (p: string, but: string[] = []) => (isDir(p) ? readdirSync(p).filter((n) => !but.includes(n)).map((n) => join(p, n)) : []);
const sizeOf = (p: string) => new Promise<number>((ok) => { execFile('/usr/bin/du', ['-sk', p], { timeout: 60_000 }, (_e, out) => ok(Number.parseInt(String(out ?? ''), 10) || 0)); });
const writable = (p: string) => { if (!isDir(p)) return; chmodSync(p, 0o700); for (const n of inIt(p)) writable(n); };   // a folder made read-only (Go's packages) keeps what is in it; a link is never followed
// Gives the kB that went. all: the folder itself too. Else it stays for a chat that goes on: with its programs, and with the databases in which Codex, Grok and Oh My Pi keep their chats.
async function emptyTemp(root: string, all: boolean): Promise<number> {
  const dir = scratchOf(root); try { if (realpathSync(dir) !== dir || !isDir(dir)) return 0; } catch { return 0; }
  const before = await sizeOf(dir);
  for (const p of all ? [dir] : [...inIt(join(dir, 't')), ...inIt(join(dir, 'c'), ['codex', 'grok', 'omp-run'])]) {
    const go = () => rm(p, { recursive: true, force: true });
    await go().catch(() => { writable(p); return go(); }).catch((e: Error) => console.error('temp folder:', e.message));
  }
  return Math.max(0, before - (isDir(dir) ? await sizeOf(dir) : 0));
}

// ---- what it made outside its folder
type Fence = { wrap: string[]; env: Record<string, string> } | null;
// why: it did not run to its end. out: the end of what it printed.
function runIn(id: string, cwd: string, f: Fence, argv: string[], limit: number): Promise<{ code: number | null; out: string; err: string; why: string }> {
  return new Promise((ok) => {
    // Nothing of the engine's own environment but what a shell needs.
    const env: NodeJS.ProcessEnv = { ...Object.fromEntries(['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'TMPDIR'].flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : []))), ...f?.env, PASEO_AGENT_ID: id };
    const [cmd, ...args] = [...(f?.wrap ?? []), ...argv], c = spawn(cmd!, args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', over = false; const kill = () => { try { process.kill(-c.pid!, 'SIGKILL'); } catch { /* it ended */ } }, end = (code: number | null, why = '') => { if (over) return; over = true; clearTimeout(t); kill(); ok({ code, out, err, why }); };
    const t = setTimeout(() => end(null, `it took longer than ${limit / 1000} seconds`), limit), more = (d: Buffer) => { out = (out + d).slice(-400_000); };
    c.stdout!.on('data', more); c.stderr!.on('data', (d) => { err = (err + d).slice(0, 2000); more(d); }); c.on('error', (e) => end(null, e.message));
    c.on('exit', (code) => setTimeout(() => end(code), 50));   // its last words may come just after it
  });
}
function undoOne(id: string, cwd: string, u: Undo): Promise<string> {
  return deps.fence(cwd, !u.open).then(async (f) => {
    if (!f && !u.open) return 'its fence is not there';
    const r = await runIn(id, cwd, f, ['/bin/sh', '-c', u.command], deps.limit);
    return r.why || (r.code === 0 ? '' : r.err.trim().split('\n')[0]!.slice(0, 200) || 'it ended with ' + (r.code ?? 'a signal'));
  }).catch((e: Error) => e.message);
}
// Each goes out of the book after it ran, so a crash may run one twice and never leaves one out.
async function undoAll(id: string): Promise<string[]> {
  const e = promised(id), bad: string[] = [];
  while (e?.undo.length) {
    const u = e.undo[0]!, why = await undoOne(id, e.cwd, u); e.undo.shift(); keep();
    if (why) bad.push(`Not undone: ${u.command.replace(/\s+/g, ' ').slice(0, 200)} (${why}).`);
  }
  return bad;
}

// ---- the cleanup while the chat is still open. Gives the line for the report. goes: its chat goes too
// What Paseo itself knows this chat has running in the background, stopped by Paseo: that needs no proof of whose it is.
async function stopWork(paseo: ToolsPaseo, id: string): Promise<number> {
  const work = (paseo.agents.ref(id) as any).backgroundWork; let n = 0; if (!work?.list) return 0;
  for (const x of listOf<any>(await work.list().catch(() => null), 'items', 'entries')) if (x.canStop) await work.stop(x).then((r: any) => { if (!r?.error) n++; }, () => { /* the sweep is next */ });
  return n;
}
const rootsFor = (cwd: string) => { try { return rootsOf(home, cwd); } catch { return []; } };
export async function tidyNow(paseo: ToolsPaseo, kid: ToolAgent, goes: boolean, red = false): Promise<string> {
  if (!home) return '';
  const e = entry(kid), tree = treeOf(kid), bad = await undoAll(kid.id), n = await stopWork(paseo, kid.id) + await deps.sweep(kid.id, rootsFor(kid.cwd), deps.engine(), 5000, true);
  const used = tree ? await others(paseo, tree, kid.id) : '', mb = tree && !used ? Math.round(await emptyTemp(tree.path, false) / 1024) : 0;
  const went = [n ? `stopped ${n} program${n === 1 ? '' : 's'}` : '', mb ? `freed ${mb} MB` : ''].filter(Boolean).join(', ');
  const branch = tree && (await git(tree.path, 'branch', '--show-current'))?.trim(), why = tree && goes ? await staysFor(paseo, tree, kid.id) : '';
  if (why) e.told = why; else delete e.told;
  keep();
  wrote('cleaned', { ...about(kid), programs: n, mb, undone: bad.length || undefined, how: tree ? !goes ? (red ? 'tree stays, its check failed' : 'tree stays, as its lead asked') : why ? 'tree stays' : 'tree goes with the chat' : undefined, why: why || undefined });
  return [went && went[0]!.toUpperCase() + went.slice(1) + '.', ...bad,
    !goes ? (red ? 'So its chat and work tree stay: tell it what to do, or close it.' : 'Its chat and work tree stay, as you asked. Close it once you have taken over its work.') : why ? `Its work tree stays: ${why}. It is ${tree!.path}.` : tree ? `Its work tree goes once its notes are saved${branch ? `; branch ${branch} stays` : ''}.` : ''].filter(Boolean).join(' ');
}

// ---- the check of its project, before its lead hears that it is done (check.ts). Only in the helper's own fence: outside one, a branch could run what a fenced chat may not.
async function checkOf(kid: ToolAgent, command: string): Promise<{ c: Checked; commit: string }> {
  const cwd = treeOf(kid)?.path ?? kid.cwd, from = Date.now(), { commit = '' } = await stand(cwd), files = await uncommitted(cwd);
  const c = !commit || !files ? notRun('git cannot say what is in its folder') : files.length ? notRun(named(files)) : await deps.fence(cwd, false).then(async (f) => {
    if (!f) return notRun('this space is open, and a check runs only in a fence');
    const r = await runIn(kid.id, cwd, f, ['heavy', String(SECONDS), '/bin/sh', '-c', command], WAIT); return r.why ? notRun(r.why) : resultOf(r.code, r.out);
  }).catch((e: Error) => notRun(e.message.split('\n')[0]!.slice(0, 200)));
  wrote('checked', { ...about(kid), how: c.how, why: c.why ?? (c.names.slice(0, 3).join('; ') || undefined), passed: c.passed, failed: c.failed, skipped: c.skipped, commit: commit || undefined, secs: Math.round((Date.now() - from) / 1000) });
  return { c, commit };
}
const checking = new Set<string>();

// ---- the end of a turn
const doing = new Set<string>();
const once = async (id: string, what: () => Promise<void>) => { if (doing.has(id)) return; doing.add(id); try { await what(); } finally { doing.delete(id); } };
// report: tells the lead of this end (helperEnded). It finds what was said in the chat's own data.
export async function turnEnded(at: string, paseo: ToolsPaseo, event: { agent: unknown; turnId: string | null; outcome: { kind: string; error?: { message: string } } }, report: () => Promise<void>): Promise<void> {
  const a = asAgent(event.agent), { kind, error } = event.outcome;
  if (at === home && (made(a) || kind === 'failed')) wrote('turn', { ...about(a), how: kind === 'completed' ? 'ended' : kind === 'canceled' ? 'stopped' : 'failed', why: kind === 'failed' ? sortOf(error?.message ?? '') : undefined });
  if (at === home && a.metadata?.[HELPER]) { const e = entry(a); e.idle = Date.now(); if (event.outcome.kind === 'canceled') delete e.said; keep(); }   // stopped by hand: it is not done
  if (!promised(a.id)?.said || checking.has(a.id)) return report();   // somebody wrote to it while its check ran: that turn is told as any other
  await seal(paseo, a.id, event.turnId ?? promised(a.id)!.said!.turn, report);
}
export function began(agent: unknown) {
  const a = asAgent(agent), e = promised(a.id); worked.delete(a.id); if (e?.idle) { delete e.idle; keep(); }
  void wroteBegan(a).catch((x) => console.error('book:', x.message));
}
const seal = (paseo: ToolsPaseo, id: string, turn: string, report: () => Promise<void>) => once(id, async () => {
  let kid = await oneOf(paseo, id); const e = promised(id); if (!kid || !e?.said) return;
  const command = (kid.metadata?.[DONE] as Done | undefined)?.turn === turn ? '' : commandOf(home, projectAt(kid.cwd, home)); let word = '', red = false;
  if (command) {
    const mark = (on: true | null) => paseo.agents.ref(id).setMetadata?.({ [CHECKING]: on }).catch(() => { /* only a lead elsewhere reads it */ }), said = e.said;
    checking.add(id);
    try {
      await mark(true); const { c, commit } = await checkOf(kid, command); word = lineOf(c, commit); red = c.how === 'failed';
      kid = await oneOf(paseo, id); if (!kid || promised(id) !== e || e.said !== said) return;   // it is gone, or stopped by hand
      if (red && !e.back && !kid.archivedAt && !markOf(kid)) {
        const text = fromChat({ ...kid, title: 'The Bakery' }, `${word}\nYour lead has not heard that you are done. Mend it, commit, and call bakery_done again. If it fails again, your lead hears it.\nThe end of what it printed:\n${c.tail}`);
        e.back = true; delete e.said; keep();
        try { await paseo.agents.ref(id).send!(text, { activeTurnBehavior: 'queue' }); recordReport(id, turn); return; } catch { e.said = said; keep(); }   // then its lead hears it now
      }
    } finally { checking.delete(id); await mark(null); }
  }
  // A message that waits for it starts a new turn at once: it is not at its end.
  const more = await wanted(paseo, kid) || (!!command && !!kid.activeTurn), stays = !!kid.metadata?.[KEEP] || red, had = kid.metadata?.[DONE] as Done | undefined;
  if (had?.turn !== turn) {
    const [at, files] = await Promise.all([stand(kid.cwd), uncommitted(kid.cwd)]);
    wrote('done', { ...about(kid), said: e.said.text.split('\n').map((l) => l.trim()).find(Boolean), tree: treeOf(kid)?.path, ...at, open: files?.length });
    const line = [word, more ? 'Something still waits for it, so nothing was cleaned up.' : await tidyNow(paseo, kid, !stays, red)].filter(Boolean).join(' ');
    await paseo.agents.ref(id).setMetadata!({ [DONE]: { turn, text: e.said.text, line } satisfies Done });
  }
  await report();
  if (!more && !stays) await markClosed(paseo, id, e.lead);
  delete e.said; delete e.back; keep();
});

// ---- the chat is in the archive
const goneOf = (a: ToolAgent): Gone => ({ roots: rootsFor(a.cwd), tree: treeOf(a), closed: !!(markOf(a) || a.metadata?.[DONE]), title: a.title });
// closed: it said it is done, or its lead closed it. KEEP holds its folders only while the chat is open: the timer puts it away too, and then nobody came back for them. One that never said it may come back, so its folders stay.
export function goes(at: string, agent: unknown, paseo: () => ToolsPaseo | undefined, wait = 3000) {
  const a = asAgent(agent); if (at !== home || !made(a)) return;
  entry(a).gone = goneOf(a); keep();
  wrote('archived', { ...about(a), how: a.metadata?.[DONE] ? 'done' : markOf(a) ? 'closed by its lead' : 'archived' });
  setTimeout(() => { const p = paseo(); if (p) void finish(p, a.id).catch((e) => console.error('done:', e.message)); }, wait).unref();   // a moment for its program to end by itself
}
const finish = (paseo: ToolsPaseo, id: string) => once(id, async () => {
  const e = promised(id), g = e?.gone; if (!e || !g) return;
  const back = async () => { const now = await exists(paseo, id); if (!now || now.archivedAt) return false; delete e.gone; keep(); return true; };   // taken out of the archive meanwhile
  if (await back()) return;
  const news = await undoAll(id), n = await deps.sweep(id, g.roots, deps.engine()), undone = news.length; if (n) console.log('stopped', n, 'left by helper', id);
  let why = '', how: string | undefined;
  if (g.closed && g.tree) {
    const { path } = g.tree;
    if (existsSync(path)) {
      why = await staysFor(paseo, g.tree); if (!why) { const at = await deps.worksIn(path); why = at === null ? 'nobody could say who uses it' : at ? 'a program still works in it' : ''; }
      if (await back()) return;
      if (!why) {
        const r = await (paseo.workspaces as any).archive(g.tree.id).catch((x: Error) => ({ error: x.message }));
        if (existsSync(path)) why = String(r?.error || 'Paseo did not remove it').split('\n')[0]!.slice(0, 200);
      }
    }
    if (!existsSync(path)) await emptyTemp(path, true); else if (!await others(paseo, g.tree)) await emptyTemp(path, false);
    how = existsSync(path) ? 'tree stays' : 'tree removed';
    if (why && why !== e.told) news.push(`Its work tree stays: ${why}. It is ${path}.`);
  }
  if (n || undone || how) wrote('cleaned', { id, title: g.title ?? undefined, programs: n, undone: undone || undefined, how, why: why || undefined });
  if (news.length) { console.log('helper', id, news.join(' ')); if (e.lead) recordReport(id, 'gone', { to: e.lead, from: id, at: Date.now(), report: id + ':gone', text: fromChat({ id, title: g.title } as ToolAgent, news.join('\n')) }); }
  delete book[id]; keep();
});

// ---- once a minute, and at the start: what was promised and not done, and helpers that never said it
const worked = new Map<string, Map<string, number>>();
// Work is what is new since the last look, or has used the processor for some seconds. ponytail: a test that only waits for an answer from outside looks idle; heavy in front of it says that it is not.
async function atWork(e: Entry, id: string): Promise<boolean> {
  const { cpu, heavy } = await deps.left(id, rootsFor(e.cwd), deps.engine()), was = worked.get(id); worked.set(id, cpu); if (heavy || !was) return true;
  let s = 0; for (const [p, t] of cpu) { if (!was.has(p)) return true; s += t - was.get(p)!; }
  return s >= WORKED;
}
export async function tick(at: string, paseo: ToolsPaseo, first = false, now = Date.now()): Promise<void> {
  if (at !== home) return;
  // A helper from before this record, or one the engine was stopped under: it is quiet from now on.
  if (first) { for (const a of await agentsOf(paseo)) if (a.metadata?.[HELPER] && !a.archivedAt && !a.activeTurn && !awayOf(a.id)) entry(a).idle ??= now; keep(); }
  await Promise.all(Object.keys(book).map(async (id) => {
    try {
      if (doing.has(id)) return; const a = await exists(paseo, id), e = promised(id); if (!e || doing.has(id)) return;
      if (!e.gone && (!a || a.archivedAt)) { e.gone = a ? goneOf(a) : { roots: rootsFor(e.cwd), tree: null, closed: false, title: null }; keep(); }
      if (e.gone) return await finish(paseo, id);
      // An engine that was stopped under a chat may call it running for ever. Its turn is what counts then.
      if (a!.activeTurn || a!.status === 'initializing') return;
      if (e.said) { if (a!.status !== 'running' || e.said.at < since) await seal(paseo, id, e.said.turn, () => helperEnded(at, paseo, { agent: a, turnId: e.said!.turn, outcome: { kind: 'completed' } })); return; }
      if (!e.idle || now - e.idle < QUIET || await wanted(paseo, a!) || await atWork(e, id)) return;
      const n = await deps.sweep(id, rootsFor(e.cwd), deps.engine(), 5000, true); if (n) console.log('stopped', n, 'left by quiet helper', id);
      delete e.idle; worked.delete(id); keep();
    } catch (x) { console.error('done:', (x as Error).message); }
  }));
}
