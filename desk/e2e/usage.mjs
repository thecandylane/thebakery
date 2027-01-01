// The Usage app as the owner sees it: node desk/e2e/browser.mjs desk/e2e/usage.mjs <folder for pictures>. The real page, the real book of apps and the real counter (desk/usage.ts), fed made-up agents over eleven days; no engine.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { appsIn } from '../apps.ts';
import { THE_OWNER } from '../may.ts';
import { hostsIn, trouble, usageBook } from '../usage.ts';

export default async ({ go, js, shot, nap, send }) => {
  const data = mkdtempSync(join(tmpdir(), 'usage-browser-')), DAY = 864e5, today = new Date(); today.setHours(9, 12, 0, 0); let t = today.getTime() - 10 * DAY, empty = true, quiet = false;
  const usage = await usageBook({ file: join(data, 'usage.json'), now: () => t, plan: async (_h, p) => p === 'claude' }), fresh = await usageBook({ file: join(data, 'none.json'), plan: async () => false });
  const chats = [['c1', 'claude', 'claude-opus-5-6', 'mill', 3.1], ['c2', 'claude', 'claude-sonnet-5-6', 'bakery-site', 0.9], ['c3', 'omp', 'grok-4', 'mill', 0.6], ['c4', 'codex', 'gpt-5-codex', 'oven-firmware', 0]], had = {}, SHAPE = [0.4, 1.1, 0.8, 1.6, 0.2, 0, 1.3, 2.1, 1.7, 0.9, 1.2];
  for (const [d, k] of SHAPE.entries()) { t = today.getTime() - (10 - d) * DAY + 36e5; if (k) await usage.saw('', chats.map(([id, provider, model, projectName, c], i) => { const h = had[id] ??= { cost: 0, in: 0, out: 0 }, inp = Math.round(k * c * 9000), out = Math.round(k * c * 14000); h.cost += c * k * (1 + 0.2 * i); h.in += inp; h.out += out; return { id, provider, model, projectName, status: 'running', createdAt: new Date(today.getTime() - 10 * DAY + 1000).toISOString(), updatedAt: new Date(t).toISOString(), lastUsage: c ? { totalCostUsd: h.cost, inputTokens: provider === 'omp' ? h.in : inp, outputTokens: provider === 'omp' ? h.out : out, cachedInputTokens: inp * 30 } : { inputTokens: 900, outputTokens: 40 } }; })); }
  mkdirSync(join(data, 'events')); const line = (d, kind, id, action, why) => ({ v: 1, at: new Date(today.getTime() - d * DAY).toISOString(), org: 'local', actor: { kind, id }, action, resource: '/Users/x/secret', ok: false, why });
  for (const e of [line(0, 'user', 'owner', 'git.push', 'remote: no'), line(1, 'app', 'acme.weather', 'read', 'not granted'), line(1, 'app', 'acme.weather', 'read', 'not granted'), line(3, 'user', 'owner', 'start', 'offline')]) writeFileSync(join(data, 'events', `${e.at.slice(0, 7)}.jsonl`), JSON.stringify(e) + '\n', { flag: 'a' });
  const read = async () => (empty ? fresh.view({ now: null, trouble: [], hosts: null }) : usage.view({ now: { working: 3, waiting: 1, failed: 1 }, trouble: await trouble(data, t), hosts: hostsIn([{ host: 'telemetry.example.com', count: 12, at: t - 36e5, refused: true }, { host: 'example.org', count: 3, at: t, refused: false }], t) }));
  const book = await appsIn({ data, own: join(import.meta.dirname, '../../apps'), log: () => {}, read: { usage: async () => { if (quiet) throw new Error('gone'); return read(); } }, run: { call: async () => null, stop() {} } });
  const files = createDevServer(new URL('../../client', import.meta.url).pathname), serve = files.listeners('request')[0]; files.removeAllListeners('request');
  files.on('request', async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname; if (!path.startsWith('/live/')) return serve(req, res);
    const say = (v) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); }, parts = []; for await (const c of req) parts.push(c); const b = parts.length ? JSON.parse(Buffer.concat(parts).toString() || 'null') : null, app = /^\/live\/app\/([\w.-]+)\/([\w.-]+)$/.exec(path);
    if (path === '/live/state') return say({ pid: 1, baker: '', load: 0, machines: [{ id: 'laptop', title: 'This Mac', kind: 'laptop', online: true }], projects: [], agents: [] });
    if (path === '/live/apps' && req.method === 'GET') return say(book.list());
    if (app || path === '/live/apps') { try { return say({ ok: true, data: await (app ? book.call(app[1], app[2], b, THE_OWNER) : book.press(b)) }); } catch (e) { return say({ ok: false, error: e.message }); } }
    if (path === '/live/mac') { res.statusCode = 404; return res.end(); } if (path === '/live/jobs' || path === '/live/kinds') return say([]); return say({ ok: true, data: [] });
  });
  await new Promise((r) => files.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${files.address().port}/`;
  const wait = async (expr, what = expr) => { for (let i = 0; i < 60; i++) { if (await js(expr)) return; await nap(200); } assert.fail(what); };
  const press = async (label) => { const p = await js(`(()=>{const f=document.querySelector('.win[data-id="mods"] iframe'),b=[...f.contentDocument.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||x.textContent)===${JSON.stringify(label)});if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),o=f.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2]})()`); assert.ok(p, `the button ${label}`); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await nap(500); };
  const mods = `document.querySelector('.win[data-id="mods"] iframe').contentDocument.body.innerText`, W = '.win[data-id="a:bakery.usage:main"]', U = 'a:bakery.usage:main';
  const place = async (h) => { const layout = { wins: { mods: { x: 1100, y: 60, w: 460, h: 640, state: 'open' }, [U]: { x: 420, y: 12, w: 560, h, state: 'open' }, ...Object.fromEntries(['jobs', 'machines', 'needs', 'notepad'].map((id) => [id, { x: 300, y: 30, w: 300, h: 300, state: 'closed' }])) }, order: ['mods', U] }; await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ text: 'plain', win: 'paper', power: 'on', sound: false, pins: ['terminal'] }))}); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify(layout))}); addEventListener('beforeunload', () => {});`); await go(url); await wait(`!!document.querySelector('.win[data-id="mods"] iframe')`); await nap(1000); };
  const clip = () => js(`(()=>{const r=document.querySelector('${W}').getBoundingClientRect();return {x:r.x-8,y:r.y-8,width:r.width+20,height:r.height+20}})()`);
  try {
    await go(url); await js(`localStorage.setItem('bakery.apps.v1', '[]')`); await place(680);
    await press('Add Usage'); await wait(`/It asks to:/.test(${mods})`, 'the rights are asked'); console.log(`--- the card:\n${await js(`document.querySelector('.win[data-id="mods"] iframe').contentDocument.querySelector('.appcard').innerText`)}\n---`); await shot('usage-card', { x: 1090, y: 50, width: 480, height: 660 });
    await press('Install'); await wait(`!!document.querySelector('${W} iframe')`, 'it opens'); await nap(900); await shot('usage-not-granted', await clip());
    await press(`Usage: ${book.list().apps[0].rights[0].words}`); assert.ok(book.list().apps[0].rights[0].on); await place(680); await shot('usage-empty', await clip());
    empty = false; await place(955); await js(`document.getElementById('sea2').style.visibility = 'hidden'`); await shot('usage', await clip()); await place(420); const at = await js(`(()=>{const r=document.querySelector('${W} .body').getBoundingClientRect();return [r.x+r.width*.73,r.y+150]})()`); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }); await nap(300); await shot('usage-low', await clip());
    quiet = true; await place(420); await shot('usage-quiet', await clip()); console.log('ok');
  } catch (e) { console.log('mods says:', await js(mods)); await shot('usage-failed'); throw e; } finally { files.close(); files.closeAllConnections(); }
};
