// Steps for browser.mjs: words typed and picks made are there after the page comes anew, on a desk made up in the page. The page never comes anew under the owner's hands, a card's field among them.
// node desk/e2e/browser.mjs desk/e2e/unsent.mjs <folder> [port]. Any server of the page will do (`PORT=47913 node serve.ts`; DESK=<address> for another).
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const say = (v, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => v, text: async () => JSON.stringify(v) });
  const t0 = Date.now(), get = (k, or) => sessionStorage.getItem(`fake.${k}`) || or;
  globalThis.fake = { posted: [], set: (k, v) => sessionStorage.setItem(`fake.${k}`, v) };
  if (top === self) sessionStorage.setItem('fake.loads', String(Number(get('loads', '0')) + 1));   // the small windows are pages of their own
  const q = (q, many, ...o) => ({ q, head: q, many, text: true, empty: false, options: o.map((label) => ({ label })) });
  const card = { id: 'q1', kind: 'question', title: '', questions: [q('Which ship?', false, 'The new one', 'The old one'), q('Which ports?', true, 'Oslo', 'Bergen', 'Turku'), q('Anything else?', false)] };
  const asks = () => (get('over') ? [] : [card]);
  const agent = (id, title) => ({ id, title, project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: id === 'kid' ? asks() : [] });
  const chat = (id) => ({ v: `${id} ${get('over', '')}`, epoch: 'e', cwd: '/work/shop', working: false, asks: id === 'kid' ? asks() : [], wrote: '', mode: 'default', model: 'm', effort: '', features: [], usage: null, queue: { held: false, list: [] }, subs: [], entries: [{ at: 1, item: { type: 'user_message', text: 'Ask me.' } }] });
  globalThis.EventSource = class { constructor() { setTimeout(() => this.onopen?.(), 0); } close() {} addEventListener() {} };
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (o?.method === 'POST') { const b = JSON.parse(o.body || '{}'); fake.posted.push([u, b]); if (u === '/live/answer') fake.set('over', '1'); return say({ ok: true, data: [] }); }
    if (u === '/live/state') return say({ pid: Number(get('pid', '1')), baker: '', tickets: false, load: 10, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop', spaces: [{ id: 'shop', title: 'main', path: '/work/shop', main: true }] }], agents: [agent('kid', 'The questions'), agent('orc', 'Another chat')], flows: { runs: [], triggers: [] }, sidebar: null });
    if (u.startsWith('/live/chat?')) { const p = new URL(u, 'http://x').searchParams, c = chat(p.get('id')); return p.get('v') === c.v ? say(null, 204) : say(c); }
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u.startsWith('/live/')) return say({ ok: true, data: [] });
    return say({}, 404);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  const until = async (what, f, n = 60) => { for (let i = 0; i < n; i++) { if (await js(f)) return; await nap(150); } assert.fail(`waited for ${what}`); };
  const pane = '.apane[data-thread="kid"]', type = (text) => send('Input.insertText', { text }), loads = () => js('Number(sessionStorage.getItem("fake.loads"))');
  const LONG = 'Take the new one, but only when the crew agrees. '.repeat(6).trim();
  const card = () => js(`(()=>{const c=document.querySelector('${pane} .acard');return c&&{picks:[...c.querySelectorAll('[aria-checked="true"]')].map((b)=>b.dataset.option),texts:[...c.querySelectorAll('.ans')].map((f)=>f.value),go:!c.querySelector('[data-k="answer"]').hasAttribute('disabled')}})()`);
  const open = async () => { await until('the chat in the list', `!!document.querySelector('[data-thread="kid"]')`); if (!await js(`!!document.querySelector('${pane}')`)) await click('[data-thread="kid"]'); await until('the card', `!!document.querySelector('${pane} .acard .ans')`); };
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  await go(URL_); await js('Object.assign(document.documentElement.dataset, { text: "plain", win: "glass" })'); await open();

  await click(`${pane} .comp .ta`); await type('a message for later');
  await click(`${pane} [data-option="0-1"]`); await click(`${pane} [data-option="1-0"]`); await click(`${pane} [data-option="1-2"]`);
  await click(`${pane} [data-k="answer-2"]`); await type(LONG);
  const WANT = { picks: ['0-1', '1-0', '1-2'], texts: ['', '', LONG], go: true };
  assert.deepEqual(await card(), WANT); await shot('unsent-typed');
  await type('x'); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 }); await nap(300); await shot('unsent-typed');
  const tall = (k) => js(`document.querySelector('${pane} [data-k="answer-${k}"]').offsetHeight`), one = await tall(0);
  assert.ok(await tall(2) >= one + 19, 'long words show whole: the field grows'); assert.ok(one < 30, 'an empty one stays one line');
  assert.ok(await js(`document.querySelector('${pane} [data-k="answer-2"]').getBoundingClientRect().bottom <= document.querySelector('${pane} .acard [data-k="answer"]').getBoundingClientRect().top + 1`), 'its last line is not behind the buttons');

  // the desk starts again while the owner writes in the card: the page stays
  const was = await loads(); await js('fake.set("pid", "2")'); await nap(6000);
  assert.equal(await loads(), was, 'the page came anew under the owner\'s hands'); assert.deepEqual(await card(), WANT);

  // the page comes anew all the same (a restart of the app, a press of ⌘R)
  await go(URL_); await open(); assert.equal(await loads(), was + 1);
  assert.deepEqual(await card(), WANT); assert.equal(await js(`document.querySelector('${pane} .comp .ta').value`), 'a message for later'); await shot('unsent-back');

  // nobody writes now, words stand there and are kept: a new desk brings its page
  await js('fake.set("pid", "3")'); await until('the page of the new desk', `Number(sessionStorage.getItem("fake.loads")) === ${was + 2}`); await nap(3000); await open();
  assert.deepEqual(await card(), WANT);

  // answered: what is sent is what was kept, and nothing of it stays
  await click(`${pane} [data-k="answer"]`); await until('no card', `!document.querySelector('${pane} .acard')`);
  const said = await js('fake.posted.find((p) => p[0] === "/live/answer")[1]'); assert.deepEqual(JSON.parse(said.said), { picks: [[1], [0, 2], []], texts: ['', '', LONG] });
  await nap(300); assert.deepEqual(await js('Object.keys(JSON.parse(localStorage.getItem("bakery.unsent.v1")))'), ['chat:kid']);
  console.log('UNSENT OK');
};
