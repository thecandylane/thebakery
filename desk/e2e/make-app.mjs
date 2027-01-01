// "Make an app", sharing it and presets in a real browser, on throwaway desks with one throwaway engine and a made-up agent program: the field, the app beside its chat, an error that goes back and is fixed,
// a right that is asked for later, the file on another desk, each preset at two sizes, back to before, and one's own setup.
// node desk/e2e/browser.mjs desk/e2e/make-app.mjs <folder> [port]. MAKE_PORTS: the first of the four ports it takes. MAKE_ONLY=presets: that part alone
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ENGINE = Number(process.env.MAKE_PORTS) || 47950, PATH = process.env.PATH.split(':').filter((d) => !d.endsWith('/bakery-fence/outside')).join(':');
// It does what a chat does: reads AGENTS.md, writes the example that stands there, first with a mistake in it. Told of the mistake, it takes it out. Asked for more, it wants one right more.
const TOY = `import { createInterface } from 'node:readline'; import { randomUUID } from 'node:crypto'; import { readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o })), cwds = new Map();
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), s = m.params?.sessionId;
  if (!m.method) return;
  const say = (text) => send({ method: 'session/update', params: { sessionId: s, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } }), nap = (ms) => new Promise((r) => setTimeout(r, ms));
  let result = {};
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: {} };
  if (m.method === 'session/new') { const id = randomUUID(); cwds.set(id, m.params.cwd); result = { sessionId: id }; }
  if (m.method === 'session/prompt') {
    const words = m.params.prompt.map((p) => p.text ?? '').join(' '), at = cwds.get(s), guide = readFileSync(join(at, 'AGENTS.md'), 'utf8'), block = (x) => guide.split('\`\`\`' + x + '\\n')[1].split('\`\`\`')[0], put = (f, t) => writeFileSync(join(at, 'app', f), t);
    if (words.includes('The Bakery, not the owner')) { say('The page calls something that is not there. I take it out.'); await nap(800); put('index.html', block('html')); say(' It works now.'); }
    else if (words.includes('projects')) { const j = JSON.parse(block('json')); j.rights.read = ['projects']; await nap(500); put('bakery-app.json', JSON.stringify(j, null, 2)); say('It can show your projects once you allow it.'); }
    else { say('I read AGENTS.md and make a small app that counts glasses of water.'); await nap(1500); put('index.html', block('html') + '\\n<script>\\ndrinkMore();\\n</script>'); put('bakery-app.json', block('json')); say(' There it is: Water.'); }
    result = { stopReason: 'end_turn' };
  }
  if (m.id != null) send({ id: m.id, result });
});`;

