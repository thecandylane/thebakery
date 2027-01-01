// lockf -k /tmp/bk-heavy.lock nice -n 10 node desk/e2e/retire.e2e.ts
// Two connected throwaway engines and toy programs: finished builders go to the archive once their knowledge is kept, and stay when it is not.
// SHOT=<folder>: the sidebar before and after, in a real browser (browser.mjs).
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { list } from '../../client/agent-list.ts';
import type { State } from '../../client/types.ts';

const port = 48871, base = 'http://127.0.0.1:' + port;
for (const p of [port, 48872, 48873]) {
  if (await fetch('http://127.0.0.1:' + p).then(() => true, e => e.cause?.code !== 'ECONNREFUSED')) throw new Error('Port in use ' + p);
}
const root = realpathSync(mkdtempSync(join(tmpdir(), 'retire-'))), data = join(root, 'desk');
process.env.REAL_HOME = process.env.HOME;
const env = (h: string) => ({ ...(process.env.PASEO_AGENT_ID ? { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID } : {}), PATH: process.env.PATH, HOME: root, PASEO_HOME: join(root, h), GIT_CONFIG_NOSYSTEM: '1', TMPDIR: tmpdir() });
const nap = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string) {
  for (let i = 0; i < 300; i++) { const v = await f(); if (v) return v; await nap(300); }
  throw new Error('Timed out waiting for ' + what);
}
const cli = (h: string, ...args: string[]) => execFileSync('paseo', args, { cwd: root, env: env(h), timeout: 100000, encoding: 'utf8' });
const engine = (h: string, action: 'start' | 'stop') => cli(h, 'daemon', action, '--home', join(root, h), ...(action === 'start' ? ['--timeout', '90'] : []));
let desk: ReturnType<typeof spawn> | undefined;
try {
  mkdirSync(data);
  const toy = join(root, 'toy.mjs');
  // Its first words name its part. What it does with the desk's message depends on the part.
  writeFileSync(toy, `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
const parts = new Map(), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
createInterface({ input: process.stdin }).on('line', l => { const m = JSON.parse(l), sessionId = m.params?.sessionId;
  const update = (u) => send({ method: 'session/update', params: { sessionId, update: u } });
  const say = (text) => update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } });
  const remember = () => update({ sessionUpdate: 'tool_call', toolCallId: randomUUID(), title: 'mcp__brain__remember', kind: 'other', status: 'completed' });
  if (m.method === 'session/prompt') {
    const text = m.params.prompt.map(p => p.text ?? '').join(''), part = parts.get(sessionId) ?? /part:(\\w+)/.exec(text)?.[1];
    parts.set(sessionId, part);
    if (text.startsWith('Save what a later')) {
      const mark = '----- bakery note -----';
      if (part === 'self') { remember(); say('Kept.'); }
      else if (part === 'relay') say(mark + '\\nthe mini runs the builders\\n' + mark);
      else if (part === 'secret') say(mark + '\\nthe key is sk-' + 'a'.repeat(30) + '\\n' + mark);
      else say('I saved it.');
    } else if (text.startsWith('Save this note')) { remember(); say('Kept for it.'); }
    else { if (part === 'earlier' || part === 'pane') remember(); say('Done.'); }
  }
  if (m.id != null) send({ id: m.id, result: m.method === 'initialize' ? { protocolVersion: 1, agentCapabilities: {} } : m.method === 'session/new' ? { sessionId: randomUUID() } : { stopReason: 'end_turn' } });
});`);
  for (const [i, h] of ['here', 'there'].entries()) {
    mkdirSync(join(root, h));
    writeFileSync(join(root, h, 'config.json'), JSON.stringify({ daemon: { listen: '127.0.0.1:' + (48872 + i), relay: { enabled: false } },
      agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, toy] } } } }));
    engine(h, 'start');
  }
  cli('here', 'host', 'add', 'tcp://127.0.0.1:48873', '--label', 'Mini');
  Object.assign(process.env, env('here'), { PASEO_WS: '48872', DESK_FILES: data });
  const { ask, hosts, addFolder } = await import('../paseo-link.ts');
  const far = await until(async () => (await hosts()).list.find(h => h.online)?.id, 'Mini');
  const hereDir = join(root, 'files', 'port'), farDir = join(root, 'files', 'mini');
  for (const cwd of [hereDir, farDir]) {
    mkdirSync(cwd, { recursive: true });
    for (const args of [['init', '-q'], ['commit', '--allow-empty', '-qm', 'First']]) execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { cwd, env: env('here') });
  }
  await addFolder(hereDir, '');
  await addFolder(farDir, far);
  const make = async (title: string, lead: string, host = '') => (await ask({ type: 'create_agent_request', labels: lead ? { 'paseo.parent-agent-id': lead } : {}, initialPrompt: 'Start. part:' + title, config: { provider: 'toy', cwd: host ? farDir : hereDir, title } }, 30000, host)).agentId as string;
  const lead = await make('lead', ''), own = await make('earlier-own', '');
  const kid = { self: await make('self', lead), relay: await make('relay', lead, far), earlier: await make('earlier', lead), mute: await make('mute', lead), secret: await make('secret', lead), pane: await make('pane', lead, far) };
  await nap(1500); await ask({ type: 'clear_agent_attention', agentId: lead }, 15000);   // the owner has looked at the lead
  const start = () => { desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...env('here'), DESK_TEST: '1', DESK_RETIRE_MS: '3000', PORT: String(port), PASEO_WS: '48872', DESK_FILES: data } }); };
  // The pictures: a page of its own reads the desk, so no chat counts as open for it.
  const steps = join(root, 'shot.mjs');
  writeFileSync(steps, `export default async ({ go, js, shot, click, nap, send }) => {
    if (process.env.NARROW) await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
    await go('${base}/'); await nap(2500);
    await js("Object.assign(document.documentElement.dataset, { text: '" + (process.env.NARROW ? 'pixel' : 'plain') + "', win: 'glass' })");   // the narrow one in pixel letters
    for (let i = 0; i < 2; i++) await js("document.querySelectorAll('button[data-k^=fd-][aria-expanded=false]').forEach((b) => b.click())");
    if (process.env.OPEN) await click('#tray');
    await nap(700); await shot(process.env.NAME);
  };`);
  const picture = async (name: string, open = '', narrow = '') => { if (process.env.SHOT) await promisify(execFile)(process.execPath, [join(import.meta.dirname, 'browser.mjs'), steps, process.env.SHOT], { env: { ...process.env, HOME: process.env.REAL_HOME, NAME: name, OPEN: open, NARROW: narrow } }); };
  const set = (when: string) => fetch(base + '/live/retire', { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify({ when }) }).then(r => assert.equal(r.status, 200));
  if (process.env.SHOT) writeFileSync(join(data, 'retire.json'), JSON.stringify({ when: 'off' }));
  start();
  await until(async () => fetch(base).then(r => r.ok, () => false), 'desk');
  const state = async () => (await fetch(base + '/live/state', { headers: { 'x-open': kid.pane } })).json();   // one chat stands in a pane
  const live = await until(async () => { const s = await state(); return Object.values(kid).every(id => s.agents?.some((a: any) => a.id === id)) && s; }, 'the chats');
  if (process.env.SHOT) { await nap(4000); await picture('retire-before'); await set('2h'); }
  else assert.equal(live.retire, '2h');

  // The far machine's card shows the lead's line.
  const threads = live.agents.map((a: any) => ({ id: a.id, title: a.title, project: a.project, lead: a.lead, status: 'idle', machine: a.machine, runtime: a.runtime }));
  const miniId = threads.find((t: any) => t.id === kid.pane)!.machine;
  const cards = list({ machines: live.machines, projects: live.projects, sidebar: live.sidebar, threads, scope: {}, approvals: [] } as unknown as State, { by: 'machine', flipped: new Set(['away:' + miniId + ':' + lead]), now: Date.now() });
  const mini = cards.find(p => p.machine && p.machine.id === miniId)!;
  assert.match(mini.away![0]!.label, /lead/);
  assert.ok(mini.away![0]!.rows.some(r => 'id' in r && r.id === kid.pane), 'open, the far card shows the builder');

  const at = (s: any, id: string) => s.agents.find((a: any) => a.id === id);
  const done = await until(async () => { const s = await state(); return !at(s, kid.self) && !at(s, kid.relay) && !at(s, kid.earlier) && at(s, kid.mute)?.notSaved && at(s, kid.secret)?.notSaved && s; }, 'three to go and two to say Not saved');
  console.log('gone: saved by itself, saved by its lead, saved earlier. Not saved: no note, a secret in the note');
  assert.ok(at(done, lead), 'the lead has chats under it');
  assert.ok(at(done, own), 'the owner started it');
  assert.ok(at(done, kid.pane), 'it stands in a pane');
  assert.equal(at(done, lead).attention, undefined, 'the turn the desk asked for leaves no mark');
  const said = async (id: string, host = '') => { const r = await ask({ type: 'fetch_agent_timeline_request', agentId: id, direction: 'tail', limit: 100, projection: 'projected' }, 15000, host); return r.entries.map((e: any) => String(e.item.text ?? '')).join('\n'); };
  assert.match(await said(lead), /the mini runs the builders/);
  assert.doesNotMatch(await said(lead), /sk-a{30}/);
  assert.doesNotMatch(await said(kid.pane, far), /Save what a later/);
  assert.deepEqual(Object.values(JSON.parse(readFileSync(join(data, 'retire-book.json'), 'utf8'))).map((r: any) => r.phase), ['fail', 'fail']);
  assert.ok(existsSync(farDir) && existsSync(hereDir), 'no folder is touched');

  await picture('retire-after'); await picture('retire-setting', '1'); await picture('retire-narrow', '1', '1');
  // The setting is kept, and a desk that starts again remembers what it did not save.
  await set('off');
  assert.equal((await state()).retire, 'off');
  desk!.kill(); await until(async () => fetch(base).then(() => false, () => true), 'the desk to stop'); start();
  const again = await until(async () => { const s = await state().catch(() => null); return s?.agents && at(s, kid.mute) && s; }, 'the desk again');
  assert.deepEqual([again.retire, at(again, kid.mute).notSaved], ['off', true]);
  console.log('RETIRE E2E OK');
} finally {
  desk?.kill();
  for (const h of ['here', 'there']) { try { engine(h, 'stop'); } catch { /* already down */ } }
  rmSync(root, { recursive: true, force: true });
}
