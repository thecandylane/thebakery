// A creature walking over the text nudges the letters under its feet. Position only: no letter ever changes.
import { still } from './still.ts';
const SKIP = '.btn, .cmd, .card, button, input, textarea, [data-still]';
const MAX_HOSTS = 6, MAX_TEXT = 400, PUSH = 4, HOLD = 600, EASE = 450;

interface Split { host: Element; parts: { wrap: HTMLElement; text: Text }[]; chars: HTMLElement[]; timer?: ReturnType<typeof setTimeout> }
const active = new Map<Element, Split>();

// How far a letter at (cx, cy) moves away from the point (px, py): up to PUSH px, none at distance r or more.
export function pushOffset(cx: number, cy: number, px: number, py: number, r: number): [number, number] {
  const dx = cx - px, dy = cy - py, d = Math.hypot(dx, dy);
  if (d >= r) return [0, 0];
  if (d === 0) return [0, -PUSH];
  const k = (PUSH * (1 - d / r)) / d;
  return [dx * k, dy * k];
}

function split(doc: Document, host: Element): Split | null {
  const texts = [...host.childNodes].filter((n): n is Text => n.nodeType === 3 && !!(n as Text).data.trim());
  if (!texts.length) return null;
  const s: Split = { host, parts: [], chars: [] };
  for (const text of texts) {
    const wrap = doc.createElement('span');
    wrap.setAttribute('data-rip', '');
    wrap.setAttribute('role', 'img');
    wrap.setAttribute('aria-label', text.data);
    // Words stay whole (nowrap) so line breaks fall where they did; spaces stay plain text.
    for (const tok of text.data.split(/(\s+)/)) {
      if (!tok) continue;
      if (/^\s+$/.test(tok)) { wrap.append(tok); continue; }
      const word = doc.createElement('span');
      word.style.cssText = 'display:inline-block;white-space:nowrap';
      for (const ch of tok) {
        const c = doc.createElement('span');
        c.style.display = 'inline-block';
        c.setAttribute('aria-hidden', 'true');
        c.textContent = ch;
        word.append(c);
        s.chars.push(c);
      }
      wrap.append(word);
    }
    text.replaceWith(wrap);
    s.parts.push({ wrap, text });
  }
  return s;
}

function restore(s: Split): void {
  for (const c of s.chars) c.getAnimations().forEach((a) => a.cancel());
  for (const p of s.parts) p.wrap.replaceWith(p.text);   // no-op when a re-render already removed it
  active.delete(s.host);
}

function hostAt(doc: Document, x: number, y: number): Element | null {
  for (let e of doc.elementsFromPoint(x, y)) {
    const w = e.closest('[data-rip]');
    if (w) e = w.parentElement ?? e;
    if (e === doc.documentElement || e === doc.body || e.closest(SKIP)) continue;
    if (e.textContent!.length > MAX_TEXT) continue;
    if (active.has(e) || [...e.childNodes].some((n) => n.nodeType === 3 && (n as Text).data.trim())) return e;
  }
  return null;
}

export function rippleAt(doc: Document, x: number, y: number, r: number): void {
  const win = doc.defaultView;
  if (!win || still() || win.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (![x, y, r].every(Number.isFinite)) return;

  const hosts = new Set<Element>();
  for (let i = -1; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const h = hostAt(doc, i < 0 ? x : x + Math.cos(a) * r, i < 0 ? y : y + Math.sin(a) * r);
    if (h) hosts.add(h);
  }
  for (const host of hosts) {
    let s = active.get(host);
    if (!s) {
      if (active.size >= MAX_HOSTS) continue;
      const fresh = split(doc, host);
      if (!fresh) continue;
      s = fresh;
      active.set(host, s);
    }
    clearTimeout(s.timer);
    const done = s;
    s.timer = setTimeout(() => restore(done), HOLD);
    for (const c of s.chars) {
      const b = c.getBoundingClientRect();
      const [dx, dy] = pushOffset(b.left + b.width / 2, b.top + b.height / 2, x, y, r);
      if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], { duration: EASE, easing: 'ease-out' });
    }
  }
}
