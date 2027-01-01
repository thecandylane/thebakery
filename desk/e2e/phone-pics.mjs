// Steps for browser.mjs: the pictures of a chat on a phone, with fingers. The page and the door are the real ones, the desk behind them is made up and read by the desk's own code (chatView, pics-open.ts, docs-open.ts).
// The mark in the Inbox and over the chat, while words are typed; the screen, a swipe, the strip, true size and a drag, one that is gone, a press in the chat, Back.   node desk/e2e/browser.mjs desk/e2e/phone-pics.mjs <folder> [port]
import assert from 'node:assert/strict';
import { opensBook } from '../docs-open.ts';
import { chatView } from '../paseo-link.ts';
import { picsBook, picturesIn } from '../pics-open.ts';
import { phoneIn, phonePlace } from './phone-docs.mjs';
import { plan, png } from './pics-pane.mjs';
import { ALL } from './phone-ways.mjs';

const FILES = { '/tmp/x/kitchen.png': png(1600, 1000, plan(80, 140, 220)), '/tmp/x/oven.png': png(600, 1200, plan(220, 120, 60)), '/tmp/x/shelf.png': png(900, 500, plan(90, 190, 110)) };

export default async ({ go, js, shot, nap, send }) => {
  const T0 = Date.now() - 600000, entries = []; let n = 0, turn = '';
  const book = opensBook({ rows: [], save() {}, near: () => false }), pics = picsBook({ saved: { since: T0 - 1000, chats: {} }, save() {}, want: (c, more) => book.pictures(c, more) }), look = () => pics.look('d1', T0, 'e', picturesIn('d1', entries, false));
  const add = (item) => { n++; entries.push({ seqStart: n, seqEnd: n, turnId: turn, timestamp: new Date(T0 + n * 1000).toISOString(), item }); }, say = (text) => add({ type: 'assistant_message', messageId: `m${n}`, text }), you = (text) => { turn = `t${n + 1}`; add({ type: 'user_message', messageId: `u${n}`, text }); };
  const at = await phonePlace((u, state) => {
    const q = u.searchParams, p = u.pathname;
    if (p === '/live/state') return { json: { ...state, agents: [{ id: 'd1', title: 'Plans a kitchen', project: 'shop', machine: 'laptop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: T0, lead: '', subs: [], asks: [] }], opens: book.list() } };
    if (p === '/live/chat') { look(); const v = { ...chatView({ agent: { id: 'd1', cwd: '/work/shop', status: 'idle', model: 'm', provider: 'claude' }, entries, epoch: 'e' }), subs: [], hasOlder: false, wait: '', wrote: '' }; return q.get('v') === v.v ? { status: 204, bytes: '' } : { json: v }; }
    if (p === '/live/pictures') { if (q.has('seen')) book.looked('d1'); return { json: { list: picturesIn('d1', entries, false) } }; }
    if (p === '/live/pic') { const b = FILES[q.get('path')]; return b ? { bytes: b, type: 'image/png' } : { status: 404, json: { error: 'not found' } }; }
    return null;
  }), { logs } = at, T1 = Date.now(), step = (t) => { console.log(`${((Date.now() - T1) / 1000).toFixed(1)}s`, t); };
  const wait = async (what, f) => { for (let i = 0; i < 150; i++) { if (await f()) return; await nap(100); } await shot('phone-pics-stuck'); assert.fail(`waited for ${what}: ${await js('document.body.innerText.slice(0, 500)')} | ${logs.join(' | ')}`); };
  const touch = async (kind, ...p) => { await send('Input.dispatchTouchEvent', { type: kind, touchPoints: p.map(([x, y], id) => ({ x, y, id })) }); await nap(20); }, mid = (sel) => js(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.offsetWidth); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`), tap = async (sel) => { const p = await mid(sel); assert.ok(p, `nothing at ${sel}`); await touch('touchStart', p); await touch('touchEnd'); await nap(250); };
  const swipe = async (dx, dy = 0) => { const [x, y] = await mid('.pp-big'); await touch('touchStart', [x, y]); for (let i = 1; i <= 6; i++) await touch('touchMove', [x + (dx * i) / 6, y + (dy * i) / 6]); await touch('touchEnd'); await nap(250); };
  const big = () => js(`(() => { const s = document.querySelector('.ph-pics .pp-big'), i = s?.querySelector('img'); if (!i) return null; const a = i.getBoundingClientRect(), b = s.getBoundingClientRect(); return { name: s.getAttribute('aria-label'), x: a.x - b.x, y: a.y - b.y, w: a.width, h: a.height, W: b.width, H: b.height, there: !i.hidden && i.style.visibility !== 'hidden' && i.naturalWidth > 0, gone: !s.querySelector('.pp-gone').hidden }; })()`), shows = (name) => wait(`${name} large`, async () => { const b = await big(); return b?.name === name && (b.there || b.gone); });
  const marked = () => js(`[...document.querySelectorAll('.ph-pw')].some((x) => x.offsetWidth)`), inside = () => js('document.documentElement.scrollWidth <= innerWidth');
  try {
    you('Show me the kitchen'); say('Here is the plan.\n\n![The kitchen](/tmp/x/kitchen.png)\n\n![The oven](/tmp/x/oven.png)\n\n![Lost](/tmp/x/none.png)'); look(); assert.equal(book.list().length, 1);
    await phoneIn({ go, js, send }, at, wait); step('the list says it'); await js(ALL); await wait('the chat', () => js(`!!document.querySelector('[data-chat=d1]') || !!document.querySelector('[data-k=idle]')`)); await wait('its mark', () => js(`document.querySelector('[data-chat=d1]')?.innerText.includes('Pictures wait')`)); await shot('phone-pics-inbox');
    assert.equal(await js(`performance.getEntriesByType('resource').length > 0 && !!document.querySelector('.pp')`), false); await tap('[data-chat=d1]'); await wait('the mark over the chat', marked); await wait('the message box', () => js(`!!document.querySelector('.apane textarea.ta')`)); await nap(500);

    step('while words are typed'); await tap('.apane textarea.ta'); await send('Input.insertText', { text: 'Make it ' }); you('And a shelf?'); say('![The shelf](/tmp/x/shelf.png)'); await wait('the new answer', () => js(`!!document.querySelector('.apane .pic[title="The shelf"]')`)); await send('Input.insertText', { text: 'blue' }); assert.equal(await js(`document.querySelector('.apane textarea.ta').value`), 'Make it blue'); assert.ok(await js(`document.activeElement.matches('textarea.ta')`), 'the keyboard stays'); assert.ok(await inside());
    const over = await js(`(() => { const a = document.querySelector('.ph-pw').getBoundingClientRect(), b = document.querySelector('.apane').getBoundingClientRect(); return { h: a.height, under: a.bottom <= b.top + 1, right: a.right <= innerWidth && a.left >= 0 }; })()`); assert.ok(over.h >= 44 && over.under && over.right, JSON.stringify(over)); await shot('phone-pics-wait');

    step('the pictures'); await tap('.ph-pw'); await shows('The shelf'); await wait('three more small ones', () => js(`document.querySelectorAll('.pp-s').length === 4`)); await nap(400); let b = await big(); assert.ok(b.w <= b.W + 1 && b.h <= b.H + 1, JSON.stringify(b)); assert.ok(await inside()); await shot('phone-pics'); await wait('the mark gone', () => book.list().length === 0);
    assert.ok(await js(`Math.min(...[...document.querySelectorAll('.pp-s, .ph-hd .cb-i')].map((x) => Math.min(x.offsetWidth, x.offsetHeight))) >= 44`)); assert.ok(await js(`Math.min(...[...document.querySelectorAll('.ph-pics .nm, .ph-pics small')].map((x) => parseFloat(getComputedStyle(x).fontSize))) >= 13`)); assert.ok(await js(`parseFloat(getComputedStyle(document.querySelector('.pp-big')).borderRadius) >= 14`), 'round');
    step('fingers'); await swipe(-160); await shows('The kitchen'); await swipe(160); await shows('The shelf'); await tap('.pp-s:nth-child(2)'); await shows('The kitchen'); await tap('.pp-big'); b = await big(); const wide = b.w; assert.ok(wide > b.W, `larger than its room: ${wide}`); const was = b; await swipe(80, 0); b = await big(); assert.equal(b.name, 'The kitchen', 'a drag of a large one is no swipe'); assert.ok(b.x > was.x + 40, 'it moves'); await shot('phone-pics-true'); await tap('.pp-big'); b = await big(); assert.ok(b.w <= b.W + 1);
    await swipe(-160); await shows('The oven'); await swipe(-160); await shows('Lost'); assert.ok((await big()).gone); await wait('the small one says so', () => js(`document.querySelector('.pp-no')?.textContent === 'Gone'`)); await shot('phone-pics-gone'); await swipe(-160); assert.equal((await big()).name, 'Lost', 'it is the last');

    step('back, and a press in the chat'); await tap('.ph-hd [data-k=back]'); await wait('the chat', () => js(`!!document.querySelector('.apane .pic[title="The oven"]')`)); assert.equal(await marked(), false); assert.equal(await js(`document.querySelector('.apane textarea.ta').value`), 'Make it blue', 'the words are still there'); await js(`document.querySelector('.apane .pic[title="The oven"]').click()`); await shows('The oven'); assert.equal(await js(`!!document.querySelector('.picbig')`), false); await tap('.ph-hd [data-k=back]'); await wait('the chat again', () => js(`!!document.querySelector('.apane')`));
    assert.deepEqual(await js('refused'), [], 'the page works under the door\'s policy'); console.log('PHONE PICS OK');
  } finally { at.end(); }
};
