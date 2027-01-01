import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addLayoutName, addTab, agentTab, closeTab, codeOf, SIDE_MIN, across, bring, dock, dropPane, dropSide, ensureLayouts, fileRows, fileTree, fresh, hunkLines, hunkNumbers, lastLine, layoutNames, mergeSave, mergeViews, nextId, nodeOf, openPane, paneIds, paneName, pending, primary, resetLayout, saveLayoutAs, setRatio, sideCovers, sideLay, splitAt, splitPane, tabTitle, termRun, termTab, without } from './panes-core.ts';
import type { SpaceView, Tab, Tree } from './panes-core.ts';
import { getState } from './store.ts';
import type { GitFile, GitStatus } from './types.ts';

const S = () => structuredClone(getState());
const ids = (t: Tab) => paneIds(t.tree);
const sane = (v: SpaceView) => {   // what every operation keeps true
  assert.ok(v.at >= 0 && v.at < Math.max(1, v.tabs.length));
  const seen = new Set<string>();
  for (const t of v.tabs) {
    for (const id of ids(t)) { assert.ok(v.panes[id], `${id} has a pane`); assert.ok(!seen.has(id), `${id} is in one place`); seen.add(id); }
    assert.ok(ids(t).includes(t.focus), 'the focus is in the tab');
    assert.ok(t.zoom === '' || ids(t).includes(t.zoom), 'the zoom is in the tab');
  }
  for (const id of v.side?.ids ?? []) { assert.ok(!seen.has(id), `${id} is in one place`); seen.add(id); }
  if (v.side) assert.ok(v.side.ids.length ? v.side.ids.includes(v.side.at) : v.side.at === '', 'one of its tabs is in front');
  assert.deepEqual([...seen].sort(), Object.keys(v.panes).sort(), 'no pane is left over');
};

test('fresh: a tab for each agent; a space with none gets a shell tab', () => {
  const s = S();
  const v = fresh(s, 'hub');
  assert.equal(v.tabs.length, s.threads.filter((t) => t.space === 'hub').length);
  assert.ok(v.tabs.every((t) => v.panes[t.focus]!.kind === 'agent'));
  sane(v);
  const empty = fresh(s, 'nowhere');
  assert.equal(empty.tabs.length, 1);
  assert.equal(empty.panes[empty.tabs[0]!.focus]!.kind, 'term');
  sane(empty);
});

test('splitPane: under an agent the terminal is attached, elsewhere it is not', () => {
  const v = fresh(S(), 'hub'), tab = v.tabs[0]!, a = tab.focus;
  const t = splitPane(v, tab, a, 'row');
  assert.deepEqual([t.kind, t.att, t.was], ['term', a, a]);
  assert.equal(tab.focus, t.id);
  const u = splitPane(v, tab, t.id, 'col');
  assert.equal(u.att, undefined);
  assert.equal(ids(tab).length, 3);
  sane(v);
});

test('dropPane: an attached terminal goes with its agent pane, a detached one stays, an agent is never touched', () => {
  const s = S(), v = fresh(s, 'hub'), tab = v.tabs[0]!, a = tab.focus;
  const t1 = splitPane(v, tab, a, 'row'), t2 = splitPane(v, tab, a, 'col');
  delete v.panes[t2.id]!.att;   // detached
  const gone = dropPane(v, a);
  assert.deepEqual(gone.sort(), [a, t1.id].sort());
  assert.ok(v.panes[t2.id] && !v.panes[t2.id]!.was, 'the detached one stays and forgets its agent');
  assert.equal(s.threads.length, getState().threads.length, 'the store is not touched');
  sane(v);
  assert.deepEqual(dropPane(v, 'ghost'), []);
});

test('dropPane: the tab goes when empty and the front tab stays in front', () => {
  const v = fresh(S(), 'hub');
  const n = v.tabs.length;
  v.at = n - 1;
  const first = ids(v.tabs[0]!);
  dropPane(v, first[0]!);
  assert.equal(v.tabs.length, n - 1);
  assert.equal(v.at, n - 2, 'still the same tab');
  sane(v);
  while (v.tabs.length) closeTab(v, v.tabs[0]!.id);
  assert.deepEqual(v.panes, {});
  assert.equal(v.at, 0);
});

test('dropPane: a zoomed pane that goes lets go of the zoom', () => {
  const v = fresh(S(), 'hub'), tab = v.tabs[0]!, a = tab.focus;
  const t = splitPane(v, tab, a, 'row');
  tab.zoom = t.id;
  dropPane(v, t.id);
  assert.equal(tab.zoom, '');
  sane(v);
});

test('openPane: beside the focused pane, once; a tab of its own when no tab is open', () => {
  const v = fresh(S(), 'hub'), tab = v.tabs[0]!;
  const p = openPane(v, 'file', 'hub/log.ts');
  assert.equal(ids(tab).length, 2);
  assert.equal(tab.focus, p.id);
  tab.zoom = tab.focus;
  assert.equal(openPane(v, 'file', 'hub/log.ts').id, p.id, 'the same file is only focused');
  assert.equal(tab.zoom, '');
  assert.equal(ids(tab).length, 2);
  assert.notEqual(openPane(v, 'diff', 'hub/log.ts').id, p.id, 'a diff of it is another pane');
  sane(v);
  const e: SpaceView = { tabs: [], at: 0, drawer: '', panes: {} };
  openPane(e, 'diff', 'x/y.ts');
  assert.equal(e.tabs.length, 1);
  sane(e);
});

