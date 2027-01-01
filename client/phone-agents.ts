// The phone's Agents screen: the Agents window as a list. Its model is agents-core.ts; an answer is the Inbox's own card, a row opens its chat.
import { ageOf, boxLine, busyOf, many, NONE, partOf, viewOf } from './agents-core.ts';
import type { Node, Side } from './agents-core.ts';
import type { Now } from '../desk/holds.ts';
import { h, lineUp } from './el.ts';
import type { iconEl } from './marks.ts';
import { getState, stopAgent } from './store.ts';
import type { runOf } from './store.ts';
import { machineName } from './types.ts';
import type { State } from './types.ts';

interface Keep { of(key: string, sig: string, build: () => HTMLElement): HTMLElement; end(): void }
export interface Ui {
  keep: Keep; head(title: string, sub: string, ...right: HTMLElement[]): HTMLElement; openChat(id: string): void; answer(id: string): HTMLElement | null; failed: Map<string, string>; runOf: typeof runOf;
  mark: typeof iconEl;   // handed over, not imported: a module two files need becomes a file of its own, and the first load grows
  icon(name: string, label: string, act: () => void): HTMLElement; button(cls: string, props: Record<string, string>, act: () => void, ...kids: (globalThis.Node | string)[]): HTMLElement;
}
const EVERY = 4000, HUE = { test: '#FFFF55', server: '#55FFFF', browser: '#FFB45E', branch: '#FF8CFF' }, HOLDS = { test: 'a test', server: 'a server', browser: 'a browser', branch: 'a branch' };

