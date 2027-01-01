import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { APP_OUTER, WALLS } from './client/walls.ts';
import { contentType, createDevServer, resolvePath } from './serve.ts';

const root = resolve('/srv/client');

test('resolvePath keeps a path inside root', () => {
  assert.equal(resolvePath(root, '/'), root);
  assert.equal(resolvePath(root, '/index.html'), `${root}/index.html`);
  assert.equal(resolvePath(root, '/windows/'), `${root}/windows`);
  assert.equal(resolvePath(root, '/mods/../desktop.ts'), `${root}/desktop.ts`);
  assert.equal(resolvePath(root, '/a%20b.txt'), `${root}/a b.txt`);
});

test('resolvePath refuses traversal, encoded or not, and NUL', () => {
  for (const bad of ['/../x', '/..', '/a/../../x', '/%2e%2e/x', '/%2E%2E%2Fx', '/a%2f..%2f..%2fx', '/x%00.ts', '/\0', '/%zz']) {
    assert.equal(resolvePath(root, bad), null, bad);
  }
  assert.equal(resolvePath(root, '/../client-evil/x'), null);
  // decoded once only: a double-encoded dot is just a file name
  assert.equal(resolvePath(root, '/%252e%252e/x'), `${root}/%2e%2e/x`);
});

test('contentType maps the served types', () => {
  assert.equal(contentType('a.html'), 'text/html; charset=utf-8');
  assert.equal(contentType('a.css'), 'text/css; charset=utf-8');
  assert.equal(contentType('a.js'), 'text/javascript; charset=utf-8');
  assert.equal(contentType('a.ts'), 'text/javascript; charset=utf-8');
  assert.equal(contentType('a.json'), 'application/json; charset=utf-8');
  assert.equal(contentType('a.svg'), 'image/svg+xml');
  assert.equal(contentType('a.png'), 'image/png');
  assert.equal(contentType('fonts/VT323-latin.woff2'), 'font/woff2');
  assert.equal(contentType('a.txt'), 'text/plain; charset=utf-8');
  assert.equal(contentType('A.HTML'), 'text/html; charset=utf-8');
  assert.equal(contentType('a.exe'), 'application/octet-stream');
});

test('the pages that sealed frames start from come with their walls', async () => {
  const s = createDevServer(new URL('./client', import.meta.url).pathname); await new Promise<void>((r) => s.listen(0, '127.0.0.1', r)); const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  try {
    for (const p of ['/sealed.html', '/sealed-page.html', '/sealed-probe.html']) {
      const r = await fetch(at + p), list = r.headers.get('connection-allowlist')!, csp = r.headers.get('content-security-policy')!;
      assert.equal(r.status, 200, p); assert.match(list, /; webrtc=block$/); assert.match(csp, /^default-src 'none'/); assert.match(csp, /; sandbox allow-scripts; frame-ancestors 'self'$/, 'an origin of its own, and in the desk only'); assert.equal(await r.text(), WALLS[p]!.body);
    }
    const outer = await fetch(`${at}/app-outer.html`); for (const [k, v] of Object.entries(APP_OUTER)) assert.equal(outer.headers.get(k), v); assert.match(APP_OUTER['Connection-Allowlist']!, /^\(response-origin\); redirects=block; webrtc=block$/); assert.equal((await fetch(`${at}/`)).headers.get('connection-allowlist'), null, 'the desk itself goes where it goes');
    const list = (p: string) => WALLS[p]!.headers['Connection-Allowlist']!; assert.ok(!list('/sealed-page.html').includes('response-origin'), 'a page of a chat does not reach the desk'); assert.ok(!list('/sealed.html').includes('https:'), 'a mod reaches no CDN');
    assert.equal((await fetch(`${at}/sealed-yes`)).headers.get('access-control-allow-origin'), '*'); const no = await fetch(`${at}/sealed-no`, { redirect: 'manual' }); assert.equal(no.status, 302); assert.equal(no.headers.get('location'), '/sealed-yes');
  } finally { s.close(); s.closeAllConnections(); }
});
