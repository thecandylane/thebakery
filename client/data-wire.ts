// The way of the Data window to the desk: the looks as papers (docs-wire.ts), and the questions about their files.
import { clean, lookOf } from './data-core.ts';
import type { Look, Src } from './data-core.ts';
import { win, wire } from './docs-wire.ts';
import type { Wire } from './docs-wire.ts';

export const DATA: Wire = wire({ name: 'data', one: 'look', clean, any: (now) => !!lookOf(now).files.length });
export interface Said<T> { data?: T; wrong?: { error: string; line?: number; at?: number }; files: Src[]; gone: string[]; changed: string[]; late: string[] }
// One question about a look as it stands here. What goes wrong with the question is in the answer; that the desk is away is thrown.
export async function ask<T>(op: string, look: Look, more: Record<string, unknown> = {}): Promise<Said<T>> { const r = await DATA.call({ op, look, win, ...more }); if (!r.ok) throw new Error(r.error); return r.data as Said<T>; }
export const stop = (): void => { void DATA.call({ op: 'stop', win }); };
// A file as it was dropped, kept by the desk from here on.
export async function give(f: File): Promise<Src> { const r = await fetch(`/live/data?file=${encodeURIComponent(f.name)}&to=1`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f }).then((x) => x.json(), () => null) as { ok?: boolean; error?: string; data?: Src } | null; if (!r?.ok) throw new Error(r?.error ?? 'The desk does not answer'); return r.data!; }
