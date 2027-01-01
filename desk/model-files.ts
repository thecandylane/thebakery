// Files of models, .stl, .obj and .glb, read and written. This runs in the worker of model-work.ts: a file from outside may be anything, so every number is looked at, counts have limits, and nothing a file names elsewhere is ever fetched.
// Ours is millimetres with z up. .stl and .obj say nothing about it and are taken as they are; .glb is metres with y up, by its format.
import { drawn, TRIANGLES, welded } from '../client/solid-build.ts';
import type { Mesh } from '../client/solid-build.ts';
import { FAR, matOf } from '../client/solid-core.ts';
import type { Solid } from '../client/solid-core.ts';

export interface Got { mesh: Mesh; color: string; left: string[] }
const MANY = () => new Error(`Over ${TRIANGLES.toLocaleString('en-US')} triangles`), BAD = (k: string) => new Error(`This is not a valid ${k} file`), EMPTY = 'There is no body in this file';

// Points that lie on one another are one, triangles without a surface go, and the middle is at 0.
function tidy(pos: Float32Array, tri: ArrayLike<number>): Mesh {
  const v = pos.length / 3; for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i]!)) throw new Error('This file has broken numbers');
  const id = welded(pos), at = new Int32Array(v).fill(-1), P: number[] = [], T: number[] = []; const min = [1 / 0, 1 / 0, 1 / 0], max = [-1 / 0, -1 / 0, -1 / 0];
  for (let i = 0; i + 2 < tri.length; i += 3) { if (tri[i]! >= v || tri[i + 1]! >= v || tri[i + 2]! >= v) throw new Error('A triangle in this file has a missing corner'); const q = [id[tri[i]!]!, id[tri[i + 1]!]!, id[tri[i + 2]!]!]; if (q[0] === q[1] || q[1] === q[2] || q[0] === q[2]) continue; for (const p of q) { if (at[p]! < 0) { at[p] = P.length / 3; for (let j = 0; j < 3; j++) { const n = pos[p * 3 + j]!; P.push(n); min[j] = Math.min(min[j]!, n); max[j] = Math.max(max[j]!, n); } } T.push(at[p]!); } }
  if (!T.length) throw new Error(EMPTY); if (Math.max(...max.map((m, j) => m - min[j]!)) > FAR) throw new Error('Over 100 m');
  return { pos: new Float32Array(P.map((n, i) => n - (min[i % 3]! + max[i % 3]!) / 2)), tri: new Uint32Array(T) };
}

// ---- .stl
function stl(b: Buffer): Got {
  const n = b.length >= 84 ? b.readUInt32LE(80) : 0;
  if (n && b.length >= 84 + n * 50 && (b.length === 84 + n * 50 || !/^\s*solid\s/.test(b.toString('latin1', 0, 80)))) { if (n > TRIANGLES) throw MANY(); const pos = new Float32Array(n * 9); for (let t = 0; t < n; t++) for (let j = 0; j < 9; j++) pos[t * 9 + j] = b.readFloatLE(84 + t * 50 + 12 + j * 4); return { mesh: tidy(pos, Uint32Array.from({ length: n * 3 }, (_, i) => i)), color: '', left: [] }; }
  if (!/^\s*solid\b/.test(b.toString('latin1', 0, 80))) throw BAD('.stl');
  const s = b.toString('latin1'), out: number[] = []; for (const m of s.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) { out.push(Number(m[1]), Number(m[2]), Number(m[3])); if (out.length > TRIANGLES * 9) throw MANY(); } if (!out.length) throw new Error(EMPTY);
  return { mesh: tidy(new Float32Array(out), Uint32Array.from({ length: Math.floor(out.length / 9) * 3 }, (_, i) => i)), color: '', left: [] };
}
export function stlOf({ pos, tri }: Mesh): Buffer {
  const n = tri.length / 3, b = Buffer.alloc(84 + n * 50); b.write('3D model in millimetres, z is up', 0, 'latin1'); b.writeUInt32LE(n, 80);
  for (let t = 0; t < n; t++) { const p = [0, 1, 2].map((j) => [0, 1, 2].map((i) => pos[tri[t * 3 + j]! * 3 + i]!)), u = p[1]!.map((v, i) => v - p[0]![i]!), w = p[2]!.map((v, i) => v - p[0]![i]!), c = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!], l = Math.hypot(...c) || 1; [...c.map((v) => v / l), ...p.flat()].forEach((v, i) => b.writeFloatLE(v, 84 + t * 50 + i * 4)); } return b;
}

