import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holdApproval, releaseApproval, addAgent, addMod, addSpace, deleteSession, deleteSpace, getState, hungMods, hydrateMods, inScope, markOf, markStopped, mergeMods, modSeed, modSource, navigate, removeMod, resolveApproval, selectMachine, selectProject, selectSpace, sendLine, serializeMods, setGrant, setHunk, setMod, setGitStatus, setRealProjects, setSidebar, setRuntime, simStep, spaceState, stateOf, stopAgent, subscribe } from './store.ts';
import { pushOffset } from './ripple.ts';
import { parseModFile } from './windows/modfile.ts';
import type { ModDef, StoreEvent } from './types.ts';

const mulberry = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const defs: ModDef[] = [
  { id: 'creature', title: 'crawler', icon: 'spider', overlay: ['a.ts'], widget: ['b.ts'], wants: ['desk', 'storage', 'sound'], on: true },
  { id: 'fish', title: 'fish', icon: 'fish', overlay: ['f.ts'], wants: ['feed'], on: false },
];
const user = { title: 'mine', kind: 'overlay', source: 'bakery.frame(() => {})' };

test('mergeMods: defaults come from the registry, sound is never on by default', () => {
  const { infos, saved } = mergeMods(defs, null);
  assert.deepEqual(infos.map((m) => m.id), ['creature', 'fish']);
  assert.deepEqual(infos[0]!.grants, { feed: false, desk: true, storage: true, sound: false });
  assert.equal(infos[0]!.on, true);
  assert.equal(infos[1]!.on, false);
  assert.equal(infos[0]!.hasWidget, true);
  assert.equal(infos[1]!.hasWidget, false);
  assert.ok(Number.isInteger(saved.creature!.seed));
});

test('mergeMods: a bad field falls back field by field', () => {
  const { infos, saved } = mergeMods(defs, {
    creature: { on: 'yes', grants: { desk: false, feed: 1, storage: true }, seed: 1.5 },
    fish: { on: true, seed: 7 },
  });
  assert.equal(infos[0]!.on, true);
  assert.deepEqual(infos[0]!.grants, { feed: false, desk: false, storage: true, sound: false });
  assert.notEqual(saved.creature!.seed, 1.5);
  assert.ok(Number.isInteger(saved.creature!.seed));
  assert.equal(infos[1]!.on, true);
  assert.equal(saved.fish!.seed, 7);
  for (const junk of [null, 5, 'x', [], [1]]) assert.equal(mergeMods(defs, junk).infos.length, 2);
});

test('mergeMods: user mods need a valid user block, and start with no grants', () => {
  const { infos, saved } = mergeMods(defs, {
    'u-1': { on: true, user },
    'u-2': { on: true },
    'u-3': { user: { ...user, title: 'x'.repeat(41) } },
    'u-4': { user: { ...user, source: 'x'.repeat(200001) } },
    'u-5': { user: { ...user, kind: 'page' } },
    'nope': { user },
    'fish': { user },
    'u-6': { on: false, grants: { feed: true }, user: { ...user, kind: 'widget' } },
  });
  assert.deepEqual(infos.map((m) => m.id), ['creature', 'fish', 'u-1', 'u-6']);
  assert.deepEqual(infos[2]!.grants, { feed: false, desk: false, storage: false, sound: false });
  assert.equal(infos[2]!.builtin, false);
  assert.equal(infos[3]!.hasWidget, true);
  assert.equal(infos[3]!.on, false);
  assert.equal(infos[3]!.grants.feed, true);
  assert.equal(saved['fish']!.user, undefined);
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`u-${i + 1}`, { user }]));
  assert.equal(mergeMods(defs, many).infos.length, 2 + 24);
});

test('mod actions validate input and emit a mods event', () => {
  hydrateMods(null);
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  const first = getState().mods[0]!;
  assert.equal(setMod(first.id, 'x'), false);
  assert.equal(setMod('missing', true), false);
  assert.equal(setGrant(first.id, 'root', true), false);
  assert.equal(setGrant(first.id, 'feed', 1), false);
  assert.equal(setGrant(first.id, 'sound', true), true);
  assert.equal(first.grants.sound, true);
  assert.equal(addMod({ title: '', kind: 'overlay', source: 'x' }), null);
  assert.equal(addMod({ title: 'a', kind: 'iframe', source: 'x' }), null);
  assert.equal(addMod({ title: 'a', kind: 'overlay', source: 'x'.repeat(200001) }), null);
  assert.equal(addMod('nope'), null);

  const id = addMod({ title: ' mine ', kind: 'widget', source: 'x' })!;
  assert.match(id, /^u-\d+$/);
  assert.deepEqual(modSource(id), { title: 'mine', kind: 'widget', source: 'x' });
  assert.equal(modSource(first.id), null);
  assert.ok(Number.isInteger(modSeed(id)));
  assert.equal(removeMod(first.id), false);   // a built-in cannot be removed

  markStopped(id);
  const m = getState().mods.find((x) => x.id === id)!;
  assert.deepEqual([m.stopped, m.on], [true, false]);
  assert.equal(setMod(id, true), true);
  assert.equal(m.stopped, false);

  // round trip through the saved form
  const saved = JSON.parse(JSON.stringify(serializeMods()));
  assert.equal(saved[id].user.source, 'x');
  assert.equal(saved[id].stopped, undefined);
  hydrateMods(saved);
  assert.equal(modSource(id)!.title, 'mine');
  assert.equal(getState().mods.find((x) => x.id === id)!.grants.feed, false);

  assert.equal(removeMod(id), true);
  assert.equal(modSource(id), null);
  assert.equal(getState().mods.some((x) => x.id === id), false);
  off();
  assert.ok(events.length === 5 && events.every((e) => e?.type === 'mods'));

  // at most 24 user mods
  hydrateMods(null);
  for (let i = 0; i < 24; i++) assert.ok(addMod({ title: `m${i}`, kind: 'overlay', source: 'x' }));
  assert.equal(addMod({ title: 'one more', kind: 'overlay', source: 'x' }), null);
  hydrateMods(null);
});

