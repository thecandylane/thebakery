// What a chat may do with decks (bakery_slides): list those of its project, read, make and change them slide by slide, look at them as a picture, and bring one up beside itself (docs-open.ts).
// It gives a layout and words, never places: the biggest letters that fit are found here, and what runs over all the same is named in the answer. A deck the owner worked on is never written here: the change waits beside it until they accept or refuse it.
import { full, newId, thin, topOf } from '../client/board-core.ts';
import type { Part, Shape } from '../client/board-core.ts';
import { bySlide, cleanDeck, DECK, deckOf, empty, LAYOUTS, layoutOf, lookOf, LOOKS, overOn, places, relaid, sheetSvg, sizedFor, SLIDES, slideShape, slidesOf, STEPS, within } from '../client/deck-core.ts';
import type { Role } from '../client/deck-core.ts';
import { sizeOf } from './board-agent.ts';
import type { BoardWho } from './board-agent.ts';
import { pngOf } from './board-picture.ts';
import { shownPics } from './boards.ts';
import { SAID, stamp } from './docs-agent.ts';
import { titleOf } from './slides.ts';
import type { Decks } from './slides.ts';

const WAITS = 'It waits in Slides for the owner to accept or refuse. Tell them.', LONG = 1e5, SEND = 360_000, AT_ONCE = 24;
const LAYOUT: Record<string, string> = { title: 'title', points: 'points', columns: 'two', picture: 'picture', big: 'big', empty: 'empty' }, SHOWN = Object.fromEntries(Object.entries(LAYOUT).map(([a, b]) => [b, a]));
// Which place a field fills, layout by layout.
const FIELD: Record<string, Record<string, Role>> = { title: { title: 'title', text: 'sub' }, points: { title: 'title', points: 'points' }, two: { title: 'title', points: 'points', right: 'two', picture: 'pic' }, picture: { title: 'title', picture: 'pic', text: 'cap' }, big: { big: 'big', text: 'cap' }, empty: {} };
const KEYS = ['slide', 'layout', 'title', 'text', 'points', 'right', 'big', 'picture', 'notes', 'hidden', 'after'], FILLS = ['title', 'text', 'points', 'right', 'big', 'picture'];
type Got = ReadonlyMap<string, { id: string; w: number; h: number }>;
const inColumn = (s: Shape) => s.k === 'picture' && !s.role && s.x >= 640;   // a picture where the second column would be
const pointsIn = (v: unknown, what: string): string => { const l = typeof v === 'string' ? v.split('\n') : Array.isArray(v) && v.every((x) => typeof x === 'string') ? v as string[] : null; if (!l) throw new Error(`${what} is a list of texts`); return l.map((t) => { const m = /^(-{1,3}) +/.exec(t), s = t.replace(/\s*\n\s*/g, ' '); return m ? '\t'.repeat(m[1]!.length) + s.slice(m[0].length) : s; }).join('\n'); }, pointsOut = (t: string): string[] => t.split('\n').map((l) => { const n = /^\t*/.exec(l)![0].length; return n ? `${'-'.repeat(n)} ${l.slice(n)}` : l; });
const guess = (x: Record<string, unknown>, first: boolean): string => (x.big !== undefined ? 'big' : x.right !== undefined || (x.picture !== undefined && x.points !== undefined) ? 'two' : x.picture !== undefined ? 'picture' : x.points !== undefined ? 'points' : x.title !== undefined && (first || x.text !== undefined) ? 'title' : x.title !== undefined ? 'points' : 'empty');

