// Steps for browser.mjs: one phone, two real doors. The app comes from the mini; the MacBook is added with a code; the MacBook sleeps and comes back. The desks behind the doors are stand-ins, and so is Tailscale (a front
// with a certificate of its own that writes its headers). BROWSER_ARGS=--ignore-certificate-errors node desk/e2e/browser.mjs desk/e2e/phone-doors.mjs <folder> [port]; without that flag the service worker does not start.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createServer as createFront } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevServer } from '../../serve.ts';
import { png } from '../icon.ts';
import { phoneDoor } from '../phone-door.ts';
import { phonePush } from '../phone-push.ts';
import { ALL, PROJECTS, SETTINGS, way } from './phone-ways.mjs';

const free = async () => { const s = createServer(); const p = await new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port))); await new Promise((r) => s.close(r)); return p; };
const m = (id, title, online = true) => ({ id, title, kind: 'mini', online }), p = (id, machine, color) => ({ id, title: id.split('@')[0], path: `/w/${id}`, color, machine });
const a = (id, title, project, machine, more = {}) => ({ id, title, project, machine, cwd: `/w/${project}`, runtime: 'claude', model: 'opus', working: false, made: Date.now() - 3600000, asks: [], ...more });
const ask = (id, title) => ({ id, kind: 'command', title, command: 'npm publish' });

