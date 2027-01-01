import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  validAt, validBlip, validStoreSet, makeLimiter, parseModStore, joinSources, makeBakery,
  buildOverlayDoc, buildWidgetDoc, overlayCsp, widgetCsp, widgetBaseStyle, createModHost,
} from './mod-host.ts';
import type { InitMsg } from './mod-host.ts';

const NONE = { feed: false, desk: false, storage: false, sound: false };
const ALL = { feed: true, desk: true, storage: true, sound: true };
const init = (grants = NONE, store: Record<string, unknown> = {}): InitMsg => ({ id: 'm', seed: 7, reduced: false, w: 400, h: 300, grants, store });
const PAL = ['#000', '#00A'];

test('validAt needs finite numbers and clamps r to 8..48', () => {
  assert.deepEqual(validAt({ x: 1, y: 2, r: 22 }), { x: 1, y: 2, r: 22 });
  assert.equal(validAt({ x: 1, y: 2, r: 2 })!.r, 8);
  assert.equal(validAt({ x: 1, y: 2, r: 99 })!.r, 48);
  for (const bad of [{ x: NaN, y: 0, r: 9 }, { x: 0, y: Infinity, r: 9 }, { x: '1', y: 0, r: 9 }, { x: 0, y: 0 }, {}]) assert.equal(validAt(bad), null);
});

test('validBlip clamps f to 80..2000 and ms to 10..200', () => {
  assert.deepEqual(validBlip({ f: 440, ms: 50 }), { f: 440, ms: 50 });
  assert.deepEqual(validBlip({ f: 1, ms: 1 }), { f: 80, ms: 10 });
  assert.deepEqual(validBlip({ f: 1e9, ms: 1e9 }), { f: 2000, ms: 200 });
  assert.equal(validBlip({ f: 'a', ms: 1 }), null);
  assert.equal(validBlip({ f: 440 }), null);
});

test('validStoreSet checks key, value size and the whole object', () => {
  assert.deepEqual(validStoreSet({ key: 'k', value: { a: [1] } }, {}), { key: 'k', value: { a: [1] } });
  for (const key of ['', 'x'.repeat(65), 5, undefined, '__proto__']) assert.equal(validStoreSet({ key, value: 1 }, {}), null);
  assert.ok(validStoreSet({ key: 'x'.repeat(64), value: 1 }, {}));
  assert.equal(validStoreSet({ key: 'k', value: undefined }, {}), null);
  assert.equal(validStoreSet({ key: 'k', value: () => 1 }, {}), null);
  const cyc: Record<string, unknown> = {};
  cyc.self = cyc;
  assert.equal(validStoreSet({ key: 'k', value: cyc }, {}), null);
  assert.ok(validStoreSet({ key: 'k', value: 'x'.repeat(4094) }, {}));
  assert.equal(validStoreSet({ key: 'k', value: 'x'.repeat(4095) }, {}), null);
  // Fifteen full values fit under 65536; the sixteenth does not, but replacing one of them does.
  const full = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`k${i}`, 'x'.repeat(4000)]));
  assert.ok(validStoreSet({ key: 'new', value: 'x'.repeat(4000) }, full));
  const more = { ...full, k15: 'x'.repeat(4000), k16: 'x'.repeat(4000) };
  assert.equal(validStoreSet({ key: 'k17', value: 'x'.repeat(4000) }, more), null);
  assert.ok(validStoreSet({ key: 'k0', value: 'x' }, full));
  // The value is a clone, not the sender's object.
  const v = { a: 1 };
  assert.notEqual(validStoreSet({ key: 'k', value: v }, {})!.value, v);
});

test('makeLimiter allows a burst, then the rate', () => {
  let now = 0;
  const l = makeLimiter(5, () => now);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(() => l.take()), [true, true, true, true, true, false, false]);
  now = 200; // one token back
  assert.deepEqual([l.take(), l.take()], [true, false]);
  now = 10_000; // never more than a full bucket
  assert.equal([1, 2, 3, 4, 5, 6].filter(() => l.take()).length, 5);
});

