// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/flowtool.e2e.ts
// A throwaway engine and desk, with a toy program: a chat asks, the card is the owner's, Start makes the run, and a changed text starts nothing.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';

const ENGINE = 48451, PORT = 48452, B = 'http://127.0.0.1:' + PORT;
for (const p of [ENGINE, PORT]) if (await fetch('http://127.0.0.1:' + p).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
const root = realpathSync(mkdtempSync(join(tmpdir(), 'flowtool-'))), home = join(root, 'engine'), data = join(root, 'desk'), shop = join(root, 'files', 'shop');
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
Object.assign(process.env, { PASEO_HOME: home, PASEO_WS: String(ENGINE), DESK_FILES: data, GIT_CONFIG_NOSYSTEM: '1' });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string, s = 40): Promise<NonNullable<T>> {
  for (const end = Date.now() + s * 1000; Date.now() < end; await nap(300)) { const v = await f().catch(() => null); if (v) return v; }
  throw new Error('Timed out waiting for ' + what);
}
const paseo = (...a: string[]) => execFileSync('paseo', a, { cwd: root, timeout: 100000, encoding: 'utf8' });
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...a], { encoding: 'utf8' });
const post = (p: string, b: object) => fetch(B + '/live/' + p, { method: 'POST', headers: { Origin: B, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
let desk: ChildProcess | undefined;
try {
  for (const d of [home, data, shop]) mkdirSync(d, { recursive: true });
  const engine = join(data, 'flows', 'engine'), libs = join(import.meta.dirname, '../../flows');
  mkdirSync(engine, { recursive: true });
  for (const f of ['package.json', 'package-lock.json']) writeFileSync(join(engine, f), readFileSync(join(libs, f)));
  const have = process.env.FLOWS_MODULES || join(libs, 'node_modules');
  if (existsSync(join(have, '@mastra/core/package.json'))) symlinkSync(have, join(engine, 'node_modules'));
  else execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: engine, timeout: 600000, stdio: 'inherit' });
  git(shop, 'init', '-q', '-b', 'main'); writeFileSync(join(shop, 'a.txt'), 'hi\n'); git(shop, 'add', '.'); git(shop, 'commit', '-qm', 'First');
  const toy = join(root, 'toy.mjs');
  writeFileSync(toy, `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
const at = new Map(), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
async function call(servers, name, args) {
  for (const s of servers) {
    if (!s.url) continue;
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...Object.fromEntries((s.headers ?? []).map((h) => [h.name, h.value])) };
    const rpc = async (method, params, id) => { const r = await fetch(s.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(id ? { id } : {}) }) }), sid = r.headers.get('mcp-session-id'); if (sid) headers['mcp-session-id'] = sid;
      const t = await r.text(); if (!id) return null; const line = t.trimStart().startsWith('{') ? t : t.split('\\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).find((l) => l.includes('"id"')); return JSON.parse(line).result; };
    await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'toy', version: '1' } }, 1); await rpc('notifications/initialized', {});
    const tool = (await rpc('tools/list', {}, 2)).tools.find((t) => t.name === name || t.name.endsWith(name)); if (!tool) continue;
    return (await rpc('tools/call', { name: tool.name, arguments: args }, 3)).content.map((c) => c.text ?? '').join('');
  }
  return 'NO TOOL';
}
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId;
  const say = (text) => send({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } });
  let result = { stopReason: 'end_turn' };
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: { mcpCapabilities: { http: true } } };
  else if (m.method === 'session/new') { result = { sessionId: randomUUID(), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Ask' }, { id: 'auto', name: 'Auto' }] }, models: { currentModelId: 'm', availableModels: [{ modelId: 'm', name: 'M' }] } }; at.set(result.sessionId, m.params); }
  else if (m.method === 'session/prompt') {
    const text = m.params.prompt.map((p) => p.text ?? '').join(''), s = at.get(sessionId);
    if (text.startsWith('call ')) { const c = JSON.parse(text.slice(5)); say('SAID ' + await call(s.mcpServers, c.name, c.args).catch((e) => 'FAILED ' + e.message)); }
    else say('{"done": true, "summary": "done"}');
  }
  if (m.id != null) send({ id: m.id, result }); });`);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:' + ENGINE, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, toy] } } } }));
  paseo('daemon', 'start', '--home', home, '--timeout', '90');
  const { ask, addFolder } = await import('../paseo-link.ts');
  await addFolder(shop, '');
  await setup({ home, desk: { port: PORT, data } });
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, DESK_TEST: '1', PORT: String(PORT) } });
  await until(async () => (await fetch(B + '/live/state')).ok, 'the desk');
  const state = async (): Promise<any> => (await fetch(B + '/live/state')).json();
  const chat = async (id: string): Promise<any> => (await fetch(B + '/live/chat?id=' + id)).json();
  const runs = async () => ((await state()).flows?.runs ?? []) as { id: string; title: string; text?: string }[];
  const said = async (id: string) => ((await ask({ type: 'fetch_agent_timeline_request', agentId: id, direction: 'tail', limit: 40, projection: 'projected' }, 15000)).entries ?? []).map((e: any) => e.item);
  const lead = (await ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'hello', config: { provider: 'toy', cwd: shop, title: 'Lead' } }, 30000)).agentId as string;
  await until(async () => { const a = (await state()).agents.find((x: any) => x.id === lead); return a && !a.working; }, 'the lead');
  await until(async () => ((await fetch(B + '/live/kinds')).json() as Promise<any[]>).then((l) => l.some((k) => k.runtime === 'toy')), 'the toy program', 30);
  const before = (await runs()).length;
  const task = 'Sort the fruit\ninto bowls';
  await ask({ type: 'send_agent_message_request', agentId: lead, text: 'call ' + JSON.stringify({ name: 'bakery_workflow', args: { text: task, build: 'toy', review: 'toy' } }), messageId: crypto.randomUUID() }, 20000);
  const card = await until(async () => { await state(); const c = await chat(lead); return (c.asks ?? []).find((q: any) => String(q.id).startsWith('flow-')); }, 'the card', 40);
  assert.equal(card.title, 'Start a workflow?');
  assert.equal(card.command, task);
  assert.deepEqual(card.actions.map((a: { label: string }) => a.label), ['Start', 'No']);
  assert.equal(JSON.stringify(card).includes('Everywhere') || JSON.stringify(card).includes('Always'), false);
  const press = (text: string) => post('answer', { id: lead, ask: card.id, decision: 'action:start', said: JSON.stringify({ text, build: 'toy', review: 'toy' }) });
  const bad = await press('Sort the pears');
  assert.equal(bad.ok, false);
  assert.match(String(bad.error), /It changed, look again/);
  await nap(800);
  assert.equal((await runs()).length, before, 'a changed text starts nothing');
  await press(task);
  const run = await until(async () => (await runs()).find((r) => r.title === 'Sort the fruit'), 'the run', 60);
  assert.ok(run.id);
  await press(task);
  await nap(500);
  assert.equal((await runs()).filter((r) => r.title === 'Sort the fruit').length, 1, 'a second press starts nothing twice');
  const words = await until(async () => (await said(lead)).map((i: any) => String(i.text ?? '')).find((t: string) => t.startsWith('SAID Started:')), 'the chat to hear it started', 30);
  assert.match(words, new RegExp('SAID Started: Sort the fruit \\(run ' + run.id + '\\)'));
  console.log('FLOWTOOL E2E OK', run.id);
} finally {
  desk?.kill();
  try { paseo('daemon', 'stop', '--home', home); } catch { /* already down */ }
  rmSync(root, { recursive: true, force: true });
}
process.exit(0);
