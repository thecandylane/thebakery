// A talk: the slides one after the other, over the whole screen, and what the speaker's view (windows/speaker.ts) hears of it. The two talk over a channel of the browser that has the deck's name; nothing of it leaves this Mac.
import { boxOf, finder } from './board-core.ts';
import type { Shape } from './board-core.ts';
import { bySlide, dressed, lookOf, slidesOf, slideSvg } from './deck-core.ts';

export type Go = 'on' | 'back' | 'first' | 'last' | 'black' | 'end';
export interface Now { at: number; black: boolean; since: number }   // at: the number of the slide among those shown; one past the last is the end
export type Said = { t: 'deck'; title: string; shapes: Shape[]; now: Now } | { t: 'now'; now: Now } | { t: 'over' } | { t: 'hello' } | { t: 'go'; to: Go };
export const channel = (id: string): BroadcastChannel => new BroadcastChannel(`bakery.slides.${id}`);
const KEYS: Record<string, Go> = { ArrowRight: 'on', ArrowDown: 'on', ' ': 'on', PageDown: 'on', Enter: 'on', n: 'on', ArrowLeft: 'back', ArrowUp: 'back', PageUp: 'back', Backspace: 'back', p: 'back', Home: 'first', End: 'last', b: 'black', '.': 'black', Escape: 'end' };
export const goOf = (e: KeyboardEvent): Go | undefined => (e.metaKey || e.ctrlKey || e.altKey ? undefined : KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]);
export const shown = (shapes: readonly Shape[]): Shape[] => slidesOf(shapes).filter((s) => !s.hide);
export function step(now: Now, to: Go, count: number): Now { if (to === 'black') return { ...now, black: !now.black }; if (now.black) return { ...now, black: false }; const at = to === 'on' ? now.at + 1 : to === 'back' ? now.at - 1 : to === 'first' ? 0 : to === 'last' ? count - 1 : now.at; return { ...now, at: Math.max(0, Math.min(count, at)) }; }   // out of the black the slide that was there comes first

let on: { stop(): void } | null = null;
export const playing = (): boolean => !!on;
export function play(o: { id: string; title: string; shapes: readonly Shape[]; from: string; href(pic: string): string; over(at: string): void }): void {
  const all = slidesOf(o.shapes), slides = shown(o.shapes), by = bySlide(o.shapes), look = lookOf(o.shapes); if (!slides.length || on) return; const start = all.findIndex((s) => s.id === o.from), first = slides.findIndex((s) => all.indexOf(s) >= start);
  let now: Now = { at: Math.max(0, first), black: false, since: Date.now() }, was = -1, idle: ReturnType<typeof setTimeout> | undefined, lock: { release(): Promise<void> } | undefined, done = false; const line = channel(o.id), say = (m: Said) => { line.postMessage(m); };
  const el = document.createElement('div'); el.className = 'play'; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); const page = document.createElement('div'), end = document.createElement('p'); page.className = 'page'; end.textContent = 'End'; el.append(page, end);
  const draw = () => { const s = slides[now.at]; if (now.at !== was) { was = now.at; page.innerHTML = s ? slideSvg(s, by.get(s.id) ?? [], look, o.href, ' ') : ''; for (const q of by.get(slides[now.at + 1]?.id ?? '') ?? []) if (q.pic) new Image().src = o.href(q.pic); } page.hidden = now.black || !s; end.hidden = now.black || !!s; el.setAttribute('aria-label', s ? `Slide ${now.at + 1} of ${slides.length}` : 'End'); };
  const go = (to: Go) => { if (to === 'end' || (to === 'on' && now.at >= slides.length && !now.black)) { stop(); return; } now = step(now, to, slides.length); draw(); say({ t: 'now', now }); };
  // On a slide a link opens; anywhere else a press goes on, and one at the left edge back.
  const press = (e: PointerEvent) => { if (e.button) return; const r = page.querySelector('svg')?.getBoundingClientRect(), s = slides[now.at]; if (r && s && !now.black) { const k = Math.min(r.width / 1280, r.height / 720), x = (e.clientX - r.left - (r.width - 1280 * k) / 2) / k, y = (e.clientY - r.top - (r.height - 720 * k) / 2) / k, l = (by.get(s.id) ?? []).map((q) => dressed(q, s, look)), find = finder(l), hit = l.findLast((q) => { const b = q.link ? boxOf(q, find) : null; return !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }); if (hit) { window.open(hit.link, '_blank', 'noopener,noreferrer'); return; } } go(e.clientX < innerWidth * 0.15 ? 'back' : 'on'); };
  const keys = (e: KeyboardEvent) => { const to = goOf(e); e.stopImmediatePropagation(); if (to) { e.preventDefault(); go(to); } else if (!e.metaKey && !e.ctrlKey) e.preventDefault(); }, moved = () => { el.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { el.classList.add('idle'); }, 2000); }, full = () => { if (!document.fullscreenElement) stop(); };
  function stop(): void { if (done) return; done = true; on = null; say({ t: 'over' }); line.close(); clearTimeout(idle); removeEventListener('keydown', keys, true); document.removeEventListener('fullscreenchange', full); if (document.fullscreenElement) void document.exitFullscreen().catch(() => { /* it is out already */ }); void lock?.release().catch(() => { /* gone with the page */ }); el.remove(); o.over((slides[now.at] ?? slides.at(-1)!).id); }
  line.onmessage = (e: MessageEvent<Said>) => { if (e.data.t === 'hello') say({ t: 'deck', title: o.title, shapes: [...o.shapes], now }); else if (e.data.t === 'go') go(e.data.to); };
  on = { stop }; el.addEventListener('pointerdown', press); el.addEventListener('contextmenu', (e) => { e.preventDefault(); go('back'); }); el.addEventListener('pointermove', moved); addEventListener('keydown', keys, true); document.body.append(el); draw(); moved(); el.focus({ preventScroll: true }); say({ t: 'deck', title: o.title, shapes: [...o.shapes], now });
  void el.requestFullscreen?.().then(() => { if (done) void document.exitFullscreen(); else document.addEventListener('fullscreenchange', full); }, () => { /* then it covers its own window */ });
  void (navigator as { wakeLock?: { request(k: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen').then((l) => { if (done) void l.release(); else lock = l; }, () => { /* the screen may go dark as always */ });
}
