// What goes inside the seal (line-seal.ts), the same file on both ends: one line carries many calls at once, each a stream with a head, a body in parts and an end that is said.
// A packet that does not open ends the line, and with it every call on it: nothing after it is believed. A call whose end was not said was cut off, and says so; none is ever sent again by itself.
// Each stream may have WINDOW bytes on the way until the other end has taken some, so a slow reader holds up its own call and fills nobody's memory.
import { joined, shake as seal } from './line-seal.ts';
import type { Sealed, Self } from './line-seal.ts';

export const LIMIT = { part: 60000, window: 512 * 1024, streams: 48, head: 16000, waiting: 8e6, early: 64, handsMs: 15000 };
// What one end sends at most: bytes a second and the burst on top. The server between has a higher wall, so who keeps to this never meets it.
export const PACE = { bytes: 3e6, burst: 4e6, packets: 200, ahead: 400 };
export const begins = (machine: string): Uint8Array => new TextEncoder().encode(`bakery line 2\n${machine}`);   // both ends mix it into the handshake: a line to one computer cannot be turned to another
const TELL = 0, HEAD = 1, DATA = 2, END = 3, STOP = 4, MORE = 5;
const text = new TextEncoder(), words = new TextDecoder('utf-8', { fatal: true });
type Put = (packet: Uint8Array) => void | Promise<void>;

export function pacer(now: () => number = () => performance.now()): (bytes: number) => Promise<void> {
  let bytes = PACE.burst, packets = PACE.ahead, at = now();
  return async (n) => {
    for (;;) {
      const t = now(), s = (t - at) / 1000; at = t; bytes = Math.min(PACE.burst, bytes + s * PACE.bytes); packets = Math.min(PACE.ahead, packets + s * PACE.packets);
      if (bytes >= n && packets >= 1) { bytes -= n; packets--; return; }
      await new Promise((r) => { setTimeout(r, Math.max(5, Math.ceil(1000 * Math.max((n - bytes) / PACE.bytes, (1 - packets) / PACE.packets)))); });
    }
  };
}

// The packets of one line in the order they came, until the line itself takes them.
export class Inbox {
  private l: Uint8Array[] = []; private wake: (() => void) | null = null; private to: ((p: Uint8Array) => void) | null = null; private dead = false;
  put(p: Uint8Array): void { if (this.to) { this.to(p); return; } if (this.l.length >= LIMIT.early) this.end(); else this.l.push(p); this.wake?.(); }
  end(): void { this.dead = true; this.l = []; this.wake?.(); }
  async next(ms: number): Promise<Uint8Array> {
    const until = Date.now() + ms;
    for (;;) {
      if (this.dead) throw new Error('over'); const p = this.l.shift(); if (p) return p;
      let late: ReturnType<typeof setTimeout>; await new Promise<void>((r) => { this.wake = r; late = setTimeout(r, Math.max(1, until - Date.now())); }); clearTimeout(late!); this.wake = null;
      if (Date.now() >= until && !this.l.length) throw new Error('late');
    }
  }
  give(to: (p: Uint8Array) => void): void { this.to = to; for (const p of this.l.splice(0)) to(p); }
}
// The handshake (line-seal.ts) over an inbox, with an end to the waiting.
export function shake(first: boolean, me: Self, machine: string, inbox: Inbox, put: Put, right?: (them: Uint8Array) => boolean): Promise<Sealed> {
  const end = Date.now() + LIMIT.handsMs; return seal(first, me, begins(machine), () => inbox.next(Math.max(1, end - Date.now())), put, right);
}

