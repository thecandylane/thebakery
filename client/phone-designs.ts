// Designs on the phone, to look at and to pick: the Mac this page came from draws each frame as a picture (desk/designs.ts, view). A frame is as wide as the phone and scrolls when it is longer, a swipe goes to the next one,
// two taps show it at its real size.
//   designsScreen(ui)     the list with search
//   designScreen(ui, id)  one of them, frame by frame
import { wire } from './docs-wire.ts';
import { h } from './el.ts';
import { paperList } from './phone-papers.ts';
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';

interface View { rev: number; title: string; count: number; at: number; id: string; name: string; w: number; h: number; pick: boolean; svg: string }
const { get, call } = wire({ name: 'designs', one: 'design', clean: (x) => x as any[] }), FAR = 40;   // so many pixels are a swipe
const CSS = `
.pg-b { flex: 1; min-height: 0; position: relative; overflow: hidden auto; background: #dfe3e8; touch-action: pan-y; user-select: none; -webkit-user-select: none } .pg-b.real { overflow: auto; touch-action: pan-x pan-y }
.pg-r { position: relative; min-height: 100% } .pg-r.let { transition: transform .15s ease-out } .pg-i { position: absolute; top: 0; width: 100%; pointer-events: none } .pg-i.now { position: relative; display: block; left: 0 } .pg-i[hidden], .real .pg-i:not(.now) { display: none } .real .pg-i.now { width: auto; max-width: none }
.pg-g { flex: none; display: flex; justify-content: space-between; padding: 8px 12px calc(8px + env(safe-area-inset-bottom)) } #phone .pg-g .k-btn { min-width: 96px; min-height: 44px }`;   // it comes with this page, so the first load of the phone stays small
export const designsScreen = (ui: Ui): Part => paperList(ui, { title: 'Design', search: 'Search designs', none: 'No designs', wire: { get, call } });

