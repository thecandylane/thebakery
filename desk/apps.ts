// The apps of this desk: which are in, what each was granted, what each keeps, and the one way in for their calls (/live/app/<id>/<call>, server.ts).
//   DATA/apps.json               {v, apps: {<id>: {version, manifest, on, grants, own, at}}, trash}: read and written here alone, so no app and no page gives itself a right
//                                addresses in it: what the owner typed for a right typed:<name>. It goes to no page and into no log; the Mods window is told its host
//                                places in it: what the owner picked for a right files:<name>. Its path goes to the Mods window alone
//   DATA/apps/<id>/<version>/    its files, copied in; what the owner was shown is what was copied. An app of the Bakery's own (own) runs from this checkout's apps/<id>/ and changes with it
//                                one that a chat made here (made, make.ts) is copied in anew after each change of its folder, as <version>-<n>
//   DATA/app-data/<id>/          store.json is the desk's to write; files/ is its server part's (app-run.ts), so a link made in there leads the desk nowhere
//   DATA/app-trash/<id>-<time>/  an app that was taken out, with its data. Nothing here deletes it
// An app is never asked who it is: the shell knows which frame a message came from, and says it in the address.
import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { isIPv4 } from 'node:net';
import { join } from 'node:path';
import { covers, DOES, FILE, OURS, READS, readManifest, rightsOf, STORE_CALL, warnOf, wordsOf } from './app-manifest.ts';
import type { Manifest } from './app-manifest.ts';
import { fits, readAddress, readAsk } from './app-net.ts';
import type { Net } from './app-net.ts';
import type { FilesDoor, Place } from './app-files.ts';
import { appKeys } from './app-keys.ts';
import type { About, AppKeys } from './app-keys.ts';
import { grantsBy, may } from './may.ts';
import type { Actor } from './may.ts';
import type { Log } from './events.ts';
import { gather, readPack, unpack, writePack } from './pack.ts';

interface Kept { version: string; manifest?: Manifest; on: boolean; grants: string[]; seen?: string[]; addresses?: Record<string, string>; places?: Record<string, Place>; born?: string; own?: true; made?: string; n?: number; dir?: string; told?: true; at: number }   // manifest: as it was when the owner said yes; an own app's is read from its folder at each start
// born: a number of this one install, which its sign-ins are kept under: another app that comes later under the same name finds none.
// seen: the rights the owner was asked about. One that is not in it came with an update.
// made: the folder of make.ts it comes from. n, dir: how often it was copied in, and which copy runs. told: it was once given something it could tell, so what goes wrong in its page is not passed on word for word.
interface Gone extends Kept { id: string; dir: string; title: string }
interface Book { v: 1; apps: Record<string, Kept>; trash: Gone[] }
// fresh: an update brought it and the owner has not answered. at: for an address of the owner's own, its host, '' while there is none. slot, held: of a sign-in, what the Bakery app keeps it under ('' while it has no place to go), and whether the desk has it. pick, place: of files, what is to be picked and what was, '' while nothing is
export interface Right { right: string; words: string; on: boolean; fresh?: true; at?: string; slot?: string; held?: boolean; pick?: 'file' | 'folder'; place?: string }
export interface Row { id: string; title: string; version: string; publisher: string; own: boolean; made?: true; rev?: number; on: boolean; warn: string; rights: Right[]; windows: Manifest['windows']; widgets: Manifest['widgets']; actions: Manifest['actions'] }
// Its server part: a call goes in, its answer comes out (app-run.ts). dir: its files; files: the one folder it writes in.
// ask: what the server part may ask of the desk while it runs, the same door as its page's.
export interface Runner { call(app: { id: string; dir: string; files: string; run: string; ask: (name: string, args: unknown) => Promise<unknown> }, name: string, args: unknown): Promise<unknown>; stop(id: string): void }
export interface Deps { data: string; own: string; log: Log; read: Record<string, (press?: boolean) => Promise<unknown>>; open?: (id: unknown) => string; run: Runner; net?: Net; files?: FilesDoor; notes?: (text: string) => Promise<unknown>; wrong?: (id: string, words: string) => void; mine?: string[] }   // wrong: a right that an app made here lacks, for the chat that makes it. mine: words of this machine that go into no file for others (pack.ts). notes: takes what an earlier notepad kept. press: the owner pressed for a new answer. open: the address behind an id, for the shell

export const MAX_VALUE = 1_500_000, MAX_STORE = 5_000_000, KEY = /^[\w.-]{1,64}$/;
const MAX_FILES = 2000, MAX_BYTES = 50_000_000;
const no = (why: string): never => { throw new Error(why); };
// What an app could tell once it has it: as `tells` in client/apps.ts.
export const canTell = (right: string): boolean => !/^((do|net):|(widgets|actions)$)/.test(right);
const isIn = (o: object, k: string): boolean => Object.hasOwn(o, k);

