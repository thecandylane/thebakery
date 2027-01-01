// Steps for browser.mjs: the phone's chat bar is one line and the same buttons in every chat, at 320 to 430 px and with larger text, on a desk made up in the page.
// Compact is behind the ring and the effort in the model's menu; with the keyboard up the bar is one row with the message, and a long message never leaves the screen.
// node desk/e2e/browser.mjs desk/e2e/phone-bar.mjs <folder> [port]. Any server of the page will do (`PORT=47913 node serve.ts`; DESK=<address> for another).
// PART=typing node … does only the menus and the typing, PART=bars only the rest: the two can run side by side (each with its own port).
// It pictures a contact sheet (phone-bar.png): each state at 390 px, and the fullest state at each width. And the whole screen: compacting, after it, the two menus, and typing.
import assert from 'node:assert/strict';
import { way } from './phone-ways.mjs';
const URL_ = new URL('/phone.html', process.env.DESK || 'http://127.0.0.1:47913/').href;
const WIDTHS = [320, 360, 375, 390, 430];
// name, and what the made-up desk says. working: a turn runs. full: the ring is red. typed: words in the box.
const STATES = [
  ['idle', {}], ['typing', { typed: true }], ['working', { working: true }], ['working, typing', { working: true, typed: true }],
  ['compacting', { working: true, compacting: true }], ['compacted', { compacted: true }], ['red ring', { full: true }], ['after this turn', { working: true, full: true, queue: '/compact' }],
  ['cannot compact', { full: true, cannot: true }], ['long model name', { long: true }], ['recording', { record: true }], ['waiting queue', { working: true, queue: 'then run the tests' }],
  ['fullest', { working: true, typed: true, full: true, long: true }],
];

const BIG = ['idle', 'working', 'working, typing', 'long model name', 'fullest'];   // these with larger text too

const inPage = () => {
  try { localStorage.clear(); } catch {}   // no words left over from the state before
  const real = globalThis.fetch, say = async (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } });
  const S = () => { try { return JSON.parse(sessionStorage.getItem('bar') || '{}'); } catch { return {}; } };
  globalThis.EventSource = class { addEventListener() {} close() {} };
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [] }) } });
  globalThis.MediaRecorder = class { start() {} stop() {} };
  // a larger text on the phone: every word of the bar half again as big
  addEventListener('DOMContentLoaded', () => { if (!S().big) return; const s = document.createElement('style'); s.textContent = '#phone .apane .comp.live .crow, #phone .apane .comp.live .crow * { font-size: 22px !important; line-height: 26px !important }'; document.head.append(s); });
  globalThis.fetch = (u, o) => {
    u = String(u); if (!u.startsWith('/live/')) return real(u, o);
    const s = S(), runtime = s.cannot ? 'grok' : 'claude', model = s.long ? 'very-long' : 'sonnet';
    const agent = { id: 'c1', title: 'Price list', project: 'shop', machine: 'laptop', cwd: '/work/shop', runtime, model, working: !!s.working, asks: [], made: Date.now() - 60000, subs: [] };
    const entries = [{ at: 1, item: { type: 'user_message', messageId: 'u1', text: 'Suggest a price for a plain croissant.' } }, { at: 2, item: { type: 'assistant_message', messageId: 'a1', text: 'A plain croissant: CHF 2.20.' } }, ...(s.compacting || s.compacted ? [{ at: 3, item: { type: 'compaction', status: 'loading' } }] : []), ...(s.compacted ? [{ at: 4, item: { type: 'compaction', status: 'completed', preTokens: 182000, postTokens: 7000 } }] : [])];
    if (o?.method === 'POST' && u !== '/live/upload') (globalThis.posts ??= []).push([u, JSON.parse(o.body || '{}')]);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }], agents: [agent] });
    if (u.startsWith('/live/chat?')) return say({ v: '1', epoch: 'e', cwd: '/work/shop', working: !!s.working, mode: 'auto', model, effort: 'high', features: [], usage: { in: 1, out: 1, ctx: s.full ? 190000 : 39000, max: s.cannot ? 200000 : 1000000 }, price: { line: '$12.48', tip: '' }, compact: !s.cannot, ...(s.cannot ? {} : { compactAt: 200000 }), queue: s.queue ? { list: [{ id: 'q1', text: s.queue }] } : undefined, asks: [], entries });
    if (u.startsWith('/live/kinds')) return say([{ runtime, label: 'Claude', modes: ['default', 'auto'], models: [model, 'other'], names: { sonnet: 'Sonnet 5.6', other: 'Opus 5.6', auto: 'Auto', 'very-long': 'GPT-5.6 Codex Max Preview 1M' }, efforts: { [model]: { list: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['max', 'Max']], now: 'medium' } } }]);
    if (u.startsWith('/live/compactat?')) return say({ list: [{ level: 0, name: 'Normal', at: 300000 }, { level: 1, name: 'Higher', at: 500000 }, { level: 2, name: 'Highest', at: 800000 }], level: 0, runs: 300000, later: false });
    if (u === '/live/can') return say({ mic: true });
    if (u === '/live/push') return say({ ok: true, data: { key: '', on: false } });
    return say({ ok: true, data: [] });
  };
};

