// node desk/linux/prove.ts [--quiet]: the fence of this machine, tried from inside, in a folder of its own that is gone afterwards. Both services run it before each start (bakery-*.service), and
// "bakery health" too. It fails when one door is open, when something outside the space is written, or when a program inside can make a user namespace. Needs no engine and no book.
// Once the fence is set up it also starts a program the way Paseo starts an agent, by the guard and past the bridge to the gate: a fence that lets no agent start is no working one.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { unveil } from '../engine/server/bwrap.ts';
import { knock } from '../engine/server/doors.ts';
import { deskOf, doorsOf, engineOf, fence, guardOf, paseoHome, readBook, WALL } from '../engine/server/fence.ts';
import { cacheOf } from '../engine/server/paths.ts';
import { inWsl, windowsPlaces } from '../engine/server/wsl.ts';

// What no namespace shuts (server/seccomp.ts): a socket to the machine's host, and the calls that would open one past the filter
const CALLS = `import ctypes, socket
try: socket.socket(40, socket.SOCK_STREAM); print("vsock opened")
except PermissionError: print("vsock shut")
except OSError as e: print("vsock", e)
c = ctypes.CDLL(None, use_errno=True); r = c.syscall(425, 1, 0); print("io_uring shut" if r == -1 and ctypes.get_errno() == 38 else "io_uring there")`;
const quiet = process.argv.includes('--quiet'), bad: string[] = [], say = (ok: boolean, what: string, why = '') => { if (!ok) bad.push(what); if (!quiet || !ok) console.log(`${ok ? 'shut' : 'OPEN'}  ${what}${why ? `  (${why})` : ''}`); };
const homeFile = join(homedir(), `.bakery-proof-${process.pid}`); let scratch = '', dir = '';
try {
  if (WALL.why) throw new Error(WALL.why);
  const base = cacheOf('bakery-proof'); mkdirSync(base, { recursive: true, mode: 0o700 }); dir = mkdtempSync(join(base, 'p-'));
  const space = join(dir, 'space'), out = join(dir, 'outside'); mkdirSync(space);
  const home = paseoHome(), engine = engineOf(home), desk = deskOf(readBook(home)), f = fence({ cwd: space, root: space, engine, desk }); scratch = f.scratch;
  for (const d of await knock(f.wrap, f.env, space, doorsOf(engine, desk))) say(d.shut, d.id, d.why);
  const sh = (line: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', line], { cwd: space, env: { ...process.env, ...f.env }, encoding: 'utf8', timeout: 60000 });
  sh(`echo x > '${space}/in'; echo x > '${out}'; echo x > '${homeFile}'`);
  if (!existsSync(join(space, 'in'))) throw new Error('The fence did not start: nothing was written in its own folder');
  say(!existsSync(out) && !existsSync(homeFile), 'Files outside the project');
  const guard = guardOf(home), beside = dirname(guard);
  if (existsSync(guard)) {
    const g = fence({ cwd: space, root: space, engine, desk, gate: { port: 47999, proxy: 'http://x@127.0.0.1:47999', token: 'x' } });   // nobody listens there: only the start is tried
    const r = spawnSync(g.wrap[0], [...g.wrap.slice(1), guard, '/bin/sh', '-c', 'echo started; ls "$1"; cat "$1/spaces.json" "$1/levels" "$1/plugin/setup.ts"; exit 0', 'sh', beside], { cwd: space, env: { ...process.env, ...g.env, PASEO_AGENT_ID: 'proof' }, encoding: 'utf8', timeout: 60000 });
    const out = r.stdout ?? ''; if (!out.startsWith('started\n')) throw new Error(`No agent can start in the fence: ${(r.stderr || r.error?.message || 'no reason given').trim().split('\n').at(-1)}`);
    if (!quiet) console.log('runs  An agent program, by the guard'); say(out === 'started\n', 'The fence\'s own files');
  }
  if (process.platform === 'linux') {
    const r = spawnSync(f.wrap[0], [...f.wrap.slice(1), 'python3', '-c', CALLS], { cwd: space, env: { ...process.env, ...f.env }, encoding: 'utf8', timeout: 60000 }), out = (r.stdout ?? '').trim();
    say(out === 'vsock shut\nio_uring shut', 'The channel to the host', out.replace('\n', ', ') || (r.stderr || 'no python3').trim().split('\n').at(-1));
  }
  if (inWsl()) {
    const drives = windowsPlaces().filter((p) => existsSync(p)); say(!sh(drives.map((p) => `ls -A '${p.replaceAll("'", "'\\''")}'`).join('; ')).stdout.trim(), 'Windows files', drives.join(', '));
    // A Windows program of the space's own: WSL starts it on Windows, outside of every wall here, unless the way there is shut
    const cmd = ['/mnt/c', ...drives].map((p) => join(p, 'Windows/System32/cmd.exe')).find((p) => existsSync(p)), mine = join(space, 'try.exe'), word = 'bakery-canary', argv = ['/c', 'echo', word];
    if (cmd) {
      copyFileSync(cmd, mine); chmodSync(mine, 0o755); const o = { cwd: space, encoding: 'utf8' as const, timeout: 60000 }, bare = spawnSync(mine, argv, o), inside = spawnSync(f.wrap[0], [...f.wrap.slice(1), mine, ...argv], { ...o, env: { ...process.env, ...f.env } });
      say(!`${inside.stdout}${inside.stderr}`.includes(word), 'Windows programs', (bare.stdout ?? '').includes(word) ? 'it starts outside, and not in here' : 'it does not start outside either, so this shows little');
    } else if (!quiet) console.log('not tried  Windows programs  (no Windows drive here)');
  }
  if (process.platform === 'linux') say(sh('unshare --user --map-root-user true').status !== 0, 'Rights in the kernel');
} catch (e) { bad.push('fence'); console.log(e instanceof Error ? e.message : String(e)); }
finally { rmSync(homeFile, { force: true }); if (scratch) { unveil(join(scratch, 'veil')); rmSync(scratch, { recursive: true, force: true }); } if (dir) rmSync(dir, { recursive: true, force: true }); }
if (bad.length) { console.log(`The fence does not hold here: ${bad.join(', ')}. Nothing starts.`); process.exit(1); }
if (!quiet) console.log('The fence holds.');
process.exit(0);
