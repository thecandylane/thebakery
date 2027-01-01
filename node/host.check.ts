// bun node/host.check.ts: drives the real host over stdio. Prints PTY OK, exits 0 when every step holds.
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const host = spawn(process.execPath, [join(import.meta.dirname, 'host.ts')], { stdio: ['pipe', 'pipe', 'inherit'] });
const seen: any[] = [];
let buf = '';
host.stdout.on('data', (c) => {
  buf += c;
  let i: number;
  while ((i = buf.indexOf('\n')) >= 0) { try { seen.push(JSON.parse(buf.slice(0, i))); } catch { /* not ours */ } buf = buf.slice(i + 1); }
});
let hostExit: number | null | undefined;
host.on('exit', (c) => { hostExit = c; });
const send = (m: unknown) => host.stdin.write((typeof m === 'string' ? m : JSON.stringify(m)) + '\n');
const text = (id: string) => seen.filter((m) => m.t === 'out' && m.id === id).map((m) => Buffer.from(m.d, 'base64').toString()).join('');
async function until(what: string, ok: () => boolean, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await Bun.sleep(25)) if (ok()) return;
  throw new Error('timed out: ' + what);
}
const watchdog = setTimeout(() => { console.error('PTY FAIL: watchdog'); host.kill('SIGKILL'); process.exit(1); }, 40000);

try {
  send({ t: 'open', id: 'a:1', cwd: '/', cols: 80, rows: 24, shell: '/bin/sh' });
  send({ t: 'in', id: 'a:1', d: 'echo bakery-$((40+2))\n' });
  await until('bakery-42 output', () => /bakery-42/.test(text('a:1').replace(/echo bakery-\$\(\(40\+2\)\)/, '')));
  send({ t: 'size', id: 'a:1', cols: 100, rows: 30 });
  send({ t: 'in', id: 'a:1', d: 'stty size\n' });
  await until('resized to 30 100', () => /30 100/.test(text('a:1')));
  send({ t: 'open', id: 'a:1', cwd: '/', cols: 80, rows: 24 }); // reattach: no second shell
  send({ t: 'replay', id: 'a:1' });
  await until('replay', () => seen.some((m) => m.t === 'replay' && m.id === 'a:1' && Buffer.from(m.d, 'base64').toString().includes('bakery-42')));
  send({ t: 'list' });
  await until('list', () => seen.some((m) => m.t === 'list'));
  const l = seen.find((m) => m.t === 'list').terms;
  if (l.length !== 1 || l[0].id !== 'a:1' || !l[0].alive || !(l[0].pid > 0)) throw new Error('bad list ' + JSON.stringify(l));
  send({ t: 'kill', id: 'a:1' });
  await until('exit', () => seen.some((m) => m.t === 'exit' && m.id === 'a:1'));
  // git is routed by rid: an answer for each request, a refusal for an unknown op or a relative folder
  send({ t: 'git', rid: 7, op: 'nope', root: '/', args: [] });
  send({ t: 'git', rid: 8, op: 'status', root: 'relative', args: [] });
  await until('git refusals', () => [7, 8].every((r) => seen.some((m) => m.t === 'git' && m.rid === r && m.ok === false && typeof m.error === 'string')));
  // garbage: bad json, wrong types, bad ids and sizes, unknown ids; the host must survive and still answer
  for (const g of ['{nope', '[]', 'null', '42', JSON.stringify({ t: 'open', id: 'bad id!', cwd: '/', cols: 80, rows: 24 }),
    JSON.stringify({ t: 'open', id: 'z', cols: 1, rows: 24 }), JSON.stringify({ t: 'open', id: 'z', cols: 80, rows: 9999 }),
    JSON.stringify({ t: 'in', id: 'nobody', d: 5 }), JSON.stringify({ t: 'size', id: 'a:1', cols: 'x', rows: 1 }), JSON.stringify({ t: 'zzz' })]) send(g);
  seen.length = 0;
  send({ t: 'list' });
  await until('host alive after garbage', () => seen.some((m) => m.t === 'list'));
  if (seen.find((m) => m.t === 'list').terms.length !== 0) throw new Error('garbage opened a terminal, or a killed one is still kept');
  // stdin closed: the host ends its shells and exits
  send({ t: 'open', id: 'b', cwd: '~', cols: 80, rows: 24, shell: '/bin/sh' });
  send({ t: 'in', id: 'b', d: 'echo $$; pwd\n' });
  await until('second shell in ~', () => /^\d+\r?$/m.test(text('b')) && text('b').includes(`\n${process.env.HOME}\r`));
  const pid = Number(/^(\d+)\r?$/m.exec(text('b'))![1]);
  host.stdin.end();
  await until('host exit', () => hostExit !== undefined);
  await Bun.sleep(200);
  let gone = false; try { process.kill(pid, 0); } catch { gone = true; }
  if (!gone) throw new Error('shell outlived the host');
  console.log('PTY OK');
  clearTimeout(watchdog);
  process.exit(0);
} catch (e) {
  console.error('PTY FAIL:', (e as Error).message);
  host.kill('SIGKILL');
  process.exit(1);
}
