// ML-KEM-1024 (FIPS 203) and ML-DSA-87 (FIPS 204) for the line (line-seal.ts) and for what a computer signs (desk/line.ts). No maths is done here: it is the platform's own WebCrypto where that has them, and @noble/post-quantum (vendor/noble) where it has not.
// The two speak the same bytes, so which one an end uses is its own business: it is never said, never asked, and nothing weaker is ever used instead.
// WebCrypto has them in Node 24 and later and in Chrome from 155; Safari, and so every browser on an iPhone, has neither (MDN's table, read 2027-01-01).
// What the library cannot give, and the platform can:
//   - A key no script can read. Its key for signing lies in the browser's store as 32 bytes, and any script of this page's origin could take it. X25519 beside it stays the browser's own (line-seal.ts), so such a thief still lacks one of the two.
//   - Equal time. Its authors claim none for JavaScript, and nobody outside has audited it (its README, 0.8.2).
// So a browser that learns it later turns the 32 bytes into a key of its own (kept).
type Bytes = Uint8Array<ArrayBuffer>;
export const KEM = { open: 1568, sealed: 1568, secret: 32 }, SIGN = { open: 2592, sig: 4627, seed: 32 };
export interface Signer { open: Bytes; key: CryptoKey | Bytes }   // Bytes: the seed, where the platform has no key for it
export interface KemPair { open: Bytes; from(sealed: Uint8Array): Promise<Bytes> }   // the private half does not leave it
interface Kem { pair(): Promise<KemPair>; to(open: Uint8Array): Promise<{ sealed: Bytes; secret: Bytes }> }
interface Sign { make(kept: boolean): Promise<Signer>; sign(key: CryptoKey | Bytes, m: Uint8Array, role: string): Promise<Bytes>; check(open: Uint8Array, m: Uint8Array, sig: Uint8Array, role: string): Promise<boolean> }

const subtle = globalThis.crypto.subtle as any, K = { name: 'ML-KEM-1024' }, D = { name: 'ML-DSA-87' };
const un = (b: ArrayBuffer): Bytes => new Uint8Array(b), as = (role: string) => new TextEncoder().encode(role);
const size = (b: Uint8Array, n: number): void => { if (b.length !== n) throw new Error('bad size'); };   // both do this too, each in its own words

export const own: { kem: Kem; sign: Sign } = {   // the platform's
  kem: {
    async pair() { const k = await subtle.generateKey(K, false, ['encapsulateBits', 'decapsulateBits']); return { open: un(await subtle.exportKey('raw-public', k.publicKey)), from: async (sealed) => { size(sealed, KEM.sealed); return un(await subtle.decapsulateBits(K, k.privateKey, sealed)); } }; },
    async to(open) { size(open, KEM.open); const r = await subtle.encapsulateBits(K, await subtle.importKey('raw-public', open, K, false, ['encapsulateBits'])); return { sealed: un(r.ciphertext), secret: un(r.sharedKey) }; },
  },
  sign: {
    async make(kept) { const k = await subtle.generateKey(D, kept, ['sign', 'verify']); return { open: un(await subtle.exportKey('raw-public', k.publicKey)), key: k.privateKey }; },
    async sign(key, m, role) { return un(await subtle.sign({ ...D, context: as(role) }, key, m)); },
    async check(open, m, sig, role) { return subtle.verify({ ...D, context: as(role) }, await subtle.importKey('raw-public', open, D, false, ['verify']), sig, m); },
  },
};
const noble = () => import('./vendor/noble/post-quantum.js');   // only where it is needed: 15 kB on the way, packed
export const library: { kem: Kem; sign: Sign } = {
  kem: {
    async pair() { const { ml_kem1024: l } = await noble(), k = l.keygen(); return { open: k.publicKey, from: async (sealed) => { size(sealed, KEM.sealed); const s = l.decapsulate(sealed, k.secretKey); k.secretKey.fill(0); return s; } }; },   // once: a line has one
    async to(open) { size(open, KEM.open); const r = (await noble()).ml_kem1024.encapsulate(open); return { sealed: r.cipherText, secret: r.sharedSecret }; },
  },
  sign: {
    async make() { const seed = crypto.getRandomValues(new Uint8Array(SIGN.seed)); return { open: (await noble()).ml_dsa87.keygen(seed).publicKey, key: seed }; },
    async sign(key, m, role) { const { ml_dsa87: l } = await noble(), k = l.keygen(key as Bytes); try { return l.sign(m, k.secretKey, { context: as(role) }); } finally { k.secretKey.fill(0); } },
    async check(open, m, sig, role) { return (await noble()).ml_dsa87.verify(sig, m, open, { context: as(role) }); },
  },
};

// Each asked for itself, once, by doing it: a browser may have the one and not the other.
const has = (f: () => Promise<unknown>): (() => Promise<boolean>) => { let it: Promise<boolean> | undefined; return () => (it ??= f().then(() => true, () => false)); };
const ownKem = has(async () => { const p = await own.kem.pair(); await p.from((await own.kem.to(p.open)).sealed); });
const ownSign = has(async () => { const k = await own.sign.make(false), m = new Uint8Array(1); if (!await own.sign.check(k.open, m, await own.sign.sign(k.key, m, 'x'), 'x')) throw new Error('wrong'); });
const kem = async (): Promise<Kem> => (await ownKem() ? own : library).kem, signs = async (): Promise<Sign> => (await ownSign() ? own : library).sign;

export const kemPair = async (): Promise<KemPair> => (await kem()).pair();
export const kemTo = async (open: Uint8Array): Promise<{ sealed: Bytes; secret: Bytes }> => (await kem()).to(open);
export const newSigner = async (readable = false): Promise<Signer> => (await signs()).make(readable);
// role: FIPS 204's context. A signature for one use is none for another.
export const signAs = (s: Signer, role: string, m: Uint8Array): Promise<Bytes> => (s.key instanceof Uint8Array ? library : own).sign.sign(s.key, m, role);
export async function checkAs(open: Uint8Array, role: string, m: Uint8Array, sig: Uint8Array): Promise<boolean> { return open.length === SIGN.open && sig.length === SIGN.sig && (await signs()).check(open, m, sig, role); }
// A signer with the same public half whose key no script reads, or null: it is one already, or there is no way to.
export async function kept(s: Signer): Promise<Signer | null> { return s.key instanceof Uint8Array && await ownSign() ? { open: s.open, key: await subtle.importKey('raw-seed', s.key, D, false, ['sign']) } : null; }
