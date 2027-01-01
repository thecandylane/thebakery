// node --test desk/engine/count.check.ts: Claude's count of its thinking is read as its output goes by. What goes by is the same bytes in the same order, and signals, exit codes, the end of input and a closed pipe
// are as without it. The program is a stand-in; every stream is made up. COUNT_BENCH=1 also measures memory and delay.
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { countStart, countsOf, countFile, dropCounts, OFF } from './server/count.ts';
import { CUT } from './server/cut.ts';

const HOME = mkdtempSync(join(tmpdir(), 'count-')), NODE = process.execPath; mkdirSync(join(HOME, 'bakery-fence'));
after(() => rmSync(HOME, { recursive: true, force: true }));
let n = 0; const chat = () => `chat-${++n}`;
const wrapOf = (id: string) => { const w = countStart(HOME, id, {}); assert.ok(w, 'a reader for this chat'); return w; };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => unknown, what: string) => { for (const end = Date.now() + 10_000; !f(); await nap(20)) if (Date.now() > end) assert.fail(`waited for: ${what}`); };
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const think = (total: number, delta: number, more = {}) => JSON.stringify({ type: 'system', subtype: 'thinking_tokens', estimated_tokens: total, estimated_tokens_delta: delta, uuid: 'u', session_id: 's', ...more }) + '\n';
// how a program starts behind the reader, or behind the one a fenced space has already
const WAYS: Record<string, (id: string) => string[]> = { open: (id) => [...wrapOf(id)], fenced: (id) => [NODE, '-e', CUT, '--', `claude:${countFile(HOME, id, true)}`] };
const start = (wrap: string[], code: string, ...a: string[]): ChildProcess => { const [cmd, ...args] = [...wrap, NODE, '-e', code, '--', ...a]; return spawn(cmd!, args, { stdio: ['pipe', 'pipe', 'pipe'] }); };
const ended = (p: ChildProcess) => new Promise<{ code: number | null; sig: string | null; err: string }>((done) => { let err = ''; p.stderr!.on('data', (d) => { err += d; }); p.on('close', (code, sig) => done({ code, sig, err })); });
// writes a file to its output in pieces of odd sizes, so characters and lines are split
const FEED = `const b = require('fs').readFileSync(process.argv[1]); let i = 0, k = 0; const go = () => { while (i < b.length) { const n = [1, 7, 4093, 65537, 2, 300001][k++ % 6], d = b.subarray(i, i += n); if (!process.stdout.write(d)) return process.stdout.once('drain', go); if (k % 5 === 0) return setImmediate(go); } }; go();`;

const stream = Buffer.concat([
  Buffer.from(think(50, 50) + think(900, 850)),
  Buffer.from('{"type":"assistant","message":"é ☕ 👩‍🚀 ' + '語'.repeat(9000) + '"}\n'),
  Buffer.from('{"type":"system","subtype":"thinking_tok\n{{{ no json\n\n\r\n' + '}'.repeat(300) + '\n'),
  Buffer.from([0, 255, 254, 10, 0xc3, 10, 0xe2, 0x98]), Buffer.from('\n'),
  Buffer.from('{"type":"user","big":"' + 'x'.repeat(6_000_000) + '"}\n'),
  Buffer.from(JSON.stringify({ type: 'assistant', text: think(777777, 1) }) + '\n'),   // words of a chat that look like a count
  Buffer.from(JSON.stringify({ type: 'assistant', input: JSON.parse(think(888888, 1)) }) + '\n'),
  Buffer.from(think(-4, 1) + think('12' as any, 1) + think(1e30, 1)),
  ...Array.from({ length: 3000 }, (_, i) => Buffer.from(think(10 * (i + 1), 10) + JSON.stringify({ type: 'stream_event', i, s: '✓'.repeat(i % 50) }) + '\n')),
  Buffer.from('the last line has no end 语'),
]);
const FILE = join(HOME, 'stream'); writeFileSync(FILE, stream);
const heard = (p: ChildProcess, slow: boolean) => { const got: Buffer[] = []; p.stdout!.on('data', (d) => { got.push(d); if (slow && got.length % 8 === 0) { p.stdout!.pause(); setTimeout(() => p.stdout!.resume(), 15); } }); return () => Buffer.concat(got); };

