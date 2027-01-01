// The presses of phone-queue.e2e.ts, on the phone's page of a real desk.
import assert from 'node:assert/strict';
import { ALL } from './phone-ways.mjs';
export default async ({ go, js, shot, nap, send }) => {
  const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await size(390, 844);
  const q = (s) => `document.querySelector(${JSON.stringify(s)})`;
  const wait = async (sel) => { for (let i = 0; i < 40; i++) { if (await js(`!!${q(sel)}`)) return; await nap(250); } await shot('phone-queue-missing'); assert.fail(`${sel} is not there: ${await js('document.body.innerText.slice(0, 400)')}`); };
  const tap = async (sel) => {
    await wait(sel); const [x, y] = await js(`(()=>{const e=${q(sel)};e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await nap(500);
  };
  const write = (text) => js(`(()=>{const t=${q('.apane textarea')};t.value=${JSON.stringify(text)};t.dispatchEvent(new Event('input'))})()`);
  await go(`${process.env.DESK}/phone.html`); await js(ALL); await tap(`[data-chat="${process.env.CHAT}"]`);
  await wait('.apane [data-k="stop"]:not([hidden])'); await tap('.apane textarea'); await size(390, 480); await nap(500);
  await write('Reply only: apple'); await tap('.apane [data-k="send"]'); await nap(1500);
  await shot('phone-queue-real-keyboard');
  assert.equal(await js(`document.querySelectorAll('.cb-qr').length`), 1, 'Send lets it wait while the agent works');
  assert.ok(await js(`(()=>{const e=${q('.cb-q .cb-qh')};return !!e?.checkVisibility()&&e.getBoundingClientRect().height>0})()`), 'and it is seen to wait');
  await write('When the command ends, also say the word mango'); await tap('.apane [data-k="send"]'); await nap(1200); await tap('.cb-qr:last-child [data-k="q-now"]'); await nap(1500);
  const left = await js(`[...document.querySelectorAll('.cb-qr .nm')].map((e)=>e.textContent)`), err = await js(`${q('.cerr')}?.textContent ?? ''`); console.log('left after Send now', JSON.stringify(left), err);
  assert.ok(!left.some((t) => /mango/.test(t)) && !err, 'Send now takes it out of the line'); await js('document.activeElement.blur()'); await size(390, 844); await nap(700); await shot('phone-queue-real');
  console.log('PHONE PRESSED');
};
