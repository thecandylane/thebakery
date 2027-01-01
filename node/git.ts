// Real git for the node host (Bun, no DOM). Every call runs the system `git -C <root> ...` with an argument array, never a shell.
// `root` is the repo top level, always a path the app saved itself (for clone and init: the folder the owner picked to create the project in). Failures throw Error(text); the host turns that into {ok:false,error}.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync, chmodSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, sep } from 'node:path';
import * as trash from './trash.ts';

const CAP = 8 * 1024 * 1024;
const TIMEOUT = 20000, PUSH_TIMEOUT = 120000;

type Staged = 'M' | 'A' | 'D' | 'R' | '';
type Unstaged = 'M' | 'D' | '?' | '';
export type GitFile = { path: string; staged: Staged; unstaged: Unstaged };
export type GitStatus = { branch: string; upstream: string | null; ahead: number; behind: number; behindMain: number; initial: boolean; files: GitFile[] }; // behindMain: commits of main, here or as origin last told, that are not in it; initial: no commit yet
export type Hunk = { id: string; header: string; lines: { k: ' ' | '+' | '-'; t: string }[]; plus: number; minus: number };
type RawHunk = { id: string; header: string; lines: string[]; plus: number; minus: number };

type Opts = { input?: Buffer | string; ms?: number; env?: Record<string, string>; ok?: number[] };
type Out = { code: number; out: Buffer; err: string };

// The last non-empty line of git's own words: what the owner reads when something fails.
const lastLine = (s: string, skipHints = false) => s.split('\n').map((l) => l.trim()).filter((l) => l && !(skipHints && l.startsWith('hint:'))).at(-1) ?? '';

// git's own per-repo variables (`git rev-parse --local-env-vars`): one inherited from whoever started the app (a hook sets
// GIT_INDEX_FILE, GIT_DIR) would point every command at that repo instead of `root`.
export const LOCAL_ENV = ['GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_CONFIG', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_OBJECT_DIRECTORY', 'GIT_DIR',
  'GIT_WORK_TREE', 'GIT_IMPLICIT_WORK_TREE', 'GIT_GRAFT_FILE', 'GIT_INDEX_FILE', 'GIT_NO_REPLACE_OBJECTS', 'GIT_REPLACE_REF_BASE', 'GIT_PREFIX', 'GIT_SHALLOW_FILE', 'GIT_COMMON_DIR'];

