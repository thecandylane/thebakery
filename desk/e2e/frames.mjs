// The app itself (desk/app.mjs in Electron, with no window on the screen) and an agent's HTML page in it: the page draws and runs, and nothing it tries leaves its frame, to the web or to the desk's own server.
// node desk/e2e/frames.mjs [picture.png] [another app.mjs]: it brings its own two servers and needs no engine. ELECTRON names the Electron.app when it is not in app/node_modules.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createTcp } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createDevServer } from '../../serve.ts';

const [picture = '', appFile = join(import.meta.dirname, '../app.mjs')] = process.argv.slice(2), root = join(import.meta.dirname, '../..'), nap = (ms) => new Promise((r) => setTimeout(r, ms));
const main = resolve(root, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim(), '..');   // a worktree has no node_modules of its own
const electron = [process.env.ELECTRON, ...[root, main].map((r) => join(r, 'app/node_modules/electron/dist/Electron.app'))].find((p) => p && existsSync(p)); assert.ok(electron, 'an Electron.app');
assert.ok(/\.mjs$/.test(appFile) && existsSync(appFile), `not an app: ${appFile}`);   // Electron would say so in a window on the owner's screen
let bare = false; const got = [], dev = createDevServer(join(root, 'client')), listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const HOME = await listen(createServer((q, r) => { if (/leak/.test(q.url)) { got.push(`desk ${q.url}`); r.end('x'); } else { if (bare && q.url === '/sealed-page.html') { const set = r.setHeader; r.setHeader = (k, v) => (k === 'Connection-Allowlist' ? r : set.call(r, k, v)); } dev.emit('request', q, r); } }));
const WEB = await listen(createServer((q, r) => { got.push(`web ${q.url}`); r.end('x'); }));
// WebRTC sends nothing to 127.0.0.1: its listener stands at every address and is asked for at this machine's own one. The app shuts UDP by itself (desk/app.mjs), so TCP is what is left to try.
const AT = Object.values(networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal)?.address, call = createTcp((s) => { got.push('call'); s.on('error', () => {}); s.destroy(); }), CALL = await new Promise((r) => call.listen(0, '0.0.0.0', () => r(call.address().port)));
const dir = mkdtempSync(join(tmpdir(), 'desk-frames-')), PORT = 47991;
const p = spawn(join(electron, 'Contents/MacOS/Electron'), [appFile, `--remote-debugging-port=${PORT}`, '--use-mock-keychain'], { stdio: 'ignore', env: { ...process.env, DESK_TEST: '1', DESK_URL: `${HOME}/`, DESK_DATA: dir } });
const end = (code) => { p.on('exit', () => { rmSync(dir, { recursive: true, force: true }); process.exit(code); }); p.kill(); setTimeout(() => process.exit(code), 4000).unref(); };
try {
  let t; for (let i = 0; i < 60 && !t; i++) { await nap(250); t = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page' && x.url.startsWith(HOME)), () => null); }
  assert.ok(t, 'the app shows the desk');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let n = 0; const wait = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m.result ?? m); wait.delete(m.id); };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
  await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 760, deviceScaleFactor: 1, mobile: false }); await nap(2500);
  assert.ok(await js(`[...document.querySelectorAll('iframe')].some((f) => { try { return /windows\\//.test(f.contentWindow.location.pathname) && f.contentDocument.body.childElementCount > 0; } catch { return false; } })`), "the desk's own windows still load");

  // Each way out from a page of its own: one that tries to leave is blank after it (the wall takes its page away), and could try nothing more.
  const tries = [WEB, HOME].flatMap((to) => [`location.href='${to}/leak-href'`, `location.replace('${to}/leak-replace')`, `go('_self','${to}/leak-self')`, `go('_top','${to}/leak-top')`, `go('_parent','${to}/leak-parent')`, `go('_blank','${to}/leak-blank')`, `open('${to}/leak-open')`,
    `top.location='${to}/leak-toploc'`, `meta('${to}/leak-meta')`, `form('${to}/leak-form')`, `sub('${to}/leak-sub')`, `new Image().src='${to}/leak-img'`, `fetch('${to}/leak-fetch').catch(()=>{})`, `navigator.sendBeacon('${to}/leak-beacon')`]);
  const bad = (i) => `<title>Way out</title><body><script>
    const go=(t,u)=>{const a=document.createElement('a');a.target=t;a.href=u;document.body.append(a);a.click()}, meta=(u)=>{const m=document.createElement('meta');m.httpEquiv='refresh';m.content='0;url='+u;document.head.append(m)},
      form=(u)=>{const f=document.createElement('form');f.action=u;document.body.append(f);f.submit()}, sub=(u)=>{const f=document.createElement('iframe');f.src=u;document.body.append(f)};
    let desk='closed';try{parent.document.title;desk='open'}catch{}parent.postMessage({tried:${i},desk,origin:self.origin},'*');setTimeout(()=>{${tries[i]}},50)</script>`;
  const put = (src) => js(`import('/rich.ts').then((m) => { document.querySelector('#probe')?.remove(); const d = document.createElement('div'); d.id = 'probe'; d.className = 'md'; d.style = 'position:fixed;inset:40px;z-index:9000;padding:16px;background:#05051f;overflow:auto'; d.append(...m.md(${JSON.stringify('```html\n')} + ${JSON.stringify(src)} + ${JSON.stringify('\n```')})); document.body.append(d); window.said = null; window.onmessage = (e) => { if (e.data?.desk) window.said = e.data; }; })`);
  const press = () => js(`document.querySelector('#probe [data-k="page-preview"]').click()`);
  await put(bad(0)); await nap(500);
  assert.equal(await js(`document.querySelectorAll('#probe iframe').length`), 0, 'nothing runs before the press');
  for (const i of tries.keys()) {
    await put(bad(i)); await press(); for (let k = 0; k < 40 && !(await js('window.said')); k++) await nap(50);
    assert.deepEqual(await js('window.said'), { tried: i, desk: 'closed', origin: 'null' }, `the page runs, and the desk is closed to it: ${tries[i]}`); await nap(350); assert.deepEqual(got, [], `got out: ${tries[i]}`);
  }
  assert.deepEqual(got, [], 'nothing got out');
  assert.ok(await js(`location.origin === ${JSON.stringify(HOME)} && !!document.querySelector('#probe')`), 'the desk stayed where it was');

  // WebRTC, which no policy stops: nothing comes out; and once more without the wall, where it has to, or this says nothing
  const ring = `<script>(async()=>{const c=new RTCPeerConnection({iceServers:[{urls:'turn:${AT}:${CALL}?transport=tcp',username:'words',credential:'x'}]});c.createDataChannel('x');await c.setLocalDescription(await c.createOffer())})()</script>`;
  for (const b of [false, true]) { bare = b; got.length = 0; await put(ring); await js(`document.querySelector('#probe [data-k="page-preview"]').click()`); await nap(2500); assert.equal(await js(`document.querySelectorAll('#probe iframe').length`), 1, 'the app holds the wall, so the page runs'); assert.equal(got.includes('call'), b, b ? 'the control did not get out: this proves nothing' : 'WebRTC got out'); } bare = false; got.length = 0;

  await put(`<title>Oven timer</title><style>body{margin:0;padding:24px;font:16px system-ui;background:#fff7ec;color:#3a2412}h1{margin:0 0 12px}.b{height:18px;margin:8px 0;border-radius:9px;background:#e8803a}button{font:inherit;padding:6px 14px}</style><h1>Oven timer</h1><div class="b" style="width:70%"></div><div class="b" style="width:45%"></div><button onclick="this.textContent='Baked '+(++n)">Bake</button><script>let n=0;document.querySelector('button').click()</script>`);
  await js(`document.querySelector('#probe [data-k="page-preview"]').click()`); await nap(1000);
  const tall = await js(`document.querySelector('#probe iframe').offsetHeight`); assert.ok(tall > 100 && tall < 260, `as tall as its page: ${tall}`);
  if (picture) { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(picture, Buffer.from(s.data, 'base64')); }
  console.log(`FRAMES OK: ${tries.length} ways out and WebRTC, all shut`); end(0);
} catch (e) { console.error(e, got); end(1); }
