// A run that ended puts the chats it made in the archive. What they left running stops there, by the same end as a helper's (engine/server/done.ts, goes). Never the owner's own chat that a run took up, and never one that is at work or asks something: that one is looked at again later.
import type { Run } from '../flows/types.ts';
import { recipeOf } from '../flows/recipe.ts';

export const chatsOf = (r: Pick<Run, 'agents' | 'parts' | 'from'>): string[] => [...new Set([...Object.values(r.agents).map((a) => a.id), ...r.parts.map((p) => p.agent ?? '')])].filter((id) => id && id !== r.from?.agent);
// Did a run write in a folder since then, beside this chat? Then what changed there is the folder's, not this chat's turn alone (turns.ts).
// A builder, a check's command and the commit write; a plan, a review and the owner's approval do not. A chat that works for the run is not beside it.
export const wroteBeside = (runs: Iterable<Run>, id: string, host: string, there: (root: string) => boolean, since: number): boolean => [...runs].some((r) => {
  if (r.host !== host || !there(r.root) || Object.values(r.agents).some((a) => a?.id === id) || r.parts.some((p) => p.agent === id)) return false;
  const writes = new Set(recipeOf(r).filter((s) => s.kind === 'build' || s.kind === 'check' || s.kind === 'commit').map((s) => s.id));
  return r.parts.some((p) => writes.has(p.step) && (p.end ?? (r.state === 'running' && p.state === 'running' ? Infinity : p.at)) >= since);
});
// true: every one is away, or gone. A machine that is offline throws, and is asked again later.
export async function putAway(r: Pick<Run, 'agents' | 'parts' | 'from'>, known: (id: string) => Promise<any>, archive: (id: string) => Promise<unknown>): Promise<boolean> {
  let all = true;
  for (const id of chatsOf(r)) {
    const a = await known(id); if (!a || a.archivedAt) continue;
    if (a.status === 'running' || a.status === 'initializing' || a.pendingPermissions?.length) { all = false; continue; }
    await archive(id);
  }
  return all;
}
