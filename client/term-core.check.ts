// node --test client/term-core.check.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { create, focusNext, focusPrev, groupNext, groupOf, groupPrev, join, kill, mergeTermState, move, nameOf, newTerm, order, rename, setActive, setColor, setSizes, split, unsplit } from './term-core.ts';
import type { TermState } from './term-core.ts';

// Whatever was done, the state is whole: every terminal in one group, shares positive and summing to 1, the keyboard on a terminal.
function whole(s: TermState) {
  const ids = order(s);
  assert.equal(new Set(ids).size, ids.length, 'no terminal twice');
  assert.equal(new Set(s.groups.map((g) => g.id)).size, s.groups.length, 'no group twice');
  for (const g of s.groups) {
    assert.ok(g.terms.length > 0, 'no empty group');
    assert.equal(g.sizes.length, g.terms.length);
    assert.ok(g.sizes.every((x) => x > 0 && Number.isFinite(x)));
    assert.ok(Math.abs(g.sizes.reduce((a, b) => a + b, 0) - 1) < 1e-9, 'the shares sum to 1');
  }
  assert.equal(ids.includes(s.active), ids.length > 0, 'the keyboard is on a terminal');
  for (const k of ['names', 'colors', 'profile'] as const) for (const id of Object.keys(s[k])) assert.ok(ids.includes(id), `${k} of a gone terminal`);
  for (const id of ids) assert.ok(s.profile[id], 'every terminal has a profile');
}

test('create and newTerm: a group each, after the active one, never an id twice', () => {
  const s = create('bash');
  assert.deepEqual(order(s).length, 1); assert.equal(s.def, 'bash'); assert.equal(s.profile[s.active], 'bash');
  const a = s.active, b = newTerm(s), c = newTerm(s, 'fish');
  assert.deepEqual(order(s), [a, b, c]); assert.equal(s.active, c); assert.equal(s.groups.length, 3); assert.equal(s.profile[c], 'fish');
  setActive(s, a);
  const d = newTerm(s);
  assert.deepEqual(order(s), [a, d, b, c], 'it goes after the active group');
  kill(s, d);
  const e = newTerm(s);
  assert.ok(![a, b, c, d].includes(e), 'an id is never reused');
  assert.equal(setActive(s, 'nope'), false);
  whole(s);
});

test('split and unsplit: right of the terminal, half its room; out again into a group of its own', () => {
  const s = create(), a = s.active, b = split(s, a), c = split(s, a);
  assert.deepEqual(groupOf(s, a)!.terms, [a, c, b]);
  assert.deepEqual(groupOf(s, a)!.sizes.map((x) => +x.toFixed(4)), [0.25, 0.25, 0.5]);
  assert.equal(s.active, c); assert.equal(s.groups.length, 1);
  assert.equal(split(s, 'ghost'), '');
  assert.equal(unsplit(s, c), true);
  assert.equal(s.groups.length, 2); assert.deepEqual(s.groups[1]!.terms, [c]); assert.deepEqual(groupOf(s, a)!.terms, [a, b]);
  assert.equal(unsplit(s, c), false, 'a lone terminal has nothing to leave');
  whole(s);
});

test('join: into another group at its end; the empty group goes', () => {
  const s = create(), a = s.active, b = newTerm(s), c = newTerm(s);
  assert.equal(join(s, c, groupOf(s, a)!.id), true);
  assert.deepEqual(groupOf(s, a)!.terms, [a, c]); assert.equal(s.groups.length, 2); assert.equal(s.active, c);
  assert.equal(join(s, a, groupOf(s, a)!.id), false, 'its own group');
  assert.equal(join(s, a, 'g999'), false); assert.equal(join(s, 'ghost', groupOf(s, b)!.id), false);
  assert.equal(join(s, b, groupOf(s, a)!.id), true); assert.equal(s.groups.length, 1);
  assert.deepEqual(groupOf(s, a)!.terms, [a, c, b]);
  whole(s);
});

