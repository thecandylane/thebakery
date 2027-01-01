// Types for people and agents who write a Bakery mod. A mod is one plain script that uses the global `bakery`.
// Self-contained on purpose: copy this file next to your mod.

interface BakeryRect { x: number; y: number; w: number; h: number }
interface BakeryGeo { w: number; h: number; wins: (BakeryRect & { front: boolean })[]; guard: BakeryRect[]; shelfY: number }
type BakeryFeedEvent =
  | { type: 'snapshot'; threads: number; working: number; needs: number }
  | { type: 'activity'; thread: string }
  | { type: 'approval.resolved'; thread: string; decision: 'allow' | 'deny' };

interface Bakery {
  readonly id: string;
  readonly seed: number;
  readonly reduced: boolean;
  readonly width: number;
  readonly height: number;
  /** Overlay only. Cleared before each frame callback. */
  readonly ctx: OffscreenCanvasRenderingContext2D;
  /** Widget only: document.body. */
  readonly root: HTMLElement;
  /** Needs the desk grant, else null. */
  readonly geo: BakeryGeo | null;
  /** Needs the feed grant. */
  on(fn: (e: BakeryFeedEvent) => void): void;
  /** Overlay: once per tick. Widget: once per animation frame. */
  frame(fn: (t: number, dt: number) => void): void;
  /** Overlay only. Grid rows use palette digits 0-9 A-F; any other character is clear. */
  sprite(grid: string[], x: number, y: number, scale: number, flip?: boolean): void;
  /** Needs the desk grant: disturb the desk text near (x, y). r is clamped to 8..48. */
  at(x: number, y: number, r: number): void;
  /** Needs the storage grant; without it get returns undefined and set does nothing. */
  readonly store: {
    get(key: string): unknown;
    set(key: string, value: unknown): void;
    onChange(fn: (key: string, value: unknown) => void): void;
  };
  /** Needs the sound grant. f is clamped to 80..2000 Hz, ms to 10..200. */
  blip(f: number, ms: number): void;
}

declare const bakery: Bakery;