export default async ({ go, js, shot, nap, send, seen }) => {
  const dir = mkdtempSync(join(tmpdir(), 'phone-doors-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:mini.localhost,DNS:macbook.localhost', '-keyout', join(dir, 'k'), '-out', join(dir, 'c')], { stdio: 'ignore' });
  const cert = { key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) };
  async function machine(name, state) {
    const port = await free(), out = await free(), did = [], logs = [], host = `${name}.localhost`, x = { name, state, did, logs, url: `https://${host}:${out}/` };
    const files = createDevServer(join(import.meta.dirname, '../../client')), desk = createServer(async (q, r) => {
      if (!q.url.startsWith('/live/')) { files.emit('request', q, r); return; }
      let b = ''; for await (const c of q) b += c; const u = new URL(q.url, 'http://x'), act = u.pathname.slice(6), id = u.searchParams.get('id'); did.push([act, b ? JSON.parse(b) : u.search]);
      if (act === 'pic') { r.writeHead(200, { 'Content-Type': 'image/png' }); r.end(png(180)); return; }
      if (/^jobs?$/.test(act) && name === 'mini') { r.writeHead(404, { 'Content-Type': 'application/json' }); r.end('{"ok":false,"error":"Jobs are not on this machine"}'); return; }   // as the mini's desk does
      const mine = x.state.agents.find((g) => g.id === id);
      const role = { id: 'j1', title: 'Junior engineer', company: 'Acorn Works', state: 'ready', reason: '', deadline: null, next: 'Send it', nextDay: null, papers: [], score: 0, at: 1, history: [], ask: null };
      const say = act === 'jobs' ? (id ? role : { v: '1', zone: 'UTC', papers: [], jobs: [role] }) : act === 'state' ? x.state : act === 'chat' ? { v: `${mine?.working}`, epoch: 'e', cwd: '/w', working: !!mine?.working, asks: mine?.asks ?? [], mode: 'default', model: 'opus', effort: '', features: [], usage: null, hasOlder: false, entries: [{ at: 1, item: { type: 'user_message', messageId: 'u', text: `Said on ${name}` } }, { at: 2, item: { type: 'assistant_message', messageId: 'm', text: 'Done.' } }, { at: 3, item: { type: 'tool_call', callId: 'c', name: 'Bakery show', status: 'completed', detail: { type: 'plain_text', label: 'Picture' }, pics: [{ src: '/live/pic?key=k1', name: 'Shot' }] } }] }
        : act === 'kinds' ? [{ runtime: 'claude', label: `Claude on ${name}`, model: 'opus', models: ['opus'], names: {}, modes: ['default'], mode: 'default', efforts: {}, features: [] }] : act === 'can' ? { mic: false } : act === 'models' ? [] : act === 'git' ? { ok: true, data: JSON.parse(b).op === 'worktrees' ? [{ id: `${JSON.parse(b).id}-main`, title: 'main', path: `/w/${JSON.parse(b).id}`, branch: 'main', main: true }] : { branch: 'main', files: [] } } : act === 'start' ? { ok: true, data: { id: `new-${name}` } } : { ok: true };
      if (act === 'start') { const s = JSON.parse(b); x.state = { ...x.state, agents: [...x.state.agents, a(`new-${name}`, 'New one', s.project, 'laptop', { working: true })] }; }
      if (act === 'answer') x.state = { ...x.state, agents: x.state.agents.map((g) => (g.id === JSON.parse(b).id ? { ...g, asks: [], working: true } : g)) };
      r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(say));
    });
    await new Promise((r) => desk.listen(0, '127.0.0.1', r));
    const push = phonePush({ data: join(dir, name), state: async () => x.state, phones: () => x.door.phones(), fetch: async () => { throw new Error('nothing leaves'); } });
    x.door = phoneDoor({ data: join(dir, name), desk: desk.address().port, port, name: host, pass: () => ({}), log: (l) => logs.push(l), own: { push: push.own }, gone: push.gone });
    let front; x.wake = () => new Promise((r) => { front = createFront(cert, (q, r) => {
      const h = { ...q.headers, host: `${host}:${port}`, 'tailscale-user-login': 'owner@example.com' }; if (h.origin === `https://${host}:${out}`) h.origin = `https://${host}:${port}`;
      const to = request({ host: '127.0.0.1', port, path: q.url, method: q.method, headers: h }, (g) => { r.writeHead(g.statusCode, g.headers); g.pipe(r); }); to.on('error', () => r.destroy()); q.pipe(to);
    }).listen(out, '127.0.0.1', r); });
    x.sleep = () => { front.close(); front.closeAllConnections(); };
    x.end = () => { x.sleep(); x.door.stop(); desk.close(); desk.closeAllConnections(); };
    await x.wake(); return x;
  }
  const mini = await machine('mini', { self: 'srv_mini', pid: 1, baker: '', load: 0, machines: [m('laptop', 'Mac mini')], projects: [p('rye-toast', 'laptop', 'lcyan'), p('shop', 'laptop', 'yellow')], agents: [a('r1', 'Rank the results', 'rye-toast', 'laptop', { working: true }), a('r2', 'Weekly digest', 'shop', 'laptop')] });
  const mac = await machine('macbook', { self: 'srv_mac', pid: 2, baker: '', load: 0, machines: [m('laptop', 'MacBook'), m('srv_mini', 'Mac mini'), m('srv_rent', 'Server')], projects: [p('shop', 'laptop', 'yellow'), p('rye-toast@Mac mini', 'srv_mini', 'lcyan'), p('estate@Server', 'srv_rent', 'lgreen')],
    agents: [a('l1', 'Publish the package', 'shop', 'laptop', { working: true, asks: [ask('q1', 'Publish to npm?')] }), a('l2', 'Fix the till', 'shop', 'laptop', { working: true }), a('r1', 'Rank the results', 'rye-toast@Mac mini', 'srv_mini', { working: true }), a('s1', 'Backup check', 'estate@Server', 'srv_rent')] });
  const wait = async (what, f, ms = 12000) => { process.env.STEPS && console.log(what); for (let i = 0; i < ms / 100; i++) { if (await f()) return; await nap(100); } assert.fail(`waited for ${what}: ${await js('document.body.innerText.slice(0, 600)')} ${mini.logs} ${mac.logs}`); };
  const step = (s) => process.env.STEPS && console.log(new Date().toISOString().slice(17, 23), s);
  const has = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`), tap = async (sel) => { step(sel); await wait(sel, () => has(sel)); await js(`document.querySelector(${JSON.stringify(sel)}).click()`); await nap(300); };
  const texts = (sel) => js(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.textContent)`), rows = () => js(`[...document.querySelectorAll('[data-chat]')].map((e) => [e.dataset.chat, e.querySelector('small').textContent, e.classList.contains('away')]).sort()`);
  const type = (k, v) => js(`(()=>{const f=document.querySelector('[data-k="${k}"]');f.value=${JSON.stringify(v)};f.dispatchEvent(new Event('input'))})()`), last = (x, act) => x.did.filter((d) => d[0] === act).at(-1)?.[1];
  const idle = async () => { if ((await js(`document.querySelector('[data-k="idle"]')?.getAttribute('aria-expanded')`)) === 'false') await tap('[data-k="idle"]'); };
  try {
    await send('Security.setIgnoreCertificateErrors', { ignore: true }); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(navigator, 'standalone', { value: true }); globalThis.refused = []; document.addEventListener('securitypolicyviolation', (e) => refused.push(e.violatedDirective + ' ' + e.blockedURI));` });
    // ---- the mini alone
    const one = (await mini.door.act({ op: 'add' })).code; await go(mini.url); await js(`document.getElementById('code').value = '${one}'; document.querySelector('form button').click()`);
    await wait('the page', () => has('.ph-hd [data-k="menu"]')); await js(ALL); await idle(); await wait('the mini\'s chats', () => has('[data-chat="r1"]')); assert.deepEqual((await rows()).map((r) => r[0]), ['r1', 'r2'], 'also the idle one');
    await js(way('[data-k=jobs]')); await wait('that the mini has no jobs', async () => (await texts('.jb-none')).join() === 'Jobs are not on this machine');
    // ---- the MacBook is added: a wrong code first
    const code = (await mac.door.act({ op: 'add' })).code;
    await js(SETTINGS); await tap('[data-k="door"]'); await type('door-name', `macbook.localhost:${new URL(mac.url).port}`); await type('door-code', 'AAAAAAAA'); await shot('add'); await tap('[data-k="door-add"]');
    await wait('a wrong code, after the page came anew', () => js(`[...document.querySelectorAll('.ph-form .cerr')].some((e) => !e.hidden && e.textContent === 'Wrong or old code')`)); assert.deepEqual(mac.did, [], 'the MacBook was asked nothing yet');
    await type('door-name', `macbook.localhost:${new URL(mac.url).port}`); await type('door-code', code); await tap('[data-k="door-add"]');
    await wait('its line in Settings', () => has('[data-k="door-remove"]')); await js(PROJECTS); await wait('three machines', async () => (await texts('.ph-mq')).length === 3); assert.deepEqual(await texts('.ph-mq'), ['MacBook', 'Mac mini', 'Server'], 'the one that waits for the owner on top'); await shot('machines');
    assert.equal(await js('document.cookie'), ''); assert.deepEqual(await js('refused'), []);
    await js(ALL); await idle(); await nap(300); await shot('list');
    assert.deepEqual(await rows(), [['l1', 'shop · MacBook', false], ['l2', 'shop · MacBook', false], ['r1', 'rye-toast · Mac mini', false], ['r2', 'shop · Mac mini', false], ['s1', 'estate · Server', false]], 'one row for one chat');
    // ---- an answer, words and a picture go to the machine of the chat
    await js(`document.querySelector('[data-chat="l1"]').scrollIntoView()`); await tap('.ph-need .acard [data-decide="allow"]'); await wait('the answer', () => last(mac, 'answer')); assert.equal(last(mac, 'answer').ask, 'q1'); assert.equal(last(mini, 'answer'), undefined);
    await tap('[data-chat="s1"]'); await wait('the server\'s chat', async () => (await js(`document.querySelector('.alog')?.innerText`))?.includes('Said on macbook'));
    await js(`document.querySelector('.alog details, .alog [data-k="toggle"]')?.click()`); await wait('its picture', () => js(`[...document.querySelectorAll('.apane img')].some((i) => i.src.startsWith('blob:') && i.naturalWidth === 180)`)); await shot('chat');
    await js(`(()=>{const t=document.querySelector('.apane textarea');t.value='go on';t.dispatchEvent(new Event('input'))})()`); await tap('.apane [data-k="send"]'); await wait('the message', () => last(mac, 'send')); assert.deepEqual([last(mac, 'send').id, last(mac, 'send').text], ['s1', 'go on']);
    await tap('[data-k="back"]'); await tap('[data-chat="r1"]'); await wait('the mini\'s chat', async () => (await js(`document.querySelector('.alog')?.innerText`))?.includes('Said on mini')); assert.ok(!mac.did.some((d) => d[0] === 'chat' && String(d[1]).includes('id=r1')), 'the mini\'s chat is read from the mini');
    await tap('[data-k="back"]');
    // ---- a new agent in the MacBook's shop, not the mini's
    await js(PROJECTS); await tap('[data-project="macbook:shop"]'); await wait('its space', () => has('[data-space="macbook:shop-main"]')); await tap('[data-k="new"]'); await wait('its programs', async () => (await texts('[data-k="program"] option')).join() === 'Claude on macbook');
    await type('message', 'Look at it'); await tap('.ph-new [data-k="send"]'); await wait('the start', () => last(mac, 'start')); assert.equal(last(mac, 'start').project, 'shop'); assert.equal(last(mini, 'start'), undefined); await wait('its chat', () => has('.apane[data-thread="new-macbook"]'));
    await tap('[data-k="back"]'); await tap('[data-k="back"]');
    // ---- the job search is the MacBook's, also when the page comes from the mini
    await js(way('[data-k=jobs]')); await tap('[data-k="g-No date"]'); await tap('[data-k="j-j1"]'); await wait('the job', () => has('[data-f="notes"] textarea')); await js(`(()=>{const t=document.querySelector('[data-f="notes"] textarea');t.value='Kim';t.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await wait('the change', () => last(mac, 'job')); assert.deepEqual(last(mac, 'job').set, { notes: 'Kim' }); assert.equal(last(mini, 'job'), undefined); await tap('[data-k="back"]');
    // ---- the MacBook is told which machines ring elsewhere
    await wait('the quiet list', () => { try { return JSON.parse(readFileSync(join(dir, 'macbook', 'phone-push.json'), 'utf8')).skips; } catch { return false; } }); assert.deepEqual(Object.values(JSON.parse(readFileSync(join(dir, 'macbook', 'phone-push.json'), 'utf8')).skips), [['srv_mini']]);
    // ---- the MacBook sleeps: its chats stay, dim, and nothing waits for it
    mac.sleep(); await js(ALL); await idle();
    await wait('No answer since', async () => (await rows()).some((r) => /No answer since \d\d:\d\d/.test(r[1])), 30000);
    const gone = await rows(); assert.deepEqual(gone.filter((r) => r[2]).map((r) => r[0]), ['l1', 'l2', 'new-macbook', 's1']); assert.match(gone.find((r) => r[0] === 's1')[1], /Server · Not linked/); assert.equal(await has('.no-paseo'), false); await shot('away');
    mini.state = { ...mini.state, agents: mini.state.agents.map((g) => (g.id === 'r2' ? { ...g, asks: [ask('q2', 'Send the digest?')] } : g)) }; const t = Date.now(); await wait('the mini\'s question', () => has('.ph-need [data-chat="r2"]')); assert.ok(Date.now() - t < 6000, 'at the usual pace'); await shot('question');
    await tap('[data-chat="l2"]'); await js(`(()=>{const t=document.querySelector('.apane textarea');t.value='hello';t.dispatchEvent(new Event('input'))})()`); await tap('.apane [data-k="send"]'); await wait('why it did not go', async () => (await js('document.body.innerText')).match(/MacBook is (away|offline)/)); await js(`(()=>{const t=document.querySelector('.apane textarea');t.value='';t.dispatchEvent(new Event('input'))})()`); await shot('away-chat'); await tap('[data-k="back"]');
    await js(way('[data-k=jobs]')); await wait('why there are no jobs', async () => (await texts('.jb-none')).join() === 'MacBook is away'); await js(ALL);
    if (process.env.FAIL) assert.fail('on purpose');
    // opened anew while it sleeps: the kept page has the policy that lets it ask the MacBook, and the kept list has its chats
    await go(mini.url); assert.equal(await js(`performance.getEntriesByType('navigation')[0].workerStart > 0`), true, 'the kept page'); await js(ALL); await idle(); await wait('the kept chats', async () => (await rows()).some((r) => r[0] === 'l2' && r[2]));
    // ---- it comes back by itself
    await mac.wake(); await wait('back', async () => (await rows()).every((r) => !r[2]), 100000); assert.deepEqual(await js('refused'), []);
    // the mini is the one that is silent: its chats come by the MacBook
    mini.sleep(); await wait('the mini by the MacBook', () => js(`!document.querySelector('.no-paseo') && !!document.querySelector('[data-chat="r1"]') && !document.querySelector('[data-chat="r2"]')`), 40000); await mini.wake(); await wait('the mini itself, back for good', async () => (await has('[data-chat="r2"]')) && !(await texts('[data-chat="r2"] small'))[0].includes('Last seen'), 100000);
    // ---- taken out on the MacBook: said, and let in again; then removed here
    const [ph] = (await mac.door.act({ op: 'list' })).phones; await mac.door.act({ op: 'add' }); await mac.door.act({ op: 'remove', id: ph.id }); await js(SETTINGS); await wait('it says so', () => has('[data-k="door-again"]'), 20000); await shot('out'); await js(PROJECTS); await wait('its projects go', async () => (await texts('.ph-mq')).join() === 'Mac mini');
    const more = (await mac.door.act({ op: 'add' })).code; await js(SETTINGS); await tap('[data-k="door-again"]'); await type('door-name', `macbook.localhost:${new URL(mac.url).port}`); await type('door-code', more); await tap('[data-k="door-add"]'); await wait('in again', () => js(`!!document.querySelector('[data-k="door-remove"]') && !document.querySelector('[data-k="door-again"]')`)); await js(PROJECTS); await wait('its projects are back', async () => (await texts('.ph-mq')).length === 3);
    await js(SETTINGS); await tap('[data-k="door-remove"]'); await tap('[data-k="door-sure"]'); await nap(3000); await js(PROJECTS); await wait('one machine', async () => (await texts('.ph-mq')).length === 1); assert.equal(await js(`localStorage.getItem('bakery.doors.v1')`), '[]');
    const csp = await js(`fetch('/?shell=x').then((r) => r.headers.get('content-security-policy'))`); assert.match(csp, /connect-src 'self';/, 'and the page may not ask there any more');
    console.log('PHONE DOORS OK');
  } finally { mini.end(); mac.end(); rmSync(dir, { recursive: true, force: true }); }
};
