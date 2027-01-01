import { connect, send, el } from './window.ts';
import { macView } from './mac.ts';

const app = document.getElementById('app')!;
const bars = new Map<string, HTMLElement>();

const live = await macView(app);   // with the desk's server behind it: this Mac, in full
connect(live ? undefined : (s) => {
  bars.clear();
  app.replaceChildren(el('div', { class: 'grp' }, s.machines.map((m) => {
    const node = m.kind === 'node';
    const bar = node ? el('span', { class: 'load', role: 'img' }, el('i')) : null;
    if (bar) { bars.set(m.id, bar); setLoad(bar, m.load ?? 0); }
    const cur = s.machine === m.id;
    return el('button', { class: 'mrow', 'aria-current': cur ? 'true' : null, onclick: () => send({ t: 'nav', kind: 'machine', id: m.id }) },
      el('span', { class: node ? 'sq bg-green' : 'sq bg-blue', 'aria-hidden': 'true' }),
      el('span', { class: 'x' }, m.id),
      bar,
      el('span', { class: 'cnt' }, node ? `${s.threads.filter((t) => t.machine === m.id).length} threads` : 'client'));
  })));
}, live ? undefined : (ev) => {
  if (ev.type !== 'machine.load') return;
  const bar = bars.get(ev.machine);
  if (bar) setLoad(bar, ev.load);
});

function setLoad(bar: HTMLElement, load: number): void {
  bar.setAttribute('aria-label', `load ${load} percent`);
  (bar.firstElementChild as HTMLElement).style.width = `${load}%`;
}
