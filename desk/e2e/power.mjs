// Steps for browser.mjs: low power. A desk made up in the page with one chat open and nobody touching it, 30 seconds with low power off and 30 with it on:
// the browser's processor time of each (all its processes), and while it is on no frame is drawn, no timer under a second fires, and the idle chat is
// asked for less often than each second. Then a message sent is read at once, and Auto follows the plug. node desk/e2e/browser.mjs desk/e2e/power.mjs <folder> [port]
// OFF=1 measures only the 30 seconds with low power off (for a build without it). Any server of the page will do (`PORT=… node serve.ts`).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/', PORT = process.argv[4] ?? '47990', SPAN = 30000;

// in every frame: what fires while low power is on, by the first words of its function
const inPage = () => {
  const P = (globalThis.__power = { raf: {}, fast: {} });
  const on = () => { try { return !!top.__quiet; } catch { return false; } };
  const tag = (f) => String(f).replace(/\s+/g, ' ').slice(0, 90), add = (m, f) => { const k = tag(f); m[k] = (m[k] ?? 0) + 1; };
  const R = globalThis.requestAnimationFrame, T = globalThis.setTimeout, I = globalThis.setInterval;
  globalThis.requestAnimationFrame = (f) => R.call(globalThis, (t) => { if (on()) add(P.raf, f); f(t); });
  globalThis.setTimeout = (f, ms, ...a) => T.call(globalThis, typeof f === 'function' ? (...x) => { if (on() && !((ms ?? 0) >= 1000)) add(P.fast, f); f(...x); } : f, ms, ...a);
  globalThis.setInterval = (f, ms, ...a) => I.call(globalThis, typeof f === 'function' ? (...x) => { if (on() && !((ms ?? 0) >= 1000)) add(P.fast, f); f(...x); } : f, ms, ...a);
  if (window !== top) return;
  const real = globalThis.fetch, t0 = Date.now(), say = (v, status = 200) => Promise.resolve({ ok: true, status, json: async () => v });
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }];
  const agents = [{ id: 'd1', title: 'Cart fix', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }];
  globalThis.__chats = []; globalThis.__battery = false;
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects, agents });
    if (u === '/live/power') return say({ battery: __battery, low: false });
    if (u.startsWith('/live/chat?')) {
      __chats.push(Date.now());
      return u.includes('&v=d1') ? say(null, 204) : say({ v: 'd1', epoch: 'e', cwd: '/work/shop', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: 'Ready.' } }] });
    }
    if (u === '/live/git') return say({ ok: true, data: JSON.parse(o?.body ?? '{}').op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : [] });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

// The processor time of this browser, all its processes, in seconds: ps by the port it was started with.
const secs = (s) => s.split(':').reduce((n, p) => n * 60 + Number(p), 0);
const cpu = () => {
  const rows = execFileSync('ps', ['-xo', 'pid=,ppid=,time=,command='], { encoding: 'utf8' }).split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(l)).filter(Boolean)
    .map((m) => ({ pid: +m[1], ppid: +m[2], t: secs(m[3]), cmd: m[4] }));
  const main = rows.find((r) => r.cmd.includes(`--remote-debugging-port=${PORT}`) && !r.cmd.includes('--type='));
  assert.ok(main, 'the browser is found');
  const ids = new Set([main.pid]);
  for (let grew = true; grew;) { grew = false; for (const r of rows) if (!ids.has(r.pid) && ids.has(r.ppid)) { ids.add(r.pid); grew = true; } }
  return rows.filter((r) => ids.has(r.pid)).reduce((n, r) => n + r.t, 0);
};

