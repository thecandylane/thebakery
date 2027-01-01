// Steps for browser.mjs: a deck in a pane beside a chat, against a desk of its own with made-up decks. The plus menu, a chat that brings one up, the talk out of a pane, the way to a window and back, a reload,
// a file on a chat's card, a deck given to a chat, and a narrow pane.   DESK_AT=48023 node desk/e2e/browser.mjs desk/e2e/slides-pane.mjs <folder> [port]
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outOf } from '../outputs.ts';
import { draft } from '../slides-agent.ts';
import { pptxOf } from '../slides-files.ts';
import { deskOf } from './data.mjs';
import { asks } from './docs-pane.mjs';
import { desktop } from './docs.mjs';
import { hands, until } from './sheets.mjs';
import { B, get, post, TALK } from './slides.mjs';

const DIR = mkdtempSync(join(tmpdir(), 'slides-pane-')), PANE = 'iframe.doc-page[src*="slides.html"]', WIN = '.win[data-id="slides"] iframe', TA = '.apane[data-thread="d1"] textarea.ta';
const FILE = (await pptxOf({ title: 'round', shapes: draft([], { slides: [{ layout: 'title', title: 'The round of the van' }, { layout: 'points', title: 'Stops', points: ['Mill', 'Station'] }] }).shapes }, async () => null)).toString('base64');

