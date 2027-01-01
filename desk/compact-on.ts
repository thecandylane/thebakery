// compact-desk.ts joined to Paseo and to the desk's own files: rules.json (the owner's rules, 0600) and compact.json (the sizes of what was compacted).
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { compactions, compacts, isWork } from '../client/compact.ts';
import { compactDesk } from './compact-desk.ts';
import type { Desk, Look } from './compact-desk.ts';
import { addOwn, heard, listOf, takeOff, unheard } from './rules.ts';
import type { Book } from './rules.ts';
import { runsAt } from './engine/server/compact.ts';
import { isOut, planOf } from './engine/server/limits.ts';
import { compactOwn, roomAsk } from './fence.ts';
import { agentOf, agentsOf, archive, ask, chatOf, commandsOf, homeOf, live, programs, queueOf } from './paseo-link.ts';

type Save = (name: string, text: string) => Promise<void>;
export interface Opts { dir: string; save: Save; small(): Promise<{ small: string; out: Record<string, number> }> }

const lookOf = (a: any, host: string): Look => ({
  id: String(a.id), host, provider: String(a.provider ?? ''), model: String(a.model ?? a.runtimeInfo?.model ?? ''), cwd: String(a.cwd ?? ''), ...(a.workspaceId ? { workspace: String(a.workspaceId) } : {}),
  working: a.status === 'running', asks: (a.pendingPermissions ?? []).length, updated: String(a.updatedAt ?? ''), ctx: a.lastUsage?.contextWindowUsedTokens, max: a.lastUsage?.contextWindowMaxTokens,
});

// The small job: one question to the Small jobs model. An outside model (Oh My Pi through a reseller) is never started in the project's folder: the engine asks it in an
// empty sealed room, where the project's switch allows that; else the chat's own program does it. Only a model named with its provider can be one, and a desk that cannot ask takes it for one.
type To = { runtime: string; model: string };
export async function smallJob(chat: Look, prompt: string, small: { small: string; out: Record<string, number> }, wait = 120_000, via = { programs, room: roomAsk, start: inFolder }): Promise<string> {
  const kinds = await via.programs(chat.host), slash = small.small.indexOf('/');
  const chosen = slash > 0 ? { runtime: small.small.slice(0, slash), model: small.small.slice(slash + 1) } : null;
  const usable = chosen && kinds.some((k) => k.runtime === chosen.runtime && k.models.includes(chosen.model)) && !isOut(small.out, planOf(chosen.runtime, chosen.model));
  const own: To = { runtime: chat.provider, model: chat.model };
  let to: To = usable ? chosen : own;
  if (usable && chosen.model.includes('/')) {
    const got = await via.room(chat.host, chat.cwd, chosen.runtime + '/' + chosen.model, prompt).catch(() => ({ outside: true, said: '' }));
    if (got.said) return got.said;
    if (got.outside) to = own;
  }
  const modes = kinds.find((k) => k.runtime === to.runtime)?.modes ?? [];
  return via.start(chat, prompt, to, ['read-only', 'default'].find((m) => modes.includes(m)) ?? '', wait);
}
// A new chat in the same folder on the chat's own machine, and it goes to the archive. No list of the desk shows it (bakery.job).
async function inFolder(chat: Look, prompt: string, to: To, mode: string, wait: number): Promise<string> {
  const made = await ask({
    type: 'create_agent_request', labels: { 'bakery.job': chat.id }, ...(chat.workspace ? { workspaceId: chat.workspace } : {}), initialPrompt: prompt,
    config: { provider: to.runtime, cwd: chat.cwd, ...(to.model ? { model: to.model } : {}), ...(mode ? { modeId: mode } : {}), title: 'Rules' },
  }, 60000, chat.host);
  if (!made.agentId) throw new Error('Paseo did not start it');
  live(made.agentId, chat.host);
  try {
    const end = Date.now() + wait;
    for (;;) {
      const a = await agentOf(made.agentId), entries = a?.status === 'running' || a?.status === 'initializing' ? null : (await chatOf(made.agentId, 40)).entries ?? [];
      const said = entries?.filter((e) => e.item?.type === 'assistant_message').map((e) => String(e.item.text ?? '')).join('') ?? '';
      if (entries && said) return said;
      if (a?.status === 'error' || (a?.pendingPermissions ?? []).length || Date.now() > end) throw new Error('The small job did not answer');
      await new Promise((r) => setTimeout(r, 1500).unref());
    }
  } finally { await archive(made.agentId).catch(() => { /* it stays in Paseo, hidden from the desk */ }); }
}