export default async ({ go, js, shot, nap, send, click }) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'make-'))), home = join(root, 'paseo'), desks = [];
  const env = { ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH, HOME: root, PASEO_HOME: home, GIT_CONFIG_NOSYSTEM: '1', TMPDIR: root, SHELL: '/bin/sh', NODE_NO_WARNINGS: '1' };
  const cli = (...a) => execFileSync('paseo', a, { cwd: root, env, timeout: 100000, encoding: 'utf8' });
  const until = async (what, f, secs = 25) => { for (const end = Date.now() + secs * 1000; Date.now() < end;) { const v = typeof f === 'string' ? await js(f) : await f(); if (v) return v; await nap(100); } await shot('failed'); assert.fail(what); };
  const desk = async (port, name) => {
    const data = join(root, name); mkdirSync(data, { recursive: true }); writeFileSync(join(data, 'first.json'), JSON.stringify({ v: 1, fresh: false, open: false, step: 'done' }));
    const p = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, DESK_TEST: '1', DESK_FILES: data, PORT: String(port), PASEO_WS: String(ENGINE) } }); desks.push(p);
    const at = `http://127.0.0.1:${port}/`; for (let i = 0; i < 150; i++) { if (await fetch(at).then((r) => r.ok, () => false)) break; await nap(100); } return { p, at, data };
  };
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  // The Mods window's page, and the presses in it
  const MODS = `document.querySelector('.win[data-id="mods"] iframe')?.contentDocument`, inMods = (x) => js(`(() => { const d = ${MODS}; if (!d) return null; return ${x}; })()`), has = (sel) => until(`${sel} in Mods`, `!!${MODS}?.querySelector(${JSON.stringify(sel)})`);
  const press = async (sel) => { await has(sel); await inMods(`d.querySelector(${JSON.stringify(sel)}).click()`); await nap(250); };
  const type = (text) => inMods(`(() => { const f = d.querySelector('[data-k="ask"]'); f.value = ${JSON.stringify(text)}; f.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const act = (id, args = {}) => js(`import('/actions.ts').then((m) => m.run('${id}', ${JSON.stringify(args)}))`), list = () => js(`fetch('/live/apps').then((r) => r.json())`), post = (b) => js(`fetch('/live/apps', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ${JSON.stringify(JSON.stringify(b))} }).then((r) => r.json())`);
  const wins = () => js(`[...document.querySelectorAll('.win')].filter((x) => !x.hidden && getComputedStyle(x).visibility !== 'hidden').map((x) => { const b = x.getBoundingClientRect(); return { id: x.dataset.id, x: b.x, y: b.y, r: b.right, b: b.bottom }; })`);
  const pick = (name, text) => inMods(`(() => { const t = new d.defaultView.DataTransfer(), i = d.querySelector('input[accept=".bakery"]'); t.items.add(new d.defaultView.File([${JSON.stringify(text)}], ${JSON.stringify(name)})); i.files = t.files; i.dispatchEvent(new Event('change')); return true; })()`);
  // Every card that comes, with each right on, as an owner would who says yes to all
  const allCards = async () => { for (let i = 0; i < 12; i++) { await until('a card or the end of them', `${MODS} === undefined || !!${MODS}?.querySelector('[data-k="card-go"]') || !document.querySelector('.win[data-id="mods"]')`); if (!(await inMods(`!!d.querySelector('[data-k="card-go"]')`))) return i; const t = await inMods(`d.querySelector('.appcard .hd').textContent`); await inMods(`(() => { for (;;) { const s = d.querySelector('.appcard [role=switch][aria-checked=false]'); if (!s) return true; s.click(); } })()`); await inMods(`d.querySelector('[data-k="card-go"]').click()`); await until('the next', `${MODS}?.querySelector('.appcard .hd')?.textContent !== ${JSON.stringify(t)}`); await nap(300); } return 12; };
  try {
    mkdirSync(home); writeFileSync(join(root, 'toy.mjs'), TOY); writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE}`, relay: { enabled: false } }, agents: { providers: { ...Object.fromEntries(['claude', 'codex', 'copilot', 'opencode', 'pi'].map((x) => [x, { enabled: false }])), toy: { extends: 'acp', label: 'Toy', command: [process.execPath, join(root, 'toy.mjs')] } } } }));
    await size(1440, 900); cli('daemon', 'start', '--home', home, '--timeout', '90');
    if (process.env.MAKE_ONLY !== 'presets') {
    const one = await desk(ENGINE + 1, 'one'); await go(one.at);

    // Make: the field, the chat, and the app beside it
    await act('window.open', { window: 'mods' }); await press('[data-k="app-make"]'); await type('Count how many glasses of water I drink'); await shot('1-field'); await press('[data-k="ask-go"]');
    await until('its chat', `!!document.querySelector('.apane[data-thread]')`); const slug = readdirSync(join(one.data, 'made'))[0]; assert.equal(slug, 'count-how-many');
    const id = (await until('the app is in', async () => (await list()).apps.find((a) => a.made))).id; await until('its window', `!!document.querySelector('.win[data-id="a:${id}:main"] iframe')`); await has('[data-k="card-go"]'); await shot('2-made');
    assert.ok((await list()).apps[0].rights.every((r) => !r.on), 'nothing is granted by itself');
    await until('the error went back and was fixed', async () => (await list()).apps[0].rev >= 2, 40); await until('no fault is left', async () => (await list()).made[0].state === 'in' || (await list()).made[0].said, 10);
    const chat = (await list()).made[0].chat, words = `document.querySelector('.win[data-id="space"]').innerText`; await until('the chat says so', `/is not defined/.test(${words})`); const said = await js(words); assert.match(said, /drinkMore is not defined|a name is not defined/); assert.match(said, /line [0-9]+/);
    assert.equal(await js(`[...document.querySelectorAll('.side, #side, aside')].some((x) => /\\bApps\\b/.test(x.innerText) && /count-how/.test(x.innerText))`), false, 'no project in the sidebar');
    await has('[data-k="card-go"]'); await inMods(`(() => { d.querySelector('.appcard [role=switch]').click(); return true; })()`); await press('[data-k="card-go"]'); await until('the right is on', async () => (await list()).apps[0].rights[0].on);
    await js(`document.querySelector('.win[data-id="mods"] .link[aria-label^="Close"]').click()`); await nap(900); await shot('3-beside');
    // Change it: the same chat; what it asks for anew comes as the card, and what was allowed stays
    await act('window.open', { window: 'mods' }); await press(`[data-k="change-${id}"]`); assert.equal((await list()).made[0].chat, chat);
    assert.equal((await js(`fetch('/live/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: '${chat}', text: 'Show my projects too' }) }).then((r) => r.json())`)).ok, true);
    await until('the new right is asked', async () => (await list()).apps[0].rights.some((r) => r.fresh), 30); await has('[data-k="card-go"]'); assert.deepEqual((await list()).apps[0].rights.map((r) => r.on), [true, false]); await shot('4-asks'); await press('[data-k="card-no"]');
    // Share: one file, and it holds nothing of this desk
    await has(`[data-k="share-${id}"]`); await inMods(`(() => { d.querySelector('[data-k="share-${id}"]').scrollIntoView({ block: 'center' }); return true; })()`); await press(`[data-k="share-${id}"]`); await shot('5-share'); const file = (await post({ op: 'share', app: id })).data; assert.match(file.name, /[.]bakery$/); assert.ok(!file.text.includes(root) && !file.text.includes('glasses of water I drink')); console.log('OK make, change, share');

    // On another desk: the card of a stranger, nothing on
    const two = await desk(ENGINE + 2, 'two'); await go(two.at); await act('window.open', { window: 'mods' }); await press('[data-k="app-add"]'); await has('[data-k="add-file"]'); await pick(file.name, file.text); await has('.appcard'); assert.match(await inMods(`d.querySelector('.appcard').innerText`), /not checked by anyone/); await shot('6-add');
    await press('[data-k="card-go"]'); await until('it is in', async () => (await list()).apps.length === 1); assert.ok((await list()).apps[0].rights.every((r) => !r.on)); await pick('bad.bakery', file.text.replace('"path": "index.html"', '"path": "../index.html"')); await until('a hostile file is refused', `/no path inside/.test(${MODS}.body.innerText)`); console.log('OK the file on another desk'); one.p.kill(); two.p.kill();
    }

    // Presets: what changes, each app by its card, how it looks at both sizes, and back
    const three = await desk(ENGINE + 3, 'three'); await go(three.at); const before = (await wins()).map((w) => w.id).sort();
    for (const p of ['solo-developer', 'security-research', 'student', 'small-business', 'calm-desk']) for (const [w, h] of [[1440, 900], [1280, 720]]) {
      await size(w, h); await nap(300); await act('preset.look'); await has(`[data-k="preset-${p}"]`); if (p === 'solo-developer' && w === 1440) await shot('7-presets'); await press(`[data-k="preset-${p}"]`); await has('[data-k="preset-use"]'); if (p === 'solo-developer' && w === 1440) { await inMods(`(() => { d.querySelector('.appcard').scrollIntoView({ block: 'end' }); return true; })()`); await shot('8-changes'); }
      assert.equal((await list()).apps.length, 0, 'looking adds nothing'); await press('[data-k="preset-use"]'); if (p === 'solo-developer' && w === 1440) { await has('.appcard'); await nap(700); await shot('9-card'); }
      await allCards(); await until('Mods is gone', `!document.querySelector('.win[data-id="mods"]')`); await nap(1500); await shot(`preset-${p}-${w}`);
      const floor = await js(`document.getElementById('desk').getBoundingClientRect().bottom`), l = await wins(), want = JSON.parse(readFileSync(join(import.meta.dirname, '../../presets', p, 'bakery-preset.json'), 'utf8')).windows.map((x) => (x.id.includes(':') ? `a:${x.id}` : x.id)); assert.deepEqual(l.map((x) => x.id).sort(), want.sort(), `${p} at ${w}`);
      for (const a of l) { assert.ok(a.x >= 0 && a.r <= w + 1 && a.b <= floor + 1, `${p}: ${a.id} over the edge at ${w}`); for (const b of l) if (a !== b) assert.ok(a.r <= b.x + 1 || b.r <= a.x + 1 || a.b <= b.y + 1 || b.b <= a.y + 1, `${p}: ${a.id} on ${b.id} at ${w}`); }
      await act('preset.look'); await press('[data-k="preset-back"]'); await until('its apps are gone', async () => (await list()).apps.length === 0); await js(`document.querySelector('.win[data-id="mods"] .link[aria-label^="Close"]')?.click()`); await nap(500); assert.deepEqual((await wins()).map((x) => x.id).sort(), before, `back from ${p}`);
    }
    console.log('OK five presets, two sizes');
    // One's own setup goes out as a file and comes in again
    await size(1440, 900); await act('window.open', { window: 'notepad' }); await act('preset.look'); await press('[data-k="preset-save"]'); await has('.parts'); await type('My desk'); await shot('10-save');
    const mine = await js(`new Promise((yes) => { const f = document.querySelector('.win[data-id="mods"] iframe').contentWindow, was = f.URL.createObjectURL; f.URL.createObjectURL = (b) => { b.text().then(yes); return was.call(f.URL, b); }; f.document.querySelector('[data-k="ask-go"]').click(); setTimeout(() => yes(''), 5000); })`);
    assert.equal(JSON.parse(mine).kind, 'preset'); assert.ok(!mine.includes(root)); await pick('my-desk.bakery', mine); await has('[data-k="preset-use"]'); assert.match(await inMods(`d.querySelector('.appcard').innerText`), /My desk/);
    console.log('MAKE AN APP OK');
  } finally {
    for (const p of desks) p.kill(); try { cli('daemon', 'stop', '--home', home); } catch { /* it never started */ } await nap(500); rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
};
