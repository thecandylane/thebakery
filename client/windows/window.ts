// The only link between a window page and the shell.
import { tips } from '../tips.ts';
import type { State, StoreEvent } from '../types.ts';
import { rippleAt } from '../ripple.ts';
tips();

export type Msg = { t: string } & Record<string, unknown>;
const handlers = new Map<string, (m: Msg) => void>();

export const on = (t: string, fn: (m: Msg) => void): void => { handlers.set(t, fn); };
export const send = (msg: Msg): void => parent.postMessage(msg, location.origin);

export { el } from '../el-on.ts';
export type { Child } from '../el-on.ts';

export function connect(onState?: (s: State) => void, onEvent?: (ev: StoreEvent) => void): void {
  addEventListener('message', (e) => {
    if (e.source !== parent || e.origin !== location.origin) return;
    const m = e.data as Msg | null;
    if (m && typeof m.t === 'string') handlers.get(m.t)?.(m);
  });
  on('ripple', (m) => {
    const { x, y, r } = m;
    if (typeof x === 'number' && typeof y === 'number' && typeof r === 'number') rippleAt(document, x, y, r);
  });
  if (onEvent) on('event', (m) => onEvent(m.event as StoreEvent));
  if (onState) {
    on('state', (m) => {
      // A re-render replaces every control, so put keyboard focus back on the one at the same place.
      // Never from or onto a decision button: after one approval the next item's "Allow once" takes
      // its place. Only in the window the user is in, or a re-render here would pull focus away.
      const controls = () => [...document.querySelectorAll<HTMLElement>('button, input, textarea')];
      const was = document.activeElement;
      const at = document.hasFocus() && !was?.matches('.btn') ? controls().indexOf(was as HTMLElement) : -1;
      onState(m.state as State);
      const next = controls()[at];
      if (next && !next.matches('.btn')) next.focus({ preventScroll: true });
    });
  }
  send({ t: 'hello' });
}
