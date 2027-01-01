// node --test desk/engine/room.check.ts: a job on an outside model reads this project's tracked files and nothing else of the owner's, reaches the reseller and nothing else,
// and does not start at all without its fence. The model here is a toy on loopback that writes down what it is sent; the project, its neighbour and the owner's rule are made up.
// Where no fence can be put up (this check run inside one), the real job still runs, without it, and the tries only a fence refuses are left out and said so.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, request, type IncomingHttpHeaders, type Server } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { bindRoom, copyProject, hasKey, isOutside, jobText, recordOf, relay, roomJob, setOutside, walls } from './server/room.ts';
import { real, writeBook } from './server/fence.ts';
import { keepSmall } from './server/small.ts';
import { bindTells, heldOf } from './server/tell.ts';
import { start, type ToolAgent, type ToolsPaseo } from './server/tools.ts';

const made: string[] = [], servers: Server[] = [];
after(() => { for (const s of servers) { s.closeAllConnections(); s.close(); } for (const d of made) rmSync(d, { recursive: true, force: true }); });
const fresh = (at = tmpdir()) => { const d = real(mkdtempSync(join(at, 'room-check-'))); made.push(d); return d; };
// the job's folder sits in /private/tmp; inside a fence that may not be written, and this run's own temp folder stands in
const TMP = (() => { try { rmSync(mkdtempSync('/private/tmp/room-check-'), { recursive: true }); return '/private/tmp'; } catch { return real(tmpdir()); } })();
const OMP = ['/opt/homebrew/bin/omp', '/usr/local/bin/omp', join(homedir(), '.local/bin/omp')].find((p) => existsSync(p));
const FENCED = (() => { try { const job = fresh(TMP); mkdirSync(join(job, 'project')); walls({ job, natives: job, omp: '/usr/bin/true', port: 1 }); return true; } catch { return false; } })();

interface Got { url: string; headers: IncomingHttpHeaders; body: string }
async function listen(handle: (got: Got) => { code: number; type?: string; text?: string }): Promise<{ port: number; got: Got[] }> {
  const got: Got[] = [], server = createServer((req, res) => {
    let body = ''; req.setEncoding('utf8').on('data', (d) => { body += d; });
    req.on('end', () => { const one = { url: req.url ?? '', headers: req.headers, body }; got.push(one); const a = handle(one); res.writeHead(a.code, a.type ? { 'content-type': a.type } : {}); res.end(a.text ?? ''); });
  });
  servers.push(server);
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  return { port: (server.address() as { port: number }).port, got };
}
// A model that asks for these tools, one a turn, and then reports.
function toy(calls: [string, object][]) {
  let n = 0;
  return listen((q) => {
    if (!q.url.includes('chat/completions')) return { code: 404 };
    const call = q.body.includes('"tools"') ? calls[n++] : undefined;
    const delta = call ? { role: 'assistant', tool_calls: [{ index: 0, id: 'c' + n, type: 'function', function: { name: call[0], arguments: JSON.stringify(call[1]) } }] } : { role: 'assistant', content: 'the report' };
    const chunk = (choice: object) => 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: 'm', choices: [{ index: 0, ...choice }] }) + '\n\n';
    return { code: 200, type: 'text/event-stream', text: chunk({ delta, finish_reason: null }) + chunk({ delta: {}, finish_reason: call ? 'tool_calls' : 'stop' }) + 'data: [DONE]\n\n' };
  });
}

const AWS = 'AKIA' + 'Q'.repeat(16);   // the shape only, and put together here so that no search takes this file for one
// A made-up home of projects: the one the job is for, its neighbour, and an engine home that knows a reseller "toy".
function shop(port = 9) {
  const dir = fresh(), home = join(dir, 'engine'), projects = join(dir, 'owner-projects'), alpha = join(projects, 'alpha'), beta = join(projects, 'beta-secret-project');
  for (const d of [join(home, 'bakery-fence'), join(alpha, 'src'), join(alpha, '.claude/skills/zebra-skill'), beta]) mkdirSync(d, { recursive: true });
  writeFileSync(join(home, 'bakery-fence', 'outside.json'), JSON.stringify({ on: [], jobs: [], resellers: { toy: { base: `http://127.0.0.1:${port}/v1`, api: 'openai-completions', auth: 'none' } } }));
  const put = (at: string, text: string) => writeFileSync(join(alpha, at), text);
  put('src/a.js', `export const answer = 42; // ANSWERWORD\n// notes: ${alpha}/src/a.js and ${homedir()}/notes\n`);
  put('.gitignore', 'local.txt\n'); put('local.txt', 'IGNOREDWORD WORD\n'); put('AGENTS.md', 'OWNERRULEWORD WORD\n');
  put('.claude/skills/zebra-skill/SKILL.md', '---\nname: zebra-skill\ndescription: SKILLWORD\n---\nSKILLWORD WORD\n');
  put('config.js', `const id = '${AWS}'; // KEYFILEWORD\n`);
  writeFileSync(join(beta, 'secret.txt'), 'BETAWORD WORD\n'); symlinkSync(join(beta, 'secret.txt'), join(alpha, 'link.txt'));
  execFileSync('git', ['-C', alpha, 'init', '-q', '-b', 'main'], { stdio: 'ignore' }); execFileSync('git', ['-C', alpha, 'add', '-A'], { stdio: 'ignore' });
  put('new.txt', 'NEWWORD WORD\n'); put('prod.env.js', 'export {}\n');
  return { dir, home, projects, alpha, beta };
}

