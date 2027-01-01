// node --test desk/line-net.check.ts: the way to the website takes only a hybrid key exchange and TLS 1.3, for a question and for the line, and the rest of the program is left as it was. Real TLS to this machine alone, with a certificate that lives as long as the check.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import tls from 'node:tls';
import { lineNet } from './line-net.ts';

const nap = (ms: number) => new Promise((r) => { setTimeout(r, ms); }), BIG = 300_000;
// In a process of its own: a certificate is trusted there only from the start.
async function inner(dir: string): Promise<void> {
  const cert = { key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }, before = [tls.DEFAULT_ECDH_CURVE, tls.DEFAULT_MIN_VERSION], net = lineNet();
  const host = async (ecdhCurve: string, more = {}) => {
    const lines: { destroy(): void }[] = [], s = createServer({ ...cert, ecdhCurve, ...more }, async (q, a) => { let b = ''; for await (const c of q) b += c; if (q.url === '/away') { a.writeHead(302, { Location: '/' }); a.end(); return; } a.end(JSON.stringify({ b, sign: q.headers.sign })); });
    s.on('upgrade', (q, k) => { lines.push(k);   // as much of a WebSocket as it takes: a word at once, and how long what comes is
      k.on('error', () => { /* it went */ }); k.write(`HTTP/1.1 101 x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${q.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`); k.write(Buffer.from([0x82, 2, 7, q.headers.sign ? 1 : 0]));
      let got = 0; k.on('data', (d: Buffer) => { got += d.length; if (got === BIG + 14) k.write(Buffer.from([0x81, 2, 0x6f, 0x6b])); });
    });
    await new Promise<void>((r) => { s.listen(0, '127.0.0.1', r); }); const at = `https://localhost:${(s.address() as AddressInfo).port}/`;
    const ask = await net.ask(at, 'POST', { sign: 'yes' }, 'hello').catch((e) => e as Error), said: unknown[] = [], w = net.dial(at.replace('https', 'wss'), { sign: 'yes' }); let over = false;
    await new Promise<void>((r) => { w.onopen = () => { w.send(new Uint8Array(BIG)); assert.equal(w.bufferedAmount, BIG); }; w.onmessage = (e: any) => { said.push(typeof e.data === 'string' ? e.data : [...new Uint8Array(e.data)]); if (said.length === 2) r(); }; w.onclose = () => { over = true; r(); }; });
    return { at, ask, said, over, w, shut: () => { for (const k of lines) k.destroy(); s.closeAllConnections(); s.close(); } };
  };
  for (const g of ['X25519MLKEM768', 'SecP384r1MLKEM1024', 'SecP256r1MLKEM768']) {
    const h = await host(g); assert.deepEqual(h.ask, { status: 200, body: { b: 'hello', sign: 'yes' } }, g); assert.deepEqual(h.said, [[7, 1], 'ok']); for (let i = 0; i < 50 && h.w.bufferedAmount; i++) await nap(10); assert.equal(h.w.bufferedAmount, 0, 'all of it went out');
    await assert.rejects(net.ask(`${h.at}away`, 'GET', {}), 'it follows nobody elsewhere'); h.shut(); for (let i = 0; i < 100 && h.w.readyState !== 3; i++) await nap(10); assert.equal(h.w.readyState, 3);
  }
  for (const [what, g, more] of [['classical alone', 'X25519:P-256:P-384', {}], ['TLS 1.2', 'X25519', { maxVersion: 'TLSv1.2' }], ['TLS 1.2 without any exchange of keys', 'X25519', { maxVersion: 'TLSv1.2', ciphers: 'AES256-GCM-SHA384' }]] as const) {
    const h = await host(g, more); assert.ok(h.ask instanceof Error && /SSL|TLS/.test(h.ask.message), `${what}: ${JSON.stringify(h.ask)}`); assert.ok(h.over && !h.said.length, what);
    if (what === 'classical alone') assert.equal((await fetch(h.at, { method: 'POST', body: 'x' })).status, 200, 'the rest of the desk still gets there'); h.shut();
  }
  assert.deepEqual([tls.DEFAULT_ECDH_CURVE, tls.DEFAULT_MIN_VERSION], before);
  const late = net.ask('https://localhost:1/', 'GET', {}).catch((e) => e as Error); net.stop(); assert.ok(await late instanceof Error, 'a question on its way hears that it is over');
}
if (process.env.LINE_NET) { await inner(process.env.LINE_NET); process.exit(0); }

test('only a hybrid key exchange and TLS 1.3 get to the website; the rest of the program is as it was', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'line-net-'));
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k'), '-out', join(dir, 'c'), '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'ignore' });
    const env: NodeJS.ProcessEnv = { ...process.env, LINE_NET: dir, NODE_EXTRA_CA_CERTS: join(dir, 'c') }; delete env.NODE_TEST_CONTEXT; const p = spawn(process.execPath, [import.meta.filename], { env, stdio: ['ignore', 'pipe', 'pipe'] }); let said = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said += d; });
    assert.equal(await new Promise((r) => { p.on('close', r); }), 0, said);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
