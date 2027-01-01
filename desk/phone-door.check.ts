// node --test desk/phone-door.check.ts: the phone's way in, on ports of its own, with a stand-in for the desk behind it and for Tailscale. Every line of the door's promise is tried the wrong way round.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { RequestListener } from 'node:http';
import { Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { bytesMedia, giveMedia } from './media.ts';
import { CAN, WALL, doorsOf, fence, PHONE_PORT, real } from './engine/server/fence.ts';
import { DOCS, NOTES, forPhone, GETS, LIMITS, phoneDoor, POSTS, serveOf, TERM } from './phone-door.ts';
import type { Own } from './phone-door.ts';
import { WALLS } from '../client/walls.ts';
import type { Terms, Told } from './phone-term.ts';

const ME = 'owner@example.com', NAME = 'mac.tail1234.ts.net', MIN = 60000;
interface Said { status: number; headers: Record<string, any>; text: string; json: any }
interface Ask { method?: string; body?: unknown; raw?: string; headers?: Record<string, string | undefined> }

async function place(own?: Record<string, Own>, name?: string, { media, ...more }: { terms?: Terms; apart?: boolean; docs?: boolean; media?: RequestListener } = {}) {
  const data = mkdtempSync(join(tmpdir(), 'phone-')), asked: { method: string; url: string; headers: any; body: any }[] = [], ran: string[][] = [], logs: string[] = [];
  let hold: (() => void) | null = null, holding = false, cutting = false, t = Date.UTC(2026, 11, 23), cfg: any = {};
  const desk = createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c; asked.push({ method: q.method!, url: q.url!, headers: q.headers, body: b ? JSON.parse(b) : null });
    if (cutting) { q.socket.destroy(); return; }
    if (media && q.url!.startsWith('/live/media?')) return media(q, r);
    if (holding) { r.writeHead(200, { 'Content-Type': 'text/plain' }); r.write('begun'); hold = () => r.end(); return; }
    r.writeHead(200, { 'Content-Type': q.url!.startsWith('/live/') ? 'application/json' : 'text/html' });
    r.end(q.url === '/live/state' ? JSON.stringify({ pid: 1, baker: 'b', later: 'secret', load: 5, tickets: true, flows: { runs: ['secret'] }, phones: ['secret'], machines: [{ id: 'laptop', title: 'M', kind: 'laptop', online: true, key: 'secret' }], projects: [{ id: 'p', title: 'p', path: '/p', color: 'red', key: 'secret' }], agents: [{ id: 'a', title: 'A', asks: [], key: 'secret' }] }) : '{"ok":true}');
  });
  await new Promise<void>((r) => desk.listen(0, '127.0.0.1', r)); const spare = createServer(); await new Promise<void>((r) => spare.listen(0, '127.0.0.1', r)); const port = (spare.address() as AddressInfo).port; await new Promise((r) => spare.close(r));
  const tailscale = async (a: string[]) => {
    ran.push(a); if (a[0] === 'status') return JSON.stringify({ Self: { DNSName: `${NAME}.` } }); if (a[1] === 'status') return JSON.stringify(cfg);
    if (a.at(-1) === 'off') { delete cfg.TCP[port]; delete cfg.Web[`${NAME}:${port}`]; } else { cfg = { ...cfg, TCP: { ...cfg.TCP, [port]: { HTTPS: true } }, Web: { ...cfg.Web, [`${NAME}:${port}`]: { Handlers: { '/': { Proxy: `http://127.0.0.1:${port}` } } } } }; }
    return '';
  };
  const make = () => phoneDoor({ data, desk: (desk.address() as AddressInfo).port, port, tailscale, pass: () => ({ 'x-bakery-door': 'the-desks-key' }), now: () => t, log: (l) => logs.push(l), own, name, ...more });
  let door = make();
  const go = (path: string, o: Ask = {}): Promise<Said> => new Promise((done, fail) => {
    const text = o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)), head: Record<string, string | undefined> = { Host: `${NAME}:${port}`, 'Tailscale-User-Login': ME, ...(text === undefined ? {} : { Origin: `https://${NAME}:${port}`, 'Content-Type': 'application/json' }), ...o.headers };
    const r = request({ host: '127.0.0.1', port, path, method: o.method ?? (text === undefined ? 'GET' : 'POST'), headers: Object.fromEntries(Object.entries(head).filter(([, v]) => v !== undefined)) as Record<string, string>, agent: false }, (m) => { let b = ''; m.setEncoding('utf8'); m.on('data', (x) => { b += x; }); m.on('error', fail); m.on('end', () => { let json: any = null; try { json = JSON.parse(b); } catch { /* a page */ } done({ status: m.statusCode!, headers: m.headers, text: b, json }); }); });
    r.on('error', fail); r.setTimeout(5000, () => r.destroy(new Error('no answer'))); r.end(text);
  });
  const code = async (): Promise<string> => (await door.act({ op: 'add' }) as any).code;
  const letIn = async (login = ME): Promise<string> => { const r = await go('/pair', { body: { code: await code() }, headers: { 'Tailscale-User-Login': login, 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0)' } }); assert.equal(r.status, 200, r.text); return String(r.headers['set-cookie'][0]).split(';')[0]!; };
  return { data, asked, ran, logs, go, code, letIn, port, get door() { return door; }, again: () => { door.stop(); door = make(); }, tick: (ms: number) => { t += ms; }, cfg: (c?: any) => (c === undefined ? cfg : (cfg = c)),
    cut: () => { cutting = true; }, shut: () => new Promise<void>((r) => { desk.close(() => r()); desk.closeAllConnections(); }), slow: () => { holding = true; return () => { holding = false; hold?.(); }; }, end: () => { door.stop(); desk.close(); desk.closeAllConnections(); rmSync(data, { recursive: true, force: true }); } };
}
const refused = (p: Promise<unknown>) => assert.rejects(p, /ECONNREFUSED|ECONNRESET/);

test('it listens only for a phone or an open code, and the code is typed once, soon, and not guessed', async () => {
  const x = await place();
  try {
    x.door.wake(); await refused(x.go('/'));
    await assert.rejects(x.code(), /Turn it on first/); await x.door.act({ op: 'on' });
    const first = await x.code(); assert.match(first, /^[34679ACDEFGHJKMNPQRTUVWXY]{8}$/);
    assert.ok(!('code' in await x.door.act({ op: 'list' })), 'it is told once'); assert.equal((await x.go('/')).status, 200);
    const second = await x.code(); assert.equal((await x.go('/pair', { body: { code: first } })).status, 403, 'one open at a time');
    const typed = `${second.slice(0, 4)}-${second.slice(4)}`.toLowerCase(), ok = await x.go('/pair', { body: { code: typed } }); assert.equal(ok.status, 200);
    assert.match(ok.headers['set-cookie'][0], /^__Host-bakery=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=\d+$/);
    assert.equal((await x.go('/pair', { body: { code: second } })).status, 403, 'a code is good once');
    const old = await x.code(); x.tick(5 * MIN); assert.equal((await x.go('/pair', { body: { code: old } })).status, 403, 'not after five minutes');
    const near = await x.code(); x.tick(5 * MIN - 1); for (let i = 0; i < 4; i++) assert.equal((await x.go('/pair', { body: { code: 'AAAAAAAA' } })).status, 403); assert.equal((await x.go('/pair', { body: { code: near } })).status, 200, 'the fifth try still counts');
    const five = await x.code(); for (let i = 0; i < 5; i++) await x.go('/pair', { body: { code: 'AAAAAAAA' } }); assert.equal((await x.go('/pair', { body: { code: five } })).status, 403, 'a sixth try never');
    for (const body of [{}, { code: null }, { code: ['A'] }, [], 'x']) { await x.code(); assert.equal((await x.go('/pair', { body })).status, 403); }
    const shut = await x.code(); await x.door.act({ op: 'shut' }); assert.equal((await x.go('/pair', { body: { code: shut } })).status, 403);
    for (const p of (await x.door.act({ op: 'list' }) as any).phones) await x.door.act({ op: 'remove', id: p.id });
    await refused(x.go('/'));
  } finally { x.end(); }
});

test('the pages that sealed frames start from: their walls and not the door\'s, with no key asked for, and still not for a stranger', async () => {
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); await x.code();
    for (const [path, w] of Object.entries(WALLS)) {
      const r = await x.go(path, { headers: { Origin: 'null' } }); assert.equal(r.status, w.status, path); assert.equal(r.text, w.body); for (const [k, v] of Object.entries(w.headers)) assert.equal(r.headers[k.toLowerCase()], v, `${path} ${k}`); assert.equal(r.headers['x-frame-options'], 'SAMEORIGIN');
      assert.equal((await x.go(path, { headers: { 'Tailscale-User-Login': undefined } })).status, 403, 'nobody named'); assert.equal((await x.go(path, { headers: { Host: 'evil.example' } })).status, 403);
    }
    assert.equal((await x.go('/sealed-other.html')).status, 403); assert.deepEqual(x.asked, [], 'the desk was not asked');
  } finally { x.end(); }
});

