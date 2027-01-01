// node --test desk/line.check.ts: the line from a browser's end (client/line-far.ts) to a stand-in desk, through the real phone's door, with a website between that is on nobody's side: it changes, repeats, drops, swaps and holds back packets, and offers keys of its own.
import assert from 'node:assert/strict';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { SIZES, bindOf, dice, hex, joined, newPair, newSelf, numberOf } from '../client/line-seal.ts';
import type { Self } from '../client/line-seal.ts';
import { kemPair, newSigner } from '../client/pq.ts';
import { Inbox, Line, shake } from '../client/line-wire.ts';
import { farOf } from '../client/line-far.ts';
import type { Keep, Sock, Where } from '../client/line-far.ts';
import type { Event } from './engine/server/record.ts';
import { GONE, LINE, PACKET, lineOut } from './line.ts';
import { phoneDoor } from './phone-door.ts';

const ID = '11111111-2222-4333-8444-555555555555', nap = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
const until = async (what: string, f: () => unknown, ms = 5000) => { for (const end = Date.now() + ms; Date.now() < end; await nap(5)) if (await f()) return; assert.fail(what); };
type Way = 'up' | 'down';   // up: to the computer
class End implements Sock { binaryType = ''; readyState = 0; bufferedAmount = 0; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null; sent: (d: any) => void; shut: () => void; constructor(sent: (d: any) => void, shut: () => void) { this.sent = sent; this.shut = shut; } send(d: any) { if (this.readyState === 1) this.sent(typeof d === 'string' ? d : new Uint8Array(d)); } close() { if (this.readyState < 3) { this.readyState = 3; this.shut(); } } open() { this.readyState = 1; this.onopen?.({}); } drop() { if (this.readyState < 3) { this.readyState = 3; this.onclose?.({}); } } }
const buf = (b: Uint8Array) => b.slice().buffer;

// The website. turn: what it does with a packet on its way: a list of what goes on instead.
function between() {
  let mac: End | null = null, n = 0; const browsers = new Map<number, End>(), seen: Uint8Array[] = [];
  const w = {
    turn: null as null | ((b: Uint8Array, way: Way, n: number) => Uint8Array[]), status: 200, seen, browsers, get mac() { return mac; }, dials: 0,
    up(k: number, b: Uint8Array, kind = PACKET) { const p = new Uint8Array(5 + b.length); p[0] = kind; new DataView(p.buffer).setUint32(1, k); p.set(b, 5); mac?.onmessage?.({ data: buf(p) }); },
    down(k: number, b: Uint8Array | string) { browsers.get(k)?.onmessage?.({ data: typeof b === 'string' ? b : buf(b) }); },
    dialMac: () => {
      w.dials++; const e: End = new End((d) => { if (typeof d === 'string') { e.onmessage?.({ data: 'pong' }); return; } const k = new DataView(d.buffer).getUint32(1), b = d.slice(5); if (d[0] === GONE) { w.down(k, 'gone'); return; } seen.push(b); for (const x of w.turn ? w.turn(b, 'down', k) : [b]) w.down(k, x); }, () => { if (mac === e) { mac = null; for (const k of browsers.keys()) w.down(k, 'away'); } });
      setTimeout(() => { mac = e; e.open(); for (const k of browsers.keys()) w.down(k, 'here'); }); return e as unknown as WebSocket;
    },
    dial: (): Sock => {
      const k = ++n, e: End = new End((d) => { if (typeof d === 'string') { e.onmessage?.({ data: 'pong' }); return; } seen.push(d); for (const x of w.turn ? w.turn(d, 'up', k) : [d]) w.up(k, x); }, () => { browsers.delete(k); w.up(k, new Uint8Array(), GONE); });
      setTimeout(() => { if (e.readyState) return; browsers.set(k, e); e.open(); w.down(k, mac ? 'here' : 'away'); }); return e;
    },
  };
  return w;
}
const keepOf = (): Keep & { pins: Map<string, Uint8Array> } => { let me: Promise<Self> | null = null; const pins = new Map<string, Uint8Array>(); return { pins, me: () => (me ??= newSelf()), key: async (m) => pins.get(m) ?? null, put: async (m, k) => { pins.set(m, k); } }; };

