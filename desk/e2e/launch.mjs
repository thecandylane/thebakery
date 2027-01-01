// Steps for browser.mjs: an empty space and its + menu offer the same things in the same order, Workflow and Fence too, by a click or by their keys. On a desk made up in the page.
// node desk/e2e/browser.mjs desk/e2e/launch.mjs <folder> [port]. Any server of the page will do (`PORT=… node serve.ts`).
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';
const inPage = () => {
  globalThis.EventSource = class { constructor() { setTimeout(() => this.onopen?.(), 0); } close() {} };   // the shells' stream, with nothing in it
  const real = globalThis.fetch, say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }], agents: [], flows: { ready: true, fetching: false, recipes: {}, runs: [], triggers: [] } });
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: 'shop-main', title: 'main', path: '/work/shop', branch: 'main', main: true }] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : [] });
    if (u === '/live/fence') return say({ ok: true, data: { can: true, set: true, down: false, far: false, machine: 'Laptop', level: 'fenced', root: '/work/shop', idle: 0, busy: 0, at: Date.now(), doors: [] } });
    if (u === '/live/term' && b.op === 'open') { (globalThis.termOpens ??= []).push([b.cwd, b.own === true]); return say({ ok: true, data: { fence: b.own === true ? 'open' : 'fenced' } }); }
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say(u.startsWith('/live/kinds') ? [] : { ok: true, data: [] });
    return real(u, o);
  };
};
export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const wait = async (sel) => { for (let i = 0; i < 40 && !await js(`!!document.querySelector(${JSON.stringify(sel)})`); i++) await nap(250); assert.ok(await js(`!!document.querySelector(${JSON.stringify(sel)})`), `${sel} is there`); };
  const names = (sel) => js(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.textContent)`);
  await go(URL_); await wait('[data-k="fd-n:laptop"]'); await click('[data-k="fd-n:laptop"]'); await wait('[data-project="shop"]'); await click('[data-project="shop"]');
  await wait('.sp-empty.live .eb');
  const want = ['Agent', 'Workflow', 'Terminal', 'Host terminal', 'Document', 'Sheet', 'Data', 'Board', 'Slides', '3D', 'Design', 'Editor', 'Diff', 'Browser', 'Services', 'Lab', 'Fence'];
  assert.deepEqual(await names('.sp-empty.live .k-lb'), want); await shot('launch');
  assert.equal(await js(`document.querySelectorAll('.sp-empty.live .eb svg').length`), want.length, 'each has its picture');
  await click('.sp-bar [data-k="plus"]'); await wait('.k-menu .k-mi'); assert.deepEqual((await names('.k-menu .k-mi .k-lb')).filter((n) => n !== 'Test machine').slice(0, want.length), want, 'the same list in the menu'); await shot('launch-menu');
  await js(`document.querySelector('.k-menu .k-mi').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`); await nap(300); assert.equal(await js(`!!document.querySelector('.k-menu .k-mi')`), false, 'Escape shuts it');
  await click('[data-empty="run"]'); await wait('[data-k="run-edit"]');
  await js(`document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', metaKey: true, shiftKey: true, bubbles: true, cancelable: true }))`); await wait('.fn-row');
  // the Host terminal asks for a shell with no fence, in the space's folder; the plain one never does
  // it stands beside what is in front, in the same view: no new tab
  const inView = () => js(`[...document.querySelectorAll('.pane')].filter((p) => p.offsetWidth > 0).length`), before = await inView();
  await click('.sp-bar [data-k="plus"]'); await wait('.k-menu [data-k="m-term-here"]'); await click('.k-menu [data-k="m-term-here"]'); await wait('.tp-host .tp-head'); await nap(500);
  assert.ok(before >= 1, 'a pane is in front'); assert.equal(await inView(), before + 1, 'the Host terminal is beside it'); await shot('launch-host-beside');
  await click('.sp-bar [data-k="plus"]'); await wait('.k-menu [data-k="m-term"]'); await click('.k-menu [data-k="m-term"]'); await nap(800);
  assert.deepEqual(await js(`window.termOpens.filter((o) => o[0] !== '~')`), [['/work/shop', true], ['/work/shop', false]]);
  console.log('LAUNCH OK');
};
