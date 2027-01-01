// The name a saved picture gets, and the size of a drawing that says none. What the browser does is tried in desk/e2e/pic-tools.mjs. node --test client/pic-tools.check.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileName, svgBox } from './pic-tools.ts';

test('a saved picture keeps its name, and one that was turned into another kind gets that ending', () => {
  assert.equal(fileName('The shed.PNG', 'png'), 'The shed.PNG'); assert.equal(fileName('shed.jpg', 'jpeg'), 'shed.jpg');
  assert.equal(fileName('shed.v2.png', 'png', 'jpeg'), 'shed.v2.jpg'); assert.equal(fileName('plan.svg', 'svg+xml', 'png'), 'plan.png'); assert.equal(fileName('Picture', 'gif', 'webp'), 'Picture.webp');
  assert.equal(fileName('Picture', 'jpeg'), 'Picture.jpg', 'one without an ending gets that of its bytes'); assert.equal(fileName('v1.2', 'png'), 'v1.2.png'); assert.equal(fileName('odd', ''), 'odd');
  assert.equal(fileName('../a\\b:c\n.png', 'png'), '..-a-b-c.png'); assert.equal(fileName(' ', 'png'), 'Picture.png');
});

test('a drawing is as large as it says, else as its box', () => {
  assert.equal(svgBox('120', '80px', '0 0 10 10'), null); assert.equal(svgBox('4in', '2in', null), null);
  assert.deepEqual(svgBox(null, null, '0 0 60 40'), { w: 60, h: 40 }); assert.deepEqual(svgBox('100%', '100%', '-5,-5,60,40'), { w: 60, h: 40 });
  assert.deepEqual(svgBox('120', null, '0 0 60 40'), { w: 120, h: 80 }); assert.deepEqual(svgBox(null, '80', '0 0 60 40'), { w: 120, h: 80 });
  assert.deepEqual(svgBox(null, null, null), { w: 300, h: 150 }); assert.deepEqual(svgBox(null, null, '0 0 0 40'), { w: 300, h: 150 });
});
