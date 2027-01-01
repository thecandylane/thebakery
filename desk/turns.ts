// What a turn changed in its folder beside what the edit tools showed: the files any command changed, and the commits it made. Git only, on the folder's own machine,
// at the start of a turn (a message sent here, or a list that shows the agent at work) and at its end. Nothing while a chat is idle, nothing for a folder without git.
// This Mac: a tree of the whole folder (untracked files too, ignored ones not) from an index of the desk's own, so git's own index is never touched,
// written to an object store of the desk's own that reads the repo's beside it, so nothing lands in the repo's .git. What no kept turn needs leaves the store.
// A file named like a secret, or over 50 MB, stays out of both: whether it changed is told by its name only.
// Another machine: what its engine tells of the folder's changes and commits, and the text of each file that had changes at the start.
// A file named like a secret is told by its name only: no counts, no diff. Another agent at work in the same folder, or a workflow run that wrote there meanwhile, makes it "this folder", not "this agent".
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, readFile, readlink, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from '../node/git.ts';
import { ask, chatOf, readFile as readThere } from './paseo-link.ts';

export const SECRET = /(?:^|\/)(?:\.env(?:\.[^/]*)?|[^/]*\.(?:pem|key|p12|pfx|keystore|jks)|(?:[^/]*-)?auth\.json|[^/]*credentials[^/]*|[^/]*secrets?(?:\.[^/]*)?|id_(?:rsa|dsa|ecdsa|ed25519)|\.netrc|\.npmrc|\.pypirc|[^/]*kubeconfig[^/]*|oauth_creds[^/]*)$/i;
export interface TurnFile { path: string; plus: number; minus: number; bin?: true; secret?: true; vs?: string }   // vs: another machine's diff is against that commit, not the turn's start
export interface TurnCommit { sha: string; short: string; subject: string; files: TurnFile[] }
export interface Changes { files: TurnFile[]; commits: TurnCommit[] }
export interface Turn extends Changes { k: string; epoch: string; after: number; host: string; root: string; shared: boolean; a: string; b: string }   // after: the chat's last seq at its end; a, b: this Mac's trees

const MAX_DIFF = 400_000, MAX_FILES = 300, MAX_COMMITS = 100, KEEP = 40, BIG = 50 * 1024 * 1024;
const out = (r: { out: Buffer }): string => r.out.toString('utf8').trim();
const fileOf = (path: string, plus: unknown, minus: unknown): TurnFile =>
  SECRET.test(path) ? { path, plus: 0, minus: 0, secret: true } : plus === '-' || minus === '-' ? { path, plus: 0, minus: 0, bin: true } : { path, plus: Number(plus) || 0, minus: Number(minus) || 0 };
