// The rights as the owner sees them: node desk/e2e/browser.mjs desk/e2e/app-cards.mjs <folder for pictures>. The real page and the real book of apps with the tiny apps of try-apps/; no engine, and no internet: what a call brings is made up.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { filesDoor } from '../app-files.ts';
import { appsIn } from '../apps.ts';
import { THE_OWNER } from '../may.ts';

if (process.argv[1] === import.meta.filename) { console.error('By itself this tests nothing. Run: node desk/e2e/browser.mjs desk/e2e/app-cards.mjs <folder for pictures>'); process.exit(1); }

export default async ({ go, js, shot, nap, send }) => {
  const dir = mkdtempSync(join(tmpdir(), 'app-cards-')), data = join(dir, 'data'); mkdirSync(data); let src = '', picked = '', asked = [], bare = false;
  const net = { fetch: async (_id, ask, way) => { way.lets(ask.url); asked.push(ask.url.href); return { status: 200, headers: {}, body: 'hello' }; } };
  const book = await appsIn({ data, own: join(dir, 'none'), log: () => {}, read: {}, net, files: filesDoor({ home: join(dir, 'home'), shut: () => [data] }), run: { call: async () => null, stop() {} } });
  const files = createDevServer(new URL('../../client', import.meta.url).pathname), serve = files.listeners('request')[0]; files.removeAllListeners('request');
  files.on('request', async (req, res) => {
    if (bare) { const w = res.writeHead, set = res.setHeader; res.setHeader = (k, v) => (k === 'Connection-Allowlist' ? res : set.call(res, k, v)); res.writeHead = (code, h) => { const { 'Connection-Allowlist': _, ...rest } = h ?? {}; return w.call(res, code, rest); }; }   // a browser with no wall against WebRTC
    const path = new URL(req.url, 'http://x').pathname; if (!path.startsWith('/live/')) return serve(req, res);
    const say = (v) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); }, parts = []; for await (const c of req) parts.push(c); const b = parts.length ? JSON.parse(Buffer.concat(parts).toString() || 'null') : null, app = /^\/live\/app\/([\w.-]+)\/([\w.-]+)$/.exec(path);
    if (path === '/live/state') return say({ pid: 1, baker: '', load: 0, machines: [{ id: 'laptop', title: 'This Mac', kind: 'laptop', online: true }], projects: [], agents: [] });
    if (path === '/live/apps' && req.method === 'GET') return say(book.list());
    if (app || path === '/live/apps') { try { return say({ ok: true, data: await (app ? book.call(app[1], app[2], b, THE_OWNER) : book.press(b.op === 'look' ? { op: 'look', path: src } : b.op === 'choose' ? { ...b, path: picked } : b)) }); } catch (e) { return say({ ok: false, error: e.message }); } }
    if (path === '/live/mac') { res.statusCode = 404; return res.end(); } if (path === '/live/jobs' || path === '/live/kinds') return say([]); return say({ ok: true, data: [] });
  });
  await new Promise((r) => files.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${files.address().port}/`;
  const wait = async (expr, what = expr) => { for (let i = 0; i < 60; i++) { if (await js(expr)) return; await nap(150); } assert.fail(what); }, F = `document.querySelector('.win[data-id="mods"] iframe')`;
  const press = async (sel, by = 'button') => { const p = await js(`(()=>{const f=${F},b=[...f.contentDocument.querySelectorAll('${by}')].find(x=>(x.getAttribute('aria-label')||x.textContent)===${JSON.stringify(sel)});if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),o=f.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2]})()`); assert.ok(p, `the ${by} ${sel}`); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await nap(400); };
  const text = (sel = 'body') => js(`${F}.contentDocument.querySelector('${sel}')?.innerText ?? ''`), clip = { x: 1090, y: 50, width: 480, height: 660 };
  const add = async (name, change) => { src = join(dir, name); cpSync(join(import.meta.dirname, 'try-apps', name), src, { recursive: true }); if (change) { const f = join(src, 'bakery-app.json'); writeFileSync(f, JSON.stringify(change(JSON.parse(readFileSync(f, 'utf8'))))); } await wait(`[...(${F}?.contentDocument?.querySelectorAll('button') ?? [])].some((b) => b.textContent === 'Add app')`, 'the window has drawn'); await press('Add app'); await wait(`!!${F}.contentDocument.querySelector('.appcard')`, 'the card'); console.log(`--- the card, ${name}:\n${await text('.appcard')}\n---`); };
  try {
    await go(url); const layout = { wins: { mods: { x: 1100, y: 60, w: 460, h: 640, state: 'open' }, ...Object.fromEntries(['jobs', 'machines', 'needs'].map((id) => [id, { x: 300, y: 30, w: 300, h: 300, state: 'closed' }])) }, order: ['mods'] };
    await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ text: 'plain', win: 'paper', power: 'on', sound: false }))}); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify(layout))}); addEventListener('beforeunload', () => {});`); await go(url);
    // net: each host a switch, one line about what may leave, and a place for the owner's own address, which is kept and not shown again
    await add('net'); assert.match(await text('.appcard'), /What it sees, it can send there\./); await shot('card-net', clip); await press('Try net: Connect to example.com'); await press('Try net: Connect to an address you type: Your server'); await press('Install');
    const W = `document.querySelector('.win[data-id="a:try.net:main"] iframe')`; await wait(`!!${W}`, 'it opens'); await wait(`!!${F}.contentDocument.querySelector('.addr input')`, 'a place to type'); await press('Try net: Connect to an address you type: Your server', 'input');
    await send('Input.insertText', { text: 'http://192.168.1.20:8123/' }); await js(`window.dispatchEvent(new Event('focus'))`); await js(`${F}.contentWindow.dispatchEvent(new Event('focus'))`); await nap(500); await send('Input.insertText', { text: 'secret-9' }); await press('Save');
    await wait(`${F}.contentDocument.querySelector('.addr input').placeholder === '192.168.1.20:8123'`, 'typed through a drawing of the page, and only its host stands there'); assert.ok(!(await js(`${F}.contentDocument.body.innerHTML`)).includes('secret-9')); await shot('card-net-in', clip);
    await assert.doesNotReject(book.call('try.net', 'bakery.fetch', { args: { at: 'own' } }, THE_OWNER)); assert.equal(asked.at(-1), 'http://192.168.1.20:8123/secret-9');
    await add('net', (m) => ({ ...m, version: '1.1.0', rights: { ...m.rights, net: ['example.com', 'data.iana.org'] } })); assert.match(await text('.appcard'), /Try net 1\.0\.0 to 1\.1\.0/); assert.match(await text('.appcard'), /Connect to data\.iana\.org\s*new/); await shot('card-update', clip); await press('Update'); await wait(`/1/.test('1') && !${F}.contentDocument.querySelector('.appcard')`); assert.deepEqual(book.list().apps[0].rights.filter((r) => r.on).map((r) => r.right), ['net:example.com', 'typed:own']);
    // secrets: the card says where it goes and that the app never sees it; the page only learns whether there is one. This browser is no Bakery app, so it offers no place to type one
    await add('secrets'); assert.match(await text('.appcard'), /Use your Example token, only at example\.com\. The app never sees it/); await shot('card-secrets', clip); await press('Try secrets: Use your Example token, only at example.com. The app never sees it'); await press('Install'); await wait(`/Enter it in The Bakery app/.test(${F}.contentDocument.body.innerText)`);
    const at = book.list().apps.find((a) => a.id === 'try.secrets').rights.find((r) => r.right === 'secret:token').slot; assert.ok(book.keys.call({ op: 'put', slot: at, key: 'made-up-MARKED-key' }).ok); await js(`${F}.contentWindow.dispatchEvent(new Event('focus'))`); await wait(`/Entered/.test(${F}.contentDocument.body.innerText)`); assert.ok(!(await js(`${F}.contentDocument.body.innerHTML`)).includes('MARKED')); await shot('card-secrets-in', clip);
    // files: two rights, one place; the page of the app reads, writes one line and shows a picture out of the folder, and cannot step beside it
    if (process.platform === 'darwin') {
      const home = join(dir, 'home'), box = join(home, 'Pictures', 'box'); mkdirSync(box, { recursive: true }); writeFileSync(join(box, 'words.txt'), 'words\n'); writeFileSync(join(home, 'Pictures', 'beside.txt'), 'BESIDE'); writeFileSync(join(box, 'dot.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4GBgQEADgcBArQp4YsAAAAASUVORK5CYII=', 'base64'));
      await add('files'); assert.match(await text('.appcard'), /See the files in a folder you pick: A test folder\s+Change the files in a folder you pick: A test folder\s+See one file you pick: A test file/); await shot('card-files', clip); for (const w of ['See', 'Change']) await press(`Try files: ${w} the files in a folder you pick: A test folder`); await press('Install');
      const own = `Pick: Try files, See the files in a folder you pick: A test folder`; await wait(`[...${F}.contentDocument.querySelectorAll('button')].filter((b) => /^Pick/.test(b.getAttribute('aria-label') ?? '')).length === 1`, 'one place for both'); picked = box; await press(own); await wait(`/box/.test(${F}.contentDocument.body.innerText)`); await shot('card-files-in', clip);
      const html = await book.call('try.files', 'bakery.page', { window: 'main' }, THE_OWNER); assert.match(html, /createObjectURL/); await go(url); await wait(`!!document.querySelector('.win[data-id="a:try.files:main"] iframe')`); for (let i = 0; i < 40 && readFileSync(join(box, 'words.txt'), 'utf8') !== 'words\none more\n'; i++) await nap(150); assert.equal(readFileSync(join(box, 'words.txt'), 'utf8'), 'words\none more\n'); await nap(500); await shot('files-page');
    }
    // widgets: a tile of its own, which hears no key the owner types elsewhere and is gone with its right
    await add('widgets'); assert.match(await text('.appcard'), /Show a tile on your desk: Try tile/); await shot('card-widgets', clip); for (const w of ['Show a tile on your desk: Try tile', 'Keep its own data on this machine']) await press(`Try widgets: ${w}`); await press('Install');
    const T = `document.querySelector('.win.tile[data-id="a:try.widgets:tile"]')`; await wait(`!!${T}?.querySelector('iframe')`, 'the tile'); await nap(700); const kept = (key) => book.call('try.widgets', 'bakery.store', { op: 'get', key }, THE_OWNER); assert.equal(await kept('n'), 1);
    await js(`(() => { const i = document.createElement('input'); i.id = 'mine'; i.style.cssText = 'position:fixed;left:0;top:0;z-index:99999'; document.body.append(i); i.focus(); })()`); await nap(300); for (const k of 'words') { await send('Input.dispatchKeyEvent', { type: 'keyDown', text: k, key: k }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await nap(40); } assert.equal(await js(`document.getElementById('mine').value`), 'words'); assert.equal(await kept('heard'), null); await js(`document.getElementById('mine').remove()`); await shot('tile');
    await press('Try widgets: Show a tile on your desk: Try tile'); await wait(`!${T}`, 'gone with its right'); await assert.rejects(book.call('try.widgets', 'bakery.page', { window: 'tile' }, THE_OWNER), /Not granted/);
    // a browser that cannot shut an app in: one that was given something does not open there and says why; one with nothing does
    bare = true; await go(url); await wait(`[...document.querySelectorAll('.app-off')].some((e) => /can't lock this app in/.test(e.innerText))`, 'it says why'); assert.equal(await js(`document.querySelectorAll('.win[data-id="a:try.files:main"] iframe').length`), 0); await shot('no-wall'); bare = false;
    console.log('ok');
  } finally { files.closeAllConnections(); files.close(); }
};
