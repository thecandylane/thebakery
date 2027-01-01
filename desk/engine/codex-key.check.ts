// node --test desk/engine/codex-key.check.ts: Codex on an own OpenAI key (server/model-door.ts), with a made-up key and a toy model host on loopback. No real key, no sign-in, no paid call.
// The last test runs the real codex program when it is installed, with HOME and CODEX_HOME in throwaway folders and a made-up auth.json there; it skips by name when codex is not there.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request, type IncomingMessage } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { compactStart } from './server/compact.ts';
import { Gate } from './server/gate.ts';
import { codexFlags, codexManaged, codexWrap, CODEX_PASS, doorEnv, MAKERS, NOT_OWN, ownRefusal, programSays, SAYS, SLOTS } from './server/model-door.ts';

const KEY = 'sk-made-up-' + 'o'.repeat(24), FAKE_PLAN = 'made-up-plan-sign-in-' + 'p'.repeat(16);
const mk = (n: string) => mkdtempSync(join(tmpdir(), n + '-'));
async function toy() {
  const got: { method: string; url: string; auth: string; upgrade: boolean }[] = [];
  const s = createServer((q, r) => { got.push({ method: q.method ?? '', url: q.url ?? '', auth: String(q.headers.authorization ?? ''), upgrade: !!q.headers.upgrade }); q.resume();
    if (q.url?.startsWith('/v1/models')) { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"data":[]}'); }
    r.writeHead(401, { 'content-type': 'application/json' }); r.end('{"error":{"message":"toy says no"}}'); });
  s.on('upgrade', (q, sock) => { got.push({ method: q.method ?? '', url: q.url ?? '', auth: String(q.headers.authorization ?? ''), upgrade: true }); sock.destroy(); });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  return { port: (s.address() as { port: number }).port, got, close: () => { s.closeAllConnections(); s.close(); } };
}
const ask = (port: number, path: string, headers: Record<string, string>, method = 'POST') => new Promise<{ code: number; text: string }>((ok, bad) => {
  const q = request({ host: '127.0.0.1', port, path, method, headers: { 'content-type': 'application/json', ...headers } }, (r) => { let text = ''; r.on('data', (c) => { text += c; }); r.on('end', () => ok({ code: r.statusCode!, text })); });
  q.on('error', bad); q.end(method === 'GET' ? undefined : '{}');
});
async function door() {
  const home = mk('codex-door'), up = await toy(), gate = new Gate(home, undefined, 300, 1);
  gate.slots = { ...SLOTS, openai: { ...SLOTS.openai!, base: `http://127.0.0.1:${up.port}` } };
  gate.keyOf = async (project, slot) => (project === 'one' && slot === 'openai' ? KEY : undefined);
  const a = (await gate.launch('a', 'one', home))!;
  return { home, up, gate, a, end: () => { gate.close(); up.close(); rmSync(home, { recursive: true, force: true }); } };
}

test('the slot: Codex only, its maker and program are data, and its words are approved', () => {
  assert.deepEqual([MAKERS.openai!.program, MAKERS.openai!.name, MAKERS.openai!.proposed], ['codex', 'Codex', undefined]);
  assert.equal(MAKERS.anthropic!.proposed, undefined, 'the approved words stay as they were');
  assert.equal(programSays('anthropic'), NOT_OWN.program); assert.equal(NOT_OWN.program, 'Not started: this project uses your own key. Only Claude Code works with it for now.');
  const at = (o: Partial<Parameters<typeof ownRefusal>[0]>) => ownRefusal({ slot: 'openai', kind: 'codex', fenced: true, pass: true, held: true, ...o });
  assert.equal(at({}), ''); assert.equal(at({ kind: 'claude' }), programSays('openai')); assert.equal(at({ fenced: false }), NOT_OWN.open); assert.equal(at({ held: false }), NOT_OWN.key);
  assert.equal(ownRefusal({ slot: 'anthropic', kind: 'codex', fenced: true, pass: true, held: true }), NOT_OWN.program, 'Codex on an Anthropic key: no');
});

