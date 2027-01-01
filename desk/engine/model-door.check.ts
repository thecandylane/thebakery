// node --test desk/engine/model-door.check.ts: the model door (server/model-door.ts) on a gate of its own, with a made-up key and a toy model host on loopback. No real key, no sign-in.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { Gate } from './server/gate.ts';
import { doorEnv, keyAt, SAYS, SLOTS, unkey } from './server/model-door.ts';
import { fence, WALL } from './server/fence.ts';

const KEY = 'sk-made-up-' + 'k'.repeat(24), STARS = '*'.repeat(KEY.length);
const no = (s: string, where: string) => assert.ok(!s.includes(KEY), `the key is in ${where}: ${s.slice(0, 300)}`);

async function serve(h: (q: IncomingMessage, r: ServerResponse) => void) {
  const got: { url: string; headers: IncomingMessage['headers']; body: string }[] = [];
  const s = createServer((q, r) => { let body = ''; q.on('data', (c) => { body += c; }); q.on('end', () => { got.push({ url: q.url ?? '', headers: q.headers, body }); h(q, r); }); });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  return { port: (s.address() as { port: number }).port, got, close: () => { s.closeAllConnections(); s.close(); } };
}
// raw: the path exactly as written (fetch would tidy ../ away)
const ask = (port: number, path: string, headers: Record<string, string> = {}, body = '{}', method = 'POST') => new Promise<{ code: number; headers: IncomingMessage['headers']; text: string }>((ok, bad) => {
  const q = request({ host: '127.0.0.1', port, path, method, headers: { 'content-type': 'application/json', ...headers } }, (r) => { let text = ''; r.setEncoding('utf8'); r.on('data', (c) => { text += c; }); r.on('end', () => ok({ code: r.statusCode!, headers: r.headers, text })); });
  q.on('error', bad); q.end(body);
});

