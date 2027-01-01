// The wall of a fence, by system: what keeps a process in. fence.ts says what is shut and what is open, and the wall builds that.
//   macOS: Seatbelt (sandbox-exec), in fence.ts. Linux, WSL2 included: bubblewrap (bwrap.ts), in user and network namespaces of its own. Nothing else, native Windows included.
// No working wall means no start (the owner's yes, 2026-12-26): why is the sentence a refused start shows, '' when the wall works here.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export type WallKind = 'seatbelt' | 'bwrap' | '';
export interface Wall { kind: WallKind; why: string; bin: string }

// The sentences the owner reads when nothing may start. Each says why and what to do.
export const NO_BOOK = 'Not started: no fence here yet. Press Set up in the Fence pane.';
export const NO_BOOK_THERE = 'Not started: no fence on that machine yet. Set it up there.';
export const NO_BWRAP = 'Not started: install bubblewrap first.';
export const NO_USERNS = 'Not started: this Linux blocks the fence. Allow user namespaces.';
export const NO_WINDOWS = 'Not started: on Windows, run The Bakery inside WSL2.';
export const NO_SYSTEM = 'Not started: no fence for this system.';

// The first is the installer's (desk/linux/bakery.sh): the system's own bwrap by a path that has an AppArmor profile, where Ubuntu lets no other program make a user namespace with rights in it.
export const BWRAPS = ['/opt/bakery/bin/bwrap', '/usr/bin/bwrap', '/usr/local/bin/bwrap', '/bin/bwrap'];
// Whether bwrap can make the namespaces it needs here, tried for real: a container's seccomp, Ubuntu's AppArmor rule or a sysctl can each forbid them.
export const tries = (bin: string): boolean => spawnSync(bin, ['--unshare-user', '--disable-userns', '--unshare-net', '--unshare-pid', '--die-with-parent', '--ro-bind', '/', '/', '--proc', '/proc', '--', '/bin/true'], { timeout: 10000, stdio: 'ignore' }).status === 0;

export function wallOf(platform: string = process.platform, found: (p: string) => boolean = existsSync, works: (bin: string) => boolean = tries): Wall {
  if (platform === 'darwin') return { kind: 'seatbelt', why: '', bin: '/usr/bin/sandbox-exec' };
  if (platform === 'linux') {
    const bin = BWRAPS.find(found);
    if (!bin) return { kind: 'bwrap', why: NO_BWRAP, bin: '' };
    return { kind: 'bwrap', why: works(bin) ? '' : NO_USERNS, bin };
  }
  return { kind: '', why: platform === 'win32' ? NO_WINDOWS : NO_SYSTEM, bin: '' };
}
