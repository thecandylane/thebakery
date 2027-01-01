// Tell a helper this chat started, or the chat that started this one. Close a helper: the desk archives it once its notes are saved.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { asksOf } from './cards.ts';
import { openFlow } from './flowtool.ts';
import { tidyNow, treeOf } from './done.ts';
import { dirtyFiles } from './repo.ts';
import { awayOf, dropAway } from './spread.ts';
import { agentsOf, asAgent, clean, listOf, projectAt, type ToolAgent, type ToolsPaseo } from './tools.ts';

export const CLOSED = 'bakery.closed';
const MAX = 8000, HOUR = 3600000, CAP = 20;
const FROM = /^From .+, another chat, not the owner:/i;
const TAG = /<(?=\/?(?:system(?:[_-][a-z]+)?|assistant|user|tool|invoke|function)\b)/gi;
const SAVE = 'Save what a later session would otherwise find out again.';
const LEAD_SAVE = 'Save this note from a chat you started';
// Once at the end of what a helper says to its lead. client/told.ts takes it out again, and a turn that ends so is no news for the owner (desk/retire.ts).
const NOTED = '\n\nIf the owner need not know or decide anything here, end your turn with only: Noted';

export async function oneOf(paseo: ToolsPaseo, id: string): Promise<ToolAgent | null> {
  try { const h = paseo.agents.ref(id); await h.refresh(); const a = h.current(); if (a) return asAgent(a); } catch { /* the list is the fallback */ }
  return (await agentsOf(paseo)).find((a) => a.id === id) ?? null;
}
const gone = (a: ToolAgent | null) => !a || !!a.archivedAt;
const pairOf = (a: string, b: string) => a < b ? a + '\0' + b : b + '\0' + a;
export const markOf = (a: ToolAgent) => String(a.labels?.[CLOSED] ?? a.metadata?.[CLOSED] ?? '');

export interface Held { to: string; from: string; text: string; at: number; report?: string; batch?: string }
interface Book { held: Held[]; rates: Record<string, number[]>; marked: Record<string, string>; reported: Record<string, string[]>; stopped: Record<string, string>; failed: Record<string, Failure>; open: Record<string, string> }
// failed: an end the lead does not hear of yet, because the chat may go on. open: the turn a helper is in, so an end the engine never told is seen after its restart.
export interface Failure { turn: string; at: number; held: Held; cut?: boolean }   // cut: the engine stopped under it, and may still call it running
const fresh = (): Book => ({ held: [], rates: {}, marked: {}, reported: {}, stopped: {}, failed: {}, open: {} });
let home = '';
let book = fresh();
const fileOf = () => join(home, 'bakery-fence', 'tells.json');
const keep = () => {
  if (!home) throw new Error('The message did not go out');
  mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 });
  writeFileSync(fileOf() + '.new', JSON.stringify(book), { mode: 0o600 });
  renameSync(fileOf() + '.new', fileOf());
};
export function bindTells(at: string) {
  home = at;
  try {
    const raw = existsSync(fileOf()) ? JSON.parse(readFileSync(fileOf(), 'utf8')) : {};
    book = { held: Array.isArray(raw?.held) ? raw.held.filter((h: Held) => h?.to && h?.from && typeof h.text === 'string') : [], rates: raw?.rates && typeof raw.rates === 'object' ? raw.rates : {}, marked: raw?.marked && typeof raw.marked === 'object' && !Array.isArray(raw.marked) ? raw.marked : {}, reported: raw?.reported ?? {}, stopped: raw?.stopped ?? {}, failed: raw?.failed ?? {}, open: raw?.open ?? {} };
  } catch { book = fresh(); }
}
export const heldOf = (id: string) => book.held.filter((h) => h.to === id);
export const markedOf = (id: string) => Object.hasOwn(book.marked, id);
const unmark = (id: string) => { delete book.marked[id]; };

