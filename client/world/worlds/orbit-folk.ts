// The people of Orbit: who they are, what they wear, and what their day looks like. The engine walks them through it (folk.ts); neon-figure.ts draws them. Outside everybody wears a suit in their own colour
// and a clear helmet, so one sees the face; in the gallery of the bakery and under the glass of the garden they take it off.
import type { Dress, Rows, Stop, Trade } from '../realm.ts';
import { PX, figure } from './neon-figure.ts';
import type { Look } from './neon-figure.ts';
import { px } from './orbit-move.ts';
import { pic } from './neon-rig.ts';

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
  .wwwwwwwww.`), ring: pic(`
  ..pppp..
  .pqppqp.
  pp.bb.pp
  bbbbbbbb
  .bbbbbb.`), bowls: pic(`
  .l...l...l.
  l...l...l..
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
  ...ooo...`), parcel: pic(`
  ooooqoooo
  ooooqoooo
  qqqqqqqqq
  ooooqoooo
  ddddqdddd`), ore: pic(`
  ...i...i..
  ..iic.iic.
  .iiccciicc
  mmmmmmmmmm
  .mvmvmvmm.
  .mmmmmmmm.`), eggs: pic(`
  ..qq.qq...
  .qqqqqqq..
  wwwwwwwwww
  wvwvwvwvww
  .wwwwwwww.`) };
export const LOADPAL = { b: '#CF8A3C', h: '#FFE29A', d: '#79481E', w: '#8B8886', v: '#535B66', p: '#E29F9F', q: '#F2F8FF', o: '#7F9FE6', m: '#8E969E', c: '#3FA99B', a: '#1C5247', n: '#5FAA87', s: '#8E969E', e: '#0B0F15', l: '#D8E7FF', i: '#A5F0D2' };

// ---- how they look: bone, iron, rose, blue and mint; amber is for those who bake
const D = (d: Look): Dress => d as unknown as Dress;
const S1 = '#F0C8AE', S2 = '#D9A08A', S3 = '#B97C6C', S4 = '#8E5A46', S5 = '#5E3A32';
const ada = D({ coat: '#B4675E', trim: '#FFE2DE', cut: 'long', long: 4, legs: '#3A2A3A', skin: S1, hair: '#2A1826' }), bo = D({ coat: '#4B64B0', trim: '#D8E7FF', cut: 'short', legs: '#232C4E', skin: S2, hair: '#5E3A32' }),
  hana = D({ coat: '#9A86C8', trim: '#F2E4FF', head: 'veil', headCol: '#5E4486', skirt: true, hold: 'bag', skin: S2 });

// ---- days. A stop is a place in cells of the towns, what one does there, and for how long.
type More = Partial<Stop>;
const s = (on: string, a: number | [number, number], does: string, secs: [number, number], more: More = {}): Stop => ({ on, at: typeof a === 'number' ? px(a) : [px(a[0]), px(a[1])], does, secs, ...more });
const home = (X: number, on = 'quay') => s(on, X, 'sleep', [14, 40]);
const DAY: More = { hours: [6, 19.5] }, NIGHT: More = { hours: [18, 7] }, TEA: More = { hours: [14, 19] }, SOUP: More = { hours: [11, 20] }, TOUR: More = { hours: [9, 18] }, EARLY: More = { hours: [5.5, 9.5] }, NOTE = ['♪', '♫'], GLAD = ['♥', '!'];
export const folk: Record<string, Trade> = {
  passenger: { called: 'passenger', n: 3, v: 30, dress: [ada, bo, hana], home: home(1010), round: [s('gallery', [744, 800], 'look', [6, 16], { says: ['♥', '!'] }), s('gallery', [846, 866], 'buy', [5, 10], { gives: 'ring', says: GLAD }), s('quay', [955, 1056], 'wait', [20, 44]), s('bay', [910, 960], 'phone', [4, 9]), s('square', [1290, 1318], 'look', [6, 14], { says: ['!'] }), s('gallery', [747, 758], 'sit', [14, 30]), s('garden', [1110, 1150], 'look', [5, 12], { says: ['♥'] }), s('square', [1250, 1284], 'buy', [4, 9], { gives: 'fruit' }), s('gallery', [770, 800], 'eat', [10, 22], { says: ['♥'] }), s('quay', [950, 966], 'talk', [4, 9], { says: ['…', '?'] })] },
  baker: { called: 'baker', n: 2, v: 26, dress: [D({ coat: '#CF8A3C', trim: '#FFE29A', on: 'apron', head: 'cook', headCol: '#FFF8E4', hold: 'tray', skin: S4, hair: '#160E14' }), D({ coat: '#A76428', trim: '#FFE29A', on: 'apron', cut: 'bun', hold: 'basket', skin: S1, hair: '#8B5A3C' })], home: home(868, 'gallery'), round: [s('gallery', 850, 'bring', [3, 5], { takes: 'loaves' }), s('gallery', [852, 860], 'sell', [24, 50], { gives: 'bread', says: ['♥', '♪', '!'] }), s('gallery', 850, 'talk', [3, 6], { takes: 'loaves' }), s('quay', [894, 904], 'sell', [18, 36], { gives: 'bread', says: ['♥', '!'] }), s('gallery', [770, 830], 'sweep', [8, 16]), s('gallery', 850, 'bring', [3, 5], { takes: 'ring' }), s('square', [1290, 1310], 'sell', [16, 30], { gives: 'bread', says: ['♥', '♪'] })] },
  docker: { called: 'dock hand', n: 2, v: 28, dress: [D({ coat: '#535B66', trim: '#A5F0D2', on: 'vest', legs: '#262A33', skin: S2, wide: 1, hair: '#160E14' }), D({ coat: '#4B64B0', trim: '#F2F8FF', on: 'vest', skin: S5, wide: 2 })], home: home(1060, 'bay'), round: [s('bay', [966, 976], 'lift', [3, 6], { takes: 'crate' }), s('quay', [930, 952], 'give', [2, 5], { gives: 'crate' }), s('quay', [966, 984], 'lift', [3, 6], { takes: 'crate' }), s('yard', [1022, 1034], 'give', [2, 5], { gives: 'crate' }), s('bay', [1020, 1050], 'talk', [5, 11], { says: ['…', '!'] }), s('bay', [1000, 1016], 'lift', [3, 6], { takes: 'crate' }), s('bay', [905, 925], 'give', [2, 5], { gives: 'crate' })] },
  pilot: { called: 'pilot', n: 1, v: 34, dress: [D({ coat: '#F2F8FF', trim: '#B4675E', cut: 'short', skin: S3, hair: '#160E14', hold: 'case' })], home: home(1020), round: [s('quay', [960, 990], 'look', [6, 12], { says: ['!'] }), s('gallery', [858, 866], 'buy', [5, 9], { gives: 'ring' }), s('quay', [1030, 1052], 'read', [8, 18]), s('quay', [990, 1020], 'repair', [10, 20], { says: ['?', '!'] }), s('bay', [940, 960], 'talk', [5, 10], { says: ['…'] })] },
  captain: { called: 'old captain', n: 1, v: 20, dress: [D({ coat: '#232C4E', trim: '#F2F8FF', old: true, beard: true, head: 'cap', headCol: '#F2F8FF', hold: 'stick', long: 6, skin: S2 })], home: home(1016), round: [s('quay', [1044, 1056], 'look', [18, 40], { says: ['…', '♥'] }), s('quay', [1000, 1030], 'greet', [5, 10], { says: ['!'] }), s('gallery', [747, 752], 'sit', [20, 44], { says: ['♪'] }), s('yard', [1018, 1030], 'look', [12, 26], { says: ['…'] })] },
  welder: { called: 'shipbuilder', n: 2, v: 27, dress: [D({ coat: '#7E404E', trim: '#D8E7FF', hold: 'torch', wide: 1, skin: S4 }), D({ coat: '#535B66', trim: '#A5F0D2', hold: 'wrench', cut: 'tail', skin: S1, hair: '#8B5A3C' })], home: home(1058, 'yard'), round: [s('yard', [958, 974], 'weld', [16, 32]), s('yard', [1028, 1040], 'lift', [3, 6], { takes: 'crate' }), s('yard', [984, 1004], 'weld', [14, 28], { gives: 'crate' }), s('yard', [1014, 1030], 'talk', [5, 11], { says: ['?', '!'] }), s('yard', [924, 940], 'hammer', [12, 24]), s('bay', [1052, 1060], 'eat', [10, 20])] },
  gardener: { called: 'gardener', n: 1, v: 22, dress: [D({ coat: '#5FAA87', trim: '#FFE2DE', head: 'straw', headCol: '#C7BCA8', hold: 'can', skirt: true, skin: S2, hair: '#3A2A2B' })], home: s('garden', 1129, 'sleep', [12, 30]), round: [s('garden', [1190, 1212], 'water', [10, 20], { says: ['♪'] }), s('garden', [1112, 1122], 'plant', [9, 18]), s('garden', [1200, 1216], 'pick', [7, 14], { takes: 'fruit' }), s('square', 1262, 'give', [3, 6], { gives: 'fruit', says: ['♥'] }), s('garden', [1186, 1196], 'plant', [9, 18]), s('garden', [1140, 1158], 'sit', [10, 22])] },
  keeper: { called: 'hen keeper', n: 1, v: 18, dress: [D({ coat: '#9A86C8', trim: '#F2F8FF', old: true, head: 'straw', headCol: '#EEE3C8', hold: 'bag', skirt: true, cut: 'bun', skin: S3 })], home: s('garden', 1129, 'sleep', [12, 30]), round: [s('garden', [1140, 1150], 'feed', [18, 36], { says: ['♪', '♥'] }), s('garden', [1118, 1124], 'pick', [6, 12], { takes: 'eggs' }), s('garden', [1226, 1232], 'give', [3, 6], { gives: 'eggs' }), s('garden', [1188, 1198], 'feed', [16, 30], { says: ['♥'] }), s('garden', [1160, 1164], 'sit', [12, 26])] },
  fruiter: { called: 'fruit seller', n: 1, v: 24, dress: [D({ coat: '#2E7862', trim: '#FFE2DE', on: 'apron', wide: 1, skin: S4, hair: '#160E14', cut: 'bun' })], home: home(1298, 'square'), round: [s('square', 1276, 'sell', [30, 60], { gives: 'fruit', says: ['!', '♪'] }), s('square', [1290, 1300], 'wipe', [6, 12]), s('square', 1278, 'sell', [30, 60], { gives: 'flowers', says: ['♥', '!'] })] },
  post: { called: 'jet post', n: 1, v: 52, dress: [D({ coat: '#B4675E', trim: '#F2F8FF', on: 'bag', cut: 'short', skin: S1, hair: '#3A2A2B' })], home: home(1346, 'square'), round: [s('square', 1334, 'pick', [3, 6], { takes: 'parcel' }), s('gallery', [800, 806], 'give', [2, 4], { gives: 'parcel', says: ['!'] }), s('square', 1336, 'pick', [3, 6], { takes: 'parcel' }), s('rockA', [1400, 1412], 'give', [2, 4], { gives: 'parcel', says: GLAD }), s('square', 1332, 'pick', [3, 6], { takes: 'parcel' }), s('garden', [1128, 1134], 'give', [2, 4], { gives: 'parcel', says: ['♥'] }), s('square', 1338, 'pick', [3, 6], { takes: 'parcel' }), s('yard', [1030, 1044], 'give', [2, 4], { gives: 'parcel' })] },
  miner: { called: 'crystal miner', n: 2, v: 27, dress: [D({ coat: '#6E7A8C', trim: '#A5F0D2', hold: 'drill', wide: 2, skin: S3, beard: true }), D({ coat: '#8A6A58', trim: '#D8E7FF', hold: 'drill', cut: 'tail', skin: S5 })], home: home(1400, 'rockA'), round: [s('rockC', [1598, 1612], 'dig', [14, 30], { says: ['!', '♪'] }), s('rockC', [1584, 1590], 'pick', [4, 8], { takes: 'ore' }), s('rockC', [1562, 1572], 'give', [3, 5], { gives: 'ore' }), s('rockB', [1470, 1478], 'dig', [12, 26]), s('rockA', [1418, 1434], 'eat', [12, 26], { says: ['♥'] }), s('rockB', [1496, 1510], 'talk', [5, 11], { says: ['…', '!'] }), s('rockA', [1438, 1446], 'dig', [12, 24])] },
  astronomer: { called: 'astronomer', n: 1, v: 20, dress: [D({ coat: '#232C4E', trim: '#D8E7FF', hold: 'pad', old: true, cut: 'curl', skin: S4, hair: '#D8E0E6', long: 6 })], home: home(128, 'watch'), round: [s('watch', [112, 120], 'study', [18, 40], { ...NIGHT, says: ['!', '…'] }), s('watch', [140, 150], 'read', [10, 24]), s('watch', [152, 164], 'sit', [12, 26], { says: ['…'] }), s('watch', [126, 138], 'photo', [8, 18], { says: ['!'] }), s('watch', [156, 170], 'study', [14, 30])] },
  cleaner: { called: 'sail keeper', n: 2, v: 24, dress: [D({ coat: '#7F9FE6', trim: '#F2F8FF', hold: 'cloth', on: 'vest', skin: S3, hair: '#160E14' }), D({ coat: '#E29F9F', trim: '#FFFFFF', hold: 'cloth', on: 'vest', cut: 'tail', skin: S5 })], home: home(290, 'farm'), round: [s('farm', [222, 234], 'wipe', [12, 24], { says: ['♪'] }), s('farm', [262, 276], 'wipe', [12, 24]), s('farm', [286, 296], 'talk', [5, 11], { says: ['…', '!'] }), s('farm', [304, 318], 'repair', [12, 24]), s('farm', [344, 360], 'wipe', [12, 24], { says: ['♪'] }), s('farm', [366, 376], 'wait', [14, 30])] },
  child: { called: 'child', n: 3, v: 38, dress: [D({ coat: '#3FA99B', trim: '#F2FFF9', size: 0.66, cut: 'short', legs: '#7E404E', skin: S1, hair: '#D2B48C' }), D({ coat: '#E29F9F', trim: '#FFFFFF', size: 0.72, cut: 'tail', skirt: true, skin: S4, hair: '#160E14' }), D({ coat: '#C9FFEA', trim: '#2E7862', size: 0.62, head: 'ears', headCol: '#2E7862', legs: '#34437C', skin: S3 })], home: home(1298, 'square'), round: [s('gallery', [776, 792], 'look', [10, 22], { says: ['!', '♥', '?'] }), s('garden', [1140, 1160], 'play', [10, 22]), s('square', [1290, 1316], 'look', [6, 14], { says: ['!', '♥'] }), s('garden', [1184, 1196], 'pet', [6, 12], { says: ['♥'] }), s('square', [1246, 1256], 'play', [8, 18]), s('gallery', [846, 852], 'buy', [4, 8], { gives: 'ring', says: ['♥'] }), s('quay', [1020, 1050], 'wave', [3, 7], { says: ['!'] })] },
  elder: { called: 'old neighbour', n: 1, v: 20, dress: [D({ coat: '#8E969E', trim: '#FFE2DE', old: true, hold: 'stick', head: 'brim', headCol: '#535B66', long: 5, skin: S1 })], home: home(1300, 'square'), round: [s('garden', [1138, 1146], 'sit', [18, 40], { says: ['♪'] }), s('garden', [1184, 1192], 'feed', [22, 44], { says: ['♪', '♥'] }), s('gallery', [748, 757], 'sit', [18, 40]), s('square', [1286, 1296], 'talk', [6, 12], { says: ['…', '?'] }), s('garden', [1150, 1158], 'feed', [20, 40], { says: ['♥'] })] },
  painter: { called: 'painter in a wheelchair', n: 1, v: 34, dress: [D({ coat: '#9A86C8', trim: '#FFE2DE', chair: true, cut: 'curl', skin: S4, hair: '#160E14' })], home: home(1298, 'square'), round: [s('garden', [1146, 1156], 'paint', [20, 40], { says: ['♪'] }), s('quay', [914, 924], 'paint', [18, 38], { says: ['…', '♥'] }), s('gallery', [792, 802], 'look', [12, 26]), s('square', [1318, 1326], 'talk', [6, 12], { says: ['♥', '…'] }), s('bay', [940, 956], 'paint', [16, 34]), s('garden', [1192, 1204], 'read', [14, 30])] },
  musician: { called: 'musician', n: 1, v: 24, dress: [D({ coat: '#7E404E', trim: '#FFE2DE', hold: 'strings', long: 6, cut: 'long', skin: S2, hair: '#160E14' })], home: home(1300, 'square'), round: [s('gallery', [764, 774], 'strum', [50, 90], { says: NOTE }), s('square', [1304, 1314], 'strum', [40, 80], { says: NOTE }), s('quay', [1046, 1056], 'strum', [40, 80], { says: NOTE }), s('garden', [1152, 1160], 'strum', [40, 80], { says: NOTE })] },
  sweetheart: { called: 'sweetheart', n: 2, v: 21, dress: [D({ coat: '#E29F9F', trim: '#FFFFFF', cut: 'long', skirt: true, hold: 'flower', skin: S4, hair: '#160E14' }), D({ coat: '#4B64B0', trim: '#C9FFEA', cut: 'short', skin: S1, hair: '#3A2A2B', long: 4 })], home: home(1300, 'square'), round: [s('gallery', [792, 802], 'look', [16, 34], { says: ['♥'] }), s('garden', [1186, 1196], 'talk', [8, 16], { says: ['♥', '♪'] }), s('square', [1250, 1258], 'look', [12, 24], { says: ['♥'] }), s('quay', [950, 964], 'look', [12, 24], { says: ['♥'] }), s('quay', [1020, 1040], 'dance', [8, 16], { says: ['♪'] })] },
  walker: { called: 'dog walker', n: 1, v: 30, with: 'dog', dress: [D({ coat: '#3FA99B', trim: '#FFE2DE', cut: 'short', legs: '#34437C', skin: S3, hair: '#160E14' })], home: home(1012), round: [s('quay', [900, 950], 'look', [3, 7]), s('bay', [920, 1000], 'phone', [4, 9]), s('square', [1250, 1290], 'talk', [4, 10]), s('rockA', [1404, 1416], 'look', [6, 12]), s('quay', [1000, 1050], 'look', [3, 6]), s('garden', [1146, 1156], 'throw', [6, 12]), s('gallery', [860, 872], 'buy', [4, 8], { gives: 'bread' })] },
  // one each of those who are about for a part of the day
  host: { called: 'tea host', n: 1, v: 22, dress: [D({ coat: '#7E404E', trim: '#FFE2DE', cut: 'bun', skirt: true, hold: 'tray', on: 'apron', skin: S3, hair: '#160E14' })], home: home(872, 'gallery'), round: [s('gallery', [762, 768], 'give', [5, 10], { ...TEA, gives: 'bowls', says: ['♥', '♪'] }), s('gallery', 844, 'wipe', [6, 12], { ...TEA, takes: 'bowls' }), s('gallery', [744, 750], 'give', [5, 10], { ...TEA, gives: 'bowls', says: ['♥'] }), s('gallery', [780, 800], 'wipe', [8, 16], TEA)] },
  cook: { called: 'soup cook', n: 1, v: 20, dress: [D({ coat: '#EEE3C8', trim: '#3FA99B', on: 'apron', wide: 2, hold: 'ladle', skin: S4, cut: 'bun', hair: '#160E14' })], home: home(1398, 'rockA'), round: [s('rockA', 1416, 'cook', [24, 46], { ...SOUP, says: ['♪', '♥'] }), s('rockA', [1420, 1430], 'give', [4, 8], { ...SOUP, gives: 'bowls', says: ['!'] }), s('rockA', 1414, 'cook', [20, 40], { ...SOUP, takes: 'bowls' })] },
  traveller: { called: 'traveller', n: 1, v: 27, dress: [D({ coat: '#EEE3C8', trim: '#B4675E', hold: 'camera', on: 'pack', skin: S1, hair: '#B4675E' })], home: home(1014), round: [s('gallery', [786, 798], 'photo', [6, 12], { ...TOUR, says: ['!'] }), s('quay', [896, 910], 'photo', [6, 14], { ...TOUR, says: ['♥'] }), s('garden', [1136, 1150], 'photo', [6, 12], { ...TOUR, says: ['!'] }), s('square', [1310, 1324], 'photo', [5, 10], { ...TOUR, says: ['!'] }), s('bay', [960, 990], 'look', [4, 9], { ...TOUR, says: ['?'] })] },
  jogger: { called: 'runner', n: 1, v: 88, dress: [D({ coat: '#A5F0D2', trim: '#34437C', cut: 'short', legs: '#34437C', skin: S4, hair: '#160E14' })], home: home(1012), round: [s('quay', [890, 910], 'jump', [2, 4], EARLY), s('square', [1344, 1358], 'wave', [1, 3], EARLY), s('bay', [905, 930], 'jump', [1, 3], EARLY), s('gallery', [742, 750], 'look', [3, 7], EARLY), s('rockA', [1384, 1394], 'wave', [1, 3], EARLY)] },
  guard: { called: 'lamp keeper', n: 1, v: 24, dress: [D({ coat: '#232C4E', trim: '#A5F0D2', hold: 'lantern', wide: 1, skin: S2, head: 'cap', headCol: '#34437C' })], home: home(1060, 'bay'), round: [s('quay', [1010, 1040], 'look', [5, 10], NIGHT), s('yard', [1000, 1040], 'guard', [8, 18], NIGHT), s('bay', [930, 990], 'look', [5, 10], NIGHT), s('square', [1340, 1356], 'guard', [8, 18], NIGHT), s('quay', [1020, 1040], 'wipe', [8, 16], DAY)] },
};
export const PAIR = 'sweetheart';   // the second goes where the first goes

const INSIDE = new Set(['gallery', 'garden']), suits = new Map<Look, Look>();
const suited = (d: Look): Look => { let o = suits.get(d); if (!o) suits.set(d, o = { ...d, on: 'suit', head: undefined, skirt: false, long: 0, legs: d.coat, cut: d.cut === 'long' || d.cut === 'tail' ? 'short' : d.cut, beard: d.beard }); return o; };
export const people = (c: any, does: string, up: boolean, load: boolean) => { const f = figure(INSIDE.has(c.on) ? c.dress : suited(c.dress), does, c.ph, up, load); return { rows: f.rows, pal: f.pal, px: PX, hand: f.hand }; };   // what the engine asks for each of them