test('user mod sources share 1,000,000 characters, when added and when loaded', () => {
  hydrateMods(null);
  const big = 'x'.repeat(200000);
  for (let i = 0; i < 5; i++) assert.ok(addMod({ title: `b${i}`, kind: 'overlay', source: big }));
  assert.equal(addMod({ title: 'over', kind: 'overlay', source: 'x' }), null);
  hydrateMods(null);
  const saved = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`u-${i + 1}`, { user: { ...user, source: i === 4 ? 'x' : big } }]));
  assert.deepEqual(mergeMods(defs, saved).infos.slice(2).map((m) => m.id), ['u-1', 'u-2', 'u-3', 'u-4', 'u-5']);
});

test('hungMods: after a start that never settled, every user mod that is on stops', () => {
  const { infos } = mergeMods(defs, { 'u-1': { on: true, user }, 'u-2': { on: false, user } });
  assert.deepEqual(hungMods(infos, false), []);
  assert.deepEqual(hungMods(infos, true), ['u-1']);
});

test('simStep: invariants hold over many seeded steps', () => {
  for (const seed of [1, 2, 3]) {
    const s = structuredClone(getState());
    const rnd = mulberry(seed);
    const done = s.threads.filter((t) => t.status === 'done').map((t) => JSON.stringify(t));
    const seen = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      const before = new Map(s.machines.map((m) => [m.id, m.load]));
      const ev = simStep(s, rnd);
      assert.ok(ev, 'there is always something to do');
      seen.add(ev.type);
      if (ev.type === 'machine.load') {
        assert.ok(ev.load >= 2 && ev.load <= 97);
        assert.ok(Math.abs(ev.load - before.get(ev.machine)!) <= 6);
        assert.equal(s.machines.find((m) => m.id === ev.machine)!.load, ev.load);
      }
      if (ev.type === 'thread.line') {
        const t = s.threads.find((x) => x.id === ev.thread)!;
        assert.equal(t.status, 'working');
        assert.equal(t.lines.at(-1), ev.line);
      }
      if (ev.type === 'approval.new') {
        assert.equal(s.threads.find((x) => x.id === ev.approval.thread)!.status, 'needs');
        assert.ok(s.approvals.includes(ev.approval));
        assert.ok(ev.approval.question.endsWith(` in ${s.threads.find((x) => x.id === ev.approval.thread)!.space}?`));
      }
      assert.ok(s.approvals.length <= 3);
      for (const t of s.threads) assert.ok(t.lines.length <= 200);
      assert.deepEqual(s.threads.filter((t) => t.status === 'done').map((t) => JSON.stringify(t)), done);
      // answer some approvals so the feed keeps moving
      if (s.approvals.length && rnd() < 0.2) {
        const a = s.approvals.shift()!;
        s.threads.find((t) => t.id === a.thread)!.status = 'working';
      }
    }
    for (const type of ['thread.line', 'machine.load', 'thread.status', 'approval.new']) assert.ok(seen.has(type), `${type} seen`);
  }
});

test('simStep: same seed, same run', () => {
  const run = () => {
    const s = structuredClone(getState());
    const rnd = mulberry(9);
    return Array.from({ length: 200 }, () => JSON.stringify(simStep(s, rnd)));
  };
  assert.deepEqual(run(), run());
});

test('resolveApproval returns the event and a bad decision changes nothing', () => {
  const s = getState();
  const a = s.approvals[0]!;
  const n = s.approvals.length;
  assert.equal(resolveApproval(a.id, 'maybe'), null);
  assert.equal(resolveApproval('nope', 'allow'), null);
  assert.equal(s.approvals.length, n);
  const t = s.threads.find((x) => x.id === a.thread)!;
  const ev = resolveApproval(a.id, 'deny');
  assert.deepEqual(ev, { type: 'approval.resolved', thread: t.title, decision: 'deny' });
  assert.equal(t.status, 'idle');
  assert.equal(s.approvals.length, n - 1);
});

test('pushOffset: away from the point, at most 4 px, none outside the radius', () => {
  assert.deepEqual(pushOffset(100, 100, 0, 0, 20), [0, 0]);
  const [dx, dy] = pushOffset(10, 0, 0, 0, 20);
  assert.ok(dx > 0 && dx <= 4 && dy === 0);
  const [ux, uy] = pushOffset(0, 0, 0, 0, 20);
  assert.ok(Math.hypot(ux, uy) <= 4);
  for (let i = 0; i < 50; i++) {
    const [x, y] = pushOffset(Math.cos(i) * 15, Math.sin(i) * 15, 0, 0, 22);
    assert.ok(Math.hypot(x, y) <= 4 + 1e-9);
  }
});

