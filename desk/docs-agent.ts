// What a chat may do with documents (bakery_doc, and the Baker's doc actions): list, read, make and change those of its own project, and bring one up beside itself (docs-open.ts). It reads and writes Markdown.
// Markdown knows no fonts, colours, spacing or pictures, so a changed text is not taken as it is: weave() lays it into the document line by line, and what the text does not speak of stays.
// A document that holds the owner's words is never written here. The change waits beside it (Doc.asks) until the owner accepts or refuses it in the window.
import { lines, lineText, parts } from '../client/docs-core.ts';
import type { Line, Op, Run } from '../client/docs-core.ts';
import { fromMarkdown, toMarkdown } from './docs-md.ts';
import type { docsIn } from './docs.ts';
import type { Where } from './docs-open.ts';

type Marks = Record<string, any>;
interface Tok { c: string; runs: Run[] }   // a word, a gap, a sign, a picture or a tab
interface Item { kind: string; line: Line; tail: Line[]; rule: boolean; rows?: Line[][] }   // tail: the empty lines under it
const MD = ['bold', 'code', 'italic', 'link', 'strike'], RULED = /^(p|quote|h\d)$/;
const pick = (a: Marks, md: boolean): Marks => Object.fromEntries(Object.entries(a).filter(([k]) => MD.includes(k) === md));
const some = (a: Marks, ...keys: string[]): Marks => Object.fromEntries(Object.entries(a).filter(([k]) => keys.includes(k)));
const label = (r: Run): string => (typeof r.insert === 'string' ? r.insert : 'image' in r.insert ? `[${r.a.alt || 'picture'}]` : 'tab' in r.insert ? '\t' : '');
const group = (i?: Item) => i?.kind.split(':')[0] ?? '';

function items(all: Line[]): { lead: Line[]; list: Item[] } {
  const lead: Line[] = [], list: Item[] = [];
  for (const p of parts(all)) {
    if ('rows' in p) { list.push({ kind: 'table', line: p.rows[0]![0]!, rows: p.rows, tail: [], rule: false }); continue; }
    const { line } = p, { a } = line, was = list.at(-1), kind = line.page ? 'page' : a['code-block'] ? 'code' : a.list ? `list:${a.list}:${a.indent ?? 0}` : a.header ? `h${a.header}` : a.blockquote ? 'quote' : 'p';
    if (!RULED.test(kind) || line.runs.some((r) => label(r).trim())) list.push({ kind, line, tail: [], rule: RULED.test(kind) && !!a.rule });
    else if (a.rule && !(was && RULED.test(was.kind) && !was.rule)) list.push({ kind: 'hr', line, tail: [], rule: false });
    else { if (a.rule) was!.rule = true; (was?.tail ?? lead).push(line); }
  }
  return { lead, list };
}
const lineKey = (l: Line, code = false): unknown => {
  const out: [string, string][] = []; for (const r of l.runs) { const s = label(r), m = code ? '' : JSON.stringify(Object.entries(pick(r.a, true)).sort()), was = out.at(-1); if (was && was[1] === m) was[0] += s; else out.push([s, m]); }
  if (!code && out.length) { out[0]![0] = out[0]![0].trimStart(); out.at(-1)![0] = out.at(-1)![0].trimEnd(); } return out;
};
const key = (i: Item): string => JSON.stringify([i.kind, i.rule, i.rows ? i.rows.map((r) => r.map((c) => lineKey(c))) : lineKey(i.line, i.kind === 'code')]);

// Which of a belongs to which of b, in order, so that the sum of like() is the highest. What is the same at both ends is not weighed.
function pair(n: number, m: number, same: (i: number, j: number) => boolean, like: (i: number, j: number) => number): [number, number][] {
  const out: [number, number][] = [], end: [number, number][] = []; let from = 0; while (from < n && from < m && same(from, from)) { out.push([from, from]); from++; } while (n > from && m > from && same(n - 1, m - 1)) end.unshift([--n, --m]);
  const w = m - from + 1, h = n - from + 1;
  if (w * h > 4e6) { let i = from; for (let j = from; j < m; j++) for (let k = i; k < Math.min(n, i + 200); k++) if (same(k, j)) { out.push([k, j]); i = k + 1; break; } return [...out, ...end]; }   // ponytail: too much to weigh, so the next one that is the same is taken
  const t = new Float32Array(w * h), s = new Float32Array(w * h);
  for (let i = h - 2; i >= 0; i--) for (let j = w - 2; j >= 0; j--) { const at = i * w + j, v = s[at] = same(from + i, from + j) ? 2 : like(from + i, from + j); t[at] = Math.max(t[at + w]!, t[at + 1]!, v ? v + t[at + w + 1]! : 0); }
  for (let i = 0, j = 0; i < h - 1 && j < w - 1;) { const at = i * w + j; if (s[at] && Math.abs(t[at]! - (s[at]! + t[at + w + 1]!)) < 1e-4) out.push([from + i++, from + j++]); else if (t[at + w]! >= t[at + 1]!) i++; else j++; }
  return [...out, ...end];
}