test('parseModStore is tolerant', () => {
  assert.deepEqual(parseModStore('{"a":1,"b":[2]}'), { a: 1, b: [2] });
  for (const bad of [null, undefined, '', 'nope', '[1]', '5', '"x"', 7]) assert.deepEqual(parseModStore(bad), {});
  assert.deepEqual(parseModStore('{"__proto__":1,"ok":2}'), { ok: 2 });
  assert.deepEqual(parseModStore(JSON.stringify({ big: 'x'.repeat(5000), ok: 1 })), { ok: 1 });
  assert.deepEqual(parseModStore(JSON.stringify({ ['k'.repeat(65)]: 1 })), {});
  const huge = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, 'x'.repeat(4000)]));
  assert.deepEqual(parseModStore(JSON.stringify(huge)), {});
  assert.equal(Object.getPrototypeOf(parseModStore('{"constructor":1}')), Object.prototype);
});

test('joinSources strips export at line starts only and joins in order', () => {
  assert.equal(joinSources(['export function a() {}\nexport const b = 1;', 'const c = 2; // export x']), 'function a() {}\nconst b = 1;\nconst c = 2; // export x');
  assert.equal(joinSources(['  export x']), '  export x');
});

// ---- makeBakery, the one object every mod sees

function bakeryOf(grants = NONE, store: Record<string, unknown> = {}, widget = false) {
  const sent: Record<string, unknown>[] = [];
  const b = makeBakery(init(grants, store), PAL, (m) => sent.push(m), widget);
  return { ...b, sent };
}

test('a call without its grant does nothing', () => {
  const { bakery, recv, sent } = bakeryOf(NONE, { seed: 5 });
  const heard: unknown[] = [];
  bakery.on((e) => heard.push(e));
  bakery.at(1, 2, 20);
  bakery.blip(440, 50);
  bakery.store.set('a', 1);
  recv({ t: 'feed', event: { type: 'activity', thread: 'x' } });
  recv({ t: 'geo', geo: { w: 1, h: 1, wins: [], guard: [], shelfY: 1 } });
  recv({ t: 'store', key: 'a', value: 2 });
  assert.deepEqual(sent, []);
  assert.deepEqual(heard, []);
  assert.equal(bakery.geo, null);
  assert.equal(bakery.store.get('seed'), undefined);
  assert.equal(bakery.store.get('a'), undefined);
});

test('with its grants a mod talks and hears', () => {
  const { bakery, recv, sent } = bakeryOf(ALL, { seed: 5 });
  const heard: unknown[] = [], changed: unknown[] = [];
  bakery.on((e) => heard.push(e));
  bakery.store.onChange((k, v) => changed.push([k, v]));
  bakery.at(1, 2, 20);
  bakery.blip(440, 50);
  bakery.store.set('a', { n: 1 });
  assert.deepEqual(sent, [{ t: 'at', x: 1, y: 2, r: 20 }, { t: 'blip', f: 440, ms: 50 }, { t: 'store.set', key: 'a', value: { n: 1 } }]);
  assert.deepEqual(bakery.store.get('a'), { n: 1 });
  assert.equal(bakery.store.get('seed'), 5);
  recv({ t: 'feed', event: { type: 'activity', thread: 'x' } });
  assert.deepEqual(heard, [{ type: 'activity', thread: 'x' }]);
  recv({ t: 'store', key: 'speed', value: 2 });
  assert.deepEqual(changed, [['speed', 2]]);
  assert.equal(bakery.store.get('speed'), 2);
  const geo = { w: 9, h: 9, wins: [], guard: [], shelfY: 9 };
  recv({ t: 'geo', geo });
  assert.deepEqual(bakery.geo, geo);
});

test('store.set drops what is too big or cannot be cloned, and what it keeps is a copy', () => {
  const { bakery, sent } = bakeryOf(ALL);
  bakery.store.set('big', 'x'.repeat(5000));
  bakery.store.set('fn', () => 1);
  bakery.store.set('undef', undefined);
  assert.deepEqual(sent, []);
  const v = { a: 1 };
  bakery.store.set('v', v);
  v.a = 2;
  assert.deepEqual(bakery.store.get('v'), { a: 1 });
});

