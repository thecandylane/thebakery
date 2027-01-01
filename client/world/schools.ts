// Projects and chats as animals over the sea (settings.fish, off at the start). The view draws it behind every window (world-view.ts, `schools`), and a press opens the real chat.
// The rules: a project has one animal and one colour for good. Several chats at work are a school of it, one is a bigger one alone. A chat that waits for
// the owner comes to the front, large, with the yellow mark. Finished chats rest on the bed. Helpers are small ones behind their chat.
// It stays calm by what it leaves out: at most SWIM swimmers at work, the busiest NEAR projects close and the rest small and dim in the far water,
// a number for what is not shown, and no wild animal that could be taken for a project (core.ts, mild).
// /world/schools.html shows every kind with its name.
import { CALLED, FISHPAL, G, P, PAL, R, SMALL, SPECIES, SPR, clamp, hashText, mayFollow, mix, say, sees, slot, snap, spr } from './core.ts';
import { KINDS } from './kinds.ts';
import { waterAt } from './depth.ts';
import { stillQuery } from '../still.ts';
import type { NavKind, State } from '../types.ts';

export type Doing = 'working' | 'needs' | 'done';
export interface Chat { id: string; title: string; doing: Doing; lead?: Chat }
export interface Project { id: string; name: string; chats: Chat[] }
export interface Look { art: string; col: string }
export type Plane = 'far' | 'near' | 'bed' | 'glass';
export interface Swimmer { p: number; chat: Chat; plane: Plane; g: number; x: number; y: number; sway: number; ph: number }   // x, y: the middle of its place; sway: how far it swims to each side of it
export interface Plan { list: Swimmer[]; more: { p: number; n: number; x: number; y: number }[] }

export const SWIM = 40, NEAR = 9, SMALL_ONES = 2;
const FLOOR = new Set(['seastar', 'shrimp', 'hermit', 'lobster']);   // they walk: no school swims so
const BODY: Record<string, string> = { turtle: 'g', dolphin: 'd' }, bodyOf = (art: string) => (R.realm ? most(art) : KINDS[art]?.body ?? BODY[art] ?? 'b');
const most = (art: string) => { const n: Record<string, number> = {}; for (const ch of SPR[art]![0]!.join('')) if (ch !== '.') n[ch] = (n[ch] ?? 0) + 1; return Object.keys(n).reduce((a, b) => (n[b]! > n[a]! ? b : a)); };   // in another world the letter there is most of is its body
export const ROSTER = [...Object.keys(KINDS).filter((k) => !FLOOR.has(k)), 'tang', 'angel', 'seahorse', 'grouper', 'turtle', 'dolphin'];
const roster = (): string[] => R.realm?.roster.filter((k: string) => SPR[k]) ?? ROSTER;   // each world has its own animals for the projects
export const COLORS = ['#FF8A3D', '#4D9DFF', '#FFE14D', '#FF5C8A', '#55E07A', '#C9BEFF', '#F4F7FA', '#E0524A'];   // eight are as many as one can tell apart in blue water

// Pure. The id picks the animal, and no two projects share one while there are enough. What was given before is kept, so a new project never changes an old one's.
export function looks(ids: string[], kept: Record<string, Look> = {}): Record<string, Look> {
  const out: Record<string, Look> = {}, used = new Set<string>(), ROSTER = roster();
  for (const [n, l] of Object.entries(kept)) if (ROSTER.includes(l?.art) && COLORS.includes(l?.col)) { out[n] = l; used.add(l.art); }
  for (const n of ids) {
    if (Object.hasOwn(out, n)) continue;
    const h = hashText(n); let i = h % ROSTER.length;
    for (let k = 0; k < ROSTER.length && used.has(ROSTER[i]!); k++) i = (i + 1) % ROSTER.length;
    const often = (c: string) => Object.values(out).filter((l) => l.col === c).length, from = Math.floor(h / 97), turn = COLORS.map((_, k) => COLORS[(from + k) % COLORS.length]!);
    used.add(ROSTER[i]!); out[n] = { art: ROSTER[i]!, col: turn.reduce((a, c) => (often(c) < often(a) ? c : a)) };   // the colour that is on the fewest, the id's own first
  }
  return out;
}

