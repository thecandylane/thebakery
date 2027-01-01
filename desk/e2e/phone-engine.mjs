// Steps for browser.mjs: the phone on real engines. Two throwaway engines of our own and two real desk servers: the mini's in its two halves (the front from a pack, on a socket that is held for it; the back without a screen, behind its key), and the MacBook's, whose engine is linked to the mini's.
// A real Claude chat on the mini runs 45 small commands; the phone opens it, gets the end, and the older entries on asking. Only `tailscale serve` is played. It costs a few cents.
// BROWSER_ARGS=--ignore-certificate-errors node desk/e2e/browser.mjs desk/e2e/phone-engine.mjs <folder> [port]. Engines on 48083 and 48084, desks on 48085 and 48086, doors on 48087 and 48088.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pack } from '../phone-pack.ts';
import { frontAt } from './front.mjs';
import { ALL, PROJECTS, SETTINGS } from './phone-ways.mjs';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'phone-engine-'))), KEY = 'cd'.repeat(32), FRONT = join(DIR, 'mini-front'), ENGINE = { mini: 48083, macbook: 48084 }, DESK = { mini: 48085, macbook: 48086 }, DOOR = { mini: 48087, macbook: 48088 };
const { PASEO_WORKSPACE_ID: _w, ...clean } = process.env, env = (h) => ({ ...clean, PASEO_HOME: join(DIR, h) });
const paseo = (h, cwd, ...a) => execFileSync('paseo', a, { cwd, env: env(h), encoding: 'utf8', timeout: 120000 });
const halt = (h) => { try { paseo(h, DIR, 'daemon', 'stop', '--home', join(DIR, h)); } catch { /* it was not running */ } };

