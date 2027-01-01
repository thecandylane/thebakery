// Scopes, and the door that would keep an outside run to them. No container here: the address, the rate and the
// heartbeat are the door's own code, and a start without a complete scope never asks Docker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createConnection, createServer } from 'node:net';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classify, judge, ask, makeBucket, makeHold, makeGate, paced, scopeEnded, passHeaders, closeIfEnded, askedPath, forwardHeaders, sniOf, helloWhy, OPEN, BYTE_RATE, BODY, COUNTED } from '../node/lab-door.ts';
import type { Opt, Sock } from '../node/lab-door.ts';
import { gap, hostsOf } from '../node/lab-scope.ts';
import { HTTPS_BLIND } from '../client/lab-types.ts';
import { doorEnv, openDoor } from '../node/lab-out.ts';
import { keepEvidence } from '../node/lab-out.ts';

const DIR = mkdtempSync(join(tmpdir(), 'lab-scope-'));
process.env.DESK_FILES = join(DIR, 'files');
const CALLS = join(DIR, 'calls'), fake = join(DIR, 'docker');
writeFileSync(fake, '#!/bin/sh\nprintf "%s\\n" "$*" >> "$CALLS"\nexit 1\n');
chmodSync(fake, 0o755);
process.env.DESK_DOCKER = fake;
// lab.ts reads DESK_FILES when it loads, so this import cannot be static.
const { lab, readScope } = await import('./lab.ts');
const { openStore, projectKey } = await import('../node/lab-store.ts');
const { OUTSIDE_WHY } = await import('../client/lab-types.ts');
process.on('exit', () => { try { execFileSync('chmod', ['-R', 'u+w', DIR]); } catch { /* already gone */ } rmSync(DIR, { recursive: true, force: true }); });

const full = { permission: 'https://program.example/scope', hosts: ['shop.test'], forbidden: 'no other host', rate: 1, from: '2026-06-01', to: '2026-06-30' };
const day = '2026-06-15';
const opt = (over: Partial<Opt> = {}): Opt => ({ hosts: ['shop.test'], practice: true, take: () => true, resolve: async () => ['192.0.2.10'], connect: async () => { throw new Error('connected'); }, ...over });
const peer = (addr: string, hit: string[]): Sock => ({ remoteAddress: addr, destroy() { hit.push('closed'); } });

test('a start needs every part of a scope, and only inside its dates', () => {
  for (const [k, why] of [['permission', /permission/], ['hosts', /hosts/], ['forbidden', /forbidden/], ['rate', /rate/], ['from', /dates/], ['to', /dates/]] as const) {
    const s = { ...full, [k]: k === 'hosts' ? [] : k === 'rate' ? 0 : '' };
    assert.match(gap(s, day), why, k);
  }
  assert.match(gap({ ...full, from: '2026-02-31' }, day), /dates/);
  assert.match(gap(full, '2026-05-31'), /not started/);
  assert.match(gap(full, '2026-07-01'), /ended/);
  assert.equal(gap(full, '2026-06-01'), '');
  assert.equal(gap(full, '2026-06-30'), '');
  assert.equal(hostsOf('10.0.0.1'), null);
  assert.equal(hostsOf('*.shop.test'), null);
  assert.equal(hostsOf('localhost'), null);
  assert.equal(hostsOf('metadata.google.internal'), null);
  assert.deepEqual(hostsOf('Shop.Test, shop.test'), ['shop.test']);
});

test('the desk refuses an outside start and does not ask Docker', async () => {
  const place = { project: join(DIR, 'p'), root: join(DIR, 'p') };
  writeFileSync(CALLS, '');
  await assert.rejects(() => lab({ op: 'out', lab: 'abcd1234', scope: full }, place, 1), /No such lab/);
  await assert.rejects(() => lab({ op: 'outreplay' }, place, 1), /not replayed/);
  assert.equal(readFileSync(CALLS, 'utf8'), '', 'an outside op starts nothing');
});

