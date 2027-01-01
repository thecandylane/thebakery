// A test can reach neither the real engine nor the real desk data: importing the desk's server starts no watcher,
// opens no line and writes nothing, and the watcher itself refuses a test that did not name its own engine and data.
// node --test desk/never-stop.check.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const at = (f: string) => JSON.stringify(join(import.meta.dirname, f));
// A program of its own with a home of its own, so the "real" data folder and the "real" engine are stand-ins that show any touch.
async function alone(code: string, more: Record<string, string> = {}) {
  const home = mkdtempSync(join(tmpdir(), 'never-')), asked = join(home, 'asked'), bin = join(home, 'paseo'), out = join(home, 'out.json');
  writeFileSync(bin, `#!/bin/sh\necho "$@" >> '${asked}'\n`); chmodSync(bin, 0o700);
  const program = `import { writeFileSync } from 'node:fs';\n${code}\nwriteFileSync(${JSON.stringify(out)}, JSON.stringify(r));\nprocess.exit(0);`;
  const clean = { PATH: '/usr/bin:/bin', HOME: home, PASEO_BIN: bin, ...more };
  await new Promise<void>((done, fail) => execFile(process.execPath, ['--input-type=module', '-e', program], { env: clean, timeout: 30000 }, (e, _o, err) => (e ? fail(new Error(err)) : done())));
  const r = JSON.parse(readFileSync(out, 'utf8')), found = { asked: existsSync(asked), data: ['never-stop.json', 'door.json'].some((f) => existsSync(join(home, 'Library/Application Support/Bakery Desk/server', f))) };
  rmSync(home, { recursive: true, force: true });
  return { r, ...found };
}

test('importing the server opens no line to an engine and writes no book and no key', async () => {
  const x = await alone(`await import(${at('server.ts')}); await new Promise((r) => setTimeout(r, 4500)); const r = process.getActiveResourcesInfo().filter((k) => /TCP|PipeConnect/.test(k));`);
  assert.equal(x.asked, false, 'no engine was looked for');
  assert.equal(x.data, false);
  assert.deepEqual(x.r, [], 'no socket stays open');
});

test('under a test the watcher and the book refuse without an engine and data of their own', async () => {
  for (const marks of [{ DESK_TEST: '1' }, { NODE_TEST_CONTEXT: 'child' }] as Record<string, string>[]) {
    const x = await alone(`const n = await import(${at('never-stop.ts')}); let r = 0; n.watchNever(async () => { r++; return []; }); await n.setNever({ order: [] }); await new Promise((f) => setTimeout(f, 4500));`, marks);
    assert.equal(x.r, 0, 'it never looked'); assert.equal(x.data, false, 'it wrote nothing'); assert.equal(x.asked, false);
  }
});

test('Gemini takes a chat only once the owner has switched it on', async () => {
  const { cleanOrder } = await import('./never-stop.ts'), on = (v: unknown) => cleanOrder(v).filter((s) => s.on).map((s) => s.runtime);
  assert.deepEqual(on(undefined), ['claude', 'grok', 'omp', 'codex']);
  assert.deepEqual(on([{ runtime: 'antigravity', on: true }]), ['antigravity', 'claude', 'grok', 'omp', 'codex']);
});

test('a reviewer stays read-only wherever it is moved: plan mode, or a program that has none is passed over', async () => {
  const { cleanOrder, rightsNow } = await import('./never-stop.ts'), { fitting } = await import('./limits.ts');
  const k = (runtime: string, modes: string[]) => ({ runtime, model: '', models: [], modes, efforts: {} });
  const kinds = [k('claude', ['default', 'plan', 'bypassPermissions']), k('grok', ['default', 'ask', 'plan']), k('codex', ['auto', 'full-access']), k('omp', [])];
  const chat = { provider: 'claude', currentModeId: 'default', labels: { 'bakery.step': 'security', 'bakery.read': '1' } };
  const to = (a: object) => fitting({ order: cleanOrder(undefined), kinds, rights: rightsNow(a) }).map((t) => `${t.runtime} ${t.mode}`);
  assert.deepEqual(to(chat), ['claude plan', 'grok plan']);
  assert.ok(to({ ...chat, labels: {} }).includes('grok default'), 'without the mark it would be a chat that asks');
});

