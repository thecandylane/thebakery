// The action list and its log: one registry, every action graded, every run logged once (by whom), a failure is logged and never thrown, undo takes one back,
// and entries cross windows through the app's bridge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { actions, add, catalog, clear, connect, find, homeOf, log, match, onLog, refuse, run, serve, undo } from './actions.ts';
import type { Action } from './actions.ts';
import { getState } from './store.ts';

const RISKS = ['read', 'write', 'run', 'destructive'];

test('ids are unique and dotted, every action has a risk, a title and well-formed arguments', () => {
  const list = actions();
  assert.ok(list.length >= 5);
  assert.equal(new Set(list.map((a) => a.id)).size, list.length);
  for (const a of list) {
    assert.match(a.id, /^[a-z]+\.[a-z]+$/, a.id);
    assert.ok(RISKS.includes(a.risk), `${a.id} risk`);
    assert.ok(a.title.trim(), `${a.id} title`);
    assert.equal(new Set(a.args.map((x) => x.name)).size, a.args.length, `${a.id} argument names`);
    for (const x of a.args) assert.ok((x.kind === 'pick') === (typeof x.options === 'function'), `${a.id}.${x.name}: a pick has options, a text has none`);
  }
  assert.deepEqual(['space.delete', 'agent.delete'].map((id) => find(id)!.risk), ['destructive', 'destructive']);
  assert.equal(find('approval.resolve')!.ask, true, 'answering a request always asks');
  assert.equal(find('agent.send')!.risk, 'run');
  assert.deepEqual(['agent.set', 'git.commit'].map((id) => find(id)!.risk), ['run', 'run'], 'a mode can take asking away; a commit runs hooks');
});

test('an action whose `when` says no is out of the list and refuses to run', async () => {
  assert.ok(!actions().some((a) => a.id === 'project.add'), 'no app, no project picker');
  const e = await run('project.add');
  assert.equal(e.ok, false);
  assert.equal(e.text, 'not available now');
});

test('the Baker never answers its own requests', async () => {
  assert.ok(getState().approvals.length > 0, 'the demo has open requests');
  const e = await run('approval.resolve', { approval: 'bk:1', decision: 'allow' }, 'baker');
  assert.equal(e.ok, false);
  assert.equal(e.text, 'the Baker never answers its own requests');
});

test('a run is logged once, by whom; a failure, a missing argument and an unknown id are logged and never thrown', async () => {
  clear();
  let heard = 0;
  const off = onLog(() => { heard++; });
  const e = await run('space.add', { project: 'shop-site' });
  assert.equal(e.ok, true);
  assert.equal(heard, 1);
  assert.deepEqual([log().length, log()[0]!.by, log()[0]!.id, log()[0]!.args], [1, 'you', 'space.add', { project: 'shop-site' }]);
  assert.deepEqual(e.go, ['space', e.text.split(' ')[0]!]);
  const b = await run('space.add', { project: 'shop-site' }, 'baker');
  assert.equal(log().at(-1)!.by, 'baker', "Baker's runs are Baker's, never yours");
  const bad = await run('space.add', { project: 'nope' });
  assert.equal(bad.ok, false);
  assert.equal(log().at(-1)!.ok, false, 'a failing run is logged as a failure');
  const miss = await run('space.add', {});
  assert.deepEqual([miss.ok, miss.text], [false, 'Project is needed']);
  const unknown = await run('nothing.here');
  assert.deepEqual([unknown.ok, unknown.text], [false, 'unknown action nothing.here']);
  assert.equal(log().length, 5);
  assert.equal(new Set(log().map((x) => x.n)).size, 5, 'each entry has its own id');
  // a throw inside an action
  add({ id: 'test.throw', title: 'Throws', args: [], risk: 'read', async run() { throw new Error('first line\nsecond'); } } satisfies Action);
  const t = await run('test.throw');
  assert.deepEqual([t.ok, t.text], [false, 'second']);
  // extra arguments are dropped
  const x = await run('space.add', { project: 'shop-site', junk: 'x' });
  assert.deepEqual(x.args, { project: 'shop-site' });
  off();
  await undo(b.n); await undo(e.n); await undo(x.n);
});

test('undo takes one action back, once', async () => {
  clear();
  const before = getState().spaces.length;
  const e = await run('space.add', { project: 'shop-site' });
  assert.equal(getState().spaces.length, before + 1);
  assert.equal(log()[0]!.canUndo, true);
  await undo(e.n);
  assert.equal(getState().spaces.length, before, 'the space is gone');
  assert.equal(log()[0]!.undone, true);
  await undo(e.n);   // a second undo does nothing
  assert.equal(getState().spaces.length, before);
  const d = await run('space.delete', { space: 'edge' });
  assert.equal(d.ok, true);
  assert.equal(log().at(-1)!.canUndo ?? false, false, 'a delete has no undo');
});

