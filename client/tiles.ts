// Tiles: desk items with a body the shell builds (no page, no messages). The desk calls `state` on every store change,
// `frame` on every drawn frame while the tile is open, and `dispose` when it closes. Text goes in as text nodes only.
import { h, lineUp } from './el.ts';
import { picks } from './kit.choice.ts';
import { inScope } from './types.ts';
import { projectsOf } from './widgets.ts';
import { WORLDS, worldNamed } from './world/worlds/list.ts';
import { WW, COLS, T, P, clamp, SCENES, SPECIES, TIMES, sector, sectorVec, bombPix, mineNew, mineOpen, mineFlag, hex } from './world/core.ts';
import type { Rect, NavKind, State } from './types.ts';
import type { Settings } from './settings.ts';
import type { View } from './world-view.ts';
import { hhmm } from './units.ts';

export interface TileApi {
  id: string;                                       // the tile's own registry id
  view: View;                                       // the shared sea
  state(): State;
  nav(kind: NavKind, id: string): void;             // a link: the store changes, the window shows, the sea glides
  open(id: string): void;                           // show a window or tile by id; an unknown id does nothing
  settings(): Settings;
  set(patch: Partial<Settings>): void;              // validated, saved, and applied to the desk and the sea
  rect(): Rect;                                     // this tile's frame on the desk, in px
}
export interface TileHandle { frame?(t: number, dt: number): void; state?(s: State): void; dispose?(): void }
export type TileBuilder = (body: HTMLElement, api: TileApi) => TileHandle;

export { h, lineUp };

const KINDS = [['working', 'working'], ['needs', 'needs you'], ['idle', 'idle']] as const;

// Time, date, how many threads work, need you or idle, and the load of the machines (a link to Machines).
const status: TileBuilder = (body, api) => {
  const time = h('div', { class: 'time' }), date = h('div'), counts = h('div', { class: 't-counts' }), load = h('button', { class: 't-load', 'aria-label': 'Machines' });
  load.addEventListener('click', () => api.nav('window', 'machines'));
  body.append(time, date, counts, load);
  let minute = -1, bars: HTMLElement[] = [];

  const clock = () => {
    const d = new Date(), m = d.getHours() * 60 + d.getMinutes();
    if (m === minute) return;
    minute = m;
    time.textContent = hhmm(d.getTime());
    date.textContent = d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase().replace(',', '');
  };
  const draw = (s: State) => {
    counts.textContent = KINDS.map(([k, label]) => `${s.threads.filter((t) => t.status === k && inScope(s, t)).length} ${label}`).join(' · ');
    const nodes = s.machines.filter((m) => m.kind === 'node' && typeof m.load === 'number');
    if (bars.length !== nodes.length) { bars = nodes.map(() => h('i')); load.replaceChildren(...bars); }
    nodes.forEach((m, i) => { bars[i]!.style.height = `${Math.max(2, Math.round(m.load! * 0.18))}px`; });
  };
  clock();
  draw(api.state());
  return { frame: clock, state: draw };
};

const px = (name: string) => (P as Record<string, string>)[name] ?? P.white;
// A body that rebuilds keeps the keyboard where it was: the control with the same data-k gets focus again.
const refocus = (body: HTMLElement) => {
  const a = document.activeElement as HTMLElement | null;
  return body.contains(a) && a?.dataset.k ? a.dataset.k : '';
};
const back = (body: HTMLElement, k: string) => { if (k) body.querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus(); };

