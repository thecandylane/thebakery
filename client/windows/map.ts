import { connect, on, send, el } from './window.ts';
import { COLORS } from '../icons.ts';
import { setVessel, vesselEl, wear } from '../vessels.ts';
import { markEl } from '../marks.ts';
import { dashFrames, homeView, linkLines, markerColor, neighbors, takeEcho } from './map-core.ts';
import type { GeoJSONSource, Map as MLMap, Marker as MLMarker } from '../vendor/maplibre/maplibre-gl.d.ts';
import type { Machine, Thread } from '../types.ts';
import { stillQuery } from '../still.ts';

type ML = typeof import('../vendor/maplibre/maplibre-gl.d.ts');

// The library is saved as .js: serve.ts has no type for .mjs, and a module needs a script type. The worker is named here for the same reason.
const LIB = new URL('../vendor/maplibre/maplibre-gl.js', import.meta.url).href;
const WORKER = new URL('../vendor/maplibre/maplibre-gl-worker.js', import.meta.url).href;
const NE = (file: string): string => new URL(`../vendor/natural-earth/${file}.geojson`, import.meta.url).href;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const app = $('app'), stage = $('stage'), mapEl = $('map'), chip = $('chip'), allBtn = $<HTMLButtonElement>('all'), card = $('card'), list = $('list');

interface View { m: Machine; li: HTMLLIElement; pin: HTMLButtonElement; row: HTMLButtonElement; bar: HTMLElement; pct: HTMLElement; ships: HTMLCanvasElement[]; marker: MLMarker | null; at: string }
const views = new Map<string, View>();
let machines: Machine[] = [];
let threads: Thread[] = [];
let sel: string | null = null;
let wanted = '';   // state.machine as the shell last sent it, or what this page just asked for
const sent: string[] = [];   // machine ids this page asked for whose echo from the shell has not come back yet
let opener: HTMLElement | null = null;
let map: MLMap | null = null;
let ml: ML | null = null;
let ready = false;
let booting = false;
let linksKey = '';

const setText = (n: Node, text: string): void => { if (n.textContent !== text) n.textContent = text; };
const loadOf = (m: Machine): number | null => (m.kind === 'node' && typeof m.load === 'number' ? m.load : null);
const tone = (m: Machine): string => `var(--${markerColor(m)})`;
const TONES = { lgreen: 10, lcyan: 11, lred: 12, yellow: 14, gray: 7 };   // the same colours as COLORS, for the canvas, which cannot read a CSS variable
const light = (m: Machine): string => COLORS[TONES[markerColor(m)]]!;

// ---- the card

const cName = el('h2', { class: 'x' });
const cClose = el('button', { class: 'link', 'aria-label': 'Close', onclick: () => clear() }, '[x]');
const cKind = el('span');
const cPlace = el('span');
const cFill = el('i');
const cPct = el('span');
const cLoad = el('div', { class: 'f' }, el('span', { class: 'k' }, 'load'), el('span', { class: 'mbar', role: 'img' }, cFill), cPct);
const cThreads = el('div', { class: 'ths' }), cCount = el('span');
const cLinks = el('span', { class: 'nb' });
const cLinksRow = el('div', { class: 'f' }, el('span', { class: 'k' }, 'links'), cLinks);
card.append(
  el('div', { class: 'hd' }, cName, cClose),
  el('div', { class: 'f' }, el('span', { class: 'k' }, 'kind'), cKind),
  el('div', { class: 'f' }, el('span', { class: 'k' }, 'place'), cPlace),
  cLoad,
  cLinksRow,
  el('div', { class: 'f' }, el('span', { class: 'k' }, 'threads'), cCount),
  cThreads,
);

function fillCard(): void {
  const v = sel ? views.get(sel) : null;
  if (!v) return;
  const m = v.m, load = loadOf(m);
  setText(cName, m.title ?? m.id);
  setText(cKind, m.kind);
  setText(cPlace, m.at?.place ?? 'no place');
  cPlace.classList.toggle('none', !m.at);
  cLoad.hidden = load === null;
  if (load !== null) {
    cFill.style.width = `${load}%`;
    cFill.style.setProperty('--tone', tone(m));
    cFill.parentElement!.setAttribute('aria-label', `load ${load} percent`);
    setText(cPct, `${load}%`);
  }
  const mine = threads.filter((t) => t.machine === m.id);
  const key = mine.map((t) => `${t.id}\u0000${t.title}\u0000${t.status}`).join('\u0001');
  if (cThreads.dataset.ids !== key) {
    cThreads.dataset.ids = key;
    setText(cCount, String(mine.length));
    cThreads.replaceChildren(...mine.map((t) => el('button', { class: 'th', title: t.title, onclick: () => send({ t: 'nav', kind: 'thread', id: t.id }) }, markEl(t.status, t.status), el('span', null, t.title))));
  }
  const nb = neighbors(machines, m.id);
  cLinksRow.hidden = nb.length === 0;
  if (cLinks.dataset.ids !== nb.join()) {
    cLinks.dataset.ids = nb.join();
    cLinks.replaceChildren(...nb.map((id) => el('button', { class: 'link', onclick: (e) => select(id, e.currentTarget as HTMLElement, (e as MouseEvent).detail === 0) }, id)));
  }
}

