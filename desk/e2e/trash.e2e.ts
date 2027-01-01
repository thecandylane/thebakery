// A throwaway engine and a desk of its own: a space of this Mac deleted with a changed, an untracked and a staged file goes to the project's Trash, through the
// desk's own routes, and comes back byte for byte; what git ignores is named before and not kept. No agent. Engine on 48393, desk on 48394. node desk/e2e/trash.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-trash-'))), PORT = '48394', B = `http://127.0.0.1:${PORT}`, env = { ...process.env, PASEO_HOME: join(DIR, 'here') };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 90): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`no ${what}`); await nap(500); } };
const get = async (p: string): Promise<any> => (await fetch(B + p)).json();
const git = (op: string, id: string, ...args: unknown[]): Promise<any> => fetch(`${B}/live/git`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify({ op, id, args }) }).then((r) => r.json());
const sh = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
function files(dir: string, at = dir, out: Record<string, string> = {}): Record<string, string> {
  for (const n of readdirSync(at)) { const f = join(at, n), r = relative(dir, f); if (n === '.git' || r === 'node_modules') continue; if (lstatSync(f).isDirectory()) files(dir, f, out); else out[r] = `${(lstatSync(f).mode & 0o777).toString(8)} ${readFileSync(f).toString('base64')}`; }
  return out;
}
let desk: ReturnType<typeof spawn> | null = null;
try {
  const toy = join(DIR, 'files', 'toy'); mkdirSync(toy, { recursive: true }); mkdirSync(join(DIR, 'here'));
  writeFileSync(join(DIR, 'here', 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:48393', relay: { enabled: false } } }));
  writeFileSync(join(toy, 'a.txt'), 'one\n'); writeFileSync(join(toy, 's.txt'), 's\n'); writeFileSync(join(toy, '.gitignore'), 'node_modules/\n');
  sh(toy, 'init', '-q', '-b', 'main'); sh(toy, 'add', '.'); sh(toy, 'commit', '-qm', 'first');
  execFileSync('paseo', ['daemon', 'start', '--home', join(DIR, 'here'), '--timeout', '90'], { env, stdio: 'ignore', timeout: 120000 });
  execFileSync('paseo', ['project', 'create', '.', '--json'], { cwd: toy, env, stdio: 'ignore', timeout: 120000 });
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env, DESK_TEST: '1', PORT, PASEO_WS: '48393', DESK_FILES: join(DIR, 'desk') } });
  await until(async () => (await get('/live/state')).projects.some((p: any) => p.id === 'toy'), 'project');
  const made = await git('worktreeAdd', 'toy', 'feature');
  assert.ok(made.ok, JSON.stringify(made));
  const { id, path } = made.data, ws = realpathSync(path);
  writeFileSync(join(ws, 'a.txt'), 'one\nchanged\n'); writeFileSync(join(ws, 'u.bin'), Buffer.from([0, 255, 7, 13, 10]));
  writeFileSync(join(ws, 's.txt'), 'staged\n'); sh(ws, 'add', 's.txt');
  mkdirSync(join(ws, 'node_modules')); writeFileSync(join(ws, 'node_modules', 'x.js'), 'x\n');
  const before = { files: files(ws), status: sh(ws, 'status', '--porcelain=v1', '-z', '--untracked-files=all'), staged: sh(ws, 'diff', '--cached') };
  assert.deepEqual((await git('ignored', id)).data, ['node_modules/'], 'what will not be kept, named before');
  assert.equal((await git('worktreeRemove', 'toy', id, false)).error, 'has changes');
  const gone = await git('worktreeRemove', 'toy', id, true);
  assert.ok(gone.ok && gone.data?.trash, JSON.stringify(gone));
  assert.equal(existsSync(ws), false);
  const list = (await git('trash', 'toy')).data;
  assert.deepEqual(list.map((e: any) => [e.name, e.branch, e.files]), [['feature', 'feature', 3]]);
  const back = await git('trashBack', 'toy', list[0].id);
  assert.ok(back.ok, JSON.stringify(back));
  assert.equal(realpathSync(back.data.path), ws);
  assert.deepEqual({ files: files(ws), status: sh(ws, 'status', '--porcelain=v1', '-z', '--untracked-files=all'), staged: sh(ws, 'diff', '--cached') }, before, 'byte for byte, staged as it was');
  assert.equal(existsSync(join(ws, 'node_modules')), false);
  assert.deepEqual((await git('trash', 'toy')).data, []);
  console.log('TRASH E2E OK');
} finally {
  desk?.kill();
  try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, 'here')], { env, stdio: 'ignore', timeout: 60000 }); } catch { /* it was not running */ }
  await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit();
