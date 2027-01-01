// A card of the gate: what the Baker wants to do, and the owner's yes or no. By itself: the phone takes it without the pane (baker-live.ts).
import * as run from './baker-run.ts';
import { h } from './el.ts';

export function needCard(n: run.Need): HTMLElement {
  const yes = h('button', { class: 'k-btn warn', type: 'button', 'data-decide': 'allow' }, 'Allow once'), no = h('button', { class: 'k-btn ghost', type: 'button', 'data-decide': 'deny' }, 'Deny');
  yes.addEventListener('click', () => run.answerNeed(n.card, true));
  no.addEventListener('click', () => run.answerNeed(n.card, false));
  return h('div', { class: 'acard bkp-need', 'data-card': n.card, role: 'group', 'aria-label': 'Needs You' },
    h('div', { class: 'ahd' }, h('span', { class: 'need', 'aria-hidden': 'true' }, '!'), h('span', { class: 'cap' }, n.risk)),
    h('div', { class: 'q' }, n.title), h('div', { class: 'cmd' }, ...Object.values(n.args).map((v) => h('span', {}, `${v} `))), h('div', { class: 'row' }, yes, no));
}
