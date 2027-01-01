// A quick word for every icon: rest on a button and its name shows at once, beside it, instead of the browser's slow one. The word is the button's own title or label,
// so a control that already says it in letters gets none. The keyboard gets it too. Self-contained: a window's page has its own document and calls this for itself.
const WAIT = 120, NEAR = 'button, a[href], [role="button"], [role="img"], [title]';
const LOOK = 'position:fixed;z-index:9999;max-width:260px;padding:3px 8px;pointer-events:none;color:#000;background:#FFFF55;border:1px solid #000;box-shadow:2px 2px 0 rgba(0,0,0,.55);font:500 13px/16px system-ui,sans-serif;white-space:pre-line;-webkit-font-smoothing:antialiased';

// Pure. The word a control needs: '' when its own letters say it.
export function wordOf(title: string, label: string, letters: string): string {
  const word = (title || label).trim(), flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return word && !(flat(letters) && flat(letters).includes(flat(word))) ? word : '';
}

export function tips(doc: Document = document): void {
  let at: HTMLElement | null = null, tip: HTMLElement | null = null, late: ReturnType<typeof setTimeout> | undefined, held = '';
  const hide = () => {
    clearTimeout(late); tip?.remove(); tip = null;
    if (at && held && !at.getAttribute('title')) at.setAttribute('title', held);   // the browser's own is held back only while ours can show
    at = null; held = '';
  };
  const show = (el: HTMLElement, word: string) => {
    if (!el.isConnected) { hide(); return; }
    tip = doc.createElement('div'); tip.setAttribute('role', 'tooltip'); tip.className = 'k-tip'; tip.style.cssText = LOOK; tip.textContent = word;
    doc.body.append(tip);
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect(), w = doc.documentElement.clientWidth, high = doc.documentElement.clientHeight;
    tip.style.left = `${Math.round(Math.max(4, Math.min(w - t.width - 4, r.left + r.width / 2 - t.width / 2)))}px`;
    tip.style.top = `${Math.round(r.bottom + 6 + t.height <= high ? r.bottom + 6 : r.top - t.height - 6)}px`;
  };
  const over = (target: EventTarget | null) => {
    const el = (target as Element | null)?.closest?.(NEAR) as HTMLElement | null;
    if (el === at) return;
    hide();
    if (!el || el.matches('.k-page')) return;   // a page of a strip is seen as what it is, and its word would lie over the next one
    const word = wordOf(el.getAttribute('title') ?? '', el.getAttribute('aria-label') ?? '', el.textContent ?? '');
    if (!word) return;
    at = el; held = el.getAttribute('title') ?? '';
    if (held) el.removeAttribute('title');
    late = setTimeout(() => show(el, word), WAIT);
  };
  doc.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') over(e.target); });
  doc.addEventListener('pointerout', (e) => { if (!e.relatedTarget) hide(); });   // the pointer left the page
  doc.addEventListener('focusin', (e) => { if ((e.target as Element).matches?.(':focus-visible')) over(e.target); });
  for (const k of ['pointerdown', 'focusout', 'scroll', 'keydown']) doc.addEventListener(k, hide, true);
}
