// The line: this computer calls the website, and a browser there that was let in here sees this Bakery. It opens no port: the one connection goes out, and the desk's own port and key stay here.
// The website is asked to bring the two together and is believed in nothing else. What goes over the line is sealed between the browser and this computer (client/line-seal.ts), and who a browser is, this file decides:
//   1. off until the owner turns it on here. SITE is where it calls; without one there is no line at all.
//   2. a new browser gets in only while the owner has the door for one open (MIN minutes), and by the number that browser shows, typed in here. No press lets one in that was not compared.
//   3. from then on by its two keys, X25519 and ML-DSA-87, as one. The book (line.json, 0600, in DATA, which no fence lets in) holds the public halves; Remove ends what it has open at once.
//   4. what it asks goes to the phone's door (phone-door.ts, over), through the one list that is there. Nothing here knows a call.
// The website sees when somebody talks to this computer, from where, and how much. It can keep the two apart. It cannot read, change or repeat, nor come in itself.
import { createHash, createPrivateKey, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { SIZES, WHO, bindOf, dice, hex, newSelf, numberOf, same } from '../client/line-seal.ts';
import type { Self } from '../client/line-seal.ts';
import { newSigner, signAs } from '../client/pq.ts';
import type { Signer } from '../client/pq.ts';
import type { Sock } from '../client/line-far.ts';
import { Inbox, LIMIT, Line, pacer, shake } from '../client/line-wire.ts';
import type { Stream } from '../client/line-wire.ts';
import { lineNet } from './line-net.ts';
import { phoneOf } from './engine/server/record.ts';
import type { SecurityRecord } from './engine/server/record.ts';
import type { Over } from './phone-door.ts';

const MIN = 60000, HOUR = 60 * MIN;
// lines: all that are open, and those of nobody known yet. shakes: new lines in ten seconds. old: a line this old is made anew, with new keys. unseen: a browser that was away so long is taken out. far: what may wait to go out.
export const LINE = { open: 5 * MIN, tries: 3, lines: 12, strangers: 3, shakes: 30, old: 12 * HOUR, unseen: 60 * 24 * HOUR, beat: 30000, far: 8e6, packet: 65536, name: 60 };
interface Known { id: string; name: string; key: string; made: number; seen: number }
const KEY = new RegExp(`^[0-9a-f]{${2 * WHO}}$`);   // both public halves of a browser, in hex
type Jwk = JsonWebKey & { pub?: string };
interface Book { on: boolean; id: string; name: string; sign: { ed: Jwk; pq: Jwk } | null; seal: { dh: Jwk; pq: Jwk } | null; browsers: Known[] }
export interface LineView { on: boolean; joined: boolean; state: 'off' | 'calling' | 'here' | 'out'; site: string; code?: string; until?: number; asks?: { name: string; at: number }; browsers: { id: string; name: string; made: number; seen: number; here: boolean }[]; error?: string }
interface Opts { data: string; site: string; name: string; system: string; over(b: { id: string; name: string }): Over; note?: SecurityRecord['note']; log?(l: string): void; now?(): number; wait?(ms: number): number; dial?(url: string, headers: Record<string, string>): Sock }   // wait, dial: a check waits less, and stands between

// The packets between here and the website: a kind, the number of the browser's line, and what is sealed. The website writes the number; nothing is believed of it but which packets belong together.
export const PACKET = 0, GONE = 1;
const packed = (kind: number, n: number, b: Uint8Array = new Uint8Array()): Uint8Array => { const p = new Uint8Array(5 + b.length); p[0] = kind; new DataView(p.buffer).setUint32(1, n); p.set(b, 5); return p; };
// What a browser may send along, and what it hears back. The rest of a request is made here.
const SENT = ['content-type', 'content-length', 'range', 'if-range', 'x-open'], HEARD = ['content-type', 'content-length', 'content-range', 'content-encoding', 'content-disposition', 'accept-ranges', 'etag', 'x-pages'];
const plain = (v: unknown, most: number): string => (typeof v === 'string' ? v.replace(/[^\w .,()-]/g, '').trim().slice(0, most) : '');

// Where the website is: https, or this machine itself for a trial. Anything else is none.
export const siteOf = (v = ''): string => (/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v) || /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(v) ? v : '');

