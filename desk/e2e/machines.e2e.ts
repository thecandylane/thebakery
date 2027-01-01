// Two throwaway engines, one connected to the other, and a desk on the first: a chat on the other machine starts, answers, asks, is answered and is put away from here; its files are read there and never here;
// and while that machine is away the desk says so and goes on. Engines on 47921 and 47922, desk on 47923. node desk/e2e/machines.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const DIR = mkdtempSync(join(tmpdir(), 'desk-machines-')), PORT = '47923', B = `http://127.0.0.1:${PORT}`, env = (h: string) => ({ ...process.env, PASEO_HOME: join(DIR, h) });
const paseo = (h: string, cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }) || 'null');
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 90): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(400); } };
const get = async (p: string): Promise<any> => { const r = await fetch(B + p); return r.status === 204 ? null : r.json(); }, post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
const engine = (h: string) => execFileSync('paseo', ['daemon', 'start', '--home', join(DIR, h), '--timeout', '90'], { env: env(h), stdio: 'ignore', timeout: 120000 }), halt = (h: string) => { try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it did not run */ } };
let desk: ReturnType<typeof spawn> | null = null;
try {
  for (const [h, port] of [['here', '47921'], ['there', '47922']] as const) {
    const toy = join(DIR, `${h}-files`, 'toy'); mkdirSync(join(DIR, h)); mkdirSync(toy, { recursive: true });
    writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } })); writeFileSync(join(toy, 'where.txt'), `${h}\n`);
    writeFileSync(join(toy, 'dot.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIwDiqEAAxZAX/0q0JvAAAAABJRU5ErkJggg==', 'base64'));
    execFileSync('sh', ['-c', 'git init -q && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
    engine(h); paseo(h, toy, 'project', 'create', '.');
  }
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:47922', '--label', 'Shed');
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', PORT, PASEO_WS: '47921', DESK_FILES: join(DIR, 'desk') } });
  const far = await until(async () => { const s = await get('/live/state'), m = s.machines.find((x: any) => x.title === 'Shed'); return m?.online && s.projects.some((p: any) => p.id === 'toy@Shed') && m; }, 'the other machine and its project');
  { const s = await get('/live/state'); assert.deepEqual(s.projects.map((p: any) => [p.id, p.title, p.machine]), [['toy', 'toy', 'laptop'], ['toy@Shed', 'toy', far.id]], 'one name on two machines is two projects'); }
  const space = 'toy@Shed-main', id = (await post('start', { project: 'toy@Shed', space, runtime: 'claude', model: 'claude-haiku-5-5', mode: 'default', title: 'over there' })).data.id;
  const mine = async () => (await get('/live/state')).agents.find((a: any) => a.id === id), chat = () => get(`/live/chat?id=${id}`);
  assert.equal((await until(mine, 'the new agent in the list')).machine, far.id);
  assert.ok((await post('send', { id, text: 'Use the Bash tool to run exactly: touch made.txt && cat where.txt. Then reply with only what it printed.' })).ok);
  const asked = await until(async () => { const c = await chat(); return c.asks[0]; }, 'its question'); assert.match(asked.command, /touch made/);
  assert.ok(!(await post('answer', { id, ask: 'no-such', decision: 'allow' })).ok); assert.deepEqual(await post('answer', { id, ask: asked.id, decision: 'allow' }), { ok: true });
  const last = await until(async () => { const c = await chat(), l = c.entries.at(-1)?.item; return !c.working && l?.type === 'assistant_message' && l.text; }, 'its answer'); assert.match(last, /there/i);
  console.log('CHAT OK');
  assert.equal((await post('file', { id: space, path: 'where.txt' })).data.text, 'there\n', 'a file is read on its machine'); assert.equal((await post('file', { id: 'toy-main', path: 'where.txt' })).data.text, 'here\n');
  { const f = (await post('file', { id: space, path: 'made.txt' })).data; assert.ok((await post('file', { id: space, op: 'write', path: 'made.txt', text: 'from the desk\n', at: f.at, rev: f.rev })).ok); assert.equal((await post('file', { id: space, path: 'made.txt' })).data.text, 'from the desk\n'); }
  { const r = await fetch(`${B}/live/pic?id=${id}&path=dot.png`); assert.equal(r.headers.get('content-type'), 'image/png'); assert.equal((await fetch(`${B}/live/pic?id=${id}&path=/etc/hosts`)).status, 404); }
  for (const [act, b] of [['git', { op: 'discard', args: ['where.txt'] }], ['reveal', {}]] as const)   // commit and push work there (farfiles.e2e.ts)
    assert.equal((await post(act, { ...b, id: space })).ok, false, `${act} works on this machine only`);
  assert.ok((await post('git', { op: 'status', id: space, args: [] })).ok, 'what changed there is read there (farfiles.e2e.ts)');
  assert.ok((await get(`/live/kinds?machine=${far.id}`)).some((k: any) => k.runtime === 'claude'));
  console.log('FILES OK');
  {   // projects and spaces are added on that machine: a folder, a new one, a clone; a worktree with an agent in it; and what is not saved there is not thrown away
    const M = far.id, there = join(DIR, 'there-files'), added = async (act: string, b: object): Promise<string> => { const r = await post(act, { machine: M, ...b }); assert.ok(r.ok, `${act}: ${r.error}`); const s = await get('/live/state'); assert.equal(s.projects.find((p: any) => p.id === r.data.id)?.machine, M, `${act} is on its machine`); return r.data.id; };
    mkdirSync(join(there, 'old'));
    assert.ok((await post('folders', { machine: M, q: `${there}/o` })).data.includes(join(there, 'old')), 'its folders are found as they are typed');
    assert.equal(await added('addproject', { path: join(there, 'old') }), 'old@Shed'); assert.equal((await post('addproject', { machine: M, path: join(there, 'none') })).ok, false); assert.equal((await post('addproject', { machine: M })).ok, false, 'no folder window for another machine');
    assert.equal(await added('newproject', { into: there, name: 'fresh' }), 'fresh@Shed'); assert.ok(existsSync(join(there, 'fresh'))); assert.equal((await post('newproject', { machine: M, into: there, name: '../out' })).ok, false);
    execFileSync('git', ['clone', '-q', '--bare', join(there, 'toy'), join(DIR, 'web/toy.git')]); execFileSync('git', ['update-server-info'], { cwd: join(DIR, 'web/toy.git') });   // plain files over http are enough for git
    const src = createServer((q, r) => { try { r.end(readFileSync(join(DIR, 'web', new URL(q.url!, B).pathname))); } catch { r.statusCode = 404; r.end(); } }).listen(47924, '127.0.0.1');
    try { assert.equal(await added('cloneproject', { into: join(there, 'clones'), url: 'http://127.0.0.1:47924/toy.git' }), 'clones/toy@Shed', 'a second one of that name is told apart'); assert.ok(existsSync(join(there, 'clones/toy/where.txt'))); } finally { src.close(); }
    for (const url of ['ext::sh -c true', '--upload-pack=x', join(there, 'toy')]) assert.equal((await post('cloneproject', { machine: M, into: there, url })).ok, false, url);
    assert.equal((await post('addproject', { machine: 'nobody', path: there })).error, 'unknown machine');
    assert.equal((await post('newproject', { into: join(DIR, 'here-files'), name: 'mine' })).data.id, 'mine', 'and on this machine');
    console.log('PROJECTS OK');
  }
  {
    const P = 'toy@Shed', op = (o: string, ...args: unknown[]) => post('git', { id: P, op: o, args }), trees = async () => (await op('worktrees')).data;
    assert.deepEqual((await trees()).map((w: any) => [w.id, w.main]), [[space, true]]); assert.equal((await op('branches')).data.length, 1);
    const made = await op('worktreeAdd', 'side', (await op('branches')).data[0]); assert.ok(made.ok, made.error); assert.equal(made.data.id, `${P}-side`);
    assert.deepEqual((await trees()).map((w: any) => [w.id, w.title]), [[space, 'main'], [`${P}-side`, 'side']]);
    assert.equal((await op('worktreeAdd', '../x')).ok, false);
    const in_ = (await post('start', { project: P, space: `${P}-side`, runtime: 'claude', model: 'claude-haiku-5-5', title: 'in the side' })).data.id, a = await until(async () => (await get('/live/state')).agents.find((x: any) => x.id === in_), 'an agent in the space');
    assert.equal(realpathSync(a.cwd), realpathSync(made.data.path)); assert.equal(a.project, P);
    writeFileSync(join(made.data.path, 'unsaved.txt'), 'mine\n'); assert.equal((await op('worktreeRemove', `${P}-side`, false)).error, 'has changes'); assert.ok(existsSync(join(made.data.path, 'unsaved.txt')));
    assert.equal((await op('worktreeRemove', space, true)).ok, false, 'the project itself is no space');
    assert.match((await op('worktreeRemove', `${P}-side`, true)).error, /can't be kept in the Trash yet/, 'there is no Trash there yet: its changes stay'); assert.ok(existsSync(join(made.data.path, 'unsaved.txt')));
    rmSync(join(made.data.path, 'unsaved.txt'));
    assert.ok((await op('worktreeRemove', `${P}-side`, true)).ok); assert.ok(!existsSync(made.data.path)); assert.equal((await trees()).length, 1);
    assert.match(execFileSync('git', ['branch', '--list', 'side'], { cwd: join(DIR, 'there-files/toy'), encoding: 'utf8' }), /side/, 'its branch stays');
    console.log('SPACES OK');
  }
  halt('there'); await until(async () => (await get('/live/state')).machines.find((m: any) => m.id === far.id)?.online === false, 'the desk to see it is away');
  { const t = Date.now(), s = await get('/live/state'); assert.ok(Date.now() - t < 3000, 'it holds nothing up'); assert.ok(s.agents.some((a: any) => a.id === id && !a.working), 'its chats stay in the list'); }
  assert.match((await post('send', { id, text: 'hello' })).error, /Shed is offline/); assert.match((await post('start', { project: 'toy@Shed', space, runtime: 'claude' })).error, /Shed is offline/);
  assert.ok((await post('git', { op: 'status', id: 'toy-main', args: [] })).ok, 'this machine goes on');
  engine('there'); await until(async () => (await get('/live/state')).machines.find((m: any) => m.id === far.id)?.online, 'it is back', 120); await until(async () => (await chat())?.entries?.length, 'its chat again');
  assert.deepEqual(await post('archive', { id }), { ok: true }); await until(async () => !(await mine()), 'it left the list'); assert.ok((await get(`/live/archived?project=${encodeURIComponent('toy@Shed')}`)).some((a: any) => a.id === id));
  console.log('AWAY AND BACK OK');
} finally { desk?.kill(); halt('here'); halt('there'); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
process.exit(0);
