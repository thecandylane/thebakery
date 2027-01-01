// The first run on a phone is one short hello; the guide itself stands on the desk (first-run.ts).
import { h } from './el.ts';
import { screen } from './first-view.ts';
import { post } from './live-bridge.ts';

export function hello(): void {
  document.head.append(h('link', { rel: 'stylesheet', href: 'first.css' }));
  const was = document.activeElement as HTMLElement | null, back = h('div', { class: 'f-back' }), rest = [...document.body.children].filter((x): x is HTMLElement => x instanceof HTMLElement && !x.inert);
  const shut = () => { back.remove(); for (const x of rest) x.inert = false; was?.focus?.(); void post('first', { op: 'phone' }); };
  back.append(screen({ step: 'hello', phone: true, ai: '', work: '', address: '', tasks: [], task: '', own: '', usage: false }, shut));
  back.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
  for (const x of rest) x.inert = true;
  document.body.append(back); back.querySelector<HTMLElement>('[data-main]')?.focus({ preventScroll: true });
}
