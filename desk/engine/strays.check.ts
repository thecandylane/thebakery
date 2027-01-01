// node --test desk/engine/strays.check.ts: what any chat left running stops once nobody uses it, and what must never stop does not. The tables are made up; the last test has real processes, and ps does not run inside a fence, so run it outside one.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { connect } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { bindBook, facts } from './server/book.ts';
import { real } from './server/fence.ts';
import { HELPER } from './server/helpers.ts';
import { partsOf } from './server/page.ts';
import { filesNow, driven, filesOf, judge, LIMITS, nameOf, socksNow, socksOf, strays, usedBy, type Sock } from './server/strays.ts';
import { key, procsNow, procsOf, type Proc } from './server/sweep.ts';

const top = real(mkdtempSync(join(tmpdir(), 'strays-check-'))), user = real(homedir()); after(() => rmSync(top, { recursive: true, force: true }));
const MIN = 60_000, HOUR = 60 * MIN, T0 = Date.parse('2026-12-29T12:00:00Z'), BORN = 'Mon Dec 28 10:00:00 2026', NODE = '/opt/node/bin/node', ENGINE = 10, ME = 11;
interface Row { pid: number; ppid?: number; id?: string | string[]; cmd?: string; exe?: string; cwd?: string; cpu?: number; keep?: boolean; born?: string; group?: number }
let count = 0;
// A machine: the engine, this plugin, and one server without a parent (50) that chat `c` left in its project. chat: what is known of c; null when it is not.
function shop(rows: Row[] = [], o: { chat?: object | null; server?: Partial<Row>; engineId?: string } = {}) {
  const home = join(top, 'e' + ++count), project = join(top, 'p' + count); mkdirSync(home); mkdirSync(project); bindBook(home);
  const s = { home, project, now: T0, chats: [] as any[], socks: [{ pid: ENGINE, at: '127.0.0.1:6767', to: '' }] as Sock[], killed: [] as [number, string][], deaf: new Set<number>(), miss: '', projects: true, front: 0, work: [] as { kind: string }[],
    rows: [{ pid: ENGINE, ppid: 1, cmd: 'node engine', cwd: '/', id: o.engineId }, { pid: ME, ppid: ENGINE, cmd: 'node plugin', cwd: '/', id: o.engineId }, { pid: 50, id: 'c', cwd: project, ...o.server }, ...rows] as Row[] };
  if (o.chat !== null) s.chats.push({ id: 'c', title: 'Chat', cwd: project, status: 'idle', activeTurn: null, metadata: {}, archivedAt: null, updatedAt: new Date(T0 - HOUR).toISOString(), ...o.chat });
  const cmd = (r: Row) => r.cmd ?? `${NODE} server.ts`, list = <T>(name: string, f: (r: Row) => T, none: T[] = []) => (s.miss === name ? none : s.rows.map(f));
  const given = { home, engine: () => ENGINE, me: ME, wait: 0, now: () => s.now,
    front: async () => s.front, paseo: { agents: { ref: () => ({ backgroundWork: { list: async () => { if (s.miss === 'work') throw new Error('away'); return { items: s.work }; } } }), list: async () => { if (s.miss === 'chats') throw new Error('away'); return { entries: s.chats.map((agent) => ({ agent })) }; } }, projects: { list: async () => (s.projects ? { projects: [{ projectRootPath: project }] } : {}) } } as any,
    procs: async (): Promise<Proc[]> => list('ps', (r) => ({ pid: r.pid, ppid: r.ppid ?? 1, born: r.born ?? BORN, ids: r.id ? [r.id].flat() : [], ...(r.keep ? { keep: true } : {}) })),
    more: async () => new Map(list('more', (r) => [r.pid, { group: r.group ?? r.pid, cpu: r.cpu ?? 0, command: cmd(r) }] as [number, any])),
    files: async () => { if (s.miss === 'lsof') throw new Error('nobody could say'); return { cwd: new Map(s.rows.flatMap((r) => (r.cwd === '' ? [] : [[r.pid, r.cwd ?? project]] as [number, string][]))), exe: new Map(s.rows.map((r) => [r.pid, r.exe ?? cmd(r).split(' ')[0]!])) }; },
    socks: async () => (s.miss === 'socks' ? [] : s.socks), rss: async () => new Map(s.rows.map((r) => [r.pid + ' ' + (r.born ?? BORN), 100 * 2 ** 20])),
    kill: (pid: number, how: NodeJS.Signals) => { s.killed.push([pid, how]); if (how === 'SIGKILL' || !s.deaf.has(pid)) s.rows = s.rows.filter((r) => r.pid !== pid); } };
  const step = async (ms: number) => { s.now += ms; await strays(given); return s.killed.map(([p]) => p); };
  // Ten minutes at a time, as the plugin does, until something stops. Gives the minutes; -1 when it stays for `h` hours.
  const until = async (h = 100, each: () => void = () => {}) => { await step(0); for (let m = 10; m <= h * 60; m += 10) { each(); if ((await step(10 * MIN)).length) return m; } return -1; };
  const row = (pid: number) => s.rows.find((r) => r.pid === pid)!, one = async (pid = 50) => (await judge(given))!.strays.find((x) => x.root.pid === pid);
  const link = (from: number, port: number, at: number, n = 50000 + from) => { s.socks.push({ pid: at, at: `127.0.0.1:${port}`, to: `127.0.0.1:${n}` }, ...(from ? [{ pid: from, at: `127.0.0.1:${n}`, to: `127.0.0.1:${port}` }] : [])); }, listens = (pid: number, port: number) => { s.socks.push({ pid, at: '127.0.0.1:' + port, to: '' }); };
  return { s, given, step, until, row, one, link, listens };
}
const kid = { parentAgentId: 'lead' }, web = '/x/chrome-headless-shell', CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

