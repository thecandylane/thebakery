// The people of Neon rain: who they are, what they wear, and what their day looks like. The engine walks them through it (folk.ts); neon-figure.ts draws them; neon-life.ts lets them meet.
import type { Dress, Rows, Stop, Trade } from '../realm.ts';
import { PX, figure } from './neon-figure.ts';
import type { Look } from './neon-figure.ts';
import { px } from './neon-move.ts';
import { pic } from './neon-rig.ts';
import { CRADLE } from './neon-places.ts';

// ---- what they carry
export const LOADS: Record<string, Rows> = { bread: pic(`
  ..bbbb..
  .bhbhbb.
  bhbhbbbd
  .dddddd.`), loaves: pic(`
  ..bbb.bbb..
  .bhbbbhbbb.
  bhbbbhbbbbd
  wwwwwwwwwww
  .w.w.w.w.w.
  .wwwwwwwww.`), bowls: pic(`
  .p...p...p.
  p...p...p..
  ooo.ooo.ooo
  qqq.qqq.qqq
  mmmmmmmmmmm`), crate: pic(`
  cccccccccccc
  caacaacaacac
  cccccccccccc
  caacaacaacac
  caacaacaacac
  cccccccccccc
  caacaacaacac
  cccccccccccc`), fruit: pic(`
  .pp.nn.pp.
  pppnnnnppp
  wwwwwwwwww
  .wvwvwvww.
  .wwwwwwww.`), flowers: pic(`
  .p..q..p.
  pqp.p.qpq
  .p.nqn.p.
  ..nnnnn..
  ...nnn...
  ...ooo...`), washing: pic(`
  ..qqqppp..
  .qqqqpppp.
  wwwwwwwwww
  wvwvwvwvww
  .wwwwwwww.`), parcel: pic(`
  oooocoooo
  oooocoooo
  ccccccccc
  oooocoooo
  ddddcdddd`), fishy: pic(`
  s..sss..
  sssssess
  s..sss..`), dumpling: pic(`
  ..q..
  .qqq.
  qqqqq`) };
export const LOADPAL = { b: '#CF7A2C', h: '#FFBE58', d: '#7E4220', w: '#7C7298', v: '#61539B', p: '#EE3D8A', q: '#E4E8F8', o: '#61539B', m: '#AEB9DE', c: '#2FB7BC', a: '#0F4656', n: '#B9EE48', s: '#AEB9DE', e: '#06060E' };

// ---- how they look. The town is violet, cyan and pink, and so are they; nobody wears the colour of the bakery but those who work in it.
const D = (d: Look): Dress => d as unknown as Dress;
const ada = D({ coat: '#A8226C', trim: '#FF9AC4', brolly: '#EE3D8A', cut: 'long', hold: 'umbrella', long: 5, legs: '#25234F' }), bo = D({ coat: '#343066', trim: '#92F0E4', brolly: '#2FB7BC', cut: 'short', hold: 'umbrella', long: 6 }),
  cleo = D({ coat: '#177786', trim: '#92F0E4', brolly: '#8C4FA6', cut: 'bun', skin: '#8E5A56', hold: 'umbrella', skirt: true, legs: '#1A1A3A' }), dov = D({ coat: '#5D6A98', trim: '#F2F5FF', brolly: '#5D6A98', head: 'brim', headCol: '#343066', hold: 'umbrella', long: 7, beard: true }),
  eli = D({ coat: '#25234F', trim: '#B9EE48', brolly: '#B9EE48', cut: 'tail', hold: 'umbrella', skin: '#6A4248', on: 'bag' }), fay = D({ coat: '#B45CB0', trim: '#F2F5FF', brolly: '#FF9AC4', cut: 'curl', skin: '#B97C6C', hold: 'umbrella', child: true, skirt: true }),
  gus = D({ coat: '#48407F', trim: '#FF9AC4', wide: 2, cut: 'bald', beard: true, hold: 'case', legs: '#1A1A3A' }),
  lena = D({ coat: '#EE3D8A', trim: '#F2F5FF', cut: 'tail', skirt: true, legs: '#48407F' });

