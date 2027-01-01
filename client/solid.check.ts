// The parts of a model, and the bodies made of them: node --test client/solid.check.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { around, boxOf, clean, cleanModel, cleanSolid, full, matOf, mirrored, Models, mul, put, scaled, sizeOf, solidsOf, spun, thin, treeOf, turnOf, about } from './solid-core.ts';
import type { Kind, Solid, V3 } from './solid-core.ts';
import { builder, keyOf } from './solid-build.ts';
import Module from './vendor/manifold/manifold.js';

const at = (f: string) => new URL(`./vendor/manifold/${f}`, import.meta.url);
const B = builder({ module: Module as never, wasm: async () => { const b = readFileSync(at('manifold.wasm')); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; }, letters: async () => JSON.parse(readFileSync(at('letters.json'), 'utf8')), raw: async () => { throw new Error('none'); } });
const part = (id: string, k: Kind, w: number, d: number, h: number, more: Partial<Solid> = {}): Solid => cleanSolid({ id, k, w, d, h, ...more })!;
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const sum = async (...l: Solid[]) => (await B.whole(l)).sum!;
const EACH: Solid[] = [part('a', 'box', 30, 20, 10), part('b', 'box', 30, 20, 10, { round: 3 }), part('c', 'cylinder', 30, 20, 10), part('d', 'cone', 30, 20, 10), part('e', 'cone', 30, 20, 10, { top: 0.4 }), part('f', 'ball', 30, 20, 10), part('g', 'ring', 30, 20, 10, { wall: 4 }), part('h', 'wedge', 30, 20, 10), part('i', 'text', 30, 20, 10, { text: 'B\u00e4ckerei' }), part('j', 'outline', 30, 20, 10, { pts: [[0, 0], [1, 0], [1, 1], [0.5, 0.4], [0, 1]] })];

