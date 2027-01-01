// Steps for browser.mjs: what a page loads only when it is needed. The page and its server are the real ones, on a copy of client/ that is changed on the way; the desk's answers are made up in the page.
// On the phone: the first load is what the html names, side by side; Changes that does not load says so and comes with Try again; a page left open finds its own later chunk after a rebuild, on a server that no longer has it. On the Mac, unbundled: Small jobs, Rules and Changes.
// node desk/e2e/browser.mjs desk/e2e/phone-parts.mjs <folder> [port]
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { way } from './phone-ways.mjs';

const inPage = () => {
  const real = globalThis.fetch.bind(globalThis), say = async (v, status = 200) => new Response(status === 204 ? null : JSON.stringify(v), { status });
  globalThis.EventSource = class { constructor() { setTimeout(() => this.onopen?.(), 0); } close() {} addEventListener() {} };
  const git = (b) => ({ ok: true, data: b.op === 'worktrees' ? [{ id: 'shop-main', title: 'main', path: '/work/shop', branch: 'main', main: true }] : b.op === 'status' ? { branch: 'main', upstream: 'origin/main', ahead: 0, behind: 0, files: [{ path: 'src/index.ts', staged: '', unstaged: 'M' }] }
    : b.op === 'diff' ? { hunks: b.args[1] ? [] : [{ id: 'h1', header: '@@ -1,2 +1,3 @@', plus: 1, minus: 0, lines: [{ k: ' ', t: 'one' }, { k: '+', t: 'two' }] }] } : [] });
  globalThis.fetch = (u, o) => {
    u = String(u); if (!u.startsWith('/live/')) return real(u, o);
    const b = typeof o?.body === 'string' ? JSON.parse(o.body) : {};
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 10, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop', spaces: [{ id: 'shop-main', title: 'main', path: '/work/shop', main: true }] }], agents: [{ id: 'kid', title: 'The till', project: 'shop', machine: 'laptop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: Date.now() - 60000, lead: '', subs: [], asks: [] }], flows: { runs: [], triggers: [] }, sidebar: null });
    if (u.startsWith('/live/chat?')) return new URL(u, 'http://x').searchParams.get('v') === 'v1' ? say(null, 204) : say({ v: 'v1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], wrote: '', mode: 'default', model: 'm', effort: '', features: [], usage: null, queue: { held: false, list: [] }, subs: [], entries: [{ at: 1, item: { type: 'user_message', text: 'Hello.' } }, { at: 2, item: { type: 'assistant_message', messageId: 'm', text: 'Here is [the song](out/song.mp3).' } }] });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u.startsWith('/live/rules')) return say({ rules: [{ n: 1, text: 'Never push.' }], full: false });
    if (u === '/live/never') return say({ small: '' });
    if (u === '/live/git') return say(git(b));
    if (u === '/live/can') return say({ mic: false });
    if (u === '/live/push') return say({ ok: true, data: { key: '', on: false } });
    return say({ ok: true, data: [] });
  };
};

