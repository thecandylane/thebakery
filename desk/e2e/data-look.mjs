// Steps for browser.mjs: every menu, box, tip and mistake of the Data window, one picture each, to look at. It only fails when a word of the engine itself, or a raw key, stands on the screen.
// DESK_AT=47995 node desk/e2e/browser.mjs desk/e2e/data-look.mjs <folder> [port]
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { B, deskOf, loaves } from './data.mjs';
import { hands, until } from './sheets.mjs';

const OWN = /Error|configuration|extension|INSTALL|catalog|VARCHAR|BIGINT|INT\d|binding|Candidate|syntax|duckdb|undefined|NaN|\[object|null\b/i;
export default async (b) => {
  const { js, go, shot, click, nap, send } = b, DIR = mkdtempSync(join(tmpdir(), 'data-look-')), F = (n) => join(DIR, n), { press, say } = hands(b), desk = deskOf(DIR);
  const pic = async (n) => { await nap(250); await shot(`look-${n}`); const t = await js('document.body.innerText'); assert.doesNotMatch(t, OWN, n); assert.equal(await js('[...document.querySelectorAll("[title]")].filter((x) => x.offsetWidth).map((x) => x.title).join()'), '', `${n}: no tip of the browser`); }, head = async (n) => { await js(`[...document.querySelectorAll('.dt-head')].find((h) => h.querySelector('b').textContent === ${JSON.stringify(n)}).click()`); }, row = async (t) => { await js(`[...document.querySelectorAll('.k-menu .k-mi')].find((x) => x.textContent.startsWith(${JSON.stringify(t)})).click()`); await nap(150); }, shut = async () => { await press('Escape'); await nap(150); };
  const pick = (...l) => writeFileSync(F('pick'), l.map(F).join('\n')), ask = async (q) => { if (await js('document.querySelector("#ask").hidden')) await js('[...document.querySelectorAll("#tools .k-btn")].find((x) => x.textContent === "SQL").click()'); await js(`{ const s = document.querySelector('#sql'); s.focus(); s.value = ${JSON.stringify(q)}; s.dispatchEvent(new Event('input', { bubbles: true })); }`); await press('Enter', 'm'); };
  try {
    await until(() => fetch(`${B}/live/data`).then((r) => r.ok), 'the desk', 40); await loaves(F('loaves.csv'), 20000); writeFileSync(F('bad.parquet'), 'no parquet'); writeFileSync(F('bad.json'), '{"a": '); writeFileSync(F('empty.csv'), ''); writeFileSync(F('bad.sqlite'), 'no database');
    await go(`${B}/windows/data.html`); pick('loaves.csv'); await until(() => js('!!document.querySelector("#open")'), 'the page'); await click('#open'); await until(async () => (await say('#count')) === '20,000 rows', 'the rows');
    for (const c of ['day', 'shop', 'pieces']) { await head(c); await pic(`menu-${c}`); await row('Filter'); await pic(`filter-${c}`); await shut(); await shut(); }
    await click('#more'); await pic('more'); await row('Project'); await pic('project'); await shut(); await shut(); await click('#more'); await row('Give to a chat'); await pic('give'); await shut(); await shut(); await click('#more'); await row('Versions'); await pic('versions'); await shut(); await shut();
    await js('document.querySelector("#list .cb-i").click()'); await pic('row'); await shut(); await js('document.querySelector("#more").dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }))'); await nap(300); await pic('tip');
    for (const [n, q] of [['stops', 'select * from loaves where'], ['column', 'select shp from loaves'], ['file', "select * from read_parquet('x')"], ['set', "set memory_limit='1GB'"], ['kind', 'select sum(shop) from loaves']]) { await ask(q); await until(async () => !(await js('document.querySelector("#wrong").hidden')), q); console.log(`${n}: ${await say('#wrong')}`); await pic(`wrong-${n}`); }
    await ask("select shop, sum(pieces) as sold from loaves group by shop order by shop"); await until(async () => (await say('#count')) === '4 rows', 'the answer'); await click('[data-k="see-chart"]'); await until(() => js('!!document.querySelector("#chart svg path")'), 'the chart'); for (const k of ['x', 'by']) { await click(`[data-k=${k}]`); await pic(`chart-${k}`); await shut(); } await js('[...document.querySelectorAll("#axes .k-sel")][1].click()'); await pic('chart-up'); await shut();
    const r = await js('{ const r = document.querySelector("#chart svg").getBoundingClientRect(); [r.x + r.width * 0.4, r.y + r.height / 2] }'); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r[0], y: r[1] }); await pic('chart-tip'); await click('[data-k="chart-points"]'); await nap(500); await pic('chart-none');
    for (const f of ['bad.parquet', 'bad.json', 'empty.csv', 'bad.sqlite']) { pick(f); await click('#open'); await until(async () => (await say('#wrong'))?.includes(f), f); console.log(`${f}: ${await say('#wrong')}`); await pic(`file-${f.replace('.', '-')}`); }
    await click('#bin'); await pic('bin'); console.log('DATA LOOK OK');
  } catch (e) { await shot('look-failed'); throw e; } finally { desk.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
