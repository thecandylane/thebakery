// The portal: heavy 600 node --test portal/portal.check.ts [with SHOTS=<folder> and PORT=<the first of four>]. It builds the folder, looks for private words in it, and uses it in a browser at two sizes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { RequestListener } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { contentType } from '../serve.ts';
import { DatabaseSync } from 'node:sqlite';
import { build, real } from './build.ts';
import { headersOf, serve } from './open.ts';
import worker, { Visits, visitor } from './worker.ts';

const here = dirname(fileURLToPath(import.meta.url)), out = join(mkdtempSync(join(tmpdir(), 'portal-check-')), 'dist'), shots = resolve(process.env.SHOTS ?? dirname(out));
mkdirSync(shots, { recursive: true });
const PORT = Number(process.env.PORT) || 20000 + Math.floor(Math.random() * 20000);   // the browser's; the three after it are the servers'
// The model has an address of its own, as on the real host: the browser asks it across two origins. The key is Cloudflare's for trials, which only this check may use.
let answers: RequestListener = () => {};
const api = createServer((q, s) => answers(q, s)); await new Promise<void>((r) => api.listen(PORT + 1, '127.0.0.1', r)); api.unref();
const MODEL = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
build(out, { key: '1x00000000000000000000AA', model: MODEL });
const files = readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(join(out, f)).isFile());

// What must not be in a public folder.
// Names nobody else should read stand in no public file, this one included: WORDS=<file outside this repository>, one Perl pattern a line, the list release.sh takes.
const WORDS = process.env.WORDS ? readFileSync(process.env.WORDS, 'utf8').split('\n').filter(Boolean) : [];
const PRIVATE: [string, RegExp][] = [
  ['a private name or a project of the sample desk', new RegExp(['bakery-hq', 'shop-site', 'nightly', 'homelab'].join('|'), 'i')],
  ['a private window', /\b[Jj]ira\b|[Ll]inked[Ii]n|job search|"(Jobs|Estate|Lab)"|mac\.fan|job\.list|Set the fans/],
  ['a home folder', /\/Users\/|\/home\/\w|\/var\/folders|[A-Z]:\\Users/],
  ['a network address', /\b(?:10|100|169|172|192)\.\d{1,3}\.\d{1,3}\.\d{1,3}\b|\.ts\.net\b|\b[\w-]{3,}\.local\b/],
  ['a mail address', /\b[\w.+-]+@[\w-]+\.(?:com|org|net|edu|io|dev|me|de)\b/i],
];
if (WORDS.length) PRIVATE.push(['one of WORDS', new RegExp(WORDS.join('|'), 'i')]);
// The libraries are other people's public files: only what is ours is looked for in them. Of our own files, the products it works with and a playing card are no secret.
const PUBLIC = /Mastra|Tailscale|tailnet|herdr|'J\w+', 'Queen'/gi;
const found = (text: string, vendor: boolean) => PRIVATE.filter((_, i) => !vendor || i < 1 || i === 2).flatMap(([what, re]) => { const m = re.exec(text.replace(PUBLIC, (x) => ' '.repeat(x.length))); return m ? [`${what}: ${text.slice(Math.max(0, m.index - 40), m.index + 60)}`] : []; });

test('no private word, home folder or address in the folder', () => {
  const bad = files.filter((f) => !/\.(woff2|png)$/.test(f)).flatMap((f) => [...found(f, false), ...found(readFileSync(join(out, f), 'utf8').replaceAll('/home/web_user', ''), /^vendor\/|-OFL\.txt$/.test(f))].map((w) => `${f}: ${w}`));
  assert.deepEqual([...bad, ...files.filter((f) => /(^|\/)(jobs|today|map|machines|lab)\.|windows\/docs\.|maplibre|natural-earth/.test(f))], []);
  for (const w of ['see /Users/someone/x', 'at 192.168.1.20', 'a.b@example.com', 'shop-site', 'on homelab']) assert.equal(found(w, false).length > 0, true, w);   // it does find them
});

