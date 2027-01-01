// What the Agents window needs beside the lists of /live/state: what each chat holds, as the engine of its machine sees it (engine/server/holds.ts), and what a chat at work does right now.
// No page waits for a slow machine: after a moment it gets what that one said last. A machine that is away, or whose engine is older, says nothing.
import { createHash } from 'node:crypto';
import { toolOf } from '../client/paseo-chat.ts';
import type { Holds } from './engine/server/holds.ts';

export interface Does { kind: string; title: string; since: number }   // kind: as the chat draws it (run, read, edit …), or 'says'. since: its owner or its lead spoke last then; 0 when that lies further back
export interface Work { title: string; since: number }   // a command of its own that still runs
export interface One { id: string; last: { at: number; kind: string; title: string }[]; ctx: number; max: number }   // the chosen chat: its last lines, and how much of its memory is used (0: nobody says)
export interface Now { one?: One; v: string; hosts: Record<string, Holds>; does: Record<string, Does>; work: Record<string, Work[]>; at: Record<string, number> }   // at: when a chat that does not work moved last
interface Chat { id: string; host: string; working: boolean; cwd: string; touched?: number; subs?: { kind: string; title: string; state: string; at: number }[] }

const line = (v: unknown) => String(v ?? '').split('\n').map((x) => x.replace(/^[#>*\-\s]+/, '').replace(/[*`]/g, '').trim()).find(Boolean)?.slice(0, 160) ?? '';
const when = (e: any) => Date.parse(e?.timestamp ?? e?.item?.timestamp ?? '') || 0;
const told = (e: any, cwd: string) => { const t = e.item.type === 'tool_call' ? toolOf(e.item, cwd) : { kind: e.item.type === 'user_message' ? 'you' : 'says', title: e.item.text }; return { kind: t.kind, title: line(t.title) }; };
// The last thing in the chat that says what it does. Thinking says nothing.
export function doing(entries: any[], cwd: string): Does | null {
  const e = entries.findLast((x) => ['tool_call', 'assistant_message'].includes(x?.item?.type) && !x.item.agentMessage), asked = entries.findLast((x) => x?.item?.type === 'user_message' || x?.item?.agentMessage); if (!e) return null;
  const t = told(e, cwd); return t.title ? { ...t, since: when(asked) } : null;
}
// Its last lines, the oldest first.
export const lastOf = (entries: any[], cwd: string, n = 5): One['last'] => entries.filter((x) => ['tool_call', 'assistant_message', 'user_message'].includes(x?.item?.type) && !x.item.agentMessage).map((e) => ({ at: when(e), ...told(e, cwd) })).filter((x) => x.title).slice(-n);

export function holdsBook(o: { ask(host: string): Promise<Holds | null>; tail(id: string): Promise<{ agent?: any; entries?: any[] }>; wait?: number }) {
  let chosen: One | undefined;
  const last = new Map<string, Holds>(), did = new Map<string, Does>(), on = new Map<string, Promise<void>>();
  const once = (key: string, f: () => Promise<void>) => { const had = on.get(key); if (had) return had; const p = f().catch(() => { /* the next one asks again */ }).finally(() => on.delete(key)); on.set(key, p); return p; };
  return {
    async now(hosts: string[], chats: Chat[], names: (host: string) => string, one = ''): Promise<Now> {
      const its = chats.find((c) => c.id === one && hosts.includes(c.host)); if (chosen?.id !== one) chosen = undefined;
      const busy = chats.filter((c) => c.working && hosts.includes(c.host)), there = new Set(busy.map((c) => c.id));
      for (const id of did.keys()) if (!there.has(id)) did.delete(id);
      for (const h of last.keys()) if (!hosts.includes(h)) last.delete(h);
      const all = Promise.all([...hosts.map((h) => once('h' + h, async () => { const x = await o.ask(h); if (x) last.set(h, x); else last.delete(h); })), ...busy.map((c) => once('c' + c.id, async () => { const d = doing((await o.tail(c.id)).entries ?? [], c.cwd); if (d) did.set(c.id, d); })), ...(its ? [once('o' + one, async () => { const p = await o.tail(one), u = p.agent?.lastUsage ?? {}; chosen = { id: one, last: lastOf(p.entries ?? [], its.cwd), ctx: Number(u.contextWindowUsedTokens) || 0, max: Number(u.contextWindowMaxTokens) || 0 }; })] : [])]);
      await Promise.race([all, new Promise((r) => setTimeout(r, o.wait ?? 1500).unref())]);
      const v = { hosts: Object.fromEntries(hosts.flatMap((h) => { const x = last.get(h); return x ? [[names(h), x]] : []; })), does: Object.fromEntries(busy.flatMap((c) => { const d = did.get(c.id); return d ? [[c.id, d]] : []; })),
        work: Object.fromEntries(chats.flatMap((c) => { const l = (c.subs ?? []).filter((s) => s.state === 'running' && (s.kind === 'shell' || s.kind === 'monitor')).map((s): Work => ({ title: line(s.title), since: s.at })); return l.length ? [[c.id, l]] : []; })),
        at: Object.fromEntries(chats.flatMap((c) => (!c.working && c.touched ? [[c.id, c.touched]] : []))), ...(chosen?.id === one && one ? { one: chosen } : {}) };
      return { v: createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16), ...v };
    },
  };
}
