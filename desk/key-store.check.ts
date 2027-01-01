// node --test desk/key-store.check.ts: own keys at rest in the app (key-store.mjs) and the key window's handler (key-app.mjs), with a stand-in for Electron's safeStorage and a made-up, marked key.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
// @ts-expect-error: a plain module of the app, no types
import { keyStore } from './key-store.mjs';
// @ts-expect-error: a plain module of the app, no types
import { fromDesk, keysInApp, WINDOW_SAYS } from './key-app.mjs';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Duplex } from 'node:stream';

const KEY = 'sk-ant-MARKED-made-up-' + 'z'.repeat(30);
// a stand-in key store: it "encrypts" by reversing and marking, and opens only what it made
const ss = (o: { backend?: string; can?: boolean; build?: string } = {}) => ({
  getSelectedStorageBackend: () => o.backend ?? 'gnome_libsecret',
  isAsyncEncryptionAvailable: async () => o.can ?? true,
  encryptStringAsync: async (t: string) => Buffer.from((o.build ?? 'A') + [...t].reverse().join('')),
  decryptStringAsync: async (b: Buffer) => { const s = b.toString(); if (!s.startsWith(o.build ?? 'A')) throw new Error('not ours'); return { shouldReEncrypt: false, result: [...s.slice(1)].reverse().join('') }; },
});
const mk = () => realpathSync(mkdtempSync(join(tmpdir(), 'keys-')));

test('a key is written encrypted, 0600, and given to the engine; removing it empties the file and the engine at once', async () => {
  const dir = join(mk(), 'keys'), given: string[] = [];
  const s = keyStore({ ss: ss(), dir, put: async (slot: string, key: string) => { given.push(`put ${slot} ${key === KEY}`); }, drop: async (slot: string) => { given.push('drop ' + slot); }, platform: 'darwin' });
  assert.deepEqual(await s.state('anthropic'), { slot: 'anthropic', state: 'none', kept: 'store' });
  assert.deepEqual(await s.save('anthropic', KEY), { kept: 'store', given: true });
  const f = join(dir, 'anthropic.key');
  assert.equal(statSync(f).mode & 0o777, 0o600); assert.equal(statSync(dir).mode & 0o777, 0o700);
  assert.ok(!readFileSync(f, 'latin1').includes(KEY), 'the key lies in clear');
  const st = await s.state('anthropic'); assert.deepEqual(st, { slot: 'anthropic', state: 'here', kept: 'store' }); assert.ok(!JSON.stringify(st).includes(KEY));
  await s.push(); assert.deepEqual(given, ['put anthropic true', 'put anthropic true']);
  await s.remove('anthropic');
  assert.equal(readFileSync(f).length, 0, 'the file is emptied, not deleted'); assert.equal(given.at(-1), 'drop anthropic');
  assert.equal((await s.state('anthropic')).state, 'none');
  for (const bad of ['short', KEY + ' x', 'a\n' + KEY]) await assert.rejects(s.save('anthropic', bad), (e: Error) => !e.message.includes(KEY) && !String(e.stack).includes(KEY));
  await assert.rejects(s.save(KEY, KEY), (e: Error) => !String(e.stack).includes(KEY));
});

test('a file another build or user made counts as empty, says enter it again, and stays', async () => {
  const dir = join(mk(), 'keys'), put = async () => {}, drop = async () => {};
  await keyStore({ ss: ss({ build: 'A' }), dir, put, drop, platform: 'darwin' }).save('anthropic', KEY);
  const other = keyStore({ ss: ss({ build: 'B' }), dir, put, drop, platform: 'darwin' }), was = readFileSync(join(dir, 'anthropic.key'));
  assert.equal((await other.state('anthropic')).state, 'again');
  await other.push();
  assert.deepEqual(readFileSync(join(dir, 'anthropic.key')), was, 'never deleted by itself');
});