test('in a locked folder a chat that could edit goes on in Auto; elsewhere, and for a plan or a chat that asks, nothing changes', async () => {
  const { rightsIn, rightsNow, cleanOrder } = await import('./never-stop.ts'), { fitting } = await import('./limits.ts');
  const kinds = [{ runtime: 'claude', model: '', models: [], modes: ['plan', 'default', 'acceptEdits', 'auto', 'bypassPermissions'], efforts: {} }];
  const to = (mode: string, locked: boolean, provider = 'codex') => fitting({ order: cleanOrder(undefined), kinds, rights: rightsIn(rightsNow({ provider, currentModeId: mode }), locked) })[0]?.mode;
  assert.equal(to('auto', true), 'auto'); assert.equal(to('auto', false), 'acceptEdits');
  assert.equal(to('default', true, 'antigravity'), 'default'); assert.equal(to('plan', true, 'antigravity'), 'plan');
  assert.equal(to('full-access', true), 'bypassPermissions', 'one that could do everything still can');
});

test('a folder of another machine counts as locked only when its engine says so and its gate is up', async () => {
  const { lockOf } = await import('./fence.ts'), at = '/there/shop', s = { set: true, gate: true, levels: { [at]: { root: at, level: 'fenced' as const } }, bare: ['new'] }, wraps = (r: string) => r !== 'native';
  const lock = lockOf(s, at, wraps)!; assert.deepEqual(['claude', 'new', 'native'].map(lock), [true, false, false]);
  for (const no of [{ ...s, set: false }, { ...s, gate: false }, { ...s, down: true }, { ...s, levels: {} }, { ...s, levels: { [at]: { root: at, level: 'open' as const } } }]) assert.equal(lockOf(no, at, wraps), undefined);
});

test('a chat that lost its line is noted, sent on three times an hour, and let be once someone wrote to it', async () => {
  const { afterLoss } = await import('./never-stop.ts'), now = Date.parse('2026-12-23T15:00:00Z');
  const a = { status: 'error', lastError: 'getaddrinfo ENOTFOUND api.example.com', lastUserMessageAt: 'one' }, l = { of: 'one', sent: [] as number[] };
  assert.equal(afterLoss(a, undefined, now), 'note'); assert.equal(afterLoss(a, l, now), 'send');
  assert.equal(afterLoss({ ...a, status: 'closed' }, l, now), 'send', 'the engine let it go meanwhile');
  assert.equal(afterLoss({ ...a, status: 'closed' }, undefined, now), 'no', 'an old chat nobody saw fail');
  assert.equal(afterLoss({ ...a, status: 'closed', lastUserMessageAt: 'two' }, l, now), 'over'); assert.equal(afterLoss({ ...a, status: 'idle' }, l, now), 'over'); assert.equal(afterLoss({ ...a, status: 'closed', archivedAt: 'x' }, l, now), 'over');
  assert.equal(afterLoss(a, { of: 'one', sent: [now - 1, now - 2, now - 3] }, now), 'stop'); assert.equal(afterLoss(a, { of: 'one', sent: [now - 1, now - 2, now - 3700000] }, now), 'send');
  assert.equal(afterLoss(a, { of: 'one', sent: [], off: true }, now), 'stop', 'it stopped before this desk ran: the owner has seen it');
  assert.equal(afterLoss({ ...a, lastError: 'The owner did not allow api.example.com for this project' }, undefined, now), 'no');
});

test('only a turn that started after the mark proves the plan is back', async () => {
  const { proved } = await import('./never-stop.ts'), setAt = Date.parse('2026-12-23T06:00:00Z');
  assert.equal(proved({ status: 'idle', lastUserMessageAt: '2026-12-23T06:00:01Z' }, setAt), true);
  assert.equal(proved({ status: 'idle', lastUserMessageAt: '2026-12-23T05:59:00Z' }, setAt), false, 'an old idle chat');
  assert.equal(proved({ status: 'idle', lastUserMessageAt: '2026-12-23T05:00:00Z', updatedAt: '2026-12-23T07:00:00Z' }, setAt), false, 'a rename');
  assert.equal(proved({ status: 'idle' }, setAt), false, 'no turn');
  assert.equal(proved({ status: 'running', lastUserMessageAt: '2026-12-23T06:00:01Z' }, setAt), false, 'the turn has not finished');
  assert.equal(proved({ status: 'error', lastUserMessageAt: '2026-12-23T06:00:01Z' }, setAt), false);
});