for (const slow of [false, true]) test(`the same bytes in the same order, ${slow ? 'a slow reader' : 'a fast one'}`, async () => {
  const id = chat(), p = start(WAYS.open!(id), FEED, FILE), got = heard(p, slow), e = await ended(p);
  assert.deepEqual([e.code, e.sig, e.err], [0, null, '']); assert.ok(got().equals(stream), `${got().length} of ${stream.length} bytes`);
  assert.deepEqual(countsOf(HOME, id).map(([, c]) => c), [900, 30000], 'one number for each stretch, its last');
});
// The other end of a pipe that never waits: a write takes what fits, or nothing. Node gives its programs one that waits, so Perl plays the engine here, slow to start and slow to read.
const THRIFTY = `use Fcntl; pipe(R, W); fcntl(W, F_SETFL, O_WRONLY | O_NONBLOCK) or die; my $k = fork; if (!$k) { close R; open(STDOUT, '>&', \\*W); close W; exec @ARGV; die; }
close W; close STDIN; binmode STDOUT; select(undef, undef, undef, 0.3); my ($i, $d) = (0); while (sysread(R, $d, 3001)) { print $d; select(undef, undef, undef, 0.002) if $i++ % 8 == 0; } waitpid($k, 0); exit($? >> 8);`;
for (const way of ['open', 'fenced']) test(`a pipe that is not blocking, slow at its other end, and a line larger than it holds: the same bytes, ${way}`, async () => {
  const id = chat(), text = way === 'open' ? stream : Buffer.from(think(900, 900) + '{"type":"assistant","message":"' + '語é'.repeat(400_000) + '"}\n' + think(30000, 30000) + 'the end'), file = join(HOME, `thrifty-${way}`); writeFileSync(file, text);   // the fenced one reads text, as ever
  const p = start(['/usr/bin/perl', '-e', THRIFTY, ...WAYS[way]!(id)], FEED, file), got = heard(p, false), e = ended(p); p.stdin!.end(); const r = await e;
  assert.ok(got().equals(text), `${got().length} of ${text.length} bytes`); assert.deepEqual([r.code, r.err], [0, '']); assert.deepEqual(countsOf(HOME, id).map(([, c]) => c), [900, 30000]);
});
test('input goes through as it is, its end too', async () => {
  const p = start(WAYS.open!(chat()), `process.stdin.pipe(process.stdout); process.stdin.on('end', () => { process.exitCode = 5; });`), got = heard(p, false), e = ended(p); p.stdin!.end(stream);
  assert.equal((await e).code, 5); assert.ok(got().equals(stream));
});
test('nothing is held back: a piece of a line arrives while the line is not over', async () => {
  const p = start(WAYS.open!(chat()), `process.stdout.write('{"half'); process.stdin.on('data', () => process.exit(0));`), got = heard(p, false), e = ended(p);
  await until(() => got().length === 6, 'half a line'); p.stdin!.write('x'); await e;
});
test('a count that cannot be written, and one no longer possible, cost the chat nothing', async () => {
  const id = chat(), wrap = WAYS.open!(id); mkdirSync(countFile(HOME, id));   // a folder stands where the file goes
  const p = start(wrap, FEED, FILE), got = heard(p, false), e = await ended(p);
  assert.deepEqual([e.code, e.err], [0, '']); assert.ok(got().equals(stream)); assert.deepEqual(countsOf(HOME, id), []);
});

