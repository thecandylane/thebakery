// node --test desk/app-files.check.ts: what an app reaches in a folder the owner picked (app-files.ts), from the book of apps on, with real files. between: a hand of ours that changes the folder at the worst moment, after the desk looked and before it opens.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesDoor, LIMITS, partsOf } from './app-files.ts';
import { appsIn } from './apps.ts';
import { THE_OWNER } from './may.ts';

const APP = join(import.meta.dirname, 'e2e/try-apps/files'), mac = { skip: process.platform !== 'darwin' && 'macOS alone has this wall' };
interface X { apps: Awaited<ReturnType<typeof appsIn>>; home: string; box: string; logged: any[][]; hand: { go?: () => void }; ask: { go?: (what: string, args: unknown) => Promise<any> }; f(b: object): Promise<any>; press(b: object): Promise<any> }
const setup = async (go: (x: X) => Promise<void>) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'af-'))), home = join(dir, 'home'), box = join(home, 'Pictures', 'box'), data = join(home, 'desk-data'), logged: any[][] = [], hand: X['hand'] = {}, ask: X['ask'] = {};
  mkdirSync(join(box, 'sub'), { recursive: true }); mkdirSync(data); writeFileSync(join(box, 'words.txt'), 'words'); writeFileSync(join(box, 'sub', 'deep.txt'), 'deep'); writeFileSync(join(home, 'Pictures', 'beside.txt'), 'BESIDE'); writeFileSync(join(box, '.env'), 'HIDDEN');
  const apps = await appsIn({ data, own: join(dir, 'own'), log: (...a) => { logged.push(a); }, read: {}, files: filesDoor({ home, shut: () => [data], between: () => hand.go?.() }), run: { call: async (app) => { ask.go = app.ask; return null; }, stop() {} } }), press = (b: object) => apps.press({ id: 'try.files', ...b }) as Promise<any>;
  const l = await press({ op: 'look', path: APP }); await press({ op: 'install', token: l.token, grants: l.rights.map((r: any) => r.right) });
  try { await go({ apps, home, box, logged, hand, ask, press, f: (args) => apps.call('try.files', 'bakery.files', { args }, THE_OWNER) }); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const R = (path?: string, more = {}) => ({ in: 'box', op: 'read', path, ...more }), W = (path: string, body: unknown = 'x', more = {}) => ({ in: 'box', op: 'write', path, body, ...more }), L = (path?: string) => ({ in: 'box', op: 'list', path });

test('what was picked is there, by its name in the manifest; to read and to write are two rights', mac, () => setup(async (x) => {
  await assert.rejects(x.f(R('words.txt')), /Nothing picked/); await x.press({ op: 'choose', name: 'box', path: x.box });
  assert.deepEqual((await x.f(L())).entries.map((e: any) => [e.name, e.kind]), [['sub', 'folder'], ['words.txt', 'file']], 'and what is hidden is not listed'); assert.equal((await x.f(R('sub/deep.txt'))).body, 'deep'); assert.equal((await x.f(R('words.txt', { from: 1, size: 2 }))).body, 'or'); assert.equal((await x.f(R('words.txt', { bytes: true }))).body, btoa('words'));
  const w = await x.f(W('new.txt', 'one')); await x.f(W('new.txt', ' two', { add: true })); assert.equal(readFileSync(join(x.box, 'new.txt'), 'utf8'), 'one two'); await x.f(W('new.txt', 'z')); assert.equal(readFileSync(join(x.box, 'new.txt'), 'utf8'), 'z'); assert.equal(statSync(join(x.box, 'new.txt')).mode & 0o777, 0o600); assert.equal(w.size, 3);
  await assert.rejects(x.f(W('new.txt', 'q', { was: 1 })), /changed since/); await assert.rejects(x.f(W('gone.txt', 'q', { was: 1 })), /not there/); assert.ok(!existsSync(join(x.box, 'gone.txt'))); assert.equal(readFileSync(join(x.box, 'new.txt'), 'utf8'), 'z');
  await x.press({ op: 'grant', right: 'write:box', on: false }); await assert.rejects(x.f(W('words.txt')), /Not granted: write box/); assert.equal((await x.f(R('words.txt'))).body, 'words'); await x.press({ op: 'grant', right: 'write:box', on: true }); await x.press({ op: 'grant', right: 'files:box', on: false }); await assert.rejects(x.f(R('words.txt')), /Not granted: files box/); await assert.rejects(x.f(L()), /Not granted/); await x.f(W('words.txt', 'only written'));
  await x.press({ op: 'grant', right: 'files:box', on: true }); await x.apps.call('try.files', 'read', {}, THE_OWNER); assert.equal((await x.ask.go!('files', R('words.txt'))).body, 'only written', 'its server part has the same door'); await assert.rejects(x.ask.go!('files', R('../beside.txt')), /Not a name/);
  assert.ok(!JSON.stringify(x.logged).includes('words.txt') && x.logged.some(([, what, on, ok]) => what === 'files' && on === 'box' && !ok), 'the log has the right and never the file');
}));
test('one file: that and nothing beside it, and it may be saved anew', mac, () => setup(async (x) => {
  const at = join(x.box, 'words.txt'), one = (more = {}) => x.f({ in: 'one', op: 'read', ...more }); await assert.rejects(x.press({ op: 'choose', name: 'one', path: x.box }), /Not a file/); await x.press({ op: 'choose', name: 'one', path: at }); assert.equal((await one()).body, 'words'); assert.deepEqual((await x.f({ in: 'one', op: 'list' })).entries.map((e: any) => e.name), ['words.txt']);
  for (const path of ['words.txt', '../beside.txt', 'sub/deep.txt']) await assert.rejects(one({ path }), /Not a name|Only the file/); await assert.rejects(x.f({ in: 'one', op: 'write', body: 'x' }), /Not granted/, 'it never asked to write');
  writeFileSync(at + '2', 'newer'); renameSync(at + '2', at); assert.equal((await one()).body, 'newer'); rmSync(at); symlinkSync(join(x.home, 'Pictures/beside.txt'), at); await assert.rejects(one(), /link/);
}));
test('names that lead out, hide, or read as another', mac, () => setup(async (x) => {
  await x.press({ op: 'choose', name: 'box', path: x.box });
  for (const p of ['../beside.txt', '..', '.', 'sub/../../beside.txt', '/etc/hosts', './words.txt', 'sub//deep.txt', 'sub/', '.env', '.\u200cenv', '\u200b.env', '\u2060.env', 'sub\\..\\x', 'words.txt\0.png', 'words.txt/..namedfork/rsrc', 'a\nb', 'x'.repeat(300), 'a/'.repeat(40) + 'a', 7, {}, ['..', 'beside.txt']]) for (const c of [{ ...R(), path: p }, { ...W(''), path: p }, { ...L(), path: p }]) await assert.rejects(x.f(c), /Not a name/, JSON.stringify(p));
  for (const b of [{ in: '__proto__', op: 'read' }, { in: '../box', op: 'read' }, { in: 'box', op: 'remove', path: 'words.txt' }, null, { in: 'box', op: 'read', path: 'words.txt/x' }, { in: 'box', op: 'read' }, { in: 'box', op: 'write', body: 'x' }]) await assert.rejects(x.f(b as object)); assert.equal(readFileSync(join(x.home, 'Pictures/beside.txt'), 'utf8'), 'BESIDE'); assert.deepEqual(partsOf('a b/ü.jpg'), ['a b', 'ü.jpg']);
}));
test('links: out of the folder, inside it, on the way, dangling, or with a second name: none is followed, listed or written through', mac, () => setup(async (x) => {
  const out = join(x.home, 'Pictures'), beside = join(out, 'beside.txt'); await x.press({ op: 'choose', name: 'box', path: x.box });
  symlinkSync(beside, join(x.box, 'l.txt')); symlinkSync(out, join(x.box, 'up')); symlinkSync(join(out, 'made.txt'), join(x.box, 'dangling.txt')); symlinkSync('sub', join(x.box, 'near')); symlinkSync('/', join(x.box, 'all')); linkSync(beside, join(x.box, 'hard.txt')); execFileSync('mkfifo', [join(x.box, 'pipe')]);
  for (const p of ['l.txt', 'up/beside.txt', 'up/box/words.txt', 'near/deep.txt', 'all/etc/hosts', 'dangling.txt', 'hard.txt', 'pipe']) { await assert.rejects(x.f(R(p)), /link|second name|no plain/, p); await assert.rejects(x.f(W(p, 'BAD')), /link|second name|no plain/, p); } for (const p of ['up', 'near', 'all', 'pipe']) await assert.rejects(x.f(L(p)), () => true, p);
  assert.deepEqual((await x.f(L())).entries.map((e: any) => e.name), ['sub', 'words.txt']); assert.equal(readFileSync(beside, 'utf8'), 'BESIDE'); assert.ok(!existsSync(join(out, 'made.txt')));
}));
test('a folder turned into a link between the look and the opening: the opening itself refuses', mac, () => setup(async (x) => {
  const sub = join(x.box, 'sub'), out = join(x.home, 'Pictures', 'secret'); mkdirSync(out); writeFileSync(join(out, 'deep.txt'), 'SECRET'); await x.press({ op: 'choose', name: 'box', path: x.box }); let n = 0;
  for (const c of [R('sub/deep.txt'), W('sub/deep.txt', 'BAD'), W('sub/fresh.txt', 'BAD'), L('sub')]) { n = 0; x.hand.go = () => { if (++n === 2) { renameSync(sub, sub + '-was'); symlinkSync(out, sub); } }; await assert.rejects(x.f(c), /link|not there/); assert.equal(n, 2); x.hand.go = undefined; rmSync(sub); renameSync(sub + '-was', sub); }
  assert.equal(readFileSync(join(out, 'deep.txt'), 'utf8'), 'SECRET'); assert.ok(!existsSync(join(out, 'fresh.txt')));
  // many times over, with a hand that turns it back and forth as fast as it can: only ever the real one's words
  let on = true, turned = 0; const hand = (async () => { while (on) { renameSync(sub, sub + '-was'); symlinkSync(out, sub); await new Promise((r) => setImmediate(r)); rmSync(sub); renameSync(sub + '-was', sub); turned++; await new Promise((r) => setImmediate(r)); } })(); const got = new Set<string>(); for (let i = 0; i < 1500; i++) got.add(await x.f(R('sub/deep.txt')).then((r) => r.body, (e) => `no: ${e.message}`)); on = false; await hand;
  assert.ok(got.has('deep') && !got.has('SECRET'), [...got].join()); assert.ok(turned > 50);
  renameSync(x.box, x.box + '-was'); mkdirSync(x.box); writeFileSync(join(x.box, 'words.txt'), 'another'); await assert.rejects(x.f(R('words.txt')), /not where it was/, 'another folder put in its place'); rmSync(x.box, { recursive: true }); symlinkSync(out, x.box); await assert.rejects(x.f(R('deep.txt')), /link/);
}));
test('what may be picked: nothing that holds the home folder, the hidden, the system’s, the Bakery’s own', mac, () => setup(async (x) => {
  for (const d of ['.ssh', 'Library/Keychains', 'Library/Mobile Documents/com~apple~CloudDocs/Trip', '.config/x']) mkdirSync(join(x.home, d), { recursive: true }); symlinkSync(join(x.home, '.ssh'), join(x.home, 'nice')); mkdirSync(join(x.home, 'desk-data', 'apps'), { recursive: true });
  for (const p of ['/', x.home, join(x.home, '..'), '/Users', '/etc', '/Applications', '/private/tmp', '/Volumes', '/System/Volumes/Data', join(x.home, '.ssh'), join(x.home, 'nice'), join(x.home, '.config/x'), join(x.home, 'Library'), join(x.home, 'Library/Keychains'), join(x.home, 'Library/Mobile Documents'), join(x.home, 'desk-data'), join(x.home, 'desk-data', 'apps'), join(x.box, 'words.txt'), join(x.home, 'gone'), '']) await assert.rejects(x.press({ op: 'choose', name: 'box', path: p }), () => true, p);
  await assert.rejects(x.press({ op: 'choose', name: 'gone', path: x.box }), /did not ask/); await x.press({ op: 'choose', name: 'box', path: join(x.home, 'Library/Mobile Documents/com~apple~CloudDocs/Trip') }); await assert.rejects(filesDoor({ home: x.home, shut: () => [], platform: 'linux' }).choose(x.box, 'folder'), /need macOS/);
}));
test('no file that starts a program is made or changed, and nothing too big', mac, () => setup(async (x) => {
  await x.press({ op: 'choose', name: 'box', path: x.box }); writeFileSync(join(x.box, 'run'), '#!/bin/sh\n'); chmodSync(join(x.box, 'run'), 0o755); for (const p of ['run', 'Invoice.terminal', 'x.COMMAND', 'x.webloc', 'a.app']) await assert.rejects(x.f(W(p, 'BAD')), /starts a program/, p); assert.equal(readFileSync(join(x.box, 'run'), 'utf8'), '#!/bin/sh\n');
  await assert.rejects(x.f(W('big', 'x'.repeat(LIMITS.write + 1))), /Too big/); writeFileSync(join(x.box, 'big.bin'), Buffer.alloc(LIMITS.read + 10, 1)); await assert.rejects(x.f(R('big.bin')), /in parts/); assert.equal((await x.f(R('big.bin', { from: LIMITS.read, bytes: true }))).body, Buffer.alloc(10, 1).toString('base64')); for (const more of [{ from: -1 }, { from: 1.5 }, { size: 0 }, { size: 1e9 }, { from: '0' }]) await assert.rejects(x.f(R('words.txt', more)), /Not a part/); for (const body of [null, 7, {}]) await assert.rejects(x.f(W('n', body)), /Nothing to write/); assert.ok(!existsSync(join(x.box, 'n')));
}));
test('taken back, or another folder picked, between the asking and the write: nothing is written', mac, () => setup(async (x) => {
  await x.press({ op: 'choose', name: 'box', path: x.box }); const other = join(x.home, 'Pictures', 'other'); mkdirSync(other);
  for (const end of [() => x.press({ op: 'grant', right: 'write:box', on: false }), () => x.press({ op: 'on', on: false }), () => x.press({ op: 'choose', name: 'box', path: other })]) {
    await x.press({ op: 'on', on: true }); await x.press({ op: 'grant', right: 'write:box', on: true }); await x.press({ op: 'choose', name: 'box', path: x.box }); let n = 0, ended: Promise<unknown> | undefined, free = () => {}; const wait = new Promise<void>((r) => { free = r; });
    x.hand.go = (() => { if (++n === 2) { x.hand.go = undefined; return wait; } }) as () => void; const call = assert.rejects(x.f(W('words.txt', 'BAD')), /any more|Something else/); while (n < 2) await new Promise((r) => setImmediate(r)); ended = end(); await ended; free(); await call; await new Promise((r) => setTimeout(r, 30)); assert.equal(readFileSync(join(x.box, 'words.txt'), 'utf8'), 'words');
  }
}));
