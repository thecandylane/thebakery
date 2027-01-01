// The server part of the right "net": it reaches a host only by asking the desk (bakery.fetch). "socket" tries every way past it.
import { createInterface } from 'node:readline';
import { connect, createServer } from 'node:net';
import { createSocket } from 'node:dgram';
import { lookup } from 'node:dns/promises';
import { execFileSync } from 'node:child_process';
const t = async (f) => { try { return `in: ${String(await f()).slice(0, 80)}`; } catch (e) { return String(e.code || e.cause?.code || e.message).slice(0, 80); } };
const dial = (o) => new Promise((yes, no) => { const s = connect(o); s.once('connect', () => { s.destroy(); yes('connected'); }); s.once('error', no); s.setTimeout(3000, () => { s.destroy(); no(new Error('silent')); }); });
createInterface({ input: process.stdin }).on('line', async (l) => {
  const { n, call, args } = JSON.parse(l), say = (m) => console.log(JSON.stringify({ n, ...m }));
  if (call === 'get') return bakery.fetch(args.to, args.more).then((a) => say({ ok: true, data: { status: a.status, body: String(a.body) } }), (e) => say({ ok: false, error: e.message }));
  const [host, port] = args.near, r = {};
  r.near = await t(() => dial({ host, port })); r.far = await t(() => dial({ host: '192.0.2.1', port: 443 })); r.fetch = await t(() => fetch(`http://${host}:${port}/`).then((x) => x.status));
  r.listen = await t(() => new Promise((yes, no) => { const s = createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { s.close(); yes('listens'); }); }));
  r.udp = await t(() => new Promise((yes, no) => { const s = createSocket('udp4'); s.once('error', no); s.send('x', port, host, (e) => { s.close(); e ? no(e) : yes('sent'); }); }));
  r.name = await t(() => lookup('example.com').then((x) => x.address)); r.curl = await t(() => execFileSync('/usr/bin/curl', ['-sS', '-m', '3', `http://${host}:${port}/`], { stdio: 'pipe' })); r.child = await t(() => execFileSync('/usr/bin/nc', ['-z', '-w', '2', host, String(port)], { stdio: 'pipe' }).length);
  say({ ok: true, data: r });
});
