// The mod host: runs mods in sandboxed frames and is the only place that talks to them.
// An overlay mod runs in a Worker inside a sandboxed frame and draws on an OffscreenCanvas over the desk.
// A widget mod runs in a sandboxed frame that sits in a window. Neither frame has the shell's origin.
import { COLORS } from './icons.ts';
import type { FeedEvent, Geo, Grant, ModInfo } from './types.ts';
import { still } from './still.ts';
import { seal, walled } from './sealed.ts';

// ---- pure: message validation, limiter, source join, stored-object parser

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clampTo = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const MAX_VALUE = 4096, MAX_STORE = 65536, MAX_KEY = 64;

export function validAt(d: Record<string, unknown>): { x: number; y: number; r: number } | null {
  const { x, y, r } = d;
  return isNum(x) && isNum(y) && isNum(r) ? { x, y, r: clampTo(r, 8, 48) } : null;
}

export function validBlip(d: Record<string, unknown>): { f: number; ms: number } | null {
  const { f, ms } = d;
  return isNum(f) && isNum(ms) ? { f: clampTo(f, 80, 2000), ms: clampTo(ms, 10, 200) } : null;
}

// current is the mod's saved object. The value comes back as a plain JSON clone.
export function validStoreSet(d: Record<string, unknown>, current: Record<string, unknown>): { key: string; value: unknown } | null {
  const { key, value } = d;
  if (typeof key !== 'string' || key.length < 1 || key.length > MAX_KEY || key === '__proto__') return null;
  let json: string | undefined;
  try { json = JSON.stringify(value); } catch { return null; }
  if (json === undefined || json.length > MAX_VALUE) return null;
  const next = Object.fromEntries([...Object.entries(current).filter(([k]) => k !== key), [key, JSON.parse(json)]]);
  return JSON.stringify(next).length > MAX_STORE ? null : { key, value: JSON.parse(json) };
}

// Token bucket: bursts up to perSec, refills perSec a second. now is in ms.
export function makeLimiter(perSec: number, now: () => number = () => performance.now()): { take(): boolean } {
  let tokens = perSec, at = now();
  return {
    take() {
      const t = now();
      tokens = Math.min(perSec, tokens + ((t - at) * perSec) / 1000);
      at = t;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    },
  };
}

// Tolerant reader for a mod's stored object: anything odd gives {} or drops that key.
export function parseModStore(raw: unknown): Record<string, unknown> {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch { return {}; } }
  if (!isObj(v)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) {
    if (k.length < 1 || k.length > MAX_KEY || k === '__proto__') continue;
    const j = JSON.stringify(val);
    if (j !== undefined && j.length <= MAX_VALUE) out[k] = val;
  }
  return JSON.stringify(out).length > MAX_STORE ? {} : out;
}

// ponytail: line-based strip, so a mod library keeps `export` at the start of a line and never uses `export default` or `export {}`. Parse the source if that ever bites.
export function joinSources(parts: readonly string[]): string {
  return parts.map((p) => p.replace(/^export\s+/gm, '')).join('\n');
}

// ---- the `bakery` object, built the same way in a worker, a frame and a widget (it is stringified into each, so it closes over nothing)

export interface InitMsg { id: string; seed: number; reduced: boolean; w: number; h: number; grants: Record<Grant, boolean>; store: Record<string, unknown> }
type Surface = OffscreenCanvas | HTMLCanvasElement;
type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
export interface Msg { t: string; event?: FeedEvent; geo?: Geo; key?: string; value?: unknown; w?: number; h?: number; dpr?: number; time?: number; dt?: number; n?: number; canvas?: Surface }

