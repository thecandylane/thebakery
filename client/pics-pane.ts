// The pictures pane: what one chat gave the owner to look at (desk/pics-open.ts), the chosen one large and the others small under it, newest answer first.
// Large, it fits the pane; a press shows it at its true size, where a drag moves it, and a press again fits it. The arrow keys go from one to the next.
import { h } from './el.ts';
import type { Piece } from './edit-pane.ts';
import { load, urlOf } from './rich.ts';

interface Pic { src: string; name: string; at: number; turn: string }
const EVERY = 4000;
// A file that was written anew keeps its address, and the browser keeps its picture for a minute: the answer it came with makes it another one. (Its time does not do: it moves while the answer is written.)
const from = (p: Pic): string => (p.turn && p.src.startsWith('/live/pic?') ? `${p.src}&turn=${encodeURIComponent(p.turn)}` : p.src);
export type PicsPiece = Piece & { pick(src?: string, name?: string): void };   // pick: that one, large; without one: look now for new ones

export function picsPane(chat: string): PicsPiece {
  const img = h('img', { alt: '', draggable: 'false' }), gone = h('div', { class: 'pp-gone', role: 'status', hidden: '' }, 'Picture is gone'), stage = h('div', { class: 'pp-big', tabindex: '0', role: 'button', 'data-k': 'pics-big' }, img, gone);
  const strip = h('div', { class: 'pp-strip', role: 'listbox', 'aria-label': 'Pictures', 'aria-orientation': 'horizontal' }), nm = h('span', { class: 'dir' }), el = h('div', { class: 'pp' }, stage, strip);
  let list: Pic[] = [], sig = '', at = '', newest: string | undefined, extra: Pic | undefined, full = false, x = 0, y = 0, over = false;   // at: the address of the chosen one; extra: one pressed in the chat that the list does not know (yet)
  const now = (): Pic | undefined => list.find((p) => p.src === at) ?? list[0];

  // ---- the large one
  const lay = () => {
    const w = img.naturalWidth || 300, t = img.naturalHeight || 150, W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
    const s = full ? 1 : Math.min(W / w, H / t), a = w * s, b = t * s, put = (v: number, size: number, room: number) => (size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, v)));
    x = put(x, a, W); y = put(y, b, H);
    Object.assign(img.style, { width: `${a}px`, height: `${b}px`, transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)`, imageRendering: s > 1 ? 'pixelated' : 'auto' });
    stage.classList.toggle('full', full); stage.classList.toggle('moves', full && (a > W || b > H));
  };
  const turn = (px = stage.clientWidth / 2, py = stage.clientHeight / 2) => {   // the point that was pressed stays where it is
    if (!gone.hidden || !img.naturalWidth) return;
    const s = img.getBoundingClientRect().width / img.naturalWidth; full = !full; if (full) { x = px - (px - x) / s; y = py - (py - y) / s; } lay();
  };
  let mine = ''; const drop = (u: string) => { if (u.startsWith('blob:')) URL.revokeObjectURL(u); };   // behind another door of a phone it is a copy
  const large = () => {
    const p = now(); if (!p) return;
    at = p.src; full = false; gone.hidden = true; img.hidden = false; img.style.visibility = 'hidden'; img.alt = p.name; nm.textContent = p.name; nm.title = p.name; stage.setAttribute('aria-label', p.name);
    const src = from(p); void urlOf(src).then((u) => { if (over || !now() || from(now()!) !== src) { drop(u); return; } drop(mine); mine = u; img.setAttribute('src', u); }, () => { if (!over && now() && from(now()!) === src) lost(); });
  };
  img.addEventListener('load', () => { img.style.visibility = ''; lay(); });
  const lost = () => { img.hidden = true; gone.hidden = false; full = false; stage.classList.remove('full', 'moves'); };
  img.addEventListener('error', lost);
  let held: { id: number; px: number; py: number; x: number; y: number; far: boolean } | null = null;
  stage.addEventListener('pointerdown', (e) => { if (e.button) return; held = { id: e.pointerId, px: e.clientX, py: e.clientY, x, y, far: false }; stage.setPointerCapture?.(e.pointerId); });
  stage.addEventListener('pointermove', (e) => {
    if (!held || held.id !== e.pointerId) return; const dx = e.clientX - held.px, dy = e.clientY - held.py; if (Math.hypot(dx, dy) > 4) held.far = true;
    if (held.far && full) { x = held.x + dx; y = held.y + dy; lay(); }
  });
  stage.addEventListener('pointerup', (e) => { const was = held; held = null; if (was?.far && !full && e.pointerType === 'touch') { const dx = e.clientX - was.px; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - was.py)) step(dx < 0 ? 1 : -1); }   // a swipe goes to the next one
    if (was && !was.far) { const r = stage.getBoundingClientRect(); turn(e.clientX - r.left, e.clientY - r.top); } });
  stage.addEventListener('pointercancel', () => { held = null; });

  // ---- the small ones
  const mark = () => { for (const b of strip.querySelectorAll<HTMLElement>('.pp-s')) { const on = b.dataset.src === at; b.setAttribute('aria-selected', String(on)); if (on) b.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); } };
  const choose = (src: string) => { if (src !== at || !gone.hidden) { at = src; large(); } mark(); };
  const draw = () => {
    strip.hidden = list.length < 2;
    strip.replaceChildren(...list.map((p) => {
      const i = h('img', { alt: '', loading: 'lazy', draggable: 'false' }), b = h('button', { class: 'pp-s', type: 'button', role: 'option', tabindex: '-1', 'data-src': p.src, title: p.name }, h('span', { class: 'pp-t' }, i), h('span', { class: 'nm' }, p.name));
      load(i, from(p)); i.addEventListener('error', () => i.replaceWith(h('span', { class: 'pp-no' }, 'Gone'))); b.addEventListener('click', () => { choose(p.src); stage.focus({ preventScroll: true }); }); return b;
    })); mark();
  };
  const step = (by: number) => { const to = list[list.findIndex((p) => p.src === at) + by]; if (to) choose(to.src); };
  el.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (by) { e.preventDefault(); step(by); } else if ((e.key === 'Enter' || e.key === ' ') && e.target === stage) { e.preventDefault(); turn(); }
  });

  // ---- what there is: asked while the pane is on the screen
  const take = (l: Pic[]) => {
    const picked = !!extra;   // the one the owner pressed stays, also when the list that knows it brings a new answer
    if (extra && l.some((p) => p.src === extra!.src)) extra = undefined;
    const all = extra ? [extra, ...l] : l, s = JSON.stringify(all.map((p) => [from(p), p.name])), was = now(); if (s === sig) return; sig = s; list = all;
    const first = l[0]?.turn, fresh = newest !== undefined && first !== undefined && first !== newest; newest = first ?? newest;
    const to = fresh && !full && !picked ? l[0] : list.find((p) => p.src === at) ?? list[0];   // a new answer comes to the front, but not over one the owner looks at closely
    if (to && (!was || from(to) !== from(was))) { at = to.src; large(); }
    draw();
  };
  let last: Pic[] = []; const seen = () => el.isConnected && !document.hidden && (el.checkVisibility?.() ?? true);
  const read = async () => { try { const r = await fetch(`/live/pictures?id=${encodeURIComponent(chat)}${seen() ? '&seen=1' : ''}`), d = r.ok ? await r.json() as { list?: Pic[] } : null; if (!over && Array.isArray(d?.list)) take(last = d.list); } catch { /* the next look tells it */ } };
  const timer = setInterval(() => { if (seen()) void read(); }, EVERY);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(lay) : null; ro?.observe(stage);
  void read();
  return {
    el, head: [nm], focus: () => stage.focus({ preventScroll: true }),
    pick(src, name) { if (src) { if (!list.some((p) => p.src === src)) { extra = { src, name: name || 'Picture', at: 0, turn: '' }; at = src; take(last); } else choose(src); } void read(); },
    dispose() { over = true; drop(mine); clearInterval(timer); ro?.disconnect(); },
  };
}
