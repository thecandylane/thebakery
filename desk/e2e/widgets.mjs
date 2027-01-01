// Steps for browser.mjs: the owner's widgets, made from the launcher and set up in their own window, over agents, changes, tickets and machines that are made up here. Each template, one state, one project,
// a press on a row, a bar and a number, a git that does not answer, a reload, Remove and Undo; plain letters and pixel ones, wide and 360 wide, beside a chat.
// node desk/e2e/browser.mjs desk/e2e/widgets.mjs <folder> [port]. Any server of the page will do.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v, status = 200) => Promise.resolve({ ok: status === 200, status, json: async () => v });
  const pr = (name, machine = 'laptop', l = '') => ({ id: l ? `${name}@${l}` : name, title: name, path: `/work/${name}`, color: 'yellow', machine });
  const ag = (id, project, title, o = {}) => ({ id, title, project, cwd: `/work/${project.split('@')[0]}`, runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [], ...o });
  const ask = [{ id: 'q1', kind: 'command', title: 'Bash', command: 'ls' }];
  const agents = [ag('a1', 'shop', 'Fix the cart'), ag('a2', 'shop', 'Release', { working: true }), ag('a3', 'bank', 'Ledger export', { working: true, asks: ask }), ag('a4', 'bank', 'Read the audit', { runtime: 'codex' }), ag('a5', 'opera@Server', 'Stage plan', { working: true, machine: 'srv_1' }), ag('a6', 'music@Mini', 'Sort the records', { working: true, machine: 'srv_2' })];
  const f = (n) => Array.from({ length: n }, (_, i) => ({ path: `f${i}`, staged: '', unstaged: 'M' })), GIT = { shop: [7, 0], bank: [0, 2], notes: [0, 0], 'opera@Server': [3, 1] };
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }, { id: 'srv_1', title: 'Server', kind: 'server', online: true }, { id: 'srv_2', title: 'Mini', kind: 'mini', online: false }], projects: [pr('shop'), pr('bank'), pr('notes'), pr('broken'), pr('papers'), pr('opera', 'srv_1', 'Server'), pr('music', 'srv_2', 'Mini')], agents });
    if (u.startsWith('/live/chat?')) return say({ v: 'a1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: t0, item: { type: 'user_message', text: 'Why does the cart lose its last item?' } }, { at: t0, item: { type: 'assistant_message', text: 'The total is read before the last item is saved. I moved the read after the save, and the test that failed passes now.' } }], queue: { held: false, list: [] }, subs: [], usage: null });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/git') { const g = GIT[String(b.id).replace(/-main$/, '')]; return say(b.op === 'worktrees' ? { ok: true, data: [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id.split('@')[0]}`, branch: 'main', main: true }] } : b.op === 'status' ? (g ? { ok: true, data: { branch: 'main', upstream: 'origin/main', ahead: g[1], behind: 0, files: f(g[0]) } } : { ok: false, error: b.id.startsWith('papers') ? 'fatal: not a git repository (or any of the parent directories): .git' : 'timed out' }) : { ok: true, data: [] }); }
    if (u === '/live/tickets') return say({ project: '', list: [{ key: 'SHOP-2', title: 'Cart loses an item', url: 'https://example.invalid/SHOP-2', group: 'doing', prs: [] }, { key: 'SHOP-9', title: 'Slow search', url: 'https://example.invalid/SHOP-9', group: 'todo', prs: [] }] });
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
  if (window !== parent) globalThis.fetch = (u, o) => parent.fetch(u, o);
};

export default async ({ go, js, shot, click, key, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  let W = 'w:own-1';
  const inn = (e) => js(`(() => { const d = document.querySelector('.win[data-id="${W}"] iframe').contentDocument; return ${e}; })()`), text = (sel) => inn(`[...d.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.textContent)`);
  const till = async (f, what) => { for (let i = 0; i < 60; i++) { if (await f().catch(() => false)) return; await nap(150); } throw new Error(`waited for: ${what}`); };
  const press = async (k) => { assert.ok(await inn(`(() => { const e = [...d.querySelectorAll('[data-k]')].find((x) => x.dataset.k === ${JSON.stringify(k)}); e?.click(); return !!e; })()`), `there is a ${k}`); await nap(150); };
  const pick = async (k, v) => { await press(k); await inn(`d.querySelector('.k-menu [data-value=${JSON.stringify(v)}]').click()`); await nap(200); };
  const title = () => js(`document.querySelector('.win[data-id="${W}"] .bar .title').textContent`), rows = () => text('.wg .tk-row .nm');
  const set = (o) => js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify(o))})`), PLAIN = { text: 'plain', win: 'glass', side: { w: 264 } };
  const place = (wins, order) => js(`localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify({ wins: { ...Object.fromEntries(['needs', 'today', 'jobs', 'machines', 'mods', 'map', 'terminal', 'baker', 'sonar', 'bomb'].map((id) => [id, { x: 9, y: 9, w: 300, h: 200, state: 'closed' }])), ...wins }, order }))})`);
  const chat = { x: 280, y: 40, w: 700, h: 640, state: 'open' };
  const start = async () => { await go(URL_); await till(() => js(`!!document.querySelector('[data-thread="a1"]')`), 'the chats'); };
  await go(URL_); await set(PLAIN); await place({ space: { ...chat, x: 900 } }, ['space']); await start(); await click('[data-thread="a1"]');

  // made from the launcher, it opens set up
  await click('#launch'); await click('[data-key="new-widget"]'); await till(async () => (await rows()).length === 6 && !await inn(`d.querySelector('.tk-bar').hidden`), 'a new widget with its choices open');
  assert.equal(await title(), 'Agents'); assert.deepEqual(await rows(), ['Ledger export', 'Release', 'Stage plan', 'Fix the cart', 'Read the audit', 'Sort the records']);
  assert.deepEqual(await text('.wg .st'), ['Needs you', 'Working', 'Working', 'Idle', 'Idle', 'Away'], 'what an away machine does is not known');
  // one state, one project
  await pick('wg-only', 'working'); assert.equal(await title(), 'Agents · Working'); assert.deepEqual(await rows(), ['Release', 'Stage plan']);
  await pick('wg-only', ''); await pick('wg-project', 'shop'); assert.equal(await title(), 'shop · Agents'); assert.deepEqual(await rows(), ['Release', 'Fix the cart'], 'nothing of another project');
  await pick('wg-project', '');
  await press('k-number'); await pick('wg-only', 'needs'); assert.deepEqual([await text('.wg-n b'), await text('.wg-n span')], [['1'], ['Needs you · 6 in all']]); await press('n'); assert.deepEqual(await rows(), ['Ledger export'], 'a number holds its list'); await press('wg-back'); assert.deepEqual(await text('.wg-n b'), ['1']); await pick('wg-only', '');
  await press('k-board'); assert.deepEqual(await text('.wg-c h2'), ['Needs you 1', 'Working 2', 'Idle 2', 'Away 1']);
  await press('k-chart'); assert.deepEqual(await text('.wg-b .nm'), ['bank', 'shop', 'music', 'opera']); await press('bank'); assert.deepEqual(await rows(), ['Ledger export', 'Read the audit'], 'a bar holds its list'); await press('wg-back');
  await pick('wg-source', 'changes'); await till(async () => (await text('.wg-b')).length === 2, 'what git says'); assert.deepEqual(await text('.wg-b'), ['shop7', 'opera3']);
  await press('k-list'); assert.deepEqual((await text('.wg .tk-row')).map((x) => x.trim()), ['opera3 files · 1 not pushed · ServerChanged', 'shop7 files · MacBookChanged', 'bank2 not pushed · MacBookNot pushed', 'notesMacBookClean', 'papersMacBookNo git', 'musicMiniAway', 'brokenMacBookNo answer'], 'no answer is not clean');
  await pick('wg-source', 'tickets'); await till(async () => (await rows()).length === 2, 'the tickets'); assert.equal(await inn(`d.querySelector('.wg a').href`), 'https://example.invalid/SHOP-9'); assert.ok(await inn(`d.querySelector('[data-k="wg-project"]').hidden`), 'tickets are of no one project');
  await pick('wg-source', 'machines'); assert.deepEqual(await text('.wg .st'), ['Online', 'Online', 'Away']);
  await press('k-clock'); assert.match((await text('.wg-n b'))[0], /^\d\d:\d\d$/);
  // Done, a press on a row goes there, and a reload keeps it all
  await press('k-list'); await pick('wg-source', 'agents'); await press('wg-done'); assert.ok(await inn(`d.querySelector('.tk-bar').hidden`));
  await press('a4'); await nap(400); assert.match(await js(`document.querySelector('.win[data-id="space"]').textContent`), /Read the audit/, 'a row leads to its agent');
  await click(`.win[data-id="${W}"] [data-k="setup"]`); assert.ok(!await inn(`d.querySelector('.tk-bar').hidden`), '[...] sets it up again'); await pick('wg-only', 'idle'); await press('wg-done');
  const box = () => js(`(() => { const b = document.querySelector('.win[data-id="${W}"]').getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })()`), at = await box(); await start(); await till(async () => (await rows()).length === 2, 'the widget after a reload');
  assert.deepEqual([await title(), await box()], ['Agents · Idle', at]);
  // Remove leaves Undo in the window; closed, or after a reload, the widget is gone
  const kept = () => js(`localStorage.getItem('bakery.widgets.v1')`);
  await click(`.win[data-id="${W}"] [data-k="setup"]`); await press('wg-remove'); assert.equal(await kept(), '[]'); assert.deepEqual(await rows(), []); await press('wg-undo'); assert.match(await kept(), /own-1/); assert.equal((await rows()).length, 2, 'Undo');
  await click(`.win[data-id="${W}"] [data-k="setup"]`); await press('wg-remove'); await js(`document.querySelector('.win[data-id="${W}"] [aria-label^="Close"]').click()`); await nap(500);
  assert.ok(!await js(`!!document.querySelector('.win[data-id="${W}"]')`)); await click('#launch'); assert.ok(await js(`!document.querySelector('[data-key="${W}"]') && !!document.querySelector('[data-key="new-widget"]')`)); await key('Escape', 27);

  // pictures: five of them beside a chat, plain, pixel and paper; then each 360 wide
  const w = (n, o) => ({ id: `own-${n}`, ...o }), five = [w(1, { kind: 'list' }), w(2, { kind: 'number', only: 'needs' }), w(3, { kind: 'chart', source: 'changes' }), w(4, { kind: 'board' }), w(5, { kind: 'clock' })];
  await js(`localStorage.setItem('bakery.widgets.v1', ${JSON.stringify(JSON.stringify(five))})`);
  const at5 = [[1000, 40, 440, 260], [1460, 40, 360, 200], [1000, 320, 440, 240], [1000, 580, 820, 230], [1460, 260, 360, 200]], AREA = { x: 264, y: 26, width: 1572, height: 810 };
  for (const [name, s] of [['plain', PLAIN], ['pixel', { ...PLAIN, text: 'pixel' }], ['paper', { ...PLAIN, text: 'pixel', win: 'paper', ground: 'glass' }]]) {
    await set(s); await place({ space: chat, ...Object.fromEntries(at5.map(([x, y, w, h], i) => [`w:own-${i + 1}`, { x, y, w, h, state: 'open' }])) }, ['space']); await start(); await click('[data-thread="a1"]'); W = 'w:own-3'; await till(async () => (await text('.wg-b')).length === 2, 'the chart'); await nap(300); await shot(`widgets-${name}`, AREA);
  }
  await set(PLAIN); await place(Object.fromEntries(at5.map((_, i) => [`w:own-${i + 1}`, { x: 280 + (i % 4) * 380, y: 40 + (i > 3 ? 330 : 0), w: 360, h: 310, state: 'open' }])), []); await start();
  for (const n of [1, 2, 3, 4, 5]) { W = `w:own-${n}`; await till(() => inn(`d.querySelector('.wg').childElementCount > 0`), 'a widget'); await click(`.win[data-id="${W}"] [data-k="setup"]`); assert.ok(await inn(`d.documentElement.scrollWidth <= d.documentElement.clientWidth`), `${n}: nothing runs over the side`); }
  await nap(500); await shot('widgets-360', { x: 264, y: 26, width: 1560, height: 700 });
  console.log('WIDGETS OK');
};
