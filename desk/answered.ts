// A card that another chat answered, or whose question a message ended: the line that stays in its place, and the quiet row in Needs You.
// The engine does not say who answered. The call stands in the other chat's own entries, with the id of the question.
//
// What each program does with a request that is closed for it, read in Paseo 0.22.3 and the same in 0.23.2:
//   Codex's own later questions (request_user_input_async) hold nothing up: the turn goes on, or ends, and the card stands. A deny there only marks it dismissed; Codex is told nothing and no turn starts. So a message ends it, and it is closed.
//   Every other request holds its turn: an allow or a deny is an answer, and a program that still waits cannot have gone on. What its other tools write meanwhile is no sign of that, so its card stays while the turn runs.
//   Where the turn is over and such a request still stands, it is hidden here and left in the engine.
// Everything is decided from one read of a chat, which has its entries and its requests of the same moment: the lists of the desk are up to seconds old, and a card must never go because of an old list.

import { toldParts } from '../client/told.ts';

export const KEEP = 10 * 60_000, LIMIT = 300;
export interface Entry { at: number; item: any }
export interface Req { id: string; later?: boolean }   // later: it holds nothing up
export interface Chat { id: string; title: string; lead?: string; epoch?: string; start?: number; working?: boolean; asks: Req[]; entries: Entry[] }
// seq: where in the chat the card stood; closed: hidden here, not gone in the engine; shut: the owner took it off Needs You
export interface Row { id: string; chat: string; line: string; by?: string; name?: string; at: number; seq: number; epoch: string; closed?: true; shut?: true }
export interface Wrote { ask: string; line: string }
export interface Agent { id: string; title: string; lead?: string; asks: { id: string }[] }

// Bakery's own cards are the owner's alone: bakery_ask, the network questions and the changes that wait in papers. The desk answers them, no tool of an agent does.
export const ownerOnly = (id: string): boolean => id.startsWith('ask-') || id.startsWith('gate-') || id.startsWith('flow-') || id.startsWith('paper-');

const clip = (s: string, n = 80): string => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
// A message of another chat is not the owner's entry: Paseo keeps it as a tool entry with its sender. Its notices (a helper ended, a heartbeat) are such entries too, without one.
// What bakery_tell sends, and the report of a helper, comes as a user message that says in its first line that it is not the owner's (engine/server/tell.ts). Several reports may stand in one.
export function agentMessages(item: any): { id: string; title: string; body: string }[] {
  if (item?.type === 'user_message') return toldParts(String(item.text ?? '')).map(({ id, title, body }) => ({ id, title, body }));
  const m = item?.type === 'tool_call' ? item.agentMessage : null;
  return m?.event === 'message' && m.sender?.id ? [{ id: String(m.sender.id), title: String(m.sender.title ?? ''), body: String(m.text ?? '') }] : [];
}
export const answeredLine = (name = '', text = ''): string => (!name.trim() ? 'Answered by another agent' : `Answered by ${clip(name, 60)}${text.trim() ? `: ${clip(text)}` : ''}`);
export const wroteLine = (name: string, text: string): string => `${clip(name, 60) || 'Another agent'} wrote: ${clip(text)}`;

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const objOf = (v: unknown): Record<string, any> => { if (typeof v === 'string') { try { v = JSON.parse(v); } catch { /* words */ } } return isObj(v) ? v : {}; };
const inputOf = (item: any) => { const i = objOf(item.detail?.input ?? item.input); return 'requestId' in i ? i : objOf(i.arguments ?? i.args ?? i.input); };
function saidOf(response: unknown): string {
  const r = objOf(response), u = objOf(r.updatedInput), own = [...new Set(Object.values(objOf(u.answers)).map((v) => String(v).trim()).filter(Boolean))].join(', ') || String(u.answer ?? '').trim();   // one answer stands under the question's head and its words
  return own || String(r.message ?? '').trim() || (r.behavior === 'allow' ? 'Allow' : r.behavior === 'deny' ? 'Deny' : '');
}
export function whoAnswered(ask: string, chats: Iterable<Chat>, asker: string): { id: string; title: string; text: string; how: string } | null {
  for (const c of chats) if (c.id !== asker) for (const { item } of [...c.entries].reverse()) {
    if (item?.type !== 'tool_call' || item.status === 'failed' || item.status === 'canceled' || !/respond_to_permission$/.test(String(item.name ?? ''))) continue;
    const i = inputOf(item);
    if (i.requestId === ask) return { id: c.id, title: c.title, text: saidOf(i.response), how: ['allow', 'deny'].find((x) => x === objOf(i.response).behavior) ?? '' };
  }
  return null;
}