export default async ({ go, js, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const wait = async (sel) => { for (let i = 0; i < 40 && !await has(sel); i++) await nap(250); assert.ok(await has(sel), `${sel} is there`); };
  const low = () => js(`document.documentElement.classList.contains('low-power')`);
  const quiet = async () => {   // nobody touches it for SPAN: the browser's time, and how often the chat was asked for
    await js(`window.__quiet = true; __chats.length = 0; for (const w of [window, ...[...document.querySelectorAll('iframe')].map((f) => { try { return f.contentWindow; } catch { return null; } })]) if (w?.__power) { w.__power.raf = {}; w.__power.fast = {}; }`);
    const c0 = cpu(); await nap(SPAN); const c1 = cpu();
    const fired = await js(`(() => { const all = { raf: {}, fast: {} }; for (const w of [window, ...[...document.querySelectorAll('iframe')].map((f) => { try { return f.contentWindow; } catch { return null; } })]) for (const k of ['raf', 'fast']) for (const [f, n] of Object.entries(w?.__power?.[k] ?? {})) all[k][f] = (all[k][f] ?? 0) + n; window.__quiet = false; return all; })()`);
    return { pct: Math.round(((c1 - c0) / (SPAN / 1000)) * 1000) / 10, chats: await js(`__chats.length`), fired };
  };
  await go(URL_); await wait('[data-thread="d1"]');
  await click('[data-thread="d1"]'); await wait('.apane[data-thread="d1"] textarea');
  await nap(3000);
  const off = await quiet();
  console.log(`low power off: ${off.pct}% of a core over ${SPAN / 1000} s, the chat asked for ${off.chats} times`);
  if (process.env.OFF) { console.log('POWER OFF MEASURED'); return; }

  // On, from the control center: the bar shows its mark
  assert.equal(await low(), false, 'Auto on AC: off');
  await click('#tray [data-tray="clock"]'); await wait('#center [data-k="power-on"]'); await click('#center [data-k="power-on"]'); await click('#tray [data-tray="clock"]');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 3, y: 300, button: 'none' });   // on the clock it would be told what that is, each time the clock is drawn
  assert.equal(await low(), true, 'On turns it on'); await wait('#tray [data-k="power-mark"]');
  assert.equal(await js(`[...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).backdropFilter !== 'none').length`), 0, 'no blur anywhere');
  await nap(3000);
  const on = await quiet();
  console.log(`low power on: ${on.pct}% of a core over ${SPAN / 1000} s, the chat asked for ${on.chats} times`);
  assert.deepEqual(on.fired.raf, {}, 'no frame is drawn while it is on and nobody touches it');
  assert.deepEqual(on.fired.fast, {}, 'no timer under a second fires while it is on and nobody touches it');
  assert.ok(on.chats <= SPAN / 5000 + 1, `the idle chat is asked for every 5 seconds: ${on.chats} times`);
  assert.ok(off.chats >= SPAN / 1000 - 3, `and each second with it off: ${off.chats} times`);

  // what the owner does is not slower: a message sent is read at once, and then each second
  await js(`(() => { const t = document.querySelector('.apane[data-thread="d1"] textarea'); t.focus(); t.value = 'Go on'; t.dispatchEvent(new Event('input', { bubbles: true })); __chats.length = 0; window.__sentAt = Date.now(); })()`);
  await click('.apane[data-thread="d1"] [data-k="send"]');
  await nap(3300);
  const after = await js(`__chats.map((t) => t - __sentAt)`);
  assert.ok(after.length >= 3 && after[0] < 1500, `read at once after a send, then each second: ${after.join(' ')} ms`);

  // Auto follows the plug at once
  await click('#tray [data-tray="clock"]'); await click('#center [data-k="power-auto"]'); await click('#tray [data-tray="clock"]');
  assert.equal(await low(), false, 'Auto on AC: off');
  await js(`__battery = true; document.dispatchEvent(new Event('desk-power'))`); await nap(300);
  assert.equal(await low(), true, 'Auto on battery: on, at once'); await wait('#tray [data-k="power-mark"]');
  await js(`__battery = false; document.dispatchEvent(new Event('desk-power'))`); await nap(300);
  assert.equal(await low(), false, 'and off again when the plug goes in');
  assert.equal(await has('#tray [data-k="power-mark"]'), false, 'with its mark');

  // with it off too: one window over the whole desk in the paper look, the owner on it, and the sea draws nothing
  const seaFrames = async (ms) => { await js(`window.__quiet = true; __power.raf = {}`); await nap(ms); return js(`(() => { window.__quiet = false; return Object.entries(__power.raf).filter(([f]) => f.startsWith('function frame(')).reduce((n, [, k]) => n + k, 0); })()`); };
  const full = () => js(`document.querySelector('.win[data-id="space"] .bar').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`);
  await click('#tray [data-tray="clock"]'); await click('#center [data-k="glass"]'); await click('#tray [data-tray="clock"]');
  assert.equal(await js(`document.documentElement.dataset.win`), 'paper');
  const why = async () => JSON.stringify(await js(`({ raf: __power.raf, cls: document.documentElement.className, win: (() => { const b = document.querySelector('.win[data-id="space"]').getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })(), desk: [innerWidth, innerHeight] })`)).slice(0, 900);
  { const n = await seaFrames(2000); assert.ok(n > 8, `the sea moves: ${n} frames; ${await why()}`); }
  await js(`document.querySelector('[data-k="fold"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`); await click('[data-k="m-fold-bar"]'); await full(); await nap(500);   // the sidebar folded into the bar: the window is all there is
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 960, y: 600, button: 'none' }); await nap(1500);
  const hid = await seaFrames(3000);
  assert.ok(hid <= 2, `no frame for a sea that is not seen: ${hid}`);
  await full(); await nap(1000);
  { const n = await seaFrames(2000); assert.ok(n > 8, `and it moves again when it is seen: ${n} frames; ${await why()}`); }
  await click('#tray [data-tray="clock"]'); await click('#center [data-k="glass"]'); await click('#tray [data-tray="clock"]');
  console.log(`POWER OK: ${off.pct}% of a core off, ${on.pct}% on`);
};
