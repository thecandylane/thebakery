// Steps for browser.mjs: the chats without a project in the sidebar, and a new one that its first message starts. The desk's answers are made up in the page; its files come from a server of this step's own. node desk/e2e/browser.mjs desk/e2e/recents.mjs <folder> [port]
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// more: chats of a trial's own; board: what else the state says. Both go into the page as JSON.
export const inPage = (more = [], board = {}) => {
  const real = globalThis.fetch, t0 = Date.now(), say = async (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } });
  const pr = (id, title, color, machine = 'laptop') => ({ id, title, path: `/work/${title}`, color, machine });
  const projects = [pr('home', 'home', 'yellow'), pr('shop', 'shop', 'green'), pr('maps', 'maps', 'cyan', 'srv')], touched = {};
  const ag = (id, project, title, min, o = {}) => { touched[id] = t0 - min * 60000; return { id, title, project, cwd: `/work/${project}`, runtime: 'claude', model: 'm', working: false, made: t0 - (min + 60) * 60000, lead: '', subs: [], asks: [], ...o }; };
  const agents = [ag('bk', 'home', 'Baker', 3), ag('r1', 'home', 'Broken footer link', 4, { working: true }), ag('r2', 'home', 'What happened today?', 61), ag('r3', 'home', 'Train to Basel', 300), ag('r4', 'home', 'A name for the shop', 1500), ag('r5', 'home', 'Birthday cake for twelve', 2900), ag('r6', 'home', 'Which printer?', 4400), ag('r7', 'home', 'Tax letter', 9000, { asks: [{ id: 'q1', kind: 'command', title: 'Bash', command: 'ls' }] }),
    ag('s1', 'shop', 'Release the cart', 41, { working: true }), ag('s2', 'shop', 'Site and photos', 42), ag('m1', 'maps', 'Tiles for the north', 130), ...more.map((a) => ag(...a))];
  globalThis.__posts = []; globalThis.__old = false; globalThis.__no = false;
  const said = {};
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.body ? JSON.parse(o.body) : {}; if (o?.body) __posts.push([u.slice(6), b]);
    if (u.startsWith('/live/state')) return say({ pid: 1, baker: 'bk', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'MacBook', kind: 'laptop', online: true }, { id: 'srv', title: 'Server', kind: 'server', online: true }], projects, agents: [...agents], sidebar: { home: { shop: 'shop', maps: 'maps' }, touched: { ...touched } }, ...board });
    if (u === '/live/baker') { if (__no) return say({ ok: false, error: 'Claude is not signed in' }); if (__old) return say({ ok: true, data: { id: 'bk' } }); agents.push(ag('n1', 'home', b.text.slice(0, 40), 0, { working: true, made: Date.now() })); said.n1 = b.text; return say({ ok: true, data: { id: 'n1' } }); }
    if (u.startsWith('/live/chat?')) { const a = agents.find((x) => x.id === new URLSearchParams(u.split('?')[1]).get('id')); return say({ v: a.id, epoch: 'e', cwd: a.cwd, working: a.working, asks: a.asks, mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: said[a.id] ? { type: 'user_message', text: said[a.id] } : { type: 'assistant_message', text: `This is ${a.title}.` } }], queue: { held: false, list: [] }, subs: a.subs, usage: null }); }
    if (u === '/live/git') return say({ ok: true, data: b.op === 'worktrees' ? [{ id: `${b.id}-main`, title: 'main', path: `/work/${b.id}`, branch: 'main', main: true }] : b.op === 'files' || b.op === 'dir' ? [] : b.op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : null });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/answer') { const a = agents.find((x) => x.id === b.id); if (__no) return say({ ok: false, error: 'It is answered already' }); a.asks = []; a.working = true; return say({ ok: true }); }
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    return u.startsWith('/live/') && u !== '/live/mac' ? say({ ok: true, data: [] }) : real(u, o);
  };
};

// A server of the trial's own for the page's files, on a folder that goes with it.
export async function served(run) {
  const dir = mkdtempSync(join(tmpdir(), 'recents-')); Object.assign(process.env, { DESK_FILES: join(dir, 'd'), PASEO_HOME: join(dir, 'p') });
  const { server } = await import('../server.ts'), web = createServer((q, r) => server.emit('request', q, r)); await new Promise((r) => web.listen(0, '127.0.0.1', r));
  try { await run(`http://127.0.0.1:${web.address().port}/`); } finally { web.closeAllConnections(); web.close(); rmSync(dir, { recursive: true, force: true }); }
}

