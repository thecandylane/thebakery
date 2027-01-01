// A stand-in for Paseo's engine: a socket that speaks as it does and holds made-up chats, for the checks that start the real server of the desk (told.check.ts, record.check.ts).
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as tcp } from 'node:net';
import type { AddressInfo, Socket } from 'node:net';
import { join } from 'node:path';
import { frame } from './unix-socket.ts';

export const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const until = async (f: () => boolean | Promise<boolean>, what: string, ms: number): Promise<number> => { const t = Date.now(); while (!await f()) { if (Date.now() - t > ms) throw new Error(`waited ${ms} ms for: ${what}`); await nap(50); } return Date.now() - t; };
const plain = (text: string) => { const d = Buffer.from(text), f = frame(1, d), n = f.length - d.length; f[1]! &= 127; return Buffer.concat([f.subarray(0, n - 4), d]); };   // as a server sends: no mask
export const freePort = () => new Promise<number>((done) => { const s = tcp().listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); }); });

export interface Chat { rows: string[]; queue: string[]; subs: string[]; asks?: any[]; calls?: any[] }   // asks: the requests that wait; calls: tool entries after its rows
// tells: it takes subscriptions. dumb: the lines there are now stay open, and nothing is heard or said on them any more.
export async function standIn(dir: string, features: object = {}) {
  mkdirSync(dir, { recursive: true });
  const at = join(dir, 's'), port = await freePort(), lines = new Set<Socket>(), dumb = new Set<Socket>(), asked: { type: string; id: string; m: any }[] = [], subs = new Map<string, { sock: Socket; type: string; id: string }>();
  const e = { tells: true, port, asked, subs, chats: new Map<string, Chat>(), bin: join(dir, 'paseo'), cut: () => { for (const s of lines) s.destroy(); }, mute: () => { for (const s of lines) dumb.add(s); },
    push(type: string, kind: string, id: string, payload: object) { for (const [subscriptionId, s] of subs) if (s.type === kind && (!s.id || s.id === id) && !dumb.has(s.sock)) s.sock.write(plain(JSON.stringify({ type: 'session', message: { type, payload: { subscriptionId, ...payload } } }))); },
    stop: () => { for (const s of lines) s.destroy(); server.close(); } };
  const agent = (id: string) => ({ id, provider: 'claude', status: 'idle', cwd: dir, title: id, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', labels: {}, pendingPermissions: e.chats.get(id)?.asks ?? [], features: [] });
  const answer = (m: any, sock: Socket): object | null => {
    const id = String(m.agentId ?? m.parentAgentId ?? m.args?.agentId ?? m.agentIds?.[0] ?? ''), c = e.chats.get(id);
    asked.push({ type: m.type, id, m });
    const sub = () => { const subscriptionId = `sub-${asked.length}`; subs.set(subscriptionId, { sock, type: m.type, id }); return { subscriptionId }; };
    if (/set_subscription/.test(m.type) || m.subscribe) { if (!e.tells) return null; }
    switch (m.type) {
      case 'project.list.request': return { projects: [{ projectId: 'p', projectDisplayName: 'toy', projectRootPath: dir }] };
      case 'fetch_agents_request': return { entries: [...e.chats.keys()].map((x) => ({ agent: agent(x), project: {} })), pageInfo: {}, ...(m.subscribe ? sub() : {}) };
      case 'fetch_agent_request': return { agent: agent(id) };
      case 'session.events.set_subscription.request': case 'agent.timeline.set_subscription.request': return sub();
      case 'subscription.release.request': subs.delete(m.subscriptionId); return { subscriptionId: m.subscriptionId };
      case 'fetch_agent_timeline_request': return { agent: agent(id), epoch: 'e', hasOlder: false, entries: c!.rows.map((text, i) => ({ seqStart: i + 1, seqEnd: i + 1, timestamp: '2026-01-01T00:00:00Z', item: { type: 'assistant_message', text } as any })).concat((c!.calls ?? []).map((item, i) => ({ seqStart: 100 + i, seqEnd: 100 + i, timestamp: '2026-01-01T00:00:00Z', item }))) };
      case 'agent.queue.sync.request': return { snapshot: { meta: { held: false }, items: c!.queue.map((x) => ({ value: { id: x, text: x, state: 'queued' } })) }, ...(m.subscribe ? sub() : {}) };
      case 'agent.provider_subagents.list.request': return { subagents: c!.subs.map((x) => ({ id: x, title: x, status: 'running', createdAt: '2026-01-01T00:00:00Z' })) };
      case 'agent.background_work.list.request': return { items: [] };
      case 'send_agent_message_request': c!.rows.push(m.text); return { accepted: true };   // and it says nothing of it by itself
      case 'agent_permission_response': c!.asks = c!.asks?.filter((q) => q.id !== m.requestId); return {};
      case 'hosts.route.open.request': case 'hosts.route.close.request': return {};   // never answered
      default: return null;
    }
  };
  const server = createServer().on('upgrade', (q, sock: Socket) => {
    lines.add(sock); sock.on('close', () => { lines.delete(sock); for (const [k, s] of subs) if (s.sock === sock) subs.delete(k); }); sock.on('error', () => { /* cut */ });
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${q.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
    // the desk's own client masks with zeros, so each frame is its head, four zeros and the text
    let have = Buffer.alloc(0);
    sock.on('data', (b: Buffer) => {
      have = Buffer.concat([have, b]);
      for (;;) {
        if (have.length < 2) return;
        const short = have[1]! & 127, head = short === 126 ? 4 : short === 127 ? 10 : 2; if (have.length < head) return;
        const len = short === 126 ? have.readUInt16BE(2) : short === 127 ? Number(have.readBigUInt64BE(2)) : short; if (have.length < head + 4 + len) return;
        const op = have[0]! & 15, text = have.subarray(head + 4, head + 4 + len).toString(); have = have.subarray(head + 4 + len);
        if (op !== 1 || dumb.has(sock)) continue;
        const o = JSON.parse(text), m = o.message;
        if (o.type === 'hello') { sock.write(plain(JSON.stringify({ type: 'session', message: { type: 'status', payload: { status: 'server_info', serverId: 'srv', hostname: 'toy', features } } }))); continue; }
        if (!m?.type) continue;
        const p = answer(m, sock);
        if (/^hosts\.route\./.test(m.type)) continue;
        sock.write(plain(JSON.stringify({ type: 'session', message: p ? { type: m.type.replace(/request$/, 'response'), payload: { requestId: m.requestId, ...p } } : { type: 'rpc_error', payload: { requestId: m.requestId, error: 'Unknown request' } } })));
      }
    });
  });
  await new Promise<void>((r) => { server.listen(at, r); });
  writeFileSync(join(dir, 'status.json'), JSON.stringify({ ownerEndpoint: at, listen: `127.0.0.1:${port}` })); writeFileSync(e.bin, `#!/bin/sh\ncat '${join(dir, 'status.json')}'\n`); chmodSync(e.bin, 0o755);
  return e;
}
