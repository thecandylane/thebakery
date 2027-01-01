// The name in a TLS ClientHello, for the gate and the Lab's door. Taken as it is from node/lab-door.ts (branch mini-range6-3, b941f60): when that joins, lab-door imports these from here, so there is one.
// The name in a TLS ClientHello. hidden: the real name is not in the hello (encrypted client hello). null: not a hello. The door does not speak TLS.
export function sniOf(buf: Buffer): { name: string; hidden: boolean } | null {
  if (buf.length < 5 || buf[0] !== 0x16) return null;
  if (buf.length < 5 + buf.readUInt16BE(3)) return null;
  let o = 5;
  if (buf[o] !== 1) return null;
  o += 4 + 2 + 32;
  if (o >= buf.length) return null;
  o += 1 + (buf[o] ?? 0);
  if (o + 2 > buf.length) return null;
  o += 2 + buf.readUInt16BE(o);
  if (o >= buf.length) return null;
  o += 1 + (buf[o] ?? 0);
  if (o + 2 > buf.length) return { name: '', hidden: false };
  const extEnd = Math.min(buf.length, o + 2 + buf.readUInt16BE(o));
  o += 2;
  let name = '', hidden = false;
  while (o + 4 <= extEnd) {
    const typ = buf.readUInt16BE(o), len = buf.readUInt16BE(o + 2); o += 4;
    if (o + len > extEnd) break;
    if (typ === 0 && len >= 5 && buf[o + 2] === 0) { const n = buf.readUInt16BE(o + 3); if (5 + n <= len) name = buf.subarray(o + 5, o + 5 + n).toString('latin1').toLowerCase(); }
    if (typ === 0xfe0d) hidden = true;
    o += len;
  }
  return { name, hidden };
}
// hidden covers an encrypted name and the filler a browser sends when that is on. A browser used for a run needs it switched off.
export function helloWhy(sni: { name: string; hidden: boolean } | null, want: string): string {
  if (!sni || sni.hidden || !sni.name) return sni?.hidden ? 'hidden' : 'sni';
  return sni.name.replace(/\.$/, '') === want ? '' : 'sni';
}
