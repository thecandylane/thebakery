// A throwaway engine and a desk on it, with a toy program: a chat works with the job search through the Bakery's own tool. Off until the project is turned on, a hundred jobs at once, a proposal and the owner's yes,
// a PDF of its space, and again after the engine was started anew. The same chat and the Docs window through bakery_doc: make, read, change, and a change to the owner's own words that waits. Made-up companies only. Engine on 48501, desk on 48503. node desk/e2e/jobtool.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-jobtool-'))), PORT = 48503, ENGINE = 48501, B = `http://127.0.0.1:${PORT}`, HOME = join(DIR, 'here'), SHOP = join(DIR, 'files', 'shop');
for (const p of [PORT, ENGINE]) if (await fetch(`http://127.0.0.1:${p}`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error(`Port in use ${p}`);
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
const env = { ...process.env, PASEO_HOME: HOME }, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string, s = 60): Promise<NonNullable<T>> { for (const end = Date.now() + s * 1000; Date.now() < end; await nap(200)) { const v = await f().catch(() => null); if (v) return v; } throw new Error(`Timed out waiting for ${what}`); }
const paseo = (cwd: string, ...a: string[]) => execFileSync('paseo', a, { cwd, env, timeout: 120000, encoding: 'utf8' });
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
    if (text.startsWith('call ')) { const n = text.slice(5).trim(), { tool = 'bakery_jobs', ...args } = JSON.parse(readFileSync(import.meta.dirname + "/" + n + ".json", "utf8")); say('SAID' + n + ' ' + Buffer.from(await call(at.get(sessionId).mcpServers, tool, args).catch((e) => 'FAILED ' + e.message)).toString('base64') + ' END'); } else say('ready');
  }
  if (m.id != null) send({ id: m.id, result }); });`;
let desk: ChildProcess | undefined;
try {
  mkdirSync(SHOP, { recursive: true }); mkdirSync(join(DIR, 'desk')); mkdirSync(HOME); writeFileSync(join(DIR, 'toy.mjs'), TOY);
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE}`, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, join(DIR, 'toy.mjs')] } } } }));
  writeFileSync(join(SHOP, 'Short.pdf'), '%PDF-1.4\n%%EOF\n'); writeFileSync(join(SHOP, 'False.pdf'), '<script>1</script>'); writeFileSync(join(DIR, 'files', 'private.pdf'), '%PDF-1.4\n');
  execFileSync('sh', ['-c', 'git init -q -b main && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: SHOP });
  start(); paseo(SHOP, 'project', 'create', '.'); process.env.PASEO_HOME = HOME; await setup({ home: HOME, desk: { port: PORT, data: join(DIR, 'desk') } }); delete process.env.PASEO_HOME;
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, DESK_TEST: '1', PORT: String(PORT), PASEO_WS: String(ENGINE), DESK_FILES: join(DIR, 'desk'), DESK_JOBS: join(DIR, 'none') } });
  await until(async () => (await get('/live/kinds')).some((k: any) => k.runtime === 'toy') && (await get('/live/state')).projects.some((p: any) => p.id === 'shop'), 'the desk with its project', 90);
  const made = await post('start', { project: 'shop', space: 'shop-main', runtime: 'toy', model: 'm', mode: 'default', title: 'Job helper', text: 'hello' }); assert.ok(made.ok, JSON.stringify(made)); const id = made.data.id as string;
  await until(async () => { const c = await get(`/live/chat?id=${id}`); return !c.working && JSON.stringify(c).includes('ready'); }, 'the chat');
  let n = 0;
  const ask = async (args: object): Promise<string> => { const k = ++n; writeFileSync(join(DIR, `${k}.json`), JSON.stringify(args)); const r = await post('send', { id, text: `call ${k}` }); assert.ok(r.ok, JSON.stringify(r));
    return Buffer.from(await until(async () => { const c = await get(`/live/chat?id=${id}`); return !c.working && new RegExp(`SAID${k} (\\S*) END`).exec(JSON.stringify(c.entries))?.[1]; }, `answer ${k}`), 'base64').toString(); };
  const all = async () => (await get('/live/jobs')).jobs as any[];

  assert.match(await ask({ do: 'list' }), /off for this project/); const may = await get('/live/jobs?projects'); assert.deepEqual(may.map((p: any) => [p.name, p.path, p.on]), [['shop', SHOP, false]]);
  assert.ok((await post('job', { op: 'allow', project: may[0].path, on: true })).ok); assert.equal((await get('/live/jobs?projects'))[0].on, true); assert.match(await ask({ do: 'list' }), /^0 jobs/); console.log('off, then on: ok');

  const jobs = Array.from({ length: 100 }, (_, i) => ({ title: `Engineer ${i}`, company: 'Copper Lantern', url: `https://careers.example.com/${i}`, notes: 'x'.repeat(1500), ...(i === 7 ? { state: 'applied' } : {}) })), t = Date.now();
  writeFileSync(join(SHOP, 'try.json'), JSON.stringify([...jobs, ...Array.from({ length: 22 }, (_, i) => ({ title: `Old ${i}`, company: 'Birch', state: i % 2 ? 'applied' : 'closed' }))])); const tried = await ask({ do: 'add', dry: true, file: 'try.json' }); assert.match(tried, /^Nothing was written\. 122 new\..*yes: Applied 1\d, Closed 11\n/); assert.match(await ask({ do: 'add', dryRun: true, file: 'try.json' }), /add has no dryRun\. Nothing was done/); assert.equal((await all()).length, 0, 'a dry run writes nothing');
  writeFileSync(join(SHOP, 'jobs.json'), JSON.stringify(jobs)); assert.match(await ask({ do: 'add', file: 'jobs.json' }), /^100 added\./); console.log(`100 jobs in ${Date.now() - t} ms, the chat's own turn with it`); assert.equal((await all()).length, 100); assert.match(await ask({ do: 'add', jobs: jobs.slice(0, 5) }), /^0 added, 5 there already/);
  const seven = (await all()).find((j) => j.title === 'Engineer 7'); assert.deepEqual([seven.state, seven.ask.state, seven.ask.by], ['found', 'applied', 'Job helper']);
  assert.ok((await post('job', { op: 'answer', list: [{ id: seven.id, asked: seven.ask.at }], yes: true })).ok); assert.equal((await all()).find((j) => j.id === seven.id).state, 'applied'); console.log('proposal and yes: ok');

  assert.match(await ask({ do: 'paper', id: seven.id, kind: 'resume', file: 'Short.pdf' }), /^Added Short \(resume, 15 bytes\) to Engineer 7, Copper Lantern$/); const [p] = (await get('/live/jobs')).papers, pdf = await fetch(`${B}/live/media?paper=${p.id}`); assert.equal(pdf.headers.get('content-type'), 'application/pdf'); assert.equal(await pdf.text(), '%PDF-1.4\n%%EOF\n'); assert.deepEqual((await all()).find((j) => j.id === seven.id).papers, [p.id]);
  assert.match(await ask({ do: 'paper', id: seven.id, kind: 'other', file: 'False.pdf' }), /Not a PDF/); assert.match(await ask({ do: 'paper', id: seven.id, kind: 'other', file: '../private.pdf' }), /outside this space/); assert.equal((await get('/live/jobs')).papers.length, 1);
  assert.equal(readdirSync(join(DIR, 'desk', 'uploads')).length, 1, 'of a refused file nothing stays'); assert.ok(!existsSync(join(HOME, 'bakery-fence/jobs')) || !readdirSync(join(HOME, 'bakery-fence/jobs')).length); console.log('a PDF: ok');

  const doc = (args: object) => ask({ tool: 'bakery_doc', ...args }), op = async (b: object): Promise<any> => { const a = await post('docs', b); assert.ok(a && !a.error, JSON.stringify(a)); return a.data ?? a; };
  assert.match(await doc({ do: 'list' }), /^No documents in this project$/); const did = /^(\S+)\nMade: Plan$/.exec(await doc({ do: 'make', title: 'Plan', text: '# Plan\n\nBuy flour\n' }))?.[1]; assert.ok(did, 'a document is made');
  assert.match(await doc({ do: 'open', id: did }), /^It (is on|is open|waits)/, 'a chat may open it for the owner');
  assert.equal(await doc({ do: 'change', id: did, edits: [{ find: 'flour', put: 'rye flour' }] }), 'Changed'); assert.match(await doc({ do: 'read', id: did }), /^Title: Plan\n[\s\S]*Buy rye flour/); const { project } = await get(`/live/docs?id=${did}`);
  const own = await op({ op: 'new', title: 'Letter', project, delta: [{ insert: 'Dear Robin\n' }] }), other = await op({ op: 'new', title: 'Elsewhere', project: 'another', delta: [{ insert: 'Quiet\n' }] });
  assert.match(await doc({ do: 'change', id: own.id, edits: [{ find: 'Robin', put: 'Sam' }] }), /waits in Docs for the owner/); const still = await get(`/live/docs?id=${own.id}`); assert.match(JSON.stringify(still.delta), /Dear Robin/); assert.equal(still.asks.length, 1);
  assert.match(await doc({ do: 'read', id: other.id }), /No such document in this project/); assert.doesNotMatch(await doc({ do: 'list' }), /Elsewhere/); console.log('documents: ok');

  halt(); await nap(500); start(); await until(async () => (await get('/live/kinds')).some((k: any) => k.runtime === 'toy'), 'the engine again', 90); await nap(6000);   // the desk asks a new engine within five seconds
  assert.match(await ask({ do: 'list', state: 'applied' }), /^1 job\n/); assert.match(await doc({ do: 'list' }), /Plan/); console.log('after the engine started again: ok');
  console.log('JOBTOOL OK');
} finally { desk?.kill(); halt(); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