export class Stream {
  readonly id: number; private line: Line; head: Promise<any>; private got!: (h: any) => void; private bad!: (e: Error) => void;
  private parts: Uint8Array[] = []; private wake: (() => void) | null = null; private free: (() => void) | null = null;
  private room = LIMIT.window; private taken = 0; private held = LIMIT.window;   // room: what I may still send. held: what the other may
  private inEnd = false; private outEnd = false; private why = ''; gone: ((why: string) => void) | null = null;
  constructor(line: Line, id: number) { this.line = line; this.id = id; this.head = new Promise((r, no) => { this.got = r; this.bad = no; }); this.head.catch(() => { /* who asks for it hears it */ }); }
  get over(): string { return this.why; }
  get closed(): boolean { return !!this.why || (this.inEnd && this.outEnd); }
  // ---- from the other end; Line calls these
  onHead(h: unknown): void { this.got(h); }
  onData(b: Uint8Array): void { if (this.inEnd || (this.held -= b.length) < 0) throw new Error('more than it may'); if (b.length) { this.parts.push(b); this.wake?.(); } }
  onEnd(): void { this.inEnd = true; this.got(null); this.wake?.(); }
  onMore(n: number): void { this.room += n; if (this.room > LIMIT.window) throw new Error('more than it may'); this.free?.(); }
  cut(why: string): void { if (this.closed) return; this.why = why || 'cut off'; this.parts = []; this.bad(new Error(this.why)); this.wake?.(); this.free?.(); this.gone?.(this.why); }
  // ---- for who reads and writes here
  say(head: object): void { this.line.frame(HEAD, this.id, text.encode(JSON.stringify(head))); }
  async take(): Promise<Uint8Array | null> {
    for (;;) {
      if (this.why) throw new Error(this.why);
      const p = this.parts.shift();
      if (p) { this.taken += p.length; if (!this.inEnd && this.taken >= LIMIT.window / 4) { const n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, this.taken); this.held += this.taken; this.taken = 0; this.line.frame(MORE, this.id, n); } return p; }
      if (this.inEnd) return null;
      await new Promise<void>((r) => { this.wake = r; }); this.wake = null;
    }
  }
  async write(b: Uint8Array): Promise<void> {
    for (let i = 0; i < b.length;) {
      while (!this.why && this.room <= 0) { await new Promise<void>((r) => { this.free = r; }); this.free = null; }
      if (this.why) throw new Error(this.why); if (this.outEnd) throw new Error('ended');
      const p = b.subarray(i, i + Math.min(LIMIT.part, this.room)); this.room -= p.length; i += p.length; await this.line.frame(DATA, this.id, p);
    }
  }
  end(): void { if (this.why || this.outEnd) return; this.outEnd = true; this.line.frame(END, this.id); this.line.tidy(this); }
  stop(why = ''): void { if (this.closed) return; this.line.frame(STOP, this.id, text.encode(why.slice(0, 200))); this.cut(why || 'stopped'); this.line.tidy(this); }
  body(): ReadableStream<Uint8Array> { return new ReadableStream({ pull: async (c) => { try { const p = await this.take(); if (p) c.enqueue(p); else c.close(); } catch (e) { c.error(new TypeError((e as Error).message)); } }, cancel: () => this.stop() }, { highWaterMark: 0 }); }
}

