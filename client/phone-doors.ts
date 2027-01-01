// The phone holds the machines together: it reads the door of the machine its page came from, and the doors of others the owner added, and makes one list of them.
// No machine learns of another here. A key to another door lies in this page alone and goes there as a bearer, never as a cookie.
// Every /live/ call of the page goes through ask(): to the door that is nearest to the chat, project or machine it names. What comes from another door has that door's tag before its project ids.
import { boardApply } from './phone-state.ts';
import type { BoardPatch } from './phone-state.ts';
import { typing, unsent } from './unsent.ts';
import { HOME } from './types.ts';
import type { Answered } from './types.ts';

type Row = Record<string, any> & { id: string };
// terms: whether the Mac lets this phone have terminals; none where there can be none.
export interface Board { terms?: 'on' | 'off'; notes?: true; docs?: true; sheets?: true; data?: true; boards?: true; slides?: true; solids?: true; designs?: true; self?: string; pid?: number; baker?: string; load: number; shell?: string; v?: string; sidebar?: { home: Record<string, string>; touched: Record<string, number> }; machines: Row[]; projects: Row[]; agents: Row[]; answered?: Answered[]; opens?: Wait[] }
interface Wait { id: string; chat: string; pics?: true }   // a chat whose new pictures wait
// tag: '' for the door this page came from. at: when it last answered. away: it does not now. old: what it said then is not to be taken for what works there now. out: it no longer knows this phone.
export interface Side { tag: string; state?: Board; at: number; away?: boolean; old?: boolean; out?: boolean }
export interface Joined { board: Board; door: Map<string, string>; of: Map<string, string> }   // door: which one speaks for a machine; of: for a chat

const two = (n: number) => String(n).padStart(2, '0');
export const clock = (at: number, now = Date.now()): string => {
  const d = new Date(at), t = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return d.toDateString() === new Date(now).toDateString() ? t : `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${t}`;
};
const tagged = (tag: string, id: string) => (tag ? `${tag}:${id}` : id);