test('a mark from before this fix has no set-at: it counts from when the desk started', async () => {
  const x = await alone(`const { mkdirSync } = await import('node:fs');
    process.env.DESK_FILES = process.env.HOME + '/desk'; process.env.PASEO_HOME = process.env.HOME + '/paseo-home';
    mkdirSync(process.env.DESK_FILES, { recursive: true });
    writeFileSync(process.env.DESK_FILES + '/never-stop.json', JSON.stringify({ out: { grok: Date.now() + 86400000 } }));
    const n = await import(${at('never-stop.ts')});
    const b = await n.neverBook();
    const r = { marked: b.marked.grok, opened: n.OPENED, out: b.out.grok };`, { DESK_TEST: '1' });
  assert.equal(x.r.marked, x.r.opened);
  assert.ok(x.r.out > Date.now());
  assert.equal(x.data, false, 'it did not write the owner\'s book');
});

test('one small-jobs choice reaches each engine independently, an away engine gets it on retry', async () => {
  const { handSmall } = await import('./never-stop.ts');
  const received = new Map<string, object>();
  let away = true;
  const call = async (msg: any, _wait: number, host: string) => {
    assert.equal(msg.method, 'small-jobs');
    if (host === 'remote-test' && away) throw Error('away');
    received.set(host, msg.input);
    return { output: { ok: true } };
  };
  const book = { small: 'claude/haiku', out: { grok: 123 } };
  await Promise.all([handSmall('local-test', book, [], call as any), handSmall('remote-test', book, [], call as any)]);
  const { desk, ...said } = received.get('local-test') as any; assert.ok(desk);
  assert.deepEqual(said, { program: book.small, out: book.out, goes: [] });
  assert.equal(received.has('remote-test'), false);
  away = false;
  await handSmall('remote-test', book, [], call as any);
  assert.deepEqual(received.get('remote-test'), received.get('local-test'));
  await handSmall('remote-test', { ...book, small: '' }, ['kid'], call as any);
  assert.deepEqual(received.get('remote-test'), { program: '', out: book.out, desk, goes: ['kid'] });
});

test('the other machines hear once a minute that the owner is at this Mac, and no more than that', async (t) => {
  const { handSmall } = await import('./never-stop.ts'), said: [string, any][] = [], book = { small: 'secret/x', out: {} }; let there: () => Promise<boolean> = async () => true, looks = 0;
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const go = (host: string) => handSmall(host, book, [], (async (m: any, _w: number, h: string) => { said.push([h, m.input]); }) as any, () => { looks++; return there(); });
  await go(''); await go('mini-there'); await go('mini-there'); assert.equal(looks, 1, 'not for this machine, and not at every look');
  assert.equal(said.length, 2); assert.ok(!('there' in said[0]![1])); assert.equal(said[1]![1].there, true); assert.deepEqual(Object.keys(said[1]![1]).sort(), ['desk', 'goes', 'out', 'program', 'there']);
  there = async () => false; t.mock.timers.tick(60000); await go('mini-there'); assert.ok(!('there' in said[2]![1]), 'they left');
  there = async () => { throw new Error('no ioreg'); }; t.mock.timers.tick(60000); await go('mini-there'); assert.equal(said.length, 4, 'the small jobs go out all the same'); assert.ok(!('there' in said[3]![1]));
});

test('which failed helpers this desk still goes on with, as the plugin is told', async () => {
  const x = await alone(`const { goesOn, neverBook } = await import(${at('never-stop.ts')}), b = await neverBook(), LINE = 'ECONNRESET', OUT = 'Usage limit reached', now = Date.now();
    const a = (id, lastError, status = 'error') => ({ id, status, lastError, lastUserMessageAt: 'u1' });
    b.hit.g2 = { key: 'u1|' + OUT, until: 0 }; b.lost.g4 = { of: 'u1', sent: [now, now, now] }; b.lost.g5 = { of: 'u1', sent: [now] };
    const r = await Promise.all([goesOn(a('g1', OUT), ''), goesOn(a('g1', OUT), 'mini'), goesOn(a('g2', OUT), ''), goesOn(a('g3', LINE), ''), goesOn(a('g3', LINE), 'mini'), goesOn(a('g4', LINE), ''), goesOn(a('g5', LINE, 'closed'), ''), goesOn(a('g6', '', 'closed'), ''), goesOn(a('g7', 'Oops'), ''), goesOn(a('g8', '', 'idle'), '')]);`, { DESK_TEST: '1' });
  // out: here and on the mini; it needs the owner; a lost line: here, not another machine's; sent on three times; the engine let it go; the rest is over
  assert.deepEqual(x.r, [true, true, false, true, false, false, true, false, false, false]);
});

