// The heavy work of 3D on the desk, each in a worker of its own that ends with it: a file read, bodies cut and measured, a file or a picture made. The desk itself only waits, and what takes too long is stopped. This file is both sides: doModel asks, the worker answers.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Mesh, Sum } from '../client/solid-build.ts';
import type { Solid } from '../client/solid-core.ts';
import type { Shot } from './model-picture.ts';

export type Job = { pics: string } & ({ do: 'read'; name: string; data: Uint8Array } | { do: 'sum' | 'stl' | 'glb' | 'each'; parts: Solid[] } | { do: 'picture'; parts: Solid[]; shots: Shot[]; w: number; h: number });
export interface Read { raw: Uint8Array; size: [number, number, number]; color: string; left: string[]; closed: boolean }
export interface Outcome { read: Read; sum: { sum: Sum | null; bad: string[]; open: string[]; hulls: Record<string, Float32Array> }; stl: { data: Uint8Array; sum: Sum | null }; glb: { data: Uint8Array }; each: { l: { s: Solid; mesh: Mesh }[]; sum: Sum | null }; picture: { png: Uint8Array; w: number; h: number; sum: Sum } | null }

const LATE = 30_000, AT_ONCE = 2; let busy = 0; const queue: (() => void)[] = [];
export async function doModel<K extends Job['do']>(job: Extract<Job, { do: K }> | (Job & { do: K }), late = LATE): Promise<Outcome[K]> {
  if (busy >= AT_ONCE) await new Promise<void>((go) => { queue.push(go); }); else busy++;
  try {
    return await new Promise<Outcome[K]>((done, fail) => {
      const w = new Worker(new URL('./model-work.ts', import.meta.url), { workerData: job, resourceLimits: { maxOldGenerationSizeMb: 1500 }, env: { NODE_NO_WARNINGS: '1' }, execArgv: ['--no-warnings'] }), end = (f: () => void) => { clearTimeout(t); f(); void w.terminate(); }, t = setTimeout(() => { end(() => { fail(new Error('This model takes too long')); }); }, late);
      w.once('message', (m: { ok?: Outcome[K]; error?: string }) => { end(() => { if (m.error !== undefined) fail(new Error(m.error)); else done(m.ok!); }); }); w.once('error', () => { end(() => { fail(new Error('This model is too big')); }); }); w.once('exit', () => { end(() => { fail(new Error('This model is too big')); }); });
    });
  } finally { const next = queue.shift(); if (next) next(); else busy--; }
}

if (!isMainThread && parentPort && (workerData as Job | null)?.pics !== undefined) {
  const job = workerData as Job, port = parentPort;
  void (async () => {
    const { builder } = await import('../client/solid-build.ts'), { rawOf } = await import('../client/solid-raw.ts'), { nameOf } = await import('../client/solid-core.ts'), { PIC } = await import('../client/docs-core.ts'), Module = (await import('../client/vendor/manifold/manifold.js' as string)).default;
    const at = (f: string) => new URL(`../client/vendor/manifold/${f}`, import.meta.url), exact = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    const B = builder({ module: Module, wasm: async () => exact(await readFile(at('manifold.wasm'))), letters: async () => JSON.parse(await readFile(at('letters.json'), 'utf8')), raw: async (id) => { if (!PIC.test(id)) throw new Error('no'); return rawOf(exact(await readFile(join(job.pics, id)))); } });
    if (job.do === 'read') {
      const { packRaw, readFile: open } = await import('./model-files.ts'), { mesh, color, left } = open(job.name, Buffer.from(job.data)), closed = await B.check(mesh); const max = [0, 0, 0]; for (let i = 0; i < mesh.pos.length; i++) max[i % 3] = Math.max(max[i % 3]!, mesh.pos[i]!); return { raw: packRaw(mesh, closed), size: max.map((v) => v * 2), color, left, closed };
    }
    if (job.do === 'sum') { const r = await B.build(job.parts, () => true), open = r.pieces.filter((p) => p.open).map((p) => p.id); return { sum: (await B.whole(job.parts)).sum, bad: r.bad, open, hulls: r.hulls }; }
    if (job.do === 'each') return { l: await B.each(job.parts), sum: (await B.whole(job.parts)).sum };
    if (job.do === 'stl') { const { stlOf } = await import('./model-files.ts'), r = await B.whole(job.parts); if (!r.sum) throw new Error('This model is empty'); return { data: stlOf(r.mesh), sum: r.sum }; }
    if (job.do === 'glb') { const { glbOf } = await import('./model-files.ts'), l = await B.each(job.parts); if (!l.length) throw new Error('This model is empty'); return { data: glbOf(l.map((x) => ({ ...x, name: nameOf(x.s) }))) }; }
    if (job.do !== 'picture') throw new Error('unknown'); const { shoot } = await import('./model-picture.ts'), { sum } = await B.whole(job.parts); if (!sum) return null; const p = shoot(await B.each(job.parts), sum, job.shots, job.w, job.h); return { png: p.png, w: p.w, h: p.h, sum };
  })().then((ok) => { port.postMessage({ ok }); }, (e) => { port.postMessage({ error: String((e as Error)?.message ?? e).slice(0, 200) }); });
}
