// What helps while a formula is typed, in the open cell and in the field over the sheet: a menu of the functions that begin like the name, and one line that says what goes between the brackets.
// Univer's own list and help are switched off (desk/sheets/editor.ts). The keyboard stays where the words go; the page gives us the keys first.
import { h } from './el.ts';

export type Fns = Map<string, string[]>;   // a function -> what it takes, as shown: number1, [number2], ...
export interface Hint { name?: string; at?: number; fn?: string; arg?: number }   // name: what is typed of one, from `at` on. fn, arg: the brackets the caret is in, and which part of them
// engine: Univer's own names of the parts. optional: '?', may come again: '*'
export const parts = (l: string[]): string[] => { const out = l.map((x) => { const w = x.replace(/[?*]/g, '').replace(/_/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase(); return x.includes('?') ? `[${w}]` : w; }); return l.some((x) => x.includes('*')) ? [...out, '...'] : out; };
export function hint(t: string, caret: number): Hint {
  if (t[0] !== '=') return {}; const open: { fn: string; arg: number }[] = []; let quote = '';
  for (let i = 1; i < caret; i++) {
    const c = t[i]!; if (quote) { if (c === quote) quote = ''; continue; } if (c === '"' || c === "'") quote = c;
    else if (c === '(') open.push({ fn: /[A-Za-z][\w.]*$/.exec(t.slice(1, i))?.[0].toUpperCase() ?? '', arg: 0 }); else if (c === '{') open.push({ fn: '', arg: 0 }); else if (c === ')' || c === '}') open.pop(); else if (c === ',' && open.length) open.at(-1)!.arg++;
  }
  if (quote) return {}; const name = /[\w.!$':)\]]$/.test(t.slice(1, caret).replace(/[A-Za-z][\w.]*$/, '')) || /^[\w.(!:]/.test(t.slice(caret)) ? undefined : /[A-Za-z][\w.]*$/.exec(t.slice(1, caret))?.[0], at = open.findLast((x) => x.fn);
  return { ...(name ? { name, at: caret - name.length } : {}), ...(at ?? {}) };
}
// Which of the parts shown is the one being typed: those that come again are counted round.
export function part(l: string[], arg: number): number { if (arg < l.length) return arg; const first = l.findIndex((x) => x.includes('*')); if (first < 0) return -1; const again = l.length - first; return first + ((arg - first) % again); }

export interface Place { left: number; top: number; bottom: number }
export function help(fns: () => Map<string, string[]>, write: (text: string, caret: number) => void) {
  const list = h('div', { class: 'k-list', role: 'listbox', 'aria-label': 'Functions' }), menu = h('div', { class: 'k-menu big', id: 'fns', hidden: '' }, list), line = h('div', { class: 'k-tip', id: 'takes', role: 'status', hidden: '' }); document.body.append(menu, line);
  let now: { text: string; caret: number; at: number } | null = null, found: string[] = [], on = 0, no = '';   // no: Escape was pressed on this name
  const put = (e: HTMLElement, p: Place) => { e.hidden = false; const w = e.offsetWidth, tall = e.offsetHeight, down = p.bottom + tall + 8 <= innerHeight || p.top < tall + 8; e.style.left = `${Math.round(Math.max(6, Math.min(p.left, innerWidth - w - 8)))}px`; e.style.top = `${Math.round(down ? p.bottom + 4 : p.top - tall - 4)}px`; };
  const mark = (i: number) => { list.children[on]?.setAttribute('aria-selected', 'false'); on = (i + found.length) % found.length; const b = list.children[on] as HTMLElement; b.setAttribute('aria-selected', 'true'); b.scrollIntoView({ block: 'nearest' }); };
  const hide = () => { menu.hidden = line.hidden = true; now = null; found = []; list.replaceChildren(); };
  const take = () => { if (!now) return; const { text, caret, at } = now, fn = found[on]!, bare = !fns().get(fn)!.length, w = `${fn}(${bare ? ')' : ''}`; hide(); write(text.slice(0, at) + w + text.slice(caret), at + w.length); };
  menu.addEventListener('pointerdown', (e) => { e.preventDefault(); }); list.addEventListener('click', (e) => { const i = [...list.children].indexOf((e.target as Element).closest('.k-mi')!); if (i >= 0) { on = i; take(); } });
  list.addEventListener('pointermove', (e) => { const i = [...list.children].indexOf((e.target as Element).closest('.k-mi')!); if (i >= 0 && i !== on) mark(i); });
  return {
    up: (): boolean => !menu.hidden,
    hide(): void { no = ''; hide(); },
    show(text: string, caret: number, p: Place): void {
      const x = hint(text, caret), key = `${x.at} `, all = fns(); if (no && !(x.name && no === key)) no = ''; const to = x.name && !no && !/^(true|false)$/i.test(x.name) ? [...all.keys()].filter((f) => f.startsWith(x.name!.toUpperCase())).sort() : [];
      if (to.length) { now = { text, caret, at: x.at! }; line.hidden = true; if (menu.hidden || to.join() !== found.join()) { found = to; on = 0; list.replaceChildren(...to.map((f) => h('button', { class: 'k-mi', type: 'button', role: 'option', tabindex: '-1', 'aria-selected': 'false' }, f))); put(menu, p); list.scrollTop = 0; mark(0); } return; }
      const l = x.fn ? all.get(x.fn) : undefined; hide(); if (!l) return; const i = part(l, x.arg!), say = parts(l); line.replaceChildren(`${x.fn}(`, ...say.flatMap((w, k) => [k ? ', ' : '', k === i ? h('b', {}, w) : w]), ')'); put(line, p);
    },
    // Arrows choose, Tab or Enter takes, Escape closes. true: the key was for the menu.
    key(e: KeyboardEvent): boolean {
      if (menu.hidden || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return false;
      if (e.key === 'ArrowDown') mark(on + 1); else if (e.key === 'ArrowUp') mark(on - 1); else if (e.key === 'Enter' || e.key === 'Tab') take(); else if (e.key === 'Escape') { no = `${now!.at} `; hide(); } else return false; return true;
    },
  };
}
