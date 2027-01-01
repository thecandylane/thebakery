// The phone's way in: a second server of the desk on 127.0.0.1:47912, with `tailscale serve` before it (HTTPS, inside the tailnet only). The desk's own port and its key never go to a phone.
// It listens only while there is a phone in the book or a code is open. What it asks of every request, in this order:
//   1. the Host is this Mac's own ts.net name, and Tailscale said who it is. Tailscale takes these headers out of what comes in and fills them for people only, never for a tagged machine or for
//      Funnel (tailscale/ipn/ipnlocal/serve.go, addTailscaleIdentityHeaders). A program of this Mac can write them itself, so they are a second wall and never the only one; the fence shuts this port too.
//   2. a plain path: nothing encoded, no "..", no "//".
//   3. the cookie of a phone that is in the book, with the login it paired with. Without one there is a small page that takes a code, its icon and its manifest, and nothing else.
//      Another machine's door may be open in the same phone: its page asks here with the key as a bearer, never with a cookie, and only from the one origin that phone was let in from (guest, below).
//   4. a call that is on the list below. The list says what goes in and what of it is passed on; anything else is 404 and in the log, so a call added to the desk later is refused by itself.
// What passes is asked of the desk anew, by this server: no header and no field of the phone's goes on that is not named here.
// On the mini the door stands in a program and an account of its own (phone-front.ts), and what it asks there is not trusted: see apart, below.
// A browser that comes over the line (line.ts) is let in there, with a key and a book of its own. What it asks goes through the same list here, on a server that never listens (over, below).
// phones.json (0600, in DATA, which no fence lets in) holds the SHA-256 of each phone's key, never the key. A code lives in memory only.
import { execFile } from 'node:child_process';
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer, request as ask } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { duplexPair } from 'node:stream';
import type { Duplex } from 'node:stream';
import { join } from 'node:path';
import { PHONE_PORT } from './engine/server/fence.ts';
import { png } from './icon.ts';
import { loginOf, pathOf, phoneOf } from './engine/server/record.ts';
import type { SecurityRecord } from './engine/server/record.ts';
import { phoneBundle } from './phone-bundle.ts';
import { WALLS } from '../client/walls.ts';
import type { Page } from './phone-page.ts';
import type { Terms, Watch } from './phone-term.ts';
import { HEAD, kindOf, pictureKind, PICTURE_POLICY } from './picture-kind.ts';
import { createGzip, gzipSync } from 'node:zlib';
import { pipeline } from 'node:stream';
import { boardPatch, PHONE_FILE } from '../client/phone-state.ts';

export const BY = 'x-bakery-phone';   // which phone pressed on a card: this door says it to the desk, for the record
const COOKIE = '__Host-bakery', ALPHABET = '34679ACDEFGHJKMNPQRTUVWXY', CODE_MS = 5 * 60000, TRIES = 5, UNSEEN = 30 * 864e5;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

