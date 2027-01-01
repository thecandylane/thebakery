// The Baker widget's one component: a head (the Baker, what waits for the owner, where it sits, a menu) over the action log as cards.
// Where it sits is the host's business: docked on the desk's right edge, floating as a desk window, or popped out into its own app window.
// The same pane is built in each; the head's placement buttons ask the host to move it. The body is one timeline: the action log as cards, and among them what the Baker
// itself said and did (its run, baker-run.ts, drawn with the agent pane's items). Its cards of the gate wait at the bottom, over the composer; the composer is drawn only where the Baker can answer.
import { h, onPhone } from './el.ts';
import { pixelIcon } from './icons.ts';
import { pill, toggleBar } from './kit.ts';
import type { Pill } from './kit.ts';
import { log, onLog, undo, clear } from './actions.ts';
import type { Entry } from './actions.ts';
import { flowCard } from './flow-card.ts';
import { itemNodes, sofarOf } from './agent-pane.ts';
import type { AskView, Item } from './agent-run.ts';
import { compacting } from './agent-run.ts';
import { needCard } from './baker-need.ts';
import * as run from './baker-run.ts';
import { runtimeName } from './store.ts';
import { answersOf, dropAnswers, keepAnswers, unsent } from './unsent.ts';
import { hhmm } from './units.ts';
import type { Place } from './settings.ts';
import type { State } from './types.ts';

export interface PaneApi {
  place(): Place;
  setPlace(p: Place): void;
  canPop(): boolean;                    // a popped-out window needs the app
  go(kind: string, id: string): void;
  close(): void;
}
export interface Pane {
  el: HTMLElement; head: HTMLElement;   // head: where a floating window is dragged from
  state(s: State): void;                // the store changed, or the placement did
  draft(text: string): void;            // words the person typed for the Baker: they wait in its composer
  dispose(): void;
}

// The 8 x 8 glyph of a kind of action, as the Baker board draws them, and its colour
const GLYPH: Record<string, [string, string]> = {
  folder: ['M0 1h3v1h5v5H0z', 'lgreen'], agent: ['M3 0h2v2H3zM2 3h4v3H2zM2 6h1v2H2zM5 6h1v2H5z', 'lcyan'],
  move: ['M0 3h5V1h1v1h1v1h1v2H7v1H6v1H5V5H0z', 'lcyan'], win: ['M0 1h8v6H0zM1 3h6v3H1z', 'white'],
  wid: ['M0 0h3v3H0zM5 0h3v3H5zM0 5h3v3H0zM5 5h3v3H5z', 'lmagenta'], log: ['M0 1h8v1H0zM0 3h6v1H0zM0 5h8v1H0zM0 7h4v1H0z', 'white'],
};
const KIND: Record<string, string> = { project: 'folder', space: 'folder', agent: 'agent', approval: 'agent', nav: 'move', window: 'win', mod: 'wid' };
// the glyph of an action id's kind: the cards here and the rows of the ⌘K bar
export function glyph(id: string): SVGSVGElement {
  const [d, c] = GLYPH[KIND[id.split('.')[0]!] ?? 'log']!, ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 8 8', width: '14', height: '14', 'shape-rendering': 'crispEdges', 'aria-hidden': 'true', class: 'ki' })) svg.setAttribute(k, v);
  svg.style.color = `var(--${c})`;
  p.setAttribute('d', d);
  p.setAttribute('fill', 'currentColor');
  svg.append(p);
  return svg;
}
const PLACE_NAME: Record<Place, string> = { dock: 'Dock', float: 'Float', pop: 'Pop out' };
const MODE: Record<string, string> = { ask: 'Ask', plan: 'Plan', edits: 'Accept edits', auto: 'Auto', dontask: "Don't ask", full: 'Full access' };
const ASKS: Record<string, string> = { command: 'Run', edit: 'Edit', network: 'Network', question: 'Question', other: 'Ask' };
const MAX_SEND = 100000, MAX_ITEMS = 200;
// its own calls of the tool server are the cards of the log, not tool lines (Claude names them mcp__bakery__*, Codex bakery/*)
const own = (it: Item) => it.k === 'tool' && /(^|[_/])bakery[_/]/.test(it.name);

// Makes the parent's children these, touching only the tail that differs: a card kept in place keeps its focus.
function sync(parent: HTMLElement, els: HTMLElement[]): void {
  const cur = [...parent.children];
  let i = 0;
  while (i < cur.length && i < els.length && cur[i] === els[i]) i++;
  if (i === cur.length && i === els.length) return;
  for (let j = cur.length - 1; j >= i; j--) cur[j]!.remove();
  parent.append(...els.slice(i));
}

