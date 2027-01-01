// Steps for browser.mjs: the sidebar with three machines, all made up in the page itself, one of them away. node desk/e2e/browser.mjs desk/e2e/sidebar.mjs <folder> [port]
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const pr = (name, color, machine = 'laptop', label = '') => ({ id: label ? `${name}@${label}` : name, title: name, path: `/work/${name}`, color, machine });
  const projects = [pr('shop-site', 'yellow'), pr('acme-api', 'red'), pr('bakery', 'magenta'), pr('notes', 'green'), pr('maps', 'cyan'), pr('opera', 'lgreen', 'srv_1', 'Server'), pr('acme-api', 'lred', 'srv_1', 'Server'), pr('backup', 'gray', 'srv_1', 'Server'), pr('music', 'lcyan', 'srv_2', 'Mini')];
  const ag = (id, project, title, min, o = {}) => ({ id, title, project, cwd: `/work/${project.split('@')[0]}`, runtime: 'claude', model: 'm', working: false, made: t0 - min * 60000, lead: '', subs: [], asks: [], ...o });
  const agents = [ag('a1', 'shop-site', 'Release the cart', 41, { working: true }), ag('a2', 'shop-site', 'Site and photos', 42), ag('b1', 'bakery', 'Sidebar and machines', 250, { working: true, subs: [{ id: 's1', kind: 'agent', title: 'Read the old sidebar', note: '', state: 'running', at: t0, end: 0 }] }),
    ag('b2', 'bakery', 'Estate', 48), ag('b3', 'bakery', 'Checks', 20, { lead: 'b2' }), ag('c1', 'acme-api', 'Fix the login', 1500), ag('d1', 'opera@Server', 'Opera site', 42),
    ag('d2', 'acme-api@Server', 'Nightly import', 130, { working: true, asks: [{ id: 'q1', kind: 'command', title: 'Bash', command: 'ls' }] }), ag('e1', 'music@Mini', 'Sort the records', 2900)];
  // ?made=crew: a lead that nobody touched for four days, with its helpers, and the owner's own list, as the desk sends it
  const crew = new URLSearchParams(location.search).get('made') === 'crew', k = (id, title, min, o = {}) => ag(id, 'shop-site', title, min, { lead: 'k0', ...o });
  if (crew) agents.splice(0, agents.length, ag('k0', 'shop-site', 'Summer sale', 5800), k('k1', 'Price list', 95), k('k2', 'Sale banner', 31, { working: true }), k('k3', 'Photo sizes', 88), k('k4', 'Discount codes', 24, { working: true, asks: [{ id: 'q2', kind: 'command', title: 'Bash', command: 'ls' }] }), k('k5', 'Old links', 70), k('k6', 'Checkout test', 12, { working: true }), ag('k7', 'shop-site', 'Site and photos', 42));
  const sidebar = crew ? { sidebar: { home: { 'shop-site': 'shop-site' }, touched: { k0: t0 - 4 * 86400000 } } } : {};
  globalThis.__posts = [];
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {}; if (o?.body) __posts.push([u.slice(6), b.op ?? '', b.id ?? '', b]);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }, { id: 'srv_1', title: 'Server', kind: 'server', online: true }, { id: 'srv_2', title: 'Mini', kind: 'mini', online: false }], projects, agents, ...sidebar });
    if (u.startsWith('/live/chat?')) { const a = agents.find((x) => x.id === new URLSearchParams(u.split('?')[1]).get('id')); return say({ v: a.id, epoch: 'e', cwd: a.cwd, working: a.working, asks: a.asks, mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: `This is ${a.title}.` } }], queue: { held: false, list: [] }, subs: a.subs, usage: null }); }
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'files' ? ['a.ts'] : b.op === 'dir' ? [{ name: 'a.ts', path: 'a.ts', dir: false }] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/folders') return say({ ok: true, data: ['/home/me/Dev/opera', '/home/me/Dev/a-folder-with-a-long-name/inside', '/home/me/Dev/tools'].filter((p) => p.includes(b.q.replace(/^~\//, ''))) });
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, key, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const SIDE = { x: 0, y: 0, width: 300, height: 900 }, pic = (name) => shot(`side-${name}`, SIDE);
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`), attr = (sel, a) => js(`document.querySelector(${JSON.stringify(sel)})?.getAttribute(${JSON.stringify(a)}) ?? null`), text = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ''`);
  const open = async () => { await go(URL_); for (let i = 0; i < 40 && !await has('[data-machine-head]'); i++) await nap(250); };
  await open(); await pic('machine');
  assert.equal(await js(`[...document.querySelectorAll('[data-machine]')].map((e) => e.dataset.machine + ':' + [...e.querySelectorAll('[data-project]')].map((x) => x.dataset.project)).join(' ')`), 'laptop:shop-site,bakery,acme-api srv_1:acme-api@Server,opera@Server srv_2:music@Mini', 'each project under its machine');
  assert.ok(!/Agents/.test(await text('.ag-pane .hd2')) && await has('.ag-pane .hd2 [data-k="grp-project"]'), 'the switch stands where the heading was');
  assert.equal(await js(`document.querySelectorAll('.arow.live:not(.bk-row) .sub').length`), 1, 'a second line only where the owner is needed'); assert.match(await text('[data-thread="d2"] .sub'), /1 waiting/);
  assert.equal(await js(`getComputedStyle(document.querySelector('[data-k="pj-acme-api"]')).color`), 'rgba(234, 244, 255, 0.78)', 'a name is quiet while no chat of it is in front');
  assert.ok(await has('.fleet.dim[data-machine="srv_2"] .offl'), 'a machine that is away is dim and says so');
  // folds
  assert.deepEqual([await attr('[data-k="fd-p:bakery"]', 'aria-label'), await attr('[data-k="fd-p:bakery"]', 'aria-expanded')], ['Fold bakery', 'true']);
  await click('[data-k="fd-p:bakery"]'); assert.ok(!await has('[data-thread="b1"]') && !await has('[data-subrow]'), 'its chats are folded away');
  assert.deepEqual([await attr('[data-k="fd-p:bakery"]', 'aria-label'), await attr('[data-k="fd-p:bakery"]', 'aria-expanded'), await attr('[data-k="pj-bakery"]', 'aria-label')], ['Unfold bakery', 'false', 'bakery, 3 agents, working']);
  await js(`document.querySelector('[data-k="fd-p:acme-api@Server"]').focus()`); await key('Enter', 13); if (await has('[data-thread="d2"]')) { await send('Input.dispatchKeyEvent', { type: 'char', text: '\r' }); await nap(300); }
  assert.ok(!await has('[data-thread="d2"]'), 'the keyboard folds too'); assert.equal(await js('document.activeElement.dataset.k'), 'fd-p:acme-api@Server', 'and stays on the arrow');
  assert.match(await js(`document.querySelector('[data-k="fd-p:acme-api@Server"]').parentNode.querySelector('.mark').getAttribute('aria-label')`), /needs you/, 'a folded project shows that a chat in it needs the owner');
  await click('[data-k="mc-srv_1"]'); assert.ok(!await has('[data-project="opera@Server"]')); assert.match(await js(`document.querySelector('[data-k="mc-srv_1"] .mark').getAttribute('aria-label')`), /needs you/, 'and so does a folded machine');
  assert.equal(await attr('[data-k="mc-srv_1"]', 'aria-label'), 'Unfold Server, online, 2 agents, needs you');
  assert.ok(!await has('[data-project="maps"]')); await click('[data-k="fd-n:laptop"]'); assert.ok(await has('[data-project="maps"]') && await has('[data-project="notes"]'), 'projects without agents are one row until it is opened'); await pic('folded');
  await open(); assert.ok(!await has('[data-thread="b1"]') && !await has('[data-project="opera@Server"]') && await has('[data-project="maps"]'), 'folds are the same after a reload');
  // the switch
  await click('[data-k="grp-project"]'); assert.ok(!await has('[data-machine]')); assert.equal(await js(`document.querySelectorAll('[data-k^="pj-acme-api"]').length`), 1, 'a project of two machines is one'); await pic('project');
  assert.match(await text('[data-thread="d2"] .age'), /^Server /); assert.ok(!/MacBook/.test(await text('[data-thread="a1"]')), 'only a chat elsewhere names its machine');
  await open(); assert.ok(!await has('[data-machine]'), 'the switch is kept'); await click('[data-k="grp-machine"]'); assert.ok(await has('[data-machine="srv_1"]'));
  // a machine's ＋: an agent, a space or a project there; none for a machine that is away
  const labels = () => js(`[...document.querySelectorAll('.k-menu .k-lb')].map((e) => e.textContent)`), pills = () => js(`[...document.querySelectorAll('.cb-form .cb-f:not([hidden])')].map((e) => e.textContent)`);
  assert.ok(!await has('[data-k="nm-srv_2"]')); await click('[data-k="nm-srv_1"]'); assert.deepEqual(await labels(), ['Agent', 'Space', 'Project']); await shot('side-plus', { ...SIDE, width: 480 });
  await click('.k-menu .k-mi:nth-of-type(2)'); await nap(400); assert.match((await pills()).join('|'), /MachineServer.*\|Project/); await shot('side-space');
  await click('.cb-form [data-k="cb-project"]'); assert.deepEqual((await js(`[...document.querySelectorAll('.k-menu [data-value]')].map((e) => e.textContent.replace(/[^\\w-]/g, ''))`)).sort(), ['acme-api', 'backup', 'opera'], 'only its projects'); await key('Escape', 27); await key('Escape', 27); await nap(200);
  await click('[data-k="nm-srv_1"]'); await click('.k-menu .k-mi:nth-of-type(3)'); await nap(500);
  assert.equal(await js(`document.querySelector('.pk-seg [aria-checked="true"]').textContent`), 'Server'); assert.ok(await js(`document.querySelector('[data-k="pk-folder"]').hidden && document.querySelectorAll('[data-folder]').length === 3`), 'its folders, not the window of this Mac'); await shot('side-project');
  await js('__posts.length = 0'); await click('[data-folder="/home/me/Dev/tools"]'); await nap(300); assert.deepEqual(await js(`__posts.filter((p) => p[0] === 'addproject').map((p) => [p[3].path, p[3].machine])`), [['/home/me/Dev/tools', 'srv_1']]);
  await click('[data-k="pk-clone"]'); assert.equal(await js(`document.querySelector('[data-k="pk-into"]').value`), '/work', 'where most of its projects are'); await shot('side-clone');
  await click('[data-k="pk-m-laptop"]'); await click('[data-k="pk-add"]'); await nap(300); assert.ok(await js(`!document.querySelector('[data-k="pk-folder"]').hidden`)); await shot('side-here'); await key('Escape', 27); await nap(200);
  // the rail
  await click('[data-k="fold"]'); await nap(500); await pic('rail'); assert.equal(await js(`[...document.querySelectorAll('.ag-list [data-thread]')].filter((e) => e.offsetParent).length`), 9, 'the rail shows every chat'); assert.equal(await js(`document.querySelectorAll('.ag-list .msep .vessel').length`), 3);
  await click('[data-k="fold"]'); await nap(500);
  // a chat on another machine: its shells run there, one of this Mac only when asked for; its files and changes are there too (farfiles.mjs)
  const P = '.win[data-id="space"]'; await js('__posts.length = 0'); await click('[data-k="mc-srv_1"]'); await click('[data-thread="d1"]'); await nap(800);
  assert.match(await text(`${P} [data-k="link-machine"]`), /Server/); assert.ok(await js(`!!document.querySelector('${P} [data-k="files"]').offsetParent && !!document.querySelector('${P} [data-k="changes"]').offsetParent`), 'files and changes'); await click(`${P} [data-k="plus"]`);
  assert.deepEqual(await js(`[...document.querySelectorAll('.k-menu .k-lb')].map((e) => e.textContent)`), ['Agent', 'Terminal', 'Terminal on MacBook', 'Test machine', 'Document', 'Sheet', 'Data', 'Board', 'Slides', '3D', 'Design', 'Editor', 'Diff', 'Browser', 'Services', 'Lab', 'Fence', 'Reopen closed tab', 'Archived agents', 'Terminal profiles']); await key('Escape', 27);
  await js(`document.querySelector('[data-k="do-opera@Server"]').click()`); await nap(300); assert.deepEqual(await js(`[...document.querySelectorAll('.k-menu .k-lb')].map((e) => e.textContent)`), ['New agent', 'New terminal', 'Editor', 'Diff', 'Browser', 'Services', 'Lab', 'Open in its own window', 'New worktree', 'Outside models', 'Copy path', 'Remove']); await key('Escape', 27);
  assert.deepEqual(await js(`[...new Set(__posts.filter((p) => p[0] === 'git' && p[2].includes('@')).map((p) => p[1]))].filter((x) => x !== 'worktrees')`), [], 'of its git only the worktrees are read, until its files or changes are opened');
  await click('[data-thread="e1"]'); await nap(800); assert.match(await text(`${P} .doing`), /Mini is offline/); await shot('side-offline');
  // its own window
  await go(`${URL_}?project=opera%40Server`); for (let i = 0; i < 40 && !await has('.ps-rail, [data-k="rail-crew"]'); i++) await nap(250); await nap(800);
  assert.deepEqual(await js(`['files', 'changes', 'crew', 'term'].map((k) => !!document.querySelector('[data-k="rail-' + k + '"]').offsetParent)`), [true, true, true, true], 'its window has its agents, files, changes and shells'); for (let i = 0; i < 20 && !await has('.frow[data-file="a.ts"]'); i++) await nap(250); assert.ok(await js(`!!document.querySelector('.ps-cap')?.offsetParent && !!document.querySelector('.frow[data-file="a.ts"]')?.offsetParent`), 'its column of files shows its files'); await shot('side-window');
  await go(`${URL_}?project=bakery`); await nap(1200); assert.ok(await js(`!!document.querySelector('[data-k="rail-files"]').offsetParent`));
  // helpers: who needs the owner and who works stand by name, the rest is one closed line; a folded project keeps who needs the owner
  await go(`${URL_}?made=crew`); for (let i = 0; i < 40 && !await has('[data-thread="k0"]') && !await has('[data-k="fd-early:p:shop-site"]'); i++) await nap(250);
  if (await attr('[data-k="fd-p:shop-site"]', 'aria-expanded') === 'false') await click('[data-k="fd-p:shop-site"]');
  await shot('side-crew', { ...SIDE, height: 520 });
  const shown = () => js(`[...document.querySelectorAll('.ag-list [data-thread], .ag-list .kids button')].map((e) => e.dataset.thread ?? e.querySelector('.nm').textContent)`);
  assert.deepEqual(await shown(), ['k0', 'k4', 'k2', 'k6', '3 done', 'k7']); assert.ok(!await has('[data-k="fd-early:p:shop-site"]'), 'and not under Earlier');
  await click('[data-k="fd-kids:k0"]'); assert.deepEqual(await shown(), ['k0', 'k4', 'k2', 'k6', '3 done', 'k1', 'k3', 'k5', 'k7']); await click('[data-k="fd-kids:k0"]');
  await click('[data-k="fd-p:shop-site"]'); assert.deepEqual(await shown(), ['k4'], 'folded, the one that needs the owner stays'); await shot('side-crew-folded', { ...SIDE, height: 520 });
  console.log('SIDEBAR OK');
};
