// One chat's own number for compacting, on a throwaway engine with the plugin and a throwaway desk. The programs are toys named like Claude, Codex and Oh My Pi:
// each writes down what it was started with. Chosen through the desk's own action, kept through a reload, a restart of the engine and of the desk, going on fresh and a hand-over, gone with the chat.
// Engine on 48593, desk on 48594. heavy 600 node desk/e2e/compactat.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-compactat-'))), WS = 48593, PORT = 48594, B = `http://127.0.0.1:${PORT}`, HOME = join(DIR, 'engine'), FILES = join(DIR, 'files'), FENCE = join(HOME, 'bakery-fence');
for (const p of [PORT, WS]) if (await fetch(`http://127.0.0.1:${p}`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error(`Port in use ${p}`);
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE|PI_)/.test(k) && k !== 'PASEO_BIN') delete process.env[k];
const env = { ...process.env, PASEO_HOME: HOME }, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T> | T, what: string, s = 60): Promise<NonNullable<T>> { for (const end = Date.now() + s * 1000; Date.now() < end; await nap(250)) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v as NonNullable<T>; } throw new Error(`Timed out waiting for ${what}`); }
const paseo = (cwd: string, ...a: string[]) => execFileSync('paseo', a, { cwd, env, timeout: 120000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const get = async (p: string): Promise<any> => (await fetch(B + p)).json(), post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
const TOY = `import { createInterface } from 'node:readline';
import { appendFileSync, readFileSync } from 'node:fs';
const [name, dir] = process.argv.slice(2), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
const omp = (process.env.PI_CONFIG_FILES ?? '').split(':').at(-1);
const got = () => name === 'claude' ? Number(process.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW) : name === 'codex' ? Number(/model_auto_compact_token_limit=(\\d+)/.exec(process.argv.join(' '))?.[1]) : Number(/thresholdTokens: (\\d+)/.exec(readFileSync(omp, 'utf8'))?.[1]);
createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId; if (!m.method) return;
  const up = (update) => send({ method: 'session/update', params: { sessionId, update } }), say = (text) => up({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } });
  let result = { stopReason: 'end_turn' };
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: { loadSession: true, mcpCapabilities: { http: true } } };
  else if (m.method === 'session/new' || m.method === 'session/load') result = { sessionId: sessionId ?? name + Date.now() };
  else if (m.method === 'session/prompt') { const text = m.params.prompt.map((p) => p.text ?? '').join('\\n');
    if (text.includes('Generate a title')) return send({ id: m.id, result });
    appendFileSync(dir + '/got.log', JSON.stringify({ name, chat: process.env.PASEO_AGENT_ID ?? '', got: got(), file: name === 'omp' ? omp : '' }) + '\\n');
    up({ sessionUpdate: 'usage_update', used: 1000, size: 1000000 });
    if (text.includes('Save what a later')) { const key = text.split('\\n').find((x) => x.startsWith('fresh:')) || ''; say(key + '\\nthe task: fix the till. The owner wants the total right.\\ndone: nothing yet\\nin progress: the till\\nwhat failed and why: nothing\\nthe order of what is left: fix it, then test\\nthe owner said keep the old receipt\\nwhat blocks: nothing\\n' + key); }
    else say('Done by ' + name); }
  if (m.id != null) send({ id: m.id, result }); });`;
const starts = (): { name: string; chat: string; got: number; file: string }[] => (existsSync(join(DIR, 'got.log')) ? readFileSync(join(DIR, 'got.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
let desk: ChildProcess | undefined, engine = false;
const startDesk = async () => {
  const log = openSync(join(DIR, 'desk.log'), 'a');
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: ['ignore', log, log], env: { ...env, DESK_TEST: '1', PORT: String(PORT), PASEO_WS: String(WS), DESK_FILES: join(DIR, 'desk'), DESK_TEST_CALLS: 'claude-toy,codex-toy,omp-toy' } });
  await until(async () => (await get('/live/state')).projects.find((p: any) => /files/.test(p.path)), 'the desk');
};
try {
  mkdirSync(HOME); mkdirSync(FILES); mkdirSync(join(DIR, 'desk')); writeFileSync(join(DIR, 'toy.mjs'), TOY); writeFileSync(join(FILES, 'a.txt'), 'a');
  const off = Object.fromEntries(['claude', 'codex', 'copilot', 'opencode', 'pi', 'omp', 'antigravity', 'grok', 'mistral-vibe', 'muse'].map((p) => [p, { enabled: false }]));
  const toy = (name: string) => ({ extends: 'acp', label: name, command: [process.execPath, join(DIR, 'toy.mjs'), name, DIR] });
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${WS}`, relay: { enabled: false } }, agents: { providers: { ...off, 'claude-toy': toy('claude'), 'codex-toy': toy('codex'), 'omp-toy': toy('omp') } } }));
  execFileSync('sh', ['-c', 'git init -q -b main && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: FILES });
  paseo(DIR, 'daemon', 'start', '--home', HOME, '--timeout', '90'); engine = true; paseo(FILES, 'project', 'create', '.');
  process.env.PASEO_HOME = HOME; await setup({ home: HOME, desk: { port: PORT, data: join(DIR, 'desk') } }); delete process.env.PASEO_HOME;
  await startDesk();
  const project = (await get('/live/state')).projects.find((p: any) => /files/.test(p.path));
  await until(async () => ((await get('/live/kinds')) as any[]).filter((k) => /-toy$/.test(k.runtime)).length === 3, 'the toy programs');
  const idle = (id: string) => until(async () => { const a = (await get('/live/state')).agents.find((x: any) => x.id === id); return a && !a.working ? a : null; }, `${id} at rest`);
  const start = async (program: string) => { const n = starts().length, r = await post('start', { project: project.id, space: `${project.id}-main`, runtime: `${program}-toy`, title: program, text: 'fix the till' }); assert.ok(r.ok, JSON.stringify(r)); const id = r.data.id as string; await until(() => starts().length > n, program); await idle(id); return { id, start: starts().at(-1)! }; };
  // the number the chat's program has at its next turn, after it was started again
  const again = async (id: string, reload = true) => { if (reload) paseo(DIR, 'agent', 'reload', id); const n = starts().length; const r = await post('send', { id, text: 'go on', when: 'queue' }); assert.ok(r.ok, JSON.stringify(r)); await until(() => starts().length > n, 'a turn'); await idle(id); return starts().at(-1)!; };

  const chats: Record<string, string> = {};
  for (const [program, usual, higher] of [['claude', 333_000, 500_000], ['codex', 200_000, 350_000], ['omp', 200_000, 350_000]] as const) {
    const { id, start: first } = await start(program); chats[program] = id;
    assert.equal(first.got, usual, `${program} starts at its usual number`);
    const before = await until(async () => { const v = await get(`/live/compactat?id=${id}`); return v.list?.length === 3 ? v : null; }, 'the choices');
    assert.equal(before.level, 0);
    for (const bad of [123, 0, '500000', null, higher + 1]) assert.equal((await post('set', { id, compactAt: bad })).ok, false, `${program} takes no ${bad}`);
    assert.equal((await get(`/live/compactat?id=${id}`)).level, 0, 'a wrong value changes nothing');
    assert.ok((await post('set', { id, compactAt: higher })).ok);
    const chosen = await get(`/live/compactat?id=${id}`); assert.deepEqual([chosen.level, chosen.later], [1, true], 'kept, and it says that it waits for a new start');
    assert.equal((await get(`/live/chat?id=${id}`)).compactAt, before.runs, 'the ring keeps the number the running program has');
    assert.equal((await again(id)).got, higher + (program === 'claude' ? 33_000 : 0), `${program} has it after a reload`);
    await until(async () => (await get(`/live/compactat?id=${id}`)).later === false, 'it says so no longer');   // the desk reads the book at most every 4 seconds
    await until(async () => (await get(`/live/chat?id=${id}`)).compactAt === higher, 'the ring has the new number');
  }
  // a second Oh My Pi chat with its own number: two files, and neither overwrites the other
  const second = await start('omp');
  assert.equal(second.start.got, 200_000);
  assert.ok((await post('set', { id: second.id, compactAt: 700_000 })).ok);
  const b = await again(second.id), a = await again(chats.omp!);
  assert.deepEqual([a.got, b.got], [350_000, 700_000]); assert.notEqual(a.file, b.file);
  assert.match(readFileSync(a.file, 'utf8'), /350000/);
  // the engine and the desk start again
  desk!.kill(); paseo(DIR, 'daemon', 'stop', '--home', HOME); paseo(DIR, 'daemon', 'start', '--home', HOME, '--timeout', '90'); await startDesk();
  assert.equal((await again(chats.claude!, false)).got, 533_000, 'after a restart of the engine and the desk');
  assert.equal((await get(`/live/compactat?id=${second.id}`)).level, 2);
  // go on fresh: the new chat has the choice from its first start
  const before = new Set((await get('/live/state')).agents.map((x: any) => x.id)), n = starts().length;
  const gone = await post('gofresh', { id: chats.claude }); assert.ok(gone.ok, JSON.stringify(gone));
  const made = await until(async () => (await get('/live/state')).agents.find((x: any) => !before.has(x.id)), 'the new chat');
  const fresh = await until(() => starts().slice(n).find((s) => s.chat === made.id), 'its program');
  assert.equal(fresh.got, 533_000, 'gone on fresh');
  assert.equal((await get(`/live/compactat?id=${made.id}`)).level, 1);
  // handed to another program: the same choice, in that program's numbers
  await idle(chats.omp!);
  const m = starts().length, moved = await post('switch', { id: chats.omp, runtime: 'codex-toy', text: 'go on there' }); assert.ok(moved.ok, JSON.stringify(moved));
  const last = await until(() => starts().slice(m).find((s) => s.chat === chats.omp), 'the other program'); assert.deepEqual([last.name, last.got], ['codex', 350_000], 'handed to Codex');
  await idle(chats.omp!);
  // archived: the choice and the file of Oh My Pi go
  assert.ok(existsSync(b.file));
  assert.ok((await post('archive', { id: second.id })).ok);
  await until(() => !existsSync(b.file), 'its file to go');
  assert.ok(!readFileSync(join(FENCE, 'compact.json'), 'utf8').includes(second.id));
  assert.equal(readdirSync(FENCE).filter((f) => f.endsWith('.new')).length, 0);
  console.log('COMPACT AT RUN OK');
} catch (e) {
  console.error(starts().slice(-6));
  if (existsSync(join(DIR, 'desk.log'))) console.error(readFileSync(join(DIR, 'desk.log'), 'utf8').slice(-2000));
  throw e;
} finally {
  desk?.kill();
  if (engine) try { paseo(DIR, 'daemon', 'stop', '--home', HOME); } catch { /* already down */ }
  rmSync(DIR, { recursive: true, force: true });
}