// The deck with what the chat wants done in it, and the slides it touched.
export function draft(from: readonly Shape[], b: Record<string, unknown>, pics: Got = new Map()): { shapes: Shape[]; touched: Set<string> } {
  const all = new Map(from.map((s) => [s.id, s])), touched = new Set<string>(), list = (v: unknown, what: string): any[] => { if (v === undefined) return []; if (!Array.isArray(v)) throw new Error(`${what} is a list`); if (v.length > SLIDES) throw new Error(`${SLIDES} ${what} at the most`); return v; };
  if (b.look !== undefined) { if (typeof b.look !== 'string' || !Object.hasOwn(LOOKS, b.look)) throw new Error(`look is ${Object.keys(LOOKS).join(', ')}`); if (lookOf(from) !== b.look || !all.has(DECK)) for (const s of slidesOf(from)) touched.add(s.id); all.set(DECK, full({ id: DECK, k: 'deck', lay: b.look })); }
  const look = lookOf(all.values()), slide = (id: unknown): Shape => { const s = typeof id === 'string' ? all.get(id) : undefined; if (s?.k !== 'slide') throw new Error(`No slide is called ${String(id).slice(0, 80)}. read says what they are called`); return s; };
  for (const id of list(b.remove, 'remove')) { slide(id); for (const s of [...all.values()]) if (s.id === id || s.on === id) all.delete(s.id); }
  let row = slidesOf(all.values()).map((s) => s.id); const loose = new Set<string>(), tail = new Map<string, string>();
  for (const x of list(b.slides, 'slides')) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error(`Each of slides is {${KEYS.join(', ')}}`); for (const k of Object.keys(x)) if (!KEYS.includes(k)) throw new Error(`slides have no "${k}". They have ${KEYS.join(', ')}`); for (const k of ['title', 'text', 'big', 'picture', 'notes']) if (x[k] !== undefined && typeof x[k] !== 'string') throw new Error(`${k} is a text`); if (x.hidden !== undefined && typeof x.hidden !== 'boolean') throw new Error('hidden is true or false');
    if (x.layout !== undefined && (typeof x.layout !== 'string' || !Object.hasOwn(LAYOUT, x.layout))) throw new Error(`layout is ${Object.keys(LAYOUT).join(', ')}`); const was = x.slide === undefined ? undefined : slide(x.slide), lay = x.layout !== undefined ? LAYOUT[x.layout]! : was ? layoutOf(was) : guess(x, !row.length), fields = FIELD[lay]!; let s = was;
    for (const k of FILLS) if (x[k] !== undefined && !fields[k]) throw new Error(`${was ? `${was.id}: ` : ''}layout ${SHOWN[lay]} has ${Object.keys(fields).join(', ') || 'no places'}, no ${k}`);
    if (!s) { s = slideShape(lay, 0); all.set(s.id, s); for (const p of places(lay, s.id)) all.set(p.id, p); row.push(s.id); loose.add(s.id); } else if (lay !== layoutOf(s)) { for (const [id, p] of relaid(s, on(s.id), lay)) if (p === null) all.delete(id); else all.set(id, all.has(id) ? { ...all.get(id)!, ...p } : full(p as Shape)); s = all.get(s.id)!; }
    touched.add(s.id); s = { ...s, ...(x.notes !== undefined ? { text: x.notes } : {}), ...(x.hidden !== undefined ? { hide: x.hidden } : {}) }; all.set(s.id, s);
    const place = (role: Role): Shape => on(s!.id).find((q) => q.role === role) ?? { ...places(lay, s!.id).find((p) => p.role === role)!, z: topOf(on(s!.id)) };
    for (const k of ['title', 'text', 'big', 'points', 'right']) if (x[k] !== undefined) { const p = place(fields[k]!), size = p.size, own = !(STEPS[p.role] ?? []).includes(size) && LAYOUTS[lay]!.places.find((q) => q.role === p.role)?.size !== size; if (k === 'right') for (const q of on(s.id).filter(inColumn)) all.delete(q.id); all.set(p.id, sizedFor({ ...p, text: k === 'points' || k === 'right' ? pointsIn(x[k], k) : x[k] }, s, look, own ? size : Infinity)); }
    if (x.picture !== undefined) {
      const pic = pics.get(x.picture); if (x.picture && !pic) throw new Error('picture is a file of your space');
      if (lay === 'two') { for (const q of on(s.id).filter((v) => inColumn(v) || v.role === 'two')) all.delete(q.id); const p = places(lay, s.id).find((q) => q.role === 'two')!; if (pic) all.set(p.id, full({ id: p.id, k: 'picture', on: s.id, z: topOf(on(s.id)), color: '', pic: pic.id, ...within(p, pic.w / pic.h) })); else all.set(p.id, p); }
      else { const p = place('pic'), at = LAYOUTS.picture!.places.find((q) => q.role === 'pic')!; all.set(p.id, { ...p, x: at.x, y: at.y, w: at.w, h: at.h, pic: '', ...(pic ? { pic: pic.id, ...within(at, pic.w / pic.h) } : {}) }); }
    }
    if (x.after !== undefined) { const id = s.id; if (x.after !== 'start') { slide(x.after); if (x.after === id) throw new Error('after is another slide'); } row = row.filter((r) => r !== id); const to = tail.get(x.after) ?? x.after, at = row.indexOf(to); row.splice(at + 1, 0, id); tail.set(x.after, id); loose.add(id); }
  }
  if (b.order !== undefined) { const l = list(b.order, 'order'); for (const id of l) slide(id); const miss = row.filter((id) => !l.includes(id)); if (miss.length || new Set(l).size !== l.length) throw new Error(`order names every slide once${miss.length ? `. Missing: ${miss.slice(0, 20).join(', ')}` : ''}`); row = l; for (const id of l) loose.add(id); }
  // the others keep their number, so that what the owner does meanwhile meets as little as can be
  for (let i = 0; i < row.length; i++) { if (!loose.has(row[i]!)) continue; let n = i; while (n < row.length && loose.has(row[n]!)) n++; const low = i ? all.get(row[i - 1]!)!.z : n < row.length ? all.get(row[n]!)!.z - (n - i) - 1 : 0, high = n < row.length ? all.get(row[n]!)!.z : low + (n - i) + 1; for (let j = i; j < n; j++) all.set(row[j]!, { ...all.get(row[j]!)!, z: low + (high - low) * (j - i + 1) / (n - i + 1) }); i = n; }
  if (row.length > SLIDES) throw new Error(`A deck has ${SLIDES} slides at the most`); if (!row.length) throw new Error('A deck has a slide'); return { shapes: deckOf([{ board: cleanDeck([...all.values()].map(thin)) }]), touched };
  function on(id: string): Shape[] { return [...all.values()].filter((q) => q.on === id).sort((a, z) => a.z - z.z); }
}
const NAME: Record<string, string> = { title: 'title', sub: 'text', points: 'points', two: 'right', cap: 'text', big: 'big', pic: 'picture' };
export function lines(shapes: readonly Shape[], only?: ReadonlySet<string>): string {
  const by = bySlide(shapes), out: string[] = []; for (const [i, s] of slidesOf(shapes).entries()) {
    if (only && !only.has(s.id)) continue; const l = by.get(s.id) ?? [], said: string[] = [`${i + 1}. ${s.id}: ${SHOWN[layoutOf(s)]}${s.hide ? ', hidden' : ''}`];
    for (const q of l) if (q.role && !empty(q)) { if (q.k === 'picture') said.push('   picture'); else if (q.list) said.push(`   ${NAME[q.role]}:`, ...pointsOut(q.text).map((t) => `     ${t}`)); else said.push(`   ${NAME[q.role]}: ${q.text.replaceAll('\n', ' / ')}`); }
    const more = l.filter((q) => !q.role); if (more.length) { const words = more.filter((q) => q.text.trim()).map((q) => q.text.replace(/\s+/g, ' ').trim()), pics = more.filter((q) => q.k === 'picture').length; said.push(`   also on it: ${more.length} ${more.length === 1 ? 'shape' : 'shapes'}${pics ? `, ${pics} of them ${pics === 1 ? 'a picture' : 'pictures'}` : ''}${words.length ? `, with the words ${words.map((w) => JSON.stringify(w)).join(', ')}` : ''}`); }
    if (s.text.trim()) said.push(`   notes: ${s.text.trim().replaceAll('\n', '\n     ')}`); out.push(said.join('\n'));
  } return out.join('\n') || 'Empty';
}
// What does not fit, slide by slide.
export function over(shapes: readonly Shape[], only?: ReadonlySet<string>): string {
  const by = bySlide(shapes), look = lookOf(shapes), l = slidesOf(shapes).flatMap((s, i) => { if (only && !only.has(s.id)) return []; const o = overOn(s, by.get(s.id) ?? [], look); return o.length ? [`slide ${i + 1} (${s.id}): ${o.map((q) => NAME[q.role] ?? (q.text ? JSON.stringify(q.text.slice(0, 40)) : 'a shape')).join(', ')}`] : []; }); return l.length ? `\nDoes not fit: ${l.join('; ')}. Use fewer words or more slides.` : '';
}
export async function slidesDo(papers: Decks, b: Record<string, unknown>, who: BoardWho): Promise<string> {
  await papers.ready; const own = papers.list().filter((d) => who.project === undefined || d.project === who.project), str = (v: unknown, most: number): string => { const s = typeof v === 'string' ? v : ''; if (s.length > most) throw new Error('That is too long'); return s; };
  if (b.do === 'list') return own.slice(0, 200).map((d) => `${d.id} | ${d.title} | ${stamp(d.changed)} | ${d.words} ${d.words === 1 ? 'slide' : 'slides'}${d.asks ? ' | a change waits' : ''}`).join('\n') || 'No decks in this project';
  const fileOf = (path: unknown) => { if (!who.file) throw new Error('Files are given in the Slides window'); return who.file(str(path, 4000)); };
  const given = async (): Promise<Got> => { const out = new Map<string, { id: string; w: number; h: number }>(); for (const s of Array.isArray(b.slides) ? b.slides : []) if (typeof s?.picture === 'string' && s.picture && !out.has(s.picture)) { if (out.size >= 40) throw new Error('40 pictures at once at the most'); const { data } = await fileOf(s.picture), size = sizeOf(data); if (!size) throw new Error('Only PNG, JPEG, GIF and WebP pictures'); out.set(s.picture, { id: await papers.keepPicture(data), ...size }); } return out; };
  const some = ['slides', 'remove'].some((k) => Array.isArray(b[k]) && (b[k] as unknown[]).length) || b.order !== undefined || b.look !== undefined;
  if (b.do === 'make') {
    if (own.length >= 500) throw new Error('This project has 500 decks'); const title = str(b.title, 200), project = who.project ?? str(b.project, 200);
    if (b.file !== undefined) { if (some) throw new Error('Give a file or slides, not both'); const f = await fileOf(b.file), d = await papers.take(f.name, f.data, who.by, project); if (title && title !== titleOf(f.name)) await papers.agentChange(d.id, who, (p) => p, title, ''); const shapes = deckOf((await papers.one(d.id)).delta); return `${d.id}\nMade: ${title || d.title}${d.left.length ? `\nLeft out: ${d.left.join(', ')}` : ''}${over(shapes)}`; }
    if (!Array.isArray(b.slides) || !b.slides.length) throw new Error('Give slides, or a file'); const { shapes } = draft([], b, await given()), d = await papers.make({ title, project, delta: [{ board: shapes.map(thin) }] }, who.by); return `${d.id}\nMade: ${d.title}\n${lines(shapes).slice(0, LONG)}${over(shapes)}`;
  }
  const row = own.find((d) => d.id === b.id); if (!row) throw new Error('No such deck in this project');
  if (b.do === 'open' && who.open) return SAID[await who.open(row.id)].replace('the document', 'the deck');
  const now = await papers.one(row.id), mine = now.asks?.find((x) => x.chat === who.chat), shapes = deckOf(mine ? papers.proposed(now, mine) : now.delta), waits = mine ? '\nThis is the deck with your change, which waits for the owner.' : '';
  if (b.do === 'read') { const t = lines(shapes); return `Title: ${now.title}\nChanged: ${stamp(now.changed)}\nLook: ${lookOf(shapes)}${waits}${t.length > LONG ? `\nOnly the first ${LONG} of ${t.length} letters` : ''}\n\n${t.slice(0, LONG)}${over(shapes)}`; }
  if (b.do === 'picture') {
    const by = bySlide(shapes), slides = slidesOf(shapes).map((slide, i) => ({ slide, on: by.get(slide.id) ?? [], n: i + 1 })), find = (id: unknown): number => { const i = slides.findIndex((s) => s.slide.id === id); if (i < 0) throw new Error(`No slide is called ${String(id).slice(0, 80)}. read says what they are called`); return i; };
    const l = b.slide !== undefined ? [slides[find(b.slide)]!] : slides.slice(b.after !== undefined ? find(b.after) + 1 : 0).slice(0, AT_ONCE); if (!l.length) throw new Error('No slide comes after it'); const pics = await shownPics(l.flatMap((s) => s.on), { get: papers.picture }, 800), { svg, w } = sheetSvg(l, lookOf(shapes), (id) => pics.get(id)?.url ?? ''), last = l.at(-1)!, rest = b.slide === undefined && last.n < slides.length ? `\nSlides ${l[0]!.n} to ${last.n} of ${slides.length}. The next ones: after ${last.slide.id}` : '';
    for (let wide = Math.min(w, l.length < 2 ? 1200 : 1600); wide > 60; wide *= 0.8) { const png = await pngOf(svg, wide); if (png.length <= SEND) return `data:image/png;base64,${png.toString('base64')}\nTitle: ${now.title}${waits}${rest}${over(shapes, new Set(l.map((s) => s.slide.id)))}`; } throw new Error('No picture could be made of it');
  }
  if (b.do !== 'change') throw new Error('do is list, read, make, change, picture or open'); const title = str(b.title, 200).trim(); if (!some && !title) throw new Error('Give slides, order, remove, look or title'); const pics = await given();
  let after: Shape[] = [], touched = new Set<string>(); const did = await papers.agentChange(row.id, who, (from) => { const was = deckOf(from); if (some) ({ shapes: after, touched } = draft(was, b, pics)); else after = was; return [{ board: after.map(thin) } as Part]; }, title, str(b.note, 300));
  return did === 'same' ? 'Nothing is different' : `${did === 'waits' ? WAITS : 'Changed'}${touched.size ? `\n${lines(after, touched).slice(0, LONG)}${over(after, touched)}` : ''}`;
}
