// Two throwaway engines, each with the Bakery's plugin, and a desk on the first. A lead with no fence starts a helper on the other machine: its commit, which that machine lacks, is brought over, the helper runs there
// behind the fence, its report comes back, it is closed, and what it left running stops while a neighbour goes on. A fenced lead with such a commit sends nothing. With the fence there switched off nothing is made there.
// A home folder, engines and a desk of its own; file:// stands in for the ssh address. Not inside a fence. Each step says how it went, also after one that failed; the end is 1 when one did. Engines on 48471 and 48472, desk on 48473: node desk/e2e/spread.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = { here: 48471, there: 48472 }, DESK = 48473, B = 'http://127.0.0.1:' + DESK;
for (const p of [PORT.here, PORT.there, DESK]) if (await fetch('http://127.0.0.1:' + p).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'spread-e2e-'))), data = join(DIR, 'app', 'desk'), HOME = join(DIR, 'home');
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE|BAKERY)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
Object.assign(process.env, { HOME, PASEO_HOME: join(DIR, 'here'), PASEO_WS: String(PORT.here), DESK_FILES: data, GIT_CONFIG_NOSYSTEM: '1' });
type Side = 'here' | 'there';
const env = (h: Side) => ({ ...process.env, PASEO_HOME: join(DIR, h) }), files = (h: Side, name: string) => join(DIR, h + '-files', name);
const paseo = (h: Side, cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }) || 'null');
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...a], { encoding: 'utf8' }).trim();
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => T | Promise<T>, what: string, s = 40): Promise<NonNullable<T>> {
  for (const end = Date.now() + s * 1000; Date.now() < end; await nap(200)) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v; }
  throw new Error('Timed out waiting for ' + what);
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const commit = (cwd: string) => { git(cwd, 'commit', '-q', '--allow-empty', '-m', 'Only here'); return git(cwd, 'rev-parse', 'HEAD'); };
const has = (cwd: string, id: string) => { try { execFileSync('git', ['-C', cwd, 'cat-file', '-e', id], { stdio: 'ignore' }); return true; } catch { return false; } };
const inThere = (name: string) => ({ refs: git(files('there', name), 'for-each-ref', '--format=%(refname) %(objectname)'), trees: git(files('there', name), 'worktree', 'list', '--porcelain') });
const logOf = (h: Side) => { try { return 'The end of its log:\n' + readFileSync(join(DIR, h, 'daemon.log'), 'utf8').split('\n').filter((l) => !l.includes('"level":30')).slice(-12).map((l) => l.slice(0, 500)).join('\n'); } catch { return 'It has no log'; } };
let failed = 0;
// One step. Gives nothing when it failed; one that needs what an earlier one gave is told so by needs.
async function step<T>(name: string, f: () => Promise<T>, needs: unknown = true): Promise<T | undefined> {
  if (!needs) { failed++; console.log(name + ' NOT RUN: an earlier step failed'); return; }
  const at = Date.now(); try { const v = await f(); console.log(name + ' OK (' + Math.round((Date.now() - at) / 1000) + ' s)'); return v; }
  catch (e) { failed++; console.log(name + ' FAILED: ' + String((e as Error).message).slice(0, 1500)); }
}
// What the trial leaves running on purpose ends with the trial, also when that fails before it knows of it or is killed: once this process is gone, and in any case after 15 minutes. Behind a fence it may not signal this process: that is another error.
const WHILE = `setTimeout(() => process.exit(), 900000); setInterval(() => { try { process.kill(${process.pid}, 0); } catch (e) { if (e.code === 'ESRCH') process.exit(); } }, 1000)`;
let desk: ChildProcess | undefined, neighbour: ChildProcess | undefined, left = 0;
try {
  for (const d of [HOME, data, join(DIR, 'here'), join(DIR, 'there')]) mkdirSync(d, { recursive: true });
  // "call {n, name, args}": it calls that tool and says what came back. "leave": it leaves a process that does not end by itself, and says how it is fenced.
  const toy = join(DIR, 'toy.mjs');
  writeFileSync(toy, `import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const at = new Map(), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
async function call(servers, name, args) {
  const tried = [];
  for (const s of servers) try {   // Paseo's own server is on the engine's port, which a fence shuts: that one fails, and the Bakery's comes by the gate
    if (!s.url) continue;
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...Object.fromEntries((s.headers ?? []).map((h) => [h.name, h.value])) };
    const rpc = async (method, params, id) => { const r = await fetch(s.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(id ? { id } : {}) }) }), sid = r.headers.get('mcp-session-id'); if (sid) headers['mcp-session-id'] = sid;
      const t = await r.text(); if (!id) return null; const line = t.trimStart().startsWith('{') ? t : t.split('\\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).find((l) => l.includes('"id"')); return JSON.parse(line).result; };
    await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'toy', version: '1' } }, 1); await rpc('notifications/initialized', {});
    const tool = (await rpc('tools/list', {}, 2)).tools.find((t) => t.name === name || t.name.endsWith(name)); if (!tool) { tried.push(s.name + ': not there'); continue; }
    return (await rpc('tools/call', { name: tool.name, arguments: args }, 3)).content.map((c) => c.text ?? '').join('');
  } catch (e) { tried.push(s.name + ': ' + (e.cause?.code ?? e.message)); }
  return 'NO TOOL ' + name + ' (' + tried.join(', ') + ')';
}
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId;
  const update = (u) => send({ method: 'session/update', params: { sessionId, update: u } }), say = (text) => update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } });
  let result = { stopReason: 'end_turn' };
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: { mcpCapabilities: { http: true } } };
  else if (m.method === 'session/new') { result = { sessionId: randomUUID(), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Ask' }] }, models: { currentModelId: 'm', availableModels: [{ modelId: 'm', name: 'M' }] } }; at.set(result.sessionId, m.params); }
  else if (m.method === 'session/prompt') {
    const text = m.params.prompt.map((p) => p.text ?? '').join(''), s = at.get(sessionId);
    if (text.startsWith('Save what a later')) { update({ sessionUpdate: 'tool_call', toolCallId: randomUUID(), title: 'mcp__brain__remember', kind: 'other', status: 'completed' }); say('Kept.'); }
    else if (text.startsWith('call ')) { const c = JSON.parse(text.slice(5)); say('SAID' + c.n + ' ' + await call(s.mcpServers, c.name, c.args).catch((e) => 'FAILED ' + e.message) + ' END' + c.n); }
    else if (text.startsWith('leave')) {
      const kid = spawn(process.execPath, ['-e', 'process.on("SIGTERM", () => {}); ' + ${JSON.stringify(WHILE)}], { cwd: s.cwd, detached: true, stdio: 'ignore' }); kid.unref(); writeFileSync(join(s.cwd, 'left.txt'), String(kid.pid));
      say('It runs. fence=' + (process.env.BAKERY_FENCE ?? 'none') + ' cwd=' + s.cwd + ' ');
    } else say('Hello.');
  }
  if (m.id != null) send({ id: m.id, result }); });`);
  const providers = Object.fromEntries(['toy', 'grok-toy'].map((id) => [id, { extends: 'acp', label: id, command: [process.execPath, toy] }]));   // one named as Grok gets the Bakery's tools by the gate, so a fenced lead has them too
  for (const name of ['shop', 'neu']) {
    const d = files('here', name); mkdirSync(d, { recursive: true }); mkdirSync(join(DIR, 'there-files'), { recursive: true });
    git(d, 'init', '-q', '-b', 'main'); writeFileSync(join(d, 'a.txt'), 'hi\n'); git(d, 'add', '.'); git(d, 'commit', '-qm', 'First');
    execFileSync('git', ['clone', '-q', d, files('there', name)]); git(files('there', name), 'remote', 'remove', 'origin');
  }
  const { setup } = await import('../engine/setup.ts');
  const engine = async (h: Side, before: string[]) => {
    writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:' + PORT[h], relay: { enabled: false } }, agents: { providers } }));
    try { execFileSync('paseo', ['daemon', 'start', '--home', join(DIR, h), '--timeout', '90'], { env: env(h), encoding: 'utf8', stdio: 'pipe', timeout: 120000 }); }
    catch (e: any) { throw new Error(`The engine ${h} did not start (${e.status ?? e.code}): ${e.stdout ?? ''}${e.stderr ?? ''}\n${logOf(h)}`); }
    for (const name of before) paseo(h, files(h, name), 'project', 'create', '.');
    if (h === 'there') paseo(h, files(h, 'shop'), 'workspace', 'create', '--isolation', 'local', '--path', files(h, 'shop'));   // where it is asked how busy it is
    await setup({ home: join(DIR, h), desk: { port: DESK, data } });   // what is there before the setup is open, as on a machine that had its projects already
  };
  await engine('here', ['shop']); await engine('there', ['shop', 'neu']);   // not at the same moment: under load one of them did not start
  paseo('here', files('here', 'neu'), 'project', 'create', '.');   // new after it: fenced
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:' + PORT.there, '--label', 'Shed');
  writeFileSync(join(DIR, 'here', 'bakery-fence', 'bring.json'), JSON.stringify({ Shed: 'file://' }));
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DESK_TEST: '1', DESK_RETIRE_EVERY: '1500', PORT: String(DESK) } });
  const state = async (): Promise<any> => (await fetch(B + '/live/state')).json(), find = async (id: string) => (await state()).agents.find((a: any) => a.id === id);
  await until(async () => (await state()).projects.some((p: any) => p.id === 'shop@Shed'), 'the other machine');
  console.log('READY');

  const { ask } = await import('../paseo-link.ts');
  const text = async (id: string, type: string): Promise<string> => (await ask({ type: 'fetch_agent_timeline_request', agentId: id, direction: 'tail', limit: 200, projection: 'projected' }, 15000)).entries.map((e: any) => e.item).filter((i: any) => i.type === type).map((i: any) => String(i.text ?? '')).join('');
  const lead = async (provider: string, name: string): Promise<string> => { const id = (await ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'hello', config: { provider, cwd: files('here', name), title: 'Lead ' + name } }, 30000)).agentId; await until(async () => /Hello/.test(await text(id, 'assistant_message')), 'the lead ' + name); return id; };
  let n = 0;
  const call = async (id: string, name: string, args: object) => {
    const k = ++n; await ask({ type: 'send_agent_message_request', agentId: id, text: 'call ' + JSON.stringify({ n: k, name, args }), messageId: crypto.randomUUID(), activeTurnBehavior: 'queue' }, 60000);
    return (await until(async () => new RegExp(`SAID${k} ([^]*) END${k}`).exec(await text(id, 'assistant_message')), 'the answer of ' + name, 90))[1]!;
  };
  const job = (title: string) => ({ text: 'leave', title, tree: true, machine: 'Shed' });

  const free = await step('LEAD', () => lead('toy', 'shop')), shut = await step('FENCED LEAD', () => lead('grok-toy', 'neu')), shop = files('there', 'shop');
  await step('A FENCED LEAD SENDS NOTHING', async () => {
    const id = commit(files('here', 'neu')), was = inThere('neu'), said = await call(shut!, 'bakery_start', job('Stays'));
    assert.match(said, /runs on this machine: Shed: it could not open commit .*a fenced chat does not send it/); assert.deepEqual(inThere('neu'), was); assert.ok(!has(files('there', 'neu'), id));
  }, shut);
  const id = commit(files('here', 'shop')), main = git(shop, 'rev-parse', 'main');
  const kid = await step('BROUGHT OVER', async () => {
    assert.ok(!has(shop, id)); const said = await call(free!, 'bakery_start', job('Over there')); assert.match(said, /^[0-9a-f-]{36}\nIt runs on Shed, in a work tree of its own at commit/);
    assert.equal(git(shop, 'rev-parse', 'refs/bakery/' + id), id); assert.equal(git(shop, 'rev-parse', 'main'), main, 'no branch there moved');
    return said.split('\n')[0]!;
  }, free);
  const tree = await step('REPORT, AND IT RAN FENCED', async () => {
    const report = await until(async () => /From Over there [^]*It has not said it is done\.[^]*cwd=(\S+)/.exec(await text(free!, 'user_message')), 'the report'), tree = report[1]!;
    left = Number(readFileSync(join(tree, 'left.txt'), 'utf8')); assert.ok(alive(left), 'its process runs'); assert.match(report[0], /fence=fenced/);
    assert.equal(git(tree, 'rev-parse', 'HEAD'), id); assert.ok(git(shop, 'worktree', 'list').includes(tree), 'a work tree of the other machine');
    return tree;
  }, kid);
  if (tree) neighbour = spawn(process.execPath, ['-e', WHILE], { cwd: tree, stdio: 'ignore' });   // in the same folder, and not the helper's
  const closed = await step('CLOSED', async () => {
    assert.match(await call(free!, 'bakery_close', { id: kid }), /archive.*work tree on Shed with it/s); await until(async () => !(await find(kid!)), 'the helper to go to the archive', 60); return true;
  }, kid);
  await step('WHAT IT LEFT STOPS, ITS NEIGHBOUR GOES ON', async () => { await until(() => !alive(left), 'what it left to stop', 20); assert.ok(alive(neighbour!.pid!) && neighbour!.exitCode === null, 'the neighbour goes on'); }, closed && tree);
  await step('NO FENCE THERE, NOTHING IS MADE', async () => {   // the last: it switches the fence there off
    execFileSync('paseo', ['plugin', 'disable', 'bakery-fence'], { env: env('there'), stdio: 'ignore', timeout: 60000 });
    const id = commit(files('here', 'shop')), was = inThere('shop'), said = await call(free!, 'bakery_start', { ...job('Stays too'), text: 'hello' });
    assert.match(said, /runs on this machine: the fence on Shed does not answer/); assert.deepEqual(inThere('shop'), was); assert.ok(!has(shop, id));
  }, free);
  if (failed) for (const h of ['here', 'there'] as const) console.log(h + '. ' + logOf(h));
  console.log(failed ? failed + ' STEPS NOT OK' : 'SPREAD E2E OK');
} finally {
  desk?.kill(); neighbour?.kill(); if (left && alive(left)) process.kill(left, 'SIGKILL');
  for (const h of ['here', 'there'] as const) try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it did not run */ }
  await nap(300); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(failed ? 1 : 0);
