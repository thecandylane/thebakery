// Pictures of the first run's screens, each from a state given here, over a new and empty desk with an engine of its own that holds nothing. Wide and as narrow as a phone.
// node desk/e2e/browser.mjs desk/e2e/first-look.mjs <folder> [port].
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ENGINE = (Number(process.env.FIRST_PORTS) || 47940) + 6, PORT = ENGINE + 1;

const programs = [['claude', 'Claude Code', 'in'], ['codex', 'Codex', 'out'], ['antigravity', 'Antigravity', 'here'], ['copilot', 'Copilot', 'missing'], ['grok', 'Grok', 'missing']].map(([id, label, state]) => ({ id, label, state, ready: state !== 'missing' }));
const tasks = [{ id: 'a', title: "Write today's bread on the page" }, { id: 'b', title: 'Add the opening hours' }, { id: 'c', title: 'Find what could be better' }];
const base = { step: 'hello', programs, ai: 'claude', work: 'practice', address: '', tasks, task: 'a', own: '', usage: false };
const SHOTS = [['1-hello', {}], ['2-your-ai', { step: 'ai' }], ['3-your-work', { step: 'work' }], ['4-first-task', { step: 'task' }], ['5-done', { step: 'done', end: 'kept', changes: [{ file: 'index.html', plus: 4, minus: 1 }] }],
  ['4b-it-asks', { step: 'task', live: 'asks' }], ['2b-failure', { step: 'ai', trouble: { what: 'net', text: 'No internet. Check your connection.', go: 'again', label: 'Try again' } }], ['phone-hello', { phone: true }]];

export default async ({ go, js, shot, nap, send }) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'look-'))), home = join(root, 'paseo'), data = join(root, 'desk'); let desk;
  const env = { ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH: process.env.PATH.split(':').filter((d) => !d.endsWith('/bakery-fence/outside')).join(':'), HOME: root, PASEO_HOME: home, TMPDIR: root, SHELL: '/bin/sh', NODE_NO_WARNINGS: '1' };
  const cli = (...a) => execFileSync('paseo', a, { cwd: root, env, timeout: 100000 });
  try {
    for (const d of [home, data]) mkdirSync(d);
    writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE}`, relay: { enabled: false } } }));
    writeFileSync(join(data, 'first.json'), JSON.stringify({ v: 1, fresh: true, open: false, phone: true }));   // new, and its guide is not in the way of the ones put here
    cli('daemon', 'start', '--home', home, '--timeout', '90');
    desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, DESK_TEST: '1', DESK_FILES: data, PORT: String(PORT), PASEO_WS: String(ENGINE) } });
    const at = `http://127.0.0.1:${PORT}/`; for (let i = 0; i < 150 && !await fetch(at).then((r) => r.ok, () => false); i++) await nap(100);
    for (const width of [1440, 390]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: width === 390 ? 844 : 900, deviceScaleFactor: width === 390 ? 2 : 1, mobile: false });
      await go(at); await nap(4000);
      assert.equal(await js(`[...document.querySelectorAll('.win')].filter((x) => x.getBoundingClientRect().width && getComputedStyle(x).visibility !== 'hidden').map((x) => x.dataset.id).join()`), '', 'a new desk has no window open'); await shot(`0-behind-${width}`);
      for (const [name, more] of SHOTS) {
        const bad = await js(`(async () => {
          const v = await import('/first-view.ts'); await new Promise((r) => { if (document.querySelector('[data-first]')) return r(); const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'first.css', onload: r }); l.dataset.first = ''; document.head.append(l); });
          document.querySelectorAll('.f-back, .f-dock').forEach((x) => x.remove());
          const s = ${JSON.stringify({ ...base, ...more })};
          if (s.live) document.body.append(v.dock(s, () => {})); else { const b = document.createElement('div'); b.className = 'f-back'; b.append(v.screen(s, () => {})); document.body.append(b); }
          await document.fonts.ready;
          const c = document.querySelector('.f-card, .f-dock'), r = c.getBoundingClientRect();
          return [r.left < 0 || r.right > innerWidth ? 'wider than the page' : '', c.scrollWidth > c.clientWidth ? 'cut off' : '', r.height > innerHeight ? 'higher than the page' : ''].filter(Boolean).join(', ');
        })()`);
        assert.equal(bad, '', `${name} at ${width}`);
        await nap(250); await shot(`${name}-${width}`);
      }
    }
    console.log('FIRST LOOK OK');
  } finally { desk?.kill(); try { cli('daemon', 'stop', '--home', home); } catch { /* it never started */ } await nap(500); rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