const PIECE = /\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu;
function toks(runs: Run[], names: string[]): Tok[] {
  const out: Tok[] = []; let open = false;   // open: the word before may go on in the next run
  for (const r of runs) {
    if (typeof r.insert !== 'string') { out.push({ c: label(r), runs: [r] }); open = false; continue; }
    for (let s = r.insert; s;) {
      const name = r.a.code ? undefined : names.find((x) => s.startsWith(x)); if (name) { out.push({ c: name, runs: [{ insert: name, a: r.a }] }); s = s.slice(name.length); open = false; continue; }
      PIECE.lastIndex = 0; let c = PIECE.exec(s)![0]; if (c.includes('\t')) c = c[0] === '\t' ? '\t' : c.slice(0, c.indexOf('\t'));
      const is = /[\p{L}\p{N}]/u.test(c), was = out.at(-1); if (open && is && was) { was.c += c; was.runs.push({ insert: c, a: r.a }); } else out.push({ c, runs: [{ insert: c, a: r.a }] }); open = is; s = s.slice(c.length);
    }
  }
  return out;
}
const letters = (t: Tok) => t.runs.flatMap((r) => (typeof r.insert === 'string' ? [...r.insert].map((c) => ({ c, a: r.a })) : []));

// The words of a line that was changed. A word that stayed keeps how it looks; a new one looks like the one it stands for. Bold, links and the like are as the new text has them.
function words(old: Line, now: Line, pics: Map<string, Run>): Run[] {
  const names = [...pics.keys()], a = toks(old.runs, []), b = toks(now.runs, names), tab = old.runs.some((r) => typeof r.insert === 'object' && 'tab' in r.insert), out: Run[] = [], eq = (i: number, j: number) => a[i]!.c === b[j]!.c;
  const add = (insert: Run['insert'], at: Marks) => { const was = out.at(-1); if (was && typeof was.insert === 'string' && typeof insert === 'string' && JSON.stringify(was.a) === JSON.stringify(at)) was.insert += insert; else out.push({ insert, a: at }); };
  const to = new Map(pair(a.length, b.length, eq, () => 0).map(([i, j]) => [j, i])); let i = 0;
  b.forEach((t, j) => {
    const k = to.get(j), pic = pics.get(t.c);
    if (k !== undefined) {
      i = k + 1; const o = a[k]!; if (typeof o.runs[0]!.insert !== 'string') { add(o.runs[0]!.insert, o.runs[0]!.a); return; }
      if (!t.c.trim()) { for (const r of o.runs) add(r.insert, r.a); return; }
      const l = letters(o); letters(t).forEach((x, n) => { add(x.c, { ...pick(l[n]!.a, false), ...pick(x.a, true) }); }); return;
    }
    if (pic) { add(pic.insert, pic.a); return; } if (t.c === '\t' && tab) { add({ tab: 'right' }, {}); return; }
    const stands = i < a.length && ![...to.values()].includes(i) ? a[i] : undefined, near = stands ?? a[i - 1] ?? a[i], look = near ? pick(near.runs.at(-1)!.a, false) : {};
    for (const r of t.runs) add(r.insert, { ...(stands ? look : some(look, 'color', 'font', 'size')), ...pick(r.a, true) });
  });
  return out;
}
const bare = (l: Line): Line => ({ ...l, runs: l.runs.map((r) => { const { bold: _, ...a } = r.a; return { ...r, a }; }) });
// A line that is new looks like the one of its kind next to it.
const dressed = (l: Line, like: Line | undefined, pics: Map<string, Run>): Line => {
  const look = some(like?.runs.find((r) => typeof r.insert === 'string' && r.insert.trim())?.a ?? {}, 'font', 'size'), tab = like?.runs.some((r) => typeof r.insert === 'object' && 'tab' in r.insert);
  return { ...l, a: { ...some(like?.a ?? {}, 'align', 'before', 'after'), ...l.a }, runs: toks(l.runs, [...pics.keys()]).flatMap((t): Run[] => { const pic = pics.get(t.c); return pic ? [pic] : t.c === '\t' && tab ? [{ insert: { tab: 'right' }, a: {} }] : t.runs.map((r) => ({ insert: r.insert, a: { ...look, ...r.a } })); }) };
};
let made = 0;
function table(old: Line[][], now: Line[][], pics: Map<string, Run>): Line[] {
  const plain = !old[0]!.some((c) => c.runs.some((r) => r.a.bold)), rows = plain ? [now[0]!.map(bare), ...now.slice(1)] : now, k = (r: Line[]) => JSON.stringify(r.map((c) => lineKey(c))), a = old.map(k), b = rows.map(k), bag = (r: Line[]) => new Set(r.map(lineText)), wa = old.map(bag), wb = rows.map(bag);
  const to = new Map(pair(old.length, rows.length, (i, j) => a[i] === b[j], (i, j) => { const n = [...wb[j]!].filter((x) => wa[i]!.has(x)).length; return n ? n / Math.max(wa[i]!.size, wb[j]!.size) : old.length === rows.length && i === j ? 0.1 : 0; }).map(([i, j]) => [j, i]));
  return rows.flatMap((r, j) => { const o = old[to.get(j) ?? -1], id = o?.[0]!.a.table ?? `n${Date.now().toString(36)}${++made}`; return r.map((c, x): Line => (o?.[x] ? { runs: words(o[x]!, c, pics), a: { ...o[x]!.a, table: id } } : { ...dressed(c, old.at(-1)?.[x], pics), a: { ...c.a, table: id } })); });
}

