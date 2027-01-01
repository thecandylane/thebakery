// node --test desk/engine/makers.check.ts: every maker of own keys in server/key-makers.json, one run each on a gate of its own: the right host and path, the key in the right header, nothing else open,
// the key in nothing that comes back. The hosts are toys on loopback, the keys made up.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request, type IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Gate } from './server/gate.ts';
import { dropKey, MAKERS, named, putKey, SAYS, SLOTS, tryKey, type Slot } from './server/model-door.ts';

// What each vendor's page says, written a second time by hand, so that a slip in the data fails: the address asked, how the key goes on, and the test's address and header.
const PAGES: Record<string, [string, 'bearer' | 'x-api-key', string, 'bearer' | 'x-api-key']> = {
  anthropic: ['https://api.anthropic.com/v1/messages', 'x-api-key', 'https://api.anthropic.com/v1/models?limit=1', 'x-api-key'],
  openai: ['https://api.openai.com/v1/responses', 'bearer', 'https://api.openai.com/v1/models', 'bearer'],
  openrouter: ['https://openrouter.ai/api/v1/messages', 'bearer', 'https://openrouter.ai/api/v1/key', 'bearer'],
  vercel: ['https://ai-gateway.vercel.sh/claude-code/v1/messages', 'bearer', 'https://ai-gateway.vercel.sh/v1/credits', 'bearer'],
  deepseek: ['https://api.deepseek.com/anthropic/v1/messages', 'bearer', 'https://api.deepseek.com/models', 'bearer'],
  kimi: ['https://api.moonshot.ai/anthropic/v1/messages', 'bearer', 'https://api.moonshot.ai/v1/models', 'bearer'],
  'kimi-code': ['https://api.kimi.ai/coding/v1/messages', 'x-api-key', 'https://api.kimi.ai/coding/v1/models', 'bearer'],
  minimax: ['https://api.minimax.io/anthropic/v1/messages', 'bearer', 'https://api.minimax.io/v1/models', 'bearer'],
  'opencode-go': ['https://opencode.ai/inference/go/anthropic/v1/messages', 'bearer', 'https://opencode.ai/inference/go/v1/usage', 'bearer'],
  'ollama-cloud': ['https://ollama.com/v1/messages', 'bearer', 'https://ollama.com/api/balance', 'bearer'],
};
const ask = (port: number, path: string, headers: Record<string, string>, body = '{}', method = 'POST') => new Promise<{ code: number; headers: IncomingMessage['headers']; text: string }>((ok, bad) => {
  const q = request({ host: '127.0.0.1', port, path, method, headers: { 'content-type': 'application/json', ...headers } }, (r) => { let text = ''; r.setEncoding('utf8'); r.on('data', (c) => { text += c; }); r.on('end', () => ok({ code: r.statusCode!, headers: r.headers, text })); });
  q.on('error', bad); q.end(body);
});

test('the data: every maker is on a page, and a new one is only proposed', () => {
  assert.deepEqual(Object.keys(MAKERS).sort(), Object.keys(PAGES).sort());
  for (const [slot, m] of Object.entries(MAKERS)) {
    assert.match(slot, /^[a-z0-9-]{1,32}$/); assert.ok(['claude', 'codex'].includes(m.program), slot);
    const s = SLOTS[slot]!, [at, send, tested, testSend] = PAGES[slot]!, base = new URL(s.base);
    assert.equal(base.protocol, 'https:', slot); assert.equal(s.base, s.base.replace(/\/+$/, ''), slot);
    assert.deepEqual([s.base + s.exact![0]!.split(' ')[1], s.send, base.origin + s.test, s.testSend ?? s.send], [at, send, tested, testSend], slot);
    assert.equal(s.paths, undefined, slot + ': exact asks only');
    if (!m.first) assert.ok(m.proposed && m.docs?.length, slot);
  }
});