export async function compactOn(o: Opts) {
  const load = (name: string): Promise<any> => readFile(join(o.dir, name), 'utf8').then(JSON.parse, () => ({}));
  const book: Book = await load('rules.json'), sizes: Record<string, Record<string, { pre?: number; post?: number }>> = await load('compact.json');
  let written: Promise<unknown> = Promise.resolve();
  const put = (name: string, v: unknown) => { const text = JSON.stringify(v); return (written = written.then(() => o.save(name, text)).catch(() => console.error(`${name} was not saved`))) as Promise<void>; };
  const desk: Desk = {
    now: () => Date.now(), nid: () => randomUUID(),
    chats: async (host) => (await agentsOf(host)).map((a) => lookOf(a, host)),
    chat: async (id) => { const a = await agentOf(id); return a && !a.archivedAt ? lookOf(a, homeOf(id)) : null; },
    read: async (id) => { const p = await chatOf(id, 200); return { epoch: String(p.epoch ?? ''), entries: (p.entries ?? []).map((e) => ({ at: e.seqStart, item: e.item })) }; },
    queue: async (id) => (await queueOf(id)).list,
    send: (id, host, text, messageId, how) => ask({ type: 'send_agent_message_request', agentId: id, text, messageId, activeTurnBehavior: how }, 60000, host).then(() => undefined),
    pick: async (chat, prompt) => smallJob(chat, prompt, await o.small()),
    compactAt: async (c) => runsAt(c.provider, await compactOwn(c.host, c.id)),
    save: (b) => put('rules.json', b),
  };
  const keeper = compactDesk(desk, book);
  // Which programs say in their commands that they know /compact, asked once for each chat.
  const knows = new Map<string, boolean>();
  async function can(id: string, provider: string): Promise<boolean> {
    if (compacts(provider)) return true;
    if (!knows.has(id)) knows.set(id, await commandsOf(id).then((l) => l.some((c: { name: string }) => c.name === 'compact'), () => false));
    return knows.get(id)!;
  }
  return {
    ...keeper, can,
    heard: (id: string, mid: string, text: string) => { heard(book, id, mid, text, Date.now()); if (book[id]) book[id]!.host = homeOf(id); return put('rules.json', book); },
    unheard: (id: string, mid: string) => { unheard(book, id, mid); return put('rules.json', book); },
    list: (id: string) => listOf(book, id),
    count: (id: string) => book[id]?.rules.length ?? 0,
    async change(id: string, b: { drop?: unknown; add?: unknown }) {
      if (Number.isInteger(b.drop)) takeOff(book, id, b.drop as number, Date.now());
      else if (typeof b.add === 'string') { if (!addOwn(book, id, b.add)) throw new Error('The list is full'); if (book[id]) book[id]!.host = homeOf(id); }
      await put('rules.json', book);
      return listOf(book, id);
    },
    // The numbers of the thread's row. The program says what there was; what is left is the ring's figure, taken while nothing came after. Kept, so the row says the same later.
    annotate(id: string, epoch: string, entries: { seqStart: number; item: any }[], working: boolean, ctx?: number): void {
      const l = entries.map((e) => ({ at: e.seqStart, item: e.item })), { list, of } = compactions(l, working);
      if (!list.length) return;
      const mine = (sizes[id] ??= {});
      let changed = false;
      for (const c of list) {
        const key = `${epoch}:${c.end ?? c.from}`, had = mine[key] ?? {};
        if (c.state === 'running' && ctx && !mine[`${epoch}:${c.from}`]?.pre) { mine[`${epoch}:${c.from}`] = { pre: ctx }; changed = true; }
        if (c.state !== 'done') continue;
        const pre = c.pre ?? had.pre ?? mine[`${epoch}:${c.from}`]?.pre;
        const post = had.post ?? c.post ?? (ctx && pre && ctx < pre && !l.some((e) => e.at > c.end! && isWork(e.item)) ? ctx : undefined);
        if (pre !== had.pre || post !== had.post) { mine[key] = { ...(pre ? { pre } : {}), ...(post ? { post } : {}) }; changed = true; }
      }
      for (const [i, c] of of) if (c.state === 'done' && entries[i]!.item.type === 'compaction' && entries[i]!.item.status === 'completed') {
        const s = mine[`${epoch}:${c.end}`];
        if (s?.pre && s.post) entries[i]!.item = { ...entries[i]!.item, preTokens: s.pre, postTokens: s.post };
      }
      if (changed) { for (const k of Object.keys(sizes).slice(0, Math.max(0, Object.keys(sizes).length - 200))) delete sizes[k]; void put('compact.json', sizes); }
    },
  };
}
export type CompactOn = Awaited<ReturnType<typeof compactOn>>;