test('the settings for Codex: our provider, explicit, with the address and the name of the variable only, never a credential', () => {
  const flags = codexFlags(4242, 'openai'), joined = flags.join(' ');
  assert.deepEqual(flags.filter((_, i) => i % 2 === 0).every((x) => x === '-c'), true);
  for (const s of ['model_provider="bakery-own-key"', 'model_providers.bakery-own-key.base_url="http://127.0.0.1:4242/model/openai/v1"', `model_providers.bakery-own-key.env_key="${CODEX_PASS}"`,
    'model_providers.bakery-own-key.wire_api="responses"', 'model_providers.bakery-own-key.requires_openai_auth=false', 'model_providers.bakery-own-key.supports_websockets=false']) assert.ok(flags.includes(s), s);
  assert.doesNotMatch(joined, /'/, 'no quote of the shell in a value');
  assert.deepEqual(doorEnv({ port: 4242, token: 'stand-in' }, 'openai'), { [CODEX_PASS]: 'stand-in' }, 'the stand-in goes by the environment, never by the command line');
  assert.ok(!codexWrap(4242, 'openai').join(' ').includes('stand-in'));
});

test('both wraps together: compaction and our provider reach Codex, on its start and on each start again', () => {
  const dir = mk('codex-wraps'), fake = join(dir, 'codex');
  try {
    writeFileSync(fake, '#!/bin/sh\nfor a in "$@"; do printf "%s\\n" "$a"; done\n'); chmodSync(fake, 0o755);
    const wrap = [...compactStart('codex', {}, () => dir).wrap!, ...codexWrap(4242, 'openai')];
    for (const start of ['start', 'reconnect']) {   // Paseo puts the same wrap before every spawn of app-server
      const argv = execFileSync(wrap[0]!, [...wrap.slice(1), fake, 'app-server', '-c', 'shell_environment_policy.set.PASEO_AGENT_ID="a"'], { encoding: 'utf8' }).trim().split('\n');
      assert.deepEqual(argv.slice(0, 3), ['app-server', '-c', 'shell_environment_policy.set.PASEO_AGENT_ID="a"'], start);
      assert.ok(argv.some((a) => a.startsWith('model_auto_compact_token_limit=')), `${start}: compaction`);
      for (const f of codexFlags(4242, 'openai')) assert.ok(argv.includes(f), `${start}: ${f}`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a managed Codex setting would come before ours: one found means no start', () => {
  const seen = new Set<string>(), at = (p: unknown) => seen.has(String(p));
  assert.equal(codexManaged('/x/.codex', 'robin', at), undefined);
  for (const p of ['/etc/codex/managed_config.toml', '/x/.codex/managed_config.toml', '/Library/Managed Preferences/com.openai.codex.plist', '/Library/Managed Preferences/robin/com.openai.codex.plist']) {
    seen.clear(); seen.add(p); assert.equal(codexManaged('/x/.codex', 'robin', at), p);
  }
  assert.ok(NOT_OWN.managed.startsWith('Not started: '));
});

test('the door for Codex: the key on outside as a bearer, only POST /responses and GET /models, no websocket; the plan’s hosts refused for its chats', async () => {
  const d = await door(), bear = { authorization: 'Bearer ' + d.a.token };
  try {
    const r = await ask(d.a.port, '/model/openai/v1/responses', bear); assert.equal(r.code, 401); assert.ok(!r.text.includes(KEY));
    assert.equal((await ask(d.a.port, '/model/openai/v1/models?client_version=0.179.0', bear, 'GET')).code, 200);
    assert.deepEqual(d.up.got.map((g) => [g.method, g.url.split('?')[0], g.auth === 'Bearer ' + KEY, g.auth.includes(d.a.token)]), [['POST', '/v1/responses', true, false], ['GET', '/v1/models', true, false]], 'the key arrives, the stand-in does not');
    for (const [path, method] of [['/model/openai/v1/memories/trace_summarize', 'POST'], ['/model/openai/v1/responses', 'GET'], ['/model/openai/v1/models', 'POST'], ['/model/openai/v1/responses/compact', 'POST'], ['/model/openai/v1/files', 'GET']] as const) {
      const x = await ask(d.a.port, path, bear, method); assert.deepEqual([x.code, x.text], [403, SAYS.path], `${method} ${path}`);
    }
    // a websocket to /responses: the gate does not take an upgrade, so nothing reaches the host
    const said = await new Promise<string>((ok) => { const s = connect(d.a.port, '127.0.0.1', () => s.write(`GET /model/openai/v1/responses HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer ${d.a.token}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`));
      let t = ''; s.on('data', (c) => { t += c; }); s.on('close', () => ok(t)); s.on('error', () => ok(t)); setTimeout(() => { s.destroy(); ok(t); }, 2000); });
    assert.doesNotMatch(said, /^HTTP\/1\.1 101/); assert.equal(d.up.got.length, 2, 'the host heard no upgrade');
    // a chat on its own key never reaches the plan's sign-in, whatever was answered for the project; a terminal of the project is not a chat
    d.gate.planOf = (project) => (project === 'one' ? { hosts: SLOTS.openai!.plan!, says: MAKERS.openai!.plan! } : undefined);
    const launch = (chat: string) => (d.gate as any).saved.launches.find((l: { chat: string }) => l.chat === chat);
    for (const host of ['chatgpt.com', 'gov.chatgpt.com', 'codex-cloud-backend.chatgpt.com', 'api.openai.com', 'auth.openai.com', 'api.openai.org', 'auth.api.openai.org']) await assert.rejects((d.gate as any).verdict(launch('a'), host), { message: MAKERS.openai!.plan! }, host);
    // OpenAI's documentation is asked about as usual, not called the plan
    for (const host of ['developers.openai.com', 'platform.openai.com', 'help.openai.com', 'openai.com']) assert.notEqual(await (d.gate as any).verdict(launch('a'), host).then(() => 'as usual', (e: Error) => e.message), MAKERS.openai!.plan!, host);
    await d.gate.launch('Terminal', 'one', d.home);
    assert.notEqual(await (d.gate as any).verdict(launch('Terminal'), 'chatgpt.com').then(() => 'as before', (e: Error) => e.message), MAKERS.openai!.plan!, 'a terminal is asked about as before');
  } finally { d.end(); }
});

// The real codex program, when it is here: through our gate to the toy host, as an own-key chat would go
const CODEX = (() => { try { return execFileSync('/bin/sh', ['-c', 'command -v codex'], { encoding: 'utf8' }).trim(); } catch { return ''; } })();
test('the real codex: the made-up key arrives, the stand-in does not, and with no variable the plan’s sign-in is not used', { skip: !CODEX && 'codex is not installed here' }, async () => {
  const d = await door(), dir = mk('codex-real'), home = join(dir, 'home'), codexHome = join(dir, 'codex'), work = join(dir, 'work');
  try {
    for (const p of [home, codexHome, work]) mkdirSync(p);
    writeFileSync(join(codexHome, 'auth.json'), JSON.stringify({ OPENAI_API_KEY: FAKE_PLAN, tokens: { id_token: FAKE_PLAN, access_token: FAKE_PLAN, refresh_token: FAKE_PLAN, account_id: 'made-up' } }));
    const run = (env: Record<string, string>) => new Promise<string>((ok) => {
      const c = spawn(CODEX, ['exec', '--skip-git-repo-check', '-m', 'toy-model', ...codexFlags(d.a.port, 'openai'), 'say hi'], { cwd: work, env: { PATH: process.env.PATH ?? '', HOME: home, CODEX_HOME: codexHome, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = ''; c.stdout.on('data', (b) => { out += b; }); c.stderr.on('data', (b) => { out += b; });
      const t = setTimeout(() => c.kill('SIGKILL'), 60000); c.on('exit', () => { clearTimeout(t); ok(out); });
    });
    const out = await run({ [CODEX_PASS]: d.a.token });
    assert.ok(d.up.got.length > 0, 'codex went through the door'); assert.ok(d.up.got.every((g) => g.method === 'POST' && g.url === '/v1/responses' && !g.upgrade), JSON.stringify(d.up.got.map((g) => [g.method, g.url])));
    assert.ok(d.up.got.every((g) => g.auth === 'Bearer ' + KEY && !g.auth.includes(d.a.token) && !g.auth.includes(FAKE_PLAN)), 'the made-up key arrives; not the stand-in, not the sign-in');
    assert.ok(!out.includes(KEY), 'codex never saw the key');
    const before = d.up.got.length, none = await run({});
    assert.match(none, new RegExp(`Missing environment variable: .${CODEX_PASS}.`)); assert.equal(d.up.got.length, before, 'no variable: nothing is sent, the sign-in is not used');
  } finally { d.end(); rmSync(dir, { recursive: true, force: true }); }
});
