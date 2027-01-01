// Steps for browser.mjs: a look at data in a pane beside a chat, against a desk of its own with made-up files. The plus menu, a chat that brings one up, the way to a window and back, a reload, a file on a
// chat's card, the answer as a sheet beside it, a look given to a chat, and a narrow pane.   DESK_AT=47992 node desk/e2e/browser.mjs desk/e2e/data-pane.mjs <folder> [port]
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outOf } from '../outputs.ts';
import { B, deskOf, get, loaves } from './data.mjs';
import { asks } from './docs-pane.mjs';
import { desktop } from './docs.mjs';
import { hands, until } from './sheets.mjs';

const DIR = mkdtempSync(join(tmpdir(), 'data-pane-')), PANE = 'iframe.doc-page[src*="data.html"]', WIN = '.win[data-id="data"] iframe', TA = '.apane[data-thread="d1"] textarea.ta';
// The desk takes an output from the engine, and there is none here: the page hands the same bytes in, as if they had been dropped.
const carried = (csv) => { const real = globalThis.fetch; globalThis.fetch = (u, o) => { const b = String(u) === '/live/data' && o?.body ? JSON.parse(o.body) : null; if (b?.op !== 'out') return real(u, o); globalThis.outAsked = b; return real(`/live/data?file=towns.csv&project=${b.project}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: csv }); }; };

export default async (b) => {
  const { go, js, shot, click, nap, send } = b, desk = deskOf(DIR), { type } = hands(b), inn = (e, sel = PANE) => js(`(() => { const f = [...document.querySelectorAll(${JSON.stringify(sel)})].at(-1), d = f?.contentDocument; return d ? ${e} : null; })()`), panes = (sel = PANE) => js(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const shows = (t, n, sel) => until(() => inn(`d.querySelector('#title')?.value === ${JSON.stringify(t)} && d.querySelector('#count')?.textContent === ${JSON.stringify(n)}`, sel), `${t} with ${n} in ${sel ?? 'the pane'}`, 30), menu = async (label, sel) => { const f = `[...d.querySelectorAll('.k-menu .k-mi')].find((x) => x.textContent.startsWith(${JSON.stringify(label)}))`; await until(() => inn(`!!${f}`, sel), label); await inn(`(${f}.click(), true)`, sel); await nap(300); };
  const press = (sel, at) => inn(`(d.querySelector(${JSON.stringify(sel)}).click(), true)`, at), want = (doc, id) => js(`sessionStorage.setItem('wants', ${JSON.stringify(JSON.stringify([{ id, chat: 'd1', doc, data: true }]))})`), one = (id) => get(`?id=${id}`);
  const bring = async (name, body, project) => { const r = await (await fetch(`${B}/live/data?file=${name}&project=${project}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', Origin: B }, body })).json(); assert.ok(r.ok, r.error); return r.data.id; };
  try {
    await until(() => fetch(`${B}/live/data`).then((r) => r.ok), 'the desk', 40); await loaves(join(DIR, 'loaves.csv'), 20000); const big = await bring('loaves.csv', readFileSync(join(DIR, 'loaves.csv')), 'shop'); await bring('prices.csv', 'loaf,price\nRye,4.5\nSeeds,5\n', 'shop'); await bring('grass.csv', 'a\n1\n', 'yard');
    const out = `out-${'0'.repeat(16)}`; await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname === '/') { (${desktop})(${JSON.stringify(out)}, ${JSON.stringify(outOf('d1', `${out} 30 towns.csv\nWhat I found`))}, 'towns.csv', ''); (${asks})(); (${carried})('Town,People\\nDelft,104000\\nGouda,75000\\n'); }` });
    await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat'); assert.ok(!(await js('performance.getEntriesByType("resource").some((e) => /data-(table|chart|wire)|windows.data/.test(e.name))')), 'nothing of it loads with the first page'); await click('[data-thread="d1"]'); await until(() => js(`!!document.querySelector('${TA}')`), 'its bar');

    await click('[data-k="plus"]'); const row = '[...document.querySelectorAll("button")].find((x) => x.textContent.startsWith("Data") && x.offsetWidth)'; await until(() => js(`!!${row}`), 'the row'); await shot('data-plus'); await js(`${row}.click()`); await shows('prices', '2 rows'); assert.equal(await inn('d.body.classList.contains("folded")'), true); console.log('made');
    await js('document.querySelector(".sd-h [aria-selected=true] .k-x")?.click()'); await until(async () => !(await panes()), 'it is closed'); await click(TA); await type('Look at '); await want(big, 'w1'); await shows('loaves', '20,000 rows'); await type('the loaves'); await nap(800); assert.equal(await js(`document.querySelector('${TA}').value`), 'Look at the loaves', 'the keyboard stays in the chat'); const had = await panes(); await want(big, 'w2'); await until(() => js('globalThis.took?.length === 2'), 'the second ask'); await nap(400); assert.equal(await panes(), had, 'not twice'); await shot('data-beside'); console.log('asked, panes:', had);

    await inn('([...d.querySelectorAll(".dt-head")].find((h) => h.querySelector("b").textContent === "day").click(), true)'); await menu('Month'); await shows('loaves', '12 rows'); await press('[data-k="see-chart"]'); await until(() => inn('!!d.querySelector("#chart svg path")'), 'the chart'); await until(async () => (await one(big)).delta[0].look.see === 'chart', 'it is kept'); await nap(300); await shot('data-beside-chart'); console.log('chart');
    await press('#move'); await shows('loaves', '12 rows', WIN); await press('#move', WIN); await until(() => js(`!document.querySelector('${WIN}')?.offsetWidth`), 'the window is gone'); await shows('loaves', '12 rows'); console.log('moved'); await go(`${B}/`); await until(() => js(`!!document.querySelector('${TA}')`), 'the space'); await shows('loaves', '12 rows'); console.log('reloaded');

    await press('#more'); await menu('Open in Sheets'); await until(() => js(`[...document.querySelectorAll('iframe.doc-page')].some((f) => /sheets/.test(f.src) && f.contentDocument?.querySelector('#title')?.value === 'loaves')`), 'the sheet beside it', 30); console.log('a sheet of it');
    await js('document.querySelector(".apane[data-thread=d1]").closest("[data-pane]")?.click()'); await press('#more'); await menu('Give to a chat'); await menu('Finds things'); await until(() => js('document.querySelector(".apane[data-thread=d1] .cb-chip:not(.up) .nm")?.textContent === "loaves.md"'), 'the attachment'); console.log('given');
    const card = '.apane[data-thread="d1"] [data-k="out-data"]'; await until(() => js(`!!document.querySelector('${card}')`), 'the card'); assert.ok(await js('!!document.querySelector(\'.apane[data-thread="d1"] [data-k="out-sheets"]\')'), 'both ways for a CSV'); await shot('data-card'); await js(`document.querySelector('${card}').click()`); await shows('towns', '2 rows'); assert.deepEqual(await js('[outAsked.chat, outAsked.out, outAsked.project]'), ['d1', out, 'shop']); assert.equal((await get('')).list[0].project, 'shop'); console.log('from the card');

    await js(`{ const s = document.createElement('style'); s.textContent = 'iframe.doc-page { width: 420px !important }'; document.head.append(s); }`); await until(() => inn('d.defaultView.innerWidth === 420'), 'narrow'); await nap(500);
    for (const see of ['see-chart', 'see-table']) { await press(`[data-k="${see}"]`); await nap(400); assert.equal(await inn('d.documentElement.scrollWidth'), 420); assert.deepEqual(await inn('[...d.querySelectorAll("#head *, #tools *, #axes *, #main > *")].filter((x) => x.offsetWidth && x.getBoundingClientRect().right > 421).map((x) => x.id || x.className || x.tagName)'), [], see); const r = await js(`(() => { const x = [...document.querySelectorAll('${PANE}')].at(-1).getBoundingClientRect(); return { x: x.x, y: x.y, width: 420, height: x.height }; })()`); await shot(`data-narrow-${see.slice(4)}`, r); }
    console.log('DATA PANE OK');
  } catch (e) { await shot('data-pane-failed'); throw e; } finally { desk.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
