// Page check for the lit chat, a finished chat, one that needs the owner, at 1440 and 360, rail too.
// Called as: node desk/e2e/browser.mjs desk/e2e/marks.mjs <folder> [port]
// No existing e2e covers aria-current on a live chat row, the green done box, or the burger count of a finished chat.
// Reads a made-up /live/state: agents with working, asks, lead, attention {reason, at}.
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:48512/';

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const pr = (name, color) => ({ id: name, title: name, path: `/work/${name}`, color, machine: 'laptop' });
  const ag = (id, project, title, min, o = {}) => ({ id, title, project, cwd: `/work/${project}`, runtime: 'claude', model: 'm', working: false, made: t0 - min * 60000, lead: '', subs: [], asks: [], ...o });
  const projects = [pr('mill', 'yellow'), pr('loft', 'cyan')];
  const agents = [
    ag('lit', 'mill', 'Open the oven', 4, { working: true }),
    ag('fin', 'mill', 'Tray is out', 8, { attention: { reason: 'finished', at: 't1' } }),
    ag('ask', 'loft', 'Needs a look', 3, { working: true, asks: [{ id: 'q1', kind: 'command', title: 'Bash', command: 'ls' }] }),
    ag('busy', 'loft', 'Still mixing', 2, { working: true }),
    ag('quiet', 'mill', 'Quiet loaf', 40),
    ag('still', 'loft', 'Quiet rye', 50),
    ag('kid', 'mill', 'Helper tray', 6, { lead: 'lit', attention: { reason: 'finished', at: 't2' } }),
  ];
  globalThis.__cleared = []; globalThis.__agents = agents;
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 20, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects, agents, sidebar: { home: { mill: 'mill', loft: 'loft' }, touched: {} } });
    if (u.startsWith('/live/chat?')) { const a = agents.find((x) => x.id === new URLSearchParams(u.split('?')[1]).get('id')); return say({ v: a.id, epoch: 'e', cwd: a.cwd, working: a.working, asks: a.asks, mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: `This is ${a.title}.` } }], queue: { held: false, list: [] }, subs: a.subs, usage: null }); }
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'files' ? ['a.ts'] : b.op === 'dir' ? [{ name: 'a.ts', path: 'a.ts', dir: false }] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/attention') { __cleared.push(b.id); const a = agents.find((x) => x.id === b.id); if (a) delete a.attention; return say({ ok: true }); }
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const attr = (sel, a) => js(`document.querySelector(${JSON.stringify(sel)})?.getAttribute(${JSON.stringify(a)}) ?? null`);
  const cls = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.className ?? ''`);
  const open = async (w, h) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
    await go(URL_);
    for (let i = 0; i < 40 && !await has('.arow.live[data-thread="lit"]'); i++) await nap(250);
  };
  const look = async (w, h, rail) => {
    await open(w, h);
    if (rail) { await click('[data-k="fold"]'); await nap(400); }
    await click('.arow.live[data-thread="lit"]'); await nap(800);
    assert.deepEqual(await js(`[...document.querySelectorAll('.arow.live[data-thread]')].filter((e) => e.querySelectorAll('canvas, svg').length !== 1 || !e.querySelector('canvas.mark.icon')).map((e) => e.dataset.thread)`), [], `${w} a chat row holds one icon`);
    assert.deepEqual(await js(`(() => { const s = getComputedStyle(document.querySelector('.arow.live[data-thread="lit"] canvas')); return [s.width, s.height]; })()`), ['26px', '24px'], `${w} whole pixels`);
    assert.equal(await attr('.arow.live[data-thread="lit"]', 'aria-current'), 'true', `${w} lit chat`);
    assert.ok((await cls('.arow.live[data-thread="lit"]')).split(/\s+/).includes('cur'));
    assert.equal(await attr('[data-k="pj-mill"]', 'aria-pressed'), null, 'project is not pressed');
    assert.ok((await cls('.arow.live[data-thread="fin"]')).split(/\s+/).includes('seen'), 'finished is green');
    assert.ok((await cls('.arow.live[data-thread="ask"]')).split(/\s+/).includes('hot'), 'needs is red');
    assert.ok(!(await cls('.arow.live[data-thread="kid"]')).split(/\s+/).includes('seen'), 'a chat another chat started does not light up when it finishes');
    const boxes = await js(`[...document.querySelectorAll('.arow.live')].filter((e) => /\\b(hot|seen|cur)\\b/.test(e.className)).map((e) => e.dataset.thread).sort().join()`);
    assert.equal(boxes, 'ask,fin,lit', 'nothing else in the list has a box');
    if (!rail) {
      await js(`document.querySelector('[data-k="fd-p:mill"]').click()`); await nap(400);
      assert.ok(await has('.phr.hold, .ph.hold'), 'folded project holds the lit chat');
      await js(`document.querySelector('[data-k="fd-p:mill"]').click()`); await nap(400);
    }
    await shot(`marks-${w}${rail ? '-rail' : ''}`);
  };
  await look(1440, 900, false);
  await look(1440, 900, true);
  await look(360, 740, false);
  // what the owner hears can be seen: a helper folded away under its lead comes out by name when it needs them, and one that finishes in front of them is cleared by itself
  await open(1440, 900); if (await has('.side.rail')) { await click('[data-k="fold"]'); await nap(400); }   // the rail folds nothing
  await click('.arow.live[data-thread="lit"]'); await nap(1500);
  await js(`__agents.find((a) => a.id === 'kid').asks = [{ id: 'q2', kind: 'command', title: 'Bash', command: 'ls' }]; globalThis.__pulsed = []; document.addEventListener('animationstart', (e) => { if (e.animationName === 'mark-pulse') __pulsed.push(e.target.textContent); }, true)`);
  for (let i = 0; i < 28 && !await js(`__pulsed.length`); i++) await nap(250);
  assert.match(await js(`__pulsed.join('|')`), /Helper tray.*1 waiting/, 'it stands under its lead by name, and pulses');
  await js(`__cleared.length = 0; { const a = __agents.find((x) => x.id === 'lit'); a.working = false; a.attention = { reason: 'finished', at: 't9' }; }`);
  for (let i = 0; i < 40 && !await js(`__cleared.length`); i++) await nap(250);
  assert.equal(await js(`__cleared.join()`), 'lit', 'it finished while in front, with the window focused');
  console.log('MARKS OK');
};
