// Markdown to a document and back. Reading is marked's lexer: only its list of words is used, never HTML that it makes. What Markdown has no word for (fonts, colours, alignment) is left out on the way to it.
import { lexer } from '../client/vendor/render/marked.js';
import { clean, lines, lineText, link, parts } from '../client/docs-core.ts';
import type { Line, Op, Run } from '../client/docs-core.ts';

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '\u2013', mdash: '\u2014', hellip: '\u2026', copy: '\u00a9', bull: '\u2022', middot: '\u00b7', rsquo: '\u2019', lsquo: '\u2018', rdquo: '\u201d', ldquo: '\u201c' };
export const unescape = (s: string): string => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(\w{2,8}));/gi, (all, d, x, n) => { const c = d ? Number(d) : x ? parseInt(x, 16) : 0; return n ? NAMED[n] ?? all : c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; });
const TAGS: Record<string, string> = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', u: 'underline', s: 'strike', del: 'strike', code: 'code' };

export function fromMarkdown(md: string): Op[] {
  const out: Op[] = []; let table = 0;
  const put = (s: string, a: object) => { if (s) out.push({ insert: s, attributes: { ...a } }); }, end = (a: object = {}) => { out.push({ insert: '\n', attributes: { ...a } }); };
  // the words of one line. br: what a break in it becomes; line: the block it stands in, so that a break begins another one of the same kind
  const words = (l: any[] | undefined, a: Record<string, unknown>, br: () => void) => {
    let on = { ...a };
    for (const t of l ?? []) {
      if (t.type === 'strong') words(t.tokens, { ...on, bold: true }, br); else if (t.type === 'em') words(t.tokens, { ...on, italic: true }, br); else if (t.type === 'del') words(t.tokens, { ...on, strike: true }, br);
      else if (t.type === 'codespan') put(t.text, { ...on, code: true }); else if (t.type === 'br') br();
      else if (t.type === 'link') { const to = link(unescape(t.href)); words(t.tokens, to ? { ...on, link: to } : on, br); }
      else if (t.type === 'image') put(t.text, on);   // a picture elsewhere is not fetched: its words stay
      else if (t.type === 'html') { const m = /^<(\/?)(\w+)/.exec(t.raw), k = m && TAGS[m[2]!.toLowerCase()]; if (/^<br/i.test(t.raw)) br(); else if (k) { on = { ...on, [k]: !m![1] }; if (m![1]) delete (on as any)[k]; } }
      else if (t.type === 'checkbox') continue;
      else if (t.tokens) words(t.tokens, on, br);
      else if (typeof t.text === 'string') put(unescape(t.type === 'escape' ? t.text.replace(/&/g, '&amp;') : t.text).replace(/\n/g, ' '), on);
    }
  };
  const blocks = (l: any[], a: Record<string, unknown>) => {
    for (const t of l) {
      const line = (x: object = {}) => { words(t.tokens, {}, () => { end({ ...a, ...x }); }); end({ ...a, ...x }); };
      if (t.type === 'heading') line({ header: t.depth }); else if (t.type === 'paragraph' || t.type === 'text') { if (t.tokens) line(); else { put(unescape(t.text).replace(/\n/g, ' '), {}); end(a); } }
      else if (t.type === 'blockquote') blocks(t.tokens, { ...a, blockquote: true });
      else if (t.type === 'code') for (const s of String(t.text).split('\n')) { put(s, {}); end({ 'code-block': true }); }
      else if (t.type === 'hr') end({ rule: 'under' });
      else if (t.type === 'list') {
        for (const i of t.items) {
          const at = { list: i.task ? (i.checked ? 'checked' : 'unchecked') : t.ordered ? 'ordered' : 'bullet', ...(typeof a.deep === 'number' ? { indent: Math.min(8, a.deep) } : {}) }, deep = (typeof a.deep === 'number' ? a.deep : 0) + 1;
          const own = i.tokens.filter((x: any) => x.type !== 'list' && x.type !== 'space' && x.type !== 'checkbox'), rest = i.tokens.filter((x: any) => x.type === 'list');
          own.forEach((x: any, n: number) => { if (n) put(' ', {}); if (x.tokens) words(x.tokens, {}, () => put(' ', {})); else put(unescape(String(x.text ?? '')).replace(/\n/g, ' '), {}); }); end(at); blocks(rest, { deep });
        }
      } else if (t.type === 'table') for (const row of [t.header, ...t.rows]) { const id = `m${++table}`; for (const c of row) { words(c.tokens, row === t.header ? { bold: true } : {}, () => put(' ', {})); end({ table: id, ...(c.align && c.align !== 'left' ? { align: c.align } : {}) }); } }
      else if (t.type === 'html') { const s = unescape(String(t.text).replace(/<!--[\s\S]*?(-->|$)|<[^>]*>/g, '')).trim(); if (s) for (const x of s.split('\n')) { put(x.trim(), {}); end(a); } else if (/^<!-- page -->/.test(t.raw)) out.push({ insert: { page: true } }); }
    }
  };
  blocks(lexer(md.replace(/^\ufeff/, '').replace(/^---\n[\s\S]*?\n---\n/, '')), {});
  return clean(out);
}

