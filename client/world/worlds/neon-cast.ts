// Who lives in Neon rain besides its people, and what each of them wants: a row for each kind (core.ts, SPECIES; realm.ts, Cast). What they do to each other is in neon-life.ts.
// It is a town in the rain and no zoo: a few of each, where they would be. One looks down on the canal and the harbour: the ducks are on top, and a fish is a flat shape under the surface, never a picture from the side.
import type { Cast } from '../realm.ts';
import { CATS, GLOWS, KOI, PIGEONS } from './neon-art.ts';
import { CANALS, DOCKS, STEPS } from './neon-places.ts';

const AIR = { space: 'air' }, STREET = ['street', 'lane'], PARK = [20, 500], [STEP, STEP2, QUAY] = STEPS.map(([a, b]) => [a * 3 + 8, b * 3 - 8]) as [number[], number[], number[]];
export const cast: Cast = {
  // ---- in the air: pigeons, crows and gulls by day; by night an owl, and a moth here and there at a lamp
  pigeon: { ...AIR, flock: true, v: 74, turn: 3, sense: 190, r: 9, eats: ['seed'], bite: 0.12, hungry: 0.03, cap: 12, min: 12, zone: [0.2, 0.62], rests: ['ledge', 'tiles', 'roof', 'awning'], pals: PIGEONS, wakes: [5.5, 21.5], dot: '#7A84AE' },
  crow: { ...AIR, v: 86, turn: 2.6, sense: 260, r: 14, mind: 2, eats: ['scrap', 'seed'], bite: 0.3, hungry: 0.018, min: 3, at: [[1120, 2700], [40, 1000], [2700, 4000]], zone: [0.15, 0.6], rests: ['wire', 'ledge', 'bough', 'roof', 'bar', 'tiles'], wakes: [5, 21.5] },
  gull: { ...AIR, v: 82, turn: 2, sense: 260, r: 16, mind: 2, eats: ['scrap'], bite: 0.45, hungry: 0.018, min: 2, at: [[4080, 4790]], zone: [0.12, 0.7], rests: ['beam', 'crate'], wakes: [4.5, 22.5] },
  owl: { ...AIR, v: 72, turn: 2.2, sense: 340, r: 15, mind: 2, eats: ['rat'], bite: 0.6, hungry: 0.014, min: 1, zone: [0.12, 0.6], rests: ['bough', 'tiles', 'wire', 'roof'], wakes: [18.5, 6.5], away: true },
  moth: { ...AIR, hovers: true, v: 30, turn: 5, sense: 70, r: 5, mind: 0, hungry: 0, min: 4, at: [[1400, 1900], [2000, 2700], [540, 1000], [3300, 4000]], zone: [0.3, 0.8], glow: 9, wakes: [18.5, 6], away: true },
  drone: { ...AIR, hovers: true, brain: 'drone', v: 96, r: 13, min: 3, glow: 16 },
  // ---- at the canal
  duck: { space: 'top', v: 17, turn: 2, sense: 90, r: 12, min: 2, at: [CANALS] },
  duckling: { space: 'top', v: 24, turn: 3, sense: 60, r: 6, min: 3, at: [CANALS] },
  heron: { on: ['boat'], v: 11, turn: 4, sense: 260, r: 20, mind: 3, min: 1, at: [[1000, 1060]], wakes: [4.5, 22.5] },   // on the roof of a moored boat, as they stand in every town with canals
  // ---- on the walls and roofs, and at the bins
  cat: { on: ['ledge', 'roof', 'awning', 'bin', 'tiles', 'deck', 'street', 'lane', 'crate', 'bar'], climbs: true, perch: true, v: 48, turn: 5, sense: 200, r: 13, mind: 3, eats: ['rat'], scares: ['pigeon'], bite: 0.5, hungry: 0.013, min: 4, at: [[1120, 2000], [2100, 2760], [500, 1110], [2800, 4760]], range: 700, pals: CATS },
  pup: { on: STREET, climbs: true, v: 58, turn: 5, sense: 200, r: 12, mind: 4, eats: ['scrap', 'seed'], scares: ['cat', 'pigeon'], bite: 0.15, hungry: 0.02, min: 1, at: [[1150, 3600]], range: 700 },
  dog: { on: STREET, v: 62, turn: 5, sense: 120, r: 15, mind: 3, scares: ['cat', 'pigeon'] },
  rat: { on: STREET, climbs: true, v: 66, turn: 7, sense: 170, r: 7, eats: ['seed', 'scrap'], bite: 0.12, hungry: 0.03, min: 2, at: [[2000, 2500], [3000, 4000]], range: 300, wakes: [19, 6.5], away: true },
  tanuki: { on: [...STREET, 'bin'], climbs: true, v: 34, turn: 4, sense: 180, r: 16, mind: 3, eats: ['scrap'], bite: 0.2, hungry: 0.012, min: 1, wakes: [18, 6.5], away: true, range: 1500 },
  fox: { on: ['street', 'lawn'], climbs: true, v: 66, turn: 4, sense: 250, r: 15, mind: 3, eats: ['scrap'], bite: 0.3, hungry: 0.013, min: 1, at: [[30, 500]], wakes: [17, 7], away: true },   // of the shrine
  // ---- those that were built
  sweeper: { on: STREET, climbs: true, v: 24, turn: 3, sense: 300, r: 13, mind: 0, eats: ['seed', 'scrap'], bite: 0.06, hungry: 0.05, min: 2, glow: 16, at: [[1110, 2500], [2500, 4010]], range: 700 },
  bolt: { on: STREET, climbs: true, v: 22, turn: 3, sense: 160, r: 10, mind: 3, min: 1, glow: 18, at: [[1250, 2900]] },
  // ---- guests (land.ts, visit): kinds that live here too, seen now and then. In the air:
  swift: { ...AIR, guest: 2, flock: true, loose: true, v: 125, turn: 4, sense: 90, r: 6, cap: 4, zone: [0.02, 0.34], wakes: [5, 20.5], away: true },
  bat: { ...AIR, guest: 3, flock: true, loose: true, v: 92, turn: 5, sense: 170, r: 8, cap: 3, zone: [0.12, 0.55], wakes: [19.5, 6], away: true },
  midge: { ...AIR, guest: 1, flock: true, loose: true, hovers: true, v: 34, turn: 7, sense: 60, r: 3, mind: 0, cap: 4, zone: [0.5, 0.8] },
  firefly: { ...AIR, guest: 3, body: 'spark', flock: true, loose: true, hovers: true, v: 15, turn: 3, sense: 60, r: 4, mind: 0, cap: 3, at: [PARK], zone: [0.68, 0.95], wakes: [18.5, 6], away: true, glow: 20 },
  dragonfly: { ...AIR, guest: 2, hovers: true, v: 95, turn: 6, sense: 150, r: 7, at: [[560, 1060]], zone: [0.72, 0.95], wakes: [6, 20], away: true },
  falcon: { ...AIR, guest: 2, v: 120, turn: 2, sense: 420, r: 16, mind: 3, scares: ['pigeon'], zone: [0.02, 0.3], rests: ['beam', 'bar', 'roof'], wakes: [6, 20], away: true },   // high on the edge of a roof
  // no animals but pictures of light over the signs: a round of little fishes, and a ray
  neonfish: { ...AIR, guest: 3, body: 'holo', px: 3, flock: true, loose: true, hovers: true, v: 26, turn: 1.6, sense: 0, r: 10, mind: 0, cap: 3, at: [[1560, 2260]], zone: [0.02, 0.15], pals: GLOWS, glow: 14 },
  lightray: { ...AIR, guest: 2, body: 'holo', px: 3, hovers: true, v: 24, turn: 0.8, sense: 0, r: 24, mind: 0, at: [[2750, 4010]], zone: [0.2, 0.4], glow: 40 },
  // at the water: some have come out of it onto a step, the others are seen from above, under its surface
  otter: { on: ['step'], guest: 3, v: 20, turn: 3, sense: 160, r: 15, mind: 4, at: [STEP] },
  turtle: { on: ['step'], guest: 2, v: 7, turn: 2, sense: 60, r: 10, mind: 4, at: [STEP2], wakes: [6, 21] },
  frog: { on: ['step'], guest: 2, v: 34, turn: 6, gait: 'jet', sense: 60, r: 6, at: [STEP2], wakes: [19, 7] },
  seal: { on: ['step'], guest: 3, v: 10, turn: 2, sense: 160, r: 20, mind: 4, at: [QUAY] },
  crab: { on: ['street'], guest: 2, v: 24, turn: 6, sense: 90, r: 9, at: [[4180, 4760]], range: 200 },
  koi: { space: 'top', guest: 2, body: 'deep', v: 16, turn: 2, sense: 60, r: 10, mind: 0, at: [CANALS], pals: KOI },
  dace: { space: 'top', guest: 1, body: 'deep', v: 28, turn: 2, sense: 60, r: 10, mind: 0, at: [CANALS] },
  catfish: { space: 'top', guest: 1, body: 'deep', v: 11, turn: 2, sense: 60, r: 16, mind: 0, at: [CANALS] },
  herring: { space: 'top', guest: 1, body: 'deep', v: 32, turn: 2, sense: 60, r: 10, mind: 0, at: [DOCKS] },
  jelly: { space: 'top', guest: 2, body: 'deep', v: 5, turn: 1, sense: 0, r: 10, mind: 0, at: [DOCKS], glow: 22 },
  // in the park: the small ones; and by night one of the deer of the shrine (stage sends the one before home)
  rabbit: { on: ['lawn'], guest: 2, climbs: true, v: 58, turn: 6, sense: 120, r: 9, eats: ['seed'], bite: 0.12, hungry: 0.025, at: [PARK] },
  squirrel: { on: ['lawn', 'bough', 'street'], guest: 2, climbs: true, v: 66, turn: 7, sense: 150, r: 8, eats: ['seed'], bite: 0.25, hungry: 0.025, at: [PARK], range: 300, wakes: [5.5, 20] },
  hog: { on: ['lawn'], guest: 2, v: 14, turn: 3, sense: 80, r: 8, eats: ['seed'], bite: 0.3, hungry: 0.016, at: [PARK], wakes: [18, 7], away: true },
  beetle: { on: ['lawn'], guest: 1, v: 9, turn: 4, sense: 50, r: 4, mind: 0, at: [PARK] },
  snail: { on: ['lawn'], guest: 1, v: 2, turn: 3, sense: 40, r: 5, mind: 0, at: [PARK] },
  deer: { on: ['lawn'], guest: 2, climbs: true, v: 20, turn: 3, sense: 150, r: 19, mind: 3, eats: ['seed'], bite: 0.1, hungry: 0.014, at: [PARK], wakes: [20, 5.5], away: true },
  doe: { on: ['lawn'], guest: 2, climbs: true, v: 20, turn: 3, sense: 150, r: 19, mind: 3, eats: ['seed'], bite: 0.1, hungry: 0.014, at: [PARK], wakes: [20, 5.5], away: true },
  fawn: { on: ['lawn'], guest: 2, climbs: true, v: 26, turn: 4, sense: 100, r: 12, mind: 2, eats: ['seed'], bite: 0.2, hungry: 0.014, at: [PARK], wakes: [20, 5.5], away: true },
  // in the town: a mouse in the street, and a gecko at the edge of a lit sign, where the moths come
  mouse: { on: ['street'], guest: 2, v: 50, turn: 7, sense: 120, r: 5, eats: ['seed'], bite: 0.15, hungry: 0.025, at: [[1150, 2500]], range: 260 },
  gecko: { on: ['sign'], guest: 2, v: 40, turn: 6, sense: 60, r: 9, mind: 1, at: [[1470, 1566]] },
};
export const flocks = [{ sp: 'pigeon', n: 6, x: 1900 }, { sp: 'pigeon', n: 6, x: 3650 }];
export const keeps = { pigeon: [0.25, 0.6, 700] };
export const called = { pigeon: 'pigeon', crow: 'crow', gull: 'gull', owl: 'owl', moth: 'moth', drone: 'delivery drone', duck: 'duck', duckling: 'duckling', heron: 'heron', cat: 'roof cat', pup: 'street dog', dog: 'dog on a walk', rat: 'rat', tanuki: 'raccoon dog', fox: 'fox', sweeper: 'sweeping robot', bolt: 'small lost robot',
  swift: 'swift', bat: 'bat', midge: 'midge', firefly: 'firefly', dragonfly: 'dragonfly', falcon: 'falcon', neonfish: 'fish of light', lightray: 'ray of light', otter: 'otter', turtle: 'pond turtle', frog: 'frog', seal: 'harbour seal', crab: 'crab', koi: 'koi', dace: 'dace', catfish: 'catfish', herring: 'herring', jelly: 'jellyfish',
  rabbit: 'rabbit', squirrel: 'squirrel', hog: 'hedgehog', beetle: 'beetle', snail: 'snail', deer: 'stag', doe: 'doe', fawn: 'fawn', mouse: 'mouse', gecko: 'gecko' };
