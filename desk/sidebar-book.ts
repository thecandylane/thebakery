// One private book for the desk. Paths are scoped by Paseo server id, never by a display
// name. The same machine can change its label without losing any of the owner's choices.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { repository } from '../node/git.ts';
import type { Repository } from '../node/git.ts';
import { repositoryAt } from './paseo-link.ts';
import { firstProjects, placement } from './sidebar.ts';

interface Place { id: string; machine: string; path: string }
interface Chat { id: string; project: string; lead?: string; touched: number }
interface List { seeded: boolean; paths: string[]; pending?: string[] }
interface Sample { value?: Repository; next: number; failed?: boolean }
type Inspect = (path: string, machine: string) => Promise<Repository>;
const inspect: Inspect = (path, machine) => machine === 'laptop' ? repository(path) : repositoryAt(path, machine);
const pathList = (l: unknown) => Array.isArray(l) && l.every(p => typeof p === 'string' && p.startsWith('/'));
const valid = (x: any): x is List => typeof x?.seeded === 'boolean' && pathList(x.paths) &&
  (x.pending === undefined || pathList(x.pending));

export function sidebarBook(data: string, lookup: Inspect = inspect) {
  const file = join(data, 'sidebar.json');
  const lists = new Map<string, List>();
  let warning = '', blocked = false;
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    if (saved?.version !== 1 || !saved.machines || typeof saved.machines !== 'object' || Array.isArray(saved.machines)) throw new SyntaxError();
    for (const [id, list] of Object.entries(saved.machines)) {
      if (!id || !valid(list)) throw new SyntaxError();
      lists.set(id, list);
    }
  } catch (e) {
    lists.clear();
    if (e instanceof SyntaxError) {
      try {
        const backup = 'sidebar.damaged-' + randomUUID() + '.json';
        renameSync(file, join(data, backup));
        warning = 'Check sidebar.damaged files. List rebuilt';
      } catch { blocked = true; }
    } else if ((e as NodeJS.ErrnoException).code !== 'ENOENT') blocked = true;
  }
  if (blocked) warning = 'Check sidebar.json permissions and restart';
  // A tiny, infrequent atomic write. Publish the new list only after rename succeeds.
  function save(machine: string, list: List) {
    if (blocked) throw new Error(warning);
    const next = new Map(lists).set(machine, list);
    const tmp = file + '.' + randomUUID();
    try {
      mkdirSync(data, { recursive: true });
      writeFileSync(tmp, JSON.stringify({ version: 1, machines: Object.fromEntries(next) }), { mode: 0o600, flag: 'wx' });
      renameSync(tmp, file);
    } catch { throw new Error('Check desk storage. Sidebar could not be saved'); }
    lists.set(machine, list);
  }
  function change(machine: string, path: string, make: boolean) {
    if (!path.startsWith('/')) throw new Error('Choose an absolute project path');
    const list = lists.get(machine) ?? { seeded: false, paths: [] };
    const paths = new Set(list.paths);
    if (make) paths.add(path);
    else {
      if (!list.seeded) throw new Error('Wait for the first project list');
      paths.delete(path);
    }
    save(machine, { ...list, paths: [...paths], pending: list.pending?.filter(p => p !== path) });
    first.get(machine)?.delete(path);
  }

  // Freeze the candidates on the first successful board, even if looking up Git takes
  // several polls. A New command can arrive before seeding finishes and is kept too.
  const first = new Map<string, Set<string>>();
  for (const [machine, list] of lists) if (list.pending?.length) first.set(machine, new Set(list.pending));
  const cache = new Map<string, Map<string, Sample>>();
  const busy = new Set<string>(), failures = new Set<string>();
  function observe(machine: string, projects: Place[], agents: Chat[]) {
    if (busy.has(machine)) return;
    const known = cache.get(machine) ?? new Map<string, Sample>();
    cache.set(machine, known);
    if (!lists.get(machine)?.seeded && !first.has(machine)) {
      const direct = new Set(firstProjects(projects, agents));
      first.set(machine, new Set(projects.filter(p => direct.has(p.id)).map(p => p.path)));
    }
    const pending = first.get(machine);
    const paths = new Set([...(pending ?? []), ...projects.map(p => p.path)]);
    const queue = [...paths].filter(path => (known.get(path)?.next ?? 0) <= Date.now());
    if (!queue.length && (!pending || (lists.get(machine)?.seeded && pending.size))) return;
    busy.add(machine);
    async function worker() {
      while (queue.length) {
        const path = queue.shift()!;
        try { known.set(path, { value: await lookup(path, machine), next: Date.now() + 600000 }); }
        catch { known.set(path, { value: known.get(path)?.value, next: Date.now() + 60000, failed: true }); }
      }
    }
    void Promise.all([worker(), worker(), worker()]).then(() => {
      if ([...paths].some(path => known.get(path)?.failed)) failures.add(machine);
      else failures.delete(machine);
      if (!pending) return;
      // A missing folder must not prevent its neighbours from ever being seeded.
      // Only these original candidates may still be added automatically on retry.
      const pathsToKeep = new Set(lists.get(machine)?.paths);
      const retry: string[] = [];
      for (const path of pending) {
        const repo = known.get(path)?.value;
        if (!repo) retry.push(path);
        else if (!repo.worktree) pathsToKeep.add(path);
      }
      if (!lists.get(machine)?.seeded || retry.length !== pending.size) {
        save(machine, { seeded: true, paths: [...pathsToKeep], pending: retry });
      }
      if (retry.length) first.set(machine, new Set(retry));
      else first.delete(machine);
    }).catch(() => { failures.add(machine); }).finally(() => busy.delete(machine));
  }
  function view(projects: Place[], agents: Chat[]) {
    const folders = projects.map(p => ({ ...p, ...cache.get(p.machine)?.get(p.path)?.value }));
    const owners = projects.filter(p => lists.get(p.machine)?.paths.includes(p.path)).map(p => p.id);
    const error = warning || (failures.size ? 'Check project folders and desk storage' : '');
    return { home: placement(folders, agents, owners), touched: Object.fromEntries(agents.map(a => [a.id, a.touched])), ...(error ? { error } : {}) };
  }
  return { observe, view, change };
}
