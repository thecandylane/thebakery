// Input to the sidebar only. The desk still opens every chat on its original machine, in its original folder.
// common and origin are matching keys supplied by the desk, never sent to the browser.
export interface Folder {
  id: string; machine: string; worktree?: boolean; common?: string; origin?: string;
}
interface Agent { id: string; project: string; lead?: string }

export function firstProjects(folders: Folder[], agents: Agent[]): string[] {
  const direct = new Set(agents.filter(a => !a.lead).map(a => a.project)), used = new Set(agents.map(a => a.project));
  return folders.filter(p => !p.worktree && (direct.has(p.id) || !used.has(p.id))).map(p => p.id);   // an empty one is the owner's until told otherwise: a chat started in it must not vanish into Other
}

// Use a fixed list after the first start. An unknown folder has no destination (Other).
export function placement(folders: Folder[], agents: Agent[], owners: string[]) {
  const roots = folders.filter(p => owners.includes(p.id));
  const byId = new Map(agents.map(a => [a.id, a]));
  const home = new Map<string, string>();
  for (const p of folders) {
    if (owners.includes(p.id)) home.set(p.id, p.id);
    else if (p.worktree && p.common) {
      const repo = roots.find(r => r.machine === p.machine && r.common === p.common);
      if (repo) home.set(p.id, repo.id);
    }
  }
  for (const p of folders) {
    if (home.has(p.id)) continue;
    const seen = new Set<string>();
    let a = agents.find(x => x.project === p.id && x.lead);
    while (a?.lead && !seen.has(a.id)) {
      seen.add(a.id);
      a = byId.get(a.lead);
      const dest = a && home.get(a.project);
      if (dest) { home.set(p.id, dest); break; }
    }
    if (!home.has(p.id) && p.origin) {
      const match = roots.filter(r => r.origin === p.origin);
      const repo = match.find(r => r.machine === p.machine) ?? match[0];
      if (repo) home.set(p.id, repo.id);
    }
  }
  return Object.fromEntries(home);
}