export const scrub = (text: string) => text.split(/\r\n|\r|\n|\u2028|\u2029/).map((l) => FROM.test(l.trim()) ? l.replace(/From /i, 'From: ') : l).join('\n').replace(TAG, '&lt;');
function counted(a: string, b: string, now: number) {
  const key = pairOf(a, b), recent = (book.rates[key] ?? []).filter((t) => now - t < HOUR);
  book.rates[key] = recent;
  return recent.length;
}
function count(a: string, b: string, now: number) {
  const key = pairOf(a, b);
  book.rates[key] = [...(book.rates[key] ?? []).filter((t) => now - t < HOUR), now];
}
export async function hasQueued(paseo: ToolsPaseo, id: string): Promise<boolean> {
  try {
    const raw = await paseo.agents.ref(id).queue?.list();
    const items = listOf<any>(raw, 'items', 'list');
    return items.some((x) => (x?.value ?? x)?.state === 'queued' || x?.state === 'queued');
  } catch { return false; }
}
const waiting = (a: ToolAgent) => !!(a.waitingOn || a.pendingPermissions?.length || a.status === 'waiting' || asksOf(a.id).length || openFlow(a.id));
// Someone still wants something of it: a question of its own, a message that waits. Not by waitingOn, which also counts what runs in the background.
export const wanted = async (paseo: ToolsPaseo, a: ToolAgent) => !!(a.pendingPermissions?.length || a.status === 'waiting' || asksOf(a.id).length || openFlow(a.id) || heldOf(a.id).length) || await hasQueued(paseo, a.id);
const working = (a: ToolAgent) => a.status === 'running' || a.status === 'initializing';
async function busy(paseo: ToolsPaseo, a: ToolAgent) { return working(a) || waiting(a) || heldOf(a.id).length > 0 || await hasQueued(paseo, a.id); }
async function ready(paseo: ToolsPaseo, a: ToolAgent) { return !working(a) && !waiting(a) && !await hasQueued(paseo, a.id); }
async function sendNow(paseo: ToolsPaseo, id: string, text: string, messageId?: string) {
  const ref = paseo.agents.ref(id);
  if (!ref.send) throw new Error('The message did not go out');
  await ref.send(text, { activeTurnBehavior: 'queue', ...(messageId ? { messageId } : {}) });
}
const dropHeld = (h: Held) => { const i = book.held.indexOf(h); if (i >= 0) book.held.splice(i, 1); };

// The turn key and its held message land in one write. Reports never spend the tell allowance.
export const wasReported = (id: string, turn: string) => (book.reported[id] ?? []).includes(turn);
export function recordReport(id: string, turn: string, held?: Held) {
  if (wasReported(id, turn)) return;
  const old = book.reported[id];
  book.reported[id] = [...(old ?? []), turn].slice(-50);
  if (held) book.held.push(held);
  try { keep(); } catch (e) {
    if (old) book.reported[id] = old; else delete book.reported[id];
    if (held) dropHeld(held);
    throw e;
  }
}
export const reportedBefore = (id: string, turn: string) => (book.reported[id] ?? []).some((t) => t !== turn);
export function stoppedAt(id: string, turn: string) { book.stopped[id] = turn; keep(); }
export const failures = () => Object.entries(book.failed);
export const failureOf = (id: string): Failure | undefined => book.failed[id];
export function holdFailure(id: string, turn: string, held: Held, cut = false) {
  if (wasReported(id, turn)) return;
  book.failed[id] = { turn, at: held.at, held, ...(cut ? { cut } : {}) };
  try { recordReport(id, turn); } catch (e) { delete book.failed[id]; throw e; }
}
export function dropFailure(id: string) { if (book.failed[id]) { delete book.failed[id]; keep(); } }
export function tellFailure(id: string, to: string, now: number) { const f = book.failed[id]; if (!f) return; delete book.failed[id]; book.held.push({ ...f.held, to, at: now }); keep(); }
export function openTurn(id: string, turn?: string): string | undefined { if (turn && book.open[id] !== turn) { book.open[id] = turn; keep(); } return book.open[id]; }
export function turnOver(id: string) { if (book.open[id]) { delete book.open[id]; keep(); } }