export default async (b) => {
  const { go, js, shot, click, nap, send } = b, desk = deskOf(DIR), { type } = hands(b), inn = (e, sel = PANE) => js(`(() => { const f = [...document.querySelectorAll(${JSON.stringify(sel)})].at(-1), d = f?.contentDocument; return d ? ${e} : null; })()`), panes = (sel = PANE) => js(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const shows = (t, n, sel) => until(() => inn(`d.querySelector('#title')?.value === ${JSON.stringify(t)} && d.querySelector('#count')?.textContent.startsWith(${JSON.stringify(n)})`, sel), `${t} with ${n} in ${sel ?? 'the pane'}`, 30), menu = async (label, sel) => { const f = `[...d.querySelectorAll('.k-menu .k-mi')].find((x) => x.textContent.startsWith(${JSON.stringify(label)}))`; await until(() => inn(`!!${f}`, sel), label); await inn(`(${f}.click(), true)`, sel); await nap(300); };
  const press = (sel, at) => inn(`(d.querySelector(${JSON.stringify(sel)}).click(), true)`, at), want = (doc, id) => js(`sessionStorage.setItem('wants', ${JSON.stringify(JSON.stringify([{ id, chat: 'd1', doc, slide: true }]))})`), make = async (o) => (await post({ op: 'agent', do: 'make', ...o })).split('\n')[0];
  try {
    await until(() => fetch(`${B}/live/slides`).then((r) => r.ok), 'the desk', 40); const big = await make({ ...TALK, project: 'shop' }); await make({ title: 'Shelves', project: 'shop', slides: [{ layout: 'title', title: 'Shelves' }] }); await make({ title: 'Grass', project: 'yard', slides: [{ layout: 'title', title: 'Green' }, { layout: 'big', big: 'Tall' }] });
    const out = `out-${'0'.repeat(16)}`; await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname === '/') { (${desktop})(${JSON.stringify(out)}, ${JSON.stringify(outOf('d1', `${out} 30 round.pptx\nThe round of the van`))}, 'round.pptx', Uint8Array.from(atob(${JSON.stringify(FILE)}), (c) => c.charCodeAt(0))); (${asks})(); }` });
    await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat'); assert.ok(!(await js('performance.getEntriesByType("resource").some((e) => /board-(edit|core|draw)|deck-|windows.slides/.test(e.name))')), 'nothing of it loads with the first page'); await click('[data-thread="d1"]'); await until(() => js(`!!document.querySelector('${TA}')`), 'its bar');

    await click('[data-k="plus"]'); const row = '[...document.querySelectorAll("button")].find((x) => x.textContent.startsWith("Slides") && x.offsetWidth)'; await until(() => js(`!!${row}`), 'the row'); await shot('slides-plus'); await js(`${row}.click()`); await shows('Shelves', 'Slide 1 of 1'); assert.equal(await inn('d.body.classList.contains("folded")'), true); console.log('made');
    await js('document.querySelector(".sd-h [aria-selected=true] .k-x")?.click()'); await until(async () => !(await panes()), 'it is closed'); await click(TA); await type('Look at '); await want(big, 'w1'); await shows('A year of bread', 'Slide 1 of 8'); await type('the talk of the year'); await nap(800); assert.equal(await js(`document.querySelector('${TA}').value`), 'Look at the talk of the year', 'the keyboard stays in the chat'); const had = await panes(); await want(big, 'w2'); await until(() => js('globalThis.took?.length === 2'), 'the second ask'); await nap(400); assert.equal(await panes(), had, 'not twice'); await shot('slides-beside'); console.log('asked, panes:', had);
    await js('document.activeElement?.blur()'); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'P', code: 'KeyP', windowsVirtualKeyCode: 80, modifiers: 12 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'P', code: 'KeyP', windowsVirtualKeyCode: 80, modifiers: 12 }); await until(async () => (await panes()) === had + 1, 'its key'); await js('document.querySelector(".sd-h [aria-selected=true] .k-x")?.click()'); await until(async () => (await panes()) === had, 'closed again'); console.log('its key');

    await press('#play'); await until(() => inn('d.querySelector(".play")?.getAttribute("aria-label") === "Slide 1 of 8"'), 'the talk'); await nap(400); console.log('the talk, over the whole screen:', await inn('!!d.fullscreenElement')); await shot('slides-pane-talk'); await inn('(d.defaultView.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })), true)'); await until(() => inn('!d.querySelector(".play")'), 'over'); await nap(300);
    await press('#move'); await shows('A year of bread', 'Slide 1 of 8', WIN); await nap(300); await shot('slides-window'); await press('#move', WIN); await until(() => js(`!document.querySelector('${WIN}')?.offsetWidth`), 'the window is gone'); await shows('A year of bread', 'Slide 1 of 8'); console.log('moved'); await go(`${B}/`); await until(() => js(`!!document.querySelector('${TA}')`), 'the space'); await shows('A year of bread', 'Slide 1 of 8'); console.log('reloaded');
    await js('document.querySelector(".apane[data-thread=d1]").closest("[data-pane]")?.click()'); await press('#more'); await menu('Give to a chat'); await menu('Finds things'); await until(() => js('[...document.querySelectorAll(\'.apane[data-thread="d1"] .cb-chip .nm, .apane[data-thread="d1"] .cb-chip img, .apane[data-thread="d1"] .cb-chip\')].length > 0'), 'the attachment'); await nap(300); await shot('slides-given'); console.log('given');
    const card = '.apane[data-thread="d1"] [data-k="out-slides"]'; await until(() => js(`!!document.querySelector('${card}')`), 'the card'); await shot('slides-card'); await js(`document.querySelector('${card}').click()`); await shows('round', 'Slide 1 of 2'); assert.equal((await get('')).list[0].project, 'shop'); assert.equal(await inn('d.querySelector("#say").hidden'), true, 'nothing of it is left out'); console.log('from the card');

    await js(`{ const s = document.createElement('style'); s.textContent = 'iframe.doc-page { width: 420px !important }'; document.head.append(s); }`); await until(() => inn('d.defaultView.innerWidth === 420'), 'narrow'); await nap(500); assert.equal(await inn('d.documentElement.scrollWidth'), 420); assert.deepEqual(await inn('[...d.querySelectorAll("#head *, #tools *, #foot *, #main > *")].filter((x) => x.offsetWidth && x.getBoundingClientRect().right > 421).map((x) => x.id || x.className || x.tagName)'), []); const r = await js(`(() => { const x = [...document.querySelectorAll('${PANE}')].at(-1).getBoundingClientRect(); return { x: x.x, y: x.y, width: 420, height: x.height }; })()`); await shot('slides-narrow', r);
    console.log('SLIDES PANE OK');
  } catch (e) { await shot('slides-pane-failed'); throw e; } finally { desk.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
