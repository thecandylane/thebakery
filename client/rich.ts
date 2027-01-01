// What an agent writes, as nodes: Markdown with tables, tasks, sections, callouts, links, pictures, diagrams (Mermaid, SVG), maths and coloured code.
// All of it is untrusted text. marked only cuts it into tokens and every node is made here, so no HTML of an agent's runs in the desk's page; an html block runs in a sealed frame of its own,
// and only after a press on Preview. A drawing is shown as a picture (<img>),
// where scripts and outside addresses do nothing. A picture from the web loads only after a press: its address alone can carry words out of this Mac.
import { h, noLoad, onPhone } from './el.ts';
import { seal, silent, walled } from './sealed.ts';
import { ARTIFACT_CSP } from './walls.ts';
import { Marked } from './vendor/render/marked.js';

// What only the pane knows: the address of a picture in the agent's reach, and how to open one of its files.
export interface Ctx { pic?(path: string): string; file?(path: string): boolean | void }   // file: true when a pane has it
type Tok = any;
type Kid = Node | string;

const real = (): boolean => typeof EventSource === 'function';   // a browser: the big libraries load when they are first needed, and never in a test
const web = (u: string): boolean => /^https?:\/\//i.test(u);
const hostOf = (u: string): string => { try { return new URL(u).host; } catch { return u; } };
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: '\u00a0' };
const plain = (s: string): string => s.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_m, k: string) => ENT[k]!);

