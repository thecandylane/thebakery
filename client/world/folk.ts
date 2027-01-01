// People. One maker draws them from their dress, and one mind takes them through their day: a round of stops (realm.ts, Trade), with pauses, errands, greetings, talk, fear, weather, and a home at night.
import { PAL, SPR, hashText, mayFollow, mix, spr } from './core.ts';
import { along, asleep, home as near, lay, levelOf, place as put1, send, stand, tread, wayOf, within } from './land.ts';
import { stopFor } from './rides.ts';
import { saw, type Dress, type Realm, type Rows, type Stop, type Trade } from './realm.ts';

type C = CanvasRenderingContext2D;
const plain = (d: Dress): Dress => (d.hold === 'child' ? { ...d, hold: undefined, child: true } : d.hold === 'wheelchair' ? { ...d, hold: undefined, chair: true } : d);   // both can also be said as something they hold
export const people = (r: Realm): Record<string, any> => Object.fromEntries(Object.entries(r.folk ?? {}).map(([k, T]) => [k, { body: 'folk', brain: 'folk', folk: true, trade: { ...T, dress: T.dress.map(plain) }, space: 'floor', art: k, px: T.px ?? 2, mind: 3, v: T.v ?? 26, r: 14, min: T.n, dot: T.dress[0]?.coat }]));

// ---- how one looks
const W = 19, H = 25, X = 7;   // cells: the picture, and where the body begins
type Grid = string[][];
const put = (g: Grid, x: number, y: number, s: string) => { for (let i = 0; i < s.length; i++) if (s[i] !== '.' && g[y] && x + i >= 0 && x + i < W) g[y]![x + i] = s[i]!; };
const line = (g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) put(g, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), ch); };
const ACT: Record<string, string> = { sell: 'give', buy: 'give', cook: 'stir', bake: 'stir', eat: 'eat', fish: 'fish', sleep: 'lie', wait: 'stand', walk: 'walk', climb: 'climb', jump: 'run', rest: 'stand', run: 'run', play: 'run', look: 'look', shelter: 'stand', stand: 'stand', talk: 'talk', wave: 'wave', dance: 'dance', work: 'work', sweep: 'sweep', sit: 'sit', read: 'read', carry: 'walk', drum: 'drum', music: 'drum',
  heat: 'stir', stir: 'stir', knead: 'stir', wash: 'stir', bathe: 'stir', splash: 'stir', hand: 'give', give: 'give', show: 'give', point: 'give', tell: 'talk', call: 'wave', hush: 'stand', listen: 'sit', warm: 'sit', steam: 'sit', watch: 'look', measure: 'look', draw: 'read', race: 'run', chase: 'run', skate: 'run', practise: 'dance', tune: 'sit', 'play a game': 'talk' };   // a stop may use any words: the whole of them counts, else the first, else it is work
