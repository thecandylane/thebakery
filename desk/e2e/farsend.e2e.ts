// Two throwaway engines, one connected to the other: a file of this machine is carried to the other one through the route its chats take, as Paseo's own app sends one,
// and lands whole in that engine's uploads, where a message there can name it. No agent is started. Engines on 47975 and 47976. node desk/e2e/farsend.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-farsend-'))), env = (h: string) => ({ ...process.env, PASEO_HOME: join(DIR, h) });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const engine = (h: string) => execFileSync('paseo', ['daemon', 'start', '--home', join(DIR, h), '--timeout', '90'], { env: env(h), stdio: 'ignore', timeout: 120000 }), halt = (h: string) => { try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it was not running */ } };
try {
  for (const [h, port] of [['here', '47975'], ['there', '47976']] as const) {
    mkdirSync(join(DIR, h)); writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } }));
    engine(h);
  }
  execFileSync('paseo', ['host', 'add', 'tcp://127.0.0.1:47976', '--label', 'Shed', '--json'], { env: env('here'), stdio: 'ignore', timeout: 120000 });
  Object.assign(process.env, { PASEO_HOME: join(DIR, 'here'), PASEO_WS: '47975' });
  const link = await import('../paseo-link.ts');
  let id = '';
  for (let i = 0; i < 150 && !id; i++) { id = (await link.hosts().catch(() => null))?.list.find((x) => x.label === 'Shed' && x.online)?.id ?? ''; if (!id) await nap(400); }
  assert.ok(id, 'the other machine');
  const uploads = join(DIR, 'there', 'uploads'), put = (name: string, b: Buffer) => { mkdirSync(join(DIR, 'own'), { recursive: true }); const p = join(DIR, 'own', name); writeFileSync(p, b); return p; };
  for (const [name, bytes] of [['notes.txt', Buffer.from('a file of this machine\n')], ['big data.bin', randomBytes(3 * 1024 * 1024 + 17)], ['empty', Buffer.alloc(0)]] as const) {
    const f: any = await link.sendFile(id, { fileName: name, mimeType: 'application/octet-stream', path: put(name, bytes) });
    assert.equal(f.type, 'uploaded_file');
    assert.equal(f.fileName, name);
    assert.equal(f.size, bytes.length);
    assert.ok(realpathSync(f.path).startsWith(`${realpathSync(uploads)}/`), `${name}: in that engine's uploads, ${f.path}`);
    assert.ok(readFileSync(f.path).equals(bytes), `${name}: every byte`);
  }
  assert.ok(!execFileSync('find', [DIR, '-path', `${join(DIR, 'here', 'uploads')}*`, '-type', 'f'], { encoding: 'utf8' }).trim(), 'nothing kept here');
  const two = await Promise.all([1, 2].map((n) => link.sendFile(id, { fileName: `at-once-${n}.txt`, mimeType: 'text/plain', path: put(`at-once-${n}.txt`, Buffer.from(`${n}\n`.repeat(200000))) })));
  assert.deepEqual(two.map((f: any) => readFileSync(f.path, 'utf8').slice(0, 2)), ['1\n', '2\n'], 'two at once do not mix');
  // one of 200 MB: read as it goes, so this process does not grow by it
  { const big = put('large.bin', randomBytes(200e6)); await nap(300); globalThis.gc?.(); const was = process.memoryUsage().rss; let most = 0; const eye = setInterval(() => { most = Math.max(most, process.memoryUsage().rss); }, 20);
    const f: any = await link.sendFile(id, { fileName: 'large.bin', mimeType: 'application/octet-stream', path: big }); clearInterval(eye);
    assert.equal(execFileSync('cmp', [big, f.path], { encoding: 'utf8' }), '', 'every byte'); console.log(`200 MB: ${Math.round((most - was) / 1e6)} MB more in memory`); assert.ok(most - was < 150e6, `${most - was}`); }
  await assert.rejects(link.sendFile(id, { fileName: '', mimeType: 'text/plain', path: put('x', Buffer.from('x')) }), /did not get to that machine: ./, 'what the engine says is in the error');
  console.log('SEND OK');
} finally { halt('here'); halt('there'); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
process.exit(0);
