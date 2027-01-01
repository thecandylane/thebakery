// Where the phone opens: the Baker. A greeting, what waits for the owner, and the box to ask the Baker; its past talk is one press or one message away, in the same pane.
import { livePane } from './baker-live.ts';
import type { Pane } from './baker-pane.ts';
import { h, lineUp } from './el.ts';
import { bake } from './bake-icons.ts';
import { bakerId, born } from './live.ts';
import { iconEl } from './marks.ts';
import { chats, greeting, lineOf, yes } from './phone-order.ts';
import { button, parts } from './phone-parts.ts';
import type { Screen } from './phone-parts.ts';
import { answerAgent, getState, runOf } from './store.ts';
import type { NavKind, State } from './types.ts';

interface Way { left(top?: true): HTMLElement; plus(): HTMLElement; go(to: object): void; openChat(id: string): void; nav(kind: NavKind, id: string): void; talk(): boolean; find(id: string): Promise<void> }
const failed = new Map<string, string>();   // why an answer did not go, by request
export function homeScreen(way: Way): Screen {
  const keep = parts(), hello = h('div', { class: 'ph-hello' }), box = h('div', { class: 'ph-box ph-talk' }), at = h('span', {});
  const top = (l: HTMLElement, sub: HTMLElement[]) => h('header', { class: 'ph-hd' }, l, h('div', { class: 'ph-ti' }, h('h1', {}, 'Baker'), h('small', {}, ...sub)), way.plus());
  const first = top(way.left(true), [at]), then = top(way.left(), []), el = h('div', { class: 'ph-page' }, first, then, hello, box);
  let pane: Pane | null = null, was: boolean | null = null;
  box.addEventListener('click', (e) => {
    const on = e.target as HTMLElement, it = on.closest('.alog > .it');
    for (const x of box.querySelectorAll('.tapped')) if (x !== it) x.classList.remove('tapped');
    it?.classList.add('tapped');
    if (!way.talk() && on.closest('.comp [data-k="send"]')) way.go({ talk: true });   // the pane has sent the words by now: the talk is where the answer comes
  });
  function waits(s: State): HTMLElement[] {
    const own = s.threads.find((t) => t.id === bakerId() && t.status === 'needs'), l = [...(own ? [{ id: own.id, title: 'Baker', runtime: own.real?.runtime ?? own.runtime, asking: [own.id] }] : []), ...chats(s, born, bakerId()).filter((c) => c.place === 'needs')];
    if (!l.length) return [];
    const rows = l.slice(0, 2).flatMap((c) => {
      const from = c.asking[0]!, a = runOf(from)?.asks[0], go = a && yes(a), why = a && failed.get(a.ask), open = () => way.openChat(c.id);
      return [keep.of(`w:${c.id}`, JSON.stringify([c.title, a]), () => h('div', { class: 'ph-ask' },
        button('ph-row', { 'data-chat': c.id }, open, iconEl(c.runtime, 'needs'), h('span', { class: 't' }, h('b', {}, c.title), h('small', { class: go ? 'q' : '' }, a ? lineOf(a) : ''))),
        go ? button('k-btn warn', { 'data-k': 'go', 'aria-label': `Go: ${c.title}` }, (e) => { const b = e.currentTarget as HTMLElement; b.setAttribute('disabled', ''); failed.delete(a.ask); void answerAgent(from, a.ask, 'allow', go).then((r) => { if (r.ok) return; b.removeAttribute('disabled'); failed.set(a.ask, String(r.error ?? 'It did not go')); draw(getState()); }); }, 'Go')
          : button('k-btn', { 'data-k': 'open', 'aria-label': `Open ${c.title}` }, open, 'Open'))), ...(why ? [h('div', { class: 'cerr', role: 'alert' }, why)] : [])];
    });
    if (l.length > 2) rows.push(keep.of('more', String(l.length), () => button('ph-more', { 'data-k': 'needs' }, () => way.go({ list: 'needs' }), `${l.length - 2} more`)));
    const card = keep.of('card', '', () => h('section', { class: 'ph-card needs', 'aria-label': 'Needs You' }));
    lineUp(card, rows);
    return [card];
  }
  function draw(s: State) {
    const talk = way.talk();
    if (pane) pane.state(s);
    else pane = livePane(box, { place: () => 'dock', setPlace: () => {}, canPop: () => false, go: (kind, id) => way.nav(kind as NavKind, id), close: () => {} }, way.find);
    if (talk !== was) {
      was = talk; el.classList.toggle('deep', talk); first.hidden = hello.hidden = talk; then.hidden = !talk;
      if (talk) { const log = box.querySelector('.alog'); if (log) log.scrollTop = log.scrollHeight; }
    }
    box.querySelector('.comp .ta')?.setAttribute('placeholder', talk ? 'Message' : 'Ask the Baker');
    if (talk) return;
    at.textContent = s.machines.filter((m) => m.kind === 'node' && m.online !== false).map((m) => m.title ?? m.id).join(' · ');
    const hi = greeting(new Date().getHours()), run = runOf(bakerId());
    lineUp(hello, [keep.of('hat', '', () => bake('agent', 6) as unknown as HTMLElement), keep.of('hi', hi, () => h('h1', {}, hi)), ...waits(s),
      ...(run?.items.length ? [keep.of('talk', String(run.working), () => button('k-btn ghost', { 'data-k': 'talk' }, () => way.go({ talk: true }), run.working ? 'Working' : 'Earlier messages'))] : [])]);
    keep.end();
  }
  return { el, draw, line: (s) => draw(s), dispose: () => pane?.dispose() };
}
