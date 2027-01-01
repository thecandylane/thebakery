// The decks of Slides: DATA/slides. How they are kept, their versions and what waits for the owner is papers.ts; what a deck is made of is client/deck-core.ts; what a chat may do is slides-agent.ts.
//   GET  /live/slides  as of every paper; ?id&as=pdf or pptx the deck as a file; ?id&view&at=<number> one slide as a picture with its notes, for the phone
//   POST /live/slides  as of every paper; {op: out, chat, out} a card of a chat
import { basename } from 'node:path';
import { bySlide, BLANK, clean, deckOf, isBlank, lookOf, nameOf, slidesOf, slideSvg, textOf } from '../client/deck-core.ts';
import { Boards as Changes } from '../client/board-core.ts';
import type { Part } from '../client/board-core.ts';
import { shownPics } from './boards.ts';
import type { Hooks } from './boards.ts';
import { things } from './papers-agent.ts';
import { papersIn } from './papers.ts';
import type { Kind, Papers } from './papers.ts';
import { slidesDo } from './slides-agent.ts';
import { pdfOf, pptxOf } from './slides-files.ts';
import { readSlides } from './slides-read.ts';

export type Decks = Papers<Part, Record<string, never>>;
export const FILE = /\.pptx$/i, titleOf = (name: string): string => basename(name).replace(FILE, '').slice(0, 200) || 'Untitled';
const count = (p: Part[]) => deckOf(p).filter((s) => s.k === 'slide').length;

export function slidesIn(data: string, hooks: Hooks, now?: () => number) {
  const kind: Kind<Part, Record<string, never>> = {
    name: 'slides', one: 'deck', blank: clean(BLANK), clean, look: () => ({}), same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    text: textOf, count, size: (p) => deckOf(p).length * 40, empty: isBlank, pics: (p) => [...new Set(deckOf(p).map((s) => s.pic).filter(Boolean))],
    Delta: () => Changes as never, ...things('slide', (p: Part[]) => { const all = deckOf(p), on = bySlide(all); return slidesOf(all).map((s) => ({ id: s.id, name: nameOf(on.get(s.id) ?? []) })); }),
    most: { body: 2e7, asks: 2e7, steps: 2e5 }, types: { pdf: 'application/pdf', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }, agent: (papers, b, who) => slidesDo(papers, b, who),
    async read(name, b, pics) { if (!FILE.test(name)) throw new Error('Only .pptx files'); const { board, left } = await readSlides(b, (p) => pics.keep(p)); return { title: titleOf(name), delta: [{ board }], left }; },
    async file(d, as, _q, pics) { const deck = { title: d.title, shapes: deckOf(d.delta) }; if (as === 'pdf') return { data: await pdfOf(deck, pics.get) }; if (as === 'pptx') return { data: await pptxOf(deck, pics.get) }; throw new Error('unknown'); },
    async view(d, q) {
      const all = deckOf(d.delta), slides = slidesOf(all), at = Math.max(0, Math.min(slides.length - 1, Math.floor(Number(q.get('at'))) || 0)), s = slides[at], on = s ? bySlide(all).get(s.id) ?? [] : [], pics = await shownPics(on, papers, 1000);
      return { rev: d.rev, title: d.title, count: slides.length, at, name: nameOf(on), svg: s ? slideSvg(s, on, lookOf(all), (id) => pics.get(id)?.url ?? '') : '', notes: s?.text ?? '', hidden: s?.hide === true };
    },
    async act(op, b, own) { if (op !== 'out') throw new Error('unknown'); const o = await hooks.out(String(b.chat), String(b.out)); if (!o) throw new Error('The file is gone'); return own.take(o.name, o.data, '', typeof b.project === 'string' ? b.project : ''); },
  };
  const own = papersIn(data, kind, now), papers = { keep: own.keepPicture, get: own.picture }; return own;
}