test('the log keeps the last 200', async () => {
  clear();
  add({ id: 'test.read', title: 'Reads', args: [], risk: 'read', async run() { return { ok: true, text: 'ok' }; } });
  for (let i = 0; i < 205; i++) await run('test.read');
  assert.equal(log().length, 200);
});

test('entries cross windows through the bridge, and an undo goes to the window that owns the entry', async () => {
  clear();
  const sent: [string, unknown][] = [];
  let hear: (t: string, v: unknown) => void = () => {};
  connect({ send: (t, v) => { sent.push([t, v]); }, on: (cb) => { hear = cb; }, history: async () => [{ n: 'p:1', id: 'agent.stop', title: 'Stop agent', args: { agent: 'a' }, by: 'you', at: 5, ok: true, text: 'stopped', canUndo: true }] });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(log().map((x) => x.n), ['p:1'], 'the history is taken in');
  const e = await run('space.add', { project: 'shop-site' });
  assert.equal(sent.filter(([t]) => t === 'entry').length, 1);
  const shared = sent[0]![1] as Record<string, unknown>;
  assert.deepEqual([shared.n, shared.canUndo, 'undo' in shared], [e.n, true, false], 'the wire carries no function');
  // another window's entry arrives; malformed ones are dropped
  hear('entry', { n: 'q:1', id: 'window.open', title: 'Open window', args: { window: 'map' }, by: 'baker', at: 9, ok: true, text: 'Estate open' });
  hear('entry', { n: 5 }); hear('entry', null); hear('entry', { n: 'r:1', id: 'x', title: 'x', at: 'now', ok: true, text: '' });
  assert.deepEqual(log().map((x) => x.n), ['p:1', e.n, 'q:1']);
  assert.equal(log().at(-1)!.by, 'baker');
  // undo of a foreign entry is asked of its window; an undo asked of us for our own entry runs
  sent.length = 0;
  await undo('p:1');
  assert.deepEqual(sent, [['undo', 'p:1']]);
  hear('undo', e.n);
  await new Promise((r) => setImmediate(r));
  assert.equal(log().find((x) => x.n === e.n)!.undone, true);
  sent.length = 0;
  hear('undo', 'p:1');   // not ours: nothing comes back (no loop)
  assert.equal(sent.filter(([t]) => t === 'undo').length, 0);
  // Clear empties every window's log: it is said once, and hearing it says nothing back
  sent.length = 0;
  clear();
  assert.deepEqual([log().length, sent], [0, [['clear', undefined]]]);
  await run('space.add', { project: 'shop-site' });
  sent.length = 0;
  hear('clear', null);
  assert.deepEqual([log().length, sent.length], [0, 0]);
});

test('the bar finds actions by the words of the title or the id', () => {
  const list = actions();
  assert.ok(match(list, '').length === list.length);
  assert.ok(match(list, 'new space').some((a) => a.id === 'space.add'));
  assert.ok(match(list, 'commit').some((a) => a.id === 'git.commit') || !list.some((a) => a.id === 'git.commit'));
  assert.deepEqual(match(list, 'zzzz'), []);
  assert.ok(match(list, 'AGENT').every((a) => /agent/i.test(a.title + a.id)));
});

test('an argument with `if` is required only when it applies (a made-up project needs no name, a real one does)', async () => {
  add({ id: 'test.cond', title: 'Cond', risk: 'read', args: [{ name: 'a', label: 'A', kind: 'text', required: true }, { name: 'b', label: 'B', kind: 'text', required: true, if: (v) => v.a === 'yes' }], async run(a) { return { ok: true, text: a.b ?? '-' }; } } satisfies Action);
  assert.deepEqual([(await run('test.cond', { a: 'no' })).ok, (await run('test.cond', { a: 'no' })).text], [true, '-']);
  const miss = await run('test.cond', { a: 'yes' });
  assert.deepEqual([miss.ok, miss.text], [false, 'B is needed']);
  assert.equal((await run('test.cond', { a: 'yes', b: 'x' })).text, 'x');
});

