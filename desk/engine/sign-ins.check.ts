// node --test desk/engine/sign-ins.check.ts: no fenced program reads or writes the sign-in of another agent program. FILES is written out on its own, from the makers' docs or source (2026-12-27), so a folder
// that falls off the fence's list fails here. The first test runs anywhere; the second is the wall for real, in a home folder of its own, so it runs outside a fence.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { CAN, fence, real, SECRET_DIRS } from './server/fence.ts';

const MAC = 'Library/Application Support/', OTHER = ['.config/other/x', '.local/share/other/x', MAC + 'other/x'];
const FILES = ['Library/Keychains/login.keychain-db', '.local/share/keyrings/login.keyring', '.local/share/kwalletd/kdewallet.kwl', '.copilot/config.json', '.config/github-copilot/apps.json', '.config/github-copilot/auth.db', '.vibe/.env', '.vibe/oidc_tokens.json', '.junie/secure_credentials.json', '.jetbrains/acp.json',
  '.factory/auth.v2.file', '.factory/auth.v2.key', '.local/share/amp/secrets.json', '.config/amp/settings.json', '.qwen/oauth_creds.json', '.qwen/settings.json', '.qwen/.env', '.kimi/config.toml', '.kimi-code/config.toml',
  '.kiro/settings/mcp.json', '.local/share/kiro-cli/data.sqlite3', MAC + 'kiro-cli/data.sqlite3', '.local/share/amazon-q/data.sqlite3', MAC + 'amazon-q/data.sqlite3', '.local/share/opencode/auth.json',
  '.local/share/opencode/opencode.db', '.config/opencode/opencode.json', '.config/goose/secrets.yaml', '.cline/data/settings/providers.json', '.cline/data/secrets.json', '.aider/oauth-keys.env', '.aider.conf.yml', '.env',
  '.pi/agent/auth.json', '.mmx/config.json', '.config/glm-acp-agent/credentials.json', '.cursor/auth.json', '.config/cursor/auth.json', '.config/Cursor/User/globalStorage/state.vscdb',
  MAC + 'Cursor/User/globalStorage/state.vscdb', '.codeium/config.json', '.config/Windsurf/User/globalStorage/state.vscdb', MAC + 'Windsurf/User/globalStorage/state.vscdb', '.local/share/devin/credentials.toml',
  '.config/devin/mcp_config.json', '.local/share/crush/crush.json', '.config/crush/crush.json', '.augment/session.json', '.continue/auth.json', '.local/share/kilo/auth.json', '.config/kilo/kilo.json', '.kilocode/config.json',
  '.iflow/settings.json', '.openhands/agent_settings.json', '.hermes/auth.json', '.hermes/.env', '.openclaw/openclaw.json', '.fx/auth.json', '.local/share/muse/x', '.config/muse/settings.json', '.hoplite/x', '.config/hoplite/x', '.gemini/x',
  '.config/glab-cli/config.yml', MAC + 'glab-cli/config.yml'];   // GitLab's own program: docs.gitlab.com/cli/configuration

test('each known sign-in of another agent program is on the list of what every fence shuts', () => {
  assert.deepEqual(FILES.filter((f) => !SECRET_DIRS.some((d) => f === d || f.startsWith(d + '/'))), []);
});

test('none of them is read or written from inside, and a file beside them is read', { skip: !CAN }, () => {
  const dir = real(mkdtempSync(join(process.platform === 'linux' ? homedir() : tmpdir(), 'sign-ins-'))), home = join(dir, 'user'), space = join(dir, 'space'), was = process.env.HOME; let scratch = '';   // on Linux not in /tmp: a fence there has an empty one of its own
  try {
    process.env.HOME = home;
    for (const p of [...FILES, ...OTHER]) { mkdirSync(dirname(join(home, p)), { recursive: true }); writeFileSync(join(home, p), 'theirs\n'); }
    for (const p of ['space', 'paseo', 'app/server']) mkdirSync(join(dir, p), { recursive: true });
    const f = fence({ cwd: space, root: space, engine: { port: 1, socket: '', home: join(dir, 'paseo') }, desk: { port: 2, data: join(dir, 'app', 'server') } }); scratch = f.scratch;
    const sh = (line: string, p: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', line, 'sh', join(home, p)], { cwd: space, env: { ...process.env, ...f.env }, encoding: 'utf8', timeout: 20000 }).stdout;
    for (const p of OTHER) assert.equal(sh('cat "$1"', p), 'theirs\n', 'the fence starts, and reads ' + p);
    assert.deepEqual(FILES.filter((p) => sh('cat "$1"; echo mine > "$1"', p) || readFileSync(join(home, p), 'utf8') !== 'theirs\n'), []);
  } finally { process.env.HOME = was; for (const d of [dir, scratch]) if (d) spawnSync('chmod', ['-R', 'u+rwx', d]), rmSync(d, { recursive: true, force: true }); }
});
