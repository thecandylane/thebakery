// What was done here, by whom, and whether it worked: one line of JSON for each, in DATA/events/<month>.jsonl, only ever added to. Names and ids, never the words of a message, a note or a file;
// what goes in is cut short and passes the redaction. A line that cannot be written stops nothing.
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { redact } from '../node/redact.ts';
import type { Actor } from './may.ts';

export interface Event { v: 1; at: string; org: 'local'; actor: Actor; action: string; resource: string; ok: boolean; why?: string }
export type Log = (actor: Actor, action: string, resource: unknown, ok: boolean, why?: unknown) => void;
const short = (v: unknown, max = 200) => redact(String(v ?? '')).replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, max);
export function eventLog(data: string, now = () => new Date()): Log {
  const dir = join(data, 'events');
  return (actor, action, resource, ok, why) => {
    const at = now().toISOString(), e: Event = { v: 1, at, org: 'local', actor: { kind: actor.kind, id: short(actor.id, 100) }, action: short(action, 80), resource: short(resource), ok, ...(why ? { why: short(why) } : {}) };
    try { mkdirSync(dir, { recursive: true, mode: 0o700 }); appendFileSync(join(dir, `${at.slice(0, 7)}.jsonl`), JSON.stringify(e) + '\n', { mode: 0o600 }); } catch (x) { console.error('events:', (x as Error).message); }
  };
}
// Calls that only look, and those that come with every key or every second: they are asked like the others and not written down.
const LOOKS = new Set(['get', 'list', 'look', 'status', 'diff', 'dir', 'files', 'worktrees', 'branches', 'log', 'read', 'check', 'commitDiff', 'address', 'accounts', 'front', 'shop', 'programs']);
export const loud = (act: string, op: unknown): boolean => !['desk', 'folders', 'issues', 'dictate'].includes(act) && !(act === 'term' && op !== 'open' && op !== 'kill') && !LOOKS.has(String(op ?? ''));