test('a tick clears the canvas, runs the frame callback and answers with a tock', () => {
  const calls: string[] = [];
  const ctx = {
    clearRect: () => calls.push('clear'), setTransform: () => calls.push('transform'), fillRect: (x: number, y: number, w: number) => calls.push(`rect ${x} ${y} ${w}`),
    fillStyle: '', imageSmoothingEnabled: true,
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const { bakery, recv, sent } = bakeryOf();
  bakery.frame((t, dt) => { calls.push(`frame ${t} ${dt}`); bakery.sprite(['1.', '.x'], 10, 20, 3); });
  recv({ t: 'canvas', canvas: canvas as unknown as OffscreenCanvas, w: 400, h: 300, dpr: 2 });
  assert.deepEqual([canvas.width, canvas.height, ctx.imageSmoothingEnabled], [800, 600, false]);
  recv({ t: 'tick', time: 1.5, dt: 0.016, n: 4 });
  assert.deepEqual(calls, ['transform', 'clear', 'frame 1.5 0.016', 'rect 10 20 3']); // '.' and 'x' are clear
  assert.deepEqual(sent, [{ t: 'tock', n: 4 }]);
  recv({ t: 'size', w: 100, h: 50, dpr: 1 });
  assert.deepEqual([bakery.width, bakery.height, canvas.width], [100, 50, 100]);
});

test('makeBakery survives being stringified, as it is when it is put into a frame', () => {
  const rebuilt = new Function(`return ${String(makeBakery)}`)() as typeof makeBakery;
  const sent: unknown[] = [];
  const { bakery } = rebuilt(init(ALL), PAL, (m) => sent.push(m), false);
  bakery.at(3, 4, 5);
  assert.deepEqual(sent, [{ t: 'at', x: 3, y: 4, r: 5 }]);
});

// ---- the documents

const scriptOf = (doc: string) => {
  const m = doc.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(m, 'one script');
  return m[1]!;
};
const EVIL = '</script><script>alert(1)</script></SCRIPT ><!-- <script>';

test('the overlay document keeps its CSP and cannot be closed early by the source', () => {
  const doc = buildOverlayDoc({ source: 'bakery.frame(() => {});', builtin: true, origin: 'http://127.0.0.1:4173' });
  assert.ok(doc.startsWith('<!doctype html>'));
  assert.ok(doc.includes(`<meta http-equiv="Content-Security-Policy" content="${overlayCsp}">`));
  assert.equal(overlayCsp, "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'");
  assert.equal(doc.match(/<script/gi)?.length, 1);
  assert.equal(doc.match(/<\/script>/g)?.length, 1);
  const evil = buildOverlayDoc({ source: EVIL, builtin: false, origin: 'http://127.0.0.1:4173' });
  assert.equal(evil.match(/<script/gi)?.length, 1);
  assert.equal(evil.match(/<\/script/gi)?.length, 1);
  assert.equal(evil.match(/<!--/g), null);
  new vm.Script(scriptOf(evil)); // still valid JavaScript
});

test('the widget document keeps its CSP, carries the palette and font, and cannot be closed early', () => {
  const origin = 'http://127.0.0.1:4173';
  const doc = buildWidgetDoc({ source: 'bakery.root.textContent = "x";', origin });
  assert.ok(doc.includes(`content="${widgetCsp(origin)}"`));
  assert.equal(widgetCsp(origin), `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src ${origin}`);
  assert.equal(widgetCsp('javascript:alert(1)//'), "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src 'none'");
  const style = widgetBaseStyle(origin);
  assert.equal(style.match(/--\w+:#[0-9A-F]{6}/g)?.length, 16);
  assert.ok(style.includes(`url(${origin}/fonts/VT323-latin.woff2)`));
  assert.ok(style.includes("font-family:'VT323'") && style.includes("--k-mono:'VT323','Courier New',monospace") && style.includes('font-size:20px'));
  const plain = widgetBaseStyle(origin, 'plain');
  assert.ok(plain.includes('--k-ui:system-ui') && plain.includes('font-size:14px'), 'a widget has the letters of the desk');
  assert.ok(style.includes('--white:#FFFFFF') && style.includes('--blue:#0000AA'));
  for (const sel of ['.btn{', '.btn.alt{', '.chip{']) assert.ok(style.includes(sel), sel);
  assert.equal(doc.match(/<script/gi)?.length, 1);
  const evil = buildWidgetDoc({ source: EVIL, origin });
  assert.equal(evil.match(/<script/gi)?.length, 1);
  assert.equal(evil.match(/<\/script/gi)?.length, 1);
  assert.equal(evil.match(/<!--/g), null);
  new vm.Script(scriptOf(evil));
});

// ---- the frames, run against a fake browser

// Objects made inside the vm have another realm's prototypes; a JSON round trip makes them comparable.
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

type Listener = (e: { source: unknown; data: unknown; ports: unknown[] }) => void;
function fakeBrowser() {
  const log = { out: [] as [Record<string, unknown>, string][], blobs: [] as string[], workers: [] as FakeWorker[], head: [] as { textContent: string }[], warns: [] as string[], raf: [] as ((ms: number) => void)[] };
  const state = { clock: 1000, throwWorker: false };
  const listeners = new Map<string, Listener>();
  let interval: (() => void) | null = null;
  class FakeWorker {
    posted: [Record<string, unknown>, unknown][] = [];
    terminated = false;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: ((e: { message: string; preventDefault(): void }) => void) | null = null;
    url: string;
    constructor(url: string) {
      this.url = url;
      if (state.throwWorker) throw new Error('no workers');
      log.workers.push(this);
    }
    postMessage(m: Record<string, unknown>, transfer?: unknown) { this.posted.push([plain(m), transfer]); }
    terminate() { this.terminated = true; }
  }
  const parent = { postMessage: (m: Record<string, unknown>, origin: string) => log.out.push([plain(m), origin]) };
  const fakeCanvas = () => ({ removed: false, remove() { this.removed = true; }, transferControlToOffscreen: () => ({ off: true }), getContext: () => null });
  const g: Record<string, unknown> = {
    parent, console: { warn: (s: string) => log.warns.push(s) }, innerWidth: 800, innerHeight: 600, devicePixelRatio: 2,
    performance: { now: () => state.clock },
    addEventListener: (t: string, fn: Listener) => listeners.set(t, fn),
    requestAnimationFrame: (fn: (ms: number) => void) => log.raf.push(fn),
    cancelAnimationFrame: () => { log.raf.length = 0; },
    setInterval: (fn: () => void) => { interval = fn; },
    URL: { createObjectURL: (b: { text: string }) => { log.blobs.push(b.text); return 'blob:x'; }, revokeObjectURL: () => {} },
    Blob: class { text: string; constructor(parts: string[]) { this.text = parts.join(''); } },
    Worker: FakeWorker,
    document: {
      createElement: (tag: string) => (tag === 'canvas' ? fakeCanvas() : { textContent: '' }),
      body: { append: () => {} },
      head: { append: (s: { textContent: string }) => log.head.push(s) },
    },
  };
  g.window = g;
  const ctx = vm.createContext(g);
  return {
    log, state, ctx,
    run: (script: string) => vm.runInContext(script, ctx),
    fromShell: (data: unknown, ports: unknown[] = []) => listeners.get('message')!({ source: parent, data, ports }),
    fromElsewhere: (data: unknown, ports: unknown[] = []) => listeners.get('message')!({ source: {}, data, ports }),
    tickWatchdog: () => interval!(),
    FakeWorker,
  };
}

const ORIGIN = 'http://127.0.0.1:4173';
const INIT = (over: Record<string, unknown> = {}) => ({ t: 'init', id: 'm', seed: 9, reduced: false, w: 800, h: 600, grants: ALL, store: { speed: 2 }, ...over });
const overlayScript = (source: string, builtin = true) => scriptOf(buildOverlayDoc({ source, builtin, origin: ORIGIN }));
const sentTypes = (b: ReturnType<typeof fakeBrowser>) => b.log.out.map(([m]) => m.t);

test('overlay frame: says ready to its parent origin, ignores everyone else, starts one worker at init', () => {
  const b = fakeBrowser();
  b.run(overlayScript('bakery.frame(() => {});'));
  assert.deepEqual(b.log.out, [[{ t: 'ready' }, ORIGIN]]);
  b.fromElsewhere(INIT());
  assert.equal(b.log.workers.length, 0);
  b.fromShell({ t: 'feed', event: { type: 'activity', thread: 'x' } }); // before init: dropped
  b.fromShell(INIT());
  b.fromShell(INIT({ seed: 1 }));
  assert.equal(b.log.workers.length, 1);
  const w = b.log.workers[0]!;
  assert.deepEqual(w.posted[0]![0], { t: 'canvas', canvas: { off: true }, w: 800, h: 600, dpr: 2 });
  assert.equal(b.log.raf.length, 1);
});

test('the worker script has the init, the bakery and then the mod source, and runs', () => {
  const b = fakeBrowser();
  b.run(overlayScript('bakery.frame((t) => { bakery.at(t, 2, 20); bakery.store.set("seen", bakery.seed); });'));
  b.fromShell(INIT());
  const text = b.log.blobs[0]!;
  assert.ok(text.includes('"seed":9') && text.trimEnd().endsWith('});'));
  // Run that text as a worker would.
  const posted: Record<string, unknown>[] = [];
  const self: Record<string, unknown> = { postMessage: (m: Record<string, unknown>) => posted.push(plain(m)) };
  vm.runInNewContext(text, { self });
  const canvas = { getContext: () => ({ setTransform() {}, clearRect() {}, fillRect() {}, imageSmoothingEnabled: true }) };
  (self.onmessage as (e: unknown) => void)({ data: { t: 'canvas', canvas, w: 10, h: 10, dpr: 1 } });
  (self.onmessage as (e: unknown) => void)({ data: { t: 'tick', time: 3, dt: 0.01, n: 1 } });
  assert.deepEqual(posted, [{ t: 'at', x: 3, y: 2, r: 20 }, { t: 'store.set', key: 'seen', value: 9 }, { t: 'tock', n: 1 }]);
});

test('overlay frame: one tick in flight at most, and a worker that never answers is stopped after 3 s', () => {
  const b = fakeBrowser();
  b.run(overlayScript('bakery.frame(() => {});'));
  b.fromShell(INIT());
  const w = b.log.workers[0]!;
  const ticks = () => w.posted.filter(([m]) => m.t === 'tick');
  b.log.raf.shift()!(16);
  assert.equal(ticks().length, 1);
  b.log.raf.shift()!(32); // still unanswered: no second tick
  assert.equal(ticks().length, 1);
  w.onmessage!({ data: { t: 'tock', n: 1 } });
  b.log.raf.shift()!(48);
  assert.equal(ticks().length, 2);
  b.state.clock += 2900;
  b.tickWatchdog();
  assert.equal(w.terminated, false);
  b.state.clock += 200;
  b.tickWatchdog();
  assert.equal(w.terminated, true);
  assert.equal(sentTypes(b).at(-1), 'dead');
  assert.equal(sentTypes(b).filter((t) => t === 'dead').length, 1);
});

test('overlay frame: under reduced motion a worker that never answers is stopped too', () => {
  const b = fakeBrowser();
  b.run(overlayScript('bakery.frame(() => {});'));
  b.fromShell(INIT({ reduced: true }));
  const w = b.log.workers[0]!;
  w.onmessage!({ data: { t: 'tock', n: 1 } });
  b.state.clock += 5000;
  b.tickWatchdog();
  assert.equal(w.terminated, false);
  b.fromShell({ t: 'size', w: 10, h: 10 }); // draws once more, and this tick is never answered
  b.state.clock += 3100;
  b.tickWatchdog();
  assert.equal(w.terminated, true);
  assert.equal(sentTypes(b).at(-1), 'dead');
});

test('overlay frame: relays only the three known shapes, at most 100 a second', () => {
  const b = fakeBrowser();
  b.run(overlayScript('bakery.frame(() => {});'));
  b.fromShell(INIT());
  const w = b.log.workers[0]!;
  const say = (data: unknown) => w.onmessage!({ data });
  say({ t: 'at', x: 1, y: 2, r: 20 });
  say({ t: 'at', x: '1', y: 2, r: 20 });
  say({ t: 'blip', f: 440, ms: 50, extra: 'x' });
  say({ t: 'store.set', key: 'k', value: 'v' });
  say({ t: 'store.set', key: 'k', value: 'x'.repeat(5000) });
  const cyc: Record<string, unknown> = {};
  cyc.self = cyc;
  say({ t: 'store.set', key: 'k', value: cyc }); // JSON cannot hold these two: dropped, not thrown
  say({ t: 'store.set', key: 'k', value: 1n });
  say({ t: 'dead' });
  say({ t: 'navigate', url: 'https://example.com' });
  say(null);
  assert.deepEqual(b.log.out.slice(1).map(([m]) => m), [
    { t: 'at', x: 1, y: 2, r: 20 }, { t: 'blip', f: 440, ms: 50 }, { t: 'store.set', key: 'k', value: 'v' },
  ]);
  for (let i = 0; i < 200; i++) say({ t: 'at', x: 1, y: 2, r: 20 });
  assert.equal(b.log.out.length, 1 + 3 + 97);
  b.tickWatchdog(); // the budget refills each second
  say({ t: 'at', x: 1, y: 2, r: 20 });
  assert.equal(b.log.out.length, 1 + 3 + 97 + 1);
});

test('overlay frame: passes feed, store and geo to the worker, and under reduced motion draws once and after each change', () => {
  const b = fakeBrowser();
  b.run(overlayScript('bakery.frame(() => {});'));
  b.fromShell(INIT({ reduced: true }));
  const w = b.log.workers[0]!;
  assert.equal(b.log.raf.length, 0);
  const types = () => w.posted.map(([m]) => m.t);
  assert.deepEqual(types(), ['canvas', 'tick']);
  b.fromShell({ t: 'feed', event: { type: 'snapshot', threads: 1, working: 1, needs: 0 } });
  b.fromShell({ t: 'store', key: 'a', value: 1 });
  assert.deepEqual(types(), ['canvas', 'tick', 'feed', 'store']);
  b.fromShell({ t: 'geo', geo: { w: 1, h: 1, wins: [], guard: [], shelfY: 1 } });
  assert.deepEqual(types().slice(4), ['geo', 'tick']);
  b.fromShell({ t: 'size', w: 10, h: 10 });
  assert.deepEqual(types().slice(6), ['size', 'tick']);
  b.fromShell({ t: 'bogus' });
  assert.equal(w.posted.length, 8);
});

test('overlay frame: a worker that cannot be made runs a built-in in the frame and stops a user mod', () => {
  const built = fakeBrowser();
  built.state.throwWorker = true;
  built.run(overlayScript('bakery.frame(() => {});', true));
  built.fromShell(INIT());
  assert.equal(built.log.head.length, 1);
  assert.ok(built.log.head[0]!.textContent.includes('bakery.frame(() => {});'));
  assert.ok(built.log.warns.length >= 1);
  assert.equal(sentTypes(built).includes('dead'), false);

  const user = fakeBrowser();
  user.state.throwWorker = true;
  user.run(overlayScript('bakery.frame(() => {});', false));
  user.fromShell(INIT());
  assert.equal(user.log.head.length, 0);
  assert.deepEqual(sentTypes(user), ['ready', 'dead']);
  assert.ok(user.log.warns.length >= 1);
});

test('overlay frame: a worker error stops a user mod, and a built-in that never ran moves into the frame', () => {
  const user = fakeBrowser();
  user.run(overlayScript('throw 1', false));
  user.fromShell(INIT());
  user.log.workers[0]!.onerror!({ message: 'boom', preventDefault() {} });
  assert.equal(user.log.workers[0]!.terminated, true);
  assert.equal(sentTypes(user).at(-1), 'dead');

  const built = fakeBrowser();
  built.run(overlayScript('bakery.frame(() => {});', true));
  built.fromShell(INIT());
  built.log.workers[0]!.onerror!({ message: 'boom', preventDefault() {} });
  assert.equal(built.log.head.length, 1);
  assert.equal(sentTypes(built).includes('dead'), false);

  const late = fakeBrowser();
  late.run(overlayScript('bakery.frame(() => {});', true));
  late.fromShell(INIT());
  late.log.workers[0]!.onmessage!({ data: { t: 'tock', n: 0 } });
  late.log.workers[0]!.onerror!({ message: 'boom', preventDefault() {} });
  assert.equal(late.log.head.length, 0);
  assert.equal(sentTypes(late).at(-1), 'dead');
});

test('widget frame: waits for init with a port, then runs the source with bakery in scope and talks only on that port', () => {
  const b = fakeBrowser();
  b.run(scriptOf(buildWidgetDoc({ source: 'window.ran = bakery.seed;', origin: ORIGIN })));
  assert.deepEqual(b.log.out, [[{ t: 'ready' }, ORIGIN]]);
  assert.equal(b.log.head.length, 0);
  const port = { sent: [] as unknown[], onmessage: null as ((e: { data: unknown }) => void) | null, postMessage(m: unknown) { this.sent.push(plain(m)); } };
  b.fromElsewhere(INIT(), [port]);
  b.fromShell(INIT()); // no port
  assert.equal(b.log.head.length, 0);
  b.fromShell(INIT(), [port]);
  b.fromShell(INIT({ seed: 1 }), [port]);
  assert.equal(b.log.head.length, 1);
  assert.equal(b.log.head[0]!.textContent, 'window.ran = bakery.seed;');
  const bakery = (b.ctx as unknown as { bakery: { seed: number; store: { get(k: string): unknown; set(k: string, v: unknown): void } } }).bakery;
  assert.equal(bakery.seed, 9);
  assert.equal(bakery.store.get('speed'), 2);
  bakery.store.set('speed', 3);
  assert.deepEqual(port.sent, [{ t: 'store.set', key: 'speed', value: 3 }]);
  port.onmessage!({ data: { t: 'store', key: 'speed', value: 4 } });
  assert.equal(bakery.store.get('speed'), 4);
  b.fromShell({ t: 'store', key: 'speed', value: 5 }); // the window is no longer heard
  assert.equal(bakery.store.get('speed'), 4);
  assert.equal(b.log.out.length, 1);
});

test('widget host: init carries a port, and after it the widget is told and heard only on that port', async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  let fromWindow: (e: { source: unknown; data: unknown }) => void = () => {};
  const toWindow: { m: Record<string, unknown>; ports?: MessagePort[] }[] = [];
  const win = { postMessage: (m: Record<string, unknown>, _o: string, ports?: MessagePort[]) => toWindow.push({ m, ports }) };
  const frame = { isConnected: true, contentWindow: win, clientWidth: 1, clientHeight: 1, setAttribute() {}, addEventListener() {}, remove() {} };
  Object.assign(g, {
    addEventListener: (_t: string, fn: typeof fromWindow) => { fromWindow = fn; },
    document: { createElement: () => frame }, location: { origin: ORIGIN }, matchMedia: () => ({ matches: false }),
  });
  const settle = () => new Promise((r) => setTimeout(r, 20));
  const at: number[] = [];
  const host = createModHost({} as HTMLElement, {
    onAt: (_id, x) => at.push(x), onStoreSet() {}, onBlip() {}, onDead() {}, source: () => 'x', seed: () => 1, stored: () => ({}),
  });
  try {
    host.sync([{ id: 'u-1', title: 'w', icon: 'mods', builtin: true, hasOverlay: false, hasWidget: true, on: true, grants: ALL, stopped: false }]);
    await settle();
    assert.equal(host.widgetFrame('u-1'), frame);
    fromWindow({ source: win, data: { t: 'ready' } });
    assert.equal(toWindow.length, 1);
    assert.equal(toWindow[0]!.m.t, 'init');
    const port = toWindow[0]!.ports![0]!;
    const heard: unknown[] = [];
    port.onmessage = (e) => heard.push(e.data);
    host.feed({ type: 'activity', thread: 't' });
    fromWindow({ source: win, data: { t: 'at', x: 1, y: 2, r: 20 } }); // the window is no longer heard
    port.postMessage({ t: 'at', x: 3, y: 2, r: 20 });
    await settle();
    assert.equal(toWindow.length, 1);
    assert.deepEqual(heard, [{ t: 'feed', event: { type: 'activity', thread: 't' } }]);
    assert.deepEqual(at, [3]);
  } finally {
    host.sync([]); // closes the port
    for (const k of ['addEventListener', 'document', 'location', 'matchMedia']) delete g[k];
  }
});

test('a mod that was added gets no frame before the browser showed it can shut it in, nor when it cannot; one of the desk\'s own does', async () => {
  const g = globalThis as Record<string, any>, ears = new Set<(e: unknown) => void>(), made: any[] = [], dead: string[] = [], told: string[] = [];
  const el = () => { const a: Record<string, string> = {}, f = { a, style: {}, isConnected: true, contentWindow: {}, clientWidth: 1, clientHeight: 1, setAttribute: (k: string, v: string) => { a[k] = v; }, addEventListener() {}, remove() {} }; made.push(f); return f; };
  Object.assign(g, { addEventListener: (_t: string, fn: any) => ears.add(fn), removeEventListener: (_t: string, fn: any) => ears.delete(fn), document: { createElement: el, body: { append() {} } }, location: { origin: ORIGIN }, matchMedia: () => ({ matches: false }) });
  const settle = () => new Promise((r) => setTimeout(r, 20)), laid: any[] = [], probe = async (holds: boolean, sure: boolean) => { const f = made.find((x) => x.src === '/sealed-probe.html' && !x.done); assert.ok(f, 'the browser is asked'); f.done = true; for (const fn of [...ears]) fn({ source: f.contentWindow, data: { t: 'probe', sure, walled: holds } }); await settle(); };
  const mod = (id: string, builtin: boolean, on = true) => ({ id, title: id, icon: 'mods', builtin, hasOverlay: true, hasWidget: true, on, grants: ALL, stopped: false });
  const host = createModHost({ append: (f: unknown) => laid.push(f) } as unknown as HTMLElement, { onAt() {}, onStoreSet() {}, onBlip() {}, onDead: (id) => dead.push(id), source: () => 'x', seed: () => 1, stored: () => ({}), onWidget: (id) => told.push(id) });
  try {
    host.sync([mod('own', true), mod('u-1', false)]); await settle();
    assert.equal(laid.length, 1); assert.deepEqual(told, ['own']); assert.ok(host.widgetFrame('own')); assert.equal(host.widgetFrame('u-1'), null, 'not known yet');
    assert.deepEqual([laid[0].a.src, laid[0].a.sandbox], ['/sealed.html', 'allow-scripts']); assert.match(laid[0].a.name, /^<!doctype html>/);
    await probe(false, false); assert.equal(laid.length, 1); assert.equal(host.widgetFrame('u-1'), null); assert.deepEqual(dead, [], 'it is not marked as broken: another browser can run it');
    host.sync([mod('own', true), mod('u-1', false, false)]); host.sync([mod('own', true), mod('u-1', false)]); await settle(); await probe(true, true);
    assert.equal(laid.length, 2); assert.deepEqual(told, ['own', 'u-1']); assert.ok(host.widgetFrame('u-1'));
  } finally { host.sync([]); for (const k of ['addEventListener', 'removeEventListener', 'document', 'location', 'matchMedia']) delete g[k]; }
});
