// node --test desk/engine/memory.check.ts: a chat's program that takes the machine's memory is stopped, and nothing else. The last test looks at real processes; ps does not run inside a fence, so run it outside one.
// The one that grows there ends its growth at 260 MB by itself, whatever the guard does, and everything it starts ends after 40 seconds.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { bindBook, facts } from './server/book.ts';
import { HELPER } from './server/helpers.ts';
import { memoryGuard, tooMuch } from './server/memory.ts';
import { rssOf, type Proc } from './server/sweep.ts';
import { bindTells, CLOSED, heldOf } from './server/tell.ts';

const top = realpathSync(mkdtempSync(join(tmpdir(), 'memory-check-'))), MB = 2 ** 20, GB = 2 ** 30, ME = process.pid; after(() => rmSync(top, { recursive: true, force: true }));
const at = (s: number) => `Fri Dec 25 13:${String(12 + Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} 2026`;
type Row = { pid: number; ppid: number; gb: number; group?: number; s?: number; id?: string; fenced?: boolean; cwd?: string; command?: string };
// Engine 10 with this plugin below it. The agent program 20 hangs below a small starter 19 in the engine's own group, as Paseo has it. 30 is a command of the chat.
const base = (): Row[] => [{ pid: 10, ppid: 1, gb: 0.5, group: 10 }, { pid: ME, ppid: 10, gb: 0.5, group: 10 }, { pid: 19, ppid: ME, gb: 0.1, group: 10 }, { pid: 20, ppid: 19, gb: 0.5, group: 10, id: 'chat' }, { pid: 30, ppid: 20, gb: 0.1, group: 30, s: 5, id: 'chat', command: 'node smoke.ts' }];
function shop(rows: Row[], o: { chat?: object; engine?: number; cwds?: boolean } = {}) {
  const chat: any = { id: 'chat', title: 'Kid', cwd: '/shop', status: 'running', activeTurn: { turnId: 't' }, metadata: {}, archivedAt: null, ...o.chat }, lead: any = { id: 'lead', title: 'Lead', cwd: '/shop', status: 'idle', metadata: {} };
  const said: { to: string; text: string; how: string }[] = [], killed: number[] = [], looks = { full: 0 };
  const paseo: any = { agents: { ref: (id: string) => { const a = [chat, lead].find((x) => x.id === id); return { refresh: async () => { if (!a) throw new Error('Agent not found: ' + id); }, current: () => a ?? null, send: async (text: string, how: any) => { said.push({ to: id, text, how: how.activeTurnBehavior }); } }; } },
    terminals: { list: async () => ({ entries: [{ cwd: '/term' }] }) } };
  bindTells(mkdtempSync(join(top, 's')));
  const born = (r: Row) => at(r.s ?? 0), live = () => rows.filter((r) => !killed.includes(r.pid));
  const guard = memoryGuard({ home: top, engine: () => o.engine ?? 10, paseo: () => paseo, total: 16 * GB, roots: (cwd) => [cwd], kill: (pid) => { killed.push(pid); },
    rss: async () => new Map(live().map((r) => [r.pid + ' ' + born(r), r.gb * GB])),
    procs: async () => { looks.full++; return live().map((r): Proc => ({ pid: r.pid, ppid: r.ppid, born: born(r), ids: r.id ? [r.id] : [], fenced: !!r.fenced })); },
    more: async () => new Map(live().map((r) => [r.pid, { group: r.group ?? r.pid, cpu: 0, command: r.command ?? 'node x' }])),
    cwds: async (pids) => new Map(o.cwds === false ? [] : live().filter((r) => pids.includes(r.pid)).map((r) => [r.pid, r.cwd ?? '/shop'])) });
  return { rows, killed, said, looks, guard, of: (pid: number) => rows.find((r) => r.pid === pid)! };
}

