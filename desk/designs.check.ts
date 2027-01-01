// node --test desk/designs.check.ts: the designs, what a chat may do with them, and the way in and out. Made-up designs only: a bakery.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { itemsOf, partOf } from '../client/design-core.ts';
import type { BoardWho } from './board-agent.ts';
import { pngOf } from './board-picture.ts';
import { designsDo } from './designs-agent.ts';
import { plainPath, shotOf } from './designs-files.ts';
import { designsIn, framesOf } from './designs.ts';
import type { DesignPapers } from './designs.ts';
import { card, desktop, phone } from './e2e/design-samples.ts';

const DIR = mkdtempSync(join(tmpdir(), 'designs-')); after(() => { rmSync(DIR, { recursive: true, force: true }); });
const files: Record<string, Buffer> = {}, book = (n: string): DesignPapers => designsIn(join(DIR, n), { out: async () => ({ name: 'loaf.svg', data: files['loaf.svg']! }) }), who: BoardWho = { chat: 'c1', by: 'Helper', project: 'shop', open: async () => 'screen', file: async (p) => { if (!files[p]) throw new Error('That file is outside this space'); return { name: p, data: files[p]! }; } };
const id = (s: string) => s.split('\n')[0]!, LOAF = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#f1e4d0"/><circle cx="150" cy="100" r="70" fill="#8a4b20"/></svg>'; files['loaf.svg'] = Buffer.from(LOAF);
const EVIL = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100" onload="fetch(1)"><script>fetch("https://evil.example/a")</script><foreignObject width="9" height="9"><iframe src="https://evil.example/b"/></foreignObject><image href="https://evil.example/c.png" width="9" height="9"/><use xlink:href="https://evil.example/d.svg#x"/><style>@import url(https://evil.example/e.css); rect{fill:url(https://evil.example/f)}</style><rect width="200" height="100" fill="#187f38" onclick="alert(1)"/></svg>';

