// The workflow Ship: its steps with a desk that is made up here, then the real engine killed in the middle (only where its libraries are).
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { SHIP, clean, keyOf, leftBehind, scriptOf, whyNot } from '../flows/recipe.ts';
import { Hold, idOf, lastJson, steps, verdict } from '../flows/steps.ts';
import type { Io } from '../flows/steps.ts';
import type { Answer, Ports, Run } from '../flows/types.ts';

const PASS = '{"verdict":"pass","faults":[]}', BAD = '{"verdict":"again","faults":["no test"]}', DONE = 'Fine. {"done":true,"summary":"did it"}';
const newRun = (): Run => ({ id: 'r1', title: 'Add a sum', text: 'Add a sum', project: 'p', space: 'p-main', host: '', root: '/x', main: '/x', who: { build: { runtime: 'codex', model: '', mode: '', effort: '' }, review: { runtime: 'claude', model: '', mode: '', effort: '' } }, state: 'running', round: 0, at: 0, parts: [], agents: {} });
// A desk whose agents answer from a list. begun and told count what reached an agent once: a key that came before does nothing, as in Paseo.
function desk(says: { build: string[]; review: string[]; plan?: string[]; check?: { code: number; out: string }[] }) {
  const d = { tree: 0, head: '', begun: [] as string[], told: [] as string[], commits: 0, fail: '', live: new Set<string>(), agents: new Map<string, string>(), answers: new Map<string, string>(), leak: '', checks: 0, hang: false, wake: null as null | (() => void), stopped: 0, said: [] as string[] };
  const take = (key: string, agent: string) => { const s = d.agents.get(agent)!; const bag = s === 'plan' ? says.plan : s === 'review' || s.startsWith('review') ? says.review : says.build; d.answers.set(key, bag?.shift() ?? 'hm'); if (s === 'build') d.tree++; };
  const ports: Ports = {
    async begin(o) { if (d.answers.has(o.key)) return; assert.ok(!d.agents.has(o.agent), 'an agent is made once'); d.agents.set(o.agent, o.kind ?? o.step); d.begun.push(o.key); d.said.push(o.text); take(o.key, o.agent); },
    async tell(o) { if (d.answers.has(o.key)) return; d.told.push(o.key); d.said.push(o.text); take(o.key, o.agent); },
    async look(o) { return !d.agents.has(o.agent) ? { status: 'gone', seen: false, answer: '' } : { status: d.live.has(o.agent) ? 'busy' : 'still', seen: true, answer: d.answers.get(o.key) ?? '' }; },
    async halt(o) { for (const a of o.agents) d.live.delete(a); return []; },
    async command() { d.checks++; if (d.hang) await new Promise<void>((done) => { d.wake = done; }); return { ...(says.check?.shift() ?? { code: 0, out: 'ok' }), id: 't' }; },
    async stopCmd() { d.stopped = (d.stopped ?? 0) + 1; d.wake?.(); },
    async changes() { return { sign: `s${d.tree}`, files: d.tree ? [{ path: 'a', plus: 1, minus: 0, whole: true }] : [], diff: '+a', secret: d.leak }; },
    async commit(o) { if (d.fail) return d.fail; d.commits++; d.tree = 0; d.head = o.message; return ''; },
    async last() { return { sha: 'abc', subject: d.head }; },
  };
  return { d, ports };
}
// ship.json's order, without Mastra: until the owner is needed or it ends.
async function go(run: Run, ports: Ports, from: Io & { at?: number }, a?: Answer): Promise<Io & { at?: number }> {
  let t = 0; const s = steps(run, { ports, save: () => {}, nap: async () => { t += 2000; }, now: () => t }), all = (run.recipe ?? SHIP).map((x) => s[x.id]!); let i: Io & { at?: number } = from;
  for (let k = from.at ?? 0; ; k = (k + 1) % all.length) {
    if (k === 0 && ['committed', 'stopped'].includes(i.decision)) return i;
    try { i = { ...(await all[k]!(i, a)) }; a = undefined; } catch (e) { if (!(e instanceof Hold)) throw e; return { ...i, at: k }; }
  }
}
const zero = { run: 'r1', round: 0, decision: '', words: '' };

