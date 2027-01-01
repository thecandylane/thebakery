// In which mode a helper starts. In a folder that is locked now it works without asking for every command: the fence and the network gate hold it. Everywhere else, and where nobody knows, it asks.
// Never more than the chat that starts it: one that only looks starts what only looks, and one that asks for each command starts what asks.
import { fencedAt, programOf } from './fence.ts';
import { askingOf, baseOf, modeFor, rightsNow, rightsOf } from './limits.ts';

// The network gate, as the plugin knows it. Until it says so there is none.
let net: (root: string) => boolean = () => false;
export const bindNet = (up: (root: string) => boolean) => { net = up; };

// The question the plugin asks itself before each start (index.server.ts), and whether that program starts behind the fence at all.
export function lockedNow(home: string, cwd: string, program: string): boolean {
  try { const { root, space } = fencedAt(home, cwd), p = programOf(home, baseOf(program)); return !!space && p.wraps && p.guarded && net(root); } catch { return false; }
}

// alone: it runs commands without asking. A Claude chat that may edit still asks for each command; Codex in its own first mode does not.
type Can = 'look' | 'ask' | 'alone';
export const canOf = (lead: { provider: string; currentModeId?: string | null; labels?: unknown; metadata?: unknown; features?: unknown }): Can => {
  const r = rightsNow(lead); return !r ? 'look' : r > 2 || (r === 2 && baseOf(lead.provider) === 'codex') ? 'alone' : 'ask';
};

export interface HelperMode { modeId: string; options?: Record<string, unknown>; auto?: true }
export function helperMode(can: Can, program: string, modes: string[], locked: boolean): HelperMode {
  const base = baseOf(program), asks = askingOf(base, modes);
  if (can === 'look') {
    if (modes.includes('plan')) return { modeId: 'plan' };
    if (base === 'codex' && asks) return { modeId: asks, options: { plan_mode: true } };
    throw new Error(`This chat only looks, and ${base} has no mode for that`);
  }
  if (!asks) throw new Error('Could not learn a mode that asks for that program');
  const most = can === 'alone' && locked ? modeFor(3, base, modes) : null;
  return most && rightsOf(base, most) > rightsOf(base, asks) ? { modeId: most, auto: true } : { modeId: asks };
}