export function designScreen(ui: Ui, id: string): Part {
  const has = new Map<number, View & { url: string }>(); let at = 0, rev = 0, gone = false, busy = false, again = false, tapped = 0, from: { id: number; x: number; y: number; dx: number } | null = null;
  const top = ui.head('Design', ''), h1 = top.querySelector('h1')!, sub = top.querySelector('small span')!, say = (t: string) => { if (sub.textContent !== t) sub.textContent = t; };
  const img = [-1, 0, 1].map((n) => { const i = h('img', { class: n ? 'pg-i' : 'pg-i now', alt: '', draggable: 'false', hidden: '' }); if (n) i.style.left = `${n * 100}%`; return i; }), row = h('div', { class: 'pg-r' }, ...img), room = h('div', { class: 'pg-b' }, row);
  const back = ui.button('k-btn ghost', { 'data-k': 'back' }, () => { go(-1); }, 'Back'), next = ui.button('k-btn ghost', { 'data-k': 'next' }, () => { go(1); }, 'Next'), pick = ui.button('k-btn go', { 'data-k': 'pick' }, () => { void choose(); }, 'Pick');
  const drop = () => { for (const v of has.values()) URL.revokeObjectURL(v.url); has.clear(); };
  function draw(): void {
    const v = has.get(at); for (const [i, el] of img.entries()) { const s = has.get(at + i - 1); el.hidden = !s?.count; if (s?.count && el.src !== s.url) { el.src = s.url; el.style.aspectRatio = `${s.w} / ${s.h}`; } }
    if (!v) return; h1.textContent = v.title; pick.hidden = !v.count; back.toggleAttribute('disabled', !at); next.toggleAttribute('disabled', at >= v.count - 1); if (!v.count) { say('Empty'); return; } img[1]!.alt = v.name; say(`${at + 1} of ${v.count} · ${v.name}`); pick.textContent = v.pick ? 'Picked' : 'Pick'; pick.setAttribute('aria-pressed', String(v.pick)); pick.classList.toggle('go', !v.pick);
  }
  async function read(n: number): Promise<void> {   // rev only for a frame that is here: the answer is empty while the design is as it was
    const v = await get(`?${new URLSearchParams({ id, view: '1', at: String(n), ...(has.has(n) ? { rev: String(rev) } : {}) })}`) as View | null; if (!v || gone) return;
    if (v.rev !== rev) { drop(); rev = v.rev; } const old = has.get(v.at); if (old) URL.revokeObjectURL(old.url); has.set(v.at, { ...v, url: URL.createObjectURL(new Blob([v.svg], { type: 'image/svg+xml' })) }); if (n === at) at = v.at; draw();
  }
  async function look(): Promise<void> {
    if (document.hidden || gone) return; if (busy) { again = true; return; } busy = true;
    try { if (!has.size) say('Opening'); do { again = false; await read(at); for (const n of [at + 1, at - 1]) { const v = has.get(at); if (!gone && v && n >= 0 && n < v.count && !has.has(n)) await read(n); } } while (again && !gone); if (!gone) draw(); }
    catch (e) { if (!gone) say((e as Error).message === 'no such design' ? 'It is gone' : 'No connection'); } finally { busy = false; }
  }
  async function choose(): Promise<void> { const v = has.get(at); if (!v || pick.hasAttribute('disabled')) return; pick.toggleAttribute('disabled', true); const r = await call({ op: 'pick', id, frame: v.id, on: !v.pick }); pick.toggleAttribute('disabled', false); if (gone) return; if (r.ok) await look(); else say(r.away ? 'No connection' : 'Not picked'); }
  function go(by: number): void { const v = has.get(at), to = at + by; if (!v || to < 0 || to >= v.count) return; at = to; room.classList.remove('real'); room.scrollTo(0, 0); draw(); void look(); }
  room.addEventListener('pointerdown', (e) => { if (from) return; from = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0 }; if (!room.classList.contains('real')) room.setPointerCapture(e.pointerId); row.classList.remove('let'); });
  room.addEventListener('pointermove', (e) => { if (from?.id !== e.pointerId || room.classList.contains('real')) return; const n = has.get(at)?.count ?? 0, dx = e.clientX - from.x; from.dx = (dx > 0 && !at) || (dx < 0 && at >= n - 1) ? dx / 4 : dx; row.style.transform = `translateX(${from.dx}px)`; });   // at an end it gives a little and comes back
  const up = (e: PointerEvent) => {
    if (from?.id !== e.pointerId) return; const { dx, x, y } = from; from = null; row.classList.add('let'); row.style.transform = ''; if (e.type !== 'pointerup') return; if (Math.abs(dx) > FAR) { row.classList.remove('let'); go(dx < 0 ? 1 : -1); return; }
    if (Math.hypot(e.clientX - x, e.clientY - y) > 8) return; if (e.timeStamp - tapped > 350) { tapped = e.timeStamp; return; } tapped = 0; const b = img[1]!.getBoundingClientRect(), fx = (e.clientX - b.x) / b.width, fy = (e.clientY - b.y) / b.height, r = room.getBoundingClientRect(), real = room.classList.toggle('real'), n = img[1]!.getBoundingClientRect(); room.scrollTo(real ? n.width * fx - (e.clientX - r.x) : 0, n.height * fy - (e.clientY - r.y));   // what was tapped stays under the finger
  };
  room.addEventListener('pointerup', up); room.addEventListener('pointercancel', up);
  const every = setInterval(() => void look(), 4000), seen = () => { if (!document.hidden) void look(); }, key = (e: KeyboardEvent) => { const by = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key]; if (by && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); go(by); } }; document.addEventListener('visibilitychange', seen); document.addEventListener('keydown', key); setTimeout(() => void look());
  return { el: h('div', { class: 'ph-page deep ph-design' }, h('style', {}, CSS), top, room, h('div', { class: 'pg-g' }, back, pick, next)), draw() {}, dispose() { gone = true; clearInterval(every); drop(); document.removeEventListener('visibilitychange', seen); document.removeEventListener('keydown', key); } };
}