export function weave(old: Op[], md: string): Op[] {
  const was = lines(old), { lead, list: a } = items(was), { list: b } = items(lines(fromMarkdown(md))), again = items(lines(fromMarkdown(toMarkdown(old)))).list, pics = new Map<string, Run>();
  for (const l of was) for (const r of l.runs) if (typeof r.insert === 'object' && 'image' in r.insert && !pics.has(label(r))) pics.set(label(r), r);
  const ka = (again.length === a.length ? again : a).map(key), kb = b.map(key), said = (i: Item) => (i.rows ? i.rows.flat().map(lineText).join(' ') : i.line.runs.map(label).join('')), bag = (i: Item) => new Set(said(i).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []), wa = a.map(bag), wb = b.map(bag);   // again: what comes back of the document when nothing is changed, so that only a change counts as one
  const to = new Map(pair(a.length, b.length, (i, j) => ka[i] === kb[j], (i, j) => {
    const x = wa[i]!, y = wb[j]!; if (!x.size || !y.size || (group(a[i]) === 'table') !== (group(b[j]) === 'table')) return 0; let n = 0; for (const w of y) if (x.has(w)) n++; const s = 2 * n / (x.size + y.size); return s > 0.3 ? s : 0;
  }).map(([i, j]) => [j, i]));
  // A line that was written anew still stands for the one that was there, when the same number of the same kind stood between the same neighbours.
  for (let j = 0, i = 0; j < b.length; j++) {
    if (to.has(j)) { i = to.get(j)! + 1; continue; } let e = j; while (e < b.length && !to.has(e)) e++; const n = e < b.length ? to.get(e)! : a.length;
    if (n - i === e - j) for (let k = 0; k < e - j; k++) if (group(a[i + k]) === group(b[j + k])) to.set(j + k, i + k); j = e - 1;
  }
  const out: Line[] = a.length ? [...lead] : []; let wait: Line[] = [], prev: Item | undefined;
  b.forEach((n, j) => {
    const i = to.get(j), o = i === undefined ? undefined : a[i]!;
    if (!o) {
      const g = group(n), on = g === group(prev), like = on ? prev : a.find((x) => x.kind === n.kind) ?? a.find((x) => group(x) === g);
      if (!on || !['list', 'code', 'quote'].includes(g)) { out.push(...wait); wait = on && g === 'p' ? wait.filter((l) => !l.a.rule) : []; }
      out.push(...(n.rows ? table([[{ runs: [], a: {} }]], n.rows, pics) : [dressed(n.line, like?.line, pics)]), ...n.tail.filter((l) => l.a.rule)); prev = n; return;
    }
    out.push(...wait); wait = o.tail; prev = o;
    if (ka[i!] === kb[j]) { out.push(...(o.rows?.flat() ?? [o.line])); return; }
    if (n.rows) { out.push(...table(o.rows!, n.rows, pics)); return; }
    const at: Marks = o.kind === n.kind ? { ...o.line.a } : { ...some(o.line.a, 'align', 'before', 'after', 'rule'), ...n.line.a };
    if (o.rule !== n.rule) { if (n.rule) at.rule = 'under'; else { delete at.rule; wait = wait.filter((l) => !l.a.rule); } }
    out.push({ ...n.line, runs: words(o.line, n.line, pics), a: at }); prev = { ...n, line: o.line };
  });
  out.push(...wait);
  return out.flatMap((l): Op[] => (l.page ? [{ insert: { page: true } }] : [...l.runs.map((r) => ({ insert: r.insert, attributes: r.a })), { insert: '\n', attributes: l.a }]));   // the desk cleans it when it keeps it
}

