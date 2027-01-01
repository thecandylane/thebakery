// Amphetamine beside the owner's own use. The stand-in writes down every ask. Never the real app.
// Called by desk/checks.sh as desk/*.check.ts. link.check.ts only checks awakeOf's parse.
// Reads the stand-in log and its state file. Writes only under a temp DESK_FILES.
// Job: /tmp/build/power.md second part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'bakery-awake-'));
const log = join(dir, 'osa.log');
const state = join(dir, 'state.json');
const stub = join(dir, 'osa.mjs');
writeFileSync(state, JSON.stringify({ running: true, on: false, left: -3, display: true, saver: false, lid: false, triggers: false, drive: false }));
writeFileSync(stub, `#!/usr/bin/env node
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
const log = process.env.AWAKE_LOG, state = process.env.AWAKE_STATE;
const args = process.argv.slice(2).filter((a) => a !== '-e').join('\\n');
appendFileSync(log, args + '\\n---\\n');
const s = JSON.parse(readFileSync(state, 'utf8'));
if (/is not running/.test(args) && !s.running) { appendFileSync(log, 'ACT none\\n'); console.log('false, -3, false, false, false, false, false'); process.exit(0); }
if (/tell application/.test(args)) appendFileSync(log, 'ACT tell\\n');
if (/start new session/.test(args)) {
  const d = Number(/duration:(\\d+)/.exec(args)?.[1] ?? 0);
  s.on = true; s.left = d ? d * 60 : 0; writeFileSync(state, JSON.stringify(s)); process.exit(0);
}
if (/end session/.test(args)) { s.on = false; s.left = -3; writeFileSync(state, JSON.stringify(s)); process.exit(0); }
if (/allow display sleep|prevent display sleep/.test(args)) { s.display = /allow display sleep/.test(args); writeFileSync(state, JSON.stringify(s)); process.exit(0); }
if (/session is active/.test(args)) {
  console.log([s.on, s.on ? s.left : -3, s.display, s.saver, s.lid, s.triggers, s.drive].join(', '));
  process.exit(0);
}
console.log('');
`);
chmodSync(stub, 0o755);
process.env.DESK_TEST = '1';
process.env.DESK_FILES = dir;
process.env.AWAKE_OSA = stub;
process.env.AWAKE_LOG = log;
process.env.AWAKE_STATE = state;
process.env.AWAKE_LID = 'open';
process.env.AWAKE_BATT = '1';

const awake = await import('./awake.ts');
const asked = () => { try { return readFileSync(log, 'utf8'); } catch { return ''; } };
const put = (o: object) => writeFileSync(state, JSON.stringify({ running: true, on: false, left: -3, display: true, saver: false, lid: false, triggers: false, drive: false, ...o }));

test('a new session leaves display sleep to Amphetamine', async () => {
  put({ on: false });
  await awake.setAwake({ on: true, minutes: 0 });
  assert.equal(/displaySleepAllowed/.test(asked()), false);
  assert.match(asked(), /start new session with options \{duration:0, interval:0\}/);
  const a = await awake.awakeNow();
  assert.equal(a.mine, true);
  assert.ok(a.since && /^\d\d:\d\d$/.test(a.since));
});

test('until agents finish starts none when a session is already on', async () => {
  put({ on: true, left: 0 });
  const n = asked().length;
  assert.equal(await awake.setAwake({ on: true, until: 'agents', minutes: 0 }), 'Awake');
  assert.equal(/start new session/.test(asked().slice(n)), false);
});

test('Bakery ends only its own session, and a changed session is not its own', async () => {
  put({ on: false });
  await awake.setAwake({ on: true, minutes: 0 });
  put({ on: true, left: 120 });
  const a = await awake.awakeNow();
  assert.equal(a.mine, false);
  await assert.rejects(() => awake.setAwake({ on: false }), /Ask first/);
  assert.equal(JSON.parse(readFileSync(state, 'utf8')).on, true);
  await awake.setAwake({ on: false, sure: true });
  assert.equal(JSON.parse(readFileSync(state, 'utf8')).on, false);
});

test('lid shut on battery with sleep allowed asks Amphetamine nothing', async () => {
  put({ on: true, left: 0, lid: false });
  await awake.awakeNow();
  process.env.AWAKE_LID = 'shut';
  const n = asked().length;
  await awake.awakeNow();
  assert.equal(await awake.setAwake({ on: false, sure: true }), 'Lid shut');
  assert.equal(asked().length, n);
  process.env.AWAKE_LID = 'open';
});

test('looking never starts Amphetamine', async () => {
  put({ running: false, on: false });
  await new Promise((r) => setTimeout(r, 2600));
  const n = asked().length;
  const a = await awake.awakeNow();
  assert.equal(a.on, false);
  assert.equal(/ACT tell/.test(asked().slice(n)), false);
  assert.match(asked().slice(n), /ACT none/);
});
