// The chat in front, a finished chat not looked at, and the cue that names those chats. Each of these fails on today's desk (92096c8).
// Called by desk/checks.sh as `node --test client/*.check.ts`. client/marks.check.ts already tests the pixel state marks, so these live here.
// Reads State-like boards, Paseo-shaped agents for shape(), and setRealAgents records {id, project, space, runtime, title, lead, attention}.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { list } from './agent-list.ts';
import { clearFront, frontId, noteFront } from './front.ts';
import { createWatch, GAP } from './sound.ts';
import { feedAgent, getState, setRealAgents, setRealProjects } from './store.ts';
import type { Cue } from './sound.ts';
// Its server keeps files from the moment it is read in: in a folder of its own, never the owner's.
process.env.DESK_FILES = mkdtempSync(join(tmpdir(), 'desk-')); after(() => rmSync(process.env.DESK_FILES!, { recursive: true, force: true }));
const { shape } = await import('../desk/server.ts');

const t = (id: string, project: string, status: string) => ({ id, project, status, title: id, space: '', machine: 'laptop', runtime: 'claude', lines: [] });
const board: any = { projects: [{ id: 'alpha', color: 'yellow' }, { id: 'beta', color: 'red' }], threads: [t('here', 'alpha', 'working'), t('fresh', 'beta', 'done'), t('asks', 'beta', 'needs'), t('busy', 'alpha', 'working'), t('quiet', 'alpha', 'idle'), t('still', 'beta', 'idle')], approvals: [{ thread: 'asks' }], scope: { project: 'all' }, machines: [{ id: 'laptop', title: 'Mac', kind: 'node' }] };

test('1: the chat in front is the one marked; the project is not; a folded line holds it; the last chat stays until another is in front or its pane closes', () => {
  clearFront();
  noteFront('here');
  assert.equal(frontId(), 'here');
  assert.equal(frontId((id) => id === 'here'), 'here', 'losing the window does not clear it');
  noteFront('fresh');
  assert.equal(frontId(), 'fresh');
  assert.equal(frontId((id) => id !== 'fresh'), '', 'its pane closed');
  const open = list(board, { by: 'machine', flipped: new Set(), whole: false, front: 'here' })[0]!;
  const chats = open.projects.flatMap((g) => g.chats);
  assert.deepEqual(chats.filter((c) => c.cur).map((c) => c.id), ['here']);
  assert.equal(open.projects.find((g) => g.id === 'alpha')!.cur, true);
  assert.equal(open.projects.find((g) => g.id === 'beta')!.cur, false);
  const folded = list(board, { by: 'machine', flipped: new Set(['p:alpha']), whole: false, front: 'here' })[0]!;
  assert.equal(folded.projects.find((g) => g.id === 'alpha')!.hold, true);
  assert.equal(folded.projects.find((g) => g.id === 'alpha')!.chats.length, 0);
});

test('2: a finished chat the owner has not looked at is done; a chat another chat started is not; an error is the stopped mark and stays not looked at', () => {
  const row = shape([{ id: 'p', name: 'acme', path: '/work/acme' }], [{ id: 'fin', title: 'fin', cwd: '/work/acme', status: 'idle', provider: 'codex', createdAt: new Date().toISOString(), requiresAttention: true, attentionReason: 'finished', attentionTimestamp: 't1' }]).agents[0]!;
  assert.deepEqual(row.attention, { reason: 'finished', at: 't1' });
  const err = shape([{ id: 'p', name: 'acme', path: '/work/acme' }], [{ id: 'bad', title: 'bad', cwd: '/work/acme', status: 'idle', provider: 'codex', createdAt: new Date().toISOString(), requiresAttention: true, attentionReason: 'error', attentionTimestamp: 't2' }]).agents[0]!;
  assert.equal(err.failed, true);
  assert.equal(err.attention?.reason, 'error');

  setRealProjects([{ id: 'acme', path: '/work/acme', color: 'yellow' }]);
  const agent = (id: string, lead = '', attention?: { reason: 'finished' | 'error' | 'permission'; at: string }) => ({ id, project: 'acme', space: 'acme-main', runtime: 'codex', title: id, lead, live: true, ...(attention ? { attention } : {}) });
  setRealAgents([agent('own', '', { reason: 'finished', at: 't1' }), agent('kid', 'own', { reason: 'finished', at: 't1' }), agent('bad', '', { reason: 'error', at: 't2' })]);
  const own = getState().threads.find((x) => x.id === 'own')!, kid = getState().threads.find((x) => x.id === 'kid')!, bad = getState().threads.find((x) => x.id === 'bad')!;
  assert.equal(own.status, 'done', 'the owner\'s finished chat');
  assert.equal(kid.status, 'idle', 'a chat another chat started never lights up when it finishes');
  assert.equal(bad.failed, true);
  assert.notEqual(bad.status, 'done');
  feedAgent({ id: 'own', seq: 1, t: 'agent.started', model: 'm' });
  setRealAgents([agent('own'), agent('kid', 'own'), agent('bad')]);
  assert.equal(getState().threads.find((x) => x.id === 'own')!.status, 'idle', 'cleared, it is quiet again');
});

