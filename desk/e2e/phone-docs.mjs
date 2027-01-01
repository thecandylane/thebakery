// Steps for browser.mjs: documents on a phone. The page, the door and the documents are the real ones, in a folder of their own; the rest of the desk behind the door and Tailscale are made up, and so is every word.
// The list, search, reading, Edit with its keys, the Mac writing at the same time, the line lost and back, the page gone before the Mac had it all, a new one with its title.
// node desk/e2e/browser.mjs desk/e2e/phone-docs.mjs <folder> [port]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createServer as createFront } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { boardsIn } from '../boards.ts';
import { dataIn } from '../data.ts';
import { docsIn } from '../docs.ts';
import { notesIn } from '../notes.ts';
import { sheetsIn } from '../sheets.ts';
import { slidesIn } from '../slides.ts';
import { designsIn } from '../designs.ts';
import { modelsIn } from '../solids.ts';
import { phoneDoor } from '../phone-door.ts';
import { way } from './phone-ways.mjs';

const NAME = 'mac.localhost', on = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));
// The page, its door and the papers of a Mac of their own, behind a front as Tailscale puts one up. line.down: it is cut; line.deaf: what is sent arrives, and its answer does not.
// live: what the made-up rest of the desk says to a call, { json } or { bytes, type }; none: the usual nothing.
export async function phonePlace(live = () => null) {
  const dir = mkdtempSync(join(tmpdir(), 'pd-')), logs = [], docs = docsIn(dir), notes = notesIn(dir), sheets = sheetsIn(dir), looks = dataIn(dir, { pick: async () => [], out: async () => null, sheet: async () => { throw new Error('not here'); } }), boards = boardsIn(dir, { out: async () => null }), decks = slidesIn(dir, { out: async () => null }), builds = modelsIn(dir, { out: async () => null }), sketches = designsIn(dir, { out: async () => null });
  const state = { pid: 1, baker: '', load: 1, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'red', machine: 'laptop' }], agents: [] };
  const page = createDevServer(join(import.meta.dirname, '../../client')), desk = createServer(async (q, r) => {
    if (!q.url.startsWith('/live/')) { page.emit('request', q, r); return; }
    if (q.url.split('?')[0] === '/live/docs') { void docs.serve(q, r, `http://${q.headers.host}`); return; }
    if (q.url.split('?')[0] === '/live/notes') { void notes.serve(q, r, `http://${q.headers.host}`); return; }
    if (q.url.split('?')[0] === '/live/sheets') { void sheets.serve(q, r, `http://${q.headers.host}`); return; }
    if (q.url.split('?')[0] === '/live/boards') { void boards.serve(q, r, `http://${q.headers.host}`); return; }
    if (q.url.split('?')[0] === '/live/slides') { void decks.serve(q, r, `http://${q.headers.host}`); return; }
    if (q.url.split('?')[0] === '/live/designs') { void sketches.serve(q, r, `http://${q.headers.host}`); return; }
    if (q.url.split('?')[0] === '/live/solids') { void builds.serve(q, r, `http://${q.headers.host}`); return; }
    if (q.url.split('?')[0] === '/live/data') { void looks.serve(q, r, `http://${q.headers.host}`); return; }
    for await (const _ of q) { /* not looked at */ }
    const own = live(new URL(q.url, 'http://desk'), state); if (own) { r.writeHead(own.status ?? 200, { 'Content-Type': own.type ?? 'application/json' }); r.end(own.bytes ?? JSON.stringify(own.json)); return; }
    r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(q.url === '/live/state' ? state : q.url.startsWith('/live/kinds') ? [] : { ok: true, data: [] }));
  });
  const behind = await on(desk), spare = createServer(), port = await on(spare); await new Promise((r) => spare.close(r));
  const door = phoneDoor({ data: dir, desk: behind, port, pass: () => ({}), log: (l) => logs.push(l), docs: true,
    tailscale: async (a) => JSON.stringify(a[0] === 'status' ? { Self: { DNSName: NAME } } : { TCP: { [port]: { HTTPS: true } }, Web: { [`${NAME}:${port}`]: { Handlers: { '/': { Proxy: `http://127.0.0.1:${port}` } } } } }) });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', `/CN=${NAME}`, '-addext', `subjectAltName=DNS:${NAME}`, '-keyout', join(dir, 'k'), '-out', join(dir, 'c')], { stdio: 'ignore' });
  const line = { down: false, deaf: false };
  const front = createFront({ key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }, (q, r) => {
    if (line.down && q.url.startsWith('/live/')) { q.socket.destroy(); return; }
    const h = { ...q.headers, host: `${NAME}:${port}`, 'tailscale-user-login': 'owner@example.com' }; if (h.origin === `https://${NAME}:${outside}`) h.origin = `https://${NAME}:${port}`;
    const to = request({ host: '127.0.0.1', port, path: q.url, method: q.method, headers: h }, (m) => { if (line.deaf && q.method === 'POST') { m.resume(); r.destroy(); return; } r.writeHead(m.statusCode, m.headers); m.pipe(r); m.on('error', () => r.destroy()); r.on('close', () => to.destroy()); }); to.on('error', () => r.destroy()); q.pipe(to);
  }), outside = await on(front), url = `https://${NAME}:${outside}/`;
  return { docs, notes, sheets, looks, boards, decks, builds, sketches, dir, door, front, logs, url, line, end() { door.stop(); for (const s of [front, desk]) { s.close(); s.closeAllConnections(); } rmSync(dir, { recursive: true, force: true }); } };
}
// The page of a phone, let in.
export async function phoneIn({ go, js, send }, { door, url }, wait) {
  await send('Security.setIgnoreCertificateErrors', { ignore: true }); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `globalThis.refused = []; document.addEventListener('securitypolicyviolation', (e) => refused.push(e.violatedDirective + ' ' + e.blockedURI)); Object.defineProperty(navigator, 'standalone', { value: true })` });
  await door.act({ op: 'on' }); const { code } = await door.act({ op: 'add' }); await go(url); await js(`document.getElementById('code').value = '${code}'; document.querySelector('form button').click()`);
  await wait('the page', () => js(`!!document.querySelector('.ph-hd [data-k=menu]')`));
}

