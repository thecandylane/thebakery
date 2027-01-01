// A stand-in DOM for node: enough of a browser to run the desktop shell and the window pages with no browser.
// It is strict on purpose: a 2D context that throws on a call it does not know, element attributes and text that
// read "undefined" or "NaN", a missing element id, and listeners that throw all fail the run.
// Time is ours: timers, animation frames, animations, observers and iframe loads only move when `run` or `settle` says so.
// ponytail: loose types (`any`) here; the stand-in checks the app's code, not its own. It is not a layout engine: positions come from `layout`.
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type A = any;
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');   // client/
const fail = (m: string): never => { throw new Error(m); };
const BAD_ATTR = new Set(['undefined', 'NaN', 'null', '[object Object]']);
const BAD_TEXT = /\bundefined\b|\[object Object\]|\bNaN\b/;
const NO_BUBBLE = new Set(['load', 'focus', 'blur', 'pointerleave', 'pointerenter', 'mouseleave', 'mouseenter']);

// ---- events

interface Ls { type: string; fn: (e: A) => void; cap: boolean; once: boolean }
export class Target {
  L: Ls[] = [];
  up(): Target | null { return null; }
  addEventListener(type: string, fn: A, o?: A) {
    if (typeof fn !== 'function') fail(`the ${type} listener is not a function`);
    const cap = typeof o === 'boolean' ? o : !!o?.capture;
    if (!this.L.some((l) => l.type === type && l.fn === fn && l.cap === cap)) this.L.push({ type, fn, cap, once: !!o?.once });
  }
  removeEventListener(type: string, fn: A, o?: A) {
    const cap = typeof o === 'boolean' ? o : !!o?.capture;
    this.L = this.L.filter((l) => !(l.type === type && l.fn === fn && l.cap === cap));
  }
  dispatchEvent(e: A) { dispatch(this, e); return !e.defaultPrevented; }
}

export function mkEvent(type: string, props: A = {}): A {
  const e: A = {
    type, bubbles: !NO_BUBBLE.has(type), cancelable: true, defaultPrevented: false, target: null, currentTarget: null, relatedTarget: null,
    clientX: 0, clientY: 0, button: 0, buttons: 0, pointerId: 1, pointerType: 'mouse', key: '', shiftKey: false, altKey: false, ctrlKey: false, metaKey: false,
    detail: 0, deltaX: 0, deltaY: 0, _stop: false, _now: false, ...props,
    preventDefault() { e.defaultPrevented = true; }, stopPropagation() { e._stop = true; }, stopImmediatePropagation() { e._stop = e._now = true; },
  };
  return e;
}

// Capture from the top down, then the target, then bubbling up. A listener that throws fails the run.
function dispatch(t: Target, e: A) {
  if (typeof Event === 'function' && e instanceof Event) e = mkEvent(e.type, { bubbles: e.bubbles, detail: (e as CustomEvent).detail ?? 0 });   // Node's own: its target cannot be set
  e.target ??= t;
  const path: Target[] = [];
  for (let n: Target | null = t; n; n = n.up()) path.push(n);
  const call = (n: Target, pick: (l: Ls) => boolean) => {
    for (const l of [...n.L]) {
      if (l.type !== e.type || !pick(l)) continue;
      if (l.once) n.removeEventListener(l.type, l.fn, l.cap);
      e.currentTarget = n;
      l.fn.call(n, e);
      if (e._now) return;
    }
  };
  for (const n of path.slice(1).reverse()) { call(n, (l) => l.cap); if (e._stop) return; }
  call(path[0]!, (l) => l.cap); if (!e._now) call(path[0]!, (l) => !l.cap);
  if (e._stop || !e.bubbles) return;
  for (const n of path.slice(1)) { call(n, (l) => !l.cap); if (e._stop) return; }
}

// ---- styles, datasets, class lists

