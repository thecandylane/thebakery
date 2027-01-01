// What a chat may do with designs (bakery_design): list those of its project, read, make and change them, look at them as a picture, take the code of a frame, and bring one up beside itself (docs-open.ts).
// It writes a nested list (design-list.ts) and never places what stands in a stack. What does not fit is said in every answer. Which frame is picked is the owner's to say. A design the owner worked on is never written here: the change waits beside it until they accept or refuse it.
import { itemsOf, looksOf, nameOf, partOf } from '../client/design-core.ts';
import type { Item, Part } from '../client/design-core.ts';
import { frameSvg, groundSvg } from '../client/design-draw.ts';
import { htmlOf } from '../client/design-html.ts';
import { faults, treeOf } from '../client/design-lay.ts';
import type { Node } from '../client/design-lay.ts';
import type { BoardWho } from './board-agent.ts';
import { pngOf } from './board-picture.ts';
import { shownPics } from './boards.ts';
import { draftOf, listOut, looksOut, specOf } from './design-list.ts';
import type { Got } from './design-list.ts';
import { framesOf, meant, picsIn, titleOf } from './designs.ts';
import type { DesignPapers } from './designs.ts';
import { shotOf } from './designs-files.ts';
import { SAID, stamp } from './docs-agent.ts';

const WAITS = 'It waits in Design for the owner to accept or refuse. Tell them.', LONG = 1e5, SEND = 360_000, AT_ONCE = 12, PICS = 40, CHANGES = ['frames', 'add', 'change', 'remove', 'looks'] as const;
const short = (id: string): string => id.slice(0, 12), said = (s: string) => JSON.stringify(s.length > 40 ? `${s.slice(0, 39)}…` : s), size = (n: Node) => `${Math.round(n.w)} × ${Math.round(n.h)}`;
const line = (f: Node): string => `${f.id} | ${nameOf(f.it)} | ${size(f)} | ${f.look.name}${f.it.pick ? ' | picked by the owner' : ''}`;
// What does not fit, frame by frame.
export function over(items: readonly Item[], only?: ReadonlySet<string>): string {
  const t = treeOf(items), l = faults(t.tops).filter((f) => !only || only.has(f.top)), out: string[] = []; for (const [what, head, tip] of [['words', 'Words that do not fit', 'Use fewer words, smaller ones or more room'], ['outside', 'Outside its frame', 'Make the frame bigger or put less in it']] as const) { const some = l.filter((f) => f.what === what); if (some.length) out.push(`${head}: ${some.slice(0, 20).map((f) => `${said(f.text)} (${f.id}) in ${said(nameOf(t.at.get(f.top)!.it))}`).join(', ')}${some.length > 20 ? ` and ${some.length - 20} more` : ''}. ${tip}.`); }
  if (t.cut) out.push('Too many copies in copies: not all of it is drawn'); return out.length ? `\n${out.join('\n')}` : '';
}
const codeOf = (f: Node): { html: string; pics: string } => { const l = [...new Set(picsIn([f]).map((s) => s.pic))]; return { html: htmlOf(f, (id) => `${short(id)}.png`), pics: l.length ? `Pictures in it: ${l.map((id) => `${short(id)}.png`).join(', ')}. bakery_design picture with picture and this name gives each.` : '' }; };
// One frame for a chat that builds it: its list and its code.
export function sheetOf(title: string, items: readonly Item[], f: Node): string { const { html, pics } = codeOf(f), s = items.find((x) => x.id === f.id)!; return `# ${title.replace(/\s+/g, ' ')}: ${nameOf(f.it)}\n\nOne frame of a design, ${size(f)}${f.it.pick ? ', the one the owner picked' : ''}. The picture beside this file shows it.\n\n## Look\n\n${looksOut([f.look])}\n\n## List\n\n\`\`\`json\n${listOut(specOf(items, s, short))}\n\`\`\`\n\n## Code\n\n${pics ? `${pics}\n\n` : ''}\`\`\`html\n${html}\`\`\`\n`; }