test('Linux with no key store: the key is kept for this session only, nothing is written', async () => {
  const dir = join(mk(), 'keys');
  const s = keyStore({ ss: ss({ backend: 'basic_text' }), dir, put: async () => {}, drop: async () => {}, platform: 'linux' });
  assert.deepEqual(await s.save('anthropic', KEY), { kept: 'session', given: true });
  assert.ok(!existsSync(join(dir, 'anthropic.key')));
  assert.deepEqual(await s.state('anthropic'), { slot: 'anthropic', state: 'here', kept: 'session' });
  const asked: string[] = [], linuxOff = keyStore({ ss: ss({ can: false }), dir, put: async () => {}, drop: async () => {}, platform: 'linux' });
  assert.equal((await linuxOff.save('anthropic', KEY)).kept, 'session', 'a Linux with no key store at all: the same');
  const macOff = keyStore({ ss: ss({ can: false }), dir, put: async (slot: string) => { asked.push(slot); }, drop: async () => {}, platform: 'darwin' });
  await assert.rejects(macOff.save('anthropic', KEY), { message: 'The key store did not take it' }, 'macOS whose key store cannot encrypt: refused');
  assert.deepEqual([asked, (await macOff.state('anthropic')).state], [[], 'none'], 'and nothing is kept or given to the engine');
});

test('the key window: only its own page may save; what it hears back never holds the key', async () => {
  const base = mk(), handlers: Record<string, (e: unknown, ...a: unknown[]) => Promise<any>> = {};
  const wins: any[] = [];
  class Win { webContents = { setWindowOpenHandler() {}, on() {} }; loaded: any; closed = false; constructor() { wins.push(this); } isDestroyed() { return this.closed; } focus() {} close() { this.closed = true; } loadFile(_f: string, o: any) { this.loaded = o?.query; return Promise.resolve(); } }
  const was = process.env.PASEO_BIN; process.env.PASEO_BIN = '/usr/bin/false';   // no engine: the key is saved and waits for it
  try {
    const k = keysInApp({ BrowserWindow: Win, ipcMain: { handle: (n: string, f: any) => { handlers[n] = f; } }, dialog: {}, safeStorage: ss(), paseoHome: base });
    assert.deepEqual(await handlers['bakery-key-save']!({ sender: {} }, KEY), { ok: false, said: WINDOW_SAYS.failed }, 'another page');
    k.window();
    const me = { sender: wins[0].webContents };
    for (const bad of ['short', KEY + ' x']) { const r = await handlers['bakery-key-save']!(me, bad); assert.deepEqual(r, { ok: false, said: WINDOW_SAYS.bad }); }
    const r = await handlers['bakery-key-save']!(me, KEY);
    assert.deepEqual(r, { ok: true, said: WINDOW_SAYS.engine });
    assert.ok(!readFileSync(join(base, 'bakery-fence', 'keys', 'anthropic.key'), 'latin1').includes(KEY));
    // the OpenAI slot: the same window with its maker's words; its key goes to its own slot; a slot that is not there opens nothing
    assert.equal(k.asked('bakery-app://key/openai', null), true); assert.equal(wins.length, 2); assert.equal(wins[0].closed, true, 'one key window at a time');
    assert.deepEqual(wins[1].loaded, { title: 'Your OpenAI key', lead: 'Kept on this computer, sent only to OpenAI. No chat sees it.', label: 'OpenAI API key', placeholder: 'sk-…' });
    assert.deepEqual(await handlers['bakery-key-save']!({ sender: wins[1].webContents }, KEY), { ok: true, said: WINDOW_SAYS.engine }); assert.ok(existsSync(join(base, 'bakery-fence', 'keys', 'openai.key')));
    assert.equal(k.asked('bakery-app://key/nobody', null), false); assert.equal(k.asked('bakery-app://key/../anthropic', null), false); assert.equal(wins.length, 2);
  } finally { if (was === undefined) delete process.env.PASEO_BIN; else process.env.PASEO_BIN = was; rmSync(base, { recursive: true, force: true }); }
});

