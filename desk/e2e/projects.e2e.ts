// Projects: one comes on the list by its folder. Remove from sidebar takes it off the first list, one step, and Undo brings it back. Its chats, its files and Paseo stay.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bridge, dom, finish, press, q, S, spin } from './e2e.ts';

const id = `gone-${Date.now() % 1e7}`, at = join(process.cwd(), id), git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: at });
mkdirSync(at); writeFileSync(join(at, 'keep.txt'), 'mine\n'); git('init', '-q'); git('add', '.'); git('commit', '-qm', 'one');
assert.equal((await bridge.repos.add(join(at, 'no-such'))).ok, false, 'a folder that is not there is refused');
const cancelled = await bridge.repos.add(); assert.ok(cancelled.ok && !cancelled.data, 'no folder chosen is no error');
const r = await bridge.repos.add(at); assert.ok(r.ok && r.data.id === id, JSON.stringify(r));
if (q('[data-k="fd-n:laptop"]')?.attrs['aria-expanded'] !== 'true') { await spin(() => q('[data-k="fd-n:laptop"]'), 'it has no agent yet, so it is in that row'); press('[data-k="fd-n:laptop"]'); }
await spin(() => q(`[data-project="${id}"]`), 'it is in the sidebar');
const w = await bridge.git.worktreeAdd(id, 'side'); assert.ok(w.ok, JSON.stringify(w));
const l = await bridge.git.worktrees(id), side = l.data.find((x: any) => !x.main).path; assert.ok(existsSync(join(side, 'keep.txt')), side);
const a = await bridge.agents.create({ project: id, space: `${id}-main`, runtime: 'claude', model: 'claude-haiku-5-5', title: 'In it' }); assert.ok(a.ok, JSON.stringify(a));
await spin(() => S().threads.some((t) => t.id === a.data.id), 'its agent is on the list');
const b = await bridge.agents.create({ project: id, space: l.data.find((x: any) => !x.main).id, runtime: 'claude', model: 'claude-haiku-5-5', title: 'In the side' }); assert.ok(b.ok, JSON.stringify(b));
await spin(() => S().threads.some((t) => t.id === b.data.id), 'so is the one in its worktree'); assert.equal(S().threads.find((t) => t.id === b.data.id)!.project, id, 'and it is in this project, not in one of its own');
console.log('ADD OK');
press(`[data-k="do-${id}"]`); await dom.idle(2);
assert.ok(q('.k-menu [data-k="m-sidebar"]'), 'Remove from sidebar, one step');
assert.match(q('.k-menu [data-k="m-sidebar"]').textContent, /Remove from sidebar/);
assert.equal(q('.k-menu [data-k="m-remove"]'), null, 'the old Remove is gone');
dom.press(q('.k-menu [data-k="m-sidebar"]'));
await spin(() => S().sidebar?.home[id] !== id, 'it leaves the first list');
assert.ok(S().projects.some((p) => p.id === id), 'Paseo is unchanged');
assert.ok(S().threads.some((t) => t.id === a.data.id) && S().threads.some((t) => t.id === b.data.id), 'its chats stay');
assert.ok(existsSync(join(at, 'keep.txt')) && existsSync(join(side, 'keep.txt')), 'its files stay');
await spin(() => q('.k-menu [data-k="m-undo-sidebar"]'), 'Undo is there');
dom.press(q('.k-menu [data-k="m-undo-sidebar"]'));
await spin(() => S().sidebar?.home[id] === id, 'Undo brings it back to the first list');
assert.ok(q(`[data-project="${id}"]`) && q(`[data-thread="${a.data.id}"]`), 'the row and its chat are back');
assert.ok((await bridge.repos.remove(id)).ok, 'it was still in Paseo, so the test can put it away');
assert.ok((await bridge.agents.kill(a.data.id)).ok && (await bridge.agents.kill(b.data.id)).ok, 'the test agents are put away');
await spin(() => !S().threads.some((t) => t.id === a.data.id), 'they leave the list');
finish();
