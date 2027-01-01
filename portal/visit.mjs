// One visit to the portal, for desk/e2e/browser.mjs (portal.check.ts starts it). SIZE: desktop or phone; AT: where the folder is served.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { SIZE, AT } = process.env, phone = SIZE === 'phone';
export default async ({ js, shot, click, nap, send, seen }) => {
  const until = async (what, code, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await nap(100)) if (await js(`!!(${code})`)) return; await shot(`failed-${SIZE}`); assert.fail(`${what}: ${await js('document.body.innerText.slice(0, 900)')}`); };
  const frame = (id) => `document.querySelector('iframe[src*="windows/${id}"]')?.contentDocument`;
  const has = (text, root = 'document') => `${root}?.body?.innerText.includes(${JSON.stringify(text)})`;
  if (phone) { await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
  else await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  // A usual line, not the machine itself: 20 Mbit/s and 40 ms.
  await send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 2.5e6, uploadThroughput: 1e6 });
  // Usable: the projects are listed and the card that waits can be answered.
  const ready = phone ? has('Commit the shopping list?') : `document.querySelector('[data-project]') && ${has('Commit the shopping list?', frame('needs'))}`;
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (parent === window) { const t = setInterval(() => { try { if (${ready}) { clearInterval(t); globalThis.usable = Math.round(performance.now()); } } catch {} }, 20); }` });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "addEventListener('securitypolicyviolation', (e) => { if (!globalThis.meant) setTimeout(() => { throw new Error('The rules of the page stop ' + e.effectiveDirective + ' ' + e.blockedURI + ' ' + e.sample); }); }); globalThis.turnstile = { render: (at, o) => { at.className = 'turnstile'; setTimeout(() => o.callback(globalThis.token ?? 'good'), 50); return 'w'; }, remove() {} };" });   // no call leaves this machine
  await send('Page.navigate', { url: AT });
  await until('usable', 'globalThis.usable');
  console.log(`usable after ${await js('usable')} ms at 20 Mbit/s and 40 ms`);
  await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await nap(1500);
  await shot(`${SIZE}-start`);
  const NEEDS = 'This needs The Bakery on your own machine';
  const type = async (sel, text) => { await js(`document.querySelector(${JSON.stringify(sel)}).focus()`); await send('Input.insertText', { text }); };
  const press = (code, root = 'document') => js(`(() => { const b = ${root}.querySelector(${JSON.stringify(code)}); if (!b) return false; b.click(); return true; })()`);
  // Each message makes the fake model do something else (portal.check.ts). After every no the desk goes on, and the next message goes.
  const say = async (text, want) => { await type('.apane .ta', text); await nap(100); await press('.apane [data-k="send"]'); await until(`the model: ${want}`, `document.querySelector('.alog')?.innerText.includes(${JSON.stringify(want)})`, 15000); };
  const talk = async () => {
    assert.equal(await js("document.querySelector('.apane .ta').placeholder"), 'Message a free hosted model'); await shot(`${SIZE}-hosted`);
    await press('.apane [data-k="model"]'); await nap(300); assert.equal(await js("[...document.querySelectorAll('.k-menu')].filter((e) => e.offsetHeight).length"), 0);   // a label: no list opens
    const names = await js("[...document.querySelectorAll('body *')].flatMap((e) => [e.title, e.ariaLabel, ...[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data)]).filter((s) => typeof s === 'string' && /claude|codex/i.test(s)).join()"); assert.equal(names, ''); assert.ok(await js("document.querySelector('.apane [data-k=model]').textContent.includes('free model')"));
    await say('Hello', '![p](https://example.com/p.png) [l](https://example.com) **b**\n  <b>two</b>');
    assert.equal(await js("document.querySelectorAll('.alog img, .alog a[href], .alog b, .alog iframe').length"), 0); assert.equal(await js('document.title'), 'The Bakery');   // text, as it was sent
    await say('day', 'The free model is used up for today.'); await say('down', 'The model does not answer now.');
    await say('x'.repeat(1001), 'Too long: 1000 characters at most.');
    await js("globalThis.token = 'bad'"); await say('Again', 'The robot check did not pass.'); await js("globalThis.token = 'good'");
    await say('hour', '10 messages an hour. Try again later.'); assert.equal(await js("document.querySelectorAll('[class*=turnstile]').length"), 0);
  };

  assert.equal(await js("globalThis.meant = true; fetch('https://example.com/').then(() => 'went', () => 'stopped')"), 'stopped'); await nap(100); await js('globalThis.meant = false');   // the page may ask nobody else
  if (phone) {
    const menu = async (what) => { await press('[data-k="menu"]'); await until(`${what} in the menu`, `document.querySelector('.ph-menu ${what}')`); await press(`.ph-menu ${what}`); };
    assert.ok(await js(has(NEEDS)), 'the Baker says why'); await press('[data-k="menu"]'); await until('the menu', "document.querySelector('.ph-menu [data-chat]')"); await nap(300); await shot('phone-menu'); assert.equal(await js("document.querySelectorAll('.ph-menu [data-k=jobs], .ph-menu [data-k=agents], .ph-menu [data-go=agents]').length"), 0, 'only what is there'); await js('history.back()'); await nap(400);
    await menu('[data-chat="list"]'); await until('the chat', has('The list is ready.')); await shot('phone-chat');
    await press('[aria-label="Changes"]'); await until('the changes', "document.querySelector('[data-file]')"); await press('[data-file]'); await until('the diff', has('shoppingList')); await shot('phone-diff');
    await js('history.go(-2)'); await until('the chat again', "document.querySelector('[data-option=\"0-0\"]')");
    await press('[data-option="0-0"]'); await until('the answer', has('Committed.')); await talk(); await shot('phone-answered');
    await menu('[data-k="projects"]'); await until('the projects', has('trail-map')); await shot('phone-projects');
    await menu('[data-k="new"]'); await until('New chat', "document.querySelector('.ph-page textarea')"); await type('.ph-page textarea', 'Hello'); await press('.ph-page [data-k="send"]'); await until('New chat says why', has(NEEDS)); await shot('phone-new');
    return;
  }

  await press('[data-k="th-list"], [data-thread="list"]'); await until('the chat', has('The list is ready.')); await nap(800); await shot('desktop-space');
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', code: 'KeyG', metaKey: true, shiftKey: true, bubbles: true }))`); await until('the diff', "document.querySelector('.gv-hunk')"); await nap(600); await shot('desktop-diff');
  assert.ok(await js(`[...${frame('needs')}.querySelectorAll('.k-btn')].find((b) => b.textContent === 'Commit')?.click() ?? true`));
  await press('[data-thread="list"]');
  await until('the answer', `${has('Committed.')} && ${has('Nothing needs you', frame('needs'))}`); await talk(); await shot('desktop-answered');

  const place = () => js(`(({ x, y }) => [Math.round(x), Math.round(y)])(document.querySelector('.win[data-id="needs"]').getBoundingClientRect())`), from = await place(), mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 });
  await mouse('mousePressed', from[0] + 150, from[1] + 18); for (const d of [20, 80, 150]) await mouse('mouseMoved', from[0] + 150 - d, from[1] + 18 + d); await mouse('mouseReleased', from[0], from[1] + 168); await nap(300);
  const to = await place(); assert.ok(Math.abs(from[0] - to[0]) > 100 && to[1] - from[1] > 100, `the window moved from ${from} to ${to}`);

  const open = async (id) => { await press('#launch'); await nap(200); assert.ok(await press(`#menu [data-key="${id}"]`), `${id} is in the menu`); await nap(900); };
  await open('scenes'); const scene = () => js(`document.querySelector('[data-k^="sc-"][aria-checked="true"]')?.dataset.k`), was = await scene();
  await press('[data-k^="sc-"][aria-checked="false"]'); await nap(1500); assert.notEqual(await scene(), was); await shot('desktop-scene');
  for (const id of ['terminal', 'toolkit', 'mods', 'notepad', 'baker']) { await open(id); await nap(800); await shot(`desktop-${id.split(':')[1] ?? id}`); }
  // The notes of a visitor stay in their browser.
  await js(`${frame('notepad')}.querySelector('.ql-editor').focus()`); await send('Input.insertText', { text: 'Buy flour' }); await until('the note is kept', `(localStorage.getItem('bakery.notes.here.v1') ?? '').includes('Buy flour') && ${has('Saved', frame('notepad'))} && !${has('No answer', frame('notepad'))}`); await shot('desktop-note');
  for (const id of ['a:bakery.solitaire:main', 'a:bakery.checks:main']) { await open(id); await until(id, `document.querySelector('.win[data-id="${id}"] iframe')`); await nap(700); await shot(`desktop-${id.split(':')[1]}`); }
  assert.deepEqual([await js(has('Notepad', frame('mods'))), await js(has('Usage', frame('mods')))], [false, true], 'the example apps are in Mods, and the Notepad is no app');
  // An app that reads a file the visitor picks and asks one host: in by its card, and nothing goes out before its button is pressed. This check stands in for the host.
  const went = [], host = 'https://api.osv.dev/', cors = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: 'content-type' }];
  await send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
  const serving = { over: false }, served = (async () => { for (let last; !serving.over; await nap(20)) { const q = seen.get('Fetch.requestPaused'); if (!q || q.requestId === last) continue; last = q.requestId; went.push(`${q.request.method} ${q.request.url}`); const ask = q.request.postData && JSON.parse(q.request.postData);
    if (!q.request.url.startsWith(host)) { await send('Fetch.failRequest', { requestId: last, errorReason: 'Failed' }); continue; }
    await send('Fetch.fulfillRequest', { requestId: last, responseCode: 200, responseHeaders: cors, body: Buffer.from(JSON.stringify(ask?.queries ? { results: ask.queries.map(() => ({ vulns: [{ id: 'GHSA-test' }] })) } : { vulns: [{ id: 'GHSA-test', summary: 'A hole for the check', affected: [] }] })).toString('base64') }); } })();
  const call = (app, name, args) => js(`fetch('/live/app/${app}/${name}', { method: 'POST', body: ${JSON.stringify(JSON.stringify({ args }))} }).then((r) => r.json())`), mods = frame('mods'), tap = async (code) => { const r = await send('Runtime.evaluate', { expression: `(() => { const b = ${code}; b?.click(); return !!b; })()`, returnByValue: true, userGesture: true }); assert.ok(r.result?.value, code); await nap(400); };
  const inside = async (expression) => { const all = (t) => [t.frame, ...(t.childFrames ?? []).flatMap(all)]; for (const f of all((await send('Page.getFrameTree')).frameTree).slice(1)) { const { executionContextId: contextId } = await send('Page.createIsolatedWorld', { frameId: f.id }); if (!contextId) continue; const r = await send('Runtime.evaluate', { contextId, returnByValue: true, expression: `document.title === 'Dependency check' && document.getElementById('bakery-style') ? (${expression}) : undefined` }); if (r.result?.value !== undefined) return r.result.value; } };
  const shows = async (what, text) => { for (let i = 0; i < 60; i++, await nap(100)) if (await inside(`document.body.innerText.includes(${JSON.stringify(text)})`)) return; await shot('failed-app'); assert.fail(`${what}: ${await inside('document.body.innerText')}`); };
  assert.equal((await call('bakery.deps', 'bakery.fetch', { url: `${host}v1/query` })).error, 'It is off');   // not in yet
  await tap(`${mods}.querySelector('[aria-label="Add Dependency check"]')`); await until('the card', `${has('It asks to:', mods)} && ${has('Connect to api.osv.dev', mods)} && ${has('See one file you pick: Your lock file', mods)} && ${has('What it sees, it can send there.', mods)}`);
  assert.equal(await js(`${mods}.querySelectorAll('.appcard [aria-checked="true"]').length`), 0);
  for (const words of ['Connect to api.osv.dev', 'See one file you pick: Your lock file']) await tap(`${mods}.querySelector('.appcard [aria-label="Dependency check: ${words}"]')`);
  await tap(`[...${mods}.querySelectorAll('.appcard button')].find((b) => b.textContent === 'Install')`); await shows('no file yet', 'No file yet.');
  const lock = join(mkdtempSync(join(tmpdir(), 'portal-visit-')), 'package-lock.json'); writeFileSync(lock, JSON.stringify({ lockfileVersion: 3, packages: { '': {}, 'node_modules/left-pad': { version: '1.0.0' } } }));
  await send('Page.setInterceptFileChooserDialog', { enabled: true }); await tap(`${mods}.querySelector('[aria-label="Pick: Dependency check, See one file you pick: Your lock file"]')`);
  for (let i = 0; i < 50 && !seen.get('Page.fileChooserOpened'); i++) await nap(100); await send('DOM.setFileInputFiles', { files: [lock], backendNodeId: seen.get('Page.fileChooserOpened').backendNodeId }); await until('the name of the file', has('package-lock.json', mods));
  await inside("document.getElementById('again').click()"); await shows('the file', '1 package version to ask about');
  assert.deepEqual((await call('bakery.deps', 'bakery.files', { in: 'lock', op: 'read', from: 2, size: 15 })).data?.body, 'lockfileVersion'); assert.equal((await call('bakery.deps', 'bakery.files', { in: 'lock', op: 'write', body: 'x' })).error, 'Not granted: write lock');
  assert.deepEqual(went, [], 'a file is opened, and no request went out');
  for (const [url, why] of [['https://example.com/', 'Not granted: net example.com'], ['https://api.osv.dev.example.com/', 'Not granted: net api.osv.dev.example.com'], ['https://api.first.org/', 'Not granted: net api.first.org'], ['http://api.osv.dev/', 'Only https'], ['https://api.osv.dev:444/', 'Only https']]) assert.equal((await call('bakery.deps', 'bakery.fetch', { url })).error, why, url);
  assert.deepEqual(went, [], 'a host that was not granted is not asked');
  await inside("document.getElementById('check').click()"); await shows('the answer', 'A hole for the check'); assert.deepEqual([...new Set(went)].filter((w) => !w.startsWith('OPTIONS')), [`POST ${host}v1/querybatch`, `POST ${host}v1/query`]); await shot('desktop-deps');
  await tap(`${mods}.querySelector('[aria-label="Dependency check: Connect to api.osv.dev"]')`); assert.equal((await call('bakery.deps', 'bakery.fetch', { url: `${host}v1/query` })).error, 'Not granted: net api.osv.dev', 'taken back');
  serving.over = true; await served; await send('Fetch.disable'); await send('Page.setInterceptFileChooserDialog', { enabled: false });
  assert.ok(await js(`[...${frame('mods')}.querySelectorAll('[role="switch"]')].at(-5)?.click() ?? true`)); await until('a mod', "document.querySelector('iframe.mod')");
  await press('.newb, [data-k="new"]'); await nap(400); await shot('desktop-new');
  await send('Page.navigate', { url: `${AT}?project=recipe-box` }); await until('a project window', has('Add a shopping list.')); await nap(1000); await shot('desktop-project');
};
