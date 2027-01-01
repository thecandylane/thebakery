// node --test desk/engine/leftovers.check.ts: a folder is in the list only when nobody has it, and nothing is ever removed. All folders are its own.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { bindBook, facts } from './server/book.ts';
import { real, scratchOf } from './server/fence.ts';
import { daily, lastLeft, leftovers } from './server/leftovers.ts';

const top = real(mkdtempSync(join(tmpdir(), 'leftovers-check-'))); process.env.HOME = join(top, 'me'); after(() => rmSync(top, { recursive: true, force: true }));
assert.ok(scratchOf('/x').startsWith(top + '/'));   // never the real ones
const OLD = new Date(Date.now() - 8 * 86_400_000), home = join(top, 'engine'), shop = join(top, 'shop'), temps = dirname(scratchOf('/x'));
const aged = (p: string) => execFileSync('/usr/bin/find', [p, '-exec', '/usr/bin/touch', '-h', '-t', `${OLD.getFullYear()}${[OLD.getMonth() + 1, OLD.getDate(), OLD.getHours(), OLD.getMinutes()].map((n) => String(n).padStart(2, '0')).join('')}`, '{}', '+']);
const temp = (root: string) => { const s = scratchOf(root); mkdirSync(join(s, 't'), { recursive: true }); mkdirSync(join(s, 'c/codex'), { recursive: true }); mkdirSync(join(s, 'c/grok'), { recursive: true }); writeFileSync(join(s, 'c/grok/config.toml'), 'x'); symlinkSync('/nowhere', join(s, 'c/grok/link')); writeFileSync(join(s, 't/big'), Buffer.alloc(2 << 20, 1)); aged(s); return s; };
const tree = (n: string) => { const t = join(home, 'worktrees', 'h', n); mkdirSync(t, { recursive: true }); writeFileSync(join(t, 'a'), 'x'); aged(t); return t; };
const chats: any[] = [], spaces: any[] = [], on = { projects: true, chats: true }, asked: any[] = [];
const paseo: any = { agents: { list: async (o: any) => { asked.push(o); if (!on.chats) throw new Error('away'); return { entries: chats.map((agent) => ({ agent })) }; } }, workspaces: { list: async () => ({ entries: spaces }) }, projects: { list: async () => (on.projects ? { projects: [{ projectId: 'p', projectRootPath: shop }] } : {}) } };
mkdirSync(shop, { recursive: true }); mkdirSync(join(home, 'bakery-fence'), { recursive: true });
const look = (opened: string[] = []) => leftovers(home, paseo, { opened: async () => opened }), paths = async (opened?: string[]) => (await look(opened)).list.map((l) => l.path).sort();