const light = (h: string) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };
// Pure. The animal in the project's colour: its body and all its shades, while eyes, teeth, bellies and marks stay as they are.
export function dye(art: string, col: string): Record<string, string> {
  const pal = PAL[art]!, body = bodyOf(art), l0 = light(pal[body]!);
  return Object.fromEntries(Object.entries(pal).map(([k, v]) => { const d = light(v) - l0; return [k, k === body ? col : 'welmny'.includes(k) ? v : mix(col, d < 0 ? '#0A1A3A' : '#FFFFFF', clamp(Math.abs(d) * 1.6, 0.18, 0.6))]; }));
}

const wide = (art: string) => SPR[art]![0]![0]!.length, tall = (art: string) => SPR[art]![0]!.length;
// Pure. Who is shown, where, and how large. The same projects on the same screen always give the same picture.
export function plan(ps: Project[], look: Record<string, Look>, W: number, H: number, top: number): Plan {
  const out: Plan = { list: [], more: [] }, art = ps.map((p) => look[p.id]!.art), n = ps.length, phone = W < 600;
  const work = ps.map((p) => p.chats.filter((c) => !c.lead && c.doing === 'working')), busy = work.filter((w) => w.length).length;
  const waits = ps.flatMap((p, i) => p.chats.filter((c) => !c.lead && c.doing === 'needs').map((chat) => ({ p: i, chat })));
  // the glass: every one that waits is shown, whatever else is left out
  const row = Math.max(1, Math.min(waits.length, Math.floor(W / (phone ? 92 : 128)))), rows = Math.ceil(waits.length / row), size = clamp(W / row * 0.82, 60, 150);
  const glass = H - (phone ? 150 : 172) - (rows - 1) * 84;
  waits.forEach((w, k) => {
    const r = Math.floor(k / row), here = r === rows - 1 ? waits.length - r * row : row;
    out.list.push({ ...w, plane: 'glass', g: clamp(Math.floor(size / Math.max(wide(art[w.p]!), tall(art[w.p]!) * 1.3)), 2, 6), x: (k % row + 0.5) * W / here, y: glass + r * 84, sway: 0, ph: k * 1.7 });
  });
  // the open water: a cell for each project, always the same one, even while nobody swims in it
  const low = (waits.length ? glass - 62 : H - 170), high = top + 26, cols = clamp(Math.round(Math.sqrt(n * W / (low - high) / 1.7)), 1, n), lines = Math.ceil(n / cols), ch = (low - high) / lines;
  const cap = clamp(Math.floor((phone ? SWIM / 2 : SWIM) / Math.max(1, busy)), 2, 9), rank = ps.map((_, i) => i).filter((i) => work[i]!.length).sort((a, b) => work[b]!.length - work[a]!.length || a - b), near = new Set(rank.slice(0, phone ? 4 : NEAR));
  ps.forEach((p, i) => {
    const c = i % cols, r = Math.floor(i / cols), here = r === lines - 1 ? n - r * cols : cols, cw = W / here, x = (c + 0.5) * cw + (r % 2 ? 1 : -1) * cw * 0.12, y = high + (r + 0.5) * ch + (c % 2 ? 1 : -1) * ch * 0.14;
    const all = work[i]!, show = all.slice(0, cap), w = wide(art[i]!), close = near.has(i), one = all.length === 1;
    let g = one ? (w < 20 ? 4 : 3) : 2; if (!close && one) g--; if (phone) g = Math.min(g, 3);
    while (g > 1 && w * g > cw * 0.8) g--;
    const plane: Plane = close ? 'near' : 'far', half = w * g / 2, sway = Math.max(0, Math.min(cw / 2 - half - 6, 90) * (one ? 0.9 : 0.35));
    const sx = clamp((cw * 0.5 - half - sway) / 86, 0.3, show.length > 5 ? 2 : 1.2), sy = clamp((ch * 0.5 - tall(art[i]!) * g / 2) / 30, 0.5, 2.6);
    show.forEach((chat, k) => {
      const o = one ? [0, 0] : slot('stream', k, show.length, 0), at: Swimmer = { p: i, chat, plane, g, x: x + o[0]! * sx, y: y + o[1]! * sy, sway, ph: k * 0.35 + i * 2.1 };
      if (close) p.chats.filter((q) => q.lead === chat).slice(0, SMALL_ONES).forEach((q, j) => out.list.push({ ...at, chat: q, g: 1, x: at.x - (half + 8 + j * 9), y: at.y + (j % 2 ? -1 : 1) * (6 + tall(art[i]!) * g * 0.3), ph: at.ph + 0.5 }));
      out.list.push(at);
    });
    if (all.length > show.length) out.more.push({ p: i, n: all.length - show.length, x, y: y + 30 * sy + tall(art[i]!) + 6 });
    // the bed: those that are done lie still, a few of them, where the project has its own stretch, with no name and no mark
    const bw = W / n, bx = (i + 0.5) * bw, done = p.chats.filter((q) => !q.lead && q.doing === 'done'), bg = w * 2 + 6 <= bw ? 2 : 1, fit = clamp(Math.floor(Math.min(bw, 230) / (w * bg + 8)), 1, 3);
    done.slice(0, fit).forEach((chat, k, a) => out.list.push({ p: i, chat, plane: 'bed', g: bg, x: bx + (k - (a.length - 1) / 2) * (w * bg + 8), y: H - 10 - tall(art[i]!) * bg / 2, sway: 0, ph: 0 }));
  });
  return out;
}

