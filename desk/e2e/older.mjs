// Steps for browser.mjs: a long chat scrolls back to its first message, in a real browser, on chats made up in the page. node desk/e2e/browser.mjs desk/e2e/older.mjs <folder> [port]
// The desk gives the end of a chat and, by row, the page before one: here as in desk/server.ts. Any server of the page will do (`PORT=… node serve.ts`).
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/', MOST = Number(process.env.MOST) || 1000;

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), PAGE = 200, say = (v, status = 200) => Promise.resolve({ ok: status < 300, status, json: async () => structuredClone(v) });
  let hidden = false; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  // One message, one answer and 38 steps in every 40 rows: the steps fold, so a page of the desk is a few lines on the screen.
  const words = 'Some words of an answer, long enough to take a line or two of the chat. ';
  // Those of the long chat (big) are as heavy as a real one's: some 2.5 KB each.
  const table = `\n\n| a | b |\n|---|---|\n${'| cart | 12 |\n'.repeat(12)}\n\`\`\`ts\n${'const total = order.lines.map((l) => l.price);\n'.repeat(20)}\`\`\`\n`;
  const row = (i, big) => ({ at: i + 1, item: i % 40 === 0 ? { type: 'user_message', messageId: `u${i}`, text: `Message ${i / 40}` } : i % 40 === 20 ? { type: 'assistant_message', messageId: `m${i}`, text: `Answer ${(i - 20) / 40}. ${words}${big ? words.repeat(12) + table : ''}` }
    : big && i % 4 === 3 ? { type: 'tool_call', callId: `c${i}`, name: 'Edit', status: 'completed', detail: { type: 'edit', filePath: `/work/shop/src/f${i}.ts`, oldString: 'const total = order.lines.length;\n'.repeat(30), newString: 'const total = order.lines.map((l) => l.price);\n'.repeat(40) } }
      : { type: 'tool_call', callId: `c${i}`, name: 'Bash', status: 'completed', detail: { type: 'shell', command: `step ${i}`, output: 'fine\n'.repeat(big ? 450 : 20) } } });
  const chats = { a1: { epoch: 'e', n: 2050 }, a2: { epoch: 'e', n: 9200, big: true } }, T = globalThis.__t = { chats, late: false, asked: 0, hide: (on) => { hidden = on; document.dispatchEvent(new Event('visibilitychange')); } };
  const rows = (from, to, big) => Array.from({ length: Math.max(0, to - from) }, (_, k) => row(from + k, big));
  const agents = Object.keys(chats).map((id, i) => ({ id, title: `Chat ${i + 1}`, project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000 * (i + 1), lead: '', subs: [], asks: [] }));
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }], agents });
    if (u.startsWith('/live/chat?')) {
      const q = new URLSearchParams(u.split('?')[1]), c = chats[q.get('id')], before = Number(q.get('before'));
      if (before) { T.asked++; const from = Math.max(0, before - 1 - PAGE); return T.late ? say({ error: 'Not now' }, 502) : say({ epoch: c.epoch, cwd: '/work/shop', entries: rows(from, before - 1, c.big), hasOlder: from > 0 }); }
      const v = `${c.epoch}-${c.n}`;
      return q.get('v') === v ? say(null, 204) : say({ v, epoch: c.epoch, cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: rows(Math.max(0, c.n - PAGE), c.n, c.big), hasOlder: c.n > PAGE, queue: { held: false, list: [] }, subs: [], usage: null });
    }
    if (u === '/live/git') { const b = o?.body ? JSON.parse(o.body) : {}; return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'files' ? ['a.ts'] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null }); }
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
  globalThis.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) __long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true });
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  let P = '.apane[data-thread="a1"]';
  const L = () => `document.querySelector('${P} .alog')`, has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const until = async (what, cond, ms = 10000) => { const end = Date.now() + ms; while (!await js(cond)) { if (Date.now() > end) assert.fail(`never: ${what}`); await nap(50); } };
  const still = async () => { let was; for (let same = 0; same < 4;) { const now = await js(`(() => { const l = ${L()}; return l.scrollTop + ' ' + l.scrollHeight; })()`); same = now === was ? same + 1 : 0; was = now; await nap(60); } };
  const said = () => js(`[...${L()}.querySelectorAll('.you')].map((e) => Number(/Message (\\d+)/.exec(e.textContent)?.[1] ?? -1))`);
  const upTo = (n) => Array.from({ length: Math.ceil(n / 40) }, (_, i) => i);
  const atEnd = () => js(`(() => { const l = ${L()}; return Math.round(l.scrollHeight - l.scrollTop - l.clientHeight); })()`);
  // The row in the middle of the view, and where it stands.
  const eye = () => js(`(() => { const l = ${L()}, b = l.getBoundingClientRect(), m = b.top + b.height / 2; const e = [...l.children].find((x) => x.getBoundingClientRect().bottom > m); globalThis.__eye = e; return e.getBoundingClientRect().top; })()`);
  const eyeNow = () => js(`__eye.isConnected ? __eye.getBoundingClientRect().top : 'gone'`);
  const wheel = async (dy) => { const [x, y] = await js(`(() => { const b = ${L()}.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`); await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy }); await nap(120); await still(); };
  const top = async () => { await js(`${L()}.scrollTop = 0`); await nap(30); await still(); };
  // Up with the wheel until nothing is above; the row that is read goes down with the wheel and never jumps.
  const wheelUp = async () => { let n = 0, jumps = []; for (; n < 400; n++) { const a = await eye(); await wheel(-600); const d = await eyeNow(); if (d === 'gone' || d - a < -2 || d - a > 602) jumps.push([n, d === 'gone' ? d : Math.round(d - a)]); if (await js(`${L()}.scrollTop === 0`) && !await has(`${P} .ph-older`)) break; } assert.deepEqual(jumps, [], 'the row being read never jumps'); return n; };

  await go(URL_); for (let i = 0; i < 40 && !await has('[data-thread="a1"]'); i++) await nap(250);
  const open = async (id) => { await click(`[data-thread="${id}"]`); P = `.apane[data-thread="${id}"]`; await until('the chat', `document.querySelectorAll('${P} .alog > *').length > 5`); await nap(300); await still(); };

  // Its last page folds into less than the pane holds: more comes by itself, so that there is something to scroll.
  const filled = async (when) => { const [view, all] = await js(`[${L()}.clientHeight, ${L()}.scrollHeight]`); assert.ok(all >= 2 * view, `${when}: a chat of ${all} in a pane of ${view} can be scrolled`); assert.ok(await atEnd() < 12, `${when}: and stands at its end`); assert.equal((await said()).at(-1), 51, when); };
  await open('a1'); await filled('opened'); const few = await js(`${L()}.children.length`);
  await open('a2'); await open('a1'); await filled('opened again, with nothing new said');

  // A page that does not come: it says so, and nothing moves. The button is there to ask again.
  await js('__t.late = true'); await top(); const first = await said();
  await until('the refusal', `document.querySelector('${P}').textContent.includes('Older messages did not arrive')`); assert.deepEqual(await said(), first);
  { const b = await js(`(() => { const r = document.querySelector('${P}').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`); await shot('older-button', b); }
  await js('__t.late = false'); { const a = await eye(); await click(`${P} .ph-older`); await still(); const d = await eyeNow(); assert.ok(Math.abs(d - a) <= 2, `pressed: what is read stays (${d - a})`); }
  assert.ok((await said()).length > first.length, 'and the page came');

  // A group of steps cut in two by a page's edge, opened: the older half joins it, and it stays open.
  await js(`(() => { __t.late = true; const g = ${L()}.querySelector(':scope > .grp'); globalThis.__g = g; g.scrollIntoView({ block: 'center' }); })()`); await still();
  const steps = () => js(`[__g.isConnected, __g.open, __g.children.length - 1, __g.querySelector('summary').textContent]`);
  await js(`__g.querySelector('summary').click()`); await nap(200); const cut = await steps(); assert.ok(cut[1] && cut[2] < 19, `an opened half: ${cut}`);
  await js('__t.late = false'); await js(`${L()}.scrollTop = 60`); await still(); await top(); assert.deepEqual(await steps(), [true, true, 19, 'Run 19']);

  // To the first message, with the wheel.
  const turns = await wheelUp(); assert.deepEqual(await said(), upTo(2050), 'every message, once, in order');
  assert.ok(await js(`${L()}.firstElementChild.textContent.includes('Message 0')`), 'the first one on top, and no button over it');
  await shot('older-first');

  // Something new is said meanwhile: what is read stays, and nothing goes out at the top.
  { const a = await eye(); await js('__t.chats.a1.n = 2090'); await until('the new message', `${L()}.textContent.includes('Message 52')`); await still(); assert.ok(Math.abs(await eyeNow() - a) <= 2); assert.deepEqual(await said(), upTo(2090)); }
  // Find has all of it.
  await js(`document.querySelector('${P} textarea').focus()`); for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: 4 }); await nap(250);
  await send('Input.insertText', { text: 'Message 7' }); await nap(400); assert.equal(await js(`document.querySelector('${P} .cfind [data-k="find-count"]').textContent`), '1/1'); await click(`${P} .cfind [data-k="find-close"]`);

  // Back at the end it is a short chat again.
  await js(`${L()}.scrollTop = 200`); await still(); await click(`${P} [data-k="latest"]`); await js('__t.chats.a1.n = 2091'); await nap(1500); await still();
  assert.ok(await atEnd() < 12); assert.ok(await js(`${L()}.children.length`) <= few + 4, 'few rows again');

  // More is said behind a hidden window than one read of the chat holds: no hole.
  await js('__t.hide(true); __t.chats.a1.n = 2441'); await nap(1500); assert.ok(!(await said()).includes(61), 'a hidden window reads nothing'); await js('__t.hide(false)');
  await until('the newest message', `${L()}.textContent.includes('Message 61')`); await still(); assert.ok(await atEnd() < 12);
  await wheelUp(); assert.deepEqual(await said(), upTo(2441), 'no hole and nothing twice');

  // The chat is written anew (a rewind): only what it has now.
  await js(`${L()}.scrollTop = 200`); await still(); await click(`${P} [data-k="latest"]`); await js(`Object.assign(__t.chats.a1, { epoch: 'f', n: 420 })`); await until('the chat anew', `!${L()}.textContent.includes('Message 61')`); await still();
  await wheelUp(); assert.deepEqual(await said(), upTo(420));

  // The longest chat there is here, all the way up, and something new while all of it is on the page.
  await open('a2'); await js('__long.length = 0'); const t = Date.now(); let pages = 0; for (; pages < 100 && await has(`${P} .ph-older`); pages++) { await js(`${L()}.scrollTop = 0`); await nap(40); await until('the page', `${L()}.scrollTop > 0 || !document.querySelector('${P} .ph-older')`); }
  const took = Date.now() - t, up = await js('Math.max(0, ...__long)'); assert.deepEqual(await said(), upTo(9200));
  await js('__long.length = 0; __t.chats.a2.n = 9241'); await until('the new message', `${L()}.textContent.includes('Message 230')`); await still(); const more = await js('Math.max(0, ...__long)');
  console.log(`a1: ${turns + 1} turns of the wheel; a2: 9200 rows in ${pages} moves, ${took} ms, still for ${up} ms at most; a new message with all of it there: ${more} ms`);
  assert.ok(up <= MOST && more <= MOST, 'the page never stands still');
  console.log('OLDER OK');
};
