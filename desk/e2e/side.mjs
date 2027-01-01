// Steps for browser.mjs: the side at the right edge of a space, in the space window and in the project window. A desk of its own gives the page and keeps the documents; in front of it stands a made-up chat, read by
// the desk's own code. Opened by a chat and by the owner, over a terminal and beside a chat alone, typing in the terminal while the chat brings pictures, tabs, the +, the edge, hide and show, a reload, an old saved space.
//   DESK_AT=48561 node desk/e2e/browser.mjs desk/e2e/side.mjs <folder> [port]      DESK_AT and the next port; PART=1 or 2: the half of it; SCALE=2: pictures at twice the density
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { opensBook } from '../docs-open.ts';
import { chatView } from '../paseo-link.ts';
import { picsBook, picturesIn } from '../pics-open.ts';
import { png } from './pics-pane.mjs';

const DESK = Number(process.env.DESK_AT ?? 48561), PORT = DESK + 1, B = `http://127.0.0.1:${PORT}`, DIR = mkdtempSync(join(tmpdir(), 'side-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what, s = 12) => { for (const end = Date.now() + s * 1000; ;) { const v = await Promise.resolve(f()).catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for ${what}`); await wait(100); } };
// A picture out of plain boxes: [left, top, width, height, colour], the last one on top.
const boxes = (w, t, ground, ...l) => png(w, t, (x, y) => l.findLast(([a, b, c, d]) => x >= a && x < a + c && y >= b && y < b + d)?.[4] ?? ground);
const WOOD = [150, 92, 48], DARK = [96, 56, 30], SKY = [120, 180, 230], GRASS = [70, 140, 70], PALE = [235, 225, 200], ROOF = [170, 60, 50];
export const FILES = {
  '/tmp/x/shed.png': boxes(1200, 800, SKY, [0, 620, 1200, 180, GRASS], [300, 300, 600, 340, WOOD], ...Array.from({ length: 10 }, (_, i) => [300 + i * 60, 300, 4, 340, DARK]), ...Array.from({ length: 12 }, (_, i) => [300 - 44 + i * 26, 300 - i * 14, 688 - i * 52, 14, ROOF]), [540, 400, 120, 240, DARK], [630, 515, 14, 14, PALE], [360, 380, 120, 100, PALE], [416, 380, 8, 100, DARK], [360, 426, 120, 8, DARK], [720, 380, 120, 100, PALE], [776, 380, 8, 100, DARK], [720, 426, 120, 8, DARK]),
  '/tmp/x/desk.png': boxes(1200, 800, [222, 214, 196], [0, 640, 1200, 160, [160, 130, 100]], [200, 380, 800, 40, WOOD], [230, 420, 40, 260, DARK], [930, 420, 40, 260, DARK], [690, 420, 240, 130, DARK], [700, 430, 220, 50, WOOD], [700, 490, 220, 50, WOOD], [460, 200, 260, 160, [40, 50, 70]], [472, 212, 236, 136, [90, 170, 220]], [575, 360, 30, 20, [40, 50, 70]], [300, 340, 50, 40, ROOF]),
  '/tmp/x/attic.png': boxes(1200, 800, [60, 50, 60], ...Array.from({ length: 20 }, (_, i) => [600 - 30 * i - 30, 100 + 30 * i, 60 * i + 60, 30, [190, 160, 120]]), [500, 320, 200, 140, [150, 200, 240]], [596, 320, 8, 140, DARK], [150, 700, 900, 30, DARK], [330, 580, 170, 120, WOOD], [360, 500, 110, 80, [180, 120, 70]], [720, 600, 190, 100, WOOD]),
};

export default async ({ go, js, shot, click, key, nap, send }) => {
  const T0 = Date.now() - 600000, SCALE = Number(process.env.SCALE ?? 1), PART = process.env.PART ?? '';
  let n = 0, turn = 't1', opensDisk = '[]', picsDisk = JSON.stringify({ since: T0 - 1000, chats: {} });
  const chats = { d1: { title: 'Plans the shed', made: T0, entries: [] } }, OUTS = [['shed-plan.md', 2140, 'The plan, step by step'], ['wood-list.csv', 880, 'What to buy'], ['shed.png', 48200, 'The shed from the front']].map(([name, size, text], i) => ({ id: `out-${String(i + 1).repeat(16)}`, at: T0 + i * 60000, name, size, text }));
  const book = opensBook({ rows: JSON.parse(opensDisk), save: (r) => { opensDisk = JSON.stringify(r); }, near: () => true }), pics = picsBook({ saved: JSON.parse(picsDisk), save: (b) => { picsDisk = JSON.stringify(b); }, want: (c, more) => book.pictures(c, more) });
  const add = (item) => { n++; chats.d1.entries.push({ seqStart: n, seqEnd: n, turnId: turn, timestamp: new Date(T0 + n * 1000).toISOString(), item }); }, say = (text) => add({ type: 'assistant_message', messageId: `m${n}`, text }), you = (text) => { turn = `t${n + 1}`; add({ type: 'user_message', messageId: `u${n}`, text }); };
  const shells = new Set(), sizes = [], LINES = '\x1b[32mshed %\x1b[0m ls\r\nattic.png   desk.png   shed-plan.md   shed.png   wood-list.csv\r\n\x1b[32mshed %\x1b[0m ', asked = new Set();   // the made-up terminal, and every size it was given
  let wants = []; const took = [];   // the documents the chat wants brought up
  const live = (u, body) => {
    const q = u.searchParams, path = u.pathname, { entries, made, title } = chats.d1;
    if (path === '/live/state') return { pid: 1, baker: '', tickets: false, load: 30, opens: [...book.list(), ...wants], machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shed', title: 'shed', path: '/work/shed', color: 'yellow', machine: 'laptop' }], agents: [{ id: 'd1', title, project: 'shed', machine: 'laptop', cwd: '/work/shed', runtime: 'claude', model: 'm', working: false, made, lead: '', subs: [], asks: [] }] };
    if (path === '/live/chat') { pics.look('d1', made, 'e', picturesIn('d1', entries, false)); const v = { ...chatView({ agent: { id: 'd1', cwd: '/work/shed', status: 'idle', model: 'm', provider: 'claude' }, entries, epoch: 'e' }), subs: [], hasOlder: false, wait: '', wrote: '' }; return q.get('v') === v.v ? null : v; }
    if (path === '/live/pictures') { if (q.has('seen')) book.looked('d1'); return { list: picturesIn('d1', entries, false) }; }
    if (path === '/live/outputs') return { list: [...OUTS].reverse(), here: true };
    if (path === '/live/opened') { const mine = wants.some((w) => w.id === body.id); took.push(body.at); if (mine) wants = wants.filter((w) => w.id !== body.id); return { ok: true, data: mine || book.opened(body.id, body.at) }; }
    if (path === '/live/term') { if (body.op === 'size') sizes.push([body.cols, body.rows]); if (body.op === 'open') asked.add(body.id); if (body.op === 'open' || body.rid) for (const s of shells) s.write(`data: ${JSON.stringify({ id: body.id, ...(body.rid ? { rid: body.rid } : {}), d: body.op === 'open' ? Buffer.from(LINES).toString('base64') : '' })}\n\n`); return { ok: true, data: {} }; }
    if (path === '/live/jobs') return []; if (path === '/live/notes') return { text: '' };
    if (path === '/live/kinds') return [{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }];
    return { ok: true, data: [] };
  };
  const desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { PATH: process.env.PATH, HOME: DIR, TMPDIR: tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: join(DIR, 'desk'), PASEO_HOME: join(DIR, 'paseo'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '2', PORT: String(DESK) } });
  const front = createServer(async (req, res) => {
    const u = new URL(req.url, B);
    if (!u.pathname.startsWith('/live/') || /^\/live\/(mac|docs|sheets|boards)$/.test(u.pathname)) { const r = request({ port: DESK, host: '127.0.0.1', path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${DESK}`, ...(req.headers.origin ? { origin: `http://127.0.0.1:${DESK}` } : {}) } }, (a) => { res.writeHead(a.statusCode, a.headers); a.pipe(res); }); r.on('error', () => res.destroy()); req.pipe(r); return; }
    if (u.pathname === '/live/term' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.write('\n'); shells.add(res); res.on('close', () => shells.delete(res)); return; }
    let text = ''; for await (const c of req) text += c;
    const pic = { '/live/pic': u.searchParams.get('path'), '/live/media': u.searchParams.get('out') === OUTS[2].id ? '/tmp/x/shed.png' : '' }[u.pathname];
    if (pic && !u.searchParams.has('look')) { const b = FILES[pic]; res.writeHead(b ? 200 : 404, { 'Content-Type': b ? 'image/png' : 'application/json', ...(b ? { 'Content-Length': b.length } : {}) }); res.end(b); return; }
    const v = live(u, text && JSON.parse(text)); res.writeHead(v === null ? 204 : 200, { 'Content-Type': 'application/json' }); res.end(v === null ? undefined : JSON.stringify(v));
  }); await new Promise((r) => front.listen(PORT, '127.0.0.1', r));

  const TA = '.apane[data-thread="d1"] textarea.ta', TERM = '[data-pane="p2"]', type = (t) => send('Input.insertText', { text: t }), size = (width, height = 1050) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: SCALE, mobile: false });
  const box = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}), b = e?.getBoundingClientRect(); return e?.checkVisibility({ visibilityProperty: true }) ? { x: Math.round(b.x), w: Math.round(b.width), r: Math.round(b.right) } : null; })()`), side = () => box('.sp-side'), chat = () => box('[data-pane="p1"]'), term = () => box(TERM);
  const tabs = () => js('[...document.querySelectorAll(".sd-h [role=tab]")].map((x) => x.querySelector(".tt").textContent + (x.getAttribute("aria-selected") === "true" ? "*" : ""))'), press = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const typedIn = () => js(`(() => { const a = document.activeElement; return a.matches('${TA}') ? 'chat' : a.closest('${TERM}') ? 'terminal' : a.closest('.sp-side') ? 'side' : a.tagName; })()`), marked = (what = 'Pictures') => js(`document.body.innerText.includes('${what} wait')`);
  const shows = (name) => until(() => js(`document.querySelector('.pp-big')?.checkVisibility() && document.querySelector('.pp-big').getAttribute('aria-label') === ${JSON.stringify(name)} && document.querySelector('.pp-big img').naturalWidth > 0`), `${name} large`);
  const saved = async (edit) => { await js(`(() => { const all = JSON.parse(localStorage['bakery.spaces.v1']), v = all['shed-main']; (${edit})(v); localStorage['bakery.spaces.v1'] = JSON.stringify(all); })()`); };
  const view = () => js(`JSON.parse(localStorage['bakery.spaces.v1'])['shed-main']`), post = async (act, b) => (await fetch(`${B}/live/${act}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) })).json();
  const PAIR = { tabs: [{ id: 't1', tree: { k: 's', id: 's1', dir: 'row', r: 0.5, a: { k: 'p', id: 'p1' }, b: { k: 'p', id: 'p2' } }, focus: 'p1', zoom: '' }], at: 0, drawer: '', panes: { p1: { id: 'p1', kind: 'agent', thread: 'd1' }, p2: { id: 'p2', kind: 'term' } } };
  const start = async (at = '/') => { await go(`${B}${at}`); if (at === '/') { await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat'); if (!(await box(TA))) await click('[data-thread="d1"]'); } await until(() => box(TA), 'its bar'); await nap(800); };
  const drag = async (sel, dx) => { const [x, y] = await js(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`), m = (type, x) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 }); await m('mousePressed', x); await m('mouseMoved', x + dx / 2); await m('mouseMoved', x + dx); await m('mouseReleased', x + dx); await nap(300); };
  try {
    await until(async () => (await fetch(`http://127.0.0.1:${DESK}/live/docs`)).ok, 'the desk', 40); await size(1725);
    const plan = (await post('docs', { op: 'new', title: 'Shed plan', project: 'shed', delta: [{ insert: 'Shed plan' }, { insert: '\n', attributes: { header: 1 } }, { insert: 'A small shed behind the house, with room for a desk.\n' }, { insert: 'Steps' }, { insert: '\n', attributes: { header: 2 } }, { insert: 'Level the ground' }, { insert: '\n', attributes: { list: 'ordered' } }, { insert: 'Set the frame' }, { insert: '\n', attributes: { list: 'ordered' } }, { insert: 'Roof first, then the walls' }, { insert: '\n', attributes: { list: 'ordered' } }, { insert: 'The attic stays open, for the long boards.\n' }] })).data.id;
    you('Can you plan a shed with a desk in it, and an attic for the boards?'); say('Yes. I start with the size:\n\n- 4 by 3 metres, one door, two windows\n- a desk along the back wall\n- an attic of half the length, open at one end\n\nI draw it next.');
    // a space as it was saved before there was a side
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.port === '${PORT}' && !localStorage['bakery.spaces.v1']) { localStorage['bakery.spaces.lean'] = '1'; localStorage['bakery.spaces.v1'] = ${JSON.stringify(JSON.stringify({ 'shed-main': PAIR }))}; }` });
    const grow = async () => { await js(`document.querySelector('.sp-bar .tgap').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`); await nap(1200); };
    await start(); await grow(); if (PART !== '2') {
    const c0 = await chat(), t0 = await term(); assert.equal(await side(), null); assert.ok(t0.x >= c0.r, 'the terminal at the right of the chat'); await until(() => asked.size && sizes.length, 'its shell'); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1300, y: 700 }); await nap(800); await shot('a-closed'); const given = sizes.length;

    // the owner types in the terminal: pictures only leave a mark on the chat. At the chat again, they open, over the terminal, and take no keyboard
    await click(`${TERM} .xterm, ${TERM} .tp`); assert.equal(await typedIn(), 'terminal'); you('Show me'); say('Here is the shed from the front.\n\n![Shed](/tmp/x/shed.png)'); await until(marked, 'the mark'); await nap(3000); assert.equal(await side(), null, 'never over the keyboard'); assert.equal(await typedIn(), 'terminal');
    await click(TA); await type('Looks '); await shows('Shed'); await type('good'); assert.equal(await js(`document.querySelector('${TA}').value`), 'Looks good'); assert.equal(await typedIn(), 'chat'); await until(async () => !(await marked()), 'the mark to go');
    let s = await side(); assert.deepEqual(await chat(), c0, 'the chat keeps its place and its width'); assert.deepEqual(await term(), t0, 'the terminal is not resized'); assert.ok(s.x >= c0.r && s.x - c0.r < 8 && s.r >= t0.r, JSON.stringify({ s, c0, t0 }));
    say('And what is in it:\n\n![Desk](/tmp/x/desk.png)\n\n![Attic](/tmp/x/attic.png)'); await until(() => js('document.querySelectorAll(".pp-s").length === 3'), 'the others'); assert.deepEqual(await tabs(), ['Pictures*']); await nap(400); await shot('b-pictures'); console.log('by a chat');

    // a document: one more tab, in front; typing in it, pictures of a later answer change nothing there
    wants = [{ id: 'w1', chat: 'd1', doc: plan }]; await until(async () => (await tabs()).length === 2, 'its tab'); await until(async () => (await tabs())[1] === 'Shed plan*', 'its name'); assert.equal(await typedIn(), 'chat'); assert.ok(took.length >= 2 && took.every((x) => x === 'screen'), JSON.stringify(took));
    const inn = (e) => js(`(() => { const f = document.querySelector('.sp-side iframe.doc-page'), d = f?.contentDocument; return d ? ${e} : null; })()`); await until(() => inn('!!d.querySelector("#ed .ql-editor")'), 'the page'); await nap(600); await shot('c-two-tabs');
    await inn('(f.focus(), d.querySelector("#ed .ql-editor").focus(), d.defaultView.getSelection().selectAllChildren(d.querySelector("#ed .ql-editor")), d.defaultView.getSelection().collapseToEnd(), true)'); await type('And '); you('Once more'); say('![Shed again](/tmp/x/shed.png)'); await until(marked, 'the mark'); await nap(2500); await type('a door.'); assert.deepEqual(await tabs(), ['Pictures', 'Shed plan*']);
    await until(() => inn('d.querySelector("#ed").textContent.includes("And a door.")'), 'its words'); await click(TA); await shows('Shed again'); assert.deepEqual(await tabs(), ['Pictures*', 'Shed plan']); assert.equal(await typedIn(), 'chat'); assert.deepEqual(await chat(), c0); console.log('tabs');

    // the +: what the chat handed over, and what can be made. A picture of it goes to the pictures
    await click('[data-k="side-plus"]'); await until(() => js('document.querySelectorAll(".k-menu .ml-r").length === 3'), 'the outputs'); assert.deepEqual(await js('[...document.querySelectorAll(".k-menu .k-mi .k-lb")].map((x) => x.textContent)'), ['Docs', 'Slides', 'Design', 'Sheets', 'Data', 'Whiteboard', '3D', 'Browser']); await nap(300); await shot('d-plus');
    await js('document.querySelector(".k-menu .ml-r [data-k=out-open]").click()'); await shows('shed.png'); assert.equal(await js('!!document.querySelector(".k-menu, .mv-o")'), false); assert.equal(await typedIn(), 'side');
    await click('[data-k="side-plus"]'); await click('[data-k="m-side-web"]'); assert.equal((await tabs()).at(-1), 'Browser*'); assert.equal(await js('document.activeElement.matches(".sp-side .web-at")'), true); await js('document.querySelector(".sd-h [aria-selected=true] .k-x").click()'); await nap(300); assert.deepEqual(await tabs(), ['Pictures', 'Shed plan*']);
    await js(`document.dispatchEvent(new CustomEvent('desk-web', { detail: 'http://127.0.0.1:${DESK}/icon.png' }))`); await until(async () => (await tabs()).length === 3, 'a page of a chat'); assert.ok(await box('.sp-side iframe.web-page:not(.doc-page)')); await js('document.querySelector(".sd-h [aria-selected=true] .k-x").click()'); console.log('plus');

    // the edge: dragged and remembered; as far as the chat and no further
    await drag('[data-k="side-edge"]', 150); s = await side(); assert.ok(Math.abs(s.w - ((await view()).side.w)) < 2); const narrow = s.w; assert.deepEqual(await term(), t0); await drag('[data-k="side-edge"]', -600); s = await side(); assert.ok(s.x >= c0.r && s.x - c0.r < 8); await drag('[data-k="side-edge"]', s.w - narrow); s = await side();
    // filled and back, hidden and back: the terminal is there as it was; the keyboard goes back to the tree
    await click('[data-k="side-full"]'); const full = await side(), win = await box('.win.space .body'); assert.ok(full.x - win.x < 3 && win.r - full.r < 3); await press('.sd-h [role=tab]'); await nap(500); await shot('f-full'); await click('[data-k="side-full"]'); assert.deepEqual(await side(), s);
    assert.equal(await js('!!document.querySelector(".sd-h [data-k=side-hide]")'), false, 'one button'); await click('[data-k="side-full"]'); await click('[data-k="side"]'); assert.equal(await side(), null, 'it closes the filled one too'); await click('[data-k="side"]'); await click('[data-k="side"]'); assert.equal(await js('document.activeElement.dataset.k'), 'side', 'the keyboard stays on it'); assert.equal(await side(), null); assert.deepEqual(await term(), t0); assert.deepEqual(sizes.slice(given), [], 'the terminal heard of no other size'); assert.equal(await js('document.querySelector("[data-k=side]").getAttribute("aria-pressed")'), 'false'); assert.notEqual(await typedIn(), 'side');
    await click('[data-k="side"]'); assert.deepEqual(await side(), s); assert.equal(await js('document.querySelector("[data-k=side]").getAttribute("aria-pressed")'), 'true'); assert.equal((await tabs()).length, 2);
    // Files beside it: both are out
    await click('[data-drawer="files"]'); const files = await box('.sp-drawer'); s = await side(); assert.ok(Math.abs(s.r - files.x) < 3, JSON.stringify({ s, files })); await click('[data-drawer="files"]');
    // a reload: as it was
    s = await side(); await start(); await until(side, 'the side'); assert.deepEqual(await side(), s); assert.deepEqual(await tabs(), ['Pictures*', 'Shed plan']); console.log('edge, full, hidden, reload');

    // closed: more of that answer opens nothing, the next answer does; closed again, its tab can come back
    await click(TA); for (let i = 0; i < 2; i++) { await js('document.querySelector(".sd-h [aria-selected=true] .k-x").click()'); await nap(300); } assert.equal(await side(), null, 'the last one shuts it'); assert.ok((await (await fetch(`${B}/live/docs?id=${plan}`)).json()).title, 'nothing is deleted');
    say('![Desk](/tmp/x/desk.png)'); await nap(4000); assert.equal(await side(), null, 'closed stays closed'); assert.equal(await marked(), false); await click(TA); you('And the attic?'); say('![Attic](/tmp/x/attic.png)'); await shows('Attic'); assert.equal(await typedIn(), 'chat'); console.log('closed');

    } if (PART === '1') { console.log('SIDE OK'); return; }
    // the chat alone: the tree gives the room, and the chat keeps 480
    let s; if (PART === '2') { you('And the attic?'); say('![Attic](/tmp/x/attic.png)'); }
    await saved(`(v) => { v.tabs[0].tree = { k: 'p', id: 'p1' }; v.tabs[0].focus = 'p1'; v.panes = { p1: v.panes.p1, p3: { id: 'p3', kind: 'pics', thread: 'd1' } }; v.side = { ids: ['p3'], at: 'p3', open: true, chat: 'd1' }; }`); await start(); await shows('Attic'); let c = await chat(); s = await side(); assert.ok(s.x >= c.r && s.x - c.r < 8 && c.w >= 480, JSON.stringify({ c, s })); await nap(300); await shot('e-alone');
    await drag('[data-k="side-edge"]', -900); c = await chat(); assert.ok(c.w >= 480 && c.w < 484, `the chat has ${c.w}`);
    // a terminal at its left: the same; and a narrow window has no room, so the owner's press fills it
    await saved(`(v) => { v.tabs[0].tree = { k: 's', id: 's1', dir: 'row', r: 0.4, a: { k: 'p', id: 'p2' }, b: { k: 'p', id: 'p1' } }; v.panes.p2 = { id: 'p2', kind: 'term' }; }`); await start(); await until(side, 'the side'); c = await chat(); s = await side(); assert.ok(s.x >= c.r && c.w >= 479, JSON.stringify({ c, s }));
    await size(1000, 800); await nap(600); assert.equal(await side(), null, 'no room'); await click('[data-k="side"]'); assert.ok((await side()).w > 480); await click('[data-k="side"]'); assert.equal(await side(), null, 'over the whole window, its button is still in reach'); await click('[data-k="side"]'); await size(1725); await nap(400); await click('[data-k="side-full"]'); console.log('alone, narrow');

    // empty: the same two groups, in the side itself
    while ((await tabs()).length) { await js('document.querySelector(".sd-h [aria-selected=true] .k-x").click()'); await nap(300); if (!(await side())) break; } await click('[data-k="side"]'); await until(() => js('document.querySelectorAll(".sd-none .ml-r").length === 3 && document.querySelectorAll(".sd-none .eb").length === 8'), 'the two groups'); await nap(300); await shot('g-empty');

    // a space saved before there was a side, its pictures between the chat and the terminal: they go into the side, and the two share the room as if the pictures had been closed
    await saved(`(v) => { v.tabs = ${JSON.stringify(PAIR.tabs)}; v.at = 0; v.panes = ${JSON.stringify(PAIR.panes)}; v.side = { ids: [], at: '', open: false }; }`); await start(); const c2 = await chat(), t2 = await term(); assert.ok(c2 && t2); assert.equal(await side(), null);
    await saved(`(v) => { v.tabs[0].tree = { k: 's', id: 's1', dir: 'row', r: 0.5, a: { k: 'p', id: 'p1' }, b: { k: 's', id: 's2', dir: 'row', r: 0.5, a: { k: 'p', id: 'p3' }, b: { k: 'p', id: 'p2' } } }; v.panes.p3 = { id: 'p3', kind: 'pics', thread: 'd1' }; delete v.side; }`); await start(); await shows('Attic');
    assert.deepEqual([await chat(), await term()], [c2, t2]); assert.deepEqual(await tabs(), ['Pictures*']); assert.ok((await side()).x >= c2.r); await click('[data-k="side"]'); assert.deepEqual([await chat(), await term()], [c2, t2]); await start(); assert.equal(await side(), null, 'once: hidden stays hidden'); console.log('from before');

    // a document that the owner has in the tree, in a space that has a side, stays there
    await saved(`(v) => { v.tabs[0].tree = { k: 's', id: 's1', dir: 'row', r: 0.5, a: { k: 'p', id: 'p1' }, b: { k: 'p', id: 'p9' } }; delete v.panes.p2; v.panes.p9 = { id: 'p9', kind: 'doc', doc: '${plan}' }; v.side = { ids: [], at: '', open: false }; }`); await start(); await until(() => box('[data-pane="p9"]'), 'its pane'); wants = [{ id: 'w2', chat: 'd1', doc: plan }]; await until(() => !wants.length, 'it is taken'); await nap(500); assert.equal(await side(), null); assert.equal(await js('document.querySelectorAll("iframe.doc-page").length'), 1); console.log('in the tree');

    // the project window: the button of its rail, and a chat that brings a document
    await saved(`(v) => { v.tabs = ${JSON.stringify([{ ...PAIR.tabs[0], name: 'Code' }])}; v.panes = ${JSON.stringify(PAIR.panes)}; v.side = undefined; }`); await start('/?project=shed'); const c1 = await chat(), t1 = await term(); assert.ok(c1 && t1); await click(TA); wants = [{ id: 'w3', chat: 'd1', doc: plan }]; await until(side, 'the side'); s = await side(); assert.deepEqual([await chat(), await term()], [c1, t1]); assert.ok(s.x >= c1.r); assert.equal(await js('document.querySelector("[data-k=rail-outputs]").getAttribute("aria-pressed")'), 'true'); await nap(1200); await shot('h-project');
    await click('[data-k="rail-outputs"]'); assert.equal(await side(), null); await click('[data-k="rail-outputs"]'); assert.ok(await side()); assert.ok(await box('.ps-drawer'), 'Files stays'); console.log('project window');
    console.log('SIDE OK');
  } catch (e) { await shot('side-failed'); throw e; } finally { desk.kill(); front.closeAllConnections(); front.close(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
