// Linux inside Windows (WSL2): what is Windows' own in there, so the fence can shut it. Read from WSL's source (github.com/microsoft/WSL, src/linux/init) on 2026-12-27. NOT PROVEN on a real one yet.
// Windows programs start from inside by a socket in /run/WSL, and the drives come by vsock; both are shut by bwrap.ts for every Linux (a /run of its own, seccomp.ts). Here: the folders.
import { readFileSync } from 'node:fs';

const read = (f: string) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
// BAKERY_WSL=1 plays it where it is not, for the trial. It can only shut more.
export const inWsl = (release = read('/proc/sys/kernel/osrelease')): boolean => /microsoft/i.test(release) || process.env.BAKERY_WSL === '1';
// Where Windows' files are: /mnt, where WSL puts the drives, its windows' sockets (/mnt/wslg) and what all its Linuxes share (/mnt/wsl), and every mount from Windows elsewhere (wsl.conf can move the drives).
export function windowsPlaces(mounts = read('/proc/self/mountinfo')): string[] {
  const at = mounts.split('\n').flatMap((l) => { const [head = '', tail = ''] = l.split(' - '), type = tail.split(' ')[0]!; return ['9p', 'drvfs', 'virtiofs'].includes(type) ? [head.split(' ')[4]!.replace(/\\([0-7]{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)))] : []; });
  return ['/mnt', ...new Set(at.filter((p) => p !== '/' && p !== '/mnt' && !p.startsWith('/mnt/')))];
}
