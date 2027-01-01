// Fan hold: who has the fans, a DarkWake with the lid shut says nothing to the helper, and the saved rule comes back.
// Called by desk/checks.sh as desk/*.check.ts. link.check.ts only checks ruleOf, speedOf and tempsOf.
// Reads the stand-in helper log (one command per line, END when stdin closes). Writes only under a temp DESK_FILES.
// Job: /tmp/build/power.md. The helper is a stand-in. Never the real one, never a real fan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { holderOf, lidOf } from './fan-hold.ts';

test('who has the fans: lid, power, the other app, and the rule', () => {
  assert.equal(lidOf('"AppleClamshellState" = Yes'), 'shut');
  assert.equal(lidOf('"AppleClamshellState" = No'), 'open');
  assert.equal(lidOf('no lid here'), 'unknown');
  assert.equal(holderOf({ lid: 'open', battery: true, other: false, held: true }), 'bakery');
  assert.equal(holderOf({ lid: 'shut', battery: true, other: false, held: true }), 'macos');
  assert.equal(holderOf({ lid: 'shut', battery: false, other: false, held: true }), 'bakery');
  assert.equal(holderOf({ lid: 'unknown', battery: true, other: false, held: true }), 'macos');
  assert.equal(holderOf({ lid: 'unknown', battery: false, other: false, held: true }), 'bakery');
  assert.equal(holderOf({ lid: 'open', battery: true, other: true, held: true }), 'other');
  assert.equal(holderOf({ lid: 'open', battery: false, other: false, held: false }), 'bakery');
  assert.equal(holderOf({ lid: 'open', battery: true, other: false, held: false }), 'bakery');
});

const dir = mkdtempSync(join(tmpdir(), 'bakery-fans-'));
const log = join(dir, 'helper.log');
const helper = join(dir, 'helper.mjs');
writeFileSync(helper, `import { appendFileSync } from 'node:fs';
const log = process.env.FAN_LOG;
process.stdin.setEncoding('utf8');
let buf = '';
process.stdin.on('data', (c) => { buf += c; let i; while ((i = buf.indexOf('\\n')) >= 0) { appendFileSync(log, buf.slice(0, i) + '\\n'); buf = buf.slice(i + 1); } });
process.stdin.on('end', () => appendFileSync(log, 'END\\n'));
`);
process.env.DESK_TEST = '1';
process.env.DESK_FILES = dir;
process.env.FAN_HELPER = helper;
process.env.FAN_LOG = log;
process.env.FAN_LID = 'open';
process.env.FAN_BATT = '1';
process.env.FAN_OTHER = '0';

const fans = await import('./fans.ts');
const lines = () => { try { return readFileSync(log, 'utf8'); } catch { return ''; } };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
// The helper is a process of its own: on a busy Mac it writes late. What must come is waited for; a nap stands only where nothing may come.
const heard = async (from: number, ...all: RegExp[]) => { for (const end = Date.now() + 8000; Date.now() < end && !all.every((r) => r.test(lines().slice(from)));) await nap(20); };

test('a DarkWake with the lid shut says nothing to the helper, and the rule returns', async () => {
  await fans.setFan({ fan: 'all', mode: 'max' });
  await heard(0, /0 5000/, /1 5000/);
  assert.match(lines(), /0 5000/, 'held while the lid is open');
  process.env.FAN_LID = 'shut';
  await fans.pulse();
  await heard(0, /0 auto/, /END/);
  const after = lines();
  assert.match(after, /0 auto/);
  assert.match(after, /END/);
  const n = after.length;
  await fans.pulse();   // DarkWake: lid still shut, on battery
  await nap(40);
  assert.equal(lines().length, n, 'nothing more is said to the helper');
  assert.equal(await fans.holderNow(), 'macos');
  process.env.FAN_LID = 'open';
  await fans.pulse();
  await heard(n, /0 5000/, /1 5000/);
  assert.match(lines().slice(n), /0 5000/, 'the saved rule comes back when the lid opens');
  assert.equal((await fans.fansNow())!.list[0]!.rule.mode, 'max');
});

