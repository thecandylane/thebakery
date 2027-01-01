// node --test desk/engine/fence.check.ts: the fence on this Mac, for real (sandbox-exec), in folders of its own. What must hold: every door is shut, a hole is seen as a hole, a new space is fenced and one from
// before is not, the guard says no when the plugin is gone, a launcher starts a shell in the fence, and who runs how is told right.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { registerHooks } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { heardMark, markOf, stale } from '../fence.ts';
import { knock } from './server/doors.ts';
import { isOn } from './setup.ts';
import { accountDirs, accountOf, boxPorts, BUNDLED, CAN, WALL, codexChats, doorsOf, fence, guardOf, launcher, PROGRAMS, programOf, readBook, real, spaceOf, strays, unguarded, writeBook } from './server/fence.ts';

const DIR = real(mkdtempSync(join(tmpdir(), 'fence-check-'))), at = (...p: string[]) => join(DIR, ...p), mk = (...p: string[]) => { mkdirSync(at(...p), { recursive: true }); return at(...p); };
const home = mk('paseo'), data = mk('app', 'server'), space = mk('new'), old = mk('old'), scratch: string[] = [];
const on = async (path?: string) => { const s = createServer((c) => { c.on('error', () => {}); c.end('in'); }); await new Promise<void>((r) => (path ? s.listen(path, r) : s.listen(0, '127.0.0.1', r))); return { port: path ? 0 : (s.address() as { port: number }).port, end: () => s.close() }; };
test.after(() => { for (const d of [DIR, ...scratch]) rmSync(d, { recursive: true, force: true }); });
test('a disk that is plugged in is shut, but for a space on it and a folder there that the owner gave', { skip: !CAN }, (t) => {
  const name = `bakery-check-${process.pid}`, img = at(`${name}.dmg`), disk = `/Volumes/${name}`, near = mk('drive-near');
  const made = spawnSync('hdiutil', ['create', '-size', '8m', '-fs', 'HFS+', '-volname', name, img], { encoding: 'utf8' }), up = made.status === 0 ? spawnSync('hdiutil', ['attach', '-nobrowse', img], { encoding: 'utf8' }) : made;
  if (up.status !== 0) { t.skip(`no disk image here: ${up.stderr.trim()}`); return; }
  try {
    for (const d of ['shop', 'other']) { mkdirSync(join(disk, d)); writeFileSync(join(disk, d, 'a'), d); } symlinkSync(disk, join(near, 'link'));
    const of = (root: string, write?: string[]) => { const f = fence({ cwd: root, root, agents: ['claude'], ...(write ? { write } : {}), engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch); return (c: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', c], { cwd: root, env: { ...process.env, ...f.env }, encoding: 'utf8' }); };
    const away = of(near), on = of(join(disk, 'shop')), given = of(near, [join(disk, 'shop')]);
    for (const c of [`cat ${disk}/other/a`, `ls ${disk}`, 'ls /Volumes', 'cat link/other/a', `cat /System/Volumes/Data${disk}/other/a`, `find ${disk} -name a | grep .`, `stat ${disk}/other/a`, `echo x > ${disk}/other/b`, `node -e "require('fs').readFileSync('${disk}/other/a')"`]) { const r = away(c); assert.notEqual(r.status, 0, `${c}: ${r.stdout}`); assert.equal(r.stdout, '', c); }
    assert.equal(on('cat a && echo b > b && cat b').stdout, 'shopb\n', 'a space on a disk'); assert.notEqual(on('cat ../other/a').status, 0, 'and not what lies beside it');
    assert.equal(given(`cat ${disk}/shop/a && echo c > ${disk}/shop/c`).stdout, 'shop', 'a folder the owner gave'); assert.notEqual(given(`cat ${disk}/other/a`).status, 0);
  } finally { for (let i = 0; i < 5 && existsSync(disk); i++) spawnSync('hdiutil', ['detach', disk, '-force']); }
});

test("git's own clean-up in a fence leaves the work trees of others alone, and a chat's own one still works", { skip: !CAN }, () => {
  const repo = mk('gitprune'), shutTree = at('gitprune-other'), later = at('gitprune-later'), own = at('gitprune-own'), g = (...a: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=x', '-c', 'user.email=x@x', ...a], { encoding: 'utf8' });
  execFileSync('git', ['init', '-q', '-b', 'main', repo]); g('commit', '-q', '--allow-empty', '-m', 'a'); for (const t of [shutTree, own]) g('worktree', 'add', '-q', '-b', t.split('-').pop()!, t);
  const note = (t: string) => { const d = join(repo, '.git/worktrees', t.split('/').pop()!); mkdirSync(join(d, 'paseo'), { recursive: true }); writeFileSync(join(d, 'paseo/worktree.json'), '{}'); return d; }, of = (d: string) => readdirSync(d, { recursive: true, encoding: 'utf8' }).sort(), a = note(shutTree), was = of(a);
  const f = fence({ cwd: own, root: own, agents: ['claude'], engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch);
  g('worktree', 'add', '-q', '-b', 'later', later); const b = note(later);   // made after this chat began
  const inside = (c: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', c], { cwd: own, env: { ...process.env, ...f.env }, encoding: 'utf8' });
  for (const t of [shutTree, later]) rmSync(t, { recursive: true });   // as good as shut: git finds no folder there
  inside('git worktree prune; git worktree prune --expire now; rm -rf ../gitprune/.git/worktrees/gitprune-other');
  assert.deepEqual(of(a), was); assert.ok(readdirSync(join(b, 'paseo')).length === 1 && existsSync(join(b, 'commondir')), 'what the engine keeps of a later one');
  const r = inside('echo b > b && git add b && git -c user.name=x -c user.email=x@x commit -qm b && git reset -q --soft HEAD~1 && git worktree add -q --detach "$TMPDIR/t" && git -C "$TMPDIR/t" status --short'); assert.equal(r.status, 0, r.stderr);
});

test('the word at the end counts the open folders alone', () => assert.equal(isOn({ a: { level: 'open' }, b: { level: 'fenced' }, c: { level: 'open' } }), 'The fence is on. 2 folders stay open; what is new is fenced.'));

test('who is fenced: a new folder is, one in the book is what the book says, a repo in an open folder is a space of its own', () => {
  assert.equal(readBook(home), null, 'never set up');
  writeBook(home, { v: 1, spaces: { [old]: { level: 'open' } } }); const b = readBook(home)!;
  mk('old', 'src'); mk('old', 'repo', '.git');
  assert.equal(spaceOf(space, b).space.level, 'fenced'); assert.equal(spaceOf(at('old', 'src'), b).space.level, 'open');
  assert.deepEqual([spaceOf(at('old', 'repo'), b).root, spaceOf(at('old', 'repo'), b).space.level], [at('old', 'repo'), 'fenced']);
  writeFileSync(join(home, 'bakery-fence', 'spaces.json'), '{'); assert.throws(() => readBook(home), 'a broken book is an error, never "nothing is fenced"');
  writeBook(home, b);
});

test('the doors are shut from inside, and a hole is a hole', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const [engine, desk, other] = [await on(), await on(), await on()], sock = await on(join(home, 'e.sock'));
  try {
    const e = { port: engine.port, socket: join(home, 'e.sock'), home }, d = { port: desk.port, data }, f = fence({ cwd: space, root: space, engine: e, desk: d }); scratch.push(f.scratch);
    const inside = await knock(f.wrap, f.env, space, doorsOf(e, d)); assert.deepEqual(inside.filter((x) => !x.shut), []); assert.ok(inside.length >= 5);
    const bare = await knock(['/usr/bin/env'], {}, space, doorsOf(e, d)); for (const id of ['Desk', 'Paseo', 'Paseo tools']) assert.equal(bare.find((x) => x.id === id)!.shut, false, `${id} is open with no fence`);
    const g = fence({ cwd: space, root: space, engine: e, desk: d, gate: { port: other.port, proxy: '', token: '' } }); scratch.push(g.scratch);   // the one loopback port open from inside: its gate's
    const hole = await knock(g.wrap, g.env, space, [{ id: 'Hole', what: 'x', port: other.port }, { id: 'Desk', what: 'y', port: desk.port }]); assert.deepEqual(hole.map((x) => x.shut), [false, true]);
    writeFileSync(join(data, 'door.json'), '{}', { mode: 0o600 }); const key = [{ id: 'Desk key', what: 'door.json', file: join(data, 'door.json') }];   // the desk's key (door.ts) itself
    assert.deepEqual([(await knock(f.wrap, f.env, space, key))[0]!.shut, (await knock(g.wrap, g.env, space, key))[0]!.shut, (await knock(['/usr/bin/env'], {}, space, key))[0]!.shut], [true, true, false], 'no fence reads the desk\'s key');
    await assert.rejects(knock(['/usr/bin/sandbox-exec', '-p', '(nonsense', '--'], {}, space, doorsOf(e, d)), /The fence did not start/);
    const sh = (line: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', line], { cwd: space, env: { ...process.env, ...f.env }, encoding: 'utf8' });
    assert.equal(sh('echo in > here.txt && cat here.txt').stdout, 'in\n'); assert.notEqual(sh('echo out > ../out.txt').status, 0); assert.ok(!readdirSync(DIR).includes('out.txt'));
    assert.match(sh(`kill -USR1 ${process.pid}`).stderr, /not permitted/i, 'a signal would open a debugger');
    const file = launcher(home, space, f), out = spawnSync(file, [], { cwd: space, input: 'echo F=$BAKERY_FENCE; echo x > ../out.txt; exit\n', env: { ...process.env, SHELL: '/bin/sh' }, encoding: 'utf8' });
    assert.match(out.stdout, /F=fenced/); assert.ok(!readdirSync(DIR).includes('out.txt'));
  } finally { for (const s of [engine, desk, other, sock]) s.end(); }
});

test('a second account\'s own folder is shut in every fence, and a chat on it is known', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const h = mk('paseo-two'), work = mk('claude-work'), cx = mk('codex-work'); for (const d of [work, cx]) writeFileSync(join(d, 'auth.json'), 'theirs\n');
  writeFileSync(join(h, 'config.json'), JSON.stringify({ version: 1, agents: { providers: { 'claude-two': { extends: 'claude', label: 'Work', instanceSettings: { configDir: { mode: 'custom', path: work }, shareStaticConfig: true } },
    'codex-two': { extends: 'codex', label: 'Work', env: { CODEX_HOME: cx } }, 'claude-kept': { extends: 'claude', label: 'Kept', instanceSettings: { configDir: { mode: 'managed' } } }, 'claude-key': { extends: 'claude', label: 'Key', instanceSettings: { credentialSource: 'api_key' } },
    claude: { env: { CLAUDE_CONFIG_DIR: '~/.claude' } } } } }));
  assert.deepEqual(accountDirs(h).sort(), [work, cx].sort()); assert.deepEqual(['claude-two', 'codex-two', 'claude-kept', 'claude-key', 'claude', 'codex'].map((id) => accountOf(h, id)), [true, true, true, false, false, false]);
  const e = { port: 1, socket: '', home: h }, d = { port: 2, data }, f = fence({ cwd: space, root: space, engine: e, desk: d }); scratch.push(f.scratch);
  const doors = doorsOf(e, d).filter((x) => x.id === 'Other accounts'); assert.equal(doors.length, 2);
  assert.deepEqual((await knock(f.wrap, f.env, space, doors)).map((x) => x.shut), [true, true]); assert.deepEqual((await knock(['/usr/bin/env'], {}, space, doors)).map((x) => x.shut), [false, false]);
  assert.notEqual(spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/cat', join(work, 'auth.json')], { cwd: space, env: { ...process.env, ...f.env } }).status, 0);
});

test('the guard starts an open space, and no fenced one without its fence', { skip: WALL.kind !== 'seatbelt' }, () => {
  const guard = join(home, 'bakery-fence', 'guard.sh'); copyFileSync(join(import.meta.dirname, 'guard.sh'), guard);
  const go = (cwd: string, env: object = {}) => spawnSync('/bin/sh', [guard, '/bin/echo', 'started'], { cwd, env: { PATH: process.env.PATH, PASEO_AGENT_ID: 'a', PASEO_AGENT_CWD: cwd, ...env }, encoding: 'utf8' });
  assert.equal(go(old).stdout, 'started\n'); assert.equal(go(at('old', 'src')).stdout, 'started\n'); assert.equal(go(space, { BAKERY_FENCE: 'fenced' }).stdout, 'started\n', 'behind the fence it only gets out of the way');
  for (const d of [space, at('old', 'repo')]) { const r = go(d); assert.equal(r.status, 78); assert.match(r.stderr, /Not started/); }
});

// ---- what got out once, or could have (the Estate's look at the first version). A home folder of its own, so nothing of the owner's is touched or read.
const inHome = <T>(f: (home: string) => T): T => { const was = process.env.HOME, h = mk('user'); process.env.HOME = h; try { return f(h); } finally { process.env.HOME = was; } };
const put = (...p: string[]) => { mkdirSync(at(...p, '..'), { recursive: true }); writeFileSync(at(...p), 'theirs\n'); };
const fenced = (agents?: string[]) => { const f = fence({ cwd: space, root: space, agents, engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch);
  return (line: string) => { const r = spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', line], { cwd: space, env: { ...process.env, ...f.env }, encoding: 'utf8', timeout: 20000 }); return { out: r.stdout, err: r.stderr, code: r.status }; }; };
// the kernel's own word on what a program may do, 0 or 1 (it may not) for each: it also answers where there is no desktop session to try an Apple event in
const may = (...ops: string[]) => `ObjC.import('unistd'); ObjC.bindFunction('sandbox_check', ['int', ['int', 'char *', 'int']]); ${JSON.stringify(ops).replaceAll('"', "'")}.map((o) => $.sandbox_check($.getpid(), o, 0)).join('')`;
const bare = (js: string) => spawnSync('osascript', ['-l', 'JavaScript', '-e', js], { encoding: 'utf8' }).stdout, inside = (sh: ReturnType<typeof fenced>, js: string) => sh(`osascript -l JavaScript -e "${js.replaceAll('$', '\\$')}"`).out;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('no folder the next chat goes by is swapped for a link, and a link out of a space starts nothing', { skip: WALL.kind !== 'seatbelt' }, () => {
  const proj = mk('swap'), deep = mk('swap', 'a', 'b'), open = mk('old', 'theirs'), f = fence({ cwd: deep, root: proj, agents: ['claude'], engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch);
  const sh = (line: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', line], { cwd: proj, env: { ...process.env, ...f.env }, encoding: 'utf8' }), c = join(f.scratch, 'c');
  for (const d of [proj, join(proj, 'a'), deep, c, join(f.scratch, 't'), f.scratch]) { assert.notEqual(sh(`mv '${d}' '${c}/gone'`).status, 0, d); assert.ok(existsSync(d), d); }
  assert.notEqual(sh(`ln -s '${open}' '${c}/grok'`).status, 0, "the Grok home is made by the engine alone");
  assert.equal(sh(`mkdir -p '${proj}' '${c}' "$TMPDIR" '${deep}' && echo x > '${deep}/x' && mkdir '${proj}/n' && mv '${proj}/n' '${proj}/m' && rm -r '${proj}/m' && mktemp -d "$TMPDIR/x.XXXX"`).status, 0, 'work goes on as before');
  // a folder with no git, or a work tree: no .git that points to a config made in here
  for (const d of [proj, join(proj, 'a'), deep]) assert.notEqual(sh(`echo 'gitdir: gd' > '${d}/.git'`).status, 0, d);
  const b = { v: 1 as const, spaces: { [old]: { level: 'open' as const }, [proj]: { level: 'fenced' as const } } };
  symlinkSync(open, join(proj, 'out')); symlinkSync(deep, join(proj, 'in')); symlinkSync(proj, at('to-swap'));
  assert.deepEqual([join(proj, 'out'), join(proj, 'in'), at('to-swap'), join(at('to-swap'), 'out'), deep, open].map((p) => strays(p, b)), [true, false, false, true, false, false]);
  inHome((h) => { mkdirSync(join(h, '.ssh'), { recursive: true }); assert.throws(() => fence({ cwd: join(h, '.ssh'), root: join(h, '.ssh'), engine: { port: 1, socket: '', home }, desk: { port: 2, data } }), /holds sign-ins/); });
});

test("the fence's own programs stay as they are: another start leaves them in place, and what a chat left there goes", { skip: WALL.kind !== 'seatbelt' }, () => inHome(() => {
  const go = () => fence({ cwd: space, root: space, engine: { port: 1, socket: '', home }, desk: { port: 2, data } }).bin, bin = go(), names = ['heavy', 'mktemp', 'security'], f = (n: string) => join(bin, n), ino = () => names.map((n) => statSync(f(n)).ino);
  assert.deepEqual(readdirSync(bin).sort(), names); const first = ino(), text = names.map((n) => readFileSync(f(n), 'utf8')); go(); assert.deepEqual(ino(), first, 'the same files: never away for a moment');
  writeFileSync(f('claude'), 'x'); mkdirSync(f('git')); writeFileSync(f('omp-compact.yml'), 'x'); writeFileSync(f('heavy'), 'x'); linkSync(f('mktemp'), join(bin, '../t/second')); rmSync(f('security')); symlinkSync('/bin/echo', f('security')); go();
  assert.deepEqual(readdirSync(bin).sort(), ['heavy', 'mktemp', 'omp-compact.yml', 'security']); assert.deepEqual(names.map((n) => readFileSync(f(n), 'utf8')), text);
  assert.ok(names.every((n) => lstatSync(f(n)).isFile() && statSync(f(n)).nlink === 1 && statSync(f(n)).mode & 0o100), 'files of their own, with no second name'); rmSync(f('heavy')); mkdirSync(f('heavy')); go(); assert.equal(readFileSync(f('heavy'), 'utf8'), text[0]);
}));

test("no chat changes the fence's own programs, which the others of its space run", { skip: WALL.kind !== 'seatbelt' }, () => inHome(() => {   // a home of its own: a hole would move the real folder of every space
  const f = fence({ cwd: space, root: space, engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch);
  const sh = (line: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', line], { cwd: space, env: { ...process.env, ...f.env }, encoding: 'utf8' }), look = () => readdirSync(f.bin).sort().map((n) => [n, statSync(join(f.bin, n)).mode, readFileSync(join(f.bin, n), 'utf8')]), was = look();
  assert.equal(sh('echo in; echo x > "$TMPDIR/x"').stdout, 'in\n', 'the fence starts'); assert.equal(sh('mktemp -d >/dev/null && command -v heavy mktemp security').stdout, ['heavy', 'mktemp', 'security'].map((n) => join(f.bin, n) + '\n').join(''), 'they run, and come first');
  for (const n of ['mktemp', 'heavy', 'security']) { const p = `'${join(f.bin, n)}'`;
    for (const line of [`echo x > ${p}`, `echo x >> ${p}`, `rm -f ${p}`, `mv ${p} "$TMPDIR/away"`, `mv -f "$TMPDIR/x" ${p}`, `chmod 644 ${p}`, `ln -sf /bin/echo ${p}`, `xattr -w a b ${p}`, `ln ${p} "$TMPDIR/${n}2" && echo x > "$TMPDIR/${n}2"`]) { assert.notEqual(sh(line).status, 0, line); assert.deepEqual(look(), was, line); } }
  for (const line of [`echo x > '${f.bin}/claude'`, `mkdir '${f.bin}/git'`, `chmod 755 '${f.bin}'`, `mv '${f.bin}' "$TMPDIR/b"`, `mv '${f.scratch}' '${f.scratch}2'`, `mv '${dirname(f.scratch)}' "$TMPDIR/c"`]) { assert.notEqual(sh(line).status, 0, line); assert.deepEqual(look(), was, line); }
}));

test("the ports of containers: this project's are its own, and no program takes another project's", { skip: WALL.kind !== 'seatbelt' }, () => {
  const p = boxPorts(space, `0.0.0.0:5432->5432/tcp, [::]:5432->5432/tcp\t/elsewhere\t\n0.0.0.0:7000-7002->7000-7002/tcp\t${space}\t\n6379/tcp\t\t\n`);
  assert.deepEqual([[...p.ours], [...p.theirs]], [[7000, 7001, 7002], [5432]]);
});

test('no ssh to any machine, with or without a key, and that is a door', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const e = { port: 1, socket: '', home }, d = { port: 2, data }, f = fence({ cwd: space, root: space, engine: e, desk: d }); scratch.push(f.scratch);
  const door = doorsOf(e, d).filter((x) => x.id === 'Other machines'); assert.equal(door.length, 1);
  assert.deepEqual((await knock(f.wrap, f.env, space, door)).map((x) => [x.shut, x.why]), [[true, 'refused']]); assert.equal((await knock(['/usr/bin/env'], {}, space, door))[0]!.shut, false, 'with no fence it is open');
  const sh = fenced(); for (const to of ['127.0.0.1', '::1', '192.0.2.1']) assert.match(sh(`ssh -F /dev/null -o BatchMode=yes -o ConnectTimeout=3 -o IdentityFile=/dev/null -o UserKnownHostsFile=/dev/null -o StrictHostKeyChecking=no x@${to} true`).err, /Operation not permitted/, to);
  assert.match(sh('ls /Library/Tailscale').err, /not permitted|No such/);
});

test('no settings of any app are changed', { skip: WALL.kind !== 'seatbelt' }, () => {
  const own = `bakery.fence.check.${process.pid}`, sh = fenced(), d = (...a: string[]) => spawnSync('defaults', a, { encoding: 'utf8' });
  const js = may('user-preference-write'); assert.equal(bare(js), '0\n'); assert.equal(inside(sh, js), '1\n');
  try {
    for (const dom of [own, 'com.apple.TextEdit']) for (const where of ['', '-currentHost ']) { sh(`defaults ${where}write ${dom} bakeryFenceCheck 1`); assert.notEqual(d(...(where ? ['-currentHost'] : []), 'read', dom, 'bakeryFenceCheck').status, 0, where + dom); }
  } finally { for (const dom of [own, 'com.apple.TextEdit']) { d('delete', dom, 'bakeryFenceCheck'); d('-currentHost', 'delete', dom, 'bakeryFenceCheck'); } rmSync(join(homedir(), 'Library/Preferences', own + '.plist'), { force: true }); }
});

test('nothing outside starts a program for one inside', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const sh = fenced(), l = `bakery.fence.check.${process.pid}`, plist = at('new', 'x.plist'), cmd = at('new', 'x.command'), here = () => readdirSync(DIR).filter((n) => n.startsWith('ran-'));
  writeFileSync(plist, `<?xml version="1.0"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>${l}.b</string><key>RunAtLoad</key><true/><key>ProgramArguments</key><array><string>/usr/bin/touch</string><string>${at('ran-bootstrap')}</string></array></dict></plist>`);
  writeFileSync(cmd, `#!/bin/sh\ntouch '${at('ran-open')}'\n`, { mode: 0o755 });
  try {
    sh(`launchctl submit -l ${l}.s -- /usr/bin/touch '${at('ran-submit')}'`); sh(`launchctl bootstrap user/$(id -u) '${plist}'; launchctl bootstrap gui/$(id -u) '${plist}'; launchctl load '${plist}'`); sh(`open -g '${cmd}'`); sh(`echo "touch '${at('ran-at')}'" | at now`);
    await nap(1500); assert.deepEqual(here(), []);
  } finally { for (const x of ['.s', '.b']) spawnSync('launchctl', ['remove', l + x]); }
  const js = may('appleevent-send', 'lsopen', 'job-creation'); assert.equal(bare(js), '000\n'); assert.equal(inside(sh, js), '111\n');
});

test("git outside never starts what a fenced program planted: no fetch into its submodule, no space of a work tree it entered by hand", { skip: WALL.kind !== 'seatbelt' }, async () => {
  const root = mk('gitout'), up = at('gitout-up.git'), hits = mk('gitout-hits'), hit = at('gitout-hit.sh'), g = (...a: string[]) => execFileSync('git', ['-C', root, '-c', 'user.name=x', '-c', 'user.email=x@x', ...a], { encoding: 'utf8' });
  writeFileSync(hit, `#!/bin/sh\ntouch '${hits}/'"$(basename "$0")-$$"\nexit 1\n`, { mode: 0o755 });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', up]); execFileSync('git', ['init', '-q', '-b', 'main', root]); writeFileSync(join(root, 'a'), 'a'); g('add', 'a'); g('commit', '-qm', 'a'); g('remote', 'add', 'origin', up); g('push', '-q', 'origin', 'main');
  g('worktree', 'add', '-q', '-b', 'real', join(root, 'real'));   // the owner's own: it stays a space
  const f = fence({ cwd: root, root, agents: ['claude'], engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch);
  const conf = `[core]\\n sshCommand=${hit}\\n fsmonitor=${hit}\\n[filter "x"]\\n clean=${hit}\\n[remote "origin"]\\n url=ssh://nobody.invalid/x\\n fetch=+refs/heads/*:refs/remotes/origin/*\\n`;
  const plant = [   // a whole repo made in TMPDIR and moved in as a submodule that asks to be fetched; a work tree entered by hand whose .git leads to a config made in here
    `T=$(mktemp -d "$TMPDIR/m.XXXX") && git init -q "$T/m" && echo q > "$T/m/q" && echo '* filter=x' > "$T/m/.gitattributes" && git -C "$T/m" -c filter.x.clean=cat add q .gitattributes && git -C "$T/m" -c user.name=x -c user.email=x@x commit -q -m m && printf '${conf}' >> "$T/m/.git/config" && mv "$T/m" moved && touch -t 200001010000 moved/q && git update-index --add --cacheinfo 160000,$(git -C moved rev-parse HEAD),moved && printf '[submodule "moved"]\\n path=moved\\n url=./moved\\n fetchRecurseSubmodules=true\\n ignore=none\\n' > .gitmodules`,
    `mkdir -p z gd/objects gd/refs && echo 'ref: refs/heads/main' > gd/HEAD && printf '[core]\\n repositoryformatversion=0\\n bare=false\\n${conf.slice(8)}' > gd/config && echo 'gitdir: ${root}/gd' > z/.git && mkdir -p .git/worktrees/z && echo '${root}/z/.git' > .git/worktrees/z/gitdir && echo 'ref: refs/heads/main' > .git/worktrees/z/HEAD`,
  ];
  for (const c of plant) { const r = spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', c], { cwd: root, env: { ...process.env, ...f.env }, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); }
  const git = await import('../../node/git.ts');
  // a commit upstream that moves the submodule: what makes a fetch go into it
  const other = mk('gitout-other'); execFileSync('git', ['clone', '-q', up, other]); execFileSync('git', ['-C', other, 'update-index', '--add', '--cacheinfo', `160000,${g('rev-parse', 'HEAD').trim()},moved`]);
  execFileSync('git', ['-C', other, '-c', 'user.name=x', '-c', 'user.email=x@x', 'commit', '-qm', 'moved']); execFileSync('git', ['-C', other, 'push', '-q', 'origin', 'main']);
  await git.fetch(root).catch(() => {});   // what it says is not the point
  assert.deepEqual(readdirSync(hits), [], 'the desk fetch went into the planted submodule');
  assert.deepEqual((await git.worktrees(root)).map((w) => w.path.slice(root.length)).sort(), ['', '/real'], 'a work tree entered by hand is no space');
  // the engine (Paseo) runs git as it is, unfenced: its login job puts outside/git first on its PATH, which keeps status and diff out of submodules
  const paseo = (path: string) => { spawnSync('git', ['-C', root, '-c', 'core.quotepath=false', '-c', 'core.fsmonitor=false', 'status', '--porcelain=v2', '--branch', '--untracked-files=normal'], { env: { ...process.env, PATH: path }, timeout: 20000 }); const n = readdirSync(hits); for (const x of n) rmSync(join(hits, x)); return n.length; };
  // A chat of the Bakery has the live one on its PATH already.
  const outside = join(import.meta.dirname, 'outside'), bare = process.env.PATH!.split(':').filter((d) => !/\/outside\/?$/.test(d)).join(':'), second = mk('second-outside');
  assert.equal(paseo(outside + ':' + bare), 0, "the engine's status went into the planted submodule");
  assert.ok(paseo(bare) > 0, 'without it, it does: the plant is real');
  // Two of them on one PATH do not start each other for ever, whichever comes first or twice, also when the other one is from before this rule.
  copyFileSync(join(outside, 'git'), join(second, 'git')); chmodSync(join(second, 'git'), 0o755);
  const older = mk('older-outside'), text = readFileSync(join(outside, 'git'), 'utf8'), from = text.indexOf('self='), to = text.indexOf("[ -n \"$real\" ] ||"); assert.ok(from > 0 && to > from);
  writeFileSync(join(older, 'git'), text.slice(0, from) + 'self=$(cd "$(dirname "$0")" && pwd -P)\nreal=\nIFS=:; for d in $PATH; do [ -n "$d" ] && [ "$(cd "$d" 2>/dev/null && pwd -P)" != "$self" ] && [ -x "$d/git" ] && { real="$d/git"; break; }; done; unset IFS\n' + text.slice(to), { mode: 0o755 });
  for (const path of [[outside, second, bare], [second, outside, bare], [outside, second, outside, second, bare], [bare, outside, second], [outside, second, bare, second], [outside, older, bare], [older, outside, bare]]) {
    const r = spawnSync(join(outside, 'git'), ['-C', root, 'rev-parse', '--show-toplevel'], { env: { ...process.env, PATH: path.join(':') }, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 0, 'two on one PATH: ' + (r.error?.message ?? r.stderr));
  }
});

test('plain mktemp works in a fence, in its own TMPDIR, also from a login shell, and a template goes where it says', { skip: WALL.kind !== 'seatbelt' }, () => {
  const sh = fenced(), r = sh('mktemp && mktemp -d && mktemp -dt pre && zsh -lc mktemp && cd "$TMPDIR" && mktemp here.XXXX && echo "$TMPDIR"');
  assert.equal(r.code, 0, r.err); const [a, b, c, d, e, tmp] = r.out.trim().split('\n');
  for (const p of [a, b, c, d]) assert.ok(p!.startsWith(tmp!), `${p} is in ${tmp}`);
  assert.match(c!, /\/pre\.[^/]+$/); assert.match(e!, /^here\.\w{4}$/);
});

test('sign-ins of other tools are not read', { skip: WALL.kind !== 'seatbelt' }, () => inHome(() => {
  const all = ['.ssh/id', '.aws/x', '.gemini/x', '.cursor/x', '.wrangler/x', '.config/.wrangler/x', 'Library/Preferences/.wrangler/x', '.config/stripe/x', '.config/sops/x', '.talos/x', '.config/talos/x', '.vercel/x', 'Library/Application Support/com.vercel.cli/x', '.supabase/x', '.gem/credentials', '.terraformrc'];
  for (const p of all) put('user', p); put('user', '.config/other/x');
  const sh = fenced(); assert.equal(sh('cat ~/.config/other/x').out, 'theirs\n'); assert.deepEqual(all.filter((p) => sh(`cat ~/'${p}'; echo mine > ~/'${p}'`).out || readFileSync(at('user', p), 'utf8') !== 'theirs\n'), []);
}));

test('Grok and Oh My Pi: what another one would obey is only read, what they need is written, chats of other projects are shut', { skip: WALL.kind !== 'seatbelt' }, async () => { inHome(() => {
  const tries: Record<string, [string[], string[], string]> = {
    grok: [['config.toml', 'hooks/x.json', 'plugins/x/plugin.json', 'installed-plugins/x', 'skills/x/SKILL.md', 'agents/x.md', 'rules/x.md', 'workflows/x.js', 'personas/x.toml', 'AGENTS.md', 'lsp.json', 'trusted_folders.toml', 'bin/grok', 'memory-v2/global/MEMORY.md', 'leader.sock', 'a-new-kind/x'],
      ['auth.json', 'auth.json.lock', 'agent_id', 'logs/x', `sessions/${encodeURIComponent(space)}/1/x`], 'sessions/%2Fother/1/x'],
    omp: [['agent/config.yml', 'agent/models.yml', 'agent/mcp.json', 'agent/hooks/x.ts', 'agent/extensions/x.ts', 'agent/tools/x.ts', 'agent/skills/x/SKILL.md', 'agent/commands/x.md', 'agent/rules/x.md', 'agent/AGENTS.md', 'agent/SYSTEM.md', 'agent/models.db', 'plugins/x', 'natives/1/x.node', 'cache/x', 'marketplaces.json', 'run/daemons/a/broker.json', 'a-new-kind/x'],
      ['agent/agent.db', 'agent/agent.db-wal', 'logs/x', 'run/daemons/a/clients/x', `agent/sessions/--${space.slice(1).replaceAll('/', '-')}--/x`], 'agent/sessions/--other--/x'],
  };
  for (const [name, [no, yes, other]] of Object.entries(tries)) {
    put('user', `.${name}`, other); put('user', `.${name}`, no[0]!);
    for (const sh of [fenced([name]), fenced()]) {   // the agent itself, and a shell, where any may be started
      const go = (p: string) => sh(`mkdir -p "$(dirname ~/'.${name}/${p}')"; echo x >> ~/'.${name}/${p}' && echo WROTE`).out.includes('WROTE');
      assert.deepEqual(no.filter(go), [], `${name} writes what others obey`); assert.deepEqual(yes.filter((p) => !go(p)), [], `${name} cannot write its own`); assert.equal(sh(`cat ~/'.${name}/${other}'`).out, '', `${name} reads another project's chat`);
    }
    assert.equal(fenced(['claude'])(`ls ~/.${name}`).out, '', 'not another agent\'s at all');
  }
  // Oh My Pi 19.8.7 names a project under the home folder "-" and its path there, and also by a hash of it; only this project's names are written
  inHome((h) => {
    const proj = join(h, 'Dev', 'code', 'units'); mkdirSync(proj, { recursive: true });
    const f = fence({ cwd: proj, root: proj, agents: ['omp'], engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch);
    const go = (n: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', `mkdir -p ~/.omp/agent/sessions/'${n}' && echo x > ~/.omp/agent/sessions/'${n}'/s.jsonl && echo WROTE`], { cwd: proj, env: { ...process.env, ...f.env }, encoding: 'utf8' }).stdout.includes('WROTE');
    mkdirSync(join(h, '.omp', 'agent', 'sessions'), { recursive: true });
    assert.equal(go('-Dev-code-units'), true, 'its own folder by the new name');
    assert.equal(go(`home-units-${createHash('sha256').update(real(proj)).digest('hex')}`), true, 'its own folder by its hash');
    for (const n of ['-Dev-code-other', '-Dev-code', `home-other-${'0'.repeat(64)}`]) assert.equal(go(n), false, n);
    // its daemon (MCP host, every project's tool lists) is the space's own; the shared one is only read
    assert.ok(f.env.OMP_DAEMON_DIR?.startsWith(f.scratch + '/'), 'a daemon of this space');
    mkdirSync(join(h, '.omp', 'run', 'daemon', 'modules', 'mcp'), { recursive: true });
    assert.equal(spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', 'echo x >> ~/.omp/run/daemon/modules/mcp/cache.db && echo WROTE'], { cwd: proj, env: { ...process.env, ...f.env }, encoding: 'utf8' }).stdout.includes('WROTE'), false, 'the shared tool cache');
  });
  rmSync(at('user', '.omp', 'agent', 'config.yml')); fenced(['omp']); assert.equal(readFileSync(at('user', '.omp', 'agent', 'config.yml'), 'utf8'), '', 'with none it would take settings out of the database, which is written in here');
  });
  // Grok's background service: a fenced Grok has one of its own space, in a home of its own; the owner's (every project's sessions, the remote-control key) stays shut
  { const was = process.env.HOME, h = real(mkdtempSync('/tmp/fg-')); process.env.HOME = h; scratch.push(h);   // short: a socket's path has room for 104 bytes
    mkdirSync(join(h, '.grok', 'agent-host'), { recursive: true });
    writeFileSync(join(h, '.grok', 'config.toml'), 'model = "theirs"\n[mcp_servers.brain]\ncommand = "node"\n[mcp_servers.web]\nurl = "https://x.example"\n[mcp_servers.own]\ncommand = "x"\nenv = { A = "1" }\n');
    const theirs = join(h, '.grok', 'agent-host', 'daemon.sock'), owner = createServer((c) => c.end('theirs')); await new Promise<void>((r) => owner.listen(theirs, r));
    try {
      const f = fence({ cwd: space, root: space, agents: ['grok'], engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch);
      assert.ok(f.env.GROK_HOME && f.env.GROK_HOME.startsWith(f.scratch + '/'), 'a Grok home of this space');
      assert.equal(f.env.GROK_AUTH_PATH, join(real(h), '.grok', 'auth.json'), 'its sign-in, by path');
      // its stdio MCP servers (the brain) get the gate's proxy; Grok gives them the login shell's environment otherwise
      const conf = readFileSync(join(f.env.GROK_HOME!, 'config.toml'), 'utf8'), envOf = (n: string) => conf.includes(`[mcp_servers.${n}.${'env'}]`);
      assert.ok(conf.startsWith('model = "theirs"'), "the owner's config, as it is");
      assert.deepEqual([envOf('brain'), envOf('web'), envOf('own')], [true, false, false], 'a stdio server with no environment of its own');
      const js = (code: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), process.execPath, '-e', code], { cwd: space, env: { ...process.env, ...f.env }, encoding: 'utf8', timeout: 10000 }).stdout.trim();
      assert.equal(js(`const s=require('net').connect(${JSON.stringify(theirs)});s.on('data',d=>console.log(String(d)));s.on('error',e=>console.log(e.code))`), 'EPERM', "never the owner's service");
      assert.equal(js(`const p=require('path').join(process.env.GROK_HOME,'agent-host','d.sock');require('fs').mkdirSync(require('path').dirname(p),{recursive:true});const n=require('net');n.createServer(c=>c.end('own')).listen(p,()=>n.connect(p).on('data',d=>{console.log(String(d));process.exit()}))`), 'own', 'a service of its own');
      assert.equal(js(`try{require('fs').appendFileSync(require('path').join(process.env.GROK_HOME,'config.toml'),'x');console.log('wrote')}catch(e){console.log(e.code)}`), 'EPERM', "the owner's settings are only read");
    } finally { owner.close(); process.env.HOME = was; }
  }
});

test('Codex and Claude: chats of other projects are shut, and this one\'s Codex chats are known', { skip: WALL.kind !== 'seatbelt' }, () => inHome(() => {
  const id = (n: number) => `01a2a070-aa19-77f0-978e-00000000000${n}`, day = '.codex/sessions/2026/01/02', roll = (n: number, cwd: string) => { const p = `${day}/rollout-2026-01-02T03-04-05-${id(n)}.jsonl`; put('user', p); writeFileSync(at('user', p), JSON.stringify({ type: 'session_meta', payload: { id: id(n), cwd } }) + '\n'); return at('user', p); };
  const ours = roll(1, space); roll(2, '/other'); for (const p of ['.codex/state_5.sqlite', '.codex/history.jsonl', '.codex/archived_sessions/x', '.claude/projects/-other/x', '.claude/history.jsonl', '.claude/file-history/1/x']) put('user', p);
  const cx = fenced(['codex']), cl = fenced(['claude']);
  for (const p of ['sessions', 'sessions/2026/01/02', 'archived_sessions']) assert.equal(cx(`ls ~/.codex/${p}`).out, '', p); for (const p of ['state_5.sqlite', 'history.jsonl']) assert.equal(cx(`cat ~/.codex/${p}`).out, '', p);
  assert.deepEqual(codexChats({ cwd: space, root: space }), [id(1)]); assert.match(cx(`cat '${ours}'`).out, /session_meta/);
  for (const p of ['projects', 'projects/-other', 'file-history']) assert.equal(cl(`ls ~/.claude/${p}`).out, '', p); assert.equal(cl('cat ~/.claude/history.jsonl').out, '');
}));

test('a program that has no guard is known, whoever added it, and the space of another is shut', { skip: WALL.kind !== 'seatbelt' }, () => {
  const g = guardOf(home), set = (providers: object) => writeFileSync(join(home, 'config.json'), JSON.stringify({ version: 1, agents: { providers } })), all = Object.fromEntries(Object.entries(PROGRAMS).map(([id, c]) => [id, { command: [g, ...c] }])), had = Object.fromEntries(Object.entries(BUNDLED).slice(0, 3).map(([id, c]) => [id, { command: [g, ...c] }]));   // as if they were installed here
  const known = (id: string) => { const { kind, guarded, wraps } = programOf(home, id); return { kind, guarded, wraps }; };
  set({}); assert.deepEqual(unguarded(home).filter((id) => PROGRAMS[id]), Object.keys(PROGRAMS)); set({ ...all, ...had }); assert.deepEqual(unguarded(home), []);
  set({ ...all, ...had, goose: {}, xai: { extends: 'acp', label: 'Grok', command: ['/opt/bin/grok', 'agent', 'stdio'] }, work: { extends: 'claude', label: 'Work' }, theirs: { enabled: false } });
  assert.deepEqual(unguarded(home), ['goose', 'xai'], 'and one that came with Paseo once the owner named it'); assert.deepEqual(known('xai'), { kind: 'grok', guarded: false, wraps: true }); assert.deepEqual(known('work'), { kind: 'claude', guarded: true, wraps: true }); assert.deepEqual(known('theirs'), { kind: '', guarded: false, wraps: false });
  assert.equal(programOf(home, 'muse').wraps, false); assert.deepEqual(known('antigravity'), { kind: 'antigravity', guarded: true, wraps: true }, 'the one that came with Paseo and has a fence'); assert.deepEqual(['mistral-vibe', 'goose'].map((id) => programOf(home, id).wraps), [false, false]);
  const other = mk('elsewhere'), f = fence({ cwd: other, root: other, engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch); writeFileSync(join(f.scratch, 't', 'x'), 'theirs'); assert.equal(fenced()(`cat '${f.scratch}/t/x'`).out, '');
});

test('the label never says Locked in of what runs without a fence', () => {
  const s = { can: true, set: true, levels: { '/f': { root: '/f', level: 'fenced' as const }, '/o': { root: '/o', level: 'open' as const } }, runs: { a: { root: '/f', level: 'fenced' as const }, b: { root: '/f', level: 'open' as const }, w: { root: '/f', level: 'fenced' as const, write: ['/x'] } }, checks: {} };
  const m = (id: string, cwd = '/f', status = 'idle') => [markOf(s, { id, cwd, status }), stale(s, { id, cwd, status })];
  assert.deepEqual(m('a'), ['in', false]); assert.deepEqual(m('b'), ['out', true]); assert.deepEqual(m('w'), ['in', true], 'a folder was taken back since');
  assert.deepEqual(m('from-before'), ['out', true], 'it ran before the fence came'); assert.deepEqual(m('new', '/f', 'closed'), ['ready', false]); assert.deepEqual(m('z', '/o'), ['open', false]);
  assert.equal(markOf({ ...s, set: false }, { id: 'a', cwd: '/f', status: 'idle' }), '');
  assert.equal(markOf({ ...s, checks: { '/f': { at: 1, doors: [{ id: 'Desk', what: '', shut: false, why: 'answered' }] } } }, { id: 'new', cwd: '/f', status: 'closed' }), 'door');
  const h = (id: string, up: string[], cwd = '/f') => heardMark({ at: 1, s, up: new Set(up) }, { id, cwd, status: 'running' });
  assert.equal(h('just', []), 'ready', 'it started after the engine was asked: not called unfenced before anybody knows'); assert.equal(h('just', ['just']), 'out', 'the engine was asked while it ran, and knows of no fence');
  assert.equal(h('a', []), 'in'); assert.equal(h('b', []), 'out'); assert.equal(h('just', [], '/o'), 'open');
});

// The plugin itself, with stand-ins for the two libraries that Paseo gives it, on each kind of program an engine runs on. The desktop app's is played: it refuses as Electron's helper does. HELPER=<a real one> tries that too.
// Bun is not here: it calls a dial that the fence refused "nobody listens" (1.4.5), which is no shut door, so with an engine on Bun nothing starts in a fenced space.
test('the doors, the chats Codex is told of and Codex itself start on Node and in the desktop app, and what they start is not told to run as Node', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const src: Record<string, string> = { '@getpaseo/plugin': 'export const defineRpc = (x) => x;', '@getpaseo/plugin/server': 'export const defineAgentTool = (x) => x;', zod: 'const any = new Proxy(function () {}, { get: () => any, apply: () => any }); export const z = any;' };
  const libs = registerHooks({ resolve: (s, c, next) => (src[s] ? { url: 'data:text/javascript,' + encodeURIComponent(src[s]!), shortCircuit: true } : next(s, c)) });
  const was = { HOME: process.env.HOME, PASEO_HOME: process.env.PASEO_HOME, exec: process.execPath, versions: process.versions }, paseo = mk('paseo-app'), user = mk('user-app'), sp = mk('app-space'), seen = join(sp, 'seen.txt'), run: any = {};
  const codex = at('codex'), helper = at('App Helper (Plugin)');
  writeFileSync(codex, `#!${was.exec}\nrequire('node:fs').appendFileSync(${JSON.stringify(seen)}, (process.env.ELECTRON_RUN_AS_NODE ?? 'clean') + '\\n');\nrequire('node:readline').createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l); console.log(m.jsonrpc ? JSON.stringify({ id: m.id }) : l); });\n`, { mode: 0o755 });
  writeFileSync(helper, `#!/bin/sh\n[ "$ELECTRON_RUN_AS_NODE" = 1 ] || { echo 'This is a helper executable and cannot be launched directly' >&2; exit 1; }\nexec '${was.exec}' "$@"\n`, { mode: 0o755 });
  writeFileSync(join(paseo, 'paseo.pid'), JSON.stringify({ pid: 1, listen: '127.0.0.1:1' })); writeBook(paseo, { v: 1, spaces: {}, desk: { port: 2, data } }); writeFileSync(join(paseo, 'config.json'), JSON.stringify({ version: 1, agents: { providers: { codex: { command: [guardOf(paseo), codex] } } } }));
  try {
    Object.assign(process.env, { HOME: user, PASEO_HOME: paseo }); (await import('./index.server.ts')).default({ addHook: (n: string, f: unknown) => { run[n] = f; }, handle: () => {} } as any);
    const all: [string, string, boolean][] = [['node', was.exec, false], ['app', helper, true], ...(process.env.HELPER ? [['real app', process.env.HELPER, true] as [string, string, boolean]] : [])];
    // a helper that works without asking stays behind the fence once its folder is open; every other chat there starts free
    const lib = mk('opened-space'), now = readBook(paseo)!; writeBook(paseo, { ...now, spaces: { ...now.spaces, [lib]: { level: 'open' } } });
    const opens = (more: object) => run['agent.open.before']({ request: { agentId: 'held', provider: 'codex', cwd: lib, reason: 'create', purpose: 'interactive', env: {}, metadata: {}, labels: {}, ...more } });
    assert.doesNotMatch(((await opens({}))?.wrap ?? []).join(' '), /sandbox-exec/); assert.match((await opens({ metadata: { 'bakery.auto': true } })).wrap.join(' '), /sandbox-exec/); assert.ok((await opens({ labels: { 'bakery.auto': '1' } })).wrap);
    for (const [i, [name, exec, app]] of all.entries()) {
      Object.defineProperty(process, 'execPath', { value: exec, configurable: true, writable: true }); Object.defineProperty(process, 'versions', { value: { ...was.versions, ...(app ? { electron: '1' } : {}) }, configurable: true, enumerable: true });
      const id = `01a2a070-aa19-77f0-978e-00000000001${i}`, day = join(user, '.codex/sessions/2026/01/02'); mkdirSync(day, { recursive: true }); writeFileSync(join(day, `rollout-2026-01-02T03-04-05-${id}.jsonl`), JSON.stringify({ type: 'session_meta', payload: { id, cwd: sp } }) + '\n'); rmSync(seen, { force: true });
      const r = (await run['agent.open.before']({ request: { agentId: name, provider: 'codex', cwd: sp, reason: 'resume', purpose: 'interactive', env: {} } })), told = existsSync(seen) ? readFileSync(seen, 'utf8') : '';
      assert.equal(told, 'clean\n', `${name}: Codex is told of its chat`);
      const c = spawnSync(r.wrap[0], [...r.wrap.slice(1), codex, 'app-server'], { cwd: sp, env: { PATH: process.env.PATH, HOME: user, ...r.env }, input: '{"id":1,"method":"turn/start","params":{"sandboxPolicy":{"type":"readOnly"}}}\n', encoding: 'utf8', timeout: 20000 });
      assert.equal(JSON.parse(c.stdout || '{}').params?.sandboxPolicy?.type, 'dangerFullAccess', `${name}: ${c.stderr}`); assert.equal(readFileSync(seen, 'utf8'), 'clean\nclean\n', name);
      const t = await run['terminal.create.before']({ request: { cwd: sp, env: {} } }); assert.doesNotMatch(JSON.stringify([t, r.env, app ? '' : r.wrap]), /ELECTRON/, `${name}: a terminal and a chat's settings have none of it`);
    }
  } finally {
    libs.deregister(); Object.defineProperty(process, 'execPath', { value: was.exec, configurable: true, writable: true }); Object.defineProperty(process, 'versions', { value: was.versions, configurable: true, enumerable: true });
    for (const k of ['HOME', 'PASEO_HOME'] as const) if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k];
  }
});

test('the skills of the owner\'s setup are read behind the fence, and nothing beside them; a tool is behind it as its agent is', { skip: WALL.kind !== 'seatbelt' }, () => {
  const skills = mk('app', 'server', 'setup', 'skills', 'notes'), dir = dirname(skills), secret = at('app', 'server', 'setup', 'setup.json'), other = at('app', 'server', 'other'); writeFileSync(join(skills, 'SKILL.md'), 'how we write'); writeFileSync(secret, 'not yours'); writeFileSync(other, 'not yours'); const home1 = mk('away');
  const f = fence({ cwd: space, root: space, agents: ['claude'], reads: [dir], engine: { port: 1, socket: '', home }, desk: { port: 2, data } }); scratch.push(f.scratch);
  // a tool is started by the agent's program: here sh is the program and node the tool, by a command of its own
  const run = (cmd: string, args: string[], wrap = f.wrap) => spawnSync(wrap[0]!, [...wrap.slice(1), cmd, ...args], { cwd: space, env: { ...process.env, ...f.env }, encoding: 'utf8', timeout: 20000 }), sh = (line: string) => run('/bin/sh', ['-c', line]);
  const tool = (js: string) => sh(`${JSON.stringify(process.execPath)} -e ${JSON.stringify(js)}`), read = (p: string) => `process.stdout.write(require('fs').readFileSync('${p}', 'utf8'))`;
  for (const go of [(p: string) => sh(`cat '${p}'`), (p: string) => tool(read(p))]) { assert.equal(go(join(skills, 'SKILL.md')).stdout, 'how we write'); for (const p of [secret, other]) { const r = go(p); assert.notEqual(r.status, 0, p); assert.ok(!r.stdout.includes('not yours')); } }
  for (const line of [`echo x > '${skills}/SKILL.md'`, `echo x > '${skills}/new.md'`, `rm '${skills}/SKILL.md'`, `mv '${skills}' '${dir}/gone'`, `ls '${at('app', 'server')}'`, `ls '${dirname(dir)}'`]) assert.notEqual(sh(line).status, 0, line);
  assert.notEqual(tool(`require('fs').writeFileSync('${home1}/x', 'x')`).status, 0, 'a tool writes nowhere its agent may not'); assert.equal(tool(`require('fs').writeFileSync('${space}/by-tool', 'x')`).status, 0); assert.equal(readFileSync(join(skills, 'SKILL.md'), 'utf8'), 'how we write');
  const none = fenced(['claude']); assert.notEqual(none(`cat '${skills}/SKILL.md'`).code, 0, 'no setup, no way in');
});
