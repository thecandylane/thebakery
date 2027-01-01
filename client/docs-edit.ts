// The editor of Docs: Quill 2 (vendor/quill, a plain script) with only the formats of docs-core.ts, the Mac's keys, and a clipboard that keeps the structure and drops the rest.
// It never uses Quill's own HTML export (getSemanticHTML), which does not escape everything; what is copied is made by html() in docs-core.ts.
import { clean, FONTS, headSize, html, letters, lines, lineText, link, PAPER, PIC, picUrl } from './docs-core.ts';
import type { Look, Op } from './docs-core.ts';
import type { Change, DeltaKind } from './docs-sync.ts';

let loading: Promise<any> | null = null;
export const loadQuill = (folder: string): Promise<any> => (loading ??= new Promise((done, fail) => {
  const s = document.createElement('script'); s.src = `${folder}quill.js`;
  s.onload = () => { const Q = (globalThis as any).Quill; if (Q) done(setUp(Q)); else fail(new Error('no editor')); };
  s.onerror = () => { loading = null; s.remove(); fail(new Error('The editor did not load')); };
  document.head.append(s);
}));

const OWN = 'application/x-bakery-doc', MARKS = ['bold', 'italic', 'underline', 'strike', 'code'], OUTSIDE = ['color', 'background', 'font', 'size', 'before', 'after'];
// clean() ends every document with a line end; a piece that is pasted has one only when it came with one.
const piece = (ops: Op[]): Op[] => {
  const last = ops.at(-1), out = clean(ops), end = out.at(-1)!;
  if (typeof last?.insert === 'string' && last.insert.endsWith('\n')) return out;
  if (end.insert === '\n') out.pop(); else end.insert = (end.insert as string).slice(0, -1);
  return out;
};
const FORMATS = ['bold', 'italic', 'underline', 'strike', 'code', 'link', 'color', 'background', 'font', 'size', 'header', 'list', 'indent', 'blockquote', 'code-block', 'align', 'before', 'after', 'rule', 'table', 'image', 'page', 'tab'];