test('Macs Fan Control takes the fans, and the rule returns when it is gone', async () => {
  const n = lines().length;
  process.env.FAN_OTHER = '1';
  await fans.pulse();
  await heard(n, /END/);
  assert.match(lines().slice(n), /END/);
  assert.equal(await fans.holderNow(), 'other');
  const m = lines().length;
  await fans.pulse();
  await nap(40);
  assert.equal(lines().length, m, 'Bakery says nothing while the other app runs');
  process.env.FAN_OTHER = '0';
  await fans.pulse();
  await heard(m, /0 5000/, /1 5000/);
  assert.match(lines().slice(m), /0 5000/);
  await fans.setFan({ fan: 'all', mode: 'auto' });
  await heard(m, /END/);
});

test('one fan put back to Auto is told auto, and the other stays held', async () => {
  const was = lines().length;
  await fans.setFan({ fan: 'all', mode: 'max' });
  await heard(was, /0 5000/, /1 5000/);
  const n = lines().length;
  await fans.setFan({ fan: 0, mode: 'auto' });
  await heard(n, /^0 auto$/m, /1 5000/);
  const bit = lines().slice(n);
  assert.match(bit, /^0 auto$/m, 'the fan set to Auto is freed');
  assert.match(bit, /1 5000/, 'the other fan stays held');
  await fans.setFan({ fan: 'all', mode: 'auto' });
  await heard(n, /END/);
});

test('All auto frees a fan even when Bakery holds none, and not beside Macs Fan Control', async () => {
  const was = lines().length;
  await fans.setFan({ fan: 'all', mode: 'auto' });
  await heard(was, /0 auto/, /1 auto/, /END/);
  const n = lines().length;
  await fans.setFan({ fan: 'all', mode: 'auto' });
  await heard(n, /0 auto/, /1 auto/, /END/);
  assert.match(lines().slice(n), /0 auto/);
  assert.match(lines().slice(n), /1 auto/);
  process.env.FAN_OTHER = '1';
  const m = lines().length;
  await fans.setFan({ fan: 'all', mode: 'auto' });
  await nap(40);
  assert.equal(lines().length, m, 'Macs Fan Control is left alone');
  process.env.FAN_OTHER = '0';
});

test('the cores, not the hottest spot of the chip', () => {
  const spots = { Tp00: 78, Tp01: 87, Tp02: 92, Tp05: 90, Tp06: 95, Tp09: 84, Tp0D: 90, Tp0H: 90, Tp0L: 87, Tp0P: 89, Tp0T: 84, Tp0X: 92, Tp0b: 93, Tp0c: 100, Te02: 92, Tg04: 69, Tg05: 78, Tg0D: 77, Tg0L: 75, Tg0T: 75, Tm00: 71, Tm02: 69, Tm09: 65 };   // an M1 Max at work
  assert.deepEqual(fans.tempsOf(spots, 'Apple M1 Max'), [['CPU', 89], ['GPU', 76], ['Memory', 69]]);
  assert.deepEqual(fans.tempsOf(spots, 'Apple M99')[0], ['CPU', 100], 'a chip not listed shows its hottest');
});

test('Sensor follows the heat calmly, and gets there', () => {
  const f = { rpm: 0, min: 1500, max: 5300, target: 0, mode: 1 }, rule = { mode: 'sensor' as const, sensor: 'CPU', from: 45, to: 80 };
  let warm: number | undefined, told = 0; const said: number[] = [];
  const hear = (t: number) => { warm = fans.ease(warm, t); const v = fans.stepOf(told, Math.round(fans.speedOf(rule, f, [['CPU', warm]])), f); if (v !== told) said.push(told = v); };
  for (let i = 0; i < 60; i++) hear(i % 2 ? 58 : 66);   // jumps by 8 degrees every second
  assert.ok(said.length <= 3, `said ${said.join(' ')}`);
  for (let i = 0; i < 60; i++) hear(90);
  assert.equal(told, 5300, 'full speed when it stays hot');
  for (let i = 0; i < 90; i++) hear(40);
  assert.equal(told, 1500, 'and least when it is cool again');
});
