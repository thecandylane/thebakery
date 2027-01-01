// The tray at the right end of the task bar, and the control center it opens: a glass popover of rounded modules,
// in the manner of the macOS Control Center.
//
// Interface (wave 2 fills the body behind it and keeps these signatures):
//   CenterApi   what the shell gives it
//   Center      what it gives back
//   createCenter(tray, pop, api): Center
//     tray: the <button id="tray"> in the task bar. The module fills it with the items of settings.tray (ids of TRAY in
//           settings.ts), in that order (the clock too), as small icons or values. Pressing it opens the center; dragging an item sideways reorders it.
//     pop:  the empty <div id="center" role="dialog" hidden> beside it. The module fills it with the modules.
// State it owns: open or shut, the edit state (each module gets a [data-show] switch for "show in the bar" and, when shown, two [data-move] buttons; it ends when the center shuts). What is shown in the tray lives in settings.tray and changes only through api.set.
// It opens and shuts with the tray, Escape (focus back on the tray) and a press outside, and is keyboard reachable.
import { h } from './tiles.ts';
import { TRAY } from './settings.ts';
import type { Settings } from './settings.ts';
import { markEl } from './marks.ts';
import { POWER_MODES, lowPower } from './still.ts';
import { post } from './live-bridge.ts';
import { hhmm } from './units.ts';
import { phoneTile } from './phone-tile.ts';
import { lineTile } from './line-tile.ts';
import { toggleBar } from './kit.ts';
import type { NavKind, State } from './types.ts';

export interface CenterApi {
  state(): State;
  settings(): Settings;
  set(patch: Partial<Settings>): void;     // sound, calm, fish, win, rate, marks, tray: validated, saved and applied
  nav(kind: NavKind, id: string): void;    // the load module: ('machine', id)
  demo(on?: boolean): boolean;             // reads, or sets, whether the demo feed runs
  mac?(): Promise<boolean>;                // whether the desk's server can steer this Mac: its controls then stand here in place of the load bars
}
export interface Center {
  state(s: State): void;   // the store changed: counts, load, the tray's values
  look(): void;            // settings changed: the switches and the tray's items
  tick(): void;            // the minute may have turned: the clock in the tray and in its module
  close(): void;
  isOpen(): boolean;
}

const day = () => new Date().toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase().replace(',', '');
const COUNTS = [['working', 'working'], ['needs', 'needs you'], ['idle', 'idle']] as const;
const NAMES: Record<string, string> = { sound: 'sound', calm: 'calm', fish: 'fishy chats', glass: 'glass', rate: '30 fps', marks: 'mark theme', solid: 'solid chat', pixel: 'pixel text', power: 'low power', demo: 'demo feed', clock: 'clock', counts: 'counts', load: 'machine load' };
const WIDE = ['power', 'clock', 'counts', 'load'];
// ids with `id` moved to the place `to` holds
const moved = (ids: string[], id: string, to?: string) => {
  const b = to === undefined ? -1 : ids.indexOf(to);
  if (b < 0 || id === to || !ids.includes(id)) return ids;
  const r = ids.filter((x) => x !== id);
  r.splice(b, 0, id);
  return r;
};
// The mark of low power in the tray, while it is on: a pixel battery in yellow on a 10 x 6 grid, a little charge left.
const BATTERY: readonly (readonly [number, number, number, number])[] = [[0, 0, 9, 1], [0, 5, 9, 1], [0, 1, 1, 4], [8, 1, 1, 4], [9, 2, 1, 2], [2, 2, 2, 2]];
function battery(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ width: '20', height: '12', viewBox: '0 0 10 6', fill: '#FFFF55', 'shape-rendering': 'crispEdges', class: 'px', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  for (const [x, y, w, hh] of BATTERY) {
    const r = document.createElementNS(ns, 'rect');
    for (const [k, v] of Object.entries({ x, y, width: w, height: hh })) r.setAttribute(k, String(v));
    svg.append(r);
  }
  return svg;
}
const POWER_WORDS: Record<string, string> = { auto: 'Auto', on: 'On', off: 'Off' };
// The speaker of the tray: a pixel speaker in white on a 9 x 8 grid, with two waves when sound is on and a small x when it is off.
const SPEAKER: readonly (readonly [number, number, number, number])[] = [[0, 3, 2, 2], [2, 2, 1, 4], [3, 1, 1, 6], [4, 0, 1, 8]];
const WAVES: readonly (readonly [number, number, number, number])[] = [[6, 2, 1, 1], [6, 5, 1, 1], [7, 3, 1, 2], [8, 1, 1, 1], [8, 6, 1, 1]];
const CROSS: readonly (readonly [number, number, number, number])[] = [[6, 3, 1, 1], [8, 3, 1, 1], [7, 4, 1, 1], [6, 5, 1, 1], [8, 5, 1, 1]];
function speaker(on: boolean): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ width: '18', height: '16', viewBox: '0 0 9 8', fill: '#FFFFFF', 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': on ? 'Sound on' : 'Sound off', class: 'px' })) svg.setAttribute(k, v);
  for (const [x, y, w, hh] of [...SPEAKER, ...(on ? WAVES : CROSS)]) {
    const r = document.createElementNS(ns, 'rect');
    for (const [k, v] of Object.entries({ x, y, width: w, height: hh })) r.setAttribute(k, String(v));
    svg.append(r);
  }
  return svg;
}
const pct = (n: number) => (Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 0);

