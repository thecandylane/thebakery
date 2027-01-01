// node --test client/line-seal.check.ts: the handshake against a second one written here on node:crypto, which itself is held to the published vectors of two other programs (cacophony, public domain; snow, Apache-2.0 or MIT), and what somebody in the middle may try.
// We found no published vectors of Noise_XXhfs_25519+MLKEM1024_AESGCM_SHA512: that one is checked by the two understanding each other in both directions.
import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, decapsulate, diffieHellman, encapsulate, generateKeyPairSync, sign, verify } from 'node:crypto';
import type { KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Hands, SIZES, WHO, bindOf, dice, hex, newSelf, numberOf, openOf, same, shake } from './line-seal.ts';
import type { Sealed, Self } from './line-seal.ts';
import { newSigner } from './pq.ts';

const un = (s: string) => new Uint8Array(Buffer.from(s, 'hex')), say = (s: string) => new TextEncoder().encode(s), words = (b: Uint8Array) => new TextDecoder().decode(b), cat = (...l: Uint8Array[]) => new Uint8Array(Buffer.concat(l)), jwk = (k: KeyObject) => k.export({ format: 'jwk' }) as Record<string, string>, P = say('p');

// ---- the second handshake. hfs: with the two tokens of the extension; without them it is plain XX, for the vectors. twist: what it does wrong on purpose.
interface Two { s: KeyObject; e?: KeyObject; dsa?: { open: Uint8Array; key: KeyObject } }
type Twist = 'kem' | 'dh' | '';
const x = (secret?: string): KeyObject => (secret ? createPrivateKey({ key: Buffer.from(`302e020100300506032b656e04220420${secret}`, 'hex'), format: 'der', type: 'pkcs8' }) : generateKeyPairSync('x25519').privateKey), openX = (k: KeyObject) => new Uint8Array(Buffer.from(jwk(k).x!, 'base64url'));
const akp = (alg: string, open: Uint8Array): KeyObject => createPublicKey({ key: { kty: 'AKP', alg, pub: Buffer.from(open).toString('base64url') }, format: 'jwk' } as never), pubOf = (k: KeyObject) => new Uint8Array(Buffer.from(jwk(k).pub!, 'base64url'));
const iv = (n: number) => { const b = Buffer.alloc(12); b.writeUInt32BE(n, 8); return b; };
function box(k: Uint8Array, n: number, b: Uint8Array, ad: Uint8Array = new Uint8Array()) { const c = createCipheriv('aes-256-gcm', k, iv(n)); c.setAAD(ad); return cat(c.update(b), c.final(), c.getAuthTag()); }
function unbox(k: Uint8Array, n: number, b: Uint8Array, ad: Uint8Array = new Uint8Array()) { const c = createDecipheriv('aes-256-gcm', k, iv(n)); c.setAAD(ad); c.setAuthTag(b.slice(-16)); return cat(c.update(b.slice(0, -16)), c.final()); }
class Ref {
  h: Uint8Array; ck: Uint8Array; k: Uint8Array | null = null; n = 0; e!: KeyObject; re!: Uint8Array; rs!: Uint8Array; e1!: KeyObject; re1!: Uint8Array; at = 0; first: boolean; me: Two; hfs: boolean; twist: Twist;
  constructor(first: boolean, me: Two, before: Uint8Array, hfs = true, twist: Twist = '') { this.first = first; this.me = me; this.hfs = hfs; this.twist = twist; this.h = new Uint8Array(64); this.h.set(say(hfs ? 'Noise_XXhfs_25519+MLKEM1024_AESGCM_SHA512' : 'Noise_XX_25519_AESGCM_SHA512')); this.ck = this.h; this.mix(before); }
  mix(b: Uint8Array) { this.h = new Uint8Array(createHash('sha512').update(this.h).update(b).digest()); }
  kdf(b: Uint8Array): [Uint8Array, Uint8Array] { const m = (k: Uint8Array, ...l: Uint8Array[]) => new Uint8Array(createHmac('sha512', k).update(cat(...l)).digest()), t = m(this.ck, b), a = m(t, new Uint8Array([1])); return [a, m(t, a, new Uint8Array([2]))]; }
  key(b: Uint8Array) { const [ck, k] = this.kdf(b); this.ck = ck; this.k = k.slice(0, 32); this.n = 0; }
  dh(mine: KeyObject, theirs: Uint8Array) { this.key(diffieHellman({ privateKey: mine, publicKey: createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: Buffer.from(theirs).toString('base64url') }, format: 'jwk' }) })); }
  ee() { if (this.twist === 'dh') this.key(crypto.getRandomValues(new Uint8Array(32))); else this.dh(this.e, this.re); }
  kem(b: Uint8Array) { this.key(this.twist === 'kem' ? crypto.getRandomValues(new Uint8Array(32)) : b); }
  put(b: Uint8Array): Uint8Array { const c = this.k ? box(this.k, this.n++, b, this.h) : b; this.mix(c); return c; }
  take(c: Uint8Array): Uint8Array { const b = this.k ? unbox(this.k, this.n++, c, this.h) : c; this.mix(c); return b; }
  write(more: Uint8Array = new Uint8Array()): Uint8Array {
    const at = this.at++, out: Uint8Array[] = [];
    if (at < 2) { this.e = this.me.e ?? x(); out.push(openX(this.e)); this.mix(openX(this.e)); }
    if (at === 0 && this.hfs) { const k = generateKeyPairSync('ml-kem-1024'); this.e1 = k.privateKey; out.push(this.put(pubOf(k.publicKey))); }
    if (at === 1) { this.ee(); if (this.hfs) { const r = encapsulate(akp('ML-KEM-1024', this.re1)) as unknown as { ciphertext: Uint8Array; sharedKey: Uint8Array }; out.push(this.put(r.ciphertext)); this.kem(r.sharedKey); } }
    if (at > 0) { out.push(this.put(openX(this.me.s))); this.dh(this.me.s, this.re); } out.push(this.put(more)); return cat(...out);
  }
  read(b: Uint8Array): Uint8Array {
    const at = this.at++; let i = 0; const next = (n: number) => b.slice(i, i += n);
    if (at < 2) { this.re = next(32); this.mix(this.re); } if (at === 0 && this.hfs) this.re1 = this.take(next(1568));
    if (at === 1) { this.ee(); if (this.hfs) this.kem(new Uint8Array(decapsulate(this.e1, this.take(next(1584))))); }
    if (at > 0) { this.rs = this.take(next(48)); this.dh(this.e, this.rs); } return this.take(b.slice(i));
  }
  end() { const [a, b] = this.kdf(new Uint8Array()).map((k) => k.slice(0, 32)) as [Uint8Array, Uint8Array]; return this.first ? { out: a, inn: b } : { out: b, inn: a }; }
}
const ROLES = ['bakery line 2 browser', 'bakery line 2 computer'];
const dsa = () => { const k = generateKeyPairSync('ml-dsa-87'); return { key: k.privateKey, open: pubOf(k.publicKey) }; }, proof = (key: KeyObject, h: Uint8Array, role: string) => new Uint8Array(sign(null, h, { key, context: say(role) } as never));

