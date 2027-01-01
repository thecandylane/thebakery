// Starting the door container, and keeping what it wrote. The desk starts one only after the owner has proved the click.
// A check calls it, on a practice target, and only after the scope is complete.
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Scope } from '../client/lab-types.ts';
import { docker } from './lab-net.ts';
import { cacheOf } from '../desk/engine/server/paths.ts';
import { gap } from './lab-scope.ts';
import type { Store } from './lab-store.ts';

export interface Held {
  name: string;
  stop(): Promise<void>;   // the run ended, or it was stopped: the container is removed
  drop(): void;            // the desk died: the beat file stops being written, and the container exits on its own
  logs(): Promise<string>;
  beat: string;             // the file the door watches; when it stops changing the door exits
}

const beatDir = (name: string): string => cacheOf(`bakery-door-${name}`);
// Whether some desk of this machine is keeping that door open right now: its beat was written a moment ago.
export function beating(name: string, now = Date.now()): boolean { try { return now - statSync(join(beatDir(name), 'live')).mtimeMs < 5000; } catch { return false; } }

async function missing(name: string): Promise<boolean> {
  const s = await docker(['ps', '-aq', '--filter', `name=${name}`]).catch(() => '');
  return !s.split('\n').some((x) => x.trim());
}

// Throws the scope's gap before it asks Docker for anything. The beat is a file, not a token and not a published port.
// The file is readable by the door's user: it holds a timestamp, nothing else. The door exits when the bytes stop changing.
export function doorEnv(scope: Scope, o: { practice?: boolean } = {}): string[] {
  const ports = scope.ports?.length ? scope.ports.join(',') : '80,443';
  const env = [`DOOR_HOSTS=${scope.hosts.join(',')}`, `DOOR_RATE=${scope.rate}`, `DOOR_PORTS=${ports}`, `DOOR_UNTIL=${scope.to}`, `TZ=${Intl.DateTimeFormat().resolvedOptions().timeZone}`, 'DOOR_PORT=8080', 'DOOR_BEAT_FILE=/beat/live', 'HOME=/tmp'];
  if (o.practice) env.push('DOOR_PRACTICE=1');
  return env;
}
export async function openDoor(scope: Scope, day: string, o: { name: string; image: string; front: string; dns?: string; nets?: string[]; practice?: boolean }): Promise<Held> {
  const why = gap(scope, day); if (why) throw new Error(why);
  const at = JSON.parse(await docker(['network', 'inspect', '--format', '{{json .IPAM.Config}}', o.front])).map((c: { Subnet?: string }) => c.Subnet ?? '').find((x: string) => /^\d+\./.test(x));
  if (!at) throw new Error('The network of the run has no addresses');
  const dir = beatDir(o.name), file = join(dir, 'live');
  mkdirSync(dir, { recursive: true, mode: 0o755 });
  const write = () => writeFileSync(file, String(Date.now()), { mode: 0o644 });
  write();
  const env = [...doorEnv(scope, o), `DOOR_NET=${at}`].flatMap((e) => ['-e', e]);
  try { await docker(['run', '-d', '--rm', '--name', o.name, '--network', o.front, '--network-alias', 'door', ...(o.dns ? ['--dns', o.dns] : []), '--dns-search', '.',
    '--pull', 'never', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--restart', 'no', '--read-only', '--tmpfs', '/tmp:rw,noexec,nosuid,size=16m',
    '--user', 'node', '--pids-limit', '64', '--memory', '128m', '--label', 'bakery.door=1', '--label', `bakery.lab=${o.name}`,
    '-v', `${dir}:/beat:ro`, ...env, o.image], { wait: 60000 }); } catch (e) { rmSync(dir, { recursive: true, force: true }); throw e; }
  const beat = setInterval(write, 400);
  let dropped = false;
  const drop = () => { if (dropped) return; dropped = true; clearInterval(beat); };
  const gone = async (ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await missing(o.name)) return true; const { promise, resolve } = Promise.withResolvers<void>(); setTimeout(resolve, 200); await promise; }
    return false;
  };
  try {
    for (const n of o.nets ?? []) await docker(['network', 'connect', n, o.name]);
    if (await missing(o.name)) throw new Error('The door did not stay up');
    return {
      name: o.name, beat: file, drop, gone,
      async stop() { drop(); await docker(['rm', '-f', o.name], { wait: 20000 }).catch((e: Error) => { if (!/no such container|not found/i.test(e.message)) throw e; }); rmSync(dir, { recursive: true, force: true }); if (!await gone(5000)) throw new Error('The door did not close'); },
      logs: () => docker(['logs', o.name], { wait: 10000 }),
    };
  } catch (e) {
    drop();
    await docker(['rm', '-f', o.name], { wait: 20000 }).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
    throw e;
  }
}

// What the door wrote, sealed like any other run. A report is not a submission: this only writes a file on this machine.
export function keepEvidence(s: Store, id: string, by: string, log: string) {
  const text = log.endsWith('\n') ? log : `${log}\n`;
  return s.write(id, { kind: 'outside', at: new Date().toISOString(), ok: true, title: 'Outside door', meta: { by } }, { 'door.jsonl': text });
}