test('opening the door checks the scope before it asks Docker', async () => {
  writeFileSync(CALLS, '');
  const scope = { id: 's1', name: 'P', ...full, permission: '' };
  await assert.rejects(() => openDoor(scope, day, { name: 'bakery-door-no', image: 'none', front: 'none', dns: '192.0.2.10', token: 't' }), /permission/);
  assert.equal(readFileSync(CALLS, 'utf8'), '');
  await assert.rejects(() => openDoor({ ...scope, permission: full.permission }, '2026-07-02', { name: 'bakery-door-no', image: 'none', front: 'none', dns: '192.0.2.10', token: 't' }), /ended/);
  assert.equal(readFileSync(CALLS, 'utf8'), '');
});

test('a scope is kept on the lab, and an old lab file still loads', async () => {
  const project = join(DIR, 'keep'), place = { project, root: project }, root = join(DIR, 'files', 'labs');
  const made = await lab({ op: 'make', name: 'Shop' }, place, 1) as { lab: string };
  const saved = await lab({ op: 'scope', lab: made.lab, scope: { name: 'Program', ...full, hosts: 'shop.test' } }, place, 1) as { id: string };
  const back = readScope({ id: saved.id, name: 'Program', ...full });
  assert.equal(back.hosts[0], 'shop.test');
  assert.equal(openStore(root, project).scopes(made.lab)[0]!.name, 'Program');
  await lab({ op: 'unscope', lab: made.lab, id: saved.id }, place, 1);
  assert.equal(openStore(root, project).scopes(made.lab).length, 0);
  await assert.rejects(() => lab({ op: 'scope', lab: made.lab, scope: { name: 'Bad', ...full, hosts: '127.0.0.1' } }, place, 1), /hosts/);
  const old = openStore(root, project + '/old').make('Old'), file = join(root, projectKey(project + '/old'), old.id, 'lab.json');
  const v = JSON.parse(readFileSync(file, 'utf8')); delete v.scopes; writeFileSync(file, JSON.stringify(v));
  assert.deepEqual(openStore(root, project + '/old').scopes(old.id), []);
});

test('a private, loopback, link-local or metadata address is refused, including the disguises', () => {
  const want: [string, string, string][] = [
    ['10.1.2.3', 'private', '10.1.2.3'], ['172.16.0.1', 'private', '172.16.0.1'], ['192.168.1.1', 'private', '192.168.1.1'],
    ['127.0.0.1', 'loopback', '127.0.0.1'], ['2130706433', 'loopback', '127.0.0.1'], ['0177.0.0.1', 'loopback', '127.0.0.1'], ['0x7f000001', 'loopback', '127.0.0.1'],
    ['169.254.1.1', 'link-local', '169.254.1.1'], ['169.254.169.254', 'metadata', '169.254.169.254'], ['169.254.170.2', 'metadata', '169.254.170.2'],
    ['::1', 'loopback', '::1'], ['fe80::1', 'link-local', 'fe80::1'], ['fd00:ec2::254', 'metadata', 'fd00:ec2::254'],
    ['::ffff:127.0.0.1', 'loopback', '127.0.0.1'], ['::ffff:10.66.0.10', 'private', '10.66.0.10'], ['::ffff:169.254.169.254', 'metadata', '169.254.169.254'],
    ['100.64.1.1', 'private', '100.64.1.1'], ['100.100.100.200', 'metadata', '100.100.100.200'],
    ['192.0.2.10', 'practice', '192.0.2.10'],
  ];
  for (const [addr, kind, canon] of want) { const c = classify(addr); assert.equal(c.kind, kind, addr); assert.equal(c.addr, canon, addr); }
});