function makeStyle() {
  const o: Record<string, string> = {};
  const set = (k: string, v: unknown) => {
    const s = String(v);
    if (/\bNaN|\bundefined|\bnull\b|\[object/.test(s)) fail(`style ${k} was set to "${s}"`);
    o[k] = s;
  };
  const api: Record<string, A> = {
    setProperty: (k: string, v: unknown) => set(k, v),
    getPropertyValue: (k: string) => o[k] ?? '',
    removeProperty: (k: string) => { const v = o[k] ?? ''; delete o[k]; return v; },
  };
  return new Proxy(o, {
    get: (t, k: string) => (k in api ? api[k] : k === 'cssText' ? Object.entries(t).map(([a, b]) => `${a}:${b}`).join(';') : (t[k] ?? '')),
    set(t, k: string, v) {
      if (k !== 'cssText') { set(k, v); return true; }
      for (const key of Object.keys(t)) delete t[key];
      for (const part of String(v).split(';')) { const i = part.indexOf(':'); if (i > 0) set(part.slice(0, i).trim(), part.slice(i + 1).trim()); }
      return true;
    },
  });
}

const kebab = (k: string) => 'data-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const camel = (a: string) => a.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase());
function makeDataset(el: Element) {
  return new Proxy({} as Record<string, string>, {
    get: (_, k) => (typeof k === 'string' ? el.attrs[kebab(k)] : undefined),
    set: (_, k, v) => { el.setAttribute(kebab(String(k)), v); return true; },
    has: (_, k) => typeof k === 'string' && kebab(k) in el.attrs,
    deleteProperty: (_, k) => { delete el.attrs[kebab(String(k))]; return true; },
    ownKeys: () => Object.keys(el.attrs).filter((a) => a.startsWith('data-')).map(camel),
    getOwnPropertyDescriptor: (_, k) => (typeof k === 'string' && kebab(k) in el.attrs ? { value: el.attrs[kebab(k)], enumerable: true, configurable: true, writable: true } : undefined),
  });
}

function makeClassList(el: Element) {
  const list = () => (el.attrs.class ?? '').split(/\s+/).filter(Boolean);
  const put = (l: string[]) => { if (l.length) el.attrs.class = l.join(' '); else delete el.attrs.class; };
  const cl = {
    add: (...c: string[]) => put([...new Set([...list(), ...c])]),
    remove: (...c: string[]) => put(list().filter((x) => !c.includes(x))),
    contains: (c: string) => list().includes(c),
    toggle(c: string, force?: boolean) { const want = force === undefined ? !cl.contains(c) : !!force; if (want) cl.add(c); else cl.remove(c); return want; },
    get length() { return list().length; },
    [Symbol.iterator]: () => list()[Symbol.iterator](),
  };
  return cl;
}

// ---- nodes

let DOC: Doc;
let LAYOUT: (el: Element) => { left: number; top: number; width: number; height: number } = () => ({ left: 0, top: 0, width: 100, height: 20 });
const LOADS: Element[] = [];   // iframes that came into the page and still wait for their load event

class Node extends Target {
  parentNode: Node | null = null;
  childNodes: Node[] = [];
  nodeType = 0;
  // a failed assert.equal on a node prints it a thousand levels deep: without this, the whole page again from every node, until the memory is gone
  constructor() { super(); for (const k of ['parentNode', 'childNodes']) Object.defineProperty(this, k, { enumerable: false }); }
  up(): Target | null { return this.parentNode; }
  get parentElement(): Element | null { return this.parentNode instanceof Element ? this.parentNode : null; }
  get isConnected(): boolean { for (let n: Node | null = this; n; n = n.parentNode) if (n === DOC) return true; return false; }
  get firstChild(): Node | null { return this.childNodes[0] ?? null; }
  get lastChild(): Node | null { return this.childNodes.at(-1) ?? null; }
  get nextSibling(): Node | null { const p = this.parentNode; return p ? p.childNodes[p.childNodes.indexOf(this) + 1] ?? null : null; }
  contains(o: A): boolean { for (let n = o; n; n = n.parentNode) if (n === this) return true; return false; }
  remove() { this.parentNode?.removeChild(this); }
  replaceWith(...ns: A[]) { const p = this.parentNode as A; if (!p) return; const next = this.nextSibling; p.removeChild(this); for (const n of ns) p.insertBefore(typeof n === 'string' ? mkText(n) : n, next); }
  removeChild(c: Node) {
    const i = this.childNodes.indexOf(c);
    if (i < 0) fail('removeChild: not a child of this node');
    const was = this.isConnected;
    this.childNodes.splice(i, 1);
    c.parentNode = null;
    if (was && DOC.active && c.contains(DOC.active)) DOC.active = null;
    return c;
  }
  insertBefore(n: A, ref: Node | null) {
    if (!(n instanceof Node)) fail(`insertBefore got ${String(n)}`);
    if (n.contains(this)) fail('a node cannot hold its own parent');
    if (ref && ref.parentNode !== this) fail('insertBefore: the reference is not a child');
    n.remove();
    const i = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
    this.childNodes.splice(i, 0, n);
    n.parentNode = this;
    if (this.isConnected) walk(n, (x) => { if (x instanceof Element && x.tag === 'iframe') LOADS.push(x); });
    return n;
  }
  appendChild(n: A) { return this.insertBefore(n, null); }
  append(...ns: A[]) { for (const n of ns) this.insertBefore(typeof n === 'string' ? mkText(n) : n, null); }
  replaceChildren(...ns: A[]) { for (const c of [...this.childNodes]) this.removeChild(c); this.append(...ns); }
  get textContent(): string { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v: string) { this.replaceChildren(...(String(v) ? [String(v)] : [])); }
}

function walk(n: Node, fn: (n: Node) => void) { fn(n); for (const c of [...n.childNodes]) walk(c, fn); }

class Text extends Node {
  data: string;
  nodeType = 3;
  constructor(data: string) { super(); this.data = data; }
  get textContent() { return this.data; }
  set textContent(v: string) { this.data = String(v); }
  get nodeValue() { return this.data; }
}
const mkText = (s: unknown): Text => {
  const t = String(s);
  if (BAD_TEXT.test(t)) fail(`text on the page reads "${t.slice(0, 80)}"`);
  return new Text(t);
};

const REFLECT: Record<string, string> = { id: 'id', className: 'class', title: 'title', src: 'src', href: 'href', srcdoc: 'srcdoc', name: 'name', type: 'type', placeholder: 'placeholder', htmlFor: 'for', accept: 'accept' };
const FLAG = ['hidden', 'disabled', 'inert', 'checked'];

class Element extends Node {
  tag: string;
  ns: string;
  attrs: Record<string, string> = {};
  style = makeStyle();
  dataset: Record<string, string>;
  classList: ReturnType<typeof makeClassList>;
  nodeType = 1;
  scrollTop = 0;
  scrollLeft = 0;
  _value: string | undefined;
  files: A = null;
  ctx: A = null;
  win: A = null;
  captured: number | null = null;
  constructor(tag: string, ns = 'html') {
    super();
    this.tag = tag.toLowerCase(); this.ns = ns;
    this.dataset = makeDataset(this);
    this.classList = makeClassList(this);
  }
  get tagName() { return this.tag.toUpperCase(); }
  get localName() { return this.tag; }
  get children(): Element[] { return this.childNodes.filter((n): n is Element => n instanceof Element); }
  get childElementCount() { return this.children.length; }
  get firstElementChild() { return this.children[0] ?? null; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get nextElementSibling() { const p = this.parentElement; return p ? p.children[p.children.indexOf(this) + 1] ?? null : null; }
  get previousElementSibling(): Element | null { const p = this.parentElement; return p ? p.children[p.children.indexOf(this) - 1] ?? null : null; }
  get value(): string { return this._value ?? this.attrs.value ?? (this.tag === 'textarea' ? this.textContent : ''); }
  set value(v: string) { this._value = String(v); }
  get width(): number { return Number(this.attrs.width ?? (this.tag === 'canvas' ? 300 : 0)); }
  set width(v: number) { this.attrs.width = String(Math.floor(v)); }
  get height(): number { return Number(this.attrs.height ?? (this.tag === 'canvas' ? 150 : 0)); }
  set height(v: number) { this.attrs.height = String(Math.floor(v)); }
  get scrollHeight() { return this.scrollTop; }
  get offsetWidth() { return Math.round(LAYOUT(this).width); }
  get offsetHeight() { return Math.round(LAYOUT(this).height); }
  get clientWidth() { return Math.round(LAYOUT(this).width); }
  get clientHeight() { return Math.round(LAYOUT(this).height); }
  get contentWindow(): A { return this.tag === 'iframe' && this.isConnected ? (this.win ??= new FakeWin()) : null; }
  get contentDocument(): A { return this.contentWindow?.document ?? null; }
  getAttribute(k: string) { return k in this.attrs ? this.attrs[k]! : null; }
  hasAttribute(k: string) { return k in this.attrs; }
  setAttribute(k: string, v: unknown) {
    const s = String(v);
    if (BAD_ATTR.has(s)) fail(`<${this.tag}> attribute ${k} was set to "${s}"`);
    this.attrs[k] = s;
    if (k === 'style') this.style.cssText = s;
  }
  removeAttribute(k: string) { delete this.attrs[k]; }
  toggleAttribute(k: string, force?: boolean) { const on = force ?? !(k in this.attrs); if (on) this.attrs[k] ??= ''; else delete this.attrs[k]; return on; }
  all(): Element[] { const out: Element[] = []; const go = (n: Node) => { for (const c of n.childNodes) if (c instanceof Element) { out.push(c); go(c); } }; go(this); return out; }
  matches(sel: string) { return parseList(sel).some((s) => matchesSel(this, s)); }
  closest(sel: string): Element | null { for (let n: Element | null = this; n; n = n.parentElement) if (n.matches(sel)) return n; return null; }
  querySelectorAll(sel: string): Element[] { const l = parseList(sel); return this.all().filter((n) => l.some((s) => matchesSel(n, s))); }
  querySelector(sel: string): Element | null { return this.querySelectorAll(sel)[0] ?? null; }
  set innerHTML(html: string) { for (const c of [...this.childNodes]) this.removeChild(c); parseHTML(html, this); }
  getBoundingClientRect() { const r = LAYOUT(this); return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height }; }
  getContext(kind: string) { if (this.tag !== 'canvas' || kind !== '2d') fail(`getContext(${kind}) on <${this.tag}>`); return (this.ctx ??= makeCtx(this)); }
  focus(o?: A) {
    // app code must not scroll a clipped box to reach a control (the desk and the map page looked zoomed and scrolled): a call
    // from outside smoke/ says which it wants, true, or false where the keyboard moves through a list that scrolls
    if (typeof o?.preventScroll !== 'boolean' && !(new Error().stack ?? '').split('\n')[2]?.includes('/smoke/')) fail('focus() without { preventScroll } in app code');
    if (!this.isConnected) return;
    for (let n: Element | null = this; n; n = n.parentElement) if (n.hidden || n.hasAttribute('inert')) return;
    const old = DOC.active;
    if (old === this) return;
    DOC.active = this;
    if (old) { old.dispatchEvent(mkEvent('blur', { relatedTarget: this })); old.dispatchEvent(mkEvent('focusout', { relatedTarget: this })); }
    this.dispatchEvent(mkEvent('focus', { relatedTarget: old })); this.dispatchEvent(mkEvent('focusin', { relatedTarget: old }));
  }
  blur() { if (DOC.active === this) { DOC.active = null; this.dispatchEvent(mkEvent('blur')); this.dispatchEvent(mkEvent('focusout')); } }
  click() { if (!this.disabled) this.dispatchEvent(mkEvent('click', { detail: 0 })); }
  select() {}
  setPointerCapture(id: number) { this.captured = id; }
  releasePointerCapture() { this.captured = null; }
  hasPointerCapture() { return this.captured !== null; }
  animate(frames: A, o: A) {
    if (!Array.isArray(frames) || frames.length < 2) fail('animate needs keyframes');
    const a: A = { onfinish: null, oncancel: null, end: now() + (o?.duration ?? 0), done: false, cancel() { settleAnim(a, 'oncancel'); }, finish() { settleAnim(a, 'onfinish'); } };
    ANIMS.push(a);
    return a;
  }
}
for (const [prop, attr] of Object.entries(REFLECT)) Object.defineProperty(Element.prototype, prop, { get() { return this.attrs[attr] ?? ''; }, set(v) { this.setAttribute(attr, v); }, configurable: true });
for (const f of FLAG) Object.defineProperty(Element.prototype, f, { get() { return f in this.attrs; }, set(v) { if (v) this.attrs[f] = ''; else delete this.attrs[f]; }, configurable: true });

// ---- animations (they end when `run` has moved the clock past them)

const ANIMS: A[] = [];
let now = () => 0;
function settleAnim(a: A, which: 'onfinish' | 'oncancel') {
  if (a.done) return;
  a.done = true;
  ANIMS.splice(ANIMS.indexOf(a), 1);
  a[which]?.({ type: which.slice(2) });
}

// ---- selectors: tag, #id, .class, [attr], [attr=v], [attr^=v], [attr*=v], [attr$=v], :not(), :focus, :first-child; descendant and child combinators; lists

interface Simple { tag: string; id: string; cls: string[]; attrs: { k: string; op: string; v: string }[]; nots: Chain[]; pseudo: string[] }
type Chain = { comb: string; s: Simple }[];
const cache = new Map<string, Chain[]>();

function splitTop(src: string, sep: string): string[] {
  const out: string[] = []; let depth = 0, q = '', last = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--; else if (c === sep && !depth) { out.push(src.slice(last, i)); last = i + 1; }
  }
  out.push(src.slice(last));
  return out.map((s) => s.trim()).filter(Boolean);
}
function parseList(sel: string): Chain[] {
  let l = cache.get(sel);
  if (!l) cache.set(sel, (l = splitTop(sel, ',').map(parseChain)));
  return l;
}
function parseChain(src: string): Chain {
  const out: Chain = []; let i = 0, comb = '';
  while (i < src.length) {
    const c = src[i]!;
    if (c === ' ') { i++; comb ||= ' '; continue; }
    if (c === '>') { comb = '>'; i++; continue; }
    let j = i, depth = 0, q = '';
    for (; j < src.length; j++) {
      const d = src[j]!;
      if (q) { if (d === q) q = ''; } else if (d === '"' || d === "'") q = d; else if (d === '(' || d === '[') depth++; else if (d === ')' || d === ']') depth--; else if (!depth && (d === ' ' || d === '>')) break;
    }
    out.push({ comb: out.length ? comb || ' ' : '', s: parseSimple(src.slice(i, j)) });
    comb = ''; i = j;
  }
  if (!out.length) fail(`empty selector "${src}"`);
  return out;
}
function parseSimple(src: string): Simple {
  const s: Simple = { tag: '', id: '', cls: [], attrs: [], nots: [], pseudo: [] };
  let rest = src, m: RegExpExecArray | null;
  if ((m = /^(\*|[a-zA-Z][\w-]*)/.exec(rest))) { s.tag = m[1] === '*' ? '' : m[1]!.toLowerCase(); rest = rest.slice(m[0].length); }
  while (rest) {
    if ((m = /^#([\w-]+)/.exec(rest))) s.id = m[1]!;
    else if ((m = /^\.([\w-]+)/.exec(rest))) s.cls.push(m[1]!);
    else if ((m = /^\[([\w-]+)(?:([\^*$]?=)(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/.exec(rest))) s.attrs.push({ k: m[1]!, op: m[2] ?? '', v: m[3] ?? m[4] ?? m[5] ?? '' });
    else if (rest.startsWith(':not(')) {
      let depth = 0, k = 4;
      for (; k < rest.length; k++) { if (rest[k] === '(') depth++; else if (rest[k] === ')' && !--depth) break; }
      s.nots.push(...parseList(rest.slice(5, k)));
      m = [rest.slice(0, k + 1)] as unknown as RegExpExecArray;
    } else if ((m = /^:(focus-visible|focus|first-child|last-child|disabled)/.exec(rest))) s.pseudo.push(m[1]!);
    else fail(`selector part not supported by the stand-in: "${rest}" in "${src}"`);
    rest = rest.slice(m![0].length);
  }
  return s;
}
function fits(el: Element, s: Simple): boolean {
  if (s.tag && el.tag !== s.tag) return false;
  if (s.id && el.attrs.id !== s.id) return false;
  for (const c of s.cls) if (!el.classList.contains(c)) return false;
  for (const { k, op, v } of s.attrs) {
    const a = el.attrs[k];
    if (a === undefined || (op === '=' && a !== v) || (op === '^=' && !a.startsWith(v)) || (op === '*=' && !a.includes(v)) || (op === '$=' && !a.endsWith(v))) return false;
  }
  if (s.nots.some((n) => matchesSel(el, n))) return false;
  for (const p of s.pseudo) {
    const p0 = el.parentElement;
    if ((p === 'focus' || p === 'focus-visible') && DOC.active !== el) return false;
    if (p === 'first-child' && p0?.children[0] !== el) return false;
    if (p === 'last-child' && p0?.children.at(-1) !== el) return false;
    if (p === 'disabled' && !el.disabled) return false;
  }
  return true;
}
function matchesSel(el: Element, chain: Chain, i = chain.length - 1): boolean {
  if (!fits(el, chain[i]!.s)) return false;
  if (i === 0) return true;
  const comb = chain[i]!.comb;
  if (comb === '>') { const p = el.parentElement; return !!p && matchesSel(p, chain, i - 1); }
  for (let p = el.parentElement; p; p = p.parentElement) if (matchesSel(p, chain, i - 1)) return true;
  return false;
}

// ---- documents

class Doc extends Node {
  nodeType = 9;
  hidden = false;
  active: Element | null = null;
  misses: string[] = [];
  up(): Target | null { return WIN; }
  get documentElement(): Element { return this.childNodes.find((n): n is Element => n instanceof Element)!; }
  get head(): Element { return this.documentElement.children.find((c) => c.tag === 'head')!; }
  get body(): Element { return this.documentElement.children.find((c) => c.tag === 'body')!; }
  get scrollingElement() { return this.documentElement; }
  get activeElement(): Element { return this.active ?? this.body; }
  get title() { return this.head.querySelector('title')?.textContent ?? ''; }
  set title(v: string) { const t = this.head.querySelector('title'); if (t) t.textContent = v; }
  hasFocus() { return true; }
  createElement(tag: string) { return new Element(tag); }
  createElementNS(ns: string, tag: string) { return new Element(tag, ns); }
  createTextNode(s: string) { return mkText(s); }
  all(): Element[] { const r = this.documentElement; return r ? [r, ...r.all()] : []; }
  getElementById(id: string) {
    const el = this.all().find((e) => e.attrs.id === id) ?? null;
    if (!el) this.misses.push(id);
    return el;
  }
  querySelectorAll(sel: string) { const l = parseList(sel); return this.all().filter((n) => l.some((s) => matchesSel(n, s))); }
  querySelector(sel: string) { return this.querySelectorAll(sel)[0] ?? null; }
}

const VOID = new Set(['meta', 'link', 'input', 'br', 'img', 'hr', 'source', 'base']);
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) => s.replace(/&(#\d+|\w+);/g, (m, e: string) => (e[0] === '#' ? String.fromCodePoint(Number(e.slice(1))) : ENT[e] ?? m));

// Well-formed markup: tags with attributes, text, comments, raw script and style bodies.
function parseHTML(html: string, root: Node) {
  const stack: Node[] = [root];
  const re = /<!--[^]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)|</gi;
  for (let m: RegExpExecArray | null; (m = re.exec(html));) {
    const top = stack.at(-1)!;
    if (m[5] !== undefined) { top.childNodes.length || m[5].trim() ? top.insertBefore(new Text(decode(m[5])), null) : 0; continue; }
    if (m[1]) {
      const name = m[1].toLowerCase();
      if (!(top instanceof Element) || top.tag !== name) fail(`</${name}> closes ${top instanceof Element ? `<${top.tag}>` : 'nothing'}`);
      stack.pop();
      continue;
    }
    if (!m[2]) continue;
    const el = new Element(m[2]);
    for (const a of m[3]!.matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) el.attrs[a[1]!] = decode(a[2] ?? a[3] ?? a[4] ?? '');
    if (el.attrs.style) el.style.cssText = el.attrs.style;
    top.insertBefore(el, null);
    if (VOID.has(el.tag) || m[4]) continue;
    if (el.tag === 'script' || el.tag === 'style') {
      const end = html.toLowerCase().indexOf(`</${el.tag}>`, re.lastIndex);
      if (end < 0) fail(`<${el.tag}> never closes`);
      if (end > re.lastIndex) el.insertBefore(new Text(html.slice(re.lastIndex, end)), null);
      re.lastIndex = end + el.tag.length + 3;
      continue;
    }
    stack.push(el);
  }
  if (stack.length !== 1) fail(`<${(stack.at(-1) as Element).tag}> never closes`);
}

// ---- the 2D canvas stub: it throws on any method or property it does not know, and on any number that is not finite

function makeCtx(canvas: Element) {
  const props: Record<string, A> = { fillStyle: '#000000', strokeStyle: '#000000', font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1, imageSmoothingEnabled: true };
  const st = { draws: 0, texts: [] as [string, number, number][] };   // drawn since the last full clear: at rest, the latest frame
  const num = (what: string, ...a: unknown[]) => { for (const v of a) if (typeof v !== 'number' || !Number.isFinite(v)) fail(`canvas ${what} got ${String(v)}`); };
  const draw = () => { st.draws++; };
  const frame = () => { st.draws = 0; st.texts = []; };
  const fn: Record<string, (...a: A[]) => A> = {
    // a frame ends where the canvas is cleared, or painted over whole by a canvas that never clears
    fillRect(...a) { num('fillRect', ...a); if (st.draws && a[0] <= 0 && a[1] <= 0 && a[2] >= canvas.width && a[3] >= canvas.height) frame(); draw(); },
    strokeRect: (...a) => { num('strokeRect', ...a); draw(); },
    clearRect(...a) { num('clearRect', ...a); if (a[0] <= 0 && a[1] <= 0 && a[2] >= canvas.width / 2 && a[3] >= canvas.height / 2) frame(); },
    rect: (...a) => num('rect', ...a), translate: (...a) => num('translate', ...a), rotate: (...a) => num('rotate', ...a), setTransform: (...a) => num('setTransform', ...a),
    fillText(s, x, y) { num('fillText', x, y); if (typeof s !== 'string') fail(`fillText got ${String(s)}`); st.texts.push([s, x, y]); draw(); },
    measureText: (s) => ({ width: String(s).length * 8 }),
    save() {}, restore() {}, beginPath() {}, clip() {},
    drawImage(img, ...a) {
      num('drawImage', ...a);
      if (!(img instanceof Element) || img.tag !== 'canvas' || !img.width || !img.height) fail('drawImage needs a canvas that has a size');
      draw();
    },
    createRadialGradient(...a) { num('createRadialGradient', ...a); return { addColorStop() {} }; },
  };
  const ok = (k: string, v: unknown) => {
    if ((k === 'fillStyle' || k === 'strokeStyle') && typeof v === 'string' && !/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/-]+\)|hsla?\(.*\)|[a-z]+)$/i.test(v)) fail(`canvas ${k} got "${v}"`);
    if (k === 'fillStyle' || k === 'strokeStyle') { if (typeof v !== 'string' && typeof v !== 'object') fail(`canvas ${k} got ${String(v)}`); }
    if (k === 'globalAlpha' || k === 'lineWidth') num(k, v);
    if (k === 'font' && (typeof v !== 'string' || !v)) fail(`canvas font got ${String(v)}`);
  };
  return new Proxy({ stat: st, canvas } as A, {
    get: (o, k: string) => (k in fn ? fn[k] : k in props ? props[k] : k === 'stat' || k === 'canvas' ? o[k] : fail(`the 2D context has no ${String(k)}`)),
    set(_, k: string, v) { if (!(k in props)) fail(`the 2D context has no ${k}`); ok(k, v); props[k] = v; return true; },
  });
}

// ---- what a window page sees of its frame, and of its parent

class FakeWin extends Target {
  sent: { msg: A; origin: unknown }[] = [];
  document: A;
  constructor() { super(); this.document = { documentElement: new Element('html'), body: new Element('body') }; }
  postMessage(msg: A, origin: unknown) { this.sent.push({ msg, origin }); }
  getBoundingClientRect() { return { left: 0, top: 0 }; }
}

let WIN: Target;

// ---- the whole thing

export interface DomOpts {
  html: string;                      // the page's markup
  width?: number; height?: number;   // the desk (shell) or the page (window page), in px
  reduced?: boolean;                 // prefers-reduced-motion
  search?: string;                   // location.search, e.g. '?project=shop-site'
  layout?: 'desk' | 'page';
  parent?: A;                        // set for a window page: the object it sends to
  seed?: number;                     // Math.random is seeded, so a run repeats
  origin?: string;
}
type Rect = { left: number; top: number; width: number; height: number };
const ZERO: Rect = { left: 0, top: 0, width: 0, height: 0 };

export function installDom(o: DomOpts) {
  const dims = { w: o.width ?? 1440, h: o.height ?? 800 };
  const origin = o.origin ?? 'http://127.0.0.1:4173';
  const BAR = 40;
  let t = 0, reduced = !!o.reduced, nextId = 1;
  now = () => t;
  const timers = new Map<number, { fn: () => void; at: number; every: number }>();
  const rafs = new Map<number, (ms: number) => void>();
  let frames = 0;

  // time
  const addTimer = (fn: A, ms: number, every: boolean, args: A[]) => {
    const id = nextId++, d = Math.max(0, Number(ms) || 0);
    timers.set(id, { fn: () => fn(...args), at: t + d, every: every ? Math.max(1, d) : 0 });
    return id;
  };
  const runTimers = () => {
    for (let guard = 0; guard < 10000; guard++) {
      let pick: [number, { fn: () => void; at: number; every: number }] | null = null;
      for (const e of timers) if (e[1].at <= t && (!pick || e[1].at < pick[1].at)) pick = e;
      if (!pick) return;
      const [id, tm] = pick;
      if (tm.every) tm.at += tm.every; else timers.delete(id);
      tm.fn();
    }
    fail('timers keep firing: a loop with no delay');
  };

  // observers
  const ros: A[] = [], ros0: A[] = [], ios0: A[] = [];
  class RO { cb: A; targets = new Set<Element>(); constructor(cb: A) { this.cb = cb; ros.push(this); } observe(el: Element) { this.targets.add(el); ros0.push(this); } unobserve(el: Element) { this.targets.delete(el); } disconnect() { this.targets.clear(); } }
  class IO { cb: A; targets = new Set<Element>(); constructor(cb: A) { this.cb = cb; } observe(el: Element) { this.targets.add(el); ios0.push(this); } unobserve(el: Element) { this.targets.delete(el); } disconnect() { this.targets.clear(); } }

  const settle = () => {
    for (let i = 0; i < 6; i++) {
      const loads = LOADS.splice(0), r = ros0.splice(0), v = ios0.splice(0);
      if (!loads.length && !r.length && !v.length) return;
      for (const f of loads) if (f.isConnected) f.dispatchEvent(mkEvent('load'));
      for (const x of r) if (x.targets.size) x.cb([...x.targets].map((target) => ({ target })), x);
      for (const x of v) if (x.targets.size) x.cb([...x.targets].map((target) => ({ target, isIntersecting: true })), x);
    }
  };
  const step = () => {
    t += 1000 / 60;
    runTimers();
    settle();
    const q = [...rafs]; rafs.clear();
    for (const [, f] of q) { f(t); frames++; }
    for (const a of [...ANIMS]) if (a.end <= t) settleAnim(a, 'onfinish');
  };

  // media queries
  const mqs = new Map<string, A>();
  const eval1 = (q: string): boolean => {
    if (q.includes('prefers-reduced-motion')) return reduced;
    const m = /max-width:\s*(\d+)px/.exec(q);
    return m ? dims.w <= Number(m[1]) : fail(`matchMedia: the stand-in does not know "${q}"`);
  };
  const matchMedia = (q: string) => {
    let m = mqs.get(q);
    if (!m) { m = new Target() as A; m.media = q; m.matches = eval1(q); mqs.set(q, m); }
    return m;
  };
  const rematch = () => { for (const [q, m] of mqs) { const v = eval1(q); if (v !== m.matches) { m.matches = v; m.dispatchEvent(mkEvent('change', { matches: v })); } } };

  // storage
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: unknown) => { store.set(k, String(v)); }, removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; },
  };

  // sound
  const beeps: number[] = [];
  class AC {
    state = 'suspended'; currentTime = 0; destination = {};
    resume() { this.state = 'running'; return Promise.resolve(); }
    createOscillator() { const f: A = { value: 0 }; const n: A = { type: '', frequency: f, connect: (x: A) => x, start() { beeps.push(f.value); }, stop() {} }; return n; }
    createGain() { return { gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect: (x: A) => x }; }
  }

  // noise: a warning or an error from the app is a failure
  const noise: string[] = [];
  const hear = (...a: unknown[]) => { const m = a.map(String).join(' '); if (!/ExperimentalWarning/.test(m)) noise.push(m); };
  console.warn = hear; console.error = hear;

  // the page
  WIN = new Target();
  const win = WIN as A;
  win.innerWidth = dims.w; win.innerHeight = dims.h + BAR;
  DOC = new Doc();
  parseHTML(o.html, DOC);
  let deskEl: Element | undefined;
  const desk = () => (deskEl ??= DOC.all().find((e) => e.attrs.id === 'desk'));
  LAYOUT = o.layout === 'page' ? (el) => (hiddenUp(el) ? ZERO : { left: 0, top: 0, width: dims.w, height: dims.h }) : (el) => deskLayout(el);
  const hiddenUp = (el: Element) => { for (let n: Element | null = el; n; n = n.parentElement) if (n.hidden) return true; return false; };
  function deskLayout(el: Element): Rect {
    if (hiddenUp(el)) return ZERO;
    const d = desk(), dr = { left: 0, top: 0, width: dims.w, height: dims.h };   // the desk, with the task bar (BAR px) under it
    if (el === d) return dr;
    const w = el.closest('.win');
    if (w) {
      const s = w.style, px = (v: string) => (/^-?[\d.]+px$/.test(v) ? parseFloat(v) : null);
      const phone = d?.classList.contains('phone');
      const r = phone ? dr : { left: dr.left + (px(s.left) ?? 0), top: dr.top + (px(s.top) ?? 0), width: px(s.width) ?? 200, height: px(s.height) ?? 120 };
      if (el === w) return r;
      if (el.tag === 'iframe') return { left: r.left, top: r.top + 26, width: r.width, height: r.height - 26 };
      return el.classList.contains('bomb') ? { left: r.left + 8, top: r.top + 40, width: 66, height: 66 } : { left: r.left + 8, top: r.top + 30, width: Math.min(100, r.width - 16), height: 24 };
    }
    const shelf = el.closest('#shelf');
    if (shelf) { const i = el === shelf ? 0 : shelf.children.indexOf(el.closest('.chip') ?? el); return { left: 210 + Math.max(0, i) * 110, top: dims.h + 6, width: 100, height: 28 }; }
    const fixed: Record<string, Rect> = { launch: { left: 8, top: dims.h + 6, width: 90, height: 28 }, spaces: { left: 104, top: dims.h + 6, width: 100, height: 28 }, tray: { left: dims.w - 140, top: dims.h + 6, width: 130, height: 28 } };
    const id = el.closest('#launch, #spaces, #tray')?.attrs.id;
    if (id) return fixed[id]!;
    const side = el.closest('#side');   // the sidebar floats 8 px in from the left, top and bottom; its rows are 20 px apart
    if (side) {
      const sw = /^[\d.]+px$/.test(side.style.width) ? parseFloat(side.style.width) : 264;
      if (el === side) return { left: 8, top: 8, width: sw, height: dims.h - 16 };
      const rows = side.querySelectorAll('button'), i = rows.indexOf(el.closest('button') ?? el);
      return { left: 14, top: 12 + Math.max(0, i) * 20, width: Math.min(sw - 12, el.tag === 'canvas' ? 16 : 240), height: el.tag === 'canvas' ? 16 : 20 };
    }
    return { left: 0, top: 0, width: 100, height: 20 };
  }

  const seed = o.seed ?? 1;
  let rs = seed >>> 0;
  Math.random = () => { rs = (rs + 0x6d2b79f5) >>> 0; let x = rs; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

  const g = globalThis as A;
  const def = (k: string, value: A) => Object.defineProperty(g, k, { value, configurable: true, writable: true });
  for (const [k, v] of Object.entries({
    window: g, document: DOC, location: { origin, href: origin + '/', pathname: '/', host: new URL(origin).host, search: o.search ?? '' }, localStorage, matchMedia,
    devicePixelRatio: 2, performance: { now: () => t, timeOrigin: 0 }, ResizeObserver: RO, IntersectionObserver: IO, AudioContext: AC,
    requestAnimationFrame: (f: A) => { const id = nextId++; rafs.set(id, f); return id; }, cancelAnimationFrame: (id: number) => { rafs.delete(id); },
    setTimeout: (f: A, ms?: number, ...a: A[]) => addTimer(f, ms ?? 0, false, a), setInterval: (f: A, ms?: number, ...a: A[]) => addTimer(f, ms ?? 0, true, a),
    clearTimeout: (id: number) => { timers.delete(id); }, clearInterval: (id: number) => { timers.delete(id); },
    addEventListener: (...a: A[]) => (win.addEventListener as A)(...a), removeEventListener: (...a: A[]) => (win.removeEventListener as A)(...a),
    parent: o.parent ?? g, HTMLElement: Element, Element, Node, Text,
    fetch: async (u: string) => { // a file under client/, with its types stripped as serve.ts does
      const f = resolve(ROOT, String(u).replace(/^\//, ''));
      if (!f.startsWith(ROOT)) return { ok: false, status: 404, text: async () => '' };
      try { const s = readFileSync(f, 'utf8'); return { ok: true, status: 200, text: async () => (f.endsWith('.ts') ? stripTypeScriptTypes(s) : s) }; } catch { return { ok: false, status: 404, text: async () => '' }; }
    },
  })) def(k, v);

  const fire = (target: Target, type: string, props: A = {}) => { const e = mkEvent(type, props); dispatch(target, e); return e; };
  const find = (sel: string) => DOC.querySelector(sel) ?? fail(`no element for ${sel}`);
  const dom = {
    doc: DOC, win, origin, store, beeps, noise, timers, dims,
    now: () => t,
    frames: () => frames,
    animating: () => ANIMS.length,
    misses: () => DOC.misses,
    $: find,
    $$: (sel: string) => DOC.querySelectorAll(sel),
    fire,
    // a mouse press: down, up, click, as the browser sends them
    press(el: Element, p: A = {}) { fire(el, 'pointerdown', { buttons: 1, ...p }); fire(el, 'pointerup', p); fire(el, 'click', { detail: 1, ...p }); },
    key(el: Element, key: string, p: A = {}) { fire(el, 'keydown', { key, ...p }); fire(el, 'keyup', { key, ...p }); },
    // a message arrives at this window from `source`
    message(data: A, source: A, from = origin) { fire(win, 'message', { data: structuredClone(data), origin: from, source }); },
    settle,
    run(seconds: number) { for (let i = 0, n = Math.round(seconds * 60); i < n; i++) step(); },
    // let promises and file reads finish, with the stand-in clock held
    async idle(n = 20) { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); settle(); },
    resize(w: number, h: number) { dims.w = w; dims.h = h; win.innerWidth = w; win.innerHeight = h + 2 * BAR; rematch(); for (const r of ros) if (r.targets.size) ros0.push(r); settle(); },
    setReduced(on: boolean) { reduced = on; rematch(); },
    hide(on: boolean) { DOC.hidden = on; fire(DOC, 'visibilitychange'); },
    setLayout(fn: (el: Element) => Rect | null) { const old = LAYOUT; LAYOUT = (el) => fn(el) ?? old(el); },
  };
  return dom;
}

export type Dom = ReturnType<typeof installDom>;
export type { Element };
