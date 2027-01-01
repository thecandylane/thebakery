// What an agent has going beside its own turn: one subagent's own chat, live, over the pane. The list of them is drawn by the pane (agent-pane.ts).
// The list comes with the desk's state (live.ts), a subagent's own chat from /live/chat?id&sub while it is open.
import { empty, reduce } from './agent-run.ts';
import type { RunView, Sub } from './agent-run.ts';
import { bake } from './bake-icons.ts';
import { markEl } from './marks.ts';
import { chatEvents, newFeed } from './paseo-chat.ts';
import { h, lineUp } from './el.ts';

export const lasts = (x: Sub, now = Date.now()): string => { const s = Math.max(0, Math.round(((x.state === 'running' ? now : x.end) - x.at) / 1000)); return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`; };
const face = (x: Sub): Node => (x.kind === 'shell' ? bake('term') : markEl(x.state === 'running' ? 'working' : x.state === 'completed' ? 'done' : 'idle', x.state));

// A press in the sidebar on a subagent of an agent whose pane is not there yet: the pane finds it here.
export const wanted = new Map<string, string>();
export const showSub = (agent: string, sub: string): void => { wanted.set(agent, sub); document.dispatchEvent(new CustomEvent('desk-sub', { detail: agent })); };

export interface SubBox { over: HTMLElement; draw(l: readonly Sub[]): void; open(id: string): void; dispose(): void }
type Nodes = (run: () => RunView) => { node(it: RunView['items'][number]): HTMLElement; keep(seqs: Set<number>): void };
export function subBox(agent: string, nodes: Nodes): SubBox {
  const over = h('div', { class: 'asub', hidden: '' });
  let all: readonly Sub[] = [], shown = '', timer: ReturnType<typeof setTimeout> | undefined;

  function draw(l: readonly Sub[]) {
    all = l;
    const want = wanted.get(agent);
    if (want && l.some((x) => x.id === want)) { wanted.delete(agent); open(want); }
  }

  // ---- one subagent's own chat
  function shut() { shown = ''; clearTimeout(timer); over.hidden = true; over.replaceChildren(); }
  function open(id: string) {
    const x = all.find((s) => s.id === id); if (!x) return;
    clearTimeout(timer); shown = id;
    const back = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': 'sub-back', title: 'Back' }, '‹ Back'), mark = h('span', { class: 'mk' }, face(x)), log = h('div', { class: 'alog', role: 'log', 'aria-label': x.title });
    back.addEventListener('click', shut);
    over.replaceChildren(h('div', { class: 'ashd' }, back, mark, h('b', { class: 'nm' }, x.title), h('span', { class: 'nt' }, x.note)), log); over.hidden = false;
    let feed = newFeed(), view = empty(), v = '', stick = true;
    const items = nodes(() => view);
    log.addEventListener('scroll', () => { stick = log.scrollTop + log.clientHeight >= log.scrollHeight - 12; });
    const pull = async () => {
      try {
        const r = document.hidden ? null : await fetch(`/live/chat?id=${encodeURIComponent(agent)}&sub=${encodeURIComponent(id)}&v=${encodeURIComponent(v)}`);
        if (shown !== id) return;
        if (r?.status === 200) {
          const c = await r.json(); if (shown !== id) return;
          if (feed.epoch && feed.epoch !== c.epoch) { feed = newFeed(); view = empty(); }
          feed.epoch = c.epoch; v = c.v; view.working = c.working;
          for (const e of chatEvents(feed, c.entries, c.working, c.cwd)) reduce(view, { ...e, seq: view.seq + 1 });
          items.keep(new Set(view.items.map((i) => i.seq)));
          lineUp(log, view.items.map((i) => items.node(i)));
          if (stick) log.scrollTop = log.scrollHeight;
          const now = all.find((s) => s.id === id); if (now) mark.replaceChildren(face(now));
        }
      } catch { /* the next look tries again */ }
      if (shown === id) timer = setTimeout(pull, 1000);
    };
    void pull(); back.focus({ preventScroll: true });
  }
  over.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } });
  const hear = (e: Event) => { if ((e as CustomEvent).detail === agent) draw(all); };
  document.addEventListener('desk-sub', hear);
  return { over, draw, open, dispose() { shut(); document.removeEventListener('desk-sub', hear); } };
}