export interface Who { chat: string; by: string; project?: string; open?(doc: string): Promise<Where> }   // open: none for the Baker; project: only its documents; left out, all of them (the Baker)
const LONG = 1e5, two = (n: number) => String(n).padStart(2, '0');
export const stamp = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
const WAITS = 'It waits in Docs for the owner to accept or refuse. Tell them.';
export const SAID: Record<Where, string> = { screen: 'It is on the owner\'s screen, beside this chat', tab: 'It is open already, in another tab of this space. The owner may not see it now', '': 'It waits. This chat is not on the owner\'s screen now; the document opens beside it when they come here' };
export async function agentDo(docs: ReturnType<typeof docsIn>, b: Record<string, unknown>, who: Who): Promise<string> {
  await docs.ready;
  const own = docs.list().filter((d) => who.project === undefined || d.project === who.project), str = (v: unknown, most: number): string => { const s = typeof v === 'string' ? v : ''; if (s.length > most) throw new Error('That is too long'); return s; };
  if (b.do === 'list') return own.slice(0, 200).map((d) => `${d.id} | ${d.title} | ${stamp(d.changed)} | ${d.words} words${d.asks ? ' | a change waits' : ''}`).join('\n') || 'No documents in this project';
  if (b.do === 'make') { if (own.length >= 500) throw new Error('This project has 500 documents'); const d = await docs.make({ title: str(b.title, 200), project: who.project ?? str(b.project, 200), delta: fromMarkdown(str(b.text, 1e6)) }, who.by); return `${d.id}\nMade: ${d.title}`; }
  const row = own.find((d) => d.id === b.id); if (!row) throw new Error('No such document in this project');
  if (b.do === 'open' && who.open) return SAID[await who.open(row.id)];
  const now = await docs.one(row.id), mine = now.asks?.find((x) => x.chat === who.chat);
  if (b.do === 'read') {
    const md = toMarkdown(mine?.delta ?? now.delta);
    return `Title: ${now.title}\nChanged: ${stamp(now.changed)}${mine ? `\nThis is the text with your change, which waits for the owner.${now.changed > mine.at ? ' They went on writing since.' : ''}` : ''}${md.length > LONG ? `\nOnly the first ${LONG} of ${md.length} letters` : ''}\n\n${md.slice(0, LONG)}`;
  }
  if (b.do !== 'change') throw new Error('do is list, read, make, change or open');
  const title = str(b.title, 200).trim(), whole = b.text === undefined ? null : str(b.text, 1e6), edits = Array.isArray(b.edits) ? b.edits as { find?: unknown; put?: unknown }[] : [];
  if (whole !== null && edits.length) throw new Error('Give edits or text, not both'); if (whole === null && !edits.length && !title) throw new Error('Give edits, text or title');
  const next = (from: Op[]): Op[] => {
    let md = toMarkdown(from); if (whole !== null) { if (md.length > LONG) throw new Error('This document is long. Use edits'); return weave(from, whole); }
    edits.forEach((e, n) => { const find = str(e?.find, 1e5), put = str(e?.put, 1e6), l = find ? md.split(find) : []; if (l.length !== 2) throw new Error(`Edit ${n + 1}: found ${Math.max(0, l.length - 1)} times. Copy the words as read gives them, enough to be there once. Nothing was changed`); md = l.join(put); });
    return edits.length ? weave(from, md) : from;
  };
  return docs.agentChange(row.id, who, next, title, str(b.note, 300)).then((r) => (r === 'same' ? 'Nothing is different' : r === 'waits' ? WAITS : 'Changed'));
}
