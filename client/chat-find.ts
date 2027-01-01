// Find in a chat (⌘F): a small row over the transcript, like the terminal's. Enter: the next hit, Shift+Enter: the one before, Escape: away.
// It reads the text the transcript shows, folds included, and marks the hits with the browser's own highlights (CSS.highlights): the transcript's
// nodes are kept and reused (agent-pane.ts itemNodes), so nothing is put into them. What is not drawn (older rows, a closed tool's output) is not searched.
import { h } from './el.ts';

// Pure: where q stands in text, case aside; hits do not overlap. A letter whose lower case is longer keeps its own, so places stay places.
const fold = (s: string): string => { let o = ''; for (const c of s) { const l = c.toLowerCase(); o += l.length === c.length ? l : c; } return o; };
export function hitsOf(text: string, q: string): number[] {
  const t = fold(text), k = fold(q), out: number[] = [];
  if (!k) return out;
  for (let i = t.indexOf(k); i >= 0; i = t.indexOf(k, i + k.length)) out.push(i);
  return out;
}
// The hit to start on: the last one that begins above the bottom of the view (the chat is read from its end), else the first.
export function startOf(tops: number[], bottom: number): number {
  if (!tops.length) return -1;
  const i = tops.findLastIndex((t) => t < bottom);
  return i < 0 ? 0 : i;
}

// Labels and controls, not words of the chat.
const SKIP = 'button.cb-i, .itools, .spin, [aria-hidden="true"], svg, iframe, img, textarea, input, select, style, script, .grp > summary';
type Seg = { node: Text; at: number };
type Hit = { row: Element; a: Seg; ai: number; b: Seg; bi: number; range: Range | null };
function textOf(row: Element): { text: string; segs: Seg[] } {
  const segs: Seg[] = [];
  let text = '';
  const walk = (n: Node) => {
    for (const c of Array.from(n.childNodes)) {
      if (c.nodeType === 3) { const d = (c as Text).data; if (d) { segs.push({ node: c as Text, at: text.length }); text += d; } }
      else if (c.nodeType === 1 && !(c as Element).matches(SKIP)) walk(c);
    }
  };
  walk(row);
  return { text, segs };
}
const segAt = (segs: Seg[], i: number, end: boolean): Seg => segs.findLast((s) => (end ? s.at < i : s.at <= i)) ?? segs[0]!;

// One pair of highlights for the whole page; each find adds its own ranges and takes them back.
let marks: { all: any; now: any } | null | undefined;
const marksOf = () => {
  const g = globalThis as any;
  if (marks === undefined) marks = g.CSS?.highlights && typeof g.Highlight === 'function' ? { all: new g.Highlight(), now: new g.Highlight() } : null;
  if (marks && !g.CSS.highlights.has('chat-find')) { marks.now.priority = 1; g.CSS.highlights.set('chat-find', marks.all); g.CSS.highlights.set('chat-find-now', marks.now); }
  return marks;
};

