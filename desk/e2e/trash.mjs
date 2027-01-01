// Steps for browser.mjs: the Trash at the foot of a space's Changes, and the delete question of a space with changes, on a desk made up in the page.
// node desk/e2e/browser.mjs desk/e2e/trash.mjs <folder> [port]. Any server of the page will do (`PORT=… node serve.ts`). node/trash.check.ts keeps and brings back real work.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }];
  const agents = [{ id: 'd1', title: 'Cart totals', project: 'shop', cwd: '/work/shop-cart', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }];
  let kept = [
    { id: '20261221T101500Z-shop-try', name: 'shop-try', branch: 'try', at: t0 - 864e5, files: 3, size: 1351000 },
    { id: '20261208T090000Z-shop-old', name: 'shop-old', branch: 'old', at: t0 - 14 * 864e5, files: 12, size: 48200 },
  ];
  const st = { branch: 'cart', upstream: null, ahead: 0, behind: 0, files: [{ path: 'src/cart.ts', staged: 'M', unstaged: '' }, { path: 'src/totals.ts', staged: '', unstaged: 'M' }, { path: 'notes.md', staged: '', unstaged: '?' }] };
  globalThis.__posts = [];
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {}; if (o?.body) __posts.push([u.slice(6), b.op ?? '', b.id ?? '', JSON.stringify(b.args ?? [])]);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects, agents });
    if (u.startsWith('/live/chat?')) return say({ v: 'd1', epoch: 'e', cwd: '/work/shop-cart', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: 'Totals fixed.' } }], queue: { held: false, list: [] }, subs: [], usage: null });
    if (u === '/live/git') {
      const data = b.op === 'worktrees' ? [{ id: 'shop-main', title: 'main', path: '/work/shop', branch: 'main', main: true }, { id: 'shop-cart', title: 'cart', path: '/work/shop-cart', branch: 'cart', main: false }]
        : b.op === 'status' ? st : b.op === 'files' ? ['src/cart.ts'] : b.op === 'trash' ? kept : b.op === 'ignored' ? ['dist/', 'node_modules/']
        : b.op === 'trashBack' ? (kept = kept.filter((e) => e.id !== b.args[0]), { path: '/work/shop-try', branch: 'try' })
        : b.op === 'trashEmpty' ? (kept = [], null)
        : b.op === 'worktreeRemove' ? 'has changes' : b.op === 'fetch' ? {} : null;
      return say(data === 'has changes' ? { ok: false, error: 'has changes' } : { ok: true, data });
    }
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const W = '.win[data-id="space"]', wait = async (sel) => { for (let i = 0; i < 40 && !await has(sel); i++) await nap(250); assert.ok(await has(sel), `${sel} is there`); };
  const text = (sel) => js(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.textContent)`);
  const box = () => js(`(() => { const r = document.querySelector('${W}').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
  await go(URL_); await wait('[data-thread="d1"]');
  for (let i = 0; i < 40 && !await js(`__posts.some((p) => p[1] === 'worktrees')`); i++) await nap(250);
  await nap(4000);   // the agent is found in its space once the spaces are read
  await click('[data-thread="d1"]'); await wait(`${W} .apane textarea`);
  await click(`${W} [data-k="changes"]`); await wait(`${W} .gv-trash:not([hidden])`);
  assert.deepEqual(await text(`${W} .gv-trhd`), ['TRASH2 · 1.4 MB'], 'how many, and their size');
  await click(`${W} [data-k="gv-trash"]`); await wait(`${W} .gv-trrow[data-trash]`);
  assert.deepEqual(await text(`${W} .gv-trrow[data-trash] .gv-p`), ['3 files · 1.4 MB · yesterday', '12 files · 48 KB · 14 days ago']);
  await nap(300);
  await shot('trash-list', await box());
  await click(`${W} [data-k="tr-back-20261221T101500Z-shop-try"]`);
  for (let i = 0; i < 20 && (await text(`${W} .gv-trrow[data-trash]`)).length !== 1; i++) await nap(150);
  assert.ok(await js(`__posts.some((p) => p[1] === 'trashBack' && p[3] === '["20261221T101500Z-shop-try"]')`), 'brought back by its id');
  assert.ok(await js(`__posts.filter((p) => p[1] === 'worktrees').length >= 2`), 'the spaces are read again');
  await click(`${W} [data-k="tr-empty"]`); await wait(`${W} [data-k="tr-empty-sure"]`);
  assert.equal(await js(`__posts.some((p) => p[1] === 'trashEmpty')`), false, 'one press is not enough');
  await click(`${W} [data-k="tr-empty-sure"]`);
  for (let i = 0; i < 20 && (await text(`${W} .gv-trhd`))[0] !== 'TRASHEmpty'; i++) await nap(150);
  assert.deepEqual(await text(`${W} .gv-trhd`), ['TRASHEmpty'], 'an empty Trash says so');
  // the delete question of a space with changes
  await click(`${W} [data-k="more"]`); await wait(`${W} [data-k="m-delete"]`);
  await click(`${W} [data-k="m-delete"]`); await click(`${W} [data-k="m-delete"]`);
  await wait(`${W} [data-k="m-force"]`); await wait(`${W} [data-k="m-note"]`);
  assert.equal(await js(`document.querySelector('${W} [data-k="m-note"]').textContent`), 'Changes go to the Trash. Not kept: dist/, node_modules/');
  await nap(300);
  await shot('trash-delete', await box());
  console.log('TRASH OK');
};
