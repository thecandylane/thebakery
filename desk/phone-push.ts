// Notifications on a phone: Web Push to its Home Screen app, through Apple. No package: the message is sealed here (RFC 8291, aes128gcm) and signed with a key of the desk's own (RFC 8292).
// What leaves this Mac is "needs" or "done" and a count, sealed so that only that phone reads it; the words stand in the phone's own page (client/phone-sw.ts). No name, no title, no word of a chat, not in the log either.
// Apple still sees that something was sent, when, and from which address. A phone that did not switch it on gets nothing.
// phone-push.json (0600, beside phones.json, shut to every fence) holds the key and where each phone is reached.
import { createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Use } from './at-mac.ts';
import type { Own } from './phone-door.ts';

const b64 = (b: Uint8Array | string) => Buffer.from(b).toString('base64url'), un = (s: unknown) => Buffer.from(typeof s === 'string' ? s : '', 'base64url');
const derive = (key: Buffer, salt: Buffer, info: Buffer | string, n: number) => Buffer.from(hkdfSync('sha256', key, salt, info, n));
export interface Sub { endpoint: string; p256dh: string; auth: string }

// RFC 8291, 3.4. own and salt are new for each message; only the check, which has the standard's own example, gives them.
export function seal(text: string, to: Sub, own?: Buffer, salt = randomBytes(16)): Buffer {
  const mine = createECDH('prime256v1'); if (own) mine.setPrivateKey(own); else mine.generateKeys();
  const theirs = un(to.p256dh), pub = mine.getPublicKey(), ikm = derive(mine.computeSecret(theirs), un(to.auth), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, pub]), 32);
  const c = createCipheriv('aes-128-gcm', derive(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), derive(ikm, salt, 'Content-Encoding: nonce\0', 12)), size = Buffer.alloc(5); size.writeUInt32BE(4096); size[4] = pub.length;
  return Buffer.concat([salt, size, pub, c.update(text), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
}
type Jwk = { kty?: string; crv?: string; x?: string; y?: string; d?: string };
export const publicOf = (k: Jwk): string => b64(Buffer.concat([Buffer.from([4]), un(k.x), un(k.y)]));
// Apple wants an address to write to. It gets nobody's: the owner's own does not leave.
export function signed(k: Jwk, endpoint: string, now: number): string {
  const body = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: 'mailto:bakery@example.com' }))}`;
  return `vapid t=${body}.${b64(sign('sha256', Buffer.from(body), { key: createPrivateKey({ key: k, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }))}, k=${publicOf(k)}`;
}
// Where a phone may be reached: Apple's push servers only, or a phone could make this Mac call any address.
export function subOf(v: any): Sub {
  let u: URL | null = null; try { u = new URL(v?.endpoint); } catch { /* no address */ }
  const s = { endpoint: String(v?.endpoint), p256dh: String(v?.keys?.p256dh), auth: String(v?.keys?.auth) };
  if (!u || u.protocol !== 'https:' || !u.hostname.endsWith('.push.apple.com') || u.port || u.username || u.password || s.endpoint.length > 1000) throw new Error('Not an iPhone');
  try { if (un(s.auth).length !== 16 || un(s.p256dh).length !== 65) throw new Error(); seal('', s); } catch { throw new Error('Not a key'); }
  return s;
}

type What = 'needs' | 'done';
interface Agent { id: string; machine?: string; working?: boolean; lead?: string; run?: string; asks: { id: string }[]; attention?: { reason: string; at: string } }
// use: what macOS says of this Mac (at-mac.ts). there, in the state: when a desk on another machine last said that the owner is at it; only the mini's back has it.
interface Opts { data: string; phones(): string[]; state(): Promise<{ agents: Agent[]; there?: number }>; use?(): Promise<Use | null>; now?(): number; fetch?: typeof fetch; log?(line: string): void }

const QUIET = 120000, HEARD = 150000;   // HEARD: a desk says it once a minute; one that fell asleep must not keep the phone silent

export function phonePush(o: Opts) {
  const now = o.now ?? Date.now, log = o.log ?? ((l) => console.error(l)), file = join(o.data, 'phone-push.json');
  let book: { key?: Jwk; subs: Record<string, Sub>; skips?: Record<string, string[]> } = { subs: {} };   // skips: by phone, the machines another door tells it of, so no question rings twice
  try { const b = JSON.parse(readFileSync(file, 'utf8')); if (b?.key?.d && b.subs && typeof b.subs === 'object') book = b; } catch { /* none yet, or not readable: the phones switch it on again */ }
  const save = () => { mkdirSync(o.data, { recursive: true, mode: 0o700 }); writeFileSync(file + '.new', JSON.stringify(book), { mode: 0o600 }); renameSync(file + '.new', file); };
  const key = (): Jwk => { if (!book.key) { book.key = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' }) as Jwk; save(); } return book.key; };
  const gone = (phone: string) => { if (book.skips?.[phone]) { delete book.skips[phone]; save(); } if (Object.hasOwn(book.subs, phone)) { delete book.subs[phone]; save(); } };

  const send = async (phone: string, to: Sub, what: What, count: number) => {
    try {
      const r = await (o.fetch ?? fetch)(to.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000), body: new Uint8Array(seal(JSON.stringify({ t: what, n: count }), to)),
        headers: { Authorization: signed(key(), to.endpoint, now()), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: what === 'needs' ? 'high' : 'normal', Topic: what } });
      if (r.status === 404 || r.status === 410) { if (book.subs[phone] === to) gone(phone); } else if (!r.ok) log(`phone push: Apple said ${r.status}`);
    } catch (e) { log(`phone push: ${(e as Error).name}`); }   // the name alone: a message may hold the address
  };

  let used = 0;
  // The owner is at this Mac: in any app, as macOS says, or at the desk's page. A locked screen is away, whatever the page said. When macOS does not answer, the page's word stands alone.
  const there = async (): Promise<boolean> => { const u = await o.use?.().catch(() => null); return !u?.locked && (now() - used < QUIET || (!!u && u.idle < QUIET)); };
  let told: Set<string> | null = null, looking = false;
  const own: Own = {
    get: async (phone) => ({ key: publicOf(key()), on: Object.hasOwn(book.subs, phone) }),
    post: async (phone, b) => { if (b.op === 'off') { delete book.subs[phone]; save(); } else if (b.op === 'skip') { if (!Array.isArray(b.machines) || b.machines.length > 50 || b.machines.some((m: unknown) => typeof m !== 'string' || m.length > 100)) throw new Error('unknown'); (book.skips ??= {})[phone] = b.machines; save(); } else if (b.op === 'on') { const s = subOf(b.sub); key(); book.subs[phone] = s; save(); } else throw new Error('unknown'); return { on: Object.hasOwn(book.subs, phone) }; },
  };
  return {
    own, gone, there,
    // A desk page says when the owner is at it (client/in-front.ts), and when they left it.
    front: (there: boolean) => { used = there ? now() : 0; },
    // One look at the chats: what waits or ended and was not told of yet. While the owner is at a Mac with a desk nothing is sent and nothing counts as told, so what still stands there two minutes after they left is.
    async tick(): Promise<void> {
      if (looking) return; for (const id of Object.keys(book.subs)) if (!o.phones().includes(id)) gone(id);   // an address never outlives its phone
      if (!Object.keys(book.subs).length) { told = null; return; }
      looking = true;
      try {
        const { agents, there: said } = await o.state(), needs = agents.flatMap((a) => a.asks.map((q) => ({ k: `${a.id} ${q.id}`, m: a.machine ?? '' }))), done = agents.filter((a) => (a.attention?.reason === 'finished' || a.attention?.reason === 'error') && !a.working && !a.lead && !a.run).map((a) => ({ k: `${a.id} ${a.attention!.at}`, m: a.machine ?? '' }));   // helpers and the chats of a workflow report to their lead
        if (!told) { told = new Set([...needs, ...done].map((x) => x.k)); return; }   // what was there at the first look is old
        const seen = new Set(told), to_ = (phone: string): [What | '', number] => {
          const skip = book.skips?.[phone] ?? [], mine = needs.filter((x) => !skip.includes(x.m)), fresh = (l: { k: string; m: string }[]) => l.some((x) => !skip.includes(x.m) && !seen.has(x.k));
          return [fresh(needs) ? 'needs' : fresh(done) ? 'done' : '', mine.length];
        };
        const age = now() - (said ?? 0); if (age >= 0 && age < HEARD) return;
        // macOS is asked only when a phone would ring now
        if (Object.keys(book.subs).some((p) => to_(p)[0]) ? await there() : now() - used < QUIET) return;
        if (told.size > 5000) told.clear();
        for (const x of [...needs, ...done]) told.add(x.k);
        await Promise.all(Object.entries(book.subs).map(async ([phone, to]) => { const [what, n] = to_(phone); if (what) await send(phone, to, what, n); }));
      } catch { /* Paseo is down: the next look tells it */ } finally { looking = false; }
    },
  };
}