// ---- days. A stop is a place in cells of the town, what one does there, and for how long.
type More = Partial<Stop>;
const s = (on: string, a: number | [number, number], does: string, secs: [number, number], more: More = {}): Stop => ({ on, at: typeof a === 'number' ? px(a) : [px(a[0]), px(a[1])], does, secs, ...more });
const home = (X: number, on = 'street') => s(on, X, 'sleep', [14, 40]);
const NIGHT: More = { hours: [18.5, 6.5] }, NOTE = ['♪', '♫'], GLAD = ['♥', '!'];
export const folk: Record<string, Trade> = {
  passenger: { called: 'passer-by', n: 6, v: 30, dress: [ada, bo, cleo, dov, eli, fay], home: home(976), round: [s('platform', [935, 1062], 'wait', [22, 50]), s('laneA', [610, 730], 'look', [2, 5]), s('laneB', [420, 700], 'talk', [4, 9], { says: ['…', '?'] }), s('street', [1100, 1128], 'look', [4, 9]), s('laneA', [800, 900], 'phone', [4, 9]), s('platform', [936, 952], 'sit', [10, 24]), s('laneC', [560, 1180], 'look', [2, 5]), s('street', [290, 312], 'look', [6, 14])] },
  eater: { called: 'noodle lover', n: 2, v: 27, dress: [gus, lena], home: home(512), round: [s('street', 463, 'eat', [18, 40], { says: GLAD }), s('laneA', [520, 640], 'talk', [4, 9], { says: ['…', '♥'] }), s('street', 476, 'eat', [16, 34], { says: GLAD }), s('laneB', [840, 1000], 'phone', [4, 10]), s('street', 489, 'eat', [16, 36], { says: ['♥'] }), s('street', [1262, 1290], 'read', [9, 20])] },
  baker: { called: 'baker', n: 1, v: 26, dress: [D({ coat: '#CF7A2C', trim: '#FFE7A6', on: 'apron', head: 'cook', headCol: '#FFE7A6', hold: 'tray', skin: '#8E5A56' })], home: home(831), round: [s('street', 830, 'carry', [2, 4], { takes: 'loaves' }), s('street', 806, 'sell', [24, 50], { gives: 'bread', says: ['♥', '♪', '!'] }), s('street', 830, 'talk', [3, 6], { takes: 'loaves' }), s('laneA', [770, 790], 'sell', [18, 36], { gives: 'bread', says: ['♥', '!'] }), s('street', [790, 830], 'sweep', [8, 16])] },
  greengrocer: { called: 'fruit seller', n: 1, v: 24, dress: [D({ coat: '#4E7A2C', trim: '#B9EE48', on: 'apron', head: 'straw', headCol: '#AEB9DE', skin: '#B97C6C', wide: 1 })], home: home(896), round: [s('street', 896, 'sell', [30, 60], { gives: 'fruit', says: ['!', '♪'] }), s('street', [866, 894], 'wipe', [6, 12]), s('street', 899, 'sell', [30, 60], { gives: 'flowers', says: ['♥', '!'] })] },
  docker: { called: 'docker', n: 2, v: 28, dress: [D({ coat: '#343066', trim: '#B9EE48', on: 'vest', head: 'hard', headCol: '#92F0E4', legs: '#1A1A3A' }), D({ coat: '#177786', trim: '#F2F5FF', on: 'vest', head: 'beanie', headCol: '#EE3D8A', cut: 'tail' })], home: home(1366), round: [s('street', [1478, 1486], 'lift', [3, 6], { takes: 'crate' }), s('street', [1368, 1380], 'give', [2, 5], { gives: 'crate' }), s('street', [1575, 1600], 'lift', [3, 6], { takes: 'crate' }), s('street', [1414, 1430], 'give', [2, 5], { gives: 'crate' }), s('street', [1385, 1470], 'talk', [5, 11], { says: ['…', '!'] })] },
  broom: { called: 'street sweeper', n: 1, v: 22, dress: [D({ coat: '#2FB7BC', trim: '#B9EE48', on: 'vest', head: 'cap', headCol: '#177786', hold: 'broom', skin: '#6A4248' })], home: home(1328), round: [s('laneA', [560, 640], 'sweep', [14, 28]), s('laneB', [900, 1050], 'sweep', [14, 28]), s('street', [725, 735], 'look', [3, 7]), s('laneC', [700, 860], 'sweep', [14, 28]), s('street', [200, 340], 'sweep', [14, 26]), s('street', [22, 60], 'sweep', [14, 28])] },
  guard: { called: 'night guard', n: 1, v: 24, dress: [D({ coat: '#1A1A3A', trim: '#92F0E4', head: 'cap', headCol: '#25234F', hold: 'lantern', wide: 1 })], home: home(1366), round: [s('street', [1500, 1590], 'look', [4, 9], NIGHT), s('street', [1350, 1400], 'guard', [8, 18], NIGHT), s('platform', [1000, 1060], 'look', [5, 10], NIGHT), s('street', [900, 930], 'guard', [8, 18], NIGHT), s('laneA', [700, 860], 'look', [4, 8], NIGHT)] },
  mechanic: { called: 'mechanic', n: 1, v: 27, dress: [D({ coat: '#177786', trim: '#FF9AC4', hold: 'torch', cut: 'tail', legs: '#177786', skin: '#B97C6C' })], home: home(1200), round: [s('street', 576, 'repair', [12, 24]), s('street', [922, 940], 'repair', [12, 24], { says: ['?', '!'] }), s('street', 1458, 'weld', [14, 28]), s('laneB', [980, 1100], 'talk', [4, 9]), s('street', 1194, 'repair', [12, 24]), s('street', 705, 'repair', [10, 20])] },
  gardener: { called: 'roof gardener', n: 1, v: 22, dress: [D({ coat: '#4E7A2C', trim: '#FF9AC4', head: 'straw', headCol: '#D6DAEE', hold: 'can', skirt: true })], home: s('roofA', 1140, 'sleep', [12, 30]), round: [s('roofA', [1088, 1100], 'water', [10, 20]), s('roofA', [1104, 1116], 'plant', [9, 18]), s('roofA', 1126, 'plant', [8, 16], { takes: 'flowers' }), s('roofB', [1206, 1214], 'talk', [4, 9], { gives: 'flowers', says: ['♥'] }), s('roofC', [1298, 1304], 'sit', [10, 22])] },
  keeper: { called: 'pigeon keeper', n: 1, v: 18, dress: [D({ coat: '#8C4FA6', trim: '#F2F5FF', old: true, head: 'cap', headCol: '#48407F', hold: 'bag', beard: true })], home: s('roofB', 1186, 'sleep', [12, 30]), round: [s('roofB', [1198, 1206], 'feed', [16, 34], { says: ['♪', '♥'] }), s('roofB', [1176, 1184], 'wipe', [8, 16]), s('roofB', [1210, 1220], 'look', [8, 18])] },
  musician: { called: 'street musician', n: 1, v: 24, dress: [D({ coat: '#651652', trim: '#FF9AC4', hold: 'strings', head: 'brim', headCol: '#A8226C', long: 6, cut: 'long' })], home: home(1146), round: [s('laneA', [598, 612], 'strum', [50, 95], { says: NOTE }), s('street', [1118, 1132], 'strum', [40, 80], { says: NOTE }), s('street', [952, 968], 'strum', [40, 80], { says: NOTE }), s('laneA', [628, 640], 'strum', [50, 95], { says: NOTE }), s('street', [112, 122], 'strum', [40, 70], { says: NOTE })] },
  angler: { called: 'angler', n: 1, v: 22, dress: [D({ coat: '#4E7A2C', trim: '#92F0E4', hold: 'rod', head: 'brim', headCol: '#177786', beard: true })], home: home(1366), round: [s('street', [1392, 1398], 'fish', [30, 70], { says: ['…'] }), s('street', [1500, 1506], 'fish', [30, 70], { says: ['…'] })] },
  child: { called: 'child', n: 2, v: 38, dress: [D({ coat: '#2FB7BC', trim: '#F2F5FF', size: 0.66, head: 'hood', headCol: '#177786', legs: '#651652' }), D({ coat: '#5D6A98', trim: '#EE3D8A', size: 0.68, head: 'beanie', headCol: '#EE3D8A', hold: 'balloon' })], home: home(232), round: [s('laneB', [600, 760], 'play', [10, 22]), s('laneA', [470, 560], 'splash', [8, 16]), s('street', [1098, 1128], 'look', [6, 14], { says: ['!', '♥'] }), s('lawnA', [30, 80], 'play', [10, 22]), s('street', [776, 798], 'look', [5, 10], { says: ['♥', '!'] }), s('laneC', [820, 960], 'splash', [8, 16]), s('street', [280, 320], 'throw', [6, 12])] },
  elder: { called: 'old neighbour', n: 2, v: 26, dress: [D({ coat: '#61539B', trim: '#FF9AC4', old: true, hold: 'stick', head: 'brim', headCol: '#343066', long: 5 }), D({ coat: '#5D6A98', trim: '#B9EE48', old: true, cut: 'curl', hold: 'umbrella', brolly: '#61539B', skirt: true, skin: '#D9A08A' })], home: home(352), round: [s('laneA', [656, 684], 'feed', [26, 50], { says: ['♪', '♥'] }), s('street', [112, 120], 'sit', [18, 40]), s('laneB', [700, 760], 'talk', [6, 12], { says: ['…', '?'] }), s('street', [134, 142], 'feed', [20, 40], { says: ['♥'] }), s('platform', [1010, 1022], 'sit', [14, 30]), s('laneA', [880, 920], 'feed', [20, 40], { says: ['♪'] })] },
  reader: { called: 'neighbour in a wheelchair', n: 1, v: 34, dress: [D({ coat: '#A8226C', trim: '#B9EE48', chair: true, cut: 'curl', skin: '#8E5A56' })], home: home(524), round: [s('street', [540, 566], 'read', [16, 34]), s('street', [840, 860], 'talk', [6, 12], { says: ['♥', '…'] }), s('platform', [940, 980], 'wait', [12, 26]), s('street', [1262, 1282], 'read', [14, 30]), s('street', [700, 730], 'look', [6, 14])] },
  sweetheart: { called: 'sweetheart', n: 2, v: 21, dress: [D({ coat: '#EE3D8A', trim: '#F2F5FF', cut: 'long', skirt: true, hold: 'flower' }), D({ coat: '#25234F', trim: '#92F0E4', brolly: '#EE3D8A', hold: 'umbrella', cut: 'short', skin: '#8E5A56', long: 5 })], home: home(1148), round: [s('street', 300, 'look', [16, 34], { says: ['♥'] }), s('laneC', [600, 690], 'talk', [8, 16], { says: ['♥', '♪'] }), s('street', 72, 'look', [12, 24], { says: ['♥'] }), s('laneA', [740, 780], 'look', [8, 16], { says: ['♥'] }), s('laneB', [1080, 1180], 'dance', [8, 16], { says: ['♪'] })] },
  walker: { called: 'dog walker', n: 1, v: 30, with: 'dog', dress: [D({ coat: '#177786', trim: '#FF9AC4', head: 'hood', headCol: '#0F4656', legs: '#343066' })], home: home(196), round: [s('street', [210, 340], 'look', [3, 7]), s('laneB', [420, 560], 'phone', [4, 9]), s('laneA', [820, 900], 'talk', [4, 10]), s('laneC', [1040, 1200], 'look', [3, 6]), s('lawnA', [20, 70], 'throw', [6, 12]), s('laneB', [740, 860], 'look', [2, 5])] },
  traveller: { called: 'traveller', n: 1, v: 27, dress: [D({ coat: '#D6DAEE', trim: '#EE3D8A', hold: 'camera', head: 'straw', headCol: '#D6DAEE', on: 'pack' })], home: home(980), round: [s('street', [250, 262], 'photo', [6, 12], { says: ['!'] }), s('lawnA', [92, 104], 'photo', [6, 14], { says: ['♥'] }), s('laneB', [660, 700], 'photo', [6, 12], { says: ['!'] }), s('street', [820, 845], 'look', [5, 10]), s('laneA', [1090, 1130], 'photo', [5, 10]), s('laneB', [440, 500], 'look', [4, 9], { says: ['?'] })] },
  cleaner: { called: 'window cleaner', n: 1, v: 14, dress: [D({ coat: '#2FB7BC', trim: '#F2F5FF', head: 'hard', headCol: '#B9EE48', hold: 'cloth', on: 'vest' })], home: s('cradle', CRADLE.a + 12, 'inside', [8, 20]), round: [s('cradle', [CRADLE.a + 5, CRADLE.a + 9], 'wipe', [9, 18]), s('cradle', CRADLE.a + 12, 'talk', [4, 8], { says: ['♪', '…'] })] },
  partner: { called: 'window cleaner', n: 1, v: 14, dress: [D({ coat: '#A8226C', trim: '#B9EE48', head: 'hard', headCol: '#F2F5FF', hold: 'cloth', on: 'vest', skin: '#6A4248' })], home: s('cradle', CRADLE.b - 12, 'inside', [8, 20]), round: [s('cradle', [CRADLE.b - 9, CRADLE.b - 5], 'wipe', [9, 18]), s('cradle', CRADLE.b - 12, 'talk', [4, 8], { says: ['♪', '…'] })] },
  host: { called: 'tea host', n: 1, v: 20, dress: [D({ coat: '#A8226C', trim: '#F2F5FF', cut: 'bun', skirt: true, hold: 'tray', on: 'apron' })], home: home(236), round: [s('street', [244, 252], 'greet', [10, 20], { says: ['♪', '♥'] }), s('street', [222, 236], 'sweep', [10, 20]), s('street', 256, 'sell', [16, 34], { gives: 'dumpling', says: ['♥'] })] },
  // ---- one each, at their own hours
  waiter: { called: 'noodle runner', n: 1, v: 40, dress: [D({ coat: '#EE3D8A', trim: '#F2F5FF', on: 'apron', head: 'cook', headCol: '#F2F5FF', cut: 'short' })], home: home(500), round: [s('street', 501, 'give', [3, 6], { takes: 'bowls' }), s('street', 1124, 'give', [3, 5], { gives: 'bowls', says: GLAD }), s('street', 500, 'wipe', [5, 9], { takes: 'bowls' }), s('laneA', [640, 690], 'give', [3, 5], { gives: 'bowls', says: ['!'] })] },
  skater: { called: 'skater', n: 1, v: 92, dress: [D({ coat: '#B9EE48', trim: '#25234F', head: 'phones', headCol: '#EE3D8A', cut: 'short', legs: '#48407F' })], home: home(1146), round: [s('laneC', [400, 460], 'wave', [1, 3]), s('laneC', [1240, 1320], 'phone', [2, 5]), s('laneB', [660, 760], 'jump', [1, 2]), s('laneC', [1000, 1100], 'talk', [3, 7])] },
  dancer: { called: 'street dancer', n: 1, v: 34, dress: [D({ coat: '#B9EE48', trim: '#EE3D8A', cut: 'tail', legs: '#25234F', head: 'phones', headCol: '#EE3D8A' })], home: home(1146), round: [s('laneB', [1100, 1150], 'dance', [30, 60], { says: NOTE }), s('street', [1146, 1156], 'talk', [6, 12], { says: ['!', '…'] }), s('laneB', [860, 910], 'dance', [24, 48], { says: NOTE }), s('street', [1096, 1112], 'look', [6, 14])] },
  washer: { called: 'washer', n: 1, v: 24, dress: [D({ coat: '#5D6A98', trim: '#F2F5FF', on: 'apron', cut: 'bun', skin: '#B97C6C', skirt: true })], home: home(1234), round: [s('street', 1224, 'lift', [3, 5], { takes: 'washing' }), s('roofB', [1203, 1218], 'clean', [12, 24], { gives: 'washing', says: ['♪'] }), s('street', [1180, 1210], 'talk', [5, 10])] },
  ranger: { called: 'park keeper', n: 1, v: 22, dress: [D({ coat: '#4E7A2C', trim: '#D6DAEE', head: 'straw', headCol: '#AEB9DE', hold: 'broom', legs: '#25234F' })], home: home(164), round: [s('street', [22, 60], 'sweep', [14, 28]), s('lawnA', [90, 150], 'feed', [12, 24], { says: ['♥'] }), s('lawnC', [20, 80], 'sweep', [12, 24]), s('street', [150, 166], 'look', [8, 16])] },
};
// Who is about only at some hours: by night the town belongs to fewer people
const HOURS: Record<string, [number, number]> = { child: [7, 20.5], elder: [7, 21.5], greengrocer: [6, 22], gardener: [7, 20], keeper: [6, 20], cleaner: [7, 19], partner: [7, 19], traveller: [8, 23.5], host: [9, 0.5], musician: [10, 1], sweetheart: [9, 1], reader: [8, 23], waiter: [11, 24], skater: [14, 23], dancer: [18, 1], washer: [7, 17], ranger: [6.5, 19] };
for (const [k, hours] of Object.entries(HOURS)) folk[k]!.round = folk[k]!.round.map((q) => ({ ...q, hours }));
export const PAIR = 'sweetheart';   // the second goes where the first goes

export const people = (c: any, does: string, up: boolean, load: boolean) => { // what the engine asks for each of them
  const f = figure(c.dress, c.sp === 'skater' && (does === 'walk' || does === 'run') ? 'skate' : does, c.ph, up, load); return { rows: f.rows, pal: f.pal, px: PX, hand: f.hand };
};
