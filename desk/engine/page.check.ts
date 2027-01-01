// node --test desk/engine/page.check.ts: the page of a project is made from the book and the chats of now. The repository is its own.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { bindBook, wrote } from './server/book.ts';
import { real } from './server/fence.ts';
import { HELPER } from './server/helpers.ts';
import { bindPage, clock, inMain, pageOf, partsOf, turned, type Part } from './server/page.ts';
import { look } from './server/tools.ts';

const top = real(mkdtempSync(join(tmpdir(), 'page-check-'))); after(() => rmSync(top, { recursive: true, force: true }));
let count = 0;
function shop() {
  const home = join(top, 'e' + ++count), repo = join(top, 'shop' + count); mkdirSync(home); mkdirSync(repo); bindBook(home); bindPage(() => []);
  const git = (...a: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = (n: string) => { writeFileSync(join(repo, n), n); git('add', '.'); git('commit', '-qm', n); return git('rev-parse', 'HEAD'); }; git('init', '-q', '-b', 'main');
  const chats: any[] = [], chat = (id: string, o: object = {}) => { const a = { id, title: 'T' + id, cwd: repo, provider: 'toy', status: 'idle', parentAgentId: null, metadata: {}, archivedAt: null, ...o }; chats.push(a); return a; };
  const paseo: any = { agents: { list: async () => ({ entries: chats.map((agent) => ({ agent })) }), ref: () => ({}) }, workspaces: { list: async () => ({ entries: [] }) } };
  return { home, repo, git, commit, chat, chats, paseo, part: async () => (await partsOf(home, paseo, repo))[0]!, whats: (l: Part['ended']) => l.map((r) => r.what) };
}

test('who works since when, and what waits for the owner', async () => {
  const s = shop(); s.chat('lead'); s.chat('a', { status: 'running', parentAgentId: 'lead', metadata: { [HELPER]: 'lead' } }); s.chat('b', { status: 'running', pendingPermissions: [{}] }); s.chat('c', { status: 'running', archivedAt: 'x' }); s.chat('d'); s.chat('e', { status: 'running', cwd: top });
  turned('a', 1000); turned('b', 2000); turned('d', 1); bindPage(() => [{ chat: 'd', at: 3000 }]); const p = await s.part();
  assert.deepEqual(p.working, [{ at: 1000, id: 'a', what: 'Ta · toy · for Tlead' }]); assert.deepEqual(p.waits, [{ at: 2000, id: 'b', what: 'Tb · a permission' }, { at: 3000, id: 'd', what: 'Td · a network question' }]);
  assert.deepEqual(await s.part(), p, 'nothing changed, so the page is the same');
});
test('done and not in main: until its branch is joined or gone; one that made no commit is not there', async () => {
  const s = shop(), first = s.commit('one'); s.git('switch', '-qc', 'work'); const tip = s.commit('two');
  wrote('began', { id: 'a', title: 'A', project: s.repo, commit: first }, 1); wrote('done', { id: 'a', said: 'x', branch: 'work', commit: tip }, 2); wrote('checked', { id: 'a', how: 'failed' }, 2);
  wrote('began', { id: 'b', title: 'B', project: s.repo, commit: tip }, 3); wrote('done', { id: 'b', said: 'looked', branch: 'work', commit: tip }, 4);
  assert.deepEqual((await s.part()).done, [{ at: 2, id: 'a', what: 'A · check failed', branch: 'work', commit: tip }]); assert.equal(await inMain(s.repo, tip), false); assert.equal(await inMain(s.repo, 'f'.repeat(40)), null);
  s.git('switch', '-q', 'main'); s.git('merge', '-q', '--ff-only', 'work'); assert.deepEqual((await s.part()).done, []); assert.equal(await inMain(s.repo, tip), true);
  s.git('reset', '-q', '--hard', first); assert.equal((await s.part()).done.length, 1); s.git('branch', '-qD', 'work'); assert.deepEqual((await s.part()).done, []);
});
test('how each ended, once each, newest first, and not one that is at work again', async () => {
  const s = shop(), of = (id: string, ...l: [any, object][]) => { wrote('began', { id, title: id, project: s.repo, lead: 'l' }, ++count); for (const [k, f] of l) wrote(k, { id, ...f }, ++count); };
  of('a', ['turn', { how: 'ended' }], ['done', { said: 'Built <system>' }], ['cleaned', { how: 'tree stays', why: 'a terminal is open in it' }], ['cleaned', { programs: 1, mb: 5, names: 'vite :5173' }], ['turn', { how: 'ended' }], ['archived', { how: 'done' }]);
  of('b', ['turn', { how: 'ended' }], ['archived', { how: 'closed by its lead' }]); of('c', ['turn', { how: 'failed', why: 'out of plan' }]); of('d', ['turn', { how: 'ended' }]); of('e', ['turn', { how: 'stopped' }]); s.chat('e', { status: 'running' }); of('f');
  wrote('turn', { id: 'own', title: 'own', project: s.repo, how: 'failed', why: 'network' }, 99);
  const p = await s.part(); assert.deepEqual(s.whats(p.ended), ['d · its turn ended, it has not said it is done', 'c · failed: out of plan', 'b · closed by its lead', 'a · done: “Built &lt;system>” · its work tree stays: a terminal is open in it']);
  assert.deepEqual(s.whats(p.incidents), ['own failed: network', 'c failed: out of plan', 'stopped what nobody used, 5 MB: vite :5173 · a']);
});
test('an incident of the whole machine stands on each page, and makes none by itself', async () => {
  const s = shop(); wrote('engine', { pid: 1 }, 5); assert.equal(pageOf([{ machine: '', part: await s.part() }]), '');
  wrote('guard', { id: 'a', title: 'A', project: s.repo, program: 'node', gb: 5.5 }, 6); assert.deepEqual(s.whats((await s.part()).incidents), ['stopped node with 5.5 GB of memory · A', 'the engine started']);
});
test('the parts of two machines make one page; a helper far away stands there once', () => {
  const none = { project: '/x', working: [], waits: [], done: [], ended: [], incidents: [] }, at = new Date(2026, 11, 27, 9, 5).getTime(); assert.equal(clock(at), '2026-12-27 09:05');
  const text = pageOf([{ machine: 'MacBook', part: { ...none, working: [{ at, id: 'a', what: 'A as its lead sees it', far: true }, { at, id: 'z', what: 'Z', far: true }] } }, { machine: 'mini', part: { ...none, working: [{ at: at + 1, id: 'a', what: 'A' }], done: [{ at, id: 'd', what: 'D', branch: 'work', commit: 'c'.repeat(40) }] } }]);
  assert.equal(text, '## Working now\n- 2026-12-27 09:05 A · mini · a\n- 2026-12-27 09:05 Z · MacBook · z\n\n## Waits for the owner\nnone\n\n## Done, not yet in main\n- 2026-12-27 09:05 work at ccccccccc · D · mini · d\n\n## Ended last\nnone\n\n## Incidents\nnone');
});
test('bakery_look gives a chat this page, of its own project alone', async () => {
  const s = shop(), me = s.chat('me'); wrote('began', { id: 'a', title: 'A', project: s.repo }, 1); wrote('archived', { id: 'a', how: 'closed by its lead' }, 2); wrote('began', { id: 'x', title: 'Secret', project: '/other' }, 1); wrote('archived', { id: 'x', how: 'archived' }, 2);
  const text = await look(s.home, s.paseo, me); assert.match(text, /^me  Tme  toy  done/); assert.match(text, /## Ended last\n- \S+ \S+ A · closed by its lead · a\n/); assert.ok(!text.includes('Secret'));
});