test('the site is files only, the model is one Worker, and neither names an account', () => {
  assert.ok(files.length < 20000 && files.every((f) => statSync(join(out, f)).size < 25 * 2 ** 20));
  const read = (f: string) => JSON.parse(readFileSync(join(here, f), 'utf8').replace(/^\s*\/\/.*$| \/\/ .*$/gm, ''));
  assert.deepEqual(read('site.jsonc'), { name: 'the-bakery', compatibility_date: '2026-12-26', workers_dev: false, preview_urls: false, assets: { directory: './dist/', not_found_handling: '404-page' } });   // all of it: no script, no model, no store
  const conf = read('model.jsonc');
  assert.deepEqual(Object.keys(conf).sort(), ['ai', 'compatibility_date', 'durable_objects', 'main', 'migrations', 'name', 'observability', 'preview_urls', 'secrets', 'vars', 'workers_dev']);   // no account, no route, no files
  assert.deepEqual([conf.main, conf.workers_dev, conf.preview_urls, conf.vars.ORIGIN, Object.keys(conf.vars), conf.secrets, conf.observability], ['worker.ts', true, false, SITE, ['ORIGIN', 'PROVIDER', 'MODEL'], { required: ['TURNSTILE_SECRET'] }, { enabled: false }]);
  for (const f of ['site.jsonc', 'model.jsonc', 'worker.ts', 'model.ts']) { const text = readFileSync(join(here, f), 'utf8'); assert.deepEqual(found(text, false), [], f); assert.doesNotMatch(text, /\b[0-9a-f]{32}\b/, f); }
  assert.ok(files.includes('404.html') && !files.some((f) => /worker|wrangler|^try\b/.test(f)));
  for (const f of files) assert.doesNotMatch(readFileSync(join(out, f), 'utf8'), /workers.?ai|@cf\/|gemma|llama|TURNSTILE_SECRET|siteverify|test-secret/i, f);   // no provider, no key
});

test('every example app is there: one that needs a desk says so, the others have their own page', () => {
  const list = JSON.parse(readFileSync(join(out, 'apps.json'), 'utf8')) as any[], page = (a: any, w: any) => readFileSync(join(out, `apps/${a.id}.${w.id}.txt`), 'utf8'), says = (a: any) => page(a, a.windows[0]).includes('This needs The Bakery on your own machine.');
  assert.equal(list.length, readdirSync(join(here, '../apps')).filter((d) => d.startsWith('bakery.')).length);
  assert.deepEqual(list.filter(says).map((a) => a.id.slice(7)), ['checks', 'home', 'pulls', 'requests', 'uptime', 'usage']);
  assert.deepEqual(list.filter((a) => a.card).map((a) => a.id.slice(7)), ['cve', 'database', 'deps', 'domain', 'hex']);   // these go in by the card, with nothing on
  for (const a of list.filter((x) => x.can)) for (const r of a.can) if (a.id !== 'bakery.database' || r !== 'server') assert.match(r, /^(storage|widgets|read:agents|net:[a-z0-9.-]+|files:[a-z]+)$/, `${a.id} ${r}`);
  for (const a of list) { for (const w of [...a.windows, ...a.widgets]) assert.ok(page(a, w).length > 50, `${a.id} ${w.id}`); for (const r of a.rights) assert.equal(r.on, !a.card && /^(storage|widgets|read:agents)$/.test(r.right), `${a.id} ${r.right}`); }
});

test('the headers of a path, and a file that is not there', async () => {
  const at = headersOf(readFileSync(join(out, '_headers'), 'utf8')); assert.match(at('/app-outer')['Content-Security-Policy']!, /, /); assert.equal(at('/')['Content-Security-Policy'], HEAD['Content-Security-Policy']);
  const s = serve(out, () => ({ text: 'a' })); await new Promise<void>((r) => s.listen(PORT + 2, '127.0.0.1', r)); const u = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  assert.deepEqual(await Promise.all(['/', '/apps.json', '/nothing', '/_headers', '/%2e%2e/x', '/%'].map(async (p) => (await fetch(u + p)).status)), [200, 200, 404, 404, 404, 400]); s.close(); s.closeAllConnections();
});

