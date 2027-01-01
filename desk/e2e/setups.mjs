// A whole setup from one file, in a real browser on a throwaway desk and engine: the card shows every word, its tools are off, one is turned on by the line it shows, one's own are added beside it
// (a skill by its folder, chosen and dropped), it is saved by ticks, and going back takes away what came and nothing else.
// node desk/e2e/browser.mjs desk/e2e/setups.mjs <folder> [port]. SETUP_PORTS: the first of the two ports it takes
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPack, writePack } from '../pack.ts';
import { serversOf, setupOf } from '../engine/server/setups.ts';

const ENGINE = Number(process.env.SETUP_PORTS) || 48690, PATH = process.env.PATH.split(':').filter((d) => !d.endsWith('/bakery-fence/outside')).join(':');
const SKILL = '---\nname: release-notes\ndescription: How to write what changed in a release\n---\n# Release notes\n\nOne line for each change, the most useful first.\nSay what a person can do now, not which file changed.';
const PRESET = { name: 'Tidy maker', about: 'Small steps, short words, and notes for each release', bakery: '>=1.0.0', agents: ['claude', 'codex'], look: { time: 'day' }, windows: [{ id: 'notepad', x: 0, y: 0, w: 45, h: 60 }],
  rules: [{ title: 'Small steps', text: 'Do one thing at a time and say what you did.\nRun the checks of what you changed before you say that it is done.' }, { title: 'Plain words', text: 'Write short sentences. Explain a term the first time it comes up.' }], skills: ['release-notes'],
  tools: [{ name: 'time', about: 'Tells the time in any zone', npm: 'mcp-example-time@1.2.3', args: ['--zone=UTC'] }, { name: 'library-docs', about: 'Looks up the docs of a library', url: 'https://docs.example.com/mcp' }, { name: 'tickets', about: 'Reads the tickets of a team', url: 'https://tickets.example.com/mcp', key: true }] };
const PACK = writePack('preset', new Map([['bakery-preset.json', Buffer.from(JSON.stringify(PRESET))], ['skills/release-notes/SKILL.md', Buffer.from(SKILL)], ['skills/release-notes/words.txt', Buffer.from('Added, changed, fixed, removed.')]]));

