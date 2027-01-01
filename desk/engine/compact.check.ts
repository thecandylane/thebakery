// Where chats compact: the number arrives at each program's start, through the plugin, and nothing goes into the owner's own settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { CLAUDE_KEEPS as pageKeeps } from '../../client/compact.ts';
import { CLAUDE_AT, CLAUDE_KEEPS, COMPACT_AT, compactAt, compactStart, offers } from './server/compact.ts';
import { FILES } from './setup.ts';

const tmp = mkdtempSync(join(tmpdir(), 'compact-')), mk = (n: string) => { const d = join(tmp, n); mkdirSync(d); return d; };
test.after(() => rmSync(tmp, { recursive: true, force: true }));

test('each program that can be told per start compacts at its number, the others are left alone', () => {
  const dir = () => join(tmp, 'omp');
  const own = compactStart('claude', {}, dir); assert.deepEqual(own.env, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '333000' });
  assert.equal(spawnSync(own.wrap![0], [...own.wrap!.slice(1), 'printf', '%s|', '-p', 'a b'], { encoding: 'utf8' }).stdout, '-p|a b|--allowedTools|mcp__paseo__bakery_past|', 'its words stay as they are, and that one tool asks nobody');
  assert.deepEqual([CLAUDE_AT, COMPACT_AT], [300_000, 200_000]); assert.equal(CLAUDE_KEEPS, pageKeeps, 'the ring counts with the same reserve');
  const codex = compactStart('codex', {}, dir).wrap!, got = spawnSync(codex[0], [...codex.slice(1), 'printf', '%s|', 'app-server'], { encoding: 'utf8' });
  assert.equal(got.stdout, 'app-server|-c|model_auto_compact_token_limit=200000|', 'the setting comes after the program\'s own words');
  const list = compactStart('omp', {}, dir, '/mine.yml').env!.PI_CONFIG_FILES!.split(delimiter);
  assert.equal(list[0], '/mine.yml', 'the owner\'s own stays first');
  assert.match(readFileSync(list[1]!, 'utf8'), /thresholdTokens: 200000/); assert.equal(statSync(list[1]!).mode & 0o777, 0o600);
  for (const k of ['opencode', 'pi', 'grok', '']) assert.deepEqual(compactStart(k, {}, dir), {}, k);
  assert.deepEqual(['claude', 'codex', 'omp', 'claude-work', 'grok', 'opencode', 'pi'].map(compactAt), [300_000, 200_000, 200_000, 300_000, undefined, undefined, undefined]);
});
test('a link left where the file of Oh My Pi goes is not written through', () => {
  const d = mk('linked'), other = join(tmp, 'other');
  writeFileSync(other, 'mine'); symlinkSync(other, join(d, 'omp-compact.yml'));
  compactStart('omp', {}, () => d, '');
  assert.equal(readFileSync(other, 'utf8'), 'mine');
});
const src: Record<string, string> = { '@getpaseo/plugin': 'export const defineRpc = (x) => x;', '@getpaseo/plugin/server': 'export const defineAgentTool = (x) => x;', zod: 'const any = new Proxy(function () {}, { get: () => any, apply: () => any }); export const z = any;' };
test('the plugin hands it to a chat that starts, open folder or not fenced', async () => {
  const libs = registerHooks({ resolve: (s, c, next) => (src[s] ? { url: 'data:text/javascript,' + encodeURIComponent(src[s]!), shortCircuit: true } : next(s, c)) });
  const run: any = {}, cwd = mk('space');
  Object.assign(process.env, { HOME: mk('user'), PASEO_HOME: mk('paseo') }); mk('paseo/bakery-fence');
  (await import('./server/fence.ts')).writeBook(process.env.PASEO_HOME!, { v: 1, spaces: { [realpathSync(cwd)]: { level: 'open' } } });   // no book is no start (fence-need.check.ts): the folder is open
  (await import('./index.server.ts')).default({ addHook: (n: string, f: unknown) => { run[n] = f; }, handle: () => {} } as any);
  const open = async (provider: string) => (await run['agent.open.before']({ request: { agentId: provider, provider, cwd, reason: 'create', purpose: 'interactive', env: { KEPT: '1' }, metadata: {}, labels: {} } })) ?? {};
  const claude = await open('claude'), codex = await open('codex'), omp = await open('omp'), pi = await open('pi');
  assert.deepEqual([claude.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW, claude.env.KEPT], ['333000', '1']);
  assert.match(codex.wrap.join(' '), /model_auto_compact_token_limit=200000/);
  assert.match(omp.env.PI_CONFIG_FILES, /omp-compact-omp\.yml$/);
  assert.deepEqual([pi.env, pi.wrap], [{ KEPT: '1' }, undefined]);
  libs.deregister();
});

