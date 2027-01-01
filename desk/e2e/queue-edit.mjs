// The presses of queue-edit.e2e.ts, on the page and the phone's page of a real desk.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { way } from './phone-ways.mjs';

const B = process.env.DESK, TOY = process.env.TOY, PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const get = async (p) => (await fetch(B + p)).json();
const post = async (p, b) => { const r = await (await fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) })).json(); assert.ok(r.ok, `${p}: ${r.error}`); return r.data; };

export default async ({ go, js, shot, nap, send }) => {
  const until = async (f, what, s = 40) => { for (const end = Date.now() + s * 1000; ;) { const v = await f(); if (v) return v; if (Date.now() > end) await shot('missing'); if (Date.now() > end) assert.fail(`${what}: ${await js('document.body.innerText.slice(0, 600)')}`); await nap(300); } };
  const q = (s) => `document.querySelector(${JSON.stringify(s)})`;
  let its = ''; const mine = (s) => q(`.apane[data-thread="${its}"] ${s}`);   // the pane of this chat: on a fresh desk the Baker's is open beside it
  const wait = (s) => until(() => js(`!!${q(s)}`), s);
  const row = (words) => `[...document.querySelectorAll('.cb-qr')].find((r) => r.textContent.includes(${JSON.stringify(words)}))`;
  const press = async (words, k) => { await until(() => js(`!!${row(words)}`), `a row with ${words}`); await js(`${row(words)}.querySelector('[data-k="${k}"]').click()`); };
  const box = () => js(`${mine('textarea')}.value`);
  const write = (t) => js(`(()=>{const t=${mine('textarea')};t.value=${JSON.stringify(t)};t.dispatchEvent(new Event('input'))})()`);
  const enter = () => js(`${mine('textarea')}.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
  const size = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });

  assert.ok((await get('/live/profiles')).some((p) => p.name === 'Antigravity' && p.run === 'agy'), 'the profile of agy');
  await until(async () => { const k = await get('/live/kinds'); return ['grok', 'antigravity'].every((r) => k.some((x) => x.runtime === r && x.ok && x.models.includes('two'))); }, `both programs: ${JSON.stringify(await get('/live/kinds'))}`, 90);
  for (const [runtime, other] of [['grok', 'antigravity'], ['antigravity', 'grok']]) {
    const { id } = await post('start', { project: 'toy', space: 'toy-main', runtime, model: 'one', title: `q-${runtime}`, text: `hold ${runtime}` }); its = id;
    const chat = () => get(`/live/chat?id=${id}`);
    await until(async () => (await chat()).working, `${runtime} works`);
    // sent by another window, before this page was loaded
    const file = await post('upload', { name: 'note.txt', type: 'text/plain', data: Buffer.from('a note').toString('base64') });
    await post('send', { id, text: `${runtime} apple`, images: [{ data: PNG, type: 'image/png' }], files: [file.id], when: 'queue' });
    // the phone page leaves a service worker that would answer for the desk page too
    await send('Network.enable'); await send('Network.setBypassServiceWorker', { bypass: true });
    await size(1400, 900); await go(`${B}/`);
    // a project that is not in the sidebar yet lies folded under Other
    await until(() => js(`(document.querySelector('.ph.none[aria-expanded="false"]')?.click(), !!${q(`[data-thread="${id}"]`)})`), 'the chat in the list');
    await js(`${q(`[data-thread="${id}"]`)}.click()`);
    await until(() => js(`!!${row('apple')}`), 'it waits');
    assert.equal(await js(`getComputedStyle(${row('apple')}.querySelector('[data-k="q-x"]')).opacity`), '1', 'the cross is seen on the Mac');
    await shot(`queue-${runtime}-wide`);

    // the desk cannot hand it over: it stays, and it is said
    await js(`(()=>{const real=window.fetch;window.fetch=(u,o)=>String(u)==='/live/queued'?Promise.resolve(new Response(JSON.stringify({ok:false,error:'not now'}))):real(u,o);window.undo=()=>{window.fetch=real}})()`);
    await press('apple', 'q-edit'); await nap(800);
    assert.equal((await chat()).queue.list.length, 1, 'it stays in the queue');
    assert.equal(await js(`${mine('.cerr')}.textContent`), 'not now'); await js('undo()');

    await write('mine'); await press('apple', 'q-edit');
    await until(async () => (await box()) === `${runtime} apple\nmine`, 'the words come back over mine');
    assert.equal(await js(`document.querySelectorAll('.apane[data-thread="${id}"] .cb-chips .cb-chip').length`), 2, 'the picture and the file');
    await until(() => js(`${mine('.cb-chips img')}?.naturalWidth > 0`), 'the picture is shown');
    assert.equal(await js(`${mine('.cb-chips')}.textContent.includes('note.txt')`), true);
    assert.equal((await chat()).queue?.list.length ?? 0, 0, 'out of the queue');
    await shot(`queue-${runtime}-back`);
    await write(`${runtime} apple again`); await enter();
    await until(async () => (await chat()).queue?.list.some((m) => m.files === 2), 'it waits again with both');

    // a change of program waits with its choice
    await post('switch', { id, runtime: other, model: 'two', mode: 'plan', text: `${runtime} kiwi` });
    await press(`${runtime} kiwi`, 'q-edit');
    await until(async () => (await box()) === `${runtime} kiwi`, 'its words');
    const model = mine('.crow [data-k="model"]');
    await until(() => js(`${model}.classList.contains('next')`), 'the choice waits for the next message');
    assert.match(await js(`${model}.textContent`), new RegExp(`Two ${other}`)); assert.match(await js(`${mine('.crow [data-k="mode"]')}.textContent`), /plan/i);
    await enter();
    await until(async () => (await chat()).queue?.list.some((m) => m.text === `${runtime} kiwi`), 'it waits with the change again');

    // a narrow pane: every button of a row is inside it
    await size(720, 800); await nap(600);
    const out = await js(`(()=>{const q=${q('.cb-q')}.getBoundingClientRect();return [...document.querySelectorAll('.cb-qr button')].filter((b)=>{const r=b.getBoundingClientRect();return r.right>q.right+1||r.width<1}).map((b)=>b.dataset.k).concat(['pane '+Math.round(q.width)])})()`);
    console.log(runtime, 'narrow: outside the queue', JSON.stringify(out));
    await shot(`queue-${runtime}-narrow`);

    // the phone, keyboard up: the newest has Send now, Edit and remove; a change of program is left for the Mac
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await size(375, 667, true);
    await go(`${B}/phone.html`); await js(way(`[data-chat="${id}"]`));
    await wait('.cb-qr'); await js(`${mine('textarea')}.focus()`); await size(375, 340, true); await nap(900);
    assert.equal(await js(`${q('#phone')}.classList.contains('typing')`), true, 'the keyboard is up');
    const seen = await js(`(()=>{const t=${mine('textarea')}.getBoundingClientRect();return [...document.querySelectorAll('.cb-qr button')].filter((b)=>b.checkVisibility()).map((b)=>{const r=b.getBoundingClientRect();return [b.dataset.k,r.width>=43.5&&r.height>=43.5&&r.right<=375&&r.bottom<=t.top+.5]})})()`);
    assert.deepEqual(seen, [['q-now', true], ['q-edit', true], ['q-x', true]]);
    await shot(`queue-${runtime}-phone-keyboard`);
    await js(`${q('.cb-qr:last-child [data-k="q-edit"]')}.click()`); await nap(900);
    assert.match(await js(`${mine('.cerr')}.textContent`), /on the Mac/);
    assert.equal((await chat()).queue.list.length, 2, 'it stays in the queue');
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });

    writeFileSync(join(TOY, `release-${runtime}`), '');
    const heard = () => readFileSync(join(TOY, 'heard.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const got = await until(async () => heard().find((h) => h.name === runtime && JSON.stringify(h.prompt).includes(`${runtime} apple again`)), 'the program hears it');
    assert.ok(got.prompt.some((p) => p.type === 'image' && p.data === PNG), 'the picture, as it was');
    assert.match(JSON.stringify(got.prompt), /note\.txt/, 'and the file');
    await until(async () => heard().some((h) => h.name === other && JSON.stringify(h.prompt).includes(`${runtime} kiwi`)), `${other} hears the changed one`);
    console.log(runtime, 'OK');
  }
  console.log('QUEUE EDIT OK');
};
