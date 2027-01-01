// The installed Mac app's own places, beside another Bakery and alone, and how it goes away again. node --test desk/mac.check.ts. Everything lies in a temp folder; no app is started and nothing goes to the real Trash.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { after, test } from 'node:test';
// @ts-expect-error: plain modules of the app, no types
import { envOf, other, place, serverAt } from './mac/place.mjs';
// @ts-expect-error: the same
import { placesOf, remove, stop } from './mac/remove.mjs';

const TOP = realpathSync(mkdtempSync(join(tmpdir(), 'mac-app-'))); after(() => rmSync(TOP, { recursive: true, force: true }));
const homeOf = (name: string) => { const h = join(TOP, name); mkdirSync(h); return h; }, all = async () => true, nobody = async () => null, write = (f: string, t: string) => { mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f, t); };
const quiet = { apps: [], open: all, at: nobody };

test('alone it takes the usual ports and the usual engine, and a data folder of its own', async () => {
  const h = homeOf('alone'), p = await place(h, quiet);
  assert.deepEqual([p.port, p.engine, p.paseo, p.data], [47911, 0, join(h, '.paseo'), join(h, 'Library/Application Support/The Bakery')]); assert.ok(!existsSync(p.paseo));
  const e = envOf(p, '/R', 'b1', h); assert.equal(e.PASEO_WS, undefined); assert.equal(e.DESK_PHONE_PORT, '47912'); assert.ok(!e.BAKERY_PATH.startsWith(':'));
  assert.ok(e.BAKERY_PATH.endsWith(`Paseo.app/Contents/Resources/bin:${join(p.data, 'engine/current/bin')}`), 'the engine the app fetches comes after any of the person’s own'); assert.equal(e.BAKERY_ENGINE, join(p.data, 'engine'));
});
test('beside another Bakery it shares neither port, folder nor engine, whatever shows that one', async () => {
  const signs: [string, (h: string) => void][] = [['data', (h) => mkdirSync(join(h, 'Library/Application Support/Bakery Desk/server'), { recursive: true })], ['app', (h) => mkdirSync(join(h, 'Applications/Bakery OS.app'), { recursive: true })],
    ['fence', (h) => write(join(h, '.paseo/bakery-fence/spaces.json'), '{"v":1,"spaces":{}}')], ['other desk', (h) => write(join(h, '.paseo/bakery-fence/spaces.json'), '{"v":1,"spaces":{},"desk":{"port":47911,"data":"/x"}}')]];
  for (const [name, lay] of signs) {
    const h = homeOf(name); lay(h); const p = await place(h, { open: all, at: nobody, apps: [join(h, 'Applications')] });
    assert.deepEqual([p.port, p.engine, p.paseo], [47921, 6777, join(p.data, 'paseo')], name);
    assert.equal(JSON.parse(readFileSync(join(p.paseo, 'config.json'), 'utf8')).daemon.listen, '127.0.0.1:6777'); assert.equal(envOf(p, '/R', 'b', h).BAKERY_OWN_ENGINE, '1');
  }
});
test('its own fence is no other Bakery; a port that is taken is not used, and what was decided stays', async () => {
  const h = homeOf('own'), files = join(h, 'Library/Application Support/The Bakery/server'); write(join(h, '.paseo/bakery-fence/spaces.json'), JSON.stringify({ v: 1, spaces: {}, desk: { port: 47911, data: files } }));
  assert.equal(other(h, files, []), false);
  const phone = await place(h, { ...quiet, open: async (p: number) => p !== 47912 }); assert.deepEqual([phone.port, phone.engine], [47921, 0], 'the phone’s door counts too');
  assert.equal((await place(h, quiet)).port, 47921); assert.equal((await place(h, { ...quiet, open: async (p: number) => p !== 47921 })).port, 47923, 'somebody else took it');
  assert.equal((await place(h, { ...quiet, open: async (p: number) => p !== 47923, at: async () => ({ app: 'x', pid: 1 }) })).port, 47923, 'its own server has it');
});
// A stand-in of the app's server, as a program of its own, so it can be ended
const standIn = async (build: string) => {
  const p = spawn(process.execPath, ['-e', `const s = require('node:http').createServer((_q, r) => r.end(JSON.stringify({ pid: process.pid, app: ${JSON.stringify(build)} }))).listen(0, '127.0.0.1', () => console.log(s.address().port))`], { stdio: ['ignore', 'pipe', 'inherit'] });
  return { p, port: Number(await new Promise((r) => p.stdout.once('data', (b) => r(String(b))))), gone: new Promise((r) => p.once('exit', r)) };
};
test('only a server of an installed app is ever ended', async () => {
  const s = createServer((_q, r) => r.end(JSON.stringify({ pid: process.pid }))); await new Promise<void>((r) => s.listen(0, '127.0.0.1', r)); const port = (s.address() as AddressInfo).port;
  assert.equal(await serverAt(port), null); await stop(port); await new Promise((r) => s.close(r));
  const mine = await standIn('b1'); assert.deepEqual(await serverAt(mine.port), { app: 'b1', pid: mine.p.pid }); await stop(mine.port); await mine.gone;
});
test('to remove it takes the fence off first, ends its server and leaves projects, Paseo and another Bakery alone', async () => {
  const lay = async (name: string, desk?: string) => {
    const h = homeOf(name), at = await place(h, quiet), s = await standIn('b'), bundle = join(h, 'The Bakery.app'), trash = join(h, 'Trash'), said = join(h, 'said'); mkdirSync(trash); at.port = s.port;
    write(join(bundle, 'Contents/Info.plist'), '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>a.b.c</string></dict></plist>');
    for (const f of ['.paseo/config.json', '.paseo/chats/a', 'Bakery/corner-bakery/index.html', 'Library/Caches/a.b.c/x', 'Library/Caches/bakery-fence/x', 'Library/Preferences/a.b.c.plist', 'Library/Preferences/other.plist']) write(join(h, f), 'x');
    if (desk !== '') write(join(h, '.paseo/bakery-fence/spaces.json'), JSON.stringify({ v: 1, spaces: {}, desk: { port: 1, data: desk ?? at.files } }));
    const setup = join(h, 'setup.mjs'); write(setup, `import { writeFileSync, existsSync } from 'node:fs'; if (existsSync(${JSON.stringify(join(h, 'closed'))})) process.exit(1); writeFileSync(${JSON.stringify(said)}, process.argv.slice(2).join() + process.env.PASEO_HOME);`);
    return { h, at, s, bundle, said, go: () => remove({ at, home: h, bundle, setup, env: { PATH: '/usr/bin:/bin', BAKERY_PATH: join(h, 'bin'), DESK_TEST: '1' }, trash: async (p: string) => { renameSync(p, join(trash, basename(p) + Math.random())); } }) };
  };
  const a = await lay('goes'); writeFileSync(join(a.h, 'closed'), ''); await assert.rejects(a.go(), /Open Paseo first/); assert.ok(existsSync(a.bundle) && existsSync(a.at.data) && await serverAt(a.at.port), 'nothing went'); rmSync(join(a.h, 'closed'));
  await a.go(); await a.s.gone; assert.equal(readFileSync(a.said, 'utf8'), `--remove${a.at.paseo}`);
  for (const f of [a.bundle, a.at.data, join(a.h, '.paseo/bakery-fence'), join(a.h, 'Library/Caches/a.b.c'), join(a.h, 'Library/Caches/bakery-fence'), join(a.h, 'Library/Preferences/a.b.c.plist')]) assert.ok(!existsSync(f), f);
  for (const f of ['.paseo/config.json', '.paseo/chats/a', 'Bakery/corner-bakery/index.html', 'Library/Preferences/other.plist']) assert.ok(existsSync(join(a.h, f)), f);
  const b = await lay('beside', '/another'); await b.go(); await b.s.gone; assert.ok(!existsSync(b.said) && existsSync(join(b.h, '.paseo/bakery-fence/spaces.json')) && existsSync(join(b.h, 'Library/Caches/bakery-fence')), 'the fence of another Bakery stays'); assert.ok(!existsSync(b.at.data));
  // An engine of its own ends too, and after the server: that one would wake it again
  const c = await lay('engine'), bin = join(c.h, 'bin/paseo'); c.at.engine = 6777; write(bin, `#!/bin/sh\n/usr/bin/curl -s -m 2 http://127.0.0.1:${c.at.port}/ >/dev/null && up=' with the server up'\necho "$*$up" > '${c.said}'\n`); chmodSync(bin, 0o755);
  await c.go(); await c.s.gone; assert.equal(readFileSync(c.said, 'utf8'), 'daemon stop\n');
  // One of the usual port ends too when it runs on the Node of this app, and stays when it runs on another
  for (const [name, node, ends] of [['ours', process.execPath, true], ['theirs', '/usr/bin/env', false]] as const) {
    const d = await lay(name), its = join(d.h, 'bin/paseo'), log = join(d.h, 'calls'); write(its, `#!/bin/sh\necho "$*" >> '${log}'\necho '{"localDaemon":"running","daemonNode":"${node}"}'\n`); chmodSync(its, 0o755); await d.go(); await d.s.gone; assert.equal(readFileSync(log, 'utf8').includes('daemon stop'), ends, name);
  }
  assert.deepEqual(placesOf({ data: '/d' }, '/h', ''), ['/d'], 'with no id, no folder of all apps');
});
test('the build names the app once, and no secret has a place in its scripts', () => {
  const read = (f: string) => readFileSync(join(import.meta.dirname, 'mac', f), 'utf8'), v = read('versions'), id = /^ID=(\S+)$/m.exec(v)![1]!, cask = read('the-bakery.rb');
  assert.ok(cask.includes(id)); assert.ok(cask.includes(`version "${/^VERSION=(\S+)$/m.exec(v)![1]}"`)); assert.match(v, /^NAME='The Bakery'$/m);
  assert.ok(!/--password|APPLE_ID=|set -x/.test(read('sign.sh') + read('build.sh'))); assert.equal((v.match(/=[0-9a-f]{64}$/gm) ?? []).length, 7);
});
