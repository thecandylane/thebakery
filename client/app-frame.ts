// The sealed page of an app, and the broker: the only place that talks to it.
// A page runs in an opaque frame (no origin, no address, no network) inside a second one, which is ours (app-outer.html): its CSP lets the page go nowhere, so not by leaving either (a frame's own CSP does not stop that).
// No CSP stops WebRTC. A header of the outer frame does, in Chrome from 152 on and in the Bakery app; walled() (sealed.ts) says whether this browser has it. In one that has not, an app that could tell something is not opened (desktop.ts).
// It speaks on one port. Which app a port belongs to is known here and is put into the address of the call, so nothing a page says makes it another; what it may do, the desk decides at each call (desk/apps.ts).
import { makeLimiter, widgetBaseStyle } from './mod-host.ts';
import type { Letters } from './mod-host.ts';
import { still } from './still.ts';

type Said = { ok: true; data?: unknown } | { ok: false; error?: string };
export interface Hooks {
  call(app: string, name: string, body: unknown): Promise<Said>;   // POST /live/app/<app>/<name>
  nav(kind: string, id: string): void;   // what `do` does, once the desk said it may
  open?(url: string): void;   // a page of the internet in the browser: the desk gave the address, the app never hears it
  touched(frame: HTMLIFrameElement): void;   // a press in the page: the shell cannot see it
  bar(frame: HTMLIFrameElement): void;   // ⌘K in the page
  wrong?(app: string, d: { text: string; line: number; col: number }): void;   // an error nobody in the page caught
  gone(frame: HTMLIFrameElement, app: string): void;   // it is being stopped
}
export const MAX_SAID = 1_600_000, MAX_OPEN = 20;
const NAME = /^[a-z][a-z0-9_-]{0,40}$/, KINDS = ['project', 'space', 'thread'];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const short = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200;

// What a page asked, as a call of the desk; or why not. Built anew, so nothing else of the message goes on.
export function asked(d: unknown): { n: number; name: string; body: Record<string, unknown> } | { n: number; error: string } {
  if (!isObj(d) || !Number.isSafeInteger(d.n)) return { n: -1, error: 'Not a message' };
  const n = d.n as number, k = d.key, no = (error: string) => ({ n, error });
  let size = 0; try { size = (JSON.stringify([d.value, d.was, d.args]) ?? '').length; } catch { return no('Not plain data'); }
  if (size > MAX_SAID) return no('Too big');
  switch (d.t) {
    case 'get': return short(k) ? { n, name: 'bakery.store', body: { op: 'get', key: k } } : no('No key');
    case 'set': return short(k) && d.value !== undefined ? { n, name: 'bakery.store', body: { op: 'set', key: k, value: d.value, ...(d.was === undefined ? {} : { was: d.was }) } } : no('No key or no value');
    case 'read': return short(d.source) ? { n, name: 'bakery.read', body: { source: d.source, ...(d.press === true ? { press: true } : {}) } } : no('No source');
    case 'do': if (d.action === 'open') return isObj(d.args) && short(d.args.id) ? { n, name: 'bakery.do', body: { action: 'open', id: d.args.id } } : no('Not known');
      return d.action === 'nav' && isObj(d.args) && KINDS.includes(d.args.kind as string) && short(d.args.id) ? { n, name: 'bakery.do', body: { action: 'nav' } } : no('Not known');
    case 'call': return typeof d.name === 'string' && NAME.test(d.name) ? { n, name: d.name, body: { args: d.args ?? null } } : no('No such call');
    case 'fetch': {   // to a host of its manifest (url), or to what the owner typed (at); the desk says whether
      const a = d.args; if (!isObj(a)) return no('Not known');
      const args = Object.fromEntries(['url', 'at', 'path', 'as', 'method', 'headers', 'body', 'bytes'].filter((x) => a[x] !== undefined).map((x) => [x, a[x]])); return { n, name: 'bakery.fetch', body: { args } };
    }
    case 'files': {   // in a file or folder the owner picked for it, by the name its manifest gave that place
      const a = d.args; if (!isObj(a)) return no('Not known');
      const args = Object.fromEntries(['in', 'op', 'path', 'from', 'size', 'bytes', 'body', 'add', 'was'].filter((x) => a[x] !== undefined).map((x) => [x, a[x]])); return { n, name: 'bakery.files', body: { args } };
    }
    default: return no('Not known');
  }
}

