// Words sent from the phone to an agent that works, over a real engine, a real desk and a real Claude chat: they wait for the end of the turn, and Send now takes one of them into it.
// Everything is its own and goes at the end: engine on 48961, desk on 48962, browser on 48963, all files in a temporary folder. It needs a Claude sign-in and cannot run inside a fence.
// node desk/e2e/phone-queue.e2e.ts <folder for the pictures>
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const ENGINE = 48961, PORT = 48962, B = `http://127.0.0.1:${PORT}`, out = resolve(process.argv[2] ?? '.');
for (const p of [ENGINE, PORT]) if (await fetch(`http://127.0.0.1:${p}/`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) { console.error(`${p} is taken`); process.exit(1); }   // never somebody else's engine
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_AGENT_ID') delete process.env[k];
const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-phone-queue-'))), HOME = join(DIR, 'engine'), env = { ...process.env, PASEO_HOME: HOME, NODE_NO_WARNINGS: '1' };
const paseo = (cwd: string, ...a: string[]) => execFileSync('paseo', a, { cwd, env, encoding: 'utf8', timeout: 120000 }), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 120): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(400); } };
const get = async (p: string): Promise<any> => (await fetch(B + p)).json(), post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
let desk: ReturnType<typeof spawn> | null = null;
try {
  const toy = join(DIR, 'toy'); mkdirSync(toy); mkdirSync(HOME); mkdirSync(out, { recursive: true });
  execFileSync('sh', ['-c', 'git init -q -b main && echo hi > a.txt && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${ENGINE}`, relay: { enabled: false } } }));
  paseo(DIR, 'daemon', 'start', '--home', HOME, '--timeout', '90'); paseo(toy, 'project', 'create', '.');
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env, DESK_TEST: '1', PORT: String(PORT), PASEO_WS: String(ENGINE), DESK_FILES: join(DIR, 'desk') } });
  await until(async () => (await get('/live/state')).projects.some((p: any) => p.id === 'toy'), 'the desk', 90);
  const r = await post('start', { project: 'toy', space: 'toy-main', runtime: 'claude', model: 'claude-haiku-5-5', mode: 'bypassPermissions', title: 'Phone queue', text: 'Run this shell command and wait for it: sleep 40. Then reply only: slept' });
  assert.ok(r.ok, JSON.stringify(r)); const id = r.data.id as string, chat = () => get(`/live/chat?id=${id}`);
  await until(async () => { const c = await chat(); return c.working && c.entries.some((e: any) => /sleep/.test(JSON.stringify(e.item?.detail ?? ''))); }, 'the agent works');
  const b = spawnSync(process.execPath, [join(import.meta.dirname, 'browser.mjs'), join(import.meta.dirname, 'phone-queue.mjs'), out, '48963'], { env: { ...env, DESK: B, CHAT: id }, encoding: 'utf8', timeout: 90000 });
  console.log((b.stdout + b.stderr).trim()); assert.match(b.stdout, /PHONE PRESSED/);
  const end = await until(async () => { const c = await chat(); return !c.working && !c.queue?.list?.length && c.entries.some((e: any) => e.item?.type === 'assistant_message' && /apple/i.test(e.item.text)) && c; }, 'the queue goes when the turn ends');
  const said = end.entries.flatMap((e: any) => (e.item?.type === 'assistant_message' ? [String(e.item.text).trim().slice(0, 60)] : []));
  console.log(JSON.stringify(said)); assert.ok(said.findIndex((t: string) => /slept/i.test(t)) < said.findIndex((t: string) => /apple/i.test(t)), 'the first turn ended before the words that waited');
  console.log('PHONE QUEUE OK');
} finally {
  desk?.kill();
  try { paseo(DIR, 'daemon', 'stop', '--home', HOME); } catch { /* it was not running */ }
  await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit();
