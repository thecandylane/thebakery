// Steps for browser.mjs: long chats on the phone page, against three made-up machines that answer as a phone door does (its list of what is passed on, gzip, patches of the board, pages of a chat).
// node desk/e2e/browser.mjs desk/e2e/phone-long.mjs <folder> [port]. DESK=<address> of any server of the page (phone.mjs).
// PHONE_LAG=1 measures instead of checking: a CPU 6 times slower, 150 ms, 1.6 Mbit/s. RUNS=5 repeats it.
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { gzipSync } from 'node:zlib';
import { boardPatch } from '../../client/phone-state.ts';
import { GETS } from '../phone-door.ts';
import { ALL } from './phone-ways.mjs';

const page = new URL(process.env.DESK || 'http://127.0.0.1:47913/'), LAG = !!process.env.PHONE_LAG, min = 60000, now = Date.now();
// Words nobody said, as hard to pack as real ones.
const word = (n) => { let x = Math.imul(n + 1, 2654435761) >>> 0, w = ''; for (let l = 2 + (x % 8); l > 0; l--) { x = Math.imul(x ^ (x >>> 13), 1597334677) >>> 0; w += 'etaoinshrdlucmfwypvbgkqjxz'[Math.min(x % 26, (x >>> 8) % 26)]; } return w; };
const say = (seed, n) => Array.from({ length: n }, (_, i) => word(Math.floor((Math.imul(seed * 31 + i, 48271) >>> 0) % 4000))).join(' ');
// One turn: the owner's words, then steps, then an answer.
const step = (at) => at % 5 === 0 ? { type: 'reasoning', messageId: `r${at}`, text: say(at, 60) }
  : at % 5 === 1 ? { type: 'tool_call', callId: `c${at}`, name: 'Edit', status: 'completed', detail: { type: 'edit', filePath: `/work/shop/src/part-${at}.ts`, unifiedDiff: `@@ -1,3 +1,4 @@\n const a = 1;\n-${say(at, 8)}\n+${say(at + 1, 8)}\n+${say(at + 2, 8)}` } }
  : { type: 'tool_call', callId: `c${at}`, name: 'Bash', status: 'completed', detail: { type: 'shell', command: `npm test -- part-${at}`, output: Array.from({ length: 30 }, (_, i) => `ok ${i} ${say(at + i, 9)}`).join('\n') } };
const answer = (at) => ({ type: 'assistant_message', messageId: `m${at}`, text: `**Done ${at}.** ${say(at, 50)}\n\n- ${say(at + 1, 12)}\n- ${say(at + 2, 12)}\n\n\`\`\`ts\nconst part = ${at}; // ${say(at, 6)}\nexport function bake(tray: number) { return tray * part; }\n\`\`\`\n\n| Part | Result |\n|---|---|\n| ${at} | ${say(at, 5)} |` });
const chatOf = (turns, steps, tail = 0) => {
  const l = []; let at = 0; const put = (item) => l.push({ at: ++at, item });
  for (let t = 0; t < turns; t++) { put({ type: 'user_message', messageId: `u${at}`, text: `Question ${t + 1}: ${say(t, 12)}` }); for (let s = 0; s < steps; s++) put(step(at + 1)); put(answer(at + 1)); }
  if (tail) { put({ type: 'user_message', messageId: 'last', text: 'The last question' }); put({ type: 'assistant_message', messageId: 'lastsaid', text: 'The last words before the steps.' }); for (let s = 0; s < tail; s++) put(step(at + 1)); }
  return l;
};

