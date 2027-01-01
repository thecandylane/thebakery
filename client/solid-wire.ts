// The way of the 3D window and its worker to the models of the desk (docs-wire.ts, desk/solids.ts).
import { wire } from './docs-wire.ts';
import type { Wire } from './docs-wire.ts';
import { clean, thinOf } from './solid-core.ts';

export const MODELS: Wire = wire({ name: 'solids', one: 'model', clean, any: (now) => thinOf(now).length > 0 });
export const bodyHref = (id: string): string => `/live/solids?pic=${id}`;
export interface Brought { mesh: string; w: number; d: number; h: number; color: string; name: string; left: string[] }
// A .stl, .obj or .glb becomes a body of the desk, for a part of a model.
export async function bringBody(f: File): Promise<Brought> { const r = await fetch(`/live/solids?pic=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f }).then((x) => x.json(), () => null) as { ok?: boolean; error?: string; data?: Brought } | null; if (!r?.ok) throw new Error(r?.error ?? 'The desk does not answer'); return r.data!; }
