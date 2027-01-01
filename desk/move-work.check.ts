// node --test desk/move-work.check.ts: what goes to another machine, with real git and a folder in place of the ssh address. The owner's folder, index and .git stay as they are.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { bring } from './engine/server/spread.ts';
import { pack, workOf } from './move-work.ts';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'move-check-'))); after(() => rmSync(DIR, { recursive: true, force: true }));
Object.assign(process.env, { HOME: DIR, GIT_CONFIG_NOSYSTEM: '1' });
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const has = (repo: string, id: string) => { try { git(repo, 'cat-file', '-e', id); return true; } catch { return false; } };
const KEPT = 'service-account.json', VAULT = 'shop.kdbx';   // two names the room calls secret
let n = 0;
function shop() {
  const dir = join(DIR, String(++n)), here = join(dir, 'shop'), there = join(dir, 'there', 'shop'), base = join(dir, 'desk'); mkdirSync(join(here, 'src'), { recursive: true }); mkdirSync(base);
  git(here, 'init', '-q', '-b', 'main'); git(here, 'config', 'user.name', 'Owner'); git(here, 'config', 'user.email', 'owner@example.invalid');
  for (const [f, t] of [['a.txt', 'one\n'], ['gone.txt', 'x\n'], ['src/b.txt', 'b\n'], [KEPT, '{}\n'], ['.gitignore', 'ignored\n']] as const) writeFileSync(join(here, f), t);
  git(here, 'add', '.'); git(here, 'commit', '-qm', 'First'); execFileSync('git', ['clone', '-q', here, there]);
  const list = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(join(d, e.name)) : [join(d, e.name)]));
  const all = () => list(here).sort().map((f) => [f, readFileSync(f).toString('base64')]);
  return { dir, here, there, base, all, to: 'file://' + there };
}
const files = (repo: string, id: string) => git(repo, 'ls-tree', '-r', '--name-only', id).split('\n');