// The receipts of a chat that is archived or gone. What it still has to say to its lead goes out.
export function forget(id: string) {
  let had = false; dropAway(id);
  for (const list of [book.reported, book.stopped, book.failed, book.open]) if (Object.hasOwn(list, id)) { delete list[id]; had = true; }
  if (had) keep();
}
// The chat, or null when the engine says it has none. Throws when the engine does not say.
export async function exists(paseo: ToolsPaseo, id: string): Promise<ToolAgent | null> {
  const h = paseo.agents.ref(id);
  try { await h.refresh(); } catch (e) { if (!/not found|no such|unknown agent/i.test((e as Error).message)) throw e; return null; }
  const a = h.current(); return a ? asAgent(a) : null;
}
export async function forgetGone(paseo: ToolsPaseo) {
  const ids = new Set([book.reported, book.stopped, book.failed, book.open].flatMap((list) => Object.keys(list)));
  if (!ids.size) return;
  const here = new Map((await agentsOf(paseo)).map((a) => [a.id, a]));
  for (const id of ids) try { const a = here.get(id) ?? await exists(paseo, id); if (gone(a)) forget(id); } catch { /* it cannot say now: the next look */ }
}
async function reportReady(paseo: ToolsPaseo, id: string) {
  const queue = await paseo.agents.ref(id).queue?.list() as any;
  if (queue?.held) return false;
  const stopped = book.stopped[id];
  if (!stopped) return true;
  const page = await paseo.agents.ref(id).timeline.refetch({ direction: 'tail', limit: 40, wholeTurns: true });
  const rows = listOf<any>(page, 'entries', 'rows');
  const after = rows.slice(rows.findLastIndex((e) => e.turnId === stopped) + 1);
  if (!after.some((e) => {
    if (!e.turnId || e.item?.type !== 'user_message') return false;
    const text = String(e.item.text ?? '');
    return !FROM.test(text) && !text.startsWith(SAVE) && !text.startsWith(LEAD_SAVE) && !text.startsWith('The plan is back.') && !text.startsWith('The network was away for a while.');
  })) return false;
  delete book.stopped[id]; keep(); return true;
}
const delivering = new Set<string>();
async function flushTo(paseo: ToolsPaseo, id: string) {
  if (delivering.has(id)) return;
  delivering.add(id);
  try {
    const other = await oneOf(paseo, id);
    const all = heldOf(id);
    if (gone(other)) { all.forEach(dropHeld); keep(); return; }
    if (!await ready(paseo, other!)) return;
    // A blocked report must not block an ordinary tell to this chat.
    const reports = all.filter((h) => h.report);
    const first = all.find((h) => !h.report) ?? reports[0];
    if (!first) return;
    if (first.report && !await reportReady(paseo, id)) return;
    if (first.report && !first.batch && Date.now() - Math.max(...reports.map((h) => h.at)) < 2000) return;
    const batch = first.report ? reports.filter((h) => h.batch === first.batch) : [first];
    const key = first.report ? first.batch ?? 'bakery-report-' + createHash('sha256').update(batch.map((h) => h.report).join('\0')).digest('hex') : undefined;
    if (key) { for (const h of batch) h.batch = key; keep(); }
    await sendNow(paseo, id, batch.map((h) => h.text).join('\n\n') + (first.report && batch.every((h) => h.from !== id) ? NOTED : ''), key);
    batch.forEach(dropHeld); keep();
  } catch { /* stays held for the next try */ } finally { delivering.delete(id); }
}
export async function flushTells(paseo: ToolsPaseo) {
  if (!home || !paseo?.agents?.ref) return;
  await Promise.all([...new Set(book.held.map((h) => h.to))].map((id) => flushTo(paseo, id)));
}

// The row in the chat reads the other chat's name here when the page does not know it (client/paseo-chat.ts).
const nameOf = (a: ToolAgent) => a.title && clean(a.title) ? '\nChat: ' + clean(a.title) : '';

export const fromChat = (me: ToolAgent, words: string) => 'From ' + clean(me.title || 'chat').replace(TAG, '&lt;') + ' (' + me.id + '), another chat, not the owner:\n' + scrub(words);
function mayTalk(me: ToolAgent, other: ToolAgent, dir: string) {
  if (me.baker) return true;   // the owner's assistant steers every chat; what it says is marked as another chat's all the same
  if (projectAt(other.cwd, dir) !== projectAt(me.cwd, dir)) return false;
  return other.parentAgentId === me.id || me.parentAgentId === other.id;
}

export async function tell(dir: string, paseo: ToolsPaseo, me: ToolAgent, o: { id: string; text: string }): Promise<string> {
  const id = String(o.id ?? '').trim(), raw = String(o.text ?? '');
  if (!id) throw new Error('No such chat');
  if (!raw.trim()) throw new Error('A message');
  if (raw.length > MAX) throw new Error('The message is over 8,000 characters');
  const other = await oneOf(paseo, id);
  if (gone(other) || !mayTalk(me, other!, dir)) throw new Error('No such chat');
  const now = Date.now();
  if (counted(me.id, other!.id, now) >= CAP) throw new Error('Too many messages between these chats, ask the owner');
  const body = fromChat(me, raw) + (me.parentAgentId === other!.id ? NOTED : '');
  count(me.id, other!.id, now);
  await clearClosed(paseo, other!.id);
  if (await busy(paseo, other!)) {
    book.held.push({ to: other!.id, from: me.id, text: body, at: now });
    try { keep(); } catch { book.held.pop(); throw new Error('The message did not go out'); }
    await toldLead(paseo, me, other!);
    return 'It waits until that chat is free.' + nameOf(other!);
  }
  try { keep(); await sendNow(paseo, other!.id, body); }
  catch { throw new Error('The message did not go out'); }
  await toldLead(paseo, me, other!);
  return 'Told.' + nameOf(other!);
}