async function place() {
  const data = mkdtempSync(join(tmpdir(), 'line-')), notes: Event[] = [], asked: { method: string; url: string; headers: any; body: string }[] = [], held: (() => void)[] = []; let hold = false;
  const desk = createServer(async (q, r) => {
    const parts: Buffer[] = []; try { for await (const c of q) parts.push(c as Buffer); } catch { return; } const body = Buffer.concat(parts), url = q.url!; asked.push({ method: q.method!, url, headers: q.headers, body: body.length > 1000 ? `${body.length} bytes` : body.toString() });
    if (hold) { await new Promise<void>((go) => held.push(go)); }
    if (url.startsWith('/live/media')) { r.writeHead(200, { 'Content-Type': 'video/mp4' }); for (let i = 0; i < 40; i++) if (!r.write(Buffer.alloc(65536, i))) await new Promise<void>((go) => { const on = () => { r.off('drain', on); r.off('close', on); go(); }; r.on('drain', on); r.on('close', on); }); r.end(); return; }
    r.writeHead(200, { 'Content-Type': 'application/json' });
    r.end(url === '/live/state' ? JSON.stringify({ pid: 1, load: 5, secret: 'no', machines: [], projects: [{ id: 'p', title: 'Garden', key: 'secret' }], agents: [{ id: 'a', title: 'Plant list', asks: [] }] })
      : url === '/live/apps' ? JSON.stringify({ apps: [{ id: 'one', title: 'One', on: true, windows: [], rights: [{ right: 'files:x', words: 'Reads', on: true, place: '/Users/someone/secret' }] }, { id: 'two', title: 'Two', on: false, rights: [] }], trash: [{ dir: 'x' }], more: [] }) : '{"ok":true,"data":1}');
  });
  await new Promise<void>((r) => desk.listen(0, '127.0.0.1', r));
  // The website's side of the two signatures: it learns both keys from the first question, and looks at both on each.
  const signs: { url: string; ed: boolean; pq: boolean }[] = []; let its: { key: string; pq: string } | null = null;
  const right = (method: string, url: string, h: Record<string, any>, body: string) => { const what = Buffer.from([at(), method, url, h['bakery-time'], createHash('sha512').update(body).digest('hex')].join('\n')), ok = (key: object, sig: string, more = {}) => verify(null, what, { key: createPublicKey({ key, format: 'jwk' } as never), ...more } as never, Buffer.from(sig, 'base64url')); signs.push({ url, ed: ok({ kty: 'OKP', crv: 'Ed25519', x: its!.key }, h['bakery-sign']), pq: ok({ kty: 'AKP', alg: 'ML-DSA-87', pub: its!.pq }, h['bakery-sign-pq'], { context: Buffer.from('bakery website 2') }) }); };
  const at = () => `http://127.0.0.1:${(site.address() as AddressInfo).port}`, site = createServer(async (q, r) => { let body = ''; for await (const c of q) body += c; if (q.url === '/api/machine/ask') its = JSON.parse(body); right(q.method!, q.url!, q.headers, body); r.writeHead(net.status, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(q.url === '/api/machine/ask' ? { device: 'd'.repeat(64), code: 'ABCD-EFGH', seconds: 600 } : q.url === '/api/machine/wait' ? { id: ID } : { name: 'x', can: ['sync', 'anywhere'] })); });
  await new Promise<void>((r) => site.listen(0, '127.0.0.1', r));
  const net = between(), door = phoneDoor({ data, desk: (desk.address() as AddressInfo).port, port: 1, tailscale: async () => '{}', pass: () => ({ 'x-bakery-door': 'the-desks-key' }), docs: true, log: () => {}, note: (e) => { notes.push(e); }, own: { push: { get: async () => ({}), post: async () => ({}) } } });
  let t = 0; const line = lineOut({ data, site: `http://127.0.0.1:${(site.address() as AddressInfo).port}`, name: 'Night Shift', system: 'macOS', over: door.over, note: (e) => { notes.push(e); }, log: () => {}, now: () => Date.now() + t, wait: (ms) => Math.min(ms, 20), dial: (url, h) => { right('GET', new URL(url).pathname, Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v])), ''); return net.dialMac(); } });
  const far = (keep = keepOf(), more: { patience?: number } = {}) => { const saw: Where[] = []; let number = ''; const f = farOf({ machine: ID, name: 'Chrome on Mac', keep, dial: net.dial, wait: (ms) => Math.min(ms, 30), patience: 3000, ...more, where: (w, m) => { saw.push(w); number = m.number ?? number; } }); fars.push(f); return { f, keep, saw, get number() { return number; }, json: async (p: string, body?: object) => { const r = await f.ask(p, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); return { status: r.status, body: r.status === 204 ? null : await r.json() as any }; } }; };
  const fars: ReturnType<typeof farOf>[] = [];
  const on = async () => { await line.act({ op: 'join' }); await until('joined', () => line.view().state === 'here'); };
  const letIn = async (x = far()) => { await line.act({ op: 'open' }); x.f.start(); await until('a number', () => x.f.at === 'number'); await until('it is told', () => line.view().asks); await line.act({ op: 'number', number: x.number }); await until('taken', () => x.f.at === 'sure'); x.f.sure(true); await until('in', () => x.f.at === 'in'); return x; };
  return { data, notes, asked, signs, net, door, line, far, on, letIn, tick: (ms: number) => { t += ms; }, hold: () => { hold = true; return () => { hold = false; for (const f of held.splice(0)) f(); }; }, refused: (why: RegExp) => notes.filter((n) => n.event === 'refused' && why.test(n.why ?? '')).length,
    end: () => { for (const f of fars) f.stop(); line.stop(); door.stop(); desk.close(); desk.closeAllConnections(); site.close(); site.closeAllConnections(); rmSync(data, { recursive: true, force: true }); } };
}
const with_ = (f: (x: Awaited<ReturnType<typeof place>>) => Promise<void>) => async () => { const x = await place(); try { await f(x); } finally { x.end(); } };

