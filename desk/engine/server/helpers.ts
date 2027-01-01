// Reports from the helpers created by bakery_start. Paseo's own helpers have their own notices.
import { agentsOf, asAgent, leadOf, listOf, modeOfHelper, projectAt, type ToolAgent, type ToolsPaseo } from './tools.ts';
import { dropFailure, exists, failureOf, forget, failures, fromChat, hasQueued, holdFailure, markOf, oneOf, openTurn, recordReport, reportedBefore, stoppedAt, tellFailure, turnOver, wasReported } from './tell.ts';
import { CHECKING, DONE, KEEP, TREE, type Done } from './done.ts';
import { launch, putAway, waitsForStart } from './launch.ts';
import { lostLine, outOf } from './limits.ts';
import { awayIds, awayOf, leadRef } from './spread.ts';
import { inBaker } from './baker.ts';

export const HELPER = 'bakery.helper';   // made by bakery_start. Who hears of it is its parent of that moment, not the one that started it.
export const SMALL = 'bakery.small';     // fallback: the lead's program, until the first turn has ended. While it stands, the plugin replaces a chat whose plan ran out, and the desk leaves it alone.
interface Small { fallback?: string; note?: string }
type Outcome = { kind: 'completed' } | { kind: 'failed'; error: { message: string } } | { kind: 'canceled'; reason: string };
type End = { agent: unknown; turnId: string | null; outcome: Outcome };
type Row = { turnId?: string; seqStart?: number; item?: any };
const WORDS = 4000, CUT_OFF = 'The engine started again during its turn';

// What was written to a chat. The engine keeps the message of another chat, so also the job a helper starts with, as a tool entry of its own (agent-messages/envelope.js).
const engineEntry = (item: any) => item?.type === 'tool_call' && String(item.callId ?? '').startsWith('paseo-');
const writtenTo = (item: any): string | null => item?.type === 'user_message' ? String(item.text ?? '') : engineEntry(item) ? String(item.agentMessage?.text ?? item.detail?.text ?? '') : null;

async function page(paseo: ToolsPaseo, id: string, cursor?: unknown): Promise<{ rows: Row[]; before?: unknown }> {
  const p: any = await paseo.agents.ref(id).timeline.refetch({ direction: cursor ? 'before' : 'tail', ...(cursor ? { cursor } : {}), limit: 1, wholeTurns: true });
  return { rows: listOf<Row>(p, 'entries', 'rows'), before: p?.hasOlder ? p.startCursor : undefined };
}
// The turn by its id: the next one may have begun. The engine may also tell of an end a moment before its rows can be read.
async function turnRows(paseo: ToolsPaseo, id: string, turn: string): Promise<Row[]> {
  for (let look = 0; look < 2; look++) {
    if (look) await new Promise((r) => setTimeout(r, 300));
    let p = await page(paseo, id);
    for (let i = 0; i < 20; i++) {
      const rows = p.rows.filter((r) => r.turnId === turn);
      if (rows.length) return rows;
      if (!p.before) break;
      p = await page(paseo, id, p.before);
    }
  }
  return [];
}
// A turn the program refused has no id. Its message and the engine's error stand at the end of the chat.
const refusedRows = async (paseo: ToolsPaseo, id: string): Promise<Row[]> => { const { rows } = await page(paseo, id); return rows.slice(Math.max(0, rows.findLastIndex((r) => writtenTo(r.item) !== null))); };
const refusedKey = (rows: Row[]) => 'refused:' + String(rows[0]?.item?.messageId ?? rows[0]?.item?.callId ?? rows[0]?.seqStart ?? '');