// ---- two ends and the way between them. turn: what the server does with a packet, by its number in the whole.
type Put = (b: Uint8Array) => void | Promise<void>; type End<T> = (next: () => Promise<Uint8Array>, put: Put) => Promise<T>;
function pipe() { const l: Uint8Array[] = []; let wake: (() => void) | null = null, dead = false; return { put: (p: Uint8Array) => { l.push(p); wake?.(); }, end: () => { dead = true; wake?.(); }, next: async () => { while (!l.length) { if (dead) throw new Error('over'); await new Promise<void>((r) => { wake = r; }); } return l.shift()!; } }; }
async function meet<A, B>(a: End<A>, b: End<B>, turn: (p: Uint8Array, n: number) => Uint8Array[] = (p) => [p]): Promise<[PromiseSettledResult<A>, PromiseSettledResult<B>, Uint8Array[]]> {
  const seen: Uint8Array[] = [], up = pipe(), down = pipe(), by = (to: typeof up): Put => (p) => { seen.push(p); for (const q of turn(p, seen.length - 1)) to.put(q); };
  return [...await Promise.allSettled([a(down.next, by(up)).finally(up.end), b(up.next, by(down)).finally(down.end)]), seen];
}
const real = (first: boolean, me: Self, before = P, right?: (them: Uint8Array) => boolean): End<Sealed> => (next, put) => shake(first, me, before, next, put, right);
const why = (r: PromiseSettledResult<unknown>) => String((r as PromiseRejectedResult).reason);
// A peer on the second handshake. lie: what it does wrong, what it says instead of its signature, or of its key.
interface Lie { twist?: Twist; proof?: (key: KeyObject, h: Uint8Array) => Uint8Array; open?: Uint8Array }
const other = (first: boolean, me: Two, lie: Lie = {}): End<{ out: Uint8Array; inn: Uint8Array; h: Uint8Array; them: Uint8Array; good: boolean }> => async (next, put) => {
  const r = new Ref(first, me, P, true, lie.twist), open = lie.open ?? me.dsa!.open, mine = first ? 0 : 1; let their: Uint8Array;
  if (first) { await put(r.write()); their = r.read(await next()); await put(r.write(open)); } else { r.read(await next()); await put(r.write(open)); their = r.read(await next()); }
  const k = r.end(), tell = () => put(box(k.out, 0, (lie.proof ?? ((key, h) => proof(key, h, ROLES[mine]!)))(me.dsa!.key, r.h))); if (first) await tell();
  const good = verify(null, r.h, { key: akp('ML-DSA-87', their), context: say(ROLES[1 - mine]!) } as never, unbox(k.inn, 0, await next()));
  if (!first) await tell(); return { ...k, h: r.h, them: cat(r.rs, their), good };
};
const both = async (a: Self, b: Self): Promise<[Sealed, Sealed]> => { const [i, r] = await meet(real(true, a), real(false, b)); assert.ok(i.status === 'fulfilled' && r.status === 'fulfilled'); return [i.value, r.value]; };
const no = (p: Promise<unknown>) => assert.rejects(p);

