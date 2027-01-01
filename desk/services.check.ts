// What a row says, and whose container it is: node --test desk/services.check.ts
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { actOn, boxesIn, dbName, dropDatabase, nearest, portOf, real, stateOf as boxState } from './containers.ts';
import { best, loose, stateOf, written } from './services.ts';
import { mine } from '../node/docker.ts';

const at = (root: string, project = '/w/shop') => ({ root, project, name: 'shop', roots: ['/w/shop', '/w/shop/.trees/cart', '/w/shop-admin', '/w/client'] });
const c = (o: object) => JSON.stringify({ id: 'x', name: 'n', image: 'i', state: 'running', status: 'Up 2 minutes', ports: '', dir: '', svc: '', own: '', ...o });
test('a container belongs to the nearest space, and to nobody else', () => {
  assert.equal(nearest('/w/shop-admin/api', at('').roots), '/w/shop-admin', 'a longer name is not inside a shorter one');
  const all = [c({ id: '1', dir: '/w/shop', svc: 'web' }), c({ id: '2', dir: '/w/shop/.trees/cart', svc: 'web' }), c({ id: '3', dir: '/w/shop-admin' }), c({ id: '4', dir: '/w/client/infra' }), c({ id: '5' }), c({ id: '6', own: '/w/shop' }), c({ id: '7', own: '/w/client' }), 'not json'].join('\n');
  const ids = (root: string, project?: string) => boxesIn(all, at(root, project)).map((x) => x.id).sort();
  assert.deepEqual(ids('/w/shop'), ['1', '6']); assert.deepEqual(ids('/w/shop/.trees/cart'), ['2', '6'], 'a worktree: its own, and the database of its project');
  assert.deepEqual(ids('/w/client', '/w/client'), ['4', '7']); assert.deepEqual(ids('/w/shop-admin', '/w/shop-admin'), ['3']);
});
test('a folder that was typed through a link is the folder itself', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'real-'))), link = `${dir}-link`; symlinkSync(dir, link);
  try { assert.deepEqual((await real([c({ id: '1', dir: link }), c({ id: '2', dir: '/not/here' }), 'not json'].join('\n'))).split('\n').map((l) => l[0] === '{' ? JSON.parse(l).dir : l), [dir, '/not/here', 'not json']); } finally { rmSync(link); rmSync(dir, { recursive: true }); }
});
test('an engine is used only when its socket is this user\'s own', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sock-')), sock = join(dir, 'd.sock'), link = join(dir, 'link.sock'), s = createServer(); await new Promise<void>((r) => s.listen(sock, r)); symlinkSync(sock, link);
  try {
    assert.match(await mine(`unix://${link}`), /d\.sock$/, 'through a link, to where it really is');
    assert.equal(await mine(`unix://${link}`, (process.getuid?.() ?? 0) + 1), '', 'another user\'s');
    assert.equal(await mine(`unix://${dir}/none.sock`), ''); assert.equal(await mine('tcp://10.0.0.1:2375'), '', 'another machine\'s'); assert.equal(await mine('ssh://a@b'), '');
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }); }
});
test('states and ports', () => {
  assert.deepEqual([['running', 'Up 1 second'], ['running', 'Up 1 second (health: starting)'], ['running', 'Up 1 minute (healthy)'], ['running', 'Up 1 minute (unhealthy)'], ['exited', 'Exited (0) 2 days ago'], ['exited', 'Exited (137) 1 minute ago'], ['exited', 'Exited (1) 1 minute ago'], ['created', 'Created']].map(([a, b]) => boxState(a!, b!)), ['up', 'wait', 'up', 'bad', 'off', 'off', 'bad', 'off']);
  assert.deepEqual(portOf('0.0.0.0:8080->80/tcp, [::]:8080->80/tcp'), { port: 8080, web: true }); assert.deepEqual(portOf('127.0.0.1:5433->5432/tcp'), { port: 5433, web: false }); assert.deepEqual(portOf('5432/tcp'), { port: 0, web: false }, 'not open here');
  const s = (o: object) => ({ scriptName: 'web', type: 'service', port: 3000, lifecycle: 'running', health: null, exitCode: null, terminalId: 't', ...o });
  assert.deepEqual([s({}), s({ health: 'healthy' }), s({ health: 'unhealthy' }), s({ type: 'script' }), s({ lifecycle: 'stopped', exitCode: 1 }), s({ type: 'script', lifecycle: 'stopped', exitCode: 1 }), s({ type: 'script', lifecycle: 'stopped', exitCode: 130 })].map((x) => stateOf(x).state), ['wait', 'up', 'bad', 'up', 'off', 'bad', 'off']);
  assert.equal(best([{ s: s({ lifecycle: 'stopped' }), n: 1 }, { s: s({}), n: 2 }])!.n, 2, 'the workspace it runs in');
});
test('paseo.json keeps its indent; a database has a plain name', () => {
  assert.equal(written('{\n\t"a": 1\n}\n', { a: 1, scripts: {} }), '{\n\t"a": 1,\n\t"scripts": {}\n}\n'); assert.equal(written('', { a: 1 }), '{\n  "a": 1\n}\n');
  assert.equal(dbName("shop_fix-cart'; drop"), 'shop_fix_cart_drop'); assert.equal(dbName('--'), 'app');
});
test('nothing but the containers of the space is touched, and Remove takes only its database', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dock-')), sock = join(dir, 'd.sock'), did = join(dir, 'did'), cmd = join(dir, 'docker'), s = createServer(); await new Promise<void>((r) => s.listen(sock, r));
  const ps = [c({ id: 'db1', own: '/w/shop' }), c({ id: 'web1', dir: '/w/shop', svc: 'web' }), c({ id: 'other', dir: '/w/client' })].join('\n');   // a docker that only writes down what it is told
  writeFileSync(cmd, `#!/bin/sh\ncase $1 in context) echo '${JSON.stringify({ Current: true, DockerEndpoint: `unix://${sock}` })}' ;; version) echo 1 ;; ps) cat <<'E'\n${ps}\nE\n;; *) echo "$@" >> ${did} ;; esac\n`, { mode: 0o755 });
  const was = process.env.DESK_DOCKER; process.env.DESK_DOCKER = cmd;
  try {
    for (const id of ['web1', 'other', '']) await assert.rejects(dropDatabase(at('/w/shop'), id), /own database/);
    await assert.rejects(actOn(at('/w/shop'), 'other', 'stop'), /not a container of this space/);
    await actOn(at('/w/shop'), 'web1', 'stop'); await dropDatabase(at('/w/shop'), 'db1');
    assert.equal(readFileSync(did, 'utf8'), 'stop web1\nstop db1\nrm db1\n');
  } finally { if (was === undefined) delete process.env.DESK_DOCKER; else process.env.DESK_DOCKER = was; s.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('a program that picks the ports starts only with a Paseo that fences it', () => {
  const own = { worktree: { servicePorts: { portScript: './ports.sh' } } };
  assert.deepEqual(['0.22.3', '', '0.21.9', '0.22.4', '0.23.0', '1.0.0'].map((v) => loose(own, v)), [true, true, true, false, false, false]);
  assert.equal(loose({ worktree: { servicePorts: { range: '4000-4100' } } }, '0.22.3'), false); assert.equal(loose(undefined, '0.22.3'), false);
});
