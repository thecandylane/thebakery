// Steps for browser.mjs: a sheet in a pane beside a chat, against a desk of its own on 47980 with made-up sheets. The plus menu, a chat that brings one up, typing in both places, the way to a window and
// back, a reload, a CSV on a chat's card, a tab given to a chat, and a narrow pane.   node desk/e2e/browser.mjs desk/e2e/sheets-pane.mjs <folder> [port]
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outOf } from '../outputs.ts';
import { asks } from './docs-pane.mjs';
import { desktop } from './docs.mjs';
import { B, deskOf, get, hands, post, until } from './sheets.mjs';

const DIR = mkdtempSync(join(tmpdir(), 'sheets-pane-')), PANE = 'iframe.doc-page', WIN = '.win[data-id="sheets"] iframe', TA = '.apane[data-thread="d1"] textarea.ta';
const cells = (d, t = 0) => d.delta[0].book.tabs[t].cells;

export default async (b) => {
  const { go, js, shot, click, nap, send } = b, desk = deskOf(DIR), { type, press } = hands(b), inn = (e, sel = PANE) => js(`(() => { const f = [...document.querySelectorAll(${JSON.stringify(sel)})].at(-1), d = f?.contentDocument; return d ? ${e} : null; })()`), panes = () => js(`document.querySelectorAll('${PANE}').length`);
  const shows = (t, sel) => until(() => inn(`d.querySelector('#title')?.value === ${JSON.stringify(t)} && !!d.querySelector('#ed canvas')`, sel), `${t} in ${sel ?? 'the pane'}`), one = (id) => get(`?id=${id}`), menu = async (label, sel) => { const f = `[...d.querySelectorAll('.k-menu .k-mi')].find((x) => x.textContent.startsWith(${JSON.stringify(label)}))`; await until(() => inn(`!!${f}`, sel), label); await inn(`(${f}.click(), true)`, sel); await nap(300); };
  const put = async (cell, words, sel) => { await inn(`(f.focus(), d.querySelector('#at').focus(), d.querySelector('#at').value = ${JSON.stringify(cell)}, true)`, sel); await press('Enter'); await nap(150); for (const c of words) await press(c); await press('Enter'); }, has = (id, r, c, v) => until(async () => cells(await one(id))[r]?.[c]?.v === v, `${v} at the desk`);
  const close = () => js('document.querySelector(".sd-h [aria-selected=true] .k-x")?.click()'), want = (doc, id) => js(`sessionStorage.setItem('wants', ${JSON.stringify(JSON.stringify([{ id, chat: 'd1', doc, sheet: true }]))})`);
  try {
    await until(() => fetch(`${B}/live/sheets`).then((r) => r.ok), 'the desk', 40);
    const make = async (title, project, rows) => { const id = (await post({ op: 'agent', do: 'make', title, project, changes: [{ at: 'A1', rows }] })).split('\n')[0]; return id; };
    const loaves = await make('Loaves', 'shop', [['Day', 'Baked', 'Sold', 'Left'], ['Monday', 40, 36, '=B2-C2'], ['Tuesday', 35, 35, '=B3-C3'], ['Wednesday', 50, 41, '=B4-C4'], ['Thursday', 45, 44, '=B5-C5'], ['Friday', 80, 77, '=B6-C6'], ['All', '=SUM(B2:B6)', '=SUM(C2:C6)', '=SUM(D2:D6)']]), prices = await make('Prices', 'shop', [['Loaf', 'Price'], ['Rye', 4.5]]); await make('Far away', 'yard', [['Grass']]);
    const out = `out-${'0'.repeat(16)}`, csv = 'Town;People\nDelft;104000\nGouda;75000\n'; await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname === '/') { (${desktop})(${JSON.stringify(out)}, ${JSON.stringify(outOf('d1', `${out} 30 towns.csv\nWhat I found`))}, 'towns.csv', ${JSON.stringify(csv)}); (${asks})(); }` });
    await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat'); assert.ok(!(await js('performance.getEntriesByType("resource").some((e) => /univer|sheets-edit|windows.sheets/.test(e.name))')), 'nothing of it loads with the first page'); await click('[data-thread="d1"]'); await until(() => js(`!!document.querySelector('${TA}')`), 'its bar');

    await click('[data-k="plus"]'); const row = '[...document.querySelectorAll("button")].find((x) => x.textContent.startsWith("Sheet") && x.offsetWidth)'; await until(() => js(`!!${row}`), 'the row'); await shot('sheets-plus'); await js(`${row}.click()`); await shows('Prices'); assert.equal(await inn('d.body.classList.contains("folded")'), true); const names = await inn('[...d.querySelectorAll("#list .nm")].map((x) => x.textContent)'); assert.deepEqual(names, ['Prices', 'Loaves', 'Far away']); console.log('made');
    await close(); await until(async () => !(await panes()), 'it is closed'); await click(TA); await type('Look at '); await want(loaves, 'w1'); await shows('Loaves'); await type('the loaves'); await nap(1200); await type(' now'); assert.equal(await js(`document.querySelector('${TA}').value`), 'Look at the loaves now', 'the keyboard stays in the chat'); await want(loaves, 'w2'); await until(() => js('globalThis.took?.length === 2'), 'the second ask'); await nap(400); assert.equal(await panes(), 1, 'not twice'); await shot('sheets-beside'); console.log('asked');

    await put('A9', 'Pane'); await has(loaves, 8, 0, 'Pane'); await inn('(d.querySelector("#move").click(), true)'); await until(async () => !(await panes()), 'the pane is gone'); await shows('Loaves', WIN); await want(loaves, 'w4'); await shows('Loaves'); await put('A10', 'Window', WIN); await put('B10', 'Both'); await until(async () => { const x = cells(await one(loaves))[9]; return x?.[0]?.v === 'Window' && x?.[1]?.v === 'Both'; }, 'both sides');
    await inn('(d.querySelector("#move").click(), true)', WIN); await until(() => js(`!document.querySelector('${WIN}')?.offsetWidth`), 'the window is gone'); assert.equal(await panes(), 1); console.log('moved');
    await put('C10', 'Fast'); await go(`${B}/`); await until(() => js(`!!document.querySelector('${TA}')`), 'the space'); await shows('Loaves'); await has(loaves, 9, 2, 'Fast'); assert.equal(await panes(), 1); console.log('reloaded');

    await until(() => js('!!document.querySelector(\'.apane[data-thread="d1"] [data-k="out-sheets"]\')'), 'the card'); await js('document.querySelector(\'.apane[data-thread="d1"] [data-k="out-sheets"]\').click()'); await until(async () => (await panes()) === 2, 'a second pane'); await shows('towns'); const l = await get(''); assert.equal(l.list[0].title, 'towns'); assert.equal(l.list[0].project, 'shop'); assert.equal(cells(await one(l.list[0].id))[1][1].v, 104000);
    await inn('(d.querySelector("#more").click(), true)'); await menu('Give to a chat'); await menu('Finds things'); await until(() => js('document.querySelector(".apane[data-thread=d1] .cb-chip:not(.up) .nm")?.textContent === "towns.csv"'), 'the attachment'); console.log('given'); await close(); await until(async () => (await panes()) === 1, 'one pane'); console.log('left:', await inn('d.querySelector("#title").value')); if ((await inn('d.querySelector("#title").value')) !== 'Loaves') { await inn('([...d.querySelectorAll("#list .open")].find((x) => x.textContent.startsWith("Loaves")).click(), true)'); await shows('Loaves'); }

    await js(`{ const s = document.createElement('style'); s.textContent = 'iframe.doc-page { width: 420px !important }'; document.head.append(s); }`); await until(() => inn('d.defaultView.innerWidth === 420'), 'narrow'); await nap(500); assert.equal(await inn('d.documentElement.scrollWidth'), 420); assert.deepEqual(await inn('[...d.querySelectorAll("#head *, #bar *, #tools *, #tabs > *, #main > *")].filter((x) => x.offsetWidth && x.getBoundingClientRect().right > 421).map((x) => x.id || x.className || x.tagName)'), []); await put('A11', 'Narrow'); await has(loaves, 10, 0, 'Narrow');
    const r = await js(`(() => { const x = document.querySelector('${PANE}').getBoundingClientRect(); return { x: x.x, y: x.y, width: 420, height: x.height }; })()`); await shot('sheets-narrow-pane', r); console.log('SHEETS PANE OK');
  } catch (e) { await shot('sheets-pane-failed'); throw e; } finally { desk.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
