// node --test desk/engine/holds.check.ts: which chat holds which test, server, browser and branch. The process tables are made up; the branches are real ones of a small repository.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { bindBook, wrote } from './server/book.ts';
import { real } from './server/fence.ts';
import { branchesOf, endHold, holdsOf, jobOf } from './server/holds.ts';
import { locksNow, locksOf } from './server/strays.ts';
import type { Sock } from './server/strays.ts';
import type { Proc } from './server/sweep.ts';

const PERL = '/usr/bin/perl /opt/bin/heavy', at = (min: number) => `Mon Dec 28 10:${String(min).padStart(2, '0')}:00 2026`, ms = (min: number) => Date.parse(at(min));
type Row = [pid: number, ppid: number, id: string, command: string, min?: number, group?: number, exe?: string];
// 10 the engine, 11 this plugin, 20 the program of chat a, 30 that of chat b.
const BASE: Row[] = [[10, 1, '', 'node engine'], [11, 10, '', 'node plugin'], [20, 10, 'a', 'claude', 0], [30, 10, 'b', 'claude', 0]];
function seen(rows: Row[], socks: [number, number][] = [], base = BASE) {
  const all = [...base, ...rows];
  return holdsOf(all.map(([pid, ppid, id, , min = 0]): Proc => ({ pid, ppid, born: at(min), ids: id ? [id] : [] })), new Map(all.map(([pid, , , command, , group]) => [pid, { group: group ?? pid, cpu: 0, command }])),
    { cwd: new Map(), exe: new Map(all.flatMap(([pid, , , , , , exe]) => (exe ? [[pid, exe] as [number, string]] : []))) }, socks.map(([pid, port]): Sock => ({ pid, at: `127.0.0.1:${port}`, to: '' })), [10, 11]);
}

test('a job is named by its runner or its script, never by the rest of its line', () => {
  const n = (s: string) => jobOf(`${PERL} ${s}`);
  assert.deepEqual(n('150 npm test'), { name: 'npm test', limit: 150 });
  assert.deepEqual(n('npm run check -- --key=abc'), { name: 'npm run check', limit: 1800 });
  assert.equal(n('60 sh desk/checks.sh /x/logs').name, 'checks.sh');
  assert.equal(n('60 env TOKEN=abc A=b node --test a/b.check.ts').name, 'b.check.ts');
  assert.equal(n('60 zsh -c curl_secret').name, 'zsh');
  assert.equal(n('60 npm SECRET').name, 'npm');
});

test('one test runs and the others wait, each for its chat, in the order they came', () => {
  const s = seen([
    [40, 20, '', 'zsh -c x', 1], [41, 40, '', `${PERL} 600 npm test`, 2], [42, 41, 'a', 'npm test', 8], [43, 41, '', `${PERL} 600 npm test`, 8], [44, 42, '', `${PERL} 60 node x.ts`, 9],
    [50, 30, '', `${PERL} 60 make all`, 5],
    [60, 1, '', `${PERL} 60 sh a.sh`, 4],   // nobody above it and nothing below it: whose it is cannot be said
  ]);
  assert.deepEqual(s.tests.map((t) => [t.chat, t.name, t.runs, t.since]), [['a', 'npm test', true, ms(8)], ['', 'a.sh', false, ms(4)], ['b', 'make all', false, ms(5)]]);
  assert.equal(seen([[41, 1, '', `${PERL} npm test`, 2], [42, 41, 'b', 'npm test', 3]]).tests[0]!.chat, 'b', 'by what runs below it');
});

test('a job stands in the line of the lock it has open', async () => {
  const all: Proc[] = [[40, 'a'], [50, 'b'], [60, 'c']].map(([pid, id]) => ({ pid: Number(pid), ppid: 1, born: at(5), ids: [String(id)] })), more = new Map(all.map((p) => [p.pid, { group: p.pid, cpu: 0, command: `${PERL} npm test` }]));
  const locks = locksOf('p40\nf3\nn/tmp/bk-heavy.lock\np50\nf3\nn/tmp/bk-heavy-3.lock\n'), s = holdsOf(all, more, { cwd: new Map(), exe: new Map() }, [], [10, 11], locks);
  assert.deepEqual(s.tests.map((t) => [t.chat, t.line]), [['a', 'bk-heavy.lock'], ['b', 'bk-heavy-3.lock'], ['c', '']]);
  // the real one, of this process: a file it opened itself
  if (process.platform === 'darwin') { const dir = real(mkdtempSync(join(tmpdir(), 'holds-lock-'))), f = join(dir, 'x.lock'); after(() => rmSync(dir, { recursive: true, force: true })); const p = spawn('/usr/bin/perl', ['-e', 'open F, ">", shift; $| = 1; print 1; sleep 30', f]); await once(p.stdout, 'data'); const l = await locksNow([p.pid!]); p.kill(); assert.equal(l.get(p.pid!), f); }
});