export function makeBakery(I: InitMsg, PAL: string[], send: (m: Record<string, unknown>) => void, widget: boolean) {
  const g = I.grants;
  const data = new Map<string, unknown>(Object.entries(I.store ?? {}));
  const feedFns: ((e: FeedEvent) => void)[] = [];
  const storeFns: ((k: string, v: unknown) => void)[] = [];
  let W = I.w, H = I.h, geo: Geo | null = null;
  let tick: ((t: number, dt: number) => void) | null = null;
  let cv: Surface | null = null, ctx: Ctx | null = null;
  let running = false, last = 0;
  const post = (m: Record<string, unknown>) => { try { send(m); } catch { /* a value that cannot be cloned is dropped */ } };
  // Under reduced motion a widget draws once and again after each change, never on a timer.
  const redraw = () => { if (widget && I.reduced && tick) tick(0, 0); };
  const fit = (w: number, h: number, dpr: number) => {
    W = w; H = h;
    if (!cv || !ctx) return;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  };

  const bakery = {
    id: I.id, seed: I.seed, reduced: I.reduced,
    get width() { return W; },
    get height() { return H; },
    get ctx() { return ctx; },
    get root() { return widget ? document.body : undefined; },
    get geo() { return g.desk ? geo : null; },
    on(fn: (e: FeedEvent) => void) { if (g.feed) feedFns.push(fn); },
    frame(fn: (t: number, dt: number) => void) {
      tick = fn;
      if (!widget) return;
      if (I.reduced) { fn(0, 0); return; }
      if (running) return;
      running = true;
      last = performance.now() / 1000;
      const loop = (ms: number) => {
        const t = ms / 1000;
        tick!(t, Math.min(t - last, 0.1));
        last = t;
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    },
    sprite(grid: string[], x: number, y: number, scale: number, flip?: boolean) {
      if (!ctx) return;
      const w = grid[0]!.length;
      grid.forEach((row, j) => {
        for (let i = 0; i < w; i++) {
          const c = PAL[parseInt(row[flip ? w - 1 - i : i]!, 16)];
          if (!c) continue;
          ctx!.fillStyle = c;
          ctx!.fillRect(Math.round(x + i * scale), Math.round(y + j * scale), scale, scale);
        }
      });
    },
    at(x: number, y: number, r: number) { if (g.desk) post({ t: 'at', x, y, r }); },
    store: {
      get(key: string) { return g.storage ? data.get(key) : undefined; },
      set(key: string, value: unknown) {
        if (!g.storage || typeof key !== 'string') return;
        let json: string | undefined;
        try { json = JSON.stringify(value); } catch { return; }
        if (json === undefined || json.length > 4096) return;
        const v = JSON.parse(json);
        data.set(key, v);
        post({ t: 'store.set', key, value: v });
      },
      onChange(fn: (key: string, value: unknown) => void) { storeFns.push(fn); },
    },
    blip(f: number, ms: number) { if (g.sound) post({ t: 'blip', f, ms }); },
  };

  const recv = (m: Msg) => {
    switch (m.t) {
      case 'canvas': cv = m.canvas!; ctx = cv.getContext('2d') as Ctx; fit(m.w!, m.h!, m.dpr || 1); break;
      case 'size': fit(m.w!, m.h!, m.dpr || 1); redraw(); break;
      case 'feed': if (g.feed) feedFns.forEach((f) => f(m.event!)); break;
      case 'geo': if (g.desk) { geo = m.geo ?? null; redraw(); } break;
      case 'store':
        if (g.storage && typeof m.key === 'string') {
          data.set(m.key, m.value);
          storeFns.forEach((f) => f(m.key!, m.value));
          redraw();
        }
        break;
      case 'tick':
        if (ctx) {
          ctx.clearRect(0, 0, W, H);
          if (tick) tick(m.time!, m.dt!);
        }
        post({ t: 'tock', n: m.n });
        break;
    }
  };
  return { bakery, recv };
}

// ---- inside the overlay frame (stringified into its document)

interface FrameCfg { origin: string; src: string; builtin: boolean; mk: string; pal: string[] }

// Starts the mod worker, feeds it ticks, relays its messages, and stops it if it stops answering.
function overlayFrame(cfg: FrameCfg) {
  const out = (m: Record<string, unknown>) => parent.postMessage(m, cfg.origin);
  const win = window as unknown as Record<string, unknown>;
  let init: InitMsg | null = null;
  let worker: Worker | null = null;
  let local: ((m: Msg) => void) | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let seq = 0, waiting: number | null = null, tocked = false, last = 0, raf = 0, started = false, over = false, tokens = 100;

  const dims = () => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1 });
  const fresh = () => {
    canvas?.remove();
    canvas = document.createElement('canvas');
    document.body.append(canvas);
    return canvas;
  };
  const toMod = (m: Msg, transfer?: Transferable[]) => { if (worker) worker.postMessage(m, transfer ?? []); else local?.(m); };
  const die = () => {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    worker?.terminate();
    worker = null;
    out({ t: 'dead' });
  };
  const once = () => {
    if (worker && waiting === null) waiting = performance.now();
    toMod({ t: 'tick', time: 0, dt: 0, n: ++seq });
  };
  const resized = () => {
    toMod({ t: 'size', ...dims() });
    if (init!.reduced) once();
  };

  // What the mod may say is a few fixed shapes; anything else is dropped here, and the shell checks again.
  const fromMod = (m: Msg & Record<string, unknown>) => {
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'tock') { tocked = true; waiting = m.n === seq ? null : performance.now(); return; }
    if (tokens <= 0) return;
    const num = (...v: unknown[]) => v.every((x) => typeof x === 'number');
    // JSON.stringify throws on a cycle or a BigInt: such a value is dropped like one that is too big.
    const size = (v: unknown) => { try { return (JSON.stringify(v) ?? '').length; } catch { return Infinity; } };
    if (m.t === 'at' && num(m.x, m.y, m.r)) out({ t: 'at', x: m.x, y: m.y, r: m.r });
    else if (m.t === 'blip' && num(m.f, m.ms)) out({ t: 'blip', f: m.f, ms: m.ms });
    else if (m.t === 'store.set' && typeof m.key === 'string' && size(m.value) <= 4096) out({ t: 'store.set', key: m.key, value: m.value });
    else return;
    tokens--;
  };

  const run = () => {
    if (started) return;
    started = true;
    if (init!.reduced) { once(); return; }
    last = performance.now() / 1000;
    const loop = (ms: number) => {
      raf = requestAnimationFrame(loop);
      if (waiting !== null) return; // one tick in flight at most: a stuck worker is not fed more
      const t = ms / 1000;
      waiting = performance.now();
      toMod({ t: 'tick', time: t, dt: Math.min(t - last, 0.1), n: ++seq });
      last = t;
    };
    raf = requestAnimationFrame(loop);
  };

  // A built-in mod may run in this document when no worker can be made; a user's mod is stopped instead.
  const fallback = () => {
    console.warn('mod runs in its frame: no worker');
    waiting = null;
    win.__init = init;
    win.__send = fromMod;
    const s = document.createElement('script');
    s.textContent = 'const __B=(' + cfg.mk + ')(window.__init,' + JSON.stringify(cfg.pal) + ',window.__send,false);const bakery=__B.bakery;window.__recv=__B.recv;\n' + cfg.src;
    document.head.append(s);
    local = (m) => (win.__recv as ((m: Msg) => void) | undefined)?.(m);
    local({ t: 'canvas', canvas: fresh(), ...dims() });
    run();
  };

  const begin = () => {
    try {
      const text = 'const __INIT=' + JSON.stringify(init) + ';const __B=(' + cfg.mk + ')(__INIT,' + JSON.stringify(cfg.pal) + ',(m)=>self.postMessage(m),false);const bakery=__B.bakery;self.onmessage=(e)=>__B.recv(e.data);\n' + cfg.src;
      const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = (e) => { URL.revokeObjectURL(url); fromMod(e.data); };
      w.onerror = (e) => {
        e.preventDefault();
        console.warn('mod worker failed: ' + e.message);
        if (!tocked && cfg.builtin && worker === w) { w.terminate(); worker = null; fallback(); } else die();
      };
      worker = w;
      const off = fresh().transferControlToOffscreen();
      w.postMessage({ t: 'canvas', canvas: off, ...dims() }, [off]);
    } catch {
      console.warn('mod worker could not be made');
      worker?.terminate();
      worker = null;
      if (cfg.builtin) fallback(); else die();
      return;
    }
    run();
  };

  setInterval(() => {
    tokens = 100;
    if (worker && waiting !== null && performance.now() - waiting > 3000) {
      console.warn('mod stopped: it stopped answering');
      die();
    }
  }, 1000);

  addEventListener('message', (e) => {
    if (e.source !== parent) return;
    const m = e.data as Msg | null;
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'init') {
      if (!init) { init = m as unknown as InitMsg; begin(); }
      return;
    }
    if (!init || over) return;
    if (m.t === 'feed' || m.t === 'store') toMod(m);
    else if (m.t === 'geo') { toMod(m); if (init.reduced) once(); }
    else if (m.t === 'size') resized();
  });
  addEventListener('resize', () => { if (init && !over) resized(); });
  out({ t: 'ready' });
}

