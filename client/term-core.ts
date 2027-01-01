// Pure: the VS Code group model of one terminal panel. No DOM, no storage. Every function works on the state it is given.
//   A group is a set of terminals side by side (a split); the tab list shows the groups one under the other.
//   Ids are never reused (state.seq counts up), so a shell that is still dying can never be mistaken for a new terminal.
// Interface:
//   create(profile), newTerm(s, profile?), split(s, id), unsplit(s, id), join(s, id, groupId), move(s, id, toIndex), kill(s, id),
//   rename(s, id, name), setColor(s, id, color), focusNext(s), focusPrev(s), groupNext(s), groupPrev(s), setActive, setSizes,
//   order(s), groupOf(s, id), nameOf(s, id), mergeTermState(saved)

export interface Group { id: string; terms: string[]; sizes: number[] }   // sizes: the share of each terminal, positive, summing to 1
export interface TermState {
  groups: Group[];
  active: string;                       // the terminal that has the keyboard; '' only while the state holds no terminal
  names: Record<string, string>;        // only the ones the owner renamed
  colors: Record<string, string>;       // '#RRGGBB'
  profile: Record<string, string>;      // the shell each terminal runs
  def: string;                          // the profile a new terminal gets
  seq: number;                          // the last number given to an id
}

export const PROFILES: readonly string[] = ['zsh', 'bash', 'fish'];
// The sixteen colours of the screen, black left out (it would vanish on the terminal).
export const COLORS: readonly string[] = ['#AA0000', '#00AA00', '#AA5500', '#0000AA', '#AA00AA', '#00AAAA', '#AAAAAA', '#555555', '#FF5555', '#55FF55', '#FFFF55', '#5555FF', '#FF55FF', '#55FFFF', '#FFFFFF'];

export const THEME = {
  background: '#000000', foreground: '#AAAAAA', cursor: '#FFFF55', cursorAccent: '#000000', selectionBackground: '#555555',
  black: '#000000', red: '#AA0000', green: '#00AA00', yellow: '#AA5500', blue: '#0000AA', magenta: '#AA00AA', cyan: '#00AAAA', white: '#AAAAAA',
  brightBlack: '#555555', brightRed: '#FF5555', brightGreen: '#55FF55', brightYellow: '#FFFF55', brightBlue: '#5555FF', brightMagenta: '#FF55FF', brightCyan: '#55FFFF', brightWhite: '#FFFFFF',
};
// What a terminal says by itself when the output asks it: what it is, its colours, its modes, where the cursor stands. Never a key but Shift+F3, which looks like the last.
export const isReply = (d: string): boolean => /^(?:\x1b\[[?>=]?[\d;]*(?:\$y|[cnRt])|\x1b\][\d;]+;?rgb|\x1bP)/.test(d);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const TID = /^t\d{1,9}$/, GID = /^g\d{1,9}$/, PROF = /^[\w.-]{1,24}$/, HEX = /^#[0-9a-fA-F]{6}$/;
const uid = (s: TermState, p: 't' | 'g') => `${p}${++s.seq}`;
const even = (n: number) => Array.from({ length: n }, () => 1 / n);
const norm = (a: number[]): number[] => { const t = a.reduce((x, y) => x + y, 0); return t > 0 && a.every((x) => x > 0 && Number.isFinite(x)) ? a.map((x) => x / t) : even(a.length); };

export const order = (s: TermState): string[] => s.groups.flatMap((g) => g.terms);
export const groupOf = (s: TermState, id: string): Group | undefined => s.groups.find((g) => g.terms.includes(id));
export const nameOf = (s: TermState, id: string): string => s.names[id] || s.profile[id] || s.def || 'zsh';

export function create(profile = 'zsh'): TermState {
  const s: TermState = { groups: [], active: '', names: {}, colors: {}, profile: {}, def: PROF.test(profile) ? profile : 'zsh', seq: 0 };
  newTerm(s, s.def);
  return s;
}

// A new terminal in a group of its own, after the group that has the keyboard. Returns its id.
export function newTerm(s: TermState, profile = s.def): string {
  const id = uid(s, 't'), g: Group = { id: uid(s, 'g'), terms: [id], sizes: [1] };
  const at = groupOf(s, s.active) ? s.groups.indexOf(groupOf(s, s.active)!) + 1 : s.groups.length;
  s.groups.splice(at, 0, g);
  s.profile[id] = PROF.test(profile) ? profile : s.def;
  s.active = id;
  return id;
}

