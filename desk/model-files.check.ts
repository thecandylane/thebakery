// Files of models, read and written, and the worker that does it: node --test desk/model-files.check.ts
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { cleanSolid } from '../client/solid-core.ts';
import type { Kind, Solid } from '../client/solid-core.ts';
import { rawOf } from '../client/solid-raw.ts';
import { isRaw, packRaw, readFile, stlOf } from './model-files.ts';
import { doModel } from './model-work.ts';

const pics = mkdtempSync(join(tmpdir(), 'solid-')), part = (id: string, k: Kind, w: number, d: number, h: number, more: Partial<Solid> = {}): Solid => cleanSolid({ id, k, w, d, h, ...more })!, exact = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const sizes = (pos: ArrayLike<number>) => [0, 1, 2].map((j) => { let a = 1 / 0, b = -1 / 0; for (let i = j; i < pos.length; i += 3) { a = Math.min(a, pos[i]!); b = Math.max(b, pos[i]!); } return Math.round((b - a) * 100) / 100; });
const read = (name: string, b: Uint8Array | string) => doModel({ do: 'read', pics, name, data: typeof b === 'string' ? Buffer.from(b) : b });
// A wedge is told apart on all sides: 30 wide, 20 deep, 10 high, its high edge at the back.
const WEDGE = part('a', 'wedge', 30, 20, 10, { x: 5, y: 6, z: 5, color: '#c5221f', name: 'Ramp' }), high = (pos: ArrayLike<number>) => { let y = 0, n = 0; for (let i = 0; i < pos.length; i += 3) if (pos[i + 2]! > 4.9) { y += pos[i + 1]!; n++; } return y / n; };
const glbOf = (doc: object, bin = Buffer.alloc(0)): Buffer => { let j = Buffer.from(JSON.stringify(doc)); j = Buffer.concat([j, Buffer.alloc(-j.length & 3, 32)]); const h = Buffer.alloc(20), b = Buffer.alloc(8); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + bin.length, 8); h.writeUInt32LE(j.length, 12); h.writeUInt32LE(0x4e4f534a, 16); b.writeUInt32LE(bin.length, 0); b.writeUInt32LE(0x004e4942, 4); return Buffer.concat([h, j, b, bin]); };
const docOf = (b: Uint8Array) => { const d = Buffer.from(b); return JSON.parse(d.toString('utf8', 20, 20 + d.readUInt32LE(12))); };

