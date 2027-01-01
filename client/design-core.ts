// A design: screens and layouts, and what a change of them is. The desk (desk/designs.ts), the window, the pane and the phone share this. It is a flat list (list-core.ts) in which each thing names the frame it is in, so two windows, a chat's change, versions and undo go as on a board.
// Where things end up is design-lay.ts, how they look is design-draw.ts, the code of a frame is design-html.ts.
import { hue, linkOf, newId, num } from './board-core.ts';
import type { Face } from './board-core.ts';
import { PIC } from './docs-core.ts';
import { listOf, same } from './list-core.ts';

export type Kind = 'frame' | 'text' | 'picture' | 'icon' | 'oval' | 'copy' | 'look';   // copy: a frame that shows another one (of); look: colours and text looks that go by names
export type Sizing = '' | 'fill' | 'fit';   // as big as it says, as big as there is room, as big as what is in it
export type Pad = [top: number, right: number, bottom: number, left: number];
export interface Type { face: Face; size: number; bold: boolean; lead: number; track: number }   // lead: how high a line is, in sizes; track: what stands between letters
export interface Own { text?: string; color?: string; fill?: string; icon?: string; pic?: string; hide?: boolean }
export interface Item {
  id: string; k: Kind; in: string; z: number; name: string;   // in: the frame it is in; z: its place among those there
  x: number; y: number; w: number; h: number; wide: Sizing; high: Sizing; free: boolean; hide: boolean;   // x, y: from the corner of the frame it is in. In a stack only what is free has a place of its own
  lay: '' | 'row' | 'col'; gap: number; pad: Pad; main: '' | 'center' | 'end' | 'between'; cross: '' | 'center' | 'end'; clip: boolean;   // of a frame: a stack or not. main: along it, cross: across it
  fill: string; edge: string; line: number; round: number; shade: number; dim: number;   // colours are #rrggbb, a name (@accent) or none
  text: string; as: string; face: '' | Face; size: number; bold: '' | 'on' | 'off'; lead: number; track: number | null; align: '' | 'c' | 'r'; color: string;   // as: the text look; what is not set here comes from there
  pic: string; whole: boolean; alt: string; icon: string; link: string; tag: string;   // whole: all of the picture, else it covers its place
  look: string; pick: boolean; of: string; own: Record<string, Own>;   // own: what a copy has of its own, by the thing in the original
  ground: string; ink: string; quiet: string; accent: string; over: string; soft: string; rule: string; title: Type; heading: Type; body: Type; small: Type;   // of a look
}
export type Thin = Pick<Item, 'id' | 'k'> & Partial<Item>; export type Patch = Partial<Item>; export type Sets = [string, Patch | null][];
export type Part = { design: Thin[] } | { set: Sets };

export const MOST = 5000, WORDS = 10000, DEEP = 24, ID = /^[A-Za-z0-9][\w.-]{0,39}$/;
export const COLOURS = ['ground', 'ink', 'quiet', 'accent', 'over', 'soft', 'rule'] as const, TYPES = ['title', 'heading', 'body', 'small'] as const, TAGS = ['', 'button', 'link', 'field', 'header', 'nav', 'main', 'footer'] as const;
export type Colour = (typeof COLOURS)[number]; export type TypeName = (typeof TYPES)[number];
export const COLOUR: Record<Colour, string> = { ground: 'Ground', ink: 'Words', quiet: 'Quiet words', accent: 'Accent', over: 'Words on accent', soft: 'Soft ground', rule: 'Lines' }, TYPE: Record<TypeName, string> = { title: 'Title', heading: 'Heading', body: 'Body', small: 'Small' };
export const KIND: Record<Kind, string> = { frame: 'Frame', text: 'Text', picture: 'Picture', icon: 'Icon', oval: 'Oval', copy: 'Copy', look: 'Look' };
// The sizes one designs for.
export const SIZES: Record<string, { label: string; w: number; h: number }> = { phone: { label: 'Phone', w: 390, h: 844 }, tablet: { label: 'Tablet', w: 820, h: 1180 }, desktop: { label: 'Desktop', w: 1440, h: 900 }, a4: { label: 'A4', w: 794, h: 1123 }, card: { label: 'Card', w: 400, h: 240 }, square: { label: 'Square', w: 1080, h: 1080 }, wide: { label: 'Wide', w: 1200, h: 630 } };