// Pure. The desk's own projects and chats: every project that has a chat, always in the same order. A helper swims behind its chat only while that one works; one that waits, or works on alone, is seen like any other.
export function projectsOf(s: Pick<State, 'projects' | 'threads'>): Project[] {
  const doing = (t: State['threads'][number]): Doing => (t.status === 'working' || t.status === 'needs' ? t.status : 'done');
  const chats = new Map(s.threads.map((t) => [t.id, { id: t.id, title: t.title, doing: doing(t) } as Chat]));
  for (const t of s.threads) { const c = chats.get(t.id)!, l = t.lead ? chats.get(t.lead) : undefined; if (l && l !== c && (c.doing === 'done' || (c.doing === 'working' && l.doing === 'working'))) c.lead = l; }
  for (const c of chats.values()) if (c.lead?.lead && c.doing === 'working') c.lead = undefined;   // a helper of a helper is one of the school: only the first row is drawn behind its chat
  return s.projects.map((p) => ({ id: p.id, name: p.title || p.id, chats: s.threads.filter((t) => t.project === p.id).map((t) => chats.get(t.id)!) })).filter((p) => p.chats.length).sort((x, y) => (x.id < y.id ? -1 : 1));
}

const key = () => (R.realm ? `bakery.fish.${R.realm.id}` : 'bakery.fish.v1');
function remembered(ids: string[]): Record<string, Look> { // an animal is for good: what a project was given is kept in the browser
  let kept: Record<string, Look> = {}; try { const v = JSON.parse(localStorage.getItem(key()) ?? '{}'); if (v && typeof v === 'object') kept = v; } catch { /* a new start */ }
  const l = looks(ids, kept); if (ids.some((n) => !Object.hasOwn(kept, n))) try { localStorage.setItem(key(), JSON.stringify(l)); } catch { /* no storage: the id still picks */ }
  return l;
}

type C = CanvasRenderingContext2D;
interface Shown extends Swimmer { px: number; py: number; dir: number; shy?: number }
export const SAYS: Record<Doing, string> = { working: 'at work', needs: 'waits for you', done: 'done' };

