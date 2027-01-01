// The models of 3D: DATA/solids. How they are kept, their versions and what waits for the owner is papers.ts; what a model is made of is client/solid-core.ts; the heavy work is done in workers (model-work.ts); what a chat may do is solids-agent.ts.
//   GET  /live/solids  as of every paper; ?id&as=stl or glb the model as a file, png a picture of it from four sides, for a chat; ?id&view its bodies as they are cut, for the phone; ?pic a body from a file, in our own form
//   POST /live/solids  as of every paper; ?pic=<name> with a .stl, .obj or .glb as the body: a body for a model; {op: out, chat, out} a card of a chat
// The PNG the owner saves is made in the window, as they look at it (windows/solids.ts).
import { basename, join } from 'node:path';
import { clean, hue, Models as Changes, mm, nameOf, num, sizeOf, solidsOf, wordsOf } from '../client/solid-core.ts';
import type { Part, Solid, Thin } from '../client/solid-core.ts';
import type { Hooks } from './boards.ts';
import { isRaw } from './model-files.ts';
import { doModel } from './model-work.ts';
import { modelDo, pictureOf } from './solids-agent.ts';

import { things } from './papers-agent.ts';
import { papersIn } from './papers.ts';
import type { Kind, Papers, Pics } from './papers.ts';

export type ModelPapers = Papers<Part, Record<string, never>>;
export const FILE = /\.(stl|obj|glb)$/i, titleOf = (name: string): string => basename(name).replace(FILE, '').slice(0, 200) || 'Untitled', PHONE = 250_000;
export interface Brought { mesh: string; w: number; d: number; h: number; color: string; name: string; left: string[]; closed: boolean }
// The store's own folder, where a worker finds the bodies from files.
export const bodiesOf = (data: string): string => join(data, 'solids', 'pics');
export async function bring(name: string, b: Buffer, keep: Pics['keep'], pics: string): Promise<Brought> {
  if (!FILE.test(name)) throw new Error('Only .stl, .obj and .glb files'); const r = await doModel({ do: 'read', pics, name, data: b }), [w, d, h] = r.size; return { mesh: await keep(Buffer.from(r.raw)), w: num(w, 0, 0.01), d: num(d, 0, 0.01), h: num(h, 0, 0.01), color: hue(r.color, '#9aa0a6'), name: titleOf(name).slice(0, 80), left: r.left, closed: r.closed };
}
// A body from a file as a part: on the ground, in the middle.
export const partOf = (g: Brought, id: string, n = 1): Thin => ({ id, k: 'mesh', n, name: g.name, mesh: g.mesh, w: g.w, d: g.d, h: g.h, z: num(g.h / 2), color: g.color });

export function modelsIn(data: string, hooks: Hooks, now?: () => number) {
  const pics = bodiesOf(data), solids = (p: Part[]): Solid[] => solidsOf(p), b64 = (a: Float32Array | Uint32Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
  const kind: Kind<Part, Record<string, never>> = {
    name: 'solids', one: 'model', blank: clean([]), clean, look: () => ({}), same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    text: wordsOf, count: (p) => solids(p).filter((s) => s.k !== 'group').length, size: (p) => solids(p).length * 40, empty: (p) => !solids(p).length, pics: (p) => [...new Set(solids(p).map((s) => s.mesh).filter(Boolean))], holds: isRaw, bring: (name, b, p) => bring(name, b, p.keep, pics),
    Delta: () => Changes as never, ...things('part', (p: Part[]) => solids(p).map((s) => ({ id: s.id, name: nameOf(s) }))),
    most: { body: 2e7, asks: 2e7, steps: 2e5, file: 5e7 }, types: { png: 'image/png', stl: 'model/stl', glb: 'model/gltf-binary' }, agent: (papers, b, who) => modelDo(papers, b, who, pics),
    async read(name, b, p) { const g = await bring(name, b, p.keep, pics); return { title: titleOf(name), delta: [{ parts: [partOf(g, 'body')] }], left: g.left }; },
    async file(d, as) { if (as === 'png') return { data: (await pictureOf(solids(d.delta), 'four', pics)).png }; if (as !== 'stl' && as !== 'glb') throw new Error('unknown'); return { data: Buffer.from((await doModel({ do: as, pics, parts: solids(d.delta) })).data) }; },
    async view(d) {
      const all = solids(d.delta), { l, sum } = await doModel({ do: 'each', pics, parts: all }); if (l.reduce((n, x) => n + x.mesh.tri.length / 3, 0) > PHONE) throw new Error('This model is too big for the phone');
      return { rev: d.rev, title: d.title, size: sum ? sizeOf(sum).map(mm) : null, min: sum?.min, max: sum?.max, parts: l.map(({ s, mesh }) => ({ name: nameOf(s), color: s.color, at: [s.x, s.y, s.z], turn: s.turn, pos: b64(mesh.pos), tri: b64(mesh.tri) })) };
    },
    async act(op, b, own) { if (op !== 'out') throw new Error('unknown'); const o = await hooks.out(String(b.chat), String(b.out)); if (!o) throw new Error('The file is gone'); return own.take(o.name, o.data, '', typeof b.project === 'string' ? b.project : ''); },
  };
  return papersIn(data, kind, now);
}