// One list. A machine is known by its engine's own id; the first door's machine is HOME, as everywhere on the page. Each machine is told by one door: its own; when that one is silent another that reaches it;
// else what its own said last. So a chat that two doors know stands here once, and an answer goes where that chat was read.
// Two doors may say they are the same machine, or call the same chat their own: one of them lies, or an engine was copied. Then the later one keeps its machine and its chats under its tag, beside the other's, and both machines say so.
export function join(sides: Side[], now = Date.now()): Joined {
  const live = sides.filter((s) => s.state && !s.out), first = sides[0]?.state?.self || HOME, door = new Map<string, string>(), of = new Map<string, string>();
  const twin = (s: Side, to = live) => !!s.state!.self && to.some((x) => x !== s && x.state!.self === s.state!.self), later = new Set(live.filter((s, i) => twin(s, live.slice(0, i))));
  const name = (s: Side, m: string | undefined): string => { if (later.has(s) && (!m || m === HOME)) return tagged(s.tag, HOME); const id = !m || m === HOME ? s.state!.self || tagged(s.tag, HOME) : m; return id === first || (!s.tag && (!m || m === HOME)) ? HOME : id; };
  const own = (s: Side, m: string) => name(s, HOME) === m, board: Board = { ...(live[0]?.state ?? { load: 0 }), sidebar: { home: {}, touched: {} }, machines: [], projects: [], agents: [], answered: undefined };
  const both = new Set<string>(), chat = (s: Side, id: string): string => (both.has(tagged(s.tag, id)) ? tagged(s.tag, id) : id);
  if (live[0]?.tag) { board.baker = ''; }
  for (const m of [...new Set(live.flatMap((s) => s.state!.machines.map((x) => name(s, x.id))))].sort((a, b) => +(b === HOME) - +(a === HOME))) {
    const with_ = live.map((s) => ({ s, row: s.state!.machines.find((x) => name(s, x.id) === m)! })).filter((x) => x.row);
    const { s, row } = with_.find((x) => own(x.s, m) && !x.s.away) ?? with_.find((x) => !x.s.away && x.row.online) ?? with_.find((x) => own(x.s, m)) ?? with_.find((x) => !x.s.away) ?? with_[0]!;
    door.set(m, s.tag);
    // away itself, or only reached through one that is away: then nothing that is on now is linked to it
    const dim = s.away || s.old;
    board.machines.push({ ...row, id: m, ...(dim ? { online: false, silent: undefined, note: s.away && !own(s, m) ? 'Not linked' : `${s.away ? 'No answer since' : 'Last seen'} ${clock(s.at, now)}` } : own(s, m) && twin(s) ? { note: 'Another machine here has the same id' } : {}) });
    const its = new Set(s.state!.projects.filter((p) => name(s, p.machine) === m).map((p) => p.id));
    for (const p of s.state!.projects) if (its.has(p.id)) board.projects.push({ ...p, id: tagged(s.tag, p.id), title: p.title ?? p.id, machine: m });
    const told = s.state!.agents.filter((a) => its.has(a.project) && (!of.has(a.id) || own(s, m))); for (const a of told) if (of.has(a.id)) both.add(tagged(s.tag, a.id));
    for (const a of told) { const id = chat(s, a.id); of.set(id, s.tag); board.agents.push({ ...a, id, ...(a.lead ? { lead: chat(s, a.lead) } : {}), project: tagged(s.tag, a.project), machine: m, ...(dim ? { working: false, subs: [] } : {}), ...(s.away ? { asks: [] } : {}) }); }
    for (const [id, v] of Object.entries(s.state!.sidebar?.home ?? {})) if (its.has(id)) board.sidebar!.home[tagged(s.tag, id)] = tagged(s.tag, String(v));
    for (const a of told) { const at = s.state!.sidebar?.touched[a.id]; if (at) board.sidebar!.touched[chat(s, a.id)] = at; }   // by chat, and only of those this door speaks for
  }
  // What another chat answered: one row for one question, of the chats that stand here. Two doors may have it: the one that can name the agent says more, else the chat's own door.
  const rows = new Map<string, Answered>(), better = (s: Side, r: Answered, had?: Answered) => !had || (!!r.by !== !!had.by ? !!r.by : of.get(r.chat) === s.tag);
  for (const s of live) if (!s.away) for (const x of s.state!.answered ?? []) { const r = { ...x, chat: chat(s, x.chat) }; if (of.has(r.chat) && better(s, r, rows.get(r.id))) rows.set(r.id, r); }
  if (rows.size) board.answered = [...rows.values()].sort((a, b) => a.at - b.at); else delete board.answered;
  board.opens = live.flatMap((s) => (s.away ? [] : s.state!.opens ?? []).map((w) => ({ ...w, chat: chat(s, w.chat) })).filter((w) => of.has(w.chat)));
  return { board, door, of };
}

// ---- the doors of this phone
interface Kept { tag: string; origin: string; key: string; title: string }
interface Door extends Side { origin: string; key: string; title: string; v: string; misses: number; reading?: Promise<void>; code: number; lost?: boolean; back?: number; owes?: Map<string, { act: string; body: object }> }   // lost: it stopped answering; back: since when it answers again. owes: what it was to be told while it did not answer
// A Mac that sleeps wakes for up to 45 s at a time. So one that stopped answering counts as back only after STEADY without a miss. GAP: no question for so long means the phone was put away.
const STEADY = 50000, GAP = 30000;
const KEPT = 'bakery.doors.v1', LIST = 'bakery-phone-list-v1';
const doors: Door[] = [{ tag: '', origin: '', key: '', title: '', at: 0, v: '', misses: 0, code: 0 }];
let joined: Joined = { board: { load: 0, machines: [], projects: [], agents: [] }, door: new Map(), of: new Map() }, sig = '', hot = 0, cache: Cache | null = null, put = 0, real: typeof fetch;
const shell = () => document.querySelector<HTMLMetaElement>('meta[name="bakery-shell"]')?.content;
const keep = () => localStorage.setItem(KEPT, JSON.stringify(doors.slice(1).map(({ tag, origin, key, title }): Kept => ({ tag, origin, key, title }))));
const byTag = (tag: string | undefined): Door => doors.find((d) => d.tag === tag) ?? doors[0]!;
const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const again = () => { void (globalThis as { bakery?: { again?(): Promise<void> } }).bakery?.again?.(); };
const store = () => { if (!cache) return; put = Date.now(); void cache.put('/live/state', json(doors.map(({ tag, state, at, away }) => ({ tag, state, at, away })))).catch(() => {}); };

