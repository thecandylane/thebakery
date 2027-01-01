// Steps for browser.mjs: a card another chat answers, on a desk made up in the page: who wrote stands under the card, the card turns into the line under the owner's hands, the quiet row in Needs You, the phone.
// node desk/e2e/browser.mjs desk/e2e/answered.mjs <folder> [port]. Any server of the page will do (`PORT=47913 node serve.ts`; DESK=<address> for another).
import assert from 'node:assert/strict';
import { ALL } from './phone-ways.mjs';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const say = (v, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => v, text: async () => JSON.stringify(v) });
  const t0 = Date.now(), LINE = 'Answered by orc: Take the updated ship-8', card = (id, q) => ({ id, kind: 'question', title: '', questions: [{ q, head: 'Ship', many: false, text: true, empty: false, options: [{ label: 'The updated ship-8' }, { label: 'The old one' }] }] });
  const fake = globalThis.fake = { step: sessionStorage.getItem('fake.step') || 'asks', posted: [], shut: false };
  fake.to = (s) => { fake.step = s; sessionStorage.setItem('fake.step', s); };
  const over = () => fake.step === 'over' || fake.step === 'next', asks = () => (fake.step === 'next' ? [card('q2', 'And the next one?')] : over() ? [] : [card('q1', 'Which ship should I take?')]), wrote = () => (fake.step === 'wrote' ? 'orc wrote: Take the updated ship-8' : '');
  const agent = (id, title, runtime, more = {}) => ({ id, title, project: 'shop', cwd: '/work/shop', runtime, model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [], ...more });
  const quiet = () => (over() && !fake.shut ? [{ id: 'q1', chat: 'kid', line: LINE, by: 'orc', name: 'orc', at: t0 }] : []);
  const chat = (id) => ({ v: `${id} ${fake.step}`, epoch: 'e', cwd: '/work/shop', working: false, asks: id === 'kid' ? asks() : [], wrote: id === 'kid' ? wrote() : '', mode: 'default', model: 'm', effort: '', features: [], usage: null, queue: { held: false, list: [] }, subs: [],
    entries: [{ at: 1, item: { type: 'user_message', text: 'Ask which ship.' } }, { at: 2, item: { type: 'assistant_message', text: 'I need to know which ship.' } }, ...(id === 'kid' && over() ? [{ at: 2.25, item: { type: 'answered', id: 'q1', line: LINE, by: 'orc', name: 'orc' } }, { at: 3, item: { type: 'assistant_message', text: 'Taking the updated ship-8.' } }] : [])] });
  globalThis.EventSource = class { constructor() { setTimeout(() => this.onopen?.(), 0); } close() {} addEventListener() {} };
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (o?.method === 'POST') { const b = JSON.parse(o.body || '{}'); fake.posted.push([u, b]); if (u === '/live/answered') fake.shut = true; return say({ ok: true, data: [] }); }
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 10, answered: quiet(), machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }], agents: [agent('kid', 'Codex', 'codex', { asks: asks(), wrote: wrote() }), agent('orc', 'orc', 'claude')] });
    if (u.startsWith('/live/chat?')) { const q = new URL(u, 'http://x').searchParams, c = chat(q.get('id')); return q.get('v') === c.v ? say(null, 204) : say(c); }
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u.startsWith('/live/')) return say({ ok: true, data: [] });
    return say({}, 404);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  const until = async (what, f) => { for (let i = 0; i < 60; i++) { if (await js(f)) return; await nap(150); } assert.fail(`waited for ${what}`); };
  const pane = '.apane[data-thread="kid"]', text = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`), to = (s) => js(`fake.to(${JSON.stringify(s)})`);
  const looks = async () => { await js('Object.assign(document.documentElement.dataset, { text: "plain", win: "glass" })'); await nap(200); };
  const LINE = 'Answered by orc: Take the updated ship-8', NEEDS = 'document.querySelector(\'.win[data-id="needs"] iframe\')?.contentDocument';
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  await go(URL_); await looks();
  await until('the chat in the list', `!!document.querySelector('[data-thread="kid"]')`);
  await click('[data-thread="kid"]');
  await until('the card', `!!document.querySelector('${pane} .acard .ans')`);
  assert.equal(await js('document.getElementById("needs").hidden'), false, 'a card that waits is counted');

  // 3: written to, not gone on: the card stays, and so does what is typed in it
  await click(`${pane} .acard .ans`); await send('Input.insertText', { text: 'the updated one, but' });
  await to('wrote'); await until('who wrote', `!!document.querySelector('${pane} .acard > .wrote')`);
  assert.equal(await text(`${pane} .acard > .wrote`), 'orc wrote: Take the updated ship-8');
  assert.deepEqual(await js(`(()=>{const f=document.querySelector('${pane} .acard .ans');return [f.value, document.activeElement===f]})()`), ['the updated one, but', true], 'typing goes on');
  await shot('answered-wrote');

  // 4: answered while the owner types, and the next card comes at once: the line stands in place with the words, and a letter still typed answers nothing
  await to('next'); await until('the line in place', `!!document.querySelector('${pane} .adock .held')`);
  assert.equal(await text(`${pane} .held .answered`), LINE); assert.equal(await text(`${pane} .held .cmd`), 'the updated one, but');
  assert.equal(await js(`getComputedStyle(document.querySelector('${pane} .held .cmd')).userSelect !== 'none'`), true, 'the words can be copied');
  assert.equal(await js(`document.activeElement.classList.contains('held')`), true);
  assert.equal(await js(`!!document.querySelector('${pane} [data-ask="q2"]')`), true, 'the next card stands under it');
  await shot('answered-held');
  await click(`${pane} .alog`); assert.equal(await js(`!!document.querySelector('${pane} .held')`), false, 'a press elsewhere lets go');

  // 1: the line where the card stood, before what the chat said after it
  await to('over'); await until('no card', `!document.querySelector('${pane} .acard')`);
  assert.equal(await js(`[...document.querySelectorAll('${pane} .alog .answered')].length`), 1);
  assert.equal(await text(`${pane} .alog .answered`), LINE);
  await shot('answered-chat');

  // 5: the quiet row
  await until('the quiet row', `!!${NEEDS}?.querySelector('.blk.quiet')`);
  assert.equal(await js(`${NEEDS}.querySelector('.quiet > span').textContent`), LINE);
  assert.equal(await js(`${NEEDS}.querySelectorAll('.quiet .k-btn').length`), 0);
  assert.equal(await js('document.getElementById("needs").hidden'), true, 'it is not counted');
  await shot('answered-needs');
  await js(`${NEEDS}.querySelector('.quiet .k-x').click()`); await nap(300);
  assert.equal(await js(`${NEEDS}.querySelectorAll('.quiet').length`), 0);
  assert.deepEqual(await js(`${NEEDS}.defaultView.fake.posted.map((p) => p[1])`), [{ id: 'q1' }]);

  // the pixel letters, and the name opens that chat
  await js('Object.assign(document.documentElement.dataset, { text: "pixel", win: "solid" })'); await nap(200); await shot('answered-chat-pixel');
  await click(`${pane} .alog .answered .link`); await until('the other chat', `!!document.querySelector('.apane[data-thread="orc"]')`);

  // the phone
  await to('wrote');
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true, screenWidth: 360, screenHeight: 780 });
  await go(URL_); await looks(); await js(ALL); await until('the phone', `!!document.querySelector('#phone .ph-need .wrote')`);
  await shot('answered-phone-wrote');
  await to('over'); await until('the quiet line', `!!document.querySelector('#phone .ph-quiet .answered')`);
  assert.equal(await text('#phone .ph-quiet .answered'), LINE);
  assert.equal(await js(`!!document.querySelector('#phone .ph-need')`), false);
  assert.ok(await js(`(()=>{const b=document.querySelector('#phone .ph-quiet .k-x').getBoundingClientRect();return b.width>=44&&b.height>=44&&b.right<=innerWidth})()`), 'the x can be pressed');
  assert.ok(await js(`[...document.querySelectorAll('.ph-mb .bd')].every((b) => b.hidden)`), 'no badge');
  await shot('answered-phone');
  await click('#phone .ph-quiet .k-x'); assert.equal(await js(`!!document.querySelector('#phone .ph-quiet')`), false);
  console.log('ANSWERED PAGE OK');
};
