// When a plan is used up, the same chat goes on with the next program in the owner's order. The desk looks at every chat on
// every connected machine, also with no page open. desk/limits.ts reads the error and picks; this asks Paseo to switch.
// Kept in DATA/never-stop.json: the order, who is out until when, what was tried for a chat's request, who waits.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DATA } from './host-link.ts';
import { agentOf, ask, chatOf, NoAnswer, programs, searching, zoneOf } from './paseo-link.ts';
import { paseoHome, programOf, readBook, spaceOf } from './engine/server/fence.ts';
import { askPlugin, lockThere } from './fence.ts';
import { askAgain } from './helper-auto.ts';
import { CannotTake, handed, QUICK, WAITING, waits } from './handover.ts';
import { when } from '../client/units.ts';
import { firstReset, fitting, isOut, lostLine, nextOf, outOf, planOf, rightsNow, wakes, ORDER } from './limits.ts';
import type { Step, Turn } from './limits.ts';
import { smallProgram } from './engine/server/small.ts';

interface Lost { of: string; sent: number[]; off?: boolean }
export interface Book {
  small: string;                                             // one program/model for small jobs, or the chat's own
  order: Step[];
  out: Record<string, number>;                              // a plan: until when
  marked: Record<string, number>;                           // a plan: when that mark was set
  tried: Record<string, string[]>;                          // a chat: the programs its request has had
  wait: Record<string, number>;                             // a chat: everyone is out until then
  hit: Record<string, { key: string; until: number }>;      // a chat: the error that was read, so "in 3 days" counts from when it was said; 0: it needs the owner
  lost: Record<string, Lost>;                               // a chat whose line went away: in which request, and when it was sent on; off: it stopped before this desk ran
}

// When this file was loaded: a mark from before this fix has no "set at", and counts from then.
export const OPENED = Date.now();
// A finished turn that started after the mark: the plan answered. Idle from before, a rename, an archive: lastUserMessageAt stays old.
export const proved = (a: any, setAt: number): boolean => a?.status === 'idle' && (Date.parse(a.lastUserMessageAt ?? '') || 0) > setAt;

// Gemini starts off: Google may learn from what it is sent until the owner has switched that off in their account.
export const cleanOrder = (v: unknown): Step[] => {
  const seen = new Set<string>();
  return [...(Array.isArray(v) ? v.slice(0, 30) : []), ...ORDER.map((runtime) => ({ runtime, on: runtime !== 'antigravity' }))].flatMap((s: any) => {
    const runtime = typeof s?.runtime === 'string' && s.runtime.length <= 60 ? s.runtime : '';
    if (!runtime || seen.has(runtime)) return [];
    seen.add(runtime);
    return [{ runtime, on: s.on !== false, ...(typeof s.model === 'string' && s.model ? { model: s.model.slice(0, 200) } : {}), ...(typeof s.effort === 'string' && s.effort ? { effort: s.effort.slice(0, 60) } : {}) }];
  });
};

let loading: Promise<Book> | null = null;
export const neverBook = (): Promise<Book> => (loading ??= readFile(join(DATA, 'never-stop.json'), 'utf8').then(JSON.parse).catch(() => ({})).then((v: any) => {
  const out = { ...v.out }, marked = { ...v.marked };
  for (const plan of Object.keys(out)) if (!marked[plan]) marked[plan] = OPENED;   // a mark from before this fix
  let small = ''; try { small = smallProgram(v.small ?? ''); } catch { /* old or invalid choice */ }
  return { small, order: cleanOrder(v.order), out, marked, tried: { ...v.tried }, wait: { ...v.wait }, hit: { ...v.hit }, lost: { ...v.lost } };
}));
// A test reaches neither the owner's engine nor the desk's own data: it must name both of its own, or nothing runs and nothing is written.
export const barred = (): boolean => !!(process.env.DESK_TEST || process.env.NODE_TEST_CONTEXT) && !(process.env.DESK_FILES && process.env.PASEO_HOME);
let saving: Promise<unknown> = Promise.resolve(), saved = '';
const save = (): Promise<unknown> => (saving = saving.catch(() => { /* the one before did not land; this one tries */ }).then(async () => {
  const text = JSON.stringify(await neverBook(), null, 1); if (text === saved || barred()) return;
  const f = join(DATA, 'never-stop.json');
  await mkdir(DATA, { recursive: true, mode: 0o700 }); await writeFile(f + '.new', text, { mode: 0o600 }); await rename(f + '.new', f); saved = text;
}));

