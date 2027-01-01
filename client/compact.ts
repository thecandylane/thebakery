// Pure: what the thread, the ring and the desk read of a compaction, and the desk's block of rules in a message.
// Paseo (0.22.3, 0.23.2) gives a start and an end as two entries, never says that one failed, and gives no summary.

// A message that is a command of the program, not words.
export const COMMAND = /^\/[\w:.-]+(\s|$)/;
// Codex, Oh My Pi and Pi say a failure as words of the chat.
export const FAILED = /^\s*(?:\[Error\]\s*)?Failed to compact context/i;
export interface Compaction { from: number; end?: number; state: 'running' | 'done' | 'failed'; pre?: number; post?: number; ms?: number }

// What the chat did itself: a message of another chat (a `paseo-` tool entry) is no sign that it went on.
export const isWork = (item: any): boolean => item?.type === 'assistant_message' || item?.type === 'reasoning' || item?.type === 'todo' || (item?.type === 'tool_call' && !String(item.callId ?? '').startsWith('paseo-'));

// One row for each compaction, and which entries belong to it (by their place in the list).
export function compactions(entries: readonly { at: number; item: any }[], working: boolean): { list: Compaction[]; of: Map<number, Compaction> } {
  const list: Compaction[] = [], of = new Map<number, Compaction>();
  let open: { c: Compaction; i: number } | null = null, last: Compaction | null = null;
  const fail = () => { if (open) { open.c.state = 'failed'; open = null; } };
  entries.forEach(({ at, item }, i) => {
    if (item?.type === 'compaction') {
      if (item.status === 'loading') {
        fail();
        const c: Compaction = { from: at, state: 'running' };
        list.push(c); of.set(i, c); open = { c, i };
      } else if (item.status === 'completed') {
        const c: Compaction = open?.c ?? { from: at, state: 'done' };
        if (!open) list.push(c);
        Object.assign(c, { end: at, state: 'done', ...(item.preTokens > 0 ? { pre: item.preTokens } : {}), ...(item.postTokens > 0 ? { post: item.postTokens } : {}), ...(item.ms > 0 ? { ms: item.ms } : {}) });
        of.set(i, c); open = null; last = c;
      }
    } else if (item?.type === 'assistant_message' && FAILED.test(String(item.text ?? ''))) {
      const c: Compaction = open?.c ?? last ?? { from: at, state: 'failed' };
      if (!open && !last) list.push(c);
      c.state = 'failed'; of.set(i, c); open = null; last = null;
    } else if (isWork(item)) { fail(); last = null; }
  });
  // still open at the end: it runs while the turn does
  const o = open as { c: Compaction } | null;
  if (o && !working) o.c.state = 'failed';
  return { list, of };
}

const k = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
export const tokens = (n?: number): string => (n ? `${k(n)} tokens` : '');
// An estimate that still grows: one decimal below 10k.
export const about = (n?: number): string => (n ? `~${n >= 1000 && n < 9950 ? `${Math.round(n / 100) / 10}k` : k(n)} tokens` : '');
export const sizes = (pre?: number, post?: number): string => (pre && post ? `${k(pre)} to ${k(post)} tokens` : '');

// The programs that know /compact themselves. Any other says so in its list of commands, or has no button.
export const compacts = (runtime: string): boolean => ['claude', 'codex', 'omp', 'opencode', 'pi'].includes(runtime);
// The programs where the Bakery sets the number (engine/server/compact.ts), so the owner can choose it for one chat.
export const setsAt = (runtime: string): boolean => /^(claude|codex|omp)(-|$)/.test(runtime);
// Claude Code compacts this far below the window it has (its own /context: "Autocompact buffer 33k"). Where the Bakery sets the chat it is given that much more (engine/server/compact.ts).
export const CLAUDE_KEEPS = 33_000;

// The desk's word, ahead of the owner's in one message or alone in one. The thread draws it as a quiet row.
export const MARK = "From the Bakery's desk, not from the owner, and not a new request.";
const END = '(End of the rules.)';
// how: ahead of the owner's message (nothing), alone into a turn that goes on, or at the start of the chat that goes on from this one.
export const giveText = (rules: readonly string[], how: 'ahead' | 'turn' | 'fresh' = 'ahead'): string =>
  `${MARK} ${how === 'fresh' ? 'This chat goes on from an earlier one. These are rules the owner gave there' : 'This chat was compacted. These are rules the owner gave in this chat'}, word for word; they still stand.\n${rules.map((r) => `- ${r}`).join('\n')}${how === 'fresh' ? '' : '\nWhat else was said and done before: the tool bakery_past reads the earlier steps of this chat, where you have it.'}\n${END}${how === 'turn' ? '\nDo not answer this: go on with what you were doing.' : ''}`;
export function splitRules(text: string): { rules: string[]; rest: string } | null {
  if (!text.startsWith(MARK)) return null;
  const lines = text.split('\n'), end = lines.indexOf(END);
  if (end < 0) return null;
  const after = lines.slice(end + 1);
  if (after[0] === 'Do not answer this: go on with what you were doing.') after.shift();
  return { rules: lines.slice(1, end).filter((l) => l.startsWith('- ')).map((l) => l.slice(2)), rest: after.join('\n').trim() };
}

// The desk's block and nothing of the owner's with it: not a message they wrote.
export const desksAlone = (text: string): boolean => splitRules(text)?.rest === '';

// The one button beside a red ring: Compact where the program can, else Go on fresh. wait: pressed, or not yet possible.
export interface Offer { kind: 'compact' | 'fresh'; label: string; wait?: boolean }
export function offerOf(o: { crit: boolean; can: boolean; fresh: boolean; busy: boolean; queued: boolean; running: boolean }): Offer | undefined {
  if (!o.crit) return undefined;
  if (o.can) return o.running ? undefined : o.queued ? { kind: 'compact', label: 'after this turn', wait: true } : { kind: 'compact', label: 'Compact' };
  return o.fresh ? { kind: 'fresh', label: o.busy ? 'after this turn' : 'Go on fresh', ...(o.busy ? { wait: true } : {}) } : undefined;
}

// The ring: how full, of the window or of where the chat compacts, whichever comes first. Red means "compacts soon"; the tip says both numbers.
type Usage = { ctx?: number; max?: number; cost?: number } | undefined | null;
export function ringOf(u: Usage, at?: number, program = ''): { pct: number; level: '' | 'warn' | 'crit'; tip: string; of: string } | null {
  if (!u || typeof u.ctx !== 'number' || typeof u.max !== 'number' || !(u.max > 0)) return null;
  const set = at !== undefined && at < u.max, to = set ? at : u.max;
  const pct = Math.max(0, Math.min(100, Math.round((u.ctx / to) * 100)));
  const soon = program === 'claude' ? Math.min(to, u.max - CLAUDE_KEEPS) : to, near = (u.ctx / soon) * 100;
  return { pct, level: near > 90 ? 'crit' : near > 70 ? 'warn' : '', of: `${k(u.ctx)} of ${k(to)}`, tip: `${u.ctx} / ${to} tokens${set ? `, where it compacts · window ${u.max}` : ''}${typeof u.cost === 'number' ? ` · $${u.cost.toFixed(2)}` : ''}` };
}