test('it goes back once, waits for the owner, and commits once', async () => {
  const run = newRun(), { d, ports } = desk({ build: [DONE, DONE], review: [BAD, PASS] });
  let i = await go(run, ports, zero);
  assert.deepEqual([run.state, run.need?.step, run.need?.kind, run.round, d.commits], ['needs', 'you', 'approve', 2, 0]);
  assert.deepEqual([d.begun.length, d.told.length], [2, 2], 'the same two agents do both rounds');
  i = await go(run, ports, i, { do: 'approve', sign: run.need!.sign! });
  assert.deepEqual([i.decision, d.commits, d.head, run.commit], ['committed', 1, 'Add a sum', 'abc']);
});
test('an approval is for the changes that were seen', async () => {
  const run = newRun(), { d, ports } = desk({ build: [DONE], review: [PASS] }); let i = await go(run, ports, zero);
  const seen = run.need!.sign!; d.tree = 7;
  i = await go(run, ports, i, { do: 'approve', sign: seen });
  assert.deepEqual([run.state, run.need!.sign, d.commits], ['needs', 's7', 0]);
  await go(run, ports, i, { do: 'approve', sign: 's7' }); assert.equal(d.commits, 1);
});
test('a change between the approval and the commit asks again; a commit that fails can go back to the builder', async () => {
  const run = newRun(), { d, ports } = desk({ build: [DONE, DONE], review: [PASS, PASS] }); let i = await go(run, ports, zero);
  d.fail = 'hook: lint failed'; i = await go(run, ports, i, { do: 'approve', sign: run.need!.sign! });
  assert.deepEqual([run.need!.step, run.need!.kind, run.need!.why, run.need!.back], ['commit', 'failed', 'hook: lint failed', true]);
  d.fail = ''; i = await go(run, ports, i, { do: 'back', words: 'lint' });
  assert.deepEqual([run.round, run.need!.step, run.need!.kind, d.commits], [2, 'you', 'approve', 0]);
  run.sign = undefined; const s = steps(run, { ports, save: () => {} });
  await assert.rejects(s.commit({ run: 'r1', round: 2, decision: 'approved', words: '' }), Hold); assert.equal(d.commits, 0);
});
test('a builder that asks gets the owner’s answer in the same chat; without words it is not answered', async () => {
  const run = newRun(), { d, ports } = desk({ build: ['{"done":false,"summary":"Up or down?"}', DONE], review: [PASS] }); let i = await go(run, ports, zero);
  assert.deepEqual([run.need!.step, run.need!.kind, run.need!.why, run.need!.back], ['build', 'failed', 'Up or down?', true]);
  i = await go(run, ports, i, { do: 'back', words: ' ' }); assert.equal(run.need!.step, 'build'); let sent = ''; const { tell } = ports; ports.tell = (o) => { sent = o.text; return tell(o); };
  await go(run, ports, i, { do: 'back', words: 'Down' }); assert.match(sent, /The owner answers:\n\nDown\n/); assert.deepEqual([run.need!.step, run.round, d.begun.length], ['you', 1, 2]);
});
test('only a clear pass is a pass, and an answer that is never clear stops at the limit', async () => {
  assert.equal(lastJson('a {"verdict":"again"} b {"x":{"y":1}} {"verdict":"pass","faults":["{"]} end', 'verdict').verdict, 'pass'); assert.equal(lastJson('pass', 'verdict'), null);
  for (const odd of ['{"verdict":"pass","faults":["but this"]}', '{"verdict":"PASS?"}']) { const run = newRun(), { ports } = desk({ build: [DONE], review: [odd] }); await go(run, ports, zero); assert.notEqual(run.need!.step, 'you', odd); }
  const run = newRun(), { d, ports } = desk({ build: [DONE], review: ['looks good', 'yes', 'pass'] }); let i = await go(run, ports, zero);
  assert.deepEqual([run.need!.step, run.need!.kind, run.parts.at(-1)!.tries], ['review', 'failed', 3]);
  (await import('node:assert')).ok(d.told.length === 2);
  i = await go(run, ports, i, { do: 'stop' }); assert.deepEqual([i.decision, d.commits], ['stopped', 0]);
});
test('an agent that never ends is stopped at the time limit, and Stop stops it', async () => {
  const run = newRun(), { d, ports } = desk({ build: [DONE], review: [PASS] }), id = idOf('r1.build.1'); d.live.add(id);
  const i = await go(run, ports, zero); assert.deepEqual([run.need!.why, d.live.size], ['No answer in 30m', 0]);
  d.live.add(id); run.stopping = true; const e = await go(run, ports, i, { do: 'stop' }); assert.deepEqual([e.decision, d.live.size], ['stopped', 0]);
});