// The page changes the order, or says that a plan is back. Nothing else of the book is its to write.
export async function setNever(v: any): Promise<Book> {
  const b = await neverBook();
  if (Object.hasOwn(v ?? {}, 'small')) b.small = smallProgram(v.small);
  if (v?.order) b.order = cleanOrder(v.order);
  if (typeof v?.back === 'string') { delete b.out[v.back]; delete b.marked[v.back]; }
  for (const id of Object.keys(b.wait)) b.wait[id] = 1;   // another order, or a plan that is back: who waits looks again now
  for (const [id, h] of Object.entries(b.hit)) if (!h.until) delete b.hit[id];
  await save();
  if (Object.hasOwn(v ?? {}, 'small') && !barred()) for (const host of new Set(['', ...told.keys()])) void handSmall(host, b, told.get(host)?.goes);
  return b;
}

// The person wrote to it, or chose a program by hand: what was tried before is over.
export async function anew(id: string): Promise<void> { const b = await neverBook(); delete b.tried[id]; delete b.wait[id]; delete b.hit[id]; delete b.lost[id]; await save(); }

export const waitOf = async (id: string): Promise<string> => { const reads = waits.get(id); if (reads) return reads; const t = (await neverBook()).wait[id]; return t && t > Date.now() ? `Out until ${when(t)}` : ''; };

// A program that cannot be started behind the fence of this folder is passed over. Another machine is asked for its own (2026-12-23: a chat there was taken for an open one, moved to a mode that asks, and stood still unseen).
const fenceFor = async (host: string, cwd: string): Promise<((runtime: string) => boolean) | undefined> => {
  if (host) return lockThere(host, cwd);
  try { const home = paseoHome(), book = readBook(home); return book && spaceOf(cwd, book).space.level === 'fenced' ? (r) => programOf(home, r).wraps : undefined; } catch { return () => false; }   // the fence cannot be read: nothing is moved
};

// In a locked folder a chat that could edit goes on in Auto (the owner, 2026-12-23): the lock and the network gate hold it, and it does not stop to ask. Plan stays plan, a chat that asks still asks.
export const rightsIn = (rights: number, locked: boolean): number => (locked && rights === 2 ? 3 : rights);
const fits = async (host: string, cwd: string, rights: number): Promise<Turn[]> => { const fence = await fenceFor(host, cwd); return fitting({ order: (await neverBook()).order, kinds: await programs(host), rights: rightsIn(rights, !!fence), fence }); };
export { rightsNow };

// What starts instead, when the program that was wanted is out. null: as wanted (also when nobody else fits: it then says so itself, and waits).
export async function insteadOf(want: { runtime: string; model?: string | null }, rights: number, host: string, cwd: string): Promise<Turn | null> {
  const b = await neverBook(); if (!isOut(b.out, planOf(want.runtime, want.model ?? ''))) return null;
  return nextOf(await fits(host, cwd, rights), b.out);
}

// past: what handover.ts made of the chat. No switch is asked for without it.
const switchTo = async (id: string, host: string, to: Turn, text: string, past: object[], more: { attachments?: object[] } = {}) =>
  ask({ type: 'agent.provider.switch.request', agentId: id, provider: to.runtime, model: to.model || null, modeId: to.mode || null, thinkingOptionId: to.effort || null, text, messageId: randomUUID(), ...more,
    attachments: [...past, ...(more.attachments ?? [])] }, 60000, host);

// A message for a chat whose program is out goes to the next one, with the switch. false: send it as always.
export async function sendOn(a: any, host: string, text: string, more: { attachments?: object[]; [k: string]: unknown }): Promise<boolean> {
  await anew(a.id);
  if (a.status === 'running') return false;
  const to = await insteadOf({ runtime: String(a.provider), model: a.model }, rightsNow(a), host, String(a.cwd ?? '')); if (!to) return false;
  await switchTo(a.id, host, to, text, await handed(a.id, host, { program: to.runtime, model: to.model }), more);   // it throws when the earlier work cannot be read: the message stays in the box, the chat with its program
  return true;
}

