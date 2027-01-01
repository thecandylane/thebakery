// The browser's end of the line to a computer (desk/line.ts is the other). It makes the seal, shows the number the first time, keeps which key that computer has, and carries the page's calls.
// What stands between is told nothing but which computer, and is believed in nothing but 'here' and 'away'. The page around it says the words (where) and brings a socket and a place to keep the keys.
import { bindOf, dice, hex, numberOf, same } from './line-seal.ts';
import type { Self } from './line-seal.ts';
import { Inbox, LIMIT, Line, pacer, shake } from './line-wire.ts';

export interface Keep { me(): Promise<Self>; key(machine: string): Promise<Uint8Array | null>; put(machine: string, key: Uint8Array): Promise<void> }
export interface Sock { binaryType: string; readyState: number; bufferedAmount: number; send(d: string | Uint8Array<ArrayBuffer>): void; close(): void; onopen: any; onmessage: any; onclose: any; onerror: any }
// calling: on its way. cut: no way to the website. away: the computer is off or asleep. shut: it lets no new browser in now. busy: another browser asks. number: to be typed at the computer. sure: the computer took the number; the person says so too.
// in: the desk is there. no: the number was wrong or too late. other: another key than this computer had, either of its two. That is never passed over.
export type Where = 'calling' | 'cut' | 'away' | 'shut' | 'busy' | 'number' | 'sure' | 'in' | 'no' | 'other';
interface Opts { machine: string; name: string; keep: Keep; dial(): Sock; where(w: Where, more: { number?: string; name?: string }): void; wait?(ms: number): number; patience?: number }
const STAYS: Where[] = ['shut', 'busy', 'no', 'other'], BEAT = 30000;   // after these nothing goes on by itself: the person presses again
const un = (s: string): Uint8Array<ArrayBuffer> => new Uint8Array((s.match(/../g) ?? []).map((x) => parseInt(x, 16)));