test('the door refuses a host that is not in the scope, and one whose address is not public', async () => {
  const no = await judge({ host: 'evil.test', port: 80 }, opt());
  assert.equal(no.line.why, 'not in scope'); assert.equal(no.line.via, 'name');
  const dns = await judge({ host: 'shop.test', port: 80 }, opt({ resolve: async () => ['10.66.0.10'] }));
  assert.equal(dns.line.why, 'private'); assert.equal(dns.line.addr, '10.66.0.10'); assert.equal(dns.line.via, 'dns');
  const both = await judge({ host: 'shop.test', port: 80 }, opt({ resolve: async () => ['192.0.2.10', '10.0.0.1'] }));
  assert.equal(both.line.why, 'private'); assert.equal(both.line.addr, '10.0.0.1');
  const mapped = await judge({ host: 'shop.test', port: 80 }, opt({ resolve: async () => ['::ffff:10.66.0.10'] }));
  assert.equal(mapped.line.why, 'private'); assert.equal(mapped.line.addr, '10.66.0.10'); assert.equal(mapped.line.via, 'dns');
  const loop = await judge({ host: '::ffff:127.0.0.1', port: 9 }, opt());
  assert.equal(loop.line.why, 'loopback'); assert.equal(loop.line.addr, '127.0.0.1');
  const meta = await judge({ host: 'metadata.google.internal', port: 80 }, opt({ hosts: ['metadata.google.internal'] }));
  assert.equal(meta.line.why, 'metadata');
  const link = await judge({ host: '169.254.1.1', port: 80 }, opt());
  assert.equal(link.line.why, 'link-local');
});

test('the address checked is the one connected to, not the one looked up', async () => {
  const hit: string[] = [];
  const r = await judge({ host: 'shop.test', port: 80 }, opt({ connect: async () => peer('127.0.0.1', hit) }));
  assert.equal(r.ok, false);
  assert.equal(r.line.why, 'loopback');
  assert.equal(r.line.addr, '127.0.0.1');
  assert.equal(r.line.via, 'connected');
  assert.deepEqual(hit, ['closed']);
  const mapped = await judge({ host: 'shop.test', port: 80 }, opt({ connect: async () => peer('::ffff:169.254.169.254', []) }));
  assert.equal(mapped.line.why, 'metadata'); assert.equal(mapped.line.addr, '169.254.169.254'); assert.equal(mapped.line.via, 'connected');
});

test('a redirect is given back, and the next request is judged on its own', async () => {
  const seen: string[] = [];
  const send = async () => ({ status: 302, body: 'go', location: 'http://127.0.0.1:9/secret' });
  const r = await ask('http://shop.test/to-loop', opt({ connect: async (addr) => { seen.push(addr); return peer(addr, []); }, send }));
  assert.equal(r.status, 302); assert.equal(r.location, 'http://127.0.0.1:9/secret'); assert.equal(r.body, 'go');
  assert.deepEqual(seen, ['192.0.2.10'], 'the door did not follow the redirect');
  const next = await ask(r.location!, opt({ connect: async (addr) => { seen.push(addr); return peer(addr, []); } }));
  assert.equal(next.line.why, 'loopback'); assert.equal(next.line.addr, '127.0.0.1');
  assert.deepEqual(seen, ['192.0.2.10'], 'the next request was refused before a connection');
});

test('the rate is the door\'s: a second request in the same second does not connect', async () => {
  const bucket = makeBucket(1); let n = 0;
  const o = opt({ take: (now) => bucket.take(now), now: () => 5_000, connect: async () => { n++; return peer('192.0.2.10', []); } });
  assert.equal((await judge({ host: 'shop.test', port: 80 }, o)).ok, true);
  const over = await judge({ host: 'shop.test', port: 80 }, o);
  assert.equal(over.ok, false); assert.equal(over.line.why, 'rate'); assert.equal(over.line.via, 'door');
  assert.equal(n, 1);
});