const guard = (s: string) => s.replace(/([\\`*_[\]<~])/g, '\\$1').replace(/&(?=#?\w+;)/g, '\\&');
const run = ({ insert, a }: Run): string => {
  if (typeof insert !== 'string') return 'tab' in insert ? '\t' : 'image' in insert ? `[${a.alt ? guard(a.alt) : 'picture'}]` : '';
  const [, pre, mid, post] = /^(\s*)([\s\S]*?)(\s*)$/.exec(insert)!; if (!mid) return insert;   // a mark must touch the word
  let s = guard(mid); if (a.code) { const t = '`'.repeat(Math.max(0, ...(mid.match(/`+/g) ?? []).map((x) => x.length)) + 1), gap = /^`|`$/.test(mid) ? ' ' : ''; s = `${t}${gap}${mid}${gap}${t}`; }
  if (a.strike) s = `~~${s}~~`; if (a.italic) s = `*${s}*`; if (a.bold) s = `**${s}**`; if (a.link) s = `[${s}](${a.link.replace(/[()]/g, (c: string) => (c === '(' ? '%28' : '%29'))})`;
  return pre + s + post;
};
// Runs next to each other with the same marks are one here: what differs may be a colour, which Markdown does not know.
const joined = (l: Line): string => {
  const out: Run[] = []; for (const r of l.runs) { const { color: _, background: _b, font: _f, size: _s, underline: _u, ...a } = r.a, was = out.at(-1); if (was && typeof r.insert === 'string' && typeof was.insert === 'string' && JSON.stringify(was.a) === JSON.stringify(a)) was.insert += r.insert; else out.push({ insert: r.insert, a }); }
  return out.map(run).join('');
};
// The number of each numbered line, as the window counts: a paragraph or a heading begins anew, and so does what lies deeper than the line before.
export function numbers(all: Line[]): number[] {
  const n = Array<number>(10).fill(0);
  return all.map(({ a }) => { const k = a.list ? a.indent ?? 0 : -1; if (!a.list) { if (!a.blockquote && !a['code-block'] && !a.table) n.fill(0); return 0; } n.fill(0, k + 1); return a.list === 'ordered' ? ++n[k]! : 0; });
}
// A list line that lies more than one step deeper than the line before it would be read as code.
const shallow = (all: Line[]): Line[] => { let was = -1; return all.map((l) => { if (!l.a.list) { was = -1; return l; } const deep = Math.min(l.a.indent ?? 0, was + 1); was = deep; if (deep === (l.a.indent ?? 0)) return l; const { indent: _, ...a } = l.a; return { ...l, a: { ...a, ...(deep ? { indent: deep } : {}) } }; }); };
export function toMarkdown(ops: Op[]): string {
  const all = shallow(lines(ops)), nums = new Map(numbers(all).map((n, i) => [all[i]!, n])), out: string[] = []; let was = '';
  const add = (kind: string, s: string) => { if (out.length && !(kind === was && (kind === 'list' || kind === 'pre' || kind === 'quote'))) out.push(''); if (kind === 'quote' && was === 'quote') out.push('>'); out.push(s); was = kind; }, shut = () => { if (was === 'pre') { out.push('```'); was = 'shut'; } };
  for (const p of parts(all)) {
    if ('rows' in p) {
      shut(); const n = Math.max(...p.rows.map((r) => r.length)), cell = (l?: Line) => (l ? joined(l).replace(/\|/g, '\\|').trim() : ''), row = (r: Line[]) => `| ${Array.from({ length: n }, (_, i) => cell(r[i])).join(' | ')} |`;
      const head = p.rows[0]!.map((l) => ({ ...l, runs: l.runs.map((r) => { const { bold: _, ...a } = r.a; return { ...r, a }; }) }));   // a heading row is bold by itself
      add('table', [row(head), `|${Array.from({ length: n }, (_, i) => ({ center: ' :-: ', right: ' --: ' } as Record<string, string>)[p.rows[0]![i]?.a.align] ?? ' --- ').join('|')}|`, ...p.rows.slice(1).map(row)].join('\n')); continue;
    }
    const l = p.line, { a } = l;
    if (a['code-block']) { if (was !== 'pre') { add('pre', '```'); } out.push(lineText(l)); continue; }
    shut();
    if (l.page) { add('page', '<!-- page -->'); continue; }
    const s = joined(l).trimEnd();
    if (a.list) { add('list', `${'    '.repeat(a.indent ?? 0)}${a.list === 'ordered' ? `${nums.get(l)}. ` : a.list === 'bullet' ? '- ' : a.list === 'checked' ? '- [x] ' : '- [ ] '}${s}`); continue; }
    if (!s) { if (a.rule) add('rule', '---'); continue; }
    const safe = s.replace(/^(\s*)([#>+-]|\d+[.)])(?=\s|$)/, (_, sp, m) => sp + (m.length > 1 ? m.replace(/([.)])$/, '\\$1') : `\\${m}`)).replace(/^(-{3,}|={3,})$/, '\\$1').trimStart();
    if (a.header) add('head', `${'#'.repeat(a.header)} ${safe}`); else if (a.blockquote) add('quote', `> ${safe}`); else add('p', safe); if (a.rule) add('rule', '---');
  }
  shut(); return `${out.join('\n')}\n`;
}
