// Steps for browser.mjs: the Agents window and the phone's Agents screen. The page and its server are the real ones; the desk behind them is made up in the page.
// node desk/e2e/browser.mjs desk/e2e/agents.mjs <folder> [port]. PAGE_PORT: a port of its own for the page
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';

const inPage = () => {
  if (window.parent !== window) { globalThis.fetch = (u, o) => window.parent.fetch(u, o); return; }   // a window's page asks the same desk
  const real = globalThis.fetch.bind(globalThis), say = async (v, status = 200) => new Response(status === 204 ? null : JSON.stringify(v), { status }), T = Date.now(), ago = (m) => T - m * 60000;
  globalThis.EventSource = class { constructor() { setTimeout(() => this.onopen?.(), 0); } close() {} addEventListener() {} };
  const did = globalThis.did = [], agent = (id, title, machine, lead, more = {}) => ({ id, title, project: machine === 'laptop' ? 'shop' : 'shop@studio', machine, cwd: `/work/${id}`, runtime: 'claude', model: 'claude-opus-5-6', working: false, made: ago(90), lead, subs: [], asks: [], ...more });
  const agents = [agent('m1', 'Open the shop', 'laptop', '', { working: true }), agent('m2', 'Money', 'laptop', '', { working: true, runtime: 'codex', model: 'gpt-5.5-codex' }), agent('m3', 'The menu', 'laptop', ''),
    agent('a1', 'First visit', 'studio', 'm1', { asks: [{ id: 'ask-1', kind: 'question', title: 'Are these five steps right?', questions: [{ q: 'Are these five steps right?', options: [{ label: 'Yes' }, { label: 'Change' }] }] }] }),
    agent('a2', 'Join everything', 'studio', 'm1', { working: true }), agent('a3', 'Price list', 'studio', 'm1', { working: true }), agent('a4', 'Photo wall', 'studio', 'm1'), agent('a5', 'Landing page', 'studio', 'm1'), agent('a6', 'Opening hours', 'studio', 'm2'), agent('a7', 'Till report', 'laptop', 'm2', { working: true }), agent('a8', 'Old links', 'studio', 'm2')];
  const br = (id, name, ahead, joined = false) => ({ chats: [id], name, ahead, joined }), b = (id, k, name, min, more) => ({ chat: id, key: k, name, since: ago(min), ...more });
  const holds = { v: 'v1', hosts: { laptop: { tests: [], servers: [b('a7', 's0', 'server.ts', 12, { port: 8788 })], browsers: [], branches: [br('a7', 'till-report', 2)] },
    studio: { tests: [b('a2', 't1', 'npm test', 19, { runs: true, limit: 1800, line: 'bk-heavy.lock' }), b('a3', 't4', 'look.mjs', 1, { runs: true, limit: 150, line: 'bk-heavy-3.lock' }), b('a5', 't2', 'npm test', 11, { runs: false, limit: 600, line: 'bk-heavy.lock' }), b('a4', 't3', 'check.sh', 7, { runs: false, limit: 600, line: 'bk-heavy.lock' })], servers: [b('a2', 's1', 'server.ts', 18, { port: 47990 }), b('a3', 's2', 'vite', 9, { port: 5173 })],
      browsers: [b('a2', 'b1', 'chrome-headless-shell', 3, {})], branches: [br('a2', 'join-all', 14), br('a1', 'first-visit', 3), br('a3', 'price-list', 1), br('a4', 'photo-wall', 6), br('a5', 'landing', 0, true), br('a6', 'hours', 0, true)] } },
  does: { m1: { kind: 'edit', title: 'steps.md', since: ago(3) }, m2: { kind: 'search', title: 'invoices', since: ago(17) }, a2: { kind: 'run', title: 'npm test', since: ago(19) }, a3: { kind: 'edit', title: 'prices.ts', since: ago(4) }, a7: { kind: 'read', title: 'till.csv', since: ago(1) } }, work: {}, at: { m3: ago(50), a1: ago(10), a4: ago(7), a5: ago(11), a6: ago(30), a8: ago(80) } };
  const one = (id) => ({ id, last: [{ at: ago(9), kind: 'you', title: 'Check it once more' }, { at: ago(5), kind: 'read', title: 'client/steps.ts' }, { at: ago(4), kind: 'edit', title: 'client/steps.ts' }, { at: ago(3), kind: 'run', title: 'npm test' }, { at: ago(2), kind: 'says', title: 'All five steps stand.' }], ctx: 123000, max: 300000 });
  let calls = 0; globalThis.calls = () => calls;
  globalThis.fetch = (u, o) => {
    u = String(u); if (!u.startsWith('/live/')) return real(u, o);
    const body = typeof o?.body === 'string' ? JSON.parse(o.body) : {}, q = new URL(u, 'http://x').searchParams;
    if (u.startsWith('/live/holds')) { calls++; const v = `v1${q.get('chat') ?? ''}`; return q.get('v') === v ? say(null, 204) : say({ ...holds, v, ...(q.get('chat') ? { one: one(q.get('chat')) } : {}) }); }
    if (['/live/stop', '/live/send', '/live/holdend', '/live/answer'].includes(u)) { did.push([u.slice(6), body]); return say({ ok: true }); }
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 23, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }, { id: 'studio', title: 'Studio', kind: 'desktop', online: true }], projects: ['laptop', 'studio'].map((m) => ({ id: m === 'laptop' ? 'shop' : 'shop@studio', title: 'shop', path: '/work/shop', color: 'yellow', machine: m, spaces: agents.filter((a) => a.machine === m).map((a) => ({ id: `s-${a.id}`, title: a.id, path: a.cwd })) })), agents, flows: { runs: [], triggers: [] }, sidebar: null });
    if (u.startsWith('/live/kinds')) return say([]);
    if (u === '/live/mac') return say({}, 404);
    if (u === '/live/can') return say({ mic: false });
    return say({ ok: true, data: [] });
  };
};

