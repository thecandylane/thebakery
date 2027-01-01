// The Trash, on throwaway repos: a space deleted with its changes comes back byte for byte, staged and not; what git ignores is not kept; a space whose work
// cannot be kept is not deleted; the Trash empties, and forgets after 30 days. node --test node/trash.check.ts
process.env.GIT_CONFIG_GLOBAL = '/dev/null'; process.env.GIT_CONFIG_NOSYSTEM = '1';   // the owner's own git config never decides a result
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
const { worktreeRemove } = await import('./git.ts');
const trash = await import('./trash.ts');

const sh = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
function project(): { root: string; ws: string; tmp: string } {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'bakery-trash-check-'))), root = join(tmp, 'shop'), ws = join(tmp, 'shop-feature');
  mkdirSync(root); sh(root, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, 'a.txt'), 'one\ntwo\n'); writeFileSync(join(root, 'b.bin'), Buffer.from([0, 1, 2, 255, 254])); writeFileSync(join(root, 'staged.txt'), 'first\n');
  writeFileSync(join(root, '.gitignore'), 'node_modules/\n');
  sh(root, 'add', '-A'); sh(root, 'commit', '-qm', 'first');
  sh(root, 'worktree', 'add', '-q', '-b', 'feature', ws);
  return { root, ws, tmp };
}
function work(ws: string) {   // changed, untracked, staged (and changed again after), deleted, ignored, an executable, a link
  writeFileSync(join(ws, 'a.txt'), 'one\n2\nthree\r\n');
  writeFileSync(join(ws, 'u.dat'), Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 7919) % 256)));
  mkdirSync(join(ws, 'deep', 'er'), { recursive: true }); writeFileSync(join(ws, 'deep', 'er', 'x.txt'), 'deep\n');
  writeFileSync(join(ws, 'staged.txt'), 'staged\n'); sh(ws, 'add', 'staged.txt'); writeFileSync(join(ws, 'staged.txt'), 'staged\nand more\n');
  rmSync(join(ws, 'b.bin'));
  mkdirSync(join(ws, 'node_modules')); writeFileSync(join(ws, 'node_modules', 'big.js'), 'ignored\n');
  writeFileSync(join(ws, 'run.sh'), '#!/bin/sh\necho hi\n'); chmodSync(join(ws, 'run.sh'), 0o755);
  symlinkSync('a.txt', join(ws, 'link'));
}
// every file but .git and what is ignored: its bytes, or where a link points, and its mode
function files(dir: string, at = dir, out: Record<string, string> = {}): Record<string, string> {
  for (const n of readdirSync(at)) {
    const f = join(at, n), st = lstatSync(f), r = relative(dir, f);
    if (n === '.git' || r === 'node_modules') continue;
    if (st.isDirectory()) files(dir, f, out);
    else out[r] = `${(st.mode & 0o777).toString(8)} ${st.isSymbolicLink() ? `-> ${readlinkSync(f)}` : readFileSync(f).toString('base64')}`;
  }
  return out;
}
const state = (ws: string) => ({ files: files(ws), status: sh(ws, 'status', '--porcelain=v1', '-z', '--untracked-files=all'), staged: sh(ws, 'diff', '--cached', '--binary'), branch: sh(ws, 'branch', '--show-current') });

test('a space deleted with a changed, an untracked and a staged file comes back byte for byte; what git ignores is not kept and the question can say so', async () => {
  const { root, ws, tmp } = project();
  try {
    work(ws);
    assert.deepEqual(await trash.ignoredIn(ws), ['node_modules/']);
    const before = state(ws);
    await assert.rejects(worktreeRemove(root, ws, false), /has changes/);
    const r = await worktreeRemove(root, ws, true);
    assert.ok(r?.trash, 'kept');
    assert.equal(existsSync(ws), false, 'the space is gone');
    const l = await trash.list(root);
    assert.deepEqual(l.map((e) => [e.name, e.branch, e.files]), [['shop-feature', 'feature', 7]]);
    assert.ok(l[0]!.size > 4096, `its size: ${l[0]!.size}`);
    const back = await trash.bringBack(root, l[0]!.id);
    assert.deepEqual(back, { path: ws, branch: 'feature' });
    assert.deepEqual(state(ws), before, 'every file, every mode, the staged state and the branch');
    assert.equal(existsSync(join(ws, 'node_modules')), false, 'ignored files were not kept');
    assert.deepEqual(await trash.list(root), [], 'it left the Trash');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('when its work cannot all be kept, the space stays and says why', async () => {
  const { root, ws, tmp } = project();
  try {
    writeFileSync(join(ws, 'locked.txt'), 'x\n'); chmodSync(join(ws, 'locked.txt'), 0);
    await assert.rejects(worktreeRemove(root, ws, true), /^Error: Its changes could not be kept, so it stays: .*locked\.txt/);
    assert.equal(existsSync(join(ws, 'locked.txt')), true);
    assert.deepEqual(await trash.list(root), []);
    chmodSync(join(ws, 'locked.txt'), 0o644);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('one whose branch went on comes back on a new branch; the Trash empties; past 30 days it is gone', async () => {
  const { root, ws, tmp } = project();
  try {
    work(ws);
    const before = state(ws), { trash: id } = (await worktreeRemove(root, ws, true))!;
    writeFileSync(join(root, 'later.txt'), 'l\n'); sh(root, 'checkout', '-q', 'feature'); sh(root, 'add', 'later.txt'); sh(root, 'commit', '-qm', 'later'); sh(root, 'checkout', '-q', 'main');
    const back = await trash.bringBack(root, id);
    assert.deepEqual(back, { path: ws, branch: 'feature-back' });
    assert.deepEqual(state(ws).files, before.files);
    assert.equal(state(ws).staged, before.staged);
    writeFileSync(join(ws, 'more.txt'), 'm\n');
    await worktreeRemove(root, ws, true);
    assert.equal((await trash.list(root)).length, 1);
    await trash.empty(root);
    assert.deepEqual(await trash.list(root), []);
    // one written 31 days ago, as keep writes it
    const head = sh(root, 'rev-parse', 'main').trim(), tree = sh(root, 'rev-parse', 'main^{tree}').trim(), old = Date.now() - 31 * 864e5;
    const c = sh(root, 'commit-tree', tree, '-p', head, '-m', `Bakery trash: work ${JSON.stringify({ name: 'old', path: join(tmp, 'old'), branch: 'main', at: old, files: 1, size: 1 })}`).trim();
    for (const k of ['work', 'staged']) sh(root, 'update-ref', `refs/bakery/trash/20250101T000000Z-old/${k}`, c);
    assert.deepEqual(await trash.list(root), []);
    assert.equal(sh(root, 'for-each-ref', 'refs/bakery/'), '', 'its refs are gone too');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
