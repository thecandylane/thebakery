// Two machines beside this one: one with no agents on it, and one that is connected and says nothing. Both lists come when they can, and nothing here waits for them: the lists, a message, its chat.
// Engines on 47941 to 47943, the silent one behind a door on 47944, desk on 47945. node desk/e2e/mute.e2e.ts
// Its folder in the temporary files stays there; macOS clears those itself.
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
const DIR = mkdtempSync(join(tmpdir(), 'desk-mute-')), PORT = '47945', B = `http://127.0.0.1:${PORT}`, env = (h: string) => ({ ...process.env, PASEO_HOME: join(DIR, h) }), go = promisify(execFile);
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 60): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(200); } };
const get = async (p: string): Promise<any> => { const r = await fetch(B + p); return r.status === 204 ? null : r.json(); };
const post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
const timed = async <T>(what: string, most: number, f: () => Promise<T>): Promise<T> => { const t = performance.now(), v = await f(), ms = Math.round(performance.now() - t); console.log(`${what} ${ms} ms`); assert.ok(ms < most, `${what} took ${ms} ms, more than ${most}`); return v; };
const engine = (h: string) => go('paseo', ['daemon', 'start', '--home', join(DIR, h), '--timeout', '90'], { env: env(h), timeout: 120000 });
const halt = (h: string) => { try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it did not run */ } };
// The door: shut, both ends stay connected and hear nothing. That is a machine that sleeps, or a line that hangs.
const ends = new Set<Socket>(); let shut = false;
const door = createServer((a) => { const b = connect(47943, '127.0.0.1'); for (const [x, y] of [[a, b], [b, a]] as const) { ends.add(x); x.on('data', (d) => { if (!shut) y.write(d); }); x.on('error', () => {}); x.on('close', () => { ends.delete(x); y.destroy(); }); } }).listen(47944, '127.0.0.1');
let desk: ReturnType<typeof spawn> | null = null;
try {
  await Promise.all(([['here', 47941], ['empty', 47942], ['mute', 47943]] as const).map(async ([h, port]) => {
    const toy = join(DIR, `${h}-files`, h); mkdirSync(join(DIR, h)); mkdirSync(toy, { recursive: true });
    writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } }));
    await engine(h); await go('paseo', ['project', 'create', '.'], { cwd: toy, env: env(h) });
  }));
  for (const [to, label] of [['47944', 'Mute'], ['47942', 'Empty']]) await go('paseo', ['host', 'add', `tcp://127.0.0.1:${to}`, '--label', label!], { env: env('here') });
  await until(async () => ((await go('paseo', ['host', 'ls', '--json'], { env: env('here') })).stdout.match(/"online"/g) ?? []).length === 2, 'both are connected');
  const start = async () => { desk = spawn('node', [process.env.DESK_SERVER ?? join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', PORT, PASEO_WS: '47941', DESK_FILES: join(DIR, 'desk') } }); await until(() => get('/live/state'), 'the desk'); };
  const shows = async (id: string) => (await get('/live/state')).projects.some((p: any) => p.id === id);
  await start(); await until(async () => await shows('empty@Empty') && await shows('mute@Mute'), 'two machines', 12);
  // Paseo quietly ends the line to the first when an old kind of client opens one to a second, so ask each something new.
  for (const x of (await get('/live/state')).machines.filter((x: any) => ['Mute', 'Empty'].includes(x.title))) assert.ok((await timed(`${x.title} says what it can run`, 5000, () => get(`/live/kinds?machine=${encodeURIComponent(x.id)}`))).length, `${x.title} answers`);
  console.log('BOTH OK');
  desk!.kill(); await until(async () => !(await fetch(`${B}/live/state`).catch(() => null)), 'the desk to end'); shut = true; await start();
  await until(() => shows('empty@Empty'), 'the machine with no agents', 5);
  for (let i = 0; i < 6; i++) { const s = await timed('the list', 400, () => get('/live/state')); assert.ok(s.projects.some((p: any) => p.id === 'empty@Empty'), 'it stays'); await nap(600); }
  const m = (await get('/live/state')).machines.find((x: any) => x.title === 'Mute'); assert.ok(m && (m.silent || !m.online), 'the silent one is known as such'); assert.equal(await shows('mute@Mute'), false);
  console.log('LISTS OK');
  const id = (await post('start', { project: 'here', space: 'here-main', runtime: 'claude', model: 'claude-haiku-5-5', mode: 'default', title: 'quick' })).data.id, text = 'Reply only: ok';
  await until(async () => (await get('/live/state')).agents.some((a: any) => a.id === id), 'its row');
  await timed('from Enter to the chat', 1200, async () => { assert.ok((await post('send', { id, text })).ok); await until(async () => (await get(`/live/chat?id=${id}`)).entries.some((e: any) => e.item.type === 'user_message' && e.item.text === text), 'the message', 10); });
  await timed('a chat', 400, () => get(`/live/chat?id=${id}`)); await timed('a rename', 1000, () => post('rename', { id, name: 'quicker' }));
  console.log('MESSAGE OK');
  shut = false; for (const x of ends) x.destroy();
  await until(() => shows('mute@Mute'), 'it speaks again, and the desk hears it');
  console.log('BACK OK');
} finally { desk?.kill(); for (const h of ['here', 'empty', 'mute']) halt(h); door.close(); for (const x of ends) x.destroy(); }
process.exit(0);
