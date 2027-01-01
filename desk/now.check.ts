// node --test desk/now.check.ts: the page of a project goes to the brain when it changed, not more often than it may, and again until it is saved. The brain here is a toy.
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { brainAnswers, brainName, nowPages, toBrain, type Machine } from './now.ts';

const top = mkdtempSync(join(tmpdir(), 'now-check-')); after(() => rmSync(top, { recursive: true, force: true }));
const part = (project: string, what = '') => ({ project, working: [], waits: [], done: [], ended: what ? [{ at: 1, id: what, what }] : [], incidents: [] });
function desk() {
  const s = { machines: [{ host: '', label: 'MacBook', parts: [part('/a/Shop', 'one'), part('/a/quiet'), part('/tmp/else', 'x')] }, { host: 'm', label: 'mini', parts: [part('/b/shop', 'two')] }] as Machine[], wrote: [] as [string, string][], fail: null as Error | null, saved: {} as any, asked: 0 };
  const make = () => nowPages({ machines: async () => { s.asked++; return s.machines; }, homeOf: (_h, p) => (p.startsWith('/tmp') ? null : { name: brainName(p), local: '' }), write: async (n, b) => { if (s.fail) throw s.fail; s.wrote.push([n, b]); }, load: async () => structuredClone(s.saved), save: async (x) => { s.saved = structuredClone(x); }, every: 100, again: 20 });
  return Object.assign(s, { look: make(), anew: make });
}
const quiet = async (f: () => Promise<void>) => { const e = console.error; console.error = () => {}; try { await f(); } finally { console.error = e; } };

test('one page from both machines, for the owner\'s projects alone; again only when it changed, and not too soon', async () => {
  const s = desk(); await s.look(1000); assert.deepEqual(s.wrote.map((w) => w[0]), ['shop']); assert.match(s.wrote[0]![1], /engines of MacBook and mini saw/); assert.match(s.wrote[0]![1], /one · MacBook · one\n- .* two · mini · two/);
  await s.look(1200); assert.equal(s.wrote.length, 1, 'nothing changed'); s.machines[1]!.parts = [part('/b/shop', 'three')]; await s.look(1300); assert.equal(s.wrote.length, 2);
  s.machines[1]!.parts = [part('/b/shop', 'four')]; await s.look(1350); assert.equal(s.wrote.length, 2, 'too soon'); await s.anew()(1360); assert.equal(s.wrote.length, 2, 'also after a new start'); await s.look(1400); assert.match(s.wrote[2]![1], /four/);
});
test('the brain is away: it is tried again until it is saved, with what is true then', async () => {
  const s = desk(); s.fail = new Error('away'); await quiet(async () => { await s.look(1000); }); assert.deepEqual(s.saved, {}); await s.look(1010); assert.equal(s.asked, 1, 'not at once');
  s.fail = null; s.machines[0]!.parts = [part('/a/Shop', 'later')]; await s.look(1020); assert.equal(s.wrote.length, 1); assert.match(s.wrote[0]![1], /later/);
});
test('a machine that does not answer: what it said last stays, and the page says so', async () => {
  const s = desk(); await s.look(1000); s.machines[1]!.parts = null; await s.look(1200); assert.match(s.wrote[1]![1], /two · mini/); assert.match(s.wrote[1]![1], /Does not answer, so this is what it said last: mini\./);
});
test('without the program for the brain nothing is tried again', async () => {
  const s = desk(); s.fail = Object.assign(new Error('x'), { code: 'ENOENT' }); await s.look(1000); await s.look(9000); assert.equal(s.asked, 1);
  await assert.rejects(toBrain(join(top, 'not-there'))('p', 'x'), { code: 'ENOENT' });
});
test('ref gets the page by stdin; it is ended when it takes too long, and its complaint is told without a key', async () => {
  const ref = join(top, 'ref'), out = join(top, 'out'), make = (s: string) => { writeFileSync(ref, '#!/bin/sh\n' + s); chmodSync(ref, 0o755); };
  make(`printf '%s|' "$@" > '${out}'; cat >> '${out}'`); await toBrain(ref)('shop', 'the page'); assert.match(readFileSync(out, 'utf8'), /^brain\|note\|--project\|shop\|--slug\|now\|.*\|the page$/);
  make(`echo "no: token=${'a'.repeat(20)}" >&2; exit 3`); await assert.rejects(toBrain(ref)('shop', 'x'), (e: Error) => /did not take the page of shop: no: token=/.test(e.message) && !e.message.includes('aaaa'));
  make('exec sleep 20'); const from = Date.now(); await assert.rejects(toBrain(ref, 200)('shop', 'x'), /took too long/); assert.ok(Date.now() - from < 5000);
  assert.equal(await brainAnswers(ref, 200), false);
  make('exit 0'); assert.equal(await brainAnswers(ref), true);
  make('echo "the brain could not be reached for POST /x" >&2; exit 1'); assert.equal(await brainAnswers(ref), false);
  make('echo "sign in first" >&2; exit 1'); assert.equal(await brainAnswers(ref), true); assert.equal(await brainAnswers(join(top, 'not-there')), true); assert.equal(await brainAnswers(''), true);
});