// Inside the widget frame: wait for init and the port it carries, then run the mod source with `bakery` in scope.
// After init the widget talks to the shell only on that port.
function widgetBoot(mk: typeof makeBakery, cfg: { origin: string; src: string; pal: string[] }) {
  let recv: ((m: Msg) => void) | null = null;
  addEventListener('message', (e) => {
    const m = e.data as Msg | null;
    const port = e.ports[0];
    if (e.source !== parent || recv || !port || !m || m.t !== 'init') return;
    const b = mk({ ...(m as unknown as InitMsg), w: innerWidth, h: innerHeight }, cfg.pal, (x) => port.postMessage(x), true);
    recv = b.recv;
    port.onmessage = (ev) => {
      const d = ev.data as Msg | null;
      if (d && typeof d.t === 'string') recv!(d);
    };
    (window as unknown as Record<string, unknown>).bakery = b.bakery;
    addEventListener('resize', () => recv!({ t: 'size', w: innerWidth, h: innerHeight }));
    const s = document.createElement('script');
    s.textContent = cfg.src;
    document.head.append(s);
  });
  parent.postMessage({ t: 'ready' }, cfg.origin);
}

// ---- the documents

// JSON for a script element: "<" is escaped so neither "</script" nor "<!--" can appear.
const jsonIn = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
const safeOrigin = (o: string) => (/^https?:\/\/[\w.\-:[\]]+$/.test(o) ? o : '');