for (const [name, v] of Object.entries(JSON.parse(readFileSync(new URL('./line-seal.vectors.json', import.meta.url), 'utf8')) as Record<string, any>)) test(`the second handshake, without the extension, is the published one of ${name}, byte by byte, from both ends`, () => {
  assert.equal(v.protocol_name, 'Noise_XX_25519_AESGCM_SHA512'); const i = new Ref(true, { s: x(v.init_static), e: x(v.init_ephemeral) }, un(v.init_prologue), false), r = new Ref(false, { s: x(v.resp_static), e: x(v.resp_ephemeral) }, un(v.resp_prologue), false);
  const m = v.messages as { payload: string; ciphertext: string }[]; assert.ok(m.length > 4);
  for (const [n, [from, to]] of [[i, r], [r, i], [i, r]].entries()) { const c = from!.write(un(m[n]!.payload)); assert.equal(hex(c), m[n]!.ciphertext, `message ${n}`); assert.equal(hex(to!.read(c)), m[n]!.payload); }
  const a = i.end(), b = r.end(), ns = [0, 0]; assert.equal(hex(i.h), hex(r.h)); if (v.handshake_hash) assert.equal(hex(i.h), v.handshake_hash);
  for (let n = 3; n < m.length; n++) { const s = n % 2 ? 1 : 0, k = ns[s]!++, c = box([a, b][s]!.out, k, un(m[n]!.payload)); assert.equal(hex(c), m[n]!.ciphertext, `message ${n}`); assert.equal(hex(unbox([b, a][s]!.inn, k, c)), m[n]!.payload); }
});

test('ours and the second one understand each other in both directions, with the same hash, keys and sizes', async () => {
  for (const first of [true, false]) {
    const me = await newSelf(), it: Two = { s: x(), dsa: dsa() }, r = first ? await meet(real(true, me), other(false, it)) : await meet(other(true, it), real(false, me)), [p, q] = first ? [r[0], r[1]] : [r[1], r[0]], seen = r[2];
    assert.ok(p.status === 'fulfilled' && q.status === 'fulfilled', why(p) + why(q)); const a = p.value as Sealed, b = q.value as { out: Uint8Array; inn: Uint8Array; h: Uint8Array; them: Uint8Array; good: boolean };
    assert.equal(hex(a.hash), hex(b.h)); assert.ok(b.good); assert.equal(hex(a.them), hex(cat(openX(it.s), it.dsa!.open))); assert.equal(hex(b.them), hex(openOf(me))); assert.equal(a.them.length, WHO);
    assert.equal(words(unbox(b.inn, 1, await a.send.seal(say('there')))), 'there'); assert.equal(words(await a.get.open(box(b.out, 1, say('back')))), 'back');
    assert.deepEqual(seen.map((s) => s.length), [1600, 4272, 2656, 4643, 4643]); assert.deepEqual([...SIZES], [1600, 4272, 2656, 4643]);
  }
});

