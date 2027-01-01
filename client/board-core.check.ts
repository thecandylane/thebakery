// node --test client/board-core.check.ts: a board and its changes, where words break and arrows end, how shapes find their place, and .excalidraw files.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { around, Boards, boxOf, clean, cleanBoard, cleanShape, dropped, finder, full, grown, inside, linkOf, linesOf, MOST, others, route, shapesOf, thin, thinOf, widthOf, wrap } from './board-core.ts';
import type { Pt, Shape, Thin } from './board-core.ts';
import { inkOn, svgOf } from './board-draw.ts';
import { readFile, thinned, writeFile } from './board-file.ts';
import { free, hits, lay } from './board-lay.ts';
import type { Edge, Node } from './board-lay.ts';
import { laid, rescue, sync } from './docs-sync.ts';
import { resting } from './list-core.ts';

const box = (id: string, x = 0, y = 0, more: Partial<Shape> = {}): Thin => thin(full({ id, k: 'box', x, y, w: 160, h: 60, ...more })), arrow = (id: string, a: string, b: string, more: Partial<Shape> = {}): Thin => thin(full({ id, k: 'arrow', pts: [[0, 0], [10, 10]], from: { id: a }, to: { id: b }, ends: 'end', ...more }));
const DOUGH = [box('mix', 0, 0, { text: 'Mix the dough' }), box('rest', 0, 200, { text: 'Rest' }), arrow('a1', 'mix', 'rest')];
// A number that is the same each time the check runs.
const dice = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