test('who is let in: the cookie, its login, this Mac\'s name, and nobody Tailscale does not name', async () => {
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); const Cookie = await x.letIn(), n = x.asked.length, key = Cookie.split('=')[1]!, bad = key.slice(0, -2) + (key.endsWith('AA') ? 'BB' : 'AA');
    const none = async (what: string, headers: Ask['headers']) => {
      for (const path of ['/live/state', '/live/chat?id=a', '/boot.ts', '/live/pic?key=x', '/phone-sw.ts']) { const r = await x.go(path, { headers: { Cookie, ...headers } }); assert.equal(r.status, 403, `${what}: ${path}`); }
      assert.equal((await x.go('/live/send', { body: { id: 'a', text: 'hi' }, headers: { Cookie, ...headers } })).status, 403, `${what}: send`);
      assert.ok(!(await x.go('/', { headers: { Cookie, ...headers } })).text.includes('{"ok":true}'), `${what}: the page`);
    };
    await none('no cookie', { Cookie: undefined }); await none('a wrong cookie', { Cookie: `__Host-bakery=${bad}` }); await none('a cookie of another name', { Cookie: `bakery=${key}` });
    await none('another login', { 'Tailscale-User-Login': 'other@example.com' }); await none('no login', { 'Tailscale-User-Login': undefined }); await none('an empty login', { 'Tailscale-User-Login': '' }); await none('Funnel', { 'Tailscale-Funnel-Request': '?1' });
    for (const Host of [`127.0.0.1:${x.port}`, `localhost:${x.port}`, NAME, `${NAME}:443`, `evil.example:${x.port}`, `x.${NAME}:${x.port}`]) { await none(`host ${Host}`, { Host }); assert.equal((await x.go('/', { headers: { Host } })).status, 403, 'not even the page for the code'); assert.equal((await x.go('/pair', { body: { code: 'A' }, headers: { Host } })).status, 403); }
    for (const headers of [{ 'Tailscale-User-Login': undefined }, { 'Tailscale-User-Login': '' }, { 'Tailscale-Funnel-Request': '?1' }]) { assert.equal((await x.go('/', { headers })).status, 403); const code = await x.code(); assert.equal((await x.go('/pair', { body: { code }, headers })).status, 403, 'a right code from nobody'); }
    assert.equal(x.asked.length, n, 'none of it reached the desk');
    const page = await x.go('/', { headers: { Cookie } });   // made first: the state never waits for a page
    const state = await x.go('/live/state', { headers: { Cookie } });
    assert.equal(state.status, 200);
    assert.equal((await x.go(`/live/state?v=${state.json.v}`, { headers: { Cookie } })).status, 204);
    assert.ok(page.text.includes(`content="${state.json.shell}"`));
    // the first load is every file the page names; the later chunks are the rest of what its worker keeps
    const files = [...page.text.matchAll(/"(\/phone-[a-z0-9-]+\.(?:js|css))"/g)].map((m) => m[1]!), all: string[] = JSON.parse(/^const SHELL = (.*);$/m.exec((await x.go('/phone-sw.ts', { headers: { Cookie } })).text)![1]!).files, later = all.filter((f) => !files.includes(f));
    assert.deepEqual(files.filter((f) => !all.includes(f)), []); assert.ok(files.length >= 3 && later.length >= 3, `${files.length} and ${later.length}`);
    const code = new Map<string, string>(); for (const path of all) if (path.endsWith('.js')) code.set(path, (await x.go(path, { headers: { Cookie } })).text);
    const top = (path: string) => [...code.get(path)!.matchAll(/(?:from|import)\s*"\.(\/phone-[a-z0-9-]+\.js)"/g)].map((m) => m[1]!);
    for (const f of files) if (f.endsWith('.js')) assert.deepEqual(top(f).filter((t) => !files.includes(t)), [], `${f} loads nothing the page does not name: that would be one more round trip`);
    for (const [what, words] of [['git-view', 'gv-restore'], ['small-jobs-menu', 'Same as the chat'], ['rules-list', 'Full: the oldest stay'], ['phone-term', 'No terminals'], ['phone-notes', 'No notes'], ['phone-docs', 'No documents'], ['phone-sheets', 'No sheets'], ['phone-data', 'No looks'], ['phone-board', 'No boards'], ['phone-slides', 'No decks'], ['phone-solids', 'No models'], ['phone-designs', 'No designs'], ['phone-agents', 'Stop them all?'], ['phone-more', '.gv-name'], ['media', 'media-play'], ['phone-pics', 'pics-big'], ['phone-add', 'Name in Tailscale'], ['jobs-view', 'jb-wrap'], ['phone-lists', 'No new pictures'], ['phone-new', 'No agent program answered']]) { const at = [...code].filter(([, t]) => t.includes(words!)).map(([f]) => f); assert.ok(at.length === 1 && later.includes(at[0]!), `${what} is loaded later: ${at}`); }
    let bytes = 0, rest = 0;
    for (const path of later) rest += Number((await x.go(path, { headers: { Cookie, 'Accept-Encoding': 'gzip' } })).headers['content-length']);
    for (const path of files) {
      const r = await x.go(path, { headers: { Cookie, 'Accept-Encoding': 'gzip' } });
      assert.equal(r.status, 200); assert.equal(r.headers['content-encoding'], 'gzip');
      const br = await x.go(path, { headers: { Cookie, 'Accept-Encoding': 'gzip, deflate, br' } }); assert.equal(br.headers['content-encoding'], 'br'); assert.ok(Number(br.headers['content-length']) < Number(r.headers['content-length']), `${path}: br is smaller`);
      assert.match(String(r.headers['cache-control']), /immutable/);
      bytes += Number(r.headers['content-length']);
    }
    assert.ok(bytes < 118_000, `script and styles on wire: ${bytes} bytes`);
    console.log(`phone script and styles: ${bytes} compressed bytes in ${files.length} files at first, ${rest} in ${later.length} later`);
    assert.equal((await x.go('/boot.ts', { headers: { Cookie: `a=1; ${Cookie}; b=2` } })).status, 200);
    x.again(); x.door.wake(); await new Promise((r) => setTimeout(r, 100)); assert.equal((await x.go('/live/state', { headers: { Cookie } })).status, 200, 'and after a restart');
    x.tick(31 * 864e5); await none('a phone not seen for 30 days', {}).catch((e) => { if (!/ECONNREFUSED|ECONNRESET/.test(e.code ?? e.message)) throw e; }); assert.deepEqual((await x.door.act({ op: 'list' }) as any).phones, []);
  } finally { x.end(); }
});

test('a removed phone is out at once, in the middle of an answer too', async () => {
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); const Cookie = await x.letIn(), stays = await x.letIn(), [one] = (await x.door.act({ op: 'list' }) as any).phones, done = x.slow();
    const half = x.go('/live/chat?id=a', { headers: { Cookie } }).then(() => 'whole', () => 'cut'); for (let i = 0; i < 200 && !x.asked.some((a) => a.url === '/live/chat?id=a&n=30'); i++) await new Promise((r) => setTimeout(r, 10)); await new Promise((r) => setTimeout(r, 50));
    const at = Date.now(); await x.door.act({ op: 'remove', id: one.id }); assert.equal(await half, 'cut'); assert.ok(Date.now() - at < 2000, 'at once'); done();
    assert.equal((await x.go('/live/state', { headers: { Cookie } })).status, 403); assert.equal((await x.go('/live/state', { headers: { Cookie: stays } })).status, 200, 'the other one stays');
  } finally { x.end(); }
});

test('a sound goes through in parts, and a server that lies about it is not believed', async () => {
  const song = Buffer.concat([Buffer.from('ID3\x04'), Buffer.alloc(200000, 7)]), evil = Buffer.from('<!doctype html><script>alert(1)</script>');
  const honest = (data: Buffer): RequestListener => (q, r) => { void giveMedia(q, r, bytesMedia(data, true)!, { name: 'in/my song.mp3', save: q.url!.includes('save') }); };
  const liar: RequestListener = (q, r) => { const [, from = 0] = /bytes=(\d+)/.exec(q.headers.range ?? '') ?? []; r.writeHead(206, { 'Content-Type': 'text/html', 'Content-Range': 'bytes 0-1/2<x>', 'Content-Disposition': 'inline; filename="a.html"', 'Set-Cookie': 'a=b', 'Content-Security-Policy': '', 'X-Pages': '1;x' }); r.end(evil.subarray(Number(from))); };
  for (const apart of [false, true]) {
    const page = { build: async () => { /* made */ }, version: () => 'v', serve: async () => false };
    const x = await place(undefined, undefined, { media: honest(song), apart, ...(apart ? { page } : {}) } as any);
    try {
      await x.door.act({ op: 'on' }); const Cookie = await x.letIn(), go = (path: string, headers = {}) => x.go(path, { headers: { Cookie, ...headers } }), last = () => x.asked.at(-1)!;
      const all = await go('/live/media?id=a&path=s.mp3&secret=1'); assert.equal(last().url, '/live/media?id=a&path=s.mp3'); assert.equal(all.status, 200); assert.equal(all.headers['content-type'], 'audio/mpeg'); assert.equal(all.headers['content-length'], String(song.length)); assert.match(all.headers['content-security-policy'], /^sandbox;/);
      const part = await go('/live/media?id=a&path=s.mp3', { Range: 'bytes=100000-100003' }); assert.equal(part.status, 206); assert.equal(part.text.length, 4); assert.equal(part.headers['content-range'], `bytes 100000-100003/${song.length}`); assert.equal(part.headers['content-type'], 'audio/mpeg', 'a part in the middle too');
      assert.equal((await go('/live/media?id=a&path=s.mp3', { Range: 'bytes=900000-' })).status, 416);
      const save = await go('/live/media?id=a&path=s.mp3&save=1'); assert.equal(save.headers['content-type'], 'application/octet-stream'); assert.equal(save.headers['content-disposition'], "attachment; filename*=UTF-8''my%20song.mp3");
    } finally { x.end(); }
    // an output of no known kind: bare bytes, never a page
    const y = await place(undefined, undefined, { media: honest(evil), apart, ...(apart ? { page } : {}) } as any);
    try {
      await y.door.act({ op: 'on' }); const Cookie = await y.letIn(), r = await y.go('/live/media?id=a&out=page-1&secret=1', { headers: { Cookie } });
      assert.equal(y.asked.at(-1)!.url, '/live/media?id=a&out=page-1'); assert.equal(r.status, 200); assert.equal(r.headers['content-type'], 'application/octet-stream'); assert.match(r.headers['content-disposition'], /^attachment/); assert.match(r.headers['content-security-policy'], /^sandbox/);
    } finally { y.end(); }
  }
  const x = await place(undefined, undefined, { media: liar, apart: true, page: { build: async () => { /* made */ }, version: () => 'v', serve: async () => false } } as any);
  try {
    await x.door.act({ op: 'on' }); const Cookie = await x.letIn();
    for (const headers of [{}, { Range: 'bytes=3-' }]) { const r = await x.go('/live/media?id=a&path=s.mp3', { headers: { Cookie, ...headers } }); assert.equal(r.status, 502); assert.match(r.headers['content-type'], /^application\/json/); assert.ok(!r.text.includes('script')); assert.deepEqual([r.headers['content-range'], r.headers['set-cookie'], r.headers['x-pages']], [undefined, undefined, undefined]); }
    assert.equal((await x.go('/live/media?id=a&path=s.pdf&page=1', { headers: { Cookie } })).status, 502, 'a page that is no picture');
  } finally { x.end(); }
});