const KINDS = ['shop', 'radar', 'estate'];
export const chats = { tools: { entries: chatOf(12, 6, 70), working: true }, short: { entries: chatOf(1, 2) }, long: { entries: chatOf(90, 14) }, live: { entries: chatOf(40, 14), working: true }, mid: { entries: chatOf(14, 14) } };
let beat = 0;
// The board of one machine: 60 chats, a few of which work and change at every read.
const board = (m) => ({
  pid: 1, self: `id-${m}`, baker: '', load: 0, sidebar: { home: {}, touched: {} }, machines: [{ id: 'local', title: `Machine ${m}`, kind: 'laptop', online: true }],
  projects: Array.from({ length: 6 }, (_, i) => ({ id: `${KINDS[i % 3]}-${m}-${i}`, title: `${KINDS[i % 3]} ${m}${i}`, path: `/work/${m}/${i}`, color: 'yellow', machine: 'local' })),
  agents: [...(m === 0 ? Object.keys(chats) : []), ...Array.from({ length: 60 }, (_, i) => `a${m}-${i}`)].map((id, i) => ({
    id, title: chats[id] ? `Chat ${id}` : `Made-up chat ${i} of ${m}`, project: `${KINDS[i % 6 % 3]}-${m}-${i % 6}`, machine: 'local', cwd: `/work/${m}/${i % 6}`, runtime: 'claude', model: 'opus', made: now - (200 + i) * min, asks: [],
    working: chats[id] ? !!chats[id].working : i % 12 === 0, ...(!chats[id] && i % 12 === 0 ? { wrote: `beat ${beat}`, subs: [{ id: `s${i}`, kind: 'agent', title: 'helper', note: `step ${beat}`, state: 'running', at: now, end: 0 }] } : {}),
  })),
});
export const sent = { chat: 0, state: 0, chats: 0, states: 0 };
let doorKnows = true;   // false: a door from before it passed on the pages of a chat
const live = (m) => {
  const had = new Map();
  return createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), act = u.pathname.slice(6), far = !!req.headers.origin && !req.headers.origin.endsWith(`:${req.socket.localPort}`);
    if (far) { res.setHeader('Access-Control-Allow-Origin', req.headers.origin); if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'authorization, content-type, x-open', 'Access-Control-Max-Age': '600' }).end(); return; } }
    if (!u.pathname.startsWith('/live/')) { req.pipe(request({ host: page.hostname, port: page.port, method: req.method, path: req.url, headers: { ...req.headers, host: page.host } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); })); return; }
    const end = (v, kind) => { const b = gzipSync(JSON.stringify(v)); if (kind) { sent[kind] += b.length; sent[`${kind}s`]++; } res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'Cache-Control': 'no-store' }).end(b); }, same = () => res.writeHead(204).end();
    if (act === 'state') {
      beat++; const data = board(m), v = String(beat), old = had.get(u.searchParams.get('v')); had.clear(); had.set(v, data);
      return end(old ? { patch: boardPatch(old, data), v } : { ...data, v }, 'state');
    }
    if (act === 'chat') {
      const q = new URLSearchParams([...u.searchParams].filter(([k]) => GETS.chat.includes(k) && (doorKnows || !['before', 'epoch'].includes(k)))), c = chats[q.get('id')] ?? chats.short, before = Number(q.get('before')) || 0, n = Math.max(30, Math.min(3000, Number(q.get('n')) || 30));
      if (before) { const l = c.entries.filter((e) => e.at < before), most = q.has('n') ? 60 : 200; return end({ epoch: 'e', cwd: '/work/shop', entries: l.slice(-most), hasOlder: l.length > most }, 'chat'); }
      const v = `${c.entries.length}|${c.v ?? 0}|${n}|${c.working}`; if (q.get('v') === v) return same();
      return end({ v, epoch: 'e', cwd: '/work/shop', working: !!c.working, asks: [], mode: 'ask', model: 'opus', effort: '', features: [], usage: { ctx: 90000 + c.entries.length, max: 200000 }, entries: c.entries.slice(-n), hasOlder: c.entries.length > n, subs: [], ...(c.more ?? {}) }, 'chat');
    }
    return end(act === 'kinds' ? [{ runtime: 'claude', label: 'Claude', modes: ['ask'], models: ['opus'], names: {}, efforts: {} }] : act === 'can' ? { mic: false } : { ok: true, data: act === 'push' ? { key: '', on: false } : [] });
  });
};

