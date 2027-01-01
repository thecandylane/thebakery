// node --test desk/app-net.check.ts: the way of an app to the internet (app-net.ts), from the book of apps on. Real calls over a real wire to servers on this machine that stand for the internet:
// find gives each made-up name its made-up addresses, dial leads an address that was let through to the server that stands for it. What was let through is written down, so nothing is let through unseen.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { RequestListener } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { networkInterfaces, tmpdir } from 'node:os';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { fits, netDoor, readAddress, readAsk } from './app-net.ts';
import type { Dial } from './app-net.ts';
import { appsIn } from './apps.ts';
import { THE_OWNER } from './may.ts';

const APP = join(import.meta.dirname, 'e2e/try-apps/net'), OUT = '93.184.216.34', ALL = ['net:example.com', 'net:www.iana.org', 'typed:own', 'server'];
interface X { apps: Awaited<ReturnType<typeof appsIn>>; dir: string; port: number; get(b: object): Promise<any>; press(b: object): Promise<any>; dialled: string[]; asked: string[]; seen: any[]; logged: any[][]; names: Record<string, string[] | (() => string[])>; ask: { go?: (what: string, args: unknown) => Promise<unknown> } }
const setup = async (serve: RequestListener, go: (x: X) => Promise<void>, o: { limits?: object; dial?: (a: string, p: number, u: URL) => Dial; grants?: string[] } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'app-net-')), dialled: string[] = [], asked: string[] = [], seen: any[] = [], logged: any[][] = [], ask: X['ask'] = {}, names: X['names'] = { 'example.com': [OUT], 'www.iana.org': ['192.0.43.8'] };
  const out = createServer((q, a) => { seen.push({ method: q.method, url: q.url, headers: q.headers }); serve(q, a); }); await new Promise<void>((r) => out.listen(0, '127.0.0.1', r)); const port = (out.address() as AddressInfo).port;
  const net = netDoor({ shut: () => [47911], limits: o.limits, find: async (h) => { asked.push(h); const n = names[h]; if (!n) throw Object.assign(new Error(h), { code: 'NONAME' }); return (typeof n === 'function' ? n() : n).map((address) => ({ address })); }, dial: o.dial ?? ((a, p, u) => { dialled.push(`${a}:${p}`); return a === '127.0.0.1' ? { host: a, port: p, tls: false } : { host: '127.0.0.1', port, tls: false }; }) });
  const apps = await appsIn({ data: join(dir, 'data'), own: join(dir, 'own'), log: (...a) => { logged.push(a); }, read: {}, net, run: { call: async (app) => { ask.go = app.ask; return null; }, stop() {} } });
  const l = await apps.press({ op: 'look', path: APP }) as any; await apps.press({ op: 'install', token: l.token, grants: o.grants ?? ALL });
  try { await go({ apps, dir, port, dialled, asked, seen, logged, names, ask, press: (b) => apps.press({ id: 'try.net', ...b }), get: (args) => apps.call('try.net', 'bakery.fetch', { args }, THE_OWNER) }); } finally { out.closeAllConnections(); out.close(); rmSync(dir, { recursive: true, force: true }); }
};
const E = 'https://example.com', refused = (x: X, host: string) => x.logged.some(([who, what, on, ok]) => who.id === 'try.net' && ['net', 'typed'].includes(what) && on === host && ok === false);