const marked = (a: ToolAgent) => !!a.parentAgentId && !!a.metadata?.[HELPER];
// The engine's own "closed" only means that it let the program go.
const inactive = (a: ToolAgent) => !!a.archivedAt || !!markOf(a);
const saving = (text: string) => text.startsWith('Save what a later session would otherwise find out again.') || text.startsWith('Save this note from a chat you started');
const engineError = (text: unknown) => /^\[System Error\]/.test(String(text ?? ''));
// It failed before it said or did anything: it did not start, whether the engine gave that turn an id (a program behind ACP) or not.
const didNothing = (rows: Row[]) => !rows.some((r) => (r.item?.type === 'tool_call' && !engineEntry(r.item)) || (r.item?.type === 'assistant_message' && !engineError(r.item.text) && String(r.item.text ?? '').trim()));
const clip = (s: string, n: number) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
function called(rows: Row[], name: string, id: string) {
  return rows.some(({ item: i }) => {
    if (i?.type !== 'tool_call' || !String(i.name ?? '').endsWith(name) || ['failed', 'canceled'].includes(i.status)) return false;
    let input = i.detail?.input ?? i.input;
    if (typeof input === 'string') try { input = JSON.parse(input); } catch { return false; }
    input = input?.arguments ?? input?.args ?? input;
    return (input?.id ?? input?.agentId) === id;
  });
}
// The last message of the turn, not every line said on the way. The engine writes its own errors as messages too.
export function lastWords(rows: Row[], max = WORDS): string {
  const said = rows.filter((r) => r.item?.type === 'assistant_message' && !engineError(r.item.text) && String(r.item.text ?? '').trim()), last = said.at(-1)?.item;
  if (!last) return '';
  return clip((last.messageId ? said.filter((r) => r.item.messageId === last.messageId) : said.slice(-1)).map((r) => String(r.item.text)).join('').trim(), max);
}