test('dock: onto a half of another pane, into a tab of its own, and refusals', () => {
  const v = fresh(S(), 'hub'), tab = v.tabs[0]!, a = tab.focus;
  const t = splitPane(v, tab, a, 'row'), u = splitPane(v, tab, t.id, 'col');
  assert.ok(dock(v, tab, u.id, { pn: a, side: 'left' }));
  const n = nodeOf(tab.tree, (tab.tree as any).id)!;
  assert.equal(tab.focus, u.id);
  assert.deepEqual(ids(tab).sort(), [a, t.id, u.id].sort());
  assert.ok(n, 'the tree still has its nodes');
  assert.ok(dock(v, tab, a, { pn: t.id, side: 'bottom' }));
  sane(v);
  const before = JSON.stringify(v);
  assert.ok(!dock(v, tab, a, { pn: a, side: 'left' }), 'not onto itself');
  assert.ok(!dock(v, tab, a, { pn: 'ghost', side: 'left' }), 'not onto a pane that is not there');
  assert.ok(!dock(v, tab, 'ghost', { tab: true }));
  assert.equal(JSON.stringify(v), before, 'a refused drop changes nothing');
  const tabs = v.tabs.length;
  assert.ok(dock(v, tab, t.id, { tab: true }));
  assert.equal(v.tabs.length, tabs + 1);
  assert.equal(v.at, v.tabs.length - 1, 'the new tab is in front');
  assert.deepEqual(ids(v.tabs.at(-1)!), [t.id]);
  sane(v);
  const solo = v.tabs.at(-1)!;
  assert.ok(!dock(v, solo, t.id, { tab: true }), 'a lone pane has nowhere to go');
});

test('dropSide: the nearest edge', () => {
  assert.equal(dropSide(0.1, 0.5), 'left');
  assert.equal(dropSide(0.9, 0.5), 'right');
  assert.equal(dropSide(0.5, 0.1), 'top');
  assert.equal(dropSide(0.5, 0.95), 'bottom');
});

test('setRatio: clamped to 0.1 and 0.9, and never NaN', () => {
  const v = fresh(S(), 'hub'), tab = v.tabs[0]!;
  splitPane(v, tab, tab.focus, 'row');
  const n = nodeOf(tab.tree, (tab.tree as any).id)!;
  assert.equal(setRatio(n, 2), 0.9);
  assert.equal(setRatio(n, -1), 0.1);
  assert.equal(setRatio(n, 0.3), 0.3);
  assert.equal(setRatio(n, NaN), 0.5);
  assert.equal(nodeOf(tab.tree, 'zz'), null);
});

test('ids stay unique across panes, tabs and splits', () => {
  const v = fresh(S(), 'hub');
  const tab = v.tabs[0]!;
  const made = [splitPane(v, tab, tab.focus, 'row').id, splitPane(v, tab, tab.focus, 'col').id, termTab(v).id, addTab(v, { id: nextId(v, 'p'), kind: 'term' }).id];
  assert.equal(new Set(made).size, made.length);
  assert.equal(nextId(v, 'x'), 'x1');
  sane(v);
});

test('names and titles: the agent, the shell, the file', () => {
  const s = S(), v = fresh(s, 'hub');
  const t = s.threads.find((x) => x.space === 'hub')!;
  assert.equal(tabTitle(s, v, v.tabs[0]!), t.title);
  const tt = termTab(v);
  assert.equal(tabTitle(s, v, tt), 'zsh');
  v.panes[tt.focus]!.name = 'api server';
  assert.equal(tabTitle(s, v, tt), 'api server', 'a terminal pane is called what its terminal in front is called');
  assert.equal(paneName(s, v.panes[tt.focus]!), 'api server');
  const f = openPane(v, 'file', 'hub/log.ts');
  assert.equal(paneName(s, f), 'log.ts');
  assert.equal(paneName(s, { id: 'q', kind: 'agent', thread: 'ghost' }), 'agent');
});

test('mergeViews keeps an emptied layout empty across a reload', () => {
  const s = S(), v = fresh(s, 'hub');
  const sv = JSON.parse(JSON.stringify({ hub: v }));
  sv.hub.tabs.push({ id: 't9', tree: { k: 'p', id: 'empty' }, focus: 'empty', zoom: '', name: 'Debug' });
  const back = mergeViews(s, sv).hub!.tabs.find((t) => t.id === 't9')!;
  assert.deepEqual(back.tree, { k: 'p', id: 'empty' });
  assert.equal(back.name, 'Debug');
});

test('mergeViews keeps the name of a terminal pane, trimmed and cut, and only there', () => {
  const s = S(), v = fresh(s, 'hub'), tt = termTab(v), pid = tt.focus;
  v.panes[pid]!.name = '  logs  ';
  const sv = JSON.parse(JSON.stringify({ hub: v }));
  sv.hub.panes[pid].name = '  ' + 'x'.repeat(80) + '  ';
  const back = mergeViews(s, sv).hub!;
  assert.equal(back.panes[pid]!.name, 'x'.repeat(40));
  sv.hub.panes[pid].name = 7;
  assert.equal(mergeViews(s, sv).hub!.panes[pid]!.name, undefined);
  const a = v.tabs[0]!.focus;
  sv.hub.panes[a].name = 'not on an agent';
  assert.equal(mergeViews(s, sv).hub!.panes[a]!.name, undefined);
});

