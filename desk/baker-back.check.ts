// node --test desk/baker-back.check.ts: the real back without a screen (phone-back.ts) with a made-up engine: the Baker's tools and calls are for its own chats alone, whoever else is on this machine or holds the phone's key.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { SELF } from './baker-desk.ts';
import { freePort, standIn, until } from './engine.fixture.ts';
import { keyFor } from './engine/server/baker.ts';

test('the back refuses everybody but the Baker\'s own, and starts no Baker where none was chosen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'baker-back-')), data = join(dir, 'desk'), port = await freePort(), engine = await standIn(join(dir, 'files')), key = 'cd'.repeat(32), B = `http://127.0.0.1:${port}`; mkdirSync(data); writeFileSync(join(data, 'phone-back.key'), key, { mode: 0o600 }); engine.chats.set('work', { rows: [], queue: [], subs: [] });
  const back = spawn(process.execPath, [join(import.meta.dirname, 'phone-back.ts')], { cwd: dir, stdio: 'ignore', env: { ...process.env, DESK_TEST: '1', NODE_NO_WARNINGS: '1', PORT: String(port), PASEO_HOME: join(dir, 'home'), PASEO_WS: String(engine.port), PASEO_BIN: engine.bin, DESK_FILES: data } });
  const ask = async (path: string, headers: Record<string, string>, body?: object) => { const r = await fetch(B + path, { headers: { 'Content-Type': 'application/json', ...headers }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) }); return { status: r.status, text: await r.text() }; }, list = { jsonrpc: '2.0', id: 1, method: 'tools/list' }, phone = { 'x-bakery-door': key, Origin: B };
  try {
    await until(async () => (await ask('/live/state', phone).catch(() => null))?.status === 200, 'the back', 30000);
    for (const [what, h] of [['nobody', {}], ['the phone\'s key', { Authorization: `Bearer ${key}` }], ['a chat of a project with a true key', { Authorization: `Bearer ${keyFor(data, 'work')}` }], ['no such chat', { Authorization: `Bearer ${keyFor(data, 'x')}` }]] as [string, Record<string, string>][]) assert.equal((await ask('/mcp', h, list)).status, 401, what);
    assert.equal((await ask('/mcp', { Origin: B, Authorization: `Bearer ${keyFor(data, 'work')}` }, list)).status, 403, 'a page');
    for (const h of [{}, { [SELF]: '' }, { [SELF]: 'ab'.repeat(32) }] as Record<string, string>[]) { assert.equal((await ask('/live/baker', { Origin: B, ...h }, {})).status, 403); assert.equal((await ask('/live/addproject', { Origin: B, ...h }, { path: dir })).status, 404, 'not on the list'); }
    for (const body of [{}, { new: true, text: 'hi' }, { home: 'laptop2' }, { home: 'laptop' }, { home: 'laptop', anew: true }]) { const r = JSON.parse((await ask('/live/baker', phone, body)).text); assert.equal(r.ok, false); } assert.ok(!existsSync(join(data, 'Baker'))); assert.ok(!engine.asked.some((a) => a.type === 'create_agent_request'));
    const out = Object.values(networkInterfaces()).flat().find((i) => i && !i.internal && i.family === 'IPv4')?.address; if (out) assert.equal(await new Promise((done) => { const c = connect({ host: out, port, timeout: 3000 }, () => { c.destroy(); done('open'); }); c.on('error', () => done('shut')); c.on('timeout', () => { c.destroy(); done('shut'); }); }), 'shut', 'it listens on this machine alone');
  } finally { back.kill(); engine.stop(); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
});
