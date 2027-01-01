// The page's half of upload.e2e.ts: files dropped on a chat go up to the real server of the desk, the chat itself is made up in the page.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const B = process.env.DESK, DATA = process.env.DATA, OWN = process.env.OWN, UP = join(DATA, 'uploads');

const inPage = () => {
  const real = globalThis.fetch.bind(globalThis), t0 = Date.now(), say = (v, status = 200) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(v), { status }));
  globalThis.fake = { posted: [] };
  globalThis.EventSource = class { constructor() { setTimeout(() => this.onopen?.(), 0); } close() {} addEventListener() {} };
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/upload') return real(u, o);
    if (o?.method === 'POST') { fake.posted.push([u, JSON.parse(o.body || '{}')]); return say({ ok: true, data: [] }); }
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 10, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop', spaces: [{ id: 'shop', title: 'main', path: '/work/shop', main: true }] }], agents: [{ id: 'kid', title: 'The files', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }], flows: { runs: [], triggers: [] }, sidebar: null });
    if (u.startsWith('/live/chat?')) return new URL(u, 'http://x').searchParams.get('v') === 'v1' ? say(null, 204) : say({ v: 'v1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], wrote: '', mode: 'default', model: 'm', effort: '', features: [], usage: null, queue: { held: false, list: [] }, subs: [], entries: [{ at: 1, item: { type: 'user_message', text: 'Hello.' } }] });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u.startsWith('/live/')) return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, drop, nap, send }) => {
  const until = async (what, f, n = 200) => { for (let i = 0; i < n; i++) { if (await (typeof f === 'string' ? js(f) : f())) return; await nap(50); } await shot('missing'); assert.fail(`waited for ${what}: ${await js('document.querySelector(".apane .comp")?.innerText')}`); };
  const P = '.apane[data-thread="kid"]', chips = () => js(`[...document.querySelectorAll('${P} .cb-chip')].map((c) => [c.querySelector('.nm').textContent, c.querySelector('.pc')?.textContent ?? '', !!c.querySelector('img')])`), err = () => js(`document.querySelector('${P} .cerr').hidden ? '' : document.querySelector('${P} .cerr').textContent`);
  const copies = () => (existsSync(UP) ? readdirSync(UP) : []), marks = () => (existsSync(join(DATA, 'unsent')) ? readdirSync(join(DATA, 'unsent')) : []), off = () => click(`${P} .cb-chip .k-x`), none = async (what) => { await until(what, () => !copies().length && !marks().length); assert.deepEqual(await chips(), []); };
  const file = (name, size) => { const p = join(OWN, name); writeFileSync(p, ''); truncateSync(p, size); return p; }, slow = (bytes) => send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: bytes });
  const put = (...files) => drop(`${P} .comp .ta`, files), sent = () => js('fake.posted.filter((p) => p[0] === "/live/send").map((p) => p[1])');
  await send('Network.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  await go(B); await until('the chat in the list', `!!document.querySelector('[data-thread="kid"]')`); if (!await js(`!!document.querySelector('${P}')`)) await click('[data-thread="kid"]'); await until('the message box', `!!document.querySelector('${P} .comp .ta')`);

  // Small jobs is fetched when it is asked for, to keep the phone page small: it still opens
  await click(`${P} [data-k="model"]`); await until("the model menu", `!!document.querySelector('[data-k="m-small-jobs"]')`); await click('[data-k="m-small-jobs"]'); await until("Small jobs", `!!document.querySelector('[data-k="m-small-same"]')`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await until('the menu gone', `!document.querySelector('[data-k="m-small-same"]')`);

  // on its way: how far it is, Send says why not, and the words stay
  const big = file('big.zip', 200e6); await slow(2e7); await put(big);
  await until('some of it', async () => parseInt((await chips())[0]?.[1]) >= 5); const a = parseInt((await chips())[0][1]); await shot('upload-on-its-way');
  await click(`${P} .comp .ta`); await send('Input.insertText', { text: 'look at this' }); await click(`${P} .crow [data-k="send"]`);
  assert.equal(await err(), 'Still uploading big.zip'); assert.equal((await sent()).length, 0); assert.equal(await js(`document.querySelector('${P} .comp .ta').value`), 'look at this');
  await until('more of it', async () => parseInt((await chips())[0]?.[1]) > a); assert.equal(copies().length, 1);
  // taken off: it stops, and the part that came goes
  await off(); await none('nothing left of the one taken off');

  await slow(-1);

  // the owner's file, by its size to the byte; the page does not hold it
  const heap = await js('performance.memory.usedJSHeapSize'), t = Date.now(); await put(file('archive.zip', 830096331)); await until('all of it', async () => { const c = await chips(); return c.length === 1 && c[0][1] === ''; }, 1200);
  console.log(`830 MB in ${((Date.now() - t) / 1000).toFixed(1)} s`); assert.ok(await js('performance.memory.usedJSHeapSize') - heap < 50e6); assert.equal(statSync(join(UP, copies()[0], 'archive.zip')).size, 830096331); await shot('upload-there');
  await off(); await none('taken off before it was sent');

  // two at once, a picture, a picture too large for a message, and a folder
  const PNG = join(OWN, 'dot.png'); writeFileSync(PNG, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')); mkdirSync(join(OWN, 'a folder'));
  await put(file('one.txt', 10), file('empty.txt', 0), PNG, file('large.png', 31e6)); await until('all four', async () => { const c = await chips(); return c.length === 4 && c.every((x) => !x[1]); });
  assert.deepEqual((await chips()).map((c) => [c[0], c[2]]).sort(), [['dot.png', true], ['empty.txt', false], ['large.png', false], ['one.txt', false]]); assert.equal(copies().length, 3); assert.equal(await err(), '');
  await put(join(OWN, 'a folder')); await until('a folder is said', async () => (await err()) === 'a folder: not a file');
  await click(`${P} .crow [data-k="send"]`); await until('it went', async () => (await sent()).length === 1); const m = (await sent())[0]; assert.deepEqual([m.text, m.files.sort(), m.images.length], ['look at this', copies().sort(), 1]); assert.deepEqual(await chips(), []);

  // more than the disk has room for: the desk says so before it comes
  const was = copies().length; await put(file('huge.bin', 50e12)); await until('no room is said', async () => /^huge\.bin: Not enough room on the disk: 50 TB to come/.test(await err())); assert.equal(copies().length, was); assert.deepEqual(await chips(), []); await shot('upload-no-room');

  // the desk goes away under it: it is said, and the chip goes. What came is removed at the desk's next start (uploads.check.ts)
  await slow(2e7); await put(big); await until('its first part', async () => parseInt((await chips())[0]?.[1]) >= 5); process.kill(Number(process.env.DESK_PID), 'SIGKILL');
  await until('the cut is said', async () => (await err()) === 'big.zip: the upload was cut off'); assert.deepEqual(await chips(), []);
  console.log('UPLOAD OK');
};
