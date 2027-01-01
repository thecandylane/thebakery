// Steps for browser.mjs: the Toolkit window beside a chat. One row for a name that more than one program has, its details, the filter, a project, a machine that is away, a list that comes too late, a
// failure; in plain letters and pixel ones, wide and 360 wide. node desk/e2e/browser.mjs desk/e2e/toolkit.mjs <folder> [port]. Any server of the page will do; its lists are made up here.
// REAL=<project> on a desk with an engine: its own lists instead, and only pictures of them.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/', REAL = process.env.REAL || '';

const inPage = (REAL) => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v, ms = 0) => new Promise((r) => setTimeout(r, ms, { ok: true, status: 200, json: async () => v })), id = REAL || 'shop';
  const pr = (name, machine = 'laptop', label = '') => ({ id: label ? `${name}@${label}` : name, title: name, path: `/work/${name}`, color: 'yellow', machine });
  const agent = { id: 'a1', title: 'Fix the cart', project: id, cwd: `/work/${id}`, runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] };
  const entries = [{ at: t0, item: { type: 'user_message', text: 'Why does the cart lose its last item?' } }, { at: t0, item: { type: 'assistant_message', text: 'The total is read before the last item is saved. I moved the read after the save, and the test that failed passes now.\n\n- `src/cart.ts`: the save is awaited\n- `src/cart.test.ts`: a cart with one item' } }];
  const i = (kind, name, by, state = 'on', o = {}) => ({ kind, name, by, state, ...o }), kit = (...items) => ({ at: 1, items, gaps: [{ by: 'omp', kind: 'connector', why: 'no list' }] });
  const all = [i('connector', 'docs', 'claude', 'ready'), i('connector', 'docs', 'codex'), i('connector', 'tickets', 'claude', 'sign in'), i('plugin', 'Review', 'claude', 'off', { version: '1.2.0' }), i('plugin', 'Hooks', 'claude', 'on', { built: true }), i('skill', 'pdf', 'claude', 'on', { note: 'Reads and writes PDF files', from: 'yours' }), i('skill', 'model', 'claude', 'on', { built: true })];
  globalThis.__asked = [];
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/state') return REAL ? real(u, o).then((r) => r.json()).then((s) => say({ ...s, agents: [agent] })) : say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }, { id: 'srv_1', title: 'Server', kind: 'server', online: true }, { id: 'srv_2', title: 'Mini', kind: 'mini', online: false }], projects: [pr('shop'), pr('notes'), pr('opera', 'srv_1', 'Server'), pr('music', 'srv_2', 'Mini')], agents: [agent] });
    if (u.startsWith('/live/toolkit?') && !REAL) {
      const q = new URLSearchParams(u.split('?')[1]), p = q.get('project'); __asked.push([q.get('machine'), p, q.has('fresh')].join(' '));
      return q.get('machine') === 'srv_1' ? say(p ? kit(i('connector', 'opera-db', 'codex', 'on', { here: true })) : { error: 'Open a space there first' }, p ? 0 : 50) : say(p === 'shop' ? kit(...all, i('connector', 'shop-db', 'claude', 'waits', { here: true })) : p ? kit(i('connector', 'late', 'claude', 'ready')) : kit(...all), p === 'notes' ? 1500 : 0);
    }
    if (u.startsWith('/live/chat?')) return say({ v: 'a1', epoch: 'e', cwd: agent.cwd, working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries, queue: { held: false, list: [] }, subs: [], usage: null });
    if (u.startsWith('/live/kinds') && !REAL) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : [] });
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac' && !u.startsWith('/live/toolkit')) return say({ ok: true, data: [] });
    return real(u, o);
  };
  if (window !== parent) globalThis.fetch = (u, o) => parent.fetch(u, o);
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})(${JSON.stringify(REAL)})` });
  const F = `document.querySelector('.win[data-id="toolkit"] iframe').contentDocument`, inn = (e) => js(`(() => { const d = ${F}; return ${e}; })()`);
  const press = async (k) => { await inn(`[...d.querySelectorAll('[data-k]')].find((e) => e.dataset.k === ${JSON.stringify(k)}).click()`); await nap(250); };
  const till = async (f, what, s = 30) => { for (let i = 0; i < s * 4; i++) { if (await f().catch(() => false)) return; await nap(250); } throw new Error(`waited for: ${what}`); };
  const rows = () => inn(`[...d.querySelectorAll('.tk-row')].map((r) => [r.querySelector('.nm').textContent, r.querySelectorAll('.ms > *').length, r.querySelector('.st')?.textContent ?? ''].join('|'))`), says = () => inn(`[...d.querySelectorAll('.tk-say')].map((e) => e.textContent).join('|')`);
  const open = async (set, frame) => {
    await go(URL_);
    const frames = { space: { x: 280, y: 40, w: 760, h: 700, state: 'open' }, toolkit: { x: 1060, y: 40, w: 760, h: 700, ...frame, state: 'open' } }, shut = Object.fromEntries(['needs', 'today', 'jobs', 'machines', 'mods', 'map', 'terminal', 'baker', 'sonar', 'bomb'].map((id) => [id, { x: 9, y: 9, w: 300, h: 200, state: 'closed' }]));
    await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ side: { w: 264 }, ...set }))}); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify({ wins: { ...shut, ...frames }, order: ['space', 'toolkit'] }))})`);
    await go(URL_); await till(() => js(`!!document.querySelector('[data-thread="a1"]')`), 'the chat in the sidebar'); await click('[data-thread="a1"]');
    await till(async () => (await rows()).length > 0, 'the list', 60); await nap(500);
  };
  const looks = [['plain', { text: 'plain', win: 'glass' }], ['pixel', { text: 'pixel', win: 'glass' }], ['paper', { text: 'pixel', win: 'paper', ground: 'glass' }]], AREA = { x: 264, y: 26, width: 1572, height: 730 };
  for (const [name, set] of looks) {
    await open(set, {}); await shot(`toolkit-${name}`, AREA);
    await open(set, { w: 360 }); await shot(`toolkit-${name}-360`, { ...AREA, width: 1172 });
    assert.ok(await inn(`d.documentElement.scrollWidth <= d.documentElement.clientWidth && d.querySelector('.tk-list').scrollWidth <= d.querySelector('.tk-list').clientWidth`), 'nothing runs over the side');
  }
  if (REAL) return;
  await open(looks[0][1], {});
  assert.deepEqual(await rows(), ['docs|2|Connected', 'tickets|1|Sign in', 'shop-db|1|Not approved', 'Review|1|Off', 'Built into Claude Code|1|1', 'pdf|1|', 'Built into Claude Code|1|1'], 'it opens on the project in front; one name is one row');
  assert.match(await says(), /oh-my-pi connectors can't be listed/);
  await press('connector\nshop-db'); assert.match(await inn(`d.querySelector('.tk-in').textContent`), /Not approved.*this project only.*approve it/); await shot('toolkit-open', AREA); await press('connector\nshop-db'); assert.ok(!await inn(`d.querySelector('.tk-in')`), 'and shut again');
  await press('f-skill'); assert.deepEqual(await rows(), ['pdf|1|', 'Built into Claude Code|1|1']); await press('f-');
  // another place: its list only, and an answer that comes late is not shown there
  await press('laptop\nnotes'); assert.deepEqual(await rows(), [], 'the last list is gone at once'); assert.match(await says(), /Asking/);
  await press('srv_1\nopera@Server'); await nap(2000); assert.deepEqual(await rows(), ['opera-db|1|On'], 'the late list of the other one never shows');
  await press('srv_1\n'); await nap(300); assert.equal(await says(), 'Open a space there first'); assert.deepEqual(await rows(), []);
  const n = await js('__asked.length'); await press('srv_2\n'); assert.equal(await says(), 'Mini is away'); assert.equal(await js('__asked.length'), n, 'and nobody asks it');
  await press('laptop\n'); assert.ok(!(await rows()).some((r) => r.startsWith('shop-db')), 'nothing of a project in the list of the machine');
  await inn(`d.querySelector('[aria-label="Read again"]').click()`); await nap(200); assert.equal(await js('__asked.at(-1)'), 'laptop  true');
  console.log('TOOLKIT PAGE OK');
};
