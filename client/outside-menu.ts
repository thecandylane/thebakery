// "Outside models" in a project's menu: may a small job of this project run on a model reached through a reseller, and what those jobs read
// (desk/engine/server/room.ts). Off until the owner says so. Not on the phone: the switch stays with the desk.
import { h, onPhone } from './el.ts';
import { post } from './live-bridge.ts';
import { bake } from './bake-icons.ts';
import type { Menu, Part, Row } from './menu.ts';
import { hhmm } from './units.ts';

export interface Outside { on: boolean; jobs: { at: number; model: string; state: string; why?: string; files: string[] }[] }

const when = (at: number) => `${new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${hhmm(at)}`;

export function outsideList(menu: Menu | null, space: string, name: string, first: Outside, back: () => void): void {
  let now = first;
  const sw = h('button', { class: 'k-sw', type: 'button', role: 'switch', 'aria-label': 'Outside models', 'data-k': 'outside-on' });
  const err = h('div', { class: 'cerr', role: 'alert', hidden: '' }), list = h('div', { class: 'rules-l', 'data-k': 'outside-jobs' });
  function draw() {
    sw.setAttribute('aria-checked', String(now.on));
    list.replaceChildren(...(now.jobs.length ? now.jobs.map((j) => h('div', { class: 'ojob' },
      h('div', {}, h('span', {}, when(j.at)), h('span', { class: 'nm' }, j.model), ...(j.state === 'done' ? [] : [h('span', { class: 'st' }, j.state)])),
      h('div', { class: 'files' }, j.files.join(', ') || 'No files'),
      ...(j.why ? [h('div', { class: 'why' }, j.why)] : []))) : [h('div', { class: 'files' }, 'None yet')]));
  }
  sw.addEventListener('click', () => {
    sw.setAttribute('disabled', '');
    void post('outside', { id: space, op: 'set', on: !now.on }).then((r) => {
      sw.removeAttribute('disabled');
      err.hidden = r.ok;
      if (!r.ok) { err.textContent = r.error ?? 'failed'; return; }
      now = r.data as Outside; draw();
    });
  });
  draw();
  const body = h('div', { class: 'pf-form outside', 'data-k': 'outside' }, h('label', { class: 'osw' }, h('span', {}, 'Allowed'), sw), err, h('div', { class: 'k-hd' }, `Jobs of ${name}`), list);
  const parts: Part[] = [{ id: 'outside-back', label: 'Outside models', icon: bake('back'), run: () => { back(); return false; } }, '-', { body }];
  menu?.set(parts);
}

export function outsideRow(space: string, name: string, menu: () => Menu | null, back: () => void): Row | null {
  if (onPhone()) return null;
  return {
    id: 'outside', label: 'Outside models', icon: bake('lock'), more: true,
    run: (row) => {
      void post('outside', { id: space, op: 'get' }).then((r) => {
        if (r.ok) outsideList(menu(), space, name, r.data as Outside, back);
        else row.querySelector('.k-lb')!.textContent = r.error ?? 'failed';
      });
      return false;
    },
  };
}
