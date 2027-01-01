// The Lab pane beside a chat, with a scope and the outside mark. node desk/e2e/browser.mjs desk/e2e/range6.mjs /tmp/build
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:41731/';

const inPage = () => {
  const real = globalThis.fetch, say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const machines = [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }];
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }];
  const agents = [{ id: 'a1', title: 'Find the cart bug', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: Date.now() - 60000, lead: '', subs: [], asks: [] }];
  const panes = { p1: { id: 'p1', kind: 'agent', thread: 'a1' }, p2: { id: 'p2', kind: 'lab' } };
  localStorage.setItem('bakery.spaces.v1', JSON.stringify({ 'shop-main': { tabs: [{ id: 't1', tree: { k: 's', id: 's1', dir: 'row', r: 0.46, a: { k: 'p', id: 'p1' }, b: { k: 'p', id: 'p2' } }, focus: 'p2', zoom: '' }], at: 0, drawer: '', panes } }));
  const sha = 'ab12cd34ef56'.repeat(5) + 'abcd';
  const at = new Date().toISOString();
  const L = globalThis.LAB = { state: { engine: { ok: true, why: '', name: 'Docker 29', tools: true }, tools: 'node:24-alpine', project: '/work/shop', today: '2026-06-15', outside: { on: false, why: 'Outside start is off: an agent on this Mac can send the same call.' }, labs: [{ id: 'l1', name: 'Practice', made: '', targets: [{ name: 'web', image: 'shop:1', port: 8080, copy: 'sha256:1', state: 'running' }], findings: [], scopes: [{ id: 's1', name: 'Program', permission: 'https://program.example/scope', hosts: ['shop.test'], forbidden: 'no other host', rate: 1, from: '2026-06-01', to: '2026-06-30' }], runs: [{ n: 2, kind: 'outside', at, ok: true, kept: '', title: 'Program', files: [{ name: 'door.jsonl', size: 40, sha256: sha }] }, { n: 1, kind: 'fence', at, ok: true, kept: '', title: 'Fence test', files: [] }], doing: null, error: '' }] } };
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/lab') return say({ ok: true, data: b.op === 'list' ? L.state : b.op === 'run' ? { n: 2, kind: 'outside', at, ok: true, kept: '', title: 'Program', files: [{ name: 'door.jsonl', size: 40, sha256: sha }], tries: [], meta: { by: 'me' }, texts: { 'door.jsonl': '{"t":"refuse","why":"loopback","addr":"127.0.0.1"}\n' } } : {} });
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines, projects, agents });
    if (u.startsWith('/live/chat?')) return say({ v: 'a1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'user_message', text: 'Why is the total wrong?' } }, { at: 2, item: { type: 'assistant_message', text: 'The discount is applied twice. I am fixing it now.' } }], queue: { held: false, list: [] }, subs: [], usage: null });
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: 'shop-main', title: 'main', path: '/work/shop', branch: 'main', main: true }] : b.op === 'files' ? [] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  await go(URL_);
  for (let i = 0; i < 40 && !await js(`!!document.querySelector('[data-thread="a1"]')`); i++) await nap(200);
  await click('[data-thread="a1"]');
  for (let i = 0; i < 40 && !await js(`!!document.querySelector('[data-k="lab-outside"]')`); i++) await nap(200);
  assert.ok(await js(`!!document.querySelector('[data-k="lab-outside-why"]')`));
  await js(`document.documentElement.dataset.text='plain';document.documentElement.dataset.win='glass'`);
  await nap(400);
  const text = await js(`document.querySelector('.lab').innerText`);
  assert.match(text, /Outside/);
  assert.match(text, /an agent on this Mac can send the same call/);
  assert.match(text, /Program/);
  await click('[data-k="lab-run-2"]');
  await nap(600);
  await shot('range6-1');
  await js(`(() => { let s = document.getElementById('nw'); if (!s) { s = document.createElement('style'); s.id = 'nw'; document.head.append(s); } s.textContent = '.sp-tree .pane { flex: 0 0 360px !important; width: 360px !important }'; })()`);
  await nap(300);
  const narrow = await js(`(() => { const p = document.querySelector('.lab').getBoundingClientRect(); return [...document.querySelectorAll('.lab button, .lab input, .lab span, .lab b')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > p.right + 1 || b.left < p.left - 1); }).map((e) => (e.dataset.k || e.className) + ' ' + e.textContent.slice(0, 40)); })()`);
  assert.deepEqual(narrow, [], 'the outside line fits at 360');
  const overflow = await js(`(() => { const p = document.querySelector('.lab').getBoundingClientRect(); return [...document.querySelectorAll('.lab button, .lab input, .lab span, .lab b')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > p.right + 1 || b.left < p.left - 1); }).map((e) => (e.dataset.k || e.className) + ' ' + e.textContent.slice(0, 40)); })()`);
  assert.deepEqual(overflow, [], 'the outside line fits beside the chat');
  console.log('range6 look ok');
};
