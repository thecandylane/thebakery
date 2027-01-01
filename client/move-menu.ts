// "Go on at <machine>" in a chat's menu: what goes there and what stays, and the press (desk/move-work.ts). Off for each project until the owner turns it on, as a client's code may not be meant for that machine.
// New files go only when they are ticked; one named like a secret cannot be. Not on the phone, whose door does not know the press.
import { h, onPhone } from './el.ts';
import { post } from './live-bridge.ts';
import { bake } from './bake-icons.ts';
import { markPressed, mayGo, unmarkPressed } from './go-on.ts';
import { bakerId } from './live.ts';
import { livesRow } from './lives-on.ts';
import { getState } from './store.ts';
import { HOME } from './types.ts';
import type { Menu, Row } from './menu.ts';

interface Item { name: string; stays: string }
interface Look { on: boolean; project: string; changed: Item[]; loose: Item[] }

export function movePanel(menu: Menu | null, id: string, to: { id: string; title: string }, first: Look, open: (id: string) => void): void {
  let now = first;
  const take = new Set<string>(), err = h('div', { class: 'cerr', role: 'alert', hidden: '' });
  const wrong = (text: string) => { err.hidden = !text; err.textContent = text; };
  const sw = h('button', { class: 'k-sw', type: 'button', role: 'switch', 'aria-label': `Allowed for ${first.project}`, 'data-k': 'move-on' }), body = h('div', { class: 'rules-l', 'data-k': 'move-files' });
  const go = h('button', { class: 'k-btn go sm', type: 'button', 'data-k': 'move-go' }, `Go on at ${to.title}`) as HTMLButtonElement;
  const note = (text: string) => h('div', { class: 'k-nt' }, text);
  function draw() {
    sw.setAttribute('aria-checked', String(now.on)); go.disabled = !now.on;
    if (!now.on) { body.replaceChildren(note(`Off for ${now.project}. Turn it on only if its code may go to ${to.title}.`)); return; }
    const rows = (list: Item[], tick: boolean) => list.map((f) => {
      const box = tick && !f.stays ? h('input', { type: 'checkbox', ...(take.has(f.name) ? { checked: '' } : {}) }) as HTMLInputElement : null;
      box?.addEventListener('change', () => { if (box.checked) take.add(f.name); else take.delete(f.name); });
      return h('label', { class: 'rule' }, ...(box ? [box] : []), h('span', { class: 'nm' }, f.name), ...(f.stays ? [h('span', { class: 'k-nt' }, 'stays here')] : []));
    });
    body.replaceChildren(
      ...(now.changed.length ? [h('div', { class: 'k-hd' }, 'Changed, goes along'), ...rows(now.changed, false)] : []),
      ...(now.loose.length ? [h('div', { class: 'k-hd' }, 'New, tick what goes along'), ...rows(now.loose, true)] : []),
      ...(now.changed.length || now.loose.length ? [] : [note('Everything is committed')]));
  }
  sw.addEventListener('click', () => {
    sw.setAttribute('disabled', '');
    void post('moveto', { id, op: 'allow', on: !now.on }).then((r) => { sw.removeAttribute('disabled'); wrong(r.ok ? '' : r.error ?? 'failed'); if (r.ok) { now = r.data as Look; draw(); } });
  });
  go.addEventListener('click', () => {
    go.disabled = true; wrong(''); markPressed(id);
    void post('moveto', { id, op: 'go', to: to.id, take: [...take] }).then((r) => {
      const d = (r.data ?? {}) as { id?: string; said?: string; wait?: boolean };
      if (r.ok && d.id) { menu?.close(true); open(d.id); return; }
      if (r.ok && !d.said && !d.wait) { menu?.close(true); return; }   // it writes its handover now; the chat tells the rest
      unmarkPressed(id); go.disabled = false; wrong(r.ok ? d.said || 'It works. Press again after this turn' : r.error ?? 'failed');
    });
  });
  draw();
  menu?.set([{ body: h('div', { class: 'pf-form', 'data-k': 'move' }, h('label', { class: 'osw' }, h('span', {}, `Allowed for ${first.project}`), sw), body, err, h('div', { class: 'pf-ft' }, h('span', { class: 'grow' }), go)) }]);
}

export function moveRows(id: string, busy: boolean, menu: () => Menu | null, open: (id: string) => void): Row[] {
  const s = getState(), t = s.threads.find((x) => x.id === id);
  if (t?.real && id === bakerId() && !onPhone()) return [livesRow(menu)];
  if (!t?.real || t.machine !== HOME || onPhone() || !mayGo(id, { run: t.run })) return [];
  return s.machines.filter((m) => m.takes && m.id !== HOME).map((m): Row => {
    const to = { id: m.id, title: m.title ?? m.id }, away = m.online === false;
    return {
      id: `move-${m.id}`, label: `Go on at ${to.title}`, icon: bake('branch'), more: true, off: busy || away, ...(away ? { note: 'away' } : busy ? { note: 'after this turn' } : {}),
      run: (row) => {
        void post('moveto', { id, op: 'look' }).then((r) => { if (r.ok) movePanel(menu(), id, to, r.data as Look, open); else row.querySelector('.k-lb')!.textContent = r.error ?? 'failed'; });
        return false;
      },
    };
  });
}
