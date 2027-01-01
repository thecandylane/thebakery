// node --test desk/engine/done.check.ts: a helper that is done takes with it what it used, and never a folder that may still hold something or that somebody else uses.
// Repositories, folders and programs are its own, in a home folder of its own. The last test looks at real processes; ps does not run inside a fence, so run it outside one.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { bindBook, facts } from './server/book.ts';
import { askOwner, bindAsks, dropAsk } from './server/cards.ts';
import { commandOf, lineOf, resultOf, setCommand } from './server/check.ts';
import { began, bindDone, CHECKING, DONE, done, goes, KEEP, promised, QUIET, tick, TREE, turnEnded } from './server/done.ts';
import { real, scratchOf } from './server/fence.ts';
import { HELPER, helperEnded } from './server/helpers.ts';
import { putAway } from './server/launch.ts';
import { sweep as realSweep } from './server/sweep.ts';
import { bindTells, close, CLOSED, forget, heldOf, markClosed } from './server/tell.ts';
import { projectAt, start, type ToolsPaseo } from './server/tools.ts';

const top = real(mkdtempSync(join(tmpdir(), 'done-check-'))); process.env.HOME = top;   // scratchOf goes by the home folder: never the real one
assert.ok(scratchOf('/x').startsWith(top + '/'));
after(() => rmSync(top, { recursive: true, force: true }));
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

let count = 0;
function shop(o: { tree?: boolean; keep?: boolean; deps?: object } = {}) {
  const dir = join(top, 's' + ++count), home = join(dir, 'engine'), repo = join(dir, 'shop'), tree = join(dir, 'tree'); mkdirSync(home, { recursive: true }); mkdirSync(repo);
  const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git(repo, 'init', '-q', '-b', 'main'); writeFileSync(join(repo, 'a'), '1'); writeFileSync(join(repo, '.gitignore'), 'packages\n'); git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'x'); git(repo, 'worktree', 'add', '-q', '-b', 'work', tree);
  writeFileSync(join(tree, 'b'), '2'); git(tree, 'add', '.'); git(tree, 'commit', '-qm', 'its work'); mkdirSync(join(tree, 'packages')); writeFileSync(join(tree, 'packages', 'x'), '');   // what git ignores does not keep it
  const own = o.tree !== false, chat = (id: string, cwd: string, parentAgentId: string | null, metadata: Record<string, any> = {}): any => ({ id, cwd, title: id, provider: 'toy', parentAgentId, status: 'idle', workspaceId: cwd === tree ? 'w-tree' : 'w-main', metadata, archivedAt: null, activeTurn: null, log: [], queue: [] });
  const lead = chat('lead', repo, null), kid = chat('kid', own ? tree : repo, 'lead', { [HELPER]: 'lead', ...(own ? { [TREE]: { id: 'w-tree', path: tree } } : {}), ...(o.keep ? { [KEEP]: true } : {}) });
  const agents = [lead, kid], terminals: any[] = [], spaces = [{ id: 'w-main', workspaceDirectory: repo }, { id: 'w-tree', workspaceDirectory: tree }], swept: { id: string; open: boolean }[] = [], paths: string[] = [];
  const work: any[] = [], on = { left: 0, works: false as boolean | null, list: true };
  const paseo = {
    agents: { list: async () => { if (!on.list) throw new Error('away'); return { entries: agents.filter((a) => !a.archivedAt).map((agent) => ({ agent })) }; },
      ref: (id: string) => { const a = () => agents.find((x) => x.id === id); return { refresh: async () => { if (!a()) throw new Error('Agent not found: ' + id); }, current: () => a() ?? null, queue: { list: async () => ({ items: a()!.queue }) }, timeline: { refetch: async () => ({ entries: a()!.log }) }, send: async () => {}, backgroundWork: { list: async () => ({ items: [...work] }), stop: async (x: any) => { work.splice(work.indexOf(x), 1); return { error: null }; } },
        setMetadata: async (p: object) => { a()!.metadata = { ...a()!.metadata, ...p }; }, archive: async () => { a()!.archivedAt = 'now'; goes(home, a(), () => paseo, 0); forget(id); } }; }, create: async () => ({ id: '' }) },
    terminals: { list: async () => ({ entries: terminals }) },
    // Without a look of its own, so what stays here stays because of done.ts.
    workspaces: { list: async () => ({ entries: spaces }), create: async () => ({ id: 'w-tree', directory: tree }), archive: async (id: string) => { const at = spaces.findIndex((w) => w.id === id), path = spaces[at]!.workspaceDirectory; paths.push(path); spaces.splice(at, 1); if (path === repo) rmSync(repo, { recursive: true }); else git(repo, 'worktree', 'remove', '--force', '--force', path); return { error: null }; } },
    providers: { listModes: async () => [{ id: 'default' }] },
  } as unknown as ToolsPaseo;
  const deps = { engine: () => 1, sweep: async (id: string, _r: string[], _e: number, _w?: number, open = false) => { swept.push({ id, open }); const n = on.left; on.left = 0; return n; }, worksIn: async () => on.works, fence: async () => ({ wrap: ['/usr/bin/env', 'BK_FENCED=1'], env: {} }), ...o.deps };
  bindTells(home); bindDone(home, deps); bindAsks(home);
  const scratch = (root: string) => { const s = scratchOf(root); for (const d of ['t/x', 'c/npm', 'c/codex', 'bin']) mkdirSync(join(s, d), { recursive: true }); writeFileSync(join(s, 't/x/big'), Buffer.alloc(3 << 20, 1)); writeFileSync(join(s, 'c/codex/db'), 'chats'); writeFileSync(join(s, 'bin/heavy'), ''); return s; };
  const s = { home, repo, tree, git, lead, kid, agents, terminals, spaces, swept, paths, on, work, paseo, deps, temp: scratch(tree), leads: scratch(repo),
    say: (text = 'Built it') => { kid.activeTurn = { turnId: 't1' }; return done(paseo, kid, { text }, false); },
    end: async (kind = 'completed', turnId = 't1') => { kid.activeTurn = null; const event = { agent: kid, turnId, outcome: kind === 'failed' ? { kind, error: { message: 'Oops' } } : { kind } } as any; await turnEnded(home, paseo, event, () => helperEnded(home, paseo, event)); },
    archive: async () => { await paseo.agents.ref('kid').archive!(); for (let i = 0; i < 1500 && promised('kid')?.gone; i++) await nap(10);   /* a real sweep alone waits five seconds */ assert.equal(promised('kid'), undefined, 'the cleanup came to its end'); },
    told: () => heldOf('lead').map((h) => h.text.split('\n').slice(1).join('\n')),
    left: () => existsSync(join(tree, 'b')) };
  return s;
}

