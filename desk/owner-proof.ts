// The owner's proof that a click is theirs. The page never sends one: the server starts the helper and reads its exit code.
// A proof holds two hours for that one scope, in this process only. A restart ends it. Another scope asks again.
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Scope } from '../client/lab-types.ts';

export const HOLD_MS = 2 * 60 * 60 * 1000;
export const QUIET_MS = 30 * 1000;

export function scopeStamp(s: Pick<Scope, 'name' | 'permission' | 'hosts' | 'forbidden' | 'rate' | 'from' | 'to' | 'ports'>): string {
  return createHash('sha256').update(JSON.stringify({ name: s.name, permission: s.permission, hosts: [...s.hosts].map((h) => h.toLowerCase()).sort(), forbidden: s.forbidden, rate: s.rate, from: s.from, to: s.to, ports: s.ports ?? null })).digest('hex');
}
export function reasonOf(s: Pick<Scope, 'name' | 'hosts' | 'rate'>): string {
  return `Outside run: ${s.name}, ${s.hosts.join(', ')}, ${s.rate}/s`;
}
export const hashFile = (file: string): string => createHash('sha256').update(readFileSync(file)).digest('hex');

export interface Proved { scope: string; stamp: string; until: number }

export function makeProofs(now = () => Date.now()) {
  const held = new Map<string, Proved>();
  const quiet = new Map<string, number>();
  let asking: string | null = null;
  return {
    asking: () => asking,
    hold(id: string, stamp: string): Proved | null {
      const p = held.get(id);
      if (!p || p.stamp !== stamp || p.until <= now()) { if (p) held.delete(id); return null; }
      return p;
    },
    quiet(id: string): boolean { return (quiet.get(id) ?? 0) > now(); },
    begin(id: string): void { if (asking) throw new Error('A proof is already being asked'); asking = id; },
    end(id: string, ok: boolean, stamp: string): Proved | null {
      if (asking !== id) return null;
      asking = null;
      if (!ok) { quiet.set(id, now() + QUIET_MS); held.delete(id); return null; }
      const p = { scope: id, stamp, until: now() + HOLD_MS };
      held.set(id, p);
      return p;
    },
    // What one page may see: only the ids it is given, each with the stamp its scope has now. A proof for a scope that has changed is dropped here, not shown.
    view(own: Map<string, string>): { asking: string | null; holds: Proved[]; quiet: string[] } {
      return { asking: asking !== null && own.has(asking) ? asking : null, holds: [...own].flatMap(([id, stamp]) => this.hold(id, stamp) ?? []), quiet: [...own.keys()].filter((id) => this.quiet(id)) };
    },
    close(id: string): void { held.delete(id); },
  };
}

export function askOwner(bin: string, reason: string, wait = 120000): Promise<number> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, [reason], { stdio: ['ignore', 'ignore', 'pipe'] });
    const t = setTimeout(() => { p.kill(); resolve(1); }, wait);
    p.on('error', (e) => { clearTimeout(t); reject(e); });
    p.on('close', (c) => { clearTimeout(t); resolve(c ?? 1); });
  });
}

// How a program ended; -1 when it could not be started. Never waits for it: the desk goes on.
export const ran = (bin: string, args: string[], wait = 120000): Promise<number> => new Promise((done) => {
  const p = spawn(bin, args, { stdio: 'ignore', timeout: wait });
  p.on('error', () => done(-1)); p.on('close', (c) => done(c ?? -1));
});
// Build the helper once. Before each use the hash of that file must still match: a replaced binary is not run.
// Apple's own swiftc by its path, never the first one on the PATH. Without the developer tools that path is a stub that opens a window, so it is asked for first.
export async function prepareHelper(dir: string, src: string, swiftc = '/usr/bin/swiftc'): Promise<{ bin: string; hash: string } | { why: string }> {
  if (!existsSync(swiftc) || await ran('/usr/bin/xcode-select', ['-p'], 10000) !== 0) return { why: 'This Mac has no swiftc. An outside run stays off.' };
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const bin = join(dir, 'owner-proof');
  if (await ran(swiftc, ['-O', '-o', bin, src]) !== 0) return { why: 'The owner-proof helper did not build. An outside run stays off.' };
  const hash = hashFile(bin);
  writeFileSync(join(dir, 'hash'), hash, { mode: 0o600 });
  if (await ran(bin, ['--can'], 10000) !== 0) return { why: 'This Mac cannot ask the owner. An outside run stays off.' };
  return { bin, hash };
}

export function useHelper(bin: string, hash: string): string {
  let now = '';
  try { now = hashFile(bin); } catch { return 'The owner-proof helper is gone. An outside run stays off.'; }
  return now === hash ? '' : 'The owner-proof helper was changed. An outside run stays off.';
}
