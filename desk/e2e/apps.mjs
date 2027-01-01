// The apps as the owner sees them: node desk/e2e/browser.mjs desk/e2e/apps.mjs <folder for pictures>. The real page and the real book of apps (desk/apps.ts) on made-up desk data; no engine.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { appsIn } from '../apps.ts';
import { THE_OWNER } from '../may.ts';

export default async ({ go, js, shot, click, nap, send }) => {
  const dir = mkdtempSync(join(tmpdir(), 'apps-browser-')), data = join(dir, 'data'), src = join(dir, 'weather'); mkdirSync(data); mkdirSync(src);
  writeFileSync(join(src, 'index.html'), `<style>p{margin:12px}</style><p id="p">Weather</p><script>bakery.read('projects').then((l) => { p.textContent = 'sees ' + l.map((x) => x.title); }, (e) => { p.textContent = e.message; });</script>`); writeFileSync(join(src, 'server.mjs'), '');
  writeFileSync(join(src, 'bakery-app.json'), JSON.stringify({ id: 'acme.weather', version: '1.2.0', title: 'Weather', publisher: 'acme', bakery: '>=1.0.0', platforms: ['darwin', 'linux', 'win32'], windows: [{ id: 'main', page: 'index.html', color: 'green', w: 340, h: 200 }], rights: { storage: true, read: ['agents', 'projects'], do: ['nav'] }, server: { run: 'server.mjs', calls: ['now'] }, actions: [{ id: 'note', title: 'Add a place', call: 'store.append:places', input: [{ name: 'text', label: 'Place' }] }] }));
  const book = await appsIn({ data, own: join(import.meta.dirname, '../../apps'), log: () => {}, read: { agents: async () => [], projects: async () => [{ id: 'p', title: 'Mill' }] }, run: { call: async () => 'now', stop() {} } });
  { const l = await book.press({ op: 'look', path: join(import.meta.dirname, 'pad-app') }); await book.press({ op: 'install', token: l.token, grants: ['storage', 'actions'] }); await book.call('acme.pad', 'bakery.store', { op: 'set', key: 'text', value: 'Buy flour\nCall the mill\n' }, THE_OWNER); }   // an app that is in already: one page that keeps a text
  const files = createDevServer(new URL('../../client', import.meta.url).pathname), serve = files.listeners('request')[0]; files.removeAllListeners('request');
  files.on('request', async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname; if (!path.startsWith('/live/')) return serve(req, res);
    const say = (v) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); }, parts = []; for await (const c of req) parts.push(c); const b = parts.length ? JSON.parse(Buffer.concat(parts).toString() || 'null') : null, app = /^\/live\/app\/([\w.-]+)\/([\w.-]+)$/.exec(path);
    if (path === '/live/state') return say({ pid: 1, baker: '', load: 0, machines: [{ id: 'laptop', title: 'This Mac', kind: 'laptop', online: true }], projects: [{ id: 'p', title: 'Mill', path: dir, color: 'yellow', machine: 'laptop' }], agents: [] });
    if (path === '/live/apps' && req.method === 'GET') return say(book.list());
    if (app || path === '/live/apps') { try { return say({ ok: true, data: await (app ? book.call(app[1], app[2], b, THE_OWNER) : book.press(b.op === 'look' ? { op: 'look', path: src } : b)) }); } catch (e) { return say({ ok: false, error: e.message }); } }
    if (path === '/live/mac') { res.statusCode = 404; return res.end(); } if (path === '/live/jobs' || path === '/live/kinds') return say([]); return say({ ok: true, data: [] });
  });
  await new Promise((r) => files.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${files.address().port}/`;
  const wait = async (expr, what = expr) => { for (let i = 0; i < 60; i++) { if (await js(expr)) return; await nap(200); } assert.fail(what); };
  const text = async () => book.call('acme.pad', 'bakery.store', { op: 'get', key: 'text' }, THE_OWNER), until = async (f, what) => { for (let i = 0; i < 40; i++) { if (await f()) return; await nap(100); } assert.fail(what); };
  const press = async (label) => { const p = await js(`(()=>{const f=document.querySelector('.win[data-id="mods"] iframe'),b=[...f.contentDocument.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||x.textContent)===${JSON.stringify(label)});if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),o=f.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2]})()`); assert.ok(p, `the button ${label}`); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await nap(500); };
  const mods = `document.querySelector('.win[data-id="mods"] iframe').contentDocument.body.innerText`;
  try {
    await go(url); const layout = { wins: { mods: { x: 1100, y: 60, w: 460, h: 640, state: 'open' }, 'a:acme.pad:main': { x: 400, y: 120, w: 420, h: 300, state: 'open' }, ...Object.fromEntries(['jobs', 'machines', 'needs', 'notepad'].map((id) => [id, { x: 300, y: 30, w: 300, h: 300, state: 'closed' }])) }, order: ['a:acme.pad:main', 'mods'] };
    await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ text: 'plain', win: 'paper', power: 'on', sound: false, pins: ['a:acme.pad:main', 'a:bakery.notepad:main', 'terminal'] }))}); localStorage.setItem('bakery.apps.v1', '[]'); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify(layout))}); addEventListener('beforeunload', () => {});`); await go(url);
    // The pad: its window where it was left, its chip in the bar, its words, typing, and a line that comes in from a command while it is open
    const PAD = '.win[data-id="a:acme.pad:main"]'; await wait(`!!document.querySelector('${PAD} iframe')`, 'the pad has its window'); await nap(1200);
    assert.equal(await js(`document.querySelector('${PAD}').style.width`), '420px', 'where it was left'); assert.ok(await js(`settingsHave = JSON.parse(localStorage.getItem('bakery.settings.v1')).pins.includes('a:acme.pad:main')`), 'its chip stays pinned');
    const at = await js(`(()=>{const r=document.querySelector('${PAD} .body').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 }); await nap(300);
    assert.equal(await js(`document.querySelector('${PAD}').classList.contains('front') || [...document.querySelectorAll('.win')].every((w) => Number(w.style.zIndex) <= Number(document.querySelector('${PAD}').style.zIndex))`), true, 'a press in the page brings its window to the front');
    await send('Input.insertText', { text: 'Yeast!' }); await until(async () => /Yeast!/.test(await text()), 'what is typed is kept'); assert.match(await text(), /Buy flour[^]*Call the mill/, 'beside what was there');
    const act = (id, args) => js(`import('/actions.ts').then((m) => m.run('${id}', ${JSON.stringify(args)})).then((e) => [e.ok, e.text, e.n])`), done = await act('acme.pad.add', { text: 'From the Baker' }); assert.deepEqual(done.slice(0, 2), [true, 'written']); await send('Input.insertText', { text: ' More' });
    await until(async () => /From the Baker/.test(await text()) && / More/.test(await text()), 'neither goes over the other'); assert.match((await act('acme.pad.read', {}))[1], /From the Baker/); await shot('apps-pad');
    // Put one in: nothing on until switched on, nothing in before Install
    await press('Add app'); await wait(`/It asks to:/.test(${mods})`, 'the rights are asked'); assert.equal(await js(`document.querySelector('.win[data-id="mods"] iframe').contentDocument.querySelectorAll('.appcard [aria-checked="true"]').length`), 0); console.log(`--- the card:\n${await js(`document.querySelector('.win[data-id="mods"] iframe').contentDocument.querySelector('.appcard').innerText`)}\n---`);
    assert.match(await js(`document.getElementById('sea2').style.clipPath`), /path|polygon/, 'the sea is cut around the card'); await shot('apps-rights', { x: 1090, y: 90, width: 480, height: 640 }); assert.equal(book.list().apps.length, 1); await press('Weather: Keep its own data on this machine'); await press('Install'); const W = '.win[data-id="a:acme.weather:main"]'; await wait(`!!document.querySelector('${W} iframe')`, 'it opens'); await nap(900);
    assert.deepEqual(book.list().apps[1].rights.map((r) => r.on), [true, false, false, false, false, false]); await shot('apps-installed'); assert.equal((await act('acme.weather.note', { text: 'x' }))[0], false, 'its command is out of reach without the right');
    await press('Weather: See the names of your projects'); assert.ok(book.list().apps[1].rights[2].on); await press('Weather'); await wait(`!document.querySelector('${W}')`, 'off, it is gone'); await press('Weather'); await wait(`!!document.querySelector('${W} iframe')`, 'on, it is back'); await nap(900); await shot('apps-granted');
    await press('Remove Weather'); await wait(`!document.querySelector('${W}') && /Put back/.test(${mods})`, 'in the trash'); await shot('apps-trash'); await press('Put back Weather'); await wait(`!/Put back/.test(${mods})`); assert.equal(book.list().apps.length, 2); console.log('ok');
  } catch (e) { console.log('mods says:', await js(mods)); await shot('apps-failed'); throw e; } finally { files.close(); files.closeAllConnections(); }
};
