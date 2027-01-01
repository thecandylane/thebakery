// Steps for browser.mjs: "Outside models" in a project's menu, on a desk made up in the page itself. Off to begin with, the switch turns it on and off, the record says time, model and files.
// Not on the phone. node desk/e2e/browser.mjs desk/e2e/outside.mjs <folder> [port]. Any server of the page will do (`PORT=47913 node serve.ts`; DESK=<address> for another).
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, say = async (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } });
  globalThis.EventSource = class { addEventListener() {} close() {} };
  const project = { id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' };
  const agent = { id: 'c1', title: 'Price list', project: 'shop', machine: 'laptop', cwd: '/work/shop', runtime: 'claude', model: 'sonnet', working: false, asks: [], made: Date.now() - 60000, lead: '', subs: [] };
  let on = false;
  const jobs = [
    { at: Date.now() - 300000, model: 'openrouter/qwen/qwen3-coder', state: 'done', files: ['src/prices.ts', 'src/cart/totals.ts', 'docs/currency.md'] },
    { at: Date.now() - 3600000, model: 'openrouter/deepseek/deepseek-chat', state: 'failed', why: 'The sealed room did not start, so the job was not run.', files: [] },
  ];
  globalThis.__sets = [];
  globalThis.fetch = (u, o) => {
    u = String(u); if (!u.startsWith('/live/') || u === '/live/mac') return real(u, o);
    const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/outside') { if (b.op === 'set') { __sets.push([b.id, b.on]); on = b.on; } return say({ ok: true, data: { on, jobs } }); }
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [project], agents: [agent] });
    if (u.startsWith('/live/chat?')) return say({ v: 'c1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'sonnet', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: 'Ready.' } }], queue: { held: false, list: [] }, subs: [], usage: null });
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: 'shop-main', title: 'main', path: '/work/shop', branch: 'main', main: true }] : [] });
    if (u.startsWith('/live/kinds') || u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    return say({ ok: true, data: [] });
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const until = async (sel) => { for (let i = 0; i < 40 && !await has(sel); i++) await nap(250); assert.ok(await has(sel), sel); };
  const row = (label) => js(`(() => { const e = [...document.querySelectorAll('.k-menu .k-mi')].find((x) => x.querySelector('.k-lb')?.textContent === ${JSON.stringify(label)}); e?.click(); return !!e; })()`);
  const picture = async (name) => {
    const r = await js(`(() => { const b = document.querySelector('.k-menu').getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })()`), view = await js('[innerWidth, innerHeight]');
    assert.ok(r[0] >= 0 && r[1] >= 0 && r[0] + r[2] <= view[0] && r[1] + r[3] <= view[1], `the menu is inside the window: ${r} in ${view}`);
    assert.equal(await js(`(() => { const m = document.querySelector('.k-menu'); return [...m.querySelectorAll('*')].some((e) => e.getBoundingClientRect().right > m.getBoundingClientRect().right + 1); })()`), false, 'nothing sticks out of it');
    await shot(name, { x: Math.max(0, r[0] - 12), y: Math.max(0, r[1] - 12), width: r[2] + 24, height: r[3] + 24 });
  };
  const open = async (look) => {
    await go(URL_); await until('[data-k="pj-shop"]');
    if (look) await js("document.documentElement.dataset.text='plain'; document.documentElement.dataset.win='glass'");
    await click('[data-k="do-shop"]'); await until('.k-menu .k-mi');
    assert.ok(await row('Outside models'), 'the row is in the project menu'); await until('[data-k="outside-on"]');
  };
  const checked = () => js(`document.querySelector('[data-k="outside-on"]').getAttribute('aria-checked')`);

  await open(false);
  assert.equal(await checked(), 'false', 'off until the owner says so');
  assert.equal(await js(`document.querySelectorAll('.ojob').length`), 2);
  assert.match(await js(`document.querySelector('.ojob').textContent`), /qwen3-coder.*src\/prices\.ts, src\/cart\/totals\.ts, docs\/currency\.md/);
  await picture('outside-off');
  await click('[data-k="outside-on"]'); assert.equal(await checked(), 'true'); await click('[data-k="outside-on"]'); assert.equal(await checked(), 'false'); await click('[data-k="outside-on"]');
  assert.deepEqual(await js('__sets'), [['shop-main', true], ['shop-main', false], ['shop-main', true]]);
  await picture('outside-on');
  await open(true); await picture('outside-plain');
};
