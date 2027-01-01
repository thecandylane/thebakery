// What client/pq.ts uses of it, no more.
type B = Uint8Array<ArrayBuffer>;
export const ml_kem1024: { keygen(seed?: Uint8Array): { publicKey: B; secretKey: B }; encapsulate(open: Uint8Array, dice?: Uint8Array): { cipherText: B; sharedSecret: B }; decapsulate(sealed: Uint8Array, secret: Uint8Array): B };
export const ml_dsa87: { keygen(seed?: Uint8Array): { publicKey: B; secretKey: B }; sign(m: Uint8Array, secret: Uint8Array, o?: { context?: Uint8Array }): B; verify(sig: Uint8Array, m: Uint8Array, open: Uint8Array, o?: { context?: Uint8Array }): boolean };
