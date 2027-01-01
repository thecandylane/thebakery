// Steps for browser.mjs: the pictures of a chat, in the side of its space. A desk of its own on 48551 gives the page; in front of it (48552) stands a made-up chat, read by the desk's own code (chatView, pics-open.ts, docs-open.ts).
// One picture, more in the same tab, closed and a later answer, true size and a drag, the arrow keys, a press in the chat, a picture that is gone, an old chat, two windows, a reload.
//   node desk/e2e/browser.mjs desk/e2e/pics-pane.mjs <folder> [port]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { opensBook } from '../docs-open.ts';
import { outOf } from '../outputs.ts';
import { chatView } from '../paseo-link.ts';
import { picsBook, picturesIn } from '../pics-open.ts';

const DESK = 48551, PORT = 48552, B = `http://127.0.0.1:${PORT}`, DIR = mkdtempSync(join(tmpdir(), 'pics-pane-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what, s = 12) => { for (const end = Date.now() + s * 1000; ;) { const v = await Promise.resolve(f()).catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for ${what}`); await wait(100); } };
const crcs = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcs[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function png(w, t, at) {
  const raw = Buffer.alloc((w * 3 + 1) * t), part = (k, d) => { const b = Buffer.concat([Buffer.from(k), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; }, head = Buffer.alloc(13);
  for (let y = 0; y < t; y++) for (let x = 0; x < w; x++) raw.set(at(x, y), y * (w * 3 + 1) + 1 + x * 3);
  head.writeUInt32BE(w); head.writeUInt32BE(t, 4); head.set([8, 2, 0, 0, 0], 8); return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}
export const plan = (r, g, b) => (x, y) => (x % 100 < 2 || y % 100 < 2 ? [255, 255, 255] : (Math.floor(x / 100) + Math.floor(y / 100)) % 2 ? [r, g, b] : [r >> 1, g >> 1, b >> 1]), HAT = ['..FFFF..', '.FFFFFF.', '.FFFFFF.', '..FFFF..', '..7777..', '..FFFF..', '..F77F..', '...FF...'];
const FILES = { '/tmp/x/kitchen.png': png(1600, 1000, plan(80, 140, 220)), '/tmp/x/oven.png': png(600, 1200, plan(220, 120, 60)), '/tmp/x/hat.png': png(16, 16, (x, y) => ({ '.': [20, 40, 120], F: [255, 255, 255], 7: [150, 150, 150] })[HAT[y >> 1][x >> 1]]), '/tmp/x/shelf.png': png(900, 500, plan(90, 190, 110)), '/tmp/x/old.png': png(400, 300, plan(150, 90, 190)) };

export default async ({ go, js, shot, click, key, nap, send }) => {
  const T0 = Date.now() - 600000, OUT = `out-${'1'.repeat(16)}`, SHOW = `show-${'2'.repeat(16)}`;
  let n = 0, turn = 't1', opensDisk = '[]', picsDisk = JSON.stringify({ since: T0 - 1000, chats: {} }), book, pics, asked = 0;
  const chats = { d1: { title: 'Plans a kitchen', made: T0, entries: [] }, d2: { title: 'An old chat', made: T0 - 9e6, entries: [] } };
  const start = () => { book = opensBook({ rows: JSON.parse(opensDisk), save: (r) => { opensDisk = JSON.stringify(r); }, near: () => true }); pics = picsBook({ saved: JSON.parse(picsDisk), save: (b) => { picsDisk = JSON.stringify(b); }, want: (c, more) => { if (!more) asked++; book.pictures(c, more); } }); }; start();
  const add = (id, item) => { n++; chats[id].entries.push({ seqStart: n, seqEnd: n, turnId: turn, timestamp: new Date(T0 + n * 1000).toISOString(), item }); }, say = (text, id = 'd1') => add(id, { type: 'assistant_message', messageId: `m${n}`, text }), you = (text, id = 'd1') => { turn = `t${n + 1}`; add(id, { type: 'user_message', messageId: `u${n}`, text }); };
  const tool = (name, input, output) => add('d1', { type: 'tool_call', callId: `c${n}`, name: `mcp__paseo__${name}`, status: 'completed', error: null, detail: { type: 'unknown', input, output } });
  const agent = (id) => ({ id, title: chats[id].title, project: 'shop', machine: 'laptop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: chats[id].made, lead: '', subs: [], asks: [] });
  const live = (u, body) => {
    const q = u.searchParams, id = q.get('id') ?? 'd1', path = u.pathname;
    if (path === '/live/state') return { pid: 1, baker: '', tickets: false, load: 30, opens: book.list(), machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }], agents: Object.keys(chats).map(agent) };
    if (path === '/live/chat') { const { entries, made } = chats[id]; pics.look(id, made, 'e', picturesIn(id, entries, false)); const v = { ...chatView({ agent: { id, cwd: '/work/shop', status: 'idle', model: 'm', provider: 'claude' }, entries, epoch: 'e' }), subs: [], hasOlder: false, wait: '', wrote: '' }; return q.get('v') === v.v ? null : v; }
    if (path === '/live/pictures') { if (q.has('seen')) book.looked(id); return { list: picturesIn(id, chats[id].entries, false) }; }
    if (path === '/live/opened') return { ok: true, data: book.opened(body.id, body.at) };
    if (path === '/live/jobs') return []; if (path === '/live/notes') return { text: '' };
    if (path === '/live/kinds') return [{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }];
    return { ok: true, data: [] };
  };
  const desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { PATH: process.env.PATH, HOME: DIR, TMPDIR: tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: join(DIR, 'desk'), PASEO_HOME: join(DIR, 'paseo'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '2', PORT: String(DESK) } });
  const front = createServer(async (req, res) => {
    const u = new URL(req.url, B);
    if (!u.pathname.startsWith('/live/') || u.pathname === '/live/mac') { const r = request({ port: DESK, host: '127.0.0.1', path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${DESK}` } }, (a) => { res.writeHead(a.statusCode, a.headers); a.pipe(res); }); r.on('error', () => res.destroy()); req.pipe(r); return; }
    let text = ''; for await (const c of req) text += c;
    const pic = { '/live/pic': u.searchParams.get('path'), '/live/show': '/tmp/x/oven.png', '/live/media': '/tmp/x/hat.png' }[u.pathname];
    if (pic) { const b = FILES[pic]; res.writeHead(b ? 200 : 404, { 'Content-Type': b ? 'image/png' : 'application/json', 'Cache-Control': 'private, max-age=60', ...(b ? { 'Content-Length': b.length } : {}) }); res.end(b); return; }
    const v = live(u, text && JSON.parse(text)); res.writeHead(v === null ? 204 : 200, { 'Content-Type': 'application/json' }); res.end(v === null ? undefined : JSON.stringify(v));
  }); await new Promise((r) => front.listen(PORT, '127.0.0.1', r));
  const TA = '.apane[data-thread="d1"] textarea.ta', panes = () => js('document.querySelectorAll(".pp").length'), names = () => js('[...document.querySelectorAll(".pp-s .nm")].filter((x) => x.offsetWidth).map((x) => x.textContent)');
  const big = () => js('(() => { const s = document.querySelector(".pp-big"), i = s?.querySelector("img"); if (!i) return null; const a = i.getBoundingClientRect(), b = s.getBoundingClientRect(); return { name: s.getAttribute("aria-label"), w: a.width, h: a.height, x: a.x - b.x, y: a.y - b.y, W: b.width, H: b.height, nw: i.naturalWidth, sharp: i.style.imageRendering, gone: !s.querySelector(".pp-gone").hidden, there: !i.hidden && i.style.visibility !== "hidden" }; })()');
  const shows = (name) => until(async () => { const b = await big(); return b?.name === name && (b.there || b.gone) && b; }, `${name} large`), typed = () => js(`document.querySelector('${TA}').value`), here = () => js(`document.activeElement === document.querySelector('${TA}')`);
  const close = async () => { await js('(document.querySelector(".sd-h [aria-selected=true] .k-x") ?? [...document.querySelectorAll(".pane")].find((p) => p.querySelector(".pp")).querySelector("[data-pact=close]")).click()'); await until(async () => !(await panes()), 'it is closed'); }, type = (t) => send('Input.insertText', { text: t });
  const drag = async (dx, dy) => { const [x, y] = await js('(() => { const b = document.querySelector(".pp-big").getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()'), m = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 }); await m('mousePressed', x, y); await m('mouseMoved', x + dx / 2, y + dy / 2); await m('mouseMoved', x + dx, y + dy); await m('mouseReleased', x + dx, y + dy); await nap(200); };
  const fits = (b) => assert.ok(b.w <= b.W + 1 && b.h <= b.H + 1 && (Math.abs(b.w - b.W) < 2 || Math.abs(b.h - b.H) < 2), `it fits: ${JSON.stringify(b)}`);
  try {
    await until(async () => (await fetch(`http://127.0.0.1:${DESK}/`)).ok, 'the desk', 40); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    you('Old words', 'd2'); say('![old](/tmp/x/old.png)', 'd2'); you('Show me the kitchen'); say('I draw it now.');
    await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat'); await click('[data-thread="d1"]'); await until(() => js(`!!document.querySelector('${TA}')`), 'its bar'); await nap(1500); assert.equal(await panes(), 0);
    await js(`document.querySelector('.sp-bar .tgap').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`); await nap(1200);   // as large as it goes: in a small window there is no room beside a chat, and it only wears its mark

    // the first picture, while the owner types: beside the chat, and the words go on there
    await click(TA); await type('Looks '); say('Here is the plan.\n\n![The kitchen](/tmp/x/kitchen.png)'); let b = await shows('The kitchen'); fits(b); await type('good'); assert.equal(await typed(), 'Looks good'); assert.ok(await here(), 'the keyboard stays'); assert.deepEqual(await names(), []); await nap(300); await shot('one-picture');
    // more of the same answer, by the other two ways: the same pane, the same wish
    tool('bakery_show', { picture: '/tmp/x/oven.png' }, SHOW); tool('bakery_output', { file: 'made/hat.png', text: 'The hat' }, `${OUT} 300 hat.png\nThe hat`); assert.ok(outOf('d1', `${OUT} 300 hat.png\nThe hat`));
    await until(async () => (await names()).length === 3, 'three small ones'); assert.deepEqual(await names(), ['The kitchen', 'oven.png', 'hat.png']); assert.equal(await panes(), 1); assert.equal(asked, 1); assert.equal((await big()).name, 'The kitchen'); assert.ok(await here()); console.log('one pane');

    // closed: the rest of this answer leaves it closed, also after the desk started anew; a later answer opens it, newest first
    await close(); say('![Gone](/tmp/x/none.png)'); await nap(3500); start(); await nap(3500); assert.equal(await panes(), 0, 'closed stays closed'); assert.equal(asked, 1);
    you('And the shelf?'); await nap(1500); await click(TA); say('![The shelf](/tmp/x/shelf.png)'); await shows('The shelf'); assert.deepEqual(await names(), ['The shelf', 'The kitchen', 'oven.png', 'hat.png', 'Gone']); assert.equal(asked, 2); assert.ok(await here()); await nap(400); await shot('several-pictures'); console.log('closed and later');

    // the arrow keys, sharp pixels, one that is gone
    await js('document.querySelector(".pp-s:nth-child(4)").scrollIntoView({ inline: "center" })'); await nap(200); await click('.pp-s:nth-child(4)'); b = await shows('hat.png'); fits(b); assert.equal(b.sharp, 'pixelated'); assert.ok(b.w > 300); await nap(200); await shot('pixel-art'); await key('ArrowRight', 39); b = await shows('Gone'); assert.ok(b.gone); await until(() => js('!!document.querySelector(".pp-s .pp-no")'), 'the small one says so'); await nap(200); await shot('gone-picture');
    await key('ArrowRight', 39); assert.equal((await big()).name, 'Gone', 'it is the last'); for (const x of ['hat.png', 'oven.png', 'The kitchen']) { await key('ArrowLeft', 37); b = await shows(x); fits(b); assert.equal(b.gone, false); }
    // true size at the point that was pressed, a drag moves it as far as its edges, a press fits it again
    await click('.pp-big'); b = await big(); assert.equal(b.w, 1600); assert.ok(Math.abs(b.x - (b.W - 1600) / 2) < 2, 'the middle stays'); const was = b; await drag(120, 60); b = await big(); assert.ok(Math.abs(b.x - was.x - 120) < 2 && Math.abs(b.y - was.y - 60) < 2, 'it moved'); await shot('true-size');
    for (let i = 0; i < 5; i++) await drag(300, 300); b = await big(); assert.ok(Math.abs(b.x) < 1 && Math.abs(b.y) < 1, 'not past its edge'); assert.equal(b.w, 1600); await click('.pp-big'); fits(await big()); console.log('looked at');

    // a press in the chat: its pane, with that one; closed before, it opens. One that the agent only read opens as it always did
    await js('document.querySelector(".apane .pic[title=\\"The shelf\\"]").click()'); await shows('The shelf'); await close(); await js('document.querySelector(".apane [data-k=out-open]").click()'); await shows('hat.png'); assert.equal(await panes(), 1); assert.equal(await js('!!document.querySelector(".mv-o, .picbig")'), false);
    add('d1', { type: 'tool_call', callId: 'read', name: 'Read', status: 'completed', error: null, detail: { type: 'read', filePath: '/tmp/x/old.png', content: '' } }); await until(() => js('!!document.querySelector(".apane .pics .pic[title=\\"old.png\\"]")'), 'what it read'); await js('document.querySelector(".apane .pics .pic[title=\\"old.png\\"]").click()'); await until(() => js('!!document.querySelector(".picbig")'), 'the large view'); await key('Escape', 27); assert.equal((await big()).name, 'hat.png'); console.log('pressed');

    // a reload keeps the pane and makes no second one; an old chat opens with none
    await go(`${B}/`); await shows('The shelf'); await nap(1500); assert.equal(await panes(), 1); assert.equal(asked, 2);
    await js('[...document.querySelectorAll("[data-thread=d2]")].find((x) => x.offsetWidth && !x.closest(".apane")).click()'); await until(() => js('!!document.querySelector(".apane[data-thread=d2]")'), 'the old chat'); await nap(4000); assert.equal(asked, 2, 'old pictures ask for nothing'); console.log('old chat');

    // a space of before, with its pictures in a tab of their own: they stay there. New pictures leave the tab in front and the keyboard alone, the mark says that they wait, and it goes when they are looked at
    await js('[...document.querySelectorAll("[data-thread=d1]")].find((x) => x.offsetWidth && !x.closest(".apane")).click()'); await shows('The shelf'); await js(`{ const all = JSON.parse(localStorage['bakery.spaces.v1']), v = Object.values(all).find((x) => x.side?.ids.length), id = v.side.at; v.tabs.push({ id: 't9', tree: { k: 'p', id }, focus: id, zoom: '' }); delete v.side; localStorage['bakery.spaces.v1'] = JSON.stringify(all); }`); await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat');
    const tabs = () => js('[...document.querySelectorAll(".sp-tabs [role=tab], [role=tablist] [role=tab]")].filter((x) => x.offsetWidth).map((x) => x.textContent.trim())'), press = (t) => js(`[...document.querySelectorAll('[role=tab]')].find((x) => x.offsetWidth && x.textContent.includes(${JSON.stringify(t)})).click()`), marked = () => js('document.body.innerText.includes("Pictures wait")');
    await js('[...document.querySelectorAll("[data-thread=d1]")].find((x) => x.offsetWidth && !x.closest(".apane")).click()'); await until(() => js(`!!document.querySelector('${TA}')?.offsetWidth`), 'the chat in front'); assert.equal(await js('!!document.querySelector(".pp")?.offsetWidth'), false, 'its pane is behind'); assert.equal(await marked(), false);
    await js(`{ const t = document.querySelector('${TA}'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); }`); await click(TA); await type('One more '); you('And the oven?'); say('![The oven](/tmp/x/oven.png)'); await until(marked, 'the mark'); await type('thing'); assert.equal(await typed(), 'One more thing'); assert.ok(await here(), 'the keyboard stays'); assert.equal(await js('!!document.querySelector(".pp")?.offsetWidth'), false, 'it does not come to the front'); await nap(4500); assert.ok(await marked(), 'it stays until they are looked at'); await shot('pictures-wait'); console.log((await tabs()).join(' | '));
    await press('Pictures'); await shows('The oven'); await until(async () => !(await marked()), 'the mark to go'); assert.equal(book.list().length, 0); console.log('mark');

    // its answer comes while nobody looks: it waits, also over a new start, and opens when the owner comes; two windows, one pane made
    await close().catch(() => {}); await go('about:blank'); you('More'); say('![Again](/tmp/x/oven.png)'); pics.look('d1', T0, 'e', picturesIn('d1', chats.d1.entries, false)); start(); assert.equal(book.list().length, 1);
    const took = book.opened; let yes = 0; book.opened = (...a) => { const r = took(...a); if (r) yes++; return r; };
    await go(`${B}/`); await js(`(() => { const f = document.createElement('iframe'); f.src = '/'; f.style.cssText = 'position:fixed;inset:0;width:1440px;height:900px;opacity:0;pointer-events:none'; document.body.append(f); })()`); await nap(3000);
    for (const d of ['document', 'document.querySelector("iframe[src=\\"/\\"]").contentDocument']) await js(`[...${d}.querySelectorAll("[data-thread=d1]")].find((x) => x.offsetWidth && !x.closest(".apane"))?.click()`);
    await until(async () => !book.list().length, 'somebody took it'); await nap(3000); assert.equal(yes, 1); console.log('waited, taken once');
    console.log('PICS PANE OK');
  } catch (e) { await shot('pics-pane-failed'); throw e; } finally { desk.kill(); front.closeAllConnections(); front.close(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