const ending = new Set<string>();
export async function helperEnded(home: string, paseo: ToolsPaseo, event: End, cut = false): Promise<void> {
  const hook = asAgent(event.agent), turn = event.turnId;
  if (turn && event.outcome.kind === 'canceled' && !hook.parentAgentId) stoppedAt(hook.id, turn);
  if (!marked(hook)) return;
  if (waitsForStart(hook.id, () => void helperEnded(home, paseo, event, cut).catch((e) => console.error('helper report:', e.message)))) return;
  const key = home + '\0' + hook.id + '\0' + (turn ?? '');
  if (ending.has(key)) return;
  ending.add(key);
  try { await reportEnd(home, paseo, hook, turn, event.outcome, cut); } finally { ending.delete(key); }
}
async function reportEnd(home: string, paseo: ToolsPaseo, hook: ToolAgent, turnId: string | null, outcome: Outcome, cut: boolean) {
  turnOver(hook.id);
  const kid = await oneOf(paseo, hook.id);
  if (!kid || !marked(kid)) return;
  const lead = await oneOf(paseo, kid.parentAgentId!);
  if (!lead || inactive(lead) || (projectAt(kid.cwd, home) !== projectAt(lead.cwd, home) && !inBaker(home, lead.cwd))) return;
  const said = kid.metadata?.[DONE] as Done | undefined;
  if (said?.text) {
    const key = 'done:' + said.turn, note = (kid.metadata?.[SMALL] as Small | undefined)?.note;
    if (!wasReported(kid.id, key)) recordReport(kid.id, key, { to: lead.id, from: kid.id, at: Date.now(), report: kid.id + ':' + key, text: fromChat(kid, ['Done.', note, said.text, said.line].filter(Boolean).join('\n')) });
    if (said.turn === turnId) { dropFailure(kid.id); recordReport(kid.id, said.turn); return; }
  }
  if (inactive(kid)) return;
  if (awayOf(kid.id) && kid.metadata?.[CHECKING]) throw new Error('Its check runs');   // the next look
  const rows = turnId ? await turnRows(paseo, kid.id, turnId) : await refusedRows(paseo, kid.id), turn = turnId ?? refusedKey(rows);
  // There the plugin cleans up before it says what went: the next look has it. A call that was refused is no done, and that turn is told as it is after a while.
  if (awayOf(kid.id) && rows.some((r) => r.item?.type === 'tool_call' && String(r.item.name ?? '').endsWith('bakery_done')) && Date.now() - Date.parse(kid.updatedAt ?? '') < 180_000) throw new Error('It is being cleaned up');
  if (failureOf(kid.id) && failureOf(kid.id)!.turn !== turn && !kid.waitingOn) dropFailure(kid.id);   // it went on after that failure: this end is the news
  const small = kid.metadata?.[SMALL] as Small | undefined, prompt = rows.map((r) => writtenTo(r.item)).find((t) => t !== null) ?? '';
  const error = outcome.kind === 'failed' ? outcome.error.message : '';
  let note = small?.note ?? '';
  if (small?.fallback && !wasReported(kid.id, turn)) {
    const out = outOf(error) !== null, takeOver = outcome.kind === 'failed' && !cut && !reportedBefore(kid.id, turn) && prompt && (out || (didNothing(rows) && !lostLine(error)));
    if (takeOver) {
      if (await replace(home, paseo, kid, lead, small.fallback, turn, prompt, out, lastWords(rows, 1000))) return;
      note = 'The small job’s program ' + (out ? 'ran out of its plan' : 'did not start') + ', and the lead’s program could not start.';
    }
    // From here it is a helper like any other: when its plan runs out later, the desk moves it on.
    await paseo.agents.ref(kid.id).setMetadata?.({ [SMALL]: { ...small, fallback: '' } }).catch(() => { /* the receipts say it too */ });
  }
  if (kid.waitingOn || wasReported(kid.id, turn)) return;
  if (saving(prompt) || called(rows, 'bakery_tell', lead.id) || (outcome.kind === 'canceled' && called((await page(paseo, lead.id)).rows, 'cancel_agent', kid.id))) {
    recordReport(kid.id, turn); return;
  }
  const words = lastWords(rows), status = outcome.kind === 'completed' ? 'Its turn ended. It has not said it is done.' : outcome.kind === 'failed' ? 'Failed: ' + clip(error, 1000) : 'Stopped.';
  const held = { to: lead.id, from: kid.id, at: Date.now(), report: kid.id + ':' + turn, text: fromChat(kid, status + (note ? '\n' + note : '') + (words ? '\n' + words : '')) };
  // The desk wakes or moves a chat whose plan ran out or whose network went (desk/never-stop.ts), and the engine may resume one it cut off.
  if (outcome.kind === 'failed' && (cut || outOf(error) !== null || lostLine(error))) holdFailure(kid.id, turn, held, cut);
  else recordReport(kid.id, turn, held);
}
// The key and the id come from the failed turn: the same failure seen again after a reload starts no second one.
async function replace(home: string, paseo: ToolsPaseo, kid: ToolAgent, lead: ToolAgent, fallback: string, turn: string, prompt: string, out: boolean, words: string): Promise<boolean> {
  try {
    const { config, mark } = await modeOfHelper(home, paseo, fallback, kid.cwd, lead, await leadOf(paseo, lead.id, true)), program = kid.model && !kid.provider.includes('/') ? kid.provider + '/' + kid.model : kid.provider;
    const note = program + (out ? ' ran out of its plan' : ' did not start') + '. Small job done with the lead’s program (' + fallback + '), replacing helper ' + kid.id + '.' + (words ? '\nBefore that it had said: ' + words : '');
    const made = await launch(paseo, 'bakery-small-' + kid.id + '-' + turn, {
      config: { provider: fallback, ...config }, cwd: kid.cwd, parent: leadRef(lead.id), title: kid.title ?? undefined, prompt, ...(kid.workspaceId ? { workspaceId: kid.workspaceId } : {}),
      metadata: { [HELPER]: lead.id, ...(kid.metadata?.[TREE] ? { [TREE]: kid.metadata[TREE] } : {}), ...(kid.metadata?.[KEEP] ? { [KEEP]: true } : {}), ...mark, [SMALL]: { fallback: '', note } },
    });
    if (made.agent) recordReport(kid.id, turn);
    made.settle(!!made.agent);
    if (!made.agent) return false;
    await putAway(paseo, kid.id, lead.id);
    return true;
  } catch { return false; }
}