// ---- the list
const only = (...names: string[]) => (b: any): object => Object.fromEntries(names.filter((n) => b[n] !== undefined).map((n) => [n, b[n]]));
// GET: the parts of the address that are passed on. Of what waits for the owner (opens) a phone hears only which chats have new pictures.
export const GETS: Record<string, string[]> = { state: [], chat: ['id', 'sub', 'v', 'n', 'before', 'epoch'], pic: ['key', 'id', 'path'], show: ['id', 'k'], media: ['id', 'path', 'out', 'paper', 'page', 'save'], outputs: ['id'], pictures: ['id', 'seen'], holds: ['v'], kinds: ['machine'], models: ['runtime'], can: [], jobs: ['id', 'v'], compactat: ['id'] };
// POST: the body that is passed on, or null when it is refused. start names no mode: the desk's default for that program is all a phone gets.
// set is the model, the effort or where the chat compacts (tokens), one at a time: a body that also names a mode or a switch is refused whole. attention: the chat was looked at.
export const POSTS: Record<string, (b: any) => object | null> = {
  send: only('id', 'text', 'images', 'files', 'when', 'typed'), compact: only('id'), typed: only('id', 'text'), now: only('id', 'msg', 'when'), queued: only('id', 'msg'), unqueue: only('id', 'msg'), stop: only('id'), answer: only('id', 'ask', 'decision', 'said'), attention: only('id'), answered: only('id', 'mine'),
  set: (b) => { const [k, ...more] = Object.keys(b).filter((x) => x !== 'id'); return !more.length && (((k === 'model' || k === 'effort') && typeof b[k] === 'string') || (k === 'compactAt' && Number.isInteger(b[k]))) ? { id: b.id, [k!]: b[k!] } : null; },
  start: only('project', 'space', 'runtime', 'model', 'effort', 'text', 'title'), baker: only('new', 'text'), upload: only('name', 'type', 'data'), dictate: only('data', 'get'),
  // of the job search a phone changes one job's fields and answers what a chat proposed; it adds and removes none
  first: (b) => (b.op === 'phone' ? { op: 'phone' } : null),   // the short hello was read
  job: (b) => (b.op === 'set' ? only('op', 'id', 'set', 'was')(b) : b.op === 'answer' ? only('op', 'list', 'yes')(b) : null),
  git: (b) => { const [file, staged] = Array.isArray(b.args) ? b.args : []; return b.op === 'status' || b.op === 'worktrees' ? { op: b.op, id: b.id, args: [] } : b.op === 'diff' && typeof file === 'string' ? { op: 'diff', id: b.id, args: [file, staged === true] } : null; },
};
// /live/term, this Mac's shells (phone-term.ts): a list of its own and no part of GETS and POSTS, which also say what the server behind the mini's front answers. This door answers it itself, for a phone the owner
// turned it on for in the Mac's Phone tile, and for no other. A body with a field its op does not name is refused whole, so a folder, a program or `own` never gets past here.
export const TERM: Record<string, string[]> = { list: ['space'], new: ['space'], in: ['id', 'd'], size: ['id', 'cols', 'rows'], close: ['id'] };
// /live/docs, the documents of this Mac (phone-docs.ts): a list of its own for the same reason, since the server behind the mini's front would answer with documents of its own, which are none. To read, write and name; never the bin, a file or an agent's change.
export const DOCS: Record<string, string[]> = { get: ['id', 'rev', 'v', 'q', 'pic'], new: ['title', 'delta'], save: ['id', 'rev', 'key', 'delta', 'change'], set: ['id', 'title'] };
// /live/notes the same way (phone-notes.ts): also into the bin and back, since one more press brings it back. Its colour, its versions and what lies in the bin are for the Mac.
export const NOTES: Record<string, string[]> = { get: ['id', 'rev', 'v', 'q'], save: ['id', 'rev', 'key', 'delta', 'change'], drop: ['id'], back: ['id'] };
// /live/sheets the same way (phone-sheets.ts): the list, some rows of one sheet as they are seen, and one cell. A whole sheet never goes to a phone.
export const SHEETS: Record<string, string[]> = { get: ['v', 'q'], view: ['id', 'view', 'tab', 'from', 'n', 'rev'], cell: ['id', 'rev', 'key', 'tab', 'r', 'c', 'text'] };
// /live/data to look at only (phone-data.ts): the list, some rows of what a look shows, and its chart. The question itself is the owner's at the Mac.
export const LOOKS: Record<string, string[]> = { get: ['v', 'q'], view: ['id', 'view', 'from', 'n', 'rev'] };
// /live/boards to look at only (phone-board.ts): the list, and one board as a picture.
export const BOARDS: Record<string, string[]> = { get: ['v', 'q'], view: ['id', 'view', 'rev'] };
// /live/slides to look at only (phone-slides.ts): the list, and one slide as a picture with its notes.
export const DECKS: Record<string, string[]> = { get: ['v', 'q'], view: ['id', 'view', 'at', 'rev'] };
// /live/solids to look at only (phone-solids.ts): the list, and the bodies of one model as they are cut.
export const SOLIDS: Record<string, string[]> = { get: ['v', 'q'], view: ['id', 'view', 'rev'] };
// /live/designs to look at and to pick (phone-designs.ts): the list, one frame as a picture, and which frame the owner picks. Nothing else of a design changes from here.
export const DESIGNS: Record<string, string[]> = { get: ['v', 'q'], view: ['id', 'view', 'at', 'rev'], pick: ['id', 'frame', 'on'] };
// every: in so many ms at most so many calls, typed bytes and new shells of one phone. silent: a stream whose page says nothing for so long is over (the page speaks every 20 s). behind: bytes a slow phone may be behind.
// The apps of this machine, for a browser on the line only: the list of those that are on, and a call of one. The rights are the ones the owner gave here; none is given, taken or asked for from there, and no app comes or goes.
export const APPS: Record<string, string[]> = { row: ['id', 'title', 'version', 'publisher', 'own', 'on', 'windows', 'widgets', 'actions', 'warn', 'rights'], right: ['right', 'words', 'on', 'fresh'] };
const APP = /^app\/[\w.-]{1,64}\/[\w.-]{1,64}$/, appsFor = (v: any): object => ({ apps: v.apps.filter((a: any) => a.on).map((a: any) => ({ ...only(...APPS.row!)(a), rights: a.rights.map(only(...APPS.right!)) })), trash: [], more: [] });
export const LIMITS = { body: 100000, typed: 16384, every: 10000, calls: 300, bytes: 300000, made: 5, silent: 60000, behind: 4e6, beat: 5000 };
const whole = (v: unknown, lo: number, hi: number): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi, words = (v: unknown, most: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= most;
const FIELD: Record<string, (v: unknown) => boolean> = { space: (v) => words(v, 300), id: (v) => words(v, 120) && /^[\w:/.-]+$/.test(v), d: (v) => words(v, LIMITS.typed), cols: (v) => whole(v, 2, 500), rows: (v) => whole(v, 1, 300) };
const TURN_ON = 'Turn on at the Mac';
// upload also takes the file itself as the body, up to PHONE_FILE, with name and type in the address; it goes on to the desk as it comes and is never held here.
const PICTURES = ['pic', 'show', 'media'];   // answered with a picture: of media, the page of a pdf
const BIG = ['send', 'upload', 'dictate'];
// The state as a phone needs it. A field the desk adds later does not go out until it is named here. No load, workflows, tickets or settings.
const MACHINE = only('id', 'title', 'kind', 'online', 'silent'), PROJECT = only('id', 'title', 'path', 'color', 'machine');
const AGENT = only('id', 'title', 'project', 'machine', 'cwd', 'runtime', 'model', 'working', 'failed', 'made', 'touched', 'lead', 'run', 'subs', 'asks', 'attention', 'notSaved', 'fence', 'wrote'), ANSWERED = only('id', 'chat', 'line', 'by', 'name', 'at');
export const forPhone = (s: any): object => ({ ...only('pid', 'self', 'baker', 'bakers', 'sidebar')(s), load: 0, machines: s.machines.map(MACHINE), projects: s.projects.map(PROJECT), agents: s.agents.map(AGENT), ...(s.answered?.length ? { answered: s.answered.map(ANSWERED) } : {}), ...((l) => (l?.length ? { opens: l.map(only('id', 'chat', 'pics')) } : {}))(s.opens?.filter((w: any) => w.pics)) });
const FILE = /^\/(?:[\w-]+\/)*[\w.-]+\.(?:ts|js|css|json|svg|png|woff2)$/;   // the page's own files

// ---- headers. No Strict-Transport-Security: the name is Tailscale's. The page's policy also holds for a page an agent wrote into a frame of it: its scripts do not run on a phone, and nothing in it goes anywhere.
const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin' };
const policy = (doors: string[] = []) => `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src ${["'self'", ...doors].join(' ')}; media-src 'self' blob:; worker-src 'self'; manifest-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
// What goes on of an answer that is not trusted: JSON that is JSON, or a picture by its own bytes. Never its headers, and never a 401 or 403: the page forgets its keys on "Not let in", and only this door says that.
interface Heard { status: number; type: string; policy: string; data: Buffer }
const NOTHING: Heard = { status: 502, type: 'application/json; charset=utf-8', policy: "default-src 'none'; frame-ancestors 'none'", data: Buffer.from('{"ok":false,"error":"The Bakery did not answer"}') };
export function heard(status: number, data: Buffer, picture: boolean): Heard {
  if (picture && status === 200) { const type = pictureKind(data); return type ? { status, type, policy: PICTURE_POLICY, data } : NOTHING; }
  try { JSON.parse(data.toString()); } catch { return NOTHING; }
  return [200, 400, 404, 413, 500, 502, 503].includes(status) ? { ...NOTHING, status, data } : NOTHING;
}
// The parts of a media answer's head that go on, each only in the form it must have. The type is not among them: the front names it itself.
const MEDIA: Record<string, RegExp> = { 'content-length': /^\d{1,15}$/, 'content-range': /^bytes (?:\d{1,15}-\d{1,15}|\*)\/\d{1,15}$/, 'accept-ranges': /^bytes$/, etag: /^"[\w-]{1,80}"$/, 'content-disposition': /^attachment; filename\*=UTF-8''[\w.%~-]{1,2000}$/, 'x-pages': /^\d{1,6}$/ };
const headsOf = (h: IncomingMessage['headers'], ...names: string[]): Record<string, string> => Object.fromEntries(names.flatMap((n) => { const v = h[n]; return typeof v === 'string' && MEDIA[n]!.test(v) ? [[n, v]] : []; }));
const ORIGIN = /^https:\/\/[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+(?::\d{1,5})?$/;

// ---- the page that takes the code. A Home Screen app has cookies of its own, not Safari's, so in Safari it only says to add it. It posts with fetch: with no-referrer a form would send "Origin: null".
const MANIFEST = JSON.stringify({ name: 'Bakery', short_name: 'Bakery', id: '/', start_url: '/', scope: '/', display: 'standalone', background_color: '#000066', theme_color: '#000066', icons: [{ src: '/icon.png', sizes: '180x180', type: 'image/png' }] });
const pairPage = (nonce: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Bakery</title>
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Bakery"><meta name="apple-mobile-web-app-status-bar-style" content="black">
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon.png">
<style nonce="${nonce}">
html { background: #000066; color: #fff; font: 18px/1.4 -apple-system, system-ui, sans-serif }
body { box-sizing: border-box; min-height: 100dvh; margin: 0; padding: env(safe-area-inset-top) 24px env(safe-area-inset-bottom); display: grid; place-content: center; justify-items: center; gap: 16px; text-align: center }
img { width: 96px; height: 96px } form { display: grid; gap: 12px; width: 260px } [hidden] { display: none }
input, button { box-sizing: border-box; height: 52px; width: 100%; border-radius: 0; font: inherit }
input { padding: 0 12px; color: #fff; background: rgba(0, 0, 0, .35); border: 1px solid rgba(255, 255, 255, .4); font: 24px ui-monospace, monospace; letter-spacing: 3px; text-align: center; text-transform: uppercase }
button { color: #000; background: #55FF55; border: 2px solid #000 } button:disabled { opacity: .5 } p { margin: 0 } #said { min-height: 26px; color: #FFFF55 }
</style></head><body><img src="/icon.png" alt="">
<p id="add" hidden>Tap Share, then Add to Home Screen. Open Bakery there.</p>
<form id="in" hidden><label for="code">Code from the MacBook</label><input id="code" maxlength="9" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false"><button>Let in</button><p id="said" role="alert"></p></form>
<script nonce="${nonce}">
const $ = (id) => document.getElementById(id), home = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
$(home ? 'in' : 'add').hidden = false;
$('in').addEventListener('submit', async (e) => {
  e.preventDefault(); const b = $('in').querySelector('button'); b.disabled = true; $('said').textContent = '';
  const r = await fetch('/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: $('code').value }) }).then((x) => x.json(), () => ({ error: 'No answer' }));
  if (r.ok) { if ('caches' in window) await caches.delete('bakery-phone-list-v1'); location.replace('/?shell=paired'); } else { $('said').textContent = r.error; $('code').value = ''; b.disabled = false; $('code').focus(); }
});
</script></body></html>`;

// ---- tailscale serve. The port outside is the port inside, a port of its own: nothing else of this Mac is served there, and Funnel cannot use it (it takes 443, 8443 and 10000 only).
export type Serve = 'on' | 'off' | 'taken';
export function serveOf(c: any, name: string, port: number): Serve {
  const all = [c, ...Object.values(c?.Foreground ?? {})] as any[], webs = all.flatMap((x) => Object.keys(x?.Web ?? {})).filter((k) => k.endsWith(`:${port}`)), tcp = all.filter((x) => x?.TCP?.[port]);
  if (!webs.length && !tcp.length) return 'off';
  const h = c?.Web?.[`${name}:${port}`]?.Handlers ?? {};
  return webs.length === 1 && tcp.length === 1 && c.TCP?.[port]?.HTTPS === true && Object.keys(h).join() === '/' && h['/'].Proxy === `http://127.0.0.1:${port}` && !c.AllowFunnel?.[`${name}:${port}`] ? 'on' : 'taken';
}
// The real command. A test names its own (DESK_TAILSCALE) or has none.
export const tailscale = (args: string[]): Promise<string> => new Promise((done, fail) => {
  const own = process.env.DESK_TAILSCALE; if (process.env.DESK_TEST && !own) { fail(new Error('A test never touches Tailscale')); return; }
  execFile(own || 'tailscale', args, { timeout: 20000, maxBuffer: 2e7 }, (e, out, err) => {
    if (!e) { done(out); return; }
    const url = /https:\/\/login\.tailscale\.com\/\S+/.exec(`${out}\n${err}`)?.[0];   // HTTPS is not allowed in the tailnet yet: it prints where, and waits
    fail(new Error(url ? `Allow HTTPS in Tailscale: ${url}` : (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'Tailscale is not here' : `Tailscale: ${String(err || e.message).trim().split('\n')[0]!.slice(0, 160)}`));
  });
});

// ---- the door
// origin: the page of another machine's door that this key was given to; it is good from there alone. doors: the other doors this phone's page here may ask. term: it may have terminals; the field is there only while it is on.
interface Phone { id: string; name: string; hash: string; login: string; made: number; seen: number; origin?: string; doors?: string[]; term?: true; line?: true }
export interface Over { connect(): Duplex; shut(): void }   // one browser on the line: connect makes a connection to ask on; shut ends all it has open
export interface Shown { id: string; name: string; made: number; seen: number; term?: boolean }
export interface Own { get?: (phone: string) => Promise<object>; post?: (phone: string, b: any) => Promise<object> }   // a call the door answers itself (phone-push.ts)
interface Opts { data: string; desk: number; pass(): Record<string, string>; port?: number; tailscale?(args: string[]): Promise<string>; now?(): number; log?(line: string): void; own?: Record<string, Own>; gone?(phone: string): void; name?: string; page?: Page; apart?: boolean; fd?: number; terms?: Terms; docs?: boolean; note?: SecurityRecord['note'] }
// note: the security record (record.ts). It hears of what this door refuses, of codes, and of phones that come and go.
// name: this machine's Tailscale name, where the owner set Tailscale up by hand and this user cannot ask it (the mini). page: made before, else it is made here.
// docs: this Mac's documents and sheets may be asked for. terms: this Mac's shells. Only the desk's own server gives them (server.ts); a door that is apart refuses them even so.
// apart: the server that is asked belongs to another account and may lie. No file of the page is asked of it, and of its answers only JSON and pictures go on, named by this door (heard). fd: the socket that is held for this door (launchd), so it is never given up.

export function phoneDoor(o: Opts) {
  const bundle = o.page ?? phoneBundle(join(import.meta.dirname, '../client'));
  const port = o.port ?? PHONE_PORT, ts = o.tailscale ?? tailscale, now = o.now ?? Date.now, log = o.log ?? ((l) => console.error(l)), own = o.own ?? {}, file = join(o.data, 'phones.json'), note: SecurityRecord['note'] = o.note ?? (() => { /* no record */ });
  const book: { phones: Phone[]; news: string[]; origins: string[] } = { phones: [], news: [], origins: [] };   // origins: every page a phone was ever let in from. It gives no right; a phone taken out reads there that it is out
  try {
    const b = JSON.parse(readFileSync(file, 'utf8'));
    book.phones = b.phones.filter((p: any) => ['id', 'name', 'login'].every((k) => typeof p?.[k] === 'string' && p[k]) && /^[0-9a-f]{64}$/.test(p.hash) && p.made > 0 && p.seen > 0 && (p.origin === undefined || ORIGIN.test(p.origin)));
    for (const p of book.phones) p.doors = (Array.isArray(p.doors) ? p.doors : []).filter((d) => ORIGIN.test(d));
    for (const p of book.phones) if ((p.term as unknown) !== true || p.origin) delete p.term;
    book.origins = (Array.isArray(b.origins) ? b.origins : []).filter((d: unknown) => ORIGIN.test(String(d)));
    book.news = b.news.filter((id: unknown) => book.phones.some((p) => p.id === id));
  } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') log('phone door: phones.json is not readable, so no phone is let in'); }
  let saved = 0;
  const save = () => { mkdirSync(o.data, { recursive: true, mode: 0o700 }); writeFileSync(file + '.new', JSON.stringify(book), { mode: 0o600 }); renameSync(file + '.new', file); saved = now(); };

  const busy = new Map<string, Set<ServerResponse>>();   // what each phone has open right now
  const boards = new Map<string, { v: string; data: object }>();
  // ---- terminals. One stream for each phone: opening one ends the one before it. at: when its page last said something
  const lines = new Map<string, { id: string; watch: Watch; res: ServerResponse; at: number }>(), rates = new Map<string, { from: number; calls: number; bytes: number; made: number }>();
  const wires = new WeakMap<object, Phone>(), onLine = new Set<Phone>(), still = (p: Phone): boolean => (p.line ? onLine.has(p) : book.phones.includes(p));   // wires: whose a connection of the line is. It is known by the connection itself, and nothing that is sent names it
  const papers = (p: Phone): boolean => !!o.docs && !o.apart && !p.origin;   // documents: for a page that came from here
  const could = (p: Phone): boolean => !!o.terms && !o.apart && !p.origin && !p.line, may = (p: Phone): boolean => could(p) && p.term === true && still(p);
  const hang = (id: string) => { const l = lines.get(id); if (!l) return; lines.delete(id); l.watch.stop(); l.res.destroy(); };
  const ended = (id: string) => { hang(id); void o.terms?.end(id).catch(() => log('phone door: the terminals a phone made may still run')); };   // it may have none any more: what it made does not go on unseen
  const two = (n: number) => String(n).padStart(2, '0'), noted = (p: Phone, what: string) => { const d = new Date(now()); log(`phone door: ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())} ${p.name} ${what} a terminal`); };
  const within = (id: string, add: { calls?: number; bytes?: number; made?: number }): boolean => {
    let r = rates.get(id); if (!r || now() - r.from >= LIMITS.every) rates.set(id, r = { from: now(), calls: 0, bytes: 0, made: 0 });
    r.calls += add.calls ?? 0; r.bytes += add.bytes ?? 0; r.made += add.made ?? 0; return r.calls <= LIMITS.calls && r.bytes <= LIMITS.bytes && r.made <= LIMITS.made;
  };
  const drop = (id: string, why = '') => {
    const p = book.phones.find((x) => x.id === id); if (p) note({ door: 'phone', event: 'removed', why, who: phoneOf(p) }, true);
    ended(id); rates.delete(id); boards.delete(id);
    book.phones = book.phones.filter((p) => p.id !== id); book.news = book.news.filter((x) => x !== id); save();
    for (const r of busy.get(id) ?? []) r.destroy(); busy.delete(id); o.gone?.(id);
  };
  const tidy = () => { for (const p of book.phones) if (now() - p.seen > UNSEEN) drop(p.id, 'not seen for 30 days'); };
  const keyOf = (req: IncomingMessage): string => /(?:^|;\s*)__Host-bakery=([\w-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1] ?? '';
  const who = (req: IncomingMessage, login: string, guest = ''): Phone | undefined => {
    tidy();
    const key = guest ? /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')?.[1] : keyOf(req); if (!key) return undefined;
    const hash = Buffer.from(sha(key)); let it: Phone | undefined;
    for (const p of book.phones) if (timingSafeEqual(hash, Buffer.from(p.hash)) && p.login === login && (p.origin ?? '') === guest) it = p;
    return it;
  };

  let code: { text: string; until: number; left: number } | null = null, late: ReturnType<typeof setTimeout> | undefined;
  const open = () => { if (code && now() >= code.until) code = null; return code; };
  // The name Tailscale gives this Mac. Asked again when a request names another, but not more than every ten seconds.
  let name = (o.name ?? '').toLowerCase(), named = 0, naming: Promise<void> = Promise.resolve();
  const myName = async (want = ''): Promise<string> => {
    if (!o.name && !(name && (!want || want === `${name}:${port}`)) && Date.now() - named > 10000) {
      named = Date.now();
      naming = ts(['status', '--json']).then((t) => { name = String(JSON.parse(t).Self?.DNSName ?? '').replace(/\.$/, '').toLowerCase() || name; }).catch((e) => log(`phone door: ${(e as Error).message}`));
    }
    await naming;
    return name;
  };

  const failed = (req: IncomingMessage, res: ServerResponse, e: unknown) => { log(`phone door: ${e instanceof Error ? e.message : 'failed'}`); if (!res.headersSent) end(res, 502, { ok: false, error: req.method === 'POST' && (e as NodeJS.ErrnoException).code !== 'ECONNREFUSED' ? 'It may have arrived: the Bakery did not confirm it' : 'The Bakery did not answer' }); else res.destroy(); };
  const server = createServer((req, res) => { answer(req, res).catch((e) => failed(req, res, e)); });
  server.on('error', (e) => log(`phone door: ${e.message}`));
  server.requestTimeout = 0;   // Node ends one that takes five minutes, and a photo on a slow line may; the headers still have their minute
  const end = (res: ServerResponse, status: number, body: unknown, more: Record<string, string> = {}) => { res.writeHead(status, { ...HEADERS, 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", 'Content-Type': 'application/json; charset=utf-8', ...more }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  // What this door refuses. them: the phone, or the login of whoever has none.
  const unlet = (req: IncomingMessage, why: string, them: string) => note({ door: wires.has(req.socket) ? 'line' : 'phone', event: 'refused', why, method: req.method, path: pathOf(req.url), who: them });
  const no = (req: IncomingMessage, res: ServerResponse, status: number, error: string, them: string) => { unlet(req, error, them); end(res, status, { ok: false, error }); };
  // What was sent, or null when it was too big (and that was said).
  const bodyOf = async (req: IncomingMessage, res: ServerResponse, most: number): Promise<any> => {
    const parts: Buffer[] = []; let size = 0;
    const over = () => { end(res, 413, { ok: false, error: 'too big' }, { Connection: 'close' }); return null; };
    if (Number(req.headers['content-length']) > most) return over();
    for await (const c of req) { size += c.length; if (size > most) return over(); parts.push(c); }
    try { const b = JSON.parse(Buffer.concat(parts).toString()); return b && typeof b === 'object' ? b : {}; } catch { return {}; }
  };
  // Asked of the desk by this server. view: what is made of the answer before it goes out.
  const pass = (res: ServerResponse, method: string, path: string, more: { body?: object; open?: string; view?: (v: any) => object; page?: boolean; phone?: string; version?: string; gzip?: boolean; picture?: boolean; raw?: IncomingMessage; by?: Phone } = {}) => new Promise<void>((done, fail) => {
    const text = more.body && JSON.stringify(more.body), at = `127.0.0.1:${o.desk}`;
    const r = ask({ host: '127.0.0.1', port: o.desk, method, path, headers: { Host: at, ...o.pass(), ...(text ? { Origin: `http://${at}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } : {}), ...(more.raw ? { Origin: `http://${at}`, 'Content-Type': 'application/octet-stream', 'Content-Length': more.raw.headers['content-length']! } : {}), ...(more.open ? { 'X-Open': more.open } : {}), ...(more.by ? { [BY]: phoneOf(more.by) } : {}) } }, (m) => {
      const h = m.headers, head = { ...HEADERS, 'Content-Type': String(h['content-type'] ?? 'application/octet-stream'), 'Content-Security-Policy': more.page ? policy() : String(h['content-security-policy'] ?? "default-src 'none'; frame-ancestors 'none'"), ...headsOf(h, 'x-pages') };
      m.on('error', fail); if (more.raw && m.statusCode !== 200) res.setHeader('Connection', 'close');   // the rest of the file is not wanted
      if (o.apart && (!more.view || m.statusCode !== 200)) {
        const got: Buffer[] = []; let size = 0; if (m.statusCode === 401 || m.statusCode === 403) log('phone door: the server behind it refuses the key');
        m.on('data', (c) => { size += c.length; if (size > 64e6) { r.destroy(); fail(new Error('an answer without an end')); } else got.push(c); });
        m.on('end', () => {
          const a = heard(m.statusCode ?? 502, Buffer.concat(got), more.picture === true), zip = more.gzip && a.status === 200;
          end(res, a.status, zip ? gzipSync(a.data) : a.data, { 'Content-Type': a.type, 'Content-Security-Policy': a.policy, ...(more.picture ? headsOf(h, 'x-pages') : {}), ...(zip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}) }); done();
        });
        return;
      }
      if (!more.view || m.statusCode !== 200) {
        const zip = more.gzip && m.statusCode === 200;
        res.writeHead(m.statusCode ?? 502, zip ? { ...head, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : head); (zip ? m.pipe(createGzip()) : m).pipe(res); res.on('finish', done); return;
      }
      const parts: Buffer[] = []; let size = 0; m.on('data', (c) => { size += c.length; if (size > 64e6) { r.destroy(); fail(new Error('an answer without an end')); } else parts.push(c); }); m.on('end', () => { try {
        const data = more.view!(JSON.parse(Buffer.concat(parts).toString())), v = sha(JSON.stringify(data));
        if (more.version === v) { res.writeHead(204, HEADERS); res.end(); }
        else {
          const before = more.phone ? boards.get(more.phone) : undefined;
          const text = JSON.stringify(before && before.v === more.version ? { patch: boardPatch(before.data, data), v } : { ...data, v });
          if (more.phone && (book.phones.some((p) => p.id === more.phone) || [...onLine].some((p) => p.id === more.phone))) boards.set(more.phone, { v, data });
          end(res, 200, more.gzip ? gzipSync(text) : text, more.gzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {});
        }
        done();
      } catch (e) { fail(e); } });
    });
    r.on('error', (e) => (res.destroyed ? done() : fail(e))); res.on('close', () => { r.destroy(); done(); });
    if (more.raw) more.raw.pipe(r); else r.end(text);
  });

  // A sound, a video or a file to save, as it comes and in the parts the player asks for: never whole in memory. Behind the mini's front its first bytes are looked at here, once for each request, since a later part does not show what the file is. any: one of no known kind goes through too, as bare bytes to save or to read as text.
  async function media(req: IncomingMessage, res: ServerResponse, path: string, any: boolean): Promise<void> {
    const desk = (range?: string) => new Promise<IncomingMessage>((go, no) => {
      const by = req.headers['if-range'], r = ask({ host: '127.0.0.1', port: o.desk, path, headers: { Host: `127.0.0.1:${o.desk}`, ...o.pass(), ...(range ? { Range: range } : {}), ...(range && by && MEDIA.etag!.test(by) ? { 'If-Range': by } : {}) } }, go);
      r.on('error', no); res.on('close', () => r.destroy()); r.end();
    });
    const first = async (m: IncomingMessage, most: number) => { const l: Buffer[] = []; let n = 0; for await (const c of m) { l.push(c); n += c.length; if (n >= most) break; } return Buffer.concat(l).subarray(0, most); };
    let type = '';
    if (o.apart) { const m = await desk(`bytes=0-${HEAD - 1}`); if (m.statusCode === 200 || m.statusCode === 206) type = kindOf(await first(m, HEAD)); m.destroy(); if (!type && !any && (m.statusCode === 200 || m.statusCode === 206)) return end(res, NOTHING.status, NOTHING.data); }
    const asked = String(req.headers.range ?? ''), m = await desk(/^bytes=[\d, -]{1,100}$/.test(asked) ? asked : undefined), status = m.statusCode ?? 502;
    if (![200, 206, 416].includes(status)) { const a = heard(status, await first(m, 100000), false); return end(res, a.status, a.data, { 'Content-Type': a.type }); }
    if (!o.apart) type = String(m.headers['content-type'] ?? '');
    const head = headsOf(m.headers, 'content-length', 'content-range', 'accept-ranges', 'etag', 'content-disposition'), down = head['content-disposition'] !== undefined || !type;
    res.writeHead(status, { ...HEADERS, 'Content-Security-Policy': PICTURE_POLICY, ...head, 'Content-Type': down ? 'application/octet-stream' : type });
    await new Promise<void>((done) => { pipeline(m, res, () => done()); });   // one that is cut off is cut off here too
  }

  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const host = req.headers.host ?? '', login = req.headers['tailscale-user-login'], origin = `https://${host}`, get = req.method === 'GET', post = req.method === 'POST', them = loginOf(login);
    if (o.fd !== undefined && !book.phones.length && !open()) return no(req, res, 403, 'Not here', them);   // a held socket is always open: with nobody to come in, this is all it says
    if (host !== `${await myName(host)}:${port}` || !name || typeof login !== 'string' || !login || req.headers['tailscale-funnel-request'] !== undefined) return no(req, res, 403, 'Not here', them);
    const [path = '', query = ''] = (req.url ?? '').split(/\?(.*)/s);
    if (!/^\/[\w./-]*$/.test(path) || path.includes('..') || path.includes('//')) return no(req, res, 404, 'not found', them);
    const wall = get && Object.hasOwn(WALLS, path) ? WALLS[path] : undefined;   // the same for everyone and nothing in them; the call of a sealed frame has no origin and no key, so before both are asked for
    if (wall) return end(res, wall.status, wall.body, { 'Content-Type': wall.type, 'X-Frame-Options': 'SAMEORIGIN', ...wall.headers });
    // Another machine's page in the same phone. It may take a code while one is open, from a machine of this tailnet; after that only the origin that was let in is answered.
    const from = req.headers.origin, guest = from !== undefined && from !== origin ? from : '', near = ORIGIN.test(guest) && new URL(guest).hostname.split('.').slice(1).join('.') === name.split('.').slice(1).join('.');
    if (guest) {
      if (!near || !(path === '/pair' ? open() || book.origins.includes(guest) : path.startsWith('/live/') && book.origins.includes(guest))) return no(req, res, 403, 'wrong origin', them);
      res.setHeader('Access-Control-Allow-Origin', guest);
      if (req.method === 'OPTIONS') return end(res, 204, '', { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'authorization, content-type, x-open', 'Access-Control-Max-Age': '600', Vary: 'Origin' });
    }
    if (!get && !post) return no(req, res, 405, 'not found', them);
    const raw = post && path === '/live/upload' && req.headers['content-type'] === 'application/octet-stream';
    if (post && ((from !== origin && !guest) || (!raw && !/^application\/json(;|$)/.test(req.headers['content-type'] ?? '')))) return no(req, res, 403, 'wrong origin', them);
    if (get && path === '/manifest.webmanifest') return end(res, 200, MANIFEST, { 'Content-Type': 'application/manifest+json' });
    if (get && path === '/icon.png') return end(res, 200, png(180, 0), { 'Content-Type': 'image/png' });
    if (post && path === '/pair') return pair(req, res, login, guest);
    const p = who(req, login, guest);
    if (!p) {
      if (guest || !get || path !== '/') return no(req, res, 403, 'Not let in', them);
      const nonce = randomBytes(16).toString('base64');
      return end(res, 200, pairPage(nonce), { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self'; manifest-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` });
    }
    p.seen = now(); if (now() - saved > 600000) save();
    return asked(req, res, p, path, query, guest, origin);
  }
  // The list. Whoever comes here is let in: a phone by its cookie, a browser on the line by its key.
  async function asked(req: IncomingMessage, res: ServerResponse, p: Phone, path: string, query: string, guest = '', origin = ''): Promise<void> {
    const get = req.method === 'GET', post = req.method === 'POST', raw = post && path === '/live/upload' && req.headers['content-type'] === 'application/octet-stream';
    const mine = busy.get(p.id) ?? new Set(); busy.set(p.id, mine.add(res)); res.on('close', () => mine.delete(res));

    const off = () => { log(`phone door: not on the list: ${req.method} ${path.slice(0, 60)}`); unlet(req, 'not on the list', phoneOf(p)); end(res, 404, { ok: false, error: 'not found' }); };
    if (!path.startsWith('/live/')) {
      if (p.line) return off();   // the page is not from here
      if (get && path === '/') res.setHeader('Set-Cookie', cookie(keyOf(req)));   // it lasts from the last time the page was opened
      try { if (get && await bundle.serve(req, res, path, { ...HEADERS, 'Content-Security-Policy': policy(p.doors) })) return; } catch (e) {
        log(`phone door: ${(e as Error).message}`);
        return end(res, 503, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bakery</title><body style="margin:40px 20px;background:#000066;color:#fff;font:18px/1.4 system-ui">${(e as Error).message}`, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" });
      }
      if (get && !o.apart && FILE.test(path)) return pass(res, 'GET', path, { page: true });
      return off();
    }
    const act = path.slice('/live/'.length);
    if (p.line && ((act === 'apps' && get) || (post && APP.test(act)))) {
      if (get) return query ? off() : pass(res, 'GET', '/live/apps', { view: appsFor, gzip: true });
      const b = await bodyOf(req, res, 2e6); if (!b || !still(p)) return;
      delete b.by; return query ? off() : pass(res, 'POST', `/live/${act}`, { body: b, gzip: true });   // by: who pressed. From here it is always the owner, never the Baker
    }
    if (act === 'doors' && post && !guest && !p.line) {   // the other doors its page here may ask: exact origins of this tailnet, in the page's policy from its next load
      const b = await bodyOf(req, res, 1000); if (!b || !still(p)) return;
      const to = String(b.origin ?? ''), at = ORIGIN.test(to) ? new URL(to) : null;
      if (!at || at.origin !== to || to === origin || at.hostname.split('.').slice(1).join('.') !== name.split('.').slice(1).join('.')) return no(req, res, 200, 'Not a machine of this tailnet', phoneOf(p));
      p.doors = (p.doors ?? []).filter((d) => d !== to); if (b.op !== 'remove') p.doors = [...p.doors, to].slice(-8);
      save(); return end(res, 200, { ok: true, data: p.doors });
    }
    if (act === 'term' && o.terms && !o.apart && !guest) return terminal(req, res, p, query, off);
    if ((act === 'docs' || act === 'notes') && papers(p) && !guest) {
      const q = new URLSearchParams(query), b = get ? { ...Object.fromEntries(q), op: 'get' } : await bodyOf(req, res, 9e6) as Record<string, unknown> | null; if (!b || !still(p)) return;
      const op = String(b.op), all = act === 'notes' ? NOTES : DOCS, may = Object.hasOwn(all, op) && (op === 'get') === get && (get || !q.size) ? all[op]! : null; if (!may || Object.keys(b).some((k) => k !== 'op' && !may.includes(k)) || q.has('op')) return off();
      return pass(res, get ? 'GET' : 'POST', `/live/${act}${q.size ? `?${q}` : ''}`, get ? { picture: q.has('pic'), gzip: !q.has('pic') && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')) } : { body: b });
    }
    if (act === 'sheets' && papers(p) && !guest) {
      const q = new URLSearchParams(query), b = get ? Object.fromEntries(q) as Record<string, unknown> : await bodyOf(req, res, LIMITS.body) as Record<string, unknown> | null; if (!b || !still(p)) return;
      const op = get ? (q.has('view') ? 'view' : 'get') : b.op === 'cell' ? 'cell' : ''; if (!op || (!get && q.size) || (op === 'view' && !q.get('id')) || Object.keys(b).some((k) => !(k === 'op' && !get) && !SHEETS[op]!.includes(k))) return off();
      return pass(res, get ? 'GET' : 'POST', `/live/sheets${q.size ? `?${q}` : ''}`, get ? { gzip: /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')) } : { body: b });
    }
    if ((act === 'data' || act === 'boards' || act === 'slides' || act === 'solids' || act === 'designs') && papers(p) && !guest && get) {
      const q = new URLSearchParams(query), op = q.has('view') ? 'view' : 'get'; if ((op === 'view' && !q.get('id')) || [...q.keys()].some((k) => !(act === 'data' ? LOOKS : act === 'designs' ? DESIGNS : act === 'solids' ? SOLIDS : act === 'slides' ? DECKS : BOARDS)[op]!.includes(k))) return off();
      return pass(res, 'GET', `/live/${act}${q.size ? `?${q}` : ''}`, { gzip: /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')) });
    }
    if (act === 'designs' && papers(p) && !guest && !get) {
      const b = await bodyOf(req, res, 1000) as Record<string, unknown> | null; if (!b || !still(p)) return; if (query || b.op !== 'pick' || typeof b.id !== 'string' || typeof b.frame !== 'string' || typeof b.on !== 'boolean' || Object.keys(b).some((k) => k !== 'op' && !DESIGNS.pick!.includes(k))) return off();
      return pass(res, 'POST', '/live/designs', { body: b });
    }
    if (Object.hasOwn(own, act) && !p.line) {
      const f = own[act]!; if (get ? !f.get : !f.post) return off();
      const b = post ? await bodyOf(req, res, 10000) : {}; if (!b || !still(p)) return;
      try { return end(res, 200, { ok: true, data: get ? await f.get!(p.id) : await f.post!(p.id, b) }); } catch (e) { return end(res, 200, { ok: false, error: (e as Error).message.slice(0, 200) }); }
    }
    if (get && Object.hasOwn(GETS, act)) {
      const from = new URLSearchParams(query), to = new URLSearchParams(); for (const k of GETS[act]!) { const v = from.get(k); if (v !== null) to.set(k, v); }
      if (act === 'pic' || act === 'show') to.set('width', '780');   // 390 CSS pixels at 2x, regardless of the source image
      if (act === 'chat') to.set('n', String(Math.max(30, Math.min(3000, Number(to.get('n')) || 30))));
      if (act === 'media' && !to.has('page')) return media(req, res, `/live/media?${to}`, to.has('out'));
      const seen = String(req.headers['x-open'] ?? ''), gzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
      return pass(res, 'GET', `/live/${act}${to.size ? `?${to}` : ''}`, act === 'state' ? { view: (s) => ({ ...forPhone(s), ...(could(p) ? { terms: p.term ? 'on' : 'off' } : {}), ...(papers(p) ? { notes: true, docs: true, sheets: true, data: true, boards: true, slides: true, solids: true, designs: true } : {}), ...(p.line ? { apps: true } : { shell: bundle.version() }) }), phone: p.id, version: from.get('v') ?? '', gzip, ...(/^[\w,-]{1,4000}$/.test(seen) ? { open: seen } : {}) } : { gzip: gzip && !PICTURES.includes(act), picture: PICTURES.includes(act) });
    }
    if (raw) {
      if (!(Number(req.headers['content-length'] ?? NaN) <= PHONE_FILE)) return end(res, 413, { ok: false, error: 'too big' }, { Connection: 'close' });
      const from = new URLSearchParams(query), to = new URLSearchParams(); for (const k of ['name', 'type']) { const v = from.get(k); if (v !== null) to.set(k, v); }
      return pass(res, 'POST', `/live/upload?${to}`, { raw: req });
    }
    if (post && Object.hasOwn(POSTS, act)) {
      const b = await bodyOf(req, res, BIG.includes(act) ? 45e6 : 250000); if (!b || !still(p)) return;   // it may have been taken out while it sent
      const body = POSTS[act]!(b); return body ? pass(res, 'POST', `/live/${act}`, { body, ...(act === 'answer' ? { by: p } : {}) }) : off();
    }
    off();
  }
  // What comes over the line: requests as any other, on connections made here. There is no cookie and no origin to ask for: the seal says who it is, and only line.ts makes such a connection.
  const inside = createServer((req, res) => {
    const p = wires.get(req.socket); if (!p || !still(p)) { req.socket.destroy(); return; }
    void (async () => {
      const [path = '', query = ''] = (req.url ?? '').split(/\?(.*)/s), get = req.method === 'GET', type = req.headers['content-type'] ?? '';
      if (!/^\/[\w./-]*$/.test(path) || path.includes('..') || path.includes('//')) return no(req, res, 404, 'not found', phoneOf(p));
      if (!get && req.method !== 'POST') return no(req, res, 405, 'not found', phoneOf(p));
      if (!within(p.id, { calls: 1 })) return no(req, res, 429, 'Too fast', phoneOf(p));
      if (!get && !/^application\/json(;|$)/.test(type) && !(path === '/live/upload' && type === 'application/octet-stream')) return no(req, res, 403, 'wrong type', phoneOf(p));
      p.seen = now(); return asked(req, res, p, path, query);
    })().catch((e) => failed(req, res, e));
  });
  inside.requestTimeout = 0;
  const over = (b: { id: string; name: string }): Over => {
    const p: Phone = { id: b.id, name: b.name, hash: '', login: '', made: now(), seen: now(), line: true }, ends = new Set<Duplex>(); onLine.add(p);
    return {
      connect: () => { if (!onLine.has(p)) throw new Error('over'); const [here, there] = duplexPair(); wires.set(there, p); ends.add(there); there.on('close', () => { ends.delete(there); here.destroy(); }); here.on('close', () => there.destroy()); inside.emit('connection', there); return here; },
      shut: () => { onLine.delete(p); for (const r of busy.get(p.id) ?? []) if (wires.get(r.req.socket) === p) r.destroy(); for (const e of ends) e.destroy(); if (![...onLine].some((x) => x.id === p.id)) { busy.delete(p.id); boards.delete(p.id); rates.delete(p.id); } },
    };
  };

  // Everything the owner's phone may do with a shell. What is typed and shown is in no log and in no error.
  async function terminal(req: IncomingMessage, res: ServerResponse, p: Phone, query: string, off: () => void): Promise<void> {
    const not = (status: number, error: string) => end(res, status, { ok: false, error }), shut = () => no(req, res, 403, TURN_ON, phoneOf(p)), fast = () => no(req, res, 429, 'Too fast', phoneOf(p)), terms = o.terms!;
    if (!may(p)) return shut();
    if (!within(p.id, { calls: 1 })) return fast();
    if (req.method === 'GET') {
      const q = new URLSearchParams(query), space = q.get('space') ?? '', id = q.get('id') ?? ''; if ([...q].length !== 2 || !FIELD.space!(space) || !FIELD.id!(id)) return off();
      const early: string[] = []; let begun = false, over = false;
      const put = (t: string) => { if (!begun) { early.push(t); return; } res.write(t); if (res.writableLength > LIMITS.behind) res.destroy(); else if (over) res.end(); };   // a phone that does not keep up starts anew
      let watch: Watch; try { watch = await terms.watch(space, id, (m) => { over ||= m.code !== undefined; put(`data: ${JSON.stringify(m)}\n\n`); }); } catch (e) { return not(200, (e as Error).message.slice(0, 200)); }
      if (res.destroyed) { watch.stop(); return; }
      if (!may(p)) { watch.stop(); return shut(); }
      const line = { id, res, watch, at: now() }; hang(p.id); lines.set(p.id, line); noted(p, 'opened');
      const beat = setInterval(() => { if (!may(p) || !watch.may() || now() - line.at > LIMITS.silent) res.destroy(); else res.write(': here\n\n'); }, LIMITS.beat); beat.unref();
      res.on('close', () => { clearInterval(beat); watch.stop(); if (lines.get(p.id) === line) lines.delete(p.id); noted(p, 'closed'); });
      res.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" });
      begun = true; put(`: here\n\n${early.join('')}`); return;
    }
    const b = await bodyOf(req, res, LIMITS.body); if (!b) return;
    if (!may(p)) return shut();   // it may have been turned off while it sent
    const names = typeof b.op === 'string' && Object.hasOwn(TERM, b.op) ? TERM[b.op]! : null;
    if (!names || Object.keys(b).length !== names.length + 1 || !names.every((n) => Object.hasOwn(b, n) && FIELD[n]!(b[n]))) return off();
    if (!within(p.id, { bytes: b.op === 'in' ? Buffer.byteLength(b.d) : 0, made: b.op === 'new' ? 1 : 0 })) return fast();
    if (b.op === 'list' || b.op === 'new') {
      let data: unknown, error = ''; try { data = b.op === 'list' ? await terms.list(b.space) : await terms.make(b.space, () => may(p) && !res.destroyed, p.id); } catch (e) { error = (e as Error).message.slice(0, 200); }
      return !may(p) ? shut() : error ? not(200, error) : end(res, 200, { ok: true, data });
    }
    const line = lines.get(p.id); if (!line || line.id !== b.id) return not(200, 'Not open');   // only the shell this phone looks at
    if (!line.watch.may()) { hang(p.id); return not(200, 'Ended'); }
    line.at = now();
    if (b.op === 'in') line.watch.write(b.d); else if (b.op === 'size') line.watch.size(b.cols, b.rows); else line.watch.close();
    end(res, 200, { ok: true });
  }
  const cookie = (key: string) => `${COOKIE}=${key}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=34560000`;   // 400 days, the most a browser keeps; the book says when it is over
  async function pair(req: IncomingMessage, res: ServerResponse, login: string, guest = ''): Promise<void> {
    const b = await bodyOf(req, res, 1000); if (!b) return;
    res.on('finish', settle);
    const said = String(typeof b.code === 'string' ? b.code : '').toUpperCase().replace(/[^A-Z0-9]/g, ''), c = open();
    if (!c || !same(said, c.text)) { if (c && --c.left <= 0) code = null; return no(req, res, 403, 'Wrong or old code', loginOf(login)); }
    code = null;   // good once
    const key = randomBytes(32).toString('base64url'), kind = `${/iPhone|iPad|Android/.exec(req.headers['user-agent'] ?? '')?.[0] ?? 'Phone'}${guest ? ` by ${new URL(guest).hostname.split('.')[0]}` : ''}`, used = new Set(book.phones.map((p) => p.name));
    let called = kind; for (let n = 2; used.has(called); n++) called = `${kind} ${n}`;
    const p: Phone = { id: randomUUID(), name: called, hash: sha(key), login, made: now(), seen: now(), ...(guest ? { origin: guest } : {}) };
    if (guest) book.origins = [...book.origins.filter((d) => d !== guest), guest].slice(-20);
    book.phones.push(p); book.news.push(p.id); save(); note({ door: 'phone', event: 'paired', method: req.method, path: '/pair', who: phoneOf(p) }, true);
    if (guest) end(res, 200, { ok: true, key }); else end(res, 200, { ok: true }, { 'Set-Cookie': cookie(key) });
  }

  // It listens while somebody may come, and not a moment longer.
  let up: Promise<void> | null = null;
  const settle = () => {
    clearTimeout(late); tidy();
    if (o.fd === undefined && !book.phones.length && !open()) { up = null; server.close(); server.closeIdleConnections(); return; }
    if (code) { late = setTimeout(settle, Math.max(1000, code.until - now() + 50)); late.unref(); }
    void listen().catch(() => { /* said in the log; Add phone says it on the desk */ });
  };
  const listen = () => (up ??= new Promise<void>((done, fail) => {
    const bad = (e: Error) => { up = null; fail(new Error(o.fd === undefined ? `Port ${port} is taken` : 'No socket was given', { cause: e })); };
    const here = () => {
      server.off('error', bad); const at = server.address(); if (o.fd === undefined || (at && typeof at === 'object' && at.address === '127.0.0.1' && at.port === port)) { done(); return; }
      server.close(); up = null; fail(new Error(`The socket that was given is not 127.0.0.1:${port}`));
    };
    server.once('error', bad); if (o.fd === undefined) server.listen(port, '127.0.0.1', here); else server.listen({ fd: o.fd }, here);
  }));

  let served: { at: number; v: Promise<Serve> } | null = null;
  const serve = (fresh = false): Promise<Serve> => {
    if (o.name) return Promise.resolve('on');   // the owner turned it on there, and only they can turn it off
    if (!served || fresh || Date.now() - served.at > 10000) { const v = (async () => serveOf(JSON.parse((await ts(['serve', 'status', '--json'])).trim() || '{}'), await myName(), port))(); served = { at: Date.now(), v }; v.catch(() => { served = null; }); }
    return served.v;
  };
  // Only our own entry, on our own port; one of another program there is left alone. Never `reset`.
  const turn = async (on: boolean): Promise<void> => {
    if (o.name) throw new Error('Set up by hand on this machine');
    if (!await myName()) throw new Error('Tailscale does not run');
    const was = await serve(true); if (was === 'taken') throw new Error(`Tailscale serves something else on ${port}`);
    if (on === (was === 'on')) return;
    await ts(on ? ['serve', '--bg', '--yes', `--https=${port}`, `http://127.0.0.1:${port}`] : ['serve', `--https=${port}`, 'off']);
    if (await serve(true) !== (on ? 'on' : 'off')) throw new Error('Tailscale did not do it');
  };

  const shown = (p: Phone): Shown => ({ id: p.id, name: p.name, made: p.made, seen: p.seen, ...(could(p) ? { term: p.term === true } : {}) });
  return {
    over,
    wake: () => { settle(); if (up) void bundle.build(); },   // no phone and no code: no page is made
    listen,
    news: (): Shown[] => book.news.map((id) => shown(book.phones.find((p) => p.id === id)!)),
    phones: (): string[] => book.phones.map((p) => p.id),
    stop: () => { clearTimeout(late); up = null; server.close(); server.closeAllConnections(); },
    // The desk's own page, through its own door (/live/phone). The code goes out once, with the answer to add.
    async act(b: any): Promise<object> {
      let fresh: string | undefined;
      if (b?.op === 'add') {
        if (await serve(true) !== 'on') throw new Error('Turn it on first');
        await listen(); void bundle.build(); fresh = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''); code = { text: fresh, until: now() + CODE_MS, left: TRIES }; note({ door: 'phone', event: 'code-opened' }, true); settle();
      } else if (b?.op === 'shut') { code = null; settle(); }
      else if (b?.op === 'remove') { if (!book.phones.some((p) => p.id === b.id)) throw new Error('It is not here any more'); drop(b.id); settle(); }
      else if (b?.op === 'term') {   // terminals for one phone. Only this turns them on, and no call of the phone's door leads here
        const p = book.phones.find((x) => x.id === b.id); if (!p) throw new Error('It is not here any more');
        if (b.on === true) { if (!could(p)) throw new Error('Not for this phone'); p.term = true; } else { delete p.term; ended(p.id); }
        save();
      } else if (b?.op === 'seen') { book.news = book.news.filter((id) => id !== b.id); save(); }
      else if (b?.op === 'on' || b?.op === 'off') await turn(b.op === 'on');
      else if (b?.op !== 'list') throw new Error('unknown');
      let error = '', state: Serve | '' = ''; try { state = await serve(); } catch (e) { error = (e as Error).message; }
      tidy(); const c = open();
      return { phones: book.phones.map(shown), serve: state, ...(error ? { error } : {}), ...(name ? { url: `https://${name}:${port}/` } : {}), ...(c ? { until: c.until } : {}), ...(fresh ? { code: fresh } : {}) };
    },
  };
}
