// Which chats a run that ended takes off the sidebar.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { putAway } from './put-away.ts';

const part = (agent?: string): any => ({ step: 'build', round: 1, agent });
const run = { agents: { build: { id: 'b2', n: 2 }, review: { id: 'r', n: 1 } }, parts: [part('b1'), part('b2'), part('r'), part()] };
const go = async (r: any, chats: Record<string, any>) => { const away: string[] = [], all = await putAway(r, async (id) => chats[id] ?? null, async (id) => { away.push(id); }); return { all, away }; };

test('every chat the run made goes, also one that was replaced; not one that is there already', async () => {
  assert.deepEqual(await go(run, { b1: { status: 'idle' }, b2: { status: 'idle' }, r: { status: 'idle', archivedAt: 'x' } }), { all: true, away: ['b2', 'b1'] });
});
test('the owner’s own chat that the run took up stays', async () => {
  assert.deepEqual(await go({ ...run, from: { agent: 'b2', words: '' } }, { b2: { status: 'idle' }, r: { status: 'idle' } }), { all: true, away: ['r'] });
});
test('one at work or with a question stays until later', async () => {
  assert.deepEqual(await go(run, { b2: { status: 'running' }, r: { status: 'idle', pendingPermissions: [{}] }, b1: { status: 'error' } }), { all: false, away: ['b1'] });
});
