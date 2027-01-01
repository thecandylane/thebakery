// node --test client/deck-core.check.ts: a deck and its changes, its looks and layouts, and what does not fit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Boards, full, INK, rowsOf, thin, thinOf } from './board-core.ts';
import type { Part, Shape, Thin } from './board-core.ts';
import { inkOn } from './board-draw.ts';
import { BLANK, bySlide, clean, DECK, deckOf, dressed, isBlank, LAYOUTS, lookOf, LOOKS, moved, nameOf, overOn, places, relaid, runsOver, sheetSvg, shapesOn, sizedFor, slideShape, slidesOf, slideSvg, STEPS, twin, W, within, without } from './deck-core.ts';
import type { Sets } from './deck-core.ts';

const put = (p: Part[], ...s: Sets[]): Part[] => s.reduce<Part[]>((a, set) => clean(new Boards(a).compose({ ops: [{ set }] }).ops), p);
const made = (...lays: [string, Record<string, string>][]): Part[] => clean([{ board: lays.flatMap(([lay, t], i) => { const s = { ...slideShape(lay, i + 1), id: `s${i + 1}` }; return [s, ...places(lay, s.id).map((p) => ({ ...p, id: `${s.id}-${p.role}`, text: t[p.role] ?? '' }))].map(thin); }) }]);
const light = (c: string): number => { const v = parseInt(c.slice(1), 16), f = (x: number) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(v >> 16) + 0.7152 * f((v >> 8) & 255) + 0.0722 * f(v & 255); }, against = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