// A door says 403 for more than one thing, "Not here" while it does not know its own name yet. Only these words mean that it no longer knows this phone.
const outOf = async (r: Response): Promise<boolean> => r.status === 403 && (await r.clone().json().catch(() => null) as Said | null)?.error === 'Not let in';
const called = (d: Door) => d.title || d.state?.machines.find((m) => m.id === HOME)?.title || 'The Bakery';
const perhaps = (d: Door) => `It may have arrived: ${called(d)} did not confirm it`;
const send = async (d: Door, path: string, init: RequestInit = {}, ms = 0): Promise<Response> => {
  const more = ms ? { signal: AbortSignal.timeout(ms) } : {};
  if (!d.tag) return real(path, { ...init, ...more });
  if (!d.key) return json({ ok: false, error: `Add ${d.title} again` }, 403);
  const r = await real(d.origin + path, { ...init, ...more, credentials: 'omit', headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${d.key}` } });
  if (path.startsWith('/live/state') && await outOf(r)) { d.key = ''; d.out = true; d.state = undefined; keep(); store(); }   // taken out there: its key is of no use, and its chats go
  return r;
};
// One question at a time to each door, and only what changed since the last answer comes back.
const read = (d: Door, init?: RequestInit): Promise<void> => (d.reading ??= (async () => {
  try {
    const r = await send(d, `/live/state${d.v ? `?v=${encodeURIComponent(d.v)}` : ''}`, init, 12000);
    d.code = r.status === 403 && !await outOf(r) ? 503 : r.status;
    if (r.status !== 204) {
      if (!r.ok) throw new Error(String(r.status));
      const w = await r.json() as Board & { patch?: BoardPatch }, may = d.state?.terms;
      d.state = w.patch && d.state ? { ...boardApply(d.state, w.patch), v: w.v } as Board : w; d.v = w.v ?? '';
      if (!d.tag && d.state.terms !== may) dispatchEvent(new Event('bakery-terms'));   // no chat changed with it, so the page is told
      const self = d.state.machines.find((m) => m.id === HOME)?.title; if (d.tag && self && self !== d.title) { d.title = self; keep(); }
    }
    d.at = Date.now(); d.misses = 0; d.away = false;
    if (d.lost) d.lost = d.at - (d.back ??= d.at) < STEADY;
    d.old = d.lost;
    if (d.owes?.size) void pay(d);
    if (d.at - put > (r.status === 204 ? 60000 : 1000)) store();   // after at: what is kept says when it was last heard
  } catch (e) {
    if (e instanceof TypeError || (e as Error).name === 'TimeoutError') d.code = 0;
    d.back = undefined;
    if (++d.misses > 1 && d.state && navigator.onLine !== false) d.lost = d.old = true;   // a phone without a network says nothing about the machine
    if (d.misses > 1 || !d.v) d.away = true;
  }
})().finally(() => { d.reading = undefined; }));

// A word to a door, now or when it answers again: about a question, or what the owner typed into a chat at another door. An answer of any kind settles it: a Bakery from before this says no each time.
// What is still owed is kept with the words not sent yet, so an app that was closed meanwhile pays it later.
const debts = unsent('owe'), MOST = 60;
const bill = (d: Door) => debts.set(d.origin, d.owes?.size ? JSON.stringify([...d.owes].slice(-MOST)) : '');
const owe = (d: Door, id: string, body: object, act = 'answered') => { (d.owes ??= new Map()).set(id, { act, body }); bill(d); if (!d.away) void pay(d); };
const pay = async (d: Door) => { for (const [id, one] of [...d.owes ?? []]) try { await send(d, `/live/${one.act}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(one.body) }, 15000); if (d.owes!.get(id) === one) { d.owes!.delete(id); bill(d); } } catch { return; } };
const asked = (d: Door) => !d.tag || (!!d.key && !d.out);