function run(root: string, args: string[], o: Opts = {}): Promise<Out> {
  return new Promise((resolve, reject) => {
    const env: Record<string, string | undefined> = { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C', GIT_LITERAL_PATHSPECS: '1' };
    for (const k of LOCAL_ENV) delete env[k];
    Object.assign(env, o.env);   // one given on purpose stays (a scratch index of desk/turns.ts)
    // detached: its own session with no terminal, so ssh cannot stop on a passphrase or host-key question; a timeout kills the group
    // core.fsmonitor off: an agent can plant a nested repo whose own config names a command, and our status must never run it
    const p = spawn('git', ['-C', root, '-c', 'core.fsmonitor=false', ...args], { env, stdio: ['pipe', 'pipe', 'pipe'], detached: true });
    const kill = () => { try { process.kill(-p.pid!, 'SIGKILL'); } catch { p.kill('SIGKILL'); } };
    const out: Buffer[] = [], err: Buffer[] = [];
    let size = 0, done = false;
    const end = (f: () => void) => { if (done) return; done = true; clearTimeout(timer); f(); };
    const timer = setTimeout(() => { kill(); end(() => reject(new Error('git timed out'))); }, o.ms ?? TIMEOUT);
    const take = (list: Buffer[]) => (c: Buffer) => {
      size += c.length;
      if (size > CAP) { kill(); end(() => reject(new Error('git output too large'))); return; }
      list.push(c);
    };
    p.stdout.on('data', take(out));
    p.stderr.on('data', take(err));
    p.stdin.on('error', () => { /* git exited before reading its input */ });
    p.on('error', (e) => end(() => reject(new Error('cannot run git: ' + e.message))));
    p.on('close', (code) => end(() => resolve({ code: code ?? -1, out: Buffer.concat(out), err: Buffer.concat(err).toString('utf8') })));
    p.stdin.end(o.input);
  });
}

export async function git(root: string, args: string[], o: Opts = {}): Promise<Out> {
  const r = await run(root, args, o);
  if (!(o.ok ?? [0]).includes(r.code)) throw new Error(lastLine(r.err) || lastLine(r.out.toString('utf8')) || `git ${args[0]} failed (${r.code})`);
  return r;
}

const str = (v: unknown, what: string): string => { if (typeof v !== 'string' || !v) throw new Error('bad ' + what); return v; };

// A path inside the work tree, as git prints it: relative, no "..", never inside .git.
function rel(v: unknown): string {
  const f = str(v, 'path');
  if (f.includes('\0') || isAbsolute(f) || f.split('/').some((s) => s === '..' || s.toLowerCase() === '.git')) throw new Error('bad path');
  return f;
}
// The file's folder must really sit inside the work tree (no symlinked folder leading out).
function inside(root: string, file: string) {
  const top = realpathSync(root);
  let dir = dirname(join(root, file));
  while (!existsSync(dir)) dir = dirname(dir);
  const real = realpathSync(dir);
  if (real !== top && !real.startsWith(top + sep)) throw new Error('bad path');
}

// ---- status ----------------------------------------------------------------------------------------------------
const stagedOf = (c: string): Staged => (c === 'M' || c === 'T' ? 'M' : c === 'A' || c === 'C' ? 'A' : c === 'D' ? 'D' : c === 'R' ? 'R' : '');
const unstagedOf = (c: string): Unstaged => (c === 'D' ? 'D' : c === '.' ? '' : 'M'); // type change and intent-to-add read as a change
const rest = (s: string, n: number) => s.split(' ').slice(n).join(' '); // the path is everything after n fields

export async function status(root: string): Promise<GitStatus> {
  const env = { GIT_OPTIONAL_LOCKS: '0' };
  const [{ out }, lacks] = await Promise.all([git(root, ['status', '--porcelain=v2', '--branch', '--untracked-files=all', '--ignore-submodules=all', '-z'], { env }),   // a nested repo's own config never runs
    run(root, ['rev-list', '--count', '--ignore-missing', 'refs/heads/main', 'refs/remotes/origin/main', '--not', 'HEAD'], { env }).catch(() => null)]);
  const parts = out.toString('utf8').split('\0');
  const s: GitStatus = { branch: '', upstream: null, ahead: 0, behind: 0, behindMain: lacks?.code === 0 ? Number(lacks.out) || 0 : 0, initial: false, files: [] };
  for (let i = 0; i < parts.length; i++) {
    const l = parts[i];
    if (!l) continue;
    if (l.startsWith('# branch.head ')) s.branch = l.slice(14);
    else if (l === '# branch.oid (initial)') s.initial = true;
    else if (l.startsWith('# branch.upstream ')) s.upstream = l.slice(18);
    else if (l.startsWith('# branch.ab ')) { const m = /\+(\d+) -(\d+)/.exec(l); if (m) { s.ahead = +m[1]; s.behind = +m[2]; } }
    else if (l.startsWith('1 ')) s.files.push({ path: rest(l, 8), staged: stagedOf(l[2]), unstaged: unstagedOf(l[3]) });
    else if (l.startsWith('2 ')) { s.files.push({ path: rest(l, 9), staged: stagedOf(l[2]), unstaged: unstagedOf(l[3]) }); i++; } // the next part is the old name
    else if (l.startsWith('u ')) s.files.push({ path: rest(l, 10), staged: 'M', unstaged: 'M' });
    else if (l.startsWith('? ')) s.files.push({ path: l.slice(2), staged: '', unstaged: '?' });
  }
  return s;
}

// ---- files -----------------------------------------------------------------------------------------------------
// Every path of the work tree the owner can open: tracked, and untracked but not ignored (git's own rules). ponytail: a repo whose
// list is over the 8 MB output cap fails with 'git output too large'; page it only if a real project hits that.
const MAX_FILES = 20000;
export async function files(root: string): Promise<string[]> {
  const { out } = await git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { env: { GIT_OPTIONAL_LOCKS: '0' } });
  return [...new Set(out.toString('utf8').split('\0').filter(Boolean))].sort().slice(0, MAX_FILES);
}

