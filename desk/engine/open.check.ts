// node --test desk/engine/open.check.ts: the plugin's own hooks, as the engine calls them. The engine also asks "agent.open.before" again for a chat that runs, with no new process (the plugin was restarted):
// what runs keeps its network and is told of as it runs. Once another process of that chat has started, the pass of the one before it ends.
// The engine's modules and the knock on the doors are played, so it runs with no engine and also inside a fence.
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CAN, WALL, guardOf, real, writeBook } from './server/fence.ts';
import { planHome } from './server/plans.ts';
import { lineOf } from './server/setups.ts';

const DIR = real(mkdtempSync(join(tmpdir(), 'open-check-'))), HOME = join(DIR, 'paseo'), space = join(DIR, 'space');
for (const d of [HOME, space, join(DIR, 'user')]) mkdirSync(d);
process.env.HOME = join(DIR, 'user'); process.env.PASEO_HOME = HOME;
const level = (l: 'open' | 'fenced') => writeBook(HOME, { v: 1, spaces: { [space]: { level: l } }, desk: { port: 2, data: join(DIR, 'app', 'desk') } });
level('fenced');
writeFileSync(join(HOME, 'paseo.pid'), JSON.stringify({ pid: process.pid, listen: '127.0.0.1:1' }));
writeFileSync(join(HOME, 'config.json'), JSON.stringify({ version: 1, agents: { providers: { claude: { command: [guardOf(HOME), 'claude'] }, antigravity: { command: [guardOf(HOME), 'agy', 'acp'] }, copilot: { command: [guardOf(HOME), 'copilot'] }, muse: { command: [guardOf(HOME), 'muse'] } } } }));
const knocks = { open: false }; (globalThis as any).knocks = knocks;
const PLAYED: Record<string, string> = {
  '@getpaseo/plugin': 'export const defineRpc = (x) => x;', '@getpaseo/plugin/server': 'export const defineAgentTool = (x) => x;',
  zod: 'const any = new Proxy(function () {}, { get: () => any, apply: () => any }); export const z = any;',
};
const DOORS = `export const script = (t, ...a) => [process.execPath, '-e', t, ...a];
export const knock = async () => (globalThis.knocks.open ? [{ id: 'Desk', what: 'x', shut: false, why: 'answered' }] : []);`;
registerHooks({
  resolve: (name, ctx, next) => (PLAYED[name] ? { url: 'data:text/javascript,' + encodeURIComponent(PLAYED[name]!), shortCircuit: true } : next(name, ctx)),
  load: (url, ctx, next) => (url.endsWith('/server/doors.ts') ? { format: 'module', source: DOORS, shortCircuit: true } : next(url, ctx)),
});
const contribute = CAN ? (await import('./index.server.ts')).default : null;

type Open = { env: Record<string, string>; wrap?: string[] };
// one start of the plugin, as the engine sees it
function plugin(more: object = {}) {
  const hooks: Record<string, (e: object, ctx: object) => Promise<any>> = {}, calls = new Map<string, (v: any, ctx: object) => any>();
  const end = contribute!({ addHook: (n: string, f: any) => { hooks[n] = f; }, handle: (rpc: any, f: any) => { calls.set(rpc.name, f); }, ...more } as any) as () => void;
  const open = (reason: string, id = 'a', more: object = {}): Promise<Open | undefined> => hooks['agent.open.before']!({ request: { agentId: id, provider: 'claude', cwd: space, reason, purpose: 'interactive', env: {}, tools: [], mcpServers: {}, labels: {}, capabilities: {}, ...more } }, {});
  const may = (request: object, ctx: object) => hooks['agent.permission.before']!({ agent: { id: 'a', cwd: space }, request }, ctx);
  return { end, open, may, call: (name: string, v: object, ctx: object) => calls.get(name)!(v, ctx), close: (id = 'a') => hooks['agent.close.after']!({ agent: { id } }, {}), runs: () => calls.get('state')!({ cwds: [] }, {}).runs as Record<string, { level: string }> };
}
// The process Paseo starts with that answer: what stands before the fence and marks the start, then a program that only waits.
const kids = new Set<ChildProcess>(), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function start(o: Open | undefined): Promise<() => Promise<void>> {
  const w = o?.wrap ?? [], n = w.findIndex((x) => x.includes('/started/')), [cmd, ...args] = [...w.slice(0, n + 1), '/bin/sleep', '60'];
  const kid = spawn(cmd!, args, { stdio: 'ignore' }); kids.add(kid); await nap(150);
  return () => new Promise((done) => { kid.once('exit', () => { kids.delete(kid); done(); }); kid.kill('SIGKILL'); });
}
// port 81 is refused to everybody, so nothing leaves this Mac: a pass that holds hears why, and one that ended hears that
const says = (o: Open | undefined) => new Promise<string>((done) => execFile('/usr/bin/curl', ['-sS', '--max-time', '3', '--proxy', o!.env.HTTP_PROXY!, 'http://api.anthropic.com:81/'], (_e, out) => done(/Only web ports/.test(out) ? 'holds' : /has ended/.test(out) ? 'ended' : `no answer: ${out}`)));
const passes = () => (JSON.parse(readFileSync(join(HOME, 'bakery-fence', 'gate.json'), 'utf8')).launches as { chat: string; ended?: number }[]).filter((l) => l.chat && !l.ended).length;

