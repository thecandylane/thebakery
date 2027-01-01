// node --test desk/no-engine.check.ts: the real server of the desk stays up while Paseo does not run, and a test never reaches the owner's.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { portOf } from './paseo-link.ts';

const DIR = mkdtempSync(join(tmpdir(), 'no-engine-'));
const freePort = () => new Promise<number>((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); }); });

test('looking for finished chats without an engine fails, and the desk goes on', async () => {
  const desk = spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], { cwd: DIR, stdio: ['ignore', 'ignore', 'pipe'], env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH!, HOME: DIR, TMPDIR: DIR, NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_RETIRE_EVERY: '300', DESK_FILES: join(DIR, 'desk'), PASEO_HOME: join(DIR, 'engine'), PASEO_BIN: '/usr/bin/false', PASEO_WS: String(await freePort()), PORT: String(await freePort()) } });
  after(() => { desk.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
  let said = ''; desk.stderr.on('data', (c) => { said += c; });
  for (const end = Date.now() + 20000; said.split('retire: ').length < 4 && desk.exitCode === null && Date.now() < end;) await new Promise((r) => setTimeout(r, 50));
  assert.equal(desk.exitCode, null, said); assert.ok(said.split('retire: ').length >= 4, `it looked three times: ${said}`);
});

test('a test never falls back to the engine of the owner', () => {
  assert.equal(portOf({}), 6767); assert.equal(portOf({ PASEO_WS: '48399', DESK_TEST: '1' }), 48399); assert.notEqual(portOf({ DESK_TEST: '1' }), 6767);
  for (const ws of ['ws://127.0.0.1:1', '0', 'x', '-1', '12 ']) assert.throws(() => portOf({ PASEO_WS: ws, DESK_TEST: '1' }), /number of a port/, ws);
});