// The whole sea in one strip, and the part the desk looks at. Press, drag or arrow keys move the desk along it.
const sonar: TileBuilder = (body, api) => {
  const { view } = api;
  const cv = h('canvas', { class: 'sonar', width: '240', height: '56', tabindex: '0', role: 'slider', 'aria-label': 'Where the desk looks', 'aria-valuemin': '0', 'aria-valuemax': '100' });
  const c = cv.getContext('2d')!;
  body.append(cv);
  let n = 0;
  const draw = () => {
    const w = cv.width, hh = cv.height, d = view.size(), kx = w / WW, ky = hh / Math.max(1, d.h), world = view.world, s = api.state();
    if (view.sea()) { c.fillStyle = '#9FD8F5'; c.fillRect(0, 0, w, hh); c.fillStyle = '#0E3E73'; c.fillRect(0, Math.round(world.top * ky), w, hh); }
    else view.scenes().find((q) => q.id === api.settings().scene)?.water.forEach((v: string, i: number, a: string[]) => { c.fillStyle = v; c.fillRect(0, Math.round(i * hh / a.length), w, hh); });
    c.fillStyle = '#C9B57C';
    if (world.scene) for (let i = 0; i < COLS; i++) { const f = world.scene.floor[i]; if (f > 0) c.fillRect(Math.floor(i * T * kx), hh - Math.ceil(f * T * ky), Math.ceil(T * kx), Math.ceil(f * T * ky)); }
    for (const p of projectsOf(s)) { c.fillStyle = px(p.color); c.fillRect(Math.round(p.x * kx) - 1, 0, 3, s.scope.project === p.id ? 14 : 7); }   // where each project lives
    for (const q of world.list) {
      if (q.S.space === 'glass' || q.gone) continue;
      const r = q.S.r > 20 ? 2 : 1;
      c.fillStyle = q.S.dot || '#BFF3FF'; c.fillRect(Math.round(q.x * kx), Math.round(clamp(q.y, 0, d.h) * ky) - (r - 1), r, r);
    }
    c.strokeStyle = '#FFFFFF'; c.lineWidth = 1; c.strokeRect(Math.round(view.camera() * kx) + 0.5, 0.5, Math.max(2, Math.round(d.w * kx) - 1), hh - 1);
    cv.setAttribute('aria-valuenow', String(Math.round(view.camera() / Math.max(1, WW - d.w) * 100)));
  };
  const to = (e: PointerEvent) => { const b = cv.getBoundingClientRect(); view.look((e.clientX - b.left) / Math.max(1, b.width) * WW - view.size().w / 2); };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); to(e); });
  cv.addEventListener('pointermove', (e) => { if (e.buttons) to(e); });
  cv.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') view.look(view.camera() + 240); else if (e.key === 'ArrowLeft') view.look(view.camera() - 240); else return;
    e.preventDefault();
  });
  draw();
  return { frame() { if (view.still() || n++ % 5 === 0) draw(); }, state: draw };
};

// The timer bomb. Drag toward a time and let go, or arrow keys and Enter; Shift lets a minute pass in a second.
const bomb: TileBuilder = (body, api) => {
  const { view } = api, desk = document.getElementById('desk')!;
  const cv = h('canvas', { width: '66', height: '66' }), btn = h('button', { class: 'bomb', 'aria-label': 'Timer bomb' }, cv);
  const c = cv.getContext('2d')!;
  const ring = h('div', { class: 'ring', hidden: '' }, ...TIMES.map((m, i) => {
    const v = sectorVec(i);
    return h('button', { class: 'rt', tabindex: '-1', 'data-i': String(i), 'aria-label': `${m} minutes`, style: `left:${Math.round(v.x * 92)}px;top:${Math.round(v.y * 92)}px` }, String(m));
  }));
  body.append(btn);
  desk.append(ring);
  let aim: { x: number; y: number } | null = null, keys = false, sel = 0, on = false, over = false;   // over: the pointer is on the bomb itself, not on a window that covers it
  const at = () => { const b = btn.getBoundingClientRect(); return view.local(b.left + b.width / 2, b.top + b.height / 2 + 5); };
  const throwIt = (i: number, speed: number, fast: boolean) => view.bomb(at(), i, speed, fast);

  const sync = () => {
    const win = body.closest('.win') as HTMLElement | null;
    if (win?.hidden) on = false;   // minimized: the ring goes with it
    else if (aim || keys) on = true;
    else {
      const p = { ...view.world.ptr, y: view.world.ptr.y - view.world.dip }, m = at();
      on = !!p.in && (over || (on && Math.hypot(p.x - m.x, p.y - m.y) < 128));
    }
    ring.hidden = !on;
    if (!on) return;
    const m = at();
    ring.style.left = m.x + 'px'; ring.style.top = m.y + 'px';
    const hot = aim ? (Math.hypot(aim.x - m.x, aim.y - m.y) > 30 ? sector(aim.x - m.x, aim.y - m.y) : -1) : keys ? sel : -1;
    // a time never sits over a window with a decision button
    const guards = [...desk.querySelectorAll('.win.guard')].map((g) => g.getBoundingClientRect());
    [...ring.children].forEach((b, i) => {
      b.classList.toggle('on', i === hot);
      const r = b.getBoundingClientRect();
      (b as HTMLElement).style.visibility = guards.some((g) => r.left < g.right && r.right > g.left && r.top < g.bottom && r.bottom > g.top) ? 'hidden' : '';
    });
  };
  const hover = (e: Event) => { over = btn.contains(e.target as Node | null); if (view.still()) sync(); };   // under reduced motion no frame runs, so the pointer itself shows and hides the ring
  document.addEventListener('pointermove', hover);
  btn.addEventListener('pointerdown', (e) => { keys = false; btn.setPointerCapture(e.pointerId); aim = view.local(e.clientX, e.clientY); view.pull(at(), aim); });
  btn.addEventListener('pointermove', (e) => { if (aim) { aim = view.local(e.clientX, e.clientY); view.pull(at(), aim); } });
  for (const k of ['pointerup', 'pointercancel'] as const) btn.addEventListener(k, (e) => {
    if (!aim) return;
    const m = at(), dx = aim.x - m.x, dy = aim.y - m.y, pull = Math.hypot(dx, dy);
    aim = null; view.pull(null);
    if (e.type === 'pointerup' && pull > 30) throwIt(sector(dx, dy), clamp(pull * 5, 320, 1100), e.shiftKey);
    sync();
  });
  btn.addEventListener('keydown', (e) => {
    keys = true;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') sel = (sel + 1) % 8;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') sel = (sel + 7) % 8;
    else if (e.key === 'Enter' || e.key === ' ') throwIt(sel, 600, e.shiftKey);
    else return;
    e.preventDefault();
    btn.setAttribute('aria-label', `Timer bomb, ${TIMES[sel]} minutes`);
    sync();
  });
  btn.addEventListener('blur', () => { keys = false; sync(); });
  ring.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('.rt');
    if (b) throwIt(Number(b.dataset.i), 600, e.shiftKey);
  });
  const face = (t: number) => { c.clearRect(0, 0, 66, 66); bombPix(c, 33, 42, t); };
  face(0);
  return {
    frame(t) { face(t); sync(); },
    state: sync,
    dispose() { ring.remove(); view.pull(null); document.removeEventListener('pointermove', hover); },
  };
};

