// Go on at <machine>, with two throwaway engines that each have the Bakery's plugin, and a desk on the first. A chat with unfinished work goes on at the other machine by the page's own call: its work is there as one commit
// under refs/bakery, the new chat runs in a work tree behind the fence, the folder here is as it was, and the old chat is marked only after the new one answered. A project that is off, one that is not there, a program that fails there and a fence that is off there change nothing.
// A home folder, engines and a desk of its own; file:// stands in for the ssh address. Not inside a fence. Engines on 48481 and 48482, desk on 48483: node desk/e2e/move.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = { here: 48481, there: 48482 }, DESK = 48483, B = 'http://127.0.0.1:' + DESK;
for (const p of [PORT.here, PORT.there, DESK]) if (await fetch('http://127.0.0.1:' + p).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'move-e2e-'))), data = join(DIR, 'app', 'desk'), HOME = join(DIR, 'home');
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
const inThere = (name: string) => ({ refs: git(files('there', name), 'for-each-ref', '--format=%(refname) %(objectname)'), trees: git(files('there', name), 'worktree', 'list', '--porcelain') });
const logOf = (h: Side) => { try { return 'The end of its log:\n' + readFileSync(join(DIR, h, 'daemon.log'), 'utf8').split('\n').filter((l) => !l.includes('"level":30')).slice(-12).map((l) => l.slice(0, 500)).join('\n'); } catch { return 'It has no log'; } };
let failed = 0;
// One step. Gives nothing when it failed; one that needs what an earlier one gave is told so by needs.
async function step<T>(name: string, f: () => Promise<T>, needs: unknown = true): Promise<T | undefined> {
  if (!needs) { failed++; console.log(name + ' NOT RUN: an earlier step failed'); return; }
  const at = Date.now(); try { const v = await f(); console.log(name + ' OK (' + Math.round((Date.now() - at) / 1000) + ' s)'); return v; }
  catch (e) { failed++; console.log(name + ' FAILED: ' + String((e as Error).message).slice(0, 1500)); }
}
let desk: ChildProcess | undefined;
try {
  for (const d of [HOME, data, join(DIR, 'here'), join(DIR, 'there')]) mkdirSync(d, { recursive: true });
  // It writes the handover it is asked for, says how it is fenced, and "sour" fails its turns on the other machine, as a program that is not signed in there.
  const toy = join(DIR, 'toy.mjs');
  writeFileSync(toy, `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
const at = new Map(), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId;
  const say = (text) => send({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } });
  let result = { stopReason: 'end_turn' };
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: {} };
  else if (m.method === 'session/new') { result = { sessionId: randomUUID(), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Ask' }] }, models: { currentModelId: 'm', availableModels: [{ modelId: 'm', name: 'M' }] } }; at.set(result.sessionId, m.params.cwd); }
  else if (m.method === 'session/prompt') {
    const text = m.params.prompt.map((p) => p.text ?? '').join(''), cwd = at.get(sessionId);
    if (process.argv[2] === 'sour' && !cwd.includes('here-files')) { send({ id: m.id, error: { code: -32000, message: 'Not signed in' } }); return; }
    if (text.includes('Save what a later')) { const key = text.split('\\n').find((x) => x.startsWith('fresh:')); say(key + '\\nthe task: fix the till\\n' + key); }
    else if (text.startsWith('HOLD')) { await new Promise((r) => setTimeout(r, 4000)); say('held'); }
    else say('Hello. fence=' + (process.env.BAKERY_FENCE ?? 'none') + ' cwd=' + cwd + ' ');
  }
  if (m.id != null) send({ id: m.id, result }); });`);
  const providers = Object.fromEntries(['toy', 'sour'].map((id) => [id, { extends: 'acp', label: id, command: [process.execPath, toy, id] }]));
  for (const name of ['shop', 'solo']) {
    const d = files('here', name); mkdirSync(d, { recursive: true }); mkdirSync(join(DIR, 'there-files'), { recursive: true });
    git(d, 'init', '-q', '-b', 'main'); git(d, 'config', 'user.name', 'Test'); git(d, 'config', 'user.email', 'test@example.invalid'); writeFileSync(join(d, 'a.txt'), 'hi\n'); git(d, 'add', '.'); git(d, 'commit', '-qm', 'First');
    if (name === 'shop') { execFileSync('git', ['clone', '-q', d, files('there', name)]); git(files('there', name), 'remote', 'remove', 'origin'); }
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
  await engine('here', ['shop', 'solo']); await engine('there', ['shop']);   // not at the same moment: under load one of them did not start
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:' + PORT.there, '--label', 'Shed');
  writeFileSync(join(DIR, 'here', 'bakery-fence', 'bring.json'), JSON.stringify({ Shed: 'file://' }));
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DESK_TEST: '1', DESK_RETIRE_EVERY: '1500', PORT: String(DESK) } });
  const state = async (): Promise<any> => (await fetch(B + '/live/state')).json(), find = async (id: string) => (await state()).agents.find((a: any) => a.id === id);
  await until(async () => (await state()).projects.some((p: any) => p.id === 'shop@Shed'), 'the other machine');
  console.log('READY');

  const { ask } = await import('../paseo-link.ts');
  const text = async (id: string, type: string, host = ''): Promise<string> => (await ask({ type: 'fetch_agent_timeline_request', agentId: id, direction: 'tail', limit: 200, projection: 'projected' }, 15000, host)).entries.map((e: any) => e.item).filter((i: any) => i.type === type).map((i: any) => String(i.text ?? '')).join('');
  const lead = async (provider: string, name: string): Promise<string> => { const id = (await ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'hello', config: { provider, cwd: files('here', name), title: 'Lead ' + name } }, 30000)).agentId; await until(async () => /Hello/.test(await text(id, 'assistant_message')), 'the lead ' + name); await until(async () => { const a = await find(id); return a && !a.working; }, 'the desk to know it idle'); return id; };
  const press = async (id: string, o: object): Promise<any> => (await fetch(B + '/live/moveto', { method: 'POST', headers: { Origin: B, 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...o }) })).json();
  const shed = (await state()).machines.find((m: any) => m.title === 'Shed'), shop = files('there', 'shop'), mine = files('here', 'shop'), title = async (id: string) => (await find(id)).title;
  const same = () => ({ status: git(mine, 'status', '--porcelain'), refs: git(mine, 'for-each-ref'), a: readFileSync(join(mine, 'a.txt'), 'utf8') });
  const go = async (id: string, take: string[] = []) => { const r = await press(id, { op: 'go', to: shed.id, take }); assert.equal(r.ok, true, r.error); assert.ok(!r.data.wait || r.data.id, 'it was at work'); return r.data; };
  const ends = (id: string) => until(async () => { const c = await (await fetch(B + '/live/chat?id=' + id)).json(); return c.goon && !c.goon.on ? c.goon : null; }, 'the move to end', 90);

  const chat = await step('A CHAT', () => lead('toy', 'shop')), solo = await step('A CHAT OF ANOTHER PROJECT', () => lead('toy', 'solo'));
  await step('OFF UNTIL THE OWNER TURNS IT ON', async () => {
    assert.equal(shed.takes, true); const was = inThere('shop'), l = await press(chat!, { op: 'look' }); assert.equal(l.ok, true, l.error); assert.equal(l.data.on, false);
    assert.match((await go(chat!)).said, /off for this project/); assert.deepEqual(inThere('shop'), was); assert.equal(await title(chat!), 'Lead shop');
  }, chat);
  await step('A PROJECT THAT IS NOT THERE', async () => {
    assert.equal((await press(solo!, { op: 'allow', on: true })).data.on, true); assert.match((await go(solo!)).said, /the project is not on Shed/); assert.equal(await title(solo!), 'Lead solo');
    assert.ok(!(await state()).projects.some((p: any) => p.id === 'solo@Shed'), 'none was made');
  }, solo);
  writeFileSync(join(mine, 'a.txt'), 'changed\n'); writeFileSync(join(mine, 'new.txt'), 'new\n'); writeFileSync(join(mine, 'left.txt'), 'left\n'); writeFileSync(join(mine, 'shop.kdbx'), 'x\n');
  const moved = await step('IT GOES ON THERE', async () => {
    const was = same(), main = git(shop, 'rev-parse', 'main'), l = (await press(chat!, { op: 'allow', on: true })).data; assert.equal(l.on, true); assert.deepEqual(l.changed.map((f: any) => f.name), ['a.txt']); assert.deepEqual(l.loose.map((f: any) => [f.name, !!f.stays]), [['left.txt', false], ['new.txt', false], ['shop.kdbx', true]]);
    const r = await go(chat!, ['new.txt', 'shop.kdbx']); assert.ok(!r.said, r.said); const end = await ends(chat!); assert.ok(end.id, end.said); assert.match(end.said, /Stayed here: left\.txt, shop\.kdbx/);
    await until(async () => (await title(chat!)) === 'Lead shop (moved to Shed)', 'the old one to be marked'); const it = await until(() => find(end.id), 'the new chat'); assert.equal(it.title, 'Lead shop'); assert.equal(it.project, 'shop@Shed');
    const said = /fence=(\S+) cwd=(\S+)/.exec(await text(end.id, 'assistant_message', shed.id))!, tree = said[2]!; assert.equal(said[1], 'fenced'); assert.match(await text(end.id, 'user_message', shed.id), /the task: fix the till/);
    assert.equal(git(tree, 'show', 'HEAD:a.txt'), 'changed'); assert.equal(git(tree, 'show', 'HEAD:new.txt'), 'new'); assert.equal(git(tree, 'ls-tree', '--name-only', 'HEAD'), 'a.txt\nnew.txt'); assert.equal(git(shop, 'rev-parse', 'refs/bakery/' + git(tree, 'rev-parse', 'HEAD')), git(tree, 'rev-parse', 'HEAD'));
    assert.deepEqual(same(), was, 'the folder here is as it was'); assert.equal(git(shop, 'rev-parse', 'main'), main, 'no branch there moved'); return end.id as string;
  }, chat);
  await step('A SECOND PRESS MAKES NO SECOND ONE', async () => { assert.equal((await go(chat!)).id, moved); }, moved);
  await step('A PROGRAM THAT FAILS THERE', async () => {
    const id = await lead('sour', 'shop'), trees = inThere('shop').trees; await go(id); const end = await ends(id); assert.equal(end.id, undefined); assert.match(end.said, /^Not moved to Shed: /); assert.equal(await title(id), 'Lead shop'); await until(() => inThere('shop').trees === trees, 'its work tree to go');
  }, moved);
  await step('NO FENCE THERE, NOTHING IS MADE', async () => {   // the last: it switches the fence there off
    execFileSync('paseo', ['plugin', 'disable', 'bakery-fence'], { env: env('there'), stdio: 'ignore', timeout: 60000 });
    const id = await lead('toy', 'shop'), was = inThere('shop'); assert.match((await go(id)).said, /fence on Shed does not answer/); assert.deepEqual(inThere('shop'), was); assert.equal(await title(id), 'Lead shop');
  }, chat);
  if (failed) for (const h of ['here', 'there'] as const) console.log(h + '. ' + logOf(h));
  console.log(failed ? failed + ' STEPS NOT OK' : 'MOVE E2E OK');
} finally {
  desk?.kill();
  for (const h of ['here', 'there'] as const) try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it did not run */ }
  await nap(300); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(failed ? 1 : 0);
