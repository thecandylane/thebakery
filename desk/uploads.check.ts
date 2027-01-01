// node --test desk/uploads.check.ts: a large file goes up to the real server of the desk as its bytes, straight to the disk; what is cut off, taken back or never sent leaves nothing.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { ClientRequest } from 'node:http';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { phoneDoor } from './phone-door.ts';
import { uploadsIn } from './uploads.ts';

const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), DIR = mkdtempSync(join(tmpdir(), 'uploads-')), DATA = join(DIR, 'desk'), UP = join(DATA, 'uploads'), MARKS = join(DATA, 'unsent');
const until = async (f: () => unknown, what: string, ms = 10000) => { for (const end = Date.now() + ms; !await f();) { if (Date.now() > end) assert.fail(`waited for ${what}`); await nap(50); } };
const freePort = () => new Promise<number>((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); }); });
const names = (d: string) => (existsSync(d) ? readdirSync(d).sort() : []), OLD = '11111111-1111-4111-8111-111111111111', KEPT = '22222222-2222-4222-8222-222222222222';
const BIG = join(DIR, 'big.zip'), SIZE = 200e6;
{ const some = randomBytes(1e6); for (let i = 0; i < SIZE / 1e6; i++) { some.writeUInt32BE(i, 0); writeFileSync(BIG, some, { flag: 'a' }); } }
const shaOf = async (f: string) => { const h = createHash('sha256'); for await (const c of createReadStream(f)) h.update(c); return h.digest('hex'); };

// what an earlier run left: one that was never sent, and one with no mark
for (const id of [OLD, KEPT]) { mkdirSync(join(UP, id), { recursive: true }); writeFileSync(join(UP, id, 'a.txt'), 'a'); }
mkdirSync(MARKS); writeFileSync(join(MARKS, OLD), '');
const port = await freePort(), HOST = `127.0.0.1:${port}`;
// the desk itself writes down what memory it has: ps is not allowed in a fence
const RSS = join(DIR, 'rss'), TELL = `data:text/javascript,${encodeURIComponent(`import { writeFileSync } from 'node:fs'; setInterval(() => writeFileSync(${JSON.stringify(RSS)}, String(process.memoryUsage().rss)), 20).unref();`)}`;
const desk = spawn(process.execPath, ['--import', TELL, join(import.meta.dirname, 'server.ts')], { cwd: DIR, stdio: 'ignore', env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH!, HOME: DIR, TMPDIR: process.env.TMPDIR ?? tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: DATA, PASEO_HOME: join(DIR, 'engine'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '2', PORT: String(port) } });
after(() => { desk.kill(); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
await until(() => fetch(`http://${HOST}/live/profiles`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false), 'the desk', 40000);

interface Said { status: number; json: any }
const start = (at: number, path: string, headers: Record<string, string | undefined>): { r: ClientRequest; said: Promise<Said> } => {
  const all = { Host: HOST, Origin: `http://${HOST}`, 'Content-Type': 'application/octet-stream', ...headers };
  const r = request({ host: '127.0.0.1', port: at, path, method: 'POST', agent: false, headers: Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) as Record<string, string> });
  const said = new Promise<Said>((done, fail) => { r.on('response', (m) => { let b = ''; m.on('data', (c) => { b += c; }); m.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* none */ } done({ status: m.statusCode!, json }); }); m.on('error', fail); }); r.on('error', fail); });
  said.catch(() => { /* one that is cut */ });
  return { r, said };
};
const up = (file: string, name: string, headers: Record<string, string | undefined> = {}, at = port): Promise<Said> => { const { r, said } = start(at, `/live/upload?${new URLSearchParams({ name, type: 'application/zip' })}`, { 'Content-Length': String(statSync(file).size), ...headers }); createReadStream(file).pipe(r); return said; };
const small = join(DIR, 'small'); writeFileSync(small, 'small');
const json = (act: string, body: object) => fetch(`http://${HOST}/live/${act}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: `http://${HOST}` }, body: JSON.stringify(body) }).then((r) => r.json()) as Promise<any>;
let had = 0; const memory = () => (had = Number(readFileSync(RSS, 'utf8')) || had);   // '' while it is being written

test('at its start the desk removes what was never sent, and nothing else', async () => {
  await until(() => !existsSync(join(UP, OLD)), 'the one never sent'); assert.deepEqual(names(UP), [KEPT]); assert.deepEqual(names(MARKS), []);
});

test('200 MB land whole, and the desk does not grow by them', async () => {
  await up(small, 'warm.txt');
  const was = memory(); let most = was; const eye = setInterval(() => { most = Math.max(most, memory()); }, 10);
  const r = await up(BIG, '../big\u0007 one.zip'); clearInterval(eye); console.log(`the desk grew by ${Math.round((most - was) / 1e6)} MB`);
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.data.name, 'big_ one.zip', 'its name is cleaned');
  const at = join(UP, r.json.data.id, 'big_ one.zip'); assert.equal(await shaOf(at), await shaOf(BIG)); assert.ok(most - was < 100e6, `${most - was}`);
  assert.equal(statSync(at).mode & 0o777, 0o600); assert.equal(statSync(join(UP, r.json.data.id)).mode & 0o777, 0o700); assert.ok(names(MARKS).includes(r.json.data.id), 'not sent yet');
  assert.deepEqual(await json('upload', { drop: KEPT }), { ok: true }); assert.ok(existsSync(join(UP, KEPT)), 'one without a mark is not taken off');
  await json('upload', { drop: '../uploads' }); assert.ok(existsSync(at));
  await json('upload', { drop: r.json.data.id }); assert.ok(!existsSync(at)); assert.ok(!names(MARKS).includes(r.json.data.id), 'taken off the message: its copy goes');
});

