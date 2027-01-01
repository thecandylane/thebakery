// What the moving parts of Neon rain share: a brush that knows where the camera stands.
import { rgb } from '../core.ts';
export { G, clamp, dith, h2, noise2, smooth } from './paper.ts';
export type { Ctx } from './paper.ts';
export const rgbOf = rgb;
export interface Brush { c: CanvasRenderingContext2D; ox: number; oy: number; pal: string[]; cw: number }   // ox, oy: from a cell of the world to a cell of the screen; cw: how many cells the screen is wide