test('a host of its manifest answers, by text and by bytes, and what the app may not say itself is left out', () => setup((q, a) => { a.writeHead(201, { 'x-one': '1', 'set-cookie': 'a=b' }); a.end(q.method === 'POST' ? 'got' : Buffer.from([0, 255, 1])); }, async (x) => {
  const r = await x.get({ url: `${E}/a?b=c#d`, headers: { Accept: 'text/plain', Host: 'evil.example', Origin: 'http://127.0.0.1:47911', Cookie: 'k=v', 'Proxy-Authorization': 'x' }, bytes: true });
  assert.deepEqual([r.status, r.body, r.headers['x-one'], r.headers['set-cookie']], [201, 'AP8B', '1', undefined]); const h = x.seen[0]; assert.equal(h.url, '/a?b=c'); assert.deepEqual([h.headers.host, h.headers.accept, h.headers.origin, h.headers.cookie, h.headers['proxy-authorization']], ['example.com', 'text/plain', undefined, undefined, undefined]);
  assert.equal((await x.get({ url: E, method: 'post', body: 'hello' })).body, 'got'); assert.deepEqual(x.dialled, [`${OUT}:443`, `${OUT}:443`]);
  assert.ok(x.logged.some(([, what, on, ok]) => what === 'net' && on === 'example.com' && ok)); assert.ok(!JSON.stringify(x.logged).includes('b=c'), 'the log has the host and never the address');
}));
test('not granted, not in the manifest, another way to write it, or not https: nothing is looked up and nothing dialled', () => setup((_q, a) => a.end('in'), async (x) => {
  for (const url of ['https://example.org/', 'https://www.example.com/', 'https://example.com.evil.example/', 'https://example.com@evil.example/', 'https://example.com./', 'http://example.com/', 'https://example.com:8443/', 'https://user:pass@example.com/', 'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://localhost/', 'https://[::1]/', 'https://[::ffff:127.0.0.1]/', 'file:///etc/hosts', 'data:,x', 'ftp://example.com/', 'example.com', '', 7]) await assert.rejects(x.get({ url }), () => true, String(url));
  assert.deepEqual([x.dialled, x.asked, x.seen], [[], [], []]); assert.ok(refused(x, 'example.org') && refused(x, '127.0.0.1'), 'and written down');
  await x.press({ op: 'grant', right: 'net:example.com', on: false }); await assert.rejects(x.get({ url: E }), /Not granted: net example\.com/); assert.ok(refused(x, 'example.com')); await x.press({ op: 'grant', right: 'net:example.com', on: true }); assert.equal((await x.get({ url: E })).body, 'in', 'the control');
  await x.press({ op: 'on', on: false }); await assert.rejects(x.get({ url: E }), /off/);
}));
test('a name that leads into this machine or a private network is refused, also when it did not a moment ago', () => setup((_q, a) => a.end('in'), async (x) => {
  const own = Object.values(networkInterfaces()).flat().find((n) => n?.family === 'IPv4' && !n.internal)?.address;
  for (const ip of ['127.0.0.1', '127.9.9.9', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::ffff:10.0.0.1', 'fe80::1', 'fd00::1', ...(own ? [own] : [])]) { x.names['example.com'] = [ip]; await assert.rejects(x.get({ url: E }), /private network/, ip); }
  assert.deepEqual(x.dialled, []); x.names['example.com'] = ['10.0.0.1', OUT]; await x.get({ url: E }); assert.deepEqual(x.dialled, [`${OUT}:443`], 'of several only a public one');
  let n = 0; x.names['example.com'] = () => (n++ ? ['127.0.0.1'] : [OUT]); await x.get({ url: E }); assert.equal(n, 1, 'one lookup for one hop: what was checked is what is dialled'); await assert.rejects(x.get({ url: E }), /private network/); assert.equal(x.dialled.length, 2);
  delete x.names['example.com']; await assert.rejects(x.get({ url: E }), /No such name/);
}));
test('sent on: each hop is a new question, to the rights and to the name', () => setup((q, a) => { const to = new URL(q.url!, 'http://x').searchParams.get('to'); if (to) { a.writeHead(Number(new URL(q.url!, 'http://x').searchParams.get('code') ?? 302), { location: to }); a.end(); } else a.end(`${q.method} ${q.headers.host} ${q.headers.authorization ?? '-'}`); }, async (x) => {
  const on = (to: string, more = {}, code = 302) => x.get({ url: `${E}/?code=${code}&to=${encodeURIComponent(to)}`, ...more });
  assert.equal((await on('/end')).body, 'GET example.com -', 'the control'); assert.equal((await on('https://www.iana.org/', { headers: { authorization: 'mine' } })).body, 'GET www.iana.org -', 'to another host it may go to, without the sign-in'); assert.equal((await on('/end', { headers: { authorization: 'mine' } })).body, 'GET example.com mine');
  assert.equal((await on('/end', { method: 'POST', body: 'x' })).body, 'GET example.com -'); assert.equal((await on('/end', { method: 'POST', body: 'x' }, 307)).body, 'POST example.com -');
  const before = x.dialled.length; for (const to of ['https://evil.example/', 'http://127.0.0.1/', `http://127.0.0.1:${x.port}/`, 'http://localhost/', 'https://192.168.1.1/', 'http://169.254.169.254/latest/meta-data', 'http://example.com/', 'https://example.com:22/', 'https://a:b@example.com/', 'file:///etc/hosts', 'https://[::1]/', '//evil.example/']) await assert.rejects(on(to), () => true, to);
  assert.equal(x.dialled.length - before, 12, 'only the first hop of each went out'); assert.ok(refused(x, 'evil.example') && refused(x, '127.0.0.1'));
  x.names['www.iana.org'] = ['192.168.1.1']; await assert.rejects(on('https://www.iana.org/'), /private network/, 'a granted host that leads inside by then'); await assert.rejects(on(`${E}/?to=${encodeURIComponent(`${E}/?to=/`)}`.replace('to=/', 'to=/')).then(async () => { throw new Error('one end'); }), /one end/);
}));
test('sent on without end, too big, packed to be huge, too slow, too many: each is ended', () => setup((q, a) => {
  if (q.url === '/loop') { a.writeHead(302, { location: '/loop' }); a.end(); } else if (q.url === '/big') { a.write('x'.repeat(5000)); a.end('x'.repeat(6000)); } else if (q.url === '/bomb') { a.writeHead(200, { 'content-encoding': 'gzip' }); a.end(gzipSync('x'.repeat(1e6))); } else if (q.url === '/zip') { a.writeHead(200, { 'content-encoding': 'gzip' }); a.end(gzipSync('small')); }
  else if (q.url === '/bad') { a.writeHead(200, { 'content-encoding': 'gzip' }); a.end('not packed'); } else if (q.url === '/drip') { a.writeHead(200); const t = setInterval(() => a.write('.'), 50); a.on('close', () => clearInterval(t)); } else if (q.url !== '/never') a.end('ok');
}, async (x) => {
  for (const [p, why] of [['/loop', /too often/], ['/big', /too big/], ['/bomb', /too big/], ['/bad', /could not be read/], ['/drip', /too long/], ['/never', /too long/]] as const) await assert.rejects(x.get({ url: E + p }), why, p);
  assert.equal((await x.get({ url: `${E}/zip` })).body, 'small'); await assert.rejects(x.get({ url: E, method: 'POST', body: 'x'.repeat(1_000_001) }), /too big/i);
  const many = await Promise.allSettled(Array.from({ length: 5 }, () => x.get({ url: `${E}/never` }))); assert.equal(many.filter((r) => r.status === 'rejected' && /Too many/.test(r.reason.message)).length, 3, 'two at once');
  let n = 0; for (; n < 40; n++) if (await x.get({ url: E }).then(() => false, (e) => /Too many/.test(e.message))) break; assert.ok(n > 5 && n < 40, 'and so many a minute');
}, { limits: { down: 10_000, time: 400, once: 2, minute: 20 } }));
test('a right taken back ends the call that is under way, and nothing of its answer comes', () => setup((q, a) => { if (q.url === '/slow') { a.writeHead(200); a.write('first'); } else a.end('ok'); }, async (x) => {
  const cases: [string, object, object][] = [['its right', { url: `${E}/slow` }, { op: 'grant', right: 'net:example.com', on: false }], ['the app off', { url: `${E}/slow` }, { op: 'on', on: false }], ['the typed right', { at: 'own' }, { op: 'grant', right: 'typed:own', on: false }], ['another address', { at: 'own' }, { op: 'address', right: 'typed:own', address: 'https://www.iana.org' }]];
  for (const [what, call, then] of cases) {
    for (const right of ALL) await x.press({ op: 'grant', right, on: true }); await x.press({ op: 'on', on: true }); await x.press({ op: 'address', right: 'typed:own', address: `${E}/slow` });
    const n = x.seen.length, p = x.get(call), at = Date.now(); p.catch(() => {}); while (x.seen.length === n) await new Promise((r) => setTimeout(r, 5)); await new Promise((r) => setTimeout(r, 50)); await x.press(then); await assert.rejects(p, /any more|changed/, what); assert.ok(Date.now() - at < 2000, what);
  }
  await x.press({ op: 'grant', right: 'net:example.com', on: true }); const p = x.get({ url: `${E}/slow` }); p.catch(() => {}); await new Promise((r) => setTimeout(r, 50)); await x.press({ op: 'grant', right: 'net:www.iana.org', on: false }); await assert.rejects(Promise.race([p, new Promise((_y, n) => setTimeout(() => n(new Error('goes on')), 200))]), /goes on/, 'another right taken back leaves it'); await x.press({ op: 'remove' }); await assert.rejects(p, /any more/);
}));
test('what the owner types: that address alone, never told to the app, a private one only by its number', () => setup((q, a) => { if (q.url === '/away') { a.writeHead(302, { location: 'http://127.0.0.1:1/' }); a.end(); } else a.end(`at ${q.url}`); }, async (x) => {
  const type = (address: string) => x.press({ op: 'address', right: 'typed:own', address }); await assert.rejects(x.get({ at: 'own' }), /No address yet/);
  const near = `http://127.0.0.1:${x.port}`; await type(`${near}/cal/secret-9.ics?k=1`); assert.equal((await x.get({ at: 'own' })).body, 'at /cal/secret-9.ics?k=1'); assert.equal((await x.get({ at: 'own', path: '/api/states' })).body, 'at /api/states'); assert.equal((await x.get({ at: 'own', path: 'other' })).body, 'at /cal/other');
  assert.ok(!JSON.stringify([x.apps.list(), x.logged]).includes('secret-9'), 'neither the list nor the log has it'); assert.equal(x.apps.list().apps[0]!.rights.find((r) => r.right === 'typed:own')!.at, `127.0.0.1:${x.port}`); assert.ok(JSON.parse(readFileSync(join(x.dir, 'data/apps.json'), 'utf8')).apps['try.net'].addresses.own, 'it is the desk that keeps it');
  await assert.rejects(x.get({ url: `${near}/` }), /Not granted/, 'typed for one right is not a right to the host by address');
  for (const path of ['//evil.example/', 'https://evil.example/', '\\\\evil.example', '/\\evil.example', '/a b', 'javascript:x', 7]) await assert.rejects(x.get({ at: 'own', path }), /Not a path/, String(path)); await assert.rejects(x.get({ at: 'own', path: '/away' }), /another host/, 'the same machine, another port'); for (const at of ['gone', '__proto__', '', null]) await assert.rejects(x.get({ at }));
  await type(`localhost:${x.port}`.replace(/^/, 'http://')); assert.equal((await x.get({ at: 'own' })).body, 'at /'); for (const a of ['http://127.0.0.1:47911/live/apps', 'http://localhost:47911', 'http://127.8.8.8:47911', ...Object.values(networkInterfaces()).flat().filter((n) => n?.family === 'IPv4').map((n) => `http://${n!.address}:47911`)]) { await type(a); await assert.rejects(x.get({ at: 'own' }), /desk’s own/, a); }
  x.names['home.example.net'] = ['192.168.1.20']; await type('http://home.example.net:8123'); await assert.rejects(x.get({ at: 'own' }), /private network/, 'a name for a private address is not that address'); x.names['nas.local'] = ['192.168.1.20']; await type('http://nas.local'); await assert.rejects(x.get({ at: 'own' }), /private network/);
  const n = x.dialled.length; await type('http://192.168.1.20:8123/x'); await x.get({ at: 'own' }); assert.equal(x.dialled[n], '192.168.1.20:8123', 'its number is'); await type(''); await assert.rejects(x.get({ at: 'own' }), /No address yet/); await assert.rejects(x.press({ op: 'address', right: 'net:example.com', address: near }), /did not ask/);
}));
test('an address is read strictly', () => {
  assert.equal(readAddress(' webcal://cal.example.net/a.ics '), 'https://cal.example.net/a.ics'); assert.equal(readAddress('cal.example.net'), 'https://cal.example.net/'); for (const a of ['', 7, 'ftp://x.example.net', 'javascript:alert(1)', 'https://a:b@x.example.net', 'http://[::1]/', 'http://0.0.0.0/', 'http://255.255.255.255', 'http://', 'x'.repeat(3000)]) assert.throws(() => readAddress(a), () => true, String(a));
  for (const [to, typed, yes] of [['https://a.net/x', 'http://a.net/', true], ['http://a.net/', 'https://a.net/', false], ['https://a.net:444/', 'https://a.net/', false], ['https://b.a.net/', 'https://a.net/', false], ['https://a.net/', 'http://a.net:8080/', false]] as const) assert.equal(fits(new URL(to), typed), yes, to);
  for (const v of [{ url: E, method: 'CONNECT' }, { url: E, method: 'TRACE' }, { url: E, headers: { 'a b': 'x' } }, { url: E, headers: { a: 'x\r\nHost: y' } }, { url: E, headers: [] }, { url: E, headers: { a: 1 } }, { url: E, body: 'x' }, { url: E, method: 'POST', body: {} }, null]) assert.throws(() => readAsk(v), () => true, JSON.stringify(v));
});
test('its server part asks at the same door, and with the same no', () => setup((_q, a) => a.end('in'), async (x) => {
  await x.apps.call('try.net', 'get', {}, THE_OWNER); assert.equal((await x.ask.go!('fetch', { url: E }) as any).body, 'in'); await assert.rejects(x.ask.go!('fetch', { url: 'https://example.org/' }), /Not granted/); for (const what of ['store', 'bakery.store', '__proto__', 'constructor', '']) await assert.rejects(x.ask.go!(what, {}), /Not known/, what);
  await x.press({ op: 'grant', right: 'net:example.com', on: false }); await assert.rejects(x.ask.go!('fetch', { url: E }), /Not granted/); await x.press({ op: 'on', on: false }); await assert.rejects(x.ask.go!('fetch', { url: E }), /off/);
}));
test('over https the certificate must be the host’s own', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'app-cert-')); try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=example.com', '-addext', 'subjectAltName=DNS:example.com', '-keyout', join(dir, 'k'), '-out', join(dir, 'c')], { stdio: 'ignore' }); const ca = readFileSync(join(dir, 'c'), 'utf8'), s = createSecure({ key: readFileSync(join(dir, 'k')), cert: ca }, (q, a) => a.end(`tls ${(q.socket as any).servername}`)); await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    const port = (s.address() as AddressInfo).port; let trust = true; try { await setup((_q, a) => a.end(), async (x) => { assert.equal((await x.get({ url: E })).body, 'tls example.com'); await assert.rejects(x.get({ url: 'https://www.iana.org/' }), /certificate/, 'another host’s'); trust = false; await assert.rejects(x.get({ url: E }), /certificate/, 'one nobody vouches for'); }, { dial: () => ({ host: '127.0.0.1', port, tls: true, ...(trust ? { ca } : {}) }) }); } finally { s.closeAllConnections(); s.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