test('what changes something is a POST of our own page', async () => {
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); const Cookie = await x.letIn(), n = x.asked.length, body = { id: 'a' };
    for (const Origin of [undefined, 'null', 'https://evil.example', `https://${NAME}`, `http://${NAME}:${x.port}`]) { assert.equal((await x.go('/live/stop', { body, headers: { Cookie, Origin } })).status, 403, String(Origin)); assert.equal((await x.go('/pair', { body: { code: 'A' }, headers: { Origin } })).status, 403); }
    for (const type of [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'application/jsonp']) assert.equal((await x.go('/live/stop', { body, headers: { Cookie, 'Content-Type': type } })).status, 403, String(type));
    for (const act of Object.keys(POSTS)) assert.equal((await x.go(`/live/${act}?id=a`, { headers: { Cookie } })).status, 404, `GET ${act}`);
    for (const method of ['PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD']) assert.equal((await x.go('/live/stop', { method, headers: { Cookie } })).status, 405, method);
    assert.equal(x.asked.length, n);
    const r = await x.go('/live/state', { headers: { Cookie, Origin: 'https://evil.example' } }); assert.equal(r.headers['access-control-allow-origin'], undefined); assert.equal(r.headers['strict-transport-security'], undefined);
    assert.deepEqual([r.headers['referrer-policy'], r.headers['x-content-type-options'], r.headers['x-frame-options'], r.headers['cache-control']], ['no-referrer', 'nosniff', 'DENY', 'no-store']);
  } finally { x.end(); }
});

test('documents: to read, write and name, on this Mac\'s own door and page, and nothing else of them', async () => {
  assert.deepEqual(DOCS, { get: ['id', 'rev', 'v', 'q', 'pic'], new: ['title', 'delta'], save: ['id', 'rev', 'key', 'delta', 'change'], set: ['id', 'title'] });
  for (const [more, may] of [[{ docs: true }, true], [{}, false], [{ docs: true, apart: true }, false]] as const) {
    const x = await place(undefined, undefined, more);
    try {
      await x.door.act({ op: 'on' }); const headers = { Cookie: await x.letIn() }; assert.equal((await x.go('/live/state', { headers })).json?.docs, may || undefined); let n = x.asked.length;
      const good = ['', '?v=3&q=a%20b', '?id=d&rev=2', '?pic=ab'], posts = [{ op: 'new' }, { op: 'save', id: 'd', rev: 1, key: 'k.1', delta: [], change: [] }, { op: 'set', id: 'd', title: 'T' }];
      for (const q of good) assert.equal((await x.go(`/live/docs${q}`, { headers })).status, may ? 200 : 404, q); for (const body of posts) assert.equal((await x.go('/live/docs', { body, headers })).status, may ? 200 : 404, body.op);
      assert.equal(x.asked.length, may ? n += 7 : n); if (may) assert.deepEqual(x.asked.at(-1)!.body, posts[2]);
      for (const q of ['?bin', '?id=d&as=pdf', '?id=d&versions', '?id=d&version=1', '?id=d&ask=a', '?op=get', '?file=a.md']) assert.equal((await x.go(`/live/docs${q}`, { headers })).status, 404, q);
      for (const body of [{ op: 'drop', id: 'd' }, { op: 'agent', do: 'list' }, { op: 'refuse', id: 'd' }, { op: 'get' }, { op: 'save', id: 'd', settle: 'a' }, { op: 'set', id: 'd', look: {} }, { op: 'constructor' }, { op: ['new'], id: 1 }, {}]) assert.equal((await x.go('/live/docs', { body, headers })).status, 404, JSON.stringify(body));
      for (const q of ['?pic', '?file=a.md']) assert.equal((await x.go(`/live/docs${q}`, { body: { op: 'new' }, headers })).status, 404, q); assert.equal((await x.go('/live/docs')).status, 403, 'and only for a phone');
      assert.equal(x.asked.length, n, 'none of it reached the desk');
    } finally { x.end(); }
  }
});

test('notes: to read, write, throw away and put back, on this Mac\'s own door and page, and nothing else of them', async () => {
  assert.deepEqual(NOTES, { get: ['id', 'rev', 'v', 'q'], save: ['id', 'rev', 'key', 'delta', 'change'], drop: ['id'], back: ['id'] });
  for (const [more, may] of [[{ docs: true }, true], [{}, false], [{ docs: true, apart: true }, false]] as const) {
    const x = await place(undefined, undefined, more);
    try {
      await x.door.act({ op: 'on' }); const headers = { Cookie: await x.letIn() }; assert.equal((await x.go('/live/state', { headers })).json?.notes, may || undefined); let n = x.asked.length;
      for (const q of ['', '?v=3&q=a%20b', '?id=d&rev=2']) assert.equal((await x.go(`/live/notes${q}`, { headers })).status, may ? 200 : 404, q); for (const body of [{ op: 'save', id: 'd', rev: 0, key: 'k.1', delta: [], change: [] }, { op: 'drop', id: 'd' }, { op: 'back', id: 'd' }]) assert.equal((await x.go('/live/notes', { body, headers })).status, may ? 200 : 404, body.op);
      assert.equal(x.asked.length, may ? n += 6 : n);
      for (const q of ['?bin', '?id=d&as=md', '?id=d&versions', '?pic=ab', '?op=get']) assert.equal((await x.go(`/live/notes${q}`, { headers })).status, 404, q);
      for (const body of [{ op: 'old', text: 'x' }, { op: 'add', text: 'x' }, { op: 'agent', do: 'list' }, { op: 'set', id: 'd', look: {} }, { op: 'drop', id: 'd', all: 1 }, { text: 'x' }, {}]) assert.equal((await x.go('/live/notes', { body, headers })).status, 404, JSON.stringify(body));
      assert.equal((await x.go('/live/notes')).status, 403, 'and only for a phone'); assert.equal(x.asked.length, n, 'none of it reached the desk');
    } finally { x.end(); }
  }
});

test('data: the list, some rows and the chart of a look; no question, no file, nothing changed', async () => {
  for (const [more, may] of [[{ docs: true }, true], [{}, false], [{ docs: true, apart: true }, false]] as const) {
    const x = await place(undefined, undefined, more);
    try {
      await x.door.act({ op: 'on' }); const headers = { Cookie: await x.letIn() }; assert.equal((await x.go('/live/state', { headers })).json?.data, may || undefined); let n = x.asked.length;
      for (const q of ['', '?v=3&q=a', '?id=d&view=1&from=100&n=100&rev=4', '?id=d&view=chart']) assert.equal((await x.go(`/live/data${q}`, { headers })).status, may ? 200 : 404, q); assert.equal(x.asked.length, may ? n += 4 : n);
      for (const q of ['?id=d', '?view=1', '?bin', '?id=d&as=csv', '?id=d&view=1&versions', '?id=d&ask=a', '?file=a.csv']) assert.equal((await x.go(`/live/data${q}`, { headers })).status, 404, q);
      for (const body of [{ op: 'answer', look: {} }, { op: 'pick' }, { op: 'new' }, { op: 'save', id: 'd' }, { op: 'drop', id: 'd' }, { op: 'agent', do: 'list' }, { op: 'sheet', id: 'd' }, { op: 'out', chat: 'a', out: 'b' }, {}]) assert.equal((await x.go('/live/data', { body, headers })).status, 404, JSON.stringify(body)); assert.equal((await x.go('/live/data')).status, 403); assert.equal(x.asked.length, n, 'none of it reached the desk');
    } finally { x.end(); }
  }
});

