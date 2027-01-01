// A small made-up world for the checks (realm.check.ts, view checks): a meadow with a pond, a flock, hares and a fox, a shed with stairs, a farmer with a child and a dog, a cart, and rain.
// It is also the shortest example of what a world has to give (realm.ts). No desk ever loads it.
import { clamp } from './core.ts';
import { saw, type Realm } from './realm.ts';

const ground = (w: any, x: number) => (x > 3000 && x < 3200 ? w.H + 200 : w.H - 60 - Math.sin(x / 300) * 20), POND: [number, number] = [1500, 1900];
const wing = [['a...a', '.aba.', '..b..'], ['.....', 'aabaa', '..b..']], four = (b: string) => [[`${b}....${b}`, `.${b}${b}${b}${b}${b}`, `.${b}..${b}.`], [`${b}....${b}`, `.${b}${b}${b}${b}${b}`, `..${b}${b}..`]];
export const meadow: Realm = {
  id: 'meadow', name: 'Meadow',
  cast: {
    lark: { space: 'air', flock: true, zone: [0.2, 0.8], v: 60, eats: ['seed'], min: 14, r: 7, rests: ['roof', 'ground'], wakes: [5, 20], away: true },
    hare: { mind: 1, v: 60, eats: ['seed'], min: 8, breed: 4, cap: 14, r: 9, range: 500 },
    fox: { mind: 2, v: 62, eats: ['hare', 'lark'], sense: 260, min: 2, r: 13, hungry: 0.03, bite: 0.6 },
    cat: { mind: 3, v: 30, min: 2, r: 9, climbs: true, on: ['ground', 'roof'], perch: true, at: [[2000, 2600]] },
    dog: { v: 50, r: 11 }, carp: { space: 'water', v: 20, zone: [0.2, 0.9], min: 5, r: 9, at: [POND] }, duck: { space: 'top', v: 14, min: 2, r: 9, at: [POND] },
    gecko: { space: 'glass', brain: 'crawler', body: 'legs', home: 2, v: 70, turn: 6, sense: 230, r: 16, eats: ['crumb'], min: 1 },
  },
  art: { lark: wing, hare: four('h'), 'hare:run': four('h').reverse(), fox: four('f'), cat: four('c'), 'cat:sleep': [['.cccc.', 'cccccc']], dog: four('d'), carp: [['c.ccc.', '.ccccc', 'c.ccc.']], duck: [['...dd', 'ddddo', '.ddd.']], cart: [['wwwwwwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwwwwwww', '.ww..............ww.', '.ww..............ww.']] },
  pal: { lark: { a: '#7A5A3A', b: '#C9A070' }, hare: { h: '#A08060' }, fox: { f: '#D9702A' }, cat: { c: '#3A3A44' }, dog: { d: '#E8D8B0' }, carp: { c: '#E88A4A' }, duck: { d: '#5A8A4A', o: '#E8B040' }, cart: { w: '#8A5A2B' } },
  flocks: [{ sp: 'lark', n: 14, x: 1900 }], keeps: { lark: [0.2, 0.8, 0] },
  levels: () => [{ id: 'ground', kind: 'ground', a: 0, b: 4800, y: ground, deep: 12 }, { id: 'shed', kind: 'roof', a: 2200, b: 2420, y: (w) => w.H - 200 }],
  links: [{ x: 2160, x2: 2210, from: 'ground', to: 'shed', how: 'stairs' }],
  band: (w, space, x) => (space === 'air' ? [40, clamp(ground(w, x), 60, w.H) - 14] : x > POND[0] && x < POND[1] ? [w.H - 50, w.H - 6] : null),
  folk: { farmer: { called: 'farmer', n: 4, dress: [{ coat: '#3D7FC9', head: 'straw' }, { coat: '#C94F3D', size: 0.7 }, { coat: '#5FA35A', skirt: true, hold: 'umbrella' }, { coat: '#8A5FB0', old: true, hold: 'stick' }], fears: ['fox'], with: undefined,
    round: [{ at: [2000, 2150], does: 'work', secs: [3, 6], hours: [6, 20], takes: 'bundle' }, { at: 2300, on: 'shed', does: 'sweep', secs: [3, 6], hours: [6, 20], gives: 'bundle' }, { at: [2500, 2700], does: 'sell', secs: [6, 12], hours: [8, 18], gives: 'bread', says: ['!'] }], home: { at: 1950, does: 'sleep', secs: [5, 9] } },
    shepherd: { called: 'shepherd', n: 1, dress: [{ coat: '#7A8A3A', head: 'hood' }], with: 'dog', round: [{ at: [1000, 1400], does: 'sit', secs: [5, 9] }, { at: [2100, 2700], does: 'look', secs: [5, 9] }] } },
  rides: { cart: { called: 'cart', art: 'cart', n: 1, v: 60, seats: 2, shows: true, way: (w, u) => { const x = 1950 + u * 900; return { x, y: ground(w, x) }; }, stops: [{ at: 0.15, secs: 6 }, { at: 0.8, secs: 6 }] } },
  food: { k: 'seed', most: 90, falls: true, col: '#E8D070' },
  moments: [{ id: 'rainbow', every: [200, 300], secs: 12, start: (w, m) => { m.x = w.cam + w.W / 2; } }, { id: 'hawk', every: [900, 999], secs: 5, rare: true, quiet: ['lark'] }],
  stage(w) { if (w.wild) saw(w, 'wild'); }, glass: 'gecko', roster: ['hare', 'carp', 'fox', 'duck'],
  berth: (w, x) => ({ x: clamp(x, POND[0] + 60, POND[1] - 60), y: w.H - 50, rock: 3 }), flag: () => 90, alarm: { x: 2400, y: (w) => w.H - 230 },
  draw: { back(c, w) { c.fillStyle = w.night > 0.5 ? '#101828' : '#9AC8E8'; c.fillRect(0, 0, w.W, w.H); c.fillStyle = '#4A8A3A'; for (let x = 0; x < w.W; x += 12) c.fillRect(x, ground(w, x + w.cam), 12, 300); c.fillStyle = '#8A5A2B'; c.fillRect(2200 - w.cam, w.H - 200, 220, 160); } },
};
