// A throwaway engine with the plugin and a desk on it, and toys in place of Lima, Seatbelt and ssh: a test machine from the page to its shell and back. Opened by the page, its tab here and the way another machine's desk asks for it,
// used and refused through the chats' own tool, a try, its end by the page, with its chat and with its engine. The real machine is desk/test-machine/trial.sh, which runs this too. Engine on 48505, desk on 48507. node desk/e2e/test-machine.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-tests-'))), PORT = 48507, ENGINE = 48505, B = `http://127.0.0.1:${PORT}`, HOME = join(DIR, 'here'), SHOP = join(DIR, 'files', 'shop');
for (const p of [PORT, ENGINE]) if (await fetch(`http://127.0.0.1:${p}`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error(`Port in use ${p}`);
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
const env = { ...process.env, PASEO_HOME: HOME }, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string, s = 60): Promise<NonNullable<T>> { for (const end = Date.now() + s * 1000; Date.now() < end; await nap(200)) { const v = await f().catch(() => null); if (v) return v; } throw new Error(`Timed out waiting for ${what}`); }
const paseo = (cwd: string, ...a: string[]) => execFileSync('paseo', a, { cwd, env, timeout: 120000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const start = () => paseo(DIR, 'daemon', 'start', '--home', HOME, '--timeout', '90'), halt = () => { try { paseo(DIR, 'daemon', 'stop', '--home', HOME); } catch { /* it was not running */ } };
const get = async (p: string): Promise<any> => (await fetch(B + p)).json(), post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
// a program that calls the tool with what it is told, and says what came back
const TOY = `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto'; import { readFileSync } from 'node:fs';
const at = new Map(), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
async function call(servers, name, args) {
  for (const s of servers) {
    if (!s.url) continue;
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...Object.fromEntries((s.headers ?? []).map((h) => [h.name, h.value])) };
    const rpc = async (method, params, id) => { const r = await fetch(s.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(id ? { id } : {}) }) }), sid = r.headers.get('mcp-session-id'); if (sid) headers['mcp-session-id'] = sid;
      const t = await r.text(); if (!id) return null; if (!r.ok) throw new Error(String(r.status)); const line = t.trimStart().startsWith('{') ? t : t.split('\\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).find((l) => l.includes('"id"')); return JSON.parse(line).result; };
    await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'toy', version: '1' } }, 1); await rpc('notifications/initialized', {});
    const tool = (await rpc('tools/list', {}, 2)).tools.find((t) => t.name.endsWith(name)); if (!tool) continue;
    return (await rpc('tools/call', { name: tool.name, arguments: args }, 3)).content.map((c) => c.text ?? '').join('');
  }
  return 'NO TOOL';
}
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId;
  let result = { stopReason: 'end_turn' };
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: { loadSession: true, mcpCapabilities: { http: true } } };
  else if (m.method === 'session/new' || m.method === 'session/load') { result = { sessionId: sessionId ?? randomUUID(), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Ask' }] }, models: { currentModelId: 'm', availableModels: [{ modelId: 'm', name: 'M' }] } }; at.set(result.sessionId, m.params); }
  else if (m.method === 'session/prompt') {
    const text = m.params.prompt.map((p) => p.text ?? '').join(''), say = (t) => send({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: t } } } });
    if (text.startsWith('call ')) { const n = text.slice(5).trim(), { tool = 'bakery_test', ...args } = JSON.parse(readFileSync(import.meta.dirname + "/" + n + ".json", "utf8")); say('SAID' + n + ' ' + Buffer.from(await call(at.get(sessionId).mcpServers, tool, args).catch((e) => 'FAILED ' + e.message)).toString('base64') + ' END'); } else say('ready');
  }
  if (m.id != null) send({ id: m.id, result }); });`;
// The toys: a machine is a folder, its programs are this Mac's, and nothing is downloaded. They are written into the copy of the plugin that this engine runs, and into nothing else.
const BIN = join(DIR, 'bin'), toy = (n: string, text: string) => { writeFileSync(join(BIN, n), '#!/bin/sh\n' + text); chmodSync(join(BIN, n), 0o755); };
function toys() {
  mkdirSync(BIN);
  toy('limactl', `for x; do :; done; L=$LIMA_HOME\ncase "$2" in\ncreate) n=\${3#--name=}; mkdir -p "$L/$n"; echo a > "$L/$n/lima.yaml" ;;\nclone) cp -R "$L/$4" "$L/$5" ;;\nstart) sleep 1; /bin/sleep 600 > /dev/null 2>&1 & echo $! > "$L/$x/ha.pid" ;;
delete) [ -e "$L/$x/lima.yaml" ] || exit 1; [ -e "$L/$x/ha.pid" ] && kill $(cat "$L/$x/ha.pid"); rm -rf "$L/$x" ;;\nesac; exit 0`);
  toy('seat', 'shift 2; while [ "$1" = -D ]; do shift 2; done; exec "$@"'); toy('timeout', 'shift 3; exec "$@"');
  toy('ssh', `p=; for x; do [ "$p" = -p ] && g=${DIR}/m$x; p=$x; done; mkdir -p "$g"; cd "$g"; [ "$x" = 'sudo sh' ] && { cat > /dev/null; exit; }\nexec /usr/bin/env -i HOME="$g" SHELL=/bin/sh TERM=xterm PATH=${BIN}:/usr/bin:/bin /bin/sh -c "$x"`);
  const f = join(HOME, 'bakery-fence/plugin/server/testmachine.ts'), was = readFileSync(f, 'utf8'), now = was.replace('fenced = f; how = h; }', `fenced = f; how = { limactl: '${BIN}/limactl', seat: '${BIN}/seat', ssh: '${BIN}/ssh', free: async () => ({ ram: 16, room: 200 }), arm: true }; }`);
  assert.notEqual(now, was, 'the toys are in'); writeFileSync(f, now); paseo(DIR, 'plugin', 'reload', 'bakery-fence');
}
let desk: ChildProcess | undefined;
try {
  mkdirSync(SHOP, { recursive: true }); mkdirSync(join(DIR, 'desk')); mkdirSync(HOME); writeFileSync(join(DIR, 'toy.mjs'), TOY);
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE}`, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, join(DIR, 'toy.mjs')] } } } }));
  writeFileSync(join(SHOP, 'install.sh'), 'echo installed\n');
  execFileSync('sh', ['-c', 'git init -q -b main && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: SHOP });
  start(); paseo(SHOP, 'project', 'create', '.'); process.env.PASEO_HOME = HOME; await setup({ home: HOME, desk: { port: PORT, data: join(DIR, 'desk') } }); delete process.env.PASEO_HOME;
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env, DESK_TEST: '1', PORT: String(PORT), PASEO_WS: String(ENGINE), DESK_FILES: join(DIR, 'desk'), DESK_JOBS: join(DIR, 'none') } });
  await until(async () => (await get('/live/kinds')).some((k: any) => k.runtime === 'toy') && (await get('/live/state')).projects.some((p: any) => p.id === 'shop'), 'the desk with its project', 90);
  const made = await post('start', { project: 'shop', space: 'shop-main', runtime: 'toy', model: 'm', mode: 'default', title: 'Tries it', text: 'hello' }); assert.ok(made.ok, JSON.stringify(made)); const id = made.data.id as string;
  await until(async () => { const c = await get(`/live/chat?id=${id}`); return !c.working && JSON.stringify(c).includes('ready'); }, 'the chat');
  let n = 0;
  const ask = async (args: object): Promise<string> => { const k = ++n; writeFileSync(join(DIR, `${k}.json`), JSON.stringify(args)); const r = await post('send', { id, text: `call ${k}` }); assert.ok(r.ok, JSON.stringify(r));
    return Buffer.from(await until(async () => { const c = await get(`/live/chat?id=${id}`); return !c.working && new RegExp(`SAID${k} (\\S*) END`).exec(JSON.stringify(c.entries))?.[1]; }, `answer ${k}`), 'base64').toString(); };
  toys(); await until(async () => (await post('term', { op: 'test', do: 'look', space: 'shop-main' })).data?.rows[0].off === false, 'the plugin with its toys');
  const term = (b: object) => post('term', b), test = (b: object) => term({ op: 'test', space: 'shop-main', ...b }), open = async () => (await test({ do: 'look' })).data.open as any[], ready = () => until(async () => (await open())[0]?.ready, 'a machine that is ready');
  const evs: any[] = [], ac = new AbortController(); void fetch(`${B}/live/term`, { headers: { Origin: B }, signal: ac.signal }).then(async (r) => { let buf = ''; for await (const c of r.body as any) { buf += Buffer.from(c).toString(); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); if (l.startsWith('data: ')) evs.push(JSON.parse(l.slice(6))); } } }).catch(() => { /* closed */ });
  const text = (id: string) => evs.filter((e) => e.id === id && e.d).map((e) => Buffer.from(e.d, 'base64').toString()).join('');

  // what is no kind, no space or no machine of that space starts nothing, and never a shell of this Mac
  const tab = (id: string, machine: string) => term({ op: 'open', id, test: machine, place: 'shop-main', cwd: SHOP, cols: 80, rows: 24 });
  for (const r of [await test({ do: 'open', kind: 'windows' }), await test({ do: 'rm' }), await test({ do: 'look', space: 'nowhere-main' }), await test({ do: 'end', test: '--all' }), await tab('shop-main/p0:t1', 't-0123abcd'), await tab('shop-main/p0:t1', 'x')]) { assert.equal(r.ok, false, JSON.stringify(r)); assert.ok(r.error.length < 60, r.error); }
  for (const [args, said] of [[{ do: 'end' }, /^No test machine/], [{ do: 'run', kind: 'windows', command: 'ls' }, /^kind is/], [{ do: 'run' }, /^command is missing/], [{ do: 'try', repo: 'http://x/y', command: 'ls' }, /^repo is the https/], [{ do: 'run', command: 'ls', name: 'x' }, /^No such field: name/]] as const) assert.match(await ask(args), said);
  assert.equal(existsSync(join(DIR, 'desk', 'shells.sock')), false); assert.deepEqual(await open(), []); console.log('refused: ok');

  // opened by the page; its tab; a command of a chat in it; a chat does not end what the owner opened
  const o = await test({ do: 'open', kind: 'linux' }); assert.ok(o.ok, o.error); assert.equal((await test({ do: 'open', kind: 'linux' })).error, 'This space has a test machine already');
  const t1 = 'shop-main/p1:t1', r1 = await tab(t1, o.data.id); assert.ok(r1.ok, r1.error); await ready(); await nap(1500); await term({ op: 'in', id: t1, d: 'echo in-$((40+2)) $PWD\r' }); await until(async () => /in-42 \S*\/m\d+/.test(text(t1)), 'the shell of the machine in its tab');
  assert.match(await ask({ do: 'run', command: 'echo hi; exit 4' }), /^Exit code 4\.[^]*\nhi$/); assert.match(await ask({ do: 'end' }), /theirs to end/); console.log('tab and command: ok');

  // its tab as another machine's desk asks for it (far-term.ts): a terminal of this engine with that name. A fence has no room for the engine's own terminals
  const far = (id: string) => { try { return String(Object.entries(JSON.parse(paseo(SHOP, 'terminal', 'create', '--cwd', SHOP, '--name', `Test machine ${id}`, '--json', '--home', HOME))).find(([k]) => /^(id|terminalId)$/.test(k))?.[1]); } catch (e) { return `no: ${(e as any).stderr}`; } };
  assert.match(far('t-0123abcd'), /^no: /); const f1 = far(o.data.id);
  if (process.env.BAKERY_FENCE && /socket path/.test(f1)) console.log('the tab from another machine: not tried inside a fence');
  else { assert.doesNotMatch(f1, /^no: |undefined/); await nap(2500); paseo(SHOP, 'terminal', 'send-keys', f1, 'echo far-$((40+3)) $PWD', 'Enter', '--home', HOME); await until(async () => /far-43 \S*\/m\d+/.test(paseo(SHOP, 'terminal', 'capture', f1, '--home', HOME).replace(/\n/g, '')), 'the shell of the machine, asked for from another one'); console.log('the tab from another machine: ok'); }

  // its end by the page, a try, and one that a chat opened: its tab is wanted once, and it goes with its chat
  await term({ op: 'in', id: t1, d: 'exit\r' }); await until(async () => evs.some((e) => e.id === t1 && e.code !== undefined), 'its shell left, the end of its tab', 20); assert.ok((await test({ do: 'end', test: o.data.id })).ok); assert.deepEqual(await open(), []);
  const tried = await ask({ do: 'try', command: 'sh install.sh; exit 7' }); assert.match(tried, /^Exit code 7\. Fresh Linux test machine, commit [0-9a-f]{10}\. It is gone now\.[^]*\ninstalled$/); assert.deepEqual(await open(), []); console.log('end and try: ok');
  assert.match(await ask({ do: 'open' }), /is ready/); const want = await until(async () => { const l = (await get('/live/state')).opens; return l?.length && l[0]; }, 'its tab is wanted', 30); assert.deepEqual([want.chat, want.test, want.doc], [id, true, (await open())[0].id]); assert.ok((await post('opened', { id: want.id, at: 'tab' })).data);
  paseo(SHOP, 'archive', id); await until(async () => !(await open()).length, 'its end with its chat'); console.log('with its chat: ok');

  const left = () => readdirSync(join(HOME, 'bakery-test')).filter((n) => n.startsWith('t-')); assert.ok((await test({ do: 'open', kind: 'linux' })).ok); await ready(); assert.equal(left().length, 1); halt(); await until(async () => !left().length, 'its end with the engine', 30); assert.ok(readdirSync(join(HOME, 'bakery-test')).includes('clean-linux')); ac.abort();
  console.log('TESTS OK');
} finally { desk?.kill(); halt(); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