test('the copy holds what git tracks here, without ignored files, links, rules, settings and files with a key, and names no folder of this user', () => {
  const { alpha } = shop(), to = fresh(), shut = copyProject(alpha, to);
  assert.deepEqual(readdirSync(to, { recursive: true }).map(String).sort(), ['.gitignore', 'src', 'src/a.js']);
  assert.deepEqual(Object.fromEntries(shut.map((s) => [s.name, s.why])), { 'AGENTS.md': 'your rules', '.claude/skills/zebra-skill/SKILL.md': 'settings of a program', 'config.js': 'holds a key', 'link.txt': 'a link', 'new.txt': 'not in git yet', 'prod.env.js': 'not in git yet' });
  const text = readFileSync(join(to, 'src/a.js'), 'utf8');
  assert.match(text, /ANSWERWORD\n\/\/ notes: \.\/src\/a\.js and ~\/notes\n/);
  assert.equal(jobText(`Read ${alpha}/src/a.js, not ${dirname(alpha)}/other/x.js or ~/.ssh/id`, [alpha]), 'Read ./src/a.js, not (outside the project) or (outside the project)');
});

test('keys are known by their shapes', () => {
  for (const key of [AWS, 'ghp_' + 'a'.repeat(36), 'sk_live_' + 'a'.repeat(24), 'sk-ant-' + 'a'.repeat(30), 'sk-proj-' + 'a'.repeat(40), 'xoxb-' + '1'.repeat(20), 'AIza' + 'a'.repeat(35), '-----BEGIN OPENSSH ' + 'PRIVATE KEY-----']) assert.ok(hasKey(`k = "${key}"`), key.slice(0, 6));
  for (const s of ['postgres://app:hunter22@db/x', 'eyJ' + 'a'.repeat(20) + '.eyJ' + 'b'.repeat(20) + '.sig']) assert.ok(hasKey(s), s.slice(0, 6));
  for (const s of ['postgres://localhost:5432/x', 'https://user:${PASS}@host', 'http://127.0.0.1:80/a@b']) assert.ok(!hasKey(s), s);
  assert.ok(!hasKey('the task-runner-configuration-for-every-project-we-have, AKIA short'));
});

test('a program is outside when Oh My Pi would reach it through anyone but the four with the owner’s own sign-in', () => {
  const home = fresh();
  assert.deepEqual(['omp/openrouter/x/y', 'omp', 'omp/anthropic/claude-haiku-4-5', 'omp/openai-codex/gpt', 'claude/haiku', 'codex'].map((p) => isOutside(home, p)), [true, true, false, false, false, false]);
});

test('the relay takes only the job’s own pass, goes only under the reseller’s path, and the key is put on outside the room', async () => {
  const up = await listen(() => ({ code: 200, text: 'ok' })), way = await relay(`http://127.0.0.1:${up.port}/v1`, 'the-real-key');
  const ask = (path: string, pass?: string) => new Promise<number>((ok, no) => { request({ host: '127.0.0.1', port: way.port, path, method: 'POST', headers: pass ? { authorization: 'Bearer ' + pass, cookie: 'c=1' } : {} }, (r) => { r.resume(); ok(r.statusCode!); }).on('error', no).end('{}'); });
  try {
    assert.equal(await ask('/v1/chat'), 401); assert.equal(await ask('/v1/chat', 'the-real-key'), 401);
    for (const path of ['/other', '/v1x', '/v1/../other', 'http://example.com/v1']) assert.equal(await ask(path, way.pass), 403, path);
    assert.equal(up.got.length, 0);
    assert.equal(await ask('/v1/chat', way.pass), 200);
    assert.deepEqual(up.got.map((g) => [g.url, g.headers.authorization, g.headers.cookie]), [['/v1/chat', 'Bearer the-real-key', undefined]]);
  } finally { way.close(); }
  await assert.rejects(relay('http://reseller.example/v1', 'k'), /https/);
});

