// Steps for browser.mjs: fishy chats. A desk made up in the page: off at the start, on from the control center, a press on an animal opens its real chat, and off again brings the wild ones back.
// Any server of the page will do (`PORT=… node serve.ts`): DESK=http://127.0.0.1:47913/ node desk/e2e/browser.mjs desk/e2e/fish.mjs <folder> [port]
import assert from 'node:assert/strict';
const URL_ = process.env.DESK || 'http://127.0.0.1:47913/';

const inPage = () => {
  if (window !== top) return;
  const real = globalThis.fetch, t0 = Date.now(), say = (v, status = 200) => Promise.resolve({ ok: true, status, json: async () => v });
  const projects = ['atlas', 'harbor', 'meadow', 'shop'].map((id, i) => ({ id, title: id, path: `/work/${id}`, color: ['yellow', 'blue', 'green', 'red'][i], machine: 'laptop' }));
  const chat = (id, title, project, working, more = {}) => ({ id, title, project, cwd: `/work/${project}`, runtime: 'claude', model: 'm', working, made: t0 - 60000, lead: '', subs: [], asks: [], ...more });
  const agents = [
    chat('a1', 'Map tiles', 'atlas', true), chat('a2', 'Search box', 'atlas', true), chat('a3', 'Tests', 'atlas', true), chat('a4', 'Tile checks', 'atlas', true, { lead: 'a1' }), chat('a5', 'Old notes', 'atlas', false),
    chat('h1', 'Move the database', 'harbor', true), chat('m1', 'Release', 'meadow', false), chat('m2', 'Fonts', 'meadow', false), chat('s1', 'Cart fix', 'shop', false, { asks: [{ id: 'q', kind: 'tool', name: 'Bash', title: 'Run the tests', input: {} }] }), chat('s2', 'Prices', 'shop', true),
  ];
  globalThis.fetch = (u, o) => {
    u = String(u);
    if (u === '/live/state') return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects, agents });
    if (u === '/live/power') return say({ battery: false, low: false });
    if (u.startsWith('/live/chat?')) return say({ v: '1', epoch: 'e', cwd: '/work', working: false, asks: [], mode: 'default', model: 'm', effort: '', features: [], entries: [{ at: 1, item: { type: 'assistant_message', text: 'Ready.' } }] });
    if (u === '/live/git') return say({ ok: true, data: JSON.parse(o?.body ?? '{}').op === 'status' ? { branch: 'main', upstream: null, ahead: 0, behind: 0, files: [] } : [] });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    if (u === '/live/jobs') return say([]);
    if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/') && u !== '/live/mac') return say({ ok: true, data: [] });
    return real(u, o);
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const wait = async (sel) => { for (let i = 0; i < 40 && !await js(`!!document.querySelector(${JSON.stringify(sel)})`); i++) await nap(250); assert.ok(await js(`!!document.querySelector(${JSON.stringify(sel)})`), `${sel} is there`); };
  const mouse = (x, y, type = 'mouseMoved') => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  const press = async (x, y) => { await mouse(x, y); await mouse(x, y, 'mousePressed'); await mouse(x, y, 'mouseReleased'); await nap(900); };
  const chats = () => js(`[...document.querySelectorAll('.apane[data-thread]')].map((e) => e.dataset.thread)`);
  const cursor = () => js(`document.querySelector('#desk').style.cursor`);
  const finger = () => js(`(() => {   // where the pointer says an animal can be pressed, over the bare sea; asked in the page, a real move waits for a frame each
    const at = [], desk = document.querySelector("#desk");
    for (let y = 120; y < 1040; y += 20) for (let x = 320; x < 1900; x += 20) { document.elementFromPoint(x, y)?.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: x, clientY: y })); if (desk.style.cursor === "pointer") at.push([x, y]); }
    return at;
  })()`);
  const bare = () => js(`document.querySelectorAll('.bar button.link[aria-label^="Close"]').forEach((b) => b.click())`);
  await go(URL_); await wait('#tray'); await wait('[data-thread="a1"]');
  await bare(); await nap(1500);
  assert.equal(await js(`document.querySelectorAll('.bar button.link[aria-label^="Close"]').length`), 0, 'the sea is bare');
  const fish = () => js(`JSON.parse(localStorage.getItem('bakery.settings.v1') ?? '{}').fish ?? false`);
  assert.equal(await fish(), false, 'off at the start'); await mouse(960, 60); await nap(300); await shot('fish-off');
  assert.deepEqual(await finger(), [], 'no animal is a button while it is off');

  await click('#tray'); await wait('#center [data-k="fish"]'); await shot('fish-switch-off'); await click('#center [data-k="fish"]');
  assert.equal(await js(`document.querySelector('#center [data-k="fish"]').getAttribute('aria-checked')`), 'true'); await shot('fish-switch-on'); await click('#tray');
  assert.equal(await fish(), true); await mouse(960, 60); await nap(2500); await shot('fish-on');
  const at = await finger(); console.log(`${at.length} points of the sea open something`); assert.ok(at.length > 20);
  const opened = new Set();
  for (const [x, y] of at.filter((_, i) => i % Math.ceil(at.length / 8) === 0)) {
    await mouse(x, y); if (await cursor() !== 'pointer') continue;   // it swims
    await press(x, y); for (const id of await chats()) opened.add(id);
    await bare(); await nap(500);
  }
  console.log('opened', [...opened].sort().join(' ')); assert.ok(opened.size >= 3, 'a press opens the real chats');
  await click('#tray'); await click('#center [data-k="fish"]'); await click('#tray'); assert.equal(await fish(), false);
  await mouse(960, 60); await nap(1500); await shot('fish-off-again'); assert.deepEqual(await finger(), [], 'and off again nothing is a button');
  console.log('FISH OK');
};
