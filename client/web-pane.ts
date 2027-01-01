// The browser pane. In the desk's own app (app.mjs) it is a <webview>: a real browser with its own cookies, back and forward. In a browser tab it is a
// frame, which shows this Mac's own dev servers and any site that lets itself be framed; the arrow opens the others in a tab.
// A page that moves in the document loads again, so the page lives in a layer over the panes (`layer`) and only follows its pane's place.
import { h } from './el.ts';
import { bake } from './bake-icons.ts';
import type { Piece } from './edit-pane.ts';

// What was typed, as an address: a host, a port of this Mac, or words to search for. Only http and https; never the desk itself.
export function addressOf(typed: string, desk = ''): string {
  const t = typed.trim();
  if (!t) return '';
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(t), url = /^https?:\/\//i.test(t) ? t : /^:?\d{2,5}(\/|$)/.test(t) ? `http://localhost:${t.replace(/^:/, '')}` : local ? `http://${t}` : /^[^\s/]+\.[a-z]{2,}(:\d+)?(\/|$)/i.test(t) ? `https://${t}` : '';
  try {
    const u = new URL(url || `https://www.google.com/search?q=${encodeURIComponent(t)}`);
    if (desk && /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i.test(u.hostname) && u.port === desk) return '';
    return u.href;
  } catch { return ''; }
}
export const inApp = (): boolean => /Electron\//.test(globalThis.navigator?.userAgent ?? '');
export const appName = (): string => (/BakeryOS|bakery-os/.test(globalThis.navigator?.userAgent ?? '') ? 'Bakery OS' : 'The Bakery');   // as the app calls itself

// A page in the layer that follows its pane's place (spot). place(on): at once; on, whether the pane is shown.
export function follow(spot: HTMLElement, layer: HTMLElement, page: () => HTMLElement | null): { place(on: boolean): void; stop(): void } {
  const place = (on: boolean) => {
    const el = page(); if (!el) return;
    const r = spot.getBoundingClientRect(), o = layer.getBoundingClientRect(), show = on && spot.isConnected && r.width > 0;
    el.style.visibility = show ? 'visible' : 'hidden';
    if (show) Object.assign(el.style, { left: `${r.left - o.left}px`, top: `${r.top - o.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => place(true)) : null;
  ro?.observe(spot); ro?.observe(layer);
  return { place, stop: () => ro?.disconnect() };
}

export function webPane(first: string, layer: HTMLElement, moved: (url: string, title: string) => void): Piece & { place(on: boolean): void } {
  const app = inApp(), spot = h('div', { class: 'web-spot' }), port = globalThis.location?.port ?? '';
  const b = (k: string, pic: string, label: string) => h('button', { class: 'cb-i sm', type: 'button', 'data-k': `web-${k}`, title: label, 'aria-label': label }, bake(pic));
  const back = b('back', 'back', 'Back'), next = b('next', 'next', 'Forward'), again = b('again', 'reload', 'Reload'), out = b('out', 'web', 'Open in a tab');
  const bar = h('input', { class: 'k-find sm web-at', type: 'text', 'aria-label': 'Address', placeholder: 'Address or search', 'data-k': 'web-at', spellcheck: 'false', autocomplete: 'off' });
  let url = addressOf(first, port), page: any = null;
  const steps = () => { back.toggleAttribute('disabled', !page?.canGoBack?.()); next.toggleAttribute('disabled', !page?.canGoForward?.()); };
  const show = () => { again.toggleAttribute('disabled', !url); out.toggleAttribute('disabled', !url); if (document.activeElement !== bar) bar.value = url; };
  function go(to: string) {
    if (!to) return;
    url = to;
    if (!page) {
      page = document.createElement(app ? 'webview' : 'iframe');
      page.className = 'web-page';
      if (app) {
        page.setAttribute('partition', 'persist:bakery-web'); page.setAttribute('allowpopups', ''); page.setAttribute('webpreferences', 'transparent=no');   // a dark page paints its own dark ground, as in any browser
        const at = () => { try { const u = page.getURL(); if (/^https?:/.test(u)) { url = u; moved(u, page.getTitle()); } steps(); show(); } catch { /* it is not ready yet */ } };
        for (const e of ['did-navigate', 'did-navigate-in-page', 'page-title-updated', 'did-stop-loading']) page.addEventListener(e, at);
        page.addEventListener('focus', () => spot.dispatchEvent(new Event('focusin', { bubbles: true })));
      } else page.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-downloads');
      page.setAttribute('src', to);
      layer.append(page); place(true);
    } else if (app) { try { page.loadURL(to).catch(() => { /* the page shows its own error */ }); } catch { page.setAttribute('src', to); } } else page.setAttribute('src', to);
    moved(url, ''); show();
  }
  const { place, stop } = follow(spot, layer, () => page);
  bar.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const to = addressOf(bar.value, port); if (to) { bar.blur(); go(to); } } else if (e.key === 'Escape') { e.preventDefault(); bar.value = url; bar.blur(); } });
  bar.addEventListener('focus', () => bar.select?.());
  back.addEventListener('click', () => page?.goBack()); next.addEventListener('click', () => page?.goForward());
  again.addEventListener('click', () => { if (app) page?.reload(); else page?.setAttribute('src', url); });
  out.addEventListener('click', () => { if (url) globalThis.open?.(url, '_blank', 'noopener'); });
  if (app) steps();
  show();
  if (url) go(url);
  return { el: spot, head: [...(app ? [back, next] : []), again, bar, out], focus: () => (url && page ? page : bar).focus({ preventScroll: true }), place, dispose() { stop(); page?.remove(); page = null; } };
}
