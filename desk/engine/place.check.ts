// node --test desk/engine/place.check.ts: a new space goes into a project that is there, and never makes one.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { NO_PROJECT, placeOf, withoutTool } from './server/place.ts';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'place-'))), home = join(dir, 'engine'), baker = join(dir, 'desk/Baker'), at = (n: string) => join(dir, n);
after(() => rmSync(dir, { recursive: true, force: true }));
const git = (root: string, ...a: string[]) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { stdio: 'ignore' });
for (const n of ['engine/workspaces/wks_1', 'desk/Baker', 'shop/till', 'plain/sub', 'stray', 'twin', 'other']) mkdirSync(at(n), { recursive: true });
for (const n of ['shop', 'stray', 'twin', 'other']) { git(at(n), 'init', '-q', '-b', 'main'); git(at(n), 'commit', '-q', '--allow-empty', '-m', 'x'); }
git(at('shop'), 'remote', 'add', 'origin', 'git@example.com:me/shop.git'); git(at('twin'), 'remote', 'add', 'origin', 'https://example.com/me/shop');
git(at('shop'), 'worktree', 'add', '-q', at('shop-fix')); git(at('shop'), 'worktree', 'add', '-q', at('shop/.trees/in'));
const P = [{ id: 'shop', path: at('shop') }, { id: 'plain', path: at('plain') }, { id: 'other', path: at('other') }];
const put = (path: string, projectId?: string, list = P) => placeOf({ kind: 'directory', path, ...(projectId ? { projectId } : {}) }, async () => list, home, baker);

test('a folder of a project stays in it', async () => {
  assert.equal(await put(at('shop')), 'shop'); assert.equal(await put(at('shop/till')), 'shop'); assert.equal(await put(at('plain/sub')), 'plain');
  assert.equal(await put(at('shop'), 'shop'), undefined, 'named already: left as it is');
  assert.equal(await placeOf({ kind: 'worktree', cwd: at('shop') }, async () => P, home, baker), 'shop');
});
test('a work tree and a second clone go into the project of their repository', async () => {
  assert.equal(await put(at('shop-fix')), 'shop'); assert.equal(await put(at('shop/.trees/in')), 'shop'); assert.equal(await put(at('twin')), 'shop');
  symlinkSync(at('shop-fix'), at('link')); assert.equal(await put(at('link')), 'shop');
  assert.equal(await put(at('shop-fix'), 'shop'), undefined, 'the desk names it itself'); assert.equal(await put(at('shop-fix'), 'other'), 'shop', 'a wrong name is put right');
  const cluttered = [{ id: 'tree', path: at('shop-fix') }, ...P];
  assert.equal(await put(at('shop-fix'), undefined, cluttered), 'shop', 'also where the tree became a project before'); assert.equal(await put(at('shop-fix'), 'tree', cluttered), undefined);
  assert.equal(await put(at('twin'), undefined, [...P, { id: 'twin', path: at('twin') }]), 'twin', 'a clone that is a project of its own');
  assert.equal(await placeOf({ kind: 'worktree', cwd: at('shop-fix') }, async () => P, home, baker), 'shop');
});
test('any other folder is refused, also under the name of a project', async () => {
  const no = { message: NO_PROJECT };
  await assert.rejects(put(at('stray')), no); await assert.rejects(put(at('stray'), 'shop'), no); await assert.rejects(put(at('gone')), no); await assert.rejects(put(dir), no);
  await assert.rejects(put(at('shop-other')), no, 'a name that only begins like a project');
  await assert.rejects(placeOf({ kind: 'worktree', cwd: at('stray') }, async () => P, home, baker), no);
});
test('what has no project is left alone', async () => {
  assert.equal(await placeOf({ kind: 'managed_directory' }, async () => P, home, baker), undefined); assert.equal(await placeOf({ kind: 'worktree', projectId: 'shop' }, async () => P, home, baker), undefined);
  assert.equal(await put(join(home, 'workspaces/wks_1')), undefined); assert.equal(await put(baker), undefined); assert.equal(await put(at('stray'), 'nobody'), undefined, 'Paseo refuses an id it does not know');
});
test("Paseo's own tool for spaces goes off for each program and comes back; the owner's settings stay", () => {
  const was = { claude: { command: ['x'] }, codex: { paseoTools: { enabled: true, disabledTools: ['browser_click'] } }, omp: {} }, on = withoutTool(was, true);
  assert.deepEqual(on, { claude: { command: ['x'], paseoTools: { disabledTools: ['create_workspace'] } }, codex: { paseoTools: { enabled: true, disabledTools: ['browser_click', 'create_workspace'] } }, omp: { paseoTools: { disabledTools: ['create_workspace'] } } });
  assert.equal(JSON.stringify(withoutTool(on, true)), JSON.stringify(on), 'a second time changes nothing'); assert.deepEqual(withoutTool(on, false), was);
});