export function createCenter(tray: HTMLButtonElement, pop: HTMLElement, api: CenterApi): Center {
  let editing = false, traySig = '', popSig = '', mac: HTMLIFrameElement | null = null, phones: HTMLElement | null = null, line: HTMLElement | null = null;
  const body = h('div', {}); pop.replaceChildren(body);   // the frame stands beside it: a redraw must not load it again
  // Whether This Mac stands in the center and how tall it was, kept from the last time: the center opens at its final size and nothing in it jumps.
  // The desk is asked at the start and at each open; only an answer that changes moves anything.
  const KEEP = 'bakery.center.v1';
  const kept = ((): { mac?: unknown; h?: unknown } => { try { const v = JSON.parse(localStorage.getItem(KEEP) ?? 'null'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } })();
  let macOk = kept.mac === true, measured = typeof kept.h === 'number' && kept.h >= 40 && kept.h <= 2000, macH = measured ? Math.round(kept.h as number) : 420;
  const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify({ mac: macOk, h: macH })); } catch { /* it opens as it can */ } };
  const askMac = () => { if (api.mac) void api.mac().catch(() => false).then((v) => { if (v === macOk) return; macOk = v; keep(); if (v) showMac(); else if (mac) { mac.remove(); mac = null; draw(); } }); };
  const nodes = (s: State) => s.machines.filter((m) => m.kind === 'node' && typeof m.load === 'number');
  const count = (s: State, k: string) => s.threads.filter((t) => t.status === k).length;
  // a switch: its label, whether it is on, and what pressing it does. The label never changes, so aria-checked and the lit look mean "on".
  const switches = (st: Settings): [string, string, boolean, () => void][] => [
    ['sound', 'sound', st.sound, () => api.set({ sound: !st.sound })],
    ['calm', 'calm', st.calm, () => api.set({ calm: !st.calm })],
    ['fish', 'fishy chats', st.fish, () => api.set({ fish: !st.fish })],
    ['glass', 'glass', st.win === 'glass', () => api.set({ win: st.win === 'glass' ? 'paper' : 'glass' })],
    ['rate', '30 fps', st.rate === 30, () => api.set({ rate: st.rate === 30 ? 60 : 30 })],
    ['marks', 'christmas', st.marks === 'christmas', () => api.set({ marks: st.marks === 'christmas' ? 'bakery' : 'christmas' })],
    ['solid', 'solid chat', st.ground === 'solid', () => api.set({ ground: st.ground === 'solid' ? 'glass' : 'solid' })],
    ['pixel', 'pixel text', st.text === 'pixel', () => api.set({ text: st.text === 'pixel' ? 'plain' : 'pixel' })],
    ['demo', 'demo feed', api.demo(), () => { api.demo(!api.demo()); drawTray(); draw(); }],
  ];
  // What is drawn from: the tray only reads what its items show, and the open center is rebuilt only when its structure changes
  // (counts and loads are patched in place, so a press is never lost to a redraw).
  const shown = (st: Settings) => [st.tray, st.sound, st.calm, st.fish, st.win, st.rate, st.marks, st.ground, st.text, st.power, lowPower(), api.demo()];
  const traySigOf = (s: State, st: Settings) => JSON.stringify([shown(st), st.tray.includes('counts') && COUNTS.map(([k]) => count(s, k)), st.tray.includes('load') && nodes(s).map((m) => pct(m.load!)), st.tray.includes('clock') && hhmm()]);
  const popSigOf = (s: State, st: Settings) => JSON.stringify([shown(st), editing, !!mac, !!s.phones, !!s.line, s.retire, nodes(s).map((m) => m.id)]);

  // what a module shows in the tray
  const item = (id: string, s: State, st: Settings): HTMLElement => {
    if (id === 'clock') return h('span', { class: 't-clock', 'data-tray': id }, hhmm());
    if (id === 'counts') return h('span', { 'data-tray': id }, COUNTS.map(([k]) => count(s, k)).join('/'));
    if (id === 'load') return h('span', { class: 't-load', 'data-tray': id }, ...nodes(s).map((m) => h('i', { style: `height:${Math.max(2, Math.round(pct(m.load!) * 0.14))}px` })));
    if (id === 'marks') return h('span', { 'data-tray': id }, markEl('working', st.marks));
    if (id === 'power') return h('span', { 'data-tray': id, class: 'off' }, 'low power');   // while it is on, the mark shows instead
    const on = switches(st).find(([k]) => k === id)?.[2];
    if (id === 'sound') return h('span', { 'data-tray': id, class: on ? 'on' : 'off' }, speaker(st.sound));
    const text = id === 'rate' ? `${st.rate} fps` : id === 'demo' ? (api.demo() ? 'demo' : 'paused') : id === 'glass' ? (on ? 'glass' : 'paper') : id;
    return h('span', { 'data-tray': id, class: on ? 'on' : 'off' }, text);
  };
  function drawTray() {
    const s = api.state(), st = api.settings(), sig = traySigOf(s, st);
    if (sig === traySig && tray.childNodes.length) return;
    traySig = sig;
    tray.replaceChildren(...(lowPower() ? [h('span', { class: 't-power', 'data-k': 'power-mark', role: 'img', 'aria-label': 'Low power', title: 'Low power' }, battery())] : []),   // seen at a glance while it is on
      ...st.tray.filter((t) => TRAY.includes(t) && (t !== 'demo' || s.demo) && (t !== 'power' || !lowPower())).map((id) => item(id, s, st)));   // the mark stands for its item
    if (!tray.childNodes.length) tray.append(h('span', { class: 'dim' }, '...'));
  }

  // one module of the grid; in the edit state it has a switch for "show in the bar"
  const mod = (id: string, s: State, st: Settings): HTMLElement => {
    if (id === 'clock') return h('div', { class: 'cc-mod cc-clock', 'data-mod': id }, h('div', { class: 'time' }, hhmm()), h('div', { class: 'day' }, day()));
    if (id === 'counts') return h('div', { class: 'cc-mod cc-counts', 'data-mod': id }, ...COUNTS.map(([k, label]) => h('span', { class: 'cc-n', 'data-count': k, title: label }, markEl(k), h('span', { class: 'n' }, String(count(s, k))))));
    if (id === 'load') {
      const rows = nodes(s).map((m) => {
        const b = h('button', { class: 'cc-m', 'data-k': `m-${m.id}`, 'aria-label': `${m.title ?? m.id} ${pct(m.load!)}%` }, h('span', {}, m.title ?? m.id), h('i', { style: `width:${pct(m.load!)}%` }));
        b.addEventListener('click', () => api.nav('machine', m.id));
        return b;
      });
      return h('div', { class: 'cc-mod cc-load', 'data-mod': id }, ...(rows.length ? rows : [h('span', { class: 'dim' }, 'no machines')]));
    }
    if (id === 'power') {   // Auto follows this Mac: on battery, or its own low power mode
      return h('div', { class: 'cc-mod cc-row', 'data-mod': id }, h('span', { class: 'cc-l' }, 'low power'), toggleBar('Low power', 'power-', POWER_MODES.map((m) => [m, POWER_WORDS[m]!] as const), st.power, (power) => api.set({ power })).el);
    }
    const [, label, on, press] = switches(st).find(([k]) => k === id)!;
    return h('div', { class: 'cc-mod cc-row', 'data-mod': id }, h('span', { class: 'cc-l' }, ...(id === 'marks' ? [markEl('working', st.marks)] : []), label), sw(id, label, on, press));
  };
  // the kit's switch, named by its module
  const sw = (key: string, label: string, on: boolean, press: () => void, extra: Record<string, string> = {}) => {
    const b = h('button', { class: 'k-sw', type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': label, 'data-k': key, ...extra });
    b.addEventListener('click', press);
    return b;
  };
  const show = (id: string, st: Settings): HTMLElement => {
    const on = st.tray.includes(id);
    const b = sw(`show-${id}`, `Show ${NAMES[id]} in the bar`, on, () => api.set({ tray: on ? st.tray.filter((t) => t !== id) : [...st.tray, id] }), { 'data-show': id });
    // a shown module also moves one place left or right (aria-disabled at the ends, so the keyboard stays on it)
    const at = st.tray.indexOf(id);
    const mv = (dir: -1 | 1) => {
      const to = st.tray[at + dir];
      const m = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-move': dir < 0 ? 'left' : 'right', 'data-k': `mv-${dir < 0 ? 'l' : 'r'}-${id}`, 'aria-label': `Move ${NAMES[id]} ${dir < 0 ? 'left' : 'right'}`, 'aria-disabled': String(to === undefined) }, dir < 0 ? '\u2039' : '\u203A');
      m.addEventListener('click', () => { const t = moved(st.tray, id, to); if (t !== st.tray) api.set({ tray: t }); });
      return m;
    };
    return h('div', { class: 'cc-ctl' }, h('span', { class: 'cc-l' }, 'Bar'), b, ...(on ? [h('span', { class: 'cc-mv' }, mv(-1), mv(1))] : []));   // the arrows wrap as one in a narrow cell
  };

  function tick() {
    for (const el of [...tray.querySelectorAll('[data-tray="clock"]'), ...pop.querySelectorAll('.cc-clock .time')]) el.textContent = hhmm();
    for (const el of pop.querySelectorAll('.cc-clock .day')) el.textContent = day();
  }
  function patch(s: State) {
    tick();   // a new state draws the tray anew with the minute of now: the module goes with it
    for (const [k] of COUNTS) { const n = pop.querySelector(`[data-count="${k}"] .n`); if (n) n.textContent = String(count(s, k)); }
    for (const b of pop.querySelectorAll('.cc-m')) {
      const m = nodes(s).find((n) => `m-${n.id}` === (b as HTMLElement).dataset.k);
      if (!m) continue;
      b.setAttribute('aria-label', `${m.id} ${pct(m.load!)}%`);
      b.querySelector('i')?.setAttribute('style', `width:${pct(m.load!)}%`);
    }
  }
  function draw() {
    if (pop.hidden) return;
    const s = api.state(), st = api.settings(), sig = popSigOf(s, st);
    if (sig === popSig) return patch(s);
    popSig = sig;
    const a = document.activeElement as HTMLElement | null, had = pop.contains(a) ? a?.dataset.k : '';
    const edit = sw('edit', 'Edit', editing, () => { editing = !editing; draw(); });
    const ids = TRAY.filter((id) => (id !== 'demo' || s.demo) && (id !== 'load' || !mac || editing));
    const pair = ids.filter((id) => !WIDE.includes(id)), last = pair.length % 2 ? pair.at(-1) : '';   // an odd leftover fills the row, so the grid has no hole
    const words = [['off', 'Off'], ['2h', '2 h'], ['1d', '1 day']] as const;
    const retire = s.retire ? [h('div', { class: 'cc-cell wide' }, h('div', { class: 'cc-mod cc-row', 'data-mod': 'retire' }, h('span', { class: 'cc-l' }, 'Retire finished agents'), toggleBar('Retire finished agents', 'retire-', words, s.retire, (id) => { void post('retire', { when: id }).then((r) => { if (r.ok) { api.state().retire = id; draw(); } }); }).el))] : [];   // only a live desk retires chats
    body.replaceChildren(h('div', { class: 'cc-grid' }, ...ids.map((id) => h('div', { class: `cc-cell${WIDE.includes(id) || id === last ? ' wide' : ''}` }, mod(id, s, st), ...(editing ? [show(id, st)] : []))), ...retire, ...(s.phones ? [h('div', { class: 'cc-cell wide' }, phones ??= phoneTile())] : []), ...(s.line ? [h('div', { class: 'cc-cell wide' }, line ??= lineTile())] : []), h('div', { class: 'cc-foot' }, h('span', { class: 'cc-l' }, 'Edit'), edit)));
    if (had) pop.querySelector<HTMLElement>(`[data-k="${had}"]`)?.focus({ preventScroll: true });
  }

  // This Mac's controls (windows/mac.ts), as tall as they are; they measure only while the center is open. Its room is there from the first frame, as tall as last time,
  // and the frame is kept once made, so what it showed is there at once the next time.
  function showMac() {
    if (mac || !macOk || !isOpen()) return;
    const f = mac = h('iframe', { class: 'cc-mac', src: 'windows/machines.html', title: 'This Mac', style: `height:${macH}px` }) as HTMLIFrameElement;
    f.addEventListener('load', () => {
      const d = f.contentDocument, page = d?.body; if (!d || !page) return;
      d.documentElement.dataset.win = api.settings().win;
      new ResizeObserver(() => { const t = page.offsetHeight; if (t < 40) return; if (t !== macH) { macH = t; f.style.height = `${t}px`; } measured = true; keep(); seen(); }).observe(page);
      f.contentWindow!.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); tray.focus({ preventScroll: true }); } });
    });
    pop.append(f); draw();
  }

  const isOpen = () => !pop.hidden;
  // Seen only once it has its size: This Mac's height is known from the last time, or (the very first time) measured within a moment, unseen.
  let wait: ReturnType<typeof setTimeout> | undefined;
  function seen() {
    if (!pop.classList.contains('cc-wait')) return;
    clearTimeout(wait); pop.classList.remove('cc-wait');
    pop.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  function open() {
    pop.hidden = false;
    popSig = '';
    tray.setAttribute('aria-expanded', 'true');
    showMac();   // before the first draw: the load bars it stands in place of never show
    mac?.contentWindow?.dispatchEvent(new Event('bakery:look'));   // kept from the last open: it asks again now
    draw();
    if (mac && !measured) { pop.classList.add('cc-wait'); wait = setTimeout(seen, 1500); }
    else pop.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    askMac();
  }
  function close() {
    clearTimeout(wait); pop.classList.remove('cc-wait');
    pop.hidden = true;
    editing = false;   // This Mac's frame stays, with what it last drew; it asks the desk nothing while the center is shut (windows/mac.ts)
    tray.setAttribute('aria-expanded', 'false');
  }
  // drag an item sideways to reorder (handlers on the button itself: its children get no pointer events in every browser)
  let down: { id: string; x: number } | null = null, dragging = false, swallow = false;
  const items = () => [...tray.querySelectorAll<HTMLElement>('[data-tray]')];
  // the lifted item rides under the pointer, so it is never its own target (its rect carries the drag's transform)
  const itemAt = (x: number) => items().find((el) => { if (dragging && el.dataset.tray === down?.id) return false; const r = el.getBoundingClientRect(); return x >= r.left && x < r.right; })?.dataset.tray;
  const lift = (x: number | null) => {
    for (const el of items()) {
      const on = x !== null && el.dataset.tray === down?.id;
      el.classList.toggle('lift', on);
      el.style.transform = on ? `translateX(${Math.round(x! - down!.x)}px)` : '';
    }
    tray.classList.toggle('drag', x !== null);
  };
  tray.addEventListener('pointerdown', (e) => {
    swallow = dragging = false;
    const id = e.button === 0 ? itemAt(e.clientX) : undefined;
    down = id ? { id, x: e.clientX } : null;
  });
  tray.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (!dragging) {
      if (Math.abs(e.clientX - down.x) <= 6) return;
      dragging = true;
      tray.setPointerCapture?.(e.pointerId);
    }
    lift(e.clientX);
  });
  const release = (e: PointerEvent, cancel: boolean) => {
    if (!down) return;
    if (dragging) {
      swallow = true;   // the click that follows must not open the center; no click may come (released outside), so it lasts this task only
      setTimeout(() => { swallow = false; }, 0);
      const t = cancel ? undefined : moved(api.settings().tray, down.id, itemAt(e.clientX));
      lift(null);
      tray.releasePointerCapture?.(e.pointerId);
      if (t && t !== api.settings().tray) api.set({ tray: t });
    }
    down = null; dragging = false;
  };
  tray.addEventListener('pointerup', (e) => release(e, false));
  tray.addEventListener('pointercancel', (e) => release(e, true));
  tray.addEventListener('click', (e) => {
    if (swallow) { swallow = false; return; }
    // A press on the speaker switches sound. A press anywhere else on the tray still opens the center, as it does today.
    if ((e.target as Element | null)?.closest?.('[data-tray="sound"]')) { api.set({ sound: !api.settings().sound }); return; }
    isOpen() ? close() : open();
  });
  for (const el of [tray, pop]) el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { e.preventDefault(); close(); tray.focus({ preventScroll: true }); } });
  document.addEventListener('pointerdown', (e) => { if (isOpen() && !pop.contains(e.target as Node) && !tray.contains(e.target as Node)) close(); }, true);
  drawTray();

  askMac();   // at the start: the first open already knows
  return {
    state() { drawTray(); draw(); },
    look() { drawTray(); draw(); const d = mac?.contentDocument; if (d) d.documentElement.dataset.win = api.settings().win; },
    tick,
    close,
    isOpen,
  };
}
