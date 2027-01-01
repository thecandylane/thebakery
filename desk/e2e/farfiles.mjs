// Steps for browser.mjs: the files, changes and diff of a space on another machine, its commit and push, on a desk made up in the page. node desk/e2e/browser.mjs desk/e2e/farfiles.mjs <folder> [port]
// Any server of the page will do (the test desk, or `PORT=… node serve.ts`). farfiles.e2e.ts checks the same answers through a real route.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }, { id: 'opera@Server', title: 'opera', path: '/srv/opera', color: 'lgreen', machine: 'srv_1' }];
  const agents = [{ id: 'd1', title: 'Opera site', project: 'opera@Server', cwd: '/srv/opera', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }];
  const DIRS = { '': [{ name: 'src', path: 'src', dir: true }, { name: 'README.md', path: 'README.md', dir: false }], src: [{ name: 'cart.ts', path: 'src/cart.ts', dir: false }] };
  const hunk = { id: '0', header: '@@ -1,2 +1,2 @@', lines: [{ k: ' ', t: 'export const a = 1;' }, { k: '-', t: 'export const b = 2;' }, { k: '+', t: 'export const b = 3;' }], plus: 1, minus: 1 };
  const st = { branch: 'main', upstream: 'origin', ahead: 1, behind: 0, files: [{ path: 'src/cart.ts', staged: '', unstaged: 'M' }, { path: 'new.md', staged: '', unstaged: 'A' }] };
  let pushes = 0;
  globalThis.__posts = [];
  // a file goes up as its own bytes, by this (live-bridge.ts, putUp)
  globalThis.XMLHttpRequest = class { upload = {}; open() {} setRequestHeader() {} abort() {} send() { this.responseText = JSON.stringify({ ok: true, data: { id: 'u1' } }); setTimeout(() => this.onload(), 0); } };
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {}; if (o?.body) __posts.push([u.slice(6), b.op ?? '', b.id ?? '', JSON.stringify(b.args ?? []), b.runtime ?? '']);
    if (u === '/live/start') { agents.push({ ...agents[0], id: 'n1', title: 'New agent', runtime: b.runtime, made: Date.now() }); return say({ ok: true, data: { id: 'n1' } }); }
    if (u === '/live/send') globalThis.__sent = { files: b.files, text: b.text };
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }, { id: 'srv_1', title: 'Server', kind: 'server', online: true }], projects, agents });
    if (u.startsWith('/live/chat?')) return say({ v: 'd1', epoch: 'e', cwd: '/srv/opera', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: 'Ready.' } }], queue: { held: false, list: [] }, subs: [], usage: null });
    if (u === '/live/git') {
      const far = String(b.id).includes('@'), data = b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: far ? '/srv/opera' : `/work/${b.id}`, branch: 'main', main: true }]
        : far && b.op === 'dir' ? DIRS[b.args?.[0] ?? ''] ?? []
        : far && b.op === 'status' ? st
        : far && b.op === 'commit' ? (st.files = [], st.ahead++, {})
        : far && b.op === 'push' ? (++pushes === 1 ? 'no' : (st.ahead = 0, {}))
        : far && b.op === 'files' ? ['src/cart.ts', 'src/deep/x.ts', 'README.md'].filter((f) => f.includes(b.args?.[0] ?? ''))
        : far && b.op === 'diff' ? { hunks: b.args?.[0] === 'src/cart.ts' && !b.args?.[1] ? [hunk] : [], whole: true }
        : far ? null : b.op === 'files' ? ['a.ts'] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null;
      return say(data === 'no' ? { ok: false, error: "remote: Repository not found.\nfatal: could not read Username for 'https://example.com': terminal prompts disabled" } : data === null ? { ok: false, error: 'It is on another machine' } : { ok: true, data });
    }
    if (u === '/live/profiles') return say([{ name: 'Tests', run: 'npm test' }]);
    if (u === '/live/file') return say({ ok: true, data: { kind: 'text', text: 'export const a = 1;\n', type: 'text/plain', at: '1', rev: 'r' } });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }, ...[['codex', 'Codex', true], ['omp', 'Oh My Pi', true], ['grok', 'Grok', false]].map(([runtime, label, ok]) => ({ runtime, label, ok, mode: 'full', model: 'x', modes: ['full'], models: ['x'], names: { x: 'X', full: 'Full access' }, efforts: {} }))]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`), seen = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})?.offsetParent`);
  const W = '.win[data-id="space"]', wait = async (sel) => { for (let i = 0; i < 40 && !await has(sel); i++) await nap(250); assert.ok(await has(sel), `${sel} is there`); };
  const ops = () => js(`[...new Set(__posts.filter((p) => p[0] === 'git' && p[2].includes('@')).map((p) => p[1]))].sort()`);
  await go(URL_); await wait('[data-thread="d1"]');
  await click('[data-thread="d1"]'); await wait(`${W} .apane textarea`);
  // a file goes to a chat there too: it is carried there when it is sent
  await click(`${W} .apane [data-k="attach"]`); await wait('.k-menu [data-k="m-file"]');
  await js(`document.querySelector('.k-menu')?.remove()`);
  await js(`(() => { const t = document.querySelector('${W} .apane textarea'), d = new DataTransfer(); d.items.add(new File(['a,b\\n'], 'list.csv', { type: 'text/csv' })); t.focus(); t.value = 'Read this'; t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); })()`);
  await wait(`${W} .apane .cb-chip`);
  assert.equal(await js(`document.querySelector('${W} .apane .cb-chip .nm').textContent`), 'list.csv');
  await click(`${W} .apane [data-k="send"]`);
  for (let i = 0; i < 40 && !await js(`__posts.some((p) => p[0] === 'send')`); i++) await nap(150);
  assert.deepEqual(await js(`__sent`), { files: ['u1'], text: 'Read this' }, 'the message names the file');
  assert.ok(await seen(`${W} [data-k="files"]`) && await seen(`${W} [data-k="changes"]`), 'Files and Changes are there for a space on another machine');
  // Files: a folder is asked for when it opens
  await click(`${W} [data-k="files"]`); await wait('.frow[data-file="README.md"]');
  assert.ok(await has('.frow[data-dir="src"]') && !await has('.frow[data-file="src/cart.ts"]'), 'the top folder');
  await click('.frow[data-dir="src"]'); await wait('.frow[data-file="src/cart.ts"]');
  assert.deepEqual(await js(`__posts.filter((p) => p[1] === 'dir').map((p) => p[3])`), ['[""]', '["src"]'], 'one folder at a time');
  await click('.frow[data-file="src/cart.ts"]'); await wait(`${W} [data-pane] .ed`);
  assert.ok(await js(`__posts.some((p) => p[0] === 'file' && p[2] === 'opera@Server-main')`), 'a file of the list opens, read on its machine');
  await shot('far-files', { x: 0, y: 0, width: 1920, height: 1080 });
  // Changes: one list, no Keep or Undo; a message, then Commit of every change
  await click(`${W} [data-k="changes"]`); await wait('.gv-name[data-file="src/cart.ts"]');
  assert.deepEqual(await js(`[...document.querySelectorAll('.gv-name')].map((e) => e.textContent)`), ['Msrc/cart.ts', 'Anew.md']);
  assert.equal(await js(`document.querySelectorAll('${W} .gv-act, ${W} .gv-undo').length`), 0, 'no Keep or Undo there');
  assert.match(await js(`document.querySelector('${W} .gv-top').textContent`), /main.*↑1/, 'its branch, one ahead');
  const goes = () => js(`(() => { const b = document.querySelector('${W} .gv-go'); return b && b.offsetParent ? b.textContent + (b.disabled ? ' off' : '') : ''; })()`);
  assert.ok(await seen(`${W} .gv-msg`), 'a message box');
  assert.equal(await goes(), 'Commit off', 'no commit without a message');
  await click('.gv-name[data-file="src/cart.ts"]'); await wait(`${W} .gv-diff .gv-hunk`);
  assert.deepEqual(await js(`[...document.querySelectorAll('${W} .gv-diff .gl')].map((e) => e.textContent.replace(/^\\d+/, ''))`), [' export const a = 1;', '-export const b = 2;', '+export const b = 3;'], 'its diff');
  assert.equal(await js(`document.querySelectorAll('${W} .gv-diff button').length`), 0, 'and no buttons in it');
  await shot('far-changes', { x: 0, y: 0, width: 1920, height: 1080 });
  await js(`(() => { const m = document.querySelector('${W} .gv-msg'); m.value = 'Fix the cart'; m.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  assert.equal(await goes(), 'Commit');
  await click(`${W} .gv-go`);
  for (let i = 0; i < 40 && await goes() !== 'Push ↑2'; i++) await nap(150);
  assert.equal(await goes(), 'Push ↑2', 'committed there: the list is empty, two to push');
  assert.deepEqual(await js(`__posts.filter((p) => p[1] === 'commit').map((p) => [p[2], p[3]])`), [['opera@Server-main', '["Fix the cart"]']], 'the message, for that space');
  assert.equal(await js(`document.querySelector('${W} .gv-msg').value`), '', 'the box is empty again');
  await click(`${W} .gv-go`);
  for (let i = 0; i < 40 && !await seen(`${W} .gv > .gv-err`); i++) await nap(150);
  assert.equal(await js(`document.querySelector('${W} .gv > .gv-err').textContent`), "fatal: could not read Username for 'https://example.com': terminal prompts disabled", "git's own words when it may not push");
  assert.equal(await goes(), 'Push ↑2', 'still two to push');
  await click(`${W} .gv-go`);
  for (let i = 0; i < 40 && await goes(); i++) await nap(150);
  assert.equal(await goes(), '', 'pushed: nothing left to do');
  assert.ok(!await seen(`${W} .gv > .gv-err`), 'and no error');
  // @files in a chat there, the Editor and its Find a file ask that machine for what is like the words typed
  const ta = `${W} .apane textarea`;
  assert.match(await js(`document.querySelector('${ta}').placeholder`), /@files/);
  await js(`(() => { const t = document.querySelector('${ta}'); t.focus(); t.value = 'see @deep'; t.setSelectionRange(t.value.length, t.value.length); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await wait('.k-mi[data-value="@src/deep/x.ts"]');
  assert.deepEqual(await js(`__posts.filter((p) => p[1] === 'files').map((p) => p[3]).at(-1)`), '["deep"]', '@ asks that machine with the word');
  // the Editor and its Find a file ask that machine too; profiles are there as well
  const labels = () => js(`[...document.querySelectorAll('.k-menu .k-lb')].map((e) => e.textContent)`);
  await click(`${W} [data-k="plus"]`); await wait('.k-menu [data-k="m-agent-omp"]');
  assert.deepEqual((await labels()).slice(0, 4), ['Agent', 'Codex', 'Oh My Pi', 'Terminal'], 'each program that works there, under Agent; one that does not is left out'); await shot('plus-agents', { x: 0, y: 0, width: 1920, height: 1080 });
  await js(`document.querySelector('.k-menu [data-k="m-terms"]').scrollIntoView()`); await click('.k-menu [data-k="m-terms"]'); await wait('.k-menu [data-k="m-profiles"]');
  assert.deepEqual(await labels(), ['Tests', 'Edit profiles'], 'terminal profiles are one step in: their shells run there'); await shot('plus-terminals', { x: 0, y: 0, width: 1920, height: 1080 });
  await js(`document.querySelector('.k-menu [data-k="m-profiles"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  // a program's row starts a chat with it, not a shell; it is in the sidebar
  await click(`${W} [data-k="plus"]`); await wait('.k-menu [data-k="m-agent-omp"]'); await click('.k-menu [data-k="m-agent-omp"]'); await wait('[data-thread="n1"]');
  assert.deepEqual(await js(`__posts.filter((p) => p[0] === 'start').map((p) => p[4])`), ['omp'], 'started once, with that program');
  await wait(`${W} .apane[data-thread="n1"]`); assert.ok(!await has(`${W} .xterm`), 'no shell'); await shot('plus-chat', { x: 0, y: 0, width: 1920, height: 1080 });
  await click(`${W} [data-k="plus"]`); await wait('.k-menu [data-k="m-agent-omp"]'); await click('.k-menu [data-k="m-agent-omp"]'); await nap(500);
  assert.equal(await js(`__posts.filter((p) => p[0] === 'start').length`), 1, 'one nobody wrote to yet is shown again');
  await click(`${W} [data-k="plus"]`); await wait('.k-menu [data-k="m-edit"]');
  await click('.k-menu [data-k="m-edit"]'); await wait(`${W} [data-k="find-file"]`);
  await js(`(() => { const f = document.querySelector('${W} [data-k="find-file"]'); f.value = 'cart'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  for (let i = 0; i < 40 && await js(`document.querySelectorAll('${W} [data-find]').length`) !== 1; i++) await nap(100);
  assert.deepEqual(await js(`[...document.querySelectorAll('${W} [data-find]')].map((e) => e.dataset.find)`), ['src/cart.ts'], 'what is like it, there');
  assert.deepEqual(await js(`__posts.filter((p) => p[1] === 'files').map((p) => [p[2], p[3]]).slice(-2)`), [['opera@Server-main', '[""]'], ['opera@Server-main', '["cart"]']], 'asked with the words, once they rest');
  assert.deepEqual(await ops(), ['commit', 'diff', 'dir', 'files', 'push', 'status', 'worktrees'], 'no Keep, Undo or fetch is asked there');
  console.log('FARFILES OK');
};
