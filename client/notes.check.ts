// What a note says of itself, the lines that go into one, and where the stickies stand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, text } from './docs-core.ts';
import { cleanNoteLook, linesOf, moreOf, titleOf } from './note-core.ts';
import { cleanSticky, freeSpot, isSticky, stickyId, stickyWin } from './stickies.ts';

test('the first line with words is the title, the rest goes on behind it', () => {
  const ops = clean([{ insert: '\n  \n  Call   the bank \n\ntomorrow\nat 9:00\n' }]);
  assert.equal(titleOf(ops, text(ops)), 'Call the bank'); assert.equal(moreOf(text(ops)), 'tomorrow at 9:00');
  assert.equal(titleOf([{ insert: '\n' }], ''), 'New note'); const pic = [{ insert: { image: 'a'.repeat(64) } }, { insert: '\n' }]; assert.equal(titleOf(pic, text(pic)), 'Picture'); assert.equal(titleOf([], 'x'.repeat(200)).length, 80);
});
test('a look holds a colour that is there and a pin, nothing else', () => {
  for (const v of [null, 1, { color: 'constructor' }, { color: '__proto__', pin: 'yes' }, { color: 'red;x:url(//a)' }]) assert.deepEqual(cleanNoteLook(v), { color: 'yellow', pin: false }); assert.deepEqual(cleanNoteLook({ color: 'blue', pin: true, x: 1 }), { color: 'blue', pin: true });
});
test('lines go in as they are, with the signs of a list', () => {
  const ops = clean(linesOf('# Shop\n- [ ] milk\n- [x] eggs\n* bread\n2. jam\n2 < 3 & **so**\n\nend\n'));
  assert.equal(text(ops), 'Shop\nmilk\neggs\nbread\njam\n2 < 3 & **so**\n\nend'); assert.deepEqual(ops.filter((o) => o.attributes).map((o) => o.attributes!.list ?? o.attributes!.header), [1, 'unchecked', 'checked', 'bullet', 'ordered']);
});
test('a sticky is a window of the desk that names one note and nothing else', () => {
  const id = '01234567-89ab-cdef-0123-456789abcdef'; for (const v of [null, {}, { id: 'x' }, { id: `${id}&x=1` }, { id: '../../a' }]) assert.equal(cleanSticky(v), null);
  const s = cleanSticky({ id, title: 'A', color: 'no', fresh: 1 })!; assert.deepEqual(s, { id, title: 'A', color: 'yellow' }); const w = stickyWin(s); assert.equal(w.src, `windows/notepad.html?note=${id}`); assert.ok(isSticky(w.id) && w.id === stickyId(s)); assert.deepEqual(w.can, ['note.is', 'note.show', 'note.gone']);
});
test('stickies lie beside each other while there is room, and a little apart when there is none', () => {
  const area = { w: 1200, h: 700 }, all: { x: number; y: number; w: number; h: number }[] = []; for (let i = 0; i < 6; i++) all.push({ ...freeSpot(area, 200, all), w: 264, h: 264 });
  for (const a of all) { assert.ok(a.x >= 200 && a.x + a.w <= area.w && a.y + a.h <= area.h); for (const b of all) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); }
  assert.notDeepEqual(freeSpot({ w: 500, h: 300 }, 0, all.slice(0, 1)), freeSpot({ w: 500, h: 300 }, 0, all.slice(0, 2)));
});
