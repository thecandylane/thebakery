// What every screen of the phone is made of: parts kept between two draws, a button, an icon button, and what a list says of a chat.
import { bake } from './bake-icons.ts';
import { h } from './el.ts';
import type { Chat } from './phone-order.ts';
import type { State, StoreEvent } from './types.ts';

export interface Screen { el: HTMLElement; draw(s: State): void; line?(s: State, ev: StoreEvent): void; dispose?(): void }
// What a screen that is loaded later is given: its head, and the ways out of it.
export interface Ui { head(title: string, sub: string, ...right: HTMLElement[]): HTMLElement; back(): void; go(to: object): void; later(): void; plus(project?: string): HTMLElement }
// Builds a part once and again only when what it says changed, so a press and the keyboard are not lost to a redraw.
export function parts() {
  let had = new Map<string, { sig: string; el: HTMLElement }>(), now = new Map<string, { sig: string; el: HTMLElement }>();
  return {
    of(key: string, sig: string, build: () => HTMLElement): HTMLElement {
      const old = had.get(key), p = old?.sig === sig ? old : { sig, el: build() };
      now.set(key, p);
      return p.el;
    },
    end() { had = now; now = new Map(); },
  };
}
export const button = (cls: string, props: Record<string, string>, act: (e: Event) => void, ...kids: (Node | string)[]) => { const b = h('button', { class: cls, type: 'button', ...props }, ...kids); b.addEventListener('click', act); return b; };
export const icon = (name: string, label: string, act: () => void) => button('cb-i ph-ib', { 'aria-label': label, 'data-k': name }, act, bake(name, 2));
export const sayRow = (c: Chat, where = true) => [c.pics ? 'Pictures wait' : '', where ? c.project : '', where ? c.machine : '', c.helpers ? `${c.helpers} ${c.helpers === 1 ? 'helper' : 'helpers'}` : '', c.away].filter(Boolean).join(' · ');
