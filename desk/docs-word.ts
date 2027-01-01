// Word files (.docx: a zip of XML) to a document and back. The system's textutil drops links, headings, lists and tables on this way, so this small reader and writer does it.
// A file is untrusted: sizes and depth are held, no address in it is opened, and what it gives goes through clean() like everything else.
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { clean, FONTS, headSize, lines, link, PAPER, parts } from '../client/docs-core.ts';
import type { Line, Look, Op, Run } from '../client/docs-core.ts';

export type Pictures = (b: Buffer) => Promise<string>;   // keeps a picture and gives its name; throws when it is none
export interface Read { title?: string; delta: Op[]; look?: Look; left: string[] }   // left: what the file had and the document has not
const BAD = 'This is not a Word file';

// ---- the zip
const MOST = 4e7;
export function unzip(b: Buffer): ((name: string) => Buffer | null) & { names: string[] } {
  let end = -1; for (let i = b.length - 22; i >= 0 && i > b.length - 66000; i--) if (b.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error(BAD);
  const at = new Map<string, { how: number; packed: number; off: number }>(); let p = b.readUInt32LE(end + 16), left = MOST;
  for (let n = Math.min(b.readUInt16LE(end + 10), 5000); n > 0 && p + 46 <= b.length && b.readUInt32LE(p) === 0x02014b50; n--) {
    const long = b.readUInt16LE(p + 28); at.set(b.toString('utf8', p + 46, p + 46 + long), { how: b.readUInt16LE(p + 10), packed: b.readUInt32LE(p + 20), off: b.readUInt32LE(p + 42) });
    p += 46 + long + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return Object.assign((name: string) => {
    const f = at.get(name); if (!f) return null; if (f.off + 30 > b.length) throw new Error(BAD);
    const from = f.off + 30 + b.readUInt16LE(f.off + 26) + b.readUInt16LE(f.off + 28), raw = b.subarray(from, from + f.packed);
    let out: Buffer; try { out = f.how === 8 ? inflateRawSync(raw, { maxOutputLength: left }) : f.how === 0 ? raw : (() => { throw new Error(); })(); } catch { throw new Error('This file is broken or too big'); }
    left = Math.max(1, left - out.length); return out;
  }, { names: [...at.keys()] });
}
export function zip(files: [string, string | Buffer][]): Buffer {
  const body: Buffer[] = [], list: Buffer[] = []; let at = 0;
  for (const [name, data] of files) {
    const raw = Buffer.from(data), n = Buffer.from(name), z = deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(crc32(raw), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(at, 42);
    body.push(h, n, z); list.push(c, n); at += 30 + n.length + z.length;
  }
  const dir = Buffer.concat(list), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...body, dir, e]);
}

// ---- the XML, as a tree. Names lose their prefix. No entity but the five of XML is known, so nothing can grow or be fetched.
export interface El { n: string; a: Record<string, string>; c: El[]; t: string }   // t: the text of a leaf
const CODES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (s: string) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (_, d, x, n) => { const c = d ? Number(d) : parseInt(x, 16); return n ? CODES[n.toLowerCase()]! : c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; });
export function xml(s: string): El {
  const root: El = { n: '', a: {}, c: [], t: '' }, open = [root], tag = /<(?:!--[\s\S]*?-->|\?[\s\S]*?\?>|!\[CDATA\[([\s\S]*?)\]\]>|(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>)/g; let last = 0, n = 0;
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw new Error(BAD);
  for (let m; (m = tag.exec(s));) {
    const top = open.at(-1)!; if (m.index > last && !top.c.length) top.t += plain(s.slice(last, m.index)); last = tag.lastIndex; if (m[1]) top.t += m[1]; if (!m[3]) continue;
    if (m[2]) { if (open.length > 1) open.pop(); continue; }
    if (++n > 2e6 || open.length > 250) throw new Error('This file is too big');
    const e: El = { n: m[3].replace(/^.*:/, ''), a: {}, c: [], t: '' }; for (const x of m[4]!.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) { const v = plain(x[2] ?? x[3] ?? ''); e.a[x[1]!.replace(/^.*:/, '')] ??= v; if (x[1]!.startsWith('r:')) e.a[x[1]!] = v; }   // an id of a slide and its r:id are two things
    top.c.push(e); if (!m[5]) open.push(e);
  }
  return root;
}
export const kid = (e: El | undefined, ...way: string[]): El | undefined => way.reduce<El | undefined>((x, n) => x?.c.find((k) => k.n === n), e);
export const deep = (e: El, n: string): El | undefined => { for (const k of e.c) { if (k.n === n) return k; const d = deep(k, n); if (d) return d; } return undefined; };

// ---- reading
interface R { font?: string; size?: number; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; color?: string; back?: string; caps?: boolean; gone?: boolean; mono?: boolean }
interface P { align?: string; left?: number; before?: number; after?: number; line?: number; exact?: number; tight?: boolean; num?: string; level?: number; fresh?: boolean; rule?: boolean; far?: boolean; out?: number }
const on = (e: El | undefined): boolean | undefined => (e ? !['0', 'false', 'off', 'none'].includes(e.a.val ?? '') : undefined);
const INKS: Record<string, string> = { yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000', white: '#ffffff' };
const hex = (v: string | undefined) => (v && /^[0-9a-f]{6}$/i.test(v) ? `#${v.toLowerCase()}` : undefined), twips = (v: string | undefined) => (v !== undefined && Number.isFinite(parseFloat(v)) ? (/pt$/.test(v) ? parseFloat(v) : parseFloat(v) / 20) : undefined);
const set = <T extends object>(o: T): T => { for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k]; return o; };
export const fontKey = (name: string): string => { const s = name.toLowerCase(); return /courier|consol|mono|menlo/.test(s) ? 'courier' : /times|garamond|cambria|liberation serif|tinos|book antiqua|palatino/.test(s) ? 'times' : /georgia/.test(s) ? 'georgia' : /verdana|tahoma/.test(s) ? 'verdana' : /trebuchet/.test(s) ? 'trebuchet' : 'arial'; };
const mode = <T,>(l: [T, number][], other: T): T => { const n = new Map<T, number>(); for (const [k, w] of l) n.set(k, (n.get(k) ?? 0) + w); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? other; };

export async function readWord(b: Buffer, pictures: Pictures): Promise<Read> {
  const get = unzip(b), part = (n: string) => { const x = get(n); return x ? xml(x.toString('utf8')) : null; }, main = part('word/document.xml'), body = main && kid(main, 'document', 'body'); if (!body) throw new Error(BAD);
  const theme = part('word/theme/theme1.xml'), face = (k: 'majorFont' | 'minorFont') => { const f = theme && deep(theme, k); return f ? kid(f, 'latin')?.a.typeface : undefined; }, major = face('majorFont'), minor = face('minorFont'), left = new Map<string, number>(), lose = (s: string) => { left.set(s, (left.get(s) ?? 0) + 1); };
  const runOf = (e: El | undefined): R => {
    if (!e) return {}; const f = kid(e, 'rFonts'), th = f?.a.asciiTheme ?? f?.a.hAnsiTheme, name = th ? (/^major/.test(th) ? major : minor) : f?.a.ascii ?? f?.a.hAnsi, sz = Number(kid(e, 'sz')?.a.val), u = kid(e, 'u'), hl = kid(e, 'highlight')?.a.val, sh = kid(e, 'shd')?.a.fill, c = kid(e, 'color')?.a.val;
    return set({ font: name ? fontKey(name) : undefined, size: sz > 0 ? sz / 2 : undefined, bold: on(kid(e, 'b')), italic: on(kid(e, 'i')), underline: on(u), strike: on(kid(e, 'strike')) ?? on(kid(e, 'dstrike')), color: c === 'auto' ? '' : hex(c), back: hl ? INKS[hl] ?? '' : hex(sh), caps: on(kid(e, 'caps')), gone: on(kid(e, 'vanish')) });
  };
  const lineOf = (e: El | undefined): P => {
    if (!e) return {}; const s = kid(e, 'spacing')?.a ?? {}, i = kid(e, 'ind')?.a ?? {}, n = kid(e, 'numPr'), jc = kid(e, 'jc')?.a.val, tabs = kid(e, 'tabs'), auto = !s.lineRule || s.lineRule === 'auto', num = Number(s.line), out = kid(e, 'outlineLvl')?.a.val, edge = kid(e, 'pBdr', 'bottom');
    return set({
      align: jc === undefined ? undefined : jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : jc === 'both' || jc === 'distribute' ? 'justify' : '', left: twips(i.left ?? i.start), before: s.beforeAutospacing === '1' ? 0 : twips(s.before), after: s.afterAutospacing === '1' ? 0 : twips(s.after),
      line: num > 0 && auto ? num / 240 : undefined, exact: num > 0 ? (auto ? 0 : num / 20) : undefined, tight: on(kid(e, 'contextualSpacing')), num: kid(n, 'numId')?.a.val, level: n && kid(n, 'ilvl') ? Number(kid(n, 'ilvl')!.a.val) || 0 : undefined, fresh: on(kid(e, 'pageBreakBefore')),
      rule: edge ? !['nil', 'none'].includes(edge.a.val ?? '') : undefined, far: tabs ? tabs.c.some((t) => ['right', 'end'].includes(t.a.val ?? '')) : undefined, out: out !== undefined ? Number(out) : undefined,
    });
  };
  // styles, each with what it stands on
  const sheet = part('word/styles.xml'), styles = new Map<string, El>(), made = new Map<string, { r: R; p: P; name: string }>(), all = kid(sheet ?? undefined, 'styles'); let normal = '';
  for (const s of all?.c ?? []) if (s.n === 'style' && s.a.styleId) { styles.set(s.a.styleId, s); if (s.a.type === 'paragraph' && ['1', 'true'].includes(s.a.default ?? '')) normal = s.a.styleId; }
  const base = { r: { size: 10, font: 'times', ...runOf(kid(all, 'docDefaults', 'rPrDefault', 'rPr')) } as R, p: lineOf(kid(all, 'docDefaults', 'pPrDefault', 'pPr')) };
  const style = (id: string, seen = 0): { r: R; p: P; name: string } => {
    const had = made.get(id); if (had) return had; const s = styles.get(id); if (!s || seen > 20) return { r: {}, p: {}, name: '' };
    const on_ = kid(s, 'basedOn')?.a.val, under = on_ ? style(on_, seen + 1) : { r: {}, p: {} }, own = { r: { ...under.r, ...runOf(kid(s, 'rPr')) }, p: { ...under.p, ...lineOf(kid(s, 'pPr')) }, name: kid(s, 'name')?.a.val ?? id }; made.set(id, own); return own;
  };
  // lists
  const nums = kid(part('word/numbering.xml') ?? undefined, 'numbering'), kinds = new Map<string, El>(), num = new Map<string, El | undefined>(); for (const x of nums?.c ?? []) if (x.n === 'abstractNum') kinds.set(x.a.abstractNumId ?? '', x); for (const x of nums?.c ?? []) if (x.n === 'num') num.set(x.a.numId ?? '', kinds.get(kid(x, 'abstractNumId')?.a.val ?? ''));
  const listOf = (p: P): { list: string; left: number } | null => {
    if (!p.num || p.num === '0') return null; const l = num.get(p.num)?.c.find((x) => x.n === 'lvl' && Number(x.a.ilvl) === (p.level ?? 0)), how = kid(l, 'numFmt')?.a.val, mark = kid(l, 'lvlText')?.a.val ?? ''; if (how === 'none') return null;
    return { list: how && how !== 'bullet' ? 'ordered' : /[\u2610\uf0a8\uf06f]/.test(mark) ? 'unchecked' : /[\u2611\u2612\uf0fe\uf052]/.test(mark) ? 'checked' : 'bullet', left: p.level ?? 0 };
  };
  const rels = new Map((kid(part('word/_rels/document.xml.rels') ?? undefined, 'Relationships')?.c ?? []).map((r) => [r.a.Id ?? '', r.a])), kept = new Map<string, string | null>();
  const picture = async (e: El): Promise<Op | null> => {
    const id = deep(e, 'blip')?.a.embed ?? deep(e, 'imagedata')?.a.id, to = id ? rels.get(id) : undefined; if (!to?.Target || to.TargetMode === 'External') { lose('picture'); return null; }
    const name = to.Target.startsWith('/') ? to.Target.slice(1) : `word/${to.Target}`; if (!kept.has(name)) { const data = kept.size < 200 ? get(name) : null; kept.set(name, data ? await pictures(data).catch(() => null) : null); }
    const image = kept.get(name); if (!image) { lose('picture'); return null; } const wide = Number(deep(e, 'extent')?.a.cx) / 9525, alt = deep(e, 'docPr')?.a.descr;
    return { insert: { image }, attributes: { ...(wide >= 8 ? { width: String(Math.min(9999, Math.round(wide))) } : {}), ...(alt ? { alt } : {}) } };
  };

  interface Item { ops: { op: Op; r: R }[]; p: P; head: number; style: string; list: { list: string; left: number } | null; page?: true; row?: string; quote?: boolean; code?: boolean; size: number }
  const items: Item[] = []; let field: { at: number; code: string; url: string | null }[] = [], rows = 0;
  const walk = async (p: El, row?: string): Promise<void> => {
    const pPr = kid(p, 'pPr'), id = kid(pPr, 'pStyle')?.a.val ?? normal, st = style(id), P: P = { ...base.p, ...st.p, ...lineOf(pPr) }, head = /^heading ([1-6])$/i.exec(st.name)?.[1] ?? (/^title$/i.test(st.name) ? 1 : P.out !== undefined && P.out < 6 ? P.out + 1 : 0), whole: R = { ...base.r, ...st.r };
    const fresh = (): Item => ({ ops: [], p: P, head: Number(head), style: id, list: listOf(P), ...(row ? { row } : {}), quote: /quote/i.test(st.name), code: /^(code|html preformatted|source code|preformatted text)/i.test(st.name), size: whole.size! }); let it = fresh(), broke = false;   // broke: a page break stood in it, and what is left may be nothing
    if (P.fresh && !row && items.length) items.push({ ...fresh(), page: true });
    const inner = async (e: El, to: string | null): Promise<void> => {
      for (const x of e.c) {
        if (x.n === 'r') {
          const pr = kid(x, 'rPr'), cs = kid(pr, 'rStyle')?.a.val, own = { ...whole, ...(cs ? style(cs).r : {}), ...runOf(pr) }, url = to ?? field.findLast((f) => f.at === 1 && f.url)?.url ?? null, r: R = url ? { ...own, color: own.color, underline: false } : own; if (cs && /code|verbatim|preformatted/i.test(style(cs).name)) r.mono = true;
          const say = (s: string) => { if (s && !own.gone && !field.some((f) => f.at === 0)) it.ops.push({ op: { insert: own.caps ? s.toUpperCase() : s, ...(url ? { attributes: { link: url } } : {}) }, r }); };
          for (const y of x.c) {
            if (y.n === 't') say(y.t); else if (y.n === 'tab' || y.n === 'ptab') { if (P.far || y.a.alignment === 'right') it.ops.push({ op: { insert: { tab: 'right' } }, r }); else say('\t'); } else if (y.n === 'noBreakHyphen') say('\u2011'); else if (y.n === 'softHyphen') say('\u00ad');
            else if (y.n === 'br' || y.n === 'cr') { if (y.a.type === 'page' && !row) { if (it.ops.length) items.push(it); items.push({ ...fresh(), page: true }); it = fresh(); broke = true; } else if (row) say(' '); else { items.push({ ...it, p: { ...it.p, after: 0 } }); it = { ...fresh(), p: { ...P, before: 0 }, list: null }; } }
            else if (y.n === 'fldChar') { if (y.a.fldCharType === 'begin') field.push({ at: 0, code: '', url: null }); else if (y.a.fldCharType === 'end') field.pop(); else { const f = field.at(-1); if (f) { f.at = 1; f.url = link(/HYPERLINK\s+"([^"]+)"/.exec(f.code)?.[1]); } } }
            else if (y.n === 'instrText') { const f = field.at(-1); if (f && f.code.length < 4000) f.code += y.t; }
            else if (y.n === 'sym') say(String.fromCharCode(parseInt(y.a.char ?? '20', 16)).replace(/[\uf000-\uf0ff]/g, '\u2022'));
            else if (y.n === 'drawing' || y.n === 'pict' || y.n === 'object') await seen(y, it);
            else if (y.n === 'AlternateContent') { const c = kid(y, 'Choice') ?? kid(y, 'Fallback'); if (c) await seen(c, it); }
            else if (y.n === 'footnoteReference' || y.n === 'endnoteReference') lose('footnote'); else if (y.n === 'commentReference') lose('comment');
          }
        } else if (x.n === 'hyperlink') await inner(x, link(rels.get(x.a.id ?? '')?.Target) ?? to); else if (x.n === 'del' || x.n === 'moveFrom') continue; else if (x.n === 'oMath' || x.n === 'oMathPara') lose('formula'); else if (x.n !== 'pPr') await inner(x, to);
      }
    };
    const seen = async (e: El, into: Item) => { if (deep(e, 'blip') || deep(e, 'imagedata')) { const op = await picture(e); if (op) into.ops.push({ op, r: {} }); } const box = deep(e, 'txbxContent'); if (box) { lose('text box'); for (const q of box.c) if (q.n === 'p') { const n = items.length; await walk(q); boxes.push(...items.splice(n)); } } }, boxes: Item[] = [];
    await inner(p, null); if (it.ops.length || !items.at(-1)?.page || !broke) items.push(it); items.push(...boxes); const sect = kid(pPr, 'sectPr'); if (sect && kid(sect, 'type')?.a.val !== 'continuous') items.push({ ...fresh(), page: true });
  };
  const table = async (t: El) => {
    if (items.at(-1)?.row) items.push({ ops: [], p: {}, head: 0, style: '', list: null, size: 11 });   // two tables are not one
    const cells = (e: El, n: string): El[] => e.c.flatMap((x) => (x.n === n ? [x] : x.n === 'sdt' ? cells(kid(x, 'sdtContent') ?? x, n) : []));
    const each = async (e: El, row: string): Promise<void> => { for (const x of e.c) if (x.n === 'p') await walk(x, row); else if (['sdt', 'sdtContent', 'tbl', 'tr', 'tc'].includes(x.n)) await each(x, row); };
    for (const r of cells(t, 'tr')) { const id = `w${++rows}`; for (const c of cells(r, 'tc')) { const n = items.length; await each(c, id); const got = items.splice(n).filter((x, i, l) => x.ops.length || l.length === 1); items.push(got.reduce<Item>((a, x, i) => ({ ...a, ...(i ? {} : x), list: null, head: 0, ops: [...a.ops, ...(i ? [{ op: { insert: ' ' }, r: x.ops[0]!.r }] : []), ...x.ops] }), { ops: [], p: {}, head: 0, style: '', list: null, row: id, size: 11 })); } }
  };
  const blocks = async (e: El): Promise<void> => { for (const x of e.c) if (x.n === 'p') await walk(x); else if (x.n === 'tbl') await table(x); else if (['sdt', 'sdtContent', 'ins', 'moveTo', 'customXml', 'smartTag'].includes(x.n)) await blocks(x); };
  await blocks(body); const sect = kid(body, 'sectPr'), size = kid(sect, 'pgSz')?.a, m = kid(sect, 'pgMar')?.a ?? {};
  for (const [k, what] of [['headerReference', 'header'], ['footerReference', 'footer']] as const) for (const r of sect?.c.filter((x) => x.n === k) ?? []) { const t = rels.get(r.a.id ?? '')?.Target, h = t && part(`word/${t}`); if (h && /\S/.test(words(h))) { left.set(what, 1); } }

  // The look is what most of the letters wear; the rest stands on the words themselves.
  const long = (i: Item) => i.ops.reduce((n, o) => n + (typeof o.op.insert === 'string' ? o.op.insert.length : 0), 0), text = items.filter((i) => !i.page && !i.head && long(i)), letters = text.flatMap((i) => i.ops.filter((o) => typeof o.op.insert === 'string').map((o) => [o, (o.op.insert as string).length] as const)), nat = style(normal), body0 = { ...base.r, ...nat.r };
  const font = mode(letters.map(([o, n]) => [o.r.font ?? 'arial', n]), body0.font!), points = mode(letters.map(([o, n]) => [o.r.size ?? 11, n]), body0.size!), tall = FONTS[font]!.tall;
  const line = mode(text.map((i) => [i.p.exact ? Math.round(i.p.exact / i.size * 100) / 100 : Math.round((i.p.line ?? 1) * tall * 100) / 100, 1 + long(i) / 90 | 0]), Math.round((nat.p.line ?? base.p.line ?? 1) * tall * 100) / 100);
  // Word adds the space under one line to that above the next; here the space under a line is all of it.
  const gaps = items.map((i, n) => { const next = items[n + 1]; if (!next || next.page || i.page) return null;   // nothing comes under it here
    const same = i.style === next.style; return Math.round(((i.p.tight && same ? 0 : i.p.after ?? 0) + (next.p.tight && same ? 0 : next.p.before ?? 0)) * 10) / 10; });
  const inside = (n: number) => !!items[n]!.list && !!items[n + 1]?.list, free = items.flatMap((i, n) => (i.row || gaps[n] === null || inside(n) ? [] : [[gaps[n]!, 1] as [number, number]])), ends = items.flatMap((i, n) => (i.list && !inside(n) && gaps[n] !== null ? [gaps[n]!] : []));
  const gap = Math.min(40, mode(free, nat.p.after ?? 0), ...ends), near = (v: string | undefined, other: number) => Math.min(180, Math.max(18, twips(v) ?? other)), wide = twips(size?.w) ?? 612;
  const look: Look = { font, size: points, line, gap, head: 'large', paper: Math.abs(wide - 595) < 5 ? 'a4' : 'letter', margin: [near(m.top, 72), near(m.right ?? m.end, 72), near(m.bottom, 72), near(m.left ?? m.start, 72)] };
  const heads = items.filter((i) => i.head); if (heads.length && heads.every((i) => i.size === points)) look.head = 'plain';

  const ops: Op[] = [], pt = (n: number) => `${Math.max(0, Math.round(n * 10) / 10)}pt`;
  for (const [n, i] of items.entries()) {
    if (i.page) { ops.push({ insert: { page: true } }); continue; }
    const code = i.code && !i.row, usual = i.head ? headSize(look, i.head) : points;
    for (const { op, r } of i.ops) {
      if (typeof op.insert !== 'string' || code) { ops.push(op); continue; } const a: Record<string, unknown> = { ...op.attributes };
      for (const k of ['italic', 'underline', 'strike'] as const) if (r[k]) a[k] = true; if (r.bold && !i.head) a.bold = true; if (r.mono) a.code = true; else if (r.font && r.font !== font) a.font = r.font;
      if (r.size && r.size !== usual) a.size = pt(r.size); if (r.color && r.color !== '#000000' && !a.link) a.color = r.color; if (r.back && r.back !== '#ffffff') a.background = r.back; ops.push({ insert: op.insert, attributes: a });
    }
    const a: Record<string, unknown> = {}; if (i.p.align) a.align = i.p.align; if (i.row) a.table = i.row; else if (code) a['code-block'] = true; else {
      if (i.list) { a.list = i.list.list; if (i.list.left) a.indent = Math.min(8, i.list.left); } else { if (i.head) a.header = i.head; else if (i.quote) a.blockquote = true; const d = Math.min(8, Math.round((i.p.left ?? 0) / 36)); if (d && !i.quote) a.indent = d; }
      const g = gaps[n]!; if (g !== null && g !== (inside(n) ? 0 : gap)) a.after = pt(g); if (!n && i.p.before) a.before = pt(i.p.before); if (i.p.rule) a.rule = 'under';
    }
    ops.push({ insert: '\n', attributes: a });
  }
  const title = kid(part('docProps/core.xml') ?? undefined, 'coreProperties', 'title')?.t.trim();
  return { delta: clean(ops), look, left: [...left].map(([k, n]) => (n > 1 ? `${n} ${k === 'text box' ? 'text boxes' : `${k}s`}` : k)), ...(title ? { title } : {}) };
}
const words = (e: El): string => (e.n === 't' ? e.t : '') + e.c.map(words).join('');

// ---- writing
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!), tw = (pt: number) => Math.round(pt * 20);
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"', TOP = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', KIND = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export interface Shot { data: Buffer; ext: string; w: number; h: number }   // a picture and its size in pixels
export function writeWord(d: { title: string; look: Look; delta: Op[] }, shots: Map<string, Shot>): Buffer {
  const l = d.look, all = lines(d.delta), wide = PAPER[l.paper][0] - l.margin[1] - l.margin[3], face = (k: string) => `<w:rFonts w:ascii="${FONTS[k]!.name}" w:hAnsi="${FONTS[k]!.name}" w:cs="${FONTS[k]!.name}"/>`, rels: string[] = [], urls = new Map<string, string>(), pics = new Map<string, string>(); let shotNo = 0;
  const rel = (type: string, to: string, out = false) => { const id = `rId${rels.length + 10}`; rels.push(`<Relationship Id="${id}" Type="${KIND}/${type}" Target="${esc(to)}"${out ? ' TargetMode="External"' : ''}/>`); return id; };
  const run = ({ insert, a }: Run, code = false): string => {
    // the order of these is Word's own
    const pr = [a.link ? '<w:rStyle w:val="Hyperlink"/>' : a.code && !code && '<w:rStyle w:val="InlineCode"/>', (code || a.code) ? face('courier') : a.font && face(a.font), a.bold && '<w:b/>', a.italic && '<w:i/>', a.strike && '<w:strike/>', a.color && `<w:color w:val="${a.color.slice(1)}"/>`, a.size && `<w:sz w:val="${parseFloat(a.size) * 2}"/><w:szCs w:val="${parseFloat(a.size) * 2}"/>`, a.underline && '<w:u w:val="single"/>', a.background && `<w:shd w:val="clear" w:color="auto" w:fill="${a.background.slice(1)}"/>`].filter(Boolean).join(''), as = pr ? `<w:rPr>${pr}</w:rPr>` : '';
    let s = '';
    if (typeof insert === 'string') s = `<w:r>${as}${insert.split('\t').map((x) => (x ? `<w:t xml:space="preserve">${esc(x)}</w:t>` : '')).join('<w:tab/>')}</w:r>`;
    else if ('tab' in insert) s = '<w:r><w:tab/></w:r>';
    else if ('image' in insert) {
      const p = shots.get(insert.image); if (!p) return ''; let id = pics.get(insert.image); if (!id) pics.set(insert.image, id = rel('image', `media/${insert.image.slice(0, 16)}.${p.ext}`)); const n = ++shotNo, w0 = Math.min(wide, a.width ? a.width * 0.75 : p.w * 0.75), cx = Math.round(w0 * 12700), cy = Math.max(1, Math.round(cx * p.h / p.w));
      s = `<w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${esc(a.alt ?? '')}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    }
    if (a.link && s) { let id = urls.get(a.link); if (!id) urls.set(a.link, id = rel('hyperlink', a.link, true)); s = `<w:hyperlink r:id="${id}">${s}</w:hyperlink>`; }
    return s;
  };
  // each numbered list counts for itself
  let lists = 3, now = 0; const starts: number[] = [], numOf = new Map<Line, number>(); for (const x of all) { const { a } = x; if (!a.list) { if (!a.blockquote && !a['code-block'] && !a.table) now = 0; continue; } if (a.list === 'ordered') { if (!now) starts.push(now = ++lists); numOf.set(x, now); } else numOf.set(x, a.list === 'bullet' ? 1 : a.list === 'checked' ? 2 : 3); }
  const line = (l0: Line, after: number, cell = false): string => {
    const { a } = l0, far = l0.runs.some((r) => typeof r.insert === 'object' && 'tab' in r.insert), st = a.header ? `Heading${a.header}` : a.blockquote ? 'Quote' : a['code-block'] ? 'Code' : a.list ? 'ListParagraph' : '';
    const pr = [st && `<w:pStyle w:val="${st}"/>`, a.list && `<w:numPr><w:ilvl w:val="${a.indent ?? 0}"/><w:numId w:val="${numOf.get(l0)}"/></w:numPr>`, a.rule && '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="auto"/></w:pBdr>', far && `<w:tabs><w:tab w:val="right" w:pos="${tw(wide)}"/></w:tabs>`, `<w:spacing w:before="${l0 === all[0] && a.before ? tw(parseFloat(a.before)) : 0}" w:after="${cell ? 0 : tw(after)}"/>`, a.indent && !a.list && `<w:ind w:left="${720 * a.indent}"/>`, a.align && `<w:jc w:val="${a.align === 'justify' ? 'both' : a.align}"/>`].filter(Boolean).join('');
    return `<w:p><w:pPr>${pr}</w:pPr>${l0.runs.map((r) => run(r, !!a['code-block'])).join('')}</w:p>`;
  };
  const gap = spaces(all, l), out: string[] = []; let n = 0;
  for (const p of parts(all)) {
    if ('rows' in p) {
      const cols = Math.max(...p.rows.map((r) => r.length)), w = Math.round(tw(wide) / cols); n += p.rows.flat().length;
      out.push(`<w:tbl><w:tblPr><w:tblW w:w="${w * cols}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="C9C9C9"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>${p.rows.map((r) => `<w:tr>${Array.from({ length: cols }, (_, i) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${r[i] ? line(r[i]!, 0, true) : '<w:p/>'}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`);
      if (n >= all.length) out.push('<w:p/>'); continue;
    }
    out.push(p.line.page ? '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>' : line(p.line, gap[n]!)); n++;
  }
  const [pw, ph] = PAPER[l.paper], half = (k: number) => Math.round(k * 2), single = Math.round(l.line / FONTS[l.font]!.tall * 240);
  const styles = `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr>${face(l.font)}<w:sz w:val="${half(l.size)}"/><w:szCs w:val="${half(l.size)}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="${tw(l.gap)}" w:line="${single}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[1, 2, 3, 4, 5, 6].map((k) => `<w:style w:type="paragraph" w:styleId="Heading${k}"><w:name w:val="heading ${k}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="${k - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${half(headSize(l, k))}"/><w:szCs w:val="${half(headSize(l, k))}"/></w:rPr></w:style>`).join('')}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="16" w:space="10" w:color="C9C9C9"/></w:pBdr><w:ind w:left="240"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F3F3F1"/></w:pPr><w:rPr>${face('courier')}</w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/></w:style><w:style w:type="character" w:styleId="InlineCode"><w:name w:val="Inline Code"/><w:rPr>${face('courier')}</w:rPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0B57D0"/><w:u w:val="single"/></w:rPr></w:style></w:styles>`;
  const levels = (mark: (k: number) => [string, string]) => Array.from({ length: 9 }, (_, k) => { const [how, t] = mark(k); return `<w:lvl w:ilvl="${k}"><w:start w:val="1"/><w:numFmt w:val="${how}"/><w:lvlText w:val="${t}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (k + 1)}" w:hanging="360"/></w:pPr></w:lvl>`; }).join(''), kinds: ((k: number) => [string, string])[] = [() => ['bullet', '\u2022'], () => ['bullet', '\u2611'], () => ['bullet', '\u2610'], (k) => [['decimal', 'lowerLetter', 'lowerRoman'][k % 3]!, `%${k + 1}.`]];
  const numbering = `<w:numbering ${NS}>${kinds.map((k, i) => `<w:abstractNum w:abstractNumId="${i}"><w:multiLevelType w:val="hybridMultilevel"/>${levels(k)}</w:abstractNum>`).join('')}${[1, 2, 3].map((i) => `<w:num w:numId="${i}"><w:abstractNumId w:val="${i - 1}"/></w:num>`).join('')}${starts.map((i) => `<w:num w:numId="${i}"><w:abstractNumId w:val="3"/>${Array.from({ length: 9 }, (_, k) => `<w:lvlOverride w:ilvl="${k}"><w:startOverride w:val="1"/></w:lvlOverride>`).join('')}</w:num>`).join('')}</w:numbering>`;
  const doc = `<w:document ${NS}><w:body>${out.join('')}<w:sectPr><w:pgSz w:w="${tw(pw)}" w:h="${tw(ph)}"/><w:pgMar w:top="${tw(l.margin[0])}" w:right="${tw(l.margin[1])}" w:bottom="${tw(l.margin[2])}" w:left="${tw(l.margin[3])}" w:header="${tw(Math.min(36, l.margin[0]))}" w:footer="${tw(Math.min(36, l.margin[2]))}" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml', exts = [...new Set([...pics.keys()].map((k) => shots.get(k)!.ext))];
  return zip([
    ['[Content_Types].xml', `${TOP}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${exts.map((e) => `<Default Extension="${e}" ContentType="image/${e}"/>`).join('')}<Override PartName="/word/document.xml" ContentType="${type}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${type}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${type}.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ['_rels/.rels', `${TOP}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${KIND}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', `${TOP}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(d.title)}</dc:title></cp:coreProperties>`],
    ['word/_rels/document.xml.rels', `${TOP}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${KIND}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${KIND}/numbering" Target="numbering.xml"/>${rels.join('')}</Relationships>`],
    ['word/document.xml', TOP + doc], ['word/styles.xml', TOP + styles], ['word/numbering.xml', TOP + numbering], ...[...pics.keys()].map((k): [string, Buffer] => [`word/media/${k.slice(0, 16)}.${shots.get(k)!.ext}`, shots.get(k)!.data]),
  ]);
}

// The space under each line, in points, as the window shows it: of what one line has below and the next above, the larger; between the points of a list none.
export function spaces(all: Line[], l: Look): number[] {
  const kind = (x: Line) => (x.page ? 'page' : x.a.table ? 'table' : x.a['code-block'] ? 'code' : x.a.list ? 'list' : 'p');
  return all.map((x, i) => {
    const next = all[i + 1], k = kind(x), on_ = !!next && kind(next) === k; if (k === 'page' || !next || next.page) return 0; if (on_ && (k === 'table' || k === 'code')) return 0;
    const own = x.a.after ? parseFloat(x.a.after) : on_ && k === 'list' ? 0 : l.gap, under = k === 'list' && !on_ ? Math.max(own, l.gap) : k === 'table' || k === 'code' ? l.gap : own;
    return Math.max(under, next.a.before && !next.a.table && !next.a['code-block'] ? parseFloat(next.a.before) : 0);
  });
}
