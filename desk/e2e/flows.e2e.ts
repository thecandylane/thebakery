// A workflow from its editor to its commit, on a throwaway engine with three toy programs. The builder's plan is used up: the same chat
// goes on with another. So does the first reviewer's, and it stays read-only there. The first reviewer sends the work back: the second is not asked. A check holds the second round, the owner
// approves in the page, one commit is made and nothing is pushed, and the run's chats go to the archive.
// Engine on 48681, desk on 48682. Never the owner's engine or desk, and no real program is on in this engine. It needs flows/node_modules.
// SHOT=<folder>: pictures of the editor, a run under way and a run that ended (browser.mjs).
// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/flows.e2e.ts
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-flows-'))), PORT = '48682', B = `http://127.0.0.1:${PORT}`, HOME = join(DIR, 'here'), REPO = join(DIR, 'toy'), REMOTE = join(DIR, 'toy.git'), DATA = join(DIR, 'desk');
for (const p of [48681, 48682]) if (await fetch('http://127.0.0.1:' + p).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
// Nothing of the owner's is handed on: every command and the desk know only the throwaway home.
const env = { ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH: process.env.PATH, HOME: DIR, PASEO_HOME: HOME, TMPDIR: tmpdir(), GIT_CONFIG_NOSYSTEM: '1' };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => T | Promise<T>, what: string, s = 90): Promise<NonNullable<T>> => { const end = Date.now() + s * 1000; for (;;) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v as NonNullable<T>; if (Date.now() > end) throw new Error(`waited for: ${what}`); await nap(500); } };
const get = async (p: string): Promise<any> => (await fetch(B + p)).json();
const post = async (p: string, b: object): Promise<any> => { const r = await (await fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) })).json(); assert.ok(r.ok, `${p} ${JSON.stringify(r)}`); return r.data; };
const paseo = (args: string[], cwd = DIR) => execFileSync('paseo', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 });
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env, encoding: 'utf8' }).trim();
const flag = (name: string) => join(DIR, name);

const TOY = join(DIR, 'toy.mjs');
writeFileSync(TOY, `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [name, dir] = process.argv.slice(2), file = join(dir, 'toy', 'work.txt');
const send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId;
  if (m.method !== 'session/prompt') { if (m.id != null) send({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: {} } : m.method === 'session/new' ? { sessionId: randomUUID(), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Default' }, { id: 'plan', name: 'Plan' }] } } : {} }); return; }
  const text = m.params.prompt.map((p) => p.text ?? '').join('');
  const say = (t) => { send({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: t } } } }); send({ id: m.id, result: { stopReason: 'end_turn' } }); };
  if (text.includes('Generate a title') || text.includes('READY')) return say('READY');
  let part = text.includes('Plan this. Change no file') ? 'plan' : /^(Review a change|It was changed)/.test(text) ? 'review' : 'build';
  if (text.includes('Look at the files first') && existsSync(join(dir, 'moved'))) { part = 'review'; rmSync(join(dir, 'moved')); }   // a review that was moved here
  appendFileSync(join(dir, 'prompts.log'), name + ' ' + part + '\\n');
  if (existsSync(join(dir, name + '.out'))) return (part === 'review' && writeFileSync(join(dir, 'moved'), ''), send({ id: m.id, error: { code: -32003, message: "You've hit your usage limit. Try again at Dec 23rd, 2099 1:37 AM" } }));
  if (part === 'plan') return say('{"done": true, "plan": "Add one line to work.txt."}');
  if (part === 'review') {
    if (!existsSync(join(dir, 'bad'))) return say('It does what was asked.\\n{"verdict": "pass", "faults": []}');
    rmSync(join(dir, 'bad')); writeFileSync(join(dir, 'hold'), '');   // the second round waits in its check, to be looked at
    return say('{"verdict": "again", "faults": ["work.txt says it once; say it twice"]}');
  }
  appendFileSync(file, 'done by ' + name + '\\n');
  say('{"done": true, "summary": "Added a line to work.txt."}');
});`);

