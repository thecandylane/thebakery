// What a world is. The sea was the first one; those in worlds/ give the same things, and the engine (core.ts) does the living for all of them: flocks, hunting, fear, hunger, young ones, curiosity,
// play with the cursor, rest on windows, manners while the owner works. A world says who lives in it, where one can walk, swim and fly, what its people do all day, its big moments, and how it looks.
// One world is on a page at a time: core.ts holds it (use), and what it gives is read there the way SPECIES, SPR and PAL are. A world other than the sea is loaded when it is chosen, never before.
// x and y are pixels as in the sea: x from 0 to WW, y down from the top of the screen. What stands is placed from the foot of the screen (w.H - n): screens are 600 to 1500 high and 390 to 2600 wide.
// The desk opens with x 1900 in its middle. Whatever only shows uses w.dice, never w.rnd; every picture is a pure function of the world and t, so reduced motion is one frame.

type C = CanvasRenderingContext2D;
import type { Fleet } from '../vessels.ts';
export type Rows = string[];                  // a picture: rows of palette letters, nose to the right
export type Pal = Record<string, string>;
export interface Move { gx: number; gy: number; k: number; mode: string; turn?: number; first?: boolean }   // k: times its own speed; first: it comes before any fear

// ---- places
// What one can stand on, from a to b: a street, a roof, the ice, a branch, a deck. The first is the ground: it runs through the whole world, and where it has a hole its y lies below the screen, as the trench does.
export interface Level { id: string; kind: string; a: number; b: number; y(w: any, x: number): number; deep?: number }   // deep: px towards the eye over which those who walk there spread. A level may move (a floe): a, b and y are read every tick, and who stands on it goes along
export interface Link { x: number; from: string; to: string; how: 'stairs' | 'ladder' | 'lift' | 'jump' | 'door'; x2?: number }   // the way from one level to another; x2: where it ends, when it leans

// ---- who lives there: a row of SPECIES each (core.ts explains every word), and with it
//   space   air: it flies or floats in the open. water: it swims. floor: it walks. top: it rides on the water. glass: it walks on the desk itself, in front of the world
//   on      the kinds of level a walker keeps to; the ground when not said. climbs: it takes the links as well
//   wakes   [from, to], the hours it is about; the rest of the day it sleeps at home where one sees it, or is away
//   away    while it does not wake it is not there at all: it leaves by the edge of the screen (an owl by day)
//   at      [[a, b], ...]: the stretches of x where the kind lives; anywhere when not said. range: how far it goes from its home
//   rests   the kinds of level on which one that flies sits down (roof, bough); a flock comes down together, and all fly up when one is startled. It sleeps there too; who has none is not there while it sleeps
//   hovers  it can stay where it is in the open, as an insect, a balloon or a drone does. Who flies without it always flies on, or sits
//   perch   a walker with it also climbs onto the windows
//   back    it is drawn before draw.mid, behind what stands there, but is near in all else. far: small and dim, behind that, and noticed by nobody
//   What is left out has a plain value (land.ts, PLAIN), so a row is as short as: { space: 'floor', eats: ['seed'], min: 6 }
// One of them, c, may be told by brains and meets: c.pose (the pose to show), c.space (it goes from the ice into the water: 'water'), c.holds (a small picture of art that it carries, by name), c.young (1 to 0: grows up in five minutes),
// c.on (the level it stands on), c.gone (inside a house, a hole or a hive: not drawn, not hunted, not counted). People are in w.list like all others: c.S.folk, c.trade, c.dress.
// Poses are pictures under a longer name: 'goat:run' or 'goat.run'. What is shown is c.pose, else c.mode (roam, hunt, flee, graze, rest, sleep, perch, play, curious, climb, jump), else its other name (POSES in land.ts: flee and hunt are
// also run, graze eat, rest still, perch sit, the last moment before a bite strike, pounce or dive), else the plain picture. 'goat:young' is a young one, and may have poses of its own: 'goat:young:run'.
// Its feet are on the level: the last row of any picture stands on the line. Only who has a brain of its own (brains) is moved by that alone, and its c.y is the middle of its picture, whatever the pose.
//   called  its name under the cursor, when it is not the key
export type Cast = Record<string, any>;

