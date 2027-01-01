// node --test desk/may.check.ts: who may do what, and the log of what was done.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { eventLog, loud } from './events.ts';
import { grantsBy, may, system, THE_BAKER, THE_OWNER } from './may.ts';

test('the owner may, an agent may not touch the apps, an app may only what it was granted, and anybody else nothing', () => {
  const app = { kind: 'app', id: 'a.b' } as const;
  for (const w of [THE_OWNER, system('trigger')]) assert.ok(may(w, 'send', 'x') && may(w, 'apps.install', 'a.b'));
  assert.ok(may(THE_BAKER, 'job.set')); assert.ok(!may(THE_BAKER, 'apps.install', 'a.b')); assert.ok(!may({ kind: 'agent', id: 'chat' }, 'apps.grant', 'a.b'));
  assert.ok(!may(app, 'store', ''), 'no book of apps yet: no'); grantsBy((id, action) => id === 'a.b' && action === 'store');
  assert.ok(may(app, 'store')); assert.ok(!may(app, 'read', 'agents')); assert.ok(!may({ kind: 'app', id: 'c.d' }, 'store'));
  assert.ok(!may({ kind: 'root' as any, id: '' }, 'send')); assert.ok(!may(undefined as any, 'send'));
});
test('the log only grows, a file of this user alone, with no secret in it and one line for each event', () => {
  const dir = mkdtempSync(join(tmpdir(), 'events-'));
  try {
    let at = new Date('2026-12-31T23:59:59Z'); const log = eventLog(dir, () => at), key = 'ghp_' + 'a1B2'.repeat(10);
    log(THE_OWNER, 'send', 'chat-1', true); log({ kind: 'app', id: 'a.b' }, 'call', `x\n{"forged":1} ${key}`, false, `Bearer ${key} was refused`);
    const f = join(dir, 'events', '2026-12.jsonl'), first = readFileSync(f, 'utf8'); assert.equal(statSync(f).mode & 0o777, 0o600);
    const l = first.trim().split('\n').map((x) => JSON.parse(x)); assert.equal(l.length, 2); assert.deepEqual(l[0], { v: 1, at: at.toISOString(), org: 'local', actor: THE_OWNER, action: 'send', resource: 'chat-1', ok: true });
    assert.ok(!first.includes(key)); assert.equal(l[1].ok, false); assert.match(l[1].why, /REDACTED/);
    eventLog(dir, () => at)(THE_OWNER, 'stop', 'chat-1', true); assert.ok(readFileSync(f, 'utf8').startsWith(first), 'a new start adds to it');
    at = new Date('2027-01-01T00:00:00Z'); log(THE_OWNER, 'stop', 'chat-1', true); assert.deepEqual(readdirSync(join(dir, 'events')).sort(), ['2026-12.jsonl', '2027-01.jsonl']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('what only looks, and every key of a terminal, is not written down', () => {
  assert.ok(!loud('git', 'status') && !loud('term', 'in') && !loud('desk', undefined) && !loud('fence', 'get')); assert.ok(loud('git', 'push') && loud('term', 'open') && loud('send', undefined) && loud('fence', 'set'));
});
