// A chat may ask to start a workflow. It does not start one: the desk does, from the owner's press.
// One open card a chat. Five asks a day, then the chat is told to ask the owner itself.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { asksOf } from './cards.ts';

const WAIT = 'still waiting, call again with the same words';
const WAIT_MS = 9 * 60_000;
const A_DAY = 5;
const TEXT = 20000;

export interface FlowAgent { id: string; cwd: string; parentAgentId: string | null; labels?: Record<string, string> }
export interface Want { id: string; chat: string; text: string; build: string; review: string; cwd: string; at: number }
interface Pending extends Want { key: string; answer?: string; finish?: (v: string) => void; taken?: string; takenAt?: number; shown?: boolean; cannot?: string }
interface Asked { day: string; n: number }
interface RunStep { name: string; state: string }
export interface RunBrief { project: string; id: string; title: string; state: string; at: number; steps: RunStep[]; waits: string }

const wants = new Map<string, Pending>();
const asked = new Map<string, Asked>();
const byDesk = new Map<string, { at: number; runs: RunBrief[] }>();
const FRESH = 150_000;
let runs: RunBrief[] = [];
let home = '';
const fileOf = () => join(home, 'bakery-fence', 'flows.json');
const keyOf = (text: string, build: string, review: string) => JSON.stringify([text, build, review]);
const dayOf = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const sweep = (now = Date.now()) => { const day = dayOf(now); for (const [chat, n] of asked) if (n.day !== day) asked.delete(chat); };
const keep = () => {
  if (!home) return;
  sweep();
  mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 });
  const rows = [...wants.values()].map(({ finish: _f, ...p }) => p);
  writeFileSync(fileOf() + '.new', JSON.stringify({ wants: rows, asked: [...asked] }), { mode: 0o600 });
  renameSync(fileOf() + '.new', fileOf());
};

export function bindFlows(at: string) {
  home = at;
  wants.clear(); asked.clear();
  try {
    const raw = existsSync(fileOf()) ? JSON.parse(readFileSync(fileOf(), 'utf8')) : {};
    for (const p of Array.isArray(raw?.wants) ? raw.wants : []) if (p?.chat && p?.id && p?.text) wants.set(String(p.chat), { ...p, build: String(p.build ?? ''), review: String(p.review ?? ''), finish: undefined });
    for (const [chat, n] of Array.isArray(raw?.asked) ? raw.asked : []) if (chat && n?.day) asked.set(String(chat), { day: String(n.day), n: Number(n.n) || 0 });
  } catch { wants.clear(); asked.clear(); }
}

export const LOST = 'Start was pressed, but it is not known whether it started. Look with `bakery_look`.';
const TAKEN_FOR = 2 * 60_000, CARD_FOR = 60_000;
function ageWants(now = Date.now()) {
  for (const p of [...wants.values()]) {
    if (p.answer !== undefined) continue;
    if (p.taken && now - (p.takenAt ?? p.at) >= TAKEN_FOR) settle(p.id, p.chat, LOST);
    else if (!p.shown && !p.taken && p.cannot && now - p.at >= CARD_FOR) refuseFlow(p.id, p.chat, p.cannot);
  }
}
export const wantsOf = (now = Date.now()): Want[] => { ageWants(now); return [...wants.values()].filter((p) => p.answer === undefined && !p.taken).map(({ id, chat, text, build, review, cwd, at }) => ({ id, chat, text, build, review, cwd, at })); };
export const openFlow = (chat: string): boolean => { const p = wants.get(chat); return !!p && p.answer === undefined; };
export function dropFlow(chat: string) {
  const p = wants.get(chat); if (!p) return;
  p.finish?.(WAIT); wants.delete(chat); keep();
}

const word = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
// The task keeps its lines and its tabs. Other control characters go. What is stored is what the card shows and what runs.
const taskOf = (v: unknown) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/^[ \t\n\r]+|[ \t\n\r]+$/g, '');