// A folder into ours: plain files alone, no link out of it, and not without end.
async function copyIn(from: string, to: string, left = { files: MAX_FILES, bytes: MAX_BYTES }): Promise<void> {
  await mkdir(to, { recursive: true, mode: 0o700 });
  for (const e of await readdir(from, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === '.DS_Store') continue;
    const a = join(from, e.name), b = join(to, e.name);
    if (e.isDirectory()) { await copyIn(a, b, left); continue; }
    if (!e.isFile()) no(`${e.name} is a link or no plain file`);
    const f = await open(a, constants.O_RDONLY | constants.O_NOFOLLOW);
    try { if (--left.files < 0 || (left.bytes -= (await f.stat()).size) < 0) no('The folder is too big for an app'); await writeFile(b, await f.readFile(), { mode: 0o600, flag: 'wx' }); } finally { await f.close(); }
  }
}

export async function appsIn(o: Deps) {
  const file = join(o.data, 'apps.json'), homes = join(o.data, 'apps'), datas = join(o.data, 'app-data'), bin = join(o.data, 'app-trash'), fresh = join(homes, '.new');
  // One that is there and cannot be read is an error, never "no apps": it would be written over, and what was granted lost.
  const book: Book = await readFile(file, 'utf8').then((t) => { const b = JSON.parse(t); if (b?.v !== 1 || typeof b.apps !== 'object' || !b.apps) no(`${file} is not readable`); return { trash: [], ...b }; }, (e) => { if (e.code !== 'ENOENT') throw e; return { v: 1, apps: {}, trash: [] }; });
  let line: Promise<unknown> = Promise.resolve();   // one change at a time, of the book and of what an app keeps
  const turn = <T>(go: () => Promise<T>): Promise<T> => { const p = line.then(go, go); line = p.catch(() => { /* its asker hears it */ }); return p; };
  const put = async (to: string, text: string) => { await writeFile(to + '.new', text, { mode: 0o600 }); await rename(to + '.new', to); };
  const save = async () => { await mkdir(o.data, { recursive: true, mode: 0o700 }); await put(file, JSON.stringify(book, null, 1)); };
  const dirOf = (id: string, k: Kept) => (k.own ? join(o.own, id) : join(homes, id, k.dir ?? k.version));
  const live = new Map<string, Manifest>();
  const box = (id: string) => join(datas, id, 'store.json');
  for (const [id, k] of Object.entries(book.apps)) {
    try { live.set(id, k.own ? readManifest(await readFile(join(dirOf(id, k), FILE), 'utf8')) : k.manifest!); } catch (e) { console.error('apps:', id, (e as Error).message); }   // it stays in the book and does not run
  }
  let filled = false; for (const [id, k] of Object.entries(book.apps)) if (!k.seen && live.has(id)) { k.seen = rightsOf(live.get(id)!); filled = true; }   // a book from before updates asked: what is there now was asked
  for (const k of Object.values(book.apps)) if (!k.born) { k.born = randomUUID(); filled = true; }
  if (filled) await save();
  const at = (id: string): Kept => (isIn(book.apps, id) ? book.apps[id]! : no('No such app'));
  const runs = (id: string): Manifest => { const k = at(id), m = live.get(id); return !k.on ? no('It is off') : m ?? no('It cannot be read'); };
  grantsBy((id, action, resource) => { const k = isIn(book.apps, id) ? book.apps[id]! : null, m = live.get(id); return !!k?.on && !!m && covers(m, k.grants, action, resource); });

  // What an app does is asked of may() and written down: each thing it did or was refused once a minute, and what it keeps not at all (that comes with every word typed).
  // One that is refused a hundred things in a minute has filled its page: the rest of that minute is one line.
  const wrote = new Map<string, number>(), refusals = new Map<string, { at: number; n: number }>();
  const note = (id: string, action: string, resource: string, ok: boolean, why?: string) => {
    const now = Date.now(), k = JSON.stringify([id, action, resource.slice(0, 200), ok]); if ((ok && action === 'store') || now - (wrote.get(k) ?? -1e9) < 60000) return;
    if (!ok) { let r = refusals.get(id); if (!r || now - r.at > 60000) refusals.set(id, r = { at: now, n: 0 }); if (++r.n > 101) return; if (r.n > 100) return o.log({ kind: 'app', id }, 'refused', 'and more', false, 'more than 100 in a minute'); }
    if (wrote.size > 5000) wrote.clear(); wrote.set(k, now); o.log({ kind: 'app', id }, action, resource, ok, why);
  };
  // What is under way, by app: a right that is taken back, or an app that is turned off, ends its calls at once, and no answer of one comes after that.
  const going = new Map<string, Set<{ action: string; resource: string; end: AbortController }>>();
  const cut = (id: string) => { for (const g of going.get(id) ?? []) if (!may({ kind: 'app', id }, g.action, g.resource)) g.end.abort(new Error('Not granted any more')); };
  // To the chat that makes it: which right, by the names a manifest has for them and never by a word of the page.
  const lacks = (id: string, action: string, resource: string) => {
    const k = at(id), m = live.get(id); if (!k.made || !m || !o.wrong || rightsOf(m).some((r) => covers(m, [r], action, resource))) return;   // in the manifest and off: the owner's answer, and no fault
    const known = action === 'store' ? '"storage": true' : action === 'read' && READS.includes(resource) ? `"read": ["${resource}"]` : action === 'do' && DOES.includes(resource) ? `"do": ["${resource}"]` : action === 'net' ? 'the host under "net"' : ['typed', 'secret', 'files', 'write'].includes(action) ? `its entry under "${{ typed: 'typed', secret: 'secrets', files: 'files', write: 'files' }[action]}"` : '';
    o.wrong(id, known ? `The page asked for something that "rights" in bakery-app.json does not name: ${known} is missing.` : 'The page asked for something no app can have, or called something bakery-app.json does not name.');
  };
  const as = async <T>(id: string, action: string, resource: string, go: (ended: AbortSignal) => Promise<T>): Promise<T> => {
    if (!may({ kind: 'app', id }, action, resource)) { note(id, action, resource, false, 'not granted'); lacks(id, action, resource); throw new Error(`Not granted: ${action}${resource ? ` ${resource.slice(0, 60)}` : ''}`); }
    const g = { action, resource, end: new AbortController() }, all = going.get(id) ?? new Set(); going.set(id, all.add(g));
    const ended = new Promise<never>((_y, n) => { g.end.signal.addEventListener('abort', () => n(g.end.signal.reason), { once: true }); });
    try { const v = await Promise.race([go(g.end.signal), ended]); g.end.signal.throwIfAborted(); note(id, action, resource, true); return v; }
    catch (e) { note(id, action, resource, false, (e as Error).message); throw e; } finally { all.delete(g); if (!all.size && going.get(id) === all) going.delete(id); }
  };

  // ---- what it keeps
  const kept = async (id: string): Promise<Record<string, unknown>> => readFile(box(id), 'utf8').then((t) => { const b = JSON.parse(t); return b?.v === 1 && b.data && typeof b.data === 'object' ? b.data : no('What it kept cannot be read'); }, (e) => (e.code === 'ENOENT' ? {} : Promise.reject(e)));
  const hold = async (id: string, key: string, value: unknown): Promise<void> => {
    const s = JSON.stringify(value); if (s === undefined || s.length > MAX_VALUE) no('Too big to keep');
    const all = { ...await kept(id), [key]: value }, text = JSON.stringify({ v: 1, data: all }); if (text.length > MAX_STORE) no('It keeps too much');
    await mkdir(join(datas, id), { recursive: true, mode: 0o700 }); await put(box(id), text);
  };
  const store = (id: string, b: any): Promise<unknown> => turn(async () => {
    const key = String(b?.key ?? ''); if (!KEY.test(key) || key === '__proto__') no('Not a key');
    if (b?.op === 'get') { const all = await kept(id); return isIn(all, key) ? all[key] : null; }
    if (b?.op === 'set') {   // was: the value it was made from. Another one there by now is not written over
      if (b.was !== undefined) { const all = await kept(id); if (JSON.stringify(isIn(all, key) ? all[key] : '') !== JSON.stringify(b.was)) no('It was changed since'); }
      await hold(id, key, b.value); return null;
    }
    return no('No such call');
  });

  const act = async (id: string, m: Manifest, name: string, args: any): Promise<unknown> => {
    const a = m.actions.find((x) => x.id === name)!, given: Record<string, string> = {}, s = STORE_CALL.exec(a.call);
    for (const f of a.input) { const v = args?.[f.name]; if (typeof v !== 'string' || !v || v.length > f.max) no(`${f.label} is missing or too long`); given[f.name] = v; }
    if (!s) return as(id, 'call', a.call, () => server(id, m, a.call, given));
    const [, what, key = ''] = s;
    return as(id, 'store', '', () => turn(async () => {
      const all = await kept(id), was = isIn(all, key) ? all[key] : ''; if (typeof was !== 'string') return no('It is not text');
      if (what === 'get') return was;
      const now = `${was}${was && !was.endsWith('\n') ? '\n' : ''}${given[a.input[0]!.name]}\n`; await hold(id, key, now); return { key, was, now };
    }));
  };
  const server = async (id: string, m: Manifest, name: string, args: unknown): Promise<unknown> => {
    const files = join(datas, id, 'files'); await mkdir(files, { recursive: true, mode: 0o700 });
    return o.run.call({ id, dir: dirOf(id, at(id)), files, run: m.server!.run, ask: (what, b) => (Object.hasOwn(asks, what) ? asks[what]!(id, b) : Promise.reject(new Error('Not known'))) }, name, args);
  };

  const host = (a?: string) => { try { return a ? new URL(a).host : ''; } catch { return ''; } };
  // ---- its sign-ins (app-keys.ts). One is kept for this install, this name and this very place: another host, another way to send it or another typed address is another one, and is asked for anew.
  const slotOf = (id: string, name: string): string => {
    const k = at(id), x = live.get(id)?.rights.secrets.find((y) => y.name === name), typed = x?.to.startsWith('typed:') ? k.addresses?.[x.to.slice(6)] : undefined; if (!x || (x.to.startsWith('typed:') && !typed)) return '';
    return `app-${createHash('sha256').update(JSON.stringify([k.born, name, x.to, x.send, typed ? new URL(typed).origin : ''])).digest('hex').slice(0, 32)}`;
  };
  const slots = () => Object.keys(book.apps).flatMap((id) => (live.get(id)?.rights.secrets ?? []).map((x) => ({ id, x, slot: slotOf(id, x.name) })));
  const keys: AppKeys = appKeys((slot): About | undefined => { const s = slot ? slots().find((y) => y.slot === slot) : undefined; return s && { app: live.get(s.id)!.title, label: s.x.label, host: s.x.to.startsWith('typed:') ? host(at(s.id).addresses?.[s.x.to.slice(6)]) : s.x.to, send: s.x.send }; },
    (slot) => { for (const s of slots()) if (s.slot === slot) for (const g of going.get(s.id) ?? []) if (g.action === 'secret' && g.resource === s.x.name) g.end.abort(new Error('The sign-in was changed')); });
  const HERE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;
  // What the desk puts on a call to the sign-in's own place, and only there: over https, or on plain http to a number of the owner's own network.
  const signed = <T>(id: string, name: string, to: string, go: (on: (u: URL) => Record<string, string>, hide: string[], ended: AbortSignal) => Promise<T>): Promise<T> => as(id, 'secret', name, async (ended) => {
    const x = live.get(id)!.rights.secrets.find((y) => y.name === name)!; if (x.to !== to) no(`This sign-in is for ${x.to.replace(/^typed:/, '')} alone`);
    const key = keys.get(slotOf(id, name)) ?? no('No sign-in yet: enter it in Mods'), typed = to.startsWith('typed:') ? at(id).addresses![to.slice(6)]! : '';
    const header: Record<string, string> = x.send === 'bearer' ? { authorization: `Bearer ${key}` } : x.send === 'basic' ? { authorization: `Basic ${Buffer.from(key).toString('base64')}` } : { [x.send.slice(7)]: key };
    return go((u) => { if (typed ? !fits(u, typed) : u.hostname !== to || u.protocol !== 'https:') return {}; if (u.protocol !== 'https:' && u.hostname !== 'localhost' && !(isIPv4(u.hostname) && HERE.test(u.hostname))) no('A sign-in goes only over https'); return header; }, x.send === 'basic' ? [key, key.slice(key.indexOf(':') + 1)] : [key], ended);
  });

  // ---- the internet (app-net.ts). b: {url} to a host of its manifest, or {at, path?} to the address the owner typed under that name; as: with this sign-in
  const net = async (id: string, b: any): Promise<unknown> => {
    runs(id); const door = o.net ?? no('Not here');
    if (b?.at !== undefined) {
      const name = String(b.at).slice(0, 60);
      return as(id, 'typed', name, async (ended) => {
        const to = at(id).addresses?.[name] ?? no('No address yet: type it in Mods');
        const q = readAsk(b, to), way = { typed: true, lets: (u: URL) => { if (!fits(u, to)) { note(id, 'net', u.hostname, false, `sent on from ${name}`); no('Sent on to another host'); } } };
        return b.as === undefined ? door.fetch(id, q, way, ended) : signed(id, String(b.as).slice(0, 60), `typed:${name}`, (on, hide, off) => door.fetch(id, q, { ...way, on, hide }, AbortSignal.any([ended, off])));
      });
    }
    let q: ReturnType<typeof readAsk>; try { q = readAsk(b); } catch (e) { note(id, 'net', '', false, (e as Error).message); throw e; }
    const way = { typed: false, lets: (u: URL) => { if (!may({ kind: 'app', id }, 'net', u.hostname)) { note(id, 'net', u.hostname, false, 'sent on'); no(`Not granted: net ${u.hostname.slice(0, 60)}`); } } };
    return as(id, 'net', q.url.hostname, (ended) => (b.as === undefined ? door.fetch(id, q, way, ended) : signed(id, String(b.as).slice(0, 60), q.url.hostname, (on, hide, off) => door.fetch(id, q, { ...way, on, hide }, AbortSignal.any([ended, off])))));
  };
  // ---- the files the owner picked (app-files.ts). b: {in, op, path?, …}, in: the name its manifest gave the place. To read and to write are two rights.
  const files = async (id: string, b: any): Promise<unknown> => {
    runs(id); const door = o.files ?? no('Not here'), name = String(b?.in ?? '').slice(0, 60), what = String(b?.op ?? ''); if (!['list', 'read', 'write'].includes(what)) no('No such call');
    return as(id, what === 'write' ? 'write' : 'files', name, async (ended) => { const p = at(id).places?.[name] ?? no('Nothing picked yet: choose it in Mods'); return what === 'list' ? door.list(p, b.path) : what === 'read' ? door.read(p, b.path, b) : door.write(p, b.path, b, ended); });
  };
  // What a server part may ask of the desk by itself. Each asks for its right as the page's own call does.
  const asks: Record<string, (id: string, b: unknown) => Promise<unknown>> = { fetch: net, files };

  // An earlier build had the notepad as an app. It is the desk's own window (notes.ts): what the app kept goes there, and only then is the app out of the book. Its file stays where it is.
  const NOTES = 'bakery.notepad';
  if (isIn(book.apps, NOTES)) try {
    const all = await kept(NOTES), t = isIn(all, 'text') ? all.text : ''; if (typeof t === 'string' && t.trim()) await (o.notes ?? (() => no('No notepad here')))(t);
    const was = book.apps[NOTES]; delete book.apps[NOTES]; try { await save(); } catch (e) { book.apps[NOTES] = was!; throw e; } live.delete(NOTES);
  } catch (e) { console.error('apps: the notes of the earlier notepad were not taken over:', (e as Error).message); }   // the next start tries again

  // The Bakery's own apps that are not in: they are offered in the Mods window and go in as any other, by the owner's yes to each right.
  const shelf = new Map<string, Manifest>();
  for (const e of await readdir(o.own, { withFileTypes: true }).catch(() => [])) if (e.isDirectory()) try { const m = readManifest(await readFile(join(o.own, e.name, FILE), 'utf8')); if (m.id === e.name && m.publisher === OURS) shelf.set(m.id, m); } catch (x) { console.error('apps:', e.name, (x as Error).message); }

  // ---- the owner's side
  const row = (id: string): Row => {
    const k = at(id), m = live.get(id);
    return { id, title: m?.title ?? id, version: m?.version ?? k.version, publisher: m?.publisher ?? '', own: !!k.own, ...(k.made ? { made: true as const, rev: k.n } : {}), on: k.on && !!m, windows: m?.windows ?? [], widgets: m?.widgets ?? [], actions: m?.actions ?? [], warn: m ? warnOf(m) : '',
      rights: m ? rightsOf(m).map((right) => ({ right, words: wordsOf(m, right), on: k.grants.includes(right), ...(k.seen && !k.seen.includes(right) ? { fresh: true as const } : {}), ...(right.startsWith('typed:') ? { at: host(k.addresses?.[right.slice(6)]) } : {}), ...(right.startsWith('secret:') ? { slot: slotOf(id, right.slice(7)), held: keys.has(slotOf(id, right.slice(7))) } : {}), ...(/^(files|write):/.test(right) ? { pick: m.rights.files.find((x) => x.name === right.slice(6))!.pick, place: k.places?.[right.slice(6)]?.path ?? '' } : {}) })) : [] };
  };
  const looked = new Map<string, Manifest>();   // copied in and shown to the owner, who has not said yes
  // An update of an app that is here: a right stays as the owner set it only where its words are the ones they answered. One that is new, or worded anew, is asked again.
  const knew = (m: Manifest, right: string): boolean => { const old = isIn(book.apps, m.id) ? live.get(m.id) : undefined; return !!old && rightsOf(old).includes(right) && wordsOf(old, right) === wordsOf(m, right); };
  const shown = (token: string, m: Manifest) => {
    const k = isIn(book.apps, m.id) ? at(m.id) : null; looked.set(token, m);
    return { token, title: m.title, version: m.version, publisher: m.publisher, warn: warnOf(m), ...(k ? { from: k.version } : {}), rights: rightsOf(m).map((right) => ({ right, words: wordsOf(m, right), on: knew(m, right) && k!.grants.includes(right), ...(k && !knew(m, right) ? { fresh: true as const } : {}) })) };
  };
  const lookOwn = (id: string) => { const m = shelf.get(id) ?? no('No such app'); if (isIn(book.apps, id)) no('It is here already'); looked.clear(); return shown(randomUUID(), m); };
  const pagesOk = async (to: string, m: Manifest) => { for (const p of [...m.windows.map((w) => w.page), ...m.widgets.map((w) => w.page), ...(m.server ? [m.server.run] : [])]) { const s = await lstat(join(to, p)).catch(() => null); if (!s?.isFile() || s.size > 2_000_000) no(`${p} is missing or too big`); } };
  const look = async (from: string | Map<string, Buffer>) => {
    looked.clear(); await rm(fresh, { recursive: true, force: true });
    const token = randomUUID(), to = join(fresh, token);
    try {
      if (typeof from !== 'string') { if (!from.has(FILE)) no(`No ${FILE} in this file`); await unpack(from, to); }
      else {
        if (!(await lstat(from).catch(() => no('No such folder'))).isDirectory()) no('Not a folder');
        await lstat(join(from, FILE)).catch(() => no(`No ${FILE} in this folder`)); await copyIn(from, to);
      }
      const m = readManifest(await readFile(join(to, FILE), 'utf8')); if (m.publisher === OURS) no(`"${OURS}" is not a name an app may use`);
      if (isIn(book.apps, m.id) && at(m.id).made) no(`You made ${m.title} here`);   // else a file could take over the rights it has
      if (isIn(book.apps, m.id) && at(m.id).version === m.version) no(`${m.title} ${m.version} is here already`);
      await pagesOk(to, m); return shown(token, m);
    } catch (e) { await rm(fresh, { recursive: true, force: true }); throw e; }
  };
  // ---- one that a chat makes here (make.ts). Its folder is copied in after each change, read as strictly as a folder of a stranger's, and nothing is granted by that: a right stays on only where its words are the ones the owner answered.
  const take = async (from: string, id: string, made: string): Promise<Row> => {
    const old = isIn(book.apps, id) ? at(id) : null; if (old && old.made !== made) no('Another app has this id');
    const token = randomUUID(), tmp = join(homes, '.made', token);
    try {
      await copyIn(from, tmp); const m = readManifest(await readFile(join(tmp, FILE), 'utf8')); if (m.id !== id) no(`"id" stays "${id}", and "publisher" stays "${id.split('.')[0]}"`); await pagesOk(tmp, m);
      const n = (old?.n ?? 0) + 1, dir = `${m.version}-${n}`, asked = rightsOf(m), same = (l: string[] = []) => l.filter((r) => asked.includes(r) && knew(m, r));
      await mkdir(join(homes, id), { recursive: true, mode: 0o700 }); await rm(join(homes, id, dir), { recursive: true, force: true }); await rename(tmp, join(homes, id, dir));
      const pick = <T>(l: Record<string, T> | undefined, kind: string) => { const all = Object.fromEntries(Object.entries(l ?? {}).filter(([name]) => knew(m, `${kind}:${name}`))); return Object.keys(all).length ? all : undefined; }, addresses = pick(old?.addresses, 'typed'), places = pick(old?.places, 'files');
      const k: Kept = { version: m.version, manifest: m, on: old?.on ?? true, grants: same(old?.grants), seen: same(old?.seen), born: old?.born ?? randomUUID(), made, n, dir, ...(old?.told ? { told: true } : {}), ...(addresses ? { addresses } : {}), ...(places ? { places } : {}), at: Date.now() };
      book.apps[id] = k; live.set(id, m); if (old) { o.run.stop(id); for (const g of going.get(id) ?? []) g.end.abort(new Error('It was updated')); }
      await save(); for (const v of await readdir(join(homes, id))) if (v !== dir) await rm(join(homes, id, v), { recursive: true, force: true });
      return row(id);
    } finally { await rm(join(homes, '.made'), { recursive: true, force: true }); }
  };
  const lookMade = (id: string) => { const k = at(id), m = live.get(id) ?? no('It cannot be read'); if (!k.made) no('No such app'); looked.clear(); return { ...shown(randomUUID(), m), made: true, from: undefined }; };
  const install = async (token: string, grants: unknown) => {
    const m = looked.get(token) ?? no('Choose the folder again'); looked.delete(token);
    if (isIn(book.apps, m.id) && at(m.id).made) {   // it is in already: this is the owner's answer to what it asks
      const k = at(m.id), l = Array.isArray(grants) ? grants : []; const cur = live.get(m.id)!; if (cur !== m && (rightsOf(cur).join() !== rightsOf(m).join() || rightsOf(m).some((r) => wordsOf(cur, r) !== wordsOf(m, r)))) no('It was changed meanwhile. Look again');   // what was asked has to be what is asked now if (!l.every((g) => rightsOf(m).includes(g))) no('It did not ask for that');
      k.grants = rightsOf(m).filter((r) => l.includes(r)); k.seen = rightsOf(m); if (k.grants.some(canTell)) k.told = true; if (!k.grants.includes('server')) o.run.stop(m.id); cut(m.id); await save(); return row(m.id);
    }
    const old = isIn(book.apps, m.id) ? at(m.id) : null; if (old && (m.publisher === OURS || old.version === m.version)) no('It is here already');
    const asked = rightsOf(m), given = Array.isArray(grants) ? grants : []; if (!given.every((g) => asked.includes(g))) no('It did not ask for that');
    const own = m.publisher === OURS, to = join(homes, m.id, m.version); if (!own) {
      if (old) { for (const v of await readdir(join(homes, m.id)).catch(() => [])) if (v !== old.version) await rm(join(homes, m.id, v), { recursive: true, force: true }); }   // the version it had stays beside the new one
      else await rm(join(homes, m.id), { recursive: true, force: true });   // what lies there under this name is of no app in the book
      await mkdir(join(homes, m.id), { recursive: true, mode: 0o700 }); await rename(join(fresh, token), to);
    }
    const addresses = Object.fromEntries(Object.entries(old?.addresses ?? {}).filter(([n]) => knew(m, `typed:${n}`)));
    const places = Object.fromEntries(Object.entries(old?.places ?? {}).filter(([n]) => knew(m, `files:${n}`)));
    book.apps[m.id] = { version: m.version, ...(own ? { own } : { manifest: m }), on: old?.on ?? true, grants: asked.filter((r) => given.includes(r)), seen: asked, born: old?.born ?? randomUUID(), ...(Object.keys(addresses).length ? { addresses } : {}), ...(Object.keys(places).length ? { places } : {}), at: Date.now() }; live.set(m.id, m);
    if (old) { o.run.stop(m.id); for (const g of going.get(m.id) ?? []) g.end.abort(new Error('It was updated')); }
    await save(); return row(m.id);
  };
  const move = async (from: string, to: string) => { await rename(from, to).catch((e) => { if (e.code !== 'ENOENT') throw e; }); };
  const remove = async (id: string) => {
    const k = at(id), dir = `${id}-${Date.now()}`, title = live.get(id)?.title ?? id; o.run.stop(id); for (const s of slots()) if (s.id === id) keys.call({ op: 'drop', slot: s.slot });
    await mkdir(join(bin, dir), { recursive: true, mode: 0o700 }); await move(join(datas, id), join(bin, dir, 'data')); if (!k.own) await move(join(homes, id), join(bin, dir, 'app'));
    book.trash.push({ ...k, id, dir, title }); delete book.apps[id]; live.delete(id); cut(id); await save(); return null;
  };
  // Back as it was: its rights too, since these are the very files the owner said yes to.
  const back = async (dir: string) => {
    const i = book.trash.findIndex((t) => t.dir === dir), t = book.trash[i] ?? no('It is not in the trash'), { id, dir: _, title: __, ...k } = t; if (isIn(book.apps, id)) no('It is here already');
    const m = k.own ? readManifest(await readFile(join(o.own, id, FILE), 'utf8')) : k.manifest!;
    for (const [n, to] of [['data', join(datas, id)], ['app', join(homes, id)]] as const) { await mkdir(join(to, '..'), { recursive: true, mode: 0o700 }); await rm(n === 'app' ? to : join(to, 'store.json.new'), { recursive: true, force: true }); await move(join(bin, dir, n), to); }
    book.trash.splice(i, 1); book.apps[id] = k; live.set(id, m); await save(); return row(id);
  };

  return {
    keys,
    list: () => ({ apps: Object.keys(book.apps).map(row), trash: book.trash.map((t) => ({ dir: t.dir, title: t.title, version: t.version })), more: [...shelf.values()].filter((m) => !isIn(book.apps, m.id) && !book.trash.some((t) => t.id === m.id)).map((m) => ({ id: m.id, title: m.title, icon: m.windows[0]?.icon ?? '' })) }),
    // What the owner presses in the Mods window. Who asks is checked by the route, as for everything there.
    press: (b: any): Promise<unknown> => turn(async () => {
      const id = String(b?.id ?? '');
      if (b?.op === 'look' && b.made) return lookMade(String(b.made));
      if (b?.op === 'look' && typeof b.pack === 'string') return look(readPack(b.pack, 'app').files);
      if (b?.op === 'look') return b.own ? lookOwn(String(b.own)) : look(String(b.path ?? ''));
      if (b?.op === 'install') return install(String(b.token ?? ''), b.grants);
      if (b?.op === 'cancel') { looked.clear(); await rm(fresh, { recursive: true, force: true }); return null; }
      if (b?.op === 'back') return back(String(b.dir ?? ''));
      if (b?.op === 'remove') return remove(id);
      const k = at(id), m = live.get(id) ?? no('It cannot be read');
      if (b?.op === 'on') { k.on = b.on === true; if (!k.on) o.run.stop(id); }
      else if (b?.op === 'grant') {
        if (!rightsOf(m).includes(b.right)) no('It did not ask for that');
        k.grants = b.on === true ? [...new Set([...k.grants, b.right])] : k.grants.filter((g) => g !== b.right); k.seen = [...new Set([...k.seen ?? [], b.right])]; if (b.on === true && canTell(b.right)) k.told = true; if (b.right === 'server' && b.on !== true) o.run.stop(id);
      } else if (b?.op === 'address') {   // what the owner typed for this right; nothing typed takes it out
        const right = String(b.right ?? ''), name = right.slice(6); if (!right.startsWith('typed:') || !rightsOf(m).includes(right)) no('It did not ask for that');
        const all = { ...k.addresses }; if (typeof b.address === 'string' && !b.address.trim()) delete all[name]; else all[name] = readAddress(b.address);
        k.addresses = all; for (const g of going.get(id) ?? []) if (g.action === 'typed' && g.resource === name) g.end.abort(new Error('The address was changed'));
      } else if (b?.op === 'choose') {   // the path comes from the system's dialog, which the route opened (server.ts)
        const name = String(b.name ?? ''), x = m.rights.files.find((y) => y.name === name) ?? no('It did not ask for that'), p = await (o.files ?? no('Not here')).choose(String(b.path ?? ''), x.pick);
        k.places = { ...k.places, [name]: p }; for (const g of going.get(id) ?? []) if (['files', 'write'].includes(g.action) && g.resource === name) g.end.abort(new Error('Something else was picked'));
      } else no('No such call');
      cut(id);
      await save(); return row(id);
    }),
    take: (from: string, id: string, made: string): Promise<Row> => turn(() => take(from, id, made)),
    // How one made here stands: in, taken out by the owner (then nothing puts it in again but the owner), or never there.
    there: (id: string): 'here' | 'trash' | '' => (isIn(book.apps, id) ? 'here' : book.trash.some((t) => t.id === id && t.made) ? 'trash' : ''),
    title: (id: string): string => live.get(id)?.title ?? shelf.get(id)?.title ?? '',   // of one that is in, or that comes with the Bakery, in the trash or not
    told: (id: string): boolean => (isIn(book.apps, id) ? !!at(id).told : true),
    isMade: (id: string): string => (isIn(book.apps, id) ? at(id).made ?? '' : ''),
    // The files of an app for another person: what lies in its folder, and nothing of what the desk keeps about it.
    files: (id: string): Promise<Map<string, Buffer>> => turn(() => { const k = at(id); return k.own ? no('It is in every Bakery') : gather(dirOf(id, k), o.mine); }),
    share: (id: string): Promise<{ name: string; text: string }> => turn(async () => { const k = at(id); if (!k.made) no('Only an app you made'); return { name: `${id.split('.')[1]}.bakery`, text: writePack('app', await gather(dirOf(id, k), o.mine)) }; }),
    // One call of an app, by the address the shell gave it. The names with a dot are the desk's own, which no manifest can have; every other one is its server's.
    async call(id: string, name: string, b: any, by: Actor): Promise<unknown> {
      const m = runs(id);
      switch (name) {
        case 'bakery.page': { const t = m.widgets.find((x) => x.id === b?.window), w = t ?? m.windows.find((x) => x.id === b?.window) ?? no('No such window'); if (t) return as(id, 'widget', t.id, () => readFile(join(dirOf(id, at(id)), t.page), 'utf8')); return readFile(join(dirOf(id, at(id)), w.page), 'utf8'); }
        case 'bakery.store': return as(id, 'store', '', () => store(id, b));
        case 'bakery.read': { const s = String(b?.source ?? ''); return as(id, 'read', s, () => o.read[s]!(b?.press === true)); }
        case 'bakery.do': { const a = String(b?.action ?? ''); return as(id, 'do', a, async () => (a === 'open' ? o.open!(b?.id) : null)); }   // whether it may; the shell does it
        case 'bakery.fetch': return net(id, b?.args);
        case 'bakery.files': return files(id, b?.args);
        case 'bakery.action': { const a = String(b?.action ?? ''); if (!may(by, `app.${id}.${a}`)) no('Not allowed'); return as(id, 'action', a, () => act(id, m, a, b?.args)); }
        default: return as(id, 'call', name, () => server(id, m, name, b?.args));
      }
    },
  };
}
export type Apps = Awaited<ReturnType<typeof appsIn>>;
