// Antigravity (Paseo's plugin) and Copilot (built into Paseo) on a throwaway engine with the Bakery's plugin, a home folder of its own and a toy for each. In an open space they start as they did before the fence
// knew them. In a fenced one each starts behind the fence with a folder of its own, reads what is linked there of the owner's and nothing else of the owner's folder, no other program's files and no other project's
// chats; and another program of the same space does not read its folder. Inside a fence only the open part runs (one fence does not start in another). Engine 48471: node desk/e2e/plans.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';

const ENGINE = 48471, IN = process.env.BAKERY_FENCE === 'fenced';
if (await fetch('http://127.0.0.1:' + ENGINE).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + ENGINE);
const root = realpathSync(mkdtempSync(join(tmpdir(), 'agy-'))), home = join(root, 'engine'), user = join(root, 'user'), old = join(root, 'files', 'old'), neu = join(root, 'files', 'neu'), other = join(root, 'files', 'other');
const put = (f: string, text: string, mode = 0o644) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text, { mode }); };
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN') delete process.env[k];
// Only the toys are ever started: no folder of the PATH that holds a real one of these programs stays on it, and what the test needs from there (paseo, node) is linked beside the toys.
const TOYS = ['agy', 'copilot'], bin = join(root, 'bin'), dirs = (process.env.PATH ?? '').split(delimiter).filter(Boolean), cli = process.env.PASEO_BIN || dirs.map((d) => join(d, 'paseo')).find((p) => existsSync(p)); if (!cli) throw new Error('No paseo on the PATH');
mkdirSync(bin); symlinkSync(realpathSync(cli), join(bin, 'paseo')); symlinkSync(process.execPath, join(bin, 'node')); delete process.env.PASEO_BIN;
Object.assign(process.env, { HOME: user, PATH: [bin, ...dirs.filter((d) => !TOYS.some((n) => existsSync(join(d, n))))].join(delimiter), PASEO_HOME: home, PASEO_WS: String(ENGINE), GIT_CONFIG_NOSYSTEM: '1' });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string, s = 40): Promise<NonNullable<T>> { for (const end = Date.now() + s * 1000; Date.now() < end; await nap(200)) { const v = await f().catch(() => null); if (v) return v; } throw new Error('Timed out waiting for ' + what); }
const paseo = (...a: string[]) => execFileSync('paseo', a, { cwd: root, timeout: 90000, encoding: 'utf8' });
// With each prompt it writes down how it was started and which of the files named in the prompt it reads. Only a prompt that begins with FILES: Paseo also asks one of these programs for a title, with
// the first prompt inside, and that answer could come after the next chat's and take its place.
const TOY = `#!${process.execPath}
const fs = require('node:fs'), { randomUUID } = require('node:crypto'), args = process.argv.slice(2), at = new Map();
if (args.includes('--version')) { console.log(/copilot$/.test(process.argv[1]) ? 'GitHub Copilot CLI 1.0.96.' : '1.6.3'); process.exit(); }
const say = (m) => console.log(JSON.stringify({ jsonrpc: '2.0', ...m })), read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return e.code; } }, i = args.indexOf('--gemini-dir'), cop = /copilot$/.test(process.argv[1]), dir = cop ? process.env.COPILOT_HOME ?? '' : i < 0 ? '' : args[i + 1];
require('node:readline').createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l), p = m.params ?? {}; if (m.id === undefined || !m.method) return; let result = {};
  if (m.method === 'initialize') result = { protocolVersion: 1, agentInfo: { name: 'Antigravity ACP Server', version: '1.6.3' }, agentCapabilities: { loadSession: true, mcpCapabilities: { http: true } } };
  if (m.method === 'session/new') { result = { sessionId: randomUUID(), modes: { currentModeId: 'default', availableModes: ['default', 'plan'].map((id) => ({ id, name: id })) } }; if (cop) result.modes = { currentModeId: 'https://agentclientprotocol.com/protocol/session-modes#agent', availableModes: ['agent', 'plan'].map((n) => ({ id: 'https://agentclientprotocol.com/protocol/session-modes#' + n, name: n })) }; at.set(result.sessionId, p); }
  if (m.method === 'session/prompt') { const want = p.prompt.map((x) => /^FILES (\\[.*?\\])/.exec(x.text ?? '')).find(Boolean), s = at.get(p.sessionId);
    if (want) { if (dir) fs.writeFileSync(dir + (cop ? '/chat.txt' : '/antigravity-cli/chat.txt'), 'its own chat');
      fs.writeFileSync(s.cwd + '/report.json', JSON.stringify({ me: process.argv[1], args, fence: process.env.BAKERY_FENCE ?? '', update: process.env[cop ? 'COPILOT_AUTO_UPDATE' : 'AGY_CLI_DISABLE_AUTO_UPDATE'] ?? '', tools: s.mcpServers.map((x) => x.name), linked: dir && read(dir + (cop ? '/copilot-instructions.md' : '/GEMINI.md')), files: JSON.parse(want[1]).map(read) })); }
    say({ method: 'session/update', params: { sessionId: p.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'done' } } } }); result = { stopReason: 'end_turn' }; }
  say({ id: m.id, result }); });`;