const NAMES = ['black', 'blue', 'green', 'cyan', 'red', 'magenta', 'brown', 'gray', 'dgray', 'lblue', 'lgreen', 'lcyan', 'lred', 'lmagenta', 'yellow', 'white'];

export const overlayCsp = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'";
export const widgetCsp = (origin: string) => `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src ${safeOrigin(origin) || "'none'"}`;

export function buildOverlayDoc(o: { source: string; builtin: boolean; origin: string }): string {
  const cfg: FrameCfg = { origin: o.origin, src: o.source, builtin: o.builtin, mk: String(makeBakery), pal: COLORS };
  return `<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${overlayCsp}">
<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}canvas{display:block;width:100%;height:100%}</style>
<script>(${overlayFrame})(${jsonIn(cfg)});</script>`;
}

const FACE = '/fonts/VT323-latin.woff2', FACE_NAME = FACE.split(/[/-]/)[2]!;   // the face has its file's name: a mod may ask for it by that
export type Letters = 'plain' | 'pixel';
const lettersNow = (): Letters => (document.documentElement?.dataset.text === 'plain' ? 'plain' : 'pixel');
export function widgetBaseStyle(origin: string, text: Letters = 'pixel'): string {
  const vars = COLORS.map((c, i) => `--${NAMES[i]}:${c}`).join(';');
  const font = safeOrigin(origin) ? `@font-face{font-family:'${FACE_NAME}';src:url(${safeOrigin(origin)}${FACE}) format('woff2');font-display:swap}` : '';
  const pixel = `'${FACE_NAME}','Courier New',monospace`, plain = text === 'plain';
  const ui = plain ? "system-ui,-apple-system,'Segoe UI',sans-serif" : pixel, mono = plain ? "ui-monospace,'SF Mono',Menlo,monospace" : pixel;
  return font + `:root{${vars};--k-ui:${ui};--k-mono:${mono}}*{box-sizing:border-box}html,body{margin:0;height:100%}`
    + `html{font-family:var(--k-ui);font-size:${plain ? 14 : 20}px;line-height:20px;-webkit-font-smoothing:${plain ? 'antialiased' : 'none'};color:var(--blue);background:var(--white)}`
    + `button,input,textarea,select{font:inherit;border-radius:0}`
    + `.btn{background:var(--blue);color:var(--white);border:2px solid var(--blue);padding:0 10px;box-shadow:2px 2px 0 var(--black);cursor:pointer}`
    + `.btn.alt{background:var(--white);color:var(--blue)}.chip{padding:0 6px;white-space:nowrap}`
    + `:focus-visible{outline:2px solid var(--black);outline-offset:0;box-shadow:0 0 0 4px var(--yellow)}`;
}