// ---- diff ------------------------------------------------------------------------------------------------------
// Parsed as latin1, so every byte survives the trip back into a patch; only what the client sees is decoded as UTF-8.
function parseDiff(raw: string): { head: string[]; hunks: RawHunk[] } {
  const lines = raw.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const head: string[] = [], hunks: RawHunk[] = [];
  let cur: RawHunk | null = null;
  for (const l of lines) {
    if (l.startsWith('@@')) { cur = { id: '', header: l, lines: [], plus: 0, minus: 0 }; hunks.push(cur); }
    else if (!cur) head.push(l);
    else { cur.lines.push(l); if (l[0] === '+') cur.plus++; else if (l[0] === '-') cur.minus++; }
  }
  for (const h of hunks) h.id = createHash('sha1').update(h.header + '\n' + h.lines.join('\n')).digest('hex');
  return { head, hunks };
}

// --no-textconv: a textconv driver's text cannot be applied back, so neither a kept hunk nor a saved undo could use it
const DIFF = ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '--ignore-submodules=all', '-U3', '--src-prefix=a/', '--dst-prefix=b/'];
// --whitespace=nowarn: a user's apply.whitespace=fix would rewrite the bytes of every kept hunk and every restore
const APPLY = ['apply', '--recount', '--whitespace=nowarn'];
const tracked = async (root: string, file: string) => (await git(root, ['ls-files', '--', file])).out.length > 0;

