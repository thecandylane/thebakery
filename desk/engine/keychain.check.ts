// node --test desk/engine/keychain.check.ts: the login keychain is shut in a fence, but for the agent program's own sign-in (server/keychain.ts). No keychain is read, listed or written here: a toy with made-up
// values stands in the place of /usr/bin/security, Apple's own is only asked for its help, and the services are looked up with no question to them. The first three run anywhere, the wall outside a fence.
// CLAUDE=1 also runs the installed Claude Code behind the wall, with a home of its own and a made-up sign-in: `claude auth status`, which asks no model.
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { CAN, fence, PROGRAMS, real } from './server/fence.ts';
import { Gate } from './server/gate.ts';
import { ask, OWN, parse, SECURITY } from './server/keychain.ts';

const ME = userInfo().username, ITEM = 'Claude Code-credentials', INSIDE = !!process.env.BAKERY_FENCE, hex = (s: string) => Buffer.from(s).toString('hex');
// The toy: one file for each item, and a line for each call, with what came on stdin
const TOY = `#!${process.execPath}
const fs = require('node:fs'), { join } = require('node:path'), dir = __dirname; let a = process.argv.slice(2); const input = a[0] === '-i' ? fs.readFileSync(0, 'utf8') : '';
fs.appendFileSync(join(dir, 'calls'), JSON.stringify({ args: a, input }) + '\\n');
if (a[0] === '-i') a = [...input.matchAll(/"([^"]*)"|([^\\s"]+)/g)].map((m) => m[1] ?? m[2]);
const v = (k) => a[a.indexOf(k) + 1], file = join(dir, Buffer.from(v('-s') + '|' + v('-a')).toString('hex').slice(0, 200));
if (a[0] === 'show-keychain-info') process.exit(0);
if (a[0] === 'add-generic-password') { fs.writeFileSync(file, Buffer.from(v('-X'), 'hex')); process.exit(0); }
if (!fs.existsSync(file)) { console.error('no such item: ' + a.join(' ')); process.exit(44); }
if (a[0] === 'find-generic-password') console.log(fs.readFileSync(file, 'utf8')); else fs.rmSync(file);`;
const make = () => {
  const dir = real(mkdtempSync(join(tmpdir(), 'keychain-'))), tool = join(dir, 'toy', 'security'), home = join(dir, 'paseo'), shim = join(dir, 'shim');
  for (const d of ['toy', 'paseo', 'space', 'user', 'app/server']) mkdirSync(join(dir, d), { recursive: true }); writeFileSync(tool, TOY, { mode: 0o755 }); writeFileSync(shim, SECURITY, { mode: 0o755 });
  return { dir, tool, home, shim, gate: new Gate(home, undefined, 300, 1, tool), calls: () => (existsSync(join(dir, 'toy/calls')) ? readFileSync(join(dir, 'toy/calls'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { args: string[]; input: string }) : []) };
};
// Never spawnSync where the gate must answer: it lives in this process
const run = (cmd: string[], env: Record<string, string | undefined>, input = '', cwd?: string) => new Promise<{ code: number; out: string; err: string }>((done) => { const c = execFile(cmd[0]!, cmd.slice(1), { env: env as NodeJS.ProcessEnv, cwd, timeout: 60000 }, (e, out, err) => done({ code: e ? Number(e.code) || 1 : 0, out, err })); c.stdin!.on('error', () => {}); c.stdin!.end(input); });
const find = (s: string, a = ME) => ['find-generic-password', '-a', a, '-w', '-s', s], add = (s: string, v: string) => `add-generic-password -U -a "${ME}" -s "${s}" -X "${hex(v)}"\n`;

test('only the calls of the program itself are taken, and only for its own items', async () => {
  const c = { op: 'add', account: ME, service: ITEM, hex: 'ab' }; assert.deepEqual(parse(['-i'], `add-generic-password -U -a "${ME}" -s "${ITEM}" -X "ab"\n`), c); assert.deepEqual(parse(['add-generic-password', '-U', '-a', ME, '-s', ITEM, '-X', 'ab'], ''), c);
  for (const [a, i] of [[['dump-keychain'], ''], [['list-keychains'], ''], [['-i'], 'dump-keychain\n'], [['-i'], add(ITEM, 'x') + 'dump-keychain\n'], [['-i'], add(ITEM, 'x').replace('\n', ' "/x.keychain"\n')], [['-i', '-p', 'x'], add(ITEM, 'x')], [[...find(ITEM), '/x.keychain'], ''],
    [['find-generic-password', '-s', ITEM, '-g'], ''], [['find-generic-password', '-w', '-s', ITEM], ''], [['find-generic-password', '-w', '-a', ME], ''], [[...find(ITEM), '-s', 'gh:github.com'], ''], [['find-internet-password', '-a', ME, '-w', '-s', ITEM], ''], [['add-generic-password', '-U', '-a', ME, '-s', ITEM, '-w', 'x'], ''], [[], '']] as [string[], string][]) assert.equal(parse(a, i), null, a.join(' ') + i);
  assert.deepEqual(Object.keys(OWN).filter((k) => !PROGRAMS[k]), [], 'a row is a program of the fence');
  const { dir, tool, gate, calls } = make();
  try {
    for (const [who, args] of [[['claude'], find('gh:github.com')], [['claude'], find(ITEM, 'other')], [['claude'], find(ITEM + '-0a1b2c3d')], [['claude'], find(ITEM + 'x')], [['claude'], ['delete-generic-password', '-a', ME, '-s', ITEM]], [['claude'], ['add-generic-password', '-U', '-a', ME, '-s', 'Claude Code', '-X', 'ab']],
      [['codex'], find(ITEM)], [[], find(ITEM)], [['constructor'], find(ITEM)], [['codex'], ['show-keychain-info']]] as [string[], string[]][]) { const r = await ask(who, args, '', tool); assert.deepEqual([r.code, r.out.length], [1, 0], args.join(' ')); assert.match(r.err, /keychain is shut/); assert.ok(!r.err.includes(args.at(-1)!), 'and does not repeat what was asked'); }
    assert.deepEqual(calls(), [], 'the tool was never started');
  } finally { gate.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('Claude Code reads its sign-in and writes a renewed one, by the gate, with the pass of its launch alone', async () => {
  const { dir, home, tool, shim, gate, calls } = make(), secret = JSON.stringify({ claudeAiOauth: { accessToken: 'made-up ä' } }), long = 'made-up-'.repeat(700);
  try {
    const claude = (await gate.launch('a', 'one', dir, ['claude']))!, codex = (await gate.launch('b', 'one', dir, ['codex']))!, bare = (await gate.launch('c', 'one', dir))!;
    const go = (p: { proxy: string } | null, args: string[], input = '') => run([shim, ...args], p ? { HTTP_PROXY: p.proxy } : {}, input);
    assert.deepEqual(await go(claude, ['-i'], add(ITEM, secret)), { code: 0, out: '', err: '' }); assert.deepEqual(await go(claude, find(ITEM)), { code: 0, out: secret + '\n', err: '' });
    assert.ok(!JSON.stringify(calls().map((c) => c.args)).includes(hex(secret)), 'the secret is in no argument list'); assert.equal((await go(claude, ['show-keychain-info'])).code, 0);
    assert.equal((await go(claude, ['add-generic-password', '-U', '-a', ME, '-s', ITEM, '-X', hex(long)])).code, 0, 'more than one line of the tool takes'); assert.equal((await go(claude, find(ITEM))).out, long + '\n');
    const none = await go(claude, find('Claude Code')); assert.deepEqual([none.code, none.out], [44, ''], 'no such item is told as the tool tells it'); assert.ok(!none.err.includes(ME), 'without the words of the tool, which repeat the call');
    let had = calls().length; const forged = { proxy: claude.proxy.replace(/:[0-9a-f]+@/, ':' + '0'.repeat(64) + '@') }, other = { proxy: claude.proxy.replace(/\d+$/, String(codex.port)) };
    for (const [p, args] of [[claude, find('gh:github.com')], [codex, find(ITEM)], [bare, find(ITEM)], [forged, find(ITEM)], [other, find(ITEM)], [null, find(ITEM)]] as const) { const r = await go(p, [...args]); assert.deepEqual([r.code, r.out], [1, ''], args.join(' ')); assert.match(r.err, /^The Bakery's fence: the keychain is shut/); }
    const saved = (gate as any).saved.launches; delete saved.find((l: any) => l.chat === 'c').agents; assert.equal((await go(bare, find(ITEM))).code, 1); gate.agentsOf = async (chat) => (chat === 'c' ? ['claude'] : []); assert.equal((await go(bare, find(ITEM))).code, 0, 'one from before the rule: by the program it is');
    gate.agentsOf = async () => { throw new Error('no engine'); }; assert.equal((await go(bare, find(ITEM))).code, 1); assert.equal((await go(claude, find(ITEM))).code, 0); had = calls().length;
    gate.revoke('a'); assert.equal((await go(claude, find(ITEM))).code, 1, 'a chat that ended'); assert.equal(calls().length, had, 'the tool was not started for any of these');
    const kept = readFileSync(join(home, 'bakery-fence/gate.json'), 'utf8'); assert.ok(!kept.includes('made-up') && !kept.includes(hex(secret).slice(0, 40)), 'the gate writes nothing of it down');
    gate.close(); const again = new Gate(home, undefined, 300, 1, tool); assert.deepEqual((again as any).saved.launches.filter((l: any) => l.chat).map((l: any) => l.agents?.[0]), ['codex', undefined], 'kept over a reload'); again.close(); const gone = await go(codex, find(ITEM)); assert.deepEqual([gone.code, gone.out], [1, '']); assert.match(gone.err, /does not answer/);
  } finally { gate.close(); rmSync(dir, { recursive: true, force: true }); }
});

// Looks a service up as the framework would, and says nothing to it. 0: there; 1100: the wall refuses; 1102: no such name.
const DOOR = `ObjC.bindFunction('task_self_trap', ['unsigned int', []]); ObjC.bindFunction('task_get_special_port', ['int', ['unsigned int', 'int', 'void *']]); ObjC.bindFunction('bootstrap_look_up', ['int', ['unsigned int', 'char *', 'void *']]);
function run(names) { const b = $.NSMutableData.dataWithLength(4), p = $.NSMutableData.dataWithLength(4), t = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; $.task_get_special_port($.task_self_trap(), 4, b.mutableBytes);
  const c = [...ObjC.unwrap(b.base64EncodedStringWithOptions(0))].map((x) => Math.max(0, t.indexOf(x))), port = (c[0] << 2 | c[1] >> 4) + ((c[1] & 15) << 4 | c[2] >> 2) * 256 + ((c[2] & 3) << 6 | c[3]) * 65536 + (c[4] << 2 | c[5] >> 4) * 16777216;
  return names.map((n) => $.bootstrap_look_up(port, n, p.mutableBytes)).join(' '); }`;
const SHUT = ['com.apple.SecurityServer', 'com.apple.securityd.xpc', 'com.apple.securityd.general', 'com.apple.security.octagon'], look = ['/usr/bin/osascript', '-l', 'JavaScript', '-e', DOOR, ...SHUT, 'com.apple.trustd.agent', 'com.apple.nobody.here'];

test('the lookup of a service tells an open door from none', { skip: !CAN }, () => {
  const got = spawnSync(look[0]!, look.slice(1), { encoding: 'utf8' }).stdout.trim().split(' '); assert.equal(got.length, SHUT.length + 2, 'it ran'); assert.deepEqual(got.slice(-2), ['0', '1102']);
  if (!INSIDE) assert.deepEqual(got.slice(0, SHUT.length), SHUT.map(() => '0'), 'with no fence they are open');
});

test('behind the wall: no tool, no service, no file; the program\'s own sign-in comes by the gate', { skip: !CAN ? 'macOS only' : INSIDE ? 'one fence does not start in another: run it outside' : false }, async () => {
  const { dir, home, gate, calls } = make(), was = process.env.HOME, user = join(dir, 'user'), space = join(dir, 'space'), scratch = new Set<string>(), secret = JSON.stringify({ claudeAiOauth: { accessToken: 'made-up', refreshToken: 'made-up', expiresAt: Date.now() + 86400000 * 300, scopes: ['user:inference', 'user:profile'], subscriptionType: 'max' } });
  try {
    process.env.HOME = user; const file = join(user, 'Library/Keychains/login.keychain-db'); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, 'made-up'); mkdirSync(join(user, '.claude'));
    const go = async (agents: string[] | undefined, chat: string) => { const f = fence({ cwd: space, root: space, agents, engine: { port: 1, socket: '', home }, desk: { port: 2, data: join(dir, 'app/server') }, gate: await gate.launch(chat, 'one', space, agents) }); scratch.add(f.scratch);
      const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC)/.test(k))), ...f.env, PATH: `${f.bin}:${process.env.PATH}` }; return { bin: f.bin, run: (cmd: string[], input = '') => run([...f.wrap, ...cmd], env, input, space) }; };
    const claude = await go(['claude'], 'a'), codex = await go(['codex'], 'b'), shell = await go(undefined, 'Command'), copy = join(space, 'copy'); copyFileSync('/usr/bin/security', copy);
    assert.equal((await run(['/usr/bin/security', 'help'], process.env)).code, 0, 'the tool starts with no fence');
    for (const [n, x] of Object.entries({ claude, codex, shell })) {
      assert.equal((await x.run(['/bin/echo', 'in'])).out, 'in\n', 'the fence starts');
      const t = await x.run(['/bin/sh', '-c', '/usr/bin/security help 2>&1']); assert.notEqual(t.code, 0, n); assert.match(t.out, /not permitted/i, n);
      assert.deepEqual((await x.run(look)).out.trim().split(' '), [...SHUT.map(() => '1100'), '0', '1102'], n + ': the keychain\'s services are shut, trustd is not');
      assert.notEqual((await x.run(['/bin/cat', file])).code, 0, n); assert.equal((await x.run(['/bin/sh', '-c', 'command -v security'])).out.trim(), join(x.bin, 'security'), n);
      assert.notEqual((await x.run(['/bin/sh', '-c', `echo x > '${join(x.bin, 'security')}'`])).code, 0, 'nobody in there changes it');
    }
    assert.equal((await claude.run(['security', '-i'], add(ITEM, secret))).code, 0); assert.equal((await claude.run(['security', ...find(ITEM)])).out, secret + '\n');
    const had = calls().length; for (const x of [codex, shell]) assert.deepEqual([(await x.run(['security', ...find(ITEM)])).code, calls().length], [1, had]); assert.equal((await claude.run(['security', ...find('gh:github.com')])).code, 1); assert.equal(calls().length, had);
    // the plain file Claude Code falls back to: not made in here; where it is there already it is written as before
    const plain = join(user, '.claude/.credentials.json'), put = ['/bin/sh', '-c', 'echo new > "$HOME/.claude/.credentials.json"']; assert.notEqual((await claude.run(put)).code, 0); assert.ok(!existsSync(plain)); assert.notEqual((await claude.run(['/bin/sh', '-c', 'echo x > "$HOME/.claude/y" && mv "$HOME/.claude/y" "$HOME/.claude/.credentials.json"'])).code, 0); assert.ok(!existsSync(plain) && existsSync(join(user, '.claude/y')), 'the folder is written, that file is not made');
    writeFileSync(plain, 'old\n'); assert.equal((await (await go(['claude'], 'd')).run(put)).code, 0); assert.equal(readFileSync(plain, 'utf8'), 'new\n'); rmSync(plain);
    // not asserted: what a program that signs or makes a copy of the tool meets in there
    copyFileSync('/bin/echo', join(space, 'bare')); const signs = await claude.run(['/usr/bin/codesign', '-f', '-s', '-', join(space, 'bare')]), copied = await claude.run([copy, 'help']);
    console.log(`WALL OK. codesign with no identity: ${signs.code ? 'fails: ' + signs.err.trim() : 'works'}. A copy of the tool ${copied.code ? 'does not start' : 'starts, with no service to ask'}.`);
    if (process.env.CLAUDE) {
      const bin = (process.env.PATH ?? '').split(':').map((d) => join(d, 'claude')).find((p) => existsSync(p)); assert.ok(bin, 'claude is on the PATH');
      const s = await claude.run([bin, 'auth', 'status', '--json']), mine = calls().slice(had); console.log('CLAUDE', s.code, 'asked the tool:', mine.map((c) => c.args.filter((a) => !/^[0-9a-f]{40,}$/.test(a)).join(' ')).join(' | ') || 'nothing');
      assert.equal(JSON.parse(s.out).loggedIn, true, 'Claude Code finds its sign-in by the gate'); assert.ok(mine.some((c) => c.args.includes(ITEM)));
    }
  } finally { process.env.HOME = was; gate.close(); for (const d of [dir, ...scratch]) rmSync(d, { recursive: true, force: true }); }
});
