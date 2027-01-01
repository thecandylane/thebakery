// Who lives in the frozen north: a row for each kind, as SPECIES has them (core.ts). There are few of each, so that one can see what every one of them does, and each keeps to its own place
// (at, in pixels): the fjord, the wild plain, the village, the camp on the ice, the woods, and the water below. A walker never leaves its stretch. Others are guests (guest: how often it is the one that comes):
// they live here too, but one sees them now and then. The first stretch of a guest is where it goes, the others only how it may come.
import { KIN, type Rows } from './north-art.ts';
import { GLACIER, SHORE } from './north-paint.ts';

const flap = (...s: string[][]): Rows[] => s;
KIN.bunting = { px: 2, step: 8, beat: { fly: 15, peck: 5 }, pal: { b: '#F1F3FA', k: '#1B1D3F', l: '#AEB8DC', o: '#E88A5A' }, art: {
  walk: flap(['...bb.', '.lbbko', 'kbbbb.', '..k.k.'], ['...bb.', '.lbbko', 'kbbbb.', '...kk.']), peck: flap(['......', '.lbb..', 'kbbbb.', '..k.ko'], ['...bb.', '.lbbko', 'kbbbb.', '..k.k.']),
  fly: flap(['..kk....', '...bb...', 'k.lbbbo.', '.kbbb...'], ['........', 'k.lbbbo.', '.kbbbb..', '...bk...'], ['........', 'k.lbbbo.', '.kbbbb..', '........']) } };
KIN.kit = { px: 2, step: 9, beat: { sleep: 0.8 }, pal: { b: '#E3E7F4', l: '#AEB8DC', d: '#8C96BE', n: '#0B0B1A', e: '#0B0B1A' }, art: {
  walk: flap(['.........b.b.', '.l.......bbb.', 'lbb.bbbbbbeb.', '.bbbbbbbbbbbn', '..bbbbbbbbl..', '...b.d..d.b..', '...b.d..d.b..'], ['.........b.b.', 'll.......bbb.', '.bb.bbbbbbeb.', '.bbbbbbbbbbbn', '..bbbbbbbbl..', '..b...dd...b.', '.b....dd....b']), sleep: flap(['..........', '..bbbbb...', '.bbbbbbbb.', 'bbblllbebn', 'lbbbbbbbbb'], ['..........', '..........', '.bbbbbbbb.', 'bbblllbebn', 'lbbbbbbbbb']) } };
KIN.bat = { px: 2, beat: { fly: 13, hang: 0.5 }, pal: { b: '#8A5A78', d: '#5A3A5E', l: '#C98F9A', e: '#FFE093' }, art: {
  hang: flap(['.dd.', 'dbbd', 'dbbd', 'dbbd', '.ll.', '.eb.'], ['.dd.', 'dbbd', 'dbbd', 'dbbd', '.ll.', '.bb.']), fly: flap(['d..........d', 'dd...bb...dd', '.dddbbbldd..', '..ddbbbe....'], ['............', '....bbb.....', 'ddddbbbldddd', 'd.dd.bbe.d.d'], ['.....bb.....', '..ddbbbld...', '.dddbbbeddd.', 'dd........dd']) } };
KIN.tern = { px: 2, beat: { fly: 6, glide: 1, stand: 1, float: 1 }, pal: { w: '#EEF1FA', l: '#AEB8DC', k: '#14142C', r: '#FF7A4D' }, art: {
  fly: flap(['.....l........', '.....lw.......', '......lww.....', 'l......wwwkk..', '.llllwwwwwwkrr', 'll...wwwww....'], ['..............', '..............', 'l..lllwwwkk...', '.llllwwwwwwkrr', 'll...wwwww....', '..............'], ['..............', '..............', 'l......wwwkk..', '.llllwwwwwwkrr', 'll..lwwwww....', '...ll.........']),
  glide: flap(['..............', 'll............', '..llllwwwkk...', '.llllwwwwwwkrr', 'll...wwwww....']), stand: flap(['.......kk..', '......wkkrr', '..llwwww...', 'lllwwwww...', '....r.r....']), float: flap(['.......kk..', '......wkkrr', 'lllwwwww...', '.llwwwww...']) } };