export interface Ears { tell(m: any): void; asked?(s: Stream, head: any): void; over(why: string): void }
export class Line {
  private sealed: Sealed; private put: Put; private ears: Ears; private first: boolean; private streams = new Map<number, Stream>(); private last = 0; private why = ''; private inn: Promise<void> = Promise.resolve(); private queue: { f: Uint8Array; sent: () => void }[] = []; private going = false; private waiting = 0;
  constructor(first: boolean, sealed: Sealed, put: Put, ears: Ears) { this.first = first; this.sealed = sealed; this.put = put; this.ears = ears; }
  get hash(): Uint8Array { return this.sealed.hash; }
  get them(): Uint8Array { return this.sealed.them; }
  get dead(): string { return this.why; }
  get open(): number { return this.streams.size; }
  frame(kind: number, id: number, b: Uint8Array = new Uint8Array()): Promise<void> {
    if (this.why) return Promise.resolve();
    const h = new Uint8Array(7), v = new DataView(h.buffer); h[0] = kind; v.setUint32(1, id); v.setUint16(5, b.length); const f = joined(h, b);
    return new Promise<void>((sent) => { this.queue.push({ f, sent }); if (!this.going) void this.pump(); });
  }
  // What is said at about the same time goes in one packet: an answer is a head, a part and an end, and the website counts packets. The computer waits a millisecond for more; the browser, whose clock may be slowed down while it is behind, does not.
  private async pump(): Promise<void> {
    this.going = true;
    try {
      while (this.queue.length && !this.why) {
        await (this.first ? null : new Promise((r) => { setTimeout(r, 1); })); let n = 0, size = 0; while (n < this.queue.length && (!n || size + this.queue[n]!.f.length <= LIMIT.part + 7)) size += this.queue[n++]!.f.length;
        const l = this.queue.splice(0, n); try { if (!this.why) await this.put(await this.sealed.send.seal(joined(...l.map((x) => x.f)))); } finally { for (const x of l) x.sent(); }
      }
    } catch (e) { this.end(`could not send: ${(e as Error).message}`); }
    this.going = false; if (this.why) for (const x of this.queue.splice(0)) x.sent();
  }
  tell(m: object): Promise<void> { return this.frame(TELL, 0, text.encode(JSON.stringify(m))); }
  ask(head: object): Stream { if (this.why) throw new Error(this.why); const s = new Stream(this, ++this.last); this.streams.set(s.id, s); s.say(head); return s; }
  tidy(s: Stream): void { if (s.closed) this.streams.delete(s.id); }
  got(p: Uint8Array): void {
    if (this.why) return;
    if ((this.waiting += p.length) > LIMIT.waiting) { this.end('too much at once'); return; }
    this.inn = this.inn.then(async () => { if (!this.why) this.all(await this.sealed.get.open(p)); this.waiting -= p.length; }).catch(() => this.end('a packet did not open'));
  }
  private json(b: Uint8Array): any { if (b.length > LIMIT.head) throw new Error('long'); const v = JSON.parse(words.decode(b)); if (!v || typeof v !== 'object') throw new Error('bad'); return v; }
  private all(p: Uint8Array): void {
    const v = new DataView(p.buffer, p.byteOffset, p.length); if (!p.length) throw new Error('short');
    for (let i = 0; i < p.length && !this.why;) { if (p.length < i + 7) throw new Error('short'); const n = v.getUint16(i + 5); if (p.length < i + 7 + n) throw new Error('short'); this.read(p[i]!, v.getUint32(i + 1), p.subarray(i + 7, i += 7 + n)); }
  }
  private read(kind: number, id: number, b: Uint8Array): void {
    if (kind === TELL) { this.ears.tell(this.json(b)); return; }
    let s = this.streams.get(id);
    if (kind === HEAD && !this.first) {
      if (id <= this.last || !this.ears.asked) throw new Error('bad'); this.last = id;
      const head = this.json(b); s = new Stream(this, id);
      if (this.streams.size >= LIMIT.streams) { s.stop('Too many at once'); return; }
      this.streams.set(id, s); this.ears.asked(s, head); return;
    }
    if (id > this.last || id === 0 || kind > MORE) throw new Error('bad');
    if (!s) return;   // it was stopped here while this was on its way
    if (kind === HEAD) s.onHead(this.json(b)); else if (kind === DATA) s.onData(b); else if (kind === END) s.onEnd(); else if (kind === STOP) s.cut(new TextDecoder().decode(b.subarray(0, 200))); else { if (b.length !== 4) throw new Error('bad'); s.onMore(new DataView(b.buffer, b.byteOffset).getUint32(0)); }
    this.tidy(s);
  }
  // Said once. Every call that is open hears that it was cut off.
  end(why: string): void { if (this.why) return; this.why = why || 'over'; for (const s of this.streams.values()) s.cut('The line was cut'); this.streams.clear(); this.ears.over(this.why); }
}
