// The engine the installed Mac app brought here itself (engine-get.ts), for who has no Paseo: <data>/engine/<id>, and "current", a link to the one in use. envOf (mac/place.mjs) names the folder, last on the PATH.
// The person's own Paseo always goes first. Both keep their chats in one folder, and Paseo lets only one engine run on a folder: a second start says "already running" and ends. So they cannot fight. Once a Paseo of theirs is here,
// ours is not started any more; it works on until it stops, and then its folder goes.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { getEngine, idOf, type Get } from './engine-get.ts';
import { backState, dropState, keepState } from './engine-state.ts';

export interface OwnNeed {
  dir: string; home: string; lock: string; node: string; path: string; apps: string[]; from?: string;
  env(): NodeJS.ProcessEnv;                 // what the engine starts with
  idle(): Promise<boolean>;                 // no agent works, so the engine may be stopped for a new one
  begin(): void;                            // it is there now: start it
  get?(o: Get): Promise<void>; call?(bin: string, args: string[], env: NodeJS.ProcessEnv): Promise<string>;   // a check has its own
}
const paseo = (bin: string, args: string[], env: NodeJS.ProcessEnv): Promise<string> => new Promise((ok, no) => execFile(bin, args, { env, timeout: 90000 }, (e, out, err) => (e ? no(new Error(String(err).trim().split('\n').at(-1) || e.message)) : ok(out))));
const same = (a: string, b: string): boolean => { try { return realpathSync(a) === realpathSync(b); } catch { return a === b; } };
// A Paseo the person has: its command in one of these folders, or its app
export const theirs = (path: string, apps: string[], ours = ''): boolean => path.split(delimiter).some((d) => d && d !== join(ours, 'current/bin') && existsSync(join(d, 'paseo'))) || apps.some((d) => existsSync(join(d, 'Paseo.app')));

export function ownEngine(o: OwnNeed) {
  const id = idOf(o.lock), link = join(o.dir, 'current'), get = o.get ?? getEngine, bin = join(link, 'bin/paseo');
  const at = (): string => { try { const to = readlinkSync(link); return existsSync(join(link, 'bin/paseo')) ? to : ''; } catch { return ''; } };
  const has = () => theirs(o.path, o.apps, o.dir), call = (...a: string[]) => (o.call ?? paseo)(bin, a, o.env());
  const point = (to: string) => { rmSync(`${link}.new`, { force: true }); symlinkSync(to, `${link}.new`); renameSync(`${link}.new`, link); };
  const bring = (step?: (of: number) => void) => { mkdirSync(o.dir, { recursive: true, mode: 0o700 }); return get({ lock: o.lock, to: join(o.dir, id), node: o.node, ...(o.from ? { from: o.from } : {}), ...(step ? { step } : {}) }); };
  // Whether the engine that runs is ours: it runs on the app's Node. One that cannot be asked may be, and then nothing is taken away.
  const runs = async (): Promise<boolean> => { try { const s = JSON.parse(await call('daemon', 'status', '--json')); return s.localDaemon === 'running' && same(String(s.daemonNode), o.node); } catch { return true; } };
  let now: { of: number; error?: unknown } | null = null, busy = false, bad = false;
  return {
    theirs: has, mine: () => !has() && !!at(),
    how: () => now,
    // Pressed: it is fetched, or goes on where it broke off
    start(): void {
      if ((now && !now.error) || has() || at()) return;
      const me: { of: number; error?: unknown } = now = { of: 0 };
      void bring((of) => { me.of = of; }).then(() => { point(id); now = null; o.begin(); }).catch((e) => { me.error = e; });
    },
    // Now and then, and as the desk starts: a new release's engine comes beside the old one, and takes over while no agent works. One that does not start is taken back until the next start of the desk,
    // and the old one gets its chats back as they were (engine-state.ts). Yes: nothing is left to do.
    async tend(): Promise<boolean> {
      if (busy || (now && !now.error)) return false; const was = at(); if (!existsSync(o.dir) || (!was && !has())) return true;   // half fetched: it waits for the press
      busy = true;
      try {
        if (has()) { if (was && await runs()) return false; rmSync(o.dir, { recursive: true, force: true }); return true; }
        if (was !== id) {
          if (bad) return true; await bring(); if (!await o.idle()) return false;
          const on = await runs(), swap = async (to: string) => { point(to); if (on) await call('daemon', 'start', '--timeout', '60', '--json'); };
          if (on) await call('daemon', 'stop', '--json');
          try { if (on) keepState(o.home); await swap(id); } catch (e) { bad = true; await call('daemon', 'stop', '--json').catch(() => {}); if (on) backState(o.home); await swap(was); throw e; }
          dropState(o.home);
        }
        for (const f of readdirSync(o.dir)) if (f !== id && f !== 'current') rmSync(join(o.dir, f), { recursive: true, force: true });
        return true;
      } finally { busy = false; }
    },
  };
}
export type Own = ReturnType<typeof ownEngine>;
