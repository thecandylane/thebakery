// Steps for browser.mjs: one line above the message box, one list, one kind of row.
// Closed by default, one line at 360 px and at 1440 px, done opens and closes, names line up, the message box stays, Clear only while done is open.
// node desk/e2e/browser.mjs desk/e2e/crew.mjs <folder> [port]. Any server of the page will do.
// Called from desk/e2e/all.sh. The old check looked for one fold and a bell; this one fails on that desk.
// Reads the pane DOM (.acrew-bar, .acrew-open, .acrew-btn, .acrew-row, [data-k=crew-done], [data-k=crew-working], [data-k=crew-needs], [data-k=crew-clear]). Writes nothing but pictures.
// Fake /live/state: a1 with 4 running subs and 7 done, nine chats with lead a1, c1 waiting, four working. Instruction: /tmp/build/crew-list.md.
import assert from 'node:assert/strict';
import { crewLabel } from '../../client/crew-line.ts';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, t0 = Date.now(), say = (v) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const projects = [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }];
  const kids = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ id: `c${n}`, title: `Chat ${n} with a longer name`, project: 'shop', cwd: '/work/shop', runtime: n % 2 ? 'claude' : 'codex', model: 'm', working: n >= 2 && n <= 5, made: t0 - n * 1000, lead: 'a1', subs: [], asks: n === 1 ? [{ id: 'ask1', kind: 'command', title: 'Run', detail: 'ls' }] : [] }));
  const agents = [{ id: 'a1', title: 'Lead', project: 'shop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', asks: [],
    subs: [
      { id: 's0', kind: 'shell', title: 'npm run dev', note: '', state: 'running', at: t0 - 5000, end: 0, stop: true },
      { id: 'sx', kind: 'shell', title: 'npm test', note: '', state: 'completed', at: t0 - 9000, end: t0 - 8000 },   // over: not counted
      { id: 's1', kind: 'agent', title: 'Work one', note: 'general-purpose', state: 'running', at: t0 - 4000, end: 0 },
      { id: 's2', kind: 'agent', title: 'Work two', note: 'general-purpose', state: 'running', at: t0 - 3000, end: 0 },
      { id: 's3', kind: 'agent', title: 'Work three', note: 'web-fetch', state: 'running', at: t0 - 2000, end: 0 },
      { id: 's4', kind: 'agent', title: 'Work four', note: 'web-fetch', state: 'running', at: t0 - 1000, end: 0 },
      { id: 's5', kind: 'agent', title: 'Done one', note: 'general-purpose', state: 'completed', at: t0 - 18000, end: t0 - 15000 },
      { id: 's6', kind: 'agent', title: 'Done two', note: 'general-purpose', state: 'completed', at: t0 - 17000, end: t0 - 14000 },
      { id: 's7', kind: 'agent', title: 'Done three', note: 'web-fetch', state: 'completed', at: t0 - 16000, end: t0 - 13000 },
      { id: 's8', kind: 'agent', title: 'Done four', note: 'web-fetch', state: 'completed', at: t0 - 15000, end: t0 - 12000 },
      { id: 's9', kind: 'agent', title: 'Done five', note: 'general-purpose', state: 'completed', at: t0 - 14000, end: t0 - 11000 },
      { id: 's10', kind: 'agent', title: 'Done six', note: 'general-purpose', state: 'completed', at: t0 - 13000, end: t0 - 10000 },
      { id: 's11', kind: 'agent', title: 'Done seven', note: 'web-fetch', state: 'completed', at: t0 - 12000, end: t0 - 9000 },
    ] }, ...kids];
  try { if (!sessionStorage.getItem('crew-seed')) { localStorage.setItem('bakery.crew.v1', JSON.stringify({ a1: true })); sessionStorage.setItem('crew-seed', '1'); } } catch { /* the page still runs */ }
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {};
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects, agents });
    if (u.startsWith('/live/chat?')) {
      const id = new URL(u, location.origin).searchParams.get('id');
      const a = agents.find((x) => x.id === id) ?? agents[0];
      return say({ v: id, epoch: 'e', cwd: '/work/shop', working: !!a.working, asks: a.asks ?? [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: 'Ready.\n\n| Items | Problem | Fix |\n|---|---|---|\n| 2,554 | The disk was nearly full, so their safety scan stopped halfway. A bug means they never get scanned again. | Fix the bug, scan them again, and look at the ones that fail a second time |\n| 13,081 | No category fits: nodes, players, emulators, image generation and so on | Draft about 90 new categories. The rest get sorted again |' } }], queue: { held: false, list: [] }, subs: a.subs ?? [], usage: null });
    }
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: 'shop-main', title: 'main', path: '/work/shop', branch: 'main', main: true }] : b.op === 'files' ? ['README.md'] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : b.op === 'diff' ? { hunks: [], whole: true } : null });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, key, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const pane = '.apane[data-thread="a1"]';
  const ready = async () => { for (let i = 0; i < 40 && !await js(`!!document.querySelector('[data-thread="a1"]')`); i++) await nap(250); };
  const openLead = async () => {
    await ready();
    if (!await js(`!!document.querySelector(${JSON.stringify(pane)})`)) await click('[data-thread="a1"]');
    for (let i = 0; i < 40 && !await js(`!!document.querySelector(${JSON.stringify(pane + ' [data-k="crew-done"]')})`); i++) await nap(250);
  };
  const size = async (w, h, mobile) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); await nap(400); };
  assert.deepEqual([1, 2].map((n) => crewLabel('needs', n)), ['1 needs you', '2 need you']);
  await go(URL_); await openLead();

  const look = () => js(`(() => {
    const p = document.querySelector(${JSON.stringify(pane)}), line = p?.querySelector('.acrew-bar'), open = p?.querySelector('.acrew-open'), box = p?.querySelector('.comp');
    const r = line?.getBoundingClientRect(), b = box?.getBoundingClientRect();
    const text = p?.innerText ?? '';
    const once = (w) => (text.match(new RegExp(w, 'g')) ?? []).length;
    const names = [...(open && !open.hidden ? open.querySelectorAll('.acrew-row .nm') : [])].map((e) => Math.round(e.getBoundingClientRect().left));
    const btn = (k) => p?.querySelector('[data-k="' + k + '"]');
    return {
      line: line?.innerText ?? '', h: r ? Math.round(r.height) : 0, wrap: line ? getComputedStyle(line).whiteSpace : '',
      open: !!open && !open.hidden, clear: !!btn('crew-clear') && !btn('crew-clear').hidden,
      needs: btn('crew-needs')?.getAttribute('aria-expanded'), working: btn('crew-working')?.getAttribute('aria-expanded'), done: btn('crew-done')?.getAttribute('aria-expanded'),
      nNeeds: once('1 needs you'), nWork: once('9 working'), nDone: once('11 done'),
      names, sameX: names.length > 1 && names.every((x) => x === names[0]),
      boxTop: b ? Math.round(b.top) : 0, paneH: p ? Math.round(p.getBoundingClientRect().height) : 0, openH: open && !open.hidden ? Math.round(open.getBoundingClientRect().height) : 0,
      doing: p?.querySelector('.doing')?.textContent ?? '',
    };
  })()`);

  for (const [w, h, mobile] of [[360, 740, true], [1440, 900, false]]) {
    await size(w, h, mobile);
    let m = await look();
    assert.equal(m.open, false, `${w}: closed by default, and the old true reads as closed`);
    assert.equal(m.nNeeds, 1, `${w}: 1 needs you appears once`);
    assert.equal(m.nWork, 1, `${w}: 9 working appears once`);
    assert.equal(m.nDone, 1, `${w}: 11 done appears once`);
    assert.match(m.line, /◐/);
    assert.equal(m.wrap, 'nowrap', `${w}: the line never wraps`);
    assert.ok(m.h > 0 && m.h <= 28, `${w}: one line high (${m.h})`);
    assert.equal(/subagent/.test(m.doing), false, 'the doing line does not repeat the count');
    await shot(`crew-closed-${w}`);

    // a table in the chat: a word or a number is never broken to save room
    assert.deepEqual(await js(`[...document.querySelectorAll(${JSON.stringify(pane + ' .mtab')} + ' :is(th, td):first-child')].map((c) => { const r = document.createRange(); r.selectNodeContents(c); return c.textContent + ' ' + new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; })`), ['Items 1', '2,554 1', '13,081 1'], `${w}: one line each`);
    assert.ok(await js(`(() => { const t = document.querySelector(${JSON.stringify(pane + ' .mtab')}); return t.getBoundingClientRect().width <= t.parentElement.getBoundingClientRect().width + 1; })()`), `${w}: the table stays inside the chat`);

    const boxWas = m.boxTop;
    await click(`${pane} [data-k="crew-working"]`); await nap(200);
    m = await look();
    assert.equal(m.open, true, `${w}: working opens the list`);
    assert.equal(m.working, 'true'); assert.equal(m.done, 'false');
    assert.equal(m.clear, false, `${w}: Clear is gone while working is open`);
    assert.ok(m.sameX, `${w}: names of the working list start at the same x (${m.names.join(',')})`);
    assert.ok(m.openH <= Math.ceil(m.paneH / 3) + 2, `${w}: open list takes at most a third of the pane (${m.openH} of ${m.paneH})`);
    assert.ok(Math.abs(m.boxTop - boxWas) < 3, `${w}: the message box stays put (${boxWas} -> ${m.boxTop})`);

    await click(`${pane} [data-sub="s0"]`); await nap(200);
    assert.equal(await js(`document.querySelector(${JSON.stringify(pane + ' .asub')}).hidden`), true, `${w}: a shell has no chat to open`);

    await click(`${pane} [data-k="crew-done"]`); await nap(200);
    m = await look();
    assert.equal(m.open, true, `${w}: done opens its list`);
    assert.equal(m.done, 'true'); assert.equal(m.working, 'false');
    assert.equal(m.clear, true, `${w}: Clear stands while done is open and holds finished subagents`);
    assert.ok(m.sameX, `${w}: names of the done list start at the same x (${m.names.join(',')})`);
    assert.ok(Math.abs(m.boxTop - boxWas) < 3, `${w}: the message box stays put with done open`);
    await shot(`crew-open-${w}`);

    await click(`${pane} [data-k="crew-done"]`); await nap(200);
    m = await look(); assert.equal(m.open, false, `${w}: a second press closes`);
  }

  await size(360, 740, true);
  await click(`${pane} [data-k="crew-done"]`); await nap(200);
  await go(URL_); await openLead(); await size(360, 740, true);
  let m = await look();
  assert.equal(m.open, true, 'open is kept over a reload');
  assert.equal(m.done, 'true');

  await js(`document.querySelector(${JSON.stringify(pane + ' textarea')})?.focus()`);
  await key('Escape', 27); await nap(200);
  m = await look(); assert.equal(m.open, false, 'Escape closes');
  await go(URL_); await openLead(); await size(360, 740, true);
  m = await look();
  assert.equal(m.open, false, 'closed is kept over a reload');

  await click(`${pane} [data-k="crew-needs"]`); await nap(400);
  assert.ok(await js(`!!document.querySelector('.apane[data-thread="c1"]')`), 'a waiting chat is reached');
  console.log('CREW OK');
};