test('parseModFile: name, header, limits', () => {
  assert.deepEqual(parseModFile('worm.js', 'x'), { title: 'worm', kind: 'overlay', source: 'x' });
  const h = '// @bakery {"title":"Worm","kind":"widget","extra":1}\nbody';
  assert.deepEqual(parseModFile('worm.js', h), { title: 'Worm', kind: 'widget', source: h });
  assert.equal(parseModFile('a.js', '// @bakery {nope}\nx')!.title, 'a');
  assert.equal(parseModFile('a.js', '// @bakery {"kind":"page","title":5}\nx')!.kind, 'overlay');
  assert.equal(parseModFile('a.js', '// @bakery [1]\nx')!.title, 'a');
  assert.equal(parseModFile('a.js', ''), null);
  assert.equal(parseModFile('a.js', 'x'.repeat(200001)), null);
  assert.equal(parseModFile('.js', 'x'), null);
  assert.equal(parseModFile('x'.repeat(60) + '.js', 'x')!.title.length, 40);
});

test('demo rows: projects, spaces and threads agree', () => {
  const s = getState();
  assert.deepEqual(s.projects.map((p) => [p.id, p.color, p.x]), [['bakery-hq', 'yellow', 1900], ['shop-site', 'lgreen', 700], ['nightly', 'lmagenta', 3900]]);
  assert.deepEqual(s.spaces.map((x) => [x.id, x.project, x.machine]), [['hub', 'bakery-hq', 'mini'], ['hub-fix', 'bakery-hq', 'mini'], ['relay', 'bakery-hq', 'vps-1'], ['shell', 'bakery-hq', 'laptop'], ['edge', 'shop-site', 'edge-1'], ['pocket', 'shop-site', 'phone'], ['invite', 'shop-site', 'laptop'], ['lab', 'nightly', 'homelab'], ['recon', 'nightly', 'mini']]);
  for (const t of s.threads) {
    const sp = s.spaces.find((x) => x.id === t.space)!;
    assert.ok(sp, `${t.id} has a space`);
    assert.equal(sp.project, t.project);
    assert.equal(sp.machine, t.machine);
  }
  assert.deepEqual(s.machines.map((m) => [m.id, m.role, m.online]), [['mini', 'tug', undefined], ['laptop', 'carrier', undefined], ['homelab', 'island', undefined], ['phone', 'sub', undefined], ['vps-1', 'rig', undefined], ['edge-1', 'rig', false]]);
  assert.equal(s.machines.find((m) => m.id === 'edge-1')!.load, undefined);
  for (const m of s.machines.filter((x) => x.online !== false)) {
    assert.ok(s.spaces.some((x) => x.machine === m.id), `${m.id} holds a space`);
    assert.ok(s.threads.some((t) => t.machine === m.id), `${m.id} holds an agent`);
  }
  assert.ok(s.machines.some((m) => new Set(s.spaces.filter((x) => x.machine === m.id).map((x) => x.project)).size > 1), 'a machine holds spaces of two projects');
  assert.deepEqual([s.scope, s.machine], [{ project: 'bakery-hq', space: '' }, '']);
});

test('inScope is pure and follows project and space', () => {
  const s = structuredClone(getState());
  const ids = (sc: Partial<typeof s.scope>) => s.threads.filter((t) => inScope({ ...s, scope: { ...s.scope, ...sc } }, t)).map((t) => t.id);
  assert.deepEqual(ids({ project: 'all', space: '' }), s.threads.map((t) => t.id));
  assert.deepEqual(ids({ project: 'bakery-hq', space: '' }), ['review-inbox', 'hub-core', 'hub-docs', 'fix-lock', 'shell', 'relay-sync']);
  assert.deepEqual(ids({ project: 'bakery-hq', space: 'hub' }), ['review-inbox', 'hub-core', 'hub-docs']);
  assert.deepEqual(ids({ project: 'nightly', space: 'hub' }), []);
});

test('selectProject, selectSpace, selectMachine: junk is refused, one emit per real change', () => {
  const s = getState();
  selectProject('bakery-hq'); selectSpace('hub');
  selectProject('bakery-hq'); selectMachine('');
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  for (const junk of [5, null, undefined, 'nope', {}]) {
    assert.equal(selectProject(junk as never), false);
    assert.equal(selectSpace(junk as never), false);
    assert.equal(selectMachine(junk as never), false);
  }
  assert.equal(events.length, 0);

  assert.equal(selectProject('bakery-hq'), true);       // already there: valid, no emit
  assert.equal(events.length, 0);
  assert.equal(selectProject('shop-site'), true);
  assert.equal(events.length, 1);
  assert.deepEqual(s.scope, { project: 'shop-site', space: '' });
  assert.equal(s.current, 'invite-flow');               // review-inbox fell out of scope
  assert.equal(selectProject('all'), true);
  assert.equal(s.scope.project, 'all');
  assert.equal(s.current, 'invite-flow');               // still in scope: kept

  assert.equal(selectSpace('hub'), true);
  assert.deepEqual(s.scope, { project: 'bakery-hq', space: 'hub' });
  assert.equal(s.current, 'review-inbox');
  assert.equal(selectSpace('shell'), true);
  assert.equal(s.current, 'shell');
  assert.equal(events.length, 4);

  assert.equal(selectProject('bakery-hq'), true);       // clears the space
  assert.equal(s.scope.space, '');
  assert.equal(s.current, 'shell');

  const n = events.length;
  assert.equal(selectMachine('mini'), true);
  assert.equal(s.machine, 'mini');
  assert.equal(selectMachine('mini'), true);
  assert.equal(events.length, n + 1);
  assert.equal(selectMachine(''), true);
  assert.equal(s.machine, '');
  assert.equal(events.length, n + 2);
  off();
  selectProject('bakery-hq');
});

