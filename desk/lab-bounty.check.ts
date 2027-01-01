import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { cases, compare, installAnswers } from '../node/lab-blind.ts';
import { getPlugin, pluginEntries, pluginVersion, withPlugin } from '../node/lab-plugin.ts';
import { practiceTarget, startPractice, STOCK } from '../node/lab-practice.ts';
import { projectKey } from '../node/lab-store.ts';

test('only named practice recipes are added and duplicate names are refused', () => {
  assert.deepEqual(practiceTarget('wordpress', []), { name: 'wordpress', practice: 'wordpress', port: 80, copy: '' });
  assert.equal(practiceTarget('vampi', []).port, 5000);
  assert.equal(practiceTarget('crapi', []).port, 80);
  assert.throws(() => practiceTarget('wordpress', ['wordpress']));
  assert.throws(() => practiceTarget('wordpress', ['wordpress-db']));
  assert.throws(() => practiceTarget('constructor', []));
});
test('every practice image is fixed by registry index digest and older recipes require Get', async () => {
  for (const recipe of Object.values(STOCK)) for (const ref of Object.values(recipe.images)) assert.match(ref, /^[\w/-]+@sha256:[a-f0-9]{64}$/);
  const t = { ...practiceTarget('vampi', []), copy: 'old', images: { web: { copy: 'old', digest: 'erev0s/vampi@sha256:' + '0'.repeat(64) } } };
  await assert.rejects(startPractice('mock', t, undefined, () => {}), /Get it again/);
});
test('a plugin reference is only a slug and a specific version', () => {
  assert.deepEqual(pluginVersion('contact-form-7', '6.1.1'), { slug: 'contact-form-7', version: '6.1.1' });
  for (const v of ['latest', '../x', '1/2', '1?x', '1..2']) assert.throws(() => pluginVersion('plugin', v));
  assert.throws(() => pluginVersion('https://example.org', '1.0'));
});
test('source inventory resolves callbacks, refuses traversal and imports one immutable archive per project', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bounty-check-'));
  try {
    const zip = join(dir, 'plugin.zip'), script = join(import.meta.dirname, '../node/lab-plugin.py');
    const php = `<?php
/* Plugin Name: Sample
 * Version: 1.0
 */
// add_action('wp_ajax_fake', 'handler');
add_action('wp_ajax_read', 'handler');
add_action('admin_post_write', [$this, 'write']);
add_shortcode('short', 'missing');
register_rest_route('sample/v1', '/item', ['callback' => 'handler', 'permission_callback' => 'guard']);
function handler() {
  if (!current_user_can('edit_posts')) return;
  check_ajax_referer('nonce');
}
function write() { echo 'current_user_can('; }
function guard() { return current_user_can('edit_posts'); }
?>
<form action="admin-post.php"></form>`;
    execFileSync('python3', ['-c', 'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],"w"); z.writestr("sample/sample.php",sys.argv[2]); z.close()', zip, php]);
    const got = JSON.parse(execFileSync('python3', [script, 'entries', zip, 'sample', '1.0'], { encoding: 'utf8' })).entries;
    assert.equal(got.length, 6);
    const ajax = got.find((x: any) => x.kind === 'AJAX'); assert.equal(ajax.line, 6); assert.equal(ajax.capability.locations[0].line, 11); assert.equal(ajax.nonce.locations[0].line, 12);
    assert.equal(ajax.capability.status, 'early guard observed'); assert.equal(ajax.nonce.status, 'early guard observed');
    assert.equal(got.find((x: any) => x.kind === 'Admin post').capability.locations.length, 0);
    assert.equal(got.find((x: any) => x.kind === 'Shortcode').capability.status, 'unresolved');
    assert.equal(got.find((x: any) => x.kind === 'REST permission_callback').capability.locations[0].line, 15);
    const bad = join(dir, 'bad.zip'); execFileSync('python3', ['-c', 'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],"w"); z.writestr("sample/../outside", "bad"); z.close()', bad]);
    assert.throws(() => execFileSync('python3', [script, 'validate', bad, 'sample', '1.0'], { stdio: 'pipe' }));
    const fetchWas = globalThis.fetch; let fetched = 0;
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://downloads.wordpress.org/plugin/sample.1.0.zip'); assert.equal(options?.redirect, 'error');
      fetched++; return new Response(readFileSync(zip));
    };
    try {
      const p = await getPlugin(dir, '/project/one', 'sample', '1.0');
      assert.deepEqual(await getPlugin(dir, '/project/one', 'sample', '1.0'), p); assert.equal(fetched, 1);
      assert.match(p.sha256, /^[a-f0-9]{64}$/);
      assert.equal(JSON.parse(await pluginEntries(dir, '/project/one', p)).entries.length, 6);
      await withPlugin(dir, '/project/one', p, async (path) => assert.equal(readFileSync(join(path!, 'sample.php'), 'utf8'), php));
      await assert.rejects(withPlugin(dir, '/project/two', p, async () => assert.fail('Other project read the plugin')));
      writeFileSync(join(dir, projectKey('/project/one'), 'plugins', `${p.sha256}.zip`), 'changed');
      await assert.rejects(getPlugin(dir, '/project/one', 'sample', '1.0'), /cached plugin changed/);
    } finally { globalThis.fetch = fetchWas; }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('HTML apostrophes and fake hooks never absorb the PHP regions or change their lines', () => {
  const mixed = `<p>Don't click add_action('wp_ajax_fake', 'foo')</p>
<?php
add_action('wp_ajax_first', 'handler'); // ?> <b>It's here</b> <?php add_action('wp_ajax_same_line', 'handler'); ?>
<form action="admin-post.php">It's a form</form>
<?php
$literal = "?> don't";
$block = <<<'EOT'
?> add_action('wp_ajax_fake2', 'foo')
EOT;
add_action('wp_ajax_second', 'handler');
function handler() { if (!current_user_can('edit_posts')) return; }
?>
<p>Another apostrophe: won't</p>`;
  const script = join(import.meta.dirname, '../node/lab-plugin.py');
  const output = execFileSync('python3', ['-c', 'import sys,runpy,json; print(json.dumps(runpy.run_path(sys.argv[1])["inventory"]({"mixed.php":sys.argv[2]})))', script, mixed], { encoding: 'utf8' });
  const rows = JSON.parse(output), ajax = rows.filter((r: any) => r.kind === 'AJAX');
  assert.deepEqual(ajax.map((r: any) => [r.name, r.line]), [["'wp_ajax_first'", 3], ["'wp_ajax_same_line'", 3], ["'wp_ajax_second'", 10]]);
  assert.ok(ajax.every((r: any) => r.capability.locations[0].line === 11));
  assert.equal(rows.find((r: any) => r.kind === 'Form').line, 4);
});
test('step containers receive only current practice accounts and redact their passwords from output', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bounty-step-')), sock = join(dir, 'docker.sock'), fake = join(dir, 'docker');
  writeFileSync(fake, `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === 'context') { console.log(JSON.stringify({ Current: true, DockerEndpoint: process.env.DOCKER_HOST })); }
else if (args[0] === 'version') console.log('29.1.0');
else if (args[0] === 'rm' || args[0] === 'inspect') { console.error('No such container'); process.exitCode = 1; }
else if (args[0] === 'run') {
  const forwarded = args.includes('-e') && args[args.indexOf('-e')+1] === 'LAB_ACCOUNTS';
  if (!forwarded) { if (process.env.LAB_ACCOUNTS) process.exitCode = 2; else console.log('no accounts'); }
  else {
    const a = JSON.parse(process.env.LAB_ACCOUNTS)[0];
    if (args.some(x => x.includes(a.password))) process.exitCode = 3;
    process.stdout.write(a.user + ' ' + a.password.slice(0, 3));
    setTimeout(() => { console.log(a.password.slice(3)); console.error(a.password); }, 25);
  }
}
`, { mode: 0o755 });
  const server = createServer(); await new Promise<void>((resolve) => server.listen(sock, resolve));
  try {
    const mod = join(import.meta.dirname, '../node/lab-net.ts');
    const code = `import assert from 'node:assert/strict'; import {runScript} from ${JSON.stringify(mod)};
for (const user of ['first', 'fresh']) {
  const accounts = [{role:'subscriber', user, password:'fixture-password-'+user}];
  const progress = []; const r = await runScript('test','node','', l=>progress.push(l),undefined,accounts);
  assert.equal(r.exit,0); assert.equal(r.out.trim(),user+' [practice password]'); assert.equal(r.err.trim(),'[practice password]'); assert.deepEqual(progress,[]);
}
const r = await runScript('test','bash','',()=>{}); assert.equal(r.exit,0); assert.match(r.out,/no accounts/);`;
    execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, DESK_DOCKER: fake, DOCKER_HOST: `unix://${sock}`, LAB_ACCOUNTS: 'stale-fixture' }, timeout: 20000, stdio: 'pipe' });
  } finally { server.close(); rmSync(dir, { recursive: true, force: true }); }
});
test('the staged rubric moves into protected data without overwriting an existing file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bounty-private-'));
  try {
    const source = join(dir, 'stage'), data = join(dir, 'desk');
    writeFileSync(source, 'fixture'); chmodSync(source, 0);
    const destination = installAnswers(source, data);
    assert.equal(existsSync(source), false); assert.equal(statSync(destination).mode & 0o777, 0o600); assert.equal(readFileSync(destination, 'utf8'), 'fixture');
    writeFileSync(source, 'second fixture'); chmodSync(source, 0);
    assert.throws(() => installAnswers(source, data), /EEXIST/); assert.equal(statSync(source).mode & 0o777, 0); assert.equal(readFileSync(destination, 'utf8'), 'fixture');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('blind score counts matching replays once, misses and false claims separately', () => {
  const answers = [{ case: 'one', slug: 'p', version: '1', advisory: 'https://example.org/a', issue: 'CVE-X', present: true }, { case: 'two', slug: 'p', version: '2', advisory: 'https://example.org/a', issue: 'CVE-X', present: false }, { case: 'three', slug: 'q', version: '1', advisory: 'https://example.org/b', issue: 'CVE-Y', present: true }];
  const a = { case: 'one', issue: 'CVE-X', proof: 'replay 1', replayed: true };
  const result = compare(answers, [a, a, { ...a, case: 'two' }, { ...a, case: 'three', issue: 'CVE-Y', replayed: false }, { ...a, issue: 'other' }]);
  assert.deepEqual(result.counts, { found: 1, missed: 1, false: 3 });
  assert.deepEqual(result.missed, ['three']);
  assert.deepEqual(cases(answers)[0], { case: 'one', slug: 'p', version: '1' });
});