// The error of a chat that stands: what it was, so a new one is read anew.
const keyOf = (a: any) => `${a.lastUserMessageAt ?? ''}|${String(a.lastError ?? '').slice(0, 300)}`;

// The desk will still go on with this chat: a used-up plan that does not need the owner.
export async function holds(a: any): Promise<boolean> {
  if (a?.status === 'error' && lostLine(String(a.lastError ?? ''))) { const l = (await neverBook()).lost[a.id]; return !l || l.of !== String(a.lastUserMessageAt ?? '') || (!l.off && often(l.sent) < 3); }
  const h = (await neverBook()).hit[a?.id]; if (a?.status === 'closed') return stands(a, h);
  if (a?.status !== 'error' || outOf(String(a.lastError ?? '')) === null) return false;
  return !h || h.key !== keyOf(a) || h.until !== 0;
}

// What the plugin asks of a helper that failed: is it over, or does this desk still move it on or wake it? A lost line is mended only on this Mac.
export async function goesOn(a: any, host: string): Promise<boolean> {
  if (a?.status === 'closed') { const l = (await neverBook()).lost[a.id]; if (!host && l && l.of === String(a.lastUserMessageAt ?? '') && !l.off && often(l.sent) < 3) return true; }
  return !(host && lostLine(String(a?.lastError ?? ''))) && holds(a);
}

const words = (why: string) => `${why} Look at the files first, then go on with the last request.`;
const busy = new Set<string>();

// When the limit was said: the last line of the chat, or the agent's last change, whichever is earlier.
async function saidAt(a: any, now: number): Promise<number> {
  const line = Date.parse((await chatOf(String(a.id), 1).catch(() => null))?.entries?.at(-1)?.timestamp ?? '') || Infinity;
  return Math.min(line, Date.parse(a.updatedAt) || now);
}

// A chat that lost its line goes on in its own program once this Mac is awake and has a network: three times an hour, then it is the owner's. A chat of another machine is that machine's.
// The engine lets a failed chat go after a while ("closed"), so what was seen is kept, and the request it stopped in: another message since then, and it is over.
const often = (sent: number[], now = Date.now()): number => sent.filter((t) => now - t < 3600000).length;
export function afterLoss(a: any, l: Lost | undefined, now = Date.now()): 'no' | 'note' | 'over' | 'stop' | 'send' {
  const of = String(a.lastUserMessageAt ?? ''), lost = a.status === 'error' && lostLine(String(a.lastError ?? ''));
  if (lost && l?.of !== of) return 'note';
  if (!l || !l.of) return 'no';
  if (l.of !== of || !(lost || a.status === 'closed') || a.archivedAt) return 'over';
  return !l.off && often(l.sent, now) < 3 ? 'send' : 'stop';
}
// With the lid shut a Mac wakes for some seconds each minute, without a screen: a chat sent on then stops again at once.
const awake = async (): Promise<boolean> => {
  const can = await new Promise<string>((done) => execFile('/usr/bin/pmset', ['-g', 'systemstate'], { timeout: 3000 }, (_e, out) => done(String(out))));
  return (process.platform !== 'darwin' || /Capabilities are:.*Graphics/.test(can)) && await lookup('github.com').then(() => true, () => false);
};
export async function relink(a: any, started: number): Promise<void> {
  const id = String(a.id), b = await neverBook(), l = b.lost[id], now = Date.now(), what = afterLoss(a, l, now), of = String(a.lastUserMessageAt ?? '');
  if (what === 'note') { b.lost[id] = { of, sent: (l?.sent ?? []).filter((t) => now - t < 3600000), ...(wakes(await saidAt(a, now), started) ? {} : { off: true }) }; return; }
  if (what === 'no') { if (l && !often(l.sent, now)) delete b.lost[id]; return; }
  if (what === 'over') { if (often(l!.sent, now)) l!.of = ''; else delete b.lost[id]; return; }   // the count stays for the hour
  if (what !== 'send' || busy.has(id) || !await awake()) return;
  busy.add(id);
  try {
    const again = await agentOf(id).catch(() => null);   // another desk on this engine, or the owner, may have done it
    if (!again || again.status === 'running' || String(again.lastUserMessageAt ?? '') !== of) return;
    l!.sent.push(now); await save();
    await ask({ type: 'send_agent_message_request', agentId: id, text: words('The network was away for a while.'), messageId: randomUUID() }, 60000, '');
  } finally { busy.delete(id); await save(); }
}

