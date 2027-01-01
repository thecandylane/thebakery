// node --test desk/phone-term.check.ts: real shells, as a phone gets them, in made-up spaces with a fence book and a shells host of their own. What the door asks before any of it is in phone-door.check.ts.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Told } from './phone-term.ts';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'pt-'))), HOME = join(DIR, 'engine'), folder = (n: string) => { const d = join(DIR, n); mkdirSync(d, { recursive: true }); return d; };
const open = folder('open'), shut = folder('shut'), turns = folder('turns'), launchers = folder('engine/bakery-fence/shells');
Object.assign(process.env, { HOME: DIR, DESK_FILES: join(DIR, 'd'), DESK_TEST: '1', PASEO_HOME: HOME, PASEO_WS: '48399', PASEO_BIN: '/usr/bin/false', SHELL: '/bin/sh' }); mkdirSync(process.env.DESK_FILES!);   // no engine answers here
const { writeBook, WALL } = await import('./engine/server/fence.ts'), CAN = WALL.kind === 'seatbelt', { hold, letGo, running, tap, term } = await import('./host-link.ts'), { phoneTerms } = await import('./phone-term.ts');
const book = (level: 'open' | 'fenced') => writeBook(HOME, { v: 1, spaces: { [open]: { level: 'open' }, [shut]: { level: 'fenced' }, [turns]: { level } } } as any); book('open');
const known: Record<string, string> = { open, shut, turns, gone: join(DIR, 'gone') }, terms = phoneTerms({ root: async (s) => { if (!Object.hasOwn(known, s)) throw new Error('unknown space'); return known[s]!; } });
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), until = async (what: string, f: () => unknown) => { for (let i = 0; i < 200; i++) { if (await f()) return; await nap(25); } assert.fail(`waited for ${what}`); };
// as the Mac's page opens one: with a program or without
const mac = async (id: string, cwd: string, shell = '', name?: string) => { assert.ok(term({ op: 'open', id, cwd, cols: 100, rows: 40, shell, name }).ok); await until(id, async () => (await running()).some((r) => r.id === id)); };
const wrapped = join(launchers, 'x.sh'); symlinkSync('/bin/sh', wrapped);   // a program where the fence keeps its own: what tells a fenced shell from another
const watch = async (space: string, id: string) => { let text = ''; const told: Told[] = [], w = await terms.watch(space, id, (m) => { told.push(m); text += Buffer.from(m.replay ?? m.d ?? '', 'base64').toString(); }); return { w, told, text: () => text }; };
after(async () => { for (const r of await running()) term({ op: 'kill', id: r.id }); await nap(300); rmSync(DIR, { recursive: true, force: true }); setTimeout(() => process.exit(), 100).unref(); });

test('the shells of a space, by name: of its own folder only, and where there is a fence none without one', async () => {
  await mac('open/p1:t1', open, '', 'build'); await mac('open/p1:t2', open, '', 'build'); await mac('else/p1:t1', DIR); await mac('shut/host', shut); await mac('shut/in', shut, wrapped);
  assert.deepEqual(await terms.list('open'), [{ id: 'open/p1:t1', name: 'build' }, { id: 'open/p1:t2', name: 'build 2' }]);
  term({ op: 'name', id: 'open/p1:t2', name: 'tests\u0007' }); assert.equal((await terms.list('open'))[1]!.name, 'tests');
  if (CAN) assert.deepEqual((await terms.list('shut')).map((r) => r.id), ['shut/in'], 'the Host terminal is not there');
  for (const [space, id] of [['open', 'else/p1:t1'], ['open', 'shut/in'], ['shut', 'open/p1:t1'], ...(CAN ? [['shut', 'shut/host']] : []), ['open', 'none']]) await assert.rejects(terms.watch(space!, id!, () => {}), /Ended/, `${space} ${id}`);
  for (const f of [() => terms.list('nope'), () => terms.make('nope', () => true, 'a'), () => terms.watch('nope', 'open/p1:t1', () => {})]) await assert.rejects(f, /unknown space/);
});

