// A chat does not stop because a plan is used up, on throwaway engines with two toy programs. Toy says its plan is out whenever a
// file of its name is there, in the words that file holds. What is checked: the chat goes on with the other and its work is finished,
// one switch only; a new chat and a message go to the other; all out: it waits, says until when, and goes on by itself after a restart
// of the desk; a chat made and stopped while no page is open; one that stopped long before the desk started stays; a second engine.
// Engines on 48671 and 48673, desk on 48672. Never the owner's engine or desk, and no real program is on in these engines.
// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/never-stop.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DIR = mkdtempSync(join(tmpdir(), 'desk-never-')), PORT = '48672', B = `http://127.0.0.1:${PORT}`, HOUR = 3600000;
// Nothing of the Paseo this is run from is handed on: every command and the desk know only the throwaway home.
const own = Object.fromEntries(Object.entries(process.env).filter(([k]) => k === 'PASEO_AGENT_ID' || !k.startsWith('PASEO_')));
const env = (h: string) => ({ ...own, PASEO_HOME: join(DIR, h), ...(h === 'there' ? { TZ: 'Europe/Berlin' } : {}) });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => T | Promise<T>, what: string, s = 60): Promise<NonNullable<T>> => { const end = Date.now() + s * 1000; for (;;) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v as NonNullable<T>; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(400); } };
const get = async (p: string): Promise<any> => { const r = await fetch(B + p); return r.status === 204 ? null : r.json(); };
const post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
const paseo = (h: string, args: string[], cwd = DIR) => execFileSync('paseo', args, { cwd, env: env(h), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 });
const halt = (h: string) => { try { paseo(h, ['daemon', 'stop', '--home', join(DIR, h)]); } catch { /* it did not run */ } };

const TOY = join(DIR, 'toy.mjs');
writeFileSync(TOY, `import { createInterface } from 'node:readline';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const [name, dir] = process.argv.slice(2);
const say = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l);
  if (m.method === 'session/prompt' && JSON.stringify(m.params.prompt).includes('Generate a title')) return say({ id: m.id, result: { stopReason: 'end_turn' } });   // Paseo asks on the side for a name
  if (m.method === 'session/prompt') {
    appendFileSync(join(dir, 'prompts.log'), name + '\\n');
    const flag = join(dir, name + '.out'), file = join(dir, 'files', 'work.txt');
    if (existsSync(flag)) { appendFileSync(file, 'half\\n'); return say({ id: m.id, error: { code: -32003, message: readFileSync(flag, 'utf8') } }); }
    appendFileSync(file, 'done by ' + name + '\\n');
    say({ method: 'session/update', params: { sessionId: m.params.sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'finished' } } } });
    return say({ id: m.id, result: { stopReason: 'end_turn' } });
  }
  if (m.id != null) say({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: {} } : m.method === 'session/new' ? { sessionId: name + '-' + Date.now() } : {} });
});`);

const at = (h: string) => join(DIR, h), root = (h: string) => join(at(h), 'files');
const text = (h: string) => (existsSync(join(root(h), 'work.txt')) ? readFileSync(join(root(h), 'work.txt'), 'utf8') : '');
const prompts = (h: string) => (existsSync(join(at(h), 'prompts.log')) ? readFileSync(join(at(h), 'prompts.log'), 'utf8').trim().split('\n').filter(Boolean) : []);
const clear = (h: string) => { writeFileSync(join(root(h), 'work.txt'), ''); rmSync(join(at(h), 'prompts.log'), { force: true }); };
const spent = (h: string, name: string, words: string | null) => (words === null ? rmSync(join(at(h), `${name}.out`), { force: true }) : writeFileSync(join(at(h), `${name}.out`), words));
const CODEX = "You've hit your usage limit. Try again at Dec 23rd, 2099 1:37 AM", GROK = 'Rate limited: Weekly usage limit reached. It resets in 3 days.';