export function createPane(parent: HTMLElement, api: PaneApi): Pane {
  const wait = h('button', { class: 'k-chip bkp-wait', type: 'button', hidden: '' });
  // made once and only what is chosen changes, so a click or a store tick never takes the keyboard off it
  const seg = toggleBar('Where the Baker sits', '', (['dock', 'float', ...(api.canPop() ? ['pop'] : [])] as Place[]).map((p) => [p, PLACE_NAME[p]] as const), api.place(), (p) => { if (p !== api.place()) api.setPlace(p); });
  const more = h('button', { class: 'cb-i sm bkp-more', type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, '⋯');
  const head = h('div', { class: 'bkp-head' }, pixelIcon('baker', 2), h('b', {}, 'Baker'), wait, h('span', { class: 'bkp-sp' }), seg.el, more);
  const list = h('div', { class: 'bkp-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'What the Baker did' });
  // the composer: the words, the runtime and the mode, Stop while it works, Send
  const words = unsent('chat'), ta = h('textarea', { class: 'ta', rows: '2', maxlength: String(MAX_SEND), 'aria-label': 'Message' });
  const cerr = h('div', { class: 'cerr', role: 'alert', hidden: '' });
  const stopBtn = h('button', { class: 'k-btn sm stop', type: 'button', 'data-k': 'stop' }, '■ Stop');
  const sendBtn = h('button', { class: 'k-btn sm go', type: 'button', 'data-k': 'send' }, 'Send ⏎');
  const rtP: Pill = pill('runtime', 'Runtime', (v) => { chose.runtime = v; chose.mode = (rts.find((r) => r.runtime === v)?.modes ?? []).includes(chose.mode) ? chose.mode : 'ask'; run.savePills(chose); void run.setMode(chose.mode); drawBar(); });
  const modeP: Pill = pill('mode', 'Mode', (v) => { chose.mode = v; run.savePills(chose); void run.setMode(v); });
  const form = h('div', { class: 'comp bkp-comp' }, ta, cerr, h('div', { class: 'crow' }, rtP.el, modeP.el, h('span', { class: 'grow' }), stopBtn, sendBtn));
  const el = h('div', { class: 'bkp', 'data-place': api.place() }, head, list);   // the composer joins once the app says which runtimes can answer
  parent.append(el);
  run.connect();
  let rts: run.Runtime[] = [];
  const chose = run.pills();

  let s: State | undefined, menu: HTMLElement | null = null;
  const shut = () => { menu?.remove(); menu = null; more.setAttribute('aria-expanded', 'false'); };
  const outside = (e: Event) => { if (menu && !menu.contains(e.target as Node) && e.target !== more) shut(); };
  document.addEventListener('pointerdown', outside, true);

  more.addEventListener('click', () => {
    if (menu) { shut(); return; }
    const item = (key: string, text: string, act: () => void) => { const b = h('button', { class: 'k-mi', type: 'button', role: 'menuitem', 'data-key': key }, text); b.addEventListener('click', () => { shut(); act(); }); return b; };
    menu = h('div', { class: 'k-menu bkp-menu', role: 'menu', 'aria-label': 'Baker' }, item('clear', 'Clear log', clear), item('close', 'Close', () => api.close()));
    menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); more.focus({ preventScroll: true }); } });
    const r = more.getBoundingClientRect();
    menu.style.top = `${Math.round(r.bottom) + 2}px`;
    menu.style.right = '8px';
    document.body.append(menu);
    more.setAttribute('aria-expanded', 'true');
    (menu.querySelector('.k-mi') as HTMLElement | null)?.focus({ preventScroll: true });
  });

  // the oldest request: a card of the Baker's is here, any other is in its agent's pane
  wait.addEventListener('click', () => {
    const a = s?.approvals[0];
    if (a?.thread === run.ID || (!a && run.asking().length)) list.querySelector('.acard')?.scrollIntoView({ block: 'nearest' });
    else if (a) api.go('thread', a.thread);
  });

  function card(e: Entry): HTMLElement {
    const state = e.undone ? h('span', { class: 'mk g-stop', title: 'Undone', 'aria-label': 'Undone' }, '↶') : e.ok ? h('span', { class: 'mk g-ok', 'aria-label': 'Done' }, '✓') : h('span', { class: 'mk g-bad', 'aria-label': 'Failed' }, '✗');
    const go = e.go ? h('button', { class: 'cb-i sm bkp-go', type: 'button', title: `Go to ${e.go[1]}`, 'aria-label': `Go to ${e.go[1]}` }, '↗') : null;
    go?.addEventListener('click', () => api.go(e.go![0], e.go![1]));
    const target = h('div', { class: 'bkp-tg' }, ...Object.values(e.args).map((v) => h('span', {}, v)), h('span', { class: 'mut' }, e.text));
    const undoBtn = e.canUndo && !e.undone ? h('button', { class: 'k-btn ghost sm', type: 'button' }, 'Undo') : null;
    undoBtn?.addEventListener('click', () => { void undo(e.n); });
    return h('div', { class: `bkp-card${e.ok ? '' : ' bad'}${e.by === 'baker' ? ' baker' : ''}`, 'data-n': e.n, 'data-id': e.id },
      h('div', { class: 'bkp-hd' }, glyph(e.id), h('b', {}, e.title), h('span', { class: 'bkp-sp' }), ...(go ? [go] : []), state),
      target,
      h('div', { class: 'bkp-ft' }, h('span', { class: 'mono mut' }, hhmm(e.at)), ...(e.by === 'baker' ? [h('span', { class: 'bkp-by' }, 'Baker')] : []), h('span', { class: 'bkp-sp' }), ...(undoBtn ? [undoBtn] : [])));
  }

  function seat() {
    const mine = api.place();
    el.dataset.place = mine;
    seg.set(mine);
  }
  // what waits for the owner: the store's approvals (the gate's cards among them) and the Baker's own asks
  let shownN = -1;
  function chip() {
    const n = (s?.approvals.length ?? 0) + run.asking().length;
    if (n === shownN) return;
    shownN = n;
    wait.hidden = n === 0;
    wait.replaceChildren(h('span', { class: 'need', 'aria-hidden': 'true' }, '!'), `Waiting ${n}`);
  }
  // Each card is built once and again only when it changed, so a store tick or a word the Baker streams never takes the keyboard off an Undo or an Allow.
  const kept = new Map<string, { sig: string; el: HTMLElement }>();
  const keep = (key: string, sig: string, make: () => HTMLElement): HTMLElement => {
    const k = kept.get(key);
    if (k && k.sig === sig) return k.el;
    const e = make();
    kept.set(key, { sig, el: e });
    return e;
  };
  const items = itemNodes(() => run.view, { git: () => '', err: () => {}, redraw: () => paint() });
  // Baker's own runtime asks (a command, a question): the same card as in the agent pane
  function askCard(a: AskView): HTMLElement {
    const say = (decision: string, text?: string) => { void run.answerAsk(a.ask, decision, text).then((e) => { cerr.hidden = !e; cerr.textContent = e; if (!e) dropAnswers(a.ask); }); };
    const flow = flowCard(a, (_a, decision, text) => say(decision, text)); if (flow) return flow;
    const head = h('div', { class: 'ahd' }, h('span', { class: 'need', 'aria-hidden': 'true' }, '!'), h('span', { class: 'cap' }, ASKS[a.kind] ?? 'Ask'));
    const box = (...kids: Node[]) => h('div', { class: 'acard', 'data-ask': a.ask, role: 'group', 'aria-label': 'Needs You' }, head, h('div', { class: 'q' }, a.title), ...kids);
    if (a.kind === 'question') {
      const opts = (a.options ?? []).map((o) => { const b = h('button', { class: 'k-btn ghost', type: 'button', 'data-option': o }, o); b.addEventListener('click', () => say('allow', o)); return b; });
      const field = h('textarea', { class: 'ans', rows: '1', 'data-k': 'answer-text', 'aria-label': 'Answer' }), go = h('button', { class: 'k-btn warn', type: 'button', 'data-k': 'answer' }, 'Answer');
      const reply = () => { if (field.value.trim()) say('allow', field.value); };
      field.value = answersOf(a.ask, a.title)?.texts[0] ?? '';
      field.addEventListener('input', () => keepAnswers(a.ask, a.title, { picks: [], texts: [field.value] }));
      go.addEventListener('click', reply);
      field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !onPhone()) { e.preventDefault(); reply(); } });
      return box(...(opts.length ? [h('div', { class: 'row' }, ...opts)] : []), h('div', { class: 'row' }, field, go));
    }
    const mk = (cls: string, text: string, decision: string) => { const b = h('button', { class: `k-btn ${cls}`, type: 'button', 'data-decide': decision }, text); b.addEventListener('click', () => say(decision)); return b; };
    return box(...(a.command ? [h('div', { class: 'cmd' }, a.command)] : []), ...(a.file ?? a.host ? [h('div', { class: 'where' }, (a.file ?? a.host)!)] : []),
      h('div', { class: 'row' }, mk('warn', 'Allow once', 'allow'), ...(a.session ? [mk('', 'Allow for session', 'allow-session')] : []), mk('ghost', 'Deny', 'deny')));
  }
  // At the bottom it stays there: as cards arrive, and as the list shrinks or grows (the composer joins late, a floating window is resized).
  let stick = true;
  const toEnd = () => { if (stick) list.scrollTop = list.scrollHeight; };
  list.addEventListener('scroll', () => { stick = list.scrollTop + list.clientHeight >= list.scrollHeight - 4; });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(toEnd) : null;
  ro?.observe(list);
  const sofar = h('span', { class: 'dn', 'aria-hidden': 'true' }), tick = () => { const t = sofarOf(run.view, sofar.previousElementSibling?.textContent ?? ''); if (sofar.textContent !== t) sofar.textContent = t; }, clock = setInterval(tick, 1000);
  function paint() {
    const rows: { at: number; el: HTMLElement }[] = log().map((e) => ({ at: e.at, el: keep('e:' + e.n, JSON.stringify([e.ok, e.text, e.undone, e.canUndo]), () => card(e)) }));
    const v = run.view, shown = v.items.filter((it) => it.k !== 'edit' && !own(it)).slice(-MAX_ITEMS);
    for (const it of shown) rows.push({ at: run.timeOf(it.seq), el: items.node(it.k === 'tool' ? { ...it, edits: [] } : it) });   // it has no folder of its own: no Keep and Undo to offer
    items.keep(new Set(shown.map((it) => it.seq)));
    rows.sort((a, b) => a.at - b.at);   // a stable sort: what has no time keeps its order
    const open = run.needing().map((n) => keep('n:' + n.card, '', () => needCard(n)));
    const asks = v.asks.map((a) => keep('a:' + a.ask, JSON.stringify(a), () => askCard(a)));
    const tool = v.working && !v.asks.length ? v.items.findLast((it) => it.k === 'tool' && it.ok === undefined) : undefined;
    const doing = compacting(v) ? 'Compacting' : tool?.k === 'tool' ? tool.title : '';
    const now = v.working && !v.asks.length && !open.length ? [keep('doing', doing, () => h('div', { class: 'bkp-now' }, h('span', { class: 'spin', 'aria-hidden': 'true' }, '◐'), h('span', { class: 'shim' }, doing || 'Thinking'), sofar))] : [];
    tick();
    sync(list, [...rows.map((r) => r.el), ...now, ...open, ...asks]);
    const live = new Set<HTMLElement>([...rows.map((r) => r.el), ...now, ...open, ...asks]);
    for (const [k, x] of kept) if (!live.has(x.el)) kept.delete(k);
    toEnd();
    bar();
    chip();
  }

  // ---- the composer
  const modesOf = () => rts.find((r) => r.runtime === chose.runtime)?.modes ?? [];
  function drawBar() {
    rtP.set(rts.map((r) => [r.runtime, runtimeName(r.runtime)]), chose.runtime);
    modeP.set(modesOf().map((m) => [m, MODE[m] ?? m]), chose.mode);
  }
  function bar() { stopBtn.hidden = !run.view.working && !run.asking().length; }
  async function send() {
    const text = ta.value.trim();
    if (!text) return;
    cerr.hidden = true;
    ta.value = ''; words.delete('baker'); el.dataset.draft = '';   // gone at once, so a second Enter sends nothing; back if it did not go
    const e = await run.say(text, { runtime: chose.runtime, mode: chose.mode });
    if (e) { cerr.hidden = false; cerr.textContent = e; if (!ta.value) { ta.value = text; words.set('baker', text); } }
  }
  sendBtn.addEventListener('click', () => { void send(); ta.focus({ preventScroll: true }); });
  stopBtn.addEventListener('click', () => { void run.stop(); });
  if (!ta.value) ta.value = words.get('baker') ?? '';
  ta.addEventListener('input', () => { cerr.hidden = true; words.set('baker', ta.value); });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void send(); } });
  if (run.can()) void run.runtimes().then((l) => {
    rts = l;
    if (!l.length) return;
    if (!l.some((r) => r.runtime === chose.runtime)) { chose.runtime = l[0]!.runtime; chose.mode = 'ask'; }
    if (!modesOf().includes(chose.mode)) chose.mode = modesOf()[0] ?? 'ask';
    drawBar();
    el.append(form);
  });
  const off = onLog(paint), offRun = run.onChange(paint);
  seat();
  paint();

  return {
    el, head,
    state(next) {
      s = next;
      chip();
      seat();
    },
    draft(text) { el.dataset.draft = text.slice(0, 2000); ta.value = text.slice(0, MAX_SEND); },
    dispose() { clearInterval(clock); off(); offRun(); ro?.disconnect(); shut(); document.removeEventListener('pointerdown', outside, true); el.remove(); },
  };
}