// What is wrong with the bar as it stands; [] when it is one line with everything in the box.
const measure = () => {
  const box = document.querySelector('.comp.live'), row = box?.querySelector('.crow'), out = [];
  if (!row) return { out: ['no bar'] };
  const items = [...row.children].filter((e) => !e.classList.contains('grow') && e.checkVisibility() && e.getBoundingClientRect().width > 1);
  const b = box.getBoundingClientRect(), at = items.map((e) => [e.dataset.k, e.getBoundingClientRect(), e]), buttons = at.filter(([, , e]) => e.tagName === 'BUTTON');
  const tops = buttons.map(([, r]) => Math.round(r.top));
  if (Math.max(...tops) - Math.min(...tops) > 1) out.push(`${new Set(tops).size} lines: ${buttons.map(([k, r]) => `${k}@${Math.round(r.top)}`).join(' ')}`);
  for (const [k, r, e] of at) {
    if (r.left < b.left - 0.5 || r.right > b.right + 0.5) out.push(`${k} is outside the box`);
    if (e.tagName === 'BUTTON' && r.height < 39.5) out.push(`${k} is ${Math.round(r.height)} high`);
    if (e.tagName === 'BUTTON' && r.width < 39.5) out.push(`${k} is ${Math.round(r.width)} wide`);
    if (e.tagName === 'BUTTON' && k !== 'model' && e.scrollWidth > e.clientWidth + 1) out.push(`${k} is cut off`);
    if (!e.getAttribute('aria-label') && !e.textContent.trim()) out.push(`${k} has no name`);
  }
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
  const keys = at.map(([k]) => k), last = at.reduce((x, y) => (y[1].right > x[1].right ? y : x), at[0])?.[0];
  if (last !== 'send' && last !== 'stop') out.push(`${last} stands at the right end`);
  return { out, shown: keys.join(' ') };
};

