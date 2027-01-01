// node --test desk/engine/plans.check.ts: each program of plans.ts has a folder of its own in each space, by the wall of this machine, for real, in a home folder of its own. It reads there what is linked of the
// owner's; no other program, no shell and no other space reads it, and nothing swaps it. The first three tests run anywhere, the others outside a fence.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { bwrapFence, unveil } from './server/bwrap.ts';
import { CAN, fence, real, scratchOf, SECRET_DIRS } from './server/fence.ts';
import { planHome, PLANS, plansFor, planStart } from './server/plans.ts';

// linked: what it reads of the owner's; not: what lies beside it in the owner's folder and is not for a fenced one; chat: a file of its own; start: its words after ours
const ROWS: Record<string, { linked: string[]; not: string[]; chat: string; start: string; env: (dir: string) => Record<string, string> }> = {
  antigravity: { linked: ['GEMINI.md', 'config/skills/x/SKILL.md', 'antigravity-cli/antigravity-oauth-token'], not: ['config/config.json', 'antigravity-cli/conversations/x', 'oauth_creds.json'], chat: 'antigravity-cli/chat',
    start: 'agy acp --gemini-dir DIR --disable-telemetry', env: () => ({ AGY_CLI_DISABLE_AUTO_UPDATE: 'true' }) },
  copilot: { linked: ['config.json', 'settings.json', 'copilot-instructions.md', 'skills/x/SKILL.md', 'mcp-config.json'], not: ['session-state/x/events.jsonl', 'session-store.db', 'logs/x', 'permissions-config.json', 'providers.json', 'mcp-oauth-config/x'],
    chat: 'chat', start: 'copilot --acp --disable-client-telemetry', env: (d) => ({ COPILOT_HOME: d, COPILOT_CACHE_HOME: join(d, 'cache'), COPILOT_AUTO_UPDATE: 'false' }) },
};

test('every row is tried here, its owner\'s folder is shut to all, and it starts with its own words', () => {
  assert.deepEqual(Object.keys(ROWS), Object.keys(PLANS)); const words: Record<string, string[]> = { antigravity: ['agy', 'acp'], copilot: ['copilot', '--acp'] };
  for (const [k, r] of Object.entries(ROWS)) {
    assert.ok(SECRET_DIRS.includes(PLANS[k]!.from), k); const [sh, ...rest] = planStart(k, '/s'), dir = planHome('/s', k);
    assert.equal(spawnSync(sh!, [...rest, '/bin/echo', ...words[k]!], { encoding: 'utf8' }).stdout, r.start.replace('DIR', dir) + '\n'); assert.deepEqual(PLANS[k]!.env(dir), r.env(dir));
  }
  assert.deepEqual(planStart('claude', '/s'), []);
});

