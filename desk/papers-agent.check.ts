// node --test desk/papers-agent.check.ts: a change that waits as a card, Accept and Refuse without a window, what the chat hears of it, places, and what is on the screen. All seven kinds, on real stores.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { endAll } from './data-files.ts';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { boardsIn } from './boards.ts';
import { dataIn } from './data.ts';
import { designsIn } from './designs.ts';
import { docsIn } from './docs.ts';
import { agentDo } from './docs-agent.ts';
import { opensBook } from './docs-open.ts';
import { ownerOnly } from './answered.ts';
import { mcpReply } from './engine/server/mcp.ts';
import { TOOL_LIST } from './engine/server/tools.ts';
import { cardsOf, hear, placeIn, press, screenOf } from './papers-agent.ts';
import type { Msg, Stores } from './papers-agent.ts';
import { sheetsIn } from './sheets.ts';
import { sheetDo } from './sheets-agent.ts';
import { slidesIn } from './slides.ts';
import { bodiesOf, modelsIn } from './solids.ts';
import { designsDo } from './designs-agent.ts';
import { boardDo } from './board-agent.ts';
import { slidesDo } from './slides-agent.ts';
import { modelDo } from './solids-agent.ts';
import { text } from '../client/docs-core.ts';
import { bookOf } from '../client/sheets-core.ts';
import { deckOf, slidesOf } from '../client/deck-core.ts';
import { itemsOf } from '../client/design-core.ts';