test.after(() => { for (const k of kids) k.kill('SIGKILL'); rmSync(DIR, { recursive: true, force: true }); });

test('a chat that runs keeps its pass when its open is asked again, and loses it when another process takes its place', { skip: WALL.kind !== 'seatbelt' }, async () => {
  let p = plugin();
  const again = async () => { p.end(); p = plugin(); await nap(300); };   // the plugin restarts
  try {
    const one = await p.open('create'), stop = await start(one); assert.equal(await says(one), 'holds');
    await again(); await p.open('refresh'); assert.equal(await says(one), 'holds', 'asked again: the process goes on');
    await again(); const never = await p.open('refresh'); assert.equal(await says(one), 'holds', 'and again');
    knocks.open = true; await assert.rejects(p.open('refresh'), /door open/); knocks.open = false;
    assert.equal(await says(one), 'holds', 'an open that failed changes nothing for what runs'); assert.equal(passes(), 1, 'and leaves no pass of its own');
    assert.equal(await says(never), 'ended', 'a pass no process got ends with the next open');
    const two = await p.open('refresh'); await stop(); const stop2 = await start(two);   // the true reopen: the engine closes the old process, then starts the new one
    assert.equal(await says(two), 'holds'); assert.equal(await says(one), 'ended', 'the process it had was replaced'); assert.equal(passes(), 1);
    await p.close(); assert.equal(await says(two), 'ended', 'the chat closed'); await stop2();
  } finally { p.end(); }
});

test('a start that is given up leaves the process before it its pass (a switch to another program)', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const p = plugin();
  try {
    const one = await p.open('create', 'b'), stop = await start(one), stop2 = await start(await p.open('create', 'b'));
    await nap(1200); assert.equal(await says(one), 'holds', 'both run'); await stop2(); assert.equal(await says(one), 'holds', 'the new one was given up');
    await stop(); await nap(1200); assert.equal(await says(one), 'ended', 'now it is gone too'); await p.close('b');
  } finally { p.end(); }
});

test('what counts the thinking stands before Claude, once, and goes with its switch', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const p = plugin(), count = (o: Open | undefined) => (o?.wrap ?? []).filter((x) => x.includes('bakery-fence/thinking/'));
  try {
    const shut = await p.open('create', 'n1'); assert.deepEqual(count(shut), [`claude:${join(HOME, 'bakery-fence/thinking/n1')}`], 'in a fence the reader that is there'); assert.equal(shut!.wrap!.includes('/usr/bin/perl'), false);
    level('open'); const open = await p.open('create', 'n2'); assert.deepEqual(count(open), [join(HOME, 'bakery-fence/thinking/n2')]); assert.equal(open!.wrap!.filter((x) => x === '/usr/bin/perl').length, 1);
    assert.deepEqual([open!.wrap![0], open!.wrap![2]!.endsWith('--allowedTools mcp__paseo__bakery_past')], ['/bin/sh', true], 'before it what lets Claude call bakery_past without a card');
    writeFileSync(join(HOME, 'bakery-fence/count-off'), ''); assert.equal((await p.open('create', 'n3'))!.wrap!.length, 4, 'only that'); level('fenced'); const off = await p.open('create', 'n4'); assert.deepEqual([count(off), off!.wrap!.includes('claude:')], [[], true]);
  } finally { rmSync(join(HOME, 'bakery-fence/count-off'), { force: true }); level('fenced'); p.end(); }
});

// As Paseo 0.22.4 asks for them: no workspace and none of its tools for a helper of its own, which it calls internal and does not say; an own chat may lack one of the two, not both.
test('no reader and no numbers for the helpers of Paseo itself, open or fenced', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const p = plugin(), counts = (o: Open | undefined) => (o?.wrap ?? []).some((x) => x.includes('bakery-fence/thinking/')), off = { tools: false, appendSystemPrompt: true, mcpServers: true };
  try {
    for (const l of ['open', 'fenced'] as const) {
      level(l); const ask = async (id: string, more: object) => counts(await p.open('create', id, more));
      assert.equal(await ask('h1', { workspaceId: null, capabilities: off, title: 'Branch name generator' }), false, l); assert.equal(await ask('h2', { workspaceId: 'w', background: true }), false, l);
      assert.equal(await ask('h3', { workspaceId: 'w', capabilities: { ...off, tools: true } }), true, l); assert.equal(await ask('h4', { workspaceId: 'w', capabilities: off }), true, 'the owner switched Paseo\'s tools off');
    }
  } finally { level('fenced'); p.end(); }
});

