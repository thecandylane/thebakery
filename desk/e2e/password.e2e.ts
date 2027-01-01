// The desk in front of an engine with a password: the port refuses, and the desk works all the same, over the engine's owner socket. It brings an engine (47915) and a desk (47916) of its own.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DIR = mkdtempSync(join(tmpdir(), 'desk-pw-')), HOME = join(DIR, 'home'), TOY = join(DIR, 'toy'), PORT = '47916', BASE = `http://127.0.0.1:${PORT}`, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
mkdirSync(HOME); mkdirSync(TOY); writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:47915', relay: { enabled: false } } })); writeFileSync(join(TOY, 'a.txt'), 'hi\n');
const env = { ...process.env, PASEO_HOME: HOME }, paseo = (more: object, ...a: string[]) => execFileSync('paseo', a, { cwd: TOY, env: { ...env, ...more }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000 });
const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: TOY }); git('init', '-q'); git('add', '.'); git('commit', '-qm', 'one');
const get = async (p: string): Promise<any> => { const r = await fetch(BASE + p); return r.ok && r.status !== 204 ? r.json() : null; };
const post = async (p: string, body: object): Promise<any> => (await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify(body) })).json();
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 60000): Promise<T> => { const end = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for ${what}`); await nap(300); } };
let desk: ReturnType<typeof spawn> | null = null, engine: ReturnType<typeof spawn> | null = null;
try {
  const start = async () => { engine = spawn('paseo', ['daemon', 'run', '--home', HOME], { cwd: DIR, stdio: 'ignore', env: { ...env, PASEO_PASSWORD: `throwaway-${process.pid}` } }); await until('the engine', async () => { paseo({}, 'project', 'ls', '--json'); return true; }); };   // `run` takes the password from its variables; `set-password` wants a person at a terminal
  await start(); paseo({}, 'project', 'create', '.');
  const refused = await new Promise<number>((done) => { const w = new WebSocket('ws://127.0.0.1:47915/ws'); w.onopen = () => w.send(JSON.stringify({ type: 'hello', clientId: 'x', clientType: 'cli', protocolVersion: 1 })); w.onclose = (e) => done(e.code); setTimeout(() => done(0), 8000); });
  assert.equal(refused, 4401, 'the port asks for the password');
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env, DESK_TEST: '1', PORT, PASEO_WS: '47915', DESK_FILES: join(DIR, 'files'), NODE_NO_WARNINGS: '1' } });
  await until('the desk', () => get('/live/state'));
  const made = await post('/live/start', { project: 'toy', space: 'toy-main', runtime: 'claude', model: 'claude-haiku-5-5', mode: 'default', title: 'pw', text: 'Run the shell command: touch made.txt. Then reply with the word READY.' }); assert.ok(made.ok, JSON.stringify(made));
  const id = made.data.id, chat = () => get(`/live/chat?id=${id}`);
  const asked = await until('a permission', async () => (await chat())?.asks?.[0]);
  console.log('CHAT OK');
  assert.ok((await post('/live/answer', { id, ask: asked.id, decision: 'allow' })).ok);
  await until('its answer', async () => { const c = await chat(); return !c.working && /READY/.test(JSON.stringify(c.entries.slice(-2))); });
  console.log('PERMISSION OK');
  paseo({}, 'daemon', 'stop', '--home', HOME); await start();
  await until('the chat after a restart', async () => (await chat())?.entries?.length > 0);
  const sent = await until('a message after it', async () => { const r = await post('/live/send', { id, text: 'Reply with only the word PELICAN. Use no tools.' }); return r.ok && r; }, 30000); assert.ok(sent.ok);
  await until('the second answer', async () => { const c = await chat(); return !c.working && c.entries.some((e: any) => e.item.type === 'assistant_message' && /PELICAN/.test(e.item.text)); });
  console.log('RESTART OK');
} finally {
  desk?.kill(); try { paseo({}, 'daemon', 'stop', '--home', HOME); } catch { /* it did not start */ } await nap(500); engine?.kill(); rmSync(DIR, { recursive: true, force: true });
}
process.exit(0);