test('done: the lead hears it with one line on what went; the tree and the temp folder go with the chat, the branch stays', async () => {
  const s = shop(), commit = s.git(s.tree, 'rev-parse', 'HEAD'); s.on.left = 1; s.work.push({ id: 'a', canStop: true }, { id: 'b' });
  assert.match(await s.say(), /when this turn ends/); assert.deepEqual(s.told(), [], 'not before the turn has ended'); assert.equal(s.swept.length, 0);
  await s.end();
  assert.match(s.told()[0]!, /^Done\.\nBuilt it\nStopped 2 programs, freed 3 MB\. Its work tree goes once its notes are saved; branch work stays\.$/); assert.equal(s.told().length, 1);
  assert.deepEqual(s.swept, [{ id: 'kid', open: true }], 'its own program goes on for the notes'); assert.equal(s.kid.metadata[CLOSED], 'lead'); assert.ok(s.left(), 'its notes are written in there'); assert.deepEqual(s.work, [{ id: 'b' }]);
  await s.archive();
  assert.ok(!existsSync(s.tree)); assert.ok(!existsSync(s.temp)); assert.equal(s.git(s.repo, 'rev-parse', 'work'), commit); assert.deepEqual(s.swept.at(-1), { id: 'kid', open: false });
  assert.ok(existsSync(join(s.leads, 't/x/big')), 'the lead\'s stays'); assert.equal(s.told().length, 1, 'nothing more to tell'); assert.ok(existsSync(join(s.repo, 'a')));
});
test('the book has its whole life, in order, each with its project', async () => {
  const s = shop(), start = s.git(s.tree, 'rev-parse', 'HEAD'); bindBook(s.home); s.kid.createdAt = new Date().toISOString();
  began(s.lead); began(s.kid); began(s.kid); for (let i = 0; i < 300 && !facts().length; i++) await nap(10); await nap(50);
  await s.end('failed', 't0'); writeFileSync(join(s.tree, 'c'), ''); s.git(s.tree, 'add', '.'); s.git(s.tree, 'commit', '-qm', 'more'); const commit = s.git(s.tree, 'rev-parse', 'HEAD');
  s.on.left = 1; await s.say('\n  Built it\nand more, not for the book'); await s.end(); await s.archive();
  const all = facts(), of = (k: string) => all.find((f) => f.k === k)!; assert.deepEqual(all.map((f) => f.k), ['began', 'turn', 'turn', 'done', 'cleaned', 'archived', 'cleaned']);
  assert.ok(all.every((f) => f.id === 'kid' && f.title === 'kid' && f.project === all[0]!.project && f.project)); assert.deepEqual([of('began').commit, of('began').branch, of('began').lead, of('began').tree], [start, 'work', 'lead', s.tree]);
  assert.deepEqual([all[1]!.how, all[1]!.why, all[2]!.how], ['failed', 'error', 'ended']); assert.deepEqual([of('done').said, of('done').commit, of('done').branch, of('done').open], ['Built it', commit, 'work', 0]);
  assert.deepEqual([all[4]!.programs, all[4]!.mb, all[4]!.how, all[5]!.how, all[6]!.how], [1, 3, 'tree goes with the chat', 'done', 'tree removed']); bindBook('');
});
test('a step of a workflow ends the same way: what it left running stops, its folder and temp folder stay, nobody is told', async () => {
  const s = shop({ tree: false }); bindBook(s.home); s.kid.metadata = {}; s.kid.parentAgentId = null; s.kid.labels = { 'bakery.run': 'r1' }; s.on.left = 2; began(s.kid); await nap(300); await s.end(); assert.equal(s.swept.length, 0, 'not while its run may go on');
  await s.archive(); assert.deepEqual(s.swept, [{ id: 'kid', open: false }]); assert.ok(existsSync(join(s.repo, 'a'))); assert.ok(existsSync(join(s.leads, 't/x/big'))); assert.deepEqual([s.told(), heldOf('')], [[], []]);
  assert.deepEqual(facts().map((f) => f.k), ['began', 'turn', 'archived', 'cleaned']); s.lead.archivedAt = null; bindBook('');
});
test('the owner\'s own chat is no such: nothing of it stops when it goes to the archive', () => { const s = shop(); s.on.left = 1; goes(s.home, s.lead, () => s.paseo, 0); assert.equal(promised('lead'), undefined); });
// ---- the check command of its project
const cutHeavy = (dir: string) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'heavy'), '#!/bin/sh\nshift\necho "$BK_FENCED" > "$OLDPWD_LOG"\nexec "$@"\n'); chmodSync(join(dir, 'heavy'), 0o755); return dir; };
function checked(command: string, fence?: () => Promise<any>) {
  const bin = cutHeavy(join(top, 'bin')), log = join(top, 'log' + count), s = shop({ deps: { fence: fence ?? (async () => ({ wrap: ['/usr/bin/env', 'BK_FENCED=1'], env: { PATH: bin + ':' + process.env.PATH, OLDPWD_LOG: log } })) } }), sent: string[] = [];
  const ref = s.paseo.agents.ref; s.paseo.agents.ref = (id: string) => ({ ...ref(id), send: async (t: string) => { sent.push(t); } }) as any;
  bindBook(s.home); setCommand(s.home, projectAt(s.repo, s.home), command); return { ...s, sent, log };
}
test('its check runs in its fence, in its work tree, before the lead hears it', async () => {
  const s = checked('test -f b && test "$BK_FENCED" = 1 && echo "ℹ pass 12"; echo "ℹ skipped 2"'); await s.say(); await s.end();
  assert.match(s.told()[0]!, /^Done\.\nBuilt it\nIts check passed at [0-9a-f]{9}: 12 passed, 2 skipped, so not run\. .*Its work tree goes/); assert.equal(readFileSync(s.log, 'utf8'), '1\n', 'heavy ran it, inside'); assert.equal(s.sent.length, 0);
  const f = facts().find((x) => x.k === 'checked')!; assert.deepEqual([f.how, f.passed, f.skipped, f.commit], ['passed', 12, 2, s.git(s.tree, 'rev-parse', 'HEAD')]); assert.equal(s.kid.metadata[CHECKING], null); bindBook('');
});
test('red goes back to it once, and its lead hears nothing; red again goes to the lead, and all of it stays', async () => {
  const s = checked('echo "✖ the door is shut (3.2ms)"; echo "ℹ fail 1"; exit 1'); await s.say(); await s.end();
  assert.deepEqual(s.told(), []); assert.equal(s.sent.length, 1); assert.match(s.sent[0]!, /^From The Bakery .*\nIts check failed at \w{9}: 1 failed\. Failed: the door is shut\.\n.*call bakery_done again/); assert.equal(s.swept.length, 0, 'nothing was cleaned up'); assert.equal(s.kid.metadata[DONE], undefined);
  s.kid.activeTurn = { turnId: 't2' }; await done(s.paseo, s.kid, { text: 'Mended' }, false); await s.end('completed', 't2');
  assert.equal(s.sent.length, 1); assert.match(s.told()[0]!, /^Done\.\nMended\nIts check failed at .*Failed: the door is shut\. .*So its chat and work tree stay/); assert.equal(s.kid.metadata[CLOSED], undefined); assert.ok(s.left()); assert.equal(s.told().length, 1); bindBook('');
});
test('mended after that, it is done like any other', async () => {
  const s = checked('test -f mended'); await s.say(); await s.end(); assert.deepEqual(s.told(), []); writeFileSync(join(s.tree, 'mended'), ''); s.git(s.tree, 'add', '.'); s.git(s.tree, 'commit', '-qm', 'y');
  s.kid.activeTurn = { turnId: 't2' }; await done(s.paseo, s.kid, { text: 'Mended' }, false); await s.end('completed', 't2'); assert.match(s.told()[0]!, /Its check passed at/); assert.equal(s.kid.metadata[CLOSED], 'lead'); bindBook('');
});
test('a check that cannot run in its fence is named, never passed and never run outside', async () => {
  const mark = join(top, 'ran'); for (const [fence, why] of [[async () => null, /this space is open/], [async () => { throw new Error('Not started: ssh door open'); }, /ssh door open/]] as [() => Promise<any>, RegExp][]) {
    const s = checked(`touch '${mark}'`, fence); await s.say(); await s.end(); assert.match(s.told()[0]!, /Its check was not run: /); assert.match(s.told()[0]!, why); assert.ok(!existsSync(mark)); assert.equal(s.kid.metadata[CLOSED], 'lead'); bindBook('');
  }
  const late = checked(`touch '${mark}'`); await late.say(); writeFileSync(join(late.tree, 'late'), ''); await late.end(); assert.match(late.told()[0]!, /Its check was not run: 1 file is not committed \(late\)/); assert.ok(!existsSync(mark)); bindBook('');
});
test('stopped by hand or written to while its check runs', async () => {
  const s = checked('sleep 1'); await s.say(); const ends = s.end(); await nap(500); assert.equal(s.kid.metadata[CHECKING], true); s.kid.activeTurn = { turnId: 't2' }; await ends;
  assert.match(s.told()[0]!, /Its check passed.*Something still waits for it, so nothing was cleaned up/); assert.equal(s.kid.metadata[CLOSED], undefined); bindBook('');
});
test('what a check printed: the exit code decides, counts and names come from what is known, a key does not', () => {
  const of = (code: number | null, out: string) => { const r = resultOf(code, out); return [r.how, r.failed, r.passed, r.skipped, r.names]; };
  assert.deepEqual(of(1, '✖ one (2ms)\nℹ tests 3\nℹ pass 1\nℹ fail 1\nℹ skipped 1\n✖ failing tests:\n✖ one (2ms)'), ['failed', 1, 1, 1, ['one']]); assert.deepEqual(of(1, 'not ok 2 - two\n# pass 4\n# fail 1\n# skipped 0'), ['failed', 1, 4, 0, ['two']]);
  assert.deepEqual(of(1, '(fail) three [0.5ms]\n 5 pass\n 1 skip\n 1 fail'), ['failed', 1, 5, 1, ['three']]); assert.deepEqual(of(1, 'FAILED a.py::t - x\n==== 1 failed, 7 passed, 2 skipped in 0.1s ===='), ['failed', 1, 7, 2, ['a.py::t - x']]);
  assert.deepEqual(of(0, 'built'), ['passed', undefined, undefined, undefined, []]); assert.equal(of(127, '')[0], 'not run'); assert.match(lineOf(resultOf(124, ''), ''), /longer than 30 minutes/); assert.match(lineOf(resultOf(null, ''), ''), /by a signal/);
  assert.equal(resultOf(71, 'sandbox-exec: sandbox_apply: Operation not permitted').how, 'not run'); assert.ok(!resultOf(1, '✖ uses ghp_' + 'a'.repeat(36)).tail.includes('ghp_'));
});
test('one command a project, none by default, the owner alone reads the file', () => {
  const home = join(top, 'c'); assert.equal(commandOf(home, '/a'), ''); setCommand(home, '/a', ' npm test '); assert.equal(commandOf(home, '/a'), 'npm test'); assert.equal(commandOf(home, '/b'), ''); assert.equal(commandOf(home, 'constructor'), '');
  assert.equal(statSync(join(home, 'bakery-fence', 'checks.json')).mode & 0o777, 0o600); setCommand(home, '/a', ''); assert.equal(commandOf(home, '/a'), '');
});
test('only a helper may say it, not with files that are not committed, not with helpers of its own', async () => {
  const s = shop(); await assert.rejects(() => done(s.paseo, s.lead, { text: 'x' }, false), /Only a helper/); await assert.rejects(() => done(s.paseo, s.kid, {}, false), /A report/);
  for (let i = 10; i < 22; i++) writeFileSync(join(s.tree, 'new' + i), ''); writeFileSync(join(s.tree, 'b'), 'changed');
  await assert.rejects(() => s.say(), (e: Error) => /^Not done yet: 13 files are not committed \(/.test(e.message) && e.message.match(/new\d\d|\bb\b/g)!.length === 10 && / and more\)/.test(e.message));
  s.git(s.tree, 'add', '.'); s.git(s.tree, 'commit', '-qm', 'y'); const sub = { ...s.kid, id: 'sub', parentAgentId: 'kid', metadata: {} }; s.agents.push(sub);
  await assert.rejects(() => s.say(), /open helpers of your own/); sub.archivedAt = 'now'; await s.say(); await s.end(); assert.match(s.told()[0]!, /^Done\./);
});
test('a turn that ends without it is no end of the job, nor is one the owner stopped', async () => {
  const s = shop(); s.kid.log = [{ turnId: 't1', item: { type: 'assistant_message', text: 'Taking pictures' } }]; await s.end();
  assert.deepEqual(s.told(), ['Its turn ended. It has not said it is done.\nTaking pictures']); assert.equal(s.kid.metadata[CLOSED], undefined); assert.equal(s.swept.length, 0);
  s.kid.activeTurn = { turnId: 't2' }; await done(s.paseo, s.kid, { text: 'x' }, false); await s.end('canceled', 't2'); assert.match(s.told()[1]!, /^Stopped\./); assert.equal(s.kid.metadata[CLOSED], undefined); assert.equal(promised('kid')!.said, undefined);
  s.kid.activeTurn = { turnId: 't3' }; await done(s.paseo, s.kid, { text: 'x' }, false); s.kid.queue = [{ state: 'queued' }]; await s.end('completed', 't3');
  assert.match(s.told()[2]!, /^Done\.\nx\nSomething still waits for it, so nothing was cleaned up\.$/); assert.equal(s.kid.metadata[CLOSED], undefined); assert.ok(existsSync(join(s.temp, 't/x/big')));
});