test('pending counts only the open hunks; hunkLines follow the counts', () => {
  const c = { file: 'a/b.ts', hunks: [{ id: 'h1', plus: 3, minus: 1, state: 'open' as const }, { id: 'h2', plus: 5, minus: 5, state: 'accepted' as const }] };
  assert.deepEqual(pending(c), [3, 1]);
  const l = hunkLines(c.file, 0, c.hunks[0]!);
  assert.equal(l.filter((x) => x.c === '+').length, 3);
  assert.equal(l.filter((x) => x.c === '-').length, 1);
  assert.equal(hunkLines('a', 0, { id: 'h', plus: 9999, minus: 0, state: 'open' }).length, 40, 'a huge hunk is cut');
  assert.equal(codeOf('a/b.ts')[0], '// a/b.ts');
});

test('termRun: its own commands, and null for the shell\'s', () => {
  const s = S();
  assert.equal(termRun(s, 'hub', ' clear '), 'clear');
  assert.ok((termRun(s, 'hub', 'agents') as string[]).length >= 2);
  s.spaces.push({ id: 'bare', title: 'bare', project: 'nightly', machine: 'mini', worktree: 'bare', branch: 'bare', ahead: 0, files: [], changes: [] });
  assert.deepEqual(termRun(s, 'bare', 'agents'), ['no agents']);
  assert.deepEqual(termRun(s, 'bare', 'ls'), ['no files']);
  assert.deepEqual(termRun(s, 'hub', 'ls'), s.spaces.find((x) => x.id === 'hub')!.files);
  const g = termRun(s, 'hub', 'git   status') as string[];
  assert.match(g[0]!, /On branch hub/);
  assert.equal(g.filter((x) => /modified/.test(x)).length, 3);
  assert.deepEqual(termRun(s, 'bare', 'git status'), ['On branch bare', 'ahead 0']);
  for (const w of ['help', 'apps', 'run sonar', 'ps', 'close x', '', 'ls -la']) assert.equal(termRun(s, 'hub', w), null, w);
  assert.equal(termRun(s, 'ghost', 'ls'), null);
});

test('mergeViews: what a view saved comes back, and the tree and the share survive', () => {
  const s = S(), v = fresh(s, 'hub'), tab = v.tabs[1]!;
  const t = splitPane(v, tab, tab.focus, 'col');
  setRatio(nodeOf(tab.tree, (tab.tree as any).id)!, 0.3);
  openPane(v, 'diff', 'hub/log.ts');
  v.drawer = 'changes'; v.at = 1;
  const back = mergeViews(s, JSON.parse(JSON.stringify({ hub: v }))).hub!;
  assert.deepEqual(back, v);
  assert.ok(back.panes[t.id]);
  sane(back);
});

test('mergeViews: tolerant of anything', () => {
  const s = S();
  for (const bad of [null, 5, 'x', [], { hub: 7 }, { hub: { tabs: 'x', panes: 4 } }, { hub: { tabs: [{ id: 'a', tree: { k: 's', dir: 'up' } }], panes: {} } }, JSON.parse('{"__proto__":{"tabs":1}}')]) {
    const out = mergeViews(s, bad);
    assert.deepEqual(Object.keys(out).sort(), s.spaces.map((x) => x.id).sort());
    for (const v of Object.values(out)) sane(v);
  }
  // a pane of an agent that is gone, a pane in two places, a share out of range, a drawer that is not one
  const v = fresh(s, 'hub');
  const raw = JSON.parse(JSON.stringify(v));
  raw.panes.zz = { id: 'zz', kind: 'agent', thread: 'ghost' };
  raw.tabs.push({ id: 'tz', tree: { k: 'p', id: 'zz' }, focus: 'zz', zoom: '' }, { id: raw.tabs[0].id, tree: raw.tabs[0].tree, focus: 'x', zoom: '' });
  raw.tabs[0].tree = { k: 's', id: 's1', dir: 'row', r: 99, a: raw.tabs[0].tree, b: raw.tabs[0].tree };
  raw.drawer = 'trash'; raw.at = 99;
  const m = mergeViews(s, { hub: raw }).hub!;
  sane(m);
  assert.equal(m.tabs.length, v.tabs.length, 'the tab of the gone agent and the repeated tab are dropped');
  assert.equal(m.drawer, '');
  raw.drawer = 'outputs'; const o = mergeViews(s, { hub: raw }).hub!; assert.equal(o.drawer, ''); assert.deepEqual(o.side, { ids: [], at: '', open: true }, 'the outputs were a drawer, now they are in the side');
  assert.equal(m.at, m.tabs.length - 1);
});

test('without and splitAt keep the tree whole', () => {
  const v: SpaceView = { tabs: [], at: 0, drawer: '', panes: {} };
  const a = agentTab(v, 'review-inbox'), pid = a.focus;
  splitAt(v, a, pid, 'row', { id: 'p9', kind: 'term' });
  assert.deepEqual(ids(a), [pid, 'p9']);
  assert.deepEqual(without(a.tree, 'p9'), { k: 'p', id: pid });
  assert.equal(without({ k: 'p', id: pid }, pid), null);
});

const st = (o: Partial<GitStatus> = {}, ...files: GitFile[]): GitStatus => ({ branch: 'main', upstream: 'origin/main', ahead: 0, behind: 0, files, ...o });
const mod: GitFile = { path: 'a.ts', staged: '', unstaged: 'M' }, staged: GitFile = { path: 'a.ts', staged: 'M', unstaged: '' };

