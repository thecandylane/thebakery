// The Creature app as the owner sees it: BROWSER_ARGS=--disable-features=IsolateSandboxedIframes node desk/e2e/browser.mjs desk/e2e/creature.mjs <folder for pictures>. The real page and the real book of apps, fed made-up agents; no engine.
// The switch keeps the sealed frames in the page's own process, so that a check can look into them; the seal itself is app-page.mjs and app-walls.mjs.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { appsIn } from '../apps.ts';
import { THE_OWNER } from '../may.ts';

export default async ({ go, js, shot, nap, send }) => {
  const ID = 'bakery.creature', U = `a:${ID}:main`, W = `.win[data-id="${U}"]`, RIGHT = 'read:agents', WORDS = { asleep: 'Asleep', working: 'Working', waiting: 'Waiting for you', done: 'Done' };
  let agents = [], battery = false, gone = false; const made = (...states) => { agents = states.map((state, i) => ({ id: `c${i}`, title: `Bake ${i}`, project: 'mill', state })); };
  const book = await appsIn({ data: mkdtempSync(join(tmpdir(), 'creature-browser-')), own: join(import.meta.dirname, '../../apps'), log: () => {}, read: { agents: async () => { if (gone) throw new Error('gone'); return agents; } }, run: { call: async () => null, stop() {} } });
  const files = createDevServer(new URL('../../client', import.meta.url).pathname), serve = files.listeners('request')[0]; files.removeAllListeners('request');
  files.on('request', async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname; if (!path.startsWith('/live/')) return serve(req, res);
    const say = (v) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); }, parts = []; for await (const c of req) parts.push(c); const b = parts.length ? JSON.parse(Buffer.concat(parts).toString() || 'null') : null, app = /^\/live\/app\/([\w.-]+)\/([\w.-]+)$/.exec(path);
    if (path === '/live/state') return say({ pid: 1, baker: '', load: 0, machines: [{ id: 'laptop', title: 'This Mac', kind: 'laptop', online: true }], projects: [], agents: [] });
    if (path === '/live/power') return say({ battery, low: false });
    if (path === '/live/apps' && req.method === 'GET') return say(book.list());
    if (app || path === '/live/apps') { try { return say({ ok: true, data: await (app ? book.call(app[1], app[2], b, THE_OWNER) : book.press(b)) }); } catch (e) { return say({ ok: false, error: e.message }); } }
    if (path === '/live/mac') { res.statusCode = 404; return res.end(); } if (path === '/live/jobs' || path === '/live/kinds') return say([]); return say({ ok: true, data: [] });
  });
  await new Promise((r) => files.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${files.address().port}/`;
  const until = async (f, what, ms = 12000) => { let v; for (const end = Date.now() + ms; Date.now() < end; await nap(150)) if (v = await f()) return v; assert.fail(what); };
  // Looks into the page of the app: the innermost frame that has the water.
  const all = (t) => [t.frame, ...(t.childFrames ?? []).flatMap(all)];
  const inside = async (expression) => { for (const f of all((await send('Page.getFrameTree')).frameTree).slice(1)) { const { executionContextId: contextId } = await send('Page.createIsolatedWorld', { frameId: f.id }); if (!contextId) continue; const r = await send('Runtime.evaluate', { contextId, returnByValue: true, expression: `document.getElementById('water') ? (${expression}) : undefined` }); if (r.result?.value !== undefined) return r.result.value; } };
  const now = () => inside(`({ word: water.ariaLabel, state: [...water.classList].filter((c) => c !== 'turned').join(), turned: water.classList.contains('turned'), moves: document.getAnimations().map((a) => a.animationName).join(), x: Math.round(fish.getBoundingClientRect().x), w: Math.round(fish.getBoundingClientRect().width), wide: innerWidth, over: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight })`);
  const is = async (state, what = state) => { const n = await until(async () => { const n = await now(); return n?.state === state && n; }, `${what}: not ${state}, but ${JSON.stringify(await now())}`); assert.equal(n.word, WORDS[state]); return n; };
  const tap = async (p) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await nap(400); };
  const press = async (label) => { const p = await js(`(()=>{const f=document.querySelector('.win[data-id="mods"] iframe'),b=[...f.contentDocument.querySelectorAll('button')].find(x=>(x.getAttribute('aria-label')||x.textContent)===${JSON.stringify(label)});if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),o=f.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2]})()`); assert.ok(p, `the button ${label}`); await tap(p); };
  const place = async (power) => { const layout = { wins: { mods: { x: 1100, y: 60, w: 460, h: 700, state: 'open' }, [U]: { x: 420, y: 60, w: 340, h: 240, state: 'open' }, ...Object.fromEntries(['jobs', 'machines', 'needs', 'notepad'].map((id) => [id, { x: 300, y: 30, w: 300, h: 300, state: 'closed' }])) }, order: ['mods', U] }; await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ text: 'plain', win: 'paper', power, sound: false, pins: ['terminal'] }))}); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify(layout))});`); await go(url); await until(() => js(`!!document.querySelector('.win[data-id="mods"] iframe')`), 'the desk is there'); await nap(1000); };
  const clip = () => js(`(()=>{const r=document.querySelector('${W}').getBoundingClientRect();return {x:r.x-8,y:r.y-8,width:r.width+20,height:r.height+20}})()`);
  const pic = async (name, all) => { await js(`document.getElementById('sea2').style.visibility = 'hidden'`); await shot(name, all ? undefined : await clip()); };   // the animals of the desk swim over every window
  const media = (value) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  // Every state once, each from made-up agents, with a picture.
  const every = async (name, look) => {
    made('idle', 'idle'); await look('asleep', name); made('works', 'idle'); await look('working', name); made('idle', 'idle'); await look('done', name); await is('asleep', 'after the jump');
    made('works', 'waits', 'idle'); await look('waiting', name);
  };
  try {
    await media('no-preference'); await go(url); await js(`localStorage.setItem('bakery.apps.v1', '[]')`); await place('off'); await press('Add Creature'); await until(() => js(`/It asks to:/.test(document.querySelector('.win[data-id="mods"] iframe').contentDocument.body.innerText)`), 'the right is asked'); await shot('creature-card', { x: 1090, y: 50, width: 480, height: 720 });
    made('works', 'waits'); await press('Install'); await until(now, 'it opens'); await nap(6000); assert.equal((await now()).state, 'asleep', 'without the right it sleeps, whatever the agents do');
    const words = book.list().apps.find((a) => a.id === ID).rights; assert.deepEqual(words.map((r) => [r.right, r.on]), [[RIGHT, false]]); await press(`Creature: ${words[0].words}`); await is('waiting', 'the right is on');
    const MOVES = { asleep: 'breathe', working: 'swim', waiting: 'breathe', done: 'jump' };
    await every('desktop', async (state, name) => { const n = await is(state); assert.ok(n.moves === MOVES[state], `${state} moves by ${n.moves}`); assert.ok(!n.over); await nap(1200); await pic(`creature-${name}-${state}`); });
    made('idle', 'waits', 'works'); await nap(5500); await is('waiting', 'one stops while another waits: waiting wins'); made('works', 'works', 'idle'); await is('working'); made('idle', 'works', 'idle'); await is('done', 'one stops, another goes on'); await is('working', 'and then the other shows');
    made('works'); await is('working'); await nap(5500); made(); await is('asleep', 'an agent that was put away is no jump');
    made('works'); await is('working'); const a = (await now()).x; await nap(1500); assert.notEqual((await now()).x, a, 'it swims'); const box = await clip(); await tap([box.x + 178, box.y + 150]); assert.equal((await now()).turned, true, 'a press turns it');
    await press(`Creature: ${words[0].words}`); await is('asleep', 'the right is taken away'); await press(`Creature: ${words[0].words}`); await is('working', 'and given again'); gone = true; await is('asleep', 'the desk does not answer'); gone = false; await is('working');
    // Still, while it is open: by the system's setting, then by the desk's low power. The page stays the same one, so it is still turned.
    const rests = async (why) => { const n = await until(async () => { const n = await now(); return n.moves === '' && n; }, why); assert.equal(n.turned, true); await nap(1200); assert.equal((await now()).x, n.x, `${why}: it does not move`); };
    await media('reduce'); await rests('Reduce motion'); await media('no-preference'); await until(async () => (await now()).moves === 'swim', 'it swims again');
    await place('auto'); await is('working'); assert.equal((await now()).moves, 'swim'); const b = await clip(); await tap([b.x + 178, b.y + 150]); battery = true; await js(`document.dispatchEvent(new Event('desk-power'))`); await rests('low power'); battery = false; await js(`document.dispatchEvent(new Event('desk-power'))`); await until(async () => (await now()).moves === 'swim', 'it swims again after low power');
    // Still from the start, by each of the two: every state shows by its place alone.
    for (const [name, m, power] of [['still', 'reduce', 'off'], ['lowpower', 'no-preference', 'on']]) { await media(m); made(); await place(power); await every(name, async (state) => { const n = await is(state); assert.equal(n.moves, '', `${name} ${state}`); if (name === 'still') await pic(`creature-${name}-${state}`); }); }
    // The phone
    await media('no-preference'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); made(); await js(`localStorage.setItem('bakery.settings.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('bakery.settings.v1')), power: 'off' }))`); await go(url); await until(now, 'it is on the phone');
    await every('phone', async (state, name) => { const n = await is(state); assert.equal(n.moves, MOVES[state]); assert.ok(n.wide > 340 && !n.over, `the width of the phone: ${n.wide}`); await nap(1200); await pic(`creature-${name}-${state}`, true); }); console.log('ok');
  } catch (e) { console.log('the page:', JSON.stringify(await now().catch(() => ''))); await shot('creature-failed'); throw e; } finally { files.close(); files.closeAllConnections(); }
};