// A new terminal in the same group, right of `id`, taking half of its room. Returns its id, '' when `id` is unknown.
export function split(s: TermState, id: string): string {
  const g = groupOf(s, id);
  if (!g) return '';
  const n = uid(s, 't'), i = g.terms.indexOf(id), half = g.sizes[i]! / 2;
  g.terms.splice(i + 1, 0, n);
  g.sizes[i] = half;
  g.sizes.splice(i + 1, 0, half);
  s.profile[n] = s.profile[id] ?? s.def;
  s.active = n;
  return n;
}

function take(s: TermState, g: Group, id: string): number {   // `id` leaves its group; an empty group goes. Returns the share it had.
  const i = g.terms.indexOf(id), share = g.sizes[i]!;
  g.terms.splice(i, 1);
  g.sizes.splice(i, 1);
  if (!g.terms.length) s.groups.splice(s.groups.indexOf(g), 1); else g.sizes = norm(g.sizes);
  return share;
}
function put(g: Group, id: string, at: number) {   // `id` enters a group at index `at` with a 1/n share
  const n = g.terms.length + 1;
  g.sizes = [...g.sizes.map((x) => x * (n - 1) / n)];
  g.terms.splice(at, 0, id);
  g.sizes.splice(at, 0, 1 / n);
}

// The terminal leaves its split into a group of its own, right after it. False when it is alone already.
export function unsplit(s: TermState, id: string): boolean {
  const g = groupOf(s, id);
  if (!g || g.terms.length < 2) return false;
  take(s, g, id);
  s.groups.splice(s.groups.indexOf(g) + 1, 0, { id: uid(s, 'g'), terms: [id], sizes: [1] });
  s.active = id;
  return true;
}

// The terminal joins another group, at its end. False when either is unknown or they are one.
export function join(s: TermState, id: string, groupId: string): boolean {
  const src = groupOf(s, id), to = s.groups.find((g) => g.id === groupId);
  if (!src || !to || src === to) return false;
  take(s, src, id);
  put(to, id, to.terms.length);
  s.active = id;
  return true;
}

// The terminal goes to place `toIndex` of the list of the others (0 = first, length = last). Between two members of one group it
// joins that group there; anywhere else it stands alone at that place. False when `id` is unknown.
export function move(s: TermState, id: string, toIndex: number): boolean {
  const src = groupOf(s, id);
  if (!src) return false;
  const rest = order(s).filter((x) => x !== id), to = Math.min(rest.length, Math.max(0, Math.trunc(Number.isFinite(toIndex) ? toIndex : 0)));
  const before = rest[to - 1], after = rest[to], gb = before ? groupOf(s, before) : undefined, ga = after ? groupOf(s, after) : undefined;
  if (gb && gb === ga) {
    if (gb === src) {   // a reorder inside the split: the shares travel with the terminals
      const i = src.terms.indexOf(id), sz = src.sizes[i]!;
      src.terms.splice(i, 1); src.sizes.splice(i, 1);
      const at = src.terms.indexOf(before!) + 1;
      src.terms.splice(at, 0, id); src.sizes.splice(at, 0, sz);
    } else { take(s, src, id); put(gb, id, gb.terms.indexOf(before!) + 1); }
  } else {
    const gid = src.terms.length === 1 ? src.id : uid(s, 'g');
    take(s, src, id);
    s.groups.splice(gb ? s.groups.indexOf(gb) + 1 : 0, 0, { id: gid, terms: [id], sizes: [1] });
  }
  return true;
}

// The terminal is gone, with its name, colour and profile. The keyboard goes to the next one in the list (the one before when it was last).
// Nothing is left when the last one goes: the panel makes a new one.
export function kill(s: TermState, id: string): boolean {
  const g = groupOf(s, id);
  if (!g) return false;
  const was = order(s), i = was.indexOf(id);
  take(s, g, id);
  delete s.names[id]; delete s.colors[id]; delete s.profile[id];
  if (s.active === id) { const left = order(s); s.active = left[Math.min(i, left.length - 1)] ?? ''; }
  return true;
}

