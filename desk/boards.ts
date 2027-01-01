// The boards of the Whiteboard: DATA/boards. How they are kept, their versions and what waits for the owner is papers.ts; what a board is made of is client/board-core.ts; what a chat may do is board-agent.ts.
//   GET  /live/boards  as of every paper; ?id&as=svg or excalidraw the board as a file, with its pictures in it; as=png what a chat is given; ?id&view it as one picture for the phone
//   POST /live/boards  as of every paper; {op: out, chat, out} a card of a chat
// The PNG the owner saves is made in the window, with the letters of that Mac (windows/boards.ts).
import { basename } from 'node:path';
import { Boards as Changes, clean, shapesOf, thinOf, wordsOf } from '../client/board-core.ts';
import type { Part, Shape } from '../client/board-core.ts';
import { svgOf } from '../client/board-draw.ts';
import { FILE, readFile, writeFile } from '../client/board-file.ts';
import { boardDo } from './board-agent.ts';
import { pngOf } from './board-picture.ts';
import { things } from './papers-agent.ts';
import { papersIn } from './papers.ts';
import type { Kind, Papers, Pics } from './papers.ts';
import { phonePicture } from './phone-picture.ts';
import { pictureKind } from './picture-kind.ts';

export type Boards = Papers<Part, Record<string, never>>;
export interface Hooks { out(chat: string, out: string): Promise<{ name: string; data: Buffer } | null> }
const ALL = 6e7, picsOf = (p: Part[]): string[] => [...new Set(thinOf(p).map((s) => s.pic ?? '').filter(Boolean))];
type Shown = Map<string, { type: string; url: string }>;
// The pictures of a board as addresses that hold them. small: as wide as a phone or a chat needs them.
export async function shownPics(shapes: readonly Shape[], pics: Pick<Pics, 'get'>, small = 0): Promise<Shown> {
  const out: Shown = new Map(); let all = 0;
  for (const id of new Set(shapes.map((s) => s.pic).filter(Boolean))) { const had = await pics.get(id), p = had && small ? await phonePicture(had, small) : had; if (!p) continue; if ((all += p.data.length) > ALL) throw new Error('Its pictures are over 60 MB'); out.set(id, { type: p.type, url: `data:${p.type};base64,${p.data.toString('base64')}` }); }
  return out;
}
export const drawn = (shapes: readonly Shape[], pics: Shown) => svgOf(shapes, (id) => pics.get(id)?.url ?? '');
export const titleOf = (name: string): string => basename(name).replace(/\.excalidraw$/i, '').slice(0, 200) || 'Untitled';

export function boardsIn(data: string, hooks: Hooks, now?: () => number) {
  const kind: Kind<Part, Record<string, never>> = {
    name: 'boards', one: 'board', blank: clean([]), clean, look: () => ({}), same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    text: wordsOf, count: (p) => thinOf(p).length, size: (p) => thinOf(p).length * 40, empty: (p) => !thinOf(p).length, pics: picsOf,
    Delta: () => Changes as never, ...things('shape', (p: Part[]) => shapesOf(p).map((s) => ({ id: s.id, name: s.text }))),
    most: { body: 2e7, asks: 2e7, steps: 2e5 }, types: { png: 'image/png', svg: 'image/svg+xml', excalidraw: 'application/octet-stream' }, agent: (papers, b, who) => boardDo(papers, b, who),
    async read(name, b, pics) {
      if (!FILE.test(name)) throw new Error('Only .excalidraw files'); const { board, left } = await readFile(b.toString('utf8'), async (_type, base64) => { const p = Buffer.from(base64, 'base64'), k = pictureKind(p); return k && !k.includes('svg') ? pics.keep(p) : ''; });
      return { title: titleOf(name), delta: [{ board }], left };
    },
    async file(d, as, _q, pics) {
      const shapes = shapesOf(d.delta); if (as === 'png') { if (!shapes.length) throw new Error('This board is empty'); const { svg, box } = drawn(shapes, await shownPics(shapes, pics, 1000)); return { data: await pngOf(svg, box.w * Math.min(2, 1600 / box.w, 1600 / box.h)) }; } if (as !== 'svg' && as !== 'excalidraw') throw new Error('unknown'); const shown = await shownPics(shapes, pics);
      return { data: Buffer.from(as === 'svg' ? `<?xml version="1.0" encoding="UTF-8"?>\n${drawn(shapes, shown).svg}` : writeFile(shapes, shown)) };
    },
    async view(d) { const shapes = shapesOf(d.delta), { svg, box } = drawn(shapes, await shownPics(shapes, papers, 1000)); return { rev: d.rev, title: d.title, shapes: shapes.length, w: box.w, h: box.h, svg }; },
    async act(op, b, own) { if (op !== 'out') throw new Error('unknown'); const o = await hooks.out(String(b.chat), String(b.out)); if (!o) throw new Error('The file is gone'); return own.take(o.name, o.data, '', typeof b.project === 'string' ? b.project : ''); },
  };
  const own = papersIn(data, kind, now), papers = { keep: own.keepPicture, get: own.picture }; return own;
}