const ROAM = new Set(['play', 'race', 'chase', 'skate', 'splash', 'throw']), wordOf = (does: string) => (ACT[does] ? does : does.split(' ')[0]!);
const FRAMES: Record<string, [number, number]> = { walk: [4, 7], run: [4, 11], work: [4, 4], sweep: [4, 4], wave: [2, 5], talk: [4, 2.2], dance: [4, 4], climb: [2, 5], stir: [2, 5], eat: [2, 2], drum: [2, 7], give: [2, 1.2], fish: [2, 0.6], look: [4, 1] };   // how many pictures, and how many in a second
const WALK = [[[-2, 0], [1, 0]], [[-1, 1], [0, 0]], [[1, 0], [-2, 0]], [[0, 0], [-1, 1]]], RUN = [[[-3, 1], [2, 0]], [[-1, 1], [1, 1]], [[2, 0], [-3, 1]], [[1, 1], [-1, 1]]];   // the far leg and the near one: how far ahead the foot is, and how high
const ARMS: Record<string, number[][]> = { down: [[1, 0], [1, 1], [1, 2]], fore: [[1, 0], [2, 1], [3, 1], [4, 1]], back: [[1, 0], [0, 1], [-1, 2]], ahead: [[1, 0], [2, 1], [3, 2]], up: [[2, 0], [3, -1], [4, -2], [4, -3]], high: [[2, 0], [3, 0], [4, -1]], low: [[1, 0], [2, 1], [3, 2], [4, 3]], mouth: [[1, 0], [2, 1], [3, 0], [4, -1]] };
const REACH: Record<string, string[]> = { run: ['back', 'fore', 'ahead', 'fore'], wave: ['high', 'up'], work: ['up', 'high', 'low', 'low'], sweep: ['fore', 'low', 'fore', 'low'], stir: ['ahead', 'fore'], eat: ['ahead', 'mouth'], drum: ['fore', 'high'], give: ['high', 'fore'], fish: ['fore', 'fore'], read: ['fore'], dance: ['fore', 'up', 'fore', 'up'], climb: ['high', 'up'], talk: ['down', 'fore', 'down', 'high'], look: ['down', 'down', 'down', 'up'], sit: ['ahead'], walk: ['back', 'down', 'ahead', 'down'] };
const HATS: Record<string, [number, number, string][]> = {
  hat: [[-1, 0, 'HHHHHH'], [0, -1, 'HHHH'], [0, -2, 'HHHH']], straw: [[-2, 0, 'HHHHHHHH'], [-1, -1, 'HHHHHH'], [1, -2, 'HH']], hood: [[0, -1, '.HHH'], [-1, 0, '.HHHH'], [-1, 1, 'HHHss'], [-1, 2, 'HHses'], [0, 3, 'HHHH']], helmet: [[0, -1, '.HH.'], [0, 0, 'HHHH'], [0, 1, 'HHHH']],
  scarf: [[-1, 3, 'HHHHH'], [-1, 4, 'H']], cook: [[0, 0, 'HHHH'], [-1, -1, 'HHHHHH'], [-1, -2, '.HHHH']], cap: [[0, -1, '.HHH'], [0, 0, 'HHHHHH']], bun: [[-1, 0, 'hhhhh'], [-1, -1, '.hh']], long: [[-1, 1, 'hh'], [-1, 2, 'hh'], [-1, 3, 'hh'], [-1, 4, 'hh'], [-1, 5, 'h']],
  beret: [[-1, 0, 'HHHHH'], [-1, -1, '.HHHH']], veil: [[-2, 0, 'HHHHHHHH'], [0, -1, 'HHHH'], [0, 1, '.PsP'], [0, 2, 'PsPs'], [0, 3, '.PsP'], [0, 4, 'PPPP']], flowers: [[-1, 0, 'HyUyHy']],
};
// what is in the hand: from the hand, how far to the side and down it begins, and its rows
const HELD: Record<string, [number, number, string[]]> = {
  lantern: [-1, 1, ['.w.', 'yyy', 'yYy']], basket: [-1, 1, ['w.w', 'wWw', 'www']], paper: [0, -1, ['PP', 'PP']], book: [0, -1, ['UPPU', 'UPPU']], tray: [-1, -1, ['WWWW']], torch: [0, -5, ['.y', 'yY', 'Yy', 'w.', 'w.', 'w.', 'w.']], pot: [-1, -2, ['.HHH.', 'HwHwH', '.HHH.']], loaf: [-1, -1, ['.WWW', 'WwWW']],
  fan: [0, -3, ['.UUU', 'UuUu', '.UU.', '.w..']], ladle: [0, 0, ['w..', '.w.', '.mm']], brush: [0, -2, ['h', 'w', 'w']], bag: [-2, 1, ['.ww.', 'wWWw', 'wWWw']], glass: [-1, -1, ['mmwww']], can: [-1, 0, ['m..mm', 'mmmm.', 'mmm..']], fiddle: [-4, -1, ['WWw...', 'WWWwww', '..P..P']],
};
const LONGS: Record<string, [number, string[]]> = { tool: [2, ['mm']], hammer: [3, ['mmm', 'mmm']], axe: [3, ['mm', 'mmm']], pick: [4, ['.mmm', 'm.w.m']], hoe: [6, ['mm', 'm.']], shovel: [5, ['mm', 'mm']], net: [5, ['.WW.', 'W.WW', 'WW.W', '.WW.']] };   // a handle so long, and what is at its end
export function figure(d: Dress, act: string, f: number, up: boolean, load: boolean): Rows { // rows of letters, nose to the right, the feet on the last row; up: the umbrella is open
  const g: Grid = Array.from({ length: H }, () => Array(W).fill('.')), small = (d.size ?? 1) < 0.85, tall = (d.size ?? 1) > 1.1, legs = small ? 3 : tall ? 6 : 5, body = small ? 3 : tall ? 7 : 5, sits = act === 'sit' || act === 'fish' || !!d.chair, bent = d.old && !sits ? 1 : 0, foot = H - 1, out = () => g.map((r) => r.join(''));
  if (act === 'lie' && !d.chair) { put(g, 1, foot - 2, '..ccccccc.hh'); put(g, 1, foot - 1, 'bllcccccahsss'); put(g, 1, foot, 'bLLCCCCCChss'); if (d.head) put(g, 11, foot - 3, 'HH'); return out(); }
  const hip = foot - legs + (d.chair ? legs - 3 : sits ? legs - 2 : 0) + (act === 'dance' && f % 2 ? 1 : 0), t = hip - body + 1, y = t - 4;   // t: where the body begins, y: the head
  const leg = (near: number, [dx, dy]: number[]) => { const x = X + 1 + near; line(g, x, hip + 1, x + dx!, foot - 1 - dy!, near ? 'l' : 'L'); put(g, x + dx!, foot - dy!, 'bb'); };
  if (d.chair) { put(g, X + 1, hip + 1, 'llll'); put(g, X + 4, foot - 2, 'l'); put(g, X + 4, foot - 1, 'bb'); }
  else if (sits) { put(g, X + 1, hip + 1, 'llll'); put(g, X + 4, foot, 'bb'); put(g, X + 1, foot, 'www'); }
  else if (d.skirt) { put(g, X, hip + 1, 'cccc'); for (let j = 2; j < legs; j++) put(g, X - (j < 3 ? 0 : 1), hip + j, j < 3 ? 'Cccc' : 'Cccccc'); const s = act === 'walk' || act === 'run' ? [1, 0, -1, 0][f % 4]! : 0; put(g, X + 1 + s, foot, 'b'); put(g, X + 3 - s, foot, 'b'); }
  else { const step = act === 'walk' ? WALK[f % 4]! : act === 'run' ? RUN[f % 4]! : act === 'climb' ? [[0, f % 2], [0, 1 - f % 2]] : act === 'dance' ? [[f < 2 ? -1 : 0, f === 1 ? 1 : 0], [f < 2 ? 0 : 1, f === 3 ? 1 : 0]] : [[-1, 0], [0, 0]]; leg(0, step[0]!); leg(1, step[1]!); }
  for (let j = 0; j < body; j++) put(g, X + (j < 2 ? bent : 0), t + j, 'Cccc');   // one who is old bends forward
  const hx = X + bent + (act === 'run' ? 1 : 0), s = t + 1; put(g, hx, y, 'hhhh');
  if (act === 'look') { put(g, hx, y + 1, 'hsse'); put(g, hx, y + 2, 'hhss'); put(g, hx, y + 3, 'hhss'); } else { put(g, hx, y + 1, 'hhss'); put(g, hx, y + 2, 'hses'); put(g, hx, y + 3, 'hsss'); }
  if (d.old && d.head !== 'scarf') put(g, hx + 2, y + 3, 'hh');
  if (d.head) for (const [dx, dy, r] of HATS[d.head] ?? []) put(g, hx + dx, y + dy, r);
  d.extra?.forEach((r, j) => put(g, hx + 2 - (r.length >> 1), y - d.extra!.length + j, r));
  // the arm, and what is in the hand
  const how = up || load ? 'fore' : act === 'walk' && d.hold && d.hold !== 'umbrella' ? 'fore' : REACH[act]?.[f] ?? (d.hold && d.hold !== 'umbrella' ? 'ahead' : 'down'), pts = ARMS[how]!, end = pts.length - 1;
  pts.forEach(([a, b], i) => put(g, X + a! + bent, s + b!, i === end ? 's' : 'a')); if (act === 'dance') { put(g, X - 1, s - f % 2, 'a'); put(g, X - 2, s + (f % 2 ? -2 : 1), 's'); }
  const ax = X + pts[end]![0]! + bent, ay = s + pts[end]![1]!;
  if (d.child) { put(g, X + 3, t - 2, 'hh'); put(g, X + 3, t - 1, 'hs'); put(g, X + 3, t, 'HH'); put(g, X + 3, t + 1, 'HH'); put(g, X + 2, t + 2, 'aas'); }
  const tool = act === 'fish' ? 'rod' : act === 'sweep' ? 'broom' : act === 'work' && (!d.hold || d.hold === 'umbrella') ? 'tool' : act === 'read' ? 'paper' : d.hold;
  if (up) { line(g, ax, ay, ax, y - 3, 'w'); put(g, ax - 5, y - 5, '.UUUUUUU'); put(g, ax - 6, y - 4, '.UUUUUUUUUU'); put(g, ax - 7, y - 3, 'UUuUUUuUUUuUU'); }
  else if (tool === 'umbrella') { if (act === 'walk' || act === 'stand') line(g, X + 1, s + 2, X - 1, foot - 1, 'U'); }   // shut, under the arm
  else if (HELD[tool!]) { const [dx, dy, r] = HELD[tool!]!; r.forEach((q, j) => put(g, ax + dx, ay + dy + j, q)); }
  else if (LONGS[tool!]) { const [n, r] = LONGS[tool!]!, [a, b] = how === 'up' ? [0.4, -1] : how === 'high' ? [0.8, -0.8] : [0.8, 0.5], x = act === 'work' ? Math.round(ax + a! * n) : X - 2, y1 = act === 'work' ? Math.round(ay + b! * n) : s - 2; line(g, ax, ay, x, y1, 'w'); r.forEach((q, j) => put(g, x - (q.length >> 1), y1 - 1 + j, q)); }   // it swings while they work, else it lies on the shoulder
  else if (tool === 'rod') line(g, ax, ay, ax + 6, ay - 6 - f, 'w');
  else if (tool === 'broom') { const x = ax + (f % 2 ? 2 : 0); line(g, ax - 1, ay - 2, x, foot - 1, 'w'); put(g, x - 1, foot, 'WWW'); }
  else if (tool === 'stick') line(g, ax, ay, ax, foot, 'w');
  else if (tool === 'drum') { put(g, X + 3, s + 2, 'PPP'); put(g, X + 3, s + 3, 'WWW'); put(g, X + 3, s + 4, 'WWW'); }
  else if (tool === 'flute') line(g, hx + 3, y + 3, hx + 7, y + 4, 'w');
  if (d.chair) { for (const j of [-2, -1, 0]) put(g, X - 1, hip + j, 'x'); put(g, X - 1, foot - 3, '.mmm.'); for (const j of [2, 1]) put(g, X - 1, foot - j, act === 'walk' && f % 2 ? 'm.m.m' : 'mmxmm'); put(g, X - 1, foot, '.mmm.'); put(g, X + 5, foot, 'x'); }
  return out();
}
const HAIR = ['#2A1A12', '#5A3A1E', '#1A1A22', '#8A5A2A', '#C9A050', '#6E2E1A'], SKIN = ['#F2C9A0', '#D9A070', '#A86E44', '#6E4428', '#F6D8B8', '#8A5834'], CLOTH = ['#C94F3D', '#3D7FC9', '#E3B341', '#5FA35A', '#8A5FB0', '#D77FA0'];
const looks = new WeakMap<Dress, { pal: Record<string, string>; rows: Map<string, Rows> }>();
function lookOf(d: Dress) { // the colours a dress leaves out are its own, and always the same
  let l = looks.get(d); if (l) return l;
  const n = hashText(`${d.coat}${d.head ?? ''}${d.hold ?? ''}${d.legs ?? ''}${d.size ?? 1}`), cloth = CLOTH[(n >>> 6) % CLOTH.length]!, legs = d.legs ?? '#3A3A4A', brolly = d.umbrella ?? cloth;
  const head = d.headCol ?? ({ straw: '#D9B45A', cook: '#F4F4F0', hood: mix(d.coat, '#000000', 0.15) } as Record<string, string>)[d.head ?? ''] ?? cloth;
  l = { rows: new Map(), pal: { h: d.hair ?? (d.old ? '#D8D8DC' : HAIR[n % HAIR.length]!), s: d.skin ?? SKIN[(n >>> 3) % SKIN.length]!, e: '#1A1010', H: head, c: d.coat, C: mix(d.coat, '#000018', 0.35), a: mix(d.coat, '#FFFFFF', 0.22), l: legs, L: mix(legs, '#000010', 0.35), b: '#2A2018', w: '#8A5A2B', W: '#C98F4A', m: '#9AA6B4', x: '#2A2A34', y: '#FFD98A', Y: '#FFFBE0', P: '#F0EBDC', U: brolly, u: mix(brolly, '#FFFFFF', 0.3) } };
  looks.set(d, l); return l;
}
export function frameOf(d: Dress, does: string, ph: number, up = false, load = false): { rows: Rows; pal: Record<string, string> } {
  const l = lookOf(d), a = ACT[wordOf(does)] ?? 'work', [n, rate] = FRAMES[a] ?? [1, 1], f = Math.floor(Math.max(0, ph) * rate) % n, k = `${a} ${f} ${up ? 1 : 0} ${load ? 1 : 0}`;
  let rows = l.rows.get(k); if (!rows) l.rows.set(k, rows = figure(d, a, f, up, load)); return { rows, pal: l.pal };
}
const wet = (w: any) => Math.max(w.storm ?? 0, w.rain ?? 0);
const PX = (c: any) => c.dress?.px ?? c.S.px;
type Look = { rows: Rows; pal: Record<string, string>; px: number; hand?: [number, number] };
const lookAt = (c: any, does: string, up: boolean, load: boolean, w: any): Look => w.realm?.figure?.(c, does, up, load, w) ?? { ...frameOf(c.dress, does, c.ph, up, load), px: PX(c) };   // a world may draw its own people
export const folkOver = (c: any, w: any) => (w.realm?.figure && c.dress ? lookAt(c, 'stand', false, false, w).rows.length * lookAt(c, 'stand', false, false, w).px - 18 : ((c.dress?.size ?? 1) < 0.85 ? 10 : (c.dress?.size ?? 1) > 1.1 ? 18 : 15) * PX(c) - 18);
const LOAD = ['wwww', 'WWwW', 'wwww'], LOADS = { w: '#8A5A2B', W: '#C98F4A' };
export function drawFolk(c2: C, c: any, t: number, w: any) {
  if (!c.dress || c.gone || c.rides) return;
  const d: Dress = c.dress, own = w.realm.acts?.[c.mode], does = c.as ?? (own ? own.pose ?? 'work' : c.mode === 'walk' && !c.moves ? 'stand' : c.mode), { rows, pal, px: g, hand } = lookAt(c, does, d.hold === 'umbrella' && wet(w) > 0.25 && c.mode !== 'sleep', !!c.load, w), tall = rows.length * g;
  spr(c2, rows, pal, c.x, c.y + 8 - tall / 2, c.dir, g);
  if (c.load && c.mode !== 'sleep') { const r = SPR[c.load]?.[0] ?? LOAD; const [a, b] = hand ? [(hand[0] - rows[0]!.length / 2) * g, tall - hand[1] * g] : [3 * g + r[0]!.length * Math.min(g, 2) / 2, 8 * g]; spr(c2, r, PAL[c.load] ?? LOADS, c.x + c.dir * a, c.y + 8 - b, c.dir, Math.min(g, 2)); }
  own?.(c2, c, t);
}
export function seated(c2: C, c: any, x: number, y: number, dir: number, w: any) { const { rows, pal, px: g } = lookAt(c, 'sit', false, false, w); spr(c2, rows, pal, x, y + 8 - rows.length * g / 2, dir, g); }   // y: where the seat is

