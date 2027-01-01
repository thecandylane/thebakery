// node --test desk/engine/cut.check.ts: the engine's own tools never reach a fenced Claude or Oh My Pi, whatever it says; all else goes through as it was, both ways, also in pieces and with no line end.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { CUT } from './server/cut.ts';

// The program: says each line it is given back as {"got":…}, and first what it is told to say
const TOY = `const say = JSON.parse(process.argv[1]); for (const m of say) process.stdout.write(typeof m === 'string' ? m : JSON.stringify(m) + '\\n');
let b = ''; process.stdin.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\\n')) >= 0) { process.stdout.write(JSON.stringify({ got: b.slice(0, i) }) + '\\n'); b = b.slice(i + 1); } }); process.stdin.on('end', () => process.exit(7));`;
const run = (kind: string, say: unknown[], give: (string | object)[]) => new Promise<{ up: any[]; down: any[]; code: number | null }>((done) => {
  const p = spawn(process.execPath, ['-e', CUT, '--', kind, process.execPath, '-e', TOY, '--', JSON.stringify(say)], { stdio: ['pipe', 'pipe', 'inherit'] }); let out = '';
  p.stdout.on('data', (d) => { out += d; }); p.on('close', (code) => { const l = out.split('\n').filter(Boolean).map((x) => { try { return JSON.parse(x); } catch { return x; } }); done({ up: l.filter((x) => !x.got), down: l.filter((x) => x.got).map((x) => { try { return JSON.parse(x.got); } catch { return x.got; } }), code }); });
  (async () => { await new Promise((r) => setTimeout(r, 300)); for (const g of give) { const t = (typeof g === 'string' ? g : JSON.stringify(g)) + '\n', half = t.length >> 1; p.stdin.write(t.slice(0, half)); await new Promise((r) => setTimeout(r, 5)); p.stdin.write(t.slice(half)); } p.stdin.end(); })();
});
const mcp = (id: string, method: string, params?: object, server = 'paseo') => ({ type: 'control_request', request_id: id, request: { subtype: 'mcp_message', server_name: server, message: { jsonrpc: '2.0', id: 1, method, ...(params ? { params } : {}) } } });

test('Claude: no engine tool is offered or run, its own words pass', async () => {
  const list = mcp('l', 'tools/list'), call = mcp('c', 'tools/call', { name: 'create_terminal', arguments: { cwd: '/' } }), mine = mcp('b', 'tools/call', { name: 'bakery_look' }), word = { type: 'assistant', message: { content: 'é create_terminal ☕' } };
  const tools = (...n: string[]) => n.map((name) => ({ name, inputSchema: {} }));
  const r = await run('claude', [word, list, call, mine, mcp('o', 'tools/call', { name: 'kill_agent' }, 'other'), mcp('r', 'resources/read'), mcp('i', 'initialize'), 'no json\n'], [
    { type: 'control_response', response: { subtype: 'success', request_id: 'l', response: { mcp_response: { jsonrpc: '2.0', id: 1, result: { tools: tools('create_terminal', 'bakery_look', 'list_agents') } } } } },
    { type: 'control_request', request_id: 'x', request: { subtype: 'initialize', sdkMcpServers: ['paseo'], sdkMcpManifests: { paseo: { tools: tools('create_agent', 'bakery_ask') } } } }, '{"type":"user","message":"hello  there"}']);
  assert.deepEqual(r.up, [word, list, mine, mcp('i', 'initialize'), 'no json']); assert.equal(r.code, 7);
  const said = r.down.filter((m) => m.response && ['c', 'o', 'r'].includes(m.response.request_id)); assert.deepEqual(said.map((m) => m.response.request_id).sort(), ['c', 'o', 'r']);
  assert.equal(said.find((m) => m.response.request_id === 'c').response.response.mcp_response.result.isError, true);
  assert.deepEqual(r.down.find((m) => m.response?.request_id === 'l').response.response.mcp_response.result.tools.map((t: any) => t.name), ['bakery_look']);
  assert.deepEqual(r.down.find((m) => m.request?.subtype === 'initialize').request.sdkMcpManifests.paseo.tools.map((t: any) => t.name), ['bakery_ask']);
  assert.ok(r.down.some((m) => m.type === 'user' && m.message === 'hello  there'));
});

test('Oh My Pi: the same', async () => {
  const mine = { type: 'host_tool_call', id: '2', toolCallId: 'b', toolName: 'bakery_show', arguments: {} };
  const r = await run('omp', [{ type: 'host_tool_call', id: '1', toolCallId: 'a', toolName: 'send_terminal_keys', arguments: {} }, mine, { type: 'message_update', text: 'x' }], [{ type: 'set_host_tools', id: 'q', tools: [{ name: 'create_agent' }, { name: 'bakery_show' }] }, { type: 'prompt', message: 'hi' }]);
  assert.deepEqual(r.up, [mine, { type: 'message_update', text: 'x' }]);
  assert.deepEqual(r.down.map((m) => [m.type, m.id, m.isError, m.tools?.map((t: any) => t.name)]), [['host_tool_result', '1', true, undefined], ['set_host_tools', 'q', undefined, ['bakery_show']], ['prompt', undefined, undefined, undefined]]);
});