test('a bakery-app:// call counts only from the desk page’s own main frame', () => {
  const main = { processId: 4, routingId: 1 }, wc = { mainFrame: main };
  assert.equal(fromDesk({ isMainFrame: true, initiator: main }, wc), true);
  assert.equal(fromDesk({ isMainFrame: true, initiator: { processId: 4, routingId: 7 } }, wc), false, 'a frame inside the page moves the top');
  assert.equal(fromDesk({ isMainFrame: true, initiator: { processId: 9, routingId: 1 } }, wc), false, 'a frame of another process');
  assert.equal(fromDesk({ isMainFrame: false, initiator: main }, wc), false, 'a frame goes there itself');
  assert.equal(fromDesk({ isMainFrame: true }, wc), false, 'nobody said who');
});

// a stand-in engine on a unix socket: it says it holds a key, and keeps what it was asked
async function engine(at: string) {
  const asked: string[] = [], s = createServer((_q, r) => { r.writeHead(400); r.end(); });
  const out = (k: Duplex, m: object) => { const d = Buffer.from(JSON.stringify(m)); k.write(Buffer.concat([Buffer.from([129, d.length < 126 ? d.length : 126, ...(d.length < 126 ? [] : [d.length >> 8, d.length & 255])]), d])); };
  s.on('upgrade', (_q, k: Duplex) => {
    k.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: x\r\n\r\n');
    let have = Buffer.alloc(0);
    k.on('data', (b: Buffer) => { have = Buffer.concat([have, b]); while (have.length >= 6) { const short = have[1]! & 127, head = (short === 126 ? 4 : 2) + 4, len = short === 126 ? have.readUInt16BE(2) : short; if (have.length < head + len) return; const m = JSON.parse(have.subarray(head, head + len).toString()); have = have.subarray(head + len);
      if (m.type === 'hello') { out(k, { type: 'session', message: { type: 'status', payload: { status: 'server_info' } } }); continue; }
      const x = m.message; asked.push(x.method);
      out(k, { type: 'session', message: { type: 'plugin.rpc.invoke.response', payload: { requestId: x.requestId, output: x.method === 'keys-state' ? { since: 1, slots: [{ slot: 'anthropic', held: !asked.includes('key-drop'), projects: [] }] } : { ok: true } } } }); } });
    k.on('error', () => {});
  });
  await new Promise<void>((ok) => s.listen(at, ok));
  return { asked, close: () => { s.closeAllConnections(); s.close(); } };
}

test('the app takes out of the engine a key it no longer has, and looks up the engine’s socket once', async () => {
  const base = mk(), run = join(base, 'run'); mkdirSync(run, { mode: 0o700 });
  const e = await engine(join(run, 'o.sock')), count = join(base, 'count'), bin = join(base, 'paseo');
  writeFileSync(bin, `#!/bin/sh\necho x >> '${count}'\necho '{"ownerEndpoint":"${join(run, 'o.sock')}"}'\n`); chmodSync(bin, 0o755);
  const was = process.env.PASEO_BIN; process.env.PASEO_BIN = bin;
  try {
    keysInApp({ BrowserWindow: class {}, ipcMain: { handle() {} }, dialog: {}, safeStorage: ss(), paseoHome: base });   // nothing stored here
    for (let i = 0; i < 50 && !e.asked.includes('key-drop'); i++) await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual(e.asked, ['keys-state', 'key-drop'], 'the engine held a key this app does not have: dropped');
    assert.equal(readFileSync(count, 'utf8').trim().split('\n').length, 1, 'one look for the socket');
  } finally { if (was === undefined) delete process.env.PASEO_BIN; else process.env.PASEO_BIN = was; e.close(); rmSync(base, { recursive: true, force: true }); }
});
