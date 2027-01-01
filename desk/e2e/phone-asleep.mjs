// Steps for browser.mjs: the phone's own page comes from a MacBook that falls asleep, wakes for a moment, and comes back. The desk is made up in the page. Pictured in each state.
// PORT=47913 node serve.ts, then: node desk/e2e/browser.mjs desk/e2e/phone-asleep.mjs <folder> [port]. About three minutes: the waits are the phone's own.
import assert from 'node:assert/strict';
import { ALL } from './phone-ways.mjs';
const URL_ = new URL('/phone.html', process.env.DESK || 'http://127.0.0.1:47913/').href;

const inPage = () => {
  const real = globalThis.fetch, say = async (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } });
  const fake = globalThis.fake = { down: false, hang: sessionStorage.getItem('fake.hang') === '1' };
  const made = Date.now() - 3600000, agent = (id, title, working) => ({ id, title, project: 'shop', machine: 'laptop', cwd: '/w/shop', runtime: 'claude', model: 'opus', working, made, asks: [] });
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (!u.startsWith('/live/')) return real(u, o);
    if (fake.hang) return new Promise(() => {});
    if (fake.down) return Promise.reject(new TypeError('Failed to fetch'));
    if (u.startsWith('/live/state')) return say({ v: 'v1', pid: 1, load: 0, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/w/shop', color: 'yellow', machine: 'laptop' }], agents: [agent('till', 'Fix the till', true), agent('post', 'Publish the package', true), agent('digest', 'Weekly digest', false)] });
    if (u.startsWith('/live/chat?')) return say({ v: '1', epoch: 'e', cwd: '/w/shop', working: !u.includes('digest'), asks: [], mode: 'ask', model: 'opus', effort: '', features: [], usage: null, entries: [{ at: 1, item: { type: 'user_message', messageId: 'u', text: 'The till drops the last item.' } }, { at: 2, item: { type: 'assistant_message', messageId: 'm', text: 'I found it. The loop stops one short.' } }] });
    return say({ ok: true, data: [] });
  };
};

export default async ({ go, js, shot, nap, send }) => {
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const text = () => js(`document.querySelector('#phone').innerText`), has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const wait = async (what, f, s = 40) => { for (let i = 0; i < s * 4; i++) { if (await f()) return; await nap(250); } await shot('asleep-missing'); assert.fail(`waited for ${what}: ${await text()}`); };
  const tap = async (sel) => { await wait(sel, () => has(sel)); await js(`document.querySelector(${JSON.stringify(sel)}).click()`); await nap(700); };
  const sub = (id) => js(`document.querySelector('[data-chat="${id}"] small')?.textContent ?? ''`), working = () => js(`[...document.querySelectorAll('.ph-card.working [data-chat]')].map((e) => e.dataset.chat).sort().join()`);
  // ---- awake
  await go(URL_); await js(ALL); await wait('the chats', async () => await working() === 'post,till'); await shot('asleep-1-list-live');
  await tap('[data-chat="till"]'); await wait('its messages', async () => (await text()).includes('one short')); await shot('asleep-2-chat-live'); await tap('[data-k="back"]');
  // ---- it stops answering
  await js('fake.down = true'); await wait('No answer since', async () => /No answer since \d\d:\d\d/.test(await sub('till'))); assert.equal(await working(), ''); await shot('asleep-3-list-away');
  await tap('[data-chat="till"]'); assert.ok((await text()).includes('one short'), 'what the phone already has'); assert.match(await text(), /MacBook · No answer since \d\d:\d\d/); await shot('asleep-4-chat-away'); await tap('[data-k="back"]');
  await tap('[data-chat="post"]'); assert.match(await text(), /Messages load when MacBook answers/); await shot('asleep-5-chat-away-empty');
  // ---- awake for a moment: what was asked for loads, and nothing is said to work
  await js('fake.down = false'); await wait('its messages', async () => (await text()).includes('one short')); await wait('Last seen', async () => (await text()).includes('Last seen')); await shot('asleep-6-chat-woke'); await tap('[data-k="back"]');
  assert.match(await sub('till'), /Last seen \d\d:\d\d/); assert.equal(await working(), ''); await shot('asleep-7-list-woke');
  await js('fake.down = true'); await wait('No answer again', async () => (await sub('till')).includes('No answer since'));
  // ---- it stays: back by itself, after it has answered for a while
  await js('fake.down = false'); const back = Date.now(); await wait('working again', async () => await working() === 'post,till', 90); assert.ok(Date.now() - back >= 50000, `not before it stayed: ${Date.now() - back} ms`); await shot('asleep-8-list-back');
  // ---- the app opened anew while it does not answer: the kept list
  await js(`sessionStorage.setItem('fake.hang', '1')`); await go(URL_); await js(ALL); await wait('the kept list', async () => (await sub('till')).includes('Last seen')); assert.equal(await working(), ''); await shot('asleep-9-list-kept');
  await tap('[data-chat="till"]'); assert.match(await text(), /Messages load when MacBook answers/); await shot('asleep-10-chat-kept');
  console.log('PHONE ASLEEP OK');
};