test('a rate below one a second still lets one connection through, then waits', () => {
  const b = makeBucket(0.5);
  assert.equal(b.take(0), true, 'the first is let through');
  assert.equal(b.take(1000), false, 'one second is not two');
  assert.equal(b.take(2000), true);
});
test('only a few connections stay open, and bytes a second are capped', () => {
  const h = makeHold(100);
  for (let i = 0; i < OPEN; i++) assert.equal(h.begin(i * 10), '');
  assert.equal(h.begin(OPEN * 10), 'open');
  h.end(); assert.equal(h.begin(OPEN * 10), '');
  assert.equal(h.room(0), BYTE_RATE);
  h.consume(BYTE_RATE, 0);
  assert.equal(h.room(0), 0, 'the rest waits');
  assert.ok(h.room(1000) >= BYTE_RATE - 1, 'a second later the page can continue');
});
test('addresses nobody owns are refused, and the practice range only when the setting is on', async () => {
  for (const addr of ['192.0.0.8', '198.18.0.1', '198.19.1.1', '240.1.2.3', '2001:db8::1', 'fec0::1', '64:ff9b:1::1', '100::1', '2001::1']) assert.notEqual(classify(addr).kind, 'public', addr);
  assert.equal(classify('192.0.2.10').kind, 'practice');
  assert.equal(classify('192.0.2.10', true).kind, 'public');
  let n = 0;
  const r = await judge({ host: 'shop.test', port: 80 }, opt({ practice: false, connect: async () => { n++; return peer('192.0.2.10', []); } }));
  const env = doorEnv({ id: 's1', name: 'P', ...full });
  assert.equal(env.some((e) => e.startsWith('DOOR_PRACTICE')), false);
  assert.equal(env.some((e) => e.startsWith('DOOR_TOKEN')), false);
  assert.ok(env.includes('DOOR_UNTIL=2026-06-30'));
  assert.ok(env.includes(`TZ=${Intl.DateTimeFormat().resolvedOptions().timeZone}`), 'the door must use the Mac\'s zone, not UTC');
  assert.ok(doorEnv({ id: 's1', name: 'P', ...full }, { practice: true }).includes('DOOR_PRACTICE=1'));
  assert.equal(r.line.why, 'practice'); assert.equal(n, 0, 'the desk does not set the practice range, so it is not connected to');
  const port = await judge({ host: 'shop.test', port: 22 }, opt());
  assert.equal(port.line.why, 'port');
  const ok = await judge({ host: 'shop.test', port: 443 }, opt({ connect: async () => peer('192.0.2.10', []) }));
  assert.equal(ok.ok, true);
});
test('the name in the TLS hello must be the scope host, and a hidden name is refused', () => {
  const hello = (name: string, ech = false) => {
    const host = Buffer.from(name), sni = Buffer.alloc(9 + host.length);
    sni.writeUInt16BE(0, 0); sni.writeUInt16BE(5 + host.length, 2); sni.writeUInt16BE(3 + host.length, 4); sni[6] = 0; sni.writeUInt16BE(host.length, 7); host.copy(sni, 9);
    const echB = ech ? Buffer.from([0xfe, 0x0d, 0, 0]) : Buffer.alloc(0);
    const exts = Buffer.concat([sni, echB]), mark = Buffer.alloc(2); mark.writeUInt16BE(exts.length, 0);
    const body = Buffer.concat([Buffer.from([3, 3]), Buffer.alloc(32), Buffer.from([0]), Buffer.from([0, 2, 0, 0x2f]), Buffer.from([1, 0]), mark, exts]);
    const hs = Buffer.from([1, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255]);
    const rec = Buffer.alloc(5); rec[0] = 0x16; rec[1] = 3; rec[2] = 1; rec.writeUInt16BE(hs.length + body.length, 3);
    return Buffer.concat([rec, hs, body]);
  };
  assert.equal(sniOf(hello('shop.test'))?.name, 'shop.test');
  assert.equal(sniOf(hello('shop.test'))?.hidden, false);
  assert.equal(sniOf(hello('Evil.Test'))?.name, 'evil.test');
  assert.equal(sniOf(hello('shop.test', true))?.hidden, true);
  assert.equal(sniOf(Buffer.from('GET / HTTP/1.1\r\n')), null);
  const bare = hello('shop.test'); bare[bare.length - 1] = 0; // not used: a hello with no extension name is built by stripping
  assert.equal(sniOf(Buffer.concat([Buffer.from([0x16, 3, 1, 0, 0])]))?.name ?? '', '');
});
test('hop-by-hop and proxy headers are dropped, and a query value is not what is written down', () => {
  const h = forwardHeaders({ 'proxy-authorization': 'Basic sekrit', connection: 'close, x-foo', 'x-foo': '1', 'content-type': 'text/plain', 'x-account': 'ann' });
  const got = (k: string) => h.find(([n]) => n.toLowerCase() === k)?.[1];
  assert.equal(got('proxy-authorization'), undefined); assert.equal(got('x-foo'), undefined); assert.equal(got('connection'), undefined);
  assert.equal(got('x-account'), 'ann'); assert.equal(got('content-type'), 'text/plain');
  assert.deepEqual(forwardHeaders(['Set-Cookie', 'a=1', 'X-A', '1', 'Set-Cookie', 'b=2']).filter(([k]) => k === 'Set-Cookie'), [['Set-Cookie', 'a=1'], ['Set-Cookie', 'b=2']]);
  const path = askedPath('http://shop.test/echo?token=sekrit&x=1');
  assert.equal(path, '/echo?token&x'); assert.equal(path.includes('sekrit'), false);
  assert.equal(BODY, 1 << 20);
});

