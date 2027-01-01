// node --test desk/fence-need.check.ts: no working fence means no start. Which wall a system has, and the sentence when it has none; the rule for a new agent or terminal on any machine;
// fencedAt with no book; a real desk/server.ts (a test desk held to the rule, DESK_FENCE=need) that refuses a shell where the fence was never set up and opens the owner's own by name;
// and the Linux wall's mounts, built here without running it (bwrap.check.ts runs it, on Linux).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { NO_BOOK, NO_BOOK_THERE, NO_BWRAP, NO_SYSTEM, NO_USERNS, NO_WINDOWS, wallOf } from './engine/server/wall.ts';
import { CAN, fencedAt, WALL } from './engine/server/fence.ts';
import { bwrapFence, unveil } from './engine/server/bwrap.ts';
import { ALLOW, ENOSYS, EPERM, filterOf } from './engine/server/seccomp.ts';
import { inWsl, windowsPlaces } from './engine/server/wsl.ts';
import { refusal } from './fence.ts';

test('the wall of each system, and the sentence where there is none', () => {
  assert.deepEqual(wallOf('darwin'), { kind: 'seatbelt', why: '', bin: '/usr/bin/sandbox-exec' });
  assert.deepEqual(wallOf('linux', () => false), { kind: 'bwrap', why: NO_BWRAP, bin: '' });
  assert.deepEqual(wallOf('linux', (p) => p === '/usr/bin/bwrap', () => false), { kind: 'bwrap', why: NO_USERNS, bin: '/usr/bin/bwrap' }, 'namespaces forbidden: no wall');
  assert.deepEqual(wallOf('linux', (p) => p === '/usr/bin/bwrap', () => true), { kind: 'bwrap', why: '', bin: '/usr/bin/bwrap' });
  assert.equal(wallOf('win32').why, NO_WINDOWS); assert.equal(wallOf('freebsd').why, NO_SYSTEM);
});

test('a new agent or terminal: the engine whose fence is set up decides, else nothing starts', () => {
  assert.equal(refusal({ set: true, can: true }, ''), '', 'the plugin decides, an open space included');
  assert.equal(refusal({ set: true, can: true, down: true }, 'srv'), '', 'its guard decides while the plugin is down, as before');
  assert.equal(refusal({ set: false, can: true }, '', true), NO_BOOK);
  assert.equal(refusal({ set: false, can: true }, 'srv', true), NO_BOOK_THERE);
  assert.equal(refusal({ set: false, can: false }, '', false, NO_USERNS), NO_USERNS);
});

test('fencedAt: with no book there is no start, not a start with no fence', () => {
  const home = mkdtempSync(join(tmpdir(), 'need-'));
  try { assert.throws(() => fencedAt(home, home), { message: CAN ? NO_BOOK : WALL.why }); } finally { rmSync(home, { recursive: true, force: true }); }
});

test('by the desk: no shell where the fence was never set up, but the owner\'s own by name', async () => {
  const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'need-desk-'))), space = join(DIR, 'space'); mkdirSync(space);
  const run = async (need: boolean, t: (post: (b: object) => Promise<any>) => Promise<void>) => {
    const port = await new Promise<number>((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address() as AddressInfo; s.close(() => done(p)); }); }), at = `http://127.0.0.1:${port}`;
    const env = { PATH: process.env.PATH!, HOME: DIR, TMPDIR: process.env.TMPDIR ?? tmpdir(), SHELL: '/bin/sh', NODE_NO_WARNINGS: '1', DESK_TEST: '1', ...(need ? { DESK_FENCE: 'need' } : {}), DESK_FILES: join(DIR, need ? 'd1' : 'd2'), PASEO_HOME: join(DIR, 'paseo'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '1', PORT: String(port) };
    const desk = spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], { cwd: DIR, stdio: 'ignore', env });
    try {
      for (const end = Date.now() + 40000; !await fetch(`${at}/live/mac`).then(() => true, () => false);) { assert.ok(Date.now() < end, 'the desk did not come'); await new Promise((r) => setTimeout(r, 100)); }
      await t(async (b) => (await fetch(`${at}/live/term`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: at }, body: JSON.stringify(b) })).json());
    } finally { desk.kill(); await new Promise((r) => desk.once('exit', r)); }
  };
  try {
    await run(true, async (post) => {
      assert.deepEqual(await post({ op: 'open', id: 'need-1', cwd: space }), { ok: false, error: CAN ? NO_BOOK : WALL.why });
      const own = await post({ op: 'open', id: 'need-2', cwd: space, own: true }); assert.notEqual(own.error, CAN ? NO_BOOK : WALL.why, 'the host terminal by name is the owner\'s own');
      await post({ op: 'kill', id: 'need-2' });
    });
    await run(false, async (post) => { const r = await post({ op: 'open', id: 'need-3', cwd: space }); assert.notEqual(r.error, NO_BOOK, 'a test desk not held to it starts as before'); await post({ op: 'kill', id: 'need-3' }); });
  } finally { rmSync(DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }   // what the desk started may still write a moment
});