test('each of the two secrets is needed: where only the one of ML-KEM differs, or only the one of X25519, nothing opens', async () => {
  for (const twist of ['kem', 'dh'] as const) for (const first of [true, false]) {
    const me = real(first, await newSelf()), it = other(!first, { s: x(), dsa: dsa() }, { twist }), [a, b] = first ? await meet(me, it) : await meet(it, me); assert.equal(a.status, 'rejected', `${twist} ${first}`); assert.equal(b.status, 'rejected');
  }
});

test('the proof by ML-DSA: a wrong, missing or swapped key or signature, one in the other role and one of another line are refused, by both ends', async () => {
  const good: Two = { s: x(), dsa: dsa() }, evil = dsa(), me = await newSelf(), old = dice();
  for (const first of [true, false]) {
    const role = ROLES[first ? 1 : 0]!, run = async (lie: Lie) => (first ? (await meet(real(true, me), other(false, good, lie)))[0] : (await meet(other(true, good, lie), real(false, me)))[1]); let stolen = new Uint8Array();
    assert.equal((await run({ proof: (k, h) => (stolen = proof(k, h, role)) })).status, 'fulfilled');
    const signed = /not its signature/, lies: Record<string, [Lie, RegExp]> = {
      'signed with another key': [{ proof: (_, h) => proof(evil.key, h, role) }, signed], "another's public half": [{ open: evil.open }, signed], 'the role of the other end': [{ proof: (k, h) => proof(k, h, ROLES[first ? 0 : 1]!) }, signed], 'no role': [{ proof: (k, h) => new Uint8Array(sign(null, h, k)) }, signed],
      'another hash': [{ proof: (k) => proof(k, cat(old, old), role) }, signed], 'of another line': [{ proof: () => stolen }, signed], 'one bit changed': [{ proof: (k, h) => { const p = proof(k, h, role); p[99]! ^= 1; return p; } }, signed], 'nothing but noughts': [{ proof: () => new Uint8Array(4627) }, signed],
      empty: [{ proof: () => new Uint8Array() }, /bad size/], 'a key cut short': [{ open: evil.open.slice(1) }, /bad size/], 'no key': [{ open: new Uint8Array() }, /bad size/],
    };
    for (const [what, [lie, says]] of Object.entries(lies)) { const r = await run(lie); assert.equal(r.status, 'rejected', `${what} ${first}`); assert.match(why(r), says, `${what} ${first}`); }
  }
});

test('the browser sees both keys before it says who it is, and either of the two being another is another computer', async () => {
  const me = await newSelf(), mac = await newSelf(), pin = openOf(mac), is = (b: Uint8Array) => same(b, pin); assert.equal((await meet(real(true, me, P, is), real(false, mac)))[0].status, 'fulfilled');
  for (const fake of [{ dh: (await newSelf()).dh, sign: mac.sign }, { dh: mac.dh, sign: await newSigner() }]) { const [a, , seen] = await meet(real(true, me, P, is), real(false, fake)); assert.match(why(a), /another key/); assert.equal(seen.length, 2, 'it has said nothing of itself'); }
});

test('an end that has only the handshake of before is refused at its first word', async () => {
  const me = await newSelf(), plain = new Ref(true, { s: x() }, P, false), [, r, seen] = await meet(async (_, put) => { await put(plain.write()); }, real(false, me)); assert.match(why(r), /bad size/); assert.equal(seen.length, 1, 'and hears nothing');
  const [b] = await meet(real(true, me), async (next, put) => { const q = new Ref(false, { s: x() }, P, false); q.read((await next()).slice(0, 32)); await put(q.write()); }); assert.match(why(b), /bad size/);
});

test('each message of the handshake, changed anywhere, cut, longer, repeated, or of another line: refused', async () => {
  const a = await newSelf(), b = await newSelf(), [, , was] = await meet(real(true, a), real(false, b)); assert.equal(was.length, 5);
  const bit = (p: Uint8Array, at: number) => p.map((c, i) => (i === at ? c ^ 1 : c));
  const tricks: Record<string, (p: Uint8Array, n: number) => Uint8Array[]> = { 'first byte': (p) => [bit(p, 0)], middle: (p) => [bit(p, p.length >> 1)], 'last byte': (p) => [bit(p, p.length - 1)], shorter: (p) => [p.slice(0, -1)], longer: (p) => [cat(p, new Uint8Array(1))], huge: () => [new Uint8Array(65536)], empty: () => [new Uint8Array()], 'the one of another line': (_, n) => [was[n]!] };
  for (let n = 0; n < 5; n++) for (const [what, t] of Object.entries(tricks)) { const [i, r] = await meet(real(true, a), real(false, b), (p, k) => (k === n ? t(p, n) : [p])); assert.ok(i.status === 'rejected' || r.status === 'rejected', `message ${n}, ${what}`); assert.equal(i.status, 'rejected', `message ${n}, ${what}: the browser too`); }
  for (const n of [0, 1, 2]) { const [i] = await meet(real(true, a), real(false, b), (p, k) => (k === n ? [p, p] : [p])); assert.equal(i.status, 'rejected', `message ${n} twice`); }
  const [i, r] = await meet(real(true, a, say('one computer')), real(false, b, say('another'))); assert.equal(i.status, 'rejected'); assert.equal(r.status, 'rejected');
  const one = await Hands.start(true, a.dh, P), m = await one.write(); for (const e of [new Uint8Array(32), un(`01${'00'.repeat(31)}`)]) { const t = await Hands.start(false, b.dh, P); await no((async () => { await t.read(cat(e, m.slice(32))); await t.write(); })()); }   // a point of small order
  await no(one.write()); await no(one.end()); await no((await Hands.start(false, b.dh, P)).write());
});