export async function designsDo(papers: DesignPapers, b: Record<string, unknown>, who: BoardWho): Promise<string> {
  await papers.ready; const own = papers.list().filter((d) => who.project === undefined || d.project === who.project), str = (v: unknown, most: number): string => { const s = typeof v === 'string' ? v : ''; if (s.length > most) throw new Error('That is too long'); return s; };
  if (b.do === 'list') return own.slice(0, 200).map((d) => `${d.id} | ${d.title} | ${stamp(d.changed)} | ${d.words} ${d.words === 1 ? 'frame' : 'frames'}${d.asks ? ' | a change waits' : ''}`).join('\n') || 'No designs in this project';
  const fileOf = (path: unknown) => { if (!who.file) throw new Error('Files are given in the Design window'); return who.file(str(path, 4000)); };
  // Every picture that is named anywhere in the list: one the design has already, by its short name, or a file of the chat's space.
  const given = async (had: readonly Item[]): Promise<Got> => {
    const names = new Set<string>(), out = new Map<string, { id: string; w: number; h: number }>(), kept = new Map(had.flatMap((s) => [s.pic, ...Object.values(s.own).map((o) => o.pic ?? '')]).filter(Boolean).map((id) => [short(id), id])), look = (v: unknown, deep: number): void => { if (deep > 50 || !v || typeof v !== 'object') return; for (const [k, x] of Object.entries(v)) { if (k === 'picture' && typeof x === 'string' && x) names.add(x); else look(x, deep + 1); } }; for (const k of ['frames', 'add', 'change']) look(b[k], 0);
    let n = 0; for (const p of names) { const id = kept.get(p.replace(/\.png$/, '')); if (id) { out.set(p, { id, w: 0, h: 0 }); continue; } if (++n > PICS) throw new Error(`${PICS} pictures at once at the most`); const s = await shotOf((await fileOf(p)).data); out.set(p, { id: await papers.keepPicture(s.data), w: s.w, h: s.h }); } return out;
  };
  const some = CHANGES.some((k) => Array.isArray(b[k]) && (b[k] as unknown[]).length), told = (items: readonly Item[], only?: ReadonlySet<string>) => `${framesOf(items).filter((f) => !only || only.has(f.id)).map(line).join('\n')}${over(items, only)}`.slice(0, LONG);
  if (b.do === 'make') {
    if (own.length >= 500) throw new Error('This project has 500 designs'); const title = str(b.title, 200), project = who.project ?? str(b.project, 200);
    if (b.file !== undefined) { if (some) throw new Error('Give a file or frames, not both'); const f = await fileOf(b.file), d = await papers.take(f.name, f.data, who.by, project); if (title && title !== titleOf(f.name)) await papers.agentChange(d.id, who, (p) => p, title, ''); return `${d.id}\nMade: ${title || d.title}\n${told(itemsOf((await papers.one(d.id)).delta))}`; }
    if (!Array.isArray(b.frames) || !b.frames.length) throw new Error('Give frames, or a file'); const { items } = draftOf([]).make(b, await given([])), d = await papers.make({ title, project, delta: partOf(items) }, who.by); return `${d.id}\nMade: ${d.title}\n${told(items)}`;
  }
  const row = own.find((d) => d.id === b.id); if (!row) throw new Error('No such design in this project');
  if (b.do === 'open' && who.open) return SAID[await who.open(row.id)].replace('the document', 'the design');
  const now = await papers.one(row.id), mine = now.asks?.find((x) => x.chat === who.chat), items = itemsOf(mine ? papers.proposed(now, mine) : now.delta), waits = mine ? '\nThis is the design with your change, which waits for the owner.' : '';
  if (b.do === 'read') {
    const l = framesOf(items), one = b.frame === undefined ? null : meant(l, b.frame), pick = l.find((f) => f.it.pick), loose = items.filter((s) => !s.in && s.k !== 'look' && !l.some((f) => f.id === s.id)), t = (one ? [items.find((s) => s.id === one.id)!] : [...l.map((f) => items.find((s) => s.id === f.id)!), ...loose]).map((s) => listOut(specOf(items, s, short))).join('\n\n');
    return `Title: ${now.title}\nChanged: ${stamp(now.changed)}${waits}\nPicked by the owner: ${pick ? `${nameOf(pick.it)} (${pick.id})` : 'none yet'}\nLooks:\n${looksOut(looksOf(items))}\nFrames:\n${l.map(line).join('\n') || 'none'}${t.length > LONG ? `\nOnly the first ${LONG} of ${t.length} letters: read them one by one, with frame` : ''}\n\n${t.slice(0, LONG)}${over(items, one ? new Set([one.id]) : undefined)}`;
  }
  if (b.do === 'code') { const f = meant(framesOf(items), b.frame), { html, pics } = codeOf(f); return `${nameOf(f.it)} (${f.id}), ${size(f)}${f.it.pick ? ', picked by the owner' : ''}${waits}${pics ? `\n${pics}` : ''}${html.length > 3 * LONG ? `\nOnly the first ${3 * LONG} of ${html.length} letters` : ''}${over(items, new Set([f.id]))}\n\n${html.slice(0, 3 * LONG)}`; }
  if (b.do === 'picture') {
    const send = async (svg: string, w: number, more: string): Promise<string> => { for (let wide = w; wide > 60; wide *= 0.8) { const png = await pngOf(svg, wide); if (png.length <= SEND) return `data:image/png;base64,${png.toString('base64')}\nTitle: ${now.title}${more}`; } throw new Error('No picture could be made of it'); };
    if (b.picture !== undefined) { const id = items.flatMap((s) => [s.pic, ...Object.values(s.own).map((o) => o.pic ?? '')]).find((p) => p && short(p) === str(b.picture, 100).replace(/\.png$/, '')), p = id && (await shownPics([{ pic: id }] as never, { get: papers.picture }, 1600)).get(id); if (!p) throw new Error('No picture of this design is called that. read and code name them'); const s = await shotOf(Buffer.from(p.url.slice(p.url.indexOf(',') + 1), 'base64')); return send(`<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}" height="${s.h}"><image width="${s.w}" height="${s.h}" href="${p.url}"/></svg>`, s.w, ''); }
    const all = framesOf(items); if (!all.length) throw new Error('This design is empty'); const from = b.after === undefined ? 0 : all.indexOf(meant(all, b.after)) + 1, l = b.frame !== undefined ? [meant(all, b.frame)] : all.slice(from, from + AT_ONCE); if (!l.length) throw new Error('No frame comes after it');
    const pics = await shownPics(picsIn(l) as never, { get: papers.picture }, 800), href = (id: string) => pics.get(id)?.url ?? '', more = `${waits}${b.frame === undefined && from + l.length < all.length ? `\nFrames ${from + 1} to ${from + l.length} of ${all.length}. The next ones: after ${l.at(-1)!.id}` : ''}\n${l.map(line).join('\n')}${over(items, new Set(l.map((f) => f.id)))}`;
    if (b.frame !== undefined) return send(frameSvg(l[0]!, href), l[0]!.w * Math.min(2, 1600 / l[0]!.w, 1600 / l[0]!.h), more); const { svg, box } = groundSvg(l, href, (q) => `${nameOf(q.it)}${q.it.pick ? ', picked' : ''}`); return send(svg, box.w * Math.min(1.5, 2000 / box.w, 2000 / box.h), more);
  }
  if (b.do !== 'change') throw new Error('do is list, read, make, change, picture, code or open'); const title = str(b.title, 200).trim(); if (!some && !title) throw new Error('Give frames, add, change, remove, looks or title'); const pics = await given(items);
  let after: Item[] = [], touched: ReadonlySet<string> = new Set(); const did = await papers.agentChange(row.id, who, (from): Part[] => { const was = itemsOf(from); if (some) ({ items: after, touched } = draftOf(was).make(b, pics)); else after = was; return partOf(after); }, title, str(b.note, 300));
  return did === 'same' ? 'Nothing is different' : `${did === 'waits' ? WAITS : 'Changed'}${touched.size ? `\n${told(after, touched)}` : ''}`;
}
