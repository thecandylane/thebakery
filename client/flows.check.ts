// What the page keeps and counts of the workflow runs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeViews, paneName } from './panes-core.ts';
import { only, waits } from './types.ts';
import { STEPS, backOf, markOfStep, whyNot as pageWhy } from './run-view.ts';
import { SHIP, whyNot } from '../flows/recipe.ts';

const run = (id: string, project: string, state: string) => ({ id, title: `T ${id}`, project, space: `${project}-main`, state, parts: [] }), one = (p: object) => ({ a: { tabs: [{ id: 't1', tree: { k: 'p', id: 'p1' }, focus: 'p1', zoom: '' }], panes: { p1: p } } });
const s: any = { projects: [{ id: 'x' }, { id: 'y' }], spaces: [{ id: 'a', project: 'x' }], threads: [], approvals: [], machines: [], flows: { ready: true, fetching: false, runs: [run('r1', 'x', 'needs'), run('r2', 'y', 'needs'), run('r3', 'x', 'running')], triggers: [{ id: 't1', project: 'x' }, { id: 't2', project: 'y' }] } };

test('a run that waits is counted, and only in its own project', () => { assert.equal(waits(s), 2); assert.equal(waits(only(s, 'x')), 1); assert.deepEqual(only(s, 'y').flows!.runs.map((r) => r.id), ['r2']); assert.deepEqual(only(s, 'y').flows!.triggers.map((t) => t.id), ['t2']); });
test('the pane of a run comes back after a reload; a bad id is the form', () => {
  const back = mergeViews(s, one({ id: 'p1', kind: 'run', run: 'r1' })).a!.panes.p1!; assert.deepEqual(back, { id: 'p1', kind: 'run', run: 'r1' }); assert.equal(paneName(s, back), 'T r1');
  assert.deepEqual(mergeViews(s, one({ id: 'p1', kind: 'run', run: '../x' })).a!.panes.p1, { id: 'p1', kind: 'run' });
});
test('the arrow runs from the step that sent the work back to the builder', () => {
  const r: any = { round: 2, state: 'running', recipe: [{ id: 'plan', kind: 'plan', name: 'Plan' }, { id: 'build', kind: 'build', name: 'Build' }, { id: 'test', kind: 'check', name: 'Test' }, { id: 'review', kind: 'review', name: 'Review' }], parts: [{ step: 'plan', round: 1, state: 'done' }, { step: 'build', round: 2, state: 'done' }, { step: 'test', round: 1, state: 'done', out: 'again' }] };
  assert.deepEqual(backOf(r), { from: 2, to: 1 });
});
test('a plan stays done after the first round', () => {
  const r: any = { round: 2, state: 'running', recipe: [{ id: 'plan', kind: 'plan', name: 'Plan' }, { id: 'build', kind: 'build', name: 'Build' }], parts: [{ step: 'plan', round: 1, state: 'done' }, { step: 'build', round: 1, state: 'done' }] };
  assert.equal(markOfStep(r, 'plan'), 'done');
  assert.equal(markOfStep(r, 'build'), 'idle');
});
test('the editor refuses the same lists the desk refuses', () => {
  assert.equal(pageWhy(STEPS), '');
  assert.equal(pageWhy(SHIP), whyNot(SHIP));
  const bad = [{ id: 'review', kind: 'review', name: 'Review' }, { id: 'build', kind: 'build', name: 'Build' }, { id: 'you', kind: 'you', name: 'You' }, { id: 'commit', kind: 'commit', name: 'Commit' }];
  assert.equal(pageWhy(bad), 'Review before any build');
  assert.equal(pageWhy(bad), whyNot(bad));
  assert.equal(pageWhy([{ id: 'build', kind: 'build', name: 'Build' }, { id: 'commit', kind: 'commit', name: 'Commit' }]), 'One approval');
});
test('a project window keeps only that project’s saved steps', () => {
  const both: any = { ...s, flows: { ...s.flows, recipes: { x: SHIP, y: SHIP } } };
  assert.deepEqual(Object.keys(only(both, 'x').flows!.recipes ?? {}), ['x']);
});