let desk: ReturnType<typeof spawn> | undefined;
const chats = (): any[] => JSON.parse(paseo(['ls', '-a', '--json']));
const record = (id: string): any => JSON.parse(readFileSync(join(DATA, 'flows/runs', `${id}.json`), 'utf8'));
// A real browser on the test desk, in the owner's look; what = what it does there.
const page = async (name: string, what: string, width = 1440, text = 'plain') => {
  if (!process.env.SHOT) return;
  const steps = join(DIR, 'shot.mjs');
  writeFileSync(steps, `export default async ({ go, js, shot, click, nap, send }) => {
    await send('Emulation.setDeviceMetricsOverride', { width: ${width}, height: 900, deviceScaleFactor: 1, mobile: false });
    await go('${B}/?project=toy'); await nap(1500);
    await js("localStorage.setItem('bakery.settings.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('bakery.settings.v1') || '{}'), text: '${text}', win: 'glass', ground: 'glass' }))");
    await go('${B}/?project=toy'); await nap(2500);
    const has = (s) => js('!!document.querySelector(' + JSON.stringify(s) + ')'), k = (x) => '[data-k="' + x + '"]';
    for (let i = 0; i < 20 && !(await has(k('rail-crew'))); i++) await nap(300);
    if (${width} > 600) {
      await click(k('rail-crew'));
      const beside = await js("[...document.querySelectorAll('[data-k^=\\"crew-\\"]')].find((e) => /Beside/.test(e.textContent))?.dataset.k || ''");
      if (beside) await click(k(beside));
    }
    else if (await js("document.querySelector('[data-k=rail-files]')?.getAttribute('aria-pressed') === 'true'")) await click(k('rail-files'));   // narrow: the drawer is shut, so the panes have the width
    await click(k('rail-add')); await click(k('m-run')); await nap(800);
    const front = () => js("document.querySelector('.apane.flow')?.scrollIntoView({ inline: 'end', block: 'nearest' })");
    await front(); ${what}
    await front();
    await nap(1200); await shot('${name}');
  };`);
  const { stdout } = await promisify(execFile)(process.execPath, [join(import.meta.dirname, 'browser.mjs'), steps, process.env.SHOT], { timeout: 120000 });
  assert.ok(!/missing |PAGE ERRORS|Error/.test(stdout), stdout);
};

