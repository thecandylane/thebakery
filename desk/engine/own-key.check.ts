// node --test desk/engine/own-key.check.ts: own keys in the engine (server/model-door.ts, index.server.ts). A made-up, marked key only: it is searched for in every error, stack and line written.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { createServer as tcp, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { dropKey, holds, KEY_SAYS, keyAt, keyCalls, NOT_OWN, ownRefusal, ownSlot, programSays, putKey, setOwn } from './server/model-door.ts';
import { placeFor } from './server/spread.ts';

const KEY = 'sk-ant-MARKED-made-up-' + 'q'.repeat(30);
const clean = (what: string, s: unknown) => assert.ok(!String(s).includes(KEY), `the key is in ${what}`);
const mk = (n: string) => realpathSync(mkdtempSync(join(tmpdir(), n + '-')));
// every line written while f runs, and whatever it threw
async function heard(f: () => unknown): Promise<string> {
  const lines: string[] = [], was = [console.log, console.error, console.warn, console.info];
  console.log = console.error = console.warn = console.info = (...a: unknown[]) => { lines.push(a.map((x) => (x instanceof Error ? x.stack : String(x))).join(' ')); };
  try { await f(); } catch (e) { lines.push(String((e as Error).message), String((e as Error).stack)); } finally { [console.log, console.error, console.warn, console.info] = was; }
  return lines.join('\n');
}

test('a project on its own key starts on that key, or not at all, with the reason', () => {
  const at = (o: Partial<Parameters<typeof ownRefusal>[0]>) => ownRefusal({ slot: 'anthropic', kind: 'claude', fenced: true, pass: true, held: true, ...o });
  assert.equal(at({ slot: undefined, kind: 'codex', fenced: false, held: false }), '', 'no own key: as before');
  assert.equal(at({}), '');
  assert.equal(at({ held: false }), NOT_OWN.key, 'the app is closed, the key was removed: not on the plan');
  for (const kind of ['codex', 'omp', 'grok', '', 'claude-work']) assert.equal(at({ kind }), NOT_OWN.program, kind || 'unknown');
  assert.equal(at({ fenced: false }), NOT_OWN.open); assert.equal(at({ pass: false }), NOT_OWN.open);
});

test('the key calls: the key goes in and out of memory, comes back from none, and no error repeats what it was given', async () => {
  const home = mk('own'), calls = keyCalls(home);
  try {
    const said = await heard(async () => {
      for (const bad of [{ slot: KEY, key: KEY }, { slot: KEY }, { slot: 'anthropic', key: KEY + ' x' }, { slot: 'anthropic', key: 'x\n' + KEY }, { slot: 'anthropic', key: 'short' }, { slot: KEY, projects: [] }])
        try { ('key' in bad ? calls.put(bad as never) : 'projects' in bad ? calls.projects(bad as never) : calls.drop(bad as never)); assert.fail('taken: ' + Object.keys(bad)); } catch (e) { assert.ok([KEY_SAYS.slot, KEY_SAYS.key].includes((e as Error).message)); clean('an error', (e as Error).stack); }
      writeFileSync(join(home, 'bakery-fence'), 'not a folder');   // the projects cannot be written: the handler throws inside
      try { calls.projects({ slot: 'anthropic', projects: [KEY] }); assert.fail('written'); } catch (e) { assert.equal((e as Error).message, KEY_SAYS.failed); clean('an error', (e as Error).stack); }
      rmSync(join(home, 'bakery-fence'));
    });
    clean('what was written', said);
    assert.equal(holds('anthropic'), false);
    calls.projects({ slot: 'anthropic', projects: ['one'] }); assert.equal(ownSlot(home, 'one'), 'anthropic'); assert.equal(ownSlot(home, 'two'), undefined);
    assert.equal(await keyAt(home, 'one', 'anthropic'), undefined, 'set to its own key, with none here');
    calls.put({ slot: 'anthropic', key: KEY });
    assert.equal(await keyAt(home, 'one', 'anthropic'), KEY); assert.equal(await keyAt(home, 'two', 'anthropic'), undefined, 'a project not on it');
    clean('the state', JSON.stringify(calls.state())); assert.deepEqual(calls.state().slots.slice(0, 2), [{ slot: 'anthropic', held: true, projects: ['one'], maker: 'Anthropic', name: 'Claude Code', first: true }, { slot: 'openai', held: false, projects: [], maker: 'OpenAI', name: 'Codex', first: true }]);
    clean('the projects file', readFileSync(join(home, 'bakery-fence', 'own-key.json'), 'utf8'));
    calls.drop({ slot: 'anthropic' }); assert.equal(await keyAt(home, 'one', 'anthropic'), undefined, 'removed: gone from memory at once');
  } finally { dropKey('anthropic'); rmSync(home, { recursive: true, force: true }); }
});

