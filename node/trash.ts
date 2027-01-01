// The Trash of a repo: the work of a space that was deleted with its changes, kept in that repo as two commits on the space's last commit, the folder as it
// was (untracked files too, ignored ones not) and what was staged, under refs/bakery/trash/<id>/. A space is deleted only once both are written and read back.
// Bringing one back makes the space again, on its branch when that still points where it did and is free, else on a new one, with every file and the staged state.
// Kept 30 days: whatever is older goes at the next look at the Trash or the next delete. The objects stay until git's own gc, as any unreferenced commit does.
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { git } from './git.ts';

const REF = 'refs/bakery/trash/', DAYS = 30, DAY = 864e5;
const WHO = { GIT_AUTHOR_NAME: 'Bakery', GIT_AUTHOR_EMAIL: 'trash@bakery.local', GIT_COMMITTER_NAME: 'Bakery', GIT_COMMITTER_EMAIL: 'trash@bakery.local' };
const AS_IS = ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', '-c', 'core.symlinks=true'];   // the bytes as they are on disk
const ID = /^\d{8}T\d{6}Z-[\w.-]{1,80}$/;
export interface Kept { id: string; name: string; path: string; branch: string; head: string; at: number; files: number; size: number }
const text = (r: { out: Buffer }) => r.out.toString('utf8').trim();
const headOf = async (dir: string) => text(await git(dir, ['rev-parse', '-q', '--verify', 'HEAD^{commit}'], { ok: [0, 1] }));

// What differs from the space's last commit, in either tree: how many files, and the size of their kept bytes.
async function measure(dir: string, base: string, trees: string[]): Promise<{ files: number; size: number }> {
  const paths = new Set<string>(), blobs = new Set<string>();
  for (const t of trees) {
    const parts = (await git(dir, ['diff-tree', '-r', '-z', '--no-renames', '--raw', base, t])).out.toString('utf8').split('\0');
    for (let i = 0; i + 1 < parts.length; i += 2) { const m = /^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) \w/.exec(parts[i]!); if (!m) continue; paths.add(parts[i + 1]!); if (!/^0+$/.test(m[1]!)) blobs.add(m[1]!); }
  }
  const sizes = blobs.size ? text(await git(dir, ['cat-file', '--batch-check=%(objectsize)'], { input: [...blobs].join('\n') + '\n' })).split('\n') : [];
  return { files: paths.size, size: sizes.reduce((n, s) => n + (Number(s) || 0), 0) };
}

