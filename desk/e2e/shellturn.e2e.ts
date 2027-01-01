// A throwaway engine and a desk of its own: a real agent runs one shell command that makes a file and removes another. After its turn the chat has one card
// with both, and each opens its diff. The desk's list is read all the while, as a page does. Engine on 48313, desk on 48314. node desk/e2e/shellturn.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const DIR = mkdtempSync(join(tmpdir(), 'desk-shellturn-')), PORT = '48314', B = `http://127.0.0.1:${PORT}`, env = { ...process.env, PASEO_HOME: join(DIR, 'here') };
const paseo = (cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env, encoding: 'utf8', timeout: 120000 }) || 'null');
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 180): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`no ${what}`); await nap(1000); } };
const get = async (p: string): Promise<any> => (await fetch(B + p)).json(), post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
let desk: ReturnType<typeof spawn> | null = null;
try {
  const toy = join(DIR, 'files', 'toy'); mkdirSync(toy, { recursive: true }); mkdirSync(join(DIR, 'here'));
  writeFileSync(join(DIR, 'here', 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:48313', relay: { enabled: false } } }));
  writeFileSync(join(toy, 'a.txt'), 'gone soon\n');
  execFileSync('sh', ['-c', 'git init -q -b main && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
  execFileSync('paseo', ['daemon', 'start', '--home', join(DIR, 'here'), '--timeout', '90'], { env, stdio: 'ignore', timeout: 120000 });
  paseo(toy, 'project', 'create', '.');
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env, DESK_TEST: '1', PORT, PASEO_WS: '48313', DESK_FILES: join(DIR, 'desk') } });
  await until(async () => (await get('/live/state')).projects.some((p: any) => p.id === 'toy'), 'project', 90);
  const k = (await get('/live/kinds')).find((x: any) => x.runtime === 'claude'), mode = k?.modes.find((m: string) => /bypass/i.test(m)) ?? '';
  assert.ok(mode, `a mode that runs commands without asking: ${JSON.stringify(k?.modes)}`);
  const r = await post('start', { project: 'toy', space: 'toy-main', runtime: 'claude', model: k.models.find((m: string) => /haiku/i.test(m)) ?? k.model, mode, title: 'shell',
    text: 'Run exactly this one shell command and nothing else, then reply only: done\n\nprintf "one\\ntwo\\n" > made.txt && rm a.txt' });
  assert.ok(r.ok, JSON.stringify(r));
  const id = r.data.id as string;
  const card = await until(async () => { await get('/live/state'); const c = await get(`/live/chat?id=${id}`); return !c.working && c.entries.find((e: any) => e.item?.type === 'turn_changes')?.item; }, 'card after the turn');
  assert.deepEqual(card.files.map((f: any) => [f.path, f.plus, f.minus]), [['a.txt', 0, 1], ['made.txt', 2, 0]]);
  assert.equal(card.shared, false);
  const d = await get(card.files.find((f: any) => f.path === 'made.txt').src);
  assert.match(d.diff, /^\+one\n\+two$/m);
  console.log('SHELLTURN OK');
} finally {
  desk?.kill();
  try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, 'here')], { env, stdio: 'ignore', timeout: 60000 }); } catch { /* it was not running */ }
  await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit();