let desk: ReturnType<typeof spawn> | null = null;
const startDesk = () => { const log = openSync(join(DIR, 'desk.log'), 'a'); desk = spawn('node', [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: ['ignore', log, log], env: { ...env('here'), DESK_TEST: '1', PORT, PASEO_WS: '48671', DESK_FILES: join(DIR, 'desk'), NEVER_EARLY_MS: '15000' } }); };
const stopDesk = async () => { desk?.kill(); desk = null; await nap(800); };
const agentOf = (h: string, id: string) => JSON.parse(paseo(h, ['ls', '-a', '--json'])).find((a: any) => a.id === id || id.startsWith(a.shortId));
const runsOn = (h: string, id: string) => String(agentOf(h, id)?.provider ?? '').split('/')[0];
const cli = (h: string) => JSON.parse(paseo(h, ['run', '--provider', 'toy', '--no-wait', '--json', 'Finish work.txt'], root(h))).agentId as string;

try {
  for (const [h, port] of [['here', '48671'], ['there', '48673']] as const) {
    mkdirSync(root(h), { recursive: true });
    const off = Object.fromEntries(['claude', 'codex', 'copilot', 'opencode', 'pi', 'omp', 'antigravity', 'grok', 'mistral-vibe', 'muse'].map((p) => [p, { enabled: false }]));
    const toy = (name: string, label: string) => ({ extends: 'acp', label, command: [process.execPath, TOY, name, at(h)] });
    writeFileSync(join(at(h), 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } }, agents: { providers: { ...off, toy: toy('toy', 'Toy'), toy2: toy('toy2', 'Toy two') } } }));
    clear(h);
    execFileSync('sh', ['-c', 'git init -q && git add . && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: root(h) });
    paseo(h, ['daemon', 'start', '--home', at(h), '--timeout', '90']); paseo(h, ['project', 'create', '.', '--json'], root(h));
  }
  paseo('here', ['host', 'add', 'tcp://127.0.0.1:48673', '--label', 'Shed']);
  startDesk();
  const project = await until(async () => (await get('/live/state')).projects.find((p: any) => p.title === 'files' || p.id === 'files' || /files/.test(p.path)), 'the desk');
  assert.deepEqual((await get('/live/kinds')).map((k: any) => k.runtime).sort(), ['toy', 'toy2'], 'no real program is on here');
  assert.ok((await post('never', { order: [{ runtime: 'toy', on: true }, { runtime: 'toy2', on: true }] })).ok);
  const start = async (): Promise<string> => { const made = await post('start', { project: project.id, space: `${project.id}-main`, runtime: 'toy', title: 'work', text: 'Finish work.txt' }); assert.ok(made.ok, JSON.stringify(made)); return made.data.id; };
  const chat = async (id: string) => (await get(`/live/chat?id=${id}`));
  const gone = (c: any) => (c?.entries ?? []).filter((e: any) => e.item?.type === 'user_message' && /Look at the files first/.test(e.item.text)).length;

  // one that works, to write to later
  const idle = await start();
  await until(() => /done by toy$/m.test(text('here')), 'toy works while nothing is out');

  clear('here'); spent('here', 'toy', CODEX);
  const first = await start();
  await until(() => /done by toy2/.test(text('here')), 'the chat goes on with the second');
  await nap(7000);
  assert.deepEqual(prompts('here'), ['toy', 'toy2']); assert.match(text('here'), /half\ndone by toy2/); assert.equal(runsOn('here', first), 'toy2'); assert.equal(gone(await chat(first)), 1, 'one switch only');
  console.log('GOES ON: ok');

  clear('here');
  const second = await start();
  await until(() => /done by toy2/.test(text('here')), 'a new chat with the out program is tried, then goes on');
  assert.deepEqual(prompts('here'), ['toy', 'toy2']); assert.equal(runsOn('here', second), 'toy2');
  clear('here');
  assert.ok((await post('send', { id: idle, text: 'Once more' })).ok);
  await until(() => /done by toy2/.test(text('here')), 'a message goes to the next');
  assert.deepEqual(prompts('here'), ['toy2']); assert.equal(runsOn('here', idle), 'toy2');
  console.log('NEW CHAT AND MESSAGE: ok');

  spent('here', 'toy', null); clear('here');
  const back = await start();
  await until(() => /done by toy$/m.test(text('here')), 'a chat started by hand on the marked plan is tried for real');
  await until(async () => !(await get('/live/never')).out?.toy, 'the mark goes once that turn has finished');
  assert.equal(runsOn('here', back), 'toy');
  console.log('PLAN BACK: ok');

  clear('here'); assert.ok((await post('never', { back: 'toy' })).ok);
  const reset = Math.floor(Date.now() / 1000) + 140;
  spent('here', 'toy', GROK); spent('here', 'toy2', `Claude AI usage limit reached|${reset}`);
  const waiting = await start();
  const said = await until(async () => (await chat(waiting))?.wait, 'all out: the chat waits');
  assert.match(said, /^Out until \d/); await nap(8000);
  assert.deepEqual(prompts('here'), ['toy', 'toy2'], 'each was asked once, and no circle');
  console.log(`ALL OUT: ok, "${said}"`);
  await stopDesk(); spent('here', 'toy2', null); startDesk();
  await until(() => /done by toy2/.test(text('here')), 'it goes on by itself at the reset, after a restart, with no page open', 200);
  assert.ok(Date.now() / 1000 >= reset - 1, 'and not before'); assert.deepEqual(prompts('here'), ['toy', 'toy2', 'toy2']);
  console.log('WAITS AND RESUMES: ok');

  await until(() => get('/live/state'), 'the desk');
  assert.ok((await post('never', { back: 'toy' })).ok); assert.ok((await post('never', { back: 'toy2' })).ok);
  await stopDesk(); clear('here'); spent('here', 'toy', CODEX);
  const old = cli('here');
  await until(() => agentOf('here', old)?.status === 'error', 'a chat stops while the desk is off');
  await nap(17000); startDesk(); await nap(15000);
  assert.deepEqual(prompts('here'), ['toy'], 'what stopped long before the desk started stays'); assert.equal(runsOn('here', old), 'toy');
  console.log('OLD STAYS: ok');

  clear('here');
  const unseen = cli('here');   // made while the desk runs, and no page asks anything
  await until(() => /done by toy2/.test(text('here')), 'the desk sees it by itself');
  assert.equal(runsOn('here', unseen), 'toy2');
  console.log('NO PAGE: ok');

  assert.ok((await post('never', { back: 'toy' })).ok); assert.ok((await post('never', { back: 'toy2' })).ok);
  clear('there'); spent('there', 'toy', CODEX);
  const far = cli('there');
  await until(() => /done by toy2/.test(text('there')), 'the chat on the other machine', 90);
  await nap(7000);
  assert.deepEqual(prompts('there'), ['toy', 'toy2']); assert.equal(runsOn('there', far), 'toy2');
  console.log('OTHER MACHINE: ok');

  assert.ok((await post('never', { back: 'toy' })).ok); assert.ok((await post('never', { back: 'toy2' })).ok);
  const instant = Date.now() + 3 * HOUR;
  const clock = (zone: string) => new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(instant)).replace(/\s/g, ' ');
  spent('here', 'toy', `You've hit your usage limit. Try again at ${clock('America/Chicago')}`);
  spent('there', 'toy', `You've hit your usage limit. Try again at ${clock('Europe/Berlin')}`);
  cli('here'); cli('there');
  const untilToy = await until(async () => (await get('/live/never')).out?.toy, 'both machines mark the same plan');
  assert.ok(Math.abs(untilToy - instant) < 120000, `until ${untilToy} vs ${instant}`);
  console.log('TWO ZONES: ok');
} catch (e) {
  console.error('prompts', prompts('here'), '\nfile', JSON.stringify(text('here')), '\nbook', existsSync(join(DIR, 'desk/never-stop.json')) ? readFileSync(join(DIR, 'desk/never-stop.json'), 'utf8') : '-', '\ndesk', existsSync(join(DIR, 'desk.log')) ? readFileSync(join(DIR, 'desk.log'), 'utf8').slice(-2000) : '');
  try { console.error(paseo('here', ['ls', '-a'])); } catch { /* no engine */ }
  throw e;
} finally {
  desk?.kill(); halt('here'); halt('there'); await nap(400); rmSync(DIR, { recursive: true, force: true });
}
process.exit(0);