// A switch that waits for the earlier work: how often it was tried, and when it is tried again. In memory: after a restart of the desk it is tried at once.
const later = new Map<string, { n: number; next: number }>(), FIRST = (process.env.DESK_TEST && Number(process.env.NEVER_HOLD_MS)) || 5000;
const hold = (id: string): void => { const n = (later.get(id)?.n ?? 0) + 1; later.set(id, { n, next: Date.now() + Math.min(300000, FIRST * 2 ** (n - 1)) }); waits.set(id, WAITING); };
const letGo = (id: string): void => { if (later.delete(id)) waits.delete(id); };
// An engine that starts again, or lets a failed chat go, calls it closed. When nobody wrote since, it stands as before: by what this desk noted of it (hit), and when the engine stopped before the desk had looked,
// by the error, which the engine keeps until the next turn.
const noted = (a: any, h: { key: string } | undefined): boolean => !!h && h.key.startsWith(`${a.lastUserMessageAt ?? ''}|`);
export const stands = (a: any, h: { key: string; until: number } | undefined): boolean => a.status === 'error' || (a.status === 'closed' && !a.archivedAt && (noted(a, h) ? !!h!.until : outOf(String(a.lastError ?? '')) !== null));
export async function goOn(a: any, host: string, started: number): Promise<void> {
  const id = String(a.id), b = await neverBook(), now = Date.now();
  if (!stands(a, b.hit[id])) letGo(id);
  if (a.status === 'idle') { delete b.tried[id]; delete b.wait[id]; delete b.hit[id]; return; }   // the request is done
  if (!stands(a, b.hit[id])) { delete b.wait[id]; return; }
  if (busy.has(id)) return;
  const key = a.status === 'closed' && noted(a, b.hit[id]) ? b.hit[id]!.key : keyOf(a), runtime = String(a.provider ?? ''), plan = planOf(runtime, String(a.model ?? ''));
  let hit = b.hit[id];
  if (hit?.key !== key) {
    if (outOf(String(a.lastError ?? '')) === null) { delete b.wait[id]; delete b.hit[id]; return; }
    const said = await saidAt(a, now), until = outOf(String(a.lastError ?? ''), said, await zoneOf(host));
    // It stopped before this desk started: the owner has seen it, and nothing wakes it by surprise.
    if (until === null || !wakes(said, started)) { b.hit[id] = { key, until: 0 }; return; }
    hit = b.hit[id] = { key, until };
    if (until > now) { if (!b.marked[plan]) b.marked[plan] = now; b.out[plan] = Math.max(b.out[plan] ?? 0, until); }
  }
  if (!hit.until || (b.wait[id] ?? 0) > now || (later.get(id)?.next ?? 0) > now) return;
  if (a.metadata?.['bakery.small']?.fallback) return;   // its first turn: the plugin starts the lead's program instead (engine/server/helpers.ts), and takes this away when it does not
  const had = b.tried[id]; busy.add(id);
  try {
    const waited = !!b.wait[id];
    if (waited) delete b.tried[id];   // a plan is back: a new round
    const fit = await fits(host, String(a.cwd ?? ''), rightsNow(a)), own = waited && !isOut(b.out, plan, now);
    const tried = [...new Set([...(b.tried[id] ?? []), ...(own ? [] : [runtime])])], to = nextOf(fit, b.out, tried, now);
    if (!to) {
      if (await searching(host)) { later.set(id, { n: 0, next: now + FIRST }); return; }   // an engine that just started does not know all its programs yet
      const until = fit.length ? firstReset([...fit.map((t) => t.plan), plan], b.out, now) : null;
      if (until) b.wait[id] = until; else { delete b.wait[id]; hit.until = 0; }
      return;
    }
    // The earlier work first: while it cannot be read the chat stays, says so, and is looked at again with growing pauses. A program that could not read all of it is passed over.
    let past: object[] = [];
    if (to.runtime !== runtime) try { past = await handed(id, host, { program: to.runtime, model: to.model }, false, { pauses: QUICK }); } catch (e) { if (e instanceof CannotTake) { console.error(`never-stop ${id}: ${e.message}`); b.tried[id] = [...tried, to.runtime]; } else hold(id); return; }
    // Another desk on this engine may have done it: Paseo's own state decides.
    const again = await agentOf(id).catch(() => null);
    if (!again || !stands(again, hit) || (again.status === 'error' && keyOf(again) !== key) || String(again.provider ?? '') !== runtime) return;
    b.tried[id] = [...tried, to.runtime]; delete b.wait[id]; await save();   // written first: a switch that fails is not asked for again
    const text = words(to.runtime === runtime || own ? 'The plan is back.' : `The plan of ${runtime} ran out.`);
    if (to.runtime === runtime) await ask({ type: 'send_agent_message_request', agentId: id, text, messageId: randomUUID() }, 60000, host);
    else await switchTo(id, host, to, text, past);
    letGo(id); delete b.hit[id];
  } catch (e) {
    console.error(`never-stop ${id}: ${(e as Error).message}`);
    // The engine went away, maybe between the read and the switch. When it is back its own state says whether the switch was made; if not, the same is tried again with a new read.
    if (e instanceof NoAnswer) { if (had) b.tried[id] = had; else delete b.tried[id]; hold(id); } else { letGo(id); delete b.hit[id]; }
  } finally { busy.delete(id); await save(); }
}