// ---- never removed. Each is set up after the helper said it is done, so only the last look can see it.
type Shop = ReturnType<typeof shop>;
const never: [string, RegExp, (s: Shop) => void][] = [
  ['a file git does not know', /1 file is not committed \(new\)/, (s) => writeFileSync(join(s.tree, 'new'), '')],
  ['a changed file', /1 file is not committed \(b\)/, (s) => writeFileSync(join(s.tree, 'b'), 'changed')],
  ['a changed file git was told not to look at', /told not to compare/, (s) => { s.git(s.tree, 'update-index', '--assume-unchanged', 'b'); writeFileSync(join(s.tree, 'b'), 'changed'); }],
  ['a commit no branch holds', /no branch holds its commit/, (s) => { s.git(s.tree, 'checkout', '-q', '--detach'); s.git(s.tree, 'commit', '-q', '--allow-empty', '-m', 'loose'); }],
  ['a tree Paseo made for something else', /not the one that was made for this helper/, (s) => { s.spaces[1]!.id = 'w-other'; }],
  ['another chat below it', /another chat uses it/, (s) => { s.agents.push({ ...s.lead, id: 'x', cwd: join(s.tree, 'packages'), workspaceId: 'w-x' }); }],
  ['another chat of that space', /another chat uses it/, (s) => { s.agents.push({ ...s.lead, id: 'x', workspaceId: 'w-tree' }); }],
  ['a terminal in it', /a terminal is open in it/, (s) => { s.terminals.push({ id: 'x', cwd: join(s.tree, 'packages') }); }],
  ['a program of anybody in it', /a program still works in it/, (s) => { s.on.works = true; }],
  ['nobody can say what works in it', /nobody could say who uses it/, (s) => { s.on.works = null; }],
  ['nobody can say which chats there are', /nobody could say who uses it/, (s) => { s.on.list = false; }],
  ['another work tree in it', /another work tree lies in it/, (s) => { s.git(s.repo, 'worktree', 'add', '-q', '-b', 'inner', join(s.tree, 'packages', 'inner')); }],
  ['a link in its path', /its path leads elsewhere/, (s) => { renameSync(s.tree, s.tree + '-moved'); symlinkSync(s.tree + '-moved', s.tree); }],
  ['a link above it', /its path leads elsewhere/, (s) => { const via = join(s.home, 'via'); symlinkSync(join(s.tree, '..'), via); s.kid.metadata[TREE] = { id: 'w-tree', path: join(via, 'tree') }; s.spaces[1]!.workspaceDirectory = join(via, 'tree'); }],
  ['the project\'s own folder', /no work tree of its own/, (s) => { s.kid.metadata[TREE] = { id: 'w-main', path: s.repo }; s.kid.cwd = s.repo; s.lead.cwd = '/'; s.lead.workspaceId = 'w'; }],
];
for (const [name, why, make] of never) test('it stays: ' + name, async () => {
  const s = shop(); await s.say(); await s.end(); assert.equal(s.kid.metadata[CLOSED], 'lead'); make(s); await s.archive();
  assert.deepEqual(s.paths, []); assert.ok(s.left()); assert.ok(existsSync(join(s.repo, 'a')));
  assert.equal(s.told().length, 2); assert.match(s.told()[1]!, why); assert.match(s.told()[1]!, /^Its work tree stays: /);
});
test('known at the end of the turn, it is in the report, and is not told twice', async () => {
  const s = shop(); await s.say(); s.agents.push({ ...s.lead, id: 'x', workspaceId: 'w-tree' }); await s.end();
  assert.match(s.told()[0]!, /Its work tree stays: another chat uses it\. It is .*tree\.$/); assert.ok(existsSync(join(s.temp, 't/x/big')), 'nor is the temp folder of two chats emptied');
  await s.archive(); assert.ok(s.left()); assert.equal(s.told().length, 1); assert.ok(existsSync(join(s.temp, 't/x/big')));
});
test('a helper in its lead\'s folder: its programs stop, the folder and the temp folder they share stay', async () => {
  const s = shop({ tree: false }); s.on.left = 1; await s.say(); await s.end(); assert.match(s.told()[0]!, /^Done\.\nBuilt it\nStopped 1 program\.$/); await s.archive();
  assert.ok(existsSync(join(s.repo, 'a'))); assert.ok(existsSync(join(s.leads, 't/x/big'))); assert.ok(existsSync(join(s.temp, 't/x/big'))); assert.deepEqual(s.paths, []);
});
test('one that another took over, one put in the archive by hand, and one taken out of it again: the tree stays', async () => {
  let s = shop(); await putAway(s.paseo, 'kid', 'lead'); await s.archive(); assert.ok(s.left()); assert.ok(existsSync(s.temp));
  s = shop(); await s.archive(); assert.ok(s.left(), 'nobody closed it'); assert.ok(existsSync(join(s.temp, 't/x/big'))); assert.equal(s.swept.length, 1);
  s = shop(); await markClosed(s.paseo, 'kid', 'lead'); goes(s.home, { ...s.kid, archivedAt: 'now' }, () => s.paseo, 0); await nap(100); assert.ok(s.left()); assert.equal(s.swept.length, 0); assert.equal(promised('kid')!.gone, undefined);
});
test('keep: programs and temp folder go, the chat, its tree and what its program keeps of the chat stay', async () => {
  const s = shop({ keep: true }); mkdirSync(join(s.temp, 'c/go/mod'), { recursive: true }); writeFileSync(join(s.temp, 'c/go/mod/x'), ''); chmodSync(join(s.temp, 'c/go/mod'), 0o500); const out = join(s.home, 'out'); mkdirSync(out); writeFileSync(join(out, 'x'), ''); symlinkSync(out, join(s.temp, 't/link'));
  await s.say(); await s.end(); assert.match(s.told()[0]!, /freed 3 MB\. Its chat and work tree stay, as you asked\. Close it once you have taken over its work\.$/i);
  assert.equal(s.kid.metadata[CLOSED], undefined); assert.ok(s.left()); assert.deepEqual(readdirSync(join(s.temp, 't')), []); assert.deepEqual(readdirSync(join(s.temp, 'c')), ['codex']); assert.ok(existsSync(join(s.temp, 'c/codex/db'))); assert.ok(existsSync(join(s.temp, 'bin/heavy')));
  assert.ok(existsSync(join(out, 'x')), 'a link goes, not what it leads to');
  await s.archive(); assert.ok(!existsSync(s.tree), 'the timer put it away: nobody came back for it'); assert.ok(!existsSync(s.temp)); assert.match(s.git(s.repo, 'branch', '--list', 'work'), /work/);
  const d = shop({ keep: true }); await d.say(); await d.end(); writeFileSync(join(d.tree, 'new'), ''); await d.archive(); assert.ok(d.left()); assert.match(d.told().at(-1)!, /Its work tree stays: 1 file is not committed \(new\)/);
});
test('a temp folder that is a link stays as it is', async () => {
  const s = shop(), away = s.temp + '-away'; renameSync(s.temp, away); symlinkSync(away, s.temp); await s.say(); await s.end(); await s.archive(); assert.ok(existsSync(join(away, 't/x/big')));
});
test('close goes the same way, and says so', async () => {
  const s = shop(); s.on.left = 1; const said = await close(s.home, s.paseo, s.lead, 'kid'); assert.match(said, /^It goes to the archive once its notes are saved\. Stopped 1 program, freed 3 MB\. Its work tree goes once its notes are saved; branch work stays\.\nChat: kid$/);
  await s.archive(); assert.ok(!existsSync(s.tree)); assert.ok(!existsSync(s.temp)); assert.deepEqual(s.told(), []);
  const d = shop(); writeFileSync(join(d.tree, 'new'), ''); assert.match(await close(d.home, d.paseo, d.lead, 'kid'), /Its work tree stays: 1 file is not committed \(new\)/); await d.archive(); assert.ok(d.left());
});

