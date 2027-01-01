// What a document of Docs is made of, for the desk and the page alike: a list of Quill inserts that only holds what stands here.
// Whatever comes in, from a page, a file or an agent, goes through clean(). It is never kept as HTML.
export interface Op { insert: string | { image: string } | { page: true } | { tab: 'right' }; attributes?: Record<string, unknown> }
export interface Look { font: string; size: number; line: number; gap: number; head: 'large' | 'plain'; paper: 'letter' | 'a4'; margin: [number, number, number, number] }   // points; line: times the letter size; gap: under a paragraph; margin: top, right, bottom, left

// key: what a document keeps. tall: how high Word's single line is, in letter sizes.
export const FONTS: Record<string, { name: string; css: string; tall: number }> = {
  arial: { name: 'Arial', css: 'Arial, Helvetica, sans-serif', tall: 1.15 },
  times: { name: 'Times New Roman', css: '"Times New Roman", Times, serif', tall: 1.15 },
  georgia: { name: 'Georgia', css: 'Georgia, serif', tall: 1.136 },
  verdana: { name: 'Verdana', css: 'Verdana, sans-serif', tall: 1.215 },
  trebuchet: { name: 'Trebuchet MS', css: '"Trebuchet MS", sans-serif', tall: 1.161 },
  courier: { name: 'Courier New', css: '"Courier New", Courier, monospace', tall: 1.133 },
};
export const LOOK: Look = { font: 'arial', size: 11, line: 1.4, gap: 6, head: 'large', paper: 'letter', margin: [72, 72, 72, 72] };
export const PAPER = { letter: [612, 792], a4: [595, 842] } as const;
const HEADS = [0, 2, 1.5, 1.25, 1.1, 1, 1];
export const headSize = (l: Look, n: number): number => (l.head === 'plain' ? l.size : Math.round(l.size * (HEADS[n] ?? 1) * 2) / 2);
const num = (v: unknown, low: number, high: number, other: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, Math.round(v * 1000) / 1000)) : other);
export function cleanLook(v: unknown): Look {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, m = Array.isArray(o.margin) ? o.margin : [];
  return {
    font: typeof o.font === 'string' && Object.hasOwn(FONTS, o.font) ? o.font : LOOK.font, size: num(o.size, 6, 40, LOOK.size), line: num(o.line, 0.8, 3, LOOK.line), gap: num(o.gap, 0, 40, LOOK.gap),
    head: o.head === 'plain' ? 'plain' : 'large', paper: o.paper === 'a4' ? 'a4' : 'letter', margin: [0, 1, 2, 3].map((i) => num(m[i], 18, 180, 72)) as Look['margin'],
  };
}

export const PIC = /^[0-9a-f]{64}$/;   // a picture is named by its bytes
export const picUrl = (id: string): string => `/live/docs?pic=${id}`;
// A link only goes to the web or to a mail address. null: no link.
export function link(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 2000) return null;
  const s = v.trim(); let u: URL;
  try { u = new URL(s); } catch { return null; }
  return ['https:', 'http:', 'mailto:'].includes(u.protocol) && !/[\s<>"\u0000-\u001f]/.test(s) ? s : null;
}
export function color(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  return /^#[0-9a-f]{3}$/.test(s) ? `#${[...s.slice(1)].map((c) => c + c).join('')}` : null;
}
const yes = (v: unknown) => (v === true ? true : null), one = (...l: string[]) => (v: unknown) => (typeof v === 'string' && l.includes(v) ? v : null);
const points = (low: number, high: number) => (v: unknown) => { const m = typeof v === 'string' ? /^(\d{1,3}(?:\.\d)?)pt$/.exec(v) : null; return m && Number(m[1]) >= low && Number(m[1]) <= high ? `${Number(m[1])}pt` : null; };
const whole = (high: number) => (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= high ? v : null);
type Check = (v: unknown) => unknown;
const INLINE: Record<string, Check> = { background: color, bold: yes, code: yes, color, font: (v) => (typeof v === 'string' && Object.hasOwn(FONTS, v) ? v : null), italic: yes, link, size: points(5, 96), strike: yes, underline: yes };
const BLOCK: Record<string, Check> = {
  after: points(0, 200), align: one('center', 'right', 'justify'), before: points(0, 200), blockquote: yes, 'code-block': (v) => (v ? true : null), header: whole(6), indent: whole(8),
  list: one('ordered', 'bullet', 'checked', 'unchecked'), rule: one('under'), table: (v) => ((typeof v === 'string' || typeof v === 'number') && /^[\w-]{1,24}$/.test(String(v)) ? String(v) : null),
};
const PICTURE: Record<string, Check> = { alt: (v) => (typeof v === 'string' && v ? v.replace(/[\u0000-\u001f]/g, ' ').slice(0, 500) : null), link, width: (v) => (/^\d{1,4}$/.test(String(v)) && Number(v) >= 8 ? String(Number(v)) : null) };
const KINDS = ['table', 'code-block', 'list', 'header', 'blockquote'];   // a line is one of these
const keep = (from: unknown, checks: Record<string, Check>): Record<string, unknown> => {
  const out: Record<string, unknown> = {}, o = (from && typeof from === 'object' ? from : {}) as Record<string, unknown>;
  for (const [k, ok] of Object.entries(checks)) { const v = Object.hasOwn(o, k) ? ok(o[k]) : null; if (v !== null) out[k] = v; }
  return out;
};
const lineOf = (from: unknown) => { const a = keep(from, BLOCK), kind = KINDS.find((k) => k in a); for (const k of KINDS) if (k !== kind) delete a[k]; return a; };
export const LONG = 2e6;   // letters

