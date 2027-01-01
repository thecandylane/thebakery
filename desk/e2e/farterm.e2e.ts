// Two throwaway engines, one connected to the other, and a desk on the first: a terminal of a space on the other machine runs there, in that space's folder, through the route its chats
// take. Never a shell of this Mac. It comes back after a reload of the page, a restart of the desk, and a line that breaks. Then the page itself (farterm.mjs).
// Engines on 47961 and 47962, desk on 47963, the browser on 47964. node desk/e2e/farterm.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const DIR = mkdtempSync(join(tmpdir(), 'desk-farterm-')), PORT = '47963', B = `http://127.0.0.1:${PORT}`, env = (h: string) => ({ ...process.env, PASEO_HOME: join(DIR, h) });
const paseo = (h: string, cwd: string, ...a: string[]): any => JSON.parse(execFileSync('paseo', [...a, '--json'], { cwd, env: env(h), encoding: 'utf8', timeout: 120000 }) || 'null');
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => Promise<T | false | null | undefined> | T | false | null | undefined, what: string, s = 90): Promise<T> => { const end = Date.now() + s * 1000; for (;;) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(300); } };
const get = async (p: string): Promise<any> => { const r = await fetch(B + p); return r.status === 204 ? null : r.json(); };
const post = (b: object, origin = true): Promise<any> => fetch(`${B}/live/term`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: B } : {}) }, body: JSON.stringify(b) }).then((r) => (r.status === 403 ? { forbidden: true } : r.json()));
const engine = (h: string) => execFileSync('paseo', ['daemon', 'start', '--home', join(DIR, h), '--timeout', '90'], { env: env(h), stdio: 'ignore', timeout: 120000 }), halt = (h: string) => { try { execFileSync('paseo', ['daemon', 'stop', '--home', join(DIR, h)], { env: env(h), stdio: 'ignore', timeout: 60000 }); } catch { /* it was not running */ } };
const termsOf = (h: string): any[] => paseo(h, DIR, 'terminal', 'ls', '--all') ?? [];
// what a page hears: the stream of the shells' output
type Ev = { id?: string; d?: string; rid?: string; code?: number; away?: string };
function page() {
  const evs: Ev[] = [], ac = new AbortController();
  void fetch(`${B}/live/term`, { headers: { Origin: B }, signal: ac.signal }).then(async (r) => {
    let buf = '';
    for await (const c of r.body as any) { buf += Buffer.from(c).toString(); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); if (l.startsWith('data: ')) evs.push(JSON.parse(l.slice(6))); } }
  }).catch(() => { /* closed */ });
  const text = (id: string) => evs.filter((e) => e.id === id && e.d).map((e) => Buffer.from(e.d!, 'base64').toString()).join('');
  return { evs, text, close: () => ac.abort() };
}
let desk: ReturnType<typeof spawn> | null = null;
const startDesk = async () => {
  desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', PORT, PASEO_WS: '47961', DESK_FILES: join(DIR, 'desk') } });
  await until(async () => { const s = await get('/live/state'), m = s.machines.find((x: any) => x.title === 'Shed'); return m?.online && s.projects.some((p: any) => p.id === 'toy@Shed') && m; }, 'the other machine and its project');
};
try {
  const there = join(DIR, 'there-files', 'toy');
  for (const [h, port] of [['here', '47961'], ['there', '47962']] as const) {
    const toy = join(DIR, `${h}-files`, 'toy'); mkdirSync(join(DIR, h)); mkdirSync(toy, { recursive: true });
    writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } } }));
    writeFileSync(join(toy, 'where.txt'), `on-${h}\n`);
    execFileSync('sh', ['-c', 'git init -q && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
    engine(h); paseo(h, toy, 'project', 'create', '.');
  }
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:47962', '--label', 'Shed');
  await startDesk();
  const space = 'toy@Shed-main', id = 'toy_Shed-main/p1:t1', sock = join(DIR, 'desk', 'shells.sock');
  let p = page(); await nap(300);

  const o = await post({ op: 'open', id, space, cols: 80, rows: 24 });
  assert.ok(o.ok, o.error);
  assert.equal(o.data.machine, 'Shed', 'the name of the machine the shell runs on');
  const made = await until(() => { const l = termsOf('there'); return l.length === 1 && l; }, 'the shell is on the other machine');
  assert.match(made[0].cwd, /there-files\/toy$/, 'in the space\'s folder there');
  assert.deepEqual(termsOf('here'), [], 'none on this machine\'s engine');
  for (const c of 'cat where.txt; echo $((40+2))-$(basename $PWD)\r') await post({ op: 'in', id, space, d: c });   // one call a key, as typing does
  await until(() => p.text(id).includes('on-there') && p.text(id).includes('42-toy'), 'it answers from the other machine, the keys in order');
  assert.ok(!p.text(id).includes('on-here'));
  assert.equal(existsSync(sock), false, 'no shell of this Mac was started');
  await post({ op: 'size', id, space, cols: 100, rows: 30 }); await post({ op: 'in', id, space, d: 'stty size\r' });
  await until(() => p.text(id).includes('30 100'), 'it knows its new size');
  console.log('THERE OK');

  // a local space or one nobody knows gets no shell, of this Mac or any
  for (const sp of ['toy-main', 'nope@Shed-main']) assert.equal((await post({ op: 'open', id: 'x/p1:t1', space: sp, cols: 80, rows: 24 })).ok, false, sp);
  assert.equal((await post({ op: 'open', id: 'bad id;', space, cols: 80, rows: 24 })).ok, false);
  assert.ok((await post({ op: 'open', id, space, cols: 80, rows: 24 }, false)).forbidden, 'the same door as this Mac\'s shells');
  assert.equal((await fetch(`${B}/live/term`, { headers: { Origin: 'http://evil.example' } })).status, 403);
  assert.equal(existsSync(sock), false);
  console.log('DOOR OK');

  // a reload: the page comes again and asks for what the shell shows
  await post({ op: 'in', id, space, d: 'echo MARK-$((1+1))\r' }); await until(() => p.text(id).includes('MARK-2'), 'printed');
  p.close(); p = page(); await nap(300);
  assert.ok((await post({ op: 'open', id, space, cols: 100, rows: 30 })).ok);
  await post({ op: 'replay', id, space, rid: 'r1' });
  const r1 = await until(() => p.evs.find((e) => e.rid === 'r1'), 'the picture of the screen');
  assert.ok(Buffer.from(r1.d!, 'base64').toString().includes('MARK-2'), 'with what it printed before');
  assert.equal(termsOf('there').length, 1, 'the same shell');
  console.log('RELOAD OK');

  // the desk stops and starts: the shell there went on, and the page gets it as it is now
  await post({ op: 'in', id, space, d: 'sleep 2; echo LATE-$((2+3))\r' }); desk!.kill(); await nap(500); p.close();
  await nap(3000);
  await startDesk(); p = page();
  await until(() => p.text(id).includes('\x1bc') && p.text(id).includes('LATE-5'), 'the shell as it is now, with what it printed meanwhile');
  await post({ op: 'in', id, space, d: 'echo AGAIN-$((3+4))\r' }); await until(() => p.text(id).includes('AGAIN-7'), 'and it takes keys');
  assert.equal(termsOf('there').length, 1, 'still the same shell');
  console.log('RESTART OK');

  // the line breaks (this machine's engine stops, as when the laptop sleeps) and comes back
  halt('here');
  await until(() => p.evs.some((e) => e.id === id && e.away === 'Shed is away'), 'the page is told');
  assert.equal((await post({ op: 'in', id, space, d: 'x' })).ok, false, 'keys go nowhere meanwhile');
  engine('here');
  await until(() => p.evs.some((e) => e.id === id && e.away === ''), 'it is back', 120);
  await post({ op: 'in', id, space, d: 'echo BACK-$((4+5))\r' }); await until(() => p.text(id).includes('BACK-9'), 'and takes keys again');
  assert.equal(termsOf('there').length, 1);
  console.log('LINE OK');

  assert.ok((await post({ op: 'kill', id, space })).ok);
  await until(() => termsOf('there').length === 0, 'killed there');
  assert.equal(existsSync(sock), false, 'no shell of this Mac, ever');
  console.log('KILL OK');

  // the page itself (farterm.mjs): pictures go to SHOTS when it is set
  const shots = process.env.SHOTS || join(DIR, 'shots'); mkdirSync(shots, { recursive: true });
  const code = await new Promise((done) => spawn('node', [join(import.meta.dirname, 'browser.mjs'), join(import.meta.dirname, 'farterm.mjs'), shots, '47964'], { stdio: 'inherit', env: { ...process.env, DESK: `${B}/`, FAR_DIR: DIR } }).on('exit', done));
  assert.equal(code, 0, 'the page');
} finally { desk?.kill(); halt('here'); halt('there'); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
process.exit(0);
