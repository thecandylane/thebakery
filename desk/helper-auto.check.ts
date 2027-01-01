// node --test desk/helper-auto.check.ts: a helper that works without asking goes back to asking once its folder is open, once, and never for a guess.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askAgain } from './helper-auto.ts';
import { labelsOf } from './go-on.ts';

const modes = ['plan', 'default', 'acceptEdits', 'auto', 'bypassPermissions'].map((id) => ({ id }));
const kid = (id: string, more: object = {}) => ({ id, cwd: '/shop', provider: 'claude', currentModeId: 'auto', availableModes: modes, metadata: { 'bakery.helper': 'lead', 'bakery.auto': true }, labels: {}, ...more });
const run = async (agents: any[], open: string[] | Error = ['/shop'], fail = '', now = Date.now()) => {
  const did: string[] = [], look = async () => { if (open instanceof Error) throw open; return new Set(open); };
  await askAgain('', agents, look, async (o) => { if (o.type === 'set_agent_mode_request' && fail === o.agentId) throw new Error('it did not start'); did.push([o.agentId, o.modeId ?? JSON.stringify(o.patch ?? o.labels)].join(' ')); }, now); return did;
};
const gone = '{"bakery.auto":null}';

test('once the folder is open it asks again, and its mark goes after the mode, not before', async () => {
  assert.deepEqual(await run([kid('a')]), ['a default', 'a ' + gone]);
  assert.deepEqual(await run([kid('c', { provider: 'codex', currentModeId: 'auto-review', availableModes: ['auto', 'auto-review', 'full-access'].map((id) => ({ id })) })]), ['c auto', 'c ' + gone]);
  assert.deepEqual(await run([kid('d', { availableModes: [] })]), ['d default', 'd ' + gone], 'the engine let its program go');
  assert.deepEqual(await run([kid('e', { metadata: {}, labels: { 'bakery.auto': '1' } })]), ['e default', 'e {"bakery.auto":""}'], 'it went on fresh');
  assert.equal(labelsOf({ auto: true } as never)['bakery.auto'], '1'); assert.equal(labelsOf({} as never)['bakery.auto'], undefined);
});

test('nothing changes in a locked folder, when nobody knows, or for a chat without the mark', async () => {
  assert.deepEqual(await run([kid('a')], []), []); assert.deepEqual(await run([kid('a')], new Error('away')), []);
  assert.deepEqual(await run([kid('a', { metadata: { 'bakery.helper': 'lead' } }), kid('b', { metadata: {}, labels: { 'bakery.auto': '' } }), kid('c', { archivedAt: 'x' })]), []);
});

test('the mode the owner chose by hand since then stands', async () => {
  assert.deepEqual(await run([kid('p', { currentModeId: 'plan' }), kid('f', { currentModeId: 'bypassPermissions' })]), ['p ' + gone, 'f ' + gone]);
});

test('one that cannot be changed keeps its mark, so its fence, and is tried again after a minute', async () => {
  const t = Date.now(), was = console.error; console.error = () => {};
  try {
    assert.deepEqual(await run([kid('x'), kid('y')], ['/shop'], 'x', t), ['y default', 'y ' + gone]);
    assert.deepEqual(await run([kid('x')], ['/shop'], '', t + 5000), []); assert.deepEqual(await run([kid('x')], ['/shop'], '', t + 61000), ['x default', 'x ' + gone]);
  } finally { console.error = was; }
});
