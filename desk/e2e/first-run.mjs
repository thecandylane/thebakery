// The first run in a real browser, on throwaway desks with one throwaway engine and toy programs: all the way to a kept task, everything skipped, closed and crashed in the middle, a desk in use that never shows it,
// the phone's hello, and each failure with its way on. node desk/e2e/browser.mjs desk/e2e/first-run.mjs <folder> [port]. FIRST_PORTS: the first of the ten ports it takes
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ENGINE = Number(process.env.FIRST_PORTS) || 47940, PATH = process.env.PATH.split(':').filter((d) => !d.endsWith('/bakery-fence/outside')).join(':');
const TOY = `import { createInterface } from 'node:readline'; import { randomUUID } from 'node:crypto'; import { readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o })), cwds = new Map(), waits = new Map(); let n = 1000;
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), s = m.params?.sessionId;
  if (!m.method) { waits.get(m.id)?.(m.result); return; }
  const say = (text) => send({ method: 'session/update', params: { sessionId: s, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } });
  let result = {};
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: {} };
  if (m.method === 'session/new') { const id = randomUUID(); cwds.set(id, m.params.cwd); result = { sessionId: id }; }
  if (m.method === 'session/prompt') {
    say('I look at the page.'); await new Promise((r) => setTimeout(r, 2500));
    const id = ++n, said = await new Promise((r) => { waits.set(id, r); send({ id, method: 'session/request_permission', params: { sessionId: s, toolCall: { toolCallId: 't1', title: 'Edit index.html', kind: 'edit', status: 'pending' }, options: [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }, { optionId: 'no', name: 'Deny', kind: 'reject_once' }] } }); });
    if (said?.outcome?.optionId === 'yes') { const f = join(cwds.get(s), 'index.html'); writeFileSync(f, readFileSync(f, 'utf8').replace('Ask us in the shop.', 'Harbour rye. Dark, with a hard crust. 4.20')); say(' The bread of the day is on the page.'); } else say(' Then I leave it.');
    result = { stopReason: 'end_turn' };
  }
  if (m.id != null) send({ id: m.id, result });
});`;

