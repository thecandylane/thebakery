// Vessels: a role per machine, a pure Life per (role, seed, t), whole sprites, and parts that stay inside the vessel's box.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLE_WORDS, SKY, SPRITES, VH, VW, lifeAt, lineOf, movesAt, roleOf, setFleet, topOf, wordOf } from './vessels.ts';
import { FLEETS, PENNANTS } from './world/worlds/fleets.ts';
import { WORLDS } from './world/worlds/list.ts';
import type { Role } from './types.ts';

const ROLES = Object.keys(ROLE_WORDS) as Role[];
const times = Array.from({ length: 400 }, (_, i) => i * 0.37);

test('roleOf: the given role, else a client is a submarine, else a stable surface pick', () => {
  assert.equal(roleOf({ id: 'x', kind: 'node', role: 'island' }), 'island');
  assert.equal(roleOf({ id: 'x', kind: 'client', role: 'rig' }), 'rig');
  assert.equal(roleOf({ id: 'phone', kind: 'client' }), 'sub');
  const a = roleOf({ id: 'vps-9', kind: 'node' });
  assert.equal(roleOf({ id: 'vps-9', kind: 'node' }), a);
  assert.notEqual(a, 'sub');
  assert.ok(ROLES.includes(a));
  assert.equal(roleOf({ id: 'x', kind: 'node', role: 'nope' as Role }) in ROLE_WORDS, true);   // an unknown role falls back
});

test('every sprite is VW wide and VH tall', () => {
  for (const r of ROLES) {
    assert.equal(SPRITES[r].length, VH, r);
    for (const row of SPRITES[r]) assert.equal(row.length, VW, r);
  }
});

test('lifeAt: same input, same Life; an online vessel changes over time; offline is empty', () => {
  for (const r of ROLES) {
    assert.deepEqual(lifeAt(r, 7, 3.2, true), lifeAt(r, 7, 3.2, true), r);
    assert.deepEqual(lifeAt(r, 7, 3.2, false), { bob: 0, parts: [] }, r);
    const seen = new Set(times.map((t) => JSON.stringify(lifeAt(r, 7, t, true))));
    assert.ok(seen.size > 1, `${r} moves`);
  }
});

test('each role shows its own life at some time', () => {
  const want: Record<Role, string[]> = {
    island: ['bird', 'palm'], tug: ['smoke'], rig: ['flare'], carrier: ['jet', 'light'], sub: ['periscope', 'bubble'],
  };
  for (const r of ROLES) {
    const kinds = new Set(times.flatMap((t) => lifeAt(r, 7, t, true).parts.map((p) => p.k)));
    for (const k of want[r]) assert.ok(kinds.has(k), `${r} has ${k}`);
  }
  // the island's bird is not always there: the sky is empty a while
  assert.ok(times.some((t) => !lifeAt('island', 7, t, true).parts.some((p) => p.k === 'bird')));
});

test('the parts stay inside the box and the hulls that sit still do not bob', () => {
  for (const r of ROLES) for (const seed of [0, 7, 123456789]) for (const t of times) {
    const l = lifeAt(r, seed, t, true);
    assert.ok(Math.abs(l.bob) <= 1);
    for (const p of l.parts) {
      assert.ok(p.y >= 0 && p.y < VH + SKY, `${r} ${p.k} y ${p.y}`);
      assert.ok(p.x >= -4 && p.x <= VW + 4, `${r} ${p.k} x ${p.x}`);
    }
  }
  for (const r of ['island', 'rig'] as const) for (const t of times) assert.equal(lifeAt(r, 7, t, true).bob, 0);
});

test('every world beside the sea has five machines of its own and its own flag, drawn in its own colours', () => {
  assert.deepEqual(Object.keys(FLEETS).sort(), WORLDS.map((w) => w.id).sort()); const words = new Set<string>(Object.values(ROLE_WORDS)), seen = new Set<string>();
  for (const [id, f] of Object.entries(FLEETS)) for (const r of ROLES) {
    const h = f.hulls[r], at = `${id} ${h.word}`; assert.ok(!words.has(h.word), `${at} is a name of its own`); words.add(h.word);
    assert.ok(!seen.has(h.rows.join())); seen.add(h.rows.join());
    assert.ok(h.rows.length <= VH + SKY - 2 && f.sink < h.rows.length, `${at} fits the box`); h.rows.forEach((row, i) => assert.equal(row.length, VW, `${at} row ${i}`));
    assert.equal(h.rows.join('').split('*').length, 2, `${at} has one lamp`);
    for (const ch of h.rows.join('') + (h.moves ?? []).map((q) => (q.way === 'rise' ? q.puff.join('') : q.frames.flat().join(''))).join('')) assert.ok(ch === '.' || ch === '*' || f.pal[ch], `${at}: no colour ${ch}`);
    const frames = times.map((t) => movesAt(h, 7, t, true)); assert.ok(new Set(frames.map((q) => JSON.stringify(q))).size > 1, `${at} moves`);
    for (const q of frames.flat()) { assert.ok(q.y >= 0 && q.y + q.rows.length <= VH + SKY, `${at} row ${q.y}`); for (const row of q.rows) assert.ok(q.x >= -4 && q.x + row.length <= VW + 4, `${at} x ${q.x}`); }
    assert.deepEqual(movesAt(h, 7, 3.2, false), movesAt(h, 7, 9.9, false), `${at} stands still while it is offline`);
  }
  for (const [id, p] of Object.entries(PENNANTS)) for (const [cloth, wide] of [[p.short, 6], [p.long, 10]] as const) { assert.equal(cloth.length, 4); for (const row of cloth) { assert.equal(row.length, wide, id); for (const ch of row) assert.ok(ch === '.' || ch === 'P' || p.pal?.[ch], `${id}: no colour ${ch}`); } }
});

test('with another background every machine is another thing, and the sea has its ships back', () => {
  const m = { id: 'x', kind: 'node', role: 'rig' } as Parameters<typeof wordOf>[0]; assert.equal(wordOf(m), 'oil rig'); const line = lineOf(m);
  setFleet(FLEETS.volcano); assert.equal(wordOf(m), 'steam works'); assert.ok(topOf(m) > 0 && topOf(m) < lineOf(m));
  setFleet(null); assert.equal(wordOf(m), 'oil rig'); assert.equal(lineOf(m), line);
});