test('boards: the list and one board as a picture; no file, nothing changed', async () => {
  for (const [more, may] of [[{ docs: true }, true], [{}, false], [{ docs: true, apart: true }, false]] as const) {
    const x = await place(undefined, undefined, more);
    try {
      await x.door.act({ op: 'on' }); const headers = { Cookie: await x.letIn() }; assert.equal((await x.go('/live/state', { headers })).json?.boards, may || undefined); let n = x.asked.length;
      for (const q of ['', '?v=3&q=a', '?id=d&view=1&rev=4']) assert.equal((await x.go(`/live/boards${q}`, { headers })).status, may ? 200 : 404, q); assert.equal(x.asked.length, may ? n += 3 : n);
      for (const q of ['?id=d', '?view=1', '?bin', '?id=d&as=svg', '?id=d&view=1&versions', '?id=d&ask=a', '?pic=a', '?id=d&view=1&from=2']) assert.equal((await x.go(`/live/boards${q}`, { headers })).status, 404, q);
      for (const body of [{ op: 'new' }, { op: 'save', id: 'd' }, { op: 'drop', id: 'd' }, { op: 'agent', do: 'list' }, { op: 'out', chat: 'a', out: 'b' }, {}]) assert.equal((await x.go('/live/boards', { body, headers })).status, 404, JSON.stringify(body)); assert.equal((await x.go('/live/boards')).status, 403); assert.equal(x.asked.length, n, 'none of it reached the desk');
    } finally { x.end(); }
  }
});
test('slides: the list and one slide as a picture; no file, nothing changed', async () => {
  for (const [more, may] of [[{ docs: true }, true], [{}, false], [{ docs: true, apart: true }, false]] as const) {
    const x = await place(undefined, undefined, more);
    try {
      await x.door.act({ op: 'on' }); const headers = { Cookie: await x.letIn() }; assert.equal((await x.go('/live/state', { headers })).json?.slides, may || undefined); let n = x.asked.length;
      for (const q of ['', '?v=3&q=a', '?id=d&view=1&at=2&rev=4']) assert.equal((await x.go(`/live/slides${q}`, { headers })).status, may ? 200 : 404, q); assert.equal(x.asked.length, may ? n += 3 : n);
      for (const q of ['?id=d', '?view=1', '?bin', '?id=d&as=pptx', '?id=d&view=1&versions', '?id=d&ask=a', '?pic=a', '?id=d&view=1&from=2', '?id=d&at=2']) assert.equal((await x.go(`/live/slides${q}`, { headers })).status, 404, q);
      for (const body of [{ op: 'new' }, { op: 'save', id: 'd' }, { op: 'drop', id: 'd' }, { op: 'agent', do: 'list' }, { op: 'out', chat: 'a', out: 'b' }, {}]) assert.equal((await x.go('/live/slides', { body, headers })).status, 404, JSON.stringify(body)); assert.equal((await x.go('/live/slides')).status, 403); assert.equal(x.asked.length, n, 'none of it reached the desk');
    } finally { x.end(); }
  }
});
test('models: the list and the bodies of one; no file, nothing changed', async () => {
  for (const [more, may] of [[{ docs: true }, true], [{}, false], [{ docs: true, apart: true }, false]] as const) {
    const x = await place(undefined, undefined, more);
    try {
      await x.door.act({ op: 'on' }); const headers = { Cookie: await x.letIn() }; assert.equal((await x.go('/live/state', { headers })).json?.solids, may || undefined); let n = x.asked.length;
      for (const q of ['', '?v=3&q=a', '?id=d&view=1&rev=4']) assert.equal((await x.go(`/live/solids${q}`, { headers })).status, may ? 200 : 404, q); assert.equal(x.asked.length, may ? n += 3 : n);
      for (const q of ['?id=d', '?view=1', '?bin', '?id=d&as=stl', '?id=d&view=1&versions', '?id=d&ask=a', '?pic=a', '?id=d&view=1&at=2']) assert.equal((await x.go(`/live/solids${q}`, { headers })).status, 404, q);
      for (const body of [{ op: 'new' }, { op: 'save', id: 'd' }, { op: 'drop', id: 'd' }, { op: 'agent', do: 'list' }, { op: 'out', chat: 'a', out: 'b' }, {}]) assert.equal((await x.go('/live/solids', { body, headers })).status, 404, JSON.stringify(body)); assert.equal((await x.go('/live/solids')).status, 403); assert.equal(x.asked.length, n, 'none of it reached the desk');
    } finally { x.end(); }
  }
});
test('designs: the list, one frame, and which one is picked; no file, nothing else changed', async () => {
  for (const [more, may] of [[{ docs: true }, true], [{}, false], [{ docs: true, apart: true }, false]] as const) {
    const x = await place(undefined, undefined, more);
    try {
      await x.door.act({ op: 'on' }); const headers = { Cookie: await x.letIn() }; assert.equal((await x.go('/live/state', { headers })).json?.designs, may || undefined); let n = x.asked.length;
      for (const q of ['', '?v=3&q=a', '?id=d&view=1&at=2&rev=4']) assert.equal((await x.go(`/live/designs${q}`, { headers })).status, may ? 200 : 404, q); assert.equal(x.asked.length, may ? n += 3 : n);
      for (const q of ['?id=d', '?view=1', '?bin', '?id=d&as=html', '?id=d&view=1&versions', '?id=d&ask=a', '?pic=a', '?id=d&view=1&frame=2']) assert.equal((await x.go(`/live/designs${q}`, { headers })).status, 404, q);
      for (const body of [{ op: 'new' }, { op: 'save', id: 'd' }, { op: 'drop', id: 'd' }, { op: 'agent', do: 'list' }, { op: 'out', chat: 'a', out: 'b' }, { op: 'pick', id: 'd', frame: 'a' }, { op: 'pick', id: 'd', frame: 'a', on: true, delta: [] }, {}]) assert.equal((await x.go('/live/designs', { body, headers })).status, 404, JSON.stringify(body)); assert.equal((await x.go('/live/designs')).status, 403); assert.equal(x.asked.length, n, 'none of it reached the desk');
      assert.equal((await x.go('/live/designs', { body: { op: 'pick', id: 'd', frame: 'a', on: true }, headers })).status, may ? 200 : 404); assert.equal(x.asked.length, may ? n + 1 : n);
    } finally { x.end(); }
  }
});

test('sheets: the list, some rows, and one cell; never a whole one, a file or a change of an agent', async () => {
  for (const [more, may] of [[{ docs: true }, true], [{}, false], [{ docs: true, apart: true }, false]] as const) {
    const x = await place(undefined, undefined, more);
    try {
      await x.door.act({ op: 'on' }); const headers = { Cookie: await x.letIn() }; assert.equal((await x.go('/live/state', { headers })).json?.sheets, may || undefined); let n = x.asked.length; const cell = { op: 'cell', id: 'd', rev: 1, key: 'k.1', tab: 'one', r: 0, c: 1, text: '5' };
      for (const q of ['', '?v=3&q=a', '?id=d&view=1&tab=one&from=200&n=200&rev=4']) assert.equal((await x.go(`/live/sheets${q}`, { headers })).status, may ? 200 : 404, q); assert.equal((await x.go('/live/sheets', { body: cell, headers })).status, may ? 200 : 404); assert.equal(x.asked.length, may ? n += 4 : n); if (may) assert.deepEqual(x.asked.at(-1)!.body, cell);
      for (const q of ['?id=d', '?view=1', '?bin', '?id=d&as=xlsx', '?id=d&view=1&versions', '?id=d&ask=a', '?op=get']) assert.equal((await x.go(`/live/sheets${q}`, { headers })).status, 404, q);
      for (const body of [{ op: 'new' }, { op: 'save', id: 'd', change: [] }, { op: 'drop', id: 'd' }, { op: 'agent', do: 'list' }, { ...cell, settle: 'a' }, { op: ['cell'] }, {}]) assert.equal((await x.go('/live/sheets', { body, headers })).status, 404, JSON.stringify(body)); assert.equal((await x.go('/live/sheets?file=a.csv', { body: cell, headers })).status, 404); assert.equal((await x.go('/live/sheets')).status, 403); assert.equal(x.asked.length, n, 'none of it reached the desk');
    } finally { x.end(); }
  }
});

test('every call of the desk that is not on the list is 404 and in the log', async () => {
  // read from the desk's own code, so one that is added there is tried here by itself
  const text = readFileSync(join(import.meta.dirname, 'server.ts'), 'utf8'), acts = /const acts: Record[^\n]*\n([\s\S]*?)\n};/.exec(text)![1]!, list = /if \(\[([^\]]*)\]\.includes\(act\)/.exec(text)![1]!;
  const posts = [...new Set([...acts.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]!).concat([...list.matchAll(/'(\w+)'/g)].map((m) => m[1]!)))], gets = [...new Set([...text.matchAll(/path === '\/live\/(\w+)'/g)].map((m) => m[1]!))];
  for (const must of ['archive', 'rename', 'switch', 'term', 'file', 'fence', 'phone', 'run', 'addproject', 'send']) assert.ok(posts.includes(must), `the reading of server.ts finds ${must}`); for (const must of ['term', 'desk', 'mac', 'state']) assert.ok(gets.includes(must), must);
  // the brief's own list, and the three the screens needed (attention, the model, worktrees), written out here: a longer one in the door fails
  assert.deepEqual(Object.keys(POSTS).sort(), ['answer', 'answered', 'attention', 'baker', 'compact', 'dictate', 'first', 'git', 'job', 'now', 'queued', 'send', 'set', 'start', 'stop', 'typed', 'unqueue', 'upload']);
  assert.deepEqual(TERM, { list: ['space'], new: ['space'], in: ['id', 'd'], size: ['id', 'cols', 'rows'], close: ['id'] }, 'terminals: their calls, and each field of them'); assert.deepEqual(Object.keys(GETS).sort(), ['can', 'chat', 'compactat', 'holds', 'jobs','kinds', 'media', 'models', 'outputs', 'pic', 'pictures', 'show', 'state']);
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); const Cookie = await x.letIn(); let n = x.asked.length, out = 0;
    for (const act of [...posts, ...Object.keys(POSTS), 'constructor', '__proto__', 'toString', 'Send', 'send/', 'state']) if (!Object.hasOwn(POSTS, act)) { out++; assert.equal((await x.go(`/live/${act}`, { body: { id: 'a' }, headers: { Cookie } })).status, 404, `POST ${act}`); }
    for (const act of [...gets, 'constructor', '__proto__', '']) if (!Object.hasOwn(GETS, act)) { out++; assert.equal((await x.go(`/live/${act}`, { headers: { Cookie } })).status, 404, `GET ${act}`); }
    for (const path of ['/mcp', '/index.html', '/windows/machines.html', '/README.md', '/live', '/pair']) assert.equal((await x.go(path, { headers: { Cookie } })).status, 404, path); assert.equal((await x.go('/mcp', { body: {}, headers: { Cookie } })).status, 404);
    for (const op of ['commit', 'push', 'stage', 'discard', 'worktreeAdd', 'worktreeRemove', 'files', 'dir', 'branches', 'fetch', 'trash', undefined]) { out++; assert.equal((await x.go('/live/git', { body: { op, id: 'p', args: ['x'] }, headers: { Cookie } })).status, 404, `git ${op}`); }
    for (const op of ['task', 'use', 'work', 'open', 'keep', 'usage', undefined]) { out++; assert.equal((await x.go('/live/first', { body: { op }, headers: { Cookie } })).status, 404, `first ${op}`); }   // of the guide a phone says one thing: its hello was read
    for (const o of [{ mode: 'bypassPermissions' }, { mode: 'plan' }, { model: 'm', mode: 'bypassPermissions' }, { model: 'm', effort: 'high' }, { model: 'm', feature: 'f', value: true }, { effort: 'high', mode: 'plan' }, { effort: 1 }, { model: 1 }, { compactAt: '500000' }, { compactAt: 1.5 }, { compactAt: 500000, mode: 'plan' }, { compactAt: 500000, model: 'm' }, {}]) { out++; assert.equal((await x.go('/live/set', { body: { id: 'a', ...o }, headers: { Cookie } })).status, 404, `set ${JSON.stringify(o)}`); }
    for (const op of ['add', 'drop', 'back', 'use', 'paper', 'unpaper', 'repaper', 'allow', undefined]) { out++; assert.equal((await x.go('/live/job', { body: { op, id: 'a', project: 'p', on: true }, headers: { Cookie } })).status, 404, `job ${op}`); }
    assert.deepEqual(POSTS.job!({ op: 'set', id: 'a', set: { next: 'x' }, was: { next: '' }, baker: true }), { op: 'set', id: 'a', set: { next: 'x' }, was: { next: '' } }, 'a phone is never the Baker');
    assert.equal(x.asked.length, n, 'none of it reached the desk'); assert.equal(x.logs.filter((l) => l.includes('not on the list')).length, out + 7, 'and each is in the log');
    for (const act of Object.keys(POSTS)) { assert.equal((await x.go(`/live/${act}`, { body: act === 'set' ? { id: 'a', model: 'm' } : act === 'git' ? { op: 'status', id: 'a' } : act === 'job' ? { op: 'answer', list: [], yes: true } : act === 'first' ? { op: 'phone' } : { id: 'a' }, headers: { Cookie } })).status, 200, act); assert.equal(x.asked.at(-1)!.url, `/live/${act}`); } assert.equal(x.asked.length, n += Object.keys(POSTS).length);
    for (const act of Object.keys(GETS)) assert.equal((await x.go(`/live/${act}`, { headers: { Cookie } })).status, 200, act);
    assert.deepEqual(POSTS.set!({ id: 'a', compactAt: 500000 }), { id: 'a', compactAt: 500000 }, 'where a chat compacts is the phone\'s to choose too');
  } finally { x.end(); }
});

