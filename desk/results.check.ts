// node --test desk/results.check.ts: "passed" is never a guess, a command goes out as its name, and no made-up secret leaves in a line.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inChat, inRun, lastLines, LINES, read, resultsBook, spaceName } from './results.ts';

const CLAUDE = { id: 'c1', program: 'claude', working: false, going: [], space: 'mill' }, T = '2026-12-27T10:00:00Z';
const shell = (command: string, more: object = {}, detail: object = {}) => ({ seqStart: 1, timestamp: T, item: { type: 'tool_call', callId: 'k', name: 'Bash', status: 'completed', error: null, detail: { type: 'shell', command, output: 'ok', ...detail }, ...more } });
const failed = (command: string, content = 'Exit code 1\nno') => shell(command, { status: 'failed', error: { is_error: true, content } }, { output: undefined });
const state = (e: any, a: object = {}) => inChat({ ...CLAUDE, ...a }, [e]).map((c) => c.state).join();

test('an exit of 0 is "passed" only where the command cannot hide a failure', () => {
  for (const c of ['npm test', 'cd web && npm test', 'cd web; npm test', 'npm run lint && npm test', 'npm test && echo good', 'heavy 1800 npm test', 'CI=1 npm test > log.txt 2>&1', 'npm test &> log', 'bash -lc "npm test"', 'npm test -- -t "a | b; c"', 'npm test # a | b', 'export A=1\nnpm test', 'npm run lint &&\n  npm test', 'npx vitest run', 'X=$(date) npm test', 'timeout 60 cargo test', 'cd "$(git rev-parse --show-toplevel)" && npm test'])
    assert.equal(state(shell(c)), 'passed', c);
  for (const c of ['npm test | tail', 'npm test 2>&1 | tail -5', 'npm test |& cat', 'npm test; echo done', 'npm test\necho done', 'npm test || true', 'npm test &', 'npm test & wait', '! npm test', 'if npm test; then echo a; fi', '(npm test; true)', 'npm test; exit 0', "trap 'exit 0' EXIT; npm test", 'exit 0 && npm test', 'bash -c "npm test | tail"', 'heavy 600 sh -c "npm test; true"', 'npm run test --if-present', 'ruff check --exit-zero', 'make -i test', 'for f in a b; do npm test; done', 'set -o pipefail; npm test | tail', 'eval npm test', 'npm test "', '{ npm test; }', 'true || npm test', 'npm test && x || y', 'echo "$(echo "; npm test ")"', 'make -n test'])
    assert.equal(state(shell(c)), 'unsure', c);
});
test('an exit that is not 0 is "failed" only where nothing else can have failed', () => {
  for (const c of ['npm test', 'cd web && npm test', 'npm run lint && npm test', 'A=1 npm test', 'bash -lc "cd web && npm test"']) assert.equal(state(failed(c)), 'failed', c);
  for (const c of ['npm test && git push', 'git pull && npm test', 'npm test | tail', 'npm test; false', 'bash -c "npm test | tail"', 'sh -c "git pull && npm test"', 'cd a && bash -lc "npm test; ls"']) assert.equal(state(failed(c)), 'unsure', c);
  assert.equal(state(failed('npm test', 'The user does not want to proceed')), 'unsure', 'it was refused and never ran');
  assert.equal(state(failed('npm test', 'Command timed out after 2m')), 'unsure'); assert.equal(state(shell('npm test', { status: 'canceled' })), 'unsure');
});
test('a program that tells no exit is not taken at its word', () => {
  for (const program of ['opencode', 'acp', 'omp', 'codex']) { assert.equal(state(shell('npm test'), { program }), 'unsure', program); assert.equal(state(shell('npm test', {}, { exitCode: 0 }), { program }), 'passed'); assert.equal(state(shell('npm test', {}, { exitCode: 2 }), { program }), 'failed'); assert.equal(state(shell('npm test', {}, { exitCode: null }), { program }), 'unsure'); }
});
test('one in the background is running while the engine lists it, and has the exit of its notice', () => {
  const e = shell('npm test', {}, { output: 'Command running in background with ID: b12. Output is being written to: /x' }), note = (s: string) => ({ item: { type: 'tool_call', callId: 'n', name: 'task_notification', status: 'completed', detail: { type: 'plain_text', label: `Background command "t" completed (${s})` }, metadata: { toolUseId: 'k' } } });
  const of = (l: any[], going: string[] = []) => inChat({ ...CLAUDE, going }, l)[0]!;
  assert.deepEqual([of([e]).state, of([e], ['b12']).state, of([e], ['b13']).state, of([e, note('exit code 0')]).state, of([e, note('exit code 3')]).state, of([e, note('stopped')]).state], ['unsure', 'running', 'unsure', 'passed', 'failed', 'unsure']);
  assert.equal(state(shell('npm test', { status: 'running' }), { working: true }), 'running'); assert.equal(state(shell('npm test', { status: 'running' })), 'unsure', 'its turn is over');
});
test('what is a check, and its name alone', () => {
  const name = (c: string) => read(c).map((x) => x.name).join(' / ');
  for (const [c, n] of [['npm t', 'npm test'], ['npm --prefix web run test:unit -- --token abc', 'npm run test:unit'], ['node --test desk/a.check.ts', 'node --test'], ['SHORT=1 heavy 1800 sh desk/checks.sh /tmp/x', 'sh checks.sh'], ['/usr/local/bin/cargo build --release', 'cargo build'], ['python3 -m pytest -k pistachio', 'python3 -m pytest'], ['make -C web build', 'make build'], ['npm run lint && npm test', 'npm run lint, npm test'], ['npm run lint; npm test', 'npm run lint / npm test'], ['./gradlew :app:test', 'gradlew :app:test'], ['xcrun swift build', 'swift build'], ['xcrun --sdk macosx swift test', 'swift test'], ['node a/b.smoke.ts wide', 'node b.smoke.ts']] as const) assert.equal(name(c), n, c);
  for (const c of ['ls test', 'git commit -m "npm test"', 'echo npm test', 'cat checks.sh', 'npm install', 'npm run dev', 'grep -r "npm test" .', "cat > a.sh <<'EOF'\nnpm test\nEOF", 'npm test --help', 'pytest --collect-only', 'npm ci', 'vite', 'rm -rf build', 'npm run', '']) assert.equal(name(c), '', c);
  const k = 'aB3dE5fG7hJ9kL1mN3pQ'; assert.ok(!name(`npm run test:${k}`).includes(k)); assert.ok(!name(`DB_PASSWORD=pistachio npm test --key ${k}`).match(/pistachio|aB3/));
});
test('a step of a workflow', () => {
  const run = (command: string, p: object) => inRun({ id: 'r', recipe: [{ id: 's', kind: 'check', command }, { id: 'b', kind: 'build' }], parts: [{ step: 's', round: 1, state: 'done', at: 1, words: 'x', ...p }, { step: 'b', round: 1, state: 'done', at: 1, words: 'x' }] }, 'mill').map((c) => [c.name, c.state].join(' ')).join();
  assert.equal(run('npm test', { out: 'pass' }), 'npm test passed'); assert.equal(run('npm test | tail', { out: 'pass' }), 'npm test unsure'); assert.equal(run('./all', { out: 'pass' }), 'all passed'); assert.equal(run('npm test', { out: 'again' }), 'npm test failed'); assert.equal(run('npm test', { out: 'again', words: 'The command was stopped' }), 'npm test unsure'); assert.equal(run('npm test', { state: 'running' }), 'npm test running'); assert.equal(run('npm test', { state: 'stopped' }), 'npm test unsure');
});

