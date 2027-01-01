// Steps for browser.mjs: a phone is let in, for real but for Tailscale and the desk. A front with a certificate of its own plays `tailscale serve` (it fills in the headers), the door is the real one, the desk behind it serves the
// real page (the phone's own screens, client/phone.ts) and a made-up state. Safari says "add it"; the Home Screen app takes the code; the page then runs under the door's policy; Remove ends it. node desk/e2e/browser.mjs desk/e2e/phone-door.mjs <folder> [port]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createServer as createFront } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { phoneDoor } from '../phone-door.ts';
import { phonePush } from '../phone-push.ts';

const NAME = 'mac.localhost', on = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));
export default async ({ go, js, shot, click, nap, send }) => {
  const dir = mkdtempSync(join(tmpdir(), 'phone-e2e-')), logs = [], did = [], state = { pid: 1, baker: '', load: 1, secret: 'x', machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/w/shop', color: 'red', machine: 'laptop' }], agents: [{ id: 'a1', title: 'Fix the till', project: 'shop', machine: 'laptop', cwd: '/w/shop', runtime: 'claude', model: 'm', working: false, made: 1, touched: 1, lead: '', run: '', subs: [], asks: [{ id: 'q', kind: 'command', title: 'Bash', command: 'ls' }] }] };
  const page = createDevServer(join(import.meta.dirname, '../../client')), desk = createServer(async (q, r) => {
    if (!q.url.startsWith('/live/')) { page.emit('request', q, r); return; }
    let b = ''; for await (const c of q) b += c; did.push(`${q.method} ${q.url}`);
    r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(q.url === '/live/state' ? state : q.url.startsWith('/live/kinds') ? [] : { ok: true, data: [] }));
  });
  const behind = await on(desk), spare = createServer(), port = await on(spare); await new Promise((r) => spare.close(r));
  const push = phonePush({ data: dir, state: async () => state, phones: () => door.phones(), fetch: async () => { throw new Error('nothing leaves'); } });
  const door = phoneDoor({ data: dir, desk: behind, port, pass: () => ({}), log: (l) => logs.push(l), own: { push: push.own }, gone: push.gone, tailscale: async (a) => JSON.stringify(a[0] === 'status' ? { Self: { DNSName: NAME } } : { TCP: { [port]: { HTTPS: true } }, Web: { [`${NAME}:${port}`]: { Handlers: { '/': { Proxy: `http://127.0.0.1:${port}` } } } } }) });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', `/CN=${NAME}`, '-addext', `subjectAltName=DNS:${NAME}`, '-keyout', join(dir, 'k'), '-out', join(dir, 'c')], { stdio: 'ignore' });
  const front = createFront({ key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }, (q, r) => {
    const h = { ...q.headers, host: `${NAME}:${port}`, 'tailscale-user-login': 'owner@example.com' }; if (h.origin === `https://${NAME}:${outside}`) h.origin = `https://${NAME}:${port}`;
    const to = request({ host: '127.0.0.1', port, path: q.url, method: q.method, headers: h }, (m) => { r.writeHead(m.statusCode, m.headers); m.pipe(r); }); to.on('error', () => r.destroy()); q.pipe(to);
  }), outside = await on(front), url = `https://${NAME}:${outside}/`;
  const wait = async (what, f) => { for (let i = 0; i < 80; i++) { if (await f()) return; await nap(100); } assert.fail(`waited for ${what}: ${await js('document.body.innerText.slice(0, 300)')} ${logs}`); };
  try {
    await send('Security.setIgnoreCertificateErrors', { ignore: true }); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `globalThis.refused = []; document.addEventListener('securitypolicyviolation', (e) => refused.push(e.violatedDirective + ' ' + e.blockedURI + ' ' + e.sourceFile));` });
    const { code } = await door.act({ op: 'add' });
    await go(url); assert.match(await js('document.body.innerText'), /Add to Home Screen/); assert.equal(await js(`document.getElementById('in').hidden`), true, 'no code in the browser: its cookies are not the app\'s'); await shot('phone-add');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(navigator, 'standalone', { value: true })` }); await go(url); assert.equal(await js(`document.getElementById('in').hidden`), false); await shot('phone-code');
    const type = (t) => js(`document.getElementById('code').value = ${JSON.stringify(t)}; document.querySelector('form button').click()`);
    await type('AAAA-AAAA'); await wait('a wrong code', () => js(`document.getElementById('said').textContent === 'Wrong or old code'`)); assert.deepEqual(did, [], 'the desk was not asked anything yet'); assert.deepEqual(await js('refused'), []);
    await type(code.toLowerCase()); await wait('the page', () => js(`document.body.innerText.includes('Fix the till')`)); await nap(1500); await shot('phone-in');
    assert.equal(await js('document.cookie'), '', 'no script reads the key'); assert.deepEqual(await js('refused'), [], 'the page works under the door\'s policy');
    const no = await js(`(async () => { const s = document.createElement('script'); s.textContent = 'globalThis.ran = 1'; document.head.append(s); const f = document.createElement('iframe'); f.sandbox = 'allow-scripts'; f.srcdoc = '<script>parent.postMessage("ran", "*")</scr' + 'ipt>'; let said = ''; addEventListener('message', (e) => { said += e.data; }); document.body.append(f); await new Promise((r) => setTimeout(r, 500)); f.remove(); const out = await fetch('https://example.com/').then(() => 'out', () => 'no'); return [globalThis.ran ?? 'no', said || 'no', out]; })()`);
    assert.deepEqual(no, ['no', 'no', 'no'], 'nothing written into the page runs or gets out');
    const sealed = await js(`(async () => { const said = []; addEventListener('message', (e) => said.push(e.data)); for (const src of ['/sealed-probe.html', '/sealed-page.html']) { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.name = '<script>parent.postMessage({ ran: self.origin }, "*"); fetch("/live/state").catch(() => parent.postMessage({ asked: "no" }, "*"))</scr' + 'ipt>'; f.src = src; document.body.append(f); await new Promise((r) => setTimeout(r, 700)); f.remove(); } return said; })()`);
    assert.deepEqual(sealed, [{ t: 'probe', sure: true, walled: true }, { ran: 'null' }, { asked: 'no' }], 'a page of a chat runs behind the wall, through the door too');
    const its = await js(`import('/phone-push.ts').then(async () => { try { return [typeof phonePush.set, await phonePush.on()]; } catch (e) { return String(e); } })`);
    const [phone] = (await door.act({ op: 'list' })).phones; assert.ok(phone); await door.act({ op: 'add' }); await door.act({ op: 'remove', id: phone.id }); await go(url); await wait('the code again', () => js(`!!document.getElementById('code')`)); assert.deepEqual(await js(`fetch('/live/state').then((r) => r.status)`), 403);
    const off = logs.filter((l) => l.includes('not on the list')); console.log('PHONE DOOR OK', 'push:', JSON.stringify(its), 'asked:', [...new Set(did.map((d) => d.split('?')[0]))].join(', '), 'refused:', [...new Set(off)].join(' | ') || 'none');
  } finally { door.stop(); for (const s of [front, desk]) { s.close(); s.closeAllConnections(); } rmSync(dir, { recursive: true, force: true }); }
};