export default async ({ go, js, shot, nap, send }) => {
  const kids = [], fronts = [], t0 = Date.now(), step = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, s);
  const until = async (what, f, s = 60) => { for (const end = Date.now() + s * 1000; ;) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for ${what}: ${await js('document.body.innerText.slice(0, 500)').catch(() => '')}`); await nap(300); } };
  const code = (...a) => execFileSync('node', [join(DIR, 'pack/desk/phone-code.ts'), ...a], { env: { ...env('mini'), BAKERY_PHONE_DATA: FRONT, NODE_NO_WARNINGS: '1' }, encoding: 'utf8' });
  const live = (h, path, body) => { const at = `http://127.0.0.1:${DESK[h]}`, key = h === 'mini' ? KEY : JSON.parse(readFileSync(join(DIR, 'macbook-desk', 'door.json'), 'utf8')).key; return fetch(`${at}/live/${path}`, { headers: { 'x-bakery-door': key, Origin: at, 'Content-Type': 'application/json' }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) }).then((r) => r.json()); };
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:mini.localhost,DNS:macbook.localhost', '-keyout', join(DIR, 'k'), '-out', join(DIR, 'c')], { stdio: 'ignore' });
    for (const h of ['mini', 'macbook']) {
      const toy = join(DIR, `${h}-files`, `toy-${h}`); mkdirSync(join(DIR, h), { recursive: true }); mkdirSync(toy, { recursive: true }); writeFileSync(join(toy, 'where.txt'), h);
      writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE[h]}`, relay: { enabled: false } } }));
      execFileSync('sh', ['-c', 'git init -q && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
      paseo(h, DIR, 'daemon', 'start', '--home', join(DIR, h), '--timeout', '90'); paseo(h, toy, 'project', 'create', '.');
    }
    paseo('macbook', DIR, 'host', 'add', `tcp://127.0.0.1:${ENGINE.mini}`, '--label', 'Mac mini'); step('two engines');
    const out = {}; mkdirSync(join(DIR, 'mini-desk')); mkdirSync(FRONT, { mode: 0o700 }); for (const f of [join(DIR, 'mini-desk/phone-back.key'), join(FRONT, 'back.key')]) writeFileSync(f, KEY, { mode: 0o600 });
    await pack(join(DIR, 'pack')); writeFileSync(join(DIR, 'pack/node'), ''); const front = frontAt({ code: join(DIR, 'pack'), from: join(DIR, 'pack'), data: FRONT, port: DOOR.mini, back: DESK.mini, name: 'mini.localhost', every: 5000 }); kids.push({ kill: () => front.stop() });
    for (const h of ['mini', 'macbook']) {
      kids.push(spawn('node', [join(import.meta.dirname, h === 'mini' ? '../phone-back.ts' : '../server.ts')], { cwd: DIR, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env(h), NODE_NO_WARNINGS: '1', DESK_TEST: '1', PORT: String(DESK[h]), PASEO_WS: String(ENGINE[h]), DESK_FILES: join(DIR, `${h}-desk`), ...(h === 'mini' ? {} : { DESK_PHONE_PORT: String(DOOR[h]), BAKERY_PHONE_NAME: `${h}.localhost` }) } }));
      const host = `${h}.localhost`, f = createServer({ key: readFileSync(join(DIR, 'k')), cert: readFileSync(join(DIR, 'c')) }, (q, r) => {
        const head = { ...q.headers, host: `${host}:${DOOR[h]}`, 'tailscale-user-login': 'owner@example.com' }; if (head.origin === `https://${host}:${f.address().port}`) head.origin = `https://${host}:${DOOR[h]}`;
        const to = request({ host: '127.0.0.1', port: DOOR[h], path: q.url, method: q.method, headers: head }, (g) => { r.writeHead(g.statusCode, g.headers); g.pipe(r); }); to.on('error', () => r.destroy()); q.pipe(to);
      }); await new Promise((r) => f.listen(0, '127.0.0.1', r)); fronts.push(f); out[h] = f.address().port;
    }
    await until('both desks', async () => (await live('mini', 'state')).projects.length && (await live('macbook', 'state')).projects.length === 2); await until(`the front: ${front.log()}`, () => /^up$/m.test(front.log())); step('two desks and a front');
    assert.equal((await fetch(`http://127.0.0.1:${DESK.mini}/live/state`)).status, 403, 'the mini\'s server is shut from its first minute');
    const start = (await live('mini', 'start', { project: 'toy-mini', runtime: 'claude', model: 'claude-haiku-5-5', mode: 'bypassPermissions', title: 'Forty-five', text: 'Run these with the Bash tool, one call for each and never two in one call: `echo step 1`, then `echo step 2`, and so on up to `echo step 45`. Say nothing between them. At the end say only: finished.' })); assert.ok(start.ok, JSON.stringify(start)); const id = start.data.id;
    // ---- the phone, meanwhile
    await send('Security.setIgnoreCertificateErrors', { ignore: true }); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(navigator, 'standalone', { value: true })` });
    const tap = async (sel) => { await until(sel, () => js(`!!document.querySelector(${JSON.stringify(sel)})`), 20); await js(`document.querySelector(${JSON.stringify(sel)}).click()`); await nap(300); }, type = (k, v) => js(`(()=>{const f=document.querySelector('[data-k="${k}"]');f.value=${JSON.stringify(v)};f.dispatchEvent(new Event('input'))})()`);
    const typed = async (h) => (h === 'mini' ? /Code: (\S+)/.exec(code())[1] : (await live(h, 'phone', { op: 'add' })).data.code);
    await go(`https://mini.localhost:${out.mini}/`); const one = await typed('mini'); await go(`https://mini.localhost:${out.mini}/`); await js(`document.getElementById('code').value = '${one}'; document.querySelector('form button').click()`);
    await until('the phone', () => js(`!!document.querySelector('.ph-hd')`)); await js(ALL); await until('the chat on the phone', () => js(`!!document.querySelector('[data-chat="${id}"]')`)); step('the phone is in');
    await js(SETTINGS); await tap('[data-k="door"]'); await type('door-name', `macbook.localhost:${out.macbook}`); await type('door-code', await typed('macbook')); await tap('[data-k="door-add"]');
    await until('its line in Settings', () => js(`!!document.querySelector('[data-k="door-remove"]')`)); await js(PROJECTS); await until('two machines', () => js(`document.querySelectorAll('.ph-mq').length === 2`)); await shot('engine-machines'); step(`machines: ${await js(`[...document.querySelectorAll('.ph-mq')].map((e) => e.textContent).join(', ')`)}`);
    await js(ALL); await nap(600); assert.equal(await js(`document.querySelectorAll('[data-chat="${id}"]').length`), 1, 'both desks know that chat; the phone shows it once');
    let failed = false; await until('the end of its turn', async () => { const a = (await live('mini', 'state')).agents.find((x) => x.id === id); if (a?.failed) { failed = true; return true; } return a && !a.working && (await live('mini', `chat?id=${id}&n=30`)).hasOlder; }, 280); assert.ok(!failed, 'the program of the test chat failed; its engine says why'); step('45 commands ran');
    const first = await live('mini', `chat?id=${id}&n=30`), more = await live('mini', `chat?id=${id}&n=60`), all = await live('mini', `chat?id=${id}&n=3000`); assert.ok(first.entries.length <= 60 && first.entries.length < all.entries.length, `${first.entries.length} of ${all.entries.length}`); step(`entries: ${first.entries.length}, ${more.entries.length}, all ${all.entries.length}`);
    // ---- its end, then the older ones, to the first
    await go(`https://mini.localhost:${out.mini}/`); await js(ALL); await js(`document.querySelector('[data-k="idle"]')?.click()`); await tap(`[data-chat="${id}"]`); await until('its end', () => js(`document.querySelector('.alog')?.innerText.includes('inished')`), 20);
    const has = (t) => js(`document.querySelector('.alog').textContent.includes(${JSON.stringify(t)})`), steps = () => js(`(new Set(document.querySelector('.alog').textContent.match(/step \\d+/g) ?? [])).size`);
    const opened = () => js(`document.querySelectorAll('.alog details:not([open]) > summary').forEach((e) => e.click())`); await opened(); await nap(400);
    const seen = [await steps()]; await shot('engine-chat');   // the end folds into less than the screen, so the page before it may be here already (fillPane, client/agent-pane.ts)
    for (let i = 0; i < 5 && await js(`!!document.querySelector('.ph-older')`); i++) { await tap('.ph-older'); await until('older ones', () => js(`!document.querySelector('.ph-older')?.disabled`), 20); await nap(500); await opened(); await nap(300); seen.push(await steps()); }
    assert.ok(await has('Run these with the Bash tool'), 'the first message is there'); assert.equal(await steps(), 45, `every command once: ${seen}`); assert.equal(await js(`!!document.querySelector('.ph-older')`), false, 'and nothing older is offered'); await shot('engine-older'); step(`commands in sight after each press: ${seen}`);
    assert.match(code('list'), /iPhone|Phone/);
    console.log('PHONE ENGINE OK');
  } finally { for (const k of kids) k.kill(); for (const f of fronts) { f.close(); f.closeAllConnections(); } halt('macbook'); halt('mini'); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
};
