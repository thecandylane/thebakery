// A helper that works without asking does so because its folder was locked when it started (engine/server/auto.ts). Once the folder is open it goes back to the mode that asks, also when it is opened by
// another desk or while this one was away: every look of never-stop.ts comes by here. Until then the plugin keeps it behind the fence, so nothing runs free in between. Two desks may both do it.
import { opened } from './fence.ts';
import { ask } from './paseo-link.ts';
import { askingOf, AUTO, baseOf, inAuto, rightsOf } from './engine/server/limits.ts';

const later = new Map<string, number>(), busy = new Set<string>();   // one that could not be changed is tried again after a minute
export async function askAgain(host: string, agents: any[], look: (host: string, cwds: string[]) => Promise<Set<string>> = opened, call: (o: any, wait?: number, host?: string) => Promise<unknown> = ask, now = Date.now()): Promise<void> {
  const mine = agents.filter((a) => inAuto(a) && !a.archivedAt && !busy.has(a.id) && (later.get(a.id) ?? 0) <= now); if (!mine.length) return;
  for (const a of mine) busy.add(a.id);
  try {
    const open = await look(host, mine.map((a) => String(a.cwd ?? '')));   // not known is not open
    await Promise.all(mine.filter((a) => open.has(String(a.cwd ?? ''))).map(async (a) => {
      const base = baseOf(a.provider), modes = (a.availableModes ?? []).map((m: any) => String(m.id)), to = askingOf(base, modes.length ? modes : undefined), has = rightsOf(base, String(a.currentModeId ?? ''));
      try {
        // The owner's own choice since then stands: full access, or a plan.
        if (to && a.currentModeId !== to && (has === 2 || has === 3)) await call({ type: 'set_agent_mode_request', agentId: a.id, modeId: to }, 60000, host);
        if (a.labels?.[AUTO]) await call({ type: 'update_agent_request', agentId: a.id, labels: { [AUTO]: '' } }, 20000, host);
        if (a.metadata?.[AUTO]) await call({ type: 'agent.metadata.update.request', agentId: a.id, patch: { [AUTO]: null } }, 20000, host);
        later.delete(a.id);
      } catch (e) { later.set(a.id, now + 60000); console.error(`helper ${a.id} still works without asking, behind its fence:`, (e as Error).message); }
    }));
  } catch { /* the machine is away: the next look */ } finally { for (const a of mine) busy.delete(a.id); }
}
