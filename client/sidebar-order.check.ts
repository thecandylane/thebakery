import { liveRuns, ordered } from './sidebar-order.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { list } from './agent-list.ts';
import type { State, Status } from './types.ts';

const now = 10 * 86400000;
function sample() {
  const thread = (id: string, project: string, lead = '', status = 'idle') => ({
    id, title: id, project, lead, status, machine: project === 'mini' ? 'mini' : 'laptop', runtime: 'codex',
  });
  return {
    machines: [{ id: 'laptop' }, { id: 'mini', title: 'Mini' }],
    projects: ['port', 'mini', 'unused', 'scratch'].map(id => ({ id, machine: id === 'mini' ? id : 'laptop' })),
    sidebar: { home: { port: 'port', unused: 'unused', mini: 'port' }, touched: { old: now - 3 * 86400000, recent: now - 3 * 86400000 + 1 } },
    threads: [thread('lead', 'port'), thread('kid', 'mini', 'lead', 'needs'), thread('old', 'port'), thread('recent', 'port'), thread('other', 'scratch')],
    scope: {}, approvals: [{ thread: 'kid' }],
  } as unknown as State;
}
const see = (s: State, keys: string[] = []) => list(s, { by: 'machine', flipped: new Set(keys), now });
const rows = (s: State, keys?: string[]) => see(s, keys)[0]!.projects[0]!.rows!;
const names = (s: State, keys?: string[]) => rows(s, keys).map(r => 'id' in r ? r.id : r.key);

test('a child on another machine belongs only to its lead and opens on demand', () => {
  const s = sample();
  assert.equal(see(s)[1]!.n, 0);
  s.threads[1]!.status = 'idle';
  const fold = rows(s, ['kids:lead'])[1]!;
  assert.ok('rows' in fold && fold.rows.length === 1 && 'at' in fold.rows[0]! && fold.rows[0].at === 'Mini');
  assert.equal(see(s)[0]!.none?.n, 1);
  assert.equal(see(s)[0]!.other?.n, 1);
});
test('the machine that runs a lead\'s agents shows one line for that lead, and opening it shows those agents', () => {
  const s = sample();
  const mini = see(s)[1]!;
  assert.equal(mini.away?.length, 1);
  assert.equal(mini.away![0]!.label, '1 needs you · lead');
  assert.equal(mini.away![0]!.open, false);
  assert.equal(mini.away![0]!.rows.length, 0);
  const open = see(s, ['away:mini:lead'])[1]!.away![0]!;
  assert.equal(open.open, true);
  assert.ok(open.rows.some(r => 'id' in r && r.id === 'kid'));
  assert.equal(s.threads.filter(t => t.status === 'needs').length, 1, 'the top counts still count the chat once');
});
test('when the chat in front is a builder on another machine, the line under its lead is lit, not the line on that machine', () => {
  const s = sample();
  s.threads[1]!.status = 'idle';
  const view = (...keys: string[]) => ordered(s, s.sidebar!, { by: 'machine', flipped: new Set(keys), now, front: 'kid' },
    ([t]) => ({ id: t.id, cur: t.id === 'kid', title: t.title, st: t.status, below: false, asks: 0, age: '', at: '', runtime: t.runtime, subs: [] }), undefined);
  const kids = view().at(0)!.projects[0]!.rows![1]!;
  assert.ok('cur' in kids && kids.cur, 'the fold under the lead is lit');
  assert.equal(view().at(1)!.away![0]!.cur, false, 'the machine line is not a second light');
});
test('a workflow has one row until it ends, with no separate step chats', () => {
  const s = sample();
  s.threads[1]!.status = 'idle';
  s.flows = { runs: [{ id: 'flow', project: 'port', state: 'running', parts: [{ agent: 'recent' }] }] } as State['flows'];
  assert.deepEqual(names(s), ['lead', 'kids:lead', 'flow', 'early:p:port']);
  s.flows!.runs[0]!.state = 'needs';
  assert.deepEqual(names(s), ['lead', 'kids:lead', 'flow', 'early:p:port']);
  for (const state of ['done','stopped','failed'] as const) {
    s.flows!.runs[0]!.state = state;
    assert.deepEqual(names(s), ['lead', 'kids:lead', 'recent', 'early:p:port']);
  }
});
test('a project that is not on the list and has no chat is not drawn, but for the one open now; one on the list always is', () => {
  const s = sample();
  s.projects.push({ ...s.projects[3]!, id: 'left' });
  const drawn = (whole = false) => list(s, { by: 'machine', flipped: new Set(['n:laptop', 'other:laptop']), now, whole }).flatMap(p => [...p.projects, ...p.none?.projects ?? [], ...p.other?.projects ?? []].map(g => g.id));
  assert.deepEqual(drawn(), ['port', 'unused', 'scratch']);
  s.scope.project = 'left';
  assert.deepEqual(drawn(), ['port', 'unused', 'scratch', 'left']);
  assert.equal(see(s)[0]!.other?.n, 2);
  s.scope.project = 'all';
  assert.deepEqual(drawn(), ['port', 'unused', 'scratch']);
  s.threads.push({ ...s.threads[4]!, id: 'late', project: 'left' });
  assert.deepEqual(drawn(), ['port', 'unused', 'scratch', 'left']);
  assert.deepEqual(drawn(true), ['port', 'scratch', 'left'], 'a search goes through the projects with a chat, as before');
});
test('Earlier starts at three days since last touch', () => {
  const s = sample();
  s.threads[1]!.status = 'idle';
  assert.deepEqual(names(s), ['lead', 'kids:lead', 'recent', 'early:p:port']);
  const fold = rows(s, ['early:p:port']).at(-1)!;
  assert.ok('rows' in fold && 'id' in fold.rows[0]! && fold.rows[0].id === 'old');
});
test('a folded project and a folded machine carry the bell', () => {
  const s = sample(), copy = structuredClone(s);
  assert.equal(see(s, ['p:port'])[0]!.projects[0]!.st, 'needs');
  assert.equal(see(s, ['m:laptop'])[0]!.st, 'needs');
  assert.deepEqual(s, copy);
});
test('activity never reorders chats', () => {
  const s = sample(), before = names(s);
  s.threads[3]!.status = 'working';
  assert.deepEqual(names(s), before);
});
test('both sides of a cycle and a self lead stay visible', () => {
  const s = sample();
  s.threads[0]!.lead = 'kid';
  s.threads[3]!.lead = 'recent';
  assert.deepEqual(names(s), ['lead', 'kid', 'recent', 'early:p:port']);
});
test('fold words count the most urgent state inside alone, including nested children; idle is done', () => {
  const s = sample(), kid = s.threads[1]!;
  for (let i = 0; i < 11; i++) s.threads.push({ ...kid, id: 'sub' + i, status: 'idle', stopped: i < 4, lead: i === 0 ? 'kid' : 'lead' });
  const label = () => { const f = rows(s).find(r => r.st !== 'needs' && 'label' in r)!; assert.ok('label' in f); return [f.label, f.n]; };
  kid.status = 'idle';
  assert.deepEqual(label(), ['4 stopped', 12]);
  for (const t of s.threads) t.stopped = false;
  assert.deepEqual(label(), ['12 done', 12]);
});

