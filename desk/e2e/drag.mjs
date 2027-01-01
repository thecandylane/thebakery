// Steps for browser.mjs: a file dragged from the Files list and from the Changes list into a chat, with the browser's own drag, on a space made up in the page.
// node desk/e2e/browser.mjs desk/e2e/drag.mjs <folder> [port]. Any server of the page will do (the test desk, or `PORT=… node serve.ts`).
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }];
  const agents = [{ id: 'a1', title: 'Fix the cart', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }];
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects, agents });
    if (u.startsWith('/live/chat?')) return say({ v: 'a1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: 'Ready.' } }], queue: { held: false, list: [] }, subs: [], usage: null });
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'files' ? ['README.md', 'src/cart.ts'] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [{ path: 'src/cart.ts', staged: '', unstaged: 'M' }] } : null });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, nap, send, seen }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const P = '.apane[data-thread="a1"]', TA = `${P} textarea`;
  const at = async (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
  const mouse = (type, [x, y]) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: type === 'mouseMoved' ? 0 : 1 });
  // the browser's own drag: pressed on the row and moved, it is caught as it starts (with what the row put in it), then let go on the message
  const drag = async (from, to) => {
    const a = await at(from), b = await at(to);
    assert.ok(a && b, `${from} and ${to} are there`);
    seen.delete('Input.dragIntercepted');
    await send('Input.setInterceptDrags', { enabled: true });
    await mouse('mouseMoved', a); await mouse('mousePressed', a);
    for (let i = 1; i <= 5; i++) { await mouse('mouseMoved', [a[0] + i * 8, a[1] + i * 4]); await nap(40); }
    for (let i = 0; i < 20 && !seen.has('Input.dragIntercepted'); i++) await nap(100);
    const data = seen.get('Input.dragIntercepted')?.data;
    assert.ok(data, `a drag starts on ${from}`);
    for (const type of ['dragEnter', 'dragOver', 'drop']) await send('Input.dispatchDragEvent', { type, x: b[0], y: b[1], data, modifiers: 0 });
    await mouse('mouseReleased', b); await send('Input.setInterceptDrags', { enabled: false }); await nap(400);
    return data;
  };
  await go(URL_); for (let i = 0; i < 40 && !await has('[data-thread="a1"]'); i++) await nap(250);
  await click('[data-thread="a1"]'); for (let i = 0; i < 40 && !await has(TA); i++) await nap(250);
  await click('.win[data-id="space"] [data-drawer="files"]'); for (let i = 0; i < 40 && !await has('.frow[data-file="README.md"]'); i++) await nap(250);
  assert.equal(await js(`document.querySelector('.frow[data-file="README.md"]').getAttribute('draggable')`), 'true', 'a file of the list can be dragged');
  assert.equal(await js(`document.querySelector('.frow[data-dir="src"]').getAttribute('draggable')`), null, 'a folder cannot');
  await js(`(() => { const t = document.querySelector('${TA}'); t.value = 'look at'; t.dispatchEvent(new Event('input')); })()`);
  const data = await drag('.frow[data-file="README.md"]', TA);
  assert.deepEqual(data.items.map((x) => x.mimeType).sort(), ['application/x-bakery-file', 'text/plain'], 'the row hands on the file and its path');
  assert.equal(await js(`document.querySelector('${TA}').value`), 'look at @README.md ', 'it is written into the message, its path in the space');
  assert.ok(await js(`!document.querySelector('${P}').classList.contains('over')`), 'nothing stays lit');
  await shot('drag-files', { x: 0, y: 0, width: 1920, height: 1080 });
  // from the Changes list
  await click('.win[data-id="space"] [data-drawer="changes"]'); for (let i = 0; i < 40 && !await has('.gv-name[data-file="src/cart.ts"]'); i++) await nap(250);
  await js(`(() => { const t = document.querySelector('${TA}'); t.value = ''; t.dispatchEvent(new Event('input')); })()`);
  await drag('.gv-name[data-file="src/cart.ts"]', `${P} .alog`);
  assert.equal(await js(`document.querySelector('${TA}').value`), '@src/cart.ts ', 'a changed file, dropped on the chat itself');
  assert.equal(await js(`document.activeElement === document.querySelector('${TA}')`), true, 'and the keyboard is in the message');
  await shot('drag-changes', { x: 0, y: 0, width: 1920, height: 1080 });
  console.log('DRAG OK');
};