test('a crash loses no promise: before the turn ended, between report and cleanup, and after the archive; one report each time', async () => {
  let s = shop(); await s.say(); s.kid.status = 'running'; await tick(s.home, s.paseo); assert.deepEqual(s.told(), [], 'still in that turn');
  s.kid.activeTurn = null; await nap(5); bindDone(s.home, s.deps); await tick(s.home, s.paseo, true); assert.match(s.told()[0]!, /^Done\.\nBuilt it/); assert.equal(s.kid.metadata[CLOSED], 'lead'); s.kid.status = 'idle'; await s.archive(); assert.ok(!existsSync(s.tree)); assert.equal(s.told().length, 1);
  // the report is out, the mark is not on it
  s = shop(); await s.say(); const book = readFileSync(join(s.home, 'bakery-fence/done.json'), 'utf8'); await s.end(); delete s.kid.metadata[CLOSED]; writeFileSync(join(s.home, 'bakery-fence/done.json'), book);
  bindTells(s.home); bindDone(s.home, s.deps); await tick(s.home, s.paseo, true); assert.equal(s.told().length, 1); assert.equal(s.kid.metadata[CLOSED], 'lead'); assert.ok(s.kid.metadata[DONE]);
  // the engine ended between the archive and its hook, and again after the hook
  s.kid.archivedAt = 'now'; bindDone(s.home, s.deps); await tick(s.home, s.paseo, true); assert.ok(!existsSync(s.tree)); assert.ok(!existsSync(s.temp)); assert.equal(promised('kid'), undefined);
  s = shop(); await s.say(); await s.end(); s.kid.archivedAt = 'now'; goes(s.home, s.kid, () => undefined, 0); await nap(20); assert.ok(s.left()); bindDone(s.home, s.deps); await tick(s.home, s.paseo, true); assert.ok(!existsSync(s.tree));
});

