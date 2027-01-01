// A throwaway engine and desk, and a toy program with a long chat: the desk gives the end of it and, by row, the page before one; together they are
// every row, once. Then the page itself goes up to the first message, in a real browser. node desk/e2e/older.e2e.ts [folder for a picture]
// Engine 48481, desk 48482, browser 47965.
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const BASE = 'http://127.0.0.1:48482', TURNS = 3, STEPS = 300, OUT = process.argv[2] ?? '';
const root = realpathSync(mkdtempSync(join(tmpdir(), 'older-'))), work = join(root, 'shop'), home = join(root, 'home'), data = join(root, 'desk'), toy = join(root, 'toy.mjs');
const env = { ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH: process.env.PATH, HOME: root, PASEO_HOME: home, GIT_CONFIG_NOSYSTEM: '1', TMPDIR: tmpdir() };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>): Promise<T> => { for (const end = Date.now() + 40000; Date.now() < end; await nap(250)) { const v = await f().catch(() => null); if (v) return v; } throw new Error(`waited for ${what}`); };
const cli = (...a: string[]) => execFileSync('paseo', a, { cwd: root, env, timeout: 100000, encoding: 'utf8' });
const get = async (p: string): Promise<any> => { const r = await fetch(BASE + p); assert.equal(r.status, 200, p); return r.json(); };
let desk: ReturnType<typeof spawn> | undefined;
try {
  for (const d of [work, home, data]) mkdirSync(d);
  // In each turn: STEPS rows, a word after nine steps.
  writeFileSync(toy, `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
let n = 0; const send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId, update = (u) => send({ method: 'session/update', params: { sessionId, update: u } });
  if (m.method === 'session/prompt') for (let i = 0; i < ${STEPS}; i++) { n++; update(n % 10 ? { sessionUpdate: 'tool_call', toolCallId: randomUUID(), title: 'step ' + n, kind: 'execute', rawInput: { command: 'step ' + n }, status: 'completed' } : { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'word ' + n } }); }
  if (m.id != null) send({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: {} } : m.method === 'session/new' ? { sessionId: randomUUID() } : { stopReason: 'end_turn' } });
});`);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:48481', relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, toy] } } } }));
  for (const a of [['init', '-q'], ['commit', '--allow-empty', '-qm', 'First']]) execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...a], { cwd: work, env });
  cli('daemon', 'start', '--home', home, '--timeout', '90');
  Object.assign(process.env, env, { PASEO_WS: '48481', DESK_FILES: data });
  const { ask, addFolder, agentOf } = await import('../paseo-link.ts');
  await addFolder(work, '');
  const id = String((await ask({ type: 'create_agent_request', labels: {}, initialPrompt: 'turn 1', config: { provider: 'toy', cwd: work, title: 'Long chat' } }, 30000)).agentId), idle = (n: number) => until(`turn ${n} to end`, async () => { const p = await ask({ type: 'fetch_agent_timeline_request', agentId: id, direction: 'tail', limit: 3, projection: 'projected' }); return (await agentOf(id))?.status === 'idle' && JSON.stringify(p.entries).includes(`word ${n * STEPS}`); });
  await idle(1); for (let n = 2; n <= TURNS; n++) { cli('send', id, '--no-wait', `turn ${n}`); await idle(n); }
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, DESK_TEST: '1', PORT: '48482', PASEO_WS: '48481', DESK_FILES: data } });
  await until('the desk', async () => (await get('/live/state')).agents?.some((a: any) => a.id === id));

  const told = (l: any[]) => l.map((e) => JSON.stringify(e.item)).map((s) => /(?:turn|step|word) \d+/.exec(s)?.[0] ?? s);
  const want = Array.from({ length: TURNS }, (_, t) => [`turn ${t + 1}`, ...Array.from({ length: STEPS }, (_, i) => t * STEPS + i + 1).map((n) => (n % 10 ? `step ${n}` : `word ${n}`))]).flat();
  const end = await get(`/live/chat?id=${id}`), page = (before: number, epoch = end.epoch) => get(`/live/chat?id=${id}&epoch=${encodeURIComponent(epoch)}&before=${before}`);
  assert.equal(end.hasOlder, true); let all = end.entries, more = true, pages = 0;
  while (more) { const p = await page(all[0].at); assert.equal(p.epoch, end.epoch); assert.ok(p.entries.length > 0 && p.entries.length <= 200); all = [...p.entries, ...all]; more = p.hasOlder; pages++; }
  assert.deepEqual(told(all), want);
  assert.notEqual((await page(all[300].at, 'another')).epoch, 'another', 'of a chat that was written anew it says so by its epoch');
  console.log(`PAGES OK ${all.length} rows: the end and ${pages} pages`);

  const steps = join(root, 'steps.mjs');
  writeFileSync(steps, `export default async ({ go, js, shot, click, nap }) => {
    await go('${BASE}/'); for (let i = 0; i < 40 && !await js(\`!!document.querySelector('[data-thread="${id}"]')\`); i++) await nap(250);
    await click('[data-thread="${id}"]'); await nap(1500); const L = \`document.querySelector('.apane[data-thread="${id}"] .alog')\`;
    let n = 0; for (; n < 40 && await js(\`!!\${L}.querySelector('.ph-older')\`); n++) { await js(\`\${L}.scrollTop = 0\`); await nap(150); }
    await nap(300); await js(\`\${L}.scrollTop = 0\`); await nap(200); if (${JSON.stringify(OUT)}) await shot('older-real');
    console.log('PAGE ' + await js(\`JSON.stringify({ first: \${L}.firstElementChild.textContent, you: [...\${L}.querySelectorAll('.you')].map((e) => /turn \\\\d/.exec(e.textContent)[0]), words: [...\${L}.querySelectorAll('.md')].map((e) => Number(/word (\\\\d+)/.exec(e.textContent)[1])), steps: \${L}.querySelectorAll('.it.tool').length })\`));
  };`);
  const { stdout } = await promisify(execFile)(process.execPath, [join(import.meta.dirname, 'browser.mjs'), steps, OUT || root, '47965'], { env: { ...process.env, HOME: process.env.REAL_HOME ?? execFileSync('/bin/sh', ['-c', 'eval echo ~$(id -un)'], { encoding: 'utf8' }).trim() } });
  const seen = JSON.parse(/^PAGE (.*)$/m.exec(stdout)?.[1] ?? assert.fail(stdout));
  assert.match(seen.first, /turn 1/); assert.deepEqual(seen.you, ['turn 1', 'turn 2', 'turn 3']);
  assert.deepEqual(seen.words, Array.from({ length: (TURNS * STEPS) / 10 }, (_, i) => (i + 1) * 10)); assert.equal(seen.steps, TURNS * STEPS * 0.9);
  console.log('OLDER E2E OK');
} finally {
  desk?.kill(); try { cli('daemon', 'stop', '--home', home); } catch { /* it never came up */ }
  rmSync(root, { recursive: true, force: true });
}