test('a new deck is one title slide, and nobody wrote in it yet', () => {
  assert.deepEqual(clean(BLANK), clean(clean(BLANK))); assert.ok(isBlank(BLANK)); const l = deckOf(BLANK); assert.equal(slidesOf(l).length, 1); assert.equal(shapesOn(l, 's1').length, 2); assert.equal(lookOf(l), 'plain'); assert.ok(!isBlank(put(BLANK, [['s1-title', { text: 'Hi' }]])));
});
test('what comes in is made whole: strange things go, and what is on no slide', () => {
  const l = deckOf(clean([{ board: [{ id: 's1', k: 'slide', lay: 'nope?', z: 1 }, { id: 'deck', k: 'deck', lay: 'night' }, { id: 'other', k: 'deck', lay: 'sea' }, { id: 'a', k: 'box', on: 's1', fill: '@soft', color: '@evil', w: 5, h: 5 }, { id: 'b', k: 'box', on: 'gone' }, { id: 'c', k: 'box' }, { id: 'd', k: 'frame', on: 's1' }, null, 7] }]));
  assert.deepEqual(l.map((s) => s.id).sort(), ['a', 'deck', 's1']); assert.equal(lookOf(l), 'night'); const a = l.find((s) => s.id === 'a')!; assert.equal(a.fill, '@soft'); assert.equal(a.color, ''); assert.equal(l.find((s) => s.id === 's1')!.lay, '');
  assert.equal(thinOf(clean([{ board: Array.from({ length: 400 }, (_, i) => ({ id: `s${i}`, k: 'slide', z: i })) }])).length, 300); assert.deepEqual(clean('x'), [{ board: [] }]); assert.equal(lookOf(deckOf(clean([{ board: [{ id: 'deck', k: 'deck', lay: 'constructor' }] }]))), 'plain');
});
test('two hands on one deck: one moves a slide, the other writes on it; a slide that goes takes what is on it along', () => {
  const d = made(['title', { title: 'A year of bread' }], ['points', { title: 'Sales', points: 'Up' }], ['big', { big: '100' }]), s = slidesOf(deckOf(d)), mine = new Boards([{ set: moved(s, new Set(['s3']), 0) }]), other = new Boards([{ set: [['s3-big', { text: '120' }], ['s3', { text: 'Say it slowly' }]] }]);
  const one = clean(new Boards(d).compose(mine).compose(mine.transform(other, false)).ops), two = clean(new Boards(d).compose(other).compose(other.transform(mine, true)).ops); assert.deepEqual(one, two); const l = deckOf(one); assert.deepEqual(slidesOf(l).map((x) => x.id), ['s3', 's1', 's2']); assert.equal(l.find((x) => x.id === 's3')!.text, 'Say it slowly');
  const gone = put(d, without(deckOf(d), new Set(['s2']))); assert.deepEqual(slidesOf(deckOf(gone)).map((x) => x.id), ['s1', 's3']); assert.equal(deckOf(gone).some((x) => x.on === 's2'), false);
  const late = clean(new Boards(gone).compose({ ops: [{ set: [['new', thin(full({ id: 'new', k: 'text', on: 's2', text: 'late' }))]] }] }).ops); assert.equal(thinOf(late).some((x) => x.id === 'new'), false);
});
test('the order: anywhere, also when there is no room left between two', () => {
  let d = made(...Array.from({ length: 5 }, (): [string, Record<string, string>] => ['empty', {}])); const ids = () => slidesOf(deckOf(d)).map((s) => s.id).join(' ');
  d = put(d, moved(slidesOf(deckOf(d)), new Set(['s1', 's2']), 3)); assert.equal(ids(), 's3 s4 s5 s1 s2'); d = put(d, moved(slidesOf(deckOf(d)), new Set(['s5']), 0)); assert.equal(ids(), 's5 s3 s4 s1 s2');
  for (let i = 0; i < 80; i++) { const l = slidesOf(deckOf(d)); d = put(d, moved(l, new Set([l[2]!.id]), 1)); assert.deepEqual(slidesOf(deckOf(d)).map((s) => s.id), [l[0]!.id, l[2]!.id, l[1]!.id, l[3]!.id, l[4]!.id]); }
});
test('another look: words and named colours go along, a colour of its own stays; all can be read on their ground', () => {
  const s = slideShape('points', 1), f = slideShape('title', 2), t = full({ id: 't', k: 'text', on: s.id, role: 'title', text: 'x' });
  for (const [name, l] of Object.entries(LOOKS)) { assert.equal(dressed(t, s, name).color, l.ink); assert.equal(dressed({ ...t, color: '@accent' }, s, name).color, l.accent); assert.equal(dressed({ ...t, color: '#c5221f' }, s, name).color, '#c5221f'); assert.equal(dressed(t, f, name).color, l.front.ink); for (const g of [l, l.front]) { assert.ok(against(g.ink, g.ground) > 7, `${name} ink`); assert.ok(against(g.quiet, g.ground) > 4.5, `${name} quiet`); assert.ok(against(g.accent, g.ground) > 4.5, `${name} accent ${against(g.accent, g.ground)}`); assert.ok(against(inkOn(g.soft), g.soft) > 4.5, `${name} soft`); } }
  assert.equal(dressed(t, s, 'paper').wear!.face, 'serif'); assert.equal(dressed({ ...t, role: 'points' }, s, 'paper').wear!.face, 'sans'); assert.equal(dressed(full({ id: 'b', k: 'box' }), s, 'night').color, LOOKS.night!.ink); assert.equal(INK, '#1b1b1b');
});
test('points: levels go in, long ones hang, and the dots stand at their first lines', () => {
  const s = full({ id: 'p', k: 'text', role: 'points', list: true, size: 32, w: 400, h: 400, text: 'Rye\n\tdark and slow and better on the second day than on the first\n\n\t\t\t\t\tdeep' }), r = rowsOf(s); assert.equal(r[0]!.dot, 0); assert.equal(r[1]!.dot, 1); assert.ok(r[1]!.x > r[0]!.x); assert.equal(r[2]!.dot, -1); assert.equal(r[2]!.x, r[1]!.x); assert.equal(r.at(-1)!.dot, 3); assert.equal(r.at(-1)!.t, 'deep'); assert.equal(r.at(-2)!.dot, -1);
});
test('what does not fit is found, and the biggest letters that fit too', () => {
  const s = slideShape('points', 1), p = places('points', s.id), list = p.find((x) => x.role === 'points')!, long = { ...list, text: Array.from({ length: 9 }, (_, i) => `Point ${i} with some words behind it`).join('\n') };
  assert.deepEqual(overOn(s, p, 'plain'), []); assert.deepEqual(overOn(s, [p[0]!, long], 'plain').map((x) => x.role), ['points']); const fit = sizedFor(long, s, 'plain'); assert.ok(STEPS.points!.includes(fit.size) && fit.size < 32); assert.deepEqual(overOn(s, [fit], 'plain'), []);
  assert.equal(sizedFor({ ...long, text: long.text.repeat(5) }, s, 'plain').size, 20); assert.equal(overOn(s, [sizedFor({ ...long, text: long.text.repeat(5) }, s, 'plain')], 'plain').length, 1);
  const b = slideShape('big', 1), big = places('big', b.id)[0]!; assert.equal(sizedFor({ ...big, text: '48%' }, b, 'plain').size, 160); const q = sizedFor({ ...big, text: 'We bake for the street we live in, and for nobody further away than a warm loaf travels.' }, b, 'paper'); assert.ok(q.size < 80 && q.size >= 44, String(q.size));
  assert.ok(runsOver(full({ id: 'x', k: 'text', text: 'off', x: W - 10, y: 5, w: 40, h: 20 }), () => undefined)); assert.ok(!runsOver(full({ id: 'x', k: 'picture', pic: 'a'.repeat(64), x: -20, y: -20, w: W + 40, h: 800 }), () => undefined));
});
test('another layout: words find their new place, what nobody filled goes, nothing is lost', () => {
  const d = made(['two', { title: 'Flour', points: 'Rye\n\tdark', two: 'Wheat' }]), l = deckOf(d), s = slidesOf(l)[0]!, to = (lay: string) => { const all = deckOf(put(d, relaid(s, shapesOn(l, s.id), lay))); return { all, on: shapesOn(all, s.id), slide: slidesOf(all)[0]! }; };
  const p = to('points'); assert.equal(p.slide.lay, 'points'); assert.equal(p.on.find((x) => x.role === 'points')!.w, 1120); assert.equal(p.on.find((x) => x.text === 'Wheat')!.role, ''); assert.equal(p.on.length, 3);
  const b = to('big'); assert.equal(b.on.find((x) => x.role === 'big')!.text, 'Flour'); assert.equal(b.on.find((x) => x.role === 'cap')!.text, 'Rye\ndark'); const e = to('empty'); assert.equal(e.on.length, 3); assert.ok(e.on.every((x) => !x.role));
  const q = to('picture'); assert.ok(q.on.some((x) => x.role === 'pic' && !x.pic)); const again = deckOf(put([{ board: q.all.map(thin) }], relaid(q.slide, q.on, 'points'))); assert.ok(!again.some((x) => x.role === 'pic')); for (const lay of Object.keys(LAYOUTS)) for (const w of ['Flour', 'Wheat']) assert.ok(to(lay).all.some((x) => x.text === w), `${lay} ${w}`);
  assert.deepEqual(within({ x: 0, y: 0, w: 100, h: 100 }, 2), { x: 0, y: 25, w: 100, h: 50 });
});
test('a second slide like the first: names of its own, arrows still joined', () => {
  const s = slideShape('empty', 1), on: Shape[] = [full({ id: 'a', k: 'box', on: s.id, group: 'g', w: 9, h: 9 }), full({ id: 'b', k: 'box', on: s.id, group: 'g', x: 50, w: 9, h: 9 }), full({ id: 'r', k: 'arrow', on: s.id, from: { id: 'a' }, to: { id: 'b' }, pts: [[0, 0], [1, 1]] })], t = twin(s, on, 2);
  assert.ok(t.on.every((x) => x.on === t.slide.id && !on.some((o) => o.id === x.id))); assert.equal(t.on[2]!.from!.id, t.on[0]!.id); assert.equal(t.on[0]!.group, t.on[1]!.group); assert.notEqual(t.on[0]!.group, 'g');
});
test('drawn: words are escaped, an empty place shows nothing, a sheet has all of them', () => {
  const d = made(['picture', { title: 'A < B & "C"' }]), l = deckOf(d), s = slidesOf(l)[0]!, svg = slideSvg(s, shapesOn(l, s.id), 'paper', () => ''); assert.ok(svg.includes('A &#60; B &#38; &#34;C&#34;')); assert.ok(svg.includes('Georgia')); assert.ok(!svg.includes('#e6e6e6')); assert.equal(nameOf(shapesOn(l, s.id)), 'A < B & "C"');
  const h = sheetSvg([1, 2, 3].map((n) => ({ slide: s, on: bySlide(l).get(s.id)!, n })), 'sea', () => ''); assert.equal(h.svg.split('viewBox="0 0 1280 720"').length, 4); assert.equal(h.w, 2 * 1304 + 24); const deck: Thin = { id: DECK, k: 'deck', lay: 'sea' }; assert.equal(lookOf([full(deck)]), 'sea');
});
