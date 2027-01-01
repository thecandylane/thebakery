// node --test desk/engine/doctool.check.ts: a chat's want reaches the desk that waits for it, its answer comes back, and nobody hangs without a desk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askDoc, doneDoc, nextDoc } from './server/doctool.ts';

const me = { id: 'c1', title: 'Helper', provider: 'toy' };
test('a want goes to one desk, and back to the chat that asked', async () => {
  const open = nextDoc(5000), said = askDoc(me, { do: 'list', cwd: '/elsewhere', chat: 'other' }), w = (await open)!; assert.deepEqual({ ...w, id: '' }, { id: '', chat: 'c1', by: 'Helper', args: { do: 'list' } }, 'who asks is not what the chat says');
  assert.equal(await nextDoc(10), null, 'it is given once'); assert.equal(doneDoc(w.id, 'none', false), true); assert.equal(await said, 'none'); assert.equal(doneDoc(w.id, 'again', false), false);
  const early = askDoc(me, { do: 'read' }), x = (await nextDoc(10))!; doneDoc(x.id, 'No such document', true); await assert.rejects(early, /No such document/);
});
test('without a desk, and when the chat stops', async () => {
  await assert.rejects(askDoc(me, { do: 'list' }, { wait: 20 }), /Nothing was done/); const late = askDoc(me, { do: 'make' }, { wait: 40 }); await nextDoc(10); await assert.rejects(late, /Read the document before/);
  const stop = new AbortController(), p = askDoc(me, { do: 'list' }, { signal: stop.signal }); stop.abort(); await assert.rejects(p); assert.equal(await nextDoc(10), null, 'what was given up is not done later');
  assert.throws(() => askDoc(me, { do: 'make', text: 'x'.repeat(2e6) }), /too long/);
});
