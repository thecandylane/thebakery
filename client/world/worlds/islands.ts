// Sky islands: a world without a floor. Islands hang over a sea of cloud, with a bakery, a mill, a harbour for ships of the air, goats that jump from rock to rock, and a small dragon.
// What it looks like is in islands-paint.ts and islands-draw.ts, who lives there in islands-life.ts and islands-folk.ts, who is seen now and then in islands-guests.ts, what happens now and then in islands-moments.ts.
import { FLEETS, PENNANTS } from './fleets.ts';
import { G, P, clamp } from '../core.ts';
import type { Realm, Ride } from '../realm.ts';
import { acts, baskets, burner, craft, figure, hung, oxcart, ropes, shine } from './islands-acts.ts';
import { art, pal } from './islands-cast.ts';
import { back, dark, front, hourOf, mid, spot, view } from './islands-draw.ts';
import { CABLE, folk, rides } from './islands-folk.ts';
import { guestBrains, guests } from './islands-guests.ts';
import { brains, cast } from './islands-life.ts';
import { moments, stage } from './islands-moments.ts';
import { R } from './islands-paint.ts';
import { level, levels, links, under } from './islands-places.ts';
import { dab } from './islands-view.ts';

const BODY: Record<string, Ride['body']> = {
  airship: craft('airship', 3, [[-14, 6], [2, 6], [16, 6], [28, 6]], [3]), liner: craft('mailship', 2, [], []), wingboat: craft('wingboat', 3, [[-12, 8], [8, 8]], [2, 4]), mailship: craft('mailship', 2, [[-6, 2], [8, 2]], [3]), balloon: craft('balloon', 3, [[-5, 6], [6, 6]], [0], burner), balloon2: craft('balloon2', 3, [[-5, 6], [6, 6]], [1, 4], burner),
  balloon3: craft('balloon3', 2, [], []), glider: craft('glider', 2, [[0, 4]], [3]), gondola: craft('gondola', 3, [[-15, 8], [0, 8], [15, 8]], []), basket: craft('basket', 2, [[0, 6]], [], hung), oxcart,
};
const said = (does: string): string | undefined => acts[does]?.pose;   // how one stands at that work
const poles = (w: any): [number, number] => { const [x, y] = spot(w, 'mill'); return [x, y - 46 * G]; };

export const realm: Realm = {
  id: 'islands', name: 'Sky islands', cast: { ...cast, ...guests }, art, pal,
  called: { dragon: 'small dragon', courier: 'letter bird', midge: 'midges', whale: 'sky whale', ray: 'cloud ray', ribbon: 'ribbon fish', jelly: 'cloud jelly' },
  many: { post: 'letter carriers' }, bubble: { fill: '#FFE2C0', ink: '#3A2450', edge: '#2A1A3E' },
  does: { hide: 'hiding', leap: 'jumping', climb: 'climbing', mob: 'chasing', hover: 'hovering', drift: 'drifting', cruise: 'on its way', fish: 'fishing', duel: 'butting heads', herd: 'herding', milked: 'being milked', fly: 'flying', soar: 'circling', greet: 'saying hello', dance: 'dancing', glow: 'glowing', puff: 'lighting a lamp', graze: 'eating', rest: 'resting',
    bake: 'baking', sell: 'selling', buy: 'buying', sweep: 'sweeping', reap: 'reaping', draw: 'drawing water', hang: 'hanging out washing', fetch: 'taking in washing', milk: 'milking', smoke: 'calming the bees', water: 'watering', hoe: 'hoeing', pick: 'picking apples', press: 'pressing cider', load: 'loading', pull: 'pulling the rope', paint: 'painting', tea: 'having tea', kite: 'flying a kite', swing: 'on the swing', feed: 'feeding pigeons', fiddle: 'playing', hammer: 'mending', light: 'lighting lamps', watch: 'watching the sheep', play: 'playing', wave: 'waving', talk: 'talking', eat: 'eating', read: 'reading', sit: 'sitting', work: 'working', wait: 'waiting', stand: 'standing', run: 'running' },
  flocks: [{ sp: 'swallow', n: 8, x: 2400 }], keeps: { swallow: [0.06, 0.5, 0] },
  brains: { ...brains, ...guestBrains }, levels, links: links.filter((l) => l.how !== 'jump'),   // the rocks and their stones are for the goats
  band: (w, space, x) => (space === 'water' ? null : [40, Math.min(under(w, x), w.H * 0.72)]),   // there is no water to swim in: below the islands lies cloud
  folk: Object.fromEntries(Object.entries(folk).map(([k, T]) => [k, { ...T, round: T.round.map((s) => ({ ...s, ...(said(s.does) ? { as: said(s.does)! } : {}) })) }])), acts, figure, rides: Object.fromEntries(Object.entries(rides).map(([k, r]) => [k, { ...r, ...(BODY[k] ? { body: BODY[k] } : {}) }])),
  food: [{ k: 'grain', most: 16, falls: true, col: '#E8C860' }],
  moments, stage, dust: ['#F2E6D8', '#D9B0A8', '#C98A4A'], roster: ['swallow', 'pigeon', 'stork', 'eagle', 'owl', 'duck', 'dragon', 'butterfly', 'bee'],
  fleet: FLEETS.islands, pennant: PENNANTS.islands,
  berth: (w, x) => ({ x: clamp(x, 90, 4710), y: Math.round(w.H * 0.83), rock: 3 }),
  flag: (w, x) => { const y = under(w, x); return y < w.H ? y : Math.round(w.H * 0.83); }, alarm: { x: 746 * 3, y: (w) => poles(w)[1] },
  draw: {
    back, mid(c, w, t) { mid(c, w, t); const at = (id: string, x: number): [number, number] => [x * 3, level(id).y(w, x * 3)], a = at('dock', CABLE[0]), b = at('ground', CABLE[1]); ropes(c, w, a, b, 96, 27); ropes(c, w, a, b); ropes(c, w, at('fold', 461), at('dock', 489)); },   // on the high rope goes the cable car, on the low ones who takes a basket
    front(c, w, t) { baskets(c, w); front(c, w, t); },
    under: shine,
    tint: (w) => { const h = hourOf(w), n = dark(h), fire = clamp(1 - Math.abs(h - 18.6) / 1.6, 0, 1) * (1 - n); return n > 0.04 ? ['#1B1B4E', n * 0.4] : fire > 0.04 ? ['#C2453E', fire * 0.12] : null; },
  },
};
