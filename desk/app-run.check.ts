// node --test desk/app-run.check.ts: the server part of an app is a process that answers by line, and one that is broken, slow or endless is ended. With no fence none starts.
// These run without the fence, with a lock given by hand; the walls themselves are tried in desk/e2e/app-walls.mjs, which cannot run inside a fence.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { locked, lockOf, runner } from './app-run.ts';
import { NO_USERNS } from './engine/server/wall.ts';

const APP = `import { createInterface } from 'node:readline'; import { writeFileSync } from 'node:fs';
createInterface({ input: process.stdin }).on('line', (l) => { const { n, call, args } = JSON.parse(l), say = (m) => console.log(JSON.stringify({ n, ...m }));
  if (call === 'echo') say({ ok: true, data: args }); if (call === 'env') say({ ok: true, data: Object.keys(process.env) }); if (call === 'pid') say({ ok: true, data: process.pid }); if (call === 'bad') say({ ok: false, error: 'no such thing' });
  if (call === 'noise') console.log('hello'); if (call === 'huge') console.log('x'.repeat(3e6)); if (call === 'die') throw new Error('oops'); });`;
const ask = async () => null;
const free = async () => ({ wrap: ['/usr/bin/env'], env: { PATH: '/usr/bin:/bin' } });
const setup = async (go: (at: { id: string; dir: string; files: string; run: string; ask: (name: string, args: unknown) => Promise<unknown> }, dir: string) => Promise<void>) => { const d = mkdtempSync(join(tmpdir(), 'app-run-')), dir = join(d, 'code'), files = join(d, 'data', 'app-data', 'acme.one', 'files'); mkdirSync(dir); mkdirSync(files, { recursive: true }); writeFileSync(join(dir, 'server.mjs'), APP); try { await go({ id: 'acme.one', dir, files, run: 'server.mjs', ask }, d); } finally { rmSync(d, { recursive: true, force: true }); } };

test('it starts with its first call, answers each, and stays the same process until it is idle or stopped', () => setup(async (at) => {
  const r = runner(free, { call: 5000, idle: 150 }); assert.deepEqual(await Promise.all([1, 2, 3].map((x) => r.call(at, 'echo', { x }))), [{ x: 1 }, { x: 2 }, { x: 3 }]); const pid = await r.call(at, 'pid', null) as number; assert.equal(await r.call(at, 'pid', null), pid);
  await assert.rejects(r.call(at, 'bad', null), /no such thing/); assert.ok(!(await r.call(at, 'env', null) as string[]).some((k) => /HOME|KEY|TOKEN|BAKERY|PASEO/.test(k)), 'none of the desk\'s variables');
  await new Promise((y) => setTimeout(y, 500)); assert.throws(() => process.kill(pid, 0), 'idle, it is gone'); const next = await r.call(at, 'pid', null) as number; assert.notEqual(next, pid); r.stop('acme.one'); await new Promise((y) => setTimeout(y, 100)); assert.throws(() => process.kill(next, 0));
}));
test('it asks the desk on a line of its own, many at once, and hears a no as an error; the line ends with it', () => setup(async (at) => {
  writeFileSync(join(at.dir, 'server.mjs'), `import { createInterface } from 'node:readline'; import { writeSync } from 'node:fs'; createInterface({ input: process.stdin }).on('line', async (l) => { const { n, call } = JSON.parse(l), say = (data) => console.log(JSON.stringify({ n, ok: true, data })); if (call === 'raw') { writeSync(3, 'x\\n'); return; }
    say(await Promise.all([bakery.fetch('https://a.example/', { method: 'POST' }), bakery.fetch({ at: 'own' }, { bytes: true }), bakery.fetch('no')].map((p) => p.then((a) => [a.status, a.ok, String(a.body)], (e) => e.message)))); });`);
  const heard: unknown[] = [], r = runner(free, { call: 3000, idle: 5000 }), more = { ...at, ask: async (what: string, args: any) => { heard.push([what, args]); if (args.url === 'no') throw new Error('Not granted'); return args.at ? { status: 404, body: 'aGk=' } : { status: 200, body: 'é\n' }; } };
  assert.deepEqual(await r.call(more, 'go', null), [[200, true, 'é\n'], [404, false, 'hi'], 'Not granted']); assert.deepEqual(heard[0], ['fetch', { method: 'POST', url: 'https://a.example/' }]); await assert.rejects(r.call(more, 'raw', null), /no question/); r.end();
}));
test('noise, a line without end, a fall and silence each end it, and the next call has a new one; one that falls again and again is left', () => setup(async (at) => {
  const r = runner(free, { call: 400, idle: 5000 }); await assert.rejects(r.call(at, 'noise', null), /no answer/); await assert.rejects(r.call(at, 'huge', null), /too much/); await assert.rejects(r.call(at, 'die', null), /oops/); await assert.rejects(r.call(at, 'nothing', null), /did not answer/);
  assert.equal(await r.call(at, 'echo', 'still'), 'still'); await assert.rejects(r.call(at, 'noise', null)); await assert.rejects(r.call(at, 'echo', 1), /again and again/); r.end();
}));
test('no fence, no start: its file never runs', () => setup(async (at) => {
  writeFileSync(join(at.dir, 'server.mjs'), `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(join(at.files, 'ran'))}, 'x');`);
  const r = runner(async () => { throw new Error('No fence on this system: it does not start'); }); await assert.rejects(r.call(at, 'echo', 1), /does not start/); assert.ok(!existsSync(join(at.files, 'ran')));
  // Inside a fence macOS starts no second one, so there the real lock is the thing that is missing.
  if (process.env.BAKERY_FENCE && process.platform === 'darwin') { const real = runner((dir, files) => locked(dir, files, join(files, '../../..'), 47999)); await assert.rejects(real.call(at, 'echo', 1), /fence did not start|not permitted/); assert.ok(!existsSync(join(at.files, 'ran'))); }
}));
test('behind a wall that is not Seatbelt no app starts, also when that wall works for agents', () => setup(async (at) => {
  for (const kind of ['bwrap', ''] as const) assert.throws(() => lockOf(at.dir, at.files, join(at.files, '../../..'), 47999, { kind, why: '', bin: '/usr/bin/bwrap' }), { message: 'Not started: apps with their own program need macOS for now.' }, kind);
  assert.throws(() => lockOf(at.dir, at.files, join(at.files, '../../..'), 47999, { kind: 'bwrap', why: NO_USERNS, bin: '/usr/bin/bwrap' }), { message: NO_USERNS }, 'the wall’s own reason comes first');
}));
test('the rules of the lock are ones macOS takes', { skip: process.platform !== 'darwin' }, () => setup(async (at, dir) => {
  const home = process.env.HOME; process.env.HOME = join(dir, 'home'); mkdirSync(process.env.HOME); let l: ReturnType<typeof lockOf>; try { l = lockOf(at.dir, at.files, join(at.files, '../../..'), 47999); } finally { process.env.HOME = home; }
  const say = (wrap: readonly string[]) => spawnSync(wrap[0]!, [...wrap.slice(1), '/usr/bin/true'], { encoding: 'utf8' }).stderr;
  const broken = [...l.wrap]; broken[2] += '\n(deny no-such-thing)'; assert.match(say(broken), /no-such-thing|unbound/, 'the control: a rule it does not know is told'); assert.match(say(l.wrap), /^$|sandbox_apply/, 'read, and refused only for being inside another');
}));
