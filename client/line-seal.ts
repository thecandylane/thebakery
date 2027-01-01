// The seal between a browser and a computer that reach each other over somebody else's server. That server passes the packets on; it can hold them back, and nothing else.
// It is the Noise Protocol Framework (noiseprotocol.org, revision 34), pattern XX, with its extension for hybrid forward secrecy (github.com/noiseprotocol/noise_hfs_spec, revision 1, a draft), as Noise_XXhfs_25519+MLKEM1024_AESGCM_SHA512:
//   XXhfs:  -> e, e1    <- e, ee, ekem1, s, es    -> s, se
// Both ends add a key of X25519 (e), and the browser one of ML-KEM-1024 (e1), for this line alone: a key that is stolen later opens nothing that was sent before, and who wants to read it must break both. Hash and cipher are as strong as those.
// Who the two ends are, both prove twice: by the X25519 key of their own (s), which is Noise's, and by one of ML-DSA-87. That one's public half goes along inside the handshake, and with it each end signs the hash of all that was said, in its role (shake).
// Noise has no such step; the shape, a signature on the whole of the handshake, is that of TLS 1.3 (RFC 8446, 4.4.3). Nothing is weaker where an end cannot do it: then there is no line.
// Each packet has the next number as its nonce, and the number is not sent: one that is changed, repeated, left out or out of its turn does not open, and then the line is over (line-wire.ts).
// Whose keys they are, neither says. That is the number a person compares (numberOf), and after that the book on both sides, which holds both keys as one.
import { KEM, SIGN, checkAs, kemPair, kemTo, newSigner, signAs } from './pq.ts';
import type { KemPair, Signer } from './pq.ts';

const NAME = 'Noise_XXhfs_25519+MLKEM1024_AESGCM_SHA512', HASH = 64, MOST = 65535, TAG = 16, LAST = 2 ** 32;   // LAST: far below where AES-GCM would want another key
const subtle = globalThis.crypto.subtle, NONE = new Uint8Array(), text = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;
export const joined = (...l: Uint8Array[]): Bytes => { const out = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of l) { out.set(x, at); at += x.length; } return out; };
export const hex = (b: Uint8Array): string => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export const same = (a: Uint8Array, b: Uint8Array): boolean => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a[i]! ^ (b[i] ?? 0); return d === 0; };
const sha = async (b: Uint8Array): Promise<Bytes> => new Uint8Array(await subtle.digest('SHA-512', b as Bytes));

