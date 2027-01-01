// The Fans buttons under a slow Mac: a press shows at once, and an answer asked for before it does not turn it back.
// DESK=<page server> node desk/e2e/browser.mjs desk/e2e/fans-press.mjs <folder> [port]. Its numbers are made up; no fan is touched.
import assert from 'node:assert/strict';
const URL_ = `${process.env.DESK || 'http://127.0.0.1:47964/'}windows/machines.html`;
const inPage = () => {
  const real = globalThis.fetch, fan = (name) => ({ name, rpm: 2000, min: 1500, max: 5300, mode: 0, rule: { mode: 'auto' } }), list = [fan('Left'), fan('Right')];
  const mac = () => ({ pid: 1, up: 9, cpu: 20, load: 2, cores: 10, mem: { used: 8e9, total: 32e9, level: 1 }, disk: { free: 5e11, total: 1e12 }, battery: null, heat: 0, working: 0, top: [], awake: { on: false, left: 0, by: '', sets: null },
    fans: { may: true, other: 0, hold: 'bakery', temps: [['CPU', 65], ['GPU', 59]], list }, desk: { deployed: false, at: '', subject: 'x', behind: 0, dirty: 0, back: '' }, control: null });
  globalThis.__gets = 0;
  globalThis.fetch = (u, o) => {
    if (String(u) !== '/live/mac') return real(u, o);
    const say = (v, ms) => new Promise((r) => setTimeout(() => r({ ok: true, status: 200, json: async () => v }), ms));
    if (!o?.body) { globalThis.__gets++; return say(JSON.parse(JSON.stringify(mac())), 900); }   // what it was when asked, told late
    const { do: _do, fan: i, ...rule } = JSON.parse(o.body);
    return new Promise((r) => setTimeout(() => { list[i].rule = rule; r({ ok: true, status: 200, json: async () => ({ ok: true }) }); }, 700));
  };
};
export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  await go(URL_);
  const on = () => js(`[...document.querySelectorAll('[data-k^="f0-"][aria-pressed="true"]')].map((b) => b.textContent).join()`);
  for (let i = 0; i < 20 && await on() !== 'Auto'; i++) await nap(250);
  const press = async (key, text) => {
    const g = await js('__gets'); for (let i = 0; i < 80 && await js('__gets') === g; i++) await nap(50);   // an answer is on its way
    await js(`document.querySelector('[data-k="${key}"]').click()`);
    assert.equal(await on(), text, `${text} shows at once`);
    for (let i = 0; i < 25; i++) { await nap(100); assert.equal(await on(), text, `${text} stays, ${i * 100} ms on`); }
  };
  await press('f0-sensor', 'Sensor'); await shot('fans-sensor');
  await press('f0-rpm', 'RPM'); await press('f0-max', 'Max');
  console.log('FANS PRESS OK');
};
