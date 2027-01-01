// The workflow card, beside a chat, in Needs You, and on the phone. Plain letters and glass, and the pixel default.
// node desk/e2e/browser.mjs desk/e2e/flowtool.mjs <folder> [port]
import assert from 'node:assert/strict';
const LONG = 'Sort the fruit into bowls, and write down which bowl each one went in, so the next person can check it without opening the folder.';
const flow = { id: 'flow-pic', kind: 'other', title: 'Start a workflow?', command: LONG, actions: [{ id: 'start', label: 'Start', ok: true }, { id: 'no', label: 'No', ok: false }], flow: { build: 'codex', review: 'claude' } };

const inPage = (flow) => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }, { id: 'cart', title: 'cart', path: '/work/cart', color: 'lcyan', machine: 'laptop' }];
  const agents = [
    { id: 'd1', title: 'Sort the fruit', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: true, made: t0 - 60000, lead: '', subs: [], asks: [flow] },
    { id: 'd2', title: 'Fix the cart', project: 'cart', cwd: '/work/cart', runtime: 'codex', model: 'm', working: false, made: t0 - 50000, lead: '', subs: [], asks: [] },
  ];
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 20, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects, agents: globalThis.__drop ? agents.map((a) => ({ ...a, asks: [] })) : agents });
    if (u.startsWith('/live/chat?')) { const a = agents.find((x) => x.id === new URLSearchParams(u.split('?')[1]).get('id')); return say({ v: a.id, epoch: 'e', cwd: a.cwd, working: a.working, asks: a.asks, mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: 'Ready.' } }], queue: { held: false, list: [] }, subs: [], usage: null }); }
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : [] });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: {}, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})(${JSON.stringify(flow)})` });
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const wait = async (sel) => { for (let i = 0; i < 40 && !await has(sel); i++) await nap(250); assert.ok(await has(sel), sel); };
  const theme = async (plain) => { await js(`(() => { const set = (d) => { if (!d) return; d.documentElement.dataset.text = ${plain ? "'plain'" : "'pixel'"}; d.documentElement.dataset.win = ${plain ? "'glass'" : "'pixel'"}; }; set(document); for (const f of document.querySelectorAll('iframe')) { try { set(f.contentDocument); } catch {} } })()`); await nap(200); };
  const buttons = async (sel) => js(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((b) => b.textContent)`);

  await go('http://127.0.0.1:47962/');
  await wait('section.win[data-id="needs"]');
  await js(`(() => { const w = document.querySelector('section.win[data-id="needs"]'); w.style.left = '1480px'; w.style.top = '16px'; w.style.width = '420px'; w.style.height = '460px'; w.style.zIndex = '50'; })()`);
  await nap(400);
  const box = async () => js(`(() => { const w = document.querySelector('section.win[data-id="needs"]'); const b = w.getBoundingClientRect(); const d = w.querySelector('iframe').contentDocument; return { x: b.x, y: b.y, width: b.width, height: b.height, text: d.body.textContent, more: !!d.querySelector('[data-k="flow-more"]') }; })()`);
  const folded = await box();
  assert.ok(folded.more && /More/.test(folded.text) && /Start/.test(folded.text) && /No/.test(folded.text), JSON.stringify(folded));
  assert.ok(!folded.text.includes('without opening the folder'), 'folded, the end is not on the card yet');
  await shot('flowtool-needs', folded);
  await js(`document.querySelector('section.win[data-id="needs"] iframe').contentDocument.querySelector('[data-k="flow-more"]').click()`);
  await nap(200);
  const open = await box();
  assert.ok(!open.more && open.text.includes('without opening the folder') && /Start/.test(open.text), JSON.stringify(open));
  await shot('flowtool-needs-open', open);
  await js(`(() => { const f = document.querySelector('section.win[data-id="needs"] iframe'); f.contentWindow.postMessage({ t: 'approval.said', id: 'ra:d1:flow-pic', error: 'Not started: This space has changes. Commit them first.' }, location.origin); })()`);
  await nap(300);
  await js(`globalThis.__drop = 1`);
  await nap(1200);
  const failed = await box();
  assert.ok(/Sort the fruit: Not started: This space has changes/.test(failed.text), JSON.stringify(failed));
  await shot('flowtool-needs-failed', failed);

  await wait('[data-thread="d2"]');
  await click('[data-thread="d2"]');
  await click('[data-thread="d1"]');
  await wait('.apane[data-thread="d1"] .acard [data-decide="action:start"]');
  assert.deepEqual(await buttons('.apane[data-thread="d1"] [data-decide]'), ['Start', 'No']);
  await shot('flowtool-chat');

  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await go('http://127.0.0.1:47962/');
  await wait('.ph-need .acard, .acard');
  assert.ok((await buttons('.acard [data-decide]')).includes('Start'));
  await shot('flowtool-phone');
};