function setUp(Quill: any): any {
  const { StyleAttributor, ClassAttributor, Scope } = Quill.import('parchment'), Delta = Quill.import('delta'), BlockEmbed = Quill.import('blots/block/embed'), Embed = Quill.import('blots/embed'), Link = Quill.import('formats/link'), Clipboard = Quill.import('modules/clipboard');
  class Picture extends Quill.import('formats/image') { static sanitize(id: unknown) { return PIC.test(String(id)) ? picUrl(String(id)) : '//:0'; } static value(n: HTMLElement) { return /[?&]pic=([0-9a-f]{64})$/.exec(n.getAttribute('src') ?? '')?.[1] ?? ''; } }
  class Page extends BlockEmbed { static blotName = 'page'; static tagName = 'HR'; static className = 'ql-page'; static value() { return true; } }
  class Tab extends Embed { static blotName = 'tab'; static tagName = 'SPAN'; static className = 'ql-tab'; static value() { return 'right'; } }
  Link.PROTOCOL_WHITELIST = ['https', 'http', 'mailto']; Link.sanitize = (v: unknown) => link(v) ?? 'about:blank';
  class Clip extends Clipboard {
    onCaptureCopy(e: ClipboardEvent, cut = false) {
      if (e.defaultPrevented) return; e.preventDefault();
      const q = (this as any).quill, [r] = q.selection.getRange(); if (!r?.length || !e.clipboardData) return;
      const raw = q.getContents(r).ops as Op[], ops = piece(raw);
      e.clipboardData.setData('text/plain', lines(ops).map(lineText).join('\n')); e.clipboardData.setData('text/html', html(ops)); e.clipboardData.setData(OWN, JSON.stringify(ops));
      if (cut) { q.deleteText(r, 'user'); q.setSelection(r.index, 0, 'silent'); }
    }
    onCapturePaste(e: ClipboardEvent) {
      const q = (this as any).quill, o = (this as any).options as { pictures?: Pictures; said?(s: string): void }; if (e.defaultPrevented || !q.isEnabled()) return; e.preventDefault();
      const r = q.getSelection(true), d = e.clipboardData; if (!r || !d) return;
      const own = d.getData(OWN), page = d.getData('text/html'), words = d.getData('text/plain'), files = [...d.files], inCode = !!q.getFormat(r)['code-block'];
      const put = (ops: Op[]) => { const at = q.getSelection(true) ?? r, c = new Delta().retain(at.index).delete(at.length).concat(new Delta(ops)); q.updateContents(c, 'user'); q.setSelection(c.length() - at.length, 0, 'silent'); q.scrollSelectionIntoView(); };
      if (own && !inCode) { try { put(piece(JSON.parse(own))); return; } catch { /* another program's words under our name: read as any page */ } }
      if (!page && !words) { if (files.length) q.uploader.upload(r, files); return; }
      if (!page || inCode || page.length > 8e6) { put(piece((this as any).convert({ text: words }, inCode ? { 'code-block': true } : {}).ops)); return; }
      const inert = new DOMParser().parseFromString(page, 'text/html'), imgs = [...inert.querySelectorAll('img')];   // no script in it runs and no picture of it loads
      if (files.length && imgs.length === 1 && !inert.body.textContent?.trim()) { q.uploader.upload(r, files); return; }
      const mine = new Map<string, string>(), data = [...new Set(imgs.map((i) => i.getAttribute('src') ?? '').filter((s) => /^data:image\/(png|jpeg|gif|webp);base64,/.test(s)))].slice(0, 50);
      const go = () => {
        (this as any).mine = mine; const ops = piece((this as any).convert({ html: page }).ops); put(ops);
        const out = imgs.length - ops.filter((x) => typeof x.insert === 'object' && 'image' in x.insert).length; if (out > 0) o.said?.(out === 1 ? '1 picture left out' : `${out} pictures left out`);
      };
      if (!data.length || !o.pictures) go();
      else void Promise.all(data.map((s) => fetch(s).then((x) => x.blob()))).then(o.pictures).then((ids) => { ids.forEach((id, i) => { if (id) mine.set(data[i]!, id); }); }, () => { /* the words come without them */ }).then(go);
    }
  }
  Quill.register({
    'formats/size': new StyleAttributor('size', 'font-size', { scope: Scope.INLINE }), 'formats/font': new ClassAttributor('font', 'ql-font', { scope: Scope.INLINE, whitelist: Object.keys(FONTS) }),
    'formats/align': new StyleAttributor('align', 'text-align', { scope: Scope.BLOCK, whitelist: ['center', 'right', 'justify'] }), 'formats/color': Quill.import('attributors/style/color'), 'formats/background': Quill.import('attributors/style/background'),
    'formats/before': new StyleAttributor('before', 'margin-top', { scope: Scope.BLOCK }), 'formats/after': new StyleAttributor('after', 'margin-bottom', { scope: Scope.BLOCK }), 'formats/rule': new ClassAttributor('rule', 'ql-rule', { scope: Scope.BLOCK, whitelist: ['under'] }),
    'formats/image': Picture, 'formats/page': Page, 'formats/tab': Tab, 'modules/clipboard': Clip,
  }, true);
  return Quill;
}

// The one place that turns pictures into names of the desk's own copies.
export type Pictures = (files: Blob[]) => Promise<(string | null)[]>;
export async function putPictures(files: Blob[]): Promise<(string | null)[]> {
  return Promise.all(files.map(async (f) => {
    const r = await fetch('/live/docs?pic', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f }).then((x) => x.json(), () => null) as { ok?: boolean; data?: { id: string } } | null;
    return r?.ok ? r.data!.id : null;
  }));
}