test('what is changed, repeated, left out, out of its turn, sent back or of another line does not open', async () => {
  const me = await newSelf(), mac = await newSelf();
  const fresh = async () => { const [x, y] = await both(me, mac); return { x, y, p: [await x.send.seal(say('one')), await x.send.seal(say('two'))] as const }; };
  { const { y, p } = await fresh(); assert.equal(words(await y.get.open(p[0])), 'one'); await no(y.get.open(p[0])); }   // again
  { const { y, p } = await fresh(); await no(y.get.open(p[1])); }   // the first was held back, or the two were swapped
  for (const at of [0, 2, 18]) { const { y, p } = await fresh(), bad = p[0].slice(); bad[at]! ^= 1; await no(y.get.open(bad)); }
  { const { x, p } = await fresh(); await no(x.get.open(p[0])); }   // sent back to who wrote it
  { const one = await fresh(), other = await fresh(); assert.ok(!same(one.x.hash, other.x.hash)); await no(other.y.get.open(one.p[0])); }   // of another line between the same two
  for (const n of [12, -1]) { const { y, p } = await fresh(); await no(y.get.open(p[0].slice(0, n))); }
  { const { x, y, p } = await fresh(); await no(y.get.open(cat(p[0], new Uint8Array(1)))); await no(x.send.seal(new Uint8Array(65520))); }
  const { x, y, p } = await fresh(), l = await Promise.all(Array.from({ length: 50 }, (_, n) => x.send.seal(say(String(n))))); await y.get.open(p[0]); await y.get.open(p[1]);
  assert.deepEqual((await Promise.all(l.map((c) => y.get.open(c)))).map(words), l.map((_, n) => String(n)), 'fifty at once, each with its own number');
});

test('the number: the same on both ends of one line, and not on two lines with somebody in the middle', async () => {
  const a = await newSelf(), b = await newSelf(), evil = await newSelf(), [x, y] = await both(a, b), nb = dice(), nc = dice(); assert.equal(x.hash.length, 64);
  const n = await numberOf(x.hash, nb, nc); assert.match(n, /^\d{6}$/); assert.equal(n, await numberOf(y.hash, nb, nc)); assert.ok(same(await bindOf(x.hash, nc), await bindOf(y.hash, nc))); assert.ok(!same(await bindOf(x.hash, nc), await bindOf(x.hash, dice())));
  const [left] = await both(a, evil), [, right] = await both(evil, b); assert.ok(!same(left.hash, right.hash)); assert.ok(!same(await bindOf(left.hash, nc), await bindOf(right.hash, nc)), 'what binds the computer on one line is worth nothing on the other');
  let alike = 0; for (let k = 0; k < 300; k++) { const p = dice(), q = dice(); if (await numberOf(left.hash, p, q) === await numberOf(right.hash, p, q)) alike++; } assert.ok(alike < 2, 'with the same two parts on both lines the numbers still differ');
  const seen = new Set<string>(); for (let k = 0; k < 300; k++) seen.add(await numberOf(x.hash, dice(), nc)); assert.ok(seen.size > 290);
  await no(numberOf(x.hash, nb.slice(1), nc)); await no(numberOf(x.hash.slice(32), nb, nc));
});

test("a browser's keys cannot be read out", async () => { const k = await newSelf(); await no(crypto.subtle.exportKey('pkcs8', k.dh.privateKey)); await no(crypto.subtle.exportKey('pkcs8', k.sign.key as CryptoKey)); });