// The same document, holding only what is allowed, always in the same form, and always with an end of line at its end. What is no list of inserts is refused.
export function clean(v: unknown): Op[] {
  const from = Array.isArray(v) ? v : (v as { ops?: unknown } | null)?.ops;
  if (!Array.isArray(from)) throw new Error('no document');
  const out: Op[] = []; let long = 0, last = '';
  const add = (insert: Op['insert'], attributes: Record<string, unknown>) => {
    const is = JSON.stringify(attributes), before = out.at(-1);
    long += typeof insert === 'string' ? insert.length : 1; if (long > LONG) throw new Error('This document is too long');
    if (typeof insert === 'string' && before && typeof before.insert === 'string' && is === last) before.insert += insert;
    else out.push(is === '{}' ? { insert } : { insert, attributes });
    last = is;
  };
  for (const op of from) {
    if (!op || typeof op !== 'object' || !('insert' in op)) throw new Error('no document');
    const { insert, attributes } = op as { insert: unknown; attributes?: unknown };
    if (typeof insert === 'string') {
      const text = insert.replace(/\r\n?|[\u2028\u2029\u000b\u000c]/g, '\n').replace(/[\u0000-\u0008\u000e-\u001f\u007f\ufeff]/g, '').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd');
      const inline = keep(attributes, INLINE), line = text.includes('\n') ? lineOf(attributes) : {};
      for (const part of text.split(/(\n+)/)) if (part) add(part, part[0] === '\n' ? line : inline);
    } else if (insert && typeof insert === 'object') {
      const o = insert as Record<string, unknown>;
      if (Object.hasOwn(o, 'image') && typeof o.image === 'string' && PIC.test(o.image)) add({ image: o.image }, keep(attributes, PICTURE));
      else if (o.page === true) { const b = out.at(-1); if (b && !(typeof b.insert === 'string' ? b.insert.endsWith('\n') : 'page' in b.insert)) add('\n', {}); add({ page: true }, {}); }
      else if (o.tab === 'right') add({ tab: 'right' }, {});
    }   // anything else a program put in is left out
  }
  const end = out.at(-1);
  if (!end || typeof end.insert !== 'string' || !end.insert.endsWith('\n')) add('\n', {});
  return out;
}

export interface Run { insert: Op['insert']; a: Record<string, any> }
export interface Line { runs: Run[]; a: Record<string, any>; page?: true }   // page: a page break stands here, and nothing else
export function lines(ops: Op[]): Line[] {
  const out: Line[] = []; let runs: Run[] = [];
  for (const { insert, attributes: a = {} } of ops) {
    if (typeof insert !== 'string') { if ('page' in insert) out.push({ runs: [], a: {}, page: true }); else runs.push({ insert, a }); continue; }
    for (const [i, part] of insert.split('\n').entries()) { if (i) { out.push({ runs, a }); runs = []; } if (part) runs.push({ insert: part, a }); }
  }
  if (runs.length) out.push({ runs, a: {} });
  return out;
}
export const lineText = (l: Line): string => l.runs.map((r) => (typeof r.insert === 'string' ? r.insert : 'tab' in r.insert ? '\t' : '')).join('');
// The letters as Quill counts them: a picture or a tab is one.
export const letters = (ops: Op[]): string => ops.map((x) => (typeof x.insert === 'string' ? x.insert : '\ufffc')).join('');
export const text = (ops: Op[]): string => lines(ops).map(lineText).join('\n');
export const words = (s: string): number => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
export const picsOf = (ops: Op[]): string[] => [...new Set(ops.flatMap((o) => (typeof o.insert === 'object' && 'image' in o.insert ? [o.insert.image] : [])))];

