// The sign-ins of apps, on the desk's side. They are kept by the Bakery app, encrypted, where own keys are (key-store.mjs); the desk has them in memory alone and puts one on a call to its one host (apps.ts).
// The app hands one over on a socket of this user in the desk's data folder, which every fence shuts; never on a port, where any program can stand. Nothing here gives one back, and no error repeats what came.
//   {op: 'state'}            {since, held: [slot]}     since: another number means another desk, which holds none
//   {op: 'about', slot}      what the window says: {app, label, host, send}; or an error for one no app asks for
//   {op: 'put', slot, key}   {op: 'drop', slot}
import { chmodSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';

export interface About { app: string; label: string; host: string; send: string }
export const KEYS_SOCK = 'app-keys.sock';
const SAYS = { slot: 'No app asks for this', key: 'That cannot be a sign-in', call: 'No such call' };
// bearer, header: what a header may hold. basic: name:password, in any letters
export const fitsSend = (send: string, key: unknown): key is string => typeof key === 'string' && (send === 'basic' ? /^[^:\p{Cc}]+:[^\p{Cc}]+$/u.test(key) && key.length <= 1000 : /^[\x21-\x7e]{8,4096}$/.test(key));
export function appKeys(about: (slot: string) => About | undefined, changed: (slot: string) => void = () => {}) {
  const held = new Map<string, string>(), since = Date.now(); let server: Server | null = null;
  const call = (b: any): object => {
    const slot = String(b?.slot ?? ''), a = b?.op === 'state' ? undefined : about(slot);
    switch (b?.op) {
      case 'state': return { ok: true, since, held: [...held.keys()].filter(about) };
      case 'about': return a ? { ok: true, about: a } : { ok: false, error: SAYS.slot };
      case 'put': if (!a) return { ok: false, error: SAYS.slot }; if (!fitsSend(a.send, b.key)) return { ok: false, error: SAYS.key }; if (held.get(slot) !== b.key) { held.set(slot, b.key); changed(slot); } return { ok: true };
      case 'drop': if (held.delete(slot)) changed(slot); return { ok: true };
      default: return { ok: false, error: SAYS.call };
    }
  };
  return {
    call, get: (slot: string) => held.get(slot), has: (slot: string) => held.has(slot),
    // Once the desk's port is its own (server.ts): a socket left by a desk that is gone is taken away.
    listen(at: string) {
      rmSync(at, { force: true }); server = createServer(async (q, a) => {
        const end = (v: object) => { a.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' }); a.end(JSON.stringify(v)); }, parts: Buffer[] = []; let n = 0;
        try { for await (const c of q) { if ((n += c.length) > 20_000) { q.destroy(); return; } parts.push(c); } let b: unknown = null; try { b = JSON.parse(Buffer.concat(parts).toString()); } catch { /* no such call */ } end(call(b)); } catch { q.destroy(); }
      });
      server.on('error', (e) => console.error('app-keys:', (e as NodeJS.ErrnoException).code)); server.listen(at, () => { try { chmodSync(at, 0o600); } catch { /* the folder is shut to others */ } }); server.unref();
    },
    close() { server?.closeAllConnections(); server?.close(); },
  };
}
export type AppKeys = ReturnType<typeof appKeys>;
