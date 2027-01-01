// The Services pane of a live space: its scripts (paseo.json, run by the engine of the space's machine) and, on this Mac, its containers. Each row: a light, the name, its port, and what can be done
// with it; a press on the name shows its log under the list. The server (desk/services.ts) says what there is and does every press; this file asks every two seconds while it is seen (every six in low power), and draws.
//   servicesPane(sp, { open(url), moved(from, to), machine }) -> Piece   open: a page of this Mac, beside the pane; moved: a service came back on another port (Paseo picks one at each start); machine: the name of the space's machine when it is another one
import { h } from './tiles.ts';
import { bake } from './bake-icons.ts';
import { toggleBar } from './kit.ts';
import { openMenu } from './menu.ts';
import type { Menu, Part, Row } from './menu.ts';
import { post } from './live-bridge.ts';
import type { Res } from './live-bridge.ts';
import type { Piece } from './edit-pane.ts';
import type { Space } from './types.ts';
import { lowPower } from './still.ts';

export interface Service { kind: 'script' | 'container'; id: string; name: string; state: 'up' | 'wait' | 'bad' | 'off'; on: boolean; port: number; web: boolean; serves: boolean; note: string; what: string; own: boolean }
const EVERY = 2000, SELDOM = 6000, WORD = { up: 'running', wait: 'starting', bad: 'failed', off: 'stopped' };
const seen = (el: HTMLElement) => el.isConnected && !document.hidden && (el.checkVisibility?.() ?? true);
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keyOf = (x: Service) => `${x.kind} ${x.id || x.name}`;

