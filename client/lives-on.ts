// "Lives on" in the menu of the Baker's main chat: the machine it lives on, and the list to choose another (desk/baker-desk.ts, settle). Not on the phone, whose door does not know the press.
import { bake } from './bake-icons.ts';
import { h } from './el.ts';
import { bakerId } from './live.ts';
import { post } from './live-bridge.ts';
import { openMenu } from './menu.ts';
import type { Menu, Part, Row } from './menu.ts';
import { getState, runOf } from './store.ts';

interface Homes { home: string; list: { id: string; title: string; no?: string }[] }
const moving = () => runOf(bakerId())?.goon?.on === true;

// to: the machine that was just pressed. sure: the Baker's machine does not answer, and the next press makes a new one here.
function show(menu: Menu | null, d: Homes, said = '', to = '', sure = false): void {
  const go = (id: string) => {
    show(menu, d, '', id);
    void post('baker', { home: id, ...(sure ? { anew: true } : {}) }).then((r) => {
      if (r.ok && r.data?.gone) show(menu, d, 'Its machine is away, so its past stays there', '', true);
      else if (!r.ok) show(menu, d, r.error ?? 'failed');
      else if (!r.data?.moving) menu?.close(true);   // moving: the row says so until it is there
    });
    return false;
  };
  const busy = !!to || moving(), last = runOf(bakerId())?.goon?.said, words = said || (to ? '' : last ?? '');
  menu?.set([
    ...d.list.map((m): Part => { const here = m.id === d.home, note = m.id === to ? 'Moving' : m.no; return { id: `home-${m.id}`, label: sure && !here && !m.no ? 'Start a new one here?' : m.title, on: here, off: busy || !!m.no, ...(note ? { note } : {}), run: () => (here ? undefined : go(m.id)) }; }),
    ...(words ? [{ body: h('div', { class: 'k-hd', role: 'status' }, words) }] : []),
  ]);
}

export function livesRow(menu: () => Menu | null): Row {
  const s = getState(), at = s.threads.find((t) => t.id === bakerId())?.machine, name = s.machines.find((m) => m.id === at)?.title ?? '', note = moving() ? 'Moving' : name;
  return {
    id: 'lives', label: 'Lives on', icon: bake('world'), more: true, ...(note ? { note } : {}),
    run: (row) => { void post('baker', { homes: true }).then((r) => { if (r.ok) show(menu(), r.data as Homes); else row.querySelector('.k-lb')!.textContent = r.error ?? 'failed'; }); return false; },
  };
}

// The Baker's machine is off and nothing is known of its chat, so there is no pane and no menu of it: this row alone.
export function livesMenu(): HTMLElement {
  const b = h('button', { class: 'cb-i sm', type: 'button', 'data-k': 'menu', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Agent', title: 'Agent' }, '⋯');
  b.addEventListener('click', () => { let m: Menu | null = null; m = openMenu(b, 'Agent', [livesRow(() => m)]); });
  return b;
}