test('only what is named goes on, and only what a phone needs comes back', async () => {
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); const Cookie = await x.letIn(), last = () => x.asked.at(-1)!;
    await x.go('/live/start', { body: { project: 'p', space: 'p-main', runtime: 'claude', text: 'hi', mode: 'bypassPermissions', cwd: '/', mcpServers: {} }, headers: { Cookie, 'X-Bakery-Door': 'mine', 'X-Other': '1' } });
    assert.deepEqual(last().body, { project: 'p', space: 'p-main', runtime: 'claude', text: 'hi' }, 'no mode, so never more rights than the desk starts it with');
    const h = last().headers; assert.deepEqual([h['x-bakery-door'], h.cookie, h['x-other'], h['tailscale-user-login'], h.origin], ['the-desks-key', undefined, undefined, undefined, `http://${h.host}`]);
    await x.go('/live/git', { body: { op: 'diff', id: 'p', args: ['a.ts', 1, 'more'] }, headers: { Cookie } }); assert.deepEqual(last().body, { op: 'diff', id: 'p', args: ['a.ts', false] }); await x.go('/live/git', { body: { op: 'worktrees', id: 'p', args: ['x'] }, headers: { Cookie } }); assert.deepEqual(last().body, { op: 'worktrees', id: 'p', args: [] });
    await x.go('/live/set', { body: { id: 'a', model: 'm' }, headers: { Cookie } }); assert.deepEqual(last().body, { id: 'a', model: 'm' });
    await x.go('/live/set', { body: { id: 'a', effort: 'high' }, headers: { Cookie } }); assert.deepEqual(last().body, { id: 'a', effort: 'high' });
    await x.go('/live/answer', { body: { id: 'a', ask: 'q', decision: 'action:always', said: '{}', x: 1 }, headers: { Cookie } }); assert.deepEqual(last().body, { id: 'a', ask: 'q', decision: 'action:always', said: '{}' });
    await x.go('/live/chat?id=a%26b&v=1%7C2&fresh=1&id=c', { headers: { Cookie } }); assert.equal(last().url, '/live/chat?id=a%26b&v=1%7C2&n=30');
    await x.go('/live/chat?id=a&n=60', { headers: { Cookie } }); assert.equal(last().url, '/live/chat?id=a&n=60');
    await x.go('/live/chat?id=a&epoch=e1&before=40&n=90', { headers: { Cookie } }); assert.equal(last().url, '/live/chat?id=a&n=90&before=40&epoch=e1', 'an older page');
    assert.equal((await x.go('/live/chat?id=a', { headers: { Cookie, 'Accept-Encoding': 'gzip' } })).headers['content-encoding'], 'gzip', 'a chat travels packed');
    const pic = await x.go('/live/pic?key=x&width=9999', { headers: { Cookie, 'Accept-Encoding': 'gzip' } }); assert.equal(last().url, '/live/pic?key=x&width=780'); assert.equal(pic.headers['content-encoding'], undefined, 'a picture is packed already');
    const s = await x.go('/live/state', { headers: { Cookie, 'X-Open': 'a,b' } }); assert.equal(last().headers['x-open'], 'a,b'); assert.ok(!s.text.includes('secret'), s.text); assert.equal(s.json.agents[0].title, 'A'); assert.equal(s.json.baker, 'b');
    await x.go('/live/state', { headers: { Cookie, 'X-Open': 'a b' } }); assert.equal(last().headers['x-open'], undefined);
    assert.ok(!JSON.stringify(x.asked).includes(Cookie.split('=')[1]!), 'the phone\'s key goes nowhere');
    assert.deepEqual(forPhone({ machines: [], projects: [], agents: [], sidebar: { a: 1 }, x: 1 }), { sidebar: { a: 1 }, load: 0, machines: [], projects: [], agents: [] });
    const row = { id: 'q', chat: 'a', line: 'Answered by orc: Yes', by: 'o', name: 'orc', at: 1 }, told = forPhone({ machines: [], projects: [], agents: [{ id: 'a', wrote: 'orc wrote: Yes', x: 1 }], answered: [{ ...row, x: 1 }] }) as any;
    assert.deepEqual([told.answered, told.agents], [[row], [{ id: 'a', wrote: 'orc wrote: Yes' }]], 'what another chat answered, and who wrote');
    const flowAsk = { id: 'flow-1', kind: 'other', title: 'Start a workflow?', command: 'Sort\nthe fruit', flow: { build: 'toy', review: 'toy' }, actions: [{ id: 'start', label: 'Start', ok: true }] };
    const phone = forPhone({ machines: [], projects: [], agents: [{ id: 'a', asks: [flowAsk] }] }) as any;
    assert.deepEqual(phone.agents[0].asks, [flowAsk], 'the workflow card goes to the phone');
    assert.deepEqual(POSTS.answer({ id: 'a', ask: 'flow-1', decision: 'action:start', said: '{"text":"Sort\\nthe fruit"}', x: 1 }), { id: 'a', ask: 'flow-1', decision: 'action:start', said: '{"text":"Sort\\nthe fruit"}' });
    await x.go('/live/answered', { body: { id: 'q', mine: true, x: 1 }, headers: { Cookie } }); assert.deepEqual([last().url, last().body], ['/live/answered', { id: 'q', mine: true }]); await x.go('/live/answered', { body: { id: 'q' }, headers: { Cookie } }); assert.deepEqual(last().body, { id: 'q' });
  } finally { x.end(); }
});

test('no way around by the path, and nothing too big', async () => {
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); const Cookie = await x.letIn(), n = x.asked.length, said = x.logs.length;
    for (const path of ['/../desk/door.ts', '/a/../boot.ts', '/live/../mcp', '/live/state/../mac', '/%2e%2e/x.ts', '/live%2fmac', '/live/%6dac', '/a%2fb.ts', '//evil.example/x.ts', '/live//mac', '/.\\x.ts', '/x.ts%00', 'http://evil.example/boot.ts', '/live/state;x']) assert.equal((await x.go(path, { headers: { Cookie } })).status, 404, path);
    assert.equal(x.logs.length, said, 'refused for its look, before anything reads it');
    for (const raw of [`{"id":"a","x":"${'x'.repeat(250000)}"}`]) for (const act of ['stop', 'answer', 'start']) assert.equal((await x.go(`/live/${act}`, { raw, headers: { Cookie } })).status, 413, act);
    assert.equal((await x.go('/live/send', { raw: '{}', headers: { Cookie, 'Content-Length': '45000001' } })).status, 413, 'said before it is sent'); assert.equal((await x.go('/pair', { raw: `{"code":"${'A'.repeat(1000)}"}` })).status, 413);
    assert.equal((await x.go('/live/stop', { raw: `{"x":"${'x'.repeat(250000)}"}`, headers: { Cookie, 'Transfer-Encoding': 'chunked' } }).catch(() => ({ status: 413 }))).status, 413, 'one that does not say how long it is');
    assert.equal(x.asked.length, n);
    assert.equal((await x.go('/live/send', { raw: `{"id":"a","text":"${'x'.repeat(1e6)}"}`, headers: { Cookie } })).status, 200, 'a picture is let through');
  } finally { x.end(); }
});

test('the book holds a hash and is shut; nothing of it, a code or a key is logged or in a page', async () => {
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); const code = await x.code(), page = await x.go('/'), r = await x.go('/pair', { body: { code } }), key = String(r.headers['set-cookie'][0]).split(';')[0]!.split('=')[1]!, file = join(x.data, 'phones.json'), book = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(statSync(file).mode & 0o777, 0o600); assert.deepEqual(Object.keys(book.phones[0]).sort(), ['hash', 'id', 'login', 'made', 'name', 'seen']); assert.ok(!readFileSync(file, 'utf8').includes(key)); assert.match(book.phones[0].hash, /^[0-9a-f]{64}$/);
    assert.ok(!r.text.includes(key)); assert.ok(!page.text.includes(code)); assert.match(page.headers['content-security-policy'], /default-src 'none'; script-src 'nonce-/); assert.ok(!/<script(?! nonce)|https?:\/\//.test(page.text), 'nothing from elsewhere');
    assert.deepEqual(x.door.news().map((p) => p.name), ['Phone'], 'the desk is told'); x.again(); assert.equal(x.door.news().length, 1, 'also after a restart'); await x.door.act({ op: 'seen', id: x.door.news()[0]!.id }); assert.deepEqual(x.door.news(), []);
    x.door.wake(); await new Promise((d) => setTimeout(d, 100)); const Cookie = `__Host-bakery=${key}`, wrong = await x.code();
    for (const o of [{ body: { code: `${wrong}X` } }, { body: { code: wrong }, headers: { Origin: 'null' } }]) await x.go('/pair', o); await x.go(`/live/mac?code=${wrong}`, { headers: { Cookie } }); await x.go('/live/term', { body: { x: key }, headers: { Cookie } });
    assert.ok(x.logs.length >= 2); for (const secret of [key, code, wrong, book.phones[0].hash, ME]) assert.ok(!x.logs.join('\n').includes(secret));
    writeFileSync(file, '{'); x.again(); x.door.wake(); await refused(x.go('/live/state', { headers: { Cookie } }));
  } finally { x.end(); }
});

