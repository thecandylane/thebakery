// Steps for browser.mjs: a model in a pane beside a chat, against a desk of its own with made-up models. The plus menu, a chat that brings one up, its key, the way to a window and back, a reload, a file on a chat's card,
// a model given to a chat, and a narrow pane.   DESK_AT=48033 BROWSER_ARGS='--enable-unsafe-swiftshader --use-angle=swiftshader' node desk/e2e/browser.mjs desk/e2e/model-pane.mjs <folder> [port]
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outOf } from '../outputs.ts';
import { stlOf } from '../model-files.ts';
import { deskOf } from './data.mjs';
import { asks } from './docs-pane.mjs';
import { desktop } from './docs.mjs';
import { BREAD, SIGN } from './model-samples.ts';
import { B, get, make, pixelsOf } from './model.mjs';
import { hands, until } from './sheets.mjs';

const DIR = mkdtempSync(join(tmpdir(), 'model-pane-')), PANE = 'iframe.doc-page[src*="solids.html"]', WIN = '.win[data-id="solids"] iframe', TA = '.apane[data-thread="d1"] textarea.ta';
const FILE = stlOf({ pos: new Float32Array([0, 0, 0, 30, 0, 0, 0, 20, 0, 0, 0, 10]), tri: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]) }).toString('base64');

