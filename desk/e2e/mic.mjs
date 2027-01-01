// Steps for browser.mjs: the microphone of a chat bar with the Bakery's own engine, whose speech model is not here yet. On the desk and on a phone: the one question, both answers, how far it is, no network, the next press, and then it listens, without a page load.
// The desk is made up in the page. Any server of the page will do (`PORT=48674 node serve.ts`).   PAGE=48674 node desk/e2e/browser.mjs desk/e2e/mic.mjs <folder> [port]
import assert from 'node:assert/strict';
import { way } from './phone-ways.mjs';

const inPage = () => {
  const real = globalThis.fetch, say = async (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } }), t0 = Date.now(), all = { mic: true, mb: 482 };
  const W = globalThis.world = { can: { ...all, need: 'ask' }, posts: [], heard: 0, next: { ...all, need: 'coming', of: 0 } };
  globalThis.EventSource = class { addEventListener() {} close() {} };
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => { W.heard++; return { getTracks: () => [] }; } } });
  globalThis.MediaRecorder = class { start() {} stop() {} };
  globalThis.fetch = (u, o) => {
    u = String(u); if (!u.startsWith('/live/') || u === '/live/mac') return real(u, o);
    if (u === '/live/can') return say(W.can);
    if (u === '/live/dictate') { W.posts.push(JSON.parse(o.body)); W.can = W.next; return say({ ok: true, data: W.can }); }
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }],
      agents: [{ id: 'd1', title: 'Price list', project: 'shop', machine: 'laptop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }] });
    if (u.startsWith('/live/chat?')) return say({ v: '1', epoch: 'e', cwd: '/work/shop', working: false, mode: 'default', model: 'm', effort: '', features: [], asks: [], subs: [], hasOlder: false, wait: '', wrote: '', entries: [{ at: 1, item: { type: 'user_message', messageId: 'u1', text: 'Suggest a price for a plain croissant.' } }, { at: 2, item: { type: 'assistant_message', messageId: 'a1', text: 'A plain croissant: CHF 2.20.' } }] });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]); if (u === '/live/notes') return say({ text: '' });
    return say({ ok: true, data: [] });
  };
};

export default async ({ go, js, shot, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const B = `http://127.0.0.1:${process.env.PAGE || 48674}/`, MIC = '.comp.live [data-k=mic]', all = { mic: true, mb: 482 };
  const until = async (what, e, n = 80) => { for (let i = 0; i < n; i++) { const v = await js(e); if (v) return v; await nap(100); } await shot('mic-stuck'); assert.fail(`waited for ${what}`); };
  const press = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`), world = (o) => js(`Object.assign(world, ${JSON.stringify(o)}), 1`), posts = () => js('world.posts.length'), ask = `document.querySelector('.k-menu [data-k=mic-get]')`;
  const words = () => js(`document.querySelector('.k-menu:not([hidden])')?.innerText ?? ''`), mic = () => js(`(() => { const m = document.querySelector('${MIC}'); return m.className + '|' + m.getAttribute('aria-label'); })()`);
  for (const phone of [false, true]) {
    const on = phone ? 'phone' : 'desk';
    await send('Emulation.setDeviceMetricsOverride', phone ? { width: 390, height: 760, deviceScaleFactor: 2, mobile: true } : { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false }); await send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: 5 });
    await go(phone ? `${B}phone.html` : B);
    if (phone) { await until('the phone', `!!document.querySelector('.ph-hd')`); await js(way('[data-chat=d1]')); } else { await until('the chat', `!!document.querySelector('[data-thread="d1"]')`); await press('[data-thread="d1"]'); }
    await until('the microphone', `document.querySelector('${MIC}:not([hidden])') && !!document.querySelector('.alog .it')`); await js('globalThis.same = true');
    await press(MIC); await until('the question', `!!${ask}`); await nap(300); await shot(`mic-${on}`);
    assert.match(await words(), /^Dictation needs a speech model\. 482 MB, only once\.\s+Get it\s+Not now$/); assert.ok(await js(`(() => { const r = document.querySelector('.k-menu.big').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()`), 'all of it is on the screen');
    await press('[data-k=mic-no]'); assert.equal(await js(`!!${ask}`), false); assert.equal(await posts(), 0, 'Not now fetches nothing'); assert.equal(await js('world.heard'), 0);
    await press(MIC); await until('the question again', `!!${ask}`); await press('[data-k=mic-get]'); await until('the yes', 'world.posts.length === 1'); assert.deepEqual(await js('world.posts[0]'), { get: true });
    await until('that it comes', `document.querySelector('${MIC}').classList.contains('wait')`); assert.equal(await mic(), 'cb-i wait|Getting the speech model: 0%');
    await world({ can: { ...all, need: 'coming', of: 0.4 } }); await press(MIC); await until('how far', `document.querySelector('.k-menu .k-bar')?.style.getPropertyValue('--of') === '0.4'`); await nap(200); await shot(`mic-${on}-coming`); assert.equal((await words()).trim(), 'Getting the speech model: 40%'); assert.equal(await posts(), 1);
    await world({ can: { ...all, need: 'failed', text: 'No internet. Check your connection.' } }); await until('the plain sentence', `document.querySelector('.comp.live').innerText.includes('No internet. Check your connection.')`); assert.equal(await js(`!!document.querySelector('.k-menu .k-bar')`), false); await shot(`mic-${on}-no-network`);
    await press(MIC); await until('the next try', 'world.posts.length === 2'); assert.equal(await js(`!!${ask}`), false, 'asked once'); await until('no old sentence', `!document.querySelector('.comp.live').innerText.includes('No internet')`);
    await world({ can: all }); await until('the microphone is ready', `document.querySelector('${MIC}').getAttribute('aria-label') === 'Dictate'`);
    await press(MIC); await until('it listens', `document.querySelector('${MIC}').classList.contains('rec')`); assert.equal(await js('world.heard'), 1); assert.equal(await js('same'), true, 'no page load'); console.log(`${on} OK`);
  }
  console.log('MIC OK');
};
