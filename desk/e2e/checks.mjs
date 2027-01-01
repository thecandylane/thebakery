// The Checks app as the owner sees it: node desk/e2e/browser.mjs desk/e2e/checks.mjs <folder for pictures>. The real page, the real book of apps and the real results (desk/results.ts), fed made-up chats and one made-up workflow; no engine.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { appsIn } from '../apps.ts';
import { THE_OWNER } from '../may.ts';
import { inRun, resultsBook } from '../results.ts';

export default async ({ go, js, shot, nap, send }) => {
  const data = mkdtempSync(join(tmpdir(), 'checks-browser-')), now = new Date(); now.setHours(14, 20, 0, 0); let empty = true, quiet = false, clock = 0; const ago = (m) => new Date(now.getTime() - m * 6e4).toISOString();
  const ran = (callId, m, command, output, more = {}) => ({ timestamp: ago(m), item: { type: 'tool_call', callId, name: 'Bash', status: 'completed', error: null, detail: { type: 'shell', command, output }, ...more } }), broke = (callId, m, command, content) => ran(callId, m, command, undefined, { status: 'failed', error: { is_error: true, content } });
  const said = {
    c1: [ran('a', 2, 'npm test', undefined, { status: 'running' }), broke('b', 11, 'cd web && npm test', `Exit code 1\n${Array.from({ length: 30 }, (_, i) => `ok ${i + 1} - bakes ${i + 1} loaves`).join('\n')}\nnot ok 31 - the crust is brown\n  AssertionError: expected 'pale' to equal 'brown'\n    at /Users/pistachio/mill/web/oven.test.ts:48:12\n  OVEN_TOKEN=pistachio\n# tests 31\n# pass 30\n# fail 1`), ran('c', 34, 'npm run lint', 'fine')],
    c2: [ran('a', 18, 'npm run build 2>&1 | tail -5', 'built'), ran('b', 52, 'npx tsc --noEmit && npm test', 'fine')], c3: [ran('a', 75, 'cargo test --release', 'fine', { detail: { type: 'shell', command: 'cargo test --release', output: 'fine', exitCode: 0 } })],
  }, chats = [['c1', 'claude', 'mill'], ['c2', 'claude', 'bakery-site / new-menu'], ['c3', 'codex', 'oven-firmware']].map(([id, program, space]) => ({ id, program, space, working: id === 'c1', going: [], touched: 1 }));
  const run = { id: 'r1', recipe: [{ id: 'check', kind: 'check', command: 'make test' }], parts: [{ step: 'check', round: 1, state: 'done', out: 'again', at: 0, end: now.getTime() - 41 * 6e4, words: 'bread.c:12: error: expected flour before water\nmake: *** [test] Error 1' }, { step: 'check', round: 2, state: 'done', out: 'pass', at: 0, end: now.getTime() - 27 * 6e4, words: '' }] };
  const results = resultsBook({ chats: async () => { if (quiet) throw new Error('gone'); return empty ? [] : chats; }, read: async (id) => said[id], runs: () => (empty ? [] : inRun(run, 'oven-firmware')) }, () => clock += 6000);
  const ID = 'bakery.checks', book = await appsIn({ data, own: join(import.meta.dirname, '../../apps'), log: () => {}, read: { checks: results.checks, 'check-lines': results.lines }, run: { call: async () => null, stop() {} } });
  const files = createDevServer(new URL('../../client', import.meta.url).pathname), serve = files.listeners('request')[0]; files.removeAllListeners('request');
  files.on('request', async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname; if (!path.startsWith('/live/')) return serve(req, res);
    const say = (v) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); }, parts = []; for await (const c of req) parts.push(c); const b = parts.length ? JSON.parse(Buffer.concat(parts).toString() || 'null') : null, app = /^\/live\/app\/([\w.-]+)\/([\w.-]+)$/.exec(path);
    if (path === '/live/state') return say({ pid: 1, baker: '', load: 0, machines: [{ id: 'laptop', title: 'This Mac', kind: 'laptop', online: true }], projects: [{ id: 'mill', title: 'mill', path: '/w/mill', machine: 'laptop', color: 'yellow' }], agents: [{ id: 'c1', title: 'Fix the crust', project: 'mill', machine: 'laptop', cwd: '/w/mill', runtime: 'claude', model: '', working: true, failed: false, made: 1, touched: 1, lead: '', run: '', subs: [], asks: [] }] });
    if (path === '/live/apps' && req.method === 'GET') return say(book.list());
    if (app || path === '/live/apps') { try { return say({ ok: true, data: await (app ? book.call(app[1], app[2], b, THE_OWNER) : book.press(b)) }); } catch (e) { return say({ ok: false, error: e.message }); } }
    if (path === '/live/mac') { res.statusCode = 404; return res.end(); } if (path === '/live/jobs' || path === '/live/kinds') return say([]); return say({ ok: true, data: [] });
  });
  await new Promise((r) => files.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${files.address().port}/`;
  const wait = async (expr, what = expr) => { for (let i = 0; i < 60; i++) { if (await js(expr)) return; await nap(200); } assert.fail(what); };
  const tap = async (p) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await nap(500); };
  const press = async (label) => { const p = await js(`(()=>{const f=document.querySelector('.win[data-id="mods"] iframe'),b=[...f.contentDocument.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||x.textContent)===${JSON.stringify(label)});if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),o=f.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2]})()`); assert.ok(p, `the button ${label}`); await tap(p); };
  const mods = `document.querySelector('.win[data-id="mods"] iframe').contentDocument.body.innerText`, U = `a:${ID}:main`, W = `.win[data-id="${U}"]`;
  const place = async (h, w = 520) => { const layout = { wins: { mods: { x: 1100, y: 60, w: 460, h: 700, state: 'open' }, [U]: { x: 420, y: 12, w, h, state: 'open' }, ...Object.fromEntries(['jobs', 'machines', 'needs', 'notepad'].map((id) => [id, { x: 300, y: 30, w: 300, h: 300, state: 'closed' }])) }, order: ['mods', U] }; await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ text: 'plain', win: 'paper', power: 'on', sound: false, pins: ['terminal'] }))}); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify(layout))});`); await go(url); await wait(`!!document.querySelector('.win[data-id="mods"] iframe')`); await nap(1200); };
  const clip = () => js(`(()=>{const r=document.querySelector('${W}').getBoundingClientRect();return {x:r.x-8,y:r.y-8,width:r.width+20,height:r.height+20}})()`), take = async (name, h, w) => { await place(h, w); await js(`document.getElementById('sea2').style.visibility = 'hidden'`); await shot(name, await clip()); };
  const words = () => book.list().apps.find((a) => a.id === ID).rights, right = async (r) => press(`Checks: ${words().find((x) => x.right === r).words}`), on = () => words().filter((r) => r.on).map((r) => r.right).join();
  try {
    await go(url); await js(`localStorage.setItem('bakery.apps.v1', '[]')`); await place(560); await press('Add Checks'); await wait(`/It asks to:/.test(${mods})`, 'the rights are asked'); await shot('checks-card', { x: 1090, y: 50, width: 480, height: 720 });
    await press('Install'); await wait(`!!document.querySelector('${W} iframe')`, 'it opens'); empty = false; await take('checks-right1-off', 300);
    await right('read:checks'); assert.equal(on(), 'read:checks'); await take('checks-right2-off', 900); await right('read:check-lines'); await right('do:nav'); assert.equal(on(), 'read:checks,read:check-lines,do:nav');
    await take('checks', 1060); const box = await clip(), at = (x, y) => [box.x + x, box.y + y];
    await tap(at(72, 430)); await wait(`/Fix the crust/.test(document.body.innerText)`, 'Open chat opens it'); await shot('checks-open-chat'); await take('checks', 1060); await tap(at(300, 950)); for (const [k, code, text] of [['Tab', 9], ['o', 79, 'o']]) { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k === 'Tab' ? 'Tab' : 'KeyO', windowsVirtualKeyCode: code, ...(text ? { text } : {}) }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: code }); await nap(400); } await shot('checks-one-space', await clip());
    await right('do:nav'); assert.equal(on(), 'read:checks,read:check-lines'); await take('checks', 1060); await tap(at(72, 430)); await shot('checks-nav-off', await clip()); await right('do:nav'); await take('checks', 1060); await take('checks-narrow', 1060, 360); empty = true; await take('checks-empty', 300); quiet = true; await take('checks-quiet', 300); quiet = empty = false;
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await go(url); await nap(1500); await js(`document.getElementById('sea2').style.visibility = 'hidden'`); await shot('checks-phone'); empty = true; await go(url); await nap(1500); await js(`document.getElementById('sea2').style.visibility = 'hidden'`); await shot('checks-phone-empty'); console.log('ok');
  } catch (e) { console.log('mods says:', await js(mods).catch(() => '')); await shot('checks-failed'); throw e; } finally { files.close(); files.closeAllConnections(); }
};
