// What the checks of the example apps share (database.mjs, uptime.mjs, flashcards.mjs, smart-home.mjs, file-inspector.mjs, findings.mjs, cve-lookup.mjs, dependency-check.mjs, domain-lookup.mjs): the real page of the desk, the real book of apps with its doors to the net and to files, and a way to look into an app's sealed page. No engine.
// Run one like this: BROWSER_ARGS=--disable-features=IsolateSandboxedIframes node desk/e2e/browser.mjs desk/e2e/database.mjs <folder for pictures>. The switch lets a check look into the sealed frames; the seal itself is app-page.mjs and app-walls.mjs.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { filesDoor } from '../app-files.ts';
import { netDoor } from '../app-net.ts';
import { runner } from '../app-run.ts';
import { appsIn } from '../apps.ts';
import { THE_OWNER } from '../may.ts';

// A stand-in for the services an app asks: each host the app may name leads to this one little server, which hears by the Host line whom it stands for. No name is looked up and nothing leaves this machine.
// answer(host, path, body, method) gives { status, body, headers } or a wait for it; what is no string goes out as JSON. heard: every call, as it came in.
export async function standIn(answer) {
  const heard = [], server = createServer(async (q, a) => {
    const parts = []; for await (const c of q) parts.push(c); const body = Buffer.concat(parts).toString(), host = q.headers.host; heard.push({ host, path: q.url, method: q.method, body, headers: q.headers });
    const r = await answer(host, q.url, body, q.method) ?? { status: 404, body: '' }; if (r.cut) return a.destroy(); a.writeHead(r.status ?? 200, r.headers ?? { 'content-type': 'application/json' }); a.end(typeof r.body === 'string' ? r.body : JSON.stringify(r.body));
  }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
  return { heard, net: { find: async () => [{ address: '93.184.216.34' }], dial: () => ({ host: '127.0.0.1', port, tls: false }) }, end: () => { server.close(); server.closeAllConnections(); } };
}

export async function stage({ go, js, shot, nap, send }, id, { w, h, tile, slow = 30000, net = {} }) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'example-app-'))), home = join(dir, 'home'); mkdirSync(home);
  // No fence can be made inside another one, so here the program of an app runs without its own. That it holds is app-run.check.ts.
  const run = runner(async () => ({ wrap: ['/usr/bin/env'], env: { PATH: '/usr/bin:/bin', HOME: dir, TMPDIR: `${dir}/` } }), { call: slow, idle: 60000 });   // slow: how long a call of it may take; 30 seconds on a real desk
  const book = await appsIn({ data: join(dir, 'data'), own: join(import.meta.dirname, '../../apps'), log: () => {}, read: {}, run, net: netDoor({ shut: () => [], ...net }), files: filesDoor({ home, shut: () => [join(dir, 'data')] }) });
  const files = createDevServer(new URL('../../client', import.meta.url).pathname), serve = files.listeners('request')[0], calls = []; files.removeAllListeners('request');
  files.on('request', async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname; if (!path.startsWith('/live/')) return serve(req, res);
    const say = (v) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); }, parts = []; for await (const c of req) parts.push(c); const b = parts.length ? JSON.parse(Buffer.concat(parts).toString() || 'null') : null, app = /^\/live\/app\/([\w.-]+)\/([\w.-]+)$/.exec(path);
    if (path === '/live/state') return say({ pid: 1, baker: '', load: 0, machines: [{ id: 'laptop', title: 'This Mac', kind: 'laptop', online: true }], projects: [], agents: [] });
    if (path === '/live/power') return say({ battery: false, low: false });
    if (path === '/live/apps' && req.method === 'GET') return say(book.list());
    if (app || path === '/live/apps') { if (app) calls.push([app[2], b]); try { return say({ ok: true, data: await (app ? book.call(app[1], app[2], b, THE_OWNER) : book.press(b)) }); } catch (e) { return say({ ok: false, error: e.message }); } }
    if (path === '/live/mac') { res.statusCode = 404; return res.end(); } if (path === '/live/jobs' || path === '/live/kinds') return say([]); return say({ ok: true, data: [] });
  });
  await new Promise((r) => files.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${files.address().port}/`;
  const until = async (f, what, ms = 12000) => { let v; for (const end = Date.now() + ms; Date.now() < end; await nap(100)) if (v = await f()) return v; await shot(`${id.split('.')[1]}-failed`); assert.fail(typeof what === 'function' ? await what() : what); };
  const main = `a:${id}:main`, tileId = tile && `a:${id}:${tile.id}`, W = (u) => `.win[data-id="${u}"]`;

  // The innermost frames, by which page of the app they show: main or the tile.
  const all = (t) => [t.frame, ...(t.childFrames ?? []).flatMap(all)];
  const inside = async (expression, page = 'main') => {
    for (const f of all((await send('Page.getFrameTree')).frameTree).slice(1)) {
      const { executionContextId: contextId } = await send('Page.createIsolatedWorld', { frameId: f.id }); if (!contextId) continue;
      const r = await send('Runtime.evaluate', { contextId, returnByValue: true, awaitPromise: true, expression: `document.getElementById('bakery-style') && (document.body.dataset.page || 'main') === ${JSON.stringify(page)} ? (${expression}) : undefined` });
      if (r.exceptionDetails) throw new Error(`in the page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`); if (r.result?.value !== undefined) return r.result.value;
    }
  };
  const text = (page) => inside('document.body.innerText', page), shows = (like, page) => until(async () => like.test(await text(page) ?? ''), async () => `not there: ${like}, but ${JSON.stringify(await text(page))}`);
  const mouse = (type, [x, y]) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
  const tap = async (p) => { await mouse('mouseMoved', [p[0] - 9, p[1]]); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(type, p); await nap(250); };
  // A real press on something in the page, found by an expression.
  const press = async (expression, page = 'main') => {
    const p = await inside(`(() => { const e = ${expression}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`, page); assert.ok(p, `nothing to press: ${expression}`);
    const o = await js(`(() => { const b = document.querySelector('${W(page === 'main' ? main : tileId)} iframe').getBoundingClientRect(); return [b.x, b.y]; })()`); await tap([o[0] + p[0], o[1] + p[1]]);
  };
  const button = (label, page) => press(`[...document.querySelectorAll('button')].find((b) => !b.disabled && b.offsetParent && (b.getAttribute('aria-label') || b.textContent).trim() === ${JSON.stringify(label)})`, page);
  const type = (words) => send('Input.insertText', { text: words });
  const key = async (k, code, more = {}) => { const e = { key: k, code: more.code ?? k, windowsVirtualKeyCode: code, ...more }; await send('Input.dispatchKeyEvent', { type: more.text ? 'keyDown' : 'rawKeyDown', ...e }); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...e, text: undefined }); await nap(150); };
  const place = async (letters = 'plain') => {
    const layout = { wins: { [main]: { x: 420, y: 60, w, h, state: 'open' }, ...(tile ? { [tileId]: { x: 1100, y: 60, w: tile.w, h: tile.h, state: 'open' } } : {}), ...Object.fromEntries(['mods', 'jobs', 'machines', 'needs', 'a:bakery.notepad:main'].map((x) => [x, { x: 300, y: 30, w: 300, h: 300, state: 'closed' }])) }, order: [main] };
    await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ text: letters, win: 'paper', power: 'off', sound: false, pins: ['terminal'] }))}); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify(layout))}); localStorage.setItem('bakery.apps.v1', '[]');`); await go(url); await until(() => text(), 'the window of the app is there'); await nap(600);
  };
  const pic = async (name, page = 'main') => { await js(`document.getElementById('sea2') && (document.getElementById('sea2').style.visibility = 'hidden')`); await nap(200); await shot(name, await js(`(() => { const r = document.querySelector('${W(page === 'main' ? main : tileId)}').getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: r.width + 20, height: r.height + 20 }; })()`)); };
  const phone = async (on) => { if (on) await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); else await send('Emulation.clearDeviceMetricsOverride'); await go(url); await until(() => text(), 'the app is there at this width'); await nap(600); };
  const phonePic = async (name) => { await js(`document.getElementById('sea2') && (document.getElementById('sea2').style.visibility = 'hidden')`); await nap(200); await shot(name); };
  // Nothing goes off the side, and at this size no word is cut.
  const fits = async (page) => { const n = await inside(`({ wide: innerWidth, page: document.documentElement.scrollWidth, off: [...document.querySelectorAll('button, input, select, textarea, p, h1, h2')].filter((e) => { const b = e.getBoundingClientRect(); return e.offsetParent && b.width && !e.closest('[data-scrolls]') && (b.left < -1 || b.right > innerWidth + 1); }).map((e) => e.outerHTML.slice(0, 80)) })`, page); assert.ok(n.page <= n.wide && !n.off.length, `goes off the side: ${JSON.stringify(n)}`); return n.wide; };
  // What has the keyboard shows it.
  const ring = async (page) => { const n = await inside(`(() => { const e = document.activeElement, s = getComputedStyle(e); return { what: e.outerHTML.slice(0, 80), body: e === document.body, seen: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 || s.boxShadow.includes('0px 0px 0px 4px') }; })()`, page); assert.ok(!n.body && n.seen, `the focus does not show: ${JSON.stringify(n)}`); return n.what; };

  await go(url); const asks = await book.press({ op: 'look', own: id }); await book.press({ op: 'install', token: asks.token, grants: [] });
  return {
    book, dir, home, url, calls, asks: asks.rights.map((r) => r.right), until, inside, text, shows, press, button, type, key, place, pic, phone, phonePic, fits, ring, nap,
    grant: (right, on = true) => book.press({ op: 'grant', id, right, on }),
    focus: () => inside(`(dispatchEvent(new Event('focus')), true)`),   // the owner comes back to the window
    media: (value) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] }),
    end: () => { run.end(); files.close(); files.closeAllConnections(); },
  };
}
