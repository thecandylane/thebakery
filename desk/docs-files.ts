// Files into documents and documents into files: .docx (docs-word.ts), .md (docs-md.ts), .rtf, .html and .txt here, and the PDF (docs-pdf.jxa).
// textutil and the PDF maker read what came from outside: they have no network, one folder of their own to write in, twenty seconds, and two run at once at the most.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { clean, FONTS, headSize, lines, link, LOOK, PAPER } from '../client/docs-core.ts';
import type { Look, Op } from '../client/docs-core.ts';
import { fromMarkdown, numbers, toMarkdown, unescape } from './docs-md.ts';
import { fontKey, readWord, spaces, writeWord } from './docs-word.ts';
import type { Pictures, Read, Shot } from './docs-word.ts';

let running = 0; const queue: (() => void)[] = [];
async function turn<T>(f: () => Promise<T>): Promise<T> { if (running >= 2) await new Promise<void>((go) => queue.push(go)); else running++; try { return await f(); } finally { const next = queue.shift(); if (next) next(); else running--; } }
// A program of the system in a fence. Inside another fence there can be no second one (71): then that fence holds it.
export const fenced = async (dir: string, cmd: string, args: string[], own = true): Promise<string> => {
  const rules = `(version 1)(allow default)(deny network*)(deny file-write*)(allow file-write* (subpath ${JSON.stringify(dir)}) (literal "/dev/null"))`;
  const r = await new Promise<{ code: number; out: Buffer }>((done) => {
    const p = spawn(own ? '/usr/bin/sandbox-exec' : cmd, own ? ['-p', rules, cmd, ...args] : args, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000, killSignal: 'SIGKILL', env: { PATH: '/usr/bin:/bin', TMPDIR: dir } }), l: Buffer[] = []; let n = 0;
    p.stdout.on('data', (c: Buffer) => { n += c.length; if (n > 4e7) p.kill('SIGKILL'); else l.push(c); }); p.on('error', () => done({ code: -1, out: Buffer.alloc(0) })); p.on('close', (code) => done({ code: code ?? -1, out: Buffer.concat(l) }));
  });
  if (own && r.code === 71) return fenced(dir, cmd, args, false);
  if (r.code !== 0) throw new Error('This file cannot be made'); return r.out.toString('utf8');
};
export const inFolder = <T,>(f: (dir: string) => Promise<T>) => turn(async () => { const dir = await realpath(await mkdtemp(join(tmpdir(), 'docs-'))); try { return await f(dir); } finally { await rm(dir, { recursive: true, force: true }); } });

