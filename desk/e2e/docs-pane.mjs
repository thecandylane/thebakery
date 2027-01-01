// Steps for browser.mjs: a document in a pane beside a chat, against a desk of its own on 47981 with made-up documents. Typing in both places, the same document in the window and in a pane, the ways
// between them, a chat that brings one up, a reload, and a narrow pane.   node desk/e2e/browser.mjs desk/e2e/docs-pane.mjs <folder> [port]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outOf } from '../outputs.ts';
import { desktop } from './docs.mjs';

const PORT = '47981', B = `http://127.0.0.1:${PORT}`, DIR = mkdtempSync(join(tmpdir(), 'docs-pane-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what, s = 12) => { for (const end = Date.now() + s * 1000; ;) { const v = await Promise.resolve(f()).catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for ${what}`); await wait(100); } };
const post = async (act, b) => (await fetch(`${B}/live/${act}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) })).json();
const text = (d) => d.delta.map((o) => (typeof o.insert === 'string' ? o.insert : '*')).join(''), one = async (id) => (await fetch(`${B}/live/docs?id=${id}`)).json(), all = async () => (await (await fetch(`${B}/live/docs`)).json()).list;
// What chats want comes from the stand-in too: `wants` in sessionStorage, taken once. took: what the page answered.
export const asks = () => {
  const real = globalThis.fetch, get = () => JSON.parse(sessionStorage.getItem('wants') ?? '[]');
  globalThis.fetch = async (u, o) => {
    if (String(u) === '/live/opened') { const b = JSON.parse(o.body), l = get(), had = l.some((w) => w.id === b.id); sessionStorage.setItem('wants', JSON.stringify(l.filter((w) => w.id !== b.id))); (globalThis.took ??= []).push(b.at); return new Response(JSON.stringify({ ok: true, data: had })); }
    const r = await real(u, o); if (!String(u).startsWith('/live/state')) return r;
    return new Response(JSON.stringify({ ...await r.json(), opens: get() }), { status: r.status });
  };
};

export default async ({ go, js, shot, click, nap, send }) => {
  const desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH, HOME: DIR, TMPDIR: tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: join(DIR, 'desk'), PASEO_HOME: join(DIR, 'paseo'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '2', PORT } });
  const type = (t) => send('Input.insertText', { text: t }), TA = '.apane[data-thread="d1"] textarea.ta';
  const inn = (e, sel = 'iframe.doc-page') => js(`(() => { const f = document.querySelector(${JSON.stringify(sel)}), d = f?.contentDocument; return d ? ${e} : null; })()`), WIN = '.win[data-id="docs"] iframe';
  const panes = () => js('document.querySelectorAll("iframe.doc-page").length'), edit = (sel) => inn('(f.focus(), d.querySelector("#ed .ql-editor").focus(), d.defaultView.getSelection().selectAllChildren(d.querySelector("#ed .ql-editor")), d.defaultView.getSelection().collapseToEnd(), true)', sel);
  const shows = (t, sel) => until(() => inn(`d.querySelector("#title")?.value === ${JSON.stringify(t)} && !!d.querySelector("#ed .ql-editor")`, sel), `${t} in ${sel ?? 'the pane'}`), has = (t, sel) => until(() => inn(`d.querySelector("#ed").textContent.includes(${JSON.stringify(t)})`, sel), `${t} in ${sel ?? 'the pane'}`);
  const key = async (k, m) => { for (const t of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type: t, key: k, code: `Key${k.toUpperCase()}`, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0), modifiers: m }); };
  try {
    await until(async () => (await fetch(`${B}/live/docs`)).ok, 'the desk', 40);
    const make = async (title, project, words) => (await post('docs', { op: 'new', title, project, delta: [{ insert: title }, { insert: '\n', attributes: { header: 1 } }, { insert: `${words}\n` }] })).data.id;
    const plan = await make('Pie plan', 'shop', 'Bake forty pies before noon.'), recipe = await make('Oven notes', 'shop', 'Keep it at an even heat.'), far = await make('Far away', 'yard', 'Mow the grass.');
    assert.deepEqual(await post('opened', { id: 'none', at: 'screen' }), { ok: true, data: false });   // the real desk's door
    const out = `out-${'0'.repeat(16)}`; await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname === '/') { (${desktop})(${JSON.stringify(out)}, ${JSON.stringify(outOf('d1', `${out} 30 notes.md\nWhat I found`))}); (${asks})(); }` });
    await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat'); await click('[data-thread="d1"]'); await until(() => js(`!!document.querySelector('${TA}')`), 'its bar');

    // the plus menu; the pane opens on a document of the space's project, its list folded
    await click('[data-k="plus"]'); await until(() => js('[...document.querySelectorAll("button")].some((b) => b.textContent.includes("Document") && b.offsetWidth)'), 'the row'); await shot('plus-menu');
    await js('[...document.querySelectorAll("button")].find((b) => b.textContent.includes("Document") && b.offsetWidth).click()'); await shows('Oven notes'); assert.equal(await inn('d.body.classList.contains("folded")'), true);
    const names = await inn('[...d.querySelectorAll("#list .nm")].map((x) => x.textContent)'); assert.deepEqual(names.slice(0, 2).sort(), ['Oven notes', 'Pie plan']); assert.equal(names[2], 'Far away'); console.log('made');
    const close = () => js('document.querySelector(".sd-h [aria-selected=true] .k-x")?.click()');

    // a chat brings one up while the owner types to it: beside it, and the words go on in the chat
    await close(); await until(async () => !(await panes()), 'it is closed'); await click(TA); await type('Look at ');
    const want = (doc, id) => js(`sessionStorage.setItem('wants', ${JSON.stringify(JSON.stringify([{ id, chat: 'd1', doc }]))})`);
    await want(plan, 'w1'); await shows('Pie plan'); await type('the plan'); assert.equal(await js(`document.activeElement === document.querySelector('${TA}')`), true); assert.equal(await js(`document.querySelector('${TA}').value`), 'Look at the plan');
    await want(plan, 'w2'); await until(() => js('globalThis.took?.length === 2'), 'the second ask'); await nap(500); assert.equal(await panes(), 1, 'not twice'); assert.deepEqual(await js('globalThis.took'), ['screen', 'screen']); console.log('asked');

    // typing in both places
    await edit(); await type('And two cakes.'); await until(async () => text(await one(plan)).includes('And two cakes.'), 'it is saved'); assert.equal(await js(`document.querySelector('${TA}').value`), 'Look at the plan'); await click(TA); await type(' now'); assert.equal(await js(`document.querySelector('${TA}').value`), 'Look at the plan now'); assert.equal(await js('document.body.textContent.includes("Document waits")'), false, 'no mark once it is there'); await shot('chat-and-document');

    // the same document in the window at the same time: both write, both have all of it
    await inn('d.querySelector("#move").click()'); await until(async () => !(await panes()), 'the pane is gone'); await shows('Pie plan', WIN); await want(plan, 'w4'); await shows('Pie plan');
    await edit(WIN); await type(' From the window.'); await has('From the window.'); await edit(); await type(' From the pane.'); await has('From the pane.', WIN); await edit(WIN); await type(' W2'); await edit(); await type(' P2');
    const both = await until(async () => { const t = text(await one(plan)); return ['And two cakes.', 'From the window.', 'From the pane.', 'W2', 'P2'].every((x) => t.split(x).length === 2) && t; }, 'all of it once'); await has('P2', WIN); await has('W2'); console.log(JSON.stringify(both));

    // from the window into the space: the pane that has it comes to the front, no second one; and out again, right after typing
    assert.equal(await inn('d.querySelector("#move").textContent', WIN), 'Into the space'); await inn('d.querySelector("#move").click()', WIN); await until(() => js(`!document.querySelector('${WIN}')?.offsetWidth`), 'the window is gone'); assert.equal(await panes(), 1);
    assert.equal(await inn('d.querySelector("#move").textContent'), 'To a window'); await edit(); await type(' Last words.'); await inn('d.querySelector("#move").click()'); await until(async () => !(await panes()), 'the pane is gone'); await shows('Pie plan', WIN); await has('Last words.', WIN); assert.ok(text(await one(plan)).includes('Last words.'));
    await inn('d.querySelector("#move").click()', WIN); await shows('Pie plan'); console.log('moved');

    // closed right after typing, and a reload right after typing: nothing is lost, and the pane is back on its document
    await edit(); await type(' Closed on it.'); await close(); await until(async () => text(await one(plan)).includes('Closed on it.'), 'what was typed'); await until(async () => !(await panes()), 'closed');
    await want(recipe, 'w3'); await shows('Oven notes'); await inn('[...d.querySelectorAll("#list .open")].find((b) => b.textContent.includes("Pie plan")).click()'); await shows('Pie plan'); await edit(); await type(' Before the reload.');
    await go(`${B}/`); await until(() => js(`!!document.querySelector('${TA}')`), 'the space'); await shows('Pie plan'); assert.equal(await panes(), 1); await has('Before the reload.'); await until(async () => text(await one(plan)).split('Before the reload.').length === 2, 'saved once');

    // the space is put away: the chat only wears a mark, and the document opens when the owner comes
    await click('[data-k="away"]'); await want(recipe, 'w5'); await until(() => js('document.body.textContent.includes("Document waits")'), 'the mark'); await nap(500); assert.equal(await panes(), 1); assert.ok(await js('JSON.parse(sessionStorage.wants).length === 1'), 'nobody took it'); await shot('mark');
    await js('[...document.querySelectorAll("[data-thread=d1]")].find((x) => x.offsetWidth && !x.closest(".apane")).click()'); await until(async () => (await panes()) === 2, 'it opens'); await until(() => js('!document.body.textContent.includes("Document waits")'), 'the mark goes'); await close(); await until(async () => (await panes()) === 1, 'one again');
    if (!(await inn('d.querySelector("#title").value === "Pie plan"'))) { await inn('[...d.querySelectorAll("#list .open")].find((b) => b.textContent.includes("Pie plan")).click()'); await shows('Pie plan'); } console.log('waited');

    // Open in Docs on a card: a pane beside the chat
    const n = (await all()).length; await until(() => js('!!document.querySelector(\'.apane[data-thread="d1"] [data-k="out-docs"]\')'), 'the card'); await js('document.querySelector(\'.apane[data-thread="d1"] [data-k="out-docs"]\').click()');
    await until(async () => (await panes()) === 2, 'a second pane'); assert.equal((await all()).length, n + 1); assert.ok(!(await js(`!!document.querySelector('${WIN}')?.offsetWidth`)), 'no window'); console.log('card');
    await close(); await until(async () => (await panes()) === 1, 'one pane');

    // 420 wide: nothing sticks out, and it still types
    await until(() => inn('!!d.querySelector("#ed .ql-editor")'), 'the page'); await js(`(() => { const s = document.createElement('style'); s.id = 'narrow'; s.textContent = 'iframe.doc-page { width: 420px !important }'; document.head.append(s); })()`); await nap(500);
    assert.equal(await inn('d.defaultView.innerWidth'), 420); const wide = await inn('[...d.querySelectorAll("header *, #bar *, #tools *, #main > *")].filter((x) => x.offsetWidth && !x.closest("#ed") && x.getBoundingClientRect().right > 421).map((x) => x.id || x.className || x.tagName)'); console.log('sticks out:', JSON.stringify(wide)); assert.equal(await inn('d.documentElement.scrollWidth'), 420);
    await edit(); await type(' Narrow.'); await until(async () => (await all()).length && inn('d.querySelector("#ed").textContent.includes("Narrow.")'), 'narrow words');
    const r = await js('(() => { const b = document.querySelector("iframe.doc-page").getBoundingClientRect(); return { x: b.x, y: b.y, width: 420, height: b.height }; })()'); await shot('narrow-pane', r); await inn('d.querySelector("#fold").click()'); await nap(400); await shot('narrow-list', r);

    // the last tab closed: an empty one named as the project stands in for it; closed too, the panel goes, and no space comes back at the next start. Once by its mark, once by the key
    const tabs = () => js('[...document.querySelectorAll(".sp-bar .sp-tabs .k-tab .tt")].map((x) => x.textContent)'), inFront = () => js('!!document.querySelector(\'.win[data-id="space"]\')?.checkVisibility()'), front = () => js('JSON.parse(localStorage["bakery.front.v1"]).space');
    for (const how of ['mark', 'key']) {
      await js('[...document.querySelectorAll("[data-thread=d1]")].find((x) => x.offsetWidth && !x.closest(".apane")).click()'); await until(() => js(`!!document.querySelector('${TA}')?.offsetWidth`), 'the chat is back'); await nap(600); assert.equal(await front(), 'shop-main');
      await js('document.querySelector(".sp-bar .k-tab[aria-selected=true] .k-x").click()'); await until(async () => (await tabs()).join() === 'shop', 'the empty tab'); await shot(`empty-${how}`);
      if (how === 'mark') await js('document.querySelector(".sp-bar .k-tab .k-x").click()'); else await key('w', 4);
      await until(async () => !(await inFront()), 'the panel is gone'); assert.equal(await front(), '');
      await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the list'); await nap(800); assert.equal(await inFront(), false, 'nothing in front');
    }
    console.log('DOCS PANE OK');
  } catch (e) { await shot('docs-pane-failed'); throw e; } finally { desk.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