test('a call the door answers itself knows the phone, and ends with it', async () => {
  const seen: unknown[] = [], x = await place({ push: { get: async (p) => { seen.push(p); return { on: true }; }, post: async (p, b) => { seen.push(p, b); throw new Error('no such op'); } } });
  try {
    await x.door.act({ op: 'on' }); const Cookie = await x.letIn(), n = x.asked.length, [p] = (await x.door.act({ op: 'list' }) as any).phones;
    assert.deepEqual((await x.go('/live/push', { headers: { Cookie } })).json, { ok: true, data: { on: true } }); assert.deepEqual((await x.go('/live/push', { body: { op: 'z' }, headers: { Cookie } })).json, { ok: false, error: 'no such op' });
    assert.deepEqual(seen, [p.id, p.id, { op: 'z' }]); assert.equal((await x.go('/live/push')).status, 403); assert.equal((await x.go('/live/push', { body: {}, headers: { Cookie, Origin: 'null' } })).status, 403); assert.equal(seen.length, 3); assert.equal(x.asked.length, n, 'the desk is not asked');
  } finally { x.end(); }
});

// ---- terminals (phone-term.ts stands behind the door; here a made-up one, which writes down what it was asked)
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), until = async (what: string, f: () => unknown) => { for (let i = 0; i < 100; i++) { if (await f()) return; await nap(20); } assert.fail(`waited for ${what}`); };
function shells() {
  const did: unknown[][] = [], live = new Set<(m: Told) => void>(), s = { did, live, fits: true, wait: Promise.resolve() as Promise<unknown>, still: null as boolean | null, ended: [] as string[] };
  const terms: Terms = {
    end: async (who) => { s.ended.push(who); },
    list: async (space) => { did.push(['list', space]); return [{ id: 'p/1', name: 'zsh' }]; }, make: async (space, still) => { did.push(['new', space]); await s.wait; s.still = still(); if (!s.still) throw new Error('no'); return { id: 'phone/1', name: 'Phone' }; },
    watch: async (space, id, to) => { did.push(['watch', space, id]); await s.wait; let over = false; live.add(to); const stop = () => { if (!over) did.push(['stop', id]); over = true; live.delete(to); }; return { may: () => s.fits && !over, stop, write: (d) => { did.push(['in', id, d]); }, size: (c, r) => { did.push(['size', id, c, r]); }, close: () => { did.push(['close', id]); } }; },
  };
  return Object.assign(s, { terms });
}
const SEE = '/live/term?space=p-main&id=p/1';
// a phone's stream: what came, and whether it ended
const stream = (x: { port: number }, headers: Record<string, string | undefined>, path = SEE) => { const s = { status: 0, text: '', over: false, type: '', stop: () => r.destroy() }, head = { Host: `${NAME}:${x.port}`, 'Tailscale-User-Login': ME, ...headers }; const r = request({ host: '127.0.0.1', port: x.port, path, headers: Object.fromEntries(Object.entries(head).filter(([, v]) => v !== undefined)) as Record<string, string>, agent: false }, (m) => { s.status = m.statusCode!; s.type = String(m.headers['content-type']); m.on('data', (c) => { s.text += c; }); m.on('error', () => {}); m.on('close', () => { s.over = true; }); }); r.on('error', () => { s.over = true; }); r.end(); return s; };
const withTerm = async (more: { apart?: boolean } = {}, name?: string) => { const s = shells(), x = await place(undefined, name, { terms: s.terms, ...more }); if (!name) await x.door.act({ op: 'on' }); const Cookie = await x.letIn(), id = (await x.door.act({ op: 'list' }) as any).phones.at(-1).id as string; return { s, x, id, headers: { Cookie }, say: (body: object, h: Ask['headers'] = {}) => x.go('/live/term', { body, headers: { Cookie, ...h } }), turn: (on: unknown) => x.door.act({ op: 'term', id, on }) as Promise<any> }; };

test('terminals are off until the Mac turns them on for that phone, and nothing a phone can say turns them on', async () => {
  const { s, x, id, headers, say, turn } = await withTerm();
  try {
    const none = async (what: string) => { for (const body of [{ op: 'list', space: 'p' }, { op: 'new', space: 'p' }, { op: 'in', id: 'p/1', d: 'x' }, { op: 'size', id: 'p/1', cols: 80, rows: 24 }, { op: 'close', id: 'p/1' }]) { const r = await say(body); assert.deepEqual([r.status, r.json.error], [403, 'Turn on at the Mac'], `${what}: ${body.op}`); } assert.equal((await x.go(SEE, { headers })).status, 403, what); assert.deepEqual(s.did, [], what); };
    await none('from the start'); assert.equal((await x.go('/live/state', { headers })).json.terms, 'off'); assert.equal((await x.door.act({ op: 'list' }) as any).phones[0].term, false);
    for (const act of ['phone', 'term', 'doors', 'push']) for (const b of [{ op: 'term', id, on: true }, { op: 'on', id }]) await x.go(`/live/${act}`, { body: b, headers }); await none('asked for by the phone');
    for (const on of ['true', 1, {}, null, undefined]) { await turn(on); await none(`not by ${JSON.stringify(on)}`); } await assert.rejects(x.door.act({ op: 'term', id: 'other', on: true }), /not here/);
    assert.equal((await turn(true)).phones[0].term, true); assert.equal((await say({ op: 'list', space: 'p' })).status, 200); assert.equal((await x.go('/live/state', { headers })).json.terms, 'on');
    const other = await x.letIn(); assert.equal((await x.go('/live/term', { body: { op: 'list', space: 'p' }, headers: { Cookie: other } })).status, 403, 'another phone is as it was');
    x.again(); x.door.wake(); await nap(100); assert.equal((await say({ op: 'list', space: 'p' })).status, 200, 'after a restart too'); await turn(false); s.did.length = 0; await none('off again'); assert.ok(!('term' in JSON.parse(readFileSync(join(x.data, 'phones.json'), 'utf8')).phones[0]));
    const file = join(x.data, 'phones.json'), book = JSON.parse(readFileSync(file, 'utf8')); book.phones[0].term = 'yes'; writeFileSync(file, JSON.stringify(book)); x.again(); x.door.wake(); await nap(100); await none('a book that says something else');
  } finally { x.end(); }
});

test('the switch, or Remove, ends the open terminal at once and refuses the next key, one on its way too', async () => {
  for (const how of ['off', 'remove']) {
    const { s, x, id, headers, say, turn } = await withTerm();
    try {
      await x.letIn(); await turn(true); const a = stream(x, headers); await until('the stream', () => a.status === 200 && s.live.size === 1); assert.equal((await say({ op: 'in', id: 'p/1', d: 'ls' })).status, 200);
      // a body that is half sent when it happens
      let late = 0; const text = JSON.stringify({ op: 'in', id: 'p/1', d: 'rm' }), r = request({ host: '127.0.0.1', port: x.port, path: '/live/term', method: 'POST', agent: false, headers: { Host: `${NAME}:${x.port}`, 'Tailscale-User-Login': ME, Origin: `https://${NAME}:${x.port}`, 'Content-Type': 'application/json', 'Content-Length': text.length, ...headers } }, (m) => { late = m.statusCode!; m.resume(); }); r.on('error', () => { late = -1; }); r.write(text.slice(0, 9)); await nap(80);
      let free = () => {}; s.wait = new Promise<void>((d) => { free = d; }); const made = say({ op: 'new', space: 'p' }).catch(() => ({ status: -1 })), second = stream(x, headers); await until('both wait', () => s.did.filter((d) => d[0] === 'new' || d[0] === 'watch').length === 3);
      const at = Date.now(); if (how === 'off') await turn(false); else await x.door.act({ op: 'remove', id }); assert.equal(s.live.size, 0, 'the shell is let go in the same moment'); assert.deepEqual(s.ended, [id], 'and what it made ends'); await until('its end', () => a.over); assert.ok(Date.now() - at < 1000);
      r.end(text.slice(9)); free(); await until('the late key', () => late); assert.notEqual(late, 200); assert.notEqual((await made).status, 200); assert.equal(s.still, false, 'a new one is told before it starts'); await until('the late stream', () => second.over); assert.notEqual(second.status, 200); assert.equal(s.live.size, 0);
      assert.equal((await say({ op: 'in', id: 'p/1', d: 'rm' })).status, 403); assert.deepEqual(s.did.filter((d) => d[0] === 'in'), [['in', 'p/1', 'ls']], how);
    } finally { x.end(); }
  }
});

test('only this Mac\'s own door: not one that is apart, not the page of another machine, not a door without shells', async () => {
  const apart = await withTerm({ apart: true }, NAME); const force = async (y: typeof apart) => { const file = join(y.x.data, 'phones.json'), b = JSON.parse(readFileSync(file, 'utf8')); for (const p of b.phones) p.term = true; writeFileSync(file, JSON.stringify(b)); y.x.again(); y.x.door.wake(); await nap(100); };
  try {
    await assert.rejects(apart.turn(true), /Not for this phone/); await force(apart); assert.equal((await apart.say({ op: 'list', space: 'p' })).status, 404); assert.equal((await apart.x.go(SEE, { headers: apart.headers })).status, 404);
    assert.ok(!('terms' in (await apart.x.go('/live/state', { headers: apart.headers })).json)); assert.ok(!('term' in (await apart.x.door.act({ op: 'list' }) as any).phones[0])); assert.deepEqual(apart.s.did, []); assert.ok(apart.x.asked.every((a) => !a.url.includes('term')), 'and the server behind it is not asked');
  } finally { apart.x.end(); }
  const g = await withTerm();
  try {
    const mini = 'https://mini.tail1234.ts.net:47912', r = await g.x.go('/pair', { body: { code: await g.x.code() }, headers: { Origin: mini } }), headers = { Origin: mini, Authorization: `Bearer ${r.json.key}` }, its = (await g.x.door.act({ op: 'list' }) as any).phones.at(-1);
    assert.ok(!('term' in its)); await assert.rejects(g.x.door.act({ op: 'term', id: its.id, on: true }), /Not for this phone/); await g.turn(true); await force(g);
    for (const h of [headers, { ...headers, ...g.headers }]) { assert.equal((await g.x.go('/live/term', { body: { op: 'list', space: 'p' }, headers: h })).status, 404); assert.equal((await g.x.go(SEE, { headers: h })).status, 404); } assert.ok(!('terms' in (await g.x.go('/live/state', { headers })).json));
    assert.equal((await g.x.go('/live/term', { body: { op: 'list', space: 'p' }, headers: { Origin: mini, ...g.headers } })).status, 403, 'nor with the cookie of the phone that may'); assert.deepEqual(g.s.did, []);
  } finally { g.x.end(); }
  const bare = await place(); try { await bare.door.act({ op: 'on' }); const Cookie = await bare.letIn(), id = (await bare.door.act({ op: 'list' }) as any).phones[0].id; await assert.rejects(bare.door.act({ op: 'term', id, on: true }), /Not for this phone/); assert.equal((await bare.go('/live/term', { body: { op: 'list', space: 'p' }, headers: { Cookie } })).status, 404); } finally { bare.end(); }
});