test('a server that a chat left running is its own; what its program needs, the engine and a browser are none', () => {
  const s = seen([
    [40, 1, 'a', 'node server.ts', 5], [41, 40, 'a', 'node worker.js', 5],
    [50, 30, 'b', 'node tool.js', 0, 30],   // the program's own group
    [51, 30, 'b', 'python3 -m http.server', 3],
    [60, 20, 'a', 'x --headless', 4, 60, '/x/chrome-headless-shell'], [61, 60, 'a', 'x --type=renderer', 4, 60, '/x/chrome-headless-shell'],
  ], [[10, 6767], [40, 4000], [41, 4000], [50, 5000], [51, 8000], [60, 9222]]);
  assert.deepEqual(s.servers.map((x) => [x.chat, x.name, x.port]), [['b', 'python3 http.server', 8000], ['a', 'server.ts', 4000]]);
  assert.deepEqual(s.browsers.map((x) => [x.chat, x.key.split(' ')[0]]), [['a', '60']]);
});

test('an engine that was started from a chat gives its id to everything, so it proves nothing', () => {
  const s = seen([[40, 1, 'a', 'node server.ts', 5], [41, 20, '', `${PERL} npm test`, 5]], [[40, 4000]], [[10, 1, 'a', 'node engine'], ...BASE.slice(1)]);
  assert.deepEqual([s.servers, s.tests[0]!.chat], [[], '']);
});

test('only what is still there and that chat’s own is ended', async () => {
  const s = seen([[50, 30, '', `${PERL} 60 make all`, 5]]), killed: number[] = [], end = (chat: string, key: string) => endHold(10, chat, key, (pid) => killed.push(pid), async () => s);
  assert.equal(await end('a', `50 ${at(5)}`), false); assert.equal(await end('b', `50 ${at(6)}`), false); assert.equal(await end('', `50 ${at(5)}`), false); assert.deepEqual(killed, []);
  assert.equal(await end('b', `50 ${at(5)}`), true); assert.deepEqual(killed, [50]);
});

test('a branch is to come while main lacks its commits, joined when its work is there, and not told when it never had any', async () => {
  const top = real(mkdtempSync(join(tmpdir(), 'holds-check-'))); after(() => rmSync(top, { recursive: true, force: true }));
  const g = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=x', '-c', 'user.email=x@example.com', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).trim();
  const main = join(top, 'p'), tree = (n: string) => join(top, n); mkdirSync(main); mkdirSync(join(top, 'home')); bindBook(join(top, 'home'));
  g(main, 'init', '-q', '-b', 'main'); g(main, 'commit', '-q', '--allow-empty', '-m', '1'); const first = g(main, 'rev-parse', 'HEAD');
  for (const n of ['open', 'in', 'new']) { g(main, 'worktree', 'add', '-q', '-b', n, tree(n)); wrote('began', { id: n, commit: first }); }
  g(tree('in'), 'commit', '-q', '--allow-empty', '-m', 'in'); g(main, 'merge', '-q', 'in'); for (const m of ['2', '3']) g(tree('open'), 'commit', '-q', '--allow-empty', '-m', m);
  const chats = [{ id: 'm', cwd: main }, ...['open', 'in', 'new'].map((id) => ({ id, cwd: tree(id) })), { id: 'mate', cwd: tree('open') }, { id: 'gone', cwd: tree('none') }];
  assert.deepEqual(await branchesOf(chats), [{ chats: ['open', 'mate'], name: 'open', ahead: 2, joined: false }, { chats: ['in'], name: 'in', ahead: 0, joined: true }]);
});
