// Two throwaway engines, one connected to the other, and a desk on the first: the files and the changes of a project on the other machine are read there, through the
// same route its chats take, and nothing else is changed there; then a commit there by its own git, and a push: refused by a remote that wants a sign-in, then to a bare repo.
// No agent is started. Engines on 47951 and 47952, desk on 47953, a remote that wants a sign-in on 47954. node desk/e2e/farfiles.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// The other machine's git knows only its own settings: who commits there, and no sign-in of this one.
const DIR = mkdtempSync(join(tmpdir(), 'desk-farfiles-')), PORT = '47953', B = `http://127.0.0.1:${PORT}`, GITCONF = join(DIR, 'there.gitconfig');
const env = (h: string) => ({ ...process.env, PASEO_HOME: join(DIR, h), ...(h === 'there' ? { GIT_CONFIG_GLOBAL: GITCONF, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } : {}) });
writeFileSync(GITCONF, '[user]\n\tname = Far\n\temail = far@example.com\n[commit]\n\tgpgsign = false\n');
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: GITCONF, GIT_CONFIG_NOSYSTEM: '1' } }).trim();
const locked = createServer((_, r) => { r.writeHead(401, { 'WWW-Authenticate': 'Basic realm="toy"' }); r.end(); });
const paseo = (h: string, cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }) || 'null');
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 90): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(400); } };
const get = async (p: string): Promise<any> => { const r = await fetch(B + p); return r.status === 204 ? null : r.json(); }, post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
const engine = (h: string) => execFileSync('paseo', ['daemon', 'start', '--home', join(DIR, h), '--timeout', '90'], { env: env(h), stdio: 'ignore', timeout: 120000 }), halt = (h: string) => { try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it was not running */ } };
let desk: ReturnType<typeof spawn> | null = null;
try {
  await new Promise<void>((ok) => locked.listen(47954, '127.0.0.1', ok));
  const there = join(DIR, 'there-files', 'toy');
  for (const [h, port] of [['here', '47951'], ['there', '47952']] as const) {
    const toy = join(DIR, `${h}-files`, 'toy'); mkdirSync(join(DIR, h)); mkdirSync(join(toy, 'src', 'deep'), { recursive: true });
    writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } }));
    writeFileSync(join(toy, 'where.txt'), `${h}\n`); writeFileSync(join(toy, 'gone.txt'), 'bye\n'); writeFileSync(join(toy, 'src', 'cart.ts'), 'export const a = 1;\nexport const b = 2;\n'); writeFileSync(join(toy, 'src', 'deep', 'x.ts'), 'x\n');
    execFileSync('sh', ['-c', 'git init -q && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
    engine(h); paseo(h, toy, 'project', 'create', '.');
  }
  // what is not committed there: a changed line, a new file, a file taken away
  writeFileSync(join(there, 'src', 'cart.ts'), 'export const a = 1;\nexport const b = 3;\n'); writeFileSync(join(there, 'new.md'), '# new\n'); unlinkSync(join(there, 'gone.txt'));
  const before = execFileSync('git', ['status', '--porcelain'], { cwd: there, encoding: 'utf8' });
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:47952', '--label', 'Shed');
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', PORT, PASEO_WS: '47951', DESK_FILES: join(DIR, 'desk') } });
  await until(async () => { const s = await get('/live/state'), m = s.machines.find((x: any) => x.title === 'Shed'); return m?.online && s.projects.some((p: any) => p.id === 'toy@Shed') && m; }, 'the other machine and its project');
  const space = 'toy@Shed-main', op = (o: string, id: string, ...args: unknown[]) => post('git', { id, op: o, args });

  const st = await op('status', space);
  assert.ok(st.ok, st.error);
  assert.equal(st.data.branch, execFileSync('git', ['branch', '--show-current'], { cwd: there, encoding: 'utf8' }).trim());
  assert.deepEqual(st.data.files.map((f: any) => `${f.unstaged} ${f.path}`).sort(), ['A new.md', 'D gone.txt', 'M src/cart.ts'], 'what changed there, as one list');
  assert.ok(st.data.files.every((f: any) => f.staged === ''), 'nothing is called staged');
  assert.ok((await op('status', 'toy@Shed')).ok, 'the project names its main space too');
  assert.deepEqual((await op('status', 'toy-main')).data.files, [], 'this machine has its own');

  const d = await op('diff', space, 'src/cart.ts', false);
  assert.ok(d.ok, d.error);
  assert.deepEqual(d.data.hunks.map((x: any) => [x.header.startsWith('@@'), x.plus, x.minus, x.lines.filter((l: any) => l.k !== ' ').map((l: any) => l.k + l.t)]), [[true, 1, 1, ['-export const b = 2;', '+export const b = 3;']]], 'its lines, as git-view draws them');
  assert.deepEqual((await op('diff', space, 'src/cart.ts', true)).data.hunks, [], 'nothing staged');
  assert.deepEqual((await op('diff', space, 'where.txt', false)).data.hunks, [], 'a file that did not change');

  const top = await op('dir', space, '');
  assert.ok(top.ok, top.error);
  assert.deepEqual(top.data.map((e: any) => `${e.dir ? 'd' : 'f'} ${e.path}`).sort(), ['d src', 'f new.md', 'f where.txt'], 'the top folder, without .git');
  assert.deepEqual((await op('dir', space, 'src')).data.map((e: any) => `${e.dir ? 'd' : 'f'} ${e.path}`).sort(), ['d src/deep', 'f src/cart.ts'], 'a folder of it');
  assert.equal((await op('dir', space, '../..')).ok, false, 'nothing above the space');
  assert.equal((await post('file', { id: space, path: 'src/cart.ts' })).data.text, 'export const a = 1;\nexport const b = 3;\n', 'a file of the list opens');
  const find = async (q: string) => { const r = await op('files', space, q); assert.ok(r.ok, r.error); return r.data as string[]; };
  assert.ok((await find('cart')).includes('src/cart.ts'), 'Find a file and @files: a search there');
  assert.ok((await find('deep/x')).includes('src/deep/x.ts'));
  assert.ok(!(await find('')).some((f) => f.startsWith('.git/')), 'not git\'s own');
  assert.deepEqual(await find('zzzz'), []);
  console.log('READ OK');

  for (const [o, ...a] of [['stage', 'src/cart.ts'], ['unstage', 'src/cart.ts'], ['discard', 'src/cart.ts'], ['restore', 'x'], ['fetch'], ['commit'], ['commit', '  '], ['commit', 7]] as [string, ...unknown[]][]) assert.equal((await op(o, space, ...a)).ok, false, `${o} ${a.join(' ')} is not done there`);
  assert.equal((await op('dir', 'toy-main', '')).ok, false, 'this machine lists its files with git');
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: there, encoding: 'utf8' }), before, 'nothing changed there');
  assert.equal(readFileSync(join(there, 'src', 'cart.ts'), 'utf8'), 'export const a = 1;\nexport const b = 3;\n');
  console.log('NOTHING CHANGED OK');

  // a commit there: every change, by its own git
  const here = join(DIR, 'here-files', 'toy'), mine = git(here, 'log', '--format=%H');
  const c = await op('commit', space, 'Far commit\n\nAll of it');
  assert.ok(c.ok, c.error);
  assert.equal(git(there, 'log', '-1', '--format=%B'), 'Far commit\n\nAll of it', 'the message as written');
  assert.equal(git(there, 'log', '-1', '--format=%an <%ae>'), 'Far <far@example.com>', 'by who commits on that machine');
  assert.equal(git(there, 'status', '--porcelain'), '', 'every change went in');
  assert.deepEqual(git(there, 'show', '--name-status', '--format=', 'HEAD').split('\n').sort(), ['A\tnew.md', 'D\tgone.txt', 'M\tsrc/cart.ts']);
  assert.equal(git(here, 'log', '--format=%H'), mine, 'nothing here');
  assert.equal(git(here, 'status', '--porcelain'), '');
  const after = await until(async () => { const r = await op('status', space); return r.ok && !r.data.files.length && r.data; }, 'an empty list there');
  assert.deepEqual([after.upstream, after.ahead], [null, 0], 'no upstream yet: Publish');
  console.log('COMMIT OK');

  // a push there: git's own words when it may not, and no key of this machine goes along
  const branch = git(there, 'branch', '--show-current'), bare = join(DIR, 'origin.git');
  const none = await op('push', space);
  assert.equal(none.ok, false, 'no remote');
  assert.ok(typeof none.error === 'string' && none.error.length > 0, 'it says why');
  git(there, 'remote', 'add', 'origin', 'http://127.0.0.1:47954/toy.git');
  const shut = await op('push', space);
  assert.equal(shut.ok, false, 'a remote that wants a sign-in there has none');
  assert.match(shut.error, /could not read Username for 'http:\/\/127\.0\.0\.1:47954': terminal prompts disabled/, "git's own words");
  assert.doesNotMatch(shut.error, /^Git command failed/, 'not the engine\'s');
  execFileSync('git', ['init', '--bare', '-q', bare]); git(there, 'remote', 'set-url', 'origin', bare);
  const pub = await op('push', space);
  assert.ok(pub.ok, pub.error);
  assert.equal(git(bare, 'rev-parse', branch), git(there, 'rev-parse', 'HEAD'), 'published');
  const up = await until(async () => { const r = await op('status', space); return r.ok && r.data.upstream && r.data; }, 'its upstream');
  assert.deepEqual([up.upstream, up.ahead], [`origin/${branch}`, 0]);
  writeFileSync(join(there, 'where.txt'), 'there, again\n');
  assert.ok((await op('commit', space, 'Second')).ok);
  assert.equal((await until(async () => { const r = await op('status', space); return r.ok && r.data.ahead === 1 && r.data; }, 'one ahead')).files.length, 0);
  const two = await op('push', space);
  assert.ok(two.ok, two.error);
  assert.equal(git(bare, 'log', '-1', '--format=%s', branch), 'Second', 'pushed');
  assert.equal((await until(async () => { const r = await op('status', space); return r.ok && r.data.ahead === 0 && r.data; }, 'nothing ahead')).upstream, `origin/${branch}`);
  assert.equal(git(here, 'log', '--format=%H'), mine, 'still nothing here');
  console.log('PUSH OK');
} finally { desk?.kill(); locked.close(); halt('here'); halt('there'); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
process.exit(0);