test('a new one runs in the space, takes keys, stops on Ctrl-C, has the phone\'s size while it is open there, and tells its end', async () => {
  const { id, name } = await terms.make('open', () => true, 'a'); assert.match(id, /^phone\/a\/[\w-]{36}$/); assert.equal(name, 'Phone');
  const a = await watch('open', id); await until('the replay', () => a.told[0]?.replay !== undefined);
  a.w.write('echo $((40+2))-$(basename "$PWD")\r'); await until('the answer', () => a.text().includes('42-open'));
  a.w.write('sleep 100\r'); await nap(300); a.w.write('\x03'); a.w.write('echo back-$((1+1))\r'); await until('Ctrl-C', () => a.text().includes('back-2'));
  a.w.stop(); a.w.write('echo late-$((1+1))\r'); assert.equal(a.w.may(), false); const n = a.told.length;
  const b = await watch('open', id); await until('what was kept', () => b.text().includes('back-2')); assert.ok(!b.text().includes('late-2'), 'a stream that ended types nothing'); assert.equal(a.told.length, n, 'and hears nothing');
  b.w.write('exit\r'); await until('the end', () => b.told.at(-1)?.code === 0); assert.equal(b.w.may(), false);
  // the same shell on both: the phone's size, then the Mac's again
  const c = await watch('open', 'open/p1:t1'), size = async (want: string) => { term({ op: 'in', id: 'open/p1:t1', d: 'stty size\r' }); await until(want, () => c.text().includes(want)); };
  c.w.size(44, 20); await size('20 44'); term({ op: 'size', id: 'open/p1:t1', cols: 120, rows: 50 }); term({ op: 'in', id: 'open/p1:t1', d: 'echo two; stty size\r' }); await nap(300); assert.ok(!c.text().includes('50 120'), 'the Mac waits');
  const by = {}; hold('open/p1:t1', by, { cols: 45, rows: 21 }); c.w.stop(); const d = await watch('open', 'open/p1:t1'); d.w.write('stty size\r'); await until('the newer view keeps its size', () => d.text().includes('21 45')); letGo('open/p1:t1', by);
  d.w.write('stty size\r'); await until('the Mac\'s size again', () => d.text().includes('50 120')); d.w.stop();
});

test('a phone that may have none any more leaves none of its own running, and nobody else\'s end', async () => {
  const a = await terms.make('open', () => true, 'a'), b = await terms.make('open', () => true, 'ab'), had = (await running()).map((r) => r.id); assert.ok(had.includes(a.id) && had.includes(b.id));
  await terms.end('a'); await until('its end', async () => !(await running()).some((r) => r.id === a.id));
  const now = (await running()).map((r) => r.id); assert.ok(now.includes(b.id), 'another phone\'s stays'); assert.deepEqual(now.filter((x) => !x.startsWith('phone/')), had.filter((x) => !x.startsWith('phone/')), 'the Mac\'s stay'); await terms.end('ab');
});

test('one that may not is not made, or not left running; no folder, no shell', async () => {
  const n = (await running()).length; let asked = 0;
  await assert.rejects(terms.make('open', () => false, 'a'), /Turn on at the Mac/); await assert.rejects(terms.make('open', () => asked++ === 0, 'a'), /did not start/, 'turned off while it was made');
  await assert.rejects(terms.make('gone', () => true, 'a'), /not there/); await until('none stays', async () => (await running()).length === n);
});

test('in a space with a fence a new one has the fence, or there is none', { skip: !CAN }, async () => {
  const had = new Set((await running()).map((r) => r.id)), made = await terms.make('shut', () => true, 'a').catch((e: Error) => { assert.match(e.message, /Not started|did not start/); return null; });
  const now = (await running()).filter((r) => !had.has(r.id)); if (made) assert.ok(now.find((r) => r.id === made.id)!.shell.startsWith(launchers), 'started by the fence\'s own file'); else assert.deepEqual(now, []);
  console.log(made ? 'a fenced shell was made' : 'no fence can be made in here, so no shell was');
});

test('a space that gets a fence shuts the shells from before it', { skip: !CAN }, async () => {
  await mac('turns/a', turns); const a = await watch('turns', 'turns/a'); assert.equal(a.w.may(), true); book('fenced'); assert.equal(a.w.may(), false); assert.deepEqual(await terms.list('turns'), []); a.w.stop(); book('open');
});

test('old output is cut at a line, and what was asked for by another is not heard', async () => {
  const rid: string[] = [], off = tap((m) => { if (m.rid) rid.push(m.rid); });
  await mac('open/big', open); term({ op: 'in', id: 'open/big', d: 'i=0; while [ $i -lt 9000 ]; do echo "row $i aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"; i=$((i+1)); done; echo all-$((1+1))\r' });
  const w = await watch('open', 'open/big'); await until('all of it', () => w.text().includes('all-2')); w.w.stop(); const v = await watch('open', 'open/big'); await until('the replay', () => v.told.length > 0);
  assert.ok(Buffer.from(v.told[0]!.replay!, 'base64').length <= 196608); assert.match(v.text(), /^row \d+ a/); term({ op: 'replay', id: 'open/big', rid: 'other' }); await until('the other', () => rid.includes('other')); assert.equal(v.told.length, 1); v.w.stop(); off();
});
