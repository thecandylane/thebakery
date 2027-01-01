// The heavy work of the 3D window, in a worker: parts become bodies and holes are cut (solid-build.ts), and a model is measured. The window goes on meanwhile, and ends this worker when the owner says stop.
import { builder } from '../solid-build.ts';
import type { Built, Drawn, Sum } from '../solid-build.ts';
import type { Solid } from '../solid-core.ts';
import { rawOf } from '../solid-raw.ts';
import { bodyHref } from '../solid-wire.ts';
import Module from '../vendor/manifold/manifold.js';

export type Ask = { n: number; do: 'build'; parts: Solid[] } | { n: number; do: 'sum'; parts: Solid[] } | { n: 0; has: string[] };   // has: the bodies the window holds already
export type Answer = { n: number; built?: Built & { fresh: [string, Drawn][] }; sum?: Sum | null; error?: string };
const bytes = async (url: string | URL): Promise<ArrayBuffer> => { const r = await fetch(url); if (!r.ok) throw new Error('A part of 3D did not load'); return r.arrayBuffer(); }, at = (f: string) => new URL(`../vendor/manifold/${f}`, import.meta.url);
const B = builder({ module: Module as never, wasm: () => bytes(at('manifold.wasm')), letters: async () => JSON.parse(new TextDecoder().decode(await bytes(at('letters.json')))), raw: async (id) => rawOf(await bytes(bodyHref(id))) });
let has = new Set<string>(), line: Promise<void> = Promise.resolve();
const port = self as unknown as { postMessage(m: Answer, l?: Transferable[]): void; onmessage: ((e: MessageEvent<Ask>) => void) | null };
port.onmessage = ({ data }) => {
  if ('has' in data) { has = new Set(data.has); return; }
  line = line.then(async () => {
    try {
      if (data.do === 'sum') { port.postMessage({ n: data.n, sum: (await B.whole(data.parts)).sum }); return; }
      const built = await B.build(data.parts, (k) => has.has(k)); for (const [k] of built.fresh) has.add(k); port.postMessage({ n: data.n, built }, built.fresh.flatMap(([, g]) => [g.pos.buffer, g.nor.buffer, g.edge.buffer] as Transferable[]));
    } catch (e) { port.postMessage({ n: data.n, error: String((e as Error)?.message ?? e).slice(0, 200) }); }
  });
};
void B.start().catch(() => { /* the first ask says so */ });