// ---- people. One maker (folk.ts) draws them all from their dress; a trade is a round of stops through the day.
export interface Dress { skin?: string; hair?: string; head?: string; headCol?: string; umbrella?: string; coat: string; legs?: string; hold?: string; size?: number; extra?: Rows; old?: boolean; chair?: boolean; child?: boolean; skirt?: boolean; px?: number }   // head: hat, hood, helmet, scarf, straw, cook, cap, bun, long, beret, veil, flowers; headCol, umbrella: their colours; hold: umbrella, lantern, torch (both light their way), basket, bag, rod, net, broom, stick, tool, hammer, axe, pick, hoe, shovel, ladle, brush, can, pot, loaf, tray, fan, book, glass, drum, flute, fiddle, or child and wheelchair, the same as the two words below; size: 1 grown up, 1.2 taller (18 cells), 0.7 a child; chair: sits in a wheelchair, and takes lifts and doors only; child: carries one; extra: a picture of its own over the head
export interface Stop {
  at: number | [number, number];              // where; two numbers: anywhere between them
  on?: string;                                // the level, by its id
  does: string;                               // what one sees there: work, sell, buy, sit, eat, sleep, talk, play, fish, sweep, wave, dance, or one of the world's own (acts). Any other words will do ('stir the pot'): the first of them says how it looks (ACT in folk.ts), else it looks like work
  as?: string;                                // how it looks, when does does not say it: 'sit' beside 'listen to the drums'
  secs: [number, number]; hours?: [number, number]; when?(w: any): boolean;
  takes?: string; gives?: string;             // what they pick up here and carry on, what they put down: a picture of art by its name, else a bundle
  face?: 1 | -1;                              // which way one looks there
  says?: string[];                            // a small word over the head now and then; signs and marks, no sentences
}
export interface Trade { called: string; n: number; dress: Dress[]; round: Stop[]; v?: number; px?: number; home?: Stop; with?: string; fears?: string[] }   // with: the kind of pet or beast that walks along; fears: kinds they run from

// ---- what drives, sails, flies or hangs on a rope, and who is in it
export interface Ride { called: string; art: string; px?: number; n: number; v: number; way(w: any, u: number): { x: number; y: number; dir?: number }; ring?: boolean; stops?: { at: number; secs: number }[]; seats?: number; shows?: boolean; far?: boolean; back?: boolean; front?: boolean; glow?: number; hours?: [number, number]; can?(w: any): boolean; body?(c: C, q: any, t: number, w: any): void }   // u from 0 to 1 along its way; seats: how many can ride in it; shows: those in it are drawn, sitting behind its side; without it the picture has its people drawn in

// ---- a big moment, as the whale's duel is in the sea: one at a time, begun only while nobody works and the world is not calm (hushed), and only where it is seen
export interface Moment {
  id: string; every: [number, number]; first?: number; secs: number; rare?: boolean; called?: string;   // seconds; first: when it can come for the first time
  quiet?: string[];                                                                    // kinds that keep away while it runs
  can?(w: any): boolean; start?(w: any, m: any): void; step?(w: any, m: any, dt: number): void; end?(w: any, m: any): void;
  back?(c: C, w: any, m: any): void; front?(c: C, w: any, m: any): void;               // drawn behind the living ones, and before them
}

export interface Lamp { x: number; y: number; r: number; a: number; col?: string }

export interface Food { k: string; most: number; falls: boolean; col: string; wet?: boolean }   // falls: it lies on the levels; else it floats, in the water when wet

// The flag of a project: its pole, and the cloth: 'P' is the colour of the project, '.' empty, the other signs are colours of pal. long: for the project that is open.
export interface Pennant { pole: string; short: string[]; long: string[]; pal?: Record<string, string> }