export function buildWidgetDoc(o: { source: string; origin: string; text?: Letters }): string {
  const cfg = { origin: o.origin, src: o.source, pal: COLORS };
  return `<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${widgetCsp(o.origin)}">
<style>${widgetBaseStyle(o.origin, o.text)}</style>
<script>(${widgetBoot})(${makeBakery},${jsonIn(cfg)});</script>`;
}

// ---- the host

export type ModSource = string[] | string | null; // urls to fetch (a built-in), the source itself (a user's mod), or nothing

export interface Hooks {
  onAt(id: string, x: number, y: number, r: number): void;
  onStoreSet(id: string, key: string, value: unknown): void;
  onBlip(id: string, f: number, ms: number): void;
  onDead(id: string): void;
  source(id: string, kind: 'overlay' | 'widget'): ModSource;
  seed(id: string): number;
  stored(id: string): Record<string, unknown>;
  onWidget?(id: string): void; // a widget's source arrived: ask widgetFrame(id) again
}

// port: the shell's end of the channel a widget gets at init. From then on the shell and that widget talk only through it.
interface Rec { id: string; frame: HTMLIFrameElement; grants: Readonly<Record<Grant, boolean>>; ready: boolean; loads: number; widget: boolean; port: MessagePort | null }
interface Slot { gkey: string; rec: Rec | null; open?: boolean }   // open: a widget may have its frame

async function textOf(src: ModSource): Promise<string> {
  if (src === null) throw new Error('no source');
  if (typeof src === 'string') return joinSources([src]);
  return joinSources(await Promise.all(src.map(async (u) => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`${u} ${r.status}`);
    return r.text();
  })));
}

