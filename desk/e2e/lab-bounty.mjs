// Layout check in the real pane, beside the chat, with the existing browser test desk.
import assert from 'node:assert/strict';
import { inPage } from './lab.mjs';

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  const K = (k) => `.lab [data-k="${k}"]`;
  const until = async (sel) => { for (let i = 0; i < 40; i++) { if (await js(`!!document.querySelector(${JSON.stringify(sel)})`)) return; await nap(200); } throw new Error(`No ${sel}`); };
  await go(process.env.DESK || 'http://127.0.0.1:47967/');
  await until('[data-thread="a1"]'); await click('[data-thread="a1"]'); await until(K('lab-name'));
  await js(`document.documentElement.dataset.text='plain';document.documentElement.dataset.win='glass';document.querySelector(${JSON.stringify(K('lab-name'))}).value='Practice'`);
  await click(K('lab-make')); await until(K('lab-practice-wordpress')); await click(K('lab-practice-wordpress')); await until(K('lab-get-wordpress'));
  await click(K('lab-plugin-wordpress')); await until(K('lab-plugin-slug'));
  const fits = async () => assert.deepEqual(await js(`(() => { const p = document.querySelector('.lab').getBoundingClientRect(); return [...document.querySelectorAll('.lab button, .lab input, .lab span, .lab b')].filter(e => { const b=e.getBoundingClientRect(); return b.width && (b.right > p.right+.5 || b.left < p.left-.5); }).map(e=>e.dataset.k || e.className); })()`), []);
  await fits(); await shot('lab-bounty-wide');
  await js(`(() => { const s=document.createElement('style');s.id='bountywidth';s.textContent='.sp-tree .pane:has(.lab){flex:0 0 390px !important;width:390px !important}';document.head.append(s); })()`);
  await nap(300); await fits(); await shot('lab-bounty-390');
  await js(`document.documentElement.dataset.text='pixel'`); await nap(300); await fits(); await shot('lab-bounty-pixel-390');
  await js(`document.getElementById('bountywidth').remove()`); await nap(300); await fits(); await shot('lab-bounty-pixel-wide');
  console.log('WordPress target form fits both widths and letterings');
};