test('navigate applies the store part of a link and names the window to show', () => {
  const s = getState();
  selectProject('bakery-hq'); selectMachine('');
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  for (const [k, i] of [['nope', 'x'], ['thread', 'nope'], ['thread', 5], [5, 'x'], ['machine', 'nope'], ['project', 'nope'], ['space', 'nope'], ['status', 'needs'], ['window', ''], ['window', 7], [undefined, undefined]]) {
    assert.equal(navigate(k, i), null, `${String(k)} ${String(i)}`);
  }
  assert.equal(events.length, 0);

  assert.equal(navigate('window', 'notepad'), 'notepad');
  assert.equal(events.length, 0);                       // the shell checks that the window exists
  assert.equal(navigate('machine', 'laptop'), 'map');
  assert.equal(s.machine, 'laptop');
  assert.equal(navigate('project', 'nightly'), '');     // scope only: the sidebar shows it
  assert.equal(s.scope.project, 'nightly');
  assert.equal(s.current, 'nightly-recon');
  assert.equal(navigate('space', 'invite'), 'space');
  assert.deepEqual(s.scope, { project: 'shop-site', space: 'invite' });

  // a thread link opens the panel on its space; the project and space follow
  assert.equal(navigate('thread', 'hub-core'), 'space');
  assert.equal(s.current, 'hub-core');
  assert.deepEqual(s.scope, { project: 'bakery-hq', space: 'hub' });
  const n = events.length;
  assert.equal(navigate('thread', 'hub-core'), 'space');
  assert.equal(events.length, n);                       // nothing changed: no emit
  navigate('thread', 'shell');
  assert.equal(events.length, n + 1);
  assert.deepEqual([s.current, s.scope.space], ['shell', 'shell']);
  selectProject('all');
  assert.equal(navigate('thread', 'invite-flow'), 'space');
  assert.deepEqual([s.scope.project, s.scope.space], ['shop-site', 'invite']);
  off();
  selectProject('bakery-hq'); selectMachine('');
  navigate('thread', 'review-inbox');
  selectProject('bakery-hq');
});

test('stateOf and spaceState: the worst state rolls up through leads and child spaces', () => {
  const s = structuredClone(getState());
  const set = (id: string, status: 'working' | 'needs' | 'idle' | 'done') => { s.threads.find((t) => t.id === id)!.status = status; };
  assert.deepEqual(s.threads.filter((t) => t.lead).map((t) => [t.id, t.lead]), [['review-inbox', 'hub-core'], ['hub-docs', 'hub-core']]);
  set('hub-core', 'idle'); set('review-inbox', 'done'); set('hub-docs', 'done');
  assert.equal(stateOf(s, 'hub-core'), 'idle');
  set('hub-docs', 'working');
  assert.equal(stateOf(s, 'hub-core'), 'working');       // a managed agent works: so does the lead's mark
  set('review-inbox', 'needs');
  assert.equal(stateOf(s, 'hub-core'), 'needs');
  assert.equal(stateOf(s, 'review-inbox'), 'needs');
  assert.equal(stateOf(s, 'hub-docs'), 'working');       // no roll up the other way
  set('hub-core', 'working'); set('review-inbox', 'done'); set('hub-docs', 'done');
  assert.equal(stateOf(s, 'hub-core'), 'working');       // its own state counts too
  assert.equal(stateOf(s, 'nope'), 'idle');
  s.threads.find((t) => t.id === 'hub-core')!.lead = 'review-inbox';   // a loop in the data ends
  assert.equal(stateOf(s, 'hub-core'), 'working');
  delete s.threads.find((t) => t.id === 'hub-core')!.lead;

  set('hub-core', 'done'); set('fix-lock', 'idle');
  assert.equal(spaceState(s, 'hub'), 'idle');            // the child space is part of the space
  set('fix-lock', 'needs');
  assert.equal(spaceState(s, 'hub'), 'needs');
  assert.equal(spaceState(s, 'hub-fix'), 'needs');
  assert.equal(spaceState(s, 'shell'), s.threads.find((t) => t.id === 'shell')!.status);
  assert.equal(spaceState(s, 'nope'), 'idle');
  assert.equal(spaceState({ ...s, threads: [] }, 'hub'), 'idle');
});