test('a run that takes up what an agent did starts at the review, sends back to that agent, and never stops it while it waits', async () => {
  const run = newRun(), { d, ports } = desk({ build: [DONE], review: [BAD, PASS] }); run.from = { agent: 'mine', words: 'I did it' }; run.agents = { build: { id: 'mine', n: 1 } }; d.agents.set('mine', 'build'); d.tree = 1;
  const i = await go(run, ports, zero);
  assert.deepEqual([run.need!.kind, run.round, d.begun.length, d.told.length, run.parts[0]!.words, run.parts[0]!.turns], ['approve', 2, 1, 2, 'I did it', 0]);
  d.live.add('mine'); const e = await go(run, ports, i, { do: 'stop' }); assert.deepEqual([e.decision, d.live.has('mine')], ['stopped', true], 'the owner writes to it meanwhile');
});

test('a list that cannot work says why', () => {
  assert.equal(whyNot(SHIP), '');
  assert.equal(whyNot([{ id: 'review', kind: 'review', name: 'Review' }, { id: 'build', kind: 'build', name: 'Build' }, { id: 'you', kind: 'you', name: 'You' }, { id: 'commit', kind: 'commit', name: 'Commit' }]), 'Review before any build');
  assert.equal(whyNot([{ id: 'build', kind: 'build', name: 'Build' }, { id: 'commit', kind: 'commit', name: 'Commit' }]), 'One approval');
  assert.equal(whyNot([{ id: 'review', kind: 'review', name: 'Review' }, { id: 'build', kind: 'build', name: 'Build' }, { id: 'you', kind: 'you', name: 'You' }, { id: 'commit', kind: 'commit', name: 'Commit' }]), 'Review before any build');
});
test('a plan, a failing check, and two reviewers send every fault back once', async () => {
  const run = newRun();
  run.recipe = [
    { id: 'plan', kind: 'plan', name: 'Plan' },
    { id: 'build', kind: 'build', name: 'Build' },
    { id: 'test', kind: 'check', name: 'Test', command: 'npm test' },
    { id: 'review', kind: 'review', name: 'Review' },
    { id: 'secure', kind: 'review', name: 'Security' },
    { id: 'you', kind: 'you', name: 'You' },
    { id: 'commit', kind: 'commit', name: 'Commit' },
  ];
  const { d, ports } = desk({ plan: ['{"done":true,"plan":"add sum"}'], build: [DONE, DONE, DONE], review: [BAD, PASS, PASS, PASS], check: [{ code: 1, out: 'not ok 1' }, { code: 0, out: 'ok' }, { code: 0, out: 'ok' }] });
  const i = await go(run, ports, zero);
  assert.equal(run.parts.find((p) => p.step === 'plan')?.words, 'add sum');
  assert.equal(d.checks, 3);
  assert.equal(run.parts.filter((p) => (p.step === 'review' || p.step === 'secure') && p.round === 1).length, 0, 'a failed check asks no reviewer');
  assert.deepEqual([run.state, run.need?.step, run.round, d.commits], ['needs', 'you', 3, 0]);
  assert.match(run.parts.filter((p) => p.step === 'review' && p.out === 'again').map((p) => p.words).join(' '), /no test/);
  await go(run, ports, i, { do: 'approve', sign: run.need!.sign! });
  assert.equal(d.commits, 1);
});

const judged = (recipe: Run['recipe']) => { const run = newRun(); run.recipe = recipe; return run; };
const ORDER = [
  { id: 'build', kind: 'build' as const, name: 'Build' },
  { id: 'review', kind: 'review' as const, name: 'Review' },
  { id: 'test', kind: 'check' as const, name: 'Test', command: 'npm test' },
  { id: 'secure', kind: 'review' as const, name: 'Security' },
  { id: 'you', kind: 'you' as const, name: 'You' },
  { id: 'commit', kind: 'commit' as const, name: 'Commit' },
];