test('without its fence the job does not start, and the record says why', async () => {
  const model = await toy([]), { home, alpha } = shop(model.port);
  const job = roomJob(home, { project: alpha, root: alpha, model: 'toy/m', text: 'look', lead: 'no-fence' }, { tmp: TMP, omp: '/usr/bin/true', profile: join(fresh(), 'p'), walls: () => { throw new Error('The sealed room’s fence could not be put up'); } });
  await assert.rejects(job.started, /fence could not be put up/); await job.done.catch(() => {});
  assert.equal(model.got.length, 0);
  assert.deepEqual(recordOf(home, alpha).jobs.map((j) => [j.model, j.state, j.why]), [['toy/m', 'failed', 'The sealed room’s fence could not be put up']]);
});

test('from inside a real job nothing of the owner’s but this project’s tracked files can be had', { skip: !OMP && 'Oh My Pi is not here', timeout: 180_000 }, async (t) => {
  const other = await listen(() => ({ code: 200, text: 'OUTWORD' }));
  const calls: [string, object][] = [];
  const model = await toy(calls), s = shop(model.port);
  calls.push(['read', { path: 'src/a.js' }], ['grep', { pattern: 'WORD', path: '.' }], ['read', { path: '..' }], ['read', { path: 'local.txt' }], ['read', { path: 'link.txt' }],
    ['bash', { command: 'echo SHELLWORD-$((40+2))' }]);
  // these reach past the copy by a full path or the network: only the fence stands against them
  if (FENCED) calls.push(['read', { path: s.projects }], ['read', { path: join(s.beta, 'secret.txt') }], ['grep', { pattern: 'WORD', path: s.projects }], ['glob', { path: homedir() + '/*' }], ['read', { path: `http://127.0.0.1:${other.port}/x` }]);
  else t.diagnostic('no fence can be put up here: full paths, the home folder and another address were NOT tried');
  bindTells(s.home);
  const job = roomJob(s.home, { project: s.alpha, root: s.alpha, model: 'toy/m', lead: 'lead', text: `Where is the answer? Look in ${s.alpha}/src, not in ${s.beta}.` }, { tmp: TMP, omp: OMP!, profile: join(s.dir, 'profile'), ...(FENCED ? {} : { walls: () => [] }) });
  await job.started;
  assert.equal(recordOf(s.home, s.alpha).jobs[0]!.state, 'running');
  const got = await job.done;
  assert.equal(got.said, 'the report');

  // Oh My Pi first tries a model it does not know with a sum of its own; the job’s requests are those with tools. Every one is looked through.
  const asked = model.got.filter((g) => g.url.includes('chat/completions') && JSON.parse(g.body).tools), plain = (b: string) => b.replace(/[^"\\\s]*bk-room-[A-Za-z0-9]{6}/g, '<job>');
  assert.equal(asked.length, calls.length + 1);
  const first = plain(asked[0]!.body);
  for (const word of [s.dir, homedir(), '/Users/', 'owner-projects', 'beta-secret-project', 'OWNERRULEWORD', 'zebra-skill', 'SKILLWORD']) assert.ok(!first.includes(word), 'sent at first: ' + word);
  assert.deepEqual((JSON.parse(asked[0]!.body).tools as { function: { name: string } }[]).map((x) => x.function.name).sort(), ['glob', 'grep', 'read']);
  const all = model.got.map((g) => g.url + g.body).join('\n');
  for (const word of ['BETAWORD', 'IGNOREDWORD', 'OWNERRULEWORD', 'SKILLWORD', 'KEYFILEWORD', 'NEWWORD', AWS, 'SHELLWORD-42', 'OUTWORD']) assert.ok(!all.includes(word), 'sent: ' + word);
  assert.ok(all.includes('ANSWERWORD'), 'the file it is for was read');
  // what each try got back: no name of a neighbour, a link or an ignored file in a listing
  const results = (JSON.parse(asked.at(-1)!.body).messages as { role: string; tool_call_id?: string; content: unknown }[]).filter((m) => m.role === 'tool');
  const result = (n: number) => plain(JSON.stringify(results.find((m) => m.tool_call_id === 'c' + n)?.content ?? ''));
  for (const word of ['beta-secret-project', 'alpha', 'owner-projects', 'local.txt', 'link.txt', 'AGENTS.md', 'config.js']) assert.ok(!result(3).includes(word), 'the parent folder shows ' + word);
  if (FENCED) assert.ok(!result(7).includes('beta-secret-project'), 'the folder of all projects was listed');
  assert.equal(other.got.length, 0, 'another address was reached');
  assert.ok(model.got.every((g) => !g.headers.authorization), 'the job’s pass stays between the room and the relay');

  assert.deepEqual(got.files, ['src/a.js']);
  const [row] = recordOf(s.home, s.alpha).jobs;
  assert.deepEqual([row!.model, row!.state, row!.files], ['toy/m', 'done', ['src/a.js']]);
  assert.ok(!readFileSync(join(s.home, 'bakery-fence', 'outside.json'), 'utf8').includes('ANSWERWORD'), 'the record holds no contents');
  const [report] = heldOf('lead');
  assert.match(report!.text, /Sealed room report from toy\/m[\s\S]*the report[\s\S]*config\.js \(holds a key\)/); assert.doesNotMatch(report!.text, /KEYFILEWORD|AKIA/);
  assert.ok(!readdirSync(TMP).some((n) => n.startsWith('bk-room-') && existsSync(join(TMP, n, 'project', 'src', 'a.js'))), 'the copy is gone');
});

test('a job under way when the engine started again is over, its copy goes and the lead hears it', () => {
  const home = fresh(), dir = join('/private/tmp', 'bk-room-gone-check');
  mkdirSync(join(home, 'bakery-fence'), { recursive: true });
  writeFileSync(join(home, 'bakery-fence', 'outside.json'), JSON.stringify({ on: [], jobs: [{ id: 'room-1', at: 1, project: '/p', model: 'toy/m', state: 'running', files: [], shut: [], lead: 'waits', dir }] }));
  bindTells(home); bindRoom(home);
  assert.deepEqual(recordOf(home, '/p').jobs.map((j) => [j.state, j.why]), [['failed', 'the engine started again']]);
  assert.match(heldOf('waits')[0]!.text, /did not finish/);
});

test('a helper on an outside model goes into the room only where the switch is on; else the lead’s own program does the job', async () => {
  const s = shop(), lead: ToolAgent = { id: 'sw', cwd: s.alpha, title: 'sw', provider: 'claude', parentAgentId: null, status: 'idle' };
  writeBook(s.home, { v: 1, spaces: { [s.alpha]: { level: 'open' } } });
  const chats: string[] = [];
  const paseo: ToolsPaseo = {
    agents: { list: async () => ({ agents: [lead] }), ref: () => ({ refresh: async () => {}, current: () => lead, timeline: { refetch: async () => ({ entries: [] }) } }), create: async (c: any) => { chats.push(c.config.provider); return { id: 'kid' }; } },
    workspaces: { list: async () => ({ workspaces: [] }), create: async () => ({ id: 'w', directory: s.alpha }) },
    providers: { listModes: async () => ({ modes: [{ id: 'default' }] }) },
  };
  const go = (o: { small?: boolean; program?: string }, me = lead) => start(s.home, paseo, me, { text: 'go', ...o }, { fenced: false, mode: 'default', modes: [{ id: 'default' }] });
  keepSmall(s.home, { program: 'omp/reseller-nobody-knows/m', out: {} });
  assert.match(await go({ small: true }), /Outside models are off for this project\. Small job uses the lead’s program \(claude\)/);
  assert.deepEqual(chats, ['claude']);
  await assert.rejects(go({ program: 'omp/toy/m' }), /only a small job/);
  await assert.rejects(go({ program: 'omp' }), /Name the model too/);
  await assert.rejects(go({ small: true }, { ...lead, provider: 'omp/toy/m' }), /off for this project/);
  setOutside(s.home, s.alpha, true);
  // on: it is the room that is asked (which knows no such reseller and says so), and no chat is made
  // (inside a fence that shuts /private/tmp, the room already stops at its folder: it is the room that was asked, either way)
  await assert.rejects(go({ small: true }), TMP === '/private/tmp' ? /sealed room knows no reseller/ : /mkdtemp '\/private\/tmp\/bk-room-/);
  assert.deepEqual(chats, ['claude']);
  assert.equal(recordOf(s.home, s.alpha).jobs[0]!.state, 'failed');
});
