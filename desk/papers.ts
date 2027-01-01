// The papers of the desk, documents (docs.ts) and sheets (sheets.ts): DATA/<docs or sheets>/<id>/doc.json, its older versions in v/<time>.json beside it, and the pictures of documents in pics, named by their bytes. All 0600, never in a repository.
// What a paper is made of, its files and what a chat may do with it is its kind's (Kind); how it is kept is the same for all, and stands here. For documents it is /live/docs, for sheets /live/sheets:
//   GET  /live/docs            the list: ?q finds words in them, ?bin what was deleted, ?v 204 when nothing changed since
//   GET  /live/docs ?id&rev    one, or 204 when it is still at that rev; ?id&versions its older ones, ?id&version=<time> one of them; ?pic a picture
//   GET  /live/docs ?id&as=<kind of file>: it as a file, and what the file has no place for in X-Left; POST ?file=<name> with a file as the body: a paper made of it
//   GET  /live/docs ?id&ask=<id>: a change of an agent that waits for the owner
//   POST /live/docs {op: new | save | set | keep | copy | drop | back | refuse | agent, id, ...}; ?pic with the picture itself as the body
//                   {op: seen, win, id, picked, hot}: what a page has on the screen now, told again every few seconds. It is held in memory and nowhere else
// A save names the rev it began from. When the paper went on since, nothing is written: the page gets the newer one, puts its change on top and saves again (client/docs-sync.ts).
// This server is the only one that writes here, so what it holds in memory is what is on the disk. Changes to one paper go one after the other.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { PIC } from '../client/docs-core.ts';
import { taken } from '../client/docs-sync.ts';
import type { DeltaKind } from '../client/docs-sync.ts';
import type { Place } from '../client/paper-place.ts';
import { hear } from './papers-agent.ts';
import { pictureKind, PICTURE_POLICY } from './picture-kind.ts';

export interface Doc<P, L> {
  id: string; title: string; project: string; rev: number; made: number; changed: number;
  by: string; touched: boolean;   // by: who changed it last, '' is the owner; touched: the owner's own words are in it
  deleted?: number; look: L; delta: P[];
  asks?: Ask<P>[];
  told?: Told[];    // what the owner answered, until the chat that made the change has heard it (papers-agent.ts)
  keys: string[];   // the last save of each window, <window>.<number>: one that is sent again, because its answer got lost, is not done twice
}
// What an agent would change where the owner wrote: base is what it began from. The window lays it over what stands there now, and the owner accepts or refuses it.
// Of a kind that keeps changes as steps (Kind.steps) only the steps are kept, moved along with each save: base is then what stands there now.
export interface Ask<P> { id: string; chat: string; by: string; at: number; note: string; base?: P[]; delta?: P[]; ops?: unknown[] }
export interface Told { chat: string; yes: boolean; note: string; at: number }
export interface Version<P, L> { at: number; title: string; by: string; look: L; delta: P[] }
export type Pics = { keep(b: Buffer): Promise<string>; get(id: string): Promise<{ type: string; data: Buffer } | null> };
export interface Kind<P, L> {
  name: string; one: string; blank: P[];
  clean(x: unknown): P[]; look(x: unknown): L; same(a: P[], b: P[]): boolean;
  text(p: P[]): string; count(p: P[], text: string): number; size(p: P[], text: string): number; empty(p: P[], text: string): boolean; pics?(p: P[]): string[]; holds?(b: Buffer): boolean; bring?(name: string, b: Buffer, pics: Pics): Promise<unknown>;   // holds: bytes of its own that are kept where others keep pictures; bring: a file for one of its papers becomes such bytes; count: what the list says of it; size: how much stands in it, to see when much goes
  steps?: { clean(ops: unknown): unknown[]; apply(p: P[], ops: unknown[]): P[]; over(p: P[], done: unknown[], ops: unknown[]): unknown[] };   // a save may bring the change alone; over: ops made before `done`, as they are after it
  Delta(): DeltaKind;   // how its changes are put together, for Accept without a window
  find(p: P[], at: string): Place | Promise<Place>; say(p: P[], at: Place): string;   // a place in it from the words of a chat, and back into the same words. find: what is not there is an error
  most: { body: number; asks: number; steps: number; file?: number };
  read(name: string, b: Buffer, pics: Pics): Promise<{ title: string; delta: P[]; look?: L; left: string[] }>;
  file(d: { title: string; look: L; delta: P[] }, as: string, q: URLSearchParams, pics: Pics): Promise<{ data: Buffer; left?: string[] }>; types: Record<string, string>;
  title?(p: P[], text: string): string; row?(d: Doc<P, L>, text: string): object; top?(l: L): boolean;   // title: it goes by its own words, and no one gives it another; row: what the list says of it besides; top: it stands before the others
  view?(d: Doc<P, L>, q: URLSearchParams): Promise<unknown>; act?(op: string, b: any, papers: Papers<P, L>): Promise<unknown>; agent(papers: Papers<P, L>, b: Record<string, unknown>, who: { chat: string; by: string }): Promise<string>;
}
export type Papers<P, L> = ReturnType<typeof papersIn<P, L>>;

const ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/, DAY = 864e5, BIN = 30 * DAY, PAUSE = 6e5, MOST = 200, PICTURE = 2e7, OLD = 1e8, GONE = 10_000;
const name = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, 200) : '');

export function papersIn<P, L>(data: string, kind: Kind<P, L>, now: () => number = Date.now) {
  type Doc_ = Doc<P, L>; const { clean, same } = kind, picsOf = (p: P[]) => kind.pics?.(p) ?? [];
  const dir = join(data, kind.name), pics = join(dir, 'pics'), all = new Map<string, Doc_>(), line = new Map<string, Promise<unknown>>(), steps = new Map<string, { rev: number; ops: unknown[] | null }[]>(), said = new WeakMap<P[], { text: string; words: number }>();
  let turn = now();   // goes up with every change: a page asks for the list with the number it has
  const put = async (path: string, bytes: string | Buffer) => { const t = `${path}.${randomUUID()}`; try { await writeFile(t, bytes, { mode: 0o600, flush: true }); await rename(t, path); } catch (e) { await rm(t, { force: true }); throw e; } };
  // The last changes to a document as they were made, each under the rev it led to. A window that is behind puts them into its own; it checks that they lead to what the document is now, so nothing here is trusted.
  const step = (id: string, rev: number, ops: unknown) => { const l = steps.get(id) ?? []; l.push({ rev, ops: Array.isArray(ops) && JSON.stringify(ops).length < kind.most.steps ? ops : null }); steps.set(id, l.slice(-40)); };
  const since = (d: Doc_, rev: unknown): unknown[][] | undefined => { const l = (steps.get(d.id) ?? []).filter((s) => s.rev > Number(rev)); return typeof rev === 'number' && l.length === d.rev - rev && l.every((s) => s.ops) ? l.map((s) => s.ops!) : undefined; };
  const ready = (async () => {
    await mkdir(pics, { recursive: true, mode: 0o700 });
    for (const id of await readdir(dir)) if (ID.test(id)) {
      try { const d = JSON.parse(await readFile(join(dir, id, 'doc.json'), 'utf8')) as Doc_; all.set(id, { ...d, id, look: kind.look(d.look), delta: clean(d.delta), keys: d.keys ?? [], ...(d.asks ? { asks: d.asks.map((x) => ({ ...x, ...(kind.steps ? { ops: kind.steps.clean(x.ops) } : { base: clean(x.base), delta: clean(x.delta) }) })) } : {}) }); } catch (e) { if ((e as { code?: string }).code !== 'ENOENT') console.error(`${kind.name}: ${id} could not be read`); }
    }
  })();
  ready.catch(() => { /* each call says so */ });
  const read = ({ delta }: { delta: P[] }) => { let t = said.get(delta); if (!t) { const s = kind.text(delta); said.set(delta, t = { text: s, words: kind.count(delta, s) }); } return t; };
  const one = (id: unknown): Doc_ => { const d = typeof id === 'string' ? all.get(id) : undefined; if (!d) throw new Error(`no such ${kind.one}`); return d; };
  // One change at a time. make gives the document as it will be, or null to leave it.
  const change = async (id: unknown, make: (d: Doc_) => Promise<Doc_ | null> | Doc_ | null, ops?: unknown): Promise<Doc_> => {
    await ready; const key = one(id).id;
    const p = (line.get(key) ?? Promise.resolve()).catch(() => { /* its own caller heard */ }).then(async () => {
      const d = one(key), next = await make(d); if (!next) return d;
      await put(join(dir, key, 'doc.json'), JSON.stringify(next)); all.set(key, next); step(key, next.rev, ops !== undefined ? ops : (next.delta === d.delta ? [] : null)); turn++; return next;
    });
    line.set(key, p); try { return await p; } finally { if (line.get(key) === p) line.delete(key); }
  };

  const times = async (id: string): Promise<number[]> => (await readdir(join(dir, id, 'v')).catch(() => [] as string[])).map((f) => Number(/^(\d+)\.json$/.exec(f)?.[1])).filter(Boolean).sort((a, b) => b - a);
  // The document as it stands becomes a version, under the time it was changed. Of today all stay, of each day before that the last.
  const keepNow = async (d: Doc_) => {
    if (kind.empty(d.delta, read(d).text)) return;
    const v = join(dir, d.id, 'v'), have = await times(d.id); if (have.includes(d.changed)) return;
    await mkdir(v, { recursive: true, mode: 0o700 });
    await put(join(v, `${d.changed}.json`), JSON.stringify({ at: d.changed, title: d.title, by: d.by, look: d.look, delta: d.delta } satisfies Version<P, L>));
    const days = new Set<string>(); let n = 0, all_ = 0;
    for (const at of [d.changed, ...have].sort((a, b) => b - a)) {
      const day = new Date(at).toDateString(), old = now() - at > DAY; all_ += (await stat(join(v, `${at}.json`)).catch(() => null))?.size ?? 0;   // OLD: a big sheet has fewer versions, but always some
      if (++n > MOST || (n > 5 && all_ > OLD) || (old && days.has(day))) await rm(join(v, `${at}.json`), { force: true });
      if (old) days.add(day);
    }
  };
  // Before words are changed: is what stood there worth a version? After a pause, ten minutes on, when another hand takes over, and before much goes.
  const worth = async (d: Doc_, delta: P[], by: string): Promise<boolean> => {
    const last = (await times(d.id))[0] ?? d.made, was = kind.size(d.delta, read(d).text), is = kind.size(delta, read({ delta }).text);
    return now() - d.changed > PAUSE || d.changed - last > PAUSE || by !== d.by || (was - is > 200 && is < was * 0.7);
  };

  // id, key: a page that began one while the desk was away gave it its name, and may send it twice.
  const titled = (title: string, delta: P[]): string => (kind.title ? name(kind.title(delta, read({ delta }).text)) : title);
  const make = async (o: { title?: unknown; project?: unknown; look?: unknown; delta?: unknown }, by = '', id: string = randomUUID(), key = ''): Promise<Doc_> => {
    await ready; const at = now(), delta = clean(o.delta ?? kind.blank);
    const d: Doc_ = { id, title: titled(name(o.title) || 'Untitled', delta), project: name(o.project), rev: 1, made: at, changed: at, by, touched: !by, look: kind.look(o.look), delta, keys: key ? [key] : [] };
    await mkdir(join(dir, id), { mode: 0o700 }); await put(join(dir, id, 'doc.json'), JSON.stringify(d)); all.set(id, d); turn++; return d;
  };
  // The owner answered this change: it waits no more, and its chat is to hear of it. The one place where that is written.
  const without = (d: Doc_, ask: unknown, yes: boolean): { asks: Ask<P>[]; told: Told[] } | null => { const x = d.asks?.find((y) => y.id === ask); return x ? { asks: d.asks!.filter((y) => y !== x), told: [...(d.told ?? []), { chat: x.chat, yes, note: x.note, at: now() }].slice(-20) } : null; };
  // {stale}: the document went on since rev. {done}: this very save was done before, and others may have saved since. keep: what stood there becomes a version whatever its age. settle: this save holds that agent's change, so it waits no more.
  const save = async (b: { id?: unknown; rev?: unknown; key?: unknown; delta?: unknown; change?: unknown; look?: unknown; keep?: unknown; settle?: unknown }, by = ''): Promise<{ doc: Doc_; stale?: true; done?: true }> => {
    if (b.key !== undefined && !/^[\w-]{1,40}\.\d{1,16}$/.test(String(b.key))) throw new Error('not a key');   // never let by: without it a save that is sent again would be done twice
    const ops = kind.steps && b.delta === undefined ? kind.steps.clean(b.change) : null, whole = ops ? null : clean(b.delta), key = b.key === undefined ? '' : String(b.key), win = key.slice(0, key.indexOf('.') + 1); let stale = false, done = false;
    await ready; if (b.rev === 0 && whole && typeof b.id === 'string' && ID.test(b.id) && !all.has(b.id)) return { doc: await make({ delta: whole, look: b.look }, by, b.id, key) };   // rev 0: the desk had none of it yet
    const doc = await change(b.id, async (d) => {
      const had = key ? d.keys.find((k) => k.startsWith(win)) : undefined; if (had && Number(had.slice(win.length)) >= Number(key.slice(win.length))) { done = true; return null; }
      if (b.rev !== d.rev) { stale = true; return null; }
      const delta = whole ?? kind.steps!.apply(d.delta, ops!);
      const look = b.look === undefined ? d.look : kind.look(b.look), keys = key ? [...d.keys.filter((k) => k !== had), key].slice(-200) : d.keys;
      const asks = without(d, b.settle, true); if (same(delta, d.delta) && JSON.stringify(look) === JSON.stringify(d.look) && !asks) return null; const left = asks?.asks ?? d.asks, went = kind.steps && left?.length ? { ...asks, asks: left.map((x) => ({ ...x, ops: kind.steps!.over(d.delta, ops ?? [], x.ops!) })) } : asks;
      if (b.keep === true || await worth(d, delta, by)) await keepNow(d);
      return { ...d, ...went, rev: d.rev + 1, title: titled(d.title, delta), delta, look, keys, by, touched: d.touched || !by, changed: Math.max(now(), d.changed + 1) };
    }, ops ?? b.change ?? null);
    return stale ? { doc, stale } : done ? { doc, done } : { doc };
  };
  const row = (d: Doc_) => ({ id: d.id, title: d.title, project: d.project, rev: d.rev, changed: d.changed, by: d.by, words: read(d).words, ...(d.asks?.length ? { asks: d.asks.length } : {}), ...(d.deleted ? { deleted: d.deleted } : {}), ...kind.row?.(d, read(d).text) });
  const list = (q = '', bin = false) => {
    const want = q.toLowerCase().split(/\s+/).filter(Boolean);
    return [...all.values()].filter((d) => !!d.deleted === bin).filter((d) => { if (!want.length) return true; const s = `${d.title}\n${read(d).text}`.toLowerCase(); return want.every((w) => s.includes(w)); })
      .sort((a, b) => (bin ? b.deleted! - a.deleted! : Number(kind.top?.(b.look) ?? 0) - Number(kind.top?.(a.look) ?? 0) || b.changed - a.changed)).map(row);
  };
  const versions = async (id: string) => Promise.all((await times(one(id).id)).map(async (at) => { const v = await version(id, at); return { at, by: v.by, words: read(v).words }; }));
  const version = async (id: string, at: number): Promise<Version<P, L>> => {
    if (!Number.isSafeInteger(at)) throw new Error('no such version');
    const v = await readFile(join(dir, one(id).id, 'v', `${at}.json`), 'utf8').then(JSON.parse, () => { throw new Error('no such version'); }) as Version<P, L>;
    return { ...v, look: kind.look(v.look), delta: clean(v.delta) };
  };
  const keepPicture = async (b: Buffer): Promise<string> => {
    if (kind.holds) { if (!kind.holds(b)) throw new Error('This cannot be kept'); } else { const k = pictureKind(b); if (!k || k.includes('svg')) throw new Error('Only PNG, JPEG, GIF and WebP pictures'); }
    await ready; const id = createHash('sha256').update(b).digest('hex'); await put(join(pics, id), b); return id;
  };
  const picture = async (id: string): Promise<{ type: string; data: Buffer } | null> => {
    if (!PIC.test(id)) return null;
    const data = await readFile(join(pics, id)).catch(() => null), type = data && (kind.holds ? (kind.holds(data) ? 'application/octet-stream' : null) : pictureKind(data)); return data && type ? { type, data } : null;
  };
  const shots: Pics = { keep: keepPicture, get: picture };
  // What lies in the bin for 30 days goes, and a picture that no document and no version shows any more, 30 days after it came.
  const older = async (used: Set<string>): Promise<boolean> => { for (const d of all.values()) for (const at of await times(d.id)) { const v = await version(d.id, at).catch(() => null); if (!v) return false; for (const p of picsOf(v.delta)) used.add(p); } return true; };   // false: one cannot be read
  const showing = () => new Set([...all.values()].flatMap((d) => [d, ...(d.asks ?? [])].flatMap((x) => picsOf(x.delta ?? []))));
  const showed = async (): Promise<Set<string> | null> => { await ready; const used = showing(); return await older(used) ? used : null; };
  const sweep = async (others?: () => Promise<Set<string> | null>) => {   // others: what else shows pictures that are kept here
    await ready;
    for (const d of all.values()) if (d.deleted && now() - d.deleted > BIN) { all.delete(d.id); turn++; await rm(join(dir, d.id), { recursive: true, force: true }); }
    const used = showing(), old: string[] = [];
    for (const f of await readdir(pics)) if (!used.has(f) && now() - (await stat(join(pics, f))).mtimeMs > BIN) old.push(f);
    if (!old.length) return;
    const more = others ? await others() : null; if ((others && !more) || !await older(used)) return; for (const p of more ?? []) used.add(p);   // one that cannot be read: nothing is taken away
    for (const f of old) if (!used.has(f)) await rm(join(pics, f), { force: true });
  };

  // A file becomes a paper. left: what of it could not come along.
  const take = async (file: string, b: Buffer, by = '', project = ''): Promise<{ id: string; title: string; left: string[] }> => { const { left, ...d } = await kind.read(file, b, shots), made = await make({ ...d, project }, by); return { id: made.id, title: made.title, left }; };
  // An agent changes the words (docs-agent.ts and sheets-agent.ts make next; of a kind with steps it gives those). Where the owner wrote nothing it is written, with a version before it. Else it waits, and goes on from its own waiting change when it has one.
  const proposed = (d: Doc_, x: Ask<P>): P[] => (x.ops ? kind.steps!.apply(d.delta, x.ops) : x.delta!);   // the paper with that change in it
  const agentChange = async (id: string, who: { chat: string; by: string }, next: (from: P[]) => P[] | { ops: unknown[] }, title: string, note: string): Promise<'same' | 'waits' | 'written'> => {
    let did: 'same' | 'waits' | 'written' = 'same';
    await change(id, async (d) => {
      const asks = d.asks ?? [], mine = asks.find((x) => x.chat === who.chat), from = mine ? proposed(d, mine) : d.delta, to = next(from), ops = 'ops' in to ? kind.steps!.clean(to.ops) : null, delta = ops ? kind.steps!.apply(from, ops) : clean(to), t = name(title) || d.title;
      if (d.touched && t !== d.title) throw new Error(`The owner gives this ${kind.one} its title. Nothing was changed`);
      if (same(delta, from) && t === d.title) return null;
      if (!d.touched) { did = 'written'; await keepNow(d); return { ...d, rev: d.rev + 1, title: titled(t, delta), delta, by: who.by, changed: Math.max(now(), d.changed + 1) }; }
      const rest = asks.filter((x) => x !== mine), ask: Ask<P> = { id: randomUUID(), chat: who.chat, by: who.by, at: now(), note: name(note), ...(ops ? { ops: [...(mine?.ops ?? []), ...ops] } : { base: mine?.base ?? d.delta, delta }) };
      if (rest.length >= 10 || JSON.stringify([...rest, ask]).length > kind.most.asks) throw new Error(`Too much waits for the owner in this ${kind.one}`);
      did = 'waits'; return { ...d, rev: d.rev + 1, asks: [...rest, ask] };
    });
    return did;
  };
  // Accept without the window: the change goes onto what stands there now and is saved, as the window does both. When a save came in between, it goes onto that one.
  const accept = async (id: unknown, ask: unknown): Promise<Doc_> => {
    for (let n = 0; n < 20; n++) {
      await ready; const d = one(id), x = d.asks?.find((y) => y.id === ask); if (!x || d.deleted) throw new Error('That card is gone');
      const t = x.ops ? null : taken(kind.Delta(), { base: x.base!, delta: x.delta! }, d.delta), r = await save({ id, rev: d.rev, ...(t ? { delta: t.all, change: t.change.ops } : { change: x.ops }), settle: ask, keep: true }); if (!r.stale) return r.doc;
    }
    throw new Error('It changed, look again');
  };
  const refuse = (id: unknown, ask: unknown) => change(id, (d) => { const asks = without(d, ask, false); return asks && { ...d, ...asks, rev: d.rev + 1 }; });
  const waiting = () => [...all.values()].flatMap((d) => (d.deleted ? [] : (d.asks ?? []).map(({ id: ask, chat, by, at, note }) => ({ id: d.id, title: d.title, project: d.project, ask, chat, by, at, note }))));
  // What the owner answered this chat: said once.
  const heard = async (chat: string) => {
    await ready; const out: (Told & { id: string; title: string; project: string })[] = [];
    for (const { id } of [...all.values()].filter((d) => d.told?.some((t) => t.chat === chat))) await change(id, (d) => { const mine = d.told?.filter((t) => t.chat === chat) ?? []; if (!mine.length) return null; out.push(...mine.map((t) => ({ ...t, id, title: d.title, project: d.project }))); return { ...d, rev: d.rev + 1, told: d.told!.filter((t) => t.chat !== chat) }; });
    return out;
  };
  // What the pages show now. A page that says nothing more is gone.
  const screens = new Map<string, { id: string; picked: Place | null; at: number; used: number }>();
  const seen = (b: { win?: unknown; id?: unknown; picked?: unknown; hot?: unknown }): void => {
    const win = String(b.win ?? '').slice(0, 60), had = screens.get(win); screens.delete(win); if (!win || typeof b.id !== 'string' || !all.has(b.id)) return;
    const picked = b.picked && typeof b.picked === 'object' && JSON.stringify(b.picked).length < 20000 ? b.picked as Place : null;
    screens.set(win, { id: b.id, picked, at: now(), used: b.hot === true || had?.id !== b.id ? now() : had.used }); if (screens.size > 50) screens.delete(screens.keys().next().value!);
  };
  const onScreen = () => {
    const out = new Map<string, { id: string; title: string; project: string; picked: string; used: number }>();
    for (const [win, s] of screens) {
      const d = all.get(s.id); if (now() - s.at > GONE) { screens.delete(win); continue; } if (!d || d.deleted || (out.get(d.id)?.used ?? 0) > s.used) continue;
      let picked = ''; try { picked = s.picked ? kind.say(d.delta, s.picked) : ''; } catch { /* it is not there any more */ } out.set(d.id, { id: d.id, title: d.title, project: d.project, picked, used: s.used });
    }
    return [...out.values()];
  };
  const give = ({ keys: _, told: _t, asks, ...d }: Doc_) => ({ ...d, asks: (asks ?? []).map(({ base: _b, delta: _d, ops: _o, chat: _c, ...x }) => x) });
  const act = async (b: any): Promise<unknown> => {
    switch (b?.op) {
      case 'new': return give(await make(b));
      case 'save': { const r = await save(b); return r.stale || r.done ? { ...r, doc: { ...give(r.doc), since: since(r.doc, b.rev) } } : { rev: r.doc.rev, changed: r.doc.changed }; }
      case 'set': return give(await change(b.id, (d) => ({ ...d, rev: d.rev + 1, title: b.title === undefined || kind.title ? d.title : name(b.title) || 'Untitled', project: b.project === undefined ? d.project : name(b.project), look: b.look === undefined ? d.look : kind.look(b.look) })));
      case 'keep': await change(b.id, async (d) => { await keepNow(d); return null; }); return {};
      case 'copy': await ready; { const d = one(b.id); return give(await make({ ...d, title: `${d.title.slice(0, 190)} copy` })); }
      case 'drop': return give(await change(b.id, (d) => (d.deleted ? null : { ...d, rev: d.rev + 1, deleted: now() })));
      case 'back': return give(await change(b.id, ({ deleted: _, ...d }) => ({ ...d, rev: d.rev + 1 })));
      case 'refuse': return give(await refuse(b.id, b.ask));
      case 'seen': await ready; seen(b); return {};
      case 'agent': return await hear([self], 'baker', b, () => kind.agent(self, b, { chat: 'baker', by: 'Baker' }));   // the Baker, by its actions in desktop.ts
      default: if (kind.act) return kind.act(b?.op, b, self); throw new Error('unknown');
    }
  };
  const body = async (req: IncomingMessage, most: number): Promise<Buffer | null> => { const l: Buffer[] = []; let n = 0; for await (const c of req) { n += c.length; if (n > most) return null; l.push(c); } return Buffer.concat(l); };
  // The whole of /live/docs. server.ts let the caller in; that a change comes from the desk's own page is looked at here.
  const serve = async (req: IncomingMessage, res: ServerResponse, origin: string): Promise<void> => {
    const q = new URL(req.url!, 'http://localhost').searchParams, id = q.get('id') ?? '';
    const end = (code: number, v?: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(v === undefined ? undefined : JSON.stringify(v)); };
    try {
      if (req.method === 'POST') {
        const type = req.headers['content-type'] ?? '', raw = type === 'application/octet-stream' && (q.has('pic') || q.has('file'));   // no form can send this type, and another site's page must ask first
        if (req.headers.origin !== origin || (!raw && !/^application\/json/.test(type))) return end(403, { ok: false, error: 'wrong origin' });
        const got = await body(req, raw ? kind.most.file ?? PICTURE : kind.most.body); if (!got) { res.setHeader('Connection', 'close'); return end(413, { ok: false, error: 'too big' }); }
        return end(200, { ok: true, data: q.has('file') && raw ? await take(name(q.get('file')), got, '', name(q.get('project'))) : raw ? (kind.bring ? await kind.bring(name(q.get('pic')), got, shots) : { id: await keepPicture(got) }) : await act(JSON.parse(got.toString())) });
      }
      if (req.method !== 'GET') return end(405, { error: 'no' });
      await ready;
      if (q.has('pic')) {
        const p = await picture(q.get('pic')!); if (!p) return end(404, { error: 'no such picture' });
        res.writeHead(200, { 'Content-Type': p.type, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': PICTURE_POLICY });
        res.end(p.data); return;
      }
      if (!id) { if (q.get('v') === String(turn)) return end(204); return end(200, { v: turn, list: list((q.get('q') ?? '').slice(0, 200), q.has('bin')) }); }
      const d = all.get(id); if (!d) return end(404, { error: `no such ${kind.one}` });
      if (kind.view && q.has('view')) return q.get('rev') === String(d.rev) ? end(204) : end(200, await kind.view(d, q));
      if (q.has('versions')) return end(200, await versions(id));
      if (q.has('version')) return end(200, await version(id, Number(q.get('version'))));
      if (q.has('ask')) { const x = d.asks?.find((y) => y.id === q.get('ask')); return x ? end(200, { ...x, delta: proposed(d, x), base: x.base ?? d.delta, rev: d.rev }) : end(404, { error: 'no such change' }); }
      if (q.has('as')) {
        const as = q.get('as')!, { data: file, left } = await kind.file(d, as, q, shots), said = `${d.title.replace(/[\\/:]/g, '-')}.${as}`;
        res.writeHead(200, { 'Content-Type': kind.types[as]!, ...(left?.length ? { 'X-Left': encodeURIComponent(JSON.stringify(left)) } : {}), 'Content-Length': file.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': PICTURE_POLICY, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(said).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}` }); res.end(file); return;
      }
      return q.get('rev') === String(d.rev) ? end(204) : end(200, { ...give(d), since: since(d, Number(q.get('rev') ?? NaN)) });
    } catch (e) { if (!res.headersSent) end(200, { ok: false, error: (e instanceof SyntaxError ? `no ${kind.one}` : (e as Error).message).slice(0, 200) }); }
  };
  const self = { ready, make, save, since, change, kind, agentChange, proposed, accept, refuse, waiting, heard, onScreen, shown: give, list, one: async (id: string) => { await ready; return one(id); }, version, versions, keepPicture, picture, showed, sweep, take, serve };
  return self;
}