test('the closed fold hiding the front chat is lit, independently of the bell; its project knows it is inside', () => {
  const s = sample();
  s.threads.push({ ...s.threads[1]!, id: 'front', status: 'idle' });
  const view = (...keys: string[]) => ordered(s, s.sidebar!, { by: 'machine', flipped: new Set(keys), now },
    ([t, below]) => ({ id: t.id, cur: t.id === 'front', title: t.title, st: t.status, below, asks: 0, age: '', at: '', runtime: t.runtime, subs: [] }), undefined)[0]!;
  const children = 'kids:lead', earlier = 'early:p:port';
  const kids = view().projects[0]!.rows![2]!;
  assert.ok('label' in kids && kids.cur && kids.label === '1 done' && kids.st === 'done');
  const open = view(children);
  assert.equal(open.hold, false);
  assert.deepEqual([open.projects[0]!.cur, open.projects[0]!.hold], [true, false]);
  const expanded = open.projects[0]!.rows![2]!;
  assert.ok('rows' in expanded && !expanded.cur);
  assert.ok(expanded.rows.some(r => 'id' in r && r.id === 'front' && r.cur));

  const check = (x: { cur?: boolean; hold?: boolean; st: string }) => assert.deepEqual([x.hold ?? x.cur, x.st], [true, 'needs']);
  check(view('p:port').projects[0]!);

  s.threads[1]!.status = 'idle';
  s.threads[4]!.status = 'needs';
  s.sidebar!.touched.lead = now - 4 * 86400000;
  for (const keys of [[], [children]]) {
    const past = view(...keys).projects[0]!.rows!.at(-1)!;
    assert.ok('label' in past && past.label === 'Earlier' && past.cur && past.st === 'done');
  }
  assert.equal(view(earlier, children, 'p:port').projects[0]!.hold, true);
  check(view(earlier, children, 'm:laptop'));
  delete s.sidebar!.home.port;
  check(view().other!);
  check(view('m:laptop'));
  assert.equal(view('other:laptop').other!.cur, false);
});

test('the chats of a run at work or waiting are behind its row; those of a run that ended are chats again', () => {
  const run = (id: string, state: string, agent: string) => ({ id, state, parts: [{ agent }, {}] });
  const { runs, steps } = liveRuns({ flows: { runs: [run('a', 'running', 'built'), run('b', 'needs', 'asked'), run('c', 'done', 'over'), run('d', 'stopped', 'gone')] } } as unknown as State);
  assert.deepEqual(runs.map((r) => r.id), ['a', 'b']);
  assert.deepEqual(['built', 'asked', 'over', 'gone'].map((id) => steps.has(id)), [true, true, false, false]);
});