// ---- .obj
function obj(b: Buffer): Got {
  const s = b.toString('utf8'), pos: number[] = [], tri: number[] = [], left = new Set<string>(); if (s.includes('\u0000')) throw BAD('.obj');
  for (const raw of s.replace(/\\\r?\n/g, ' ').split('\n')) {
    const l = raw.trim(); if (l.startsWith('v ') || l.startsWith('v\t')) { const n = l.split(/\s+/); pos.push(Number(n[1]), Number(n[2]), Number(n[3])); if (pos.length > TRIANGLES * 9) throw MANY(); }
    else if (l.startsWith('f ') || l.startsWith('f\t')) { const v = pos.length / 3, c = l.split(/\s+/).slice(1).map((t) => { const i = parseInt(t, 10), k = i < 0 ? v + i : i - 1; if (!Number.isInteger(k) || k < 0) throw new Error('A triangle in this file has a missing corner'); return k; }); for (let i = 1; i + 1 < c.length; i++) tri.push(c[0]!, c[i]!, c[i + 1]!); if (tri.length > TRIANGLES * 3) throw MANY(); }
    else if (/^(mtllib|usemtl)\s/.test(l)) left.add('colours and pictures from other files'); else if (/^[lp]\s/.test(l)) left.add('lines and points'); else if (/^(curv2?|surf|bmat|cstype)\b/.test(l)) left.add('curved surfaces');
  }
  if (!tri.length) throw pos.length ? new Error(EMPTY) : BAD('.obj'); return { mesh: tidy(new Float32Array(pos), tri), color: '', left: [...left] };
}

