// The numbers behind the right read:usage (apps.ts): agents now, tokens and cost by day, and what was refused or failed. Numbers and names only: a name goes through name() or site(), every other word is one of ours below.
// The engine says what a chat has cost and used so far, never on which day. So what it says is compared with what it said before, and the rise is put on a day; what was there before the first look has no day and is left out.
//   DATA/usage.json   {v, since, chats: {<id>: what it said last}, days: {<day>: {<[project, model, plan]>: Sum}}, tells: {<program>: [cost, tokens]}}
import { readFile, rename, writeFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { join } from 'node:path';
import { redact } from '../node/redact.ts';

export interface Sum { cost: number | null; in: number; out: number; read: number; told: boolean }   // cost: null when no program told one. told: whether tokens were
interface Last { cost: number; in: number; out: number; read: number; at: number }
interface Book { v: 1; since: number; chats: Record<string, Last>; days: Record<string, Record<string, Sum>>; tells: Record<string, [boolean, boolean]> }
export interface Trouble { who: string; what: string; refused: boolean; count: number; at: number }
export interface Host { host: string; count: number; at: number }
export interface Usage {
  since: number; days: ({ day: string; counted: boolean } & Sum)[]; projects: ({ name: string } & Sum)[]; models: ({ name: string } & Sum)[]; plan: number; silent: { cost: string[]; tokens: string[] };
  now: { working: number; waiting: number; failed: number } | null; trouble: Trouble[] | null; hosts: Host[] | null;
}
export const DAYS = 14, KEEP = 31;
const DAY = 864e5, two = (n: number) => String(n).padStart(2, '0');
export const dayOf = (t: number): string => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const daysTo = (t: number, n: number): string[] => { const d = new Date(t); return Array.from({ length: n }, (_, i) => dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (n - 1 - i), 12).getTime())); };

// The last part of what may be a path or an address, short and on one line.
export const name = (v: unknown, none: string): string => redact(String(v ?? '').split(/[\\/]/).filter(Boolean).at(-1) ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 60) || none;
// A host as the site it is of: a program can put any word in front of that.
export const site = (h: string): string => { if (isIP(h)) return h; const p = h.toLowerCase().split('.').filter(Boolean); return p.slice(p.at(-1)?.length === 2 && (p.at(-2)?.length ?? 9) <= 3 ? -3 : -2).join('.').replace(/[^a-z0-9.-]/g, '').slice(0, 60) || 'unknown'; };

// How a program counts tokens. Claude tells those of the turn that ended; omp and pi those of the whole session. Codex tells its last request alone, and of the others it is not known: those are not added up.
const COUNTS: Record<string, 'turn' | 'all'> = { claude: 'turn', omp: 'all', pi: 'all' };
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const rise = (now: number, was: number): number => (now >= was ? now - was : now);   // a lower total is one that began again
const sum = (): Sum => ({ cost: null, in: 0, out: 0, read: 0, told: false });
const plus = (a: Sum, b: Sum): Sum => ({ cost: a.cost === null && b.cost === null ? null : (a.cost ?? 0) + (b.cost ?? 0), in: a.in + b.in, out: a.out + b.out, read: a.read + b.read, told: a.told || b.told });

