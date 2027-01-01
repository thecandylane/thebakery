// Pure window-manager logic: no DOM, no storage.
import type { Geo, Rect } from './types.ts';

export type WinState = 'open' | 'min' | 'closed';
export interface WinFrame extends Rect { state: WinState }
export interface Layout { order: string[]; wins: Record<string, WinFrame>; mods: Record<string, boolean> }
export interface Entry extends Rect { id: string; start: WinState; edge?: 'r' | 'b' | 'rb' }

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const STATES: readonly string[] = ['open', 'min', 'closed'];

// rect and area are { x, y, w, h } and { w, h }, in px. left: the strip the sidebar keeps; a window never slides under it.
export function clamp(rect: Rect, area: { w: number; h: number }, left = 0): Rect {
  const w = Math.min(Math.max(rect.w, 200), area.w - left);
  const h = Math.min(Math.max(rect.h, 120), area.h);
  const y = Math.min(Math.max(rect.y, 0), Math.max(0, area.h - 26));
  const x = left ? Math.max(left, Math.min(rect.x, area.w - 80)) : Math.min(Math.max(rect.x, 80 - w), area.w - 80);
  return { x, y, w, h };
}

// The desk the default frames were laid out for.
const DESIGN = { w: 1440, h: 866 };

// The default frame of e on a desk of this size: an edge window keeps its gap to the right and/or bottom edge, any other stands whole on the desk while it fits there.
export function anchor(e: Entry, area: { w: number; h: number }): Rect {
  const r = { x: e.x, y: e.y, w: e.w, h: e.h };
  r.x = Math.max(0, e.edge === 'r' || e.edge === 'rb' ? area.w - (DESIGN.w - e.x) : Math.min(e.x, area.w - e.w));
  r.y = Math.max(0, e.edge === 'b' || e.edge === 'rb' ? area.h - (DESIGN.h - e.y) : Math.min(e.y, area.h - e.h));
  return r;
}

// The frame of e drawn on this desk: one still at e's default (never saved, or saved by an older build) sits on the real
// edges, so it follows the desk when it grows (full screen); a frame the owner moved is kept.
export const placed = (e: Entry, f: Rect, area: { w: number; h: number }): Rect =>
  (f.x === e.x && f.y === e.y && f.w === e.w && f.h === e.h ? anchor(e, area) : f);

export function mergeLayout(registry: readonly Entry[], saved: unknown): Layout {
  const s: Record<string, unknown> = saved && typeof saved === 'object' ? saved as Record<string, unknown> : {};
  const sw: Record<string, unknown> = s.wins && typeof s.wins === 'object' ? s.wins as Record<string, unknown> : {};
  const wins: Record<string, WinFrame> = {};
  for (const r of registry) {
    let w = (Object.hasOwn(sw, r.id) ? sw[r.id] : null) as Partial<Record<keyof WinFrame, unknown>> | null; if (r.id === 'crawler' && w?.x === 1430) w = { ...w, x: r.x };   // its first place ran off the right edge
    if (r.id === 'scenes' && w?.w === 300 && w.h === 190) w = { ...w, x: r.x, y: r.y, w: r.w, h: r.h };   // its first size had no room for the pictures
    wins[r.id] = w && typeof w === 'object' && isNum(w.x) && isNum(w.y) && isNum(w.w) && isNum(w.h)
      && w.w > 0 && w.h > 0 && typeof w.state === 'string' && STATES.includes(w.state)
      ? { x: w.x, y: w.y, w: w.w, h: w.h, state: w.state as WinState }
      : { x: r.x, y: r.y, w: r.w, h: r.h, state: r.start };
  }
  const ids = registry.map((r) => r.id);
  const known = (Array.isArray(s.order) ? s.order : []).filter((id) => ids.includes(id));
  const order = [...new Set([...known, ...ids])];
  const mods: Record<string, boolean> = {};
  if (s.mods && typeof s.mods === 'object') {
    for (const [id, on] of Object.entries(s.mods)) if (typeof on === 'boolean') mods[id] = on;
  }
  return { order, wins, mods };
}

export function parseCommand(line: unknown): { cmd: string; arg: string } {
  const [cmd = '', arg = ''] = String(line ?? '').trim().split(/\s+/);
  return { cmd, arg };
}

// The part of r that is not inside o, as up to four rects.
function minus(r: Rect, o: Rect): Rect[] {
  const x1 = Math.max(r.x, o.x), y1 = Math.max(r.y, o.y);
  const x2 = Math.min(r.x + r.w, o.x + o.w), y2 = Math.min(r.y + r.h, o.y + o.h);
  if (x1 >= x2 || y1 >= y2) return [r];
  return [
    { x: r.x, y: r.y, w: r.w, h: y1 - r.y },
    { x: r.x, y: y2, w: r.w, h: r.y + r.h - y2 },
    { x: r.x, y: y1, w: x1 - r.x, h: y2 - y1 },
    { x: x2, y: y1, w: r.x + r.w - x2, h: y2 - y1 },
  ].filter((p) => p.w > 0 && p.h > 0);
}

