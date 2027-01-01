// Models on the phone, to look at only: the Mac this page came from cuts them (desk/solids.ts, view) and the phone draws the bodies. A finger turns the model, two bring it nearer and move it, two taps show all of it.
//   modelsScreen(ui)     the list with search
//   modelScreen(ui, id)  one of them
import { wire } from './docs-wire.ts';
import { h } from './el.ts';
import { toggleBar } from './kit.ts';
import { paperList } from './phone-papers.ts';
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';
import { drawn } from './solid-build.ts';
import { VIEWS } from './solid-core.ts';
import type { Box, V3 } from './solid-core.ts';
import { solidView } from './solid-view.ts';

interface View { rev: number; title: string; size: string[] | null; min?: V3; max?: V3; parts: { name: string; color: string; at: V3; turn: V3; pos: string; tri: string }[] }
const { get, call } = wire({ name: 'solids', one: 'model', clean: (x) => x as any[] }), bytes = (s: string): ArrayBuffer => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
const CSS = `
.pm-b { flex: 1; min-height: 0; position: relative; overflow: hidden; background: #fff; touch-action: none; user-select: none; -webkit-user-select: none } .pm-b canvas { position: absolute; inset: 0; width: 100%; height: 100% }
.pm-n { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 24px; text-align: center; background: #fff } .pm-n[hidden] { display: none }
.pm-g { flex: none; display: flex; justify-content: center; padding: 8px 12px calc(8px + env(safe-area-inset-bottom)) } #phone .pm-g .k-seg { height: 44px } #phone .pm-g .k-seg > button { padding: 0 14px; line-height: 40px }`;   // it comes with this page, so the first load of the phone stays small
export const modelsScreen = (ui: Ui): Part => paperList(ui, { title: '3D', search: 'Search models', none: 'No models', wire: { get, call } });

export function modelScreen(ui: Ui, id: string): Part {
  let v: View | null = null, gone = false, busy = false, moved = false, tap = 0, box: Box | null = null;
  const top = ui.head('3D', ''), h1 = top.querySelector('h1')!, sub = top.querySelector('small span')!, say = (t: string) => { if (sub.textContent !== t) sub.textContent = t; }, none = h('p', { class: 'pm-n', role: 'status', hidden: '' }), room = h('div', { class: 'pm-b' }, none), view = solidView(room);
  const looks = toggleBar('View', 'v-', Object.entries(VIEWS).map(([k, x]) => [k, x.label] as const), 'free', (k) => { const { yaw, pitch } = VIEWS[k]!; moved = false; looks.set(k); view.see({ yaw, pitch, flat: k !== 'free' }); view.fit(box); });
  if (!view.ok) { none.hidden = false; none.textContent = '3D cannot be drawn here: WebGL is off'; }
  async function look(): Promise<void> {
    if (document.hidden || busy || gone) return; busy = true;
    try {
      if (!v) say('Opening'); const n = await get(`?${new URLSearchParams({ id, view: '1', ...(v ? { rev: String(v.rev) } : {}) })}`) as View | null; if (gone) return;
      if (n) {
        const first = !v; v = n; h1.textContent = n.title; box = n.min && n.max ? { min: n.min, max: n.max } : null;
        if (view.ok) { const key = (i: number) => `${n.rev}:${i}`; view.add(n.parts.map((p, i) => [key(i), drawn({ pos: new Float32Array(bytes(p.pos)), tri: new Uint32Array(bytes(p.tri)) })] as const)); view.show(n.parts.map((p, i) => ({ id: String(i), key: key(i), at: p.at, turn: p.turn, color: p.color }))); view.keep(new Set(n.parts.map((_, i) => key(i)))); if (first) { const { yaw, pitch } = VIEWS.free!; view.see({ yaw, pitch }); } if (first || !moved) view.fit(box); }
      }
      say(v!.size ? `${v!.size.join(' × ')} mm` : 'Empty');
    } catch (e) { if (!gone) { const t = (e as Error).message; if (t === 'no such model') say('It is gone'); else if (/too big/.test(t)) { say(''); none.hidden = false; none.textContent = 'Too big for the phone'; } else say('No connection'); } } finally { busy = false; }
  }
  const held = new Map<number, [number, number]>(), at = (e: PointerEvent): [number, number] => { const r = room.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // The point under two fingers stays under them.
  const shift = (dx: number, dy: number) => { const { at: p } = view.look(), a = view.toScreen(p), o = view.ray(a[0], a[1]), q = view.ray(a[0] - dx, a[1] - dy), far = (r: { from: V3; way: V3 }) => { const f = o.way, k = (f[0] * (p[0] - r.from[0]) + f[1] * (p[1] - r.from[1]) + f[2] * (p[2] - r.from[2])) / (f[0] * r.way[0] + f[1] * r.way[1] + f[2] * r.way[2]); return r.from.map((x, i) => x + r.way[i]! * k) as V3; }; view.see({ at: far(q) }); };
  room.addEventListener('pointerdown', (e) => { room.setPointerCapture(e.pointerId); held.set(e.pointerId, at(e)); if (held.size > 1) tap = 0; else if (e.timeStamp - tap < 300) { tap = 0; moved = false; view.fit(box); } else tap = e.timeStamp; });
  room.addEventListener('pointermove', (e) => {
    const was = held.get(e.pointerId); if (!was || !v) return; const now = at(e), other = [...held].find(([k]) => k !== e.pointerId)?.[1], dx = now[0] - was[0], dy = now[1] - was[1]; held.set(e.pointerId, now); if (Math.hypot(dx, dy) > 3) tap = 0;
    const l = view.look(); if (other) { moved = true; const far = (p: [number, number]) => Math.max(10, Math.hypot(p[0] - other[0], p[1] - other[1])), k = far(now) / far(was), { w, h: tall } = view.size, mx = (now[0] + other[0]) / 2 - w / 2, my = (now[1] + other[1]) / 2 - tall / 2; view.see({ zoom: l.zoom * k }); shift(dx / 2 + mx * (1 - k), dy / 2 + my * (1 - k)); } else { looks.set('free'); view.see({ yaw: l.yaw - dx * 0.5, pitch: l.pitch + dy * 0.5, flat: false }); }
  });
  const up = (e: PointerEvent) => { held.delete(e.pointerId); }; room.addEventListener('pointerup', up); room.addEventListener('pointercancel', up);
  const every = setInterval(() => void look(), 4000), back = () => { if (!document.hidden) void look(); }, turned = () => { setTimeout(() => { if (!moved && v && !gone) view.fit(box); }, 50); }; document.addEventListener('visibilitychange', back); addEventListener('resize', turned); setTimeout(() => void look());
  return { el: h('div', { class: 'ph-page deep ph-model' }, h('style', {}, CSS), top, room, h('div', { class: 'pm-g' }, looks.el)), draw() {}, dispose() { gone = true; clearInterval(every); view.keep(new Set()); view.canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); document.removeEventListener('visibilitychange', back); removeEventListener('resize', turned); } };
}
