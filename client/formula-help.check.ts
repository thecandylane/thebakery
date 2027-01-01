// The help while a formula is typed: what the caret is in, and what is shown of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hint, part, parts } from './formula-help.ts';

const at = (t: string) => { const i = t.indexOf('|'); return hint(t.replace('|', ''), i); };
test('a name that is being typed', () => {
  assert.deepEqual(at('=SU|'), { name: 'SU', at: 1 }); assert.deepEqual(at('=1+av|+2'), { name: 'av', at: 3 }); assert.deepEqual(at('=SUM(A1,MA|)'), { name: 'MA', at: 8, fn: 'SUM', arg: 1 });
  for (const t of ['SU|', '=S|U', '="SU|', "='SU|", '=SU|(', '=Sheet1!A|', '=$A|', '=A1:B|', '=SU|!A1', '=12|']) assert.equal(at(t).name, undefined, t);
});
test('the brackets the caret is in', () => {
  assert.deepEqual(at('=SUM(|'), { fn: 'SUM', arg: 0 }); assert.deepEqual(at('=sum(1,2,|)'), { fn: 'SUM', arg: 2 }); assert.deepEqual(at('=IF(SUM(1,2)>1,|'), { fn: 'IF', arg: 1 }); assert.deepEqual(at('=IF(SUM(1,|2)>1,3)'), { fn: 'SUM', arg: 1 });
  assert.deepEqual(at('=IF("a,(b",|'), { fn: 'IF', arg: 1 }); assert.deepEqual(at('=SUM((1+2)*(3,|'), { fn: 'SUM', arg: 0 }); assert.deepEqual(at('=SUM({1,2},|'), { fn: 'SUM', arg: 1 }); assert.deepEqual(at('=SUM(1)|'), {});
});
test('what goes between them', () => {
  assert.deepEqual(parts(['number1', 'number2?*']), ['number1', '[number2]', '...']); assert.deepEqual(parts(['lookupValue', 'ifNotFound?', 'row_num']), ['lookup value', '[if not found]', 'row num']);
  const s = ['sumRange', 'range1', 'criteria1', 'range2?*', 'criteria2?*']; assert.deepEqual([0, 2, 3, 4, 5, 6, 7].map((i) => part(s, i)), [0, 2, 3, 4, 3, 4, 3]); assert.equal(part(['a'], 1), -1);
});