export interface Pair { privateKey: CryptoKey; open: Bytes }   // open: the public half, 32 bytes
// kept: whether the private half may be written out. In a browser it may not: the browser keeps the key itself, and no script reads it.
export async function newPair(kept = false): Promise<Pair> {
  const k = await subtle.generateKey({ name: 'X25519' }, kept, ['deriveBits']) as CryptoKeyPair;
  return { privateKey: k.privateKey, open: new Uint8Array(await subtle.exportKey('raw', k.publicKey)) };
}
// Who an end is: both keys, and never one without the other.
export interface Self { dh: Pair; sign: Signer }
export const WHO = 32 + SIGN.open;   // the public halves, one after the other: this is what is kept of the other end, and compared
export const newSelf = async (kept = false): Promise<Self> => ({ dh: await newPair(kept), sign: await newSigner(kept) });
export const openOf = (me: Self): Bytes => joined(me.dh.open, me.sign.open);
async function dh(mine: CryptoKey, theirs: Uint8Array): Promise<Bytes> {
  const their = await subtle.importKey('raw', theirs as Bytes, { name: 'X25519' }, false, []), out = new Uint8Array(await subtle.deriveBits({ name: 'X25519', public: their }, mine, 256));
  if (out.every((x) => !x)) throw new Error('bad key');   // a key that makes every secret the same
  return out;
}
async function two(ck: Bytes, more: Uint8Array): Promise<[Bytes, Bytes]> {
  const mac = async (key: Bytes, b: Uint8Array) => new Uint8Array(await subtle.sign('HMAC', await subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']), b as Bytes));
  const t = await mac(ck, more), a = await mac(t, new Uint8Array([1])); return [a, await mac(t, joined(a, new Uint8Array([2])))];
}
// One direction. The number goes up at the call, not when the work is done, so two calls at once never share one. Who calls keeps the packets in that order.
export class Way {
  private n = 0; private key: CryptoKey;
  constructor(key: CryptoKey) { this.key = key; }
  static async from(raw: Bytes): Promise<Way> {   // the first 32 bytes, as Noise says for a hash of 64
    return new Way(await subtle.importKey('raw', raw.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']));
  }
  private next(ad: Uint8Array) { if (this.n >= LAST) throw new Error('used up'); const iv = new Uint8Array(12); new DataView(iv.buffer).setBigUint64(4, BigInt(this.n++)); return { name: 'AES-GCM', iv, additionalData: ad as Bytes, tagLength: 128 }; }
  async seal(b: Uint8Array, ad: Uint8Array = NONE): Promise<Bytes> { if (b.length > MOST - TAG) throw new Error('too long'); return new Uint8Array(await subtle.encrypt(this.next(ad), this.key, b as Bytes)); }
  async open(b: Uint8Array, ad: Uint8Array = NONE): Promise<Bytes> { if (b.length > MOST || b.length < TAG) throw new Error('bad size'); return new Uint8Array(await subtle.decrypt(this.next(ad), this.key, b as Bytes)); }
}
export interface Sealed { send: Way; get: Way; them: Bytes; hash: Bytes }   // them: the other end's X25519 key out of Hands, both its keys out of shake. hash: of all that was said while the line was made; the same on both ends, or they do not talk to each other

export class Hands {
  private h!: Bytes; private ck!: Bytes; private way: Way | null = null; private step = 0; private re!: Bytes; private e!: Pair; private e1!: KemPair; private re1!: Bytes;
  readonly first: boolean; private me: Pair; them: Bytes | null = null;
  private constructor(first: boolean, me: Pair) { this.first = first; this.me = me; }
  static async start(first: boolean, me: Pair, before: Uint8Array): Promise<Hands> {
    const x = new Hands(first, me), n = text.encode(NAME); x.h = joined(n, new Uint8Array(HASH - n.length)); x.ck = x.h; await x.mixHash(before); return x;   // the name is 41 bytes: under 64 it is filled up and not hashed
  }
  private async mixHash(b: Uint8Array) { this.h = await sha(joined(this.h, b)); }
  private async mixKey(b: Uint8Array) { const [ck, k] = await two(this.ck, b); this.ck = ck; this.way = await Way.from(k); }
  private async put(b: Uint8Array): Promise<Bytes> { const out = this.way ? await this.way.seal(b, this.h) : joined(b); await this.mixHash(out); return out; }
  private async take(b: Uint8Array): Promise<Bytes> { const out = this.way ? await this.way.open(b, this.h) : joined(b); await this.mixHash(b); return out; }
  get done(): boolean { return this.step === 3; }
  private turn(writes: boolean): number { if (this.step > 2 || (this.step % 2 === 0) !== (writes === this.first)) throw new Error('not its turn'); return this.step++; }
  async write(more: Uint8Array = NONE): Promise<Bytes> {
    const at = this.turn(true), out: Bytes[] = [];
    if (at < 2) { this.e = await newPair(); out.push(this.e.open); await this.mixHash(this.e.open); }
    if (at === 0) { this.e1 = await kemPair(); out.push(await this.put(this.e1.open)); }
    if (at === 1) { await this.mixKey(await dh(this.e.privateKey, this.re)); const k = await kemTo(this.re1); out.push(await this.put(k.sealed)); await this.mixKey(k.secret); out.push(await this.put(this.me.open)); await this.mixKey(await dh(this.me.privateKey, this.re)); }
    if (at === 2) { out.push(await this.put(this.me.open)); await this.mixKey(await dh(this.me.privateKey, this.re)); }
    out.push(await this.put(more)); return joined(...out);
  }
  async read(b: Uint8Array): Promise<Bytes> {
    const at = this.turn(false); let i = 0; const next = (n: number) => { if (b.length < i + n) throw new Error('bad size'); return b.slice(i, i += n) as Bytes; };
    if (b.length > MOST) throw new Error('bad size');
    if (at < 2) { this.re = next(32); await this.mixHash(this.re); }
    if (at === 0) this.re1 = await this.take(next(KEM.open));
    if (at === 1) { await this.mixKey(await dh(this.e.privateKey, this.re)); await this.mixKey(await this.e1.from(await this.take(next(KEM.sealed + TAG)))); this.them = await this.take(next(32 + TAG)); await this.mixKey(await dh(this.e.privateKey, this.them)); }
    if (at === 2) { this.them = await this.take(next(32 + TAG)); await this.mixKey(await dh(this.e.privateKey, this.them)); }
    return this.take(b.slice(i));
  }
  async end(): Promise<Sealed> {
    if (!this.done || !this.them) throw new Error('not done');
    const [a, b] = await two(this.ck, NONE), one = await Way.from(a), other = await Way.from(b);
    return { send: this.first ? one : other, get: this.first ? other : one, them: this.them, hash: this.h };
  }
}

// ---- the whole of it: three messages, and then from each end its signature, the first thing that goes under the new keys. Before both are right nothing is told, shown or believed.
// Each has one size. So an end that leaves out the new parts, or adds something, is refused at its first message, and there is no other handshake to fall back to.
const ROLE = ['bakery line 2 browser', 'bakery line 2 computer'] as const;
export const SIZES = [32 + KEM.open, 32 + KEM.sealed + TAG + 32 + TAG + SIGN.open + TAG, 32 + TAG + SIGN.open + TAG, SIGN.sig + TAG] as const;   // the last is said by both
// right: whether those are the keys one end expects. The browser asks before it says who it is itself.
export async function shake(first: boolean, me: Self, before: Uint8Array, next: () => Promise<Uint8Array>, put: (b: Bytes) => void | Promise<void>, right: (them: Bytes) => boolean = () => true): Promise<Sealed> {
  const h = await Hands.start(first, me.dh, before), get = async (n: number) => { const p = await next(); if (p.length !== SIZES[n]) throw new Error('bad size'); return p; };
  let them: Bytes; const know = (sign: Bytes) => { them = joined(h.them!, sign); if (!right(them)) throw new Error('another key'); };
  if (first) { await put(await h.write()); know(await h.read(await get(1))); await put(await h.write(me.sign.open)); } else { await h.read(await get(0)); await put(await h.write(me.sign.open)); know(await h.read(await get(2))); }
  const s = await h.end(), mine = first ? 0 : 1, say = async () => put(await s.send.seal(await signAs(me.sign, ROLE[mine], s.hash)));
  if (first) await say();   // the computer says its own only to one that has proven itself
  if (!await checkAs(them!.slice(32), ROLE[1 - mine]!, s.hash, await s.get.open(await get(3)))) throw new Error('not its signature');
  if (!first) await say(); return { ...s, them: them! };
}

// ---- the number a person compares, once for each browser. The shape is Bluetooth's Secure Simple Pairing, numeric comparison: the computer binds itself to its random part (bindOf) before it has seen the browser's, and shows it after.
// Somebody in the middle has two lines with two hashes, and must fix their part of each before the rest is known: the numbers are the same by luck alone, one in a million for a try.
const NUMBER = 'bakery line number 2', BIND = 'bakery line bind 2';
export const dice = (): Bytes => crypto.getRandomValues(new Uint8Array(32));
export const bindOf = (hash: Uint8Array, computer: Uint8Array): Promise<Bytes> => sha(joined(text.encode(BIND), hash, computer));
export async function numberOf(hash: Uint8Array, browser: Uint8Array, computer: Uint8Array): Promise<string> {
  if (hash.length !== HASH || browser.length !== 32 || computer.length !== 32) throw new Error('bad size');
  return String(new DataView((await sha(joined(text.encode(NUMBER), hash, browser, computer))).buffer).getBigUint64(0) % 1000000n).padStart(6, '0');
}
