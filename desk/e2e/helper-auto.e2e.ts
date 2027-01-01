// A helper that works without asking, on a throwaway engine with the Bakery's plugin and a desk: in a locked folder it stays as it is; opened with no desk there, it still starts behind the fence; a desk puts it back
// to asking, and then it starts free. Inside a fence only the last step runs (one fence does not start in another). Engine 48461, desk 48462: node desk/e2e/helper-auto.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';

const ENGINE = 48461, PORT = 48462, B = 'http://127.0.0.1:' + PORT, IN = process.env.BAKERY_FENCE === 'fenced';
for (const p of [ENGINE, PORT]) if (await fetch('http://127.0.0.1:' + p).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
const root = realpathSync(mkdtempSync(join(tmpdir(), 'hauto-'))), home = join(root, 'engine'), data = join(root, 'desk'), old = join(root, 'files', 'old'), neu = join(root, 'files', 'neu');
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
Object.assign(process.env, { PASEO_HOME: home, PASEO_WS: String(ENGINE), DESK_FILES: data, GIT_CONFIG_NOSYSTEM: '1' });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string, s = 40): Promise<NonNullable<T>> { for (const end = Date.now() + s * 1000; Date.now() < end; await nap(200)) { const v = await f().catch(() => null); if (v) return v; } throw new Error('Timed out waiting for ' + what); }
const paseo = (...a: string[]) => execFileSync('paseo', a, { cwd: root, timeout: 200000, encoding: 'utf8' });
let desk: ReturnType<typeof spawn> | undefined;
const startDesk = async () => { desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DESK_TEST: '1', PORT: String(PORT) } }); await until(async () => (await fetch(B)).ok, 'the desk'); };
try {
  for (const d of [home, data, old, neu]) mkdirSync(d, { recursive: true });
  for (const d of [old, neu]) execFileSync('sh', ['-c', 'git init -q -b main && echo hi > a.txt && git add . && git -c user.name=Test -c user.email=test@example.invalid commit -qm First'], { cwd: d });
  // A program that has the modes of a known one. Each turn it tries to write in its folder and beside it.
  const toy = join(neu, 'toy.mjs');   // where the fence of that folder lets it be read
  writeFileSync(toy, `import { createInterface } from 'node:readline'; import { randomUUID } from 'node:crypto'; import { writeFileSync } from 'node:fs';
const say = (m) => console.log(JSON.stringify({ jsonrpc: '2.0', ...m })), put = (f) => { try { writeFileSync(f, 'x'); } catch {} };
const modes = (now) => ({ modes: { currentModeId: now, availableModes: ['plan', 'default', 'accept-edits', 'auto', 'full-access'].map((id) => ({ id, name: id })) } });
createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l); if (m.id === undefined || !m.method) return;
  if (m.method === 'session/prompt') { put('in.txt'); put('../out.txt'); say({ method: 'session/update', params: { sessionId: m.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'done' } } } }); }
  say({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: { loadSession: true } } : m.method === 'session/new' ? { sessionId: randomUUID(), ...modes('default') } : m.method === 'session/load' ? modes('default') : m.method === 'session/prompt' ? { stopReason: 'end_turn' } : {} }); });`);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:' + ENGINE, relay: { enabled: false } }, agents: { providers: { antigravity: { extends: 'acp', label: 'Toy', command: [process.execPath, toy] } } } }));
  paseo('daemon', 'start', '--home', home, '--timeout', '180');
  const { ask, addFolder, agentsOf } = await import('../paseo-link.ts');
  await addFolder(old, ''); await setup({ home, desk: { port: PORT, data } });   // what is there before the setup is open, what comes after it is locked
  const at = async (id: string): Promise<any> => (await agentsOf('')).find((a: any) => a.id === id);
  const begin = async (cwd: string, metadata: object, modeId = 'auto') => (await ask({ type: 'create_agent_request', labels: {}, metadata, initialPrompt: 'go', config: { provider: 'antigravity', cwd, title: 'Helper', modeId } }, 40000)).agentId as string;
  const turn = async (id: string, cwd: string) => { for (const f of ['in.txt', '../out.txt']) rmSync(join(cwd, f), { force: true }); await ask({ type: 'send_agent_message_request', agentId: id, text: 'go', messageId: crypto.randomUUID() }, 60000); await until(async () => existsSync(join(cwd, 'in.txt')), 'a turn'); await nap(300); return existsSync(join(cwd, '../out.txt')) ? 'free' : 'fenced'; };
  const idle = (id: string) => until(async () => (await at(id))?.status === 'idle', 'the end of a turn');
  const back = (id: string, mode: string) => until(async () => { const a = await at(id); return a.currentModeId === mode && !a.metadata?.['bakery.auto']; }, 'the helper to be ' + mode + ' without its mark', 20);
  const HELPER = { 'bakery.helper': 'lead', 'bakery.auto': true };

  if (!IN) {
    await addFolder(neu, ''); const id = await begin(neu, HELPER); await idle(id);
    assert.equal(await turn(id, neu), 'fenced'); await idle(id);
    await startDesk(); await nap(8000); assert.equal((await at(id)).currentModeId, 'auto', 'its folder is locked'); assert.ok((await at(id)).metadata['bakery.auto']);
    desk!.kill(); await until(async () => !(await fetch(B).catch(() => null)), 'the desk to end');
    await ask({ type: 'plugin.rpc.invoke.request', pluginId: 'bakery-fence', method: 'set', input: { root: neu, level: 'open' } }, 20000);
    await ask({ type: 'refresh_agent_request', agentId: id }, 60000); assert.equal((await at(id)).currentModeId, 'auto'); assert.equal(await turn(id, neu), 'fenced', 'opened, and no desk there: still behind the fence'); await idle(id);
    await startDesk(); await back(id, 'default');
    await ask({ type: 'refresh_agent_request', agentId: id }, 60000); assert.equal((await at(id)).currentModeId, 'default'); assert.equal(await turn(id, neu), 'free');
    console.log('LOCKED OK');
  } else { await startDesk(); console.log('The locked part is for a run outside a fence'); }

  const mark = (id: string) => ask({ type: 'agent.metadata.update.request', agentId: id, patch: HELPER }, 20000), own = await begin(old, {}), kid = await begin(old, {}), plan = await begin(old, {}, 'plan');
  for (const id of [own, kid, plan]) await idle(id);
  await mark(kid); await mark(plan); await back(kid, 'default'); await back(plan, 'plan'); assert.equal((await at(own)).currentModeId, 'auto', 'a chat of the owner’s own is left alone');
  console.log('OPENED OK');
} finally {
  desk?.kill(); try { paseo('daemon', 'stop', '--home', home); } catch { /* already down */ }
  await nap(300); rmSync(root, { recursive: true, force: true });
}
process.exit(0);