export async function usageBook(o: { file: string; plan(host: string, program: string, id: string): Promise<boolean>; now?: () => number }) {
  const now = o.now ?? Date.now;
  let broken = false;
  const book: Book = await readFile(o.file, 'utf8').then((t) => { const b = JSON.parse(t); if (b?.v !== 1 || !b.days || !b.chats || !b.tells) throw new Error('not readable'); return b; }).catch((e) => { if (e.code !== 'ENOENT') { broken = true; console.error('usage:', e.message); } return { v: 1, since: now(), chats: {}, days: {}, tells: {} }; });
  let line: Promise<unknown> = broken ? rename(o.file, `${o.file}.bad-${now()}`).catch(() => {}) : Promise.resolve();
  const save = () => { const text = JSON.stringify(book); line = line.then(async () => { await writeFile(o.file + '.new', text, { mode: 0o600 }); await rename(o.file + '.new', o.file); }).catch((e) => console.error('usage:', e.message)); return line; };

  // The agents of a machine as the engine lists them.
  async function saw(host: string, agents: any[]): Promise<void> {
    const rows: { at: number; host: string; program: string; id: string; key: [string, string]; s: Sum }[] = []; let changed = false;
    for (const a of agents) {
      const id = String(a?.id ?? ''), u = a?.lastUsage, program = String(a?.provider ?? ''), t = now(); if (!id || !u || Object.hasOwn(Object.prototype, id)) continue;
      const kind = Object.hasOwn(COUNTS, program) ? COUNTS[program] : undefined, had = Object.hasOwn(book.chats, id) ? book.chats[id] : undefined;
      const heard = kind && (num(u.inputTokens) || num(u.outputTokens)), cost = num(u.totalCostUsd) || had?.cost || 0;   // while a turn runs the engine may leave them out, and a crash says zero
      const last: Last = { cost, in: heard ? num(u.inputTokens) : had?.in ?? 0, out: heard ? num(u.outputTokens) : had?.out ?? 0, read: heard ? num(u.cachedInputTokens) : had?.read ?? 0, at: t };
      const same = !!had && (['cost', 'in', 'out', 'read'] as const).every((k) => had[k] === last[k]); if (same && t - had.at < DAY) continue;
      book.chats[id] = last; changed = true; if (same || (!had && !(Date.parse(a.createdAt) >= book.since))) continue;   // the first look at an older chat: when it spent that, nobody knows
      const was = had ?? { cost: 0, in: 0, out: 0, read: 0 }, by = (k: 'in' | 'out' | 'read') => (!heard ? 0 : kind === 'turn' ? last[k] : rise(last[k], was[k]));
      const s: Sum = { cost: cost > 0 ? rise(cost, was.cost) : null, in: by('in'), out: by('out'), read: by('read'), told: !!heard };
      const p = name(program, 'unknown'), tells = Object.hasOwn(book.tells, p) ? book.tells[p]! : [false, false] as [boolean, boolean]; book.tells[p] = [tells[0] || cost > 0, tells[1] || !!heard];
      rows.push({ at: Math.min(t, Math.max(book.since, Date.parse(a.updatedAt) || t)), host, program, id, key: [name(a.projectName, 'No project'), name(a.model ?? a.runtimeInfo?.model, 'unknown')], s });   // the desk may have been shut: the day it was last at work
    }
    // A program that works and tells nothing at all is named, so nobody takes its silence for nothing spent.
    for (const a of agents) { const p = name(a?.provider, 'unknown'); if (a?.status === 'running' && !Object.hasOwn(book.tells, p)) { book.tells[p] = [false, false]; changed = true; } }
    if (!changed) return;
    for (const r of rows) {
      const plan = r.s.cost ? await o.plan(r.host, r.program, r.id).catch(() => false) : false, day = book.days[dayOf(r.at)] ??= {}, k = JSON.stringify([...r.key, plan]); day[k] = plus(day[k] ?? sum(), r.s);
    }
    const first = dayOf(now() - KEEP * DAY); for (const d of Object.keys(book.days)) if (d < first) delete book.days[d];
    for (const [id, c] of Object.entries(book.chats)) if (now() - c.at > KEEP * DAY) delete book.chats[id];
    await save();
  }

  function view(more: Pick<Usage, 'now' | 'trouble' | 'hosts'>): Usage {
    const by = [new Map<string, Sum>(), new Map<string, Sum>()] as const, first = dayOf(book.since); let plan = 0;
    const days = daysTo(now(), DAYS).map((day) => {
      let all = sum();
      for (const [k, s] of Object.entries(book.days[day] ?? {})) { const [project, model, paid] = JSON.parse(k); all = plus(all, s); if (paid) plan += s.cost ?? 0; by[0].set(project, plus(by[0].get(project) ?? sum(), s)); by[1].set(model, plus(by[1].get(model) ?? sum(), s)); }
      return { day, counted: day >= first, ...all };
    });
    const rows = (m: Map<string, Sum>) => [...m].map(([n, s]) => ({ name: n, ...s })).sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0) || b.in + b.out - a.in - a.out).slice(0, 50), quiet = (i: 0 | 1) => Object.entries(book.tells).filter(([, t]) => !t[i]).map(([p]) => p).sort();
    return { since: book.since, days, projects: rows(by[0]), models: rows(by[1]), plan, silent: { cost: quiet(0), tokens: quiet(1) }, ...more };
  }
  return { saw, view };
}