test('the catalog the Baker\'s tool server reads: id, title, risk, ask and arguments, with the options that need no waiting', async () => {
  let asked = 0;
  add({ id: 'test.cat', title: 'Cat', risk: 'write', ask: true, args: [
    { name: 'a', label: 'A', kind: 'pick', required: true, options: () => [{ value: 'x', label: 'X' }] },
    { name: 'b', label: 'B', kind: 'pick', if: () => true, options: async () => { asked++; return [{ value: 'late', label: 'Late' }]; } },
    { name: 'c', label: 'C', kind: 'text' }], async run() { return { ok: true, text: '' }; } });
  const c = catalog().find((x) => x.id === 'test.cat')!;
  assert.deepEqual(c, { id: 'test.cat', title: 'Cat', risk: 'write', ask: true, args: [
    { name: 'a', label: 'A', kind: 'pick', required: true, options: [{ value: 'x', label: 'X' }] }, { name: 'b', label: 'B', kind: 'pick', optional: true }, { name: 'c', label: 'C', kind: 'text' }] },
  'an option list that has to wait is left out; an argument with `if` is optional');
  assert.equal(asked, 0, 'and never called: the catalog is made again on every store change');
  assert.deepEqual(catalog().map((x) => x.id), actions().map((x) => x.id), 'what can run now');
  assert.ok(catalog().every((x) => RISKS.includes(x.risk)));
});

test('a call the owner refused is in the log as the Baker\'s failure, and never ran', () => {
  clear();
  refuse('git.push', { project: 'a' }, 'baker', 'denied by the owner');
  const e = log().at(-1)!;
  assert.deepEqual([e.id, e.by, e.ok, e.text, e.args, e.canUndo], ['git.push', 'baker', false, 'denied by the owner', { project: 'a' }, undefined]);
});

test('serve: the desk gives its list to the app, runs a forwarded call as the Baker\'s and answers it, and logs a denied card', async () => {
  const sent: [string, any][] = [];
  let hear: (t: string, v: unknown) => void = () => {};
  serve({ send: (t, v) => { sent.push([t, v]); }, on: (cb) => { hear = cb; } });
  assert.equal(sent[0]![0], 'catalog'); assert.ok((sent[0]![1] as any[]).length >= 5);
  add({ id: 'test.echo', title: 'Echo', risk: 'read', args: [{ name: 'w', label: 'W', kind: 'text', required: true }], async run(a) { return { ok: true, text: a.w! }; } });
  clear();
  hear('call', { rid: 'r1', id: 'test.echo', args: { w: 'hi', other: 'x', n: 5 } });
  for (let i = 0; i < 50 && sent.length < 2; i++) await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(sent.at(-1), ['result', { rid: 'r1', ok: true, text: 'hi' }]);
  assert.deepEqual([log().at(-1)!.id, log().at(-1)!.by, log().at(-1)!.args], ['test.echo', 'baker', { w: 'hi' }]);
  hear('call', { rid: 5, id: 'test.echo' }); hear('call', null); hear('need', { card: 'k1', id: 'test.echo', args: { w: 'z' } });
  hear('done', { card: 'k1', allow: true }); assert.equal(log().length, 1, 'an allowed card logs nothing here: the call does');
  hear('need', { card: 'k2', id: 'test.echo', args: { w: 'z' } }); hear('done', { card: 'k2', allow: false });
  assert.deepEqual([log().at(-1)!.by, log().at(-1)!.ok, log().at(-1)!.text], ['baker', false, 'denied by the owner']);
});

test('where a machine keeps its projects', () => {
  const at = (machine: string | undefined, ...paths: string[]) => paths.map((path) => ({ path, machine }));
  const l = [...at(undefined, '/u/me/Dev/code/a', '/u/me/Dev/code/b', '/u/me/x'), ...at('srv', '/home/me/Dev', '/home/me/Dev/a'), ...at('two', '/w/a/', '/w/b', '/w/c/d', '/w/c/e')];
  assert.deepEqual(['laptop', 'srv', 'two', 'none'].map((m) => homeOf(l, m)), ['/u/me/Dev/code', '~/Dev', '/w/c', '~/Dev']);
});

test('a project of another machine commits and pushes there; fetch stays with this machine', () => {
  const s = getState(), had = s.projects;
  try {
    (s as { projects: unknown[] }).projects = [...had, { ...had[0]!, id: 'here', path: '/work/here', machine: undefined }, { ...had[0]!, id: 'far@Shed', path: '/srv/far', machine: 'srv_1' }];
    const ids = (id: string) => (find(id)!.args[0]!.options as unknown as () => { value: string }[])().map((o) => o.value);
    assert.ok(ids('git.commit').includes('far@Shed') && ids('git.push').includes('far@Shed'));
    assert.ok(ids('git.commit').includes('here'));
    assert.deepEqual(ids('git.fetch').filter((v) => v === 'far@Shed' || v === 'here'), ['here']);
  } finally { (s as { projects: unknown[] }).projects = had; }
});