// ---- what one does all day
const between = (w: any, [a, b]: [number, number]) => a + w.rnd() * (b - a), pick = <T>(w: any, a: T[]): T => a[Math.floor(w.rnd() * a.length)]!;
const open = (w: any, c: any, s: Stop) => (!s.hours || within(((w.hour ?? 12) + (c.seed % 60 - 30) / 75 + 24) % 24, s.hours)) && (!s.when || s.when(w));   // nobody comes or goes on the stroke of the hour
const seen = (w: any, x: number) => x > w.cam - 30 && x < w.cam + w.W + 30;
const all = (w: any): any[] => { if (w.folkT !== w.t) { w.folkT = w.t; w.people = w.list.filter((o: any) => o.S.folk && !o.gone && !o.rides && o.dress); } return w.people; };
const IN = new Set(['sleep', 'inside']);   // done at home, behind the door
const act = (w: any, c: any, k: string, secs: number, more: object = {}) => { c.act = { k, until: w.t + secs, ...more }; }, cry = (c: any, s: string, secs = 1.3) => { c.bubble = s; c.bt = secs; };
const spot = (w: any, s: Stop) => ({ x: typeof s.at === 'number' ? s.at + (w.rnd() - 0.5) * 8 : between(w, s.at), on: s.on ?? lay(w).all[0]!.id });

