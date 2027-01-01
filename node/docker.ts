// The docker command of this machine and whose engine it may talk to. A Mac with two accounts can have one account's `docker` pointing at the other's engine (/var/run/docker.sock links
// to whoever started it last), so nobody here trusts the current context: DOCKER_HOST and every context are looked at, only a socket this user owns is used, and it is named on every call (DOCKER_HOST).
// Used by desk/containers.ts (what runs in a space) and node/lab-net.ts (the labs).
import { execFile } from 'node:child_process';
import { realpath, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

export const command = (): string => process.env.DESK_DOCKER || 'docker';   // another command, for a check
const DIRS = ['/opt/homebrew/bin', '/usr/local/bin', join(homedir(), '.orbstack/bin'), '/usr/bin'];   // the app starts with a short PATH
const plain = (): NodeJS.ProcessEnv => { const { DOCKER_HOST: _h, DOCKER_CONTEXT: _c, ...rest } = process.env; return { ...rest, PATH: [process.env.PATH ?? '', ...DIRS].filter(Boolean).join(delimiter), DOCKER_CLI_HINTS: 'false' }; };
const ran = (args: string[], env: NodeJS.ProcessEnv, timeout: number): Promise<{ ok: boolean; out: string; none: boolean }> => new Promise((done) => execFile(command(), args, { timeout, env }, (e, out) => done({ ok: !e, out, none: (e as NodeJS.ErrnoException)?.code === 'ENOENT' })));

// The socket behind an address, or '' when it is not a socket of this user's (another account's, another machine's, gone). On Linux root's is everybody's.
export async function mine(endpoint: string, uid = process.getuid?.() ?? -1): Promise<string> {
  if (!endpoint.startsWith('unix://')) return '';
  try { const at = await realpath(endpoint.slice(7)), s = await stat(at); return s.isSocket() && (s.uid === uid || (process.platform === 'linux' && s.uid === 0)) ? at : ''; } catch { return ''; }
}
export interface Engine { sock: string; why: string }
let at = 0, now: Promise<Engine> | null = null;
async function find(): Promise<Engine> {
  const r = await ran(['context', 'ls', '--format', 'json'], plain(), 15000);
  if (r.none) return { sock: '', why: 'Docker is not installed' };
  const all = r.out.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).sort((a, b) => +!!b.Current - +!!a.Current);
  for (const at of [process.env.DOCKER_HOST, ...all.map((c) => c.DockerEndpoint)]) {
    const sock = await mine(String(at ?? ''));
    if (sock && (await ran(['version', '--format', '{{.Server.Version}}'], { ...plain(), DOCKER_HOST: `unix://${sock}` }, 5000)).ok) return { sock, why: '' };
  }
  return { sock: '', why: 'No container engine runs' };
}
export const engine = (): Promise<Engine> => { if (!now || Date.now() - at > 10000) { at = Date.now(); now = find(); } return now; };
// What a docker command is started with, so that it talks to this user's engine and no other; with none of it, nothing is started.
export async function dockerEnv(more: Record<string, string> = {}): Promise<NodeJS.ProcessEnv> {
  const e = await engine(); if (!e.sock) throw new Error(e.why);
  return { ...plain(), ...more, DOCKER_HOST: `unix://${e.sock}` };
}
