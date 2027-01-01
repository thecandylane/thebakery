// "Lives on" in the Baker's own menu, against a made-up desk: the machine beside it, the list with the present one marked, one that is away, a refusal, the move and the pane that follows it, and the way out when its machine is gone and there is no chat to show.
// node desk/e2e/browser.mjs desk/e2e/baker-lives.mjs <folder> [port]. It serves the page itself, on DESK_AT.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createDevServer } from '../../serve.ts';
const AT = Number(process.env.DESK_AT) || 48640, URL_ = `http://127.0.0.1:${AT}/`;

const inPage = () => {
  const say = (v, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => v, text: async () => JSON.stringify(v) }), t0 = Date.now();
  const names = { laptop: 'Desk', shed: 'Shed', attic: 'Attic' }, f = globalThis.fake = { home: 'shed', id: 'b1', off: [], lost: false, moving: false, no: '', posts: [], ids: { b1: 'shed' } };
  const agent = (id, machine, project, title) => ({ id, title, project, cwd: `/${machine}/${project}`, machine, runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] });
  const chat = (id) => ({ v: `${id}-${f.moving}`, epoch: 'e', cwd: '/x', working: false, asks: [], mode: 'default', model: 'm', effort: 'high', features: [], usage: { in: 1, out: 1, ctx: 20, max: 100 }, price: null, goon: id === f.id && f.moving ? { on: true, said: `Writes its handover for ${names[f.moving]}` } : null, queue: { held: false, list: [] }, subs: [],
    entries: [{ at: 1, item: { type: 'user_message', text: 'What is on today?' } }, { at: 2, item: { type: 'assistant_message', text: `Two loaves are in the oven. I am ${id}.` } }] });
  const projects = [['shop', 'laptop'], ['oven', 'shed'], ['Baker', 'laptop'], ['Baker@Shed', 'shed']].map(([id, machine]) => ({ id, title: id.split('@')[0], path: `/${machine}/${id}`, color: 'yellow', machine }));
  globalThis.EventSource = class { constructor() { setTimeout(() => this.onopen?.(), 0); } close() {} addEventListener() {} };
  globalThis.fetch = (u, o) => {
    u = String(u); const b = o?.method === 'POST' && typeof o.body === 'string' ? JSON.parse(o.body) : null;
    if (u === '/live/baker' && b) {
      f.posts.push(b); const away = f.off.includes(f.home);
      if (b.homes) return say({ ok: true, data: { home: f.home, list: Object.entries(names).map(([id, title]) => ({ id, title, ...(f.off.includes(id) ? { no: 'away' } : away && id !== 'laptop' ? { no: 'the Baker\'s machine is away' } : {}) })) } });
      if (b.anew) { Object.assign(f, { home: 'laptop', id: 'b3', lost: false }); f.ids.b3 = 'laptop'; return say({ ok: true, data: { home: '', id: 'b3' } }); }
      if (b.home) { if (f.no) return say({ ok: false, error: f.no }); if (away) return say({ ok: true, data: { home: f.home, gone: true } }); f.moving = b.home; return say({ ok: true, data: { home: f.home, moving: true } }); }
      return f.lost ? say({ ok: false, error: 'Shed is away, and the Baker lives there' }) : say({ ok: true, data: { id: f.id } });
    }
    if (b) return say({ ok: true, data: {} });
    if (u === '/live/state') return say({ pid: 1, baker: f.id, bakers: [...Object.keys(f.ids), 'left'], tickets: false, load: 8, machines: Object.entries(names).map(([id, title]) => ({ id, title, kind: id === 'laptop' ? 'laptop' : 'server', online: !f.off.includes(id) })), projects, agents: [agent('lead', 'laptop', 'shop', 'Fix the till'), ...(f.lost ? [] : Object.entries(f.ids).map(([id, m]) => agent(id, m, m === 'laptop' ? 'Baker' : 'Baker@Shed', id === f.id ? 'Baker' : `Baker (moved to ${names[f.home]})`))), agent('left', 'shed', 'Baker@Shed', 'What is for lunch?')] });
    if (u.startsWith('/live/chat?')) return say(chat(new URL(u, 'http://x').searchParams.get('id')));
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'Opus', default: 'Default' }, efforts: { m: { list: [['high', 'High']], now: 'high' } } }]);
    if (u.startsWith('/live/')) return say({ ok: true, data: [] });
    return say({}, 404);
  };
};