test('what comes in is made whole: nothing strange stays', () => {
  assert.equal(cleanShape({ id: 'a', k: 'script' }), null); assert.equal(cleanShape({ id: '"><script>', k: 'box' }), null); assert.equal(cleanShape({ id: '__proto__', k: 'box' }), null); assert.equal(cleanShape({ id: 'l', k: 'line', pts: [[0, 0]] }), null);
  const s = cleanShape({ id: 'a', k: 'box', x: Infinity, y: '3', w: -5, h: 1e99, color: 'red" onload="x', fill: 'url(http://x)', size: 0, dash: 'x', turn: -90, link: 'javascript:alert(1)', pic: '../..', pts: [[1, 2]], from: { id: 'b' }, text: 'a\u0000b', dim: 500 })!;
  assert.deepEqual([s.x, s.y, s.w, s.h, s.color, s.fill, s.size, s.dash, s.turn, s.link, s.pic, s.pts, s.from, s.text, s.dim], [0, 0, 0, 1e6, '', '', 6, '', 270, '', '', [], null, 'ab', 100]);
  for (const l of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'ftp://x', 'x', 4]) assert.equal(linkOf(l), ''); assert.equal(linkOf('https://bakery.example/a'), 'https://bakery.example/a');
  assert.equal(cleanBoard(Array.from({ length: MOST + 9 }, (_, i) => box(`s${i}`))).length, MOST); assert.equal(cleanBoard([box('a'), box('a', 5)]).length, 1);
  assert.deepEqual(clean(clean([{ board: DOUGH }])), clean([{ board: DOUGH }])); assert.deepEqual(thinOf(clean(null)), []); assert.deepEqual(box('a'), { id: 'a', k: 'box', w: 160, h: 60 });
});
test('a change is what is other now, and leads there', () => {
  const a = new Boards(clean([{ board: DOUGH }])), to = clean([{ board: [box('mix', 40, 0, { text: 'Mix' }), arrow('a1', 'mix', 'shop'), box('shop', 9, 9, { z: -1 })] }]), d = a.diff(new Boards(to));
  assert.deepEqual(a.compose(d).ops, to); assert.equal(JSON.stringify(d.ops).includes('"rest",null'), true); assert.deepEqual(a.diff(a).ops, []);
  assert.deepEqual(a.compose(new Boards([{ set: [['mix', { fill: '#ffffff' }]] }])).diff(a).ops, [{ set: [['mix', { fill: '' }]] }]);   // back to what is usual
  assert.deepEqual(a.compose(new Boards([{ set: [['nobody', { x: 1 }]] }])).ops, a.ops);
});
test('two sides that change one board come to the same, whoever was first', () => {
  const r = dice(7), ids = ['a', 'b', 'c', 'd'], base = clean([{ board: ids.slice(0, 3).map((i) => box(i)) }]);
  const change = (): Boards => ids.reduce((c, id) => { const n = Math.floor(r() * 6); return n < 2 ? c : c.compose(new Boards([{ set: [[id, n === 2 ? null : n === 3 ? box(id, Math.floor(r() * 9), 1) : n === 4 ? { x: Math.floor(r() * 9) } : { fill: '#ffffff', y: Math.floor(r() * 9) }]] }])); }, new Boards());
  for (let i = 0; i < 3000; i++) { const a = change(), b = change(), one = new Boards(base).compose(a).compose(a.transform(b, true)), two = new Boards(base).compose(b).compose(b.transform(a, false)); assert.deepEqual(clean(one.ops), clean(two.ops)); }
});
test('a window and a chat change one board: both stay (docs-sync.ts)', async () => {
  const base = clean([{ board: DOUGH }]); let mine = new Boards(base), desk = new Boards(base).compose(new Boards([{ set: [['rest', { text: 'Rest 2 h' }]] }])), rev = 2;
  const s = sync({ Delta: Boards as never, clean: clean as never, id: 'x', from: { win: 'w', n: 1, rev: 1, base: base as never, now: base as never }, contents: () => mine.ops as never, apply: (c) => { mine = mine.compose(c); }, store: () => {}, said: () => {}, came: () => {},
    call: async (b) => { if (b.rev !== rev) return { ok: true, data: { stale: true, doc: { rev, delta: desk.ops } } }; desk = new Boards(b.delta as unknown[]); return { ok: true, data: { rev: ++rev } }; } });
  const c = new Boards([{ set: [['mix', { x: 300 }], ['rest', { fill: '#ffffff' }]] }]); mine = mine.compose(c); s.typed(c as never); assert.equal(await s.save(), true); s.stop();
  const f = finder(shapesOf(desk.ops)); assert.deepEqual([f('mix')!.x, f('rest')!.text, f('rest')!.fill], [300, 'Rest 2 h', '#ffffff']); assert.deepEqual(clean(mine.ops), clean(desk.ops));
  const then = laid(Boards as never, base as never, clean([{ board: [...DOUGH, box('shop')] }]) as never, mine.ops as never); assert.equal(shapesOf(mine.compose(then).ops).length, 4);
});
test('words break where they must, and a shape grows with them', () => {
  assert.deepEqual(wrap('Mix the dough', 60, 20), ['Mix', 'the', 'dough']); assert.deepEqual(wrap('a\n\nb', 100, 20), ['a', '', 'b']); assert.equal(wrap('Sauerteigbrot'.repeat(5), 100, 20).every((l) => widthOf(l, 20) <= 100), true); assert.equal(widthOf('Aé', 1000), 667 + 556);
  const s = full({ id: 'a', k: 'box', w: 100, h: 40, text: 'Mix the dough and let it rest until the morning' }), g = grown(s); assert.ok(g.h > 100 && linesOf(g).length * 25 <= g.h); assert.equal(grown({ ...s, text: 'Mix' }).h, 40);
  const t = grown(full({ id: 't', k: 'text', text: 'Bread\nand rolls' })); assert.deepEqual([Math.round(t.w), t.h], [Math.round(widthOf('and rolls', 20)), 50]);
});
test('an arrow ends at the edge of what it holds on to, wherever that went', () => {
  const all = shapesOf([{ board: DOUGH }]), find = finder(all), p = route(find('a1')!, find); assert.ok(Math.abs(p[0]![0] - 80) < 0.1 && Math.abs(p[0]![1] - 64) < 0.5 && Math.abs(p[1]![1] - 196) < 0.5);
  for (const k of ['box', 'ellipse', 'diamond'] as const) for (const turn of [0, 30]) { const a = full({ id: 'a', k, x: 0, y: 0, w: 100, h: 60, turn }), b = full({ id: 'b', k, x: 300, y: 170, w: 80, h: 80, turn }), l = full({ ...arrow('l', 'a', 'b', { to: { id: 'b', at: [0, 0] } }) }), q = route(l, finder([a, b, l])); assert.ok(!inside(a, q[0]!) && inside(a, q[0]!, 6)); assert.ok(!inside(b, q[1]!) && inside(b, q[1]!, 6)); }
  const c = route({ ...find('a1')!, bend: 'corner' }, finder([find('mix')!, { ...find('rest')!, x: 300 }])); assert.equal(c.length, 4); assert.ok(c.slice(1).every((q, i) => Math.abs(q[0] - c[i]![0]) < 0.1 || Math.abs(q[1] - c[i]![1]) < 0.1));
  const gone = new Boards([{ board: DOUGH }]).compose(new Boards([{ set: dropped(all, new Set(['rest'])) }])), left = shapesOf(gone.ops), f = finder(left); assert.deepEqual([left.length, f('a1')!.to, f('a1')!.from?.id], [2, null, 'mix']); assert.deepEqual(route(f('a1')!, f).at(-1)!.map(Math.round), p[1]!.map(Math.round));
  assert.deepEqual(boxOf(full({ id: 'x', k: 'box', x: 0, y: 0, w: 100, h: 20, turn: 90 }), find), { x: 40, y: -40, w: 20, h: 100 }); assert.equal(around([], find), null);
});
test('a flow, a tree, a circle: no shape on another, no arrow through a third', () => {
  const r = dice(3), look = (nodes: Node[], edges: Edge[], way: 'down' | 'right') => {
    const l = lay(nodes, edges, way), at = nodes.map((n) => ({ id: n.id, x: l.at.get(n.id)![0], y: l.at.get(n.id)![1], w: n.w, h: n.h })), mid = (id: string): Pt => { const b = at.find((x) => x.id === id)!; return [b.x + b.w / 2, b.y + b.h / 2]; };
    for (const a of at) { assert.ok(a.x >= -0.1 && a.y >= -0.1 && a.x + a.w <= l.w + 0.1 && a.y + a.h <= l.h + 0.1); for (const b of at) if (a.id < b.id) assert.ok(a.x + a.w <= b.x + 0.1 || b.x + b.w <= a.x + 0.1 || a.y + a.h <= b.y + 0.1 || b.y + b.h <= a.y + 0.1, `${a.id} on ${b.id}`); }
    for (const e of edges) { const p = [mid(e.from), ...(l.mids.get(e.id) ?? []), mid(e.to)]; for (const b of at) if (b.id !== e.from && b.id !== e.to) for (let i = 1; i < p.length; i++) assert.ok(!hits(p[i - 1]!, p[i]!, b, -1), `${e.from} to ${e.to} through ${b.id}`); }
    return l;
  };
  for (let n = 0; n < 200; n++) { const nodes = Array.from({ length: 2 + Math.floor(r() * 14) }, (_, i): Node => ({ id: `n${i}`, w: 80 + Math.floor(r() * 200), h: 40 + Math.floor(r() * 150) })), pick = () => nodes[Math.floor(r() * nodes.length)]!.id, edges = Array.from({ length: Math.floor(r() * nodes.length * 1.5) }, (_, i): Edge => ({ id: `e${i}`, from: pick(), to: pick() })).filter((e) => e.from !== e.to); look(nodes, edges, n % 2 ? 'down' : 'right'); }
  const n = (id: string): Node => ({ id, w: 100, h: 50 }), tree = look(['a', 'b', 'c', 'd'].map(n), [['a', 'b'], ['a', 'c'], ['a', 'd']].map(([from, to], i) => ({ id: `e${i}`, from: from!, to: to! })), 'down'); assert.equal(tree.at.get('a')![0], tree.at.get('c')![0]); assert.equal(tree.at.get('b')![1], tree.at.get('d')![1]);
  const two = look([n('a'), n('b')], [{ id: 'e', from: 'a', to: 'b' }, { id: 'f', from: 'b', to: 'a' }], 'down'); assert.notDeepEqual(two.sides.get('e'), two.sides.get('f')); assert.ok(two.at.get('a')![1] < two.at.get('b')![1]);
  const many = Date.now(); lay(Array.from({ length: 600 }, (_, i) => n(`n${i}`)), Array.from({ length: 599 }, (_, i) => ({ id: `e${i}`, from: `n${Math.floor(i / 3)}`, to: `n${i + 1}` }))); assert.ok(Date.now() - many < 3000);
  const near = { x: 0, y: 0, w: 100, h: 50 }, at = free(100, 50, near, [near, { x: 0, y: 122, w: 100, h: 50 }]); assert.ok(at[0] >= 140 || at[0] <= -140 || at[1] > 172);
});
test('drawn: every word and address is escaped, and light words stand on dark', () => {
  const evil = '</text><script>alert(1)</script>"&\'', s = shapesOf(clean([{ board: [box('a', 0, 0, { text: evil, w: 900 }), { id: 'p', k: 'picture', w: 10, h: 10, pic: 'a'.repeat(64) }, { id: 'f', k: 'pen', pts: [[0, 0], [5, 5], [9, 2]], z: 2 }, arrow('l', 'a', 'p', { text: evil })] }])), { svg } = svgOf(s, () => 'x" onerror="alert(1)');
  assert.equal(/<script|onerror="|NaN|undefined|Infinity/.test(svg), false); assert.deepEqual([...new Set([...svg.matchAll(/<([a-z]+)/g)].map((m) => m[1]))].sort(), ['g', 'image', 'path', 'rect', 'svg', 'text']); assert.equal(inkOn('#1967d2'), '#ffffff'); assert.equal(inkOn('#fff475'), '#1b1b1b');
});
const E = (more: Record<string, unknown>) => ({ type: 'rectangle', x: 0, y: 0, width: 100, height: 50, angle: 0, strokeColor: '#1e1e1e', backgroundColor: 'transparent', strokeWidth: 2, strokeStyle: 'solid', opacity: 100, groupIds: [], boundElements: [], ...more });
test('an .excalidraw file: words in their shapes, arrows joined, and what a board does not take is said', async () => {
  const f = { type: 'excalidraw', version: 2, elements: [E({ id: 'r', roundness: { type: 3 }, groupIds: ['in', 'out'] }), E({ id: 't', type: 'text', containerId: 'r', text: 'Mix the\ndough', originalText: 'Mix the dough', fontSize: 16, textAlign: 'center' }), E({ id: 'e', type: 'ellipse', x: 300, groupIds: ['out'], link: 'javascript:alert(1)' }), E({ id: 'a', type: 'arrow', x: 100, y: 25, points: [[0, 0], [200, 0]], startBinding: { elementId: 'r', focus: 0, gap: 1 }, endBinding: { elementId: 'e', fixedPoint: [0, 0.5] }, endArrowhead: 'arrow', startArrowhead: null }),
    E({ id: 'v', type: 'embeddable', link: 'https://video.example/1' }), E({ id: 'i', type: 'iframe' }), E({ id: 'p', type: 'image', fileId: 'f1' }), E({ id: 'q', type: 'image', fileId: 'f2' }), E({ id: 'gone', isDeleted: true }), E({ id: 'w', type: 'text', text: 'Shop', fontSize: 28, strokeColor: 'red', link: 'https://bakery.example' }), E({ id: 'fr', type: 'frame', name: 'Morning' }), E({ id: 'n', type: 'freedraw', points: [[0, 0], [1, 1], [5, 9]] })],
    files: { f1: { dataURL: 'data:image/png;base64,AAAA' }, f2: { dataURL: 'https://pictures.example/x.png' } } }, asked: string[] = [];
  const { board, left } = await readFile(JSON.stringify(f), async (type) => { asked.push(type); return 'b'.repeat(64); }), all = board.map(full), find = finder(all), at = (k: string) => all.find((s) => s.k === k)!;
  assert.deepEqual(left, ['2 embedded pages', '1 picture']); assert.deepEqual(asked, ['image/png']); assert.equal(at('round').text, 'Mix the dough'); assert.equal(at('round').size, 16); assert.equal(at('round').group, at('ellipse').group); assert.ok(at('round').group); assert.equal(at('ellipse').link, '');
  const a = at('arrow'); assert.deepEqual([find(a.from!.id)!.k, find(a.to!.id)!.k, a.to!.at, a.ends], ['round', 'ellipse', [0, 0.5], 'end']); const shop = all.find((s) => s.text === 'Shop')!; assert.deepEqual([shop.color, shop.link, shop.size], ['#ff0000', 'https://bakery.example/', 28]); assert.ok(all.some((s) => s.text === 'Morning') && at('box').z < 0);
  await assert.rejects(readFile('{}', async () => ''), /valid \.excalidraw/); await assert.rejects(readFile('x', async () => ''), /valid \.excalidraw/); await assert.rejects(readFile(JSON.stringify({ elements: Array.from({ length: MOST + 1 }, (_, i) => E({ id: `r${i}` })) }), async () => ''), /Over 5,000 shapes/);
  // written and read again it is the same board
  const text = writeFile(all, new Map([['b'.repeat(64), { type: 'image/png', url: 'data:image/png;base64,AAAA' }]])), again = (await readFile(text, async () => 'b'.repeat(64))).board.map(full); const plain = (l: Shape[]) => l.map((s) => [s.k, Math.round(s.x), Math.round(s.y), Math.round(s.w), s.text, s.size, s.color, s.fill, s.line, s.ends, s.pts.length, !!s.from, !!s.group, s.link]).sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1));
  assert.deepEqual(plain(again.filter((s) => s.k !== 'arrow')), plain(all.filter((s) => s.k !== 'arrow')));
});
test('a drawn line keeps its form with fewer points', () => { const p = Array.from({ length: 900 }, (_, i): Pt => [i, Math.sin(i / 60) * 50]), t = thinned(p); assert.ok(t.length < 90 && t.length > 8); assert.deepEqual([t[0], t.at(-1)], [p[0], p.at(-1)]); assert.ok(thinned(Array.from({ length: 9000 }, (_, i): Pt => [i, i % 2 * 50]), 0.4, 100).length <= 100); });
test('what a window that went down left behind is saved as a board, not read as a document', async () => {
  const a = clean([{ board: [{ id: 'a', k: 'box', w: 10, h: 10 }] }]), b = clean([{ board: [{ id: 'a', k: 'box', w: 10, h: 10, text: 'left' }] }]); let sent: any = null;
  assert.ok(await rescue(Boards as never, 'x', { win: 'w', n: 1, rev: 1, base: a as never, now: b as never }, async (q) => { sent = q; return { ok: true, data: { rev: 2 } }; }, () => { /* gone */ }, clean as never)); assert.deepEqual(sent.change, [{ set: [['a', { text: 'left' }]] }]); assert.deepEqual(sent.delta, b);
});

test('a save while a shape is still being pulled takes it as it was, with what others did to it', () => {
  const a = full({ id: 'a', k: 'box', x: 0, w: 100, h: 50 }), now = new Map([['a', { ...a, w: 312 }], ['n', full({ id: 'n', k: 'box' })]]), before = new Map<string, ReturnType<typeof full> | undefined>([['a', a], ['n', undefined]]);
  assert.deepEqual(resting(now, before), [a]); assert.deepEqual(resting(now), [...now.values()]);
  others(before, [['a', { h: 80 }], ['other', { h: 1 }]]); assert.deepEqual(resting(now, before), [{ ...a, h: 80 }]); others(before, [['a', null]]); assert.deepEqual(resting(now, before), []);
});