test('only a small job in its first turn is left to the plugin; a lost line never is', async () => {
  const x = await alone(`const { waits } = await import(${at('handover.ts')}), { goOn, relink, neverBook } = await import(${at('never-stop.ts')}), b = await neverBook(), now = Date.now();
    const a = (id, small, lastError) => ({ id, status: 'error', provider: 'claude', model: 'm', cwd: '/', lastError, lastUserMessageAt: 'u1', updatedAt: new Date().toISOString(), metadata: { 'bakery.helper': 'lead', ...(small ? { 'bakery.small': small } : {}) } });
    const first = { fallback: 'grok/x', note: '' }, later = { fallback: '', note: '' }, l = [a('s1', first, 'You have hit your usage limit'), a('s2', later, 'Usage limit reached'), a('s3', undefined, 'Usage limit reached')];
    l[0].lastError = l[1].lastError;
    await Promise.all(l.map((k) => goOn(k, 'nowhere', now))); await relink(a('n1', first, 'ECONNRESET'), now);
    const r = { left: !!b.hit.s1?.until && !waits.has('s1'), held: ['s2', 's3'].map((k) => !!b.hit[k]?.until && waits.has(k) && !b.tried[k]), lost: !!b.lost.n1 };`, { DESK_TEST: '1' });
  assert.deepEqual(x.r, { left: true, held: [true, true], lost: true });   // an error that still stands as read was left alone; for the two others nobody answers here, so they are held and tried again
});

test('a chat that had to go on still has to when the engine started again and calls it closed', async () => {
  const x = await alone(`const { stands } = await import(${at('never-stop.ts')}), h = { key: 'u1|out', until: 5 }, a = { status: 'closed', lastUserMessageAt: 'u1' };
    const r = [stands(a, h), stands({ ...a, status: 'error' }, undefined), stands(a, undefined), stands(a, { ...h, until: 0 }), stands({ ...a, lastUserMessageAt: 'u2' }, h), stands({ ...a, archivedAt: 'x' }, h), stands({ ...a, status: 'idle' }, h)];`, { DESK_TEST: '1' });
  assert.deepEqual(x.r, [true, true, false, false, false, false, false]);
});

test('a plan that ran out just before the engine stopped, so that no look of the desk saw it: the chat goes on after the restart, also while the engine still looks for its programs', async () => {
  // the order is forced: the first the desk ever hears of the failure is the engine that started again, which calls the chat closed and gives the error it kept
  const x = await alone(`const asked = [], OUT = "You've hit your usage limit. Try again at Dec 23rd, 2099 1:37 AM", now = Date.now(), ago = (ms) => new Date(now - ms).toISOString(), slow = setTimeout; let there = false;
    globalThis.setTimeout = (f, ms, ...more) => slow(f, ms / 20, ...more);
    const a = (id, ms, more = {}) => ({ id, status: 'closed', provider: 'toy', model: '', cwd: '/', lastError: OUT, lastUserMessageAt: ago(ms), updatedAt: ago(ms), pendingPermissions: [], ...more });
    const l = [a('late', 5000), a('old', 3600000), a('owner', 5000), a('put', 5000, { archivedAt: ago(1) }), a('fine', 5000, { lastError: undefined })];
    globalThis.WebSocket = class { constructor() { slow(() => this.onopen()); } close() {} send(t) { const m = JSON.parse(t).message, say = (type, payload) => slow(() => this.onmessage({ data: JSON.stringify({ message: { type, payload } }) }));
      if (!m) return say('status', { status: 'server_info' });
      if (/switch|send_agent/.test(m.type)) asked.push([m.type, m.agentId, m.provider]);
      say('r', { requestId: m.requestId, ...(m.type === 'fetch_agent_timeline_request' ? { epoch: 'e', entries: [] } : m.type === 'fetch_agent_request' ? { agent: l.find((k) => k.id === m.agentId) } : m.type === 'get_providers_snapshot_request' ? { entries: [{ provider: 'toy', status: 'ready' }, { provider: 'toy2', status: there ? 'ready' : 'loading' }] } : {}) }); } };
    const { goOn, holds, goesOn, neverBook, setNever } = await import(${at('never-stop.ts')}), b = await neverBook(), started = now - 600000, look = async () => { for (const k of l) await goOn(k, '', started); };
    await setNever({ order: [{ runtime: 'toy' }, { runtime: 'toy2' }] }); b.hit.owner = { key: l[2].lastUserMessageAt + '|' + OUT, until: 0 };
    const waits = [await holds(l[0]), await goesOn(l[0], '')]; await look(); const early = asked.length; there = true; await new Promise((f) => slow(f, 20)); await look(); const still = await Promise.all(l.slice(1).map(holds));
    const r = { waits, early, asked, still };`, { DESK_TEST: '1', NEVER_HOLD_MS: '1' });
  assert.deepEqual(x.r, { waits: [true, true], early: 0, asked: [['agent.provider.switch.request', 'late', 'toy2']], still: [false, false, false, false] });   // not: one that stopped long before this desk ran, one that is the owner's, one put away, one that did not fail
});