test('SQLite for Database: the files as they were in the package, wasm in its worker alone, and none of it in a first load', () => {
  const said = readFileSync(join(here, 'vendor/SOURCES.txt'), 'utf8'), sums = [...said.matchAll(/^ {2}([0-9a-f]{64}) {2}(\S+)$/gm)]; assert.equal(sums.length, 3); assert.match(said, /sha512-2ajHNbyUy2uYQRSRJzHOV/);
  for (const [, sum, f] of sums) assert.equal(createHash('sha256').update(readFileSync(join(here, 'vendor', f!))).digest('hex'), sum, f);
  for (const f of ['sqlite3.wasm', 'LICENSE.txt']) assert.ok(readFileSync(join(out, 'vendor/sqlite', f)).equals(readFileSync(join(here, 'vendor/sqlite', f))), f);
  assert.equal(rules('/vendor/sqlite/run.js')['Content-Security-Policy'], "default-src 'none'; script-src 'wasm-unsafe-eval'");   // in the place of the page's, not on top
  assert.equal(readFileSync(join(out, '_headers'), 'utf8').split('wasm-unsafe-eval').length, 2); assert.doesNotMatch(readFileSync(join(out, '_headers'), 'utf8'), /'unsafe-eval'/); assert.match(HEAD['Content-Security-Policy']!, /; worker-src 'self' blob:;/);
  for (const f of ['sqlite.ts', 'sqlite-page.ts']) assert.deepEqual(found(readFileSync(join(here, f), 'utf8'), false), [], f);
  assert.doesNotMatch(readFileSync(join(here, 'sqlite.ts'), 'utf8') + readFileSync(join(here, 'sqlite-page.ts'), 'utf8'), /https?:/);   // from our own site
  assert.deepEqual(files.filter((f) => !f.startsWith('vendor/sqlite/') && /vendor\/sqlite/.test(readFileSync(join(out, f), 'utf8'))), ['_headers', 'standin.js']);   // who knows of it
  assert.ok(['standin.js', 'apps.json'].reduce((n, f) => n + gzipSync(readFileSync(join(out, f))).length, 0) <= 9500, 'what every first load has of the apps grew');   // 9416 at ca986f0 before SQLite came, 9414 with it
  assert.match(readFileSync(join(out, 'apps/bakery.database.main.txt'), 'utf8'), /const web = true;/); assert.match(readFileSync(join(here, '../apps/bakery.database/index.html'), 'utf8'), /const web = false;/);
});

test('a build for real use wants a real key and the address of the model', () => {
  const key = '0x4AAAAAAAexample', model = 'https://the-bakery-model.example.workers.dev', to = join(dirname(out), 'real');
  assert.deepEqual(real({ SITE_KEY: key, MODEL_URL: model }), { key, model });
  for (const x of ['', '1x00000000000000000000AA', '2x00000000000000000000AB', '1x00000000000000000000BB', '2x00000000000000000000BB', '3x00000000000000000000FF']) assert.throws(() => real({ SITE_KEY: x, MODEL_URL: model }), /SITE_KEY/, x);
  for (const x of ['', 'http://the-bakery-model.example.workers.dev', `${model}/`, `${model}/try/chat`, 'https://example.com', `${model};x`]) assert.throws(() => real({ SITE_KEY: key, MODEL_URL: x }), /MODEL_URL/, x);
  // and the command itself stops, and makes no folder
  for (const env of [{ SITE_KEY: key }, { SITE_KEY: '1x00000000000000000000AA', MODEL_URL: model }]) { const { SITE_KEY: _k, MODEL_URL: _m, ...rest } = process.env; assert.notEqual(spawnSync('node', [join(here, 'build.ts'), to], { env: { ...rest, ...env } }).status, 0); assert.ok(!existsSync(to)); }
  const rules = readFileSync(join(out, '_headers'), 'utf8'); assert.ok(rules.split('\n').every((l) => l.length < 2000)); const paths = rules.split('\n').filter((l) => l.startsWith('/')); assert.equal(new Set(paths).size, paths.length, 'one rule for a path'); assert.ok(paths.length < 100);
  for (const f of files.filter((f) => f.endsWith('.html'))) assert.match(headOf(`/${f.replace(/(index)?\.html$/, '')}`)['Cache-Control']!, /no-transform/, `${f}: the host may put nothing into it`);
  // exactly the hosts that the manifests of the apps that work here name, each by its whole name
  const named = ['cve', 'deps', 'domain'].flatMap((a) => JSON.parse(readFileSync(join(here, `../apps/bakery.${a}/bakery-app.json`), 'utf8')).rights.net as string[]);
  assert.ok(named.length > 10); assert.deepEqual(/connect-src ([^;]*)/.exec(rules)![1]!.split(' ').sort(), ["'self'", MODEL, 'https://challenges.cloudflare.com', ...new Set(named.map((h) => `https://${h}`))].sort());
});