test('primary: Commit while staged, then Push, then Publish, else nothing', () => {
  assert.deepEqual(primary(st({}, staged), ''), { label: 'Commit', act: 'commit', on: false }, 'no message: not enabled');
  assert.deepEqual(primary(st({}, staged), '  '), { label: 'Commit', act: 'commit', on: false });
  assert.deepEqual(primary(st({}, staged), 'fix'), { label: 'Commit', act: 'commit', on: true });
  assert.equal(primary(st({}, staged, mod), 'fix')!.label, 'Commit', 'a file staged and changed again is still a commit');
  assert.equal(primary(st({ ahead: 1 }, staged), 'x')!.act, 'commit', 'staged beats ahead');
  assert.deepEqual(primary(st({ ahead: 1 }), ''), { label: 'Push ↑1', act: 'push', on: true });
  assert.deepEqual(primary(st({ ahead: 3 }, mod), ''), { label: 'Push ↑3', act: 'push', on: true }, 'unstaged changes do not hide a push');
  assert.equal(primary(st({}), ''), null, 'nothing to do');
  assert.equal(primary(st({}, mod), ''), null);
  assert.deepEqual(primary(st({ upstream: null }), ''), { label: 'Publish', act: 'publish', on: true });
  assert.equal(primary(st({ upstream: null, branch: '' }), ''), null);
  assert.equal(primary(st({ upstream: null, initial: true }), ''), null, 'no commit yet: nothing to publish');
  assert.equal(primary(st({ upstream: null, branch: '(detached)' }), ''), null, 'no branch to publish');
  assert.deepEqual(primary(st({ ahead: 1 }, mod), 'fix', true), { label: 'Commit', act: 'commit', on: true }, 'another machine commits every change');
  assert.deepEqual(primary(st({ ahead: 1 }), '', true), { label: 'Push ↑1', act: 'push', on: true });
});

test('hunkNumbers: the new number, the old one for a removed line', () => {
  const l = (k: string) => ({ k: k as ' ' | '+' | '-' });
  assert.deepEqual(hunkNumbers('@@ -10,4 +12,5 @@ fn x', [l(' '), l('-'), l('-'), l('+'), l('+'), l('+'), l(' ')]), [12, 11, 12, 13, 14, 15, 16]);
  assert.deepEqual(hunkNumbers('@@ -0,0 +1,2 @@', [l('+'), l('+')]), [1, 2]);
  assert.deepEqual(hunkNumbers('@@ -7 +7 @@', [l('-'), l('+')]), [7, 7], 'a one-line range has no comma');
  assert.deepEqual(hunkNumbers('junk', [l(' '), l('+')]), [1, 2], 'a bad header counts from 1');
  assert.deepEqual(hunkNumbers('@@ -1 +1 @@', []), []);
});

test('lastLine', () => {
  assert.equal(lastLine('To x\n ! [rejected] main -> main (fetch first)\nerror: failed to push\n\n'), 'error: failed to push');
  assert.equal(lastLine(''), '');
});

// ---- layouts

test('mergeViews keeps the name of a tab, trimmed and cut to 24, and drops a name that is not text', () => {
  const s = S(), v = fresh(s, 'hub');
  const sv = JSON.parse(JSON.stringify({ hub: v }));
  sv.hub.tabs[0].name = '  Review  ';
  sv.hub.tabs[1].name = 'x'.repeat(40);
  sv.hub.tabs[2].name = 7;
  const back = mergeViews(s, sv).hub!;
  assert.equal(back.tabs[0]!.name, 'Review');
  assert.equal(back.tabs[1]!.name, 'x'.repeat(24));
  assert.equal(back.tabs[2]!.name, undefined);
  sv.hub.tabs[0].name = '   ';
  assert.equal('name' in mergeViews(s, sv).hub!.tabs[0]!, false, 'a blank name is no name');
  assert.equal(tabTitle(s, back, back.tabs[0]!), 'Review', 'a layout is called by its name');
});

test('layoutNames: the saved names of the project, cleaned; Code when there are none', () => {
  assert.deepEqual(layoutNames(null, 'a'), ['Code']);
  assert.deepEqual(layoutNames({ a: [] }, 'a'), ['Code']);
  assert.deepEqual(layoutNames({ b: ['X'] }, 'a'), ['Code']);
  assert.deepEqual(layoutNames({ a: ['Review', ' Review ', '', 7, 'Run'] }, 'a'), ['Review', 'Run']);
  assert.deepEqual(layoutNames({ a: 'Review' }, 'a'), ['Code']);
  assert.deepEqual(layoutNames({ a: ['y'.repeat(30)] }, 'a'), ['y'.repeat(24)]);
  for (const bad of [5, 'x', [], undefined, JSON.parse('{"__proto__":["Z"]}')]) assert.deepEqual(layoutNames(bad, '__proto__'), bad && typeof bad === 'object' && !Array.isArray(bad) ? ['Z'] : ['Code']);
});

