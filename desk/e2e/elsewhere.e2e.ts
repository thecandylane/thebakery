// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/elsewhere.e2e.ts
// The mini's server beside a real engine of our own and a toy program: the turns the MacBook's desk asks for are not told as working or done, the owner's are.
// It opens to the key of the phone's front alone, for the calls on the phone's list, and has no page.
// And a question the owner answers by another machine's door: once that is told here, no line says another agent did.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { askText, leadText } from '../retire.ts';

const port = 48881, engine = 48882, base = `http://127.0.0.1:${port}`;
for (const p of [port, engine]) if (await fetch(`http://127.0.0.1:${p}`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error(`Port in use ${p}`);
const root = realpathSync(mkdtempSync(join(tmpdir(), 'elsewhere-'))), data = join(root, 'desk'), home = join(root, 'engine'), files = join(root, 'files'), env = { ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH: process.env.PATH, HOME: root, PASEO_HOME: home, GIT_CONFIG_NOSYSTEM: '1', TMPDIR: tmpdir() };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), cli = (...args: string[]) => execFileSync('paseo', args, { cwd: root, env, timeout: 100000, encoding: 'utf8' });
async function until<T>(what: string, f: () => Promise<T>) { for (let i = 0; i < 200; i++) { const v = await f().catch(() => null); if (v) return v; await nap(200); } throw new Error(`waited for ${what}`); }
let desk: ReturnType<typeof spawn> | undefined;
try {
  for (const d of [data, home, files]) mkdirSync(d);
  writeFileSync(join(root, 'toy.mjs'), `import { createInterface } from 'node:readline'; import { randomUUID } from 'node:crypto';
const send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
const waits = new Map();
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId; if (!m.method) { waits.get(m.id)?.(); return; }
  if (m.method === 'session/prompt') { const asks = m.params.prompt.some((p) => p.text === 'Ask me'); await new Promise((r) => { if (!asks) { setTimeout(r, 7000); return; } const id = 'ask' + m.id; waits.set(id, r); send({ id, method: 'session/request_permission', params: { sessionId, toolCall: { toolCallId: id, title: 'Run it', kind: 'execute', status: 'pending' }, options: [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }, { optionId: 'no', name: 'Deny', kind: 'reject_once' }] } }); }); send({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Done.' } } } }); }
  if (m.id != null) send({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: {} } : m.method === 'session/new' ? { sessionId: randomUUID() } : { stopReason: 'end_turn' } }); });`);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${engine}`, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, join(root, 'toy.mjs')] } } } }));
  for (const args of [['init', '-q'], ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-qm', 'First']]) execFileSync('git', args, { cwd: files, env });
  cli('daemon', 'start', '--home', home, '--timeout', '90'); Object.assign(process.env, env, { PASEO_WS: String(engine), DESK_FILES: data });
  const { addFolder, agentOf, answer, ask } = await import('../paseo-link.ts'); await addFolder(files, '');
  const key = 'cd'.repeat(32); writeFileSync(join(data, 'phone-back.key'), key, { mode: 0o600 });
  desk = spawn(process.execPath, [join(import.meta.dirname, '../phone-back.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, NODE_NO_WARNINGS: '1', DESK_TEST: '1', PORT: String(port), PASEO_WS: String(engine), DESK_FILES: data } });
  const live = async (path: string, body?: object): Promise<any> => (await fetch(`${base}/live/${path}`, { headers: { 'x-bakery-door': key, Origin: base, 'Content-Type': 'application/json' }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) })).json();
  const seen = async (id: string): Promise<any> => (await live('state')).agents.find((a: any) => a.id === id);
  const status = async (path: string, headers: Record<string, string> = {}, body?: object): Promise<number> => (await fetch(base + path, { headers: { Origin: base, 'Content-Type': 'application/json', ...headers }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) })).status, mine = { 'x-bakery-door': key };
  await until('the server', async () => (await live('state')).projects); assert.equal(await status('/live/state', mine), 200);
  for (const [path, body] of [['/live/state'], ['/live/kinds'], ['/live/send', { id: 'a', text: 'hi' }], ['/live/baker', {}]] as [string, object?][]) for (const h of [{}, { 'x-bakery-door': 'ab'.repeat(32) }] as Record<string, string>[]) assert.equal(await status(path, h, body), 403, `${path} without the key`);
  for (const [path, body] of [['/'], ['/phone.ts'], ['/phone-sw.ts'], ['/fonts/VT323-latin.woff2'], ['/live/mac'], ['/live/apps'], ['/live/app/bakery.usage/bakery.read', { source: 'usage' }], ['/live/phone', { op: 'add' }], ['/live/file', { op: 'read' }], ['/live/term', { op: 'open' }], ['/live/desk', {}]] as [string, object?][]) assert.equal(await status(path, mine, body), 404, `${path} is not the front's to ask`);
  for (const [h, code] of [[mine, 403], [{ ...mine, Authorization: 'Bearer ' + key }, 403]] as const) assert.equal(await status('/mcp', h, { jsonrpc: '2.0', id: 1, method: 'tools/list' }), code, 'the Baker\'s tools are not the front\'s to ask for, and no page\'s');
  assert.ok(!existsSync(join(data, 'door.json')) && !existsSync(join(data, 'phones.json'))); console.log('the back: shut without the key, no page, no other call');
  const id = (await ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'Build it', config: { provider: 'toy', cwd: files, title: 'lead' } }, 30000)).agentId as string;
  await until('the owner\'s turn at work', async () => (await seen(id))?.working); await until('its end', async () => (await seen(id))?.attention?.reason === 'finished'); console.log('the owner\'s own turn: working, then done');
  await ask({ type: 'clear_agent_attention', agentId: id }, 15000); await until('looked at', async () => !(await seen(id)).attention);
  for (const [what, text] of [['a helper\'s note', leadText('kid', 'files', 'a note')], ['its own note', askText('files')]] as const) {
    await ask({ type: 'send_agent_message_request', agentId: id, text, messageId: crypto.randomUUID(), activeTurnBehavior: 'queue' }, 60000);
    let worked = 0, ended = 0;
    for (const end = Date.now() + 60000; ended < 15 && Date.now() < end;) { const real = await agentOf(id), a = await seen(id); assert.deepEqual([a.working, a.attention, a.failed], [false, undefined, false], `${what}: told while the engine says ${real.status}`); if (real.status === 'running') worked++; else if (real.requiresAttention) ended++; await nap(300); }
    assert.ok(worked > 5 && ended === 15, `${what}: ${worked} looks at work, ${ended} after it`); console.log(`${what}: not told in ${worked} looks at work and ${ended} after it`);
    await ask({ type: 'clear_agent_attention', agentId: id }, 15000); await nap(3500);
  }
  await ask({ type: 'send_agent_message_request', agentId: id, text: 'And this', messageId: crypto.randomUUID(), activeTurnBehavior: 'queue' }, 60000);
  await until('the owner\'s next turn at work', async () => (await seen(id)).working); await until('its end', async () => (await seen(id)).attention?.reason === 'finished');
  for (const told of [false, true]) {
    await ask({ type: 'send_agent_message_request', agentId: id, text: 'Ask me', messageId: crypto.randomUUID(), activeTurnBehavior: 'queue' }, 60000);
    const card = await until('its question', async () => (await seen(id)).asks[0]?.id) as string, line = async () => (await live('state')).answered.find((a: any) => a.id === card)?.line;
    if (told) await live('answered', { id: card, mine: true });
    await answer(id, card, 'allow'); await until('its end', async () => (await seen(id)).attention?.reason === 'finished');
    if (told) { await nap(4000); assert.equal(await line(), undefined); } else { assert.equal(await until('the line', line), 'Answered by another agent'); await live('answered', { id: card, mine: true }); assert.equal(await line(), undefined); }
  }
  console.log('answered by the owner at another machine: no line, told before or after');
  console.log('ELSEWHERE E2E OK');
} finally {
  desk?.kill(); try { cli('daemon', 'stop', '--home', home); } catch { /* it was not running */ }
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit();