test('a message behind a switch that waits is queued behind it, and does not go to the program that runs now', async () => {
  const x = await alone(`const queues = { plain: [], words: [{ state: 'queued' }], moves: [{ state: 'queued', providerSwitch: { provider: 'toy2' } }], gone: [{ state: 'dispatching', providerSwitch: { provider: 'toy2' } }] };
    globalThis.WebSocket = class { constructor() { setTimeout(() => this.onopen()); } close() {} send(t) { const m = JSON.parse(t).message, say = (type, payload) => setTimeout(() => this.onmessage({ data: JSON.stringify({ message: { type, payload } }) }));
      if (!m) return say('status', { status: 'server_info' });
      const q = queues[m.args?.agentId]; say('r', { requestId: m.requestId, ...(m.type === 'agent.queue.sync.request' ? q ? { snapshot: { items: q.map((value) => ({ value })) } } : { error: 'unknown request' } : {}) }); } };
    const { waysIn } = await import(${at('paseo-link.ts')}), of = (id, said, more) => waysIn({ id, ...more }, said);
    const r = await Promise.all([of('plain'), of('words'), of('moves'), of('gone'), of('old'), of('moves', 'steer'), of('moves', 'interrupt'), of('plain', 'queue'), of('moves', undefined, { pendingPermissions: [{ id: 'p' }] })]);`, { DESK_TEST: '1' });
  assert.deepEqual(x.r, ['steer', 'steer', 'queue', 'steer', 'steer', 'steer', 'interrupt', 'queue', 'steer']);   // what the owner says goes; the last one is an answer
});

test('the fence and the watcher load alone, in either order', async () => {
  for (const files of [['fence.ts', 'never-stop.ts'], ['never-stop.ts', 'fence.ts'], ['fence.ts'], ['never-stop.ts']]) {
    const x = await alone(files.map((f, i) => `const m${i} = await import(${at(f)});`).join('') + 'const r = Object.keys(m0).length;'); assert.ok(x.r > 0);
  }
  assert.doesNotMatch(readFileSync(join(import.meta.dirname, 'fence.ts'), 'utf8'), /never-stop/, 'one direction');
});

test('a helper that was started to ask is taken for one that asks, also in the first mode of Codex', async () => {
  const { rightsIn, rightsNow } = await import('./never-stop.ts'), kid = { provider: 'codex', currentModeId: 'auto', metadata: { 'bakery.helper': 'lead' } };
  assert.equal(rightsIn(rightsNow(kid), true), 1); assert.equal(rightsIn(rightsNow({ ...kid, metadata: {} }), true), 3, 'the owner’s own chat');
  assert.equal(rightsNow({ ...kid, currentModeId: 'auto-review', metadata: { 'bakery.helper': 'lead', 'bakery.auto': true } }), 3);
});

test('a machine without the Bakery is asked once a minute, one that starts all the time, this one always', async () => {
  const { sparing } = await import('./fence.ts'); let t = 1e6, no = true; const asked: string[] = [];
  const go = sparing((async (_m: object, _w: number, host: string) => { asked.push(host); if (no) throw new Error('Request failed: Plugin is not available: bakery-fence'); return { output: 1 }; }) as any, () => t);
  const ask = (host: string) => go({}, 1, host).then(() => 'yes', (e: Error) => { assert.match(e.message, /Plugin is not available/); return 'no'; }), times = (host: string) => asked.filter((x) => x === host).length;
  for (let i = 0; i < 21; i++) { await ask('far'); t += 1000; } assert.equal(times('far'), 21, 'it may only be starting');
  await ask('far'); const then = times('far'); for (let i = 0; i < 59; i++) { assert.equal(await ask('far'), 'no'); t += 1000; } assert.equal(times('far'), then);
  t += 2000; await Promise.all([ask('far'), ask('far'), ask('far')]); assert.equal(times('far'), then + 1, 'one of three goes');
  for (let i = 0; i < 40; i++) { await ask(''); t += 1000; } assert.equal(times(''), 40); no = false; t += 61_000; assert.equal(await ask('far'), 'yes'); assert.equal(await ask('far'), 'yes');
});
