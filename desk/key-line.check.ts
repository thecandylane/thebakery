// node --test desk/key-line.check.ts: the app's line for own keys (key-line.mjs) goes over the engine's owner socket or not at all, and repeats nothing of what it sent. A stand-in engine, a made-up key.
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as tcp } from 'node:net';
import type { Duplex } from 'node:stream';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
// @ts-expect-error: a plain module of the app, no types
import { keyCall, LINE_SAYS, safeSocket } from './key-line.mjs';

const KEY = 'sk-ant-MARKED-made-up-' + 'w'.repeat(30);
const out = (s: Duplex, m: object) => { const d = Buffer.from(JSON.stringify(m)); s.write(Buffer.concat([Buffer.from([129, d.length < 126 ? d.length : 126, ...(d.length < 126 ? [] : [d.length >> 8, d.length & 255])]), d])); };
// a stand-in engine: it answers hello, and each call as `answer` says. What it heard is kept.
async function engine(at: string, answer: (m: any) => object) {
  const heard: any[] = [];
  const s = createServer((_q, r) => { r.writeHead(400); r.end(); });
  s.on('upgrade', (_q, sock: Duplex) => {
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: x\r\n\r\n');
    let have = Buffer.alloc(0);
    sock.on('data', (b: Buffer) => {
      have = Buffer.concat([have, b]);
      while (have.length >= 6) {
        const short = have[1]! & 127, head = (short === 126 ? 4 : 2) + 4, len = short === 126 ? have.readUInt16BE(2) : short;
        if (have.length < head + len) return;
        const m = JSON.parse(have.subarray(head, head + len).toString()); have = have.subarray(head + len); heard.push(m);
        if (m.type === 'hello') out(sock, { type: 'session', message: { type: 'status', payload: { status: 'server_info' } } });
        else out(sock, { type: 'session', message: answer(m.message) });
      }
    });
    sock.on('error', () => {});
  });
  await new Promise<void>((ok) => s.listen(at, ok));
  return { heard, close: () => { s.closeAllConnections(); s.close(); } };
}

test('a socket of this user, in a folder closed to others, or no key goes', () => {
  const at = realpathSync(mkdtempSync(join(tmpdir(), 'line-'))), uid = process.getuid!();
  const st = (o: { sock?: boolean; dir?: boolean; uid?: number; mode: number }) => ({ isSocket: () => !!o.sock, isDirectory: () => !!o.dir, uid: o.uid ?? uid, mode: o.mode });
  const look = (fs: Record<string, ReturnType<typeof st>>) => (p: string) => { if (!fs[p]) throw new Error('none'); return fs[p]!; };
  assert.equal(safeSocket('/a/b/s', uid, look({ '/a/b/s': st({ sock: true, mode: 0o777 }), '/a/b': st({ dir: true, mode: 0o700 }) })), true);
  assert.equal(safeSocket('/a/b/s', uid, look({ '/a/b/s': st({ sock: true, mode: 0o777 }), '/a/b': st({ dir: true, mode: 0o755 }), '/a': st({ dir: true, mode: 0o700 }) })), true, 'a folder above it is closed');
  assert.equal(safeSocket('/a/b/s', uid, look({ '/a/b/s': st({ mode: 0o600 }), '/a/b': st({ dir: true, mode: 0o700 }) })), false, 'a file is no socket');
  assert.equal(safeSocket('/a/b/s', uid, look({ '/a/b/s': st({ sock: true, uid: uid + 1, mode: 0o600 }), '/a/b': st({ dir: true, mode: 0o700 }) })), false, 'another user’s');
  assert.equal(safeSocket('/a/b/s', uid, look({ '/a/b/s': st({ sock: true, mode: 0o600 }), '/a/b': st({ dir: true, mode: 0o777 }), '/a': st({ dir: true, mode: 0o700 }) })), false, 'a folder others write in');
  assert.equal(safeSocket('/a/b/s', uid, look({ '/a/b/s': st({ sock: true, mode: 0o600 }), '/a/b': st({ dir: true, uid: 0, mode: 0o700 }) })), false, 'a folder of another user');
  assert.equal(safeSocket('/s', uid, look({ '/s': st({ sock: true, mode: 0o600 }), '/': st({ dir: true, mode: 0o755 }) })), false, 'nothing closed up to the root');
  rmSync(at, { recursive: true, force: true });
});

test('the key goes over the owner socket alone, and the line repeats nothing of it', async () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'line-'))), closed = join(base, 'closed'), open = join(base, 'open');
  mkdirSync(closed, { mode: 0o700 }); mkdirSync(open); chmodSync(open, 0o777); chmodSync(base, 0o700);
  const port = tcp(), knocked: string[] = []; port.on('connection', (c) => { knocked.push('port'); c.destroy(); });
  await new Promise<void>((ok) => port.listen(0, '127.0.0.1', ok));
  const status = join(base, 'status'), bin = join(base, 'paseo');
  writeFileSync(status, JSON.stringify({ listen: `127.0.0.1:${(port.address() as { port: number }).port}` })); writeFileSync(bin, `#!/bin/sh\ncat '${status}'\n`); chmodSync(bin, 0o755);
  const good = await engine(join(closed, 'o.sock'), (m) => m.input?.slot === 'anthropic' ? { type: 'plugin.rpc.invoke.response', payload: { requestId: m.requestId, output: { ok: true } } } : { type: 'rpc_error', payload: { requestId: m.requestId, error: 'Request failed: no such slot ' + JSON.stringify(m.input) } });
  const bad = await engine(join(open, 'o.sock'), () => ({}));
  try {
    await assert.rejects(keyCall('key-put', { slot: 'anthropic', key: KEY }, { bin }), { message: LINE_SAYS.none }, 'no owner socket: no try of the port');
    assert.deepEqual(knocked, []);
    await assert.rejects(keyCall('key-put', { slot: 'anthropic', key: KEY }, { socket: join(open, 'o.sock') }), { message: LINE_SAYS.unsafe });
    assert.equal(bad.heard.length, 0, 'nothing was sent to it');
    assert.deepEqual(await keyCall('key-put', { slot: 'anthropic', key: KEY }, { socket: join(closed, 'o.sock') }), { ok: true });
    assert.equal(good.heard.at(-1).message.input.key, KEY, 'the engine got the key');
    const e = await keyCall('key-put', { slot: KEY, key: KEY }, { socket: join(closed, 'o.sock') }).then(() => assert.fail('taken'), (x: Error) => x);
    assert.equal(e.message, LINE_SAYS.refused); assert.ok(!String(e.stack).includes(KEY), 'the engine’s words came back with the key');
  } finally { good.close(); bad.close(); port.close(); rmSync(base, { recursive: true, force: true }); }
});
