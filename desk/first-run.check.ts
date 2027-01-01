// node --test desk/first-run.check.ts: when the guide of the first run may come up, what it keeps, what each program's own word means, the practice project, keep and throw away, and each failure's sentence. No engine: a stand-in.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { worktreeAdd, worktreeRemove } from '../node/git.ts';
import { GetError } from './engine-get.ts';
import { firstRun, KNOWN, looksNew, TROUBLE, troubleOf, type Agent, type Deps } from './first-run.ts';

const TOP = realpathSync(mkdtempSync(join(tmpdir(), 'first-run-'))); let n = 0;
// The engine's own git stands first on the PATH there, and in a fence nothing may start it: node stops at it where a shell goes on to the next.
process.env.PATH = (process.env.PATH ?? '').split(':').filter((d) => !d.endsWith('/bakery-fence/outside')).join(':');
Object.assign(process.env, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' });   // a machine whose git knows nobody
after(() => rmSync(TOP, { recursive: true, force: true }));
const free = () => new Promise<number>((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => ok(port)); }); });
const sh = (at: string, ...a: string[]) => execFileSync('git', ['-C', at, ...a], { encoding: 'utf8' }).trim();
function bench(more: Partial<Deps> = {}, lay: (data: string) => void = () => {}) {   // lay: what is in its folder before its first start
  const home = join(TOP, `h${++n}`), data = join(home, 'desk'); mkdirSync(data, { recursive: true }); lay(data);
  const w = { up: true, projects: [] as { id: string; path: string; machine: string }[], agents: [] as Agent[], said: { claude: [0, '{"loggedIn":true,"email":"x@y.z","orgName":"Secret Org"}'], codex: [1, 'Not logged in'] } as Record<string, [number, string]>, here: ['claude', 'codex', 'git'], toy: {} as Record<string, unknown>, started: [] as object[], picked: '', used: [] as string[] };
  const d: Deps = {
    data, home, state: async () => { if (!w.up) throw new Error('no engine'); return w; }, installed: () => true, wake() {}, dialog: true, slots: { claude: 'anthropic', codex: 'openai' },
    ready: async () => ['claude', 'codex'].map((runtime) => ({ runtime, label: runtime })), keys: async () => [], useKey: async (slot, path) => { w.used.push(`${slot} ${path}`); }, fence: async () => {},
    add: async (path) => { w.projects.push({ id: `p${w.projects.length}`, path, machine: 'laptop' }); return { id: w.projects.at(-1)!.id }; }, clone: async () => { throw new Error('repository not found'); }, ask: async () => w.picked,
    space: async (project, name) => { const { path } = await worktreeAdd(w.projects.find((p) => p.id === project)!.path, name); return { id: path, path }; }, unspace: async (project, space) => { await worktreeRemove(w.projects.find((p) => p.id === project)!.path, space, true); },
    start: async (o) => { w.started.push(o); w.agents.push({ id: 'chat', working: true, asks: [] }); return 'chat'; }, archive: async () => { w.agents = []; },
    say: async (bin, args) => { const [code, out] = w.said[bin.split('/').at(-1)!] ?? [0, '']; return { code, out: args[0] === '-p' ? '' : out }; }, bin: (cmd) => (w.here.includes(cmd) ? `/x/${cmd}` : ''), toy: () => w.toy, ...more,
  };
  return { w, data, home, f: firstRun(d), again: () => firstRun(d) };
}
const step = async (f: ReturnType<typeof firstRun>, op: string, more = {}) => { const r = await f.act({ op, ...more }); assert.equal(r.ok, true, r.trouble?.text); return r.data as any; };