test('addLayoutName: one more name for the project, nothing else changes, the saved value is not touched', () => {
  const saved = { a: ['Code'], b: ['Run'] };
  const was = JSON.stringify(saved);
  assert.deepEqual(addLayoutName(saved, 'a', ' Review '), { a: ['Code', 'Review'], b: ['Run'] });
  assert.deepEqual(addLayoutName(saved, 'a', 'Code'), { a: ['Code'], b: ['Run'] });
  assert.deepEqual(addLayoutName(saved, 'a', '  '), { a: ['Code'], b: ['Run'] });
  assert.deepEqual(addLayoutName(null, 'c', 'Ops'), { c: ['Code', 'Ops'] }, 'a project with no names starts from Code');
  assert.deepEqual(addLayoutName({ a: 'junk', b: ['Run'] }, 'a', 'Ops'), { a: ['Code', 'Ops'], b: ['Run'] });
  assert.equal(JSON.stringify(saved), was);
  assert.deepEqual(Object.keys(addLayoutName(null, '__proto__', 'Ops')), ['__proto__'], 'a project called __proto__ is only a key');
});

test('ensureLayouts: a default tab for each missing name, in the names\' order; the trees it has are kept', () => {
  const s = S(), v = fresh(s, 'hub');
  const n0 = v.tabs.length, first = s.threads.find((t) => t.space === 'hub')!.id;
  const made = ensureLayouts(v, ['Code', 'Run'], first);
  assert.deepEqual(made.map((t) => t.name), ['Code', 'Run']);
  assert.deepEqual(v.tabs.slice(n0).map((t) => t.name), ['Code', 'Run'], 'added last, in order');
  assert.equal(v.at, 0, 'the tab in front stays in front');
  for (const t of made) { assert.deepEqual([ids(t).length, v.panes[t.focus]!.kind, v.panes[t.focus]!.thread], [1, 'agent', first]); }
  sane(v);
  const code = made[0]!;
  splitPane(v, code, code.focus, 'row');
  const before = JSON.stringify(v);
  assert.deepEqual(ensureLayouts(v, ['Run', 'Code'], first), [], 'nothing is lacking');
  assert.equal(JSON.stringify(v), before, 'and nothing changes');
  assert.equal(ids(code).length, 2, 'a tree it has is kept');
  assert.equal(ensureLayouts(v, ['Ops'], first).length, 1);
  // a space with no agent gets a terminal
  const bare = fresh(S(), 'nowhere');
  const [t] = ensureLayouts(bare, ['Code']);
  assert.equal(bare.panes[t!.focus]!.kind, 'term');
  sane(bare);
  // from nothing at all
  const e: SpaceView = { tabs: [], at: 0, drawer: '', panes: {} };
  assert.equal(ensureLayouts(e, ['A', 'B'], first).length, 2);
  sane(e);
});

test('saveLayoutAs: a named copy of the active tab, in front, with panes of its own', () => {
  const s = S(), v = fresh(s, 'hub'), tab = v.tabs[0]!, a = tab.focus;
  const t1 = splitPane(v, tab, a, 'row');                     // a terminal attached to the agent pane
  const f = openPane(v, 'file', 'hub/log.ts');
  tab.zoom = f.id;
  const n0 = v.tabs.length;
  const copy = saveLayoutAs(v, '  Review  ')!;
  assert.equal(copy.name, 'Review');
  assert.equal(v.tabs.length, n0 + 1);
  assert.equal(v.tabs[v.at], copy, 'in front');
  assert.equal(copy.zoom, '');
  assert.deepEqual(ids(copy).map((id) => v.panes[id]!.kind), ids(tab).map((id) => v.panes[id]!.kind), 'the same panes');
  assert.ok(ids(copy).every((id) => !ids(tab).includes(id)), 'each of them new');
  const agent = ids(copy).map((id) => v.panes[id]!).find((p) => p.kind === 'agent')!;
  assert.equal(agent.thread, v.panes[a]!.thread);
  const term = ids(copy).map((id) => v.panes[id]!).find((p) => p.kind === 'term')!;
  assert.equal(term.att, agent.id, 'the terminal is attached to the copy of its agent pane');
  assert.equal(term.name, undefined);
  assert.equal(ids(copy).map((id) => v.panes[id]!).find((p) => p.kind === 'file')!.file, 'hub/log.ts');
  assert.equal(ids(tab).length, 3, 'the original is as it was');
  assert.ok(v.panes[t1.id]);
  sane(v);
  assert.deepEqual(mergeViews(s, JSON.parse(JSON.stringify({ hub: v }))).hub, v, 'it merges back to itself');
  // a name that is there replaces that layout, in its place; the same name again is itself
  const other = v.tabs[0]!;
  assert.equal(saveLayoutAs(v, 'Review'), copy, 'saving under its own name is no new tab');
  v.at = 0;
  splitPane(v, other, other.focus, 'col');
  const n1 = v.tabs.length, again = saveLayoutAs(v, 'Review')!;
  assert.equal(v.tabs.length, n1, 'no second tab of that name');
  assert.equal(v.tabs.filter((t) => t.name === 'Review').length, 1);
  assert.equal(ids(again).length, 4);
  assert.equal(v.tabs[v.at], again);
  sane(v);
  assert.equal(saveLayoutAs(v, '   '), null);
  assert.equal(saveLayoutAs({ tabs: [], at: 0, drawer: '', panes: {} }, 'x'), null, 'no tab to copy');
  assert.equal(saveLayoutAs(v, 'z'.repeat(40))!.name, 'z'.repeat(24));
});