function arrive(w: any, c: any) { // the first tick: a dress, a pace, and the stop where this time of day finds them
  const T: Trade = c.S.trade, n = T.round.length, i = w.list.filter((o: any) => o.sp === c.sp).indexOf(c), r = (c.seed % 101) / 101, d: Dress = T.dress[i % T.dress.length]!;
  c.trade = T; c.dress = d; c.glow = d.hold === 'torch' ? 70 : d.hold === 'lantern' ? 46 : 0; c.pace = c.S.v * (0.82 + 0.36 * r) * (d.old ? 0.6 : d.chair ? 0.85 : (d.size ?? 1) < 0.85 ? 1.15 : 1); c.greet = w.t + r * 9; c.mode = 'stand'; c.row = 0; c.tasks = 0; c.moves = false;
  c.stop = Math.floor(i * n / Math.max(1, T.n) + r) % n; const now = w.t > 1 ? undefined : T.round.map((_, k) => (c.stop + k) % n).find((k) => open(w, c, T.round[k]!)), s = now === undefined ? T.home : T.round[now]; if (now !== undefined) c.stop = now;
  const p = s ? spot(w, s) : { x: c.x, on: near(w, c.S, c.x, 0)!.id }, l = levelOf(w, p.on) ?? lay(w).all[0]!; stand(w, c, l, p.x);
  c.task = { s: s ?? { at: c.x, does: 'inside', secs: [2, 6] }, x: c.x, on: l.id, there: true, left: s && now !== undefined ? between(w, s.secs) * w.rnd() : 2, home: now === undefined }; c.gone = now === undefined && (!s || IN.has(s.does));
  if (T.with && !(w.list.filter((o: any) => o.sp === T.with).length >= w.stock?.[T.with])) { const q = put1(w, T.with, c.x, c.seed); if (q.S.space === 'floor') { stand(w, q, l, c.x - 20); q.owner = c; } }
}
function go(w: any, c: any, s: Stop, more: object = {}): boolean {
  const p = spot(w, s), l = levelOf(w, p.on); if (!l) return false;
  if (!send(w, c, p.on, p.x)) { if (!c.gone && seen(w, c.x) || seen(w, p.x)) return false; stand(w, c, l, p.x); }   // there is no way: it is taken there where nobody sees it
  c.task = { s, x: c.goal ?? c.x, on: p.on, there: false, left: between(w, s.secs), ...more }; c.gone = false; return true;
}
function next(w: any, c: any) { // the next stop of the round that is open now; now and then a ride or an errand; else home
  const T: Trade = c.trade, n = T.round.length, some = T.round.some((s) => open(w, c, s)), lot = w.rnd();
  if (some && c.tasks > 1 && lot < 0.25) {
    if (lot < 0.1) { const q = stopFor(w); if (q && go(w, c, { at: q.x, on: q.on, does: 'wait', secs: [16, 40] })) { c.tasks = 0; return; } }
    else { const shops = (Object.values(w.realm.folk) as Trade[]).filter((o) => o.called !== T.called).flatMap((o) => o.round.filter((s) => s.does === 'sell' && open(w, c, s))); if (shops.length) { const s = pick(w, shops), at = typeof s.at === 'number' ? s.at : (s.at[0] + s.at[1]) / 2; if (go(w, c, { at: [at + 20, at + 34], on: s.on, does: 'buy', secs: [3, 7], takes: s.gives ?? 'bundle' }, { face: -1 })) { c.tasks = 0; return; } } }
  }
  for (let k = 1; k <= n; k++) { const i = (c.stop + k) % n, s = T.round[i]!; if (open(w, c, s) && go(w, c, s)) { c.stop = i; c.tasks++; return; } }
  if (!some && go(w, c, T.home ?? { at: c.x < w.cam + w.W / 2 ? w.cam - 80 : w.cam + w.W + 80, on: c.on, does: 'inside', secs: [4, 9] }, { home: true })) return;   // who has no home leaves the screen
  c.task = { s: { at: c.x, does: 'stand', secs: [2, 5] }, x: c.x, on: c.on, there: true, left: 2 + w.rnd() * 4 };
}
function step(w: any, c: any, dt: number, to: number, pace: number): boolean { // towards x on this level; true when it is there, or cannot get any nearer
  const d = to - c.x; if (Math.abs(d) < 3 && !c.path?.length) { c.vx = 0; c.moves = false; c.stall = 0; return true; }
  const was = c.x; c.vx += (Math.sign(d) * Math.min(pace, Math.abs(d) * 3 + 6) - c.vx) * Math.min(1, dt * 7); c.dir = d > 0 ? 1 : -1; tread(w, c, dt);
  c.stall = Math.abs(c.x - was) < 0.02 && !c.via ? (c.stall ?? 0) + dt : 0; return c.stall > 2;
}
export function stepFolk(w: any, c: any, dt: number) {
  c.ph += dt; c.bt -= dt; if (c.bt <= 0) c.bubble = ''; c.z = 0; c.as = undefined;
  if (!c.trade) { arrive(w, c); return; }
  if (c.rides) { if (c.rides.dead) c.rides = null; else { c.x = c.rides.x; c.y = c.rides.y; c.vx = c.rides.vx; c.mode = 'sit'; return; } }
  if (c.via) { const how = wayOf(c.via.l); along(w, c, dt); c.mode = how; return; }
  if (!levelOf(w, c.on)) { stand(w, c, near(w, c.S, c.x, 0)!, c.x); c.task = null; }
  const T: Trade = c.trade, g = w.gather, rains = wet(w) > 0.5; c.look = (c.look ?? (c.seed % 10) / 40) - dt;
  if (!c.gone && c.look < 0) { c.look = 0.25; notice(w, c, T); }
  if (g && w.t < g.until && !g.not?.includes(c.sp) && c.act?.k !== 'flee') { // called together
    if (c.called !== g) { c.called = g; c.act = null; c.spot = null; const x = g.x + ((c.seed % 100) / 100 - 0.5) * 260; if (send(w, c, g.on ?? c.on, x)) { c.gone = false; c.spot = x; } }
    if (c.gone) return;
    if (c.spot === null || step(w, c, dt, c.path?.[0]?.x ?? c.goal, c.pace * 1.5)) { c.dir = g.look; c.mode = 'look'; c.moves = false; } else if (!c.via) c.mode = 'run';
    return;
  }
  if (c.called) { c.called = null; c.task = null; }
  const a = c.act; if (a && !c.gone) {
    if (w.t > a.until) { c.act = null; if (c.task && !c.task.there && !send(w, c, c.task.on, c.task.x)) c.task = null; }
    else if (a.k === 'flee') { c.path = null; step(w, c, dt, c.x + Math.sign(c.x - a.x || c.dir) * 80, c.pace * 2.6); c.mode = c.moves ? 'run' : 'stand'; if (c.task) c.task.there = false; return; }
    else {
      c.vx = 0; c.moves = false; c.mode = a.k; if (a.with) { if (a.with.dead || a.with.act?.k !== a.k) { c.act = null; return; } c.dir = a.with.x > c.x ? 1 : -1; if (a.k === 'talk' && w.rnd() < dt * 0.1) cry(c, pick(w, ['…', '♪', '?', '!', '♥'])); } else if (a.x !== undefined) c.dir = a.x > c.x ? 1 : -1;
      return;
    }
  }
  if (rains && !c.fled) { c.fled = true; if (!c.task?.home && T.home && c.dress.hold !== 'umbrella' && !['hood', 'helmet'].includes(c.dress.head) && c.seed % 10 < 7) { c.load = null; if (go(w, c, T.home, { home: true })) saw(w, 'people take shelter'); } } else if (wet(w) < 0.3) c.fled = false;
  const k = c.task; if (!k) { next(w, c); return; }
  if (!k.there) { // on its way
    if (step(w, c, dt, c.path?.[0]?.x ?? k.x, c.pace * (rains ? 1.7 : c.load ? 0.85 : 1))) {
      if (c.stall > 2) { c.stall = 0; c.task = null; return; }
      k.there = true; if (k.s.gives && c.load === k.s.gives) { c.load = null; saw(w, `people bring ${k.s.gives}`); } if (k.home) { c.load = null; c.gone = IN.has(k.s.does); }
    } else if (!c.via) { c.mode = rains && c.dress.hold !== 'umbrella' ? 'run' : 'walk'; if (w.rnd() < dt * 0.025) act(w, c, 'stand', 1 + w.rnd() * 2.5); }
    return;
  }
  const does = k.s.does; k.left -= dt; c.vx = 0; c.moves = false; c.mode = does; c.as = k.s.as; // at the stop
  if (c.gone) { /* nobody sees what */ }
  else if (ROAM.has(wordOf(does)) && !ACT[does]?.startsWith('talk')) { step(w, c, dt, k.x + Math.sin(c.ph * 0.9 + c.seed) * 60, c.pace * 1.9); if (w.rnd() < dt * 0.1) cry(c, pick(w, ['!', '♪', '♥']), 1); }
  else if (does === 'sweep' || does === 'dance') { step(w, c, dt, k.x + Math.sin(c.ph * 0.35 + c.seed) * (does === 'sweep' ? 30 : 12), 11); if (does === 'dance') c.dir = Math.sin(c.ph * 0.8) > 0 ? 1 : -1; c.mode = does; }
  else if (k.face ?? k.s.face) c.dir = k.face ?? k.s.face; else if (w.rnd() < dt * 0.05 && does !== 'fish') c.dir = -c.dir;
  if (k.s.says && !c.gone && w.rnd() < dt * 0.04) cry(c, pick(w, k.s.says), 1.6);
  if (k.left > 0) return;
  if (k.home) { if (T.round.some((s) => open(w, c, s)) && wet(w) < 0.4) c.task = null; else k.left = 2 + w.rnd() * 4; return; }   // c.gone stays until it has somewhere to go
  if (k.s.takes) { c.load = k.s.takes; saw(w, does === 'buy' ? 'someone buys' : `people take ${k.s.takes}`); } else if (c.load && !T.round.some((s) => s.gives === c.load)) c.load = null;
  c.task = null;
}
function notice(w: any, c: any, T: Trade) { // danger first, then a big moment, then each other
  if (c.act?.k !== 'flee') {
    for (const s of w.scare) if (!s.hand && Math.hypot(s.x - c.x, s.y - c.y) < s.r) { act(w, c, 'flee', w.work > 0.2 || w.calm ? 1 : 2.4, { x: s.x }); cry(c, '!', 1); return; }
    if (T.fears) for (const o of w.list) if (T.fears.includes(o.sp) && !o.gone && Math.abs(o.x - c.x) < 120 && Math.abs(o.y - c.y) < 90 && !asleep(w, o.S)) { act(w, c, 'flee', 2.2, { x: o.x }); cry(c, '!'); saw(w, `people run from a ${o.sp}`); return; }
  }
  if (c.act) return;
  const px = w.ptr.x + w.cam; if (mayFollow(w) && w.ptr.v < 400 && w.ptr.idle < 5 && !(w.t < c.hello) && c.mode !== 'sleep' && Math.abs(px - c.x) < 70 && Math.abs(w.ptr.y - c.y + 16) < 70) { c.hello = w.t + 15 + w.rnd() * 25; act(w, c, 'wave', 1.8, { x: px }); if (w.rnd() < 0.3) cry(c, pick(w, ['♥', '!', '♪'])); saw(w, 'people greet the cursor'); return; }
  if (w.moment && c.marvels !== w.moment && seen(w, c.x)) { c.marvels = w.moment; if (w.rnd() < 0.7) { act(w, c, 'look', 4 + w.rnd() * 7, { x: w.moment.x }); if (w.rnd() < 0.3) cry(c, '!'); saw(w, 'people look up'); return; } }
  if (w.t < c.greet || c.task?.home || c.mode === 'sleep' || wet(w) > 0.5) return;
  for (const o of all(w)) if (o !== c && o.on === c.on && Math.abs(o.x - c.x) < 32 && !o.act && !o.via && w.t > o.greet && !(c.task?.there && o.task?.there)) {
    const lot = w.rnd(), both = (k: string, secs: number) => { act(w, c, k, secs, { with: o }); act(w, o, k, secs, { with: c }); }; c.greet = w.t + 9 + w.rnd() * 14; o.greet = w.t + 9 + w.rnd() * 14;
    if (lot < 0.16) { both('talk', 5 + w.rnd() * 9); saw(w, 'two talk'); } else if (lot < 0.45) { both('wave', 1.1); saw(w, 'two greet'); } else if (!c.row) c.row = 3;   // else it makes way: a step towards the eye
    return;
  }
}
