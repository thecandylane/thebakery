// The list behind the Rules row (rules-menu.ts): each rule with a cross, and a line to add one. Loaded when the row is pressed.
// The words are the owner's own; they are drawn as text.
import { h } from './el.ts';
import { post } from './live-bridge.ts';
import type { Menu } from './menu.ts';

export interface Rules { rules: { n: number; text: string }[]; full: boolean }

export function rulesList(menu: Menu | null, id: string, first: Rules): void {
  const box = h('div', { class: 'pf-form rules', 'data-k': 'rules' }), err = h('div', { class: 'cerr', role: 'alert', hidden: '' });
  const field = h('input', { class: 'k-find', type: 'text', 'aria-label': 'Add a rule', placeholder: 'Add a rule', 'data-k': 'rule-new', maxlength: '1000', autocomplete: 'off' });
  const list = h('div', { class: 'rules-l' }), full = h('div', { class: 'rules-full', hidden: '' }, 'Full: the oldest stay');
  const form = h('form', {}, field);
  let now = first;
  const send = async (change: { drop?: number; add?: string }) => {
    const r = await post('rules', { id, ...change });
    err.hidden = r.ok;
    if (!r.ok) { err.textContent = r.error ?? 'failed'; return false; }
    now = r.data as Rules; draw(); return true;
  };
  function draw() {
    full.hidden = !now.full;
    list.replaceChildren(...now.rules.map((rule) => {
      const x = h('button', { class: 'k-x', type: 'button', 'data-k': `rule-x-${rule.n}`, title: 'Take off', 'aria-label': `Take off: ${rule.text}` }, '×');
      x.addEventListener('click', () => { void send({ drop: rule.n }); });
      return h('div', { class: 'rule' }, h('span', { class: 'nm' }, rule.text), x);
    }));
  }
  const add = () => { const words = field.value.trim(); if (words) void send({ add: words }).then((ok) => { if (ok) field.value = ''; }); };
  form.addEventListener('submit', (e) => { e.preventDefault(); add(); });
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  box.append(h('div', { class: 'k-hd' }, 'Rules'), list, full, err, form);
  draw();
  menu?.set([{ body: box }]);
}