// ---- machines: one marker and one list row each, updated in place

function make(m: Machine): View {
  const id = m.id;
  const ships = [vesselEl(m, light(m)), vesselEl(m, light(m))];
  const nm = el('span', { class: 'nm' }, m.title ?? id);
  const pin = el('button', { class: 'pin', 'aria-pressed': 'false', onclick: (e) => select(id, e.currentTarget as HTMLElement, (e as MouseEvent).detail === 0) }, ships[0]!, nm);
  const bar = el('span', { class: 'mbar', 'aria-hidden': 'true' }, el('i'));
  const pct = el('span', { class: 'pct' });
  const place = el('span', { class: 'sub' });
  const row = el('button', { class: 'row', onclick: (e) => select(id, e.currentTarget as HTMLElement) }, ships[1]!, el('span', { class: 'txt' }, el('span', null, m.title ?? id), place), bar, pct);
  const v: View = { m, li: el('li', null, row), pin, row, bar, pct, ships, marker: null, at: '' };
  views.set(id, v);
  return v;
}

function paint(v: View): void {
  const m = v.m, load = loadOf(m), where = m.at?.place;
  const name = [m.title ?? m.id, where, m.online === false ? 'offline' : '', load === null ? (m.kind === 'node' ? '' : m.kind) : `load ${load} percent`].filter(Boolean).join(', ');
  v.pin.setAttribute('aria-label', name);
  v.row.setAttribute('aria-label', name);
  for (const n of [v.pin, v.row]) n.style.setProperty('--tone', tone(m));
  setText(v.row.querySelector('.sub')!, where ?? m.kind);
  for (const c of v.ships) setVessel(c, m, light(m));
  v.bar.hidden = load === null;
  (v.bar.firstElementChild as HTMLElement).style.width = `${load ?? 0}%`;
  setText(v.pct, m.online === false ? 'offline' : load !== null ? `${load}%` : m.kind === 'node' ? '' : 'client');
}

function sync(): void {
  for (const [id, v] of views) {
    if (machines.some((m) => m.id === id)) continue;
    v.marker?.remove();
    v.li.remove();
    views.delete(id);
    if (sel === id) clear(false);
  }
  for (const m of machines) {
    const v = views.get(m.id) ?? make(m);
    v.m = m;
    paint(v);
    const at = m.at ? `${m.at.lat},${m.at.lon}` : '';
    if (map && ml && at && !v.marker) v.marker = new ml.Marker({ element: v.pin, anchor: 'center', opacityWhenCovered: '0' }).setLngLat([m.at!.lon, m.at!.lat]).addTo(map);
    else if (v.marker && at && at !== v.at) v.marker.setLngLat([m.at!.lon, m.at!.lat]);
    else if (v.marker && !at) { v.marker.remove(); v.marker = null; }
    v.at = at;
  }
  // moving a focused row would drop its focus, so only reorder when the order really changed
  const want = machines.map((m) => views.get(m.id)!.li);
  if (want.some((li, i) => list.children[i] !== li) || list.children.length !== want.length) list.replaceChildren(...want);
  if (sel) fillCard();
  updateLinks();
}

// ---- selection

// A click or key press: show it, and tell the shell, which keeps state.machine.
function select(id: string, from: HTMLElement, viaKeyboard = false): void {
  show(id, from, viaKeyboard);
  if (sel === id) ask(id);
}

// Tell the shell. An ask that changes its state.machine comes back as an echo, which takeEcho waits for; one that does not
// change it gets no echo, so it is not counted.
function ask(id: string): void {
  if (id !== wanted) { wanted = id; sent.push(id); }
  send({ t: 'nav', kind: 'machine', id });
}

function show(id: string, from: HTMLElement | null, viaKeyboard = false): void {
  const v = views.get(id);
  if (!v) return;
  sel = id;
  if (from && !card.contains(from)) opener = from;
  for (const o of views.values()) {
    o.pin.setAttribute('aria-pressed', String(o === v));
    o.row.classList.toggle('cur', o === v);
    if (o === v) o.row.setAttribute('aria-current', 'true'); else o.row.removeAttribute('aria-current');
  }
  fillCard();
  card.hidden = false;
  if (map && v.m.at) map.flyTo({ center: [v.m.at.lon, v.m.at.lat], zoom: Math.max(map.getZoom(), 3.5) });
  // A marker sits far from the card in the tab order, so a key press on it moves focus to the card.
  if (viaKeyboard) cClose.focus({ preventScroll: true });
}

