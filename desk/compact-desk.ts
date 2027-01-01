// The desk's side of compaction: the Compact press, and the owner's rules that go back into a chat after one (rules.ts).
// A list is given back once for each compaction: into the turn that goes on, or else ahead of the next message to the chat. It starts no turn of its own.
import { compactions, giveText, isWork } from '../client/compact.ts';
import { apply, carry, jobPrompt, parsePicked } from './rules.ts';
import type { Book, Heard } from './rules.ts';

export const NEAR = 0.85, AT_ONCE = 60_000, AGAIN = 10 * 60_000, WAIT = 60_000, SENT = 15_000;
export interface Look { id: string; host: string; provider: string; model: string; cwd: string; workspace?: string; working: boolean; asks: number; updated: string; ctx?: number; max?: number }
export interface Read { epoch: string; entries: { at: number; item: any }[] }
export interface Desk {
  now(): number;
  nid(): string;
  chats(host: string): Promise<Look[]>;
  chat(id: string): Promise<Look | null>;
  read(id: string): Promise<Read>;
  queue(id: string): Promise<{ id: string; text: string }[]>;
  send(id: string, host: string, text: string, messageId: string, how: 'queue' | 'steer'): Promise<void>;
  pick(chat: Look, prompt: string): Promise<string>;   // the small job's answer
  compactAt(chat: Look): number | undefined | Promise<number | undefined>;   // where this chat compacts, when the Bakery sets it
  save(book: Book): Promise<void>;
}