// Keeps the work of the space at `dir` (a worktree of `root`). Throws, in git's words, when any of it could not be kept.
export async function keep(root: string, dir: string, branch: string): Promise<string> {
  const head = await headOf(dir);
  if (!head) throw new Error('it has no commit to keep its work on');
  const staged = text(await git(dir, ['write-tree']).catch(() => { throw new Error('it has conflicts to resolve first'); }));
  const tmp = mkdtempSync(join(tmpdir(), 'bakery-trash-')), index = join(tmp, 'index');
  try {
    const real = text(await git(dir, ['rev-parse', '--path-format=absolute', '--git-path', 'index']));
    if (existsSync(real)) copyFileSync(real, index);   // its stat cache spares hashing every file
    const env = { GIT_INDEX_FILE: index };
    const add = await git(dir, [...AS_IS, 'add', '-A', '--', '.'], { env, ms: 120000, ok: [0, 1, 128] });   // an unreadable file fails it: nothing is deleted then
    if (add.code) throw new Error(add.err.split('\n').find((l) => l.startsWith('error: '))?.slice(7).trim() || add.err.trim().split('\n').at(-1) || 'git could not add its files');
    const tree = text(await git(dir, ['write-tree'], { env }));
    const at = new Date(), id = `${at.toISOString().replace(/[-:]|\.\d+/g, '')}-${basename(dir).replace(/[^\w.-]+/g, '_').slice(0, 80)}`;
    const about = JSON.stringify({ name: basename(dir), path: dir, branch, at: at.getTime(), ...(await measure(dir, head, [tree, staged])) });
    const commit = async (t: string, what: string) => text(await git(dir, ['commit-tree', t, '-p', head, '-m', `Bakery trash: ${what} ${about}`], { env: WHO }));
    const kept = { work: await commit(tree, 'work'), staged: await commit(staged, 'staged') };
    for (const [k, sha] of Object.entries(kept)) await git(root, ['update-ref', '-m', 'Bakery trash', `${REF}${id}/${k}`, sha, '']);   // never over another
    for (const [k, sha] of Object.entries(kept)) if (text(await git(root, ['rev-parse', '-q', '--verify', `${REF}${id}/${k}`], { ok: [0, 1] })) !== sha) throw new Error('it was not kept');
    return id;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

const drop = async (root: string, id: string) => { for (const k of ['work', 'staged']) await git(root, ['update-ref', '-d', `${REF}${id}/${k}`], { ok: [0, 1] }); };
// What the Trash of a repo holds, newest first. Whatever is older than 30 days goes now.
export async function list(root: string): Promise<Kept[]> {
  const rows = text(await git(root, ['for-each-ref', '--format=%(refname)%00%(objectname)%00%(contents:subject)', REF])).split('\n').filter(Boolean);
  const by = new Map<string, Partial<Kept> & { work?: boolean; staged?: boolean }>();
  for (const r of rows) {
    const [ref = '', sha = '', subject = ''] = r.split('\0'), m = /^refs\/bakery\/trash\/(.+)\/(work|staged)$/.exec(ref);
    if (!m || !ID.test(m[1]!)) continue;
    const e = by.get(m[1]!) ?? {}; e[m[2] as 'work' | 'staged'] = true;
    if (m[2] === 'work') { try { Object.assign(e, JSON.parse(subject.slice(subject.indexOf('{')))); } catch { /* told by its id only */ } e.head = text(await git(root, ['rev-parse', `${sha}^1`])); }
    by.set(m[1]!, e);
  }
  const out: Kept[] = [];
  for (const [id, e] of by) {
    if (!e.work || !e.staged || (e.at ?? 0) < Date.now() - DAYS * DAY) { await drop(root, id); continue; }
    out.push({ id, name: String(e.name ?? id), path: String(e.path ?? ''), branch: String(e.branch ?? ''), head: String(e.head ?? ''), at: Number(e.at) || 0, files: Number(e.files) || 0, size: Number(e.size) || 0 });
  }
  return out.sort((a, b) => b.at - a.at);
}
export async function empty(root: string, id?: unknown): Promise<null> {
  if (id !== undefined && (typeof id !== 'string' || !ID.test(id))) throw new Error('not in the Trash');
  for (const e of await list(root)) if (id === undefined || e.id === id) await drop(root, e.id);
  return null;
}
// The space again, where it was (or beside, when that folder is taken), with its files and what was staged. Its Trash entry goes.
export async function bringBack(root: string, id: unknown): Promise<{ path: string; branch: string }> {
  const e = (await list(root)).find((x) => x.id === id);
  if (!e || !e.path) throw new Error('not in the Trash');
  let path = e.path;
  for (let n = 2; existsSync(path); n++) path = `${e.path}-${n}`;
  const busy = new Set(text(await git(root, ['worktree', 'list', '--porcelain'])).split('\n').filter((l) => l.startsWith('branch ')).map((l) => l.slice(7).replace(/^refs\/heads\//, '')));
  const tip = e.branch ? text(await git(root, ['rev-parse', '-q', '--verify', `refs/heads/${e.branch}`], { ok: [0, 1] })) : '';
  let branch = e.branch;
  if (!branch || tip !== e.head || busy.has(branch)) {   // the branch went on, or is out elsewhere: a new one where the space was
    const want = `${branch || e.name}-back`;
    branch = want;
    for (let n = 2; text(await git(root, ['rev-parse', '-q', '--verify', `refs/heads/${branch}`], { ok: [0, 1] })); n++) branch = `${want}-${n}`;
    await git(root, ['worktree', 'add', '-q', '-b', branch, '--', path, e.head]);
  } else await git(root, ['worktree', 'add', '-q', '--', path, branch]);
  await git(path, [...AS_IS, 'read-tree', '-u', '--reset', `${REF}${e.id}/work^{tree}`]);   // the folder as it was
  await git(path, ['read-tree', `${REF}${e.id}/staged^{tree}`]);   // and what was staged; the rest shows as not staged, or untracked
  await git(path, ['update-index', '-q', '--refresh'], { ok: [0, 1] });
  await drop(root, e.id);
  return { path, branch };
}
// What a delete leaves behind in that folder: the ignored entries git sees at its top (node_modules/ and the like), at most 8.
export async function ignoredIn(dir: string): Promise<string[]> {
  const parts = (await git(dir, ['status', '--porcelain=v1', '-z', '--ignored', '--untracked-files=normal'], { env: { GIT_OPTIONAL_LOCKS: '0' } })).out.toString('utf8').split('\0');
  return parts.filter((p) => p.startsWith('!! ')).map((p) => p.slice(3)).sort().slice(0, 8);
}