test('what it made elsewhere is undone: at done, and in the archive when it never said it; behind the fence, with an end, and a failure is told', async () => {
  const undo = (s: Shop, command: string, open = false) => done(s.paseo, s.kid, { undo: command }, open);
  let s = shop(); const f = join(s.home, 'ran'); assert.match(await undo(s, `echo "$BK_FENCED $PWD $PASEO_AGENT_ID" >> ${f}`), /not done yet/); await undo(s, 'echo no such machine >&2; exit 3'); assert.ok(!existsSync(f), 'kept, not run');
  bindDone(s.home, s.deps); await s.say(); await s.end(); assert.equal(readFileSync(f, 'utf8'), `1 ${s.tree} kid\n`); assert.match(s.told()[0]!, /Not undone: echo no such machine >&2; exit 3 \(no such machine\)\./);
  await s.archive(); assert.equal(readFileSync(f, 'utf8').split('\n').length, 2, 'once');
  s = shop(); await undo(s, `touch ${join(s.home, 'ran')}`); await s.archive(); assert.ok(existsSync(join(s.home, 'ran')));
  s = shop({ deps: { limit: 300 } }); await undo(s, 'sleep 30 & sleep 30'); const at = Date.now(); await s.say(); await s.end(); assert.ok(Date.now() - at < 5000); assert.match(s.told()[0]!, /it took longer than 0\.3 seconds/);
  // a helper with a fence and no fence to be had: not at all, rather than without
  s = shop({ deps: { fence: async () => null } }); await undo(s, `touch ${join(s.home, 'ran')}`); await undo(s, `touch ${join(s.home, 'open')}`, true); await s.say(); await s.end(); assert.ok(!existsSync(join(s.home, 'ran'))); assert.ok(existsSync(join(s.home, 'open'))); assert.match(s.told()[0]!, /its fence is not there/);
});