test('move: one rule, between two members of a group it joins, anywhere else it stands alone', () => {
  const s = create(), a = s.active, b = newTerm(s), c = newTerm(s), d = newTerm(s);   // four groups
  assert.equal(move(s, d, 0), true); assert.deepEqual(order(s), [d, a, b, c]); assert.equal(s.groups.length, 4);
  assert.equal(move(s, d, 3), true); assert.deepEqual(order(s), [a, b, c, d]);
  assert.equal(move(s, a, 99), true); assert.deepEqual(order(s), [b, c, d, a], 'past the end is the end');
  assert.equal(move(s, a, -4), true); assert.deepEqual(order(s), [a, b, c, d], 'before the start is the start');
  join(s, c, groupOf(s, b)!.id);   // [a] [b c] [d]
  assert.deepEqual(s.groups.map((g) => g.terms), [[a], [b, c], [d]]);
  move(s, d, 1);   // between a and b: two groups, so it stands alone there
  assert.deepEqual(s.groups.map((g) => g.terms), [[a], [d], [b, c]]);
  move(s, a, 2);   // between b and c: it joins them
  assert.deepEqual(s.groups.map((g) => g.terms), [[d], [b, a, c]]);
  assert.equal(s.groups[1]!.sizes.length, 3);
  move(s, c, 1);   // out of the split to the place after d: alone
  assert.deepEqual(s.groups.map((g) => g.terms), [[d], [c], [b, a]]);
  // leaving a split, then coming back between two of its members
  const u = create(), p = u.active, q = split(u, p), r = split(u, q);
  assert.deepEqual(u.groups[0]!.terms, [p, q, r]);
  move(u, p, 2); assert.deepEqual(u.groups.map((x) => x.terms), [[q, r], [p]]);
  move(u, p, 1); assert.deepEqual(u.groups.map((x) => x.terms), [[q, p, r]]);
  whole(u);
  // a reorder inside a split keeps each share with its terminal
  const v = create(), m = v.active, n = split(v, m), o = split(v, n);
  assert.deepEqual(v.groups[0]!.terms, [m, n, o]);
  setSizes(v, v.groups[0]!.id, [1, 2, 3]);
  // m moves between n and o without leaving the split: rest [n o], place 1
  move(v, m, 1);
  assert.deepEqual(v.groups[0]!.terms, [n, m, o]);
  assert.deepEqual(v.groups[0]!.sizes.map((x) => Math.round(x * 6)), [2, 1, 3], 'a reorder keeps each share with its terminal');
  assert.equal(move(v, 'ghost', 0), false);
  whole(v);
});

test('kill: gone with its name, colour and profile; the keyboard goes to the neighbour; an empty group goes', () => {
  const s = create(), a = s.active, b = split(s, a), c = newTerm(s);
  rename(s, b, 'build'); setColor(s, b, '#ff5555');
  setActive(s, b);
  assert.equal(kill(s, b), true);
  assert.equal(s.active, c, 'the next one in the list'); assert.equal(s.names[b], undefined); assert.equal(s.colors[b], undefined); assert.equal(s.profile[b], undefined);
  assert.deepEqual(s.groups.map((g) => g.terms), [[a], [c]]); assert.deepEqual(s.groups[0]!.sizes, [1]);
  assert.equal(kill(s, c), true); assert.equal(s.active, a, 'the one before when it was last');
  assert.equal(kill(s, 'ghost'), false);
  assert.equal(kill(s, a), true); assert.equal(s.active, ''); assert.deepEqual(s.groups, []);
  whole(s);
});

test('rename and setColor', () => {
  const s = create(), a = s.active;
  assert.equal(nameOf(s, a), 'zsh');
  assert.equal(rename(s, a, '  api   server  '), true); assert.equal(nameOf(s, a), 'api server');
  rename(s, a, 'x'.repeat(100)); assert.equal(s.names[a]!.length, 40);
  rename(s, a, '   '); assert.equal(nameOf(s, a), 'zsh', 'an empty name takes it away');
  assert.equal(rename(s, 'ghost', 'x'), false);
  assert.equal(setColor(s, a, '#55ffff'), true); assert.equal(s.colors[a], '#55FFFF');
  assert.equal(setColor(s, a, 'red'), false); assert.equal(setColor(s, a, '#12'), false); assert.equal(s.colors[a], '#55FFFF');
  assert.equal(setColor(s, a, ''), true); assert.equal(s.colors[a], undefined);
  whole(s);
});

