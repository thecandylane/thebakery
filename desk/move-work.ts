// "Go on at <machine>": what of a chat's folder goes along, as one commit in a repository of the desk's own, and from there to a ref of its own on that machine.
// The folder, its index and its .git stay as they are. Changed files git tracks go; new ones only when the owner ticked them; one named like a secret never.
// A fenced chat can write in .git/objects, also a link or objects/info/alternates that leads into another repository, and git out here would follow it. So its objects are copied, without either, and only the copy is pushed.
import { randomUUID } from 'node:crypto';
import { cp, lstat, mkdir, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { git } from '../node/git.ts';
import { SECRET_NAME } from './engine/server/room.ts';

export interface Item { name: string; stays: string }   // stays: why it cannot go, '' when it can
export interface Work { top: string; prefix: string; main: string; head: string; branch: string; changed: Item[]; loose: Item[] }
const env = { GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1' };
const ask = async (cwd: string, ...a: string[]) => (await git(cwd, a, { env })).out.toString('utf8');
const line = async (cwd: string, ...a: string[]) => (await ask(cwd, ...a)).replace(/\n$/, '');

export async function workOf(cwd: string): Promise<Work> {
  const top = await line(cwd, 'rev-parse', '--show-toplevel').catch(() => { throw new Error('its folder is not a git repository'); });
  const head = await line(cwd, 'rev-parse', '--verify', 'HEAD^{commit}').catch(() => { throw new Error('its folder has no commit yet'); });
  const [prefix, common, shallow, branch, files, said] = await Promise.all([line(cwd, 'rev-parse', '--show-prefix'), line(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir'), line(cwd, 'rev-parse', '--is-shallow-repository'),
    line(cwd, 'branch', '--show-current'), ask(top, 'ls-files', '-s', '-v', '-z'), ask(top, 'status', '--porcelain', '-z', '--no-renames', '--ignore-submodules=all', '--untracked-files=all')]);
  if (shallow === 'true') throw new Error('its repository is a shallow clone');
  const rows = files.split('\0');
  if (rows.some((l) => /^\S 160000 /.test(l))) throw new Error('its repository has submodules, whose work git does not count here');
  if (rows.some((l) => /^[a-zS] /.test(l))) throw new Error('git is told not to compare some files here');
  const all = said.split('\0').filter(Boolean).map((l) => ({ code: l.slice(0, 2), name: l.slice(3) }));
  if (all.some((f) => /U|AA|DD/.test(f.code))) throw new Error('a merge is not finished here');
  // what a filter of git changes on its way in (large files, sealed ones) would go as it lies on the disk
  const attrs = all.length ? (await git(top, ['check-attr', '-z', '--stdin', 'filter'], { env, input: all.map((f) => f.name + '\0').join('') })).out.toString('utf8').split('\0') : [], sieved = new Set<string>();
  for (let i = 0; i + 2 < attrs.length; i += 3) if (!['unspecified', 'unset'].includes(attrs[i + 2]!)) sieved.add(attrs[i]!);
  const item = (name: string, parts: string[]): Item => ({ name, stays: parts.some((p) => SECRET_NAME.test(p)) ? 'named like a secret' : name.endsWith('/') ? 'a repository of its own' : sieved.has(name) ? 'kept by a git filter' : '' });
  return { top, prefix, head, branch, main: basename(common) === '.git' ? dirname(common) : common,
    changed: all.filter((f) => f.code !== '??').map((f) => item(f.name, [basename(f.name)])), loose: all.filter((f) => f.code === '??').map((f) => item(f.name, f.name.split('/'))) };
}

export interface Packed { dir: string; commit: string; unfinished: boolean; stayed: string[]; work: Work }
// The one that asked takes dir away again. take: the new files the owner ticked; a name that is not on the list, or stays, does not go whatever was sent.
export async function pack(cwd: string, take: string[], base: string): Promise<Packed> {
  const work = await workOf(cwd), { top, head } = work, on = new Set(take), dir = join(base, `move-${randomUUID()}`);
  const goes = [...work.changed.filter((f) => !f.stays), ...work.loose.filter((f) => !f.stays && on.has(f.name))].map((f) => f.name), went = new Set(goes);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  try {
    await git(dir, ['init', '-q', '--bare', '--template=', `--object-format=${await line(cwd, 'rev-parse', '--show-object-format')}`]);
    const from = await line(cwd, 'rev-parse', '--path-format=absolute', '--git-path', 'objects');
    // ponytail: a link put there between the look and the copy would be followed; the chat is idle by then, so only a process it left could. Open each file with O_NOFOLLOW if that has to be shut too.
    await cp(from, join(dir, 'objects'), { recursive: true, mode: constants.COPYFILE_FICLONE, filter: async (at) => at !== join(from, 'info') && !(await lstat(at)).isSymbolicLink() });
    let commit = head;
    if (goes.length) {
      const own = { ...env, GIT_DIR: dir, GIT_WORK_TREE: top, GIT_INDEX_FILE: join(dir, 'index') }, run = async (a: string[], input?: string) => (await git(top, a, { env: own, input, ms: 60_000 })).out.toString('utf8').trim();
      await run(['read-tree', head]);
      await run(['update-index', '--add', '--remove', '--replace', '-z', '--stdin'], goes.map((n) => n + '\0').join(''));
      const tree = await run(['write-tree']), who = await Promise.all(['user.name', 'user.email'].map(async (k) => [k, await line(cwd, 'config', '--get', k).catch(() => '')])), as = who.flatMap(([k, v]) => (v ? ['-c', `${k}=${v}`] : []));
      if (tree !== await run(['rev-parse', `${head}^{tree}`])) commit = await run([...as, 'commit-tree', tree, '-p', head, '-m', 'Unfinished work']);
    }
    return { dir, commit, unfinished: commit !== head, stayed: [...work.changed, ...work.loose].map((f) => f.name).filter((n) => !went.has(n)), work };
  } catch (e) { await rm(dir, { recursive: true, force: true }); throw e; }
}
