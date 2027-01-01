import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstProjects, placement } from './sidebar.ts';

const folders = [
  { id: 'port', common: 'main', origin: 'port' }, { id: 'pier' },
  { id: 'tree', common: 'main', worktree: true }, { id: 'loose', origin: 'port' },
  { id: 'copy', origin: 'port' }, { id: 'other' },
].map(p => ({ ...p, machine: 'laptop' }));
const agents = [
  { id: 'one', project: 'port' }, { id: 'two', project: 'pier' },
  { id: 'a', project: 'tree', lead: 'two' }, { id: 'b', project: 'loose', lead: 'two' },
];
test('first list: projects with a chat of the owner or with none, never a worktree or a folder only builders use. Later folders do not grow it', () => {
  const owners = firstProjects(folders, [agents[0]!, { id: 'c', project: 'tree' }, agents[3]!]);
  assert.deepEqual(owners, ['port', 'pier', 'copy', 'other']);
  assert.equal(placement([...folders, { id: 'late', machine: 'laptop' }], [...agents, { id: 'd', project: 'late' }], owners).late, undefined);
});
test('common git folder before lead, lead before origin, no match stays in Other', () => {
  assert.deepEqual(placement(folders, agents, ['port', 'pier']), {
    port: 'port', pier: 'pier', tree: 'port', loose: 'pier', copy: 'port',
  });
});