test('a phone names a space, a shell, keys and a size: any other field, or a wrong one, refuses the whole', async () => {
  const { s, x, headers, say, turn } = await withTerm();
  try {
    await turn(true); const a = stream(x, headers); await until('the stream', () => s.live.size === 1); const n = s.did.length, id = 'p/1';
    for (const more of [{ own: true }, { cwd: '/' }, { shell: '/bin/zsh' }, { id: 'mine' }, { name: 'x' }, { cols: 80 }]) assert.equal((await say({ op: 'new', space: 'p', ...more })).status, 404, JSON.stringify(more));
    for (const body of [{}, { op: 'open', id, cwd: '/' }, { op: 'kill', id }, { op: 'replay', id, rid: 'r' }, { op: 'name', id, name: 'x' }, { op: 'constructor' }, { op: ['in'], id, d: 'x' }, { op: 'list' }, { op: 'list', space: '' }, { op: 'list', space: 'x'.repeat(301) }, { op: 'list', space: ['p'] }, { op: 'in', id, d: '' }, { op: 'in', id, d: 1 }, { op: 'in', id, d: 'x'.repeat(16385) }, { op: 'in', id: 'a b', d: 'x' }, { op: 'in', id, d: 'x', space: 'p' }, { op: 'size', id, cols: 1, rows: 24 }, { op: 'size', id, cols: 80.5, rows: 24 }, { op: 'size', id, cols: 80, rows: 301 }, { op: 'close', id, d: 'x' }]) assert.equal((await say(body)).status, 404, JSON.stringify(body).slice(0, 80));
    for (const q of ['', '?space=p', '?id=p/1', '?space=p&id=p/1&own=true', '?space=p&id=p/1&id=p/2', '?space=p&id=a%20b']) assert.equal((await x.go(`/live/term${q}`, { headers })).status, 404, q); assert.equal(s.did.length, n, 'none of it got through');
    assert.equal((await say({ op: 'in', id: 'p/2', d: 'x' })).json.error, 'Not open', 'only the shell it looks at'); assert.equal((await say({ op: 'close', id: 'p/2' })).json.error, 'Not open'); assert.equal(s.did.length, n);
    await say({ op: 'in', id, d: '\u001b[A' }); await say({ op: 'size', id, cols: 44, rows: 20 }); await say({ op: 'close', id }); assert.deepEqual(s.did.slice(n), [['in', id, '\u001b[A'], ['size', id, 44, 20], ['close', id]]);
    s.fits = false; assert.equal((await say({ op: 'in', id, d: 'x' })).json.error, 'Ended', 'a fence that came meanwhile'); await until('its end', () => a.over); assert.equal(s.did.filter((d) => d[0] === 'in').length, 1);
  } finally { x.end(); }
});

test('what comes in has a size and a rate; what goes on in a terminal is in no log', async () => {
  const { s, x, headers, say, turn } = await withTerm(), id = 'p/1';
  try {
    await turn(true); const a = stream(x, headers); await until('the stream', () => s.live.size === 1);
    assert.equal((await x.go('/live/term', { raw: `{"op":"in","id":"p/1","d":"${'x'.repeat(100000)}"}`, headers })).status, 413);
    x.tick(LIMITS.every); for (let i = 0; i < 18; i++) assert.equal((await say({ op: 'in', id, d: 'x'.repeat(16384) })).status, 200); assert.equal((await say({ op: 'in', id, d: 'x'.repeat(16384) })).status, 429, 'bytes');
    x.tick(LIMITS.every); for (let i = 0; i < 5; i++) assert.equal((await say({ op: 'new', space: 'p' })).status, 200); assert.equal((await say({ op: 'new', space: 'p' })).status, 429, 'new shells');
    x.tick(LIMITS.every); for (let i = 0; i < 300; i++) assert.equal((await say({ op: 'in', id, d: 'k' })).status, 200); assert.equal((await say({ op: 'in', id, d: 'k' })).status, 429, 'calls'); assert.equal((await x.go('/live/state', { headers })).status, 200, 'the rest of the page goes on'); x.tick(LIMITS.every); assert.equal((await say({ op: 'in', id, d: 'my-words' })).status, 200);
    for (const to of s.live) to({ d: Buffer.from('its-words').toString('base64') }); await until('the output', () => a.text.includes('data: {"d"')); await say({ op: 'in', id, d: 'my-words', x: 'my-words' }); s.terms.list = async () => { throw new Error('unknown space'); }; await say({ op: 'list', space: 'my-words' }); a.stop(); await until('the log', () => x.logs.some((l) => l.includes('closed')));
    const said = x.logs.join('\n'); for (const no of ['my-words', 'its-words', Buffer.from('its-words').toString('base64'), 'p/1', 'p-main']) assert.ok(!said.includes(no), no); assert.deepEqual(x.logs.filter((l) => /terminal/.test(l)).map((l) => l.replace(/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/, 'AT')), ['phone door: AT iPhone opened a terminal', 'phone door: AT iPhone closed a terminal']);
  } finally { x.end(); }
});

test('the stream passes the same tests as the rest, one for a phone, and stops when the phone goes or falls silent', async () => {
  const { s, x, headers, say, turn } = await withTerm(), was = { ...LIMITS };
  try {
    await turn(true); const own = `https://${NAME}:${x.port}`;
    for (const [what, h] of Object.entries({ cookie: { Cookie: undefined }, 'a wrong cookie': { Cookie: `__Host-bakery=${'A'.repeat(43)}` }, login: { 'Tailscale-User-Login': 'other@example.com' }, funnel: { 'Tailscale-Funnel-Request': '?1' }, host: { Host: `127.0.0.1:${x.port}` }, origin: { Origin: 'https://evil.example' }, 'no origin': { Origin: 'null' } })) { assert.equal((await x.go(SEE, { headers: { ...headers, ...h } })).status, 403, what); assert.equal((await say({ op: 'in', id: 'p/1', d: 'x' }, h)).status, 403, what); } assert.deepEqual(s.did, []);
    LIMITS.beat = 40; const a = stream(x, { ...headers, Origin: own }); await until('the stream', () => s.live.size === 1 && a.status === 200); assert.match(a.type, /^text\/event-stream/); for (const to of s.live) to({ replay: 'b2xk' }); await until('the replay', () => a.text.includes('{"replay":"b2xk"}'));
    const b = stream(x, headers); await until('the second', () => b.status === 200); await until('the first is over', () => a.over); assert.equal(s.live.size, 1); b.stop(); await until('nobody listens', () => s.live.size === 0); assert.equal((await say({ op: 'in', id: 'p/1', d: 'x' })).json.error, 'Not open');
    const c = stream(x, headers); await until('the third', () => c.status === 200); x.tick(50000); await say({ op: 'size', id: 'p/1', cols: 40, rows: 20 }); x.tick(50000); await nap(150); assert.equal(c.over, false, 'it spoke'); x.tick(20000); await until('a silent page is let go', () => c.over && !s.live.size);
    const d = stream(x, headers); await until('the fourth', () => d.status === 200); s.fits = false; await until('a fence came', () => d.over); s.fits = true; const e = stream(x, headers); await until('the fifth', () => e.status === 200); for (const to of s.live) to({ code: 0 }); await until('its end is told', () => e.over && e.text.includes('{"code":0}'));
  } finally { Object.assign(LIMITS, was); x.end(); }
});

