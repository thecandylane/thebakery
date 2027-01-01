// This Mac's numbers and controls, and the desk that replaces itself: restart, deploy, rollback, and a copy that does not start. It starts a desk of its own (47914) with files of its own, so it can run beside the others.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = '47914', BASE = `http://127.0.0.1:${PORT}`, FILES = mkdtempSync(join(tmpdir(), 'desk-control-')), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
assert.ok(!(await fetch(`${BASE}/live/mac`).catch(() => null)), 'a desk of an earlier run still holds 47914: end that one first');
spawn('node', [join(import.meta.dirname, '../server.ts')], { detached: true, stdio: 'ignore', env: { ...process.env, DESK_TEST: '1', PORT, DESK_FILES: FILES, PASEO_WS: process.env.PASEO_WS || '47912' } }).unref();
let up = 0;   // the desk that runs now. However this ends, it goes too: the next run would talk to it
process.on('exit', () => { if (up) try { process.kill(up); } catch { /* it ended by itself */ } });
const look = async (): Promise<any> => { const m: any = await (await fetch(`${BASE}/live/mac`)).json(); up = m.pid || up; return m; };
const act = async (body: object, origin = BASE) => { const r = await fetch(`${BASE}/live/mac`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) }); return { ok: r.ok, ...(await r.json() as any) }; };
// Runs one of the three and waits for its end, whoever answers by then.
const run = async (verb: string, ms = 20000): Promise<any> => {
  const from = Date.now(), r = await act({ do: verb }); assert.ok(r.ok, JSON.stringify(r));
  while (Date.now() - from < ms) { await nap(250); const m = await look().catch(() => null); if (m?.control?.verb === verb && m.control.done && m.control.at >= from) return m; }
  throw new Error(`${verb} did not end: ${readFileSync(join(FILES, 'control.json'), 'utf8')}`);
};

let a: any = null; for (let i = 0; i < 50 && !a; i++) { await nap(200); a = await look().catch(() => null); }
assert.ok(a, 'the desk starts');
assert.ok(a.cores > 0 && a.mem.used > 0 && a.mem.used < a.mem.total && a.disk.free > 0 && a.top.length === 5 && a.cpu >= 0 && a.cpu <= 100, JSON.stringify(a));
assert.ok(!(await act({ do: 'awake', on: true }, 'http://evil.example')).ok, 'another site cannot');
await act({ do: 'awake', on: true }); assert.equal((await look()).awake.on, true);
await act({ do: 'awake', on: true, minutes: 90 }); { const w = (await look()).awake; assert.ok(w.on && w.left > 5380 && w.left <= 5400, JSON.stringify(w)); }
assert.ok(!(await act({ do: 'awake', on: true, minutes: 0.5 })).ok);
await act({ do: 'awake', on: false }); await nap(100); assert.equal((await look()).awake.on, false);
assert.ok(a.fans === null || (a.fans.list.every((f: any) => f.max > f.min) && !(await act({ do: 'fan', fan: 9, mode: 'max' })).ok), 'a fan there is not');
assert.ok(!(await act({ do: 'quit', pid: a.pid, name: 'node' })).ok, 'not itself');
assert.ok(!(await act({ do: 'quit', pid: a.top[0].pid, name: 'another' })).ok, 'the name must be right');
assert.ok(!(await act({ do: 'rm' })).ok);
console.log('MAC OK');

const none = await run('rollback'); assert.equal(none.control.ok, false); assert.equal(none.pid, a.pid, 'nothing to go back to: it stays');
// A shell with a job in it, open while the desk is replaced: it goes on, and the page of the next server hears it.
const term = async (body: object) => (await fetch(`${BASE}/live/term`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ id: 'keep/t1', ...body }) })).json() as Promise<any>;
const hear = async (until: RegExp, ms = 20000): Promise<string> => {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms), r = await fetch(`${BASE}/live/term`, { signal: stop.signal }), d = new TextDecoder(); let raw = '', out = '';
  void term({ op: 'replay', rid: `r${Date.now()}` });
  try { for await (const c of r.body as any) { raw += d.decode(c, { stream: true }); out = raw.split('\n\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)).d ?? '').map((x) => Buffer.from(x, 'base64').toString()).join(''); if (until.test(out)) return out; } } catch { /* time is up */ } finally { clearTimeout(t); stop.abort(); }
  throw new Error(`not heard ${until}: ${JSON.stringify(out.slice(-300))}`);
};
assert.ok((await term({ op: 'open', cwd: FILES, cols: 80, rows: 24 })).ok);
await term({ op: 'in', d: 'echo shell $((40 + 2)) $$; (sleep 6; echo job $((50 + 5))) \n' }); const pid = /shell 42 (\d+)/.exec(await hear(/shell 42 \d+/))![1]!;
const b = await run('restart'); assert.ok(b.control.ok && b.pid !== a.pid, JSON.stringify(b.control));
await hear(/job 55/); await term({ op: 'in', d: 'echo still $$\n' }); assert.match(await hear(/still \d+/), new RegExp(`still ${pid}`), 'the same shell');
await term({ op: 'kill' }); for (let i = 0; i < 20; i++) { try { process.kill(Number(pid), 0); await nap(200); } catch { break; } } assert.throws(() => process.kill(Number(pid), 0), 'and × ends it');
console.log('RESTART OK, and its shell went on');

const c = await run('deploy', 620000);   // it runs every check, and gives them ten minutes: a busy Mac needs some of them
 assert.ok(c.control.ok && c.desk.deployed && c.pid !== b.pid && c.desk.back === '', JSON.stringify(c.control));
console.log('DEPLOY OK', c.control.text, '|', readFileSync(join(FILES, 'build/checks/exit.log'), 'utf8').trim().split('\n').sort().join('; '));
cpSync(join(FILES, 'build/current'), join(FILES, 'build/previous'), { recursive: true });   // as a second deploy would leave it
const e = await run('rollback'); assert.ok(e.control.ok && e.desk.deployed && e.pid !== c.pid && e.desk.back, JSON.stringify(e.control));
writeFileSync(join(FILES, 'build/previous/desk/server.ts'), 'process.exit(1);\n');
const f = await run('rollback', 40000); assert.ok(!f.control.ok && f.desk.deployed && f.pid !== e.pid, 'one that does not start is taken back');
console.log('ROLLBACK OK', f.control.text);
process.kill(f.pid); await nap(300); try { process.kill(Number(execFileSync('pgrep', ['-f', join(FILES, 'shells.sock')], { encoding: 'utf8' }).trim())); } catch { /* it ended by itself */ } await nap(300); rmSync(FILES, { recursive: true });
process.exit(0);
