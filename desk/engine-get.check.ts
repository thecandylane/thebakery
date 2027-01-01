// node --test desk/engine-get.check.ts: the engine the app fetches itself. What is taken from the lock, a wrong file, a download that is cut, no network, a second run, a new release beside the old one, and a Paseo of the person's own.
// npm is a small server here with toy packages, and each engine a toy that writes down how it was called.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, renameSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { getEngine, idOf, partsOf } from './engine-get.ts';
import { ownEngine, theirs, type OwnNeed } from './engine-own.ts';

const TOP = realpathSync(mkdtempSync(join(tmpdir(), 'engine-get-'))), SYS = { os: process.platform, cpu: process.arch }, HERE = `${SYS.os}-${SYS.cpu}`; let n = 0;
const files = new Map<string, Buffer>(), asked: string[] = []; let cut = '', once = '', wrong = '', from = '';
const npm = createServer((q, r) => {
  const b = files.get(q.url!); asked.push(q.url!); if (!b) { r.writeHead(404).end(); return; }
  if (q.url!.includes(wrong || '\n')) { const x = Buffer.from(b); x[x.length - 1]! ^= 1; r.end(x); return; }
  r.writeHead(200, { 'content-length': b.length }); const now = q.url!.includes(once || '\n'); if (now) once = ''; if (now || q.url!.includes(cut || '\n')) { r.write(b.subarray(0, 40)); setTimeout(() => r.destroy(), 20); return; } r.end(b);
});
before(async () => { await new Promise<void>((ok) => npm.listen(0, '127.0.0.1', ok)); from = `http://127.0.0.1:${(npm.address() as AddressInfo).port}/`; });
after(() => { npm.close(); npm.closeAllConnections(); rmSync(TOP, { recursive: true, force: true }); });
// A package as npm packs it, and its line in a lock
function pack(name: string, version: string, its: Record<string, string>, more: object = {}): [string, object] {
  const dir = join(TOP, `pack${++n}`), url = `/${name}/-/${version}.tgz`;
  for (const [f, text] of Object.entries({ 'package.json': JSON.stringify({ name, version, type: 'module' }), ...its })) { mkdirSync(join(dir, 'package', f, '..'), { recursive: true }); writeFileSync(join(dir, 'package', f), text); }
  execFileSync('tar', ['-czf', join(dir, 'x.tgz'), '-C', dir, 'package']); const b = readFileSync(join(dir, 'x.tgz')); files.set(url, b);
  return [`node_modules/${name}`, { version, resolved: `https://registry.npmjs.org${url}`, integrity: `sha512-${createHash('sha512').update(b).digest('base64')}`, ...more }];
}
const LOG = join(TOP, 'called');
const lockOf = (version: string, starts = true) => JSON.stringify({ packages: Object.fromEntries([['', {}],
  pack('@getpaseo/cli', version, { 'bin/paseo': `import { appendFileSync } from 'node:fs'; const a = process.argv.slice(2).join(' '); if (a === '--version') console.log('${version}'); else { appendFileSync(${JSON.stringify(LOG)}, '${version} ' + a + '\\n'); if (a.startsWith('daemon status')) console.log(JSON.stringify({ localDaemon: 'running', daemonNode: process.execPath })); else if (a.startsWith('daemon start') && !${starts}) process.exit(1); }\n` }),
  pack('esbuild', '1.0.0', { 'a.js': 'x' }), pack('esbuild', '0.9.0', { 'old.js': 'x' }).map((x, i) => (i ? x : 'node_modules/esbuild/node_modules/inner')) as [string, object],
  pack(`@esbuild/${HERE}`, '1.0.0', { 'bin/esbuild': 'x' }, { optional: true, os: [SYS.os], cpu: [SYS.cpu] }), pack('@esbuild/aix-ppc64', '1.0.0', {}, { optional: true, os: ['aix'], cpu: ['ppc64'] }),
  pack(`@anthropic-ai/claude-agent-sdk-${HERE}`, '1.0.0', {}, { optional: true, os: [SYS.os], cpu: [SYS.cpu] }), pack('bun', '1.0.0', {}), pack(`@oven/bun-${HERE}`, '1.0.0', { 'bin/bun': 'x' }, { optional: true, os: [SYS.os], cpu: [SYS.cpu] })]) });