test('signals and exit codes are the program\'s own, and it keeps the process id', async () => {
  const run = async (code: string, sig?: NodeJS.Signals) => { const p = start(WAYS.open!(chat()), code), got = heard(p, false), e = ended(p); await until(() => got().length, 'its first word'); const own = Number(got().toString().split(' ')[0]); if (sig) p.kill(sig); const r = await e; assert.equal(own, p.pid); return [r.code, r.sig, got().toString().split(' ')[1]]; };
  const say = `process.stdout.write(process.pid + ' ');`;
  for (const c of [0, 3, 143]) assert.deepEqual(await run(`${say} setTimeout(() => process.exit(${c}), 50)`), [c, null, '']);
  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP', 'SIGFPE', 'SIGKILL'] as const) assert.deepEqual(await run(`${say} setInterval(() => {}, 1e3)`, s), [null, s, '']);
  assert.deepEqual(await run(`${say} process.on('SIGTERM', () => { process.stdout.write('bye'); process.exitCode = 9; clearInterval(t); }); const t = setInterval(() => {}, 1e3)`, 'SIGTERM'), [9, null, 'bye'], 'its last words arrive');
  assert.deepEqual(await run(`${say} process.kill(process.pid, 'SIGABRT'); setInterval(() => {}, 1e3)`), [null, 'SIGABRT', '']);
});
test('no signal is ignored that was not before', () => {   // a shell, as Node sets its own anew
  const [cmd, ...a] = [...wrapOf(chat()), '/bin/sh', '-c', 'kill -FPE $$; echo lives'], r = spawnSync(cmd!, a, { encoding: 'utf8' }); assert.deepEqual([r.signal, r.stdout], ['SIGFPE', '']);
});
test('a program that is not there ends as one that did not start', () => {
  const [cmd, ...a] = [...wrapOf(chat()), join(HOME, 'nothing')], r = spawnSync(cmd!, a, { encoding: 'utf8' }); assert.equal(r.status, 127); assert.match(r.stderr, /nothing/);
});
// The reader is the one child the stand-in has before it starts any.
const TALK = `const kid = require('child_process').spawnSync('/usr/bin/pgrep', ['-P', String(process.pid)], { encoding: 'utf8' }).stdout.trim(); process.stderr.write(process.pid + ' ' + kid + '\\n');
process.stdout.on('error', (e) => { process.stderr.write(e.code + '\\n'); process.exit(4); }); setInterval(() => process.stdout.write('tick\\n'), 20);`;
test('the engine closes the pipe: the program hears of it, and no process stays', async () => {
  const p = start(WAYS.open!(chat()), TALK); let err = ''; p.stderr!.on('data', (d) => { err += d; }); await until(() => err.includes('\n'), 'its first word');
  p.stdout!.destroy(); const code = await new Promise((r) => p.on('exit', r)); assert.equal(code, 4); assert.match(err, /EPIPE/);
  const kid = Number(err.split('\n')[0]!.split(' ')[1]); assert.ok(kid > 0); await until(() => !alive(kid), 'the reader is gone');
});

test('the reader itself is killed: the chat ends as on a closed pipe, and no process stays', async () => {
  const p = start(WAYS.open!(chat()), TALK); let err = ''; p.stderr!.on('data', (d) => { err += d; }); p.stdout!.resume(); await until(() => err.includes('\n'), 'its first word');
  const kid = Number(err.split('\n')[0]!.split(' ')[1]); assert.ok(kid > 0, 'the reader is its child'); const e = ended(p); process.kill(kid, 'SIGTERM'); process.kill(kid, 'SIGHUP'); await nap(200); assert.ok(alive(kid) && p.exitCode === null, 'a signal for all of them does not cut off the last words');
  process.kill(kid, 'SIGKILL'); assert.equal((await e).code, 4); assert.match(err, /EPIPE/); assert.equal(alive(kid), false);
});

