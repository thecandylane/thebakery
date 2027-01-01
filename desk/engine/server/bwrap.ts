// The Linux wall of a fence (wall.ts), WSL2 included: bubblewrap, in user, pid, ipc and network namespaces of its own. The same doors as Seatbelt's fence (fence.ts), built another way:
//   - the whole system is read only (--ro-bind / /), and only the space's own folders are written (--bind), as on the Mac;
//   - a shut folder gets an empty folder of mode 0111 put over it, so nothing in it is listed or read, and a folder that is open again inside it (a work tree in the engine's folder) is
//     still reached; a shut file gets an empty file of mode 000 over it. No process inside has a capability to get past either;
//   - no program inside makes a user namespace of its own (--disable-userns, bubblewrap 0.8 and later): with one it would have rights in the kernel that an ordinary user has not;
//   - /tmp, /run and /dev/shm are its own and empty: no socket of this machine's (Docker, D-Bus, an ssh agent) is in reach, and the network namespace has no way out at all,
//     abstract sockets included. Only the gate is reached: a small bridge inside listens on its port and passes each connection out by a unix socket, to the gate on the host.
//   - a filter on system calls (seccomp.ts) shuts vsock, which no namespace holds, and io_uring, which would go round the filter. bwrap reads it from file 9, which a shell opens before it becomes bwrap;
//   - in WSL2 (wsl.ts) the Windows drives and all else under /mnt are empty in here, and no space may lie there, nor a folder an agent writes: Windows takes HOOKS for hooks, so what is only read by name could be written.
// The way of it (namespaces, veils over what is shut, a unix socket into the network namespace) follows Anthropic's sandbox-runtime (Apache-2.0), read on 2026-12-26; no code of it is copied.
// Not as on the Mac yet: Grok gets no home of its own here, Codex's chat folders are listed, the Oh My Pi model door is shut, and no port of this machine is open to its own servers.
import { chmodSync, closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createConnection, createServer, type Server } from 'node:net';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { accountDirs, AGENTS, fillBin, guardOf, real, scratchOf, SECRET_DIRS, wide, type Fence, type Want } from './fence.ts';
import { ownDirs, plansFor } from './plans.ts';
import { HEAVY, HEAVY_LOCK } from './heavy.ts';
import { script } from './script.ts';
import { filterOf } from './seccomp.ts';
import { inWsl, windowsPlaces } from './wsl.ts';

// Inside: listens on the gate's port of its own loopback, passes each connection to the unix socket, and runs the command; its end is the command's.
const BRIDGE = `const net = require('node:net'), { spawn } = require('node:child_process'), [sock, port, , cmd, ...args] = process.argv.slice(1);
const s = net.createServer((c) => { const u = net.connect(sock); c.pipe(u).pipe(c); c.on('error', () => u.destroy()); u.on('error', () => c.destroy()); });
s.on('error', (e) => { process.stderr.write('The fence\\'s bridge to the gate did not start: ' + e.message + '\\n'); process.exit(126); });
s.listen(Number(port), '127.0.0.1', () => { const k = spawn(cmd, args, { stdio: 'inherit' }); for (const g of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(g, () => k.kill(g));
  k.on('error', (e) => { process.stderr.write(e.message + '\\n'); process.exit(127); }); k.on('exit', (c, g) => process.exit(g ? 128 : c ?? 0)); });`;
// On the host: one unix socket for each space's gate, in its own scratch folder, that passes each connection to the gate's port. It lives as long as the engine.
const bridges = new Map<string, Server>();
function bridge(sock: string, port: number): void {
  if (bridges.has(sock)) return;
  rmSync(sock, { force: true });
  const s = createServer((c) => { const t = createConnection({ host: '127.0.0.1', port }); c.pipe(t).pipe(c); c.on('error', () => t.destroy()); t.on('error', () => c.destroy()); });
  s.on('error', (e) => { bridges.delete(sock); console.error('the fence\'s bridge to the gate:', e.message); });   // the launch then reaches no gate, and nothing else either
  s.listen(sock); s.unref(); bridges.set(sock, s);
}

// The veils of the launch before: each folder is opened to its owner first, or it could not be taken away
export function unveil(veils: string): void {
  try { for (const n of readdirSync(veils)) try { chmodSync(join(veils, n), 0o700); } catch { /* gone */ } } catch { /* none yet */ }
  execFileSync('rm', ['-rf', '--', veils], { stdio: 'ignore' });   // not Node's: a program that still runs may write in a veil of its own (it can chmod it), and rm goes through no link that is swapped in meanwhile
}
const git = (cwd: string) => { try { return execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim(); } catch { return ''; } };
const under = (p: string, d: string) => p === d || p.startsWith(d + '/');
// What a pattern of fence.ts's lists names that is there now: x, x/ a folder, x* everything that starts so. x/*/y/ is left out.
const named = (d: string, n: string): string[] => {
  if (n.includes('/*/')) return [];
  if (n.endsWith('*')) { const at = join(d, n.slice(0, -1)), dir = dirname(at), pre = basename(at); try { return readdirSync(dir).filter((x) => x.startsWith(pre)).map((x) => join(dir, x)); } catch { return []; } }
  const p = join(d, n.replace(/\/$/, '')); return existsSync(p) ? [p] : [];
};