function make(): Board {
  const now = JSON.stringify(doors.map((d) => [d.tag, d.away && d.at, d.old && d.at, d.out, d.title])), same = now === sig && doors.every((d) => made.get(d.tag) === d.state);
  if (same) return joined.board;
  sig = now; made.clear(); for (const d of doors) made.set(d.tag, d.state);
  joined = join(doors); cover(); return joined.board;
}
const made = new Map<string, Board | undefined>();
// The door the page came from tells of every machine it knows; the others are asked to keep quiet about those.
function cover() {
  const l = doors[0]!.state; if (!l?.self) return;
  const machines = [l.self, ...l.machines.map((m) => m.id).filter((id) => id !== HOME)].sort();
  for (const d of doors.slice(1)) {
    const key = `bakery.skip.${d.tag}`, its = machines.filter((m) => m !== l.self || m !== d.state?.self), want = JSON.stringify(its); if (!d.key || d.away || localStorage.getItem(key) === want) continue;
    localStorage.setItem(key, want);
    void post(d, 'push', { op: 'skip', machines: its }).then((r) => { if (!r.ok) localStorage.removeItem(key); });
  }
}
export interface Said { ok: boolean; data?: any; error?: string; key?: string }
const post = async (d: Door, act: string, body: object): Promise<Said> => { try { return await (await send(d, `/live/${act}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 15000)).json(); } catch { return { ok: false, error: perhaps(d) }; } };

let opened = false, lastState = 0;
async function state(init?: RequestInit): Promise<Response> {
  const woke = opened && !!doors[0]!.state && Date.now() - lastState > GAP; lastState = Date.now();
  if (woke) for (const d of doors) Object.assign(d, { old: true, back: undefined });   // said before the phone was put away: shown at once as that
  if (!opened) {   // the list as it was last, at once; live.ts marks it old and asks again
    opened = true;
    if (shell() && 'caches' in globalThis) cache = await caches.open(LIST).catch(() => null);
    try { for (const s of await (await cache?.match('/live/state'))?.json() as Side[]) { const d = doors.find((x) => x.tag === s.tag); if (d && !d.out) Object.assign(d, { state: s.state, at: s.at, away: !!d.tag && s.away, old: true }); } } catch { /* none, or one that cannot be read: it is written anew */ }
    if (doors[0]!.state) return Object.assign(json(null), { old: true, json: async () => make() });
  }
  const first = doors[0]!, others = doors.slice(1).filter((d) => d.key), mine = read(first, init), theirs = others.map((d) => read(d, init));
  const nap = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
  // Nothing waits for a machine that sleeps: the others get a moment, longer after something was sent there. What comes later is drawn when it comes.
  if (!woke) await Promise.race([mine, others.length ? nap(3000) : mine]);
  if (!woke && theirs.length) await Promise.race([Promise.all(theirs), nap(first.code && Date.now() > hot ? 400 : 1500)]);
  const shown = make();
  for (const d of doors) if (d.reading) void d.reading.then(() => { if (make() !== shown) again(); });
  if (first.code === 403 && shell()) { forget(); location.replace('/?shell=pair'); }
  const to = first.state?.shell; if (to && shell() && to !== shell() && !typing()) { history.replaceState(history.state, '', `/?shell=${encodeURIComponent(to)}`); location.reload(); throw new Error('Bakery updated'); }
  const silent = !!first.misses && !others.some((d) => !d.misses && d.state);
  if (silent && (first.code >= 400 || !first.state)) { if (!first.code) throw new TypeError('No connection'); return json({}, first.code); }
  return Object.assign(json(null), { old: silent && first.away, json: async () => shown });   // nothing answers: what is kept is still drawn, each machine saying since when
}
// Only a door that said it does not know this phone: it takes the keys of the other machines along.
function forget() { void cache?.delete('/live/state'); localStorage.removeItem(KEPT); }

const bare = (tag: string, v: unknown) => (tag && typeof v === 'string' && v.startsWith(`${tag}:`) ? v.slice(tag.length + 1) : v);
const tagOf = (id: unknown): string => doors.find((d) => d.tag && typeof id === 'string' && id.startsWith(`${d.tag}:`))?.tag ?? '';
const LONG = ['send', 'upload', 'dictate', 'start', 'media'];   // a photo on a slow line takes minutes: these end when the connection does, not by a clock
let jobsAt: string | undefined;   // the door whose desk has the job search; the mini's has none and says 404
const whole = async (r: Response): Promise<Response> => new Response(r.status === 204 ? null : await r.text(), { status: r.status, headers: r.headers });   // an answer cut off in the middle is none
async function ask(path: string, init: RequestInit = {}): Promise<Response> {
  const u = new URL(path, location.origin), act = u.pathname.slice('/live/'.length), q = u.searchParams;
  if (act === 'state') return state(init);
  const b = typeof init.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : null, id = b?.id ?? b?.for ?? q.get('id');
  if (act === 'answered' && b) { for (const d of doors) if (asked(d) && d.state?.answered?.some((r) => r.id === b.id)) owe(d, String(b.id), { id: b.id }); return json({ ok: true }); }   // off the list of every door that has it
  if (act === 'jobs' && jobsAt === undefined) {
    let last: Response | undefined;
    for (const d of doors.filter(asked)) { const r = await pass(d, path, init, new URL(u), act, new URL(u).searchParams, null).catch(() => null); if (r && (r.ok || r.status === 204)) { jobsAt = d.tag; return r; } if (r && (!last || last.status === 404)) last = r; }
    return last ?? json({ ok: false, error: 'No answer' }, 503);
  }
  const at = act === 'jobs' || act === 'job' || q.has('paper') ? jobsAt : q.has('machine') || act === 'kinds' ? joined.door.get(q.get('machine') ?? HOME) : q.has('door') ? q.get('door')! : act === 'start' ? tagOf(b?.project) : typeof id === 'string' ? joined.of.get(id) ?? tagOf(id) : '';
  const d = byTag(at ?? '');
  // The mark may be another door's: the MacBook's desk keeps it for the chats of every machine. It hears that they were looked at.
  if (act === 'pictures' && q.has('seen') && !tagOf(id)) for (const o of doors) if (o !== d && asked(o) && !o.away && o.state?.opens?.some((w) => w.chat === id)) void send(o, path, {}, 15000).catch(() => { /* the next look says it again */ });
  // The MacBook's desk keeps the owner's rules of every chat, and hears only what comes in by its own door: words typed at another door are told to it.
  if (act === 'send' && b?.typed === true && !tagOf(id)) {
    const body = { id, text: String(b.text ?? '').slice(0, 20000) }, r = await pass(d, path, init, u, act, q, b);
    if (body.text.trim() && (await r.clone().json().catch(() => null) as Said | null)?.ok) for (const o of doors) if (o !== d && asked(o)) owe(o, `typed ${Date.now()}`, body, 'typed');
    return r;
  }
  if (act !== 'answer' || !b) return pass(d, path, init, u, act, q, b);
  // The other machines' desks only see the card go: they are told whose answer it was. Bakery's own cards (ask-, gate-) are the owner's anyway.
  const question = String(b.ask ?? ''), r = await pass(d, path, init, u, act, q, b);
  if (!/^(?:ask|gate)-/.test(question) && (await r.clone().json().catch(() => null) as Said | null)?.ok) for (const o of doors) if (o !== d && asked(o)) owe(o, question, { id: question, mine: true });
  return r;
}
async function pass(d: Door, path: string, init: RequestInit, u: URL, act: string, q: URLSearchParams, b: Record<string, unknown> | null): Promise<Response> {
  const writes = !!b && act !== 'git', off = navigator.onLine === false, lost = () => json({ ok: false, error: writes && !off ? perhaps(d) : `${called(d)} does not answer` }, 503);
  if (!d.tag) { if (!writes) return send(d, path, init, act === 'chat' && !q.has('before') ? 15000 : 0); try { return await whole(await real(path, init)); } catch { return lost(); } }
  if (q.has('machine')) { const m = q.get('machine')!; if (m === d.state?.self || m === tagged(d.tag, HOME)) q.delete('machine'); } else if (act === 'kinds') q.set('machine', doors[0]!.state?.self ?? '');   // this page's own machine, asked of another door
  q.delete('door'); if (q.has('id')) q.set('id', String(bare(d.tag, q.get('id'))));
  if (b) { for (const k of ['id', 'project', 'space']) if (k in b) b[k] = bare(d.tag, b[k]); hot = Date.now() + 10000; }
  if (d.away) return json({ ok: false, error: `${d.title} is away` }, 503);
  let r: Response;
  try { r = await send(d, u.pathname + (q.size ? `?${q}` : ''), b ? { ...init, body: JSON.stringify(b) } : init, LONG.includes(act) ? 0 : b ? 60000 : 15000); if (writes) r = await whole(r); } catch { return lost(); }
  if (r.ok) { d.misses = 0; d.away = false; }   // a long photo may have held up the questions for its list
  if (r.status !== 200 || (act !== 'chat' && b?.op !== 'worktrees')) return r;
  if (act === 'chat') return json(JSON.parse((await r.text()).replaceAll('"/live/pic?key=', `"/live/pic?door=${d.tag}&key=`)));
  const said = await r.json() as Said; if (Array.isArray(said.data)) said.data = said.data.map((w: Row) => ({ ...w, id: tagged(d.tag, w.id) }));
  return json(said);
}

// Where a file for this chat goes up. It is sent by itself and not through ask() (live-bridge.ts, putUp), since only that way tells how far it is.
export interface UpTo { origin: string; key: string; error: string }
const doorOf = (agent: string): UpTo | undefined => {   // none: the door this page came from, which knows the phone by its cookie
  const d = byTag(joined.of.get(agent) ?? tagOf(agent)); return d.tag ? { origin: d.origin, key: d.key, error: d.away ? `${d.title} is away` : '' } : undefined; };

// A picture of another door cannot be an <img>'s own address, which carries no key: it is fetched when it is seen.
const pics = new Map<string, Promise<string>>();
function picture(img: HTMLImageElement, src: string) {
  const q = new URL(src, location.origin).searchParams, d = byTag(q.get('door') ?? joined.of.get(q.get('id') ?? ''));
  if (!src.startsWith('/live/') || !d.tag) { img.src = src; return; }
  const load = () => {
    let p = pics.get(src);
    if (!p) { pics.set(src, p = ask(src).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return URL.createObjectURL(await r.blob()); })); p.catch(() => pics.delete(src)); if (pics.size > 40) { const [k, old] = pics.entries().next().value!; pics.delete(k); void old.then((x) => URL.revokeObjectURL(x), () => {}); } }
    p.then((x) => { img.src = x; }, () => img.dispatchEvent(new Event('error')));
  };
  const see = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { see.disconnect(); load(); } }); see.observe(img);
}

