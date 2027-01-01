import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { draftOf, listOut, specOf } from '../desk/design-list.ts';
import { clean, cleanDesign, cleanItem, Designs, full, itemsOf, LOOKS, MOST, partOf, thin } from './design-core.ts';
import type { Item, Thin } from './design-core.ts';
import { frameSvg, nodeSvg } from './design-draw.ts';
import { htmlOf } from './design-html.ts';
import { faults, treeOf } from './design-lay.ts';

const NONE = new Map<string, never>(), href = () => '', tree = (l: Partial<Item>[]) => treeOf(l.map((s) => full(s as Thin))), box = (t: ReturnType<typeof tree>, id: string) => { const n = t.at.get(id)!; return [n.x, n.y, n.w, n.h].map((v) => Math.round(v * 100) / 100); };

test('nested stacks stand where Yoga 3.2.1 puts them', () => {   // the numbers were made once with yoga-layout; thousands more were measured then
  const l = JSON.parse(readFileSync(new URL('./design-lay.yoga.json', import.meta.url), 'utf8')) as { t: Partial<Item>[]; y: number[][] }[]; assert.ok(l.length > 20);
  for (const { t, y } of l) [...tree(t).at.values()].forEach((n, i) => [n.x, n.y, n.w, n.h].forEach((v, k) => assert.ok(Math.abs(v - y[i]![k]!) < 0.02, `${n.id}: ${v} is not ${y[i]![k]}`)));
});
test('what fills shares what is left, what fits is as big as its words, and hidden things take no room', () => {
  const t = tree([{ id: 'r', k: 'frame', lay: 'row', w: 300, h: 100, gap: 10, pad: [10, 10, 10, 10] }, { id: 'a', k: 'oval', in: 'r', z: 1, w: 60, h: 20 }, { id: 'b', k: 'frame', lay: 'col', in: 'r', z: 2, wide: 'fill', high: 'fill' }, { id: 'c', k: 'oval', in: 'r', z: 3, w: 40, wide: 'fill', h: 20 }, { id: 'd', k: 'oval', in: 'r', z: 4, w: 99, h: 20, hide: true }, { id: 'e', k: 'oval', in: 'r', z: 5, w: 20, h: 20, free: true, x: 280, y: 0 }]);
  assert.deepEqual(box(t, 'b'), [80, 10, 100, 80]); assert.deepEqual(box(t, 'c'), [190, 10, 100, 20]); assert.deepEqual(box(t, 'e'), [280, 0, 20, 20]);
});
test('a copy follows its original and keeps its own words, also a copy in a copy', () => {
  const { items } = draftOf([]).make({ frames: [{ name: 'Button', row: [{ name: 'Label', text: 'Save' }], pad: 10, fill: 'accent', w: 'fit', h: 'fit' }, { name: 'Pair', row: [{ name: 'First', copy: 'Button' }, { name: 'Second', copy: 'Button', own: { Label: 'Close' } }], w: 'fit', h: 'fit' }, { name: 'Page', col: [{ copy: 'Pair', name: 'Two' }] }] }, NONE), by = (n: string) => items.find((s) => s.name === n)!;
  const words = (l: readonly Item[], id: string) => { const n = treeOf(l).at.get(id)!, out: string[] = [], go = (q: typeof n) => { if (q.it.k === 'text') out.push(q.it.text); q.kids.forEach(go); }; go(n); return out; }; assert.deepEqual(words(items, by('Two').id), ['Save', 'Close']);
  const label = by('Label').id, other = items.map((s) => (s.id === label ? { ...s, text: 'Keep' } : s.id === by('Two').id ? { ...s, own: { [`${by('Second').id}>${label}`]: { text: 'Leave' } } } : s)); assert.deepEqual(words(other, by('Two').id), ['Keep', 'Leave']); assert.deepEqual(words(other, by('Pair').id), ['Keep', 'Close']);
});
test('rings, orphans and copies of themselves stop', () => {
  const t = tree([{ id: 'a', k: 'frame', in: 'b', w: 10, h: 10 }, { id: 'b', k: 'frame', in: 'a', w: 10, h: 10 }, { id: 'c', k: 'oval', in: 'gone', w: 5, h: 5 }, { id: 'd', k: 'frame', w: 50, h: 50 }, { id: 'e', k: 'copy', in: 'd', of: 'd' }]); assert.deepEqual(t.tops.map((n) => n.id).sort(), ['a', 'b', 'c', 'd']); assert.equal(t.at.get('e')!.it.k, 'copy');
  const l: Partial<Item>[] = [{ id: 'f0', k: 'frame', w: 9, h: 9 }]; for (let i = 1; i < 20; i++) l.push({ id: `f${i}`, k: 'frame', w: 9, h: 9 }, { id: `p${i}`, k: 'copy', in: `f${i}`, of: `f${i - 1}` }, { id: `q${i}`, k: 'copy', in: `f${i}`, of: `f${i - 1}` }); const t0 = performance.now(), many = tree(l); assert.equal(many.cut, true); assert.ok(performance.now() - t0 < 1500);
});
test('one name of a look changed, and all that goes by it is another; three looks beside each other', () => {
  const { items } = draftOf([]).make({ frames: [{ name: 'Screen', size: 'phone', looks: ['plain', 'paper', 'night'], col: [{ text: 'Hello', as: 'title' }] }] }, NONE), t = treeOf(items); assert.deepEqual(t.tops.map((n) => [n.it.name, n.x, n.w]), [['Screen, Plain', 0, 390], ['Screen, Paper', 470, 390], ['Screen, Night', 940, 390]]);
  assert.ok(nodeSvg(t.tops[2]!, { href }).includes(LOOKS.night!.ink)); const { items: two } = draftOf(items).make({ looks: [{ name: 'Night', ink: '#00ff00', title: { size: 60 } }] }, NONE); const n = treeOf(two).tops[2]!; assert.ok(nodeSvg(n, { href }).includes('#00ff00') && n.kids[0]!.type!.size === 60);
});
test('the list a chat reads makes the same design again', () => {
  const frame = { name: 'Card', size: 'card', col: [{ row: [{ icon: 'bell', color: 'accent' }, { text: 'Rye', bold: true }, { picture: '', w: 40, h: 40 }], gap: 8, cross: 'center', pad: [4, 8] }, { oval: true, w: 20, h: 20 }] }, a = draftOf([]).make({ frames: [frame] }, NONE).items, spec = specOf(a, a.find((s) => !s.in && s.k === 'frame')!), text = listOut(spec), b = draftOf([]).make({ frames: [JSON.parse(text)] }, NONE).items; assert.deepEqual(b.map(thin), a.map(thin));
});
test('what does not fit is named, the outermost only', () => {
  const t = tree([{ id: 'p', k: 'frame', w: 100, h: 100 }, { id: 'a', k: 'text', in: 'p', w: 30, h: 20, text: 'Harbour Bakery' }, { id: 'b', k: 'frame', in: 'p', x: 80, y: 80, w: 50, h: 50, z: 2 }, { id: 'c', k: 'oval', in: 'b', x: 10, y: 10, w: 20, h: 20 }]); assert.deepEqual(faults(t.tops).map((f) => [f.id, f.what]), [['a', 'words'], ['b', 'outside']]);
});
test('what comes from outside is cleaned, and nothing foreign reaches a picture or the code', () => {
  const evil = cleanDesign([{ id: 'x"><script>', k: 'text' }, { id: 'a', k: 'frame', w: 100, h: 50, fill: 'url(http://a.b)', lay: 'col', name: '</style><script>' }, { id: 'b', k: 'text', in: 'a', text: '<script>alert(1)</script>', color: 'red;x', link: 'javascript:alert(1)', wide: 'fit', high: 'fit' }, { id: 'c', k: 'icon', in: 'a', icon: 'bell"onload', w: 1e99, h: 5 }, { id: 'd', k: 'copy', of: 'a', own: { ['__proto__']: { text: 1 }, b: { color: 'evil' } } }, { id: '__proto__', k: 'frame' }, { id: 'e', k: 'constructor' }]);
  assert.deepEqual(evil.map((s) => s.id), ['a', 'b', 'c', 'd']); const t = treeOf(evil.map(full)), top = t.at.get('a')!; for (const s of [frameSvg(top, href), htmlOf(top, href)]) assert.ok(!/<script|javascript|onload|url\(http/i.test(s), s); assert.equal(cleanItem({ id: 'q', k: 'frame', w: 1e99 })!.w, 20000); assert.equal(cleanDesign(Array.from({ length: MOST + 5 }, (_, i) => ({ id: `n${i}`, k: 'oval' }))).length, MOST);
});
test('two changes at once: each field goes to the one who had the word', () => {
  const base = partOf([full({ id: 'a', k: 'text', text: 'Hello', x: 1 } as Thin)]), mine = new Designs([{ set: [['a', { x: 5 }]] }]), theirs = new Designs([{ set: [['a', { text: 'Bye' }]] }]), out = new Designs(base).compose(mine).compose(mine.transform(theirs, true)); assert.deepEqual(itemsOf(clean(out.ops)).map((s) => [s.x, s.text]), [[5, 'Bye']]);
});
test('a chat hears in plain words what it got wrong', () => {
  const no = (b: Record<string, unknown>, say: RegExp) => assert.throws(() => draftOf([]).make(b, NONE), say); no({ frames: [{ colour: 'red' }] }, /Nothing is called "colour"/); no({ frames: [{ fill: 'red' }] }, /fill is @ground/); no({ frames: [{ col: [{ icon: 'belll' }] }] }, /No icon is called "belll"/); no({ frames: [{ col: [{ text: 'a', icon: 'bell' }] }] }, /one of/); no({ frames: [{ look: 'pink' }] }, /No look is called "pink"/);
});
