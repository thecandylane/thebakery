// node --test desk/get.check.ts: the one line (get.sh), as "curl | sh" runs it, from a small server here. Both systems, an update, a wrong file, a script or a download that is cut, and what is not supported.
// What belongs to the system is a stand-in on the PATH: uname, sw_vers, hdiutil, open, sudo. No app opens, nothing is installed, and Applications is a temp folder.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const TOP = realpathSync(mkdtempSync(join(tmpdir(), 'one-line-'))), RAW = readFileSync(join(import.meta.dirname, 'get.sh'), 'utf8'), files = new Map<string, Buffer>(); let from = '', cut = false, n = 0;
const web = createServer((q, r) => { const b = files.get(q.url!); if (!b) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-length': b.length }); if (cut) { r.write(b.subarray(0, 5)); setTimeout(() => r.destroy(), 20); } else r.end(b); });
before(async () => { await new Promise<void>((ok) => web.listen(0, '127.0.0.1', ok)); from = `http://127.0.0.1:${(web.address() as AddressInfo).port}`; });
after(() => { web.close(); web.closeAllConnections(); rmSync(TOP, { recursive: true, force: true }); });
const sum = (b: Buffer) => createHash('sha256').update(b).digest('hex');
// The script as a release fills it in (line.sh)
const dmg = (text: string) => { const b = Buffer.from(text); for (const c of ['arm64', 'x64']) files.set(`/1.0.0/The-Bakery-1.0.0-${c}.dmg`, Buffer.from(`${text} ${c}`)); return b; };
const script = (mac = 'one', linux?: Buffer) => { dmg(mac); if (linux) files.set('/1.0.0/the-bakery-1.0.0-linux.tar', linux); return RAW.replace('VERSION=0.0.0', 'VERSION=1.0.0').replace('MAC_arm64=none MAC_x64=none LINUX=none', `MAC_arm64=${sum(Buffer.from(`${mac} arm64`))} MAC_x64=${sum(Buffer.from(`${mac} x64`))} LINUX=${linux ? sum(linux) : 'none'}`); };
function bench(sys: { uname?: string; cpu?: string; mac?: string; os?: string; rosetta?: boolean; root?: boolean } = {}) {
  const dir = join(TOP, `b${++n}`), bin = join(dir, 'bin'), home = join(dir, 'home'), apps = join(dir, 'Applications'), tmp = join(dir, 'tmp'), log = join(dir, 'log'); for (const d of [bin, home, apps, tmp]) mkdirSync(d, { recursive: true });
  const put = (name: string, text: string) => { writeFileSync(join(bin, name), `#!/bin/sh\n${text}\n`); chmodSync(join(bin, name), 0o755); };
  put('uname', `[ "$1" = -m ] && echo ${sys.cpu ?? 'arm64'} || echo ${sys.uname ?? 'Darwin'}`); put('sw_vers', `echo ${sys.mac ?? '15.1'}`); put('sysctl', `echo ${sys.rosetta ? 1 : 0}`); if (sys.root) put('id', 'echo 0');
  // the image "opens" to an app that carries the image's own words
  put('hdiutil', `echo "hdiutil $1" >> '${log}'; [ "$1" = attach ] || exit 0; for x; do i=$x; done; for d; do [ "$p" != -mountpoint ] || m=$d; p=$d; done; mkdir -p "$m/The Bakery.app/Contents/MacOS"; cp "$i" "$m/The Bakery.app/words"`);
  put('open', `echo "open $1" >> '${log}'`); put('sudo', `echo "sudo $*" >> '${log}'; [ "$1" != bakery ] || exit 0; exec "$@"`);
  writeFileSync(join(dir, 'os-release'), sys.os ?? 'ID=ubuntu\nVERSION_ID="24.04"\n');
  const run = (text: string, more: Record<string, string> = {}) => new Promise<{ code: number | null; out: string }>((ok) => {
    const p = spawn('/bin/sh', [], { cwd: dir, env: { PATH: `${bin}:/usr/bin:/bin:/usr/sbin:/sbin`, HOME: home, TMPDIR: tmp, BAKERY_FROM: from, BAKERY_APPS: apps, BAKERY_OS_FILE: join(dir, 'os-release'), ...more } }); let out = '';
    p.stdout.on('data', (b) => { out += b; }); p.stderr.on('data', (b) => { out += b; }); p.stdin.on('error', () => {}); p.stdin.end(text); p.once('close', (code) => { assert.deepEqual(readdirSync(tmp), [], 'its temp folder is gone'); ok({ code, out }); });
  });
  return { dir, home, apps, run, log: () => (existsSync(log) ? readFileSync(log, 'utf8') : ''), words: (d = apps) => readFileSync(join(d, 'The Bakery.app/words'), 'utf8') };
}

test('on a Mac: the app of its processor, never sudo, and again to update', async () => {
  const a = bench(), one = await a.run(script('one')); assert.equal(one.code, 0, one.out); assert.equal(a.words(), 'one arm64'); assert.equal(a.log(), `hdiutil attach\nopen ${a.apps}/The Bakery.app\nhdiutil detach\n`);
  const two = await a.run(script('two')); assert.equal(two.code, 0, two.out); assert.equal(a.words(), 'two arm64'); assert.deepEqual(readdirSync(a.apps), ['The Bakery.app'], 'the old one and the half one are gone');
  const x = bench({ cpu: 'x86_64' }); await x.run(script()); assert.equal(x.words(), 'one x64'); const r = bench({ cpu: 'x86_64', rosetta: true }); await r.run(script()); assert.equal(r.words(), 'one arm64', 'under Rosetta it is still an Apple chip');
});
test('without the right to Applications it goes into the home, and stays there', async () => {
  const a = bench(); chmodSync(a.apps, 0o555); const one = await a.run(script('one')); assert.equal(one.code, 0, one.out); assert.equal(a.words(join(a.home, 'Applications')), 'one arm64'); chmodSync(a.apps, 0o755);
  await a.run(script('two')); assert.equal(a.words(join(a.home, 'Applications')), 'two arm64'); assert.ok(!existsSync(join(a.apps, 'The Bakery.app')), 'never a second one');
});
test('a wrong file or a cut download installs nothing, and what is there stays', async () => {
  const a = bench(); await a.run(script('one')); const was = a.log(), good = script('two'); files.set('/1.0.0/The-Bakery-1.0.0-arm64.dmg', Buffer.from('something else'));
  const wrong = await a.run(good); assert.equal(wrong.code, 1); assert.match(wrong.out, /not the file it should be. Nothing was installed/); assert.equal(a.words(), 'one arm64'); assert.equal(a.log(), was);
  const s = script('two'); cut = true; const broke = await a.run(s); cut = false; assert.equal(broke.code, 1); assert.match(broke.out, /broke off/); assert.equal(a.words(), 'one arm64');
  const none = await a.run(s, { BAKERY_FROM: 'http://127.0.0.1:1' }); assert.equal(none.code, 1); assert.match(none.out, /Check your connection/);
});
test('a script that is cut anywhere runs nothing', async () => {
  const s = script(), end = s.lastIndexOf('the_bakery'), a = bench(); assert.equal(s.slice(end), 'the_bakery\n');
  const at = [...Array.from({ length: 24 }, (_, i) => Math.floor((end * (i + 1)) / 25)), end - 2, end, end + 4, end + 9];
  await Promise.all(at.map((i) => new Promise<void>((ok) => { const p = spawn('/bin/sh', [], { cwd: a.dir, env: { PATH: `${a.dir}/bin:/usr/bin:/bin`, HOME: a.home, TMPDIR: a.home, BAKERY_FROM: from, BAKERY_APPS: a.apps }, stdio: ['pipe', 'ignore', 'ignore'] }); p.stdin.on('error', () => {}); p.stdin.end(s.slice(0, i)); p.once('close', () => ok()); })));
  assert.equal(a.log(), ''); assert.deepEqual([readdirSync(a.apps), readdirSync(a.home)], [[], []]);
});
test('what is not supported hears it plainly, before anything is fetched', async () => {
  const s = script('one', Buffer.from('x')), says = async (sys: Parameters<typeof bench>[0], what: RegExp) => { const b = bench(sys), r = await b.run(s); assert.equal(r.code, 1); assert.match(r.out, what); assert.ok(!/Getting/.test(r.out)); assert.equal(b.log(), ''); };
  await says({ uname: 'FreeBSD' }, /runs on a Mac .* and on Ubuntu 24\.04/); await says({ uname: 'MINGW64_NT-10.0' }, /Ubuntu 24\.04/); await says({ mac: '12.7' }, /macOS 13 or newer/); await says({ root: true }, /without sudo/);
  await says({ uname: 'Linux', os: 'ID=debian\nVERSION_ID="12"\n' }, /Ubuntu 24\.04/); await says({ uname: 'Linux', os: 'ID=ubuntu\nVERSION_ID="22.04"\n' }, /Ubuntu 24\.04/); await says({ uname: 'Linux', cpu: 'riscv64' }, /Ubuntu 24\.04/);
  const b = bench(), r = await b.run(s.replace(/MAC_arm64=\w+/, 'MAC_arm64=none')); assert.equal(r.code, 1); assert.match(r.out, /no build for this computer yet/);
});
test('on Ubuntu: it says what sudo is for, then gives its files to the installer, which cannot eat the script', async () => {
  const d = join(TOP, 'linux'); mkdirSync(d); writeFileSync(join(d, 'bakery.sh'), 'echo "ARGS $1 $2 $(cat "$3")"; cat\n'); writeFileSync(join(d, 'code.bundle'), 'the code'); execFileSync('tar', ['-cf', join(d, 'x.tar'), '-C', d, 'bakery.sh', 'code.bundle']);
  const b = bench({ uname: 'Linux', cpu: 'aarch64' }), r = await b.run(script('one', readFileSync(join(d, 'x.tar')))); assert.equal(r.code, 0, r.out);
  assert.ok(r.out.indexOf('admin rights (sudo)') < r.out.indexOf('Getting')); assert.match(r.out, /ARGS install --from the code/); assert.match(b.log(), /^sudo sh \S+\/bakery\.sh install --from \S+\/code\.bundle\nsudo bakery open\n$/);
  const root = bench({ uname: 'Linux', cpu: 'x86_64', root: true }); writeFileSync(join(root.dir, 'bin/bakery'), '#!/bin/sh\necho LINK\n'); chmodSync(join(root.dir, 'bin/bakery'), 0o755); const o = await root.run(script('one', readFileSync(join(d, 'x.tar')))); assert.equal(o.code, 0, o.out); assert.match(o.out, /LINK/); assert.equal(root.log(), '', 'root needs no sudo');
});
test('it is short, for any sh, and tells nobody anything', () => {
  assert.ok(RAW.split('\n').length < 90); assert.match(RAW, /^#!\/bin\/sh\n/); assert.deepEqual([...RAW.matchAll(/https?:\/\/[^\s}"|]+/g)].map((m) => m[0]), ['https://bakery.lookit.space/install', 'https://github.com/thecandylane/thebakery/releases/download']); assert.ok(!/curl[^\n]*(-d|--data|-X|POST)/.test(RAW));
  for (const w of ['VERSION=0.0.0', 'MAC_arm64=none MAC_x64=none LINUX=none']) assert.equal(RAW.split(w).length, 2, w);
  for (const sh of ['/bin/sh', '/bin/dash', '/bin/bash'].filter((f) => existsSync(f))) execFileSync(sh, ['-n'], { input: RAW });
});
