// Steps for browser.mjs: the pictures of a chat, made up with test pictures. A Read of a picture and Paseo's line of what it saw are one picture,
// the one the agent saw; pictures that are gone, one message after another, are one short line. node desk/e2e/browser.mjs desk/e2e/pics.mjs <folder> [port]
// The chat is what desk/paseo-link.ts makes of one as Paseo gives it (LINK=<another paseo-link.ts> and OLD=1 to see an older desk, with no checks).
// The pictures come from a server of this step's own on 47939, which hands the rest to the page's server (DESK, any server of the page).
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { resolve } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
const DESK = new URL(process.env.DESK || 'http://127.0.0.1:47913/'), OWN = 47939, OLD = !!process.env.OLD;
const { chatView } = await import(process.env.LINK ? resolve(process.env.LINK) : '../paseo-link.ts');

// a test picture: w x h, a colour and a bar of another
const png = (w, h, bg, bar) => {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(y > h * 0.4 && y < h * 0.6 && x > w * 0.1 && x < w * 0.9 ? bar : bg, y * (w * 3 + 1) + 1 + x * 3);
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length), td = Buffer.concat([Buffer.from(t, 'latin1'), d]); b.writeUInt32BE(d.length, 0); td.copy(b, 4); b.writeUInt32BE(crc32(td), 8 + d.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};
const H = ['1', '2', '3', '4', '5'].map((c) => c.repeat(64)), ATT = (h) => `/Users/me/.paseo/paseo-attachments/${h}.png`;
const PICS = { [H[0]]: png(240, 150, [0, 0, 80], [255, 255, 85]), [H[1]]: png(240, 150, [0, 60, 60], [85, 255, 85]), 'shot-1.png': png(240, 150, [120, 0, 0], [255, 255, 255]), 'shot-2.png': png(240, 150, [120, 0, 0], [255, 255, 255]) };

// the chat as Paseo gives it: two Reads, each with its line; then three pictures of Paseo's that are gone
let seq = 0;
const e = (turnId, item) => ({ turnId, seqStart: ++seq, seqEnd: seq, item });
const read = (t, n) => e(t, { type: 'tool_call', callId: `c${n}`, name: 'Read', status: 'completed', error: null, detail: { type: 'read', filePath: `/work/shop/shot-${n}.png`, content: '[image]' } });
const said = (t, text) => e(t, { type: 'assistant_message', messageId: `m${seq}`, text }), line = (t, h) => said(t, `![Image](file://${ATT(h)})`);
const VIEW = { ...chatView({ epoch: 'e', hasOlder: false, agent: { id: 'd1', cwd: '/work/shop', status: 'idle', provider: 'claude', model: 'm' }, entries: [
  e('t1', { type: 'user_message', messageId: 'u1', text: 'Look at the two shots' }), read('t1', 1), line('t1', H[0]), read('t1', 2), line('t1', H[1]), said('t1', 'Both look right.'),
  e('t2', { type: 'user_message', messageId: 'u2', text: 'And the old ones?' }), line('t2', H[2]), line('t2', H[3]), line('t2', H[4]), said('t2', 'Those are gone.'),
] }), subs: [] };

const inPage = (view) => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v, status = 200) => Promise.resolve({ ok: true, status, json: async () => v });
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }],
      agents: [{ id: 'd1', title: 'Shots', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }] });
    if (u.startsWith('/live/chat?')) return u.includes('&v=') && !u.endsWith('&v=') ? say(null, 204) : say(view);
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

// the pictures by the name they are asked for; everything else from the page's server
const own = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/live/pic' && OLD && u.searchParams.get('path')?.includes('/.paseo/')) { res.writeHead(404); res.end(); return; }   // as an older desk refused them
  if (u.pathname === '/live/pic') { const p = PICS[(u.searchParams.get('path') ?? '').split('/').pop().replace(/\.png$/, '')] ?? PICS[(u.searchParams.get('path') ?? '').split('/').pop()]; res.writeHead(p ? 200 : 404, { 'Content-Type': p ? 'image/png' : 'text/plain' }); res.end(p ?? ''); return; }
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
    await nap(2000);
    const got = await js(`(() => { const p = document.querySelector('${P}'), vis = (e) => !e.closest('[hidden]');
      return { shown: [...p.querySelectorAll('.pic img')].filter((i) => i.naturalWidth > 0 && vis(i)).map((i) => decodeURIComponent(i.src).split('/').pop().slice(0, 8)),
        lost: [...p.querySelectorAll('.mlost')].filter(vis).map((e) => e.textContent), cards: p.querySelectorAll('.it.tool .pics').length }; })()`);
    console.log(OLD ? 'before' : 'after', JSON.stringify(got));
    await js(`document.querySelector('${P} .it.tool')?.scrollIntoView({ block: 'start' })`); await nap(500);
    const b = await js(`(() => { const r = document.querySelector('${P}').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    await shot(OLD ? 'pics-before' : 'pics-after', b);
    if (OLD) return;
    assert.deepEqual(got.shown, ['11111111', '22222222'], 'each Read shows one picture, the one the agent saw');
    assert.equal(got.cards, 2);
    assert.deepEqual(got.lost, ['Image ×3: not found'], 'three that are gone are one line');
    console.log('PICS OK');
  } finally { own.close(); }
};