// The address of a sound, video or file: its own, or, behind another door, that of the whole of it, fetched with the key.
async function media(src: string): Promise<string> {
  const q = new URL(src, location.origin).searchParams; if (!byTag(q.has('paper') ? jobsAt : joined.of.get(q.get('id') ?? '')).tag) return src;
  const r = await ask(src); if (!r.ok) throw new Error(String(r.status)); return URL.createObjectURL(await r.blob());
}

// ---- adding a machine: its name in Tailscale and the code its Bakery shows
export const others = (): { tag: string; title: string; out: boolean }[] => doors.slice(1).map((d) => ({ tag: d.tag, title: d.title, out: !!d.out }));
// Terminals are asked of the door this page came from and of no other. status: 0 when nothing answered.
export const termsHere = (): 'on' | 'off' | undefined => doors[0]!.state?.terms;
export type PaperKind = 'notes' | 'docs' | 'sheets' | 'data' | 'boards' | 'slides' | 'solids' | 'designs'; export const papersHere = (k: PaperKind): boolean => !!doors[0]!.state?.[k];   // and so are documents, sheets, looks at data, boards, decks, models and designs
export async function doorTerm(body: object): Promise<Said & { status: number }> {
  try { const r = await real('/live/term', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }), d = await r.json() as Said; return { ...d, ok: d.ok === true, status: r.status }; } catch { return { ok: false, status: 0, error: 'No connection' }; }
}
export const doorPost = (tag: string, act: string, body: object) => post(byTag(tag), act, body);
export const doorGet = async (tag: string, act: string): Promise<Said> => { try { return await (await send(byTag(tag), `/live/${act}`, {}, 15000)).json(); } catch { return { ok: false, error: `${byTag(tag).title} does not answer` }; } };
export function originOf(typed: string, here = location.origin): string {
  const t = typed.trim().toLowerCase().replace(/^https:\/\//, '').replace(/\/.*$/, '').replace(/['’]/g, '').replace(/[\s_]+/g, '-'), [host = '', port] = t.split(':'), own = new URL(here);
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(host)) return '';
  return `https://${host.includes('.') ? host : [host, ...own.hostname.split('.').slice(1)].join('.')}:${port ?? own.port}`;
}
const NEXT = 'bakery.door.next';
export const waiting = (): { origin: string; code: string } | null => { try { return JSON.parse(sessionStorage.getItem(NEXT) ?? 'null'); } catch { return null; } };
// '' when it is in, else why not. The first time for an address the page is loaded anew: only then does its policy let it ask there.
export async function add(name: string, code: string): Promise<string> {
  const next = waiting(), origin = next?.origin ?? originOf(name); if (!origin) return 'That is not a name';
  if (!next) {
    if (origin === location.origin) return 'That is the machine this app comes from';
    const r = await post(doors[0]!, 'doors', { op: 'add', origin }); if (!r.ok) return r.error ?? 'It did not work';
    if (!allowed.has(origin)) {
      sessionStorage.setItem(NEXT, JSON.stringify({ origin, code }));
      await fresh(); location.replace('/?shell=door'); return new Promise(() => { /* the page goes */ });
    }
  }
  sessionStorage.removeItem(NEXT); allowed.add(origin);
  let r: Said;
  try { r = await (await real(`${origin}/pair`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }), signal: AbortSignal.timeout(15000) })).json(); } catch { return 'No answer. Is it awake, and does it show a code?'; }
  if (!r.ok || !r.key) return r.error ?? 'It did not work';
  const title = new URL(origin).hostname.split('.')[0]!, had = doors.findIndex((d) => d.origin === origin), d: Door = { tag: title, origin, key: r.key, title: had > 0 ? doors[had]!.title : title, at: 0, v: '', misses: 0, code: 0 };
  if (had > 0) doors[had] = d; else doors.push(d);
  localStorage.removeItem(`bakery.skip.${d.tag}`); keep(); await read(d); again();
  return '';
}
const allowed = new Set<string>();   // what this page's policy lets it ask
// The kept page carries its policy, so it is replaced when the policy changed.
async function fresh() {
  try { const r = await real('/?shell=door', { cache: 'no-store' }); if (r.ok) for (const k of await caches.keys()) if (k.startsWith('bakery-phone-shell-')) await (await caches.open(k)).put('/', r.clone()); } catch { /* no kept page here */ }
}
export async function remove(tag: string): Promise<void> {
  const i = doors.findIndex((d) => d.tag && d.tag === tag); if (i < 0) return;
  const d = doors[i]!; void post(d, 'push', { op: 'off' });
  doors.splice(i, 1); debts.delete(d.origin); keep(); store(); await post(doors[0]!, 'doors', { op: 'remove', origin: d.origin }); await fresh(); again();
}

export function openDoors(): void {
  real = globalThis.fetch.bind(globalThis);
  try { for (const k of JSON.parse(localStorage.getItem(KEPT) ?? '[]') as Kept[]) if (k.tag && k.origin) { doors.push({ ...k, at: 0, v: '', misses: 0, code: 0, ...(k.key ? {} : { out: true }) }); allowed.add(k.origin); } } catch { /* none */ }
  for (const d of doors) try { const l = JSON.parse(debts.get(d.origin) ?? '[]'); if (Array.isArray(l) && l.length) d.owes = new Map(l); } catch { /* nothing owed */ }
  const next = waiting(); if (next) allowed.add(next.origin);
  globalThis.fetch = (to, init) => (typeof to === 'string' && to.startsWith('/live/') ? ask(to, init) : real(to, init));
  Object.assign(globalThis, { phonePicture: picture, phoneDoorOf: doorOf, phoneMedia: media });
}
