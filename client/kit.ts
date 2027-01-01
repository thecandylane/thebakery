// What the control kit (kit.css) shares between its places: arrow keys on tab strips and toggle bars (a roving tabindex), Space on a switch,
// and the parts that are more than one element: toggle bar, filter bar, picker with its menu. Importing it installs the key handling once.
const STOPS = '[role="tab"], [role="radio"]';
const stops = (g: Element) => [...g.querySelectorAll<HTMLElement>(STOPS)].filter((b) => !b.hidden && !b.hasAttribute('disabled') && b.getAttribute('aria-disabled') !== 'true');
const chosen = (b: Element) => b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-checked') === 'true';

// One stop of the group takes the Tab key: the chosen one, else the first. A strip calls this each time it has drawn or changed what is chosen.
export function rove(g: Element): void {
  const all = stops(g), on = all.find(chosen) ?? all[0];
  for (const b of all) b.setAttribute('tabindex', b === on ? '0' : '-1');
}

globalThis.document?.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement | null;
  if (!t?.closest || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ' && t.getAttribute('role') === 'switch') { e.preventDefault(); t.click(); return; }   // the keydown it stops is the click the browser would make on key up
  const tab = t.closest<HTMLElement>(STOPS), g = tab?.closest('.k-tabs, .k-seg');
  if (!tab || !g) return;
  if ((e.key === 'Enter' || e.key === ' ') && tab === t && t.tagName !== 'BUTTON') { e.preventDefault(); t.click(); return; }   // a tab that holds its own close button is not a <button>
  const all = stops(g), i = all.indexOf(tab), n = all.length;
  const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
  if (to < 0 || i < 0 || to === i) return;
  e.preventDefault();
  const b = all[to]!, key = b.dataset.k;
  b.focus({ preventScroll: true });
  b.click();
  // choosing may draw the strip again: the keyboard stays on the one chosen
  (b.isConnected || !key ? b : [...document.querySelectorAll<HTMLElement>('.k-tabs [data-k], .k-seg [data-k]')].find((x) => x.dataset.k === key))?.focus({ preventScroll: true });
});

const el = (tag: string, cls: string, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const n = document.createElement(tag);
  n.className = cls;
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};

// A toggle bar: one choice of a few. An option is its key, what it shows and what else its button carries; data-k is the prefix and the key.
// `pick` hears every press, one on the chosen option too: the place says what that means. `set` moves the choice and leaves the buttons, so the keyboard stays.
type Show = string | Node | readonly (Node | string)[];
export function toggleBar<K extends string>(label: string, prefix: string, options: readonly (readonly [K, Show, Record<string, string>?])[], now: string, pick: (key: K) => void): { el: HTMLElement; set(now: string): void } {
  const all = options.map(([k, show, more]) => {
    const b = el('button', '', { type: 'button', role: 'radio', 'data-k': prefix + k, ...more }, ...(Array.isArray(show) ? show : [show]) as (Node | string)[]);
    b.addEventListener('click', () => pick(k));
    return [k, b] as const;
  });
  const bar = el('span', 'k-seg', { role: 'radiogroup', 'aria-label': label }, ...all.map(([, b]) => b));
  const set = (to: string) => { for (const [k, b] of all) b.setAttribute('aria-checked', String(k === to)); rove(bar); };
  set(now);
  return { el: bar, set };
}

// A filter bar: a mark and a count for each state, pressed or not. A state with nothing in it is dim.
export function filterBar<K extends string>(label: string, prefix: string, states: readonly (readonly [K, Node, string, Record<string, string>?])[], pick: (key: K) => void): { el: HTMLElement; set(pressed: string, count: (key: K) => number): void } {
  const all = states.map(([k, mark, title, more]) => {
    const n = el('span', 'n'), b = el('button', 'k-chip', { type: 'button', 'data-k': prefix + k, title, ...more }, mark, n);
    b.addEventListener('click', () => pick(k));
    return { k, title, b, n };
  });
  return {
    el: el('div', 'k-fb', { role: 'group', 'aria-label': label }, ...all.map((x) => x.b)),
    set(pressed, count) {
      for (const { k, title, b, n } of all) {
        const c = count(k);
        n.textContent = String(c); b.classList.toggle('none', !c); b.setAttribute('aria-pressed', String(k === pressed)); b.setAttribute('aria-label', `${c} ${title}`);
      }
    },
  };
}