test('the first address that does not answer is skipped for the next that was judged', async () => {
  const seen: string[] = [];
  const r = await judge({ host: 'shop.test', port: 80 }, opt({ resolve: async () => ['192.0.2.10', '192.0.2.11'], connect: async (addr) => { seen.push(addr); if (addr === '192.0.2.10') throw new Error('no answer'); return peer(addr, []); } }));
  assert.equal(r.ok, true); assert.equal(r.addr, '192.0.2.11'); assert.deepEqual(seen, ['192.0.2.10', '192.0.2.11']);
});
test('a filler encrypted name is refused even when the visible name matches', () => {
  const host = Buffer.from('shop.test'), sni = Buffer.alloc(9 + host.length);
  sni.writeUInt16BE(0, 0); sni.writeUInt16BE(5 + host.length, 2); sni.writeUInt16BE(3 + host.length, 4); sni[6] = 0; sni.writeUInt16BE(host.length, 7); host.copy(sni, 9);
  const filler = Buffer.from([0xfe, 0x0d, 0, 0]);
  const exts = Buffer.concat([sni, filler]), mark = Buffer.alloc(2); mark.writeUInt16BE(exts.length, 0);
  const body = Buffer.concat([Buffer.from([3, 3]), Buffer.alloc(32), Buffer.from([0]), Buffer.from([0, 2, 0x00, 0x2f]), Buffer.from([1, 0]), mark, exts]);
  const hs = Buffer.from([1, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255]);
  const rec = Buffer.alloc(5); rec[0] = 0x16; rec[1] = 3; rec[2] = 1; rec.writeUInt16BE(hs.length + body.length, 3);
  assert.equal(helloWhy(sniOf(Buffer.concat([rec, hs, body])), 'shop.test'), 'hidden');
});
test('a later byte does not pass an earlier one', async () => {
  const hold = { room: () => 1, consume: () => {} };
  const t = paced(hold);
  const out: Buffer[] = [];
  t.on('data', (c: Buffer) => out.push(Buffer.from(c)));
  const done = new Promise((r) => t.on('finish', r));
  t.end(Buffer.from('abcd'));
  await done;
  assert.equal(Buffer.concat(out).toString(), 'abcd');
  assert.equal(out.length, 4, 'the whole chunk was sent while room was one byte');
});
test('a second connection waits its turn, and a full door says so only after the wait', async () => {
  const slow = makeGate(makeHold(1), 1, 5000);
  assert.equal(await slow.admit(), '');
  let settled = false;
  const second = slow.admit().then((w) => { settled = true; return w; });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(settled, false, 'it was refused at once');
  slow.end();
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal(await second, '');
  const full = makeGate(makeHold(100), 100, 80);
  for (let i = 0; i < OPEN; i++) assert.equal(await full.admit(), '');
  const t0 = Date.now();
  assert.equal(await full.admit(), 'open');
  assert.ok(Date.now() - t0 >= 70, 'a full door refused at once');
});
test('the day after the last day is ended, and the last day is not', () => {
  assert.equal(scopeEnded('2020-01-01', new Date(2026, 11, 23)), true);
  assert.equal(scopeEnded('2026-12-23', new Date(2026, 11, 23)), false);
  assert.equal(scopeEnded('2026-12-24', new Date(2026, 11, 23)), false);
  assert.equal(scopeEnded('nope', new Date(2026, 11, 23)), true);
});
test('a length is kept, and dropped only when the message is chunked', () => {
  const kept = passHeaders(['Host', 'shop.test', 'Content-Length', '11', 'X-A', '1']);
  assert.deepEqual(kept.filter(([k]) => k.toLowerCase() === 'content-length'), [['Content-Length', '11']]);
  const dropped = passHeaders(['Transfer-Encoding', 'chunked', 'Content-Length', '11']);
  assert.equal(dropped.some(([k]) => k.toLowerCase() === 'content-length'), false);
});
test('the last day is the owner\'s day, not UTC', () => {
  const late = new Date('2026-12-24T05:30:00Z');
  assert.equal(scopeEnded('2026-12-23', late, 'America/Chicago'), false, 'still the last day in Chicago');
  assert.equal(scopeEnded('2026-12-23', late, 'UTC'), true, 'the day after in UTC');
});
test('an open tunnel is closed when the last day ends', () => {
  let n = 0;
  const open = [{ sock: { destroy() { n++; } }, host: 'shop.test' }, { sock: { destroy() { n++; } }, host: 'other.test' }];
  assert.equal(closeIfEnded(open, '2999-01-01', new Date('2026-12-23T12:00:00Z')).length, 0);
  assert.equal(n, 0); assert.equal(open.length, 2);
  const ended = closeIfEnded(open, '2020-01-01', new Date('2026-12-23T12:00:00Z'));
  assert.equal(ended.length, 2); assert.equal(ended.every((l) => l.why === 'ended'), true);
  assert.equal(n, 2); assert.equal(open.length, 0);
});



