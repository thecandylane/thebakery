// Steps for browser.mjs: where the phone opens, Go, the menu, and a new chat with and without a project, on the made-up desk of recents.mjs. The walk through every screen, with its measures, is phone.mjs. node desk/e2e/browser.mjs desk/e2e/phone-home.mjs <folder> [port]
import assert from 'node:assert/strict';
import { inPage, served } from './recents.mjs';

const yes = (q) => ({ id: q, kind: 'question', title: 'Question', questions: [{ q: 'Tests are green. Put it live?', head: '', many: false, text: false, options: [{ label: 'Yes' }, { label: 'Not yet' }] }] });
const MORE = [['w1', 'shop', 'Release the shop', 2, { asks: [yes('g1')] }], ['w2', 'maps', 'Name the service', 6, { asks: [{ id: 'g2', kind: 'question', title: 'Question', questions: [{ q: 'Which name?', head: '', many: false, text: true, options: [{ label: 'Atlas' }, { label: 'Compass' }, { label: 'Globe' }] }] }] }],
  ['s3', 'shop', 'Summer photos', 12, { working: true }], ['d1', 'maps', 'Faster search', 20, { attention: { reason: 'finished', at: new Date(Date.now() - 1200000).toISOString() } }]];
const PAPERS = Object.fromEntries(['notes', 'docs', 'sheets', 'data', 'boards', 'slides', 'solids', 'designs'].map((k) => [k, true]));

export default async ({ go, js, shot, nap, send }) => served(async (URL_) => {
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})(${JSON.stringify(MORE)}, ${JSON.stringify(PAPERS)})` });
  const q = (s) => `document.querySelector(${JSON.stringify(s)})`, texts = (s) => js(`[...document.querySelectorAll(${JSON.stringify(s)})].map((e) => e.textContent)`), posted = (what) => js(`__posts.filter((p) => p[0] === '${what}').map((p) => p[1])`);
  const until = async (what) => { for (let i = 0; i < 50; i++) { if (await js(`!!(${what})`)) return; await nap(150); } await shot('home-missing'); assert.fail(`never: ${what}`); };
  const tap = async (sel) => {
    await until(q(sel)); const [x, y] = await js(`(()=>{const e=${q(sel)};e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(500);
  };
  const write = async (sel, text) => { await tap(sel); await send('Input.insertText', { text }); await nap(200); }, still = async () => { await js('document.activeElement.blur()'); await nap(500); };
  await go(`${URL_}phone.html`); await until(q('.ph-ask')); await until(q('.apane textarea')); await nap(500); await shot('home-1-opening');
  assert.deepEqual(await js(`[...document.querySelectorAll('.ph-ask')].map((e) => [e.querySelector('b').textContent, e.querySelector('small').textContent, e.querySelector('.k-btn').textContent])`), [['Release the shop', 'Tests are green. Put it live?', 'Go'], ['Name the service', 'Which name?', 'Open']]);
  // Go: an answer that does not go is said, and can be pressed again; one that goes takes its row away
  await js('__no = true'); await tap('.ph-ask [data-k="go"]'); await until(`${q('.ph-hello .cerr')}?.textContent === 'It is answered already'`); await js('__no = false'); await tap('.ph-ask [data-k="go"]');
  assert.deepEqual((await posted('answer')).at(-1), { id: 'w1', ask: 'g1', decision: 'allow', said: '{"picks":[[0]],"texts":[""]}' }); await until(`!${q('.ph-ask [data-chat="w1"]')}`);
  // the menu
  await tap('.ph-hd [data-k="menu"]'); await shot('home-2-menu'); assert.deepEqual(await texts('.ph-menu .in > :is(h2, .hd) , .ph-menu .in > [data-chat] > b'), ['Needs You›', 'Name the service', 'Tax letter', 'Working›', 'Release the shop', 'Broken footer link', 'Summer photos', 'Release the cart', 'Recents', 'Faster search', 'Site and photos', 'What happened today?', 'Tiles for the north', 'Train to Basel', 'A name for the shop', 'Birthday cake for twelve', 'Which printer?', 'More']);
  assert.deepEqual(await texts('.ph-menu [data-chat="r2"] small'), ['1h'], 'no project, so none is said'); await js(`${q('.ph-tiles')}.scrollIntoView({ block: 'end' })`); await nap(200); await shot('home-3-more');
  assert.deepEqual(await texts('.ph-tile'), ['Projects', 'Notes', 'Docs', 'Sheets', 'Data', 'Whiteboard', 'Slides', '3D', 'Design', 'Pictures', 'Jobs']);
  // Needs You: the cards as before
  await tap('.ph-menu [data-go="needs"]'); await until(q('.ph-need .ph-open, .ph-need .acard')); await shot('home-4-needs'); assert.deepEqual(await texts('.ph-ti h1, .ph-gh'), ['Needs You'], 'said once'); assert.deepEqual(await texts('.ph-mb .bd'), ['2']);
  // a chat without a project
  await tap('.ph-hd [data-k="menu"]'); await tap('.ph-menu [data-chat="r1"]'); await until(q('.apane[data-thread="r1"] .alog .it')); await nap(400); await shot('home-5-chat'); assert.deepEqual(await texts('.ph-ti small > span:first-child'), ['Baker · no project']);
  await js('location.reload()'); await nap(2500); await until(q('.apane[data-thread="r1"]')); await js('history.back()'); await until(`${q('.ph-ti h1')}.textContent === 'Needs You'`);   // a reload keeps the place, and Back the way
  // a new one: nothing to choose, and the first message starts it
  await tap('.ph-hd [data-k="menu"]'); await tap('.ph-menu [data-k="new"]'); await until(q('.ph-new textarea')); await nap(300); await shot('home-6-new'); assert.equal(await js(`${q('[data-k="project"]')}.selectedOptions[0].textContent`), 'No project'); assert.equal(await js(`${q('[data-k="program"]')}.checkVisibility()`), false);
  await write('.ph-new textarea', 'Which oven for rye bread?'); await tap('.ph-new [data-k="send"]'); await until(q('.apane[data-thread="n1"]')); await still(); await shot('home-7-started'); assert.deepEqual((await posted('baker')).filter((b) => b.new), [{ new: true, text: 'Which oven for rye bread?' }]);
  // one with a project
  await tap('.ph-hd [data-k="plus"]'); await until(q('.ph-new textarea')); assert.equal(await js(`${q('.ph-new textarea')}.value`), ''); await js(`(()=>{const s=${q('[data-k="project"]')};s.value='shop';s.dispatchEvent(new Event('change'))})()`); await until(q('[data-k="program"] option')); await nap(300); await shot('home-8-new-project');
  await js('history.back()'); await nap(400);
  // to the Baker: past talk by a press, and a message leads there
  await tap('.ph-hd [data-k="menu"]'); await tap('.ph-menu [data-k="baker"]'); await until(q('.ph-hello')); await tap('.ph-hello [data-k="talk"]'); await until(`${q('.alog .it')}?.checkVisibility()`); await shot('home-9-talk');
  await tap('.ph-page > header:not([hidden]) [data-k="back"]'); assert.equal(await js(`${q('.alog')}.checkVisibility()`), false); await write('.apane textarea', 'Is all well?'); await tap('.apane [data-k="send"]'); await until(`${q('.alog')}.checkVisibility()`); assert.deepEqual((await posted('send')).map((b) => [b.id, b.text]), [['bk', 'Is all well?']]);
  console.log('PHONE HOME OK');
});
