// Volcano: what people and animals carry.
import type { Rows } from '../realm.ts';
export const LOADS: Record<string, Rows[]> = {
  bread: [['.bB.bB.', 'bBBbBBb', 'wwwwwww', 'wWwWwWw', '.wwwww.']], loaf: [['.bBBb.', 'bBbBbb', '.bbbb.']], catch: [['..fF..fF', 'fFffFfff', 'wwwwwwww', 'wWwWwWww', '.wwwwww.']], fruits: [['..or.oy.', '.ryorogo', 'wwwwwwww', 'wWwWwWww', '.wwwwww.']],
  wood: [['wWwwwwWw', 'WwwWwwww', '.wwwwWw.']], pot: [['.pppp.', '..PP..', '.pPPp.', 'pPppPp', 'pppppp', '.pppp.']], salt: [['...s....', '.sSSs...', 'sSSsSSs.', 'wwwwwwww', '.wwwwww.']], crystals: [['..c..C..', '.cC.cCc.', 'cCcCcCcc', 'wwwwwwww', '.wwwwww.']], bundle: [['wwwww', 'wWWWw', 'wwwww']],
};
const L = { w: '#6B3B25', W: '#99542A' };
export const LOAD_PAL: Record<string, Record<string, string>> = { bread: { ...L, b: '#CC7A35', B: '#F0AC58' }, loaf: { b: '#CC7A35', B: '#F0AC58' }, catch: { ...L, f: '#8A94AA', F: '#CFC8D0' }, fruits: { ...L, o: '#EF8E3C', r: '#C2260F', y: '#FFC440', g: '#5F6B2C' }, wood: L, pot: { p: '#A8522E', P: '#E08A5A' }, salt: { ...L, s: '#9A96AA', S: '#EDE8EE' }, crystals: { ...L, c: '#248284', C: '#A6EBD2' }, bundle: L, morsel: { f: '#8A94AA', F: '#CFC8D0', e: '#1A1010' } };
