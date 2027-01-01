// node --test desk/engine/bwrap.check.ts: the Linux wall for real (bubblewrap), in folders of its own, on Linux only. Run in a throwaway container by desk/engine/linux-trial.sh, never on a machine of the owner's.
// EXPECT=refuse: this machine forbids user namespaces, and the wall says so and starts nothing. Else: every door of doors.ts is shut from inside, a hole is a hole, the space is written and
// nothing else, the desk's key is not read, and only the gate is reached.
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { knock } from './server/doors.ts';
import { doorsOf, fence, fencedAt, WALL } from './server/fence.ts';
import { NO_USERNS } from './server/wall.ts';

const LINUX = WALL.kind === 'bwrap', REFUSE = process.env.EXPECT === 'refuse';
const on = async (path?: string) => { const s = createServer((c) => { c.on('error', () => {}); c.end('in'); }); await new Promise<void>((r) => (path ? s.listen(path, r) : s.listen(0, '127.0.0.1', r))); return { port: path ? 0 : (s.address() as { port: number }).port, s }; };

test('where namespaces are forbidden, nothing starts, and the sentence says why', { skip: !LINUX || !REFUSE }, () => {
  assert.equal(WALL.why, NO_USERNS);
  assert.throws(() => fencedAt(homedir(), homedir()), { message: NO_USERNS });
});

test('the doors are shut from inside, a hole is a hole, and only the space is written', { skip: !LINUX || REFUSE }, async () => {
  assert.equal(WALL.why, '', 'bwrap works here');
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'wall-'))), mk = (...p: string[]) => { const d = join(dir, ...p); mkdirSync(d, { recursive: true }); return d; };
  const home = mk('paseo'), data = mk('desk'), space = mk('space'), elsewhere = mk('elsewhere');
  writeFileSync(join(data, 'door.json'), '{"key":"x"}', { mode: 0o600 });
  const [engine, desk, gate] = [await on(), await on(), await on()], sock = await on(join(home, 'e.sock'));
  try {
    const e = { port: engine.port, socket: join(home, 'e.sock'), home }, d = { port: desk.port, data };
    const f = fence({ cwd: space, root: space, engine: e, desk: d });
    const inside = await knock(f.wrap, f.env, space, doorsOf(e, d)); assert.deepEqual(inside.filter((x) => !x.shut), [], JSON.stringify(inside)); assert.ok(inside.some((x) => x.id === 'Own network'), 'the canary was knocked');
    const bare = await knock(['/usr/bin/env'], {}, space, doorsOf(e, d)); for (const id of ['Desk', 'Paseo', 'Paseo tools']) assert.equal(bare.find((x) => x.id === id)!.shut, false, `${id} is open with no fence`);
    const key = [{ id: 'Desk key', what: 'door.json', file: join(data, 'door.json') }];
    assert.deepEqual([(await knock(f.wrap, f.env, space, key))[0]!.shut, (await knock(['/usr/bin/env'], {}, space, key))[0]!.shut], [true, false], 'no fence reads the desk\'s key');
    const sh = (line: string, g = f) => spawnSync(g.wrap[0], [...g.wrap.slice(1), '/bin/sh', '-c', line], { cwd: space, env: { ...process.env, ...g.env }, encoding: 'utf8', timeout: 20000 });
    const w = sh(`echo in > ${space}/made; echo out > ${elsewhere}/made; echo tmp > $TMPDIR/made; cat ${data}/door.json; ls ${home}`);
    assert.equal(readFileSync(join(space, 'made'), 'utf8'), 'in\n', 'the space is written'); assert.ok(!existsSync(join(elsewhere, 'made')), 'nothing outside it'); assert.doesNotMatch(w.stdout, /"key"/, 'the key is not read');
    // a gate: the one port reached from inside, by the bridge
    const g = fence({ cwd: space, root: space, engine: e, desk: d, gate: { port: gate.port, proxy: `http://t@127.0.0.1:${gate.port}`, token: 't' } });
    const run = (line: string, g = f) => new Promise<{ stdout: string; stderr: string }>((ok) => execFile(g.wrap[0], [...g.wrap.slice(1), '/bin/sh', '-c', line], { cwd: space, env: { ...process.env, ...g.env }, encoding: 'utf8', timeout: 20000 }, (_e, stdout, stderr) => ok({ stdout, stderr })));   // async: the gate and its bridge answer from this process
    const got = await run(`node -e "const s=require('net').connect(${gate.port},'127.0.0.1');s.on('data',(b)=>{process.stdout.write(b);s.destroy()});s.on('error',(e)=>process.stdout.write(e.code))"; node -e "const s=require('net').connect(${desk.port},'127.0.0.1');s.on('data',()=>process.stdout.write('OPEN'));s.on('error',(e)=>process.stdout.write(' '+e.code))"`, g);
    assert.equal(got.stdout.trim(), 'in ECONNREFUSED', `the gate answers, the desk does not: ${got.stdout} ${got.stderr}`);
    console.log('LINUX WALL OK', JSON.stringify(inside.map((x) => [x.id, x.why])));
  } finally { for (const x of [engine, desk, gate, sock]) x.s.close(); }
});
