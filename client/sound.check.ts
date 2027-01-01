// The quiet rules, driven by real status changes on the store, with a counting fake for the player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getState } from './store.ts';
import { createWatch, GAP } from './sound.ts';
import type { Cue } from './sound.ts';
import type { Thread } from './types.ts';

const played: Cue[] = [];
let t = 1_000_000, front: string | null = null, focused = true, lead = true;
const watch = createWatch({
  play: (c) => { played.push(c); },
  now: () => t,
  front: () => front,
  focused: () => focused,
  lead: () => lead,
});
const s = getState();
const thread = (id: string): Thread => { const x = s.threads.find((q) => q.id === id); assert.ok(x, id); return x; };
const see = () => watch.see(s);
const hear = () => { const out = [...played]; played.length = 0; return out; };

test('the first look is silent, even when a chat already needs you', () => {
  assert.equal(thread('review-inbox').status, 'needs');
  assert.equal(see(), null);
  assert.deepEqual(hear(), []);
});

test('needs you: any chat, also one another agent started', () => {
  const sub = thread('hub-docs');
  assert.equal(sub.lead, 'hub-core');
  sub.status = 'needs';
  t += GAP;
  assert.equal(see(), 'needs');
  assert.deepEqual(hear(), ['needs']);
  sub.status = 'working';
  see(); hear();
});

test('done: a chat the owner talks in, from working to finished; not a chat another agent started', () => {
  const owner = thread('hub-core'), sub = thread('hub-docs');
  owner.status = 'working'; sub.status = 'working';
  see(); hear();
  owner.status = 'idle';
  t += GAP;
  assert.equal(see(), 'done');
  assert.deepEqual(hear(), ['done']);
  owner.status = 'working'; see(); hear();
  sub.status = 'idle';
  t += GAP;
  assert.equal(see(), null, 'a builder finishing is silent');
  assert.deepEqual(hear(), []);
  sub.status = 'working'; see();
});

test('no done for the chat open in front in a focused window', () => {
  const owner = thread('hub-core');
  owner.status = 'working'; see(); hear();
  front = 'hub-core'; focused = true;
  owner.status = 'idle';
  t += GAP;
  assert.equal(see(), null);
  assert.deepEqual(hear(), []);
  owner.status = 'working'; see();
  focused = false;
  owner.status = 'idle';
  t += GAP;
  assert.equal(see(), 'done', 'unfocused, the same chat still sounds');
  hear();
  front = null; focused = true;
  owner.status = 'working'; see();
});

test('failed: a chat ends in an error', () => {
  const owner = thread('hub-core');
  owner.status = 'working'; owner.failed = false; see(); hear();
  owner.status = 'idle'; owner.failed = true;
  t += GAP;
  assert.equal(see(), 'failed');
  assert.deepEqual(hear(), ['failed']);
  owner.failed = false; owner.status = 'working'; owner.lead = 'relay-sync'; see();
  owner.status = 'idle'; owner.failed = true;
  t += GAP;
  assert.equal(see(), null, 'under a lead, the lead deals with it');
  owner.failed = false; owner.status = 'working'; delete owner.lead; see();
});

test('several at once make one sound, the most urgent', () => {
  const a = thread('hub-core'), b = thread('relay-sync'), c = thread('invite-flow');
  a.status = 'working'; b.status = 'working'; c.status = 'working';
  see(); hear();
  a.status = 'idle';
  b.failed = true; b.status = 'idle';
  c.status = 'needs';
  t += GAP;
  assert.equal(see(), 'needs');
  assert.deepEqual(hear(), ['needs']);
  b.failed = false; c.status = 'idle'; a.status = 'working'; b.status = 'working';
  see();
});

test('at most one sound every 3 seconds', () => {
  const a = thread('hub-core');
  a.status = 'working'; see(); hear();
  a.status = 'needs';
  t += GAP;
  assert.equal(see(), 'needs');
  hear();
  a.status = 'working'; see();
  a.status = 'idle';
  t += 500;
  assert.equal(see(), null, 'too soon');
  assert.deepEqual(hear(), []);
  a.status = 'working'; see();
  a.status = 'idle';
  t += GAP;
  assert.equal(see(), 'done');
  hear();
  a.status = 'working'; see();
});

test('a chat first seen, as on a load or when a machine comes back, is silent', () => {
  s.threads.push({ id: 'back-again', title: 'back', project: 'bakery-hq', space: 'hub', machine: 'mini', runtime: 'Codex', status: 'needs', lines: [] });
  t += GAP;
  assert.equal(see(), null);
  assert.deepEqual(hear(), []);
  const gone = s.threads.pop()!;
  see();
  s.threads.push({ ...gone, status: 'needs' });
  t += GAP;
  assert.equal(see(), null, 'coming back is a first look again');
  hear();
  s.threads.pop();
  see();
});

test('the cue names the chats it is for, and the pulse still comes when this window does not play', () => {
  const pulsed: string[][] = [];
  const w = createWatch({ play: () => {}, pulse: (ids) => pulsed.push(ids), now: () => t, front: () => front, focused: () => focused, lead: () => lead });
  const a = thread('hub-core');
  a.status = 'working'; w.see(s); pulsed.length = 0;
  a.status = 'idle';
  t += GAP;
  assert.equal(w.see(s), 'done');
  assert.deepEqual(pulsed, [['hub-core']]);
  a.status = 'working'; w.see(s); pulsed.length = 0;
  lead = false;
  a.status = 'needs';
  t += GAP;
  assert.equal(w.see(s), null);
  assert.deepEqual(pulsed, [['hub-core']]);
  lead = true;
  a.status = 'working'; w.see(s);
});

test('with two windows, only the lead plays', () => {
  const a = thread('hub-core');
  a.status = 'working'; see(); hear();
  lead = false;
  a.status = 'needs';
  t += GAP;
  assert.equal(see(), null);
  assert.deepEqual(hear(), []);
  lead = true;
  a.status = 'working'; see();
});

test('a needs the other window told is not told again when this one leads', () => {
  const a = thread('hub-core');
  lead = true; a.status = 'working'; see(); hear();
  lead = false; a.status = 'needs'; t += GAP;
  assert.equal(see(), null);
  lead = true; t += GAP;
  assert.equal(see(), null);
  assert.deepEqual(hear(), []);
  a.status = 'working'; see();
});
