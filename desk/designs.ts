// The designs of Design: DATA/designs. How they are kept, their versions and what waits for the owner is papers.ts; what a design is made of is client/design-core.ts, where its things end up is design-lay.ts; what a chat may do is designs-agent.ts.
//   GET  /live/designs  as of every paper; ?id&as=svg, pdf, html, png or md&frame=<id> one frame as a file (with no frame the picked one, or the first; a PDF has all of them then). png and md are what a chat is given: md is its list and its code. ?id&view&at=<number> one frame as a picture, for the phone
//   POST /live/designs  as of every paper; {op: out, chat, out} a card of a chat; {op: pick, id, frame, on} the owner picks a frame, from the phone
// The PNG the owner saves is made in the window, with the letters of that Mac (windows/designs.ts).
import { basename } from 'node:path';
import { clean, Designs as Changes, itemsOf, nameOf, newItem, partOf, thinOf, wordsOf } from '../client/design-core.ts';
import type { Item, Part } from '../client/design-core.ts';
import { frameSvg } from '../client/design-draw.ts';
import { htmlOf } from '../client/design-html.ts';
import { inRows, treeOf } from '../client/design-lay.ts';
import type { Node } from '../client/design-lay.ts';
import { shownPics } from './boards.ts';
import type { Hooks } from './boards.ts';
import { pngOf } from './board-picture.ts';
import { designsDo, sheetOf } from './designs-agent.ts';
import { pdfOf, shotOf } from './designs-files.ts';
import { things } from './papers-agent.ts';
import { papersIn } from './papers.ts';
import type { Kind, Papers } from './papers.ts';

export type DesignPapers = Papers<Part, Record<string, never>>;
export const FILE = /\.(svg|png|jpe?g|gif|webp)$/i, titleOf = (name: string): string => basename(name).replace(FILE, '').slice(0, 200) || 'Untitled';
const picsOf = (p: Part[]): string[] => [...new Set(thinOf(p).flatMap((s) => [s.pic ?? '', ...Object.values(s.own ?? {}).map((o) => o.pic ?? '')]).filter(Boolean))];
// The pictures under a frame, those of its copies too.
export const picsIn = (l: readonly Node[]): Item[] => { const out: Item[] = [], go = (n: Node) => { if (n.it.hide) return; if (n.it.pic) out.push(n.it); n.kids.forEach(go); }; l.forEach(go); return out; };
// The frames as they are read, row by row, and the one that is meant.
export const framesOf = (items: readonly Item[]): Node[] => inRows(treeOf(items).tops.filter((t) => t.it.k === 'frame' || t.it.k === 'copy'));
export function meant(l: readonly Node[], id: unknown): Node { if (typeof id === 'string' && id) { const f = l.find((t) => t.id === id); if (!f) throw new Error(`No frame is called ${id.slice(0, 80)}. read says what they are called`); return f; } const f = l.find((t) => t.it.pick) ?? l[0]; if (!f) throw new Error('This design is empty'); return f; }

export function designsIn(data: string, hooks: Hooks, now?: () => number) {
  const kind: Kind<Part, Record<string, never>> = {
    name: 'designs', one: 'design', blank: clean([]), clean, look: () => ({}), same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    text: wordsOf, count: (p) => thinOf(p).filter((s) => (s.k === 'frame' || s.k === 'copy') && !s.in).length, size: (p) => thinOf(p).length * 40, empty: (p) => !thinOf(p).length, pics: picsOf,
    Delta: () => Changes as never, ...things('frame or layer', (p: Part[]) => itemsOf(p).map((s) => ({ id: s.id, name: nameOf(s) }))),
    most: { body: 2e7, asks: 2e7, steps: 2e5 }, types: { png: 'image/png', svg: 'image/svg+xml', pdf: 'application/pdf', html: 'text/html; charset=utf-8', md: 'text/markdown; charset=utf-8' }, agent: (papers, b, who) => designsDo(papers, b, who),
    async read(name, b, pics) { if (!FILE.test(name)) throw new Error('Only .svg files and pictures'); const s = await shotOf(b), title = titleOf(name), f = newItem('frame', { name: title.slice(0, 80), w: s.w, h: s.h, clip: true }), p = newItem('picture', { in: f.id, z: 1, w: s.w, h: s.h, pic: await pics.keep(s.data), alt: title }); return { title, delta: partOf([f, p]), left: [] }; },
    async file(d, as, q, pics) {
      const all = framesOf(itemsOf(d.delta)), id = q.get('frame'); if (as === 'pdf') { const l = id ? [meant(all, id)] : all; if (!l.length) throw new Error('This design is empty'); return { data: await pdfOf(d.title, l, picsIn(l).map((s) => s.pic), pics.get) }; }
      const f = meant(all, id); if (as === 'md') return { data: Buffer.from(sheetOf(d.title, itemsOf(d.delta), f)) }; if (as !== 'svg' && as !== 'html' && as !== 'png') throw new Error('unknown');
      const shown = await shownPics(picsIn([f]) as never, pics, as === 'png' ? 1200 : 0), href = (x: string) => shown.get(x)?.url ?? ''; return { data: as === 'png' ? await pngOf(frameSvg(f, href), f.w * Math.min(2, 1600 / f.w, 1600 / f.h)) : Buffer.from(as === 'svg' ? `<?xml version="1.0" encoding="UTF-8"?>\n${frameSvg(f, href)}` : htmlOf(f, href)) };
    },
    async view(d, q) {
      const all = framesOf(itemsOf(d.delta)), at = Math.max(0, Math.min(all.length - 1, Math.floor(Number(q.get('at'))) || 0)), f = all[at], pics = f ? await shownPics(picsIn([f]) as never, papers, 1000) : null;
      return { rev: d.rev, title: d.title, count: all.length, at, ...(f ? { id: f.id, name: nameOf(f.it), w: Math.round(f.w), h: Math.round(f.h), pick: f.it.pick, svg: frameSvg(f, (x) => pics!.get(x)?.url ?? '') } : {}) };
    },
    async act(op, b, own) {
      if (op === 'pick') { for (let i = 0; i < 5; i++) { const d = await own.one(String(b.id)); if (d.deleted) throw new Error('This design is in the bin'); const l = itemsOf(d.delta), f = l.find((s) => s.id === b.frame && !s.in && (s.k === 'frame' || s.k === 'copy')); if (!f) throw new Error('This frame is gone'); const r = await own.save({ id: d.id, rev: d.rev, delta: partOf(l.map((s) => (s.pick === (b.on === true && s === f) ? s : { ...s, pick: b.on === true && s === f }))) }); if (!r.stale) return {}; } throw new Error('Not saved'); }
      if (op !== 'out') throw new Error('unknown'); const o = await hooks.out(String(b.chat), String(b.out)); if (!o) throw new Error('The file is gone'); return own.take(o.name, o.data, '', typeof b.project === 'string' ? b.project : '');
    },
  };
  const own = papersIn(data, kind, now), papers = { get: own.picture }; return own;
}