export default async ({ go, js, shot, nap, send }) => {
  const size = (width) => send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 2, mobile: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const wait = async (sel) => { for (let i = 0; i < 100 && !await js(`!!document.querySelector(${JSON.stringify(sel)})`); i++) await nap(100); };
  const bad = [], cuts = [], seen = {};
  // A chat in this state, open and at rest: without the fixed waits of go(), as there are many.
  const enter = async (state) => {
    await size(390); await js(`sessionStorage.setItem('bar', ${JSON.stringify(JSON.stringify(state))}); globalThis.stale = true`); await send('Page.navigate', { url: URL_ });
    for (let i = 0; i < 40 && await js('!!globalThis.stale'); i++) await nap(50);
    await wait('.ph-hd'); if (!await js(`!!document.querySelector('[data-thread=c1]')`)) await js(way('[data-chat=c1]')); await wait('.comp.live [data-k=mic]:not([hidden])'); await wait('.alog .it'); await nap(500);
  };
  const cut = async (label, width) => {
    const r = await js(`(() => { const r = document.querySelector('.comp.live').getBoundingClientRect(); return { x: 0, y: r.top + scrollY - 2, width: innerWidth, height: r.height + 4 }; })()`);
    cuts.push({ label, width, data: (await send('Page.captureScreenshot', { format: 'png', clip: { scale: 1, ...r } })).data });
  };
  await size(390); await go(URL_);
  const PART = process.env.PART;
  if (PART !== 'typing') for (const big of [false, true]) for (const [name, state] of STATES) {
    if (big && !BIG.includes(name)) continue;
    await enter({ ...state, big });
    if (state.typed) await js(`(() => { const t = document.querySelector('.comp.live textarea'); t.value = 'and then'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    if (state.record) await js(`document.querySelector('.comp.live [data-k=mic]').click()`);
    await nap(400);
    for (const width of WIDTHS) {
      await size(width); await nap(120);
      const got = await js(`(${measure})()`), where = `${name}${big ? ', large text' : ''} at ${width}`;
      for (const why of got.out) bad.push(`${where}: ${why}`);
      const want = `attach model ctx-menu ${state.working ? (state.typed ? 'stop send' : 'mic stop') : 'mic send'}`;
      if (got.shown !== want) bad.push(`${where}: ${got.shown}, not ${want}`);
      seen[where] = got;
      const whole = { compacting: 'phone-compacting', compacted: 'phone-compacted' }[name];
      if (!big && width === 390 && whole) await shot(whole);
      if (!big && width === 390 && name !== 'fullest') await cut(name, width);
      if (!big && name === 'fullest') await cut(`fullest, ${width}`, width);
      if (big && name === 'fullest' && width === 320) await cut('fullest, large text, 320', width);
    }
  }
  // Behind the ring and behind the model.
  if (PART !== 'bars') {
  const open = async (state, k) => { await enter(state); if (k) { await js(`document.querySelector('.comp.live [data-k=${k}]').click()`); await nap(400); } };
  const row = () => js(`(() => { const b = document.querySelector('[data-k=m-compact]'); return b && [b.disabled, b.querySelector('.k-nt')?.textContent ?? '']; })()`);
  await open({}, 'ctx-menu'); assert.deepEqual(await row(), [false, ''], 'a chat whose ring is not red has Compact too'); await shot('phone-ring');
  await js(`document.querySelector('[data-k=m-compact]').click()`); await nap(300); assert.ok((await js('globalThis.posts')).some(([u, b]) => u === '/live/compact' && b.id === 'c1'), 'and it is sent');
  await open({}, 'ctx-menu'); await js(`document.querySelector('[data-k=m-compact-at]').click()`); await nap(600);
  assert.deepEqual(await js(`[...document.querySelectorAll('[data-k^=m-at-]')].map((b) => [b.textContent.replace(/\\s+/g, ''), b.getAttribute('aria-checked')])`), [['Normal300,000', 'true'], ['Higher500,000', 'false'], ['Highest800,000', 'false']]); await shot('phone-compact-at');
  await js(`document.querySelector('[data-k=m-at-1]').click()`); await nap(300); assert.ok((await js('globalThis.posts')).some(([u, b]) => u === '/live/set' && b.id === 'c1' && b.compactAt === 500000), 'the choice is sent');
  await open({ cannot: true }, 'ctx-menu'); assert.equal(await js(`document.querySelector('[data-k=m-compact-at]')`), null, 'not offered where the Bakery does not set the number'); assert.deepEqual(await row(), [true, 'not with Claude']);
  await open({ working: true, queue: '/compact' }, 'ctx-menu'); assert.deepEqual(await row(), [true, 'after this turn']);
  await open({}, 'model'); await shot('phone-model');
  assert.deepEqual(await js(`(() => { const s = document.querySelector('[data-k=effort-slide]'); return [s.value, s.max, s.getAttribute('aria-valuetext')]; })()`), ['2', '3', 'High']);
  await js(`(() => { const s = document.querySelector('[data-k=effort-slide]'); s.value = '3'; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); })()`); await nap(300);
  assert.deepEqual((await js('globalThis.posts')).filter(([u]) => u === '/live/set'), [['/live/set', { effort: 'max', id: 'c1' }]]);
  // With the keyboard up (here: a screen of 430 px, which is what an iPhone leaves), and with and without what lets a field grow by itself.
  const LONG = Array.from({ length: 40 }, (_, i) => `line ${i + 1} of a long message that also wraps`).join('\n');
  for (const old of [false, true]) for (const working of [false, true]) {
    if (old) await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const real = CSS.supports.bind(CSS); CSS.supports = (...a) => a[0] !== 'field-sizing' && real(...a); addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '* { field-sizing: fixed !important }'; document.head.append(s); }); }` });
    await open({ working }); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 430, deviceScaleFactor: 2, mobile: true });
    await js(`document.querySelector('.comp.live textarea').focus()`); await nap(300);
    const at = () => js(`(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), t = document.querySelector('.comp.live textarea'), c = r('.comp.live'); return { bar: Math.round(c.height), log: Math.round(r('.alog').height), below: Math.round(innerHeight - c.bottom), end: (() => { const l = document.querySelector('.alog'); return Math.round(l.scrollHeight - l.clientHeight - l.scrollTop); })(), hidden: Math.round(t.scrollHeight - t.clientHeight - t.scrollTop), shown: [...document.querySelectorAll('.comp.live .crow > button')].filter((e) => e.checkVisibility()).map((e) => e.dataset.k).join(' ') }; })()`);
    const where = `${old ? 'old' : 'new'} Safari${working ? ', working' : ''}`, empty = await at();
    assert.equal(empty.shown, working ? 'attach mic stop' : 'attach mic send', where); assert.ok(empty.bar <= 56 && empty.log >= 290, `${where}: ${JSON.stringify(empty)}`);
    await send('Input.insertText', { text: LONG }); await nap(400);
    const full = await at();
    assert.equal(full.shown, 'attach send', where); assert.ok(full.below >= 0 && full.hidden <= 12 && full.end <= 2 && full.log >= 160, `${where}, long: ${JSON.stringify(full)}`);
    if (!old) await shot(working ? 'phone-typing-working' : 'phone-typing');
    await js(`(() => { const t = document.querySelector('.comp.live textarea'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); })()`); await nap(200);
    assert.equal((await at()).bar, empty.bar, `${where}: small again when the words are gone`);
  }
  }
  if (PART === 'typing') return;
  // The sheet: one bar under the other, at half the pixels they were taken with.
  await size(900); await go('about:blank');
  await js(`document.body.style.cssText = 'margin:0;background:#888;font:14px system-ui;display:grid;grid-template-columns:450px 450px;align-items:start'; document.body.innerHTML = ${JSON.stringify(cuts.map((c) => `<figure style="margin:8px;padding:0"><figcaption style="background:#ff5;padding:2px 6px;width:max-content">${c.label}</figcaption><img style="width:${c.width}px;display:block" src="data:image/png;base64,${c.data}"></figure>`).join(''))}`);
  await nap(800);
  const height = await js('Math.ceil(document.body.scrollHeight)');
  await send('Emulation.setDeviceMetricsOverride', { width: 900, height, deviceScaleFactor: 1, mobile: false }); await nap(500);
  await shot('phone-bar');
  console.log(`${Object.keys(seen).length} bars measured`);
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length} faults`);
};