export async function askFlow(me: FlowAgent, o: { text?: unknown; build?: unknown; review?: unknown }, opt: { signal?: AbortSignal; now?: number; wait?: number } = {}): Promise<string> {
  if (me.parentAgentId) throw new Error('A helper asks for none');
  if (me.labels?.['bakery.run']) throw new Error('This chat is in a workflow');
  const text = taskOf(o.text);
  if (!text) throw new Error('Say what to do');
  if (text.length > TEXT) throw new Error('That is over 20,000 characters');
  const build = word(o.build, 80), review = word(o.review, 80), now = opt.now ?? Date.now(), key = keyOf(text, build, review);
  if (asksOf(me.id).length) throw new Error('One open card a chat');
  const had = wants.get(me.id);
  if (had && had.answer === undefined && had.key !== key) throw new Error('One open card a chat');
  if (had && had.key === key && had.answer !== undefined) { const a = had.answer; wants.delete(me.id); keep(); return a; }
  const d = new Date(now), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, n = asked.get(me.id);
  if (!(had && had.key === key)) {
    const used = n?.day === day ? n.n : 0;
    if (used >= A_DAY) throw new Error('Ask the owner');
    asked.set(me.id, { day, n: used + 1 });
  }
  const p: Pending = had && had.key === key ? had : { id: 'flow-' + randomBytes(8).toString('hex'), chat: me.id, text, build, review, cwd: me.cwd, at: now, key };
  wants.set(me.id, p); keep();
  if (p.answer !== undefined) { const a = p.answer; wants.delete(me.id); keep(); return a; }
  if (opt.signal?.aborted) return WAIT;
  const { promise, resolve } = Promise.withResolvers<string>();
  const timer = setTimeout(() => { if (p.finish === finish) p.finish = undefined; resolve(WAIT); }, opt.wait ?? WAIT_MS);
  timer.unref?.();
  const finish = (v: string) => { clearTimeout(timer); opt.signal?.removeEventListener('abort', gone); resolve(v); };
  const gone = () => { if (p.finish === finish) p.finish = undefined; clearTimeout(timer); resolve(WAIT); };
  p.finish = finish;
  opt.signal?.addEventListener('abort', gone, { once: true });
  return promise;
}

function settle(id: string, chat: string, said: string) {
  const p = wants.get(chat); if (!p || p.id !== id) return;
  p.answer = said;
  if (p.finish) { const f = p.finish; p.finish = undefined; wants.delete(chat); keep(); f(said); return; }
  keep();
}
// A refusal before a card was shown is not one of the five. The count goes back before the chat can ask again.
export function refuseFlow(id: string, chat: string, why: string) {
  const p = wants.get(chat); if (!p || p.id !== id) return;
  const day = dayOf(p.at), n = asked.get(chat);
  if (n && n.day === day && n.n > 0) asked.set(chat, { day, n: n.n - 1 });
  settle(id, chat, `Not started: ${why}`);
}
export const doneFlow = (id: string, chat: string, said: string) => settle(id, chat, said === 'No' ? 'The owner said no.' : said);

// One press, once, before any desk starts a run. A second desk, or this one after a restart, does not get it.
export function takeFlow(id: string, chat: string, desk: string, now = Date.now()): boolean {
  const p = wants.get(chat);
  if (!p || p.id !== id || p.answer !== undefined || !desk) return false;
  if (p.taken && p.taken !== desk) return false;
  if (!p.taken) { p.taken = desk; p.takenAt = now; keep(); }
  return true;
}
export function noteCannot(id: string, chat: string, why: string) {
  const p = wants.get(chat); if (!p || p.id !== id || p.answer !== undefined || p.shown || !why) return;
  if (!p.cannot) { p.cannot = why; keep(); }
}
export function noteShown(id: string, chat: string) {
  const p = wants.get(chat); if (!p || p.id !== id || p.shown) return;
  p.shown = true; keep();
}

// Each desk's list, so two desks do not wipe each other. One that has not said so lately is dropped: a restarted engine hears the rest on the next send.
export function setRuns(desk: string, list: RunBrief[], now = Date.now()) {
  if (!desk) return;
  byDesk.set(desk, { at: now, runs: Array.isArray(list) ? list : [] });
  for (const [id, d] of byDesk) if (now - d.at > FRESH) byDesk.delete(id);
  runs = [...byDesk.values()].flatMap((d) => d.runs);
}
// No id: one line a run. An id of this project's run: its steps, and what it waits for. Anything else: null, so a chat id is looked up as before.
export function flowLook(project: string, id?: string, now = Date.now()): string | null {
  for (const [desk, d] of byDesk) if (now - d.at > FRESH) byDesk.delete(desk);
  const byId = new Map<string, RunBrief>();
  for (const d of [...byDesk.values()].sort((a, b) => a.at - b.at)) for (const r of d.runs) byId.set(r.id, r);
  runs = [...byId.values()];
  const mine = runs.filter((r) => r.project === project);
  if (!id) return mine.map((r) => `${r.id}  ${r.title.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'run'}  ${r.state}  ${Math.max(0, Math.round((now - r.at) / 60000))}`).join('\n');
  const r = mine.find((x) => x.id === id); if (!r) return null;
  return [r.title, ...r.steps.map((s) => `${s.name}  ${s.state}`), r.waits ? `waits: ${r.waits}` : 'waits: nothing'].join('\n');
}
