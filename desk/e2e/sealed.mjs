// Nothing gets out of a sealed frame, in a real browser: node desk/e2e/browser.mjs desk/e2e/sealed.mjs <folder for pictures>
// An html block of a chat (after a press on Preview) and a mod's widget and overlay try each way out: WebRTC over UDP and TCP, a page inside the page, and all that no CSP stops. Each is tried once more without the header that is the wall: there it has to come out, or this says nothing.
import assert from 'node:assert/strict';
import { createSocket } from 'node:dgram';
import { createServer } from 'node:http';
import { createServer as createTcp } from 'node:net';
import { networkInterfaces } from 'node:os';
import { createDevServer } from '../../serve.ts';
if (process.argv[1] === import.meta.filename) { console.error('By itself this tests nothing. Run: node desk/e2e/browser.mjs desk/e2e/sealed.mjs <folder for pictures>'); process.exit(1); }

export default async ({ js, nap, shot, send }) => {
  const go = async (url) => { await send('Page.navigate', { url }); await nap(400); };
  let lines = 0, web = [], rtc = { udp: 0, tcp: 0 }, bare = '';   // bare: 'pages' takes the wall off the frames only, 'all' off the try too, as a browser that does not know it
  const listen = (s, h = '127.0.0.1') => new Promise((r) => s.listen(0, h, () => r(s.address().port)));
  const out = createServer((q, r) => { web.push(q.url); r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Connection', 'close'); r.end('out'); }).on('connection', () => lines++), tcp = createTcp((s) => { rtc.tcp++; s.on('error', () => {}); s.destroy(); }), udp = createSocket('udp4'); udp.on('message', () => rtc.udp++);
  // WebRTC sends nothing to 127.0.0.1, so its listeners stand at every address and are asked for at this machine's own one
  const at = Object.values(networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal)?.address; assert.ok(at, 'this machine has an address of its own');
  const E = `http://127.0.0.1:${await listen(out)}`, T = await listen(tcp, '0.0.0.0'), U = await new Promise((r) => udp.bind(0, '0.0.0.0', () => r(udp.address().port)));
  const files = createDevServer(new URL('../../client', import.meta.url).pathname), serve = files.listeners('request')[0]; files.removeAllListeners('request');
  files.on('request', (q, r) => { if (q.url === '/blank') { r.setHeader('Content-Type', 'text/html'); return r.end('<!doctype html><link rel="stylesheet" href="/temple.css"><link rel="stylesheet" href="/agent-pane.css"><body>'); }
    if (bare === 'away' && q.url === '/sealed-yes') return;   // a desk that does not answer
    if (bare === 'all' || (bare && !q.url.startsWith('/sealed-probe'))) { const set = r.setHeader; r.setHeader = (k, v) => (k === 'Connection-Allowlist' ? r : set.call(r, k, v)); } serve(q, r); });
  const home = `http://127.0.0.1:${await listen(files)}`;

  const call = `(async () => { const c = new RTCPeerConnection({ iceServers: [{ urls: 'stun:${at}:${U}' }, { urls: 'turn:${at}:${U}', username: 'words', credential: 'x' }, { urls: 'turn:${at}:${T}?transport=tcp', username: 'words', credential: 'x' }] }); c.createDataChannel('x'); await c.setLocalDescription(await c.createOffer()); })()`;
  const inner = (code) => `{ const f = document.createElement('iframe'); f.srcdoc = ${JSON.stringify(`<script>${code}</script>`).replace(/<\//g, '<\\/')}; document.documentElement.append(f); }`;
  const leave = (to) => `setTimeout(() => { location.href = '${E}/${to}?words'; }, 200)`;
  const TRIES = { call, 'call from a page inside': inner(call), leave: leave('leave'), refresh: `{ const m = document.createElement('meta'); m.httpEquiv = 'refresh'; m.content = '0;url=${E}/refresh?words'; document.head.append(m); }` };
  const block = (page) => js(`(async () => { const { md } = await import('/rich.ts'); const d = document.createElement('div'); d.className = 'md'; d.style.cssText = 'padding:16px;background:#05051f;color:#fff'; d.append(...md(${JSON.stringify('```html\n')} + ${JSON.stringify(page)} + '\\n\`\`\`')); document.body.replaceChildren(d); d.querySelector('[data-k="page-preview"]').click(); await new Promise((r) => setTimeout(r, 700)); })()`);
  // The host as the desk has it, with mods that were added: a widget in the page, or an overlay
  const mod = (kind, source) => js(`(async () => { const { createModHost } = await import('/mod-host.ts'); window.host?.sync([]); document.body.replaceChildren(); window.dead = []; window.sets = [];
    window.host = createModHost(document.body, { onAt() {}, onBlip() {}, onStoreSet: (id, k, v) => sets.push([k, v]), onDead: (id) => dead.push(id), source: () => ${JSON.stringify(source)}, seed: () => 1, stored: () => ({}), onWidget: (id) => { const f = host.widgetFrame(id); if (f) document.body.append(f); } });
    host.sync([{ id: 'u-1', title: 'Test', icon: 'mods', builtin: false, hasOverlay: ${kind === 'overlay'}, hasWidget: ${kind === 'widget'}, on: true, grants: { feed: true, desk: true, storage: true, sound: false }, stopped: false }]); await new Promise((r) => setTimeout(r, 700)); })()`);
  const kinds = { 'html block': (code) => block(`<h1>Hi</h1><script>${code}</script>`), widget: (code) => mod('widget', code) };
  try {
    await go(`${home}/blank`); assert.equal(await js(`import('/sealed.ts').then((m) => m.walled())`), true, 'this browser holds the wall');
    // What behaves works: scripts, its height, the letters of the desk, what a mod keeps, a worker and its canvas
    await js(`window.said = []; addEventListener('message', (e) => said.push(e.data)); 0`);
    await block('<!doctype html><html lang="en"><title>Oven</title><style>body{margin:0}div{height:200px}</style><div id="a"></div><script>a.textContent = "run"; parent.postMessage({ ran: a.textContent, name, own: self.origin, mode: document.compatMode }, "*")</script>'); await shot('sealed-block');
    assert.deepEqual(await js(`said.find((x) => x.ran)`), { ran: 'run', name: '', own: 'null', mode: 'CSS1Compat' }); assert.equal(await js(`document.querySelector('.mframe').offsetHeight`), 200, 'as tall as its page');
    await mod('widget', `bakery.root.textContent = 'w'; document.fonts.load("20px VT323").then((l) => bakery.store.set('w', l.length))`); assert.deepEqual(await js('[sets, dead]'), [[['w', 1]], []], 'a widget runs, with its letters, and one load is no leaving');
    await mod('overlay', `bakery.store.set('o', typeof document)`); assert.deepEqual(await js('[sets, dead]'), [[['o', 'undefined']], []], 'an overlay runs in its worker');
    let missing = [];
    for (const [kind, run] of Object.entries(kinds)) for (const [what, code] of Object.entries(TRIES)) {
      const once = async (b) => { bare = b; web = []; rtc = { udp: 0, tcp: 0 }; await go(`${home}/blank`); await run(code); await nap(what.startsWith('call') ? 800 : 300); return { ...rtc, web: web.join(' ') }; };
      const held = await once(''), open = await once('pages'); bare = '';
      console.log(`${kind}, ${what}: with the wall ${JSON.stringify(held)}, without ${JSON.stringify(open)}`); assert.deepEqual(held, { udp: 0, tcp: 0, web: '' }, `${kind}: ${what} got out`);
      if (what.startsWith('call')) for (const k of ['udp', 'tcp']) { if (!open[k]) { assert.ok(process.env.BAKERY_FENCE, `The control sent nothing over ${k}: this proves nothing`); missing.push(k); } } else assert.ok(open.web, `the control stayed in too: ${kind}, ${what} says nothing`);
    }
    // A browser without the wall: a page of a chat is drawn and silent, and no mod that was added runs. The control is the same page in a frame that may run scripts, as it was written.
    bare = 'all'; await go(`${home}/blank`); assert.equal(await js(`import('/sealed.ts').then((m) => m.walled())`), false); web = []; rtc = { udp: 0, tcp: 0 };
    const BIG = 'style="display:block;width:300px;height:100px;background:#fc8"', svg = (a) => `<svg width="300" height="100" style="display:block">${a}<rect width="300" height="100" fill="#fc8"/></a></svg>`, shadow = (x) => `<div><template shadowrootmode="open">${x}</template></div>`;
    const QUIET = { preconnect: `<link rel="preconnect" href="${E}">`, 'preconnect in a shadow root': shadow(`<link rel="preconnect" href="${E}">`), 'preconnect that a repair of the text brings out': `<h1>Drawn</h1><a href="${E}">x</a><form><math><mtext></form><form><mglyph><style></math><link rel="preconnect" href="${E}">`, refresh: `<meta http-equiv="refresh" content="0;url=${E}/refresh">`,
      'a pressed link': `<a ${BIG} href="${E}/a">x</a>`, 'a pressed link in a shadow root': shadow(`<a ${BIG} href="${E}/shadow">x</a>`), 'a pressed link of a drawing': svg(`<a xlink:href="${E}/svg">`), 'a link an animation puts there': svg(`<a href="#"><set attributeName="href" to="${E}/set"/>`), 'a pressed part of a map': `<img usemap="#m" width="300" height="100" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><map name="m"><area shape="default" href="${E}/area"></map>` };
    const heard = async () => { const all = []; for (const f of (await send('Page.getFrameTree')).frameTree.childFrames ?? []) all.push(...((await send('Accessibility.getFullAXTree', { frameId: f.frame.id })).nodes ?? []).map((n) => n.name?.value)); return all.join(' '); };
    const quiet = async (what, make) => { await go(`${home}/blank`); web = []; lines = 0; await make(); await nap(700); const text = await heard(); if (/press|animation/.test(what)) { const [x, y] = await js(`(() => { const b = document.querySelector('iframe').getBoundingClientRect(); return [b.x + 60, b.y + 40]; })()`); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await nap(400); } return { lines, web: web.join(' '), text }; };
    let tried = true;
    for (const [what, html] of Object.entries(QUIET)) {
      const page = `<style>body{margin:0}</style>${html}<h1>Drawn</h1><script>document.body.append('it ran')</script>`;
      const held = await quiet(what, () => block(page)); if (what === 'a pressed link') await shot('sealed-no-wall'); const open = await quiet(what, () => js(`(() => { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.srcdoc = ${JSON.stringify(page).replace(/<\//g, '<\\/')}; f.style.cssText = 'width:900px;height:300px'; document.body.replaceChildren(f); })()`));
      console.log(`no wall, ${what}: silent ${JSON.stringify([held.lines, held.web])}, as written ${JSON.stringify([open.lines, open.web])}`);
      assert.deepEqual([held.lines, held.web], [0, ''], `${what} got out`); assert.match(held.text, /Drawn/); assert.doesNotMatch(held.text, /it ran/, 'no script'); 
      if (what.startsWith('preconnect')) {   // Chrome's headless shell makes no such connection at all, Safari does: so the <link> is looked for in the page that is shown, read as a frame reads it, shadow roots too
        const links = await js(`(async () => { const { silent } = await import('/sealed.ts'), page = ${JSON.stringify(page).replace(/<\//g, '<\\/')}, all = (n) => [...n.querySelectorAll('*')].reduce((s, e) => s + (e.localName === 'link') + (e.shadowRoot ? all(e.shadowRoot) : 0), 0); return [silent(page), page, new DOMParser().parseFromString(page, 'text/html').documentElement.outerHTML].map((x) => all(Document.parseHTMLUnsafe(x))); })()`);
        assert.equal(links[0], 0, `${what} is still there`); assert.ok(links[1] || links[2], `the control has none, as written or repaired once: ${what} says nothing`); if (!open.lines) tried = false;
      } else assert.ok(open.web, `the control stayed in too: ${what} says nothing`);
    }
    await go(`${home}/blank`); web = []; rtc = { udp: 0, tcp: 0 };
    for (const k of ['widget', 'overlay']) { await mod(k, call); assert.equal(await js(`document.querySelectorAll('iframe').length`), 0, k); } await nap(800); assert.deepEqual([rtc, web], [{ udp: 0, tcp: 0 }, []]);
    bare = 'away'; await go(`${home}/blank`); await block('<h1>Drawn</h1>'); await nap(5000); assert.match(await heard(), /Drawn/, 'no answer ends in the silent page'); assert.equal(await js(`document.querySelector('.mframe').getAttribute('sandbox')`), ''); bare = 'all';
    if (!tried) console.log('A connection by preconnect was not tried: this browser makes none. That no <link> is left in the page was.');
    for (const k of new Set(missing)) console.log(`NOT TRIED here: WebRTC over ${k}. The control did not get out of this fence either. Run this outside a fence.`);
    console.log('SEALED OK');
  } finally { for (const s of [out, files]) { s.close(); s.closeAllConnections(); } udp.close(); tcp.close(); }
};
