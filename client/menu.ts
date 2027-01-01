// One menu for the + of a panel and the pills of the chat bar: rows with an icon, a note and a key, heads, lines, and a search field when the list is long.
// One is open at a time. Arrows move, Enter picks, Escape closes and gives the keyboard back.
import { h } from './el.ts';

export interface Row { id: string; label: string; icon?: Node; key?: string; note?: string; on?: boolean; off?: boolean; more?: boolean; run?(row: HTMLElement): unknown }   // run gives false: the menu stays
export type Part = Row | { head: string; icon?: Node } | { body: HTMLElement } | '-';
export interface Menu { el: HTMLElement; from: HTMLElement; close(back?: boolean): void; set(parts: Part[], search?: string, ask?: (q: string) => Promise<Part[]>): void }   // ask: the rows come from what is typed
// What a row opens may be loaded when it is pressed. When that does not come the row says so; pressed again, it is asked for again.
export const unloaded = (row: HTMLElement): void => { const l = row.querySelector('.k-lb'); if (l) l.textContent = 'It did not load'; };
const isRow = (p: Part): p is Row => typeof p === 'object' && 'id' in p;

let now: Menu | null = null;
export const closeMenus = (): void => now?.close();
export function openMenu(from: HTMLElement, label: string, first: Part[], search?: string, at?: { x: number; y: number }): Menu | null {   // at: under the pointer, for a right click
  if (now) { const same = now.from === from && !at; now.close(same); if (same) return null; }   // its own button closes it
  const list = h('div', { class: 'k-list' }), field = h('input', { class: 'k-find', type: 'text', 'aria-label': 'Search', spellcheck: 'false', autocomplete: 'off' });
  const el = h('div', { class: 'k-menu big', role: 'menu', 'aria-label': label }, field, list);
  let parts = first, ask: ((q: string) => Promise<Part[]>) | undefined, turn = 0, timer: ReturnType<typeof setTimeout> | undefined;
  const fetchRows = async () => { const mine = ++turn, got = await ask!(field.value); if (now === menu && mine === turn) { parts = got; paint(); place(); } };
  const rows = () => [...list.querySelectorAll<HTMLButtonElement>('.k-mi:not([disabled]), .swatches button')];
  const paint = () => {
    const words = (ask ? '' : field.value).toLowerCase().split(/\s+/).filter(Boolean), out: HTMLElement[] = [];
    let head: HTMLElement | null = null, line = false;
    for (const p of parts) {
      if (p === '-') { line = out.length > 0; continue; }
      if ('body' in p) { out.push(p.body); continue; }
      if (!isRow(p)) { head = h('div', { class: 'k-hd', role: 'presentation' }, ...(p.icon ? [p.icon] : []), p.head); continue; }
      if (!words.every((w) => `${p.label} ${p.note ?? ''}`.toLowerCase().includes(w))) continue;
      if (line) { out.push(h('div', { class: 'k-ln', role: 'separator' })); line = false; }
      if (head) { out.push(head); head = null; }
      const b = h('button', { class: 'k-mi', type: 'button', role: p.on === undefined ? 'menuitem' : 'menuitemradio', 'data-k': `m-${p.id}`, 'data-value': p.id, tabindex: '-1', ...(p.on === undefined ? {} : { 'aria-checked': String(p.on) }), ...(p.off ? { disabled: '' } : {}) },
        h('span', { class: 'k-ic' }, ...(p.icon ? [p.icon] : [])), h('span', { class: 'k-lb' }, p.label), ...(p.note ? [h('span', { class: 'k-nt' }, p.note)] : []), ...(p.key ? [h('kbd', { class: 'k-key' }, p.key)] : []), ...(p.more ? [h('span', { class: 'k-more', 'aria-hidden': 'true' }, '›')] : []));
      b.addEventListener('click', () => { if (p.run?.(b) !== false) menu.close(true); });
      out.push(b);
    }
    list.replaceChildren(...out);
  };
  // under its button, or over it when there is more room there; never past the edge of the screen
  const place = () => {
    if (!at && !from.isConnected && el.style.left) return;   // its button was drawn anew or is gone (Remove from sidebar): it stays where it is, with Undo in it
    const r = at ? { left: at.x, top: at.y, bottom: at.y - 4 } : from.getBoundingClientRect(), W = globalThis.innerWidth || 0, H = globalThis.innerHeight || 0, w = el.offsetWidth || 0, below = H - r.bottom - 10, above = r.top - 10, tall = list.scrollHeight + 50, down = below >= Math.min(tall, 460) || below >= above;
    el.style.maxHeight = `${Math.max(120, Math.min(460, down ? below : above))}px`;
    el.style.left = `${Math.round(Math.max(6, Math.min(r.left, W - w - 8)))}px`;
    el.style.top = down ? `${Math.round(r.bottom) + 4}px` : 'auto'; el.style.bottom = down ? 'auto' : `${Math.round(H - r.top) + 4}px`;
  };
  const outside = (e: Event) => { const n = e.target as Node; if (!el.contains(n) && (at || !from.contains(n))) menu.close(); };
  const menu: Menu = {
    el, from,
    set(p, find, from2) { parts = p; ask = from2; turn++; field.value = ''; if (ask) void fetchRows(); field.hidden = find === undefined; if (find !== undefined) field.placeholder = find; paint(); place(); (field.hidden ? list.querySelector<HTMLElement>('input, .k-mi[aria-checked="true"], .k-mi:not([disabled])') ?? list.querySelector<HTMLElement>('[aria-pressed="true"], button:not([disabled])') : field)?.focus({ preventScroll: true }); list.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView?.({ block: 'nearest' }); },
    close(back) { if (now !== menu) return; now = null; el.remove(); from.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); globalThis.visualViewport?.removeEventListener('resize', place); if (back && from.isConnected) from.focus({ preventScroll: true }); },
  };
  el.addEventListener('keydown', (e) => {
    const all = rows(), at = all.indexOf(document.activeElement as HTMLButtonElement), go = (i: number) => { e.preventDefault(); all[(i + all.length) % all.length]?.focus({ preventScroll: false }); };
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); menu.close(true); }
    else if (e.key === 'ArrowDown' || (e.key === 'ArrowRight' && all[at]?.closest('.swatches'))) go(at + 1);
    else if (e.key === 'ArrowUp' || (e.key === 'ArrowLeft' && all[at]?.closest('.swatches'))) go(at < 0 ? -1 : at - 1);
    else if (e.key === 'Enter' && document.activeElement === field) { e.preventDefault(); all[0]?.click(); }
    else if (e.key === 'Tab' && !el.querySelector('form, .ml')) menu.close(true);
    else if (!field.hidden && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && document.activeElement !== field && e.key !== ' ') field.focus({ preventScroll: true });   // typing searches
  });
  field.addEventListener('input', () => { if (!ask) { paint(); return; } clearTimeout(timer); timer = setTimeout(() => void fetchRows(), 250); });
  document.body.append(el);
  now = menu;
  from.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', outside, true);
  globalThis.visualViewport?.addEventListener('resize', place);   // a phone's keyboard goes: the button moves
  menu.set(first, search);
  return menu;
}