const calls = () => { try { return readFileSync(LOG, 'utf8').trim().split('\n'); } catch { return []; } }, fresh = () => { asked.length = 0; cut = once = wrong = ''; rmSync(LOG, { force: true }); };
const soon = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 25)); assert.ok(f()); };

test('from the real lock: all that must be there, esbuild and speech for this system, never the agent program', () => {
  const lock = readFileSync(join(import.meta.dirname, 'linux/tools/package-lock.json'), 'utf8');
  for (const [os, cpu] of [['darwin', 'arm64'], ['darwin', 'x64'], ['linux', 'arm64'], ['linux', 'x64']] as const) {
    const has = partsOf(lock, { os, cpu }).map((p) => p.path.slice(13)), odd = has.filter((p) => new RegExp(`-?(darwin|linux|win32|musl)-?`).test(p) || /^bun|oven/.test(p));
    assert.deepEqual(odd.sort(), [`@esbuild/${os}-${cpu}`, `sherpa-onnx-${os}-${cpu}`]); assert.ok(has.includes('@getpaseo/server') && has.includes('node-pty'));
    const more = partsOf(lock, { os, cpu }, true).map((p) => p.path.slice(13)).filter((p) => !has.includes(p)); assert.deepEqual(more, [`@oven/bun-${os}-${cpu === 'arm64' ? 'aarch64' : cpu}`, 'bun']);
  }
  const bad = (more: object, path = 'node_modules/a') => () => partsOf(JSON.stringify({ packages: { [path]: { resolved: 'https://registry.npmjs.org/a.tgz', integrity: `sha512-${'a'.repeat(86)}==`, ...more } } }), SYS);
  bad({})(); assert.throws(bad({ resolved: 'https://evil.example/a.tgz' })); assert.throws(bad({ integrity: 'sha1-x' })); assert.throws(bad({}, 'node_modules/../../x')); assert.throws(bad({}, '../x'));
});
test('it comes whole, starts on the given Node, and a second run fetches nothing', async () => {
  fresh(); const lock = lockOf('1.2.3'), to = join(TOP, 'whole', idOf(lock)), seen: number[] = []; await getEngine({ lock, to, from, step: (x) => seen.push(x) });
  assert.equal(execFileSync(join(to, 'bin/paseo'), ['--version'], { env: { PATH: '/usr/bin:/bin', BAKERY_NODE: process.execPath }, encoding: 'utf8' }).trim(), '1.2.3', 'with no node on the PATH');
  symlinkSync(join(to, 'bin/paseo'), join(TOP, 'linked')); assert.equal(execFileSync(join(TOP, 'linked'), ['--version'], { env: { PATH: '/usr/bin:/bin', BAKERY_NODE: process.execPath }, encoding: 'utf8' }).trim(), '1.2.3', 'by a link to it');
  assert.ok(existsSync(join(to, 'node_modules/esbuild/node_modules/inner/old.js')) && existsSync(join(to, `node_modules/@esbuild/${HERE}/bin/esbuild`))); assert.ok(!asked.some((u) => /claude|aix|bun/.test(u)), asked.join());
  assert.deepEqual(readdirSync(join(to, '..')), [idOf(lock)], 'nothing is left beside it'); assert.equal(seen.at(-1), 1); assert.deepEqual(seen, [...seen].sort((a, b) => a - b));
  fresh(); await getEngine({ lock, to, from }); assert.equal(asked.length, 0);
});
test('a wrong file, a cut download and no network leave no engine, and the next try goes on', async () => {
  const lock = lockOf('1.2.4'), to = join(TOP, 'broken', idOf(lock)), go = () => getEngine({ lock, to, from });
  fresh(); wrong = '/esbuild/-/1.0.0'; await assert.rejects(go(), (e: any) => e.what === 'sum'); assert.ok(!existsSync(to));
  fresh(); cut = '/esbuild/-/1.0.0'; await assert.rejects(go(), (e: any) => e.what === 'net'); assert.ok(!existsSync(to));
  await assert.rejects(getEngine({ lock, to, from: 'http://127.0.0.1:1/' }), (e: any) => e.what === 'net'); assert.ok(!existsSync(to));
  const box = `${to}.part`, had = readdirSync(box); assert.ok(had.length); writeFileSync(join(box, had[0]!), 'spoilt meanwhile');
  fresh(); await go(); assert.ok(existsSync(to)); assert.ok(asked.length < 5 && asked.length >= 2, `only what was missing or spoilt: ${asked.join()}`); assert.ok(!existsSync(box));
  const other = lockOf('1.2.5').replace('"version":"1.2.5"', '"version":"9.9.9"'); await assert.rejects(getEngine({ lock: other, to: join(TOP, 'broken/other'), from }), /Paseo says it is 1\.2\.5/); assert.ok(!existsSync(join(TOP, 'broken/other')), 'one that is not what the lock says is not used');
});
test('a download that breaks once is fetched again by itself, and only that file', async () => {
  fresh(); once = '/esbuild/-/1.0.0'; const lock = lockOf('1.2.6'), to = join(TOP, 'again', idOf(lock)); await getEngine({ lock, to, from }); assert.ok(existsSync(to));
  assert.equal(asked.filter((u) => u === '/esbuild/-/1.0.0.tgz').length, 2, asked.join()); assert.equal(asked.length, new Set(asked).size + 1);
});
const bench = (lock: string, more: Partial<OwnNeed> = {}) => {
  const dir = more.dir ?? join(TOP, `own${++n}`, 'engine'), w = { idle: true, begun: 0 };
  return { w, dir, own: ownEngine({ dir, home: more.home ?? join(dir, '../none'), lock, node: process.execPath, path: '/usr/bin:/bin', apps: [join(dir, '../Apps')], from, env: () => ({ PATH: '/usr/bin:/bin', BAKERY_NODE: process.execPath }), idle: async () => w.idle, begin: () => { w.begun++; }, ...more }) };
};
test('nothing comes before the press; one that broke off goes on with the next press', async () => {
  fresh(); const lock = lockOf('2.0.0'), a = bench(lock); assert.equal(await a.own.tend(), true); assert.ok(!existsSync(a.dir) && !a.own.mine() && !asked.length);
  cut = '/esbuild/-/1.0.0'; a.own.start(); a.own.start(); await soon(() => !!a.own.how()?.error); assert.equal(a.w.begun, 0); assert.equal(await a.own.tend(), true); assert.ok(!a.own.mine(), 'half fetched is not used');
  cut = ''; a.own.start(); await soon(() => a.own.mine()); assert.equal(a.own.how(), null); await soon(() => a.w.begun === 1); assert.equal(readlinkSync(join(a.dir, 'current')), idOf(lock));
});
test('a new release fetches its engine beside the old one, switches while no agent works, then the old one goes', async () => {
  const one = lockOf('3.0.0'), a = bench(one); a.own.start(); await soon(() => a.own.mine()); fresh();
  const two = lockOf('3.1.0'), b = bench(two, { dir: a.dir }); b.w.idle = false; assert.equal(await b.own.tend(), false); assert.equal(readlinkSync(join(a.dir, 'current')), idOf(one), 'an agent works: not now'); assert.deepEqual(calls(), []); assert.ok(b.own.mine());
  b.w.idle = true; assert.equal(await b.own.tend(), true); assert.deepEqual(readdirSync(a.dir).sort(), [idOf(two), 'current'].sort()); assert.equal(readlinkSync(join(a.dir, 'current')), idOf(two));
  assert.deepEqual(calls(), ['3.0.0 daemon status --json', '3.0.0 daemon stop --json', '3.1.0 daemon start --timeout 60 --json']);
  fresh(); const c = bench(lockOf('3.2.0', false), { dir: a.dir }); await assert.rejects(c.own.tend()); assert.equal(readlinkSync(join(a.dir, 'current')), idOf(two), 'one that does not start is taken back'); assert.equal(calls().at(-1), '3.1.0 daemon start --timeout 60 --json'); assert.equal(await c.own.tend(), true, 'and not tried again and again');
  fresh(); const net = bench(lockOf('3.3.0'), { dir: a.dir, from: 'http://127.0.0.1:1/' }); await assert.rejects(net.own.tend()); assert.equal(readlinkSync(join(a.dir, 'current')), idOf(two)); assert.deepEqual(calls(), [], 'no network: the old one works on');
});
test('a new engine that moves the chats and then does not start leaves them as they were; one that starts keeps what it moved', async () => {
  const home = join(TOP, 'home'); mkdirSync(join(home, 'agents/shop'), { recursive: true }); writeFileSync(join(home, 'agents/shop/a.json'), 'a chat'); writeFileSync(join(home, 'paseo.db'), 'lines'); mkdirSync(join(home, 'worktrees')); writeFileSync(join(home, 'worktrees/w'), 'work');
  const one = lockOf('5.0.0'), a = bench(one, { home }); a.own.start(); await soon(() => a.own.mine());
  const moves = (starts: boolean) => async (bin: string, args: string[]) => { const v = readlinkSync(join(bin, '../..')); if (args[1] === 'status') return JSON.stringify({ localDaemon: 'running', daemonNode: process.execPath });
    if (args[1] === 'start' && !v.startsWith('5.0.0')) { renameSync(join(home, 'agents'), join(home, 'agents.migrated')); writeFileSync(join(home, 'paseo.db'), 'lines and chats'); writeFileSync(join(home, 'worktrees/w'), 'more work'); if (!starts) throw new Error('no start'); } return ''; };
  const b = bench(lockOf('5.1.0'), { dir: a.dir, home, call: moves(false) }); await assert.rejects(b.own.tend(), /no start/); assert.equal(readlinkSync(join(a.dir, 'current')), idOf(one));
  assert.deepEqual(readdirSync(home).sort(), ['agents', 'paseo.db', 'worktrees']); assert.deepEqual(['agents/shop/a.json', 'paseo.db', 'worktrees/w'].map((f) => readFileSync(join(home, f), 'utf8')), ['a chat', 'lines', 'more work']);
  const c = bench(lockOf('5.2.0'), { dir: a.dir, home, call: moves(true) }); assert.equal(await c.own.tend(), true); assert.deepEqual(readdirSync(home).sort(), ['agents.migrated', 'paseo.db', 'worktrees']); assert.equal(readFileSync(join(home, 'paseo.db'), 'utf8'), 'lines and chats');
});
test('a Paseo of the person’s own goes first: nothing is fetched, and ours goes once it does not run', async () => {
  const apps = join(TOP, 'Apps'), bin = join(TOP, 'bin'); mkdirSync(join(apps, 'Paseo.app'), { recursive: true }); mkdirSync(bin); writeFileSync(join(bin, 'paseo'), ''); chmodSync(join(bin, 'paseo'), 0o755);
  assert.deepEqual([theirs('/usr/bin', [apps]), theirs(bin, []), theirs('/usr/bin', [TOP]), theirs(`${TOP}/e/current/bin`, [], join(TOP, 'e'))], [true, true, false, false]);
  fresh(); const lock = lockOf('4.0.0'), x = bench(lock, { apps: [apps] }); x.own.start(); assert.equal(x.own.how(), null); assert.equal(asked.length, 0); assert.ok(!existsSync(x.dir));
  const a = bench(lock); a.own.start(); await soon(() => a.own.mine());
  const later = bench(lock, { dir: a.dir, path: `/usr/bin:${bin}:${join(a.dir, 'current/bin')}` }); assert.equal(later.own.mine(), false); assert.equal(await later.own.tend(), false); assert.ok(existsSync(a.dir), 'ours still runs: it works on');
  const gone = bench(lock, { dir: a.dir, path: bin, call: async () => '{"localDaemon":"stopped"}' }); assert.equal(await gone.own.tend(), true); assert.ok(!existsSync(a.dir));
});
