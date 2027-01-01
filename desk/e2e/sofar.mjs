// Steps for browser.mjs: how long it thinks and compacts, and the tokens its program told of, on the Mac's page and the phone's. node desk/e2e/browser.mjs desk/e2e/sofar.mjs <folder> [port]
// The chat is made up as Paseo gives one and shaped by the desk's own code (paseo-link.ts). DESK=<address> of any server of the page.
import assert from 'node:assert/strict';
import { chatView } from '../paseo-link.ts';
import { way } from './phone-ways.mjs';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  const real = globalThis.fetch, say = (v, status = 200) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } }));
  globalThis.fetch = (u, o) => {
    u = String(u); const c = JSON.parse(sessionStorage.getItem('chat') ?? 'null');
    if (u.startsWith('/live/state')) return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }],
      agents: [{ id: 'a1', title: 'Bake the bread', project: 'shop', machine: 'laptop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: !!c?.working, made: Date.now() - 600000, lead: '', subs: [], asks: [] }] });
    if (u.startsWith('/live/chat?')) return new URLSearchParams(u.split('?')[1]).get('v') === c.v ? say(null, 204) : say({ ...c, ...(c.since === undefined ? {} : { since: c.since + Date.now() - c.told }), subs: [], hasOlder: false });
    if (u === '/live/git') { const b = o?.body ? JSON.parse(o.body) : {}; return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'files' ? [] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null }); }
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    return u.startsWith('/live/') && u !== '/live/mac' ? say({ ok: true, data: [] }) : real(u, o);
  };
};
// ago: how many seconds ago the last piece of it came
const e = (seq, ago, type, more = {}) => ({ seqStart: seq, seqEnd: seq, turnId: 't1', timestamp: new Date(Date.now() - ago * 1000).toISOString(), item: { type, ...more } });
const tool = (callId, command) => ({ callId, name: 'Bash', status: 'completed', detail: { type: 'shell', command, output: 'fine' } });
const scene = (name) => {
  const l = [e(1, 160, 'user_message', { messageId: 'u1', text: 'Does the new oven keep its heat?' }), e(2, 148, 'reasoning', { text: 'First look at the log of the oven.' }), e(3, 146, 'tool_call', tool('c1', 'cat oven.log')), e(4, 145, 'assistant_message', { messageId: 'm1', text: 'It lost 4 degrees in an hour. I look at the door next.' })];
  l.push(e(5, 75, 'tool_call', tool('c2', 'cat door.log')), e(6, name === 'think' ? 1 : 49, 'reasoning', { text: 'The seal may be worn on one side. The loss is larger after each opening.' }));
  if (name !== 'think') l.push(e(7, 48, 'compaction', { status: 'loading' }));
  if (name === 'over') l.push(e(8, 2, 'compaction', { status: 'completed', preTokens: 285000, postTokens: 40000 }), e(9, 1, 'assistant_message', { messageId: 'm2', text: 'The seal is worn. It needs a new one.' }));
  const at = (s) => Date.now() - s * 1000;
  return { ...chatView({ epoch: 'e', agent: { id: 'a1', status: name === 'over' ? 'idle' : 'running', lastUsage: { inputTokens: 1, outputTokens: 1, contextWindowUsedTokens: name === 'over' ? 40000 : 285000, contextWindowMaxTokens: 1000000 } }, entries: l }, undefined, [], [], Infinity, [[at(149), 640], [at(2), 3140]]), v: name, told: Date.now() };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const until = async (cond) => { for (const end = Date.now() + 10000; !await js(cond); await nap(50)) if (Date.now() > end) assert.fail(`never: ${cond}\n${await js(`document.querySelector('.apane')?.innerText ?? document.body.innerText.slice(0, 500)`)}`); };
  const line = () => js(`document.querySelector('.apane .doing').textContent`), secs = (t) => { const m = /(?:(\d+)m )?(\d+)s/.exec(t); return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : NaN; };
  const put = async (name) => { await js(`sessionStorage.setItem('chat', ${JSON.stringify(JSON.stringify(scene(name)))})`); };
  for (const on of ['mac', 'phone']) {
    if (on === 'phone') { await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
    const open = async () => { await go(on === 'mac' ? URL_ : new URL('/phone.html', URL_).href); if (on === 'mac') { await until(`!!document.querySelector('[data-thread="a1"]')`); await click('[data-thread="a1"]'); } else if (!await js(`!!document.querySelector('.apane[data-thread="a1"]')`)) await js(way('[data-chat=a1]')); await until(`!!document.querySelector('.apane .doing .dn')?.textContent`); };
    if (on === 'mac') await go(URL_);   // the first page only gives the store its place
    await put('think'); await open();
    const a = await line(); assert.match(a, /^◐Thinking1m \d+s · ~3\.1k tokens$/, on); await nap(2100); const b = await line(); assert.ok(secs(b) - secs(a) >= 2 && secs(b) - secs(a) <= 3, `it counts: ${a}, ${b}`);
    assert.match(await js(`document.querySelector('.apane .think .thinkhd').textContent`), /Thinking 12s · ~640 tokens/, 'the finished one keeps its time');
    await shot(`sofar-think-${on}`);
    await open(); const c = await line(); assert.ok(secs(c) >= secs(b) && secs(c) <= secs(b) + 12, `closed and opened again it goes on: ${b}, ${c}`);
    await put('compact'); await until(`/Compacting/.test(document.querySelector('.apane .doing').textContent)`); await until(`/\\d+s/.test(document.querySelector('.apane .doing .dn').textContent)`);
    assert.match(await line(), /^◐Compacting(48|49|5\d)s · 285k tokens$/); await shot(`sofar-compact-${on}`);
    await put('over'); await until(`!!document.querySelector('.apane [data-k=compacted]')`);
    assert.equal(await js(`document.querySelector('.apane [data-k=compacted]').textContent`), 'Compacted285k to 40k tokens · 46s'); assert.equal(await line(), '');
    await shot(`sofar-over-${on}`);
  }
  console.log('SOFAR OK');
};
