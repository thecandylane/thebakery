// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/at-mac.e2e.ts
// That the owner is at their Mac, over a real engine with the Bakery's plugin: the desk's minute call says it, the mini's back gives it to its front with the state, and it goes when the desk says no more of it.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const port = 48883, engine = 48884;
for (const p of [port, engine]) if (await fetch(`http://127.0.0.1:${p}`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error(`Port in use ${p}`);
const root = realpathSync(mkdtempSync(join(tmpdir(), 'at-mac-'))), data = join(root, 'desk'), home = join(root, 'engine'), files = join(root, 'files'), env = { ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH: process.env.PATH, HOME: root, PASEO_HOME: home, GIT_CONFIG_NOSYSTEM: '1', TMPDIR: tmpdir() };
const cli = (...args: string[]) => execFileSync('paseo', args, { cwd: root, env, timeout: 100000, encoding: 'utf8' });
async function until<T>(what: string, f: () => Promise<T>) { for (let i = 0; i < 150; i++) { const v = await f().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`waited for ${what}`); }
let desk: ReturnType<typeof spawn> | undefined;
try {
  for (const d of [data, home, files]) mkdirSync(d);
  writeFileSync(join(home, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${engine}`, relay: { enabled: false } } }));
  Object.assign(process.env, env, { PASEO_WS: String(engine), DESK_FILES: data, DESK_TEST: '1' });
  cli('daemon', 'start', '--home', home, '--timeout', '90');
  const { addFolder, ask } = await import('../paseo-link.ts'), { setup } = await import('../engine/setup.ts'), { handSmall } = await import('../never-stop.ts');
  await addFolder(files, ''); await setup({ home, desk: { port, data } });
  const key = 'cd'.repeat(32); writeFileSync(join(data, 'phone-back.key'), key, { mode: 0o600 });
  desk = spawn(process.execPath, [join(import.meta.dirname, '../phone-back.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, NODE_NO_WARNINGS: '1', DESK_TEST: '1', PORT: String(port), PASEO_WS: String(engine), DESK_FILES: data } });
  const state = async (): Promise<any> => (await fetch(`http://127.0.0.1:${port}/live/state`, { headers: { 'x-bakery-door': key } })).json();
  await until('the back', async () => (await state()).projects); assert.equal((await state()).there, undefined);
  // The desk of the MacBook: to it this engine is another machine. Another choice of small jobs sends at once, not in a minute.
  const say = (small: string, there: boolean) => handSmall('mini', { small, out: {} }, [], (m, wait) => ask(m, wait, ''), async () => there);
  const from = Date.now(); await say('', true); const at = await until('there', async () => (await state()).there) as number; assert.ok(at >= from && at <= Date.now()); console.log('the back says when the owner was there');
  await say('toy/x', false); await until('gone', async () => (await state()).there === undefined); console.log('and no more, once they left');
  console.log('AT MAC E2E OK');
} finally {
  desk?.kill(); try { cli('daemon', 'stop', '--home', home); } catch { /* it was not running */ }
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit();