export default async ({ go, js, shot, nap, send, seen }) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'setups-'))), home = join(root, 'paseo'), data = join(root, 'desk'), env = { ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH, HOME: root, PASEO_HOME: home, GIT_CONFIG_NOSYSTEM: '1', TMPDIR: root, SHELL: '/bin/sh', NODE_NO_WARNINGS: '1' }; let server;
  const cli = (...a) => execFileSync('paseo', a, { cwd: root, env, timeout: 100000, encoding: 'utf8' });
  const until = async (what, f, secs = 15) => { for (const end = Date.now() + secs * 1000; Date.now() < end;) { const v = typeof f === 'string' ? await js(f) : await f(); if (v) return v; await nap(100); } await shot('failed'); assert.fail(what); };
  const MODS = `document.querySelector('.win[data-id="mods"] iframe')?.contentDocument`, inMods = (x) => js(`(() => { const d = ${MODS}; if (!d) return null; return ${x}; })()`), has = (sel) => until(`${sel} in Mods`, `!!${MODS}?.querySelector(${JSON.stringify(sel)})`), text = (sel) => inMods(`d.querySelector(${JSON.stringify(sel)}).innerText`);
  const press = async (sel) => { await has(sel); await inMods(`d.querySelector(${JSON.stringify(sel)}).click()`); await nap(250); }, key = (k) => press(`[data-k="${k}"]`), label = (l) => press(`[aria-label="${l}"]`);
  const type = async (k, words) => { await has(`[data-k="${k}"]`); await inMods(`(() => { const f = d.querySelector('[data-k="${k}"]'); f.value = ${JSON.stringify(words)}; f.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`); };
  const see = async (sel, block = 'start') => { await inMods(`(d.querySelector(${JSON.stringify(sel)}).scrollIntoView({ block: '${block}' }), true)`); await nap(400); };
  // a picture of the whole card: the window as tall as the desk for that moment
  const tall = async (name, sel) => { await js(`(() => { const s = document.createElement('style'); s.id = 'tall'; s.textContent = '.win[data-id="mods"] { left: 620px !important; top: 8px !important; width: 620px !important; height: 940px !important; transform: none !important }'; document.head.append(s); return true; })()`); await nap(500); await see(sel); await shot(name); await js(`(document.getElementById('tall').remove(), true)`); await nap(300); };
  const act = (id, args = {}) => js(`import('/actions.ts').then((m) => m.run('${id}', ${JSON.stringify(args)}))`), setup = () => js(`fetch('/live/apps').then((r) => r.json()).then((r) => r.presets.setup)`);
  const call = (b) => js(`fetch('/live/apps', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ${JSON.stringify(JSON.stringify(b))} }).then((r) => r.json())`);
  const pick = (words) => inMods(`(() => { const t = new d.defaultView.DataTransfer(), i = d.querySelector('input[accept=".bakery"]'); t.items.add(new d.defaultView.File([${JSON.stringify(words)}], 'tidy.bakery')); i.files = t.files; i.dispatchEvent(new Event('change')); return true; })()`);
  const on = () => Object.values(serversOf(setupOf(data), { HOME: root }));
  try {
    mkdirSync(home); mkdirSync(data); writeFileSync(join(data, 'first.json'), JSON.stringify({ v: 1, fresh: false, open: false, step: 'done' }));
    writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE}`, relay: { enabled: false } }, agents: { providers: Object.fromEntries(['claude', 'codex', 'copilot', 'opencode', 'pi'].map((x) => [x, { enabled: false }])) } }));
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false }); cli('daemon', 'start', '--home', home, '--timeout', '90');
    server = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, DESK_TEST: '1', DESK_FILES: data, PORT: String(ENGINE + 1), PASEO_WS: String(ENGINE) } });
    const at = `http://127.0.0.1:${ENGINE + 1}/`; await until('the desk', () => fetch(at).then((r) => r.ok, () => false)); await go(at);
    // the card: every word, and nothing in yet
    await act('preset.look'); await has('input[accept=".bakery"]'); await pick(PACK); await has('[data-k="preset-use"]'); for (const l of ['Small steps', 'release-notes']) await label(`Read ${l}`);
    const card = await text('.appcard'); for (const w of ['Made for Claude Code and Codex', PRESET.rules[0].text.split('\n')[1], 'One line for each change', 'Added, changed, fixed', 'mcp-example-time@1.2.3', 'https://docs.example.com/mcp', 'Needs a key']) assert.ok(card.includes(w), w);
    await tall('1-card', '.appcard'); assert.equal((await setup()).rules.length, 0); await key('preset-use'); await until('it is in', async () => (await setup()).rules.length === 2); await nap(800);
    // one tool on, by its card; the one with a key has no switch
    await act('preset.look'); await has('.mine [role=switch]'); assert.equal(await inMods(`d.querySelectorAll('.mine [role=switch]').length`), 2); assert.equal(await inMods(`d.querySelectorAll('.mine [role=switch][aria-checked=true]').length`), 0); assert.deepEqual(on(), []);
    await press('.mine [role=switch]'); await has('[data-k="tool-on"]'); const line = await text('.mine .card .line'); await see('.mine .card', 'center'); await shot('2-tool'); assert.deepEqual(on(), []); await key('tool-on'); await until('it is on', () => on().length === 1); assert.equal([on()[0].command, ...on()[0].args].join(' '), line);
    // one's own: a rule, and a skill by its folder, chosen and dropped
    await key('rule-add'); await type('own-title', 'My notes'); await type('own-text', 'Look in ~/notes first.'); await key('own-save'); await until('the rule', async () => (await setup()).rules.length === 3);
    await key('rule-add'); await type('own-title', 'Be brief'); await type('own-text', 'Answer in three lines.'); await see('.fields', 'center'); await shot('3-rule'); await key('own-save'); await until('the rule', async () => (await setup()).rules.length === 4);
    for (const n of ['tests', 'letters']) { mkdirSync(join(root, n, 'more'), { recursive: true }); writeFileSync(join(root, n, 'SKILL.md'), `---\nname: ${n}\ndescription: How we write ${n}\n---\nShort ones.`); writeFileSync(join(root, n, 'more/a.md'), 'One more page.'); writeFileSync(join(root, n, '.DS_Store'), 'x'); }
    await send('Page.setInterceptFileChooserDialog', { enabled: true }); await see('[data-k="skills"]', 'center');
    const spot = async (sel) => { const [f, b] = [await js(`(() => { const r = document.querySelector('.win[data-id="mods"] iframe').getBoundingClientRect(); return [r.x, r.y]; })()`), await inMods(`(() => { const r = d.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`)]; return { x: f[0] + b[0], y: f[1] + b[1] }; };
    const add = await spot('[data-k="skill-add"]'); for (const t of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type: t, ...add, button: 'left', clickCount: 1 });
    const chooser = await until('the chooser', async () => seen.get('Page.fileChooserOpened')); await send('DOM.setFileInputFiles', { files: [join(root, 'tests')], backendNodeId: chooser.backendNodeId }); await until('the chosen skill', async () => (await setup()).skills.length === 2);
    const to = await spot('[data-k="skills"]'); for (const t of ['dragEnter', 'dragOver', 'drop']) await send('Input.dispatchDragEvent', { type: t, ...to, data: { items: [], files: [join(root, 'letters')], dragOperationsMask: 1 } }); await until('the dropped skill', async () => (await setup()).skills.length === 3);
    assert.equal(readFileSync(join(data, 'setup/skills/letters/more/a.md'), 'utf8'), 'One more page.'); assert.ok(!existsSync(join(data, 'setup/skills/letters/.DS_Store'))); await tall('4-mine', '.mine');
    // two apps of one's own: neither goes by itself, and one holds a mail address
    for (const [id, title, page] of [['acme.water', 'Water', '<p>Glasses'], ['acme.letters', 'Letters', '<p>Write to jo@bakers.net']]) { const m = { id, publisher: 'acme', version: '1.0.0', title, bakery: '>=1.0.0', platforms: ['darwin', 'linux', 'win32'], windows: [{ id: 'main', page: 'index.html', w: 300, h: 300 }], rights: { storage: true } }, pack = writePack('app', new Map([['bakery-app.json', Buffer.from(JSON.stringify(m))], ['index.html', Buffer.from(page)]])); const l = await call({ op: 'look', pack }); assert.ok(l.ok, l.error); assert.ok((await call({ op: 'install', token: l.data.token, grants: [] })).ok); }
    // the list with ticks: what names a folder cannot go and says why
    await key('preset-save'); await has('.parts'); const parts = await inMods(`[...d.querySelectorAll('.parts label')].map((l) => [l.innerText.replaceAll('\\n', ' '), l.querySelector('input').checked, l.querySelector('input').disabled])`), part = (n) => parts.find((p) => p[0].includes(n));
    assert.deepEqual(part('My notes'), ['Rule: My notes Holds a path', false, true]); assert.ok(part('Be brief')[1]); assert.ok(!part('library-docs')[1]); assert.deepEqual(part('Water'), ['App: Water', false, false]); assert.deepEqual(part('Letters'), ['App: Letters index.html Holds a mail address', false, true]); await tall('5-ticks', '.saving');
    await inMods(`([...d.querySelectorAll('.parts label')].find((l) => l.innerText.includes('Plain words')).querySelector('input').click(), true)`); await inMods(`([...d.querySelectorAll('.parts label')].find((l) => l.innerText.includes('Water')).querySelector('input').click(), true)`); await type('ask', 'My desk');
    const mine = await js(`new Promise((yes) => { const f = document.querySelector('.win[data-id="mods"] iframe').contentWindow, was = f.URL.createObjectURL; f.URL.createObjectURL = (b) => { b.text().then(yes); return was.call(f.URL, b); }; f.document.querySelector('[data-k="ask-go"]').click(); setTimeout(() => yes(''), 5000); })`);
    const files = readPack(mine, 'preset').files, p = JSON.parse(files.get('bakery-preset.json')); assert.deepEqual([p.rules.map((r) => r.title).sort(), p.skills.sort(), p.tools.map((t) => t.name)], [['Be brief', 'Small steps'], ['letters', 'release-notes', 'tests'], ['time']]); assert.deepEqual(p.apps, ['acme.water']); assert.ok(files.has('apps/acme.water/index.html') && files.has('skills/tests/more/a.md') && !mine.includes(root));
    // back: what came goes, one's own stays
    await key('preset-back'); await until('back', async () => (await setup()).rules.length === 2); const left = await setup(); assert.deepEqual([left.rules.map((r) => r.title), left.skills.map((s) => s.name).sort(), left.tools, on()], [['My notes', 'Be brief'], ['letters', 'tests'], [], []]); assert.ok(!existsSync(join(data, 'setup/skills/release-notes')));
    // the saved file brings the same on
    await nap(600); await act('preset.look'); await has('input[accept=".bakery"]'); await pick(mine); await has('[data-k="preset-use"]'); assert.match(await text('.appcard'), /My desk/);
    console.log('SETUPS OK');
  } catch (e) { await shot('failed').catch(() => {}); throw e; } finally { server?.kill(); try { cli('daemon', 'stop', '--home', home); } catch { /* it never started */ } await nap(500); rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