const type = (size: number, bold: boolean, lead: number, face: Face = 'sans', track = 0): Type => ({ face, size, bold, lead, track });
export type Look = Pick<Item, 'id' | 'name' | Colour | TypeName>;
const look = (name: string, c: string, title: Type, heading: Type): Omit<Look, 'id'> => { const [ground, ink, quiet, accent, over, soft, rule] = c.split(' ') as [string, string, string, string, string, string, string]; return { name, ground, ink, quiet, accent, over, soft, rule, title, heading, body: type(16, false, 1.5), small: type(13, false, 1.4) }; };
// The looks to start from.
export const LOOKS: Record<string, Omit<Look, 'id'>> = {
  plain: look('Plain', '#ffffff #1b1b1b #5f6368 #1967d2 #ffffff #eef2f7 #d9dde3', type(32, true, 1.2, 'sans', -0.5), type(20, true, 1.3)),
  night: look('Night', '#15181d #f3f4f6 #a3abb8 #7cc4ff #0b1a26 #232932 #363e4a', type(32, true, 1.2, 'sans', -0.5), type(20, true, 1.3)),
  paper: look('Paper', '#fbf7ef #2b2118 #75624e #a63d1f #ffffff #f0e5d2 #dfd0b8', type(36, false, 1.15, 'serif'), type(22, false, 1.3, 'serif')),
  forest: look('Forest', '#ffffff #1c2a20 #566a5c #2c7a4b #ffffff #e2efe6 #c9dccf', type(32, true, 1.2, 'sans', -0.5), type(20, true, 1.3)),
  sea: look('Sea', '#ffffff #14213d #53607a #0b6fa8 #ffffff #e0edf6 #c4d8e6', type(32, true, 1.2, 'sans', -0.5), type(20, true, 1.3)),
  berry: look('Berry', '#ffffff #2c1a24 #775c69 #a12f5f #ffffff #f6e5ec #e6cbd6', type(34, true, 1.15, 'serif'), type(21, true, 1.3, 'serif')),
};
const P = LOOKS.plain!, NONE: Pad = [0, 0, 0, 0];
const USUAL: Omit<Item, 'id' | 'k'> = {
  in: '', z: 0, name: '', x: 0, y: 0, w: 0, h: 0, wide: '', high: '', free: false, hide: false, lay: '', gap: 0, pad: NONE, main: '', cross: '', clip: false, fill: '', edge: '', line: 1, round: 0, shade: 0, dim: 100,
  text: '', as: 'body', face: '', size: 0, bold: '', lead: 0, track: null, align: '', color: '@ink', pic: '', whole: false, alt: '', icon: '', link: '', tag: '', look: '', pick: false, of: '', own: {},
  ground: P.ground, ink: P.ink, quiet: P.quiet, accent: P.accent, over: P.over, soft: P.soft, rule: P.rule, title: P.title, heading: P.heading, body: P.body, small: P.small,
};
const LIST = listOf<Item>('design', 'z', USUAL), { KEYS } = LIST;
export const { full, thin, order, thinOf, between, patched, others } = LIST;
export const Designs = LIST.List; export type Designs = InstanceType<typeof LIST.List>;

