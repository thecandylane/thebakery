// bakery-app.json, the one file that says what an app is and what it wants. Read strictly: a word this Bakery does not know is refused, never passed over, so what the owner is asked is all there is.
// A page is one html file with its script and style in it: it has no address to load anything from.
export interface AppWindow { id: string; page: string; title?: string; icon?: string; color?: string; w: number; h: number; guard: boolean }
// call: one of the server's calls, or the desk's own on one value of the store: store.get:<key>, store.append:<key> (the words of its one input, on a line of their own)
export interface AppAction { id: string; title: string; call: string; asks: boolean; input: { name: string; label: string; max: number }[] }
// An address the owner types themselves, a calendar's or their own server's. The app calls it by this name and never hears it
export interface Typed { name: string; label: string }
// A sign-in of the owner's, put on calls to one place by the desk: a host of net, or typed:<name>. send: how it goes on: bearer, basic (name:password), or a header of its own (header:x-api-key)
export interface Secret { name: string; label: string; to: string; send: string }
// A file or a folder the owner picks. write: it asks to change what is in it too, which is a right of its own
export interface Files { name: string; label: string; pick: 'file' | 'folder'; write: boolean }
export interface Manifest {
  id: string; version: string; title: string; publisher: string; bakery: string; platforms: string[]; windows: AppWindow[]; widgets: AppWindow[];   // widgets: small pages of it, each a tile on the desk
   rights: { read: string[]; do: string[]; storage: boolean; net: string[]; typed: Typed[]; secrets: Secret[]; files: Files[] }; server: { run: string; calls: string[] } | null; actions: AppAction[];
}
export const FILE = 'bakery-app.json', BAKERY = '1.0.0', OURS = 'bakery';   // BAKERY: what "bakery" in a manifest is measured by. OURS: the publisher no app from a folder may name
export const APP_ID = /^[a-z][a-z0-9-]{0,30}\.[a-z][a-z0-9-]{0,30}$/, NAME = /^[a-z][a-z0-9_-]{0,40}$/, STORE_CALL = /^store\.(get|append):([\w.-]{1,64})$/;
export const READS = ['agents', 'projects', 'usage', 'checks', 'check-lines', 'pulls', 'pull-titles'], DOES = ['nav', 'open'];
// A host by its whole name, and names that are of no public internet
const HOST = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/, INSIDE = /\.(local|localhost|internal|lan|home|arpa|test|invalid|example|onion|ts\.net)$/;

