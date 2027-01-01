// Takes the installed app away again: its server and shells, its fence in Paseo, its files. All of it goes to the Trash, so it can come back. Projects and Paseo's own chats stay.
// node remove.mjs --stop: only ends the server, for an update by Homebrew (the-bakery.rb).
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { other, serverAt } from './place.mjs';

const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const run = (file, args, env = process.env, timeout = 120000) => new Promise((done) => execFile(file, args, { env, timeout }, (e, out) => done({ ok: !e, out: String(out) })));
const lives = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const end = async (pid) => { try { process.kill(pid); } catch { return; } for (let i = 0; i < 50 && lives(pid); i++) await new Promise((r) => setTimeout(r, 100)); if (lives(pid)) try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ } };
const onOurs = async (node, env) => { try { const s = JSON.parse((await run('paseo', ['daemon', 'status', '--json'], env)).out); return s.localDaemon === 'running' && realpathSync(s.daemonNode) === realpathSync(node); } catch { return false; } };
export const stop = async (port) => { const s = await serverAt(port); if (s) await end(s.pid); };
// What the app and macOS keep for it, by its data folder and its id
export const placesOf = (at, home, id) => [at.data, ...(id ? [...['Caches', 'HTTPStorages', 'WebKit'].map((d) => join(home, 'Library', d, id)), join(home, 'Library/Preferences', `${id}.plist`), join(home, 'Library/Saved Application State', `${id}.savedState`)] : [])];

export async function remove({ at, home, bundle, trash, env = process.env, setup = join(import.meta.dirname, '../engine/setup.ts'), beside = other(home, at.files) }) {
  const node = env.BAKERY_NODE ?? process.execPath, its = { ...env, PATH: [env.PATH, env.BAKERY_PATH].filter(Boolean).join(':'), PASEO_HOME: at.paseo, NODE_NO_WARNINGS: '1' };
  const id = (await run('/usr/bin/plutil', ['-extract', 'CFBundleIdentifier', 'raw', join(bundle, 'Contents/Info.plist')])).out.trim(), fence = join(at.paseo, 'bakery-fence');
  const ours = !at.engine && json(join(fence, 'spaces.json'))?.desk?.data === at.files;
  // The fence first, while all is there: Paseo's settings start each agent through it, so its folder may only go once they do not.
  if (ours && !(await run(node, [setup, '--remove'], its)).ok) throw new Error('Open Paseo first, then try again.');
  await stop(at.port);   // before its engine: the server wakes an engine that does not answer
  // One that runs on the Node of this app ends too, whoever started it: that Node goes. A Paseo of the person's own runs on another
  if (at.engine || await onOurs(node, its)) await run('paseo', ['daemon', 'stop'], its);
  const shells = join(at.files, 'shells.sock'); if (existsSync(shells)) for (const pid of (await run('/usr/sbin/lsof', ['-t', '--', shells])).out.split('\n').map(Number).filter((p) => p > 1 && p !== process.pid)) await end(pid);
  const put = trash ?? (await import('electron')).shell.trashItem;
  // The fence's scratch folder is shared with another Bakery, where there is one
  for (const p of [...placesOf(at, home, id), ...(ours ? [fence] : []), ...(beside ? [] : [join(home, 'Library/Caches/bakery-fence')]), bundle]) if (existsSync(p)) await put(p);
  if (!env.DESK_TEST) await run('/usr/bin/security', ['delete-generic-password', '-s', 'The Bakery Safe Storage']);   // the one its own keys were locked with
}
if (import.meta.main && process.argv[2] === '--stop') { const p = json(join(homedir(), 'Library/Application Support/The Bakery/place.json')); if (p?.port) await stop(p.port); }
