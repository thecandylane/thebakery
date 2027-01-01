// When a chat goes on in another program, that program gets the chat's earlier work with the message: all that was said, the thoughts, each tool call (engine/server/past.ts). What does not fit is named by its step
// number, and bakery_past gives it. So every step is in the first message or readable, and a switch waits until that is so: a read that fails is tried again, and until it works the chat stays with the program it has.
// All that switch a chat come by here: never-stop.ts, and /live/switch of the page and the phone. Paseo adds the last 80 rows by itself and cannot be told not to (0.22.3, 0.23.2), so both arrive.
import { existsSync } from 'node:fs';
import { baseOf } from './limits.ts';
import { compactOwn, sentIn } from './fence.ts';
import { agentOf, askOf, chatOf, HANDED, rooms, workOf } from './paseo-link.ts';
import { atLevel } from './engine/server/compact.ts';
import type { Own } from './engine/server/compact.ts';
import { handover, sure } from './engine/server/past.ts';
import type { Entry, SentOf } from './engine/server/past.ts';

const PAGE = 200, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
// The owner waits for a switch by hand: about half a minute. The desk's own switch does not hold up the other chats: it tries for a moment, and never-stop.ts comes back to it with growing pauses.
export const PATIENT = [500, 1000, 2000, 4000, 8000, 12000], QUICK = [300, 900];
export class NotYet extends Error {}       // the earlier work cannot be read now: later it can
export class CannotTake extends Error {}   // this program could not read the rest

// The programs that are known to get the Bakery's tools from the engine, in a fence and without one. Any other takes a chat over only when all of it fits in the first message.
const CALLS = new Set(['claude', 'codex', 'grok', 'omp', 'opencode', 'pi', ...(process.env.DESK_TEST ? (process.env.DESK_TEST_CALLS ?? '').split(',') : [])]);
export const canCall = (program: string): boolean => CALLS.has(baseOf(program));

// How much, in characters, by what the program holds before it compacts. Of that, 75,000 tokens go for its own start (47,000 in Claude Code) and Paseo's part (25,000 at most); of the rest it may take two fifths,
// so there is room to work. 3.5 characters a token. Codex takes no message of more than a million characters, all parts together.
export function mostFor(program: string, window?: number, level = 0): number {
  const room = Math.min(atLevel(program, level) ?? Infinity, window ? window * 0.8 : Infinity);
  return Math.round(Math.min(700_000, Math.max(8000, ((Number.isFinite(room) ? room : 100_000) - 75_000) * 0.4) * 3.5));
}

type Read = (before?: { epoch: string; seq: number }) => Promise<any>;
// The whole timeline, the newest page first, or an error. A page that fails is tried again by itself. When the timeline was made anew or steps were taken back meanwhile (another epoch), it is read again from its end.
export async function whole(read: Read, pauses = PATIENT, wait = nap, tell?: () => void): Promise<{ entries: Entry[]; agent: any }> {
  const page = (b?: { epoch: string; seq: number }) => sure(async () => { const p = await read(b); if (!Array.isArray(p?.entries)) throw new Error('no entries'); return p; }, pauses, wait, tell);
  again: for (let round = 0; round < 6; round++) {
    if (round) { tell?.(); await wait(pauses[Math.min(round, pauses.length) - 1] ?? 0); }
    const first = await page(); let entries: Entry[] = first.entries, p = first;
    while (p.hasOlder) {
      const at = p.entries[0]?.seqStart ?? p.startCursor?.seq; if (at === undefined) continue again;
      const next = await page({ epoch: String(first.epoch), seq: at });
      if (next.reset || String(next.epoch) !== String(first.epoch) || !next.entries.length || next.entries[0].seqStart >= at) continue again;
      entries = [...next.entries, ...entries]; p = next;
    }
    return { entries, agent: first.agent };
  }
  throw new Error('it changes while it is read');
}

// What the chat says while its switch waits (never-stop.ts gives it to the page).
export const WAITING = 'Reading the earlier work', waits = new Map<string, string>();

export interface From { read: Read; size(host: string): Promise<Record<string, number>>; sent(host: string, id: string): Promise<SentOf | null>; agent(id: string): Promise<any>; work(id: string): Promise<any[]>; own(host: string, id: string): Promise<Own>; pauses: number[]; wait: typeof nap }
// What goes with the switch, ahead of what the owner attached. Nothing for a chat with no work in it. It throws when the earlier work cannot be had whole: then there is no switch.
export async function handed(id: string, host: string, to: { program: string; model?: string | null }, later = false, o: Partial<From> = {}): Promise<object[]> {
  const pauses = o.pauses ?? PATIENT, wait = o.wait ?? nap, tell = () => { waits.set(id, WAITING); }, had = waits.get(id), again = <T>(f: () => Promise<T>) => sure(f, pauses, wait, tell);
  try {
    let got: Awaited<ReturnType<typeof whole>>, sent: SentOf | null, a: any;
    try {
      got = await whole(o.read ?? ((b) => chatOf(id, PAGE, b, host)), pauses, wait, tell);
      if (!got.entries.length) return [];
      [sent, a] = await Promise.all([again(() => (o.sent ?? sentIn)(host, id)), again(() => (o.agent ?? agentOf)(id))]);
    } catch (e) { console.error(`handover ${id}: ${(e as Error).message}`); throw new NotYet(`The earlier work of this chat cannot be read now. It stays with ${baseOf(a?.provider ?? 'its program')}. Try again in a moment`); }
    const work = await (o.work ?? workOf)(id).catch(() => []), window = (await (o.size ?? rooms)(host).catch(() => ({} as Record<string, number>)))[`${to.program}/${to.model ?? ''}`];
    const { level } = await (o.own ?? compactOwn)(host, id);   // the new program starts with the chat's own number
    const open = [...(a?.pendingPermissions ?? []).map((p: any) => { const q = askOf(p); return `it had asked the owner: ${q.questions?.map((x: any) => x.q).join(' ') || [q.title, q.command].filter(Boolean).join(': ')}`; }),
      ...work.filter((w) => w.kind !== 'heartbeat').map((w) => `running in the background, and it may have ended with the change of program: ${String(w.title ?? w.description ?? w.command ?? w.kind ?? w.id)}`)];
    const made = handover(got.entries, { from: String(got.agent?.provider ?? a?.provider ?? 'another program'), to: to.program, most: mostFor(to.program, window, level), later, sent: sent ?? {}, open }); if (!made) return [];
    const all = !made.left.steps.length && !made.left.short.length && !later;
    // sent null: that machine's engine is older than this desk, or has nothing of the Bakery, and so no bakery_past. No other program would change that.
    if (!all && !sent) throw new NotYet('The engine there is older than this desk and cannot give the earlier steps yet. Press Update in the Fence pane first');
    if (!all && !canCall(to.program)) throw new CannotTake(`${baseOf(to.program)} cannot read the earlier steps of this chat, and they are too many for one message. Choose another program`);
    for (const gap = process.env.DESK_TEST && process.env.DESK_TEST_GAP; gap && existsSync(gap);) await nap(100);   // for the check: the time between the read and the switch
    return [{ type: 'text', mimeType: 'text/plain', contextKind: 'chat_history', title: HANDED, text: made.text }];
  } finally { if (had) waits.set(id, had); else waits.delete(id); }
}