test('nobody\'s: listed with its size, and it stays where it is', async () => {
  const a = temp('/gone/one'), t = tree('old'); const l = await look(); assert.deepEqual(l.list.map((x) => [x.path, x.kind, x.mb, x.open]), [[a, 'temp', 2, undefined], [t, 'tree', 0, -1]]); assert.equal(l.mb, 2); assert.ok(existsSync(a) && existsSync(t)); assert.equal(asked[0].filter.includeArchived, true);
});
const base = [scratchOf('/gone/one'), join(home, 'worktrees/h/old')].sort();
test('somebody\'s is not listed: a project, a space, an archived chat below it, a work tree, one that git knows', async () => {
  temp(shop); temp(join(home, 'worktrees/h/old')); mkdirSync(join(top, 'was/deep'), { recursive: true }); chats.push({ id: 'e', cwd: join(top, 'was/deep'), archivedAt: new Date().toISOString() }); temp(join(top, 'was')); spaces.push({ id: 'w', workspaceDirectory: tree('used') }); chats.push({ id: 'd', cwd: join(tree('chat'), 'sub') }); assert.deepEqual(await paths(), base);
});
test('a temp folder is listed too when its space is gone, or when all its chats have been in the archive for seven days', async () => {
  const day = 86_400_000, ago = (n: number) => new Date(Date.now() - n * day).toISOString(), at = (n: string) => { const p = join(top, 'space', n); mkdirSync(p, { recursive: true }); return p; }, n = chats.length, of = async (s: string) => (await look()).list.filter((l) => l.path === s).map((l) => [l.of, l.why]);
  const old = at('old'), one = temp(old); chats.push({ id: 'o1', cwd: join(old, 'web'), archivedAt: ago(8) }, { id: 'o2', cwd: old, archivedAt: ago(7.1) }); assert.deepEqual(await of(one), [[old, 'archived']]); assert.deepEqual((await look([join(one, 'x')])).list.filter((l) => l.path === one), [], 'something is open in it');
  for (const c of [{ archivedAt: ago(6) }, { archivedAt: null }, { archivedAt: 'x' }]) { chats.push({ id: 'o3', cwd: old, ...c }); assert.deepEqual(await of(one), [], JSON.stringify(c)); chats.pop(); }
  const lost = temp('/was/there'); chats.push({ id: 'g', cwd: '/was/there', archivedAt: ago(1) }); assert.deepEqual(await of(lost), [['/was/there', 'gone']]); writeFileSync(join(lost, 'c/codex/state.sqlite'), 'x'); aged(lost); assert.deepEqual(await of(lost), [], 'it holds a chat');
  const away = temp('/Volumes/not-plugged-in/shop'); chats.push({ id: 'v', cwd: '/Volumes/not-plugged-in/shop', archivedAt: ago(1) }); assert.deepEqual(await of(away), [], 'its disk is away'); const quiet = temp(at('quiet')); spaces.push({ id: 'q', workspaceDirectory: at('quiet') }); assert.deepEqual(await of(quiet), [], 'a space that never had a chat');
  chats.length = n; spaces.pop(); for (const p of [one, lost, away, quiet]) rmSync(p, { recursive: true });
});
test('nor one that is open, that changed, or that holds a chat', async () => {
  assert.deepEqual(await paths([join(base[0]!, 'x'), join(base[1]!, 'y')]), []); assert.deepEqual(await paths([base[0]! + 'x']), base);
  const chat = temp('/gone/chat'), late = temp('/gone/late'); writeFileSync(join(chat, 'c/codex/state.sqlite'), 'x'); aged(chat); utimesSync(join(late, 't/big'), new Date(), new Date()); mkdirSync(join(temps, 'not-a-space')); aged(join(temps, 'not-a-space')); assert.deepEqual(await paths(), base);
});
test('when a list is missing there is none', async () => {
  on.projects = false; await assert.rejects(look, /projects/); on.projects = true; on.chats = false; await assert.rejects(look, /away/); on.chats = true; await assert.rejects(leftovers(home, paseo, { opened: async () => { throw new Error('lsof'); } }), /lsof/);
});
test('once a day, for the owner alone, and the book says how many', async () => {
  bindBook(home); const now = Date.now(), o = { opened: async () => [] }; await daily(home, paseo, { ...o, now }); const n = asked.length; await daily(home, paseo, { ...o, now: now + 3600_000 }); assert.equal(asked.length, n); await daily(home, paseo, { ...o, now: now + 90_000_000 }); assert.equal(asked.length, n + 1);
  assert.equal(lastLeft(home)!.list.length, 2); assert.equal(statSync(join(home, 'bakery-fence/leftovers.json')).mode & 0o777, 0o600); assert.deepEqual(facts().map((f) => [f.k, f.count, f.mb]), [['leftovers', 2, 2], ['leftovers', 2, 2]]); bindBook('');
});
test('for real: what a program has open is seen', { skip: process.platform !== 'darwin' }, async () => {
  const c = spawn('/bin/sleep', ['30'], { cwd: join(base[1]!), stdio: 'ignore' }); try { await new Promise((r) => setTimeout(r, 200)); const l = (await leftovers(home, paseo)).list.map((x) => x.path); assert.deepEqual(l, [base[0]]); } finally { c.kill(); }
});