// One read of a chat, as Paseo gives it.
export const chatNow = (p: { agent?: any; entries?: any[]; epoch?: string }, start: number): Omit<Chat, 'title' | 'lead'> => ({
  id: String(p.agent?.id ?? ''), epoch: String(p.epoch ?? ''), start, working: p.agent?.status === 'running',
  asks: (p.agent?.pendingPermissions ?? []).map((q: any) => ({ id: String(q.id), ...(q.name === 'request_user_input_async' ? { later: true } : {}) })),
  entries: (p.entries ?? []).map((e) => ({ at: Number(e.seqStart) || 0, item: e.item })),
});

// What the chat did itself. What the engine put there does not count.
const wentOn = (l: Entry[]) => l.some((e) => ['assistant_message', 'reasoning'].includes(e.item?.type) || (e.item?.type === 'tool_call' && !String(e.item.callId ?? '').startsWith('paseo-')));

export function answeredBook(o: { rows?: Row[]; save?(rows: Row[]): void; close?(chat: string, ask: string): void; other?(chat: string, ask: string, by: string, how: string): void } = {}) {   // other: a card that the owner did not answer here, for the security record. by: the chat that did, '' when nobody knows
  let rows: Row[] = Array.isArray(o.rows) ? o.rows.filter((r) => typeof r?.id === 'string' && typeof r.line === 'string') : [];
  const seen = new Map<string, { chat: string; seq: number; epoch: string }>(), owner = new Set<string>(), over = new Set<string>(), newest = new Map<string, number>(), wrote = new Map<string, Wrote[]>();
  const keep = () => { rows = rows.slice(-LIMIT); o.save?.(rows); };
  const row = (id: string) => rows.find((r) => r.id === id);
  const put = (id: string, chat: string, w: { seq: number; epoch: string }, now: number, who?: { id: string; title: string; text: string; how?: string } | null, closed = false) => {
    if (row(id)) return;
    o.other?.(chat, id, who?.id ?? '', who?.how ?? (who ? 'message' : ''));
    rows.push({ id, chat, line: answeredLine(who?.title, who?.text), ...(who?.title.trim() ? { by: who.id, name: clip(who.title, 60) } : {}), at: now, seq: w.seq, epoch: w.epoch, ...(closed ? { closed: true as const } : {}) });
    keep();
  };
  const lost = (c: Chat) => { const has = new Set(c.asks.map((q) => q.id)); return [...seen].filter(([id, w]) => w.chat === c.id && !has.has(id)); };
  const old = (c: Chat) => (c.start ?? 0) < (newest.get(c.id) ?? 0);

  // read: the chats that were read now. others: where the answers of others are looked for.
  function look(read: Chat[], others: Chat[] = read, now = Date.now()): void {
    const all = new Map([...others, ...read].map((c) => [c.id, c]));
    for (const c of read) {
      if (old(c)) continue;
      newest.set(c.id, c.start ?? 0);
      const l = [...c.entries].sort((x, y) => x.at - y.at), notes: Wrote[] = [];
      for (const [id, w] of lost(c)) {
        seen.delete(id); over.add(id);
        if (owner.has(id) || row(id)) continue;
        const who = whoAnswered(id, all.values(), c.id), later = l.filter((e) => e.at > w.seq), m = later.flatMap((e) => agentMessages(e.item)).findLast((x) => all.get(x.id)?.lead !== c.id);   // a helper's report answers nothing here either
        if (who) put(id, c.id, w, now, who);
        else if (later.some((e) => e.item?.type === 'user_message' && !agentMessages(e.item).length)) continue;   // the owner wrote there: it was theirs
        else if (m) put(id, c.id, w, now, { id: m.id, title: m.title || all.get(m.id)?.title || '', text: m.body });
        else if (wentOn(later)) put(id, c.id, w, now);
      }
      for (const q of c.asks) {
        if (ownerOnly(q.id)) continue;
        const had = row(q.id);
        if (had?.closed) continue;
        if (had) { rows = rows.filter((r) => r !== had); keep(); }   // the engine has it again, as after its restart: it was not answered
        over.delete(q.id);
        const own = l.find((e) => e.item?.type === 'tool_call' && e.item.callId && q.id === `permission-${e.item.callId}`);   // Codex names the request by its entry
        if (!seen.has(q.id)) seen.set(q.id, { chat: c.id, seq: own?.at ?? l.at(-1)?.at ?? 0, epoch: c.epoch ?? '' });
        const w = seen.get(q.id)!, later = l.filter((e) => e.at > w.seq);
        const said = later.flatMap((e) => agentMessages(e.item).map((m) => ({ ...m, at: e.at, title: m.title || all.get(m.id)?.title || '' })));
        // a helper's report to the chat that started it is no answer to what that chat asked the owner
        const ended = !q.later && c.working ? undefined : said.findLast((m) => all.get(m.id)?.lead !== c.id && wentOn(later.filter((e) => e.at > m.at)));
        if (ended) { seen.delete(q.id); over.add(q.id); put(q.id, c.id, w, now, { id: ended.id, title: ended.title, text: ended.body }, true); if (q.later) o.close?.(c.id, q.id); }
        else if (said.length) { const m = said.at(-1)!; notes.push({ ask: q.id, line: wroteLine(m.title, m.body) }); }
      }
      wrote.set(c.id, notes);
    }
  }

  return {
    look,
    // One look at the chats that have a card, or had one. read: that chat as it is now. Only when a card is gone and it was not the owner, the others are read too. A chat that cannot be read is left as it was.
    async watch(agents: Agent[], read: (id: string) => Promise<Omit<Chat, 'title' | 'lead'>>, only?: string, now?: number): Promise<void> {
      const waits = new Set([...seen.values()].map((w) => w.chat));
      const get = async (l: Agent[]): Promise<Chat[]> => (await Promise.all(l.map((a) => read(a.id).then((c): Chat => ({ ...c, title: a.title, lead: a.lead }), () => null)))).filter((c) => c !== null);
      const first = agents.filter((a) => (only ? a.id === only : a.asks.some((q) => !ownerOnly(q.id)) || waits.has(a.id))), got = await get(first);
      const names = agents.map((a): Chat => ({ id: a.id, title: a.title, lead: a.lead, asks: [], entries: [] }));
      const need = got.some((c) => !old(c) && lost(c).some(([id]) => !owner.has(id)));
      look(got, [...names, ...(need ? await get(agents.filter((a) => !first.includes(a))) : [])], now);
    },
    // The owner answered it. What is given back takes that back: the answer did not go.
    ownerSaid(id: string): () => void { owner.add(id); return () => { owner.delete(id); }; },
    // The owner answered it through another machine's desk, which says so. The line that names nobody was a guess; one that names an agent was read in that agent's chat.
    mine(id: string): void { owner.add(id); const r = row(id); if (r && !r.by) { rows = rows.filter((x) => x !== r); keep(); } },
    shut(id: string): void { const r = row(id); if (r && !r.shut) { r.shut = true; keep(); } },
    shown: <T extends { id: string }>(asks: T[]): T[] => asks.filter((q) => ownerOnly(q.id) || (!over.has(q.id) && !row(q.id)?.closed)),
    quiet: (now = Date.now()) => rows.filter((r) => !r.shut && now - r.at < KEEP).map(({ id, chat, line, by, name, at }) => ({ id, chat, line, by, name, at })),
    wrote: (chat: string, ask?: string): string => (wrote.get(chat) ?? []).find((w) => w.ask === ask)?.line ?? '',
    // The lines of a chat, each where its card stood: after that entry.
    entries: (chat: string, epoch: string, from = 0): Entry[] => rows.filter((r) => r.chat === chat && r.epoch === epoch && r.seq >= from).map((r) => ({ at: r.seq + 0.25, item: { type: 'answered', id: r.id, line: r.line, by: r.by, name: r.name } })),
  };
}