test('resetLayout: the active tab is one agent pane of the first agent again, or a terminal; nothing else is touched', () => {
  const s = S(), v = fresh(s, 'hub'), tab = v.tabs[0]!, a = tab.focus;
  tab.name = 'Code';
  const t1 = splitPane(v, tab, a, 'row'), t2 = splitPane(v, tab, t1.id, 'col');
  openPane(v, 'diff', 'hub/log.ts');
  tab.zoom = t2.id;
  const other = JSON.stringify(v.tabs.slice(1)), tabs = v.tabs.length;
  const gone = resetLayout(v, 'fix-lock');
  assert.equal(gone.length, 4);
  assert.equal(v.tabs.length, tabs);
  assert.equal(tab.name, 'Code', 'the name stays');
  assert.deepEqual([ids(tab).length, v.panes[tab.focus]!.kind, v.panes[tab.focus]!.thread, tab.zoom], [1, 'agent', 'fix-lock', '']);
  assert.equal(JSON.stringify(v.tabs.slice(1)), other, 'the other tabs are untouched');
  assert.ok(gone.every((id) => !v.panes[id]));
  sane(v);
  assert.ok(getState().threads.some((t) => t.id === 'review-inbox'), 'no agent is touched');
  v.at = 1;
  resetLayout(v);
  assert.equal(v.panes[v.tabs[1]!.focus]!.thread, 'fix-lock', 'without an agent: the first agent pane of the view');
  const bare = fresh(S(), 'nowhere');
  resetLayout(bare);
  assert.equal(bare.panes[bare.tabs[0]!.focus]!.kind, 'term', 'no agent: a terminal');
  sane(bare);
  assert.deepEqual(resetLayout({ tabs: [], at: 0, drawer: '', panes: {} }), []);
});

test('fileTree and fileRows: folders first, by name; only the open folders are opened', () => {
  const root = fileTree(['src/b.ts', 'README.md', 'src/a/x.ts', 'src/a/y.ts', 'docs/g.md', 'src/b.ts', '/lead/slash.ts', '', 'a.txt']);
  const rows = (open: string[]) => fileRows(root, new Set(open)).map((r) => `${' '.repeat(r.depth)}${r.n.dir ? '/' : ''}${r.n.name}`);
  assert.deepEqual(rows([]), ['/docs', '/lead', '/src', 'README.md', 'a.txt']);
  assert.deepEqual(rows(['src']), ['/docs', '/lead', '/src', ' /a', ' b.ts', 'README.md', 'a.txt'], 'b.ts listed twice is one file');
  assert.deepEqual(rows(['src', 'src/a']), ['/docs', '/lead', '/src', ' /a', '  x.ts', '  y.ts', ' b.ts', 'README.md', 'a.txt']);
  assert.deepEqual(rows(['src/a']), ['/docs', '/lead', '/src', 'README.md', 'a.txt'], 'a folder inside a closed one stays shut');
  assert.deepEqual(fileRows(root, new Set(['lead'])).map((r) => r.n.path), ['docs', 'lead', 'lead/slash.ts', 'src', 'README.md', 'a.txt']);
  assert.deepEqual(fileTree([]).kids, []);
  assert.equal(fileTree(['a/b/c.ts']).kids[0]!.kids[0]!.kids[0]!.path, 'a/b/c.ts');
  assert.equal(fileTree(Array.from({ length: 20000 }, (_, i) => `d${i % 50}/f${i}.ts`)).kids.length, 50);
});

test('mergeSave: only the dirty keys come from mine, the rest stays as stored', () => {
  const stored = { a: 1, b: 2, c: 3 }, mine = { a: 10, b: 20 };
  assert.deepEqual(mergeSave(stored, mine, new Set(['a'])), { a: 10, b: 2, c: 3 }, 'b is not dirty: the stored b stays, and c (not mine) stays');
  assert.deepEqual(mergeSave(stored, mine, new Set(['c'])), { a: 1, b: 2 }, 'a dirty key mine lacks is deleted');
  assert.deepEqual(mergeSave(stored, mine, new Set(['z'])), stored, 'a dirty key neither has changes nothing');
  assert.deepEqual(mergeSave(stored, mine, new Set()), stored);
  assert.deepEqual(stored, { a: 1, b: 2, c: 3 }, 'the stored value is not touched');
  for (const bad of [null, undefined, 'x', 7, [1, 2], true]) assert.deepEqual(mergeSave(bad, mine, new Set(['b'])), { b: 20 }, 'a stored value that is no object counts as empty');
  const p = mergeSave(JSON.parse('{"__proto__":1,"k":2}'), JSON.parse('{"__proto__":9}'), new Set(['__proto__']));
  assert.equal(Object.getPrototypeOf(p), Object.prototype);
  assert.deepEqual(Object.entries(p), [['k', 2], ['__proto__', 9]], '__proto__ is only a key');
});