export function servicesPane(sp: Space, io: { open(url: string): void; moved(from: number, to: number): void; machine: string }): Piece {
  const err = h('div', { class: 'gv-err', role: 'alert', hidden: '' }), list = h('div', { class: 'sv-list' }), logName = h('b', { class: 'nm' }), logNote = h('span', { class: 'sv-what' }), pre = h('pre', { class: 'code', tabindex: '0', 'aria-label': 'Log' });
  const btn = (k: string, pic: string, label: string, act: (b: HTMLElement) => void) => { const b = h('button', { class: 'cb-i sm', type: 'button', 'data-k': k, title: label, 'aria-label': label }, bake(pic)); b.addEventListener('click', () => act(b)); return b; };
  const dots = (k: string, label: string, act: (b: HTMLElement) => void) => { const b = btn(k, 'play', label, act); b.setAttribute('aria-haspopup', 'menu'); b.replaceChildren('\u22EF'); return b; };
  const shut = btn('sv-shut', 'closex', 'Close log', () => pick('')); shut.replaceChildren(bake('closex', 1));
  const log = h('div', { class: 'sv-log', hidden: '' }, h('div', { class: 'phd' }, h('span', { class: 'glyph' }, bake('term')), logName, logNote, h('span', { class: 'grow' }), shut), pre);
  const el = h('div', { class: 'sv' }, err, list, log), far = io.machine;
  let all: Service[] | null = null, why = '', sel = '', drawn = '', logged = '', turn = 0, timer: ReturnType<typeof setTimeout> | undefined, gone = false;
  const busy = new Set<string>(), ports = new Map<string, number>();
  const call = (op: string, x?: Service, more: object = {}): Promise<Res> => post('services', { op, id: sp.id, ...(x ? { kind: x.kind, item: x.id } : {}), ...more });
  const say = (t = '') => { err.hidden = !t; err.textContent = t; };

  // ---- asking
  async function load() {
    const n = ++turn, r = await call('list');
    if (gone || n !== turn) return;
    if (r.ok) { all = r.data.list; why = r.data.why; if (!far) for (const x of all!) if (x.state === 'up' && x.port) { const was = ports.get(keyOf(x)); ports.set(keyOf(x), x.port); if (was && was !== x.port) io.moved(was, x.port); } if (err.dataset.of === 'list') say(); delete err.dataset.of; } else if (err.hidden) { say(r.error ?? 'No answer'); err.dataset.of = 'list'; }   // what was there stays on screen
    draw();
    await loadLog();
  }
  async function loadLog() {
    const x = all?.find((y) => keyOf(y) === sel); if (!x || !x.id) return;
    const r = await call('log', x); if (gone || keyOf(x) !== sel) return;
    const text = r.ok ? (r.data.lines as string[]).join('\n') : r.error ?? 'No log'; if (text === logged) return;
    logged = text; const end = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 8;
    pre.textContent = text || 'Empty'; if (end) pre.scrollTop = pre.scrollHeight;
  }
  const tick = () => { void (seen(el) ? load() : Promise.resolve()).finally(() => { if (!gone) timer = setTimeout(tick, lowPower() && !all?.some((x) => x.state === 'wait') ? SELDOM : EVERY); }); };

  // ---- doing
  async function act(op: string, x: Service): Promise<boolean> {
    const k = keyOf(x); if (busy.has(k)) return false;
    busy.add(k); say(); draw();
    const r = await call(op, x);
    busy.delete(k); if (gone) return r.ok;
    if (!r.ok) say(`${x.name}: ${r.error ?? 'it did not work'}`);
    await load(); return r.ok;
  }
  const now = (x: Service) => all?.find((y) => keyOf(y) === keyOf(x));
  // What a script may need comes first: the containers, and the scripts when those answer.
  async function startAll() {
    const l = all ?? [], boxes = l.filter((x) => x.kind === 'container' && !x.on && x.id);
    for (const x of boxes) if (!await act('start', x)) return;
    for (let i = 0; i < 60 && !gone && boxes.some((x) => now(x)?.state === 'wait'); i++) { await nap(1000); await load(); }
    for (const x of l.filter((y) => y.kind === 'script' && y.serves && !now(y)?.on)) await act('start', x);
  }
  async function stopAll() { const l = all ?? []; for (const x of [...l.filter((y) => y.kind === 'script'), ...l.filter((y) => y.kind === 'container' && !y.own)]) if (x.on) await act('stop', x); }   // the project's database serves its other spaces too
  function pick(k: string) { sel = k === sel ? '' : k; logged = '\0'; pre.textContent = ''; draw(); void loadLog(); if (!sel) el.querySelector<HTMLElement>('.sv-name')?.focus({ preventScroll: true }); }

  // ---- the menus
  const plus = (b: HTMLElement) => {
    let m: Menu | null = null; const db = all?.some((x) => x.kind === 'container' && x.own), rows: Part[] = [
      { id: 'script', label: 'Script', icon: bake('term'), run: () => { form(m!); return false; } },
      ...(far ? [] : [{ id: 'db', label: 'Postgres', note: db ? 'is here' : why || 'fetches postgres:17', off: !!db || !!why, icon: bake('box'), run: () => { say(); void call('db').then((r) => { if (!r.ok) say(r.error); return load(); }); } } as Row])];
    m = openMenu(b, 'Add', rows);
  };
  function form(m: Menu) {
    const field = (label: string, max: string) => h('input', { class: 'k-find', type: 'text', 'aria-label': label, placeholder: label, maxlength: max, spellcheck: 'false', autocomplete: 'off', 'data-k': `sv-f-${label.toLowerCase()}` });
    const name = field('Name', '40'), run = field('Command', '2000'), port = field('Port', '5'), bad = h('div', { class: 'cerr', role: 'alert', hidden: '' }), ok = h('button', { class: 'k-btn go sm', type: 'submit', 'data-k': 'sv-f-add' }, 'Add'); let serves = true;
    const kinds = toggleBar('Kind', 'sv-f-', [['Service', 'Service'], ['Script', 'Script']] as const, 'Service', (k) => { serves = k === 'Service'; paint(); });
    const paint = () => { kinds.set(serves ? 'Service' : 'Script'); port.hidden = !serves; port.placeholder = 'Port, or $PASEO_PORT'; };
    const f = h('form', { class: 'pf-form' }, h('div', { class: 'k-hd' }, 'paseo.json'), kinds.el, name, run, port, bad, h('div', { class: 'pf-ft' }, h('span', { class: 'grow' }), ok));
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); ok.setAttribute('disabled', '');
      const p = port.value.trim().replace(/^:/, ''), r = await call('add', undefined, { name: name.value, command: run.value, serves, ...(serves && /^\d+$/.test(p) ? { port: p } : {}) });
      ok.removeAttribute('disabled'); if (r.ok) { m.close(true); void load(); } else { bad.hidden = false; bad.textContent = r.error ?? 'failed'; }
    });
    paint(); m.set([{ body: f }]); name.focus({ preventScroll: true });
  }
  function more(b: HTMLElement, x: Service) {
    let m: Menu | null = null, sure = false;
    const copy = async (row: HTMLElement) => {
      const db = x.kind === 'container' && x.own, r: Res = db ? await call('address') : { ok: true, data: { url: `http://localhost:${x.port}/` } }, lb = row.querySelector('.k-lb')!;
      if (!r.ok) { lb.textContent = r.error ?? 'failed'; return; }
      try { await navigator.clipboard.writeText(r.data.url); m?.close(true); } catch { lb.textContent = 'Not copied'; }
    };
    m = openMenu(b, x.name, [
      ...((x.port && !far) || (x.kind === 'container' && x.own && x.on) ? [{ id: 'copy', label: 'Copy address', icon: bake('copy'), run: (row: HTMLElement) => { void copy(row); return false; } } as Row] : []),
      ...(x.own ? [{ id: 'remove', label: 'Remove', icon: bake('archive'), run: (row: HTMLElement) => { if (!sure) { sure = true; row.querySelector('.k-lb')!.textContent = x.kind === 'container' ? 'Remove? Data stays' : 'Remove from paseo.json?'; return false; } if (keyOf(x) === sel) pick(''); void act('remove', x); return true; } } as Row] : [])]);
  }

  // ---- drawing
  function row(x: Service): HTMLElement {
    const k = keyOf(x), b = busy.has(k), st = b ? 'wait' : x.state, name = h('button', { class: 'sv-name', type: 'button', 'data-k': `sv-${k}`, 'aria-expanded': String(sel === k), 'aria-label': `${x.name}, ${WORD[st]}`, title: [x.note, x.what].filter(Boolean).join('\n') }, h('i', { class: `sv-dot ${st}` }), h('span', { class: 'nm' }, x.name), h('span', { class: x.note ? 'sv-what bad' : 'sv-what' }, x.note || x.what));
    name.addEventListener('click', () => pick(k));
    const port = h('button', { class: 'k-chip sv-port', type: 'button', 'data-k': `sv-port-${k}`, title: far ? `On ${far}` : x.web ? 'Open' : 'No web page', ...(far || !x.web || x.state !== 'up' ? { disabled: '' } : {}) }, `:${x.port}`);
    port.addEventListener('click', () => io.open(`http://localhost:${x.port}/`));
    const acts = x.on ? [btn(`sv-again-${k}`, 'reload', 'Restart', () => void act('restart', x)), btn(`sv-stop-${k}`, 'halt', 'Stop', () => void act('stop', x))] : x.id ? [btn(`sv-run-${k}`, 'play', 'Start', () => { if (sel !== k) pick(k); void act('start', x); })] : [];
    if (b) for (const a of acts) a.setAttribute('disabled', '');
    return h('div', { class: `sv-row${sel === k ? ' on' : ''}`, 'data-service': x.name }, name, ...(x.port ? [port] : []), ...acts, ...((x.port && !far) || x.own ? [dots(`sv-more-${k}`, `More of ${x.name}`, (d) => more(d, x))] : []));
  }
  function draw() {
    const x = all?.find((y) => keyOf(y) === sel); log.hidden = !x;
    if (x) { logName.textContent = x.name; logNote.textContent = x.note; logNote.className = x.note ? 'sv-what bad' : 'sv-what'; }
    run.toggleAttribute('disabled', !all?.some((y) => y.serves && !y.on && y.id)); halt.toggleAttribute('disabled', !all?.some((y) => y.on && !(y.kind === 'container' && y.own)));
    const sig = JSON.stringify([all, why, sel, [...busy]]); if (sig === drawn) return; drawn = sig;
    const had = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : '', of = (k: string) => (all ?? []).filter((y) => y.kind === k).map(row), group = (t: string, rows: Node[], none: string) => [h('h4', { class: 'gv-cap' }, t), ...(rows.length ? rows : [h('div', { class: 'sv-none' }, none)])];
    list.replaceChildren(...(all ? [...group('SCRIPTS', of('script'), 'None in paseo.json'), ...group('CONTAINERS', of('container'), far ? `Not read on ${far} yet` : why || 'None')] : []));
    if (had) [...el.querySelectorAll<HTMLElement>('[data-k]')].find((e) => e.dataset.k === had)?.focus({ preventScroll: true });
  }
  const run = btn('sv-all', 'play', 'Start all', () => void startAll()), halt = btn('sv-none', 'halt', 'Stop all', () => void stopAll()), add = btn('sv-add', 'plus', 'Add', plus); add.setAttribute('aria-haspopup', 'menu');
  draw(); timer = setTimeout(tick, 0);
  return { el, head: [h('span', { class: 'glyph' }, bake('services')), h('b', { class: 'nm' }, 'Services'), ...(far ? [h('span', { class: 'tp-mach' }, far)] : []), h('span', { class: 'grow' }), add, run, halt], focus: () => (el.querySelector<HTMLElement>('.sv-name') ?? add).focus({ preventScroll: true }), dispose() { gone = true; clearTimeout(timer); } };
}
