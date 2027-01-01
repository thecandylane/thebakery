// Boards on the phone, to look at only: the Mac this page came from draws the board as one picture (desk/boards.ts, view), and two fingers bring it nearer.
//   boardsScreen(ui)     the list with search
//   boardScreen(ui, id)  one of them
import { wire } from './docs-wire.ts';
import { h } from './el.ts';
import { paperList } from './phone-papers.ts';
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';

interface View { rev: number; title: string; shapes: number; w: number; h: number; svg: string }
const { get, call } = wire({ name: 'boards', one: 'board', clean: (x) => x as any[] }), MOST = 6;
export const boardsScreen = (ui: Ui): Part => paperList(ui, { title: 'Whiteboard', search: 'Search boards', none: 'No boards', wire: { get, call } });

export function boardScreen(ui: Ui, id: string): Part {
  let v: View | null = null, url = '', gone = false, busy = false, z = 1, x = 0, y = 0, moved = false, tap = 0;
  const top = ui.head('Whiteboard', ''), h1 = top.querySelector('h1')!, sub = top.querySelector('small span')!, img = h('img', { class: 'pb-i', alt: '', draggable: 'false' }), fit = ui.button('k-btn pb-fit', { 'data-k': 'fit', hidden: '' }, () => { whole(); }, 'Fit all'), room = h('div', { class: 'pb-b' }, img, fit), say = (t: string) => { if (sub.textContent !== t) sub.textContent = t; };
  const least = () => Math.min(1, room.clientWidth / v!.w, room.clientHeight / v!.h), place = () => { if (!v) return; const W = v.w * z, H = v.h * z, in_ = (a: number, size: number, all: number) => (size <= all ? (all - size) / 2 : Math.max(all - size, Math.min(0, a))); x = in_(x, W, room.clientWidth); y = in_(y, H, room.clientHeight); img.style.width = `${W}px`; img.style.height = `${H}px`; img.style.transform = `translate(${x}px, ${y}px)`; fit.hidden = !moved; };   // as big as it is seen, so its letters stay sharp
  const whole = () => { if (!v) return; moved = false; z = least(); x = y = 0; place(); }, near = (to: number, cx: number, cy: number) => { const n = Math.max(least(), Math.min(MOST, to)); x = cx - ((cx - x) * n) / z; y = cy - ((cy - y) * n) / z; z = n; moved = z > least() * 1.01; };
  async function look(): Promise<void> {
    if (document.hidden || busy || gone) return; busy = true;
    try {
      if (!v) say('Opening'); const n = await get(`?${new URLSearchParams({ id, view: '1', ...(v ? { rev: String(v.rev) } : {}) })}`) as View | null; if (gone) return;
      if (n) { const was = url, first = !v; url = URL.createObjectURL(new Blob([n.svg], { type: 'image/svg+xml' })); img.src = url; await img.decode().catch(() => { /* it stays empty */ }); if (was) URL.revokeObjectURL(was); if (gone) { URL.revokeObjectURL(url); return; } v = n; h1.textContent = n.title; img.alt = n.title; img.hidden = !n.shapes; if (first || !moved) whole(); else place(); }
      say(v!.shapes ? `${v!.shapes} ${v!.shapes === 1 ? 'shape' : 'shapes'}` : 'Empty');
    } catch (e) { if (!gone) say((e as Error).message === 'no such board' ? 'It is gone' : 'No connection'); } finally { busy = false; }
  }
  const held = new Map<number, [number, number]>(), at = (e: PointerEvent): [number, number] => { const r = room.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  room.addEventListener('pointerdown', (e) => { if (fit.contains(e.target as Node)) return; room.setPointerCapture(e.pointerId); held.set(e.pointerId, at(e)); if (held.size > 1) tap = 0; else if (e.timeStamp - tap < 300) { tap = 0; if (moved) whole(); else { near(z * 2.5, ...at(e)); place(); } } else tap = e.timeStamp; });
  room.addEventListener('pointermove', (e) => {
    const was = held.get(e.pointerId); if (!was || !v) return; const now = at(e), other = [...held].find(([k]) => k !== e.pointerId)?.[1]; held.set(e.pointerId, now); if (Math.hypot(now[0] - was[0], now[1] - was[1]) > 3) tap = 0;
    if (other) { const far = (p: [number, number]) => Math.max(10, Math.hypot(p[0] - other[0], p[1] - other[1])), mid = (p: [number, number]): [number, number] => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2], a = mid(was), b = mid(now); x += b[0] - a[0]; y += b[1] - a[1]; near((z * far(now)) / far(was), ...b); } else { x += now[0] - was[0]; y += now[1] - was[1]; } place();
  });
  const up = (e: PointerEvent) => { held.delete(e.pointerId); }; room.addEventListener('pointerup', up); room.addEventListener('pointercancel', up);
  const every = setInterval(() => void look(), 4000), back = () => { if (!document.hidden) void look(); }, turned = () => { if (moved) place(); else whole(); }; document.addEventListener('visibilitychange', back); addEventListener('resize', turned); setTimeout(() => void look());
  return { el: h('div', { class: 'ph-page deep ph-board' }, top, room), draw() {}, dispose() { gone = true; clearInterval(every); if (url) URL.revokeObjectURL(url); document.removeEventListener('visibilitychange', back); removeEventListener('resize', turned); } };
}
