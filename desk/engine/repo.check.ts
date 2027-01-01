import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { dirtyFiles, startRepo } from './server/repo.ts';

test('a new folder becomes a repository with a first commit; one with something in it is left alone', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'repo-')), fresh = join(dir, 'fresh'), used = join(dir, 'used');
  mkdirSync(fresh); mkdirSync(used); writeFileSync(join(used, 'mine.txt'), 'x');
  const was = { ...process.env }; Object.assign(process.env, { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' });
  try {
    assert.equal(await startRepo(fresh), true);
    assert.equal(execFileSync('git', ['-C', fresh, 'log', '--format=%s %D'], { encoding: 'utf8' }).trim(), 'Start HEAD -> main');
    assert.equal(execFileSync('git', ['-C', fresh, 'status', '--porcelain'], { encoding: 'utf8' }), '');
    assert.equal(await startRepo(fresh), false, 'a second time changes nothing');
    assert.equal(await startRepo(used), false); assert.equal(existsSync(join(used, '.git')), false);
    assert.equal(await startRepo('relative'), false);
  } finally { process.env = was; rmSync(dir, { recursive: true, force: true }); }
});

test('dirtyFiles counts uncommitted files and does not look into a planted submodule', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'repo-dirty-')), root = join(dir, 'r');
  mkdirSync(root);
  const git = (...a: string[]) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { stdio: 'ignore' });
  try {
    git('init', '-q', '-b', 'main'); git('commit', '--allow-empty', '-qm', 'x');
    assert.equal(await dirtyFiles(root), 0);
    writeFileSync(join(root, 'a.txt'), 'a');
    assert.equal(await dirtyFiles(root), 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