test('one chat with a number of its own: each program, two of Oh My Pi, a wrong value, a new start of the plugin, and gone with the chat', async () => {
  const libs = registerHooks({ resolve: (s, c, next) => (src[s] ? { url: 'data:text/javascript,' + encodeURIComponent(src[s]!), shortCircuit: true } : next(s, c)) });
  const cwd = mk('space2'), home = mk('paseo2'); mk('paseo2/bakery-fence');
  Object.assign(process.env, { HOME: mk('user2'), PASEO_HOME: home });
  (await import('./server/fence.ts')).writeBook(home, { v: 1, spaces: { [realpathSync(cwd)]: { level: 'open' } } });
  const contribute = (await import('./index.server.ts?own' as './index.server.ts')).default;
  const plugin = () => { const run: any = {}, rpc: any = {}; contribute({ addHook: (n: string, f: unknown) => { run[n] = f; }, handle: (r: { name: string }, f: unknown) => { rpc[r.name] = f; } } as any); return { run, rpc }; };
  let p = plugin();
  const open = async (agentId: string, provider: string) => (await p.run['agent.open.before']({ request: { agentId, provider, cwd, reason: 'refresh', purpose: 'interactive', env: {}, metadata: {}, labels: {} } }));
  for (const [chat, level] of [['c', 1], ['x', 2], ['o', 1], ['o2', 2]] as const) assert.deepEqual(p.rpc['compact-set']({ chat, level }), { ok: true });
  for (const [chat, level] of [['c', 3], ['c', -1], ['c', 1.5], ['../c', 1]] as const) assert.throws(() => p.rpc['compact-set']({ chat, level }), /No such choice/);
  p = plugin();   // the engine started again: what was chosen is read from its folder
  assert.equal((await open('c', 'claude')).env.CLAUDE_CODE_AUTO_COMPACT_WINDOW, '533000');
  assert.match((await open('x', 'codex')).wrap.join(' '), /model_auto_compact_token_limit=700000/);
  const file = async (id: string) => (await open(id, 'omp')).env.PI_CONFIG_FILES.split(delimiter).at(-1) as string;
  const one = await file('o'), two = await file('o2');
  assert.notEqual(one, two);
  assert.match(readFileSync(one, 'utf8'), /thresholdTokens: 350000/); assert.match(readFileSync(two, 'utf8'), /thresholdTokens: 700000/);
  assert.equal((await open('plain', 'claude')).env.CLAUDE_CODE_AUTO_COMPACT_WINDOW, '333000', 'nobody else moved');
  assert.deepEqual(p.rpc['compact-book']({}).book.o, { level: 1, at: 350_000 });
  await p.run['agent.archive.after']({ agent: { id: 'o', cwd } });
  assert.throws(() => statSync(one), /ENOENT/); assert.equal(statSync(two).isFile(), true); assert.equal(p.rpc['compact-book']({}).book.o, undefined);
  libs.deregister();
});

test('only numbers the model holds are offered', () => {
  const at = (program: string, window?: number) => offers(program, window).map((x) => x.at);
  assert.deepEqual(at('claude', 1_000_000), [300_000, 500_000, 800_000]); assert.deepEqual(at('claude', 600_000), [300_000, 500_000]); assert.deepEqual(at('claude', 200_000), [167_000]);
  assert.deepEqual(at('codex', 400_000), [200_000, 350_000]); assert.deepEqual(at('omp', 1_000_000), [200_000, 350_000, 700_000]);
  assert.deepEqual(at('claude'), [300_000], 'an unknown window holds nothing above Normal'); assert.deepEqual(at('grok', 1_000_000), []);
});
test('every file the plugin imports goes along when it is installed', () => {
  const here = import.meta.dirname, files = FILES;
  for (const f of files.filter((x) => x.endsWith('.ts'))) for (const [, to] of readFileSync(join(here, f), 'utf8').matchAll(/^(?:import|export)\b[^'\n]*?from '(\.[^']+)'/gm)) {
    const name = join(f, '..', to!);
    assert.ok(files.includes(name), `${f} imports ${name}`);
  }
});
