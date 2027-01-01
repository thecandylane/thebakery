// The Baker's run, as one window sees it: the runner agent with the id `baker`, folded from its events (agent-run.ts) like any real agent's, and the
// cards of the tool server's gate that wait for the owner. A card is also an approval of the store (holdApproval), so Waiting, the Needs You window and Y/N see it.
// Each window that shows the widget (the desk, the popped-out Baker) connects once: it replays the run's log, then follows the live events.
import { empty, reduce } from './agent-run.ts';
import type { AskView, RunView } from './agent-run.ts';
import { bakerId } from './live.ts';
import { holdApproval, releaseApproval } from './store.ts';

interface Reply { ok?: boolean; data?: unknown; error?: unknown }
interface Bk {
  agents?: { runtimes(): Promise<Reply>; onEvent(cb: (e: unknown) => void): void; replay(id: string, after: number): Promise<Reply>; stop(id: string): Promise<Reply>; set(id: string, o: Record<string, unknown>): Promise<Reply>; answer(id: string, ask: string, decision: string, text?: string): Promise<Reply> };
  baker?: { send(t: string, v?: unknown): void; on(cb: (t: string, v: unknown) => void): void; pending?(): Promise<unknown>; say?(text: string, o: { runtime: string; mode: string }): Promise<Reply> };
}
const bk = (): Bk | undefined => (globalThis as { bakery?: Bk }).bakery;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const first = (e: unknown): string => String(e instanceof Error ? e.message : e ?? '').split('\n').filter(Boolean).pop()?.trim().slice(0, 300) || 'failed';

export interface Need { card: string; id: string; title: string; risk: string; args: Record<string, string>; at: number }
export const ID = 'baker';

// ---- the run
export const view: RunView = empty();
const times = new Map<number, number>();   // an item's seq -> when its event happened, to put it among the action cards
export const timeOf = (seq: number): number => times.get(seq) ?? 0;
let needs: Need[] = [];
export const needing = (): readonly Need[] => needs;
const subs = new Set<() => void>();
export const onChange = (fn: () => void): (() => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
const tell = () => subs.forEach((fn) => fn());

function feed(list: unknown[]): void {
  for (const e of list) {
    reduce(view, e);
    if (isObj(e) && typeof e.seq === 'number' && typeof e.ts === 'number') times.set(e.seq, e.ts);
  }
  tell();
}

// ---- the cards of the gate
const approvalId = (card: string) => `bk:${card}`;
function addNeed(v: unknown): void {
  if (!isObj(v) || typeof v.card !== 'string' || typeof v.id !== 'string' || typeof v.title !== 'string' || needs.some((n) => n.card === v.card)) return;
  const args: Record<string, string> = {};
  if (isObj(v.args)) for (const [k, x] of Object.entries(v.args)) if (typeof x === 'string') args[k] = x.slice(0, 60000);   // whole: what is allowed is what is shown
  const n: Need = { card: v.card.slice(0, 80), id: v.id.slice(0, 80), title: v.title.slice(0, 120), risk: typeof v.risk === 'string' ? v.risk.slice(0, 20) : 'run', args, at: typeof v.at === 'number' ? v.at : Date.now() };
  needs = [...needs, n];
  holdApproval({ id: approvalId(n.card), thread: bakerId() || ID, question: `Baker: ${n.title}`, command: [n.title, ...Object.values(n.args)].join(' ').slice(0, 300), where: 'laptop' }, (d) => answerNeed(n.card, d === 'allow'));
  tell();
}
export const answerNeed = (card: string, allow: boolean): void => bk()?.baker?.send('answer', { card, allow });

let wired = false;
export function connect(): void {
  const b = bk();
  if (wired || !b?.baker) return;
  wired = true;
  b.baker.on((t, v) => {
    if (t === 'again') { for (const n of needs) releaseApproval(approvalId(n.card), 'deny'); needs = []; tell(); }   // a server that started anew has none of the old cards; it tells the ones it has
    else if (t === 'need') addNeed(v);
    else if (t === 'done' && isObj(v) && typeof v.card === 'string') {
      needs = needs.filter((n) => n.card !== v.card);
      releaseApproval(approvalId(v.card), v.allow === true ? 'allow' : 'deny');
      tell();
    }
  });
  void b.baker.pending?.().then((l) => { if (Array.isArray(l)) l.forEach(addNeed); }, () => { /* none */ });
  if (!b.agents) return;
  // live events wait while the log is replayed: the replay is older, and an event is skipped when its seq is not past the view's
  let held: unknown[] | null = [];
  b.agents.onEvent((e) => { const l: unknown[] = Array.isArray(e) ? e : [e]; if (isObj(l[0]) && l[0].id === ID) { if (held) held.push(...l); else feed(l); } });
  void b.agents.replay(ID, 0).then((r) => (r?.ok && Array.isArray(r.data) ? r.data : []), () => []).then((log) => { const q = held ?? []; held = null; feed([...log, ...q]); });
}

// ---- what the widget does with it
export const can = (): boolean => typeof bk()?.baker?.say === 'function';
export const alive = (): boolean => view.seq > 0 && view.exit === undefined;
export const asking = (): readonly AskView[] => view.asks;
export async function say(text: string, o: { runtime: string; mode: string }): Promise<string> {
  try {
    const r = await bk()?.baker?.say?.(text, o);
    return r?.ok ? '' : first(r?.error ?? 'could not send');
  } catch (e) { return first(e); }
}
export async function answerAsk(ask: string, decision: string, text?: string): Promise<string> {
  try { const r = await bk()?.agents?.answer(ID, ask, decision, text); return r?.ok ? '' : first(r?.error ?? 'no answer'); } catch (e) { return first(e); }
}
export async function stop(): Promise<void> { try { await bk()?.agents?.stop(ID); } catch { /* it was not running */ } }
// a run that is going takes its new mode at once; one that is not takes it when it starts
export async function setMode(mode: string): Promise<string> {
  if (!alive()) return '';
  try { const r = await bk()?.agents?.set(ID, { mode }); return r?.ok ? '' : first(r?.error ?? 'could not set it'); } catch (e) { return first(e); }
}
// The runtimes that are installed, with their modes.
export interface Runtime { runtime: string; modes: string[] }
let rts: Promise<Runtime[]> | null = null;
export const runtimes = (): Promise<Runtime[]> => (rts ??= (async () => {
  try {
    const r = await bk()?.agents?.runtimes();
    const l = r?.ok && Array.isArray(r.data) ? (r.data as { runtime: string; ok: boolean; modes: string[] }[]).filter((x) => x.ok).map((x) => ({ runtime: x.runtime, modes: x.modes })) : [];
    if (!l.length) rts = null;
    return l;
  } catch { rts = null; return []; }
})());

// The pills' last choice, kept in this browser (a convenience: the Baker's own mode is the run's)
const KEY = 'bakery.baker.pills.v1';
export function pills(): { runtime: string; mode: string } {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (isObj(v) && typeof v.runtime === 'string' && typeof v.mode === 'string') return { runtime: v.runtime, mode: v.mode }; } catch { /* the defaults */ }
  return { runtime: 'claude', mode: 'ask' };
}
export function savePills(p: { runtime: string; mode: string }): void { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* not kept */ } }
