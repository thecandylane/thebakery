// Starting a helper so that a lost answer never makes a second one. The id is chosen here, so after an error the engine can be asked whether that chat exists.
import { createHash } from 'node:crypto';
import { TREE } from './done.ts';
import { CLOSED, exists } from './tell.ts';
import type { ToolAgent, ToolsPaseo } from './tools.ts';

const uuidOf = (key: string) => { const h = createHash('sha256').update(key).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };

// The end of a first turn may be told before the start has its answer. It waits here until the start knows whether that chat stays.
const starting = new Map<string, (() => void)[]>();
export const waitsForStart = (id: string, run: () => void): boolean => { const l = starting.get(id); l?.push(run); return !!l; };

// agent: the chat that exists now, also when `error` came. settle(true): what was told of it meanwhile counts; false: that chat is put away.
export interface Launched { agent: ToolAgent | null; error?: string; settle(stays: boolean): void }
export async function launch(paseo: ToolsPaseo, key: string, options: object): Promise<Launched> {
  const id = uuidOf(key), told: (() => void)[] = [];
  starting.set(id, told);
  const settle = (stays: boolean) => { starting.delete(id); if (stays) for (const run of told.splice(0)) run(); };
  const ask = { ...options, idempotencyKey: key, agentId: id };
  try {
    for (let again = false; ; again = true) {
      try { const made = await paseo.agents.create(ask); return { agent: made as ToolAgent, settle }; } catch (e) {
        const error = e instanceof Error ? e.message : String(e), agent = await exists(paseo, id);   // throws when nobody can tell
        if (agent || again) return { agent, error, settle };
        // Not there yet may mean that it is still being made. The same key joins that, and never makes a second one.
      }
    }
  } catch { settle(true); throw new Error('It may have started: look with bakery_look before you start it again'); }
}

// A chat whose job another one took over. A failed chat is never asked for its notes (desk/retire.ts), so it goes to the archive from here. Its work tree is the other one's now.
export async function putAway(paseo: ToolsPaseo, id: string, lead: string) {
  const h = paseo.agents.ref(id);
  await h.setMetadata?.({ [CLOSED]: lead, [TREE]: null }).catch(() => { /* the archive says it too */ });
  await h.archive?.().catch((e: Error) => console.error('helper archive:', e.message));
}
