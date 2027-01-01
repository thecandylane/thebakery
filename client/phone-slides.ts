// Decks on the phone, to look at only: the Mac this page came from draws each slide as a picture (desk/slides.ts, view). A swipe goes on and back, the notes stand below.
//   decksScreen(ui)     the list with search
//   deckScreen(ui, id)  one of them, slide by slide
import { wire } from './docs-wire.ts';
import { h } from './el.ts';
import { paperList } from './phone-papers.ts';
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';

interface View { rev: number; title: string; count: number; at: number; name: string; svg: string; notes: string; hidden: boolean }
const { get, call } = wire({ name: 'slides', one: 'deck', clean: (x) => x as any[] }), FAR = 40;   // so many pixels are a swipe
const CSS = `
.pk-b { flex: none; position: relative; width: min(100%, calc((100dvh - 190px) * 16 / 9)); aspect-ratio: 16 / 9; margin: 0 auto; overflow: hidden; background: #fff; touch-action: pan-y; user-select: none; -webkit-user-select: none } .pk-r { position: absolute; inset: 0 } .pk-r.let { transition: transform .15s ease-out } .pk-i { position: absolute; top: 0; width: 100%; height: 100%; pointer-events: none } .pk-i[hidden] { display: none }
.pk-g { flex: none; display: flex; justify-content: space-between; padding: 8px 12px } #phone .pk-g .k-btn { min-width: 96px; min-height: 44px }
.pk-n { flex: 1; min-height: 0; margin: 0; padding: 8px 14px calc(14px + env(safe-area-inset-bottom)); overflow: auto; white-space: pre-wrap; font-size: 16px; line-height: 1.45 } .pk-n[hidden] { display: none }`;   // it comes with this page, so the first load of the phone stays small
export const decksScreen = (ui: Ui): Part => paperList(ui, { title: 'Slides', search: 'Search decks', none: 'No decks', wire: { get, call } });

export function deckScreen(ui: Ui, id: string): Part {
  const has = new Map<number, View & { url: string }>(); let at = 0, rev = 0, gone = false, busy = false, again = false, from: { id: number; x: number; y: number; dx: number } | null = null;
  const top = ui.head('Slides', ''), h1 = top.querySelector('h1')!, sub = top.querySelector('small span')!, say = (t: string) => { if (sub.textContent !== t) sub.textContent = t; };
  const img = [-1, 0, 1].map((n) => { const i = h('img', { class: 'pk-i', alt: '', draggable: 'false', hidden: '' }); i.style.left = `${n * 100}%`; return i; }), row = h('div', { class: 'pk-r' }, ...img), room = h('div', { class: 'pk-b' }, row), notes = h('p', { class: 'pk-n' });
  const back = ui.button('k-btn ghost', { 'data-k': 'back' }, () => { go(-1); }, 'Back'), next = ui.button('k-btn ghost', { 'data-k': 'next' }, () => { go(1); }, 'Next');
  const drop = () => { for (const v of has.values()) URL.revokeObjectURL(v.url); has.clear(); };
  function draw(): void {
    const v = has.get(at); for (const [i, el] of img.entries()) { const s = has.get(at + i - 1); el.hidden = !s?.count; if (s?.count && el.src !== s.url) el.src = s.url; }
    if (!v) return; h1.textContent = v.title; img[1]!.alt = v.name || `Slide ${at + 1}`; say(v.count ? `${at + 1} of ${v.count}${v.hidden ? ', hidden' : ''}` : 'Empty'); notes.textContent = v.notes; notes.hidden = !v.notes; back.toggleAttribute('disabled', !at); next.toggleAttribute('disabled', at >= v.count - 1);
  }
  async function read(n: number): Promise<void> {   // rev only for a slide that is here: the answer is empty while the deck is as it was
    const v = await get(`?${new URLSearchParams({ id, view: '1', at: String(n), ...(has.has(n) ? { rev: String(rev) } : {}) })}`) as View | null; if (!v || gone) return;
    if (v.rev !== rev) { drop(); rev = v.rev; } const old = has.get(v.at); if (old) URL.revokeObjectURL(old.url); has.set(v.at, { ...v, url: URL.createObjectURL(new Blob([v.svg], { type: 'image/svg+xml' })) }); if (n === at) at = v.at; draw();
  }
  async function look(): Promise<void> {
    if (document.hidden || gone) return; if (busy) { again = true; return; } busy = true;
    try { if (!has.size) say('Opening'); do { again = false; await read(at); for (const n of [at + 1, at - 1]) { const v = has.get(at); if (!gone && v && n >= 0 && n < v.count && !has.has(n)) await read(n); } } while (again && !gone); if (!gone) draw(); }
    catch (e) { if (!gone) say((e as Error).message === 'no such deck' ? 'It is gone' : 'No connection'); } finally { busy = false; }
  }
  function go(by: number): void { const v = has.get(at), to = at + by; if (!v || to < 0 || to >= v.count) return; at = to; draw(); void look(); }
  room.addEventListener('pointerdown', (e) => { if (from) return; from = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0 }; room.setPointerCapture(e.pointerId); row.classList.remove('let'); });
  room.addEventListener('pointermove', (e) => { if (from?.id !== e.pointerId) return; const n = has.get(at)?.count ?? 0, dx = e.clientX - from.x; from.dx = (dx > 0 && !at) || (dx < 0 && at >= n - 1) ? dx / 4 : dx; row.style.transform = `translateX(${from.dx}px)`; });   // at an end it gives a little and comes back
  const up = (e: PointerEvent) => { if (from?.id !== e.pointerId) return; const { dx } = from; from = null; row.classList.add('let'); row.style.transform = ''; if (e.type === 'pointerup' && Math.abs(dx) > FAR) { row.classList.remove('let'); go(dx < 0 ? 1 : -1); } };
  room.addEventListener('pointerup', up); room.addEventListener('pointercancel', up);
  const every = setInterval(() => void look(), 4000), seen = () => { if (!document.hidden) void look(); }, key = (e: KeyboardEvent) => { const by = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key]; if (by && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); go(by); } }; document.addEventListener('visibilitychange', seen); document.addEventListener('keydown', key); setTimeout(() => void look());
  return { el: h('div', { class: 'ph-page deep ph-deck' }, h('style', {}, CSS), top, room, h('div', { class: 'pk-g' }, back, next), notes), draw() {}, dispose() { gone = true; clearInterval(every); drop(); document.removeEventListener('visibilitychange', seen); document.removeEventListener('keydown', key); } };
}