// ---- what was refused or failed, from the event log. What a line is about and why it failed can hold a path or the words of an error: neither goes out, and the action is said in one of these words.
const ACTS: Record<string, string> = {
  apps: 'Apps', app: 'App command', archive: 'Put away', baker: 'Baker', calendar: 'Calendar', doc: 'Documents', docs: 'Documents', fence: 'Fence', file: 'Files', git: 'Git', job: 'Jobs', lab: 'Lab', mac: 'This Mac', models: 'Models', phone: 'Phone', run: 'Workflow',
  send: 'Message', services: 'Services', start: 'New agent', switch: 'Switch program', term: 'Terminal', ticket: 'Tickets', upload: 'Upload',
}, OF_APP: Record<string, string> = { read: 'Read', do: 'Open', store: 'Own data', call: 'Own program', action: 'Command' }, WHO: Record<string, string> = { user: 'You', agent: 'Agent', system: 'Desk' };
const word = (l: Record<string, string>, k: string): string => (Object.hasOwn(l, k) ? l[k]! : 'Other');
export function troubleIn(text: string, from: number): Trouble[] {
  const all = new Map<string, Trouble>();
  for (const l of text.split('\n')) {
    let e: any; try { e = JSON.parse(l); } catch { continue; } const at = Date.parse(e?.at); if (e?.ok !== false || !(at >= from)) continue;
    const kind = String(e.actor?.kind), app = kind === 'app' && /^[a-z][a-z0-9-]{0,30}\.[a-z][a-z0-9-]{0,30}$/.test(e.actor?.id), action = String(e.action ?? '');
    const who = app ? e.actor.id : word(WHO, kind), what = app ? word(OF_APP, action) : word(ACTS, action.split('.')[0]!), refused = e.why === 'not granted' || e.why === 'not allowed', k = JSON.stringify([who, what, refused]), t = all.get(k);
    if (t) { t.count++; t.at = Math.max(t.at, at); } else all.set(k, { who, what, refused, count: 1, at });
  }
  return [...all.values()].sort((a, b) => b.at - a.at).slice(0, 20);
}
export async function trouble(data: string, now = Date.now()): Promise<Trouble[] | null> {
  const from = now - DAYS * DAY, months = [...new Set([from, now].map((t) => new Date(t).toISOString().slice(0, 7)))];
  try { return troubleIn((await Promise.all(months.map((m) => readFile(join(data, 'events', `${m}.jsonl`), 'utf8').catch((e) => { if (e.code === 'ENOENT') return ''; throw e; })))).join('\n'), from); } catch { return null; }
}
export function hostsIn(rows: { host: string; count: number; at: number; refused: boolean }[], now = Date.now()): Host[] {
  const all = new Map<string, Host>();
  for (const r of rows) { if (!r.refused || r.at < now - DAYS * DAY) continue; const host = site(String(r.host)), h = all.get(host); if (h) { h.count += r.count; h.at = Math.max(h.at, r.at); } else all.set(host, { host, count: r.count, at: r.at }); }
  return [...all.values()].sort((a, b) => b.at - a.at).slice(0, 20);
}
