// node --test desk/enter.check.ts: a browser's way into the desk on a server (enter.ts), and the places of each system (engine/server/paths.ts). Then a real desk/server.ts with it on.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { cacheOf, deskData, engineRestart, engineStart } from './engine/server/paths.ts';
import { ENTER, openLink, shutAll, webDoor } from './enter.ts';

const answer = () => { const r = { code: 0, head: {} as Record<string, string>, body: '', writeHead(c: number, h: Record<string, string>) { r.code = c; r.head = h; return r; }, end(b?: string) { r.body = b ?? ''; } }; return r; };

test('a link is good once and for ten minutes, and gives a cookie that opens the door', () => {
  const dir = mkdtempSync(join(tmpdir(), 'enter-')); let at = 1e12;
  try {
    const d = webDoor(dir, () => at), go = (code: string) => { const r = answer(); d.enter({ url: `/live/enter?code=${code}` }, r as never); return r; };
    assert.equal(go('').code, 403, 'no link was made'); assert.equal(d.lets({ headers: {} }), false);
    const code = openLink(dir, at); assert.equal(go(code + 'x').code, 403); const ok = go(code); assert.equal(ok.code, 303);
    assert.match(ok.head['Set-Cookie']!, /HttpOnly; SameSite=Strict/); assert.equal(go(code).code, 403, 'once');
    const cookie = ok.head['Set-Cookie']!.split(';')[0]!; assert.equal(d.lets({ headers: { cookie } }), true); assert.equal(d.lets({ headers: { cookie: `a=b; ${cookie}; c=d` } }), true); assert.equal(d.lets({ headers: { cookie: cookie.slice(0, -1) + (cookie.endsWith('A') ? 'B' : 'A') } }), false);
    const kept = readFileSync(join(dir, 'browsers.json'), 'utf8'); assert.ok(!kept.includes(cookie.split('=')[1]!), 'only its hash is kept'); assert.equal(statSync(join(dir, 'browsers.json')).mode & 0o777, 0o600);
    const late = openLink(dir, at); at += 600_001; assert.equal(go(late).code, 403, 'too old'); at += 31 * 864e5; assert.equal(d.lets({ headers: { cookie } }), false, 'thirty days');
    at = 1e12; assert.equal(d.lets({ headers: { cookie } }), true); shutAll(dir); assert.equal(d.lets({ headers: { cookie } }), false); assert.ok(!existsSync(join(dir, 'enter.json')));
    assert.deepEqual(['127.0.0.1:8000', 'localhost:47911', 'evil.example:47911', '127.0.0.1.evil.example:1', '127.0.0.1'].map((h) => d.host(h)), [true, true, false, false, false]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the places of each system, and who starts the engine', () => {
  assert.equal(deskData(true), join(homedir(), 'Library/Application Support/Bakery Desk/server')); assert.equal(cacheOf('bakery-fence', true), join(homedir(), 'Library/Caches/bakery-fence'));
  assert.equal(deskData(false), join(homedir(), '.local/share/bakery-desk/server')); assert.equal(cacheOf('bakery-fence', false), join(homedir(), '.cache/bakery-fence'));
  assert.equal(engineStart(true, false)![0], 'launchctl'); assert.deepEqual(engineStart(false, false)![1].slice(0, 2), ['daemon', 'start']); assert.equal(engineStart(true, true), null, 'systemd does it');
  assert.equal(engineRestart(false)[1][1], 'restart'); assert.equal(engineRestart(true)[1][1], 'stop');
});

test('a desk with the browser\'s way in: shut without a cookie, open with one, and off where it is not asked for', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'enter-desk-'));
  const run = async (web: string, t: (at: string, data: string) => Promise<void>) => {
    const port = await new Promise<number>((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address() as AddressInfo; s.close(() => done(p)); }); }), data = join(dir, `d${web}`), at = `http://127.0.0.1:${port}`;
    const desk = spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], { cwd: dir, stdio: 'ignore', env: { PATH: process.env.PATH!, HOME: dir, TMPDIR: process.env.TMPDIR ?? tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_DOOR: 'shut', DESK_FILES: data, PASEO_HOME: join(dir, 'paseo'), PASEO_WS: '9', PASEO_BIN: '/usr/bin/false', PORT: String(port), BAKERY_WEB: web } });
    try { for (const end = Date.now() + 40000; !await fetch(`${at}/live/mac`).then(() => true, () => false);) { assert.ok(Date.now() < end, 'the desk did not come'); await new Promise((r) => setTimeout(r, 100)); } await t(at, data); } finally { desk.kill(); await new Promise((r) => desk.once('exit', r)); }
  };
  try {
    await run('1', async (at, data) => {
      const no = await fetch(`${at}/live/apps`); assert.equal(no.status, 403); assert.equal((await no.json() as { error: string }).error, ENTER);
      const code = openLink(data), r = await fetch(`${at}/live/enter?code=${code}`, { redirect: 'manual' }); assert.equal(r.status, 303);
      const cookie = r.headers.get('set-cookie')!.split(';')[0]!; assert.equal((await fetch(`${at}/live/apps`, { headers: { cookie } })).status, 200);
      const post = (origin: string) => fetch(`${at}/live/retire`, { method: 'POST', headers: { cookie, origin, 'content-type': 'application/json' }, body: '{}' }).then((x) => x.status);
      assert.equal(await post('http://127.0.0.1:1'), 403, 'another page of the reader\'s machine cannot act with the cookie');
    });
    await run('', async (at, data) => { const code = openLink(data); assert.equal((await fetch(`${at}/live/enter?code=${code}`, { redirect: 'manual' })).status, 403, 'the Mac has no such way in'); });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