test('a list of own-key projects that cannot be read refuses every start and is not written over; only no file at all means none', async () => {
  const home = mk('own-broken'), file = join(home, 'bakery-fence', 'own-key.json');
  try {
    assert.equal(ownSlot(home, 'one'), undefined, 'no file: no project on its own key');
    mkdirSync(join(home, 'bakery-fence'));
    // one key per project: put on OpenAI, it leaves Anthropic, and back
    rmSync(file, { force: true }); setOwn(home, 'anthropic', ['one', 'two']); setOwn(home, 'openai', ['two']);
    assert.deepEqual([ownSlot(home, 'one'), ownSlot(home, 'two')], ['anthropic', 'openai']); setOwn(home, 'anthropic', ['two']); assert.deepEqual([ownSlot(home, 'one'), ownSlot(home, 'two')], [undefined, 'anthropic']);
    for (const bad of ['{not json', '[1]', 'null']) {
      writeFileSync(file, bad);
      assert.throws(() => ownSlot(home, 'one'), { message: NOT_OWN.broken }, bad);
      assert.throws(() => setOwn(home, 'anthropic', ['one']), { message: NOT_OWN.broken }); assert.equal(readFileSync(file, 'utf8'), bad, 'written over');
      assert.equal(await keyAt(home, 'one', 'anthropic'), undefined);
    }
    rmSync(file); mkdirSync(file);   // there, and no file to read
    assert.throws(() => ownSlot(home, 'one'), { message: NOT_OWN.broken });
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('bakery_start: a project on its own key goes to no other machine; named, it is refused, by load it stays', async () => {
  const home = mk('own-spread'), cwd = join(home, 'shop'); mkdirSync(cwd);
  const paseo = { hosts: { list: async () => ({ self: { serverId: 'me', label: 'here' }, hosts: [{ serverId: 'far', label: 'server', enabled: true, status: 'online' }] }) } } as any, me = { id: 'a', cwd } as any;
  const { projectOf } = await import('./server/fence.ts');
  try {
    setOwn(home, 'anthropic', [projectOf(cwd)]);
    await assert.rejects(placeFor(home, paseo, me, { machine: 'server' }, () => false), { message: NOT_OWN.machine });
    assert.deepEqual(await placeFor(home, paseo, me, { tree: true }, () => false), { note: 'Runs on this machine: the project uses your own key.' });
    assert.deepEqual(await placeFor(home, paseo, me, { machine: 'here' }, () => false), { note: '' });
    writeFileSync(join(home, 'bakery-fence', 'own-key.json'), '{bad');
    await assert.rejects(placeFor(home, paseo, me, { tree: true }, () => false), { message: NOT_OWN.broken });
  } finally { rmSync(home, { recursive: true, force: true }); }
});

const src: Record<string, string> = { '@getpaseo/plugin': 'export const defineRpc = (x) => x;', '@getpaseo/plugin/server': 'export const defineAgentTool = (x) => x;', zod: 'const any = new Proxy(function () {}, { get: () => any, apply: () => any }); export const z = any; export default any;' };
test('the plugin: its start refuses a project on its own key that cannot use it, and starts the rest as before; its key calls answer no key', async () => {
  const libs = registerHooks({ resolve: (s, c, next) => (src[s] ? { url: 'data:text/javascript,' + encodeURIComponent(src[s]!), shortCircuit: true } : next(s, c)) });
  const run: Record<string, any> = {}, rpc: Record<string, any> = {}, base = mk('own-plugin'), was = { HOME: process.env.HOME, PASEO_HOME: process.env.PASEO_HOME };
  try {
    const mine = join(base, 'mine'), other = join(base, 'other'); mkdirSync(mine); mkdirSync(other);
    Object.assign(process.env, { HOME: join(base, 'user'), PASEO_HOME: join(base, 'paseo') }); mkdirSync(join(base, 'user')); mkdirSync(join(base, 'paseo', 'bakery-fence'), { recursive: true });
    const fence = await import('./server/fence.ts');
    fence.writeBook(process.env.PASEO_HOME!, { v: 1, spaces: { [mine]: { level: 'open' }, [other]: { level: 'open' } } });
    (await import('./index.server.ts')).default({ addHook: (n: string, f: unknown) => { run[n] = f; }, handle: (r: { name: string }, f: unknown) => { rpc[r.name] = f; } } as any);
    const notCaught = process.listeners('uncaughtException').at(-1)! as (e: unknown) => void;   // the plugin's own: it prints the stack (not caught:)
    assert.deepEqual(['key-put', 'key-drop', 'key-projects', 'keys-state'].filter((n) => !rpc[n]), []);
    const open = (provider: string, cwd: string) => run['agent.open.before']({ request: { agentId: provider + cwd, provider, cwd, reason: 'create', purpose: 'interactive', env: { KEPT: '1' }, metadata: {}, labels: {} } });
    const before = await open('claude', other); await open('claude', mine);
    rpc['key-projects']({ slot: 'anthropic', projects: [fence.projectOf(mine)] });
    const said = await heard(async () => {
      for (const p of ['claude', 'codex']) await assert.rejects(open(p, mine), { message: p === 'claude' ? NOT_OWN.open : NOT_OWN.program }, p);
      const list = join(process.env.PASEO_HOME!, 'bakery-fence', 'own-key.json'), good = readFileSync(list, 'utf8'); writeFileSync(list, '{bad');
      await assert.rejects(open('claude', other), { message: NOT_OWN.broken }, 'a list that cannot be read: nothing starts'); writeFileSync(list, good);
      rpc['key-put']({ slot: 'anthropic', key: KEY });
      await assert.rejects(open('claude', mine), { message: NOT_OWN.open }, 'with the key here: still only behind the fence');
      assert.deepEqual(await open('claude', other), before, 'a project not on its own key starts as before');
      clean('the state', JSON.stringify(rpc['keys-state']({})));
      // a project on an own OpenAI key: Codex only, behind the fence; a managed Codex setting found means no start
      rpc['key-projects']({ slot: 'openai', projects: [fence.projectOf(other)] });
      await assert.rejects(open('claude', other), { message: programSays('openai') }); await assert.rejects(open('codex', other), { message: NOT_OWN.open });
      const managed = join(base, 'codex-home'); mkdirSync(managed); writeFileSync(join(managed, 'managed_config.toml'), ''); process.env.CODEX_HOME = managed;
      await assert.rejects(open('codex', other), { message: NOT_OWN.managed }); delete process.env.CODEX_HOME;
      rpc['key-projects']({ slot: 'openai', projects: [] }); assert.deepEqual(await open('claude', other), before, 'off the key: as before');
      // an error of a key call that nobody catches is printed with its stack by the plugin (not caught:): with the key given in the wrong field
      try { rpc['key-put']({ slot: KEY, key: 'x' }); assert.fail('taken'); } catch (e) { clean('an error', (e as Error).stack); notCaught(e); }
      try { rpc['key-projects']({ slot: KEY, projects: [KEY] }); assert.fail('taken'); } catch (e) { notCaught(e); }
    });
    clean('what the plugin wrote', said); assert.match(said, /not caught: Error: No such slot/, 'the plugin printed what nobody caught');
  } finally { dropKey('anthropic'); libs.deregister(); Object.assign(process.env, was); rmSync(base, { recursive: true, force: true }); }
});

// From inside a fence: the engine's owner socket, its port and the paseo command reach nothing, so no fenced chat calls key-put or keys-state. The Bakery tools have no key call.
const NESTS = spawnSync('/usr/bin/sandbox-exec', ['-p', '(version 1)(allow default)', '/usr/bin/true']).status === 0;
test('a fenced chat reaches no key call: not by the owner socket, the port, the paseo command or a tool', { skip: !NESTS && 'Seatbelt cannot start inside this fence: run it outside one' }, async () => {
  const { fence, WALL } = await import('./server/fence.ts');
  if (WALL.kind !== 'seatbelt') return;
  const base = mk('own-fence'), home = join(base, 'home'), space = join(home, 'shop'), paseo = join(home, '.paseo'), sock = join(paseo, 'o.sock'), was = process.env.HOME;
  mkdirSync(space, { recursive: true }); mkdirSync(paseo, { mode: 0o700 }); process.env.HOME = home;
  const got: string[] = [], hear = (s: Server, what: string) => s.on('connection', (c) => { got.push(what); c.destroy(); });
  const owner = tcp(), port = tcp(); hear(owner, 'owner socket'); hear(port, 'port');
  await new Promise<void>((ok) => owner.listen(sock, ok)); await new Promise<void>((ok) => port.listen(0, '127.0.0.1', ok));
  const p = (port.address() as { port: number }).port, bin = join(base, 'bin'); mkdirSync(bin);
  const knock = `for (const to of [${JSON.stringify(sock)}, ${p}]) require('net').connect(...(typeof to === 'number' ? [to, '127.0.0.1'] : [to])).on('error', () => {})`;
  writeFileSync(join(bin, 'paseo'), `#!/bin/sh\nexec node -e "${knock.replaceAll('"', '\\"')}"\n`); chmodSync(join(bin, 'paseo'), 0o755);   // what any paseo command does: the socket, else the port
  try {
    const f = fence({ cwd: space, root: space, engine: { port: p, socket: sock, home: paseo }, desk: { port: 1, data: join(home, 'desk') } });
    // async: the two servers answer from this process, which a spawnSync would hold still
    const sh = (wrap: string[], line: string, env: NodeJS.ProcessEnv) => new Promise<void>((ok) => { const c = spawn(wrap[0]!, [...wrap.slice(1), '/bin/sh', '-c', line + '; sleep 0.5'], { cwd: space, env, stdio: 'ignore' }); const t = setTimeout(() => c.kill('SIGKILL'), 20000); c.on('close', () => { clearTimeout(t); ok(); }); });
    const lines = [`node -e "${knock.replaceAll('"', '\\"')}"`, `${join(bin, 'paseo')} daemon status`];
    for (const line of lines) await sh(f.wrap, line, { ...process.env, ...f.env });
    assert.deepEqual(got, [], 'something fenced reached the engine');
    for (const line of lines) await sh(['/usr/bin/env'], line, process.env);
    assert.deepEqual(got.sort(), ['owner socket', 'owner socket', 'port', 'port'], 'with no fence both are reached, by both ways: the knock knocks');
  } finally { process.env.HOME = was; owner.close(); port.close(); rmSync(base, { recursive: true, force: true }); }
  const tools = readFileSync(join(import.meta.dirname, 'server', 'tools.ts'), 'utf8') + readFileSync(join(import.meta.dirname, 'server', 'mcp.ts'), 'utf8');
  assert.doesNotMatch(tools, /key-put|key-drop|keys-state|key-projects|putKey|dropKey|keyCalls/, 'a Bakery tool calls a key call');
});
