// Steps for browser.mjs: every kind of pane, side by side, made narrower and narrower. Its ⋯ and ✕ stay whole and inside it at every width, and so do a
// diff's hunk title and its Keep and Undo. node desk/e2e/browser.mjs desk/e2e/narrow.mjs <folder> [port]. Any server of the page will do (`PORT=… node serve.ts`).
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }];
  const agents = [{ id: 'a1', title: 'Fix the cart page and the checkout with a long title', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [], fence: 'out' }];   // not in its fence: the bar stays up, with that label in it
  const long = 'export function totalOfTheCartWithEveryDiscountAndTaxApplied(items: Item[], coupon?: Coupon): number { return 0; }';
  const hunk = { id: '0', header: '@@ -10,4 +10,4 @@ export function totalOfTheCartWithEveryDiscountAndTaxApplied', lines: [{ k: ' ', t: 'const a = 1;' }, { k: '-', t: long }, { k: '+', t: long.replace('0;', '1;') }], plus: 1, minus: 1 };
  // the panes: an agent, a terminal, a file, a diff of a file, all the changes, a page, Find a file, the services
  const kinds = [['agent', { thread: 'a1' }], ['term', {}], ['file', { file: 'src/cart.ts' }], ['diff', { file: 'src/cart.ts' }], ['diff', { file: '' }], ['web', { url: 'about:blank' }], ['file', { file: '' }], ['services', {}]];
  const panes = Object.fromEntries(kinds.map(([kind, x], i) => [`p${i + 1}`, { id: `p${i + 1}`, kind, ...x }]));
  const tree = (i) => (i === kinds.length - 1 ? { k: 'p', id: `p${i + 1}` } : { k: 's', id: `s${i + 1}`, dir: 'row', r: 1 / (kinds.length - i), a: { k: 'p', id: `p${i + 1}` }, b: tree(i + 1) });
  localStorage.setItem('bakery.spaces.v1', JSON.stringify({ 'shop-main': { tabs: [{ id: 't1', tree: tree(0), focus: 'p1', zoom: '' }], at: 0, drawer: '', panes } }));
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects, agents });
    if (u.startsWith('/live/chat?')) return say({ v: 'a1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: 'Ready.' } }], queue: { held: false, list: [] }, subs: [], usage: null });
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'files' ? ['README.md', 'src/cart.ts'] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [{ path: 'src/cart.ts', staged: '', unstaged: 'M' }] } : b.op === 'diff' ? { hunks: b.args?.[1] ? [] : [hunk], whole: true } : null });
    if (u === '/live/file') return say({ ok: true, data: { kind: 'text', text: `${long}\n`, type: 'text/plain', at: '1', rev: 'r' } });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/services') return say({ ok: true, data: b.op === 'list' ? { why: '', far: '', list: [{ kind: 'script', id: 'web', name: 'web', state: 'up', note: '', on: true, port: 3000, web: true, serves: true, what: long, own: true }] } : { lines: [long] } });
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, key, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  await go(URL_); for (let i = 0; i < 40 && !await has('[data-thread="a1"]'); i++) await nap(250);
  await click('[data-thread="a1"]'); for (let i = 0; i < 40 && await js(`document.querySelectorAll('.win[data-id="space"] .pane').length`) < 8; i++) await nap(250);
  for (let i = 0; i < 40 && !await has('.gv-hunk .hh [data-gv="keep"]'); i++) await nap(250);
  // what must stay whole and in its pane: a button is whole when its middle is what the page has at that point, and inside when its sides are within the pane's
  const look = () => js(`[...document.querySelectorAll('.win[data-id="space"] .pane')].map((p) => {
    const box = p.getBoundingClientRect(), kind = p.querySelector('.apane') ? 'agent' : p.querySelector('.tp') ? 'term' : p.querySelector('.gv-diff') ? 'diff' : p.querySelector('.web-at') ? 'web' : p.querySelector('.sv') ? 'services' : 'file';
    const keep = [...p.querySelectorAll('[data-pact="close"], [data-pact="more"], [data-k="menu"], [data-k="tp-more"], .sv-row [data-k^="sv-stop"], .gv-hunk .hh [data-gv], .gv-hunk .hh > span:first-child')];
    return { pane: p.dataset.pane, kind, w: Math.round(box.width), bad: keep.flatMap((e) => {
      const b = e.getBoundingClientRect(), mid = document.elementFromPoint(Math.min(b.right - 2, b.x + b.width / 2), b.y + b.height / 2), what = e.dataset.pact || e.dataset.k || e.dataset.gv || 'hunk title';
      if (b.width < (what === 'hunk title' ? 1 : 16)) return [what + ' shrank to ' + Math.round(b.width)];
      if (b.left < box.left - 0.5 || b.right > box.right + 0.5) return [what + ' runs over the edge'];
      if (what !== 'hunk title' && !(mid && (mid === e || e.contains(mid)))) return [what + ' is under ' + (mid ? [mid.tagName, mid.id, mid.className].join(' ') : 'nothing, off the page')];
      return [];
    }) };
  })`);
  // a width forced on every pane at once; then none, every split given 90% to its first side, so the panes after the first are squeezed to the least they get
  // one pane alone at a forced width, the others out of the way, so the window's own edge never hides what is measured; then all of them, every split given 90%
  // to its first side: the panes after the first are squeezed to the least they get
  const narrow = (w, id) => js(`(() => { let s = document.getElementById('narrow'); if (!s) { s = document.createElement('style'); s.id = 'narrow'; document.head.append(s); }
    s.textContent = ${JSON.stringify(`.sp-tree .sa, .sp-tree .sb, .sp-tree .split { flex: 0 0 auto !important; min-width: 0 !important } .sp-tree .gut { display: none } .sp-tree .pane { flex: 0 0 ${w}px !important; width: ${w}px }`)}
      + ' .sp-tree .pane:not([data-pane="' + ${JSON.stringify(id)} + '"]) { display: none !important }'; })()`);
  // what the old bar had is all still there: each ⋯ holds where its pane lies, after the pane's own rows. Expand from there, a double-click on the bar restores
  const rowsOf = async (pane) => {
    await click(`.pane[data-pane="${pane}"] :is([data-k="menu"], [data-k="tp-more"], [data-pact="more"])`);
    const ks = await js(`[...document.querySelectorAll('.k-menu [data-k], .pane[data-pane="${pane}"] .tp-menu [data-k]')].map((b) => b.dataset.k)`);
    await key('Escape', 27); return ks;
  };
  const lay = ['m-pane-row', 'm-pane-col', 'm-pane-zoom', 'm-pane-tab'];
  assert.deepEqual((await rowsOf('p1')).slice(-4), lay, 'a chat: its own rows, then where it lies');
  assert.deepEqual(await rowsOf('p2'), ['tp-m-new-with', 'tp-m-split', ...lay, 'tp-m-rename', 'tp-m-colour', 'tp-m-clear', 'tp-m-find', 'tp-m-kill'], 'a terminal: all the rest of its old bar');
  for (const p of ['p3', 'p4', 'p5', 'p6', 'p7', 'p8']) assert.deepEqual(await rowsOf(p), lay, `${p}: where it lies`);
  await click('.pane[data-pane="p3"] [data-pact="more"]'); await click('.k-menu [data-k="m-pane-zoom"]');
  assert.equal(await js(`document.querySelectorAll('.win[data-id="space"] .pane').length`), 1, 'Expand, from ⋯');
  const bar = await js(`(() => { const b = document.querySelector('.pane[data-pane="p3"] .phd .grow').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
  for (const n of [1, 2]) for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: bar[0], y: bar[1], button: 'left', clickCount: n });
  await nap(500);
  assert.equal(await js(`document.querySelectorAll('.win[data-id="space"] .pane').length`), 8, 'a double-click on the bar restores');
  const all = await look(), out = [];
  assert.deepEqual([...new Set(all.map((p) => p.kind))].sort(), ['agent', 'diff', 'file', 'services', 'term', 'web'], 'every kind of pane is there');
  for (const w of [360, 280, 200, 160, 120]) for (const { pane } of all) {
    await narrow(w, pane); await nap(60); await js('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))');   // a web page follows its pane at the next frame, which is late on a busy machine
    const p = (await look()).find((x) => x.pane === pane);
    assert.ok(Math.abs(p.w - w) <= 2, `${p.kind} ${p.pane} is ${w} wide (${p.w})`);
    for (const b of p.bad) out.push(`${w}px ${p.kind} ${p.pane}: ${b}`);
    if (pane === 'p4' || pane === 'p2') await shot(`narrow-${pane}-${w}`, { x: 280, y: 110, width: 420, height: 300 });
  }
  await js(`(() => { document.getElementById('narrow').textContent = ''; for (const e of document.querySelectorAll('.sp-tree .sa')) e.style.flexGrow = '.9'; for (const e of document.querySelectorAll('.sp-tree .sb')) e.style.flexGrow = '.1'; })()`); await nap(400);
  const least = await look();
  assert.deepEqual(least.slice(1).map((p) => p.w), [96, 96, 96, 96, 96, 96, 96], 'squeezed, a pane keeps 96 pixels: room for its ✕ and ⋯');
  for (const p of least) for (const b of p.bad) out.push(`least ${p.kind} ${p.pane}: ${b}`);
  // every pane's bar ends in ⋯ and ✕
  assert.deepEqual(await js(`[...document.querySelectorAll('.win[data-id="space"] .pane')].map((p) => [...p.querySelectorAll('[data-pact="close"], [data-pact="more"], [data-k="menu"], [data-k="tp-more"]')].map((b) => b.dataset.pact || b.dataset.k).join(' '))`),
    ['menu close', 'tp-more close', 'more close', 'more close', 'more close', 'more close', 'more close', 'more close'], 'every bar ends in ⋯ ✕');
  await shot('narrow-least', { x: 0, y: 0, width: 1920, height: 420 });
  assert.deepEqual(out, [], 'at every width, ✕ and ⋯ are whole and inside their pane, and so is a hunk\'s title with Keep and Undo, and the Stop of a service');
  console.log('NARROW OK');
};
