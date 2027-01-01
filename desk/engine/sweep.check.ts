// node --test desk/engine/sweep.check.ts: what a closed helper left stops, and nothing that is not provably its own. The last test ends real processes of its own; ps does not run inside a fence, so run it outside one.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { carriers, cwdsOf, HEAVY, leftovers, moreOf, procsOf, sweep, theirs } from './server/sweep.ts';

const T = 'Fri Dec 25 13:12:00 2026', ME = 'aaaa-1', OTHER = 'bbbb-2';
// pid, parent, command, environment
const rows: [number, number, string, string][] = [
  [10, 1, 'engine', 'HOME=/u'], [11, 10, 'plugin', 'HOME=/u'],
  [20, 10, 'claude', `PASEO_AGENT_ID=${ME}`], [21, 1, 'node vite', `A=b PASEO_AGENT_ID=${ME} C=d`], [22, 21, 'sh -c x', ''], [23, 22, 'perl', ''],
  [30, 1, 'node vite', `PASEO_AGENT_ID=${OTHER}`], [31, 1, `grep PASEO_AGENT_ID=${ME}`, ''], [32, 1, `env PASEO_AGENT_ID=${ME} x`, `PASEO_AGENT_ID=${OTHER}`],
  [33, 21, 'node agent', `PASEO_AGENT_ID=${OTHER}`], [34, 1, 'shared daemon', `PASEO_AGENT_ID=${ME}`], [35, 1, 'owner shell', ''], [36, 1, 'odd', `PASEO_AGENT_ID=${ME} X=PASEO PASEO_AGENT_ID=${OTHER}`],
];
const ps = (env: boolean, r = rows) => r.map(([p, pp, c, e]) => `${String(p).padStart(5)} ${String(pp).padStart(5)} ${T}     ${c}${env && e ? ' ' + e : ''}`).join('\n') + '\n';
const LSOF = 'p20\nfcwd\nn/shop/tree\np21\nfcwd\nn/shop/tree/web\np34\nfcwd\nn/\n';

test('only its own: by the id in its environment and its folder, and what those started', () => {
  const all = procsOf(ps(false), ps(true)), mine = carriers(all, ME, [10, 11]);
  assert.deepEqual(mine.map((p) => p.pid), [20, 21, 34], 'not a command line that names the id, not one with two ids');
  assert.deepEqual(theirs(all, mine, cwdsOf(LSOF), ['/shop/tree'], ME, [10, 11]).map((p) => p.pid).sort(), [20, 21, 22, 23], 'not the shared daemon in /, not another chat below it');
  assert.deepEqual(theirs(all, mine, cwdsOf('p21\nfcwd\nn/shop/tree-2\n'), ['/shop/tree'], ME, []).length, 0, 'a folder of a like name is another');
});
test('an engine that carries the id itself gave it to everybody: nothing stops', () => {
  const r = rows.map((x) => (x[0] === 10 ? [10, 1, 'engine', `PASEO_AGENT_ID=${ME}`] : x)) as typeof rows;
  assert.deepEqual(carriers(procsOf(ps(false, r), ps(true, r)), ME, [10, 11]), []);
});
test('for real: a server that will not end is ended, another chat\'s and one elsewhere go on', { skip: process.platform !== 'darwin' || !!process.env.BAKERY_FENCE, timeout: 30_000 }, async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'sweep-'))), tree = join(dir, 'tree'), away = join(dir, 'away'), id = 'check-' + process.pid; mkdirSync(tree); mkdirSync(away);
  const go = (cwd: string, who: string) => spawn(process.execPath, ['-e', `process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)`], { cwd, env: { ...process.env, PASEO_AGENT_ID: who }, stdio: 'ignore', detached: true });
  const left = go(tree, id), other = go(tree, id + '-other'), far = go(away, id), gone = new Promise((r) => left.on('exit', (_c, s) => r(s)));
  try {
    await new Promise((r) => setTimeout(r, 700));
    assert.equal(await sweep(id, [tree], process.pid, 1000), 1); assert.equal(await gone, 'SIGKILL');
    assert.equal(other.exitCode ?? other.signalCode, null); assert.equal(far.exitCode ?? far.signalCode, null);
  } finally { for (const c of [left, other, far]) c.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true }); }
});
test('while the chat is open only what is left over: what hangs below nothing any more, and a command of its own group that began later', () => {
  const at = (s: number) => `Fri Dec 25 13:${String(12 + Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} 2026`;
  // pid, parent, group, seconds after the first
  const p: [number, number, number, number][] = [[10, 1, 10, 0], [11, 10, 10, 0], [20, 10, 20, 0], [21, 20, 20, 1], [22, 21, 22, 3], [23, 21, 21, 400], [24, 21, 24, 400], [25, 24, 24, 401], [30, 1, 30, 300], [31, 30, 30, 301]];
  const all = p.map(([pid, ppid, , s]) => ({ pid, ppid, born: at(s), ids: pid > 11 ? [ME] : [] })), more = moreOf(p.map(([pid, , group]) => ` ${pid} ${group === 21 ? 20 : group}   1:02.50 x`).join('\n')), found = all.filter((x) => x.pid > 11), pids = (keep: number[]) => leftovers(all, found, more, keep).map((x) => x.pid).sort();
  assert.deepEqual(pids([10, 11]), [24, 25, 30, 31], 'not its program (20, 21), not a helper that began with it (22), not a later one in its own group (23)');
  assert.deepEqual(pids([10, 99]), [], 'the engine is not seen: nothing'); assert.equal(more.get(20)!.cpu, 62.5);
  for (const [c, is] of [['/usr/bin/perl /x/bin/heavy 1800 npm test', true], ['perl5.34 heavy x', true], ['node heavy.js', false], ['grep heavy x', false]] as const) assert.equal(HEAVY.test(c), is, c);
});