export default async (io) => {
  const page = createDevServer(fileURLToPath(new URL('../../client', import.meta.url))); await new Promise((r) => page.listen(AT, '127.0.0.1', r));
  try { await steps(io); } finally { page.close(); page.closeAllConnections(); }
};
async function steps({ go, js, shot, click, nap, send }) {
  let seen = 0;
  const until = async (what, f) => { for (let i = 0; i < 60; i++) { if (await js(f)) return; await nap(150); } await shot('failed'); assert.fail(`${what}: ${await js('document.querySelector(".k-menu")?.textContent ?? document.querySelector(".bkp")?.textContent')}`); };
  const MENU = '.bkp-head [data-k="menu"]', rows = () => js('[...document.querySelectorAll(".k-menu .k-mi")].map((b) => [b.querySelector(".k-lb").textContent, b.querySelector(".k-nt")?.textContent ?? "", b.getAttribute("aria-checked"), b.disabled])');
  const list = async () => { await js('document.querySelector(".k-menu")?.remove()'); if (await js(`document.querySelector('${MENU}').getAttribute('aria-expanded')`) === 'true') await click(MENU); await click(MENU); await until('the row', '!!document.querySelector(\'.k-menu [data-k="m-lives"]\')'); if (!seen++) { await nap(200); await shot('baker-lives-on-row'); } const row = (await rows()).find((r) => r[0] === 'Lives on'); await click('.k-menu [data-k="m-lives"]'); await until('the list', '!!document.querySelector(\'.k-menu [data-k="m-home-shed"]\')'); return row; };
  const pane = (id) => until(`the pane of ${id}`, `!!document.querySelector('.bkp .apane[data-thread="${id}"]') && document.querySelectorAll('.bkp .apane').length === 1`), posts = () => js('fake.posts.filter((p) => p.home)'), press = (id) => click(`.k-menu [data-k="m-home-${id}"]`);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('bakery.settings.v1', JSON.stringify({ win: 'glass', text: 'plain', sound: false, side: { w: 264 } })); localStorage.setItem('bakery.layout.v1', JSON.stringify({ wins: Object.fromEntries(['mac', 'jobs', 'needs', 'space', 'today', 'mods', 'sonar', 'bomb', 'machines', 'terminal', 'notepad', 'map'].map((w) => [w, { x: 300, y: 60, w: 600, h: 500, state: 'closed' }])) })); (${inPage})()` });
  const SEEN = '!!document.querySelector(".bkp-head")?.checkVisibility()', open = async () => { await go(URL_); if (!await js(SEEN)) await click('.side [data-k="baker"]'); await until('the Baker', SEEN); };
  await open(); await pane('b1');

  assert.deepEqual(await list(), ['Lives on', 'Shed', null, false]); assert.deepEqual(await rows(), [['Desk', '', 'false', false], ['Shed', '', 'true', false], ['Attic', '', 'false', false]]); await nap(300); await shot('baker-lives-on'); console.log('the list');
  await js('fake.off = ["attic"]'); await list(); assert.deepEqual((await rows())[2], ['Attic', 'away', 'false', true]); await nap(300); await shot('baker-lives-on-away'); console.log('one is away');
  await js('fake.no = "It works. Press again after this turn"'); await press('laptop'); await until('the refusal', '/after this turn/.test(document.querySelector(".k-menu [role=status]")?.textContent)'); assert.equal((await rows())[0][3], false); await shot('baker-lives-on-refused'); console.log('a refusal');

  await js('fake.no = ""'); await list(); await press('laptop'); await until('it closes', '!document.querySelector(".k-menu") || [...document.querySelectorAll(".k-menu .k-nt")].some((x) => x.textContent === "Moving")'); await until('the reading', '/Writes its handover/.test(document.querySelector(".bkp").textContent)');
  assert.deepEqual(await list(), ['Lives on', 'Moving', null, false]); assert.ok((await rows()).every((r) => r[3]), 'nothing to press twice'); assert.deepEqual((await posts()).length, 2); await shot('baker-lives-on-moving');
  await js('Object.assign(fake, { home: "laptop", id: "b2", moving: false }), fake.ids.b2 = "laptop", 1'); await pane('b2'); assert.equal((await list())[1], 'Desk'); console.log('it moved, and the pane went with it');
  await js('document.querySelector(".k-menu")?.remove()'); const side = await js('document.querySelector(".side").innerText'); assert.match(side, /What is for lunch\?/); assert.doesNotMatch(side, /moved to/); assert.deepEqual(await js('[...document.querySelectorAll(".side [data-k^=\\"pj-\\"]")].map((b) => b.dataset.k)'), ['pj-shop']); await shot('baker-moved-sidebar');
  await click('.side [data-thread="left"]'); await until('the chat that stayed', '!!document.querySelector(\'.apane[data-thread="left"]\')'); console.log('its folder there is no project, and a chat that stayed opens');

  // its other chats and other agents have no such row
  await js('document.querySelector(".k-menu")?.remove()'); await click('[data-thread="lead"], [data-chat="lead"]'); await until('the chat', '!!document.querySelector(\'.apane[data-thread="lead"]\')'); await click('.win[data-id="space"] .phd [data-k="menu"]'); await until('its menu', '!!document.querySelector(\'.k-menu [data-k="m-rename"]\')'); assert.ok(!(await rows()).some((r) => r[0] === 'Lives on')); console.log('no other chat');

  // its machine is off since before this page came: nothing is known of its chat
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'Object.assign(fake, { off: ["shed"], lost: true });' }); await open(); await until('why', '/Shed is away/.test(document.querySelector(".bkp").textContent)');
  await list(); assert.deepEqual(await rows(), [['Desk', '', 'false', false], ['Shed', 'away', 'true', true], ['Attic', 'the Baker\'s machine is away', 'false', true]]); await press('laptop'); await until('it asks', '/Start a new one here/.test(document.querySelector(".k-menu").textContent)'); await nap(300); await shot('baker-lives-on-gone'); assert.deepEqual((await posts()).map((p) => !!p.anew), [false]);
  await press('laptop'); await pane('b3'); assert.deepEqual((await posts()).at(-1), { home: 'laptop', anew: true }); assert.doesNotMatch(await js('document.querySelector(".bkp").textContent'), /is away|Try again/); console.log('a new one here');
}