try {
  mkdirSync(HOME); mkdirSync(REPO); mkdirSync(DATA);
  const off = Object.fromEntries(['claude', 'codex', 'copilot', 'opencode', 'pi', 'omp', 'antigravity', 'grok', 'mistral-vibe', 'muse'].map((p) => [p, { enabled: false }]));
  const toy = (name: string, label: string) => ({ extends: 'acp', label, command: [process.execPath, TOY, name, DIR] });
  writeFileSync(join(HOME, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:48681', relay: { enabled: false } }, agents: { providers: { ...off, toy: toy('toy', 'Toy'), toy2: toy('toy2', 'Toy two'), toy3: toy('toy3', 'Toy three') } } }));
  writeFileSync(join(REPO, 'work.txt'), '');
  writeFileSync(join(REPO, 'check.sh'), `while [ -f '${flag('hold')}' ]; do sleep 1; done\ngrep -q done work.txt\n`);
  git(REPO, 'init', '-q', '-b', 'main'); git(REPO, 'config', 'user.name', 'Toy'); git(REPO, 'config', 'user.email', 'toy@example.invalid'); git(REPO, 'add', '.'); git(REPO, 'commit', '-qm', 'First');
  git(DIR, 'init', '-q', '--bare', REMOTE); git(REPO, 'remote', 'add', 'origin', REMOTE); git(REPO, 'push', '-q', '-u', 'origin', 'main');
  const first = git(REPO, 'rev-parse', 'HEAD');
  paseo(['daemon', 'start', '--home', HOME, '--timeout', '90']); paseo(['project', 'create', '.', '--json'], REPO);
  const log = openSync(join(DIR, 'desk.log'), 'a');
  desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: ['ignore', log, log], env: { ...env, DESK_TEST: '1', PORT, PASEO_WS: '48681', DESK_FILES: DATA, FLOWS_TICK: '2000', FLOWS_NAP: '500' } });
  const project = await until(async () => (await get('/live/state')).projects.find((p: any) => p.path === REPO), 'the desk'), space = `${project.id}-main`;
  assert.deepEqual((await get('/live/kinds')).map((k: any) => k.runtime).sort(), ['toy', 'toy2', 'toy3'], 'no real program is on here');
  await post('never', { order: [{ runtime: 'toy', on: true }, { runtime: 'toy2', on: true }, { runtime: 'toy3', on: true }] });
  const who = (runtime: string) => ({ runtime, model: '', mode: '', effort: '' });
  await post('run', { op: 'recipe', project: project.id, space, recipe: [
    { id: 'plan', kind: 'plan', name: 'Plan', who: who('toy2') }, { id: 'build', kind: 'build', name: 'Build', who: who('toy') },
    { id: 'test', kind: 'check', name: 'Test', command: 'sh check.sh' }, { id: 'review', kind: 'review', name: 'Review', who: who('toy3') },
    { id: 'security', kind: 'review', name: 'Security', who: who('toy') }, { id: 'you', kind: 'you', name: 'You' }, { id: 'commit', kind: 'commit', name: 'Commit' },
  ] });
  const beside = (await post('start', { project: project.id, space, runtime: 'toy2', title: 'Beside', text: 'Reply READY' })).id;

  // The editor, in the page: a step is added, moved and removed again, and Save keeps the list.
  await page('steps-editor', `await click(k('run-edit'));
    await click(k('ed-add-check')); await click(k('ed-up-test2')); await click(k('ed-rm-test2'));
    if (await has(k('ed-save') + '[disabled]')) console.log('Error Save is off');
    await shot('steps-editor'); await click(k('ed-save')); await nap(800); await click(k('run-edit'));`);
  await page('steps-editor-360', `await click(k('run-edit'));`, 360);
  await page('steps-editor-pixel', `await click(k('run-edit'));`, 1440, 'pixel');
  assert.deepEqual((await get('/live/state')).flows.recipes[project.id].map((s: any) => s.id), ['plan', 'build', 'test', 'review', 'security', 'you', 'commit']);
  console.log('EDITOR: ok');

  writeFileSync(flag('toy.out'), ''); writeFileSync(flag('toy3.out'), ''); writeFileSync(flag('bad'), '');
  const { id } = await post('run', { op: 'start', project: project.id, space, text: 'Add a line to work.txt', build: 'toy', review: 'toy2' });
  await until(() => record(id).parts.some((p: any) => p.step === 'test' && p.round === 2 && p.state === 'running'), 'the second round is in its check', 150);
  let run = record(id);
  const builder = run.agents.build.id, lines = readFileSync(flag('prompts.log'), 'utf8').trim().split('\n');
  assert.ok(lines.includes('toy build'), 'it began on the program that is out');
  assert.equal(chats().find((a) => builder.startsWith(a.shortId ?? a.id))?.provider.split('/')[0], 'toy2', 'the same chat went on with the next');
  assert.deepEqual(run.parts.filter((p: any) => p.step === 'security'), [], 'sent back by the first reviewer: the second was not asked');
  console.log('PLAN USED UP, SENT BACK: ok');
  // The first reviewer ran out while it read: moved, and read-only where it went. The builder keeps the rights it had.
  const on = async (chat: string) => [chats().find((a) => chat.startsWith(a.shortId ?? a.id))?.provider.split('/')[0], (await get(`/live/chat?id=${chat}`)).mode];
  assert.ok(lines.includes('toy3 review'), 'it began on the program that is out');
  assert.deepEqual(await on(run.agents.review.id), ['toy2', 'plan'], 'a reviewer that was moved stays read-only');
  assert.deepEqual(await on(builder), ['toy2', 'default']);
  const openRun = `await click(k('run-${id}')); await nap(1500);`;
  // In the page: the Crew has the run's own row and the chat beside, none of the run's chats.
  await page('steps-run', `${openRun}
    const crew = await js("[...document.querySelectorAll('.ps-crew [data-k^=crew-]')].map((e) => e.dataset.k.startsWith('crew-run-') ? 'run' : e.title).sort().join()");
    if (crew !== 'Beside,run') console.log('Error crew ' + crew);`);
  await page('steps-run-360', openRun, 360);

  rmSync(flag('hold'));
  run = await until(() => { const r = record(id); return r.state === 'needs' && r.need?.kind === 'approve' && r; }, 'it waits for the owner', 150);
  assert.deepEqual(await on(run.agents.security.id), ['toy2', 'plan'], 'a reviewer set to the program that is out starts on the next, read-only');
  assert.equal(git(REPO, 'rev-parse', 'HEAD'), first, 'nothing is committed before the approval');
  if (process.env.SHOT) await page('steps-approved', `${openRun} await front(); await shot('steps-ask'); await click(k('run-approve')); await nap(4000);`);
  else await post('run', { op: 'answer', id, need: run.need.id, do: 'approve', sign: run.need.sign });
  run = await until(() => { const r = record(id); return r.state === 'done' && r.put && r; }, 'it ends and its chats are put away', 90);
  assert.equal(git(REPO, 'rev-list', '--count', 'HEAD'), '2', 'one commit');
  assert.equal(git(REPO, 'status', '--porcelain'), '');
  assert.equal(git(REMOTE, 'rev-parse', 'main'), first, 'nothing was pushed');
  const left = await until(async () => { const l = (await get('/live/state')).agents.map((a: any) => a.title); return l.length === 1 && l; }, 'only the chat beside is left');
  assert.deepEqual(left, ['Beside']);
  console.log(`APPROVED, ONE COMMIT ${run.commit}, NOT PUSHED, CHATS AWAY: ok`);
  // The chat beside said one word while the run changed the folder: its card says whose change that may be. A turn never seen at work ends a minute on.
  const card = await until(async () => { await get('/live/state'); return (await get(`/live/chat?id=${beside}`)).entries.find((e: any) => e.item.type === 'turn_changes')?.item; }, 'the card of the chat beside');
  assert.equal(card.shared, true, 'Changed in this folder, not this turn');
  console.log('CHAT BESIDE, "THIS FOLDER": ok');
  await page('steps-done', openRun);
  await page('steps-done-360', openRun, 360);
} catch (e) {
  console.error('prompts', existsSync(flag('prompts.log')) ? readFileSync(flag('prompts.log'), 'utf8') : '-', '\nruns', existsSync(join(DATA, 'flows/runs')) ? readdirSync(join(DATA, 'flows/runs')).map((f) => readFileSync(join(DATA, 'flows/runs', f), 'utf8').slice(0, 3000)).join('\n') : '-', '\ndesk', existsSync(join(DIR, 'desk.log')) ? readFileSync(join(DIR, 'desk.log'), 'utf8').slice(-3000) : '');
  process.exitCode = 1;
  console.error(e);
} finally {
  desk?.kill(); rmSync(flag('hold'), { force: true });
  try { paseo(['daemon', 'stop', '--home', HOME]); } catch { /* it did not run */ }
  await nap(1000); rmSync(DIR, { recursive: true, force: true });
}
process.exit();
