// What a chat may do with boards (bakery_board): list those of its project, read, make and change them, look at one as a picture, and bring one up beside itself (docs-open.ts).
// It names shapes and what they are joined to; where they go is worked out here when it does not say (client/board-lay.ts). A board the owner worked on is never written here: the change waits beside it until they accept or refuse it.
import { around, between, boxOf, cleanBoard, cleanShape, dropped, finder, full, grown, ID, INK, joinable, laidOut, linkOf, MOST, NOTE, num, PATHY, patched, shapesOf, sorted, thin, topOf, widthOf, wrap } from '../client/board-core.ts';
import type { Box, Kind, Part, Pt, Shape } from '../client/board-core.ts';
import { free, lay } from '../client/board-lay.ts';
import type { Way } from '../client/board-lay.ts';
import { pngOf } from './board-picture.ts';
import { drawn, shownPics, titleOf } from './boards.ts';
import type { Boards } from './boards.ts';
import { SAID, stamp } from './docs-agent.ts';
import type { Who } from './docs-agent.ts';
import { pictureKind } from './picture-kind.ts';

export type BoardWho = Who & { file?(path: string): Promise<{ name: string; data: Buffer }> };   // file: a file of the chat's own space, by the name it gave; none for the Baker, who has no space
const WAITS = 'It waits in Whiteboard for the owner to accept or refuse. Tell them.', LONG = 1e5, WIDE = 1600, SEND = 360_000;
const KIND: Record<string, Kind> = { box: 'box', rounded: 'round', diamond: 'diamond', ellipse: 'ellipse', note: 'note', text: 'text', picture: 'picture' }, SHOWN = Object.fromEntries(Object.entries(KIND).map(([a, b]) => [b, a])) as Partial<Record<Kind, string>>;
export const COLOR: Record<string, string> = { black: INK, grey: '#5f6368', red: '#c5221f', orange: '#e37400', brown: '#b06000', green: '#188038', teal: '#007b83', blue: '#1967d2', purple: '#8430ce', pink: '#c2185b', none: '' }, FILL: Record<string, string> = { yellow: '#fff475', orange: '#fde293', red: '#fad2cf', pink: '#fbcfe8', purple: '#d7aefb', blue: '#aecbfa', teal: '#a7f0f0', green: '#ceead6', grey: '#e6e6e6', white: '#ffffff', none: '' };
const SIZE: Record<string, number> = { small: 16, medium: 20, large: 28, huge: 36 }, LINE: Record<string, number> = { thin: 1, medium: 2, thick: 4 }, DASH: Record<string, Shape['dash']> = { solid: '', dashed: 'dash', dotted: 'dot' }, ENDS: Record<string, Shape['ends']> = { end: 'end', start: 'start', both: 'both', none: '' };
const named = (m: Record<string, unknown>, v: string): string | undefined => Object.keys(m).find((k) => m[k] === v);