export interface Pill {
  el: HTMLButtonElement;
  value(): string;
  // the rows [value, text], the one chosen, and what to say while none is
  set(items: readonly (readonly [string, string])[], value: string, none?: string): void;
}

let open: { from: HTMLElement; menu: HTMLElement } | null = null;
function shut(back = false) {
  if (!open) return;
  const { from, menu } = open;
  open = null;
  document.removeEventListener('pointerdown', outside, true);
  menu.remove();
  from.setAttribute('aria-expanded', 'false');
  if (back) from.focus({ preventScroll: true });
}
function outside(e: Event) {
  const t = e.target as Node | null;
  if (open && !(t && (open.menu.contains(t) || open.from.contains(t)))) shut();
}

// A select pill: a button with ▾ that opens a glass menu with ✓ on the current row. `pick` hears a row that is not the current one.
export function pill(k: string, label: string, pick: (value: string) => void): Pill {
  let items: readonly (readonly [string, string])[] = [], cur = '', none = '';
  const text = el('span', 'k-t'), b = el('button', 'k-sel', { type: 'button', 'data-k': k, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, text, el('span', 'k-ar', { 'aria-hidden': 'true' }, '▾')) as HTMLButtonElement;
  const paint = () => {
    const now = items.find(([v]) => v === cur)?.[1] ?? (none || cur);
    text.textContent = now;
    b.setAttribute('aria-label', `${label}: ${now}`);
  };
  function show() {
    if (open?.from === b) { shut(true); return; }
    shut();
    const rows = items.map(([v, t]) => {
      const r = el('button', 'k-mi', { type: 'button', role: 'menuitemradio', 'aria-checked': String(v === cur), 'data-value': v, tabindex: '-1' }, el('span', 'k-ck', { 'aria-hidden': 'true' }, v === cur ? '✓' : ''), t);
      r.addEventListener('click', () => { shut(true); if (v !== cur) { cur = v; paint(); pick(v); } });
      return r;
    });
    const menu = el('div', 'k-menu', { role: 'menu', 'aria-label': label }, ...rows), r = b.getBoundingClientRect();
    menu.addEventListener('keydown', (e) => {
      const at = rows.indexOf(document.activeElement as HTMLElement), go = (i: number) => { e.preventDefault(); rows[(i + rows.length) % rows.length]?.focus({ preventScroll: true }); };
      if (e.key === 'ArrowDown') go(at + 1);
      else if (e.key === 'ArrowUp') go(at < 0 ? -1 : at - 1);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(-1);
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); rows[at]?.click(); }   // the click the browser would make is stopped with the key
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); }
      else if (e.key === 'Tab') shut(true);   // back on the pill first, so Tab goes on from it and not from a row that is gone
    });
    // under the pill, or over it when the screen ends before the menu does
    const room = (globalThis.innerHeight || 0) - r.bottom, below = room >= rows.length * 22 + 12 || r.top < room;
    menu.style.left = `${Math.max(0, Math.round(r.left))}px`;
    if (below) menu.style.top = `${Math.round(r.bottom) + 2}px`; else menu.style.bottom = `${Math.max(0, Math.round((globalThis.innerHeight || 0) - r.top)) + 2}px`;
    document.body.append(menu);
    open = { from: b, menu };
    b.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    (rows.find((x) => x.getAttribute('aria-checked') === 'true') ?? rows[0])?.focus({ preventScroll: true });
  }
  b.addEventListener('click', show);
  b.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && open?.from !== b) { e.preventDefault(); show(); } });
  return {
    el: b,
    value: () => cur,
    set(list, value, empty = '') { items = list; cur = value; none = empty; paint(); if (open?.from === b) shut(); },
  };
}
