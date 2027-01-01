// The labs of the desk without Docker: what is kept shows when it was touched, no project sees another's, and what the engine says of a network is read strictly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const DIR = mkdtempSync(join(tmpdir(), 'lab-check-')); process.env.DESK_FILES = join(DIR, 'files');
const { openStore, projectKey } = await import('../node/lab-store.ts'), { fenced } = await import('../node/lab-net.ts'), { readTarget, readFinding, proved, afterReset, runNote, fencedBlock, lab } = await import('./lab.ts');
const openText = (f: string) => readFileSync(f, 'utf8');
const root = join(DIR, 'labs'), say = (n: string) => ({ 'log.txt': `test ${n}\n`, 'results.json': '[]' }), at = '2026-01-01T00:00:00.000Z';
process.on('exit', () => { execFileSync('chmod', ['-R', 'u+w', DIR]); rmSync(DIR, { recursive: true, force: true }); });   // kept files and folders are read only

test('a run is kept as it was; a change, a file more, a file less and a missing run show', () => {
  const s = openStore(root, '/work/a'), l = s.make('Shop'), dir = join(root, projectKey('/work/a'), l.id, 'runs');
  for (const n of ['1', '2', '3']) assert.equal(s.write(l.id, { kind: 'fence', at, ok: true, title: 'Fence test' }, say(n)).kept, '');
  assert.deepEqual(s.runs(l.id).map((r) => r.n), [3, 2, 1]); assert.equal(s.file(l.id, 2, 'log.txt'), 'test 2\n');
  assert.throws(() => writeFileSync(join(dir, '2/log.txt'), 'x'), 'a kept file takes no writing');
  chmodSync(join(dir, '2/log.txt'), 0o600); writeFileSync(join(dir, '2/log.txt'), 'test 9\n');
  assert.deepEqual(s.runs(l.id).map((r) => r.kept), ['', 'log.txt was changed', '']);
  chmodSync(join(dir, '1'), 0o700); writeFileSync(join(dir, '1/more.txt'), ''); assert.equal(s.runs(l.id)[2]!.kept, 'more.txt was added'); rmSync(join(dir, '1/more.txt')); rmSync(join(dir, '1/results.json')); assert.equal(s.runs(l.id)[2]!.kept, 'results.json is gone');
  chmodSync(join(dir, '3'), 0o700); rmSync(join(dir, '3'), { recursive: true, force: true }); assert.equal(s.runs(l.id)[0]!.kept, 'It is gone'); assert.equal(s.runs(l.id).length, 3);
});
test('a seal that was written anew shows in the run after it, and in the lab for the last one', () => {
  const s = openStore(root, '/work/seal'), l = s.make('Shop'), dir = join(root, projectKey('/work/seal'), l.id, 'runs');
  s.write(l.id, { kind: 'fence', at, ok: false, title: 'Fence test' }, say('1')); s.write(l.id, { kind: 'fence', at, ok: true, title: 'Fence test' }, say('2'));
  for (const n of ['1', '2']) { const f = join(dir, n, 'seal.json'), v = JSON.parse(openText(f)); v.ok = true; v.at = 'later'; chmodSync(f, 0o600); writeFileSync(f, JSON.stringify(v)); }
  assert.deepEqual(s.runs(l.id).map((r) => r.kept), ['Run 1 was changed', '']);
  const t = openStore(root, '/work/seal2'), m = t.make('x'); t.write(m.id, { kind: 'fence', at, ok: true, title: 'Fence test' }, say('1'));
  const g = join(root, projectKey('/work/seal2'), m.id, 'runs/1/seal.json'), v = JSON.parse(openText(g)); v.ok = false; chmodSync(g, 0o600); writeFileSync(g, JSON.stringify(v)); assert.equal(t.runs(m.id)[0]!.kept, 'Its seal was changed');
});
test('one project never sees the labs of another, and a lab that was removed comes back whole', () => {
  const a = openStore(root, '/work/one'), b = openStore(root, '/work/two'), l = a.make('Client'); a.write(l.id, { kind: 'fence', at, ok: true, title: 'Fence test' }, say('1'));
  assert.deepEqual(b.labs(), []); assert.throws(() => b.lab(l.id), /No such lab/); assert.throws(() => b.file(l.id, 1, 'log.txt')); assert.throws(() => b.drop(l.id)); assert.throws(() => a.lab('../../x')); assert.throws(() => a.file(l.id, 1, '../lab.json'));
  a.drop(l.id); assert.deepEqual(a.labs(), []); a.back(l.id); assert.equal(a.labs()[0]!.name, 'Client'); assert.equal(a.runs(l.id)[0]!.kept, '');
});
test('only an internal, isolated network without IPv6 is a fence', () => {
  const o = { 'com.docker.network.bridge.gateway_mode_ipv4': 'isolated' };
  assert.equal(fenced({ Internal: true, Options: o, EnableIPv6: false }), '');
  assert.ok(fenced({ Internal: true, Options: {}, EnableIPv6: false })); assert.ok(fenced({ Internal: false, Options: o })); assert.ok(fenced({ Internal: true, Options: o, EnableIPv6: true })); assert.ok(fenced(null));
});
test('a run keeps its command and timing; a finding is upserted and removed; a report is written', () => {
  const s = openStore(root, '/work/find'), l = s.make('Client');
  const r = s.write(l.id, { kind: 'replay', at, ok: true, title: 'IDOR', meta: { by: 'me', finding: 'f1', account: 'ann', exit: 0, ms: 7 } }, { 'out.txt': 'ann read ben\n', 'poc.mjs': 'console.log(1)' });
  assert.equal(r.kind, 'replay'); assert.equal(r.title, 'IDOR'); assert.ok(r.files.some((f) => f.name === 'meta.json'));
  const got = s.run(l.id, 1); assert.equal(got.meta!.finding, 'f1'); assert.equal(got.meta!.ms, 7); assert.equal(got.texts['out.txt'], 'ann read ben\n'); assert.equal(got.texts['meta.json'], undefined);   // meta is read apart, not among the texts
  s.finding(l.id, { id: 'f1', made: at, title: 'IDOR', target: 'shop', sev: 'high', lang: 'node', poc: 'A', last: { n: 1, at, ok: true, differs: false } });
  s.finding(l.id, { id: 'f1', made: at, title: 'IDOR on orders', target: 'shop', sev: 'crit', lang: 'node', poc: 'A2' });   // same id edits in place
  assert.equal(s.findings(l.id).length, 1); assert.equal(s.findings(l.id)[0]!.sev, 'crit');
  const rep = s.report(l.id, '# report\nhello'); assert.ok(openText(rep.path).startsWith('# report'));
  s.unfind(l.id, 'f1'); assert.deepEqual(s.findings(l.id), []);
});
test('a target is read strictly', () => {
  const p = join(DIR, 'proj'); mkdirSync(join(p, 'shop'), { recursive: true }); writeFileSync(join(p, 'shop/Dockerfile'), 'FROM scratch'); mkdirSync(join(p, 'bare')); mkdirSync(join(DIR, 'other')); writeFileSync(join(DIR, 'other/Dockerfile'), ''); symlinkSync(join(DIR, 'other'), join(p, 'out'));
  const r = (v: object) => readTarget({ name: 'shop', port: 3000, ...v }, p, p, ['api']);
  assert.deepEqual(r({ folder: './shop' }), { name: 'shop', folder: 'shop', port: 3000, copy: '' }); assert.equal(r({ image: 'org/shop:1.2@sha256:ab' }).image, 'org/shop:1.2@sha256:ab');
  for (const v of [{ folder: 'bare' }, { folder: '../other' }, { folder: 'out' }, { folder: 'none' }, { image: '--privileged' }, { image: 'a b' }, { image: 'x', name: 'api' }, { image: 'x', name: 'A' }, { image: 'x', name: '-a' }, { image: 'x', port: 0 }, { image: 'x', port: '3e9' }, {}]) assert.throws(() => r(v), JSON.stringify(v));
});
test('a clean run is reproduced only when the proof words are in what came back', () => {
  assert.equal(proved({ exit: 0 }, 'ok\n', 'PROVEN'), false);
  assert.equal(proved({ exit: 0 }, 'PROVEN: ann read it\n', 'PROVEN: ann read it'), true);
  assert.equal(proved({ exit: 0 }, 'PROVEN: ann read it\n', undefined), false);
  assert.equal(proved({ exit: 1 }, 'PROVEN: ann read it\n', 'PROVEN: ann read it'), false);
  assert.equal(proved({ exit: 0, over: true }, 'PROVEN: ann read it\n', 'PROVEN: ann read it'), false);
  assert.equal(readFinding({ title: 'x', poc: 'A', proof: 'PROVEN', target: 'shop' }, ['shop'], false)?.proof, 'PROVEN');
  assert.equal(readFinding({ title: 'x', poc: 'A', target: 'shop' }, ['shop'], false)?.proof, undefined);   // a line with no proof words is kept, and can never be reproduced
  assert.equal(runNote({ cut: true, over: true }), 'Over time\n');
  assert.equal(runNote({ cut: true }), 'The output was cut at 1 MB.\n');
  const block = fencedBlock('see ``` here', 'node');
  assert.match(block, /^````node\n/); assert.ok(block.endsWith('\n````')); assert.equal(block.split('````').length, 3);
});
test('a replay resets, waits, tests the fence, and only then runs the steps', async () => {
  const order: string[] = [], ran = { out: 'PROVEN\n', err: '', exit: 0, ms: 1, cut: false, over: false };
  const door = { what: 'shop', at: 'shop:8080', want: 'open' as const, got: 'answered', ok: true };
  await afterReset({ target: 'shop', reset: async () => { order.push('reset'); }, answers: async () => { order.push('answers'); return true; }, fence: async () => { order.push('fence'); return { files: {}, tries: [door] }; }, steps: async () => { order.push('steps'); return ran; } });
  assert.deepEqual(order, ['reset', 'answers', 'fence', 'steps']);
  let steps = false;
  await assert.rejects(() => afterReset({ target: 'shop', reset: async () => {}, answers: async () => true, fence: async () => ({ files: {}, tries: [] }), steps: async () => { steps = true; return ran; } }), /not in the fence test/);
  assert.equal(steps, false, 'steps do not run against a target the fence did not see');
});
test('the report reads the sealed output and the chain, and does not call a clean run reproduced', async () => {
  const project = join(DIR, 'rep'), store = openStore(join(DIR, 'files', 'labs'), project), place = { project, root: project };
  mkdirSync(join(project, 'shop'), { recursive: true }); writeFileSync(join(project, 'shop/Dockerfile'), 'FROM scratch');
  const made: unknown = await lab({ op: 'make', name: 'Shop' }, place, 1);
  if (!made || typeof made !== 'object' || !('lab' in made) || typeof made.lab !== 'string') throw new Error('no lab');
  const id = made.lab, proof = 'PROVEN: ann read it', poc = 'console.log("```")\n';
  await lab({ op: 'add', lab: id, target: { name: 'shop', folder: 'shop', port: 8080 } }, place, 1);
  await lab({ op: 'add', lab: id, target: { name: 'api', folder: 'shop', port: 8081 } }, place, 1);
  store.write(id, { kind: 'replay', at, ok: true, title: 'IDOR', meta: { by: 'me', exit: 0, ms: 4, finding: 'f1' } }, { 'out.txt': `${proof}\n\`\`\`\n`, 'poc.mjs': poc });
  store.write(id, { kind: 'replay', at, ok: true, title: 'ok', meta: { by: 'me', exit: 0, ms: 2, finding: 'f2' } }, { 'out.txt': 'ok\n', 'poc.mjs': 'console.log("ok")\n' });
  store.finding(id, { id: 'f1', made: at, title: 'IDOR', target: 'shop', sev: 'high', lang: 'node', poc, proof, account: 'ann', last: { n: 1, at, ok: true, proved: true, differs: false } });
  store.finding(id, { id: 'f2', made: at, title: 'Steps that only print ok', target: 'shop', sev: 'info', lang: 'node', poc: 'console.log("ok")\n', proof: 'PROVEN', last: { n: 2, at, ok: true, proved: true, differs: false } });
  const ask = async () => { const r: unknown = await lab({ op: 'report', lab: id }, place, 1); if (!r || typeof r !== 'object' || !('text' in r) || typeof r.text !== 'string' || !('count' in r)) throw new Error('no report'); return r as { text: string; count: number }; };
  let rep = await ask();
  assert.equal(rep.count, 1); assert.match(rep.text, /one unbroken chain/);
  const head = rep.text.split('## Not yet reproduced')[0]!;
  assert.match(head, /IDOR/); assert.doesNotMatch(head, /only print ok/); assert.match(rep.text, /ran; the proof was not in what came back/);
  assert.ok(head.includes('````'), 'the fence is longer than the backticks in the steps and the output');
  const dir = join(DIR, 'files', 'labs', projectKey(project), id, 'runs');
  chmodSync(join(dir, '1'), 0o700); chmodSync(join(dir, '1/out.txt'), 0o600); writeFileSync(join(dir, '1/out.txt'), 'quietly rewritten\n');
  rep = await ask();
  assert.equal(rep.count, 0); assert.doesNotMatch(rep.text, /one unbroken chain/); assert.match(rep.text, /Run 1 is broken: out.txt was changed/); assert.match(rep.text, /Run 2 is broken: Run 1 was changed|a broken run before|Run 1 is broken/);
  writeFileSync(join(dir, '1/out.txt'), `${proof}\n\`\`\`\n`); chmodSync(join(dir, '1/out.txt'), 0o400); chmodSync(join(dir, '1'), 0o500);
  chmodSync(join(dir, '2'), 0o700); chmodSync(join(dir, '2/out.txt'), 0o600); writeFileSync(join(dir, '2/out.txt'), 'quietly rewritten\n');
  rep = await ask();
  assert.equal(rep.count, 1, 'a later broken run does not take an earlier finding out'); assert.doesNotMatch(rep.text, /one unbroken chain/); assert.match(rep.text, /Run 2 is broken: out.txt was changed/);
  await assert.rejects(() => lab({ op: 'finding', lab: id, finding: { title: 'x', target: 'shop', poc: 'A' } }, place, 1), /words that prove/);
  const base = { id: 'f9', title: 'T', target: 'shop', poc: 'A', proof: 'PROVEN', lang: 'node', account: 'ann', sev: 'med' };
  await lab({ op: 'finding', lab: id, finding: base }, place, 1);
  const stamp = () => { const f = store.findings(id).find((x) => x.id === 'f9')!; store.finding(id, { ...f, last: { n: 1, at, ok: true, proved: true, differs: false } }); };
  stamp(); await lab({ op: 'finding', lab: id, finding: { ...base, title: 'T2', sev: 'high' } }, place, 1);
  assert.equal(store.findings(id).find((x) => x.id === 'f9')!.last?.n, 1, 'a new title keeps the replay');
  for (const more of [{ proof: 'OTHER' }, { poc: 'B' }, { account: 'ben' }, { lang: 'bash' }, { target: 'api' }]) {
    stamp(); await lab({ op: 'finding', lab: id, finding: { ...base, ...more } }, place, 1);
    assert.equal(store.findings(id).find((x) => x.id === 'f9')!.last, undefined, JSON.stringify(more));
  }
});
test('a run that goes over time names the container, ends it, and does not say the output was cut', async () => {
  const dir = mkdtempSync(join(DIR, 'over-')), sock = join(dir, 'd.sock'), calls = join(dir, 'calls'), alive = join(dir, 'alive'), fake = join(dir, 'docker');
  writeFileSync(calls, '');
  writeFileSync(fake, `#!/usr/bin/env node\nimport { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';\nconst args = process.argv.slice(2), alive = process.env.ALIVE;\nappendFileSync(process.env.CALLS, JSON.stringify(args) + '\\n');\nconst last = args.at(-1) ?? '';\nconst gone = (m, word) => { console.error('Error response from daemon: No such ' + word + ': ' + m); process.exit(1); };\nif (args[0] === 'context') { console.log(JSON.stringify({ Current: true, DockerEndpoint: process.env.DOCKER_HOST })); process.exit(0); }\nif (args[0] === 'version') { console.log('{"Version":"29.1.0"}'); process.exit(0); }\nif (args[0] === 'rm') { if (!existsSync(alive) || readFileSync(alive, 'utf8') !== last) gone(last, 'container'); unlinkSync(alive); process.exit(0); }\nif (args[0] === 'inspect') { if (!existsSync(alive) || readFileSync(alive, 'utf8') !== last) gone(last, 'object'); console.log('sha256:still'); process.exit(0); }\nif (args[0] === 'run') { const i = args.indexOf('--name'); if (i < 0) appendFileSync(process.env.CALLS, '"UNNAMED"\\n'); else writeFileSync(alive, args[i + 1]); setInterval(() => {}, 1000); } else process.exit(0);\n`, { mode: 0o755 });
  const s = createServer(); await new Promise<void>((r) => s.listen(sock, r));
  try {
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', `import { runScript } from ${JSON.stringify(join(import.meta.dirname, '../node/lab-net.ts'))}; const r = await runScript('ab', 'node', 'console.log(1)\\n', () => {}, 400); if (!r.over || r.cut) throw new Error('not over ' + JSON.stringify(r)); console.log('over');`], { encoding: 'utf8', timeout: 20000, env: { ...process.env, NODE_NO_WARNINGS: '1', DESK_DOCKER: fake, DOCKER_HOST: `unix://${sock}`, CALLS: calls, ALIVE: alive } });
    assert.match(out, /over/);
    const lines = readFileSync(calls, 'utf8').trim().split('\n'), runAt = lines.findIndex((l) => l.includes('"run"') && l.includes('--name') && l.includes('bakery-lab-ab-step'));
    assert.ok(runAt >= 0, lines.join('\n'));
    assert.ok(lines.slice(runAt + 1).some((l) => l.includes('"rm"') && l.includes('bakery-lab-ab-step')), lines.join('\n'));
    assert.equal(existsSync(alive), false, 'the container is still there');
  } finally { s.close(); }
});
