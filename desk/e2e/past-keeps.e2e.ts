// Does Paseo keep every step of a chat? The hand-over and bakery_past stand on it, and there is no second copy. Run this after an update of Paseo. A throwaway engine on 48595, Claude (Haiku) on the plan of this machine, a made-up chat.
// Looked at: a restart of the engine, an archive and back (a toy program: in a fence a Claude chat cannot be opened again), a compaction, a rewind. node desk/e2e/past-keeps.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'past-keeps-'))), WS = '48595', HOME = join(DIR, 'engine'), FILES = join(DIR, 'files'), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
if (await fetch(`http://127.0.0.1:${WS}`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error(`Port in use ${WS}`);
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
Object.assign(process.env, { PASEO_HOME: HOME, PASEO_WS: WS, DESK_TEST: '1', DESK_FILES: join(DIR, 'desk') });
const paseo = (...a: string[]) => execFileSync('paseo', a, { cwd: FILES, timeout: 120000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const up = () => paseo('daemon', 'start', '--home', HOME, '--timeout', '90'), down = () => paseo('daemon', 'stop', '--home', HOME, '--force');
const TOY = `import { createInterface } from 'node:readline';
const say = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l), up = (update) => say({ method: 'session/update', params: { sessionId: m.params.sessionId, update } });
  if (m.method === 'session/prompt') for (let i = 0; i < 12; i++) { up({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'Thought ' + i } }); up({ sessionUpdate: 'tool_call', toolCallId: 't' + i, title: 'look ' + i, kind: 'execute', status: 'completed', rawInput: { command: 'look ' + i }, rawOutput: { output: 'crumbs '.repeat(900) + i } }); }
  if (m.id != null) say({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: { loadSession: true } } : m.method === 'session/new' ? { sessionId: 'toy' + Date.now() } : m.method === 'session/prompt' ? { stopReason: 'end_turn' } : {} }); });`;
try {
  mkdirSync(HOME); mkdirSync(FILES); writeFileSync(join(FILES, 'a.txt'), 'the yeast is blue\n');
  const off = Object.fromEntries(['codex', 'copilot', 'opencode', 'pi', 'omp', 'antigravity', 'grok', 'mistral-vibe', 'muse'].map((p) => [p, { enabled: false }]));
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${WS}`, relay: { enabled: false } }, agents: { providers: { ...off, toy: { extends: 'acp', label: 'Toy', command: [process.execPath, join(DIR, 'toy.mjs')] } } } }));
  writeFileSync(join(DIR, 'toy.mjs'), TOY);
  execFileSync('sh', ['-c', 'git init -q -b main && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: FILES }); up(); paseo('project', 'create', '.');
  const { agentOf, ask, chatOf, rewind, unarchive } = await import('../paseo-link.ts'), { whole } = await import('../handover.ts');
  const read = async (id: string) => { const l: Map<number, string> = new Map(); let epoch = ''; const r = await whole(async (b) => { const p = await chatOf(id, 5, b, ''); epoch = String(p.epoch); return p; }); for (const e of r.entries) l.set(e.seqStart, `${e.item.type} ${createHash('sha256').update(JSON.stringify({ t: e.item.text, d: e.item.detail, s: e.item.status })).digest('hex').slice(0, 12)}`); return { l, epoch, raw: r.entries }; };
  const rest = async (id: string, what: string) => { for (const end = Date.now() + 90000; Date.now() < end; await nap(400)) { const a = await agentOf(id).catch(() => null); if (a && a.status !== 'running' && a.status !== 'initializing') return; } throw new Error(`no rest after ${what}`); };
  const send = async (id: string, text: string) => { await ask({ type: 'send_agent_message_request', agentId: id, text, messageId: crypto.randomUUID() }, 60000, ''); await nap(1500); await rest(id, text); };
  const same = (what: string, a: Awaited<ReturnType<typeof read>>, b: Awaited<ReturnType<typeof read>>, until = Infinity) => {
    const lost = [...a.l].filter(([n, h]) => n < until && b.l.get(n) !== h); console.log(`${what}: ${a.l.size} steps before, ${b.l.size} after, ${lost.length} lost or changed, epoch ${a.epoch === b.epoch ? 'the same' : 'new'}`); assert.deepEqual(lost, [], what); };
  const start = async (provider: string, text: string, ...more: string[]) => { const id = JSON.parse(paseo('run', '--provider', provider, ...more, '--no-wait', '--json', text)).agentId as string; await nap(1500); await rest(id, 'the first'); return id; };
  const toy = await start('toy', 'work'), id = await start('claude/claude-haiku-5-5', 'Read a.txt, then run the command: seq 1 300. Then say done.', '--mode', 'bypassPermissions');
  const t = await read(toy); paseo('archive', toy); same('ARCHIVED', t, await read(toy)); await unarchive(toy); same('AND BACK', t, await read(toy));

  await send(id, 'Run the command: echo rye. Then say which colour the yeast has.'); const c = await read(id); assert.ok([...c.l.values()].filter((x) => x.startsWith('tool_call')).length >= 2, 'there is work to keep');
  await send(id, '/compact'); await nap(1000); const d = await read(id); same('COMPACTION', c, d); assert.ok([...d.l.values()].some((x) => x.startsWith('compaction')), 'it was compacted');
  await send(id, 'Say two.'); const e = await read(id), last = e.raw.findLast((x) => x.item.type === 'user_message')!, back = await rewind(id, last.item.messageId, 'conversation').then(() => true, (x) => { console.log(`REWIND: not done here, ${x.message}`); return false; }); await nap(1500); const f = await read(id);
  // /compact and its marks are not in what Claude gives back of the chat, so they go with a rewind (2026-12-31); the work before them has to stay
  if (back) { same('REWIND, what stood before the compaction', e, f, Math.max(...c.l.keys()) + 1); assert.ok(!f.l.has(last.seqStart), 'what the owner took back is not handed on'); } else same('A REWIND THAT FAILED', e, f);
  down(); up(); same('RESTART', f, await read(id)); same('RESTART, the other', t, await read(toy)); console.log('PAST KEEPS OK'); process.exitCode = 0;
} finally { try { down(); } catch { /* it did not run */ } await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); setTimeout(() => process.exit(), 200); }
