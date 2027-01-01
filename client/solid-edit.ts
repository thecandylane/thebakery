// The model one builds on: what is drawn is solid-view.ts, what is chosen and pulled lies over it as an SVG, and bodies are made in a worker (windows/solids-work.ts), so nothing here waits for them. What a part is, is solid-core.ts; the bars, the list and the numbers around it are the page's (windows/solids.ts).
// Everything the owner does is one step: it changes the parts, can be undone, and goes out as the change it was (docs-sync.ts).
import { about, around, between, boxOf, clean, COLOR, eye, full, joined, lastOf, matOf, midOf, mirrored, mm, Models, MOST, NAMES, newId, NONE, num, order, others, put, scaled, shifted, sizeOf, solidsOf, spun, thin, patched, treeOf, VIEWS } from './solid-core.ts';
import type { Box, Kind, M3, Part, Patch, Solid, Thin, Tree, V3 } from './solid-core.ts';
import { resting } from './list-core.ts';
import { keyOf } from './solid-build.ts';
import type { Piece, Sum } from './solid-build.ts';
import { solidView } from './solid-view.ts';
import type { Item, Look } from './solid-view.ts';
import type { Brought } from './solid-wire.ts';
import type { Answer, Ask } from './windows/solids-work.ts';

export type Mark = 'new' | 'other' | 'gone';
export type Adds = Exclude<Kind, 'mesh' | 'group'>;
type Sets = [string, Patch | null][];
interface Step { undo: Sets; redo: Sets; tag?: string }
export interface Hooks { changed(c: Models): void; moved(): void; said(text: string): void; menu(at: { x: number; y: number }): void; bring(f: File): Promise<Brought> }   // moved: what is chosen, the view or the bodies are other
const NS = 'http://www.w3.org/2000/svg', TYPE = 'application/x-bakery-model', BLUE = '#1967d2', LONG = 1500, HUE: Record<Mark, string> = { new: '#34a853', other: '#fbbc04', gone: '#d93025' }, AXES = [0, 1, 2] as const, UNIT: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const svg = (k: string, a: Record<string, string | number> = {}, text = ''): SVGElement => { const e = document.createElementNS(NS, k); for (const [n, v] of Object.entries(a)) e.setAttribute(n, String(v)); if (text) e.textContent = text; return e; };
const plus = (a: V3, b: V3, f = 1): V3 => [a[0] + b[0] * f, a[1] + b[1] * f, a[2] + b[2] * f];

