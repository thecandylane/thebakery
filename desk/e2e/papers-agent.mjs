// Steps for browser.mjs: the papers between the owner and a chat. A change that waits is a card in the chat: Look, Accept, Refuse, there, in Needs You and on the phone; a paper opens at a place; what the owner has picked.
// The page, the papers, the cards and the calls of the chat are the real ones (docsFor in server.ts is this small server's `tool`); the chat itself is made up.   node desk/e2e/browser.mjs desk/e2e/papers-agent.mjs <folder> [port]
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deckOf, slidesOf } from '../../client/deck-core.ts';
import { createDevServer } from '../../serve.ts';
import { bodiesOf } from '../solids.ts';
import { boardDo } from '../board-agent.ts';
import { boardsIn } from '../boards.ts';
import { dataDo } from '../data-agent.ts';
import { endAll } from '../data-files.ts';
import { dataIn } from '../data.ts';
import { agentDo } from '../docs-agent.ts';
import { opensBook } from '../docs-open.ts';
import { docsIn } from '../docs.ts';
import { designsDo } from '../designs-agent.ts';
import { designsIn } from '../designs.ts';
import { cardsOf, hear, placeIn, press, screenOf } from '../papers-agent.ts';
import { sheetDo } from '../sheets-agent.ts';
import { sheetsIn } from '../sheets.ts';
import { slidesDo } from '../slides-agent.ts';
import { slidesIn } from '../slides.ts';
import { modelDo } from '../solids-agent.ts';
import { modelsIn } from '../solids.ts';
import { phone as screen } from './design-samples.ts';
import { hands, until } from './sheets.mjs';
import { way } from './phone-ways.mjs';

const inPage = () => {
  const real = globalThis.fetch, say = (v, status = 200) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } }));
  globalThis.fetch = async (u, o) => {
    u = String(u); if (!u.startsWith('/live/') || /^\/live\/(docs|sheets|data|boards|slides|solids|designs|opened|answer|trial)\b/.test(u)) return real(u, o);
    const { cards, opens } = u.startsWith('/live/state') || u.startsWith('/live/chat?') ? await (await real('/live/trial')).json() : {};
    if (u.startsWith('/live/state')) return say({ pid: 1, baker: '', tickets: false, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }], opens, agents: [{ id: 'd1', title: 'Writes the plan', project: 'shop', machine: 'laptop', cwd: '/work/shop', runtime: 'claude', model: 'm', working: false, made: 1, lead: '', subs: [], asks: cards }] });
    if (u.startsWith('/live/chat?')) { const v = `v${cards.map((c) => c.id + c.command).join()}`; return new URL(u, 'http://x').searchParams.get('v') === v ? say(null, 204) : say({ v, epoch: 'e', cwd: '/work/shop', working: false, mode: 'default', model: 'm', effort: '', features: [], usage: null, asks: cards, subs: [], hasOlder: false, entries: [{ at: 1, item: { type: 'user_message', messageId: 'u1', text: 'Go over the plan and the costs.' } }, { at: 2, item: { type: 'assistant_message', text: 'I went over them. The changes wait for you.' } }] }); }
    if (u === '/live/jobs') return say([]); if (u === '/live/notes') return say({ text: '' }); if (u === '/live/can') return say({ mic: false }); if (u === '/live/push') return say({ ok: true, data: { key: '', on: false } });
    if (u.startsWith('/live/kinds')) return say([{ runtime: 'claude', label: 'Claude', ok: true, mode: 'default', model: 'm', modes: ['default'], models: ['m'], names: { m: 'M', default: 'Ask' }, efforts: {} }]);
    return say({ ok: true, data: [] });
  };
};