// Every scene, built-in and made by the Baker, with its picture; press to change. One made from words has no picture: its four colours stand there. The three effects over the sea are toggles.
const OVER = ['rays', 'snow', 'storm'] as const, DRAWN = new Set([...SCENES, ...WORLDS].map((d) => d.id));
const sight = (d: { id: string; water: string[] }): HTMLElement => {
  if (DRAWN.has(d.id)) return h('img', { src: `world/pics/${d.id}.png`, width: '208', height: '117', alt: '' });
  const cv = h('canvas', { width: '208', height: '117' }), c = cv.getContext('2d')!;
  d.water.forEach((v, i, a) => { c.fillStyle = v; c.fillRect(0, Math.round(i * 117 / a.length), 208, 117); });
  return cv;
};
const scenes: TileBuilder = (body, api) => {
  const { view } = api, list = h('div'), over = h('div', { class: 't-chips' });
  if (!document.querySelector('[data-choice]')) document.head.append(h('link', { rel: 'stylesheet', href: 'kit.choice.css', 'data-choice': '' }));
  body.append(list, over);
  let key = '', shown = '', sel: ReturnType<typeof picks> | undefined;
  const draw = () => {
    const cur = api.settings().scene, defs = view.scenes();
    const may = view.sea() ? OVER : OVER.filter((o) => o === 'storm');   // the light and the snow of the water are the sea's alone
    const ids = defs.map((d) => d.id).join(), k = ids + '|' + cur + '|' + may.map((o) => view.overlay(o)).join();
    if (k === key) return;
    key = k;
    const had = refocus(body);
    if (ids !== shown) { shown = ids; sel = picks('Scenes', 'sc-', defs.map((d) => ({ k: d.id, pic: sight(d), name: d.name })), cur, (id) => { api.set({ scene: id }); draw(); }, true); list.replaceChildren(sel.el); }
    sel!.set(cur);
    over.replaceChildren(...may.map((o) => {
      const b = h('button', { class: 'k-chip', 'data-k': `ov-${o}`, 'aria-pressed': String(view.overlay(o)) }, o);
      b.addEventListener('click', () => { view.overlay(o, !view.overlay(o)); draw(); });
      return b;
    }));
    back(body, had);
  };
  draw();
  return { frame: draw, state: draw };
};