export interface Realm {
  id: string; name: string;
  cast: Cast; art: Record<string, Rows[]>; pal: Record<string, Pal>; called?: Record<string, string>; many?: Record<string, string>; firm?: boolean; bubble?: { fill: string; ink: string; edge: string };   // firm: a frightened one picks a way and keeps to it for a moment, so nobody trembles between two enemies (the count then sees fewer flights); many: more than one of a kind by its name, where the rules of many.ts would be wrong ({ 'night watch': 'night watchers' }); bubble: the colours of what is shown over a head
  does?: Record<string, string>;   // does: its own words for what one is doing, under the cursor
  flocks: { sp: string; art?: string; n: number; x: number }[]; keeps?: Record<string, number[]>;                                    // who starts as a flock, and where; keeps as KEEPS
  brains?: Record<string, (w: any, c: any, dt: number) => void>;                                                                      // its own ways of thinking, beside the common ones
  meets?: Record<string, (w: any, c: any, dt: number, fd: number) => Move | null>;                                                    // how two of them treat each other (meet.ts)
  bodies?: Record<string, (c: C, q: any, t: number, w: any) => void>;                                                                 // bodies no picture of letters can give
  levels(w: any): Level[]; links?: Link[];
  band(w: any, space: 'air' | 'water', x: number): [number, number] | null;                                                           // the free heights over x, from and to; null where there is none
  top?(w: any): number;                                                                                                               // the line of the water, where a world has one (w.top): the sea's own gulls and boats keep to it
  air?(w: any, x: number): number | null;                                                                                             // where one that breathes comes up, nearest to x; anywhere when not given
  folk?: Record<string, Trade>; acts?: Record<string, ((c: C, q: any, t: number) => void) & { pose?: string }>; figure?(c: any, does: string, up: boolean, load: boolean, w: any): { rows: Rows; pal: Pal; px: number; hand?: [number, number] } | null; rides?: Record<string, Ride>;   // acts: what a stop of its own draws over the one who does it, who stands meanwhile as pose says (else at work). figure: it draws its people itself, by c.dress and c.ph; up: under the open umbrella; hand: the cell where what they carry is held
  food: Food | Food[];                                                                     // what is always there to nibble at, as plankton is; a press on the open world drops some
  moments: Moment[]; stage?(w: any, dt: number): void;                                                                                // and whatever else goes on, once a tick
  glass?: string; weightless?: boolean;                                                                                                                      // glass: who walks on the desk and takes letters, as the crawler does in the sea; only where one can believe it, for to the eye it walks on nothing. weightless: everything floats there
  dust?: string[];                                                                                                                     // the colours of what is thrown up on dry land
  roster: string[];                                                                                                                   // who stands for the projects and chats while fishy chats is on
  berth(w: any, x: number): { x: number; y: number; rock: number }; moor?(c: C, w: any, x: number, y: number): void;                   // where a machine stands or lies, how much it rocks, and what holds it there, drawn behind it
  fleet?: Fleet; pennant?: Pennant;                                                                                                   // what its machines look like (vessels.ts), and the flag of a project
  flag(w: any, x: number): number; alarm: { x: number; y(w: any): number };                                                            // the height of a project's pennant; the red light of Needs You
  draw: {                                     // back, mid and front get a context in screen pixels that is not moved: each slides its own planes by w.cam. w.hour is 0 to 24, w.night 0 to 1, w.storm 0 to 1
    back(c: C, w: any, t: number): void;      // sky, what is far, and all that stands behind the living ones
    mid?(c: C, w: any, t: number): void;      // between those far away (far in the cast) and those near
    front?(c: C, w: any, t: number): void;    // what stands nearer than they do: branches, rain, fog
    under?(c: C, q: any, t: number, w: any): void;   // for each of them, just before it is drawn, in world pixels: its reflection, its shadow
    tint?(w: any): [string, number] | null;           // the light on the living ones: a colour, and how much of it lies over them
    lamps?(w: any): Lamp[];                           // none, or an empty list: the engine lays no dark over the world
  };
}

// w.storm may be set by stage as well: a world has its own weather. The storm the owner turns on in Scenes (w.asked) goes before it.
// Anything may be set on w by stage and read elsewhere (w.rain). The engine reads: w.gather = { x, on?, look: 1 or -1, until, not?: [trades] }: the people leave their round, stand spread round x and look there; w.want = the id of a moment that is to begin now.
// A small meeting or act that somebody may notice is told here, by a name of its own. It does nothing on the desk; worlds.check.ts gives the world a map, and counts how much goes on.
export const saw = (w: any, what: string): void => { w.saw?.set(what, (w.saw.get(what) ?? 0) + 1); };
