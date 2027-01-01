// Volcano: who lives there. A row for each kind, as SPECIES in core.ts explains it, with the stretches of the world it keeps to (at) and the hours it is about (wakes).
// The mountain is nobody's zoo: a few of each, where they would be. One looks down on the bay and the lagoon, so nobody is seen swimming in them.
import { BEASTS } from './volcano-art.ts';

const base = { body: 'sprite', space: 'floor', home: 0, mind: 2, v: 20, turn: 3, sense: 130, r: 16, eats: [] as string[], bite: 0.3, hungry: 0.008, breed: 0, cap: 3, min: 1, on: ['ground'] };
const one = (art: string, o: Record<string, unknown>) => ({ ...base, art, px: BEASTS[art]?.px ?? 2, dot: Object.values(BEASTS[art]?.pal ?? { b: '#FF8A3D' })[0], ...(o.guest ? { min: 0 } : {}), ...o });
const JUNGLE = [20, 640], VILLAGE = [670, 1130], COLUMNS = [1200, 1640], SHORE = [1240, 2200], LEDGE = [2280, 2620], SLOPE = [2640, 3500], HILL = [3540, 4080], CAVE = [3540, 4250], ASH = [4270, 4780];

export const CAST: Record<string, any> = {
  // in the air
  frigate: one('frigate', { space: 'air', zone: [0.05, 0.4], v: 58, turn: 1.1, sense: 420, r: 26, eats: ['hatchling'], bite: 0.6, hungry: 0.006, min: 2, cap: 2, wakes: [5, 21], away: true, at: [[1100, 2700]], beat: 1.6 }),
  bat: one('bat', { space: 'air', brain: 'bat', zone: [0.05, 0.8], v: 74, turn: 4, sense: 120, r: 10, mind: 1, eats: ['moth'], bite: 0.16, hungry: 0.034, min: 7, cap: 7, at: [CAVE], beat: 11 }),
  parrot: one('parrot', { space: 'air', flock: true, loose: true, zone: [0.12, 0.6], v: 46, turn: 2.4, sense: 150, r: 14, eats: ['crumb', 'fruit'], bite: 0.4, hungry: 0.008, min: 4, cap: 4, wakes: [5, 21], rests: ['bough', 'roof'], perch: true, beat: 8 }),
  owl: one('owl', { space: 'air', zone: [0.25, 0.75], range: 700, v: 44, turn: 2, sense: 330, r: 18, eats: ['mouse', 'gecko', 'chick'], bite: 0.8, hungry: 0.007, min: 1, cap: 1, wakes: [17, 7], at: [[60, 560]], rests: ['bough', 'roof'], beat: 5 }),
  hawk: one('hawk', { space: 'air', zone: [0.08, 0.45], range: 900, v: 52, turn: 1.3, sense: 380, r: 22, eats: ['mouse', 'gecko', 'chick', 'snake'], bite: 0.8, hungry: 0.014, min: 1, cap: 1, wakes: [5, 20], at: [SLOPE, ASH], rests: ['bones', 'rock'], beat: 3 }),
  swift: one('swift', { space: 'air', flock: true, zone: [0.06, 0.5], v: 72, turn: 2.6, sense: 90, r: 6, mind: 1, eats: ['moth'], bite: 0.12, hungry: 0.032, min: 6, cap: 7, wakes: [5, 21], beat: 14 }),
  moth: one('moth', { space: 'air', hovers: true, zone: [0.5, 0.98], range: 70, v: 26, turn: 7, sense: 130, r: 4, mind: 0, min: 4, cap: 4, wakes: [17, 7], away: true, at: [[1000, 1070], [1840, 1890], [2820, 2900], [3640, 4100]], beat: 16 }),
  beetle: one('beetle', { space: 'air', hovers: true, flock: true, loose: true, zone: [0.45, 0.95], v: 14, turn: 2, sense: 0, r: 4, mind: 0, min: 6, cap: 6, wakes: [16, 8], away: true, beat: 12, glow: 16, lightCol: '#C8FF5A' }),
  // on the ground
  iguana: one('iguana', { v: 11, turn: 2, r: 22, mind: 1, eats: ['weed', 'crumb'], hungry: 0.016, bite: 0.14, min: 2, cap: 3, on: ['ground', 'rock'], climbs: true, range: 180, at: [COLUMNS, COLUMNS], beat: 2.4 }),
  crab: one('crab', { v: 30, turn: 6, sense: 190, r: 14, mind: 1, eats: ['scrap', 'crumb', 'hatchling'], hungry: 0.018, bite: 0.18, min: 3, cap: 4, on: ['ground', 'planks'], range: 240, at: [SHORE, [1680, 2200], [2190, 2320]], beat: 6 }),
  pig: one('pig', { v: 20, turn: 2.4, r: 26, eats: ['fruit', 'crumb', 'scrap'], scares: ['snake', 'fox'], min: 1, cap: 1, range: 380, at: [JUNGLE], beat: 3 }),
  piglet: one('piglet', { v: 28, turn: 4, r: 12, mind: 1, eats: ['fruit', 'crumb'], min: 2, cap: 2, range: 200, at: [JUNGLE], beat: 6 }),
  goat: one('goat', { v: 30, turn: 3, r: 24, mind: 2, sense: 260, scares: ['mouse', 'gecko'], eats: ['weed'], bite: 0.14, hungry: 0.026, min: 3, cap: 3, on: ['ground', 'rock'], climbs: true, leaps: true, range: 420, at: [[3200, 3520], HILL, HILL], beat: 4 }),
  kid: one('kid', { v: 42, turn: 5, r: 14, mind: 1, sense: 220, min: 1, cap: 1, range: 260, leaps: true, at: [HILL], beat: 7 }),
  monkey: one('monkey', { perch: true, v: 46, turn: 5, sense: 220, r: 20, mind: 5, eats: ['fruit', 'crumb'], scares: ['parrot'], min: 3, cap: 3, on: ['ground', 'bough', 'roof', 'planks'], climbs: true, range: 520, at: [[100, 560], [100, 560], JUNGLE], beat: 5 }),
  baby: one('baby', { v: 40, turn: 6, r: 11, mind: 3, min: 1, cap: 1, on: ['ground', 'bough'], climbs: true, range: 260, at: [[100, 520]], beat: 7 }),
  gecko: one('gecko', { perch: true, v: 48, turn: 9, sense: 200, r: 9, mind: 1, eats: ['moth'], hungry: 0.015, min: 2, cap: 3, on: ['ground', 'planks', 'roof', 'rock', 'cave'], range: 160, at: [VILLAGE, SLOPE], beat: 9 }),
  snake: one('snake', { v: 16, turn: 3, sense: 170, r: 20, mind: 2, eats: ['gecko', 'mouse', 'chick', 'toad'], bite: 0.9, hungry: 0.006, scares: ['hen', 'piglet'], min: 1, cap: 1, range: 420, at: [[4300, 4700]], beat: 5 }),
  sala: one('sala', { v: 26, turn: 3, r: 24, mind: 2, min: 2, cap: 2, range: 200, at: [[3060, 3240], [3060, 3240]], beat: 5, glow: 60, lightCol: '#FF7A1E' }),
  dog: one('dog', { v: 52, turn: 5, sense: 240, r: 20, mind: 4, eats: ['crumb', 'scrap'], scares: ['fox', 'cat', 'monkey'], min: 0, cap: 2, range: 460, at: [VILLAGE], beat: 7 }),
  cat: one('cat', { perch: true, v: 40, turn: 5, sense: 170, r: 16, mind: 4, eats: ['mouse', 'gecko'], bite: 0.7, hungry: 0.004, min: 0, cap: 1, on: ['ground', 'roof', 'planks'], climbs: true, range: 420, home: 1, at: [VILLAGE], beat: 5 }),
  hen: one('hen', { v: 20, turn: 5, r: 13, mind: 1, eats: ['crumb', 'scrap'], bite: 0.12, hungry: 0.024, min: 2, cap: 3, on: ['ground', 'planks'], range: 200, at: [VILLAGE], beat: 7 }),
  chick: one('chick', { v: 26, turn: 7, r: 6, mind: 0, eats: ['crumb'], bite: 0.12, hungry: 0.022, min: 3, cap: 3, range: 160, at: [VILLAGE], beat: 10 }),
  tortoise: one('tortoise', { v: 5, turn: 1, r: 42, mind: 1, eats: ['weed', 'fruit'], bite: 0.12, hungry: 0.016, min: 1, cap: 1, range: 500, at: [LEDGE], beat: 1.2 }),
  hatchling: one('hatchling', { v: 22, turn: 5, r: 7, mind: 0, min: 0, cap: 20, range: 100, at: [[1980, 2140]], beat: 9 }),
  mouse: one('mouse', { v: 52, turn: 9, sense: 230, r: 8, mind: 1, eats: ['crumb', 'scrap'], hungry: 0.03, bite: 0.3, min: 3, cap: 4, on: ['ground', 'den', 'roof'], climbs: true, range: 220, at: [VILLAGE, [2660, 2960], ASH], beat: 10 }),
  scorpion: one('scorpion', { v: 14, turn: 4, sense: 160, r: 15, mind: 1, eats: ['spider'], bite: 0.6, hungry: 0.022, min: 1, cap: 1, on: ['cave', 'ground'], range: 300, at: [CAVE], beat: 6, glow: 18, lightCol: '#52BDAE' }),
  spider: one('spider', { v: 24, turn: 5, sense: 190, r: 14, mind: 1, eats: ['moth'], bite: 0.6, hungry: 0.022, min: 1, cap: 2, on: ['cave'], climbs: true, range: 280, at: [CAVE], beat: 6 }),
  fox: one('fox', { v: 50, turn: 3.4, sense: 280, r: 22, mind: 4, eats: ['mouse', 'chick', 'gecko'], bite: 0.8, hungry: 0.014, scares: ['hen'], min: 1, cap: 1, range: 900, at: [[3240, 4700]], beat: 6 }),
  toad: one('toad', { v: 12, turn: 4, sense: 80, r: 11, mind: 1, eats: ['moth', 'beetle'], hungry: 0.014, min: 1, cap: 2, on: ['ground', 'cave'], range: 120, leaps: true, at: [[4330, 4500]], beat: 2 }),
  heron: one('egret', { v: 18, turn: 2.4, sense: 120, r: 20, mind: 2, eats: ['toad', 'hatchling'], bite: 0.7, hungry: 0.006, min: 2, cap: 2, range: 260, at: [[1700, 2180], [4310, 4500]], on: ['ground', 'planks'], beat: 2.6 }),
  // seen now and then, a few at a time (guest: how often)
  gannet: one('gannet', { space: 'air', zone: [0.2, 0.5], v: 50, turn: 1.8, sense: 360, r: 18, guest: 3, cap: 2, wakes: [5, 20], at: [[1250, 2300], [700, 1700]], rests: ['rock', 'planks'], beat: 5 }),
  tropicbird: one('tropicbird', { space: 'air', zone: [0.1, 0.45], v: 46, turn: 1.6, sense: 300, r: 18, guest: 2, cap: 2, wakes: [5, 20], at: [[1100, 2600], [2600, 4700]], rests: ['rock', 'bones'], beat: 4 }),
  macaw: one('macaw', { space: 'air', zone: [0.15, 0.6], v: 44, turn: 2.4, sense: 150, r: 14, eats: ['fruit', 'crumb'], guest: 3, cap: 2, wakes: [5, 21], at: [JUNGLE, VILLAGE], rests: ['bough', 'roof'], perch: true, beat: 8 }),
  dragonfly: one('dragonfly', { space: 'air', hovers: true, zone: [0.7, 1], range: 160, hang: true, v: 60, turn: 8, sense: 90, r: 8, mind: 1, guest: 4, cap: 2, wakes: [5, 21], away: true, at: [[4320, 4760], [1660, 2200], [380, 600]], beat: 18 }),
  butterfly: one('butterfly', { space: 'air', hovers: true, home: 2, zone: [0.55, 0.95], range: 300, v: 18, turn: 4, sense: 120, r: 8, mind: 3, guest: 4, cap: 2, wakes: [5, 21], away: true, at: [JUNGLE, VILLAGE, LEDGE, [3100, 3900]], beat: 7 }),
  ants: one('ants', { v: 9, turn: 2, r: 12, mind: 0, guest: 3, cap: 2, on: ['ground', 'bough'], range: 220, at: [JUNGLE, [3220, 3480]], beat: 8 }),
  cricket: one('cricket', { v: 26, turn: 8, sense: 190, r: 7, mind: 0, eats: ['crumb'], scares: ['goat', 'fox', 'miner', 'guide', 'visitor'], bite: 0.14, hungry: 0.02, guest: 3, cap: 2, on: ['cave', 'ground'], leaps: true, range: 200, at: [CAVE, ASH], beat: 9 }),
  seaturtle: one('seaturtle', { v: 5, turn: 1, sense: 120, r: 26, mind: 1, guest: 3, cap: 1, wakes: [18, 8], range: 120, at: [[1940, 2160]], beat: 1.4 }),   // she comes ashore by night to lay her eggs
};

export const FLOCKS = [{ sp: 'swift', n: 6, x: 2540 }, { sp: 'parrot', n: 4, x: 340 }, { sp: 'beetle', n: 6, x: 420 }];
export const KEEPS: Record<string, number[]> = { beetle: [0.45, 0.95, 260], parrot: [0.15, 0.7, 500], swift: [0.1, 0.6, 700] };
export const CALLED: Record<string, string> = Object.fromEntries(Object.entries(CAST).map(([k, v]) => [k, BEASTS[v.art]?.called ?? k]));
