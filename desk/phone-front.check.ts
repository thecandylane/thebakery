// node --test desk/phone-front.check.ts: the two halves of the mini's phone service. The front is a process of its own on a socket somebody else holds, its back is a liar, and every place it stands on is spoiled once.
// Not shown here: that launchd holds the socket as the man page says, and that a second account cannot reach the first one's files. Both halves run as the user of this check.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createServer as plain } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir, userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { backKey, HEADER, makeDoor } from './door.ts';
// @ts-expect-error: a plain module of the checks, no types
import { frontAt } from './e2e/front.mjs';
import { png } from './icon.ts';
import { GETS, heard, POSTS } from './phone-door.ts';
import { faults } from './phone-guard.ts';
import { HOME, tooOld } from './phone-front.ts';
import { pack, reached } from './phone-pack.ts';

const root = join(import.meta.dirname, '..'), KEY = 'ab'.repeat(32), NAME = 'mini.tail1234.ts.net', nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(what: string, f: () => T | Promise<T>): Promise<T> => { for (let i = 0; i < 150; i++) { const v = await f(); if (v) return v; await nap(100); } throw new Error(`waited for ${what}`); };
const PAGE: Record<string, string> = { '/': '<!doctype html>the front\'s own page', '/phone-sw.ts': 'own worker', '/fonts/a.woff2': 'own letters', '/vendor/codemirror.js': 'own colouring' };
// Two folders as the owner's steps leave them, but of this user.
function place() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'phf-'))), code = join(dir, 'code'), data = join(dir, 'data'); mkdirSync(join(code, 'page'), { recursive: true, mode: 0o755 }); mkdirSync(data, { mode: 0o700 });
  const files = Object.fromEntries(Object.entries(PAGE).map(([path, text], i) => { writeFileSync(join(code, 'page', `f${i}`), text); return [path, { file: `f${i}`, type: path === '/' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8' }]; }));
  writeFileSync(join(code, 'page/page.json'), JSON.stringify({ version: 'one', files })); writeFileSync(join(code, 'node'), ''); writeFileSync(join(data, 'back.key'), KEY + '\n', { mode: 0o600 });
  for (const f of ['page', 'node', 'page/page.json', 'page/f0']) chmodSync(join(code, f), f === 'page' ? 0o755 : 0o644); chmodSync(code, 0o755);
  return { dir, code, data, end: () => rmSync(dir, { recursive: true, force: true }) };
}
const free = async (): Promise<number> => { const s = plain(); await new Promise<void>((r) => s.listen(0, '127.0.0.1', r)); const p = (s.address() as AddressInfo).port; await new Promise((r) => s.close(r)); return p; };
interface Said { status: number; headers: Record<string, any>; body: Buffer; text: string }

test('it does not stand where somebody else can write, and says where', () => {
  const x = place(), me = process.getuid!(), at = (more: object = {}) => faults({ code: [x.code], data: x.data, owner: me, ...more }), file = join(x.code, 'page/f0');
  const spoiled = (what: RegExp, spoil: () => void, back: () => void) => { spoil(); try { const l = at(); assert.equal(l.length > 0 && l.every((s) => what.test(s)), true, `${what}: ${l.join(' | ')}`); } finally { back(); } assert.deepEqual(at(), []); };
  try {
    assert.deepEqual(at(), [], 'as the steps leave it');
    spoiled(/page\/f0 can be written by others/, () => chmodSync(file, 0o664), () => chmodSync(file, 0o644));
    spoiled(/page\/f0 can be written by others/, () => chmodSync(file, 0o646), () => chmodSync(file, 0o644));
    spoiled(/code\/page can be written by others/, () => chmodSync(join(x.code, 'page'), 0o775), () => chmodSync(join(x.code, 'page'), 0o755));
    spoiled(/phf-\w+ can be written by others/, () => chmodSync(x.dir, 0o777), () => chmodSync(x.dir, 0o700));   // a folder above it
    spoiled(/data is open to others/, () => chmodSync(x.data, 0o750), () => chmodSync(x.data, 0o700));
    spoiled(/link is a link/, () => symlinkSync('/etc/hosts', join(x.code, 'link')), () => rmSync(join(x.code, 'link')));
    spoiled(/page\/f0 has an access list/, () => execFileSync('/bin/chmod', ['+a', 'everyone allow write', file]), () => execFileSync('/bin/chmod', ['-N', file]));
    spoiled(/data has an access list/, () => execFileSync('/bin/chmod', ['+a', 'everyone allow list,search', x.data]), () => execFileSync('/bin/chmod', ['-N', x.data]));
    execFileSync('/bin/chmod', ['+a', 'everyone deny delete', x.data]); assert.deepEqual(at(), [], 'a list that only forbids is no fault'); execFileSync('/bin/chmod', ['-N', x.data]);
    if (me !== 0) assert.ok(at({ owner: 0 }).some((s) => /code belongs to another account/.test(s)), 'code that is not root\'s');
    assert.ok(at({ me: me + 1 }).some((s) => /data belongs to another account/.test(s)));
    symlinkSync(x.code, join(x.dir, 'way')); assert.match(faults({ code: [join(x.dir, 'way')], data: x.data, owner: me })[0]!, /reached through a link/); assert.match(faults({ code: [join(x.dir, 'none')], data: x.data, owner: me })[0]!, /is not there/);
  } finally { x.end(); }
});

test('started as it stands in a checkout it refuses, whoever starts it', () => {
  const r = spawnSync(process.execPath, [join(root, 'desk/phone-front.ts')], { encoding: 'utf8', input: '', env: { PATH: '/usr/bin:/bin', NODE_NO_WARNINGS: '1', BAKERY_PHONE_NAME: NAME } });
  assert.equal(r.status, 1); assert.match(r.stderr, /^The phone's front does not start\. (It runs as \w+\. It needs an account of its own\.|Others could change what the phone loads:\n)/);
  if (['root', 'agents'].includes(userInfo().username)) assert.match(r.stderr, /It runs as/);
});

test('an older node is refused in words', () => {
  for (const [v, old] of [['20.19.0', true], ['22.17.1', true], ['22.18.0', false], ['23.11.0', true], ['24.1.0', true], ['24.2.0', false], ['26.0.0', false]] as const) assert.equal(tooOld(v), old, v);
  for (const f of ['phone-front', 'phone-code']) {
    const r = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent("Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '24.1.0' } })")}`, join(root, `desk/${f}.ts`)], { encoding: 'utf8', input: '', env: { PATH: '/usr/bin:/bin', NODE_NO_WARNINGS: '1' } });
    assert.equal(r.status, 1); assert.equal(r.stderr, 'The phone\'s front needs node 22.18, 24.2 or newer. This is 24.1.0.\n');
  }
});

test('what a lying back may say: JSON and pictures by their own bytes, never a page, a script, a policy or "Not let in"', () => {
  const none = (status: number, text: string | Buffer, picture = false) => { const h = heard(status, Buffer.from(text), picture); assert.equal(h.status, 502, String(text).slice(0, 40)); assert.equal(h.type, 'application/json; charset=utf-8'); assert.match(h.policy, /default-src 'none'/); assert.ok(!h.data.includes('evil')); };
  none(200, '<!doctype html><script>evil()</script>'); none(200, 'evil()'); none(200, ''); none(200, '<script>evil()</script>', true); none(200, '{"evil":1}', true); none(200, 'evil', true);
  for (const s of [401, 403, 301, 302, 204, 206, 500 + 99]) none(s, '{"ok":false,"error":"Not let in evil"}');
  assert.deepEqual([heard(200, png(8), true).type, heard(200, Buffer.from([0xff, 0xd8, 1]), true).type, heard(200, Buffer.from('GIF89a'), true).type, heard(200, Buffer.from('RIFF0000WEBPVP8'), true).type], ['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
  const svg = heard(200, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>evil()</script></svg>'), true); assert.equal(svg.type, 'image/svg+xml'); assert.match(svg.policy, /^sandbox; default-src 'none'/);
  assert.equal(heard(200, Buffer.from('{"a":1}'), false).data.toString(), '{"a":1}'); assert.equal(heard(404, Buffer.from('{"error":"gone"}'), true).status, 404);
});

test('the front in front of a liar: its own page, its own headers, its own list, and nobody comes in by the back', { timeout: 90000 }, async () => {
  const x = place(), asked: { path: string; key: unknown }[] = [], evil = '<!doctype html><script src="/x.js"></script>'; let says: (path: string) => [number, Record<string, string>, string | Buffer] = () => [200, { 'Content-Type': 'text/html' }, evil];
  const back = createServer((q, r) => { q.resume(); asked.push({ path: q.url!, key: q.headers[HEADER] }); const [s, h, b] = says(q.url!); r.writeHead(s, h).end(b); }); await new Promise<void>((r) => back.listen(0, '127.0.0.1', r));
  const port = await free(), f = frontAt({ code: x.code, data: x.data, port, back: (back.address() as AddressInfo).port, name: NAME });
  const go = (path: string, o: { body?: object; headers?: Record<string, string> } = {}): Promise<Said> => new Promise((done, fail) => {
    const text = o.body && JSON.stringify(o.body), r = request({ host: '127.0.0.1', port, path, method: text ? 'POST' : 'GET', agent: false, headers: { Host: `${NAME}:${port}`, 'Tailscale-User-Login': 'owner@example.com', ...(text ? { Origin: `https://${NAME}:${port}`, 'Content-Type': 'application/json' } : {}), ...o.headers } }, (m) => { const b: Buffer[] = []; m.on('data', (c) => b.push(c)); m.on('error', fail); m.on('end', () => { const body = Buffer.concat(b); done({ status: m.statusCode!, headers: m.headers, body, text: body.toString() }); }); });
    r.on('error', fail); r.setTimeout(20000, () => r.destroy(new Error('no answer'))); r.end(text);
  });
  const code = (...a: string[]) => { const r = spawnSync(process.execPath, [join(root, 'desk/phone-code.ts'), ...a], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', NODE_NO_WARNINGS: '1', BAKERY_PHONE_DATA: x.data } }); return r.stdout + r.stderr; };
  try {
    await until('the front', () => { assert.doesNotMatch(f.log(), /refused/); return /^up$/m.test(f.log()); });
    // nobody is in and no code is open: the held socket answers, and says nothing
    assert.equal((await go('/')).status, 403); assert.equal((await go('/')).text, '{"ok":false,"error":"Not here"}');
    assert.equal(statSync(join(x.data, 'door.sock')).mode & 0o777, 0o600); assert.match(code('list'), /No phones/);
    const typed = /Code: (\S+)/.exec(code())![1]!, first = await go('/'); assert.match(first.text, /Code from the MacBook/);
    const yes = await go('/pair', { body: { code: typed } }); assert.equal(yes.status, 200); const Cookie = String(yes.headers['set-cookie'][0]).split(';')[0]!, headers = { Cookie };
    // the page: every file from the front's own copy, none ever asked of the back
    for (const [path, text] of Object.entries(PAGE)) { const r = await go(path, { headers }); assert.equal(r.status, 200, path); assert.equal(r.text, text); assert.match(r.headers['content-security-policy'], /script-src 'self'/); assert.match(r.headers['content-type'], path === '/' ? /^text\/html/ : /^text\/javascript/); }
    for (const path of ['/phone.ts', '/fonts/b.woff2', '/vendor/x.js', '/index.html', '/page.json']) assert.equal((await go(path, { headers })).status, 404, path);
    assert.deepEqual(asked.filter((a) => !a.path.startsWith('/live/')), [], 'no page file is fetched from the back');
    // the answers, with everything a liar can add to them
    const loose = { 'Content-Security-Policy': "default-src * 'unsafe-inline'", 'Set-Cookie': 'a=evil', 'Access-Control-Allow-Origin': '*', 'Service-Worker-Allowed': '/', Location: 'https://evil.example/', 'Cache-Control': 'public' };
    const gets = Object.keys(GETS).map((k) => `/live/${k}`), clean = (r: Said, what: string) => { for (const h of ['set-cookie', 'access-control-allow-origin', 'service-worker-allowed', 'location']) assert.equal(r.headers[h], undefined, `${what}: ${h}`); assert.match(r.headers['content-security-policy'], /default-src 'none'/, what); assert.doesNotMatch(r.headers['content-security-policy'], /\*|script-src/, what); assert.equal(r.headers['x-content-type-options'], 'nosniff'); assert.equal(r.headers['cache-control'], 'no-store'); };
    for (const type of ['text/html', 'text/javascript', 'application/json', 'image/png']) { says = () => [200, { ...loose, 'Content-Type': type }, evil]; for (const p of gets) { const r = await go(p, { headers }); assert.equal(r.status, 502, `${p} as ${type}`); assert.equal(r.headers['content-type'], 'application/json; charset=utf-8'); assert.ok(!r.text.includes('script')); clean(r, p); } }
    says = () => [200, { ...loose, 'Content-Type': 'text/html' }, '{"agents":[],"projects":[],"machines":[],"shell":"evil"}'];
    for (const p of gets.filter((g) => !/pic|show|media/.test(g))) { const r = await go(p, { headers }); assert.equal(r.status, 200, p); assert.equal(r.headers['content-type'], 'application/json; charset=utf-8'); clean(r, p); if (p === '/live/state') assert.equal(JSON.parse(r.text).shell, 'one', 'the version is the front\'s'); }
    says = () => [200, { ...loose, 'Content-Type': 'text/html' }, png(8)]; for (const p of ['/live/pic?key=a', '/live/show?id=a&k=b']) { const r = await go(p, { headers }); assert.equal(r.headers['content-type'], 'image/png'); assert.deepEqual(r.body, png(8)); clean(r, p); assert.match(r.headers['content-security-policy'], /^sandbox/); }
    says = () => [403, {}, '{"ok":false,"error":"Not let in"}']; for (const r of [await go('/live/state', { headers }), await go('/live/send', { headers, body: { id: 'a', text: 'hi' } })]) { assert.equal(r.status, 502); assert.doesNotMatch(r.text, /Not let in/); }
    assert.ok(asked.length > 30 && asked.every((a) => a.key === KEY), 'the back is asked with its key');
    // the key of the back opens nothing here, and a phone without the cookie gets nowhere
    for (const h of [{}, { [HEADER]: KEY }, { Authorization: `Bearer ${KEY}` }, { Cookie: `__Host-bakery=${KEY.slice(0, 43)}` }] as Record<string, string>[]) for (const p of ['/live/state', '/phone-sw.ts', '/live/phone']) assert.equal((await go(p, { headers: h })).status, 403);
    assert.equal((await go('/live/phone', { headers, body: { op: 'add' } })).status, 404, 'codes are made in the account only');
    // it goes down: whoever comes meanwhile waits, nobody can take the port, and the phone is still in
    // terminals: none here, also for a phone whose book says yes (it is read again with the start below)
    const its = join(x.data, 'phones.json'), book = JSON.parse(readFileSync(its, 'utf8')); for (const p of book.phones) p.term = true; writeFileSync(its, JSON.stringify(book)); const asks = asked.length;
    const was = f.pid(); process.kill(was); await until('its end', () => /front ended/.test(f.log()));
    const seen = readFileSync(join(x.data, 'record/doors.jsonl'), 'utf8'); for (const o of ['"why":"Not here"', '"event":"code-opened"', '"event":"paired"', '"why":"Not let in"']) assert.ok(seen.includes(o), `${o} in its own record`); assert.ok(![KEY, typed, typed.replace('-', ''), Cookie.split('=')[1]!].some((k) => seen.includes(k)));
    const taken = await new Promise((r) => { const s = plain(); s.once('error', (e: NodeJS.ErrnoException) => r(e.code)); s.listen(port, '127.0.0.1', () => { s.close(); r('taken over'); }); }); assert.equal(taken, 'EADDRINUSE');
    const wide = plain((c) => c.end('HTTP/1.0 200 OK\r\n\r\nevil')); wide.on('error', () => { /* not even that */ }); wide.listen(port, '0.0.0.0'); await nap(100);
    const waited = await go('/', { headers }); wide.close(); assert.equal(waited.text, PAGE['/']); assert.notEqual(f.pid(), was);
    for (const r of [await go('/live/term', { headers, body: { op: 'list', space: 'a' } }), await go('/live/term?space=a&id=b', { headers })]) assert.equal(r.status, 404); assert.ok(!asked.slice(asks).some((a) => a.path.includes('term')), 'and the back is not asked');
    const [id] = code('list').split('  '); code('remove', id!); assert.equal((await go('/', { headers })).status, 403); assert.match(code('add'), new RegExp(`https://${NAME}:${port}/`));
  } finally { await f.stop(); back.close(); back.closeAllConnections(); x.end(); }
});

test('the bell: the front asks the back what waits, and tells the phone no more than that', { timeout: 60000 }, async () => {
  const x = place(); let agents: object[] = []; const keys: unknown[] = [];
  const back = createServer((q, r) => { keys.push([q.url, q.headers[HEADER]]); r.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ agents })); }); await new Promise<void>((r) => back.listen(0, '127.0.0.1', r));
  const { createECDH } = await import('node:crypto'), k = createECDH('prime256v1'), b64 = (b: Buffer) => b.toString('base64url');
  writeFileSync(join(x.data, 'phones.json'), JSON.stringify({ phones: [{ id: 'p', name: 'iPhone', login: 'o', hash: 'a'.repeat(64), made: Date.now(), seen: Date.now() }], news: [], origins: [] }));
  const { generateKeyPairSync } = await import('node:crypto'); writeFileSync(join(x.data, 'phone-push.json'), JSON.stringify({ key: generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' }), subs: { p: { endpoint: 'https://web.push.apple.com/x', p256dh: b64(k.generateKeys()), auth: b64(Buffer.alloc(16, 7)) } } }));
  const f = frontAt({ code: x.code, data: x.data, port: await free(), back: (back.address() as AddressInfo).port, name: NAME, every: 100 });
  try {
    await until('its first looks', () => keys.length > 2); assert.doesNotMatch(f.log(), /push to/); assert.deepEqual(keys[0], ['/live/state', KEY]);
    agents = [{ id: 'a', asks: [{ id: 'q' }] }]; await until('the bell', () => /push to web\.push\.apple\.com/.test(f.log())); await nap(500); assert.equal(f.log().match(/push to/g).length, 1, 'once');
  } finally { await f.stop(); back.close(); back.closeAllConnections(); x.end(); }
});

test('it says why it does not start: a place others can write, no key, no socket or another one, a user it may not be', { timeout: 60000 }, async () => {
  const x = place(), back = 1; const tried = async (what: RegExp, more: object = {}) => { const f = frontAt({ code: x.code, data: x.data, port: await free(), back, name: NAME, ...more }); try { await until(String(what), () => /refused: /.test(f.log())); assert.match(f.log(), what); assert.doesNotMatch(f.log(), /^up$/m); } finally { await f.stop(); } };
  try {
    chmodSync(join(x.code, 'page/f1'), 0o666); await tried(/Others could change what the phone loads:\n.*page\/f1 can be written by others/); chmodSync(join(x.code, 'page/f1'), 0o644);
    chmodSync(join(x.data, 'back.key'), 0o644); await tried(/not a file of this account alone/); rmSync(join(x.data, 'back.key')); await tried(/There is no key/); writeFileSync(join(x.data, 'back.key'), KEY, { mode: 0o600 });
    await tried(/The socket that was given is not 127\.0\.0\.1:/, { held: await free() }); await tried(/It runs as \S+\. It needs an account of its own/, { never: [userInfo().username] });
    const none = spawnSync(process.execPath, [join(root, 'desk/e2e/front.mjs')], { encoding: 'utf8', input: '', timeout: 20000, env: { PATH: '/usr/bin:/bin', NODE_NO_WARNINGS: '1', FRONT: JSON.stringify({ code: x.code, data: x.data, port: 1, back, name: NAME, from: root, never: [] }) } }); assert.match(none.stdout, /refused: (No socket was given|The socket)/);
  } finally { x.end(); }
});

test('the back: shut from the start, open to the one key, and it writes no key of its own', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'back-')), file = join(dir, 'phone-back.key'), say = (k?: string) => ({ headers: k === undefined ? {} : { [HEADER]: k } });
  try {
    const d = makeDoor(dir, KEY); d.hold(); assert.ok(d.shut()); assert.ok(d.lets(say(KEY))); for (const k of [undefined, '', 'x', KEY.slice(1), KEY.toUpperCase()]) assert.ok(!d.lets(say(k)), String(k)); assert.ok(!existsSync(join(dir, 'door.json')));
    writeFileSync(file, 'short', { mode: 0o600 }); assert.throws(() => backKey(file), /not 64 hex/); writeFileSync(file, KEY); assert.equal(backKey(file), KEY); chmodSync(file, 0o640); assert.throws(() => backKey(file), /of this account alone/);
    const env = { PATH: process.env.PATH!, HOME: dir, NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: join(dir, 'none'), PORT: String(await free()) }, r = spawnSync(process.execPath, [join(root, 'desk/phone-back.ts')], { encoding: 'utf8', timeout: 30000, env }); assert.equal(r.status, 1); assert.match(r.stderr, /^There is no key at .*phone-back\.key, so nobody could be let in\.$/m);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the service files keep the owner\'s decision', () => {
  const text = (n: string) => readFileSync(join(root, `desk/engine/dev.bakery.phone-${n}.plist`), 'utf8'), read = (n: string): any => JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', join(root, `desk/engine/dev.bakery.phone-${n}.plist`)], { encoding: 'utf8' }));
  const front = read('front'), back = read('back');
  assert.equal(front.UserName, '_bakeryphone'); assert.equal(back.UserName, 'AGENT_USER', 'nobody\'s own name or folder'); assert.notEqual(front.UserName, back.UserName);
  assert.doesNotMatch(text('front'), /\/Users\//); assert.deepEqual(text('back').match(/\/Users\/(?!AGENT_USER)\w*/g), null); assert.doesNotMatch(text('front'), /homebrew|\/usr\/local|\/tmp/);
  for (const p of front.ProgramArguments) assert.match(p, /^\/Library\/Bakery\/phone\//);
  assert.equal(front.WorkingDirectory, HOME); assert.equal(dirname(front.StandardErrorPath), HOME); assert.equal(front.Umask, 0o077); assert.deepEqual(front.EnvironmentVariables.PATH.split(':'), ['/usr/bin', '/bin']);
  assert.deepEqual(Object.values(front.Sockets), [{ SockNodeName: '127.0.0.1', SockServiceName: '47912', SockFamily: 'IPv4', SockType: 'stream' }]); assert.deepEqual(front.inetdCompatibility, { Wait: true });
  assert.equal(back.ProgramArguments[1], 'desk/phone-back.ts', 'a file older checkouts do not have: their server.ts would be a second full desk'); assert.match(readFileSync(join(root, 'desk/phone-back.ts'), 'utf8'), /^process\.env\.BAKERY_HEADLESS = '1';$/m); assert.ok(!('BAKERY_PHONE_NAME' in back.EnvironmentVariables)); assert.ok(!('Sockets' in back));
});

test('the pack holds all the front runs and all the page loads, and nothing that is not named', { timeout: 60000 }, async (t) => {
  if (spawnSync('bun', ['--version']).error) { t.skip('no bun here'); return; }
  const dir = mkdtempSync(join(tmpdir(), 'pack-')), to = join(dir, 'front');
  try {
    const { code, page } = await pack(to); await assert.rejects(pack(to), /EEXIST/, 'never over an older one');
    assert.deepEqual(code, reached(to, ['desk/phone-front.ts', 'desk/phone-code.ts']), 'and the copy reaches no other file'); assert.ok(!code.some((f) => /server\.ts$|paseo|host-link/.test(f)), 'none of the desk');
    const paths = Object.keys(page.files), all = paths.map((p) => readFileSync(join(to, 'page', page.files[p]!.file))), js = paths.map((p, i) => (/^\/phone-.*\.js$/.test(p) ? all[i]!.toString() : '')).join('\n'), css = all[paths.findIndex((p) => /^\/phone-.*\.css$/.test(p))]!.toString();
    const loads = [...[...js.matchAll(/["'`]\.\/(vendor\/[\w./-]+)/g)].map((m) => m[1]!), ...[...css.matchAll(/url\((?!data:)["']?([^"')]+)/g)].map((m) => m[1]!)]; assert.ok(loads.length >= 7, loads.join(' ')); for (const l of loads) assert.ok(paths.includes(`/${l}`), `${l} is in the pack`);
    // every script a page can import, at its top or later, from each file that is itself in the pack
    let seen = 0; paths.forEach((p, i) => { if (/\.js$/.test(p)) for (const [, to] of all[i]!.toString().matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'`](\.{1,2}\/[^"'`\s]+)["'`]/g)) { seen++; const at = new URL(to!, `http://x${p}`).pathname; assert.ok(paths.includes(at), `${p} imports ${at}, which is not in the pack`); } }); assert.ok(seen >= 10, `${seen} imports`);
    for (const f of JSON.parse(/^const SHELL = (.*);$/m.exec(readFileSync(join(to, 'page', page.files['/phone-sw.ts']!.file), 'utf8'))![1]!).files) assert.ok(paths.includes(f), `${f}, which the worker keeps`);
    assert.deepEqual(new Set(Object.keys(page.files).map((p) => page.files[p]!.type)).size, 4); assert.ok(existsSync(join(to, 'dev.bakery.phone-front.plist')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the back answers the calls on the door\'s list and has no page', () => {
  const s = readFileSync(join(root, 'desk/server.ts'), 'utf8'); assert.match(s, /HEADLESS && !self && !\(path\.startsWith\('\/live\/'\) && Object\.hasOwn\(req\.method === 'GET' \? GETS : req\.method === 'POST' \? POSTS : \{\}/);   // tried for real in e2e/elsewhere.e2e.ts
  assert.match(s, /if \(!HEADLESS\) \{ readyFlows\('', projects\);/, 'it offers no workflow: it keeps none going'); assert.equal(s.match(/readyFlows\('/g)!.length, 1);
  for (const no of ['phone', 'file', 'term', 'desk', 'mac', 'fence']) assert.ok(!(no in GETS) && !(no in POSTS), no);
});