// Runs fn on the live store and puts every field back after, so the tests below do not depend on each other.
const sandbox = (fn: (live: ReturnType<typeof getState>) => void): void => {
  const live = getState();
  const keep = structuredClone(live);
  try { fn(live); } finally { Object.assign(live, structuredClone(keep)); }
};
const ask = (live: ReturnType<typeof getState>, thread: string, id = `z-${thread}`) => {
  live.approvals.push({ id, thread, question: 'q', command: 'c', where: 'mini' });
  live.threads.find((t) => t.id === thread)!.status = 'needs';
};

test('addSpace and addAgent make idle, empty rows with fresh ids and refuse junk', () => sandbox((s) => {
  const nSp = s.spaces.length, nTh = s.threads.length;
  for (const junk of [5, null, undefined, 'nope', 'all', {}]) assert.equal(addSpace(junk as never), null);
  assert.equal(s.spaces.length, nSp);
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  const id = addSpace('shop-site')!;
  assert.equal(id, 'space-1');
  const sp = s.spaces.find((x) => x.id === id)!;
  assert.deepEqual([sp.project, sp.machine, sp.worktree, sp.branch, sp.ahead, sp.files, sp.changes, sp.parent], ['shop-site', 'laptop', id, id, 0, [], [], undefined]);
  assert.equal(addSpace('shop-site'), 'space-2');
  assert.equal(events.length, 2);

  for (const junk of [5, null, undefined, 'nope', {}]) assert.equal(addAgent(junk as never), null);
  const a = addAgent(id)!;
  assert.equal(a, 'agent-1');
  const t = s.threads.find((x) => x.id === a)!;
  assert.deepEqual([t.project, t.space, t.machine, t.status, t.lines, t.lead], ['shop-site', id, 'laptop', 'idle', [], undefined]);
  assert.equal(addAgent(id), 'agent-2');
  assert.equal(events.length, 4);
  off();
  while (addAgent(id)) { /* fill */ }
  assert.equal(s.threads.length, 120);                   // there is a ceiling
  while (addSpace('nightly')) { /* fill */ }
  assert.equal(s.spaces.length, 48);
  assert.ok(nSp < 48 && nTh < 120);
}));

test('deleteSpace takes the child spaces, their agents and approvals', () => {
  assert.equal(deleteSpace('nope'), false);
  assert.equal(deleteSpace(5 as never), false);
  sandbox((live) => {
    ask(live, 'fix-lock'); ask(live, 'invite-flow');
    selectSpace('hub');
    live.current = 'fix-lock';
    const events: (StoreEvent | undefined)[] = [];
    const off = subscribe((_st, ev) => events.push(ev));
    assert.equal(deleteSpace('hub'), true);
    off();
    assert.equal(events.length, 1);
    assert.deepEqual(live.spaces.map((x) => x.id), ['relay', 'shell', 'edge', 'pocket', 'invite', 'lab', 'recon']);
    assert.deepEqual(live.threads.map((t) => t.id), ['shell', 'invite-flow', 'nightly-recon', 'relay-sync', 'edge-watch', 'pocket-note', 'lab-scan']);
    assert.ok(live.approvals.length > 0 && live.approvals.every((a) => a.thread === 'invite-flow'), 'the approvals of the deleted agents are gone');
    assert.equal(live.scope.space, '');
    assert.equal(live.current, 'shell');                  // the open agent was deleted: the first one in scope takes its place
  });
  sandbox((live) => {
    assert.equal(deleteSpace('hub-fix'), true);          // a child alone: the parent stays
    assert.deepEqual(live.spaces.map((x) => x.id), ['hub', 'relay', 'shell', 'edge', 'pocket', 'invite', 'lab', 'recon']);
    assert.equal(live.threads.some((t) => t.id === 'fix-lock'), false);
  });
  sandbox((live) => {
    for (const x of [...live.spaces]) deleteSpace(x.id);
    assert.deepEqual([live.spaces.length, live.threads.length, live.approvals.length, live.current], [0, 0, 0, '']);
  });
});

test('deleteSession removes one agent and its approvals; the agents it managed lose their lead', () => {
  assert.equal(deleteSession('nope'), false);
  assert.equal(deleteSession(7 as never), false);
  sandbox((live) => {
    assert.equal(deleteSession('hub-core'), true);
    assert.deepEqual(live.threads.filter((t) => t.lead), []);
    assert.equal(live.threads.some((t) => t.id === 'hub-core'), false);
    assert.equal(live.threads.length, 10);
  });
  sandbox((live) => {
    ask(live, 'review-inbox');
    live.current = 'review-inbox';
    assert.equal(deleteSession('review-inbox'), true);
    assert.equal(live.approvals.some((a) => a.thread === 'review-inbox'), false);
    assert.ok(live.threads.some((t) => t.id === live.current));
    for (const t of [...live.threads]) deleteSession(t.id);
    assert.deepEqual([live.threads.length, live.approvals.length, live.current], [0, 0, '']);
    assert.equal(spaceState(live, 'hub'), 'idle');
  });
});