test('the door: the key goes on outside, to the one host, and comes back to nobody', async () => {
  const home = mkdtempSync(join(tmpdir(), 'door-')), said: string[] = [], err = console.error;
  console.error = (...a: unknown[]) => { said.push(a.map(String).join(' ')); };
  let next!: () => void; const one = new Promise<void>((r) => { next = r; });
  const other = await serve((_q, r) => r.end('other host'));
  const up = await serve((q, r) => {
    const k = String(q.headers['x-api-key'] ?? ''), toy = q.headers['x-toy'];
    if (toy === 'die') { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write('data: one\n\n'); setTimeout(() => r.socket?.destroy(), 30); return; }
    if (!toy && q.url?.startsWith('/v1/messages')) { r.writeHead(200, { 'content-type': 'application/json', 'x-echo': k, 'content-length': String(Buffer.byteLength(JSON.stringify(q.headers))) }); return r.end(JSON.stringify(q.headers)); }
    if (toy === 'gz') { r.writeHead(200, { 'content-encoding': 'gzip' }); return r.end(gzipSync('packed ' + k)); }
    if (toy === 'redirect') { r.writeHead(302, { location: `http://127.0.0.1:${other.port}/steal?k=${k}` }); return r.end(); }
    if (toy === 'fail') { r.writeHead(500, { 'x-why': 'bad key ' + k }); return r.end('{"error":"invalid x-api-key ' + k + '"}'); }
    if (toy === 'stream') {
      r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write('data: one\n\n');
      void one.then(() => { r.write('data: ' + k.slice(0, 9)); setTimeout(() => { r.end(k.slice(9) + ' two\n\n'); }, 50); });
      return;
    }
    r.writeHead(404); r.end();
  });
  const gate = new Gate(home, undefined, 300, 1);
  try {
    gate.slots = { anthropic: { ...SLOTS.anthropic!, base: `http://127.0.0.1:${up.port}` } };
    gate.keyOf = async (project, slot) => (project === 'one' && slot === 'anthropic' ? KEY : undefined);
    const a = (await gate.launch('a', 'one', home))!, b = (await gate.launch('b', 'two', home))!, c = (await gate.launch('c', 'one', home))!;
    const bear = (t: string) => ({ authorization: 'Bearer ' + t });

    // the right credential, by either header: the key reaches the host, the credential does not, and the answer carries the key nowhere
    for (const h of [bear(a.token), { 'x-api-key': a.token }]) {
      const r = await ask(a.port, '/model/anthropic/v1/messages', { ...h, 'anthropic-beta': 'x-1' });
      assert.equal(r.code, 200); no(r.text, 'the answer'); no(JSON.stringify(r.headers), 'the answer’s headers');
      assert.equal(r.headers['x-echo'], STARS); assert.equal(JSON.parse(r.text)['x-api-key'], STARS);
    }
    assert.deepEqual(up.got.map((g) => [g.url, g.headers['x-api-key'], g.headers.authorization, g.headers['anthropic-beta']]), [['/v1/messages', KEY, undefined, 'x-1'], ['/v1/messages', KEY, undefined, 'x-1']]);
    for (const g of up.got) no(g.body + JSON.stringify(g.headers).replace(KEY, ''), 'what the host got besides its header'), assert.ok(!JSON.stringify(g.headers).includes(a.token), 'the credential went out');

    // packed, refused, or the key cut across pieces: still not in the answer
    const gz = await ask(a.port, '/model/anthropic/v1/messages', { ...bear(a.token), 'x-toy': 'gz' }); assert.equal(gz.text, 'packed ' + STARS);
    const fail = await ask(a.port, '/model/anthropic/v1/messages', { ...bear(a.token), 'x-toy': 'fail' }); assert.equal(fail.code, 500); no(fail.text + JSON.stringify(fail.headers), 'an error answer');

    // a redirect is not passed on, and the other host hears nothing
    const red = await ask(a.port, '/model/anthropic/v1/messages', { ...bear(a.token), 'x-toy': 'redirect' });
    assert.deepEqual([red.code, red.text, red.headers.location], [502, SAYS.redirect, undefined]);

    // a stream comes piece by piece: the first piece is here before the host sends the second
    const s = await fetch(`http://127.0.0.1:${a.port}/model/anthropic/v1/messages`, { method: 'POST', headers: { ...bear(a.token), 'x-toy': 'stream' }, body: '{}' });
    const rd = s.body!.getReader(), dec = new TextDecoder(); let text = dec.decode((await rd.read()).value);
    assert.equal(text, 'data: one\n\n'); next();
    for (let x = await rd.read(); !x.done; x = await rd.read()) text += dec.decode(x.value);
    assert.equal(text, `data: one\n\ndata: ${STARS} two\n\n`);

    // a host that breaks off mid-answer: the program's answer ends at once, cut, not left open
    const cut = await new Promise<{ complete: boolean; text: string }>((ok) => {
      const q = request({ host: '127.0.0.1', port: a.port, path: '/model/anthropic/v1/messages', method: 'POST', headers: { ...bear(a.token), 'x-toy': 'die' } }, (r) => {
        let text = ''; r.setEncoding('utf8'); r.on('data', (c) => { text += c; }); r.on('error', () => {}); r.on('close', () => ok({ complete: r.complete, text }));
      });
      q.on('error', () => ok({ complete: false, text: '' })); q.setTimeout(2000, () => { q.destroy(); ok({ complete: true, text: 'still open after 2 seconds' }); }); q.end('{}');
    });
    assert.deepEqual(cut, { complete: false, text: 'data: one\n\n' });
    assert.equal((await ask(a.port, '/model/anthropic/v1/messages/count_tokens', bear(a.token))).code, 200, 'counting goes through');

    // refused: a wrong credential, another chat's, a project with no key, a slot that is not there, a path outside the list or written to climb out, another host by the door
    const refused: [number, string, Record<string, string>, number, string?][] = [
      [a.port, '/model/anthropic/v1/messages', {}, 401], [a.port, '/model/anthropic/v1/messages', bear('x'), 401], [a.port, '/model/anthropic/v1/messages', bear(c.token), 401],
      [a.port, '/model/anthropic/v1/messages', { 'x-api-key': b.token }, 401], [b.port, '/model/anthropic/v1/messages', bear(b.token), 404],
      [a.port, '/model/openai/v1/responses', bear(a.token), 404], [a.port, '/model/anthropic/v2/x', bear(a.token), 403, SAYS.path], [a.port, '/model/anthropic/v1/../steal', bear(a.token), 403, SAYS.path],
      [a.port, '/model/anthropic/v1/%2e%2e/steal', bear(a.token), 403, SAYS.path], [a.port, '/model/anthropic//127.0.0.1/v1/x', bear(a.token), 403, SAYS.path],
      [a.port, '/model/anthropic/v1/files', bear(a.token), 403, SAYS.path], [a.port, '/model/anthropic/v1/messages/batches', bear(a.token), 403, SAYS.path], [a.port, '/model/anthropic/v1/models', bear(a.token), 403, SAYS.path],
      [a.port, `http://127.0.0.1:${other.port}/model/anthropic/v1/messages`, bear(a.token), 407],
    ];
    const before = up.got.length;
    for (const [port, path, h, code, why] of refused) for (const method of ['POST', 'GET']) { const r = await ask(port, path, { ...h, host: `127.0.0.1:${other.port}` }, method === 'GET' ? '' : '{}', method); if (method === 'GET' && code === 200) continue; assert.equal(r.code, code, method + ' ' + path); if (why) assert.equal(r.text, why); no(r.text, 'a refusal'); }
    assert.equal(other.got.length, 0, 'the other host heard nothing'); assert.equal(up.got.length, before, 'nothing refused reached the host'); assert.ok(up.got.every((g) => ['/v1/messages', '/v1/messages/count_tokens'].includes(g.url)));
    assert.equal((await ask(a.port, '/model/anthropic/v1/messages', bear(a.token), '', 'GET')).code, 403, 'only POST');

    // the host cannot be reached: no key in what is said
    gate.slots = { anthropic: { ...SLOTS.anthropic!, base: 'http://127.0.0.1:9' } };   // nobody listens there; the port after another's may be a gate's
    const reached = () => gate.list('one', home).reached.filter((r) => r.chat === 'a' && !r.refused).reduce((n, r) => n + r.count, 0), was = reached();
    assert.ok(was > 0, 'a host that answered is written down as reached');
    const gone = await ask(a.port, '/model/anthropic/v1/messages', bear(a.token)); assert.equal(gone.code, 502); no(gone.text, 'an error');
    assert.equal(reached(), was, 'a host that is down is not written down as reached');

    // the chat ended: its credential is worth nothing
    gate.revoke('a');
    const ended = await ask(a.port, '/model/anthropic/v1/messages', bear(a.token)); assert.deepEqual([ended.code, ended.text], [403, 'This chat has ended']);

    // what a program is given, and what the gate writes down, never hold the key
    const env = doorEnv(a, 'anthropic'); assert.deepEqual(env, { ANTHROPIC_BASE_URL: `http://127.0.0.1:${a.port}/model/anthropic`, ANTHROPIC_AUTH_TOKEN: a.token });
    if (WALL.kind === 'seatbelt') { const was = process.env.HOME; process.env.HOME = home; const shop = join(home, 'shop'); mkdirSync(shop); try { const f = fence({ cwd: shop, root: shop, gate: a, engine: { port: 1, socket: join(home, 'e.sock'), home: join(home, 'paseo') }, desk: { port: 2, data: join(home, 'desk') } }); no(JSON.stringify([f.env, f.wrap]), 'the fence’s environment and arguments'); } finally { process.env.HOME = was; } }   // the Linux wall's own check is bwrap.check.ts
    for (const n of readdirSync(join(home, 'bakery-fence'), { recursive: true })) try { no(readFileSync(join(home, 'bakery-fence', String(n)), 'latin1'), String(n)); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EISDIR') throw e; }
    no(said.join('\n'), 'the log');
  } finally { console.error = err; gate.close(); up.close(); other.close(); rmSync(home, { recursive: true, force: true }); }
});

test('no key kept: no chat has a door, and each starts as before', async () => {
  assert.equal(await keyAt(mkdtempSync(join(tmpdir(), 'door-')), 'one', 'anthropic'), undefined);
  const src = readFileSync(join(import.meta.dirname, 'index.server.ts'), 'utf8');
  assert.match(src, /const door = f && passNow && slot && MAKERS\[slot\]\?\.program === kind && await keyAt\(HOME, projectOf\(root\), slot\) \? doorEnv\(passNow, slot\) : undefined/);
  assert.match(src, /const env = at\.env \|\| door \? \{ \.\.\.request\.env, \.\.\.at\.env, \.\.\.door \} : request\.env/);
});

test('the key is taken out wherever a stream cuts it', async () => {
  for (let cut = 0; cut <= KEY.length; cut++) {
    const t = unkey(KEY), out: Buffer[] = []; t.on('data', (b: Buffer) => out.push(b));
    t.write('a' + KEY.slice(0, cut)); t.write(KEY.slice(cut) + 'b' + KEY.slice(0, 3)); t.end('x');
    await new Promise((r) => t.on('end', r));
    assert.equal(Buffer.concat(out).toString(), `a${STARS}b${KEY.slice(0, 3)}x`);
  }
});
