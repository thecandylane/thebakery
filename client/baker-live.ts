// The Baker on live data: a real agent with a folder of its own (desk/server.ts makes it), in the agent's own pane, so it has the whole chat bar.
// Where it sits (docked on the right edge, or floating) is the host's business, as in baker-pane.ts.
import { agentPane } from './agent-pane.ts';
import type { AgentPane } from './agent-pane.ts';
import { needCard } from './baker-need.ts';
import type { Pane, PaneApi } from './baker-pane.ts';
import { needing, onChange } from './baker-run.ts';
import { pixelIcon } from './icons.ts';
import { toggleBar } from './kit.ts';
import { bakerId, setBaker } from './live.ts';
import { post } from './live-bridge.ts';
import { getState } from './store.ts';
import { h } from './el.ts';
import type { State } from './types.ts';

export function livePane(parent: HTMLElement, api: PaneApi, find: (id: string) => Promise<void>): Pane {
  const seg = toggleBar('Where the Baker sits', '', [['dock', 'Dock'], ['float', 'Float']] as const, api.place(), (p) => { if (p !== api.place()) api.setPlace(p); }), menu = h('span'), x = h('button', { class: 'cb-i sm bkp-more', type: 'button', 'aria-label': 'Close', title: 'Close' }, '✕');
  const head = h('div', { class: 'bkp-head' }, pixelIcon('baker', 2), h('b', {}, 'Baker'), h('span', { class: 'bkp-sp' }), seg.el, menu, x);
  const err = h('div', { class: 'cerr', role: 'alert' }), again = h('button', { class: 'k-btn sm', type: 'button' }, 'Try again');   // in the page only while it did not start
  const cards = h('div', { class: 'bkp-needs' }), box = h('div', { class: 'bkp-live' }), el = h('div', { class: 'bkp', 'data-place': api.place() }, head, cards, box);
  parent.append(el);
  let pane: AgentPane | null = null, of = '', words = '', busy = false, over = false;
  x.addEventListener('click', () => api.close());
  const seat = () => { el.dataset.place = api.place(); seg.set(api.place()); };
  const drop = () => { pane?.dispose(); pane?.el.remove(); pane = null; of = ''; };
  const say = (text: string) => { const ta = pane?.el.querySelector('textarea') as HTMLTextAreaElement | null; if (!ta) { words = text; return; } words = ''; ta.value = text; ta.dispatchEvent(new Event('input', { bubbles: true })); pane!.focus(); };
  async function get() {   // its agent: the one there is, or a new one
    if (busy || over) return;
    busy = true; box.replaceChildren();
    const r = await post('baker', {});
    if (r.ok && r.data?.id) { setBaker(r.data.id); await find(r.data.id); }
    busy = false;
    if (over || of) return;
    if (r.ok && getState().threads.some((t) => t.id === bakerId())) { draw(getState()); return; }
    err.textContent = r.error ?? 'The Baker did not start'; box.replaceChildren(err, again);
  }
  again.addEventListener('click', () => { void get(); });
  function draw(s: State) {
    if (of && !s.threads.some((t) => t.id === of)) { drop(); setBaker(''); }   // archived: the next one starts clean
    if (of !== bakerId() && s.threads.some((t) => t.id === bakerId())) {   // the first, or it moved and is another chat now
      drop(); of = bakerId(); pane = agentPane(of, { state: getState, nav: (kind, id) => api.go(kind, id) });
      box.replaceChildren(pane.el); menu.replaceChildren(pane.head.at(-1)!);
      if (words) say(words);
    }
    if (!of) { if (!err.isConnected) void get(); return; }
    pane!.state(s);
  }
  const asks = () => { const now = needing(); if (now.map((n) => n.card).join() !== cards.dataset.of) { cards.dataset.of = now.map((n) => n.card).join(); cards.replaceChildren(...now.map(needCard)); } }, quiet = onChange(asks);
  asks(); seat(); draw(getState());
  return { el, head, state(s) { seat(); draw(s); }, draft: say, dispose() { over = true; quiet(); drop(); el.remove(); } };
}