export default async ({ go, js, shot, click, key, nap, send }) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'first-'))), bin = join(root, 'bin'), desks = [], brk = join(root, 'broken.json');
  let home = join(root, 'paseo');
  const env = { ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH: `${bin}:${PATH}`, HOME: root, PASEO_HOME: home, GIT_CONFIG_NOSYSTEM: '1', TMPDIR: root, SHELL: '/bin/sh', NODE_NO_WARNINGS: '1' };
  const cli = (...a) => execFileSync('paseo', a, { cwd: root, env, timeout: 100000, encoding: 'utf8' });
  const until = async (what, f, secs = 40) => { for (const end = Date.now() + secs * 1000; Date.now() < end;) { const v = typeof f === 'string' ? await js(f) : await f(); if (v) return v; await nap(100); } await shot(`failed-${wrong + 1}`); assert.fail(`${what}: ${await js(`document.querySelector('.f-card, .f-dock')?.innerText ?? document.body.innerText.slice(0, 300)`)}`); };
  const desk = async (port, name, more = {}) => {
    const data = join(root, name); mkdirSync(data, { recursive: true });
    const p = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, DESK_TEST: '1', DESK_FILES: data, PORT: String(port), PASEO_WS: String(ENGINE), FIRST_TOY: brk, ...more } }); desks.push(p);
    const at = `http://127.0.0.1:${port}/`; for (let i = 0; i < 150; i++) { if (await fetch(at).then((r) => r.ok, () => false)) break; await nap(100); } return { p, at, data, book: () => JSON.parse(readFileSync(join(data, 'first.json'), 'utf8')) };
  };
  // One part that fails is said, and the next ones run all the same: a turn on a busy machine is dear
  let wrong = 0; const part = async (f) => { try { await f(); } catch (e) { console.log('FAILED', e.message, (e.stack ?? '').split('\n').find((l) => l.includes('first-run.mjs') && !/at async (until|title|bad|press)|at until/.test(l))?.trim()); wrong++; for (const p of desks) p.kill(); broken({}); await send('Emulation.setTouchEmulationEnabled', { enabled: false }); await size(1440, 900); } };
  let presses = 0; const K = (k) => `[data-k="first-${k}"]`;
  const press = async (k) => { await until(`the button ${k}`, `!!document.querySelector('${K(k)}:not(:disabled)')`); await click(K(k)); presses++; };
  const title = (t) => until(`"${t}"`, `[...document.querySelectorAll('.f-card h1, .f-dock h2')].some((x) => x.textContent === ${JSON.stringify(t)})`);
  const bad = async (text) => { await until(`says "${text}"`, `document.querySelector('.f-bad, .f-dock [role=status] p')?.textContent.includes(${JSON.stringify(text)})`); assert.equal(await js(`document.querySelectorAll('.f-card .main, .f-dock .main').length`), 1, 'one way on'); };
  const broken = (o) => writeFileSync(brk, JSON.stringify(o)), away = () => js(`!document.querySelector('.f-card, .f-dock')`), size = (width, height, more = {}) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false, ...more });
  try {
    for (const d of [bin, home]) mkdirSync(d); broken({}); writeFileSync(join(root, 'toy.mjs'), TOY);
    // A stand-in for the real program: its own words for signed in or not, and a sign-in that works only the second time
    writeFileSync(join(bin, 'claude'), `#!/bin/sh\ncase "$1 $2" in "auth status") if [ -f "${root}/signed" ]; then echo '{"loggedIn":true,"email":"nobody@example.org"}'; else echo '{"loggedIn":false}'; exit 1; fi;; "auth login") sleep 2; if [ -f "${root}/tried" ]; then touch "${root}/signed"; echo Signed in; else touch "${root}/tried"; echo Stopped; exit 1; fi;; *) echo 2.1.400;; esac\n`); chmodSync(join(bin, 'claude'), 0o755);
    const config = () => writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE}`, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, join(root, 'toy.mjs')] } } } }));
    config(); await size(1440, 900);

    await part(async () => { // no engine at all: said before there is a desk, with the maker's page as the way on
      const d = await desk(ENGINE + 1, 'none', { PASEO_BIN: join(root, 'nothing') }); await go(d.at); await title('Welcome to The Bakery.'); await press('next'); await bad('Paseo is missing'); await shot('fail-engine'); assert.equal(await js(`document.documentElement.dataset.text`), 'plain'); assert.ok(await js(`(() => { const c = document.getElementById('sea0'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 4096) seen.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); return seen.size > 20; })()`), 'the sea is alive behind the guide before there is an engine'); assert.equal(await js(`document.querySelector('.f-card .main').textContent`), 'Get Paseo'); d.p.kill(); console.log('OK no engine');
    });
    // The desk of this part puts its Baker into the engine, so the parts after it have an engine of their own
    cli('daemon', 'start', '--home', home, '--timeout', '90');
    await part(async () => { // everything skipped: a working, empty desk; it does not come back by itself; the action list opens it again
      const d = await desk(ENGINE + 2, 'skip'); await go(d.at); await title('Welcome to The Bakery.');
      assert.equal(await js(`document.activeElement?.id`), 'f-title'); await key('Tab', 9); const first = await js(`document.activeElement?.dataset.k`); await key('Tab', 9); const second = await js(`document.activeElement?.dataset.k`); await key('Tab', 9); assert.deepEqual([first, second, await js(`document.activeElement?.dataset.k`)], ['first-later', 'first-next', 'first-later'], 'Tab stays in the card'); await js(`document.querySelector('${K('next')}').focus()`);
      assert.notEqual(await js(`getComputedStyle(document.activeElement).boxShadow`), 'none', 'the focus is seen'); await press('next'); await title('What do you use?'); await press('later'); await title('What shall we work on?'); await press('later'); await title('Your desk is ready.'); await shot('skipped');
      assert.equal(await js(`document.querySelector('${K('usage-no')}').getAttribute('aria-checked')`), 'true', 'No is the answer until somebody says yes'); await press('close'); await until('the guide is gone', away); assert.equal(await js(`document.querySelector('main').inert`), false); assert.equal(d.book().usage, null);
      await go(d.at); await nap(1500); assert.ok(await away(), 'it does not come back'); assert.equal(await js(`[...document.querySelectorAll('.win')].filter((x) => x.getBoundingClientRect().width && getComputedStyle(x).visibility !== 'hidden').map((x) => x.dataset.id).join()`), '', 'a calm desk: no window is open');
      const r = await js(`import('/actions.ts').then((m) => m.run('guide.open', {}, 'baker'))`); assert.equal(r.ok, true); await title('Welcome to The Bakery.'); await key('Escape', 27); await until('Escape closes it', away);
      await size(390, 844, { mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true }); await go(d.at); await title('Hello from your Bakery.'); await shot('phone-hello'); await click(K('phone')); await until('the hello goes', away); await go(d.at); await nap(1500); assert.ok(await away(), 'once');
      await send('Emulation.setTouchEmulationEnabled', { enabled: false }); await size(1440, 900); d.p.kill(); console.log('OK skipped, reopened, phone');
    });
    cli('daemon', 'stop', '--home', home); home = join(root, 'paseo2'); env.PASEO_HOME = home; mkdirSync(home); config(); cli('daemon', 'start', '--home', home, '--timeout', '90');
    let main;
    await part(async () => { // all the way, with the toy: hello to a kept change. On the way the page is loaded anew twice and the desk's server dies once
      let d = await desk(ENGINE + 3, 'way'); await go(d.at); await title('Welcome to The Bakery.'); presses = 0; const t0 = Date.now(); let lost = 0;
      const crash = async (kill, t) => { const c0 = Date.now(); if (kill) { d.p.kill('SIGKILL'); await nap(300); d = await desk(ENGINE + 3, 'way'); } await go(d.at); await title(t); lost += Date.now() - c0; };
      await press('next'); await title('What do you use?'); await until('the toy', `!!document.querySelector('${K('ai-toy')}')`); await press('ai-toy'); await press('use'); await title('What shall we work on?');
      await crash(false, 'What shall we work on?'); await press('work'); await title('Your first task.'); await shot('way-task'); await press('task'); await title('It is working.'); await until('its chat', `!!document.querySelector('.apane[data-thread]')`); await shot('way-works');
      await title('It asks you first.'); await until('the frame around the question', `!document.querySelector('.f-ring').hidden && !!document.querySelector('.acard')`); await shot('way-asks'); await crash(true, 'It asks you first.'); await until('the question', `!!document.querySelector('.acard')`);
      await js(`[...document.querySelectorAll('.acard button')].find((b) => /allow|yes/i.test(b.textContent)).click()`); presses++;
      await title('It is done. Here is the change.'); await until('the change', `document.querySelector('.f-diff')?.textContent.includes('Harbour rye')`); main = d.book().path; assert.ok(!readFileSync(join(main, 'index.html'), 'utf8').includes('Harbour'), 'nothing in the project yet'); await shot('way-change');
      await press('keep'); await title('Fresh from the oven.'); const secs = (Date.now() - t0 - lost) / 1000; assert.ok(readFileSync(join(main, 'index.html'), 'utf8').includes('Harbour rye')); await shot('way-done'); console.log(`HELLO TO DONE ${secs.toFixed(1)} s, ${presses} presses`);
      await press('usage-yes'); await until('the answer is kept', async () => d.book().usage === true); await press('usage-no'); await until('and taken back', async () => d.book().usage === false); await press('door-apps'); await until('it is gone', away); await until('the Mods window', `!!document.querySelector('.win[data-id="mods"]')`); d.p.kill(); console.log('OK all the way');
    });
    await part(async () => { // a desk in use: a project is there, or a chat, or this browser has a Bakery's settings; and the engine being away changes nothing
      const d = await desk(ENGINE + 4, 'used'); await js(`localStorage.clear()`); await go(d.at); await nap(2500); assert.ok(await away(), 'never on a Bakery with projects'); assert.equal(d.book().open, false); d.p.kill();
      const e = await desk(ENGINE + 1, 'used', { PASEO_BIN: join(root, 'nothing'), PASEO_WS: String(ENGINE + 9) }); await go(e.at); await nap(2500); assert.ok(await away(), 'nor while its engine is away'); e.p.kill(); console.log('OK in use');
    });
    await part(async () => { // each failure, in its place, and the way on
      const data = join(root, 'fails'); mkdirSync(data); writeFileSync(join(data, 'first.json'), JSON.stringify({ v: 1, fresh: true, open: true, step: 'ai' })); const d = await desk(ENGINE + 5, 'fails');
      await go(d.at); await until('Claude, not signed in', `document.querySelector('${K('ai-claude')} .k-st')?.textContent === 'Not signed in'`); await press('ai-claude');
      broken({ net: false }); await press('sign'); await bad('No internet'); await shot('fail-net'); broken({}); await press('again'); await until('the terminal', `!!document.querySelector('.f-term .tp')`); await bad('The sign-in stopped'); await shot('fail-sign'); await press('sign');
      await until('signed in', `document.querySelector('${K('ai-claude')} .k-st')?.textContent === 'Signed in'`); assert.ok(!(await js(`document.body.innerText`)).includes('nobody@example.org')); await press('ai-toy'); await press('use'); await title('What shall we work on?');
      broken({ git: false }); await press('work'); await bad('Git is missing'); await shot('fail-git'); broken({ room: false }); await press('work-practice'); await press('work'); await bad('almost full'); await shot('fail-room');
      broken({ net: false }); await press('work-address'); await js(`(() => { const f = document.querySelector('${K('address')}'); f.value = 'https://github.com/a/b'; f.dispatchEvent(new Event('input')); })()`); await press('work'); await bad('No internet'); broken({}); await press('work-practice'); await press('work'); await title('Your first task.');
      broken({ fence: 'Not started: install bubblewrap first.' }); await press('task'); await bad('Install bubblewrap'); await shot('fail-fence'); broken({}); await press('again'); await title('It asks you first.'); await until('the question', `!!document.querySelector('.acard')`);
      await js(`[...document.querySelectorAll('.acard button')].find((b) => /allow|yes/i.test(b.textContent)).click()`); await title('It is done. Here is the change.'); const { root: space, path } = d.book(); await press('drop'); await title('Fresh from the oven.'); assert.ok(!existsSync(space), 'the space is gone'); assert.ok(!readFileSync(join(path, 'index.html'), 'utf8').includes('Harbour')); console.log('OK failures, thrown away');
    });
    assert.equal(wrong, 0, `${wrong} parts failed`);
    console.log('FIRST RUN OK');
  } finally {
    for (const p of desks) p.kill(); try { cli('daemon', 'stop', '--home', home); } catch { /* it never started */ } await nap(500); rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
};
