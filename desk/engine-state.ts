// What Paseo knows of its chats, projects and settings, kept for the minute in which a new version of it starts for the first time. A newer one may move it: 0.23 takes the chats and the spaces out of their files into
// paseo.db and renames the files, and 0.22, started again on that, shows no chat and says nothing. So when the new one does not start, the old one gets all back as it was (engine-own.ts, linux/bakery.sh).
// Only for that minute. Once the new one works, what it wrote is the truth, and there is no way back to the one before without losing chats.
// node engine-state.ts keep|back|drop <home>, while no engine runs on that home. It imports nothing of ours.
import { constants, cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Read in Paseo 0.22.3 and 0.23.2. Not here: work trees, uploads, models, logs and the fence's own folder, which no version moves.
const STATE = ['agents', 'agent-requests', 'agent-timelines', 'config.json', 'creations', 'finish-subscriptions.json', 'paseo.db', 'paseo.db-shm', 'paseo.db-wal', 'plugin-data', 'plugin-settings', 'projects', 'schedules'];
const gone = (p: string) => rmSync(p, { recursive: true, force: true }), boxOf = (home: string) => join(home, 'before-update'), moved = (n: string) => `${n}.migrated`;

export const dropState = (home: string): void => gone(boxOf(home));
// On the Mac a copy takes no room until one of the two changes. The list is written last: a box without it is half a copy, and is never put back.
export function keepState(home: string): void {
  const box = boxOf(home), had = STATE.filter((n) => existsSync(join(home, n)));
  gone(box); mkdirSync(box, { recursive: true, mode: 0o700 });
  try {
    for (const n of had) cpSync(join(home, n), join(box, n), { recursive: true, preserveTimestamps: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE });
    writeFileSync(join(box, 'list'), JSON.stringify([...had, ...STATE.map(moved).filter((n) => existsSync(join(home, n)))]));
  } catch (e) { gone(box); throw e; }
}
export function backState(home: string): boolean {
  const box = boxOf(home); let had: string[]; try { had = JSON.parse(readFileSync(join(box, 'list'), 'utf8')); } catch { return false; }
  for (const n of STATE) { gone(join(home, n)); if (!had.includes(moved(n))) gone(join(home, moved(n))); if (had.includes(n)) renameSync(join(box, n), join(home, n)); }
  gone(box); return true;
}
if (import.meta.main) {
  const [what, home] = process.argv.slice(2); if (!home || !['keep', 'back', 'drop'].includes(what!)) { console.error('node engine-state.ts keep|back|drop <home>'); process.exit(2); }
  if (what === 'keep') keepState(home); else if (what === 'back') backState(home); else dropState(home);
}
