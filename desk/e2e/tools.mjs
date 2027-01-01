// Steps for browser.mjs: bakery_show stands on the tool row as a picture or an address with Open, history keeps it, a gone picture says so, and at 390 px a localhost page has no Open.
// node desk/e2e/browser.mjs desk/e2e/tools.mjs <folder> [port]. Any server of the page will do (`PORT=… node serve.ts`).
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { resolve } from 'node:path';
import { ALL } from './phone-ways.mjs';
const DESK = new URL(process.env.DESK || 'http://127.0.0.1:47913/'), OWN = 47941;
const { chatView } = await import(process.env.LINK ? resolve(process.env.LINK) : '../paseo-link.ts');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let seq = 0;
const e = (item) => ({ turnId: 't1', seqStart: ++seq, seqEnd: seq, item });
const show = (id, out) => e({ type: 'tool_call', callId: id, name: 'bakery_show', status: 'completed', error: null, detail: { type: 'unknown', input: {}, output: out } });
const tool = (id, name, input, output) => e({ type: 'tool_call', callId: id, name, status: 'completed', error: null, detail: { type: 'unknown', input, output } });
const VIEW = { ...chatView({ epoch: 'e', hasOlder: false, agent: { id: 'd1', cwd: '/work/shop', status: 'idle', provider: 'claude', model: 'm' }, entries: [
  e({ type: 'user_message', messageId: 'u1', text: 'Show the shot and the page' }),
  show('c1', 'show-aaaaaaaaaaaaaaaa'),
  show('c2', 'show-bbbbbbbbbbbbbbbb https://example.com/very/long/path/that/must/wrap/on/a/narrow/phone/screen'),
  show('c3', 'show-cccccccccccccccc http://127.0.0.1:3000/'),
  show('c4', 'show-dddddddddddddddd'),
  tool('c5', 'bakery_start', { text: 'Sort the fruit', title: 'Fruit' }, 'k1'),
  tool('c6', 'bakery_tell', { id: 'k1', text: 'The pears too' }, 'Told.'),
  tool('c7', 'bakery_close', { id: 'k2' }, 'It goes to the archive once its notes are saved\nChat: Pears'),
  e({ type: 'assistant_message', messageId: 'm1', text: 'There they are.' }),
] }), asks: [{ id: 'ask-1', kind: 'question', title: 'Lead', questions: [{ q: 'Which of these long answers should the helper take on a phone that is only 390 px wide?', head: 'Lead', many: false, text: true, options: [{ label: 'The first long answer that has to wrap' }, { label: 'The second long answer that has to wrap' }] }] }], subs: [] };

const inPage = (view) => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => v });
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }],
      agents: [{ id: 'd1', title: 'Shots', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: view.asks }, { id: 'k1', title: 'Fruit', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 50000, lead: 'd1', subs: [], asks: [] }] });
    if (u.startsWith('/live/chat?')) return /&v=[^&]/.test(u) ? say(null, 204) : say(view);
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/show')) return real(u, o);
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

const own = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/live/show') {
    const gone = (u.searchParams.get('k') ?? '') === 'show-dddddddddddddddd';
    res.writeHead(gone ? 404 : 200, { 'Content-Type': gone ? 'text/plain' : 'image/png' }); res.end(gone ? 'Picture is gone' : PNG); return;
  }
  const out = request({ host: DESK.hostname, port: DESK.port, path: req.url, method: req.method, headers: { ...req.headers, host: DESK.host } }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
  out.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(out);
});

export default async ({ go, js, shot, click, nap, send }) => {
  await new Promise((ok) => own.listen(OWN, '127.0.0.1', ok));
  try {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})(${JSON.stringify(VIEW)})` });
    const P = '.apane[data-thread="d1"]', has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
    await go(`http://127.0.0.1:${OWN}/`);
    for (let i = 0; i < 40 && !await has('[data-thread="d1"]'); i++) await nap(250);
    await click('[data-thread="d1"]');
    for (let i = 0; i < 40 && !await has(`${P} .it.tool .pics`); i++) await nap(250);
    await nap(800);
    const got = await js(`(() => { const p = document.querySelector('${P}');
      return { pics: [...p.querySelectorAll('.it.tool .pics img')].map((i) => i.getAttribute('src')),
        lost: [...p.querySelectorAll('.mlost')].map((e) => e.textContent),
        pages: [...p.querySelectorAll('.showpage')].map((e) => ({ text: e.textContent, open: !!e.querySelector('[data-k=open-page]') })),
        rows: [...p.querySelectorAll('.it.tool')].map((x) => x.textContent),
        dock: p.querySelectorAll('[data-show]').length, ask: !!p.querySelector('.acard'),
        wide: Math.max(0, ...[...p.querySelectorAll('.acard, .showpage')].map((e) => e.getBoundingClientRect().width)) }; })()`);
    await shot('tools');
    await js(`document.documentElement.dataset.text='plain'; document.documentElement.dataset.win='glass'`); await nap(200); await shot('tools-plain');
    await js(`(() => { const p = document.querySelector('${P}'); for (const d of p.querySelectorAll('details')) if (/Start 1/.test(d.textContent)) d.open = true; [...p.querySelectorAll('.it.tool')].at(-1)?.scrollIntoView({ block: 'end' }); })()`); await nap(400); await shot('tools-rows');
    for (const [label, who] of [['Start', 'Fruit'], ['Tell', 'Fruit'], ['Close', 'Pears']]) assert.ok(got.rows.some((t) => t.includes(label) && t.includes(who)), label + ' names the other chat: ' + JSON.stringify(got.rows));
    assert.equal(got.dock, 0, 'show is not a card above the message box');
    assert.ok(got.pics.some((s) => String(s).includes('/live/show?') && String(s).includes('show-aaaaaaaaaaaaaaaa')), 'the picture stands on the tool row');
    assert.ok(got.pages.some((x) => /example\.com/.test(x.text) && x.open), 'an https page has Open');
    assert.ok(got.lost.some((t) => t === 'Picture is gone'), 'a gone picture says so');
    await go(`http://127.0.0.1:${OWN}/`);
    for (let i = 0; i < 40 && !await has('[data-thread="d1"]'); i++) await nap(250);
    await click('[data-thread="d1"]');
    for (let i = 0; i < 40 && !await has(`${P} .it.tool .pics`); i++) await nap(250);
    assert.ok(await has(`${P} .it.tool .pics img`), 'history shows the picture again after a reload');
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await go(`http://127.0.0.1:${OWN}/`);
    await js(ALL); for (let i = 0; i < 40 && !await has('[data-chat="d1"]'); i++) await nap(250);
    await click('[data-chat="d1"]');
    for (let i = 0; i < 40 && !await has('.apane .showpage'); i++) await nap(250);
    await nap(500);
    const phone = await js(`(() => { const p = [...document.querySelectorAll('.apane')].find((e) => e.querySelector('.showpage'));
      const local = [...p.querySelectorAll('.showpage')].find((e) => /127\.0\.0\.1/.test(e.textContent));
      return { w: Math.max(0, ...[...p.querySelectorAll('.acard, .showpage')].map((e) => e.getBoundingClientRect().width)),
        localOpen: !!(local && local.querySelector('[data-k=open-page]')), local: local ? local.textContent : '' }; })()`);
    await shot('tools-390');
    assert.ok(phone.w <= 390, 'cards fit 390 px');
    assert.equal(phone.localOpen, false, 'a localhost page on the phone has no Open');
    assert.match(phone.local, /127\.0\.0\.1/);
    console.log('TOOLS OK');
  } finally { own.close(); }
};