export function agentsScreen(ui: Ui): { el: HTMLElement; draw(s: State): void; dispose(): void } {
  const { keep, button } = ui, body = h('div', { class: 'ph-body' });
  let now: Now = NONE, sure = false, busy = false, gone = false, ids: string[] = [];
  const halt = ui.icon('halt', 'Stop all', () => { sure = !sure; draw(getState()); }) as HTMLButtonElement;
  const el = h('div', { class: 'ph-page' }, ui.head('Agents', '', halt), body);

  function row(n: Node, s: State, t: number, where: boolean): HTMLElement {
    const age = ageOf(n, t), lead = where ? s.threads.find((x) => x.id === n.lead)?.title ?? '' : '', sub = where ? [lead, machineName(s, n.machine)].filter(Boolean).join(' · ') : n.say, word = n.mark === 'needs' ? 'needs you' : n.stopped ? 'stopped' : n.mark;
    return keep.of(`r:${n.id}`, JSON.stringify([n.title, n.mark, n.stopped, n.runtime, n.holds, sub, age]), () => button('ph-row', { 'data-chat': n.id, 'aria-label': [n.title, word, sub, ...n.holds.map((k) => HOLDS[k]), age].filter(Boolean).join(', ') }, () => ui.openChat(n.id),
      ui.mark(n.runtime, n.mark === 'waits' ? 'idle' : n.stopped ? 'stopped' : n.mark), h('span', { class: 't' }, h('b', {}, n.title), h('small', {}, sub)), h('span', { class: 'ph-sqs', 'aria-hidden': 'true' }, ...n.holds.map((k) => h('i', { style: `background:${HUE[k]}` }))), h('span', { class: 'w' }, age)));
  }
  function machine(x: Side, s: State, t: number): HTMLElement[] {
    const helpers = x.nodes.filter((n) => n.lead).length, note = [helpers ? many(helpers, 'helper') : '', typeof x.machine.load === 'number' ? `${Math.round(x.machine.load)}% busy` : ''].filter(Boolean).join(', '), title = machineName(s, x.machine.id), card = keep.of(`c:${x.machine.id}`, '', () => h('div', { class: 'ph-card' }));
    lineUp(card, x.nodes.map((n) => row(n, s, t, false)));
    return [keep.of(`m:${x.machine.id}`, `${title}|${x.machine.online}|${note}`, () => h('h2', { class: 'ph-mq' }, h('i', { class: `dot${x.machine.online === false ? ' off' : ''}`, 'aria-hidden': 'true' }), title, ...(note ? [h('small', {}, note)] : []))), card];
  }
  function draw(s: State) {
    if (gone) return;
    const t = Date.now(), v = viewOf(s, now, { mark: '', machine: '', words: '' }), out: HTMLElement[] = [], needs = v.nodes.filter((n) => n.mark === 'needs'), tests = v.items.test;
    ids = busyOf(v); halt.disabled = !ids.length; if (!ids.length) sure = false; halt.setAttribute('aria-expanded', String(sure));
    if (sure) out.push(keep.of('sure', '', () => button('k-btn stop ph-go', { 'data-k': 'stop-all' }, () => { sure = false; for (const id of ids) stopAgent(id); draw(getState()); }, 'Stop them all?')));
    if (needs.length) {
      const card = keep.of('needs', '', () => h('div', { class: 'ph-card needs' }));
      lineUp(card, needs.map((n) => { const r = row(n, s, t, true), bad = ui.failed.get(n.id); return keep.of(`n:${n.id}`, JSON.stringify([r.getAttribute('aria-label'), ui.runOf(n.id)?.asks[0], bad]), () => { const a = ui.answer(n.id); return h('div', { class: 'ph-need' }, r, ...(a ? [a] : []), ...(bad ? [h('div', { class: 'cerr', role: 'alert' }, bad)] : [])); }); }));
      out.push(keep.of('h:needs', '', () => h('h2', { class: 'ph-gh needs' }, 'Needs You')), card);
    }
    if (tests.length) {
      const runs = tests.filter((x) => !x.place), wait = tests.filter((x) => x.place).sort((a, b) => a.place - b.place), line = boxLine('test', tests), next = wait.slice(0, 2).map((x) => x.title).join(', '), l = runs.length ? runs : wait.slice(0, 1);
      out.push(keep.of('h:tests', '', () => h('h2', { class: 'ph-gh' }, 'Tests')), keep.of('tests', JSON.stringify([l.map((x) => [x.title, x.key, partOf(x, t).toFixed(2)]), line, next]), () => h('div', { class: 'ph-card ph-test' }, ...l.flatMap((x, i) => [h('h3', {}, h('span', {}, x.title), ...(i ? [] : [h('small', {}, line)])),
        ...(x.place ? [] : [h('span', { class: 'k-bar', role: 'progressbar', 'aria-label': 'Time used', 'aria-valuenow': String(Math.round(partOf(x, t) * 100)), style: `--of:${partOf(x, t).toFixed(2)}` })])]), ...(next && runs.length ? [h('p', {}, `Next: ${next}`)] : []))));
    }
    const by = new Map([...v.mains, ...v.helpers].map((x) => [x.machine.id, { machine: x.machine, nodes: v.nodes.filter((n) => n.machine === x.machine.id && n.mark !== 'needs') }]));
    for (const x of by.values()) if (x.nodes.length) out.push(...machine(x, s, t));
    lineUp(body, out.length ? out : [keep.of('none', '', () => h('p', { class: 'ph-none' }, 'No agents'))]);
    keep.end();
  }
  // What the chats hold, asked only while the page is seen.
  async function read() {
    if (busy || gone || document.hidden || getState().demo) return; busy = true;
    try { const r = await fetch(`/live/holds?v=${encodeURIComponent(now.v)}`); if (r.status === 200) { now = await r.json() as Now; draw(getState()); } } catch { /* what was told last stays */ }
    busy = false;
  }
  const every = setInterval(() => { void read(); }, EVERY), seen = () => { if (!document.hidden) void read(); };
  document.addEventListener('visibilitychange', seen); void read();
  return { el, draw, dispose() { gone = true; clearInterval(every); document.removeEventListener('visibilitychange', seen); } };
}