// every one is made up
const SECRETS = ['sk-ant-api03-' + 'pistachio'.repeat(3), 'ghp_' + 'a1B2'.repeat(9), 'AKIA' + 'PISTACHIO1234567', 'eyJhbGciOiJI.eyJzdWIiOiIx.c2lnbmF0dXJl', 'Zm9vYmFyYmF6cXV4cXV1eA==', '9f86d081884c7d659a2feaa0c55ad015', 'kJhGfDsAqWeRtYuIoPzX', '123e4567-e89b-12d3-a456-426614174000', 'xK9-mP2_vL5-qR8_wT3-nB6_yH4-zC7'];
test('a line with a secret or a long random string is dropped whole, and that is said', () => {
  for (const s of SECRETS) for (const l of [s, `got ${s} here`, `KEY=${s}`, `\u001b[31m${s}\u001b[0m`, `https://x.example/?q=${s}`]) { const r = lastLines(`one\n${l}\nit is over\nall done`); assert.ok(r.cut, l); assert.deepEqual(r.lines.filter((x) => x !== 'it is over'), ['one', 'all done'], l); }   // the line after may go too: it can be the rest of it
  for (const l of ['password: pistachio', 'DB_PASSWORD=pistachio', '"token": "pistachio"', 'the secret is pistachio', 'Authorization: Basic pista', 'postgres://me:pistachio@db/x', '--password pistachio', 'pass\u200bword: pistachio', 'Cookie: a=pistachio', 'password:\npistachio', 'pin = 1234']) { const r = lastLines(`one\n${l}\ntwo words`); assert.ok(r.cut, l); assert.doesNotMatch(r.lines.join('\n'), /pista|1234/, l); }
  for (const s of SECRETS) for (let n = 1; n < s.length; n++) { const row = `${'word '.repeat(30).slice(0, 120 - n - 1)} ${s} and more`, r = lastLines(`one\n${row.slice(0, 120)}\n${row.slice(120)}\nit is over`); assert.deepEqual(r, { lines: ['one', 'it is over'], cut: true }, `${s} broken after ${n}`); }   // by the edge of a terminal
  const pem = `-----BEGIN PRIVATE KEY-----\n${'aB3+'.repeat(16)}\n${'xY/9'.repeat(16)}\nqQ==\n-----END PRIVATE KEY-----`; for (const t of [pem, pem.slice(30), pem.slice(0, -40)]) assert.deepEqual(lastLines(`one\n${t}\nit is over`).lines.filter((l) => /aB3|xY|qQ/.test(l)), []);
});
// the two lists: what a short name such as pass or key takes away, and what it leaves
test('a short name with a value after : or = is a secret; a count and a sentence are not', () => {
  for (const l of ['{"pw": "hunter42"}', '{"user":"root","pass":"hunter42"}', 'auth: root/hunter42', 'license key: ABCD-1234-EFGH-5678', 'mnemonic: hunter42 army ocean', 'seed phrase: hunter42 army ocean', 'recovery code: hunter42', 'recovery codes: hunter42', 'DB_PASS=hunter42', 'db_pwd = hunter42', 'pass=12hunter42', '{"pass": "1234"}', 'pass: 12, pass: hunter42', '{\\"pass\\":\\"hunter42\\"}', 'key => hunter42', "auth_header: 'hunter42'", '--pass hunter42', 'pw1: hunter42', 'pass:\nhunter42', 'auth =\nhunter42 and more', 'recovery code\nhunter42'])
    assert.deepEqual(lastLines(`one\n${l}\nit is over\nall done`).lines.filter((x) => /hunter|1234/.test(x)), [], l);
  for (const l of ['# pass 30', 'ℹ pass 7', 'pass: 12', '3 failed, 12 passed', 'token count is off: 12', 'expected key to equal b', 'pass: 12, fail: 1', '{"pass":30,"fail":1}', 'passed: 12', 'author: the baker', 'at src/auth.test.ts:12:3', 'the key'])
    assert.deepEqual(lastLines(`one\n${l}\nit is over`), { lines: ['one', l, 'it is over'], cut: false }, l);
});
test('lines that are only words stay; 12 at most, short, and no name of the owner in a path', () => {
  const l = ['  1) adds two numbers', 'AssertionError: expected 3 to equal 4', 'at desk/engine/server/fence.check.ts:120:14', 'shouldReturnTheCorrectValueWhenCalled', 'error TS2345: Argument of type string', '# fail 2', 'http://127.0.0.1:48591/live/state', 'desk-engine-fence 1', 'Tests: 2 failed, 138 passed (3.21 s)', '2026-12-27T10:00:00.000Z done']; assert.deepEqual(lastLines(l.join('\n')), { lines: l, cut: false });
  const many = lastLines(Array.from({ length: 50 }, (_, i) => `line ${i}`).join('\n')); assert.equal(many.lines.length, LINES); assert.equal(many.lines.at(-1), 'line 49'); assert.equal(lastLines('x y '.repeat(200)).lines[0]!.length, 200);
  assert.deepEqual(lastLines('at /Users/pistachio/mill/a.ts:3\n\n10%\r100%\n'), { lines: ['at ~/mill/a.ts:3', '100%'], cut: false }); assert.deepEqual(lastLines(''), { lines: [], cut: false });
});
test('what an app gets: no command, no output, no path; lines only of failed ones, by their own call', async () => {
  let reads = 0, away = false, touched = 1; let t = 1e6; const chat = { id: 'c1', program: 'claude', working: false, going: [], space: spaceName('p', 'mill', '/w/mill', '/w/trees/oven') };
  const id = (e: any, callId: string) => ({ ...e, item: { ...e.item, callId } });
  const book = resultsBook({ chats: async () => [{ ...chat, touched }], read: async () => { reads++; if (away) throw new Error('away'); return [id(shell('A=pistachio npm test', {}, { output: 'pistachio' }), 'a'), id(shell('npm test | tail', {}, { output: 'walnut' }), 'b'), id(failed('npm run build', 'Exit code 2\nno flour\nTOKEN=almond'), 'c')]; }, runs: () => [] }, () => t);
  const l = await book.checks(); assert.deepEqual(l.map((c) => [c.name, c.space, c.state, c.chat]), [['npm test', 'mill / oven', 'passed', 'c1'], ['npm test', 'mill / oven', 'unsure', 'c1'], ['npm run build', 'mill / oven', 'failed', 'c1']]);
  assert.deepEqual(Object.keys(l[0]!).sort(), ['at', 'chat', 'id', 'name', 'space', 'state']); assert.doesNotMatch(JSON.stringify(l), /pistachio|walnut|flour|almond|\/w\//);
  assert.deepEqual(Object.values(await book.lines()), [{ lines: ['no flour'], cut: true }]); assert.equal(reads, 1); t += 6000; await book.checks(); assert.equal(reads, 1, 'it did not move'); touched = 2; away = true; t += 6000; assert.equal((await book.checks()).length, 3, 'its machine is away');
  await assert.rejects(resultsBook({ chats: async () => { throw new Error('no engine'); }, read: async () => [], runs: () => [] }).checks());
});