// the map back at its home view; closing the card zooms out, as `all` does
function home(): void {
  if (map) map.flyTo(homeView(machines, stage.clientWidth, stage.clientHeight));
}

function clear(notify = true): void {
  if (!sel) return;
  sel = null;
  if (notify) ask('');
  card.hidden = true;
  home();
  for (const o of views.values()) {
    o.pin.setAttribute('aria-pressed', 'false');
    o.row.classList.remove('cur');
    o.row.removeAttribute('aria-current');
  }
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !sel) return;
  e.preventDefault();
  clear();
});

allBtn.addEventListener('click', () => { if (sel) clear(); else home(); });

// ---- links and the marching dash

const frames = dashFrames(2, 3, 10);
const still = stillQuery;   // Reduce motion, or the desk's low power
let frame = 0;
let ticker: ReturnType<typeof setInterval> | undefined;
let shown = false;

function updateLinks(): void {
  if (!map || !ready) return;
  const key = machines.map((m) => `${m.id}:${m.at?.lat},${m.at?.lon}:${m.links?.join()}`).join('|');
  if (key === linksKey) return;
  linksKey = key;
  (map.getSource('links') as GeoJSONSource | undefined)?.setData(linkLines(machines));
}

function march(): void {
  const go = !!map && ready && shown && !still.matches && !document.hidden;
  if (go && ticker === undefined) {
    ticker = setInterval(() => {
      frame = (frame + 1) % frames.length;
      map?.setPaintProperty('link', 'line-dasharray', frames[frame]);
    }, 120);
  } else if (!go && ticker !== undefined) {
    clearInterval(ticker);
    ticker = undefined;
  }
}
still.addEventListener('change', march);
document.addEventListener('visibilitychange', march);
new IntersectionObserver(([e]) => { shown = !!e?.isIntersecting; march(); start(); }).observe(stage);

// ---- the map

function fail(): void {
  app.classList.add('nomap');
  chip.hidden = false;
  allBtn.hidden = true;
  clearInterval(ticker);
  ticker = undefined;
  ready = false;
  for (const v of views.values()) v.marker = null;
  try { map?.remove(); } catch { /* the context is already gone */ }
  map = null;
}

// A window that was never opened has no size yet; the map starts once the page can be seen.
function start(): void {
  if (booting || !shown || !machines.length || !stage.clientWidth) return;
  booting = true;
  void boot();
}

async function boot(): Promise<void> {
  try {
    ml = (await import(LIB)) as ML;
    ml.setWorkerUrl(WORKER);
    const view = homeView(machines, stage.clientWidth, stage.clientHeight);
    const paintLine = (color: string, width: number) => ({ 'line-color': color, 'line-width': width });
    map = new ml.Map({
      container: mapEl, center: view.center, zoom: view.zoom, minZoom: 0, maxZoom: 7,
      attributionControl: false, dragRotate: false, touchPitch: false, pitchWithRotate: false, fadeDuration: 0,
      style: {
        version: 8,
        projection: { type: 'globe' },
        sources: {
          land: { type: 'geojson', data: NE('ne_110m_land') },
          borders: { type: 'geojson', data: NE('ne_110m_admin_0_boundary_lines_land') },
          links: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        },
        layers: [
          { id: 'sea', type: 'background', paint: { 'background-color': COLORS[1]! } },
          { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': COLORS[7]!, 'fill-antialias': false } },
          { id: 'borders', type: 'line', source: 'borders', paint: paintLine(COLORS[8]!, 1) },
          { id: 'coast', type: 'line', source: 'land', paint: paintLine(COLORS[0]!, 1.5) },
          { id: 'link-casing', type: 'line', source: 'links', paint: paintLine(COLORS[0]!, 4) },
          { id: 'link', type: 'line', source: 'links', paint: { ...paintLine(COLORS[15]!, 2), 'line-dasharray': frames[0]! } },
        ],
      },
    });
    map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
    // a machine chosen before the map existed is flown to once it is there
    map.on('load', () => { ready = true; updateLinks(); march(); if (sel) show(sel, null); });
    map.on('webglcontextlost', fail);
    allBtn.hidden = false;
    sync();
  } catch {
    fail();
  }
}

on('world', (m) => wear(String(m.id)));
connect((s) => {
  machines = s.machines;
  threads = s.threads;
  sync();
  start();
  // the shell's choice wins: follow it, and fly there as a click does
  // while a click of this page is on its way the shell ends on it, so a state before its echo must not fly the map elsewhere
  if (!takeEcho(sent, s.machine) && s.machine !== wanted) {
    wanted = s.machine;
    if (!wanted) clear(false);
    else if (sel !== wanted) show(wanted, null);
  }
}, (ev) => {
  if (ev.type !== 'machine.load') return;
  const v = views.get(ev.machine);
  if (!v) return;
  v.m.load = ev.load;
  paint(v);
  if (sel === ev.machine) fillCard();
});

// ponytail: no retry once the map failed; reopening the window loads the page again.