// ---- .glb
type Four = number[];   // column by column, as the format has it
const times = (a: Four, b: Four): Four => { const o = new Array<number>(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!; return o; };
const TYPES: Record<number, [size: number, read: (v: DataView, at: number) => number, most: number]> = { 5120: [1, (v, a) => v.getInt8(a), 127], 5121: [1, (v, a) => v.getUint8(a), 255], 5122: [2, (v, a) => v.getInt16(a, true), 32767], 5123: [2, (v, a) => v.getUint16(a, true), 65535], 5125: [4, (v, a) => v.getUint32(a, true), 4294967295], 5126: [4, (v, a) => v.getFloat32(a, true), 1] };
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []), nums = (v: unknown, n: number): number[] | null => (Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'number' && Number.isFinite(x)) ? v : null);
const hex = (c: number[]): string => `#${c.slice(0, 3).map((v) => { const x = Math.max(0, Math.min(1, v)); return Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0'); }).join('')}`, linear = (h: string): number[] => [1, 3, 5].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return Math.round((x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * 1e5) / 1e5; });
function glb(b: Buffer): Got {
  if (b.length < 20 || b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(4) !== 2) throw BAD('.glb'); let doc: any = null, bin: Buffer | null = null;
  for (let at = 12; at + 8 <= b.length;) { const n = b.readUInt32LE(at), k = b.readUInt32LE(at + 4); if (at + 8 + n > b.length) throw BAD('.glb'); const part = b.subarray(at + 8, at + 8 + n); if (k === 0x4e4f534a && !doc) { try { doc = JSON.parse(part.toString('utf8')); } catch { throw BAD('.glb'); } } else if (k === 0x004e4942 && !bin) bin = part; at += 8 + n + (-n & 3); }
  if (!doc || typeof doc !== 'object') throw BAD('.glb');
  const left = new Set<string>(), nodes = list(doc.nodes), meshes = list(doc.meshes), pos: number[] = [], tri: number[] = [], colors = new Set<string>(); let packed = '', seen = 0;
  // An accessor as numbers. Only what lies in this file: another address is left alone.
  const read = (i: unknown, wide: number): number[] | null => {
    const a = list(doc.accessors)[i as number], v = a && list(doc.bufferViews)[a.bufferView], t = a && TYPES[a.componentType]; if (!a || !t || a.type !== (wide === 3 ? 'VEC3' : 'SCALAR')) return null; if (a.sparse) { left.add('changed points'); if (!v) return null; } if (!v) return null;
    if (v.buffer !== 0 || list(doc.buffers)[0]?.uri !== undefined || !bin) { left.add('bodies from other files'); return null; } const n = a.count, step = v.byteStride ?? t[0] * wide, from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0); if (![n, step, from].every((x) => Number.isInteger(x) && x >= 0) || n > TRIANGLES * 3) throw n > TRIANGLES * 3 ? MANY() : BAD('.glb'); if (n && from + (n - 1) * step + t[0] * wide > Math.min(bin.length, (v.byteOffset ?? 0) + (v.byteLength ?? 0))) throw BAD('.glb');
    const d = new DataView(bin.buffer, bin.byteOffset, bin.length), out = new Array<number>(n * wide), by = a.normalized ? t[2] : 1; for (let q = 0; q < n; q++) for (let j = 0; j < wide; j++) out[q * wide + j] = Math.max(-1e30, t[1](d, from + q * step + j * t[0]) / by); return out;
  };
  const walk = (i: unknown, up: Four, deep: number, been: Set<unknown>): void => {
    const n = nodes[i as number]; if (!n || been.has(i)) return; if (deep > 200 || ++seen > 20000) throw new Error('Too many bodies in this file');
    const t = nums(n.translation, 3) ?? [0, 0, 0], q = nums(n.rotation, 4) ?? [0, 0, 0, 1], s = nums(n.scale, 3) ?? [1, 1, 1], [x, y, z, w] = q as [number, number, number, number];
    const own = nums(n.matrix, 16) ?? [(1 - 2 * (y * y + z * z)) * s[0]!, 2 * (x * y + z * w) * s[0]!, 2 * (x * z - y * w) * s[0]!, 0, 2 * (x * y - z * w) * s[1]!, (1 - 2 * (x * x + z * z)) * s[1]!, 2 * (y * z + x * w) * s[1]!, 0, 2 * (x * z + y * w) * s[2]!, 2 * (y * z - x * w) * s[2]!, (1 - 2 * (x * x + y * y)) * s[2]!, 0, t[0]!, t[1]!, t[2]!, 1], m = times(up, own);
    if (n.skin !== undefined) left.add('bones'); if (n.camera !== undefined) left.add('cameras'); const mesh = meshes[n.mesh];
    for (const p of list(mesh?.primitives)) {
      for (const e of Object.keys(p.extensions ?? {})) if (/draco|meshopt/i.test(e)) packed = e; if (p.targets) left.add('shapes that change'); const mode = p.mode ?? 4; if (![4, 5, 6].includes(mode)) { left.add('lines and points'); continue; }
      const P = read(p.attributes?.POSITION, 3); if (!P) continue; const c = P.length / 3, I = p.indices === undefined ? Array.from({ length: c }, (_, k) => k) : read(p.indices, 1); if (!I) continue; const base = pos.length / 3, turned = m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) - m[4]! * (m[1]! * m[10]! - m[2]! * m[9]!) + m[8]! * (m[1]! * m[6]! - m[2]! * m[5]!) < 0;
      if (tri.length + I.length * (mode === 4 ? 1 : 3) > TRIANGLES * 3 || pos.length + P.length > TRIANGLES * 9) throw MANY(); if (I.some((k) => k >= c)) throw new Error('A triangle in this file has a missing corner');
      for (let k = 0; k < P.length; k += 3) { const [a, d, e] = [P[k]!, P[k + 1]!, P[k + 2]!], at = (r: number) => (m[r]! * a + m[4 + r]! * d + m[8 + r]! * e + m[12 + r]!) * 1000; pos.push(at(0), -at(2), at(1)); }   // y up, metres: z up, millimetres
      const put = (a: number, d: number, e: number) => { if (turned) tri.push(base + a, base + e, base + d); else tri.push(base + a, base + d, base + e); }; if (mode === 4) for (let k = 0; k + 2 < I.length; k += 3) put(I[k]!, I[k + 1]!, I[k + 2]!); else for (let k = 0; k + 2 < I.length; k++) { if (mode === 6) put(I[0]!, I[k + 1]!, I[k + 2]!); else if (k % 2) put(I[k + 1]!, I[k]!, I[k + 2]!); else put(I[k]!, I[k + 1]!, I[k + 2]!); }
      const mat = list(doc.materials)[p.material], pbr = mat?.pbrMetallicRoughness; colors.add(hex(nums(pbr?.baseColorFactor, 4) ?? [1, 1, 1])); if (pbr?.baseColorTexture || mat?.normalTexture || mat?.emissiveTexture || mat?.occlusionTexture || pbr?.metallicRoughnessTexture) left.add('pictures on it'); if (p.attributes?.COLOR_0 !== undefined) left.add('colours of its points');
    }
    for (const k of list(n.children)) walk(k, m, deep + 1, new Set([...been, i]));
  };
  const scenes = list(doc.scenes), scene = scenes[doc.scene ?? 0], kids = new Set(nodes.flatMap((n) => list(n?.children))), roots = scene ? list(scene.nodes) : nodes.map((_, i) => i).filter((i) => !kids.has(i)); for (const r of roots) walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0, new Set());
  if (list(doc.animations).length) left.add('movement'); if (scenes.length > 1) left.add('other scenes'); if (colors.size > 1) left.add('all but the first colour'); for (const e of list(doc.extensionsUsed)) if (typeof e === 'string' && e !== 'KHR_mesh_quantization') left.add(e.replace(/[^\w-]/g, '').slice(0, 60));
  if (!tri.length) throw new Error(packed ? `Its bodies are packed with ${packed.replace(/[^\w-]/g, '').slice(0, 60)}` : left.has('bodies from other files') ? 'Its bodies lie in other files' : EMPTY); if (packed) left.add('packed bodies'); return { mesh: tidy(new Float32Array(pos), tri), color: [...colors][0] ?? '', left: [...left].filter(Boolean) };
}
// Each part is a body of its own there, with its name and its colour.
export function glbOf(l: { s: Solid; mesh: Mesh; name: string }[]): Buffer {
  const bins: Buffer[] = []; let size = 0; const views: object[] = [], acc: object[] = [], colors = [...new Set(l.map((x) => x.s.color))], put = (f: Float32Array, more: object) => { const b = Buffer.from(f.buffer, f.byteOffset, f.byteLength); views.push({ buffer: 0, byteOffset: size, byteLength: b.length, target: 34962 }); acc.push({ bufferView: views.length - 1, componentType: 5126, count: f.length / 3, type: 'VEC3', ...more }); bins.push(b); size += b.length; return acc.length - 1; };
  const meshes = l.map(({ s, mesh, name }) => { const g = drawn(mesh), m = matOf(s.turn), n = g.pos.length, P = new Float32Array(n), N = new Float32Array(n), min = [1 / 0, 1 / 0, 1 / 0], max = [-1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < n; i += 3) { const at = (q: Float32Array, r: number) => m[r * 3]! * q[i]! + m[r * 3 + 1]! * q[i + 1]! + m[r * 3 + 2]! * q[i + 2]!; P[i] = (at(g.pos, 0) + s.x) / 1000; P[i + 1] = (at(g.pos, 2) + s.z) / 1000; P[i + 2] = -(at(g.pos, 1) + s.y) / 1000; N[i] = at(g.nor, 0); N[i + 1] = at(g.nor, 2); N[i + 2] = -at(g.nor, 1); for (let j = 0; j < 3; j++) { min[j] = Math.min(min[j]!, P[i + j]!); max[j] = Math.max(max[j]!, P[i + j]!); } } return { name, primitives: [{ attributes: { POSITION: put(P, { min, max }), NORMAL: put(N, {}) }, material: colors.indexOf(s.color) }] }; });
  const doc = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: l.map((_, i) => i) }], nodes: l.map(({ name }, i) => ({ mesh: i, name })), meshes, materials: colors.map((c) => ({ pbrMetallicRoughness: { baseColorFactor: [...linear(c), 1], metallicFactor: 0, roughnessFactor: 0.8 } })), accessors: acc, bufferViews: views, buffers: [{ byteLength: size }] };
  let j = Buffer.from(JSON.stringify(doc)); j = Buffer.concat([j, Buffer.alloc(-j.length & 3, 0x20)]); const head = Buffer.alloc(20), bh = Buffer.alloc(8); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + size, 8); head.writeUInt32LE(j.length, 12); head.writeUInt32LE(0x4e4f534a, 16); bh.writeUInt32LE(size, 0); bh.writeUInt32LE(0x004e4942, 4); return Buffer.concat([head, j, bh, ...bins]);
}