test('nobody is left behind when the program is killed, and none of the words is kept', async () => {
  const id = chat(), wrap = WAYS.open!(id), p = start([...wrap], `process.stdout.write(${JSON.stringify(think(3100, 3100))} + 'secret words\\n'); setInterval(() => {}, 1e3)`), got = heard(p, false), e = ended(p);
  await until(() => got().includes('words'), 'its words'); await until(() => countsOf(HOME, id).length, 'the count'); p.kill('SIGKILL'); await e;   // close comes only once nobody holds its output any more
  assert.match(readFileSync(countFile(HOME, id), 'utf8'), /^[\d. \n]+$/); assert.equal(countsOf(HOME, id)[0]![1], 3100); assert.ok(Math.abs(countsOf(HOME, id)[0]![0] - Date.now()) < 5000);
  dropCounts(HOME, id); assert.equal(existsSync(countFile(HOME, id)), false); assert.deepEqual(countsOf(HOME, id), []);
});
test('a chat that starts again goes on in its file', async () => {
  const id = chat(); for (const c of [100, 700]) await ended(((p) => (p.stdout!.resume(), p))(start(WAYS.open!(id), `process.stdout.write(${JSON.stringify(think(c, 40))})`)));
  assert.deepEqual(countsOf(HOME, id).map(([, c]) => c), [100, 700]);
});
test('a fenced space: the reader that is there already counts, with no process more', async () => {
  const id = chat(), text = think(50, 50) + think(900, 850) + JSON.stringify({ type: 'assistant', text: think(7, 7) }) + '\n' + think(20, 20) + '{"type":"user","text":"é"}\n';
  const p = start(WAYS.fenced!(id), `process.stdout.write(${JSON.stringify(text)}); process.stdin.on('end', () => process.exit(3)); process.stdin.resume();`), got = heard(p, false), e = ended(p); p.stdin!.end();
  assert.equal((await e).code, 3); assert.equal(got().toString(), text); assert.deepEqual(countsOf(HOME, id).map(([, c]) => c), [900, 20]);
  const bad = chat(); mkdirSync(countFile(HOME, bad)); const q = start(WAYS.fenced!(bad), `process.stdout.write(${JSON.stringify(text)})`), g = heard(q, false); q.stdin!.end(); assert.equal((await ended(q)).code, 0); assert.equal(g().toString(), text);
});
test('the switch, a strange chat id and a Perl with orders of its own: it starts as before', () => {
  assert.equal(countStart(HOME, '../x', {}), undefined); assert.equal(countStart(HOME, 'a', { PERL5OPT: '-w' }), undefined);
  writeFileSync(join(HOME, 'bakery-fence', OFF), ''); assert.equal(countStart(HOME, 'a', {}), undefined); assert.equal(countFile(HOME, 'a', true), ''); rmSync(join(HOME, 'bakery-fence', OFF)); assert.ok(countStart(HOME, 'a', {}));
});
test('a language this machine does not have puts no word in the chat', () => {
  const [cmd, ...a] = [...wrapOf(chat()), '/usr/bin/env'], r = spawnSync(cmd!, a, { encoding: 'utf8', env: { LANG: 'xx_YY.UTF-8', KEPT: '1' } });
  assert.equal(r.stderr, ''); assert.deepEqual(r.stdout.split('\n').filter(Boolean).sort().filter((l) => !/^(_|PWD|SHLVL|__CF.*)=/.test(l)), ['KEPT=1', 'LANG=xx_YY.UTF-8'], 'and its environment is its own');
});

if (process.env.COUNT_BENCH) test('what it costs', async () => {
  const ECHO = `process.stdin.on('data', (d) => process.stdout.write(d));`, mid = (l: number[]) => l.sort((a, b) => a - b)[l.length >> 1]!;
  const trip = async (wrap: string[]) => { const p = start(wrap, ECHO), l: number[] = []; for (let i = 0; i < 2000; i++) { const t = process.hrtime.bigint(); p.stdin!.write('{"type":"stream_event"}\n'); await new Promise((r) => p.stdout!.once('data', r)); if (i >= 200) l.push(Number(process.hrtime.bigint() - t) / 1000); } p.stdin!.end(); await ended(p); return mid(l); };
  const first = async (wrap: string[]) => { const l: number[] = []; for (let i = 0; i < 15; i++) { const [cmd, ...a] = [...wrap, '/bin/echo', 'x'], t = performance.now(), p = spawn(cmd!, a); await new Promise((r) => p.stdout!.once('data', r)); l.push(performance.now() - t); } return mid(l); };
  const pour = async (wrap: string[]) => { const t = performance.now(), p = start(wrap, FEED, FILE); p.stdout!.resume(); await ended(p); return performance.now() - t; };
  for (let i = 0; i < 5; i++) { const w = wrapOf(chat()); console.log(`run ${i + 1}  a line there and back: ${(await trip([])).toFixed(0)} | ${(await trip(w)).toFixed(0)} us   start: ${(await first([])).toFixed(1)} | ${(await first(w)).toFixed(1)} ms   ${(stream.length / 1e6).toFixed(1)} MB: ${(await pour([])).toFixed(0)} | ${(await pour(w)).toFixed(0)} ms   (without | with)`); }
});
