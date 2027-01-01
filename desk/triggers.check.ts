// When a workflow starts by itself, and when it does not.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lastDue, triggers } from './triggers.ts';
import type { Seen } from './triggers.ts';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();   // December 2026: the 21st is a Monday
const one = (o: object): any => ({ project: 'p', space: 'p-main', text: 'tidy up', build: 'codex', review: 'claude', ...o });
function world() {
  const w = { now: at(21, 8), started: [] as any[], refuse: '', agents: [] as Seen[], saved: [] as any };
  const make = () => triggers({ load: async () => structuredClone(w.saved), save: async (l) => { w.saved = structuredClone(l); }, now: () => w.now, agents: async () => structuredClone(w.agents),
    start: async (t, by) => { if (w.refuse) throw new Error(w.refuse); w.started.push({ on: t.on, ...by }); return { id: `r${w.started.length}` }; } });
  return { w, make };
}
const agent = (o: Partial<Seen>): Seen => ({ id: 'a', working: false, waits: false, asked: 1, own: false, cut: false, ...o });

test('the last time a clock stood for', () => {
  assert.equal(lastDue('all', '09:00', at(21, 9)), at(21, 9)); assert.equal(lastDue('all', '09:00', at(21, 8, 59)), at(20, 9));
  assert.equal(lastDue('work', '09:00', at(21, 8)), at(18, 9), 'Monday morning: Friday'); assert.equal(lastDue('3', '09:00', at(22, 8)), at(16, 9));
});
test('a clock starts once at its time, also over a restart, and not when it is off', async () => {
  const { w, make } = world(); let t = make(); const { id } = await t.put(one({ on: 'clock', days: 'work', time: '09:00' }));
  await t.tick(); assert.equal(w.started.length, 0, 'a time from before it was made is not made up for');
  w.now = at(21, 9, 0) + 5000; await t.tick(); await t.tick(); t = make(); await t.tick(); assert.equal(w.started.length, 1); assert.equal(t.list()[0]!.ran!.run, 'r1');
  await t.turn(id, false); w.now = at(22, 9, 1); await t.tick(); await t.turn(id, true); await t.tick(); assert.equal(w.started.length, 1, 'off at nine, on again after: not today');
});
test('a time that was slept through is late for an hour, then missed and said', async () => {
  const { w, make } = world(), t = make(); await t.put(one({ on: 'clock', days: 'all', time: '09:00' }));
  w.now = at(21, 9, 50); await t.tick(); assert.equal(w.started.length, 1);
  w.now = at(22, 11); await t.tick(); await t.tick(); assert.equal(w.started.length, 1); assert.deepEqual([t.list()[0]!.not!.at, /slept/.test(t.list()[0]!.not!.why)], [at(22, 9), true]);
});
test('a run that is refused is not tried again, and says why', async () => {
  const { w, make } = world(), t = make(); await t.put(one({ on: 'clock', days: 'all', time: '09:00' })); w.refuse = 'A run is at work in this space';
  w.now = at(21, 9); await t.tick(); w.refuse = ''; w.now += 60000; await t.tick(); assert.equal(w.started.length, 0); assert.equal(t.list()[0]!.not!.why, 'A run is at work in this space');
  w.now = at(22, 9); await t.tick(); assert.equal(t.list()[0]!.not, undefined);
});
test('no clock run beside a chat that works there; the chats of a run are not in its way', async () => {
  for (const [own, n] of [[false, 0], [true, 1]] as [boolean, number][]) { const { w, make } = world(), t = make(); await t.put(one({ on: 'clock', days: 'all', time: '09:00' })); w.agents = [agent({ working: true, own })]; w.now = at(21, 9); await t.tick(); assert.equal(w.started.length, n); if (!n) assert.match(t.list()[0]!.not!.why, /Another agent/); }
});
test('an agent that is done starts one run for one turn', async () => {
  const { w, make } = world(), t = make(); w.agents = [agent({ asked: 5 })]; await t.put(one({ on: 'agent' }));
  await t.tick(); await t.tick(); assert.equal(w.started.length, 0, 'what was done before does not count');
  w.agents = [agent({ asked: 9, working: true })]; await t.tick(); w.agents = [agent({ asked: 9 })]; await t.tick(); await t.tick(); assert.deepEqual(w.started, [{ on: 'agent', agent: 'a' }]);
  w.agents = [agent({ asked: 12 })]; await t.tick(); assert.equal(w.started.length, 2, 'a turn shorter than the time between two looks');
});
test('a turn that ends while the desk is closed counts at the next look, once; a moment with no list changes nothing', async () => {
  const { w, make } = world(); let t = make(); w.agents = [agent({ id: 'old', asked: 2 }), agent({ working: true })]; await t.put(one({ on: 'agent' })); await t.tick();
  t = make(); w.agents = []; await t.tick(); w.agents = [agent({ id: 'old', asked: 2 }), agent({})]; await t.tick(); t = make(); await t.tick(); assert.deepEqual(w.started, [{ on: 'agent', agent: 'a' }]);
  assert.equal('was' in t.list()[0]!, false);
});
test('no run for an agent of a run, one that was stopped, one that asks, or while another works', async () => {
  for (const o of [{ own: true }, { cut: true }, { waits: true }] as Partial<Seen>[]) { const { w, make } = world(), t = make(); await t.put(one({ on: 'agent' })); w.agents = [agent({ working: true })]; await t.tick(); w.agents = [agent(o)]; await t.tick(); assert.equal(w.started.length, 0, JSON.stringify(o)); }
  const { w, make } = world(), t = make(); await t.put(one({ on: 'agent' })); w.agents = [agent({ working: true }), agent({ id: 'b', working: true })]; await t.tick();
  w.agents = [agent({}), agent({ id: 'b', working: true })]; await t.tick(); assert.equal(w.started.length, 0); w.agents = [agent({}), agent({ id: 'b' })]; await t.tick(); assert.deepEqual(w.started, [{ on: 'agent', agent: 'b' }]);
});
test('a ticket is taken only in its own project, and says why when no run can start; it goes the usual way only where the trigger is off', async () => {
  const { w, make } = world(), t = make(); await t.put(one({ on: 'ticket' })); assert.equal(await t.ticket('other', 'x'), ''); assert.equal(await t.ticket('p', 'AB-1: x'), 'r1');
  w.refuse = 'no'; await assert.rejects(t.ticket('p', 'AB-2: y'), /^Error: no$/); await t.turn(t.list()[0]!.id, false); assert.equal(await t.ticket('p', 'AB-2: y'), ''); await assert.rejects(t.put(one({ on: 'ticket' })), /has one/);
});