const px = (a: number, b: number): [number, number] => [a * 3, b * 3], FJORD = px(GLACIER + 8, 332), PLAIN = px(344, 455), PINES = px(810, 872), VILLAGE = px(884, 1110), CAMP = px(1114, 1388), WOODS = px(1396, 1588), HERD = px(1400, 1556), EDGE = px(1516, 1596), SEA = px(GLACIER + 10, SHORE - 40);
const K = (o: Record<string, unknown>) => ({ body: 'kin', home: 0, mind: 2, turn: 2, sense: 0, eats: [], bite: 0, hungry: 0.005, breed: 0, cap: 12, min: 1, ...o });
const land = (brain: string, o: Record<string, unknown>) => K({ space: 'floor', brain, ...o }), wing = (brain: string, o: Record<string, unknown>) => K({ space: 'air', brain, ...o }), deep = (brain: string, o: Record<string, unknown>) => K({ space: 'water', brain, ...o }), fish = (o: Record<string, unknown>) => K({ space: 'water', swimmer: true, at: [SEA], ...o });
const ROAD = px(1050, 1588), GUEST = (guest: number, cap = 1) => ({ guest, cap, min: 0 });
export const CAST: Record<string, any> = {
  // on the ice and the snow. back: how far behind the edge its path lies, in px, where vessels and houses then hide it (in the woods all go just before the trees); the others walk in front of all that is painted
  bear: land('n_bear', { v: 26, r: 28, back: 30, hungry: 0.009, mind: 4, eats: ['seal'], tracks: 13, at: [px(348, 423)], dot: '#E9EAF2' }),
  cub: land('n_cub', { min: 2, v: 24, r: 16, back: 30, tracks: 9, at: [px(350, 450)], dot: '#F2F3F8' }),
  fox: land('n_fox', { min: 2, v: 38, r: 16, back: 28, hungry: 0.011, mind: 3, eats: ['lemming'], tracks: 11, at: [PLAIN, WOODS], dot: '#F1F3FA' }),
  wolf: land('n_wolf', { min: 2, v: 36, r: 22, back: 48, hungry: 0.007, mind: 3, eats: ['hare'], tracks: 12, at: [px(1545, 1660)], dot: '#8E97B4' }),
  husky: land('n_husky', { v: 40, r: 18, mind: 4, tracks: 12, at: [VILLAGE], dot: '#3F4670' }),
  reindeer: land('n_deer', { min: 3, v: 24, r: 28, back: 28, tracks: 14, at: [HERD], dot: '#8A6C6A' }),
  fawn: land('n_deer', { v: 26, r: 18, back: 28, tracks: 10, at: [HERD], dot: '#A5857C' }),
  muskox: land('n_ox', { min: 2, v: 15, r: 28, back: 34, tracks: 14, at: [CAMP], dot: '#5A3A3E' }),
  calf: land('n_ox', { v: 17, r: 16, back: 34, tracks: 9, at: [CAMP], dot: '#7A5550' }),
  hare: land('n_hare', { min: 2, v: 52, r: 12, back: 28, tracks: 13, at: [EDGE], dot: '#EEF1FA' }),
  lemming: land('n_lemming', { min: 3, v: 30, r: 7, at: [WOODS], dot: '#C98F5A' }),
  stoat: land('n_stoat', { ...GUEST(3), v: 56, r: 10, hungry: 0.01, eats: ['lemming'], at: [px(1482, 1588), ROAD], dot: '#F2F4FB' }),
  lynx: land('n_lynx', { ...GUEST(3), v: 30, r: 20, hungry: 0.012, mind: 3, eats: ['hare'], tracks: 12, at: [WOODS, ROAD], dot: '#CDB9A4' }),
  ptarmigan: land('n_ptarmigan', { min: 2, v: 13, r: 10, at: [PLAIN], dot: '#F1F3FA' }),
  brownbear: land('n_sleeper', { v: 0, r: 40, at: [WOODS], dot: '#7A4F42' }),
  kit: land('n_kit', { min: 2, v: 26, r: 9, at: [WOODS], dot: '#E3E7F4' }),
  bat: land('n_bat', { min: 3, v: 40, r: 7, at: [WOODS], dot: '#8A5A78' }),
  // between the ice and the water
  seal: deep('n_seal', { min: 3, v: 54, r: 30, low: 15, mind: 4, hungry: 0.004, eats: ['herring', 'capelin', 'char'], at: [FJORD, px(560, 800), px(1060, 1340)], dot: '#8C99B4' }),
  pup: land('n_pup', { v: 9, r: 14, at: [px(690, 700)], dot: '#F4F6FC' }),
  walrus: deep('n_walrus', { min: 2, v: 30, r: 46, low: 26, hungry: 0.006, eats: ['kingcrab'], at: [px(150, 230)], dot: '#A8694A' }),
  narwhal: deep('n_pod', { min: 2, v: 38, r: 50, low: 22, at: [px(460, 800)], dot: '#7484B4' }),
  beluga: deep('n_pod', { min: 2, v: 40, r: 46, low: 24, mind: 4, at: [px(900, 1250)], dot: '#E9F1F8' }),
  orca: deep('n_pod', { v: 50, r: 62, low: 40, eats: ['seal'], at: [px(150, 330)], dot: '#0E1230' }),
  bowhead: deep('n_bowhead', { ...GUEST(2), v: 14, r: 100, low: 60, far: true, at: [px(430, 900)], dot: '#232A52' }),
  greenshark: deep('n_shark', { ...GUEST(2), v: 12, r: 60, low: 24, eats: ['char', 'cod'], at: [px(760, 1230)], dot: '#5E6676' }),
  // in the water: one school under the ice, others that come by, and a few who live alone
  herring: fish({ flock: true, gait: 'burst', v: 46, sense: 110, r: 12, zone: [0.2, 0.7], eats: ['plankton'], bite: 0.22, hungry: 0.02, min: 8, at: [px(620, SHORE - 50)], dot: '#4C6E9A' }),
  capelin: fish({ flock: true, v: 40, sense: 90, r: 8, zone: [0.1, 0.5], eats: ['plankton'], bite: 0.3, hungry: 0.02, ...GUEST(1, 6), at: [px(GLACIER + 12, 460)], dot: '#5CC4A4' }),
  cod: fish({ flock: true, gait: 'burst', v: 34, sense: 120, r: 16, zone: [0.4, 0.92], eats: ['krill', 'plankton'], bite: 0.2, hungry: 0.012, ...GUEST(1.5, 5), at: [px(430, 920)], dot: '#7C8F8A' }),
  krill: fish({ flock: true, v: 16, r: 4, zone: [0.06, 0.4], eats: ['plankton'], bite: 0.3, hungry: 0.01, ...GUEST(1, 7), at: [px(760, 1250)], dot: '#FF9A7A' }),
  char: fish({ v: 30, gait: 'burst', sense: 130, r: 18, zone: [0.3, 0.8], range: 500, eats: ['plankton'], bite: 0.3, hungry: 0.014, min: 2, dot: '#FF7A4D' }),
  wolffish: fish({ ...GUEST(1), at: [px(380, 820)], space: 'floor', on: ['bed'], range: 180, v: 12, sense: 110, r: 26, eats: ['urchin', 'kingcrab', 'star'], bite: 0.8, hungry: 0.004, dot: '#5E6A92' }),
  halibut: fish({ ...GUEST(2), at: [px(860, 1310)], space: 'floor', on: ['bed'], range: 400, v: 16, sense: 90, r: 22, eats: ['scrap'], bite: 0.5, dot: '#8A7A66' }),
  octopus: fish({ ...GUEST(2), at: [px(620, 1070)], space: 'floor', on: ['bed'], range: 300, v: 14, sense: 90, r: 18, mind: 3, eats: ['scrap', 'urchin'], bite: 0.5, hungry: 0.006, dot: '#C95F72' }),
  lumpfish: fish({ ...GUEST(1), at: [px(420, 860)], space: 'floor', on: ['bed'], range: 90, v: 9, sense: 70, r: 14, eats: ['plankton'], bite: 0.3, dot: '#5CC4A4' }),
  kingcrab: fish({ space: 'floor', on: ['bed'], v: 13, turn: 6, sense: 120, r: 24, eats: ['scrap', 'star'], bite: 0.3, dot: '#D5472B' }),
  urchin: fish({ space: 'floor', on: ['bed'], range: 40, v: 1.4, sense: 0, r: 9, min: 2, dot: '#9C52C4' }),
  star: fish({ space: 'floor', on: ['bed'], range: 60, v: 1.2, sense: 0, r: 10, min: 2, dot: '#FF7A4D' }),
  jelly: fish({ body: 'bell', brain: 'drift', v: 10, turn: 1, r: 14, eats: ['plankton'], bite: 0.3, hungry: 0.01, glow: 44, dot: '#9DE8FF', cols: ['#9DE8FF', '#E3F9FF'] }),
  lionsmane: fish({ ...GUEST(2), at: [px(760, 1210)], brain: 'n_drift', v: 8, turn: 1, r: 24, eats: ['plankton'], bite: 0.3, glow: 40, dot: '#C8553A' }),
  combjelly: fish({ ...GUEST(1), at: [px(380, 820)], brain: 'n_drift', v: 8, turn: 1, r: 12, eats: ['plankton'], bite: 0.3, dot: '#BFE9FF' }),
  seaangel: fish({ ...GUEST(1), at: [px(880, 1320)], brain: 'n_drift', v: 9, turn: 1, r: 8, eats: ['plankton'], bite: 0.3, dot: '#CFE6FF' }),
  // in the air: at the bird rock, in the village, in the woods
  puffin: wing('n_seabird', { min: 3, v: 88, r: 12, at: [FJORD], dot: '#FF8A3D' }),
  auk: wing('n_seabird', { min: 4, v: 92, r: 9, at: [FJORD], dot: '#343C70' }),
  eider: K({ space: 'top', brain: 'n_eider', min: 2, v: 60, r: 13, at: [FJORD], dot: '#F4F6FC' }),
  gull: wing('n_gull', { min: 2, v: 60, r: 18, at: [FJORD], dot: '#F4F6FC' }),
  tern: wing('n_gull', { ...GUEST(3), v: 78, r: 14, eats: ['capelin'], at: [FJORD, px(400, 580)], dot: '#FF7A4D' }),
  raven: wing('n_raven', { min: 2, v: 62, r: 16, mind: 4, at: [px(740, 1120), px(1100, 1560)], dot: '#20244A' }),
  owl: wing('n_owl', { v: 50, r: 22, hungry: 0.01, eats: ['lemming', 'hare', 'ptarmigan'], at: [px(1100, 1580)], dot: '#F1F3FA' }),
  eagle: wing('n_eagle', { v: 62, r: 34, hungry: 0.003, eats: ['puffin', 'auk'], at: [px(GLACIER + 20, 860)], dot: '#5A3A3E' }),
  goose: wing('n_goose', { min: 0, v: 74, r: 24, far: true, dot: '#6E7396' }),
  bunting: wing('n_bunting', { min: 6, v: 64, r: 6, at: [PINES], dot: '#F1F3FA' }),
};