test('a helper that never says it: after half an hour its programs stop, and nothing else goes; not while it waits, or something works', async () => {
  const now = { cpu: new Map<string, number>([['1 a', 5]]), heavy: false }, s = shop({ deps: { left: async () => now } }), look = (min = 31) => tick(s.home, s.paseo, false, Date.now() + min * 60_000);
  assert.equal(QUIET, 30 * 60_000); await s.end(); await look(29); await look(29); assert.equal(s.swept.length, 0);
  await look(); assert.equal(s.swept.length, 0, 'one look cannot tell whether it works'); now.cpu = new Map([['1 a', 20]]); await look(); assert.equal(s.swept.length, 0, 'it worked');
  now.cpu = new Map([['1 a', 20], ['2 b', 0]]); await look(); assert.equal(s.swept.length, 0, 'something new began'); now.heavy = true; await look(); assert.equal(s.swept.length, 0, 'in the queue of heavy'); now.heavy = false;
  s.kid.queue = [{ state: 'queued' }]; await look(); assert.equal(s.swept.length, 0, 'a message waits'); s.kid.queue = [];
  const asked = askOwner('kid', 'kid', 'Go on?', ['Yes'], true).catch(() => ''); await look(); assert.equal(s.swept.length, 0, 'it asks the owner'); dropAsk('kid'); await asked;
  bindDone(s.home, s.deps); await look(); await look(); assert.deepEqual(s.swept, [{ id: 'kid', open: true }], 'also over a new start of the plugin');
  assert.ok(s.left()); assert.ok(existsSync(join(s.temp, 't/x/big'))); assert.equal(s.kid.archivedAt, null); assert.equal(s.kid.metadata[CLOSED], undefined); await look(90); await look(90); assert.equal(s.swept.length, 1, 'once');
  await s.end('completed', 't9'); began(s.kid); await look(); await look(); assert.equal(s.swept.length, 1, 'it is in a turn again');
});
test('bakery_start writes down the tree it made and what the lead wants to keep, and tells the helper how to end', async () => {
  const s = shop(); let made: any; (s.paseo.agents as any).create = async (o: any) => { made = o; return { id: 'k2' }; };
  const go = (o: object) => start(s.home, s.paseo, s.lead, { text: 'go', machine: 'here', ...o }, { fenced: false, modes: [{ id: 'default' }] });
  await go({}); assert.equal(made.metadata[TREE], undefined, 'the lead\'s own folder is no tree of its'); assert.equal(made.metadata[KEEP], undefined); assert.match(made.prompt, /^go\n\n.*bakery_done/);
  await go({ tree: true, keep: true }); assert.deepEqual(made.metadata[TREE], { id: 'w-tree', path: s.tree }); assert.equal(made.metadata[KEEP], true);
});