export default async ({ go, js, shot, click, key, nap, send }) => {
  const dir = mkdtempSync(join(tmpdir(), 'phone-parts-')), root = join(dir, 'client'); cpSync(join(import.meta.dirname, '../../client'), root, { recursive: true });
  let page = createDevServer(root), shut = () => false, slow = 0, asked = [];
  const server = createServer((q, r) => { asked.push(q.url); if (shut(q.url)) { q.socket.destroy(); return; } setTimeout(() => page.emit('request', q, r), slow); });
  const base = await new Promise((r) => server.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${server.address().port}`)));
  const text = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ''`), has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const until = async (what, f) => { for (let i = 0; i < 100; i++) { if (await (typeof f === 'string' ? has(f) : f())) return; await nap(100); } await shot('phone-parts-missing'); assert.fail(`waited for ${what}: ${await js('document.body.innerText.slice(0, 400)')}`); };
  const press = async (sel) => { await until(sel, sel); await js(`document.querySelector(${JSON.stringify(sel)}).click()`); };
  const parts = async () => { const html = await (await fetch(`${base}/phone.html`)).text(), all = JSON.parse(/^const SHELL = (.*);$/m.exec(await (await fetch(`${base}/phone-sw.ts`)).text())[1]).files, first = [...html.matchAll(/"(\/phone-[a-z0-9-]+\.(?:js|css))"/g)].map((m) => m[1]); return { all, first, later: all.filter((f) => !first.includes(f)) }; };
  const changes = async () => { await js(way('[data-chat=kid]')); await press('[data-k="diff"]'); };
  try {
    await send('Network.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true });

    // ---- the phone, without its worker: what it asks for, and when
    await send('Network.setBypassServiceWorker', { bypass: true }); const one = await parts(), code = await Promise.all(one.later.map(async (f) => [f, await (await fetch(base + f)).text()])), old = code.find(([, c]) => c.includes('gv-restore'))[0]; slow = 300; shut = (u) => one.later.includes(u);   // from the start: the worker fetches them right after the first load
    await go(`${base}/phone.html`); await until('the start', '.ph-hd [data-k="menu"]');
    const got = await js(`performance.getEntriesByType('resource').filter((e) => /\\/phone-[a-z0-9-]+\\.(js|css)$/.test(e.name)).map((e) => [new URL(e.name).pathname, Math.round(e.startTime), Math.round(e.responseEnd)])`);
    assert.deepEqual(got.map((e) => e[0]).sort(), [...one.first].sort(), 'the first load is what the html names');
    assert.ok(Math.max(...got.map((e) => e[1])) < Math.min(...got.map((e) => e[2])), `each is asked for before the first has come: ${JSON.stringify(got)}`); slow = 0;

    // ---- a chunk that does not come: said on the screen that was opened, and Try again brings that same screen
    await js(way('[data-chat=kid]')); await until('that the player did not load', async () => (await text('.apane .cerr[role="alert"]:not([hidden])')) === 'song.mp3 did not load'); await press('[data-k="image"]'); await until('that Outputs did not load', async () => (await text('.ph-page > .cerr')) === 'Outputs did not load'); await shot('phone-parts-media');
    await press('[data-k="diff"]'); await until('that it did not load', async () => (await text('.ph-page [role="alert"]')) === 'It did not load'); assert.equal(await text('.ph-ti h1'), 'Changes'); await shot('phone-parts-failed'); assert.ok(await js(`document.querySelector('[data-k="reload"]').getBoundingClientRect().height`) >= 44);
    shut = () => false; await press('[data-k="reload"]'); await until('the changes', '.gv-name'); await press('.gv-name[data-side="unstaged"]'); await until('the diff', '.gv-hunk'); await shot('phone-parts-diff'); assert.equal(await js(`import(${JSON.stringify(code.find(([, c]) => c.includes('media-play'))[0])}).then(() => 1)`), 1, 'the player comes now');
    await press('[data-k="back"]'); await until('the changes again', '.gv-name');

    // ---- the worker keeps the later chunks: the page stays open, the desk is rebuilt and started anew, and has only the new files
    await send('Network.setBypassServiceWorker', { bypass: false }); await js(`history.replaceState(null, '')`); await go(`${base}/phone.html`); await until('the start', '.ph-hd [data-k="menu"]');
    await until('the worker', () => js(`navigator.serviceWorker.ready.then(() => !!navigator.serviceWorker.controller)`)); const names = () => js(`caches.keys().then((l) => l.filter((k) => k.startsWith('bakery-phone-shell-')).length)`); assert.equal(await names(), 1);
    for (let i = 1; i <= 3; i++) {
      for (const f of ['el.ts', 'git-view.ts', 'phone-term.ts']) appendFileSync(join(root, f), `\n(globalThis as any).${f.slice(0, 2)}${i} = ${i};\n`);
      page = createDevServer(root); const now = await parts(); assert.ok(!now.all.includes(old), 'the changes are another file now');
      await js(`navigator.serviceWorker.getRegistration('/').then((r) => r.update()).then(() => 1)`); await until('the next worker', async () => (await js(`caches.has('bakery-phone-shell-${/bakery-shell" content="([^"]+)/.exec(await (await fetch(`${base}/phone.html`)).text())[1]}')`)) && await names() === Math.min(i + 1, 3)); await nap(300);
      if (i === 2) { assert.equal((await fetch(base + old)).status, 404); asked = []; await changes(); await until('the changes, from what the worker kept', '.gv-name'); assert.deepEqual(asked.filter((u) => one.later.includes(u)), []); }
    }
    assert.equal(await names(), 3, 'this version and the two before it, no more');

    // ---- the Mac: every file by itself, the same import() in it
    await send('Network.setBypassServiceWorker', { bypass: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: false }); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    shut = (u) => /small-jobs-menu|rules-list/.test(u); await go(base); await until('the chat in the list', '[data-thread="kid"]'); const P = '.apane[data-thread="kid"]'; if (!await has(P)) await click('[data-thread="kid"]');
    const said = (row) => until(`${row} says it did not load`, async () => (await text(`[data-k="${row}"] .k-lb`)) === 'It did not load');
    await until('the bar', `${P} [data-k="model"]`); await click(`${P} [data-k="model"]`); await press('[data-k="m-small-jobs"]'); await said('m-small-jobs'); await shot('mac-parts-failed'); shut = (u) => /rules-list/.test(u);
    await press('[data-k="m-small-jobs"]'); await until('Small jobs', '[data-k="m-small-same"]'); await key('Escape', 27); await until('the menu gone', async () => !await has('[data-k="m-small-same"]'));
    await js(`document.querySelector('[data-thread="kid"]:not(.apane)').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 200 }))`);
    await press('[data-k="m-rules"]'); await said('m-rules'); shut = () => false; await press('[data-k="m-rules"]'); await until('the rules', '[data-k="rule-x-1"]'); assert.equal(await text('.rules .rule .nm'), 'Never push.'); await shot('mac-parts-rules');
    shut = (u) => /\/media\.ts/.test(u); await go(base); await press('[data-thread="kid"]:not(.apane)'); await press('[data-drawer="outputs"]'); await until('that the list did not load', async () => (await text('.sp-side .cerr')) === 'Outputs did not load'); await until('the message, too', async () => (await js(`[...document.querySelectorAll('${P} .cerr')].map((e) => e.textContent)`)).includes('song.mp3 did not load')); await shot('mac-parts-media');
    console.log('PHONE PARTS OK', `${one.first.length} files at first, ${one.later.length} later`);
  } finally { server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); }
};
