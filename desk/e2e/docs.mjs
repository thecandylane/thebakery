// Steps for browser.mjs: the Docs window in a real browser, against a desk of its own on 47980 with made-up documents. Typing, the formats, paste from other programs, two windows on one document,
// a window that goes down, versions, the bin, find, and a narrow window.   node desk/e2e/browser.mjs desk/e2e/docs.mjs <folder> [port]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newest, outOf } from '../outputs.ts';

const PORT = '47980', B = `http://127.0.0.1:${PORT}`, DIR = mkdtempSync(join(tmpdir(), 'docs-e2e-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what, s = 20) => { for (const end = Date.now() + s * 1000; ;) { const v = await Promise.resolve(f()).catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for ${what}`); await wait(100); } };
const post = async (b) => { const r = await (await fetch(`${B}/live/docs`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) })).json(); assert.ok(r.ok, r.error); return r.data; }, get = async (q) => (await fetch(`${B}/live/docs${q}`)).json();
const text = (d) => d.delta.map((o) => (typeof o.insert === 'string' ? o.insert : '*')).join('');

// The desk's own page with one made-up chat, which handed over a file. The documents and the uploads are the real desk's.
export const desktop = (out, handed, name = 'notes.md', words = '# Found\n\nPies sell best at noon.\n') => {
  const real = globalThis.fetch, t0 = Date.now(), say = async (v, status = 200) => new Response(status === 204 ? null : JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
  const view = { v: '1', epoch: 'e', cwd: '/work/shop', working: false, mode: 'default', model: 'm', effort: '', features: [], usage: null, asks: [], subs: [], hasOlder: false, entries: [{ at: 1, item: { type: 'user_message', messageId: 'u1', text: 'Look' } }, { at: 2, item: { type: 'tool_call', callId: 'c1', name: 'mcp__paseo__bakery_output', status: 'completed', error: null, detail: { type: 'unknown', input: { file: name, text: 'What I found' }, output: `${out} 30 ${name}\nWhat I found` }, out: handed } }] };
  globalThis.fetch = (u, o) => {
    u = String(u); if (!u.startsWith('/live/') || u.startsWith('/live/docs') || u.startsWith('/live/sheets') || u.startsWith('/live/data') || u.startsWith('/live/boards') || u.startsWith('/live/slides') || u.startsWith('/live/solids') || u.startsWith('/live/designs') || u.startsWith('/live/upload') || u === '/live/mac') return real(u, o);
    if (u.startsWith('/live/media?')) return Promise.resolve(new Response(words, { headers: { 'Content-Type': 'application/octet-stream' } }));
    if (u.startsWith('/live/state')) return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }], agents: [{ id: 'd1', title: 'Finds things', project: 'shop', machine: 'laptop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: t0 - 60000, lead: '', subs: [], asks: [] }] });
    if (u.startsWith('/live/chat?')) return /&v=[^&]/.test(u) ? say(null, 204) : say(view); if (u === '/live/jobs') return say([]); if (u === '/live/notes') return say({ text: '' });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    return say({ ok: true, data: [] });
  };
};

export default async ({ go, js, shot, click, key, nap, send }) => {
  const start = () => spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH, HOME: DIR, TMPDIR: tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: join(DIR, 'desk'), PASEO_HOME: join(DIR, 'paseo'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '2', PORT } });
  let desk = start();
  const type = (t) => send('Input.insertText', { text: t }), CODES = { Enter: 13, Backspace: 8, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40, Escape: 27, Tab: 9, ' ': 32 };
  // held: m the command key, s shift, a option. A letter is typed as one, so that Quill hears the key
  const press = async (k, held = '') => { if (!held && /^[^\w ]$/.test(k)) return type(k); const m = (held.includes('m') ? 4 : 0) + (held.includes('s') ? 8 : 0) + (held.includes('a') ? 1 : 0), c = CODES[k] ?? k.toUpperCase().charCodeAt(0), t = !m && k.length === 1 ? { text: k } : k === 'Enter' && !m ? { text: '\r' } : {}; const does = { 'ArrowLeft ms': 'moveToLeftEndOfLineAndModifySelection', 'ArrowDown m': 'moveToEndOfDocument', 'a m': 'selectAll' }[`${k} ${held}`]; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...(does ? { commands: [does] } : {}), key: k, code: k, windowsVirtualKeyCode: c, modifiers: m, ...t }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: c, modifiers: m }); await nap(30); };
  const paste = (html, plain = '') => js(`(() => { const d = new DataTransfer(); d.setData('text/html', ${JSON.stringify(html)}); d.setData('text/plain', ${JSON.stringify(plain)}); document.querySelector('#ed .ql-editor').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); })()`);
  const say = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`), one = async () => (await get('')).list[0], doc = async () => get(`?id=${(await one()).id}`), menu = async (label) => { await until(() => js(`[...document.querySelectorAll('.k-menu .k-mi')].some((b) => b.textContent.includes(${JSON.stringify(label)}))`), `the row ${label}`); await js(`[...document.querySelectorAll('.k-menu .k-mi')].find((b) => b.textContent.includes(${JSON.stringify(label)})).click()`); await nap(150); };
  const saved = (want) => until(async () => (await say('#saved'))?.startsWith('Saved') && want(await doc()), 'the save');
  try {
    await until(() => fetch(`${B}/live/docs`).then((r) => r.ok), 'the desk', 40);
    await go(`${B}/windows/docs.html`); await until(() => js('!!document.querySelector("#ed .ql-editor")'), 'the editor'); assert.equal(await say('#list .none'), 'No documents');

    // a new one: its title, then words with marks as in Markdown
    await click('#new'); await until(() => js('document.activeElement.id === "title"'), 'the title'); await type('Trip to the lake'); await press('Enter'); await nap(300);
    for (const c of '# ') await press(c); await type('Trip to the lake'); await press('Enter'); await type('We leave on '); for (const c of '**Friday**') await press(c); await type(' at dawn.'); await press('Enter');
    for (const c of '- ') await press(c); await type('tent'); await press('Enter'); await type('two lamps'); await press('Enter'); await press('Enter'); for (const c of '[ ] ') await press(c); await type('call Sam'); await press('Enter'); await press('Enter'); await type('Bye');
    await saved((d) => text(d).endsWith('Bye\n')); let d = await doc(); console.log(JSON.stringify(d.delta));
    assert.equal(d.title, 'Trip to the lake'); assert.deepEqual(d.delta.slice(0, 5), [{ insert: 'Trip to the lake' }, { insert: '\n', attributes: { header: 1 } }, { insert: 'We leave on ' }, { insert: 'Friday', attributes: { bold: true } }, { insert: ' at dawn.\ntent' }]);
    assert.deepEqual(d.delta.filter((o) => o.attributes?.list).map((o) => o.attributes.list), ['bullet', 'bullet', 'unchecked']); assert.match(await say('#count'), /^16 words \u00b7 1 page$/);

    // keys, and undo
    await press('ArrowLeft', 'ms'); await press('b', 'm'); await press('i', 'm'); await press('8', 'ms'); await saved((x) => x.delta.some((o) => o.insert === 'Bye' && o.attributes?.bold && o.attributes.italic) && x.delta.at(-1).attributes?.list === 'bullet');
    await press('8', 'ms'); await press('e', 'ms'); await saved((x) => x.delta.at(-1).attributes?.align === 'center'); await press('z', 'm'); await saved((x) => !x.delta.at(-1).attributes?.align);
    await press('k', 'm'); await until(() => js('document.activeElement.closest(".ask") !== null'), 'the link field'); await type('lake.example/map'); await press('Enter'); await saved((x) => x.delta.some((o) => o.attributes?.link === 'https://lake.example/map'));
    await press('ArrowRight'); await press('Enter', 'm'); await type('After the break'); await saved((x) => x.delta.some((o) => o.insert.page)); await until(async () => /2 pages/.test(await say('#count')), 'two pages');

    // paste: a page, Google Docs, Word; scripts, colours and far pictures stay out, and nothing loads
    await press('Enter'); await js('globalThis.hit = 0; globalThis.asked = performance.getEntriesByType("resource").length');
    await paste('<meta charset="utf-8"><h2 style="color:red;font-family:Papyrus">Food</h2><p onclick="hit++">Bread, <a href="https://shop.example/a">shop</a> <a href="javascript:hit++">bad</a><img src="https://track.example/p.gif" onerror="hit++"><script>hit++</script></p><table><tr><th>Who</th><td><p>Two</p><p>lines</p></td></tr><tr><td>Sam</td><td>4</td></tr></table>');
    await saved((x) => text(x).includes('Food')); d = await doc(); console.log(JSON.stringify(d.delta.slice(-14)));
    assert.ok(!/Papyrus|color|javascript|track/.test(JSON.stringify(d.delta))); assert.deepEqual(d.delta.filter((o) => o.attributes?.table).length, 4, 'four cells'); assert.ok(text(d).includes('Two lines')); assert.equal(await js('hit'), 0); assert.ok(!(await js('performance.getEntriesByType("resource").map((e) => e.name).join(" ")')).includes('track.example'));
    await js('document.querySelector("#ed .ql-editor").focus()'); await press('ArrowDown', 'm'); await press('Enter');
    await paste('<b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span style="font-size:11pt;font-family:Arial;color:#000;font-weight:700;">Bold here</span><span style="font-weight:400"> plain</span></p><ul><li dir="ltr" aria-level="1"><p><span>first</span></p></li><ul><li aria-level="2"><p><span>deeper</span></p></li></ul></ul></b>');
    await saved((x) => text(x).includes('deeper')); d = await doc(); assert.ok(d.delta.some((o) => o.insert === 'Bold here' && o.attributes?.bold && Object.keys(o.attributes).length === 1)); assert.ok(d.delta.some((o) => o.attributes?.list === 'bullet' && o.attributes.indent === 1));
    await press('ArrowDown', 'm'); await press('Enter'); await press('Enter'); await press('Enter');
    await paste(`<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><style>@list l0:level1{mso-level-number-format:bullet;}</style></head><body><p class=MsoNormal><b>Word title</b></p><p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>-<span>&nbsp;&nbsp;</span></span><![endif]>from Word</p></body></html>`);
    await saved((x) => text(x).includes('from Word')); d = await doc(); console.log(JSON.stringify(d.delta.slice(-5))); assert.ok(d.delta.some((o) => o.insert === 'Word title' && o.attributes?.bold));
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; await paste(`<p>a picture <img src="data:image/png;base64,${PNG}"> inside</p>`); d = await until(async () => { const x = await doc(); return x.delta.some((o) => o.insert.image) && x; }, 'the picture'); assert.match(d.delta.find((o) => o.insert.image).insert.image, /^[0-9a-f]{64}$/); assert.equal(await js('document.querySelector("#ed img").naturalWidth'), 1);

    // another window and an agent change it while words are typed here: all stay
    const id = d.id, before = await get(`?id=${id}`); await press('ArrowDown', 'm'); await press('Enter'); await type('mine while');
    await post({ op: 'save', id, rev: before.rev, delta: [{ insert: 'Theirs on top\n' }, ...before.delta] }); await type(' they write'); await until(async () => { const s = text(await doc()); return s.startsWith('Theirs on top\n') && s.includes('mine while they write'); }, 'both'); await until(() => js('document.querySelector("#ed").textContent.startsWith("Theirs on top")'), 'theirs here'); assert.equal(await js('getSelection().focusNode.textContent.endsWith("they write")'), true, 'the caret stays');

    // the page goes down before it could save: what was typed is there the next time
    await js(`{ const f = fetch; globalThis.fetch = (u, o) => (o?.method === 'POST' ? Promise.reject(new Error('off')) : f(u, o)); }`); await type(' LAST WORDS'); await nap(900); assert.equal(await say('#saved'), 'Not saved yet'); assert.ok(!text(await doc()).includes('LAST WORDS'));
    await go('about:blank'); await go(`${B}/windows/docs.html`); await until(async () => text(await doc()).includes('they write LAST WORDS'), 'the rescue'); await until(() => js('document.querySelector("#ed").textContent.includes("LAST WORDS")'), 'it here'); assert.equal(await js('Object.keys(localStorage).filter((k) => k.includes("draft")).length'), 0);

    // versions: keep one, delete all, bring it back, undo
    const full = text(await doc()); await click('#more'); await menu('Versions'); await until(() => js('!document.querySelector("#old").hidden'), 'the versions'); await js('[...document.querySelectorAll("#old .k-btn")][0].click()'); await until(() => js('document.querySelectorAll("#old .open").length >= 1'), 'one');
    await js('document.querySelector("#ed .ql-editor").focus()'); await press('a', 'm'); await press('Backspace'); await saved((x) => text(x) === '\n'); await js('document.querySelector("#old .open").click()'); await until(() => js('!document.querySelector("#was").hidden && document.querySelector("#was").textContent.includes("LAST WORDS")'), 'the old one'); assert.equal(text(await doc()), '\n', 'looking changes nothing');
    await js('[...document.querySelectorAll("#say .k-btn")][0].click()'); await until(async () => text(await doc()) === full, 'it is back'); await js('document.querySelector("#ed .ql-editor").focus()'); await press('z', 'm'); await until(async () => text(await doc()) === '\n', 'undone'); await press('z', 'ms'); await until(async () => text(await doc()) === full, 'and done again'); await click('#more'); await menu('Versions');

    // find, duplicate, delete, the bin
    await press('f', 'm'); await until(() => js('document.activeElement.id === "what"'), 'find'); await type('LAKE'); await until(async () => (await say('#hits')) === '1 of 1', 'the hit'); await press('Escape'); assert.equal(await js('getSelection().toString().toLowerCase()'), 'lake');
    await click('#more'); await menu('Duplicate'); await until(async () => (await get('')).list.length === 2, 'two'); await until(async () => (await js('document.querySelector("#title").value')) === 'Trip to the lake copy', 'the copy is open'); await click('#more'); await menu('Delete'); await until(async () => (await get('')).list.length === 1, 'one'); await click('#bin'); await until(async () => /copy/.test(await say('#list')), 'it lies in the bin'); await click('#list .open'); await until(async () => /In the bin/.test(await say('#say')), 'said'); await js('document.querySelector("#say .k-btn").click()'); await until(async () => (await get('')).list.length === 2, 'back');

    // the Baker makes one and changes it; once the owner wrote in it, a change waits: looked at, taken, and refused
    const baker = (b) => post({ op: "agent", ...b }), made = (await baker({ do: "make", title: "Baker plan", text: "# Plan\n\nBuy flour\n" })).split("\n")[0], plan = () => get(`?id=${made}`), press2 = (label) => js(`[...document.querySelectorAll("#say .k-btn")].find((b) => b.textContent === ${JSON.stringify(label)})?.click()`), sees = (label) => until(() => js(`[...document.querySelectorAll("#say .k-btn")].some((b) => b.textContent === ${JSON.stringify(label)})`), label);
    await baker({ do: "change", id: made, edits: [{ find: "flour", put: "rye flour" }] }); assert.equal(text(await plan()), "Plan\nBuy rye flour\n");
    await until(() => js(`[...document.querySelectorAll("#list .nm")].find((x) => x.textContent === "Baker plan")?.closest("button").click() ?? document.querySelector("#title").value === "Baker plan"`), "the Baker\x27s", 8); await js('document.querySelector("#ed .ql-editor").focus()'); await press("ArrowDown", "m"); await type(" today"); await until(async () => text(await plan()).includes("today"), "the owner\x27s word");
    assert.match(await baker({ do: "change", id: made, note: "Oats too", edits: [{ find: "rye", put: "rye and oat" }] }), /waits/); await type(" or later"); await sees("Look"); assert.ok(!text(await plan()).includes("oat")); await press2("Look"); await sees("Accept"); await shot("docs-change");
    assert.equal(await js('[...document.querySelectorAll("#was [style*=background]")].map((x) => x.textContent.trim()).join("|")'), "and oat"); await press2("Accept"); await until(async () => text(await plan()) === "Plan\nBuy rye and oat flour today or later\n", "both"); assert.deepEqual((await plan()).asks, []);
    await baker({ do: "change", id: made, text: "All new" }); await sees("Look"); await press2("Look"); await sees("Refuse"); await press2("Refuse"); await until(async () => !(await plan()).asks.length, "refused"); assert.ok(text(await plan()).includes("today or later")); await until(() => js('document.querySelector("#say").hidden'), "no bar");

    // files: a Word file dropped on the window, out as PDF, Word and Markdown, and the window and the PDF agree on the pages
    const look = { font: "times", size: 11, line: 1.15, gap: 0, head: "plain", margin: [54, 54, 54, 54] }, job = [{ insert: "Oven Company", attributes: { bold: true } }, { insert: { tab: "right" } }, { insert: "2024\n" }, ...["Baked four hundred loaves each morning and kept the ovens at an even heat through the winter, with a crew of three.", "Taught six helpers."].flatMap((s) => [{ insert: s }, { insert: "\n", attributes: { list: "bullet" } }]), { insert: "\n" }];
    const file = async (x, as) => Buffer.from(await (await fetch(`${B}/live/docs?id=${x}&as=${as}`)).arrayBuffer()), sheets = async (x) => (await file(x, "pdf")).toString("latin1").match(/\/Type \/Page\b/g).length;
    const long = await post({ op: "new", title: "Long resume", look, delta: Array.from({ length: 9 }, () => job).flat() }), docx = (await file(long.id, "docx")).toString("base64");
    await js(`(() => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob("${docx}"), (c) => c.charCodeAt(0))], "From Word.docx")); document.querySelector("#main").dispatchEvent(new DragEvent("drop", { dataTransfer: d, bubbles: true, cancelable: true })); })()`);
    await until(async () => (await js('document.querySelector("#title").value')) === "From Word", "the Word file"); const back = await doc(); assert.equal(text(back), text(await get(`?id=${long.id}`))); assert.deepEqual(back.look, { ...long.look, head: "large" });
    for (const n of [8, 10, 11, 12, 13, 14]) { const x = await post({ op: "new", title: `Pages ${n}`, look, delta: Array.from({ length: n }, () => job).flat() }); await until(async () => (await one()).id === x.id, "the new one"); await until(() => js(`[...document.querySelectorAll("#list .open")].some((b) => b.textContent.includes("Pages ${n}"))`), "its row"); await js(`[...document.querySelectorAll("#list .open")].find((b) => b.textContent.includes("Pages ${n}")).click()`); await until(async () => (await js('document.querySelector("#title").value')) === `Pages ${n}`, "it is open"); await nap(600); const here = Number(/(\d+) pages?$/.exec(await say("#count"))[1]), there = await sheets(x.id); console.log(n, "jobs:", here, "in the window,", there, "in the PDF"); assert.equal(here, there); }
    assert.match((await file(long.id, "md")).toString(), /^\*\*Oven Company\*\*\t2024/); await click("#more"); await menu("PDF"); await until(async () => (await say("#saved")) === "", "the file"); await click("#more"); await menu("Copy all"); await until(async () => (await say("#saved")) === "Copied", "the copy");

    // asked for while the window still loads: that one opens, not the one from last time
    await js(`{ const f = document.createElement("iframe"); f.id = "early"; f.style.cssText = "width:1000px;height:700px"; f.onload = () => f.contentWindow.postMessage({ t: "open", id: "${long.id}" }, location.origin); f.src = "/windows/docs.html"; document.body.append(f); }`); const early = () => js('document.querySelector("#early").contentDocument.querySelector("#title")?.value'); await until(early, "the early window"); await nap(500); assert.equal(await early(), long.title);

    desk.kill(); desk = start(); await until(() => fetch(`${B}/live/docs`).then((r) => r.ok), 'the desk again', 40);   // the same documents; a desk without Paseo goes down after a minute (desk/retire.ts)

    // in the desk: an output of a chat opens as a document of that chat's project, in a pane beside it, twice the same one; and a document goes to the chat as an attachment
    const out = `out-${"0".repeat(16)}`; await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${desktop})(${JSON.stringify(out)}, ${JSON.stringify(outOf('d1', `${out} 30 notes.md\nWhat I found`))})` });
    await js('localStorage.setItem("bakery.layout.v1", JSON.stringify({ wins: { docs: { x: 700, y: 40, w: 1000, h: 720, state: "closed" } }, order: [] }))'); await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat', 15); await click('[data-thread="d1"]');
    const toDocs = '.apane[data-thread="d1"] [data-k="out-docs"]', inn = (e) => js(`(() => { const d = document.querySelector('iframe.doc-page')?.contentDocument; return d ? ${e} : null; })()`), before2 = (await get('')).list.length;
    await until(() => js(`!!document.querySelector('${toDocs}')`), 'Open in Docs', 15); await js(`document.querySelector('${toDocs}').click()`); await until(() => inn('d.querySelector("#title")?.value === "notes"'), 'the output in Docs', 15); assert.equal((await one()).project, 'shop'); await until(() => inn('d.querySelector("#ed").textContent.includes("Pies sell best at noon")'), 'its words');
    await js(`document.querySelector('${toDocs}').click()`); await nap(800); assert.equal((await get('')).list.length, before2 + 1, 'the same one again');
    const pick = async (label) => { await until(() => inn(`[...d.querySelectorAll(".k-mi")].some((b) => b.textContent.includes(${JSON.stringify(label)}))`), label); await inn(`[...d.querySelectorAll(".k-mi")].find((b) => b.textContent.includes(${JSON.stringify(label)})).click()`); };
    await inn('d.querySelector("#more").click()'); await pick('Give to a chat'); await nap(300); await pick('Finds things'); await until(() => js('document.querySelector(".apane[data-thread=d1] .cb-chip:not(.up) .nm")?.textContent === "notes.md"'), 'the attachment', 10); await shot('docs-given');
    console.log('DOCS OK');
  } catch (e) { await shot('docs-failed'); console.log('saved:', await say('#saved'), 'say:', await say('#say')); throw e; } finally { desk.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
