// Programs a person signs in to with their own plan, and that keep every project's chats together in one folder of the home folder. In a fenced space each has a folder of its own instead (c/<cmd> in the space's
// scratch folder), with links to what it reads of the owner's, which is only read in here. No other program of the space reads that folder, nor does a shell. The owner's own folder stays shut (SECRET_DIRS).
// One row for each: both walls (fence.ts, bwrap.ts), the gate, the start and the tools go by it. A maker's terms are read before a row is added.
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, realpathSync, renameSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

export interface Plan {
  cmd: string;   // what is started; the row's own name is Paseo's name for it
  from: string;   // its folder in the home folder
  links: string[];   // what it reads there: settings, rules, skills, and the file with the sign-in, which is there only where it found no keychain. One in the login keychain is not reached from a fence (keychain.ts)
  args?: string;   // put after its own words, as the shell reads it; "$0" is its folder in this space
  env: (dir: string) => Record<string, string>;
  allow: string[]; refuse: string[];   // hosts of the gate for this program alone, before anybody is asked; the owner's own answer comes first
}
export const PLANS: Record<string, Plan> = {
  // Its folder also holds a server that all its windows share. Its reports of use go to a host the gate does not know, and each would be a question to the owner. 1.6.3 renews its sign-in at oauth2 and does not start
  // without it. It also asks www for the account's name and picture, and goes on without: that host is also Google Drive's, a way out for files, and a question would hold up each start.
  antigravity: { cmd: 'agy', from: '.gemini', args: '--gemini-dir "$0" --disable-telemetry', env: () => ({ AGY_CLI_DISABLE_AUTO_UPDATE: 'true' }),
    links: ['GEMINI.md', ...['AGENTS.md', 'skills', 'skills.json', 'plugins', 'plugins.json', 'hooks.json', 'mcp_config.json', 'agents', 'rules'].map((n) => `config/${n}`), 'antigravity-cli/antigravity-oauth-token'],
    allow: ['oauth2.googleapis.com'], refuse: ['www.googleapis.com', 'play.googleapis.com'] },
  // Paseo starts it as `copilot --acp`. config.json names the account, and holds the sign-in where there is no keychain. Not linked: chats, saved permissions, and providers.json (keys of other makers).
  // api.github.com says what the account may use; it goes there with the person's own sign-in. The three it does without take reports of use and trials (GitHub's allowlist reference).
  copilot: { cmd: 'copilot', from: '.copilot', args: '--disable-client-telemetry', env: (dir) => ({ COPILOT_HOME: dir, COPILOT_CACHE_HOME: join(dir, 'cache'), COPILOT_AUTO_UPDATE: 'false' }),
    links: ['config.json', 'settings.json', 'copilot-instructions.md', 'instructions', 'agents', 'skills', 'hooks', 'extensions', 'installed-plugins', 'mcp-config.json', 'lsp-config.json'],
    allow: ['api.github.com', '*.githubcopilot.com'], refuse: ['collector.github.com', 'copilot-telemetry.githubusercontent.com', 'default.exp-tas.com'] },
};
// Makes folders in a space's scratch folder, for both walls. Each one on the way is looked at before anything is made in it: what a program of the space put there as a link would lead what is
// made and deleted here, outside the fence with the owner's rights, to where it points. Between this look and the use the names hold, by the wall: fence.ts denies their change, in bwrap.ts each is a mount.
export function ownDirs(scratch: string, dirs: string[]): void {
  mkdirSync(dirname(scratch), { recursive: true, mode: 0o700 });
  for (const d of dirs) { let at = scratch; for (const n of ['', ...relative(scratch, d).split('/')]) {
    at = join(at, n); const s = lstatSync(at, { throwIfNoEntry: false }); if (s?.isSymbolicLink()) throw new Error('The fence\'s own folder is a link'); if (!s) mkdirSync(at, { recursive: true, mode: 0o700 });   // recursive: another launch may have just made it
  } }
}
export const planHome = (scratch: string, kind: string) => join(scratch, 'c', PLANS[kind]!.cmd);
// Makes the folders, and says for a launch of these agents (none: a shell): dirs, the folders whose names must not change; reads, what is read of the owner's, as it is on the disk; shut, the folders of the others.
export function plansFor(home: string, scratch: string, agents: string[] = []): { dirs: string[]; reads: string[]; shut: string[]; env: Record<string, string> } {
  const dirs = [...new Set(Object.entries(PLANS).flatMap(([k, p]) => ['', ...p.links].map((n) => (n ? dirname(join(planHome(scratch, k), n)) : planHome(scratch, k)))))], on = Object.keys(PLANS).filter((k) => agents.includes(k));
  ownDirs(scratch, dirs);
  const reads = on.flatMap((k) => PLANS[k]!.links.flatMap((n) => {
    const from = join(home, PLANS[k]!.from, n), to = join(planHome(scratch, k), n); if (!existsSync(from)) return [];
    // A file the program put in the link's place would hide the owner's next sign-in. A folder is set aside, never emptied: the program may still run, and swap one inside it for a link meanwhile.
    const s = lstatSync(to, { throwIfNoEntry: false });
    if (!s?.isSymbolicLink()) { if (s?.isDirectory()) renameSync(to, `${to}.own-${randomUUID().slice(0, 8)}`); else if (s) unlinkSync(to); symlinkSync(from, to); }
    return [realpathSync(from)];
  }));
  return { dirs, reads, shut: Object.keys(PLANS).filter((k) => !on.includes(k)).map((k) => planHome(scratch, k)), env: Object.assign({}, ...on.map((k) => PLANS[k]!.env(planHome(scratch, k)))) };
}
export const planStart = (kind: string, scratch: string): string[] => (PLANS[kind]?.args ? ['/bin/sh', '-c', `exec "$@" ${PLANS[kind].args}`, planHome(scratch, kind)] : []);