export default async ({ go, js, shot, click, key, nap, send }) => {
  await served(async (URL_) => {
    const side = (name) => shot(name, { x: 0, y: 0, width: 300, height: 1080 });
    const until = async (what) => { for (let i = 0; i < 40; i++) { if (await js(`!!(${what})`)) return; await nap(150); } assert.fail(`never: ${what}`); };
    const names = () => js(`[...document.querySelectorAll('.rc-list .nm')].map((e) => e.textContent)`), type = async (text) => { await send('Input.insertText', { text }); await nap(150); }, box = '.apane.fresh textarea';
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
    await go(URL_); await until(`document.querySelector('.rc-list [data-thread]')`);
    const five = ['Broken footer link', 'What happened today?', 'Train to Basel', 'A name for the shop', 'Birthday cake for twelve', 'Tax letter'];
    assert.deepEqual(await names(), [...five, 'All chats without a project'], 'five, and the older one that needs the owner'); await side('recents-side'); await shot('recents-desk');
    assert.ok(await js(`(() => { const y = (s) => document.querySelector(s).getBoundingClientRect().top; return y('.bk-row') < y('.rc-pane') && y('.rc-pane') < y('[data-k="grp-project"]') && y('[data-k="grp-project"]') < y('.ag-list'); })()`), 'the Baker, Recents, the switch, the projects');
    assert.equal(await js(`document.querySelectorAll('.ag-list [data-thread^="r"], .ag-list [data-thread="bk"], .ag-list [data-project="home"]').length`), 0, 'none of them among the projects');
    await click('[data-k="fd-recents"]'); assert.deepEqual(await names(), ['Broken footer link', 'What happened today?', 'Train to Basel', 'A name for the shop', 'Birthday cake for twelve', 'Which printer?', 'Tax letter', 'Show less']); await side('recents-all'); await click('[data-k="fd-recents"]');
    // a new one
    await click('[data-k="talk"]'); await until(`document.querySelector('${box}')`); assert.equal(await js(`document.activeElement === document.querySelector('${box}')`), true, 'ready to type'); assert.ok(await js(`document.querySelector('.apane.fresh [data-k="send"]').disabled`)); await shot('recents-new');
    assert.equal(await js(`__posts.filter((p) => p[0] === 'baker').length`), 0, 'nothing starts before the first message');
    await click('[data-k="talk"]'); assert.equal(await js(`document.querySelectorAll('.apane.fresh').length`), 1, 'one is enough');
    await click(box); await type('Which oven for rye bread?'); await js('__no = true'); await key('Enter', 13); await until(`!document.querySelector('.apane.fresh .cerr').hidden`);
    assert.deepEqual(await js(`[document.querySelector('.apane.fresh .cerr').textContent, document.querySelector('${box}').value]`), ['Claude is not signed in', 'Which oven for rye bread?'], 'the reason, and the words stay'); await shot('recents-failed');
    await js('__no = false; __old = true'); await key('Enter', 13); await until(`document.querySelector('.apane.fresh .cerr').textContent === 'It did not start'`);
    await js('__old = false; __posts.length = 0'); await key('Enter', 13); await until(`document.querySelector('.rc-list [data-thread="n1"].cur')`); await nap(600);
    assert.deepEqual(await js(`__posts.filter((p) => p[0] === 'baker').map((p) => p[1])`), [{ new: true, text: 'Which oven for rye bread?' }]);
    assert.equal(await js(`document.querySelectorAll('.apane.fresh').length`), 0); assert.equal((await names())[0], 'Which oven for rye bread?'); await shot('recents-started');
    await click('[data-k="talk"]'); await until(`document.querySelector('${box}')`); assert.equal(await js(`document.querySelector('${box}').value`), '', 'and the next one is empty');
    await click('[data-k="fold"]'); await nap(500); await shot('recents-rail', { x: 0, y: 0, width: 120, height: 1080 });
    console.log('RECENTS OK');
  });
};
