// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/close.e2e.ts
// A throwaway engine with the Bakery's plugin, a desk of its own and a toy program that calls the Bakery tools as a real one does: a lead starts helpers, tells one more thing, closes them.
// Closed, saved, archived, with archiving on (2 hours, so only the closing makes it due) and off. A helper nobody closed stays, and no folder, work tree or branch is touched but the work tree that bakery_start made for it.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';
import { readBook, writeBook } from '../engine/server/fence.ts';

const ENGINE = 48341, PORT = 48342, B = 'http://127.0.0.1:' + PORT;
for (const p of [ENGINE, PORT]) if (await fetch('http://127.0.0.1:' + p).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
// The desk's data one folder deeper: a fence shuts the folder around it too, and the toy lies in root. A home of its own: a fenced helper's temp folder is made there.
const root = realpathSync(mkdtempSync(join(tmpdir(), 'close-'))), home = join(root, 'engine'), data = join(root, 'app', 'desk'), shop = join(root, 'files', 'shop');
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
Object.assign(process.env, { HOME: join(root, 'home'), PASEO_HOME: home, PASEO_WS: String(ENGINE), DESK_FILES: data, GIT_CONFIG_NOSYSTEM: '1' });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string, s = 40): Promise<NonNullable<T>> {
  for (const end = Date.now() + s * 1000; Date.now() < end; await nap(200)) { const v = await f().catch(() => null); if (v) return v; }
  throw new Error('Timed out waiting for ' + what);
}
const paseo = (...a: string[]) => execFileSync('paseo', a, { cwd: root, timeout: 100000, encoding: 'utf8' });
const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...a], { encoding: 'utf8' });
let desk: ReturnType<typeof spawn> | undefined;
try {
  for (const d of [process.env.HOME!, home, data, shop]) mkdirSync(d, { recursive: true });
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
  else if (m.method === 'session/new') { result = { sessionId: randomUUID(), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Ask' }] }, models: { currentModelId: 'm', availableModels: [{ modelId: 'm', name: 'M' }] } }; at.set(result.sessionId, m.params); }
  else if (m.method === 'session/prompt') {
    const text = m.params.prompt.map((p) => p.text ?? '').join(''), s = at.get(sessionId);
    if (text.startsWith('Save what a later')) { update({ sessionUpdate: 'tool_call', toolCallId: randomUUID(), title: 'mcp__brain__remember', kind: 'other', status: 'completed' }); say('Kept.'); }
    else if (text.startsWith('call ')) { const c = JSON.parse(text.slice(5).split('\\n\\n')[0]); say('SAID ' + c.n + ' ' + await call(s.mcpServers, c.name, c.args).catch((e) => 'FAILED ' + e.message) + ' END' + c.n); }
    else { if (text.includes('work')) writeFileSync(join(s.cwd, 'work.txt'), 'not committed\\n'); if (text.includes('slow')) await nap(4000); say('Done.'); }
  }
  if (m.id != null) send({ id: m.id, result }); });`);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:' + ENGINE, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, toy] } } } }));
  paseo('daemon', 'start', '--home', home, '--timeout', '90');
  const { ask, addFolder, addTree } = await import('../paseo-link.ts');
  await addFolder(shop, '');
  await setup({ home, desk: { port: PORT, data } });   // what is there before the setup is an open space: a fence cannot start inside another one
  const ref = join(root, 'ref'), page = join(root, 'page'); writeFileSync(ref, `#!/bin/sh\n{ echo "$@"; cat; } > '${page}.new' && mv '${page}.new' '${page}'\n`); chmodSync(ref, 0o755);   // a toy of the brain's program
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DESK_TEST: '1', DESK_RETIRE_EVERY: '1500', DESK_REF: ref, DESK_NOW: '2000', PORT: String(PORT) } });
  await until(async () => (await fetch(B)).ok, 'the desk');
  const set = async (when: string) => assert.equal((await fetch(B + '/live/retire', { method: 'POST', headers: { Origin: B, 'Content-Type': 'application/json' }, body: JSON.stringify({ when }) })).status, 200);
  const state = async (): Promise<any> => (await fetch(B + '/live/state')).json(), at = async (id: string) => (await state()).agents.find((a: any) => a.id === id);
  const said = async (id: string): Promise<any[]> => (await ask({ type: 'fetch_agent_timeline_request', agentId: id, direction: 'tail', limit: 200, projection: 'projected' }, 15000)).entries.map((e: any) => e.item);
  const text = async (id: string, type: string) => (await said(id)).filter((i) => i.type === type).map((i) => String(i.text ?? '')).join('');
  const send = (id: string, words: string) => ask({ type: 'send_agent_message_request', agentId: id, text: words, messageId: crypto.randomUUID(), activeTurnBehavior: 'queue' }, 60000);
  const idle = (id: string) => until(async () => { const a = await at(id); return a && !a.working; }, 'a chat to end its turn');

  const lead = (await ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'hello', config: { provider: 'toy', cwd: shop, title: 'Lead' } }, 30000)).agentId as string;
  await idle(lead);
  let n = 0;
  const tool = async (name: string, args: object): Promise<string> => {
    const k = ++n; await send(lead, 'call ' + JSON.stringify({ n: k, name, args }));
    return until(async () => new RegExp('SAID ' + k + ' ([^]*?) END' + k).exec(await text(lead, 'assistant_message'))?.[1], name);
  };
  const helper = async (title: string, words: string, more = {}) => { const got = (await tool('bakery_start', { text: words, title, program: 'toy/m', machine: 'here', ...more })).split('\n')[0]!; assert.match(got, /^[\w-]{8,}$/, got); return (await until(async () => (await state()).agents.find((a: any) => a.title === title && a.lead === lead), title + ' (' + got + ')')).id as string; };

  await set('off');
  // the engine makes the work tree; it is marked open before a chat starts in it, so this also runs from inside a fence
  const tree = realpathSync(await addTree(shop, 'side', 'main', '')), b = readBook(home)!; writeBook(home, { ...b, spaces: { ...b.spaces, [tree]: { level: 'open' } } });
  const stays = await helper('Stays', 'hello');
  const kid = (await ask({ type: 'create_agent_request', labels: { 'paseo.parent-agent-id': lead }, initialPrompt: 'work slow', config: { provider: 'toy', cwd: tree, title: 'Tree' } }, 30000)).agentId as string;
  assert.match(await tool('bakery_tell', { id: kid, text: 'one more thing' }), /^It waits until that chat is free\.\nChat: Tree$/);
  assert.match(await tool('bakery_close', { id: kid }), /still at work/);
  await until(async () => (await text(kid, 'user_message')).includes('another chat, not the owner:\none more thing'), 'the held message');
  await idle(kid); await idle(stays);
  assert.equal((await said(kid)).filter((i) => i.type === 'user_message' && /one more thing/.test(i.text)).length, 1, 'it went out once');
  console.log('TOLD OK');

  assert.notEqual(tree, shop); assert.equal((await at(kid)).cwd, tree);
  const folders = () => [shop, tree].map((d) => [git(d, 'status', '--porcelain'), git(d, 'rev-parse', 'HEAD'), git(d, 'branch', '--list'), git(d, 'worktree', 'list')].join('|')).join('\n') + readFileSync(join(tree, 'work.txt'), 'utf8') + readFileSync(join(shop, 'a.txt'), 'utf8');
  const before = folders();
  const gone = (id: string) => until(async () => !(await at(id)), 'the archive');
  assert.match(await tool('bakery_close', { id: kid }), /^It goes to the archive once its notes are saved\. 1 file not committed\.\nChat: Tree$/);
  await gone(kid);
  assert.match(await text(kid, 'user_message'), /Save what a later session/, 'its notes were asked for first');
  assert.equal(folders(), before, 'nothing in the folders is touched');
  assert.ok(await at(stays), 'nobody closed that one'); assert.ok(await at(lead));
  assert.deepEqual(JSON.parse(readFileSync(join(data, 'retire-book.json'), 'utf8')), {});
  console.log('OFF OK: closed, saved, archived');

  // Someone else's words take the mark away. A page has it open meanwhile, so the desk leaves it alone.
  const open = setInterval(() => void fetch(B + '/live/state', { headers: { 'x-open': stays } }).catch(() => {}), 500);
  await nap(700); await tool('bakery_close', { id: stays }); await until(async () => (await at(stays)).closed, 'the mark on the desk\'s list');
  await send(stays, 'wait, do this too'); await until(async () => !(await at(stays)).closed, 'the mark to go'); clearInterval(open);
  console.log('SPOKEN OK');

  await set('2h');
  const next = await helper('Next', 'work'); await idle(next); const was = folders();
  await nap(4000); assert.ok(await at(next), 'two hours are not over');
  await tool('bakery_close', { id: next }); await gone(next);
  assert.match(await text(next, 'user_message'), /Save what a later session/); assert.equal(folders(), was); assert.ok(await at(stays));
  console.log('ON OK');

  // It says itself that it is done: its lead hears that and not that a turn ended, and it goes. It works in the lead's folder, which stays.
  const ends = await helper('Ends', 'call ' + JSON.stringify({ n: 900, name: 'bakery_done', args: { text: 'All of it is built' } })); await gone(ends);
  const heard = await until(async () => /From Ends [^]*?All of it is built[^]*/.exec(await text(lead, 'user_message'))?.[0], 'its report'); assert.match(heard, /:\nDone\.\nAll of it is built/); assert.equal(folders(), was);
  console.log('DONE OK');
  // Work trees made for a helper, marked open before it starts like the one above: Paseo itself takes the clean one away, and not the one with a file that came after the helper said it is done.
  for (const late of [false, true]) {
    const made = (await ask({ type: 'create_paseo_worktree_request', cwd: shop, worktreeSlug: late ? 'late' : 'neat', action: 'branch-off', refName: 'main' }, 120000)).workspace, at0 = realpathSync(made.workspaceDirectory), books = readBook(home)!, branch = git(at0, 'branch', '--show-current').trim();
    writeBook(home, { ...books, spaces: { ...books.spaces, [at0]: { level: 'open' } } });
    if (late) { mkdirSync(join(at0, 'node_modules')); writeFileSync(join(at0, 'node_modules', 'x'), ''); writeFileSync(join(at0, '.gitignore'), 'node_modules\n'); git(at0, 'add', '.'); git(at0, 'commit', '-qm', 'Its work'); }
    const id = (await ask({ type: 'create_agent_request', labels: { 'paseo.parent-agent-id': lead }, metadata: { 'bakery.helper': lead, 'bakery.tree': { id: made.id, path: at0 } }, workspaceId: made.id, initialPrompt: 'call ' + JSON.stringify({ n: 901, name: 'bakery_done', args: { text: late ? 'Late one' : 'Neat one' } }), config: { provider: 'toy', cwd: at0, title: late ? 'Late' : 'Neat' } }, 30000)).agentId as string;
    const its = await until(async () => new RegExp((late ? 'Late' : 'Neat') + ' one\\n(.*)').exec(await text(lead, 'user_message'))?.[1], 'its report'); assert.match(its, /Its work tree goes once its notes are saved; branch \S+ stays\./);
    if (late) writeFileSync(join(at0, 'late.txt'), 'x'); await gone(id);
    if (late) { await until(async () => /Its work tree stays: 1 file is not committed \(late\.txt\)/.test(await text(lead, 'user_message')), 'word that it stays'); assert.ok(existsSync(join(at0, 'late.txt'))); }
    else { await until(async () => !existsSync(at0), 'the work tree to go'); assert.doesNotMatch(git(shop, 'worktree', 'list'), /neat/); }
    assert.match(git(shop, 'branch', '--list', branch), /\S/, 'its branch stays');
  }
  assert.equal(readFileSync(join(shop, 'a.txt'), 'utf8'), 'hi\n'); console.log('TREE OK: the clean one went, the other stayed, both branches are there');
  // Nobody wrote it: the engine kept its book, the desk made the page and gave it to the brain, and the lead sees the same.
  const now = await until(async () => { const t = readFileSync(page, 'utf8'); return /late\.txt/.test(t) ? t : null; }, 'the page in the brain'), seen = await tool('bakery_look', {});
  assert.match(now, /^brain note --project shop --slug now /); for (const t of [now, seen]) for (const line of [/ Neat · done: “Neat one”/, / Late · done: “Late one” · its work tree stays: 1 file is not committed \(late\.txt\)/, / Next · closed by its lead/, / the engine started/]) assert.match(t, line);
  assert.equal(statSync(join(home, 'bakery-fence', 'book.jsonl')).mode & 0o777, 0o600); console.log('PAGE OK');
  // With a work tree of its own, which is a new space and so a fenced one: that starts only outside a fence.
  if (!process.env.BAKERY_FENCE) for (const dirty of [false, true]) {
    const id = await helper(dirty ? 'Dirty' : 'Clean', dirty ? 'work' : 'hello', { tree: true }); await until(async () => /Done\./.test(await text(id, 'assistant_message')), 'its answer'); await idle(id);
    const its = (await at(id)).cwd as string, branch = git(its, 'branch', '--show-current').trim();
    assert.notEqual(its, shop); assert.match(await tool('bakery_close', { id }), dirty ? /Its work tree stays: 1 file is not committed \(work\.txt\)/ : /Its work tree goes once its notes are saved; branch /);
    await gone(id); if (dirty) { await nap(8000); assert.ok(existsSync(join(its, 'work.txt'))); } else await until(async () => !existsSync(its), 'the work tree to go');
    assert.match(git(shop, 'branch', '--list', branch), /\S/, 'its branch stays');
    console.log(dirty ? 'DIRTY TREE STAYS OK' : 'TREE GOES OK');
  }
  console.log('CLOSE E2E OK');
} finally {
  desk?.kill();
  try { paseo('daemon', 'stop', '--home', home); } catch { /* already down */ }
  rmSync(root, { recursive: true, force: true });
}
process.exit(0);