test('changed files and the ticked new ones go as one commit; the rest is named, and the folder stays as it is', async () => {
  const s = shop();
  writeFileSync(join(s.here, 'a.txt'), 'two\n'); git(s.here, 'add', 'a.txt'); writeFileSync(join(s.here, 'a.txt'), 'three\n'); rmSync(join(s.here, 'gone.txt')); writeFileSync(join(s.here, KEPT), '{"k":1}\n');
  for (const f of ['new one.txt', 'left.txt', VAULT, 'ignored']) writeFileSync(join(s.here, f), f + '\n');
  mkdirSync(join(s.here, 'credentials')); writeFileSync(join(s.here, 'credentials', 'x.txt'), 'x\n');
  const w = await workOf(join(s.here, 'src')); assert.equal(w.top, s.here); assert.equal(w.main, s.here); assert.equal(w.prefix, 'src/'); assert.equal(w.branch, 'main');
  assert.deepEqual(w.changed.map((f) => [f.name, !!f.stays]).sort(), [['a.txt', false], ['gone.txt', false], [KEPT, true]]);
  assert.deepEqual(w.loose.map((f) => [f.name, !!f.stays]).sort(), [['credentials/x.txt', true], ['left.txt', false], ['new one.txt', false], [VAULT, true]]);
  const was = s.all(), p = await pack(join(s.here, 'src'), ['new one.txt', VAULT, 'credentials/x.txt', 'ignored', '../out'], s.base);
  assert.deepEqual(s.all(), was, 'no file of the folder, its index or its .git changed'); assert.equal(p.unfinished, true);
  assert.deepEqual(p.stayed.sort(), ['credentials/x.txt', 'left.txt', KEPT, VAULT]);
  assert.equal(await bring(p.dir, s.to, p.commit), ''); assert.equal(git(s.there, 'rev-parse', 'refs/bakery/' + p.commit), p.commit);
  assert.deepEqual(files(s.there, p.commit).sort(), ['.gitignore', 'a.txt', 'new one.txt', KEPT, 'src/b.txt']);
  assert.equal(git(s.there, 'show', p.commit + ':a.txt'), 'three', 'as it lies in the folder, not as it was staged'); assert.equal(git(s.there, 'show', p.commit + ':' + KEPT), '{}', 'as it was committed');
  assert.equal(git(s.there, 'rev-parse', p.commit + '^'), git(s.here, 'rev-parse', 'HEAD')); assert.equal(git(s.there, 'show', '-s', '--format=%an %s', p.commit), 'Owner Unfinished work');
  assert.equal(git(s.there, 'rev-parse', 'main'), git(s.here, 'rev-parse', 'HEAD'), 'no branch there moved');
});
test('nothing uncommitted: the last commit itself goes, also from a work tree', async () => {
  const s = shop(), tree = join(s.dir, 'tree'); git(s.here, 'worktree', 'add', '-q', '-b', 'side', tree); writeFileSync(join(tree, 'a.txt'), 'side\n'); git(tree, 'commit', '-qam', 'Side');
  const p = await pack(tree, [], s.base); assert.equal(p.unfinished, false); assert.equal(p.commit, git(tree, 'rev-parse', 'HEAD')); assert.equal(p.work.main, s.here); assert.equal(p.work.branch, 'side');
  assert.equal(await bring(p.dir, s.to, p.commit), ''); assert.ok(has(s.there, p.commit));
});
test('what a chat planted in .git/objects leads to no other repository', async () => {
  for (const how of ['alternates', 'link'] as const) {
    const s = shop(), other = join(s.dir, 'other'); mkdirSync(other); git(other, 'init', '-q', '-b', 'main'); writeFileSync(join(other, 'private.txt'), 'private\n'); git(other, 'add', '.'); git(other, '-c', 'user.name=o', '-c', 'user.email=o@example.invalid', 'commit', '-qm', 'Private');
    const tree = git(other, 'rev-parse', 'HEAD^{tree}'), theirs = join(other, '.git', 'objects'), objects = join(s.here, '.git', 'objects');
    if (how === 'alternates') writeFileSync(join(objects, 'info', 'alternates'), theirs + '\n');
    else for (const d of readdirSync(theirs).filter((x) => x.length === 2)) if (!existsSync(join(objects, d))) symlinkSync(join(theirs, d), join(objects, d)); else for (const f of readdirSync(join(theirs, d))) symlinkSync(join(theirs, d, f), join(objects, d, f));
    const bad = git(s.here, 'commit-tree', tree, '-p', 'HEAD', '-m', 'Mine'); git(s.here, 'update-ref', 'refs/heads/main', bad);
    const plain = join(s.dir, 'plain'); execFileSync('git', ['clone', '-q', s.there, plain]); git(s.here, 'push', '-q', plain, bad + ':refs/x/y'); assert.ok(has(plain, bad + ':private.txt'), 'the trap works for a push from the folder itself');
    const p = await pack(s.here, [], s.base).catch(() => null), no = p ? await bring(p.dir, s.to, p.commit) : 'not packed';
    assert.notEqual(no, '', how); assert.ok(!has(s.there, bad), how); assert.ok(!has(s.there, git(other, 'rev-parse', 'HEAD:private.txt')), how);
  }
});
test('what git cannot carry whole is refused in words, and nothing is left behind', async () => {
  const no = async (why: RegExp, f: (s: ReturnType<typeof shop>) => string | void) => { const s = shop(), cwd = f(s) || s.here; await assert.rejects(pack(cwd, [], s.base), why); assert.deepEqual(readdirSync(s.base), []); };
  await no(/not a git repository/, (s) => { const d = join(s.dir, 'plain'); mkdirSync(d); return d; });
  await no(/no commit yet/, (s) => { const d = join(s.dir, 'empty'); mkdirSync(d); git(d, 'init', '-q'); return d; });
  await no(/not to compare/, (s) => { git(s.here, 'update-index', '--assume-unchanged', 'a.txt'); });
  await no(/submodules/, (s) => { git(s.here, 'update-index', '--add', '--cacheinfo', '160000,' + git(s.here, 'rev-parse', 'HEAD') + ',sub'); });
  await no(/merge/, (s) => { git(s.here, 'checkout', '-qb', 'x'); writeFileSync(join(s.here, 'a.txt'), 'x\n'); git(s.here, 'commit', '-qam', 'x'); git(s.here, 'checkout', '-q', 'main'); writeFileSync(join(s.here, 'a.txt'), 'y\n'); git(s.here, 'commit', '-qam', 'y'); try { git(s.here, 'merge', '-q', 'x'); } catch { /* it conflicts */ } });
});
test('a file kept by a git filter stays, and another project of the same name gets nothing', async () => {
  const s = shop(); writeFileSync(join(s.here, '.gitattributes'), '*.bin filter=big\n'); git(s.here, 'add', '.'); git(s.here, 'commit', '-qm', 'Attributes'); writeFileSync(join(s.here, 'x.bin'), 'x');
  assert.deepEqual((await workOf(s.here)).loose, [{ name: 'x.bin', stays: 'kept by a git filter' }]);
  const p = await pack(s.here, ['x.bin'], s.base); assert.equal(p.unfinished, false);
  const o = shop(); writeFileSync(join(o.there, 'z'), 'z'); git(o.there, 'checkout', '-q', '--orphan', 'new'); git(o.there, 'add', '.'); git(o.there, '-c', 'user.name=o', '-c', 'user.email=o@example.invalid', 'commit', '-qm', 'Other'); git(o.there, 'branch', '-qD', 'main');
  for (const r of git(o.there, 'for-each-ref', '--format=%(refname)', 'refs/remotes').split('\n')) git(o.there, 'update-ref', '-d', r);
  assert.match(await bring(p.dir, o.to, p.commit), /shares no branch/); assert.ok(!has(o.there, p.commit));
});
