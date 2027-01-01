// node --test desk/door.check.ts: the desk's key. A desk is shut from the start; only a test desk is open until a key has come once.
// The last one runs a real desk/server.ts on a free port, with no engine: no call to /live/* without the key, the streams and the terminal included.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { HEADER, makeDoor } from './door.ts';

const none = { headers: {} }, say = (k: string) => ({ headers: { [HEADER]: k } });

test('a desk is shut from the start, and a test desk shuts at the first right key and stays shut through a restart', () => {
  const dir = mkdtempSync(join(tmpdir(), 'door-')), file = join(dir, 'door.json'), key = () => JSON.parse(readFileSync(file, 'utf8')).key;
  try {
    let d = makeDoor(dir); assert.ok(!existsSync(file), 'made is not held: nothing is written'); d.hold();
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.ok(d.shut()); assert.ok(!d.lets(none), 'no key, no entry'); assert.ok(d.lets(say(key()))); assert.ok(d.lets({ headers: d.pass() }), 'the phone door goes by');
    rmSync(file);
    d = makeDoor(dir, '', true); d.hold(); const old = key();
    assert.ok(d.lets(none), 'a test desk is open'); assert.deepEqual(d.pass(), {}, 'the phone door does not shut it'); assert.ok(!d.lets(say('guess')), 'a wrong key is refused at once'); assert.ok(!d.shut());
    d = makeDoor(dir, '', true); d.hold(); assert.notEqual(key(), old, 'a new key at each start'); assert.ok(d.lets(none), 'still open: no key has come');
    assert.ok(!d.lets(say(old)), 'the key of the start before is no key');
    assert.ok(d.lets(say(key()))); assert.ok(d.shut()); assert.ok(!d.lets(none), 'shut now'); assert.ok(d.lets({ headers: d.pass() }), 'and lets the phone door by');
    d = makeDoor(dir, '', true); d.hold(); assert.ok(!d.lets(none), 'and after a restart'); assert.ok(d.lets(say(key())), 'the app reads the new key and goes on');
    const live = key(); makeDoor(dir); assert.equal(key(), live, 'a program that only loads the code leaves the key alone');
    makeDoor(dir).hold(); const other = key(); assert.notEqual(other, live); assert.ok(!d.lets(say(other)), 'a key of another program is refused'); assert.equal(key(), live, 'and the desk puts its own back'); assert.ok(d.lets(say(live)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('by the desk: no /live/* call without the key, the terminal and the streams too', async () => {
  const DIR = mkdtempSync(join(tmpdir(), 'door-desk-')), data = join(DIR, 'desk');
  const port = await new Promise<number>((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address() as AddressInfo; s.close(() => done(p)); }); }), at = `http://127.0.0.1:${port}`;
  const env = { PATH: process.env.PATH!, HOME: DIR, TMPDIR: process.env.TMPDIR ?? tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_DOOR: 'shut', DESK_FILES: data, PASEO_HOME: join(DIR, 'paseo'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '1', PORT: String(port) };
  const desk = spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], { cwd: DIR, stdio: 'ignore', env });
  // the status alone: a stream is let go as soon as it answers
  const ask = (path: string, headers: Record<string, string> = {}, method = 'GET', body = '') => new Promise<{ status: number; headers: Record<string, any> }>((done, fail) => {
    const r = request(at + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}), ...headers } }, (m) => { done({ status: m.statusCode!, headers: m.headers }); m.destroy(); r.destroy(); });
    r.on('error', fail); r.end(body || undefined);
  });
  try {
    for (const end = Date.now() + 40000; !existsSync(join(data, 'door.json')) || await ask('/live/mac').then(() => false, () => true);) { assert.ok(Date.now() < end, 'the desk did not come'); await new Promise((r) => setTimeout(r, 100)); }
    const { key } = JSON.parse(readFileSync(join(data, 'door.json'), 'utf8')), ok = { [HEADER]: key }, page = { Origin: at };
    for (const p of ['/live/term', '/live/desk', '/live/state', '/live/kinds']) {
      assert.equal((await ask(p)).status, 403, `${p} with no key and no Origin`);
      assert.equal((await ask(p, page)).status, 403, `${p} with the page's own Origin but no key`);
      assert.equal((await ask(p, { [HEADER]: 'guess' })).status, 403, `${p} with a wrong key`);
    }
    assert.equal((await ask('/live/term', ok)).status, 200, 'the terminal stream with the key');
    assert.equal((await ask('/live/desk', ok)).status, 200, 'the desk stream with the key');
    assert.equal((await ask('/live/term', { ...page }, 'POST', '{"op":"list"}')).status, 403, 'a terminal call that names the right Origin and no key');
    assert.deepEqual(await new Promise((done) => request(at + '/live/mac', (m) => { let b = ''; m.on('data', (x) => { b += x; }); m.on('end', () => done(Object.keys(JSON.parse(b)))); }).end()), ['pid'], 'a restart still sees the server up, and no more');
  } finally { desk.kill(); await new Promise((r) => desk.once('exit', r)); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }   // a child of it may still write
});
