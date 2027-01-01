// Glow forest: an old wood where the light comes from below. Small folk live among mushrooms as high as houses, a bakery and a mill keep their lights on, deer go along the back, and a leaf boat crosses the stream.
// What it looks like is in forest-paint.ts and forest-draw.ts, where one can be in forest-places.ts, who lives there in forest-life.ts and forest-folk.ts, what happens now and then in forest-moments.ts.
import { FLEETS, PENNANTS } from './fleets.ts';
import { G, clamp, h2 } from '../core.ts';
import type { Realm } from '../realm.ts';
import { acts, bodies, figure, shine } from './forest-acts.ts';
import { art, pal } from './forest-cast.ts';
import { back, col, dark, front, hourOf, mid } from './forest-draw.ts';
import { folk, rides } from './forest-folk.ts';
import { brains, cast } from './forest-life.ts';
import { moments, stage } from './forest-moments.ts';
import { R } from './forest-paint.ts';
import { HILL, LEAVES, WEBS, at, berthAt, inPond, inStream, level, levels, links, webAt } from './forest-places.ts';
import { dab, stamp } from './islands-view.ts';

const said = (does: string): string | undefined => acts[does]?.pose;
function web(r: number): string[] {   // a corner of a web: four threads from where trunk and bough meet, and two that hang between them
  const up = 4, s = Array.from({ length: r + up + 1 }, () => Array<string>(r + 1).fill('.')), ray = [-0.24, 0.32, 0.9, 1.46], put = (x: number, y: number, k: string) => { const l = s[Math.round(y) + up], i = Math.round(x); if (l?.[i] !== undefined && l[i] !== 'a') l[i] = k; };
  for (const a of ray) for (let d = 0; d <= r; d += 0.6) put(Math.cos(a) * d, Math.sin(a) * d, 'c');
  for (const q of [0.55, 0.94]) for (let i = 0; i < 3; i++) for (let u = 0; u <= 1; u += 0.04) { const d = r * q * (1 - Math.sin(u * Math.PI) * 0.16), x = Math.cos(ray[i]!) * (1 - u) + Math.cos(ray[i + 1]!) * u, y = Math.sin(ray[i]!) * (1 - u) + Math.sin(ray[i + 1]!) * u; put(x * d, y * d, u < 0.06 || u > 0.94 ? 'a' : 'b'); }
  return s.map((l) => l.join(''));
}
const NETS = WEBS.map(([, , r]) => web(r)), HEAP = ['......kk......', '....kkbbkk....', '...kbbabbak...', '..kbabbbbabk..', '.kbbbbakbbbbk.', 'kbabbbkkbbabbk'], LEAF = ['..gggg......', '.gGggggg..g.', 'gggGGGGGGGgg', '.ggg.gggGgg.', '..g...gggg..'];
function small(c: CanvasRenderingContext2D, w: any): void {
  WEBS.forEach((_, i) => { const [x, y, r] = webAt(w, i), n = NETS[i]!; if (x < w.cam - r || x > w.cam + w.W) return; c.globalAlpha = 0.6; stamp(c, `web${i}`, n, { a: '#C6E8DC', b: '#7FB4AA', c: '#5E9C98' }, x - w.cam + n[0]!.length * G / 2, y - 4 * G + n.length * G / 2, 1, G); c.globalAlpha = 1; });
}
// the hill of the ants, and the fallen leaves: before the animals, for they go under them
function litter(c: CanvasRenderingContext2D, w: any): void {
  const y = (x: number): number => level(x < 600 ? 'front1' : 'front3').y(w, x), here = (x: number): boolean => x > w.cam - 60 && x < w.cam + w.W + 60; if (here(HILL)) stamp(c, 'heap', HEAP, { k: '#4A2E22', b: '#8A5530', a: '#C98F4A' }, HILL - 6 - w.cam, y(HILL) - 6, 1, G);
  for (const x of LEAVES) if (here(x)) stamp(c, 'leaf', LEAF, { g: '#5CBF7A', G: '#C6FBDD' }, x - w.cam, y(x) - 4, 1, G);
}

export const realm: Realm = {
  id: 'forest', name: 'Glow forest', cast, art, pal,
  called: { luna: 'moon moth', wisp: 'will-o’-the-wisp', stagbeetle: 'stag beetle', tit: 'blue tit', courier: 'letter mouse', midge: 'midges', marten: 'pine marten' },
  many: { 'night watch': 'night watchers' }, bubble: { fill: '#C6FBDD', ink: '#12323A', edge: '#0A1A22' },
  does: { hide: 'hiding', duel: 'measuring itself', howl: 'calling', follow: 'following on tiptoe', leap: 'jumping', fly: 'flying', mob: 'chasing', climb: 'climbing', sing: 'singing', peck: 'drumming', perch: 'sitting', weave: 'at its web', dance: 'dancing', hover: 'hovering', glow: 'glowing', drift: 'drifting', graze: 'eating', rest: 'resting', carry: 'carrying', swim: 'swimming',
    bake: 'baking', sell: 'selling', buy: 'buying', sweep: 'sweeping', load: 'loading', hammer: 'mending', gather: 'gathering', wash: 'washing', sew: 'sewing', hang: 'hanging out cloth', fiddle: 'playing', pipe: 'playing', drum: 'drumming', watch: 'watching the snails', light: 'lighting lamps', mine: 'digging crystals', brew: 'brewing', fish: 'fishing', tea: 'having tea', swing: 'on the swing', play: 'playing', wave: 'waving', talk: 'talking', eat: 'eating', sit: 'sitting', look: 'looking', wait: 'waiting', stand: 'standing', run: 'running' },
  flocks: [], brains, levels, links,
  band: (w, space, x) => {   // water is where the pond is and where the stream is wide, nowhere else
    const l = at(w); if (space === 'air') return [40, l.hz * G + 60]; const [a, y] = inPond(w, -1, 0), [b] = inPond(w, 1, 0); if (x > a && x < b) return [y - l.pond.ry * 2, y + l.pond.ry * 2];
    const [p, top] = inStream(w, 0.6, -1), [q, low] = inStream(w, 0.95, 1); return x > p && x < q ? [top, low] : null;
  },
  folk: Object.fromEntries(Object.entries(folk).map(([k, T]) => [k, { ...T, round: T.round.map((s) => ({ ...s, ...(said(s.does) && !s.as ? { as: said(s.does)! } : {}) })) }])), acts, figure,
  rides: Object.fromEntries(Object.entries(rides).map(([k, r]) => [k, { ...r, ...(bodies[k] ? { body: bodies[k]! } : {}) }])),
  food: [{ k: 'crumb', most: 12, falls: true, col: '#E8C860' }],
  moments, stage, dust: ['#5CBF7A', '#2C5E47', '#8A5530'], roster: ['fox', 'owl', 'hedgehog', 'squirrel', 'hare', 'frog', 'robin', 'luna'],
  fleet: FLEETS.forest, pennant: PENNANTS.forest,
  berth: (w, x) => { const [px, y] = berthAt(w, x); return { x: px, y, rock: 2 }; },
  flag: (w, x) => level('ground').y(w, clamp(x, 0, 4799)), alarm: { x: 795 * 3, y: (w) => (at(w).house[1] - 73) * G },
  draw: { back, mid(c, w, t) { mid(c, w, t); small(c, w); }, front(c, w, t) { litter(c, w); front(c, w, t); }, under: shine, tint: (w) => { const n = dark(hourOf(w)); return n > 0.04 ? ['#0C2B4A', n * 0.24] : null; } },
};