test('stopAgent idles a working agent and drops its approvals; it is not removed', () => sandbox((live) => {
  assert.equal(stopAgent('nope'), false);
  assert.equal(stopAgent(3 as never), false);
  live.threads.find((t) => t.id === 'hub-core')!.status = 'working';
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  assert.equal(stopAgent('hub-core'), true);
  assert.deepEqual(events, [{ type: 'thread.status', thread: 'hub-core', status: 'idle' }]);
  assert.equal(live.threads.find((t) => t.id === 'hub-core')!.status, 'idle');
  assert.equal(stopAgent('hub-core'), true);           // already idle: valid, no emit
  assert.equal(events.length, 1);
  assert.equal(stopAgent('shell'), true);              // done stays done
  assert.equal(live.threads.find((t) => t.id === 'shell')!.status, 'done');
  ask(live, 'review-inbox');
  assert.equal(stopAgent('review-inbox'), true);       // needs you: its approval is dropped
  off();
  assert.equal(live.approvals.some((a) => a.thread === 'review-inbox'), false);
  assert.equal(live.threads.find((t) => t.id === 'review-inbox')!.status, 'idle');
  assert.equal(live.threads.length, 11);
}));

test('a stopped agent has its own mark until it works again; it still counts as idle', () => sandbox((live) => {
  const t = live.threads.find((x) => x.id === 'fix-lock')!;
  t.status = 'working';
  assert.equal(markOf(live, 'fix-lock'), 'working');
  stopAgent('fix-lock');
  assert.deepEqual([t.status, t.stopped, markOf(live, 'fix-lock'), stateOf(live, 'fix-lock')], ['idle', true, 'stopped', 'idle']);
  assert.equal(markOf(live, 'fix-never'), 'idle', 'an unknown agent is idle');
  sendLine('fix-lock', 'go on');
  assert.deepEqual([t.stopped, markOf(live, 'fix-lock')], [undefined, 'working']);
  const denied = live.threads.find((x) => x.id === 'nightly-recon')!;
  denied.status = 'needs'; live.approvals.push({ id: 'qq', thread: 'nightly-recon', question: 'q', command: 'c', where: 'mini' });
  resolveApproval('qq', 'deny');
  assert.equal(denied.stopped, undefined, 'Deny does not stop it');
  assert.equal(markOf(live, 'nightly-recon'), 'idle');
}));

test('sendLine adds the person line and sets the agent working; junk is refused', () => sandbox((live) => {
  for (const [i, t] of [['nope', 'x'], ['hub-core', ''], ['hub-core', '   '], ['hub-core', 5], ['hub-core', null], ['hub-core', 'x'.repeat(4001)], [7, 'x']] as [never, never][]) assert.equal(sendLine(i, t), false);
  const t = live.threads.find((x) => x.id === 'nightly-recon')!;
  t.status = 'idle';
  const n = t.lines.length;
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  assert.equal(sendLine('nightly-recon', '  run it again '), true);
  assert.deepEqual(t.lines.at(-1), { kind: 'you', text: 'run it again' });
  assert.equal(t.lines.length, n + 1);
  assert.equal(t.status, 'working');
  assert.deepEqual(events.map((e) => e?.type), ['thread.line', 'thread.status']);
  assert.equal(sendLine('nightly-recon', 'and again'), true);   // already working: a line only
  assert.equal(events.length, 3);
  ask(live, 'review-inbox');
  assert.equal(sendLine('review-inbox', 'wait'), true);          // a decision waits: it stays needing the person
  off();
  assert.equal(live.threads.find((x) => x.id === 'review-inbox')!.status, 'needs');
  for (let i = 0; i < 300; i++) sendLine('hub-core', `l${i}`);
  assert.equal(live.threads.find((x) => x.id === 'hub-core')!.lines.length, 200);
}));

test('setRuntime takes only the known runtimes', () => {
  const live = getState();
  const t = live.threads.find((x) => x.id === 'hub-core')!;
  const was = t.runtime;
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  for (const [i, r] of [['nope', 'Grok'], ['hub-core', 'Emacs'], ['hub-core', 5], ['hub-core', ''], [3, 'Grok']] as [never, never][]) assert.equal(setRuntime(i, r), false);
  assert.equal(t.runtime, was);
  assert.equal(events.length, 0);
  assert.equal(setRuntime('hub-core', 'Gemini'), true);
  assert.equal(t.runtime, 'Gemini');
  assert.equal(setRuntime('hub-core', 'Gemini'), true);
  assert.equal(events.length, 1);
  off();
  setRuntime('hub-core', was);
});

test('setHunk accepts or rejects a hunk of a space and nothing else', () => {
  const live = getState();
  const h = live.spaces.find((x) => x.id === 'hub')!.changes[0]!.hunks[0]!;
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  for (const [sp, hk, to] of [['nope', 'h1', 'accepted'], ['hub', 'nope', 'accepted'], ['hub', 'h1', 'open'], ['hub', 'h1', 'maybe'], ['hub', 5, 'accepted'], [5, 'h1', 'accepted'], ['shell', 'h4', 'accepted'], ['hub', '__proto__', 'accepted']] as [never, never, never][]) assert.equal(setHunk(sp, hk, to), false, `${sp} ${hk} ${to}`);
  assert.deepEqual([h.state, events.length], ['open', 0]);
  assert.equal(setHunk('hub', 'h1', 'accepted'), true);
  assert.equal(h.state, 'accepted');
  assert.equal(setHunk('hub', 'h1', 'accepted'), true);
  assert.equal(events.length, 1);
  assert.equal(live.spaces.find((x) => x.id === 'hub-fix')!.changes[0]!.hunks[0]!.state, 'open');   // hunk ids are per space
  assert.equal(setHunk('hub', 'h1', 'rejected'), true);
  assert.equal(h.state, 'rejected');
  off();
  h.state = 'open';
});

