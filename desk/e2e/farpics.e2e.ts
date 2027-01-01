// Two throwaway engines, one connected to the other, and a desk on the first: Paseo's copy of a picture an agent saw is shown from the machine the
// agent works on, through its engine, as it is from this one (the rule of what may be shown is checked in desk/attachments.check.ts). An agent is
// Sounds too, whole and in part: from the agent's folder and its space, and nothing that a link leads out of there.
// made on each machine and nothing is sent to it. Engines on 47977 and 47978, desk on 47979. node desk/e2e/farpics.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const DIR = mkdtempSync(join(tmpdir(), 'desk-farpics-')), PORT = '47979', B = `http://127.0.0.1:${PORT}`, env = (h: string) => ({ ...process.env, PASEO_HOME: join(DIR, h) });
const paseo = (h: string, cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }) || 'null');
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined>, what: string, s = 90): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for ${what}`); await nap(500); } };
const get = async (p: string): Promise<any> => (await fetch(B + p)).json(), post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
const engine = (h: string) => execFileSync('paseo', ['daemon', 'start', '--home', join(DIR, h), '--timeout', '90'], { env: env(h), stdio: 'ignore', timeout: 120000 });
const halt = (h: string) => { try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it was not running */ } };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIwDiqEAAxZAX/0q0JvAAAAABJRU5ErkJggg==', 'base64');
let desk: ReturnType<typeof spawn> | null = null;
try {
  for (const [h, port] of [['here', '47977'], ['there', '47978']] as const) {
    const toy = join(DIR, `${h}-files`, 'toy'); mkdirSync(join(DIR, h, 'paseo-attachments'), { recursive: true }); mkdirSync(toy, { recursive: true });
    writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } })); writeFileSync(join(toy, 'where.txt'), `${h}\n`);
    execFileSync('sh', ['-c', 'git init -q && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
    engine(h); paseo(h, toy, 'project', 'create', '.');
  }
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:47978', '--label', 'Shed');
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', DESK_TEST_FAR_HOME: join(DIR, 'there'), PORT, PASEO_WS: '47977', DESK_FILES: join(DIR, 'desk') } });
  await until(async () => { const s = await get('/live/state'), m = s.machines.find((x: any) => x.title === 'Shed'); return m?.online && s.projects.some((p: any) => p.id === 'toy@Shed') && m; }, 'the other machine and its project');
  const made = async (project: string, space: string) => (await post('start', { project, space, runtime: 'claude', model: 'claude-haiku-5-5', mode: 'default', title: 'pictures' })).data.id as string;
  const far = await made('toy@Shed', 'toy@Shed-main'), near = await made('toy', 'toy-main');
  await until(async () => { const s = await get('/live/state'); return [far, near].every((id) => s.agents.some((a: any) => a.id === id)); }, 'both agents in the list');
  // what each one saw, in its own machine's folder of Paseo's copies, by the hash of its bytes
  const pic = (id: string, path: string) => fetch(`${B}/live/pic?id=${id}&path=${encodeURIComponent(path)}`);
  for (const [h, id] of [['there', far], ['here', near]] as const) {
    const bytes = Buffer.concat([PNG, Buffer.from(h)]), at = join(DIR, h, 'paseo-attachments', `${createHash('sha256').update(bytes).digest('hex')}.png`);
    writeFileSync(at, bytes);
    const r = await pic(id, at);
    assert.equal(r.status, 200, `a picture ${h} is shown`); assert.equal(r.headers.get('content-type'), 'image/png'); assert.ok(Buffer.from(await r.arrayBuffer()).equals(bytes), `whole, from ${h}`);
    assert.equal((await pic(id, join(DIR, h, 'paseo-attachments', `${'0'.repeat(64)}.png`))).status, 404, 'one that is not there is not');
  }
  const song = Buffer.concat([Buffer.from('ID3\x04'), Buffer.from(Array.from({ length: 300000 }, (_, i) => i % 251))]);
  for (const [h, id, space] of [['there', far, 'toy@Shed-main'], ['here', near, 'toy-main']] as const) {
    const toy = join(DIR, `${h}-files`, 'toy'), out = join(DIR, `${h}-private`); mkdirSync(out); mkdirSync(join(toy, 'out')); writeFileSync(join(out, 's.mp3'), song); writeFileSync(join(toy, 'out/a.mp3'), song); writeFileSync(join(toy, 'out/page.mp3'), '<html>');
    symlinkSync(join(out, 's.mp3'), join(toy, 'link.mp3')); symlinkSync(out, join(toy, 'door')); writeFileSync(join(toy, 'long.mp3'), song); truncateSync(join(toy, 'long.mp3'), 26e6); writeFileSync(join(out, 'p.png'), PNG);
    const media = (q: string, headers = {}) => fetch(`${B}/live/media?${q}`, { headers });
    for (const by of [`id=${id}`, `space=${encodeURIComponent(space)}`]) {
      const all = await media(`${by}&path=out/a.mp3`); assert.equal(all.status, 200, `${h} ${by}`); assert.equal(all.headers.get('content-type'), 'audio/mpeg'); assert.ok(Buffer.from(await all.arrayBuffer()).equals(song));
      const part = await media(`${by}&path=out/a.mp3`, { Range: 'bytes=1000-1009' }); assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), `bytes 1000-1009/${song.length}`); assert.ok(Buffer.from(await part.arrayBuffer()).equals(song.subarray(1000, 1010)));
      const mine = by.startsWith('id'), here = mine && h === 'here', there = mine && /^(\/private)?\/(tmp|var\/folders)\//.test(DIR);   // this whole trial lies in a temporary folder, which a chat may show; of another machine no link into it
      for (const no of [...(here ? [] : ['link.mp3', 'door/s.mp3']), ...(here || there ? [] : [`../../${h}-private/s.mp3`, join(out, 's.mp3')]), 'out/page.mp3', 'none.mp3', 'out']) assert.equal((await media(`${by}&path=${encodeURIComponent(no)}`)).status, 404, `${h} ${by} ${no}`);
      assert.equal((await media(`${by}&path=long.mp3`, { Range: 'bytes=0-1' })).status, h === 'there' ? 413 : 206, 'over 25 MB: only on its own machine');
    }
    if (h === 'there') assert.equal((await pic(id, 'door/p.png')).status, 404, 'nor a picture');
  }
  console.log('FARPICS OK');
} finally { desk?.kill(); halt('here'); halt('there'); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
