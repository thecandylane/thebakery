// node --test desk/engine/heavy.check.ts: heavy jobs wait for each other, and one that hangs is ended from outside with all it started, also when heavy itself is killed.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { HEAVY } from './server/heavy.ts';

const dir = mkdtempSync(join(tmpdir(), 'heavy-')), heavy = join(dir, 'heavy'), lock = join(dir, 'lock'), log = join(dir, 'log');
writeFileSync(heavy, HEAVY, { mode: 0o755 }); writeFileSync(lock, '');
const { BK_HEAVY: _in, ...own } = process.env, env = { ...own, BK_HEAVY_LOCK: lock };
const ended = (c: ReturnType<typeof spawn>) => new Promise<number | null>((r) => c.on('close', r));
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const until = async (what: string, f: () => unknown) => { for (const end = Date.now() + 8000; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (f()) return; assert.fail('waited for ' + what); };
// ignores a polite end, as a hung test does, and has a child of its own
const hang = (to: string) => [process.execPath, '-e', `process.on('SIGTERM', () => {}); const c = require('child_process').spawn(process.execPath, ['-e', "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)"]); require('fs').writeFileSync(${JSON.stringify(to)}, process.pid + ' ' + c.pid); for (;;) {}`];
const pids = (f: string) => readFileSync(f, 'utf8').split(' ').map(Number);
test.after(() => rmSync(dir, { recursive: true, force: true }));

test('queue: a second heavy job starts when the first has ended, and so does one behind lockf', { timeout: 20_000 }, async () => {
  const job = (n: string) => ['/bin/sh', '-c', `echo ${n}+ >> ${log}; sleep 0.5; echo ${n}- >> ${log}`];
  await Promise.all([ended(spawn(heavy, job('a'), { env })), ended(spawn(heavy, ['30', ...job('b')], { env })), ended(spawn('lockf', ['-k', lock, ...job('c')], { env }))]);
  const l = readFileSync(log, 'utf8').trim().split('\n'); assert.equal(l.length, 6);
  for (let i = 0; i < 6; i += 2) assert.equal(l[i]!.replace('+', '-'), l[i + 1], l.join(' '));
  assert.equal(spawnSync(heavy, [heavy, 'true'], { env, timeout: 5000 }).status, 0, 'a heavy job inside one does not wait for itself');
});
test('limit: the whole group is killed after that long, the lock is free, and the job\'s own end is passed on', { timeout: 20_000 }, async () => {
  const f = join(dir, 'p1'), r = spawnSync(heavy, ['1', ...hang(f)], { env, encoding: 'utf8' });
  assert.equal(r.status, 124); assert.match(r.stderr, /stopped after 1 s/);
  await until('both gone', () => pids(f).every((p) => !alive(p)));
  assert.equal(spawnSync(heavy, ['/bin/sh', '-c', 'exit 7'], { env, timeout: 5000 }).status, 7);
  assert.equal(spawnSync(heavy, ['/no/such'], { env, timeout: 5000 }).status, 127);
});
test('room: a job stands still for a moment twice a second, all of its group, and goes on', { timeout: 20_000 }, async () => {
  const f = join(dir, 'gaps'), busy = `const end = Date.now() + 3000; let at = performance.now(), n = 0; while (Date.now() < end) { const t = performance.now(); if (t - at > 35) n++; at = t; } require('fs').appendFileSync(${JSON.stringify(f)}, n + ' ');`;
  const r = spawnSync(heavy, ['15', '/bin/sh', '-c', '"$0" -e "$1" & "$0" -e "$1"; wait; exit 5', process.execPath, busy], { env, encoding: 'utf8' });
  assert.equal(r.status, 5, r.stderr); const gaps = readFileSync(f, 'utf8').trim().split(' ').map(Number);
  assert.equal(gaps.length, 2); assert.ok(gaps.every((n) => n >= 3), `pauses seen in 3 s: ${gaps}`);
});
test('room: a program that takes a group of its own while the job stands still is woken with the others', { timeout: 30_000 }, () => {
  const many = `const { spawn } = require('child_process'), open = new Set(), end = Date.now() + 6000; let left = 6;
    const one = () => { if (Date.now() > end) { if (!--left) done(); return; } const c = spawn('/usr/bin/true', [], { detached: true, stdio: 'ignore' }), t = setTimeout(one, 2000); open.add(c.pid); c.on('exit', () => { clearTimeout(t); if (open.delete(c.pid)) one(); }); };
    const done = () => { console.log(open.size); for (const p of open) process.kill(p, 'SIGKILL'); process.exit(0); }; for (let i = 0; i < 6; i++) one();`;
  const r = spawnSync(heavy, ['25', process.execPath, '-e', many], { env, encoding: 'utf8' }); assert.equal(r.stdout.trim(), '0', 'programs that stand still for good ' + r.stderr);
});
test('limit: a job does not outlive heavy that was killed', { timeout: 20_000 }, async () => {
  for (const how of ['SIGKILL', 'SIGTERM'] as const) {
    const f = join(dir, how), c = spawn(heavy, ['60', ...hang(f)], { env }), end = ended(c);
    await until('its start', () => existsSync(f) && readFileSync(f, 'utf8').includes(' ')); c.kill(how); await end;
    await until('both gone after ' + how, () => pids(f).every((p) => !alive(p)));
  }
});
