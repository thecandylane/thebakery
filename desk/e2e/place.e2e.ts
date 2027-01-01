// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/place.e2e.ts
// A throwaway engine with the Bakery's plugin and a desk of its own: which ways of opening a space make a project (engine/server/place.ts). What an agent can do makes none; what the owner does with New makes one.
// The ways Paseo does not ask a plugin about are tried too and only told, as OPEN: a line that says 0 there one day means Paseo asks now.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';
import { NO_PROJECT } from '../engine/server/place.ts';

const ENGINE = 48951, PORT = 48952, B = 'http://127.0.0.1:' + PORT;
for (const p of [ENGINE, PORT]) if (await fetch('http://127.0.0.1:' + p).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
const root = realpathSync(mkdtempSync(join(tmpdir(), 'place-'))), home = join(root, 'engine'), data = join(root, 'desk'), at = (n: string) => join(root, 'files', n);
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
Object.assign(process.env, { PASEO_HOME: home, PASEO_WS: String(ENGINE), DESK_FILES: data, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string, s = 40): Promise<NonNullable<T>> {
  for (const end = Date.now() + s * 1000; Date.now() < end; await nap(200)) { const v = await f().catch(() => null); if (v) return v; }
  throw new Error('Timed out waiting for ' + what);
}
const paseo = (...a: string[]) => execFileSync('paseo', a, { cwd: root, timeout: 100000, encoding: 'utf8' });
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
let desk: ReturnType<typeof spawn> | undefined;
try {
  for (const d of [home, data, at('shop/till'), at('plain')]) mkdirSync(d, { recursive: true });
  const repo = (n: string) => { mkdirSync(at(n), { recursive: true }); git(at(n), 'init', '-q', '-b', 'main'); git(at(n), 'commit', '-q', '--allow-empty', '-m', 'First'); return at(n); };
  const shop = repo('shop'); git(shop, 'remote', 'add', 'origin', 'https://example.invalid/me/shop.git');
  const tree = (n: string) => { git(shop, 'worktree', 'add', '-q', at(n)); return at(n); }, clone = (n: string) => { execFileSync('git', ['clone', '-q', shop, at(n)], { stdio: 'ignore' }); git(at(n), 'remote', 'set-url', 'origin', 'git@example.invalid:me/shop.git'); return at(n); };
  // "call {name, args}": it calls that tool of Paseo's or the Bakery's and says what came back
  const toy = join(root, 'toy.mjs');
  writeFileSync(toy, `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
const at = new Map(), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
async function call(servers, name, args) {
  const seen = [];
  for (const s of servers) {
    if (!s.url) continue;
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...Object.fromEntries((s.headers ?? []).map((h) => [h.name, h.value])) };
    const rpc = async (method, params, id) => { const r = await fetch(s.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(id ? { id } : {}) }) }), sid = r.headers.get('mcp-session-id'); if (sid) headers['mcp-session-id'] = sid;
      const t = await r.text(); if (!id) return null; const line = t.trimStart().startsWith('{') ? t : t.split('\\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).find((l) => l.includes('"id"')); return JSON.parse(line).result; };
    await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'toy', version: '1' } }, 1); await rpc('notifications/initialized', {});
    const tools = (await rpc('tools/list', {}, 2)).tools; seen.push(...tools.map((t) => t.name)); const tool = tools.find((t) => t.name === name); if (!tool) continue;
    return JSON.stringify(await rpc('tools/call', { name: tool.name, arguments: args }, 3));
  }
  return 'NO TOOL ' + name + ' in ' + seen.join();
}
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId;
  const say = (text) => send({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } });
  let result = { stopReason: 'end_turn' };
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: { mcpCapabilities: { http: true } } };
  else if (m.method === 'session/new') { result = { sessionId: randomUUID(), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Ask' }] }, models: { currentModelId: 'm', availableModels: [{ modelId: 'm', name: 'M' }] } }; at.set(result.sessionId, m.params); }
  else if (m.method === 'session/prompt') { const text = m.params.prompt.map((p) => p.text ?? '').join(''); if (text.startsWith('call ')) { const c = JSON.parse(text.slice(5)); say('SAID ' + c.n + ' ' + await call(at.get(sessionId).mcpServers, c.name, c.args).catch((e) => 'FAILED ' + e.message) + ' END' + c.n); } else say('Done.'); }
  if (m.id != null) send({ id: m.id, result }); });`);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:' + ENGINE, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, toy] } } } }));
  paseo('daemon', 'start', '--home', home, '--timeout', '90');
  const { ask, addFolder, projectsOf, workspaceAt } = await import('../paseo-link.ts');
  await addFolder(shop, ''); await addFolder(at('plain'), '');
  // what is there before the setup is an open space: a fence cannot start inside another one
  const trees = Object.fromEntries(['cli', 'cli2', 'run', 'desk', 'wrong', 'mcp', 'old', 'plan'].map((n) => [n, tree('shop-' + n)])), twin = clone('twin'), stray = repo('stray');
  await setup({ home, desk: { port: PORT, data } });
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DESK_TEST: '1', PORT: String(PORT) } });
  await until(async () => (await fetch(B)).ok, 'the desk');

  const projects = async () => (await projectsOf()).map((p) => p.path).sort(), idOf = async (path: string) => (await projectsOf()).find((p) => p.path === path)!.id;
  const spaces = async (): Promise<any[]> => (await ask({ type: 'fetch_workspaces_request', page: { limit: 200 } }, 15000)).entries, whose = async (dir: string) => (await spaces()).filter((w) => w.workspaceDirectory === dir).map((w) => w.projectId);
  const shopId = await idOf(shop), otherId = await idOf(at('plain')); let known = await projects();
  const none = async (what: string) => { assert.deepEqual(await projects(), known, what + ' made a project'); console.log('OK', what); };
  // the command line, as an agent runs it: what it printed, also when it failed
  const cli = (cwd: string, ...a: string[]) => { const r = spawnSync('paseo', a, { cwd, timeout: 100000, encoding: 'utf8' }); return { ok: r.status === 0, text: (r.stdout + r.stderr).trim() }; };
  const says = (r: { ok: boolean; text: string }) => { assert.equal(r.ok, false, r.text); assert.ok(r.text.includes(NO_PROJECT), r.text); return r.text; };

  // a, b: the project's own folder, one in it, a work tree, a second clone
  for (const [what, dir] of [['own folder', shop], ['folder in it', at('shop/till')], ['work tree', trees.cli!], ['second clone', twin]] as const) {
    const r = cli(root, 'workspace', 'create', '--isolation', 'local', '--path', dir); assert.ok(r.ok, r.text); assert.ok((await whose(dir)).every((p) => p === shopId), what); await none('workspace create: ' + what);
  }
  assert.ok(cli(root, 'workspace', 'create', '--isolation', 'local', '--path', trees.wrong!, '--project', otherId).ok); assert.deepEqual(await whose(trees.wrong!), [shopId]); await none('workspace create: a work tree under the wrong project');
  assert.ok(cli(root, 'workspace', 'create', '--isolation', 'worktree', '--path', trees.cli2!, '--new-branch', 'side').ok); await none('workspace create: a new work tree');
  for (const flags of [['--new-workspace', 'local'], []]) { const r = cli(root, 'run', '-d', ...flags, '--cwd', trees.run!, '--provider', 'toy', 'hello'); assert.ok(r.ok, r.text); assert.ok((await whose(trees.run!)).every((p) => p === shopId)); await none('run ' + (flags.join(' ') || 'with no flags') + ': a work tree'); }
  // c
  console.log('REFUSED', says(cli(root, 'workspace', 'create', '--isolation', 'local', '--path', stray))); says(cli(root, 'workspace', 'create', '--isolation', 'local', '--path', stray, '--project', shopId)); says(cli(root, 'workspace', 'create', '--isolation', 'worktree', '--path', stray));
  console.log('REFUSED', says(cli(root, 'run', '-d', '--new-workspace', 'local', '--cwd', stray, '--provider', 'toy', 'hello'))); says(cli(stray, 'run', '-d', '--provider', 'toy', 'hello')); await none('a folder of no project');
  // a mark a caller sends is worth nothing
  const marked = await ask({ type: 'workspace.create.request', source: { kind: 'directory', path: stray }, metadata: { 'bakery.new': true, owner: true } }, 30000).then(() => 'made', (e) => e.message); assert.ok(marked.includes(NO_PROJECT), marked); await none('metadata is no pass');

  // e: no project at all; the desk's own way for a work tree (workflows, terminals, services); bakery_start with and without a tree
  assert.ok(cli(root, 'workspace', 'create').ok); await none('a space with no project');
  await workspaceAt(trees.desk!, shopId, ''); await workspaceAt(trees.desk!, shopId, ''); assert.deepEqual(await whose(trees.desk!), [shopId]); await none("the desk's space on a work tree, once");
  const lead = (await ask({ type: 'create_agent_request', labels: {}, workspaceId: await workspaceAt(shop, shopId, ''), initialPrompt: 'hello', config: { provider: 'toy', cwd: shop, title: 'Lead' } }, 30000)).agentId as string;
  let n = 0;
  const call = async (name: string, args: object): Promise<string> => {
    const k = ++n; await ask({ type: 'send_agent_message_request', agentId: lead, text: 'call ' + JSON.stringify({ n: k, name, args }), messageId: crypto.randomUUID(), activeTurnBehavior: 'queue' }, 60000);
    return until(async () => { const l = (await ask({ type: 'fetch_agent_timeline_request', agentId: lead, direction: 'tail', limit: 200, projection: 'projected' }, 15000)).entries; return new RegExp(`SAID ${k} ([^]*) END${k}`).exec(l.filter((e: any) => e.item.type === 'assistant_message').map((e: any) => e.item.text).join(''))?.[1]; }, name, 60);
  };
  const agents = async (): Promise<any[]> => (await ask({ type: 'fetch_agents_request', page: { limit: 200 } }, 15000)).entries.map((e: any) => e.agent);
  { const was = (await agents()).length, said = await call('bakery_start', { text: 'hello' }); assert.equal((await agents()).length, was + 1, said); await none('bakery_start'); }
  // run from inside a fence, the helper of the new work tree cannot get one of its own and does not start; its space is there all the same
  { const was = new Set((await spaces()).map((w) => w.id)), said = await call('bakery_start', { text: 'hello', tree: true }), made = (await spaces()).filter((w) => !was.has(w.id)); assert.deepEqual(made.map((w) => w.projectId), [shopId], said); await none('bakery_start with a tree' + (said.includes('isError') ? ', its space; the helper did not start: ' + said.slice(0, 200) : '')); }

  // Paseo's own tool for spaces is off; the one for agents stays, in the space of its caller
  { const said = await call('create_workspace', { isolation: 'local', path: trees.mcp }); assert.match(said, /^NO TOOL create_workspace in .*create_agent/); await none("Paseo's own tool create_workspace is off"); }
  { const said = await call('create_agent', { provider: 'toy/m', title: 'Kid', initialPrompt: 'hello', subscribe: false }); assert.ok(!said.includes('isError'), said); await none("Paseo's own tool create_agent, in the space of its caller"); }

  // d: New on the desk (a folder, a new one) and Make project
  const post = async (act: string, b: object) => { const r = await fetch(B + '/live/' + act, { method: 'POST', headers: { Origin: B, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), j: any = await r.json(); assert.ok(j.ok, act + ' ' + JSON.stringify(j)); return j.data; };
  const mine = repo('mine'); await post('addproject', { path: mine }); await post('newproject', { into: at(''), name: 'fresh' });
  assert.deepEqual((await projects()).filter((p) => !known.includes(p)), [at('fresh'), mine]); known = await projects(); console.log('OK New: a folder, a new one');
  const row = await until(async () => (await (await fetch(B + '/live/state')).json() as any).projects.find((p: any) => p.path === at('plain')), 'the project in the sidebar');
  for (const make of [false, true]) await post('sidebar', { id: row.id, path: row.path, machine: row.machine, make }); await none('Make project');
  assert.ok(cli(root, 'workspace', 'create', '--isolation', 'local', '--path', at('fresh')).ok); await none('a space in the project New made');
  // the Baker's folder
  mkdirSync(join(data, 'Baker'), { recursive: true }); assert.ok(cli(root, 'workspace', 'create', '--isolation', 'local', '--path', join(data, 'Baker')).ok); known = await projects(); console.log("OK the Baker's folder");

  // what Paseo asks no plugin about
  const open = async (what: string, f: () => Promise<unknown>) => { const was = await projects(), said = await f().catch((e) => 'refused: ' + e.message); await nap(500); console.log('OPEN', what + ':', (await projects()).length - was.length, 'new', typeof said === 'string' ? said.slice(0, 220) : ''); };
  await open("Paseo's own tool create_agent, with a cwd (an old form it no longer lists)", () => call('create_agent', { relationship: { kind: 'detached' }, workspace: { kind: 'create', source: { kind: 'directory', path: trees.old } }, provider: 'toy/m', title: 'x', initialPrompt: 'hello' }));
  await open('a chat started by the raw request with no space', () => ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'hello', config: { provider: 'toy', cwd: trees.plan } }, 30000));
  await open('open_project', () => ask({ type: 'open_project_request', cwd: repo('opened') }, 30000));
  await open('paseo project create', async () => cli(root, 'project', 'create', repo('made')).text);
  console.log('PLACE OK');
} finally {
  if (desk && desk.exitCode === null) { desk.kill('SIGTERM'); await Promise.race([new Promise((r) => desk!.once('exit', r)), nap(4000)]); }
  try { paseo('daemon', 'stop', '--home', home); } catch (e) { console.error((e as Error).message); }
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit();