test('Antigravity and Copilot start behind the fence with a folder of its own, and with no fence as before', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const p = plugin(), ask = (id: string, provider = 'antigravity') => p.open('create', id, { provider });
  try {
    const o = (await ask('g1'))! as Open & { mcpServers: object }, w = o.wrap!, tail = w.slice(w.lastIndexOf('/bin/sh')); assert.ok(w.includes('/usr/bin/sandbox-exec')); assert.ok('bakery' in o.mcpServers, 'the Bakery\'s tools come by the gate');
    const dir = tail.at(-1)!; assert.ok(dir === planHome(join(dir, '..', '..'), 'antigravity') && dir.startsWith(join(DIR, 'user')), dir); assert.equal(o.env.AGY_CLI_DISABLE_AUTO_UPDATE, 'true');
    assert.equal(execFileSync(tail[0]!, [...tail.slice(1), '/bin/echo', 'agy', 'acp'], { encoding: 'utf8' }), `agy acp --gemini-dir ${dir} --disable-telemetry\n`);
    const c = (await ask('g5', 'copilot'))! as Open & { mcpServers: object }; assert.ok('bakery' in c.mcpServers); assert.equal(c.env.COPILOT_HOME, planHome(join(dir, '..', '..'), 'copilot')); assert.equal(c.env.COPILOT_AUTO_UPDATE, 'false'); assert.ok(c.wrap!.includes('exec "$@" --disable-client-telemetry'));
    await assert.rejects(ask('g2', 'muse'), /cannot run in a fence/, 'the others that come with Paseo'); assert.doesNotMatch(JSON.stringify((await p.open('create', 'g3'))!.wrap), /gemini-dir/);
    level('open'); for (const [id, of] of [['g4', 'antigravity'], ['g6', 'copilot']] as const) { const free = await ask(id, of); assert.deepEqual([free?.wrap, free?.env ?? {}], [undefined, {}], 'with no fence nothing stands before ' + of); }
  } finally { level('fenced'); p.end(); }
});

test('a chat is told of as its process runs, not as the space is set now', { skip: WALL.kind !== 'seatbelt' }, async () => {
  let p = plugin();
  try {
    level('open'); const stop = await start(await p.open('create', 'c')); assert.equal(p.runs().c?.level, 'open');
    level('fenced'); p.end(); p = plugin(); await p.open('refresh', 'c'); assert.equal(p.runs().c?.level, 'open', 'no fence came around what runs');
    const two = await p.open('refresh', 'c'); await stop(); const stop2 = await start(two); assert.equal(p.runs().c?.level, 'fenced');
    level('open'); await p.open('refresh', 'c'); assert.equal(p.runs().c?.level, 'fenced', 'nor did one go'); assert.equal(await says(two), 'holds');
    const three = await p.open('refresh', 'c'); await stop2(); const stop3 = await start(three);
    assert.equal(p.runs().c?.level, 'open'); assert.equal(await says(two), 'ended', 'also when what takes its place has no fence');
    await p.close('c'); await stop3();
  } finally { level('fenced'); p.end(); }
});

test('only an open chat in the Baker\'s folder gets its tool server, and by a name no saved chat has', { skip: !CAN }, async () => {
  const folder = join(DIR, 'app', 'desk', 'Baker'), book = (l: 'open' | 'fenced') => writeBook(HOME, { v: 1, spaces: { [folder]: { level: l }, [space]: { level: 'open' } }, desk: { port: 2, data: join(DIR, 'app', 'desk') } }); mkdirSync(folder, { recursive: true }); book('open');
  const p = plugin(), given = async (id: string, more: object) => Object.keys(((await p.open('create', id, more)) as any)?.mcpServers ?? {});
  try {
    // Paseo refuses the whole start when a plugin gives a server of a name that is saved with the chat, and a Baker from before has `bakery` saved
    assert.deepEqual(await given('k', { cwd: folder }), ['baker']); assert.deepEqual(await given('w', { cwd: space }), []);
    // the key of one that the desk never lists would only be refused, and hold up those that wait for a desk to take theirs
    assert.deepEqual(await given('n', { cwd: folder, workspaceId: null, capabilities: { tools: false, mcpServers: true }, title: 'Branch name generator' }), [], 'none for a helper of Paseo itself');
    book('fenced'); assert.ok(!(await given('f', { cwd: folder })).includes('baker'));
  } finally { p.end(); level('fenced'); }
});