test('each form is a closed body, as big as it says, turned or not', async () => {
  for (const s of EACH) for (const turn of [[0, 0, 0], [90, 0, 0], [30, 40, 50]] as V3[]) {
    const p = { ...s, turn, x: 5, y: -7, z: 12 }, r = await B.build([p], () => false), S = await sum(p); assert.ok(S.closed && S.bodies >= 1, s.k); assert.equal(r.bad.length, 0); assert.ok(S.volume > 100, `${s.k} is not inside out: ${S.volume}`);
    const b = boxOf(p, (q) => r.hulls[keyOf(q)]); for (const i of [0, 1, 2]) { near(b.min[i]!, S.min[i]!, turn[1] ? 0.05 : 0.001); near(b.max[i]!, S.max[i]!, turn[1] ? 0.05 : 0.001); } if (!turn[0]) assert.deepEqual(sizeOf(b), [30, 20, 10]);
  }
  near((await sum(EACH[0]!)).volume, 6000); near((await sum(EACH[7]!)).volume, 3000); near((await sum(EACH[2]!)).volume, Math.PI * 15 * 10 * 10, 5);
});
test('a text is as wide as its letters unless it is pulled', async () => {
  const w = async (text: string, d: number, more = {}) => { const s = await sum(part('t', 'text', 0, d, 3, { text, ...more })); return s.max[0] - s.min[0]; }, one = await w('OPEN', 20); assert.ok(one > 60 && one < 90, String(one)); near(await w('OPEN', 40), one * 2, 0.02); near(await w('OPEN', 20, { w: 100 }), 100, 0.01);
  const two = await sum(part('t', 'text', 0, 20, 3, { text: 'a\nb' })); near(two.max[1] - two.min[1], 20); assert.equal((await B.build([part('t', 'text', 0, 20, 3, { text: '  ' })], () => false)).bad.length, 1);
});
test('a hole cuts what is in its group, and nothing else', async () => {
  const box = part('b', 'box', 20, 20, 20, { in: 'g' }), hole = part('h', 'box', 10, 10, 40, { in: 'g', hole: true }), g = cleanSolid({ id: 'g', k: 'group' })!, other = part('o', 'box', 20, 20, 20, { x: 100 });
  near((await sum(box, hole, g)).volume, 8000 - 2000); near((await sum(box, { ...hole, in: '' }, g)).volume, 8000); near((await sum(box, { ...hole, hide: true }, g)).volume, 8000); near((await sum(box, hole, g, other, { ...hole, id: 'h2', in: '', x: 100 })).volume, 14000);
  // Two groups in one: the hole of the lid leaves the box alone; a hole of the outer one goes through both.
  const lid = part('l', 'box', 20, 20, 5, { z: 30, in: 'k' }), kh = part('kh', 'box', 4, 4, 200, { in: 'k', hole: true }), k = cleanSolid({ id: 'k', k: 'group', in: 'out' })!, out = cleanSolid({ id: 'out', k: 'group' })!, G = { ...g, in: 'out' };
  near((await sum(box, hole, G, lid, kh, k, out)).volume, 6000 + 2000 - 80); near((await sum(box, G, lid, k, out, part('p', 'box', 2, 2, 500, { in: 'out', hole: true }))).volume, 8000 - 80 + 2000 - 20);
  // A group that is a hole cuts as what it is: a pipe leaves its core.
  const pipe = cleanSolid({ id: 'pipe', k: 'group', in: 'g', hole: true })!, wall = part('w', 'box', 10, 10, 40, { in: 'pipe' }), core = part('c', 'box', 6, 6, 60, { in: 'pipe', hole: true }); near((await sum(box, g, pipe, wall, core)).volume, 8000 - (100 - 36) * 20);
  const turned = async (m: number) => (await sum(...[box, hole].map((s) => ({ ...s, ...spun(s, about(0, m), [3, 4, 5]) })), g)).volume; near(await turned(33), 6000, 0.1);
  const eaten = await B.build([box, { ...hole, w: 50, d: 50 }, g], () => false); assert.deepEqual(eaten.bad, ['b']);
});
test('a body that is only moved needs no new one, also with its hole', async () => {
  const g = cleanSolid({ id: 'g', k: 'group' })!, l = [part('b', 'box', 20, 20, 20, { in: 'g', turn: [10, 20, 30] }), part('h', 'cylinder', 10, 10, 40, { in: 'g', hole: true }), g], keys = new Set((await B.build(l, () => false)).pieces.map((p) => p.key));
  const m = await B.build(l.map((s) => (s.k === 'group' ? s : { ...s, x: s.x + 7, y: s.y - 3, z: s.z + 11 })), (k) => keys.has(k)); assert.equal(m.fresh.length, 0);
});
test('bodies that touch are one, one that hangs in the air is told', async () => {
  const a = part('a', 'box', 10, 10, 10, { z: 5 }); let s = await sum(a, part('b', 'box', 10, 10, 10, { z: 15 })); assert.deepEqual([s.bodies, s.floats, s.volume], [1, 0, 2000]); s = await sum(a, part('b', 'box', 10, 10, 10, { z: 25 })); assert.deepEqual([s.bodies, s.floats], [2, 1]); s = await sum(a, part('b', 'box', 10, 10, 10, { z: 5, x: 30 })); assert.deepEqual([s.bodies, s.floats], [2, 0]);
  assert.equal((await B.whole([])).sum, null);
});
test('turning: there and back, and what is typed after a turn', () => {
  for (const t of [[0, 0, 0], [90, 0, 0], [0, 90, 0], [12, 90, 33], [-100, -90, 45], [180, 0, 10], [33, -44, 155]] as V3[]) { const a = matOf(t), b = matOf(turnOf(a)); a.forEach((v, i) => near(v, b[i]!, 1e-4)); }
  assert.deepEqual(turnOf(mul(about(2, 90), matOf([90, 0, 0]))), [90, 0, 90]); assert.deepEqual(put(matOf([0, 0, 90]), [1, 0, 0]), [0, 1, 0]);
  const s = part('a', 'box', 30, 20, 10, { x: 10, ...{} }), m = { ...s, ...spun(s, about(2, 90), [0, 0, 0]) }; assert.deepEqual([m.x, m.y, m.turn], [0, 10, [0, 0, 90]]); assert.deepEqual(sizeOf(boxOf(m)), [20, 30, 10]); assert.deepEqual(sizeOf(boxOf({ ...m, w: 40 })), [20, 40, 10]);
  const big = { ...s, ...scaled(s, 2, [0, 0, 0]) }; assert.deepEqual([big.x, big.w, big.d, big.h], [20, 60, 40, 20]);
});
test('a mirror turns everything round, twice is as before', async () => {
  const s = part('j', 'outline', 30, 20, 10, { pts: [[0, 0], [1, 0], [0, 1]], turn: [20, 30, 40], x: 7 });
  for (const axis of [0, 1, 2] as const) { const m = { ...s, ...mirrored(s, axis, [1, 2, 3]) }, a = await sum(s), b = await sum(m), c: V3 = [1, 2, 3]; for (const i of [0, 1, 2]) { near(b.min[i]!, i === axis ? 2 * c[i]! - a.max[i]! : a.min[i]!, 0.01); near(b.max[i]!, i === axis ? 2 * c[i]! - a.min[i]! : a.max[i]!, 0.01); } near(a.volume, b.volume, 0.5); const t = { ...m, ...mirrored(m, axis, c) }; assert.equal(t.flip, false); matOf(t.turn).forEach((v, i) => near(v, matOf(s.turn)[i]!, 1e-4)); }
});
test('what comes from outside is made whole or left out', () => {
  const l = cleanModel([{ id: 'a', k: 'box', w: 0, d: -5, h: NaN, x: Infinity, turn: ['x', 1e9, -190], color: 'red', name: 'A\u0000  b', evil: 1 }, { id: 'a', k: 'ball' }, { id: '../x', k: 'box' }, { id: 'b', k: 'house' }, { id: 'm', k: 'mesh', mesh: 'http://x' }, { id: 'o', k: 'outline', pts: [[0, 0], [1, 1]] }, null, 7]);
  assert.equal(l.length, 1); const s = full(l[0]!); assert.deepEqual([s.w, s.d, s.h, s.x, s.name, s.color], [0.01, 0.01, 10, 0, 'A b', '#1967d2']); assert.equal(s.turn[2], 170); assert.ok(!('evil' in s)); assert.equal(cleanModel(Array.from({ length: 3000 }, (_, i) => ({ id: `p${i}`, k: 'box' }))).length, 2000); assert.deepEqual(clean('x'), [{ parts: [] }]);
});
test('groups that are gone or inside themselves hold nobody', () => {
  const g = (id: string, i: string) => cleanSolid({ id, k: 'group', in: i })!, T = treeOf([g('a', 'b'), g('b', 'a'), part('p', 'box', 1, 1, 1, { in: 'a' }), part('q', 'box', 1, 1, 1, { in: 'gone' }), part('r', 'box', 1, 1, 1, { in: 'p' })]); assert.ok(T.tops.some((s) => s.id === 'q') && T.tops.some((s) => s.id === 'r')); assert.equal(T.leaves('a').length <= 1, true); for (const s of ['a', 'b', 'p']) T.up(s); assert.ok(T.seen(T.find('p')!));
});
test('a group is as big as what is left of it, not as its holes; one of holes only is as big as they are', () => {
  const g = (id: string, more: Partial<Solid> = {}) => cleanSolid({ id, k: 'group', ...more })!, T = treeOf([g('a'), part('p', 'box', 80, 40, 30, { in: 'a' }), part('q', 'cylinder', 20, 20, 60, { in: 'a', hole: true }), g('b', { in: 'a', hole: true }), part('r', 'box', 200, 5, 5, { in: 'b' }), g('c'), part('s', 'box', 7, 7, 7, { in: 'c', hole: true })]), wide = (id: string) => sizeOf(around(T.body(id))!);
  assert.deepEqual(wide('a'), [80, 40, 30]); assert.equal(T.leaves('a').length, 3); assert.deepEqual(wide('b'), [200, 5, 5]); assert.deepEqual(wide('c'), [7, 7, 7]); assert.deepEqual(wide('q'), [20, 20, 60]); assert.deepEqual(T.body('gone'), []);
});
test('two change one model at once: another field stays, the same field has one word', () => {
  const now = new Models([{ parts: [thin(part('a', 'box', 10, 10, 10))] }]), x = new Models([{ set: [['a', { x: 5 }]] }]), y = new Models([{ set: [['a', { z: 9 }], ['b', thin(part('b', 'ball', 4, 4, 4))]] }]), one = now.compose(x).compose(x.transform(y, true)), two = now.compose(y).compose(y.transform(x, false));
  assert.deepEqual(one.ops, two.ops); assert.deepEqual(solidsOf(one.ops).map((s) => [s.id, s.x, s.z]), [['a', 5, 9], ['b', 0, 0]]); assert.deepEqual(now.diff(one).ops.length, 1); assert.equal(around([]), null);
});
