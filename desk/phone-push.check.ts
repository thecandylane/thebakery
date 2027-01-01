// node --test desk/phone-push.check.ts: the seal against the worked example of its standard, and when a phone hears something. Apple is a stand-in here; nothing leaves this Mac.
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import { macUse } from './at-mac.ts';
import type { Use } from './at-mac.ts';
import { phonePush, seal, subOf } from './phone-push.ts';

const un = (s: string) => Buffer.from(s, 'base64url');
test('sealed as RFC 8291, section 5, says', () => {
  const got = seal('When I grow up, I want to be a watermelon', { endpoint: '', auth: 'BTBZMqHH6r4Tts7J_aSIgg', p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4' }, un('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), un('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.equal(got.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

// a phone: it opens what it gets
const phone = (path = 'x') => {
  const k = createECDH('prime256v1'), pub = k.generateKeys(), auth = Buffer.alloc(16, 7);
  const sub = { endpoint: `https://web.push.apple.com/${path}`, keys: { p256dh: pub.toString('base64url'), auth: auth.toString('base64url') } };
  const open = (m: Buffer) => { const salt = m.subarray(0, 16), from = m.subarray(21, 86), ikm = Buffer.from(hkdfSync('sha256', k.computeSecret(from), auth, Buffer.concat([Buffer.from('WebPush: info\0'), pub, from]), 32)), h = (i: string, n: number) => Buffer.from(hkdfSync('sha256', ikm, salt, i, n)), d = createDecipheriv('aes-128-gcm', h('Content-Encoding: aes128gcm\0', 16), h('Content-Encoding: nonce\0', 12)); d.setAuthTag(m.subarray(-16)); return Buffer.concat([d.update(m.subarray(86, -16)), d.final()]).toString().replace(/\x02$/, ''); };
  return { sub, open };
};
const chat = (id: string, o: object = {}) => ({ id, title: `secret title ${id}`, asks: [] as { id: string }[], ...o }), ended = (at: string) => ({ attention: { reason: 'finished', at } });
function place() {
  const data = mkdtempSync(join(tmpdir(), 'push-')), sent: { url: string; headers: any; body: Buffer }[] = [], logs: string[] = []; let t = Date.UTC(2026, 11, 23), agents: any[] = [], status = 201, known = ['p1', 'p2'], there: number | undefined, use: (() => Promise<Use | null>) | undefined, looks = 0;
  const make = () => phonePush({ data, phones: () => known, now: () => t, log: (l) => logs.push(l), state: async () => ({ agents, there }), ...(use ? { use: () => { looks++; return use!(); } } : {}), fetch: (async (url: string, i: any) => { sent.push({ url, headers: i.headers, body: Buffer.from(i.body) }); if (status === 0) throw new TypeError(`no way to ${url}`); return new Response(null, { status }); }) as unknown as typeof fetch });
  return { data, sent, logs, make, set: (l: any[]) => { agents = l; }, later: (ms: number) => { t += ms; }, knows: (l: string[]) => { known = l; }, says: (n: number) => { status = n; }, hears: (at?: number) => { there = at; }, uses: (f: () => Promise<Use | null>) => { use = f; }, looks: () => looks, now: () => t, end: () => rmSync(data, { recursive: true, force: true }) };
}

test('a phone hears that a chat needs its owner or is done, once, and no word of it', async () => {
  const x = place(), p = phone(), push = x.make();
  try {
    x.set([chat('a', { asks: [{ id: 'q0' }] })]); await push.tick(); assert.equal(x.sent.length, 0, 'nobody switched it on');
    assert.equal((await push.own.get!('p1') as any).on, false); assert.deepEqual(await push.own.post!('p1', { op: 'on', sub: p.sub }), { on: true }); const key = (await push.own.get!('p1') as any).key;
    await push.tick(); assert.equal(x.sent.length, 0, 'what waited before is old');
    x.set([chat('a', { asks: [{ id: 'q0' }, { id: 'q1' }] })]); await push.tick(); await push.tick(); assert.equal(x.sent.length, 1);
    const m = x.sent[0]!; assert.equal(p.open(m.body), '{"t":"needs","n":2}'); assert.equal(m.url, p.sub.endpoint); assert.deepEqual([m.headers.TTL, m.headers.Topic, m.headers['Content-Encoding']], ['3600', 'needs', 'aes128gcm']); assert.ok(!JSON.stringify([m.url, m.headers]).includes('secret'));
    const [, head, body, sig, k] = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(m.headers.Authorization)!, says = JSON.parse(un(body!).toString()); assert.equal(k, key); assert.deepEqual(JSON.parse(un(head!).toString()), { typ: 'JWT', alg: 'ES256' });
    assert.equal(says.aud, 'https://web.push.apple.com'); assert.ok(says.exp > x.now() / 1000 && says.exp <= x.now() / 1000 + 86400); const raw = un(k!), pub = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
    assert.ok(verify('sha256', Buffer.from(`${head}.${body}`), { key: pub, dsaEncoding: 'ieee-p1363' }, un(sig!)));
    x.set([chat('a', ended('1')), chat('b', { ...ended('1'), lead: 'a' }), chat('c', { ...ended('1'), run: 'r' })]); await push.tick(); assert.equal(p.open(x.sent[1]!.body), '{"t":"done","n":0}');
    x.set([chat('b', { ...ended('2'), lead: 'a' }), chat('c', { ...ended('2'), run: 'r' }), chat('d', { ...ended('2'), working: true })]); await push.tick(); assert.equal(x.sent.length, 2, 'a helper, a workflow\'s chat, and one that goes on again say nothing');
    x.set([]); await push.tick(); x.set([chat('a', ended('1'))]); await push.tick(); assert.equal(x.sent.length, 2, 'a machine that was away does not tell it again');
  } finally { x.end(); }
});

test('it is quiet while the owner is at the desk, and tells later what still waits', async () => {
  const x = place(), p = phone(), push = x.make();
  try {
    await push.own.post!('p1', { op: 'on', sub: p.sub }); await push.tick(); push.front(true); x.set([chat('a', { asks: [{ id: 'q' }] }), chat('b', ended('1'))]); await push.tick(); x.later(119000); await push.tick(); assert.equal(x.sent.length, 0);
    x.set([chat('a', { asks: [{ id: 'q' }] })]); x.later(2000); await push.tick(); assert.equal(x.sent.length, 1, 'two minutes after the last press');
    push.front(true); x.set([chat('a', { asks: [{ id: 'q2' }] })]); await push.tick(); assert.equal(x.sent.length, 1); push.front(false); await push.tick(); assert.equal(x.sent.length, 2, 'at once when the page is left');
  } finally { x.end(); }
});

test('use of any app of this Mac keeps it quiet; what still waits two minutes later rings', async () => {
  const x = place(), p = phone(); let last = x.now(), locked = false, how: 'says' | 'null' | 'fails' = 'says';
  x.uses(async () => { if (how === 'fails') throw new Error('no ioreg'); return how === 'null' ? null : { idle: x.now() - last, locked }; });
  const push = x.make(), ask = (id: string) => x.set([chat('a', { asks: [{ id }] })]);
  try {
    await push.own.post!('p1', { op: 'on', sub: p.sub }); await push.tick(); for (let i = 0; i < 5; i++) await push.tick(); assert.equal(x.looks(), 0, 'macOS is not asked while nothing would ring');
    ask('q'); await push.tick(); x.later(119000); await push.tick(); assert.equal(x.sent.length, 0); assert.equal(await push.there(), true);
    x.later(2000); await push.tick(); assert.equal(x.sent.length, 1, 'two minutes after the last key'); assert.equal(await push.there(), false); const n = x.looks(); await push.tick(); assert.equal(x.looks(), n);
    last = x.now(); locked = true; ask('q2'); await push.tick(); assert.equal(x.sent.length, 2, 'a locked screen is away'); locked = false;
    for (const no of ['null', 'fails'] as const) {
      how = no; const was = x.sent.length; ask(`${no}1`); await push.tick(); assert.equal(x.sent.length, was + 1, `${no}: nobody was at the page, so it rings`);
      push.front(true); ask(`${no}2`); await push.tick(); assert.equal(x.sent.length, was + 1, `${no}: the page's word stands`); x.later(121000); await push.tick(); assert.equal(x.sent.length, was + 2);
    }
  } finally { x.end(); }
});

test('what macOS says: the time and the lock, and nothing when it fails', async () => {
  const says = (hid: string | null, root: string | null) => macUse(async (a) => { const t = a.includes('IOHIDSystem') ? hid : root; if (t === null) throw new Error('no ioreg'); return t; }), idle = '      "HIDIdleTime" = 90000000000\n', yes = '      "IOConsoleLocked" = Yes\n';
  assert.deepEqual(await says(idle, yes), { idle: 90000, locked: true }); assert.deepEqual(await says(idle, '      "IOConsoleLocked" = No\n'), { idle: 90000, locked: false }); assert.deepEqual(await says(idle, null), { idle: 90000, locked: false });
  for (const bad of [null, '', '      "HIDIdleTime" = \n']) assert.equal(await says(bad, yes), null);
});
test('this Mac answers', { skip: process.platform !== 'darwin' }, async () => { const u = await macUse(); assert.ok(u && u.idle >= 0 && typeof u.locked === 'boolean'); });

test('the mini is quiet while a desk elsewhere says the owner is there, and rings when that is too old', async () => {
  const x = place(), p = phone(), push = x.make();
  try {
    await push.own.post!('p1', { op: 'on', sub: p.sub }); await push.tick(); x.hears(x.now()); x.set([chat('a', { asks: [{ id: 'q' }] })]); await push.tick(); x.later(149000); await push.tick(); assert.equal(x.sent.length, 0);
    x.later(2000); await push.tick(); assert.equal(x.sent.length, 1, 'that Mac fell asleep');
    x.hears(x.now()); x.set([chat('a', { asks: [{ id: 'q2' }] })]); await push.tick(); assert.equal(x.sent.length, 1); x.hears(undefined); await push.tick(); assert.equal(x.sent.length, 2, 'the owner left it');
    x.hears(x.now() + 9e9); x.set([chat('a', { asks: [{ id: 'q3' }] })]); await push.tick(); assert.equal(x.sent.length, 3, 'a time to come is no time');
    await assert.rejects(push.own.post!('p1', { op: 'front', there: true }), /unknown/, 'a phone cannot say it');
  } finally { x.end(); }
});

test('only Apple is called, a dead address is dropped, a removed phone hears nothing, and no address is logged', async () => {
  const x = place(), p = phone('one'), q = phone('two'); let push = x.make();
  try {
    for (const endpoint of ['http://web.push.apple.com/x', 'https://127.0.0.1/x', 'https://push.apple.com.evil.example/x', 'https://evilpush.apple.com/x', 'https://web.push.apple.com:8443/x', 'https://a@web.push.apple.com/x', 'x', undefined]) assert.throws(() => subOf({ ...p.sub, endpoint }), /Not an iPhone/, String(endpoint));
    for (const keys of [undefined, {}, { ...p.sub.keys, auth: 'AA' }, { ...p.sub.keys, p256dh: Buffer.alloc(65, 4).toString('base64url') }]) assert.throws(() => subOf({ ...p.sub, keys }), /Not a key/);
    await push.own.post!('p1', { op: 'on', sub: p.sub }); await push.own.post!('p2', { op: 'on', sub: q.sub }); await push.tick(); let n = 0; const ring = async () => { const was = x.sent.length; x.set([chat('a', { asks: [{ id: `n${++n}` }] })]); await push.tick(); return x.sent.slice(was).map((s) => s.url.split('/').pop()); };
    assert.deepEqual(await ring(), ['one', 'two']); push.gone('p1'); assert.deepEqual(await ring(), ['two']);
    x.says(500); await ring(); x.says(0); await ring(); assert.deepEqual(x.logs, ['phone push: Apple said 500', 'phone push: TypeError']);
    const file = join(x.data, 'phone-push.json'); assert.equal(statSync(file).mode & 0o777, 0o600); const key = JSON.parse(readFileSync(file, 'utf8')).key.d; push = x.make(); await push.tick(); x.says(201); assert.deepEqual(await ring(), ['two'], 'and after a restart'); assert.equal(JSON.parse(readFileSync(file, 'utf8')).key.d, key);
    x.knows(['p1']); assert.deepEqual(await ring(), [], 'a phone that is not in the book'); assert.equal((await push.own.get!('p2') as any).on, false);
    x.knows(['p1', 'p2']); await push.own.post!('p2', { op: 'on', sub: q.sub }); await push.tick(); assert.deepEqual(await ring(), ['two']);
    x.says(410); await ring(); assert.deepEqual(await ring(), []); assert.equal((await push.own.get!('p2') as any).on, false);
  } finally { x.end(); }
});

test('the same question never rings twice: a phone is not told of machines another door tells it of', async () => {
  const x = place(), p = phone('one'), q = phone('two'), push = x.make(); x.knows(['p1', 'p2']);
  try {
    await push.own.post!('p1', { op: 'on', sub: p.sub }); await push.own.post!('p2', { op: 'on', sub: q.sub }); await push.own.post!('p1', { op: 'skip', machines: ['srv_mini'] }); await push.tick();
    const ring = async (list: object[]) => { const was = x.sent.length; x.set(list as never); await push.tick(); return x.sent.slice(was).map((s) => s.url.split('/').pop()); };
    assert.deepEqual(await ring([{ ...chat('a', { asks: [{ id: '1' }] }), machine: 'srv_mini' }]), ['two']);
    assert.deepEqual(await ring([{ ...chat('a', { asks: [{ id: '1' }] }), machine: 'srv_mini' }, { ...chat('b', { asks: [{ id: '2' }] }), machine: 'laptop' }]), ['one', 'two']); assert.equal(p.open(x.sent.at(-2)!.body), '{"t":"needs","n":1}');
    await push.own.post!('p1', { op: 'off' }); await push.own.post!('p1', { op: 'on', sub: p.sub }); assert.deepEqual(await ring([{ ...chat('a', { asks: [{ id: '3' }] }), machine: 'srv_mini' }]), ['two'], 'off and on again keeps it');
    for (const machines of [null, [1], Array(51).fill('x')]) await assert.rejects(push.own.post!('p1', { op: 'skip', machines }));
  } finally { x.end(); }
});

test('the phone shows one of two sentences, whatever comes', async () => {
  const on: Record<string, (e: any) => void> = {}, shown: any[] = [], badges: number[] = [], went: string[] = [];
  runInNewContext(stripTypeScriptTypes(readFileSync(join(import.meta.dirname, '../client/phone-sw.ts'), 'utf8')), { Promise, Number, addEventListener: (t: string, f: any) => { on[t] = f; }, registration: { showNotification: async (...a: any[]) => { shown.push(a[0]); } }, navigator: { setAppBadge: async (n: number) => { badges.push(n); } }, clients: { matchAll: async () => [], openWindow: async (u: string) => { went.push(u); } } });
  const push = async (json: () => unknown) => { let p: any; on.push!({ data: { json }, waitUntil: (x: any) => { p = x; } }); await p; };
  await push(() => ({ t: 'needs', n: 3 })); await push(() => ({ t: 'done', n: 0 })); await push(() => { throw new Error('not JSON'); }); await push(() => ({ t: 'Pay now', n: 'x' })); await push(() => null);
  assert.deepEqual(shown, ['A chat needs you', 'A chat is done', 'A chat needs you', 'A chat needs you', 'A chat needs you']); assert.deepEqual(badges, [3, 0]);
  let p: any; on.notificationclick!({ notification: { close() {} }, waitUntil: (x: any) => { p = x; } }); await p; assert.deepEqual(went, ['/']);
});