interface Talk { n: number; inbox: Inbox; line: Line | null; who: Known | null; way: Over | null; made: number; late: ReturnType<typeof setTimeout> }
export function lineOut(o: Opts) {
  const now = o.now ?? Date.now, log = o.log ?? ((l) => console.error(l)), note: SecurityRecord['note'] = o.note ?? (() => { /* no record */ }), wait = o.wait ?? ((ms) => ms), file = join(o.data, 'line.json');
  let book: Book = { on: false, id: '', name: '', sign: null, seal: null, browsers: [] }, broken = false;
  try {
    const b = JSON.parse(readFileSync(file, 'utf8'));
    if (b.sign?.ed && b.sign.pq && b.seal?.dh && b.seal.pq) book = { on: b.on === true, id: /^[0-9a-f-]{36}$/.test(b.id) ? b.id : '', name: plain(b.name, 40), sign: b.sign, seal: b.seal, browsers: b.browsers.filter((x: any) => typeof x?.id === 'string' && typeof x.name === 'string' && KEY.test(x.key) && x.made > 0 && x.seen > 0) };
  } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') { broken = true; log('line: line.json is not readable, so it stays off'); } }
  let saved = 0;
  const save = () => { mkdirSync(o.data, { recursive: true, mode: 0o700 }); writeFileSync(file + '.new', JSON.stringify(book), { mode: 0o600 }); renameSync(file + '.new', file); saved = now(); };

  // ---- the keys: two to sign what the website is asked, two for the seal. Neither pair says anything of the other. In each, one is of today and one holds against a quantum computer.
  let me: Promise<Self> | null = null, site: Promise<Signer> | null = null; const net = lineNet(), PQ = { name: 'ML-DSA-87' };
  const un = (x = '') => new Uint8Array(Buffer.from(x, 'base64url')), jwk = (k: unknown) => crypto.subtle.exportKey('jwk', k as CryptoKey) as Promise<Jwk>, signer = async (j: Jwk): Promise<Signer> => ({ open: un(j.pub), key: await crypto.subtle.importKey('jwk', j as never, PQ, false, ['sign']) });
  const keys = (): Promise<Self> => (me ??= (async () => {
    if (!book.sign || !book.seal) { const k = await newSelf(true); book.sign = { ed: generateKeyPairSync('ed25519').privateKey.export({ format: 'jwk' }), pq: await jwk((await newSigner(true)).key) }; book.seal = { dh: await jwk(k.dh.privateKey), pq: await jwk(k.sign.key) }; save(); }
    const { dh, pq } = book.seal; site = signer(book.sign.pq); await site;
    return { dh: { privateKey: await crypto.subtle.importKey('jwk', dh as never, { name: 'X25519' }, false, ['deriveBits']), open: un(dh.x) }, sign: await signer(pq) };
  })());
  // Both signatures are over the same words, and the website wants both.
  const signed = async (method: string, path: string, text = ''): Promise<Record<string, string>> => {
    await keys(); const time = now(), what = Buffer.from([o.site, method, path, time, createHash('sha512').update(text).digest('hex')].join('\n'));
    return { 'Bakery-Time': String(time), 'Bakery-Machine': book.id, 'Bakery-Sign': sign(null, what, createPrivateKey({ key: book.sign!.ed, format: 'jwk' })).toString('base64url'), 'Bakery-Sign-PQ': Buffer.from(await signAs(await site!, 'bakery website 2', what)).toString('base64url') };
  };
  const say = async (method: string, path: string, body?: object): Promise<{ status: number; body: any }> => { const text = body ? JSON.stringify(body) : ''; return net.ask(o.site + path, method, { 'Content-Type': 'application/json', ...await signed(method, path, text) }, text); };

  // ---- joining: the website gives a code, it is shown here, and the owner types it there
  let join_: { code: string; until: number; device: string } | null = null, asking: ReturnType<typeof setTimeout> | undefined, error = '';
  const ask = async (): Promise<void> => {
    const j = join_; if (!j) return;
    try {
      const r = await say('POST', '/api/machine/wait', { device: j.device }); if (join_ !== j) return;
      if (r.status === 410 || now() >= j.until) { join_ = null; error = 'The code is too old'; return; }
      if (r.status === 200 && /^[0-9a-f-]{36}$/.test(r.body.id)) { join_ = null; book.id = r.body.id; book.on = true; save(); void call(); return; }
    } catch { /* it asks again */ }
    asking = setTimeout(() => void ask(), wait(5000)); asking.unref();
  };

  // ---- letting one in
  let door: { until: number; left: number } | null = null, asks: { t: Talk; name: string; at: number; number: string; key: string } | null = null;
  const open = () => { if (door && now() >= door.until) { door = null; if (asks) turned(asks.t, 'late'); } return door; };
  const turned = (t: Talk, why: string) => { if (asks?.t === t) asks = null; void t.line?.tell({ t: 'no', why }).then(() => { setTimeout(() => close(t), 200).unref(); }); };

  // ---- one browser's line
  const talks = new Map<number, Talk>(), pace = pacer(); let ws: Sock | null = null, state: LineView['state'] = 'off', shakes: number[] = [];
  const out = async (kind: number, n: number, b?: Uint8Array): Promise<void> => {
    const s = ws; if (!s || s.readyState !== 1) throw new Error('no line');
    if (b) await pace(b.length); while (s.bufferedAmount > LINE.far && s.readyState === 1) await new Promise((r) => { setTimeout(r, 20); });
    if (s.readyState === 1) s.send(packed(kind, n, b) as Uint8Array<ArrayBuffer>);
  };
  const close = (t: Talk, tell = true) => { if (talks.get(t.n) !== t) return; talks.delete(t.n); clearTimeout(t.late); t.inbox.end(); t.line?.end('over'); t.way?.shut(); if (asks?.t === t) asks = null; if (tell) void out(GONE, t.n).catch(() => { /* it is cut already */ }); };
  const refuse = (t: Talk, why: string, who = '') => { note({ door: 'line', event: 'refused', why, who }); close(t); };
  const letIn = (t: Talk, k: Known) => {
    t.who = k; t.way = o.over(k); k.seen = now(); if (now() - saved > 10 * MIN) save(); clearTimeout(t.late);
    t.late = setTimeout(() => close(t), LINE.old); t.late.unref(); void t.line!.tell({ t: 'in', name: book.name });
  };
  async function talk(n: number): Promise<void> {
    const t: Talk = { n, inbox: new Inbox(), line: null, who: null, way: null, made: now(), late: setTimeout(() => close(t), LIMIT.handsMs) }; t.late.unref();
    talks.set(n, t); shakes = [...shakes.filter((x) => now() - x < 10000), now()];
    if (shakes.length > LINE.shakes || talks.size > LINE.lines || [...talks.values()].filter((x) => !x.who).length > LINE.strangers) { refuse(t, 'too many lines'); return; }
    try {
      const sealed = await shake(false, await keys(), book.id, t.inbox, (b) => out(PACKET, n, b)); if (talks.get(n) !== t) return;
      const key = hex(sealed.them); let mine: Uint8Array<ArrayBuffer> | null = null, name = '';
      t.line = new Line(false, sealed, (b) => out(PACKET, n, b), {
        over: (why) => { if (why !== 'over' && !why.startsWith('could not send')) note({ door: 'line', event: 'refused', why, who: t.who ? phoneOf(t.who) : '' }); close(t); },
        asked: (s, head) => { if (!t.way || !t.who) throw new Error('not let in'); void serve(t, s, head).catch((e) => s.stop((e as Error).message)); },
        tell: (m) => {
          if (t.who) return;   // it is in: there is nothing more to say
          if (m.t === 'hi' && !mine && !name) {
            const k = book.browsers.find((x) => same(Buffer.from(x.key), Buffer.from(key))); name = plain(m.name, LINE.name) || 'Browser';
            if (k && m.known === true) { letIn(t, k); return; }
            // It is new, or it does not know this computer any more. Only one at a time, and only while the owner waits for one.
            if (!open()) { note({ door: 'line', event: 'refused', why: 'Not let in', who: name }); turned(t, 'shut'); return; }
            if (asks) { note({ door: 'line', event: 'refused', why: 'Another browser asks', who: name }); turned(t, 'busy'); return; }
            asks = { t, name, at: now(), number: '', key }; clearTimeout(t.late); t.late = setTimeout(() => close(t), LINE.open); t.late.unref();
            mine = dice(); void bindOf(sealed.hash, mine).then((v) => t.line!.tell({ t: 'bind', v: hex(v) })); return;
          }
          if (m.t === 'mine' && mine && asks?.t === t && !asks.number && /^[0-9a-f]{64}$/.test(m.v)) { const a = asks, own = mine; void numberOf(sealed.hash, Buffer.from(m.v, 'hex'), own).then((x) => { a.number = x; return t.line!.tell({ t: 'show', v: hex(own) }); }); return; }
          throw new Error('out of its turn');
        },
      });
      t.inbox.give((p) => t.line!.got(p));
    } catch (e) { if (talks.get(n) === t) refuse(t, `no handshake: ${(e as Error).message.slice(0, 60)}`); }
  }
  // One call: a request of this program to the phone's door, on a connection that is known there as this browser's.
  async function serve(t: Talk, s: Stream, head: any): Promise<void> {
    const method = head.m === 'POST' ? 'POST' : head.m === 'GET' ? 'GET' : '', path = String(head.p ?? ''); if (!method || path.length > 8000 || !/^\/[\x21-\x7e]*$/.test(path)) { s.stop('bad request'); return; }
    const headers: Record<string, string> = { Host: 'line', 'Accept-Encoding': 'gzip' };
    for (const k of SENT) { const v = head.h?.[k]; if (typeof v === 'string' && v.length < 5000 && /^[\x20-\x7e]*$/.test(v)) headers[k] = v; }
    const size = headers['content-length'], long = size === undefined ? NaN : Number(size); if (size !== undefined && !/^\d{1,15}$/.test(size)) { s.stop('bad request'); return; }
    if (method === 'GET') delete headers['content-length'];
    const end = t.way!.connect(), r = request({ createConnection: () => end as never, method, path, headers });   // no agent is named: with `agent: false` Node opens a connection of its own, to port 80
    s.gone = () => { r.destroy(); end.destroy(); };
    r.on('error', (e) => s.stop(e.message)); end.on('error', () => { /* r says it */ });
    r.on('response', (m) => { void (async () => {
      s.say({ s: m.statusCode, h: Object.fromEntries(HEARD.flatMap((k) => { const v = m.headers[k]; return typeof v === 'string' ? [[k, v]] : []; })) });
      for await (const c of m) await s.write(c as Buffer);
      if (!m.complete) throw new Error('cut off'); s.end();
    })().catch((e) => s.stop((e as Error).message)).finally(() => end.destroy()); });
    let sent = 0;
    for (;;) {
      const p = await s.take(); if (!p) break;
      sent += p.length; if (method === 'GET' || sent > long) { s.stop('bad size'); return; }   // never more than was said: the rest would be read as another request
      if (!r.write(p)) await new Promise<void>((go) => { const on = () => { r.off('drain', on); r.off('close', on); go(); }; r.on('drain', on); r.on('close', on); });
    }
    if (method === 'POST' && size !== undefined && sent !== long) { s.stop('bad size'); return; }
    r.end();
  }

  // ---- the one connection out. It is made again when it breaks, at first soon and then less often, never all computers at one moment.
  let again: ReturnType<typeof setTimeout> | undefined, tries = 0, beat: ReturnType<typeof setInterval> | undefined;
  const hang = () => { clearTimeout(again); clearInterval(beat); const s = ws; ws = null; for (const t of [...talks.values()]) close(t, false); if (s) { s.onclose = s.onerror = s.onmessage = s.onopen = null; try { s.close(); } catch { /* it never opened */ } } };
  const later = () => { clearTimeout(again); if (!book.on || state === 'out') return; again = setTimeout(() => void call(), wait(Math.min(5 * MIN, 1000 * 2 ** Math.min(tries++, 9)) * (0.5 + Math.random() / 2))); again.unref(); };
  async function call(): Promise<void> {
    hang(); if (!book.on || !book.id || !o.site || broken) { state = 'off'; return; }
    state = 'calling';
    try {
      const r = await say('GET', '/api/machine/bakery'); if (!book.on) return;   // a socket that is refused does not say why: this does
      if (r.status === 401) { state = 'out'; error = 'The website does not know this computer any more'; return; }
      if (r.status !== 200) throw new Error(`the website says ${r.status}`);
      if (!r.body.can?.includes('anywhere')) { state = 'out'; error = 'Not switched on at the website'; return; }
      error = '';
    } catch (e) { log(`line: ${(e as Error).message.slice(0, 100)}`); later(); return; }
    const heads = await signed('GET', '/api/machine/line'); if (ws || !book.on) return;
    const s = ws = (o.dial ?? net.dial)(`${o.site.replace(/^http/, 'ws')}/api/machine/line`, heads); s.binaryType = 'arraybuffer';
    let heard = now(); const over = () => { if (ws !== s) return; hang(); state = book.on ? 'calling' : 'off'; later(); };
    s.onopen = () => { s.send('ping'); state = 'here'; heard = now(); const since = now(); setTimeout(() => { if (ws === s && now() - since >= 30000) tries = 0; }, 30000).unref(); };
    s.onclose = s.onerror = over;
    beat = setInterval(() => { if (now() - heard > 2.5 * LINE.beat) { over(); return; } if (s.readyState === 1) s.send('ping'); }, LINE.beat); beat.unref();   // answered by the host without waking anything. One that gets no answer is gone: this computer slept, or the network changed
    s.onmessage = (e: { data: unknown }) => {
      heard = now(); if (typeof e.data === 'string') return;
      const p = new Uint8Array(e.data as ArrayBuffer); if (p.length < 5 || p.length > LINE.packet + 5) { over(); return; }
      const n = new DataView(p.buffer).getUint32(1), t = talks.get(n);
      if (p[0] === GONE) { if (t) close(t, false); return; }
      if (p[0] !== PACKET) return;
      if (t) t.inbox.put(p.subarray(5)); else if (p.length !== 5 + SIZES[0]) void out(GONE, n).catch(() => { /* cut */ }); else { void talk(n); talks.get(n)?.inbox.put(p.subarray(5)); }   // the first of a line has one size. Anything else belongs to one that is over
    };
  }
  const drop = (id: string, why = '') => { const k = book.browsers.find((x) => x.id === id); if (!k) throw new Error('It is not here any more'); book.browsers = book.browsers.filter((x) => x !== k); save(); for (const t of [...talks.values()]) if (t.who?.id === id) close(t); note({ door: 'line', event: 'removed', why, who: phoneOf(k) }, true); };
  const tidy = () => { for (const k of [...book.browsers]) if (now() - k.seen > LINE.unseen) drop(k.id, 'not seen for 60 days'); };
  const view = (): LineView => {
    tidy(); open();
    return { on: book.on, joined: !!book.id, state: book.on ? state : 'off', site: o.site, ...(join_ ? { code: join_.code, until: join_.until } : door ? { until: door.until } : {}), ...(asks?.number ? { asks: { name: asks.name, at: asks.at } } : {}),
      browsers: book.browsers.map(({ id, name, made, seen }) => ({ id, name, made, seen, here: [...talks.values()].some((t) => t.who?.id === id) })), ...(error || broken ? { error: broken ? 'line.json is not readable' : error } : {}) };
  };
  return {
    wake: () => { if (book.on) void call(); },
    stop: () => { clearTimeout(asking); join_ = null; hang(); net.stop(); state = 'off'; },
    view,
    // What the owner presses in the desk's own page, by its own door (/live/line). No call of the line leads here.
    async act(b: any): Promise<LineView> {
      if (!o.site) throw new Error('No website is set'); if (broken) throw new Error('line.json is not readable');
      const op = b?.op; if (op !== 'list') error = '';
      if (op === 'join') {
        await keys(); const r = await say('POST', '/api/machine/ask', { name: o.name, system: o.system, key: book.sign!.ed.x, pq: book.sign!.pq.pub }).catch(() => { throw new Error('The website does not answer'); });
        if (r.status !== 200) throw new Error(r.status === 429 ? 'Too often. Try again later' : 'The website did not take it');
        clearTimeout(asking); join_ = { code: String(r.body.code).slice(0, 12), device: String(r.body.device), until: now() + Math.min(HOUR, Number(r.body.seconds) * 1000 || 0) }; asking = setTimeout(() => void ask(), wait(5000)); asking.unref();
      } else if (op === 'on') { if (!book.id) throw new Error('Join first'); book.on = true; book.name = plain(o.name, 40); save(); tries = 0; void call(); }
      else if (op === 'off') { book.on = false; clearTimeout(asking); join_ = null; door = null; save(); hang(); state = 'off'; }
      else if (op === 'open') { if (!book.on || state !== 'here') throw new Error('Turn it on first'); if (asks) turned(asks.t, 'late'); door = { until: now() + LINE.open, left: LINE.tries }; note({ door: 'line', event: 'code-opened' }, true); }
      else if (op === 'shut') { clearTimeout(asking); join_ = null; door = null; if (asks) turned(asks.t, 'shut'); }
      else if (op === 'number') {
        const a = open() && asks; if (!a || !a.number) throw new Error('No browser asks');
        const said = String(b.number ?? '').replace(/\D/g, '');
        if (!same(Buffer.from(said), Buffer.from(a.number))) {
          note({ door: 'line', event: 'refused', why: 'Wrong number', who: a.name }); if (--door!.left <= 0) { door = null; turned(a.t, 'number'); throw new Error('Wrong number. It is shut now'); }
          throw new Error('Wrong number');
        }
        door = null; asks = null; const was = book.browsers.find((x) => x.key === a.key), used = new Set(book.browsers.filter((x) => x !== was).map((x) => x.name)); let name = a.name; for (let n = 2; used.has(name); n++) name = `${a.name} ${n}`;
        const k: Known = { id: was?.id ?? randomUUID(), name, key: a.key, made: now(), seen: now() }; book.browsers = [...book.browsers.filter((x) => x !== was), k]; save(); note({ door: 'line', event: 'paired', who: phoneOf(k) }, true); letIn(a.t, k);
      } else if (op === 'remove') drop(String(b.id));
      else if (op === 'forget') { book = { on: false, id: '', name: '', sign: null, seal: null, browsers: [] }; me = null; clearTimeout(asking); join_ = null; door = null; hang(); state = 'off'; save(); }
      else if (op !== 'list') throw new Error('unknown');
      return view();
    },
  };
}