export function farOf(o: Opts) {
  const wait = o.wait ?? ((ms) => ms), pace = pacer(); let sock: Sock | null = null, inbox = new Inbox(), line: Line | null = null, at: Where = 'calling', number = '', name = '', run = 0, tries = 0, done = false;
  let again: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setInterval> | undefined, heard = 0, yes: (() => void) | null = null; const waiting = new Set<() => void>();
  const is = (w: Where) => { at = w; o.where(w, { ...(number ? { number } : {}), ...(name ? { name } : {}) }); if (w === 'in') tries = 0; for (const f of [...waiting]) f(); };
  const put = async (b: Uint8Array): Promise<void> => { const s = sock; if (!s || s.readyState !== 1) throw new Error('no line'); await pace(b.length); while (s.bufferedAmount > 4e6 && s.readyState === 1) await new Promise((r) => { setTimeout(r, 20); }); if (s.readyState === 1) s.send(b as Uint8Array<ArrayBuffer>); };
  const reset = () => { run++; yes = null; number = ''; inbox.end(); inbox = new Inbox(); line?.end('over'); line = null; };
  const hang = () => { clearTimeout(again); clearInterval(beat); reset(); const s = sock; sock = null; if (s) { s.onopen = s.onmessage = s.onclose = s.onerror = null; try { s.close(); } catch { /* it never opened */ } } };
  const later = () => { clearTimeout(again); if (!done) again = setTimeout(start, wait(Math.min(60000, 1000 * 2 ** Math.min(tries++, 6)) * (0.5 + Math.random() / 2))); };

  async function hands(): Promise<void> {
    reset(); const mine = run, box = inbox, its = await o.keep.key(o.machine); if (mine !== run) return;
    let part: Uint8Array | null = null, bound = '', taken = false; is('calling');
    try {
      let other = false;
      const sealed = await shake(true, await o.keep.me(), o.machine, box, put, (them) => !(other = !!its && !same(its, them))).catch((e) => { if (other) throw new Error('other'); throw e; }); if (mine !== run) return;
      const l = line = new Line(true, sealed, put, {
        over: (why) => { if (mine !== run || why === 'over') return; hang(); is('calling'); later(); },   // a packet that did not open, or no way out: all anew, with new keys
        tell: (m) => {
          if (mine !== run || taken) return;
          if (m.t === 'in') {
            taken = true; name = typeof m.name === 'string' ? m.name.slice(0, 60) : '';
            if (its) { is('in'); return; }
            if (!number) throw new Error('out of its turn');   // it says yes to a browser that was shown no number: that is not how a computer is known
            yes = () => { void o.keep.put(o.machine, sealed.them).then(() => { if (mine === run) is('in'); }); }; is('sure'); return;
          }
          if (m.t === 'no') { const w: Where = m.why === 'shut' ? 'shut' : m.why === 'busy' ? 'busy' : 'no'; hang(); is(w); return; }
          if (m.t === 'bind' && !part && /^[0-9a-f]{128}$/.test(m.v)) { bound = m.v; part = dice(); void l.tell({ t: 'mine', v: hex(part) }); return; }
          if (m.t === 'show' && part && bound && !number && /^[0-9a-f]{64}$/.test(m.v)) {
            const own = part, v = un(m.v); void (async () => {
              if (hex(await bindOf(sealed.hash, v)) !== bound) { hang(); is('no'); return; }   // it had bound itself to something else
              const n = await numberOf(sealed.hash, own, v); if (mine === run) { number = n; is('number'); }
            })(); return;
          }
          throw new Error('out of its turn');
        },
      });
      box.give((p) => l.got(p)); void l.tell({ t: 'hi', known: !!its, name: o.name });
    } catch (e) { if (mine !== run) return; hang(); if ((e as Error).message === 'other') is('other'); else { is('calling'); later(); } }
  }
  function start(): void {
    hang(); if (done) return; if (!['in', 'calling'].includes(at)) is('calling');
    const s = sock = o.dial(); s.binaryType = 'arraybuffer'; heard = Date.now();
    s.onmessage = (e: { data: unknown }) => {
      heard = Date.now(); if (typeof e.data !== 'string') { inbox.put(new Uint8Array(e.data as ArrayBuffer)); return; }
      if (e.data === 'here') void hands(); else if (e.data === 'away') { reset(); is('away'); } else if (e.data === 'gone' && !STAYS.includes(at)) { hang(); is('calling'); later(); }
    };
    s.onopen = () => { if (sock === s) s.send('ping'); };   // a host may tell the end of a line only to one that has spoken
    s.onclose = s.onerror = () => { if (sock !== s) return; const seen = at === 'in'; hang(); is(seen ? 'calling' : 'cut'); later(); };
    beat = setInterval(() => { if (Date.now() - heard > 2.5 * BEAT) { hang(); is('calling'); later(); } else if (s.readyState === 1) s.send('ping'); }, BEAT);
  }
  // The line, once it is there. A page that asks while it is made anew waits a little; one that asks while the computer is away hears it at once.
  const ready = (signal?: AbortSignal | null) => new Promise<Line>((ok, no) => {
    const end = (e?: unknown) => { waiting.delete(look); clearTimeout(late); signal?.removeEventListener('abort', cut); if (e) no(e); else ok(line!); };
    const look = () => { if (at === 'in' && line && !line.dead) end(); else if (at !== 'calling' && at !== 'in') end(new TypeError('No connection')); }, cut = () => end(signal!.reason);
    const late = setTimeout(() => end(new TypeError('No connection')), o.patience ?? 12000); waiting.add(look); if (signal?.aborted) cut(); else { signal?.addEventListener('abort', cut); look(); }
  });
  // far: how much of the body the computer has, for a file that goes up.
  async function ask(path: string, init: RequestInit = {}, far?: (sent: number) => void): Promise<Response> {
    const l = await ready(init.signal), method = (init.method ?? 'GET').toUpperCase(), h: Record<string, string> = {}; new Headers(init.headers).forEach((v, k) => { h[k] = v; });
    const b = init.body, body = b == null ? null : typeof b === 'string' ? new Blob([b]) : b instanceof Blob ? b : new Blob([b as BlobPart]); if (body) h['content-length'] = String(body.size);
    const s = l.ask({ m: method, p: path, h }), cut = () => s.stop('cut'); init.signal?.addEventListener('abort', cut); if (init.signal?.aborted) { cut(); throw init.signal.reason; }
    void (async () => {
      let sent = 0; if (body) for (let i = 0; i < body.size; i += LIMIT.part) { const p = new Uint8Array(await body.slice(i, i + LIMIT.part).arrayBuffer()); await s.write(p); far?.(sent += p.length); }
      s.end();
    })().catch(() => { /* the answer, or the lack of one, says it */ });
    let head: any; try { head = await s.head; } catch (e) { throw init.signal?.aborted ? init.signal.reason : new TypeError((e as Error).message); }
    if (!head || !Number.isInteger(head.s) || head.s < 200 || head.s > 599) { s.stop(); throw new TypeError('No answer'); }
    const heads = new Headers(head.h), none = [204, 304].includes(head.s); let stream: ReadableStream<Uint8Array> = s.body();
    if (heads.get('content-encoding') === 'gzip') { heads.delete('content-encoding'); heads.delete('content-length'); if (!none) stream = stream.pipeThrough(new DecompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>); }
    if (none) void s.take().catch(() => { /* nothing comes */ });
    return new Response(none ? null : stream as BodyInit, { status: head.s, headers: heads });
  }
  return {
    ask, start: () => { tries = 0; start(); }, get at() { return at; },
    sure: (is_: boolean) => { const f = yes; yes = null; if (is_) f?.(); else { hang(); is('no'); } },   // no: the computer did not say so, and then somebody else did
    stop: () => { done = true; hang(); },
  };
}
