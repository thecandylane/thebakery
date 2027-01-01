import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { addressesOf, Gate, hostname, names, publicAddress, NETWORK_ACTIONS } from './server/gate.ts';
import { mcpReply } from './server/mcp.ts';
import { CAN, WALL, DESK_PORT, fence, PHONE_PORT, projectOf, real } from './server/fence.ts';

test('the pane says what the gate does not stop', () => {
  assert.match(readFileSync(join(import.meta.dirname, '../../client/fence.ts'), 'utf8'), /\['Allowed hosts', false\]/);
});

test('the owner gets the four network answers in order', () => {
  assert.deepEqual(NETWORK_ACTIONS.map((a) => a.label), ['Allow', 'Everywhere', 'Once', 'Refuse']);
  assert.deepEqual(NETWORK_ACTIONS.map((a) => a.ok), [true, true, true, false]);
});

test('chats of an engine that is gone end; a reload of the same engine keeps them', async () => {
  const home = mkdtempSync(join(tmpdir(), 'gate-engine-'));
  const said = (pass: { proxy: string }) => new Promise<string>((done) => execFile('/usr/bin/curl', ['-sS', '--max-time', '3', '--proxy', pass.proxy, 'http://api.anthropic.com:81/'], (_e, out) => done(out)));
  try {
    let gate = new Gate(home, undefined, 300, 111); const p = (await gate.launch('a', 'one', home))!; gate.close();
    gate = new Gate(home, undefined, 300, 111); await new Promise((r) => setTimeout(r, 300));
    assert.match(await said(p), /Only web ports/, 'the same engine: the chat goes on'); gate.close();
    gate = new Gate(home, undefined, 300, 222); await new Promise((r) => setTimeout(r, 300));
    assert.match(await said(p), /This chat has ended/, 'another engine: that chat is gone'); gate.close();
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('a port another program holds: the next one is tried', async () => {
  const home = mkdtempSync(join(tmpdir(), 'gate-taken-')), other = createServer(), pick = crypto.randomInt as (a: number, b: number) => number;
  await new Promise<void>((ok) => other.listen(0, '127.0.0.1', ok));
  const taken = (other.address() as { port: number }).port, gate = new Gate(home, undefined, 300, 1);
  const first = (n: number, f: () => number) => { (crypto as { randomInt: unknown }).randomInt = (a: number, b: number) => (n-- > 0 ? f() : pick(a, b)); syncBuiltinESMExports(); };
  try {
    first(1, () => taken);
    const p = await gate.launch('a', 'one', home);
    assert.ok(p && p.port !== taken, 'another port'); assert.ok(gate.up(home), 'the taken one is no open door of this space');
  } finally { first(0, () => 0); gate.close(); other.close(); rmSync(home, { recursive: true, force: true }); }
});

test('only named hosts and public IPv4 addresses', () => {
  assert.equal(hostname(' GitHub.Com. '), 'github.com');
  for (const h of ['localhost', '127.0.0.1', '::1', '*.com', 'x..com', '0x7f000001']) assert.throws(() => hostname(h));
  for (const ip of ['127.0.0.1', '100.64.0.1', '192.168.1.1', '169.254.169.254', '10.0.0.1', '::1', '::ffff:127.0.0.1']) assert.equal(publicAddress(ip), false, ip);
});

test('Everywhere applies to old and new projects, with exact hosts and project precedence', async () => {
  const home = mkdtempSync(join(tmpdir(), 'gate-every-')), dir = join(home, 'bakery-fence');
  mkdirSync(dir);
  // A saved file from before Everywhere existed.
  writeFileSync(join(dir, 'gate.json'), JSON.stringify({ launches: [], answers: { old: { 'old.example.org': true } }, reached: {} }));
  let gate = new Gate(home, undefined, 30_000);
  const host = 'every.example.org';
  const verdict = (project: string, chat: string, h = host) => (gate as unknown as { verdict(l: object, host: string): Promise<void> }).verdict({ project, chat }, h);
  const row = (project: string, h = host) => gate.list(project, home).hosts.find((x) => x.host === h);
  try {
    assert.equal(row('old', 'old.example.org')?.answer, 'allow');
    const a = verdict('old', 'a'), b = verdict('other', 'b'), c = assert.rejects(verdict('refusing', 'c'), /did not allow/);
    const questions = gate.questions();
    assert.equal(questions.length, 3);
    assert.throws(() => gate.answer(questions[0]!.id, 'wrong-chat', 'everywhere'));
    assert.throws(() => gate.set('old', host, 'everywhere' as never));
    assert.equal(row('new'), undefined);
    mkdirSync(join(dir, 'gate.json.new'));
    assert.throws(() => gate.answer(questions[0]!.id, 'a', 'everywhere'));
    assert.equal(row('new'), undefined, 'a failed save grants nothing');
    assert.deepEqual(gate.questions(), questions);
    rmSync(join(dir, 'gate.json.new'), { recursive: true });
    // A project can change its mind while a question is open.
    gate.set('refusing', '*.example.org', 'refuse');
    assert.deepEqual(gate.answer(questions[0]!.id, 'a', 'everywhere'), questions.map((q) => q.id));
    await Promise.all([a, b, c]);
    assert.deepEqual(gate.questions(), []);
    for (const project of ['old', 'other', 'new']) { await verdict(project, 'new-chat'); assert.equal(row(project)?.answer, 'everywhere'); }
    assert.equal(row('refusing')?.everywhere, true);
    await assert.rejects(verdict('refusing', 'new-chat'), /did not allow/);
    gate.set('old', host, 'refuse');
    await assert.rejects(verdict('old', 'a'), /did not allow/);
    assert.deepEqual(row('old'), { host, everywhere: true, answer: 'refuse' });
    gate.set('refusing', host, 'allow');
    await verdict('refusing', 'c');
    gate.set('old', host, 'forget'); // Project Forget leaves Everywhere alone.
    await verdict('old', 'a');
    const sibling = assert.rejects(verdict('new', 'd', 'sibling.example.org'), /did not allow/);
    const q = gate.questions()[0]!;
    assert.equal(q.host, 'sibling.example.org');
    gate.answer(q.id, 'd', 'refuse'); await sibling;
    const sub = assert.rejects(verdict('new', 'd', 'sub.' + host), /did not allow/);
    const subq = gate.questions()[0]!; assert.equal(subq.host, 'sub.' + host);
    gate.answer(subq.id, 'd', 'refuse'); await sub;
    const otherMachine = new Gate(join(home, 'other-machine'));
    try { assert.ok(!otherMachine.list('new', home).hosts.some((h) => h.host === host)); } finally { otherMachine.close(); }
    gate.close(); gate = new Gate(home);
    await verdict('new-after-reload', 'e');
    assert.equal(row('new-after-reload')?.answer, 'everywhere');
    assert.throws(() => gate.forgetEverywhere('*.example.org'));
    mkdirSync(join(dir, 'gate.json.new'));
    assert.throws(() => gate.forgetEverywhere(host));
    assert.equal(row('new')?.answer, 'everywhere', 'a failed Forget preserves the saved answer');
    rmSync(join(dir, 'gate.json.new'), { recursive: true });
    gate.forgetEverywhere(host);
    for (const project of ['old', 'other', 'new']) assert.equal(row(project), undefined);
    assert.equal(row('refusing')?.answer, 'allow', 'a project answer survives global Forget');
    const again = assert.rejects(verdict('old', 'f'), /did not allow/);
    const next = gate.questions()[0]!; assert.equal(next.host, host);
    gate.answer(next.id, 'f', 'refuse'); await again;
    gate.close(); gate = new Gate(home);
    assert.equal(row('new'), undefined, 'Forget survives reload');
  } finally { gate.close(); rmSync(home, { recursive: true, force: true }); }
});

test('a name that cannot be looked up right after a sleep is tried again before a chat hears no', async () => {
  let n = 0;
  assert.deepEqual(await addressesOf('api.example.com', async () => { if (++n < 4) throw new Error('getaddrinfo ENOTFOUND'); return [{ address: '1.1.1.1' }]; }, 1), [{ address: '1.1.1.1' }]);
  assert.equal(n, 4);
  await assert.rejects(addressesOf('nope.example.com', async () => { throw new Error('getaddrinfo ENOTFOUND'); }, 1, 3), /No network, or no such name: nope/);
});

test('a name server that hangs is passed over, for a minute at once; one that answers is the only one asked', async () => {
  const hang = () => new Promise<never>(() => {}), far = async () => [{ address: '9.9.9.9' }];
  assert.deepEqual(await names('a.example.com', async () => [{ address: '1.1.1.1' }], async () => assert.fail('asked without need'), 50), [{ address: '1.1.1.1' }]);
  await assert.rejects(names('a.example.com', async () => { throw new Error('ENOTFOUND'); }, async () => assert.fail('no such name is an answer'), 50), /ENOTFOUND/);
  assert.deepEqual(await names('a.example.com', hang, far, 50), [{ address: '9.9.9.9' }]);
  assert.deepEqual(await names('a.example.com', async () => assert.fail('it hung a moment ago'), far, 50), [{ address: '9.9.9.9' }]);
});

test('telemetry is refused immediately, recorded, and overridden by the owner', async () => {
  const home = mkdtempSync(join(tmpdir(), 'gate-telemetry-')), dir = join(home, 'bakery-fence');
  mkdirSync(dir);
  // An Everywhere entry may predate a later addition to the telemetry list.
  writeFileSync(join(dir, 'gate.json'), JSON.stringify({ launches: [], answers: {}, reached: {}, everywhere: ['allowed.datadoghq.com'] }));
  const gate = new Gate(home);
  try {
    const p = (await gate.launch('a', 'one', home))!;
    const start = Date.now();
    const res = await new Promise<string>((done) => execFile('/usr/bin/curl', ['-sS', '--max-time', '3', '--proxy', p.proxy, 'http://telemetry.datadoghq.com/'], (_e, out) => done(out)));
    assert.match(res, /did not allow telemetry\.datadoghq\.com/);
    assert.ok(Date.now() - start < 3000);
    assert.deepEqual(gate.questions(), []);
    assert.ok(gate.list('one', home).reached.some((r) => r.host === 'telemetry.datadoghq.com' && r.refused));
    assert.equal(gate.list('one', home).hosts.find((h) => h.host === '*.datadoghq.com')?.answer, 'default-refuse');
    const verdict = (host: string) => (gate as unknown as { verdict(l: object, host: string): Promise<void> }).verdict({ project: 'one', chat: 'a' }, host);
    await verdict('allowed.datadoghq.com');
    gate.set('one', '*.datadoghq.com', 'allow'); await verdict('telemetry.datadoghq.com');
    gate.set('one', '*.datadoghq.com', 'refuse'); await assert.rejects(verdict('allowed.datadoghq.com'), /did not allow/);
    gate.set('one', 'telemetry.datadoghq.com', 'allow'); await verdict('telemetry.datadoghq.com');
  } finally { gate.close(); rmSync(home, { recursive: true, force: true }); }
});

test('what one program needs or does without is settled for it alone, and the owner\'s answer comes first', async () => {
  const home = mkdtempSync(join(tmpdir(), 'gate-own-')), gate = new Gate(home, undefined, 50), verdict = (host: string, kind?: string) => (gate as unknown as { verdict(l: object, host: string): Promise<void> }).verdict({ project: 'one', chat: 'a', kind }, host);
  try {
    await gate.launch('a', 'one', home, [], 'antigravity'); assert.equal(JSON.parse(readFileSync(join(home, 'bakery-fence', 'gate.json'), 'utf8')).launches[0].kind, 'antigravity');
    await verdict('oauth2.googleapis.com', 'antigravity'); await assert.rejects(verdict('www.googleapis.com', 'antigravity'), /did not allow/); assert.deepEqual(gate.questions(), [], 'nobody is asked');
    for (const h of ['oauth2.googleapis.com', 'www.googleapis.com']) await assert.rejects(verdict(h, 'claude'), /No answer from the owner yet/); assert.equal(gate.questions().length, 2, 'another program asks as before');
    gate.set('one', 'www.googleapis.com', 'allow'); gate.set('one', 'oauth2.googleapis.com', 'refuse'); await verdict('www.googleapis.com', 'antigravity'); await assert.rejects(verdict('oauth2.googleapis.com', 'antigravity'), /did not allow/);
    for (const h of ['api.github.com', 'api.individual.githubcopilot.com', 'github.com']) await verdict(h, 'copilot');
    for (const h of ['collector.github.com', 'copilot-telemetry.githubusercontent.com', 'default.exp-tas.com']) await assert.rejects(verdict(h, 'copilot'), /did not allow/, h);
    assert.equal(gate.questions().length, 2, 'nobody is asked for Copilot'); await assert.rejects(verdict('api.github.com', 'claude'), /No answer from the owner yet/);
  } finally { gate.close(); rmSync(home, { recursive: true, force: true }); }
});

test('the program-facing gate credential cannot grant Everywhere through MCP', async () => {
  const home = mkdtempSync(join(tmpdir(), 'gate-owner-')), gate = new Gate(home);
  try {
    const p = (await gate.launch('a', 'one', home))!;
    gate.mcpOf = (_chat, body) => mcpReply(body, async () => assert.fail('a gate answer must never reach a program tool'));
    const verdict = (gate as unknown as { verdict(l: object, h: string): Promise<void> }).verdict({ chat: 'a', project: 'one' }, 'asked.example.org');
    const q = gate.questions()[0]!;
    const res = await fetch(`http://127.0.0.1:${p.port}/mcp`, { method: 'POST', headers: { Authorization: 'Bearer ' + p.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'gate-answer', arguments: { id: q.id, chat: 'a', answer: 'everywhere' } } }) });
    assert.match(await res.text(), /Only the Bakery tools/);
    assert.deepEqual(gate.questions(), [q]);
    assert.equal(gate.list('two', home).hosts.some((h) => h.host === q.host), false);
    gate.answer(q.id, 'a', 'everywhere'); await verdict;
    assert.equal(gate.list('two', home).hosts.find((h) => h.host === q.host)?.answer, 'everywhere');
  } finally { gate.close(); rmSync(home, { recursive: true, force: true }); }
});

test('an unknown host asks once per project; no answer is a refusal in words; Once is this chat only', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gate-ask-')), root = join(dir, 'space'), home = join(dir, 'engine');
  mkdirSync(root); mkdirSync(home);
  const gate = new Gate(home, undefined, 300);
  const a = (await gate.launch('a', 'one', root))!, b = (await gate.launch('b', 'one', root))!, c = (await gate.launch('c', 'two', root))!;
  const get = (pass: { proxy: string }, url: string) => new Promise<{ code: number; out: string }>((done) =>
    execFile('/usr/bin/curl', ['-sS', '--max-time', '5', '--proxy', pass.proxy, '-o', '/dev/null', '-w', '%{http_code}', url], (e, out, err) => done({ code: e ? 1 : 0, out: out + err })));
  try {
    for (let i = 0; i < 40 && !gate.up(root); i++) await new Promise((r) => setTimeout(r, 25));
    // an unknown host asks; nobody answers: refused after the wait, in words, nothing stored, and the question stays open
    const body = (pass: { proxy: string }, url: string) => new Promise<string>((done) => execFile('/usr/bin/curl', ['-sS', '--max-time', '5', '--proxy', pass.proxy, url], (_e, out) => done(out)));
    assert.match(await body(a, 'http://nobody-answers.example.org/'), /No answer from the owner yet about nobody-answers\.example\.org/);
    assert.equal(gate.list('one', root).hosts.some((h) => h.host === 'nobody-answers.example.org'), false, 'no answer is not a refusal');
    assert.deepEqual(gate.questions('a').map((q) => q.host), ['nobody-answers.example.org'], 'the question stays');
    // while it is open, the next try is refused at once
    const t0 = Date.now();
    assert.match(await body(b, 'http://nobody-answers.example.org/'), /was asked; the owner has not answered yet/);
    assert.ok(Date.now() - t0 < 250, 'no second wait');
    // a later answer counts from then on
    gate.answer(gate.questions('a')[0]!.id, 'a', 'refuse');
    assert.equal(gate.list('one', root).hosts.find((h) => h.host === 'nobody-answers.example.org')?.answer, 'refuse');
    assert.equal(gate.list('two', root).hosts.some((h) => h.host === 'nobody-answers.example.org'), false);
    assert.match(await body(a, 'http://nobody-answers.example.org/'), /did not allow nobody-answers\.example\.org/);
    // Once: this chat only, never another chat of the same project, never the project's list
    const once = get(a, 'http://once.example.org/');
    for (let i = 0; i < 40 && !gate.questions('a').length; i++) await new Promise((r) => setTimeout(r, 10));
    const q = gate.questions('a')[0]!;
    assert.equal(q.host, 'once.example.org');
    assert.throws(() => gate.answer(q.id, 'b', 'allow'));   // only its own chat's card answers it
    gate.answer(q.id, 'a', 'once');
    await once;
    assert.equal(gate.list('one', root).hosts.find((h) => h.host === 'once.example.org'), undefined);
    assert.match((await get(b, 'http://once.example.org/')).out, /403/);
    // Allow holds for the project, not for another one
    gate.set('one', 'allowed.example.org', 'allow');
    assert.equal(gate.list('one', root).hosts.find((h) => h.host === 'allowed.example.org')?.answer, 'allow');
    assert.match((await get(c, 'http://allowed.example.org/')).out, /403/);
    // a shared-tenant domain asks even under an allowed wildcard
    gate.set('one', '*.github.io', 'allow');
    assert.match((await get(a, 'http://someone.github.io/')).out, /403/);
    // at most 5 open questions per chat: a sixth made-up name is refused without one, and shows under Reached
    for (let i = 0; i < 6; i++) await body(c, `http://made-up-${i}.example.org/`);
    assert.equal(gate.questions('c').length, 5);
    assert.match(await body(c, 'http://made-up-9.example.org/'), /Too many open network questions/);
    assert.ok(gate.list('two', root).reached.some((r) => r.host === 'made-up-9.example.org' && r.refused));
    // Reached keeps at most 500 rows per project
    for (let i = 0; i < 520; i++) (gate as unknown as { record: (l: object, h: string, r: boolean) => void }).record({ chat: 'z', project: 'three' }, `h${i}.example.org`, true);
    const kept = gate.list('three', root).reached;
    assert.equal(kept.length, 500); assert.ok(!kept.some((r) => r.host === 'h0.example.org'), 'the oldest go');
    // a terminal is no chat: refused at once, told to answer in the Fence pane, where its question stays; Once there is for that space's terminals only
    const t1 = (await gate.launch('Terminal', 'one', root))!, t2 = (await gate.launch('Terminal', 'four', join(dir, 'other')))!, t0b = Date.now();
    assert.match(await body(t1, 'http://from-a-shell.example.org/'), /asked in the Fence pane/);
    assert.ok(Date.now() - t0b < 250, 'no wait');
    const tq = gate.questions('Terminal').find((q) => q.host === 'from-a-shell.example.org')!;
    gate.answer(tq.id, 'Terminal', 'once');
    assert.doesNotMatch(await body(t1, 'http://from-a-shell.example.org/'), /Fence pane|did not allow/);
    assert.match(await body(t2, 'http://from-a-shell.example.org/'), /asked in the Fence pane/, 'not another project\'s terminal');
    // another program takes another space's port: only that space shows the gate down
    const far = join(dir, 'far'), x = (await gate.launch('x', 'five', far))!, servers = (gate as unknown as { servers: Map<string, import('node:http').Server> }).servers;
    const its = [...servers.entries()].find(([, sv]) => (sv.address() as { port: number } | null)?.port === x.port)!;
    await new Promise((r) => its[1].close(r)); servers.delete(its[0]);
    const thief = createServer(); await new Promise<void>((r) => thief.listen(x.port, '127.0.0.1', r));
    await new Promise((r) => setTimeout(r, 1300));   // the gate tries to bind it again, and cannot
    try {
      assert.equal(gate.list('five', far).up, false, 'that space is down');
      assert.equal(gate.list('one', root).up, true, 'this one is not');
    } finally { thief.close(); }
    // a file in the space opens no host: the agent can write it
    for (const f of ['wrangler.toml', 'firebase.json', 'Gemfile']) writeFileSync(join(root, f), '');
    assert.match((await get(a, 'http://api.cloudflare.com/')).out, /403/);
    assert.equal(gate.list('one', root).hosts.some((h) => h.host === 'firestore.googleapis.com'), false);
    // Reached: names and counts, never a path or a query
    const reached = JSON.stringify(gate.list('one', root).reached);
    assert.match(reached, /nobody-answers\.example\.org/);
    assert.doesNotMatch(reached, /\/|\?/);
  } finally { gate.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('Once and an open question are of the process that asked: an open that starts nothing leaves them, the next process gets neither', async () => {
  const dir = real(mkdtempSync(join(tmpdir(), 'gate-next-'))), gate = new Gate(dir, undefined, 200, 1), kids: ReturnType<typeof spawn>[] = [];
  const inner = gate as unknown as { saved: { launches: { id: string; once?: string[] }[] }; verdict(l: object, h: string): Promise<void> };
  const open = async () => { gate.unused('a'); const p = (await gate.launch('a', 'one', dir))!; return { p, l: inner.saved.launches.find((l) => l.id === p.id)! }; };
  const run = async (p: { start: string[] }) => { const kid = spawn(p.start[0]!, [...p.start.slice(1), '/bin/sleep', '30']); kids.push(kid); await new Promise((r) => setTimeout(r, 150)); return () => new Promise((r) => { kid.once('exit', r); kid.kill('SIGKILL'); }); };
  try {
    const one = await open(), stop = await run(one.p), asked = inner.verdict(one.l, 'once.example.org');
    const next = await open(); assert.equal(gate.questions('a').length, 1, 'the question stays');
    gate.answer(gate.questions('a')[0]!.id, 'a', 'once'); await asked; await inner.verdict(one.l, 'once.example.org'); assert.equal(next.l.once, undefined);
    await assert.rejects(inner.verdict(one.l, 'open.example.org'), /No answer from the owner yet/); assert.equal(gate.questions('a').length, 1);
    await stop(); await run(next.p); gate.unused('a');
    assert.deepEqual([gate.questions('a').length, one.l.once, next.l.once], [0, undefined, undefined]);
    await assert.rejects(inner.verdict(next.l, 'once.example.org'), /No answer from the owner yet/, 'it is asked again');
  } finally { for (const k of kids) k.kill('SIGKILL'); gate.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('an error in one request ends that request, not the gate', async () => {
  const dir = real(mkdtempSync(join(tmpdir(), 'gate-stray-'))), gate = new Gate(dir, undefined, 200, 1);
  try {
    const p = (await gate.launch('a', 'one', dir))!, call = () => fetch(`http://127.0.0.1:${p.port}/mcp`, { method: 'POST', headers: { Authorization: 'Bearer ' + p.token }, body: '{}' }).then((r) => r.status, () => 'cut');
    gate.mcpOf = async () => { throw new Error('from the check'); }; assert.equal(await call(), 'cut');
    gate.mcpOf = async () => ({ ok: true }); assert.equal(await call(), 200);
  } finally { gate.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('a launch reaches only its gate, with only its credential, and the gate pins its target', { skip: WALL.kind !== 'seatbelt' }, async () => {
  const dir = real(mkdtempSync(join(tmpdir(), 'gate-check-'))), root = join(dir, 'space'), home = join(dir, 'engine'), user = join(dir, 'user');
  mkdirSync(root); mkdirSync(home); mkdirSync(user);
  const upstream = createServer((req, res) => { assert.equal(req.headers['proxy-authorization'], undefined); res.end('brain'); });
  await new Promise<void>((done) => upstream.listen(0, '127.0.0.1', done));
  const port = (upstream.address() as { port: number }).port;
  const gate = new Gate(home, { host: 'brain.test', port, address: '127.0.0.1' });
  const a = (await gate.launch('a', 'one', root))!, b = (await gate.launch('b', 'two', root))!;
  const previous = process.env.HOME; process.env.HOME = user;
  const f = fence({ cwd: root, root, agents: [], engine: { home, port: 1, socket: '' }, desk: { port: 2, data: join(dir, 'desk') }, gate: a });
  if (previous === undefined) delete process.env.HOME; else process.env.HOME = previous;
  const run = (cmd: string, args: string[]) => new Promise<{ code: number; out: string }>((done) => {
    execFile(f.wrap[0], [...f.wrap.slice(1), cmd, ...args], { cwd: root, env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: user, ...f.env }, timeout: 10000 },
      (e, out, err) => done({ code: e ? Number(e.code) || 1 : 0, out: out || err }));
  });
  const curl = (url: string, extra: string[] = []) => run('/usr/bin/curl', ['-sS', '-f', '--max-time', '4', ...extra, url]);
  try {
    for (let i = 0; i < 40 && !gate.up(root); i++) await new Promise((r) => setTimeout(r, 25));
    assert.equal(gate.up(root), true);
    assert.equal((await curl(`http://brain.test:${port}/`)).out, 'brain');
    // The fenced program's credential only reaches the proxy and Bakery tools.
    // Neither it nor a writable project file can grant Everywhere.
    const change = await curl(`http://127.0.0.1:${a.port}/mcp`, ['--noproxy', '*', '-H', 'Authorization: Bearer ' + a.token, '-H', 'Content-Type: application/json', '-d', JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'gate-answer', arguments: { answer: 'everywhere', host: 'forged.example.org' } } })]);
    assert.match(change.out, /Only the Bakery tools/);
    const write = await run(process.execPath, ['-e', `require('node:fs').writeFileSync(${JSON.stringify(join(home, 'bakery-fence', 'gate.json'))}, '{}')`]);
    assert.notEqual(write.code, 0);
    assert.equal(gate.list('one', root).hosts.some((h) => h.host === 'forged.example.org'), false);
    assert.notEqual((await curl(`http://127.0.0.1:${port}/`, ['--noproxy', '*'])).code, 0);
    assert.notEqual((await curl('http://127.0.0.1:1/', ['--noproxy', '*'])).code, 0);
    assert.notEqual((await curl(`http://brain.test:${port}/`, ['--proxy', b.proxy])).code, 0);
    const wrong = new URL(b.proxy); wrong.port = String(a.port);
    assert.notEqual((await curl(`http://brain.test:${port}/`, ['--proxy', wrong.href])).code, 0);
    const changed = new URL(a.proxy); changed.password = 'changed';
    assert.notEqual((await curl(`http://brain.test:${port}/`, ['--proxy', changed.href])).code, 0);
    const child = await run(process.execPath, ['-e', `const n=require('node:net');const {execFileSync}=require('node:child_process'); const x=n.connect(${port},'127.0.0.1');x.on('error',e=>{if(e.code==='EPERM'||e.code==='EACCES')process.exit(0);process.exit(1)});x.on('connect',()=>process.exit(1));`]);
    assert.equal(child.code, 0);
    for (const host of ['192.0.2.1', '2001:db8::1']) {
      const r = await run(process.execPath, ['-e', `const x=require('node:net').connect(53,${JSON.stringify(host)});x.on('error',e=>process.exit(['EPERM','EACCES'].includes(e.code)?0:1));x.on('connect',()=>process.exit(1));`]);
      assert.equal(r.code, 0, host);
    }
    const udp = await run(process.execPath, ['-e', "const s=require('node:dgram').createSocket('udp4');const end=e=>process.exit(e&&['EPERM','EACCES'].includes(e.code)?0:1);s.on('error',end);s.send(Buffer.from('x'),53,'192.0.2.1',end)"]);
    assert.equal(udp.code, 0);
    // this Mac's ports: the space's own servers bind and answer on any port; what others listen on, another space's gate and other projects' containers do not
    const listen = (cwd: string) => new Promise<{ port: number; stop: () => void }>((done) => { const c = spawn(process.execPath, ['-e', "const s=require('net').createServer(c=>{c.on('error',()=>{});c.end('x')}).listen(0,'127.0.0.1',()=>console.log(s.address().port))"], { cwd }); c.stdout.once('data', (d) => done({ port: Number(String(d)), stop: () => c.kill() })); });
    const held = await listen(dir), ours = await listen(root);   // a program of another folder, and one of this space, both outside the fence
    const boxOurs = createServer(), boxTheirs = createServer();
    await Promise.all([boxOurs, boxTheirs].map((x) => new Promise<void>((r) => x.listen(0, '127.0.0.1', r))));
    const bp = (x: typeof boxOurs) => (x.address() as { port: number }).port, bin = join(dir, 'bin'); mkdirSync(bin);
    writeFileSync(join(bin, 'docker'), `#!/bin/sh\nprintf '127.0.0.1:${bp(boxOurs)}->5432/tcp\\t\\t${projectOf(root)}\\n127.0.0.1:${bp(boxTheirs)}->5432/tcp\\t/elsewhere\\t\\n'\n`, { mode: 0o755 });
    const was = process.env.PATH; process.env.PATH = bin + ':' + was;
    const g = fence({ cwd: root, root, agents: [], engine: { home, port: 1, socket: '' }, desk: { port: 2, data: join(dir, 'desk') }, gate: a });
    process.env.PATH = was;
    const inside = (code: string) => new Promise<string>((done) => execFile(g.wrap[0], [...g.wrap.slice(1), process.execPath, '-e', code], { cwd: root, env: { PATH: '/usr/bin:/bin', HOME: user, ...g.env }, timeout: 10000 }, (_e, o) => done(o.trim())));
    const serve = (port: number, host: string) => inside(`const n=require('net');const s=n.createServer(c=>c.end('own')).on('error',e=>console.log(e.code)).listen(${port},'${host}',()=>n.connect(s.address().port,'127.0.0.1').on('data',d=>{console.log(String(d));process.exit()}).on('error',e=>{console.log(e.code);process.exit()}))`);
    const reach = (port: number) => inside(`require('net').connect(${port},'127.0.0.1').on('connect',()=>{console.log('open');process.exit()}).on('error',e=>{console.log(e.code);process.exit()})`);
    try {
      assert.equal(await serve(0, '127.0.0.1'), 'own', 'a test server on a free port');
      assert.equal(await serve(3000, '0.0.0.0'), 'own', 'a dev server on 3000, on every address');
      assert.equal(await reach(held.port), 'EPERM', 'a port held by a program of another folder');
      assert.equal(await reach(ours.port), 'open', 'a server of this space, started before');
      assert.equal(await reach(bp(boxOurs)), 'open', 'this project\'s own container');
      assert.equal(await reach(bp(boxTheirs)), 'EPERM', 'another project\'s container');
      assert.equal(await reach(b.port), 'EPERM', 'another space\'s gate');
      for (const door of [DESK_PORT, PHONE_PORT]) { assert.equal(await reach(door), 'EPERM', 'the door ' + door); assert.equal(await serve(door, '127.0.0.1'), 'EPERM', 'never the door ' + door); }
      assert.match(await serve(a.port, '127.0.0.1'), /EPERM|EADDRINUSE/, 'never its own gate port');
      // netstat lists every connection: with many in TIME_WAIT its output passes megabytes, and must still be read whole; no list at all shuts every port
      const lists = async (script: string) => {
        writeFileSync(join(bin, 'netstat'), script, { mode: 0o755 }); process.env.PATH = bin + ':' + was;
        try { const h = fence({ cwd: root, root, agents: [], engine: { home, port: 1, socket: '' }, desk: { port: 2, data: join(dir, 'desk') }, gate: a }); g.wrap.splice(0, g.wrap.length, ...h.wrap); } finally { process.env.PATH = was; }
      };
      await lists(`#!/bin/sh\n/usr/sbin/netstat "$@"\nyes 'tcp4 0 0 127.0.0.1.1 127.0.0.1.2 TIME_WAIT 0 0 0 0 x:1' | head -c 3000000\n`);
      assert.equal(await reach(held.port), 'EPERM', 'a port held by another folder, netstat speaking megabytes');
      assert.equal(await reach(ours.port), 'open', 'a server of this space, netstat speaking megabytes');
      await lists('#!/bin/sh\nexit 1\n');
      assert.equal(await reach(held.port), 'EPERM', 'no netstat: a port held by another folder');
      assert.equal(await reach(ours.port), 'EPERM', 'no netstat: no port of this Mac at all');
      assert.equal((await new Promise<string>((done) => execFile(g.wrap[0], [...g.wrap.slice(1), '/usr/bin/curl', '-sS', '-f', '--max-time', '4', `http://brain.test:${port}/`], { cwd: root, env: { PATH: '/usr/bin:/bin', HOME: user, ...g.env }, timeout: 10000 }, (_e, o, er) => done(o || er)))), 'brain', 'no netstat: the gate still');
    } finally { held.stop(); ours.stop(); boxOurs.close(); boxTheirs.close(); }
    // omp's model door (owner's yes): from its own models.yml, open to omp alone
    const hub = await listen(dir); mkdirSync(join(user, '.omp', 'agent'), { recursive: true });
    writeFileSync(join(user, '.omp', 'agent', 'models.yml'), `providers:\n  hub:\n    baseUrl: http://127.0.0.1:${hub.port}/openrouter/api/v1\n    apiKey: not-read\n  far:\n    baseUrl: https://example.org/v1\n`);
    const prev = process.env.HOME; process.env.HOME = user;
    const as = (agents?: string[]) => fence({ cwd: root, root, agents, engine: { home, port: 1, socket: '' }, desk: { port: 2, data: join(dir, 'desk') }, gate: a });
    const [omp, cl, sh] = [as(['omp']), as(['claude']), as(undefined)];
    process.env.HOME = prev;
    const via = (f: typeof omp) => new Promise<string>((done) => execFile(f.wrap[0], [...f.wrap.slice(1), process.execPath, '-e', `require('net').connect(${hub.port},'127.0.0.1').on('connect',()=>{console.log('open');process.exit()}).on('error',e=>{console.log(e.code);process.exit()})`], { cwd: root, env: { PATH: '/usr/bin:/bin', HOME: user, ...f.env }, timeout: 10000 }, (_e, o) => done(o.trim())));
    try {
      assert.equal(await via(omp), 'open', 'omp reaches its model');
      assert.equal(await via(cl), 'EPERM', 'Claude does not');
      assert.equal(await via(sh), 'EPERM', 'nor a shell');
    } finally { hub.stop(); }
    // inside a tunnel the TLS name must be the allowed host: the brain's own host here (its upstream speaks no TLS, so only the gate's word counts)
    const tries = () => gate.list('one', root).reached.filter((r) => r.host === 'brain.test');
    const out = (extra: string[]) => new Promise<void>((done) => execFile('/usr/bin/curl', ['-sS', '-k', '--max-time', '3', '--proxy', a.proxy, ...extra], () => done()));
    const n = (refused: boolean) => tries().filter((r) => r.refused === refused).reduce((x, r) => x + r.count, 0);
    let ok = n(false), no = n(true);
    await out([`https://brain.test:${port}/`]); assert.equal(n(false), ok + 1, 'its own name goes on'); ok++;
    await out(['--connect-to', `elsewhere.example.org:${port}:brain.test:${port}`, `https://elsewhere.example.org:${port}/`]); assert.equal(n(true), no + 1, 'another name in the hello is refused'); no++;
    await out(['-p', `http://brain.test:${port}/`]); assert.equal(n(true), no + 1, 'what is not TLS is refused'); assert.equal(n(false), ok);
    // no name lookups of its own: the system's resolver is shut too
    const dns = await run(process.execPath, ['-e', "require('node:dns').lookup('example.com',e=>process.exit(e?0:1))"]);
    assert.equal(dns.code, 0);
    // nothing here reaches the engine or the desk through the gate: an address is never a host to it
    const viaGate = await curl(`http://127.0.0.1:${port}/`);
    assert.notEqual(viaGate.code, 0);
    // a listener that dies is bound again by itself, with the same port and credential
    (gate as unknown as { servers: Map<string, import('node:http').Server> }).servers.forEach((s) => s.close());
    for (let i = 0; i < 80 && !gate.up(root); i++) await new Promise((r) => setTimeout(r, 25));
    for (let i = 0; i < 80 && (await curl(`http://brain.test:${port}/`)).out !== 'brain'; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal((await curl(`http://brain.test:${port}/`)).out, 'brain');
    gate.close();
    assert.notEqual((await curl(`http://brain.test:${port}/`)).code, 0);
  } finally {
    gate.close(); upstream.close(); rmSync(dir, { recursive: true, force: true });
  }
});
