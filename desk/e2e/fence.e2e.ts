// The fence with two throwaway engines, one connected to the other, and a desk on the first. What was there before stays open, what is new is fenced, on both machines; a fenced shell is refused at every door
// and works in its folder; the pane's calls do what they say, also over there; with the fence's plugin gone the desk says so. At the end the desk's own key: a call without it is refused once the app came.
// Engines on 48331 and 48332, desk on 48333. A program added as Grok is (a toy of our own) is refused, then locked in, then refused again with the plugin gone: node desk/e2e/fence.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';
for (const p of [48331, 48332, 48333]) if (await fetch(`http://127.0.0.1:${p}/`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) { console.error(`${p} is taken`); process.exit(1); }   // never somebody else's engine
const DIR = mkdtempSync(join(tmpdir(), 'desk-fence-')), PORT = 48333, B = `http://127.0.0.1:${PORT}`, env = (h: string) => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k === 'PASEO_AGENT_ID' || !/^(PASEO|CLAUDE)/.test(k))), PASEO_HOME: join(DIR, h) });
const paseo = (h: string, cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }) || 'null');
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), until = async (f: () => unknown, what: string, s = 30) => { const end = Date.now() + s * 1000; for (;;) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v as any; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(200); } };
let key = '';
const get = (p: string) => fetch(B + p, { headers: key ? { 'x-bakery-door': key } : {} }), post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B, ...(key ? { 'x-bakery-door': key } : {}) }, body: JSON.stringify(b) }).then((r) => r.json());
const fence = async (id: string, op: string, more: object = {}) => { const r = await post('fence', { id, op, ...more }); assert.ok(r.ok, `${op}: ${r.error}`); return r.data; };
const made = (h: string, name: string) => { const d = join(DIR, `${h}-files`, name); mkdirSync(d, { recursive: true }); execFileSync('sh', ['-c', 'git init -q && echo hi > a.txt && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: d }); return d; };
let out = '', n = 0;
const listen = async () => { const r = await get('/live/term'); void (async () => { let buf = ''; for await (const c of r.body as any) { buf += Buffer.from(c).toString(); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); if (l.startsWith('data: ')) { const m = JSON.parse(l.slice(6)); if (m.d) out += Buffer.from(m.d, 'base64').toString(); } } } })().catch(() => { /* closed */ }); };
// one shell of the desk, as a page opens it: how it says it was started, and what a few commands in it get
const shell = async (cwd: string, space?: string, own?: unknown) => {
  const id = `s${++n}/p1:t1`, more = space ? { space } : {}, r = await post('term', { op: 'open', id, cwd, cols: 200, rows: 40, ...more, own }); assert.ok(r.ok, r.error);
  await nap(700); out = '';
  await post('term', { op: 'in', id, ...more, d: `echo x > in.txt; echo x > ../out-${n}.txt; ls ~/.ssh > /dev/null 2>&1 || echo keys-$((40+2)); curl -sf -m 3 ${B}/live/mac > /dev/null || echo desk-$((40+2)); echo end-$((40+2))\r` });
  await until(() => out.includes('end-42'), 'the shell answers'); await post('term', { op: 'kill', id, ...more });
  return { fence: r.data?.fence ?? '', wrote: existsSync(join(cwd, 'in.txt')), out: existsSync(join(cwd, `../out-${n}.txt`)), desk: !out.includes('desk-42'), keys: out.includes('keys-42') };
};
const LOCKED = { fence: 'fenced', wrote: true, out: false, desk: false, keys: true };
let desk: ReturnType<typeof spawn> | null = null;
const startDesk = async () => { desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', PORT: String(PORT), PASEO_WS: '48331', DESK_FILES: join(DIR, 'app', 'desk') } }); await until(async () => (await fetch(B)).ok, 'the desk'); };
try {
  await Promise.all((['here', 'there'] as const).map(async (h, i) => {
    mkdirSync(join(DIR, h)); writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${48331 + i}`, relay: { enabled: false } } }));
    await new Promise<void>((done, fail) => spawn('paseo', ['daemon', 'start', '--home', join(DIR, h), '--timeout', '90'], { env: env(h), stdio: 'ignore' }).on('exit', (c) => (c ? fail(new Error(`engine ${h}`)) : done())));
    paseo(h, made(h, 'old'), 'project', 'create', '.');
  }));
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:48332', '--label', 'Shed');
  await startDesk(); await listen();
  await until(async () => { const s: any = await (await get('/live/state')).json(); return s.projects.some((p: any) => p.id === 'old@Shed'); }, 'the other machine');

  let f = await fence('old-main', 'get'); assert.deepEqual([f.can, f.set, f.level], [process.platform === 'darwin', false, undefined], 'nothing is claimed before it is set up');
  assert.equal((await shell(join(DIR, 'here-files', 'old'))).fence, '');
  f = await fence('old@Shed-main', 'get'); assert.deepEqual([f.set, f.far, f.machine], [false, true, 'Shed']);
  assert.match((await post('fence', { id: 'old@Shed-main', op: 'setup' })).error, /Set it up on Shed/);
  f = await fence('old-main', 'setup'); assert.deepEqual([f.set, f.level, f.update], [true, 'open', false], 'what was there stays open');
  const c = JSON.parse(readFileSync(join(DIR, 'here', 'config.json'), 'utf8')); assert.equal(c.daemon.listen, '127.0.0.1:48331', 'the rest of the settings stays'); assert.match(c.agents.providers.claude.command[0], /guard\.sh$/);
  assert.equal((await shell(join(DIR, 'here-files', 'old'))).fence, 'open');
  console.log('SETUP OK');

  const neu = made('here', 'neu'); assert.ok((await post('addproject', { path: neu })).ok);
  f = await fence('neu-main', 'get'); assert.equal(f.level, 'fenced', 'a new project starts fenced'); assert.ok(f.doors.length >= 5 && f.doors.every((d: any) => d.shut), JSON.stringify(f.doors));
  assert.deepEqual(await shell(neu), LOCKED);
  const host = await shell(neu, undefined, true); assert.deepEqual([host.fence, host.wrote, host.out], ['open', true, true], 'a host terminal in a locked space has no fence');
  assert.deepEqual(await shell(neu, undefined, 'yes'), LOCKED, 'only the menu\'s own word opens one'); assert.deepEqual(await shell(neu), LOCKED, 'the next one is behind the fence again');
  f = await fence('neu-main', 'write', { add: join(DIR, 'here-files', 'old') }); assert.equal(f.write.length, 1); assert.match((await post('fence', { id: 'neu-main', op: 'write', add: '~' })).error, /whole home folder/); assert.match((await post('fence', { id: 'neu-main', op: 'write', add: '/nope/nope' })).error, /No such folder/);
  f = await fence('neu-main', 'write', { drop: f.write[0] }); assert.deepEqual(f.write, []);
  f = await fence('neu-main', 'set', { level: 'open' }); assert.equal(f.level, 'open'); assert.equal((await shell(neu)).out, true, 'Open is one press away'); assert.equal((await fence('neu-main', 'set', { level: 'fenced' })).level, 'fenced');
  // a folder with no git of its own, inside one that is open: the desk marks it when it is added
  const sub = join(DIR, 'here-files', 'old', 'sub'); mkdirSync(sub); assert.ok((await post('addproject', { path: sub })).ok); assert.equal((await fence('sub-main', 'get')).level, 'fenced'); assert.equal((await fence('old-main', 'get')).level, 'open');
  // New makes a git repository with a first commit and it starts fenced: the engine runs git, since .git/config is shut from inside
  for (const [h, more, id] of [['here', {}, 'born'], ['there', { machine: (await (await get('/live/state')).json() as any).machines.find((m: any) => m.name === 'Shed' || m.title === 'Shed' || m.label === 'Shed')?.id }, 'born@Shed']] as const) {
    mkdirSync(join(DIR, `${h}-files`), { recursive: true }); const r = await post('newproject', { ...more, into: join(DIR, `${h}-files`), name: 'born' }); assert.ok(r.ok, r.error); assert.equal(r.data.id, id);
    if (h === 'here') { assert.equal((await fence('born-main', 'get')).level, 'fenced'); assert.equal(execFileSync('git', ['log', '--format=%s %D'], { cwd: join(DIR, 'here-files', 'born'), encoding: 'utf8' }).trim(), 'Start HEAD -> main'); }
    else assert.ok(existsSync(join(DIR, 'there-files', 'born')), 'no plugin there yet: a plain folder, and no error');
  }
  console.log('HERE OK');

  // a program the owner adds by a command, as Grok is (agent client protocol): it never starts with no guard, and with one it starts in the fence or not at all
  const toy = join(DIR, 'toy.mjs'), conf = join(DIR, 'here', 'config.json');
  writeFileSync(toy, `import { createInterface } from 'node:readline'; import { writeFileSync } from 'node:fs';
const say = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\\n'), put = (f) => { try { writeFileSync(f, 'x'); return 'wrote'; } catch (e) { return e.code; } };
createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l); if (m.id === undefined || !m.method) return;
  if (m.method === 'session/prompt') { put('toy-in.txt'); put('../toy-out.txt'); say({ method: 'session/update', params: { sessionId: 's', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'done' } } } }); }
  say({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: {} } : m.method === 'session/new' ? { sessionId: 's' } : { stopReason: 'end_turn' } }); });`);
  const add = JSON.parse(readFileSync(conf, 'utf8')); add.agents.providers.toy = { extends: 'acp', label: 'Toy', command: [process.execPath, toy] }; writeFileSync(conf, JSON.stringify(add)); execFileSync('paseo', ['reload', '--home', join(DIR, 'here')], { env: env('here') });
  // one start of it: what the owner reads when it fails, and what it wrote
  const start = (cwd: string) => { for (const f of ['toy-in.txt', '../toy-out.txt']) rmSync(join(cwd, f), { force: true }); let said = ''; try { paseo('here', cwd, 'run', '--provider', 'toy', '--title', 'toy', '--wait-timeout', '40s', 'go'); } catch (e: any) { said = String(e.stderr) + String(e.stdout); } return { said, in: existsSync(join(cwd, 'toy-in.txt')), out: existsSync(join(cwd, '../toy-out.txt')) }; };
  const old = join(DIR, 'here-files', 'old'), toys = async () => ((await (await get('/live/state')).json()) as any).agents.filter((a: any) => a.title === 'toy').map((a: any) => a.fence);
  let r = start(neu); assert.match(r.said, /toy is new to the fence/); assert.deepEqual([r.in, r.out], [false, false]); r = start(old); assert.deepEqual([r.in, r.out], [true, true], `an open space starts anything: ${r.said}`);
  f = await fence('neu-main', 'get'); assert.deepEqual([f.bare, f.update], [['toy'], true]); f = await fence('neu-main', 'setup'); assert.deepEqual([f.bare, f.update], [[], false]);
  r = start(neu); assert.deepEqual([r.said, r.in, r.out], ['', true, false], 'it runs, in the fence'); await until(async () => (await toys()).includes('in'), 'the label Locked in');
  paseo('here', DIR, 'plugin', 'disable', 'bakery-fence'); r = start(neu); assert.match(r.said, /this space is fenced|exited|78/); assert.deepEqual([r.in, r.out], [false, false], 'with the plugin gone the guard says no'); r = start(old); assert.equal(r.out, true);
  paseo('here', DIR, 'plugin', 'enable', 'bakery-fence');
  console.log('ADDED OK');

  await setup({ home: join(DIR, 'there'), desk: { port: PORT, data: join(DIR, 'app', 'desk') } });   // both machines are this one here, so its desk is the same too
  const far = made('there', 'far'); const p = await post('addproject', { path: far, machine: (await until(async () => ((await (await get('/live/state')).json()) as any).machines.find((m: any) => m.title === 'Shed'), 'Shed')).id }); assert.ok(p.ok, p.error);
  f = await fence('far@Shed-main', 'get'); assert.equal(f.level, 'fenced'); assert.ok(f.doors.every((d: any) => d.shut));
  assert.deepEqual(await shell(far, 'far@Shed-main'), LOCKED, 'a shell over there is behind the fence there');
  assert.equal((await fence('far@Shed-main', 'set', { level: 'open' })).level, 'open'); assert.equal((await shell(far, 'far@Shed-main')).fence, 'open'); assert.equal((await fence('old@Shed-main', 'get')).level, 'open');
  console.log('THERE OK');

  paseo('here', DIR, 'plugin', 'disable', 'bakery-fence');
  f = await fence('neu-main', 'get'); assert.deepEqual([f.down, f.level], [true, 'fenced']); assert.match((await post('fence', { id: 'neu-main', op: 'set', level: 'open' })).error, /does not run/);
  assert.deepEqual(await shell(neu), LOCKED, 'the desk\'s own shells do not need it');
  paseo('here', DIR, 'plugin', 'enable', 'bakery-fence'); assert.equal((await fence('neu-main', 'get')).down, false);
  console.log('DOWN OK');

  const file = join(DIR, 'app', 'desk', 'door.json'), pass = () => JSON.parse(readFileSync(file, 'utf8')).key;
  assert.equal((await get('/live/state')).status, 200); key = pass(); assert.equal((await get('/live/state')).status, 200); key = '';
  assert.equal((await get('/live/state')).status, 403); assert.deepEqual(Object.keys(await (await get('/live/mac')).json() as object), ['pid']); assert.equal((await post('answer', { id: 'x' })).error, 'Open Bakery OS');
  desk!.kill(); await until(async () => !(await fetch(B).catch(() => null)), 'the desk to end'); await startDesk();
  assert.equal((await get('/live/state')).status, 403); key = pass(); assert.equal((await get('/live/state')).status, 200);
  console.log('KEY OK');
} finally {
  desk?.kill(); for (const h of ['here', 'there']) try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it did not start */ }
  await nap(500); rmSync(DIR, { recursive: true, force: true });
}
process.exit(process.exitCode ?? 0);