// The page as its look says it is: docs.css reads these.
export function wear(sheet: HTMLElement, l: Look): void {
  const set = (k: string, v: string) => sheet.style.setProperty(`--d-${k}`, v), [w, h] = PAPER[l.paper];
  set('font', FONTS[l.font]!.css); set('size', `${l.size}pt`); set('line', String(l.line)); set('gap', `${l.gap}pt`); set('w', `${w}pt`); set('h', `${h}pt`);
  l.margin.forEach((m, i) => set(`m${i}`, `${m}pt`)); for (const n of [1, 2, 3, 4, 5, 6]) set(`h${n}`, `${headSize(l, n)}pt`);
}

export const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48];
export interface At { marks: Record<string, boolean>; block: string; list: string; align: string; font: string; size: number; color: string; background: string; link: string; table: boolean; image: string; indent: number; rule: boolean; code: boolean; undo: boolean; redo: boolean }
export interface Ways { read?: boolean; look(): Look; pictures: Pictures; said(s: string): void; changed(c: Change): void; moved(): void; asked(what: 'link' | 'find' | 'save'): void }

export function editor(Quill: any, host: HTMLElement, o: Ways) {
  let own = false;   // what is put in from outside is no change of the owner's
  const Delta: any = Quill.import('delta'), key = (k: number | string, cmd: string, value?: unknown, more: object = {}) => ({ key: k, shortKey: true, ...more, handler: () => { run(cmd, value); } }), shift = { shiftKey: true }, alt = { altKey: true };
  const pictures = async (files: Blob[]) => { const ids = (await o.pictures(files)).filter((x): x is string => !!x); if (ids.length < files.length) o.said('Only PNG, JPEG, GIF and WebP pictures'); const at = q.getSelection(true); if (!ids.length || !at) return; q.updateContents(new Delta().retain(at.index).concat(new Delta(ids.map((image) => ({ insert: { image } })))), 'user'); q.setSelection(at.index + ids.length, 0, 'user'); };
  const q = new Quill(host, {
    readOnly: !!o.read, formats: FORMATS,
    modules: {
      toolbar: false, table: true, history: { delay: 1000, maxStack: 500, userOnly: true }, clipboard: { pictures: o.pictures, said: o.said },
      uploader: { mimetypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'], handler: (_: unknown, files: File[]) => void pictures(files) },
      keyboard: { bindings: {
        // written as in Markdown; "- ", "1. " and "[ ] " come with Quill
        heading: { key: ' ', collapsed: true, format: { 'code-block': false, list: false, table: false }, prefix: /^#{1,3}$/, handler(r: any, c: any) { const n = c.prefix.length; q.deleteText(r.index - n, n, 'user'); q.formatLine(r.index - n, 1, 'header', n, 'user'); } },
        quote: { key: ' ', collapsed: true, format: { 'code-block': false, list: false, table: false }, prefix: /^>$/, handler(r: any) { q.deleteText(r.index - 1, 1, 'user'); q.formatLine(r.index - 1, 1, 'blockquote', true, 'user'); } },
        fence: { key: 'Enter', collapsed: true, format: { 'code-block': false, table: false }, prefix: /^```$/, suffix: /^$/, handler(r: any) { q.deleteText(r.index - 3, 3, 'user'); q.formatLine(r.index - 3, 1, 'code-block', true, 'user'); } },
        strike: key(88, 'strike', undefined, shift), mono: key(69, 'code'), clear: key(220, 'clear'), page: { ...key('Enter', 'page') }, save: { key: 83, shortKey: true, handler: () => { o.asked('save'); } },
        link: { key: 75, shortKey: true, handler: () => { o.asked('link'); } }, find: { key: 70, shortKey: true, handler: () => { o.asked('find'); } },
        ordered: key(55, 'list', 'ordered', shift), bullet: key(56, 'list', 'bullet', shift), check: key(57, 'list', 'unchecked', shift),
        left: key(76, 'align', '', shift), center: key(69, 'align', 'center', shift), right: key(82, 'align', 'right', shift), justify: key(74, 'align', 'justify', shift), more: key(221, 'indent', 1), less: key(219, 'indent', -1),
        bigger: key(190, 'step', 1, shift), smaller: key(188, 'step', -1, shift), ...Object.fromEntries([0, 1, 2, 3].map((n) => [`h${n}`, key(48 + n, 'block', n ? `h${n}` : 'p', alt)])),
      } },
    },
  });
  const clip = q.clipboard, el = Node.ELEMENT_NODE;
  q.root.setAttribute('role', 'textbox'); q.root.setAttribute('aria-multiline', 'true'); q.root.setAttribute('aria-label', 'Document');
  clip.addMatcher(el, (_: Node, d: any) => { for (const x of d.ops) if (x.attributes) for (const k of OUTSIDE) delete x.attributes[k]; return d; });
  for (const t of ['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT']) clip.addMatcher(t, () => new Delta());
  clip.addMatcher('IMG', (n: HTMLElement) => { const id = clip.mine?.get(n.getAttribute('src') ?? ''); return id ? new Delta().insert({ image: id }) : new Delta(); });
  // a cell is one line here: what stood on more lines stands behind each other
  clip.addMatcher('TD, TH', (_: Node, d: any) => d.reduce((a: any, x: any, i: number) => a.insert(typeof x.insert === 'string' ? x.insert.replace(/\n/g, (_m: string, at: number) => (i === d.ops.length - 1 && at === x.insert.length - 1 ? '\n' : ' ')) : x.insert, x.attributes), new Delta()));
  clip.addMatcher('LI', (n: HTMLElement, d: any) => { const box = n.querySelector(':scope > input[type=checkbox], :scope > p > input[type=checkbox]'); return box ? d.compose(new Delta().retain(d.length(), { list: box.hasAttribute('checked') ? 'checked' : 'unchecked' })) : d; });
  // code of an editor such as VS Code: letters of one width that keep their spaces
  clip.addMatcher(el, (n: HTMLElement, d: any) => (n.style?.whiteSpace === 'pre' && /mono|menlo|consol|courier/i.test(n.style.fontFamily) ? lines(clean(d.ops)).reduce((a, l) => a.insert(lineText(l)).insert('\n', { 'code-block': true }), new Delta()) : d));

  // `code`, **bold** and *italic* change as soon as the closing mark is typed. end: just after it.
  const marked = (end: number) => {
    const [line, off] = q.getLine(end); if (!line || line.formats()['code-block']) return;
    const s = q.getText(end - off, off), m = /(`)([^`\n]+)`$/.exec(s) ?? /(\*\*)([^*\n]+)\*\*$/.exec(s) ?? /(?<![*\w])(\*)([^*\s][^*\n]*)\*$/.exec(s); if (!m) return;
    const f = m[1] === '`' ? 'code' : m[1] === '**' ? 'bold' : 'italic', n = m[1]!.length, from = end - m[0].length;
    q.updateContents(new Delta().retain(from).delete(n).retain(m[2]!.length, { [f]: true }).delete(n), 'user'); q.setSelection(from + m[2]!.length, 0, 'user'); q.format(f, false, 'user');
  };
  q.on('text-change', (c: any, _: unknown, from: string) => {
    if (own) return; o.changed(c);
    const last = c.ops.at(-1); if (from === 'user' && typeof last?.insert === 'string' && /^[`*]$/.test(last.insert)) { const end = (c.ops[0].retain ?? 0) + 1; queueMicrotask(() => { if (q.getSelection()?.index === end) marked(end); }); }
  });
  q.on('editor-change', () => o.moved());
  q.root.addEventListener('click', (e: MouseEvent) => {
    const t = e.target as HTMLElement, a = t.closest('a'), to = link(a?.getAttribute('href'));
    if (a) e.preventDefault(); if (to && (e.metaKey || !q.isEnabled())) { window.open(to, '_blank', 'noopener,noreferrer'); return; }
    if (t.tagName === 'IMG' && !o.read) { const b = Quill.find(t); if (b) q.setSelection(q.getIndex(b), 1, 'user'); }
  });

  const quiet = (f: () => void) => { own = true; try { f(); } finally { own = false; } };
  const fmt = (r: { index: number; length: number }) => q.getFormat(r) as Record<string, any>;
  const sizeAt = (f: Record<string, any>): number => { const l = o.look(), s = Array.isArray(f.size) ? f.size[0] : f.size; return s ? parseFloat(s) : f.header ? headSize(l, Array.isArray(f.header) ? f.header[0] : f.header) : l.size; };
  function run(cmd: string, v?: unknown): void {
    if (!q.isEnabled()) return;
    const r = q.getSelection(true), f = fmt(r), set = (k: string, x: unknown) => q.format(k, x, 'user'), T = q.getModule('table');
    const drop = (at: { index: number; length: number }, ops: Op[]) => { const c = new Delta().retain(at.index).delete(at.length).concat(new Delta(ops)); q.updateContents(c, 'user'); q.setSelection(c.length() - at.length, 0, 'user'); };
    if (f.table && ['list', 'block', 'indent'].includes(cmd)) return;   // a cell is a line of its own kind
    if (cmd === 'undo' || cmd === 'redo') q.history[cmd]();
    else if (MARKS.includes(cmd)) set(cmd, !f[cmd]);
    else if (cmd === 'list') { const on = v === 'unchecked' ? f.list === 'checked' || f.list === 'unchecked' : f.list === v; set('list', on ? false : v); }
    else if (cmd === 'block') { if (v === 'quote') set('blockquote', !f.blockquote); else if (v === 'pre') set('code-block', !f['code-block']); else { for (const k of ['code-block', 'blockquote', 'list']) if (f[k]) set(k, false); set('header', v === 'p' ? false : Number(String(v)[1])); } }
    else if (cmd === 'align') set('align', v || false);
    else if (cmd === 'indent') { const n = Math.min(8, Math.max(0, (Number(f.indent) || 0) + Number(v))); set('indent', n || false); }
    else if (cmd === 'font') set('font', v && v !== o.look().font ? v : false);
    else if (cmd === 'size') { const n = Math.min(96, Math.max(5, Math.round(Number(v) * 2) / 2)); if (n) set('size', n === (f.header ? headSize(o.look(), f.header) : o.look().size) ? false : `${n}pt`); }
    else if (cmd === 'step') { const s = sizeAt(f), n = Number(v) > 0 ? SIZES.find((x) => x > s) : SIZES.findLast((x) => x < s); if (n) run('size', n); }
    else if (cmd === 'color' || cmd === 'background') set(cmd, v || false);
    else if (cmd === 'clear') { const [line, off] = q.getLine(r.index); if (r.length) q.removeFormat(r.index, r.length, 'user'); else if (line) q.removeFormat(r.index - off, line.length(), 'user'); }
    else if (cmd === 'page') { const [line, off] = q.getLine(r.index); if (f.table || f['code-block']) return; drop(r, [...(off || !line ? [{ insert: '\n', attributes: line?.formats() ?? {} }] : []), { insert: { page: true } }]); }
    else if (cmd === 'tab') { if (!f.table && !f['code-block']) drop(r, [{ insert: { tab: 'right' } }]); }
    else if (cmd === 'rule') set('rule', f.rule ? false : 'under');
    else if (cmd === 'table') { if (!f.table) T.insertTable(3, 3); }
    else if (['insertRowAbove', 'insertRowBelow', 'insertColumnLeft', 'insertColumnRight', 'deleteRow', 'deleteColumn', 'deleteTable'].includes(cmd)) { if (f.table) T[cmd](); }
    else if (cmd === 'width') { const [leaf] = q.getLeaf(r.index + 1); if (leaf?.domNode?.tagName === 'IMG') { const l = o.look(), wide = (PAPER[l.paper][0] - l.margin[1] - l.margin[3]) * 96 / 72; q.formatText(r.index, 1, 'width', v ? String(Math.round(wide * Number(v))) : false, 'user'); } }
    o.moved();
  }
  // To the address, over the words chosen, or as words of its own. '' takes it off, from the whole link the caret stands in.
  function setLink(to: string, at: { index: number; length: number }): boolean {
    const url = to ? link(to) ?? link(/^[^\s@/]+@[^\s@/]+\.\w+$/.test(to) ? `mailto:${to}` : `https://${to}`) : ''; if (url === null) return false;
    let { index, length } = at; const now = fmt({ index, length }).link;
    if (!length && now) { const [leaf, off] = q.getLeaf(index); let b = leaf; while (b && b.statics.blotName !== 'link') b = b.parent; if (b) { index -= off + (leaf === b ? 0 : leaf.offset(b)); length = b.length(); } }
    if (length) q.formatText(index, length, 'link', url || false, 'user'); else if (url) q.insertText(index, to, 'link', url, 'user');
    q.setSelection(index + (length || (url ? to.length : 0)), 0, 'user'); return true;
  }
  const at = (): At => {   // where the caret stands, or the first words while it stands nowhere
    const r = q.getSelection() ?? { index: 0, length: 0 }, f = fmt(r), one = (x: any): string => (typeof x === 'string' ? x : ''), leaf = r.length === 1 ? q.getLeaf(r.index + 1)[0]?.domNode : null;
    return { marks: Object.fromEntries(MARKS.map((k) => [k, !!f[k]])), block: f['code-block'] ? 'pre' : f.blockquote ? 'quote' : f.header ? `h${f.header}` : 'p', list: one(f.list).replace(/^(un)?checked$/, 'unchecked'), align: one(f.align), font: one(f.font) || o.look().font, size: sizeAt(f), color: one(f.color), background: one(f.background),
      link: one(f.link), table: !!f.table, image: leaf?.tagName === 'IMG' ? leaf.getAttribute('src') : '', indent: Number(f.indent) || 0, rule: !!f.rule, code: !!f['code-block'], undo: q.history.stack.undo.length > 0, redo: q.history.stack.redo.length > 0 };
  };
  // Where these words stand. A picture or a tab counts as one letter, as in Quill.
  const find = (words: string): number[] => {
    if (!words) return []; const s = letters(q.getContents().ops as Op[]).toLowerCase(), w = words.toLowerCase(), out: number[] = [];
    for (let i = s.indexOf(w); i >= 0 && out.length < 5000; i = s.indexOf(w, i + w.length)) out.push(i); return out;
  };
  const span = (index: number, long: number): Range | null => { const [a, i] = q.getLeaf(index + 1), [b, j] = q.getLeaf(index + long); if (!a || !b) return null; const r = document.createRange(); try { r.setStart(a.domNode, a.domNode.nodeType === 3 ? i - 1 : 0); r.setEnd(b.domNode, b.domNode.nodeType === 3 ? j : 0); return r; } catch { return null; } };
  return {
    q, Delta: Delta as DeltaKind, run, setLink, at, find, span, pictures,
    ops: () => clean(q.getContents().ops),
    show(ops: Op[]) { quiet(() => q.setContents(new Delta(ops), 'api')); q.history.clear(); },   // another document
    apply(c: Change) { quiet(() => q.updateContents(c, 'api')); },   // what others did
    become(ops: Op[]) { q.history.cutoff(); q.updateContents(new Delta(clean(q.getContents().ops)).diff(new Delta(ops)), 'user'); q.history.cutoff(); },   // as if the owner had typed it, so they can undo it
    lock(on: boolean) { q.enable(!on); },
  };
}
export type Editor = ReturnType<typeof editor>;
