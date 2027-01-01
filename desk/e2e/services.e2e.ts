// Two throwaway engines, one connected to the other, and a desk on the first: the scripts of a project here and of one there are added, started, read, restarted, stopped and taken out,
// through the route the Services pane uses. Docker is a stand-in that says no engine runs, so nobody's containers are asked. No agent is started.
// Engines on 47955 and 47956, desk on 47957. node desk/e2e/services.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const DIR = mkdtempSync(join(tmpdir(), 'desk-services-')), PORT = '47957', B = `http://127.0.0.1:${PORT}`, env = (h: string) => ({ ...process.env, PASEO_HOME: join(DIR, h) });
const paseo = (h: string, cwd: string, ...a: string[]) => execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 40): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(300); } };
const daemon = (h: string, what: string, ...a: string[]) => execFileSync('paseo', ['daemon', what, '--home', join(DIR, h), ...a], { env: env(h), stdio: 'ignore', timeout: 120000 });
const call = (id: string, op: string, item = '', more: object = {}): Promise<any> => fetch(`${B}/live/services`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify({ id, op, item, ...more }) }).then((r) => r.json());
const good = async (p: Promise<any>) => { const r = await p; assert.ok(r.ok, r.error); return r.data; };
const row = async (id: string, name: string) => (await good(call(id, 'list'))).list.find((x: any) => x.name === name), is = (id: string, name: string, state: string) => until(async () => { const x = await row(id, name); return x?.state === state && x; }, `${name} of ${id} is ${state}`);
const answers = async (port: number) => (await fetch(`http://127.0.0.1:${port}/`)).text();
let desk: ReturnType<typeof spawn> | null = null;
try {
  const file = (h: string) => join(DIR, `${h}-files`, 'toy', 'paseo.json'), serve = (h: string) => `node -e "require('http').createServer((q, r) => r.end('${h}')).listen(process.env.PASEO_PORT, '127.0.0.1', () => { console.log('up'); console.log('L'.repeat(150)); })"`;   // `up` first: with Paseo 0.23 the first line of the output is glued to a command that fills its rows of 80 exactly
  for (const [h, port] of [['here', '47955'], ['there', '47956']] as const) {
    const toy = join(DIR, `${h}-files`, 'toy'); mkdirSync(join(DIR, h)); mkdirSync(toy, { recursive: true });
    writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } })); writeFileSync(file(h), '{\n\t"worktree": { "setup": "true" }\n}\n');
    execFileSync('sh', ['-c', 'git init -q && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
    daemon(h, 'start', '--timeout', '90'); paseo(h, toy, 'project', 'create', '.');
  }
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:47956', '--label', 'Shed');
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', PORT, PASEO_WS: '47955', DESK_FILES: join(DIR, 'desk'), DESK_DOCKER: '/usr/bin/false' } });
  await until(async () => (await (await fetch(`${B}/live/state`)).json()).projects.some((p: any) => p.id === 'toy@Shed'), 'the other machine and its project', 90);

  await Promise.all([['here', 'toy-main'], ['there', 'toy@Shed-main']].map(async ([h, id]) => {
    assert.deepEqual((await good(call(id!, 'list'))).list, [], 'nothing yet');
    await good(call(id!, 'add', '', { name: 'web', command: serve(h!), serves: true })); await good(call(id!, 'add', '', { name: 'fails', command: 'exit 3', serves: false }));
    assert.equal((await call(id!, 'add', '', { name: 'web', command: 'true' })).ok, false, 'one of a name'); assert.match(readFileSync(file(h!), 'utf8'), /^\{\n\t"worktree"/, 'the rest of the file and its indent stay');
    await good(call(id!, 'start', 'web')); const up = await is(id!, 'web', 'up'); assert.equal(await answers(up.port), h, 'it runs on its own machine');
    assert.equal((await call(id!, 'start', 'web')).ok, false, 'it runs already');
    await until(async () => (await good(call(id!, 'log', 'web'))).lines.includes('L'.repeat(150)), 'a long line of its log is one line');
    await good(call(id!, 'restart', 'web')); const again = await is(id!, 'web', 'up'); assert.equal(await until(() => answers(again.port), 'it answers again'), h);
    await good(call(id!, 'stop', 'web')); await is(id!, 'web', 'off'); await assert.rejects(answers(again.port), 'nothing is left of it');
    assert.ok((await good(call(id!, 'log', 'web'))).lines.includes('L'.repeat(150)), 'its log stays');
    await good(call(id!, 'start', 'fails')); assert.match((await is(id!, 'fails', 'bad')).note, /3/, 'one that ends by itself says with what');
    await good(call(id!, 'remove', 'fails')); assert.deepEqual(Object.keys(JSON.parse(readFileSync(file(h!), 'utf8')).scripts), ['web']);
    assert.equal((await call(id!, 'start', 'nothing')).ok, false);
  }));
  assert.equal((await good(call('toy-main', 'list'))).why, 'No container engine runs'); assert.equal((await call('toy-main', 'db')).error, 'No container engine runs');
  assert.equal((await call('toy@Shed-main', 'stop', 'x', { kind: 'container' })).error, 'Containers are read on this Mac only');
  console.log('SERVICES OK');
} finally {
  desk?.kill(); for (const h of ['here', 'there']) try { daemon(h, 'stop'); } catch { /* it never started */ }
  rmSync(DIR, { recursive: true, force: true });
}
