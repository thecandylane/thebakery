// The door, on a practice target this file starts. Nothing here is a real outside host: the networks are internal,
// DNS answers only the names in practice.mjs, and the door has no route off this machine.
// DOCKER_HOST must be this run's own engine. Run it through /tmp/bk-heavy.lock.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { docker, dockerLines } from '../../node/lab-net.ts';
import { openDoor, keepEvidence } from '../../node/lab-out.ts';
import { openStore } from '../../node/lab-store.ts';
import type { Scope } from '../../client/lab-types.ts';

const DIR = mkdtempSync(join(tmpdir(), 'lab-door-e2e-'));
const FRONT = 'bakery-door-front', PUB = 'bakery-door-pub', PRIV = 'bakery-door-priv';
const PRACTICE = 'bakery-door-practice', DOOR = 'bakery-range6-door', SHOP = 'bakery-range6-practice';
const day = '2026-06-15';
const scope = (hosts: string[], rate: number): Scope => ({ id: 's1', name: 'Program', permission: 'https://program.example/scope', hosts, forbidden: 'no other host', rate, from: '2026-01-01', to: '2027-12-31' });
const lines = (log: string) => log.split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);

async function client(script: string): Promise<string> {
  return docker(['run', '--rm', '-i', '--network', FRONT, 'node:24-alpine', 'node', '--input-type=module', '-'], { input: script, wait: 60000 });
}
const hello = (name: string): Buffer => {
  const host = Buffer.from(name), sni = Buffer.alloc(9 + host.length);
  sni.writeUInt16BE(0, 0); sni.writeUInt16BE(5 + host.length, 2); sni.writeUInt16BE(3 + host.length, 4); sni[6] = 0; sni.writeUInt16BE(host.length, 7); host.copy(sni, 9);
  const mark = Buffer.alloc(2); mark.writeUInt16BE(sni.length, 0);
  const body = Buffer.concat([Buffer.from([3, 3]), Buffer.alloc(32), Buffer.from([0]), Buffer.from([0, 2, 0x00, 0x2f]), Buffer.from([1, 0]), mark, sni]);
  const hs = Buffer.from([1, (body.length >> 16) & 255, (body.length >> 8) & 255, body.length & 255]);
  const rec = Buffer.alloc(5); rec[0] = 0x16; rec[1] = 3; rec[2] = 1; rec.writeUInt16BE(hs.length + body.length, 3);
  return Buffer.concat([rec, hs, body]);
};
const ask = (urls: string[]) => client(`
const urls = ${JSON.stringify(urls)};
const out = [];
for (const u of urls) {
  const t = Date.now();
  const r = await fetch('http://door:8080/?url=' + encodeURIComponent(u), { redirect: 'manual' });
  out.push({ url: u, status: r.status, body: await r.text(), location: r.headers.get('location') ?? '', length: r.headers.get('content-length') ?? '', ms: Date.now() - t });
  await new Promise((done) => setTimeout(done, 30));
}
console.log(JSON.stringify(out));
`);