test('demo spaces: parents exist, branches are named, hunk counts match the review strip', () => {
  const s = getState();
  for (const sp of s.spaces) {
    assert.ok(!sp.parent || s.spaces.some((x) => x.id === sp.parent && x.project === sp.project && x.id !== sp.id), `${sp.id} parent`);
    assert.ok(sp.branch && Number.isInteger(sp.ahead) && sp.ahead >= 0, `${sp.id} branch`);
    for (const c of sp.changes) {
      assert.ok(sp.files.includes(c.file), `${sp.id} lists ${c.file}`);
      assert.ok(c.hunks.length > 0);
      assert.equal(new Set(c.hunks.map((h) => h.id)).size, c.hunks.length);
    }
    assert.equal(new Set(sp.changes.flatMap((c) => c.hunks.map((h) => h.id))).size, sp.changes.flatMap((c) => c.hunks).length, `${sp.id} hunk ids`);
  }
  for (const t of s.threads) {
    assert.ok(!t.lead || (t.lead !== t.id && s.threads.some((x) => x.id === t.lead)), `${t.id} lead`);
    if (t.lead) assert.equal(s.threads.find((x) => x.id === t.lead)!.space, t.space);
    const r = t.review;
    if (!r) continue;
    const ch = s.spaces.find((x) => x.id === t.space)!.changes;
    assert.deepEqual([ch.length, ch.flatMap((c) => c.hunks).reduce((n, h) => n + h.plus, 0), ch.flatMap((c) => c.hunks).reduce((n, h) => n + h.minus, 0)], [r.files, r.plus, r.minus]);
  }
  assert.equal(s.threads.filter((t) => t.lead === 'hub-core').length, 2);
});

test('setRealProjects: a real project gets its main space, an update keeps it, a removal takes it, junk and a demo id are skipped', () => {
  const live = getState(), demoN = [live.projects.length, live.spaces.length];
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  const list = [{ id: 'acme', name: 'acme', path: '/Users/x/acme', color: 'lcyan' }, { id: 'shop-site', name: 'shop-site', path: '/Users/x/shop', color: 'red' }, null, 5, { id: 'bad' }, { id: 'acme', path: '/dup' }, { id: 'x', path: '' }];
  assert.equal(setRealProjects(list), true);
  assert.deepEqual([live.projects.length, live.spaces.length], [demoN[0]! + 1, demoN[1]! + 1], 'only the real one came in: a demo id is never replaced');
  const p = live.projects.find((x) => x.id === 'acme')!, sp = live.spaces.find((x) => x.project === 'acme')!;
  assert.deepEqual([p.path, p.color, sp.title, sp.path, sp.worktree, sp.machine, sp.branch, sp.ahead, sp.changes.length], ['/Users/x/acme', 'lcyan', 'main', '/Users/x/acme', 'acme', 'laptop', '', 0, 0]);
  assert.ok(p.x >= 0 && p.x <= 4800 && live.projects.filter((q) => q.x === p.x).length === 1, 'its waters lie apart');
  assert.equal(live.projects.find((x) => x.id === 'shop-site')!.path, undefined);
  assert.equal(setRealProjects(list), false, 'the same list changes nothing');
  assert.equal(events.length, 1);
  assert.equal(setRealProjects([{ id: 'acme', path: '/Users/x/acme2/', color: 'green' }]), true);
  assert.deepEqual([p.path, p.color, sp.worktree, live.spaces.filter((x) => x.project === 'acme').length], ['/Users/x/acme2/', 'green', 'acme2', 1], 'updated in place');
  selectSpace(sp.id);
  assert.equal(live.scope.space, sp.id);
  assert.equal(setRealProjects('junk'), true);
  assert.deepEqual([live.projects.length, live.spaces.length], demoN, 'removed with its space');
  assert.ok(live.projects.some((x) => x.id === live.scope.project) && live.scope.space === '', 'the scope left the removed project');
  assert.equal(setRealProjects(null), false);
  off();
});