// bin: where bwrap is (wall.ts). Pure but for the folders and files it makes in the space's scratch folder and the gate's bridge.
export function bwrapFence(w: Want, bin = '/usr/bin/bwrap', windows = inWsl() ? windowsPlaces() : []): Fence {
  const home = real(homedir()), cwd = real(w.cwd), root = real(w.root);
  if (wide(root)) throw new Error('This folder holds your whole home folder: a fence needs a project folder');
  if (SECRET_DIRS.some((n) => [root, cwd].includes(real(join(homedir(), n))))) throw new Error('This folder holds sign-ins: no space can be made of it');
  const common = git(cwd), gitDir = common ? real(resolve(cwd, common)) : '';
  const scratch = scratchOf(root), tmp = join(scratch, 't'), cache = join(scratch, 'c'), codex = join(cache, 'codex'), sbin = join(scratch, 'bin'), veils = join(scratch, 'veil');
  ownDirs(scratch, [tmp, codex, sbin, veils]);
  fillBin(sbin, { heavy: HEAVY });   // one test run or build at a time (heavy.ts); never away while another chat of the space starts
  // the veils: an empty folder of mode 0111 and an empty file of mode 000, made anew at each launch so nothing from inside lasts in them
  unveil(veils); mkdirSync(veils, { recursive: true, mode: 0o700 });
  const nothing = join(veils, 'file'); closeSync(openSync(nothing, 'w', 0o000));
  let n = 0;
  const veil = (p: string): string[] => {
    let s; try { s = statSync(p); } catch { return []; }
    if (!s.isDirectory()) return ['--ro-bind', nothing, p];
    const d = join(veils, String(++n)); mkdirSync(d, { mode: 0o111 }); return ['--bind', d, p];   // bwrap may still make the folders a later mount needs in it
  };
  const at = (names: string[]) => names.map((x) => real(join(home, x)));
  const mine = Object.entries(AGENTS).filter(([k]) => (w.agents ? w.agents.includes(k) : k !== 'omp' || existsSync(join(home, '.omp')))), others = Object.entries(AGENTS).filter((x) => !mine.some(([k]) => k === x[0]));
  const state = mine.flatMap(([, s]) => (s.own ? [] : at(s.dirs)));
  const roots = [...new Set([root, cwd, ...(gitDir ? [gitDir] : []), tmp, cache, ...state, ...(w.write ?? []).map(real)])].filter((p) => existsSync(p));
  const onWindows = (p: string) => windows.some((d) => under(p, d));
  const there = roots.find(onWindows);
  if (there) throw new Error(`Not started: ${there} is on a Windows drive, where the fence does not hold. Keep projects in Linux, such as ~/projects`);
  const filter = join(scratch, 'calls.bpf'); writeFileSync(filter + '.new', filterOf(), { mode: 0o600 }); renameSync(filter + '.new', filter);
  const shut = [...new Set([dirname(scratch), ...at(SECRET_DIRS), ...accountDirs(w.engine.home), real(w.engine.home), real(w.desk.data), dirname(real(w.desk.data)), ...(w.engine.socket ? [real(dirname(w.engine.socket))] : []),
    ...others.flatMap(([, s]) => [...at(s.dirs), ...s.prefixes.flatMap((p) => named(home, p + '*'))])])].filter((p) => !onWindows(p));   // what lies there is shut with all of it
  const kept = mine.flatMap(([, s]) => at(s.dirs).flatMap((d) => s.keep.flatMap((k) => named(d, k))));
  const own: string[] = [];   // each agent's own: what it writes where the rest is read, and the chats of this space only
  const here = [...new Set([cwd, w.cwd, root, w.root, ...(gitDir ? [dirname(gitDir)] : [])])];
  for (const [k, s] of mine) for (const d of at(s.dirs)) {
    for (const x of s.own ?? []) for (const p of named(d, x)) own.push('--bind', p, p);
    const [chats, name] = s.chats ?? [];
    if (chats && existsSync(join(d, chats))) {
      own.push(...veil(join(d, chats)));
      for (const c of [...new Set(here.flatMap((p) => [name!(p)].flat()))]) { const p = join(d, chats, c); mkdirSync(p, { recursive: true, mode: 0o700 }); own.push('--bind', p, p); }
    }
    for (const h of s.hide ?? []) for (const p of named(d, h)) own.push(...veil(p));
    if (k === 'codex') try { for (const x of readdirSync(d)) if (/\.sqlite/.test(x)) own.push(...veil(join(d, x))); } catch { /* none yet */ }
  }
  const plans = plansFor(home, scratch, w.agents);   // plans.ts: each folder is its own program's alone
  // The folders the next launch goes by are mounts of their own, as c and t are: the kernel renames and removes no mount, so none can become a link (on the Mac: file-write-unlink)
  own.push(...[codex, ...plans.dirs.filter((d) => !plans.shut.some((s) => under(d, s)))].flatMap((d) => ['--bind', d, d]), ...plans.reads.flatMap((p) => ['--ro-bind', p, p]), ...plans.shut.flatMap(veil));
  // The guard stands before each agent program, so it is read in here too, as on the Mac: that one file. Its folder gets a veil of its own, or the one made for the mount could be listed.
  const guard = guardOf(real(w.engine.home)), guarded = existsSync(guard) ? [...veil(dirname(guard)), '--ro-bind', guard, guard] : [];
  const sock = join(scratch, 'gate.sock');
  if (w.gate) bridge(sock, w.gate.port);
  if (!existsSync(HEAVY_LOCK)) try { closeSync(openSync(HEAVY_LOCK, 'a', 0o666)); } catch { /* heavy makes it */ }
  const args = ['/bin/sh', '-c', 'exec "$@" 9<"$0"', filter, bin, '--seccomp', '9', '--unsetenv', 'WSL_INTEROP', '--die-with-parent', '--unshare-user', '--disable-userns', '--unshare-pid', '--unshare-ipc', '--unshare-uts', '--unshare-net', '--unshare-cgroup-try',
    '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp', '--tmpfs', '/run', '--tmpfs', '/dev/shm',
    ...(existsSync('/var/run') && !lstatSync('/var/run').isSymbolicLink() ? ['--tmpfs', '/var/run'] : []),
    ...windows.filter((d) => existsSync(d)).flatMap((d) => ['--tmpfs', d]),
    ...shut.flatMap(veil),
    ...roots.flatMap((p) => ['--bind', p, p]),
    ...shut.filter((s) => roots.some((r) => under(s, r) && s !== r) && !roots.some((r) => under(r, s))).flatMap(veil),   // shut stays shut inside a space too, but for the space itself
    ...guarded,
    ...(w.reads ?? []).map(real).filter((p) => existsSync(p)).flatMap((p) => ['--ro-bind', p, p]),   // the skills of the owner's setup, and nothing beside them
    ...own,
    ...kept.flatMap((p) => ['--ro-bind', p, p]),
    ...(gitDir ? [...named(gitDir, 'hooks'), ...named(gitDir, 'config')].flatMap((p) => ['--ro-bind', p, p]) : []),
    ...(existsSync(join(cwd, '.git')) && !statSync(join(cwd, '.git')).isDirectory() ? ['--ro-bind', join(cwd, '.git'), join(cwd, '.git')] : []),
    ...(existsSync(HEAVY_LOCK) ? ['--bind', HEAVY_LOCK, HEAVY_LOCK] : []),
    '--ro-bind', sbin, sbin,   // its own bin (heavy), in the scratch folder
    ...(w.gate ? ['--ro-bind', sock, sock] : []),
    '--chdir', cwd, '--'];
  const proxy = w.gate?.proxy ?? '';
  return {
    scratch, bin: sbin,
    wrap: [...args, ...(w.gate ? script(BRIDGE, sock, String(w.gate.port), '--') : [])] as [string, ...string[]],
    env: { BAKERY_FENCE: 'fenced', BAKERY_FENCE_NET: 'own', PATH: [sbin, ...(process.env.PATH ?? '/usr/bin:/bin:/usr/sbin:/sbin').split(':').filter((d) => d && d !== sbin)].join(':'), TMPDIR: tmp + '/', CLAUDE_CODE_TMPDIR: tmp,
      npm_config_cache: join(cache, 'npm'), npm_config_userconfig: join(cache, 'npmrc'), BUN_INSTALL_CACHE_DIR: join(cache, 'bun'), XDG_CACHE_HOME: cache, PI_NATIVES_DIR: join(cache, 'omp'), CODEX_SQLITE_HOME: codex,
      PIP_CACHE_DIR: join(cache, 'pip'), GOCACHE: join(cache, 'go'), GOMODCACHE: join(cache, 'gomod'), CARGO_HOME: join(cache, 'cargo'),
      ...(mine.some(([k]) => k === 'omp') ? { OMP_DAEMON_DIR: join(cache, 'omp-run') } : {}),
      ...plans.env,
      HTTP_PROXY: proxy, HTTPS_PROXY: proxy, http_proxy: proxy, https_proxy: proxy, ALL_PROXY: proxy, all_proxy: proxy, NO_PROXY: 'localhost,127.0.0.1,::1', no_proxy: 'localhost,127.0.0.1,::1', NODE_USE_ENV_PROXY: '1' },
  };
}
