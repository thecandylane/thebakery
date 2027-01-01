// The owner's job search, on the disk: DATA/job-book.json, 0600. The records and papers, and the projects whose chats may work with it.
// job-radar's queue is only read. A job of it is no record of ours until somebody changes it: then all of it is copied, so it outlives its file there. The marks of the time before (jobs.json) are read as states and never written.
// Every change goes through one line, reads the file anew and names what it saw (was, or rev): a change made meanwhile is never written over, it is said. What a text was before stands in the history.
// All words, links and files are untrusted: they are kept as text, a link is https, a paper is a PDF by its first bytes.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { addedLine, clock, dueGroups, finds, LABEL, linkKey, PAPERS, safeUrl, showDay, STATES, stateName, TEXTS } from '../client/jobs-core.ts';
import type { Ask, Book, Day, Job, Paper, State, Was } from '../client/jobs-core.ts';
import { DAY, HERE, instant, zoneOk } from './calendar.ts';

export interface Who { by: string; chat?: string }   // chat: an agent, which may not do all (see OWNERS)
export const OWNER: Who = { by: 'You' }, BAKER: Who = { by: 'Baker', chat: 'baker' };
type Rec = Job & { history: Was[]; gone?: number };
type Kept = Paper & { gone?: number; was?: string[] };   // was: the jobs it was on when it was removed
interface File { jobs: Record<string, Rec>; papers: Record<string, Kept>; on: string[] }
export class Changed extends Error { now: unknown; constructor(by: string, now: unknown) { super(`Changed by ${by}`); this.now = now; } }

const MOST = 2000, HISTORY = 400, KEPT = 4000;   // records, lines of history a record keeps, and how much of an old text stands in one
const OWNERS: State[] = ['applied', 'offer', 'closed'];   // only the owner sets these; an agent proposes
const plain = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '');
const words = (v: unknown, max: number, what: string): string => { if (typeof v !== 'string') throw new Error(`${what}: not a text`); const t = plain(v).trim(); if (t.length > max) throw new Error(`${what}: longer than ${max}`); return t; };
const stateOf = (v: unknown): State => { if (!STATES.some(([s]) => s === v)) throw new Error(`No such state. It is one of ${STATES.map(([s]) => s).join(', ')}`); return v as State; };
export function dayOf(v: unknown, what = 'Deadline'): Day | null {
  if (v === null || v === undefined || v === '') return null;
  const [w1, w2, w3] = typeof v === 'string' ? v.trim().split(/[ T]+/) : [], d = (typeof v === 'string' ? { date: w1, time: w3 || !w2?.includes('/') ? w2 : '', zone: w3 ?? (w2?.includes('/') ? w2 : '') } : v) as Partial<Day>, date = String(d.date ?? ''), t = clock(String(d.time ?? '')), zone = String(d.zone ?? '');
  if (!date && !t) return null;
  const n = /^\d{4}-\d\d-\d\d$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (Number.isNaN(n) || new Date(n).toISOString().slice(0, 10) !== date) throw new Error(`${what}: the date is not like 2027-01-02`);
  if (t === null) throw new Error(`${what}: the time is not like 17:00`);
  if (zone && !zoneOk(zone)) throw new Error(`${what}: unknown time zone`);
  return { date, time: t, zone };
}
const moment = (d: Day | null): number | undefined => { if (!d) return undefined; const [h, m] = (d.time || '23:59').split(':').map(Number); return instant(Date.parse(`${d.date}T00:00:00Z`) / DAY, h! * 3600 + m! * 60, d.zone || HERE); };