export const FILES = /\.(stl|obj|glb)$/i;
export function readFile(name: string, b: Buffer): Got { const k = FILES.exec(name)?.[1]?.toLowerCase(); if (k === 'stl') return stl(b); if (k === 'obj') return obj(b); if (k === 'glb') return glb(b); throw new Error('Only .stl, .obj and .glb files'); }

// ---- how a body from a file is kept on the desk: its mark, whether it is closed, how many points and triangles, then these
const MARK = 0x31443342;
export function packRaw(m: Mesh, closed: boolean): Buffer { const h = Buffer.alloc(16); h.writeUInt32LE(MARK, 0); h.writeUInt32LE(closed ? 1 : 0, 4); h.writeUInt32LE(m.pos.length / 3, 8); h.writeUInt32LE(m.tri.length / 3, 12); return Buffer.concat([h, Buffer.from(m.pos.buffer, m.pos.byteOffset, m.pos.byteLength), Buffer.from(m.tri.buffer, m.tri.byteOffset, m.tri.byteLength)]); }
export const isRaw = (b: Buffer): boolean => { if (b.length < 16 || b.readUInt32LE(0) !== MARK) return false; const v = b.readUInt32LE(8), t = b.readUInt32LE(12); return v <= TRIANGLES * 3 && t <= TRIANGLES && b.length === 16 + v * 12 + t * 12; };