// The Worker with a fake model, a fake proof and the count in a real SQLite. The model does what the last word it is told says.
const NASTY = '<img src=x onerror="document.title=1">\n\n![p](https://example.com/p.png) [l](https://example.com) **b**\n  <b>two</b>';
const SITE = 'https://bakery.example.com', AT = 'https://the-bakery-model.example.workers.dev/try/chat';
function backend(origin = SITE) {
  const db = new DatabaseSync(':memory:'), told: { model: string; ask: any }[] = []; let alarm: number | null = null;
  const visits = new Visits({ storage: { sql: { exec: (q, ...v) => { const s = db.prepare(q), rows = /^SELECT/.test(q) ? s.all(...v as number[]) : (s.run(...v as number[]), []); return { toArray: () => rows as Record<string, any>[] }; } }, getAlarm: async () => alarm, setAlarm: async (at) => { alarm = at; } } });
  const env = { ORIGIN: origin, PROVIDER: 'workers-ai', MODEL: 'some-model', TURNSTILE_SECRET: 'test-secret', VISITS: { idFromName: (n: string) => n, get: () => ({ fetch: (u: string, o: RequestInit) => visits.fetch(new Request(u, o)) }) }, AI: { run: async (model: string, ask: any) => {
    told.push({ model, ask }); const said = ask.messages.at(-1).content;
    if (said === 'day') throw new Error('3036: You have used up your daily free allocation of 10,000 neurons.');
    if (said === 'down') throw new Error('3040: Capacity temporarily exceeded, please try again.');
    return { choices: [{ message: { content: said === 'empty' ? '' : NASTY } }] };
  } } };
  return { db, told, visits, env, alarm: () => alarm, ask: (body: unknown, from = '203.0.113.7', o: RequestInit = {}) => worker.fetch(new Request(AT, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'CF-Connecting-IP': from, Origin: origin }, ...o }), env) };
}
const web = globalThis.fetch; let place = 'bakery.example.com', proofs = 0;   // the host name Turnstile saw the visitor at
globalThis.fetch = async (u, o) => {
  if (!String(u).includes('/siteverify')) return web(u, o);
  proofs++; const p = new URLSearchParams(String(o!.body)); assert.deepEqual([...p.keys()], ['secret', 'response']);   // not the address
  if (p.get('response') === 'broken') throw new Error('no line');
  return Response.json({ success: p.get('secret') === 'test-secret' && p.get('response') !== 'bad', action: p.get('response') === 'other' ? 'login' : 'chat', hostname: p.get('response') === 'away' ? 'example.com' : p.get('response') === 'model' ? new URL(AT).hostname : place });
};
const is = async (r: Response) => [r.status, ...Object.values(await r.json() as object)];