test('off until it is turned on, joined by a code, a browser let in by the number, and then the list of the phone', with_(async (x) => {
  assert.deepEqual([x.line.view().on, x.line.view().state, x.net.dials], [false, 'off', 0]); x.line.wake(); await nap(30); assert.equal(x.net.dials, 0, 'nothing goes out');
  await assert.rejects(x.line.act({ op: 'on' }), /Join first/); await assert.rejects(x.line.act({ op: 'open' }), /Turn it on/); assert.equal((await x.line.act({ op: 'join' })).code, 'ABCD-EFGH'); await until('here', () => x.line.view().state === 'here');
  assert.equal(statSync(join(x.data, 'line.json')).mode & 0o777, 0o600); assert.ok(['/api/machine/ask', '/api/machine/wait', '/api/machine/bakery', '/api/machine/line'].every((u) => x.signs.some((s) => s.url === u))); assert.ok(x.signs.every((s) => s.ed && s.pq), 'each question has both signatures');
  const b = await x.letIn(); assert.match(b.number, /^\d{6}$/); assert.deepEqual(x.line.view().browsers.map((k) => [k.name, k.here]), [['Chrome on Mac', true]]); assert.ok(!JSON.stringify(x.line.view()).includes(b.number));
  const s = await b.json('/live/state'); assert.equal(s.status, 200); assert.deepEqual([s.body.agents[0].title, s.body.projects[0].title, s.body.secret, s.body.projects[0].key, s.body.apps, s.body.shell, s.body.terms], ['Plant list', 'Garden', undefined, undefined, true, undefined, undefined]);
  assert.deepEqual(await b.json('/live/send', { id: 'a', text: 'hello', own: true }), { status: 200, body: { ok: true, data: 1 } }); assert.deepEqual(JSON.parse(x.asked.at(-1)!.body), { id: 'a', text: 'hello' }); assert.equal(x.asked.at(-1)!.headers['x-bakery-door'], 'the-desks-key');
  await b.json('/live/answer', { id: 'a', ask: 'q', decision: 'allow' }); assert.match(x.asked.at(-1)!.headers['x-bakery-phone'], /^Chrome on Mac [0-9a-f]{8}$/, 'the record hears who pressed');
  const apps = await b.json('/live/apps'); delete apps.body.v; assert.deepEqual(apps.body, { apps: [{ id: 'one', title: 'One', on: true, windows: [], rights: [{ right: 'files:x', words: 'Reads', on: true }] }], trash: [], more: [] }); assert.equal((await b.json('/live/app/one/bakery.store', { op: 'get', key: 'k', by: 'baker' })).body.ok, true); assert.deepEqual(JSON.parse(x.asked.at(-1)!.body), { op: 'get', key: 'k' });
  // a file up and a film down, both larger than what may be on its way at once
  let far = 0; const up = await b.f.ask('/live/upload?name=a.bin&type=x', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: new Blob([new Uint8Array(1_500_000)]) }, (n) => { far = n; }); assert.equal(up.status, 200); assert.equal(far, 1_500_000); assert.equal(x.asked.at(-1)!.body, '1500000 bytes');
  const film = new Uint8Array(await (await b.f.ask('/live/media?id=a&path=x.mp4')).arrayBuffer()); assert.equal(film.length, 40 * 65536); assert.ok(film.every((v, i) => v === i >> 16));
  // what the website saw says nothing of it
  const all = Buffer.concat(x.net.seen).toString('latin1'); for (const w of ['Plant list', 'hello', '/live/', 'Chrome on Mac', b.number]) assert.ok(!all.includes(w), w);
  assert.deepEqual(x.notes.filter((n) => n.door === 'line').map((n) => n.event), ['code-opened', 'paired']); await x.line.act({ op: 'off' }); await until('away', () => b.f.at === 'away'); await assert.rejects(b.json('/live/state'), TypeError);
}));