test('a stray carries one id and hangs below process 1; what hangs below it goes with it', async () => {
  const x = shop([{ pid: 51, ppid: 50, cmd: 'sh -c x' }, { pid: 52, ppid: 51, id: 'c' }, { pid: 53, ppid: 50, id: 'other' }, { pid: 60 }, { pid: 61, id: ['c', 'd'] }, { pid: 62, ppid: ENGINE, id: 'c' }, { pid: 63, ppid: 62, id: 'c' }], { chat: kid });
  assert.deepEqual((await judge(x.given))!.strays.map((q) => q.root.pid), [50]); assert.equal(await x.until(), 30);
  assert.deepEqual(x.s.killed.map(([p]) => p).sort(), [50, 51, 52], 'not another chat\'s below it, none without an id, none with two, not what hangs below the engine');
});
test('an id that the engine or this plugin carries proves nothing', async () => { assert.deepEqual((await judge(shop([], { chat: kid, engineId: 'c' }).given))!.strays, []); assert.equal(await shop([], { chat: kid, engineId: 'd' }).until(), 30); });
test('never: a virtual machine, heavy, terminals, an app, / or home, BAKERY_KEEP=1, and what has one of these below it', async () => {
  const never: [string, Partial<Row>][] = [['a virtual machine', { cmd: '/opt/bin/qemu-system-aarch64 -m 4' }], ['a virtual machine', { cmd: '/opt/bin/limactl hostagent' }], ['a virtual machine', { cmd: '/opt/bin/gvproxy -x' }], ['heavy', { cmd: '/usr/bin/perl /x/bin/heavy 1800 npm test' }],
    ['terminals', { cmd: 'tmux new-session -d' }], ['terminals', { cmd: 'tmux: server' }], ['terminals', { cmd: 'SCREEN -S a' }], ['terminals', { cmd: '/opt/bin/herdr-core' }], ['terminals', { cmd: 'bun /b/node/host.ts /d d/shells.sock' }],
    ['an app', { cmd: CHROME, exe: CHROME }], ['an app', { cmd: 'x', exe: join(user, 'Applications/A.app/Contents/MacOS/A') }], ['an app', { cmd: 'x', exe: '/System/Library/x' }], ['BAKERY_KEEP=1', { keep: true }]];
  for (const [why, r] of never) for (const under of [false, true]) {
    const x = shop(under ? [{ pid: 51, ppid: 50, id: 'other', ...r }] : [], { chat: { archivedAt: 'x' }, ...(under ? {} : { server: r }) });
    assert.equal((await x.one())!.stays, why, JSON.stringify(r) + under); assert.equal(await x.until(), -1);
  }
  for (const cwd of ['/', user]) { const x = shop([], { chat: kid, server: { cwd } }); assert.match((await x.one())!.stays, /^it works in/); assert.equal(await x.until(), -1); }
});
test('what cannot be judged stays: no folder, no command line, the desk of this engine', async () => {
  assert.equal((await shop([], { server: { cwd: '' } }).one())!.stays, 'nobody could say what it is'); assert.equal((await shop([{ pid: 51, ppid: 50, cmd: '' }]).one())!.stays, 'nobody could say what it is');
  const x = shop([], { chat: kid }); mkdirSync(join(x.s.home, 'bakery-fence')); writeFileSync(join(x.s.home, 'bakery-fence/spaces.json'), JSON.stringify({ v: 1, spaces: {}, desk: { port: 48999, data: '/d' } })); x.listens(50, 48999); assert.equal((await x.one())!.stays, 'the desk');
});
test('a browser that a program drives is none of those, wherever it lies', async () => {
  const x = shop([{ pid: 51, ppid: 50, id: 'c', cmd: '/Applications/Google Chrome.app/Contents/Helpers/H --type=renderer' }], { server: { cmd: CHROME + ' --headless=new --x', exe: CHROME, cpu: 0 } });
  assert.equal(await x.until(100, () => { x.row(50).cpu! += 600; }), 30, 'however hard it works, also a main chat\'s'); assert.deepEqual(x.s.killed.map(([p]) => p).sort(), [50, 51]);
  assert.ok(driven('/x/headless_shell', 'a')); assert.ok(driven(web, web)); assert.ok(driven(CHROME, CHROME + ' --a --enable-automation --b')); assert.ok(!driven(CHROME, CHROME + ' --headless-x')); assert.ok(!driven(CHROME, CHROME + ' --remote-debugging-port=9222'), 'the owner\'s own'); assert.ok(!driven(NODE, 'node chrome.js --headless'), 'a script is no browser');
});
// A chat `m` that goes on: its program (20) below the engine, its browser tool (21) in the same group, and the Chrome with a window (22) that the tool opened, which shows no id.
const TEST = CHROME + ' --enable-automation --remote-debugging-pipe --user-data-dir=/x';
function open(o: { chat?: object | null; tool?: Partial<Row>; chrome?: Partial<Row> } = {}) {
  const x = shop([{ pid: 20, ppid: ENGINE, id: 'm', cmd: 'claude', group: ENGINE }, { pid: 21, ppid: 20, id: 'm', cmd: 'node chrome-devtools-mcp', group: ENGINE, ...o.tool }, { pid: 22, ppid: 21, cmd: TEST, exe: CHROME, cpu: 0, ...o.chrome }, { pid: 23, ppid: 22, cmd: '/Applications/Google Chrome.app/Contents/Helpers/H --type=renderer', group: 22 }], { server: { keep: true } });
  if (o.chat !== null) x.s.chats.push({ id: 'm', title: 'Main', cwd: x.s.project, status: 'idle', activeTurn: null, metadata: {}, archivedAt: null, updatedAt: new Date(T0).toISOString(), ...o.chat }); return x;
}
test('a test browser of a chat that goes on closes ten minutes after its last turn, alone, however its page works', async () => {
  const x = open(); assert.equal(await x.until(100, () => { x.row(22).cpu! += 600; }), 10); assert.deepEqual(x.s.killed.map(([p]) => p).sort(), [22, 23], 'neither its tool nor its chat');
  assert.deepEqual((await partsOf(x.s.home, x.given.paseo, x.s.project))[0]?.incidents ?? [], [], 'that is no news for the page');
  assert.equal(await open({ chat: { updatedAt: new Date(T0 + 40 * MIN).toISOString() } }).until(), 50); for (const busy of [{ activeTurn: { turnId: 't' } }, { status: 'running' }]) assert.equal(await open({ chat: busy }).until(), -1);
  assert.equal(await open({ chrome: { id: 'm', exe: web, cmd: web } }).until(), 10, 'one that shows its id');
});
test('a test browser stays: of a command that still runs, in front of the owner, with BAKERY_KEEP=1, of a chat nobody knows or with a hand at work, and the owner\'s own', async () => {
  assert.equal(await open({ tool: { group: 21 } }).until(), -1, 'a command of the chat has a group of its own'); assert.equal(await open({ tool: { keep: true } }).until(), -1); assert.equal(await open({ chat: null }).until(), -1);
  assert.equal(await open({ chrome: { cmd: CHROME + ' --remote-debugging-port=9222' } }).until(), -1); assert.equal(await open({ tool: { ppid: 1, id: undefined } }).until(), -1, 'below something that is no chat');
  const x = open(); x.s.front = 22; assert.equal(await x.until(), -1); x.s.front = 0; assert.deepEqual((await x.step(10 * MIN)).sort(), [22, 23]);
  const y = open(); y.s.work = [{ kind: 'shell' }, { kind: 'task' }]; assert.equal(await y.until(), -1); y.s.miss = 'work'; assert.deepEqual(await y.step(10 * MIN), []); y.s.miss = ''; y.s.work = [{ kind: 'shell' }, { kind: 'monitor' }]; assert.deepEqual((await y.step(0)).sort(), [22, 23], 'a dev server that goes on needs no browser');
});
test('a browser below process 1 has lost who drove it: it goes after 30 minutes without an id, unless somebody is connected to it; the owner\'s own never', async () => {
  const lost = (o: Partial<Row> = {}) => shop([{ pid: 90, cmd: CHROME + ' --headless=new --remote-debugging-port=0', exe: CHROME, cpu: 0, ...o }, { pid: 91, ppid: 90, cmd: CHROME }], { server: { keep: true } });
  const x = lost({ cwd: user }); assert.equal(await x.until(100, () => { x.row(90).cpu! += 600; }), 30); assert.deepEqual(x.s.killed.map(([p]) => p).sort(), [90, 91]);
  assert.equal(facts().filter((f) => f.k === 'cleaned').at(-1)!.id, undefined); assert.equal(await lost({ cmd: TEST }).until(), 30); assert.equal(await lost({ cmd: CHROME }).until(), -1);
  const y = lost(); y.listens(90, 9222); y.link(70, 9222, 90); assert.equal(await y.until(), -1);
});
test('30 minutes: its folder is gone, its chat is archived, another chat started it, or its chat is not known', async () => {
  const gone = shop([], { server: { cwd: '/no/such/folder', cpu: 0 } }); assert.equal(await gone.until(100, () => { gone.row(50).cpu! += 600; }), 30, 'its work does not count');
  for (const chat of [{ archivedAt: 'x' }, kid, { labels: { 'paseo.parent-agent-id': 'l' } }, { metadata: { [HELPER]: 'l' } }, { labels: { 'bakery.run': 'r' } }, null]) assert.equal(await shop([], { chat }).until(), 30, JSON.stringify(chat));
  const tree = join(top, 'tree/deep'); mkdirSync(tree, { recursive: true }); writeFileSync(join(top, 'tree/.git'), 'gitdir: x');
  for (const cwd of [real(tmpdir()), '/private/tmp', tree]) assert.equal(await shop([], { chat: null, server: { cwd } }).until(), 30, cwd);
  const far = shop([], { chat: null, server: { cwd: '/usr' } }); assert.equal(await far.until(), -1, 'not known, and in no such folder'); assert.match((await far.one())!.why, /neither is its folder/);
});
test('30 minutes count from the end of the last turn too, and never in one', async () => {
  const late = shop([], { chat: { ...kid, updatedAt: new Date(T0 + 50 * MIN).toISOString() } }); assert.equal(await late.until(), 80);
  for (const busy of [{ activeTurn: { turnId: 't' } }, { status: 'running' }, { status: 'initializing' }]) assert.equal(await shop([], { chat: { ...kid, ...busy } }).until(), -1);
  assert.equal(await shop([], { chat: { ...busyChat(), activeTurn: { turnId: 't' } }, server: { cwd: '/no/such/folder' } }).until(), -1, 'also when its folder is gone');
});
const busyChat = () => ({ archivedAt: 'x', status: 'running' });
test('what a main chat left: 24 hours, or 72 when the chat goes on being used', async () => {
  assert.equal(await shop().until(), 24 * 60);
  const x = shop(); assert.equal(await x.until(100, () => { x.s.chats[0].updatedAt = new Date(x.s.now).toISOString(); }), 72 * 60);
});
test('a connection is use; one from a stray of the same chat is none', async () => {
  const set = (rows: Row[], from: number, at = 50) => { const x = shop(rows, { chat: kid }); x.listens(at, 5173); x.link(from, 5173, at); return x; };
  assert.equal(await set([{ pid: 70, ppid: 1 }], 70).until(), -1, 'the owner\'s browser'); assert.equal(await set([], 0).until(), -1, 'from somebody nobody can see: another machine'); assert.equal(await set([{ pid: 51, ppid: 50 }], 0, 51).until(), -1, 'to what hangs below it');
  assert.equal(await set([{ pid: 70, id: 'other', cmd: web }], 70).until(1), 60 - 30, 'the other chat\'s browser goes, unused itself'); assert.equal(await set([{ pid: 70, ppid: ENGINE, id: 'c' }], 70).until(), -1, 'the chat itself');
  const two = set([{ pid: 70, id: 'c', cmd: web }], 70); assert.equal(await two.until(), 30, 'a left-over browser and a left-over server'); assert.deepEqual(two.s.killed.map(([p]) => p).sort(), [50, 70]);
  assert.equal(await set([{ pid: 70, id: 'c', keep: true }], 70).until(), -1, 'one that is to stay is no stray');
  const page = set([{ pid: 70 }, { pid: 80, id: 'c' }, { pid: 81, id: 'c' }, { pid: 82, id: 'c', cmd: web }], 70), stopped = () => page.s.killed.map(([p]) => p).sort(); page.listens(80, 5432); page.listens(82, 9222);
  assert.equal(await page.until(), 30); for (let i = 0; i < 9; i++) await page.step(10 * MIN); assert.deepEqual(stopped(), [81, 82], 'the server behind the page that is looked at stays with it; what listens nowhere does not, nor does a browser');
  page.s.socks = page.s.socks.filter((s) => !s.to); await page.step(20 * MIN); assert.deepEqual(stopped(), [81, 82]); await page.step(10 * MIN); assert.deepEqual(stopped(), [50, 80, 81, 82], 'and both go once nobody looks');
  const job = set([{ pid: 80, id: 'c', cpu: 0 }], 80); assert.equal(await job.until(5, () => { job.row(80).cpu! += 40; }), -1, 'the database of a script at work');
  const out = shop([{ pid: 70 }], { chat: kid }); out.s.socks.push({ pid: 50, at: '127.0.0.1:50001', to: '127.0.0.1:5432' }); assert.equal(await out.until(), 30, 'a connection that it made itself');
  const ends = set([{ pid: 70 }], 70); await ends.step(0); for (let i = 0; i < 9; i++) await ends.step(10 * MIN); ends.s.socks = ends.s.socks.filter((s) => !s.to); assert.deepEqual(await ends.step(20 * MIN), []); assert.deepEqual(await ends.step(10 * MIN), [50], '30 minutes after the last');
  assert.ok(usedBy([{ pid: 5, at: '[::1]:80', to: '' }, { pid: 9, at: '[::1]:4000', to: '[::1]:80' }], new Set([5]), new Set([5])), 'one it has not answered yet'); assert.ok(!usedBy([{ pid: 5, at: '*:80', to: '' }, { pid: 9, at: '10.0.0.1:4000', to: '10.0.0.2:80' }], new Set([5]), new Set([5])), 'to the same port elsewhere');
});
test('work is use, at 3 seconds a minute, or 20 for a server: it watches its files for ever; but not the work of a browser below it', async () => {
  const work = async (s: number, pid = 50, rows: Row[] = [], port = 0) => { const x = shop(rows, { chat: kid }); x.row(pid).cpu = 100; if (port) x.listens(50, port); return x.until(5, () => { x.row(pid).cpu! += s; }); };
  assert.equal(await work(199, 51, [{ pid: 51, ppid: 50, cmd: 'esbuild --service' }], 5173), 30); assert.equal(await work(200, 50, [], 5173), -1);
  assert.equal(await work(30), -1); assert.equal(await work(29), 30); assert.equal(await work(30, 51, [{ pid: 51, ppid: 50, cmd: 'cc1' }]), -1); assert.equal(await work(600, 51, [{ pid: 51, ppid: 50, cmd: web }]), 30);
});
test('the clocks outlive a new engine, are the owner\'s alone, and go by birth; a night without looks does not count', async () => {
  const x = shop([], { chat: kid }); await x.step(0); await x.step(10 * MIN); const f = join(x.s.home, 'bakery-fence/strays.json'), c = JSON.parse(readFileSync(f, 'utf8')); assert.equal(statSync(f).mode & 0o777, 0o600);
  assert.deepEqual(Object.keys(c.strays), ['50 ' + BORN]); assert.equal(c.strays['50 ' + BORN].used, T0); assert.deepEqual(await x.step(12 * HOUR), [], 'the machine slept'); assert.deepEqual(await x.step(10 * MIN), [50]);
  const y = shop([], { chat: kid }); await y.step(0); y.row(50).born = 'Tue Dec 29 11:00:00 2026'; assert.deepEqual(await y.step(20 * MIN), []); assert.deepEqual(await y.step(10 * MIN), [], 'another program with that number begins anew');
  const z = shop([], { chat: kid }); await z.step(0); writeFileSync(join(z.s.home, 'bakery-fence/strays.json'), 'junk'); assert.deepEqual(await z.step(20 * MIN), []);
});
test('when ps, lsof, the chats or the projects cannot be had nothing stops', async () => {
  for (const miss of ['ps', 'more', 'lsof', 'socks', 'chats', 'projects']) {
    const x = shop([], { chat: kid }); await x.step(0); await x.step(20 * MIN); x.s.now += 10 * MIN; if (miss === 'projects') x.s.projects = false; else x.s.miss = miss;
    await strays(x.given).catch(() => {}); assert.deepEqual(x.s.killed, [], miss); x.s.miss = ''; x.s.projects = true; assert.deepEqual(await x.step(0), [50], 'and in the next look it does');
  }
  const none = shop([], { chat: kid }); assert.equal(await judge({ ...none.given, engine: () => 0 }), null); assert.equal(await judge({ ...none.given, engine: () => 99 }), null, 'the engine is not seen');
});
test('asked first, made to after; a number that is another program\'s by then is left alone', async () => {
  const x = shop([{ pid: 51, ppid: 50 }], { chat: kid }); x.s.deaf.add(50); await x.until(); assert.deepEqual(x.s.killed, [[50, 'SIGTERM'], [51, 'SIGTERM'], [50, 'SIGKILL']]);
  const y = shop([], { chat: kid }), kill = y.given.kill; y.s.deaf.add(50); y.given.kill = (p, how) => { kill(p, how); if (how === 'SIGTERM') y.row(50).born = 'Tue Dec 29 12:30:00 2026'; }; await y.until(1); assert.deepEqual(y.s.killed, [[50, 'SIGTERM']]);
});
test('the book has one line for each chat, with names and ports and no command line, and its page shows it', async () => {
  const x = shop([{ pid: 51, id: 'c', cmd: `${web} --key=hush-hush`, exe: web }], { chat: kid, server: { cmd: `${NODE} --import /a/hook.mjs /p/server.ts --token hush-hush` } }); x.listens(50, 5173); await x.until();
  const l = facts().filter((f) => f.k === 'cleaned'); assert.equal(l.length, 1); assert.deepEqual([l[0]!.id, l[0]!.title, l[0]!.programs, l[0]!.mb, l[0]!.names], ['c', 'Chat', 2, 200, 'server.ts :5173, chrome-headless-shell']);
  assert.ok(!readFileSync(join(x.s.home, 'bakery-fence/book.jsonl'), 'utf8').includes('hush')); const p = (await partsOf(x.s.home, x.given.paseo, x.s.project))[0]!; assert.deepEqual(p.incidents.map((r) => r.what), ['stopped what nobody used, 200 MB: server.ts :5173, chrome-headless-shell · Chat']);
  const n = (c: string, exe = NODE) => nameOf(exe, c); assert.equal(n('node -e secret()'), 'node'); assert.equal(n('node sk-secret'), 'node'); assert.equal(n('python3 -m http.server 80', '/x/python3'), 'python3 http.server'); assert.equal(n('node /a/node_modules/.bin/vite --k'), 'vite'); assert.equal(n('My App --x', '/a/My App'), 'My App');
});
test('what lsof and ps say', () => {
  const f = filesOf('p5\nfcwd\nn/a b\nftxt\nn/bin/x\nftxt\nn/usr/lib/dyld\np6\nftxt\nn/bin/y\n'); assert.deepEqual([[...f.cwd], [...f.exe]], [[[5, '/a b']], [[5, '/bin/x'], [6, '/bin/y']]]);
  assert.deepEqual(socksOf('p5\nf1\nn*:80\nTST=LISTEN\nTQR=0\nf2\nn[::1]:80->[::1]:9\nTST=ESTABLISHED\nf3\nn1:1->2:2\nTST=CLOSE_WAIT\n'), [{ pid: 5, at: '*:80', to: '' }, { pid: 5, at: '[::1]:80', to: '[::1]:9' }]);
  const line = (e: string) => `  7   1 ${BORN}     node x${e}\n`, of = (e: string) => procsOf(line(''), line(e))[0]!.keep; assert.equal(of(' A=1 BAKERY_KEEP=1 B=2'), true); assert.equal(of(' BAKERY_KEEP=0'), undefined); assert.equal(procsOf(line(' BAKERY_KEEP=1'), line(' BAKERY_KEEP=1'))[0]!.keep, undefined, 'a command line that only names it');
});
test('for real, what a fence lets be seen: a folder that is gone, a program, a connection', { skip: process.platform !== 'darwin', timeout: 30_000 }, async () => {
  const dir = join(top, 'soon-gone'); mkdirSync(dir); const c = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: dir, stdio: 'ignore' }), s = createServer(() => {}); await new Promise<void>((r) => s.listen(0, '127.0.0.1', r)); const port = (s.address() as any).port, link = connect(port, '127.0.0.1');
  try {
    await new Promise((r) => link.on('connect', r)); await new Promise((r) => setTimeout(r, 300)); rmSync(dir, { recursive: true }); const f = await filesNow(), l = await socksNow(); assert.equal(f.cwd.get(c.pid!), dir); assert.equal(f.exe.get(c.pid!), real(process.execPath));
    assert.ok(usedBy(l, new Set([process.pid]), new Set())); assert.ok(!usedBy(l.filter((x) => x.pid === process.pid), new Set([process.pid]), new Set([process.pid])));
  } finally { c.kill('SIGKILL'); link.destroy(); s.close(); }
});
test('for real: of what one chat left, the server whose folder is gone stops; one with BAKERY_KEEP=1, one with a connection and one of a main chat stay', { skip: process.platform !== 'darwin' || !!process.env.BAKERY_FENCE, timeout: 60_000 }, async () => {
  const home = join(top, 'real'), id = 'check-' + process.pid, dirs = ['gone', 'kept', 'used', 'main'].map((n) => join(top, 'real-' + n)); for (const d of [home, ...dirs]) mkdirSync(d); bindBook(home);
  const server = `process.on('SIGTERM', () => {}); setTimeout(() => process.exit(), 50000); require('net').createServer(() => {}).listen(0, '127.0.0.1', function () { require('fs').writeFileSync(process.argv[1], process.pid + ' ' + this.address().port); });`;
  // Started by one that ends at once, so its parent is process 1.
  const go = async (dir: string, who: string, env: object = {}) => { const f = dir + '.pid', p: ChildProcess = spawn(process.execPath, ['-e', `require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(server)}, ${JSON.stringify(f)}], { detached: true, stdio: 'ignore' }).unref()`], { cwd: dir, env: { ...process.env, PASEO_AGENT_ID: who, ...env }, stdio: 'ignore' }); await new Promise((r) => p.on('exit', r));
    for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 50)); try { const [pid, port] = readFileSync(f, 'utf8').split(' ').map(Number); if (port) return { pid: pid!, port }; } catch { /* not yet */ } } throw new Error('It did not start'); };
  const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } }, pids: number[] = []; let link: ReturnType<typeof connect> | undefined;
  try {
    const gone = await go(dirs[0]!, id); pids.push(gone.pid); const kept = await go(dirs[1]!, id, { BAKERY_KEEP: '1' }); pids.push(kept.pid); const used = await go(dirs[2]!, id); pids.push(used.pid); const main = await go(dirs[3]!, id + '-main'); pids.push(main.pid);
    link = connect(used.port, '127.0.0.1'); await new Promise((r) => link!.on('connect', r)); rmSync(dirs[0]!, { recursive: true });
    const mine = new Set(pids), old = new Date(Date.now() - HOUR).toISOString(), chats = [{ id, archivedAt: 'x', cwd: top, updatedAt: old }, { id: id + '-main', cwd: top, status: 'idle', updatedAt: old }];
    const o = { home, engine: () => process.pid, limits: { ...LIMITS, short: 1500 }, wait: 1000, paseo: { agents: { list: async () => ({ entries: chats }) }, projects: { list: async () => ({ projects: [] }) } } as any,
      procs: async () => (await procsNow()).map((p) => (mine.has(p.pid) || p.pid === process.pid ? p : { ...p, ids: [], ppid: p.ppid === 1 ? 0 : p.ppid })) };   // only its own can be strays here, never another program of this machine
    const seen = (await judge(o))!; assert.deepEqual(seen.strays.map((x) => x.root.pid).sort(), [...pids].sort(), 'all four are seen, by their environment'); assert.equal(seen.strays.find((x) => x.root.pid === kept.pid)!.stays, 'BAKERY_KEEP=1'); assert.ok(seen.strays.every((x) => key(x.root)));
    assert.equal(await strays(o), 0, 'its clock begins now'); await new Promise((r) => setTimeout(r, 2000)); assert.equal(await strays(o), 1); await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(pids.map(alive), [false, true, true, true]); assert.equal(facts().find((f) => f.k === 'cleaned')!.names, `${process.execPath.split('/').at(-1)} :${gone.port}`);
  } finally { link?.destroy(); for (const p of pids) try { process.kill(p, 'SIGKILL'); } catch { /* it ended */ } bindBook(''); }
});
