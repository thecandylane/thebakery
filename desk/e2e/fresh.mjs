// The menu row, the red ring's offer and the cost on the line, beside another chat. Plain glass and pixel, wide and 360.
// node desk/e2e/browser.mjs desk/e2e/fresh.mjs /tmp/show/mini [port]. Any server of the page will do.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:48940/';

const inPage = () => {
  const say = (v, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => v, text: async () => JSON.stringify(v) });
  const t0 = Date.now();
  const agent = (id, title, more = {}) => ({ id, title, project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [], ...more });
  const chat = (id) => ({
    v: id + '-1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: 'high', features: [],
    usage: id === 'lead' ? { in: 10, out: 4, ctx: 95, max: 100, cost: 1.2 } : { in: 1, out: 1, ctx: 20, max: 100 },
    price: id === 'lead' ? { line: '$1.20', tip: 'at list price, your plan pays' } : null,
    goon: null, queue: { held: false, list: [] }, subs: [],
    entries: [{ at: 1, item: { type: 'user_message', text: 'Fix the till.' } }, { at: 2, item: { type: 'assistant_message', text: 'The total was wrong. I am on it.' } }],
  });
  globalThis.EventSource = class { constructor() { setTimeout(() => this.onopen?.(), 0); } close() {} addEventListener() {} };
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (o?.method === 'POST') return say({ ok: true, data: {} });
    if (u === '/live/state') return say({ pid: 1, baker: 'baker', tickets: false, load: 8, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }], agents: [agent('lead', 'Fix the till'), agent('other', 'Notes for the shop')] });
    if (u.startsWith('/live/chat?')) { const id = new URL(u, 'http://x').searchParams.get('id'); return say(chat(id || 'lead')); }
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default', 'plan'], models: ['m'], names: { m: 'Opus', default: 'Default', plan: 'Plan' }, efforts: { m: { list: [['high', 'High']], now: 'high' } } }]);
    if (u.startsWith('/live/')) return say({ ok: true, data: [] });
    return say({}, 404);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  const until = async (what, f) => { for (let i = 0; i < 40; i++) { if (await js(f)) return; await nap(150); } assert.fail(what); };
  const look = async (text, win) => { await js(`Object.assign(document.documentElement.dataset, { text: ${JSON.stringify(text)}, win: ${JSON.stringify(win)} })`); await nap(200); };
  const narrow = async (on) => { if (on) await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 1, mobile: true }); else await send('Emulation.clearDeviceMetricsOverride'); await nap(300); };
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  await go(URL_);
  await until('the list', `!!document.querySelector('[data-chat="lead"], [data-thread="lead"]')`);
  const open = async (id) => { const sel = `[data-chat="${id}"], [data-thread="${id}"]`; await click(sel); await nap(400); };
  await open('other');
  await open('lead');
  await until('the lead pane', `!!document.querySelector('.apane[data-thread="lead"]')`);
  await until('the cost', `document.querySelector('.apane[data-thread="lead"] [data-k="cost"]')?.textContent === '$1.20'`);
  await until('the red offer', `!document.querySelector('.apane[data-thread="lead"] [data-k="go-fresh"]')?.hidden`);
  const menu = async (name) => {
    await js(`document.querySelector('.k-menu')?.remove()`);
    await js(`document.querySelector('.win[data-id="space"] .phd [data-k="menu"]')?.click()`);
    await until(name, `!!document.querySelector('.k-menu [data-k="m-go-fresh"]')`);
    await shot(name);
    await js(`document.querySelector('.win[data-id="space"] .phd [data-k="menu"]')?.click()`);
    await nap(200);
  };
  for (const [text, win, width, tag] of [['plain', 'glass', 0, 'wide'], ['pixel', 'glass', 0, 'wide-pixel'], ['plain', 'glass', 360, '360'], ['pixel', 'glass', 360, '360-pixel']]) {
    await narrow(width === 360);
    await look(text, win);
    await nap(300);
    await shot('fresh-cost-' + tag);
    await menu('fresh-menu-' + tag);
  }
  console.log('FRESH SHOTS');
};