test('what is not on the list is refused and written down: other calls, terminals, notices, files of the page, odd paths', with_(async (x) => {
  await x.on(); const b = await x.letIn(), n = x.asked.length;
  for (const p of ['/live/term?space=s&id=i', '/live/keys', '/live/phone', '/live/line', '/live/services', '/live/push', '/live/doors', '/', '/boot.ts', '/live/apps?x=1', '/live/first']) assert.equal((await b.json(p)).status, 404, p);
  for (const p of ['/live/term', '/live/phone', '/live/line', '/live/apps', '/live/push', '/live/doors', '/live/file', '/live/fence', '/live/run', '/live/app/one', '/live/app/one/x/y', '/pair', '/mcp']) assert.equal((await b.json(p, { op: 'list' })).status, 404, p);
  for (const p of ['/live/../live/keys', '//live/state', '/live/%73tate']) assert.equal((await b.f.ask(p)).status, 404, p);
  await assert.rejects(b.f.ask('http://127.0.0.1/live/state')); await assert.rejects(b.f.ask('/live/state\r\nX: y')); await assert.rejects(b.f.ask('/live/state', { method: 'DELETE' }));
  assert.equal((await b.f.ask('/live/send', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status, 403); assert.equal(x.asked.length, n, 'the desk heard none of it');
  const off = x.notes.filter((e) => e.why === 'not on the list'); assert.ok(off.length >= 20); assert.ok(off.every((e) => e.door === 'line' && /^Chrome on Mac /.test(e.who!)));
}));

test('the website changes, repeats, drops, swaps, holds back or adds a packet: nothing of it is believed, the line is made anew and goes on', with_(async (x) => {
  await x.on(); const b = await x.letIn(); let held: Uint8Array | null = null;
  const tricks: Record<string, (p: Uint8Array) => Uint8Array[]> = { changed: (p) => { const q = p.slice(); q[q.length >> 1]! ^= 1; return [q]; }, repeated: (p) => [p, p], 'left out': () => [], 'cut short': (p) => [p.slice(0, -1)], 'one of its own': (p) => [crypto.getRandomValues(new Uint8Array(60)), p], swapped: (p) => { if (!held) { held = p; return []; } const h = held; held = null; return [p, h]; } };
  for (const way of ['up', 'down'] as Way[]) for (const [name, trick] of Object.entries(tricks)) {
    held = null; await until('in', () => b.f.at === 'in'); const before = x.asked.filter((a) => a.url === '/live/send').length; let left = name === 'swapped' ? 2 : 1;
    x.net.turn = (p, w) => (w === way && left-- > 0 ? trick(p) : [p]);
    const said = await Promise.allSettled([b.json('/live/send', { id: 'a', text: 'one' }), b.json('/live/send', { id: 'a', text: 'two' }), b.json('/live/state')]); x.net.turn = null;
    assert.ok(said.some((r) => r.status === 'rejected'), `${way} ${name}: a call hears that it was cut off`); for (const r of said) if (r.status === 'rejected') assert.ok(r.reason instanceof TypeError);
    await until(`${way} ${name}: it is there again`, async () => (await b.json('/live/state').catch(() => null))?.status === 200); assert.ok(x.asked.filter((a) => a.url === '/live/send').length <= before + 2, 'nothing is sent twice');
  }
  assert.ok(x.refused(/did not open/) >= 5); assert.equal(x.line.view().browsers.length, 1);
}));

test('the website offers a key of its own: to a browser that knows the computer, to one that does not, and to the computer', with_(async (x) => {
  await x.on(); const b = await x.letIn(), evil = await newSelf(), n = x.asked.length;
  // a computer of its own in the place of the real one
  const all: Inbox[] = [], fake = (self = evil) => { const boxes = new Map<number, Inbox>(); x.net.turn = (p, way, k) => { if (way === 'down') return []; let i = boxes.get(k); if (!i) { boxes.set(k, i = new Inbox()); all.push(i); void (async () => {
    const box = i!, s = await shake(false, self, ID, box, (q) => x.net.down(k, q)), own = dice(); const l: Line = new Line(false, s, (q) => x.net.down(k, q), { over: () => {}, tell: (m) => { if (m.t === 'hi') void bindOf(s.hash, own).then((v) => l.tell(lie === 'at once' ? { t: 'in', name: 'Night Shift' } : { t: 'bind', v: hex(v) })); if (m.t === 'mine') void l.tell({ t: 'show', v: hex(lie === 'another part' ? dice() : own) }).then(() => nap(40)).then(() => l.tell({ t: 'in', name: 'Night Shift' })); } }); box.give((q) => l.got(q));
  })().catch(() => {}); } i.put(p); return []; }; };
  let lie = ''; fake(); b.f.start(); await until('it is seen', () => b.f.at === 'other'); await assert.rejects(b.json('/live/state')); await nap(80); assert.equal(b.f.at, 'other', 'and never passed over by itself');
  // It has got hold of one of the computer's two keys: that is still another computer. And one whose signature is not of the key it names shows no number, to either end.
  const { dh, pq } = JSON.parse(readFileSync(join(x.data, 'line.json'), 'utf8')).seal, real = { privateKey: await crypto.subtle.importKey('jwk', dh, { name: 'X25519' }, false, ['deriveBits']), open: [...b.keep.pins.values()][0]!.slice(0, 32) as Uint8Array<ArrayBuffer> };
  fake({ dh: real, sign: evil.sign }); b.f.start(); await until('one key of the two', () => b.saw.filter((w) => w === 'other').length === 2); fake({ dh: evil.dh, sign: { open: [...b.keep.pins.values()][0]!.slice(32) as Uint8Array<ArrayBuffer>, key: await crypto.subtle.importKey('jwk', pq, 'ML-DSA-87', false, ['sign']) } }); b.f.start(); await until('the other one of the two', () => b.saw.filter((w) => w === 'other').length === 3);
  fake({ dh: real, sign: { open: [...b.keep.pins.values()][0]!.slice(32) as Uint8Array<ArrayBuffer>, key: evil.sign.key } }); const seen = b.saw.length; b.f.start(); await nap(150); assert.ok(!b.saw.slice(seen).some((w) => w !== 'calling'), 'both names right and the signature wrong: no line');
  const liar = { dh: evil.dh, sign: { open: (await newSigner()).open, key: evil.sign.key } }, zero = x.far(); fake(liar); zero.f.start(); await nap(150); assert.deepEqual([...new Set(zero.saw)], ['calling']); assert.equal(zero.number, ''); zero.f.stop(); b.f.stop();
  x.net.turn = null; await x.line.act({ op: 'open' }); const forged = x.far({ ...keepOf(), me: async () => liar } as ReturnType<typeof keepOf>); forged.f.start(); await until('refused here', () => x.refused(/not its signature/)); assert.equal(x.line.view().asks, undefined); assert.ok(!forged.saw.includes('number')); forged.f.stop(); await x.line.act({ op: 'shut' }); fake();
  const fresh = x.far(); lie = 'at once'; fresh.f.start(); await nap(150); assert.ok(!fresh.saw.includes('in') && !fresh.saw.includes('sure'), 'no yes without a number'); fresh.f.stop();
  const two = x.far(); lie = 'another part'; two.f.start(); await until('it had bound itself', () => two.f.at === 'no'); assert.ok(!two.saw.includes('number'));
  // It says yes to a number that nobody typed in: the browser still waits for the person, who sees no yes at the computer.
  const three = x.far(); lie = ''; three.f.start(); await until('sure?', () => three.f.at === 'sure'); await assert.rejects(three.json('/live/state')); three.f.sure(false); assert.equal(three.f.at, 'no'); assert.equal(three.keep.pins.size, 0);
  // Two lines with itself in the middle: the number at the browser is not the one at the computer.
  x.net.turn = null; await x.line.act({ op: 'open' }); const victim = x.far(); fake(); victim.f.start(); await until('a number of the wrong line', () => victim.number); x.net.turn = null; const mine = x.far(); mine.f.start(); await until('the computer has the one of the website', () => x.line.view().asks); await until('its number', () => mine.number);
  if (victim.number !== mine.number) { await assert.rejects(x.line.act({ op: 'number', number: victim.number }), /Wrong number/); assert.notEqual(mine.f.at, 'in'); }
  for (const i of all) i.end(); assert.equal(x.line.view().browsers.length, 1); assert.equal(x.asked.length, n, 'no call was made by any of them'); assert.ok(x.refused(/Wrong number/));
}));

test('letting in: only while it is open, one at a time, three tries, soon, and never one that was not let in', with_(async (x) => {
  await x.on(); const a = x.far(); a.f.start(); await until('shut', () => a.f.at === 'shut'); await assert.rejects(a.json('/live/state')); assert.ok(x.refused(/Not let in/));
  await x.line.act({ op: 'open' }); a.f.start(); await until('a number', () => a.f.at === 'number'); const other = x.far(); other.f.start(); await until('busy', () => other.f.at === 'busy');
  const wrong = a.number === '000000' ? '000001' : '000000'; for (let i = 0; i < 2; i++) await assert.rejects(x.line.act({ op: 'number', number: wrong }), /^Error: Wrong number$/); await assert.rejects(x.line.act({ op: 'number', number: wrong }), /shut now/); await until('told', () => a.f.at === 'no'); await assert.rejects(x.line.act({ op: 'number', number: a.number }), /No browser asks/);
  await x.line.act({ op: 'open' }); a.f.start(); await until('a number', () => a.f.at === 'number'); await until('told here', () => x.line.view().asks); x.tick(LINE.open); await assert.rejects(x.line.act({ op: 'number', number: a.number }), /No browser asks/); assert.equal(x.line.view().until, undefined); x.tick(-LINE.open);
  // one that asks before it is let in
  const inbox = new Inbox(); let mine: End; mine = x.net.dial() as End; mine.onmessage = (e: any) => { if (typeof e.data !== 'string') inbox.put(new Uint8Array(e.data)); }; await until('up', () => mine.readyState === 1); await nap(10);
  const s = await shake(true, await newSelf(), ID, inbox, (p) => mine.send(p)); const l = new Line(true, s, (p) => mine.send(p), { over: () => {}, tell: () => {} }); inbox.give((p) => l.got(p)); void l.ask({ m: 'GET', p: '/live/state' }).head.catch(() => {}); await until('written down', () => x.refused(/did not open|not let in/));
  assert.equal(x.asked.length, 0); assert.equal(x.line.view().browsers.length, 0);
}));

test('a browser that is taken out is out at once, with what it had open, and can only ask to be let in anew', with_(async (x) => {
  await x.on(); const b = await x.letIn(), c = await x.letIn(); const go = x.hold(), hangs = b.json('/live/state'), stays = c.json('/live/state'); hangs.catch(() => {}); await until('both wait', () => x.asked.length === 2);
  const [first, second] = x.line.view().browsers; assert.equal(second!.name, 'Chrome on Mac 2'); await x.line.act({ op: 'remove', id: first!.id }); await assert.rejects(hangs, TypeError); go(); assert.equal((await stays).status, 200, 'the other goes on');
  await until('it is shut out', () => b.f.at === 'shut'); await assert.rejects(b.json('/live/state')); assert.equal(b.keep.pins.size, 1, 'it still knows which computer it was'); assert.ok(x.notes.some((e) => e.door === 'line' && e.event === 'removed')); assert.ok(!readFileSync(join(x.data, 'line.json'), 'utf8').includes(first!.id));
  await assert.rejects(x.line.act({ op: 'remove', id: first!.id }));
  x.tick(LINE.unseen + 1); assert.equal(x.line.view().browsers.length, 0, 'one that was away for sixty days goes by itself');
}));

test('the line breaks in the middle and comes back: a call hears it, nothing is sent again, the page goes on; and a computer that was taken off the website stops calling', with_(async (x) => {
  await x.on(); const b = await x.letIn(), go = x.hold(), sent = b.json('/live/send', { id: 'a', text: 'once' }); sent.catch(() => {}); await until('it is there', () => x.asked.length === 1);
  x.net.mac!.drop(); for (const k of x.net.browsers.keys()) x.net.down(k, 'away'); await assert.rejects(sent, TypeError); go(); await until('back', () => x.line.view().state === 'here' && b.f.at === 'in'); assert.equal((await b.json('/live/state')).status, 200); assert.equal(x.asked.filter((a) => a.url === '/live/send').length, 1);
  x.net.browsers.values().next().value!.drop(); const waits = b.json('/live/state'); assert.equal((await waits).status, 200, 'a question that comes meanwhile waits for it');
  x.net.status = 401; const n = x.net.dials; x.net.mac!.drop(); await until('out', () => x.line.view().state === 'out'); assert.match(x.line.view().error!, /does not know this computer/); await nap(60); assert.equal(x.net.dials, n);
}));

test('a flood and a huge packet: new lines, strangers, calls and bytes have an end, and who was let in goes on', with_(async (x) => {
  await x.on(); const b = await x.letIn(); const point = joined((await newPair()).open, (await kemPair()).open); assert.equal(point.length, SIZES[0]);
  for (let k = 100; k < 200; k++) x.net.up(k, point); await until('refused', () => x.refused(/too many lines/) > 50); assert.ok(x.net.browsers.size === 1);
  assert.equal((await b.json('/live/state')).status, 200, 'the one that is in did not feel it'); for (let k = 300; k < 400; k++) x.net.up(k, crypto.getRandomValues(new Uint8Array(500)));
  const many = await Promise.all(Array.from({ length: 40 }, () => b.json('/live/state'))); assert.ok(many.every((r) => r.status === 200)); const l = []; for (let i = 0; i < 9; i++) l.push(...await Promise.all(Array.from({ length: 40 }, () => b.json('/live/state')))); assert.ok(l.some((r) => r.status === 429)); assert.ok(x.refused(/Too fast/));
  const over = await Promise.allSettled(Array.from({ length: 80 }, () => b.json('/live/state'))); assert.ok(over.some((r) => r.status === 'rejected' && /Too many at once/.test(String(r.reason))));
  const dials = x.net.dials; x.tick(11000); x.net.up([...x.net.browsers.keys()][0]!, new Uint8Array(LINE.packet + 1)); await until('a packet larger than any ends the connection', () => x.net.dials > dials); await until('and it comes back', () => b.f.at === 'in');
}));

test('a browser with only the handshake of before hears nothing but the end, and line.json without both pairs of keys is none', with_(async (x) => {
  await x.on(); const e = x.net.dial() as End; let said: unknown[] = []; e.onmessage = (m: any) => said.push(m.data); await until('up', () => e.readyState === 1); await nap(10); said = []; e.send((await newPair()).open); await until('gone', () => said.includes('gone')); assert.deepEqual(said, ['gone']); assert.equal(x.line.view().browsers.length, 0);
  const book = JSON.parse(readFileSync(join(x.data, 'line.json'), 'utf8')); assert.ok(book.sign.ed.d && book.sign.pq.priv && book.seal.dh.d && book.seal.pq.priv); assert.notEqual(book.sign.pq.pub, book.seal.pq.pub, 'the one for the website is not the one for the line');
  const dir = mkdtempSync(join(tmpdir(), 'line-old-')); try { writeFileSync(join(dir, 'line.json'), JSON.stringify({ ...book, on: true, sign: book.sign.ed, seal: book.seal.dh })); const l = lineOut({ data: dir, site: 'http://127.0.0.1:1', name: 'x', system: 'macOS', over: () => assert.fail() }); assert.deepEqual([l.view().on, l.view().joined, l.view().browsers.length], [false, false, 0]); } finally { rmSync(dir, { recursive: true, force: true }); }
}));