test('it comes up on an empty Bakery only', async () => {
  const a = bench(); assert.equal((await a.f.get()).show, true);
  const used = (lay: (data: string) => void) => bench({}, lay), held = (make: (w: typeof a.w) => unknown) => { const b = bench(); make(b.w); return b; };
  for (const b of [held((w) => w.projects.push({ id: 'p', path: '/p', machine: 'laptop' })), held((w) => w.agents.push({ id: 'x', working: false, asks: [] })),
    used((d) => writeFileSync(join(d, 'baker.json'), '{}')), used((d) => { mkdirSync(join(d, 'events')); writeFileSync(join(d, 'events/2026-12.jsonl'), 'x'); }),
    used((d) => { mkdirSync(join(d, 'uploads')); writeFileSync(join(d, 'uploads/a.png'), 'x'); }), used((d) => writeFileSync(join(d, 'something new.json'), '{}'))]) {
    assert.equal((await b.f.get()).show, false);
    b.w.projects = []; b.w.agents = []; assert.deepEqual([(await b.f.get()).show, await b.f.hello()], [false, false], 'decided for good, though all of it went away');
  }
  const old = bench(); assert.equal((await old.f.get(true)).show, false, 'this browser has settings of a Bakery');
  const late = bench(); for (const f of ['sidebar.json', 'browsers.json', 'never-stop.json']) writeFileSync(join(late.data, f), '{}'); mkdirSync(join(late.data, 'bin')); writeFileSync(join(late.data, 'bin/smc'), 'x');
  assert.deepEqual([(await late.again().get()).show, (await late.f.get(true)).show], [true, true], 'what the desk laid there since its first start, over a restart, is no use of it, and neither are the settings its own page kept');
  const bad = bench(); writeFileSync(join(bad.data, 'first.json'), '{'); assert.equal((await bad.f.get()).show, false, 'a book that cannot be read shows nothing');
});
test('an engine that does not answer decides nothing', async () => {
  const b = bench(); b.w.up = false; const g = await b.f.get(); assert.deepEqual([g.show, g.engine, await b.f.hello()], [true, 'starting', false]);
  await step(b.f, 'step', { step: 'ai' }); mkdirSync(join(b.data, 'events')); writeFileSync(join(b.data, 'events/2026-12.jsonl'), 'x'); const again = await b.again().get(true); assert.deepEqual([again.show, again.step], [true, 'ai'], 'its own presses are no use of the Bakery, and its place is kept');
  const e = bench(); e.w.up = false; await e.f.get(); await step(e.f, 'step', { step: 'ai' }); e.w.up = true; const now = await e.f.get(); assert.deepEqual([now.show, now.step, await e.f.hello(), now.fresh], [true, 'ai', true, true], 'the engine came and holds nothing: it goes on there');
  b.w.up = true; b.w.projects.push({ id: 'p', path: '/p', machine: 'laptop' }); assert.equal((await b.f.get()).show, false, 'it had projects after all');
  const u = bench({}, (d) => writeFileSync(join(d, 'sidebar.json'), '{}')); u.w.up = false; assert.equal((await u.f.get()).show, false, 'one in use never sees it, engine or not');
  const h = bench({ state: () => new Promise(() => {}), patience: 50 }); assert.deepEqual([(await h.f.get()).show, (await h.f.get()).engine], [true, 'starting'], 'one that hangs does not hold the page');
  const m = bench({ installed: () => false }); m.w.up = false; assert.equal(((await m.f.get()).trouble as any).what, 'engine');
});
test('an app that can bring the engine fetches it after Start, never before, and each trouble has its way on', async () => {
  let how: { of: number; error?: unknown } | null = null, begun = 0, here = false; const own = { mine: () => here, how: () => how, start: () => { begun++; how = { of: 0 }; } }, toy: Record<string, unknown> = {};
  const b = bench({ own, installed: () => here, toy: () => toy }); b.w.up = false; let g = await b.f.get(); assert.deepEqual([g.show, g.engine, begun], [true, 'fetching', 0], 'Hello alone fetches nothing');
  toy.room = false; await step(b.f, 'step', { step: 'ai' }); g = await b.f.get(); assert.deepEqual([(g.trouble as any).what, (g.trouble as any).go, begun], ['room', 'engine', 0]); toy.room = true;
  g = await b.f.get(); assert.deepEqual([g.engine, g.of, g.trouble, begun], ['fetching', 0, null, 1]); how = { of: 0.4 }; g = await b.f.get(); assert.deepEqual([g.of, begun], [0.4, 1], 'once');
  for (const [e, what] of [[new GetError('net', 'x'), 'net'], [new GetError('sum', 'x'), 'file'], [new Error('ENOSPC: no space left on device'), 'room']] as const) { how = { of: 0.4, error: e }; g = await b.f.get(); assert.deepEqual([(g.trouble as any).what, (g.trouble as any).go, begun], [what, 'engine', 1], 'it waits for the press'); }
  await step(b.f, 'engine'); assert.equal(begun, 2); how = null; here = true; g = await b.f.get(); assert.deepEqual([g.engine, g.mine, g.trouble], ['starting', true, null]); b.w.up = true; g = await b.f.get(); assert.deepEqual([g.show, g.engine, g.step, g.of], [true, 'up', 'ai', undefined]);
});
test('a program says itself whether somebody is signed in, and only that goes on', async () => {
  const b = bench(), list = async () => Object.fromEntries((await step(b.f, 'programs')).map((p: any) => [p.id, p.state]));
  assert.deepEqual(await list(), { claude: 'in', codex: 'out', antigravity: 'missing', copilot: 'missing' });
  assert.ok(!/x@y|Secret/.test(JSON.stringify(await b.f.act({ op: 'programs' }))));
  b.w.said.claude = [1, '{"loggedIn":false}']; b.w.said.codex = [1, 'Error: Operation not permitted']; assert.deepEqual([(await list()).claude, (await list()).codex], ['out', 'here'], 'no answer is not a no');
  b.w.said.claude = [0, 'who knows']; assert.equal((await list()).claude, 'here');
  assert.equal((await b.f.act({ op: 'use', ai: 'antigravity' })).trouble!.what, 'sign');
  for (const k of KNOWN) assert.ok(k.page.startsWith('https://') && !k.ask?.some((x) => /cred|token|cat/.test(x)));
});
test('a key that is there counts, and its project goes on it', async () => {
  const b = bench({ keys: async () => [{ slot: 'openai', held: true }] }); await b.f.get(); assert.equal((await step(b.f, 'programs')).find((p: any) => p.id === 'codex').state, 'key');
  await step(b.f, 'use', { ai: 'codex' }); await step(b.f, 'work', { kind: 'practice' }); assert.match(b.w.used[0]!, /^openai .*corner-bakery$/);
});
test('all the way: practice project, a task in its own space, the question, the change, kept', async () => {
  const b = bench(); await b.f.get(); await step(b.f, 'use', { ai: 'claude' }); await step(b.f, 'work', { kind: 'practice' });
  const main = b.w.projects[0]!.path; assert.equal(main, join(b.home, 'Bakery/corner-bakery')); assert.equal(sh(main, 'status', '--porcelain'), ''); assert.equal((await b.f.get()).step, 'task');
  await step(b.f, 'task', { text: 'Bread please', title: 'Bread' }); await step(b.f, 'task', { text: 'Bread please' }); assert.equal(b.w.started.length, 1, 'pressed twice, started once');
  assert.equal((await b.f.get()).live, 'works'); b.w.agents[0]!.asks = [{}]; assert.equal((await b.f.get()).live, 'asks');
  const f2 = b.again(), g = await f2.get(); assert.deepEqual([g.show, g.step, g.live], [true, 'task', 'asks'], 'after a crash it is where it was');
  const root = JSON.parse(readFileSync(join(b.data, 'first.json'), 'utf8')).root; assert.notEqual(root, main);
  writeFileSync(join(root, 'index.html'), readFileSync(join(root, 'index.html'), 'utf8').replace('Ask us in the shop.', 'Rye, 4.20')); writeFileSync(join(root, 'new page.html'), 'x\n'); b.w.agents[0] = { id: 'chat', working: false, asks: [] };
  const look = await f2.get(); assert.equal(look.live, 'look'); assert.deepEqual((look.changes as any[]).map((c) => [c.file, c.plus, c.minus]), [['index.html', 1, 1], ['new page.html', 1, 0]]); assert.match(String(look.diff), /\+.*Rye, 4\.20/);
  assert.ok(!readFileSync(join(main, 'index.html'), 'utf8').includes('Rye'), 'the project is as it was until it is kept');
  await step(f2, 'keep'); assert.ok(readFileSync(join(main, 'index.html'), 'utf8').includes('Rye')); assert.equal(sh(main, 'log', '-1', '--format=%s|%an'), 'Bread|The Bakery');
  const end = await f2.get(); assert.deepEqual([end.step, end.end, end.files, end.usage], ['done', 'kept', 2, null]);
  await step(f2, 'usage', { yes: true }); assert.equal((await f2.get()).usage, true); await step(f2, 'usage', {}); assert.equal((await f2.get()).usage, false);
  await step(f2, 'close'); assert.deepEqual([(await f2.get()).show, await f2.hello()], [false, true]); await step(f2, 'phone'); assert.equal(await f2.hello(), false);
  const skip = bench(); await skip.f.get(); assert.equal((await step(skip.f, 'work', { kind: 'practice' })).step, 'done', 'a project and no AI: nothing to start');
  await step(f2, 'open'); assert.deepEqual([(await f2.get()).show, (await f2.get()).step], [true, 'hello']);
});
test('thrown away: the project is as before, and what was made waits in the Trash', async () => {
  const b = bench(); await b.f.get(); await step(b.f, 'use', { ai: 'claude' }); await step(b.f, 'work', { kind: 'practice' }); await step(b.f, 'task', { text: 'x' });
  const { root, path } = JSON.parse(readFileSync(join(b.data, 'first.json'), 'utf8')), was = sh(path, 'rev-parse', 'HEAD'); writeFileSync(join(root, 'a.txt'), 'a'); b.w.agents[0]!.working = false; await b.f.get();
  await step(b.f, 'drop'); assert.ok(!existsSync(root)); assert.equal(sh(path, 'rev-parse', 'HEAD'), was); assert.equal((await b.f.get()).end, 'dropped');
});
test('a change of the owner in the way is never written over', async () => {
  const b = bench(); await b.f.get(); await step(b.f, 'use', { ai: 'claude' }); await step(b.f, 'work', { kind: 'practice' }); await step(b.f, 'task', { text: 'x' });
  const { root, path } = JSON.parse(readFileSync(join(b.data, 'first.json'), 'utf8')); writeFileSync(join(root, 'README.md'), 'theirs\n'); writeFileSync(join(path, 'README.md'), 'mine\n'); b.w.agents[0]!.working = false;
  assert.equal((await b.f.act({ op: 'keep' })).trouble!.what, 'merge'); assert.equal(readFileSync(join(path, 'README.md'), 'utf8'), 'mine\n');
  sh(path, '-c', 'user.name=a', '-c', 'user.email=a@b', 'commit', '-qam', 'mine'); assert.equal((await b.f.act({ op: 'keep' })).trouble!.what, 'merge'); assert.equal(readFileSync(join(path, 'README.md'), 'utf8'), 'mine\n'); assert.equal(sh(path, 'status', '--porcelain'), '', 'nothing half joined');
  await step(b.f, 'looked');
});
test('a folder with no git: asked first, then its first version', async () => {
  const b = bench(), own = join(b.home, 'mine'); mkdirSync(own); writeFileSync(join(own, 'a.txt'), 'a'); b.w.picked = own; await b.f.get(); await step(b.f, 'use', { ai: 'claude' });
  assert.equal((await b.f.act({ op: 'work', kind: 'folder' })).trouble!.what, 'nogit'); assert.ok(!existsSync(join(own, '.git'))); await step(b.f, 'gitstart'); assert.equal(sh(own, 'log', '-1', '--format=%s'), 'Start'); assert.equal((await b.f.get()).step, 'task');
  const c = bench(); await c.f.get(); assert.equal(await step(c.f, 'work', { kind: 'folder' }), null, 'cancelled: nothing happened');
  const h = bench(); h.w.picked = h.home; await h.f.get(); await h.f.act({ op: 'work', kind: 'folder' }); assert.equal((await h.f.act({ op: 'gitstart' })).trouble!.what, 'big', 'never the whole home folder');
});
test('each failure has its sentence and one way on', async () => {
  const b = bench(); await b.f.get(); await step(b.f, 'use', { ai: 'claude' }); const what = async (q: object) => (await b.f.act(q)).trouble?.what;
  b.w.toy = { net: false }; assert.equal(await what({ op: 'login', ai: 'codex' }), 'net'); assert.equal(await what({ op: 'work', kind: 'address', url: 'https://github.com/a/b' }), 'net');
  b.w.toy = { git: false }; assert.equal(await what({ op: 'work', kind: 'practice' }), 'git'); b.w.toy = { room: false }; assert.equal(await what({ op: 'work', kind: 'practice' }), 'room');
  b.w.toy = {}; assert.equal(await what({ op: 'work', kind: 'address', url: 'https://github.com/a/b' }), 'address'); await step(b.f, 'work', { kind: 'practice' });
  for (const [fence, k] of [['Not started: install bubblewrap first.', 'bwrap'], ['Not started: this Linux blocks the fence. Allow user namespaces.', 'userns'], ['Not started: on Windows, run The Bakery inside WSL2.', 'windows'], ['The fence does not run', 'fence']] as const) { b.w.toy = { fence }; assert.equal(await what({ op: 'task', text: 'x' }), k); }
  b.w.toy = {}; await step(b.f, 'task', { text: 'x' });
  for (const [k, t] of Object.entries(TROUBLE)) assert.ok(t.text && t.label && /^(again|engine|paseo|sign|gitstart|looked|page:https:\/\/\S+)$/.test(t.go) && !/[—]/.test(t.text), k);
  assert.equal(troubleOf(new Error('ENOSPC: no space left on device')).what, 'room'); assert.equal((await b.f.act({ op: 'constructor' })).ok, false);
});
test('what a new desk lays there itself does not make it one in use', () => {
  const d = join(TOP, 'fresh'); mkdirSync(join(d, 'turns'), { recursive: true }); writeFileSync(join(d, 'door.key'), 'x'); assert.equal(looksNew(d), true); assert.equal(looksNew(join(TOP, 'none')), true);
  writeFileSync(join(d, 'pictures.json'), '{"chats":{}}'); assert.equal(looksNew(d), true); writeFileSync(join(d, 'pictures.json'), '{"chats":{"a":{}}}'); assert.equal(looksNew(d), false); writeFileSync(join(d, 'pictures.json'), '{"chats":{}}');
  writeFileSync(join(d, 'turns/a.json'), '{}'); assert.equal(looksNew(d), false);
});
test('a real desk on its first start finds itself new, and one with an app or settings of somebody does not', async () => {
  const ask = async (name: string, lay?: (d: string) => void) => {
    const dir = join(TOP, name), data = join(dir, 'desk'); mkdirSync(data, { recursive: true }); lay?.(data);
    const p = spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: process.env.PATH!, HOME: dir, TMPDIR: dir, SHELL: '/bin/sh', NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: data, PASEO_HOME: join(dir, 'paseo'), PASEO_BIN: join(dir, 'nothing'), PASEO_WS: String(await free()), PORT: String(await free()) } });
    try {
      const at = await new Promise<string>((ok, no) => { p.stdout.on('data', (b) => { const u = /http:\S+/.exec(String(b)); if (u) ok(u[0]); }); p.once('exit', () => no(new Error('the desk did not come'))); });
      for (const end = Date.now() + 5000; !existsSync(join(data, 'pictures.json')) && Date.now() < end;) await new Promise((r) => setTimeout(r, 50));   // it has laid its own things
      const get = async () => await (await fetch(new URL('live/first', at))).json() as any, one = await get();
      if (one.show) { await fetch(new URL('live/first', at), { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: new URL(at).origin }, body: '{"op":"step","step":"ai"}' }); await new Promise((r) => setTimeout(r, 1200)); const two = await get(); assert.deepEqual([two.show, two.step], [true, 'ai'], 'and stays so after a press'); }
      return one;
    } finally { if (p.exitCode === null) { p.kill(); await new Promise((r) => p.once('exit', r)); } }
  };
  const [a, b, c] = await Promise.all([ask('real'), ask('settings', (d) => writeFileSync(join(d, 'desk.json'), '{"jobs":"/x"}')), ask('apps', (d) => writeFileSync(join(d, 'apps.json'), '{"v":1,"apps":{"a.b":{"version":"1.0.0","on":true,"grants":[],"at":1}},"trash":[],"notes":1}'))]);
  assert.deepEqual([a.show, a.trouble?.what, b.show, c.show], [true, 'engine', false, false]);
});