test('for real: a program it left stops at done, its own and another chat\'s go on, and then its tree goes', { skip: process.platform !== 'darwin' || !!process.env.BAKERY_FENCE, timeout: 60_000 }, async () => {
  const { worksIn } = await import('./server/sweep.ts'), s = shop({ deps: { engine: () => process.pid, sweep: realSweep, worksIn } }), stay = 'setInterval(() => {}, 1000)';
  s.kid.id = 'kid'; const env = { ...process.env, PASEO_AGENT_ID: 'kid' }, pidIn = join(s.home, 'pid');
  // its own program, below the engine; and what a command of it left, which hangs below nothing any more
  const own = spawn(process.execPath, ['-e', stay], { cwd: s.tree, env, stdio: 'ignore' }), other = spawn(process.execPath, ['-e', stay], { cwd: s.repo, env: { ...env, PASEO_AGENT_ID: 'x' }, stdio: 'ignore', detached: true });
  execFileSync(process.execPath, ['-e', `const c = require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(stay)}], { stdio: 'ignore', detached: true }); c.unref(); require('node:fs').writeFileSync(${JSON.stringify(pidIn)}, String(c.pid))`], { cwd: s.tree, env });
  const left = Number(readFileSync(pidIn, 'utf8')), lives = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  try {
    await nap(500); assert.ok(lives(left)); await s.say(); await s.end(); assert.match(s.told()[0]!, /Stopped 1 program, /); assert.ok(!lives(left)); assert.equal(own.exitCode ?? own.signalCode, null, 'the chat goes on for its notes');
    await s.archive(); assert.equal(own.signalCode ?? own.exitCode === null, 'SIGTERM'); assert.equal(other.exitCode ?? other.signalCode, null); assert.ok(!existsSync(s.tree));
  } finally { own.kill('SIGKILL'); other.kill('SIGKILL'); if (lives(left)) process.kill(left, 'SIGKILL'); }
});