test('3: done and needs are the waiting rows; the lit one is marked even when it waits', () => {
  const open = list(board, { by: 'machine', flipped: new Set(), whole: false, front: 'asks' })[0]!;
  const chats = open.projects.flatMap((g) => g.chats);
  assert.equal(chats.find((c) => c.id === 'fresh')!.st, 'done');
  assert.equal(chats.find((c) => c.id === 'asks')!.st, 'needs');
  assert.equal(chats.find((c) => c.id === 'asks')!.cur, true);
  assert.deepEqual(chats.filter((c) => c.st === 'done' || c.st === 'needs' || c.cur).map((c) => c.id).sort(), ['asks', 'fresh']);
});

test('4: createWatch hands over which chats the cue is for, even when it does not play', () => {
  const pulsed: string[][] = [], played: Cue[] = [];
  let t0 = 1_000_000, lead = true;
  const watch = createWatch({ play: (c) => played.push(c), pulse: (ids) => pulsed.push(ids), now: () => t0, focused: () => false, lead: () => lead });
  const s = { threads: [{ id: 'a', status: 'working', title: 'a', project: 'p', space: '', machine: 'laptop', runtime: 'claude', lines: [] }, { id: 'b', status: 'working', title: 'b', project: 'p', space: '', machine: 'laptop', runtime: 'claude', lines: [], lead: 'a' }] } as any;
  watch.see(s);
  s.threads[0].status = 'done';
  t0 += GAP;
  assert.equal(watch.see(s), 'done');
  assert.deepEqual(pulsed, [['a']]);
  assert.deepEqual(played, ['done']);
  pulsed.length = 0; played.length = 0;
  s.threads[0].status = 'working'; watch.see(s);
  lead = false;
  s.threads[0].status = 'needs';
  t0 += GAP;
  assert.equal(watch.see(s), null, 'the other window plays');
  assert.deepEqual(pulsed, [['a']], 'the pulse still comes');
  assert.deepEqual(played, []);
  s.threads[1].status = 'needs';
  pulsed.length = 0;
  lead = true;
  t0 += GAP;
  watch.see(s);
  assert.deepEqual(pulsed, [['b']], 'a chat another chat started still pulses when it needs the owner');
});

test('5: the burger and the bell count done and needs; the order of the rows stays', () => {
  const before = list(board, { by: 'machine', flipped: new Set(), whole: false, front: 'here' })[0]!.projects.flatMap((g) => g.chats.map((c) => c.id));
  const again = list(board, { by: 'machine', flipped: new Set(), whole: false, front: 'fresh' })[0]!.projects.flatMap((g) => g.chats.map((c) => c.id));
  assert.deepEqual(again, before, 'lighting another chat does not reorder the rows');
  assert.equal(board.threads.filter((x: any) => x.status === 'done').length, 1);
  assert.equal(board.threads.filter((x: any) => x.status === 'needs').length, 1);
});