test('the side: pictures, papers and pages stand in it once, and the tabs and the focus stay as they are', () => {
  const s = S(), v = fresh(s, 'hub'), tab = v.tabs[v.at]!, chat = tab.focus, thread = v.panes[chat]!.thread!, was = JSON.stringify(v.tabs);
  const pics = { kind: 'pics' as const, thread }, p = bring(v, thread, pics, false, true); sane(v);
  assert.deepEqual(v.side, { ids: [p.id], at: p.id, open: true, chat: thread }); assert.equal(paneName(s, p), 'Pictures');
  assert.equal(bring(v, thread, pics, false, true), p, 'never one for each picture');
  // a chat asks while the owner types in the side: a tab more, and the one in front stays. The owner's own press brings it
  const d = bring(v, thread, { kind: 'doc', doc: 'doc-one' }, false, false); assert.deepEqual([v.side!.ids, v.side!.at], [[p.id, d.id], p.id]);
  assert.equal(bring(v, '', { kind: 'doc', doc: 'doc-one' }, true), d, 'not twice'); assert.equal(v.side!.at, d.id);
  const web = bring(v, thread, { kind: 'web', url: 'http://localhost:1/' }, true); assert.equal(bring(v, thread, { kind: 'web', url: 'http://localhost:1/' }, true), web);
  const n1 = bring(v, '', { kind: 'doc' }, true), n2 = bring(v, '', { kind: 'doc' }, true); assert.notEqual(n1, n2, 'a new one each time'); assert.equal(JSON.stringify(v.tabs), was);
  // closed: the next one comes to the front, and with the last one the side shuts
  dropPane(v, n2.id); assert.equal(v.side!.at, n1.id); dropPane(v, n1.id); dropPane(v, d.id); assert.equal(v.side!.at, web.id); dropPane(v, web.id); Object.assign(v.side!, { full: true }); assert.equal(v.side!.at, p.id);
  dropPane(v, p.id); assert.deepEqual(v.side, { ids: [], at: '', open: false, chat: thread }); assert.equal(JSON.stringify(v.tabs), was); sane(v);
  // not shown yet, and it may not be: the tab is there, the side stays shut
  const q = bring(v, thread, pics, false, false); assert.deepEqual([v.side!.open, v.side!.at], [false, q.id]);
});

test('the side is saved with its space: loaded as it was, tolerant of anything, and a view from before it loads as before', () => {
  const s = S(), v = fresh(s, 'hub'), thread = v.panes[v.tabs[v.at]!.focus]!.thread!, load = (x: unknown, st = s) => mergeViews(st, JSON.parse(JSON.stringify({ hub: x }))).hub!;
  assert.deepEqual(load(v), v); assert.equal('side' in load(v), false);
  const p = bring(v, thread, { kind: 'pics', thread }, true), d = bring(v, thread, { kind: 'doc', doc: 'doc-one' }, true); d.name = 'Plan'; Object.assign(v.side!, { w: 620, full: true });
  const back = load(v); sane(back); assert.deepEqual(back, v); assert.equal(paneName(s, back.panes[d.id]!), 'Plan');
  const without = load(v, { ...s, threads: s.threads.filter((t) => t.id !== thread) }); assert.equal(without.panes[p.id], undefined); assert.deepEqual(without.side!.ids, [d.id]);
  // one pane in two places, a terminal in the side, a width and a front that are none
  const tree = v.tabs[v.at]!.focus, bad = load({ ...v, side: { ids: [d.id, d.id, tree, 7, 'gone'], at: 'gone', open: 'yes', full: true, w: -3, chat: 4 } }); sane(bad); assert.deepEqual(bad.side, { ids: [d.id], at: d.id, open: false });
  const doc = JSON.parse(JSON.stringify(v)); doc.panes[d.id].doc = { x: 1 }; assert.equal(load(doc).panes[d.id]!.doc, undefined);
  // every tab is gone: the space starts anew, and what was in the side stays
  const bare = load({ ...v, tabs: [] }); sane(bare); assert.ok(bare.tabs.length); assert.deepEqual(bare.side!.ids, v.side!.ids);
});

test('a view from before the side: pictures and papers beside a chat go into it once, all else stays', () => {
  const s = S(), a = s.threads.filter((t) => t.space === 'hub')[0]!.id, p = (id: string) => ({ k: 'p', id }), row = (id: string, x: unknown, y: unknown) => ({ k: 's', id, dir: 'row', r: 0.5, a: x, b: y });
  const raw = (at: number) => ({ at, drawer: '', tabs: [{ id: 't1', tree: row('s1', p('p1'), row('s2', p('p2'), p('p3'))), focus: 'p2', zoom: 'p2' }, { id: 't2', tree: row('s3', p('p4'), p('p5')), focus: 'p4', zoom: '' }, { id: 't3', tree: p('p6'), focus: 'p6', zoom: '' }],
    panes: { p1: { id: 'p1', kind: 'agent', thread: a }, p2: { id: 'p2', kind: 'pics', thread: a }, p3: { id: 'p3', kind: 'term' }, p4: { id: 'p4', kind: 'doc', doc: 'd1' }, p5: { id: 'p5', kind: 'term' }, p6: { id: 'p6', kind: 'web', url: 'https://example.com/' } } });
  const v = mergeViews(s, { hub: raw(0) }).hub!; sane(v);
  assert.deepEqual(v.side, { ids: ['p2'], at: 'p2', open: true, chat: a });
  assert.deepEqual(v.tabs[0], { id: 't1', tree: row('s1', p('p1'), p('p3')), focus: 'p1', zoom: '' }, 'the chat and the terminal share the room as if the pictures had been closed');
  assert.deepEqual(v.tabs.slice(1).map((t) => ids(t)), [['p4', 'p5'], ['p6']], 'no chat in their tab: they stay');
  assert.equal(mergeViews(s, { hub: raw(1) }).hub!.side!.open, false, 'its tab was behind');
  // two of them: the last one in front; and a page beside a chat stays
  const two = raw(0) as any; two.tabs[0].tree = row('s1', row('s4', p('p1'), p('p6')), row('s2', p('p2'), p('p4'))); two.tabs.length = 1;
  const w = mergeViews(s, { hub: two }).hub!; sane(w); assert.deepEqual([ids(w.tabs[0]!), w.side!.ids, w.side!.at], [['p1', 'p6'], ['p2', 'p4'], 'p4']);
  // once: what has a side is left alone, also a paper that the owner put beside a chat later
  assert.deepEqual(mergeViews(s, JSON.parse(JSON.stringify({ hub: v }))).hub, v);
  const late = { ...raw(0), side: { ids: [], at: '', open: false } }; assert.deepEqual(ids(mergeViews(s, { hub: late }).hub!.tabs[0]!), ['p1', 'p2', 'p3']);
  const lone = raw(0) as any; lone.tabs.shift(); assert.deepEqual(mergeViews(s, { hub: lone }).hub!.side, { ids: [], at: '', open: false }, 'nothing to move: it has been looked at all the same');
});

