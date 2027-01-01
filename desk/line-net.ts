// What this computer says to the website (line.ts) goes out from a thread of its own, because the rule for it is stricter than for the rest of the desk: TLS 1.3, and a key exchange that is post-quantum and classical in one. A host that offers only a classical one is refused.
// Node has no such setting for fetch and WebSocket, only for all TLS of a thread (tls.DEFAULT_ECDH_CURVE, tls.DEFAULT_MIN_VERSION), and the desk also talks to hosts that have no hybrid yet.
import tls from 'node:tls';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import type { MessagePort } from 'node:worker_threads';
import type { Sock } from '../client/line-far.ts';

// Cloudflare's edge takes the first and refuses the other two (tried 2027-01-01). They stand here for a host that has them.
export const GROUPS = 'X25519MLKEM768:SecP384r1MLKEM1024:SecP256r1MLKEM768';
const MARK = 'bakery line net';
export interface Net { ask(url: string, method: string, headers: Record<string, string>, body?: string): Promise<{ status: number; body: any }>; dial(url: string, headers: Record<string, string>): Sock; stop(): void }

class Far implements Sock {
  binaryType = 'arraybuffer'; readyState = 0; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null; out = 0; private put = 0; private post: (m: object, l?: ArrayBuffer[]) => void;
  constructor(post: (m: object, l?: ArrayBuffer[]) => void) { this.post = post; }
  get bufferedAmount(): number { return this.put - this.out; }   // what the thread has not yet given to the network
  send(d: string | Uint8Array<ArrayBuffer>): void { if (this.readyState !== 1) return; if (typeof d === 'string') { this.put += d.length; this.post({ t: 'send', d }); return; } const b = d.slice(); this.put += b.length; this.post({ t: 'send', d: b }, [b.buffer]); }
  close(): void { if (this.readyState < 2) { this.readyState = 2; this.post({ t: 'close' }); } }
  over(): void { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.({}); }
}
export function lineNet(): Net {
  let w: Worker | null = null, last = 0; const asks = new Map<number, { ok(r: { status: number; body: any }): void; no(e: Error): void }>(), socks = new Map<number, Far>();
  const gone = (from: Worker) => { if (w !== from) return; w = null; for (const a of asks.values()) a.no(new Error('no way out')); asks.clear(); const l = [...socks.values()]; socks.clear(); for (const s of l) s.over(); };
  const thread = (): Worker => {
    if (w) return w; const it = w = new Worker(new URL(import.meta.url), { workerData: MARK }); it.unref(); it.on('error', () => gone(it)); it.on('exit', () => gone(it));
    it.on('message', (m: any) => {
      if (m.t === 'said') { const a = asks.get(m.n); asks.delete(m.n); if (m.error) a?.no(new Error(m.error)); else a?.ok({ status: m.status, body: m.body }); return; }
      const s = socks.get(m.n); if (!s) return;
      if (m.t === 'out') s.out = m.out; else if (m.t === 'open') { if (s.readyState === 0) { s.readyState = 1; s.onopen?.({}); } } else if (m.t === 'data') { if (s.readyState === 1) s.onmessage?.({ data: m.d }); } else { socks.delete(m.n); s.over(); }
    }); return it;
  };
  return {
    ask: (url, method, headers, body) => new Promise((ok, no) => { const n = ++last; asks.set(n, { ok, no }); thread().postMessage({ t: 'ask', n, url, method, headers, body }); }),
    dial: (url, headers) => { const n = ++last, t = thread(), s = new Far((m, l) => t.postMessage({ ...m, n }, l)); socks.set(n, s); t.postMessage({ t: 'dial', n, url, headers }); return s; },
    stop: () => { const t = w; if (t) { gone(t); void t.terminate(); } },
  };
}

function inside(up: MessagePort): void {
  tls.DEFAULT_ECDH_CURVE = GROUPS; tls.DEFAULT_MIN_VERSION = 'TLSv1.3'; const socks = new Map<number, { w: WebSocket; put: number; late?: ReturnType<typeof setTimeout> }>();
  const tell = (n: number) => { const s = socks.get(n); if (!s) return; up.postMessage({ t: 'out', n, out: s.put - s.w.bufferedAmount }); s.late = s.w.bufferedAmount ? setTimeout(() => tell(n), 20) : undefined; };
  const over = (n: number) => { const s = socks.get(n); if (!s) return; clearTimeout(s.late); socks.delete(n); up.postMessage({ t: 'close', n }); };
  up.on('message', async (m: any) => {
    if (m.t === 'ask') {
      try { const r = await fetch(m.url, { method: m.method, headers: m.headers, redirect: 'error', signal: AbortSignal.timeout(20000), ...(m.body ? { body: m.body } : {}) }); up.postMessage({ t: 'said', n: m.n, status: r.status, body: await r.json().catch(() => ({})) }); }
      catch (e) { up.postMessage({ t: 'said', n: m.n, error: String((e as any).cause?.code ?? (e as Error).message) }); } return;
    }
    if (m.t === 'dial') {
      try { const w = new WebSocket(m.url, { headers: m.headers } as never); w.binaryType = 'arraybuffer'; socks.set(m.n, { w, put: 0 }); w.onopen = () => up.postMessage({ t: 'open', n: m.n }); w.onmessage = (e) => up.postMessage({ t: 'data', n: m.n, d: e.data }, typeof e.data === 'string' ? [] : [e.data]); w.onclose = w.onerror = () => over(m.n); }
      catch { up.postMessage({ t: 'close', n: m.n }); } return;
    }
    const s = socks.get(m.n); if (!s) return; if (m.t === 'close') { s.w.close(); return; }
    if (s.w.readyState === 1) { s.w.send(m.d); s.put += m.d.length; if (!s.late) tell(m.n); }
  });
}
if (!isMainThread && workerData === MARK) inside(parentPort!);
