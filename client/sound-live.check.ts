// Real chats: setRealAgents, then the events live.ts sends. Not thread.status by hand.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { feedAgent, getState, setRealAgents, setRealProjects } from './store.ts';
import { createWatch, GAP, makeLead } from './sound.ts';
import { markOf } from './types.ts';
import type { Cue } from './sound.ts';
// Its server keeps files from the moment it is read in: in a folder of its own, never the owner's.
process.env.DESK_FILES = mkdtempSync(join(tmpdir(), 'desk-')); after(() => rmSync(process.env.DESK_FILES!, { recursive: true, force: true }));
const { shape } = await import('../desk/server.ts');
const { chatView } = await import('../desk/paseo-link.ts');

setRealProjects([{ id: 'acme', path: '/work/acme', color: 'yellow' }]);
const agent = (id: string, lead = '') => ({ id, project: 'acme', space: 'acme-main', runtime: 'codex', title: id, lead, live: true });
const seq = new Map<string, number>();
const ev = (id: string, e: Record<string, unknown>) => { const n = (seq.get(id) ?? 0) + 1; seq.set(id, n); feedAgent({ ...e, id, seq: n }); };

test('a real chat is silent on its first told state, even when that state is needs', () => {
  const played: Cue[] = [];
  let t = 1_000_000;
  const watch = createWatch({ play: (c) => played.push(c), now: () => t, focused: () => false });
  watch.see(getState());
  setRealAgents([agent('r1')]);
  watch.see(getState());   // placeholder idle
  ev('r1', { t: 'agent.started', model: 'm' });
  ev('r1', { t: 'agent.ask', ask: 'q1', kind: 'command', title: 'Bash', command: 'ls' });
  t += GAP;
  assert.equal(watch.see(getState()), null, 'idle then needs on load is the first told state');
  assert.deepEqual(played, []);
  ev('r1', { t: 'agent.asked', ask: 'q1', decision: 'allow' });
  ev('r1', { t: 'agent.turn', state: 'working' });
  watch.see(getState());
  ev('r1', { t: 'agent.ask', ask: 'q2', kind: 'command', title: 'Bash', command: 'pwd' });
  t += GAP;
  assert.equal(watch.see(getState()), 'needs', 'a later wait still sounds');
});

test('Paseo status error becomes failed, plays, shows on the mark, and clears when the chat works again', () => {
  const row = shape([{ id: 'p', name: 'acme', path: '/work/acme' }], [{ id: 'r2', title: 'r2', cwd: '/work/acme', status: 'error', provider: 'codex', createdAt: new Date().toISOString() }]).agents[0]!;
  assert.equal(row.failed, true, 'shape passes the error');
  assert.equal(row.working, false);
  const chat = chatView({ epoch: 'e', agent: { id: 'r2', status: 'error', cwd: '/work/acme' }, entries: [] });
  assert.equal(chat.failed, true, 'the chat view passes the error');

  const played: Cue[] = [];
  let t = 2_000_000;
  const watch = createWatch({ play: (c) => played.push(c), now: () => t, focused: () => false });
  setRealAgents([agent('r1'), agent('r2')]);
  ev('r2', { t: 'agent.started', model: 'm' });
  ev('r2', { t: 'agent.turn', state: 'working' });
  watch.see(getState());
  ev('r2', { t: 'agent.error', where: 'agent', message: 'usage limit' });
  ev('r2', { t: 'agent.turn', state: 'idle' });
  t += GAP;
  assert.equal(getState().threads.find((x) => x.id === 'r2')!.failed, true);
  assert.equal(markOf(getState(), 'r2'), 'stopped', 'the sidebar uses the mark that exists');
  assert.equal(watch.see(getState()), 'failed');
  ev('r2', { t: 'agent.turn', state: 'working' });
  watch.see(getState());
  assert.equal(getState().threads.find((x) => x.id === 'r2')!.failed, undefined);
});

test('needs waits out the 3 seconds and plays if that chat still waits; a lost done is fine', () => {
  const played: Cue[] = [];
  let t = 3_000_000;
  const watch = createWatch({ play: (c) => played.push(c), now: () => t, focused: () => false });
  setRealAgents([agent('r1'), agent('r2'), agent('r3')]);
  ev('r1', { t: 'agent.asked', ask: 'q2', decision: 'allow' });
  for (const id of ['r1', 'r2', 'r3']) { ev(id, { t: 'agent.started', model: 'm' }); ev(id, { t: 'agent.turn', state: 'working' }); }
  watch.see(getState());
  ev('r3', { t: 'agent.turn', state: 'idle' });
  t += GAP;
  assert.equal(watch.see(getState()), 'done');
  played.length = 0;
  ev('r1', { t: 'agent.ask', ask: 'q3', kind: 'command', title: 'Bash', command: 'ls' });
  t += 400;
  assert.equal(watch.see(getState()), null, 'too soon: needs waits');
  assert.deepEqual(played, []);
  t += GAP;
  assert.equal(watch.see(getState()), 'needs', 'still waiting, so it plays');
  assert.deepEqual(played, ['needs']);
});

test('two windows: the lead gives the name up on pagehide, so the other can play', () => {
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } };
  const a = makeLead(store, 'win-a'), b = makeLead(store, 'win-b');
  a.claim();
  assert.equal(a.isLead(false), true);
  assert.equal(b.isLead(false), false);
  a.drop();
  assert.equal(store.getItem('bakery.sound.lead'), null);
  assert.equal(b.isLead(false), true, 'with no name kept, a window that is not focused may play');
});