test('a chat makes a screen in three looks with one call, reads it, takes its picture and its code', async () => {
  const d = book('a'), made = await designsDo(d, { do: 'make', title: 'Order screen', frames: [{ ...phone('loaf.svg'), looks: ['plain', 'night', 'berry'] }] }, who), n = id(made), one = await d.one(n), l = framesOf(itemsOf(one.delta));
  assert.match(made, /\nMade: Order screen\n.* \| Order, Plain \| 390 × 844 \| .*\n.* \| Order, Night \| .*\n.* \| Order, Berry \| /); assert.equal(l.length, 3); assert.ok(l[1]!.x >= l[0]!.x + l[0]!.w && l[1]!.y === l[0]!.y, 'beside each other'); assert.ok(!/do not fit|Outside/.test(made), made);
  const t = await designsDo(d, { do: 'read', id: n }, who); assert.match(t, /^Title: Order screen\nChanged: .*\nPicked by the owner: none yet\nLooks:\n/); assert.match(t, /Harbour Bakery/); assert.match(await designsDo(d, { do: 'list' }, who), / \| Order screen \| .* \| 3 frames$/); assert.equal(await designsDo(d, { do: 'list' }, { ...who, project: 'other' }), 'No designs in this project'); await assert.rejects(designsDo(d, { do: 'read', id: n }, { ...who, project: 'other' }), /No such design/); assert.match(await designsDo(d, { do: 'open', id: n }, who), /on the owner's screen/);
  for (const [name, b] of [['all', {}], ['one', { frame: l[1]!.id }]] as const) { const t0 = performance.now(), s = await designsDo(d, { do: 'picture', id: n, ...b }, who), png = Buffer.from(/^data:image\/png;base64,([A-Za-z0-9+/=]+)\nTitle: Order screen/.exec(s)![1]!, 'base64'); console.log(`picture of ${name}: ${png.length} bytes in ${Math.round(performance.now() - t0)} ms`); assert.ok(png.length <= 360_000); if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, `chat-design-${name}.png`), png); }
  const code = await designsDo(d, { do: 'code', id: n, frame: l[0]!.id }, who); assert.match(code, /<header/); assert.match(code, /display: ?flex/); assert.match(code, /Pictures in it: [0-9a-f]{12}\.png/); assert.ok(!/<script|https?:\/\/(?!www\.w3\.org)/.test(code)); const pic = /([0-9a-f]{12}\.png)/.exec(code)![1]!; assert.match(await designsDo(d, { do: 'picture', id: n, picture: pic }, who), /^data:image\/png/);
});
test('what does not fit and what lies outside is said in every answer', async () => {
  const d = book('b'), made = await designsDo(d, { do: 'make', title: 'Tight', frames: [{ name: 'Card', w: 200, h: 100, box: [{ text: 'Eighteen hours for a sourdough, four for a roll, and a queue at seven', x: 0, y: 0, w: 80, h: 20 }, { text: 'Out', x: 400, y: 10 }] }] }, who), one = id(made); assert.match(made, /Words that do not fit: "Eighteen/); assert.match(made, /Outside its frame: "Out"/);
  for (const b of [{ do: 'read' }, { do: 'picture' }, { do: 'code' }]) assert.match(await designsDo(d, { ...b, id: one }, who), /Outside its frame: "Out"/, b.do);
});
test('a chat changes its own; the design the owner worked on waits for them', async () => {
  const d = book('c'), n = id(await designsDo(d, { do: 'make', title: 'Card', frames: [card()] }, who)), word = async () => itemsOf((await d.one(n)).delta).find((s) => s.text.startsWith('Mara'))!, w = await word();
  assert.match(await designsDo(d, { do: 'change', id: n, change: [{ id: w.id, text: 'Mara Lind, baker' }] }, who), /^Changed/); assert.equal((await word()).text, 'Mara Lind, baker'); assert.equal(await designsDo(d, { do: 'change', id: n, change: [{ id: w.id, text: 'Mara Lind, baker' }] }, who), 'Nothing is different');
  const one = await d.one(n); await d.save({ id: n, rev: one.rev, delta: partOf(itemsOf(one.delta).map((s) => (s.id === w.id ? { ...s, text: 'Mara' } : s))) }); assert.match(await designsDo(d, { do: 'change', id: n, change: [{ id: w.id, size: 30 }], note: 'Bigger' }, who), /^It waits in Design for the owner to accept or refuse/); assert.deepEqual([(await word()).text, (await d.one(n)).asks!.length], ['Mara', 1]); assert.match(await designsDo(d, { do: 'read', id: n }, who), /with your change, which waits/); assert.ok(!(await designsDo(d, { do: 'read', id: n }, { ...who, chat: 'c2' })).includes('which waits'));
});
test('what a chat gets wrong is said, and nothing is written', async () => {
  const d = book('d'), no = (b: Record<string, unknown>, why: RegExp) => assert.rejects(designsDo(d, { do: 'make', ...b }, who), why);
  await no({}, /Give frames, or a file/); await no({ frames: [card()], file: 'loaf.svg' }, /not both/); await no({ frames: [{ name: 'x', size: 'phone', col: [{ picture: '../../etc/passwd' }] }] }, /outside this space/); await no({ file: '/etc/passwd' }, /outside this space/); await assert.rejects(designsDo(d, { do: 'spin' }, who), /No such design/); assert.equal(d.list().length, 0);
});
test('a picture and an SVG come in as a picture; nothing in one runs or asks for anything', async () => {
  const s = await shotOf(Buffer.from(EVIL)); assert.equal(s.data.toString('latin1', 1, 4), 'PNG'); assert.deepEqual([s.w, s.h], [200, 100]); assert.ok(!s.data.includes('evil')); await assert.rejects(shotOf(Buffer.from('hello')), /This is not a/); await assert.rejects(shotOf(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><g>')), Error);
  const box = 'xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>', drawn = await shotOf(Buffer.from(`\ufeff<?xml version="1.0"?>\n<!-- by a <svg width="9000"> program -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg ${box}`)); assert.deepEqual([drawn.w, drawn.h], [40, 20], 'as drawing programs write it');
  const from = performance.now(); await assert.rejects(shotOf(Buffer.from(`<svg ${'<svg '.repeat(9e5)}`)), /valid \.svg/); assert.ok(performance.now() - from < 2000, 'a file that never ends its tag does not hold the desk');
  const png = await pngOf(LOAF, 300), t = await shotOf(png); assert.deepEqual([t.w, t.h], [300, 200]);
});
test('a path is told in plain steps, arcs too', () => {
  const nums = (p: string) => p.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number), p = plainPath('M10 0A10 10 0 0 1 0 10'), n = nums(p); assert.ok(!/[Aa]/.test(p), p); assert.ok(Math.abs(n.at(-2)!) < 0.01 && Math.abs(n.at(-1)! - 10) < 0.01, p); assert.ok(!/[a-z]/.test(plainPath('m1 1l2 2h3v4z').replace(/[zm]/g, '')), 'no steps that go from the last place');
});
test('the way in and out: every kind of file, a card of a chat, the phone and its pick', async () => {
  const d = book('f'), s = createServer((q, r) => { void d.serve(q, r, 'http://desk'); }); after(() => { s.closeAllConnections(); s.close(); }); await new Promise<void>((ok) => { s.listen(0, '127.0.0.1', ok); }); const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}/live/designs`, post = async (q: string, body: Buffer | string, type = 'application/json', origin = 'http://desk') => (await fetch(at + q, { method: 'POST', headers: { 'content-type': type, origin }, body: body as string })).json() as Promise<any>;
  const n = id(await designsDo(d, { do: 'make', title: 'Order', frames: [{ ...phone('loaf.svg'), looks: ['plain', 'night'] }, desktop('loaf.svg')] }, who)), l = framesOf(itemsOf((await d.one(n)).delta));
  for (const [as, type, start] of [['png', 'image/png', '\x89PNG'], ['svg', 'image/svg+xml', '<?xml'], ['pdf', 'application/pdf', '%PDF'], ['html', 'text/html', '<!doctype'], ['md', 'text/markdown', '# Order']] as const) { const r = await fetch(`${at}?id=${n}&as=${as}&frame=${l[1]!.id}`), b = Buffer.from(await r.arrayBuffer()); assert.equal(r.status, 200, as); assert.ok(r.headers.get('content-type')!.startsWith(type), `${as}: ${r.headers.get('content-type')}`); assert.ok(b.toString('latin1', 0, 20).toLowerCase().startsWith(start.toLowerCase()), as); if (as !== 'png' && as !== 'pdf') assert.ok(!/<script|evil/.test(b.toString()), as); if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, `order.${as}`), b); }
  const all = Buffer.from(await (await fetch(`${at}?id=${n}&as=pdf`)).arrayBuffer()); assert.equal(all.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g)?.length, 3, 'a page for each frame'); if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, 'order-all.pdf'), all);
  const view = await (await fetch(`${at}?id=${n}&view&at=1`)).json() as any; assert.deepEqual([view.count, view.at, view.name, view.w, view.h, view.pick], [3, 1, l[1]!.it.name, 390, 844, false]); assert.match(view.svg, /^<svg/); assert.ok(view.svg.includes('<text x=') && !view.svg.includes('<tspan'), 'Finder leaves a tspan where it likes'); assert.equal((await fetch(`${at}?id=${n}&view&at=1&rev=${view.rev}`)).status, 204);
  assert.ok((await post('', JSON.stringify({ op: 'pick', id: n, frame: view.id, on: true }))).ok); assert.equal((await (await fetch(`${at}?id=${n}&view&at=1`)).json() as any).pick, true); await post('', JSON.stringify({ op: 'pick', id: n, frame: l[0]!.id, on: true })); assert.deepEqual(itemsOf((await d.one(n)).delta).filter((x) => x.pick).map((x) => x.id), [l[0]!.id], 'one at a time'); assert.equal((await post('', JSON.stringify({ op: 'pick', id: n, frame: 'nope', on: true }))).error, 'This frame is gone'); assert.match(await designsDo(d, { do: 'read', id: n }, who), /Picked by the owner: Order, Plain/); assert.equal((await post('', JSON.stringify({ op: 'pick', id: n, frame: view.id, on: true }), 'application/json', 'http://evil')).error, 'wrong origin');
  assert.equal((await post('', JSON.stringify({ op: 'out', chat: 'c', out: 'o', project: 'shop' }))).data.title, 'loaf'); const took = await post('?file=evil.svg&project=shop', EVIL, 'application/octet-stream'); assert.equal(took.data.title, 'evil'); assert.ok(!JSON.stringify((await d.one(took.data.id)).delta).includes('evil.example')); assert.match((await post('?file=x.png', 'hello', 'application/octet-stream')).error, /^This is not a/);
});