// One field, checked. What it answers is what is kept.
function value(field: string, v: unknown): unknown {
  if (Object.hasOwn(TEXTS, field)) return words(v, TEXTS[field]!, LABEL[field]!);
  if (field === 'url') { if (!v) return ''; const u = safeUrl(v); if (!u) throw new Error('A link starts with https://'); return u; }
  if (field === 'deadline' || field === 'nextDay') return dayOf(v, LABEL[field]);
  if (field === 'reason') return words(v, 200, 'Reason');
  if (field === 'state') return stateOf(v);
  throw new Error(`No field ${field.slice(0, 40)}. A job has ${[...Object.keys(TEXTS), 'url', 'deadline', 'nextDay', 'state', 'reason'].join(', ')}`);
}
const said = (field: string, v: unknown): string => (field === 'state' ? stateName(String(v)) : field === 'deadline' || field === 'nextDay' ? showDay(v as Day | null) : String(v ?? '')).slice(0, KEPT);
const raw = (field: string, v: unknown): string => (field === 'deadline' || field === 'nextDay' ? showDay(v as Day | null) : String(v ?? ''));   // as a chat writes it
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const lines = (v: unknown): string => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').join('\n') : typeof v === 'string' ? v : '');
const cut = (v: unknown, max: number): string => plain(typeof v === 'string' ? v : '').trim().slice(0, max);

const blank = (id: string, at: number): Rec => ({ id, company: '', title: '', place: '', pay: '', url: '', via: '', state: 'found', reason: '', deadline: null, next: '', nextDay: null, why: '', watch: '', contacts: '', notes: '', papers: [], ask: null, score: 0, about: '', made: at, at, rev: 0, history: [] });
// A file of job-radar as a record. A mark of the time before says how far it is.
function ofRadar(r: any, old: any): Rec {
  const at = Date.parse(r.posted) || 0, j = blank(String(r.id), at), marked = Date.parse(old?.at) || at;
  Object.assign(j, { company: cut(r.company, 200), title: cut(r.title, 300), place: [cut(r.location, 180), r.remote === true && !/remote/i.test(String(r.location)) ? 'Remote' : ''].filter(Boolean).join(' · '), url: safeUrl(r.url), via: cut(Array.isArray(r.sources) && r.sources.length ? r.sources.filter((x: unknown) => typeof x === 'string').join(', ') : r.source, 200),
    why: cut(lines(r.reasons), 6000), watch: cut(lines(r.flags), 6000), about: cut(r.snippet, 6000), score: Number(r.score) || 0 });
  if (old?.mark === 'applied' || old?.mark === 'skip') {
    const [state, reason]: [State, string] = old.mark === 'applied' ? ['applied', ''] : ['closed', 'Skipped'];
    Object.assign(j, { state, reason, at: marked, history: [{ at: marked, by: OWNER.by, what: 'state', from: 'Found', to: stateName(state) }] });
  }
  return j;
}