// layer: the element that holds every overlay frame. Widget frames are handed out by widgetFrame and placed by the shell.
export function createModHost(layer: HTMLElement, hooks: Hooks) {
  const recs = new Set<Rec>();
  const infos = new Map<string, ModInfo>();
  const overlays = new Map<string, Slot>();
  const widgets = new Map<string, Slot>();
  const texts = new Map<string, string>(); // `${id}:${kind}`, kept so a remount does not fetch again
  const limits = new Map<string, { at: ReturnType<typeof makeLimiter>; store: ReturnType<typeof makeLimiter>; blip: ReturnType<typeof makeLimiter> }>();
  let snapshot: FeedEvent | null = null;
  let geoNow: Geo | null = null, geoSent = '', geoAt = -1e9, geoTimer: ReturnType<typeof setTimeout> | undefined;

  const reduced = (): boolean => still();   // a widget started under it draws once per change
  const post = (rec: Rec, m: Record<string, unknown>) => (rec.port ? rec.port.postMessage(m) : rec.frame.contentWindow?.postMessage(m, '*'));
  const limitsOf = (id: string) => {
    let l = limits.get(id);
    if (!l) limits.set(id, (l = { at: makeLimiter(20), store: makeLimiter(5), blip: makeLimiter(8) }));
    return l;
  };
  const gkey = (m: ModInfo) => JSON.stringify([m.grants, reduced()]);   // a frame learns both once, at init
  const wkey = (m: ModInfo) => gkey(m) + lettersNow();   // and a widget its letters
  const removeRec = (rec: Rec) => { rec.frame.remove(); rec.port?.close(); recs.delete(rec); };
  // A message counts only if it comes from a frame that is in the page right now.
  const recOf = (src: MessageEventSource | null): Rec | null => {
    if (!src) return null;
    for (const r of recs) if (r.frame.isConnected && r.frame.contentWindow === src) return r;
    return null;
  };

  async function load(id: string, kind: 'overlay' | 'widget'): Promise<string> {
    const k = `${id}:${kind}`;
    const have = texts.get(k);
    if (have !== undefined) return have;
    const text = await textOf(hooks.source(id, kind));
    texts.set(k, text);
    return text;
  }

  // A mod of the desk's own runs anywhere. One that was added runs only where the browser can shut it in: it hears of the desk, and could tell.
  const loaded = (m: ModInfo, kind: 'overlay' | 'widget') => Promise.all([load(m.id, kind), m.builtin || walled()]);

  function startOverlay(m: ModInfo) {
    const slot: Slot = { gkey: gkey(m), rec: null };
    overlays.set(m.id, slot);
    loaded(m, 'overlay').then(([source, ok]) => {
      if (!ok || overlays.get(m.id) !== slot) return; // no wall (the Mods window says so), or switched off or changed while fetching
      const frame = document.createElement('iframe');
      frame.className = 'mod';
      frame.setAttribute('inert', '');
      frame.setAttribute('aria-hidden', 'true');
      frame.setAttribute('tabindex', '-1');
      seal(frame, buildOverlayDoc({ source, builtin: m.builtin, origin: location.origin }), '/sealed.html');
      const rec: Rec = { id: m.id, frame, grants: { ...m.grants }, ready: false, loads: 0, widget: false, port: null };
      slot.rec = rec;
      recs.add(rec);
      layer.append(frame);
    }).catch(() => {
      console.warn(`mod ${m.id} did not load`);
      if (overlays.get(m.id) === slot) hooks.onDead(m.id); // stopped, so it is not fetched again on every event
    });
  }

  function startWidget(m: ModInfo) {
    const slot: Slot = { gkey: wkey(m), rec: null };
    widgets.set(m.id, slot);
    loaded(m, 'widget').then(([, ok]) => {
      if (!ok || widgets.get(m.id) !== slot) return;
      slot.open = true;
      hooks.onWidget?.(m.id);
    }).catch(() => {
      console.warn(`mod ${m.id} did not load`);
      if (widgets.get(m.id) === slot) hooks.onDead(m.id);
    });
  }

  function drop(map: Map<string, Slot>, id: string) {
    const s = map.get(id);
    if (s?.rec) removeRec(s.rec);
    map.delete(id);
  }

  // Starts what is wanted, stops what is not, and restarts what has new grants or comes or goes still (a frame learns both once, at init).
  function reconcile(map: Map<string, Slot>, m: ModInfo, want: boolean, start: (m: ModInfo) => void, key = gkey(m)) {
    const cur = map.get(m.id);
    if (cur && (!want || cur.gkey !== key)) drop(map, m.id);
    if (want && !map.has(m.id)) start(m);
  }

  // A widget that has its port is not heard on the window: a document that replaced it has no port.
  function onMessage(e: MessageEvent) {
    const rec = recOf(e.source);
    if (rec && !rec.port) heard(rec, e.data);
  }

  function heard(rec: Rec, d: unknown) {
    if (!isObj(d) || typeof d.t !== 'string') return;
    const { id, grants: g } = rec;
    const lim = limitsOf(id);
    switch (d.t) {
      case 'ready': {
        if (rec.ready) break;
        rec.ready = true;
        const init = {
          t: 'init', id, seed: hooks.seed(id), reduced: reduced(), w: rec.frame.clientWidth, h: rec.frame.clientHeight,
          grants: g, store: g.storage ? hooks.stored(id) : {},
        };
        if (rec.widget) {
          const ch = new MessageChannel();
          ch.port1.onmessage = (e) => { if (recs.has(rec) && rec.frame.isConnected) heard(rec, e.data); };
          rec.frame.contentWindow?.postMessage(init, '*', [ch.port2]);
          rec.port = ch.port1;
        } else post(rec, init);
        if (g.feed && snapshot) post(rec, { t: 'feed', event: snapshot });
        if (g.desk && geoNow) post(rec, { t: 'geo', geo: geoNow });
        break;
      }
      case 'at': {
        const v = g.desk && lim.at.take() ? validAt(d) : null;
        if (v) hooks.onAt(id, v.x, v.y, v.r);
        break;
      }
      case 'store.set': {
        const v = g.storage && lim.store.take() ? validStoreSet(d, hooks.stored(id)) : null;
        if (!v) break;
        hooks.onStoreSet(id, v.key, v.value);
        for (const o of recs) if (o !== rec && o.id === id && o.ready && o.grants.storage) post(o, { t: 'store', key: v.key, value: v.value });
        break;
      }
      case 'blip': {
        const v = g.sound && lim.blip.take() ? validBlip(d) : null;
        if (v) hooks.onBlip(id, v.f, v.ms);
        break;
      }
      case 'dead':
        removeRec(rec);
        hooks.onDead(id);
        break;
    }
  }
  addEventListener('message', onMessage);

  function flushGeo() {
    geoTimer = undefined;
    if (!geoNow) return;
    const j = JSON.stringify(geoNow);
    if (j === geoSent) return;
    geoSent = j;
    geoAt = performance.now();
    for (const r of recs) if (r.ready && r.grants.desk) post(r, { t: 'geo', geo: geoNow });
  }

  return {
    // mods: state.mods.
    sync(mods: readonly ModInfo[]) {
      const ids = new Set(mods.map((m) => m.id));
      for (const id of [...infos.keys()]) {
        if (ids.has(id)) continue;
        drop(overlays, id);
        drop(widgets, id);
        infos.delete(id);
        limits.delete(id);
        texts.delete(`${id}:overlay`);
        texts.delete(`${id}:widget`);
      }
      for (const m of mods) {
        infos.set(m.id, m);
        reconcile(overlays, m, m.on && m.hasOverlay, startOverlay);
        reconcile(widgets, m, m.on && m.hasWidget, startWidget, wkey(m));
      }
    },
    // Tells every frame with the feed grant. The latest snapshot is kept for frames that get ready later.
    feed(event: FeedEvent) {
      if (event.type === 'snapshot') snapshot = event;
      for (const r of recs) if (r.ready && r.grants.feed) post(r, { t: 'feed', event });
    },
    // At most ten a second, and only when it changed.
    geo(g: Geo) {
      geoNow = g;
      if (geoTimer === undefined) geoTimer = setTimeout(flushGeo, Math.max(0, 100 - (performance.now() - geoAt)));
    },
    // A fresh frame for the widget's window, or null while its source is still loading (onWidget fires when it is there).
    widgetFrame(id: string): HTMLIFrameElement | null {
      const slot = widgets.get(id), info = infos.get(id), source = texts.get(`${id}:widget`);
      if (!slot?.open || !info || source === undefined) return null;
      if (slot.rec) removeRec(slot.rec);
      const frame = document.createElement('iframe');
      frame.title = info.title;
      seal(frame, buildWidgetDoc({ source, origin: location.origin, text: lettersNow() }), '/sealed.html');
      const rec: Rec = { id, frame, grants: { ...info.grants }, ready: false, loads: 0, widget: true, port: null };
      frame.addEventListener('load', () => {
        if (++rec.loads < 2) return;
        removeRec(rec); // it navigated away
        hooks.onDead(id);
      });
      slot.rec = rec;
      recs.add(rec);
      return frame;
    },
  };
}