function pick<T>(m: Record<string, T>, v: unknown, what: string): T { if (typeof v === 'string' && Object.hasOwn(m, v)) return m[v]!; throw new Error(`${what} is ${Object.keys(m).join(', ')}`); }
const color = (m: Record<string, string>, v: unknown, what: string): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : pick(m, v, `${what} is a colour as #1967d2, or its name: it`));
const KEYS = ['name', 'kind', 'text', 'x', 'y', 'w', 'h', 'fill', 'color', 'size', 'line', 'dash', 'link', 'file'], ARROW = ['name', 'from', 'to', 'text', 'color', 'line', 'dash', 'ends', 'corner', 'size'];
const known = (x: Record<string, unknown>, keys: string[], what: string) => { if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error(`Each of ${what} is {${keys.join(', ')}}`); for (const k of Object.keys(x)) if (!keys.includes(k)) throw new Error(`${what} have no "${k}". They have ${keys.join(', ')}`); };
const nameOf = (v: unknown): string => { if (typeof v !== 'string' || !ID.test(v)) throw new Error('A name is letters, digits, - and _, and begins with a letter or a digit'); return v; };
// How big a shape is for its words when nobody said.
export function sized(s: Shape): Shape {
  if (s.k === 'text') return grown(s); if (s.k === 'note') return grown({ ...s, w: s.w || 160, h: s.h || 160 }); const share = s.k === 'diamond' ? 0.5 : s.k === 'ellipse' ? 0.71 : 1;
  const longest = Math.max(0, ...s.text.split(/\s+/).map((w) => widthOf(w, s.size))), room = Math.max(longest, Math.min(widthOf(s.text.replaceAll('\n', ' '), s.size), s.size * (s.text.length > 80 ? 16 : 10))), w = s.w || Math.max(120, Math.ceil(((s.text ? Math.max(...wrap(s.text, room, s.size).map((l) => widthOf(l, s.size))) : 0) + 36) / share)); return grown({ ...s, w, h: s.h || (s.k === 'diamond' ? 90 : 60) });
}
// The board with what the chat wants done in it. Shapes without a place are laid out among themselves and put beside what they are joined to; tidy lays out all that arrows join.
export function draft(from: readonly Shape[], b: Record<string, unknown>, pics: ReadonlyMap<string, { id: string; w: number; h: number }> = new Map()): Shape[] {
  const list = (v: unknown, what: string): any[] => { if (v === undefined) return []; if (!Array.isArray(v)) throw new Error(`${what} is a list`); if (v.length > 500) throw new Error(`500 ${what} at once at the most`); return v; };
  let all = new Map(from.map((s) => [s.id, s])); const way = b.way === undefined ? null : pick<Way>({ down: 'down', right: 'right' }, b.way, 'way'), loose = new Set<string>(), fresh = new Set<string>(), laidArrows = new Set<string>(), wants = list(b.shapes, 'shapes'), joins = list(b.arrows, 'arrows'), remove = list(b.remove, 'remove');
  if (remove.length) { for (const n of remove) if (!all.has(n)) throw new Error(`Nothing is called ${String(n).slice(0, 80)}`); for (const [id, p] of dropped(from, new Set(remove))) if (p === null || !joins.some((a) => a?.name === id)) all.delete(id); else all.set(id, patched(all.get(id)!, p)); }   // an arrow goes with the shape it held on to, but for one that gets another in the same call
  let z = topOf(all.values());
  for (const x of wants) {
    known(x, KEYS, 'shapes'); const id = nameOf(x.name), was = all.get(id); if (was && PATHY.has(was.k)) throw new Error(`${id} is ${was.k === 'arrow' ? 'an arrow' : 'a line'}. Change it in arrows, or take it away with remove`); if (!was && x.kind === undefined && x.text === undefined) throw new Error(`${id}: a new shape has a kind or a text`);
    if ((x.x === undefined) !== (x.y === undefined)) throw new Error(`${id}: give x and y, or neither`); for (const k of ['x', 'y', 'w', 'h']) if (x[k] !== undefined && (typeof x[k] !== 'number' || !Number.isFinite(x[k]))) throw new Error(`${id}: ${k} is a number`);
    if (x.link !== undefined && x.link !== '' && !linkOf(x.link)) throw new Error(`${id}: a link is https:// or http://`); if (typeof x.text === 'string' && x.text.length > 10000) throw new Error(`${id}: 10,000 letters at the most`);
    const k = x.kind === undefined ? was?.k ?? 'box' : pick(KIND, x.kind, 'kind'), pic = typeof x.file === 'string' ? pics.get(x.file) : undefined; if (k === 'picture' && !was?.pic && !pic) throw new Error(`${id}: a picture has a file`); if (k !== 'picture' && x.file !== undefined) throw new Error(`${id}: only a picture has a file`);
    const base = was ? { ...was, k, ...(k !== was.k && k === 'note' && !was.fill ? { fill: NOTE, color: '' } : {}) } : full({ id, k, z: z++, ...(k === 'note' ? { fill: NOTE, color: '' } : {}), ...(k === 'picture' ? { color: '' } : {}) }), fit = pic ? Math.min(1, 400 / pic.w, 400 / pic.h) : 1;
    let s: Shape = { ...base, ...(typeof x.text === 'string' ? { text: x.text } : {}), ...(x.x !== undefined ? { x: num(x.x), y: num(x.y) } : {}), ...(pic ? { pic: pic.id, w: Math.round(pic.w * fit), h: Math.round(pic.h * fit) } : {}), ...(x.w !== undefined ? { w: num(x.w, 0, 10), ...(k === 'text' ? { wide: true } : {}) } : {}), ...(x.h !== undefined ? { h: num(x.h, 0, 10) } : {}), ...(x.fill !== undefined ? { fill: color(FILL, x.fill, 'fill') } : {}), ...(x.color !== undefined ? { color: color(COLOR, x.color, 'color') } : {}), ...(x.size !== undefined ? { size: pick(SIZE, x.size, 'size') } : {}), ...(x.line !== undefined ? { line: pick(LINE, x.line, 'line') } : {}), ...(x.dash !== undefined ? { dash: pick(DASH, x.dash, 'dash') } : {}), ...(x.link !== undefined ? { link: linkOf(x.link) } : {}) };
    s = k === 'picture' ? s : was ? grown(s) : sized(s); all.set(id, s); if (!was) { fresh.add(id); if (x.x === undefined) loose.add(id); }
  }
  for (const x of joins) {
    known(x, ARROW, 'arrows'); const id = nameOf(x.name ?? (typeof x.from === 'string' && typeof x.to === 'string' ? `${x.from}-${x.to}`.slice(0, 80) : '')), was = all.get(id); if (was && was.k !== 'arrow') throw new Error(`${id} is no arrow. Give the arrow another name`); if (!was && (x.from === undefined || x.to === undefined)) throw new Error(`${id}: a new arrow has from and to`);
    for (const e of [x.from, x.to]) if (e !== undefined && !joinable(all.get(e))) throw new Error(`Nothing an arrow could join is called ${String(e).slice(0, 80)}`); const f = x.from ?? was?.from?.id, t = x.to ?? was?.to?.id; if (f && f === t) throw new Error('An arrow joins two shapes'); if (x.corner !== undefined && typeof x.corner !== 'boolean') throw new Error('corner is true or false');
    all.set(id, { ...(was ?? full({ id, k: 'arrow', z: z++, ends: 'end', size: 16, pts: [[0, 0], [1, 1]] })), ...(x.from !== undefined ? { from: { id: x.from } } : {}), ...(x.to !== undefined ? { to: { id: x.to } } : {}), ...(typeof x.text === 'string' ? { text: x.text } : {}), ...(x.color !== undefined ? { color: color(COLOR, x.color, 'color') } : {}), ...(x.size !== undefined ? { size: pick(SIZE, x.size, 'size') } : {}), ...(x.line !== undefined ? { line: pick(LINE, x.line, 'line') } : {}), ...(x.dash !== undefined ? { dash: pick(DASH, x.dash, 'dash') } : {}), ...(x.ends !== undefined ? { ends: pick(ENDS, x.ends, 'ends') } : {}), ...(x.corner !== undefined ? { bend: x.corner ? 'corner' as const : '' as const } : {}) });
    if (!was || x.from !== undefined || x.to !== undefined || x.corner !== undefined) laidArrows.add(id);
  }
  if (all.size > MOST) throw new Error(`A board has ${MOST.toLocaleString('en-US')} shapes at the most`);
  const arrows = () => [...all.values()].filter((s) => s.k === 'arrow' && s.from && s.to && joinable(all.get(s.from.id)) && joinable(all.get(s.to.id))), tidy = b.tidy === true, move = tidy ? new Set([...loose, ...arrows().flatMap((a) => [a.from!.id, a.to!.id])]) : loose, dir = way ?? 'down', find = (id: string) => all.get(id);
  if (move.size) {
    const nodes = [...all.values()].filter((s) => move.has(s.id)), inner = arrows().filter((a) => move.has(a.from!.id) && move.has(a.to!.id)), l = lay(nodes.map(({ id, w, h }) => ({ id, w, h })), inner.map((a) => { const t = a.text ? wrap(a.text, 200, a.size) : []; return { id: a.id, from: a.from!.id, to: a.to!.id, ...(t.length ? { label: dir === 'down' ? t.length * a.size * 1.25 : Math.max(...t.map((q) => widthOf(q, a.size))) } : {}) }; }), dir);
    const stay = [...all.values()].filter((s) => !move.has(s.id) && !(s.k === 'arrow' && (s.from || s.to))), there = stay.map((s) => boxOf(s, find)), before = tidy ? around(from.filter((s) => move.has(s.id)), finder(from)) : null;
    const side = [...all.values()].flatMap((s) => (s.k === 'arrow' && s.from && s.to ? (move.has(s.from.id) && !move.has(s.to.id) ? [s.to.id] : move.has(s.to.id) && !move.has(s.from.id) ? [s.from.id] : []) : [])).map(find).find(Boolean), near: Box | null = side ? boxOf(side, find) : around(stay, find), fits = (x: number, y: number) => there.every((t) => x + l.w <= t.x || t.x + t.w <= x || y + l.h <= t.y || t.y + t.h <= y);
    const [dx, dy]: Pt = before && fits(before.x, before.y) ? [before.x, before.y] : near ? free(l.w, l.h, near, there, dir) : [0, 0]; for (const n of nodes) { const at = l.at.get(n.id)!; all.set(n.id, { ...n, x: num(at[0] + dx), y: num(at[1] + dy) }); }
    for (const a of inner) { const m = l.mids.get(a.id) ?? [], sides = l.sides.get(a.id); all.set(a.id, { ...a, from: { id: a.from!.id, ...(sides ? { at: sides[0] } : {}) }, to: { id: a.to!.id, ...(sides ? { at: sides[1] } : {}) }, ...laidOut([[0, 0], ...(a.bend === 'corner' ? [] : m.map(([x, y]): Pt => [x + dx, y + dy])), [1, 1]].map((p) => p as Pt)) }); laidArrows.delete(a.id); }
    for (const a of inner) ends(a.id);
  }
  // Where an arrow is when nobody asks its shapes: from middle to middle.
  function ends(id: string, plain = false): void { const a = all.get(id)!, c = (e: string): Pt => { const s = all.get(e)!; return [s.x + s.w / 2, s.y + s.h / 2]; }, p = a.pts.map(([x, y]): Pt => [a.x + x, a.y + y]), m = plain ? [] : p.slice(1, -1); all.set(id, { ...a, ...laidOut([a.from ? c(a.from.id) : p[0]!, ...m, a.to ? c(a.to.id) : p.at(-1)!]) }); }
  for (const id of laidArrows) ends(id, true);
  return sorted([...all.values()].map((s) => cleanShape(thin(s))!));
}
const lines = (shapes: readonly Shape[]): string => {
  const at = (s: Shape) => { const b = boxOf(s, finder(shapes)); return `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}x${Math.round(b.h)}`; }, said = (t: string) => (t ? ` ${JSON.stringify(t)}` : ''), more = (s: Shape) => [s.fill && !(s.k === 'note' && s.fill === NOTE) ? `fill ${named(FILL, s.fill) ?? s.fill}` : '', s.color !== INK && s.color ? `color ${named(COLOR, s.color) ?? s.color}` : '', s.group ? `group ${s.group}` : '', s.link ? `link ${s.link}` : ''].filter(Boolean).map((t) => `, ${t}`).join('');
  const own = shapes.filter((s) => !PATHY.has(s.k)).map((s) => `${s.id}: ${SHOWN[s.k]}${said(s.text)} at ${at(s)}${more(s)}`), joins = shapes.filter((s) => s.k === 'arrow').map((s) => `${s.id}: arrow ${s.from?.id ?? 'from nothing'} ${s.ends === 'both' ? '<->' : s.ends === 'start' ? '<-' : s.ends === 'end' ? '->' : '--'} ${s.to?.id ?? 'to nothing'}${said(s.text)}${s.from && s.to ? '' : ` at ${at(s)}`}${more(s)}`), rest = shapes.filter((s) => s.k === 'line' || s.k === 'pen').map((s) => `${s.id}: ${s.k === 'pen' ? 'drawn by hand' : 'line'}${said(s.text)} at ${at(s)}${more(s)}`);
  return [...own, ...joins, ...rest].join('\n') || 'Empty';
};
export async function boardDo(papers: Boards, b: Record<string, unknown>, who: BoardWho): Promise<string> {
  await papers.ready; const own = papers.list().filter((d) => who.project === undefined || d.project === who.project), str = (v: unknown, most: number): string => { const s = typeof v === 'string' ? v : ''; if (s.length > most) throw new Error('That is too long'); return s; };
  if (b.do === 'list') return own.slice(0, 200).map((d) => `${d.id} | ${d.title} | ${stamp(d.changed)} | ${d.words} ${d.words === 1 ? 'shape' : 'shapes'}${d.asks ? ' | a change waits' : ''}`).join('\n') || 'No boards in this project';
  const fileOf = (path: unknown) => { if (!who.file) throw new Error('Files are given in the Whiteboard window'); return who.file(str(path, 4000)); };
  const given = async (): Promise<Map<string, { id: string; w: number; h: number }>> => { const out = new Map<string, { id: string; w: number; h: number }>(); for (const s of Array.isArray(b.shapes) ? b.shapes : []) if (typeof s?.file === 'string' && !out.has(s.file)) { if (out.size >= 20) throw new Error('20 pictures at once at the most'); const { data } = await fileOf(s.file), size = sizeOf(data); if (!size) throw new Error('Only PNG, JPEG, GIF and WebP pictures'); out.set(s.file, { id: await papers.keepPicture(data), ...size }); } return out; };
  const some = ['shapes', 'arrows', 'remove'].some((k) => Array.isArray(b[k]) && (b[k] as unknown[]).length) || b.tidy === true;
  if (b.do === 'make') {
    if (own.length >= 500) throw new Error('This project has 500 boards'); const title = str(b.title, 200), project = who.project ?? str(b.project, 200);
    if (b.file !== undefined) { if (some) throw new Error('Give a file or shapes, not both'); const f = await fileOf(b.file), d = await papers.take(f.name, f.data, who.by, project); if (title && title !== titleOf(f.name)) await papers.agentChange(d.id, who, (p) => p, title, ''); return `${d.id}\nMade: ${title || d.title}${d.left.length ? `\nLeft out: ${d.left.join(', ')}` : ''}`; }
    const shapes = draft([], b, await given()), d = await papers.make({ title, project, delta: [{ board: shapes.map(thin) }] }, who.by); return `${d.id}\nMade: ${d.title}\n${lines(shapes).slice(0, LONG)}`;
  }
  const row = own.find((d) => d.id === b.id); if (!row) throw new Error('No such board in this project');
  if (b.do === 'open' && who.open) return SAID[await who.open(row.id)].replace('the document', 'the board');
  const now = await papers.one(row.id), mine = now.asks?.find((x) => x.chat === who.chat), shapes = shapesOf(mine ? papers.proposed(now, mine) : now.delta), waits = mine ? '\nThis is the board with your change, which waits for the owner.' : '';
  if (b.do === 'read') { const t = lines(shapes); return `Title: ${now.title}\nChanged: ${stamp(now.changed)}${waits}${t.length > LONG ? `\nOnly the first ${LONG} of ${t.length} letters` : ''}\n\n${t.slice(0, LONG)}`; }
  if (b.do === 'picture') {
    if (!shapes.length) throw new Error('This board is empty'); const { svg, box } = drawn(shapes, await shownPics(shapes, { get: papers.picture }, 800)), most = Math.min(2, WIDE / box.w, WIDE / box.h);
    for (let by = most; by > most / 40; by *= 0.7) { const png = await pngOf(svg, box.w * by); if (png.length <= SEND) return `data:image/png;base64,${png.toString('base64')}\nTitle: ${now.title}${waits}`; } throw new Error('No picture could be made of it');
  }
  if (b.do !== 'change') throw new Error('do is list, read, make, change, picture or open'); const title = str(b.title, 200).trim(); if (!some && !title) throw new Error('Give shapes, arrows, remove, tidy or title'); const pics = await given();
  let after: Shape[] = []; const did = await papers.agentChange(row.id, who, (from) => { const was = shapesOf(from); after = some ? draft(was, b, pics) : was; return [{ board: cleanBoard(after.map(thin)) } as Part]; }, title, str(b.note, 300));
  const seen = finder(shapes), changed = after.filter((s) => { const w = seen(s.id); return !w || w.k !== s.k || between(w, s); }); return did === 'same' ? 'Nothing is different' : `${did === 'waits' ? WAITS : 'Changed'}${changed.length ? `\n${lines(changed).slice(0, LONG)}` : ''}`;
}
// How big a picture is, from its first bytes.
export function sizeOf(b: Buffer): { w: number; h: number } | null {
  const k = pictureKind(b), ok = (w: number, h: number) => (w > 0 && h > 0 ? { w, h } : null);
  try {
    if (k === 'image/png') return ok(b.readUInt32BE(16), b.readUInt32BE(20)); if (k === 'image/gif') return ok(b.readUInt16LE(6), b.readUInt16LE(8));
    if (k === 'image/webp') { const t = b.toString('latin1', 12, 16); return t === 'VP8X' ? ok(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1) : t === 'VP8L' ? ok((b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1) : ok(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff); }
    if (k === 'image/jpeg') for (let i = 2; i < b.length;) { if (b[i] !== 0xff) return null; const m = b[i + 1]!; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return ok(b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)); i += m === 0xff ? 1 : 2 + b.readUInt16BE(i + 2); }
  } catch { /* it ends too soon */ } return null;
}