// ---- maths between dollars or \( \) and \[ \]. A price or a shell variable is not maths: no space inside the signs, no letter or digit after them.
const big = (raw: string, text: string) => ({ type: 'math', raw, text: text.trim(), big: true }), small = (raw: string, text: string) => ({ type: 'math', raw, text: text.trim(), big: false });
const at = (s: string): number | undefined => { const i = s.search(/\$|\\[([]/); return i < 0 ? undefined : i; };
const marked = new Marked({ gfm: true, extensions: [
  { name: 'math', level: 'block', start: (s: string) => { const m = /\n {0,3}(?=\$\$|\\\[)/.exec(s); return m ? m.index + 1 : undefined; }, tokenizer: (s: string) => { const m = /^ {0,3}(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])[ \t]*(?:\n|$)/.exec(s); return m ? big(m[0], m[1] ?? m[2]!) : undefined; } },
  { name: 'math', level: 'inline', start: at, tokenizer: (s: string) => {
    const b = /^(?:\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\])/.exec(s); if (b) return big(b[0], b[1] ?? b[2]!);
    const m = /^(?:\$(?!\s)((?:[^$\\\n]|\\.)+?)(?<!\s)\$(?!\w)|\\\((.+?)\\\))/.exec(s); return m ? small(m[0], m[1] ?? m[2]!) : undefined;
  } },
] } as any);
let tex: Promise<any> | null = null;
function math(text: string, wide: boolean): HTMLElement {
  const el = h(wide ? 'div' : 'span', { class: `math${wide ? ' wide' : ''}`, title: text }, text);
  if (real()) void (tex ??= import('./vendor/render/katex.js')).then((k) => {
    const m = new DOMParser().parseFromString(k.default.renderToString(text, { output: 'mathml', displayMode: wide, throwOnError: false, trust: false, maxSize: 20, maxExpand: 500 }), 'text/html').querySelector('math');   // MathML: the browser draws it, no font of its own
    if (m) el.replaceChildren(m);
  }).catch(() => { tex = null; /* the formula stays as it was written */ });
  return el;
}

// ---- pictures: small in the chat, whole on a press
// On a phone a picture may lie behind another machine's door, which wants a key (phone-doors.ts).
// The address of a file of a chat; behind another door of a phone that of the whole of it (phone-doors.ts).
export const urlOf = async (src: string): Promise<string> => { const f = (globalThis as { phoneMedia?: (src: string) => Promise<string> }).phoneMedia; return f ? f(src) : src; };
export const load = (img: HTMLImageElement, src: string) => { const f = (globalThis as { phonePicture?: (img: HTMLImageElement, src: string) => void }).phonePicture; if (f) f(img, src); else img.setAttribute('src', src); };
export function show(src: string, alt: string): void {
  const img = h('img', { alt }), box = h('div', { class: 'picbig', role: 'dialog', 'aria-label': alt || 'Picture', tabindex: '-1' }, img);
  load(img, src);
  img.addEventListener('click', () => box.classList.toggle('full'));   // fits the window, or its own size
  raise(box, ['Escape', 'Enter']);
}
// Puts a box over the whole window; gives what takes it away, as a press beside its content and the keys do.
function raise(box: HTMLElement, keys: string[]): () => void {
  const was = document.activeElement as HTMLElement | null, shut = () => { box.remove(); was?.focus?.({ preventScroll: true }); };
  box.addEventListener('click', (e) => { if (e.target === box) shut(); });
  box.addEventListener('keydown', (e) => { if (keys.includes(e.key)) { e.preventDefault(); e.stopPropagation(); shut(); } });
  document.body.append(box); box.focus({ preventScroll: true });
  return shut;
}
// Beside the chat in the pictures pane (space-panel.ts hears this), or on the phone's Pictures (phone.ts).
// given: whether the chat gave this one to the owner. Any other, such as one the agent only read, opens large as it always did.
export const given = (e: Event): { src: string; name: string } | null => { const d = (e as CustomEvent<{ src: string; name: string }>).detail; return /^\/live\/(show|media)\?/.test(d.src) || (d.src.startsWith('/live/pic?id=') && !!(e.target as HTMLElement).closest('.md.it')) ? d : null; };
const inPane = (b: HTMLElement, src: string, name: string): boolean => b.dispatchEvent(new CustomEvent('desk-pic', { bubbles: true, cancelable: true, detail: { src, name } })) === false;
export function picture(src: string, alt = ''): HTMLElement {
  const img = h('img', { alt, loading: 'lazy', referrerpolicy: 'no-referrer' }), b = h('button', { class: 'pic', type: 'button', 'aria-label': alt || 'Picture', title: alt }, img);
  load(img, src);
  b.addEventListener('click', () => { if (!inPane(b, src, alt)) show(src, alt); });
  img.addEventListener('error', () => { const gone = src.startsWith('/live/show?') ? 'Picture is gone' : `${alt || 'Picture'}: not found`; const l = h('span', { class: 'mlost', 'data-lost': src.startsWith('/live/show?') ? 'Picture is gone' : alt || 'Picture' }, gone); b.replaceWith(l); lost(l); });
  return b;
}
// Messages of nothing but a picture that is gone, one after another: one short line for the run, not a column of them.
function lost(l: HTMLElement): void {
  const only = (e: Element | null): e is HTMLElement => {
    const m = e?.matches('.md.it') ? e.querySelectorAll<HTMLElement>('.mlost') : null;
    if (m?.length !== 1 || e!.querySelector('img')) return false;
    const rest = [...e!.childNodes].filter((n) => !(n instanceof HTMLElement && n.classList.contains('itools'))).map((n) => n.textContent ?? '').join('');
    return rest.replace(m[0]!.textContent ?? '', '').trim() === '';
  };
  let first: Element | null = l.closest('.md.it');
  if (!only(first)) return;
  while (only(first!.previousElementSibling)) first = first!.previousElementSibling;
  const run: HTMLElement[] = [];
  for (let e: Element | null = first; only(e); e = e.nextElementSibling) run.push(e);
  run.forEach((e, i) => { e.hidden = i > 0; const m = e.querySelector<HTMLElement>('.mlost')!; m.textContent = m.dataset.lost === 'Picture is gone' ? 'Picture is gone' : `${m.dataset.lost}${i === 0 && run.length > 1 ? ` ×${run.length}` : ''}: not found`; });
}
const local = (href: string): string => { const p = href.replace(/^file:\/\//i, '').replace(/[?#].*$/, ''); try { return decodeURIComponent(p); } catch { return p; } };
function image(href: string, alt: string, ctx?: Ctx): HTMLElement {
  if (/^data:image\/(png|jpeg|gif|webp|svg\+xml)[;,]/i.test(href)) return picture(href, alt);
  if (web(href)) {
    const b = h('button', { class: 'k-btn sm ghost mload', type: 'button', title: href }, `Load ${alt || 'picture'} from ${hostOf(href)}`);
    b.addEventListener('click', () => b.replaceWith(picture(href, alt)));
    return b;
  }
  if (plays(local(href), ctx)) return h('span', { 'data-media': local(href) }, alt);
  return ctx?.pic && !/^[a-z][\w+.-]*:/i.test(local(href)) ? picture(ctx.pic(local(href)), alt) : h('span', {}, alt || href);
}
// A sound, a video or a pdf in the agent's reach: its words stay, and its player stands under the block they are in (media.ts, which loads then).
const plays = (path: string, ctx?: Ctx): boolean => !!ctx?.pic && real() && /^[^:*?<>|\n]{1,500}\.(mp3|wav|m4a|mp4|m4v|og[ga]|flac|webm|pdf)$/i.test(path);
function players(list: HTMLElement[], ctx?: Ctx): HTMLElement[] {
  if (!ctx?.pic || !real()) return list;
  const had = new Set<string>();
  return list.flatMap((el) => [el, ...[...el.querySelectorAll('[data-media]')].flatMap((w) => {
    const path = w.getAttribute('data-media')!, at = h('div'); w.removeAttribute('data-media'); if (had.has(path) || had.size > 11) return [];
    had.add(path); void import('./media.ts').then((m) => m.fill(at, ctx.pic!(path).replace('/pic?', '/media?'), path, w.tagName !== 'CODE', () => !!ctx.file?.(path)), () => { if (w.tagName !== 'CODE') at.append(noLoad(path.slice(path.lastIndexOf('/') + 1))); }); return [at];
  })]);
}
const svgUrl = (s: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(/<svg[^>]*\sxmlns=/.test(s) ? s : s.replace(/<svg/, '<svg xmlns="http://www.w3.org/2000/svg"'))}`;

// ---- diagrams: Mermaid draws, once for each text; what it cannot read stays as the text it is, with the reason
let mer: Promise<any> | null = null, count = 0;
const drawn = new Map<string, Promise<string>>();
const LOOK = { startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, htmlLabels: false, theme: 'base', fontFamily: 'system-ui, sans-serif', themeVariables: { darkMode: true, background: '#05052E', fontSize: '14px', primaryColor: '#14356E',
  primaryTextColor: '#FFFFFF', primaryBorderColor: '#55FFFF', secondaryColor: '#5B2A6E', secondaryTextColor: '#FFFFFF', tertiaryColor: '#17492E', tertiaryTextColor: '#FFFFFF', lineColor: '#A8D8FF', textColor: '#FFFFFF', noteBkgColor: '#6B5A12', noteTextColor: '#FFFFFF' } };
const mermaid = (): Promise<any> => (mer ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = new URL('./vendor/render/mermaid.js', import.meta.url).href;
  s.onload = () => { const m = (globalThis as any).mermaid; m.initialize(LOOK); ok(m); };
  s.onerror = () => { mer = null; no(new Error('the diagram library did not load')); };
  document.head.append(s);
}));
const draw = (text: string): Promise<string> => {
  let p = drawn.get(text);
  if (!p) {
    p = mermaid().then((m) => m.render(`mmd${++count}`, text)).then(({ svg }: { svg: string }) => {   // a picture needs a size of its own: the drawing's box
      const v = /viewBox="[\d.-]+ [\d.-]+ ([\d.]+) ([\d.]+)"/.exec(svg);
      return svgUrl(v ? svg.replace(/<svg([^>]*?)\swidth="[^"]*"/, '<svg$1').replace(/<svg/, `<svg width="${Math.ceil(+v[1]!)}" height="${Math.ceil(+v[2]!)}"`) : svg);
    });
    drawn.set(text, p); p.catch(() => drawn.delete(text));
    if (drawn.size > 80) drawn.delete(drawn.keys().next().value!);
  }
  return p;
};
function diagram(text: string): HTMLElement {
  const el = h('div', { class: 'mdia' }, codeBlock(text, 'mermaid'));
  if (real()) void draw(text).then((src) => {
    const more = h('details', {}, h('summary', {}, 'Source'), codeBlock(text, 'mermaid'));
    el.replaceChildren(picture(src, 'Diagram'), more);
  }, (e) => el.append(h('div', { class: 'cerr' }, `The diagram has an error: ${String(e?.message ?? e).split('\n')[0]!.slice(0, 200)}`)));
  return el;
}

// ---- code, coloured by the editor's own languages
function copies(b: HTMLElement, text: string, done: string): HTMLElement {
  const was = b.textContent;
  b.addEventListener('click', () => {
    let p: unknown;
    try { p = (globalThis as any).navigator?.clipboard?.writeText(text); } catch { return; }
    void Promise.resolve(p).then(() => { b.textContent = done; setTimeout(() => { b.textContent = was; }, 1200); }, () => {});
  });
  return b;
}
export function codeBlock(code: string, lang = ''): HTMLElement {
  const b = copies(h('button', { class: 'cb-i sm mcopy', type: 'button', 'data-k': 'copy', 'aria-label': 'Copy', title: 'Copy' }, '⧉'), code, '✓'), c = h('code', {}, code);
  if (/^(diff|patch)$/.test(lang)) c.replaceChildren(...code.split('\n').flatMap((l, i): Kid[] => [...(i ? ['\n'] : []), /^(\+|-|@@)/.test(l) ? h('span', { class: l[0] === '+' ? 'good' : l[0] === '-' ? 'bad' : 'hl-c' }, l) : l]));
  else if (lang && real() && code.length < 60000) {
    const colour = () => void import('./vendor/codemirror.js').then((m) => { const l: [string, string][] | null = m.colour?.(code, lang) ?? null; if (l) c.replaceChildren(...l.map(([t, k]) => (k ? h('span', { class: k }, t) : t))); }, () => { /* it stays plain */ });
    if (onPhone() && typeof IntersectionObserver === 'function') {
      const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { observer.disconnect(); colour(); } });
      observer.observe(c);
    } else colour();
  }
  return h('div', { class: 'mcode' }, ...(lang ? [h('span', { class: 'mlang' }, lang)] : []), b, h('pre', {}, c));
}

// ---- pages: an ```html block, as the old Bakery had it (bakery-client: visual.ts and VisualBlocks.tsx). It runs in a frame with an origin of its own (allow-scripts and nothing more), so it
// can never script, read or store anything of the desk's. Its document opens with a policy that lets it load code, styles and fonts from three public CDNs and nothing else, and the
// app keeps the frame from going anywhere (desk/app.mjs). What no policy can hold, WebRTC first of all, the page it is written into does (walls.ts); a browser that cannot do that, or a desk that does not answer, draws it without its scripts (silent, sealed.ts).
export const ARTIFACT_HEIGHT = 'bakeryArtifactHeight';   // the field a page posts its height in: its own height, for the root's scrollHeight is never below the frame's and could only grow
const SIZE_REPORT = `<script>(()=>{const s=()=>parent.postMessage({${ARTIFACT_HEIGHT}:Math.ceil(document.documentElement.getBoundingClientRect().height)},"*");addEventListener("load",s);new ResizeObserver(s).observe(document.documentElement)})()</script>`;
// The policy first, before anything of the page's can run, with DNS prefetch off (no policy governs a hint's lookup), then the height, then the page. Its own doctype goes: what comes first in the file comes before the policy.
export const artifactDoc = (source: string): string => `<!doctype html><meta charset="utf-8"><meta http-equiv="x-dns-prefetch-control" content="off"><meta http-equiv="Content-Security-Policy" content="${ARTIFACT_CSP}">${SIZE_REPORT}${source.replace(/^\s*<!doctype[^>]*>/i, '')}`;
// Searched once, front to back: a regex would look through the rest again from every `<title` that never closes.
export function artifactTitle(source: string): string {
  const open = source.search(/<title/i), start = open < 0 ? -1 : source.indexOf('>', open), end = start < 0 ? -1 : source.slice(start).search(/<\/title>/i);
  return end < 0 ? '' : source.slice(start + 1, start + end).replace(/\s+/g, ' ').trim().slice(0, 80);
}
export const fileName = (title: string): string => `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'page'}.html`;
// Bare bytes: where `download` is ignored and the blob opens instead, it must never run as a page of the desk's own origin.
function saveFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' })), a = h('a', { href: url, download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
let hears = false;
function artifactFrame(source: string, large = false): HTMLElement {
  if (!hears) {   // one ear for every frame: in the chat it is as tall as its page says, within bounds
    hears = true;
    window.addEventListener('message', (e) => {
      const f = e.source && [...document.querySelectorAll<HTMLIFrameElement>('iframe.mframe:not(.large)')].find((x) => x.contentWindow === e.source), n = (e.data as Record<string, unknown> | null)?.[ARTIFACT_HEIGHT];
      if (f && typeof n === 'number' && Number.isFinite(n)) f.style.height = `${Math.min(720, Math.max(60, Math.ceil(n)))}px`;
    });
  }
  const look = `mframe${large ? ' large' : ''}`, wait = h('div', { class: look });
  void walled().then((ok) => {   // it may be gone by then: then no page starts
    const f = h('iframe', { class: look, sandbox: '', referrerpolicy: 'no-referrer', 'aria-label': 'Preview' });
    if (ok) seal(f, artifactDoc(source), '/sealed-page.html'); else f.setAttribute('srcdoc', silent(source));
    wait.replaceWith(f);
  });
  return wait;
}
export const sealed = (source: string): HTMLElement => artifactFrame(source, true);
function artifactBlock(text: string): HTMLElement {
  const title = artifactTitle(text), body = h('div', { class: 'mpage-b' }), tabs = h('div', { class: 'k-tabs', role: 'tablist', 'aria-label': 'View' });
  let view = '';
  const node = (large = false) => (view === 'Preview' ? artifactFrame(text, large) : codeBlock(text, 'html'));
  const pick = (to: string) => {
    if (to === view) return;
    view = to; body.replaceChildren(node());   // away from Preview, the page stops
    for (const b of tabs.children) { const on = b.textContent === to; b.setAttribute('aria-selected', String(on)); b.setAttribute('tabindex', on ? '0' : '-1'); }   // the arrow keys between them are the kit's (kit.ts)
  };
  const btn = (k: string, label: string, run?: () => void) => { const b = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': k }, label); if (run) b.addEventListener('click', run); return b; };
  for (const x of ['Preview', 'Source']) { const b = h('button', { class: 'k-tab', type: 'button', role: 'tab', 'data-k': `page-${x.toLowerCase()}` }, x); b.addEventListener('click', () => pick(x)); tabs.append(b); }
  const big = () => {   // the view that is chosen, large: it runs no page that was not running
    const x = btn('page-close', 'Close', () => shut()), box = h('div', { class: 'picbig page', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Page', tabindex: '-1' }, h('div', { class: 'mpage' }, h('div', { class: 'mpage-h' }, h('span', { class: 'nm' }, title || view), x), h('div', { class: 'mpage-b' }, node(true)))), shut = raise(box, ['Escape']);
  };
  pick('Source');
  return h('div', { class: 'mpage' }, h('div', { class: 'mpage-h' }, tabs, h('span', { class: 'nm', title }, title), btn('page-big', 'Open big', big), copies(btn('page-copy', 'Copy'), text, 'Copied'), btn('page-save', 'Save', () => saveFile(fileName(title), text))), body);
}
function code(t: Tok): HTMLElement {
  const lang = String(t.lang ?? '').trim().split(/[\s,{]/)[0]!.toLowerCase(), over = t.codeBlockStyle === 'indented' || /\n[ \t]*(`{3,}|~{3,})[ \t]*\n*$/.test(t.raw);   // one that is still being written is not drawn yet
  if (over && (lang === 'mermaid' || lang === 'mmd')) return diagram(t.text);
  if (over && /^html?$/.test(lang)) return artifactBlock(t.text);
  if (over && /^(svg|xml|)$/.test(lang) && /^\s*(<\?xml[^>]*>\s*)?<svg[\s>][\s\S]*<\/svg>\s*$/.test(t.text)) return h('div', { class: 'mdia' }, picture(svgUrl(t.text), 'Drawing'), h('details', {}, h('summary', {}, 'Source'), codeBlock(t.text, 'svg')));
  if (over && (lang === 'math' || lang === 'katex')) return math(t.text, true);
  return codeBlock(t.text, lang);
}

// ---- words
function link(t: Tok, ctx?: Ctx): Kid {
  const kids = inline(t.tokens, ctx), href = String(t.href), to = local(href);
  if (web(href)) {   // words that name another address than the one they open say where they go
    const said = /^(?:https?:\/\/)?([\w-]+(?:\.[\w-]+)+)/i.exec(String(t.text)), odd = said && !hostOf(href).replace(/^www\./, '').endsWith(said[1]!.replace(/^www\./, '').toLowerCase()) && /\.[a-z]{2,}$/i.test(said[1]!) && !/\.(ts|js|md|py|rs|go|json|css|html|sh|txt)$/i.test(said[1]!);
    return h('a', { class: 'mlink', href, target: '_blank', rel: 'noreferrer noopener', title: href }, ...kids, ...(odd ? [` (${hostOf(href)})`] : []));
  }
  if (ctx?.file && !/^[a-z][\w+.-]*:\/\//i.test(href) && !/^(mailto|javascript|data|vbscript):/i.test(href) && !href.startsWith('#')) {
    const b = h('button', { class: 'mlink', type: 'button', title: href, ...(plays(to, ctx) ? { 'data-media': to } : {}) }, ...kids);
    b.addEventListener('click', () => ctx.file!(to.replace(/:\d+(?::\d+)?$/, '')));
    return b;
  }
  return h('span', { class: 'mlink dead', title: href, ...(plays(to, ctx) ? { 'data-media': to } : {}) }, ...kids);
}
function inline(list: Tok[] | undefined, ctx?: Ctx): Kid[] {
  return (list ?? []).flatMap((t: Tok): Kid[] => {
    switch (t.type) {
      case 'strong': return [h('strong', {}, ...inline(t.tokens, ctx))];
      case 'em': return [h('em', {}, ...inline(t.tokens, ctx))];
      case 'del': return [h('del', {}, ...inline(t.tokens, ctx))];
      case 'codespan': return [h('code', { class: 'mic', ...(plays(t.text, ctx) ? { 'data-media': t.text } : {}) }, t.text)];
      case 'br': return [h('br')];
      case 'link': return [link(t, ctx)];
      case 'image': return [image(String(t.href), String(t.text ?? ''), ctx)];
      case 'math': return [math(t.text, t.big)];
      case 'checkbox': return [h('span', { class: `mbox${t.checked ? ' on' : ''}`, role: 'img', 'aria-label': t.checked ? 'done' : 'to do' }, t.checked ? '✓' : ''), ' '];
      case 'html': return /^<br\s*\/?>$/i.test(t.raw.trim()) ? [h('br')] : [t.raw];
      case 'escape': return [t.text];
      case 'text': if (t.tokens) return inline(t.tokens, ctx); return plain(String(t.text)).split('\n').flatMap((l, i): Kid[] => (i ? [h('br'), l] : [l])).filter((x) => x !== '');   // a line break of the agent's is a line break
      default: return [String(t.raw ?? '')];
    }
  });
}

// ---- blocks
const NOTE = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*\n?/i;
function blocks(list: Tok[], ctx?: Ctx): HTMLElement[] {
  const out: HTMLElement[] = [], nest: HTMLElement[] = [], put = (...e: HTMLElement[]) => { if (nest.length) nest.at(-1)!.append(...e); else out.push(...e); };
  for (const t of list) {
    switch (t.type) {
      case 'space': case 'def': break;
      case 'heading': put(h('p', { class: `mh m${t.depth}`, role: 'heading', 'aria-level': String(t.depth) }, ...inline(t.tokens, ctx))); break;
      case 'paragraph': case 'text': put(h('p', {}, ...inline(t.tokens ?? [t], ctx))); break;
      case 'code': put(code(t)); break;
      case 'math': put(math(t.text, true)); break;
      case 'hr': put(h('hr')); break;
      case 'list': put(h(t.ordered ? 'ol' : 'ul', { ...(t.ordered && t.start !== 1 && t.start !== '' ? { start: String(t.start) } : {}), ...(t.items.some((i: Tok) => i.task) ? { class: 'mtasks' } : {}) }, ...t.items.map((i: Tok) => h('li', {}, ...item(i, ctx))))); break;
      case 'table': {
        const cell = (tag: 'th' | 'td') => (c: Tok, i: number) => h(tag, t.align[i] ? { style: `text-align:${t.align[i]}` } : {}, ...inline(c.tokens, ctx));
        put(h('div', { class: 'mtab' }, h('table', {}, h('thead', {}, h('tr', {}, ...t.header.map(cell('th')))), h('tbody', {}, ...t.rows.map((r: Tok[]) => h('tr', {}, ...r.map(cell('td'))))))));
        break;
      }
      case 'blockquote': {
        const m = NOTE.exec(t.text);
        put(m ? h('div', { class: `mnote ${m[1]!.toLowerCase()}` }, h('p', { class: 'cap' }, m[1]!), ...md(t.text.slice(m[0].length), ctx)) : h('blockquote', {}, ...blocks(t.tokens, ctx)));
        break;
      }
      case 'html': {   // a section that folds is the one thing of HTML this knows; anything else is shown as it was written
        let s = String(t.raw);
        while (s.trim()) {
          const m = /^\s*(?:<details([^>]*)>|<summary>([\s\S]*?)<\/summary>|(<\/details>))/i.exec(s);
          if (!m) { const n = s.search(/<\/?details|<summary>/i), here = n > 0 ? s.slice(0, n) : s; if (nest.length && here.trim()) put(...md(here, ctx)); else if (here.trim()) put(h('p', {}, here.trim())); s = n > 0 ? s.slice(n) : ''; continue; }
          s = s.slice(m[0].length);
          if (m[3]) { nest.pop(); continue; }
          if (m[2] !== undefined) { const d = nest.at(-1); if (d) d.querySelector('summary')!.replaceChildren(...inline((marked as any).Lexer.lexInline(m[2].trim(), (marked as any).defaults), ctx)); else put(h('p', { class: 'mh' }, m[2])); continue; }
          const d = h('details', { class: 'msec', ...(/\bopen\b/i.test(m[1]!) ? { open: '' } : {}) }, h('summary', {}, 'Details'));
          put(d); nest.push(d);
        }
        break;
      }
      default: put(h('p', {}, String(t.raw ?? '')));
    }
  }
  return out;
}
// In a tight list an item's words stand bare; its lists and code go under them.
const item = (i: Tok, ctx?: Ctx): Kid[] => i.tokens.flatMap((t: Tok): Kid[] => (t.type === 'text' || t.type === 'checkbox' ? inline(t.type === 'text' ? t.tokens ?? [t] : [t], ctx) : blocks([t], ctx)));
export function md(src: string, ctx?: Ctx): HTMLElement[] {
  try { return players(blocks(marked.lexer(src) as Tok[], ctx), ctx); } catch { return [h('p', {}, src)]; }   // whatever it is, its words show
}
