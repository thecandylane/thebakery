// The way of the Whiteboard and the phone to the boards of the desk (docs-wire.ts, desk/boards.ts).
import { clean, thinOf } from './board-core.ts';
import { wire } from './docs-wire.ts';
import type { Wire } from './docs-wire.ts';

export const BOARDS: Wire = wire({ name: 'boards', one: 'board', clean, any: (now) => thinOf(now).length > 0 });
// The pictures of a kind of paper: the address of one, and a new one given to the desk.
export const picsAt = (name: 'boards' | 'slides' | 'designs') => ({ picHref: (id: string): string => `/live/${name}?pic=${id}`, async keepPic(b: Blob): Promise<string> { const r = await fetch(`/live/${name}?pic`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: b }).then((x) => x.json(), () => null) as { ok?: boolean; error?: string; data?: { id: string } } | null; if (!r?.ok) throw new Error(r?.error ?? 'The desk does not answer'); return r.data!.id; } });
export const { picHref, keepPic } = picsAt('boards');
