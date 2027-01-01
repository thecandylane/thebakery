// The desk's server, played in the page: it answers the /live/* calls from sample.ts, so the static host never gets one. A reload starts over.
// Every page of the desk loads it first; a window's page (a frame) uses the desk page's one, so all of them see the same state.
import { AFTER, MODEL, NEEDS, YES, agents, changes, chats, machines, projects, spaces } from './sample.ts';
import { model } from './model.ts';
import { covers, warnOf } from '../desk/app-manifest.ts';
import type { Manifest } from '../desk/app-manifest.ts';
import { NET, fileOnly, onlyHttps, partOf, partsOf, readAsk, room, told, turns } from '../desk/app-rules.ts';
import type { Answer } from '../desk/app-rules.ts';

type Body = Record<string, any>;
const real = globalThis.fetch.bind(globalThis);
const json = (d: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (data?: unknown) => ({ ok: true, data }), no = { ok: false, error: NEEDS };
const versions: Record<string, number> = {}, asked: Record<string, number> = {}, started = Date.now();
// The example apps (apps.ts). What one keeps stays in this browser, as the notes do: the Notepad does that by itself where no desk answers (client/note-pad.ts).
// A right is asked for and looked at as on a desk, by the same words and rules (desk/app-manifest.ts, desk/app-rules.ts). What the visitor said yes to stays in this browser; a file they picked is gone with the page.
interface Right { right: string; words: string; on: boolean }
interface App { id: string; title: string; version: string; publisher: string; on: boolean; windows: { icon?: string }[]; rights: Right[]; manifest?: Manifest; can?: string[]; card?: boolean; here: boolean }   // here: it is in. One with a card is not, before the visitor said yes to it
let apps: Promise<App[]> | null = null, looked = ''; const mem: Record<string, string> = {}, picked = new Map<string, File>(), start = turns(NET);
const box = (id: string) => { const k = `bakery.web.${id}`; return { get: (): Body => { try { return JSON.parse(localStorage.getItem(k) ?? '{}'); } catch { return JSON.parse(mem[k] ?? '{}'); } }, put: (b: Body) => { const s = JSON.stringify(b); try { localStorage.setItem(k, s); } catch { throw new Error('This browser is full'); } mem[k] = s; } }; };
const yes = box('apps'), asksFor = (a: App) => a.rights.map((r) => r.words).join('\n');
const keep = (a: App) => { const { [a.id]: _, ...rest } = yes.get(); try { yes.put(a.here ? { ...rest, [a.id]: { words: asksFor(a), grants: a.rights.filter((r) => r.on).map((r) => r.right) } } : rest); } catch { /* then it holds until the page is loaded anew */ } };
const appList = () => (apps ??= real('/apps.json').then((r) => { if (!r.ok) throw new Error('no list'); return r.json() as Promise<App[]>; }).then((l) => {
  const all = yes.get(); for (const a of l) { const s = all[a.id], same = !!a.manifest && s?.words === asksFor(a) && Array.isArray(s.grants); a.here = !a.card || same; if (same) for (const r of a.rights) r.on = s.grants.includes(r.right) && a.can!.includes(r.right); }   // other words than those they answered: asked again
  return l;
}).catch((e) => { apps = null; throw e; }));
const rowOf = ({ manifest: _m, can, card: _, here: __, ...a }: App) => ({ ...a, rights: a.rights.map((r) => (r.right.startsWith('files:') && can?.includes(r.right) ? { ...r, pick: 'file', place: picked.get(`${a.id} ${r.right.slice(6)}`)?.name ?? '' } : r)) });
const fail = (why: string): never => { throw new Error(why); };
const may = (a: App, action: string, resource = '') => { if (!a.on || !a.here || !a.manifest || !covers(a.manifest, a.rights.filter((r) => r.on).map((r) => r.right), action, resource)) fail(`Not granted: ${action}${resource ? ` ${resource.slice(0, 60)}` : ''}`); };
const base64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const bodyOf = (b: Uint8Array, bytes: boolean) => (bytes ? base64(b) : new TextDecoder('utf-8', { ignoreBOM: true }).decode(b));
// To a host the manifest names, after the visitor's yes to that host. The rules of the page (build.ts) let no other through. An answer that sends on elsewhere is no answer: nobody was asked about that place. No cookie and no word of this page goes along.
async function ask(a: App, b: Body): Promise<Answer> {
  if (b.at !== undefined) { may(a, 'typed', String(b.at)); return fail(NEEDS); }
  const q = readAsk(b), host = q.url.hostname; may(a, 'net', host); if (b.as !== undefined) { may(a, 'secret', String(b.as)); fail(NEEDS); } onlyHttps(q.url);
  const over = start(a.id), late = AbortSignal.timeout(NET.time);
  try {
    const r = await real(q.url, { method: q.method, headers: q.headers, ...(q.body ? { body: q.body as BodyInit } : {}), redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: late });
    const parts: Uint8Array[] = [], put = room(NET.down), from = r.body?.getReader(); let all = 0;
    if (from) for (;;) { const { done, value } = await from.read(); if (done) break; try { put(value.length); } catch (e) { void from.cancel().catch(() => { /* it is over */ }); throw e; } parts.push(value); all += value.length; }
    const whole = new Uint8Array(all); let i = 0; for (const p of parts) { whole.set(p, i); i += p.length; }
    may(a, 'net', host);   // not taken back meanwhile
    return { status: r.status, headers: Object.fromEntries([...r.headers].filter(([k]) => told(k))), body: bodyOf(whole, q.bytes) };
  } catch (e) { return fail(late.aborted ? 'It took too long' : e instanceof TypeError ? (navigator.onLine ? 'It does not answer' : 'No such name, or no network') : (e as Error).message); } finally { over(); }
}
// The browser's own picker; the bytes stay in this page. Nothing picked: null.
const pick = () => new Promise<File | null>((done) => {
  const i = document.createElement('input'), end = (f: File | null) => { i.remove(); done(f); }; i.type = 'file'; i.hidden = true; i.tabIndex = -1; i.setAttribute('aria-hidden', 'true');
  i.addEventListener('change', () => end(i.files?.[0] ?? null)); i.addEventListener('cancel', () => end(null)); document.body.append(i); i.click();
});
async function fileCall(a: App, b: Body) {
  const name = String(b.in ?? '').slice(0, 60), op = String(b.op ?? ''); if (!['list', 'read', 'write'].includes(op)) fail('No such call'); may(a, op === 'write' ? 'write' : 'files', name); if (op === 'write') fail(NEEDS);
  const f = picked.get(`${a.id} ${name}`) ?? fail('Nothing picked yet: choose it in Mods'); fileOnly(partsOf(b.path));
  if (op === 'list') return { entries: [{ name: f.name, kind: 'file', size: f.size, changed: f.lastModified }], more: false };
  const { from, n } = partOf(b)(f.size), got = await f.slice(from, from + n).arrayBuffer().catch(() => fail('It is not where it was: choose it again')); may(a, 'files', name);
  return { size: f.size, changed: f.lastModified, body: bodyOf(new Uint8Array(got), b.bytes === true) };
}
async function appCall(id: string, call: string, b: Body) {
  const a = (await appList()).find((x) => x.id === id && x.here), bad = (error: string) => ({ ok: false, error }); if (!a?.on) return bad('It is off');
  try {
    if (call === 'bakery.page') { const r = await real(`/apps/${id}.${encodeURIComponent(String(b.window))}.txt`); return r.ok ? ok(await r.text()) : bad('It did not load'); }
    if (call === 'bakery.store') {
      may(a, 'store'); const all = box(id), was = all.get(), k = String(b.key), v = Object.hasOwn(was, k) ? was[k] : null; if (b.op === 'get') return ok(v);
      if (b.was !== undefined && JSON.stringify(v ?? '') !== JSON.stringify(b.was)) return bad('It was changed since');
      all.put({ ...was, [k]: b.value }); return ok(null);
    }
    if (call === 'bakery.read' && b.source === 'agents') { may(a, 'read', 'agents'); return ok(agents.map((x) => ({ id: x.id, title: x.title, project: x.project, state: x.asks.length ? 'waits' : x.working || asked[x.id] ? 'works' : 'idle' }))); }
    if (call === 'bakery.fetch') return ok(await ask(a, b.args ?? {}));
    if (call === 'bakery.files') return ok(await fileCall(a, b.args ?? {}));
    if (a.manifest?.server) { may(a, 'call', call); const db = '/vendor/sqlite/page.js'; return ok(await (await import(db)).call(call, b.args ?? {}, { file: picked.get(`${id} db`), sees: () => may(a, 'files', 'db'), box: box('database') })); }   // Database: sqlite-page.ts
  } catch (e) { return bad((e as Error).message); }
  return no;
}
async function appPress(b: Body) {   // Mods: on and off, a right, a file, and an app in by its card or out again. The rest needs a desk
  const all = await appList(), bad = (error: string) => ({ ok: false, error });
  if (b.op === 'cancel') { looked = ''; return ok(null); }
  if (b.op === 'look') { const a = all.find((x) => x.id === b.own && !x.here); if (!a) return no; looked = a.id; return ok({ token: a.id, title: a.title, version: a.version, publisher: a.publisher, warn: warnOf(a.manifest!), rights: a.rights.filter((r) => a.can!.includes(r.right)).map((r) => ({ ...r, on: false })) }); }
  if (b.op === 'install') {
    const a = all.find((x) => x.id === b.token && x.id === looked), given: string[] = Array.isArray(b.grants) ? b.grants : []; if (!a) return no; if (!given.every((g) => a.can!.includes(g))) return bad('It did not ask for that');
    looked = ''; a.here = a.on = true; for (const r of a.rights) r.on = given.includes(r.right); keep(a); return ok(rowOf(a));
  }
  const a = all.find((x) => x.id === b.id && x.here); if (!a) return no;
  if (b.op === 'on') { a.on = b.on === true; return ok(null); }
  if (b.op === 'remove' && a.card) { a.here = false; for (const k of picked.keys()) if (k.startsWith(`${a.id} `)) picked.delete(k); keep(a); return ok(null); }   // what it kept stays in this browser
  const r = a.rights.find((x) => x.right === (b.op === 'choose' ? `files:${b.name}` : b.right)); if (!r || !a.can?.includes(r.right)) return no;
  if (b.op === 'grant') { r.on = b.on === true; keep(a); return ok(rowOf(a)); }
  if (b.op === 'choose' && r.on) { const f = await pick(); if (f) picked.set(`${a.id} ${b.name}`, f); return ok(f && rowOf(a)); }
  return no;
}

const add = (id: string, item: Record<string, unknown>) => {
  const l = chats[id]!, at = l.at(-1)!.at + 1;
  l.push({ at, item: { ...item, ...(item.type === 'tool_call' ? { callId: `c${at}` } : { messageId: `m${at}` }) } });
  versions[id] = (versions[id] ?? 0) + 1;
};

// A unified diff without a header, as the one hunk the diff pane draws.
const hunk = (diff: string) => {
  const lines = diff.split('\n').map((l) => ({ k: l[0] ?? ' ', t: l.slice(1) })), n = (k: string) => lines.filter((l) => l.k === k).length;
  return { id: 'h1', plus: n('+'), minus: n('-'), state: 'open', header: `@@ -1,${n(' ') + n('-')} +1,${n(' ') + n('+')} @@`, lines };
};
function git({ op, id, args = [] }: Body) {
  const files = changes[id] ?? {};
  if (op === 'worktrees') { setTimeout(() => (globalThis as { bakery?: { again?(): void } }).bakery?.again?.(), 50); return ok(spaces[id] ?? []); }   // the page has its chats before its spaces: read again, so each stands in its own at once and not after four seconds
  if (op === 'status') return ok({ branch: Object.values(spaces).flat().find((s) => s.id === id)?.branch ?? 'main', upstream: 'origin', ahead: spaces['recipe-box']![0]!.id === id && !changes[id] ? 1 : 0, behind: 0, files: Object.entries(files).map(([path, f]) => ({ path, staged: '', unstaged: f.status })) });
  if (op === 'diff' && files[args[0]]) return ok({ hunks: args[1] ? [] : [hunk(files[args[0]]!.diff)] });
  return no;
}

async function post(act: string, b: Body) {
  const a = agents.find((x) => x.id === b.id);
  if (act === 'git') return git(b);
  if (act === 'send' && a) {
    add(a.id, { type: 'user_message', text: String(b.text) });
    const text = String(b.text ?? '');
    if (!text.trim()) { add(a.id, { type: 'assistant_message', text: NEEDS }); return ok(); }   // only a picture or a file
    asked[a.id] = (asked[a.id] ?? 0) + 1;
    void model(a.id, text).then((said) => { asked[a.id]!--; add(a.id, { type: 'assistant_message', text: said }); });
    return ok();
  }
  if (act === 'answer' && a?.asks.length) {
    const said = JSON.parse(b.said ?? '{}'), yes = b.decision !== 'deny' && (said.picks?.[0]?.[0] === 0 || said.texts?.[0] === YES);   // the chat says which one, the card its words
    a.asks = []; a.working = false;
    if (yes) { delete changes['recipe-box-list']; add(a.id, { type: 'tool_call', name: 'tool', status: 'completed', detail: { type: 'shell', command: 'git commit -am "Shopping list"', output: '' } }); }
    add(a.id, { type: 'assistant_message', text: yes ? AFTER.allow : AFTER.deny });
    return ok();
  }
  if (act === 'attention' && a) { delete (a as Body).attention; return ok(); }
  if (act === 'apps') return appPress(b);
  const app = /^app\/([\w.-]+)\/([\w.-]+)$/.exec(act); if (app) return appCall(app[1]!, app[2]!, b);
  if (act === 'phone' || act === 'desk') return ok();   // what the page tells its server by itself
  return no;
}

function get(act: string, q: URLSearchParams) {
  if (act === 'state') return json({ pid: 1, load: 12, machines, projects, agents });
  if (act === 'chat') {
    const id = q.get('id') ?? '', a = agents.find((x) => x.id === id);
    if (!a || q.has('sub') || q.has('before')) return json(no, 404);
    const v = `${versions[id] ?? 0}|${a.asks.length}`, working = a.working || !!asked[id];
    return v === q.get('v') ? json(null, 204) : json({ v, epoch: '1', cwd: a.cwd, working, asks: a.asks, mode: '', model: '', effort: '', features: [], entries: chats[id], usage: null, ...(working ? { since: Date.now() - started } : {}) });
  }
  if (act === 'apps') return appList().then((l) => json({ apps: l.filter((a) => a.here).map(rowOf), trash: [], more: l.filter((a) => !a.here).map((a) => ({ id: a.id, title: a.title, icon: a.windows[0]?.icon ?? '' })) }));
  if (act === 'notes') return new Response('', { status: 404 });   // not an answer in JSON: then no desk is there, and the notes stay in the browser
  if (act === 'power') return json({ battery: false, low: false });
  if (act === 'kinds') return json([{ runtime: MODEL, label: MODEL, ok: true, modes: [], models: [], names: {}, efforts: {} }]);
  if (act === 'can') return json({ mic: false });
  if (act === 'commands' || act === 'archived') return json([]);
  return json(no, 404);
}

async function answer(what: RequestInfo | URL, o?: RequestInit): Promise<Response> {
  const u = new URL(what instanceof Request ? what.url : String(what), location.href);
  if (u.origin !== location.origin || !u.pathname.startsWith('/live/')) return real(what, o);
  const act = u.pathname.slice('/live/'.length);
  if (o?.method !== 'POST') return get(act, u.searchParams);
  let b: Body = {}; try { b = JSON.parse(String(o.body)); } catch { /* a file */ }
  return json(await post(act, b));
}

// The desk's own lines stay open and quiet: nothing here ever speaks first.
class Quiet extends EventTarget {
  onopen: (() => void) | null = null; onmessage = null; onerror = null;
  constructor() { super(); setTimeout(() => this.onopen?.()); }
  close(): void {}
}

const desk = parent !== window && (parent as { portal?: typeof answer }).portal;
Object.assign(globalThis, desk ? { fetch: desk } : {
  portal: answer, fetch: answer, EventSource: Quiet,
  phoneDoorOf: () => ({ origin: '', key: '', error: NEEDS }),   // live-bridge.ts asks it before a file goes up
});
