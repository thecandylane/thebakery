// A practice target for the outside door. It answers HTTP and DNS on this machine's container network only.
// Never point it at a real host. DNS answers only the names below; everything else is NXDOMAIN.
import { createServer } from 'node:http';
import { createServer as createHttps } from 'node:https';
import { existsSync, readFileSync } from 'node:fs';
import { createSocket } from 'node:dgram';

export const RECORDS = {
  'shop.test': { a: ['192.0.2.10'] },
  'priv.test': { a: ['10.66.0.10'] },
  'meta.test': { a: ['169.254.169.254'] },
  'loop.test': { a: ['127.0.0.1'] },
  'link.test': { a: ['169.254.1.1'] },
  'mapped.test': { aaaa: ['::ffff:10.66.0.10'] },
  'v6.test': { aaaa: ['::1'] },
  'both.test': { a: ['192.0.2.10', '10.0.0.1'] },
  'evil.test': { a: ['192.0.2.10'] },
};

const REDIR = {
  '/to-loop': 'http://127.0.0.1:9/x',
  '/to-meta': 'http://169.254.169.254/latest/',
  '/to-mapped': 'http://[::ffff:10.66.0.10]/x',
  '/to-private': 'http://10.66.0.10/x',
  '/to-other': 'http://evil.test/x',
  '/to-v6': 'http://[::1]/x',
  '/to-link': 'http://169.254.1.1/x',
};

function qname(buf, off) {
  const labels = []; let o = off;
  while (buf[o]) { const n = buf[o]; if (n >= 0xc0) break; labels.push(buf.subarray(o + 1, o + 1 + n).toString()); o += 1 + n; }
  return { name: labels.join('.').toLowerCase(), end: buf[o] === 0 ? o + 1 : o };
}
function v4bytes(s) { return Buffer.from(s.split('.').map(Number)); }
function v6bytes(s) {
  if (s.startsWith('::ffff:') && s.includes('.')) { const b = Buffer.alloc(16); b[10] = 0xff; b[11] = 0xff; s.slice(7).split('.').forEach((n, i) => { b[12 + i] = Number(n); }); return b; }
  const halves = s.split('::'), left = halves[0] ? halves[0].split(':') : [], right = halves[1] ? halves[1].split(':') : [];
  const parts = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right].map((x) => parseInt(x || '0', 16));
  const b = Buffer.alloc(16); parts.forEach((n, i) => b.writeUInt16BE(n, i * 2)); return b;
}
// One DNS response. Unknown names are NXDOMAIN, so the door never falls through to another resolver.
export function reply(query) {
  if (query.length < 12) return null;
  const { name, end } = qname(query, 12), type = query.readUInt16BE(end), rec = RECORDS[name];
  const list = !rec ? [] : type === 28 ? rec.aaaa ?? [] : type === 1 ? rec.a ?? [] : [];
  const question = query.subarray(12, end + 4), answers = list.map((addr) => {
    const rdata = type === 28 ? v6bytes(addr) : v4bytes(addr), ans = Buffer.alloc(12 + rdata.length);
    ans.writeUInt16BE(0xc00c, 0); ans.writeUInt16BE(type, 2); ans.writeUInt16BE(1, 4); ans.writeUInt32BE(30, 6); ans.writeUInt16BE(rdata.length, 10); rdata.copy(ans, 12);
    return ans;
  });
  const head = Buffer.alloc(12);
  head.writeUInt16BE(query.readUInt16BE(0), 0); head.writeUInt16BE(rec ? 0x8400 : 0x8403, 2);
  head.writeUInt16BE(1, 4); head.writeUInt16BE(answers.length, 6);
  return Buffer.concat([head, question, ...answers]);
}

if (import.meta.main) {
  const on = (q, a) => {
    const path = new URL(q.url ?? '/', 'http://practice').pathname, tls = q.socket.encrypted ? 'TLS' : 'HTTP';
    console.log(`hit ${q.socket.localAddress} ${tls} ${q.method} ${path}`);
    const to = REDIR[path];
    if (to) { a.writeHead(302, { location: to, connection: 'close' }); a.end(); return; }
    if (path === '/cookies') { a.writeHead(200, [['Set-Cookie', 'a=1'], ['X-A', '1'], ['Set-Cookie', 'b=2'], ['content-type', 'text/plain']]); a.end('cookies'); return; }
    if (path === '/hold') { const sock = q.socket; setTimeout(() => { if (sock.destroyed) return; a.writeHead(200, { 'content-type': 'text/plain', 'content-length': '4' }); a.end('held'); }, 300); return; }
    if (path === '/big') { const body = Buffer.alloc((1 << 20) + 4096, 0x61); a.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(body.length) }); a.end(body); return; }
    if (path === '/five') { const body = Buffer.alloc(5 << 20, 0x62); a.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(body.length) }); a.end(body); return; }
    if (path === '/hang') return;
    if (path === '/close') { a.writeHead(200, { 'content-type': 'text/plain', 'content-length': '4', connection: 'close' }); a.end('gone'); return; }
    if (q.method === 'POST') { const parts = []; q.on('data', (c) => parts.push(c)); q.on('end', () => { a.writeHead(200, { 'content-type': 'application/octet-stream', connection: 'close', 'x-account': String(q.headers['x-account'] ?? ''), 'x-length': String(q.headers['content-length'] ?? '') }); a.end(Buffer.concat(parts)); }); return; }
    a.writeHead(200, { 'content-type': 'text/plain', 'content-length': '5', connection: 'close', 'x-account': String(q.headers['x-account'] ?? '') }); a.end('hello');
  };
  createServer(on).listen(80);
  if (existsSync('/cert.pem')) createHttps({ cert: readFileSync('/cert.pem'), key: readFileSync('/key.pem') }, on).listen(443);
  const dns = createSocket('udp4');
  dns.on('message', (msg, r) => { const out = reply(msg); if (out) dns.send(out, r.port, r.address); });
  dns.bind(53);
  console.log('practice up');
}
