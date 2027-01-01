import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { command, mark, parse, skillOf } from './toolkit.ts';
import probe from './toolkit-probe.cjs';

const KEY = 'FAKEKEY';
test('of what claude mcp list prints only the name and one known word come out', () => {
  const out = `Checking MCP server health…\n\nclaude.ai Docs: https://x.invalid/mcp - ✔ Connected\nweb: https://x.invalid/mcp?key=${KEY} (HTTP) - ⏸ Pending approval (run \`claude\` here)\npg: run --key ${KEY} - ✘ Failed to connect — CLOSED: ${KEY}\n`
    + `plugin:kit:db: npx db - ! Needs authentication\nodd: run - ? Something ${KEY}\ndash: run -c "a - Connected" ${KEY} - ✘ Failed to connect\n`;
  const l = probe.claudeMcp(out);
  assert.deepEqual(l.map((i: any) => `${i.name}=${i.state}`), ['claude.ai Docs=ready', 'web=waits', 'pg=failed', 'plugin:kit:db=sign in', 'odd=unknown', 'dash=failed']);
  assert.ok(!JSON.stringify(l).includes(KEY));
});
test('codex: names, on or off, never its transport', () => {
  const l = probe.codexMcp(JSON.stringify([{ name: 'pg', enabled: true, transport: { args: [KEY], env: { TOKEN: KEY } }, auth_status: 'unsupported' }, { name: 'web', enabled: false, transport: { url: KEY } }, { name: 'in', enabled: true, auth_status: 'not_logged_in' }]));
  assert.deepEqual(l.map((i: any) => `${i.name}=${i.state}`), ['pg=on', 'web=off', 'in=sign in']); assert.ok(!JSON.stringify(l).includes(KEY));
  assert.equal(probe.codexMcp('error: ' + KEY), null);
});
test("a plugin of another project's never shows here", () => {
  const out = JSON.stringify([{ id: 'mine@m', enabled: true, projectPath: '/no/a' }, { id: 'theirs@m', enabled: false, projectPath: '/no/b' }, { id: 'all@m', enabled: true, version: '1.0.0' }, { id: 'x@builtin', displayName: 'X', enabled: true, projectPath: '/no/b' }, { id: 'y@builtin', displayName: 'Y', enabled: false }]);
  assert.deepEqual(probe.claudePlugins(out, '/no/a').map((i: any) => i.name), ['mine', 'all', 'Y']);
  assert.deepEqual(probe.claudePlugins(out, '/home/me').map((i: any) => i.name), ['all', 'Y']);
});
test('the answer is read off a screen that broke its lines, and not before it is all there', () => {
  const said = { home: '/h', items: [{ kind: 'plugin', name: 'a b', by: 'claude', state: 'on' }], gaps: [] }, b = Buffer.from(JSON.stringify(said)).toString('base64');
  assert.deepEqual(parse(`$ x\nBKY<${b.slice(0, 20)}\n${b.slice(20)}>BKY\n`), said);
  assert.equal(parse(`BKY<${b.slice(0, 20)}`), null); assert.equal(parse(''), null);
});
test('the line that carries the probe runs in a shell, and a machine without the programs has none and no gaps', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bk-tk-')); symlinkSync(process.execPath, join(dir, 'node'));
  try {
    const v = parse(execFileSync('/bin/sh', ['-c', command(dir)], { encoding: 'utf8', env: { PATH: dir, HOME: dir } }));
    assert.deepEqual(v, { home: dir, items: [], gaps: [] });
  } finally { rmSync(dir, { recursive: true }); }
});
test("what only the project has is marked as the project's", () => {
  const i = (name: string) => ({ kind: 'connector' as const, name, by: 'claude', state: 'on' }), k = (...items: any[]) => ({ at: 1, items, gaps: [] });
  assert.deepEqual(mark(k(i('a'), i('b')), k(i('a'))).items.map((x) => !!x.here), [false, true]);
});
test("a skill of Claude Code's own is told from one that was put there", () => {
  const of = (name: string, description: string, by = 'claude') => { const { built, from, note } = skillOf(by, { name, description }); return [!!built, from, note]; };
  assert.deepEqual(of('model', 'Set the model'), [true, undefined, 'Set the model']);
  assert.deepEqual(of('fast', 'Toggle fast mode (Opus)'), [true, undefined, 'Toggle fast mode (Opus)']);
  assert.deepEqual(of('bake', 'Bakes (project)'), [false, 'project', 'Bakes']);
  assert.deepEqual(of('pdf', 'Reads (claude.ai sync)'), [false, 'claude.ai', 'Reads']);
  assert.deepEqual(of('p1:hello', '(p1) says hello'), [false, 'p1', 'says hello']);
  assert.deepEqual(of('imagegen', 'Draws', 'codex'), [false, undefined, 'Draws']);
});
