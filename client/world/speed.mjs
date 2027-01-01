// How long a whole frame of the desk takes, step and drawing and windows together, for the sea and each world: node client/world/speed.mjs [id,id] [seconds]. About a minute for all; it says only something on a machine that does nothing else.
// The time is that of the page's own work in a frame (ms), not the painting of the graphics card. The goal: 4 on average, 8 for 95 of 100.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { loadavg, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PORT = Number(process.env.SPEED_PORT ?? 47730), at = `http://127.0.0.1:${PORT}/`;
export default async ({ go, js, nap, send }) => { // what the browser does (desk/e2e/browser.mjs)
  const ids = process.env.SPEED_IDS.split(','), secs = Number(process.env.SPEED_SECS), rows = {};
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await go(at);
  for (const id of ids) {
    await js(`localStorage.setItem('bakery.settings.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('bakery.settings.v1') || '{}'), scene: '${id}', rate: 60 }))`); await go(at);
    const got = JSON.parse(await js(`import('/desktop.ts').then((m) => (m.view.world.realm && m.view.kinds().length < 5 ? '' : m.view.world.realm?.id ?? m.view.world.scene?.id ?? '')).then((on) => { const T = new Map(), old = requestAnimationFrame; window.requestAnimationFrame = (f) => old((t) => { const a = performance.now(); f(t); T.set(t, (T.get(t) ?? 0) + performance.now() - a); }); return new Promise((r) => setTimeout(() => { const v = [...T.values()].sort((a, b) => a - b), n = v.length; r(JSON.stringify({ on, n, avg: v.reduce((a, b) => a + b, 0) / n, p95: v[Math.floor(n * 0.95)] })); }, ${secs * 1000})); })`));
    rows[id] = { average: +got.avg.toFixed(2), '95 of 100': +got.p95.toFixed(2), 'frames a second': Math.round(got.n / secs), 'on the desk': got.on === id ? '' : `only ${got.on || 'its picture'}` };
  }
  console.table(rows);
};

if (process.argv[1] === import.meta.filename) {
  const { WORLDS } = await import('./worlds/list.ts'), root = resolve(import.meta.dirname, '../..'), dir = mkdtempSync(join(tmpdir(), 'speed-'));
  if (loadavg()[0] > 3) console.log(`This machine is busy (load ${loadavg()[0].toFixed(1)}): the numbers will be too high.`);
  const env = { ...process.env, PORT: String(PORT), SPEED_IDS: process.argv[2] || ['reef', ...WORLDS.map((w) => w.id)].join(), SPEED_SECS: process.argv[3] ?? '4' };
  const server = spawn(process.execPath, [join(root, 'serve.ts')], { cwd: root, env, stdio: 'ignore' });
  for (let i = 0; i < 40 && !(await fetch(at).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
  spawn(process.execPath, [join(root, 'desk/e2e/browser.mjs'), import.meta.filename, dir, String(PORT + 1)], { env, stdio: 'inherit' }).on('exit', (code) => { server.kill(); rmSync(dir, { recursive: true, force: true }); process.exitCode = code ?? 1; });
}