test('the Linux wall: what is shut gets a veil, the space is written, the network is its own and only the gate is bridged', () => {
  const was = process.env.HOME, DIR = realpathSync(mkdtempSync(join(tmpdir(), 'bwrap-'))), home = join(DIR, 'home'), root = join(home, 'shop'), engine = join(home, '.paseo'), data = join(home, 'desk');
  for (const d of [root, engine, data, join(home, '.ssh'), join(home, '.claude', 'projects')]) mkdirSync(d, { recursive: true });
  process.env.HOME = home;
  try {
    const launch = (windows: string[] = [], root_ = root) => bwrapFence({ cwd: root_, root: root_, agents: ['claude'], engine: { port: 1, socket: '', home: engine }, desk: { port: 2, data }, gate: { port: 3, proxy: 'http://t@127.0.0.1:3', token: 't' } }, '/usr/bin/bwrap', windows);
    const beside = join(engine, 'bakery-fence'); assert.ok(!launch().wrap.some((x) => x.startsWith(beside)), 'no guard yet: nothing of its folder is named');
    mkdirSync(join(beside, 'plugin'), { recursive: true }); for (const n of ['guard.sh', 'spaces.json', 'levels', 'plugin/index.ts']) writeFileSync(join(beside, n), '');
    const f = launch();
    const a = f.wrap, i = (x: string, from = 0) => a.indexOf(x, from), pair = (k: string, to: string) => a.findIndex((x, n) => x === k && a[n + 2] === to);
    assert.deepEqual(a.slice(0, 7), ['/bin/sh', '-c', 'exec "$@" 9<"$0"', join(f.scratch, 'calls.bpf'), '/usr/bin/bwrap', '--seccomp', '9'], 'the filter on system calls goes in by file 9');
    assert.deepEqual(readFileSync(a[3]!), filterOf());
    assert.ok(!a.includes('/mnt'), 'a plain Linux keeps its /mnt'); const win = join(home, 'win'); mkdirSync(join(win, 'shop'), { recursive: true });
    const x = launch([win]).wrap; assert.ok(x.findIndex((v, n) => v === '--tmpfs' && x[n + 1] === win) > 0, 'Windows\' files are an empty folder in here');
    assert.throws(() => launch([win], join(win, 'shop')), /on a Windows drive/, 'and no space lies among them');
    for (const k of ['--unshare-net', '--unshare-user', '--unshare-pid', '--die-with-parent']) assert.ok(a.includes(k), k);
    assert.ok(pair('--ro-bind', '/') >= 0 && a[pair('--ro-bind', '/') + 1] === '/', 'all is read only');
    for (const d of [engine, data, join(home, '.ssh')]) { const v = pair('--bind', d); assert.ok(v > 0, `${d} is veiled`); assert.equal(statSync(a[v + 1]!).mode & 0o777, 0o111, 'by an empty folder no one lists'); }
    const g = pair('--ro-bind', join(beside, 'guard.sh')), v = pair('--bind', beside);
    assert.equal(a[g + 1], join(beside, 'guard.sh'), 'the guard, which stands before each agent program, is read in here'); assert.ok(g > v && v > pair('--bind', engine), 'after the veils of the engine\'s home and of its own folder');
    assert.equal(statSync(a[v + 1]!).mode & 0o777, 0o111); assert.deepEqual([...new Set(a.filter((x) => x.startsWith(beside)))].sort(), [beside, join(beside, 'guard.sh')], 'and no other file beside it');
    assert.ok(pair('--bind', root) > pair('--bind', engine), 'the space is written, after the veils');
    assert.ok(pair('--bind', join(home, '.claude', 'projects', root.replace(/[^a-zA-Z0-9]/g, '-'))) > pair('--bind', join(home, '.claude', 'projects')), 'and only its own chats are open in the folder of chats');
    assert.ok(a.includes('/tmp') && a.includes('/run'), 'the machine\'s own temp and run folders are not in reach');
    assert.equal(f.env.BAKERY_FENCE_NET, 'own'); assert.equal(f.env.HTTPS_PROXY, 'http://t@127.0.0.1:3');
    const at = i('--'); assert.ok(at > 0 && a.slice(at).some((x) => x.includes('net.createServer')) && a.includes(join(f.scratch, 'gate.sock')), 'a bridge inside, to the gate by its socket');
    assert.equal(a.at(-1), '--', 'the command comes last');
  } finally { process.env.HOME = was; unveil(join(home, 'Library/Caches/bakery-fence', 'x')); for (const d of ['Library/Caches/bakery-fence', '.cache/bakery-fence']) try { for (const n of readdirSync(join(home, d))) unveil(join(home, d, n, 'veil')); } catch { /* none */ } rmSync(DIR, { recursive: true, force: true }); }
});