test('a second reviewer is not asked when the first sends the work back', async () => {
  const run = judged(ORDER.filter((s) => s.kind !== 'check')), { ports } = desk({ build: [DONE, DONE], review: [BAD, PASS, PASS] });
  await go(run, ports, zero);
  assert.deepEqual(run.parts.filter((p) => p.step === 'secure').map((p) => p.round), [2], 'only in the round the first one passed');
});
test('a failed check is not lost behind a later review that passes', async () => {
  const run = judged(ORDER), { d, ports } = desk({ build: [DONE], review: [PASS, PASS], check: [{ code: 1, out: 'not ok 1' }] });
  await go(run, ports, zero);
  assert.equal(run.parts.find((p) => p.step === 'secure' && p.round === 1), undefined, 'the second review does not run');
  assert.notEqual(run.need?.kind, 'approve');
  assert.equal(d.commits, 0);
});
test('a finished reviewer hands on the verdict of the whole round', async () => {
  const run = judged(ORDER);
  run.parts = [
    { step: 'review', round: 1, state: 'done', try: 1, tries: 1, turns: 1, spent: 0, at: 0, words: 'no test', out: 'again' },
    { step: 'test', round: 1, state: 'done', try: 1, tries: 0, turns: 0, spent: 0, at: 0, words: 'ok', out: 'pass' },
    { step: 'secure', round: 1, state: 'done', try: 1, tries: 1, turns: 1, spent: 0, at: 0, words: '', out: 'pass' },
  ];
  const v = verdict(run, 1);
  assert.equal(v.decision, 'again');
  assert.match(v.words, /no test/);
  const { ports } = desk({ build: [DONE], review: [PASS, PASS] });
  const s = steps(run, { ports, save: () => {} });
  const first = await s.review!({ run: 'r1', round: 1, decision: '', words: '' });
  assert.equal(first.decision, 'again');
  const last = await s.secure!({ run: 'r1', round: 1, decision: '', words: '' });
  assert.equal(last.decision, 'again');
  assert.match(last.words, /no test/);
});
test('Stop ends a command that is still at work', { timeout: 4000 }, async () => {
  const run = judged(ORDER), { d, ports } = desk({ build: [DONE], review: [PASS, PASS], check: [{ code: 0, out: 'ok' }] });
  d.hang = true;
  const s = steps(run, { ports, save: () => {}, nap: async () => {} });
  const pending = s.test!({ run: 'r1', round: 1, decision: '', words: '' });
  await new Promise((r) => setTimeout(r, 30));
  run.stopping = true;
  const t0 = Date.now();
  await ports.stopCmd({ host: '', run: run.id });
  const out = await pending;
  assert.ok(Date.now() - t0 < 3000, 'Stop ends the command within a few seconds');
  assert.equal(out.decision, 'stopped');
  assert.ok(d.stopped >= 1);
});
test('a command that comes back with a key is redacted before the builder sees it', async () => {
  const leak = `rrsi_${'a'.repeat(43)}`;
  const run = judged([
    { id: 'build', kind: 'build', name: 'Build' },
    { id: 'test', kind: 'check', name: 'Test', command: 'npm test' },
    { id: 'you', kind: 'you', name: 'You' },
    { id: 'commit', kind: 'commit', name: 'Commit' },
  ]);
  const { d, ports } = desk({ build: [DONE, DONE], check: [{ code: 1, out: `token ${leak}` }, { code: 0, out: 'ok' }] });
  await go(run, ports, zero);
  const words = run.parts.find((p) => p.step === 'test' && p.round === 1)?.words ?? '';
  assert.equal(words.includes(leak), false);
  assert.match(words, /REDACTED/);
  assert.equal(d.said.some((t) => t.includes(leak)), false);
});
test('a command left by a restart is found by the run and ended before the next one starts', () => {
  assert.deepEqual(leftBehind([{ id: 't1', name: 'Check r1' }, { id: 't2', name: 'Shell' }], 'r1'), ['t1']);
  assert.deepEqual(leftBehind([{ id: 't1', name: 'Check r1' }], 'r2'), []);
});
test('two lists whose ids join the same way get different keys', () => {
  const a = [{ id: 'a-b', kind: 'build' as const, name: 'A' }, { id: 'c', kind: 'you' as const, name: 'C' }];
  const b = [{ id: 'a', kind: 'build' as const, name: 'A' }, { id: 'b-c', kind: 'you' as const, name: 'C' }];
  assert.notEqual(keyOf(a), keyOf(b));
  assert.equal(keyOf(a), keyOf(a));
});
test('a command with a comment or an open quote still reports its exit', async () => {
  const { execFileSync } = await import('node:child_process');
  for (const command of ['exit 3 # done', "printf 'hi"]) {
    const { spawn } = await import('node:child_process');
    const out = await new Promise<string>((done, fail) => {
      const p = spawn('/bin/sh', ['-lc', scriptOf(command, 'MARK').replace('sleep 600', 'true')], { detached: true }), buf: Buffer[] = [];
      p.stdout.on('data', (b) => buf.push(b));
      p.on('error', fail);
      p.on('exit', () => done(Buffer.concat(buf).toString()));
    });
    assert.match(out, /MARK \d+/, command);
    if (command.startsWith('exit')) assert.match(out, /MARK 3/);
  }
});
test('a step list keeps only known fields, and refuses too many or too long', () => {
  const ok = clean([{ id: 'build', kind: 'build', name: 'Build', who: { runtime: 'claude', model: 'm', mode: 'bypassPermissions', effort: 'low' }, extra: true }, { id: 'you', kind: 'you', name: 'You' }, { id: 'commit', kind: 'commit', name: 'Commit' }]);
  assert.equal(typeof ok, 'object');
  assert.equal((ok as any)[0].who?.mode, '');
  assert.equal((ok as any)[0].extra, undefined);
  assert.equal(typeof clean(Array.from({ length: 13 }, (_, i) => ({ id: `s${i}`, kind: 'build', name: 'S' }))), 'string');
  assert.equal(typeof clean([{ id: 'build', kind: 'build', name: 'B'.repeat(80) }, { id: 'you', kind: 'you', name: 'You' }, { id: 'commit', kind: 'commit', name: 'Commit' }]), 'string');
});
test('a run that takes up finished work still runs its plan', async () => {
  const run = judged([
    { id: 'plan', kind: 'plan', name: 'Plan' },
    { id: 'build', kind: 'build', name: 'Build' },
    { id: 'review', kind: 'review', name: 'Review' },
    { id: 'you', kind: 'you', name: 'You' },
    { id: 'commit', kind: 'commit', name: 'Commit' },
  ]);
  run.from = { agent: 'mine', words: 'I did it' }; run.agents = { build: { id: 'mine', n: 1 } };
  const { d, ports } = desk({ plan: ['{"done":true,"plan":"keep the sum"}'], build: [DONE], review: [PASS] });
  d.agents.set('mine', 'build'); d.tree = 1;
  await go(run, ports, zero);
  assert.equal(run.parts.find((p) => p.step === 'plan')?.words, 'keep the sum');
});

