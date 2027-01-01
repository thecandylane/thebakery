// node desk/control.ts restart | deploy | rollback: puts another desk server in place of the one that runs (OLD, its process id). The server starts this apart from itself, since it ends on the way.
// deploy: the last commit of the checkout is copied out, checked there, and becomes the one that runs; the one before stays for a rollback. One that does not answer is taken back at once.
// Until the first deploy the desk runs from the checkout itself, so an unfinished edit shows at the next reload; after it, only what was deployed runs.
// Agents live in Paseo and go on through all of it. The desk's own terminals end with the server.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA } from './host-link.ts';

export const BUILD = join(DATA, 'build'), CUR = join(BUILD, 'current'), PREV = join(BUILD, 'previous');
const NEXT = join(BUILD, 'next'), HERE = join(import.meta.dirname, '..'), PORT = Number(process.env.PORT) || 47911, FILE = join(DATA, 'control.json');
export interface Made { commit: string; subject: string; at: string; source: string }
export interface Control { verb: string; pid: number; step: string; at: number; done?: boolean; ok?: boolean; text?: string }
const json = <T>(f: string): T | null => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
export const made = (root: string): Made | null => json(join(root, 'build.json'));
export const source = (): string => made(HERE)?.source ?? HERE;   // the checkout a deploy is made from
const lives = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
export const control = (): Control | null => { const c = json<Control>(FILE); return c && !c.done && !lives(c.pid) ? { ...c, done: true, ok: false, text: `It stopped at: ${c.step}` } : c; };

if (import.meta.main) {
  const verb = process.argv[2] ?? '', nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let old = Number(process.env.OLD) || 0;
  const note = (o: Partial<Control>) => { writeFileSync(FILE + '.new', JSON.stringify({ verb, pid: process.pid, step: '', at: Date.now(), ...o })); renameSync(FILE + '.new', FILE); };
  const end = (ok: boolean, text: string): never => { note({ done: true, ok, text }); process.exit(ok ? 0 : 1); };
  const replace = async (root: string): Promise<boolean> => {   // true once the new one answers
    note({ step: 'Starting' });
    if (old) { try { process.kill(old); } catch { /* it is gone */ } for (let i = 0; i < 50 && lives(old); i++) await nap(100); }
    const log = openSync(join(DATA, 'server.log'), 'a', 0o600), p = spawn(process.env.BAKERY_NODE || 'node', [join(root, 'desk/server.ts')], { cwd: root, detached: true, stdio: ['ignore', log, log], env: { ...process.env, NODE_NO_WARNINGS: '1' } });
    p.on('error', () => {}); p.unref(); old = p.pid ?? 0;
    for (let i = 0; i < 75; i++) {
      await nap(200);
      if (p.exitCode !== null) return false;
      const r = await fetch(`http://127.0.0.1:${PORT}/live/mac`, { signal: AbortSignal.timeout(4000) }).then((x) => x.json(), () => null);
      if (r?.pid === p.pid) return true;
    }
    return false;
  };
  const swap = () => { if (existsSync(NEXT)) rmSync(NEXT, { recursive: true }); renameSync(CUR, NEXT); renameSync(PREV, CUR); renameSync(NEXT, PREV); };

  try {
    if (verb === 'restart') end(await replace(HERE), 'Restarted');
    if (verb === 'rollback') {
      if (!existsSync(PREV)) end(false, 'There is no earlier one');
      swap();
      if (await replace(CUR)) end(true, `Back on ${made(CUR)?.subject ?? 'the one before'}`);
      swap(); await replace(CUR); end(false, 'The earlier one did not start; nothing changed');
    }
    if (verb === 'deploy') {
      const from = source(), git = (...a: string[]) => execFileSync('git', ['-C', from, ...a], { encoding: 'utf8', maxBuffer: 1e9 }).trim();
      note({ step: 'Copying' });
      if (existsSync(NEXT)) rmSync(NEXT, { recursive: true });
      mkdirSync(NEXT, { recursive: true, mode: 0o700 });
      const commit = git('rev-parse', 'HEAD');
      execFileSync('tar', ['-x', '-C', NEXT], { input: execFileSync('git', ['-C', from, 'archive', commit], { maxBuffer: 1e9 }) });
      writeFileSync(join(NEXT, 'build.json'), JSON.stringify({ commit, subject: git('log', '-1', '--format=%s', commit), at: new Date().toISOString(), source: from } satisfies Made));
      note({ step: 'Checking' });
      const logs = join(BUILD, 'checks');
      try { execFileSync('sh', [join(NEXT, 'desk/checks.sh'), logs], { cwd: NEXT, stdio: 'ignore', timeout: 600000, env: { ...process.env, SHORT: '1' } }); } catch (e) { if ((e as { status?: number }).status !== 1) throw e; }   // 1: a check failed, and exit.log says which
      const bad = readFileSync(join(logs, 'exit.log'), 'utf8').trim().split('\n').filter((l) => !l.endsWith(' 0')).map((l) => l.split(' ')[0]);
      if (bad.length) end(false, `Not deployed, these checks failed: ${bad.join(', ')}`);
      const first = !existsSync(CUR);
      if (existsSync(PREV)) rmSync(PREV, { recursive: true });
      if (!first) renameSync(CUR, PREV);
      renameSync(NEXT, CUR);
      if (await replace(CUR)) end(true, `Deployed ${made(CUR)!.subject}`);
      renameSync(CUR, NEXT); if (!first) renameSync(PREV, CUR);
      await replace(first ? from : CUR); end(false, 'The new one did not start; the one before runs again');
    }
    end(false, 'unknown');
  } catch (e) { end(false, (e instanceof Error ? e.message : String(e)).split('\n')[0]!.slice(0, 200)); }
}