export function compactDesk(desk: Desk, book: Book = {}) {
  const asked = new Map<string, { mid: string; at: number }>(), jobs = new Map<string, Promise<void>>(), held = new Set<string>(), stamp = new Map<string, string>(), went = new Set<string>();
  const save = () => desk.save(book);
  const bounded = (p: Promise<void>) => Promise.race([p, new Promise<void>((r) => setTimeout(r, WAIT).unref())]);

  // One job a chat at a time. It reads the owner's messages no job has read, the oldest first, up to 60,000 characters.
  function pick(chat: Look, now = false): Promise<void> {
    const running = jobs.get(chat.id); if (running) return running;
    const c = book[chat.id];
    if (!c?.heard.length || (!now && c.tried && desk.now() - c.tried < AGAIN)) return Promise.resolve();
    const read: Heard[] = []; let size = 0;
    for (const h of c.heard) { if (read.length && size + h.text.length > AT_ONCE) break; read.push(h); size += h.text.length; }
    const p = desk.pick(chat, jobPrompt({ rules: c.rules, heard: read })).then((answer) => {
      const picked = parsePicked(answer);
      if (!picked) { c.tried = desk.now(); return; }
      delete c.tried; apply(book, chat.id, read, picked);
    }, () => { c.tried = desk.now(); }).then(save).finally(() => jobs.delete(chat.id));
    jobs.set(chat.id, p);
    return p;
  }

  // What the chat's timeline says now: a compaction that was not there before makes the list due.
  async function look(chat: Look): Promise<{ running: boolean }> {
    const c = book[chat.id]!, { epoch, entries } = await desk.read(chat.id);
    const { list } = compactions(entries, chat.working);
    const done = list.filter((x) => x.state === 'done').at(-1), end = done?.end ?? 0;
    if (c.epoch !== epoch) { c.epoch = epoch; c.seq = end; await save(); }   // the first look, or a timeline written anew: what is in it was before
    else if (end > (c.seq ?? 0)) { c.seq = end; c.due = true; await save(); }
    if (c.due && end && entries.some((e) => e.at > end && isWork(e.item))) went.add(chat.id); else went.delete(chat.id);
    return { running: list.some((x) => x.state === 'running') };
  }

  async function once(): Promise<void> {
    const tracked = Object.entries(book).filter(([, c]) => c.rules.length || c.heard.length);
    for (const host of new Set(tracked.map(([, c]) => c.host ?? ''))) {
      let chats: Look[];
      try { chats = await desk.chats(host); } catch { continue; }
      for (const [id, c] of tracked) {
        const chat = (c.host ?? '') === host ? chats.find((x) => x.id === id) : undefined;
        if (!chat) continue;
        try {
          const mark = `${chat.updated}|${chat.working}|${chat.ctx ?? ''}`;
          let running = false;
          if (stamp.get(id) !== mark || (c.due && chat.working)) { ({ running } = await look(chat)); stamp.set(id, mark); }   // one that is due and sits idle is not read again
          const limit = Math.min((await desk.compactAt(chat)) ?? Infinity, chat.max ?? Infinity);
          const near = Number.isFinite(limit) && (chat.ctx ?? 0) >= NEAR * limit;
          if ((near || running || c.due) && c.heard.length) void pick(chat);
          // into the turn that went on after it. Never while a card waits: a message would dismiss it.
          if (c.due && chat.working && !chat.asks && !running && went.has(id) && !jobs.has(id) && c.rules.length) {
            c.due = false; await save();
            try { await desk.send(id, chat.host, giveText(c.rules.map((r) => r.text), 'turn'), desk.nid(), 'steer'); }
            catch { c.due = true; await save(); }
          }
          if (c.due && !c.rules.length && !c.heard.length) { c.due = false; await save(); }
        } catch { /* the next look */ }
      }
    }
  }

  // A compaction is asked for, by the button or by the owner's own /compact: what the chat holds now is the past, and the job starts.
  async function expect(id: string): Promise<void> {
    const chat = await desk.chat(id); if (!chat || !book[id]) return;
    if (book[id]!.epoch === undefined) await look(chat);
    void pick(chat, true);
  }

  // Still waiting for, or at, the compaction that was asked for.
  async function pending(chat: Look): Promise<boolean> {
    const prev = asked.get(chat.id), { entries } = await desk.read(chat.id);
    if (compactions(entries, chat.working).list.some((x) => x.state === 'running')) return true;
    if (!prev) return false;
    if ((await desk.queue(chat.id)).some((m) => m.id === prev.mid)) return true;
    const i = entries.findIndex((e) => e.item?.messageId === prev.mid);
    if (i < 0 && desk.now() - prev.at < SENT) return true;
    const over = i >= 0 && compactions(entries.slice(i + 1), chat.working).list.some((x) => x.state !== 'running');
    if (i >= 0 && !over && chat.working) return true;
    asked.delete(chat.id);
    return false;
  }

  // The button: one /compact, after the turn when one runs. A second press sends nothing.
  async function press(id: string): Promise<{ wait?: boolean; said?: string }> {
    if (held.has(id)) return { wait: true };
    held.add(id);
    try {
      const chat = await desk.chat(id); if (!chat) return { said: 'That chat is gone' };
      if (await pending(chat)) return { wait: true };
      await expect(id).catch(() => { /* the loop sees it */ });
      const mid = desk.nid();
      asked.set(id, { mid, at: desk.now() });
      try { await desk.send(id, chat.host, '/compact', mid, 'queue'); }
      catch (e) { asked.delete(id); throw e; }
      return {};
    } finally { held.delete(id); }
  }

  // The block to put ahead of a message that is about to start a turn; '' when none is due. back(): the message did not go.
  async function give(id: string): Promise<{ text: string; back(): Promise<void> }> {
    const none = { text: '', back: async () => {} }, c = book[id];
    if (!c?.due) return none;
    const chat = c.heard.length || jobs.has(id) ? await desk.chat(id).catch(() => null) : null;
    if (chat) await bounded(pick(chat, true));
    if (!c.due || !c.rules.length) return none;
    c.due = false; await save();
    return { text: giveText(c.rules.map((r) => r.text)), back: async () => { c.due = true; await save(); } };
  }

  // Go on fresh: the list goes to the new chat, which is told it at its start. What no job has read yet is read first.
  async function fresh(from: string, to: string): Promise<string> {
    const c = book[from]; if (!c) return '';
    const chat = c.heard.length || jobs.has(from) ? await desk.chat(from).catch(() => null) : null;
    if (chat) await bounded(pick(chat, true));
    carry(book, from, to); await save();
    const rules = book[to]?.rules ?? [];
    return rules.length ? giveText(rules.map((r) => r.text), 'fresh') : '';
  }

  return { once, expect, press, give, fresh, book, picking: (id: string) => jobs.get(id) };
}