// ---- in the page, before its own script. Stringified, so it closes over nothing
function pageBoot() {
  const wait = new Map<number, [(v: unknown) => void, (e: Error) => void]>(), heard: ((key: string, value: unknown) => void)[] = [], early: unknown[] = [];
  let port: MessagePort | null = null, n = 0;
  const out = (m: unknown) => { if (port) port.postMessage(m); else early.push(m); };
  const ask = (m: Record<string, unknown>) => new Promise((yes, no) => { const id = ++n; wait.set(id, [yes, no]); try { out({ ...m, n: id }); } catch (e) { wait.delete(id); no(e as Error); } });
  const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), picked = (op: string, name: string, path?: string, more?: object) => ask({ t: 'files', args: { ...more, op, in: name, path } });
  const bakery = {
    files: {
      list: (name: string, path?: string) => picked('list', name, path), read: (name: string, path?: string, more?: { bytes?: boolean }) => picked('read', name, path, more).then((v) => { const a = v as { body: string }; return { ...a, body: more?.bytes ? bytes(a.body) : a.body }; }),
      write: (name: string, path: string | undefined, body: string | Uint8Array, more?: object) => { let s = ''; if (typeof body !== 'string') for (const c of body) s += String.fromCharCode(c); return picked('write', name, path, { ...more, ...(typeof body === 'string' ? { body } : { body: btoa(s), bytes: true }) }); },
    },
    window: '',
    get: (key: string) => ask({ t: 'get', key }), set: (key: string, value: unknown, was?: unknown) => ask({ t: 'set', key, value, was }), onChange(fn: (key: string, value: unknown) => void) { heard.push(fn); },
    read: (source: string, press?: boolean) => ask({ t: 'read', source, press }), do: (action: string, args: unknown) => ask({ t: 'do', action, args }), call: (name: string, args?: unknown) => ask({ t: 'call', name, args }),
    fetch: (to: string | object, more?: { bytes?: boolean }) => ask({ t: 'fetch', args: { ...more, ...(typeof to === 'string' ? { url: to } : to) } }).then((v) => { const a = v as { status: number; body: string }; return { ...a, ok: a.status >= 200 && a.status < 300, body: more?.bytes ? bytes(a.body) : a.body }; }),
  };
  (window as any).bakery = bakery;
  addEventListener('message', (e) => {
    if (e.source !== parent || port || !e.ports[0] || e.data?.t !== 'init') return;
    port = e.ports[0]; bakery.window = e.data.window;
    port.onmessage = ({ data: d }) => {
      if (d.t === 'store') heard.forEach((f) => f(d.key, d.value));
      else if (d.t === 'press') { const at = document.elementFromPoint(d.x, d.y) as HTMLElement | null; at?.closest<HTMLElement>('input,textarea,select,button,a,[tabindex],[contenteditable]')?.focus(); at?.click(); }   // the shell took this one: see touch()
      else if (d.t === 'style') document.getElementById('bakery-style')!.textContent = d.css;
      else { const w = wait.get(d.n); wait.delete(d.n); if (d.ok) w?.[0](d.data); else w?.[1](new Error(d.error)); }
    };
    early.splice(0).forEach(out);
  });
  addEventListener('pointerdown', () => out({ t: 'touch' }), true);
  addEventListener('keydown', (ev) => { const e = ev as KeyboardEvent; if (e.isTrusted && e.metaKey && !e.shiftKey && !e.altKey && !e.ctrlKey && e.key === 'k') { e.preventDefault(); out({ t: 'bar' }); } }, true);
  addEventListener('load', () => parent.postMessage({ t: 'loaded' }, '*'));
  let oops = 0; const wrong = (text: unknown, line = 0, col = 0) => { if (++oops <= 5) out({ t: 'oops', text: String(text).slice(0, 300), line, col }); };
  addEventListener('error', (e) => { if (e.message) wrong(e.message, e.lineno, e.colno); }); addEventListener('unhandledrejection', (e) => { const r = e.reason; wrong(r instanceof Error ? `${r.name}: ${r.message}` : r); });
  parent.postMessage({ t: 'ready' }, '*');
}
const from = (o: string) => (/^https?:\/\/[\w.\-:[\]]+$/.test(o) ? o : '');
export const appCsp = (origin: string) => `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src ${from(origin) ? `${from(origin)}/fonts/` : "'none'"}; form-action 'none'; base-uri 'none'`;
// Under Reduce motion or low power (still.ts) no page of an app moves by its CSS. What it moves by script is its own to stop.
export const appStyle = (origin: string, text?: Letters, calm = still()): string => widgetBaseStyle(origin, text) + (calm ? '*,::before,::after{animation:none!important;transition:none!important}' : '');
export function buildAppDoc(o: { html: string; origin: string; title: string; text?: Letters }): string {
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${appCsp(o.origin)}"><meta http-equiv="x-dns-prefetch-control" content="off"><title>${o.title.replace(/[<&]/g, '')}</title><style id="bakery-style">${appStyle(o.origin, o.text)}</style><script>(${pageBoot})();</script>${o.html}`;
}