export default async (b) => {
  const { go, js, shot, click, nap, send } = b, { type, press: key } = hands(b), DIR = mkdtempSync(join(tmpdir(), 'papers-e2e-')), FILES = mkdtempSync(join(tmpdir(), 'papers-file-')), none = { out: async () => null, pick: async () => [] };
  const s = { doc: docsIn(DIR), sheet: sheetsIn(DIR), data: dataIn(DIR, none), board: boardsIn(DIR, none), slide: slidesIn(DIR, none), model: modelsIn(DIR, none), design: designsIn(DIR, none) }, who = { chat: 'd1', by: 'Rye', project: 'shop' }, DO = { doc: agentDo, sheet: sheetDo, design: designsDo, board: boardDo, slide: slidesDo, model: (m, a, w) => modelDo(m, a, w, bodiesOf(DIR)), data: (d, a, w) => dataDo(d, d.files, a, w) };
  const opens = opensBook({ rows: [], save: () => {}, near: () => true }), cards = () => cardsOf(s, () => 'shop', 'baker').get('d1') ?? [];
  const tool = (kind, args) => hear(Object.values(s), 'd1', args, async () => (args.do === 'screen' ? screenOf(s, 'shop') : DO[kind](s[kind], args, { ...who, open: async (id) => opens.ask('d1', id, kind, args.at === undefined ? undefined : await placeIn(s[kind], id, args.at)) })), 'shop');
  const page = createDevServer(join(import.meta.dirname, '../../client')), by = Object.fromEntries(Object.values(s).map((x) => [`/live/${x.kind.name}`, x])), answers = [];
  const web = createServer(async (q, r) => {
    const path = q.url.split('?')[0]; if (!path.startsWith('/live/')) { page.emit('request', q, r); return; } if (by[path]) { void by[path].serve(q, r, `http://${q.headers.host}`); return; }
    let t = ''; for await (const c of q) t += c; const m = t ? JSON.parse(t) : {}, out = (v) => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(v)); };
    if (path === '/live/answer') { answers.push(m.decision); await press(s, m.id, String(m.ask), m.decision, 'baker').then(() => out({ ok: true }), (e) => out({ ok: false, error: e.message })); return; }
    if (path === '/live/opened') { out({ ok: true, data: opens.opened(m.id, m.at) }); return; } if (path === '/live/trial') out({ cards: cards(), opens: opens.list() }); else { r.writeHead(503); r.end(); }
  });
  const B = await new Promise((r) => web.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${web.address().port}`)));
  const TA = '.apane[data-thread="d1"] textarea.ta', PANE = (n) => `iframe.doc-page[src*="${n}.html"]`, CARD = '.apane[data-thread="d1"] .acard';
  const inn = (n, e) => js(`(() => { const f = [...document.querySelectorAll(${JSON.stringify(PANE(n))})].at(-1), d = f?.contentDocument, w = f?.contentWindow; return d ? ${e} : null; })()`);
  const card = (t) => until(() => js(`document.querySelector('${CARD}')?.textContent.includes(${JSON.stringify(t)})`), `the card ${t}`), hit = async (d, sel = CARD) => { await click(`${sel} [data-decide="${d}"]`); }, noCard = (what) => until(async () => !(await js(`!!document.querySelector('${CARD}')`)), what);
  const looked = (n, note) => until(() => inn(n, `d.querySelector('#say')?.textContent.includes(${JSON.stringify(note)}) && [...d.querySelectorAll('#say button')].some((x) => x.textContent === 'Accept')`), `the change laid over it in ${n}`, 30), said = (n) => inn(n, 'd.querySelector("#say").textContent');
  const point = (n) => until(() => inn(n, '(() => { const p = d.querySelector(".point"); if (!p) return null; const r = p.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, W: w.innerWidth, H: w.innerHeight }; })()'), `the mark in ${n}`, 30), inside = (p) => assert.ok(p.x >= -6 && p.y >= 0 && p.x + p.w <= p.W + 6 && p.y + p.h <= p.H + 6 && p.w > 8 && p.h > 8, JSON.stringify(p));
  const keeps = async (words) => { await type(words); assert.ok((await js(`document.querySelector('${TA}').value`)).endsWith(words), 'the keyboard stays in the chat'); assert.equal(await js(`document.activeElement === document.querySelector('${TA}')`), true); };
  const close = async () => { for (;;) { const n = await js('document.querySelectorAll("iframe.doc-page").length'); if (!n) return; await js('document.querySelector(".sd-h [aria-selected=true] .k-x")?.click()'); await until(async () => (await js('document.querySelectorAll("iframe.doc-page").length')) < n, 'one is closed'); } };
  const text = async (id) => (await s.doc.one(id)).delta.map((o) => (typeof o.insert === 'string' ? o.insert : '')).join(''), one = (r) => r.split('\n')[0], step = (t) => console.log(t);
  try {
    // three papers, each changed by the owner since, so that what the chat wants to change waits
    const lines = Array.from({ length: 60 }, (_, i) => ({ insert: `Step ${i + 1}: knead, rest and bake.\n` }));
    const plan = (await s.doc.make({ title: 'Pie plan', project: 'shop', delta: [{ insert: 'The oven is hot at six.\n' }, ...lines, { insert: 'Cakes' }, { insert: '\n', attributes: { header: 1 } }, { insert: 'Two cakes on Friday.\n' }] })).id;
    const row = (l) => Object.fromEntries(l.map((v, i) => [i, { v }])), costs = (await s.sheet.make({ title: 'Costs', project: 'shop', delta: [{ book: { tabs: [{ id: 't1', name: 'March', rows: 200, cols: 30, cells: { 0: row(['Flour', 40]), 1: row(['Butter', 25]) }, p: {} }, { id: 't2', name: 'April', rows: 200, cols: 30, cells: { 89: row(['', '', 'Total', 90]) }, p: {} }] } }] })).id;
    const drawn = await s.design.one(one(await tool('design', { do: 'make', title: 'Draft', frames: [screen(), { ...screen(), name: 'Paid', x: 3000 }] }))), order = (await s.design.make({ title: 'Order screen', project: 'shop', delta: drawn.delta })).id;
     

    await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (['/', '/phone.html'].includes(location.pathname)) { localStorage.setItem('bakery.settings.v1', JSON.stringify({ text: 'plain', win: localStorage.getItem('trial.win') ?? 'glass', sound: false })); (${inPage})(); }` });
    await go(`${B}/`); await until(() => js('!!document.querySelector("[data-thread=d1]")'), 'the chat'); await click('[data-thread="d1"]'); await until(() => js(`!!document.querySelector('${TA}')`), 'its bar');

    // ---- open at a place: the page goes there and marks it, and the owner's words and what they picked stay
    await click(TA); await keeps('Look at '); assert.match(await tool('doc', { do: 'open', id: plan, at: 'Cakes' }), /./); inside(await point('docs')); await shot('open-document'); assert.ok(await inn('docs', 'd.querySelector("#scroll").scrollTop > 200')); await keeps('the plan');
    await inn('docs', '(() => { const e = [...d.querySelectorAll("#ed .ql-editor p")].find((x) => x.textContent.startsWith("Step 58")); w.getSelection().setBaseAndExtent(e.firstChild, 0, e.firstChild, 7); return true; })()'); await click(TA);
    const SEES = (re) => until(async () => { const t = await tool('doc', { do: 'screen' }); return re.test(t) && t; }, String(re)); step(await SEES(new RegExp(`bakery_doc \\| ${plan} \\| Pie plan \\| in front \\| picked: "?Step 58`)));
    await tool('doc', { do: 'open', id: plan, at: 'The oven is hot' }); inside(await point('docs')); await until(() => inn('docs', 'd.querySelector("#scroll").scrollTop < 100'), 'up again'); assert.match(await tool('doc', { do: 'screen' }), /Step 58/, 'what they picked stays'); await keeps(' again'); await until(async () => !(await inn('docs', '!!d.querySelector(".point")')), 'the mark goes by itself');
    await assert.rejects(tool('doc', { do: 'open', id: plan, at: 'Bagels' }), /not in it/); step('document: open, picked');
    // ---- a document: the card, Look, Accept on the card, which the page that looks hears; the chat hears it with its next call
    const wrote = await tool('doc', { do: 'change', id: plan, edits: [{ find: 'hot at six', put: 'hot at five' }], note: 'An hour earlier' }); assert.match(wrote, /waits/); await card('An hour earlier'); assert.equal(await js(`document.querySelectorAll('${CARD}').length`), 1); await nap(400); await shot('card-dark');
    step(await js(`document.querySelector('${CARD}').innerText`)); await hit('look'); await looked('docs', 'An hour earlier'); await nap(400); await shot('look-document');
    await js('document.documentElement.dataset.win = "paper"'); await nap(400); await shot('card-light'); await js('document.documentElement.dataset.win = "glass"');
    await hit('action:accept'); await noCard('the card goes'); await until(async () => (await text(plan)).startsWith('The oven is hot at five.'), 'it is in'); await until(async () => !/An hour earlier/.test(await said('docs')), 'the look is over'); await until(() => inn('docs', 'd.querySelector("#ed").textContent.includes("hot at five")'), 'the page has it');
    assert.match(await tool('sheet', { do: 'list' }), new RegExp(`accepted your change to the document "Pie plan" \\(${plan}\\): An hour earlier`)); assert.doesNotMatch(await tool('doc', { do: 'list' }), /accepted/); step('document: accepted');
    // answered in the window: the card goes
    await tool('doc', { do: 'change', id: plan, edits: [{ find: 'Two cakes', put: 'Nine cakes' }], note: 'More cakes' }); await card('More cakes'); await hit('look'); await looked('docs', 'More cakes'); await inn('docs', '([...d.querySelectorAll("#say button")].find((x) => x.textContent === "Refuse").click(), true)'); await noCard('refused in the window'); assert.ok((await text(plan)).includes('Two cakes'));
    assert.match(await tool('doc', { do: 'change', id: plan, edits: [{ find: 'Two cakes', put: 'Nine cakes' }] }), /refused[^]*Nothing was changed now/); await nap(1200); assert.equal(cards().length, 0); step('document: refused, and not made again');

    // ---- open a sheet and a design at a place
    await close();
    await tool('sheet', { do: 'open', id: costs, at: 'April!C90:D90' }); { const p = await point('sheets'); await shot('open-sheet'); inside(p); step(`sheet mark ${JSON.stringify(p)}`); } await keeps(' and the costs'); await SEES(new RegExp(`bakery_sheet \\| ${costs} \\| Costs`)); step(await tool('sheet', { do: 'screen' }));
    await tool('sheet', { do: 'open', id: costs, at: 'March!B2' }); { const p = await point('sheets'); await shot('open-sheet-cell'); inside(p); step(`cell mark ${JSON.stringify(p)}`); } await keeps('.');
    await close(); await click(TA); await tool('design', { do: 'open', id: order, at: 'Paid' }); inside(await point('designs')); await shot('open-design'); await keeps(' Good'); step(await tool('design', { do: 'screen' }));

    // ---- a sheet, refused on the card without a look; and a design, looked at and accepted
    await tool('sheet', { do: 'change', id: costs, changes: [{ at: 'March!B1', rows: [[44]] }], note: 'Flour went up' }); await card('Flour went up'); await hit('look'); await looked('sheets', 'Flour went up'); await nap(500); await shot('look-sheet'); await hit('action:refuse'); await noCard('refused'); assert.equal((await s.sheet.one(costs)).delta[0].book.tabs[0].cells[0][1].v, 40); assert.match(await tool('sheet', { do: 'list' }), /refused your change to the sheet "Costs"/); step('sheet: refused');
    await tool('design', { do: 'change', id: order, change: [{ id: /^(\w+) \| Order \|/m.exec(await tool('design', { do: 'read', id: order }))[1], name: 'Order now' }], note: 'A clearer name' }); await card('A clearer name'); await hit('look'); await looked('designs', 'A clearer name'); await nap(500); await shot('look-design'); await hit('action:accept'); await noCard('accepted'); assert.match(JSON.stringify((await s.design.one(order)).delta), /Order now/); assert.match(await tool('design', { do: 'list' }), /accepted your change to the design/); step('design: accepted');

    // ---- the owner's own pick in a sheet and a design, in the names that change and open use
    await SEES(/bakery_sheet[^\n]*picked: March!B1/).catch(async () => { throw new Error(await tool('doc', { do: 'screen' }) + await inn('sheets', 'd.querySelector("#at").value + d.querySelector("#say").textContent')); }); step(await tool('doc', { do: 'screen' }));

    // ---- the other four, at a place
    await close(); await click(TA);
    const four = { board: ['boards', { title: 'Way', shapes: Array.from({ length: 12 }, (_, i) => ({ name: `s${i}`, text: `Stop ${i}` })), arrows: Array.from({ length: 11 }, (_, i) => ({ from: `s${i}`, to: `s${i + 1}` })) }, 's11'], slide: ['slides', { title: 'Talk', slides: ['One', 'Two', 'Three'].map((title) => ({ layout: 'title', title })) }, null], model: ['solids', { title: 'Foot', parts: [{ name: 'plate', kind: 'box', size: [40, 40, 4] }, { name: 'post', kind: 'box', size: [6, 6, 30], at: [0, 0, 17] }] }, 'post'] };
    for (const [kind, [name, make, at]] of Object.entries(four)) {
      const id = one(await tool(kind, { do: 'make', ...make })), to = at ?? slidesOf(deckOf((await s.slide.one(id)).delta))[2].id;
      await tool(kind, { do: 'open', id, at: to }); const p = await point(name); await shot(`open-${name}`); step(`${kind} at ${to}: ${JSON.stringify(p)}`); inside(p); await keeps('.'); await close();
    }
    { const f = join(FILES, 'loaves.csv'); writeFileSync(f, `shop,pieces\n${Array.from({ length: 500 }, (_, i) => `Shop ${i + 1},${i}`).join('\n')}\n`); const id = (await s.data.make({ title: 'Loaves', project: 'shop', delta: [{ look: { files: [await s.data.files.add(f)] } }] })).id; await tool('data', { do: 'open', id, at: 'pieces, row 300' }); const p = await point('data'); await shot('open-data'); step(`data: ${JSON.stringify(p)}`); inside(p); await keeps('.'); await close(); }

    // ---- Needs You has it too, and the phone
    await tool('doc', { do: 'change', id: plan, edits: [{ find: 'Two cakes', put: 'Three cakes' }], note: 'One more cake' }); await card('One more cake'); await until(() => js('/1\\s*need you/.test(document.body.textContent)'), 'it counts');
    const NEEDS = '.win[data-id="needs"]', needs = (e) => js(`(() => { const d = document.querySelector('${NEEDS} iframe')?.contentDocument; return d ? ${e} : null; })()`), up = (z) => js(`document.querySelector('${NEEDS}').style.zIndex = '${z}'`); await until(() => needs('/One more cake/.test(d.body.innerText)'), 'it stands in Needs You'); step(await needs('d.body.innerText')); await close();
    await up(9999); await nap(300); await shot('needs-you'); await up(''); await needs('([...d.querySelectorAll("button")].find((x) => x.textContent === "Look").click(), true)'); await looked('docs', 'One more cake'); step('Needs You: Look');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await go(`${B}/phone.html`); await js(way('[data-go=needs]')); await until(() => js('!!document.querySelector(".acard")'), 'the card in Needs You'); await nap(500); await shot('phone-needs'); step(await js('document.querySelector(".acard").innerText')); assert.equal(await js('!!document.querySelector(".acard [data-decide=look]")'), false);
    await js('document.querySelector("[data-chat=d1]").click()'); await until(() => js('!!document.querySelector(".apane .acard")'), 'the card in the chat'); await nap(800); await shot('phone-chat');
    await js('document.querySelector(".apane .acard [data-decide=\'action:accept\']").click()'); await until(async () => (await text(plan)).includes('Three cakes'), 'accepted on the phone, no window open'); await until(async () => !(await js('!!document.querySelector(".acard")')), 'the card goes'); assert.deepEqual(answers, ['action:accept', 'action:refuse', 'action:accept', 'action:accept']);
    console.log('PAPERS AGENT OK');
  } catch (e) { await shot('papers-agent-failed'); throw e; } finally { endAll(); web.close(); web.closeAllConnections(); page.close?.(); for (const d of [DIR, FILES]) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