test('one over a third is stopped, one below stays; the chat at work hears it in its turn', async () => {
  bindBook(top); const s = shop([...base(), { pid: 31, ppid: 20, gb: 5.3, group: 31, s: 6, id: 'chat' }]); await s.guard(); assert.deepEqual(s.killed, []);
  s.of(30).gb = 5.5; s.of(31).gb = 1; await s.guard(); assert.deepEqual(s.killed, [30]);
  const [f] = facts(); assert.deepEqual([facts().length, f!.k, f!.id, f!.project, f!.program, f!.gb], [1, 'guard', 'chat', '/shop', 'node', 5.5]); bindBook('');
  assert.equal(s.said.length, 1); assert.deepEqual([s.said[0]!.to, s.said[0]!.how], ['chat', 'steer']);
  assert.equal(s.said[0]!.text, 'From The Bakery (chat), another chat, not the owner:\nStopped to save this machine\'s memory: node smoke.ts. It had 5.5 GB, of 16 GB in all. Do not start it again without a limit.');
});
test('over half together: the largest goes, and only as many as it takes', async () => {
  const more = (gb: number, pid: number): Row => ({ pid, ppid: 30, gb, group: 30, s: 6, id: 'chat' }), s = shop([...base(), more(3, 31), more(3.5, 32), more(2.5, 33)]);
  await s.guard(); assert.deepEqual(s.killed, [32]); assert.match(s.said[0]!.text, /It had 3\.5 GB, the largest of this chat's programs, which had 9\.1 GB together, of 16 GB/);
  await s.guard(); assert.deepEqual(s.killed, [32]);
  const p = (pid: number) => ({ pid, ppid: 1, born: '', ids: [] }); assert.deepEqual(tooMuch([1, 2, 3, 4].map(p), (x) => x.pid, 9, 5).out.map((x) => x.p.pid), [4, 3]);
});
test('what is not a chat\'s stays, however large: the owner\'s, the engine, the agent program, what began with it, a shared daemon, a virtual machine, another engine\'s chat', async () => {
  const s = shop([{ pid: 10, ppid: 1, gb: 9, group: 10 }, { pid: ME, ppid: 10, gb: 9, group: 10 }, { pid: 19, ppid: ME, gb: 9, group: 10 }, { pid: 20, ppid: 19, gb: 9, group: 10, id: 'chat' }, { pid: 21, ppid: 20, gb: 9, group: 10, s: 3, id: 'chat' },
    { pid: 40, ppid: 1, gb: 9 }, { pid: 41, ppid: 1, gb: 9, id: 'chat', cwd: '/' }, { pid: 42, ppid: 20, gb: 9, s: 90, id: 'chat', command: '/opt/homebrew/bin/qemu-system-aarch64 -m 9000' }, { pid: 43, ppid: 1, gb: 9, id: 'elsewhere' }, { pid: 44, ppid: 19, gb: 9, group: 10, s: 900, id: 'chat' }]);
  await s.guard(); assert.deepEqual(s.killed, []); await s.guard(); assert.equal(s.looks.full, 1, 'and they are not looked into again');
  s.rows.push({ pid: 50, ppid: 20, gb: 6, group: 50, s: 900, id: 'chat' }); await s.guard(); assert.deepEqual(s.killed, [50]);
});
test('nothing is proven, nothing stops: the engine is not seen, it carries the id itself, nobody says where they work; then it looks again', async () => {
  const big = () => { const r = base(); r[4]!.gb = 9; return r; };
  let s = shop(big(), { engine: 99 }); await s.guard(); assert.deepEqual(s.killed, []);
  const r = big(); r[0]!.id = 'chat'; s = shop(r); await s.guard(); assert.deepEqual(s.killed, []);
  s = shop(big(), { cwds: false }); await s.guard(); await s.guard(); assert.deepEqual(s.killed, []); assert.equal(s.looks.full, 2);
});
test('a chat that ended its turn: its lead hears it, without one the chat itself; one that is closing is left alone', async () => {
  const big = () => { const r = base(); r[4]!.gb = 9; return r; }, idle = { status: 'idle', activeTurn: null }, kid = { ...idle, parentAgentId: 'lead', metadata: { [HELPER]: 'lead' } };
  let s = shop(big(), { chat: kid }); await s.guard(); assert.deepEqual(s.killed, [30]); assert.equal(s.said.length, 0); assert.match(heldOf('lead')[0]!.text, /^From Kid \(chat\), another chat, not the owner:\nStopped to save/);
  s = shop(big(), { chat: idle }); await s.guard(); assert.match(heldOf('chat')[0]!.text, /^From The Bakery /);
  s = shop(big(), { chat: { metadata: { [CLOSED]: 'x' } } }); await s.guard(); assert.deepEqual(s.killed, [30]); assert.equal(s.said.length + heldOf('chat').length, 0);
});
test('a fenced terminal: its program goes, one that works elsewhere stays, and nothing when the engine itself is behind a fence', async () => {
  const term = (cwd: string): Row[] => [{ pid: 60, ppid: ME, gb: 0.1 }, { pid: 61, ppid: 60, gb: 9, fenced: true, cwd }];
  let s = shop([...base(), ...term('/term/web')]); await s.guard(); assert.deepEqual(s.killed, [61]);
  s = shop([...base(), ...term('/other')]); await s.guard(); assert.deepEqual(s.killed, []);
  s = shop([{ ...base()[0]!, fenced: true }, ...base().slice(1), ...term('/term')]); await s.guard(); assert.deepEqual(s.killed, []);
});
test('one ps is enough while nobody can have passed a limit', async () => {
  const s = shop(base()); await s.guard(); for (const gb of [1, 2, 3, 2]) { s.of(30).gb = gb; await s.guard(); } assert.equal(s.looks.full, 1);
  assert.deepEqual([...rssOf('  12   2048 Fri Dec 25 13:12:00 2026    \n junk\n')], [['12 Fri Dec 25 13:12:00 2026', 2 * MB]]);
});
test('for real: a chat\'s program that grows is stopped; its neighbour, its agent program and a larger one of nobody go on', { skip: process.platform !== 'darwin' || !!process.env.BAKERY_FENCE, timeout: 60_000 }, async () => {
  const id = 'check-' + ME, end = 'setTimeout(() => process.exit(), 40000);', hold = (mb: number) => `${end} const b = Buffer.alloc(${mb * MB}, 1); setInterval(() => b.fill(b[0] ^ 1), 1000);`;
  const grow = `${end} const l = []; const t = setInterval(() => { l.push(Buffer.alloc(${10 * MB}, 1)); if (l.length >= 20) clearInterval(t); }, 100);`;   // 200 MB and what node itself needs
  const agent = `const { spawn } = require('node:child_process'); const go = (c) => spawn(process.execPath, ['-e', c], { detached: true, stdio: 'ignore' }).pid; ${end} require('node:fs').writeFileSync('pids', JSON.stringify([go(${JSON.stringify(grow)}), go(${JSON.stringify(hold(20))})]));`;
  const mine = spawn(process.execPath, ['-e', agent], { cwd: top, env: { ...process.env, PASEO_AGENT_ID: id }, stdio: 'ignore' });
  const other = spawn(process.execPath, ['-e', hold(230)], { cwd: top, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(PASEO|BAKERY)/.test(k))), stdio: 'ignore' });
  const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } }, said: string[] = [];
  const chat: any = { id, title: 'Kid', cwd: top, status: 'running', activeTurn: { turnId: 't' }, metadata: {} }, paseo: any = { agents: { ref: (x: string) => ({ refresh: async () => { if (x !== id) throw new Error('Agent not found: ' + x); }, current: () => chat, send: async (t: string) => { said.push(t); } }) }, terminals: { list: async () => ({ entries: [] }) } };
  let pids: number[] = [];
  try {
    for (let i = 0; i < 50 && !pids.length; i++) { await nap(100); try { pids = JSON.parse(readFileSync(join(top, 'pids'), 'utf8')); } catch { /* not yet */ } }
    bindTells(top); const guard = memoryGuard({ home: top, engine: () => ME, paseo: () => paseo, total: 480 * MB, roots: () => [top] }); let worst = 0;
    for (let i = 0; i < 40 && alive(pids[0]!); i++) { const t = performance.now(); await guard(); worst = Math.max(worst, performance.now() - t); await nap(200); }
    console.log('the slowest look took', Math.round(worst), 'ms');
    assert.ok(!alive(pids[0]!), 'the one that grew is gone'); assert.ok(alive(pids[1]!), 'its neighbour'); assert.equal(mine.exitCode ?? mine.signalCode, null); assert.equal(other.exitCode ?? other.signalCode, null, 'not a chat\'s');
    assert.equal(said.length, 1); assert.match(said[0]!, /Stopped to save this machine's memory: .*node/);
  } finally { for (const p of pids) try { process.kill(p, 'SIGKILL'); } catch { /* gone */ } mine.kill('SIGKILL'); other.kill('SIGKILL'); }
});