// lead has seven helpers; h3 only waits and has a helper at work, h5 is done and has one that needs the owner
function crew() {
  const s = sample(), kid = s.threads[1]!, add = (id: string, status: string, lead = 'lead') => s.threads.push({ ...kid, id, title: id, status: status as Status, lead, project: 'port', machine: 'laptop' });
  s.threads = s.threads.filter(t => t.id === 'lead');
  add('h1', 'idle'); add('h2', 'working'); add('h3', 'idle'); add('h4', 'needs'); add('h5', 'done'); add('h6', 'done'); add('h7', 'working');
  add('g3', 'working', 'h3'); add('g3b', 'idle', 'h3'); add('g5', 'needs', 'h5'); add('g6', 'idle', 'h6');
  return s;
}
test('a helper that needs the owner or works stands by name under its lead, first those that need the owner; one that waits above such a helper stands there too', () => {
  const s = crew();
  assert.deepEqual(names(s), ['lead', 'h4', 'h5', 'g5', 'h2', 'h3', 'g3', 'kids:h3', 'h7', 'kids:lead']);
  assert.ok(rows(s).every(r => !('id' in r) || r.below === (r.id !== 'lead')));
});
test('only the rest is in the closed line; when no helper works or needs the owner all are, as one line', () => {
  const s = crew(), rest = rows(s, ['kids:lead']).at(-1)!;
  assert.ok('rows' in rest && rest.label === '3 done' && rest.n === 3);
  assert.deepEqual(rest.rows.map(r => 'id' in r ? r.id : r.key), ['h1', 'h6', 'kids:h6']);
  assert.equal(see(s)[0]!.projects[0]!.n, 12, 'each chat is counted once');
  for (const t of s.threads) t.status = 'idle';
  assert.deepEqual(names(s), ['lead', 'kids:lead']);
  const all = rows(s)[1]!;
  assert.ok('label' in all && all.label === '11 done' && all.n === 11 && !all.open);
});
test('Earlier never takes a chat that needs the owner, nor a lead whose helper, or helper of a helper, works or needs the owner', () => {
  const four = now - 4 * 86400000, only = (...keep: string[]) => { const s = crew(); s.threads = s.threads.filter(t => keep.includes(t.id)); s.sidebar!.touched = Object.fromEntries(s.threads.map(t => [t.id, four])); return s; };
  assert.deepEqual(names(only('lead', 'h4')), ['lead', 'h4']);
  assert.deepEqual(names(only('lead', 'h2')), ['lead', 'h2']);
  assert.deepEqual(names(only('lead', 'h5', 'g5')), ['lead', 'h5', 'g5']);
  assert.deepEqual(names(only('lead', 'h3', 'g3')), ['lead', 'h3', 'g3']);
  assert.deepEqual(names(only('lead', 'h1')), ['early:p:port'], 'one that only waits goes there as before');
  const own = only('lead');
  own.threads[0]!.status = 'needs';
  assert.deepEqual(names(own), ['lead']);
});
test('a folded project keeps the rows that need the owner on screen, and nothing else', () => {
  const s = crew(), folded = (front = '') => list(s, { by: 'machine', flipped: new Set(['p:port']), now, front })[0]!.projects[0]!;
  s.threads.find(t => t.id === 'h4')!.subs = [{ id: 'sub', title: 'sub', at: now }] as unknown as State['threads'][number]['subs'];
  s.flows = { runs: [{ id: 'asks', project: 'port', state: 'needs', parts: [] }, { id: 'runs', project: 'port', state: 'running', parts: [] }] } as unknown as State['flows'];
  const g = folded();
  assert.deepEqual([g.open, g.n, g.st], [false, 14, 'needs']);
  assert.deepEqual(g.rows!.map(r => 'id' in r ? [r.id, r.subs.length] : r.key), [['h4', 0], ['g5', 0], ['asks', 0]]);
  assert.deepEqual([folded('h4').cur, folded('h4').hold], [true, false], 'the chat in front is on screen: the project line does not stand for it');
  assert.deepEqual([folded('h2').cur, folded('h2').hold], [true, true]);
  for (const t of s.threads) if (t.status === 'needs') t.status = 'working';
  s.flows!.runs.shift();
  assert.deepEqual(folded().rows, []);
});
test('the rail shows every chat, with no closed line', () => {
  const s = crew();
  assert.deepEqual(list(s, { by: 'machine', flipped: new Set(), now, whole: true })[0]!.projects[0]!.rows!.map(r => 'id' in r ? r.id : r.key),
    ['lead', 'h1', 'h2', 'h3', 'g3', 'g3b', 'h4', 'h5', 'g5', 'h6', 'g6', 'h7']);
});