export default async ({ go, js, shot, nap, send }) => {
  const page = createDevServer(join(import.meta.dirname, '../../client')), server = createServer((q, r) => page.emit('request', q, r)), base = await new Promise((r) => server.listen(Number(process.env.PAGE_PORT) || 0, '127.0.0.1', () => r(`http://127.0.0.1:${server.address().port}`)));
  const until = async (what, f) => { for (let i = 0; i < 80; i++) { if (await js(f)) return; await nap(100); } await shot('agents-missing'); assert.fail(`waited for ${what}: ${await js('document.body.innerText.slice(0, 600)')}`); };
  const W = `document.querySelector('iframe[src*="agents.html"]')?.contentDocument`, inW = (f) => js(`(() => { const d = ${W}; return ${f}; })()`), size = (width, height, scale, mobile) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
  const press = (sel, text) => inW(`[...d.querySelectorAll(${JSON.stringify(sel)})].find((e) => ${text ? `e.textContent === ${JSON.stringify(text)}` : 'true'}).click()`), did = () => js('JSON.stringify(did)').then(JSON.parse);
  await size(1660, 960, 1, false);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('bakery.settings.v1', JSON.stringify({ win: 'glass', text: 'plain', sound: false, time: 'night' })); localStorage.setItem('bakery.layout.v1', JSON.stringify({ wins: { agents: { x: 80, y: 60, w: 1500, h: 760, state: 'open' } } })); } catch { } (${inPage})()` });
  try {
    await go(base); await until('the chats', `(() => { const d = ${W}; return d?.querySelectorAll('.nd').length >= 8 && d.querySelectorAll('.th').length === 4; })()`); await nap(1200);
    console.log(await inW(`JSON.stringify({ nodes: [...d.querySelectorAll('.nd')].map((e) => e.getAttribute('aria-label')), wires: d.querySelectorAll('.wires path').length, side: d.getElementById('side').innerText.slice(0, 300) })`));
    await shot('agents-window');
    assert.ok(await js(`document.querySelector('.win[data-id="agents"]').classList.contains('guard')`), 'never see-through while an answer waits');
    // nothing is drawn while nothing changes
    await inW(`(globalThis.moved = 0, new MutationObserver((l) => { globalThis.moved += l.length; }).observe(d.body, { subtree: true, childList: true, attributes: true }))`); await nap(5000); assert.equal(await js('moved'), 0, 'drawn again though nothing changed');
    await press('.ask button', 'Yes'); await nap(300); assert.equal((await did()).at(-1)[0], 'answer');
    await press('.nd[data-chat="a2"]'); await nap(900); await shot('agents-chosen');
    await press('#ft .stop'); assert.ok(!(await did()).some(([w]) => w === 'stop'), 'one press does not stop'); await press('#ft .stop'); await nap(300); assert.deepEqual((await did()).at(-1), ['stop', { id: 'a2' }]);
    await inW(`(() => { const i = d.querySelector('#ft input'); i.value = 'Also the prices'; i.dispatchEvent(new d.defaultView.KeyboardEvent('keydown', { key: 'Enter' })); })()`); await nap(300); assert.equal((await did()).at(-1)[1].text, 'Also the prices');
    await inW(`[...d.querySelectorAll('.hold button')].find((b) => b.textContent === 'Close').click()`); await inW(`[...d.querySelectorAll('.hold button')].find((b) => b.textContent === 'Close it?').click()`); await nap(300); assert.deepEqual((await did()).at(-1), ['holdend', { id: 'a2', key: 'b1' }]);
    await press('#v-list, [data-k="v-list"], #bar .k-seg button', 'List'); await nap(400); await shot('agents-list'); await press('#bar .k-seg button', 'Flow');
    await js(`document.querySelector('.win[data-id="agents"] button[aria-label="Minimize Agents"]').click()`); await nap(600); const n = await js('calls()'); await nap(5000); assert.equal(await js('calls()'), n, 'asks nothing while it is shut');
    // the phone
    await size(390, 900, 2, true); await go(`${base}/phone.html`); await until('the menu', `!!document.querySelector('.ph-hd [data-k="menu"]')`); await js(`document.querySelector('.ph-hd [data-k="menu"]').click()`); await nap(400); await shot('agents-phone-menu');
    await js(`document.querySelector('.ph-menu [data-go="agents"]').click()`); await until('the Agents screen', `!!document.querySelector('.ph-test')`); await nap(500); await shot('agents-phone');
    assert.ok(await js(`document.documentElement.scrollWidth <= 390 && !!document.querySelector('.ph-hd [data-k="menu"]')`));
    await js(`document.querySelector('[data-k="halt"]').click()`); await until('the question', `!!document.querySelector('[data-k="stop-all"]')`); assert.deepEqual(await did(), [], 'Stop all asks first'); await shot('agents-phone-stop');
    await js(`document.querySelector('[data-k="stop-all"]').click()`); await nap(300); console.log('stopped', (await did()).map(([w, x]) => `${w} ${x.id}`).join());
    await js('history.back()'); await until('the Baker again', `!!document.querySelector('.ph-hello')`);
    console.log('AGENTS OK');
  } finally { server.close(); }
};
