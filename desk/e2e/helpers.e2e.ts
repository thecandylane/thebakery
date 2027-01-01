// A throwaway Paseo engine: two helpers end, then their lead sees one report and continues.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';
import { smallJobs } from '../engine/server/small.ts';

const ENGINE = 48451, PORT = 48452, B = 'http://127.0.0.1:' + PORT;
for (const p of [ENGINE, PORT]) if (await fetch('http://127.0.0.1:' + p).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
const root = realpathSync(mkdtempSync(join(tmpdir(), 'helpers-'))), home = join(root, 'engine'), data = join(root, 'desk'), shop = join(root, 'files', 'shop');
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
Object.assign(process.env, { PASEO_HOME: home, PASEO_WS: String(ENGINE), DESK_FILES: data, GIT_CONFIG_NOSYSTEM: '1' });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string, s = 40): Promise<NonNullable<T>> {
  for (const end = Date.now() + s * 1000; Date.now() < end; await nap(200)) { const v = await f().catch(() => null); if (v) return v; }
  throw new Error('Timed out waiting for ' + what);
}
const paseo = (...a: string[]) => execFileSync('paseo', a, { cwd: root, timeout: 100000, encoding: 'utf8' });
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...a], { encoding: 'utf8' });
let desk: ReturnType<typeof spawn> | undefined;
try {
  for (const d of [home, data, shop]) mkdirSync(d, { recursive: true });
  git(shop, 'init', '-q', '-b', 'main'); writeFileSync(join(shop, 'a.txt'), 'hi\n'); git(shop, 'add', '.'); git(shop, 'commit', '-qm', 'First');
  // "call {name, args}": it calls that tool and says what came back. "work": it leaves a file. "slow": the turn takes a while.
  const toy = join(root, 'toy.mjs');
  writeFileSync(toy, `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const at = new Map(), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o })), nap = (ms) => new Promise((r) => setTimeout(r, ms));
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
  return 'NO TOOL in ' + JSON.stringify(servers.map((s) => s.name));
}
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId;
  const update = (u) => send({ method: 'session/update', params: { sessionId, update: u } }), say = (text) => update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } });
  let result = { stopReason: 'end_turn' };
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: { mcpCapabilities: { http: true } } };
  else if (m.method === 'session/new') { result = { sessionId: randomUUID(), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Ask' }] }, models: { currentModelId: 'm', availableModels: [{ modelId: 'm', name: 'M' }] } }; at.set(result.sessionId, m.params); if (process.argv[2] === 'quits') setTimeout(() => process.exit(1), 20); }
  else if (m.method === 'session/prompt' && process.argv[2] === 'quits') process.exit(1);
  else if (m.method === 'session/prompt' && process.argv[2] === 'refuses') return send({ id: m.id, error: { code: -32000, message: 'Not signed in to this program' } });
  else if (m.method === 'session/prompt') {
    const text = m.params.prompt.map((p) => p.text ?? '').join(''), s = at.get(sessionId);
    if (text.startsWith('Save what a later')) { update({ sessionUpdate: 'tool_call', toolCallId: randomUUID(), title: 'mcp__brain__remember', kind: 'other', status: 'completed' }); say('Kept.'); }
    else if (text === 'batch') {
      await Promise.all(['First', 'Second'].map((title) => call(s.mcpServers, 'bakery_start', { text: title === 'Second' ? 'slow long' : 'slow', title, program: 'toy/m' })));
      say('Started two.');
    }
    else if (text === 'small') say('Small: ' + await call(s.mcpServers, 'bakery_start', { text: 'Read it', title: 'Small', small: true }));
    else if (text === 'refused') say('Refused: ' + await call(s.mcpServers, 'bakery_start', { text: 'Do it', title: 'No sign-in', program: 'broken/m' }));
    else if (text === 'quits') say('Quits: ' + await call(s.mcpServers, 'bakery_start', { text: 'Do it', title: 'Quits', program: 'quits/m' }));
    else if (text === 'small refused') say('Taken over: ' + await call(s.mcpServers, 'bakery_start', { text: 'Find it', title: 'Taken over', small: true }));
    else if (text.startsWith('From ')) say('Got both.');
    else if (text.startsWith('call ')) { const c = JSON.parse(text.slice(5)); say('SAID ' + c.n + ' ' + await call(s.mcpServers, c.name, c.args).catch((e) => 'FAILED ' + e.message) + ' END' + c.n); }
    else { if (text.includes('work')) writeFileSync(join(s.cwd, 'work.txt'), 'not committed\\n'); if (text.includes('slow')) await nap(4000); say(text.includes('long') ? 'The cart total is wrong in **two places**.\\n\\n' + Array.from({ length: 12 }, (_, i) => '- \`cart-' + (i + 1) + '.ts\` adds the tax before the discount').join('\\n') + '\\n\\nNothing was changed.' : 'Done.'); }
  }
  if (m.id != null) send({ id: m.id, result }); });`);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:' + ENGINE, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, toy] }, cheap: { extends: 'acp', label: 'Small program', command: [process.execPath, toy] }, broken: { extends: 'acp', label: 'Not signed in', command: [process.execPath, toy, 'refuses'] }, quits: { extends: 'acp', label: 'Quits', command: [process.execPath, toy, 'quits'] } } } }));
  paseo('daemon', 'start', '--home', home, '--timeout', '90');
  const { ask, addFolder } = await import('../paseo-link.ts');
  await addFolder(shop, '');
  await setup({ home, desk: { port: PORT, data } });   // what is there before the setup is an open space: a fence cannot start inside another one
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DESK_TEST: '1', DESK_RETIRE_EVERY: '1500', PORT: String(PORT) } });
  await until(async () => (await fetch(B)).ok, 'the desk');
  const state = async (): Promise<any> => (await fetch(B + '/live/state')).json(), at = async (id: string) => (await state()).agents.find((a: any) => a.id === id);
  const said = async (id: string): Promise<any[]> => (await ask({ type: 'fetch_agent_timeline_request', agentId: id, direction: 'tail', limit: 200, projection: 'projected' }, 15000)).entries.map((e: any) => e.item);
  const text = async (id: string, type: string) => (await said(id)).filter((i) => i.type === type).map((i) => String(i.text ?? '')).join('');
  const send = (id: string, words: string) => ask({ type: 'send_agent_message_request', agentId: id, text: words, messageId: crypto.randomUUID(), activeTurnBehavior: 'queue' }, 60000);
  const idle = (id: string) => until(async () => { const a = await at(id); return a && !a.working; }, 'a chat to end its turn');

  const lead = (await ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'hello', config: { provider: 'toy', cwd: shop, title: 'Lead' } }, 30000)).agentId as string;
  await idle(lead);
  await send(lead, 'batch');
  const reports = async () => (await said(lead)).filter((i) => i.type === 'user_message' && String(i.text).startsWith('From '));
  await until(async () => (await reports()).length > 0, 'the helper completion message');
  await idle(lead);
  await nap(3500);
  const got = await reports();
  assert.equal(got.length, 1);
  assert.match(got[0].text, /From First .*Its turn ended\. It has not said it is done\./s);
  assert.match(got[0].text, /From Second .*Its turn ended\. It has not said it is done\./s);
  assert.equal((await state()).agents.filter((a: any) => a.lead === lead).length, 2);
  assert.match(await text(lead, 'assistant_message'), /Got both/);
  console.log('HELPERS E2E OK: two helpers, one report, the lead continued');
  const choose = async (small: string) => {
    const r = await fetch(B + '/live/never', { method: 'POST', headers: { Origin: B, 'Content-Type': 'application/json' }, body: JSON.stringify({ small }) });
    assert.ok(r.ok);
    assert.equal((await r.json()).data.small, small);
    await until(async () => smallJobs(home).program === small, 'the desk to hand its small-job setting to the engine');
  };
  await choose('cheap/m');
  await send(lead, 'small');
  const answer = await until(async () => (await text(lead, 'assistant_message')).split('Small: ').at(1), 'the small-job start answer');
  assert.match(answer, /Small job uses cheap\/m\./);
  const little = await until(async () => (await state()).agents.find((a: any) => a.title === 'Small'), 'the small helper');
  assert.equal(little.runtime, 'cheap');
  await until(async () => (await reports()).length === 2, 'the small job to report');
  // A program that refuses its first turn: told once, and a small job goes to the lead's program with its failed chat put away.
  await idle(lead); await send(lead, 'refused');
  await until(async () => (await reports()).length === 3, 'the refused helper to be told');
  await nap(3500); assert.equal((await reports()).length, 3, 'once');
  assert.match((await reports())[2].text, /^From No sign-in \([^)]+\), another chat, not the owner:\nFailed: .*Not signed in to this program/);
  const receipts = JSON.parse(readFileSync(join(home, 'bakery-fence', 'tells.json'), 'utf8')).reported, bad = (await state()).agents.find((a: any) => a.title === 'No sign-in');
  console.log('REFUSED E2E OK: told once, under', String(receipts[bad.id]).replace(/[0-9a-f-]{20,}/g, 'an id'));
  await choose('broken/m'); await idle(lead); await send(lead, 'small refused');
  await until(async () => (await reports()).length === 4, 'the job that was taken over to be told');
  assert.match((await reports())[3].text, /It has not said it is done\.\nbroken\/m .*Small job done with the lead’s program \(toy\/m\)[^]*Done\.\n\nIf the owner need not know[^\n]*: Noted$/);
  await until(async () => (await state()).agents.filter((a: any) => a.title === 'Taken over').map((a: any) => a.runtime).join() === 'toy', 'the failed chat to go to the archive');
  console.log('TAKEN OVER E2E OK: one report, the failed chat is archived');
  await idle(lead); await send(lead, 'quits');
  const start = await until(async () => (await text(lead, 'assistant_message')).split('Quits: ').at(1), 'the answer for a program that quits');
  if (/^[0-9a-f-]{36}/.test(start)) { await until(async () => (await reports()).length === 5, 'the program that quit to be told'); assert.match((await reports())[4].text, /^From Quits [^]*\nFailed: /); }
  await nap(3500); const all = await reports(); assert.ok(all.length <= 5, 'once');
  const quit = (await state()).agents.find((a: any) => a.title === 'Quits'), book = JSON.parse(readFileSync(join(home, 'bakery-fence', 'tells.json'), 'utf8')).reported;
  console.log('QUITS E2E OK:', all.length === 5 ? 'told once, under ' + String(book[quit?.id]).replace(/[0-9a-f-]{20,}/g, 'an id') : 'the start said so: ' + start.slice(0, 120));
  await choose('');
  console.log('SMALL JOB E2E OK: the desk choice reached the engine and the helper used it');
  if (process.env.HELPER_SHOTS) {
    mkdirSync(process.env.HELPER_SHOTS, { recursive: true });
    execFileSync(process.execPath, [join(import.meta.dirname, 'browser.mjs'), join(import.meta.dirname, 'helpers-menu.mjs'), process.env.HELPER_SHOTS, '48453'], {
      stdio: 'inherit', timeout: 120000, env: { ...process.env, DESK: B, HELPER_LEAD: lead },
    });
  }
} finally {
  desk?.kill();
  try { paseo('daemon', 'stop', '--home', home); } catch { /* already down */ }
  rmSync(root, { recursive: true, force: true });
}
process.exit(0);
