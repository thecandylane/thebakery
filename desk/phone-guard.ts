// Whether the front of the phone (phone-front.ts) stands where nobody else can change it. Its page holds the phone's key to the MacBook, so whoever can write its code, its node, its data or a folder above them
// could act there. Looked at once, before it listens: owner, mode and access lists. What is wrong comes back in words; the front then does not start.
import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

export interface Place { code: string[]; data: string; owner?: number; me?: number }   // owner: who the code must belong to (root); a check has no root and names itself
const WRITES = /\b(write|append|delete|delete_child|add_file|add_subdirectory|writeattr|writeextattr|writesecurity|chown)\b/;

// The lines of an access list that give somebody something. Only ls can read them.
export function lists(paths: string[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i < paths.length; i += 200) {
    let at = '';
    for (const line of execFileSync('/bin/ls', ['-lden', ...paths.slice(i, i + 200)], { encoding: 'utf8', maxBuffer: 2e7 }).split('\n')) {
      const acl = /^ +\d+: (.* allow .*)$/.exec(line); if (acl) out.push([at, acl[1]!]); else if (line && !/^ +\d+: /.test(line)) at = line.slice(line.indexOf('/'));
    }
  }
  return out;
}

export function faults({ code, data, owner = 0, me = process.getuid!() }: Place): string[] {
  const bad: string[] = [], seen: string[] = [], say = (path: string, why: string) => { bad.push(`${path} ${why}`); };
  const look = (path: string, may: number[], shut: number) => {
    const s = lstatSync(path); seen.push(path);
    if (s.isSymbolicLink()) say(path, 'is a link'); else if (!may.includes(s.uid)) say(path, 'belongs to another account'); else if (s.mode & shut) say(path, shut === 0o022 ? 'can be written by others' : 'is open to others');
    return s;
  };
  const above = (path: string) => { for (let d = dirname(path); ; d = dirname(d)) { look(d, [0, owner], 0o022); if (d === dirname(d)) return; } };
  const inside = (path: string, may: number[]) => { if (look(path, may, 0o022).isDirectory()) for (const f of readdirSync(path)) inside(join(path, f), may); };
  const own = (path: string, f: () => void) => { try { if (realpathSync(path) !== path) say(path, 'is reached through a link'); else { above(path); f(); } } catch (e) { say(path, (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'is not there' : 'cannot be looked at'); } };
  for (const c of code) own(c, () => inside(c, [owner]));
  own(data, () => { if (look(data, [me], 0o077).isDirectory()) for (const f of readdirSync(data)) inside(join(data, f), [me, 0]); else say(data, 'is not a folder'); });
  try { for (const [path, line] of seen.length ? lists([...new Set(seen)]) : []) if (path.startsWith(data) || WRITES.test(line)) say(path, `has an access list that lets others in: ${line}`); } catch { bad.push('The access lists cannot be read'); }
  return [...new Set(bad)];
}
