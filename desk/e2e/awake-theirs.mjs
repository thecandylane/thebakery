// A session the owner started in Amphetamine itself: This Mac shows it as on, with the ∞ button lit, and does not end it without asking.
// DESK=<page server> node desk/e2e/browser.mjs desk/e2e/awake-theirs.mjs <folder> [port]. Its numbers are made up; Amphetamine is not asked.
import assert from 'node:assert/strict';
const inPage = () => {
  const real = globalThis.fetch, mac = { pid: 1, up: 9, cpu: 20, load: 2, cores: 10, mem: { used: 8e9, total: 32e9, level: 1 }, disk: { free: 5e11, total: 1e12 }, battery: null, heat: 0, working: 0, top: [],
    awake: { on: true, left: 0, by: '', sets: { display: false, saver: false, lid: false, triggers: false, drive: false }, mine: false }, fans: null, desk: { deployed: false, at: '', subject: 'x', behind: 0, dirty: 0, back: '' }, control: null };
  globalThis.__sent = [];
  globalThis.fetch = async (u, o) => { if (String(u) !== '/live/mac') return real(u, o); if (o?.body) globalThis.__sent.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => (o?.body ? { ok: true } : mac) }; };
};
export default async ({ go, js, shot, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  await go(`${process.env.DESK || 'http://127.0.0.1:47964/'}windows/machines.html`);
  const lit = () => js(`[...document.querySelectorAll('[data-k^="aw-"][aria-pressed="true"]')].map((b) => b.textContent).join()`);
  for (let i = 0; i < 20 && await lit() !== '∞'; i++) await nap(250);
  assert.equal(await lit(), '∞');
  assert.match(await js(`document.querySelector('[data-k="aw-0"]').closest('section').querySelector('.mnow').textContent`), /^on/);
  await shot('awake-theirs');
  await js(`document.querySelector('[data-k="aw-off"]').click()`); await nap(200);
  assert.equal(await js(`document.querySelector('[data-k="aw-off"]').textContent`), 'End theirs?');
  assert.deepEqual(await js('__sent'), []);
  console.log('AWAKE THEIRS OK');
};