// The mine puzzle: a field of hidden urchins. A number counts the urchins round a cell. Flag with right click, a long press, or F.
const urchins: TileBuilder = (body, api) => {
  const { view } = api;
  let mg = mineNew(9, 9, 10), lp: ReturnType<typeof setTimeout> | undefined, lpDone = false;
  const left = h('span', { class: 'x' }), st = h('span'), fresh = h('button', { class: 'k-btn sm' }, 'new');
  const cells = Array.from({ length: 81 }, (_, i) => h('button', { class: 'ucell', 'data-i': String(i) }));
  const grid = h('div', { class: 'ugrid' }, ...cells);
  body.append(h('div', { class: 'row' }, left, st, fresh), grid);
  const draw = () => {
    const lost = mg.state === 'lost', over = lost || mg.state === 'won';
    left.textContent = `urchins ${mg.n - mg.flag.reduce((a: number, b: number) => a + b, 0)}`;
    st.textContent = mg.state === 'won' ? 'clear' : lost ? 'stung' : '';
    cells.forEach((el, i) => {
      const o = mg.open[i], shown = lost && mg.mine[i];
      el.className = `ucell ${i === mg.hit ? 'hit' : shown ? 'm' : o ? `o n${mg.near[i]}` : mg.flag[i] ? 'f' : ''}`;
      el.textContent = shown ? '*' : o ? String(mg.near[i] || '') : mg.flag[i] ? '!' : '';
      el.setAttribute('aria-label', `row ${Math.floor(i / mg.w) + 1} column ${i % mg.w + 1}${shown ? ', urchin' : o ? `, ${mg.near[i]}` : mg.flag[i] ? ', flagged' : ''}`);
      el.setAttribute('aria-disabled', String(over));
    });
  };
  const ended = () => {
    if (mg.state === 'won') { // a cleared field lets six fish out
      const r = api.rect();
      view.fish({ x: r.x + r.w / 2, y: r.y + r.h / 2 }, 6);
      view.blip(880, 80); view.blip(1320, 120, 0.035, 90);
    } else if (mg.state === 'lost') view.blip(140, 260, 0.06);
  };
  const flag = (i: number) => { mineFlag(mg, i); draw(); };
  const cellOf = (e: Event) => { const b = (e.target as Element).closest<HTMLElement>('.ucell'); return b ? Number(b.dataset.i) : -1; };
  grid.addEventListener('click', (e) => {
    const i = cellOf(e);
    if (i < 0) return;
    if (lpDone) { lpDone = false; return; }
    const was = mg.state;
    mineOpen(mg, i, () => view.world.rnd()); draw();
    if (mg.state !== was) ended();
  });
  grid.addEventListener('contextmenu', (e) => {
    const i = cellOf(e);
    if (i < 0) return;
    e.preventDefault(); clearTimeout(lp);
    if (!lpDone) flag(i);
  });
  grid.addEventListener('pointerdown', (e) => {
    const i = cellOf(e);
    lpDone = false;
    if (i < 0 || e.pointerType === 'mouse') return;
    lp = setTimeout(() => { lpDone = true; flag(i); }, 450);
  });
  for (const k of ['pointerup', 'pointerleave', 'pointercancel']) grid.addEventListener(k, () => clearTimeout(lp));
  grid.addEventListener('keydown', (e) => { const i = cellOf(e); if (i >= 0 && e.key === 'f') flag(i); });
  fresh.addEventListener('click', () => { mg = mineNew(9, 9, 10); draw(); });
  draw();
  return { dispose() { clearTimeout(lp); } };
};