// Pure. How far the cursor moves one from its place, which lies dx, dy away from it. A calm cursor draws it near, and faster than it comes itself, so a press never misses;
// a quick one makes it start back, by less than its own width, for the same reason.
export const TAKEN = 260, START = 26;
export function drawnBy(dx: number, dy: number, shy: number, looks: boolean): [number, number] {
  const d = Math.hypot(dx, dy) || 1, k = shy > 0 ? -START * clamp(1.6 - d / 150, 0, 1) / d : looks && d < TAKEN ? 0.6 * Math.min(1, 100 / d) * Math.min(1, (TAKEN - d) / 100) : 0;
  return k ? [dx * k, dy * k] : [0, 0];
}

// What the view asks of this layer. A point is one of the desk, in px.
export interface Layer {
  look(): void;                                                             // the store or the desk changed: who is shown is worked out anew at the next frame
  draw(c: C, w: any, t: number, dt: number): void;                          // w: the world, for its size, its water and the pointer
  hit(q: { x: number; y: number }): (() => void) | null;                    // what a press there does
}
const cut = (s: string, n = 48) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s);

export function createSchools(deps: { state(): State; nav(kind: NavKind, id: string): void; left(): number }): Layer {   // left: how much of the desk the sidebar covers
  let ps: Project[] = [], look: Record<string, Look> = {}, pl: Plan = { list: [], more: [] }, shown: Shown[] = [], sig = '', fresh = true, L = 0, W = 0, H = 0;
  // each picture is drawn once and kept: animal, colour, place in the sea, frame, side and size
  const kept = new Map<string, HTMLCanvasElement>(), artOf = (p: number) => look[ps[p]!.id]!.art, colOf = (p: number) => look[ps[p]!.id]!.col;
  const posed = (art: string) => [`${art}.sit`, `${art}.still`, art].find((k) => SPR[k])!;   // how it looks at rest, where its world has a picture of that
  function stamp(w: any, s: Swimmer, frame: number, dir: number, body: string): HTMLCanvasElement {
    const deep = s.plane === 'far' ? Math.round(s.y / 12) * 12 : 0, id = `${body} ${colOf(s.p)} ${s.plane} ${deep} ${frame} ${dir} ${s.g}`; let c = kept.get(id);
    if (!c) {
      const rows = SPR[body]![frame]!, wd = rows[0]!.length * s.g, h = rows.length * s.g; let pal = dye(artOf(s.p), colOf(s.p));
      const [fog, k] = s.plane === 'far' ? [R.realm ? '#3A4668' : waterAt(w, deep), 0.42] : s.plane === 'bed' ? ['#0A1A3A', 0.3] : ['', 0];   // water lies in front of the far ones; the resting ones lie in the dark
      if (k) pal = Object.fromEntries(Object.entries(pal).map(([a, v]) => [a, mix(v, fog, k)]));
      if (kept.size > 600) kept.clear();
      c = document.createElement('canvas'); c.width = wd + 2 * G; c.height = h + 2 * G; spr(c.getContext('2d')!, rows, pal, G + wd / 2, G + h / 2, dir, s.g); kept.set(id, c);
    }
    return c;
  }
  function near(x: number, y: number) { // the animal under a point, else the project whose number it is
    let best: Shown | undefined, bd = 1;
    for (const s of shown) { const a = artOf(s.p), d = Math.max(Math.abs(s.px - x) / (wide(a) * s.g / 2 + 7), Math.abs(s.py - y) / (tall(a) * s.g / 2 + 7)) * (s.plane === 'glass' ? 0.8 : 1); if (d < bd) { bd = d; best = s; } }
    if (best) return { p: best.p, s: best };
    const m = pl.more.find((o) => Math.abs(o.x - x) < 20 && Math.abs(o.y - y) < 14);
    return m ? { p: m.p, s: undefined } : null;
  }
  const text = (c: C, s: string, x: number, y: number, col: string) => { c.font = SMALL; c.textAlign = 'center'; c.textBaseline = 'middle'; const w = c.measureText(s).width + 12; x = clamp(x, w / 2 + 4, Math.max(w / 2 + 4, W - w / 2 - 4)); c.fillStyle = P.black; c.fillRect(Math.round(x - w / 2), Math.round(y - 9), Math.round(w), 18); c.fillStyle = col; c.fillText(s, x, y + 1); };

  function arrange(w: any) {
    fresh = false; L = deps.left(); W = Math.max(1, w.W - L); H = w.H;
    ps = projectsOf(deps.state()); const now = JSON.stringify([W, H, R.realm?.id ?? w.scene?.id, ps.map((p) => [p.id, p.name, p.chats.map((c) => [c.id, c.title, c.doing, c.lead?.id])])]);
    if (now === sig) return;
    sig = now; look = remembered(ps.map((p) => p.id)); kept.clear(); pl = ps.length ? plan(ps, look, W, H, Math.max(60, w.top)) : { list: [], more: [] };
    const was = new Map(shown.map((s) => [s.chat.id, s])), order = ['far', 'bed', 'near', 'glass'];   // who has a new place swims there
    shown = pl.list.map((s) => ({ ...s, px: was.get(s.chat.id)?.px ?? s.x, py: was.get(s.chat.id)?.py ?? s.y, dir: s.plane === 'glass' ? (s.x > W / 2 ? -1 : 1) : s.p % 2 ? -1 : 1 })).sort((a, b) => order.indexOf(a.plane) - order.indexOf(b.plane));
  }
  const settled = (w: any, s: Shown, half: number, wd: number, taken: [number, number, number][]): [number, number, boolean, ((x: number) => [number, number])?] => { if (!R.berth || s.plane === 'glass') return [s.x, s.y, s.plane === 'bed']; const [x, y, sits, step] = R.berth(w, artOf(s.p), s.x + L, s.y, half, s.plane === 'bed', wd, taken); return [x - L, y, sits, step && ((v) => { const [a, b] = step(v + L); return [a - L, b]; })]; };   // the sea is open all over; in another world a cat keeps to a street and a fish to the bay
  function draw(c: C, w: any, t: number, dt: number) {
    if (fresh || w.H !== H || w.W !== W + L) arrange(w);
    if (!shown.length) return;
    const still = stillQuery.matches; if (still) t = 0;
    c.save(); c.translate(L, 0); const taken: [number, number, number][] = [];
    for (const s of shown) {
      const art = artOf(s.p), pace = 0.16, u = t * pace + s.p * 1.3 - s.ph * 0.12;
      const lies = R.realm && s.plane === 'bed' ? posed(art) : art, up = tall(lies) * s.g / 2, walks = R.realm && SPECIES[art].space === 'floor', [bx, by, rests, step] = settled(w, s, up, wide(art) * s.g, taken), body = rests ? lies : art, F = SPR[body]!;
      const own = still ? 0 : Math.sin(u) * s.sway, q = w.ptr, qx = q.x - L - bx - own, qy = q.y - (w.dip || 0) - by, qd = Math.hypot(qx, qy), at = mayFollow(w) && q.idle < 8 && qd < TAKEN;   // the cursor, seen from its place
      s.shy = sees(w) && q.v > 600 && qd < 150 ? 0.6 : Math.max(0, (s.shy ?? 0) - dt);
      const [ox, oy] = still || rests ? [0, 0] : drawnBy(qx, qy, s.shy, at), sx = bx + (R.realm ? clamp(own + ox, -s.sway, s.sway) : own + ox);   // in another world it keeps to its own stretch
      const [gx, gy] = walks && step ? step(sx) : [sx, by + (R.realm ? 0 : oy) + (still || rests || walks ? 0 : Math.sin(t * 0.7 + s.ph) * (s.plane === 'glass' ? 5 : 3))], k = still ? 1 : Math.min(1, dt * (s.shy ? 9 : 3));
      s.px += (gx - s.px) * k; s.py += (gy - s.py) * k; if (s.sway > 0 && !still) s.dir = Math.cos(u) > 0 ? 1 : -1;
      if (at && !still && Math.abs(q.x - L - s.px) > 12) s.dir = q.x - L > s.px ? 1 : -1;   // all of them look at it, the resting ones too
      const half = SPECIES[art]?.beat ?? 4, frame = still || rests ? 0 : Math.floor((t + s.ph) * half * F.length / 2 * (s.plane === 'glass' ? 0.5 : 0.8)) % F.length, pic = stamp(w, s, frame, s.dir, body);
      c.drawImage(pic, snap(s.px - pic.width / 2), snap(s.py - pic.height / 2));
      if (s.plane === 'glass') say(c, s.px + s.dir * wide(art) * s.g * 0.3 - 10, s.py - tall(art) * s.g / 2 + 14, '!');
    }
    for (const m of pl.more) { if (R.realm) { const s = shown.find((o) => o.p === m.p && o.plane !== 'bed' && o.plane !== 'glass'); if (s) { m.x = s.px; m.y = s.py + tall(artOf(m.p)) * s.g / 2 + 14; } } text(c, `+${m.n}`, m.x, m.y, colOf(m.p)); }
    const glass = shown.filter((s) => s.plane === 'glass'), o = w.ptr.in && !w.over ? near(w.ptr.x - L, w.ptr.y - (w.dip || 0)) : null;
    if (glass.length && W / glass.length > 84) for (const s of glass) text(c, cut(ps[s.p]!.name, 24), s.px, s.y + tall(artOf(s.p)) * s.g / 2 + 18, colOf(s.p));
    if (o) { // all of that project that swim are marked by a line under them, and the one under the cursor says its name
      const col = colOf(o.p);
      for (const s of shown) if (s.p === o.p && s.plane !== 'bed') { const wd = wide(artOf(s.p)) * s.g; c.fillStyle = s === o.s ? P.white : col; c.fillRect(snap(s.px - wd / 2), snap(s.py + tall(artOf(s.p)) * s.g / 2 + 4), snap(wd), G); }
      if (o.s) text(c, `${ps[o.p]!.name} · ${cut(o.s.chat.title)} · ${SAYS[o.s.chat.doing]}`, o.s.px, o.s.py - tall(artOf(o.p)) * o.s.g / 2 - 14, col);
    }
    c.restore();
  }
  return {
    look() { fresh = true; },
    draw,
    hit(q) { const o = near(q.x - L, q.y); if (!o) return null; const id = ps[o.p]!.id, chat = o.s?.chat.id; return () => (chat ? deps.nav('thread', chat) : deps.nav('project', id)); },
  };
}

