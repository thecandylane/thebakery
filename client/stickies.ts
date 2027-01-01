// The notes that stand on the desk as small windows of their own. Which ones is kept here, in this browser; where each stands is in the desk's layout, as of any window (desktop.ts).
import type { WinDef } from './registry.ts';
import type { Rect } from './types.ts';
import { TINTS } from './note-core.ts';
import type { Tint } from './note-core.ts';

export interface Sticky { id: string; title: string; color: Tint; fresh?: true }   // fresh: nothing is written on it yet, so the desk does not know it
const KEY = 'bakery.stickies.v1', ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/, MOST = 40, W = 264, H = 264, GAP = 12;
export const cleanSticky = (v: unknown): Sticky | null => {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>; if (typeof o.id !== 'string' || !ID.test(o.id)) return null;
  return { id: o.id, title: typeof o.title === 'string' && o.title ? o.title.slice(0, 80) : 'New note', color: typeof o.color === 'string' && Object.hasOwn(TINTS, o.color) ? o.color as Tint : 'yellow', ...(o.fresh === true ? { fresh: true as const } : {}) };
};
export const readStickies = (): Sticky[] => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l.flatMap((x) => cleanSticky(x) ?? []).filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i).slice(0, MOST) : []; } catch { return []; } };
export const writeStickies = (l: Sticky[]): void => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* the desk works without storage */ } };
export const stickyId = (s: { id: string }): string => `n:${s.id}`, isSticky = (id: string): boolean => id.startsWith('n:');
export const stickyWin = (s: Sticky): WinDef => ({ id: stickyId(s), title: s.title, color: 'yellow', icon: 'notepad', src: `windows/notepad.html?note=${s.id}${s.fresh ? '&fresh' : ''}`, x: 320, y: 60, w: W, h: H, start: 'closed', can: ['note.is', 'note.show', 'note.gone'], guard: false });
// The first place where it lies on no other sticky; when the desk is full of them, a little beside the last.
export function freeSpot(area: { w: number; h: number }, left: number, others: readonly Rect[]): { x: number; y: number } {
  const x0 = left + 24, y0 = 36, over = (x: number, y: number) => others.some((o) => x < o.x + o.w && o.x < x + W && y < o.y + o.h && o.y < y + H);
  for (let y = y0; y + H <= area.h; y += H + GAP) for (let x = x0; x + W <= area.w; x += W + GAP) if (!over(x, y)) return { x, y };
  const n = others.length % 8; return { x: x0 + n * 28, y: y0 + n * 28 };
}
