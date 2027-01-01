// bun node/git.check.ts: real git on throwaway repos under the OS temp folder (a work tree, a bare remote, a second clone).
// Prints GIT OK, exits 0 when every step holds. Never touches any other repo.
process.env.GIT_CONFIG_GLOBAL = '/dev/null'; // set before git.ts runs anything: the owner's own git config never decides a result
process.env.GIT_CONFIG_NOSYSTEM = '1';
const { execFileSync } = await import('node:child_process');
const { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync, existsSync, readdirSync } = await import('node:fs');
const { tmpdir } = await import('node:os');
const { join } = await import('node:path');
const git = await import('./git.ts');
for (const k of git.LOCAL_ENV) delete process.env[k]; // our own git calls below never follow a hook's GIT_DIR or GIT_INDEX_FILE either

const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'bakery-git-check-')));
const sh = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8' });
const ident = (d: string) => { sh(d, 'config', 'user.name', 'Check'); sh(d, 'config', 'user.email', 'check@example.test'); sh(d, 'config', 'commit.gpgsign', 'false'); };
const eq = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
const fails = async (p: Promise<unknown>, what: string) => { try { await p; } catch { return; } throw new Error('should have failed: ' + what); };
const watchdog = setTimeout(() => { console.error('GIT FAIL: watchdog'); process.exit(1); }, 90000);

