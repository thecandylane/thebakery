// node --test desk/record.check.ts: the security record (engine/server/record.ts). What each door refuses is one line in the words it used, no secret gets in, a flood stays small, and no answer of a door depends on it.
// SHOW=1 prints the lines that the real server and the phone's door wrote here.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { freePort, nap, standIn, until } from './engine.fixture.ts';
import { Gate } from './engine/server/gate.ts';
import { loginOf, pathOf, phoneOf, recordAt, securityRecord } from './engine/server/record.ts';
import { BY, LIMITS, phoneDoor } from './phone-door.ts';

const TOP = mkdtempSync(join(tmpdir(), 'record-')); after(() => rmSync(TOP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
const fresh = () => mkdtempSync(join(TOP, 'd'));
const textIn = (dir: string) => (existsSync(dir) ? readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('') : '');
const linesIn = (dir: string, name = 'doors'): any[] => { try { return readFileSync(join(dir, `${name}.jsonl`), 'utf8').trimEnd().split('\n').map((l) => JSON.parse(l)); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []; throw e; } };
const show = (l: any[]) => { if (process.env.SHOW) for (const x of l) console.log(JSON.stringify(x)); };
const quiet = async <T>(f: () => T | Promise<T>): Promise<{ v: T; said: number }> => { const say = console.error; let said = 0; console.error = () => { said++; }; try { return { v: await f(), said }; } finally { console.error = say; } };
const ME = 'owner@example.com', NAME = 'mac.tail1234.ts.net';

interface Ask { method?: string; body?: unknown; headers?: Record<string, string | undefined> }
interface Said { status: number; headers: Record<string, any>; text: string }
const call = (port: number, path: string, base: Record<string, string>, o: Ask = {}): Promise<Said> => new Promise((done, fail) => {
  const text = o.body === undefined ? undefined : JSON.stringify(o.body), head = { ...base, ...(text === undefined ? {} : { 'Content-Type': 'application/json' }), ...o.headers };
  const r = request({ host: '127.0.0.1', port, path, method: o.method ?? (text === undefined ? 'GET' : 'POST'), headers: Object.fromEntries(Object.entries(head).filter(([, v]) => v !== undefined)) as Record<string, string>, agent: false }, (m) => { let b = ''; m.setEncoding('utf8'); m.on('data', (x) => { b += x; }); m.on('error', fail); m.on('end', () => done({ status: m.statusCode!, headers: m.headers, text: b })); });
  r.on('error', fail); r.setTimeout(20000, () => r.destroy(new Error('no answer'))); r.end(text);
});

// The phone's door as it stands on this Mac, with a stand-in for the desk behind it.
async function door(own?: ReturnType<typeof securityRecord>) {
  const data = fresh(), at = recordAt(data), note = own ?? securityRecord(() => at, 'doors'), asked: any[] = [], port = await freePort();
  const desk = createServer((q, r) => { q.resume(); asked.push(q.headers); r.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}'); }); await new Promise<void>((r) => desk.listen(0, '127.0.0.1', r));
  const terms = { list: async () => [], make: async () => ({}), watch: async () => { throw new Error('none'); }, end: async () => { /* none */ } };
  const d = phoneDoor({ data, desk: (desk.address() as AddressInfo).port, port, pass: () => ({}), name: NAME, log: () => { /* another file */ }, terms: terms as any, docs: true, page: { version: () => 'one', build: async () => { /* made */ }, serve: async () => false } as any, note: note.note });
  const home = `https://${NAME}:${port}`, go = (path: string, o: Ask = {}) => call(port, path, { Host: `${NAME}:${port}`, 'Tailscale-User-Login': ME, ...(o.body === undefined ? {} : { Origin: home }) }, o);
  const code = async (): Promise<string> => (await d.act({ op: 'add' }) as any).code;
  return { at, data, d, go, code, asked, note, end: () => { d.stop(); desk.close(); desk.closeAllConnections(); } };
}

describe('the security record', { concurrency: 4 }, () => {
test('one object on a line, for this account alone, in a folder with nothing else in it', () => {
  const dir = fresh(), at = recordAt(join(dir, 'server')), r = securityRecord(() => at, 'doors');
  assert.equal(at, join(dir, 'record'), 'beside server, not inside it'); assert.equal(recordAt('/x/bakery-phone'), '/x/bakery-phone/record');
  r.note({ door: 'desk', event: 'refused', why: 'wrong host', method: 'GET', path: '/live/state' }); assert.ok(!existsSync(at), 'a refusal waits for its count'); r.note({ door: 'phone', event: 'paired', who: 'iPhone 12345678' }, true); r.flush();
  assert.equal(statSync(at).mode & 0o777, 0o700); assert.equal(statSync(join(at, 'doors.jsonl')).mode & 0o777, 0o600); assert.deepEqual(readdirSync(at), ['doors.jsonl']);
  assert.ok(readFileSync(join(at, 'doors.jsonl'), 'utf8').endsWith('}\n')); const [a, b] = linesIn(at);
  assert.deepEqual(Object.keys(b), ['time', 'machine', 'door', 'event', 'why', 'method', 'path', 'count']); assert.deepEqual([a.event, a.who, a.count, b.why, b.count], ['paired', 'iPhone 12345678', 1, 'wrong host', 1]); assert.match(b.time, /^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
});

test('a path, a login and a name of a phone, only as they may be written', () => {
  assert.equal(pathOf('/live/state?key=secret'), '/live/state'); assert.equal(pathOf('/live/state%3Fkey=secret'), '/live/state'); assert.equal(pathOf('/a#secret'), '/a'); assert.equal(pathOf('/a;s=secret'), '/a'); assert.equal(pathOf('http://user:secret@host/a'), '');
  assert.equal(pathOf(`/live/${'k'.repeat(43)}`), '/live/*'); assert.equal(pathOf('/' + 'a/'.repeat(100)).length, 60); assert.equal(pathOf(undefined), '');
  assert.equal(loginOf(ME), ME); for (const v of ['a b@c', 'secret', '', undefined, ['x@y'], 'a@' + 'b'.repeat(200)]) assert.equal(loginOf(v), '');
  assert.equal(phoneOf({ id: '12345678-9abc', name: 'iPhone\n2 by mini' }), 'iPhone2 by mini 12345678');
});

test('10,000 tries are few lines with the right count, and what is sure is never dropped', async () => {
  const at = join(fresh(), 'record'), r = securityRecord(() => at, 'doors', 300), t = Date.now();
  for (let i = 0; i < 10000; i++) r.note({ door: 'phone', event: 'refused', why: 'Not let in', method: 'GET', path: '/live/state', who: ME });
  for (let i = 0; i < 10000; i++) r.note({ door: 'phone', event: 'refused', why: 'Not let in', method: 'GET', path: `/x${i}`, who: 'other@example.com' });
  r.note({ door: 'phone', event: 'paired', who: 'iPhone 12345678' }, true);
  assert.ok(Date.now() - t < 2000, 'a try costs next to nothing');
  await until(() => linesIn(at).length > 1, 'the minute to end', 5000); await nap(50); const l = linesIn(at), of = (who: string) => l.filter((x) => x.who === who);
  assert.deepEqual(of(ME).map((x) => x.count), [10000]); assert.equal(of('other@example.com').length, 31); assert.equal(of('other@example.com').reduce((n, x) => n + x.count, 0), 10000);
  assert.deepEqual([of('other@example.com').at(-1).why, of('other@example.com').at(-1).count], ['more than 30 different lines in a minute', 9970]); assert.equal(of('iPhone 12345678').length, 1);
  // the next minute counts anew
  r.note({ door: 'phone', event: 'refused', why: 'Not let in', who: ME }); r.flush(); assert.equal(linesIn(at).at(-1).count, 1);
  // one that names itself anew each time
  for (let i = 0; i < 10000; i++) r.note({ door: 'phone', event: 'refused', why: 'Not here', path: `/${i}`, who: `u${i}@example.com` }); const before = l.length + 1; r.flush();
  const more = linesIn(at).slice(before); assert.ok(more.length <= 51, `${more.length} lines`); assert.equal(more.reduce((n, x) => n + x.count, 0), 10000);
});

test('a full file turns over and the last lines stay, a line that was cut short costs itself alone, and what looks like a key is left out', () => {
  const at = join(fresh(), 'record'), file = join(at, 'doors.jsonl'), r = securityRecord(() => at, 'doors'), one = (who: string) => r.note({ door: 'phone', event: 'paired', who }, true);
  one('first'); for (const who of ['second', 'third']) { appendFileSync(file, `${JSON.stringify({ who: 'z', fill: 'z'.repeat(1000) })}\n`.repeat(2200)); one(who); }
  assert.deepEqual(readdirSync(at).sort(), ['doors.jsonl', 'doors.old.jsonl']); assert.deepEqual(linesIn(at).map((x) => x.who), ['third']); assert.equal(linesIn(at, 'doors.old')[0].who, 'second');
  appendFileSync(file, '{"time":"2026'); one('fourth'); assert.equal(JSON.parse(readFileSync(file, 'utf8').trimEnd().split('\n').at(-1)!).who, 'fourth');
  r.note({ door: 'card', event: 'answered', tool: 'ghp_' + 'a'.repeat(36), chat: 'c' }, true); assert.doesNotMatch(textIn(at), /ghp_/);
});

test('the phone door: each refusal is a line in its own words, and nothing that was typed or carried is in it', async () => {
  const x = await door();
  try {
    const PLANT = { code: 'WRNGCDE7', cookie: 'C'.repeat(43), bearer: 'B'.repeat(43), query: 'queryplant', body: 'bodyplant', header: 'headerplant' }, code = await x.code();
    const odd = { Cookie: `__Host-bakery=${PLANT.cookie}`, 'X-Odd': PLANT.header, Authorization: `Bearer ${PLANT.bearer}` };
    const says = async (status: number, path: string, o: Ask = {}) => { const r = await x.go(path, { ...o, headers: { ...odd, ...o.headers } }); assert.equal(r.status, status, `${path}: ${r.text.slice(0, 80)}`); return r; };
    await says(403, `/live/state?q=${PLANT.query}`); await says(403, '/live/state', { headers: { Host: PLANT.header } }); await says(403, '/live/state', { headers: { 'Tailscale-User-Login': undefined } }); await says(403, '/live/state', { headers: { 'Tailscale-User-Login': PLANT.header } });
    await says(403, '/live/send', { body: { text: PLANT.body }, headers: { Origin: `https://${PLANT.header}.example` } }); await says(404, `/a//b?${PLANT.query}`); await says(405, '/live/state', { method: 'DELETE' });
    await says(403, '/pair', { body: { code: PLANT.code } }); const yes = await x.go('/pair', { body: { code }, headers: { 'User-Agent': 'iPhone' } }); assert.equal(yes.status, 200);
    const Cookie = String(yes.headers['set-cookie'][0]).split(';')[0]!, headers = { Cookie }, id = (await x.d.act({ op: 'list' }) as any).phones[0].id as string, who = `iPhone ${id.slice(0, 8)}`;
    await says(404, `/live/fence?q=${PLANT.query}`, { headers }); await says(403, '/live/term', { headers, body: { op: 'list', space: PLANT.body } }); await says(200, '/live/doors', { headers, body: { origin: `https://${PLANT.body}.example` } });
    await x.d.act({ op: 'term', id, on: true }); for (let i = 0; i < LIMITS.calls + 5; i++) await x.go('/live/term', { headers, body: { op: 'list', space: 'p' } });
    await says(200, '/live/answer', { headers, body: { id: 'a', ask: 'q', decision: 'allow', said: PLANT.body } }); assert.equal(x.asked.at(-1)[BY], who, 'the desk hears which phone pressed'); await says(200, '/live/stop', { headers: { ...headers, [BY]: 'forged' }, body: { id: 'a' } }); assert.equal(x.asked.at(-1)[BY], undefined, 'and nothing a phone says of itself');
    await x.d.act({ op: 'remove', id }); x.note.flush(); const l = linesIn(x.at), text = textIn(x.data + '/record');
    const has = (o: object) => assert.ok(l.some((a) => Object.entries(o).every(([k, v]) => a[k] === v)), `${JSON.stringify(o)} in\n${text}`);
    for (const o of [{ event: 'code-opened' }, { why: 'Not let in', method: 'GET', path: '/live/state', who: ME, count: 1 }, { why: 'Not here', who: ME }, { why: 'Not here', who: undefined }, { why: 'wrong origin', method: 'POST', path: '/live/send', who: ME }, { why: 'not found', path: '/a//b' }, { why: 'not found', method: 'DELETE' }, { why: 'Wrong or old code', path: '/pair', who: ME },
      { event: 'paired', who }, { why: 'not on the list', path: '/live/fence', who }, { why: 'Turn on at the Mac', path: '/live/term', who }, { why: 'Not a machine of this tailnet', who }, { why: 'Too fast', who }, { event: 'removed', who }]) has({ door: 'phone', ...o });
    for (const [k, v] of Object.entries({ ...PLANT, code2: code, cookie2: Cookie.split('=')[1]!, whole: id })) assert.ok(!text.includes(v), `${k} is in the record`);
    show(l);
  } finally { x.end(); }
});

test('a folder that cannot be written changes no answer', async () => {
  const run = async (note?: ReturnType<typeof securityRecord>) => {
    const x = await door(note), out: string[] = [];
    try {
      const c = await x.code(); for (const [p, o] of [['/live/state', {}], ['/live/state', { headers: { Host: 'x' } }], ['/pair', { body: { code: 'AAAAAAAA' } }], ['/a//b', {}]] as [string, Ask][]) { const r = await x.go(p, o); out.push(`${r.status} ${r.text}`); }
      const yes = await x.go('/pair', { body: { code: c } }); out.push(`${yes.status} ${yes.text}`); x.note.flush(); out.push(String((await x.go('/live/can', { headers: { Cookie: String(yes.headers['set-cookie'][0]).split(';')[0] } })).status)); return out;
    } finally { x.end(); }
  };
  const file = join(fresh(), 'a-file'); writeFileSync(file, ''); const good = await run(), bad = await quiet(() => run(securityRecord(() => join(file, 'record'), 'doors')));
  assert.deepEqual(bad.v, good); assert.ok(bad.said >= 1 && bad.said < 5, 'the log hears of it'); assert.equal(good.at(-1), '200');
  const dir = await quiet(() => run(securityRecord(() => { throw new Error('no folder'); }, 'doors'))); assert.deepEqual(dir.v, good);
});

test('the fence: a line when it refuses a host', { timeout: 30000 }, async () => {
  const home = fresh(), at = join(home, 'record'), r = securityRecord(() => at, 'fence'), gate = new Gate(home); gate.refused = (chat, host, why) => r.note({ door: 'fence', event: 'refused', why, host, chat });
  try {
    const p = (await gate.launch('chat-1', 'one', home))!, ask = (url: string) => new Promise<void>((done) => execFile('/usr/bin/curl', ['-sS', '--max-time', '5', '--proxy', p.proxy, url], () => done()));
    for (const url of ['http://telemetry.datadoghq.com/pathplant?queryplant', 'http://telemetry.datadoghq.com/', 'http://169.254.169.254/latest', 'http://pypi.org:8080/']) await ask(url);
    r.flush(); const l = linesIn(at, 'fence'); show(l);
    assert.deepEqual(l.map((x) => [x.door, x.chat, x.host, x.why, x.count]), [['fence', 'chat-1', 'telemetry.datadoghq.com', 'The owner did not allow telemetry.datadoghq.com for this project', 2], ['fence', 'chat-1', '169.254.169.254', 'A named internet host is required', 1], ['fence', 'chat-1', 'pypi.org', 'Only web ports are allowed', 1]]);
    assert.doesNotMatch(textIn(at), /plant/); assert.ok(!textIn(at).includes(p.token.split(':')[1]!)); assert.deepEqual(readdirSync(at), ['fence.jsonl']);
  } finally { gate.close(); }
});

// ---- the real server, with a stand-in for the engine
async function real(files: string, e: Awaited<ReturnType<typeof standIn>>, dir: string) {
  const port = await freePort(), kid = spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], { cwd: dir, stdio: 'ignore', env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH!, HOME: dir, TMPDIR: process.env.TMPDIR ?? tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: files, PASEO_HOME: join(dir, 'engine'), PASEO_BIN: e.bin, PASEO_WS: String(e.port), PORT: String(port), DESK_PHONE_PORT: String(await freePort()) } });
  const B = `127.0.0.1:${port}`, go = (path: string, o: Ask = {}) => call(port, path, { Host: B, ...(o.body === undefined ? {} : { Origin: `http://${B}` }) }, o);
  await until(() => go('/live/mac').then(() => true, () => false), 'the desk', 40000).catch((e) => { kid.kill('SIGKILL'); throw e; });   // any answer: behind a fence it cannot ask for this Mac's numbers
  return { go, kid, stop: () => new Promise<string>((r) => { kid.once('exit', (code, signal) => r(String(signal ?? code))); kid.kill(); }) };
}
test('the desk: its own refusals, and who answered which card', { timeout: 120000 }, async () => {
  const dir = fresh(), files = join(dir, 'app', 'server'), at = recordAt(files), e = await standIn(join(dir, 'engine')), one = (id: string, name: string, input: object, more = {}) => ({ id, name, kind: 'tool', title: 'titleplant', input, ...more });
  const asks = [one('p1', 'Bash', { command: 'echo commandplant' }), one('p2', 'Edit', {}, { detail: { type: 'edit', filePath: '/a' } }), one('p3', 'AskUser', { question: 'wordsplant' }, { kind: 'question' }), one('p4', 'Bash', { command: 'ls' })];
  e.chats.set('kid', { rows: ['one'], queue: [], subs: [], asks }); e.chats.set('orc', { rows: ['one'], queue: [], subs: [], calls: [] });
  const d = await real(files, e, dir);
  try {
    const key = JSON.parse(readFileSync(join(files, 'door.json'), 'utf8')).key as string, K = { 'x-bakery-door': key };
    assert.equal((await d.go('/live/state', { headers: K })).status, 200); await d.go('/live/chat?id=kid', { headers: K });
    const no = async (path: string, o: Ask = {}) => { const r = await d.go(path, o); assert.ok([401, 403].includes(r.status), `${path}: ${r.status}`); };
    await no('/live/state?plant=queryplant'); await no('/live/state', { headers: { 'x-bakery-door': 'keyplant' } }); await no('/live/state', { headers: { ...K, Host: 'hostplant.example' } }); await no('/live/send', { headers: { ...K, Origin: 'http://originplant.example' }, body: { id: 'kid', text: 'bodyplant' } });
    await no('/live/docs', { headers: { ...K, Origin: 'http://originplant.example' }, body: { op: 'new' } }); await no('/mcp', { headers: { Authorization: 'Bearer tokenplant' }, body: {} });
    for (const path of ['//', 'http://a:99999/']) assert.equal((await d.go(path)).status, 400);   // no address at all: an answer, and the desk stands
    const press = async (ask: string, decision: string, more: object = {}, said = '{"texts":["answerplant"]}') => JSON.parse((await d.go('/live/answer', { headers: { ...K, ...more }, body: { id: 'kid', ask, decision, said } })).text);
    assert.deepEqual(await press('p1', 'allow'), { ok: true }); assert.deepEqual(await press('p2', 'deny', { [BY]: 'iPhone 12345678' }), { ok: true }); assert.deepEqual(await press('p3', 'allow'), { ok: true }); assert.equal((await press('p9', 'action:decisionplant')).ok, false);
    // another chat answers the last one, by the tool for it
    e.chats.get('orc')!.calls!.push({ type: 'tool_call', name: 'mcp__paseo__respond_to_permission', callId: 't', status: 'completed', detail: { type: 'unknown', input: { agentId: 'kid', requestId: 'p4', response: { behavior: 'allow', message: 'messageplant' } } } }); e.chats.get('kid')!.asks = [];
    await until(async () => { await d.go('/live/state', { headers: K }); return linesIn(at).some((x) => x.by === 'chat'); }, 'the other chat', 20000);
    assert.ok(!linesIn(at).some((x) => x.event === 'refused'), 'their minute is not over'); assert.equal(await d.stop(), 'SIGTERM', 'it ends as before, and what was counted is written then');
    const l = linesIn(at), text = textIn(at); show(l);
    const cards = l.filter((x) => x.event === 'answered').map((x) => [x.chat, x.card, x.tool, x.decision, x.by, x.who, x.why]);
    assert.deepEqual(cards, [['kid', 'command', 'Bash', 'allow', 'owner', undefined, undefined], ['kid', 'edit', 'Edit', 'deny', 'phone', 'iPhone 12345678', undefined], ['kid', 'question', 'AskUser', 'allow', 'owner', undefined, undefined], ['kid', 'command', 'Bash', 'allow', 'chat', 'orc', undefined], ['kid', undefined, undefined, 'other', 'owner', undefined, 'not confirmed']]);
    const refused = l.filter((x) => x.event === 'refused').map((x) => [x.door, x.why, x.method, x.path, x.count]);
    assert.deepEqual(refused, [['desk', 'Open Bakery OS', 'GET', '/live/state', 2], ['desk', 'wrong host', 'GET', '/live/state', 1], ['desk', 'wrong origin', 'POST', '/live/send', 1], ['desk', 'wrong origin', 'POST', '/live/docs', 1], ['desk', refused[4]?.[1], 'POST', '/mcp', 1], ['desk', 'not an address', 'GET', '//', 1], ['desk', 'not an address', 'GET', undefined, 1]]); assert.match(String(refused[4]![1]), /^(unauthorized|forbidden)$/);
    assert.doesNotMatch(text, /plant/); assert.ok(!text.includes(key)); assert.deepEqual(readdirSync(at), ['doors.jsonl']);
  } finally { d.kid.kill('SIGKILL'); e.stop(); }
});
test('the desk answers the same where the record cannot be written', { timeout: 60000 }, async () => {
  const dir = fresh(), files = join(dir, 'app', 'server'), e = await standIn(join(dir, 'engine')); e.chats.set('kid', { rows: ['one'], queue: [], subs: [], asks: [{ id: 'p1', name: 'Bash', kind: 'tool', input: { command: 'ls' } }] });
  mkdirSync(join(dir, 'app')); writeFileSync(recordAt(files), 'in the way'); const d = await real(files, e, dir);
  try {
    assert.equal((await d.go('/live/state', { headers: { Host: 'x' } })).text, '{"error":"wrong host"}'); const K = { 'x-bakery-door': JSON.parse(readFileSync(join(files, 'door.json'), 'utf8')).key };
    assert.equal((await d.go('/live/answer', { headers: K, body: { id: 'kid', ask: 'p1', decision: 'allow' } })).text, '{"ok":true}'); assert.equal((await d.go('/live/state')).status, 403); assert.equal(await d.stop(), 'SIGTERM');
  } finally { d.kid.kill('SIGKILL'); e.stop(); }
});
});