// ---- in
const VOID = new Set(['br', 'hr', 'img', 'meta', 'link', 'input', 'col', 'wbr', 'source', 'base', 'area', 'embed', 'track', 'param']), SKIP = new Set(['script', 'style', 'template', 'noscript', 'svg', 'head', 'title', 'object', 'iframe', 'select', 'textarea', 'button']);
const MARK: Record<string, string> = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', u: 'underline', ins: 'underline', s: 'strike', strike: 'strike', del: 'strike', code: 'code', kbd: 'code', tt: 'code', samp: 'code' };
const BLOCKS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol', 'blockquote', 'pre', 'table', 'tr', 'section', 'article', 'header', 'footer', 'main', 'aside', 'nav', 'dl', 'dt', 'dd', 'figure', 'figcaption', 'address', 'form', 'hr', 'body']);
const decls = (s: string): Record<string, string> => Object.fromEntries([...s.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)].map((m) => [m[1]!.toLowerCase(), m[2]!.trim()]));
// Reads the words and their structure, one tag after the other. Nothing in it runs and nothing is fetched. own: a page that textutil made, whose sizes, fonts and colours are the file's.
export function fromHtml(page: string, own = false): Read {
  const css = new Map<string, Record<string, string>>(); if (own) for (const m of page.matchAll(/^\s*\w+\.([\w-]+)\s*\{([^}]*)\}/gm)) css.set(m[1]!, decls(m[2]!));
  interface Open { n: string; a: Record<string, unknown>; line: Record<string, unknown> }
  const open: Open[] = [], out: Op[] = [], left = { picture: 0 }; let had = false, cell = '', rows = 0, skip = '';   // had: the line that is being filled has something in it
  const now = () => Object.assign({}, ...open.map((o) => o.a)) as Record<string, unknown>, pre = () => open.some((o) => o.n === 'pre'), inTable = () => !!cell;
  const lineNow = () => { if (cell) return { table: cell, ...open.findLast((o) => /^(td|th)$/.test(o.n))?.line }; if (pre()) return { 'code-block': true }; const l = Object.assign({}, ...open.map((o) => o.line)), deep = open.filter((o) => o.n === 'ul' || o.n === 'ol').length - 1; if (l.list && deep > 0) l.indent = Math.min(8, deep); return l; };
  const end = (always = false) => { if (!had && !always) return; out.push({ insert: '\n', attributes: lineNow() }); had = false; }, put = (s: string) => { if (!s) return; out.push({ insert: s, attributes: now() }); had = true; };
  const shut = (i: number) => { while (open.length > i) { const o = open.at(-1)!; if (o.n === 'td' || o.n === 'th') { end(true); cell = ''; } else if (BLOCKS.has(o.n) && !inTable()) end(o.n === 'p' && own && !o.line.done); open.pop(); } };
  for (const m of page.matchAll(/<!--[\s\S]*?(?:-->|$)|<!\[[^>]*>|<[!?][^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+|<)/g)) {
    const [, close, tag, rest = '', words] = m, n = tag?.toLowerCase();
    if (skip) { if (n === skip && close) skip = ''; continue; }
    if (words) { let s = unescape(words); if (pre()) { const l = s.replace(/\r\n?/g, '\n').split('\n'); l.forEach((x, i) => { if (i) end(true); put(x); }); continue; } if (!open.some((o) => o.n === 'span' && o.a.tab)) s = s.replace(/[ \t\r\n\f]+/g, ' '); if (!had) s = s.replace(/^ /, ''); if (own) s = s.replace(/^\u200b/, ''); put(s); continue; }
    if (!n) continue;
    if (close) { const i = open.findLastIndex((o) => o.n === n); if (i >= 0 && !(open.findLastIndex((o) => o.n === 'td' || o.n === 'th') > i && !['tr', 'table', 'tbody', 'thead', 'td', 'th', 'body', 'html'].includes(n))) { if (/^(td|th)$/.test(n) || i >= 0) shut(i); } continue; }
    if (SKIP.has(n)) { if (!/\/$/.test(rest)) skip = n; continue; }
    const at: Record<string, string> = {}; for (const x of rest.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) at[x[1]!.toLowerCase()] ??= unescape(x[2] ?? x[3] ?? x[4] ?? '');
    if (n === 'br') { if (inTable()) put(' '); else { end(true); const p = open.findLast((o) => o.n === 'p'); if (p) p.line.done = true; } continue; } if (n === 'hr') { end(); if (!inTable()) out.push({ insert: '\n', attributes: { rule: 'under' } }); continue; } if (n === 'img') { left.picture++; continue; }
    if (n === 'input') { const li = open.findLast((o) => o.n === 'li'); if (li && at.type?.toLowerCase() === 'checkbox') li.line.list = 'checked' in at ? 'checked' : 'unchecked'; continue; } if (VOID.has(n)) continue;
    if (BLOCKS.has(n) || n === 'td' || n === 'th') { if (inTable() && !['tr', 'td', 'th'].includes(n)) { if (had) put(' '); } else { const p = open.findLastIndex((o) => o.n === 'p'); if (p >= 0) shut(p); if (n === 'li') { const l = open.findLastIndex((o) => o.n === 'li'), u = open.findLastIndex((o) => o.n === 'ul' || o.n === 'ol'); if (l > u) shut(l); else end(); } else if (n === 'td' || n === 'th') { const c = open.findLastIndex((o) => o.n === 'td' || o.n === 'th'); if (c >= 0) shut(c); } else end(); } }
    const a: Record<string, unknown> = {}, line: Record<string, unknown> = {}, look = { ...(at.class ? css.get(at.class) : {}), ...decls(at.style ?? '') };
    if (MARK[n]) a[MARK[n]!] = true; if (/^(bold|[6-9]00)/.test(look['font-weight'] ?? '')) a.bold = true; if (look['font-style'] === 'italic') a.italic = true; if (/underline/.test(look['text-decoration'] ?? '')) a.underline = true; if (/line-through/.test(look['text-decoration'] ?? '')) a.strike = true;
    if (n === 'a') { const to = link(at.href); if (to) a.link = to; } if (at.class === 'Apple-tab-span') a.tab = true;
    if (/^h[1-6]$/.test(n)) { line.header = Number(n[1]); } if (n === 'blockquote') line.blockquote = true; if (n === 'li') line.list = open.findLast((o) => o.n === 'ul' || o.n === 'ol')?.n === 'ol' ? 'ordered' : 'bullet'; if (/^(center|right|justify)$/.test(look['text-align'] ?? at.align ?? '')) line.align = look['text-align'] ?? at.align;
    if (own) { const f = /([\d.]+)px\s+(.+)$/.exec(look.font ?? ''); if (f) { a.size = `${Math.round(Number(f[1]) * 10) / 10}pt`; a.font = fontKey(f[2]!); } if (look.color && n !== 'a') a.color = look.color; const g = /^([\d.]+)px [\d.]+px ([\d.]+)px/.exec(look.margin ?? ''); if (g) { line.before = `${Number(g[1])}pt`; line.after = `${Number(g[2])}pt`; } }
    if (n === 'td' || n === 'th') { if (!cell) cell = `h${rows}`; if (n === 'th') a.bold = true; } if (n === 'tr') rows++;
    open.push({ n, a, line });
  }
  shut(0); end(); let look: Look | undefined;
  if (own) {   // what most letters wear becomes the document's own look
    const most = (k: string) => { const n = new Map<string, number>(); for (const o of out) if (typeof o.insert === 'string' && o.attributes?.[k]) n.set(o.attributes[k] as string, (n.get(o.attributes[k] as string) ?? 0) + o.insert.length); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; }, font = most('font') ?? 'arial', size = most('size') ?? '11pt';
    for (const { attributes: a } of out) if (a) { if (a.font === font) delete a.font; if (a.size === size) delete a.size; if (a.after === '0pt') delete a.after; if (a.before === '0pt') delete a.before; delete a.tab; }
    look = { ...LOOK, font, size: parseFloat(size), line: FONTS[font]!.tall, gap: 0 };
  }
  return { delta: clean(out), ...(look ? { look } : {}), left: left.picture ? [left.picture === 1 ? 'picture' : `${left.picture} pictures`] : [] };
}
// The words of a file whatever wrote them down.
export const words = (b: Buffer): string => { if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); } };
export const KINDS = ['.docx', '.rtf', '.html', '.htm', '.md', '.markdown', '.txt'];
export async function readFileAs(name: string, b: Buffer, pictures: Pictures): Promise<Read & { title: string }> {
  const kind = extname(name).toLowerCase(), title = name.slice(0, name.length - kind.length).trim() || 'Untitled'; if (!KINDS.includes(kind)) throw new Error('Only Word, RTF, HTML, Markdown and text files');
  if (!b.length) return { title, delta: clean([{ insert: '\n' }]), left: [] };
  if (kind === '.docx') return { ...await readWord(b, pictures), title };
  if (kind === '.rtf') return inFolder(async (dir) => { const f = join(dir, 'in.rtf'); await writeFile(f, b, { mode: 0o600 }); return { ...fromHtml(await fenced(dir, '/usr/bin/textutil', ['-format', 'rtf', '-convert', 'html', '-stdout', f]), true), title }; });
  if (b.includes(0) && b[0]! < 0xfe) throw new Error('This file holds no words');
  const s = words(b); if (kind === '.html' || kind === '.htm') return { ...fromHtml(s), title };
  return { title, delta: kind === '.txt' ? clean([{ insert: s.replace(/\r\n?/g, '\n').replace(/\n?$/, '\n') }]) : fromMarkdown(s), left: [] };
}