export interface Up { path: string; name: string; size: number }   // a paper as it stands in DATA: its path from there
export function jobBook(o: { dir: string; radar: () => Promise<any[]>; now?: () => number; take?: (upload: string) => Promise<Up> }) {
  const file = join(o.dir, 'job-book.json'), now = o.now ?? Date.now;
  // A file that is there and cannot be read stops everything: an empty book must never be written over it.
  const readBook = async (): Promise<File> => {
    const t = await readFile(file, 'utf8').catch((e) => { if (e.code === 'ENOENT') return ''; throw e; }); if (!t) return { jobs: {}, papers: {}, on: [] };
    let f: any; try { f = JSON.parse(t); } catch { f = null; } if (!f?.jobs || !f.papers) throw new Error('job-book.json cannot be read');
    return { jobs: f.jobs, papers: f.papers, on: Array.isArray(f.on) ? f.on : [] };
  };
  const writeBook = async (f: File) => {
    await mkdir(o.dir, { recursive: true, mode: 0o700 });
    const h = await open(`${file}.new`, 'w', 0o600); try { await h.writeFile(JSON.stringify(f)); await h.sync(); } finally { await h.close(); }
    await rename(`${file}.new`, file);
  };
  // The book with the queue beside it. One of the queue that stands in the book under another id (the same link) is not shown twice.
  const whole = async (): Promise<{ f: File; queue: Map<string, Rec>; error: string }> => {
    let error = ''; const [f, old, all] = await Promise.all([readBook(), readFile(join(o.dir, 'jobs.json'), 'utf8').then(JSON.parse, () => ({})), o.radar().catch(() => { error = 'The job queue cannot be read'; return []; })]);
    const have = new Set(Object.values(f.jobs).filter((j) => j.url).map((j) => linkKey(j.url))), queue = new Map<string, Rec>();
    for (const r of all) { const id = String(r?.id ?? ''); if (!id || id.length > 300 || id === '__proto__' || Object.hasOwn(f.jobs, id) || (!old[id] && have.has(linkKey(String(r.url))))) continue; queue.set(id, ofRadar(r, old[id])); }
    return { f, queue, error };
  };
  const out = (j: Rec, full = false): Job => { const { history, gone: _, ...rest } = j, d = moment(j.deadline), n = moment(j.nextDay); return { ...rest, ...(full ? { history } : { about: '' }), ...(d ? { deadlineAt: d } : {}), ...(n ? { nextAt: n } : {}) }; };

  let line: Promise<unknown> = Promise.resolve();
  // One change at a time. What `work` throws leaves the file as it was. A marked job of the queue comes into the book with the first change, so its mark no longer hangs on the queue's file.
  const change = <T>(work: (f: File, get: (id: string) => Rec, queue: Map<string, Rec>) => T | Promise<T>, dry = false): Promise<T> => {
    const p = line.catch(() => {}).then(async () => {
      const { f, queue } = await whole();
      for (const [id, j] of queue) if (j.state !== 'found') f.jobs[id] = j;
      const get = (id: string): Rec => { const j = Object.hasOwn(f.jobs, id) ? f.jobs[id]! : queue.get(id); if (!j || j.gone) throw new Error('No such job'); return f.jobs[id] = j; };
      const r = await work(f, get, queue); if (!dry) await writeBook(f); return r;
    });
    line = p; return p;
  };
  const note = (j: Rec, who: Who, what: string, from: string, to: string) => {
    const t = now(), last = j.history.at(-1);
    // typing saves itself every moment: one hand on one field within ten minutes is one line, with what stood there before it
    if (last && what in TEXTS && last.what === what && last.by === who.by && last.chat === who.chat && t - last.at < 600000) { last.to = to; last.at = t; } else j.history.push({ at: t, by: who.by, ...(who.chat ? { chat: who.chat } : {}), what, from, to });
    if (j.history.length > HISTORY) j.history.splice(1, j.history.length - HISTORY);
    j.at = t; j.rev++;
  };
  const put = (j: Rec, who: Who, field: string, v: unknown) => { const from = (j as any)[field]; if (same(from, v)) return; (j as any)[field] = v; note(j, who, field, said(field, from), said(field, v)); };
  const move = (j: Rec, who: Who, state: State, reason: string) => {
    // out of these is the owner's too, but for the interview that follows on Applied
    const owners = OWNERS.includes(state) || ['closed', 'offer'].includes(j.state) || (j.state === 'applied' && state !== 'interview');
    if (who.chat && owners && state !== j.state) { const ask: Ask = { state, reason, by: who.by, chat: who.chat, at: now() }; j.ask = ask; note(j, who, 'ask', '', [stateName(state), reason].filter(Boolean).join(', ')); return; }
    if (who.chat && owners) return;   // it is there already, and its reason is the owner's
    put(j, who, 'state', state); put(j, who, 'reason', state === 'closed' ? reason || j.reason : ''); if (!who.chat) j.ask = null;
    else if (j.ask?.chat === who.chat) { const a = j.ask; j.ask = null; note(j, who, 'ask', stateName(a.state), 'No'); }   // what it proposed itself it takes back, by the state it stands in or a new one
  };
  const check = (j: Rec, b: any, who: Who) => {
    if (who.chat && b.rev === undefined && !b.was) throw new Error('Name what you read');
    if (b.rev !== undefined && Number(b.rev) !== j.rev) throw new Changed(j.history.at(-1)?.by ?? 'job-radar', out(j));
  };
  const seen = (j: Rec, was: any, field: string, to: unknown) => { const at = (j as any)[field]; if (was && Object.hasOwn(was, field) && !same(was[field], at) && !same(to, at)) throw new Changed(j.history.findLast((h) => h.what === field)?.by ?? 'another', at); };
  const set = (j: Rec, b: any, who: Who) => {
    if (!b.set || typeof b.set !== 'object') throw new Error('Nothing to change');
    const fields = Object.entries(b.set).map(([k, v]) => [k, value(k, v)] as const);   // all are checked before one is written
    const was = b.was && Object.fromEntries(Object.entries(b.was).map(([k, v]) => [k, value(k, v)]));
    // a chat names what it read in each field it writes over; an empty one has nothing to lose
    if (who.chat && b.rev === undefined) for (const [k, v] of fields) { const at = (j as any)[k]; if (k !== 'reason' && at && !same(at, v) && !Object.hasOwn(was, k)) throw new Error(`${k} holds ${JSON.stringify(raw(k, at).slice(0, 300))}. Nothing was changed. If that may go, send was: {${JSON.stringify(k)}: the whole text that stands there}`); }
    for (const [k, v] of fields) seen(j, was, k, v);
    const to = fields.find(([k]) => k === 'state')?.[1] as State | undefined, why = fields.find(([k]) => k === 'reason')?.[1] as string | undefined;
    if (to) move(j, who, to, why ?? ''); else if (why !== undefined) { if (who.chat) throw new Error('A reason comes with a state'); put(j, who, 'reason', why); }
    for (const [k, v] of fields) if (k !== 'state' && k !== 'reason') put(j, who, k, v);
  };
  const paperOf = (f: File, id: unknown): Paper => { const p = typeof id === 'string' && Object.hasOwn(f.papers, id) ? f.papers[id] : undefined; if (!p || p.gone) throw new Error('No such paper'); return p; };
  const use = (f: File, j: Rec, who: Who, id: unknown, on: boolean) => {
    const p = paperOf(f, id), has = j.papers.includes(p.id); if (has === on) return;
    j.papers = on ? [...j.papers, p.id] : j.papers.filter((x) => x !== p.id); note(j, who, 'papers', on ? '' : p.name, on ? p.name : '');
  };
  const LONGEST: Record<string, number> = { name: 200, for: 500 }, paperField = (k: string, v: unknown): string => {
    if (k === 'link') { if (!v) return ''; const u = safeUrl(v); if (!u) throw new Error('A link starts with https://'); return u; }
    if (k === 'kind') { if (!PAPERS.some(([x]) => x === v)) throw new Error('No such kind of paper'); return v as string; }
    if (!Object.hasOwn(LONGEST, k)) throw new Error('No such field'); const t = words(v, LONGEST[k]!, k === 'name' ? 'Name' : 'For'); if (k === 'name' && !t) throw new Error('A paper needs a name'); return t;
  };

  const acts: Record<string, (b: any, who: Who) => Promise<unknown>> = {
    // Many at once, written once. One whose link is there already is not made again, nor one with the same company and role when either of the two has no link: what was empty in it is filled. Its state follows a chat's list only out of Found; further on, Applied, Offer and Closed are proposed
    // and the rest is left. One that cannot be read is said, and the others go on. dry: all of it is worked out and none of it written.
    add: (b, who) => change((f, get, queue) => {
      if (!Array.isArray(b.list) || !b.list.length || b.list.length > 500) throw new Error('Give a list of 1 to 500 jobs');
      const by = new Map([...queue.values(), ...Object.values(f.jobs)].filter((j) => j.url && !j.gone).map((j) => [linkKey(j.url), j.id]));
      const alike = (j: { title?: unknown; company?: unknown }) => (j.company ? [j.company, j.title ?? ''].map((t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim()).join('\n') : ''), names = new Map<string, string>(), bare = new Map<string, string>();   // bare: those without a link
      const known = (j: Rec) => { const k = alike(j); if (!k) return; if (!names.has(k)) names.set(k, j.id); if (j.url) { if (bare.get(k) === j.id) bare.delete(k); } else if (!bare.has(k)) bare.set(k, j.id); };
      for (const j of [...Object.values(f.jobs), ...queue.values()]) if (!j.gone) known(j);
      const rank = (s: State) => STATES.findIndex(([x]) => x === s), stands = (j: Rec) => ({ name: [j.title, j.company].filter(Boolean).join(', '), now: j.state, ...(j.ask ? { ask: j.ask.state } : {}) });
      return b.list.map((x: any, i: number) => {
        try {
          if (!x || typeof x !== 'object') throw new Error('Not a job');
          const { state, reason, ...rest } = x, fields = Object.entries(rest).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, value(k, v)] as const), url = String(fields.find(([k]) => k === 'url')?.[1] ?? ''), to = state ? stateOf(state) : 'found', why = reason ? words(reason, 200, 'Reason') : '';
          const key = alike(Object.fromEntries(fields)), linked = url ? by.get(linkKey(url)) : undefined, old = linked ?? bare.get(key) ?? (url ? undefined : names.get(key));
          if (old) { const j = get(old), empty = fields.filter(([k]) => !(j as any)[k]); for (const [k, v] of empty) put(j, who, k, v); if (url && !linked) by.set(linkKey(url), j.id); known(j);
            const waits = j.ask?.state === to; if (who.chat && !waits && to !== j.state && (j.state === 'found' || (OWNERS.includes(to) && rank(to) > rank(j.state)))) move(j, who, to, why);
            return { id: j.id, there: true, ...(linked ? {} : { named: true }), ...stands(j), filled: empty.map(([k]) => k), ...(to !== 'found' && to !== j.state && j.ask?.state !== to ? { state: `It stands on ${stateName(j.state)}. Use change` } : {}) }; }
          if (!fields.some(([k, v]) => (k === 'title' || k === 'company') && v)) throw new Error('A job needs a role or a company');
          if (Object.values(f.jobs).filter((j) => !j.gone).length >= MOST) throw new Error(`There are ${MOST} jobs`);
          const j = blank(randomUUID(), now()); Object.assign(j, Object.fromEntries(fields)); j.history.push({ at: j.made, by: who.by, ...(who.chat ? { chat: who.chat } : {}), what: 'added', from: '', to: '' }); j.rev = 1;
          const like = names.get(alike(j)); known(j); f.jobs[j.id] = j; if (url) by.set(linkKey(url), j.id); if (to !== 'found') move(j, who, to, why);
          return { id: j.id, ...stands(j), ...(like ? { like } : {}) };
        } catch (e) { return { error: `${i + 1}: ${(e as Error).message}` }; }
      });
    }, b.dry === true),
    set: (b, who) => change((_, get) => { const j = get(String(b.id)); check(j, b, who); set(j, b, who); return out(j, true); }),
    // The owner's yes or no to what chats proposed: one, or all that stand on the page.
    answer: (b) => change((_, get) => { const l: any[] = Array.isArray(b.list) ? b.list : [b]; for (const { id, asked } of l) { const j = get(String(id)), a = j.ask; if (!a || (asked !== undefined && a.at !== asked)) { if (l.length > 1) continue; throw new Error('It is not proposed any more'); } j.ask = null; if (b.yes === true) move(j, OWNER, a.state, a.reason); else note(j, OWNER, 'ask', stateName(a.state), 'No'); } return {}; }),
    drop: (b) => change((_, get) => { const j = get(String(b.id)); j.gone = now(); note(j, OWNER, 'removed', '', ''); return {}; }),
    back: (b) => change((f) => { const j = f.jobs[String(b.id)]; if (!j?.gone) throw new Error('No such job'); delete j.gone; note(j, OWNER, 'put back', '', ''); return {}; }),
    use: (b, who) => change((f, get) => { const j = get(String(b.id)); use(f, j, who, b.paper, b.on !== false); return out(j, true); }),
    // A new paper, or the fields of one. Its file is a copy the desk keeps; a new version of it is a new paper, so what a job was sent with stays what it was.
    paper: (b, who) => change(async (f, get) => {
      const fields = Object.entries(b.set ?? {}).map(([k, v]) => [k, paperField(k, v)] as const), job = b.job ? get(String(b.job)) : null;
      if (b.id) { if (who.chat) throw new Error('Add a new paper instead'); const p = paperOf(f, b.id); for (const [k] of fields) if (b.was && Object.hasOwn(b.was, k) && b.was[k] !== (p as any)[k]) throw new Changed('another', (p as any)[k]); Object.assign(p, Object.fromEntries(fields)); if (b.upload) { if (p.file) throw new Error('It has a file'); const u = await o.take!(String(b.upload)); Object.assign(p, { file: u.path, size: u.size }); } return p; }
      const p: Paper = { id: randomUUID(), kind: 'other', name: '', for: '', link: '', file: '', size: 0, made: now(), by: who.by, ...Object.fromEntries(fields) };
      if (b.upload) { const u = await o.take!(String(b.upload)); p.file = u.path; p.size = u.size; p.name ||= u.name.replace(/\.pdf$/i, '').slice(0, 200); }
      if (!p.name) throw new Error('A paper needs a name');
      f.papers[p.id] = p; if (job) use(f, job, who, p.id, true); return p;
    }),
    // A removed paper keeps its PDF and the names of the jobs it was on, so repaper brings all of it back.
    unpaper: (b) => change((f) => { const p: Kept = paperOf(f, b.id), on = Object.values(f.jobs).filter((j) => j.papers.includes(p.id)); p.gone = now(); p.was = on.map((j) => j.id); for (const j of on) { j.papers = j.papers.filter((x) => x !== p.id); note(j, OWNER, 'papers', p.name, ''); } return {}; }),
    repaper: (b) => change((f) => { const p = Object.hasOwn(f.papers, String(b.id)) ? f.papers[String(b.id)]! : null; if (!p?.gone) throw new Error('No such paper'); const was = p.was ?? []; delete p.gone; delete p.was; for (const id of was) { const j = f.jobs[id]; if (j) use(f, j, OWNER, p.id, true); } return {}; }),
    allow: (b) => change((f) => { const p = words(b.project, 2000, 'Project'); if (!p) throw new Error('No project'); f.on = f.on.filter((x) => x !== p); if (b.on === true) f.on.push(p); return f.on; }),
  };
  const FOR_CHATS = ['add', 'set', 'use', 'paper'];
  return {
    async all(): Promise<Book> {
      const { f, queue, error } = await whole(), jobs = [...Object.values(f.jobs).filter((j) => !j.gone), ...queue.values()].map((j) => out(j)).sort((a, b) => b.score - a.score || b.at - a.at), rest = { zone: HERE, jobs, papers: (Object.values(f.papers) as Paper[]).filter((p) => !(p as Kept).gone).sort((a, b) => b.made - a.made), on: f.on, ...(error ? { error } : {}) };
      return { v: createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 24), ...rest };
    },
    async one(id: string): Promise<Job | null> { const { f, queue } = await whole(), j = Object.hasOwn(f.jobs, id) ? f.jobs[id]! : queue.get(id); return j && !j.gone ? out(j, true) : null; },
    async file(id: string): Promise<{ path: string; name: string } | null> { const { papers } = await readBook(), p = Object.hasOwn(papers, id) ? papers[id]! : null; return p?.file && !p.gone ? { path: join(o.dir, p.file), name: `${p.name.replace(/[/\\:]/g, '_')}.pdf` } : null; },
    allowed: async (project: string): Promise<boolean> => (await readBook()).on.includes(project),
    async act(b: any, who: Who = OWNER): Promise<unknown> {
      const op = String(b?.op); if (!Object.hasOwn(acts, op)) throw new Error('No such thing to do');
      if (who.chat && !FOR_CHATS.includes(op)) throw new Error('Only the owner can do that');
      return acts[op]!(b, who);
    },
  };
}

