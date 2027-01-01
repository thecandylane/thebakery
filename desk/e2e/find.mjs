// Steps for browser.mjs: find in a chat, in a real browser, on a chat made up in the page. node desk/e2e/browser.mjs desk/e2e/find.mjs <folder> [port]
// Any server of the page will do (the test desk, or `PORT=… node serve.ts`): every /live/ call is answered in the page itself.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }];
  const agents = [{ id: 'a1', title: 'Fix the cart', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }];
  const filler = 'Some words that fill the chat, so that it has to scroll a good way before the end comes. '.repeat(3);
  const entries = [];
  for (let i = 0; i < 30; i++) {
    entries.push({ at: entries.length + 1, item: { type: 'user_message', messageId: `u${i}`, text: i === 2 ? 'Where is the Needle?' : `Question ${i}` } });
    entries.push({ at: entries.length + 1, item: { type: 'assistant_message', messageId: `m${i}`, text: i === 4 ? 'The **nee**dle is in `cart.ts`.' : i === 20 ? '```ts\nconst needle = 1;\n```' : `${filler}${i}` } });
  }
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects, agents });
    if (u.startsWith('/live/chat?')) return say({ v: 'a1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries, queue: { held: false, list: [] }, subs: [], usage: null });
    if (u === '/live/git') { const b = o?.body ? JSON.parse(o.body) : {}; return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'files' ? ['a.ts'] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null }); }
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`), text = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ''`);
  const P = '.apane[data-thread="a1"]', F = `${P} .cfind`;
  const cmdF = async () => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: 4 }); await nap(250); };
  const enter = async (shift = false) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: shift ? 8 : 0 }); await nap(250); };
  const marks = () => js(`[CSS.highlights.get('chat-find')?.size ?? -1, CSS.highlights.get('chat-find-now')?.size ?? -1]`);
  // the hit it is on lies inside the transcript's view, and its text is the word looked for
  const onScreen = () => js(`(() => { const r = [...CSS.highlights.get('chat-find-now')][0]; if (!r) return 'none'; const a = r.getBoundingClientRect(), b = document.querySelector('${P} .alog').getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom ? r.toString() : 'off ' + Math.round(a.top) + ' ' + Math.round(b.top) + '-' + Math.round(b.bottom); })()`);
  await go(URL_); for (let i = 0; i < 40 && !await has('[data-thread="a1"]'); i++) await nap(250);
  await click('[data-thread="a1"]'); for (let i = 0; i < 40 && !await js(`document.querySelectorAll('${P} .alog > *').length >= 60`); i++) await nap(250);
  assert.ok(await js(`document.querySelector('${F}').hidden`), 'no find row until it is asked for');
  await js(`document.querySelector('${P} textarea').focus()`); await cmdF();
  assert.ok(await js(`!document.querySelector('${F}').hidden && document.activeElement === document.querySelector('${F} input')`), '⌘F in the message opens it, with the keyboard in it');
  await send('Input.insertText', { text: 'needle' }); await nap(300);
  assert.equal(await text(`${F} [data-k="find-count"]`), '3/3', 'three hits: a message, across a bold word, in code; it starts on the newest');
  assert.deepEqual(await marks(), [2, 1], 'all marked, one of them as the one it is on');
  assert.equal(await onScreen(), 'needle'); await shot('find-code', { x: 0, y: 0, width: 1920, height: 1080 });
  await enter(true); assert.equal(await text(`${F} [data-k="find-count"]`), '2/3'); assert.equal(await onScreen(), 'needle', 'Shift+Enter goes up the chat and shows it'); await shot('find-bold');
  await enter(true); assert.equal(await onScreen(), 'Needle', 'case aside');
  await enter(); await enter(); assert.equal(await text(`${F} [data-k="find-count"]`), '3/3', 'Enter goes down');
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await nap(250);
  assert.ok(await js(`document.querySelector('${F}').hidden && document.activeElement === document.querySelector('${P} textarea')`), 'Escape puts it away and the keyboard goes back to the message');
  assert.deepEqual(await marks(), [0, 0], 'no marks are left');
  assert.ok(await has('.win[data-id="space"]'), 'and the window stays');
  // from the transcript itself: a press on its words, then ⌘F
  await click(`${P} .alog > .you:nth-last-child(2)`); assert.ok(await js(`document.activeElement !== document.querySelector('${P} textarea') && !document.querySelector('${P}').contains(document.activeElement)`), 'the press took the keyboard off the message'); await cmdF();
  assert.ok(await js(`!document.querySelector('${F}').hidden`), '⌘F works after a press in the transcript'); assert.equal(await text(`${F} [data-k="find-count"]`), '3/3', 'with the same words');
  await click(`${F} [data-k="find-close"]`); assert.deepEqual(await marks(), [0, 0]);
  // the agent's menu has it too
  assert.ok(await has(P), 'the ✕ of the row closed the row, not the chat');
  { const [x, y] = await js(`(() => { const r = document.querySelector('.pane.p-chat').getBoundingClientRect(); return [r.x + r.width / 2, r.y + 10]; })()`); for (const d of [30, 0]) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y + d }); await nap(300); }   // the bar is there when the pointer is
  await click(`.phd [data-k="menu"]`); assert.deepEqual(await js(`[...document.querySelectorAll('.k-menu .k-mi')].slice(0, 1).map((e) => e.textContent)`), ['Find⌘F']);
  await click('.k-menu [data-k="m-find"]'); assert.ok(await js(`!document.querySelector('${F}').hidden && document.activeElement === document.querySelector('${F} input')`), 'Find in the menu opens it');
  console.log('FIND OK');
};