export default async ({ go, js, shot, click, nap, send }) => {
  const at = await phonePlace(), { docs, front, logs, url, line } = at;
  const sub = () => js(`document.querySelector('.ph-doc .ph-ti small')?.textContent ?? ''`), shown = () => js(`document.querySelector('.ph-doc .ql-editor')?.innerText ?? ''`);
  const wait = async (what, f) => { for (let i = 0; i < 120; i++) { if (await f()) return; await nap(100); } await shot('phone-docs-stuck'); assert.fail(`waited for ${what}: ${await sub()} | ${await js('document.body.innerText.slice(0, 600)')} | ${logs.join(' | ')}`); };
  const text = async (id) => (await docs.one(id)).delta.map((o) => (typeof o.insert === 'string' ? o.insert : '*')).join(''), type = (t) => send('Input.insertText', { text: t }), key = (k) => js(`document.querySelector('[data-key="${k}"]').click()`);
  const enter = () => send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }).then(() => send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }));
  const end = () => js(`(() => { const e = document.querySelector('.ph-doc .ql-editor'), r = document.createRange(); r.selectNodeContents(e.lastElementChild); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); })()`);
  const back = async () => { await js(`document.querySelector('.ph-hd [data-k=back]').click()`); await wait('the list', () => js(`!!document.querySelector('.ph-page [type=search]') && !document.querySelector('.ph-doc')`)); };
  try {
    const trip = await docs.make({ title: 'Trip to the lake', delta: [{ insert: 'Trip' }, { insert: '\n', attributes: { header: 1 } }, { insert: 'We leave on ' }, { insert: 'Friday', attributes: { bold: true } }, { insert: ' with the ' }, { insert: 'map', attributes: { link: 'https://lake.example/map' } }, { insert: '.\ntent' }, { insert: '\n', attributes: { list: 'unchecked' } }, { insert: 'The end\n' }] }); await docs.make({ title: 'Pies', delta: [{ insert: 'Apples\n' }] });
    await phoneIn({ go, js, send }, at, wait); assert.equal(await js(`performance.getEntriesByType('resource').some((e) => /quill|docs/.test(e.name))`), false, 'nothing of it at the start');
    await js(`document.querySelector('.ph-hd [data-k=menu]').click()`); await wait('the entry', () => js(`!!document.querySelector('[data-k=docs]')`)); await shot('phone-docs-entry'); await click('[data-k=docs]');

    // the list, and search in the words
    await wait('two of them', () => js(`document.querySelectorAll('[data-doc]').length === 2`)); await shot('phone-docs-list'); await js(`(() => { const q = document.querySelector('[type=search]'); q.value = 'friday'; q.dispatchEvent(new Event('input')); })()`);
    await wait('the one', () => js(`document.querySelectorAll('[data-doc]').length === 1`)); await click(`[data-doc="${trip.id}"]`);

    // to read: nothing can be typed, and no keyboard comes
    await wait('the words', async () => (await shown()).includes('We leave on Friday')); await nap(300); await shot('phone-docs-read');
    assert.equal(await js(`document.querySelector('.ph-doc h1').textContent`), 'Trip to the lake'); assert.equal(await js(`document.querySelector('.ph-doc .ql-editor').contentEditable`), 'false'); assert.ok(await js(`document.documentElement.scrollWidth <= innerWidth && parseFloat(getComputedStyle(document.querySelector('.ph-doc .ql-editor')).fontSize) >= 16`), 'it fits, and Safari does not zoom');

    // to change: words, a mark, a list; the Mac writes in it at the same time
    await click('[data-k=edit]'); await wait('the keys', () => js(`!document.querySelector('.ph-tks').hidden && document.activeElement.classList.contains('ql-editor')`)); assert.ok(await js(`Math.min(...[...document.querySelectorAll('.ph-tk')].map((b) => b.getBoundingClientRect().height)) >= 44`));
    await end(); await enter(); await key('Bold'); assert.equal(await js(`document.querySelector('[data-key=Bold]').getAttribute('aria-pressed')`), 'true'); await type('Bring bread'); await key('List'); await shot('phone-docs-edit');
    const d = await docs.one(trip.id); await docs.save({ id: d.id, rev: d.rev, key: 'mac.1', delta: [{ insert: 'From the Mac\n' }, ...d.delta], change: [{ insert: 'From the Mac\n' }] });
    await wait('both', async () => { const t = await text(trip.id); return t.startsWith('From the Mac\nTrip\n') && t.endsWith('The end\nBring bread\n') && (await shown()).includes('From the Mac'); });
    const last = (await docs.one(trip.id)).delta.slice(-2); assert.deepEqual(last, [{ insert: 'Bring bread', attributes: { bold: true } }, { insert: '\n', attributes: { list: 'bullet' } }]); await wait('it says so', async () => /^Saved \d\d:\d\d$/.test(await sub()));

    // the line goes while it is typed in, and the document is left: what was typed is there again, and goes to the Mac when it can
    line.down = true; front.closeAllConnections(); await type(' and jam'); await wait('it says so', async () => (await sub()) === 'Not saved yet'); await back(); assert.ok(!(await text(trip.id)).includes('jam'));
    line.down = false; await wait('the row', () => js(`!!document.querySelector('[data-doc="${trip.id}"]')`)); await click(`[data-doc="${trip.id}"]`); await wait('it is there', async () => (await shown()).includes('Bring bread and jam') && (await text(trip.id)).includes('Bring bread and jam'));
    // what was typed arrives but its answer does not, and the page itself goes: it is sent again and stands there once
    await click('[data-k=edit]'); await end(); line.deaf = true; await type(' and tea'); await wait('not saved', async () => (await sub()) === 'Not saved yet'); await send('Page.navigate', { url: 'about:blank' }); await nap(300); line.deaf = false; assert.ok((await text(trip.id)).includes('jam and tea'), 'it did arrive'); await go(url);
    await wait('the page again', () => js(`!!document.querySelector('.ph-page')`)); await js(way('[data-k=docs]')); await wait('the draft is done with', () => js(`!Object.keys(localStorage).some((k) => k.startsWith('bakery.docs.draft'))`)); assert.equal((await text(trip.id)).split('and tea').length, 2, 'once');

    // a new one, with its title
    await wait('the list', () => js(`!!document.querySelector('[data-k=plus]') && !document.querySelector('.ph-doc')`)); await click('[data-k=plus]'); await wait('it opens', async () => !!(await js(`document.querySelector('.ph-doc .sheet')?.hidden === false`))); await click('[data-k=edit]');
    await js(`(() => { const t = document.querySelector('.ph-doc .ph-in'); t.value = 'Shopping'; t.dispatchEvent(new Event('change')); })()`); await end(); await type('Milk'); await click('[data-k=edit]'); await wait('it is kept', async () => { const n = docs.list().find((x) => x.title === 'Shopping'); return n && (await text(n.id)) === 'Milk\n'; });
    assert.equal(await js(`document.querySelector('.ph-doc h1').textContent`), 'Shopping'); await back(); await wait('three', () => js(`document.querySelectorAll('[data-doc]').length === 3`));
    assert.deepEqual(await js('refused'), [], 'the page works under the door\'s policy'); assert.ok(!/Trip|bread|Shopping|friday/i.test(logs.join('\n')), 'nothing of it is in the log');
    console.log('PHONE DOCS OK', logs.length, 'lines in the log');
  } finally { at.end(); }
};
