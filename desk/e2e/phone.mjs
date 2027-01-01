// Steps for browser.mjs: the Bakery on a phone, on a desk made up in the page. Every screen is measured (44 px targets, no text under 13 px, nothing sideways) and pictured.
// node desk/e2e/browser.mjs desk/e2e/phone.mjs <folder> [port]. Any server of the page will do (`PORT=47913 node serve.ts`; DESK=<address> for another).
import assert from 'node:assert/strict';
import { ALL, PROJECTS, SETTINGS, way } from './phone-ways.mjs';
const URL_ = new URL(process.env.PHONE_BASELINE ? '/' : '/phone.html', process.env.DESK || 'http://127.0.0.1:47913/').href;

const inPage = () => {
  const real = globalThis.fetch, say = async (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } });
  const Stream = globalThis.EventSource;   // a stream the phone opens is a call too
  globalThis.EventSource = class extends Stream { constructor(u) { super(u); fake.calls.add(`STREAM ${u}`); } };
  const fake = globalThis.fake = { down: sessionStorage.getItem('fake.down') === '1', shell: sessionStorage.getItem('fake.shell') ?? undefined, none: sessionStorage.getItem('fake.none') === '1', posted: [], queue: [], calls: new Set(), answered: new Set(), extra: [], reads: 0, chatReads: 0, stream: 0 };
  const now = Date.now(), min = 60000;
  const agent = (id, title, project, more = {}) => ({ id, title, project, machine: { shop: 'laptop', radar: 'mini', estate: 'server' }[project], cwd: `/work/${project}`, runtime: 'claude', model: 'opus', working: false, made: now - 120 * min, asks: [], ...more });
  const asks = {
    gate: { id: 'q1', kind: 'command', title: 'Reach files.example.org?', command: 'curl -sS https://files.example.org/a/rather/long/address/that/has/to/wrap/on/a/phone/screen.tar.gz' },
    words: { id: 'q2', kind: 'question', title: 'What should the service be called?' },
    pick: { id: 'q3', kind: 'question', title: 'Which one?', questions: [{ q: 'Which database?', head: 'Database', many: false, text: false, options: [{ label: 'SQLite' }, { label: 'Postgres', note: 'the server has one' }] }] },
  };
  const agents = () => fake.none ? [] : [
    agent('gate', 'Network gate', 'shop', { working: true, asks: [asks.gate], made: now - 2 * min }),
    agent('words', 'Name the service', 'radar', { asks: [asks.words], made: now - 3 * min }),
    agent('pick', 'Choose a store', 'shop', { asks: [asks.pick], made: now - 4 * min }),
    agent('done1', 'Containers elsewhere', 'shop', { attention: { reason: 'finished', at: new Date(now - 4 * min).toISOString() } }),
    agent('long', 'A very long title that no phone could ever show on one line without cutting it short somewhere', 'radar', { working: true, made: now - 6 * min }),
    agent('lead', 'Nightly restore drill', 'estate', { working: true, made: now - 6 * min }),
    agent('kid1', 'helper one', 'estate', { lead: 'lead', working: true }), agent('kid2', 'helper two', 'estate', { lead: 'lead' }),
    ...Array.from({ length: 52 }, (_, i) => agent(`i${i}`, `Idle chat ${i + 1}`, ['shop', 'radar', 'estate'][i % 3])),
    ...fake.extra,
  ].map((a) => ({ ...a, asks: a.asks.filter((q) => !fake.answered.has(q.id)) }));
  const projects = () => fake.none ? [] : [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }, { id: 'radar', title: 'rye-toast', path: '/work/radar', color: 'lcyan', machine: 'mini' }, { id: 'estate', title: 'estate', path: '/work/estate', color: 'lgreen', machine: 'server' }];
  const chat = (id) => ({ v: `1 ${id === 'long' ? fake.queue.map((m) => m.id) : ''}`, epoch: 'e', cwd: '/work/shop', working: id === 'long', ...(id === 'long' ? { queue: { held: false, list: fake.queue } } : {}), mode: 'ask', model: 'opus', effort: '', features: [], usage: null, asks: agents().find((a) => a.id === id)?.asks ?? [], entries: [
    { at: 1, item: { type: 'user_message', messageId: 'm1', text: 'Show the page of a container that runs on the mini.' } },
    ...[1, 2, 3].map((n) => ({ at: 1 + n, item: { type: 'tool_call', callId: `c${n}`, name: 'Read', status: 'completed', detail: { type: 'read', filePath: `/work/shop/a/long/path/to/some/file/number-${n}.ts`, content: 'x' } } })),
    { at: 8, item: { type: 'tool_call', callId: 'c9', name: 'Bash', status: 'completed', detail: { type: 'shell', command: 'npm test', output: 'ok' } } },
    { at: 9, item: { type: 'assistant_message', messageId: 'm2', text: 'Works. A page of the mini opens now.\n\n```sh\ncurl -sS http://127.0.0.1:3000/a/very/long/path/that/would/scroll/sideways/if/it/did/not/wrap --header "x: y"\n```\n\n| What | Result |\n|---|---|\n| start, stop and logs | all three checked from this Mac |\n\n**Not checked:** the server.' } },
    { at: 9.5, item: { type: 'assistant_message', messageId: 'm2b', text: 'Here are the numbers.\n\n| Network | Sign-in page, first visit | Dashboard, cached | Upload one file | Sync finishes |\n|---|---|---|---|---|\n| Gigabit | 3.6 → 3.1 → 1.4 s | 1.2 → 0.9 → 0.4 s | 2.0 → 1.6 → 0.8 s | 4.1 → 3.0 → 1.1 s |\n| 5G | 4.8 → 4.0 → 1.9 s | 1.9 → 1.4 → 0.6 s | 2.8 → 2.1 → 1.0 s | 5.6 → 4.2 → 1.6 s |\n| LTE | 7.2 → 6.0 → 2.6 s | 2.6 → 2.0 → 0.9 s | 3.9 → 3.0 → 1.4 s | 8.0 → 6.1 → 2.3 s |\n| Farmer in field | 12.4 → 10.1 → 4.0 s | 4.5 → 3.6 → 1.5 s | 6.7 → 5.2 → 2.2 s | 13.9 → 10.8 → 3.9 s |\n\n| Step | What happened |\n|---|---|\n| Sign-in | The page asked twice for a code because the first text message arrived after the ten-second window had already closed |\n| Upload | A file larger than fifty megabytes was split into four parts and sent one after another, slower on a weak signal |\n\n| Site | Address |\n|---|---|\n| Shop | https://files.example.org/a/rather/long/address/that/keeps/going/and/going/without/any/space/to/break/at/all.tar.gz |' } },
    { at: 10, item: { type: 'assistant_message', messageId: 'm3', text: 'Put it on the desk?' } },
    ...Array.from({length: fake.stream}, (_, i) => ({ at: 11 + i, item: { type: 'assistant_message', messageId: `stream${i}`, text: `Entry ${i + 1}: **working** on the change.` } })),
  ] });
  const git = (b) => ({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'status' ? { branch: 'main', upstream: 'origin/main', ahead: 1, behind: 0, files: [{ path: 'src/a/rather/deep/folder/with/a/long/name/index.ts', staged: '', unstaged: 'M' }, { path: 'README.md', staged: 'M', unstaged: '' }] }
    : b.op === 'diff' ? { hunks: b.args[1] ? [] : [{ id: 'h1', header: '@@ -1,2 +1,3 @@', plus: 1, minus: 0, lines: [{ k: ' ', t: 'const address = "a line";' }, { k: '+', t: `const long = "${'x'.repeat(160)}";` }] }] } : [] });
  // the job search: made-up people and companies
  const day = (n) => new Date(now + n * 864e5).toLocaleDateString('sv'), job = (id, title, company, more = {}) => ({ id, title, company, place: '', pay: '', via: '', url: `https://jobs.example.org/${id}`, state: 'preparing', reason: '', deadline: null, next: '', nextDay: null, why: '', watch: '', contacts: '', notes: '', about: '', papers: [], score: 0, at: now, ask: null, history: [], ...more });
  const jobs = [job('j1', 'Junior engineer with a rather long title that has to be cut', 'Acorn Works', { deadline: { date: day(-1), time: '17:00', zone: '' }, deadlineAt: now - 864e5, papers: ['p1'], about: 'Build small tools.\n'.repeat(4) }), job('j2', 'Platform engineer', 'Birch Labs', { state: 'ready', ask: { state: 'applied', reason: '', by: 'Resume helper', at: 5 } }), ...Array.from({ length: 14 }, (_, i) => job(`k${i}`, `Role ${i + 1}`, 'Cedar Systems', { next: 'Ask for news', nextDay: { date: day(1 + i), time: '09:30', zone: '' }, nextAt: now + (1 + i) * 864e5 }))];
  const book = () => ({ v: String(fake.jobs ?? 1), zone: 'Europe/Berlin', papers: [{ id: 'p1', kind: 'resume', name: 'Resume, tools', for: 'tools', link: '', file: 'x.pdf', size: 1000, at: now }], jobs });
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body && typeof o.body === 'string' ? JSON.parse(o.body) : {};
    if (!u.startsWith('/live/')) return real(u, o);
    fake.calls.add(`${o?.method ?? 'GET'} ${u.split('?')[0].slice(6)}${u === '/live/git' ? ` ${b.op}` : ''}`);
    if (fake.down) return Promise.reject(new TypeError('Failed to fetch'));
    if (o?.method === 'POST') fake.posted.push([u.slice(6), b]);
    if (u === '/live/baker') { fake.baker = true; return say({ ok: true, data: { id: 'bk' } }); }
    if (u === '/live/state') { fake.reads++; return say({ pid: 1, shell: fake.shell, baker: fake.baker ? 'bk' : '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }, { id: 'mini', title: 'Mac mini', kind: 'mini', online: true }, { id: 'server', title: 'Server', kind: 'server', online: false }], projects: fake.baker ? [...projects(), { id: 'bkh', title: 'bakers-folder', path: '/work/bkh', color: 'white', machine: 'laptop' }] : projects(), agents: fake.baker ? [...agents(), agent('bk', 'Baker', 'bkh', { machine: 'laptop' })] : agents(), flows: { ready: true, fetching: false, recipes: {}, runs: [], triggers: [] } }); }
    if (u.startsWith('/live/chat?')) { fake.chatReads++; return say(chat(new URL(u, location.href).searchParams.get('id'))); }
    if (u === '/live/git') return say(git(b));
    if (u.startsWith('/live/jobs')) { const q = new URL(u, location.href).searchParams; return q.has('id') ? say(jobs.find((j) => j.id === q.get('id'))) : q.get('v') === book().v ? Promise.resolve(new Response(null, { status: 204 })) : say(book()); }
    if (u === '/live/job') { for (const x of b.op === 'answer' ? b.list : [b]) { const j = jobs.find((y) => y.id === x.id); if (b.op === 'set') Object.assign(j, b.set); else { if (b.yes) j.state = j.ask.state; j.ask = null; } } fake.jobs = (fake.jobs ?? 1) + 1; return say({ ok: true, data: b.op === 'set' ? jobs.find((j) => j.id === b.id) : [] }); }
    if (u.startsWith('/live/media')) return Promise.resolve(new Response('<svg xmlns="http://www.w3.org/2000/svg" width="210" height="297"><rect width="210" height="297" fill="white"/></svg>', { headers: { 'Content-Type': 'image/svg+xml', 'X-Pages': '1' } }));
    if (u === '/live/answer') fake.answered.add(b.ask);
    if (u === '/live/send' && b.when === 'queue') fake.queue = [...fake.queue, { id: `w${fake.posted.length}`, text: b.text, files: 0 }];
    if (u === '/live/queued') return say({ ok: true, data: { text: fake.queue.find((m) => m.id === b.msg).text, chips: [] } });
    if (u === '/live/unqueue') fake.queue = fake.queue.filter((m) => m.id !== b.msg);
    if (u === '/live/start') { fake.extra.push(agent('new1', 'New chat', b.project, { working: true, made: Date.now() })); return say({ ok: true, data: { id: 'new1' } }); }
    if (u === '/live/push') return say({ ok: true, data: { key: '', on: false } });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', modes: ['ask'], models: ['opus', 'sonnet'], names: { sonnet: 'Sonnet' }, efforts: {} }, { runtime: 'codex', label: 'Codex', modes: ['ask'], models: ['gpt'], names: {}, efforts: {} }]);
    if (u === '/live/can') return say({ mic: false });
    return say({ ok: true, data: [] });
  };
};

// What is on the screen and breaks a rule of the phone: a target under 44 px, text under 13 px, something that reaches past the side.
const audit = () => {
  const seen = (e) => e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && e.getClientRects().length > 0;
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).trim().replaceAll(' ', '.')} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}"`;
  const out = [];
  for (const e of document.querySelectorAll('button, input:not([type=file]), textarea, select, summary')) {
    if (!seen(e) || e.disabled || e.matches('.mlink')) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 43.5 || r.height < 43.5) out.push(`small ${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement;
    if (!n.textContent.trim() || !seen(e)) continue;
    const size = parseFloat(getComputedStyle(e).fontSize);
    if (size < 13) out.push(`text ${size}px ${name(e)}`);
  }
  for (const e of document.querySelectorAll('.ph-card .k-btn')) if (seen(e) && e.getBoundingClientRect().right > e.closest('.ph-card').getBoundingClientRect().right) out.push(`off its card ${name(e)}`);
  if (document.documentElement.scrollWidth > innerWidth) out.push(`the page is ${document.documentElement.scrollWidth} wide`);
  for (const e of document.querySelectorAll('.ph-ti *')) { const r = e.getBoundingClientRect(), b = e.closest('.ph-ti').getBoundingClientRect(); if (seen(e) && (r.left < b.left - 1 || r.right > b.right + 1)) out.push(`over the head ${name(e)}`); }
  for (const e of document.querySelectorAll('#phone *')) {
    if (!seen(e)) continue;
    const s = getComputedStyle(e);
    if (!e.matches('.mtab') && ['auto', 'scroll'].includes(s.overflowX) && e.scrollWidth > e.clientWidth + 1) out.push(`sideways ${name(e)}`);   // a table too wide scrolls in its own box, the page does not
    const r = e.getBoundingClientRect();
    if (r.right <= innerWidth + 1) continue;
    let cut = false;
    for (let p = e.parentElement; p && !cut; p = p.parentElement) cut = getComputedStyle(p).overflowX !== 'visible' && p.getBoundingClientRect().right <= innerWidth + 1;
    if (!cut) out.push(`past the side ${name(e)}`);
  }
  return [...new Set(out)].slice(0, 20);
};

// What a phone may ask (/tmp/build/phone-door.md, section 1), and two that the screens need and the list does not name: marking a finished chat as looked at, and the worktrees of a project.
const MAY = ['GET state', 'GET push', 'GET chat', 'GET pic', 'GET kinds', 'GET models', 'GET can', 'POST send', 'POST answer', 'POST stop', 'POST now', 'POST queued', 'POST unqueue', 'POST start', 'POST upload', 'POST dictate', 'POST baker', 'POST set', 'POST git status', 'POST git diff', 'POST attention', 'POST git worktrees', 'GET jobs', 'POST job', 'GET media'];

export default async ({ go, js, shot, nap, send }) => {
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await size(375, 667); await nap(600);
  if (process.env.PHONE_BENCH) {
    await size(390, 844);
    await send('Network.enable');
    await send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 });
    await send('Emulation.setCPUThrottlingRate', { rate: 6 });
  }
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const q = (s) => `document.querySelector(${JSON.stringify(s)})`;
  const has = (sel) => js(`!!${q(sel)}`);
  const wait = async (sel) => { for (let i = 0; i < 40 && !await has(sel); i++) await nap(250); if (await has(sel)) return; await shot('phone-missing'); assert.fail(`${sel} is not there: ${await js('document.body.innerText.slice(0, 400)')}`); };
  const tap = async (sel) => {
    await wait(sel);
    const [x, y] = await js(`(()=>{const e=${q(sel)};e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(600);
  };
  const texts = (sel) => js(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.textContent)`);
  const count = (sel) => js(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const posted = (what) => js(`fake.posted.filter((p) => p[0] === ${JSON.stringify(what)}).map((p) => p[1])`);
  const fine = async (where) => { assert.deepEqual(await js(`(${audit})()`), [], where); await shot(`phone-${where}`); };

  if (process.env.PHONE_BENCH) {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `globalThis.metrics = {}; new PerformanceObserver(l => { for (const e of l.getEntries()) metrics.long = Math.max(metrics.long || 0, e.duration); }).observe({type:'longtask',buffered:true}); new MutationObserver(() => { if (!metrics.list && document.querySelector('.ph-row')) metrics.list = performance.now(); if (!metrics.chat && document.querySelector('.alog .md')) metrics.chat = performance.now(); }).observe(document,{subtree:true,childList:true});` });
    await go(URL_); await wait('.ph-row'); await nap(500); await shot('list');
    const first = await js(`(() => {const r=performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation'));return {bytes:r.reduce((n,x)=>n+x.encodedBodySize,0),files:r.length,list:Math.round(metrics.list)}})()`);
    await js(`document.querySelector('.ph-hd [data-k=menu]').click();metrics.open=performance.now();metrics.chat=0;document.querySelector('[data-chat=done1]').click()`); await wait('.alog .md'); await nap(500); await shot('chat');
    const chat = await js('Math.round(metrics.chat-metrics.open)');
    await js('metrics.long=0');
    for (let i = 100; i <= 500; i += 100) { await js(`fake.stream=${i}`); await nap(5500); }
    const long = await js('metrics.long || 0');
    if (!process.env.PHONE_BASELINE) {
      assert.ok(first.bytes <= 120000, `the first screen: ${first.bytes} bytes`);
      const drawn = await count('.alog > .it'); assert.ok(drawn <= 60, `only what fills the screen twice is drawn: ${drawn}`);
      await js(`document.querySelector('.ph-older').click()`); assert.ok(await count('.alog > .it') > drawn, 'older rows are drawn on demand');
      await js(`Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));`);
      const reads = await js('fake.reads'); await nap(6000); assert.equal(await js('fake.reads'), reads, 'no state reads while hidden');
    }
    let again;   // the second time: the kept shell and the kept list, with no answer from the desk
    if (!process.env.PHONE_BASELINE) {
      await js("sessionStorage.setItem('fake.down', '1')"); await go(new URL('/', URL_).href); await wait('.ph-row'); again = await js('Math.round(metrics.list)');
    }
    console.log('PHONE BENCH', JSON.stringify({ ...first, chat, long, again })); return;
  }
  // ---- where it opens: the Baker, with what waits; then the menu
  await go(URL_); await wait('.ph-ask'); await wait('.apane textarea');
  assert.equal((await posted('baker')).length, 1, 'the Baker is there from the start');
  assert.match((await texts('.ph-hello h1'))[0], /^Good (morning|afternoon|evening)$/); assert.deepEqual(await texts('.ph-ti small'), ['MacBook · Mac mini', '']);
  assert.deepEqual(await js(`[...document.querySelectorAll('.ph-ask')].map((e) => [e.querySelector('b').textContent, e.querySelector('.k-btn').textContent])`), [['Network gate', 'Open'], ['Name the service', 'Open']], 'a permission is never one press here'); assert.deepEqual(await texts('.ph-hello [data-k="needs"]'), ['1 more']);
  assert.equal(await js(`${q('.apane textarea')}.placeholder`), 'Ask the Baker'); assert.deepEqual(await texts('.ph-mb .bd'), ['3']); await fine('opening');
  await tap('.ph-hd [data-k="menu"]'); assert.deepEqual(await texts('.ph-menu .hd'), ['Needs You›', 'Working›', 'Recents', 'More']); assert.equal(await count('.ph-menu .ph-mr[data-chat]'), 12); await fine('menu');
  await js(`${q('.ph-menu .ph-tiles')}.scrollIntoView({block:'end'})`); await fine('menu-more');
  await tap('.ph-menu [data-k="find"]'); await js(`(()=>{const f=${q('.ph-menu .ph-find')};f.value='rye-toast';f.dispatchEvent(new Event('input'))})()`); await nap(300); assert.ok((await texts('.ph-menu .in small span')).every((t) => t === 'rye-toast')); await fine('menu-search');
  await js(`${q('[data-k="veil"]')}.click()`); await nap(400); assert.equal(await js(`${q('.ph-menu')}.hidden && !${q('.ph-page')}.inert`), true);
  for (const [type, x] of [['touchStart', 6], ['touchMove', 60], ['touchMove', 160]]) await send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: 300 }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(500); assert.equal(await js(`${q('.ph-menu')}.hidden`), false, 'a swipe from the edge opens it');
  await js('history.back()'); await nap(400); assert.equal(await js(`${q('.ph-menu')}.hidden`), true, 'and Back closes it');
  // ---- all chats
  await js(ALL); await wait('.ph-body .ph-row');
  assert.equal(await js('globalThis.onPhone'), true, 'a touch screen 375 wide is a phone');
  assert.equal(await has('#desk'), false);
  await wait('[data-chat="gate"] ~ .acard, .ph-need .acard');
  assert.deepEqual(await texts('.ph-gh'), ['Needs You', 'Done', 'Working', 'Idle']);
  assert.equal(await count('.ph-card.needs .ph-row'), 3);
  assert.equal(await count('[data-chat^="kid"]'), 0, 'helpers are no rows');
  assert.match((await texts('[data-chat="lead"] small'))[0], /estate · Server · 2 helpers · offline/);
  await fine('all');
  const loaded = await js(`(()=>{const l=performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation'));return {kb:Math.round(l.reduce((n,e)=>n+e.decodedBodySize,0)/1024),files:l.length,names:l.map((e)=>e.name.replace(location.origin,''))}})()`);
  console.log(`a phone loads ${loaded.kb} KB in ${loaded.files} files`);
  assert.deepEqual(loaded.names.filter((n) => /xterm|codemirror|world|desktop|sidebar\.|space-panel|tiles\./.test(n)), [], 'none of the desk');
  // one press answers; words of the owner's own open the chat
  await tap('.ph-need .acard [data-decide="allow"]');
  assert.deepEqual((await posted('answer')).map((b) => [b.id, b.ask, b.decision]), [['gate', 'q1', 'allow']]);
  await tap('.ph-need .acard [data-option="0-1"]');
  assert.equal((await posted('answer'))[1].id, 'pick');
  assert.ok(await has('.ph-open'), 'a question for words opens the chat');
  // Idle shows its newest eight, and says in a row of its own how many more there are
  for (let i = 0; i < 40 && (await texts('[data-k="idle"]'))[0] !== 'Show 46 more'; i++) await nap(250);   // the chat answered above is idle once the desk is read again
  assert.equal(await count('.ph-card.idle .ph-row'), 8); assert.deepEqual(await texts('[data-k="idle"]'), ['Show 46 more'], 'one that worked on the offline server is idle too');
  await js(`${q('[data-k="idle"]')}.scrollIntoView({block:'end'})`); await fine('all-idle-more');
  await tap('[data-k="idle"]'); assert.equal(await count('.ph-card.idle .ph-row'), 54); assert.deepEqual(await texts('[data-k="idle"]'), ['Show less']); await fine('all-idle');
  await tap('[data-k="idle"]'); assert.equal(await count('.ph-card.idle .ph-row'), 8);
  // search by title or project
  await tap('[data-k="find"]'); await js(`(()=>{const f=${q('.ph-find')};f.value='rye-toast';f.dispatchEvent(new Event('input'))})()`); await nap(300);
  assert.ok((await texts('.ph-row small')).every((t) => t.startsWith('rye-toast'))); await fine('search');
  await tap('[data-k="find"]'); assert.equal(await has('.ph-row small'), true);

  // ---- a chat
  await tap('[data-chat="done1"]'); await wait('.apane textarea'); await wait('.alog .md');
  assert.deepEqual(await texts('.ph-ti h1'), ['Containers elsewhere']);
  assert.match((await texts('.ph-ti small'))[0], /shop · MacBook/);
  await nap(1800);
  assert.deepEqual((await posted('attention')).map((b) => b.id), ['done1'], 'open for a second: looked at');
  // a table in the chat: a word only wraps at a space, never in the middle, and no table grows past the chat
  const words = (s) => s.trim().split(/[\s-]+/).length;   // a hyphen is a break point too, not a broken word
  for (const [text, lines] of await js(`[...document.querySelectorAll('.alog .mtab :is(th, td):first-child')].map((c) => { const r = document.createRange(); r.selectNodeContents(c); return [c.textContent.trim(), new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size]; })`))
    assert.ok(lines <= words(text), `"${text}" broke inside a word (${lines} lines for ${words(text)} words)`);
  assert.ok(await js(`[...document.querySelectorAll('.alog .mtab')].every((t) => t.getBoundingClientRect().width <= t.parentElement.getBoundingClientRect().width + 1)`), 'every table, even one with a long address, stays inside the chat');
  await fine('chat');
  await js(`Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));`);
  const hiddenReads = await js('[fake.reads,fake.chatReads]'); await nap(6000);
  assert.deepEqual(await js('[fake.reads,fake.chatReads]'), hiddenReads, 'no state or chat polls while hidden');
  await js(`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));`);
  // the keyboard: return is a new line, Send sends
  await tap('.apane textarea');
  await js(`(()=>{const t=${q('.apane textarea')};t.value='one';t.dispatchEvent(new Event('input'));t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))})()`);
  await size(375, 340); await nap(800);   // as much as a keyboard leaves
  const up = await js(`(()=>{const b=${q('.apane .comp')}.getBoundingClientRect(),l=${q('.apane .alog')};return {bottom:b.bottom,top:b.top,h:innerHeight,end:l.scrollHeight-l.scrollTop-l.clientHeight,log:l.clientHeight}})()`);
  assert.ok(up.bottom <= up.h && up.top >= 0, `the message box is in sight: ${JSON.stringify(up)}`);
  assert.ok(up.end < 2 && up.log > 40, `the last message is in sight: ${JSON.stringify(up)}`);
  await fine('chat-keyboard');
  assert.equal((await posted('send')).length, 0, 'return did not send');
  await tap('.apane [data-k="send"]');
  assert.deepEqual((await posted('send')).map((b) => [b.id, b.text]), [['done1', 'one']]);
  await size(375, 667); await nap(400);
  // Changes, a file, and back
  await tap('[data-k="diff"]'); await wait('.gv-name'); await fine('changes');
  assert.equal(await count('.gv-msg, .gv-go, .gv-act, .gv-trhd'), 0, 'a phone only reads the changes');
  await tap('.gv-name[data-side="unstaged"]'); await wait('.gv-hunk'); await fine('diff');
  assert.equal(await count('.gv-hunk button'), 0);
  await tap('[data-k="back"]'); await wait('.gv-name');
  await tap('[data-k="back"]'); await wait('.apane textarea');
  // the model is picked from the running program's own, and nothing else is to be picked in the menu; the mode is only said there
  await tap('.apane [data-k="model"]'); await wait('.k-menu .k-mi');
  assert.deepEqual(await texts('.k-menu .k-mi .k-lb'), ['opus', 'Sonnet']);
  assert.deepEqual(await texts('.k-menu .cb-ln'), ['Modeask']); assert.equal(await count('.k-menu .cb-ln button, .apane [data-k="mode"]'), 0);
  await fine('model-menu');
  await tap('.k-menu [data-value="claude/sonnet"]');
  assert.deepEqual(await posted('set'), [{ id: 'done1', model: 'sonnet' }]);
  // neither the commands of the program nor the files of the space are asked for
  await js(`(()=>{const t=${q('.apane textarea')};t.value='/x @y';t.setSelectionRange(2,2);t.dispatchEvent(new Event('input'));t.value='';t.dispatchEvent(new Event('input'))})()`); await nap(400);
  // a swipe from the left edge
  for (const [type, x] of [['touchStart', 6], ['touchMove', 60], ['touchMove', 160]]) await send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: 300 }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(800);
  assert.ok(await has('.ph-card.idle'), 'back on the list');

  // ---- the large phone, then the server gone and back
  await size(430, 932); await nap(600); await fine('all-large');
  await tap('[data-chat="long"]'); await wait('.apane textarea'); await fine('chat-long-title');
  // words for a chat that works: Send lets them wait, as Enter does on the Mac, and they are seen to wait while the keyboard is still up
  await size(375, 667); await nap(400);
  const write = (text) => js(`(()=>{const t=${q('.apane textarea')};t.value=${JSON.stringify(text)};t.dispatchEvent(new Event('input'))})()`);
  await tap('.apane textarea'); await size(375, 340); await nap(600);
  await write('Then check the logs of the service and tell me what you find'); await tap('.apane [data-k="send"]');
  await write('And after that write the note'); await tap('.apane [data-k="send"]'); await nap(800);
  assert.deepEqual((await posted('send')).slice(-2).map((b) => [b.id, b.when]), [['long', 'queue'], ['long', 'queue']]);
  assert.equal(await js(`${q('#phone')}.classList.contains('typing')`), true, 'the keyboard is still up');
  assert.ok(await js(`(()=>{const e=${q('.cb-q .cb-qh')};return !!e?.checkVisibility()&&e.getBoundingClientRect().height>0})()`), 'what waits is told while the keyboard is up');
  await fine('queue-keyboard');
  assert.deepEqual(await js(`[...document.querySelectorAll('.cb-qr button')].filter((b)=>b.checkVisibility()&&b.getBoundingClientRect().height>=43.5).map((b)=>b.dataset.k)`), ['q-now', 'q-edit', 'q-x'], 'Edit and remove are at hand too');
  await tap('.cb-qr:last-child [data-k="q-now"]'); assert.deepEqual((await posted('now')).map((b) => [b.id, b.when]), [['long', 'steer']], 'Send now is at hand'); await tap('.apane textarea');
  await tap('.cb-q .cb-qh'); await size(375, 667); await nap(800);   // a press on it puts the keyboard away and shows it whole
  assert.equal(await js(`${q('#phone')}.classList.contains('typing')`), false);
  assert.ok(await js(`[...document.querySelectorAll('.cb-qr .nm')].every((e)=>e.checkVisibility()&&e.getBoundingClientRect().width>200)`), 'the words can be read');
  await fine('queue');
  await tap('.cb-qr:last-child [data-k="q-edit"]'); await nap(600);
  assert.equal(await js(`${q('.apane textarea')}.value`), 'And after that write the note', 'Edit takes it back');
  await write(''); await js('document.activeElement.blur()'); await nap(600);
  await tap('.cb-qr [data-k="q-x"]'); await nap(600); assert.equal(await has('.cb-qr'), false, 'the cross drops it');
  await size(430, 932); await nap(400); await tap('[data-k="back"]');
  await js('fake.down = true'); for (let i = 0; i < 30 && !await has('.no-paseo'); i++) await nap(1000);   // three reads missed, 4 s apart
  assert.deepEqual(await texts('.no-paseo b'), ['No connection']); await fine('gone');
  await js('fake.down = false'); for (let i = 0; i < 30 && await has('.no-paseo'); i++) await nap(500);
  assert.equal(await has('.no-paseo'), false, 'it comes back by itself');

  // ---- Projects, one project, New chat, on the small phone again
  await size(375, 667); await nap(600);
  await js(PROJECTS); await wait('[data-project="shop"]');
  for (let i = 0; i < 180 && String(await js(`document.querySelector('#phone').innerText`)).includes('Last seen'); i++) await nap(500);   // the machine counts as back once it has stayed
  assert.deepEqual(await texts('.ph-mq'), ['Mac mini', 'MacBook', 'Server'], 'the machine that waits for the owner on top');
  assert.equal(await count('.ph-mq .dot.off'), 1);
  assert.match((await texts('[data-project="shop"] small'))[0], /chats ›|need/);
  await fine('projects');

  // ---- the job search: what is due, one job, and back to the place in the list
  const files = () => js(`performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.js') || e.name.endsWith('.ts')).length`), early = await files();
  await js(way('[data-k=jobs]')); await wait('.jb-r'); assert.ok(await files() > early, 'its code is loaded only now');
  assert.match((await texts('.jb-g')).join('|'), /^Proposed 1\|Overdue 1\|/); assert.equal(await count('.jb-c, .jb-tb, [data-k="add"], [data-k="v-board"]'), 0, 'Due and nothing else');
  await fine('jobs');
  await tap('.jb-r .k-btn.warn'); assert.deepEqual(await posted('job'), [{ op: 'answer', list: [{ id: 'j2', asked: 5 }], yes: true }]); assert.ok(!(await texts('.jb-g')).join().includes('Proposed'));
  await tap('[data-k="g-Later"]'); await js(`${q('.jb-main')}.scrollTop = 300`); await nap(200); const place = await js(`${q('.jb-main')}.scrollTop`); assert.ok(place > 100);
  await tap('[data-k="j-k9"]'); await wait('.jb-one [data-f="notes"] textarea'); await nap(300); const from = await js('document.querySelector(".jb-main").offsetWidth'); assert.equal(from, 0, 'the job has the whole page');
  await tap('[data-k="back"]'); await nap(300); assert.equal(await js(`${q('.jb-one')}.hidden`), true); assert.ok(await js(`${q('.jb-main')}.scrollTop`) > 100, 'the list is where it was left');
  await tap('[data-k="j-j1"]'); await wait('.jb-pp'); await fine('job');
  await js(`(()=>{const t=${q('.jb-one [data-f="notes"] textarea')};t.value='Call Kim Example';t.dispatchEvent(new Event('input',{bubbles:true}))})()`); await nap(1400);
  assert.deepEqual((await posted('job')).at(-1), { op: 'set', id: 'j1', set: { notes: 'Call Kim Example' }, was: { notes: '' } });
  await js(`${q('.jb-pp')}.scrollIntoView({block:'center'})`); await fine('job-papers');
  await tap('.jb-pp .k-btn'); await wait('.mv-pg img'); await fine('job-pdf'); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await nap(400);
  await tap('[data-k="state"]'); await wait('.k-menu .k-mi'); await fine('job-state'); await tap('.k-menu [data-value="interview"]'); assert.equal((await posted('job')).at(-1).set.state, 'interview');
  // typed and left at once: it is saved all the same
  await js(`(()=>{const t=${q('.jb-one [data-f="next"] input')};t.value='Send thanks';t.dispatchEvent(new Event('input',{bubbles:true}))})()`); await tap('[data-k="back"]'); assert.equal((await posted('job')).at(-1).set.next, 'Send thanks');
  await js(PROJECTS); await wait('[data-project="shop"]');
  await tap('[data-project="radar"]'); await wait('[data-space="radar-main"]');
  assert.deepEqual(await texts('.ph-ti h1'), ['rye-toast']);
  assert.ok((await texts('.ph-row small')).every((t) => t.startsWith('rye-toast')), 'its own chats only');
  await fine('project');
  await tap('[data-space="radar-main"]'); await wait('.gv-name'); await tap('[data-k="back"]');
  await tap('[data-k="new"]'); await wait('select[data-k="program"] option[value="claude"]');
  assert.deepEqual(await js(`[${q('[data-k="project"]')}.value, ${q('[data-k="program"]')}.value, ${q('.ph-new [data-k="send"]')}.disabled]`), ['radar', 'claude', true]);
  await js(`(()=>{const t=${q('[data-k="message"]')};t.value='Look at the ranking';t.dispatchEvent(new Event('input'))})()`);
  await fine('new');
  await tap('.ph-new [data-k="send"]'); await wait('.apane[data-thread="new1"] textarea');
  assert.deepEqual((await posted('start')).map((b) => [b.project, b.runtime, b.text, b.mode]), [['radar', 'claude', 'Look at the ranking', undefined]]);
  await tap('[data-k="back"]'); await wait('[data-space="radar-main"]');   // back goes to where New chat was pressed
  await tap('[data-k="back"]'); await wait('[data-project="shop"]');
  // notifications, once joined: the switch asks and shows what is so
  await js(ALL);
  await js(`window.phonePush={v:false,on:async()=>window.phonePush.v,set:async(x)=>{window.phonePush.v=x;return ''}}`);
  await js(SETTINGS); await tap('[data-k="notify"]');
  assert.equal(await js(`${q('[data-k="notify"]')}.getAttribute('aria-checked')`), 'true');
  await fine('notifications');
  await size(430, 932); await nap(400); await fine('settings-large'); await size(375, 667); await nap(600);

  // ---- the Baker's past talk, and a message to it, which leads there; its folder is no project
  await js(way('[data-k=baker]')); await wait('.ph-hello'); assert.equal(await js('history.state.d'), 0, 'all steps are taken back'); assert.equal(await js(`${q('.alog')}.checkVisibility()`), false);
  await tap('.ph-hello [data-k="talk"]'); await wait('.alog .md'); assert.equal(await js(`${q('.alog')}.checkVisibility() && !${q('.bkp-head')}.checkVisibility()`), true);
  await fine('baker'); await js('history.back()'); await nap(400);
  await tap('.apane textarea'); await size(375, 340); await nap(800);
  assert.equal(await js(`${q('.ph-hello > svg')}.checkVisibility()`), false, 'the hat makes way for the keyboard'); await fine('opening-keyboard');
  assert.ok(await js(`${q('.apane .comp')}.getBoundingClientRect().bottom <= innerHeight`), 'the message box is in sight');
  await js(`(()=>{const t=${q('.apane textarea')};t.value='hello';t.dispatchEvent(new Event('input'))})()`);
  await tap('.apane [data-k="send"]');
  assert.deepEqual((await posted('send')).at(-1).id, 'bk');
  assert.equal(await js(`${q('.alog')}.checkVisibility()`), true, 'the talk, where the answer comes');
  await js('document.activeElement.blur()'); await size(375, 667); await nap(600);
  await js(ALL);
  assert.equal(await has('[data-chat="bk"]'), false);
  await js(PROJECTS); assert.equal(await has('[data-project="bkh"]'), false);

  assert.deepEqual((await js('[...fake.calls]')).filter((c) => !MAY.includes(c)), [], 'nothing the door would refuse');

  // ---- opened again while the desk is silent: the kept page and the kept list, marked old; and a new Bakery takes the old page away
  const root = new URL('/', URL_).href;
  await js("sessionStorage.setItem('fake.down', '1')"); await go(root); await wait('.ph-hello'); await js(way('[data-chat=done1]')); await js('history.back()'); await wait('.ph-hello');   // the menu has the kept chats
  assert.equal(await js("document.documentElement.classList.contains('phone-old')"), true, 'marked as old');
  assert.equal(await js("performance.getEntriesByType('navigation')[0].workerStart > 0"), true, 'the page came from the phone itself'); await fine('old');
  await js("fake.down = false; sessionStorage.removeItem('fake.down')"); for (let i = 0; i < 20 && await has('html.phone-old'); i++) await nap(500);
  assert.equal(await has('html.phone-old'), false, 'the mark goes with the first answer');
  await nap(1000);   // the list moves when the first answer comes
  await js(way('[data-chat=done1]')); await wait('.apane[data-thread="done1"]');
  await js("sessionStorage.setItem('fake.shell', 'newer'); fake.shell = 'newer'"); for (let i = 0; i < 40 && !String(await js('location.search')).includes('newer'); i++) await nap(500);
  assert.equal(await js('location.search'), '?shell=newer', 'another Bakery: the page is fetched anew'); await js("sessionStorage.removeItem('fake.shell')");
  await nap(1500); await wait('.apane[data-thread="done1"]'); await js('history.back()'); await wait('.ph-hello'); assert.equal(await has('.apane[data-thread="done1"]'), false, 'the chat was still open, and Back leads to the Baker');

  // ---- no chats
  await js(`sessionStorage.setItem('fake.none','1')`); await size(375, 667);
  await go(URL_); await js(ALL); await wait('.ph-none');
  assert.deepEqual(await texts('.ph-none'), ['No chats']); await fine('empty');
  console.log('PHONE OK');
};