test('the Worker: an answer, and every no', async (t) => {
  const b = backend(), ok = { token: 'good', said: 'Hello' };
  assert.deepEqual(await is(await b.ask({ ...ok, past: [{ role: 'user', text: 'A' }, { role: 'assistant', text: 'B' }] })), [200, NASTY]);
  const { model, ask } = b.told[0]!;
  assert.equal(model, 'some-model'); assert.equal(ask.max_completion_tokens, 300); assert.ok(!('tools' in ask)); assert.deepEqual(ask.messages.map((m: any) => m.role), ['system', 'user', 'assistant', 'user']);
  // no proof, a wrong one, one of another place, too much, not ours: none of them counts or reaches the model
  for (const token of [undefined, '', 'bad', 'other', 'away', 'model', 'x'.repeat(2049)]) assert.deepEqual(await is(await b.ask({ ...ok, token })), [403, 'proof']);
  assert.deepEqual(await is(await b.ask({ ...ok, token: 'broken' })), [503, 'down']);
  for (const x of [{ ...ok, said: 'x'.repeat(1001) }, { ...ok, past: [{ role: 'user', text: 'x'.repeat(1001) }] }, 'x'.repeat(33 * 1024)]) assert.deepEqual(await is(await b.ask(x)), [413, 'long']);
  for (const x of ['no json', 'null', {}, { ...ok, said: ' ' }, { ...ok, past: [{ role: 'system', text: 'x' }] }, { ...ok, past: Array(7).fill({ role: 'user', text: 'x' }) }]) assert.deepEqual(await is(await b.ask(x)), [400, 'down']);
  assert.equal((await b.ask(undefined, '', { method: 'GET', body: null, headers: { Origin: SITE } })).status, 405);
  assert.equal((await worker.fetch(new Request(new URL('/live/state', AT)), b.env)).status, 404);
  assert.equal(b.told.length, 1);
  for (const [said, want] of [['day', [429, 'day']], ['down', [503, 'down']], ['empty', [503, 'down']]] as const) assert.deepEqual(await is(await b.ask({ ...ok, said })), want);
  // four turns are used: six more, then no
  for (let i = 0; i < 6; i++) assert.equal((await b.ask(ok)).status, 200);
  assert.deepEqual(await is(await b.ask(ok)), [429, 'hour']);
  assert.equal((await b.ask(ok, '203.0.113.8')).status, 200);
  const rows = b.db.prepare('SELECT * FROM turns').all(); assert.equal(rows.length, 11); assert.doesNotMatch(JSON.stringify(rows), /203\.0|Hello/);
  assert.equal(await visitor('2001:db8::1', 's'), await visitor('2001:db8:0:0:ffff::2', 's')); assert.notEqual(await visitor('2001:db8::1', 's'), await visitor('2001:db8:0:1::1', 's'));
  // an hour later the same visitor may again, and the alarm leaves nothing behind
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 3600_001 });
  assert.ok(b.alarm()! <= Date.now()); await b.visits.alarm(); assert.equal(b.db.prepare('SELECT * FROM turns').all().length, 0);
  assert.equal((await b.visits.fetch(new Request('https://visits/', { method: 'POST', body: 'x' }))).status, 204);
});

test('the Worker: only the page at our address, and the question ahead of a call costs nothing', async () => {
  const b = backend(), ok = { token: 'good', said: 'Hello' }, rows = () => b.db.prepare('SELECT * FROM turns').all().length, cors = (r: Response) => [...r.headers].filter(([k]) => /^access-control|^vary/.test(k)); proofs = 0;
  for (const Origin of ['https://example.com', 'http://bakery.example.com', 'https://bakery.example.com.example.com', 'https://example.org', 'https://bakery.example.com:444', 'null', undefined]) for (const method of ['POST', 'OPTIONS']) {
    const r = await b.ask(ok, '', { method, headers: Origin ? { Origin } : {} }); assert.deepEqual([r.status, cors(r), await r.text()], [403, [], ''], `${method} ${Origin}`);
  }
  const q = await b.ask(null, '', { method: 'OPTIONS', body: null, headers: { Origin: SITE, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
  assert.deepEqual([q.status, Object.fromEntries(cors(q))], [204, { 'access-control-allow-origin': SITE, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'Content-Type', 'access-control-max-age': '86400', vary: 'Origin' }]);   // and no credentials
  assert.deepEqual([proofs, rows(), b.told.length], [0, 0, 0]);
  for (const [x, status] of [[ok, 200], [{ ...ok, token: 'bad' }, 403]] as const) { const r = await b.ask(x); assert.deepEqual([r.status, Object.fromEntries(cors(r))], [status, { 'access-control-allow-origin': SITE, vary: 'Origin' }]); }   // a no can be read by the page too
  assert.deepEqual([proofs, rows(), b.told.length], [2, 1, 1]);
});

answers = async (req, res) => {
  let body = ''; for await (const d of req) body += d;
  if (body && JSON.parse(body).said === 'hour') for (let i = 0; i < 10; i++) await back.visits.fetch(new Request('https://visits/', { method: 'POST', body: await visitor('203.0.113.7', 'test-secret') }));
  asks.push(req.method!); const r = await back.ask(body, '', { method: req.method!, body: body || null, headers: { 'CF-Connecting-IP': '203.0.113.7', ...(req.headers.origin ? { Origin: req.headers.origin } : {}) } });
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text());
};
const headOf = (rule: string): Record<string, string> => Object.fromEntries(readFileSync(join(out, '_headers'), 'utf8').split(/^(?=\/)/m).find((x) => x.startsWith(`${rule}\n`))!.slice(rule.length).trim().split('\n').map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })), HEAD = headOf('/*'), rules = headersOf(readFileSync(join(out, '_headers'), 'utf8'));