test('what a program put in the place of a link is a link again at its next start, and a folder that is a link starts nothing', () => {
  const dir = real(mkdtempSync(join(tmpdir(), 'plans-'))), own = planHome(dir, 'copilot'), theirs = join(dir, 'user/.copilot/config.json');
  try {
    mkdirSync(dirname(theirs), { recursive: true }); writeFileSync(theirs, 'theirs'); const go = (a?: string[]) => plansFor(join(dir, 'user'), dir, a), at = join(own, 'config.json');
    assert.deepEqual(go(['copilot']).reads, [theirs]); rmSync(at); writeFileSync(at, 'its own'); assert.deepEqual([go().reads, readFileSync(at, 'utf8')], [[], 'its own'], 'another program changes nothing there');
    go(['copilot']); assert.ok(lstatSync(at).isSymbolicLink()); assert.equal(readFileSync(at, 'utf8') + readFileSync(theirs, 'utf8'), 'theirstheirs');
    rmSync(own, { recursive: true }); symlinkSync(join(dir, 'user'), own); assert.throws(() => go(), /is a link/); assert.equal(readFileSync(theirs, 'utf8'), 'theirs');
    // a folder in the place of a link is set aside with all that is in it, and nothing in it is deleted
    rmSync(own); mkdirSync(join(own, 'skills/mine'), { recursive: true }); mkdirSync(join(theirs, '../skills')); go(['copilot']); assert.ok(lstatSync(join(own, 'skills')).isSymbolicLink());
    const aside = readdirSync(own).filter((n) => n.startsWith('skills.own-')); assert.equal(aside.length, 1); assert.ok(existsSync(join(own, aside[0]!, 'mine')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a folder on the way that is a link starts nothing, and what lies behind it stays as it is', () => {
  const dir = real(mkdtempSync(join(tmpdir(), 'plans-'))), home = join(dir, 'user'), root = join(dir, 'space'), was = process.env.HOME; let scratch = '';
  const tree = (d: string) => readdirSync(d, { recursive: true, encoding: 'utf8' }).sort();
  try {
    process.env.HOME = home; mkdirSync(join(home, '.copilot/skills/x'), { recursive: true }); mkdirSync(root); scratch = scratchOf(root); assert.ok(scratch.startsWith(dir + '/'), scratch);
    const wall = () => bwrapFence({ cwd: root, root, agents: ['copilot'], engine: { port: 1, socket: '', home: join(dir, 'paseo') }, desk: { port: 2, data: join(dir, 'app/server') } }, '/usr/bin/bwrap');
    const mounts = wall().wrap; for (const d of ['t', 'c', 'c/codex', 'c/copilot']) assert.ok(mounts.some((x, i) => x === '--bind' && mounts[i + 1] === join(scratch, d) && mounts[i + 2] === join(scratch, d)), `${d} is a mount, so nothing in there renames it`);
    // the owner's: files where ours would be made, and where a delete would go
    const theirs = join(dir, 'theirs'); for (const f of ['copilot/skills/a', 'copilot/agents/a', 'copilot/config.json', 'agy/config/skills/a', 'heavy', '1/a', 'file']) { mkdirSync(dirname(join(theirs, f)), { recursive: true }); writeFileSync(join(theirs, f), 'theirs'); }
    const before = tree(theirs), all = () => plansFor(home, scratch, ['copilot']);
    for (const [d, starts] of [['', [wall, all]], ['t', [wall]], ['c', [wall, all]], ['c/codex', [wall]], ['bin', [wall]], ['veil', [wall]], ['c/copilot', [wall, all]], ['c/agy/config', [wall, all]]] as [string, (() => unknown)[]][]) {
      const at = join(scratch, d); renameSync(at, at + '.was'); symlinkSync(theirs, at);
      for (const go of starts) assert.throws(go, /is a link/, d); assert.deepEqual(tree(theirs), before, d); assert.equal(readFileSync(join(theirs, 'heavy'), 'utf8'), 'theirs', d);
      rmSync(at); renameSync(at + '.was', at);
    }
    wall();
  } finally { process.env.HOME = was; if (scratch) unveil(join(scratch, 'veil')); rmSync(dir, { recursive: true, force: true }); }
});

for (const [kind, row] of Object.entries(ROWS)) test(`${kind} has a folder of its own in each space`, { skip: !CAN }, () => {
  const dir = real(mkdtempSync(join(process.platform === 'linux' ? homedir() : tmpdir(), 'plans-'))), home = join(dir, 'user'), was = process.env.HOME, scratch = new Set<string>(), from = join(home, PLANS[kind]!.from);   // on Linux not in /tmp: a fence there has an empty one of its own
  const put = (f: string) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, 'theirs\n'); }, more = ['.claude/x', '.codex/x', '.grok/x', '.cursor/x', ...Object.keys(PLANS).filter((k) => k !== kind).map((k) => PLANS[k]!.from + '/x')].map((p) => join(home, p));
  try {
    process.env.HOME = home; for (const f of [...[...row.linked, ...row.not].map((p) => join(from, p)), ...more, join(dir, 'paseo/x'), join(dir, 'app/server/x'), join(dir, 'one/a'), join(dir, 'two/a')]) put(f);
    const go = (space: string, agents?: string[]) => { const root = join(dir, space), f = fence({ cwd: root, root, agents, engine: { port: 1, socket: '', home: join(dir, 'paseo') }, desk: { port: 2, data: join(dir, 'app/server') } }); scratch.add(f.scratch);
      return { scratch: f.scratch, dir: planHome(f.scratch, kind), env: f.env, sh: (line: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', line], { cwd: root, env: { ...process.env, ...f.env }, encoding: 'utf8', timeout: 20000 }).stdout }; };
    const reads = (x: ReturnType<typeof go>, files: string[]) => files.filter((p) => x.sh(`cat '${p}'`));
    const a = go('one', [kind]), b = go('two', [kind]), chat = join(a.dir, row.chat), far = join(b.dir, row.chat), linked = row.linked.map((p) => join(a.dir, p));
    for (const [k, v] of Object.entries(row.env(a.dir))) assert.equal(a.env[k], v, k);
    assert.equal(a.sh(`echo chat > '${chat}' && cat '${chat}'`), 'chat\n'); b.sh(`echo chat > '${far}'`); assert.ok(existsSync(far));
    assert.deepEqual(reads(a, linked), linked, 'what is linked'); assert.deepEqual(reads(a, [...row.not.map((p) => join(from, p)), ...more, far]), [], 'nothing else');
    a.sh(row.linked.map((p) => `echo mine > '${join(a.dir, p)}'`).join('; ')); assert.deepEqual(row.linked.filter((p) => readFileSync(join(from, p), 'utf8') !== 'theirs\n'), [], 'the owner\'s are only read');
    for (const other of [['claude'], ['codex'], ['grok'], Object.keys(PLANS).filter((k) => k !== kind), [], undefined]) {
      const o = go('one', other); assert.deepEqual(reads(o, [...linked, chat, join(from, row.linked[0]!)]), [], String(other)); o.sh(`echo x > '${a.dir}/planted'`); assert.ok(!existsSync(join(a.dir, 'planted')), String(other));
    }
    // no folder the next start goes by can be made a link, by its own program, another one or a shell: each keeps its name and what is in it
    const sc = a.scratch, names = ['', 't', 'c', 'c/codex', 'bin', ...plansFor(home, sc, [kind]).dirs.map((d) => relative(sc, d))].map((d) => join(sc, d)), inode = () => names.map((d) => [d, lstatSync(d).ino, lstatSync(d).isDirectory()]), then = inode();
    for (const who of [['claude'], undefined, [kind]]) { const x = go('one', who); for (const d of names) x.sh(`mv '${d}' '${d}.gone'; rmdir '${d}'; ln -sfn '${dir}/one' '${d}'`); assert.deepEqual(inode(), then, String(who)); assert.ok(existsSync(chat)); }
    // a folder of its own in the place of a link: set aside at the next start, and the owner's is linked again
    const skill = row.linked.find((p) => p.endsWith('/x/SKILL.md'))!, place = join(a.dir, dirname(dirname(skill))); go('one', [kind]).sh(`rm '${place}' && mkdir '${place}' && echo mine > '${place}/mine'`); assert.ok(existsSync(join(place, 'mine')));
    assert.deepEqual(reads(go('one', [kind]), [join(a.dir, skill)]), [join(a.dir, skill)]); assert.ok(lstatSync(place).isSymbolicLink()); assert.equal(readFileSync(join(from, skill), 'utf8'), 'theirs\n');
  } finally { process.env.HOME = was; for (const d of [dir, ...scratch]) spawnSync('chmod', ['-R', 'u+rwx', d]), rmSync(d, { recursive: true, force: true }); }
});