test('a paper that stands in a tab of a saved space stays there and comes forward there', () => {
  const s = S(), v = fresh(s, 'hub'), tab = v.tabs[v.at]!, chat = tab.focus, thread = v.panes[chat]!.thread!, p = { id: nextId(v, 'p'), kind: 'doc' as const, doc: 'doc-one' }, doc = { kind: 'doc' as const, doc: 'doc-one' };
  splitAt(v, tab, chat, 'row', p); tab.focus = chat; sane(v);
  assert.equal(bring(v, thread, doc, false, true), p); assert.equal(v.side, undefined); assert.equal(tab.focus, chat, 'a chat asked: the owner stays where they type');
  tab.zoom = chat; bring(v, thread, doc, false, true); assert.equal(tab.zoom, ''); bring(v, thread, doc, true); assert.equal(tab.focus, p.id);
  const other = v.tabs.findIndex((t) => t !== tab); assert.ok(other >= 0); v.at = other; bring(v, thread, doc, false, true); assert.equal(v.at, other, 'behind in another tab: the tab in front stays'); bring(v, thread, doc, true); assert.equal(v.tabs[v.at], tab);
});

test('where the side lies: never over the chat, which keeps 480 px', () => {
  const leaf = (id: string): Tree => ({ k: 'p', id }), row = (r: number, a: Tree, b: Tree): Tree => ({ k: 's', id: 's', dir: 'row', r, a, b }), col = (a: Tree, b: Tree): Tree => ({ k: 's', id: 'c', dir: 'col', r: 0.5, a, b });
  assert.deepEqual(across(row(0.5, leaf('a'), leaf('b')), 'b', 1006), [506, 1006]); assert.deepEqual(across(col(leaf('a'), leaf('b')), 'b', 1006), [0, 1006]); assert.equal(across(leaf('a'), 'x', 9), null);
  // a terminal at the right of the chat: over it, up to the chat's edge at most
  const two = row(0.5, leaf('chat'), leaf('term')), a = sideLay(two, 'chat', 1414, 0), edge = across(two, 'chat', 1406, 4)![1];
  assert.equal(a.over, true); assert.equal(a.w, 1414 - edge); assert.equal(sideLay(two, 'chat', 1414, 5000).w, a.w); assert.equal(sideLay(two, 'chat', 1414, 400).w, 400); assert.equal(sideLay(two, 'chat', 1414, 10).w, SIDE_MIN);
  assert.equal(sideCovers(two, 'term', 1414, a.w), true); assert.equal(sideCovers(two, 'chat', 1414, a.w), false);
  const three = row(0.33, leaf('chat'), row(0.5, leaf('t1'), leaf('t2'))); assert.equal(sideCovers(three, 't1', 1800, 500), false); assert.equal(sideCovers(three, 't2', 1800, 500), true);
  // alone, over a terminal, or at the right of one: the tree gives the room
  for (const [t, part] of [[leaf('chat'), 1], [col(leaf('chat'), leaf('term')), 1], [row(0.4, leaf('term'), leaf('chat')), 0.6]] as const) {
    const l = sideLay(t, 'chat', 1414, 5000), [x, y] = across(t, 'chat', 1414 - l.w - 8)!; assert.equal(l.over, false); assert.ok(y - x >= 480 && y - x < 482, `${part}: the chat has ${y - x}`);
  }
  assert.equal(sideLay(leaf('chat'), 'chat', 1414, 0).w, 707); assert.equal(sideLay(leaf('term'), '', 1414, 5000).w, 1414 - 8 - 480);
  // no room for it
  assert.equal(sideLay(leaf('chat'), 'chat', 780, 0).w, 0); assert.equal(sideLay(row(0.8, leaf('chat'), leaf('term')), 'chat', 1414, 0).w, 0);
});

test('a terminal keeps which test machine it is of, and nothing that is none', () => {
  const s = S(), id = s.spaces[0]!.id, get = (test: unknown, kind = 'term') => mergeViews(s, { [id]: { tabs: [{ id: 't1', tree: { k: 'p', id: 'p1' }, focus: 'p1', zoom: '' }], at: 0, drawer: '', panes: { p1: { id: 'p1', kind, file: 'a', test } } } })[id]!.panes.p1?.test;
  assert.equal(get('t-0123abcd'), 't-0123abcd'); for (const bad of ['clean-linux', 't-0123abcd;x', 7, null]) assert.equal(get(bad), undefined); assert.equal(get('t-0123abcd', 'file'), undefined);
});