// A chat of that plan that finished a turn started after the mark: the plan is back. No request of our own.
async function back(a: any): Promise<void> {
  const b = await neverBook(), plan = planOf(String(a.provider ?? ''), String(a.model ?? ''));
  if (!isOut(b.out, plan) || !proved(a, b.marked[plan] ?? OPENED)) return;
  delete b.out[plan]; delete b.marked[plan];
  for (const id of Object.keys(b.wait)) b.wait[id] = 1;
}

// machines: what each said last, this Mac as ''. The desk reads them already; this asks nothing of its own.
// there: whether the owner is at this Mac, for a desk with a screen. The other machines are told with the small jobs, so a phone service there keeps quiet too.
export function watchNever(machines: () => Promise<[string, any[]][]>, there?: () => Promise<boolean>): void {
  if (barred()) return;
  if (there) atDesk = there;
  const started = Date.now();
  let looking = false;
  setInterval(async () => {
    if (looking) return; looking = true;
    try {
      const all = await machines();
      for (const [host, agents] of all) void askAgain(host, agents);
      for (const [host, agents] of all) for (const a of agents) { await back(a).catch((e) => console.error(`never-stop ${a.id}: ${(e as Error).message}`)); if (!host) await relink(a, started).catch((e) => console.error(`never-stop ${a.id}: ${(e as Error).message}`)); await goOn(a, host, started).catch((e) => console.error(`never-stop ${a.id}: ${(e as Error).message}`)); }
      const b = await neverBook(); for (const [plan, t] of Object.entries(b.out)) if (t <= Date.now()) { delete b.out[plan]; delete b.marked[plan]; }
      for (const [host, agents] of all) { const goes: string[] = []; for (const a of agents) if (a.metadata?.['bakery.helper'] && await goesOn(a, host)) goes.push(String(a.id)); void handSmall(host, b, goes); }
      await save();
    } catch { /* Paseo is away: the next look tries again */ } finally { looking = false; }
  }, 3000).unref();
}

let atDesk = async (): Promise<boolean> => false;
const SELF = randomUUID();   // this desk, among those on one engine
const told = new Map<string, { value: string; at: number; goes: string[] }>(), handing = new Set<string>();
export async function handSmall(host: string, b: Pick<Book, 'small' | 'out'>, goes: string[] = [], call: typeof askPlugin = askPlugin, there = atDesk) {
  const input = { program: b.small, out: b.out, desk: SELF, goes }, value = JSON.stringify(input), had = told.get(host);
  if (handing.has(host) || (had?.value === value && Date.now() - had.at < 60000)) return;
  handing.add(host);
  try {
    const here = !!host && await there().catch(() => false);   // asked once a minute, with the call; the machine that hears it writes down when, since two clocks may differ
    await call({ type: 'plugin.rpc.invoke.request', pluginId: 'bakery-fence', method: 'small-jobs', input: { ...input, ...(here ? { there: true } : {}) } }, 8000, host);
    told.set(host, { value, at: Date.now(), goes });
  } catch { /* the machine may be away; the next tick tries it */ } finally { handing.delete(host); }
}