test('.stl there and back: millimetres, z up, closed', async () => {
  const f = await doModel({ do: 'stl', pics, parts: [WEDGE] }), r = await read('ramp.stl', f.data), raw = rawOf(exact(r.raw)); assert.deepEqual([f.sum!.min, f.sum!.max].map((v) => v.map(Math.round)), [[-10, -4, 0], [20, 16, 10]]); assert.deepEqual(r.size.map((n) => Math.round(n * 100) / 100), [30, 20, 10]); assert.ok(r.closed && raw.closed); assert.ok(high(raw.mesh.pos) > 9); assert.equal(raw.mesh.tri.length, 24);
  const text = `solid x\n${[[0, 0, 0, 0, 2, 0, 1, 0, 0], [0, 0, 0, 1, 0, 0, 0, 0, 3], [0, 0, 0, 0, 0, 3, 0, 2, 0], [1, 0, 0, 0, 2, 0, 0, 0, 3]].map((p) => `facet normal 0 0 0\n outer loop\n${[0, 3, 6].map((i) => `  vertex ${p.slice(i, i + 3).map((n) => n.toExponential(3)).join(' ')}`).join('\n')}\n endloop\nendfacet`).join('\n')}\nendsolid x`, t = await read('t.STL', text); assert.deepEqual(t.size, [1, 2, 3]); assert.equal(t.closed, true);
  assert.equal((await read('t.stl', text.slice(0, text.lastIndexOf('facet normal')))).closed, false);   // one side is missing: read, and said to be open
});
test('.glb there and back: metres and y up outside, ours inside, with names and colours', async () => {
  const f = await doModel({ do: 'glb', pics, parts: [{ ...WEDGE, turn: [0, 0, 90] }, part('b', 'box', 4, 4, 4, { x: 50, z: 2, color: '#188038' })] }), doc = docOf(f.data); assert.deepEqual(doc.nodes.map((n: any) => n.name), ['Ramp', 'Box']); const a = doc.accessors[0], m = (v: number[]) => v.map((x) => Math.round(x * 1000)); assert.deepEqual([m(a.min), m(a.max)], [[-5, 0, -21], [15, 10, 9]]);   // 20 to the right, 10 up, 30 to the front
  const one = await read('a.glb', (await doModel({ do: 'glb', pics, parts: [WEDGE] })).data); assert.deepEqual(one.size.map((n) => Math.round(n * 100) / 100), [30, 20, 10]); assert.equal(one.color, '#c5221f'); assert.ok(one.closed); assert.ok(high(rawOf(exact(one.raw)).mesh.pos) > 9); assert.deepEqual(one.left, []); assert.deepEqual((await read('a.glb', f.data)).left, ['all but the first colour']);
});
test('.obj: faces of many corners, counted from the end, and nothing of its other files', async () => {
  const s = 'mtllib http://127.0.0.1:1/x.mtl\nv 0 0 0\nv 3 0 0\nv 3 2 0\nv 0 2 0\nv 0 0 1\nv 3 0 1\nv 3 2 1\nv 0 2 1\nusemtl red\nf 4 3 2 1\nf 5/1/1 6/2/2 7/3/3 8/4/4\nf 1//1 2//1 6//1 5//1\nf -7 -6 -2 -3\nf 3 4 8 7\nf 4 1 5 8\nl 1 2\n', r = await read('q.obj', s); assert.deepEqual(r.size, [3, 2, 1]); assert.ok(r.closed); assert.deepEqual(r.left, ['colours and pictures from other files', 'lines and points']);
});
test('.glb of others: places in one another, mirrored, small numbers, strips', () => {
  const tet = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], pos = Buffer.alloc(32), ix = Buffer.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]); tet.forEach((p, i) => p.forEach((v, j) => pos.writeInt16LE(v * 32767, i * 8 + j * 2))); const bin = Buffer.concat([pos, ix]);
  const doc = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ scale: [-0.01, 0.02, 0.03], children: [1] }, { mesh: 0, translation: [1, 2, 3], rotation: [0, 0, 0, 1] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], accessors: [{ bufferView: 0, componentType: 5122, normalized: true, count: 4, type: 'VEC3' }, { bufferView: 1, componentType: 5121, count: 12, type: 'SCALAR' }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 32, byteStride: 8 }, { buffer: 0, byteOffset: 32, byteLength: 12 }], buffers: [{ byteLength: 44 }], extensionsUsed: ['KHR_mesh_quantization', 'KHR_lights_punctual'], animations: [{}] };
  const r = readFile('a.glb', glbOf(doc, bin)); assert.deepEqual(sizes(r.mesh.pos), [10, 30, 20]); assert.deepEqual(r.left, ['movement', 'KHR_lights_punctual']); let v = 0; const { pos: p, tri: t } = r.mesh; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => [0, 1, 2].map((q) => p[t[i + j]! * 3 + q]!)) as [number[], number[], number[]]; v += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6; } assert.ok(v > 900, `outside is outside, also in a mirror: ${v}`);
  const strip = structuredClone(doc) as any; strip.meshes[0].primitives[0].mode = 5; delete strip.meshes[0].primitives[0].indices; assert.equal(readFile('a.glb', glbOf(strip, bin)).mesh.tri.length, 6);
  // What it names elsewhere, and what it packs, is not fetched and not opened, and says so.
  const far = structuredClone(doc) as any; far.buffers[0].uri = 'http://127.0.0.1:1/a.bin'; assert.throws(() => readFile('a.glb', glbOf(far, bin)), /lie in other files/); const packed = structuredClone(doc) as any; delete packed.accessors[0].bufferView; packed.meshes[0].primitives[0].extensions = { KHR_draco_mesh_compression: {} }; assert.throws(() => readFile('a.glb', glbOf(packed, bin)), /packed with KHR_draco_mesh_compression/);
  // Numbers that point out of the file, a node in itself, more nodes than anyone has.
  const bad = (f: (d: any) => void) => { const d = structuredClone(doc) as any; f(d); return () => readFile('a.glb', glbOf(d, bin)); };
  assert.throws(bad((d) => { d.accessors[0].count = 5000; }), /valid \.glb/); assert.throws(bad((d) => { d.accessors[0].count = 1e12; }), /triangles/); assert.throws(bad((d) => { d.bufferViews[0].byteOffset = -8; }), /valid \.glb/); assert.throws(bad((d) => { d.accessors[0].count = 2; }), /missing corner/); assert.throws(bad((d) => { d.nodes[0].scale = [1e30, 1, 1]; }), /none|100 m/);
  assert.equal(bad((d) => { d.nodes[1].children = [0]; })().mesh.tri.length, 12); assert.throws(bad((d) => { d.nodes = Array.from({ length: 60 }, (_, i) => ({ children: [i + 1, i + 1] })); }), /Too many bodies/);
});
test('hostile files are refused in few words', async () => {
  const n = (k: number, more = 0) => { const b = Buffer.alloc(84 + k * 50 + more); b.writeUInt32LE(k, 80); return b; };
  await assert.rejects(read('a.stl', n(400_001)), /Over 400,000 triangles/); await assert.rejects(read('a.stl', n(3)), /no body/); await assert.rejects(read('a.stl', 'hello'), /valid \.stl/); const inf = n(1); inf.writeFloatLE(Infinity, 96); await assert.rejects(read('a.stl', inf), /broken numbers/); const nan = n(1); nan.writeFloatLE(NaN, 100); await assert.rejects(read('a.stl', nan), /broken numbers/);
  await assert.rejects(read('a.obj', 'v 0 0 0\nv 1 0 0\nv nan 1 0\nf 1 2 3'), /broken numbers/); await assert.rejects(read('a.obj', 'v 0 0 0\nv 1 0 0\nf 1 2 9'), /corner/); await assert.rejects(read('a.obj', 'v 0 0 0\nv 1e9 0 0\nv 0 1 0\nf 1 2 3'), /100 m/); await assert.rejects(read('a.glb', Buffer.from('glTF')), /valid \.glb/); await assert.rejects(read('a.step', 'x'), /Only/);
  assert.equal(isRaw(Buffer.from('hello, this is no body')), false); const r = packRaw(readFile('a.obj', Buffer.from('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3')).mesh, false); assert.ok(isRaw(r)); assert.equal(isRaw(r.subarray(1)), false); r.writeUInt32LE(99, r.length - 4); assert.throws(() => rawOf(exact(r)));
});
test('a body from a file is a part: sized, cut, and in the picture', async () => {
  const box = await read('b.stl', (await doModel({ do: 'stl', pics, parts: [part('a', 'box', 30, 20, 10)] })).data), id = `${'ab'.repeat(32)}`; writeFileSync(join(pics, id), box.raw);
  const s = await doModel({ do: 'sum', pics, parts: [part('m', 'mesh', 60, 20, 10, { mesh: id, in: 'g' }), part('h', 'cylinder', 8, 8, 40, { hole: true, in: 'g' }), cleanSolid({ id: 'g', k: 'group' })!, part('x', 'mesh', 1, 1, 1, { mesh: 'cd'.repeat(32) })] }); assert.deepEqual(s.bad, ['x']); assert.deepEqual(s.open, []); assert.ok(Math.abs(s.sum!.volume - (12000 - Math.PI * 160)) < 3, String(s.sum!.volume));
});
test('the picture shows what is there: the nearest part in front, one scale for all sides', async () => {
  const parts = [part('a', 'box', 40, 40, 40, { color: '#c5221f' }), part('b', 'box', 20, 4, 20, { y: -30, color: '#188038' })], p = (await doModel({ do: 'picture', pics, parts, shots: [{ yaw: 0, pitch: 0 }, { yaw: 180, pitch: 0 }], w: 200, h: 160 }))!; assert.deepEqual([p.w, p.h], [400, 160]); const rgb = pixels(Buffer.from(p.png)), at = (x: number, y: number) => [0, 1, 2].map((j) => rgb.b[(y * rgb.w + x) * 3 + j]!);
  const front = at(103, 111), side = at(58, 111), behind = at(303, 111); assert.ok(front[1]! > front[0]!, `green stands in front: ${front}`); assert.ok(side[0]! > side[1]! * 2, `red beside it: ${side}`); assert.ok(behind[0]! > behind[1]! * 2, `from behind only red: ${behind}`); assert.deepEqual(at(3, 3), [255, 255, 255]); assert.deepEqual(at(100, 54), [255, 255, 255], 'nothing stands under the words');
});
test('what takes too long is stopped, and the desk stays quick meanwhile', async () => {
  const many = Array.from({ length: 60 }, (_, i) => part(`b${i}`, 'ball', 40, 41, 42, { x: i * 3, turn: [i, i, 0] })), t0 = performance.now(); await assert.rejects(doModel({ do: 'picture', pics, parts: many, shots: Array.from({ length: 4 }, () => ({ yaw: 30, pitch: 30 })), w: 1600, h: 1600 }, 250), /too long/); assert.ok(performance.now() - t0 < 2500);
  // The worst file we take: 400,000 triangles, read, while the desk counts how late its own clock gets.
  const N = 400_000, big = Buffer.alloc(84 + N * 50); big.writeUInt32LE(N, 80); for (let i = 0; i < N; i++) for (let j = 0; j < 9; j++) big.writeFloatLE(Math.sin(i * 7 + j * 3) * 50, 84 + i * 50 + 12 + j * 4);
  let late = 0, last = performance.now(); const t = setInterval(() => { const n = performance.now(); late = Math.max(late, n - last - 5); last = n; }, 5), a = performance.now(), r = await read('big.stl', big); clearInterval(t); console.log(`400,000 triangles read in ${Math.round(performance.now() - a)} ms; the desk was late by ${Math.round(late)} ms at the most`); assert.equal(r.raw.length > 1e6, true); assert.ok(late < 150, String(late));
});

function pixels(b: Buffer): { w: number; b: Buffer } { const w = b.readUInt32BE(16), parts: Buffer[] = []; for (let at = 8; at < b.length;) { const n = b.readUInt32BE(at); if (b.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(b.subarray(at + 8, at + 8 + n)); at += 12 + n; } const raw = inflateSync(Buffer.concat(parts)), out: Buffer[] = []; for (let y = 0; y * (w * 3 + 1) < raw.length; y++) out.push(raw.subarray(y * (w * 3 + 1) + 1, (y + 1) * (w * 3 + 1))); return { w, b: Buffer.concat(out) }; }