test('one that is cut off leaves nothing', async () => {
  const before = [names(UP), names(MARKS)], { r } = start(port, '/live/upload?name=cut.zip', { 'Content-Length': String(SIZE) });
  r.write(randomBytes(3e6)); const its = () => names(UP).find((d) => !before[0]!.includes(d)); await until(() => its() && existsSync(join(UP, its()!, 'cut.zip')) && statSync(join(UP, its()!, 'cut.zip')).size > 1e6, 'its first part');
  r.destroy(); await until(() => !its(), 'nothing left'); assert.deepEqual([names(UP), names(MARKS)], before);
});

test('no room is said in words, before the file came', async () => {
  const before = names(UP), { r, said } = start(port, '/live/upload?name=huge', { 'Content-Length': '9000000000000000' }); r.write('x');
  const s = await said; assert.equal(s.status, 413); assert.match(s.json.error, /^Not enough room on the disk: 9000 TB to come, .+ free, and 5 GB must stay free$/); r.destroy(); assert.deepEqual(names(UP), before);
});

test('who may: the same origin, this type, this call; and the way with JSON goes on for a page from before', async () => {
  const before = names(UP);
  for (const h of [{ Origin: 'https://evil.example' }, { Origin: undefined }, { 'Content-Type': 'text/plain' }, { 'Content-Type': undefined }, { Host: 'evil.example' }]) assert.equal((await up(small, 'x', h)).status, 403, JSON.stringify(h));
  { const { r, said } = start(port, '/live/send?name=x', { 'Content-Length': '1' }); r.end('x'); assert.equal((await said).status, 403, 'no other call takes bytes'); }
  { const { r, said } = start(port, '/live/upload?name=x', {}); r.write('x'); r.end('y'); assert.equal((await said).status, 413, 'it says how long it is'); }
  for (const n of ['', 'x'.repeat(201), '..']) assert.notEqual((await up(small, n)).status, 200, n);
  assert.deepEqual(names(UP), before);
});

test('a copy that was sent is kept, one that was refused is not', async () => {
  const data = join(DIR, 'store'), s = uploadsIn(data), at = (id: string) => existsSync(join(data, 'uploads', id)), one = async () => (await s.whole('a.txt', '', Buffer.from('a'))).id, a = await one(), b = await one(), c = await one(), d = await one(), old = new Date(Date.now() - 49 * 36e5);
  assert.deepEqual(await s.sent([a, b, 'none', '../x']), [a, b]); assert.deepEqual(await s.sent([a]), [], 'only once'); await s.back([b]);
  for (const id of [b, c]) utimesSync(join(data, 'unsent', id), old, old);
  await s.drop(a); await s.sweep(); assert.deepEqual([a, b, c, d].map(at), [true, false, false, true]); assert.ok(!s.files.has(c));
  await uploadsIn(data).sweep(); assert.deepEqual([a, d].map(at), [true, false], 'the next run of the desk');
});

test('by the phone\'s door: the same bytes, a limit of its own, and a cut one leaves nothing', async () => {
  const at = await freePort(), NAME = 'mac.tail1234.ts.net'; let cfg = {}; const door = phoneDoor({ data: join(DIR, 'door'), desk: port, port: at, pass: () => ({}), log: () => { /* quiet */ }, tailscale: async (a) => { if (a[0] === 'status') return JSON.stringify({ Self: { DNSName: `${NAME}.` } }); if (a[1] === 'status') return JSON.stringify(cfg); cfg = { TCP: { [at]: { HTTPS: true } }, Web: { [`${NAME}:${at}`]: { Handlers: { '/': { Proxy: `http://127.0.0.1:${at}` } } } } }; return ''; } });
  const its = { Host: `${NAME}:${at}`, Origin: `https://${NAME}:${at}`, 'Tailscale-User-Login': 'owner@example.com' };
  try {
    await door.act({ op: 'on' });
    const { code } = await door.act({ op: 'add' }) as any, pair = await new Promise<string>((done, fail) => { const r = request({ host: '127.0.0.1', port: at, path: '/pair', method: 'POST', headers: { ...its, 'Content-Type': 'application/json' } }, (m) => { m.resume(); done(String(m.headers['set-cookie']?.[0]).split(';')[0]!); }); r.on('error', fail); r.end(JSON.stringify({ code })); });
    const before = names(UP), Cookie = pair;
    assert.equal((await up(small, 'x', its, at)).status, 403, 'no phone of the book'); assert.equal((await up(small, 'x', { ...its, Cookie, Origin: 'https://evil.example' }, at)).status, 403);
    { const { r, said } = start(at, '/live/send', { ...its, Cookie, 'Content-Length': '1' }); r.end('x'); assert.equal((await said).status, 403); }
    for (const long of ['500000001', undefined]) { const { r, said } = start(at, '/live/upload?name=x', { ...its, Cookie, 'Content-Length': long }); r.write('x'); assert.equal((await said).status, 413, String(long)); r.destroy(); }
    assert.deepEqual(names(UP), before);
    const { r } = start(at, '/live/upload?name=cut.zip', { ...its, Cookie, 'Content-Length': String(SIZE) }); r.write(randomBytes(3e6)); await until(() => names(UP).length > before.length, 'its first part'); r.destroy(); await until(() => names(UP).length === before.length, 'nothing left');
    const was = process.memoryUsage().rss, ok = await up(BIG, 'from the phone.zip', { ...its, Cookie }, at); assert.equal(ok.status, 200, JSON.stringify(ok.json)); assert.ok(process.memoryUsage().rss - was < 150e6);
    assert.equal(await shaOf(join(UP, ok.json.data.id, 'from the phone.zip')), await shaOf(BIG)); assert.ok(readFileSync(join(MARKS, ok.json.data.id)).length === 0);
  } finally { door.stop(); }
});
