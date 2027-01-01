// The plugin as Paseo runs it: bundled by Paseo's own compiler (esbuild, CommonJS), where import.meta is empty and no file sits next to the code.
// Neither half needs an engine. The second half needs Paseo installed and skips by name without it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { FILES } from './setup.ts';

const here = import.meta.dirname;

test('no file of the plugin looks for itself: no import.meta, __dirname, __filename or process.cwd()', () => {
  for (const f of FILES.filter((f) => /\.[cm]?[jt]s$/.test(f))) {
    const code = readFileSync(join(here, f), 'utf8').split('\n').map((l) => l.replace(/(^|\s)\/\/.*$/, '')).join('\n');
    assert.doesNotMatch(code, /\bimport\.meta\b|\b__dirname\b|\b__filename\b|\bprocess\.cwd\(\)/, f);
  }
});

// Paseo's server package, from the paseo command on PATH
const paseoServer = (): string | undefined => {
  try {
    const bin = realpathSync(execFileSync('/usr/bin/which', ['paseo'], { encoding: 'utf8' }).trim());
    const at = join(dirname(dirname(bin)), 'node_modules', '@getpaseo', 'server', 'dist', 'server', 'server', 'plugins');
    return existsSync(join(at, 'compiler-build.js')) ? at : undefined;
  } catch { return undefined; }
};

test('the plugin bundles with Paseo\'s own compiler and its bundle loads', { skip: paseoServer() ? false : 'Paseo is not installed here' }, async () => {
  const at = paseoServer()!, dir = mkdtempSync(join(tmpdir(), 'bundle-'));
  try {
    for (const f of FILES) { mkdirSync(dirname(join(dir, f)), { recursive: true }); copyFileSync(join(here, f), join(dir, f)); }
    const { compilePlugin } = await import(pathToFileURL(join(at, 'compiler-build.js')).href);
    const { evaluateBundle } = await import(pathToFileURL(join(at, 'bundle-evaluator.js')).href);
    const { serverBundle } = await compilePlugin({ server: join(dir, 'index.server.ts') });
    // loading runs every module's top level, as an install does
    assert.equal(typeof evaluateBundle(serverBundle), 'function');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