const DEPS = join(import.meta.dirname, '../flows'), here = existsSync(join(DEPS, 'node_modules/@mastra/core'));
test('the engine is killed at work and at the question: no second agent, one commit', { skip: here ? false : 'the engine is not installed', timeout: 60000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'flows-')), { d, ports } = desk({ build: [DONE, DONE], review: [BAD, PASS] }), run = newRun(); let now: Run = run;
  const engine = (first?: object) => { const p = fork(join(DEPS, 'engine.ts'), [], { env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH, NODE_NO_WARNINGS: '1', FLOWS_DIR: dir, FLOWS_DEPS: DEPS, FLOWS_NAP: '50' } });
    p.on('message', (m: any) => { if (m.t === 'ready' && first) p.send(first); if (m.t === 'run') now = m.run; if (m.t === 'call') (ports as any)[m.port](m.o).then((v: unknown) => p.connected && p.send({ t: 'back', n: m.n, v }), (e: Error) => p.connected && p.send({ t: 'back', n: m.n, error: e.message })); }); return p; };
  const until = async (f: () => boolean) => { for (let i = 0; !f(); i++) { assert.ok(i < 500, `never came: ${JSON.stringify(now.parts.map((p) => [p.step, p.round, p.state]))} ${now.state} ${now.why ?? ''}`); await new Promise((r) => setTimeout(r, 100)); } };
  const kids: ReturnType<typeof engine>[] = [];
  const kill = (p: ReturnType<typeof engine>) => new Promise((r) => { p.on('exit', r); p.kill('SIGKILL'); });
  try {
    const id = idOf('r1.build.1'); let p = engine({ t: 'start', run }); kids.push(p);
    d.live.add(id); await until(() => d.begun.length === 1); await kill(p);   // the builder is at work
    p = engine(); kids.push(p); d.live.delete(id); await until(() => now.state === 'needs'); await kill(p);   // the owner is asked
    p = engine(); kids.push(p); await until(() => now.state === 'needs'); await new Promise((r) => setTimeout(r, 500));
    p.send({ t: 'answer', id: 'r1', need: now.need!.id, a: { do: 'approve', sign: now.need!.sign } }); await until(() => now.state === 'done'); await kill(p);
    assert.deepEqual([d.begun.length, d.told.length, d.commits, now.round], [2, 2, 1, 2]);
    assert.equal(JSON.parse(readFileSync(join(dir, 'runs/r1.json'), 'utf8')).commit, 'abc');
  } finally { for (const p of kids) try { p.kill('SIGKILL'); } catch { /* already gone */ } rmSync(dir, { recursive: true, force: true }); }
});