export function solidEditor(host: HTMLElement, o: Hooks) {
  let parts = new Map<string, Solid>(), seen: Map<string, Solid> | null = null, marks: Record<string, Mark> = {}, sel = new Set<string>(), locked = false, step = 1, space = false, tree: Tree | null = null, outline: V3[] | null = null, last: { x: number; y: number } | null = null; const done: Step[] = [], undone: Step[] = [];
  const view = solidView(host), over = svg('svg', { class: 'sd', 'aria-hidden': 'true' }); host.append(over); host.tabIndex = 0;
  const every = () => seen ?? parts, T = (): Tree => (tree ??= treeOf([...every().values()].sort(order))), fixed = () => locked || !!seen;

  // ---- the bodies. One question at a time; what changed meanwhile is asked once, after it.
  let worker: Worker | null = null, n = 0, busy = 0, since = 0, again = false, pieces = new Map<string, Piece>(), bad: string[] = [], hullOf: Record<string, Float32Array> = {}, sum: Sum | null | undefined, sumAt: ReturnType<typeof setTimeout> | undefined, slow: ReturnType<typeof setTimeout> | undefined; const asks = new Map<number, { yes(s: Sum | null): void; no(e: Error): void }>(), hulls = (s: Solid) => hullOf[keyOf(s)];
  function start(): Worker {
    if (worker) return worker; const w = worker = new Worker(new URL('./windows/solids-work.ts', import.meta.url), { type: 'module' }); w.postMessage({ n: 0, has: view.has() } satisfies Ask);
    w.onerror = () => { if (worker === w) end('3D did not load'); };
    w.onmessage = ({ data }: MessageEvent<Answer>) => {
      const mine = asks.get(data.n); if (mine) { asks.delete(data.n); if (data.error !== undefined) mine.no(new Error(data.error)); else mine.yes(data.sum ?? null); return; } if (data.n !== busy) return; busy = 0; clearTimeout(slow);
      if (data.error !== undefined) o.said(data.error); else if (data.built) { const b = data.built; hullOf = { ...hullOf, ...b.hulls }; view.add(b.fresh); pieces = new Map(b.pieces.map((p) => [p.id, p])); bad = b.bad; const held = view.has(); if (held.length > 300) w.postMessage({ n: 0, has: view.keep(new Set(b.pieces.map((p) => p.key))) } satisfies Ask); }
      if (again) { again = false; build(); } else { clearTimeout(sumAt); sumAt = setTimeout(() => { void total().then((s) => { sum = s; o.moved(); }, () => { /* said where it is asked for */ }); }, 400); } redraw(); o.moved();
    }; return w;
  }
  function build(): void { if (busy) { again = true; return; } busy = ++n; since = Date.now(); clearTimeout(slow); slow = setTimeout(() => { o.moved(); }, LONG); start().postMessage({ n: busy, do: 'build', parts: [...every().values()] } satisfies Ask); }
  const total = (): Promise<Sum | null> => new Promise((yes, no) => { const w = start(), at = ++n; asks.set(at, { yes, no }); w.postMessage({ n: at, do: 'sum', parts: [...every().values()] } satisfies Ask); });
  // Ended in the middle: what is drawn stays, and the next change starts it again.
  function end(why: string): void { worker?.terminate(); worker = null; busy = 0; again = false; clearTimeout(slow); clearTimeout(sumAt); for (const x of asks.values()) x.no(new Error(why)); asks.clear(); o.said(why); o.moved(); }

  // ---- what is on the screen
  let soon = 0; const redraw = () => { soon ||= requestAnimationFrame(() => { soon = 0; draw(); }); };
  function draw(): void {
    const t = T(), chosen = new Set(leaves()), items: Item[] = [], root = (id: string) => { let q = id; for (let g = t.up(q); g; g = t.up(g)) q = g; return q; }, near = new Set([...sel].map(root));
    for (const s of every().values()) { const p = pieces.get(s.id); if (s.k === 'group' || !p || !t.seen(s)) continue; let hole = false; for (let q: Solid | undefined = s; q; q = t.find(t.up(q.id))) hole ||= q.hole; const m = marks[s.id]; if (hole && !m && t.up(s.id) && !near.has(root(s.id))) continue;   // what is cut out is seen only while its group is worked on
      items.push({ id: s.id, key: p.key, at: [s.x, s.y, s.z], turn: s.turn, color: m ? HUE[m] : s.color, ...(hole ? { ghost: true } : {}), ...(m === 'gone' ? { faint: true } : {}), ...(chosen.has(s.id) ? { edge: BLUE } : m ? { edge: HUE[m] } : {}) }); }
    view.show(items);
  }
  const line = (l: V3[], more: Record<string, string | number> = {}) => svg('path', { d: `M${l.map((p) => view.toScreen(p).slice(0, 2).map((v) => v.toFixed(1)).join(' ')).join('L')}`, fill: 'none', stroke: BLUE, 'stroke-width': 1.5, ...more }), word = (x: number, y: number, t: string, more: Record<string, string | number> = {}) => svg('text', { x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': 'middle', 'dominant-baseline': 'central', ...more }, t);
  interface Frame { one: Solid | null; c: V3; m: M3; half: V3; world: Box }
  // What is pulled: a part in its own directions, several and a group as the box around them.
  function frame(): Frame | null { const l = leaves().map((id) => every().get(id)!).filter(Boolean), world = joined(boxes().map((q) => q.box)); if (!l.length || !world) return null; if (l.length === 1) { const s = l[0]!, b = boxOf({ ...s, x: 0, y: 0, z: 0, turn: [0, 0, 0] }, hulls); return { one: s, c: [s.x, s.y, s.z], m: matOf(s.turn), half: b.max.map((v, i) => (v - b.min[i]!) / 2) as V3, world }; } return { one: null, c: midOf(world), m: NONE, half: world.max.map((v, i) => (v - world.min[i]!) / 2) as V3, world }; }
  const spinAxis = (l = view.look()): 0 | 1 | 2 => (l.flat && l.pitch === 0 ? (Math.abs(l.yaw % 180) === 90 ? 0 : 1) : 2);
  function drawOver(): void {
    const out: SVGElement[] = [], f = frame(), { w, h } = view.size; over.setAttribute('viewBox', `0 0 ${w} ${h}`);
    if (f && !outline) {
      const at = (x: number, y: number, z: number): V3 => plus(f.c, put(f.m, [x * f.half[0], y * f.half[1], z * f.half[2]])), on = (p: V3) => view.toScreen(p), S = [-1, 1]; for (const a of AXES) for (const u of S) for (const v of S) { const e = [-1, 1].map((q) => at(...(a === 0 ? [q, u, v] : a === 1 ? [u, q, v] : [u, v, q]) as V3)); out.push(line(e, { 'stroke-dasharray': '3 3', 'stroke-opacity': 0.7 })); }
      // The measures stand at the edge that lies lowest on the screen.
      const size = f.one ? f.half.map((v) => v * 2) as V3 : sizeOf(f.world), mid = on(f.c); for (const a of AXES) { const A = put(f.m, UNIT[a]!), p = on(f.c), q = on(plus(f.c, A)), len = Math.hypot(q[0] - p[0], q[1] - p[1]) * f.half[a] * 2; if (len < 14) continue; let best = [0, -Infinity]; for (const u of S) for (const v of S) { const e = on(at(...(a === 0 ? [0, u, v] : a === 1 ? [u, 0, v] : [u, v, 0]) as V3)), score = a === 2 ? e[0] : e[1] + Math.abs(e[0] - mid[0]) * 0.2; if (score > best[1]!) best = [e[0], score, e[1]]; } out.push(word(best[0]! + (a === 2 ? 20 : 0), best[2]! + (a === 2 ? 0 : 15), mm(size[a]), { class: 'mm', 'data-mm': a })); }
      if (!fixed() && !drag?.quiet) {
        const dot = (x: number, y: number, k: string, round = false) => svg(round ? 'circle' : 'rect', round ? { cx: x, cy: y, r: 6, 'data-h': k } : { x: x - 4.5, y: y - 4.5, width: 9, height: 9, 'data-h': k });
        for (const a of AXES) { const A = put(f.m, UNIT[a]!), p = on(f.c), q = on(plus(f.c, A)); if (Math.hypot(q[0] - p[0], q[1] - p[1]) < view.look().zoom * 0.25) continue; for (const g of S) { const e = on(at(...UNIT[a]!.map((v) => v * g) as V3)); out.push(dot(e[0], e[1], `s${a}${g < 0 ? '-' : '+'}`)); } }
        const l = [...Array(8).keys()].map((i) => on(at(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1))), right = Math.max(...l.map((p) => p[0])), low = Math.max(...l.map((p) => p[1])), top = Math.min(...l.map((p) => p[1])); out.push(dot(Math.min(w - 12, right + 18), Math.min(h - 12, low + 6), 't', true)); if (view.look().pitch < 80) { const x = mid[0], y = Math.max(16, top - 24); out.push(svg('path', { d: `M${x} ${y - 10}l7 9h-4v10h-6v-10h-4z`, 'data-h': 'up' })); }
      }
    }
    if (outline) { const l = outline, tip = last && snapped(last), all = tip ? [...l, tip] : l; if (all.length > 1) out.push(line(all, { 'stroke-width': 2 })); for (const [i, p] of l.entries()) { const [x, y] = view.toScreen(p); out.push(svg('rect', { x: x - 4.5, y: y - 4.5, width: 9, height: 9, ...(i ? {} : { class: 'first' }) })); } if (l.length && tip) { const a = l.at(-1)!, p = view.toScreen(a), q = view.toScreen(tip); if (Math.hypot(tip[0] - a[0], tip[1] - a[1]) > 0) out.push(word((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 12, mm(Math.hypot(tip[0] - a[0], tip[1] - a[1])), { class: 'mm' })); } }
    if (drag?.says && last) out.push(word(last.x + 16, last.y - 18, drag.says(), { class: 'mm', 'text-anchor': 'start' })); over.replaceChildren(...out);
  }
  view.after(drawOver);

  // ---- a step: before is what the touched parts were, and from there the change is read
  type Before = Map<string, Solid | undefined>;
  const stage = (sets: Sets, before?: Before) => { for (const [id, p] of sets) { const s = parts.get(id); if (before && !before.has(id)) before.set(id, s); if (p === null) { parts.delete(id); sel.delete(id); } else if ('k' in p) parts.set(id, full(p as Thin)); else if (s) parts.set(id, patched(s, p)); } if (!seen) { tree = null; build(); } redraw(); };
  const setsOf = (a: Before, to: (id: string) => Solid | undefined): Sets => [...a].flatMap(([id, was]): Sets => { const is = to(id); if (!is) return was ? [[id, null]] : []; if (!was || was.k !== is.k) return [[id, thin(is)]]; const d = between(was, is); return d ? [[id, d]] : []; });
  function commit(before: Before, tag?: string): void {
    const redo = setsOf(before, (id) => parts.get(id)); if (!redo.length) return; const now: Before = new Map([...before.keys()].map((id) => [id, parts.get(id)])), undo = setsOf(now, (id) => before.get(id));
    const was = done.at(-1); if (tag && was?.tag === tag && !undone.length) { was.redo = redo.map(([id, p]) => { const w = was.redo.find(([q]) => q === id)?.[1]; return [id, w && p && !('k' in p) ? { ...w, ...p } : p]; }); } else done.push({ undo, redo, ...(tag ? { tag } : {}) }); if (done.length > 300) done.shift(); undone.length = 0; o.changed(new Models([{ set: redo }])); o.moved();
  }
  const edit = (sets: Sets, tag?: string): boolean => { if (fixed() || !sets.length) return false; const more = sets.filter(([id, p]) => p && !parts.has(id)).length; if (more && parts.size + more > MOST) { o.said(`A model holds ${MOST.toLocaleString('en-US')} parts`); return false; } const before: Before = new Map(); stage(sets, before); commit(before, tag); return true; };
  // Back and forth: only what is still there is put back as it was; what others did to other parts stays.
  const go = (from: Step[], to: Step[], way: 'undo' | 'redo') => { drop(); const s = from.pop(); if (!s || fixed()) { if (s) from.push(s); return; } stage(s[way]); to.push(s); const put_ = s[way].filter(([id, p]) => p && parts.has(id)).map(([id]) => id); choose(units(put_)); o.changed(new Models([{ set: s[way] }])); };

  // ---- choosing: a part or a group. What is in a chosen group is chosen with it.
  function units(l: Iterable<string> = sel): string[] { const t = T(), all = new Set(l); return [...all].filter((id) => { if (!every().has(id)) return false; for (let g = t.up(id); g; g = t.up(g)) if (all.has(g)) return false; return true; }); }
  function leaves(l: Iterable<string> = sel): string[] { const t = T(); return [...new Set(units(l).flatMap((id) => t.leaves(id).map((s) => s.id)))]; }
  const choose = (l: Iterable<string>) => { sel = new Set(l); redraw(); o.moved(); }, topOf = (id: string): string => { const t = T(); let q = id; for (let g = t.up(id); g && !sel.has(q); g = t.up(g)) q = g; return q; };   // inside a group whose part is chosen one goes on choosing parts
  const inside = (id: string): string => { const t = T(), up = t.up(id); return up && t.kids(up).some((s) => sel.has(s.id)) ? id : topOf(id); };
  const boxes = (l = units()): { id: string; box: Box }[] => l.flatMap((id) => { const b = around(T().body(id), hulls); return b ? [{ id, box: b }] : []; });
  const each = (l: readonly string[], f: (s: Solid) => Patch): Sets => l.flatMap((id): Sets => { const s = parts.get(id); return s && s.k !== 'group' ? [[id, f(s)]] : []; }), moveBy = (id: string, by: V3): Sets => each(T().leaves(id).map((s) => s.id), (s) => shifted(s, by));

  // ---- the pointer
  interface Drag { move(x: number, y: number, e: PointerEvent): void; up?(): void; quiet?: boolean; before?: Before; says?(): string }
  let drag: Drag | null = null; const snap = (v: number) => Math.round(v / step) * step, there = (e: { clientX: number; clientY: number }) => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onPlane = (x: number, y: number, p: V3, a: 0 | 1 | 2): V3 | null => { const { from, way } = view.ray(x, y); if (Math.abs(way[a]) < 1e-3) return null; const t = (p[a] - from[a]) / way[a]; return t > 0 && t < 1e6 ? plus(from, way, t) : null; };
  const snapped = ({ x, y }: { x: number; y: number }): V3 | null => { const p = onPlane(x, y, [0, 0, 0], 2); return p && [snap(p[0]), snap(p[1]), 0]; };
  function turnView(x: number, y: number): Drag { const was = view.look(); return { quiet: true, move(a, b) { if (Math.hypot(a - x, b - y) < 3 && view.look().flat) return; view.see({ yaw: ((was.yaw - (a - x) * 0.4) % 360 + 360) % 360, pitch: was.pitch + (b - y) * 0.4, flat: false }); o.moved(); } }; }
  function slide(x: number, y: number): Drag { const was = view.look(), { r, u } = eye(was.yaw, was.pitch); host.classList.add('pans'); return { quiet: true, move(a, b) { view.see({ at: plus(plus(was.at, r, (x - a) / was.zoom), u, (b - y) / was.zoom) }); }, up() { host.classList.remove('pans'); } }; }
  // A part goes over the ground; seen from the front or the side it goes up and down too.
  function carry(x: number, y: number, at: V3): Drag {
    const before: Before = new Map(), f = frame()!, ids = leaves(), l = view.look(), low = Math.abs(l.pitch) < 12, a: 0 | 1 | 2 = low ? (Math.abs(Math.sin(l.yaw * Math.PI / 180)) > 0.7 ? 0 : 1) : 2, from = onPlane(x, y, at, a); let by: V3 = [0, 0, 0], went = false;
    return { before, get quiet() { return went; }, move(p, q, e) { if (!went && Math.hypot(p - x, q - y) < 3) return; const to = from && onPlane(p, q, at, a); if (!to) return; went = true; let d = to.map((v, i) => v - from[i]!) as V3; if (e.shiftKey) { const m = Math.max(...d.map(Math.abs)); d = d.map((v) => (Math.abs(v) === m ? v : 0)) as V3; } by = d.map((v, i) => (i === a || !v ? 0 : snap(f.world.min[i]! + v) - f.world.min[i]!)) as V3; stage(each(ids, (s) => shifted(before.get(s.id) ?? s, by)), before); }, up() { commit(before); }, says: () => AXES.filter((i) => i !== a).map((i) => mm(by[i])).join(', ') };
  }
  const along = (p: V3, A: V3) => { const a = view.toScreen(p), b = view.toScreen(plus(p, A)), dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1; return (x: number, y: number) => (x * dx + y * dy) / l; };
  function lift(x: number, y: number): Drag { const before: Before = new Map(), f = frame()!, ids = leaves(), far = along(f.c, [0, 0, 1]); let to = f.world.min[2]; return { before, quiet: true, move(a, b) { to = snap(f.world.min[2] + far(a - x, b - y)); stage(each(ids, (s) => shifted(before.get(s.id) ?? s, [0, 0, to - f.world.min[2]])), before); }, up() { commit(before); }, says: () => mm(to) }; }
  function pull(k: string, x: number, y: number): Drag {
    const before: Before = new Map(), f = frame()!, ids = leaves(), a = Number(k[1]) as 0 | 1 | 2, way = k[2] === '-' ? -1 : 1, A = put(f.m, UNIT[a]!).map((v) => v * way) as V3, far = along(f.c, A), was = f.half[a] * 2; let is = was;
    return { before, quiet: true, move(p, q, e) {
      is = Math.max(Math.min(step, was), snap(was + far(p - x, q - y))); if (!(is > 0)) return; const g = is / was, hold = plus(f.c, A, -f.half[a]); if (!f.one || e.shiftKey) { stage(each(ids, (s) => scaled(before.get(s.id) ?? s, g, hold)), before); return; }   // the other end stays where it is
      const s = f.one, c = plus(hold, A, is / 2); stage([[s.id, { [(['w', 'd', 'h'] as const)[a]]: num(is, 1, 0.01), x: num(c[0]), y: num(c[1]), z: num(c[2]) }]], before);
    }, up() { commit(before); }, says: () => `${mm(is)} mm` };
  }
  function spin(x: number, y: number): Drag {
    const before: Before = new Map(), f = frame()!, ids = leaves(), a = spinAxis(), at = (p: number, q: number): number | null => { const t = onPlane(p, q, f.c, a); if (!t) return null; const d = plus(t, f.c, -1); return Math.atan2(a === 0 ? d[2] : a === 1 ? d[0] : d[1], a === 0 ? d[1] : a === 1 ? d[2] : d[0]) * 180 / Math.PI; }, from = at(x, y); let by = 0;
    return { before, quiet: true, move(p, q, e) { const now = at(p, q); if (now === null || from === null) return; const fine = e.altKey ? 1 : 15; by = Math.round((now - from) / fine) * fine; by = ((by + 540) % 360) - 180; const m = about(a, by); stage(each(ids, (s) => spun(before.get(s.id) ?? s, m, f.c)), before); }, up() { commit(before); }, says: () => `${mm(by)}\u00b0` };
  }
  host.addEventListener('pointerdown', (e) => {
    if (drag || e.button === 2) return; const { x, y } = last = there(e); if (document.activeElement !== host) host.focus({ preventScroll: true }); e.preventDefault(); const h = (e.target as Element).getAttribute?.('data-h') ?? '';
    if (e.button === 1 || space) drag = slide(x, y); else if (outline && !fixed()) { point(x, y); return; } else if (h && !fixed()) drag = h === 't' ? spin(x, y) : h === 'up' ? lift(x, y) : pull(h, x, y); else {
      const hit = view.pick(x, y), id = hit && inside(hit.id); if (!hit || !id) { if (!e.shiftKey && !e.metaKey && sel.size) { const t = turnView(x, y); let went = false; drag = { quiet: true, move(a, b, m) { went ||= Math.hypot(a - x, b - y) > 3; t.move(a, b, m); }, up() { if (!went) choose([]); } }; } else drag = turnView(x, y); }
      else if (e.shiftKey || e.metaKey) choose(sel.has(id) ? [...sel].filter((q) => q !== id) : [...sel, id]); else { if (!sel.has(id) && !leaves().includes(hit.id)) choose([id]); drag = fixed() ? turnView(x, y) : carry(x, y, hit.at); }
    }
    if (drag) { try { host.setPointerCapture(e.pointerId); } catch { /* a pointer that is gone */ } view.redraw(); }
  });
  host.addEventListener('pointermove', (e) => { last = there(e); if (drag) drag.move(last.x, last.y, e); if (drag || outline) view.redraw(); });
  host.addEventListener('pointerleave', () => { if (!drag) { last = null; if (outline) view.redraw(); } });
  host.addEventListener('pointerup', (e) => { const d = drag; if (!d) return; const p = there(e); d.move(p.x, p.y, e); drag = null; d.up?.(); view.redraw(); o.moved(); });
  // Taken away in the middle (another window came, Escape): all is as it was before.
  function drop(): void { const d = drag; if (!d) return; drag = null; host.classList.remove('pans'); if (d.before) stage([...d.before].map(([id, s]) => [id, s ? thin(s) : null])); view.redraw(); } host.addEventListener('pointercancel', drop);
  host.addEventListener('dblclick', (e) => { if (outline) { finish(); return; } const { x, y } = there(e), hit = view.pick(x, y); if (hit) choose([hit.id]); });
  host.addEventListener('contextmenu', (e) => { e.preventDefault(); if (outline) return; const { x, y } = there(e), hit = seen ? null : view.pick(x, y); if (hit && !leaves().includes(hit.id)) choose([topOf(hit.id)]); else if (!hit) choose([]); o.menu({ x: e.clientX, y: e.clientY }); });
  const zoomBy = (k: number, at?: { x: number; y: number }) => { const l = view.look(), { w, h } = view.size, z = Math.max(0.002, Math.min(400, l.zoom * k)), d = 1 / l.zoom - 1 / z, { r, u } = eye(l.yaw, l.pitch); view.see({ zoom: z, ...(at ? { at: plus(plus(l.at, r, (at.x - w / 2) * d), u, (h / 2 - at.y) * d) } : {}) }); o.moved(); };
  host.addEventListener('wheel', (e) => { e.preventDefault(); const by = e.deltaMode === 1 ? 20 : 1; if (e.shiftKey) { const l = view.look(), { r, u } = eye(l.yaw, l.pitch); view.see({ at: plus(plus(l.at, r, e.deltaX * by / l.zoom), u, -e.deltaY * by / l.zoom) }); return; } zoomBy(Math.exp(-e.deltaY * by * (e.ctrlKey ? 0.008 : 0.002)), there(e)); }, { passive: false });
  let pinch = 1; host.addEventListener('gesturestart', (e) => { e.preventDefault(); pinch = 1; }); host.addEventListener('gesturechange', (e) => { e.preventDefault(); const s = (e as unknown as { scale: number }).scale; zoomBy(s / pinch, there(e as unknown as MouseEvent)); pinch = s; });   // two fingers in Safari

  // ---- an outline, drawn on the ground as seen from above
  function point(x: number, y: number): void { const p = snapped({ x, y }); if (!p || !outline) return; const f = outline[0]; if (f && outline.length > 2) { const q = view.toScreen(f); if (Math.hypot(q[0] - x, q[1] - y) < 9) { finish(); return; } } const l = outline.at(-1); if (l && l[0] === p[0] && l[1] === p[1]) return; outline.push(p); view.redraw(); }
  function finish(): void { const l = outline; stopOutline(); if (!l || l.length < 3) return; const lo = AXES.map((i) => Math.min(...l.map((p) => p[i]))), hi = AXES.map((i) => Math.max(...l.map((p) => p[i]))), w = hi[0]! - lo[0]!, d = hi[1]! - lo[1]!; if (!w || !d) { o.said('This outline has no inside'); return; } insert([full({ id: newId(), k: 'outline', n: lastOf(parts.values()), name: named('outline'), w: num(w), d: num(d), h: 10, x: num((hi[0]! + lo[0]!) / 2), y: num((hi[1]! + lo[1]!) / 2), z: 5, pts: l.map((p) => [num((p[0] - lo[0]!) / w), num((p[1] - lo[1]!) / d)]) })]); }
  function stopOutline(): void { if (!outline) return; outline = null; host.classList.remove('draws'); view.redraw(); o.moved(); }

  // ---- what the bars and menus do
  const free = (name: string, all = new Set([...parts.values()].map((s) => s.name))): string => { if (!name || !all.has(name)) { all.add(name); return name; } const base = name.replace(/ \d+$/, ''); for (let i = 2; ; i++) if (!all.has(`${base} ${i}`)) { all.add(`${base} ${i}`); return `${base} ${i}`; } }, named = (k: Kind): string => free(NAMES[k]);
  const whole = () => around([...every().values()].filter((s) => s.k !== 'group' && T().seen(s)), hulls), sight = () => { const b = whole(); if (!b) return; for (const p of [b.min, b.max]) { const [x, y] = view.toScreen(p), { w, h } = view.size; if (x < 0 || y < 0 || x > w || y > h) { view.fit(b); return; } } };
  function insert(l: Solid[]): void { if (!edit(l.map((s) => [s.id, thin(s)]))) return; choose(l.filter((s) => !l.some((g) => g.id === s.in)).map((s) => s.id)); sight(); }
  // A new part stands to the right of what is there, as big as fits to it. How wide a word is comes later: a short one has room.
  const place = (s: Solid): Solid => { const b = whole(); return b ? { ...s, x: num(snap(b.max[0] + 5 + (s.w || s.d * 3) / 2 + step / 2)), y: num(snap((b.min[1] + b.max[1]) / 2)), z: num(s.h / 2) } : { ...s, z: num(s.h / 2) }; };
  function add(k: Adds): void {
    if (fixed()) return; if (k === 'outline') { choose([]); outline = []; host.classList.add('draws'); view.see({ ...VIEWS.above!, flat: true }); view.redraw(); o.moved(); return; } const b = whole(), most = b ? Math.max(...sizeOf(b)) : 60, a = most < 15 ? 5 : most < 150 ? 20 : most < 400 ? 50 : Math.round(most / 500) * 100 || 100, size: Record<string, [number, number, number]> = { box: [a, a, a], cylinder: [a, a, a], cone: [a, a, a], ball: [a, a, a], ring: [a, a, a / 5], wedge: [a, a, a / 2], text: [0, a / 2, a / 10] }, [w, d, h] = size[k]!;
    insert([place(full({ id: newId(), k, n: lastOf(parts.values()), name: named(k), w, d, h, ...(k === 'text' ? { text: 'Text', name: '' } : {}) }))]);
  }
  async function addFiles(files: readonly File[]): Promise<void> { if (fixed()) return; const left = new Set<string>(); for (const f of files) { try { const g = await o.bring(f); for (const x of g.left) left.add(x); insert([place(full({ id: newId(), k: 'mesh', n: lastOf(parts.values()), name: g.name, mesh: g.mesh, w: g.w, d: g.d, h: g.h, color: g.color }))]); } catch (e) { o.said((e as Error).message); return; } } if (left.size) o.said(`Left out: ${[...left].join(', ')}`); }
  function group(on: boolean): void {
    const l = units(), t = T(); if (on) { if (l.length < 2) return; const id = newId(), ups = new Set(l.map((q) => t.up(q))); if (edit([[id, thin(full({ id, k: 'group', n: lastOf(parts.values()), name: named('group'), in: ups.size === 1 ? [...ups][0]! : '' }))], ...l.map((q): [string, Patch] => [q, { in: id }])])) choose([id]); return; }
    const gs = l.filter((id) => parts.get(id)?.k === 'group'), kids = gs.flatMap((g) => t.kids(g).map((s) => s.id)); if (edit(gs.flatMap((g): Sets => [...t.kids(g).map((s): [string, Patch] => [s.id, { in: t.up(g) }]), [g, null]]))) choose([...l.filter((id) => !gs.includes(id)), ...kids]);
  }
  const under = (l: readonly string[]): string[] => { const t = T(); return l.flatMap((id) => [id, ...under(t.kids(id).map((s) => s.id))]); }, taken = (): Solid[] => under(units()).map((id) => parts.get(id)!).filter(Boolean);
  function putIn(l: Solid[], by: V3): void { if (!l.length || fixed()) return; const ids = new Map(l.map((s) => [s.id, newId()])); let at = lastOf(parts.values()); const has = new Set([...parts.values()].map((s) => s.name)); insert([...l].sort(order).map((s) => ({ ...s, id: ids.get(s.id)!, name: free(s.name, has), in: ids.get(s.in) ?? (T().find(s.in)?.k === 'group' ? s.in : ''), n: at++, ...(s.k === 'group' ? {} : shifted(s, by)) } as Solid))); }
  const beside = (): V3 => { const d = Math.max(step, view.step()); return [d, -d, 0]; };
  const field = () => { const a = document.activeElement; return !!a && a !== host && a !== document.body && ((a.matches('input, textarea, select') || (a as HTMLElement).isContentEditable) || !!a.closest('.k-menu')); };
  const copy = (e: ClipboardEvent, cut: boolean) => { if (field() || !sel.size || seen || !e.clipboardData) return; e.preventDefault(); e.clipboardData.setData(TYPE, JSON.stringify(taken().map(thin))); if (cut) remove(); }, remove = () => { edit(under(units()).map((id) => [id, null])); };
  document.addEventListener('copy', (e) => { copy(e, false); }); document.addEventListener('cut', (e) => { copy(e, true); });
  document.addEventListener('paste', (e) => { const d = e.clipboardData; if (field() || fixed() || !d || !host.offsetWidth) return; const mine = d.getData(TYPE); if (!mine) return; e.preventDefault(); try { const l = solidsOf(clean([{ parts: JSON.parse(mine) }])); putIn(l, l.some((s) => parts.has(s.id)) ? beside() : [0, 0, 0]); } catch { /* not ours */ } });
  const seeAs = (k: string) => { const v = VIEWS[k]; if (!v) return; view.see({ yaw: v.yaw, pitch: v.pitch, flat: k !== 'free' }); view.fit(whole()); o.moved(); };
  const flat = (axis: 0 | 1 | 2, how: 'min' | 'mid' | 'max') => { const l = boxes(); if (l.length < 2) return; const all = joined(l.map((q) => q.box))!, at = (b: Box) => (how === 'mid' ? (b.min[axis] + b.max[axis]) / 2 : b[how][axis]); edit(l.flatMap((q) => moveBy(q.id, UNIT[axis]!.map((v) => v * (at(all) - at(q.box))) as V3))); };
  const nudge = (k: string, e: KeyboardEvent) => { const { r, u } = eye(view.look().yaw, view.look().pitch), side = k === 'ArrowLeft' || k === 'ArrowRight', way = k === 'ArrowLeft' || k === 'ArrowDown' ? -1 : 1, v = side ? r : view.look().pitch < 12 || e.altKey ? [0, 0, 1] as V3 : [u[0], u[1], 0] as V3, i = v.map(Math.abs).indexOf(Math.max(...v.map(Math.abs))), by = UNIT[i]!.map((q) => q * Math.sign(v[i]!) * way * step * (e.shiftKey ? 10 : 1)) as V3; edit(each(leaves(), (s) => shifted(s, by)), 'nudge'); };
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || field() || e.isComposing || !host.offsetWidth) return; const k = e.key, cmd = e.metaKey || e.ctrlKey, low = k.toLowerCase(), button = (document.activeElement as HTMLElement | null)?.closest('button, [role="radio"]'), did = (f: () => void) => { e.preventDefault(); f(); };
    if (cmd) { if (low === 'z') did(() => { if (e.shiftKey) go(undone, done, 'redo'); else if (outline?.length) { outline.pop(); view.redraw(); } else go(done, undone, 'undo'); }); else if (fixed()) return; else if (low === 'a') did(() => { choose(T().tops.map((s) => s.id)); }); else if (low === 'd') did(() => { putIn(taken(), beside()); }); else if (low === 'g') did(() => { group(!e.shiftKey); }); return; }
    if (k === 'Escape') { if (drag) did(drop); else if (outline) did(stopOutline); else if (sel.size) did(() => { choose([]); }); return; } if (k === ' ') { if (!button) did(() => { space = true; host.classList.add('grabs'); }); return; }
    if (outline) { if (k === 'Enter') did(finish); else if (k === 'Backspace') did(() => { outline!.pop(); view.redraw(); }); return; }
    if (k === '+' || k === '=') did(() => { zoomBy(1.25); }); else if (k === '-') did(() => { zoomBy(0.8); }); else if (k === '0') did(() => { view.fit(whole()); o.moved(); }); else if ('1234'.includes(k)) did(() => { seeAs(Object.keys(VIEWS)[Number(k) - 1]!); }); else if (fixed()) return;
    else if (k === 'Delete' || k === 'Backspace') did(remove); else if (k.startsWith('Arrow')) { if (sel.size && !button) did(() => { nudge(k, e); }); } else if (low === 'g') did(ground); else if (low === 'h') did(hide);
  });
  document.addEventListener('keyup', (e) => { if (e.key === ' ') { space = false; host.classList.remove('grabs'); } }); addEventListener('blur', () => { space = false; host.classList.remove('grabs'); drop(); });
  function ground(): void { edit(boxes().flatMap((q) => moveBy(q.id, [0, 0, -q.box.min[2]]))); }
  function hide(): void { const l = units(), on = l.some((id) => !parts.get(id)!.hide); edit(l.map((id) => [id, { hide: on }])); }
  // What stands on the ground stays there when it grows.
  const stays = (s: Solid, p: Patch): Patch => { const to = { ...s, ...p }, by = boxOf(s, hulls).min[2] - boxOf(to, hulls).min[2]; return Math.abs(by) > 1e-6 ? { ...p, z: num(to.z + by) } : p; };
  draw();

  return {
    Delta: Models, ops: (): Part[] => [{ parts: resting(parts, drag?.before).sort(order).map(thin) }], view, edit, find: (id: string) => every().get(id), tree: T, marks: () => marks, list: () => [...every().values()].sort(order), fixed,
    // For a chat that opened it here (paper-place.ts): these come into sight, and where on the window they are. Nothing is chosen, the keyboard stays where it is, and what the owner is pulling or typing is not moved away.
    spot(ids: readonly string[]): { x: number; y: number; w: number; h: number } | null {
      const b = joined(boxes([...ids]).map((q) => q.box)), r = host.getBoundingClientRect(); if (!b || !r.width) return null;
      const on = () => { const l = Array.from({ length: 8 }, (_, q) => view.toScreen([0, 1, 2].map((i) => (q >> i & 1 ? b.max : b.min)[i]!) as V3)), xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
      let s = on(); if (s.x < 0 || s.y < 0 || s.x + s.w > r.width || s.y + s.h > r.height) { if (drag || outline) return null; view.fit(whole()); o.moved(); s = on(); } return { ...s, x: s.x + r.left, y: s.y + r.top };
    },
    show(d: Part[]): void { drop(); outline = null; host.classList.remove('draws'); parts = new Map(solidsOf(d).map((s) => [s.id, s])); seen = null; marks = {}; sel = new Set(); tree = null; done.length = 0; undone.length = 0; pieces = new Map(); sum = undefined; bad = []; view.see({ ...VIEWS.free!, flat: false }); view.fit(whole()); if (parts.size) build(); redraw(); },
    // What others did. What the owner is just pulling goes on.
    apply(c: { ops: unknown[] }): void { const sets = (c.ops as Part[]).flatMap((p) => ('set' in p ? p.set : [])); others(drag?.before, sets); stage(sets); o.moved(); },
    become(d: Part[]): void { edit(new Models([{ parts: [...parts.values()].sort(order).map(thin) }]).diff(new Models(d)).ops.flatMap((p) => ('set' in p ? p.set as Sets : []))); },
    look(l: Solid[] | null, m: Record<string, Mark> = {}): void { if (!l && !seen) return; drop(); stopOutline(); seen = l && new Map(l.map((s) => [s.id, s])); marks = m; sel = new Set(); tree = null; if (l) view.fit(whole()); build(); redraw(); o.moved(); },
    lock(on: boolean): void { if (on === locked) return; locked = on; if (on) { drop(); stopOutline(); } view.redraw(); }, focus(): void { host.focus({ preventScroll: true }); },
    add, addFiles, group, remove, ground, hide, align: flat, seeAs, zoomBy, total, fit: () => { view.fit(whole()); o.moved(); }, copy: () => { putIn(taken(), beside()); }, selectAll: () => { choose(T().tops.map((s) => s.id)); }, choose, sel: () => new Set([...sel].filter((id) => every().has(id))), units: () => units(), leaves: () => leaves().map((id) => every().get(id)!), undo: () => { go(done, undone, 'undo'); }, redo: () => { go(undone, done, 'redo'); }, can: () => ({ undo: done.length > 0, redo: undone.length > 0 }), drawing: () => !!outline, stopOutline,
    step: () => step, setStep: (n_: number) => { step = n_; }, bad: () => bad, open: () => [...pieces.values()].filter((p) => p.open).map((p) => p.id), sum: () => sum, working: () => (busy > 0 && Date.now() - since > LONG * 0.9), halt: () => { end('Stopped'); },
    mirror(a: 0 | 1 | 2): void { const f = frame(); if (f) edit(each(leaves(), (s) => mirrored(s, a, midOf(f.world)))); }, showAll: () => { edit([...parts.values()].filter((s) => s.hide).map((s) => [s.id, { hide: false }])); }, set: (id: string, p: Patch) => edit([[id, p]]), hole(on: boolean): void { edit(units().map((id) => [id, { hole: on }])); }, paint(color: string): void { edit(each(leaves(), () => ({ color }))); },
    viewName: (): string => { const l: Look = view.look(); return Object.keys(VIEWS).find((k) => (k !== 'free') === l.flat && VIEWS[k]!.yaw === l.yaw && VIEWS[k]!.pitch === l.pitch) ?? 'free'; },
    // The numbers beside the model: how big, where (the middle, and how high its lowest point is), and how it is turned. Of several and of a group: of the box around them.
    numbers(): { size: V3; at: V3; turn: V3 | null; one: Solid | null } | null { const f = frame(); if (!f) return null; const c = midOf(f.world); return { size: f.one ? f.half.map((v) => Math.round(v * 200) / 100) as V3 : sizeOf(f.world), at: [c[0], c[1], f.world.min[2]], turn: f.one ? f.one.turn : null, one: f.one }; },
    setSize(i: 0 | 1 | 2, v: number): void { const f = frame(); if (!f || !(v > 0)) return; if (f.one) edit([[f.one.id, stays(f.one, { [(['w', 'd', 'h'] as const)[i]]: num(v, 1, 0.01) })]]); else { const c = midOf(f.world); edit(each(leaves(), (s) => scaled(s, v / (f.world.max[i] - f.world.min[i]), [c[0], c[1], f.world.min[2]]))); } },
    setPlace(i: 0 | 1 | 2, v: number): void { const f = frame(); if (f) edit(each(leaves(), (s) => shifted(s, UNIT[i]!.map((q) => q * (v - (i === 2 ? f.world.min[2] : midOf(f.world)[i]))) as V3))); },
    setTurn(i: 0 | 1 | 2, v: number): void { const f = frame(); if (!f) return; if (f.one) { const turn = [...f.one.turn] as V3; turn[i] = v; edit([[f.one.id, stays(f.one, { turn })]]); } else edit(each(leaves(), (s) => spun(s, about(i, v), midOf(f.world)))); },
    setMore(p: Patch): void { const f = frame(); if (f?.one) edit([[f.one.id, stays(f.one, p)]]); }, color: () => leaves().map((id) => every().get(id)!.color).find(Boolean) ?? COLOR,
  };
}
export type SolidEditor = ReturnType<typeof solidEditor>;
