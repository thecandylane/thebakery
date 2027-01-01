// The speaker's view of a talk (deck-play.ts), in a window of its own for the screen the others do not see: this slide, the next, the notes, the time gone by. Its keys and buttons turn the slides over there.
import type { Shape } from '../board-core.ts';
import { bySlide, lookOf, slideSvg } from '../deck-core.ts';
import { channel, goOf, shown } from '../deck-play.ts';
import type { Go, Now, Said } from '../deck-play.ts';
import { picHref } from '../deck-wire.ts';
import { hhmm } from '../units.ts';

const $ = (id: string) => document.getElementById(id)!, id = new URLSearchParams(location.search).get('id') ?? '', line = channel(id), say = (m: Said) => { line.postMessage(m); }, go = (to: Go) => { say({ t: 'go', to }); };
let slides: Shape[] = [], by = new Map<string, Shape[]>(), look = 'plain', now: Now | null = null, zero = 0;
const draw = () => {
  $('none').hidden = !!now; for (const e of document.querySelectorAll<HTMLElement>('header, main, footer')) e.hidden = !now; if (!now) return; const pic = (s: Shape | undefined, none: string) => (s ? slideSvg(s, by.get(s.id) ?? [], look, picHref, ' ') : none), s = slides[now.at];
  $('now').innerHTML = pic(s, 'End'); $('now').classList.toggle('dark', now.black); $('next').innerHTML = pic(slides[now.at + 1], s ? 'End' : ''); $('notes').textContent = s?.text ?? ''; $('notes').scrollTop = 0; $('count').textContent = s ? `Slide ${now.at + 1} of ${slides.length}` : 'End'; $('black').setAttribute('aria-pressed', String(now.black));
};
const tick = () => { const n = Math.max(0, Math.floor((Date.now() - zero) / 1000)), two = (v: number) => String(v).padStart(2, '0'); if (now) $('time').textContent = n < 3600 ? `${Math.floor(n / 60)}:${two(n % 60)}` : `${Math.floor(n / 3600)}:${two(Math.floor(n / 60) % 60)}:${two(n % 60)}`; $('clock').textContent = hhmm(Date.now()); };
line.onmessage = (e: MessageEvent<Said>) => { const m = e.data; if (m.t === 'deck') { slides = shown(m.shapes); by = bySlide(m.shapes); look = lookOf(m.shapes); document.title = m.title; now = m.now; zero = now.since; } else if (m.t === 'now' && now) now = m.now; else if (m.t === 'over') { now = null; close(); } else return; draw(); tick(); };
for (const to of ['back', 'on', 'black', 'end'] as const) $(to).addEventListener('click', () => { go(to); }); $('again').addEventListener('click', () => { zero = Date.now(); tick(); });
addEventListener('keydown', (e) => { const to = goOf(e), b = (document.activeElement as HTMLElement | null)?.closest('button'); if (!to || (b && (e.key === ' ' || e.key === 'Enter'))) return; e.preventDefault(); go(to); });
setInterval(tick, 500); say({ t: 'hello' }); setTimeout(draw, 400);
