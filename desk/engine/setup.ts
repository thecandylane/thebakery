// Puts the fence on this machine's Paseo engine: node desk/engine/setup.ts [--home <Paseo's folder>] [--remove]. Run it again after an update of the Bakery; it changes only what is different.
// 1. Every project, space and chat folder there is today goes into the book as open: they stay as they are. Only what is not in the book is new, and new is fenced.
// 2. The plugin is copied beside the book and installed from there, so a moved or updated checkout never takes it away.
// 3. guard.sh goes in front of each agent program, in Paseo's own settings (agents.providers.<id>.command): the built-in ones and every one the owner added, such as Grok. One that is added later is
//    refused in a fenced space until this ran again (index.server.ts); the pane shows Update then.
// 4. Paseo's own tool create_workspace goes off for each of them, there too (server/place.ts).
// No agent is stopped or started by any of it.
import { execFile } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { trueTree } from '../../node/git.ts';
import { withoutTool } from './server/place.ts';
import { BUNDLED, CAN, defaultOf, deskOf, guardOf, paseoHome, PROGRAMS, readBook, real, settingsOf, unguarded, writeBook } from './server/fence.ts';

export const FILES = ['paseo-plugin.json', 'index.server.ts', 'server/fence.ts', 'server/record.ts', 'server/cut.ts', 'server/compact.ts', 'server/count.ts', 'server/doors.ts', 'server/gate.ts', 'server/script.ts', 'server/wall.ts', 'server/paths.ts', 'server/bwrap.ts', 'server/seccomp.ts', 'server/wsl.ts', 'server/plans.ts', 'server/model-door.ts', 'server/key-makers.json', 'server/keychain.ts', 'server/note.ts', 'server/setups.ts', 'server/place.ts', 'server/repo.ts', 'server/tls.ts', 'server/cards.ts', 'server/tools.ts', 'server/testgate.ts', 'server/testmachine.ts', 'server/testtool.ts', 'server/past.ts', 'server/sent.ts', 'server/keys.ts', 'server/auto.ts', 'server/tell.ts', 'server/flowtool.ts', 'server/doctool.ts', 'server/jobtool.ts', 'server/helpers.ts', 'server/launch.ts', 'server/small.ts', 'server/room.ts', 'server/limits.ts', 'server/mcp.ts', 'server/heavy.ts', 'server/holds.ts', 'server/sweep.ts', 'server/done.ts', 'server/memory.ts', 'server/book.ts', 'server/page.ts', 'server/check.ts', 'server/leftovers.ts', 'server/strays.ts', 'server/mark.ts', 'server/made.ts', 'server/redact.ts', 'server/spread.ts', 'server/outputs.ts', 'server/baker.ts', 'server/hands.ts'];
// The fence on this engine is from another version of the Bakery than this one, or a program was added since.
export const outdated = (home = paseoHome()): boolean => { const dir = join(home, 'bakery-fence'); return existsSync(dir) && (unguarded(home).length > 0 || [...FILES.map((f) => [f, join('plugin', f)]), ['guard.sh', 'guard.sh'], ['outside/git', 'outside/git']].some(([a, b]) => { try { return !readFileSync(join(import.meta.dirname, a!)).equals(readFileSync(join(dir, b!))); } catch { return true; } })); };
// What is said at the end. The book also holds the fenced folders.
export const isOn = (spaces: Record<string, { level: string }>): string => `The fence is on. ${Object.values(spaces).filter((s) => s.level === 'open').length} folders stay open; what is new is fenced.`;
export async function setup(o: { home?: string; remove?: boolean; desk?: { port: number; data: string } } = {}): Promise<string> {
  const home = o.home ? real(o.home) : paseoHome(), dir = join(home, 'bakery-fence'), plugin = join(dir, 'plugin'), guard = guardOf(home);
  const paseo = (...a: string[]) => new Promise<string>((done, fail) => execFile(process.env.PASEO_BIN || 'paseo', a, { env: { ...process.env, PASEO_HOME: home }, timeout: 90000, maxBuffer: 5e7 }, (e, out, err) => {
    if (!e) return done(out);
    const lines = String(err || out || e.message).trim().split('\n').map((s) => s.trim()).filter(Boolean);
    fail(new Error((lines.at(-1) || e.message).slice(0, 200)));
  }));
  const list = async (...a: string[]): Promise<any[]> => { const v = JSON.parse(await paseo(...a, '--json')); if (!Array.isArray(v)) throw new Error(`paseo ${a[0]} did not give a list`); return v; };
  const mine = async () => (await list('plugin', 'ls')).find((p) => p.id === 'bakery-fence'), has = !!await mine();
  // Paseo's own settings, changed in place: the file may hold keys, and those never go through a command line.
  const change = async (f: (c: any) => any) => {
    const file = join(home, 'config.json'), c = settingsOf(home), next = f(structuredClone(c));
    if (JSON.stringify(next) === JSON.stringify(c)) return;
    writeFileSync(file + '.fence', JSON.stringify(next, null, 2) + '\n', { mode: existsSync(file) ? statSync(file).mode & 0o777 : 0o600 }); renameSync(file + '.fence', file);
    await paseo('reload', '--home', home);
  };
  // The guard before each program, or gone again. A command of the owner's own stays, behind the guard.
  const guardAll = (on: boolean) => change((c) => {
    const all = withoutTool(c.agents?.providers ?? {}, false);
    for (const id of new Set([...Object.keys(PROGRAMS), ...Object.keys(BUNDLED), ...Object.keys(all)])) {
      const usual = defaultOf(id, all[id]);
      if (on && !usual && !Array.isArray(all[id]?.command)) continue;   // it starts the program of the one it extends, and that has the guard; or it comes from a plugin
      const now: string[] | undefined = Array.isArray(all[id]?.command) ? all[id].command : undefined, own = now?.[0] === guard ? now.slice(1) : now, { command: _gone, ...rest } = all[id] ?? {};
      const command = on ? [guard, ...(own ?? usual!)] : own && own.join() !== (PROGRAMS[id] ?? BUNDLED[id])?.join() ? own : null;
      if (command) all[id] = { ...rest, command }; else if (Object.keys(rest).length) all[id] = rest; else delete all[id];
    }
    return { ...c, agents: { ...c.agents, providers: withoutTool(all, on) } };
  });
  if (o.remove) { await guardAll(false); if (has) await paseo('plugin', 'remove', 'bakery-fence'); return 'The fence is off this engine. Its book stays.'; }
  if (!CAN) return 'No fence for this system yet';

  mkdirSync(join(plugin, 'server'), { recursive: true, mode: 0o700 });
  if (!readBook(home)) {
    const full = (p: unknown) => (typeof p === 'string' && p ? real(p.replace(/^~(?=\/|$)/, homedir())) : '');
    const [projects, spaces, agents] = await Promise.all([list('project', 'ls'), list('workspace', 'ls'), list('ls', '-a', '-g')]);
    const at = new Set([...projects.map((p) => full(p.path)), ...spaces.map((w) => full(w.cwd ?? w.path ?? w.directory)), ...agents.map((a) => full(a.cwd))].filter(Boolean));
    const git = (p: string, ...a: string[]) => new Promise<string>((done) => execFile('git', ['-C', p, ...a], { timeout: 10000 }, (_e, out) => done(String(out ?? ''))));
    // only true work trees (trueTree): one entered in the list by hand from a fence would become an open space
    const trees = await Promise.all([...at].map(async (p) => { const common = (await git(p, 'rev-parse', '--path-format=absolute', '--git-common-dir')).trim(); return common ? [...(await git(p, 'worktree', 'list', '--porcelain')).matchAll(/^worktree (.+)$/gm)].map((m) => real(m[1]!)).filter((t) => t === dirname(real(common)) || trueTree(real(common), t)) : []; }));
    const desk = o.desk ?? deskOf(null); at.add(real(join(desk.data, 'Baker')));   // the Baker works through the desk's own door
    writeBook(home, { v: 1, spaces: Object.fromEntries([...new Set([...at, ...trees.flat()])].sort().map((p) => [p, { level: 'open' as const }])), desk });
  }
  let fresh = !has;
  for (const f of FILES) { const from = join(import.meta.dirname, f), to = join(plugin, f); if (!existsSync(to) || !readFileSync(from).equals(readFileSync(to))) { copyFileSync(from, to); fresh = true; } }
  copyFileSync(join(import.meta.dirname, 'guard.sh'), guard); chmodSync(guard, 0o700);
  // git for the engine itself (outside/git), where no fence writes: its login job may put this folder first on Paseo's PATH
  mkdirSync(join(home, 'bakery-fence', 'outside'), { recursive: true, mode: 0o700 }); copyFileSync(join(import.meta.dirname, 'outside', 'git'), join(home, 'bakery-fence', 'outside', 'git')); chmodSync(join(home, 'bakery-fence', 'outside', 'git'), 0o700);
  // Paseo starts with all plugins off. Switching that on would also start others that wait behind it: those are the owner's to decide on.
  await change((c) => {
    if (c.pluginsEnabled === true) return c;
    const others = Object.entries<any>(c.plugins ?? {}).filter(([id, x]) => id !== 'bakery-fence' && x?.enabled !== false).map(([id]) => id);
    if (others.length) throw new Error(`Paseo's plugins are off. Switched on, these start too: ${others.join(', ')}. Disable them or switch plugins on first`);
    return { ...c, pluginsEnabled: true };
  });
  if (!has) await paseo('plugin', 'install', plugin); else if (fresh) await paseo('plugin', 'reload', 'bakery-fence');
  if ((await mine())?.enabled === false) await paseo('plugin', 'enable', 'bakery-fence');
  const p = await mine(); if (p?.status !== 'running') throw new Error(`Paseo did not load the fence: ${String(p?.error ?? p?.status ?? 'no answer').split('\n').at(-1)!.slice(0, 200)}`);
  await guardAll(true);
  return isOn(readBook(home)!.spaces);
}
if (import.meta.main) {
  const i = process.argv.indexOf('--home');
  setup({ home: i > 0 ? process.argv[i + 1] : undefined, remove: process.argv.includes('--remove') }).then(console.log, (e) => { console.error(e.message); process.exitCode = 1; });
}