// ---- what comes from outside: a file, a chat, another window
const one = <T>(l: readonly T[], v: unknown, or: T): T => (l.includes(v as T) ? v as T : or), arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
export const words = (v: unknown, most = WORDS): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\ufffe\uffff]/g, '').toWellFormed().slice(0, most) : '');
export const isName = (v: unknown): v is `@${Colour}` => typeof v === 'string' && v[0] === '@' && COLOURS.includes(v.slice(1) as Colour), paint = (v: unknown, or = ''): string => (isName(v) ? v : hue(v, or));
const yes = (v: unknown) => v === true, idOf = (v: unknown): string => (typeof v === 'string' && ID.test(v) ? v : ''), size = (v: unknown) => num(v, 0, 0, 20000), side = (v: unknown): Sizing => one(['', 'fill', 'fit'] as const, v, ''), iconOf = (v: unknown): string => (typeof v === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(v) ? v : ''), picOf = (v: unknown): string => (typeof v === 'string' && PIC.test(v) ? v : '');
const typeOf = (k: TypeName) => (v: any): Type => ({ face: one(['sans', 'serif'] as const, v?.face, P[k].face), size: num(v?.size, P[k].size, 6, 600), bold: v?.bold === undefined ? P[k].bold : yes(v.bold), lead: num(v?.lead, P[k].lead, 0.6, 4), track: num(v?.track, 0, -20, 100) });
const PATH = /^[A-Za-z0-9][\w.>-]{0,199}$/;   // a thing in a copy in a copy: each step after a >
function ownOf(v: any): Record<string, Own> {
  const out: [string, Own][] = []; if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  for (const [id, x] of Object.entries(v) as [string, any][]) { if (!PATH.test(id) || !x || typeof x !== 'object' || out.length >= 200) continue; const o: Own = { ...(typeof x.text === 'string' ? { text: words(x.text, 2000) } : {}), ...(typeof x.color === 'string' ? { color: paint(x.color, '@ink') } : {}), ...(typeof x.fill === 'string' ? { fill: paint(x.fill) } : {}), ...(typeof x.icon === 'string' ? { icon: iconOf(x.icon) } : {}), ...(typeof x.pic === 'string' ? { pic: picOf(x.pic) } : {}), ...(typeof x.hide === 'boolean' ? { hide: x.hide } : {}) }; if (Object.keys(o).length) out.push([id, o]); }
  return Object.fromEntries(out);
}
const FIELD: { [K in keyof typeof USUAL]: (v: any, k: Kind) => Item[K] } = {
  in: idOf, z: (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1e12, Math.min(1e12, v)) || 0 : 0), name: (v) => words(v, 80).replace(/\s+/g, ' ').trim(), x: (v) => num(v), y: (v) => num(v), w: size, h: size, wide: side, high: side, free: yes, hide: yes,
  lay: (v, k) => (k === 'frame' ? one(['', 'row', 'col'] as const, v, '') : ''), gap: (v) => num(v, 0, 0, 2000), pad: (v) => { const l = arr(v).map((n) => num(n, 0, 0, 5000)); return l.length === 4 ? l as Pad : NONE; }, main: (v) => one(['', 'center', 'end', 'between'] as const, v, ''), cross: (v) => one(['', 'center', 'end'] as const, v, ''), clip: yes,
  fill: (v) => paint(v), edge: (v) => paint(v), line: (v) => num(v, 1, 0.5, 100), round: (v) => num(v, 0, 0, 9999), shade: (v) => one([0, 1, 2, 3], v, 0), dim: (v) => num(v, 100, 0, 100),
  text: (v, k) => (k === 'text' ? words(v) : ''), as: (v) => one(TYPES as readonly string[], v, 'body'), face: (v) => one(['', 'sans', 'serif'] as const, v, ''), size: (v) => (v ? num(v, 0, 6, 600) : 0), bold: (v) => one(['', 'on', 'off'] as const, v, ''), lead: (v) => (v ? num(v, 0, 0.6, 4) : 0), track: (v) => (typeof v === 'number' ? num(v, 0, -20, 100) : null), align: (v) => one(['', 'c', 'r'] as const, v, ''), color: (v) => paint(v, '@ink'),
  pic: picOf, whole: yes, alt: (v) => words(v, 500), icon: iconOf, link: linkOf, tag: (v) => one(TAGS as readonly string[], v, ''), look: idOf, pick: yes, of: (v, k) => (k === 'copy' ? idOf(v) : ''), own: (v, k) => (k === 'copy' ? ownOf(v) : {}),
  ground: (v) => hue(v, P.ground), ink: (v) => hue(v, P.ink), quiet: (v) => hue(v, P.quiet), accent: (v) => hue(v, P.accent), over: (v) => hue(v, P.over), soft: (v) => hue(v, P.soft), rule: (v) => hue(v, P.rule), title: typeOf('title'), heading: typeOf('heading'), body: typeOf('body'), small: typeOf('small'),
};
export function cleanItem(v: any): Item | null {
  if (typeof v?.id !== 'string' || !ID.test(v.id) || typeof v.k !== 'string' || !Object.hasOwn(KIND, v.k)) return null; const k = v.k as Kind;
  return { id: v.id, k, ...Object.fromEntries(KEYS.map((f) => [f, (FIELD[f] as (v: any, k: Kind) => unknown)(v[f] === undefined ? USUAL[f] : v[f], k)])) } as unknown as Item;
}
// The same, kept with only what is other than usual. What is not there is not looked at: a big design is clean in a few ms.
function thinItem(v: any): Thin | null { if (typeof v?.id !== 'string' || !ID.test(v.id) || typeof v.k !== 'string' || !Object.hasOwn(KIND, v.k)) return null; const t: Record<string, unknown> = { id: v.id, k: v.k }; for (const f of KEYS) if (v[f] !== undefined) { const c = (FIELD[f] as (v: any, k: Kind) => unknown)(v[f], v.k); if (!same(c, USUAL[f])) t[f] = c; } return t as Thin; }
export function cleanDesign(v: unknown): Thin[] { const by = new Map<string, Thin>(); for (const x of arr(v)) { if (by.size >= MOST) break; const s = thinItem(x); if (s && !by.has(s.id)) by.set(s.id, s); } return [...by.values()].sort(order); }
export const clean = (x: unknown): Part[] => [{ design: cleanDesign(arr(x)[0]?.design) }], itemsOf = (p: readonly unknown[]): Item[] => thinOf(p).map(full);
export const partOf = (l: Iterable<Item>): Part[] => [{ design: [...l].sort(order).map(thin) }];
export const wordsOf = (p: readonly unknown[]): string => thinOf(p).flatMap((s) => [s.k === 'look' ? '' : s.name ?? '', s.text ?? '', ...Object.values(s.own ?? {}).map((o) => o.text ?? '')]).filter(Boolean).join('\n');

// ---- the names
export const looksOf = (l: Iterable<Item>): Look[] => { const out = [...l].filter((s) => s.k === 'look').sort(order); return out.length ? out : [{ id: '', ...P }]; };
export const colourOf = (c: string, l: Look): string => (isName(c) ? l[c.slice(1) as Colour] : c), typeIn = (s: Item, l: Look): Type => { const t = l[(TYPES.includes(s.as as TypeName) ? s.as : 'body') as TypeName]; return { face: s.face || t.face, size: s.size || t.size, bold: s.bold ? s.bold === 'on' : t.bold, lead: s.lead || t.lead, track: s.track ?? t.track }; };
export const nameOf = (s: Item): string => s.name || (s.k === 'text' ? s.text.replace(/\s+/g, ' ').trim().slice(0, 60) : s.k === 'icon' ? s.icon : '') || (s.k === 'frame' && s.lay ? (s.lay === 'row' ? 'Row' : 'Column') : KIND[s.k]);
export const newItem = (k: Kind, more: Patch): Item => full({ id: newId(), k, ...more });
