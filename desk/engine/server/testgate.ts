// The way out of one test machine (testmachine.ts): an HTTP proxy on this Mac's loopback, and the only address the fence around that machine lets it dial.
// It passes every public address, since installers need them, and refuses all else: this Mac, the house's network, the tailnet, link-local. A name is looked up here, and what is dialled is the address that was judged, never the name again.
// The machine has no name server and no other way out, so a program that does not know a proxy reaches nothing.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, request, type IncomingMessage } from 'node:http';
import { connect, isIP, type Socket } from 'node:net';
import { addressesOf, hostname, publicAddress } from './gate.ts';

export interface TestGate { port: number; token: string; close(): void }
export interface Ways { find?: (h: string) => Promise<{ address: string }[]>; ok?: (ip: string) => boolean }   // only for a check, which has no public address of its own
const MOST = 512, IDLE = 600_000, HOP = ['proxy-authorization', 'proxy-connection', 'connection', 'keep-alive', 'te', 'trailer', 'upgrade'];

export async function testGate({ find = (h) => addressesOf(h, undefined, 500, 3), ok = publicAddress }: Ways = {}): Promise<TestGate> {
  const token = randomBytes(24).toString('hex'), want = Buffer.from('Basic ' + Buffer.from(`t:${token}`).toString('base64')), open = new Set<Socket>();
  const known = (q: IncomingMessage) => { const got = Buffer.from(String(q.headers['proxy-authorization'] ?? '')); return got.length === want.length && timingSafeEqual(got, want); };
  // The address to dial; throws when none is public.
  const where = async (given: string): Promise<string> => {
    const host = given.replace(/^\[|\]$/g, ''), all = isIP(host) ? [host] : (await find(hostname(host))).map((a) => a.address), ip = all.find((a) => ok(a));
    if (!ip) throw new Error('refused'); return ip;
  };
  const portOf = (v: string, or = 0) => { const n = v === '' ? or : Number(v); if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error('no such port'); return n; };
  const server = createServer(async (q, r) => {
    r.on('error', () => q.destroy());
    if (!known(q)) { r.writeHead(407, { 'Proxy-Authenticate': 'Basic realm="gate"' }).end(); return; }
    try {
      const u = new URL(String(q.url)); if (u.protocol !== 'http:') throw new Error('refused');
      const port = portOf(u.port, 80), host = await where(u.hostname), headers = Object.fromEntries(Object.entries(q.headers).filter(([k]) => !HOP.includes(k)));
      const up = request({ host, port, method: q.method, path: u.pathname + u.search, headers: { ...headers, host: u.host }, timeout: IDLE, agent: false }, (s) => { r.writeHead(s.statusCode ?? 502, s.headers); s.on('error', () => r.destroy()); s.pipe(r); });
      up.on('timeout', () => up.destroy()).on('error', () => { if (r.headersSent) r.destroy(); else r.writeHead(502).end(); });
      r.on('close', () => up.destroy()); q.on('error', () => up.destroy()); q.pipe(up);
    } catch { if (!r.headersSent) r.writeHead(403).end('Not a public address\n'); }
  });
  server.on('connect', async (q: IncomingMessage, s: Socket, head: Buffer) => {
    s.on('error', () => s.destroy());
    if (!known(q)) { s.end('HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="gate"\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'); return; }
    try {
      const m = /^(\[[0-9a-fA-F:.]+\]|[^:\s]+):(\d{1,5})$/.exec(String(q.url)); if (!m) throw new Error('refused');
      const port = portOf(m[2]!), host = await where(m[1]!); if (s.destroyed) return;
      let there = false;
      const up = connect({ host, port }, () => { there = true; s.write('HTTP/1.1 200 Connection Established\r\n\r\n'); if (head.length) up.write(head); up.pipe(s); s.pipe(up); });
      open.add(up); up.setTimeout(IDLE, () => up.destroy());
      up.on('error', () => { if (there) s.destroy(); else s.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'); }).on('close', () => { open.delete(up); if (there) s.destroy(); });
      s.on('close', () => up.destroy());
    } catch { s.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'); }
  });
  server.on('connection', (s) => { open.add(s); s.on('close', () => open.delete(s)); });
  server.on('clientError', (_e, s) => s.destroy());
  server.maxConnections = MOST;
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done); });
  server.unref();
  return { port: (server.address() as { port: number }).port, token, close: () => { server.close(); for (const s of open) s.destroy(); } };
}