test('Tailscale: our own entry and no other, and never reset', async () => {
  const x = await place(), other = { TCP: { 443: { HTTPS: true } }, Web: { [`${NAME}:443`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:3000' } } } } };
  try {
    x.cfg(structuredClone(other)); await x.door.act({ op: 'on' }); await x.door.act({ op: 'on' });
    const did = () => x.ran.filter((a) => a[0] === 'serve' && a[1] !== 'status'); assert.deepEqual(did(), [['serve', '--bg', '--yes', `--https=${x.port}`, `http://127.0.0.1:${x.port}`]]);
    assert.equal((await x.door.act({ op: 'list' }) as any).url, `https://${NAME}:${x.port}/`);
    await x.door.act({ op: 'off' }); await x.door.act({ op: 'off' }); assert.deepEqual(did().slice(1), [['serve', `--https=${x.port}`, 'off']]); assert.deepEqual(x.cfg(), other, 'the other one is as it was');
    x.cfg({ TCP: { [x.port]: { HTTPS: true } }, Web: { [`${NAME}:${x.port}`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:3000' } } } } }); const n = did().length;
    for (const op of ['on', 'off']) await assert.rejects(x.door.act({ op }), /something else/); assert.equal(did().length, n);
    const ours = { TCP: { 9: { HTTPS: true } }, Web: { 'm:9': { Handlers: { '/': { Proxy: 'http://127.0.0.1:9' } } } } };
    assert.equal(serveOf(ours, 'm', 9), 'on'); assert.equal(serveOf({}, 'm', 9), 'off'); assert.equal(serveOf(null, 'm', 9), 'off'); assert.equal(serveOf({ ...ours, AllowFunnel: { 'm:9': true } }, 'm', 9), 'taken', 'Funnel is never ours');
    assert.equal(serveOf({ Foreground: { x: ours } }, 'm', 9), 'taken'); assert.equal(serveOf({ TCP: { 9: { TCPForward: '127.0.0.1:1' } } }, 'm', 9), 'taken');
  } finally { x.end(); }
});

test('the fence shuts the book and the port', { skip: WALL.kind !== 'seatbelt' || !!process.env.BAKERY_FENCE }, () => {   // a fence does not start inside another one
  const dir = real(mkdtempSync(join(tmpdir(), 'phone-fence-'))), data = join(dir, 'app', 'server'), space = join(dir, 'space'); for (const d of [data, space, join(dir, 'paseo')]) mkdirSync(d, { recursive: true }); writeFileSync(join(data, 'phones.json'), 'theirs');
  const f = fence({ cwd: space, root: space, engine: { port: 1, socket: '', home: join(dir, 'paseo') }, desk: { port: 2, data } }), sh = (line: string) => spawnSync(f.wrap[0], [...f.wrap.slice(1), '/bin/sh', '-c', line], { cwd: space, env: { ...process.env, ...f.env }, encoding: 'utf8' });
  try {
    assert.equal(sh('echo in').stdout, 'in\n'); const r = sh(`cat '${data}/phones.json'; echo mine > '${data}/phones.json'`); assert.equal(r.stdout, ''); assert.equal(readFileSync(join(data, 'phones.json'), 'utf8'), 'theirs');
    assert.match(sh(`'${process.execPath}' -e "require('net').connect(${PHONE_PORT}, '127.0.0.1').on('error', (e) => console.log(e.code)).on('connect', () => { console.log('in'); process.exit(); })"`).stdout, /EPERM/);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(f.scratch, { recursive: true, force: true }); }
});
test('the port is one of the doors every fence is tried at', () => { assert.ok(doorsOf({ port: 1, socket: '', home: homedir() }, { port: 2, data: '/none' }).some((d) => d.port === PHONE_PORT)); assert.ok(!existsSync('/none')); });

test('the page of another machine: let in with a code, then with its key as a bearer and from its one origin; nothing else of another origin is answered', async () => {
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); const mini = 'https://mini.tail1234.ts.net:47912', cookie = await x.letIn(), n = x.asked.length;
    const pre = (path: string, Origin: string) => x.go(path, { method: 'OPTIONS', headers: { Origin, 'Access-Control-Request-Method': 'POST' } });
    for (const p of ['/pair', '/live/state']) assert.equal((await pre(p, mini)).status, 403, `no code is open: ${p}`);
    const code = await x.code();
    for (const Origin of ['https://mini.tail9999.ts.net:47912', 'https://evil.example', 'http://mini.tail1234.ts.net:47912', 'null', `https://mini.tail1234.ts.net.evil.example`]) { assert.equal((await pre('/pair', Origin)).status, 403, Origin); assert.equal((await x.go('/pair', { body: { code }, headers: { Origin } })).status, 403, Origin); }
    const ok = await pre('/pair', mini); assert.equal(ok.status, 204); assert.equal(ok.headers['access-control-allow-origin'], mini); assert.equal(ok.headers['access-control-allow-credentials'], undefined);
    assert.equal((await x.go('/pair', { body: { code: 'AAAAAAAA' }, headers: { Origin: mini } })).status, 403);
    const r = await x.go('/pair', { body: { code }, headers: { Origin: mini, 'User-Agent': 'iPhone' } }), Authorization = `Bearer ${r.json.key}`; assert.equal(r.status, 200); assert.equal(r.headers['set-cookie'], undefined, 'a key, never a cookie');
    const list = (await x.door.act({ op: 'list' }) as any).phones; assert.equal(list[1].name, 'iPhone by mini');
    const s = await x.go('/live/state', { headers: { Origin: mini, Authorization } }); assert.equal(s.status, 200); assert.equal(s.headers['access-control-allow-origin'], mini); assert.ok(!s.text.includes('secret'));
    assert.equal((await x.go('/live/send', { body: { id: 'a', text: 'hi', x: 1 }, headers: { Origin: mini, Authorization } })).status, 200); assert.deepEqual(x.asked.at(-1)!.body, { id: 'a', text: 'hi' }); assert.ok(!JSON.stringify(x.asked).includes(r.json.key));
    const was = x.asked.length;
    // the key from elsewhere, or as a cookie; the cookie of a phone from there; what is not on the list
    for (const headers of [{ Authorization }, { Origin: 'https://other.tail1234.ts.net:47912', Authorization }, { Origin: `https://${NAME}:${x.port}`, Authorization }, { Cookie: `__Host-bakery=${r.json.key}` }, { Origin: mini, Cookie: cookie }, { Origin: mini, Authorization: `Bearer ${cookie.split('=')[1]}` }, { Origin: mini, Authorization, 'Tailscale-User-Login': 'else@example.com' }]) assert.equal((await x.go('/live/state', { headers })).status, 403, JSON.stringify(Object.keys(headers)));
    assert.equal((await x.go('/live/term', { body: {}, headers: { Origin: mini, Authorization } })).status, 404); assert.equal((await x.go('/', { headers: { Origin: mini, Authorization } })).status, 403, 'no page');
    assert.equal((await x.go('/live/doors', { body: { op: 'add', origin: mini }, headers: { Origin: mini, Authorization } })).status, 404); assert.equal(x.asked.length, was);
    x.again(); x.door.wake(); await new Promise((q) => setTimeout(q, 100)); assert.equal((await x.go('/live/state', { headers: { Origin: mini, Authorization } })).status, 200, 'and after a restart');
    await x.door.act({ op: 'remove', id: list[1].id }); const out = await x.go('/live/state', { headers: { Origin: mini, Authorization } }); assert.equal(out.status, 403); assert.equal(out.headers['access-control-allow-origin'], mini, 'the page can read that it is out');
    assert.ok(n >= 0);
  } finally { x.end(); }
});

test('the page here asks another door only after the phone named it, exactly, and only in this tailnet', async () => {
  const x = await place();
  try {
    await x.door.act({ op: 'on' }); const one = { Cookie: await x.letIn() }, two = { Cookie: await x.letIn() }, mac = 'https://macbook.tail1234.ts.net:47912', csp = async (headers: object) => /connect-src ([^;]*)/.exec((await x.go('/', { headers: headers as Record<string, string> })).headers['content-security-policy'])![1];
    assert.equal(await csp(one), "'self'");
    for (const origin of ['https://macbook.tail9.ts.net:47912', 'http://macbook.tail1234.ts.net', 'https://*.tail1234.ts.net', `${mac}/`, `${mac} https://evil.example`, `https://${NAME}:${x.port}`, '', null]) assert.equal((await x.go('/live/doors', { body: { op: 'add', origin }, headers: one })).json.ok, false, String(origin));
    assert.deepEqual((await x.go('/live/doors', { body: { op: 'add', origin: mac }, headers: one })).json.data, [mac]);
    assert.equal(await csp(one), `'self' ${mac}`); assert.equal(await csp(two), "'self'", 'that phone alone');
    await x.go('/live/doors', { body: { op: 'remove', origin: mac }, headers: one }); assert.equal(await csp(one), "'self'");
  } finally { x.end(); }
});

test('a machine set up by hand never asks Tailscale; without Bun the page says so in words', async () => {
  const x = await place(undefined, NAME), path = process.env.PATH;
  try {
    const Cookie = await x.letIn(); assert.equal((await x.go('/live/state', { headers: { Cookie } })).status, 200); await assert.rejects(x.door.act({ op: 'off' }), /by hand/); assert.deepEqual(x.ran, []);
    process.env.PATH = '/usr/bin:/bin'; x.again(); x.door.wake(); await new Promise((q) => setTimeout(q, 100));
    const r = await x.go('/', { headers: { Cookie } }); assert.equal(r.status, 503); assert.match(r.text, /Bun is not on the PATH/); assert.ok(x.logs.some((l) => /Bun is not on the PATH/.test(l)));
    assert.equal((await x.go('/live/state', { headers: { Cookie } })).status, 200, 'the rest goes on');
  } finally { process.env.PATH = path; x.end(); }
});

test('no page is made while there is no phone and no code; a code makes one', async () => {
  const x = await place(), path = process.env.PATH, bin = join(x.data, 'bin'), ran = join(x.data, 'ran');
  try {
    mkdirSync(bin); writeFileSync(join(bin, 'bun'), `#!/bin/sh\necho x >> '${ran}'\necho 1\n`, { mode: 0o755 }); process.env.PATH = `${bin}:/usr/bin:/bin`;
    const built = async () => { for (let i = 0; i < 40 && !existsSync(ran); i++) await new Promise((r) => setTimeout(r, 50)); return existsSync(ran); };
    x.door.wake(); assert.equal(await built(), false, 'nobody could open it');
    await x.door.act({ op: 'on' }); await x.code(); assert.equal(await built(), true);
  } finally { process.env.PATH = path; x.end(); }
});

test('a photo may take as long as it takes, and one whose answer was lost is said to be perhaps there', async () => {
  const open: Server[] = [], was = Server.prototype.listen, x = await place(undefined, NAME);
  try {
    Server.prototype.listen = function (this: Server, ...a: any[]) { open.push(this); return (was as any).apply(this, a); } as typeof was; const Cookie = await x.letIn(); Server.prototype.listen = was;
    const its = open.find((s) => (s.address() as AddressInfo | null)?.port === x.port) as unknown as { requestTimeout: number; headersTimeout: number }; assert.equal(its.requestTimeout, 0); assert.equal(its.headersTimeout, 60000);
    const send = async () => (await x.go('/live/send', { body: { id: 'a', text: 'hi' }, headers: { Cookie } })).json.error;
    x.cut(); assert.equal(await send(), 'It may have arrived: the Bakery did not confirm it'); await x.shut(); assert.equal(await send(), 'The Bakery did not answer', 'nobody was there to hear it');
  } finally { Server.prototype.listen = was; x.end(); }
});
