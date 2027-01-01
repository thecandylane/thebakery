// A WebSocket over a Unix socket, as much of one as the link to Paseo needs: whole text messages both ways, with the names of the built-in one. Node's own takes no such address.
// ponytail: no compression, no close codes; node's own when it takes a Unix socket. A binary message comes as bytes (a far terminal's output); only text is sent.
import { randomBytes } from 'node:crypto';
import { request } from 'node:http';
import type { Duplex } from 'node:stream';

export interface Line { send(data: string | Uint8Array): void; close(): void; onopen: (() => void) | null; onclose: (() => void) | null; onmessage: ((e: { data: string | Uint8Array }) => void) | null }

// Pure. Takes the bytes as they come and gives each whole message once: a long one arrives in many pieces, and they are put together one time, not at each piece.
export function frames(on: (kind: number, data: Buffer) => void): (b: Buffer) => void {
  let have: Buffer[] = [], size = 0, need = 2, parts: Buffer[] = [], kind = 0;
  return (b) => {
    have.push(b); size += b.length;
    while (size >= need) {
      const all = have.length === 1 ? have[0]! : Buffer.concat(have); have = [all];
      const short = all[1]! & 127, head = short === 126 ? 4 : short === 127 ? 10 : 2;
      if (size < head) { need = head; return; }
      const len = short === 126 ? all.readUInt16BE(2) : short === 127 ? Number(all.readBigUInt64BE(2)) : short;
      if (size < head + len) { need = head + len; return; }
      const op = all[0]! & 15, data = all.subarray(head, head + len);
      have = size > head + len ? [all.subarray(head + len)] : []; size -= head + len; need = 2;
      if (op >= 8) { on(op, data); continue; }   // a ping may stand between the parts of a message
      if (op) kind = op;
      parts.push(data);
      if (all[0]! & 128) { const whole = parts.length === 1 ? parts[0]! : Buffer.concat(parts); parts = []; on(kind, whole); }
    }
  };
}
// Pure. One message to the server. Its mask is zeros: a mask only guards web proxies on the way, and here is none.
export function frame(op: number, data: Buffer): Buffer {
  const n = data.length, head = Buffer.alloc((n < 126 ? 2 : n < 65536 ? 4 : 10) + 4);
  head[0] = 128 | op; head[1] = 128 | (n < 126 ? n : n < 65536 ? 126 : 127);
  if (n >= 65536) head.writeBigUInt64BE(BigInt(n), 2); else if (n >= 126) head.writeUInt16BE(n, 2);
  return Buffer.concat([head, data]);
}

export function dial(socketPath: string, path: string): Line {
  let s: Duplex | null = null, over = false;
  const line: Line = { onopen: null, onclose: null, onmessage: null, send: (d) => { s?.write(typeof d === 'string' ? frame(1, Buffer.from(d)) : frame(2, Buffer.from(d))); }, close: () => { req.destroy(); s?.destroy(); end(); } };
  const end = () => { if (over) return; over = true; line.onclose?.(); };
  const req = request({ socketPath, path, headers: { Host: 'localhost', Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': randomBytes(16).toString('base64') } });
  req.on('upgrade', (_r, sock: Duplex, first: Buffer) => {
    if (over) { sock.destroy(); return; }
    s = sock;
    const take = frames((op, data) => { if (op === 1) line.onmessage?.({ data: data.toString() }); else if (op === 2) line.onmessage?.({ data: new Uint8Array(data) }); else if (op === 9) sock.write(frame(10, data)); else if (op === 8) line.close(); });
    sock.on('data', take); sock.on('close', end); sock.on('error', () => line.close());
    line.onopen?.(); if (first.length) take(first);
  });
  req.on('response', (r) => { r.resume(); line.close(); }); req.on('error', end);
  req.end();
  return line;
}
