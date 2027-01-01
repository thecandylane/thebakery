// The real engine the Bakery brings, started for the first time by a real desk in a home of its own: no speech model is fetched and none is there; a yes fetches it while the engine runs, the same engine, and then it writes down what is said.
// The engine's folder first (desk/engine-get.ts writes it). Without MODEL=1 it stops before the yes; with it 482 MB come from GitHub. Ports 48672 and 48673.
//   node desk/engine-get.ts desk/linux/tools/package-lock.json <folder>; MODEL=1 heavy 600 node desk/e2e/speech.e2e.ts <folder>
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { idOf } from '../engine-get.ts';

const ENGINE = 48672, PORT = 48673, B = `http://127.0.0.1:${PORT}`, from = realpathSync(resolve(process.argv[2]!)), HERE = import.meta.dirname, T0 = Date.now();
const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'sp-'))), home = join(DIR, 'paseo'), eng = join(DIR, 'engine'), id = idOf(readFileSync(join(HERE, '../linux/tools/package-lock.json'), 'utf8'));
mkdirSync(eng); symlinkSync(from, join(eng, id)); symlinkSync(id, join(eng, 'current'));
const env = { PATH: `/usr/bin:/bin:${join(eng, 'current/bin')}`, HOME: DIR, TMPDIR: tmpdir(), NODE_NO_WARNINGS: '1', BAKERY_ENGINE: eng, BAKERY_NODE: process.execPath, BAKERY_APPS: join(DIR, 'Apps'), PASEO_HOME: home, PASEO_WS: String(ENGINE), PORT: String(PORT), DESK_FILES: join(DIR, 'desk'), DESK_DATA: DIR, DESK_TEST: '1',
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(https?|no|all)_proxy$|^NODE_(USE_ENV_PROXY|EXTRA_CA_CERTS)$/i.test(k))) } as NodeJS.ProcessEnv;
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), step = (t: string) => console.log(`${((Date.now() - T0) / 1000).toFixed(1)} s  ${t}`);
const until = async <T>(what: string, f: () => Promise<T>, s = 60): Promise<NonNullable<T>> => { let bad: unknown; for (const end = Date.now() + s * 1000; Date.now() < end; await nap(300)) { const v = await f().catch((e) => { bad = e; return null; }); if (v) return v as NonNullable<T>; } throw new Error(`waited for ${what}: ${bad ?? ''}`); };
const can = () => fetch(`${B}/live/can`).then((r) => r.json()) as Promise<any>, post = (body: object) => fetch(`${B}/live/dictate`, { method: 'POST', headers: { Origin: B, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json()) as Promise<any>;
const paseo = (...a: string[]) => execFileSync(join(eng, 'current/bin/paseo'), a, { env, encoding: 'utf8', timeout: 60000 }), pid = () => JSON.parse(readFileSync(join(home, 'paseo.pid'), 'utf8')).pid;
const desk = spawn(process.execPath, [join(HERE, '../server.ts')], { cwd: DIR, env, stdio: ['ignore', 'ignore', 'inherit'] }), models = join(home, 'models/local-speech'), log = () => readFileSync(join(home, 'daemon.log'), 'utf8');
try {
  await until('the desk', () => fetch(`${B}/live/state`).then(() => true)); const first = await until('the engine', async () => { await fetch(`${B}/live/state`); const c = await can(); return 'mic' in c && c; });
  assert.deepEqual(first, { mic: true, need: 'ask', mb: 482 }); step('the first start: dictation is off and the model is missing');
  await nap(8000); assert.deepEqual(await can(), first); assert.equal(existsSync(models) && readdirSync(models).length > 0, false); assert.doesNotMatch(log(), /Starting (background|model) download/); step('8 s on: nothing was fetched');
  if (process.env.MODEL) {
    const was = pid(), got = await post({ get: true }); assert.equal(got.ok, true, JSON.stringify(got)); assert.equal(got.data.need, 'coming'); step('Get it');
    let most = 0; const end = await until('the model', async () => { const c = await can(); if (c.need === 'coming') { if (c.of > most + 0.2) { most = c.of; step(`${Math.round(c.of * 100)}%`); } return null; } return c; }, 500);
    assert.deepEqual(end, { mic: true, mb: 482 }, log().split('\n').filter((l) => /speech|model/i.test(l)).slice(-3).join('\n')); assert.ok(most > 0); assert.equal(pid(), was, 'the same engine'); step('it is there, and the engine was not restarted');
    const box = readdirSync(models).map((d) => join(models, d, 'test_wavs')).find((d) => existsSync(d))!, wav = readdirSync(box).filter((f) => f.endsWith('.wav')).sort()[0]!, w = readFileSync(join(box, wav)); assert.deepEqual([w.readUInt16LE(22), w.readUInt32LE(24), w.readUInt16LE(34)], [1, 16000, 16], 'the recording that came with the model');
    const said = await post({ data: w.subarray(w.indexOf('data') + 8).toString('base64') }); assert.ok(String(said.data ?? '').split(' ').length > 3, JSON.stringify(said)); step(`it wrote down ${wav}: ${said.data}`);
  }
  console.log('SPEECH OK');
} catch (e) {
  console.log(existsSync(join(home, 'daemon.log')) ? log().split('\n').filter((l) => /speech|dictation/i.test(l)).slice(-14).map((l) => l.slice(0, 700)).join('\n') : 'no log of the engine'); throw e;
} finally {
  desk.kill(); try { paseo('daemon', 'stop', '--home', home, '--force'); } catch { /* it did not run */ }
  rmSync(DIR, { recursive: true, force: true, maxRetries: 5 });
}
