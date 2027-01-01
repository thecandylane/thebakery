// The WebSocket of the engine link: messages of every size, in pieces of every size, and a server on a real Unix socket.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dial, frame, frames } from './unix-socket.ts';

const plain = (op: number, text: string, last = true) => { const b = frame(op, Buffer.from(text)), n = b.length - Buffer.byteLength(text); b[1]! &= 127; if (!last) b[0]! &= 127; return Buffer.concat([b.subarray(0, n - 4), b.subarray(n)]); };   // as a server sends it: no mask
const read = (bytes: Buffer, step: number) => { const got: string[] = [], take = frames((op, d) => got.push(`${op}:${d.length > 20 ? d.length : d}`)); for (let i = 0; i < bytes.length; i += step) take(bytes.subarray(i, i + step)); return got; };

test('whole messages, however the bytes arrive', () => {
  const all = Buffer.concat([plain(1, 'a'), plain(1, 'é'.repeat(63)), plain(1, 'x'.repeat(70000)), plain(1, ''), plain(1, 'one ', false), plain(9, 'hi'), plain(0, 'two'), plain(8, '')]), want = ['1:a', '1:126', '1:70000', '1:', '9:hi', '1:one two', '8:'];
  for (const step of [1, 2, 7, 4096, all.length]) assert.deepEqual(read(all, step), want, `in pieces of ${step}`);
});
test('a long message costs what it is long, not its square', () => {
  const b = plain(1, 'x'.repeat(30e6)), t = Date.now(); assert.deepEqual(read(b, 16384), ['1:30000000']); assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
});
test('over a Unix socket: up, there and back, a ping, the end; and nobody there', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ws-')), at = join(dir, 's'), heard: string[] = [];
  const s = createServer().on('upgrade', (q, sock: Socket) => {
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${q.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
    sock.on('data', (b) => { const n = b[1]! & 127, d = b.subarray(6, 6 + n).toString(); heard.push(`${b[0]! & 15}:${d}`); if (d === 'hello') { sock.write(plain(9, 'p')); sock.write(plain(1, 'back')); } if (d === 'p') sock.end(plain(8, '')); });
  });
  await new Promise<void>((r) => { s.listen(at, r); });
  try {
    const got = await new Promise<string[]>((done) => { const l: string[] = [], w = dial(at, '/ws'); w.onopen = () => { l.push('open'); w.send('hello'); }; w.onmessage = (e) => l.push(e.data); w.onclose = () => { l.push('close'); done(l); }; });
    assert.deepEqual(got, ['open', 'back', 'close']); assert.deepEqual(heard, ['1:hello', '10:p']);
    await new Promise<void>((done) => { dial(join(dir, 'none'), '/ws').onclose = done; });
  } finally { s.close(); rmSync(dir, { recursive: true }); }
});