const fail = (why: string): never => { throw new Error(why); };
const obj = (v: unknown, at: string, keys: string[]): Record<string, unknown> => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(`${at} is not an object`);
  for (const k of Object.keys(v)) if (!keys.includes(k)) fail(`${at}: "${k.slice(0, 40)}" is not known`);
  return v as Record<string, unknown>;
};
const text = (v: unknown, at: string, max: number, like?: RegExp): string => {
  if (typeof v !== 'string' || !v.trim() || v.length > max || /[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/.test(v) || (like && !like.test(v))) return fail(`${at} is missing or not right`);
  return v;
};
const list = (v: unknown, at: string, max: number): unknown[] => (v === undefined ? [] : Array.isArray(v) && v.length <= max ? v : fail(`${at} is not a list of ${max} at most`));
const flag = (v: unknown, at: string): boolean => (v === undefined ? false : typeof v === 'boolean' ? v : fail(`${at} is not true or false`));
const size = (v: unknown, at: string, d: number): number => (v === undefined ? d : Number.isInteger(v) && (v as number) >= 160 && (v as number) <= 2000 ? v as number : fail(`${at} is not a size`));
const small = (v: unknown, at: string, d: number): number => (v === undefined ? d : Number.isInteger(v) && (v as number) >= 100 && (v as number) <= 480 ? v as number : fail(`${at} is not a size for a tile`));
const path = (v: unknown, at: string, end: RegExp): string => { const p = text(v, at, 200, end); if (!p.split('/').every((x) => /^[\w-][\w. -]*$/.test(x))) fail(`${at} leads out of the app's folder`); return p; };
const once = <T>(l: T[], of: (x: T) => string, at: string): T[] => (new Set(l.map(of)).size === l.length ? l : fail(`${at} names one twice`));
const among = (v: unknown, at: string, known: string[]): string[] => once(list(v, at, 20).map((x) => (known.includes(x as string) ? x as string : fail(`${at}: "${String(x).slice(0, 40)}" is not a right`))), (x) => x, at);
const none = (v: unknown, what: string): void => { if (!(v === undefined || v === null || (Array.isArray(v) && !v.length))) fail(`An app cannot have ${what} yet`); };
const newer = (a: string, b: string): boolean => { const [x, y] = [a, b].map((s) => s.split('.').map(Number)) as [number[], number[]]; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!; return false; };

export function readManifest(raw: string, platform: string = process.platform): Manifest {
  if (raw.length > 100_000) fail(`${FILE} is too long`);
  let v: unknown; try { v = JSON.parse(raw); } catch { fail(`${FILE} is not JSON`); }
  const m = obj(v, FILE, ['id', 'version', 'title', 'publisher', 'bakery', 'platforms', 'windows', 'widgets', 'overlays', 'rights', 'server', 'tools', 'actions', 'paseo']);
  const id = text(m.id, 'id', 64, APP_ID), publisher = text(m.publisher, 'publisher', 31); if (id.split('.')[0] !== publisher) fail('id does not start with its publisher');
  const bakery = text(m.bakery, 'bakery', 20, /^>=\d{1,4}\.\d{1,4}\.\d{1,4}$/); if (newer(bakery.slice(2), BAKERY)) fail(`It needs Bakery ${bakery.slice(2)}`);
  const platforms = once(list(m.platforms, 'platforms', 3).map((x) => (['darwin', 'linux', 'win32'].includes(x as string) ? x as string : fail('platforms: one is not known'))), (x) => x, 'platforms'); if (!platforms.includes(platform)) fail('It is not made for this system');
  none(m.overlays, 'overlays'); none(m.tools, 'tools for chats'); none(m.paseo, 'a part inside Paseo');
  const r = obj(m.rights ?? {}, 'rights', ['read', 'do', 'storage', 'net', 'typed', 'secrets', 'files']);
  const rights = { read: among(r.read, 'rights.read', READS), do: among(r.do, 'rights.do', DOES), storage: flag(r.storage, 'rights.storage'),
    net: once(list(r.net, 'rights.net', 10).map((h) => { const n = text(h, 'rights.net', 253, HOST); return INSIDE.test(n) ? fail('rights.net: a name of the public internet is needed') : n; }), (h) => h, 'rights.net'),
    typed: once(list(r.typed, 'rights.typed', 4).map((x) => { const t = obj(x, 'rights.typed', ['name', 'label']); return { name: text(t.name, 'rights.typed name', 41, NAME), label: text(t.label, 'rights.typed label', 30) }; }), (t) => t.name, 'rights.typed'),
    secrets: once(list(r.secrets, 'rights.secrets', 5).map((x): Secret => { const t = obj(x, 'rights.secrets', ['name', 'label', 'to', 'send']); return { name: text(t.name, 'rights.secrets name', 41, NAME), label: text(t.label, 'rights.secrets label', 30), to: text(t.to, 'rights.secrets to', 260), send: text(t.send ?? 'bearer', 'rights.secrets send', 60, /^(bearer|basic|header:(x-[a-z0-9-]{1,40}|api-?key|private-token))$/) }; }), (t) => t.name, 'rights.secrets'),
    files: once(list(r.files, 'rights.files', 4).map((x): Files => { const t = obj(x, 'rights.files', ['name', 'label', 'pick', 'write']); return { name: text(t.name, 'rights.files name', 41, NAME), label: text(t.label, 'rights.files label', 30), pick: text(t.pick, 'rights.files pick', 10, /^(file|folder)$/) as Files['pick'], write: flag(t.write, 'rights.files write') }; }), (t) => t.name, 'rights.files') };
  for (const x of rights.secrets) if (!rights.net.includes(x.to) && !rights.typed.some((t) => x.to === `typed:${t.name}`)) fail('rights.secrets: "to" is no host it connects to');
  const s = m.server == null ? null : obj(m.server, 'server', ['run', 'calls']);
  const server = s && { run: path(s.run, 'server.run', /\.m?js$/), calls: once(list(s.calls, 'server.calls', 50).map((c) => text(c, 'server.calls', 41, NAME)), (c) => c, 'server.calls') }; if (server && !server.calls.length) fail('server.calls is empty');
  const pages = (what: 'windows' | 'widgets', most: number) => list(m[what], what, most).map((x, i): AppWindow => {
    const at = `${what} ${i + 1}`, tile = what === 'widgets', w = obj(x, at, ['id', 'page', 'title', 'icon', 'color', 'w', 'h', ...(tile ? [] : ['guard'])]);
    return { id: text(w.id, `${at} id`, 41, NAME), page: path(w.page, `${at} page`, /\.html$/), ...(w.title === undefined ? {} : { title: text(w.title, `${at} title`, 40) }), ...(w.icon === undefined ? {} : { icon: text(w.icon, `${at} icon`, 30, /^[a-z][a-z0-9-]*$/) }),
      ...(w.color === undefined ? {} : { color: text(w.color, `${at} color`, 10, /^[a-z]+$/) }), w: tile ? small(w.w, `${at} w`, 240) : size(w.w, `${at} w`, 480), h: tile ? small(w.h, `${at} h`, 160) : size(w.h, `${at} h`, 360), guard: flag(w.guard, `${at} guard`) };
  });
  const windows = pages('windows', 8), widgets = pages('widgets', 4); once([...windows, ...widgets], (w) => w.id, 'windows and widgets');
  const actions = once(list(m.actions, 'actions', 20).map((x, i): AppAction => {
    const at = `actions ${i + 1}`, a = obj(x, at, ['id', 'title', 'call', 'asks', 'input']), call = text(a.call, `${at} call`, 80), store = STORE_CALL.exec(call);
    if (store ? !rights.storage : !server?.calls.includes(call)) fail(`${at}: ${store ? 'it has no storage' : `"${call.slice(0, 40)}" is no call of its server`}`);
    const input = once(list(a.input, `${at} input`, 8).map((y) => { const f = obj(y, `${at} input`, ['name', 'label', 'max']); return { name: text(f.name, `${at} input name`, 41, NAME), label: text(f.label, `${at} input label`, 30), max: f.max === undefined ? 4000 : Number.isInteger(f.max) && (f.max as number) > 0 && (f.max as number) <= 100000 ? f.max as number : fail(`${at} input max is not right`) }; }), (f) => f.name, `${at} input`);
    if (store && input.length !== (store[1] === 'append' ? 1 : 0)) fail(`${at}: ${call} takes ${store[1] === 'append' ? 'one input' : 'no input'}`);
    return { id: text(a.id, `${at} id`, 41, NAME), title: text(a.title, `${at} title`, 60), call, asks: flag(a.asks, `${at} asks`), input };
  }), (a) => a.id, 'actions');
  if (!windows.length && !widgets.length && !actions.length) fail('It has no window and no action');
  return { id, version: text(m.version, 'version', 20, /^\d{1,4}\.\d{1,4}\.\d{1,4}$/), title: text(m.title, 'title', 40), publisher, bakery, platforms, windows, widgets, rights, server, actions };
}

// ---- its rights, one word each, as the owner gives them one by one
export const rightsOf = (m: Manifest): string[] => [...(m.rights.storage ? ['storage'] : []), ...m.rights.read.map((r) => `read:${r}`), ...m.rights.do.map((d) => `do:${d}`), ...m.rights.net.map((h) => `net:${h}`), ...m.rights.typed.map((t) => `typed:${t.name}`), ...m.rights.secrets.map((x) => `secret:${x.name}`), ...m.rights.files.flatMap((x) => [`files:${x.name}`, ...(x.write ? [`write:${x.name}`] : [])]), ...(m.widgets.length ? ['widgets'] : []), ...(m.server ? ['server'] : []), ...(m.actions.length ? ['actions'] : [])];
const WORDS: Record<string, string> = {
  storage: 'Keep its own data on this machine', 'read:agents': 'See your agents: name, project, and if they work or wait', 'read:projects': 'See the names of your projects', 'read:usage': 'See numbers of your agents: how many work, tokens and cost by day, project and model, and what was refused or failed',
  'read:checks': 'See test and build results: which command, in which space, passed or failed, and when', 'read:check-lines': 'See the last lines of a failed test or build. Secrets the desk recognises are taken out', 'do:nav': 'Open your projects and chats on the desk',
  'read:pulls': 'See your open pull requests: project, number, whose turn, checks and conflicts', 'read:pull-titles': 'See the titles and branch names of your pull requests', 'do:open': 'Open a pull request in your browser',
  server: 'Run a program of its own, locked in its folder, with no internet',
};
export const wordsOf = (m: Manifest, right: string): string => {
  const kind = right.split(':', 1)[0]!, name = right.slice(kind.length + 1);
  switch (kind) {
    case 'actions': return `Add commands for you and the Baker: ${m.actions.map((a) => a.title).join(', ')}`;
    case 'widgets': return `Show ${m.widgets.length > 1 ? 'tiles' : 'a tile'} on your desk: ${m.widgets.map((w) => w.title ?? m.title).join(', ')}`;
    case 'net': return `Connect to ${name}`;
    case 'typed': return `Connect to an address you type: ${m.rights.typed.find((t) => t.name === name)?.label ?? name}`;
    case 'secret': { const x = m.rights.secrets.find((y) => y.name === name), at = x?.to.startsWith('typed:') ? `the address you type (${m.rights.typed.find((t) => `typed:${t.name}` === x.to)?.label})` : x?.to; return `Use your ${x?.label ?? name}, only at ${at}. The app never sees it`; }
    case 'files': case 'write': { const x = m.rights.files.find((y) => y.name === name), folder = x?.pick === 'folder'; return `${kind === 'files' ? 'See' : 'Change'} ${folder ? 'the files in a folder' : 'one file'} you pick: ${x?.label ?? name}`; }
    case 'server': return m.rights.net.length || m.rights.typed.length ? 'Run a program of its own, locked in its folder. It connects only where you allow' : WORDS.server!;
    default: return WORDS[right] ?? right;
  }
};
// One line for the whole card: what an app sees can go where it connects.
export const warnOf = (m: Manifest): string => (m.rights.net.length || m.rights.typed.length ? 'What it sees, it can send there.' : '');
// Whether this app, with these rights, may do that. What is not in the manifest is no even where it was granted.
export function covers(m: Manifest, grants: readonly string[], action: string, resource: string): boolean {
  const need = action === 'store' ? 'storage' : ['read', 'do', 'net', 'typed', 'secret', 'files', 'write'].includes(action) ? `${action}:${resource}` : action === 'widget' && m.widgets.some((w) => w.id === resource) ? 'widgets' : action === 'call' && m.server?.calls.includes(resource) ? 'server' : action === 'action' && m.actions.some((a) => a.id === resource) ? 'actions' : '';
  return !!need && rightsOf(m).includes(need) && grants.includes(need);
}