async function toldLead(paseo: ToolsPaseo, me: ToolAgent, other: ToolAgent) {
  if (me.parentAgentId !== other.id) return;
  const current = await oneOf(paseo, me.id);
  if (current?.activeTurn?.turnId) recordReport(me.id, current.activeTurn.turnId);
}

export async function clearClosed(paseo: ToolsPaseo, id: string) {
  try {
    const h = paseo.agents.ref(id) as any;
    await h.refresh?.();
    const a = h.current?.();
    if (!a || !markOf(asAgent(a))) { if (markedOf(id)) { unmark(id); try { keep(); } catch { /* */ } } return; }
    if (h.setMetadata) await h.setMetadata({ [CLOSED]: null });
    unmark(id); try { keep(); } catch { /* */ }
  } catch { /* the mark stays until the next try */ }
}

async function lastSaid(paseo: ToolsPaseo, id: string): Promise<{ key: string; text: string } | null> {
  const page = await paseo.agents.ref(id).timeline.refetch({ direction: 'tail', limit: 1, wholeTurns: true });
  const rows = listOf<{ seqStart?: number; item?: { type?: string; text?: string; messageId?: string } }>(page, 'entries', 'rows');
  const last = rows.findLast((e) => e.item?.type === 'user_message');
  return last ? { key: String(last.item!.messageId ?? last.seqStart ?? ''), text: String(last.item!.text ?? '') } : null;
}

// The desk's own save turn must not take the mark away. Someone else's message does. The engine may tell of a turn before its message is in the chat:
// then the last one is still the one from the closing and says nothing, and the end of the turn looks again.
export async function maybeClearClosed(paseo: ToolsPaseo, id: string) {
  if (!markedOf(id)) return;
  try {
    const last = await lastSaid(paseo, id);
    if (!last || last.key === book.marked[id] || last.text.startsWith(SAVE) || last.text.startsWith(LEAD_SAVE)) return;
    await clearClosed(paseo, id);
  } catch { /* the mark stays */ }
}

// The mark by which the desk asks for its notes and puts it in the archive; what is still its own goes then (done.ts).
export async function markClosed(paseo: ToolsPaseo, id: string, lead: string) {
  const h = paseo.agents.ref(id);
  if (!h.setMetadata) throw new Error('The helper was not marked');
  book.marked[id] = (await lastSaid(paseo, id))?.key ?? '';
  try { await h.setMetadata({ [CLOSED]: lead }); } catch (e) { unmark(id); throw e; }
  try { keep(); } catch { /* the engine still has the mark */ }
}
export async function close(dir: string, paseo: ToolsPaseo, me: ToolAgent, id: string): Promise<string> {
  const other = await oneOf(paseo, String(id ?? '').trim());
  if (gone(other) || projectAt(other!.cwd, dir) !== projectAt(me.cwd, dir) || other!.parentAgentId !== me.id) throw new Error('No such chat');
  if (await busy(paseo, other!)) throw new Error('That helper is still at work');
  const kids = (await agentsOf(paseo)).filter((a) => a.parentAgentId === other!.id && !a.archivedAt);
  if (kids.length) throw new Error('That helper still has helpers of its own');
  await markClosed(paseo, other!.id, me.id);
  const far = awayOf(other!.id), own = !!treeOf(other!);
  if (far) return 'It goes to the archive once its notes are saved' + (own ? ', and its work tree on ' + far.label + ' with it. With files that are not committed that stays, in ' : '. Its files stay on ' + far.label + ', in ') + far.path + '.' + nameOf(other!);
  const said = await tidyNow(paseo, other!, true); if (own) return 'It goes to the archive once its notes are saved. ' + said + nameOf(other!);
  const n = await dirtyFiles(other!.cwd);
  return 'It goes to the archive once its notes are saved' + (n ? '. ' + n + ' file' + (n === 1 ? '' : 's') + ' not committed.' : '') + (said ? (n ? ' ' : '. ') + said : '') + nameOf(other!);
}
