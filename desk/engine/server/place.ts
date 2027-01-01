// Where a new space goes. Paseo makes a project of every folder a space is opened on, so a work tree an agent made became one. Here such a space goes into the project its repository is, and a folder of no project
// gets none: a new project is the owner's to make, with New.
// Paseo asks this only for its workspace.create.request: its command line, its app, a plugin, the desk. Not for `paseo project create`, nor for what its own tools for agents and its schedules open inside the engine (0.22.4):
// the one of those tools that opens a space on any folder is switched off (withoutTool). Its hooks for agents come too late: the project is made by then, and a refusal would leave it there with no chat.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { real } from './fence.ts';
import { repository } from './repo.ts';
import type { Repository } from './repo.ts';

export interface Project { id: string; path: string }
export type Source = { kind: 'directory'; path: string; projectId?: string } | { kind: 'managed_directory' } | { kind: 'worktree'; cwd?: string; projectId?: string };
export const NO_PROJECT = 'This folder is in no project: open the space in a folder or work tree of your own project, or ask the owner to press New.';

// Paseo's settings for its programs, with its tool create_workspace off for each, or on again: what else is off stays off. `paseo workspace create` does the same work and comes by here. A chat takes this up when its program starts next.
export function withoutTool(programs: Record<string, any>, on: boolean): Record<string, any> {
  return Object.fromEntries(Object.entries(programs).map(([id, { paseoTools, ...p }]) => {
    const { disabledTools = [], ...rest } = paseoTools ?? {}, off = [...disabledTools.filter((t: string) => t !== 'create_workspace'), ...(on ? ['create_workspace'] : [])], tools = { ...rest, ...(off.length ? { disabledTools: off } : {}) };
    return [id, Object.keys(tools).length ? { ...p, paseoTools: tools } : p];
  }));
}

const holds = (root: string, at: string): boolean => at === root || at.startsWith(root === '/' ? root : root + '/');
const repoOf = (at: string): Promise<Repository> => repository(at).catch(() => ({}));   // a folder that is gone is of no repository
// The project to put it in, or nothing: the request is right as it is. Throws what the agent reads when it opens none.
export async function placeOf(source: Source, list: () => Promise<Project[]>, home: string, baker: string): Promise<string | undefined> {
  if (source.kind === 'managed_directory') return;   // a space with no project at all
  const given = source.kind === 'directory' ? source.path : source.cwd;
  if (!given) return;   // a work tree of a project named by its id
  const at = real(given.replace(/^~(?=\/|$)/, homedir()));
  if (holds(join(home, 'workspaces'), at) || holds(real(baker), at)) return;   // Paseo's own folders for spaces with no project; the Baker's
  const all = (await list()).map((p) => ({ id: p.id, path: real(p.path) })), named = all.find((p) => p.id === source.projectId);
  if (source.projectId && !named) return;   // Paseo refuses an id it does not know
  if (named && holds(named.path, at)) return;
  const own = all.filter((p) => holds(p.path, at)).sort((a, b) => b.path.length - a.path.length)[0], repo = await repoOf(at);
  if (own && !repo.worktree && !named) return own.id;
  const mine = (p: Repository) => p.common === repo.common;
  // of its repository: the same one before another clone, and the repository's own folder before a work tree that became a project
  const kin = (repo.common ? await Promise.all(all.map(async (p) => ({ ...p, ...await repoOf(p.path) }))) : []).filter((p) => mine(p) || (!!repo.origin && p.origin === repo.origin))
    .sort((a, b) => +mine(b) - +mine(a) || +!!a.worktree - +!!b.worktree || a.path.length - b.path.length);
  if (named && kin.some((p) => p.id === named.id)) return;
  const to = repo.worktree && kin[0] && mine(kin[0]) ? kin[0] : own ?? kin[0];
  if (!to) throw new Error(NO_PROJECT);
  return to.id;
}