for (const slot of Object.keys(MAKERS)) test(`${slot}: the right host and header, nothing else open, and the key never comes back`, async () => {
  const KEY = `made-up-${slot}-` + 'k'.repeat(24), home = mkdtempSync(join(tmpdir(), 'makers-')), got: { method: string; url: string; headers: IncomingMessage['headers']; body: string }[] = [];
  let code = 200;
  const up = createServer((q, r) => { let body = ''; q.on('data', (c) => { body += c; }); q.on('end', () => { got.push({ method: q.method!, url: q.url!, headers: q.headers, body }); r.writeHead(code, { 'x-echo': JSON.stringify(q.headers), ...(code === 302 ? { location: 'http://127.0.0.1:1/' + KEY } : {}) }); r.end(JSON.stringify(q.headers)); }); });
  await new Promise<void>((ok) => up.listen(0, '127.0.0.1', ok));
  const real = SLOTS[slot]!, base = new URL(real.base), [at, send, tested, testSend] = PAGES[slot]!, toy: Slot = { ...real, base: `http://127.0.0.1:${(up.address() as { port: number }).port}${base.pathname.replace(/\/+$/, '')}` };
  const pathOf = (u: string) => new URL(u).pathname + new URL(u).search, shown = (h: IncomingMessage['headers'], way: string) => assert.deepEqual([h.authorization, h['x-api-key']], way === 'bearer' ? ['Bearer ' + KEY, undefined] : [undefined, KEY]);
  const gate = new Gate(home, undefined, 300, 1);
  try {
    gate.slots = { [slot]: toy }; gate.keyOf = async (p, s) => (p === 'one' && s === slot ? KEY : undefined);
    const l = (await gate.launch('a', 'one', home))!, bear = { authorization: 'Bearer ' + l.token }, door = `/model/${slot}`, clean = (r: { text: string; headers: object }) => assert.ok(!(r.text + JSON.stringify(r.headers)).includes(KEY), 'the key came back');
    const body = JSON.stringify({ model: 'claude-opus-5-6', messages: [{ role: 'user', content: 'grüße' }] });
    for (const x of real.exact!) {
      const [method, path] = x.split(' ') as [string, string], r = await ask(l.port, `${door}${path}?beta=true`, bear, method === 'GET' ? '' : body, method); assert.equal(r.code, 200, x); clean(r);
      const g = got.at(-1)!; assert.deepEqual([g.method, g.url], [method, base.pathname.replace(/\/+$/, '') + path + '?beta=true']); shown(g.headers, send); assert.ok(!JSON.stringify(g).includes(l.token), 'the credential went out');
      if (method === 'POST') { assert.deepEqual(JSON.parse(g.body), { ...JSON.parse(body), model: named(real, 'claude-opus-5-6') }); assert.equal(Number(g.headers['content-length']), Buffer.byteLength(g.body)); }
    }
    assert.equal(got[0]!.url.split('?')[0], pathOf(at));
    const n = got.length;
    for (const path of ['/', '/v1', '/v1/files', '/v1/messages/batches', '/v1/chat/completions', '/v1/../v1/messages', '/v1/%2e%2e/x', '//127.0.0.1/v1/messages', real.test!]) for (const method of ['POST', 'GET', 'PUT']) {
      if (real.exact!.includes(`${method} ${path.split('?')[0]}`)) continue;
      const r = await ask(l.port, door + path, bear, method === 'GET' ? '' : body, method); assert.deepEqual([r.code, r.text], [403, SAYS.path], `${method} ${path}`);
    }
    assert.equal((await ask(l.port, door + '/v1/messages', { authorization: 'Bearer ' + KEY }, body)).code, 401);
    assert.equal(got.length, n, 'something refused reached the host');
    const first = real.exact![0]!.split(' ')[1]!;
    code = 302; const red = await ask(l.port, door + first, bear, body); assert.deepEqual([red.code, red.text, red.headers.location], [502, SAYS.redirect, undefined]);
    code = 500; clean(await ask(l.port, door + first, bear, body));
    // the test: its own path and header, and only a word comes back
    putKey(slot, KEY); const m = got.length;
    for (const [c, word] of [[200, 'works'], [401, 'refused'], [403, 'refused'], [404, 'unreachable'], [302, 'unreachable']] as const) { code = c; assert.equal(await tryKey(slot, { [slot]: toy }), word, String(c)); }
    for (const g of got.slice(m)) { assert.deepEqual([g.method, g.url], ['GET', pathOf(tested)]); shown(g.headers, testSend); }
  } finally { dropKey(slot); gate.close(); up.closeAllConnections(); up.close(); rmSync(home, { recursive: true, force: true }); }
});

test('the model’s name: each Claude name Paseo starts a chat with becomes one the host has, and a name the person set stays', async () => {
  assert.deepEqual(['claude-opus-5-6', 'claude-opus-5', 'claude-haiku-4-5-20251001', 'claude-opus-4-8[1m]', 'z-ai/glm-5.3'].map((m) => named(SLOTS.openrouter!, m)), ['anthropic/claude-opus-5.6', 'anthropic/claude-opus-5', 'anthropic/claude-haiku-4.5', 'anthropic/claude-opus-4.8', 'z-ai/glm-5.3']);
  assert.deepEqual(['claude-opus-5-6', 'claude-mythos-5-2', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'deepseek-chat'].map((m) => named(SLOTS.deepseek!, m)), ['deepseek-v4-pro', 'deepseek-v4-pro', 'deepseek-flash', 'deepseek-flash', 'deepseek-chat']);
  assert.equal(named(SLOTS.anthropic!, 'claude-opus-5-6'), 'claude-opus-5-6', 'Anthropic’s own names stay');
  // a body with no model to read is not sent on, and the reason does not repeat it
  const home = mkdtempSync(join(tmpdir(), 'makers-')), gate = new Gate(home, undefined, 300, 1);
  try {
    gate.slots = { kimi: { ...SLOTS.kimi!, base: 'http://127.0.0.1:1' } }; gate.keyOf = async () => 'made-up-key-made-up';
    const l = (await gate.launch('a', 'one', home))!;
    for (const body of ['', '{not json', '[]', 'null', '{"model":7}']) { const r = await ask(l.port, '/model/kimi/v1/messages', { authorization: 'Bearer ' + l.token }, body); assert.deepEqual([r.code, r.text], [400, SAYS.body], body); }
  } finally { gate.close(); rmSync(home, { recursive: true, force: true }); }
});