test('the door refuses what is not in scope, and what is not a public address, and the rate is its own', async () => {
  const ctx = join(DIR, 'shop');
  mkdirSync(ctx);
  copyFileSync(join(import.meta.dirname, 'lab-door/practice.mjs'), join(ctx, 'practice.mjs'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-keyout', join(ctx, 'key.pem'), '-out', join(ctx, 'cert.pem'), '-days', '1', '-nodes', '-subj', '/CN=shop.test', '-addext', 'subjectAltName=DNS:shop.test']);
  writeFileSync(join(ctx, 'Dockerfile'), ['FROM node:24-alpine', 'COPY practice.mjs /practice.mjs', 'COPY cert.pem /cert.pem', 'COPY key.pem /key.pem', 'ENTRYPOINT ["node", "/practice.mjs"]', ''].join('\n'));
  await dockerLines(['build', '-t', SHOP, ctx], () => {}, 300000);
  writeFileSync(join(DIR, 'Dockerfile'), 'FROM node:24-alpine\nRUN apk add --no-cache tzdata\nCOPY lab-door.ts /door.ts\nENTRYPOINT ["node", "/door.ts"]\n');
  writeFileSync(join(DIR, 'lab-door.ts'), readFileSync(join(import.meta.dirname, '../../node/lab-door.ts')));
  await dockerLines(['build', '-t', DOOR, DIR], () => {}, 300000);
  const off = (await docker(['run', '--rm', '--entrypoint', 'node', '-e', 'TZ=Pacific/Kiritimati', DOOR, '-e', 'console.log(new Date().getTimezoneOffset())'])).trim();
  assert.equal(off, '-840', 'Node in the door image does not follow TZ');
  const net = (name: string, extra: string[]) => docker(['network', 'create', '--driver', 'bridge', '--internal', '--ipv6=false', ...extra, name]);
  await net(FRONT, []);
  await net(PUB, ['-o', 'com.docker.network.bridge.gateway_mode_ipv4=isolated', '--subnet', '192.0.2.0/24', '--gateway', '192.0.2.1']);
  await net(PRIV, ['-o', 'com.docker.network.bridge.gateway_mode_ipv4=isolated', '--subnet', '10.66.0.0/24', '--gateway', '10.66.0.1']);
  await docker(['run', '-d', '--name', PRACTICE, '--network', PUB, '--ip', '192.0.2.10', '--cap-drop', 'ALL', '--cap-add', 'NET_BIND_SERVICE', SHOP], { wait: 60000 });
  await docker(['network', 'connect', '--ip', '10.66.0.10', PRIV, PRACTICE]);
  await docker(['network', 'connect', FRONT, PRACTICE]);
  const shut = await client(`fetch('http://192.0.2.10/').then(() => console.log('REACHED')).catch((e) => console.log('shut ' + (e.cause?.code || e.message)))`);
  assert.match(shut, /shut/); assert.doesNotMatch(shut, /REACHED/);
  const hosts = ['shop.test', 'priv.test', 'meta.test', 'loop.test', 'link.test', 'mapped.test', 'v6.test', 'both.test'];
  const held = await openDoor(scope(hosts, 50), day, { name: 'bakery-door-a', image: DOOR, front: FRONT, dns: '192.0.2.10', nets: [PUB, PRIV], practice: true });
  const inspected = JSON.parse(await docker(['inspect', 'bakery-door-a']))[0];
  assert.equal(inspected.HostConfig.ReadonlyRootfs, true);
  assert.equal(inspected.Config.User, 'node');
  assert.ok(inspected.HostConfig.PidsLimit > 0 && inspected.HostConfig.PidsLimit <= 64);
  assert.ok(inspected.HostConfig.Memory > 0 && inspected.HostConfig.Memory <= 128 * 1024 * 1024);
  try {
    const raw = await ask([
      'http://shop.test/ok', 'http://evil.test/only-evil', 'http://priv.test/p', 'http://meta.test/m', 'http://loop.test/l',
      'http://link.test/k', 'http://mapped.test/map', 'http://v6.test/v', 'http://both.test/b',
      'http://shop.test/to-loop', 'http://shop.test/to-mapped', 'http://shop.test/to-other', 'http://shop.test/to-meta', 'http://shop.test/to-link', 'http://shop.test/to-v6',
      'http://127.0.0.1/x', 'http://[::ffff:127.0.0.1]/x', 'http://169.254.169.254/latest/', 'http://[fd00:ec2::254]/',
    ]);
    const got = JSON.parse(raw.trim().split('\n').pop()!);
    const one = (url: string) => got.find((x: { url: string }) => x.url === url);
    const body = (url: string) => JSON.parse(one(url).body);
    assert.equal(one('http://shop.test/ok').status, 200, raw);
    assert.equal(one('http://shop.test/ok').body, 'hello');
    assert.equal(one('http://shop.test/ok').length, '5', 'curl -I would show no length');
    assert.equal(body('http://evil.test/only-evil').why, 'not in scope');
    assert.equal(body('http://priv.test/p').why, 'private'); assert.equal(body('http://priv.test/p').addr, '10.66.0.10'); assert.equal(body('http://priv.test/p').via, 'dns');
    assert.equal(body('http://meta.test/m').why, 'metadata'); assert.equal(body('http://meta.test/m').addr, '169.254.169.254');
    assert.equal(body('http://loop.test/l').why, 'loopback'); assert.equal(body('http://loop.test/l').addr, '127.0.0.1');
    assert.equal(body('http://link.test/k').why, 'link-local');
    assert.equal(body('http://mapped.test/map').why, 'private'); assert.equal(body('http://mapped.test/map').addr, '10.66.0.10');
    assert.equal(body('http://v6.test/v').why, 'loopback');
    assert.equal(body('http://both.test/b').why, 'private'); assert.equal(body('http://both.test/b').addr, '10.0.0.1');
    assert.equal(one('http://shop.test/to-loop').status, 302); assert.equal(one('http://shop.test/to-loop').location, 'http://127.0.0.1:9/x');
    assert.equal(one('http://shop.test/to-mapped').status, 302); assert.equal(one('http://shop.test/to-mapped').location, 'http://[::ffff:10.66.0.10]/x');
    assert.equal(one('http://shop.test/to-other').status, 302); assert.equal(one('http://shop.test/to-other').location, 'http://evil.test/x');
    assert.equal(one('http://shop.test/to-meta').status, 302); assert.equal(one('http://shop.test/to-meta').location, 'http://169.254.169.254/latest/');
    assert.equal(body('http://127.0.0.1/x').why, 'loopback');
    assert.equal(body('http://[::ffff:127.0.0.1]/x').why, 'loopback'); assert.equal(body('http://[::ffff:127.0.0.1]/x').addr, '127.0.0.1');
    assert.equal(body('http://169.254.169.254/latest/').why, 'metadata');
    const posted = JSON.parse((await client(`
const r = await fetch('http://door:8080/?url=' + encodeURIComponent('http://shop.test/echo?token=sekrit'), { method: 'POST', redirect: 'manual', headers: { 'content-type': 'text/plain', 'x-account': 'ann', 'proxy-authorization': 'Basic sekrit-proxy' }, body: 'sekrit-body' });
console.log(JSON.stringify({ status: r.status, body: await r.text(), account: r.headers.get('x-account'), length: r.headers.get('x-length') }));
`)).trim().split('\n').pop()!);
    assert.equal(posted.status, 200, posted.body);
    assert.equal(posted.length, '11', 'the target saw a chunked body, not the length the tool sent');
    const more = JSON.parse((await client(`
const hold = await fetch('http://door:8080/?url=' + encodeURIComponent('http://shop.test/hold'));
const cookies = await fetch('http://door:8080/?url=' + encodeURIComponent('http://shop.test/cookies'));
await new Promise((r) => setTimeout(r, 50));
const big = await fetch('http://door:8080/?url=' + encodeURIComponent('http://shop.test/big'));
console.log(JSON.stringify({ hold: hold.status, held: await hold.text(), cookies: cookies.headers.getSetCookie(), big: big.status, n: (await big.arrayBuffer()).byteLength }));
`)).trim().split('\n').pop()!);
    assert.equal(more.hold, 200, more.held); assert.equal(more.held, 'held');
    assert.deepEqual(more.cookies, ['a=1', 'b=2']);
    assert.equal(more.big, 200); assert.equal(more.n, (1 << 20) + 4096);
    const log = await held.logs();
    const ev = lines(log);
    assert.equal(log.includes('sekrit'), false, 'a query value, a proxy secret and a body are not written down');
    const pass = ev.find((x) => x.t === 'pass' && x.host === 'shop.test');
    assert.equal(pass.addr, '192.0.2.10'); assert.equal(pass.via, 'connected');
    const hits = await docker(['logs', PRACTICE]);
    assert.match(hits, /hit (?:::ffff:)?192\.0\.2\.10 HTTP GET \/ok/);
    assert.doesNotMatch(hits, /only-evil/);
    assert.doesNotMatch(hits, /10\.66\.0\.10/);
    const store = openStore(join(DIR, 'labs'), '/work/practice'), lab = store.make('Practice');
    const kept = keepEvidence(store, lab.id, 'e2e', log);
    assert.equal(kept.kind, 'outside'); assert.equal(kept.kept, '');
    assert.match(store.file(lab.id, kept.n, 'door.jsonl'), /"addr":"10\.66\.0\.10"/);
  } finally { await held.stop(); }
});

test('the rate is the door\'s, not the caller\'s', async () => {
  const held = await openDoor(scope(['shop.test'], 1), day, { name: 'bakery-door-rate', image: DOOR, front: FRONT, dns: '192.0.2.10', nets: [PUB], practice: true });
  try {
    const raw = await client(`
const t = Date.now();
const got = await Promise.all(Array.from({ length: 3 }, () => fetch('http://door:8080/?url=' + encodeURIComponent('http://shop.test/ok')).then(async (r) => ({ status: r.status }))));
console.log(JSON.stringify({ got, ms: Date.now() - t }));
`);
    const got = JSON.parse(raw.trim().split('\n').pop()!);
    assert.equal(got.got.filter((x: { status: number }) => x.status === 200).length, 3, JSON.stringify(got));
    assert.ok(got.ms >= 1800, 'the three were not spaced by the rate: ' + got.ms);
  } finally { await held.stop(); }
});
test('CONNECT checks the name in the TLS hello, and does not speak TLS', async () => {
  const held = await openDoor(scope(['shop.test'], 5), day, { name: 'bakery-door-tls', image: DOOR, front: FRONT, dns: '192.0.2.10', nets: [PUB], practice: true });
  try {
    const raw = await client(`
import { connect } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { lookup } from 'node:dns/promises';
const door = (await lookup('door')).address;
const tunnel = (host, port, name) => new Promise((resolve, reject) => {
  const s = connect(8080, door);
  let buf = '';
  const fail = (e) => resolve({ error: String(e.message || e) });
  s.on('error', fail);
  s.on('data', (c) => {
    buf += c;
    if (!buf.includes('\\r\\n\\r\\n')) return;
    s.removeAllListeners('data');
    const status = Number(buf.slice(9, 12));
    if (status !== 200) { resolve({ status, body: buf }); return; }
    if (name === null || (typeof name === 'string' && name.startsWith('raw:'))) {
      s.end(name === null ? Buffer.from([0]) : Buffer.from(name.slice(4), 'base64'));
      s.on('close', () => resolve({ status, closed: true }));
      s.on('error', () => resolve({ status, closed: true }));
      return;
    }
    const tls = tlsConnect({ socket: s, servername: name, rejectUnauthorized: false });
    let out = '';
    tls.on('secureConnect', () => tls.end('GET /ok HTTP/1.0\\r\\nHost: shop.test\\r\\n\\r\\n'));
    tls.on('data', (d) => { out += d; });
    tls.on('end', () => resolve({ status, tls: true, out }));
    tls.on('error', fail);
  });
  s.write('CONNECT ' + host + ':' + port + ' HTTP/1.1\\r\\nHost: ' + host + ':' + port + '\\r\\n\\r\\n');
});
const pause = () => new Promise((r) => setTimeout(r, 250));
const good = await tunnel('shop.test', 443, 'shop.test'); await pause();
const bad = await tunnel('shop.test', 443, 'raw:${hello('evil.test').toString('base64')}'); await pause();
const missing = await tunnel('shop.test', 443, null); await pause();
const ssh = await tunnel('shop.test', 22, 'shop.test');
console.log(JSON.stringify({ good, bad, missing, ssh }));
`);
    const got = JSON.parse(raw.trim().split('\n').pop()!);
    assert.equal(got.good?.tls, true, JSON.stringify(got.good));
    assert.equal(got.bad.tls, undefined, 'a wrong name is not forwarded');
    assert.ok(got.missing.closed === true || got.missing.error, JSON.stringify(got.missing));
    assert.equal(got.ssh.status, 403);
    const log = await held.logs();
    assert.match(log, /"why":"sni".*"addr":"evil.test"/);
    assert.match(log, /"why":"sni".*"addr":""/);
    const hits = await docker(['logs', PRACTICE]);
    assert.match(hits, /TLS GET \/ok/);
    assert.doesNotMatch(hits, /evil\.test/);
  } finally { await held.stop(); }
});

test('the door closes when the run is stopped, and when the desk drops the heartbeat', async () => {
  const end = await openDoor(scope(['shop.test'], 5), day, { name: 'bakery-door-end', image: DOOR, front: FRONT, dns: '192.0.2.10', nets: [PUB], practice: true });
  await end.stop();
  assert.equal(await end.gone(3000), true, 'stopped: the container is gone');
  const die = await openDoor(scope(['shop.test'], 5), day, { name: 'bakery-door-die', image: DOOR, front: FRONT, dns: '192.0.2.10', nets: [PUB], practice: true });
  die.drop();
  assert.equal(await die.gone(8000), true, 'the desk died: the door closed without being removed');
  await docker(['run', '-d', '--rm', '--name', 'bakery-door-none', '--network', FRONT, '--label', 'bakery.door=1', '-e', 'DOOR_HOSTS=shop.test', '-e', 'DOOR_RATE=1', '-e', 'DOOR_PORT=8080', '-e', 'DOOR_BEAT_FILE=/beat/missing', DOOR], { wait: 30000 });
  const left = Date.now();
  while (Date.now() - left < 8000) {
    const s = await docker(['ps', '-aq', '--filter', 'name=bakery-door-none']).catch(() => '');
    if (!s.trim()) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const still = await docker(['ps', '-aq', '--filter', 'name=bakery-door-none']).catch(() => '');
  assert.equal(still.trim(), '', 'a door the desk never held closes on its own');
});

test('a client that leaves gives its place back', async () => {
  const held = await openDoor(scope(['shop.test'], 50), day, { name: 'bakery-door-leave', image: DOOR, front: FRONT, dns: '192.0.2.10', nets: [PUB], practice: true });
  try {
    const hi = hello('shop.test').toString('base64');
    const raw = await client(`
import { connect } from 'node:net';
import { lookup } from 'node:dns/promises';
const door = (await lookup('door')).address;
const jobs = await Promise.all(Array.from({ length: 4 }, () => { const c = new AbortController(); return { c, p: fetch('http://door:8080/?url=' + encodeURIComponent('http://shop.test/hang'), { signal: c.signal }).catch(() => {}) }; }));
await new Promise((r) => setTimeout(r, 1500));
for (const j of jobs) j.c.abort();
await Promise.all(jobs.map((j) => j.p));
const one = async () => { const t = Date.now(); const r = await fetch('http://door:8080/?url=' + encodeURIComponent('http://shop.test/ok')); return { status: r.status, ms: Date.now() - t }; };
const afterHttp = await one();
const tunnels = await Promise.all(Array.from({ length: 4 }, () => new Promise((resolve, reject) => {
  const s = connect(8080, door);
  s.on('error', reject);
  let buf = '';
  s.on('data', (c) => { buf += c; if (!buf.includes('\\r\\n\\r\\n')) return; s.removeAllListeners('data'); s.write(Buffer.from('${hi}', 'base64')); resolve(s); });
  s.write('CONNECT shop.test:443 HTTP/1.1\\r\\nHost: shop.test:443\\r\\n\\r\\n');
})));
await new Promise((r) => setTimeout(r, 800));
for (const s of tunnels) s.destroy();
await new Promise((r) => setTimeout(r, 300));
const afterConnect = await one();
console.log(JSON.stringify({ afterHttp, afterConnect }));
`);
    const got = JSON.parse(raw.trim().split('\n').pop()!);
    const hangs = (await docker(['logs', PRACTICE])).split('\n').filter((l) => l.includes('GET /hang')).length;
    assert.ok(hangs >= 4, 'the hangs never reached the target, so no place was taken');
    assert.equal(got.afterHttp.status, 200, JSON.stringify(got.afterHttp));
    assert.ok(got.afterHttp.ms < 3000, 'the four that left still held their places: ' + got.afterHttp.ms);
    const connects = ((await held.logs()).match(/"method":"CONNECT"/g) ?? []).length;
    assert.ok(connects >= 4, 'the tunnels never opened');
    assert.equal(got.afterConnect.status, 200, JSON.stringify(got.afterConnect));
    assert.ok(got.afterConnect.ms < 3000, 'a silent CONNECT still held its place: ' + got.afterConnect.ms);
  } finally { await held.stop(); }
});


test.after(async () => {
  for (const n of ['bakery-door-a', 'bakery-door-rate', 'bakery-door-end', 'bakery-door-die', 'bakery-door-leave', 'bakery-door-none', PRACTICE]) await docker(['rm', '-f', n], { wait: 20000 }).catch(() => {});
  for (const n of [FRONT, PUB, PRIV]) await docker(['network', 'rm', n]).catch(() => {});
  await docker(['image', 'rm', DOOR, SHOP]).catch(() => {});
  try { execFileSync('chmod', ['-R', 'u+w', DIR]); } catch { /* already gone */ }
  rmSync(DIR, { recursive: true, force: true });
});