test('a tool of the owner\'s setup starts only once it is on, by the line that was shown, behind the fence of its agent, and never for the Baker', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const data = join(DIR, 'app', 'desk'), at = join(data, 'setup'), baker = join(data, 'Baker'); mkdirSync(join(at, 'skills/notes'), { recursive: true }); mkdirSync(baker, { recursive: true });
  const time = { name: 'time', about: '', npm: 'mcp-time@1.2.3', args: ['--zone=UTC'] }, docs = { name: 'docs', about: '', url: 'https://docs.example.com/mcp' }, paid = { name: 'paid', about: '', url: 'https://paid.example.com/mcp', key: true };
  const put = (on: boolean, tools: object[] = [time, docs, paid]) => writeFileSync(join(at, 'setup.json'), JSON.stringify({ v: 1, desk: 'd', at: 1, rules: [], skills: [{ name: 'notes', about: 'x' }], tools: tools.map((t) => ({ ...t, on })) }));
  const p = plugin(); let n = 0; const given = async (more: object = {}) => { const o = await p.open('create', `tool-${n++}`, more) as any; return { o, its: Object.fromEntries(Object.entries(o?.mcpServers ?? {}).filter(([k]) => k.startsWith('setup-'))) as Record<string, any> }; };
  try {
    level('fenced'); put(false); assert.deepEqual((await given()).its, {}, 'off at first');
    put(true); const { o, its } = await given({ mcpServers: { mine: { type: 'http', url: 'x' } } }); assert.deepEqual(Object.keys(its).sort(), ['setup-docs', 'setup-time'], 'the one that needs a key stays off'); assert.ok(o.mcpServers.mine, 'what the chat had stays');
    assert.equal([its['setup-time'].command, ...its['setup-time'].args].join(' '), lineOf(time)); assert.deepEqual(its['setup-docs'], { type: 'http', url: docs.url });
    assert.ok(o.wrap.length && its['setup-time'].env.HTTP_PROXY === o.env.HTTP_PROXY && its['setup-time'].env.TMPDIR === o.env.TMPDIR, 'the same gate and folders as its agent'); assert.ok(o.wrap.some((x: string) => x.endsWith(`=${join(at, 'skills')}`)), 'the skills are a folder of its fence'); assert.ok(!o.wrap.some((x: string) => x.endsWith(`=${join(at, 'setup.json')}`)));
    for (const more of [{ purpose: 'history' }, { cwd: baker }]) assert.deepEqual((await given(more)).its, {}, JSON.stringify(more));
    level('open'); assert.deepEqual(Object.keys((await given()).its), ['setup-docs'], 'no package where there is no fence'); level('fenced');
    rmSync(at, { recursive: true }); const gone = await given(); assert.deepEqual(gone.its, {}); assert.ok(!gone.o.wrap.some((x: string) => x.endsWith(`=${join(at, 'skills')}`)), 'gone with the setup');
  } finally { p.end(); level('fenced'); rmSync(at, { recursive: true, force: true }); }
});

test('bakery_past asks nobody: answered by its id for Paseo 0.22, by what the hook gives back for 0.23', async () => {
  const p = plugin(), sent: object[] = [], paseo = { agents: { ref: () => ({ respondToPermission: async (x: object) => { sent.push(x); } }) } }, past = { id: 'r', kind: 'tool', name: 'mcp__paseo__bakery_past' };
  try {
    assert.equal(await p.may(past, { paseo }), undefined); assert.deepEqual(sent, [{ requestId: 'r', response: { behavior: 'allow' } }]);
    assert.deepEqual(await p.may(past, { paseo, account: {} }), { type: 'allow' }); assert.equal(sent.length, 1, 'not answered twice');
    assert.equal(await p.may({ ...past, name: 'Bash' }, { paseo, account: {} }), undefined); assert.equal(sent.length, 1, 'any other goes to the owner');
  } finally { p.end(); }
});

test('with Paseo 0.23 the client that lasts is used, never the one of a call, which ends with the call', async () => {
  const asked: string[] = [], client = (who: string) => ({ agents: { list: async () => { asked.push(who); if (who === 'of the call') throw new Error('Caller-scoped'); return { entries: [] }; } } });
  const now = plugin({ paseo: client('that lasts') }), old = plugin();
  try {
    await now.call('holds', {}, { paseo: client('of the call'), account: {} }); assert.deepEqual([...new Set(asked)], ['that lasts']);
    asked.length = 0; await old.call('holds', {}, { paseo: client('0.22') }); assert.deepEqual([...new Set(asked)], ['0.22']);
  } finally { now.end(); old.end(); }
});