// The card of the chosen creature: what it is, how it feels, and a way to make another or let it go.
const crawler: TileBuilder = (body, api) => {
  const { view } = api;
  const info = h('div'), twin = h('button', { class: 'k-btn sm' }, 'twin'), gone = h('button', { class: 'k-btn stop sm' }, 'remove'), acts = h('div', { class: 'row' }, twin, gone);
  body.append(info, acts);
  let key = '';
  const bar = (label: string, v: number, col: string) => h('div', { class: 'mrow' }, h('span', {}, label),
    h('span', { class: 'mbar', style: `border-color:var(--${col})` }, h('i', { style: `width:${Math.round(clamp(v, 0, 1) * 100)}%;background:var(--${col})` })), h('span', {}, String(Math.round(clamp(v, 0, 1) * 100))));
  const draw = () => {
    let c = view.chosen();
    if (c?.dead) c = null;
    if (!c) c = view.crawlers()[0] ?? view.creatures()[0] ?? null;
    if (c !== view.chosen()) view.choose(c);
    acts.hidden = !c;
    const S = c?.S, k = !c ? '' : [c.sp, c.seed, c.tag, c.z, S.mind, c.mode, c.g?.n, c.g?.form, Math.round(c.hunger * 100), Math.round(c.energy * 100), Math.round(c.bold * 100)].join('|');
    if (k === key) return;
    key = k;
    const had = refocus(body);
    if (!c) { info.replaceChildren(); return; }
    const tag = c.tag ? h('button', { class: 'link', 'data-k': 'tag' }, c.tag) : null;
    tag?.addEventListener('click', () => api.nav('machine', c.tag));
    info.replaceChildren(
      h('div', {}, h('b', {}, view.called(c)), ` · seed ${hex(c.seed)}`, ...(tag ? [' · ', tag] : [])),
      h('div', {}, `layer ${c.z} · mind ${S.mind} · ${c.mode}`),
      ...(S.eats.length ? [h('div', {}, `eats ${S.eats.join(', ')}`)] : []),
      ...(c.g ? [h('div', {}, `school of ${c.g.n} · ${c.g.form}`)] : []),
      ...(S.hungry ? [bar('hunger', c.hunger, 'red')] : []),
      ...(S.brain === 'crawler' ? [bar('energy', c.energy, 'green'), bar('trust', c.bold, 'magenta')] : []),
    );
    back(body, had);
  };
  twin.addEventListener('click', () => { view.twin(view.chosen()); draw(); });
  gone.addEventListener('click', () => { const c = view.chosen(); if (c) { view.remove(c); view.choose(null); } draw(); });
  draw();
  return { frame: draw, state: draw, dispose() { view.choose(null); } };   // a closed card leaves no creature marked
};

export const tiles: Record<string, TileBuilder> = { status, sonar, bomb, scenes, urchins, crawler };

// ---- the Baker: a few plain words stand in for the agent (demo, no model call). Returns the lines to say back.
export interface BakerHost {
  view: View;
  settings(): Settings;
  set(patch: Partial<Settings>): void;
  open(title: string): string | null;   // shows the window or tile of that title (lower case) and returns its title, or null
}
const kindOf = (word: string, view: View): string | null => { const ways = [word, word.replace(/s$/, ''), word.replace(/es$/, '')]; return view.kinds().find((q) => q.many.toLowerCase() === word || ways.includes(q.sp.toLowerCase()) || ways.includes(q.name.toLowerCase()))?.sp ?? (word === 'octopi' ? 'octopus' : /^jell/.test(word) && Object.hasOwn(SPECIES, 'jelly') ? 'jelly' : null); };

export function bakerDo(text: string, host: BakerHost): string[] {
  const { view } = host;
  const s = text.trim().toLowerCase().replace(/[^a-z0-9 :-]/g, '').replace(/\s+/g, ' ').slice(0, 60);
  if (!s) return [];
  let m = s.match(/^(?:spawn|add) (\d+ )?([a-z -]+)$/);
  const kind = m ? kindOf(m[2]!.trim(), view) : null;
  if (kind) {
    const got = view.add(kind, clamp(Number(m![1] || 1), 1, 40)).length;
    const k = view.kinds().find((q) => q.sp === kind), name = got === 1 ? k?.name ?? kind : k?.many ?? kind;
    return [view.sea() ? (got ? `${got} ${name} in the water.` : 'The water is full.') : got ? `${got} ${name} here.` : 'It is full here.'];
  }
  if ((m = s.match(/^(?:new |make |a )*(?:creature|animal|pet) ?:? ?([a-z0-9 -]+)$/))) {
    const name = m[1]!.trim().slice(0, 18);
    if (!name) return [];
    const S = view.recipe(name);
    view.add(name, 3);
    return [`Made ${name}: ${S.body} body, mind ${S.mind}, layer ${S.home}, eats ${S.eats.join(', ') || 'nothing'}. Three are ${view.sea() ? 'in the water' : 'here'}.`];
  }
  if (/^(calm|quiet)/.test(s)) { host.set({ calm: true }); return ['Calm is on.']; }
  const win = (s.match(/^open (.+)$/) || [])[1], title = win ? host.open(win) : null;
  if (title) return [`${title} is open.`];
  // anything else is a scene
  const words = s.replace(/^(?:(?:make|change|set|give me|new|hot change) )?(?:(?:my|the|a|an) )?(?:(?:background|scene|world|desk|sea) ?)?(?:(?:to|of|as|:) ?)?/, '').trim() || s;
  const world = worldNamed(words, view.scenes()); if (world) { host.set({ scene: world.id }); return [`${world.name} is on the desk.`]; }
  const def = view.addScene(words);
  host.set({ scene: def.id, made: [...host.settings().made, words] });
  return [`Built "${def.name}" and switched to it. It is saved in Scenes.`];
}
