// Files dropped on a chat, in a real browser, up to the real server of the desk: progress, taking one off, 830 MB, no room, a desk that goes away. No engine is needed. node desk/e2e/upload.e2e.ts <folder for pictures> [the browser's port]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [out = '.', at = '47991'] = process.argv.slice(2), DIR = mkdtempSync(join(tmpdir(), 'desk-upload-')), DATA = join(DIR, 'desk'), OWN = join(DIR, 'own'), E = import.meta.dirname; mkdirSync(OWN); mkdirSync(out, { recursive: true });
const port = await new Promise<number>((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); }); }), B = `http://127.0.0.1:${port}/`;
const desk = spawn(process.execPath, [join(E, '../server.ts')], { cwd: DIR, stdio: ['ignore', 'ignore', 'inherit'], env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH!, HOME: DIR, TMPDIR: process.env.TMPDIR ?? tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: DATA, PASEO_HOME: join(DIR, 'engine'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '2', PORT: String(port) } });
let code = 1;
try {
  for (let i = 0; ; i++) { if (await fetch(`${B}live/profiles`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false)) break; if (i > 100) throw new Error('the desk does not come'); await new Promise((r) => setTimeout(r, 200)); }
  code = await new Promise<number>((done) => { spawn(process.execPath, [join(E, 'browser.mjs'), join(E, 'upload.mjs'), out, at], { stdio: 'inherit', env: { ...process.env, DESK: B, DATA, OWN, DESK_PID: String(desk.pid) } }).on('exit', (c) => done(c ?? 1)); });
} finally { desk.kill(); await new Promise((r) => setTimeout(r, 300)); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
process.exit(code);
