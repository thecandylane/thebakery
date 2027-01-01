// The watcher of the Linux trials (desk/linux/trial-lima.sh), with a stand-in limactl: no virtual machine is needed.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const LIMA = resolve(import.meta.dirname, 'linux/trial-lima.sh');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
function place(t: { after(f: () => void): void }) {
  const dir = mkdtempSync(join(tmpdir(), 'trial-watch-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'vm')); writeFileSync(join(dir, 'limactl'), `#!/bin/sh
cd "${dir}/vm"; case "$*" in *list*) for f in *; do [ ! -e "$f" ] || echo "$f $(cat "$f")"; done ;; *stop*) for m; do :; done; echo Stopped > "$m" ;; esac
`); chmodSync(join(dir, 'limactl'), 0o755);
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, WATCH_STEP: '0.3', LIMA_SH: LIMA };
  const script = (end: string) => `. "$LIMA_SH"; watch "${dir}/words" "${dir}/run" bakery-trial-a; ${end}`;
  return { dir, env, script, set: (m: string, s: string) => writeFileSync(join(dir, 'vm', m), `${s}\n`), is: (m: string) => readFileSync(join(dir, 'vm', m), 'utf8').trim(), words: () => readFileSync(join(dir, 'words'), 'utf8') };
}
async function killed(p: ReturnType<typeof place>) {
  const c = spawn('sh', ['-c', p.script('echo on; while :; do sleep 0.2; done')], { env: p.env, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => c.stdout.once('data', r)); const gone = new Promise((r) => c.once('exit', r)); c.kill('SIGKILL'); await gone;
}

test('after a good end the watcher touches nothing, also no machine of the same name', async (t) => {
  const p = place(t); const r = spawnSync('sh', ['-c', p.script(`over 0 "${p.dir}/run"`)], { env: p.env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
  p.set('bakery-trial-a', 'Running'); p.set('bakery-trial-b', 'Running'); await wait(4000);
  assert.equal(p.is('bakery-trial-a'), 'Running'); assert.equal(p.is('bakery-trial-b'), 'Running'); assert.equal(p.words(), '');
});
test('a killed run: its own machine is stopped, another trial\'s is not', async (t) => {
  const p = place(t); p.set('bakery-trial-a', 'Running'); p.set('bakery-trial-b', 'Running'); await killed(p); await wait(5000);
  assert.equal(p.is('bakery-trial-a'), 'Stopped'); assert.equal(p.is('bakery-trial-b'), 'Running'); assert.match(p.words(), /none of its machines runs/);
});
test('a killed run and then a new one: the old watcher leaves the new run\'s machine', async (t) => {
  const p = place(t); await killed(p); writeFileSync(join(p.dir, 'run'), '1\n'); p.set('bakery-trial-a', 'Running'); await wait(4000);
  assert.equal(p.is('bakery-trial-a'), 'Running'); assert.equal(p.words(), '');
});