// The filter, run as the kernel runs it
const judge = (b: Buffer, data: Buffer): number => { for (let i = 0, acc = 0; ; i++) { const code = b.readUInt16LE(i * 8), k = b.readUInt32LE(i * 8 + 4), hop = (yes: boolean) => { i += b[i * 8 + (yes ? 2 : 3)]!; }; if (code === 0x20) acc = data.readUInt32LE(k); else if (code === 0x15) hop(acc === k); else if (code === 0x35) hop(acc >= k); else if (code === 0x06) return k; else throw new Error('unknown step'); } };
const call = (arch: number, nr: number, arg0 = 0, high = 0) => { const d = Buffer.alloc(64); d.writeUInt32LE(nr, 0); d.writeUInt32LE(arch, 4); d.writeUInt32LE(arg0, 16); d.writeUInt32LE(high, 20); return d; };
test('the filter on system calls: no vsock, no io_uring, no other processor\'s calls, and all else as before', () => {
  for (const [name, arch, socket, other] of [['x64', 0xc000003e, 41, 0x40000003], ['arm64', 0xc00000b7, 198, 0x40000028]] as const) {
    const go = (...a: [number, number?, number?]) => judge(filterOf(name), call(arch, ...a));
    assert.equal(go(socket, 40), EPERM, 'vsock'); assert.equal(go(socket, 40, 1), EPERM, 'the kernel reads the low half only, and so does this');
    for (const family of [1, 2, 10, 16]) assert.equal(go(socket, family), ALLOW); for (const nr of [0, 1, 56, 59, 220, 435]) assert.equal(go(nr, 40), ALLOW);
    assert.equal(go(425), ENOSYS, 'io_uring'); assert.equal(go(0x40000000 + 41, 40), ENOSYS, 'x32'); assert.equal(judge(filterOf(name), call(other, 102)), ENOSYS, '32 bit');
  }
  assert.throws(() => filterOf('ppc64'), /no fence for this processor/);
});
test('WSL2: known by its kernel, and Windows\' files wherever they are mounted', () => {
  assert.ok(inWsl('6.6.87.2-microsoft-standard-WSL2\n')); assert.ok(!inWsl('6.8.0-90-generic\n'));
  const l = (at: string, type: string) => `1 2 0:3 / ${at} rw - ${type} C: rw`;
  assert.deepEqual(windowsPlaces([l('/', 'ext4'), l('/mnt/c', '9p'), l('/c', 'virtiofs'), l('/my\\040drive', '9p'), l('/usr/lib/wsl/drivers', '9p'), l('/home', 'ext4')].join('\n')), ['/mnt', '/c', '/my drive', '/usr/lib/wsl/drivers']);
});