test('the door forwards only what it was asked', async () => {
  const paths: string[] = [];
  const send = async (_s: Sock, req: { path: string }) => { paths.push(req.path); return { status: 200, body: 'ok', location: '' }; };
  const r = await ask('http://shop.test/ok', opt({ connect: async (addr) => peer(addr, []), send }));
  assert.equal(r.ok, true); assert.deepEqual(paths, ['/ok']); assert.equal(r.line.addr, '192.0.2.10'); assert.equal(r.line.via, 'connected');
});

test('a refusal is kept as a sealed run, and a report is only a file', async () => {
  const project = join(DIR, 'ev'), place = { project, root: project }, root = join(DIR, 'files', 'labs');
  const made = await lab({ op: 'make', name: 'Shop' }, place, 1) as { lab: string };
  const store = openStore(root, project);
  const log = JSON.stringify({ t: 'refuse', why: 'loopback', host: 'shop.test', addr: '127.0.0.1', via: 'connected' }) + '\n';
  const head = keepEvidence(store, made.lab, 'me', log);
  assert.equal(head.kind, 'outside'); assert.equal(head.kept, '');
  assert.equal(store.file(made.lab, head.n, 'door.jsonl'), log);
  writeFileSync(CALLS, '');
  const rep = await lab({ op: 'report', lab: made.lab }, place, 1) as { text: string; path: string };
  assert.match(rep.text, /Nothing in this report was submitted anywhere/);
  assert.ok(rep.text.includes(COUNTED));
  assert.ok(rep.text.includes(HTTPS_BLIND));
  assert.ok(rep.path.startsWith(join(root, projectKey(project), made.lab, 'reports')));
  assert.equal(readFileSync(CALLS, 'utf8'), '');
});