// ---- the broker
// In a page that is stopped at an error, the line of the app's own file: what we put before it is taken off.
export const lineIn = (page: string, html: string, line: unknown): number => { const own = Number(line) - (page.slice(0, page.length - html.length).split('\n').length - 1); return Number.isInteger(own) && own > 0 ? own : 0; };
interface Rec { line: (n: unknown) => number; app: string; frame: HTMLIFrameElement; door: HTMLButtonElement; page: string; left: number; grabs: number; port: MessagePort | null; open: number; over: number; take: ReturnType<typeof makeLimiter> }
export function createApps(hooks: Hooks) {
  const recs = new Set<Rec>();
  const letters = (): Letters => (document.documentElement.dataset.text === 'plain' ? 'plain' : 'pixel');
  const drop = (r: Rec) => { recs.delete(r); r.port?.close(); r.door.remove(); r.frame.remove(); if (held === r) held = null; };
  const stop = (r: Rec) => { recs.delete(r); hooks.gone(r.frame, r.app); drop(r); };
  async function heard(r: Rec, d: unknown) {
    if (!recs.has(r)) return;
    if (!r.take.take()) { if (++r.over > 500) stop(r); return void r.port?.postMessage({ n: isObj(d) ? d.n : -1, ok: false, error: 'Too many at once' }); }   // one that goes on and on is ended
    if (isObj(d) && d.t === 'touch') return hooks.touched(r.frame);
    if (isObj(d) && d.t === 'bar') { if (document.activeElement === r.frame) hooks.bar(r.frame); return; }
    if (isObj(d) && d.t === 'oops') { const line = r.line(d.line); return hooks.wrong?.(r.app, { text: String(d.text).slice(0, 300), line, col: line > 1 ? Number(d.col) || 0 : 0 }); }
    const q = asked(d), say = (a: Said) => { if (recs.has(r)) r.port?.postMessage({ ...a, n: q.n }); };
    if ('error' in q) return say({ ok: false, error: q.error });
    if ((q.body.press || q.body.action === 'open') && !navigator.userActivation?.isActive) return say({ ok: false, error: 'Only on a press' });   // else a page could open tabs, or ask GitHub, all day
    if (r.open >= MAX_OPEN) return say({ ok: false, error: 'Too many at once' });
    r.open++; let a: Said; try { a = await hooks.call(r.app, q.name, q.body); } catch { a = { ok: false, error: 'The desk did not answer' }; } r.open--;
    if (a.ok && q.name === 'bakery.do' && q.body.action === 'open') { if (recs.has(r)) hooks.open?.(String(a.data)); a = { ok: true, data: null }; }
    else if (a.ok && q.name === 'bakery.do' && recs.has(r)) { const g = (d as { args: { kind: string; id: string } }).args; hooks.nav(g.kind, g.id); }
    if (a.ok && q.body.op === 'set') changed(r.app, q.body.key as string, q.body.value, r);
    say(a.ok ? { ok: true, data: a.data } : { ok: false, error: a.error ?? 'It did not work' });
  }
  // What an app keeps was written, by one of its windows or by an action: its other pages hear it.
  function changed(app: string, key: string, value: unknown, not?: Rec) { for (const r of recs) if (r.app === app && r !== not) r.port?.postMessage({ t: 'store', key, value }); }
  addEventListener('message', (e) => {
    const r = [...recs].find((x) => x.frame.isConnected && x.frame.contentWindow === e.source); if (!r || !isObj(e.data)) return;
    if (e.data.t === 'gone') return stop(r);
    if (e.data.t === 'hello') { if (r.page) r.frame.contentWindow!.postMessage({ t: 'page', page: r.page }, '*'); r.page = ''; if (r.frame.inert) r.frame.before(r.door); return; }   // only a page of the desk's own is ever in there
    if (e.data.t === 'pressed') { if (asks?.r === r) asks.hear(e.data.on === true); return; }
    if (e.data.t !== 'ready' || r.port) return;
    const c = new MessageChannel(); r.port = c.port1; c.port1.onmessage = (m) => void heard(r, m.data);
    r.frame.contentWindow!.postMessage({ t: 'init', window: r.frame.dataset.window }, '*', [c.port2]);
  });
  // The keyboard goes into a page only when the owner goes into it. Until then its frame is inert, so a press on it is the shell's to see. It goes in two ways:
  //   the pointer moved over it, which makes it live; the press is then its own. Whether there was one the frame around it knows, for 5 seconds: that is how long the browser counts a press
  //   its door, a button before it that is there while it is inert: what Tab and a screen reader find
  // For those 5 seconds after the owner left it, a page can take the keyboard back by focus(). Measured in Chrome 161: inert does not stop that, nor does a permissions policy; a frame that is not drawn cannot. (Later, or never pressed, the browser refuses by itself.) So:
  //   in that time the pointer alone does not let it in: the shell takes the press and hands it on (touch), and what takes the focus without one is known for what it is
  //   one that did it (took) loses it at once and is not drawn until the time is over; and from then on it is not drawn from the moment the owner leaves it. What it can hear is what is typed between the first taking and the giving back (measured: up to 0.1 s), once until the desk is loaded anew
  //   where the browser does not refuse, and it goes on with no press at all, it is stopped
  const PRESS = 5200, FAR = 6; let held: Rec | null = null, prev: HTMLElement | null = null, asks: { r: Rec; hear: (on: boolean) => void } | null = null, pos: number[] | null = null, base: number[] | null = null, quiet = false; const took = new Set<string>();   // held: the page that has it by right. quiet: a key was typed on the desk, and the pointer has not moved on from base since
  const shut = (r: Rec) => { if (r.frame.inert) return; r.frame.inert = true; if (r.frame.isConnected) r.frame.before(r.door); }, lift = (r: Rec) => { r.frame.inert = false; r.frame.style.display = ''; r.door.remove(); };
  const hide = (r: Rec) => { const till = r.left + PRESS - performance.now(); if (till <= 0) return; r.frame.style.display = 'none'; setTimeout(() => { if (held !== r) r.frame.style.display = ''; }, till); };
  const leave = () => { const r = held; held = null; if (r) { r.left = performance.now(); if (took.has(r.app)) hide(r); } for (const x of recs) shut(x); };
  const enter = (r: Rec) => { if (held !== r) leave(); held = r; lift(r); r.frame.focus({ preventScroll: true }); r.frame.contentWindow?.postMessage({ t: 'enter' }, '*'); };
  const under = (e: Event) => { const { clientX: x, clientY: y, target: t } = e as PointerEvent; return [...recs].find((r) => { if (r === held || !(t instanceof Node) || t === r.frame || !t.contains(r.frame)) return false; const b = r.frame.getBoundingClientRect(); return x >= b.left && x < b.right && y >= b.top && y < b.bottom; }); };
  const moved = (e: Event) => {
    if (!e.isTrusted) return; const { clientX: x, clientY: y } = e as PointerEvent; pos = [x, y]; const r = under(e); for (const o of recs) if (o !== held && o !== r) shut(o);
    if (!r?.frame.inert || took.has(r.app) || performance.now() - r.left < PRESS) return;
    if (quiet) { base ??= [x, y]; if (Math.hypot(x - base[0]!, y - base[1]!) < FAR) return; quiet = false; }
    lift(r);   // a pointer that lies still, or trembles while the owner types, lets nothing in
  };
  const typed = (e: Event) => { if (!e.isTrusted) return; if (e.type === 'keydown') { base = [...recs].some((r) => r.frame.matches(':hover')) ? null : pos; quiet = true; } leave(); };
  const touch = (e: Event) => {   // a press on a page that is not let in, or was a moment ago and the browser does not know yet: it goes in, and is told where. The desk's own work on a press goes first
    const r = e.isTrusted && (e as PointerEvent).button === 0 ? under(e) : undefined; typed(e); if (!r) return;
    e.preventDefault(); const b = r.frame.getBoundingClientRect(), by = b.width / (r.frame.offsetWidth || 1) || 1, x = ((e as PointerEvent).clientX - b.left) / by, y = ((e as PointerEvent).clientY - b.top) / by; setTimeout(() => { if (!recs.has(r)) return; enter(r); r.port?.postMessage({ t: 'press', x, y }); });
  };
  const pressed = (r: Rec) => new Promise<boolean>((yes) => { asks = { r, hear: yes }; r.frame.contentWindow?.postMessage({ t: 'pressed' }, '*'); setTimeout(() => yes(false), 150); });
  const check = () => setTimeout(async () => {
    const r = [...recs].find((x) => x.frame === document.activeElement); if (!r || held === r) return;
    if (!r.frame.inert && await pressed(r) && !r.frame.inert) { if (document.activeElement === r.frame) held = r; return; }
    if (held === r || document.activeElement !== r.frame) return; took.add(r.app); shut(r); hide(r); if (performance.now() - r.left > PRESS && ++r.grabs > 3) stop(r);
    if (prev?.isConnected) prev.focus({ preventScroll: true }); if (document.activeElement === r.frame) r.frame.blur();
  });
  document.addEventListener('focusin', (e) => { const t = e.target as HTMLElement; if ([...recs].some((x) => x.frame === t)) return check(); if (held) leave(); prev = t; }, true);
  document.addEventListener('keydown', typed, true); document.addEventListener('pointerdown', touch, true); document.addEventListener('pointermove', moved, true);
  addEventListener('blur', check);
  return {
    typed, check, changed,
    frame(app: string, win: string, title: string, html: string): HTMLIFrameElement {
      const frame = document.createElement('iframe'); frame.setAttribute('sandbox', 'allow-scripts'); frame.setAttribute('aria-label', title); frame.dataset.window = win; frame.inert = true; frame.src = '/app-outer.html';
      const door = document.createElement('button'); door.type = 'button'; door.className = 'app-door'; door.style.position = 'absolute';   // it comes and goes, and nothing moves by it
      door.textContent = `Go into ${title}`;
      const page = buildAppDoc({ html, title, origin: location.origin, text: letters() });
      const r: Rec = { app, frame, door, page, line: (n) => lineIn(page, html, n), left: -1e9, grabs: 0, port: null, open: 0, over: 0, take: makeLimiter(60) }; let loads = 0; frame.addEventListener('load', () => { if (++loads > 1) return stop(r); setTimeout(() => { if (r.page && recs.has(r)) stop(r); }, 2000); });
      door.addEventListener('click', (e) => { if (!e.isTrusted) return; enter(r); });
      frame.addEventListener('pointerleave', () => { if (held !== r) shut(r); });
      for (const o of recs) if (o.port && !o.frame.isConnected) drop(o);   // of a window that was closed
      recs.add(r); return frame;
    },
    drop(frame: Element | null) { for (const r of recs) if (r.frame === frame) drop(r); },
    look() { for (const r of recs) r.port?.postMessage({ t: 'style', css: appStyle(location.origin, letters()) }); },   // the letters changed, or the desk came to rest or moves again
  };
}