async function load(root: string, file: string, staged: boolean) {
  let raw: Buffer;
  if (!staged && !(await tracked(root, file))) raw = (await git(root, ['diff', '--no-index', '--no-color', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/', '--', '/dev/null', file], { ok: [0, 1] })).out;
  else raw = (await git(root, [...DIFF, ...(staged ? ['--cached'] : []), '--', file])).out;
  return parseDiff(raw.toString('latin1'));
}
const utf8 = (s: string) => Buffer.from(s, 'latin1').toString('utf8');
const patchOf = (head: string[], h: RawHunk) => Buffer.from(head.join('\n') + '\n' + h.header + '\n' + h.lines.join('\n') + '\n', 'latin1');

export async function diff(root: string, file: unknown, staged: unknown): Promise<{ hunks: Hunk[] }> {
  const { hunks } = await load(root, rel(file), staged === true);
  return { hunks: hunks.map((h) => ({ id: h.id, header: utf8(h.header), plus: h.plus, minus: h.minus,
    lines: h.lines.filter((l) => l[0] !== '\\').map((l) => ({ k: (l[0] ?? ' ') as ' ' | '+' | '-', t: utf8(l.slice(1)) })) })) }; // "" is a blank context line (diff.suppressBlankEmpty)
}

async function hunkPatch(root: string, file: string, staged: boolean, id: string) {
  const { head, hunks } = await load(root, file, staged);
  const h = hunks.find((x) => x.id === id);
  if (!h) throw new Error('that change moved: refresh and try again');
  return patchOf(head, h);
}

// ---- stage, unstage --------------------------------------------------------------------------------------------
export async function stage(root: string, file: unknown, hunkId?: unknown) {
  const f = rel(file);
  if (hunkId == null) await git(root, ['add', '--', f]);
  else await git(root, [...APPLY, '--cached', '-'], { input: await hunkPatch(root, f, false, str(hunkId, 'hunk')) });
  return null;
}

export async function unstage(root: string, file: unknown, hunkId?: unknown) {
  const f = rel(file);
  if (hunkId != null) await git(root, [...APPLY, '--cached', '-R', '-'], { input: await hunkPatch(root, f, true, str(hunkId, 'hunk')) });
  else if ((await run(root, ['rev-parse', '--verify', '-q', 'HEAD'])).code === 0) await git(root, ['restore', '--staged', '--', f]);
  else await git(root, ['rm', '--cached', '-q', '--', f]); // no commit yet: nothing to restore from
  return null;
}

// ---- discard, restore ------------------------------------------------------------------------------------------
// What is thrown away is saved first, in the repo's own git dir (a worktree's .git is a file, so ask git where it is).
let seq = 0;
const TOKEN = /^[\w.-]+\.(patch|blob)$/;
async function undoDir(root: string) {
  const dir = join((await git(root, ['rev-parse', '--absolute-git-dir'])).out.toString('utf8').trim(), 'bakery', 'undo');
  mkdirSync(dir, { recursive: true });
  return dir;
}
const token = (ext: string) => `${Date.now()}-${seq++}.${ext}`;

export async function discard(root: string, file: unknown, hunkId?: unknown): Promise<{ undo: string }> {
  const f = rel(file);
  inside(root, f);
  const dir = await undoDir(root);
  if (!(await tracked(root, f))) { // untracked: keep its bytes (and mode) under the token, then remove it
    const full = join(root, f), st = lstatSync(full);
    if (!st.isFile()) throw new Error('not a regular file');
    const name = token('blob');
    writeFileSync(join(dir, name), Buffer.concat([Buffer.from(`${f}\0${(st.mode & 0o777).toString(8)}\0`), readFileSync(full)]));
    rmSync(full);
    return { undo: name };
  }
  let patch: Buffer;
  if (hunkId != null) patch = await hunkPatch(root, f, false, str(hunkId, 'hunk'));
  else patch = (await git(root, [...DIFF, '--binary', '--', f])).out;
  if (!patch.length) throw new Error('nothing to discard');
  const name = token('patch');
  writeFileSync(join(dir, name), patch);
  try {
    if (hunkId != null) await git(root, [...APPLY, '-R', '-'], { input: patch });
    else await git(root, ['restore', '--worktree', '--', f]);
  } catch (e) { rmSync(join(dir, name), { force: true }); throw e; }
  return { undo: name };
}

export async function restore(root: string, tok: unknown) {
  const name = str(tok, 'token');
  if (!TOKEN.test(name)) throw new Error('bad token');
  const file = join(await undoDir(root), name);
  if (!existsSync(file)) throw new Error('nothing to restore');
  const bytes = readFileSync(file);
  if (name.endsWith('.patch')) await git(root, [...APPLY, '-'], { input: bytes });
  else {
    const a = bytes.indexOf(0), b = bytes.indexOf(0, a + 1);
    const f = rel(bytes.subarray(0, a).toString('utf8')), full = join(root, f);
    inside(root, f);
    if (existsSync(full)) throw new Error('that file exists again');
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, bytes.subarray(b + 1));
    chmodSync(full, parseInt(bytes.subarray(a + 1, b).toString(), 8) || 0o644);
  }
  rmSync(file, { force: true });
  return null;
}

// ---- commit, push, fetch ---------------------------------------------------------------------------------------
export async function commit(root: string, message: unknown): Promise<string> {
  if (typeof message !== 'string' || !message.trim()) throw new Error('write a message first');
  if ((await run(root, ['diff', '--cached', '--quiet'])).code === 0) throw new Error('nothing is kept yet');
  await git(root, ['commit', '-m', message]); // hooks run: --no-verify is never used
  return (await git(root, ['rev-parse', '--short', 'HEAD'])).out.toString('utf8').trim();
}

export async function push(root: string): Promise<{ ok: boolean; out: string }> {
  const hasUpstream = (await run(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])).code === 0;
  const r = await run(root, hasUpstream ? ['push'] : ['push', '-u', 'origin', 'HEAD'], { ms: PUSH_TIMEOUT });
  return r.code === 0 ? { ok: true, out: lastLine(r.err) } : { ok: false, out: lastLine(r.err, true) || `push failed (${r.code})` };
}

export async function fetch(root: string) {
  // never into submodules: a fenced program can put a repo of its own in the index, and a .gitmodules of the work tree beats any config, so only the flag holds
  await git(root, ['fetch', '--prune', '--no-recurse-submodules']);
  return null;
}

// The top level of the work tree that holds `dir`, or an error when it is not inside one.
export async function toplevel(dir: string): Promise<string> {
  return (await git(dir, ['rev-parse', '--show-toplevel'])).out.toString('utf8').replace(/\n$/, '');
}

// ---- projects and spaces: clone, init, and a project's worktrees (a space is a worktree; git is the truth, nothing is stored) -----
export type Worktree = { path: string; branch: string; main: boolean };   // main: the one at root, the project's own folder (listed first); branch '' = detached
const NAME = /^[A-Za-z0-9][\w.-]{0,62}$/;   // a folder or a branch the owner names: no slash, no leading dot or dash
const nameOf = (v: unknown, what: string): string => { const n = str(v, what).trim(); if (!NAME.test(n) || n.endsWith('.git') || n.endsWith('.lock')) throw new Error(`bad ${what}`); return n; };

// main is the folder the project was added from, not git's first entry: a project added from a linked worktree must never offer its own folder for removal.
// A work tree git lists is one only when its .git leads back: a file "gitdir: <common>/worktrees/<id>" whose commondir is <common>. An entry made by hand
// in a fence can name a folder whose .git leads to a config made in there too, and git run in that folder starts what it names (a filter, fsmonitor).
export function trueTree(common: string, path: string): boolean {
  try {
    const g = /^gitdir: (.+)$/m.exec(readFileSync(join(path, '.git'), 'utf8'))?.[1]?.trim(); if (!g) return false;
    const d = realpathSync(isAbsolute(g) ? g : join(path, g)), c = readFileSync(join(d, 'commondir'), 'utf8').trim();
    return dirname(d) === join(common, 'worktrees') && realpathSync(isAbsolute(c) ? c : join(d, c)) === common;
  } catch { return false; }
}

export async function worktrees(root: string): Promise<Worktree[]> {
  const { out } = await git(root, ['worktree', 'list', '--porcelain', '-z'], { env: { GIT_OPTIONAL_LOCKS: '0' } });
  const common = realpathSync((await git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir'])).out.toString('utf8').trim());
  const top = realpathSync(root), list: Worktree[] = [];
  let cur: Worktree | null = null, bare = false;
  for (const l of [...out.toString('utf8').split('\0'), '']) {
    if (l.startsWith('worktree ')) { cur = { path: l.slice(9), branch: '', main: false }; bare = false; }
    else if (cur && l.startsWith('branch ')) cur.branch = l.slice(7).replace(/^refs\/heads\//, '');
    else if (cur && l === 'bare') bare = true;
    else if (cur && l === '') {   // a pruned folder is not a space
      if (!bare && existsSync(cur.path)) { const at = realpathSync(cur.path); cur.main = at === top; if (cur.main || at === dirname(common) || trueTree(common, at)) list.push(cur); }
      cur = null;
    }
  }
  return list.sort((a, b) => +b.main - +a.main);
}

// The local branches, the checked-out one first: what a new space can start from.
export async function branches(root: string): Promise<string[]> {
  const all = (await git(root, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'])).out.toString('utf8').split('\n').filter(Boolean);
  const now = (await run(root, ['symbolic-ref', '-q', '--short', 'HEAD'])).out.toString('utf8').trim();
  return [...new Set([...(now ? [now] : []), ...all.sort()])].filter((b) => all.includes(b));
}

// The new space's folder: <repo parent>/<repo name>-spaces/<name>, on a new branch of the same name.
export async function worktreeAdd(root: string, name: unknown, base?: unknown): Promise<{ path: string }> {
  const n = nameOf(name, 'name');
  await git(root, ['check-ref-format', '--branch', n]);
  const from = base == null || base === '' ? 'HEAD' : str(base, 'branch');
  if (from.startsWith('-') || (await run(root, ['rev-parse', '--verify', '-q', `${from}^{commit}`])).code !== 0) throw new Error(from === 'HEAD' ? 'commit something first' : 'unknown branch');
  const top = realpathSync(root), dir = join(dirname(top), `${basename(top)}-spaces`, n);
  if (existsSync(dir)) throw new Error(`${n} already exists there`);
  mkdirSync(dirname(dir), { recursive: true });
  await git(root, ['worktree', 'add', '-q', '-b', n, '--', dir, from]);
  return { path: realpathSync(dir) };
}

// Refused for the repo itself, and for a space with changes unless force is true. Its changes go to the Trash first (trash.ts): when they
// could not all be kept, the space stays and the error says why. What git ignores (node_modules/) is not kept.
export async function worktreeRemove(root: string, path: unknown, force?: unknown): Promise<{ trash: string } | null> {
  const want = realpathSync(str(path, 'space'));
  const w = (await worktrees(root)).find((x) => realpathSync(x.path) === want);
  if (!w) throw new Error('not a space of this project');
  if (w.main) throw new Error('the project itself is not a space');
  const dirty = (await status(w.path)).files.length > 0;
  if (force !== true && dirty) throw new Error('has changes');
  await trash.list(root).catch(() => []);   // what is past its 30 days goes
  const kept = dirty ? await trash.keep(root, w.path, w.branch).catch((e) => { throw new Error(`Its changes could not be kept, so it stays: ${e instanceof Error ? e.message : e}`); }) : '';
  try { await git(root, ['worktree', 'remove', ...(force === true ? ['--force'] : []), '--', w.path]); } catch (e) { if (kept) await trash.empty(root, kept).catch(() => {}); throw e; }
  return kept ? { trash: kept } : null;
}

// http, https, ssh and git only (or scp-style user@host:path): never ext:: or fd:: helpers, never a local path, never an option.
export const REMOTE = /^(?:(?:https?|ssh|git):\/\/[^\s\/@:-]|\w[\w.-]*@[A-Za-z0-9][\w.-]*:)[^\s]*$/i;   // a host never starts with a dash (git refuses it too)
const CLONE_TIMEOUT = 600000;   // ponytail: a fixed 10 minutes with no progress; stream progress if a real clone needs longer
// `parent` is the folder it lands in (a folder the owner picked); the project folder is named after the URL unless name says otherwise. Returns its path.
export async function clone(parent: string, url: unknown, name?: unknown): Promise<string> {
  const u = str(url, 'URL').trim();
  if (!REMOTE.test(u) || u.includes('\0')) throw new Error('use an http, https, ssh or git URL');
  const n = nameOf(name ?? u.replace(/[\/:]+$/, '').split(/[\/:]/).pop()!.replace(/\.git$/, ''), 'name');
  const dest = join(parent, n);
  if (existsSync(dest)) throw new Error(`${n} already exists there`);
  try { await git(parent, ['-c', 'protocol.ext.allow=never', '-c', 'protocol.fd.allow=never', 'clone', '-q', '--', u, n], { ms: CLONE_TIMEOUT }); }
  catch (e) { rmSync(dest, { recursive: true, force: true }); throw e; }   // a timed-out clone is killed before git can tidy up; the folder was not there before it
  return realpathSync(dest);
}

// A new empty repository on main, in a new folder of that name under `parent`. Returns its path.
export async function init(parent: string, name: unknown): Promise<string> {
  const n = nameOf(name, 'name'), dest = join(parent, n);
  if (existsSync(dest)) throw new Error(`${n} already exists there`);
  await git(parent, ['init', '-q', '-b', 'main', '--', n]);
  return realpathSync(dest);
}

// ---- dispatch --------------------------------------------------------------------------------------------------
const OPS: Record<string, (root: string, a: unknown[]) => Promise<unknown>> = {
  status: (r) => status(r), diff: (r, a) => diff(r, a[0], a[1]), stage: (r, a) => stage(r, a[0], a[1]), unstage: (r, a) => unstage(r, a[0], a[1]),
  discard: (r, a) => discard(r, a[0], a[1]), restore: (r, a) => restore(r, a[0]), commit: (r, a) => commit(r, a[0]), push: (r) => push(r),
  fetch: (r) => fetch(r), toplevel: (r) => toplevel(r), files: (r) => files(r),
  worktrees: (r) => worktrees(r), branches: (r) => branches(r), worktreeAdd: (r, a) => worktreeAdd(r, a[0], a[1]), worktreeRemove: (r, a) => worktreeRemove(r, a[0], a[1]),
  clone: (r, a) => clone(r, a[0], a[1]), init: (r, a) => init(r, a[0]),
  trash: (r) => trash.list(r), trashBack: (r, a) => trash.bringBack(r, a[0]), trashEmpty: (r, a) => trash.empty(r, a[0] ?? undefined), ignored: (r) => trash.ignoredIn(r),
};
const READ = new Set(['status', 'diff', 'toplevel', 'files', 'worktrees', 'branches', 'ignored']);
const queues = new Map<string, Promise<unknown>>();

// One writer at a time per repo (git's own index lock would refuse the second); reads never wait. The network (fetch, push) has a
// queue of its own, so a slow remote never holds up Keep, Undo or Commit.
export function gitOp(op: unknown, root: unknown, args: unknown): Promise<unknown> {
  const fn = typeof op === 'string' && Object.hasOwn(OPS, op) ? OPS[op] : null;
  if (!fn) return Promise.reject(new Error('unknown git op'));
  if (typeof root !== 'string' || !isAbsolute(root) || !isDir(root)) return Promise.reject(new Error('bad folder'));
  const a = Array.isArray(args) ? args : [];
  if (READ.has(op as string)) return fn(root, a);
  const key = op === 'fetch' || op === 'push' || op === 'clone' ? root + '\0net' : root;
  const next = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(() => fn(root, a));
  queues.set(key, next);
  next.catch(() => {}).then(() => { if (queues.get(key) === next) queues.delete(key); });
  return next;
}
const isDir = (p: string) => { try { return statSync(p).isDirectory(); } catch { return false; } };

// Which repository a folder is of. The engine's plugin goes by it too, and that is copied without this folder: so it lives there.
export { originKey, repository } from '../desk/engine/server/repo.ts';
export type { Repository } from '../desk/engine/server/repo.ts';