export async function open({ send, js, nap }) {
  const servers = [0, 1, 2].map(live); await Promise.all(servers.map((s) => new Promise((r) => { s.listen(0, '127.0.0.1', r); })));
  const at = servers.map((s) => `http://127.0.0.1:${s.address().port}`);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('bakery.doors.v1', ${JSON.stringify(JSON.stringify([1, 2].map((m) => ({ tag: `m${m}`, origin: at[m], key: 'made-up', title: `Machine ${m}` }))))});` });
  const until = async (what, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await nap(50)) if (await js(what)) return; assert.fail(`never: ${what}`); };
  return { url: `${at[0]}/phone.html`, until, stop: () => { for (const s of servers) { s.close(); s.closeAllConnections(); } } };
}
// Words a person can read in the part of the chat that is on the screen.
export const READ = `(() => { const l = document.querySelector('.alog'); if (!l) return false; const b = l.getBoundingClientRect(); return [...l.querySelectorAll('.it.you, .it .md')].some((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.bottom > b.top && r.top < b.bottom && e.textContent.trim() && e.checkVisibility(); }); })()`;
const tap = (id) => `document.querySelector('[data-chat="${id}"]').click()`;

async function measure(o, it) {
  const { send, js, nap } = o, { url, until } = it, out = {}, cost = async () => { const l = (await send('Performance.getMetrics')).metrics; return Object.fromEntries(l.map((m) => [m.name, m.value])); };
  // The work of the page's one thread over a time, in ms for each second.
  const over = async (ms, during = () => nap(ms)) => { const a = await cost(), t = Date.now(), b0 = { ...sent }; await js('lag.long = 0'); await during(); const b = await cost(), s = (Date.now() - t) / 1000; return { work: Math.round((b.TaskDuration - a.TaskDuration) * 1000 / s), long: Math.round(await js('lag.long')), kB: +((sent.chat + sent.state - b0.chat - b0.state) / 1000 / s).toFixed(1) }; };
  await send('Network.enable'); await send('Performance.enable');
  await send('Network.clearBrowserCache'); await send('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'all' });
  await send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 });
  await send('Emulation.setCPUThrottlingRate', { rate: 6 });
  Object.assign(chats.live, { entries: chatOf(40, 14), v: 0 });
  await o.go(url); await js(ALL); await until(`!!document.querySelector('.ph-row')`); await nap(4000);
  out.open = Math.round(await js('lag.list'));
  out.list = await over(8000);
  // A long chat, from the press to words that can be read.
  const press = async (id) => { await js(`lag.read = 0; lag.press = performance.now(); ${tap(id)}`); await until(`lag.read > 0`, 20000).catch(() => {}); return Math.round(await js('lag.read ? lag.read - lag.press : -1')); };
  out.chat = await press('long'); await nap(2000);
  // Older messages, ten times.
  const older = [];
  for (let i = 0; i < 10; i++) {
    // from the move up to the rows being there: the page may ask by itself, or at the press
    const t = await js(`(async () => { const l = document.querySelector('.alog'), t = performance.now(), had = l.scrollHeight; l.scrollTop = 0; document.querySelector('.ph-older')?.click(); while (l.scrollHeight <= had + 60 && performance.now() - t < 9000) await new Promise((r) => requestAnimationFrame(r)); return performance.now() - t; })()`);
    older.push(Math.round(t)); await nap(700);
  }
  out.older = older; out.rows = await js(`document.querySelectorAll('.alog .it').length`);
  await js('history.back()'); await until(`!!document.querySelector('.ph-row')`); await nap(1000);
  // A chat that is being written, after ten pages back: each second the last message grows.
  await press('live'); await nap(1500);
  for (let i = 0; i < 10; i++) { await js(`document.querySelector('.alog').scrollTop = 300; document.querySelector('.ph-older')?.click()`); await nap(1800); }
  await js(`document.querySelector('.alog').scrollTop = 1e9`); await nap(500);
  const c = chats.live, at = c.entries.at(-1).at + 1; c.entries.push({ at, item: { type: 'assistant_message', messageId: 'grow', text: 'Now ' } });
  const grow = setInterval(() => { const e = c.entries.at(-1); c.entries[c.entries.length - 1] = { at: e.at, item: { ...e.item, text: `${e.item.text} ${say(c.v, 14)}.` } }; c.v++; }, 300);
  out.written = await over(8000);
  // Typing meanwhile: from the key to the next picture.
  await js(`document.querySelector('.ph-box textarea').focus(); lag.keys = []; document.querySelector('.ph-box textarea').addEventListener('input', (e) => { const t = e.timeStamp; requestAnimationFrame(() => { const m = new MessageChannel(); m.port1.onmessage = () => lag.keys.push(performance.now() - t); m.port2.postMessage(0); }); })`);
  for (let i = 0; i < 40; i++) { await send('Input.dispatchKeyEvent', { type: 'char', text: 'abcde '[i % 6] }); await nap(100); }
  await nap(500); const keys = (await js('lag.keys')).sort((a, b) => a - b); out.typing = { mid: Math.round(keys[keys.length >> 1]), worst: Math.round(keys.at(-1)) };
  // Scrolling meanwhile: the time between two pictures.
  await js(`(() => { document.activeElement.blur(); lag.frames = []; let t = performance.now(); lag.on = true; const f = (n) => { lag.frames.push(n - t); t = n; if (lag.on) requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);
  for (let i = 0; i < 4; i++) await send('Input.synthesizeScrollGesture', { x: 195, y: 400, yDistance: i % 2 ? -1500 : 1500, speed: 1500, gestureSourceType: 'touch' });
  await js('lag.on = false'); clearInterval(grow);
  const fr = (await js('lag.frames')).slice(1); out.scroll = { late: fr.filter((x) => x > 50).length, worst: Math.round(Math.max(...fr)) };
  await js('history.back()'); await nap(500);
  return out;
}

export default async (o) => {
  const it = await open(o), { js, shot, nap, send } = o, { url, until } = it;
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `globalThis.lag = { long: 0, list: 0, read: 0, press: 0 }; new PerformanceObserver((l) => { for (const e of l.getEntries()) lag.long = Math.max(lag.long, e.duration); }).observe({ type: 'longtask', buffered: true }); new MutationObserver(() => { if (!lag.list && document.querySelector('.ph-row')) lag.list = performance.now(); if (lag.press && !lag.read && ${READ}) lag.read = performance.now(); }).observe(document, { subtree: true, childList: true });` });
  try {
    if (LAG) { for (let i = 0; i < Number(process.env.RUNS || 1); i++) console.log('LAG', JSON.stringify(await measure(o, it))); return; }
    // A chat whose last seventy entries are steps shows words by itself.
    await o.go(url); await js(ALL); await until(`!!document.querySelector('[data-chat=tools]')`); await js(tap('tools')); await nap(4000); await shot('phone-tools');
    assert.ok(await js(READ), `words are there without a press: ${await js(`document.querySelector('.alog').innerText.slice(0, 300)`)}`);
    assert.ok(await js(`document.querySelector('.alog').scrollHeight > document.querySelector('.alog').clientHeight`), 'and there is something to scroll');
    // Up to the first message: each of the owner's words once, in order, and what is read stays where it is. The same at a door that knows no pages.
    for (const old of [false, true]) {
      doorKnows = !old; await js('history.back()'); await until(`!!document.querySelector('[data-chat=mid]')`); await js(tap('mid')); await until(READ); await nap(500);
      const got = await js(`(async () => {
        const l = document.querySelector('.alog'), nap = (ms) => new Promise((r) => setTimeout(r, ms)); let jump = 0;
        for (let i = 0; i < 60; i++) {
          l.scrollTop = Math.max(0, l.scrollTop - 500); await nap(20);
          const b = l.getBoundingClientRect(), e = [...l.querySelectorAll('.it.you, .it .md')].find((x) => x.getBoundingClientRect().top >= b.top), y = e?.getBoundingClientRect().top;
          await nap(120); if (e?.isConnected && l.scrollTop > 0) jump = Math.max(jump, Math.abs(e.getBoundingClientRect().top - y));
          if (l.scrollTop === 0 && !document.querySelector('.ph-older')) break;
        }
        return { jump, said: [...l.querySelectorAll('.it.you')].map((x) => Number(/Question (\\d+)/.exec(x.textContent)?.[1])) };
      })()`);
      assert.deepEqual(got.said, Array.from({ length: 14 }, (_, i) => i + 1), old ? 'an old door' : 'by pages'); assert.ok(got.jump <= 2, `the place is kept: ${got.jump} px`);
    }
    console.log('PHONE LONG OK');
  } finally { it.stop(); }
};
