// Steps for browser.mjs: a terminal on a phone. The page, the door, the shells and their host are the real ones, in a folder of their own; the desk behind the door (state, spaces) and Tailscale are made up.
// The switch on the Mac, the list, a new shell, keys, Esc, Ctrl-C, arrows, the phone turned over, the line lost and back, copy, paste, close, and the switch turned off while a terminal is open.
// node desk/e2e/browser.mjs desk/e2e/phone-term.mjs <folder> [port]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createServer as createFront } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { phoneDoor } from '../phone-door.ts';
import { PROJECTS } from './phone-ways.mjs';

const NAME = 'mac.localhost', on = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));
export default async ({ go, js, shot, click, nap, send }) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'pt-'))), shop = join(dir, 'shop'), logs = []; mkdirSync(shop); mkdirSync(join(dir, 'd'));
  Object.assign(process.env, { HOME: dir, SHELL: '/bin/bash', PS1: '$ ', BASH_SILENCE_DEPRECATION_WARNING: '1', DESK_FILES: join(dir, 'd'), DESK_TEST: '1', PASEO_HOME: join(dir, 'engine') });   // no fence book there: what the fence does is in phone-term.check.ts and fence.e2e.ts
  const { phoneTerms } = await import('../phone-term.ts'), { running, term } = await import('../host-link.ts');
  const state = { pid: 1, baker: '', load: 1, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: shop, color: 'red', machine: 'laptop' }], agents: [] };
  const page = createDevServer(join(import.meta.dirname, '../../client')), desk = createServer(async (q, r) => {
    if (!q.url.startsWith('/live/')) { page.emit('request', q, r); return; }
    let b = ''; for await (const c of q) b += c; const op = b && JSON.parse(b).op;
    r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(q.url === '/live/state' ? state : q.url.startsWith('/live/kinds') ? [] : { ok: true, data: op === 'worktrees' ? [{ id: 'shop-main', title: 'main', path: shop, branch: 'main', main: true }] : [] }));
  });
  const behind = await on(desk), spare = createServer(), port = await on(spare); await new Promise((r) => spare.close(r));
  const door = phoneDoor({ data: dir, desk: behind, port, pass: () => ({}), log: (l) => logs.push(l), terms: phoneTerms({ root: async (s) => { if (s !== 'shop-main') throw new Error('unknown space'); return shop; } }),
    tailscale: async (a) => JSON.stringify(a[0] === 'status' ? { Self: { DNSName: NAME } } : { TCP: { [port]: { HTTPS: true } }, Web: { [`${NAME}:${port}`]: { Handlers: { '/': { Proxy: `http://127.0.0.1:${port}` } } } } }) });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', `/CN=${NAME}`, '-addext', `subjectAltName=DNS:${NAME}`, '-keyout', join(dir, 'k'), '-out', join(dir, 'c')], { stdio: 'ignore' });
  let down = false;
  const front = createFront({ key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }, (q, r) => {
    if (down) { q.socket.destroy(); return; }
    const h = { ...q.headers, host: `${NAME}:${port}`, 'tailscale-user-login': 'owner@example.com' }; if (h.origin === `https://${NAME}:${outside}`) h.origin = `https://${NAME}:${port}`;
    const to = request({ host: '127.0.0.1', port, path: q.url, method: q.method, headers: h }, (m) => { r.writeHead(m.statusCode, m.headers); m.pipe(r); m.on('error', () => r.destroy()); r.on('close', () => to.destroy()); }); to.on('error', () => r.destroy()); q.pipe(to);
  }), outside = await on(front), url = `https://${NAME}:${outside}/`;
  const text = () => js(`document.querySelector('.xterm-rows')?.innerText ?? ''`), note = () => js(`(() => { const n = document.querySelector('.ph-tn'); return n && !n.hidden ? n.textContent : ''; })()`);
  const wait = async (what, f) => { for (let i = 0; i < 200; i++) { if (await f()) return; await nap(100); } await shot('phone-term-stuck'); assert.fail(`waited for ${what}: ${await note()} | ${await js('document.body.innerText.slice(0, 600)')} | ${logs.join(' | ')}`); };
  const type = (t) => send('Input.insertText', { text: t }), enter = () => send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }).then(() => send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }));
  const key = (k) => js(`document.querySelector('.ph-tk[data-key="${k}"]').click()`), says = async (t, want) => { await type(t); await enter(); await wait(want, async () => (await text()).includes(want)); };
  const turned = (w, hgt) => send('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: 2, mobile: true });
  const finger = async (from, to) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: from }] }); for (let i = 1; i <= 8; i++) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: from + ((to - from) * i) / 8 }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(200); };
  const flips = (at) => door.act({ op: 'term', id: phone.id, on: at }); let phone;
  try {
    await send('Security.setIgnoreCertificateErrors', { ignore: true }); await turned(390, 844); await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Browser.grantPermissions', { origin: `https://${NAME}:${outside}`, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `globalThis.refused = []; document.addEventListener('securitypolicyviolation', (e) => refused.push(e.violatedDirective + ' ' + e.blockedURI)); Object.defineProperty(navigator, 'standalone', { value: true })` });
    const { code } = await door.act({ op: 'add' }); await go(url); await js(`document.getElementById('code').value = '${code}'; document.querySelector('form button').click()`);
    await wait('the page', () => js(`!!document.querySelector('.ph-hd [data-k=menu]')`)); phone = (await door.act({ op: 'list' })).phones[0]; assert.equal(phone.term, false);
    await js(PROJECTS); await wait('the project', () => js(`!!document.querySelector('[data-project=shop]')`)); await js(`document.querySelector('[data-project=shop]').click()`);
    await wait('the entry', () => js(`!!document.querySelector('[data-terms]')`)); assert.equal(await js(`document.querySelector('[data-terms]').innerText.replace(/\\s+/g, ' ').trim()`), 'Terminals Turn on at the Mac'); assert.equal(await js(`document.querySelector('[data-terms]').tagName`), 'DIV', 'nothing to press'); await shot('phone-term-off');
    await flips(true); await wait('the entry, on', () => js(`document.querySelector('[data-terms]')?.tagName === 'BUTTON'`)); await shot('phone-term-entry');
    // one that is open on the Mac already, by its name there
    term({ op: 'open', id: 'shop-main/p1:t1', cwd: shop, cols: 120, rows: 40, name: 'build' }); await nap(500); term({ op: 'in', id: 'shop-main/p1:t1', d: "PS1='$ '; clear; echo from-the-mac\r" });
    await click('[data-terms]'); await wait('its name', () => js(`!!document.querySelector('[data-term="shop-main/p1:t1"]')`)); await shot('phone-term-list');
    await click('[data-term="shop-main/p1:t1"]'); await wait('what was printed', async () => (await text()).includes('from-the-mac')); assert.equal(await js(`document.querySelector('.ph-ti h1').textContent`), 'build');
    await click('.ph-tx'); await wait('the keyboard', () => js(`document.activeElement.classList.contains('xterm-helper-textarea')`)); const cols = await js(`(() => { const r = document.querySelector('.xterm-screen').getBoundingClientRect(); return [r.right <= innerWidth, r.width > innerWidth * .9]; })()`); assert.deepEqual(cols, [true, true], 'it fits the width');
    await type('stty size | sed s/^/size-/'); await enter(); await wait('its size', async () => /size-\d+ \d+/.test(await text())); const [, rows1, cols1] = /size-(\d+) (\d+)/.exec(await text()); assert.ok(cols1 >= 40 && cols1 < 60, `${cols1} columns`);
    await js(`document.querySelector('.ph-hd [data-k=back]').click()`); await wait('the list again', () => js(`!!document.querySelector('[data-k=plus]')`)); await nap(300); let was = ''; { const { tap } = await import('../host-link.ts'); const off = tap((m) => { if (m.id === 'shop-main/p1:t1' && m.d) was += Buffer.from(m.d, 'base64'); }); term({ op: 'in', id: 'shop-main/p1:t1', d: 'stty size\r' }); await wait('the size of the Mac', () => /40 120/.test(was)); off(); }
    // a new one
    await click('[data-k=plus]'); await wait('a new terminal', async () => (await note()) === '' && (await js(`!!document.querySelector('.xterm-rows')`))); await nap(500); await click('.ph-tx'); await says("PS1='$ '; clear; echo made-$((40+2))-$(basename $PWD)", 'made-42-shop');
    const [mine] = (await running()).filter((r) => r.id.startsWith('phone/')); assert.equal(mine.cwd, shop); await shot('phone-term-open');
    const tall = await js(`Math.min(...[...document.querySelectorAll('.ph-tk')].map((b) => b.getBoundingClientRect().height))`); assert.ok(tall >= 44, `${tall} px`); assert.ok(await js(`(() => { const k = document.querySelector('.ph-tks'); return k.scrollWidth > k.clientWidth && document.documentElement.scrollWidth <= innerWidth; })()`), 'the row of keys scrolls sideways, the page does not');
    // Ctrl-C from the row, for one key
    await type('sleep 100'); await enter(); await nap(300); await key('Ctrl'); assert.equal(await js(`document.querySelector('[data-key=Ctrl]').getAttribute('aria-pressed')`), 'true'); await type('c'); await wait('^C', async () => (await text()).includes('^C')); assert.equal(await js(`document.querySelector('[data-key=Ctrl]').getAttribute('aria-pressed')`), 'false'); await says('echo c$((1+1))c', 'c2c');
    // arrows: the line before, and back in the line; Tab; the three signs; Esc as a program gets it
    await key('Up'); await wait('the line before', async () => (await text()).trimEnd().endsWith('$ echo c$((1+1))c')); await key('Left'); await type('X'); await enter(); await wait('a letter put in', async () => (await text()).includes('c2Xc'));
    await type('echo a'); for (const k of ['|', '/', '-']) await key(k); await wait('the signs', async () => (await text()).includes('echo a|/-')); await key('Ctrl'); await type('u'); await says('read -rsn1 k; printf "got-%d\\n" "\'$k"', 'read'); await nap(200); await key('Esc'); await wait('Esc', async () => (await text()).includes('got-27'));
    await says('touch longname.txt; echo ok$((3+3))', 'ok6'); await type('echo lon'); await key('Tab'); await wait('Tab', async () => (await text()).includes('echo longname.txt')); await enter();
    // back in what was printed, by finger, and down again
    await says('clear; for i in $(seq 200); do echo row-$i; done', 'row-200'); await finger(250, 650); await finger(250, 650); await wait('older lines', async () => !(await text()).includes('row-200') && /row-1\d\d/.test(await text())); await shot('phone-term-back'); await finger(650, 150); await finger(650, 150); await finger(650, 150); await wait('the end', async () => (await text()).includes('row-200'));
    // copy as text, paste
    await key('Copy'); await wait('the text', () => js(`document.querySelector('.ph-tc pre')?.textContent.includes('row-7\\n')`)); await shot('phone-term-copy'); await js(`document.querySelector('[data-k=copy-all]').click()`); await wait('it is copied', () => js(`document.querySelector('[data-k=copy-all]').textContent === 'Copied'`)); await js(`document.querySelector('[data-k=copy-done]').click()`);
    await js(`navigator.clipboard.writeText('echo pasted-$((2+2))')`); await key('Paste'); await wait('what was pasted', async () => (await text()).includes('echo pasted-')); await click('.ph-tx'); await enter(); await wait('and run', async () => (await text()).includes('pasted-4'));
    // turned over: more columns, the same shell; and back
    await turned(844, 390); await nap(600); await type('clear; stty size | sed s/^/wide-/'); await enter(); await wait('the wide size', async () => /wide-\d+ \d+/.test(await text())); const wide = Number(/wide-\d+ (\d+)/.exec(await text())[1]); assert.ok(wide > cols1 * 1.8, `${wide} columns`); await shot('phone-term-wide'); await turned(390, 844); await nap(600); await says('stty size | sed s/^/again-/', `again-`); await wait('the size from before', async () => new RegExp(`again-\\d+ ${cols1}`).test(await text()));
    // the line goes: it says so, sends nothing, and comes back with what was printed meanwhile
    await type('clear; sleep 2; echo while-$((5+5))-away'); await enter(); await wait('it runs', async () => !(await text()).includes('again-')); down = true; front.closeAllConnections(); await wait('no line', async () => /No connection|Connecting/.test(await note())); await type('lost-words'); await nap(3500); await shot('phone-term-lost'); down = false; await wait('the line is back', async () => (await note()) === '' && (await text()).includes('while-10-away')); assert.ok(!(await text()).includes('lost-words')); await says('echo back-$((6+6))', 'back-12'); await shot('phone-term-again');
    // the switch, with the terminal open
    await says('echo $$ > pid; echo kept', 'kept'); const n = logs.length; await flips(false); await wait('it is cut off', async () => (await note()) === 'Turn on at the Mac'); await type('touch after-the-switch'); await enter(); await nap(700); await shot('phone-term-cut');
    assert.throws(() => readFileSync(join(shop, 'after-the-switch'))); const no = await js(`fetch('/live/term', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'in', id: ${JSON.stringify(mine.id)}, d: 'x' }) }).then((r) => r.status)`); assert.equal(no, 403); assert.ok(logs.slice(n).some((l) => / closed a terminal$/.test(l)));
    await js('history.go(-2)'); await wait('the entry, off', () => js(`document.querySelector('[data-terms]')?.tagName === 'DIV'`));
    // what the phone made ended with the switch, the Mac's own goes on. On again: a new one; Close asks first
    await wait('its own has ended', async () => !(await running()).some((r) => r.id === mine.id)); assert.equal((await running()).length, 1);
    await flips(true); await wait('the entry, on again', () => js(`document.querySelector('[data-terms]')?.tagName === 'BUTTON'`)); await click('[data-terms]'); await wait('the Mac\'s alone', () => js(`document.querySelectorAll('[data-term]').length === 1`)); await click('[data-k=plus]'); await wait('a new one', async () => (await note()) === '' && await js(`!!document.querySelector('.ph-term .xterm')`)); const next = (await running()).find((r) => r.id.startsWith('phone/')); assert.ok(next);
    await click('[data-k=close]'); await nap(200); assert.equal(await js(`document.querySelector('[data-k=close]').textContent`), 'Close?'); assert.ok((await running()).some((r) => r.id === next.id), 'one press ends nothing'); await shot('phone-term-close'); await click('[data-k=close]'); await wait('the list without it', () => js(`!!document.querySelector('[data-k=plus]') && document.querySelectorAll('[data-term]').length === 1`)); assert.ok(!(await running()).some((r) => r.id === next.id));
    assert.deepEqual(await js('refused'), [], 'the page works under the door\'s policy'); assert.ok(!logs.join('\n').match(/row-|kept|longname|shop/), 'nothing of it is in the log');
    console.log('PHONE TERM OK', `${cols1}x${rows1}, ${wide} wide`, [...new Set(logs.map((l) => l.replace(/\d{4}-.*?:\d\d:\d\d/, 'AT')))].join(' | '));
  } finally { for (const r of await running().catch(() => [])) term({ op: 'kill', id: r.id }); await nap(300); door.stop(); for (const s of [front, desk]) { s.close(); s.closeAllConnections(); } rmSync(dir, { recursive: true, force: true }); }
};
