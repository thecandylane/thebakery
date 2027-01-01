// The outside run in the finished Lab pane, wide beside a chat and alone at 390 px: the pane draws all of it, only the desk's answers are played. node desk/e2e/browser.mjs desk/e2e/range7.mjs /tmp/range7
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:41741/';

const inPage = () => {
  const real = globalThis.fetch, say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const machines = [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }];
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }];
  const agents = [{ id: 'a1', title: 'Find the cart bug', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: Date.now() - 60000, lead: '', subs: [], asks: [] }];
  const panes = { p1: { id: 'p1', kind: 'agent', thread: 'a1' }, p2: { id: 'p2', kind: 'lab' } };
  localStorage.setItem('bakery.spaces.v1', JSON.stringify({ 'shop-main': { tabs: [{ id: 't1', tree: { k: 's', id: 's1', dir: 'row', r: 0.46, a: { k: 'p', id: 'p1' }, b: { k: 'p', id: 'p2' } }, focus: 'p2', zoom: '' }], at: 0, drawer: '', panes } }));
  const sha = 'ab12cd34ef56'.repeat(5) + 'abcd';
  const at = new Date().toISOString();
  globalThis.LAB = { state: { engine: { ok: true, why: '', name: 'Docker 29', tools: true }, tools: 'node:24-alpine', project: '/work/shop', today: '2026-06-15', outside: { on: true, why: '' }, labs: [{ id: 'l1', name: 'Practice', made: '', targets: [], findings: [], scopes: [{ id: 's1', name: 'Program', permission: 'https://program.example/scope', hosts: ['shop.test'], forbidden: 'no other host', rate: 1, from: '2026-06-01', to: '2026-06-30' }], runs: [], error: '', doing: null }] } };
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/lab') return say({ ok: true, data: b.op === 'list' ? globalThis.LAB.state : {} });
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines, projects, agents });
    if (u.startsWith('/live/chat?')) return say({ v: 'a1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'user_message', text: 'Why is the total wrong?' } }, { at: 2, item: { type: 'assistant_message', text: 'The discount is applied twice. I am fixing it now.' } }], queue: { held: false, list: [] }, subs: [], usage: null });
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: 'shop-main', title: 'main', path: '/work/shop', branch: 'main', main: true }] : b.op === 'files' ? [] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs' || u === '/live/notes') return say(u.endsWith('notes') ? { text: '' } : []);
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

const until = new Date(); until.setHours(14, 5, 0, 0);
const ENDED = { n: 3, kind: 'outside', at: new Date().toISOString(), ok: true, kept: '', title: 'Program', files: [{ name: 'door.jsonl', size: 212, sha256: 'ab12cd34ef567890'.repeat(4) }, { name: 'out.txt', size: 64, sha256: '9f8e7d6c5b4a3210'.repeat(4) }] };
// what the desk says of an outside run in each state, and what the owner has pressed
const STATES = {
  start: { press: '[data-k="lab-s-go-s1"]' },
  ask: { outside: { ask: { id: 's1', what: 'waiting' } }, see: '[data-k="lab-out-wait"]' },
  refused: { outside: { ask: { id: 's1', what: 'quiet' } }, see: '[data-k="lab-out-refused"]' },
  run: { outside: { holds: [{ id: 's1', until: until.toISOString() }], run: { scope: 's1', left: '42 min left', line: 'HTTP/1.1 200 OK', refused: 'evil.test not in scope' } }, doing: { what: 'Outside', target: 'Program', line: '' }, see: '[data-k="lab-out-run"]' },
  open: { outside: { holds: [{ id: 's1', until: until.toISOString() }] }, see: '[data-k="lab-s-until"]' },
  ended: { outside: { holds: [{ id: 's1', until: until.toISOString() }] }, runs: [ENDED], press: '[data-k="lab-run-3"]' },
};

export default async ({ go, js, shot, nap, send }) => {
  const wait = async (sel) => { for (let i = 0; i < 50; i++) { if (await js(`!!document.querySelector(${JSON.stringify(sel)})`)) return; await nap(200); } throw new Error(`no ${sel}: ${await js('document.body.innerText.slice(0, 300)')}`); };
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  for (const [w, height, tail] of [[1920, 1080, ''], [390, 844, '-390']]) for (const [name, x] of Object.entries(STATES)) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: tail ? 2 : 1, mobile: false });
    const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const s = globalThis.LAB.state, x = ${JSON.stringify(x)}; Object.assign(s.outside, x.outside ?? {}); Object.assign(s.labs[0], { runs: x.runs ?? [], doing: x.doing ?? null }); }` });
    await go(URL_); await wait('[data-thread="a1"]');
    await js(`document.documentElement.dataset.text = 'plain'; document.documentElement.dataset.win = 'glass'; document.querySelector('[data-thread="a1"]').click()`);
    await wait('.lab-in-all'); if (tail) { await js(`document.querySelector('[data-k="close-p1"]').click()`); await nap(300); }
    if (x.press) { await js(`document.querySelector(${JSON.stringify(x.press)}).click()`); await nap(300); } if (x.see) await wait(x.see);
    await nap(400);
    const b = await js(`(() => { const r = document.querySelector('.lab').getBoundingClientRect(), e = document.querySelector('.lab-in-all'); return { w: innerWidth, left: r.left, right: r.right, over: e.scrollWidth - e.clientWidth, text: e.innerText, cut: [...e.querySelectorAll('.lab-all')].some((q) => q.scrollWidth > q.clientWidth) }; })()`);
    assert.equal(b.w, w); assert.equal(b.cut, false, `${name} at ${w}: cut`); if (tail) assert.ok(b.right - b.left > 360, `${b.right - b.left} px wide`); assert.ok(b.left >= 0 && b.right <= w && b.over <= 0, `${name} at ${w}: ${JSON.stringify(b)}`); assert.doesNotMatch(b.text, /false|undefined/);
    await shot(`range7-${name}${tail}`); await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
  console.log('range7 pictures');
};
