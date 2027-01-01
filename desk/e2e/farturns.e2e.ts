// Two throwaway engines, one connected to the other: what a turn changed in a folder of the other machine, as its engine tells it. A file that had changes
// at the start is told against its text then; a new one, a secret by its name only, one the edit tools showed not at all; the commit made has its files and diff.
// No agent and no desk: the folder is changed as a turn's commands would. Engines on 48311 and 48312. node desk/e2e/farturns.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const DIR = mkdtempSync(join(tmpdir(), 'desk-farturns-')), env = (h: string) => ({ ...process.env, PASEO_HOME: join(DIR, h) });
const paseo = (h: string, cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }) || 'null');
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const engine = (h: string) => execFileSync('paseo', ['daemon', 'start', '--home', join(DIR, h), '--timeout', '90'], { env: env(h), stdio: 'ignore', timeout: 120000 });
const halt = (h: string) => { try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it was not running */ } };
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd, stdio: 'ignore' });
try {
  for (const [h, port] of [['here', '48311'], ['there', '48312']] as const) {
    const toy = join(DIR, `${h}-files`, 'toy'); mkdirSync(toy, { recursive: true }); mkdirSync(join(DIR, h), { recursive: true });
    writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } }));
    writeFileSync(join(toy, 'where.txt'), `${h}\n`); writeFileSync(join(toy, 'c.txt'), 'see\n');
    git(toy, 'init', '-q', '-b', 'main'); git(toy, 'add', '.'); git(toy, 'commit', '-qm', 'first');
    engine(h);
  }
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:48312', '--label', 'Shed');
  Object.assign(process.env, env('here'), { PASEO_WS: '48311' });
  const { hosts } = await import('../paseo-link.ts'), { changedThere, commitThere, shotThere } = await import('../turns.ts');
  let host = '';
  for (let i = 0; i < 120 && !host; i++) { host = (await hosts().catch(() => null))?.list.find((x) => x.label === 'Shed' && x.online)?.id ?? ''; if (!host) await nap(500); }
  assert.ok(host, 'the other machine is there');
  const toy = join(DIR, 'there-files', 'toy');
  writeFileSync(join(toy, 'where.txt'), 'there\nbefore the turn\n');   // changes it had at the start
  const a = await shotThere(toy, host);
  assert.ok(a && a.head && a.files['where.txt']?.text === 'there\nbefore the turn\n', 'the start: its commit, and the text of a file with changes');
  writeFileSync(join(toy, 'where.txt'), 'there\nbefore the turn\nin the turn\n');
  writeFileSync(join(toy, 'new.txt'), 'n\nn\n'); writeFileSync(join(toy, '.env'), 'TOKEN=not-a-real-one\n'); writeFileSync(join(toy, 'c.txt'), 'see\nsaw\n');
  writeFileSync(join(toy, 'd.txt'), 'dee\n'); git(toy, 'add', 'd.txt'); git(toy, 'commit', '-qm', 'add d');
  const b = (await shotThere(toy, host))!, c = await changedThere(a, b, host, new Set(['c.txt']));
  assert.deepEqual(c.files.sort((x, y) => x.path.localeCompare(y.path)), [{ path: '.env', plus: 0, minus: 0, secret: true }, { path: 'new.txt', plus: 2, minus: 0 }, { path: 'where.txt', plus: 1, minus: 0 }]);
  assert.match(c.diffs['where.txt']!, /^\+in the turn$/m);
  assert.equal(c.diffs['.env'], undefined, 'a secret has no diff');
  assert.deepEqual(c.commits.map((x) => [x.subject, x.files]), [['add d', [{ path: 'd.txt', plus: 1, minus: 0 }]]]);
  assert.match(await commitThere(b.root, c.commits[0]!.sha, 'd.txt', host), /^\+dee$/m);
  console.log('FARTURNS OK');
  process.exitCode = 0;
} finally { halt('here'); halt('there'); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
process.exit();