// ---- out
// Every measure of the page, in points, as docs.css shows it. docs-pdf.jxa only puts it on the paper.
export const pageBox = (w: number, h: number): string => Buffer.from(new Float64Array([0, 0, w, h]).buffer).toString('base64');   // a page's size as the system's PDF takes it
export function sheet(d: { title: string; look: Look; delta: Op[] }, pic: (id: string) => string): object {
  const l = d.look, all = lines(d.delta), gap = spaces(all, l), nums = numbers(all), paras: any[] = [], LINK = '#0b57d0', EDGE = '#c9c9c9', SOFT = '#f3f3f1', none = [0, 0, 0, 0]; let table = 0, row = '', cols = 0, rowNo = 0, col = 0, box = 0, fresh = false, owed = 0;   // owed: the space under a table or code, which the next line gives
  const roman = (n: number) => { let s = ''; for (const [v, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']] as const) while (n >= v) { s += r; n -= v; } return s; }, letters = (n: number) => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + (n - 1) % 26) + s; return s; };
  for (const [i, x] of all.entries()) {
    const { a } = x, was = all[i - 1], next = all[i + 1]; if (x.page) { fresh = true; continue; }
    const size = a.header ? headSize(l, a.header) : l.size, code = !!a['code-block'], done = a.list === 'checked' ? { color: '#767676' } : {}, face = { font: FONTS[code ? 'courier' : l.font]!.name, size, bold: !!a.header, ...done };
    const runs: any[] = x.runs.map(({ insert, a: r }) => {
      const f = { ...face, ...(r.font ? { font: FONTS[r.font]!.name } : {}), ...(r.code ? { font: FONTS.courier!.name, fill: SOFT } : {}), ...(r.size ? { size: parseFloat(r.size) } : {}), ...(r.bold ? { bold: true } : {}), italic: !!r.italic, under: !!r.underline || !!r.link, strike: !!r.strike, ...(r.link ? { link: r.link, color: LINK } : {}), ...(r.color ? { color: r.color } : {}), ...(r.background ? { fill: r.background } : {}) };
      return typeof insert === 'string' ? { ...f, s: insert } : 'tab' in insert ? { ...f, s: '\t', under: false } : 'image' in insert ? { ...f, pic: pic(insert.image), ...(r.width ? { width: r.width * 0.75 } : {}) } : { ...f, s: '' };
    });
    const high = Math.max(size, ...runs.filter((r) => !r.pic).map((r) => r.size)) * l.line, deep = a.indent ?? 0, left = a.list ? 18 * (deep + 1) : a.table ? 0 : 36 * deep, n = nums[i]!;
    if (a.list) runs.unshift({ ...face, bold: false, s: `\t${a.list === 'ordered' ? `${[String, letters, roman][deep % 3]!(n)}.` : a.list === 'bullet' ? '\u2022' : a.list === 'checked' ? '\u2611' : '\u2610'}\t` });
    const p: any = { runs, end: face, high, left, align: a.align ?? '', before: 0, after: gap[i], mark: !!a.list, far: x.runs.some((r) => typeof r.insert === 'object' && 'tab' in r.insert) };
    if (!i && a.before) p.before = parseFloat(a.before);
    if (a.table) {
      if (!was?.a.table) { table++; rowNo = -1; row = ''; cols = 0; let k = '', c = 0; for (const y of all.slice(i)) { if (!y.a.table) break; c = y.a.table === k ? c + 1 : 1; k = y.a.table; cols = Math.max(cols, c); } }
      if (a.table !== row) { row = a.table; rowNo++; col = 0; } else col++;
      p.box = { id: `c${++box}`, cell: [table, rowNo, col, cols], pad: [5, 3, 5, 3], line: [0.5, 0.5, 0.5, 0.5], out: [0, 0, 0, 0], ink: EDGE }; p.after = 0;
    } else if (code) { if (!was?.a['code-block'] || fresh) box++; p.box = { id: `k${box}`, pad: [8, 6, 8, 6], line: none, out: [0, was?.a['code-block'] ? 0 : owed, 0, 0], ink: EDGE, fill: SOFT }; p.after = 0; }
    else if (a.blockquote) { p.box = { id: `q${++box}`, pad: [12, 0, 0, 0], line: [2, 0, 0, 0], out: [left, 0, 0, gap[i]], ink: EDGE }; p.left = 0; p.after = 0; }
    else if (a.rule) { p.box = { id: `r${++box}`, pad: none, line: [0, 0, 0, 0.5], out: [0, 0, 0, gap[i]], ink: '#000000' }; p.after = 0; }
    if (fresh) owed = 0; if (owed && !(was?.a.table && a.table)) { if (p.box) p.box.out[1] = owed; else p.before = owed; } owed = a.table || code ? gap[i]! : 0;
    if (fresh) { runs.unshift({ ...face, s: '\f' }); fresh = false; }
    paras.push(p);
  }
  if (fresh) paras.push({ runs: [{ font: FONTS[l.font]!.name, size: l.size, s: '\f' }], end: { font: FONTS[l.font]!.name, size: l.size }, high: l.size * l.line, left: 0, align: '', before: 0, after: 0 });
  return { title: d.title, arm: process.arch === 'arm64', paper: PAPER[l.paper], box: pageBox(PAPER[l.paper][0], PAPER[l.paper][1]), margin: l.margin, paras };
}
export type Get = (id: string) => Promise<{ type: string; data: Buffer } | null>;
export async function pdf(d: { title: string; look: Look; delta: Op[] }, get: Get): Promise<{ data: Buffer; pages: number }> {
  return inFolder(async (dir) => {
    const ids = [...new Set(d.delta.flatMap((o) => (typeof o.insert === 'object' && 'image' in o.insert ? [o.insert.image] : [])))]; for (const id of ids) { const p = await get(id); if (p) await writeFile(join(dir, id), p.data, { mode: 0o600 }); }
    const from = join(dir, 'sheet.json'), to = join(dir, 'out.pdf'); await writeFile(from, JSON.stringify(sheet(d, (id) => join(dir, id))), { mode: 0o600 });
    const pages = Number((await fenced(dir, '/usr/bin/osascript', ['-l', 'JavaScript', join(import.meta.dirname, 'docs-pdf.jxa'), from, to])).trim()); if (!pages) throw new Error('This file cannot be made');
    return { data: await readFile(to), pages };
  });
}
// The size of a picture in pixels, from its first bytes.
export function pixels(b: Buffer): [number, number] {
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)]; if (b.toString('latin1', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length && b[i] === 0xff;) { const m = b[i + 1]!; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); }
  if (b.toString('latin1', 8, 12) === 'WEBP') { const k = b.toString('latin1', 12, 16); if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]; if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; if (k === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + (n >> 14 & 0x3fff)]; } }
  return [400, 300];
}
export async function word(d: { title: string; look: Look; delta: Op[] }, get: Get): Promise<Buffer> {
  const shots = new Map<string, Shot>();
  for (const o of d.delta) if (typeof o.insert === 'object' && 'image' in o.insert && !shots.has(o.insert.image)) { const p = await get(o.insert.image); if (p) { const [w, h] = pixels(p.data); shots.set(o.insert.image, { data: p.data, ext: p.type.replace('image/', ''), w: w || 1, h: h || 1 }); } }
  return writeWord(d, shots);
}
export const TYPES: Record<string, string> = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', md: 'text/markdown; charset=utf-8' };
export async function fileOf(d: { title: string; look: Look; delta: Op[] }, as: string, get: Get): Promise<Buffer> {
  if (as === 'pdf') return (await pdf(d, get)).data; if (as === 'docx') return word(d, get); if (as === 'md') return Buffer.from(toMarkdown(d.delta)); throw new Error('unknown');
}