// The lines of a table stand together: each line is a cell, and the cells with the same name are one row.
export type Part = { line: Line } | { rows: Line[][] };
export function parts(all: Line[]): Part[] {
  const out: Part[] = [];
  for (const line of all) {
    const row = line.a.table as string | undefined, last = out.at(-1);
    if (!row) { out.push({ line }); continue; }
    if (!last || !('rows' in last)) out.push({ rows: [[line]] });
    else if (last.rows.at(-1)![0]!.a.table === row) last.rows.at(-1)!.push(line);
    else last.rows.push([line]);
  }
  return out;
}

// For the clipboard: HTML that other programs read. Every word is escaped, and nothing is in it that clean() did not let through. pic: a picture's address, '' leaves it out.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function html(ops: Op[], pic: (id: string) => string = () => ''): string {
  const run = ({ insert, a }: Run): string => {
    let s = '';
    if (typeof insert !== 'string') {
      if ('tab' in insert) return '<span style="white-space:pre">\t</span>';
      const src = 'image' in insert ? pic(insert.image) : ''; if (!src) return '';
      s = `<img src="${esc(src)}"${a.width ? ` width="${a.width}"` : ''} alt="${esc(a.alt ?? '')}">`;
    } else {
      s = esc(insert).replace(/ {2}/g, ' &nbsp;');
      for (const [k, t] of [['code', 'code'], ['bold', 'strong'], ['italic', 'em'], ['underline', 'u'], ['strike', 's']] as const) if (a[k]) s = `<${t}>${s}</${t}>`;
      const css = [a.color && `color:${a.color}`, a.background && `background-color:${a.background}`, a.size && `font-size:${a.size}`, a.font && `font-family:${FONTS[a.font]!.css.replace(/"/g, "'")}`].filter(Boolean).join(';');
      if (css) s = `<span style="${css}">${s}</span>`;
    }
    return a.link ? `<a href="${esc(a.link)}">${s}</a>` : s;
  };
  const inner = (l: Line) => l.runs.map(run).join('') || '<br>', out: string[] = [], open: string[] = [];
  const shut = (to = 0) => { while (open.length > to) out.push(`</li></${open.pop()}>`); };
  for (const p of parts(lines(ops))) {
    if ('rows' in p) { shut(); out.push(`<table border="1" style="border-collapse:collapse">${p.rows.map((r) => `<tr>${r.map((c) => `<td>${inner(c)}</td>`).join('')}</tr>`).join('')}</table>`); continue; }
    const { a } = p.line, style = a.align ? ` style="text-align:${a.align}"` : '';
    if (a.list) {
      const deep = (a.indent ?? 0) + 1, tag = a.list === 'ordered' ? 'ol' : 'ul', box = a.list === 'checked' ? '\u2611 ' : a.list === 'unchecked' ? '\u2610 ' : '';
      shut(deep); if (open.length === deep && open.at(-1) !== tag) shut(deep - 1);
      if (open.length === deep) out.push('</li>');
      while (open.length < deep) { open.push(tag); out.push(`<${tag}>${open.length < deep ? '<li>' : ''}`); }
      out.push(`<li${style}>${box}${inner(p.line)}`); continue;
    }
    shut();
    if (p.line.page) out.push('<br style="page-break-before:always">');
    else if (a['code-block']) { const s = esc(lineText(p.line)), was = out.at(-1); if (was?.startsWith('<pre>')) out[out.length - 1] = `${was.slice(0, -6)}\n${s}</pre>`; else out.push(`<pre>${s}</pre>`); }
    else if (a.rule && !p.line.runs.length) out.push('<hr>');
    else { const t = a.header ? `h${a.header}` : 'p', s = `<${t}${style}>${inner(p.line)}</${t}>`; out.push(a.blockquote ? `<blockquote>${s}</blockquote>` : s); }
  }
  shut();
  return out.join('');
}