try {
  for (const d of [home, old, neu, other]) mkdirSync(d, { recursive: true });
  for (const d of [old, neu, other]) execFileSync('sh', ['-c', 'git init -q -b main && echo hi > a.txt && git add . && git -c user.name=Test -c user.email=test@example.invalid commit -qm First'], { cwd: d });
  for (const n of TOYS) put(join(bin, n), TOY, 0o755); put(join(user, '.copilot/copilot-instructions.md'), 'the owner\'s rules'); put(join(user, '.copilot/session-state/chats.txt'), 'every project'); put(join(user, '.gemini/GEMINI.md'), 'the owner\'s rules'); put(join(user, '.gemini/antigravity-cli/chats.txt'), 'every project'); put(join(user, '.claude/history.jsonl'), 'claude'); put(join(user, '.codex/auth.json'), 'codex');
  const off = Object.fromEntries(['claude', 'codex', 'opencode', 'pi', 'omp', 'mistral-vibe', 'muse'].map((p) => [p, { enabled: false }]));
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:' + ENGINE, relay: { enabled: false } }, agents: { providers: { ...off, 'claude-toy': { extends: 'acp', label: 'Toy', command: [join(root, 'bin', 'agy')] } } } }));
  paseo('daemon', 'start', '--home', home, '--timeout', '60');
  const { ask, addFolder, agentsOf } = await import('../paseo-link.ts'), { setup } = await import('../engine/setup.ts'), { fence, engineOf, scratchOf, settingsOf, guardOf } = await import('../engine/server/fence.ts'), { planHome } = await import('../engine/server/plans.ts');
  await addFolder(old, ''); const desk = { port: 48472, data: join(root, 'app', 'server') };   // two deep: a fence shuts the folder over the desk's too, and right under root that would be the toys
  await setup({ home, desk });   // what is there before the setup is open, what comes after it is fenced
  // Before any chat: which program each name is, with no fence and behind one. It is looked up, not started.
  for (const [i, kind] of ['antigravity', 'copilot'].entries()) for (const wrap of IN ? [[]] : [[], fence({ cwd: neu, root: neu, agents: [kind], engine: engineOf(home), desk }).wrap]) {
    const [c, ...a] = [...wrap, '/bin/sh', '-c', 'command -v "$0" || true', TOYS[i]!]; assert.equal(execFileSync(c!, a, { cwd: neu, encoding: 'utf8' }).trim(), join(bin, TOYS[i]!), `${wrap.length ? 'behind the fence' : 'with no fence'} ${TOYS[i]} is not the toy: nothing was started`);
  }
  assert.deepEqual(['antigravity', 'copilot'].map((p) => settingsOf(home).agents.providers[p].command), [[guardOf(home), 'agy', 'acp'], [guardOf(home), 'copilot']]); assert.equal(settingsOf(home).agents.providers.antigravity.extends, undefined, 'it stays Paseo\'s own Antigravity');
  const MODE = 'https://agentclientprotocol.com/protocol/session-modes#agent'; const chat = async (provider: string, cwd: string, files: string[], modeId = provider === 'copilot' ? MODE : 'default') => {
    const report = join(cwd, 'report.json'); rmSync(report, { force: true });
    const r = await ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'FILES ' + JSON.stringify(files), config: { provider, cwd, title: 'Chat', modeId } }, 60000);
    await until(async () => existsSync(report) && (await agentsOf('')).find((a: any) => a.id === r.agentId)?.status === 'idle', `a turn of the toy for ${provider} (no report of it: did another program start?): ${JSON.stringify(r).slice(0, 300)}`);
    const got = JSON.parse(readFileSync(report, 'utf8')); assert.ok(TOYS.some((n) => got.me === join(bin, n)), `${provider} started ${got.me}, not the toy`); return got;
  };
  const ROWS = [
    { kind: 'antigravity', words: ['acp'], own: 'antigravity-cli/chat.txt', chats: '.gemini/antigravity-cli/chats.txt', more: (d: string) => ['--gemini-dir', d, '--disable-telemetry'], update: 'true' },
    { kind: 'copilot', words: ['--acp'], own: 'chat.txt', chats: '.copilot/session-state/chats.txt', more: () => ['--disable-client-telemetry'], update: 'false' },
  ];
  if (!IN) { await addFolder(neu, ''); await addFolder(other, ''); }
  for (const r of ROWS) {
  const theirs = [join(user, r.chats), join(user, '.claude/history.jsonl'), join(user, '.codex/auth.json')];
  const free = await chat(r.kind, old, theirs);
  assert.deepEqual([free.args, free.fence, free.update, free.files], [r.words, process.env.BAKERY_FENCE ?? '', '', ['every project', 'claude', 'codex']], 'with no fence it starts as before (a run inside a fence passes that fence\'s mark on)');
  console.log(r.kind, 'OPEN OK');
  if (IN) console.log('The fenced part is for a run outside a fence');
  else {
    const own = (d: string) => join(planHome(scratchOf(d), r.kind), r.own);
    const far = await chat(r.kind, other, []); assert.equal(far.fence, 'fenced'); assert.equal(readFileSync(own(other), 'utf8'), 'its own chat');
    const here = await chat(r.kind, neu, [...theirs, own(other), own(neu)]);
    assert.deepEqual(here.args, [...r.words, ...r.more(planHome(scratchOf(neu), r.kind))]); assert.deepEqual([here.fence, here.update, here.linked], ['fenced', r.update, 'the owner\'s rules']); assert.ok(here.tools.includes('bakery'), 'the Bakery\'s tools, by the gate');
    assert.deepEqual(here.files, ['EPERM', 'EPERM', 'EPERM', 'EPERM', 'its own chat'], 'not the owner\'s chats, not another program, not another project');
    const kin = await chat('claude-toy', neu, [own(neu)]); assert.deepEqual([kin.fence, kin.files], ['fenced', ['EPERM']], 'another program of the same space');
    console.log(r.kind, 'FENCED OK');
  }
  }
} finally {
  try { paseo('daemon', 'stop', '--home', home); } catch { /* already down */ }
  await nap(300); rmSync(root, { recursive: true, force: true });
}
process.exit(0);
