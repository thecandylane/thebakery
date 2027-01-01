// A body from a file as the desk keeps it (desk/model-files.ts, packRaw), read back: the window's worker and the desk's do it alike. What does not fit together is none.
import type { Raw } from './solid-build.ts';
export function rawOf(b: ArrayBuffer): Raw {
  const d = new DataView(b), no = () => new Error('This body cannot be read'); if (b.byteLength < 16 || d.getUint32(0, true) !== 0x31443342) throw no(); const v = d.getUint32(8, true), t = d.getUint32(12, true); if (b.byteLength !== 16 + v * 12 + t * 12) throw no();
  const pos = new Float32Array(b.slice(16, 16 + v * 12)), tri = new Uint32Array(b.slice(16 + v * 12)); for (const p of pos) if (!Number.isFinite(p)) throw no(); for (const i of tri) if (i >= v) throw no(); return { mesh: { pos, tri }, closed: d.getUint32(4, true) === 1 };
}