export default async (b) => {
  const { go, js, shot, click, nap, send } = b, desk = deskOf(DIR), { type } = hands(b), inn = (e, sel = PANE) => js(`(() => { const f = [...document.querySelectorAll(${JSON.stringify(sel)})].at(-1), d = f?.contentDocument; return d ? ${e} : null; })()`), panes = (sel = PANE) => js(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const shows = (t, n, sel) => until(() => inn(`d.querySelector('#title')?.value === ${JSON.stringify(t)} && d.querySelector('#count')?.textContent.startsWith(${JSON.stringify(n)})`, sel), `${t} with ${n} in ${sel ?? 'the pane'}`, 30), menu = async (label, sel) => { const f = `[...d.querySelectorAll('.k-menu .k-mi')].find((x) => x.textContent.startsWith(${JSON.stringify(label)}))`; await until(() => inn(`!!${f}`, sel), label); await inn(`(${f}.click(), true)`, sel); await nap(300); };
  const press = (sel, at) => inn(`(d.querySelector(${JSON.stringify(sel)}).click(), true)`, at), want = (doc, id) => js(`sessionStorage.setItem('wants', ${JSON.stringify(JSON.stringify([{ id, chat: 'd1', doc, model: true }]))})`);
  try {
    await until(() => fetch(`${B}/live/solids`).then((r) => r.ok), 'the desk', 40); const big = await make({ ...BREAD, project: 'shop' }); await make({ ...SIGN, project: 'shop' }); await make({ title: 'Fence', project: 'yard', parts: [{ name: 'post', kind: 'box', size: [40, 40, 900] }] });
    const out = `out-${'0'.repeat(16)}`; await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname === '/') { (${desktop})(${JSON.stringify(out)}, ${JSON.stringify(outOf('d1', `${out} 30 foot.stl\nThe foot of the shelf`))}, 'foot.stl', Uint8Array.from(atob(${JSON.stringify(FILE)}), (c) => c.charCodeAt(0))); (${asks})(); }` });
    await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat'); assert.ok(!(await js('performance.getEntriesByType("resource").some((e) => /solid-|manifold|windows.solids|letters/.test(e.name))')), 'nothing of it loads with the first page'); await click('[data-thread="d1"]'); await until(() => js(`!!document.querySelector('${TA}')`), 'its bar');

    await click('[data-k="plus"]'); const row = '[...document.querySelectorAll("button")].find((x) => x.textContent.startsWith("3D") && x.offsetWidth)'; await until(() => js(`!!${row}`), 'the row'); await shot('model-pane-plus'); await js(`${row}.click()`); await shows('Sign', '4 parts'); assert.equal(await inn('d.body.classList.contains("folded")'), true); console.log('made');
    await js('document.querySelector(".sd-h [aria-selected=true] .k-x")?.click()'); await until(async () => !(await panes()), 'it is closed'); await click(TA); await type('Look at '); await want(big, 'w1'); await shows('Bread box', '5 parts'); await type('the box for the bread'); await nap(800); assert.equal(await js(`document.querySelector('${TA}').value`), 'Look at the box for the bread', 'the keyboard stays in the chat'); const had = await panes(); await want(big, 'w2'); await until(() => js('globalThis.took?.length === 2'), 'the second ask'); await nap(400); assert.equal(await panes(), had, 'not twice'); { const at = await js(`(() => { const x = [...document.querySelectorAll('${PANE}')].at(-1).getBoundingClientRect(); return { x: x.x, y: x.y, width: x.width, height: x.height }; })()`), beige = await (await pixelsOf(b)(at))([178, 164, 138], 24); assert.ok(beige > 3000, `the box is drawn: ${beige}`); } await shot('model-pane-beside'); console.log('asked, panes:', had);
    await js('document.activeElement?.blur()'); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'M', code: 'KeyM', windowsVirtualKeyCode: 77, modifiers: 12 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'M', code: 'KeyM', windowsVirtualKeyCode: 77, modifiers: 12 }); await until(async () => (await panes()) === had + 1, 'its key'); await js('document.querySelector(".sd-h [aria-selected=true] .k-x")?.click()'); await until(async () => (await panes()) === had, 'closed again'); console.log('its key');

    await press('#move'); await shows('Bread box', '5 parts', WIN); await nap(300); await shot('model-pane-window'); await press('#move', WIN); await until(() => js(`!document.querySelector('${WIN}')?.offsetWidth`), 'the window is gone'); await shows('Bread box', '5 parts'); console.log('moved'); await go(`${B}/`); await until(() => js(`!!document.querySelector('${TA}')`), 'the space'); await shows('Bread box', '5 parts'); console.log('reloaded');
    await js('document.querySelector(".apane[data-thread=d1]").closest("[data-pane]")?.click()'); await press('#more'); await menu('Give to a chat'); await menu('Finds things'); await until(() => js('[...document.querySelectorAll(\'.apane[data-thread="d1"] .cb-chip .nm, .apane[data-thread="d1"] .cb-chip img, .apane[data-thread="d1"] .cb-chip\')].length > 0'), 'the attachment'); await nap(300); await shot('model-pane-given'); console.log('given');
    const card = '.apane[data-thread="d1"] [data-k="out-models"]'; await until(() => js(`!!document.querySelector('${card}')`), 'the card'); await shot('model-pane-card'); await js(`document.querySelector('${card}').click()`); await shows('foot', '1 part'); assert.equal((await get('')).list[0].project, 'shop'); assert.equal(await inn('d.querySelector("#say").hidden'), true, 'nothing of it is left out'); console.log('from the card');

    await js(`{ const s = document.createElement('style'); s.textContent = 'iframe.doc-page { width: 420px !important }'; document.head.append(s); }`); await until(() => inn('d.defaultView.innerWidth === 420'), 'narrow'); await nap(500); assert.equal(await inn('d.documentElement.scrollWidth'), 420); assert.deepEqual(await inn('[...d.querySelectorAll("#head *, #tools *, #foot *, #main > *")].filter((x) => x.offsetWidth && x.getBoundingClientRect().right > 421).map((x) => x.id || x.className || x.tagName)'), []); const r = await js(`(() => { const x = [...document.querySelectorAll('${PANE}')].at(-1).getBoundingClientRect(); return { x: x.x, y: x.y, width: 420, height: x.height }; })()`); await shot('model-pane-narrow', r);
    console.log('MODEL PANE OK');
  } catch (e) { await shot('model-pane-failed'); throw e; } finally { desk.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