try {
  const bare = join(tmp, 'remote.git'), work = join(tmp, 'work');
  sh(tmp, 'init', '-q', '--bare', '-b', 'main', bare);
  mkdirSync(work);
  sh(work, 'init', '-q', '-b', 'main'); ident(work); sh(work, 'remote', 'add', 'origin', bare);
  const a = join(work, 'a.txt');
  const base = Array.from({ length: 30 }, (_, i) => `line ${i + 1}\n`).join('');
  writeFileSync(a, base);

  // a fresh repo, nothing committed: a.txt is untracked; the first commit goes through our own calls
  eq((await git.status(work)).files, [{ path: 'a.txt', staged: '', unstaged: '?' }], 'untracked in a new repo');
  eq((await git.status(work)).initial, true, 'no commit yet');
  await git.stage(work, 'a.txt');
  await git.unstage(work, 'a.txt'); // no HEAD yet
  eq((await git.status(work)).files, [{ path: 'a.txt', staged: '', unstaged: '?' }], 'unstage before the first commit');
  await git.stage(work, 'a.txt');
  eq(await git.toplevel(join(work)), work, 'toplevel');
  await fails(git.commit(work, '   '), 'empty message');
  await git.commit(work, 'first');
  const clean = await git.status(work);
  eq([clean.branch, clean.upstream, clean.ahead, clean.behind, clean.behindMain, clean.initial, clean.files], ['main', null, 0, 0, 0, false, []], 'clean tree');

  // an edit with two hunks
  const edited = base.replace('line 2\n', 'line 2 changed\n').replace('line 28\n', 'line 28 changed\nline 28b\n');
  writeFileSync(a, edited);
  eq((await git.status(work)).files, [{ path: 'a.txt', staged: '', unstaged: 'M' }], 'modified');
  const d = await git.diff(work, 'a.txt', false);
  eq(d.hunks.map((h) => [h.plus, h.minus]), [[1, 1], [2, 1]], 'two hunks');
  if (!/^@@ -\d/.test(d.hunks[0].header) || !d.hunks[0].lines.some((l) => l.k === '+' && l.t === 'line 2 changed')) throw new Error('hunk text');
  eq((await git.diff(work, 'a.txt', false)).hunks.map((h) => h.id), d.hunks.map((h) => h.id), 'stable ids');

  // keep one hunk, then take it back
  await git.stage(work, 'a.txt', d.hunks[0].id);
  eq((await git.status(work)).files, [{ path: 'a.txt', staged: 'M', unstaged: 'M' }], 'one hunk staged');
  eq((await git.diff(work, 'a.txt', true)).hunks.map((h) => [h.plus, h.minus]), [[1, 1]], 'staged diff');
  eq((await git.diff(work, 'a.txt', false)).hunks.map((h) => [h.plus, h.minus]), [[2, 1]], 'what is left');
  await git.unstage(work, 'a.txt', (await git.diff(work, 'a.txt', true)).hunks[0].id);
  eq((await git.status(work)).files, [{ path: 'a.txt', staged: '', unstaged: 'M' }], 'hunk unstaged');
  eq(readFileSync(a, 'utf8'), edited, 'unstage leaves the file alone');
  await git.stage(work, 'a.txt');
  eq((await git.status(work)).files, [{ path: 'a.txt', staged: 'M', unstaged: '' }], 'whole file staged');
  await git.unstage(work, 'a.txt');
  eq((await git.status(work)).files, [{ path: 'a.txt', staged: '', unstaged: 'M' }], 'whole file unstaged');

  // undo one hunk, byte for byte
  const { undo } = await git.discard(work, 'a.txt', (await git.diff(work, 'a.txt', false)).hunks[1].id);
  eq(readFileSync(a, 'utf8'), base.replace('line 2\n', 'line 2 changed\n'), 'second hunk discarded');
  if (!/^[\w.-]+$/.test(undo) || !existsSync(join(work, '.git/bakery/undo', undo))) throw new Error('no saved undo');
  await git.restore(work, undo);
  eq(readFileSync(a, 'utf8'), edited, 'restore is byte for byte');
  await fails(git.restore(work, undo), 'a token works once');
  await fails(git.restore(work, '../../config'), 'token with a path');
  await fails(git.restore(work, '..'), 'token ..');

  // undo a whole tracked file
  const whole = await git.discard(work, 'a.txt');
  eq(readFileSync(a, 'utf8'), base, 'whole file discarded');
  await git.restore(work, whole.undo);
  eq(readFileSync(a, 'utf8'), edited, 'whole file restored');

  // undo an untracked file (with its folder), mode kept
  mkdirSync(join(work, 'sub'));
  const b = join(work, 'sub/b.sh'), bytes = Buffer.from([0x23, 0x21, 0xff, 0xfe, 10]);
  writeFileSync(b, bytes, { mode: 0o755 });
  eq((await git.status(work)).files.map((f) => [f.path, f.staged, f.unstaged]), [['a.txt', '', 'M'], ['sub/b.sh', '', '?']], 'untracked listed by file');
  eq((await git.diff(work, 'sub/b.sh', false)).hunks.length, 1, 'untracked diff');
  const gone = await git.discard(work, 'sub/b.sh');
  if (existsSync(b)) throw new Error('untracked file not removed');
  rmSync(join(work, 'sub'), { recursive: true });
  await git.restore(work, gone.undo);
  eq(readFileSync(b).equals(bytes), true, 'untracked bytes');
  eq((await import('node:fs')).statSync(b).mode & 0o777, 0o755, 'untracked mode');
  rmSync(join(work, 'sub'), { recursive: true });

  // paths that leave the work tree or touch .git are refused
  for (const p of ['../x', '/etc/hosts', '.git/config', 'sub/../../x', '']) await fails(git.discard(work, p), 'bad path ' + p);
  await fails(git.stage(work, ':(top)a.txt'), 'pathspec magic is literal');

  // commit: refused with nothing staged, then it works
  writeFileSync(a, base);
  await fails(git.commit(work, 'nothing'), 'nothing staged');
  writeFileSync(a, edited);
  await git.stage(work, 'a.txt');
  const h = await git.commit(work, 'second\n\nbody');
  if (!/^[0-9a-f]{7,}$/.test(h)) throw new Error('hash ' + h);
  eq(sh(work, 'log', '-1', '--format=%s'), 'second\n', 'commit message');

  // publish, push again, a rejected push
  eq((await git.status(work)).upstream, null, 'no upstream yet');
  const p1 = await git.push(work) as { ok: boolean; out: string };
  eq(p1.ok, true, 'publish');
  const s1 = await git.status(work);
  eq([s1.upstream, s1.ahead, s1.behind], ['origin/main', 0, 0], 'upstream set');
  writeFileSync(a, edited + 'more\n');
  await git.stage(work, 'a.txt');
  await git.commit(work, 'third');
  eq((await git.status(work)).ahead, 1, 'ahead 1');
  eq((await git.push(work) as { ok: boolean }).ok, true, 'push');
  eq((await git.status(work)).ahead, 0, 'pushed');

  const other = join(tmp, 'other');
  sh(tmp, 'clone', '-q', bare, other); ident(other);
  writeFileSync(join(other, 'a.txt'), 'theirs\n');
  sh(other, 'commit', '-q', '-am', 'theirs'); sh(other, 'push', '-q', 'origin', 'main');
  writeFileSync(a, edited + 'mine\n');
  await git.stage(work, 'a.txt');
  await git.commit(work, 'mine');
  const bad = await git.push(work) as { ok: boolean; out: string };
  if (bad.ok || !bad.out || bad.out.includes('\n') || bad.out.startsWith('hint:')) throw new Error('rejected push: ' + JSON.stringify(bad));
  await git.fetch(work);
  eq((await git.status(work)).behind, 1, 'fetch sees their commit');
  eq((await git.status(work)).behindMain, 1, 'and that main has it');

  // a linked worktree keeps its undo files in the shared git dir's worktree folder
  const wt = join(tmp, 'wt');
  sh(work, 'worktree', 'add', '-q', '-b', 'side', wt);
  writeFileSync(join(wt, 'a.txt'), 'side edit\n');
  eq((await git.status(wt)).behindMain, 1, 'a branch lacks what main has');
  const side = await git.discard(wt, 'a.txt');
  const dirs = readdirSync(join(work, '.git/worktrees')).map((n) => join(work, '.git/worktrees', n, 'bakery/undo', side.undo));
  if (!dirs.some(existsSync)) throw new Error('worktree undo not in its git dir');
  await git.restore(wt, side.undo);
  eq(readFileSync(join(wt, 'a.txt'), 'utf8'), 'side edit\n', 'worktree restore');

  // bytes that must survive a kept hunk and a restore: CRLF, trailing blanks, no newline at the end, under apply.whitespace=fix and a textconv
  sh(work, 'config', 'apply.whitespace', 'fix'); sh(work, 'config', 'diff.up.textconv', 'sed s/o/0/g');
  const c = join(work, 'c.txt'), cBase = Array.from({ length: 12 }, (_, i) => `row ${i}  \r\n`).join('') + 'end';
  const cKept = cBase.replace('row 1  \r\n', 'row 1 x\t\r\n'), cEd = cKept.replace(/end$/, 'end x ');
  writeFileSync(join(work, '.gitattributes'), 'c.txt diff=up\n'); writeFileSync(c, cBase);
  sh(work, 'add', '.gitattributes', 'c.txt'); sh(work, 'commit', '-qm', 'c');
  writeFileSync(c, cEd);
  await git.stage(work, 'c.txt', (await git.diff(work, 'c.txt', false)).hunks[0].id);
  eq(sh(work, 'cat-file', 'blob', ':c.txt'), cKept, 'a kept hunk is byte for byte');
  const cu = await git.discard(work, 'c.txt', (await git.diff(work, 'c.txt', false)).hunks[0].id);
  eq(readFileSync(c, 'utf8'), cKept, 'the last hunk discarded');
  await git.restore(work, cu.undo);
  eq(readFileSync(c, 'utf8'), cEd, 'restore keeps CRLF, blanks and the missing newline');

  // a binary file comes back whole; an inherited GIT_INDEX_FILE never redirects a command
  const bin = join(work, 'b.bin'), bin2 = Buffer.from([0, 9, 9, 255, 0]);
  writeFileSync(bin, Buffer.from([0, 1, 2, 255])); sh(work, 'add', 'b.bin'); sh(work, 'commit', '-qm', 'bin');
  writeFileSync(bin, bin2);
  await git.restore(work, (await git.discard(work, 'b.bin')).undo);
  eq(readFileSync(bin).equals(bin2), true, 'binary restore');
  const decoy = join(tmp, 'decoy-index');
  writeFileSync(decoy, '');
  process.env.GIT_INDEX_FILE = decoy;
  try { await git.stage(work, 'b.bin'); } finally { delete process.env.GIT_INDEX_FILE; }
  eq([readFileSync(decoy).length, (await git.status(work)).files.find((f) => f.path === 'b.bin')?.staged], [0, 'M'], 'GIT_INDEX_FILE ignored');

  // files: tracked and untracked-not-ignored paths, odd names whole, sorted, capped at 20000
  const ls = join(tmp, 'ls');
  mkdirSync(join(ls, 'sub'), { recursive: true });
  sh(tmp, 'init', '-q', '-b', 'main', ls); ident(ls);
  writeFileSync(join(ls, '.gitignore'), 'skip.txt\n');
  writeFileSync(join(ls, 'kept.txt'), 'k\n');
  sh(ls, 'add', '.'); sh(ls, 'commit', '-qm', 'one');
  writeFileSync(join(ls, 'sub/new file.txt'), 'n\n'); writeFileSync(join(ls, 'ünï.txt'), 'u\n'); writeFileSync(join(ls, 'skip.txt'), 's\n');
  eq(await git.files(ls), ['.gitignore', 'kept.txt', 'sub/new file.txt', 'ünï.txt'], 'files: tracked and new, not ignored');
  eq(await git.gitOp('files', ls, []), ['.gitignore', 'kept.txt', 'sub/new file.txt', 'ünï.txt'], 'files through gitOp');
  const many = join(tmp, 'many');
  mkdirSync(many); sh(tmp, 'init', '-q', '-b', 'main', many);
  for (let i = 0; i < 20005; i++) writeFileSync(join(many, `f${i}`), '');
  eq((await git.files(many)).length, 20000, 'files: capped at 20000');

  // projects and spaces: clone (a URL fence in front of a local bare repo), init, and a project's worktrees
  const { basename } = await import('node:path');
  const parent = join(tmp, 'proj');
  mkdirSync(parent);
  const cfg = join(tmp, 'gitconfig');
  writeFileSync(cfg, `[url "${bare}"]\n\tinsteadOf = https://example.test/remote.git\n`);
  process.env.GIT_CONFIG_GLOBAL = cfg;   // so a plain https URL reaches the local bare repo; the fence in clone() still sees only the URL
  let cloned: string;
  try {
    cloned = await git.clone(parent, 'https://example.test/remote.git');
    eq(cloned, join(parent, 'remote'), 'clone lands in the folder, named after the URL');
    eq(await git.toplevel(cloned), cloned, 'a work tree');
    eq(readFileSync(join(cloned, 'a.txt'), 'utf8').length > 0, true, 'checked out');
    await fails(git.clone(parent, 'https://example.test/remote.git'), 'clone onto an existing folder');
    eq(await git.gitOp('clone', parent, ['https://example.test/remote.git', 'again']) , join(parent, 'again'), 'clone through gitOp with a name');
    for (const u of ['ext::sh -c "touch /tmp/x"', 'fd::17', 'file:///etc', '/tmp/x', '../x', '-oProxyCommand=x', '--upload-pack=x', 'ftp://x/y', 'https://', 'ssh://-oProxyCommand=x/y', 'x@-y:z', '']) await fails(git.clone(parent, u), 'url ' + u);
    await fails(git.clone(parent, 'https://example.test/remote.git', 'a/b'), 'clone name with a slash');
    await fails(git.clone(parent, 'https://example.test/remote.git', '..'), 'clone name ..');
    await fails(git.gitOp('clone', join(tmp, 'nowhere'), ['https://example.test/remote.git']) as Promise<unknown>, 'clone into a folder that is not there');
  } finally { process.env.GIT_CONFIG_GLOBAL = '/dev/null'; }
  const fresh = await git.init(parent, 'fresh');
  eq(fresh, join(parent, 'fresh'), 'init path');
  eq([(await git.status(fresh)).branch, (await git.status(fresh)).initial], ['main', true], 'init: an empty repo on main');
  for (const n of ['a/b', '.x', '..', '', '-x', 'fresh', 'x.git']) await fails(git.init(parent, n), 'init name ' + n);
  await fails(git.worktreeAdd(fresh, 'first'), 'a space needs a first commit');
  eq(await git.branches(fresh), [], 'no branches yet');

  const wl = async () => (await git.worktrees(cloned)).map((w) => [basename(w.path), w.branch, w.main]);
  eq(await wl(), [['remote', 'main', true]], 'the repo itself is the first worktree');
  eq(await git.branches(cloned), ['main'], 'branches');
  const sp = await git.worktreeAdd(cloned, 'pay-fix', 'main');
  eq(sp.path, join(parent, 'remote-spaces', 'pay-fix'), 'a space lands in <repo>-spaces/<name>');
  eq(await wl(), [['remote', 'main', true], ['pay-fix', 'pay-fix', false]], 'the new worktree is listed');
  eq(await git.gitOp('worktrees', cloned, []), await git.worktrees(cloned), 'worktrees through gitOp');
  eq(await git.branches(cloned), ['main', 'pay-fix'], 'the new branch');
  eq((await git.worktrees(sp.path)).map((w) => [basename(w.path), w.main]), [['pay-fix', true], ['remote', false]], 'a project added from a worktree: its own folder is its main, first');
  await fails(git.worktreeRemove(sp.path, sp.path), 'a worktree project never removes its own folder');
  await fails(git.worktreeRemove(sp.path, cloned), 'nor the repo it came from');
  eq((await git.status(sp.path)).branch, 'pay-fix', 'on its own branch');
  const from = await git.worktreeAdd(cloned, 'from-fix', 'pay-fix');
  eq(await git.branches(cloned), ['main', 'from-fix', 'pay-fix'], 'a space from another branch');
  await git.worktreeRemove(cloned, from.path);
  for (const [n, b] of [['pay-fix', 'main'], ['a/b', 'main'], ['-x', 'main'], ['.x', 'main'], ['new', 'nope'], ['new', '--upload-pack=x'], ['bad..name', 'main']] as const) await fails(git.worktreeAdd(cloned, n, b), `space ${n} from ${b}`);
  if (existsSync(join(parent, 'remote-spaces', 'new'))) throw new Error('a refused space left a folder');
  // dirty is refused unless forced; the repo itself and other folders never
  writeFileSync(join(sp.path, 'new.txt'), 'x\n');
  try { await git.worktreeRemove(cloned, sp.path); throw new Error('removed a dirty space'); } catch (e) { eq((e as Error).message, 'has changes', 'dirty refused'); }
  eq(existsSync(sp.path), true, 'the dirty space is still there');
  await fails(git.worktreeRemove(cloned, cloned), 'the project itself');
  await fails(git.worktreeRemove(cloned, tmp), 'a folder that is not a space');
  await fails(git.worktreeRemove(cloned, join(parent, 'fresh')), 'another repo');
  await git.gitOp('worktreeRemove', cloned, [sp.path, true]);
  eq([existsSync(sp.path), await wl()], [false, [['remote', 'main', true]]], 'forced: gone, and unlisted');
  const tidy = await git.worktreeAdd(cloned, 'clean');
  await git.worktreeRemove(cloned, tidy.path);
  eq(existsSync(tidy.path), false, 'a clean space goes without force');
  eq(await git.branches(cloned), ['main', 'clean', 'from-fix', 'pay-fix'], 'removing a space keeps its branch');

  console.log('GIT OK');
  clearTimeout(watchdog);
  rmSync(tmp, { recursive: true, force: true });
  process.exit(0);
} catch (e) {
  console.error('GIT FAIL:', (e as Error).message);
  rmSync(tmp, { recursive: true, force: true });
  process.exit(1);
}
