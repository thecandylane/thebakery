// What acts by itself (a clock, a ticket, an agent that is done, a run that goes on, an ended run's chats) does nothing
// under a test that did not name its own data and engine, as desk/never-stop.check.ts holds for never-stop.
// node --test desk/flows-own.check.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const at = (f: string) => JSON.stringify(join(import.meta.dirname, f));
const run = (id: string, state: string, more: object = {}) => ({ id, title: id, text: id, project: 'p', space: 'p-main', host: '', root: '/nowhere', main: '/nowhere', who: {}, state, round: 1, at: 1, parts: [], agents: { build: { id: `chat-${id}`, n: 1 } }, ...more });
const TRIGGERS = JSON.stringify([
  { id: 'c', on: 'clock', project: 'p', space: 'p-main', text: 'x', build: 'claude', review: 'claude', days: 'all', time: '00:00', seen: 0 },
  { id: 't', on: 'ticket', project: 'p', space: 'p-main', text: '', build: 'claude', review: 'claude', seen: 0 },
  { id: 'a', on: 'agent', project: 'p', space: 'p-main', text: '', build: '', review: 'claude', seen: 0 },
]);

// A program of its own with a home of its own: the "real" data folder and the "real" engine are stand-ins that show any touch.
async function alone(marks: Record<string, string>, own: boolean) {
  const home = mkdtempSync(join(tmpdir(), 'own-')), data = own ? join(home, 'files') : join(home, 'Library/Application Support/Bakery Desk/server');
  const bin = join(home, 'paseo'), asked = join(home, 'asked'), out = join(home, 'out.json'), ended = join(data, 'flows/runs/over.json');
  let dialled = 0;
  const engine = createServer((s) => { dialled++; s.destroy(); });
  await new Promise<void>((r) => engine.listen(0, '127.0.0.1', r));
  mkdirSync(join(data, 'flows/runs'), { recursive: true });
  writeFileSync(join(data, 'triggers.json'), TRIGGERS);
  writeFileSync(join(data, 'flows/runs/go.json'), JSON.stringify(run('go', 'running')));
  writeFileSync(ended, JSON.stringify(run('over', 'done', { from: { agent: 'mine', words: '' } })));
  writeFileSync(bin, `#!/bin/sh\necho "$@" >> '${asked}'\n`); chmodSync(bin, 0o700);
  const program = `import { writeFileSync } from 'node:fs';
const s = await import(${at('server.ts')}), f = await import(${at('flows.ts')});
await s.auto.ready; await s.auto.tick(); const ticket = await s.auto.ticket('p', 'x').catch((e) => e.message); f.wakeFlows();
const engines = process.getActiveResourcesInfo().filter((k) => /ProcessWrap/.test(k)).length;
await f.tidy();
await new Promise((r) => setTimeout(r, 1500));
writeFileSync(${JSON.stringify(out)}, JSON.stringify({ ticket, engines, chats: [...f.runChats()].sort() }));
process.exit(0);`;
  const env = { PATH: '/usr/bin:/bin', HOME: home, PASEO_BIN: bin, PASEO_WS: String((engine.address() as AddressInfo).port), ...(own ? { DESK_FILES: data, PASEO_HOME: join(home, 'engine') } : {}), ...marks };
  await new Promise<void>((done, fail) => execFile(process.execPath, ['--input-type=module', '-e', program], { env, timeout: 60000 }, (e, _o, err) => (e ? fail(new Error(err)) : done())));
  const r = { ...JSON.parse(readFileSync(out, 'utf8')), dialled, asked: existsSync(asked), triggers: readFileSync(join(data, 'triggers.json'), 'utf8'), put: !!JSON.parse(readFileSync(ended, 'utf8')).put };
  engine.close(); rmSync(home, { recursive: true, force: true });
  return r;
}

test('under a test without its own data and engine nothing fires, goes on or is archived', async () => {
  for (const marks of [{ DESK_TEST: '1' }, { NODE_TEST_CONTEXT: 'child' }] as Record<string, string>[]) {
    const x = await alone(marks, false);
    assert.equal(x.triggers, TRIGGERS, 'no trigger was looked at');
    assert.equal(x.ticket, '', 'a ticket starts no workflow');
    assert.equal(x.engines, 0, 'no run goes on');
    assert.equal(x.put, false, 'no chat was archived');
    assert.deepEqual([x.dialled, x.asked], [0, false], 'the engine was not reached');
  }
});

test('with its own data and engine it does act, so the check above can fail', async () => {
  const x = await alone({ DESK_TEST: '1' }, true);
  assert.notEqual(x.triggers, TRIGGERS);
  assert.ok(x.dialled > 0, 'its own engine was asked');
});

test('retiring leaves alone every chat a run made or took up', async () => {
  const x = await alone({ DESK_TEST: '1' }, true);
  assert.deepEqual(x.chats.filter(Boolean), ['chat-go', 'chat-over', 'mine']);
});