const DIR = mkdtempSync(join(tmpdir(), 'papers-agent-')); after(() => { endAll(); rmSync(DIR, { recursive: true, force: true }); });
let clock = Date.parse('2027-01-10T10:00:00Z'); const now = () => clock, none = { out: async () => null, pick: async () => [] } as any;
const s: Stores = { doc: docsIn(DIR, now), sheet: sheetsIn(DIR, now), data: dataIn(DIR, none, now), board: boardsIn(DIR, none, now), slide: slidesIn(DIR, none, now), model: modelsIn(DIR, none, now), design: designsIn(DIR, none, now) } as any;
const all = Object.values(s), chat = 'c1', who = { chat, by: 'Rye', project: 'Shop' }, of = (c: string) => ({ c1: 'Shop', c2: 'Shop', c3: 'Farm' })[c], cards = (c = chat) => cardsOf(s, of, 'the-baker').get(c) ?? [];
// As a page calls it.
const web = createServer((q, r) => { void s[q.url!.slice(1) as Msg].serve(q, r, 'http://desk'); }); await new Promise<void>((r) => { web.listen(0, '127.0.0.1', r); }); web.unref();
const act = async (k: Msg, b: object) => { const r = await fetch(`http://127.0.0.1:${(web.address() as AddressInfo).port}/${k}`, { method: 'POST', headers: { origin: 'http://desk', 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((x) => x.json()) as any; if (!r.ok) throw new Error(r.error); return r.data; };
const say = (b: Record<string, unknown>, run: () => Promise<string>, c = chat) => hear(all, c, b, run, of(c));
const doc = (b: Record<string, unknown>, c = chat) => say(b, () => agentDo(s.doc, b, { ...who, chat: c }), c);
const mine = (words: string, project = 'Shop') => s.doc.make({ title: 'Plan', project, delta: [{ insert: words }] });
const waits = async (words = 'The oven is hot.\n', find = 'hot', put = 'cold') => { const { id } = await mine(words); assert.match(await doc({ do: 'change', id, edits: [{ find, put }], note: 'Cooler' }), /waits/); return id; };

test('one card for each paper and chat, with the title and the note; a second change goes on from the first', async () => {
  const id = await waits(); let l = cards().filter((c) => c.paper!.id === id); assert.equal(l.length, 1);
  assert.deepEqual({ ...l[0]!, id: '' }, { id: '', kind: 'paper', title: 'Plan', command: 'Cooler', actions: [{ id: 'accept', label: 'Accept', ok: true }, { id: 'refuse', label: 'Refuse', ok: false }], paper: { kind: 'doc', id } });
  await doc({ do: 'change', id, edits: [{ find: 'oven', put: 'stove' }], note: 'Both' }); l = cards().filter((c) => c.paper!.id === id); assert.equal(l.length, 1); assert.equal(l[0]!.command, 'Both');
  assert.ok(ownerOnly(l[0]!.id), 'no tool of an agent answers it'); assert.equal(cards('c2').length, 0); assert.equal(cards('c3').length, 0);
  await press(s, chat, l[0]!.id, 'action:accept', ''); assert.equal(text((await s.doc.one(id)).delta), 'The stove is cold.'); assert.equal(cards().length, 0);
  await assert.rejects(press(s, chat, l[0]!.id, 'action:accept', ''), /gone/); await doc({ do: 'list' });
});

test('Accept without a window goes onto what the owner wrote meanwhile, keeps a version, and is the owner\'s save', async () => {
  const id = await waits(), d = await s.doc.one(id), [c] = cards();
  await s.doc.save({ id, rev: d.rev, delta: [{ insert: 'Dear all. The oven is hot.\n' }] }); await press(s, chat, c!.id, 'action:accept', '');
  const n = await s.doc.one(id); assert.equal(text(n.delta), 'Dear all. The oven is cold.'); assert.equal(n.by, ''); assert.equal((await s.doc.versions(id)).length > 0, true); await doc({ do: 'list' });
});

test('only the owner\'s two answers count, only on the chat\'s own card', async () => {
  const id = await waits(), [c] = cards(); for (const how of ['allow', 'accept', 'deny', undefined]) await assert.rejects(press(s, chat, c!.id, how, ''), /no such answer/);
  await assert.rejects(press(s, 'c2', c!.id, 'action:accept', ''), /gone/); assert.equal(cards().length, 1);
  await act('doc', { op: 'drop', id }); assert.equal(cards().length, 0, 'a deleted one asks nothing'); await assert.rejects(press(s, chat, c!.id, 'action:accept', ''), /gone/);
});

test('the chat hears it once, with title and id; a refused change is not made again unseen', async () => {
  const id = await waits(), [c] = cards(); await press(s, chat, c!.id, 'action:refuse', '');
  const again = await doc({ do: 'change', id, edits: [{ find: 'hot', put: 'cold' }], note: 'Cooler' }); assert.match(again, new RegExp(`refused your change to the document "Plan" \\(${id}\\): Cooler`)); assert.match(again, /Nothing was changed now/); assert.equal(cards().length, 0);
  assert.doesNotMatch(await doc({ do: 'list' }), /refused/); assert.match(await doc({ do: 'change', id, edits: [{ find: 'oven', put: 'stove' }] }), /waits/, 'told, it may change it anew');
  await press(s, chat, cards()[0]!.id, 'action:accept', ''); assert.match(await say({ do: 'list' }, () => sheetDo(s.sheet, { do: 'list' }, who)), /accepted your change to the document/, 'by any of the tools');
  const t = await waits(); await press(s, chat, cards()[0]!.id, 'action:refuse', ''); await assert.rejects(doc({ do: 'read', id: 'x' }), /No such document[^]*refused/); assert.doesNotMatch(await doc({ do: 'read', id: t }), /refused/);
  assert.equal(JSON.stringify(s.doc.shown(await s.doc.one(t))).includes('told'), false, 'a page never sees it');
});

test('the window\'s own Accept and Refuse tell it too', async () => {
  const id = await waits(), d = await s.doc.one(id); await s.doc.save({ id, rev: d.rev, delta: [{ insert: 'The oven is cold.\n' }], settle: d.asks![0]!.id, keep: true }); assert.equal(cards().length, 0); assert.match(await doc({ do: 'list' }), /accepted/);
});

test('a sheet: the steps are what is accepted, and another chat\'s change still waits', async () => {
  const { id } = await s.sheet.make({ title: 'Costs', project: 'Shop', delta: [{ book: { tabs: [{ id: 't1', name: 'Costs', rows: 50, cols: 10, cells: { 0: { 0: { v: 'Flour' } } }, p: {} }] } }] });
  const go = (c: string, at: string, v: number) => say({ do: 'change', id }, () => sheetDo(s.sheet, { do: 'change', id, changes: [{ at, rows: [[v]] }] }, { ...who, chat: c }), c); await go('c1', 'B1', 3); await go('c2', 'C1', 4);
  await press(s, 'c1', cards()[0]!.id, 'action:accept', ''); const cells = bookOf((await s.sheet.one(id)).delta).tabs[0]!.cells[0]!; assert.equal(cells[1]!.v, 3); assert.equal(cells[2], undefined); assert.equal(cards('c2').length, 1);
  await press(s, 'c2', cards('c2')[0]!.id, 'action:refuse', ''); await go('c1', 'D1', 1); assert.match(await say({ do: 'list' }, async () => '', 'c2'), /refused your change to the sheet "Costs"/); await press(s, 'c1', cards()[0]!.id, 'action:refuse', ''); await say({ do: 'list' }, async () => '');
});

test('the other kinds are accepted the same way', async () => {
  const board = (await s.board.make({ title: 'B', project: 'Shop', delta: [{ board: [{ id: 'dough', k: 'box', w: 100, h: 50, text: 'Dough' }] }] })).id, slide = (await s.slide.make({ title: 'S', project: 'Shop' })).id, model = (await s.model.make({ title: 'M', project: 'Shop', delta: [{ parts: [{ id: 'plate', k: 'box', w: 10, d: 10, h: 10 }] }] })).id, design = (await s.design.make({ title: 'D', project: 'Shop', delta: [{ design: [{ id: 'f1', k: 'frame', name: 'Sign in', w: 390, h: 844 }] }] })).id;
  await boardDo(s.board as any, { do: 'change', id: board, shapes: [{ name: 'oven', text: 'Oven' }] }, who); await slidesDo(s.slide as any, { do: 'change', id: slide, slides: [{ layout: 'title', title: 'New one' }] }, who); await modelDo(s.model as any, { do: 'change', id: model, parts: [{ name: 'foot', kind: 'box', size: [5, 5, 5] }] }, who, bodiesOf(DIR)); await designsDo(s.design as any, { do: 'change', id: design, change: [{ id: 'f1', name: 'Log in' }] }, who);
  assert.deepEqual(cards().map((c) => c.paper!.kind).sort(), ['board', 'design', 'model', 'slide']); for (const c of cards()) await press(s, chat, c.id, 'action:accept', '');
  assert.match(JSON.stringify((await s.board.one(board)).delta), /Oven/); assert.match(JSON.stringify((await s.slide.one(slide)).delta), /New one/); assert.match(JSON.stringify((await s.model.one(model)).delta), /foot/); assert.equal(itemsOf((await s.design.one(design)).delta)[0]!.name, 'Log in');
  assert.equal((await say({ do: 'list' }, async () => '')).match(/accepted/g)!.length, 4);

  assert.deepEqual(await placeIn(s.board, board, 'Dough'), { ids: ['dough'] }); await assert.rejects(placeIn(s.board, board, 'cake'), /There is no shape cake/);
  const first = slidesOf(deckOf((await s.slide.one(slide)).delta))[0]!.id; assert.deepEqual(await placeIn(s.slide, slide, first), { ids: [first] }); assert.deepEqual(await placeIn(s.model, model, 'plate, foot'), { ids: ['plate', 'foot'] }); assert.deepEqual(await placeIn(s.design, design, 'log in'), { ids: ['f1'] });
});

test('places in words, cells, columns and rows; what is not there is an error', async () => {
  const d = (await mine('Costs\nFlour is 3.\n')).id; assert.deepEqual(await placeIn(s.doc, d, '# Costs'), { words: 'Costs' }); await assert.rejects(placeIn(s.doc, d, 'Sugar'), /These words are not in it/); await assert.rejects(placeIn(s.doc, d, ''), /at is/);
  const sheet = (await s.sheet.make({ title: 'T', project: 'Shop', delta: [{ book: { tabs: [{ id: 't1', name: 'Costs', rows: 50, cols: 10, cells: {}, p: {} }, { id: 't2', name: 'My tab', rows: 50, cols: 10, cells: {}, p: {} }, { id: 't3', name: 'Old', rows: 5, cols: 5, cells: {}, p: { hide: true } }] } }] })).id, at = (w: string) => placeIn(s.sheet, sheet, w);
  assert.deepEqual(await at('B2:C9'), { tab: 't1', box: [1, 1, 8, 2] }); assert.deepEqual(await at('my tab'), { tab: 't2' }); assert.deepEqual(await at("'My tab'!$A$1"), { tab: 't2', box: [0, 0, 0, 0] }); await assert.rejects(at('Nope!A1'), /There is no tab Nope/); await assert.rejects(at('A60'), /outside/); await assert.rejects(at('Old!A1'), /hidden/);
  assert.equal(s.sheet.kind.say((await s.sheet.one(sheet)).delta, { tab: 't2', box: [1, 1, 8, 2] }), 'My tab!B2:C9');
  const files = mkdtempSync(join(tmpdir(), 'papers-files-')); after(() => rmSync(files, { recursive: true, force: true })); writeFileSync(join(files, 'loaves.csv'), 'shop,pieces\nNorth,3\nSouth,4\n'); const src = await (s.data as any).files.add(join(files, 'loaves.csv')), data = (await s.data.make({ title: 'L', project: 'Shop', delta: [{ look: { files: [src] } }] })).id;
  assert.deepEqual(await placeIn(s.data, data, 'Shop, row 2'), { col: 'shop', row: 2 }); assert.deepEqual(await placeIn(s.data, data, 'row 1'), { row: 1 }); assert.deepEqual(await placeIn(s.data, data, 'pieces'), { col: 'pieces' }); await assert.rejects(placeIn(s.data, data, 'price'), /There is no column price/); await assert.rejects(placeIn(s.data, data, 'row 9'), /There are 2 rows/);
});

test('a want carries its place, and the last one counts', async () => {
  let kept: any[] = []; const b = opensBook({ rows: [], save: (r) => { kept = structuredClone(r); }, near: () => false }); await b.ask(chat, 'd1', 'doc', { words: 'a' }); await b.ask(chat, 'd1', 'doc', { words: 'b' }); assert.deepEqual(kept.map((w) => w.at), [{ words: 'b' }]); await b.ask(chat, 'd1'); assert.equal(kept[0].at, undefined);
});

test('what the owner has before them: own project only, in the words of the tools, gone with the page, never on the disk', async () => {
  const a = (await mine('Costs\n')).id, farm = (await mine('Hay\n', 'Farm')).id, sheet = (await s.sheet.make({ title: 'Seen', project: 'Shop', delta: [{ book: { tabs: [{ id: 't1', name: 'Costs', rows: 50, cols: 10, cells: {}, p: {} }] } }] })).id;
  assert.match(screenOf(s, 'Shop'), /^No paper/); const see = (k: Msg, b: object) => act(k, { op: 'seen', ...b });
  await see('doc', { win: 'w1', id: a, picked: { words: 'Costs' }, hot: true }); clock += 100; await see('sheet', { win: 'w2', id: sheet, picked: { tab: 't1', box: [1, 1, 8, 2] }, hot: true }); await see('doc', { win: 'w3', id: farm, picked: null, hot: false });
  assert.equal(screenOf(s, 'Shop'), `bakery_sheet | ${sheet} | Seen | in front | picked: Costs!B2:C9\nbakery_doc | ${a} | Plan | picked: "Costs"`); assert.match(screenOf(s, 'Farm'), /Plan \| in front$/);
  await see('sheet', { win: 'w2', id: '' }); assert.doesNotMatch(screenOf(s, 'Shop'), /Seen/); clock += 11_000; assert.match(screenOf(s, 'Shop'), /^No paper/);
  assert.equal(readdirSync(join(DIR, 'docs', a)).join(), 'doc.json'); assert.doesNotMatch(readFileSync(join(DIR, 'docs', a, 'doc.json'), 'utf8'), /picked/);
});

test('the Baker changes papers as itself, and its card stands in its own chat', async () => {
  const { id } = await mine('One\n'); await act('doc', { op: 'agent', do: 'change', id, edits: [{ find: 'One', put: 'Two' }] }); assert.equal(cards('the-baker').length, 1); await press(s, 'the-baker', cards('the-baker')[0]!.id, 'action:refuse', 'the-baker'); assert.match(await act('doc', { op: 'agent', do: 'list' }), /refused/);
});

test('each paper tool knows screen and at, and the small address lets every tool of the list through', async () => {
  const l = TOOL_LIST.filter((t) => /_(doc|sheet|data|board|slides|3d|design)$/.test(t.name)) as any[]; assert.equal(l.length, 7); for (const t of l) { assert.ok(t.inputSchema.properties.do.enum.includes('screen'), t.name); assert.ok(t.inputSchema.properties.at, t.name); assert.match(t.description, /at: [^$]+; open goes there/); }
  for (const t of TOOL_LIST) assert.match(JSON.stringify(await mcpReply({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: t.name, arguments: {} } }, async (n) => ({ text: `ran ${n}` }))), new RegExp(`ran ${t.name}`));
});
