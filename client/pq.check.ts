// node --test client/pq.check.ts: ML-KEM-1024 and ML-DSA-87 against NIST's own numbers (where from: pq.vectors.json), the platform's and the library's, and that the two understand each other.
import assert from 'node:assert/strict';
import { createHash, createPrivateKey, decapsulate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { KEM, SIGN, checkAs, kemPair, kemTo, kept, library, newSigner, own, signAs } from './pq.ts';
import { ml_dsa87, ml_kem1024 } from './vendor/noble/post-quantum.js';

const V = JSON.parse(readFileSync(new URL('./pq.vectors.json', import.meta.url), 'utf8')) as Record<string, any[]>, un = (s: string) => new Uint8Array(Buffer.from(s, 'base64')), b64 = (b: Uint8Array) => Buffer.from(b).toString('base64'), say = (s: string) => new TextEncoder().encode(s);
const subtle = crypto.subtle as any, all = [['platform', own], ['library', library]] as const;
const der = (tag: number, ...l: Uint8Array[]): Buffer => { const b = Buffer.concat(l), n = b.length; return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), b]); };

test("NIST's numbers: keys, sealing and opening, a changed packet and a bad key, by both", async () => {
  assert.ok(V.kemKeys!.length && V.kemTo!.length && V.kemFrom!.length > 2 && V.kemBad!.length);
  for (const v of V.kemKeys!) {
    const seed = Buffer.concat([un(v.d), un(v.z)]); assert.equal(b64(ml_kem1024.keygen(seed).publicKey), v.ek);
    const k = await subtle.importKey('raw-seed', seed, 'ML-KEM-1024', true, ['decapsulateBits']); assert.equal(b64(new Uint8Array(await subtle.exportKey('raw-public', await subtle.getPublicKey(k, ['encapsulateBits'])))), v.ek);
  }
  for (const v of V.kemTo!) { const r = ml_kem1024.encapsulate(un(v.ek), un(v.m)); assert.deepEqual([b64(r.cipherText), b64(r.sharedSecret)], [v.c, v.k]); }
  for (const v of V.kemFrom!) {   // 'modified ciphertext' has another secret, and no error
    assert.equal(b64(ml_kem1024.decapsulate(un(v.c), un(v.dk))), v.k, v.reason);
    const k = createPrivateKey({ key: der(0x30, Buffer.from([2, 1, 0]), der(0x30, Buffer.from('0609608648016503040403', 'hex')), der(4, der(4, un(v.dk)))), format: 'der', type: 'pkcs8' }); assert.equal(Buffer.from(decapsulate(k, un(v.c))).toString('base64'), v.k, v.reason);
  }
  for (const v of V.kemBad!) for (const [name, m] of all) await assert.rejects(m.kem.to(un(v.ek)), `${name}: ${v.reason}`);
});

test("NIST's signatures: the right ones are right and the wrong ones wrong, by both", async () => {
  assert.ok(V.check!.some((v) => v.testPassed) && V.check!.filter((v) => !v.testPassed).length > 3);
  for (const v of V.signKeys!) { assert.equal(b64(ml_dsa87.keygen(un(v.seed)).publicKey), v.pk); const k = await subtle.importKey('raw-seed', un(v.seed), 'ML-DSA-87', false, ['sign']); assert.equal(b64(new Uint8Array(await subtle.exportKey('raw-public', await subtle.getPublicKey(k, ['verify'])))), v.pk); }
  for (const v of V.check!) {
    assert.equal(ml_dsa87.verify(un(v.signature), un(v.message), un(v.pk), { context: un(v.context) }), v.testPassed, `library ${v.tc} ${v.reason}`);
    assert.equal(await subtle.verify({ name: 'ML-DSA-87', context: un(v.context) }, await subtle.importKey('raw-public', un(v.pk), 'ML-DSA-87', false, ['verify']), un(v.signature), un(v.message)), v.testPassed, `platform ${v.tc} ${v.reason}`);
  }
});

test('the two understand each other, and a secret or a signature for something else is none', async () => {
  for (const [a, x] of all) for (const [b, y] of all) {
    const p = await x.kem.pair(), r = await y.kem.to(p.open); assert.deepEqual([p.open.length, r.sealed.length, r.secret.length], [KEM.open, KEM.sealed, KEM.secret]);
    assert.deepEqual(await p.from(r.sealed), r.secret, `${a} ${b}`); const q = await x.kem.pair(); assert.notDeepEqual(await q.from(r.sealed), r.secret); const z = await x.kem.pair(), s = await y.kem.to(z.open); s.sealed[9]! ^= 1; assert.notDeepEqual(await z.from(s.sealed), s.secret);
    await assert.rejects((await x.kem.pair()).from(r.sealed.slice(1)), /bad size/); await assert.rejects(y.kem.to(p.open.slice(1)), /bad size/);
    const k = await x.sign.make(false), m = say('words'), g = await x.sign.sign(k.key, m, 'one'); assert.deepEqual([k.open.length, g.length], [SIGN.open, SIGN.sig]); assert.equal(await y.sign.check(k.open, m, g, 'one'), true, `${a} ${b}`);
    for (const [what, r_] of [['another role', y.sign.check(k.open, m, g, 'two')], ['other words', y.sign.check(k.open, say('word'), g, 'one')], ['another key', y.sign.check((await x.sign.make(false)).open, m, g, 'one')], ['changed', y.sign.check(k.open, m, g.map((c, i) => (i === 7 ? c ^ 1 : c)), 'one')]] as const) assert.equal(await r_, false, what);
  }
});

test('here it is the platform that does it, and its keys are not read out; a key of the library becomes one of the platform with the same public half', async () => {
  const s = await newSigner(); assert.ok(s.key instanceof CryptoKey); assert.equal(s.key.extractable, false); await assert.rejects(subtle.exportKey('raw-seed', s.key)); assert.equal(await kept(s), null);
  const p = await kemPair(), r = await kemTo(p.open); assert.deepEqual(await p.from(r.sealed), r.secret); assert.deepEqual(Object.keys(p).sort(), ['from', 'open']);
  const l = await library.sign.make(false); assert.ok(l.key instanceof Uint8Array); const now = await kept(l); assert.ok(now!.key instanceof CryptoKey && !now!.key.extractable); const m = say('m');
  for (const x of [l, now!]) assert.equal(await checkAs(l.open, 'r', m, await signAs(x, 'r', m)), true); const g = await signAs(l, 'r', m); for (const [o, sig] of [[l.open.slice(1), g], [l.open, g.slice(1)], [l.open, new Uint8Array()]] as const) assert.equal(await checkAs(o, 'r', m, sig), false);
});

test('the library is the file that SOURCES.txt names', () => {
  const said = readFileSync(new URL('./vendor/SOURCES.txt', import.meta.url), 'utf8'); for (const f of ['post-quantum.js', 'LICENSE.txt']) assert.ok(said.includes(`${createHash('sha256').update(readFileSync(new URL(`./vendor/noble/${f}`, import.meta.url))).digest('hex')}  noble/${f}\n`), f);
});
