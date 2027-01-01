// Steps for browser.mjs: the Phone tile of the control center and the line in Needs You. node desk/e2e/browser.mjs desk/e2e/phone-tile.mjs <folder> [port]. Any server of the page will do; the desk behind it is made up here.
// The code of the tile is read back by the browser's own QR reader where it has one.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => structuredClone(v) });
  const url = 'https://macbook.tail1a2b.ts.net:47912/', d = globalThis.made = { serve: 'off', phones: [], news: [], until: 0, did: [] };
  try { const k = 'bakery.settings.v1', s = JSON.parse(localStorage.getItem(k) ?? '{}'); localStorage.setItem(k, JSON.stringify({ ...s, ...(globalThis.LOOK ?? {}) })); } catch { /* the default look */ }
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, retire: 'off', phones: d.news, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [], agents: [] });
    if (u === '/live/phone') {
      const b = JSON.parse(o.body); if (b.op !== 'list' && b.op !== 'front') d.did.push(b.op); let code;
      if (b.op === 'on' || b.op === 'off') d.serve = b.op;
      if (b.op === 'add') { code = 'ACDE3467'; d.until = Date.now() + 300000; }
      if (b.op === 'shut') d.until = 0;
      if (b.op === 'remove') { d.phones = d.phones.filter((p) => p.id !== b.id); d.news = d.news.filter((p) => p.id !== b.id); }
      if (b.op === 'term') { d.asked = b; d.phones.find((p) => p.id === b.id).term = b.on; }
      if (b.op === 'seen') d.news = d.news.filter((p) => p.id !== b.id);
      return say({ ok: true, data: { phones: d.phones, serve: d.serve, url, ...(d.until ? { until: d.until } : {}), ...(code ? { code } : {}) } });
    }
    if (u === '/live/mac' || u === '/live/power') return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
    if (u.startsWith('/live/kinds') || u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/')) return say({ ok: true, data: [] });
    return real(u, o);
  };
  if (window.parent !== window) globalThis.fetch = (u, o) => window.parent.fetch(u, o);   // a window page asks the same made-up desk
};

export default async ({ go, js, shot, click, nap, send }) => {
  const add = (look) => send('Page.addScriptToEvaluateOnNewDocument', { source: `globalThis.LOOK = ${JSON.stringify(look)}; (${inPage})()` });
  const has = (k) => js(`!!document.querySelector('#center [data-k="${k}"]')`), text = () => js(`document.querySelector('.cc-phone').innerText`);
  const wait = async (what, f) => { for (let i = 0; i < 60; i++) { if (await f()) return; await nap(100); } assert.fail(`waited for ${what}: ${await text().catch(() => '')}`); };
  const near = async (name) => { const b = JSON.parse(await js(`JSON.stringify((({x,y,width,height}) => ({x,y,width,height}))(document.getElementById('center').getBoundingClientRect()))`)); await shot(name, b); };
  const { identifier } = await add({ win: 'glass', text: 'plain' });
  await go(URL_); await js(`document.getElementById('tray').click()`);
  await wait('the tile', () => has('ph-on')); await click('[data-k="ph-on"]'); assert.match(await text(), /public list/, 'it says what turning it on does first');
  assert.deepEqual(await js('made.did'), [], 'and did nothing yet'); await near('phone-tile-warn'); await click('[data-k="ph-yes"]'); await wait('Add phone', () => has('ph-add'));
  await click('[data-k="ph-add"]'); await wait('the code', () => has('ph-code')); assert.match(await text(), /ACDE-3467/); assert.match(await text(), /[45]:\d\d/);
  const read = await js(`(async () => { if (!('BarcodeDetector' in window)) return 'no reader'; const s = new XMLSerializer().serializeToString(document.querySelector('.cc-phone .qr')), i = new Image(); i.width = i.height = 400; i.src = 'data:image/svg+xml,' + encodeURIComponent(s.replace('<svg', '<svg width="400" height="400"')); await i.decode(); return (await new BarcodeDetector({ formats: ['qr_code'] }).detect(i))[0]?.rawValue ?? 'nothing'; })()`);
  assert.ok(['no reader', 'https://macbook.tail1a2b.ts.net:47912/'].includes(read), read); await near('phone-tile-code');
  await js(`made.until = 0; made.phones = [{ id: 'x', name: 'iPhone', made: Date.now(), seen: Date.now(), term: false }, { id: 'y', name: 'Guest', made: Date.now(), seen: Date.now() }]; made.news = [made.phones[0]]`);
  await wait('the phone', () => has('ph-x-x')); assert.ok(!(await has('ph-code')), 'a used code is gone'); await near('phone-tile-list');
  // terminals: off until it is pressed, for that phone alone, and no switch for a phone that may not have them
  const on = () => js(`document.querySelector('#center [data-k="ph-t-x"]').getAttribute('aria-checked')`); assert.equal(await on(), 'false'); assert.ok(!(await has('ph-t-y')));
  await click('[data-k="ph-t-x"]'); await wait('the switch on', async () => await on() === 'true'); assert.deepEqual(await js('made.asked'), { op: 'term', id: 'x', on: true }); await near('phone-tile-terminals');
  await click('[data-k="ph-t-x"]'); await wait('the switch off', async () => await on() === 'false'); assert.deepEqual(await js('made.asked'), { op: 'term', id: 'x', on: false });
  const line = (sel, f = 'innerText') => js(`[...document.querySelectorAll('iframe')].map((f) => f.contentDocument?.querySelector(${JSON.stringify(sel)})).find(Boolean)?.${f}`);
  await wait('the line in Needs You', async () => /Let in at \d\d:\d\d/.test(await line('.blk') ?? '')); assert.equal(await js(`document.getElementById('needs-n').textContent`), '1');
  await js(`document.getElementById('tray').click()`); await nap(300); await shot('phone-needs');
  await js(`[...document.querySelectorAll('iframe')].map((f) => f.contentDocument?.querySelector('.blk .acts .k-btn')).find(Boolean).click()`); await wait('it is looked at', () => js(`document.getElementById('needs').hidden`));
  await js(`document.getElementById('tray').click()`); await wait('the tile again', () => has('ph-x-x')); await click('[data-k="ph-x-x"]'); assert.equal((await js('made.phones')).length, 2, 'one press does not remove it'); await click('[data-k="ph-x-x"]'); await wait('it is out', async () => !(await has('ph-x-x')));
  assert.deepEqual(await js('made.did'), ['on', 'add', 'term', 'term', 'seen', 'remove']);
  // the pixel look, and narrow
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier }); await add({ win: 'paper', text: 'pixel' }); await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 1, mobile: false });
  await go(URL_); await js(`document.getElementById('tray').click()`); await wait('the tile, narrow', () => has('ph-on')); await click('[data-k="ph-on"]'); await click('[data-k="ph-yes"]'); await wait('Add', () => has('ph-add')); await click('[data-k="ph-add"]'); await wait('the code, narrow', () => has('ph-code'));
  assert.ok(await js(`(() => { const c = document.querySelector('.cc-phone'); return c.scrollWidth <= c.clientWidth; })()`), 'nothing is cut'); await js(`document.querySelector('.cc-phone').scrollIntoView()`); await near('phone-tile-360');
  console.log('PHONE TILE OK', read);
};