// Outer rectangle plus one hole per rect. With evenodd, two overlapping holes would fill
// their overlap again, so each rect is cut by the ones before it and the holes never overlap.
export function clipPathFor(area: { w: number; h: number }, rects: readonly Rect[]): string {
  const done: Rect[] = [];
  const holes: Rect[] = [];
  for (const r of rects) {
    const x1 = Math.max(r.x, 0), y1 = Math.max(r.y, 0);
    const x2 = Math.min(r.x + r.w, area.w), y2 = Math.min(r.y + r.h, area.h);
    if (x1 >= x2 || y1 >= y2) continue;
    const inside = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    holes.push(...done.reduce<Rect[]>((pieces, o) => pieces.flatMap((p) => minus(p, o)), [inside]));
    done.push(inside);
  }
  const d = holes.map((p) => ` M${p.x} ${p.y}H${p.x + p.w}V${p.y + p.h}H${p.x}Z`).join('');
  return `path(evenodd, "M0 0H${area.w}V${area.h}H0Z${d}")`;
}

// Adds a window that appeared after start (a widget). An existing frame is kept.
export function addWin(layout: Layout, e: Entry): void {
  layout.wins[e.id] ??= { x: e.x, y: e.y, w: e.w, h: e.h, state: e.start };
  if (!layout.order.includes(e.id)) layout.order.push(e.id);
}

export function dropWin(layout: Layout, id: string): void {
  delete layout.wins[id];
  layout.order = layout.order.filter((o) => o !== id);
}

const EDGE = 12;
const fill = (area: { w: number; h: number }, left: number): Rect => ({ x: left, y: 0, w: area.w - left, h: area.h });

// Where a window lands when a drag is released with the pointer here (desk coordinates), or null for no snap.
// The top edge wins over the sides, so a corner fills the desk. The desk starts at `left`.
export function snapTarget(pointer: { x: number; y: number }, area: { w: number; h: number }, left = 0): Rect | null {
  if (pointer.y <= EDGE) return fill(area, left);
  const half = Math.floor((area.w - left) / 2);
  if (pointer.x <= left + EDGE) return { x: left, y: 0, w: half, h: area.h };
  if (pointer.x >= area.w - EDGE) return { x: left + half, y: 0, w: area.w - left - half, h: area.h };
  return null;
}

// Double-click on a title bar: fill the desk, or go back to the frame before the fill.
export function toggleFill(cur: Rect, before: Rect | undefined, area: { w: number; h: number }, left = 0): { rect: Rect; before?: Rect } {
  const f = fill(area, left);
  const isFill = cur.x === left && cur.y === 0 && cur.w >= f.w && cur.h >= f.h;
  if (isFill && before) return { rect: clamp(before, area, left) };
  return isFill ? { rect: cur } : { rect: f, before: { ...cur } };
}

const STEP = 20;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// Alt+Arrow moves by 20 px, Alt+Shift+Arrow resizes by 20 px. Null when the key is no arrow.
export function keyStep(rect: Rect, key: string, shift: boolean, area: { w: number; h: number }, left = 0): Rect | null {
  const d = Object.hasOwn(ARROWS, key) ? ARROWS[key]! : null;
  if (!d) return null;
  const [dx, dy] = d.map((v) => v * STEP) as [number, number];
  return clamp(shift ? { ...rect, w: rect.w + dx, h: rect.h + dy } : { ...rect, x: rect.x + dx, y: rect.y + dy }, area, left);
}

// Does the circle at (x, y) with radius r touch the rect.
export function circleHitsRect(x: number, y: number, r: number, rect: Rect): boolean {
  const nx = Math.min(Math.max(x, rect.x), rect.x + rect.w), ny = Math.min(Math.max(y, rect.y), rect.y + rect.h);
  return (x - nx) ** 2 + (y - ny) ** 2 <= r * r;
}

// The front-most open window under the point, or null. wins is in z order, the top one last.
export function topWinAt<T extends Rect>(wins: readonly T[], x: number, y: number): T | null {
  for (let i = wins.length - 1; i >= 0; i--) {
    const w = wins[i]!;
    if (x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h) return w;
  }
  return null;
}

// What a mod with the desk grant sees, in desk coordinates. wins is in z order, the top one last; the shelf sits under the desk.
export function buildGeo(area: { w: number; h: number }, wins: readonly Rect[], guard: readonly Rect[]): Geo {
  const r = (v: Rect): Rect => ({ x: Math.round(v.x), y: Math.round(v.y), w: Math.round(v.w), h: Math.round(v.h) });
  return {
    w: Math.round(area.w), h: Math.round(area.h),
    wins: wins.map((w, i) => ({ ...r(w), front: i === wins.length - 1 })),
    guard: guard.map(r),
    shelfY: Math.round(area.h),
  };
}

// z-index of the window at place i of the z order. #sea1 sits at 500: the front window is above it, every other window below it.
export const FRONT_Z = 600;
export const windowZ = (i: number, front: boolean): number => (front ? FRONT_Z : 10 + i);
