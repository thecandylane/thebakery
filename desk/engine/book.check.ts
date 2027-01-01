// node --test desk/engine/book.check.ts: the book keeps what the engine saw, and never what may be a key.
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { bindBook, engineSeen, facts, hasBegun, wrote } from './server/book.ts';

const top = mkdtempSync(join(tmpdir(), 'book-check-')); after(() => rmSync(top, { recursive: true, force: true }));
const fresh = () => { const home = mkdtempSync(join(top, 'h')); bindBook(home); return { home, file: join(home, 'bakery-fence', 'book.jsonl'), old: join(home, 'bakery-fence', 'book.old.jsonl') }; };

test('one line a fact, for the owner alone; what is known of a chat is filled in, also after a new start', () => {
  const s = fresh(); wrote('began', { id: 'a', title: 'Kid', project: '/shop', lead: 'l' }, 5); wrote('cleaned', { id: 'a', programs: 2, why: undefined }, 6);
  assert.equal(statSync(s.file).mode & 0o777, 0o600); assert.equal(readFileSync(s.file, 'utf8').trim().split('\n').length, 2);
  assert.deepEqual(facts()[1], { at: 6, k: 'cleaned', title: 'Kid', project: '/shop', id: 'a', programs: 2 }); assert.ok(facts()[0]!.machine);
  bindBook(s.home); assert.ok(hasBegun('a')); assert.ok(!hasBegun('b')); wrote('archived', { id: 'a' }, 7); assert.equal(facts()[2]!.project, '/shop');
});
test('a line that may hold a key is left out whole, also when the key lies past the cut; a long one is cut', () => {
  const s = fresh(), key = 'ghp_' + 'a'.repeat(36);
  wrote('done', { id: 'a', said: 'Token is ' + key, title: 'Use ' + key, branch: 'work' }); wrote('done', { id: 'b', said: 'x'.repeat(180) + ' ' + key }); wrote('done', { id: 'c', said: 'y'.repeat(500) });
  const all = facts(); assert.ok(!readFileSync(s.file, 'utf8').includes('ghp_')); assert.deepEqual(all.map((f) => f.said?.length), [undefined, undefined, 200]); assert.equal(all[0]!.title, undefined); assert.equal(all[0]!.branch, 'work');
});
test('over its size it becomes the older one, and only one older is kept', () => {
  const s = fresh(), line = '\n' + JSON.stringify({ at: 1, k: 'turn', said: 'z'.repeat(1000) }); wrote('turn', { id: 'first' });
  for (const id of ['second', 'third']) { appendFileSync(s.file, line.repeat(2200)); wrote('turn', { id }); }
  const seen = facts().map((f) => f.id).filter(Boolean); bindBook(s.home);
  assert.ok(existsSync(s.old)); assert.ok(statSync(s.file).size < 1000); const ids = facts().map((f) => f.id).filter(Boolean); assert.deepEqual(ids, ['second', 'third']); assert.deepEqual(seen, ids);
});
test('a line that was cut short costs itself alone, and a book that cannot be written stops nobody', () => {
  const s = fresh(); wrote('turn', { id: 'a' }); appendFileSync(s.file, '\n{"at":1,"k":"tu'); wrote('turn', { id: 'b' }); bindBook(s.home); assert.deepEqual(facts().map((f) => f.id), ['a', 'b']);
  bindBook('/dev/null'); const say = console.error; let said = 0; console.error = () => { said++; }; try { wrote('turn', { id: 'a' }); } finally { console.error = say; } assert.equal(said, 1);
});
test('an engine is written once, however often this plugin is loaded', () => {
  const s = fresh(); engineSeen(0); engineSeen(12); engineSeen(12); bindBook(s.home); engineSeen(12); engineSeen(13); assert.deepEqual(facts().map((f) => f.pid), [12, 13]);
});