test('setGitStatus: branch, ahead and one change per side of a file; the same status emits nothing', () => {
  setRealProjects([{ id: 'acme', path: '/Users/x/acme', color: 'lcyan' }]);
  const live = getState(), sp = live.spaces.find((x) => x.project === 'acme')!;
  const events: (StoreEvent | undefined)[] = [];
  const off = subscribe((_s, ev) => events.push(ev));
  const st = { branch: 'feat', upstream: 'origin/feat', ahead: 2, behind: 1, files: [{ path: 'a.ts', staged: 'M' as const, unstaged: 'M' as const }, { path: 'b.txt', staged: '' as const, unstaged: '?' as const }, { path: 'c.ts', staged: 'A' as const, unstaged: '' as const }] };
  for (const bad of [null, 5, { branch: 1, files: [] }, { branch: 'x' }, { branch: 'x', files: 'no' }]) assert.equal(setGitStatus(sp.id, bad as never), false);
  for (const id of ['nope', 'hub', 5]) assert.equal(setGitStatus(id as never, st), false, `${id} is not a real space`);
  assert.deepEqual(live.spaces.find((x) => x.id === 'hub')!.changes.length, 3, 'a demo space is untouched');
  assert.equal(setGitStatus(sp.id, st), true);
  assert.deepEqual([sp.branch, sp.ahead], ['feat', 2]);
  assert.deepEqual(sp.changes.map((c) => [c.file, c.staged, c.status, c.hunks.length]), [['a.ts', true, 'M', 0], ['a.ts', false, 'M', 0], ['b.txt', false, '?', 0], ['c.ts', true, 'A', 0]]);
  assert.equal(setGitStatus(sp.id, { ...st, behind: 5 }), false, 'behind is not kept here');
  assert.equal(events.length, 1);
  assert.equal(setGitStatus(sp.id, { ...st, files: [] }), true);
  assert.deepEqual(sp.changes, []);
  off();
});

test('the demo feed, and every demo action, leave a real project alone', () => {
  const live = getState(), sp = live.spaces.find((x) => x.project === 'acme')!;
  setGitStatus(sp.id, { branch: 'feat', upstream: null, ahead: 0, behind: 0, files: [{ path: 'a.ts', staged: '', unstaged: 'M' }] });
  const proj = JSON.stringify(live.projects.find((x) => x.id === 'acme'));
  const spaceJson = JSON.stringify(sp);
  const rnd = mulberry(77);
  for (let i = 0; i < 400; i++) simStep(live, rnd);
  assert.equal(JSON.stringify(sp), spaceJson, 'the sim never adds changes to a real space');
  assert.equal(JSON.stringify(live.projects.find((x) => x.id === 'acme')), proj);
  assert.deepEqual([addSpace('acme'), addAgent(sp.id), deleteSpace(sp.id), setHunk(sp.id, 'h1', 'accepted')], [null, null, false, false]);
  assert.equal(JSON.stringify(sp), spaceJson);
  // a thread that somehow sits in a real space is not worked by the feed either
  live.threads.push({ id: 'ghost', title: 'ghost', project: 'acme', space: sp.id, machine: 'laptop', runtime: 'Grok', status: 'working', lines: [] });
  for (let i = 0; i < 400; i++) simStep(live, rnd);
  const g = live.threads.find((t) => t.id === 'ghost')!;
  assert.deepEqual([g.status, g.lines.length], ['working', 0]);
  live.threads.pop();
  setRealProjects([]);
  assert.equal(live.projects.some((x) => x.path), false);
});

test('a project taken off the sidebar is let go when it is the one open and has no chat; one with a chat stays open', () => {
  const live = getState(), was = { ...live.scope }, order = (...ids: string[]) => ({ home: Object.fromEntries(ids.map((id) => [id, id])), touched: {} });
  setRealProjects([{ id: 'acme', path: '/Users/x/acme' }, { id: 'other', path: '/Users/x/other' }]);
  setSidebar(order('acme', 'other')); selectProject('acme');
  setSidebar(order('acme')); assert.equal(live.scope.project, 'acme', 'another one went');
  setSidebar(order()); assert.equal(live.scope.project, 'all');
  selectProject('acme'); setSidebar(order('other')); assert.equal(live.scope.project, 'acme', 'it was not on the list: opening it there keeps it');
  setSidebar(order('acme')); live.threads.push({ id: 'kept', title: 'kept', project: 'acme', space: 'acme-main', machine: 'laptop', runtime: 'Grok', status: 'idle', lines: [] });
  setSidebar(order()); assert.equal(live.scope.project, 'acme', 'it has a chat');
  live.threads.pop(); setSidebar(undefined); setRealProjects([]); Object.assign(live.scope, was);
});

test('a held approval (the Baker\'s gate): it is an approval, Allow and Deny hand the answer on and leave it, and the server\'s word takes it away', () => {
  const events: StoreEvent[] = [], answers: string[] = [];
  const off = subscribe((_s, ev) => { if (ev) events.push(ev); });
  const a = { id: 'bk:t1', thread: 'baker', question: 'Baker: Push', command: 'Push a', where: 'laptop' };
  holdApproval(a, (d) => answers.push(d));
  holdApproval(a, () => answers.push('twice'));
  assert.equal(getState().approvals.filter((x) => x.id === 'bk:t1').length, 1, 'one card, one approval');
  assert.equal(events.at(-1)?.type, 'approval.new');
  assert.equal(resolveApproval('bk:t1', 'maybe'), null);
  assert.equal(resolveApproval('bk:t1', 'allow')?.type, 'approval.resolved');
  assert.deepEqual(answers, ['allow']);
  assert.ok(getState().approvals.some((x) => x.id === 'bk:t1'), 'it stays until the server says it was answered');
  releaseApproval('bk:t1', 'allow');
  assert.ok(!getState().approvals.some((x) => x.id === 'bk:t1'));
  assert.equal(events.at(-1)?.type, 'approval.resolved');
  const n = events.length; releaseApproval('bk:t1', 'deny'); assert.equal(events.length, n, 'a card that is gone says nothing');
  assert.equal(resolveApproval('bk:t1', 'deny'), null);
  off();
});
