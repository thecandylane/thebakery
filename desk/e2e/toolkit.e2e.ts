// Two throwaway engines, one connected to the other, and a desk on the first: the Toolkit's list for each machine and for each project, asked of the real claude and codex of this Mac, but with settings of
// their own that hold planted keys. No key comes out, nothing of one project shows in another, and the terminal the list was read through is gone again.
// No agent is started. Engines on 47981 and 47982, desk on 47983. node desk/e2e/toolkit.e2e.ts [stay]   stay: only starts it all for a look, until ctrl-c
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-toolkit-'))), PORT = '47983', B = `http://127.0.0.1:${PORT}`, KEY = 'PLANTEDKEY', at = (h: string, ...p: string[]) => join(DIR, h, ...p);
const env = (h: string) => ({ ...process.env, PASEO_HOME: at(h, 'paseo'), CLAUDE_CONFIG_DIR: at(h, 'claude'), CODEX_HOME: at(h, 'codex') });
const paseo = (h: string, cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }) || 'null');
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 90): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(400); } };
const text = async (p: string) => (await fetch(B + p)).text(), halt = (h: string) => { try { execFileSync('paseo', ['daemon', 'stop', '--home', at(h, 'paseo')], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it is down */ } };
let desk: ReturnType<typeof spawn> | null = null;
try {
  for (const [h, port] of [['here', '47981'], ['there', '47982']] as const) {
    for (const d of ['paseo', 'claude', 'codex', 'shop', 'other']) mkdirSync(at(h, d), { recursive: true });
    writeFileSync(at(h, 'paseo', 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } }));
    writeFileSync(at(h, 'codex', 'config.toml'), `[mcp_servers.${h}-db]\ncommand = "echo"\nargs = ["--key", "${KEY}1"]\nenv = { TOKEN = "${KEY}2" }\n[mcp_servers.${h}-web]\nurl = "https://example.invalid/mcp?key=${KEY}3"\nenabled = false\n`);
    writeFileSync(at(h, 'shop', '.mcp.json'), JSON.stringify({ mcpServers: { [`${h}-shop`]: { type: 'http', url: `https://example.invalid/mcp?key=${KEY}4` } } }));
    mkdirSync(at(h, 'shop', '.claude', 'skills', `${h}-bake`), { recursive: true });
    writeFileSync(at(h, 'shop', '.claude', 'skills', `${h}-bake`, 'SKILL.md'), `---\nname: ${h}-bake\ndescription: Bakes the ${h} shop\n---\nBake.\n`);
    execFileSync('claude', ['mcp', 'add', `${h}-pg`, '-s', 'user', '-e', `TOKEN=${KEY}5`, '--', 'echo', '--key', `${KEY}6`], { cwd: at(h, 'other'), env: env(h), stdio: 'ignore' });
    for (const d of ['shop', 'other']) execFileSync('sh', ['-c', 'git init -q && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first --allow-empty'], { cwd: at(h, d) });
  }
  await Promise.all(['here', 'there'].map((h) => new Promise<void>((ok, no) => spawn('paseo', ['daemon', 'start', '--home', at(h, 'paseo'), '--timeout', '90'], { env: env(h), stdio: 'ignore' }).on('close', (c) => (c ? no(new Error(`${h} did not start`)) : ok())))));
  for (const h of ['here', 'there']) for (const d of ['shop', 'other']) paseo(h, at(h, d), 'project', 'create', '.');
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:47982', '--label', 'Shed');
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', PORT, PASEO_WS: '47981', DESK_FILES: at('here', 'desk') } });
  const shed = await until(async () => { const s = JSON.parse(await text('/live/state')), m = s.machines.find((x: any) => x.title === 'Shed'); return m?.online && s.projects.some((p: any) => p.id === 'shop@Shed') && s.projects.some((p: any) => p.id === 'shop') && m.id as string; }, 'both machines and their projects');

  assert.equal(JSON.parse(await text(`/live/toolkit?machine=${shed}`)).error, 'Open a space there first', 'no space there: it says so, and makes none');
  paseo('there', at('there', 'other'), 'workspace', 'create', '--isolation', 'local');
  if (process.argv[2] === 'stay') { console.log(`${B}/ ${DIR}`); await new Promise((r) => process.on('SIGINT', r).on('SIGTERM', r)); throw new Error('stopped'); }
  const said: string[] = [];
  const list = async (machine: string, project = '') => {
    const t = Date.now(), raw = await text(`/live/toolkit?${new URLSearchParams({ machine, project })}`), v = JSON.parse(raw); said.push(raw);
    assert.ok(v.items, `${machine} ${project}: ${v.error}`); console.log(`${project || machine}: ${v.items.length} in ${Date.now() - t} ms, gaps ${JSON.stringify(v.gaps)}`);
    return Object.assign((name: string, by: string) => v.items.find((i: any) => i.name === name && i.by === by), { all: v.items as any[] });
  };
  for (const [h, m, o, tail] of [['here', 'laptop', 'there', ''], ['there', shed, 'here', '@Shed']] as const) {
    const all = await list(m), shop = await list(m, `shop${tail}`), other = await list(m, `other${tail}`);
    for (const l of [all, shop, other]) {
      assert.equal(l(`${h}-db`, 'codex')?.state, 'on'); assert.equal(l(`${h}-web`, 'codex')?.state, 'off'); assert.ok(['failed', 'not checked'].includes(l(`${h}-pg`, 'claude')?.state), 'echo is no connector, and a folder nobody trusted is not tried');
      assert.ok(!l.all.some((i) => i.name.startsWith(`${o}-`)), 'nothing of the other machine');
    }
    assert.deepEqual([shop(`${h}-shop`, 'claude')?.state, shop(`${h}-shop`, 'claude')?.here], ['waits', true], "the project's own connector, not approved yet");
    assert.equal(shop(`${h}-bake`, 'claude')?.kind, 'skill', "the project's own skill"); assert.equal(shop(`${h}-bake`, 'claude').here, true);
    for (const l of [all, other]) assert.ok(!l(`${h}-shop`, 'claude') && !l(`${h}-bake`, 'claude'), 'nothing of one project outside it');
    assert.ok(!other.all.some((i) => i.here), 'the other project has nothing of its own');
  }
  assert.ok(!said.join().includes(KEY), 'no key comes out'); assert.ok(!said.join().includes('example.invalid'), 'nor an address');
  assert.equal(JSON.parse(await text('/live/toolkit?machine=laptop&project=shop@Shed')).error, 'It is not on the desk any more', 'a project is asked for on its own machine only');
  for (const h of ['here', 'there']) for (const f of readdirSync(at(h, 'paseo'), { recursive: true, withFileTypes: true })) if (f.isFile() && /\.log$/.test(f.name)) assert.ok(!readFileSync(join(f.parentPath, f.name), 'utf8').includes(KEY), `no key in ${f.name}`);
  await until(async () => { const l = paseo('there', DIR, 'terminal', 'ls', '--all'); return Array.isArray(l) && l.length === 0; }, 'no terminal left there', 15);
  console.log('TOOLKIT OK');
  halt('there');
  const gone = await until(async () => { const v = JSON.parse(await text(`/live/toolkit?machine=${shed}&fresh=1`)); return v.error === 'Shed is away' && v; }, 'a machine that is away says so', 60);
  assert.equal(gone.error, 'Shed is away'); console.log('AWAY OK');
} finally { desk?.kill(); halt('here'); halt('there'); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
process.exit(0);
