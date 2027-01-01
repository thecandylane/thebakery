// Where this system keeps the Bakery's things, and who starts and stops the engine here. The one place for it: no other file of the core names a folder of macOS or launchctl for this.
// On the Mac nothing is another than it was. On Linux: ~/.local/share and ~/.cache, never by XDG_*, since a fence gives a program a cache folder of its own and both sides must mean the same one.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const MAC = process.platform === 'darwin';
// The desk's own files: chats' uploads, terminal output, its key
export const deskData = (mac = MAC): string => join(homedir(), mac ? 'Library/Application Support/Bakery Desk/server' : '.local/share/bakery-desk/server');
export const cacheOf = (name: string, mac = MAC): string => join(homedir(), mac ? 'Library/Caches' : '.cache', name);
// A server where systemd runs the engine and this desk (desk/linux/bakery.sh sets it): both come back by themselves, so nothing here starts a second one beside them.
export const SERVICE = process.env.BAKERY_SERVICE === '1';
export type Run = [string, string[]];
const paseo = () => process.env.PASEO_BIN || 'paseo';
// How the desk wakes an engine that does not answer. null: it is not the desk's to start.
// Where macOS itself starts the engine at login (engine/dev.bakery.engine.plist in ~/Library/LaunchAgents), it is asked for that one: a second start beside it would take its place, and the engine would belong to the desk.
export const engineJob = (): boolean => !process.env.DESK_TEST && process.env.BAKERY_OWN_ENGINE !== '1' && existsSync(join(homedir(), 'Library/LaunchAgents/dev.bakery.engine.plist'));
export const engineStart = (job = engineJob(), service = SERVICE): Run | null => (service ? null : job ? ['launchctl', ['kickstart', `gui/${process.getuid!()}/dev.bakery.engine`]] : [paseo(), ['daemon', 'start', '--timeout', '60', '--json']]);
// Under systemd it is only stopped: systemd starts it again. A restart by Paseo itself would leave one that systemd does not know.
export const engineRestart = (service = SERVICE): Run => [paseo(), ['daemon', service ? 'stop' : 'restart', '--json']];
