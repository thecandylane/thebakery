// The app's line to this Mac's engine for own keys (key-put, key-drop, keys-state of the fence plugin). Only the engine's owner socket, never its port: any program can stand on a port.
// Before a key is sent the socket must be a socket of this user, in a folder closed to others (it, or one above it with nothing open to others between). No fallback. No error holds what was sent.
// Plain JavaScript: the app's main process runs it as it is. One call, one line: it is closed when the answer came.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { request } from 'node:http';
import { dirname } from 'node:path';

export const LINE_SAYS = { none: 'The engine’s own socket is not there', unsafe: 'The engine’s socket is not safe for a key', refused: 'The engine did not take it', silent: 'The engine does not answer' };

// Pure but for lstat. The socket, and the folders above it up to one closed to others, are this user's and nobody else may write in them.
export function safeSocket(path, uid = process.getuid?.() ?? -1, look = lstatSync) {
  try {
    const s = look(path);
    if (!s.isSocket() || s.uid !== uid) return false;
    for (let d = dirname(path); ; d = dirname(d)) {
      const f = look(d);
      if (!f.isDirectory() || f.uid !== uid || (f.mode & 0o022)) return false;
      if (!(f.mode & 0o077)) return true;
      if (d === '/') return false;
    }
  } catch { return false; }
}

// Where the engine's owner socket is, by its own word (paseo daemon status). Nothing else is tried.
export function ownerSocket(bin = process.env.PASEO_BIN || 'paseo', path = process.env.PATH) {
  return new Promise((done) => execFile(bin, ['daemon', 'status', '--json'], { timeout: 10000, env: { ...process.env, PATH: path } }, (_e, out) => {
    try { const d = JSON.parse(out); done(typeof d?.ownerEndpoint === 'string' && d.ownerEndpoint.startsWith('/') ? d.ownerEndpoint : ''); } catch { done(''); }
  }));
}

// WebSocket frames, as unix-socket.ts makes and reads them (that file is TypeScript, which this process does not run)
const frame = (data) => { const n = data.length, head = Buffer.alloc((n < 126 ? 2 : n < 65536 ? 4 : 10) + 4); head[0] = 129; head[1] = 128 | (n < 126 ? n : n < 65536 ? 126 : 127); if (n >= 65536) head.writeBigUInt64BE(BigInt(n), 2); else if (n >= 126) head.writeUInt16BE(n, 2); return Buffer.concat([head, data]); };
function frames(on) {
  let have = Buffer.alloc(0), parts = [], kind = 0;
  return (b) => {
    have = Buffer.concat([have, b]);
    for (;;) {
      if (have.length < 2) return;
      const short = have[1] & 127, head = short === 126 ? 4 : short === 127 ? 10 : 2;
      if (have.length < head) return;
      const len = short === 126 ? have.readUInt16BE(2) : short === 127 ? Number(have.readBigUInt64BE(2)) : short;
      if (have.length < head + len) return;
      const op = have[0] & 15, data = have.subarray(head, head + len), fin = have[0] & 128; have = have.subarray(head + len);
      if (op >= 8) { on(op, data); continue; }
      if (op) kind = op;
      parts.push(data);
      if (fin) { on(kind, Buffer.concat(parts)); parts = []; }
    }
  };
}

// One call of the fence plugin over the owner socket. Its answer's output, or an error of LINE_SAYS.
export async function keyCall(method, input, o = {}) {
  const at = o.socket ?? await ownerSocket(o.bin, o.path);
  if (!at) throw new Error(LINE_SAYS.none);
  if (!(o.safe ?? safeSocket)(at)) throw new Error(LINE_SAYS.unsafe);
  return new Promise((done, fail) => {
    const id = 'keys-' + randomBytes(8).toString('hex');
    let sock = null, over = false;
    const end = (e, v) => { if (over) return; over = true; clearTimeout(t); req.destroy(); sock?.destroy(); if (e) fail(new Error(e)); else done(v); };
    const t = setTimeout(() => end(LINE_SAYS.silent), o.wait ?? 8000);
    const req = request({ socketPath: at, path: '/ws', headers: { Host: 'localhost', Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': randomBytes(16).toString('base64') } });
    const send = (m) => sock.write(frame(Buffer.from(JSON.stringify(m))));
    req.on('upgrade', (_r, s, first) => {
      sock = s;
      const take = frames((op, data) => {
        if (op === 9) { s.write(Buffer.concat([Buffer.from([138, 128 | data.length, 0, 0, 0, 0]), data])); return; }
        if (op === 8) return end(LINE_SAYS.silent);
        if (op !== 1) return;
        let m; try { m = JSON.parse(data.toString()); } catch { return; }
        if (m.type === 'ping') { send({ type: 'pong' }); return; }
        const x = m.message ?? m, p = x.payload;
        if (p?.status === 'server_info') { send({ type: 'session', message: { type: 'plugin.rpc.invoke.request', requestId: id, pluginId: 'bakery-fence', method, input } }); return; }
        if ((p?.requestId ?? x.requestId) !== id) return;
        if (x.type === 'rpc_error' || p?.error) return end(LINE_SAYS.refused);   // its words may repeat what was sent: they are not passed on
        end(null, p?.output);
      });
      s.on('data', take); s.on('error', () => end(LINE_SAYS.silent)); s.on('close', () => end(LINE_SAYS.silent));
      send({ type: 'hello', clientId: 'bakery-app-keys', clientType: 'cli', protocolVersion: 1, capabilities: {} });
      if (first?.length) take(first);
    });
    req.on('response', (r) => { r.resume(); end(LINE_SAYS.refused); }); req.on('error', () => end(LINE_SAYS.silent));
    req.end();
  });
}

// One call of this Mac's desk for the sign-ins of apps (app-keys.ts), over its socket in its own data folder and never its port. The same look at the socket first; no error holds what was sent.
export function deskCall(at, input, o = {}) {
  if (!(o.safe ?? safeSocket)(at)) return Promise.reject(new Error(LINE_SAYS.unsafe));
  return new Promise((done, fail) => {
    const body = Buffer.from(JSON.stringify(input)), silent = () => fail(new Error(LINE_SAYS.silent));
    const req = request({ socketPath: at, path: '/', method: 'POST', timeout: o.wait ?? 5000, headers: { Host: 'localhost', 'Content-Type': 'application/json', 'Content-Length': body.length } }, async (r) => {
      try { const parts = []; for await (const c of r) parts.push(c); const v = JSON.parse(Buffer.concat(parts).toString()); if (v?.ok) done(v); else fail(new Error(LINE_SAYS.refused)); } catch { silent(); }
    });
    req.on('timeout', () => req.destroy(new Error('late'))); req.on('error', silent); req.end(body);
  });
}