// Which chats each desk will still go on with, as it said last. A desk says so once a minute, and at once when that changes.
// there: the owner was at the Mac of that desk then. Nothing else of what they do is said.
const desks = new Map<string, { at: number; goes: Set<string>; there: boolean }>();
export const ALONE = 5 * 60_000;   // with no desk that could go on with it, a failure is told after this
const FRESH = 150_000, SEEN = 10_000;   // SEEN: the desk's list of chats may be some seconds old
export const deskSaid = (desk: string, goes: string[], now = Date.now(), there = false) => { desks.set(desk, { at: now, goes: new Set(goes), there }); for (const [id, d] of desks) if (now - d.at > FRESH) desks.delete(id); };
// When a desk last said that the owner is at it; undefined when none does, or not lately.
export const ownerThere = (now = Date.now()): number | undefined => { const at = Math.max(0, ...[...desks.values()].filter((d) => d.there && now - d.at < FRESH).map((d) => d.at)); return at || undefined; };
export async function releaseFailures(paseo: ToolsPaseo, now = Date.now()) {
  for (const [id, f] of failures()) try {
    const up = [...desks.values()].filter((d) => now - d.at <= FRESH);
    if (up.some((d) => d.goes.has(id)) || (up.length ? up.some((d) => d.at < f.at + SEEN) : now - f.at < ALONE)) continue;
    const kid = await oneOf(paseo, id);
    if (!kid) continue;   // gone for good: forgetGone drops it
    if (inactive(kid) || !kid.parentAgentId) { dropFailure(id); continue; }
    if (kid.activeTurn || kid.status === 'initializing' || (kid.status === 'running' && !f.cut) || await hasQueued(paseo, id)) continue;
    if (failureOf(id)?.turn === f.turn) tellFailure(id, kid.parentAgentId, now);
  } catch { /* the next look */ }
}

export const helperBegan = (agent: unknown, turn: string | null) => { const a = asAgent(agent); if (turn && marked(a)) openTurn(a.id, turn); };

// The plugin receives its first engine handle through a hook or RPC. Look back once then.
// A held Paseo queue is the durable indication that Stop was pressed.
export async function recoverHelpers(home: string, paseo: ToolsPaseo) {
  const all = await agentsOf(paseo);
  const tried = await Promise.allSettled(all.filter((a) => marked(a) && !inactive(a) && !a.waitingOn && !awayOf(a.id)).map(async (listed) => lookBack(home, paseo, await oneOf(paseo, listed.id) ?? listed)));
  if (tried.some((r) => r.status === 'rejected')) throw new Error('Could not recover all helper reports');
}
// No hook tells here of the turns of a helper on another machine: it is looked at every few seconds, and read when something changed. The receipts keep one end from being told twice.
const looked = new Map<string, string>();
let watching = false;
export async function watchAway(home: string, paseo: ToolsPaseo) {
  if (watching) return;
  watching = true;
  try {
    await Promise.all(awayIds().map(async (id) => {
      try {
        const a = await exists(paseo, id);   // throws when that machine does not answer: the next look
        if (a?.archivedAt && a.metadata?.[DONE]) await helperEnded(home, paseo, { agent: a, turnId: (a.metadata[DONE] as Done).turn, outcome: { kind: 'completed' } });
        if (!a || a.archivedAt) { looked.delete(id); forget(id); return; }
        if (a.status === 'running' || a.waitingOn || looked.get(id) === a.updatedAt) return;
        await lookBack(home, paseo, a); if (a.updatedAt) looked.set(id, a.updatedAt);
      } catch { /* the next look */ }
    }));
  } finally { watching = false; }
}
async function lookBack(home: string, paseo: ToolsPaseo, a: ToolAgent) {
  if (a.activeTurn || a.status === 'initializing') return;   // it is at work: its end is told
  const rows = (await page(paseo, a.id)).rows, open = openTurn(a.id), turnId = open ?? rows.at(-1)?.turnId ?? null;
  if (!rows.length) return;
  // The engine keeps a chat it was stopped under as "running" or "closed". Only the turn that was open says that it was cut off.
  if (open || a.status === 'running') return helperEnded(home, paseo, { agent: a, turnId, outcome: { kind: 'failed', error: { message: CUT_OFF } } }, true);
  const last = rows.at(-1)!.item, queue = await paseo.agents.ref(a.id).queue?.list().catch(() => null) as any;
  const error = a.status === 'error' ? a.lastError ?? 'The turn failed' : engineError(last?.text) ? String(last.text).replace(/^\[System Error\]\s*/, '') : '';
  if (!turnId && !error) return;
  await helperEnded(home, paseo, { agent: a, turnId, outcome: error ? { kind: 'failed', error: { message: error } } : queue?.held ? { kind: 'canceled', reason: 'stopped' } : { kind: 'completed' } });
}
