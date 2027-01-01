// A throwaway engine and desk: a chat with one helper and one queued message goes on fresh.
// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/fresh.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

console.log('fresh e2e');
const port = 48931, enginePort = 48932;
for (const p of [port, enginePort]) {
  if (await fetch('http://127.0.0.1:' + p).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
}
const root = realpathSync(mkdtempSync(join(tmpdir(), 'fresh-'))), data = join(root, 'desk'), home = join(root, 'paseo');
const env = { ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH: process.env.PATH, HOME: root, PASEO_HOME: home, GIT_CONFIG_NOSYSTEM: '1', TMPDIR: tmpdir() };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T | undefined | false | null>, what: string): Promise<T> {
  for (let i = 0; i < 80; i++) { const v = await f(); if (v) return v; await nap(400); }
  throw new Error('Timed out: ' + what);
}
const cli = (...args: string[]) => execFileSync('paseo', args, { cwd: root, env, timeout: 100000, encoding: 'utf8' });
let desk: ReturnType<typeof spawn> | undefined;
try {
  mkdirSync(data); mkdirSync(home);
  const toy = join(root, 'toy.mjs');
  writeFileSync(toy, `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
const send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId;
  const say = (text) => send({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } });
  if (m.method === 'session/prompt') {
    const text = m.params.prompt.map((p) => p.text ?? '').join('');
    if (text.startsWith('Save what a later')) {
      const key = text.split('\\n').find((l) => l.startsWith('fresh:')) || '';
      say(key + '\\nthe task: fix the till. The owner wants the total right.\\ndone: nothing yet\\nin progress: the till\\nwhat failed and why: the total was doubled\\nthe order of what is left: fix it, then test\\nthe owner said keep the old receipt\\nwhat blocks: nothing\\n' + key);
    } else if (text.startsWith('HOLD')) { await new Promise((r) => setTimeout(r, 8000)); say('held'); }
    else say('Done. task was fix the till.');
  }
  if (m.id != null) send({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: {} } : m.method === 'session/new' ? { sessionId: randomUUID() } : { stopReason: 'end_turn' } });
});`);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:' + enginePort, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, toy] } } } }));
  cli('daemon', 'start', '--home', home, '--timeout', '90');
  Object.assign(process.env, env, { PASEO_WS: String(enginePort), DESK_FILES: data, DESK_TEST: '1' });
  const { ask, addFolder } = await import('../paseo-link.ts');
  const shop = join(root, 'shop');
  mkdirSync(shop);
  writeFileSync(join(shop, 'till.ts'), 'export const total = 1;\n');
  await addFolder(shop, '');
  const B = 'http://127.0.0.1:' + port;
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, DESK_TEST: '1', DESK_FILES: data, PORT: String(port), PASEO_WS: String(enginePort) } });
  await until(async () => fetch(B).then((r) => r.ok).catch(() => false), 'the desk');
  const state = async () => (await fetch(B + '/live/state')).json();
  const lead = (await ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'The task is fix the till.', config: { provider: 'toy', cwd: shop, title: 'Fix the till' } }, 30000)).agentId as string;
  await until(async () => { const a = (await state()).agents.find((x: { id: string; working: boolean }) => x.id === lead); return a && !a.working; }, 'the lead idle');
  const helper = (await ask({ type: 'create_agent_request', labels: { 'paseo.parent-agent-id': lead }, initialPrompt: 'Help with the till.', config: { provider: 'toy', cwd: shop, title: 'Ada' } }, 30000)).agentId as string;
  await until(async () => { const a = (await state()).agents.find((x: { id: string }) => x.id === helper); return a && !a.working ? a : null; }, 'the helper idle');
  await ask({ type: 'send_agent_message_request', agentId: lead, text: 'HOLD', messageId: randomUUID() }, 20000);
  await nap(500);
  await ask({ type: 'send_agent_message_request', agentId: lead, text: 'bring the pear', messageId: randomUUID(), activeTurnBehavior: 'queue' }, 20000);
  const queued = async () => (await ask({ type: 'agent.queue.sync.request', args: { agentId: lead } }, 15000)).snapshot?.items ?? [];
  await until(async () => (await queued()).some((x: { value?: { text?: string; state?: string } }) => x.value?.state === 'queued' && /pear/.test(x.value?.text ?? '')) || null, 'the pear queued');
  await ask({ type: 'cancel_agent_request', agentId: lead }, 20000).catch(() => undefined);
  await until(async () => { const a = (await state()).agents.find((x: { id: string; working: boolean }) => x.id === lead); return a && !a.working; }, 'the lead stopped');
  const still = (await queued()).filter((x: { value?: { state?: string } }) => x.value?.state === 'queued');
  console.log('QUEUE AFTER STOP', still.map((x: { value?: { text?: string } }) => x.value?.text));
  const post = await fetch(B + '/live/gofresh', { method: 'POST', headers: { Origin: B, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: lead }) });
  const body = await post.json();
  console.log('PRESS', body);
  assert.equal(body.ok, true, body.error);
  const made = await until(async () => {
    const agents = (await state()).agents;
    return agents.find((a: { id: string; title: string }) => a.id !== lead && a.id !== helper && a.title === 'Fix the till') ?? null;
  }, 'the new chat');
  const before = (await state()).agents.find((a: { id: string; title: string }) => a.id === lead);
  assert.match(before.title, /\(before\)$/, before.title);
  const kid = (await state()).agents.find((a: { id: string; lead: string }) => a.id === helper);
  assert.equal(kid.lead, made.id, 'the helper has the new lead');
  const text = async (id: string) => ((await ask({ type: 'fetch_agent_timeline_request', agentId: id, direction: 'tail', limit: 40, projection: 'projected' }, 20000)).entries ?? []).map((e: { item?: { text?: string } }) => String(e.item?.text ?? '')).join('\n');
  const first = await until(async () => { const t = await text(made.id); return /till/.test(t) ? t : ''; }, 'the new chat knows the task');
  assert.match(first, /till/);
  const qNew = await until(async () => {
    const items = (await ask({ type: 'agent.queue.sync.request', args: { agentId: made.id } }, 15000).catch(() => null))?.snapshot?.items ?? [];
    const hit = items.some((x: { value?: { text?: string } }) => /pear/.test(x.value?.text ?? '')) || /pear/.test(await text(made.id));
    return hit ? true : null;
  }, 'the queued message came along');
  assert.ok(qNew);
  console.log('FRESH RUN OK', made.id);
} finally {
  desk?.kill();
  try { cli('daemon', 'stop', '--home', home); } catch { /* already down */ }
  rmSync(root, { recursive: true, force: true });
}