export interface Finder {
  el: HTMLElement;              // the row; it sits over the transcript, hidden until open()
  open(q?: string): void;       // shows it with the keyboard in it; q, when given, is what it looks for
  close(): void;
  changed(): void;              // the transcript was drawn again: the hits are looked for anew, soon, and the view stays where it is
  count(): [number, number];    // the hit it is on (from 1) and how many there are
  go(step: 1 | -1): void;
  dispose(): void;
}
// log: the transcript. back(): the keyboard after Escape. moved(): the transcript was scrolled to a hit.
export function chatFind(log: HTMLElement, back: () => void, moved: () => void): Finder {
  const inp = h('input', { class: 'k-find sm cf-in', type: 'text', 'data-k': 'find', 'aria-label': 'Find', placeholder: 'Find', spellcheck: 'false', autocomplete: 'off' }) as HTMLInputElement;
  const n = h('span', { class: 'cf-n', role: 'status', 'data-k': 'find-count' });
  const btn = (k: string, label: string, tip: string, f: () => void) => { const b = h('button', { class: 'cb-i sm', type: 'button', 'data-k': `find-${k}`, title: tip, 'aria-label': tip }, label); b.addEventListener('click', f); return b; };
  const el = h('div', { class: 'cfind', role: 'search', hidden: '' }, inp, n, btn('prev', '↑', 'Previous ⇧⏎', () => go(-1)), btn('next', '↓', 'Next ⏎', () => go(1)), btn('close', '✕', 'Close', () => close()));
  let hits: Hit[] = [], cur = -1, timer: ReturnType<typeof setTimeout> | undefined;

  const unmark = () => { const m = marks; if (!m) return; for (const x of hits) if (x.range) { m.all.delete(x.range); m.now.delete(x.range); } };
  const paint = () => {
    const m = marksOf();
    if (m) hits.forEach((x, i) => { if (!x.range) return; if (i === cur) { m.now.add(x.range); m.all.delete(x.range); } else { m.all.add(x.range); m.now.delete(x.range); } });
    n.textContent = inp.value ? `${hits.length ? cur + 1 : 0}/${hits.length}` : '';
  };
  // keep: the hit it was on stays the one it is on, when it is still there
  function look(keep: boolean) {
    const q = inp.value, was = hits[cur], wasAt = cur;
    unmark();
    hits = []; cur = -1;
    if (q) for (const row of Array.from(log.children)) {
      if (row.matches('.ph-older')) continue;   // the button, no words of the chat
      const { text, segs } = textOf(row);
      for (const i of hitsOf(text, q)) {
        const a = segAt(segs, i, false), b = segAt(segs, i + q.length, true), ai = i - a.at, bi = i + q.length - b.at;
        let range: Range | null = null;
        try { range = document.createRange?.() ?? null; range?.setStart(a.node, ai); range?.setEnd(b.node, bi); } catch { range = null; }
        hits.push({ row, a, ai, b, bi, range });
      }
    }
    if (keep && was) { cur = hits.findIndex((x) => x.a.node === was.a.node && x.ai === was.ai); if (cur < 0 && hits.length) cur = Math.min(wasAt, hits.length - 1); }
    if (cur < 0 && hits.length) cur = startOf(hits.map((x) => x.range?.getBoundingClientRect?.().top ?? x.row.getBoundingClientRect().top), log.getBoundingClientRect().bottom);
    paint();
  }
  // To the hit: the folds around it open, and it stands a third of the way down the view.
  function show() {
    const x = hits[cur];
    if (!x) return;
    for (let e = x.a.node.parentElement; e && e !== log; e = e.parentElement) if (e.tagName === 'DETAILS' && !(e as HTMLDetailsElement).open) (e as HTMLDetailsElement).open = true;
    const r = x.range?.getBoundingClientRect?.() ?? x.row.getBoundingClientRect(), b = log.getBoundingClientRect();
    if (r.top < b.top + 8 || r.bottom > b.bottom - 8) { log.scrollTop += r.top - b.top - b.height / 3; moved(); }
  }
  function go(step: 1 | -1) {
    if (!hits.length) return;
    cur = (cur + step + hits.length) % hits.length;
    paint(); show();
  }
  function close() {
    clearTimeout(timer); timer = undefined; unmark(); hits = []; cur = -1;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    if (had) back();
  }
  inp.addEventListener('input', () => { look(false); show(); });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); go(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'g') { e.preventDefault(); go(e.shiftKey ? -1 : 1); }
  });

  return {
    el,
    open(q) {
      const was = el.hidden;
      el.hidden = false;
      if (q !== undefined && q !== inp.value) { inp.value = q; look(false); show(); }
      else if (was && inp.value) { look(false); show(); }
      inp.focus({ preventScroll: true }); inp.select?.();
    },
    close,
    changed() { if (!el.hidden && inp.value && !timer) timer = setTimeout(() => { timer = undefined; look(true); }, 120); },   // at most one look a moment, also while words stream in
    count: () => [hits.length ? cur + 1 : 0, hits.length],
    go,
    dispose() { close(); },
  };
}
