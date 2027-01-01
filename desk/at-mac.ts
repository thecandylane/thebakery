// Whether somebody uses this Mac, in any app: the time since the last key or pointer, and whether the screen is locked. macOS tells both to anyone, with no permission to ask for.
// null: macOS did not say, or this is no Mac. Then only the desk's own page speaks for the owner (phone-push.ts).
import { execFile } from 'node:child_process';

export interface Use { idle: number; locked: boolean }   // idle in ms
type Run = (args: string[]) => Promise<string>;
const ioreg: Run = (args) => new Promise((done, fail) => { execFile('/usr/sbin/ioreg', args, { timeout: 3000, maxBuffer: 16e6 }, (e, out) => (e ? fail(e) : done(out))); });

export async function macUse(run: Run = ioreg): Promise<Use | null> {
  const [hid, root] = await Promise.all([run(['-c', 'IOHIDSystem', '-r', '-d', '1']), run(['-n', 'Root', '-r', '-d', '1'])].map((p) => p.catch(() => '')));
  const ns = /"HIDIdleTime" = (\d+)\s*$/m.exec(hid!)?.[1]; if (!ns) return null;
  return { idle: Number(ns) / 1e6, locked: /"IOConsoleLocked" = Yes\s*$/m.test(root!) };   // a lock nobody can read is no lock: two minutes without a key say the same
}
