// Volcano at night: black rock and ember. There is no day version, the lava is the light; what changes with the hour is who is about. The village lives between the bay and the mountain, its oven is heated by it.
import { FLEETS, PENNANTS } from './fleets.ts';
import type { Realm } from '../realm.ts';
import { G } from './paper.ts';
import { BEASTS } from './volcano-art.ts';
import { LOADS, LOAD_PAL } from './volcano-small.ts';
import { CALLED, CAST, FLOCKS, KEEPS } from './volcano-cast.ts';
import { FOLK, RIDES, RIDE_ART, RIDE_PAL } from './volcano-folk.ts';
import { bat, meetsFor } from './volcano-minds.ts';
import { MOMENTS, stage } from './volcano-moments.ts';
import { JETTY } from './volcano-near.ts';
import { LINKS, band, groundY, hzY, levels, row } from './volcano-places.ts';
import { drawBack, drawFront, drawMid } from './volcano-view.ts';

const art: Realm['art'] = { ...RIDE_ART, ...LOADS }, pal: Realm['pal'] = { ...RIDE_PAL, ...LOAD_PAL };
const SAME: Record<string, string> = { 'pig:eat': 'root', 'hen:eat': 'peck', 'snake:sleep': 'coil', 'snake:rest': 'coil', 'snake:strike': 'strike', 'tortoise:sleep': 'tuck', 'tortoise:hide': 'tuck', 'tortoise:flee': 'tuck', 'bat:sleep': 'hang', 'iguana:sleep': 'rest', 'goat:jump': 'leap', 'kid:jump': 'leap', 'toad:jump': 'leap', 'monkey:sleep': 'sit', 'owl:sleep': 'sit', 'egret:eat': 'strike' };   // the same picture under the name the engine asks for
for (const [k, b] of Object.entries(BEASTS)) { art[k] = b.art; pal[k] = b.pal; for (const [p, rows] of Object.entries(b.poses ?? {})) { art[`${k}:${p}`] = rows as string[][]; pal[`${k}:${p}`] = b.pal; } }
for (const [k, p] of Object.entries(SAME)) { const a = k.split(':')[0]!; if (art[`${a}:${p}`]) art[k] = art[`${a}:${p}`]!; }

export const realm: Realm = {
  id: 'volcano', name: 'Volcano', cast: CAST, art, pal, called: CALLED, many: { 'night watch': 'night watchers' },
  does: { graze: 'eating', hunt: 'hunting', flee: 'running away', hang: 'hanging asleep', hide: 'hiding', guard: 'watching the sky', sneak: 'sneaking', perch: 'sitting', rest: 'resting', sleep: 'asleep', look: 'looking', bake: 'baking bread', knead: 'kneading dough', stack: 'stacking wood', sell: 'selling', buy: 'buying', talk: 'talking', pick: 'picking', wash: 'washing', sit: 'sitting', mend: 'mending nets', fish: 'fishing', haul: 'bringing the catch', hammer: 'at the anvil', heat: 'heating iron', cool: 'cooling iron', stoke: 'at the fire', sharpen: 'sharpening a hook', boil: 'boiling salt', water: 'fetching water', heap: 'heaping salt', shape: 'shaping a pot', dig: 'digging', drum: 'drumming', dance: 'dancing', eat: 'eating', fill: 'filling baskets', empty: 'emptying baskets', load: 'loading', weed: 'weeding', wave: 'waving', cook: 'cooking', cut: 'cutting taro', play: 'playing', feed: 'feeding the hens', chip: 'cutting crystals', brush: 'brushing the bones', read: 'drawing', light: 'lighting the lamp', sail: 'on its way', wait: 'waiting', run: 'running', stand: 'standing', roam: 'about' },
  flocks: FLOCKS, keeps: KEEPS, brains: { bat }, meets: meetsFor(Object.keys(CAST).filter((k) => k !== 'bat')),
  levels, links: LINKS, band, folk: FOLK, rides: RIDES, dust: ['#8F3820', '#68302F', '#454459'],
  food: [{ k: 'weed', most: 20, falls: true, col: '#5F6B2C' }, { k: 'crumb', most: 12, falls: true, col: '#CC7A35' }], moments: MOMENTS, stage,
  roster: ['parrot', 'monkey', 'goat', 'iguana', 'crab', 'tortoise', 'fox', 'bat'],
  fleet: FLEETS.volcano, pennant: PENNANTS.volcano,
  berth: (w, x) => ({ x: 1440 + x / 4800 * 760, y: hzY(w) + 14 * G, rock: 3 }),   // the open water between the columns and the dragon; all machines lie there, wherever their project lives
  flag: (w, x) => groundY(w, x) - 30 * G, alarm: { x: 622 * G, y: (w) => row(w, JETTY) - 30 * G },
  draw: { back: drawBack, mid: drawMid, front: drawFront },
};