test('focus: round the group, round the groups', () => {
  const s = create(), a = s.active, b = split(s, a), c = newTerm(s);   // [a b] [c]
  setActive(s, a);
  assert.equal(focusNext(s), true); assert.equal(s.active, b);
  focusNext(s); assert.equal(s.active, a, 'around the end');
  focusPrev(s); assert.equal(s.active, b);
  assert.equal(groupNext(s), true); assert.equal(s.active, c);
  assert.equal(focusNext(s), false, 'a group of one has nowhere to go');
  groupNext(s); assert.equal(s.active, a, 'the first of the first group');
  groupPrev(s); assert.equal(s.active, c);
  assert.equal(groupNext(create()), false);
});

test('setSizes: only good shares', () => {
  const s = create(), a = s.active, b = split(s, a), g = s.groups[0]!;
  assert.equal(setSizes(s, g.id, [1, 3]), true); assert.deepEqual(g.sizes, [0.25, 0.75]);
  assert.equal(setSizes(s, g.id, [1]), false); assert.equal(setSizes(s, g.id, [1, 0]), false); assert.equal(setSizes(s, g.id, [1, NaN]), false);
  assert.equal(setSizes(s, 'g999', [1, 1]), false);
  assert.deepEqual(g.sizes, [0.25, 0.75]); void b;
});

test('mergeTermState: any shape comes back whole', () => {
  const s = create(), a = s.active, b = split(s, a), c = newTerm(s, 'fish');
  rename(s, b, 'logs'); setColor(s, c, '#FF55FF');
  const back = mergeTermState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back, s, 'what is saved merges back to itself');
  for (const bad of [null, undefined, 7, 'x', [], {}, { groups: 5 }, { groups: [null, 3, {}, { id: 'x', terms: ['t1'] }, { id: 'g1', terms: [] }, { id: 'g2', terms: [1, {}, 'u3'] }] }]) whole(mergeTermState(bad));
  assert.equal(order(mergeTermState({ groups: [{ id: 'g2', terms: [1, {}, 'u3'] }] })).length, 1, 'a state with no good terminal is a fresh one');
  const messy = mergeTermState({
    groups: [{ id: 'g1', terms: ['t1', 't2', 't1', 'bad'], sizes: [3, 1] }, { id: 'g1', terms: ['t9'] }, { id: 'g2', terms: ['t2', 't3'], sizes: [-1, 2] }, { id: 'g3', terms: ['t3'], sizes: 'x' }],
    active: 't404', names: { t1: '  one  ', t2: 5, t3: 'x'.repeat(99), t77: 'ghost' }, colors: { t1: '#abcdef', t2: 'red', t3: '#12' }, profile: { t1: 'bash', t2: '../etc', t3: 7 }, def: 'fish', seq: 1,
  });
  whole(messy);
  assert.deepEqual(messy.groups.map((g) => g.terms), [['t1', 't2'], ['t3']]);
  assert.deepEqual(messy.groups[0]!.sizes, [0.75, 0.25]); assert.deepEqual(messy.groups[1]!.sizes, [1]);
  assert.equal(messy.active, 't1'); assert.equal(messy.names.t1, 'one'); assert.equal(messy.names.t2, undefined); assert.equal(messy.names.t3!.length, 40);
  assert.deepEqual(messy.colors, { t1: '#ABCDEF' }); assert.deepEqual(messy.profile, { t1: 'bash', t2: 'fish', t3: 'fish' });
  assert.ok(messy.seq >= 3, 'the counter is past every id');
  const next = newTerm(messy); assert.ok(!['t1', 't2', 't3'].includes(next));
  assert.equal(mergeTermState({ def: 'bad name!' }, 'bash').def, 'bash');
});

test('a long run of random moves keeps the state whole', () => {
  let r = 7;
  const rnd = (n: number) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r % n; };
  const s = create();
  for (let i = 0; i < 400; i++) {
    const ids = order(s), id = ids[rnd(ids.length)]!, op = rnd(8);
    if (op === 0) newTerm(s); else if (op === 1) split(s, id); else if (op === 2) unsplit(s, id);
    else if (op === 3) join(s, id, s.groups[rnd(s.groups.length)]!.id); else if (op === 4) move(s, id, rnd(ids.length + 1));
    else if (op === 5 && ids.length > 1) kill(s, id); else if (op === 6) focusNext(s); else groupPrev(s);
    whole(s);
  }
});