export const counts = (diff: string): { plus: number; minus: number } => {
  let plus = 0, minus = 0, inHunk = false;
  for (const l of diff.split('\n')) { if (l.startsWith('@@')) inHunk = true; else if (inHunk && l[0] === '+') plus++; else if (inHunk && l[0] === '-') minus++; }
  return { plus, minus };
};
const relTo = (root: string, f: string): string => (f.startsWith(`${root}/`) ? f.slice(root.length + 1) : f.startsWith('/') ? '' : f.replace(/^\.\//, ''));

// ---- this Mac ----------------------------------------------------------------------------------------------------
export interface Here { root: string; head: string; tree: string; env: Record<string, string>; aside: Record<string, string> }   // aside: a mark of each file left out, kept in memory only
const queue = new Map<string, Promise<unknown>>();   // one at a time in a folder: its shots share an index and a store
function one<T>(key: string, f: () => Promise<T>): Promise<T> { const p = (queue.get(key) ?? Promise.resolve()).then(f, f); queue.set(key, p.catch(() => undefined)); return p; }
const keyOf = (root: string): string => createHash('sha1').update(root).digest('hex').slice(0, 16);
const hash = (b: Buffer | string): string => createHash('sha256').update(b).digest('hex');
interface Store { dir: string; env: Record<string, string> }
const stores = new Map<string, Promise<Store>>();
// A bare repo of the desk's own a repo: its objects take what a shot writes, the repo's are read beside them; refs/turn/<agent>/<turn>/<a|b> hold what a turn needs.
function storeOf(root: string, dir: string): Promise<Store> {
  const key = `${dir}\0${root}`;
  let p = stores.get(key);
  if (!p) {
    p = (async () => {
      const at = join(dir, 'store', keyOf(root)), objects = out(await git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'objects']));
      if (!existsSync(join(at, 'HEAD'))) { await mkdir(at, { recursive: true, mode: 0o700 }); await git(at, ['init', '-q', '--bare', '--template=']); }
      await mkdir(join(at, 'objects', 'info'), { recursive: true });
      await writeFile(join(at, 'objects', 'info', 'alternates'), `${objects}\n`);
      const st: Store = { dir: at, env: { GIT_OBJECT_DIRECTORY: join(at, 'objects'), GIT_ALTERNATE_OBJECT_DIRECTORIES: objects } };
      // a desk that stopped in a turn, or turns since let go: what no list keeps goes
      const refs = out(await git(at, [`--git-dir=${at}`, 'for-each-ref', '--format=%(refname)', 'refs/turn/'])).split('\n').filter(Boolean), lists = new Map<string, Promise<Set<string>>>();
      const listed = (id: string) => { let l = lists.get(id); if (!l) { l = readFile(join(dir, `${id}.json`), 'utf8').then((x) => new Set((JSON.parse(x) as Turn[]).filter((t) => !t.host && t.root === root).map((t) => t.k)), () => new Set<string>()); lists.set(id, l); } return l; };
      const stale: string[] = [];
      for (const r of refs) { const [, , id = '', k = ''] = r.split('/'); if (!(await listed(id)).has(k)) stale.push(r); }
      await drop(st, stale);
      return st;
    })();
    p.catch(() => stores.delete(key));
    stores.set(key, p);
  }
  return p;
}
async function drop(st: Store, refs: string[]): Promise<void> {
  if (!refs.length) return;
  await git(st.dir, [`--git-dir=${st.dir}`, 'update-ref', '--stdin'], { input: refs.map((r) => `delete ${r}\n`).join('') });
  await git(st.dir, [`--git-dir=${st.dir}`, 'prune', '--expire=now'], { ms: 120000 }).catch(() => { /* next time */ });
}
// A turn's trees are let go: its refs, then each object only they held.
const unpin = (root: string, refs: string[]): Promise<void> => (root && refs.length && DIR ? one(root, async () => drop(await storeOf(root, DIR), refs.map((r) => `refs/turn/${r}`))) : Promise.resolve());
// What stays out of the tree: each file named like a secret, each over BIG, among those that differ from HEAD. A mark tells whether it changed: a secret's hash, a big one's size and time.
async function asideOf(root: string, env: Record<string, string>): Promise<Record<string, string>> {
  const r = await git(root, ['ls-files', '-z', '-m', '-o', '--exclude-standard'], { env }), aside: Record<string, string> = {};
  for (const path of new Set(r.out.toString('utf8').split('\0').filter(Boolean))) {
    const secret = SECRET.test(path), f = join(root, path), s = await lstat(f).catch(() => null);
    if (!s) { if (secret) aside[path] = 'gone'; continue; }
    if (s.isSymbolicLink()) { if (secret) aside[path] = `l${hash(await readlink(f).catch(() => ''))}`; continue; }
    if (!s.isFile()) continue;
    if (s.size > BIG) aside[path] = `big ${s.size} ${s.mtimeMs} ${s.ino}`;
    else if (secret) aside[path] = await readFile(f).then(hash, () => `? ${s.size} ${s.mtimeMs} ${s.ino}`);
  }
  return aside;
}
export async function shotHere(cwd: string, dir: string, pin = ''): Promise<Here | null> {
  const r = await git(cwd, ['rev-parse', '--show-toplevel'], { ok: [0, 128] }).catch(() => null), root = r && !r.code ? out(r) : '';
  if (!root) return null;
  return one(root, async () => {
    const index = join(dir, 'index', `${keyOf(root)}.index`), st = await storeOf(root, dir), env = { ...st.env, GIT_INDEX_FILE: index, GIT_OPTIONAL_LOCKS: '0' };
    if (!existsSync(index)) {   // git's own stat cache spares hashing every file the first time
      await mkdir(join(dir, 'index'), { recursive: true, mode: 0o700 });
      await copyFile(out(await git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'index'])), index).catch(() => { /* a repo with no index yet */ });
    }
    const head = out(await git(root, ['rev-parse', '-q', '--verify', 'HEAD^{commit}'], { ok: [0, 1], env }));
    await git(root, ['read-tree', ...(head ? ['-i', '-m', head] : ['--empty'])], { env });   // what is tracked now; a file that is the same keeps its stat. -i: the files need not match this index, or a commit since the last look fails it
    const aside = await asideOf(root, env), specs = ['.', ...Object.keys(aside).map((p) => `:(exclude,literal)${p}`)].join('\0');
    await git(root, ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', 'add', '-A', '--ignore-errors', '--pathspec-from-file=-', '--pathspec-file-nul'],
      { env: { ...env, GIT_LITERAL_PATHSPECS: '0' }, input: specs, ok: [0, 1], ms: 60000 });
    const tree = out(await git(root, ['write-tree'], { env }));
    if (pin) await git(st.dir, [`--git-dir=${st.dir}`, 'update-ref', `refs/turn/${pin}`, tree]);
    return { root, head, tree, env: st.env, aside };
  });
}
async function numstat(root: string, args: string[], env: Record<string, string>): Promise<TurnFile[]> {
  return (await git(root, ['diff-tree', '-r', '-z', '--numstat', '--no-renames', '--no-commit-id', ...args], { env })).out.toString('utf8').split('\0')
    .flatMap((p) => { const m = /^(\d+|-)\t(\d+|-)\t([\s\S]+)$/.exec(p.replace(/^\n/, '')); return m ? [fileOf(m[3]!, m[1], m[2])] : []; });
}
const byPath = (x: TurnFile, y: TurnFile): number => (x.path < y.path ? -1 : x.path > y.path ? 1 : 0);
export async function changedHere(a: Here, b: Here, edited: Set<string>): Promise<Changes> {
  const commits: TurnCommit[] = [], env = b.env;
  if (b.head && b.head !== a.head) {
    const shas = out(await git(b.root, ['rev-list', `--max-count=${MAX_COMMITS}`, b.head, ...(a.head ? [`^${a.head}`] : [])], { env })).split('\n').filter(Boolean).reverse();
    for (const sha of shas) {
      const [short = '', subject = ''] = out(await git(b.root, ['show', '-s', '--format=%h%x00%s', sha], { env })).split('\0'), parent = out(await git(b.root, ['rev-parse', '-q', '--verify', `${sha}^1`], { ok: [0, 1], env }));
      commits.push({ sha, short, subject, files: (await numstat(b.root, parent ? [parent, sha] : ['--root', sha], env)).slice(0, MAX_FILES) });
    }
  }
  // a file this turn changed and then put in one of its commits is told there; one it changed again after is told here too
  const left = b.head ? new Set((await git(b.root, ['diff-tree', '-r', '-z', '--name-only', '--no-renames', b.head, b.tree], { env })).out.toString('utf8').split('\0').filter(Boolean)) : new Set<string>();
  for (const p of Object.keys(b.aside)) left.add(p);   // one left out differs from HEAD
  const inCommit = new Set(commits.flatMap((c) => c.files.map((f) => f.path)).filter((f) => !left.has(f)));
  const apart = new Set([...Object.keys(a.aside), ...Object.keys(b.aside)]);   // left out at either end: its tree entries mean nothing, its mark tells
  const named = [...apart].filter((p) => a.aside[p] !== b.aside[p]).map((path): TurnFile => (SECRET.test(path) ? { path, plus: 0, minus: 0, secret: true } : { path, plus: 0, minus: 0, bin: true }));
  const files = [...(a.tree === b.tree ? [] : (await numstat(b.root, [a.tree, b.tree], env)).filter((f) => !apart.has(f.path))), ...named].filter((f) => !edited.has(f.path) && !inCommit.has(f.path)).sort(byPath);
  return { files: files.slice(0, MAX_FILES), commits };
}
const DIFF = ['--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '-U3'];
export const diffHere = async (root: string, dir: string, a: string, b: string, path: string): Promise<string> =>
  out(await git(root, ['diff', ...DIFF, a, b, '--', path], { env: (await storeOf(root, dir)).env })).slice(0, MAX_DIFF);
const commitHere = async (root: string, dir: string, sha: string, path: string): Promise<string> =>
  out(await git(root, ['show', '--format=', '--diff-merges=first-parent', ...DIFF, sha, '--', path], { env: (await storeOf(root, dir)).env })).slice(0, MAX_DIFF);

// ---- another machine -----------------------------------------------------------------------------------------------
interface FarFile { sig: string; diff: string; gone: boolean; text?: string | null }
interface FarCommit { sha: string; shortSha?: string; subject?: string; files?: { path: string; additions: number; deletions: number }[] }
export interface There { root: string; head: string; log: FarCommit[]; files: Record<string, FarFile> }
const unified = (f: any): string => (Array.isArray(f?.hunks) ? f.hunks : []).map((x: any) => [
  String((x.lines ?? []).find((l: any) => l?.type === 'header')?.content ?? `@@ -${x.oldStart},${x.oldCount} +${x.newStart},${x.newCount} @@`),
  ...(x.lines ?? []).flatMap((l: any) => (l?.type === 'add' ? [`+${l.content}`] : l?.type === 'remove' ? [`-${l.content}`] : l?.type === 'context' ? [` ${l.content}`] : [])),
].join('\n')).join('\n');
const sigOf = (f: any): string => createHash('sha1').update(JSON.stringify([f.status, f.isNew, f.isDeleted, f.oldPath, f.additions, f.deletions, unified(f)])).digest('hex');
const text = (root: string, path: string, host: string): Promise<string | null> => readThere(root, path, undefined, host).then((r: any) => (typeof r.text === 'string' ? r.text : null), () => null);
export async function shotThere(cwd: string, host: string): Promise<There | null> {
  const st = await ask({ type: 'checkout_status_request', cwd }, 20000, host);
  if (st.isGit !== true) return null;
  const root = String(st.repoRoot || cwd);
  const [d, l] = await Promise.all([ask({ type: 'checkout.diff.get.request', cwd: root, compare: { mode: 'uncommitted' } }, 30000, host), ask({ type: 'checkout.commits.list.request', cwd: root }, 30000, host)]);
  const list: any[] = (Array.isArray(d.files) ? d.files : []).filter((f: any) => typeof f?.path === 'string').slice(0, MAX_FILES), files: Record<string, FarFile> = {};
  await Promise.all(list.map(async (f, i) => {   // a secret's lines are hashed and let go
    const secret = SECRET.test(f.path);
    files[f.path] = { sig: sigOf(f), diff: secret ? '' : unified(f).slice(0, MAX_DIFF), gone: f.isDeleted === true, ...(!secret && i < 40 ? { text: f.isDeleted ? '' : await text(root, f.path, host) } : {}) };
  }));
  const log: FarCommit[] = Array.isArray(l.commits) ? l.commits : [];
  return { root, head: String(log[0]?.sha ?? ''), log, files };
}
// Two texts as a diff, by this Mac's git: they lie a moment in a folder only this user reads.
async function textDiff(x: string, y: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'bk-turn-'));
  try {
    await Promise.all([writeFile(join(dir, 'a'), x, { mode: 0o600 }), writeFile(join(dir, 'b'), y, { mode: 0o600 })]);
    return out(await git(dir, ['diff', '--no-index', ...DIFF, '--', 'a', 'b'], { ok: [0, 1] })).slice(0, MAX_DIFF);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
export async function changedThere(a: There, b: There, host: string, edited: Set<string>): Promise<Changes & { diffs: Record<string, string> }> {
  const commits: TurnCommit[] = [], known = new Set(a.log.map((c) => c.sha)), diffs: Record<string, string> = {};
  if (b.head !== a.head) for (const c of b.log) {
    if (known.has(c.sha) || commits.length >= MAX_COMMITS) break;
    commits.unshift({ sha: c.sha, short: String(c.shortSha ?? c.sha.slice(0, 7)), subject: String(c.subject ?? ''), files: (c.files ?? []).slice(0, MAX_FILES).map((f) => fileOf(f.path, f.additions, f.deletions)) });
  }
  const inCommit = new Set(commits.flatMap((c) => c.files.map((f) => f.path))), files: TurnFile[] = [];
  for (const path of new Set([...Object.keys(a.files), ...Object.keys(b.files)])) {
    const x = a.files[path], y = b.files[path];
    if (x?.sig === y?.sig || edited.has(path) || (!y && inCommit.has(path)) || files.length >= MAX_FILES) continue;
    if (SECRET.test(path)) { files.push(fileOf(path, 0, 0)); continue; }
    let d = y?.diff ?? '', vs = b.head && (x || inCommit.has(path)) ? b.head.slice(0, 7) : '';   // the engine's diff is against the last commit: the start, unless that file had changes then or a commit of the turn took it
    if (typeof x?.text === 'string') { const now = y?.gone ? '' : await text(b.root, path, host); if (now !== null) { d = await textDiff(x.text, now); vs = ''; } }
    if (!d) { if (y) files.push({ path, plus: 0, minus: 0, bin: true }); continue; }   // binary, or too large for the engine: its name only. Gone with no text kept: nothing to show
    diffs[path] = d;
    files.push({ path, ...counts(d), ...(vs ? { vs } : {}) });
  }
  return { files, commits, diffs };
}
export const commitThere = async (root: string, sha: string, path: string, host: string): Promise<string> => unified((await ask({ type: 'checkout.commits.file_diff.request', cwd: root, sha, path }, 30000, host)).file).slice(0, MAX_DIFF);

// ---- the turns of each agent ---------------------------------------------------------------------------------------
interface Open { k: string; cwd: string; host: string; root: string; shot: Promise<Here | There | null>; at: number; seen: boolean; shared: boolean; ending?: boolean; over?: Promise<void> }
const open = new Map<string, Open>(), kept = new Map<string, Promise<Turn[]>>();
let DIR = '';
// beside: did something else the desk knows of write in this turn's folder since it started? A run's step can come and go between two reads of a list.
type Beside = (id: string, host: string, there: (cwd: string) => boolean, since: number) => boolean;
let wrote: Beside = () => false;
export const turnsIn = (dir: string, beside: Beside = () => false): void => { DIR = dir; wrote = beside; };
const ID = /^[\w-]{1,100}$/, listOf = (id: string) => join(DIR, `${id}.json`), diffsOf = (id: string, k: string) => join(DIR, `${id}.${k}.diffs.json`);
const shot = (cwd: string, host: string, pin: string) => (host ? shotThere(cwd, host) : shotHere(cwd, DIR, pin)).catch(() => null);
// A turn starts: what the folder holds now. One already open goes on, unless it is ending.
export function startTurn(id: string, cwd: string, host: string): Promise<unknown> {
  const o = open.get(id);
  if (!DIR || !cwd || !ID.test(id) || (o && !o.ending)) return o?.shot ?? Promise.resolve(null);
  const k = randomUUID().slice(0, 8), n: Open = { k, cwd, host, root: '', shot: shot(cwd, host, `${id}/${k}/a`), at: Date.now(), seen: false, shared: false };
  n.shot.then((s) => { n.root = s?.root ?? ''; }, () => {});
  open.set(id, n);
  return n.shot;
}
const inside = (cwd: unknown, o: Open): boolean => { const c = String(cwd ?? ''), r = o.root || o.cwd; return c === r || c.startsWith(`${r}/`) || r.startsWith(`${c}/`); };
// What a machine's list says now: an agent at work has a turn, one that stopped ends it. One a message was sent to may not show at work yet: it ends a minute on.
export function sawAgents(host: string, agents: any[]): void {
  for (const a of agents) {
    const id = String(a.id ?? ''), o = open.get(id), busy = a.status === 'running';
    if (busy && (!o || o.ending)) startTurn(id, String(a.cwd ?? ''), host);
    else if (busy && o) o.seen = true;
    else if (o && !o.ending && o.host === host && (o.seen || Date.now() - o.at > 60000)) { o.ending = true; o.over = endTurn(id, o); }
  }
  for (const [id, o] of open) if (o.host === host && !o.shared && agents.some((x) => String(x.id) !== id && x.status === 'running' && inside(x.cwd, o))) o.shared = true;
}
async function endTurn(id: string, o: Open): Promise<void> {
  let a: Here | There | null = null, b: Here | There | null = null, keptIt = false;
  try {
    a = await o.shot; b = a && (await shot(o.cwd, o.host, `${id}/${o.k}/b`));
    if (!a || !b || a.root !== b.root) return;
    const chat: any = await chatOf(id, 300).catch(() => null), entries: any[] = chat?.entries ?? [], last = entries.at(-1)?.turnId;
    const edited = new Set(entries.filter((e) => e.turnId === last && e.item?.type === 'tool_call' && ['edit', 'write'].includes(e.item.detail?.type)).map((e) => relTo(a!.root, String(e.item.detail.filePath ?? ''))).filter(Boolean));
    const c = 'tree' in a ? await changedHere(a, b as Here, edited) : await changedThere(a, b as There, o.host, edited);
    if (!c.files.length && !c.commits.length) return;
    const t: Turn = { k: o.k, epoch: String(chat?.epoch ?? ''), after: Math.max(0, ...entries.map((e) => Number(e.seqEnd) || 0)), host: o.host, root: a.root, shared: o.shared || wrote(id, o.host, (cwd) => inside(cwd, o), o.at),
      files: c.files, commits: c.commits, a: 'tree' in a ? a.tree : '', b: 'tree' in b ? b.tree : '' };
    const gone = await keep(id, t, 'diffs' in c ? (c.diffs as Record<string, string>) : null);
    keptIt = true;
    for (const g of gone) if (!g.host) await unpin(g.root, [`${id}/${g.k}/a`, `${id}/${g.k}/b`]);
  } catch { /* that turn shows no card */ } finally {
    if (open.get(id) === o) open.delete(id);
    if (!keptIt) for (const root of new Set([a, b].flatMap((s) => (s && 'tree' in s ? [s.root] : [])))) await unpin(root, [`${id}/${o.k}/a`, `${id}/${o.k}/b`]).catch(() => {});
  }
}
const read = (id: string): Promise<Turn[]> => { let p = kept.get(id); if (!p) { p = readFile(listOf(id), 'utf8').then((s) => JSON.parse(s) as Turn[], () => []); kept.set(id, p); } return p; };
const save = async (f: string, v: unknown) => { await writeFile(`${f}.new`, JSON.stringify(v), { mode: 0o600 }); await rename(`${f}.new`, f); };
async function keep(id: string, t: Turn, diffs: Record<string, string> | null): Promise<Turn[]> {   // what it let go
  await mkdir(DIR, { recursive: true, mode: 0o700 });
  if (diffs) await save(diffsOf(id, t.k), diffs);
  const all = [...(await read(id)), t], gone = all.splice(0, Math.max(0, all.length - KEEP));
  kept.set(id, Promise.resolve(all));
  await save(listOf(id), all);
  for (const g of gone) if (g.host) await rm(diffsOf(id, g.k), { force: true });
  return gone;
}
// The turns of an agent that changed something, oldest first.
export const turnsOf = (id: string): Promise<Turn[]> => (DIR && ID.test(id) ? read(id) : Promise.resolve([]));
// The same once a turn that just ended is looked through.
export const turnsOver = async (id: string): Promise<Turn[]> => { await open.get(id)?.over; return turnsOf(id); };
// One file's diff in one of them, or in one of its commits.
export async function turnDiff(id: string, k: string, path: string, sha = ''): Promise<string> {
  const t = (await turnsOf(id)).find((x) => x.k === k), c = sha ? t?.commits.find((x) => x.sha === sha) : null;
  if (!t || (sha && !c)) throw new Error('No longer kept');
  const f = (c ? c.files : t.files).find((x) => x.path === path);
  if (!f) throw new Error('Not in that turn');
  if (f.secret || f.bin) throw new Error('Not shown');
  if (c) return t.host ? commitThere(t.root, c.sha, path, t.host) : commitHere(t.root, DIR, c.sha, path);
  if (!t.host) return diffHere(t.root, DIR, t.a, t.b, path);
  const d = await readFile(diffsOf(id, t.k), 'utf8').then((s) => JSON.parse(s)[path], () => undefined);
  if (typeof d !== 'string') throw new Error('No longer kept');
  return d;
}
