import assert from 'node:assert/strict';

// Run against the throwaway desk from helpers.e2e.ts.
export default async ({ go, js, shot, click, nap, send, key }) => {
  const base = process.env.DESK, id = process.env.HELPER_LEAD;
  assert.ok(base && id);
  const has = (s) => js(`!!document.querySelector(${JSON.stringify(s)})`);
  const until = async (s) => {
    for (let i = 0; i < 60 && !await has(s); i++) await nap(250);
    assert.ok(await has(s), s);
  };
  const pane = `.apane[data-thread="${id}"]`, model = `${pane} [data-k="model"]`;
  const show = async () => {
    await until(model);
    await js(`document.querySelector(${JSON.stringify(model)}).scrollIntoView({block:'nearest',inline:'nearest'})`);
    await click(model);
    await until('[data-k="m-small-jobs"]');
  };
  await go(base);
  await until(`[data-thread="${id}"]`);
  await click(`[data-thread="${id}"]`);
  await js("document.documentElement.dataset.text='plain'; document.documentElement.dataset.win='glass'");
  // Two reports in one message: each its own chat, how it ended and its words; not the owner's bubble, no ids.
  const told = `${pane} .told`, look = async (name) => { await js(`document.querySelector(${JSON.stringify(told)}).scrollIntoView({block:'center'})`); await nap(300); await shot(name); };
  await until(told);
  assert.deepEqual(await js(`[...document.querySelector(${JSON.stringify(told)}).querySelectorAll('summary')].map((e)=>e.textContent.split(' · ')[0]).sort()`), ['First', 'Second']);
  assert.equal(await js(`[...document.querySelectorAll(${JSON.stringify(pane + ' .you')})].some((e)=>/another chat/.test(e.textContent))`), false);
  assert.equal(await js(`/[0-9a-f]{8}-[0-9a-f]{4}-/.test(document.querySelector(${JSON.stringify(told)}).textContent)`), false);
  await look('helpers-wide-reports');
  await click(`${told} summary`); assert.equal(await js(`document.querySelector(${JSON.stringify(told + ' details')}).open`), true); await look('helpers-wide-reports-open');
  await click(`${told} summary`);
  await show(); await shot('helpers-wide-row');
  await click('[data-k="m-small-jobs"]');
  await until('[data-k="m-small-same"]');
  assert.equal(await js("document.querySelector('[data-k=m-small-same]').getAttribute('aria-checked')"), 'true');
  await shot('helpers-wide-list');
  await js("document.querySelector('[data-k=\"m-small-cheap/m\"]').scrollIntoView({block:'nearest'})");
  await click('[data-k="m-small-cheap/m"]');
  for (let i = 0; i < 25 && await js("fetch('/live/never').then(r=>r.json()).then(b=>b.small)") !== 'cheap/m'; i++) await nap(200);
  assert.equal(await js("fetch('/live/never').then(r=>r.json()).then(b=>b.small)"), 'cheap/m');
  await show(); await click('[data-k="m-small-jobs"]');
  await until('[data-k="m-small-cheap/m"]');
  assert.equal(await js("document.querySelector('[data-k=\"m-small-cheap/m\"]').getAttribute('aria-checked')"), 'true');
  await key('Escape', 27);
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 844, deviceScaleFactor: 1, mobile: false });
  await nap(500);
  await look('helpers-360-reports'); assert.ok(await js(`document.querySelector(${JSON.stringify(told)}).getBoundingClientRect().right <= 360`));
  await show(); await shot('helpers-360-row');
  await click('[data-k="m-small-jobs"]'); await until('[data-k="m-small-same"]');
  await shot('helpers-360-list');
  assert.ok(await js("document.querySelector('.k-menu').getBoundingClientRect().right <= 360"));
  await js("document.querySelector('[data-k=m-small-same]').scrollIntoView({block:'nearest'})");
  await click('[data-k="m-small-same"]');
  await nap(500);
  assert.equal(await js("fetch('/live/never').then(r=>r.json()).then(b=>b.small)"), '');
};
