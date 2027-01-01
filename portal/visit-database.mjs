// A visit to the Database app on the website, for desk/e2e/browser.mjs (portal.check.ts starts it). AT: where the folder is served.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const { AT } = process.env, ID = 'bakery.database', HERE = '/vendor/sqlite/';
export default async ({ js, shot, nap, send, seen }) => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-database-')), file = join(dir, 'shop.db');
  const db = new DatabaseSync(file); db.exec(`CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT, total REAL, note TEXT, photo BLOB); CREATE TABLE "odd ""name" (x); CREATE VIEW big AS SELECT * FROM orders WHERE total > 100; BEGIN`);
  const add = db.prepare('INSERT INTO orders (customer, total, note, photo) VALUES (?, ?, ?, ?)'); for (let i = 1; i <= 120; i++) add.run(`Customer ${i}`, i * 1.5, i === 1 ? '<img src=x onerror="document.title=1">' : i === 2 ? 'long '.repeat(2000) : null, i === 3 ? new Uint8Array(2048) : null); db.exec('COMMIT'); db.close();
  const print = () => createHash('sha256').update(readFileSync(file)).digest('hex'), before = print();

  const mods = `document.querySelector('iframe[src*="windows/mods"]')?.contentDocument`, has = (text, root = 'document') => `${root}?.body?.innerText.includes(${JSON.stringify(text)})`;
  const until = async (what, code, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await nap(50)) if (await js(`!!(${code})`)) return; await shot('failed-database'); assert.fail(what); };
  const tap = async (code) => { const r = await send('Runtime.evaluate', { expression: `(() => { const b = ${code}; b?.click(); return !!b; })()`, returnByValue: true, userGesture: true }); assert.ok(r.result?.value, code); await nap(200); };
  let world;
  const inside = async (expression) => {
    for (let i = 0; i < 2; i++) {
      if (world) { const r = await send('Runtime.evaluate', { contextId: world, returnByValue: true, userGesture: true, expression }); if (r.result && !r.exceptionDetails) return r.result.value; world = 0; }
      const all = (t) => [t.frame, ...(t.childFrames ?? []).flatMap(all)];
      for (const f of all((await send('Page.getFrameTree')).frameTree).slice(1)) { const { executionContextId: contextId } = await send('Page.createIsolatedWorld', { frameId: f.id }); if (contextId && (await send('Runtime.evaluate', { contextId, returnByValue: true, expression: `document.title === 'Database' && !!document.getElementById('sql')` })).result?.value) { world = contextId; break; } }
    }
  };
  const text = () => inside('document.body.innerText'), shows = async (re, ms = 8000) => { let t; for (const end = Date.now() + ms; Date.now() < end; await nap(50)) if (re.test(t = await text() ?? '')) return t; await shot('failed-database'); assert.fail(`${re}: ${t}`); };
  const push = async (id) => assert.equal(await inside(`(() => { const b = document.getElementById('${id}') ?? [...document.querySelectorAll('#tables button')].find((x) => x.textContent === ${JSON.stringify(id)}); if (!b || b.disabled || !b.offsetHeight) return false; b.click(); return true; })()`), true, `${id} can be pressed`);
  const cells = () => inside(`[...document.querySelectorAll('td')].map((d) => d.textContent)`), ask = async (sql) => { await inside(`document.getElementById('sql').value = ${JSON.stringify(sql)}`); await push('run'); };
  const start = async () => { world = 0; await send('Page.navigate', { url: AT }); await until('the desk', `document.querySelector('[data-project]')`, 15000); };
  const open = async (id) => { await until('the menu', "document.querySelector('#launch')"); await js("document.querySelector('#launch').click()"); await until(id, `document.querySelector('#menu [data-key="${id}"]')`); await js(`document.querySelector('#menu [data-key="${id}"]').click()`); };
  const choose = async (path) => {
    seen.delete('Page.fileChooserOpened'); await tap(`${mods}.querySelector('[aria-label^="Pick: Database"], [aria-label^="Change: Database"]') ?? [...${mods}.querySelectorAll('[aria-label*="Your SQLite file"]')].find((b) => b.getAttribute('role') !== 'switch')`);
    for (let i = 0; i < 100 && !seen.get('Page.fileChooserOpened'); i++) await nap(50); await send('DOM.setFileInputFiles', { files: [path], backendNodeId: seen.get('Page.fileChooserOpened').backendNodeId }); await nap(200);
  };
  const fetched = () => js(`performance.getEntriesByType('resource').filter((e) => e.name.includes('${HERE}')).length`);

  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await send('Network.enable');
  await send('Page.setDownloadBehavior', { behavior: 'deny' }); await send('Page.setInterceptFileChooserDialog', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "addEventListener('securitypolicyviolation', (e) => { if (!globalThis.meant) setTimeout(() => { throw new Error('The rules of the page stop ' + e.effectiveDirective + ' ' + e.blockedURI + ' ' + e.sample); }); }); globalThis.turnstile = { render: (at, o) => { setTimeout(() => o.callback('good'), 50); return 'w'; }, remove() {} };" });
  // The page itself may not run wasm, and nothing of SQLite comes before its app is there.
  await start();
  assert.equal(await js(`globalThis.meant = true; WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).then(() => 'ran', () => 'stopped')`), 'stopped'); await nap(50); await js('globalThis.meant = false');
  await open('mods'); await until('Mods', has('Usage', mods)); assert.equal(await fetched(), 0, 'nothing of SQLite yet');
  await tap(`${mods}.querySelector('[aria-label="Add Database"]')`); await until('the card', has('See one file you pick: Your SQLite file', mods)); assert.equal(await js(`${mods}.querySelectorAll('.appcard [aria-checked="true"]').length`), 0);
  for (const words of ['See one file you pick: Your SQLite file', 'Run a program of its own, locked in its folder, with no internet']) await tap(`${mods}.querySelector('.appcard [aria-label="Database: ${words}"]')`);
  assert.equal(await fetched(), 0, 'nor with the card'); await tap(`[...${mods}.querySelectorAll('.appcard button')].find((b) => b.textContent === 'Install')`);
  await until('its window', `document.querySelector('.win[data-id="a:${ID}:main"] iframe')`); await shows(/No file yet\. Choose a SQLite file in Mods/); assert.ok(await fetched() > 0);

  // The example, a change, and a page loaded anew: the change is still there. A page of its own makes no second table.
  await push('example'); await shows(/Rows 1 to 16 of 16/); assert.match(await text(), /example\.db, \d+ KB/); await push('recipes'); await shows(/Rows 1 to 5 of 5/); assert.equal((await cells())[1], 'Flatbread'); await push('quick (view)'); await shows(/Rows 1 to 3 of 3/); await push('recipes'); await shows(/of 5/); await shot('database-example');
  await ask("UPDATE recipes SET minutes = 36 WHERE id = 1; CREATE TABLE notes (words TEXT)"); await shows(/Rows changed: 1\. Rows 1 to 5 of 5/); assert.equal((await cells())[2], '36'); await shows(/notes/);
  await start(); await open(`a:${ID}:main`); await shows(/example\.db/); await push('recipes'); await shows(/Rows 1 to 5 of 5/); assert.equal((await cells())[2], '36', 'kept');
  console.log('example, change, reload');

  // Another file: what is not saved is not lost without a word.
  await open('mods'); await until('Mods', `${mods}?.querySelector('[role="switch"]')`); await choose(file); await push('anew'); await shows(/Your changes to example\.db are not saved as a file yet\./); await push('over'); await shows(/shop\.db, \d+ KB/); assert.doesNotMatch(await text(), /not saved/);
  await push('orders'); await shows(/Rows 1 to 50 of 120/); const c = await cells(); assert.equal(c[3], '<img src=x onerror="document.title=1">', 'a value is text'); assert.equal(await inside(`document.querySelectorAll('td img').length`), 0); assert.ok(c[8].endsWith('…') && c[8].length <= 501); assert.deepEqual([c[9], c[14]], ['NULL', '2,048 bytes']);
  await push('next'); await shows(/Rows 51 to 100 of 120/); await push('next'); await shows(/Rows 101 to 120 of 120/); await push('odd "name'); await shows(/No rows/); await push('orders'); await shows(/of 120/);
  // Many statements at once; the next rows write nothing again. A mistake is told, and what stood before it stays.
  await ask("INSERT INTO orders (customer, total) VALUES ('New', 1); -- one more\nSELECT customer FROM orders ORDER BY id"); await shows(/Rows changed: 1\. Rows 1 to 50/); await push('next'); await shows(/Rows 51 to 100/); await push('next'); await shows(/Rows 101 to 121/); await push('anew'); await shows(/Rows 101 to 121/); assert.equal((await cells()).at(-1), 'New');
  await ask('SELECT nope FROM orders'); await shows(/no such column: nope/); await ask("BEGIN; DELETE FROM orders; SELECT nope FROM orders"); await shows(/no such column: nope/); await push('orders'); await shows(/of 121/);
  await ask("DELETE FROM orders WHERE id > 119 RETURNING customer"); await shows(/Rows changed: 2\. Rows 1 to 2/); assert.deepEqual(await cells(), ['Customer 120', 'New']); await push('orders'); await shows(/of 119/);
  for (const sql of ["ATTACH 'other.db' AS o", 'PRAGMA journal_mode = OFF', 'PRAGMA writable_schema = ON', 'PRAGMA max_page_count = 1000000', "VACUUM INTO 'x'"]) { await push('orders'); await shows(/of 119/); await ask(sql); await shows(/ATTACH and most PRAGMA settings do not work here\./); }
  for (const [sql, want] of [["SELECT load_extension('x')", /no such function|ATTACH and most/], ["SELECT writefile('x', 'y')", /no such function/], ['VACUUM', /Rows changed|Rows 1 to|No rows|^/], ["SELECT count(*) AS n FROM pragma_compile_options WHERE compile_options = 'OMIT_LOAD_EXTENSION'", /Rows 1 to 1/], ["SELECT length(randomblob(1000000000))", /too big|memory/]]) { await push('orders'); await shows(/of 119/); await ask(sql); await nap(100); await shows(want); if (/OMIT/.test(sql)) assert.deepEqual(await cells(), ['1'], 'no way to load an extension is in it'); }
  console.log('file, many statements, what is refused');

  // One without end: the page goes on meanwhile, and Stop ends it. A change that was stopped half way is taken back.
  await push('orders'); await shows(/of 119/); await ask('WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT count(*) FROM n'); await nap(300);
  const slow = await js(`new Promise((r) => { let last = performance.now(), worst = 0, n = 0; const f = (t) => { worst = Math.max(worst, performance.now() - last); last = performance.now(); if (++n < 40) setTimeout(f, 16); else r(Math.round(worst)); }; f(); })`); assert.ok(slow < 1000, `the page stood still for ${slow} ms`);
  await push('stop'); await shows(/Stopped\./); await push('orders'); await shows(/of 119/);
  await ask("CREATE TABLE much AS WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 45000) SELECT i, hex(randomblob(40)) AS x FROM n"); await shows(/much/, 20000); await push('much'); await shows(/of 45,000/);
  await ask("UPDATE much SET i = -1, x = CASE WHEN i < 40000 THEN hex(randomblob(2000)) ELSE (WITH RECURSIVE n(k) AS (SELECT 1 UNION ALL SELECT k + 1 FROM n WHERE much.i > 0) SELECT count(*) FROM n) END"); await nap(1500); assert.match(await text(), /Reading/); /* 160 MB are written, and the last rows never end */ await push('stop'); await shows(/Stopped\./); await ask('SELECT count(*) AS n, sum(i = -1) AS done FROM much'); await shows(/Rows 1 to 1/, 15000); assert.deepEqual(await cells(), ['45000', '0'], 'taken back'); await ask('PRAGMA integrity_check'); await shows(/\nok\n/, 15000); await ask('DROP TABLE much'); await shows(/Rows changed/);
  console.log(`stop; the longest the page stood still: ${slow} ms`);

  // Saved as a file: another program reads it, and the visitor's own is as it was.
  // The browser in a fence ends every download, so the file is taken where the page makes it; that the download begins, and by what name, the browser says.
  await js(`globalThis.files = []; URL.createObjectURL = ((real) => (x) => { files.push(x); return real.call(URL, x); })(URL.createObjectURL); 1`); await push('save'); await until('a file is made', 'files.length === 1'); for (let i = 0; i < 100 && !seen.get('Page.downloadWillBegin'); i++) await nap(50); assert.equal(seen.get('Page.downloadWillBegin')?.suggestedFilename, 'shop.db');
  const saved = join(dir, 'saved.db'); writeFileSync(saved, Buffer.from(await js(`files[0].arrayBuffer().then((b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); })`), 'base64')); const made = new DatabaseSync(saved); assert.equal(made.prepare('SELECT count(*) AS n FROM orders').get().n, 119); assert.equal(made.prepare('PRAGMA integrity_check').get().integrity_check, 'ok'); made.close(); assert.equal(print(), before);

  // Files that are none, or broken, or too big: a plain sentence, and the one before is still there.
  const words = join(dir, 'words.db'), torn = join(dir, 'torn.db'), cut = join(dir, 'cut.db'), huge = join(dir, 'huge.db'), raw = readFileSync(file); writeFileSync(words, 'only words'); writeFileSync(cut, raw.subarray(0, 1000)); writeFileSync(torn, Buffer.concat([raw.subarray(0, 100), Buffer.alloc(raw.length - 100, 7)])); writeFileSync(huge, raw); truncateSync(huge, 200_000_512);
  for (const [f, want] of [[words, /This is not a SQLite file/], [cut, /This file is damaged and cannot be read\./], [torn, /This file is damaged and cannot be read\./], [huge, /over 200 MB/]]) { await choose(f); await push('anew'); await shows(want); await push('again'); await shows(/shop\.db/); await push('orders'); await shows(/of 119/); }
  // Broken in the middle: it opens, and the table says it.
  const half = join(dir, 'half.db'), bent = Buffer.from(raw); for (let p = 4096; p < bent.length; p += 4096) bent.fill(9, p, p + 200); writeFileSync(half, bent); await choose(half); await push('anew'); await shows(/half\.db/); await push('orders'); await shows(/This file is damaged and cannot be read\./);
  await choose(file); await push('anew'); await shows(/shop\.db/); await push('orders'); await shows(/of 120/);
  console.log('save, broken files');

  // The right is taken back. Then: another page holds the files, and this one says so and wipes nothing.
  const eye = `${mods}.querySelector('[role="switch"][aria-label="Database: See one file you pick: Your SQLite file"]')`; await tap(eye); await push('orders'); await shows(/may not see your file/); await tap(eye); await push('again'); await shows(/shop\.db/); await push('orders'); await shows(/of 120/);
  await js(`fetch('/live/app/${ID}/stop', { method: 'POST', body: '{}' }).then((r) => r.json())`);
  assert.equal(await js(`new Promise((done) => { globalThis.other = new Worker(URL.createObjectURL(new Blob([\`(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('.bakery-database'), all = async (x) => { for await (const h of x.values()) if (h.kind === 'directory') await all(h); else for (;;) try { (self.held ??= []).push(await h.createSyncAccessHandle()); break; } catch { await new Promise((r) => setTimeout(r, 50)); } }; await all(d); postMessage(self.held.length); })()\`]))); other.onmessage = (e) => done(e.data > 2); })`), true);
  await push('anew'); await shows(/Database is open in another tab\. Close it there first\./, 15000); await js('other.terminate()'); await push('again'); await shows(/shop\.db/); await push('orders'); await shows(/of 120/);

  // A browser that keeps no files: it works in memory and says so. This check takes them away in the worker's own script, and tries there whether the worker can reach anything.
  await js(`fetch('/live/app/${ID}/stop', { method: 'POST', body: '{}' }).then((r) => r.json())`); await js(`globalThis.heard = ''; globalThis.line = new BroadcastChannel('try'); line.onmessage = (e) => { heard += e.data; }; 1`);
  await send('Fetch.enable', { patterns: [{ urlPattern: `*${HERE}run.js`, requestStage: 'Response' }] }); seen.delete('Fetch.requestPaused'); await push('anew');
  for (let i = 0; i < 100 && !seen.get('Fetch.requestPaused'); i++) await nap(50); const q = seen.get('Fetch.requestPaused'), body = await send('Fetch.getResponseBody', { requestId: q.requestId }), code = body.base64Encoded ? Buffer.from(body.body, 'base64').toString() : body.body;
  await send('Fetch.fulfillRequest', { requestId: q.requestId, responseCode: 200, responseHeaders: q.responseHeaders.filter((h) => !/^content-(encoding|length)$/i.test(h.name)), body: Buffer.from(`delete FileSystemFileHandle.prototype.createSyncAccessHandle; { const line = new BroadcastChannel('try'); fetch('/apps.json').then(() => 'went ', () => 'stopped ').then((x) => { line.postMessage(x); let e = 'stopped '; try { eval('e = "ran "'); } catch {} line.postMessage(e); }); }\n${code}`).toString('base64') }); await send('Fetch.disable');
  await until('what the worker could do', 'heard.length > 10'); assert.equal(await js('heard'), 'stopped stopped ');
  await shows(/No file yet|shop\.db/); await choose(file); if (await inside(`!document.getElementById('again').hidden && document.getElementById('again').offsetHeight > 0`)) await push('again'); else await push('anew');
  await shows(/This browser keeps no changes: save the file before you close the page\./); await push('orders'); await shows(/of 120/); await ask("INSERT INTO orders (customer) VALUES (hex(randomblob(200000)))"); await shows(/Rows changed: 1\. Rows 1 to 50 of 121/); await shot('database-memory');
  assert.equal(print(), before); assert.equal(existsSync(join(dir, 'x')), false);
  console.log('all of it');
};
