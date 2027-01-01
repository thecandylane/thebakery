// The inks of the volcano: its ramps, dark to light, and the numbers they have on the paper.
import { clamp } from './paper.ts';

const ROCK = ['#08060B', '#0F0B12', '#18111A', '#241721', '#341D26', '#4A2427', '#692C24', '#8F3820', '#BC4C1E'];
const LAVA = ['#5A0F12', '#8C1713', '#C2260F', '#EA4511', '#FF6E16', '#FF9A24', '#FFC440', '#FFE68A', '#FFF4C4'];
const ASH = ['#130D16', '#1F1621', '#2F1E2A', '#472731', '#68302F', '#93402A', '#C65C26', '#EF8E3C'];
const STEAM = ['#2B2A3A', '#454459', '#6A6880', '#9A96AA', '#CFC8D0'];
const COLD = ['#D8CCFF'], SEA = ['#070810', '#0D111C', '#16202E'], DRAKE = ['#10211F', '#1F403B', '#3C6E60', '#6FA58A'];
// what is near has its own: leaves, wood, thatch, crystal, bone. Each goes from the black of the night to the colour lava light gives it.
const LEAF = ['#070C0D', '#0C1614', '#13241C', '#1F3824', '#36502A', '#5F6B2C', '#94822F', '#C9953A'];
const WOOD = ['#0D090C', '#1A1014', '#2C1A1B', '#472821', '#6B3B25', '#99542A', '#CC7A35', '#F0AC58'];
const GEM = ['#0A1620', '#10303C', '#17505A', '#248284', '#52BDAE', '#A6EBD2', '#EFFFF4'];
const BONE = ['#17111A', '#2C2128', '#4A3A3E', '#74594F', '#A67F62', '#D3AE84', '#F2DDB8'];
const all = [ROCK, LAVA, ASH, STEAM, COLD, SEA, DRAKE, LEAF, WOOD, GEM, BONE];
export const PAL = ['#000000', ...all.flat()];
const at = (k: number) => { const from = 1 + all.slice(0, k).reduce((a, r) => a + r.length, 0); return all[k]!.map((_, i) => from + i); };
export const R = at(0), F = at(1), E = at(2), S = at(3), BOLT = at(4)[0]!, W = at(5), D = at(6), L = at(7), B = at(8), K = at(9), N = at(10);
export const pick = (r: number[], v: number) => r[clamp(Math.floor(v), 0, r.length - 1)]!;
// one step up its own ramp, for what stands in the light of something hot
export const UP = (() => { const t = Uint8Array.from(PAL, (_, i) => i); for (const r of [R, E, S, D, L, B, K, N]) r.forEach((c, i) => { t[c] = r[Math.min(i + 1, r.length - 1)]!; }); return t; })();