// As the host does: a folder's index, x.html is x, 404 for the rest, and text is packed.
const asks: string[] = [], asked: string[] = []; let sent = 0, missing: string[] = [], back = backend();
const host = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url!, 'http://x').pathname); asked.push(path);
  if (path.endsWith('.html')) { res.writeHead(307, { Location: path.slice(0, -5) }); res.end(); return; }
  const f = join(out, path === '/' ? 'index.html' : extname(path) ? path : `${path}.html`);
  if (!f.startsWith(out) || !existsSync(f) || path === '/_headers') { missing.push(path); res.writeHead(404); res.end(); return; }
  const raw = readFileSync(f), body = f.endsWith('.woff2') ? raw : gzipSync(raw); sent += body.length;
  res.writeHead(200, { ...rules(path), 'Content-Type': contentType(f), ...(body === raw ? {} : { 'Content-Encoding': 'gzip' }), 'Content-Length': body.length }); res.end(body);
});

const usable = (said: string) => (/^usable/m.test(said) && !/^first/m.test(said) ? `first load: ${asked.length} requests, ${(sent / 1024).toFixed(1)} KB packed${asked.some((x) => x.includes('sqlite')) ? ', with SQLite' : ''}\n` : '');
for (const size of ['desktop', 'phone']) test(`a visitor uses the desk: ${size}`, { timeout: 120000 }, async (t) => {
  await new Promise<void>((r) => host.listen(PORT + 3, '127.0.0.1', r));
  asked.length = 0; sent = 0; missing = []; asks.length = 0; place = '127.0.0.1';
  const at = `http://127.0.0.1:${(host.address() as AddressInfo).port}/`; back = backend(at.slice(0, -1));
  assert.equal((await fetch(`${at}live/state`)).status, 404); missing = [];
  const p = spawn('node', [join(here, '../desk/e2e/browser.mjs'), join(here, 'visit.mjs'), shots, String(PORT)], { env: { ...process.env, SIZE: size, AT: at } });
  let said = ''; p.stdout.on('data', (d) => { said += d; said += usable(said); }); p.stderr.on('data', (d) => { said += d; });
  const code = await new Promise((r) => p.on('close', r)); host.closeAllConnections(); await new Promise((r) => host.close(r));
  t.diagnostic(said.trim());
  assert.equal(code, 0, said);
  assert.ok(!/PAGE ERRORS|missing /.test(said), said);
  assert.deepEqual([asked.filter((x) => x.startsWith('/live/')).slice(1), missing], [[], []]);   // the host got no call but the one above, and nothing was not there
  assert.ok(!asked.some((x) => x.includes('sqlite')) && !said.includes('with SQLite'), 'SQLite came with a desk that never opened Database');
  assert.match(said, /^usable/m); assert.deepEqual([asks[0], new Set(asks)], ['OPTIONS', new Set(['OPTIONS', 'POST'])]);
});

test('a visitor uses Database', { timeout: 180000 }, async (t) => {
  await new Promise<void>((r) => host.listen(PORT + 3, '127.0.0.1', r)); asked.length = 0; missing = []; place = '127.0.0.1';
  const at = `http://127.0.0.1:${(host.address() as AddressInfo).port}/`; back = backend(at.slice(0, -1));
  const p = spawn('node', [join(here, '../desk/e2e/browser.mjs'), join(here, 'visit-database.mjs'), shots, String(PORT)], { env: { ...process.env, AT: at } });
  let said = ''; for (const o of [p.stdout, p.stderr]) o.on('data', (d) => { said += d; });
  const code = await new Promise((r) => p.on('close', r)); host.closeAllConnections(); await new Promise((r) => host.close(r));
  t.diagnostic(said.trim()); assert.equal(code, 0, said); assert.ok(!/PAGE ERRORS|missing /.test(said), said);
  assert.deepEqual([asked.filter((x) => x.startsWith('/live/')), missing], [[], []]);   // what was typed and picked went nowhere
});