// Every kind with its name, large and at the size it has in the sea.
export function sheet(c: HTMLCanvasElement) {
  const all = [...Object.keys(KINDS), 'tang', 'angel', 'sardine', 'fish', 'seahorse', 'grouper', 'barracuda', 'turtle', 'dolphin', 'shark'], cw = 236, ch = 216, cols = 6, x2 = c.getContext('2d')!;
  c.width = cols * cw; c.height = Math.ceil(all.length / cols) * ch;
  x2.fillStyle = '#12508F'; x2.fillRect(0, 0, c.width, c.height);
  all.forEach((k, i) => {
    const x = i % cols * cw, y = Math.floor(i / cols) * ch, S = SPECIES[k], g = Math.min(6, Math.floor(200 / wide(k)), Math.floor(96 / tall(k))), pal = PAL[k] ?? FISHPAL[0]!;
    x2.fillStyle = i < Object.keys(KINDS).length ? '#1C68A8' : '#184878'; x2.fillRect(x + 3, y + 3, cw - 6, ch - 6);
    spr(x2, SPR[k]![0]!, pal, x + cw / 2, y + 58, 1, g);
    spr(x2, SPR[k]![SPR[k]!.length > 2 ? 2 : 1]!, pal, x + cw / 2, y + 152, 1, S?.px ?? (S ? G : 2));
    x2.font = '18px VT323, monospace'; x2.textAlign = 'center'; x2.fillStyle = '#FFFFFF'; x2.fillText(KINDS[k]?.called ?? (CALLED as Record<string, string>)[k] ?? k, x + cw / 2, y + ch - 10);
  });
}
