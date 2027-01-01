// Steps for browser.mjs: the controls of a picture, and the one button of each side. A desk of its own gives the page; in front of it stands a made-up chat, read by the desk's own code (chatView, pics-open.ts, pic-path.ts).
// Copied as a PNG, its path, saved as it is and as three kinds, a drawing, a picture that moves, bytes without a file, the menu in each place, what fails says so; then the left button, its menu, and its edge.
//   DESK_AT=48581 node desk/e2e/browser.mjs desk/e2e/pic-tools.mjs <folder> [port]      DESK_AT and the next port; SCALE=2: pictures at twice the density
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chatView, picOf } from '../paseo-link.ts';
import { namedIn } from '../pic-path.ts';
import { picturesIn } from '../pics-open.ts';
import { FILES } from './side.mjs';

const DESK = Number(process.env.DESK_AT ?? 48581), PORT = DESK + 1, B = `http://127.0.0.1:${PORT}`, DIR = mkdtempSync(join(tmpdir(), 'pic-tools-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what, s = 12) => { for (const end = Date.now() + s * 1000; ;) { const v = await Promise.resolve(f()).catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for ${what}`); await wait(100); } };
// A drawing that says no size of its own, see-through but for its middle; and two pictures of one point, red and then green.
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><rect x="20" y="10" width="20" height="20" fill="#00f"/></svg>');
const frame = (i) => [0x21, 0xf9, 4, 0, 5, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, i ? 0x4c : 0x44, 1, 0], GIF = Buffer.from([...Buffer.from('GIF89a'), 1, 0, 1, 0, 0x80, 0, 0, 255, 0, 0, 0, 255, 0, 0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0, ...frame(0), ...frame(1), 0x3b]);
const ALL = { ...FILES, '/tmp/x/plan.svg': SVG, '/tmp/x/lamp.gif': GIF }, kind = (f) => (f.endsWith('.svg') ? 'image/svg+xml' : f.endsWith('.gif') ? 'image/gif' : 'image/png');
const HEADS = { png: '89504e470d0a1a0a', jpg: 'ffd8ff', webp: '52494646' };

export default async ({ go, js, shot, click, key, nap, send }) => {
  const SCALE = Number(process.env.SCALE ?? 1), T0 = Date.now() - 600000, OUT = `out-${'1'.repeat(16)}`, SHOW = `show-${'2'.repeat(16)}`, entries = []; let n = 0, here = true, gone = false; const shown = [];
  const add = (item) => { n++; entries.push({ seqStart: n, seqEnd: n, turnId: 't1', timestamp: new Date(T0 + n * 1000).toISOString(), item }); }, tool = (name, input, output) => add({ type: 'tool_call', callId: `c${n}`, name, status: 'completed', error: null, detail: { type: 'unknown', input, output } });
  add({ type: 'user_message', messageId: 'u1', text: 'Can you draw the shed, and the desk that goes in it?', images: [{ id: 'i1', fileName: 'idea.png', mimeType: 'image/png', path: '/tmp/x/attic.png' }] });
  add({ type: 'assistant_message', messageId: 'm1', text: 'Here is the shed from the front.\n\n![The shed](/tmp/x/shed.png)' });
  tool('mcp__paseo__bakery_show', { picture: '/tmp/x/desk.png' }, SHOW); tool('mcp__paseo__bakery_output', { file: 'made/attic.png', text: 'The attic, for the long boards' }, `${OUT} 48200 attic.png\nThe attic, for the long boards`);
  add({ type: 'assistant_message', messageId: 'm2', text: '![plan](/tmp/x/plan.svg)\n\n![lamp](/tmp/x/lamp.gif)' }); tool('Shot', {}, [{ type: 'image', data: FILES['/tmp/x/desk.png'].toString('base64'), mimeType: 'image/png' }]);
  const machine = (id, title, k) => ({ id, title, kind: k, online: true }), project = (id, m, color) => ({ id, title: id.split('@')[0], path: `/work/${id.split('@')[0]}`, color, machine: m }), agent = (id, title, p, m) => ({ id, title, project: p, machine: m, cwd: `/work/${p.split('@')[0]}`, runtime: 'claude', model: 'm', working: false, made: T0, lead: '', subs: [], asks: [] });
  const live = (u, b) => {
    const q = u.searchParams, path = u.pathname;
    if (path === '/live/state') return { pid: 1, baker: '', tickets: false, load: 30, opens: [], machines: [machine('laptop', 'Desk', 'laptop'), machine('s', 'Shed', 'mini'), machine('a', 'Attic', 'server')], projects: [project('garden', 'laptop', 'yellow'), project('tools@Shed', 's', 'green'), project('boxes@Attic', 'a', 'cyan')], agents: [agent('d1', 'Draws the shed', 'garden', 'laptop'), agent('d2', 'Sorts the nails', 'tools@Shed', 's'), agent('d3', 'Counts the boxes', 'boxes@Attic', 'a')] };
    if (path === '/live/chat') { const v = { ...chatView({ agent: { id: q.get('id'), cwd: '/work/garden', status: 'idle', model: 'm', provider: 'claude' }, entries: q.get('id') === 'd1' ? entries : [], epoch: 'e' }), subs: [], hasOlder: false, wait: '', wrote: '' }; return q.get('v') === v.v ? null : v; }
    if (path === '/live/pictures') return { list: picturesIn('d1', entries, false) };
    if (path === '/live/outputs') return { here, list: [{ id: OUT, at: T0, name: 'attic.png', size: 48200, text: 'The attic, for the long boards' }, { id: `out-${'3'.repeat(16)}`, at: T0, name: 'wood-list.csv', size: 880, text: 'What to buy' }] };
    if (path === '/live/reveal' && b.say) { const x = namedIn(b.id, entries, false, b.pic); return x ? { ok: true, data: { path: 'out' in x ? '/work/garden/made/attic.png' : x.path, here } } : { ok: false, error: 'No file' }; }
    if (path === '/live/reveal') { shown.push(b); return { ok: true }; }
    if (path === '/live/jobs') return []; if (path === '/live/notes') return { text: '' };
    if (path === '/live/kinds') return [{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }];
    return { ok: true, data: [] };
  };
  const desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { PATH: process.env.PATH, HOME: DIR, TMPDIR: tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: join(DIR, 'desk'), PASEO_HOME: join(DIR, 'paseo'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '2', PORT: String(DESK) } });
  const front = createServer(async (req, res) => {
    const u = new URL(req.url, B), q = u.searchParams;
    if (!u.pathname.startsWith('/live/') || u.pathname === '/live/mac') { const r = request({ port: DESK, host: '127.0.0.1', path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${DESK}` } }, (a) => { res.writeHead(a.statusCode, a.headers); a.pipe(res); }); r.on('error', () => res.destroy()); req.pipe(r); return; }
    let text = ''; for await (const c of req) text += c;
    const kept = q.get('key') && picOf(q.get('key')), file = { '/live/pic': kept?.path ?? q.get('path'), '/live/show': '/tmp/x/desk.png', '/live/media': q.get('out') === OUT ? '/tmp/x/attic.png' : '' }[u.pathname];
    if (file || kept) { const b = gone ? null : kept?.data ?? ALL[file]; res.writeHead(b ? 200 : 404, { 'Content-Type': b ? (kept?.data ? kept.type : kind(file)) : 'application/json', ...(b ? { 'Content-Length': b.length } : {}) }); res.end(b); return; }
    const v = live(u, text && JSON.parse(text)); res.writeHead(v === null ? 204 : 200, { 'Content-Type': 'application/json' }); res.end(v === null ? undefined : JSON.stringify(v));
  }); await new Promise((r) => front.listen(PORT, '127.0.0.1', r));

  const size = (width, height = 1000) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: SCALE, mobile: false });
  const mid = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
  const right = async (sel) => { const [x, y] = await mid(sel), p = { x, y, button: 'right', buttons: 2, clickCount: 1 }; await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, buttons: 0 }); };
  const rows = () => js('[...document.querySelectorAll(".k-menu .k-mi .k-lb")].map((x) => x.textContent)'), menuOn = async (sel) => { await right(sel); await until(async () => (await rows()).length, `the menu of ${sel}`); await nap(150); return rows(); }, shut = async () => { await key('Escape', 27); await until(async () => !(await rows()).length, 'the menu to go'); };
  // what lies on the clipboard, as a PNG: its first bytes, its size and the colour of one point
  const copied = (x = 0, y = 0) => js(`(async () => { const [i] = await navigator.clipboard.read(), b = await i.getType('image/png'), m = await createImageBitmap(b), c = new OffscreenCanvas(m.width, m.height).getContext('2d'); c.drawImage(m, 0, 0); return { head: [...new Uint8Array(await b.slice(0, 8).arrayBuffer())].map((v) => v.toString(16).padStart(2, '0')).join(''), w: m.width, h: m.height, at: [...c.getImageData(${x}, ${y}, 1, 1).data] }; })().catch(() => null)`);
  const wipe = () => js('navigator.clipboard.writeText("nothing").then(() => true)'), words = () => js('navigator.clipboard.readText()');
  // The headless shell ends every download by itself. So the page's own press on the link is taken down: its name, and the bytes behind it.
  const saved = async (name) => { const g = await until(() => js('globalThis.got?.shift()'), name); assert.equal(g[0], name); return Buffer.from(g[1], 'base64'); };
  const links = () => js(`(() => { globalThis.got = []; HTMLAnchorElement.prototype.click = function () { const name = this.download; void fetch(this.href).then((r) => r.arrayBuffer()).then((b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); got.push([name, btoa(s)]); }); }; })()`);
  const pick = async (src) => { await js(`document.querySelector('.pp-s[data-src*="${src}"]').click()`); await until(() => js(`(() => { const i = document.querySelector('.pp-big img'); return i.getAttribute('src').includes(${JSON.stringify(src)}) && i.complete && i.naturalWidth > 0; })()`), `${src} large`); await nap(200); };
  const tick = (k) => until(() => js(`document.querySelector('[data-k="${k}"]').textContent === '✓'`), `the tick of ${k}`, 4), act = async (k) => { await click(`.pp-tools [data-k="${k}"]`); };
  const sideW = () => js('(() => { const e = document.querySelector("#side"); return e.hidden ? 0 : Math.round(e.getBoundingClientRect().width); })()'), pressed = (k) => js(`document.querySelector('[data-k="${k}"]').getAttribute('aria-pressed')`), held = () => js('document.activeElement.dataset.k');
  try {
    await until(async () => (await fetch(`http://127.0.0.1:${DESK}/`)).ok, 'the desk', 40); await size(1600);
    await send('Browser.grantPermissions', { origin: B, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await go(`${B}/`); await links(); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat'); await click('[data-thread="d1"]'); await until(() => js('document.querySelectorAll(".apane .pic").length >= 5'), 'its pictures'); await js(`document.querySelector('.sp-bar .tgap').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`); await nap(1200);

    // the one button of the right side: pressed, and pressed again, the keyboard on it
    assert.equal(await pressed('side'), 'false'); const off = await js('document.querySelector("[data-k=side]").innerHTML'); await click('[data-k="side"]'); assert.equal(await pressed('side'), 'true'); assert.equal(await held(), 'side'); assert.notEqual(await js('document.querySelector("[data-k=side]").innerHTML'), off, 'another picture'); await click('[data-k="side"]'); assert.equal(await pressed('side'), 'false'); assert.equal(await js('document.querySelector("[data-k=side]").innerHTML'), off); assert.equal(await held(), 'side'); await nap(300); await shot('4-both-closed-right');
    await js('document.querySelector(".apane .md .pic").click()'); await until(() => js('document.querySelector(".pp-big img")?.naturalWidth === 1200'), 'the picture large'); await nap(400);

    // the buttons beside its name
    assert.deepEqual(await js('[...document.querySelectorAll(".pp-tools button")].map((b) => b.title)'), ['Copy image', 'Copy path', 'Save', 'More']);
    assert.ok(await js('(() => { const t = document.querySelector(".pp-tools").getBoundingClientRect(), n = document.querySelector(".p-pics .dir").getBoundingClientRect(), s = document.querySelector(".sp-side").getBoundingClientRect(); return t.left >= n.right && t.right <= s.right && Math.abs((t.top + t.bottom) - (n.top + n.bottom)) < 6; })()'), 'in the row of its name');
    await shot('1-controls'); await act('pic-copy'); let c = await until(() => copied(), 'the copied picture'); assert.deepEqual([c.head, c.w, c.h, c.at], [HEADS.png, 1200, 800, [120, 180, 230, 255]]); await nap(1300); assert.equal(await js('document.querySelector("[data-k=pic-copy]").textContent'), '', 'the tick went');
    await js('document.querySelector(".pp-tools [data-k=pic-path]").click()'); await tick('pic-path'); assert.equal(await words(), '/tmp/x/shed.png');
    await act('pic-save'); assert.ok((await saved('shed.png')).equals(FILES['/tmp/x/shed.png']), 'the very bytes'); console.log('buttons');

    // its menu: no row for what it is already; three conversions, the right first bytes and the true size
    await act('pic-more'); await until(async () => (await rows()).length, 'the menu'); await nap(200); assert.deepEqual(await rows(), ['Copy image', 'Copy path', 'Save', 'Save as JPEG', 'Save as WebP', 'Show in Finder']); await shot('2-menu'); await act('pic-more'); assert.deepEqual(await rows(), [], 'its own button closes it');
    const as = async (k, name) => { await menuOn('.pp-big'); await click(`[data-k="m-pic-${k}"]`); const b = await saved(name); assert.ok(b.toString('hex', 0, 12).startsWith(HEADS[name.split('.').pop()]), `${name} begins ${b.toString('hex', 0, 12)}`); await until(async () => !(await rows()).length, 'the menu to go'); return js(`(async () => { const b = await (await fetch('data:;base64,${b.toString('base64')}')).blob(), m = await createImageBitmap(b), c = new OffscreenCanvas(m.width, m.height).getContext('2d'); c.drawImage(m, 0, 0); return [m.width, m.height, ...c.getImageData(0, 0, 1, 1).data]; })()`); };
    assert.deepEqual((await as('jpeg', 'shed.jpg')).slice(0, 2), [1200, 800]); assert.equal((await as('webp', 'shed.webp'))[0], 1200);
    await pick('plan.svg'); assert.deepEqual(await menuOn('.pp-big'), ['Copy image', 'Copy path', 'Save', 'Save as PNG', 'Save as JPEG', 'Save as WebP', 'Show in Finder']); await shut();
    assert.deepEqual(await as('png', 'plan.png'), [60 * Math.max(2, SCALE), 40 * Math.max(2, SCALE), 0, 0, 0, 0], 'a drawing: twice its size, still see-through'); { const p = await as('jpeg', 'plan.jpg'); assert.ok(p.slice(2, 5).every((v) => v > 250), `white under it: ${p}`); }
    await pick('lamp.gif'); await wipe(); await act('pic-copy'); c = await until(() => copied(), 'the copied lamp'); assert.deepEqual([c.w, c.h, c.at], [1, 1, [255, 0, 0, 255]], 'the first picture of one that moves'); console.log('menu and kinds');

    // the same menu in each place, by the picture under the press; of another machine nothing to show in Finder
    const ROWS = ['Copy image', 'Copy path', 'Save', 'Save as JPEG', 'Save as WebP'];
    for (const [sel, path] of [[`.pp-s[data-src*="${SHOW}"]`, '/tmp/x/desk.png'], ['.apane .md .pic', '/tmp/x/shed.png'], ['.apane .pic[title="idea.png"]', '/tmp/x/attic.png'], ['.apane .mo-p', '/work/garden/made/attic.png']]) { assert.deepEqual(await menuOn(sel), [...ROWS, 'Show in Finder'], sel); await wipe(); await js('document.querySelector("[data-k=m-pic-path]").click()'); await until(async () => (await words()) === path, `the path of ${sel}`); await until(async () => !(await rows()).length, 'the menu to go'); }
    await menuOn('.apane .mo-p'); await click('[data-k="m-pic-finder"]'); await until(() => shown.length, 'Finder'); assert.deepEqual(shown, [{ id: 'd1', pic: `/live/media?id=d1&out=${OUT}` }]); await nap(900);
    await click('[data-k="side-plus"]'); await until(() => js('!!document.querySelector(".k-menu .ml-r")'), 'the outputs'); here = false; assert.deepEqual(await (async () => { await right('.ml-r'); await until(async () => (await rows())[0] === 'Copy image', 'the menu of a row'); return rows(); })(), ROWS, 'on another machine'); here = true; await shut();
    // bytes that a tool gave back have no file: no row for a path
    assert.deepEqual(await menuOn('.apane .pics .pic[title="Picture"] img[src*="key="]'), ['Copy image', 'Save', 'Save as JPEG', 'Save as WebP']); await shut(); console.log('places');

    // what fails says so
    gone = true; await act('pic-copy'); await until(() => js('document.querySelector(".pp-err").textContent === "Picture is gone"'), 'why'); gone = false; console.log('says so');

    // the one button of the sidebar: the rail and back, the keyboard on it; its menu; into the task bar and back to what it was
    await pick(SHOW); await until(() => js('!document.querySelector(".pp-err").textContent'), 'the word to go'); const wide = await sideW(); assert.ok(wide > 200); assert.equal(await pressed('fold'), 'true'); await js('document.activeElement.blur()'); await nap(200); await shot('3-both-open');
    const spot = await mid('[data-k="fold"]'), same = () => js(`document.elementFromPoint(${spot[0]}, ${spot[1]}).closest('button')?.dataset.k`); await click('[data-k="fold"]'); assert.equal(await sideW(), 56); assert.equal(await same(), 'fold', 'it lies under the pointer still'); assert.equal(await pressed('fold'), 'false'); assert.equal(await held(), 'fold'); await click('[data-k="side"]'); await js('document.activeElement.blur()'); await nap(400); await shot('4-both-closed'); await click('[data-k="side"]'); await click('[data-k="fold"]'); assert.equal(await sideW(), wide); assert.equal(await held(), 'fold');
    assert.deepEqual(await menuOn('[data-k="fold"]'), ['Full', 'Icons', 'Hidden']); assert.equal(await js('document.querySelector(".k-menu [aria-checked=true]").textContent'), 'Full'); await shot('5-left-menu'); await click('[data-k="m-fold-rail"]'); assert.equal(await sideW(), 56); assert.equal(await held(), 'fold', 'the keyboard comes back to it');
    await menuOn('[data-k="fold"]'); await click('[data-k="m-fold-bar"]'); await nap(500); assert.equal(await sideW(), 0); await click('#spaces'); await nap(500); assert.equal(await sideW(), 56, 'as it was before');
    // its edge: out of the rail, and back into it, in one drag each
    const drag = async (to) => { const [x, y] = await js('(() => { const b = document.querySelector("#side .edge").getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()'), m = (type, x) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 }); await m('mousePressed', x); await m('mouseMoved', (x + to) / 2); await m('mouseMoved', to); await m('mouseReleased', to); await nap(400); };
    await drag(310); assert.ok(Math.abs(await sideW() - 302) < 12, `drawn out to ${await sideW()}`); await drag(40); assert.equal(await sideW(), 56, 'snapped to the rail'); await drag(272); assert.ok(await sideW() > 250); console.log('left side');
    console.log('PIC TOOLS OK');
  } catch (e) { await shot('pic-tools-failed'); throw e; } finally { desk.kill(); front.closeAllConnections(); front.close(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