// ---- What a chat asks with bakery_jobs (engine/server/jobtool.ts), in words for the chat. Only for a project the owner turned on. Each answer begins with what was done, and a refusal says what to do instead.
const SHOWN = 150, TAKES: Record<string, string[]> = { list: ['state', 'due', 'find'], read: ['id'], add: ['jobs', 'file', 'dry'], change: ['id', 'set', 'was'], paper: ['id', 'file', 'kind', 'name'] };
const filled = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && !v.length)));
const called = (j: { title: string; company: string }) => [j.title, j.company].filter(Boolean).join(', ');
const waits = (j: Job) => (j.ask ? `${[stateName(j.ask.state), j.ask.reason].filter(Boolean).join(', ')} proposed, the owner has to say yes` : '');
export async function chatJobs(book: ReturnType<typeof jobBook>, c: { chat: string; by: string; project: string; args: Record<string, unknown>; file: string }, keep: () => Promise<string>): Promise<string> {
  if (!(await book.allowed(c.project))) throw new Error('Jobs are off for this project. Ask the owner to turn them on: Jobs window, the menu ⋯, Chats');
  const a = filled(c.args) as Record<string, any>, verb = String(a.do ?? ''), takes = Object.hasOwn(TAKES, verb) ? TAKES[verb]! : null, id = String(a.id ?? ''), who: Who = { by: /^(you|baker|job-radar)$/i.test(c.by) ? 'A chat' : c.by, chat: c.chat }, act = (b: object) => book.act(b, who) as Promise<any>;
  if (!takes) throw new Error(`do is ${Object.keys(TAKES).join(', ')}`);
  const odd = Object.keys(a).filter((k) => k !== 'do' && !takes.includes(k)); if (odd.length) throw new Error(`${verb} has no ${odd.join(', ').slice(0, 100)}. Nothing was done. It takes ${takes.join(', ')}`);
  const one = async (): Promise<Job> => { if (!id) throw new Error(`Which job? ${verb} needs its id. do: list gives the ids`); const j = await book.one(id); if (!j) throw new Error('No job with that id. do: list gives the ids'); return j; };
  switch (verb) {
    case 'list': {
      const state = a.state ? stateOf(a.state) : '', find = String(a.find ?? '').trim(); if (a.due && !['today', 'week'].includes(a.due)) throw new Error('due is today or week. Both have what is late in them');
      const all = await book.all(), l = a.due ? dueGroups(all.jobs, Date.now()).filter((g) => ['Overdue', 'Today', ...(a.due === 'week' ? ['Next 7 days'] : [])].includes(g.name)).flatMap((g) => g.list.map((x) => x.job)) : all.jobs.sort((x, y) => +(y.rev > 0) - +(x.rev > 0));   // the owner's records before job-radar's queue
      const hits = l.filter((j) => (!state || j.state === state) && (!find || finds(j, find)));
      return [`${hits.length} ${hits.length === 1 ? 'job' : 'jobs'}${hits.length > SHOWN ? `, the first ${SHOWN} here. Name a state, due or words to find for fewer` : ''}`, ...(all.error ? [all.error] : []),
        ...hits.slice(0, SHOWN).map((j) => [j.id, j.state, called(j), j.nextDay || j.next ? `next: ${[j.next, showDay(j.nextDay)].filter(Boolean).join(', ')}` : '', j.deadline ? `deadline ${showDay(j.deadline)}` : '', waits(j)].filter(Boolean).join(' | '))].join('\n');
    }
    case 'read': {
      const j = await one(), { papers } = await book.all(), { state, reason, title, company, place, pay, url, via, next, why, watch, contacts, notes, about } = j;
      return JSON.stringify(filled({ id: j.id, state, reason, waits: waits(j), title, company, place, pay, url, via, deadline: showDay(j.deadline), next, nextDay: showDay(j.nextDay), why, watch, contacts, notes, about, papers: papers.filter((p) => j.papers.includes(p.id)).map((p) => `${p.name} (${p.kind})`), history: (j.history ?? []).slice(-20).map((h) => filled({ at: new Date(h.at).toISOString(), by: h.by, what: h.what, from: h.from.slice(0, 200), to: h.to.slice(0, 200) })) }), null, 1);
    }
    case 'add': {
      // An engine that was not set up again drops a field it does not know. Without dry a trial would be the real thing, so its engine always says it (askJobs).
      if (typeof a.dry !== 'boolean') throw new Error('The engine is older than the desk. Nothing was written. The owner has to set the engine up again');
      if (a.jobs && c.file) throw new Error('Give jobs or file, not both. Nothing was written');
      let list = a.jobs; if (c.file) try { list = JSON.parse(await readFile(c.file, 'utf8')); } catch { throw new Error('That file is not JSON. Write a list: [{"title": "...", "company": "...", "url": "https://..."}]'); }   // a call itself holds 64 kB at the fence's gate, 100 kB at the engine
      const r: any[] = await act({ op: 'add', list, dry: a.dry }), last = [...new Map(r.filter((x) => x.id).map((x) => [x.id, x])).values()], made = new Map<string, number>(), tally = (k: 'now' | 'ask') => STATES.map(([s, name]) => [name, last.filter((x) => (k === 'ask' ? x.ask === s : !x.ask && x.now === s)).length] as const).filter(([, n]) => n).map(([name, n]) => `${name} ${n}`).join(', ');
      const line = addedLine(r).replace(/, \d+ not: .*$/s, (t) => t.slice(0, t.indexOf(' not:')) + ' refused'), yes = tally('ask');
      return [`${a.dry ? `Nothing was written. ${line.replace(' added', ' new')}` : line}. In their state: ${tally('now') || 'none'}. Proposed, the owner has to say yes: ${yes || 'none'}`, ...r.map((x, i) => {
        if (x.error) return `${i + 1}: refused. ${x.error.replace(/^\d+: /, '')}`; const twin = made.get(x.id); if (!x.there) made.set(x.id, i + 1);
        return `${i + 1}: ${x.there ? (twin ? `the same as ${twin}` : `there already, ${x.id}`) + (x.named ? ', by company and role' : '') : `new${a.dry ? '' : `, ${x.id}`}`}. ${x.name}. ${stateName(x.now)}${x.ask ? `, ${stateName(x.ask)} proposed` : ''}${x.filled?.length ? `. ${a.dry ? 'Fills' : 'Filled'} ${x.filled.join(', ')}` : ''}${x.state ? `. ${x.state}` : ''}${x.like ? `. Same role and company as ${made.get(x.like) ?? x.like}, with another link` : ''}`;
      })].join('\n'); }
    case 'change': {
      const was = await one(), isMap = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v); if (!isMap(a.set) || !Object.keys(a.set).length) throw new Error('What is new? Send set: {"notes": "..."}'); if (a.was !== undefined && !isMap(a.was)) throw new Error('was holds what you read, by field: {"notes": "..."}');
      let j: Job; try { j = await act({ op: 'set', id, set: a.set, was: a.was ?? {} }); } catch (e) { throw e instanceof Changed ? new Error(`${e.message} since you read it. Nothing was changed. Do read with this id, then change with the new text in was`) : e; }
      const now = Object.keys(a.set).filter((k) => !same((was as any)[k], (j as any)[k])), asks = a.set.state && j.ask?.state === a.set.state && j.state !== a.set.state;
      const back = was.ask && !j.ask ? `${stateName(was.ask.state)} is not proposed any more` : '';
      return [back, now.length || (!asks && !back) ? `${now.length ? `Changed ${now.map((k) => (k === 'state' ? `state to ${stateName(j.state)}` : k)).join(', ')}` : 'Nothing new, it says that already'}` : '', asks ? waits(j) : '', called(j)].filter(Boolean).join('. ');
    }
    default: {
      const j = await one(), { papers } = await book.all(), name = String(a.name ?? '').trim();
      if (c.file) {
        if (!PAPERS.some(([k]) => k === a.kind)) throw new Error('What is it? Send kind: resume, letter or other. Nothing was added');
        const p = await act({ op: 'paper', set: filled({ name, kind: a.kind }), job: id, upload: await keep() }); return `Added ${p.name} (${p.kind}, ${p.size} bytes) to ${called(j)}`;
      }
      if (!name) throw new Error('Send file: a PDF in this space, or name: a paper that is there already');
      const bare = (s: string) => s.toLowerCase().replace(/\.pdf$/, ''), p = papers.find((x) => bare(x.name) === bare(name)); if (!p) throw new Error(`No paper with that name. There ${papers.length ? `are: ${papers.slice(0, 40).map((x) => x.name).join('; ')}` : 'is none yet: send file, a PDF in this space'}`);   // a chat names it as its file
      await act({ op: 'use', id, paper: p.id, on: true }); return `${p.name} (${p.kind}) stands on ${called(j)}`;
    }
  }
}