// An empty name takes the owner's name away again.
export function rename(s: TermState, id: string, name: string): boolean {
  if (!groupOf(s, id)) return false;
  const n = String(name).replace(/\s+/g, ' ').trim().slice(0, 40);
  if (n) s.names[id] = n; else delete s.names[id];
  return true;
}
export function setColor(s: TermState, id: string, color: string): boolean {
  if (!groupOf(s, id) || (color && !HEX.test(color))) return false;
  if (color) s.colors[id] = color.toUpperCase(); else delete s.colors[id];
  return true;
}
export function setActive(s: TermState, id: string): boolean {
  if (!groupOf(s, id)) return false;
  s.active = id;
  return true;
}
export function setSizes(s: TermState, groupId: string, sizes: number[]): boolean {
  const g = s.groups.find((x) => x.id === groupId);
  if (!g || sizes.length !== g.terms.length || !sizes.every((x) => Number.isFinite(x) && x > 0)) return false;
  g.sizes = norm(sizes);
  return true;
}

// The keyboard moves to the next or the previous terminal of the group, around the ends.
function step(s: TermState, by: number): boolean {
  const g = groupOf(s, s.active);
  if (!g || g.terms.length < 2) return false;
  s.active = g.terms[(g.terms.indexOf(s.active) + by + g.terms.length) % g.terms.length]!;
  return true;
}
export const focusNext = (s: TermState): boolean => step(s, 1);
export const focusPrev = (s: TermState): boolean => step(s, -1);
// ... or to the first terminal of the next or the previous group.
function hop(s: TermState, by: number): boolean {
  const g = groupOf(s, s.active);
  if (!g || s.groups.length < 2) return false;
  s.active = s.groups[(s.groups.indexOf(g) + by + s.groups.length) % s.groups.length]!.terms[0]!;
  return true;
}
export const groupNext = (s: TermState): boolean => hop(s, 1);
export const groupPrev = (s: TermState): boolean => hop(s, -1);

// Pure. Tolerant of any saved shape: bad groups and ids are dropped, doubles too, shares are made good, a state with no terminal
// is a fresh one.
export function mergeTermState(saved: unknown, profile = 'zsh'): TermState {
  const src = isObj(saved) ? saved : {};
  const def = typeof src.def === 'string' && PROF.test(src.def) ? src.def : PROF.test(profile) ? profile : 'zsh';
  const seen = new Set<string>(), gs = new Set<string>(), groups: Group[] = [];
  for (const g of Array.isArray(src.groups) ? src.groups : []) {
    if (!isObj(g) || typeof g.id !== 'string' || !GID.test(g.id) || gs.has(g.id)) continue;
    const terms: string[] = [];
    for (const t of Array.isArray(g.terms) ? g.terms : []) if (typeof t === 'string' && TID.test(t) && !seen.has(t)) { seen.add(t); terms.push(t); }
    if (!terms.length) continue;
    gs.add(g.id);
    const sz = Array.isArray(g.sizes) ? g.sizes : [];
    groups.push({ id: g.id, terms, sizes: sz.length === terms.length && sz.every((x) => typeof x === 'number') ? norm(sz as number[]) : even(terms.length) });
  }
  if (!groups.length) return create(def);
  const ids = groups.flatMap((g) => g.terms), pick = (k: string) => (isObj(src[k]) ? src[k] as Record<string, unknown> : {});
  const names: Record<string, string> = {}, colors: Record<string, string> = {}, prof: Record<string, string> = {};
  for (const id of ids) {
    const n = pick('names')[id], c = pick('colors')[id], p = pick('profile')[id];
    if (typeof n === 'string' && n.trim()) names[id] = n.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (typeof c === 'string' && HEX.test(c)) colors[id] = c.toUpperCase();
    prof[id] = typeof p === 'string' && PROF.test(p) ? p : def;
  }
  const top = Math.max(0, ...[...ids, ...groups.map((g) => g.id)].map((x) => Number(x.slice(1))));
  const seq = typeof src.seq === 'number' && Number.isInteger(src.seq) && src.seq > top && src.seq < 1e9 ? src.seq : top;
  return { groups, active: typeof src.active === 'string' && ids.includes(src.active) ? src.active : ids[0]!, names, colors, profile: prof, def, seq };
}
