// Who lives in Orbit besides its people, and what each of them wants: a row for each kind (core.ts, SPECIES; realm.ts, Cast). What they do to each other is in orbit-life.ts.
// Space is empty, and that is its beauty: out there is always only a whale of starlight with her calf, far off below the towns, and a few ships with sails that the sun pushes. Now and then another creature of space glides by,
// each in its own stretch of it: those are guests (orbit-guests.ts). All the others were brought along by people and live where people live: cats, a dog and robots on the decks, two water bears that carry ore on the rocks, and under the glass of the garden whoever has wings of its own.
import type { Cast } from '../realm.ts';
import { px } from './orbit-move.ts';
import { CATS, DOGS, WINGS } from './orbit-pets.ts';
import { GARDEN } from './orbit-places.ts';

const FAR = { space: 'air', far: true, brain: 'afar', px: 2, mind: 0 }, OUT = { space: 'air', hovers: true }, GREEN = { space: 'air', at: [GARDEN] }, GRASS = ['grass'], DECK = ['deck', 'hall'];
const SPACE = { space: 'air', back: true, eats: [], mind: 0, sense: 0 }, LAWN = { on: GRASS, at: [GARDEN] };   // the creatures of space pass behind the towns
const parts = (...l: [number, number][]) => l.map(([a, b]) => [px(a), px(b)]);
export const cast: Cast = {
  // ---- far off, behind the towns: nobody reaches them
  whale: { ...FAR, beat: 0.5, v: 14, r: 60, min: 1 },
  calf: { ...FAR, beat: 0.9, v: 14, r: 24, min: 1 },
  sunsail: { ...FAR, beat: 0.6, v: 7, r: 20, min: 3 },
  // ---- outside, with work to do
  probe: { ...OUT, v: 9, turn: 0.6, sense: 0, r: 14, mind: 0, eats: [], min: 1, zone: [0.28, 0.5], at: parts([430, 690]), glow: 12 },                                                // an old one, that hangs in the wide gap between the sun farm and the bakery
  drone: { ...OUT, brain: 'drone', v: 92, r: 13, mind: 1, min: 3, glow: 16 },
  lifeline: { ...OUT, brain: 'liner', body: 'liner', v: 26, r: 16, mind: 1, min: 3, dot: '#D8E7FF' },                                                         // somebody in a suit, who works outside on a long line
  bear: { on: ['rock'], v: 11, turn: 2, sense: 90, r: 17, mind: 2, eats: [], min: 2, at: parts([1388, 1446], [1552, 1612]) },                                  // one on each of the rocks where they mine
  // ---- on the decks
  cat: { on: [...DECK, 'roof', 'box'], climbs: true, perch: true, v: 48, turn: 5, sense: 200, r: 14, mind: 3, eats: [], scares: ['mouse'], min: 3, range: 900, pals: CATS },
  dog: { on: [...DECK, 'rock', 'grass'], climbs: true, v: 62, turn: 5, sense: 130, r: 16, mind: 3, eats: [], scares: ['cat', 'hen'], pals: DOGS },
  sweeper: { on: ['deck'], v: 24, turn: 3, sense: 300, r: 13, mind: 0, eats: ['seed'], bite: 0.06, hungry: 0.05, min: 2, at: parts([892, 1060], [1246, 1356]), glow: 14 },
  // ---- under the glass
  bee: { ...GREEN, hovers: true, v: 42, turn: 6, sense: 60, r: 4, mind: 0, eats: [], min: 3, wakes: [6, 19.5], away: true },
  butterfly: { ...GREEN, hovers: true, v: 20, turn: 5, sense: 60, r: 6, mind: 1, eats: [], min: 2, wakes: [6.5, 19], away: true, pals: WINGS },
  finch: { ...GREEN, flock: true, v: 64, turn: 3.4, sense: 120, r: 8, eats: ['seed'], bite: 0.2, hungry: 0.03, min: 4, cap: 4, rests: ['grass', 'tiles'], wakes: [5, 21] },
  firefly: { ...GREEN, hovers: true, v: 14, turn: 3, sense: 50, r: 4, mind: 0, eats: [], min: 5, wakes: [18, 6.5], away: true, glow: 20 },
  hen: { on: GRASS, v: 20, turn: 5, sense: 130, r: 11, mind: 2, eats: ['seed'], bite: 0.1, hungry: 0.03, min: 3, at: parts([1108, 1140], [1150, 1184], [1194, 1232]), wakes: [5, 20.5] },
  // ---- guests in space, far from each other: under the sun farm, over the planet, at a lamp, under the rocks
  krill: { ...SPACE, guest: 2, flock: true, loose: true, hovers: true, v: 30, turn: 4, r: 4, cap: 6, zone: [0.64, 0.74], at: parts([205, 400]) },
  spark: { ...SPACE, guest: 2, flock: true, loose: true, hovers: true, v: 20, turn: 4, r: 3, cap: 6, zone: [0.44, 0.56], at: parts([440, 720]), wakes: [18, 7], glow: 12 },   // crumbs of light that come out when the sun is behind the planet
  sunmoth: { space: 'air', guest: 2, hovers: true, eats: [], v: 32, turn: 5, sense: 80, r: 7, mind: 0, at: parts([270, 310], [888, 960], [1410, 1450]), glow: 8 },
  jelly: { ...SPACE, guest: 2, hovers: true, gait: 'jet', v: 14, turn: 1, r: 14, zone: [0.76, 0.86], at: parts([1262, 1540]), glow: 26 },
  ray: { ...SPACE, guest: 2, ram: true, v: 42, turn: 1.8, r: 13, zone: [0.6, 0.66], at: parts([190, 885]) },
  comet: { ...SPACE, guest: 2, ram: true, v: 190, turn: 1, r: 16, zone: [0.42, 0.5], at: parts([30, 1060]), glow: 26 },
  pike: { ...SPACE, guest: 1, ram: true, v: 70, turn: 1.2, r: 26, zone: [0.54, 0.6], at: parts([30, 885]), wakes: [6, 18] },
  manta: { ...SPACE, guest: 2, ram: true, v: 30, turn: 0.9, r: 34, zone: [0.68, 0.74], at: parts([190, 885]), wakes: [18, 6] },
  // ---- guests on the rocks, in the gallery and under the glass. The large ones of the garden take turns
  star: { on: ['rock'], guest: 2, v: 3, turn: 2, sense: 0, r: 9, mind: 0, eats: [], at: parts([138, 172]) },
  gem: { on: ['rock'], guest: 2, v: 2, turn: 3, sense: 40, r: 7, mind: 0, eats: ['seed'], at: parts([1468, 1494]) },
  mouse: { on: ['hall'], guest: 3, v: 58, turn: 7, sense: 130, r: 6, eats: ['seed'], bite: 0.15, hungry: 0.025, at: parts([744, 880]) },
  chick: { ...LAWN, guest: 2, flock: true, cap: 3, v: 36, turn: 6, sense: 70, r: 5, mind: 2, eats: ['seed'], wakes: [5, 20] },
  hare: { ...LAWN, guest: 1, v: 76, turn: 6, gait: 'jet', sense: 150, r: 13, eats: ['seed'] },
  frog: { ...LAWN, guest: 2, v: 34, turn: 6, gait: 'jet', sense: 90, r: 6, eats: [] },
  owl: { ...GREEN, guest: 3, v: 60, turn: 2.2, sense: 0, r: 17, eats: [], rests: ['tiles'], wakes: [18, 6] },
  goat: { ...LAWN, guest: 1, v: 20, turn: 3, sense: 130, r: 20, mind: 3, eats: ['seed'], wakes: [6, 12] },
  turtle: { ...LAWN, guest: 1, v: 12, turn: 1.2, sense: 90, r: 24, mind: 3, eats: ['seed'], wakes: [12, 18] },
  mossbear: { ...LAWN, guest: 1, v: 12, turn: 2, sense: 90, r: 17, mind: 2, eats: ['seed'], wakes: [18, 23] },
};
export const flocks = [{ sp: 'finch', n: 4, x: 3500 }];
export const keeps = { finch: [0.1, 0.9, 150] };
export const called = { whale: 'star whale', calf: 'star whale calf', sunsail: 'solar sailer', probe: 'old probe', drone: 'parcel drone', lifeline: 'astronaut on a line', bear: 'water bear', cat: 'station cat', dog: 'station dog', sweeper: 'sweeping robot', bee: 'bee', butterfly: 'butterfly', finch: 'finch', firefly: 'firefly', hen: 'hen',
  krill: 'star krill', spark: 'spark', sunmoth: 'sun moth', jelly: 'light jelly', ray: 'star ray', comet: 'comet fish', pike: 'void pike', manta: 'night manta', star: 'rock star', gem: 'crystal snail', mouse: 'deck mouse', chick: 'chick', hare: 'comet hare', frog: 'frog', owl: 'moon owl', goat: 'goat', turtle: 'garden turtle', mossbear: 'moss bear' };
