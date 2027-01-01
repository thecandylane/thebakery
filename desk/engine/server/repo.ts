// A project made with New is a git repository from its first minute: a workflow commits there, and a worktree needs a commit to start from.
// The engine itself runs git, on whichever machine the folder is: from inside the fence .git/config and the hooks cannot be written.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { isAbsolute } from 'node:path';

// git's own per-repo variables: one inherited from a hook would point every command at that repo instead of `root`.
const LOCAL_ENV = ['GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_CONFIG', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_OBJECT_DIRECTORY', 'GIT_DIR',
  'GIT_WORK_TREE', 'GIT_IMPLICIT_WORK_TREE', 'GIT_GRAFT_FILE', 'GIT_INDEX_FILE', 'GIT_NO_REPLACE_OBJECTS', 'GIT_REPLACE_REF_BASE', 'GIT_PREFIX', 'GIT_SHALLOW_FILE', 'GIT_COMMON_DIR'];

export async function startRepo(root: string): Promise<boolean> {
  if (!isAbsolute(root) || readdirSync(root).length) return false;   // only a folder that is new: never one with something in it
  const git = (...a: string[]) => new Promise<void>((ok, no) => { execFile('git', ['-C', root, ...a], { timeout: 20000 }, (e, _out, err) => (e ? no(new Error(String(err || e.message).trim().slice(0, 300))) : ok())); });
  await git('init', '-q', '-b', 'main'); await git('commit', '-q', '--allow-empty', '-m', 'Start');
  return true;
}

// git with no variable of a hook that would point it elsewhere.
export function gitEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C', GIT_OPTIONAL_LOCKS: '0' };
  for (const k of LOCAL_ENV) delete env[k];
  return env;
}
// How many files in this folder git says are not committed. Hardened: fsmonitor off, no recurse into a planted submodule, no inherited GIT_DIR.
export function dirtyFiles(cwd: string): Promise<number> {
  if (!isAbsolute(cwd)) return Promise.resolve(0);
  const env = gitEnv();
  return new Promise((done) => {
    execFile('git', ['-C', cwd, '-c', 'core.fsmonitor=false', 'status', '--porcelain', '--ignore-submodules=all', '--untracked-files=all'], { timeout: 20000, env, maxBuffer: 8 * 1024 * 1024 }, (e, out) => {
      if (e) return done(0);
      done(String(out ?? '').split('\n').filter((l) => l.trim()).length);
    });
  });
}

// Sidebar identity only. Compare network remotes without their login, query or fragment.
// Keep the comparison key on the desk. Never include the URL in an error or a reply.
export function originKey(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return;
  const raw = value.trim();
  let name: string;
  try {
    const scp = /^([^/@:]+@)?([^/:]+):([^/].*)$/.exec(raw);
    const u = new URL(scp ? 'ssh://' + scp[2] + '/' + scp[3] : raw);
    if (!['https:', 'http:', 'ssh:', 'git:'].includes(u.protocol) || !u.hostname) return;
    name = u.host.toLowerCase() + u.pathname.replace(/\/+$/, '').replace(/\.git$/, '');
  } catch { return; }
  return createHash('sha256').update(name).digest('hex');
}
export interface Repository { common?: string; worktree?: boolean; origin?: string }
// A folder in no repository is {}; one that git cannot tell of is an error.
export async function repository(root: string): Promise<Repository> {
  const env = gitEnv(), git = (...a: string[]) => new Promise<{ ok: boolean; out: string; err: string }>((done) => {
    execFile('git', ['-C', root, '-c', 'core.fsmonitor=false', ...a], { timeout: 5000, env }, (e, out, err) => done({ ok: !e, out: String(out), err: String(err) }));
  });
  const dirs = await git('rev-parse', '--path-format=absolute', '--git-common-dir', '--git-dir');
  if (!dirs.ok) {
    if (dirs.err.includes('not a git repository')) return {};
    throw new Error('Cannot identify repository');
  }
  const [common, dir] = dirs.out.trimEnd().split('\n');
  const remote = await git('config', '--local', '--get', 'remote.origin.url');
  return { common, worktree: dir !== common, origin: remote.ok ? originKey(remote.out) : undefined };
}
