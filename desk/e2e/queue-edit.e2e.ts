// A waiting message comes back whole: words, a picture, a file and a change of program, for Grok and for Antigravity, pressed in a real browser on a real engine and desk.
// The two programs are stand-ins that speak ACP, so no sign-in and no plan is used and it runs inside a fence. Claude cannot be stood in for: client/queue.check.ts presses its rows. Own ports 49061 to 49063, all files in a temporary folder.
// node desk/e2e/queue-edit.e2e.ts <folder for the pictures>
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setup } from '../engine/setup.ts';

const ENGINE = 49061, PORT = 49062, B = `http://127.0.0.1:${PORT}`, out = resolve(process.argv[2] ?? '.');
for (const p of [ENGINE, PORT]) if (await fetch(`http://127.0.0.1:${p}/`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) { console.error(`${p} is taken`); process.exit(1); }   // never somebody else's engine
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_AGENT_ID') delete process.env[k];
const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-queue-edit-'))), HOME = join(DIR, 'engine'), toy = join(DIR, 'toy'), env = { ...process.env, PASEO_HOME: HOME, NODE_NO_WARNINGS: '1' };
const paseo = (cwd: string, ...a: string[]) => execFileSync('paseo', a, { cwd, env, encoding: 'utf8', timeout: 120000 }), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
let desk: ReturnType<typeof spawn> | null = null;
try {
  mkdirSync(toy); mkdirSync(HOME); mkdirSync(out, { recursive: true });
  execFileSync('sh', ['-c', 'git init -q -b main && echo hi > a.txt && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
  // A turn whose words begin with "hold" runs until the file release-<its second word> is there. What it was given is written down.
  const agent = join(DIR, 'agent.mjs');
  writeFileSync(agent, `import { createInterface } from 'node:readline'; import { randomUUID } from 'node:crypto'; import { appendFileSync, existsSync } from 'node:fs';
const [name, dir] = process.argv.slice(2), say = (m) => console.log(JSON.stringify({ jsonrpc: '2.0', ...m }));
const state = { modes: { currentModeId: 'default', availableModes: ['default', 'plan'].map((id) => ({ id, name: id })) }, models: { currentModelId: 'one', availableModels: [{ modelId: 'one', name: 'One ' + name }, { modelId: 'two', name: 'Two ' + name }] } };
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l); if (m.id === undefined || !m.method) return;
  if (m.method === 'session/prompt') {
    appendFileSync(dir + '/heard.jsonl', JSON.stringify({ name, prompt: m.params.prompt }) + '\\n');
    const held = /^hold (\\w+)/.exec(m.params.prompt.find((b) => b.type === 'text')?.text ?? '');
    while (held && !existsSync(dir + '/release-' + held[1])) await new Promise((r) => setTimeout(r, 200));
    say({ method: 'session/update', params: { sessionId: m.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'done' } } } });
  }
  say({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: { image: true } } } : m.method === 'session/new' ? { sessionId: randomUUID(), ...state } : m.method === 'session/load' ? state : m.method === 'session/prompt' ? { stopReason: 'end_turn' } : {} }); });`);
  const program = (id: string, label: string) => ({ extends: 'acp', label, command: [process.execPath, agent, id, DIR] });
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE}`, relay: { enabled: false } }, agents: { providers: { grok: program('grok', 'Grok'), antigravity: program('antigravity', 'Antigravity') } } }));
  paseo(DIR, 'daemon', 'start', '--home', HOME, '--timeout', '90'); paseo(toy, 'project', 'create', '.');
  process.env.PASEO_HOME = HOME; await setup({ home: HOME, desk: { port: PORT, data: join(DIR, 'desk') } }); delete process.env.PASEO_HOME;   // a chat changes its program only where the engine has bakery_past
  // agy on the PATH, for the terminal profiles
  writeFileSync(join(DIR, 'agy'), '#!/bin/sh\n', { mode: 0o755 });
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env, PATH: `${DIR}:${process.env.PATH}`, DESK_TEST: '1', DESK_TEST_CALLS: 'grok,antigravity', PORT: String(PORT), PASEO_WS: String(ENGINE), DESK_FILES: join(DIR, 'desk') } });
  for (let i = 0; ; i++) { if (await fetch(`${B}/live/state`).then((r) => r.json()).then((s: any) => s.projects.some((p: any) => p.id === 'toy'), () => false)) break; if (i > 200) throw new Error('the desk did not come'); await nap(400); }
  const b = spawnSync(process.execPath, [join(import.meta.dirname, 'browser.mjs'), join(import.meta.dirname, 'queue-edit.mjs'), out, '49063'], { env: { ...env, DESK: B, TOY: DIR }, encoding: 'utf8', timeout: 240000 });
  console.log((b.stdout + b.stderr).trim());
  if (!/QUEUE EDIT OK/.test(b.stdout)) process.exitCode = 1;
} finally {
  desk?.kill();
  try { paseo(DIR, 'daemon', 'stop', '--home', HOME); } catch { /* it was not running */ }
  await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit();