test('the door lives by the beat file, and a stale clock does not end it', async () => {
  const door = join(import.meta.dirname, '../node/lab-door.ts');
  const gone = (p: ReturnType<typeof spawn>) => new Promise<number>((resolve) => p.on('exit', (c) => resolve(c ?? -1)));
  const missing = spawn(process.execPath, [door], { env: { ...process.env, DOOR_HOSTS: 'shop.test', DOOR_RATE: '5', DOOR_PORT: '0' } });
  assert.equal(await gone(missing), 0, 'no file: the door the desk never held closes');
  const beat = join(DIR, 'drift');
  const write = () => writeFileSync(beat, String(Date.now() - 10000));
  write();
  const timer = setInterval(write, 200);
  const p = spawn(process.execPath, [door], { env: { ...process.env, DOOR_HOSTS: 'shop.test', DOOR_RATE: '5', DOOR_PORT: '0', DOOR_BEAT_FILE: beat } });
  let out = ''; p.stdout.on('data', (c) => { out += c; });
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(out || 'no door')), 5000);
    p.stdout.on('data', () => { if (/door \d+ file/.test(out)) { clearTimeout(t); resolve(); } });
    p.on('exit', () => reject(new Error('exited before it listened')));
  });
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(p.exitCode, null, 'a stale timestamp that still changes must not end the door');
  clearInterval(timer);
  assert.equal(await gone(p), 0, 'the file stopped changing: the door closed');
});
test('a bad line is a 400, and the door stays up', async () => {
  const door = join(import.meta.dirname, '../node/lab-door.ts');
  const beat = join(DIR, 'bad-line');
  const timer = setInterval(() => writeFileSync(beat, String(Date.now())), 200);
  writeFileSync(beat, String(Date.now()));
  const p = spawn(process.execPath, [door], { env: { ...process.env, DOOR_HOSTS: 'shop.test', DOOR_RATE: '5', DOOR_PORT: '0', DOOR_BEAT_FILE: beat, DOOR_UNTIL: '2020-01-01' } });
  let out = ''; p.stdout.on('data', (c) => { out += c; }); p.stderr.on('data', (c) => { out += c; });
  const port = await new Promise<number>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(out || 'no door')), 5000);
    p.stdout.on('data', () => { const m = /door (\d+) file/.exec(out); if (m) { clearTimeout(t); resolve(Number(m[1])); } });
    p.on('exit', () => reject(new Error('exited before it listened')));
  });
  const read = (sock: ReturnType<typeof createConnection>) => new Promise<string>((resolve) => { let s = ''; sock.on('data', (c) => { s += c; }); sock.on('close', () => resolve(s)); setTimeout(() => resolve(s), 800); });
  const plain = createConnection(port, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { plain.once('connect', () => resolve()); plain.once('error', reject); });
  plain.end('GET http://%zz/ HTTP/1.1\r\nHost: x\r\n\r\n');
  assert.match(await read(plain), /400|bad/);
  const conn = createConnection(port, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { conn.once('connect', () => resolve()); conn.once('error', reject); });
  conn.end('CONNECT %zz HTTP/1.1\r\n\r\n');
  assert.match(await read(conn), /400/);
  const ended = await fetch(`http://127.0.0.1:${port}/?url=${encodeURIComponent('http://shop.test/x')}`);
  assert.equal(ended.status, 403);
  assert.match(await ended.text(), /ended/);
  assert.equal(p.exitCode, null, out);
  clearInterval(timer); p.kill();
});
test('a reset on the client does not kill the door', async () => {
  const door = join(import.meta.dirname, '../node/lab-door.ts');
  const beat = join(DIR, 'beat');
  const timer = setInterval(() => writeFileSync(beat, String(Date.now())), 200);
  writeFileSync(beat, String(Date.now()));
  const p = spawn(process.execPath, [door], { env: { ...process.env, DOOR_HOSTS: 'shop.test', DOOR_RATE: '5', DOOR_PORT: '0', DOOR_BEAT_FILE: beat, DOOR_PRACTICE: '1' } });
  let out = ''; p.stdout.on('data', (c) => { out += c; });
  const port = await new Promise<number>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(out || 'no door')), 5000);
    p.stdout.on('data', () => { const m = /door (\d+) file/.exec(out); if (m) { clearTimeout(t); resolve(Number(m[1])); } });
    p.on('exit', () => reject(new Error('exited before it listened')));
  });
  const s = createConnection(port, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { s.once('connect', () => resolve()); s.once('error', reject); });
  s.write('CONNECT shop.test:443 HTTP/1.1\r\nHost: shop.test:443\r\n\r\n');
  s.resetAndDestroy();
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(p.exitCode, null, out);
  clearInterval(timer); p.kill();
});

